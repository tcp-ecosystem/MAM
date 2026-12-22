---
# MAM Metadata
id: section-capabilities
name: Capabilities Section
version: 2.0.0
type: module

author: MAM Team

description: >
  Specifies the Capabilities section of the MAM source format. The section
  declares the runtime features, hardware requirements, and environmental
  conditions that a module needs to function correctly.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - spec
  - section
  - capabilities

dependencies:
  - name: mam-spec
    version: "1.0.0"

capabilities:
  - validate
  - extract
  - document

permissions:
  filesystem:
    - read
---

# Capabilities Section

## Purpose

Defines the Capabilities section of the MAM specification. A module uses this
section to declare functional prerequisites that the runtime or host
environment must satisfy before the module can operate. Capabilities
describe what the environment offers: language runtimes, network reach,
storage engines, compute budgets, security primitives, integration surfaces,
and hardware constraints.

Capabilities are prerequisites; permissions are security grants. A module may
declare `network:https` because its implementation needs outbound HTTPS while
separately requesting the `network: internet` permission so the sandbox allows
sockets. The section supports canonical colon-separated list entries with
optional nested details, heading entries with prose descriptions, and
structured tables carrying the schema fields Capability, Category, Level, and
Status. The reference implementation validates names, categories, version
constraints, duplicates, conflicts, ordering, and optional declarations, then
resolves required entries against an available runtime manifest.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| content | string | Yes | Full MAM module text containing the Capabilities section |
| available | list or mapping | No | Capability names or version mappings offered by the runtime |
| caps | list | No | Parsed or raw capability entries supplied directly to validators |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| capabilities | tuple | Parsed Capability records in declaration order |
| diagnostics | tuple | Deterministic Diagnostic records with stable codes and line numbers |
| missing | tuple | Required capability tokens not satisfied by the available manifest |
| valid | bool | True when the report contains no error-severity diagnostic |
| markdown | string | Normalized Markdown fragment rendered by the documenter |

## Capabilities

### validate

Validates capability names, documented and structured categories, semver-like
version constraints, duplicate entries, category conflicts, ordering hints,
annotations, and required-constraint consistency.

### extract

Extracts the Capabilities section from a module and parses list entries,
nested detail lists, capability headings, and structured tables while tracking
source line numbers.

### resolve

Resolves required and optional capabilities against a list or version mapping
provided by the target runtime, returning required entries that are absent or
whose runtime version does not satisfy the declared constraint.

### normalize

Canonicalizes capability names to lowercase, removes duplicate declarations in
stable order, trims nested details, and sorts annotations deterministically.

### document

Renders a deterministic Markdown fragment grouped into Required Capabilities
and Optional Capabilities with annotated tokens and nested details.

## Rules

- Include the section when the module depends on specific environment features.
- Use lowercase, colon-separated names in the form `category:specific-capability`.
- Use documented categories: runtime, network, storage, compute, security, integration, hardware, or a `custom` namespace.
- List each capability at most once; duplicates are compared case-insensitively.
- Place more specific capabilities before general capabilities within the same prefix.
- Use valid version constraints such as `3.12+`, `>=3.10,<4.0`, `~=1.0`, or `*`.
- Mark capabilities that enhance but are not required with the `(optional)` annotation.
- Use `(optional, <platform>)` for platform-specific optional entries and `(deprecated)` for retired entries.
- Do not declare a `none` capability alongside other capabilities in the same category.
- Treat capabilities as prerequisites, not as permission grants or feature flags.
- Nested detail lists are for module-level details such as runtime packages and must remain descriptive.
- Table rows must supply Capability, Category, Level, and Status values accepted by the schema.

## Workflow

```mermaid
flowchart TD
    A[Module Markdown] --> B[Extract Capabilities Section]
    B --> C[Parse Entries Nested Details and Tables]
    C --> D[Validate Names Categories Versions and Conflicts]
    D --> E{Errors Found}
    E -->|Yes| F[Emit Diagnostics]
    E -->|No| G[Resolve Against Available Runtime]
    G --> H[Normalize and Document Manifest]
    F --> H
```

## Python

The reference implementation uses two contiguous standard-library blocks.

