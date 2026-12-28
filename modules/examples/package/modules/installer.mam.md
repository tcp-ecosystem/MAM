---
# MAM Metadata
id: example-package-installer
name: Package Installer Plan
version: 2.0.0
type: package

author: MAM Team

description: >
  Deterministic install planner that maps package manifest files to a safe
  target layout, rejects traversal, duplicate, and collision hazards, audits
  filesystem modes and ownership expectations, verifies simulated installed
  layouts against checksums, and emits an ordered rollback plan with no real
  filesystem side effects.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - package
  - installer
  - layout

dependencies: []

capabilities:
  - plan_install
  - verify_layout
  - permission_audit
  - rollback_plan

permissions:
  filesystem:
    - read
---

# Package Installer Plan

## Purpose

An installer is a deterministic mapping from package files to absolute
destinations plus the order in which directories, files, and cleanup steps
must happen. This module computes that mapping from an in-memory manifest,
validates prefix and relative path safety, rejects duplicate sources or
destinations and file-versus-directory collisions, and records every planned
file with its mode, optional size, and optional SHA-256 digest.

Nothing is written to disk. `verify_layout` compares a simulated observed
layout against the plan to find missing, unexpected, modified, and wrong-mode
entries, `permission_audit` reviews file modes and owner/group expectations
against a conservative policy, and `rollback_plan` reverses installation
order so files are removed before the directories that contain them.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| prefix | string | Yes | Absolute install prefix such as `/opt/mam` or `/` |
| manifest | object | Yes | Package identity, files, optional directories and ownership |
| existing | object | No | Sequence or mapping of relative paths that already exist |
| observed | object | Yes | Map of installed relative file path to observed attributes |
| plan | object | Yes | An `InstallPlan` produced by `plan_install` |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| plan | object | `InstallPlan` with ordered steps, files, directories, and digest |
| report | object | `LayoutReport` with matched, missing, unexpected, modified, mode findings |
| audit | object | `PermissionReport` with findings and resolved owner/group expectations |
| rollback | object | `RollbackPlan` with ordered removal steps and plan digest |

## Capabilities

### plan_install

Validate the install prefix and manifest, resolve destinations from sources,
inherit parent directories, reject path hazards and collisions, and return an
`InstallPlan` whose steps create directories parent-first and then install
files in sorted destination order.

### verify_layout

Compare a simulated observed layout against planned files. Report missing
files, unexpected files, checksum or size differences, and mode differences
as structured findings without touching the real filesystem.

### permission_audit

Audit every planned file mode against an allowlist of `0644` and `0755`,
flag write bits for group or others, special bits, executables outside `bin/`
or `sbin/` as warnings, and report owner/group expectations including missing
or incompatible ownership pairs.

### rollback_plan

Produce a deterministic reverse plan: planned files are removed in descending
destination order, then created directories are removed deepest-first in
reverse creation order. The rollback references the original plan digest.

## Install Layout

- The install prefix must be absolute, POSIX, and free of `.` or `..`
  segments; a trailing slash is stripped and `/` is accepted as the root.
- Manifest `source` paths are archive-relative POSIX paths; a file's
  destination is its explicit `target` or its `source` when `target` is
  omitted. Both are validated with the same relative-path rules.
- Directories created by the plan are the explicit `directories` entries plus
  every unique parent directory of every destination, ordered parent-first.
- File steps are ordered by destination ascending; directory steps are ordered
  by segment depth then lexicographically.
- Modes accept octal strings such as `"0644"` or `"755"` and integers from 0
  through `0o777`; omitted file modes default to `0644`.

## Integrity

- The manifest digest is the SHA-256 of canonical compact JSON of the supplied
  manifest mapping with sorted keys.
- The plan digest covers prefix, identity, owner, group, manifest digest,
  ordered file rows with mode/size/digest, and ordered directories.
- File digests, when present in the manifest or observed layout, must be
  64 lowercase hex characters and are compared exactly.
- Verification checks size only when both expected and observed sizes are
  present; digest and mode are required from observed entries and absence is
  reported as unverified.
- No module function opens, creates, moves, or deletes a file; simulation is
  performed entirely on in-memory mappings.

## Rules

- Wrong container types raise `TypeError`; semantic manifest, path, collision,
  or mode errors raise `InstallError` carrying frozen `Diagnostic` records.
- Relative paths reject absolute roots, backslashes, empty, dot, and parent
  segments, trailing slashes, NUL or control characters, and length over 256.
- Duplicate sources, duplicate destinations, duplicate explicit directories,
  destination-inside-existing collisions, and file-versus-directory prefix
  collisions are rejected with distinct diagnostic codes.
- Existing paths mean existing files: any destination or planned directory
  equal to an existing path is a collision.
- `permission_audit` is advisory except for errors; warnings such as an
  executable outside `bin/` do not make the report fail.
- All outputs are frozen dataclasses; functions never mutate inputs.

## Workflow

