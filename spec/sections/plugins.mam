---
# MAM Metadata
id: section-plugins
name: Plugins Section
version: 2.0.0
type: module

author: MAM Team

description: >
  Specifies the Plugins section of the MAM source format. The section lists
  the plugins that a module depends on for extensions and extra functionality.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - spec
  - section
  - plugins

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

# Plugins Section

## Purpose

Defines the Plugins section of the MAM specification. A module uses this section
to declare the plugins, extensions, and add-ons that provide additional runtime
functionality, version requirements, load ordering, lifecycle hooks, conflict
rules, configuration, and optional capabilities. Plugins are MAM-specific
extensions; general code libraries belong in the Dependencies section.

The reference implementation accepts bullet declarations such as
`- @mam/plugin-yaml`, inline or spaced version constraints such as
`- @mam/plugin-yaml >= 1.0.0` and `- @mam/plugin-logger@^2.0.0`, parenthesized
markers such as `(optional)` and `(deprecated, use @mam/plugin-new)`, inline
descriptions after ` - `, nested metadata and configuration bullets, and
Markdown tables carrying Plugin, Version, Load Order, Priority, Required, and
Description columns. It validates names, categories, version constraints,
duplicates, conflicts, hooks, sources, priorities, and configuration, resolves
required entries against available plugins and versions, and renders
deterministic documentation.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| content | string | Yes | Full MAM module text containing the Plugins section |
| available | list, set, or mapping | No | Available plugin names, optionally mapped to concrete versions |
| plugins | list | No | Parsed or raw plugin entries supplied directly to validators |
| config | mapping or list | No | Plugin configuration mapping supplied to configuration checks |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| plugins | tuple | Parsed Plugin records in declaration order |
| diagnostics | tuple | Deterministic Diagnostic records with stable codes and line numbers |
| valid | bool | True when no error-severity diagnostic was emitted |
| errors | tuple | Error diagnostics with codes, messages, and source lines |
| warnings | tuple | Warning diagnostics for advisory conditions |
| missing | tuple | Required plugin names absent from the available set |
| unsatisfied | tuple | Required plugins whose available version fails the constraint |
| markdown | string | Normalized Markdown fragment rendered by the documenter |

## Capabilities

### extract

Extracts the Plugins section from a module while ignoring fenced code blocks,
comments, and group headers. Parses top-level plugin bullets, inline `@version`
suffixes, spaced version constraints, parenthesized markers, descriptions,
nested configuration and metadata bullets, and structured Markdown tables,
recording source line numbers and syntax forms.

### validate

Validates official `@mam/` plugins, `@community/` plugins, and custom names;
checks lowercase naming, hyphen rules, length limits, version constraint syntax,
contradictory ranges, duplicate plugin names, self-conflicts, pairwise
conflicts, load orders, priorities, sources, source URLs, lifecycle hooks,
boolean flags, configuration keys, and description lengths.

### resolve

Resolves required and optional plugins against an available name list or
name-to-version mapping using deterministic semver comparison. Required
plugins that are absent are reported as missing, required plugins whose
available version violates the constraint are reported as unsatisfied, and
optional plugins are tracked separately.

### normalize

Canonicalizes names to lowercase, normalizes version constraints, trims text
fields, deduplicates list fields, removes duplicate declarations in stable
order, and preserves declaration order and configuration key ordering.

### document

Renders a deterministic Markdown fragment grouped into Required Plugins and
Optional Plugins with versions, descriptions, load order, priority, hooks,
provides, conflicts, source details, and nested configuration entries.

## Rules

- Prefer official `@mam/` plugins; community plugins use `@community/` and
  custom plugins use a bare lowercase name without a scope prefix.
- Plugin suffixes must start with a lowercase letter, contain only lowercase
  letters, digits, and hyphens, and be at most 64 characters long.
- Use the `@mam/plugin-name@version` form or a spaced constraint such as
  `>= 1.0.0`, `~= 2.0`, `^1.2.0`, `== 1.5.0`, or `>= 1.0.0, < 2.0.0`.
- Include version constraints when possible; a bare plugin defaults to `*`.
- List each plugin only once; duplicate names are errors even when version
  constraints or descriptions differ.
- Mark non-essential plugins with the `(optional)` suffix; optional plugins do
  not fail resolution when absent.
- Mark retired plugins with `(deprecated, use @mam/plugin-new)` and document
  the replacement or migration path.
- Document what each plugin provides after ` - ` and keep descriptions within
  256 characters.
- Add nested configuration bullets such as `host: localhost` and `port: 6379`
  for plugin-specific settings; duplicate configuration keys are warnings.
- Nested metadata keys `load_order`, `priority`, `required`, `optional`,
  `source`, `source_url`, `provides`, `conflicts_with`, `hooks`, `deprecated`,
  and `replaces` map to schema fields.
- Load order must be `before`, `after`, `代替`, or `parallel`; priority must be
  an integer from 0 to 1000 where lower numbers load first.
- Source must be `registry`, `local`, `git`, or `url`; git and url sources
  require a valid `source_url`.
- Lifecycle hooks must be chosen from `on_load`, `on_init`, `on_pre_execute`,
  `on_post_execute`, `on_error`, `on_unload`, `on_config_change`, and
  `on_dependency_ready`.
- Declare conflicts with `conflicts_with`; a plugin cannot conflict with itself
  and conflicting plugins cannot coexist.
- Never encode credentials, tokens, or private registry passwords in plugin
  entries or configuration.
- Table rows use the schema columns Plugin, Version, Load Order, Priority,
  Required, and Description; additional schema columns are also accepted.

## Workflow

```mermaid
flowchart TD
    A[MAM Content] --> B[Locate Plugins Section]
    B --> C{Section Present?}
    C -->|No| D[Return Optional Section Result]
    C -->|Yes| E[Parse Bullets Markers Nested Details and Tables]
    E --> F[Validate Names Versions Hooks Conflicts and Fields]
    F --> G{Available Set Provided?}
    G -->|Yes| H[Resolve Required and Optional Plugins]
    G -->|No| I[Skip Resolution]
    H --> J[Normalize and Document Report]
    I --> J
    D --> J
```

## Python

The reference implementation uses three contiguous standard-library blocks.

```python
"""Plugins section parser, validator, resolver, and documenter."""

from __future__ import annotations

from dataclasses import dataclass, replace
from typing import Iterable, Mapping, Sequence
import re

HOOKS = frozenset(
    {
        "on_load", "on_init", "on_pre_execute", "on_post_execute",
        "on_error", "on_unload", "on_config_change", "on_dependency_ready",
    }
)
LOAD_ORDERS = frozenset({"before", "after", "代替", "parallel"})
SOURCES = frozenset({"registry", "local", "git", "url"})
OFFICIAL_PREFIX = "@mam/"
COMMUNITY_PREFIX = "@community/"
NAME_RE = re.compile(r"^[a-z][a-z0-9-]{0,63}$")
SECTION_HEADING = re.compile(r"^##\s+Plugins\s*$", re.I)
ANY_H2 = re.compile(r"^##\s+")
BULLET_RE = re.compile(r"^(?P<indent>[ \t]*)[-*+]\s+(?P<body>.+?)\s*$")
FENCE_RE = re.compile(r"^\s*(```|~~~)")
COMMENT_RE = re.compile(r"\s+#\s?(.*)$")
MARKER_RE = re.compile(r"\s*\(([^()]*)\)\s*$")
DETAIL_RE = re.compile(r"^(?P<key>[A-Za-z_][A-Za-z0-9_-]*)\s*:\s*(?P<value>.*)$")
VERSION_RE = re.compile(
    r"^(0|[1-9]\d*)(?:\.(0|[1-9]\d*)){0,2}"
    r"(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?"
    r"(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$"
)
CLAUSE_RE = re.compile(r"^(>=|<=|==|!=|~=|\^|~|>|<)?\s*(\S+)$")
VERSION_PARTS_RE = re.compile(
    r"^(0|[1-9]\d*)(?:\.(0|[1-9]\d*))?(?:\.(0|[1-9]\d*))?"
    r"(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?"
    r"(?:\+([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$"
)
METADATA_KEYS = frozenset(
    {
        "load_order", "load-order", "priority", "required", "optional",
        "description", "source", "source_url", "source-url", "provides",
        "conflicts_with", "conflicts-with", "conflicts", "hooks",
        "deprecated", "replaces",
    }
)


