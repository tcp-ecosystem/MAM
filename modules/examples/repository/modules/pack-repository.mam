---
# MAM Metadata
id: example-pack-repository
name: Pack Index Repository
version: 2.0.0
type: repository

author: MAM Team

description: >
  Deterministic content-addressed packfile and index repository: typed UTF-8
  objects are addressed by SHA-256, written into canonical sorted deduplicated
  packs with trailer checksums, verified for corruption or truncation, indexed
  for offset lookup and reading, and garbage-collected by object-graph
  reachability with deterministic keep/drop plans and repacked results.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - repository
  - pack
  - index

dependencies: []

capabilities:
  - write_pack
  - verify_pack
  - read_pack_index
  - gc_packs

permissions:
  filesystem:
    - read
---

# Pack Index Repository

## Purpose

A pack groups many content-addressed objects into one deterministic byte
stream. This module models blobs, trees, commits, and tags as typed UTF-8
payloads whose SHA-256 ids cover kind and payload. `write_pack` sorts and
deduplicates objects into a canonical pack with a SHA-256 trailer; `verify_pack`
checks structure, `read_pack_index` builds offset lookup, and `gc_packs` walks
references from roots for keep/drop plans and optional repacking.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| objects | list | Yes | Pack objects or `(kind, payload)` pairs to write |
| pack | object | Yes | A `PackFile` or raw packed bytes to verify or index |
| packs | list | Yes | `PackFile` instances for reachability collection |
| roots | list | Yes | Object ids treated as GC roots |
| dry_run | boolean | No | Plan GC without repacking, defaults to `true` |
| kind, payload | string | Yes | Object type and UTF-8 payload for helpers |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| pack | object | `PackFile` with sorted objects and trailer checksum |
| verification | object | `PackVerification` with ok, checksum, size, ids, problems |
| index | object | `PackIndex` with checksum, byte size, entries and lookups |
| gc_report | object | `GcReport` with ok, dry_run, kept, dropped, repacked, counts |

## Capabilities

### write_pack

Validate objects, deduplicate by id, sort ascending, serialize canonical pack
entries, and return a `PackFile` with its trailer checksum.

### verify_pack

Verify a `PackFile` or raw bytes: magic, trailer checksum, headers, payload
lengths, UTF-8, duplicate ids, and sorted canonical order.

### read_pack_index

Verify a pack and return a `PackIndex` mapping ids to kind, byte offset, and
payload length; corrupt packs raise `PackError`. `PackIndex.find` and
`PackFile.read` expose lookup and object reads.

### gc_packs

Walk blobs, trees, commits, and tags from sorted roots; return sorted `kept`
and `dropped` ids, diagnostics, and one deterministic repacked `PackFile` when
`dry_run=False` and the walk is clean.

## Contents

- `MAGIC` is `MAMPACK1\n`; kinds are `blob`, `tree`, `commit`, `tag`;
  `PackObject` is a frozen `(kind, payload)` record with a content `id`.
- Pack bytes are `MAGIC`, entries `f"{kind} {byte_length}\n"` plus UTF-8 payload,
  then 64 hex SHA-256 of the earlier bytes; `make_blob`, `make_tree`,
  `make_commit`, and `make_tag` build canonical payload records.

## Layout

- Index offsets point to entry headers; lengths are UTF-8 payload bytes.
- `gc_packs` follows commit `tree`/`parents`, tree, tag targets; helpers reject
  non-string payloads and invalid SHA-256 references.

## Versioning Strategy

- Packs are content-addressed by canonical serialization: equal object sets
  produce byte-identical packs regardless of input order or duplicates.
- Object ids include kind, so equal text under different kinds differs.
- GC is non-destructive; binary payloads are not accepted in this version.

## Contribution Rules

- Only the four kinds are accepted; unknown kinds raise `PackError`; writers
  reject empty collections, non-string payloads, and malformed entries.
- Verification reports problems in fixed order: magic, truncation, checksum,
  headers, payloads, duplicates, ordering; GC diagnostics cover missing
  roots/references and malformed JSON payloads.

## Integrity

