---
# MAM Metadata
id: example-package-publisher
name: Package Publisher Manifest
version: 2.0.0
type: package

author: MAM Team

description: >
  Deterministic publication manifest builder for release artifacts: hash and
  size every published file, validate semver versions, tags, channels, and
  artifact paths, reject duplicates and collisions, and produce an ordered
  simulated release plan without performing any real publishing or network
  access.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - package
  - publisher
  - release

dependencies: []

capabilities:
  - build_manifest
  - validate_artifacts
  - compute_checksums
  - release_plan

permissions:
  filesystem:
    - read
---

# Package Publisher Manifest

## Purpose

Publishing a package is a commitment: these exact bytes, under this exact
version and tag, on this channel. This module prepares that commitment
offline. `compute_checksums` turns an in-memory file map into sorted
`ArtifactRecord` rows with byte size and SHA-256 digest, `validate_artifacts`
rejects unsafe paths, duplicates, malformed digests, and file-versus-directory
collisions, and `build_manifest` creates a canonical `PublicationManifest`
that binds package identity, semver version, tag, channel, and artifacts.

`release_plan` validates the manifest again and emits a fixed, ordered list
of simulated release steps: manifest verification, channel gate, staging in
sorted path order, simulated publication, and checksum re-verification.
Nothing in this module opens sockets, writes files, reads clocks, or deploys
anything; every result is deterministic and inspectable.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| package | string | Yes | Lowercase package name, 1 to 64 safe characters |
| version | string | Yes | Strict semver `MAJOR.MINOR.PATCH` with optional pre-release |
| channel | string | No | One of `nightly`, `beta`, or `stable`; defaults to `stable` |
| tag | string | No | Release tag, must equal `v{version}` when supplied |
| files | object | Yes | Map of relative POSIX path to UTF-8 string or exact bytes |
| artifacts | array | Yes | Sequence of `ArtifactRecord` or artifact mapping records |
| manifest | object | Yes | A `PublicationManifest` built by `build_manifest` |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| records | array | Sorted tuple of `ArtifactRecord(path, size, sha256)` |
| report | object | `ArtifactReport` with ok flag, counts, duplicates, conflicts, diagnostics |
| manifest | object | `PublicationManifest` with canonical JSON and SHA-256 digest |
| plan | object | `ReleasePlan` with ordered `PlanStep` records and totals |

## Capabilities

### build_manifest

Validate package name, semver version, channel compatibility, and tag; hash
the file map; validate artifact paths and collisions; and return a canonical
`PublicationManifest` whose digest covers identity, channel, tag, and rows.

### validate_artifacts

Inspect a sequence of artifact records for invalid paths, duplicate paths,
file-versus-directory prefix collisions, negative sizes, and checksum format
errors. Return every problem as a structured `Diagnostic` rather than raising
for content issues.

### compute_checksums

Hash each file payload with SHA-256, encode strings as UTF-8, accept bytes or
bytearray payloads unchanged, and return artifact rows sorted by POSIX path.
Empty payloads are valid and produce the standard empty-input digest.

### release_plan

Re-validate a manifest and return a deterministic five-phase simulated plan
with an explicit channel gate, artifact staging order, simulated publish
step, and final checksum verification. The plan never performs I/O.

## Contents

A publication manifest is canonical JSON with sorted keys and five members:

| Member | Shape | Meaning |
|--------|-------|---------|
| `schema` | `"mam-publish/1"` | Format identifier included in the digest |
| `package` | string | Validated package name |
| `version` | string | Exact semver release version |
| `channel` | string | Release channel controlling pre-release eligibility |
| `tag` | string | Release tag, always `v` followed by the version |
| `artifacts` | array | Records with `path`, `size`, and `sha256`, sorted by path |
| `digest` | 64 hex chars | SHA-256 of the payload without `digest` |

## Channels and Versions

| Channel | Order | Accepts final versions | Accepts pre-release versions |
|---------|-------|------------------------|------------------------------|
| `nightly` | 1 | Yes | Yes |
| `beta` | 2 | No | Yes |
| `stable` | 3 | Yes | No |

- Versions follow semver with numeric `MAJOR.MINOR.PATCH`, no leading zeros,
  dot-separated pre-release identifiers, and optional build metadata.
