---
# MAM Metadata
id: example-release-workflow
name: Release Pipeline Workflow
version: 2.0.0
type: workflow

author: MAM Team

description: >
  Deterministic release pipeline workflow with no real publishing or network
  access. It validates a release request, renders a grouped changelog, checks
  version bump policy, plans rollback instructions, builds in-memory artifact
  checksums, runs verification gates for plan integrity, changelog, checksums,
  distinct approvals, and rollback readiness, and emits a deterministic publish
  plan with staged steps and checksums.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - workflow
  - release
  - pipeline

dependencies: []

capabilities:
  - plan_release
  - build_artifacts
  - verify_release
  - publish_release

permissions:
  filesystem:
    - read
---

# Release Pipeline Workflow
## Purpose
Releasing is a sequence of promises: the version matches the changes, the
changelog is complete and grouped, artifacts have reproducible checksums, gates
run in a fixed order, approvals are valid and distinct, rollback steps exist
before anything goes live, and publishing is a reviewed plan. `plan_release`
validates and fingerprints the request, `build_artifacts` computes sizes and
SHA-256 checksums in memory, `verify_release` evaluates five gates without
short-circuiting, and `publish_release` emits a staged `PublishPlan` only when
all bindings pass; no network or filesystem writes occur.

## Inputs
| Name | Type | Required | Description |
|------|------|----------|-------------|
| request | object | Yes | `version`, optional `previous_version`, `channel`, `changes`, `artifacts` |
| clock | callable | Yes | Zero-argument clock returning non-negative integer epoch seconds |
| policy | object | No | `ReleasePolicy` with approval counts per channel and limits |
| plan, build, verification | object | Yes | Reports produced by `plan_release`, `build_artifacts`, `verify_release` |
| approvals | list | Yes | Approval mappings with `approver`, `version`, and `approved_at` |

## Outputs
| Name | Type | Description |
|------|------|-------------|
| plan | object | `ReleasePlan` with changelog, artifacts, rollback, digest, diagnostics |
| build | object | `BuildReport` with built artifact sizes, SHA-256 checksums, and digest |
| verification | object | `VerificationReport` with ordered `GateResult` entries and diagnostics |
| publish_plan | object | `PublishPlan` with ready or blocked status, steps, checksums, digest |

## Capabilities
### plan_release
Validate request, policy, version bump, changes, and artifacts; sort changes and
artifacts canonically; render changelog; plan rollback; compute plan digest.

### build_artifacts
Validate the ready plan, encode artifact content as UTF-8, and compute sizes
and checksums in plan order as a fingerprinted `BuildReport` without file I/O.

### verify_release
Run gates in fixed order: plan integrity, version and changelog, artifacts,
approvals, and rollback; collect diagnostics, count distinct approvers, and
bind plan and build digests.

### publish_release
Return a deterministic `PublishPlan` when verification passes and bindings
match; otherwise return a blocked plan. No external publish action occurs.

## Workflow Definition
| Step | Reads | Writes | Gate or policy | Diagnostic codes |
|------|-------|--------|----------------|------------------|
| `plan_release` | request, policy, clock | ReleasePlan | validate request and version bump | field diagnostics, `version_not_incremented`, `version_bump_mismatch`, `invalid_policy` |
| `build_artifacts` | plan, clock | BuildReport | deterministic UTF-8 checksums | `invalid_plan`, `invalid_plan_artifacts` |
| `verify_release` | plan, build, approvals, clock | VerificationReport | five ordered gates | digest, changelog, bump, artifact, approval, and rollback diagnostics |
| `publish_release` | plan, build, verification, clock | PublishPlan | all bindings and gates must pass | `verification_binding_mismatch`, `artifact_mismatch`, `verification_not_ready`, inherited |

- Versions are strict `MAJOR.MINOR.PATCH`; with `previous_version`, the new
  version must be greater and the increment at least the bump required by
  changes: `major` for `breaking`, `minor` for `feat`, `patch` for `fix` or
  `security`, `none` for `docs` or `chore` only.
- Changes sort by kind order, summary, reference; artifacts sort by name. Plans
  with diagnostics have `ok=False`, empty metadata, no digest, `unavailable` rollback.

### Step: plan_release
Policy supplies `approvals_by_channel` for `stable`, `beta`, `canary` plus
`max_artifacts`, `max_changes`, and `max_artifact_chars`. Changelog has
`## v<version>` and grouped sections; rollback uses `redeploy_previous` (four
steps) or `withdraw` (three steps); digest covers every field including time.

### Step: build_artifacts
Content is encoded as UTF-8; size is byte length and `sha256` is the lowercase
hex digest. Build digest covers version, tag, and sorted artifact metadata;
the clock is read once for `built_at` and content bytes are not retained.

### Step: verify_release
`plan_integrity` recomputes digest and tag; `version_and_changelog` revalidates
version, bump, changes, and changelog; `artifact_checksums` compares recomputed
artifacts and build digest; `approvals` validates entries, rejects approvals
before plan or after verification, and counts distinct approvers against the
requirement; `rollback_readiness` checks strategy, steps, and exact metadata.

### Step: publish_release
Blocked plans carry diagnostics, no steps, no digest, and checksums only for a
ready build. Ready plans have a freeze step, one stage step per artifact with
kind, size, checksum, an attach step, a live step, and a rollback record step.

## Rules
- Artifact names match `^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$`, approvers match
  `^[a-z][a-z0-9._-]{1,31}$`, summaries are 1..200 characters, references are
  optional identifiers, duplicate names or references are refused.
- Channels are `stable`, `beta`, `canary`; kinds are `wheel`, `tarball`,
  `binary`, `manifest`; content is non-empty; approval counts are 0..10;
  limits are 1..100 artifacts, 1..1000 changes, 1..200000 characters.
- Booleans are never integers; wrong types raise `TypeError`, bad or regressing
  clocks raise `ReleaseContractError`, and verification mutates nothing.

## Workflow
```mermaid
flowchart TD
    A[release request] --> B[plan_release validate and fingerprint]
    B --> C{plan ok}
    C -->|no| D[not-ready plan with diagnostics]
    C -->|yes| E[build_artifacts checksums]
    E --> F{artifacts valid}
    F -->|no| G[not-ready build]
    F -->|yes| H[verify_release]
    H --> I[plan integrity gate]
    I --> J[version and changelog gate]
    J --> K[artifact checksum gate]
    K --> L[approvals gate]
    L --> M[rollback readiness gate]
    M --> N{all gates pass}
    N -->|no| O[verification failed with diagnostics]
    N -->|yes| P[publish_release binding checks]
    P --> Q{ready}
    Q -->|yes| R[ready PublishPlan with steps and checksums]
    Q -->|no| S[blocked PublishPlan with diagnostics]
    D --> O
    G --> O
```