@dataclass(frozen=True)
class Diagnostic:
    """A deterministic validation finding with a stable code."""

    severity: str
    code: str
    message: str
    line: int = 0

    def format(self) -> str:
        location = f" line {self.line}" if self.line else ""
        return f"[{self.severity}] {self.code}{location}: {self.message}"


@dataclass(frozen=True)
class Plugin:
    """A parsed plugin declaration with schema fields and nested configuration."""

    name: str
    version: str = "*"
    load_order: str = "after"
    priority: int | str = 500
    required: bool = True
    optional: bool = False
    description: str = ""
    source: str = "registry"
    source_url: str = ""
    config: tuple[tuple[str, str], ...] = ()
    conflicts_with: tuple[str, ...] = ()
    provides: tuple[str, ...] = ()
    hooks: tuple[str, ...] = ()
    deprecated: bool = False
    deprecation_note: str = ""
    replaces: str = ""
    comment: str = ""
    markers: tuple[str, ...] = ()
    field_issues: tuple[tuple[str, str, str], ...] = ()
    raw: str = ""
    line: int = 0

    @property
    def category(self) -> str:
        return classify_category(self.name)

    @property
    def is_required(self) -> bool:
        return self.required and not self.optional


@dataclass(frozen=True)
class PluginResolution:
    """Result of resolving plugins against an available plugin manifest."""

    satisfied: tuple[str, ...] = ()
    missing: tuple[str, ...] = ()
    unsatisfied: tuple[str, ...] = ()
    optional_missing: tuple[str, ...] = ()
    optional_unsatisfied: tuple[str, ...] = ()

    @property
    def complete(self) -> bool:
        return not self.missing and not self.unsatisfied


@dataclass(frozen=True)
class PluginReport:
    """Aggregate extraction, validation, and resolution result."""

    plugins: tuple[Plugin, ...]
    diagnostics: tuple[Diagnostic, ...]
    missing: tuple[str, ...] = ()
    unsatisfied: tuple[str, ...] = ()
    optional_missing: tuple[str, ...] = ()
    section_found: bool = True

    @property
    def errors(self) -> tuple[Diagnostic, ...]:
        return tuple(d for d in self.diagnostics if d.severity == "error")

    @property
    def warnings(self) -> tuple[Diagnostic, ...]:
        return tuple(d for d in self.diagnostics if d.severity == "warning")

    @property
    def valid(self) -> bool:
        return not self.errors


def classify_category(name: str) -> str:
    """Classify a plugin name as official, community, custom, or unknown."""

    if name.startswith(OFFICIAL_PREFIX):
        return "official"
    if name.startswith(COMMUNITY_PREFIX):
        return "community"
    if name.startswith("@"):
        return "unknown"
    return "custom"


def validate_category(plugin: str) -> bool:
    """Return True for official, community, or unscoped custom plugin names."""

    return classify_category(plugin.strip()) != "unknown"


def validate_plugin_name(name: str) -> bool:
    """Return True when a plugin identifier follows documented naming rules."""

    candidate = name.strip().strip("`")
    if not candidate or candidate != candidate.strip():
        return False
    if candidate.startswith(OFFICIAL_PREFIX):
        suffix = candidate[len(OFFICIAL_PREFIX):]
        return len(suffix) <= 64 and bool(NAME_RE.match(suffix))
    if candidate.startswith(COMMUNITY_PREFIX):
        suffix = candidate[len(COMMUNITY_PREFIX):]
        return len(suffix) <= 64 and bool(NAME_RE.match(suffix))
    if candidate.startswith("@"):
        return False
    return len(candidate) <= 64 and bool(NAME_RE.match(candidate))


def _split_comment(body: str) -> tuple[str, str]:
    match = COMMENT_RE.search(body)
    if not match:
        return body.strip(), ""
    return body[: match.start()].strip(), match.group(1).strip()


def _split_list(value: str) -> tuple[str, ...]:
    if not value.strip():
        return ()
    return tuple(item.strip().strip("`") for item in re.split(r"[,;]", value) if item.strip())


def _parse_bool(value: str) -> bool | None:
    lowered = value.strip().lower()
    if lowered in {"yes", "true", "1", "y", "required"}:
        return True
    if lowered in {"no", "false", "0", "n", "optional"}:
        return False
    return None


def _split_cells(line: str) -> list[str]:
    return [cell.strip() for cell in line.strip().strip("|").split("|")]


def _is_separator(line: str) -> bool:
    return bool(re.match(r"^\s*\|?\s*:?-{3,}:?\s*\|", line))


def _split_name_version(token: str) -> tuple[str, str]:
    candidate = token.strip().strip("`")
    if candidate.startswith("@"):
        rest = candidate[1:]
        index = rest.find("@")
        if index >= 0:
            cut = index + 1
            return candidate[:cut], candidate[cut + 1:]
        return candidate, ""
    index = candidate.find("@")
    if index > 0:
        return candidate[:index], candidate[index + 1:]
    return candidate, ""


def _parse_markers(text: str) -> tuple[str, tuple[str, ...], dict[str, str], tuple[str, str, str]]:
    remaining = text.strip()
    markers: list[str] = []
    meta: dict[str, str] = {}
    issues: list[tuple[str, str, str]] = []
    while True:
        match = MARKER_RE.search(remaining)
        if not match:
            break
        marker = match.group(1).strip()
        remaining = remaining[: match.start()].rstrip()
        markers.append(marker)
        for part in [p.strip() for p in marker.split(",") if p.strip()]:
            lowered = part.lower()
            if lowered in {"optional", "required", "deprecated"}:
                meta[lowered] = "true"
            elif lowered.startswith("use "):
                meta["deprecation_note"] = part.strip()
            elif "=" in part:
                key, value = part.split("=", 1)
                meta[key.strip().lower().replace("-", "_")] = value.strip()
            else:
                issues.append(("warning", "W_UNKNOWN_MARKER", f"Unrecognized plugin marker: ({part})"))
    return remaining, tuple(markers), meta, tuple(issues)


def parse_plugin_entry(body: str, line: int = 0) -> Plugin:
    """Parse one plugin bullet body into a Plugin record."""

    spec, comment = _split_comment(body)
    description = ""
    if " - " in spec:
        spec, description = spec.split(" - ", 1)
        spec = spec.strip()
        description = description.strip()
    spec, markers, marker_meta, issues = _parse_markers(spec)
    parts = spec.split(None, 1)
    name_token = parts[0] if parts else ""
    name, inline_version = _split_name_version(name_token)
    version = inline_version.strip() if inline_version else ""
    if len(parts) > 1 and parts[1].strip():
        version = f"{version} {parts[1].strip()}".strip() if version else parts[1].strip()
    if not version:
        version = "*"
    optional = marker_meta.get("optional") == "true"
    required = not optional
    if marker_meta.get("required") == "true":
        optional, required = False, True
    deprecated = marker_meta.get("deprecated") == "true"
    note = marker_meta.get("deprecation_note", "")
    priority: int | str = 500
    load_order = "after"
    if "load_order" in marker_meta:
        load_order = marker_meta["load_order"]
    if "priority" in marker_meta:
        raw_priority = marker_meta["priority"]
        try:
            priority = int(raw_priority)
        except ValueError:
            priority = raw_priority
            issues = issues + (("error", "E_PRIORITY", f"Invalid priority value: {raw_priority!r}"),)
    return Plugin(
        name=name,
        version=version,
        load_order=load_order,
        priority=priority,
        required=required,
        optional=optional,
        description=description,
        deprecated=deprecated,
        deprecation_note=note,
        comment=comment,
        markers=markers,
        field_issues=issues,
        raw=body.strip(),
        line=line,
    )