- Trailer and ids are lowercase SHA-256; comparisons use `hmac.compare_digest`.
- `verify_pack` recomputes bytes from current objects against stored checksum.
- GC commits need tree and parents, trees map paths to ids, tags carry target.

## Rules

- Raise `TypeError` for wrong types and `PackError` with frozen
  `Diagnostic(code, where, message)` items for semantic failures.
- `write_pack` sorts and deduplicates by id; `verify_pack` reports corrupt
  packs, while `read_pack_index` raises `PackError` for those problems.
- `gc_packs` keeps reachable objects, reports missing or malformed references,
  and repacks only when `dry_run=False`; empty kept sets give `repacked=None`.

## Workflow

```mermaid
flowchart TD
    A[objects or kind/payload pairs] --> B[write_pack validates, deduplicates, sorts]
    B --> C[serialize under MAMPACK1 and append SHA-256 trailer]
    C --> D[verify_pack checks bytes and structure]
    D --> E{problems}
    E -->|yes| F[diagnostics; read_pack_index raises]
    E -->|no| G[read_pack_index builds offset index]
    C --> H[gc_packs walks roots through references]
    H --> I[dry_run: kept and dropped ids; false: repack kept]
```

## Python
```python
"""Deterministic content-addressed packfile index repository with reachability GC."""
import hashlib
import hmac
import json
import re
from collections import deque
from dataclasses import dataclass
from typing import Any, Iterable, Mapping, NamedTuple, Sequence
MAGIC = b"MAMPACK1\n"
HEX64 = re.compile(r"^[0-9a-f]{64}$")
LENGTH_RE = re.compile(r"^(0|[1-9]\d*)$")
KINDS = ("blob", "tree", "commit", "tag")
KIND_NAMES = set(KINDS)
@dataclass(frozen=True)
class Diagnostic:
    """Structured problem emitted by a pack operation."""
    code: str
    where: str
    message: str
class PackError(ValueError):
    """Semantic pack failure carrying immutable diagnostics."""
    def __init__(self, diagnostics: Sequence[Diagnostic]) -> None:
        self.diagnostics = tuple(diagnostics)
        super().__init__("; ".join(f"{d.code}: {d.message}" for d in self.diagnostics))
def _canonical(mapping: Mapping[str, Any]) -> str:
    return json.dumps(dict(mapping), separators=(",", ":"), sort_keys=True, ensure_ascii=True)
def _check_ref(value: Any, role: str) -> str:
    if not isinstance(value, str): raise TypeError(f"{role} must be a string")
    if not HEX64.match(value): raise PackError([Diagnostic("invalid_reference", "", f"invalid {role} {value!r}")])
    return value
def object_id(kind: str, payload: str) -> str:
    """Return the content address of a typed UTF-8 object."""
    if not isinstance(kind, str): raise TypeError("kind must be a string")
    if kind not in KIND_NAMES: raise PackError([Diagnostic("invalid_kind", "", f"unknown object kind {kind!r}")])
    if not isinstance(payload, str): raise TypeError("payload must be a string")
    return hashlib.sha256(kind.encode("ascii") + b"\0" + payload.encode("utf-8")).hexdigest()
class PackObject(NamedTuple):
    """One typed UTF-8 object addressed by kind and payload."""
    kind: str
    payload: str
    @property
    def id(self) -> str:
        return object_id(self.kind, self.payload)
class PackIndexEntry(NamedTuple):
    object_id: str
    kind: str
    offset: int
    length: int
class PackIndex(NamedTuple):
    checksum: str
    byte_size: int
    entries: tuple[PackIndexEntry, ...]
    def find(self, object_id: str) -> PackIndexEntry | None:
        if not isinstance(object_id, str): raise TypeError("object_id must be a string")
        return next((entry for entry in self.entries if entry.object_id == object_id), None)
    def ids(self) -> tuple[str, ...]:
        return tuple(entry.object_id for entry in self.entries)
@dataclass(frozen=True)
class PackFile:
    """Frozen canonical pack: sorted objects and stored trailer checksum."""
    objects: tuple[PackObject, ...]
    checksum: str
    def to_bytes(self) -> bytes:
        body = _pack_body(self.objects)
        return body + hashlib.sha256(body).hexdigest().encode("ascii")
    def read(self, object_id: str) -> PackObject:
        if not isinstance(object_id, str): raise TypeError("object_id must be a string")
        for obj in self.objects:
            if obj.id == object_id:
                return obj
        raise KeyError(f"no object {object_id!r} in pack")
    def ids(self) -> tuple[str, ...]:
        return tuple(obj.id for obj in self.objects)
class PackVerification(NamedTuple):
    ok: bool
    checksum: str
    byte_size: int
    object_ids: tuple[str, ...]
    problems: tuple[Diagnostic, ...]
class GcReport(NamedTuple):
    ok: bool
    dry_run: bool
    kept: tuple[str, ...]
    dropped: tuple[str, ...]
    repacked: PackFile | None
    packs_before: int
    packs_after: int
    problems: tuple[Diagnostic, ...]
def make_blob(text: str) -> PackObject:
    if not isinstance(text, str): raise TypeError("blob text must be a string")
    return PackObject("blob", text)
def make_tree(mapping: Mapping[str, str]) -> PackObject:
    if not isinstance(mapping, Mapping): raise TypeError("tree must be a mapping of path to object id")
    for path, blob in mapping.items():
        if not isinstance(path, str): raise TypeError("tree paths must be strings")
        _check_ref(blob, f"tree value for {path!r}")
    return PackObject("tree", _canonical(mapping))
def make_commit(tree_id: str, parents: Sequence[str] = (), message: str = "") -> PackObject:
    _check_ref(tree_id, "tree")
    if isinstance(parents, (str, bytes)) or not isinstance(parents, Sequence): raise TypeError("parents must be a sequence of commit ids")
    for parent in parents:
        _check_ref(parent, "parent")
    if not isinstance(message, str): raise TypeError("commit message must be a string")
    return PackObject("commit", _canonical({"tree": tree_id, "parents": list(parents), "message": message}))
def make_tag(name: str, target: str, message: str = "") -> PackObject:
    if not isinstance(name, str): raise TypeError("tag name must be a string")
    _check_ref(target, "tag target")
    if not isinstance(message, str): raise TypeError("tag message must be a string")
    return PackObject("tag", _canonical({"name": name, "target": target, "message": message}))
def _pack_body(objects: Sequence[PackObject]) -> bytes:
    chunks = [MAGIC]
    for obj in objects:
        payload = obj.payload.encode("utf-8")
        chunks.append(f"{obj.kind} {len(payload)}\n".encode("ascii"))
        chunks.append(payload)
    return b"".join(chunks)
def write_pack(objects: Any) -> PackFile:
    """Write a canonical sorted, deduplicated packfile with checksum."""
    if isinstance(objects, (str, bytes)) or not isinstance(objects, Iterable): raise TypeError("objects must be an iterable of pack objects or pairs")
    unique: dict[str, PackObject] = {}
    for item in objects:
        if isinstance(item, PackObject):
            obj = item
        elif isinstance(item, tuple) and len(item) == 2:
            obj = PackObject(item[0], item[1])
        else:
            raise TypeError("pack entries must be PackObject or (kind, payload) pairs")
        address = object_id(obj.kind, obj.payload)
        unique[address] = obj
    if not unique: raise PackError([Diagnostic("empty_pack", "", "a pack must contain at least one object")])
    ordered = tuple(unique[address] for address in sorted(unique))
    body = _pack_body(ordered)
    return PackFile(ordered, hashlib.sha256(body).hexdigest())
def _parse_pack_bytes(data: bytes) -> tuple[tuple[PackObject, ...], list[Diagnostic], str]:
    problems: list[Diagnostic] = []
    objects: list[PackObject] = []
    ids: list[str] = []
    if not data.startswith(MAGIC):
        return (), [Diagnostic("bad_magic", "", "pack header is missing MAMPACK1")], ""
    if len(data) < len(MAGIC) + 64:
        return (), [Diagnostic("truncated_checksum", "", "pack is shorter than header plus trailer")], ""
    body, trailer = data[:-64], data[-64:]
    computed = hashlib.sha256(body).hexdigest()
    trailer_text = trailer.decode("ascii", errors="ignore")
    if not HEX64.match(trailer_text) or not hmac.compare_digest(trailer_text, computed):
        problems.append(Diagnostic("checksum_mismatch", "", "trailer does not match body checksum"))
    pos = len(MAGIC)
    while pos < len(body):
        end = body.find(b"\n", pos)
        if end == -1:
            problems.append(Diagnostic("truncated_header", str(pos), "entry header has no newline"))
            break
        header = body[pos:end].decode("ascii", errors="replace")
        parts = header.split(" ")
        if len(parts) != 2 or parts[0] not in KIND_NAMES or not LENGTH_RE.match(parts[1]):
            problems.append(Diagnostic("malformed_entry", str(pos), f"bad entry header {header!r}"))
            break
        kind, length = parts[0], int(parts[1])
        start = end + 1
        if start + length > len(body):
            problems.append(Diagnostic("truncated_payload", str(pos), f"payload for {kind} is incomplete"))
            break
        try:
            payload = body[start:start + length].decode("utf-8")
        except UnicodeDecodeError:
            problems.append(Diagnostic("invalid_utf8", str(pos), "payload is not valid UTF-8"))
            break
        obj = PackObject(kind, payload)
        objects.append(obj)
        ids.append(obj.id)
        pos = start + length
    if len(ids) != len(set(ids)):
        problems.append(Diagnostic("duplicate_object", "", "pack lists an object id twice"))
    elif ids != sorted(ids):
        problems.append(Diagnostic("unsorted_objects", "", "objects are not in sorted id order"))
    return tuple(objects), problems, computed
def verify_pack(pack: Any) -> PackVerification:
    """Verify a PackFile or raw pack bytes and report all structural problems."""
    if isinstance(pack, PackFile):
        problems: list[Diagnostic] = []
        valid: list[PackObject] = []
        ids: list[str] = []
        for obj in pack.objects:
            if not isinstance(obj, PackObject):
                problems.append(Diagnostic("invalid_object", "", "pack entry is not a PackObject"))
                continue
            if obj.kind not in KIND_NAMES:
                problems.append(Diagnostic("invalid_kind", "", f"unknown object kind {obj.kind!r}"))
                continue
            if not isinstance(obj.payload, str):
                problems.append(Diagnostic("invalid_object", "", "payload must be a string"))
                continue
            valid.append(obj)
            ids.append(obj.id)
        if len(ids) != len(set(ids)):
            problems.append(Diagnostic("duplicate_object", "", "pack lists an object id twice"))
        if ids != sorted(ids):
            problems.append(Diagnostic("unsorted_objects", "", "objects are not in sorted id order"))
        body = _pack_body(tuple(valid))
        computed = hashlib.sha256(body).hexdigest()
        stored = pack.checksum
        if not isinstance(stored, str) or not HEX64.match(stored):
            problems.append(Diagnostic("invalid_checksum", "", "stored checksum is malformed"))
        elif not hmac.compare_digest(stored, computed):
            problems.append(Diagnostic("checksum_mismatch", "", "stored checksum does not match objects"))
        return PackVerification(not problems, computed, len(body) + 64, tuple(ids), tuple(problems))
    if isinstance(pack, (bytes, bytearray)):
        data = bytes(pack)
        objects, problems, computed = _parse_pack_bytes(data)
        return PackVerification(not problems, computed, len(data), tuple(obj.id for obj in objects), tuple(problems))
    raise TypeError("pack must be a PackFile or bytes")
def _build_index(objects: Sequence[PackObject], checksum: str, byte_size: int) -> PackIndex:
    entries: list[PackIndexEntry] = []
    offset = len(MAGIC)
    for obj in objects:
        length = len(obj.payload.encode("utf-8"))
        entries.append(PackIndexEntry(obj.id, obj.kind, offset, length))
        offset += len(f"{obj.kind} {length}\n".encode("ascii")) + length
    return PackIndex(checksum, byte_size, tuple(entries))
def read_pack_index(pack: Any) -> PackIndex:
    """Verify a pack and return its object offset index."""
    if isinstance(pack, PackFile):
        report = verify_pack(pack)
        if not report.ok: raise PackError(report.problems)
        return _build_index(tuple(pack.objects), report.checksum, report.byte_size)
    if isinstance(pack, (bytes, bytearray)):
        data = bytes(pack)
        objects, problems, computed = _parse_pack_bytes(data)
        if problems: raise PackError(problems)
        return _build_index(objects, computed, len(data))
    raise TypeError("pack must be a PackFile or bytes")
def _refs(obj: PackObject) -> tuple[tuple[str, ...], str | None]:
    if obj.kind == "blob":
        return (), None
    try:
        data = json.loads(obj.payload)
    except (TypeError, ValueError) as exc:
        return (), f"payload is not JSON: {exc}"
    if obj.kind == "tag":
        target = data.get("target") if isinstance(data, dict) else None
        if isinstance(target, str) and HEX64.match(target):
            return (target,), None
        return (), "tag payload needs a SHA-256 target"
    if obj.kind == "commit":
        if not isinstance(data, dict):
            return (), "commit payload must be an object"
        tree, parents = data.get("tree"), data.get("parents")
        if not (isinstance(tree, str) and HEX64.match(tree)):
            return (), "commit tree must be a SHA-256 id"
        if not isinstance(parents, list) or not all(isinstance(p, str) and HEX64.match(p) for p in parents):
            return (), "commit parents must be SHA-256 ids"
        return (tree, *parents), None
    if obj.kind == "tree":
        if not isinstance(data, dict) or not all(
                isinstance(k, str) and isinstance(v, str) and HEX64.match(v) for k, v in data.items()):
            return (), "tree payload must map paths to SHA-256 ids"
        return tuple(sorted(set(data.values()))), None
    return (), f"unknown kind {obj.kind!r}"
def gc_packs(packs: Any, roots: Any, dry_run: bool = True) -> GcReport:
    """Compute reachability from roots and optionally repack kept objects."""
    if isinstance(packs, (str, bytes)) or not isinstance(packs, Iterable): raise TypeError("packs must be an iterable of PackFile instances")
    pack_list = list(packs)
    if not all(isinstance(pack, PackFile) for pack in pack_list): raise TypeError("packs must contain only PackFile instances")
    if isinstance(roots, (str, bytes)) or not isinstance(roots, Iterable): raise TypeError("roots must be an iterable of object id strings")
    root_ids = tuple(roots)
    if not all(isinstance(root, str) for root in root_ids): raise TypeError("roots must contain only strings")
    if not isinstance(dry_run, bool): raise TypeError("dry_run must be a boolean")
    union: dict[str, PackObject] = {}
    problems: list[Diagnostic] = []
    for pack in pack_list:
        for obj in pack.objects:
            if not isinstance(obj, PackObject) or obj.kind not in KIND_NAMES or not isinstance(obj.payload, str):
                problems.append(Diagnostic("invalid_object", "", "pack contains an invalid object"))
                continue
            union[obj.id] = obj
    root_set = set(root_ids)
    reachable: set[str] = set()
    queue = deque(sorted(root_set))
    queued = set(queue)
    while queue:
        oid = queue.popleft()
        obj = union.get(oid)
        if obj is None:
            code = "missing_root" if oid in root_set else "missing_reference"
            problems.append(Diagnostic(code, oid, f"object {oid!r} is not present in any pack"))
            continue
        if oid in reachable:
            continue
        reachable.add(oid)
        refs, error = _refs(obj)
        if error:
            problems.append(Diagnostic("malformed_object", oid, error))
            continue
        for ref in sorted(refs):
            if ref not in reachable and ref not in queued:
                queued.add(ref)
                queue.append(ref)
    kept, dropped = tuple(sorted(reachable)), tuple(sorted(set(union) - reachable))
    ok, repacked = not problems, None
    if ok and not dry_run and kept:
        repacked = write_pack([union[oid] for oid in kept])
    packs_after = len(pack_list) if dry_run or not ok else int(repacked is not None)
    return GcReport(ok, dry_run, kept, dropped, repacked, len(pack_list), packs_after, tuple(problems))
def seed_packs() -> tuple[PackFile, PackFile]:
    """Build two packs containing a reachable history and an orphan line."""
    blob_a, blob_b = make_blob("alpha\n"), make_blob("beta\n")
    blob_c, orphan_blob = make_blob("gamma\n"), make_blob("orphan\n")
    tree1 = make_tree({"a.md": blob_a.id, "b.md": blob_b.id})
    tree2 = make_tree({"a.md": blob_a.id, "c.md": blob_c.id})
    commit1 = make_commit(tree1.id, (), "Root commit")
    commit2 = make_commit(tree2.id, (commit1.id,), "Second commit")
    orphan_tree = make_tree({"z.md": orphan_blob.id})
    orphan_commit = make_commit(orphan_tree.id, (commit1.id,), "Unreachable commit")
    main_pack = write_pack([blob_a, blob_b, blob_c, tree1, tree2, commit1, commit2])
    extra_pack = write_pack([blob_a, orphan_blob, orphan_tree, orphan_commit])
    return main_pack, extra_pack
```
## Tests
### Input
```yaml
objects: [[blob, "alpha\n"], [blob, "beta\n"]]
roots: []
dry_run: true
```
### Expected
```yaml
object_count: 2
pack_checksum_length: 64
verified: true
index_entries: 2
```
```python
def _err(kind, fn):
    try:
        fn()
    except kind as exc:
        return exc
    raise AssertionError(f"expected {kind.__name__}")
def test_helpers_and_deterministic_write():
    blob_a, blob_b = make_blob("alpha\n"), make_blob("beta\n")
    tree = make_tree({"b.md": blob_b.id, "a.md": blob_a.id})
    assert tree.payload == make_tree({"a.md": blob_a.id, "b.md": blob_b.id}).payload
    commit = make_commit(tree.id, (), "Root")
    assert len(commit.id) == 64 and make_tag("v1", commit.id).kind == "tag"
    left = write_pack([blob_b, blob_a, ("blob", "alpha\n"), blob_b])
    right = write_pack([blob_a, blob_b])
    assert left == right and left.to_bytes() == right.to_bytes() and len(left.objects) == 2
    assert left.ids() == tuple(sorted([blob_a.id, blob_b.id])) and left.read(blob_a.id).payload == "alpha\n"
    _err(KeyError, lambda: left.read("0" * 64))
    assert _err(PackError, lambda: write_pack([])).diagnostics[0].code == "empty_pack"
    assert _err(PackError, lambda: write_pack([("weird", "x")])).diagnostics[0].code == "invalid_kind"
    assert _err(PackError, lambda: object_id("bad", "x")).diagnostics[0].code == "invalid_kind"
    for bad in (lambda: write_pack("abc"), lambda: write_pack([("blob", 3)]),
                lambda: write_pack([("blob", "x", "extra")]), lambda: object_id("blob", 5),
                lambda: make_tree({"a.md": 5}), lambda: make_commit(tree.id, "parent")):
        _err(TypeError, bad)
    for bad_ref in (lambda: make_tree({"a.md": "not-a-hash"}), lambda: make_commit("bad"), lambda: make_tag("v1", "bad")):
        _err(PackError, bad_ref)
def test_index_and_verify_corruption():
    pack, extra = seed_packs()
    data = pack.to_bytes()
    assert data.startswith(MAGIC) and verify_pack(data).ok is True and verify_pack(extra).ok is True
    index = read_pack_index(pack)
    assert index == read_pack_index(data) and index.checksum == pack.checksum
    assert index.ids() == tuple(sorted(pack.ids())) and len(index.entries) == len(pack.objects)
    assert index.byte_size == len(data) and index.find("0" * 64) is None
    for entry in index.entries:
        header = f"{entry.kind} {entry.length}\n".encode("ascii")
        obj = pack.read(entry.object_id)
        assert data[entry.offset:entry.offset + len(header)] == header and obj.kind == entry.kind
        assert data[entry.offset + len(header):entry.offset + len(header) + entry.length] == obj.payload.encode("utf-8")
    bad_magic = verify_pack(b"X" + data[1:])
    assert bad_magic.ok is False and bad_magic.problems[0].code == "bad_magic"
    short = verify_pack(data[:20])
    assert short.ok is False and short.problems[0].code == "truncated_checksum"
    bad_trailer = verify_pack(data[:-64] + b"0" * 64)
    assert bad_trailer.ok is False and bad_trailer.problems[0].code == "checksum_mismatch"
    first = pack.objects[0]
    tampered = PackFile((PackObject(first.kind, first.payload + "!"),) + pack.objects[1:], pack.checksum)
    assert "checksum_mismatch" in [d.code for d in verify_pack(tampered).problems]
    codes = [d.code for d in verify_pack(PackFile(tuple(reversed(pack.objects)), pack.checksum)).problems]
    assert "unsorted_objects" in codes and "checksum_mismatch" in codes
    body = MAGIC + b"blob 3\nabcblob 3\nabc"
    dup = body + hashlib.sha256(body).hexdigest().encode("ascii")
    assert "duplicate_object" in [d.code for d in verify_pack(dup).problems]
    for bad in (lambda: verify_pack("not bytes"), lambda: read_pack_index("text"), lambda: index.find(5)):
        _err(TypeError, bad)
    _err(PackError, lambda: read_pack_index(b"BROKEN"))
def test_gc_plan_repack_and_diagnostics():
    main_pack, extra_pack = seed_packs()
    roots = [obj.id for obj in main_pack.objects if obj.kind == "commit" and "Second" in obj.payload]
    assert len(roots) == 1
    plan = gc_packs([main_pack, extra_pack], roots, dry_run=True)
    assert plan.ok is True and plan.dry_run is True and plan.repacked is None and plan.problems == ()
    assert (plan.packs_before, plan.packs_after, len(plan.kept), len(plan.dropped)) == (2, 2, 7, 3)
    assert roots[0] in plan.kept and set(plan.dropped) <= set(extra_pack.ids())
    executed = gc_packs([extra_pack, main_pack], roots, dry_run=False)
    assert executed.ok is True and (executed.kept, executed.dropped) == (plan.kept, plan.dropped)
    assert executed.repacked is not None and (executed.packs_before, executed.packs_after) == (2, 1)
    assert verify_pack(executed.repacked).ok is True and executed.repacked.ids() == plan.kept
    assert gc_packs([extra_pack, main_pack], roots, dry_run=False).repacked == executed.repacked
    missing = gc_packs([main_pack], ["f" * 64], dry_run=False)
    assert missing.ok is False and missing.repacked is None and missing.packs_after == 1
    assert missing.problems[0].code == "missing_root" and missing.kept == ()
    assert len(missing.dropped) == len(main_pack.objects)
    broken_commit = PackObject("commit", "not json")
    malformed = gc_packs([write_pack([broken_commit])], [broken_commit.id], dry_run=False)
    assert malformed.ok is False and malformed.problems[0].code == "malformed_object" and malformed.repacked is None
    dangling = make_commit("e" * 64, (), "Dangling")
    missing_ref = gc_packs([write_pack([dangling])], [dangling.id], dry_run=False)
    assert missing_ref.ok is False and [d.code for d in missing_ref.problems] == ["missing_reference"]
    empty = gc_packs([write_pack([make_blob("solo\n")])], [], dry_run=False)
    assert empty.ok is True and empty.repacked is None and empty.packs_after == 0
    blob_obj = next(obj for obj in main_pack.objects if obj.kind == "blob")
    assert gc_packs([main_pack], [blob_obj.id, blob_obj.id]).kept == (blob_obj.id,)
    for bad in (lambda: gc_packs("pack", []), lambda: gc_packs([object()], []),
                lambda: gc_packs([main_pack], "root"), lambda: gc_packs([main_pack], [5]),
                lambda: gc_packs([main_pack], [], dry_run="yes")):
        _err(TypeError, bad)
def _run_tests():
    tests = [test_helpers_and_deterministic_write, test_index_and_verify_corruption,
             test_gc_plan_repack_and_diagnostics]
    for test in tests:
        test()
    print(f"PASS: {len(tests)} pack repository tests")
_run_tests()
```
## Examples
### Write a deterministic pack and read its index
```python
pack, extra = seed_packs()
print("objects:", len(pack.objects), "checksum:", pack.checksum[:16])
for entry in read_pack_index(pack).entries[:3]:
    print(entry.kind, entry.object_id[:10], entry.offset, entry.length)
print("verified:", verify_pack(pack.to_bytes()).ok)
```
### Detect corruption and truncation
```python
pack, extra = seed_packs()
data = pack.to_bytes()
print("bad trailer:", [d.code for d in verify_pack(data[:-64] + b"0" * 64).problems])
print("truncated:", [d.code for d in verify_pack(data[:20]).problems])
try:
    read_pack_index(data[:20])
except PackError as exc:
    print("index refused:", exc.diagnostics[0].code)
```
### Plan and execute reachability garbage collection
```python
pack, extra = seed_packs()
roots = [obj.id for obj in pack.objects if obj.kind == "commit" and "Second" in obj.payload]
plan = gc_packs([pack, extra], roots, dry_run=True)
result = gc_packs([pack, extra], roots, dry_run=False)
print("keep:", len(plan.kept), "drop:", len(plan.dropped), "ok:", plan.ok)
print("repacked:", result.repacked is not None, "clean:", verify_pack(result.repacked).ok,
      "ids match:", result.repacked.ids() == plan.kept, "packs:", result.packs_before, "->", result.packs_after)
```
## Conformance
| Requirement | Status | Evidence |
|-------------|--------|----------|
| Frontmatter identity and capabilities | Conformant | `example-pack-repository`, version `2.0.0`, four capabilities |
| Content-addressed deterministic packs | Conformant | Sorted deduplicated objects, canonical bytes, stable checksum tested |
| Verification of corruption and truncation | Conformant | Magic, trailer, payload, duplicate and ordering problems tested |
| Index lookup and object reading | Conformant | Offsets, lengths, ids, `find`, and `read` verified against bytes |
| Reachability GC | Conformant | Kept/dropped plan, repack determinism, missing/malformed diagnostics tested |