- `stable` forbids pre-release suffixes; `beta` requires one; `nightly`
  accepts either so night builds can precede a beta cut.
- A tag is always `v` plus the exact version string; any other tag is
  rejected even if it looks similar.

## Integrity

- Every artifact checksum is lowercase SHA-256 hex over exact payload bytes;
  UTF-8 strings are encoded with `utf-8` before hashing.
- Manifest digests use canonical JSON with `sort_keys=True` and compact
  separators so equal manifests have byte-identical serialization.
- Path rules reject absolute paths, backslashes, empty segments, `.` and `..`
  segments, trailing slashes, control characters, and paths over 256 chars.
- A path that is also a directory prefix of another path is a conflict, for
  example `bin` and `bin/tool`, and is reported before a manifest is built.
- Artifact validation reports all findings at once; `build_manifest` converts
  any finding into `PublishError` with the full diagnostic tuple.

## Rules

- Container and value type mistakes raise `TypeError`; invalid names, versions,
  tags, channels, paths, and artifact content raise `PublishError` or appear
  in `ArtifactReport.diagnostics`.
- Package names match `[a-z0-9][a-z0-9._-]{0,63}`; versions match strict
  semver; channels are limited to `nightly`, `beta`, and `stable`.
- File maps must contain at least one entry and keys must be strings; payloads
  must be `str`, `bytes`, or `bytearray`.
- Records returned by `compute_checksums` are sorted by path; manifest
  artifacts must be in strictly sorted unique path order.
- Release steps use consecutive order numbers starting at 1 and include every
  validation gate before the simulated publish step.
- All operations are pure: inputs are never mutated and no network, filesystem,
  clock, environment, or random source is used.

## Workflow

```mermaid
flowchart TD
    A[package version channel tag files] --> B{identity valid}
    B -->|no| X[raise PublishError or TypeError]
    B -->|yes| C[compute SHA-256 and sizes]
    C --> D[sort artifact rows by path]
    D --> E{paths and rows valid}
    E -->|no| F[raise PublishError with diagnostics]
    E -->|yes| G[build PublicationManifest and digest]
    G --> H[validate_artifacts report]
    H --> I{report ok}
    I -->|no| J[reject before release]
    I -->|yes| K[release_plan ordered steps]
    K --> L[manifest verification]
    L --> M[channel gate]
    M --> N[stage artifacts sorted by path]
    N --> O[simulated publish]
    O --> P[checksum re-verification]
```

## Python