def _apply_detail(plugin: Plugin, detail: str, line: int = 0) -> Plugin:
    """Apply one nested metadata or configuration line to a Plugin record."""

    text = detail.strip()
    if text.startswith(("- ", "* ", "+ ")):
        text = text[2:].strip()
    match = DETAIL_RE.match(text)
    if not match:
        return replace(
            plugin,
            field_issues=plugin.field_issues + (
                ("error", "E_CONFIG_FORMAT", f"Expected key: value detail, got {text!r}", line or plugin.line),
            ),
        )
    key = match.group("key").strip()
    value = match.group("value").strip()
    normalized = key.lower().replace("-", "_")
    issues = plugin.field_issues
    if normalized not in METADATA_KEYS:
        if not key:
            issues = issues + (("error", "E_CONFIG_KEY", "Configuration key must not be empty", line or plugin.line),)
        return replace(plugin, config=plugin.config + ((key, value),), field_issues=issues)
    if normalized == "load_order":
        return replace(plugin, load_order=value)
    if normalized == "priority":
        try:
            return replace(plugin, priority=int(value))
        except ValueError:
            return replace(plugin, priority=value)
    if normalized in {"required", "optional"}:
        flag = _parse_bool(value)
        if flag is None:
            issue = ("error", "E_FLAG", f"Invalid boolean value for {key}: {value!r}", line or plugin.line)
            return replace(plugin, field_issues=issues + (issue,))
        if normalized == "required":
            return replace(plugin, required=flag, optional=not flag)
        return replace(plugin, optional=flag, required=not flag)
    if normalized == "description":
        return replace(plugin, description=value)
    if normalized == "source":
        return replace(plugin, source=value)
    if normalized == "source_url":
        return replace(plugin, source_url=value)
    if normalized == "provides":
        return replace(plugin, provides=plugin.provides + _split_list(value))
    if normalized in {"conflicts_with", "conflicts"}:
        return replace(plugin, conflicts_with=plugin.conflicts_with + _split_list(value))
    if normalized == "hooks":
        return replace(plugin, hooks=plugin.hooks + _split_list(value))
    if normalized == "deprecated":
        flag = _parse_bool(value)
        if flag is None:
            issue = ("error", "E_FLAG", f"Invalid boolean value for {key}: {value!r}", line or plugin.line)
            return replace(plugin, field_issues=issues + (issue,))
        return replace(plugin, deprecated=flag)
    if normalized == "replaces":
        return replace(plugin, replaces=value)
    return plugin
```

```python
def _parse_config_cell(value: str) -> tuple[tuple[str, str], ...]:
    if not value.strip():
        return ()
    pairs: list[tuple[str, str]] = []
    for piece in re.split(r"[;,]", value):
        item = piece.strip()
        if not item:
            continue
        if "=" in item:
            key, val = item.split("=", 1)
        elif ":" in item:
            key, val = item.split(":", 1)
        else:
            continue
        if key.strip():
            pairs.append((key.strip(), val.strip()))
    return tuple(pairs)


def _plugin_from_record(record: Mapping[str, str], line: int) -> Plugin:
    raw_name = (record.get("plugin") or record.get("name") or "").strip()
    base = parse_plugin_entry(raw_name, line) if raw_name else Plugin(name="", line=line)
    version = (record.get("version") or record.get("constraint") or base.version).strip() or "*"
    load_order = (record.get("load_order") or record.get("load order") or base.load_order).strip()
    raw_priority = (record.get("priority") or "").strip()
    priority: int | str = base.priority
    issues = list(base.field_issues)
    if raw_priority:
        try:
            priority = int(raw_priority)
        except ValueError:
            priority = raw_priority
            issues.append(("error", "E_PRIORITY", f"Invalid priority value: {raw_priority!r}", line))
    description = (record.get("description") or record.get("purpose") or base.description).strip()
    source = (record.get("source") or base.source).strip()
    source_url = (record.get("source_url") or record.get("source url") or base.source_url).strip()
    config = _parse_config_cell(record.get("config", "")) + base.config
    conflicts = _split_list(record.get("conflicts_with") or record.get("conflicts with") or record.get("conflicts", ""))
    provides = _split_list(record.get("provides", ""))
    hooks = _split_list(record.get("hooks", ""))
    required, optional = base.required, base.optional
    if "required" in record and record["required"].strip():
        flag = _parse_bool(record["required"])
        if flag is None:
            issues.append(("error", "E_FLAG", f"Invalid boolean value for required: {record['required']!r}", line))
        else:
            required, optional = flag, not flag
    if "optional" in record and record["optional"].strip():
        flag = _parse_bool(record["optional"])
        if flag is None:
            issues.append(("error", "E_FLAG", f"Invalid boolean value for optional: {record['optional']!r}", line))
        else:
            optional, required = flag, not flag
    deprecated = base.deprecated
    if "deprecated" in record and record["deprecated"].strip():
        flag = _parse_bool(record["deprecated"])
        if flag is None:
            issues.append(("error", "E_FLAG", f"Invalid boolean value for deprecated: {record['deprecated']!r}", line))
        else:
            deprecated = flag
    replaces = (record.get("replaces") or base.replaces).strip()
    known_headers = {
        "plugin", "name", "version", "constraint", "load_order", "load order",
        "priority", "required", "optional", "description", "purpose", "source",
        "source_url", "source url", "config", "conflicts_with", "conflicts with",
        "conflicts", "provides", "hooks", "deprecated", "replaces",
    }
    for header in record:
        if header not in known_headers:
            issues.append(("warning", "W_UNKNOWN_COLUMN", f"Unknown plugin table column: {header!r}", line))
    return Plugin(
        name=base.name,
        version=version,
        load_order=load_order,
        priority=priority,
        required=required,
        optional=optional,
        description=description,
        source=source,
        source_url=source_url,
        config=config,
        conflicts_with=base.conflicts_with + conflicts,
        provides=base.provides + provides,
        hooks=base.hooks + hooks,
        deprecated=deprecated,
        deprecation_note=base.deprecation_note,
        replaces=replaces,
        comment=base.comment,
        markers=base.markers,
        field_issues=tuple(issues),
        raw="|".join(record.values()),
        line=line,
    )


def parse_plugins(body: str, start_line: int = 1) -> list[Plugin]:
    """Parse a Plugins section body into ordered Plugin records."""

    lines = body.splitlines()
    plugins: list[Plugin] = []
    in_fence = False
    current: int | None = None
    current_indent = 0
    index = 0
    while index < len(lines):
        raw = lines[index]
        lineno = start_line + index
        stripped = raw.strip()
        if FENCE_RE.match(raw):
            in_fence = not in_fence
            index += 1
            continue
        if in_fence or not stripped:
            index += 1
            continue
        if stripped.startswith("|") and index + 1 < len(lines) and _is_separator(lines[index + 1]):
            headers = [h.lower().replace(" ", "_").replace("-", "_") for h in _split_cells(raw)]
            index += 2
            while index < len(lines) and lines[index].strip().startswith("|"):
                cells = _split_cells(lines[index])
                record = dict(zip(headers, cells))
                plugin = _plugin_from_record(record, start_line + index)
                plugins.append(plugin)
                current = len(plugins) - 1
                current_indent = 0
                index += 1
            continue
        if stripped.startswith("#"):
            index += 1
            continue
        bullet = BULLET_RE.match(raw)
        if bullet:
            indent = len(bullet.group("indent").expandtabs(2))
            body_text = bullet.group("body")
            if indent == 0:
                plugins.append(parse_plugin_entry(body_text, lineno))
                current = len(plugins) - 1
                current_indent = indent
            elif current is not None:
                plugins[current] = _apply_detail(plugins[current], body_text, lineno)
            index += 1
            continue
        if current is not None and raw[:1] in {" ", "\t"}:
            plugins[current] = _apply_detail(plugins[current], stripped, lineno)
        index += 1
    return plugins