```mermaid
flowchart TD
    A[prefix and manifest] --> B{prefix and shapes valid}
    B -->|no| X[raise TypeError or InstallError]
    B -->|yes| C[validate sources targets modes hashes]
    C --> D{duplicates or conflicts}
    D -->|yes| X
    D -->|no| E[collect parent directories]
    E --> F[sort directories parents first]
    F --> G[sort files by destination]
    G --> H[InstallPlan with digest and steps]
    H --> I[verify_layout against observed]
    H --> J[permission_audit modes and ownership]
    H --> K[rollback_plan reverse order]
    I --> L[LayoutReport]
    J --> M[PermissionReport]
    K --> N[RollbackPlan]
```

## Python

```python
"""Deterministic simulated package installer planner (stdlib only)."""

import hashlib
import json
import re
from dataclasses import dataclass
from typing import Any, Mapping, Sequence

NAME_RE = re.compile(r"^[a-z0-9][a-z0-9._-]{0,63}$")
VERSION_RE = re.compile(r"^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$")
SHA256_RE = re.compile(r"^[0-9a-f]{64}$")
USER_RE = re.compile(r"^[a-z_][a-z0-9_-]{0,31}$")
MODE_STR_RE = re.compile(r"^[0-7]{3,4}$")
ALLOWED_MODES = (0o644, 0o755)
BIN_PREFIXES = ("bin/", "sbin/")


@dataclass(frozen=True)
class Diagnostic:
    """Structured installer validation diagnostic."""
    code: str
    severity: str
    path: str
    message: str


class InstallError(ValueError):
    """Semantic install planning failure carrying immutable diagnostics."""

    def __init__(self, diagnostics: Sequence[Diagnostic]) -> None:
        self.diagnostics = tuple(diagnostics)
        super().__init__("; ".join(f"{d.code}: {d.message}" for d in self.diagnostics))


@dataclass(frozen=True)
class PlannedFile:
    """One file to install at a destination relative to the prefix."""
    source: str
    destination: str
    mode: int
    size: int | None
    sha256: str | None

    def mode_text(self) -> str:
        return f"{self.mode:04o}"


@dataclass(frozen=True)
class PlanStep:
    """One ordered install operation."""
    order: int
    action: str
    path: str
    mode: str | None = None


@dataclass(frozen=True)
class InstallPlan:
    """Immutable deterministic install plan."""
    prefix: str
    package: str
    version: str
    owner: str | None
    group: str | None
    manifest_digest: str
    directories: tuple[str, ...]
    files: tuple[PlannedFile, ...]
    steps: tuple[PlanStep, ...]

    def payload(self) -> dict[str, Any]:
        return {
            "prefix": self.prefix, "package": self.package, "version": self.version,
            "owner": self.owner, "group": self.group, "manifest_digest": self.manifest_digest,
            "directories": list(self.directories),
            "files": [{"source": f.source, "destination": f.destination,
                       "mode": f.mode_text(), "size": f.size, "sha256": f.sha256}
                      for f in self.files],
        }

    def digest(self) -> str:
        encoded = json.dumps(self.payload(), sort_keys=True, separators=(",", ":"), ensure_ascii=True)
        return hashlib.sha256(encoded.encode("utf-8")).hexdigest()

    def install_path(self, destination: str) -> str:
        return f"{self.prefix.rstrip('/')}/{destination}"


@dataclass(frozen=True)
class LayoutReport:
    """Result of comparing an observed layout with a plan."""
    ok: bool
    matched: tuple[str, ...]
    missing: tuple[str, ...]
    unexpected: tuple[str, ...]
    modified: tuple[tuple[str, str, str], ...]
    mode_mismatches: tuple[tuple[str, str, str], ...]
    diagnostics: tuple[Diagnostic, ...]


@dataclass(frozen=True)
class AuditFinding:
    """One permission or ownership audit finding."""
    code: str
    severity: str
    path: str
    message: str


@dataclass(frozen=True)
class PermissionReport:
    """Result of auditing file modes and ownership expectations."""
    ok: bool
    expected_owner: str
    expected_group: str
    checked: int
    findings: tuple[AuditFinding, ...]


@dataclass(frozen=True)
class RollbackStep:
    """One ordered rollback operation."""
    order: int
    action: str
    path: str


@dataclass(frozen=True)
class RollbackPlan:
    """Deterministic reverse plan for removing an install."""
    package: str
    version: str
    prefix: str
    plan_digest: str
    file_count: int
    directory_count: int
    steps: tuple[RollbackStep, ...]


def _diag(code: str, path: str, message: str, severity: str = "error") -> Diagnostic:
    return Diagnostic(code, severity, path, message)


def _rel_problems(path: Any, role: str) -> list[Diagnostic]:
    if not isinstance(path, str):
        raise TypeError(f"{role} path must be a string")
    problems: list[Diagnostic] = []
    if not path or len(path) > 256:
        problems.append(_diag("invalid_path", path, f"{role} path must be 1 to 256 characters"))
    if path.startswith("/") or path.endswith("/") or "\\" in path:
        problems.append(_diag("unsafe_path", path, f"{role} path must be relative POSIX"))
    if any(ord(ch) < 32 for ch in path):
        problems.append(_diag("invalid_path", path, f"{role} path contains control characters"))
    if any(part in ("", ".", "..") for part in path.split("/")):
        problems.append(_diag("unsafe_path", path, f"{role} path has empty, dot, or parent segments"))
    return problems


def _check_prefix(prefix: Any) -> str:
    if not isinstance(prefix, str):
        raise TypeError("prefix must be a string")
    problems: list[Diagnostic] = []
    if not prefix.startswith("/"):
        problems.append(_diag("invalid_prefix", prefix, "install prefix must be absolute"))
    if "\\" in prefix or any(ord(ch) < 32 for ch in prefix) or "\x00" in prefix:
        problems.append(_diag("invalid_prefix", prefix, "install prefix must be clean POSIX"))
    trimmed = prefix.rstrip("/") if prefix != "/" else "/"
    if trimmed != "/" and any(part in ("", ".", "..") for part in trimmed.split("/")[1:]):
        problems.append(_diag("invalid_prefix", prefix, "install prefix has empty, dot, or parent segments"))
    if problems:
        raise InstallError(problems)
    return trimmed


def _parse_mode(value: Any, path: str, default: int | None = None) -> tuple[int | None, list[Diagnostic]]:
    if value is None:
        return default, []
    if isinstance(value, bool):
        raise TypeError("mode must be an octal string or integer")
    if isinstance(value, str):
        if not MODE_STR_RE.match(value):
            return None, [_diag("invalid_mode", path, f"mode {value!r} must be 3 or 4 octal digits")]
        return int(value, 8), []
    if isinstance(value, int):
        if not 0 <= value <= 0o777:
            return None, [_diag("invalid_mode", path, f"mode {value!r} is outside 0000..0777")]
        return value, []
    raise TypeError("mode must be an octal string or integer")


def _parents(destination: str) -> list[str]:
    parts = destination.split("/")
    return ["/".join(parts[:index]) for index in range(1, len(parts))]


def _creation_order(directories: Sequence[str]) -> tuple[str, ...]:
    return tuple(sorted(set(directories), key=lambda p: (p.count("/"), p)))


def plan_install(prefix: str, manifest: Mapping[str, Any],
                 existing: Sequence[str] | Mapping[str, Any] = ()) -> InstallPlan:
    """Validate manifest and build a deterministic simulated install plan."""
    prefix = _check_prefix(prefix)
    if not isinstance(manifest, Mapping):
        raise TypeError("manifest must be a mapping")
    if isinstance(existing, (str, bytes)):
        raise TypeError("existing must be a sequence or mapping of paths")
    existing_set = set(existing.keys() if isinstance(existing, Mapping) else existing)
    for item in existing_set:
        if not isinstance(item, str):
            raise TypeError("existing entries must be path strings")
    diagnostics: list[Diagnostic] = []
    allowed_keys = {"name", "version", "files", "directories", "owner", "group"}
    unknown = sorted(set(manifest) - allowed_keys)
    for key in unknown:
        diagnostics.append(_diag("unknown_manifest_field", "", f"unknown manifest field {key!r}"))
    name = manifest.get("name")
    if not isinstance(name, str) or not NAME_RE.match(name):
        diagnostics.append(_diag("invalid_package", "", f"invalid package name {name!r}"))
    version = manifest.get("version")
    if not isinstance(version, str) or not VERSION_RE.match(version):
        diagnostics.append(_diag("invalid_version", "", f"invalid package version {version!r}"))
    owner, group = manifest.get("owner"), manifest.get("group")
    if owner is not None and not isinstance(owner, str):
        raise TypeError("manifest owner must be a string or None")
    if group is not None and not isinstance(group, str):
        raise TypeError("manifest group must be a string or None")
    if owner is not None and not USER_RE.match(owner):
        diagnostics.append(_diag("invalid_owner", "", f"invalid owner {owner!r}"))
    if group is not None and not USER_RE.match(group):
        diagnostics.append(_diag("invalid_group", "", f"invalid group {group!r}"))
    directories_raw = manifest.get("directories", [])
    if isinstance(directories_raw, (str, bytes)) or not isinstance(directories_raw, Sequence):
        raise TypeError("manifest directories must be a sequence")
    explicit_directories: list[str] = []
    for entry in directories_raw:
        problems = _rel_problems(entry, "directory")
        diagnostics.extend(problems)
        if not problems:
            if entry in explicit_directories:
                diagnostics.append(_diag("duplicate_directory", entry, f"directory {entry!r} is listed twice"))
            explicit_directories.append(entry)
    files_raw = manifest.get("files")
    if isinstance(files_raw, (str, bytes)) or not isinstance(files_raw, Sequence):
        raise TypeError("manifest files must be a sequence")
    planned: list[PlannedFile] = []
    seen_sources: set[str] = set()
    seen_destinations: set[str] = set()
    for entry in files_raw:
        if not isinstance(entry, Mapping):
            raise TypeError("manifest file entries must be mappings")
        unknown_file = sorted(set(entry) - {"source", "target", "mode", "size", "sha256"})
        if unknown_file:
            diagnostics.append(_diag("unknown_file_field", str(entry.get("source", "")),
                                     f"unknown file fields: {', '.join(unknown_file)}"))
        source = entry.get("source")
        if not isinstance(source, str):
            raise TypeError("file source must be a string")
        source_problems = _rel_problems(source, "source")
        diagnostics.extend(source_problems)
        target = entry.get("target", source)
        if not isinstance(target, str):
            raise TypeError("file target must be a string")
        target_problems = _rel_problems(target, "target")
        diagnostics.extend(target_problems)
        mode, mode_problems = _parse_mode(entry.get("mode"), str(target), 0o644)
        diagnostics.extend(mode_problems)
        size = entry.get("size")
        if size is not None:
            if isinstance(size, bool) or not isinstance(size, int):
                raise TypeError("file size must be a non-negative integer or None")
            if size < 0:
                diagnostics.append(_diag("invalid_size", str(target), "file size must not be negative"))
        digest = entry.get("sha256")
        if digest is not None:
            if not isinstance(digest, str):
                raise TypeError("file sha256 must be a string or None")
            if not SHA256_RE.match(digest):
                diagnostics.append(_diag("invalid_checksum", str(target), "sha256 must be 64 lowercase hex characters"))
        if not source_problems:
            if source in seen_sources:
                diagnostics.append(_diag("duplicate_source", source, f"source {source!r} is used more than once"))
            seen_sources.add(source)
        if not target_problems:
            if target in seen_destinations:
                diagnostics.append(_diag("duplicate_destination", target, f"destination {target!r} is used more than once"))
            seen_destinations.add(target)
            planned.append(PlannedFile(source, target, mode if mode is not None else 0o644, size, digest))
    destinations = {row.destination for row in planned}
    directory_set = set(explicit_directories)
    for row in planned:
        directory_set.update(_parents(row.destination))
    for row in planned:
        if row.destination in directory_set:
            diagnostics.append(_diag("path_collision", row.destination, f"{row.destination!r} is both a file and a directory"))
    for directory in sorted(directory_set):
        if directory in destinations:
            diagnostics.append(_diag("path_collision", directory, f"{directory!r} is both a directory and a file"))
        if directory in existing_set:
            diagnostics.append(_diag("path_collision", directory, f"{directory!r} already exists as a file"))
    for row in planned:
        if row.destination in existing_set:
            diagnostics.append(_diag("destination_exists", row.destination, f"{row.destination!r} already exists"))
    if not files_raw:
        diagnostics.append(_diag("empty_files", "", "manifest must list at least one file"))
    if diagnostics:
        unique = tuple(dict.fromkeys(diagnostics))
        raise InstallError(unique)
    ordered_files = tuple(sorted(planned, key=lambda row: row.destination))
    ordered_dirs = _creation_order(sorted(directory_set))
    manifest_json = json.dumps(dict(manifest), sort_keys=True, separators=(",", ":"), ensure_ascii=True)
    manifest_digest = hashlib.sha256(manifest_json.encode("utf-8")).hexdigest()
    steps: list[PlanStep] = []
    for directory in ordered_dirs:
        steps.append(PlanStep(len(steps) + 1, "create_dir", directory, "0755"))
    for row in ordered_files:
        steps.append(PlanStep(len(steps) + 1, "install_file", row.destination, row.mode_text()))
    return InstallPlan(prefix, name if isinstance(name, str) else "", version if isinstance(version, str) else "",
                       owner, group, manifest_digest, ordered_dirs, ordered_files, tuple(steps))


def verify_layout(plan: InstallPlan, observed: Mapping[str, Mapping[str, Any]]) -> LayoutReport:
    """Compare simulated observed file attributes with an install plan."""
    if not isinstance(plan, InstallPlan):
        raise TypeError("plan must be an InstallPlan")
    if not isinstance(observed, Mapping):
        raise TypeError("observed must be a mapping")
    expected = {row.destination: row for row in plan.files}
    matched: list[str] = []
    missing: list[str] = []
    unexpected: list[str] = []
    modified: list[tuple[str, str, str]] = []
    mode_mismatches: list[tuple[str, str, str]] = []
    diagnostics: list[Diagnostic] = []
    for path in sorted(observed):
        if not isinstance(path, str):
            raise TypeError("observed keys must be path strings")
        if _rel_problems(path, "observed"):
            diagnostics.append(_diag("unsafe_path", path, "observed path is not a safe relative path"))
        attributes = observed[path]
        if not isinstance(attributes, Mapping):
            raise TypeError(f"observed[{path!r}] must be a mapping")
        if path not in expected:
            unexpected.append(path)
            continue
        row = expected[path]
        problems: list[str] = []
        mode_bad = False
        sha_value = attributes.get("sha256")
        if row.sha256 is not None:
            if not isinstance(sha_value, str):
                problems.append(("sha256", "observed sha256 is missing or not a string"))
            elif sha_value != row.sha256:
                problems.append(("sha256", f"expected {row.sha256}, got {sha_value}"))
        elif sha_value is not None and (not isinstance(sha_value, str) or not SHA256_RE.match(sha_value)):
            problems.append(("sha256", "observed sha256 is malformed"))
        observed_size = attributes.get("size")
        if row.size is not None and observed_size is not None:
            if isinstance(observed_size, bool) or not isinstance(observed_size, int) or observed_size != row.size:
                problems.append(("size", f"expected {row.size}, got {observed_size!r}"))
        raw_mode = attributes.get("mode")
        if raw_mode is None:
            problems.append(("mode", "observed mode is missing"))
        else:
            observed_mode, mode_problems = _parse_mode(raw_mode, path)
            if mode_problems or observed_mode is None:
                problems.append(("mode", "observed mode is invalid"))
            elif observed_mode != row.mode:
                mode_bad = True
                mode_mismatches.append((path, row.mode_text(), f"{observed_mode:04o}"))
        for field, detail in problems:
            modified.append((path, field, detail))
        if not problems and not mode_bad:
            matched.append(path)
    for path in sorted(expected):
        if path not in observed:
            missing.append(path)
    for path, field, detail in modified:
        if field == "mode":
            diagnostics.append(_diag("mode_mismatch", path, detail))
        else:
            diagnostics.append(_diag("modified_file", path, f"{field}: {detail}"))
    for path, expected_mode, actual_mode in mode_mismatches:
        diagnostics.append(_diag("mode_mismatch", path, f"expected mode {expected_mode}, got {actual_mode}"))
    for path in missing:
        diagnostics.append(_diag("missing_file", path, f"expected file {path!r} was not observed"))
    for path in unexpected:
        diagnostics.append(_diag("unexpected_file", path, f"unexpected file {path!r} was observed"))
    ok = not missing and not unexpected and not modified and not mode_mismatches and not diagnostics
    return LayoutReport(ok, tuple(matched), tuple(missing), tuple(unexpected),
                        tuple(modified), tuple(mode_mismatches), tuple(diagnostics))


def permission_audit(plan: InstallPlan) -> PermissionReport:
    """Audit planned file modes and ownership expectations."""
    if not isinstance(plan, InstallPlan):
        raise TypeError("plan must be an InstallPlan")
    findings: list[AuditFinding] = []
    for row in plan.files:
        mode = row.mode
        if mode & 0o7000:
            findings.append(AuditFinding("special_bits", "error", row.destination, "setuid, setgid, or sticky bits are forbidden"))
        if mode & 0o022:
            findings.append(AuditFinding("insecure_mode", "error", row.destination, "group or world write bits are forbidden"))
        if mode not in ALLOWED_MODES:
            findings.append(AuditFinding("nonstandard_mode", "error", row.destination,
                                         f"mode {mode:04o} is not one of 0644 or 0755"))
        if mode == 0o755 and not row.destination.startswith(BIN_PREFIXES):
            findings.append(AuditFinding("executable_outside_bin", "warning", row.destination,
                                         "executable file is outside bin/ or sbin/"))
        if row.destination.startswith(BIN_PREFIXES) and mode != 0o755:
            findings.append(AuditFinding("non_executable_in_bin", "warning", row.destination,
                                         "file under bin/ is not executable"))
    if plan.owner is not None and plan.group is None:
        findings.append(AuditFinding("group_not_specified", "warning", plan.prefix, "owner set without group"))
    if plan.group is not None and plan.owner is None:
        findings.append(AuditFinding("owner_not_specified", "error", plan.prefix, "group set without owner"))
    if plan.owner == "root" and plan.group not in (None, "root"):
        findings.append(AuditFinding("non_root_group_with_root", "warning", plan.prefix,
                                     "root owner paired with non-root group"))
    findings.sort(key=lambda f: (f.path, f.code))
    ok = not any(f.severity == "error" for f in findings)
    return PermissionReport(ok, plan.owner or "current-user", plan.group or "current-group",
                            len(plan.files), tuple(findings))


def rollback_plan(plan: InstallPlan) -> RollbackPlan:
    """Return deterministic reverse removal order for an install plan."""
    if not isinstance(plan, InstallPlan):
        raise TypeError("plan must be an InstallPlan")
    steps: list[RollbackStep] = []
    for row in sorted(plan.files, key=lambda item: item.destination, reverse=True):
        steps.append(RollbackStep(len(steps) + 1, "remove_file", row.destination))
    for directory in reversed(plan.directories):
        steps.append(RollbackStep(len(steps) + 1, "remove_dir", directory))
    return RollbackPlan(plan.package, plan.version, plan.prefix, plan.digest(),
                        len(plan.files), len(plan.directories), tuple(steps))
```