```python
"""Deterministic package publication manifest tooling (stdlib only)."""

import hashlib
import json
import re
from dataclasses import dataclass
from typing import Any, Mapping, Sequence

SCHEMA = "mam-publish/1"
CHANNEL_ORDER = ("nightly", "beta", "stable")
PACKAGE_RE = re.compile(r"^[a-z0-9][a-z0-9._-]{0,63}$")
SHA256_RE = re.compile(r"^[0-9a-f]{64}$")
VERSION_RE = re.compile(
    r"^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)"
    r"(?:-((?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*)(?:\.(?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*))*))?"
    r"(?:\+([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$"
)


@dataclass(frozen=True)
class Diagnostic:
    """Structured publication validation finding."""
    code: str
    path: str
    message: str


class PublishError(ValueError):
    """Semantic publication failure carrying immutable diagnostics."""

    def __init__(self, diagnostics: Sequence[Diagnostic]) -> None:
        self.diagnostics = tuple(diagnostics)
        super().__init__("; ".join(f"{d.code}: {d.message}" for d in self.diagnostics))


@dataclass(frozen=True)
class ArtifactRecord:
    """One published file with exact size and SHA-256 digest."""
    path: str
    size: int
    sha256: str

    def to_dict(self) -> dict[str, Any]:
        return {"path": self.path, "size": self.size, "sha256": self.sha256}


@dataclass(frozen=True)
class ArtifactReport:
    """Result of validating artifact records."""
    ok: bool
    count: int
    total_bytes: int
    duplicates: tuple[str, ...]
    conflicts: tuple[tuple[str, str], ...]
    diagnostics: tuple[Diagnostic, ...]


@dataclass(frozen=True)
class PublicationManifest:
    """Immutable publication manifest with canonical JSON serialization."""
    package: str
    version: str
    channel: str
    tag: str
    artifacts: tuple[ArtifactRecord, ...]

    def payload(self) -> dict[str, Any]:
        return {"schema": SCHEMA, "package": self.package, "version": self.version,
                "channel": self.channel, "tag": self.tag,
                "artifacts": [row.to_dict() for row in self.artifacts]}

    def canonical_json(self) -> str:
        return json.dumps(self.payload(), sort_keys=True, separators=(",", ":"), ensure_ascii=True)

    def digest(self) -> str:
        return hashlib.sha256(self.canonical_json().encode("utf-8")).hexdigest()

    def to_dict(self) -> dict[str, Any]:
        return {**self.payload(), "digest": self.digest()}

    def to_json(self) -> str:
        return json.dumps(self.to_dict(), sort_keys=True, separators=(",", ":"), ensure_ascii=True)


@dataclass(frozen=True)
class PlanStep:
    """One ordered simulated release step."""
    order: int
    action: str
    detail: str


@dataclass(frozen=True)
class ReleasePlan:
    """Deterministic simulated release plan."""
    package: str
    version: str
    tag: str
    channel: str
    manifest_digest: str
    artifact_count: int
    total_bytes: int
    channel_order: tuple[str, ...]
    steps: tuple[PlanStep, ...]
    blocked: bool = False
    diagnostics: tuple[Diagnostic, ...] = ()


def _diag(code: str, path: str, message: str) -> Diagnostic:
    return Diagnostic(code, path, message)


def _semver(version: Any) -> re.Match[str]:
    if not isinstance(version, str):
        raise TypeError("version must be a string")
    match = VERSION_RE.match(version)
    if not match:
        raise PublishError([_diag("invalid_version", "", f"version is not strict semver: {version!r}")])
    return match


def _package(name: Any) -> str:
    if not isinstance(name, str):
        raise TypeError("package name must be a string")
    if not PACKAGE_RE.match(name):
        raise PublishError([_diag("invalid_package", "", f"invalid package name {name!r}")])
    return name


def _channel(channel: Any, version: str) -> str:
    if not isinstance(channel, str):
        raise TypeError("channel must be a string")
    if channel not in CHANNEL_ORDER:
        raise PublishError([_diag("invalid_channel", "", f"unknown channel {channel!r}")])
    prerelease = bool(_semver(version).group(4))
    if channel == "stable" and prerelease:
        raise PublishError([_diag("channel_mismatch", "", f"stable channel rejects pre-release {version}")])
    if channel == "beta" and not prerelease:
        raise PublishError([_diag("channel_mismatch", "", f"beta channel requires a pre-release version, got {version}")])
    return channel


def _tag(version: str, tag: Any) -> str:
    expected = f"v{version}"
    if tag is None:
        return expected
    if not isinstance(tag, str):
        raise TypeError("tag must be a string or None")
    if tag != expected:
        raise PublishError([_diag("invalid_tag", "", f"tag must be {expected!r}, got {tag!r}")])
    return tag


def _check_path(path: Any) -> list[Diagnostic]:
    if not isinstance(path, str):
        raise TypeError("artifact path must be a string")
    problems: list[Diagnostic] = []
    if not path:
        return [_diag("invalid_path", "", "artifact path must not be empty")]
    if len(path) > 256:
        problems.append(_diag("invalid_path", path, "artifact path exceeds 256 characters"))
    if path.startswith("/") or path.startswith("\\"):
        problems.append(_diag("unsafe_path", path, "artifact path must be relative"))
    if "\\" in path:
        problems.append(_diag("unsafe_path", path, "artifact path must use POSIX separators"))
    if "\x00" in path or any(ord(ch) < 32 for ch in path):
        problems.append(_diag("invalid_path", path, "artifact path contains control characters"))
    if path.endswith("/"):
        problems.append(_diag("invalid_path", path, "artifact path must name a file, not a directory"))
    parts = path.split("/")
    if any(part in ("", ".", "..") for part in parts) and path:
        problems.append(_diag("unsafe_path", path, "artifact path has empty, dot, or parent segments"))
    return problems


def _path_conflicts(paths: Sequence[str]) -> list[tuple[str, str]]:
    known = set(paths)
    conflicts: list[tuple[str, str]] = []
    for path in sorted(known):
        parts = path.split("/")
        for index in range(1, len(parts)):
            ancestor = "/".join(parts[:index])
            if ancestor in known:
                conflicts.append((ancestor, path))
    return sorted(set(conflicts))


def compute_checksums(files: Mapping[str, str | bytes | bytearray]) -> tuple[ArtifactRecord, ...]:
    """Hash every file payload and return records sorted by path."""
    if not isinstance(files, Mapping):
        raise TypeError("files must be a mapping")
    if not files:
        raise PublishError([_diag("empty_files", "", "at least one file is required")])
    diagnostics: list[Diagnostic] = []
    rows: list[ArtifactRecord] = []
    for path in sorted(files):
        diagnostics.extend(_check_path(path))
        payload = files[path]
        if isinstance(payload, str):
            data = payload.encode("utf-8")
        elif isinstance(payload, (bytes, bytearray)):
            data = bytes(payload)
        else:
            raise TypeError(f"payload for {path!r} must be str, bytes, or bytearray")
        rows.append(ArtifactRecord(path, len(data), hashlib.sha256(data).hexdigest()))
    for left, right in _path_conflicts([row.path for row in rows]):
        diagnostics.append(_diag("path_conflict", right, f"{right!r} collides with file path {left!r}"))
    if diagnostics:
        raise PublishError(diagnostics)
    return tuple(rows)


def validate_artifacts(artifacts: Sequence[ArtifactRecord | Mapping[str, Any]]) -> ArtifactReport:
    """Validate artifact records for shape, paths, duplicates, and checksums."""
    if isinstance(artifacts, (str, bytes)) or not isinstance(artifacts, Sequence):
        raise TypeError("artifacts must be a sequence of records or mappings")
    diagnostics: list[Diagnostic] = []
    rows: list[ArtifactRecord] = []
    for item in artifacts:
        if isinstance(item, ArtifactRecord):
            path, size, digest = item.path, item.size, item.sha256
        elif isinstance(item, Mapping):
            if set(item) != {"path", "size", "sha256"}:
                diagnostics.append(_diag("invalid_artifact", "", "artifact mapping must have path, size, and sha256"))
                continue
            path, size, digest = item["path"], item["size"], item["sha256"]
        else:
            raise TypeError("artifact entries must be ArtifactRecord or mapping")
        if not isinstance(path, str):
            raise TypeError("artifact path must be a string")
        diagnostics.extend(_check_path(path))
        if isinstance(size, bool) or not isinstance(size, int):
            diagnostics.append(_diag("invalid_size", path, "artifact size must be a non-negative integer"))
        elif size < 0:
            diagnostics.append(_diag("invalid_size", path, "artifact size must not be negative"))
        if not isinstance(digest, str):
            raise TypeError("artifact sha256 must be a string")
        if not SHA256_RE.match(digest):
            diagnostics.append(_diag("invalid_checksum", path, "sha256 must be 64 lowercase hex characters"))
        rows.append(ArtifactRecord(path, size if isinstance(size, int) and not isinstance(size, bool) else 0, digest))
    seen: dict[str, int] = {}
    for row in rows:
        seen[row.path] = seen.get(row.path, 0) + 1
    duplicates = tuple(sorted(path for path, count in seen.items() if count > 1))
    for path in duplicates:
        diagnostics.append(_diag("duplicate_path", path, f"artifact path {path!r} appears more than once"))
    conflicts = tuple(_path_conflicts([row.path for row in rows]))
    for left, right in conflicts:
        diagnostics.append(_diag("path_conflict", right, f"{right!r} collides with file path {left!r}"))
    total = sum(row.size for row in rows if isinstance(row.size, int) and row.size >= 0)
    diagnostics.sort(key=lambda d: (d.code, d.path, d.message))
    return ArtifactReport(not diagnostics, len(rows), total, duplicates, conflicts, tuple(diagnostics))


def build_manifest(package: str, version: str, files: Mapping[str, str | bytes | bytearray],
                   channel: str = "stable", tag: str | None = None) -> PublicationManifest:
    """Build a validated canonical publication manifest from source files."""
    _package(package)
    _semver(version)
    channel = _channel(channel, version)
    resolved_tag = _tag(version, tag)
    records = compute_checksums(files)
    report = validate_artifacts(records)
    if not report.ok:
        raise PublishError(report.diagnostics)
    return PublicationManifest(package, version, channel, resolved_tag, records)


def release_plan(manifest: PublicationManifest) -> ReleasePlan:
    """Validate a manifest and return an ordered simulated release plan."""
    if not isinstance(manifest, PublicationManifest):
        raise TypeError("manifest must be a PublicationManifest")
    diagnostics = list(_check_path(manifest.package))
    if not isinstance(manifest.package, str) or not PACKAGE_RE.match(manifest.package):
        diagnostics.append(_diag("invalid_package", "", f"invalid package name {manifest.package!r}"))
    try:
        _semver(manifest.version)
        _channel(manifest.channel, manifest.version)
        _tag(manifest.version, manifest.tag)
    except (PublishError, TypeError) as exc:
        diagnostics.extend(exc.diagnostics if isinstance(exc, PublishError) else [_diag("invalid_manifest", "", str(exc))])
    report = validate_artifacts(manifest.artifacts)
    diagnostics.extend(report.diagnostics)
    if [row.path for row in manifest.artifacts] != sorted({row.path for row in manifest.artifacts}):
        diagnostics.append(_diag("unsorted_artifacts", "", "manifest artifacts must be sorted by unique path"))
    if diagnostics:
        unique = tuple(dict.fromkeys(diagnostics))
        return ReleasePlan(manifest.package, manifest.version, manifest.tag, manifest.channel,
                           manifest.digest(), len(manifest.artifacts),
                           sum(row.size for row in manifest.artifacts), CHANNEL_ORDER, (), True, unique)
    steps: list[PlanStep] = [
        PlanStep(1, "verify_manifest", f"verify manifest digest {manifest.digest()}"),
        PlanStep(2, "channel_gate", f"route {manifest.package} {manifest.version} to {manifest.channel} (order {CHANNEL_ORDER.index(manifest.channel) + 1})"),
    ]
    order = len(steps)
    for row in manifest.artifacts:
        order += 1
        steps.append(PlanStep(order, "stage_artifact", f"stage {row.path} ({row.size} bytes, sha256 {row.sha256})"))
    order += 1
    steps.append(PlanStep(order, "publish_simulated", f"publish {manifest.tag} to {manifest.channel}; no network call is made"))
    order += 1
    steps.append(PlanStep(order, "verify_checksums", f"recompute sha256 for {len(manifest.artifacts)} staged artifacts"))
    return ReleasePlan(manifest.package, manifest.version, manifest.tag, manifest.channel,
                       manifest.digest(), len(manifest.artifacts), report.total_bytes, CHANNEL_ORDER, tuple(steps))
```