def _locate_section(content: str) -> tuple[list[tuple[int, str]], bool]:
    collected: list[tuple[int, str]] = []
    inside = False
    in_fence = False
    for lineno, raw in enumerate(content.splitlines(), start=1):
        if FENCE_RE.match(raw):
            in_fence = not in_fence
            if inside:
                collected.append((lineno, raw))
            continue
        if not in_fence and ANY_H2.match(raw):
            if inside:
                break
            inside = bool(SECTION_HEADING.match(raw))
            continue
        if inside:
            collected.append((lineno, raw))
    return collected, inside


def extract_plugins(content: str) -> list[Plugin]:
    """Extract plugin declarations from the Plugins section of content."""

    section_lines, found = _locate_section(content)
    if not found or not section_lines:
        return []
    start = section_lines[0][0]
    body = "\n".join(line for _, line in section_lines)
    return parse_plugins(body, start_line=start)
```

```python
def parse_version(version: str) -> tuple[tuple[int, int, int], tuple[str, ...]]:
    """Parse a semver string into release numbers and prerelease identifiers."""

    match = VERSION_PARTS_RE.match(version.strip())
    if not match:
        return (0, 0, 0), ()
    release = (int(match.group(1)), int(match.group(2) or 0), int(match.group(3) or 0))
    prerelease = tuple(match.group(4).split(".")) if match.group(4) else ()
    return release, prerelease


def _compare_versions(left: str, right: str) -> int:
    left_release, left_pre = parse_version(left)
    right_release, right_pre = parse_version(right)
    if left_release != right_release:
        return -1 if left_release < right_release else 1
    if not left_pre and not right_pre:
        return 0
    if not left_pre:
        return 1
    if not right_pre:
        return -1
    for a, b in zip(left_pre, right_pre):
        if a == b:
            continue
        if a.isdigit() and b.isdigit():
            return -1 if int(a) < int(b) else 1
        if a.isdigit():
            return -1
        if b.isdigit():
            return 1
        return -1 if a < b else 1
    if len(left_pre) == len(right_pre):
        return 0
    return -1 if len(left_pre) < len(right_pre) else 1


def parse_constraint(constraint: str) -> tuple[tuple[tuple[str, str], ...], list[str]]:
    """Parse a comma-separated semver constraint into operator/version clauses."""

    raw = constraint.strip()
    if not raw or raw == "*":
        return (), []
    clauses: list[tuple[str, str]] = []
    errors: list[str] = []
    for piece in raw.split(","):
        candidate = piece.strip()
        if not candidate:
            errors.append("empty constraint clause")
            continue
        match = CLAUSE_RE.match(candidate)
        if not match:
            errors.append(f"invalid constraint clause {candidate!r}")
            continue
        operator = match.group(1) or "=="
        version = match.group(2)
        if not VERSION_RE.match(version):
            errors.append(f"invalid version {version!r} in clause {candidate!r}")
            continue
        clauses.append((operator, version))
    return tuple(clauses), errors


def validate_version_constraint(constraint: str) -> bool:
    """Return True when a plugin version constraint uses valid semver syntax."""

    return not parse_constraint(constraint)[1]


def _clause_interval(operator: str, version: str) -> tuple[str, str, str, bool, bool]:
    release, _ = parse_version(version)
    major, minor, patch = release
    if operator == "~=":
        parts = version.split("+", 1)[0].split("-", 1)[0].split(".")
        upper = (major + 1, 0, 0) if len(parts) <= 2 else (major, minor + 1, 0)
        return (version, f"{upper[0]}.{upper[1]}.{upper[2]}", "range", True, False)
    if operator == "~":
        parts = version.split("+", 1)[0].split("-", 1)[0].split(".")
        upper = (major + 1, 0, 0) if len(parts) == 1 else (major, minor + 1, 0)
        return (version, f"{upper[0]}.{upper[1]}.{upper[2]}", "range", True, False)
    if operator == "^":
        if major > 0:
            upper = (major + 1, 0, 0)
        elif minor > 0:
            upper = (0, minor + 1, 0)
        else:
            upper = (0, 0, patch + 1)
        return (version, f"{upper[0]}.{upper[1]}.{upper[2]}", "range", True, False)
    return (version, version, operator, operator in {">=", "<=", "=="}, operator in {"<=", ">=", "=="})


def version_satisfies(version: str, constraint: str) -> bool:
    """Return True when a concrete version satisfies a constraint string."""

    clauses, errors = parse_constraint(constraint)
    if errors:
        return False
    if not VERSION_RE.match(version.strip()):
        return False
    for operator, target in clauses:
        if operator == "==":
            if _compare_versions(version, target) != 0:
                return False
        elif operator == "!=":
            if _compare_versions(version, target) == 0:
                return False
        elif operator == ">=":
            if _compare_versions(version, target) < 0:
                return False
        elif operator == ">":
            if _compare_versions(version, target) <= 0:
                return False
        elif operator == "<=":
            if _compare_versions(version, target) > 0:
                return False
        elif operator == "<":
            if _compare_versions(version, target) >= 0:
                return False
        else:
            lower, upper, _, _, _ = _clause_interval(operator, target)
            if _compare_versions(version, lower) < 0 or _compare_versions(version, upper) >= 0:
                return False
    return True


def constraint_consistent(constraint: str) -> bool:
    """Return True when a constraint defines a non-empty version range."""

    clauses, errors = parse_constraint(constraint)
    if errors:
        return False
    lower: tuple[int, int, int] | None = None
    upper: tuple[int, int, int] | None = None
    lower_inc = upper_inc = True
    exacts: list[tuple[int, int, int]] = []
    excluded: list[tuple[int, int, int]] = []
    for operator, version in clauses:
        release, _ = parse_version(version)
        if operator == "==":
            exacts.append(release)
        elif operator == "!=":
            excluded.append(release)
        elif operator in {">=", ">"}:
            inclusive = operator == ">="
            if lower is None or release > lower or (release == lower and not inclusive):
                lower, lower_inc = release, inclusive
        elif operator in {"<=", "<"}:
            inclusive = operator == "<="
            if upper is None or release < upper or (release == upper and not inclusive):
                upper, upper_inc = release, inclusive
        else:
            lo_text, hi_text, _, _, _ = _clause_interval(operator, version)
            lo, _ = parse_version(lo_text)
            hi, _ = parse_version(hi_text)
            if lower is None or lo > lower:
                lower, lower_inc = lo, True
            if upper is None or hi < upper:
                upper, upper_inc = hi, False
    if exacts:
        for exact in exacts:
            if exact in excluded:
                return False
            if lower is not None and (exact < lower or (exact == lower and not lower_inc)):
                return False
            if upper is not None and (exact > upper or (exact == upper and not upper_inc)):
                return False
        return True
    if lower is not None and upper is not None:
        if lower > upper or (lower == upper and not (lower_inc and upper_inc)):
            return False
    return True


def _coerce(items: Iterable[str | Plugin]) -> list[Plugin]:
    result: list[Plugin] = []
    for item in items:
        if isinstance(item, Plugin):
            result.append(item)
        elif isinstance(item, str):
            result.append(parse_plugin_entry(item))
    return result


def check_duplicates(plugins: Iterable[str | Plugin]) -> list[str]:
    """Return plugin names declared more than once."""

    seen: set[str] = set()
    duplicates: list[str] = []
    for plugin in _coerce(plugins):
        key = plugin.name.strip().lower()
        if key in seen and plugin.name not in duplicates:
            duplicates.append(plugin.name)
        seen.add(key)
    return duplicates


def check_conflicts(plugins: Iterable[str | Plugin]) -> list[tuple[str, str]]:
    """Return declared conflict pairs present in the plugin set."""

    entries = _coerce(plugins)
    names = {p.name.strip().lower(): p for p in entries}
    pairs: list[tuple[str, str]] = []
    seen: set[tuple[str, str]] = set()
    for plugin in entries:
        source = plugin.name.strip().lower()
        for target in plugin.conflicts_with:
            key = target.strip().lower()
            if key not in names:
                continue
            pair = tuple(sorted((source, key)))
            if source == key or pair in seen:
                continue
            seen.add(pair)
            pairs.append((source, key))
    return pairs