```python
"""Capabilities section parser, validator, resolver, normalizer, and documenter."""
from __future__ import annotations
import re
from dataclasses import dataclass, replace
SECTION_HEADING = re.compile(r"^##\s+Capabilities\s*$", re.I)
ANY_H2 = re.compile(r"^##\s+")
BULLET = re.compile(r"^(?P<indent>\s*)[-*+]\s+(?P<body>.+?)\s*$")
ANNOTATION = re.compile(r"\s*\(([^)]*)\)\s*$")
NAME_RE = re.compile(r"^[a-z][a-z0-9:_-]{0,127}$")
CLAUSE_RE = re.compile(r"^(>=|<=|==|!=|~=|\^|>|<)?(\d+(?:\.\d+){0,2})(\+)?$")
DOCS_CATEGORIES = frozenset({"runtime", "network", "storage", "compute", "security", "integration", "hardware"})
SCHEMA_CATEGORIES = frozenset({"core", "integration", "computation", "io", "network", "ai", "data", "security", "utility", "domain"})
VALID_CATEGORIES = DOCS_CATEGORIES | SCHEMA_CATEGORIES | {"custom"}
VALID_PLATFORMS = frozenset({"windows", "linux", "macos", "ios", "android", "any"})
FLAGS = frozenset({"optional", "deprecated", "recommended"})
LEVELS = frozenset({"basic", "standard", "advanced", "expert"})
STATUSES = frozenset({"stable", "beta", "experimental", "deprecated"})
@dataclass(frozen=True)
class Diagnostic:
    """A deterministic validation finding with a stable code."""
    code: str
    severity: str
    message: str
    line: int = 0
@dataclass(frozen=True)
class Capability:
    """A parsed capability declaration with annotations and nested details."""
    token: str
    raw: str
    name: str
    category: str
    segments: tuple[str, ...]
    constraint: str = ""
    optional: bool = False
    deprecated: bool = False
    recommended: bool = False
    platforms: tuple[str, ...] = ()
    annotations: tuple[str, ...] = ()
    details: tuple[str, ...] = ()
    meta: tuple[tuple[str, str], ...] = ()
    line: int = 0
@dataclass(frozen=True)
class CapabilityReport:
    """Aggregate result for a Capabilities section analysis."""
    capabilities: tuple[Capability, ...]
    diagnostics: tuple[Diagnostic, ...]
    missing: tuple[str, ...]
    @property
    def valid(self) -> bool:
        return not any(d.severity == "error" for d in self.diagnostics)
def _strip_comment(text: str) -> str:
    marker = text.find(" #")
    return (text[:marker] if marker >= 0 else text).rstrip()
def _looks_like_constraint(value: str) -> bool:
    return bool(value) and (value[0] in "<>=!~^" or bool(re.match(r"^\d+\.\d+(?:\.\d+)?\+?$", value)))
def validate_version_constraint(constraint: str) -> bool:
    """Return True when a comma-separated version constraint is well formed."""
    if not constraint or not constraint.strip():
        return False
    return constraint.strip() == "*" or all(CLAUSE_RE.match(c.strip()) for c in constraint.split(","))
def validate_capability(name: str) -> bool:
    """Return True when a raw capability token has a valid name and constraint."""
    if "(" in name and not ANNOTATION.search(name):
        return False
    cap = parse_capability(name)
    return bool(cap.name and NAME_RE.match(cap.name) and (not cap.constraint or validate_version_constraint(cap.constraint)))
def validate_category(category: str) -> bool:
    """Return True when the category is documented or a custom namespace."""
    return category.lower() in VALID_CATEGORIES
def validate_platform(platform: str) -> bool:
    """Return True when the platform selector is recognized."""
    return platform.lower() in VALID_PLATFORMS
def parse_capability(text: str, line: int = 0, meta: tuple[tuple[str, str], ...] = ()) -> Capability:
    """Parse one capability entry, annotations, inline comment, and metadata."""
    raw = _strip_comment(text.strip())
    body, annotations = raw, []
    match = ANNOTATION.search(body)
    while match:
        annotations.extend(p.strip().lower() for p in match.group(1).split(",") if p.strip())
        body = body[:match.start()].rstrip()
        match = ANNOTATION.search(body)
    token = body.strip().strip("`")
    parts = [p for p in token.lower().split(":") if p]
    constraint = ""
    if len(parts) >= 3 and _looks_like_constraint(parts[-1]):
        constraint = parts.pop()
    name, meta_map, lower_ann = ":".join(parts), dict(meta), set(annotations)
    return Capability(
        token=token, raw=raw, name=name,
        category=meta_map.get("category", "").lower() or (parts[0] if parts else ""),
        segments=tuple(parts), constraint=constraint,
        optional="optional" in lower_ann, deprecated="deprecated" in lower_ann,
        recommended="recommended" in lower_ann,
        platforms=tuple(a for a in lower_ann if a in VALID_PLATFORMS),
        annotations=tuple(annotations), meta=meta, line=line)