## Tests

### Input

```yaml
prefix: /opt/mam
manifest:
  name: mam-summarizer
  version: 1.4.2
  files:
    - source: bin/mam-summarize
      mode: "0755"
    - source: lib/mam_summarizer.py
      mode: "0644"
```

### Expected

```yaml
prefix: /opt/mam
directories: [bin, lib]
steps: 4
audit_ok: true
```

```python
def _expect_error(error_type, call):
    try:
        call()
    except error_type as exc:
        return exc
    raise AssertionError(f"expected {error_type.__name__}")


def _manifest():
    return {
        "name": "mam-summarizer",
        "version": "1.4.2",
        "owner": "root",
        "group": "root",
        "files": [
            {"source": "bin/mam-summarize", "mode": "0755", "size": 10,
             "sha256": hashlib.sha256(b"#!/bin/sh\n").hexdigest()},
            {"source": "lib/mam_summarizer.py", "mode": "0644", "size": 5,
             "sha256": hashlib.sha256(b"x=1\n\n").hexdigest()},
            {"source": "share/doc/README.md", "target": "share/doc/README.md", "mode": 0o644},
        ],
    }


def test_plan_install_layout_order_and_digest():
    plan = plan_install("/opt/mam/", _manifest())
    assert plan.prefix == "/opt/mam" and plan.package == "mam-summarizer"
    assert plan.directories == ("bin", "lib", "share", "share/doc")
    assert [row.destination for row in plan.files] == [
        "bin/mam-summarize", "lib/mam_summarizer.py", "share/doc/README.md"]
    assert [row.mode_text() for row in plan.files] == ["0755", "0644", "0644"]
    actions = [(step.order, step.action, step.path) for step in plan.steps]
    assert actions == [
        (1, "create_dir", "bin"), (2, "create_dir", "lib"),
        (3, "create_dir", "share"), (4, "create_dir", "share/doc"),
        (5, "install_file", "bin/mam-summarize"),
        (6, "install_file", "lib/mam_summarizer.py"),
        (7, "install_file", "share/doc/README.md")]
    assert plan.install_path("bin/mam-summarize") == "/opt/mam/bin/mam-summarize"
    assert len(plan.digest()) == 64 and len(plan.manifest_digest) == 64
    again = plan_install("/opt/mam", _manifest())
    assert again == plan and again.digest() == plan.digest()
    root = plan_install("/", {"name": "tool", "version": "1.0.0", "files": [{"source": "tool"}]})
    assert root.prefix == "/" and root.install_path("tool") == "/tool"
    assert root.files[0].mode == 0o644


def test_plan_install_rejects_hazards_and_collisions():
    base = {"name": "app", "version": "1.0.0", "files": [{"source": "bin/app"}]}
    _expect_error(TypeError, lambda: plan_install(123, base))
    _expect_error(TypeError, lambda: plan_install("/opt", []))
    _expect_error(InstallError, lambda: plan_install("relative", base))
    _expect_error(InstallError, lambda: plan_install("/opt/../evil", base))
    _expect_error(InstallError, lambda: plan_install("/opt", {"name": "App", "version": "1.0.0", "files": [{"source": "a"}]}))
    _expect_error(InstallError, lambda: plan_install("/opt", {"name": "app", "version": "1.0", "files": [{"source": "a"}]}))
    _expect_error(InstallError, lambda: plan_install("/opt", {"name": "app", "version": "1.0.0", "files": []}))
    _expect_error(InstallError, lambda: plan_install("/opt", {"name": "app", "version": "1.0.0",
                                                              "files": [{"source": "../evil"}]}))
    _expect_error(InstallError, lambda: plan_install("/opt", {"name": "app", "version": "1.0.0",
                                                              "files": [{"source": "a", "target": "/abs"}]}))
    dup_source = _expect_error(InstallError, lambda: plan_install("/opt", {
        "name": "app", "version": "1.0.0",
        "files": [{"source": "a", "target": "x"}, {"source": "a", "target": "y"}]}))
    assert "duplicate_source" in [d.code for d in dup_source.diagnostics]
    dup_dest = _expect_error(InstallError, lambda: plan_install("/opt", {
        "name": "app", "version": "1.0.0",
        "files": [{"source": "a", "target": "x"}, {"source": "b", "target": "x"}]}))
    assert "duplicate_destination" in [d.code for d in dup_dest.diagnostics]
    conflict = _expect_error(InstallError, lambda: plan_install("/opt", {
        "name": "app", "version": "1.0.0",
        "files": [{"source": "bin"}, {"source": "bin/tool"}]}))
    assert "path_collision" in [d.code for d in conflict.diagnostics]
    existing = _expect_error(InstallError, lambda: plan_install("/opt", base, existing=["bin/app"]))
    assert "destination_exists" in [d.code for d in existing.diagnostics]
    dir_existing = _expect_error(InstallError, lambda: plan_install("/opt", base, existing={"bin": "file"}))
    assert "path_collision" in [d.code for d in dir_existing.diagnostics]
    bad_mode = _expect_error(InstallError, lambda: plan_install("/opt", {
        "name": "app", "version": "1.0.0", "files": [{"source": "a", "mode": "0999"}]}))
    assert "invalid_mode" in [d.code for d in bad_mode.diagnostics]
    bad_hash = _expect_error(InstallError, lambda: plan_install("/opt", {
        "name": "app", "version": "1.0.0", "files": [{"source": "a", "sha256": "xyz"}]}))
    assert "invalid_checksum" in [d.code for d in bad_hash.diagnostics]
    _expect_error(TypeError, lambda: plan_install("/opt", {
        "name": "app", "version": "1.0.0", "files": [{"source": "a", "mode": True}]}))
    _expect_error(InstallError, lambda: plan_install("/opt", {"name": "app", "version": "1.0.0",
                                                              "files": [{"source": "a"}], "extra": 1}))


def test_verify_layout_reports_missing_unexpected_and_modifications():
    plan = plan_install("/opt/mam", _manifest())
    rows = {row.destination: row for row in plan.files}
    observed = {
        "bin/mam-summarize": {"mode": "0755", "size": 10, "sha256": rows["bin/mam-summarize"].sha256},
        "lib/mam_summarizer.py": {"mode": "0644", "size": 5, "sha256": rows["lib/mam_summarizer.py"].sha256},
        "share/doc/README.md": {"mode": 0o644},
    }
    report = verify_layout(plan, observed)
    assert report.ok is True and report.matched == tuple(sorted(rows))
    assert report.missing == () and report.unexpected == () and report.diagnostics == ()
    changed = dict(observed)
    changed["lib/mam_summarizer.py"] = {"mode": "0600", "size": 4, "sha256": "0" * 64}
    del changed["share/doc/README.md"]
    changed["rogue.txt"] = {"mode": "0644"}
    bad = verify_layout(plan, changed)
    assert bad.ok is False
    assert bad.missing == ("share/doc/README.md",)
    assert bad.unexpected == ("rogue.txt",)
    fields = {(path, field) for path, field, _ in bad.modified}
    assert ("lib/mam_summarizer.py", "mode") not in fields
    assert ("lib/mam_summarizer.py", "size") in fields
    assert ("lib/mam_summarizer.py", "sha256") in fields
    assert bad.mode_mismatches == (("lib/mam_summarizer.py", "0644", "0600"),)
    assert {d.code for d in bad.diagnostics} >= {"missing_file", "unexpected_file", "modified_file", "mode_mismatch"}
    unsafe = verify_layout(plan, {"../escape": {"mode": "0644"}})
    assert unsafe.ok is False and "unsafe_path" in [d.code for d in unsafe.diagnostics]
    _expect_error(TypeError, lambda: verify_layout(object(), {}))
    _expect_error(TypeError, lambda: verify_layout(plan, {"a": 1}))
    _expect_error(TypeError, lambda: verify_layout(plan, {"bin/mam-summarize": {"mode": True}}))


def test_permission_audit_modes_and_ownership():
    plan = plan_install("/opt/mam", _manifest())
    audit = permission_audit(plan)
    assert audit.ok is True and audit.expected_owner == "root" and audit.expected_group == "root"
    assert audit.checked == 3 and audit.findings == ()
    risky = plan_install("/usr/local", {
        "name": "app", "version": "1.0.0", "group": "staff",
        "files": [
            {"source": "lib/app.py", "mode": "0777"},
            {"source": "lib/tool", "mode": "0755"},
            {"source": "bin/run", "mode": "0644"},
            {"source": "lib/odd", "mode": "4644"},
        ],
    })
    report = permission_audit(risky)
    assert report.ok is False
    assert report.expected_owner == "current-user" and report.expected_group == "staff"
    codes = [finding.code for finding in report.findings]
    assert "insecure_mode" in codes and "nonstandard_mode" in codes
    assert "executable_outside_bin" in codes and "non_executable_in_bin" in codes
    assert "special_bits" in codes and "owner_not_specified" in codes
    warnings = [f for f in report.findings if f.severity == "warning"]
    assert any(f.code == "executable_outside_bin" for f in warnings)
    root_with_group = plan_install("/opt", {
        "name": "app", "version": "1.0.0", "owner": "root", "group": "wheel",
        "files": [{"source": "bin/app", "mode": "0755"}]})
    warn = permission_audit(root_with_group)
    assert warn.ok is True and [f.code for f in warn.findings] == ["non_root_group_with_root"]
    no_group = plan_install("/opt", {
        "name": "app", "version": "1.0.0", "owner": "daemon",
        "files": [{"source": "bin/app", "mode": "0755"}]})
    assert [f.code for f in permission_audit(no_group).findings] == ["group_not_specified"]
    _expect_error(TypeError, lambda: permission_audit("plan"))


def test_rollback_plan_reverses_install_order():
    plan = plan_install("/opt/mam", _manifest())
    rollback = rollback_plan(plan)
    assert rollback.plan_digest == plan.digest()
    assert rollback.file_count == 3 and rollback.directory_count == 4
    assert [step.order for step in rollback.steps] == [1, 2, 3, 4, 5, 6, 7]
    assert [(step.action, step.path) for step in rollback.steps] == [
        ("remove_file", "share/doc/README.md"),
        ("remove_file", "lib/mam_summarizer.py"),
        ("remove_file", "bin/mam-summarize"),
        ("remove_dir", "share/doc"),
        ("remove_dir", "share"),
        ("remove_dir", "lib"),
        ("remove_dir", "bin"),
    ]
    assert rollback_plan(plan) == rollback
    _expect_error(TypeError, lambda: rollback_plan(None))


def _run_tests():
    tests = [
        test_plan_install_layout_order_and_digest,
        test_plan_install_rejects_hazards_and_collisions,
        test_verify_layout_reports_missing_unexpected_and_modifications,
        test_permission_audit_modes_and_ownership,
        test_rollback_plan_reverses_install_order,
    ]
    for test in tests:
        test()
    print(f"PASS: {len(tests)} installer tests")


_run_tests()
```