def validate_plugins(plugins: Iterable[str | Plugin]) -> list[Diagnostic]:
    """Validate plugin entries and return deterministic diagnostics."""

    entries = _coerce(plugins)
    diagnostics: list[Diagnostic] = []
    seen: dict[str, Plugin] = {}
    for plugin in entries:
        for severity, code, message in plugin.field_issues:
            diagnostics.append(Diagnostic(severity, code, message, plugin.line))
        name = plugin.name.strip()
        if not name:
            diagnostics.append(Diagnostic("error", "E_NAME", "Plugin entry has no name", plugin.line))
        elif not validate_plugin_name(name):
            diagnostics.append(
                Diagnostic("error", "E_NAME", f"Invalid plugin name: {name!r}", plugin.line)
            )
        if not validate_category(name):
            diagnostics.append(
                Diagnostic(
                    "error",
                    "E_CATEGORY",
                    f"Unknown plugin category prefix in {name!r}",
                    plugin.line,
                )
            )
        if not validate_version_constraint(plugin.version):
            diagnostics.append(
                Diagnostic(
                    "error",
                    "E_VERSION",
                    f"Invalid version constraint {plugin.version!r} for {name!r}",
                    plugin.line,
                )
            )
        elif not constraint_consistent(plugin.version):
            diagnostics.append(
                Diagnostic(
                    "error",
                    "E_CONTRADICTORY_RANGE",
                    f"Contradictory version constraint {plugin.version!r} for {name!r}",
                    plugin.line,
                )
            )
        if plugin.load_order not in LOAD_ORDERS:
            diagnostics.append(
                Diagnostic(
                    "error",
                    "E_LOAD_ORDER",
                    f"Invalid load order {plugin.load_order!r} for {name!r}",
                    plugin.line,
                )
            )
        if isinstance(plugin.priority, bool) or not isinstance(plugin.priority, int) or not 0 <= plugin.priority <= 1000:
            diagnostics.append(
                Diagnostic(
                    "error",
                    "E_PRIORITY",
                    f"Priority must be an integer from 0 to 1000, got {plugin.priority!r}",
                    plugin.line,
                )
            )
        if len(plugin.description) > 256:
            diagnostics.append(
                Diagnostic(
                    "error",
                    "E_DESCRIPTION_LENGTH",
                    "Plugin description exceeds 256 characters",
                    plugin.line,
                )
            )
        if plugin.source not in SOURCES:
            diagnostics.append(
                Diagnostic(
                    "error",
                    "E_SOURCE",
                    f"Invalid plugin source {plugin.source!r} for {name!r}",
                    plugin.line,
                )
            )
        if plugin.source in {"git", "url"}:
            if not plugin.source_url:
                diagnostics.append(
                    Diagnostic(
                        "error",
                        "E_SOURCE_URL",
                        f"Plugin {name!r} with source {plugin.source!r} requires source_url",
                        plugin.line,
                    )
                )
            elif not re.match(r"^[A-Za-z][A-Za-z0-9+.-]*://\S+$", plugin.source_url):
                diagnostics.append(
                    Diagnostic(
                        "error",
                        "E_SOURCE_URL",
                        f"Invalid source_url {plugin.source_url!r} for {name!r}",
                        plugin.line,
                    )
                )
        elif plugin.source_url and not re.match(r"^[A-Za-z][A-Za-z0-9+.-]*://\S+$", plugin.source_url):
            diagnostics.append(
                Diagnostic(
                    "error",
                    "E_SOURCE_URL",
                    f"Invalid source_url {plugin.source_url!r} for {name!r}",
                    plugin.line,
                )
            )
        for key in [k for k, _ in plugin.config]:
            if not key.strip():
                diagnostics.append(
                    Diagnostic("error", "E_CONFIG_KEY", "Configuration key must not be empty", plugin.line)
                )
        config_keys = [k.lower() for k, _ in plugin.config]
        for key in sorted({k for k in config_keys if config_keys.count(k) > 1}):
            diagnostics.append(
                Diagnostic(
                    "warning",
                    "W_DUPLICATE_CONFIG",
                    f"Duplicate configuration key {key!r} for {name!r}",
                    plugin.line,
                )
            )
        for hook in plugin.hooks:
            if hook not in HOOKS:
                diagnostics.append(
                    Diagnostic(
                        "error",
                        "E_HOOK",
                        f"Unknown lifecycle hook {hook!r} for {name!r}",
                        plugin.line,
                    )
                )
        for target in plugin.conflicts_with:
            if not validate_plugin_name(target):
                diagnostics.append(
                    Diagnostic(
                        "error",
                        "E_CONFLICT_NAME",
                        f"Invalid conflict target {target!r} for {name!r}",
                        plugin.line,
                    )
                )
            elif target.strip().lower() == name.lower():
                diagnostics.append(
                    Diagnostic(
                        "error",
                        "E_CONFLICT",
                        f"Plugin {name!r} cannot conflict with itself",
                        plugin.line,
                    )
                )
        if plugin.required and plugin.optional:
            diagnostics.append(
                Diagnostic(
                    "error",
                    "E_FLAG_CONFLICT",
                    f"Plugin {name!r} cannot be both required and optional",
                    plugin.line,
                )
            )
        if plugin.deprecated:
            diagnostics.append(
                Diagnostic(
                    "warning",
                    "W_DEPRECATED",
                    f"Plugin {name!r} is deprecated"
                    + (f": {plugin.deprecation_note}" if plugin.deprecation_note else ""),
                    plugin.line,
                )
            )
        if plugin.version == "*":
            diagnostics.append(
                Diagnostic(
                    "warning",
                    "W_UNVERSIONED",
                    f"Plugin {name!r} has no version constraint",
                    plugin.line,
                )
            )
        if classify_category(name) == "custom" and validate_plugin_name(name):
            diagnostics.append(
                Diagnostic(
                    "warning",
                    "W_CUSTOM_PLUGIN",
                    f"Plugin {name!r} is custom; prefer an official @mam/ plugin",
                    plugin.line,
                )
            )
        key = name.lower()
        if key in seen:
            diagnostics.append(
                Diagnostic(
                    "error",
                    "E_DUPLICATE",
                    f"Duplicate plugin {name!r} (first declared at line {seen[key].line})",
                    plugin.line,
                )
            )
        else:
            seen[key] = plugin
    for left, right in check_conflicts(entries):
        plugin = seen.get(left) or seen.get(right)
        line = plugin.line if plugin else 0
        diagnostics.append(
            Diagnostic("error", "E_CONFLICT", f"Plugin {left!r} conflicts with {right!r}", line)
        )
    for plugin in entries:
        if plugin.replaces and plugin.replaces.strip().lower() in seen:
            diagnostics.append(
                Diagnostic(
                    "warning",
                    "W_REPLACED_PRESENT",
                    f"Plugin {plugin.replaces!r} is still declared while replaced by {plugin.name!r}",
                    plugin.line,
                )
            )
    return diagnostics


def resolve_plugins(
    plugins: Iterable[str | Plugin],
    available: Iterable[str] | Mapping[str, str] | None,
) -> PluginResolution:
    """Resolve required and optional plugins against available names or versions."""

    entries = _coerce(plugins)
    if available is None:
        pool: dict[str, str] = {}
    elif isinstance(available, Mapping):
        pool = {str(k).strip().lower(): str(v).strip() for k, v in available.items()}
    else:
        pool = {str(item).strip().lower(): "" for item in available}
    satisfied: list[str] = []
    missing: list[str] = []
    unsatisfied: list[str] = []
    optional_missing: list[str] = []
    optional_unsatisfied: list[str] = []
    for plugin in entries:
        key = plugin.name.strip().lower()
        if key not in pool:
            (missing if plugin.is_required else optional_missing).append(plugin.name)
            continue
        version = pool[key]
        if version and plugin.version not in {"", "*"}:
            if not version_satisfies(version, plugin.version):
                (unsatisfied if plugin.is_required else optional_unsatisfied).append(plugin.name)
                continue
        satisfied.append(plugin.name)
    return PluginResolution(
        tuple(satisfied),
        tuple(missing),
        tuple(unsatisfied),
        tuple(optional_missing),
        tuple(optional_unsatisfied),
    )