def _split_cells(line: str) -> list[str]:
    return [cell.strip() for cell in line.strip().strip("|").split("|")]
def _parse_numbered(lines: list[tuple[int, str]]) -> list[Capability]:
    caps: list[Capability] = []
    last_index, last_indent, heading_index, in_fence, i = -1, -1, -1, False, 0
    while i < len(lines):
        lineno, line = lines[i]
        stripped = line.strip()
        if stripped.startswith("```"):
            in_fence = not in_fence
        elif not in_fence and stripped:
            if stripped.startswith("|") and i + 1 < len(lines) and re.match(r"^\s*\|?\s*:?-{3,}:?\s*\|", lines[i + 1][1]):
                headers, i = [h.lower() for h in _split_cells(line)], i + 2
                while i < len(lines) and lines[i][1].strip().startswith("|"):
                    row_line, cells = lines[i][0], _split_cells(lines[i][1])
                    if cells and any(cells):
                        record = dict(zip(headers, cells))
                        meta = tuple((k, record.get(k, "")) for k in ("level", "status", "description") if record.get(k))
                        if record.get("category"):
                            meta = (("category", record["category"].lower()),) + meta
                        cap_text = record.get("capability") or record.get("name") or cells[0]
                        caps.append(parse_capability(cap_text, row_line, meta))
                        last_index, heading_index = len(caps) - 1, -1
                    i += 1
                continue
            heading = re.match(r"^###\s+(.+?)\s*$", line)
            bullet = BULLET.match(line)
            if heading:
                token = re.split(r"\s+[—:-]\s+", heading.group(1).strip())[0].strip()
                caps.append(parse_capability(token, lineno))
                last_index, heading_index, last_indent = len(caps) - 1, len(caps) - 1, -1
            elif bullet:
                indent, body = len(bullet.group("indent").expandtabs(2)), bullet.group("body")
                if caps and last_index >= 0 and last_indent >= 0 and indent > last_indent:
                    cap = caps[last_index]
                    caps[last_index] = replace(cap, details=cap.details + (body.replace("`", "").strip(),))
                else:
                    caps.append(parse_capability(body, lineno))
                    last_index, last_indent, heading_index = len(caps) - 1, indent, -1
            elif heading_index >= 0:
                cap = caps[heading_index]
                caps[heading_index] = replace(cap, details=cap.details + (stripped,))
        i += 1
    return caps
def parse_capabilities(body: str) -> list[Capability]:
    """Parse a Capabilities section body into ordered Capability records."""
    return _parse_numbered(list(enumerate(body.splitlines(), start=1)))
def _extract_section(content: str, heading: str = "Capabilities") -> list[tuple[int, str]]:
    pattern = re.compile(r"^##\s+" + re.escape(heading) + r"\s*$", re.I)
    collected: list[tuple[int, str]] = []
    inside = False
    for lineno, line in enumerate(content.splitlines(), start=1):
        if ANY_H2.match(line):
            if inside:
                break
            inside = bool(pattern.match(line))
        elif inside:
            collected.append((lineno, line))
    return collected
def extract_capabilities(content: str) -> list[Capability]:
    """Extract capability declarations from the Capabilities section of a module."""
    return _parse_numbered(_extract_section(content))
```

```python
def _parse_version(version: str) -> tuple[int, int, int]:
    core = re.split(r"[+-]", version.strip(), maxsplit=1)[0]
    nums = [int(p) for p in core.split(".") if p.isdigit()]
    nums += [0] * (3 - len(nums))
    return (nums[0], nums[1], nums[2])