## Examples

### Build an install plan and inspect ordered steps

```python
manifest = {
    "name": "mam-summarizer",
    "version": "1.4.2",
    "owner": "root",
    "group": "root",
    "files": [
        {"source": "bin/mam-summarize", "mode": "0755", "size": 11},
        {"source": "lib/mam_summarizer.py", "mode": "0644", "size": 34},
        {"source": "share/doc/README.md", "mode": "0644", "size": 20},
    ],
}
plan = plan_install("/opt/mam", manifest)
print("plan:", plan.package, plan.version, "at", plan.prefix, "digest", plan.digest()[:12])
for step in plan.steps:
    print(step.order, step.action, step.path, step.mode or "")
```

### Verify a simulated layout and audit permissions

```python
audit = permission_audit(plan)
print("audit ok:", audit.ok, "owner:", audit.expected_owner, "group:", audit.expected_group)
rows = {row.destination: row for row in plan.files}
observed = {
    "bin/mam-summarize": {"mode": "0755", "size": 11},
    "lib/mam_summarizer.py": {"mode": "0644", "size": 34},
    "share/doc/README.md": {"mode": "0644", "size": 20},
}
report = verify_layout(plan, observed)
print("layout ok:", report.ok, "matched:", report.matched)
if not report.ok:
    print("findings:", [(d.code, d.path) for d in report.diagnostics])
```