def check_required_plugins(
    plugins: Iterable[str | Plugin],
    available: Iterable[str] | Mapping[str, str],
) -> list[str]:
    """Return required plugin names absent from or unsatisfied by available."""

    result = resolve_plugins(plugins, available)
    return list(result.missing) + list(result.unsatisfied)


def validate_config(config: Mapping[str, object] | Sequence[tuple[str, object]]) -> bool:
    """Return True when plugin configuration has unique non-empty string keys."""

    if isinstance(config, Mapping):
        items = list(config.items())
    else:
        items = list(config)
    keys: set[str] = set()
    for item in items:
        if not isinstance(item, (tuple, list)) or len(item) != 2:
            return False
        key, _ = item
        if not isinstance(key, str) or not key.strip():
            return False
        lowered = key.strip().lower()
        if lowered in keys:
            return False
        keys.add(lowered)
    return True


def check_compatibility(plugins: Iterable[str | Plugin]) -> bool:
    """Return True when no error-severity plugin validation diagnostic exists."""

    return not any(d.severity == "error" for d in validate_plugins(plugins))


def normalize_plugins(plugins: Iterable[str | Plugin]) -> list[Plugin]:
    """Canonicalize, deduplicate, and trim plugin declarations in order."""

    result: list[Plugin] = []
    seen: set[str] = set()
    for plugin in _coerce(plugins):
        name = plugin.name.strip().lower()
        version = re.sub(r"\s+", " ", plugin.version.strip()) or "*"
        canonical = replace(
            plugin,
            name=name,
            version=version,
            load_order=plugin.load_order.strip(),
            description=plugin.description.strip(),
            source=plugin.source.strip().lower(),
            source_url=plugin.source_url.strip(),
            config=tuple((k.strip(), v.strip()) for k, v in plugin.config if k.strip()),
            conflicts_with=tuple(dict.fromkeys(x.strip() for x in plugin.conflicts_with if x.strip())),
            provides=tuple(dict.fromkeys(x.strip() for x in plugin.provides if x.strip())),
            hooks=tuple(dict.fromkeys(x.strip() for x in plugin.hooks if x.strip())),
            deprecation_note=plugin.deprecation_note.strip(),
            replaces=plugin.replaces.strip(),
            comment=plugin.comment.strip(),
        )
        key = canonical.name
        if key not in seen:
            seen.add(key)
            result.append(canonical)
    return result


def _render_plugin(plugin: Plugin) -> list[str]:
    flags: list[str] = []
    if plugin.optional:
        flags.append("optional")
    if plugin.deprecated:
        flags.append("deprecated")
    flag_text = f" ({', '.join(flags)})" if flags else ""
    version_text = f" `{plugin.version}`" if plugin.version and plugin.version != "*" else ""
    line = f"- `{plugin.name}`{version_text}{flag_text}"
    if plugin.description:
        line += f" - {plugin.description}"
    if plugin.comment:
        line += f" [{plugin.comment}]"
    lines = [line]
    if plugin.load_order != "after":
        lines.append(f"  - load_order: {plugin.load_order}")
    if plugin.priority != 500:
        lines.append(f"  - priority: {plugin.priority}")
    if plugin.source != "registry":
        lines.append(f"  - source: {plugin.source}")
    if plugin.source_url:
        lines.append(f"  - source_url: {plugin.source_url}")
    if plugin.provides:
        lines.append(f"  - provides: {', '.join(plugin.provides)}")
    if plugin.hooks:
        lines.append(f"  - hooks: {', '.join(plugin.hooks)}")
    if plugin.conflicts_with:
        lines.append(f"  - conflicts_with: {', '.join(plugin.conflicts_with)}")
    if plugin.replaces:
        lines.append(f"  - replaces: {plugin.replaces}")
    if plugin.deprecation_note:
        lines.append(f"  - deprecation: {plugin.deprecation_note}")
    for key, value in plugin.config:
        lines.append(f"  - {key}: {value}")
    return lines


def document_plugins(plugins: Iterable[str | Plugin]) -> str:
    """Render plugins into deterministic grouped Markdown documentation."""

    items = _coerce(plugins)
    lines = ["# Required Plugins", ""]
    if not items:
        lines.extend(["_No plugins declared._", ""])
        return "\n".join(lines)
    required = [p for p in items if p.is_required]
    optional = [p for p in items if not p.is_required]
    if required:
        lines.extend(["## Required", ""])
        for plugin in required:
            lines.extend(_render_plugin(plugin))
        lines.append("")
    if optional:
        lines.extend(["## Optional", ""])
        for plugin in optional:
            lines.extend(_render_plugin(plugin))
        lines.append("")
    return "\n".join(lines)


class PluginManager:
    """In-memory registry for resolved plugin instances."""

    def __init__(self) -> None:
        self._plugins: dict[str, object] = {}

    def register(self, name: str, plugin: object) -> None:
        """Register a plugin instance under a validated plugin name."""

        if not validate_plugin_name(name):
            raise ValueError(f"Invalid plugin name: {name!r}")
        self._plugins[name] = plugin

    def get(self, name: str) -> object | None:
        """Return a registered plugin or None when absent."""

        return self._plugins.get(name)

    def has(self, name: str) -> bool:
        """Return True when a plugin name is registered."""

        return name in self._plugins

    def unregister(self, name: str) -> object | None:
        """Remove and return a plugin, or None when absent."""

        return self._plugins.pop(name, None)

    def list_available(self) -> list[str]:
        """Return registered plugin names in insertion order."""

        return list(self._plugins.keys())


def analyze_plugins(
    content: str,
    available: Iterable[str] | Mapping[str, str] | None = None,
) -> PluginReport:
    """Extract, validate, and optionally resolve the Plugins section."""

    section_lines, found = _locate_section(content)
    if not found:
        return PluginReport(
            plugins=(),
            diagnostics=(
                Diagnostic(
                    "warning",
                    "MISSING_SECTION",
                    "No ## Plugins section found; the section is optional",
                ),
            ),
            section_found=False,
        )
    entries = extract_plugins(content)
    diagnostics: list[Diagnostic] = []
    if not entries:
        line = section_lines[0][0] if section_lines else 0
        diagnostics.append(
            Diagnostic("error", "E_EMPTY_SECTION", "Plugins section contains no plugin entries", line)
        )
    diagnostics.extend(validate_plugins(entries))
    missing: tuple[str, ...] = ()
    unsatisfied: tuple[str, ...] = ()
    optional_missing: tuple[str, ...] = ()
    if available is not None:
        resolution = resolve_plugins(entries, available)
        missing = resolution.missing
        unsatisfied = resolution.unsatisfied
        optional_missing = resolution.optional_missing
    return PluginReport(
        plugins=tuple(entries),
        diagnostics=tuple(diagnostics),
        missing=missing,
        unsatisfied=unsatisfied,
        optional_missing=optional_missing,
        section_found=True,
    )
```

## Tests

### Input

```yaml
content: |
  ## Plugins

  - @mam/plugin-yaml >= 1.0.0 - YAML parsing support
  - @mam/plugin-mermaid ~= 2.0 - Diagram rendering
  - @mam/plugin-redis (optional) - Caching layer
available:
  @mam/plugin-yaml: "1.4.0"
  @mam/plugin-mermaid: "2.1.0"