def _satisfies(version: str, constraint: str) -> bool:
    if not constraint or constraint == "*":
        return True
    actual = _parse_version(version)
    for clause in constraint.split(","):
        match = CLAUSE_RE.match(clause.strip())
        if not match:
            return False
        op, raw, plus = match.groups()
        target = _parse_version(raw)
        if plus or op in (None, ">="):
            ok = actual >= target
        elif op == ">":
            ok = actual > target
        elif op == "<=":
            ok = actual <= target
        elif op == "<":
            ok = actual < target
        elif op in ("==", "!="):
            ok = (actual == target) if op == "==" else (actual != target)
        elif op == "~=":
            ok = actual[:2] == target[:2] and actual >= target
        else:
            ok = target <= actual < (target[0] + 1, 0, 0)
        if not ok:
            return False
    return True
def check_duplicates(capabilities: list[str]) -> list[str]:
    """Return duplicate capability strings, compared case-insensitively."""
    seen, duplicates = set(), []
    for cap in capabilities:
        key = cap.strip().lower()
        if key in seen:
            duplicates.append(cap)
        seen.add(key)
    return duplicates
def _coerce(caps: list[Capability] | list[str]) -> list[Capability]:
    return [parse_capability(c) if isinstance(c, str) else c for c in caps]
def _validate_one(cap: Capability) -> list[Diagnostic]:
    out: list[Diagnostic] = []
    if not cap.name or not NAME_RE.match(cap.name):
        out.append(Diagnostic("E_NAME", "error", f"Invalid capability name: {cap.name!r}", cap.line))
    if any(ch.isupper() for ch in cap.token):
        out.append(Diagnostic("W_CASE", "warning", f"Capability should be lowercase: {cap.token}", cap.line))
    if not validate_category(cap.category):
        out.append(Diagnostic("E_CATEGORY", "error", f"Unknown capability category: {cap.category or '(empty)'}", cap.line))
    if cap.constraint and not validate_version_constraint(cap.constraint):
        out.append(Diagnostic("E_VERSION", "error", f"Invalid version constraint: {cap.constraint}", cap.line))
    if ":" not in cap.name and not cap.meta:
        out.append(Diagnostic("W_BARE", "warning", f"Capability lacks category prefix: {cap.name}", cap.line))
    for word in cap.annotations:
        if word not in FLAGS and word not in VALID_PLATFORMS and not word.startswith("use "):
            out.append(Diagnostic("W_ANNOTATION", "warning", f"Unrecognized annotation: {word}", cap.line))
    meta = dict(cap.meta)
    if "level" in meta and meta["level"].lower() not in LEVELS:
        out.append(Diagnostic("E_LEVEL", "error", f"Invalid capability level: {meta['level']}", cap.line))
    if "status" in meta and meta["status"].lower() not in STATUSES:
        out.append(Diagnostic("E_STATUS", "error", f"Invalid capability status: {meta['status']}", cap.line))
    return out
def validate_capabilities(caps: list[Capability] | list[str]) -> list[Diagnostic]:
    """Validate names, categories, versions, duplicates, conflicts, and ordering."""
    items, diagnostics = _coerce(caps), []
    for cap in items:
        diagnostics.extend(_validate_one(cap))
    seen: dict[str, Capability] = {}
    names_seen: dict[str, Capability] = {}
    by_category: dict[str, list[Capability]] = {}
    required: dict[str, str] = {}
    for cap in items:
        key = f"{cap.name}:{cap.constraint}".lower()
        if key in seen:
            diagnostics.append(Diagnostic("E_DUPLICATE", "error", f"Duplicate capability: {cap.token}", cap.line))
        seen[key] = cap
        if cap.name in names_seen and names_seen[cap.name].constraint != cap.constraint:
            diagnostics.append(Diagnostic("W_CONSTRAINT", "warning", f"Multiple constraints for {cap.name}", cap.line))
        if any(n.startswith(cap.name + ":") and n != cap.name for n in names_seen):
            diagnostics.append(Diagnostic("W_ORDER", "warning", f"General capability {cap.name} precedes a specific one", cap.line))
        names_seen.setdefault(cap.name, cap)
        by_category.setdefault(cap.category, []).append(cap)
        if not cap.optional:
            previous = required.get(cap.name)
            if previous is not None and previous != cap.constraint:
                diagnostics.append(Diagnostic("E_VERSION_CONFLICT", "error", f"Incompatible constraints for {cap.name}", cap.line))
            required[cap.name] = cap.constraint
    for category, members in by_category.items():
        has_none = any(c.segments and c.segments[-1] == "none" for c in members)
        has_other = any(c.segments and c.segments[-1] != "none" for c in members)
        if len(members) > 1 and has_none and has_other:
            line = next(c.line for c in members if c.segments and c.segments[-1] == "none")
            diagnostics.append(Diagnostic("E_CONFLICT", "error", f"Conflicting 'none' capability in {category}", line))
    return diagnostics