## Python
```python
"""Deterministic release pipeline workflow with checksums, gates, and publish plan."""
from __future__ import annotations
import hashlib
import json
import re
from dataclasses import dataclass
from typing import Any, Callable, Mapping, Sequence
SEMVER_RE = re.compile(r"^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$")
NAME_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$")
APPROVER_RE = re.compile(r"^[a-z][a-z0-9._-]{1,31}$")
CHANNELS = ("stable", "beta", "canary"); ARTIFACT_KINDS = ("wheel", "tarball", "binary", "manifest")
CHANGE_KINDS = ("breaking", "security", "feat", "fix", "docs", "chore")
KIND_ORDER = {kind: index for index, kind in enumerate(CHANGE_KINDS)}
KIND_TITLES = {"breaking": "Breaking Changes", "security": "Security", "feat": "Features",
               "fix": "Fixes", "docs": "Documentation", "chore": "Chores"}
BUMP_RANK = {"none": 0, "patch": 1, "minor": 2, "major": 3}
@dataclass(frozen=True)
class Diagnostic:
    code: str; subject: str; message: str
class ReleaseContractError(ValueError):
    """Raised when a clock breaks the release workflow contract."""
@dataclass(frozen=True)
class ReleasePolicy:
    approvals_by_channel: tuple[tuple[str, int], ...] = (("stable", 2), ("beta", 1), ("canary", 1))
    max_artifacts: int = 20; max_changes: int = 200; max_artifact_chars: int = 50000
@dataclass(frozen=True)
class ChangeEntry:
    kind: str; summary: str; reference: str | None = None
@dataclass(frozen=True)
class ArtifactSpec:
    name: str; kind: str; content: str
@dataclass(frozen=True)
class RollbackPlan:
    strategy: str; tag: str; previous_version: str | None; steps: tuple[str, ...]
@dataclass(frozen=True)
class ReleasePlan:
    ok: bool; version: str; previous_version: str | None; channel: str; tag: str
    bump: str; changes: tuple[ChangeEntry, ...]; changelog: str; artifacts: tuple[ArtifactSpec, ...]
    approvals_required: int; rollback: RollbackPlan; created_at: int; digest: str
    diagnostics: tuple[Diagnostic, ...]
@dataclass(frozen=True)
class BuiltArtifact:
    name: str; kind: str; size: int; sha256: str
@dataclass(frozen=True)
class BuildReport:
    ok: bool; version: str; tag: str; artifacts: tuple[BuiltArtifact, ...]
    built_at: int; digest: str; diagnostics: tuple[Diagnostic, ...]
@dataclass(frozen=True)
class GateResult:
    name: str; passed: bool; detail: str
@dataclass(frozen=True)
class VerificationReport:
    ok: bool; version: str; tag: str; gates: tuple[GateResult, ...]
    verified_at: int; plan_digest: str; build_digest: str; approvals_count: int
    diagnostics: tuple[Diagnostic, ...]
@dataclass(frozen=True)
class PublishPlan:
    ok: bool; status: str; version: str; tag: str; channel: str; created_at: int
    steps: tuple[str, ...]; artifact_checksums: tuple[tuple[str, str], ...]
    rollback: RollbackPlan; digest: str; diagnostics: tuple[Diagnostic, ...]
def _canonical(value: Any) -> str:
    return json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=True, allow_nan=False)
def _read_clock(clock: Callable[[], int]) -> int:
    if not callable(clock): raise TypeError("clock must be callable")
    value = clock()
    if isinstance(value, bool) or not isinstance(value, int) or value < 0:
        raise ReleaseContractError("clock must return a non-negative integer")
    return value
def _validate_policy(policy: ReleasePolicy) -> list[Diagnostic]:
    out: list[Diagnostic] = []; approvals = policy.approvals_by_channel; seen: list[str] = []
    valid = isinstance(approvals, tuple) and len(approvals) == 3
    if valid:
        for item in approvals:
            if not isinstance(item, tuple) or len(item) != 2: valid = False; break
            channel, count = item
            if (channel not in CHANNELS or channel in seen or isinstance(count, bool)
                    or not isinstance(count, int) or not 0 <= count <= 10): valid = False; break
            seen.append(channel)
        valid = valid and set(seen) == set(CHANNELS)
    if not valid: out.append(Diagnostic("invalid_policy", "approvals_by_channel", "must define 0..10 approvals per channel"))
    for name, low, high in (("max_artifacts", 1, 100), ("max_changes", 1, 1000), ("max_artifact_chars", 1, 200000)):
        value = getattr(policy, name)
        if isinstance(value, bool) or not isinstance(value, int) or not low <= value <= high:
            out.append(Diagnostic("invalid_policy", name, f"{name} must be integer {low}..{high}"))
    return out
def _parse_version(text: str) -> tuple[int, int, int] | None:
    if not isinstance(text, str) or not SEMVER_RE.match(text): return None
    return tuple(int(part) for part in text.split("."))
def _change_key(change: ChangeEntry) -> tuple[int, str, str]:
    return (KIND_ORDER[change.kind], change.summary, change.reference or "")
def _render_changelog(version: str, changes: Sequence[ChangeEntry]) -> str:
    lines = [f"## v{version}"]
    for kind in CHANGE_KINDS:
        group = [change for change in changes if change.kind == kind]
        if not group: continue
        lines.extend(["", f"### {KIND_TITLES[kind]}"])
        for change in group: lines.append(f"- {change.summary}" + (f" ({change.reference})" if change.reference else ""))
    return "\n".join(lines)
def _classify_bump(changes: Sequence[ChangeEntry]) -> str:
    kinds = {change.kind for change in changes}
    if "breaking" in kinds: return "major"
    if "feat" in kinds: return "minor"
    if kinds & {"fix", "security"}: return "patch"
    return "none"
def _plan_rollback(channel: str, tag: str, version: str, previous_version: str | None) -> RollbackPlan:
    if previous_version is not None:
        return RollbackPlan("redeploy_previous", tag, previous_version, (
            f"freeze {channel} channel for {tag}", f"restore previous version {previous_version} on {channel}",
            f"verify health of v{previous_version}", f"record incident and notify approvers for {tag}"))
    return RollbackPlan("withdraw", tag, None, (
        f"withdraw {tag} from {channel}", f"disable distribution links for {tag}", f"notify approvers and record incident for {tag}"))
def _rollback_payload(rollback: RollbackPlan) -> dict[str, Any]:
    return {"strategy": rollback.strategy, "tag": rollback.tag,
            "previous_version": rollback.previous_version, "steps": list(rollback.steps)}
def _plan_digest(version: str, previous_version: str | None, channel: str, tag: str, bump: str,
                 changes: Sequence[ChangeEntry], changelog: str, artifacts: Sequence[ArtifactSpec],
                 approvals_required: int, rollback: RollbackPlan, created_at: int) -> str:
    payload = {"version": version, "previous_version": previous_version, "channel": channel, "tag": tag,
               "bump": bump, "changes": [[c.kind, c.summary, c.reference] for c in changes], "changelog": changelog,
               "artifacts": [[a.name, a.kind, a.content] for a in artifacts], "created_at": created_at,
               "approvals_required": approvals_required, "rollback": _rollback_payload(rollback)}
    return hashlib.sha256(_canonical(payload).encode("utf-8")).hexdigest()
def _build_digest(version: str, tag: str, artifacts: Sequence[BuiltArtifact]) -> str:
    payload = {"version": version, "tag": tag, "artifacts": [[a.name, a.kind, a.size, a.sha256] for a in artifacts]}
    return hashlib.sha256(_canonical(payload).encode("utf-8")).hexdigest()
def _publish_digest(tag: str, channel: str, checksums: Sequence[tuple[str, str]],
                    steps: Sequence[str], rollback: RollbackPlan) -> str:
    payload = {"tag": tag, "channel": channel, "checksums": [list(item) for item in checksums],
               "steps": list(steps), "rollback": _rollback_payload(rollback)}
    return hashlib.sha256(_canonical(payload).encode("utf-8")).hexdigest()
def _expected_artifacts(artifacts: Sequence[ArtifactSpec]) -> tuple[BuiltArtifact, ...]:
    return tuple(BuiltArtifact(a.name, a.kind, len(a.content.encode("utf-8")), hashlib.sha256(a.content.encode("utf-8")).hexdigest()) for a in artifacts)
def _invalid_plan(version: str, previous_version: str | None, channel: str, created_at: int,
                  diagnostics: Sequence[Diagnostic]) -> ReleasePlan:
    tag = f"v{version}" if version else ""
    return ReleasePlan(False, version, previous_version, channel, tag, "none", (), "", (), 0,
                       RollbackPlan("unavailable", tag, previous_version, ()), created_at, "", tuple(diagnostics))
def plan_release(request: Mapping[str, Any], clock: Callable[[], int], policy: ReleasePolicy | None = None) -> ReleasePlan:
    """Validate a release request and return a fingerprinted plan."""
    if not isinstance(request, Mapping): raise TypeError("request must be a mapping")
    if not callable(clock): raise TypeError("clock must be callable")
    if policy is None: policy = ReleasePolicy()
    if not isinstance(policy, ReleasePolicy): raise TypeError("policy must be a ReleasePolicy or None")
    created_at = _read_clock(clock); diagnostics = _validate_policy(policy); changes: list[ChangeEntry] = []; artifacts: list[ArtifactSpec] = []
    version_raw = request.get("version"); version = version_raw if isinstance(version_raw, str) else ""; new_version = _parse_version(version_raw)
    if new_version is None: diagnostics.append(Diagnostic("invalid_version", "version", "version must be strict MAJOR.MINOR.PATCH"))
    prev_raw = request.get("previous_version"); previous_version = prev_raw if isinstance(prev_raw, str) else None; old_version = _parse_version(prev_raw) if prev_raw is not None else None
    if prev_raw is not None and old_version is None: diagnostics.append(Diagnostic("invalid_previous_version", "previous_version", "previous_version must be strict semver or null"))
    channel_raw = request.get("channel"); channel = channel_raw if isinstance(channel_raw, str) else ""
    if channel not in CHANNELS: diagnostics.append(Diagnostic("invalid_channel", "channel", "channel must be stable, beta, or canary"))
    raw_changes = request.get("changes")
    if not isinstance(raw_changes, (list, tuple)): diagnostics.append(Diagnostic("invalid_changes", "changes", "changes must be a list or tuple"))
    else:
        if not raw_changes: diagnostics.append(Diagnostic("no_changes", "changes", "at least one change is required"))
        if len(raw_changes) > policy.max_changes: diagnostics.append(Diagnostic("too_many_changes", "changes", f"more than {policy.max_changes} changes"))
        seen_refs: set[str] = set()
        for index, item in enumerate(raw_changes):
            subject = f"changes[{index}]"
            if not isinstance(item, Mapping): diagnostics.append(Diagnostic("invalid_change", subject, "change must be a mapping")); continue
            kind, summary, reference = item.get("kind"), item.get("summary"), item.get("reference"); valid = True
            if kind not in CHANGE_KINDS: diagnostics.append(Diagnostic("invalid_change_kind", subject, "unknown change kind")); valid = False
            if not isinstance(summary, str) or not summary.strip() or len(summary.strip()) > 200:
                diagnostics.append(Diagnostic("invalid_change_summary", subject, "summary must be 1..200 characters")); valid = False
            if reference is not None:
                if not isinstance(reference, str) or not NAME_RE.match(reference): diagnostics.append(Diagnostic("invalid_change_reference", subject, "reference must match identifier rules")); valid = False
                elif reference in seen_refs: diagnostics.append(Diagnostic("duplicate_change_reference", subject, f"reference {reference} is duplicated")); valid = False
                else: seen_refs.add(reference)
            if valid: changes.append(ChangeEntry(str(kind), str(summary).strip(), reference))
    raw_artifacts = request.get("artifacts")
    if not isinstance(raw_artifacts, (list, tuple)): diagnostics.append(Diagnostic("invalid_artifacts", "artifacts", "artifacts must be a list or tuple"))
    else:
        if not raw_artifacts: diagnostics.append(Diagnostic("no_artifacts", "artifacts", "at least one artifact is required"))
        if len(raw_artifacts) > policy.max_artifacts: diagnostics.append(Diagnostic("too_many_artifacts", "artifacts", f"more than {policy.max_artifacts} artifacts"))
        seen_names: set[str] = set()
        for index, item in enumerate(raw_artifacts):
            subject = f"artifacts[{index}]"
            if not isinstance(item, Mapping): diagnostics.append(Diagnostic("invalid_artifact", subject, "artifact must be a mapping")); continue
            name, kind, content = item.get("name"), item.get("kind"), item.get("content"); valid = True
            if not isinstance(name, str) or not NAME_RE.match(name): diagnostics.append(Diagnostic("invalid_artifact_name", subject, "artifact name must match identifier rules")); valid = False
            elif name in seen_names: diagnostics.append(Diagnostic("duplicate_artifact_name", subject, f"artifact {name} is duplicated")); valid = False
            else: seen_names.add(name)
            if kind not in ARTIFACT_KINDS: diagnostics.append(Diagnostic("invalid_artifact_kind", subject, "unknown artifact kind")); valid = False
            if not isinstance(content, str) or not content or len(content) > policy.max_artifact_chars:
                diagnostics.append(Diagnostic("invalid_artifact_content", subject, "content must be non-empty and within limit")); valid = False
            if valid: artifacts.append(ArtifactSpec(str(name), str(kind), str(content)))
    if diagnostics: return _invalid_plan(version, previous_version, channel, created_at, diagnostics)
    ordered_changes = tuple(sorted(changes, key=_change_key)); ordered_artifacts = tuple(sorted(artifacts, key=lambda a: a.name))
    bump = _classify_bump(ordered_changes); tag = f"v{version}"
    if old_version is not None and new_version is not None:
        if new_version <= old_version: diagnostics.append(Diagnostic("version_not_incremented", "version", "version must be greater than previous_version"))
        else:
            actual = "major" if new_version[0] > old_version[0] else ("minor" if new_version[1] > old_version[1] else "patch")
            if BUMP_RANK[actual] < BUMP_RANK[bump]: diagnostics.append(Diagnostic("version_bump_mismatch", "version", f"{bump} changes require a {bump} version increment"))
    if diagnostics: return _invalid_plan(version, previous_version, channel, created_at, diagnostics)
    rollback = _plan_rollback(channel, tag, version, previous_version); approvals_required = dict(policy.approvals_by_channel)[channel]
    changelog = _render_changelog(version, ordered_changes)
    digest = _plan_digest(version, previous_version, channel, tag, bump, ordered_changes, changelog, ordered_artifacts, approvals_required, rollback, created_at)
    return ReleasePlan(True, version, previous_version, channel, tag, bump, ordered_changes, changelog, ordered_artifacts, approvals_required, rollback, created_at, digest, ())
def build_artifacts(plan: ReleasePlan, clock: Callable[[], int]) -> BuildReport:
    """Build deterministic in-memory artifact metadata and checksums."""
    if not isinstance(plan, ReleasePlan): raise TypeError("plan must be a ReleasePlan")
    if not callable(clock): raise TypeError("clock must be callable")
    built_at = _read_clock(clock); problems: list[Diagnostic] = []
    if not plan.ok: return BuildReport(False, plan.version, plan.tag, (), built_at, "", plan.diagnostics)
    if not plan.version or not plan.tag: problems.append(Diagnostic("invalid_plan", "plan", "plan version and tag are required"))
    if not plan.artifacts: problems.append(Diagnostic("invalid_plan_artifacts", "artifacts", "plan has no artifacts"))
    seen: set[str] = set()
    for index, artifact in enumerate(plan.artifacts):
        subject = f"artifacts[{index}]"
        if not isinstance(artifact.name, str) or not NAME_RE.match(artifact.name): problems.append(Diagnostic("invalid_plan_artifacts", subject, "invalid artifact name"))
        elif artifact.name in seen: problems.append(Diagnostic("invalid_plan_artifacts", subject, "duplicate artifact name"))
        else: seen.add(artifact.name)
        if artifact.kind not in ARTIFACT_KINDS: problems.append(Diagnostic("invalid_plan_artifacts", subject, "invalid artifact kind"))
        if not isinstance(artifact.content, str) or not artifact.content: problems.append(Diagnostic("invalid_plan_artifacts", subject, "artifact content must be non-empty"))
    if problems: return BuildReport(False, plan.version, plan.tag, (), built_at, "", tuple(problems))
    built = _expected_artifacts(plan.artifacts)
    return BuildReport(True, plan.version, plan.tag, built, built_at, _build_digest(plan.version, plan.tag, built), ())
def verify_release(plan: ReleasePlan, build: BuildReport, approvals: Any, clock: Callable[[], int]) -> VerificationReport:
    """Evaluate plan, changelog, artifact, approval, and rollback gates."""
    if not isinstance(plan, ReleasePlan): raise TypeError("plan must be a ReleasePlan")
    if not isinstance(build, BuildReport): raise TypeError("build must be a BuildReport")
    if not callable(clock): raise TypeError("clock must be callable")
    verified_at = _read_clock(clock); gates: list[GateResult] = []; diagnostics: list[Diagnostic] = []
    def gate(name: str, issues: list[Diagnostic], detail: str) -> None:
        diagnostics.extend(issues); gates.append(GateResult(name, not issues, detail if not issues else f"{len(issues)} issue(s)"))
    integrity: list[Diagnostic] = []
    if not plan.ok: integrity.append(Diagnostic("invalid_plan", "plan", "plan is not ready"))
    else:
        expected = _plan_digest(plan.version, plan.previous_version, plan.channel, plan.tag, plan.bump, plan.changes, plan.changelog, plan.artifacts, plan.approvals_required, plan.rollback, plan.created_at)
        if plan.digest != expected: integrity.append(Diagnostic("plan_digest_mismatch", "plan", "plan digest does not match fields"))
        if plan.tag != f"v{plan.version}": integrity.append(Diagnostic("invalid_plan", "tag", "tag must be v plus version"))
    gate("plan_integrity", integrity, "plan digest and tag verified")
    version_issues: list[Diagnostic] = []; new_version = _parse_version(plan.version); old_version = _parse_version(plan.previous_version) if plan.previous_version is not None else None
    if new_version is None: version_issues.append(Diagnostic("invalid_plan_version", "version", "version must be strict semver"))
    if plan.previous_version is not None and old_version is None: version_issues.append(Diagnostic("invalid_plan_version", "previous_version", "previous_version must be strict semver"))
    if not plan.changes: version_issues.append(Diagnostic("invalid_plan_changes", "changes", "changes must not be empty"))
    for index, change in enumerate(plan.changes):
        if change.kind not in CHANGE_KINDS or not change.summary: version_issues.append(Diagnostic("invalid_plan_changes", f"changes[{index}]", "invalid change entry")); break
    if plan.changes:
        ordered = tuple(sorted(plan.changes, key=_change_key)); expected_bump = _classify_bump(ordered)
        if plan.bump != expected_bump: version_issues.append(Diagnostic("bump_mismatch", "bump", "bump does not match changes"))
        if plan.changelog != _render_changelog(plan.version, ordered): version_issues.append(Diagnostic("changelog_mismatch", "changelog", "changelog does not match changes"))
        if new_version is not None and old_version is not None:
            if new_version <= old_version: version_issues.append(Diagnostic("version_bump_mismatch", "version", "version must increase"))
            else:
                actual = "major" if new_version[0] > old_version[0] else ("minor" if new_version[1] > old_version[1] else "patch")
                if BUMP_RANK[actual] < BUMP_RANK.get(plan.bump, 0): version_issues.append(Diagnostic("version_bump_mismatch", "version", "increment is below required bump"))
    gate("version_and_changelog", version_issues, f"version {plan.version} bump {plan.bump} verified")
    artifact_issues: list[Diagnostic] = []; expected_artifacts = _expected_artifacts(plan.artifacts) if plan.artifacts else ()
    if not plan.ok or not plan.artifacts: artifact_issues.append(Diagnostic("invalid_plan_artifacts", "artifacts", "plan artifacts are missing"))
    if not build.ok: artifact_issues.append(Diagnostic("build_not_ready", "build", "build report is not ready"))
    if build.version != plan.version or build.tag != plan.tag: artifact_issues.append(Diagnostic("build_binding_mismatch", "build", "build version or tag does not match plan"))
    if build.artifacts != expected_artifacts: artifact_issues.append(Diagnostic("artifact_mismatch", "build", "built artifacts do not match plan specs"))
    if build.digest != _build_digest(build.version, build.tag, build.artifacts): artifact_issues.append(Diagnostic("build_digest_mismatch", "build", "build digest does not match artifacts"))
    gate("artifact_checksums", artifact_issues, f"{len(expected_artifacts)} artifact checksums verified")
    approval_issues: list[Diagnostic] = []; valid_approvers: set[str] = set()
    if not isinstance(approvals, (list, tuple)): approval_issues.append(Diagnostic("invalid_approvals", "approvals", "approvals must be a list or tuple"))
    else:
        for index, item in enumerate(approvals):
            subject = f"approvals[{index}]"
            if not isinstance(item, Mapping): approval_issues.append(Diagnostic("invalid_approval", subject, "approval must be a mapping")); continue
            approver, version, approved_at = item.get("approver"), item.get("version"), item.get("approved_at")
            if (not isinstance(approver, str) or not APPROVER_RE.match(approver) or not isinstance(version, str) or isinstance(approved_at, bool) or not isinstance(approved_at, int) or approved_at < 0):
                approval_issues.append(Diagnostic("invalid_approval", subject, "invalid approver, version, or approved_at")); continue
            if version != plan.version: approval_issues.append(Diagnostic("invalid_approval", subject, "approval version does not match release")); continue
            if approved_at < plan.created_at: approval_issues.append(Diagnostic("approval_before_plan", subject, "approval predates plan creation")); continue
            if approved_at > verified_at: approval_issues.append(Diagnostic("approval_from_future", subject, "approval is after verification time")); continue
            valid_approvers.add(approver)
    approvals_count = len(valid_approvers)
    if approvals_count < plan.approvals_required: approval_issues.append(Diagnostic("insufficient_approvals", "approvals", f"{approvals_count} valid approvals, {plan.approvals_required} required"))
    gate("approvals", approval_issues, f"{approvals_count} distinct valid approvals (required {plan.approvals_required})")
    rollback_issues: list[Diagnostic] = []; rollback = plan.rollback
    if not isinstance(rollback, RollbackPlan) or not rollback.steps or rollback.strategy not in ("redeploy_previous", "withdraw"): rollback_issues.append(Diagnostic("rollback_incomplete", "rollback", "rollback plan is incomplete"))
    else:
        if rollback.strategy == "redeploy_previous" and not rollback.previous_version: rollback_issues.append(Diagnostic("rollback_incomplete", "rollback", "redeploy strategy needs previous_version"))
        if plan.channel in CHANNELS and rollback != _plan_rollback(plan.channel, plan.tag, plan.version, plan.previous_version): rollback_issues.append(Diagnostic("rollback_mismatch", "rollback", "rollback does not match release metadata"))
    gate("rollback_readiness", rollback_issues, f"rollback strategy {rollback.strategy} verified")
    return VerificationReport(all(item.passed for item in gates) and not diagnostics, plan.version, plan.tag, tuple(gates), verified_at, plan.digest, build.digest, approvals_count, tuple(diagnostics))
def publish_release(plan: ReleasePlan, build: BuildReport, verification: VerificationReport, clock: Callable[[], int]) -> PublishPlan:
    """Return a deterministic publish plan or a blocked plan; never publishes."""
    if not isinstance(plan, ReleasePlan): raise TypeError("plan must be a ReleasePlan")
    if not isinstance(build, BuildReport): raise TypeError("build must be a BuildReport")
    if not isinstance(verification, VerificationReport): raise TypeError("verification must be a VerificationReport")
    if not callable(clock): raise TypeError("clock must be callable")
    created_at = _read_clock(clock); diagnostics: list[Diagnostic] = []
    if not plan.ok: diagnostics.extend(plan.diagnostics or [Diagnostic("plan_not_ready", "plan", "plan is not ready")])
    if not build.ok: diagnostics.extend(build.diagnostics or [Diagnostic("build_not_ready", "build", "build is not ready")])
    if not verification.ok: diagnostics.extend(verification.diagnostics or [Diagnostic("verification_not_ready", "verification", "verification failed")])
    if (verification.plan_digest != plan.digest or verification.build_digest != build.digest or verification.version != plan.version or verification.tag != plan.tag or build.version != plan.version or build.tag != plan.tag):
        diagnostics.append(Diagnostic("verification_binding_mismatch", "verification", "plan, build, and verification do not bind"))
    expected = _expected_artifacts(plan.artifacts) if plan.artifacts else ()
    if build.artifacts != expected or build.digest != _build_digest(build.version, build.tag, build.artifacts): diagnostics.append(Diagnostic("artifact_mismatch", "build", "built artifacts do not match plan specs"))
    if not isinstance(plan.rollback, RollbackPlan) or not plan.rollback.steps: diagnostics.append(Diagnostic("rollback_incomplete", "rollback", "rollback plan is incomplete"))
    unique = tuple({(d.code, d.subject, d.message): d for d in diagnostics}.values())
    if unique:
        checksums = tuple((artifact.name, artifact.sha256) for artifact in build.artifacts) if build.ok else ()
        return PublishPlan(False, "blocked", plan.version, plan.tag, plan.channel, created_at, (), checksums, plan.rollback, "", tuple(unique))
    checksums = tuple((artifact.name, artifact.sha256) for artifact in build.artifacts)
    steps = [f"freeze changelog for {plan.tag} on {plan.channel}"]
    for artifact in build.artifacts: steps.append(f"stage {artifact.name} ({artifact.kind}, {artifact.size} bytes, sha256 {artifact.sha256})")
    steps.extend([f"attach changelog and release notes to {plan.tag}", f"mark {plan.tag} live on {plan.channel}", f"record rollback plan {plan.rollback.strategy} for {plan.tag}"])
    digest = _publish_digest(plan.tag, plan.channel, checksums, steps, plan.rollback)
    return PublishPlan(True, "ready", plan.version, plan.tag, plan.channel, created_at, tuple(steps), checksums, plan.rollback, digest, ())
```