```

### Expected

```yaml
valid: true
missing: []
unsatisfied: []
optional_missing: [@mam/plugin-redis]
```

```python
def test_plugin_names_and_version_constraints():
    assert validate_plugin_name("@mam/plugin-yaml")
    assert validate_plugin_name("@community/plugin-redis")
    assert validate_plugin_name("my-plugin")
    assert not validate_plugin_name("@vendor/plugin-x")
    assert not validate_plugin_name("@mam/plugin_data")
    assert not validate_plugin_name("@mam/Plugin")
    assert validate_category("@mam/plugin-yaml")
    assert validate_category("@community/plugin-redis")
    assert validate_category("my-plugin")
    assert not validate_category("@vendor/plugin-x")
    for constraint in (">= 1.0.0", "~= 2.0", "^1.2.0", "== 1.5.0", "1.5.0",
                       ">= 1.0.0, < 2.0.0", "*"):
        assert validate_version_constraint(constraint), constraint
    assert not validate_version_constraint(">= 1.*")
    assert not validate_version_constraint(">= 1.0.0,")
    assert not validate_version_constraint(">> 1.0")
    assert not validate_version_constraint("01.2.0")
    assert version_satisfies("2.5.0", "~= 2.0")
    assert not version_satisfies("3.0.0", "~= 2.0")
    assert version_satisfies("1.9.9", "^1.2.3")
    assert not version_satisfies("2.0.0", "^1.2.3")
    assert version_satisfies("1.5.0", ">= 1.0.0, < 2.0.0")
    assert version_satisfies("1.5.0", "1.5.0")
    assert not version_satisfies("1.6.0", "1.5.0")
    assert not constraint_consistent(">= 2.0, < 1.0")
    assert constraint_consistent(">= 1.0, < 2.0")


def test_parse_extract_nested_metadata_and_table():
    sample = """## Plugins

- @mam/plugin-yaml >= 1.0.0 - YAML parsing support  # configuration
  - host: localhost
  - port: 6379
- @mam/plugin-redis (optional) - Caching layer
- @mam/plugin-old (deprecated, use @mam/plugin-new)
- @mam/plugin-logger@^2.0.0
  - load_order: before
  - priority: 100
  - hooks: on_load, on_error, on_unload
  - provides: logging, audit
  - conflicts_with: @mam/plugin-metrics
- custom-tool >= 1.0.0

| Plugin | Version | Load Order | Priority | Required | Description |
|--------|---------|------------|----------|----------|-------------|
| @mam/plugin-json | ^1.0.0 | after | 500 | yes | JSON processing |
| @mam/plugin-s3 | ~2.0 | parallel | 200 | no | Cloud storage |
"""
    plugins = extract_plugins(sample)
    assert [p.name for p in plugins] == [
        "@mam/plugin-yaml", "@mam/plugin-redis", "@mam/plugin-old",
        "@mam/plugin-logger", "custom-tool", "@mam/plugin-json", "@mam/plugin-s3",
    ]
    yaml_plugin = plugins[0]
    assert yaml_plugin.version == ">= 1.0.0"
    assert yaml_plugin.description == "YAML parsing support"
    assert yaml_plugin.comment == "configuration"
    assert yaml_plugin.config == (("host", "localhost"), ("port", "6379"))
    assert plugins[1].optional and not plugins[1].required
    assert plugins[2].deprecated and plugins[2].deprecation_note == "use @mam/plugin-new"
    logger = plugins[3]
    assert logger.version == "^2.0.0"
    assert logger.load_order == "before" and logger.priority == 100
    assert logger.hooks == ("on_load", "on_error", "on_unload")
    assert logger.provides == ("logging", "audit")
    assert logger.conflicts_with == ("@mam/plugin-metrics",)
    assert plugins[4].category == "custom"
    table_plugin = plugins[5]
    assert table_plugin.load_order == "after" and table_plugin.required
    assert plugins[6].optional and plugins[6].load_order == "parallel"
    assert plugins[6].priority == 200 and plugins[6].description == "Cloud storage"
    report = analyze_plugins(sample)
    assert report.valid, [d.format() for d in report.errors]
    codes = {d.code for d in report.diagnostics}
    assert {"W_DEPRECATED", "W_UNVERSIONED", "W_CUSTOM_PLUGIN"} <= codes


def test_validation_duplicates_conflicts_and_errors():
    sample = """## Plugins

- @mam/plugin-a >= 1.0
- @mam/plugin-a < 2.0
- @MAM/plugin-bad
- @vendor/plugin-x
- plugin_bad
- @mam/plugin-c >= 1.*
- @mam/plugin-d >= 2.0, < 1.0
- @mam/plugin-e (bogus)
- @mam/plugin-f
  - priority: 5000
  - load_order: sideways
  - source: ftp
  - hooks: on_magic
  - conflicts_with: @mam/plugin-f
- @mam/plugin-metrics
  - conflicts_with: @mam/plugin-prometheus
- @mam/plugin-prometheus
"""
    report = analyze_plugins(sample)
    codes = {d.code for d in report.errors}
    assert not report.valid
    assert {"E_DUPLICATE", "E_NAME", "E_CATEGORY", "E_VERSION",
            "E_CONTRADICTORY_RANGE", "E_PRIORITY", "E_LOAD_ORDER",
            "E_SOURCE", "E_HOOK", "E_CONFLICT"} <= codes
    assert "W_UNKNOWN_MARKER" in {d.code for d in report.warnings}
    assert check_duplicates(["@mam/plugin-a >= 1.0", "@mam/plugin-a < 2.0"]) == ["@mam/plugin-a"]
    conflicts = check_conflicts(["@mam/a", "@mam/b", "@mam/c"])
    assert conflicts == []
    pair = check_conflicts([
        parse_plugin_entry("@mam/plugin-metrics"),
        parse_plugin_entry("@mam/plugin-prometheus"),
    ])
    assert pair == []
    bad = parse_plugin_entry("@mam/plugin-metrics")
    bad = replace(bad, conflicts_with=("@mam/plugin-prometheus",))
    assert check_conflicts([bad, parse_plugin_entry("@mam/plugin-prometheus")]) == [
        ("@mam/plugin-metrics", "@mam/plugin-prometheus")
    ]
    assert not check_compatibility(sample)
    empty = analyze_plugins("## Plugins\n\n")
    assert not empty.valid and empty.errors[0].code == "E_EMPTY_SECTION"
    missing = analyze_plugins("## Purpose\n\nNo plugins.\n")
    assert missing.valid and not missing.section_found
    assert missing.diagnostics[0].code == "MISSING_SECTION"


def test_resolution_normalize_document_and_manager():
    sample = """## Plugins

- @mam/plugin-yaml >= 1.0.0 - YAML parsing
- @mam/plugin-mermaid ~= 2.0 - Diagram rendering
- @mam/plugin-redis >= 4.0 (optional) - Cache
  - host: localhost
  - port: 6379
"""
    entries = extract_plugins(sample)
    result = resolve_plugins(entries, {"@mam/plugin-yaml": "1.4.0", "@mam/plugin-mermaid": "2.1.0"})
    assert result.complete and result.satisfied == ("@mam/plugin-yaml", "@mam/plugin-mermaid")
    assert result.optional_missing == ("@mam/plugin-redis",)
    bad = resolve_plugins(entries, {"@mam/plugin-yaml": "0.9.0", "@mam/plugin-mermaid": "3.0.0"})
    assert bad.unsatisfied == ("@mam/plugin-yaml", "@mam/plugin-mermaid")
    assert check_required_plugins(entries, {"@mam/plugin-yaml": "1.4.0", "@mam/plugin-mermaid": "2.1.0"}) == []
    assert check_required_plugins(entries, []) == ["@mam/plugin-yaml", "@mam/plugin-mermaid"]
    normalized = normalize_plugins(entries + [parse_plugin_entry("@mam/plugin-yaml >= 1.0.0")])
    assert len(normalized) == 3
    docs = document_plugins(normalized)
    assert "Required Plugins" in docs and "## Optional" in docs
    assert "`@mam/plugin-yaml`" in docs and "host: localhost" in docs
    assert validate_config([("host", "localhost"), ("port", "6379")])
    assert not validate_config([("host", "a"), ("HOST", "b")])
    manager = PluginManager()
    manager.register("@mam/plugin-yaml", object())
    assert manager.has("@mam/plugin-yaml")
    assert manager.list_available() == ["@mam/plugin-yaml"]
    assert manager.get("@mam/plugin-yaml") is not None
    assert manager.unregister("@mam/plugin-yaml") is not None
    assert manager.list_available() == []
    try:
        manager.register("@vendor/bad", object())
        raise AssertionError("expected ValueError")
    except ValueError:
        pass
    report = analyze_plugins(sample, {"@mam/plugin-yaml": "1.4.0", "@mam/plugin-mermaid": "2.1.0"})
    assert report.valid and report.missing == () and report.unsatisfied == ()
    assert report.optional_missing == ("@mam/plugin-redis",)