def _available_map(available: list[str] | set[str] | dict[str, str] | None) -> dict[str, str | bool]:
    if available is None:
        return {}
    if isinstance(available, dict):
        return {str(k).lower(): v for k, v in available.items()}
    return {str(item).lower(): True for item in available}
def resolve_capabilities(caps: list[Capability] | list[str], available: list[str] | set[str] | dict[str, str] | None) -> list[str]:
    """Return required capability tokens not satisfied by the runtime manifest."""
    pool, missing = _available_map(available), []
    for cap in _coerce(caps):
        if cap.optional:
            continue
        satisfied = False
        if cap.name in pool:
            value = pool[cap.name]
            satisfied = _satisfies(str(value), cap.constraint) if cap.constraint and isinstance(value, str) else True
        elif cap.category in pool:
            satisfied = True
        if not satisfied:
            missing.append(cap.token)
    return missing
def normalize_capabilities(caps: list[Capability] | list[str]) -> list[Capability]:
    """Trim, lowercase, deduplicate, and canonicalize declarations in order."""
    result: list[Capability] = []
    seen: set[str] = set()
    for cap in _coerce(caps):
        name = cap.name.lower().strip(":")
        canonical = replace(cap, name=name, category=name.split(":")[0] if ":" in name else cap.category,
                            segments=tuple(name.split(":")), details=tuple(d.strip() for d in cap.details if d.strip()),
                            annotations=tuple(sorted(set(cap.annotations))))
        key = f"{canonical.name}:{canonical.constraint}"
        if key not in seen:
            seen.add(key)
            result.append(canonical)
    return result
def _render_token(cap: Capability) -> str:
    token = cap.name + (f":{cap.constraint}" if cap.constraint else "")
    flags = []
    if cap.optional:
        flags.append("optional")
    flags.extend(p for p in cap.platforms if p != "any")
    if cap.deprecated:
        flags.append("deprecated")
    if cap.recommended:
        flags.append("recommended")
    return f"`{token}`" + (f" ({', '.join(flags)})" if flags else "")
def document_capabilities(caps: list[Capability] | list[str]) -> str:
    """Render a deterministic Markdown fragment grouped into required and optional entries."""
    items = _coerce(caps)
    lines = ["## Capabilities", ""]
    if not items:
        return "\n".join(lines + ["_No capabilities declared._", ""])
    for title, subset in (("Required Capabilities", [c for c in items if not c.optional]),
                          ("Optional Capabilities", [c for c in items if c.optional])):
        if not subset:
            continue
        lines.extend([f"### {title}", ""])
        for cap in subset:
            lines.append(f"- {_render_token(cap)}")
            lines.extend(f"  - {detail}" for detail in cap.details)
        lines.append("")
    return "\n".join(lines)
def analyze_capabilities(content: str, available: list[str] | set[str] | dict[str, str] | None = None) -> CapabilityReport:
    """Extract, validate, and resolve the Capabilities section of a module."""
    caps = extract_capabilities(content)
    diagnostics: list[Diagnostic] = []
    if not caps and SECTION_HEADING.search(content) is None:
        diagnostics.append(Diagnostic("E_MISSING_SECTION", "error", "Module has no Capabilities section"))
    diagnostics.extend(validate_capabilities(caps))
    missing = resolve_capabilities(caps, available) if available is not None else []
    return CapabilityReport(tuple(caps), tuple(diagnostics), tuple(missing))
