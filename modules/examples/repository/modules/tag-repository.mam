---
# MAM Metadata
id: example-tag-repository
name: Release Tag Repository
version: 2.0.0
type: repository

author: MAM Team

description: >
  An immutable annotated release tag repository: tags point to commit hashes
  with validated semantic version names, carry message and tagger metadata
  plus a SHA-256 annotated checksum, resolve by name, list in deterministic
  SemVer order, and verify integrity against repository anchors and expected
  checksums or targets without network or filesystem access.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - repository
  - tag
  - release

dependencies: []

capabilities:
  - create_tag
  - resolve_tag
  - list_tags
  - verify_tag

permissions:
  filesystem:
    - read
---

# Release Tag Repository

## Purpose

A release tag is an immutable annotation that binds a semantic version to one
commit. This module keeps annotated tags in memory, addressable by validated
SemVer names, and protects them with a SHA-256 checksum over canonical tag
metadata. Creating a tag validates the name, commit, message, and tagger;
tags can never be moved or overwritten once created.

`resolve_tag` returns the exact annotation for a name, `list_tags` orders tags
by SemVer precedence with deterministic tie-breaking, and `verify_tag` checks
both the tag's own checksum and optional repository anchors, expected
checksums, and expected targets. No network, filesystem, clock, or random
source is consulted, so equal inputs always produce equal checksums.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| name | string | Yes | Release tag name such as `v1.2.3` or `v1.2.0-rc.1` |
| target | string | Yes | Lowercase 64-character SHA-256 commit id |
| message | string | Yes | Non-empty annotation message for the release |
| tagger | string | No | Tagger identifier, defaults to `mam-team` |
| prefix | string | No | Name prefix filter for `list_tags` |
| descending | boolean | No | Sort newest SemVer first, defaults to `false` |
| limit | integer | No | Maximum tags returned by `list_tags` |
| expected_checksum | string | No | Anchor checksum that the tag must match |
| expected_target | string | No | Commit id that the tag must point to |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| tag | object | `Tag` with name, target, message, tagger, checksum |
| resolved | object | Exact `Tag` annotation stored for a release name |
| tags | list | `Tag` records sorted by SemVer precedence |
| verification | object | `TagVerification` with ok, checksum, and diagnostics |

## Capabilities

### create_tag

Validate a SemVer tag name, existing commit target, non-empty message, and
tagger, then store an immutable `Tag` whose checksum covers its metadata and
record the checksum as the repository anchor. Duplicate names are refused.

### resolve_tag

Return the stored `Tag` for a validated release name, or raise `TagError` with
`unknown_tag` when the name is valid but not present and `invalid_tag_name`
when the name is not a SemVer release tag.

### list_tags

Return stored tags sorted ascending by SemVer precedence (major, minor, patch,
prerelease) with name tie-breaking. Supports exact `prefix` filtering,
`descending=True`, and a non-negative `limit`.

### verify_tag

Recompute the tag checksum and check optional expected checksum, expected
target, repository membership, repository anchor, and target existence.
Returns a `TagVerification` whose `problems` hold structured diagnostics.

## Contents

- `commits`: registered commit ids mapped to optional summaries.
- `tags`: immutable `Tag` records keyed by release name.
- `anchors`: checksum recorded when each tag was created, used for tamper
  detection independent of the tag object itself.
- Tag names follow `vMAJOR.MINOR.PATCH` with optional dot-separated
  prerelease identifiers; numeric prerelease identifiers have no leading zero.
- Canonical tag metadata is compact sorted-key JSON of `name`, `target`,
  `message`, and `tagger`; its SHA-256 is the annotated checksum.

## Layout

- `parse_tag_name` returns a `SemVer` record and rejects missing `v` prefixes,
  leading zeros in numeric core or prerelease identifiers, build metadata,
  uppercase prefixes, whitespace, and names over 128 characters.
- SemVer precedence ignores nothing because build metadata is rejected;
  prerelease identifiers sort numerically when numeric and lexically otherwise,
  and a release outranks any prerelease with the same core triple.
- `list_tags` is stable for equal precedence because names are unique.

## Versioning Strategy

- Tags are immutable: once a name is created it cannot be moved, replaced, or
  deleted through this API; `create_tag` refuses the name.
- Duplicate commit/tag pairs are not a concern: one tag name maps to exactly
  one target for the repository lifetime.