### Show collisions and compute a rollback plan

```python
rollback = rollback_plan(plan)
print("rollback:", rollback.file_count, "files,", rollback.directory_count, "directories")
for step in rollback.steps[:3]:
    print(step.order, step.action, step.path)
try:
    plan_install("/opt/mam", manifest, existing=["bin/mam-summarize"])
except InstallError as exc:
    print("blocked:", [(d.code, d.path) for d in exc.diagnostics])
```

## Conformance

| Requirement | Status | Evidence |
|-------------|--------|----------|
| Frontmatter identity and capabilities | Conformant | `example-package-installer`, version `2.0.0`, four capabilities |
| Manifest-to-layout mapping | Conformant | Sources, targets, modes, parent directories, and steps tested |
| Path safety and collisions | Conformant | Traversal, absolute, duplicate, prefix, and existing collisions tested |
| Layout verification | Conformant | Missing, unexpected, modified, mode, and unsafe observed tests |
| Permission audit | Conformant | Allowlisted modes, insecure bits, executables, ownership pair tests |
| Rollback ordering | Conformant | Reverse file removal then deepest-first directory removal tested |
| Simulated-only behavior | Conformant | Pure mapping operations; no filesystem calls or side effects |
| Deterministic output | Conformant | Equal manifests yield identical plans, digests, and step orders |