if __name__ == "__main__":
    tests = sorted(
        (name, obj)
        for name, obj in globals().items()
        if name.startswith("test_") and callable(obj)
    )
    for name, fn in tests:
        fn()
        print("PASS", name)
    print(f"{len(tests)} plugin tests passed")
```

## Examples

### Core plugins with descriptions

```markdown
## Plugins

- @mam/plugin-yaml - YAML parsing support
- @mam/plugin-json - JSON processing
- @mam/plugin-mermaid - Diagram rendering
```

### Version constraints

```markdown
## Plugins

- @mam/plugin-yaml >= 1.0.0
- @mam/plugin-mermaid ~= 2.0
- @mam/plugin-python == 1.5.0
- @mam/plugin-logger@^2.0.0
```

### Optional and deprecated plugins

```markdown
## Plugins

- @mam/plugin-yaml
- @mam/plugin-redis (optional) - Caching layer
- @mam/plugin-s3 (optional) - Cloud storage
- @mam/plugin-old (deprecated, use @mam/plugin-new)
- @mam/plugin-new
```

### Nested configuration and metadata

```markdown
## Plugins

- @mam/plugin-redis
  - host: localhost
  - port: 6379
- @mam/plugin-logger
  - load_order: before
  - priority: 100
  - hooks: on_load, on_error, on_unload
  - provides: logging, audit
```

### Structured table form

```markdown
## Plugins

| Plugin | Version | Load Order | Priority | Required | Description |
|--------|---------|------------|----------|----------|-------------|
| @mam/plugin-yaml | >= 1.0.0 | before | 100 | yes | YAML parsing support |
| @mam/plugin-metrics | ^1.5.0 | after | 500 | no | Metrics collection |
| @mam/plugin-prometheus | ^1.0.0 | after | 500 | no | Prometheus exporter |
```

### Conflicts and custom sources

```markdown
## Plugins

- @mam/plugin-metrics
  - conflicts_with: @mam/plugin-prometheus
- my-custom-plugin >= 1.0.0
  - source: git
  - source_url: https://example.invalid/plugins/custom.git
```

The validator emits `E_CONFLICT` when both conflicting plugins are declared
and `E_SOURCE_URL` when a git or url source omits a valid URL.

### Programmatic use

```python
sample = "## Plugins\n\n- @mam/plugin-yaml >= 1.0.0\n- @mam/plugin-redis (optional)\n"
report = analyze_plugins(sample, {"@mam/plugin-yaml": "1.4.0"})
print([(p.name, p.version, p.optional) for p in report.plugins])
print(report.valid, report.optional_missing)
```

## Conformance

| Level | Required Behavior | Reference Evidence | Status |
|-------|-------------------|--------------------|--------|
| Basic | Parse bullets, versions, markers, descriptions, nested details, tables | test_parse_extract_nested_metadata_and_table | Required |
| Standard | Reject invalid names, versions, ranges, duplicates, conflicts, bad fields | test_validation_duplicates_conflicts_and_errors | Required |
| Strict | Emit warnings for deprecated, unversioned, and custom plugins | validate_plugins | Required |
| Extended | Resolve versions, normalize, document, and manage plugin instances | test_resolution_normalize_document_and_manager | Required |

## Failure Modes

| Failure | Cause | Detection | Recovery |
|---------|-------|-----------|----------|
| Invalid plugin name | Uppercase, underscore, bad prefix, or unknown scope | `E_NAME` or `E_CATEGORY` diagnostic | Use `@mam/name`, `@community/name`, or a lowercase custom name |
| Invalid constraint | Wildcard segment, empty clause, or malformed operator | `E_VERSION` diagnostic | Use `>= 1.0.0`, `~= 2.0`, `^1.2.0`, or a bounded range |
| Contradictory range | Lower bound exceeds upper bound | `E_CONTRADICTORY_RANGE` diagnostic | Correct bounds so the intersection is non-empty |
| Duplicate plugin | Same plugin declared twice with different constraints | `E_DUPLICATE` diagnostic | Merge into one entry with a combined constraint |
| Plugin conflict | Conflicting plugins both declared or self-conflict | `E_CONFLICT` diagnostic | Remove one plugin or resolve the conflict |
| Invalid hook | Hook is not in the lifecycle enum | `E_HOOK` diagnostic | Use a documented lifecycle hook name |
| Invalid source | Source outside registry, local, git, url or missing URL | `E_SOURCE` or `E_SOURCE_URL` diagnostic | Use a valid source and URL for git or url sources |
| Invalid priority | Non-integer or outside 0-1000 | `E_PRIORITY` diagnostic | Set an integer priority from 0 to 1000 |
| Missing required plugin | Required plugin absent from available manifest | `missing` result from resolver | Install the plugin or mark it `(optional)` |
| Unsatisfied version | Available version violates declared constraint | `unsatisfied` result from resolver | Install a compatible version or widen the constraint |
| Duplicate configuration key | Same key appears twice under one plugin | `W_DUPLICATE_CONFIG` warning | Keep a single configuration value per key |
| Empty section | Heading present with no plugin entries | `E_EMPTY_SECTION` diagnostic | Add entries or remove the empty section |

## Quick Reference

| Item | Syntax or Value | Notes |
|------|-----------------|-------|
| Official plugin | `@mam/plugin-yaml` | Official MAM registry category |
| Community plugin | `@community/plugin-redis` | Community registry category |
| Custom plugin | `my-plugin` | Bare lowercase name; emits advisory warning |
| Inline version | `@mam/plugin-logger@^2.0.0` | Version suffix after second at sign |
| Spaced constraint | `>= 1.0.0, < 2.0.0` | Comma-separated intersection |
| Constraint operators | `^`, `~`, `~=`, `>=`, `<=`, `==`, `!=`, `>`, `<` | Semver comparison |
| Optional marker | `(optional)` | Excluded from required resolution |
| Deprecated marker | `(deprecated, use @mam/plugin-new)` | Emits `W_DEPRECATED` warning |
| Nested config | `- host: localhost` | Two-space indent under plugin bullet |
| Metadata keys | `load_order`, `priority`, `hooks`, `provides`, `conflicts_with` | Schema field overrides |
| Table columns | Plugin, Version, Load Order, Priority, Required, Description | Additional schema columns accepted |
| Key diagnostic codes | E_NAME, E_VERSION, E_DUPLICATE, E_CONFLICT, E_HOOK | Stable codes with line numbers |

## Related Modules

- [Dependencies](./dependencies.mam): Package dependencies and version constraints.
- [Capabilities](./capabilities.mam): Runtime prerequisites distinct from plugins.
- [Permissions](./permissions.mam): Security grants required by plugin features.
- [Python](./python.mam): Python implementation blocks that consume plugins.
- [Tests](./tests.mam): Validation test conventions for plugin declarations.
- [References](./references.mam): Plugin documentation and registry links.

## References

- [MAM Specification](../SPEC.md): Canonical source format and section ordering.
- [Plugins Section Reference](./plugins.md): Detailed syntax, examples, and FAQ.
- [Plugins JSON Schema](../schema/sections/plugins.schema.json): Structured section schema.
- [Section Grammar](../grammar/section-grammar.bnf): Shared section content grammar.
- [Semantic Versioning](https://semver.org/): Version constraint conventions.
- [Plug-in Architecture](https://en.wikipedia.org/wiki/Plug-in_(computing)): Extensibility model background.