```

## Tests

### Input

```yaml
content: |
  ## Capabilities

  - runtime:python:3.12+
  - runtime:python:modules
    - `json` - JSON parsing
  - network:https
  - storage:redis (optional)
available:
  runtime:python: "3.12.4"
  network: true
```

### Expected

```yaml
valid: true
missing: []
errors: []
warnings: []
```

```python
def test_version_constraint_forms():
    assert validate_version_constraint("3.10+") and validate_version_constraint(">=3.10,<4.0")
    assert validate_version_constraint("~=1.0") and validate_version_constraint("*")
    assert not validate_version_constraint("3.x") and not validate_version_constraint(">=3.10,,<4")
def test_parse_annotations_and_constraints():
    cap = parse_capability("compute:gpu:cuda (optional, linux) # accelerator")
    assert cap.name == "compute:gpu:cuda" and cap.category == "compute"
    assert cap.optional and cap.platforms == ("linux",)
    vcap = parse_capability("runtime:python:>=3.10,<4.0")
    assert (vcap.name, vcap.constraint) == ("runtime:python", ">=3.10,<4.0")
def test_extract_lists_details_headings_and_tables():
    content = ("## Capabilities\n\n- runtime:python:3.12+\n"
               "- runtime:python:modules\n  - `json` - JSON parsing\n  - `asyncio` - Async support\n"
               "- network:https (optional)\n\n| Capability | Category | Level | Status |\n"
               "|------------|----------|-------|--------|\n| file-read | io | basic | stable |\n"
               "| network-request | network | advanced | beta |\n")
    caps = extract_capabilities(content)
    assert [c.name for c in caps[:3]] == ["runtime:python", "runtime:python:modules", "network:https"]
    assert caps[1].details == ("json - JSON parsing", "asyncio - Async support")
    assert caps[3].category == "io" and dict(caps[3].meta)["level"] == "basic"
def test_validation_diagnostics():
    caps = [parse_capability("Runtime:Python:3.12+", line=2), parse_capability("unknown:thing", line=3),
            parse_capability("network:https", line=4), parse_capability("network:https", line=5),
            parse_capability("network:none", line=6), parse_capability("runtime:python:3.10+", line=7)]
    codes = {d.code for d in validate_capabilities(caps)}
    assert {"W_CASE", "E_CATEGORY", "E_DUPLICATE", "E_CONFLICT", "E_VERSION_CONFLICT"} <= codes
    assert validate_capability("network:https") and not validate_capability("Network Access")
    assert validate_category("runtime") and validate_category("custom") and not validate_category("magic")
    assert validate_platform("linux") and check_duplicates(["a:b", "A:B", "c:d"]) == ["A:B"]
def test_resolve_normalize_document_and_report():
    content = "## Capabilities\n\n- runtime:python:3.12+\n- network:https\n- storage:redis (optional)\n"
    caps = extract_capabilities(content)
    assert resolve_capabilities(caps, {"runtime:python": "3.12.4", "network": "yes"}) == []
    assert resolve_capabilities(caps, {"runtime:python": "3.9.0", "network": "yes"}) == ["runtime:python:3.12+"]
    assert resolve_capabilities(caps, ["runtime", "network"]) == []
    assert resolve_capabilities(caps, []) == ["runtime:python:3.12+", "network:https"]
    norm = normalize_capabilities(caps + [parse_capability("runtime:python:3.12+")])
    assert len(norm) == 3 and "`storage:redis` (optional)" in document_capabilities(norm)
    report = analyze_capabilities(content, {"runtime": "3.12", "network": "yes"})
    assert report.valid and report.missing == ()
    missing = analyze_capabilities("# M\n\n## Purpose\n\nText.\n")
    assert not missing.valid and missing.diagnostics[0].code == "E_MISSING_SECTION"
if __name__ == "__main__":
    tests = sorted((name, obj) for name, obj in globals().items() if name.startswith("test_") and callable(obj))
    for name, fn in tests:
        fn()
        print("PASS", name)
    print(f"{len(tests)} capability tests passed")
```

## Examples

### Nested module details

```markdown
## Capabilities

- runtime:python:3.12+
- runtime:python:modules
  - `json` - JSON parsing
  - `asyncio` - Async support
  - `typing` - Type hints