## Tests
### Input
```yaml
request:
  version: 2.1.0
  previous_version: 1.4.2
  channel: stable
  changes:
    - {kind: feat, summary: Add export endpoint, reference: PR-12}
    - {kind: breaking, summary: Remove legacy hook, reference: PR-14}
    - {kind: fix, summary: Fix retry timer, reference: PR-13}
  artifacts:
    - {name: app.whl, kind: wheel, content: wheel-bytes}
    - {name: app.tar.gz, kind: tarball, content: app-bytes}
```
### Expected
```yaml
bump: major
tag: v2.1.0
approvals_required: 2
artifact_order: [app.tar.gz, app.whl]
rollback: {strategy: redeploy_previous, previous_version: 1.4.2}
changelog_groups: [Breaking Changes, Features, Fixes]
```
```python
from dataclasses import replace
def _request(**overrides):
    request = {"version": "2.1.0", "previous_version": "1.4.2", "channel": "stable",
               "changes": [{"kind": "feat", "summary": "Add export endpoint", "reference": "PR-12"}, {"kind": "breaking", "summary": "Remove legacy hook", "reference": "PR-14"}, {"kind": "fix", "summary": "Fix retry timer", "reference": "PR-13"}],
               "artifacts": [{"name": "app.whl", "kind": "wheel", "content": "wheel-bytes"}, {"name": "app.tar.gz", "kind": "tarball", "content": "app-bytes"}]}
    request.update(overrides); return request
def _approvals(version="2.1.0", names=("alice", "bob"), at=1500):
    return [{"approver": name, "version": version, "approved_at": at} for name in names]
def _ready():
    plan = plan_release(_request(), lambda: 1000); build = build_artifacts(plan, lambda: 2000)
    return plan, build, verify_release(plan, build, _approvals(), lambda: 2000)
def _raises(fn, kind):
    try: fn()
    except kind: return
    raise AssertionError(f"expected {kind.__name__}")
def test_plan_release_orders_changelog_artifacts_and_digest():
    plan = plan_release(_request(), lambda: 1000)
    assert plan.ok and plan.diagnostics == () and (plan.version, plan.previous_version, plan.channel, plan.tag, plan.bump) == ("2.1.0", "1.4.2", "stable", "v2.1.0", "major")
    assert [(c.kind, c.reference) for c in plan.changes] == [("breaking", "PR-14"), ("feat", "PR-12"), ("fix", "PR-13")] and [a.name for a in plan.artifacts] == ["app.tar.gz", "app.whl"]
    assert plan.approvals_required == 2 and plan.created_at == 1000 and len(plan.digest) == 64 and plan.rollback.strategy == "redeploy_previous" and len(plan.rollback.steps) == 4
    assert plan.changelog.startswith("## v2.1.0\n\n### Breaking Changes\n- Remove legacy hook (PR-14)") and "### Features\n- Add export endpoint (PR-12)" in plan.changelog and "### Fixes\n- Fix retry timer (PR-13)" in plan.changelog
    assert plan.rollback.previous_version == "1.4.2" and plan.rollback.steps[1] == "restore previous version 1.4.2 on stable"
    same = plan_release(_request(changes=list(reversed(_request()["changes"])), artifacts=list(reversed(_request()["artifacts"]))), lambda: 1000)
    assert same.digest == plan.digest and same.changelog == plan.changelog and same.artifacts == plan.artifacts
    initial = plan_release(_request(version="0.1.0", previous_version=None, channel="canary", changes=[{"kind": "docs", "summary": "Initial notes"}]), lambda: 1000)
    assert initial.ok and initial.bump == "none" and initial.approvals_required == 1 and initial.rollback.strategy == "withdraw" and len(initial.rollback.steps) == 3
    patch = plan_release(_request(changes=[{"kind": "security", "summary": "Patch CVE"}, {"kind": "fix", "summary": "Fix race"}, {"kind": "docs", "summary": "Guide"}], version="1.4.3"), lambda: 5)
    minor = plan_release(_request(changes=[{"kind": "feat", "summary": "New view"}], version="1.5.0"), lambda: 5)
    assert patch.ok and patch.bump == "patch" and minor.ok and minor.bump == "minor"
def test_plan_validation_version_bumps_and_policy():
    invalid = plan_release(_request(version="1.2", previous_version="bad", channel="nightly", changes="none", artifacts={}), lambda: 1000)
    assert not invalid.ok and invalid.digest == "" and invalid.changes == () and invalid.artifacts == () and invalid.changelog == "" and invalid.rollback.strategy == "unavailable"
    assert {"invalid_version", "invalid_previous_version", "invalid_channel", "invalid_changes", "invalid_artifacts"} <= {d.code for d in invalid.diagnostics}
    assert {"no_changes", "no_artifacts"} <= {d.code for d in plan_release(_request(changes=[], artifacts=[]), lambda: 1000).diagnostics}
    bad_changes = [{"kind": "hotfix", "summary": ""}, {"kind": "fix", "summary": "ok", "reference": "bad ref"}, {"kind": "fix", "summary": "ok2", "reference": "PR-1"}, {"kind": "fix", "summary": "ok3", "reference": "PR-1"}]
    assert {"invalid_change_kind", "invalid_change_summary", "invalid_change_reference", "duplicate_change_reference"} <= {d.code for d in plan_release(_request(changes=bad_changes), lambda: 1000).diagnostics}
    bad_artifacts = [{"name": "bad name", "kind": "zip", "content": ""}, {"name": "a.whl", "kind": "wheel", "content": "x"}, {"name": "a.whl", "kind": "wheel", "content": "y"}]
    assert {"invalid_artifact_name", "invalid_artifact_kind", "invalid_artifact_content", "duplicate_artifact_name"} <= {d.code for d in plan_release(_request(artifacts=bad_artifacts), lambda: 1000).diagnostics}
    assert {"too_many_changes", "too_many_artifacts"} <= {d.code for d in plan_release(_request(), lambda: 1000, ReleasePolicy(max_changes=1, max_artifacts=1)).diagnostics}
    for policy in (ReleasePolicy(approvals_by_channel=(("stable", 2), ("beta", 1))), ReleasePolicy(approvals_by_channel=(("stable", 2), ("beta", 1), ("canary", True))), ReleasePolicy(max_artifacts=0), ReleasePolicy(max_changes=0), ReleasePolicy(max_artifact_chars=0)):
        bad_policy = plan_release(_request(), lambda: 1000, policy); assert not bad_policy.ok and any(d.code == "invalid_policy" for d in bad_policy.diagnostics)
    for request in (_request(version="1.4.2"), _request(version="1.4.1")):
        assert "version_not_incremented" in {d.code for d in plan_release(request, lambda: 1000).diagnostics}
    assert "version_bump_mismatch" in {d.code for d in plan_release(_request(version="1.4.3"), lambda: 1000).diagnostics}
    assert "version_bump_mismatch" in {d.code for d in plan_release(_request(version="1.4.3", changes=[{"kind": "feat", "summary": "Too small"}]), lambda: 1000).diagnostics}
def test_build_artifacts_checksums_and_invalid_plans():
    plan = plan_release(_request(), lambda: 1000); build = build_artifacts(plan, lambda: 2000)
    assert build.ok and build.version == plan.version and build.tag == plan.tag and build.built_at == 2000 and build.diagnostics == () and build == build_artifacts(plan, lambda: 2000)
    assert [a.name for a in build.artifacts] == ["app.tar.gz", "app.whl"] and [a.kind for a in build.artifacts] == ["tarball", "wheel"] and len(build.digest) == 64
    assert build.artifacts[0].size == 9 and build.artifacts[0].sha256 == hashlib.sha256(b"app-bytes").hexdigest() and build.artifacts[1].size == 11 and build.artifacts[1].sha256 == hashlib.sha256(b"wheel-bytes").hexdigest()
    unicode_build = build_artifacts(plan_release(_request(artifacts=[{"name": "u.bin", "kind": "binary", "content": "héllo"}]), lambda: 1000), lambda: 2000); assert unicode_build.artifacts[0].size == 6
    bad_build = build_artifacts(plan_release(_request(version="bad"), lambda: 1000), lambda: 2000); assert not bad_build.ok and bad_build.artifacts == () and bad_build.digest == "" and bad_build.built_at == 2000
    assert not build_artifacts(replace(plan, artifacts=(ArtifactSpec("bad name", "zip", ""),)), lambda: 1).ok
    for call in (lambda: build_artifacts("plan", lambda: 1), lambda: build_artifacts(plan, 5)): _raises(call, TypeError)
def test_verify_release_gates_approvals_and_tampering():
    plan, build, verify = _ready()
    assert verify.ok and verify.verified_at == 2000 and verify.approvals_count == 2 and verify.plan_digest == plan.digest and verify.build_digest == build.digest and verify.diagnostics == ()
    assert [g.name for g in verify.gates] == ["plan_integrity", "version_and_changelog", "artifact_checksums", "approvals", "rollback_readiness"] and all(g.passed for g in verify.gates)
    one = verify_release(plan, build, _approvals(names=("alice",)), lambda: 2000)
    assert not one.ok and not one.gates[3].passed and one.approvals_count == 1 and "insufficient_approvals" in {d.code for d in one.diagnostics}
    duplicate = verify_release(plan, build, _approvals(names=("alice", "alice")), lambda: 2000)
    assert not duplicate.ok and duplicate.approvals_count == 1 and "insufficient_approvals" in {d.code for d in duplicate.diagnostics}
    bad = verify_release(plan, build, [{"approver": "Alice!", "version": "2.1.0", "approved_at": 1500}, {"approver": "carol", "version": "2.0.0", "approved_at": 1500}, {"approver": "dave", "version": "2.1.0", "approved_at": 500}, {"approver": "erin", "version": "2.1.0", "approved_at": 3000}, {"approver": "frank", "version": "2.1.0", "approved_at": True}, "not-a-mapping"], lambda: 2000)
    assert not bad.ok and bad.approvals_count == 0 and {"invalid_approval", "approval_before_plan", "approval_from_future", "insufficient_approvals"} <= {d.code for d in bad.diagnostics}
    assert "invalid_approvals" in {d.code for d in verify_release(plan, build, "approvals", lambda: 2000).diagnostics}
    tampered_build = replace(build, artifacts=(replace(build.artifacts[0], sha256="0" * 64),) + build.artifacts[1:])
    bad_build = verify_release(plan, tampered_build, _approvals(), lambda: 2000)
    assert not bad_build.ok and not bad_build.gates[2].passed and {"artifact_mismatch", "build_digest_mismatch"} <= {d.code for d in bad_build.diagnostics}
    bad_plan = verify_release(replace(plan, changelog="tampered"), build, _approvals(), lambda: 2000)
    assert not bad_plan.ok and {"plan_digest_mismatch", "changelog_mismatch"} <= {d.code for d in bad_plan.diagnostics} and not bad_plan.gates[0].passed and not bad_plan.gates[1].passed
    bad_rollback = verify_release(replace(plan, rollback=RollbackPlan("none", plan.tag, None, ())), build, _approvals(), lambda: 2000)
    assert not bad_rollback.ok and not bad_rollback.gates[4].passed and "rollback_incomplete" in {d.code for d in bad_rollback.diagnostics}
def test_publish_release_ready_blocked_and_types():
    plan, build, verify = _ready(); publish = publish_release(plan, build, verify, lambda: 3000)
    assert publish.ok and publish.status == "ready" and publish.created_at == 3000 and publish.diagnostics == () and publish.rollback == plan.rollback and len(publish.digest) == 64
    assert (publish.version, publish.tag, publish.channel) == (plan.version, plan.tag, plan.channel) and publish.artifact_checksums == tuple((a.name, a.sha256) for a in build.artifacts) and len(publish.steps) == 6
    assert publish.steps[0] == "freeze changelog for v2.1.0 on stable" and publish.steps[1] == f"stage app.tar.gz (tarball, 9 bytes, sha256 {build.artifacts[0].sha256})" and publish.steps[-1] == "record rollback plan redeploy_previous for v2.1.0"
    assert publish_release(plan, build, verify, lambda: 3000) == publish and publish_release(plan, build, verify, lambda: 4000).digest == publish.digest and (plan, build, verify) == _ready()
    blocked = publish_release(plan, build, verify_release(plan, build, _approvals(names=("alice",)), lambda: 2000), lambda: 3000)
    assert not blocked.ok and blocked.status == "blocked" and blocked.steps == () and blocked.digest == "" and "insufficient_approvals" in {d.code for d in blocked.diagnostics}
    tampered = replace(build, artifacts=(replace(build.artifacts[0], sha256="0" * 64),) + build.artifacts[1:])
    assert "artifact_mismatch" in {d.code for d in publish_release(plan, tampered, verify, lambda: 3000).diagnostics}
    plan2 = plan_release(_request(version="3.0.0", previous_version="2.1.0"), lambda: 1000); build2 = build_artifacts(plan2, lambda: 2000); verify2 = verify_release(plan2, build2, _approvals(version="3.0.0"), lambda: 2000)
    assert "verification_binding_mismatch" in {d.code for d in publish_release(plan, build, verify2, lambda: 3000).diagnostics}
    for call in (lambda: publish_release("plan", build, verify, lambda: 1), lambda: publish_release(plan, "build", verify, lambda: 1), lambda: publish_release(plan, build, "verify", lambda: 1), lambda: publish_release(plan, build, verify, 5)): _raises(call, TypeError)
    for bad_clock in (lambda: True, lambda: -1, lambda: "now"): _raises(lambda c=bad_clock: plan_release(_request(), c), ReleaseContractError)
    for call in (lambda: plan_release("request", lambda: 1), lambda: plan_release(_request(), lambda: 1, "policy")): _raises(call, TypeError)
def _run_tests():
    tests = [test_plan_release_orders_changelog_artifacts_and_digest, test_plan_validation_version_bumps_and_policy,
             test_build_artifacts_checksums_and_invalid_plans, test_verify_release_gates_approvals_and_tampering,
             test_publish_release_ready_blocked_and_types]
    for test in tests: test()
    print(f"PASS: {len(tests)} release workflow tests")
_run_tests()
```