- Tag checksums cover every visible field, so editing a message, tagger,
  target, or name without recomputing is detected by `verify_tag`.
- Repository anchors preserve the original checksum even if a caller mutates
  the public `tags` mapping directly.

## Contribution Rules

- Create tags only on commits already registered in the repository.
- Messages must be non-empty strings; annotated multi-line release notes are
  allowed and outer whitespace is stripped before hashing.
- Taggers match `[a-z0-9][a-z0-9._-]{0,31}`; type errors raise `TypeError`,
  semantic failures raise `TagError` with frozen diagnostics.
- Verification never repairs tags or anchors; it only reports problems.

## Integrity

- `tag_checksum` is pure SHA-256 over canonical compact JSON with sorted keys
  and ASCII escaping, so field order and dictionary order cannot change it.
- `verify_tag` compares checksums with `hmac.compare_digest`.
- Problems are sorted in a fixed check order: name, message, tagger, target,
  checksum, expected checksum, expected target, repository checks, commit check.

## Rules

- Register commits with `add_commit` before tagging; target must be a lowercase
  64-character SHA-256 hex digest and must exist in `repo.commits`.
- `create_tag` requires a valid SemVer name, valid target, non-empty message,
  and valid tagger, and refuses duplicate tag names with `tag_exists`.
- `resolve_tag` validates the name format before lookup; `list_tags` validates
  prefix type, boolean flag, and limit range.
- `verify_tag` raises `TypeError` for wrong argument types and returns
  diagnostics for semantic problems; it never raises `TagError`.
- `Tag` is a frozen dataclass; tampering requires constructing or replacing a
  copy, which verification detects through checksum and anchor checks.

## Workflow

```mermaid
flowchart TD
    A[register commit ids] --> B[create_tag validates name, target, message, tagger]
    B --> C{duplicate tag name}
    C -->|yes| D[TagError tag_exists]
    C -->|no| E[compute canonical checksum]
    E --> F[store immutable Tag and anchor]
    F --> G[resolve_tag returns exact tag]
    F --> H[list_tags sorts by SemVer precedence]
    F --> I[verify_tag recomputes checksum and anchors]
    I --> J{problems}
    J -->|none| K[ok true]
    J -->|found| L[ok false with diagnostics]
```

## Python