## Tests

### Input

```yaml
package: mam-summarizer
version: 1.4.2
channel: stable
tag: v1.4.2
files:
  CHANGELOG.md: "# Changelog\n"
  mam_summarizer/__init__.py: "VERSION = '1.4.2'\n"
```

### Expected

```yaml
ok: true
artifact_count: 2
channel_order: [nightly, beta, stable]
```

```python
def _expect_error(error_type, call):
    try:
        call()
    except error_type as exc:
        return exc
    raise AssertionError(f"expected {error_type.__name__}")


def _manifest(channel="stable", version="1.4.2", files=None):
    return build_manifest("mam-summarizer", version,
                          files or {"CHANGELOG.md": "# Changelog\n", "mam_summarizer/__init__.py": "VERSION = '1.4.2'\n"},
                          channel=channel)


def test_compute_checksums_hashes_bytes_and_sorts():
    rows = compute_checksums({"b.txt": b"beta", "a.txt": "", "c.txt": "caf\u00e9"})
    assert [row.path for row in rows] == ["a.txt", "b.txt", "c.txt"]
    assert rows[0].sha256 == hashlib.sha256(b"").hexdigest() and rows[0].size == 0
    assert rows[1] == ArtifactRecord("b.txt", 4, hashlib.sha256(b"beta").hexdigest())
    assert rows[2].size == 5 and rows[2].sha256 == hashlib.sha256("caf\u00e9".encode("utf-8")).hexdigest()
    with_bytes = compute_checksums({"x": bytearray(b"abc")})
    assert with_bytes[0].sha256 == hashlib.sha256(b"abc").hexdigest()
    _expect_error(PublishError, lambda: compute_checksums({}))
    _expect_error(TypeError, lambda: compute_checksums(["a"]))
    _expect_error(TypeError, lambda: compute_checksums({"a": 1}))


def test_path_safety_and_conflicts():
    for bad in ("/etc/passwd", "../x", "a/../b", "a//b", "a/", "a\\b", "./a", "a\x00b", "x" * 257):
        error = _expect_error(PublishError, lambda v=bad: compute_checksums({v: b"x"}))
        assert any(d.code in ("invalid_path", "unsafe_path") for d in error.diagnostics)
    conflict = _expect_error(PublishError, lambda: compute_checksums({"bin": b"a", "bin/tool": b"b"}))
    assert [d.code for d in conflict.diagnostics] == ["path_conflict"]
    assert "bin/tool" in conflict.diagnostics[0].path


def test_version_tag_channel_validation():
    build_manifest("app", "1.0.0", {"a": "x"}, channel="stable", tag="v1.0.0")
    build_manifest("app", "2.0.0-beta.1", {"a": "x"}, channel="beta")
    build_manifest("app", "2.0.0-beta.1", {"a": "x"}, channel="nightly")
    build_manifest("app", "2.0.0", {"a": "x"}, channel="nightly")
    _expect_error(PublishError, lambda: build_manifest("app", "1.0", {"a": "x"}))
    _expect_error(PublishError, lambda: build_manifest("app", "1.0.0", {"a": "x"}, channel="stable", tag="1.0.0"))
    _expect_error(PublishError, lambda: build_manifest("app", "1.0.0", {"a": "x"}, channel="stable", tag="v1.0.1"))
    _expect_error(PublishError, lambda: build_manifest("App", "1.0.0", {"a": "x"}))
    _expect_error(PublishError, lambda: build_manifest("app", "1.0.0", {"a": "x"}, channel="lts"))
    _expect_error(PublishError, lambda: build_manifest("app", "1.0.0-rc.1", {"a": "x"}, channel="stable"))
    _expect_error(PublishError, lambda: build_manifest("app", "1.0.0", {"a": "x"}, channel="beta"))
    _expect_error(TypeError, lambda: build_manifest("app", 1, {"a": "x"}))
    _expect_error(TypeError, lambda: build_manifest("app", "1.0.0", {"a": "x"}, channel=1))
    _expect_error(TypeError, lambda: build_manifest("app", "1.0.0", {"a": "x"}, tag=1))


def test_manifest_is_deterministic_and_validated():
    first = _manifest()
    second = build_manifest("mam-summarizer", "1.4.2",
                            {"mam_summarizer/__init__.py": "VERSION = '1.4.2'\n", "CHANGELOG.md": "# Changelog\n"})
    assert first == second and first.to_json() == second.to_json()
    assert len(first.digest()) == 64 and first.to_dict()["digest"] == first.digest()
    assert [row.path for row in first.artifacts] == ["CHANGELOG.md", "mam_summarizer/__init__.py"]
    other = build_manifest("mam-summarizer", "1.4.2", {"CHANGELOG.md": "# Changelog\n"}, channel="nightly")
    assert other.channel == "nightly" and other.tag == "v1.4.2"
    assert other.digest() != first.digest()
    assert first.payload() == second.payload()
    row = first.artifacts[1]
    assert row.size == len("VERSION = '1.4.2'\n")
    assert row.sha256 == hashlib.sha256(b"VERSION = '1.4.2'\n").hexdigest()


def test_validate_artifacts_reports_all_findings():
    good = compute_checksums({"a.txt": "a", "b.txt": "bb"})
    report = validate_artifacts(good)
    assert report.ok is True and report.count == 2 and report.total_bytes == 3
    assert report.duplicates == () and report.conflicts == () and report.diagnostics == ()
    bad = validate_artifacts([
        {"path": "a.txt", "size": 1, "sha256": "0" * 64},
        {"path": "a.txt", "size": 2, "sha256": "0" * 64},
        {"path": "dir", "size": -1, "sha256": "XYZ"},
        {"path": "dir/file", "size": 3, "sha256": "1" * 64},
        {"path": "../evil", "size": 4, "sha256": "2" * 64},
    ])
    assert bad.ok is False and bad.count == 5
    codes = [d.code for d in bad.diagnostics]
    for code in ("duplicate_path", "invalid_size", "invalid_checksum", "path_conflict", "unsafe_path"):
        assert code in codes
    assert bad.duplicates == ("a.txt",) and bad.conflicts == (("dir", "dir/file"),)
    assert report.total_bytes == 3
    _expect_error(TypeError, lambda: validate_artifacts("not-a-list"))
    _expect_error(TypeError, lambda: validate_artifacts([42]))
    malformed = validate_artifacts([{"path": "a", "size": 1}])
    assert malformed.ok is False and malformed.diagnostics[0].code == "invalid_artifact"


def test_release_plan_order_and_blocked_manifest():
    manifest = _manifest()
    plan = release_plan(manifest)
    assert plan.blocked is False and plan.diagnostics == ()
    assert plan.channel == "stable" and plan.tag == "v1.4.2"
    assert plan.channel_order == ("nightly", "beta", "stable")
    assert plan.artifact_count == 2 and plan.total_bytes == len("# Changelog\n") + len("VERSION = '1.4.2'\n")
    assert [step.order for step in plan.steps] == list(range(1, len(plan.steps) + 1))
    assert [step.action for step in plan.steps] == [
        "verify_manifest", "channel_gate", "stage_artifact", "stage_artifact",
        "publish_simulated", "verify_checksums"]
    assert plan.steps[2].detail.startswith("stage CHANGELOG.md")
    assert "no network call" in plan.steps[4].detail
    assert plan.manifest_digest == manifest.digest()
    _expect_error(TypeError, lambda: release_plan("manifest"))
    tampered = PublicationManifest("mam-summarizer", "1.4.2", "stable", "v1.4.2",
                                   (ArtifactRecord("a", 1, "0" * 64), ArtifactRecord("a", 1, "0" * 64)))
    blocked = release_plan(tampered)
    assert blocked.blocked is True and blocked.steps == ()
    assert "duplicate_path" in [d.code for d in blocked.diagnostics]
    mismatched = PublicationManifest("mam-summarizer", "2.0.0-beta.1", "stable", "v2.0.0-beta.1",
                                     (ArtifactRecord("a", 1, "0" * 64),))
    assert release_plan(mismatched).blocked is True


def _run_tests():
    tests = [
        test_compute_checksums_hashes_bytes_and_sorts,
        test_path_safety_and_conflicts,
        test_version_tag_channel_validation,
        test_manifest_is_deterministic_and_validated,
        test_validate_artifacts_reports_all_findings,
        test_release_plan_order_and_blocked_manifest,
    ]
    for test in tests:
        test()
    print(f"PASS: {len(tests)} publisher tests")


_run_tests()
```