## Examples
### Plan, build, verify, and publish a stable release
```python
plan = plan_release(_request(), lambda: 1700000000); print("plan:", plan.ok, plan.tag, plan.bump, plan.approvals_required, plan.rollback.strategy)
print("changelog:\n" + plan.changelog); build = build_artifacts(plan, lambda: 1700000060)
verify = verify_release(plan, build, _approvals(at=1700000030), lambda: 1700000090)
print("gates:", [(g.name, g.passed) for g in verify.gates]); publish = publish_release(plan, build, verify, lambda: 1700000120)
print("publish:", publish.status, publish.artifact_checksums, publish.steps[-1])
```
### Show blocked publish with missing approvals
```python
plan = plan_release(_request(), lambda: 1700000000); build = build_artifacts(plan, lambda: 1700000060)
verify = verify_release(plan, build, _approvals(names=("alice",), at=1700000030), lambda: 1700000090)
blocked = publish_release(plan, build, verify, lambda: 1700000120)
print("verify:", verify.ok, "approvals:", verify.approvals_count, "required:", plan.approvals_required)
print("codes:", [d.code for d in blocked.diagnostics], "status:", blocked.status)
```
### Initial release rollback and validation diagnostics
```python
request = _request(version="0.1.0", previous_version=None, channel="beta", changes=[{"kind": "docs", "summary": "First public notes"}])
initial = plan_release(request, lambda: 1700000000); print("initial:", initial.ok, initial.tag, initial.bump, initial.rollback.strategy, initial.rollback.steps)
bad = plan_release(_request(version="1.4.3"), lambda: 1700000000); print("invalid:", bad.ok, [(d.code, d.subject) for d in bad.diagnostics])
```
## Conformance
| Requirement | Status | Evidence |
|-------------|--------|----------|
| Frontmatter `example-release-workflow`, type workflow, capabilities | Conformant | Version `2.0.0`, four capabilities |
| Deterministic plan, changelog, bump, rollback | Conformant | Ordering, grouping, initial and previous rollback, digest tests |
| Artifact checksums, verification gates, approvals | Conformant | UTF-8 sizes, SHA-256, pass, insufficient, invalid, stale, tampered tests |
| Publish, clock, and type contracts | Conformant | Ready steps, blocked paths, binding checks, invalid clock and type tests |