```python
"""Deterministic immutable release tag repository over commit hashes."""
import hashlib
import hmac
import json
import re
from dataclasses import dataclass
from typing import Any, Iterable, NamedTuple, Sequence

TAG_RE = re.compile(r"^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$")
SHA_RE = re.compile(r"^[0-9a-f]{64}$")
TAGGER_RE = re.compile(r"^[a-z0-9][a-z0-9._-]{0,31}$")

@dataclass(frozen=True)
class Diagnostic:
    """Structured problem emitted by a tag operation."""
    code: str
    tag: str
    message: str

class TagError(ValueError):
    """Semantic tag failure carrying immutable diagnostics."""
    def __init__(self, diagnostics: Sequence[Diagnostic]) -> None:
        self.diagnostics = tuple(diagnostics)
        super().__init__("; ".join(f"{d.code}: {d.message}" for d in self.diagnostics))

class SemVer(NamedTuple):
    """Parsed release version; prerelease is empty for a final release."""
    major: int
    minor: int
    patch: int
    prerelease: tuple[str, ...] = ()

@dataclass(frozen=True)
class Tag:
    """Immutable annotated tag pointing at one commit."""
    name: str
    target: str
    message: str
    tagger: str
    checksum: str

class TagVerification(NamedTuple):
    """Result of verifying one tag against optional anchors."""
    ok: bool
    name: str
    checksum: str
    expected_checksum: str | None
    target: str
    problems: tuple[Diagnostic, ...]

def _diag(code: str, tag: str, message: str) -> Diagnostic:
    return Diagnostic(code, tag, message)

def _sha256(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()

def _repo(value: Any) -> "TagRepository":
    if not isinstance(value, TagRepository):
        raise TypeError("repo must be a TagRepository")
    return value

def _label(value: Any) -> str:
    if not isinstance(value, str):
        raise TypeError("tag name must be a string")
    return value

def parse_tag_name(name: Any) -> SemVer:
    """Parse and validate a SemVer release tag name such as v1.2.3-rc.1."""
    name = _label(name)
    match = TAG_RE.match(name) if len(name) <= 128 else None
    if not match:
        raise TagError([_diag("invalid_tag_name", name, f"invalid release tag name {name!r}")])
    prerelease = tuple(match.group(4).split(".")) if match.group(4) else ()
    for part in prerelease:
        if part.isdigit() and len(part) > 1 and part.startswith("0"):
            raise TagError([_diag("invalid_tag_name", name, f"leading zero in prerelease {part!r}")])
    return SemVer(int(match.group(1)), int(match.group(2)), int(match.group(3)), prerelease)

def _precedence(version: SemVer) -> tuple[Any, ...]:
    pre = tuple((0, int(p)) if p.isdigit() else (1, p) for p in version.prerelease)
    return (version.major, version.minor, version.patch, 0 if pre else 1, pre)

def tag_checksum(name: str, target: str, message: str, tagger: str) -> str:
    """Return the canonical SHA-256 checksum of annotated tag metadata."""
    payload = {"name": name, "target": target, "message": message, "tagger": tagger}
    return _sha256(json.dumps(payload, separators=(",", ":"), sort_keys=True, ensure_ascii=True))

class TagRepository:
    """In-memory registry of commits and immutable annotated release tags."""
    def __init__(self, commits: Iterable[str] = ()) -> None:
        self.commits: dict[str, str] = {}
        self.tags: dict[str, Tag] = {}
        self.anchors: dict[str, str] = {}
        for commit in commits:
            self.add_commit(commit)

    def add_commit(self, commit_id: str, summary: str = "") -> str:
        if not isinstance(commit_id, str):
            raise TypeError("commit id must be a string")
        if not isinstance(summary, str):
            raise TypeError("commit summary must be a string")
        if not SHA_RE.match(commit_id):
            raise TagError([_diag("invalid_commit", "", f"invalid commit id {commit_id!r}")])
        self.commits.setdefault(commit_id, summary)
        return commit_id

def _check_tag_fields(name: Any, target: Any, message: Any, tagger: Any) -> tuple[str, str, str, str]:
    parse_tag_name(name)
    clean_name = str(name)
    if not isinstance(target, str):
        raise TypeError("target must be a string")
    if not SHA_RE.match(target):
        raise TagError([_diag("invalid_target", clean_name, f"invalid commit target {target!r}")])
    if not isinstance(message, str):
        raise TypeError("message must be a string")
    clean_message = message.strip()
    if not clean_message:
        raise TagError([_diag("invalid_message", clean_name, "tag message must be non-empty")])
    if not isinstance(tagger, str):
        raise TypeError("tagger must be a string")
    if not TAGGER_RE.match(tagger):
        raise TagError([_diag("invalid_tagger", clean_name, f"invalid tagger {tagger!r}")])
    return clean_name, target, clean_message, tagger

def create_tag(repo: TagRepository, name: str, target: str, message: str,
               tagger: str = "mam-team") -> Tag:
    """Create and anchor an immutable annotated tag on a registered commit."""
    repo = _repo(repo)
    clean_name, clean_target, clean_message, clean_tagger = _check_tag_fields(name, target, message, tagger)
    if clean_target not in repo.commits:
        raise TagError([_diag("unknown_commit", clean_name, f"commit {clean_target!r} is not registered")])
    if clean_name in repo.tags:
        raise TagError([_diag("tag_exists", clean_name, f"tag {clean_name!r} already exists")])
    checksum = tag_checksum(clean_name, clean_target, clean_message, clean_tagger)
    tag = Tag(clean_name, clean_target, clean_message, clean_tagger, checksum)
    repo.tags[clean_name] = tag
    repo.anchors[clean_name] = checksum
    return tag

def resolve_tag(repo: TagRepository, name: str) -> Tag:
    """Return the exact stored annotation for a validated release name."""
    repo, name = _repo(repo), _label(name)
    parse_tag_name(name)
    if name not in repo.tags:
        raise TagError([_diag("unknown_tag", name, f"no tag named {name!r}")])
    return repo.tags[name]

def list_tags(repo: TagRepository, prefix: str | None = None, descending: bool = False,
              limit: int | None = None) -> list[Tag]:
    """List tags in SemVer precedence order with optional prefix and limit."""
    repo = _repo(repo)
    if prefix is not None and not isinstance(prefix, str):
        raise TypeError("prefix must be a string or None")
    if not isinstance(descending, bool):
        raise TypeError("descending must be a boolean")
    if limit is not None:
        if isinstance(limit, bool) or not isinstance(limit, int):
            raise TypeError("limit must be an integer or None")
        if limit < 0:
            raise TagError([_diag("invalid_limit", "", "limit must be non-negative")])
    selected = [tag for tag in repo.tags.values()
                if prefix is None or tag.name.startswith(prefix)]
    selected.sort(key=lambda tag: (_precedence(parse_tag_name(tag.name)), tag.name),
                  reverse=descending)
    return selected if limit is None else selected[:limit]

def verify_tag(tag: Tag, repository: TagRepository | None = None,
               expected_checksum: str | None = None,
               expected_target: str | None = None) -> TagVerification:
    """Verify tag fields, checksum, anchors, and optional expectations."""
    if not isinstance(tag, Tag):
        raise TypeError("tag must be a Tag")
    if repository is not None and not isinstance(repository, TagRepository):
        raise TypeError("repository must be a TagRepository or None")
    if expected_checksum is not None and not isinstance(expected_checksum, str):
        raise TypeError("expected_checksum must be a string or None")
    if expected_target is not None and not isinstance(expected_target, str):
        raise TypeError("expected_target must be a string or None")
    label = tag.name if isinstance(tag.name, str) else repr(tag.name)
    problems: list[Diagnostic] = []
    computed = ""
    try:
        clean_name, clean_target, clean_message, clean_tagger = _check_tag_fields(
            tag.name, tag.target, tag.message, tag.tagger)
        if clean_name != tag.name or clean_message != tag.message:
            raise TagError([_diag("invalid_message", label, "tag fields are not normalized")])
        computed = tag_checksum(clean_name, clean_target, clean_message, clean_tagger)
    except TagError as exc:
        problems.extend(exc.diagnostics)
    except TypeError as exc:
        problems.append(_diag("invalid_field", label, str(exc)))
    if isinstance(tag.checksum, str) and computed and not hmac.compare_digest(tag.checksum, computed):
        problems.append(_diag("checksum_mismatch", label, "stored checksum does not match metadata"))
    elif not isinstance(tag.checksum, str) or not SHA_RE.match(tag.checksum):
        problems.append(_diag("checksum_mismatch", label, "stored checksum is malformed"))
    if expected_checksum is not None:
        if not computed or not hmac.compare_digest(computed, expected_checksum):
            problems.append(_diag("anchor_mismatch", label, "checksum differs from expected anchor"))
    if expected_target is not None and tag.target != expected_target:
        problems.append(_diag("target_mismatch", label, f"target {tag.target!r} differs from expected"))
    if repository is not None:
        stored = repository.tags.get(label)
        if stored is None:
            problems.append(_diag("tag_missing", label, "tag is not registered in repository"))
        elif stored != tag:
            problems.append(_diag("tag_mismatch", label, "tag differs from repository record"))
        anchor = repository.anchors.get(label)
        if anchor is None:
            problems.append(_diag("anchor_missing", label, "repository has no anchor for tag"))
        elif not computed or not hmac.compare_digest(computed, anchor):
            problems.append(_diag("anchor_mismatch", label, "checksum differs from repository anchor"))
        if tag.target not in repository.commits:
            problems.append(_diag("unknown_commit", label, "target commit is not registered"))
    return TagVerification(not problems, label, computed, expected_checksum,
                           tag.target if isinstance(tag.target, str) else "", tuple(problems))

def seed_repository() -> TagRepository:
    """Build a repository with three commits and one initial release tag."""
    commits = [hashlib.sha256(f"commit-{index}".encode("utf-8")).hexdigest() for index in (1, 2, 3)]
    repo = TagRepository(commits)
    create_tag(repo, "v1.0.0", commits[0], "Initial release", tagger="release-bot")
    return repo
```