## Examples

### Build a stable manifest and inspect its digest

```python
manifest = build_manifest(
    "mam-summarizer",
    "1.4.2",
    {"CHANGELOG.md": "# Changelog\n", "mam_summarizer/__init__.py": "VERSION = '1.4.2'\n"},
    channel="stable",
)
print("manifest:", manifest.package, manifest.version, manifest.tag)
print("digest:", manifest.digest())
for row in manifest.artifacts:
    print(" ", row.path, row.size, row.sha256[:12])
```

### Validate a beta pre-release and show its release plan

```python
beta = build_manifest("mam-summarizer", "1.5.0-beta.1", {"CHANGELOG.md": "beta\n"}, channel="beta")
report = validate_artifacts(beta.artifacts)
print("artifacts ok:", report.ok, "count:", report.count, "bytes:", report.total_bytes)
plan = release_plan(beta)
for step in plan.steps:
    print(step.order, step.action, "->", step.detail)
print("blocked:", plan.blocked, "channel order:", plan.channel_order)
```

### Show rejected inputs with structured diagnostics

```python
attempts = (
    ("bad tag", lambda: build_manifest("app", "1.0.0", {"a": "x"}, tag="release-1.0.0")),
    ("beta final", lambda: build_manifest("app", "1.0.0", {"a": "x"}, channel="beta")),
    ("unsafe path", lambda: compute_checksums({"../secret": "x"})),
    ("collision", lambda: compute_checksums({"bin": "x", "bin/tool": "y"})),
)
for label, attempt in attempts:
    try:
        attempt()
    except PublishError as exc:
        print(label, "->", [d.code for d in exc.diagnostics])
```