## Failure Modes
| Condition | Behavior | Recovery |
|-----------|----------|----------|
| Empty or unknown-kind object list | `PackError` with `empty_pack` or `invalid_kind` | Supply at least one valid object |
| Bad magic, short pack, bad trailer | `verify_pack` reports `bad_magic`, `truncated_checksum`, or `checksum_mismatch` | Restore the original canonical bytes |
| Truncated entry header or payload | `verify_pack` reports `truncated_header` or `truncated_payload` | Re-fetch complete pack bytes |
| Duplicate or unsorted entries | `verify_pack` reports `duplicate_object` or `unsorted_objects` | Rewrite via `write_pack` |
| Corrupt pack passed to index | `PackError` carrying verification diagnostics | Verify and repair the pack first |
| Missing root or dangling reference in GC | `GcReport.ok=False` with diagnostics, no repack | Include referenced objects or fix roots |

## Quick Reference
| API | Signature | Returns |
|-----|-----------|---------|
| `write_pack` | `write_pack(objects)` | `PackFile` |
| `verify_pack` | `verify_pack(pack)` | `PackVerification` |
| `read_pack_index` | `read_pack_index(pack)` | `PackIndex` |
| `gc_packs` | `gc_packs(packs, roots, dry_run=True)` | `GcReport` |

## Related Modules
- [Document Store Repository](./repository.mam) — blob, commit, and checkout basics
- [Branch and Merge Repository](./branch-repository.mam) — commits and merge history
- [Repository Audit Log](./audit-repository.mam) — hash-chained log of repository events

## References
- [MAM Specification](../../../../plan-doc/full-mam.md)
- [Repository templates](../../../templates/repository/)
- [Document Store Repository](./repository.mam)
- [Branch and Merge Repository](./branch-repository.mam)