## Tests

### Input

```yaml
name: v1.2.0-rc.1
target: 3f786850e387550fdab836ed7e6dc881de23001b
message: First release candidate
tagger: release-bot
```

### Expected

```yaml
checksum_length: 64
resolved: v1.2.0-rc.1
verified: true
```

```python
def _err(kind, fn):
    try:
        fn()
    except kind as exc:
        return exc
    raise AssertionError(f"expected {kind.__name__}")

def test_parse_tag_name_and_validation():
    assert parse_tag_name("v1.2.3") == (1, 2, 3, ())
    assert parse_tag_name("v0.0.0-alpha.1") == (0, 0, 0, ("alpha", "1"))
    ordered = ["v0.9.0", "v1.0.0-alpha", "v1.0.0-alpha.1", "v1.0.0-beta.2",
               "v1.0.0-beta.11", "v1.0.0", "v1.2.3"]
    parsed = [parse_tag_name(name) for name in ordered]
    assert parsed == sorted(parsed, key=_precedence)
    assert _precedence(parse_tag_name("v1.0.0-alpha")) < _precedence(parse_tag_name("v1.0.0"))
    assert _precedence(parse_tag_name("v1.0.0-beta.11")) > _precedence(parse_tag_name("v1.0.0-beta.2"))
    for bad in ("1.2.3", "v01.2.3", "v1.2", "v1.2.3-01", "v1.2.3+build", "V1.2.3", "", " v1.2.3"):
        assert _err(TagError, lambda b=bad: parse_tag_name(b)).diagnostics[0].code == "invalid_tag_name"
    assert _err(TagError, lambda: parse_tag_name("v" + "1" * 127 + ".0.0")).diagnostics[0].code == "invalid_tag_name"
    _err(TypeError, lambda: parse_tag_name(5))

def test_create_tag_and_checksums():
    repo = seed_repository()
    target = repo.commits and list(repo.commits)[1]
    assert len(repo.tags) == 1 and repo.anchors["v1.0.0"] == repo.tags["v1.0.0"].checksum
    tag = create_tag(repo, "v1.2.0-rc.1", target, "  First release candidate  ", tagger="release-bot")
    assert (tag.name, tag.target, tag.message, tag.tagger) == ("v1.2.0-rc.1", target, "First release candidate", "release-bot")
    assert len(tag.checksum) == 64 and tag.checksum == tag_checksum(tag.name, target, tag.message, "release-bot")
    assert repo.anchors[tag.name] == tag.checksum and repo.tags[tag.name] == tag
    again = TagRepository(repo.commits)
    assert create_tag(again, tag.name, target, tag.message, "release-bot").checksum == tag.checksum

def test_create_tag_rejections():
    repo = seed_repository()
    target = list(repo.commits)[1]
    assert _err(TagError, lambda: create_tag(repo, "v1.0.0", target, "dup")).diagnostics[0].code == "tag_exists"
    assert _err(TagError, lambda: create_tag(repo, "v9.9.9", "0" * 64, "missing")).diagnostics[0].code == "unknown_commit"
    assert _err(TagError, lambda: create_tag(repo, "v9.9.9", "xyz", "bad")).diagnostics[0].code == "invalid_target"
    assert _err(TagError, lambda: create_tag(repo, "v9.9.9", target, "  ")).diagnostics[0].code == "invalid_message"
    assert _err(TagError, lambda: create_tag(repo, "v9.9.9", target, "ok", tagger="Bad Name")).diagnostics[0].code == "invalid_tagger"
    assert _err(TagError, lambda: create_tag(repo, "9.9.9", target, "ok")).diagnostics[0].code == "invalid_tag_name"
    _err(TypeError, lambda: create_tag(object(), "v9.9.9", target, "ok"))
    _err(TypeError, lambda: create_tag(repo, "v9.9.9", 7, "ok"))
    _err(TypeError, lambda: create_tag(repo, "v9.9.9", target, 7))
    _err(TypeError, lambda: create_tag(repo, "v9.9.9", target, "ok", tagger=7))
    bad_repo = TagRepository()
    _err(TagError, lambda: bad_repo.add_commit("not-a-hash"))
    _err(TypeError, lambda: bad_repo.add_commit(7))
    _err(TypeError, lambda: bad_repo.add_commit("0" * 64, 7))

def test_resolve_and_list_tags():
    repo = TagRepository(seed_repository().commits)
    names = ["v1.0.0-alpha", "v1.0.0-alpha.1", "v1.0.0-beta.2", "v1.0.0-beta.11", "v1.0.0", "v1.2.3", "v0.9.0"]
    commits = list(repo.commits)
    for index, name in enumerate(names):
        create_tag(repo, name, commits[index % len(commits)], f"Release {name}")
    listed = [tag.name for tag in list_tags(repo)]
    assert listed == ["v0.9.0", "v1.0.0-alpha", "v1.0.0-alpha.1", "v1.0.0-beta.2",
                      "v1.0.0-beta.11", "v1.0.0", "v1.2.3"]
    assert [t.name for t in list_tags(repo, descending=True)][0] == "v1.2.3"
    assert [t.name for t in list_tags(repo, prefix="v1.0.0-")] == [
        "v1.0.0-alpha", "v1.0.0-alpha.1", "v1.0.0-beta.2", "v1.0.0-beta.11"]
    assert [t.name for t in list_tags(repo, limit=2)] == ["v0.9.0", "v1.0.0-alpha"]
    assert list_tags(repo, limit=0) == []
    assert resolve_tag(repo, "v0.9.0").name == "v0.9.0"
    assert _err(TagError, lambda: resolve_tag(repo, "v9.9.9")).diagnostics[0].code == "unknown_tag"
    assert _err(TagError, lambda: resolve_tag(repo, "9.9.9")).diagnostics[0].code == "invalid_tag_name"
    assert _err(TagError, lambda: list_tags(repo, limit=-1)).diagnostics[0].code == "invalid_limit"
    _err(TypeError, lambda: list_tags(repo, prefix=3))
    _err(TypeError, lambda: list_tags(repo, descending="yes"))
    _err(TypeError, lambda: list_tags(repo, limit=True))
    _err(TypeError, lambda: resolve_tag(repo, 5))
    _err(TypeError, lambda: resolve_tag(object(), "v1.0.0"))

def test_verify_tag_tamper_and_anchors():
    repo = seed_repository()
    tag = resolve_tag(repo, "v1.0.0")
    good = verify_tag(tag, repo, expected_checksum=tag.checksum, expected_target=tag.target)
    assert good.ok is True and good.problems == () and good.checksum == tag.checksum
    wrong_anchor = verify_tag(tag, repo, expected_checksum="0" * 64)
    assert wrong_anchor.ok is False and [d.code for d in wrong_anchor.problems] == ["anchor_mismatch"]
    wrong_target = verify_tag(tag, expected_target="0" * 64)
    assert wrong_target.ok is False and [d.code for d in wrong_target.problems] == ["target_mismatch"]
    broken = Tag(tag.name, tag.target, tag.message, tag.tagger, "not-a-digest")
    assert [d.code for d in verify_tag(broken).problems] == ["checksum_mismatch"]
    from dataclasses import replace
    tampered = replace(tag, message="Tampered notes")
    report = verify_tag(tampered, repo)
    codes = [d.code for d in report.problems]
    assert report.ok is False and codes == ["checksum_mismatch", "tag_mismatch", "anchor_mismatch"]
    repo.tags[tag.name] = tampered
    assert [d.code for d in verify_tag(tampered, repo).problems] == ["checksum_mismatch", "anchor_mismatch"]
    assert [d.code for d in verify_tag(replace(tag, checksum="0" * 64), repo).problems] == [
        "checksum_mismatch", "tag_mismatch"]
    other_repo = TagRepository([tag.target])
    missing = verify_tag(tag, other_repo)
    assert [d.code for d in missing.problems] == ["tag_missing", "anchor_missing"]
    orphan = Tag(tag.name, "f" * 64, "Orphan", "mam-team",
                 tag_checksum(tag.name, "f" * 64, "Orphan", "mam-team"))
    orphan_repo = TagRepository([tag.target])
    orphan_repo.tags[orphan.name] = orphan
    orphan_repo.anchors[orphan.name] = orphan.checksum
    assert [d.code for d in verify_tag(orphan, orphan_repo).problems] == ["unknown_commit"]
    unregistered = Tag("v2.0.0", tag.target, "New", "mam-team",
                       tag_checksum("v2.0.0", tag.target, "New", "mam-team"))
    assert verify_tag(unregistered, repo).problems[0].code == "tag_missing"
    bad = verify_tag(Tag(5, tag.target, tag.message, tag.tagger, tag.checksum))
    assert any(d.code == "invalid_field" for d in bad.problems)
    _err(TypeError, lambda: verify_tag(object()))
    _err(TypeError, lambda: verify_tag(tag, repository=object()))
    _err(TypeError, lambda: verify_tag(tag, expected_checksum=7))
    _err(TypeError, lambda: verify_tag(tag, expected_target=7))

def _run_tests():
    tests = [test_parse_tag_name_and_validation, test_create_tag_and_checksums, test_create_tag_rejections,
             test_resolve_and_list_tags, test_verify_tag_tamper_and_anchors]
    for test in tests:
        test()
    print(f"PASS: {len(tests)} tag repository tests")

_run_tests()
```