- storage:sqlite:3.35+
```

### Optional platform capabilities

```markdown
## Capabilities

- runtime:python:3.12+
- compute:gpu:cuda (optional, linux)
- compute:memory:512mb
- storage:redis (optional)
- security:tls:1.2+
```

### Structured table form

```markdown
## Capabilities

| Capability | Category | Level | Status |
|------------|----------|-------|--------|
| code-generation | ai | standard | stable |
| file-read | io | basic | stable |
| network-request | network | advanced | beta |
```

### Conflicting entries

```markdown
## Capabilities

- network:https
- network:none
```

The analyzer emits `E_CONFLICT` for the `none` entry because the category
contains both a concrete requirement and a category-wide denial.

## Conformance

| Level | Required Behavior | Reference Evidence | Status |
|-------|-------------------|--------------------|--------|
| Basic | Parse canonical list entries and annotations | test_extract_lists_details_headings_and_tables | Required |
| Standard | Reject invalid names, categories, versions, and duplicates | test_validation_diagnostics | Required |
| Strict | Enforce conflict, ordering, and constraint diagnostics | validate_capabilities | Required |
| Extended | Support headings, nested details, tables, and runtime resolution | test_resolve_normalize_document_and_report | Required |

## Failure Modes

| Failure | Cause | Detection | Recovery |
|---------|-------|-----------|----------|
| Unknown category | Typo or missing namespace prefix | `E_CATEGORY` diagnostic | Use a documented category or `custom:<vendor>:<name>` |
| Invalid version | Non-semver clause such as `3.x` | `E_VERSION` diagnostic | Rewrite as `3.12+`, `>=3.10,<4.0`, or `~=1.0` |
| Duplicate entry | Same capability listed twice | `E_DUPLICATE` diagnostic | Remove the duplicate; keep optional and required flags consistent |
| Category conflict | `category:none` paired with a concrete requirement | `E_CONFLICT` diagnostic | Choose either the denial or the concrete capability |
| Required version conflict | Required capability has incompatible constraints | `E_VERSION_CONFLICT` diagnostic | Merge ranges or mark the alternate profile optional |
| Missing capability | Runtime manifest lacks a required entry | `missing` result from resolver | Provision the feature or relax the constraint |
| Unrecognized annotation | Unknown token inside parentheses | `W_ANNOTATION` warning | Use optional, deprecated, recommended, or a valid platform |

## Quick Reference

| Item | Syntax or Value | Notes |
|------|-----------------|-------|
| Canonical entry | `runtime:python:3.12+` | Category, specific capability, optional constraint |
| Nested detail | indented bullet with name and description | Two-space indent under a parent bullet |
| Optional marker | `(optional)` | Excluded from `missing` results |
| Platform marker | `(optional, linux)` | Platforms: windows, linux, macos, ios, android, any |
| Version operators | `>=`, `<=`, `==`, `!=`, `~=`, `^`, `>`, `<` | Comma-separated clauses are combined |
| Category set | runtime, network, storage, compute, security, integration, hardware | Schema categories are also accepted in tables |
| Key diagnostic codes | E_NAME, E_CATEGORY, E_VERSION, E_DUPLICATE, E_CONFLICT | Stable codes with source line numbers |
| Table columns | Capability, Category, Level, Status | Level: basic, standard, advanced, expert |

## Related Modules

- [Permissions](./permissions.mam): Security grants that complement capability prerequisites.
- [Dependencies](./dependencies.mam): Module-level dependencies versus environment capabilities.
- [Python](./python.mam): Runtime-specific code block semantics.
- [Metadata](./metadata.mam): Module-level capability declarations in front matter.
- [Tests](./tests.mam): Validation test conventions for capability manifests.

## References

- [MAM Specification](../SPEC.md): Canonical source format and section ordering.
- [Capabilities Section Reference](./capabilities.md): Detailed syntax, examples, and FAQ.
- [Capabilities JSON Schema](../schema/sections/capabilities.schema.json): Structured section schema.
- [MAM Section Grammar](../grammar/section-grammar.bnf): Capabilities content grammar.
- [Semantic Versioning](https://semver.org/): Version constraint conventions.