## Failure Modes
| Condition | Behavior | Recovery |
|-----------|----------|----------|
| Invalid request field or policy | Not-ready plan with field diagnostics | Fix version, channel, changes, artifacts, or policy |
| Version not increased or bump too small | `version_not_incremented` or `version_bump_mismatch` | Use a version increment matching the required bump |
| Plan, build tampered, or mismatched binding | Digest, changelog, artifact, or `verification_binding_mismatch` diagnostics | Regenerate and verify the exact plan and build |
| Missing, duplicate, invalid, stale, or future approval | Approval gate fails; publish blocked | Supply distinct valid approvals after plan creation |
| Incomplete rollback, invalid clock, or wrong type | `rollback_*`, `ReleaseContractError`, or `TypeError` | Re-plan rollback, inject monotonic seconds, pass documented types |

## Quick Reference
| API | Signature | Returns |
|-----|-----------|---------|
| `plan_release` | `plan_release(request, clock, policy=None)` | `ReleasePlan` |
| `build_artifacts` | `build_artifacts(plan, clock)` | `BuildReport` |
| `verify_release` | `verify_release(plan, build, approvals, clock)` | `VerificationReport` |
| `publish_release` | `publish_release(plan, build, verification, clock)` | `PublishPlan` |

## Related Modules
- [Ledger Extract Transform Load](./workflow.mam) - reference three-step pipeline with retry-safe loads
- [Order Fulfillment Workflow](./order-workflow.mam) - ordered steps, bounded retries, reverse compensation
- [Data Sync Workflow](./data-sync-workflow.mam) - snapshot diff, conflict rules, resumable checkpoints
- [Content Review Workflow](./content-review-workflow.mam) - assignment, decisions, change requests, SLA summary
- [Workflow System](../system.mam) - composition root for the workflow example folder

## References
- [MAM Specification](../../../../plan-doc/full-mam.md)
- [Workflow templates](../../../templates/workflow/)
- [Ledger Extract Transform Load](./workflow.mam)
- [Runtime templates](../../../templates/runtime/)