## Examples

### Create, resolve, and list release tags

```python
repo = seed_repository()
commits = list(repo.commits)
create_tag(repo, "v1.1.0", commits[1], "Feature release", tagger="release-bot")
create_tag(repo, "v2.0.0-rc.1", commits[2], "Preview release", tagger="release-bot")
for tag in list_tags(repo):
    print(tag.name, tag.target[:12], tag.tagger, tag.checksum[:12])
print("resolved:", resolve_tag(repo, "v1.1.0").message)
```

### Verify checksums and detect tampering

```python
repo = seed_repository()
tag = resolve_tag(repo, "v1.0.0")
report = verify_tag(tag, repo, expected_checksum=tag.checksum, expected_target=tag.target)
print("verified:", report.ok, "problems:", [d.code for d in report.problems])
from dataclasses import replace
tampered = replace(tag, target="0" * 64)
bad = verify_tag(tampered, repo, expected_checksum=tag.checksum)
print("tampered:", bad.ok, [d.code for d in bad.problems])
```

## Conformance

| Requirement | Status | Evidence |
|-------------|--------|----------|
| Frontmatter identity and capabilities | Conformant | `example-tag-repository`, version `2.0.0`, four capabilities |
| Immutable annotated tags | Conformant | Frozen `Tag` records with canonical names and metadata |
| SemVer name validation and ordering | Conformant | Parser rejects bad names; precedence ordering tested |
| Checksum and anchor verification | Conformant | `verify_tag` checks metadata, checksum, anchor, target, repository |
| Offline stdlib-only behavior | Conformant | Standard library only; no I/O, network, or clock |