## Conformance

| Requirement | Status | Evidence |
|-------------|--------|----------|
| Frontmatter identity and capabilities | Conformant | `example-package-publisher`, version `2.0.0`, four capabilities |
| Deterministic publication manifest | Conformant | Canonical JSON, sorted rows, stable digest tested |
| File sizes and SHA-256 checksums | Conformant | Empty, bytes, UTF-8, bytearray, and known digest tests |
| Version, tag, and channel validation | Conformant | Semver, tag mismatch, prerelease channel matrix tested |
| Artifact validation and duplicates | Conformant | Duplicate, conflict, malformed, and unsafe path tests |
| Release plan order and channel | Conformant | Ordered phases, staging order, blocked manifest tests |
| No real publishing or network | Conformant | Pure functions; no sockets, files, clock, or environment |
| Structured diagnostics | Conformant | Frozen `Diagnostic`, `PublishError`, `ArtifactReport` |

## Failure Modes

| Condition | Behavior | Recovery |
|-----------|----------|----------|
| Invalid package name or semver version | Raises `PublishError` with `invalid_package` or `invalid_version` | Use lowercase name and strict three-part semver |
| Stable channel with pre-release or beta with final | Raises `PublishError` with `channel_mismatch` | Pick a channel matching the version suffix |
| Unknown channel | Raises `PublishError` with `invalid_channel` | Use `nightly`, `beta`, or `stable` |
| Tag differs from `v{version}` | Raises `PublishError` with `invalid_tag` | Omit tag or pass the exact expected tag |
| Empty file map | Raises `PublishError` with `empty_files` | Supply at least one file |
| Unsafe or invalid artifact path | Raises `PublishError` listing `unsafe_path` or `invalid_path` | Use relative POSIX file paths without dot segments |
| File path collides with directory prefix | Raises `PublishError` with `path_conflict` | Rename the file or move children under another directory |
| Duplicate artifact record | `validate_artifacts` reports `duplicate_path`; `release_plan` blocks | Keep one record per path |
| Manifest mutated into inconsistent state | `release_plan` returns `blocked=True` with diagnostics and no steps | Rebuild the manifest with `build_manifest` |
| Wrong container or payload type | Raises `TypeError` before producing output | Pass mappings, sequences, strings, or bytes |

## Quick Reference

| API | Signature | Returns |
|-----|-----------|---------|
| `compute_checksums` | `compute_checksums(files)` | Tuple of sorted `ArtifactRecord` |
| `validate_artifacts` | `validate_artifacts(artifacts)` | `ArtifactReport` |
| `build_manifest` | `build_manifest(package, version, files, channel="stable", tag=None)` | `PublicationManifest` |
| `release_plan` | `release_plan(manifest)` | `ReleasePlan` with ordered `PlanStep` records |

## Related Modules

- [Summarizer Package Manifest](./package.mam) — artifact manifest whose bytes are published
- [Dependency Lockfile Package](./lockfile.mam) — pinned dependency checksums for a release
- [Package Installer Plan](./installer.mam) — install layout for the published artifact set
- [Package Compatibility Matrix](./compatibility.mam) — version compatibility and upgrade planning
- [Package System](../system.mam) — composition root for this example folder

## References

- [MAM Specification](../../../../plan-doc/full-mam.md)
- [Package templates](../../../templates/package/)
- [Summarizer Package Manifest](./package.mam)
- [Dependency Lockfile Package](./lockfile.mam)