## Failure Modes

| Condition | Behavior | Recovery |
|-----------|----------|----------|
| Relative or traversal install prefix | Raises `InstallError` with `invalid_prefix` | Use a clean absolute POSIX prefix |
| Unsafe source, target, or directory path | Raises `InstallError` with `unsafe_path` or `invalid_path` | Use relative POSIX file paths without dot segments |
| Duplicate source or destination | Raises `InstallError` with `duplicate_source` or `duplicate_destination` | Map each source to one unique destination |
| File path is also a directory prefix | Raises `InstallError` with `path_collision` | Rename the file or relocate children |
| Destination or directory already exists | Raises `InstallError` with `destination_exists` or `path_collision` | Remove the conflicting path or choose another prefix |
| Invalid mode or checksum format | Raises `InstallError` with `invalid_mode` or `invalid_checksum` | Supply octal modes and 64 lowercase hex characters |
| Observed layout misses file or attribute | `verify_layout` reports missing or modified entries with `ok=False` | Reinstall missing files and correct modes or bytes |
| Observed layout has extra file | `verify_layout` lists it in `unexpected` with `unexpected_file` | Remove unplanned files or update the manifest |
| World-writable, special-bit, or nonstandard mode | `permission_audit` returns findings with `ok=False` | Use `0644` for data files and `0755` for executables |
| Group set without owner | `permission_audit` reports `owner_not_specified` error | Supply both owner and group or neither |

## Quick Reference

| API | Signature | Returns |
|-----|-----------|---------|
| `plan_install` | `plan_install(prefix, manifest, existing=())` | `InstallPlan` |
| `verify_layout` | `verify_layout(plan, observed)` | `LayoutReport` |
| `permission_audit` | `permission_audit(plan)` | `PermissionReport` |
| `rollback_plan` | `rollback_plan(plan)` | `RollbackPlan` |

## Related Modules

- [Summarizer Package Manifest](./package.mam) — source manifest of files and destinations
- [Dependency Lockfile Package](./lockfile.mam) — pinned dependency versions for the install set
- [Package Publisher Manifest](./publisher.mam) — artifact checksums for the same file set
- [Package Compatibility Matrix](./compatibility.mam) — runtime compatibility before installing
- [Package System](../system.mam) — composition root for this example folder

## References

- [MAM Specification](../../../../plan-doc/full-mam.md)
- [Package templates](../../../templates/package/)
- [Summarizer Package Manifest](./package.mam)
- [Package Publisher Manifest](./publisher.mam)