## Failure Modes

| Condition | Behavior | Recovery |
|-----------|----------|----------|
| Invalid tag name or type | `TagError` with `invalid_tag_name` or `TypeError` | Use `vMAJOR.MINOR.PATCH[-prerelease]` |
| Unknown target commit | `TagError` with `unknown_commit` | Register the commit id with `add_commit` |
| Duplicate tag name | `TagError` with `tag_exists` | Choose a new release version |
| Empty message or bad tagger | `TagError` with `invalid_message` or `invalid_tagger` | Supply message and lowercase tagger |
| Tampered tag metadata or anchors | `verify_tag` returns `ok=False` with diagnostics | Restore original tag or recreate repository |
| Unknown or malformed name lookup | `TagError` with `unknown_tag` or `invalid_tag_name` | Resolve an existing valid release name |

## Quick Reference

| API | Signature | Returns |
|-----|-----------|---------|
| `create_tag` | `create_tag(repo, name, target, message, tagger="mam-team")` | `Tag` |
| `resolve_tag` | `resolve_tag(repo, name)` | `Tag` |
| `list_tags` | `list_tags(repo, prefix=None, descending=False, limit=None)` | `list[Tag]` |
| `verify_tag` | `verify_tag(tag, repository=None, expected_checksum=None, expected_target=None)` | `TagVerification` |
| `parse_tag_name` | `parse_tag_name(name)` | `SemVer` |
| `tag_checksum` | `tag_checksum(name, target, message, tagger)` | SHA-256 hex digest |

## Related Modules

- [Document Store Repository](./repository.mam) — blob, commit, and checkout basics
- [Branch and Merge Repository](./branch-repository.mam) — commits and merge history
- [Pack Index Repository](./pack-repository.mam) — deterministic packfiles and reachability GC
- [Repository Audit Log](./audit-repository.mam) — hash-chained log of tag events
- [Repository System](../system.mam) — composition root for this example folder

## References

- [MAM Specification](../../../../plan-doc/full-mam.md)
- [Repository templates](../../../templates/repository/)
- [Branch and Merge Repository](./branch-repository.mam)
- [Pack Index Repository](./pack-repository.mam)
