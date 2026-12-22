---
# MAM Metadata
id: section-metadata
name: Metadata Section
version: 2.0.0
type: module

author: MAM Team

description: >
  Specifies the Metadata section of the MAM source format. Metadata lives in
  the YAML front matter and provides identity, versioning, authorship, and
  configuration for the module.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - spec
  - section
  - metadata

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

# Metadata Section

## Purpose

Extract, validate, normalize, and document the YAML front matter that identifies every MAM module. Enforces the v2.0.0 metadata schema with deterministic, line-aware diagnostics.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| content | string | Yes | Complete MAM module text beginning with a YAML front matter block |
| metadata | object | No | Pre-parsed mapping to validate directly without parsing text |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| metadata | object | Parsed mapping extracted from the front matter block |
| body | string | Module body following the closing front matter delimiter |
| valid | bool | True when parse and validation diagnostics contain no errors |
| errors | list | Error diagnostics with stable codes, messages, and line numbers |
| warnings | list | Warning diagnostics for style or compatibility issues |
| document | string | Deterministic Markdown documentation fragment for the metadata |

## Capabilities

### validate

Checks required fields, identifier and version patterns, runtime forms, tags, dependencies, permissions, compatibility, interface declarations, and unknown keys against the v2.0.0 schema.

### extract

Locates the opening and closing `---` delimiters at the start of the module, separates front matter from the Markdown body, and returns the parsed mapping with a field line map.

### document

Renders normalized metadata as a stable Markdown summary containing identity, runtime, description, tags, capabilities, dependencies, and permissions without timestamps.

## Rules

- Every module MUST begin with YAML front matter delimited by `---` lines before any body content.
- Front matter MUST be a YAML mapping containing `id`, `version`, `name`, `author`, and `runtime`.
- `id` MUST match `^[a-z][a-z0-9-]{0,63}$`, start with a letter, stay within 64 characters, and avoid consecutive or trailing hyphens.
- `version` MUST follow Semantic Versioning 2.0.0, including optional pre-release and build metadata.
- `runtime` MUST be one of the six schema values or an object with `language` and optional `version`.
- Unknown top-level fields MUST be rejected because the schema sets `additionalProperties` to false.
- Duplicate keys, tags, capabilities, dependencies, and permissions MUST be rejected.
- Tags MUST match `^[a-z0-9-]+$`, be unique, contain at most 32 entries, and each be at most 64 characters.
- Descriptions are plain text; the schema allows 1024 characters and tooling warns above 500.
- Licenses SHOULD use SPDX identifiers matching `^[A-Za-z0-9._-]+$`.
- Repository, homepage, documentation, and changelog URLs MUST use `http://` or `https://`.
- Modules with `stability: deprecated` MUST provide `deprecated_reason`.
- Secrets and credentials MUST NOT appear in front matter; metadata is public and static.

### Required Fields

| Field | Type | Constraints | Error Code |
|-------|------|-------------|------------|
| id | string | Kebab-case identifier, maximum 64 characters | META-ID |
| version | string | SemVer `MAJOR.MINOR.PATCH` with optional pre-release/build | META-VERSION |
| name | string | Non-empty display name, maximum 256 characters | META-NAME |
| author | string | Non-empty person or organization, maximum 256 characters | META-AUTHOR |
| runtime | string or object | Language enum with optional version constraint | META-RUNTIME |

### Field Groups and Runtime Values

| Group | Fields | Defaults |
|-------|--------|----------|
| Classification | type, category, tags, keywords | module, none, [], [] |
| Documentation | description, license, repository, homepage, documentation | empty, MIT, none |
| Lifecycle | stability, deprecated_reason, replaces, mam_version bounds | stable, none, 2.0.0 |
| Composition | dependencies, capabilities, inputs, outputs, exports, imports | [] |
| Governance | permissions, authors, funding, changelog_url, compatibility | [] |

Runtime shorthand values are `python`, `javascript`, `typescript`, `rust`, `go`, and `shell`.
Legacy prose mentions `mixed`, but the v2.0.0 JSON schema restricts `runtime` to the six
values above. Multi-language modules select the primary language and document secondary
runtimes in the body.

### ID and Version Edge Cases

| Value | Valid | Reason |
|-------|-------|--------|
| `user-auth` | Yes | Lowercase kebab-case with a letter prefix |
| `api2-client` | Yes | Digits are allowed after the first letter |
| `User-Auth` | No | Uppercase characters are not permitted |
| `123-starts` | No | Must start with a lowercase letter |
| `has--double` | No | Consecutive hyphens are prohibited |
| `trailing-` | No | Trailing hyphens are prohibited |
| `2.0.0` / `2.0.0-beta.1` / `2.0.0+build.7` | Yes | Valid SemVer forms |
| `1.0` / `v2.0.0` | No | Patch required; no `v` prefix |

## Workflow

```mermaid
flowchart TD
    A[Module Text] --> B{Opening Delimiter}
    B -->|Missing| X[Report META-DELIM-OPEN]
    B -->|Present| C[Extract Front Matter Lines]
    C --> D{Closing Delimiter}
    D -->|Missing| Y[Report META-DELIM-CLOSE]
    D -->|Present| E[Parse YAML Subset]
    E --> F[Validate Schema Fields]
    F --> G[Normalize Defaults]
    G --> H[Document Metadata]
    H --> I[Return Result]
    X --> I
    Y --> I
```

## Python

```python
"""Reference implementation for the MAM Metadata section (stdlib only)."""
from __future__ import annotations
from dataclasses import dataclass, field
import json
import re
from typing import Any

VALID_RUNTIMES = ("python", "javascript", "typescript", "rust", "go", "shell")
VALID_TYPES = ("module", "agent", "tool", "memory", "workflow", "team", "policy",
               "system", "service", "component", "resource", "interface", "contract",
               "plugin", "extension", "runtime", "package", "repository", "documentation")
VALID_CATEGORIES = ("data-processing", "api-client", "cli-tool", "library", "framework",
                    "middleware", "adapter", "generator", "analyzer", "transformer",
                    "validator", "orchestrator", "utility", "integration", "infrastructure")
VALID_STABILITY = ("experimental", "beta", "stable", "mature", "deprecated")
VALID_PERMISSIONS = ("network", "filesystem", "environment", "exec", "memory", "database", "secrets")
PERMISSION_KEYS = ("filesystem", "network", "python", "memory", "exec", "environment", "database")
REQUIRED_FIELDS = ("id", "version", "name", "author", "runtime")
KNOWN_FIELDS = set("""id version name author runtime type capabilities inputs outputs
exports imports tags description dependencies permissions license repository mam_version
category stability min_mam_version max_mam_version homepage documentation deprecated_reason
replaces compatibility authors keywords changelog_url funding""".split())
ID_RE = re.compile(r"^[a-z][a-z0-9-]{0,63}$")
VERSION_RE = re.compile(r"^[0-9]+\.[0-9]+\.[0-9]+(-[a-zA-Z0-9.]+)?(\+[a-zA-Z0-9.]+)?$")
CORE_RE = re.compile(r"^[0-9]+\.[0-9]+\.[0-9]+$")
TAG_RE = re.compile(r"^[a-z0-9-]+$")
LICENSE_RE = re.compile(r"^[A-Za-z0-9._-]+$")
URI_RE = re.compile(r"^https?://[^\s/?#]+[^\s]*$")
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
PY_RE = re.compile(r"^[23](\.[0-9]+)?$")
NODE_RE = re.compile(r"^[0-9]+(\.[0-9]+)?$")


@dataclass(frozen=True)
class Diagnostic:
    """Parse or validation finding with severity, stable code, and location."""
    severity: str
    code: str
    message: str
    line: int | None = None
    field_name: str | None = None

    def __str__(self) -> str:
        return f"{self.severity}: {self.code}: {self.message}"


@dataclass
class ParseResult:
    """Extracted front matter mapping, module body, and diagnostics."""
    data: dict[str, Any] = field(default_factory=dict)
    body: str = ""
    diagnostics: list[Diagnostic] = field(default_factory=list)
    line_map: dict[str, int] = field(default_factory=dict)

    @property
    def errors(self) -> list[Diagnostic]:
        return [d for d in self.diagnostics if d.severity == "error"]

    @property
    def warnings(self) -> list[Diagnostic]:
        return [d for d in self.diagnostics if d.severity == "warning"]

    @property
    def valid(self) -> bool:
        return not self.errors


@dataclass
class ValidationResult:
    """Validation diagnostics for a metadata mapping."""
    diagnostics: list[Diagnostic] = field(default_factory=list)

    @property
    def errors(self) -> list[Diagnostic]:
        return [d for d in self.diagnostics if d.severity == "error"]

    @property
    def warnings(self) -> list[Diagnostic]:
        return [d for d in self.diagnostics if d.severity == "warning"]

    @property
    def valid(self) -> bool:
        return not self.errors


def _diag(sev: str, code: str, msg: str, line: int | None = None,
          field_name: str | None = None) -> Diagnostic:
    return Diagnostic(sev, code, msg, line, field_name)


def _split_top(text: str) -> list[str]:
    parts, start, quote, depth = [], 0, None, 0
    for i, ch in enumerate(text):
        if quote:
            if ch == quote and (quote == "'" or i == 0 or text[i - 1] != "\\"):
                quote = None
        elif ch in ("'", '"'):
            quote = ch
        elif ch in "[{":
            depth += 1
        elif ch in "]}":
            depth -= 1
        elif ch == "," and depth == 0:
            parts.append(text[start:i].strip())
            start = i + 1
    parts.append(text[start:].strip())
    return parts


def _strip_comment(text: str) -> str:
    quote = None
    for i, ch in enumerate(text):
        if quote:
            if ch == quote and (quote == "'" or i == 0 or text[i - 1] != "\\"):
                quote = None
        elif ch in ("'", '"'):
            quote = ch
        elif ch == "#" and (i == 0 or text[i - 1].isspace()):
            return text[:i].rstrip()
    return text.rstrip()


def _scalar(raw: str) -> Any:
    value = _strip_comment(raw).strip()
    if not value:
        return None
    if value[0] in ("'", '"'):
        if len(value) >= 2 and value[-1] == value[0]:
            if value[0] == "'":
                return value[1:-1].replace("''", "'")
            try:
                return json.loads(value)
            except json.JSONDecodeError:
                return value[1:-1]
        return value[1:]
    if value.startswith("[") and value.endswith("]"):
        inner = value[1:-1].strip()
        return [] if not inner else [_scalar(p) for p in _split_top(inner)]
    if value.startswith("{") and value.endswith("}"):
        result: dict[str, Any] = {}
        for part in _split_top(value[1:-1].strip()):
            if ":" in part:
                key, item = part.split(":", 1)
                result[key.strip().strip("\"'")] = _scalar(item)
        return result
    low = value.lower()
    if low in ("true", "false"):
        return low == "true"
    if low in ("null", "~"):
        return None
    return value


class YamlSubsetParser:
    """Line-oriented parser for the YAML subset accepted by MAM front matter."""

    def __init__(self, lines: list[str], offset: int) -> None:
        self.lines, self.offset, self.i = lines, offset, 0
        self.diagnostics: list[Diagnostic] = []
        self.line_map: dict[str, int] = {}

    def _ln(self, index: int | None = None) -> int:
        return self.offset + (self.i if index is None else index)

    def _err(self, code: str, msg: str, line: int) -> None:
        self.diagnostics.append(_diag("error", code, msg, line))

    def _measure(self, index: int) -> tuple[int, str]:
        raw = self.lines[index]
        if "\t" in raw[: len(raw) - len(raw.lstrip())]:
            self._err("META-YAML-TAB", "Tabs are not allowed for indentation", self._ln(index))
        stripped = raw.lstrip(" ")
        return len(raw) - len(stripped), stripped.rstrip()

    def _skip(self) -> None:
        while self.i < len(self.lines) and (not self.lines[self.i].strip() or self.lines[self.i].strip().startswith("#")):
            self.i += 1

    def _next(self) -> int | None:
        j = self.i
        while j < len(self.lines) and (not self.lines[j].strip() or self.lines[j].strip().startswith("#")):
            j += 1
        return j if j < len(self.lines) else None

    def parse(self) -> Any:
        self._skip()
        if self.i >= len(self.lines):
            return {}
        indent, _ = self._measure(self.i)
        value = self._block(indent)
        self._skip()
        while self.i < len(self.lines):
            self._err("META-YAML-TRAILING", "Unexpected trailing content", self._ln())
            self.i += 1
        return value

    def _block(self, indent: int) -> Any:
        self._skip()
        if self.i >= len(self.lines):
            return None
        _, content = self._measure(self.i)
        return self._sequence(indent) if content == "-" or content.startswith("- ") else self._mapping(indent)

    def _value(self, rest: str, parent: int) -> Any:
        if rest in (">", "|", ">-", "|-"):
            return self._block_scalar(parent, rest)
        if not rest:
            nxt = self._next()
            if nxt is None:
                return None
            child, _ = self._measure(nxt)
            if child > parent:
                self.i = nxt
                return self._block(child)
            return None
        return _scalar(rest)

    def _block_scalar(self, parent: int, style: str) -> str:
        collected: list[str] = []
        content_indent: int | None = None
        while self.i < len(self.lines):
            raw = self.lines[self.i]
            if not raw.strip():
                collected.append("")
                self.i += 1
                continue
            indent = len(raw) - len(raw.lstrip(" "))
            if indent <= parent:
                break
            content_indent = indent if content_indent is None else content_indent
            collected.append(raw[content_indent:])
            self.i += 1
        while collected and collected[-1] == "":
            collected.pop()
        if style.startswith("|"):
            return "\n".join(collected).rstrip("\n")
        chunks, buf = [], []
        for line in collected:
            if line.strip():
                buf.append(line.strip())
            else:
                if buf:
                    chunks.append(" ".join(buf))
                    buf = []
                chunks.append("")
        if buf:
            chunks.append(" ".join(buf))
        value = ""
        for part in chunks:
            value += "\n" if part == "" else (" " if value and not value.endswith("\n") else "") + part
        return value.rstrip("\n")

    def _record(self, mapping: dict[str, Any], key: str, lineno: int) -> None:
        if key in mapping:
            self._err("META-YAML-DUPLICATE", f"Duplicate key '{key}'", lineno)
        self.line_map[key] = lineno

    def _looks_mapping(self, text: str) -> bool:
        quote = None
        for i, ch in enumerate(text):
            if quote:
                if ch == quote and (quote == "'" or i == 0 or text[i - 1] != "\\"):
                    quote = None
            elif ch in ("'", '"'):
                quote = ch
            elif ch == ":" and (i + 1 == len(text) or text[i + 1].isspace()):
                return bool(text[:i].strip())
        return False

    def _mapping(self, indent: int, first: tuple[str, str, int] | None = None) -> dict[str, Any]:
        mapping: dict[str, Any] = {}
        if first is not None:
            key, rest, lineno = first
            self._record(mapping, key, lineno)
            mapping[key] = self._value(rest, indent)
        while self.i < len(self.lines):
            self._skip()
            if self.i >= len(self.lines):
                break
            cur, content = self._measure(self.i)
            lineno = self._ln()
            if cur < indent:
                break
            if cur > indent:
                self._err("META-YAML-INDENT", "Unexpected indentation in mapping", lineno)
                self.i += 1
                continue
            if content == "-" or content.startswith("- "):
                break
            if ":" not in content:
                self._err("META-YAML-SYNTAX", "Expected 'key: value'", lineno)
                self.i += 1
                continue
            key, rest = content.split(":", 1)
            key = key.strip()
            if not key:
                self._err("META-YAML-KEY", "Mapping key must not be empty", lineno)
                self.i += 1
                continue
            self._record(mapping, key, lineno)
            self.i += 1
            mapping[key] = self._value(rest.strip(), indent)
        return mapping

    def _sequence(self, indent: int) -> list[Any]:
        items: list[Any] = []
        while self.i < len(self.lines):
            self._skip()
            if self.i >= len(self.lines):
                break
            cur, content = self._measure(self.i)
            lineno = self._ln()
            if cur < indent:
                break
            if cur > indent:
                self._err("META-YAML-INDENT", "Unexpected indentation in sequence", lineno)
                self.i += 1
                continue
            if not (content == "-" or content.startswith("- ")):
                break
            rest = content[1:].strip()
            self.i += 1
            if not rest:
                nxt = self._next()
                if nxt is not None and self._measure(nxt)[0] > indent:
                    self.i = nxt
                    items.append(self._block(self._measure(nxt)[0]))
                    continue
                items.append(None)
            elif self._looks_mapping(rest):
                key, value_rest = rest.split(":", 1)
                items.append(self._mapping(indent + 2, (key.strip(), value_rest.strip(), lineno)))
            else:
                items.append(_scalar(rest))
        return items


def extract_metadata(content: str) -> ParseResult:
    """Extract and parse YAML front matter from module text."""
    content = content[1:] if content.startswith("\ufeff") else content
    lines = content.splitlines()
    if not lines or lines[0].rstrip() != "---":
        return ParseResult(body=content, diagnostics=[_diag("error", "META-DELIM-OPEN", "Module must start with '---'", 1)])
    closing = next((i for i in range(1, len(lines)) if lines[i].rstrip() == "---"), None)
    if closing is None:
        return ParseResult(diagnostics=[_diag("error", "META-DELIM-CLOSE", "Front matter is not closed by '---'", 1)])
    parser = YamlSubsetParser(lines[1:closing], 2)
    parsed = parser.parse()
    diagnostics = list(parser.diagnostics)
    if parsed is None:
        parsed = {}
    if not isinstance(parsed, dict):
        diagnostics.append(_diag("error", "META-YAML-ROOT", "Front matter root must be a mapping", 2))
        parsed = {}
    return ParseResult(parsed, "\n".join(lines[closing + 1:]), diagnostics, parser.line_map)


def _string(value: Any, name: str, line: int | None, out: list[Diagnostic], max_len: int | None = None) -> bool:
    if not isinstance(value, str):
        out.append(_diag("error", "META-TYPE", f"'{name}' must be a string", line, name))
        return False
    if name in ("name", "author") and not value.strip():
        out.append(_diag("error", "META-NAME" if name == "name" else "META-AUTHOR", f"{name} must not be blank", line, name))
        return False
    if max_len is not None and len(value) > max_len:
        out.append(_diag("error", "META-LENGTH", f"'{name}' exceeds {max_len} characters", line, name))
        return False
    return True


def validate_metadata(data: Any, line_map: dict[str, int] | None = None) -> ValidationResult:
    """Validate metadata against the v2.0.0 metadata schema."""
    lm, out = line_map or {}, []
    if not isinstance(data, dict):
        return ValidationResult([_diag("error", "META-ROOT", "Metadata must be a mapping")])
    line = lambda name: lm.get(name)
    for name in REQUIRED_FIELDS:
        if name not in data:
            out.append(_diag("error", "META-REQUIRED", f"Missing required field '{name}'", line(name), name))
    for name in sorted(set(data) - KNOWN_FIELDS):
        out.append(_diag("error", "META-UNKNOWN", f"Unknown field '{name}'", line(name), name))
    if "id" in data and _string(data["id"], "id", line("id"), out, 64):
        if not ID_RE.match(data["id"]) or "--" in data["id"] or data["id"].endswith("-"):
            out.append(_diag("error", "META-ID", f"Invalid id '{data['id']}'", line("id"), "id"))
    if "version" in data and _string(data["version"], "version", line("version"), out):
        if not VERSION_RE.match(data["version"]):
            out.append(_diag("error", "META-VERSION", f"Invalid semantic version '{data['version']}'", line("version"), "version"))
    for name in ("name", "author"):
        if name in data:
            _string(data[name], name, line(name), out, 256)
    if "runtime" in data:
        rt = data["runtime"]
        valid = rt in VALID_RUNTIMES if isinstance(rt, str) else (
            isinstance(rt, dict) and not (set(rt) - {"language", "version"})
            and rt.get("language") in VALID_RUNTIMES and isinstance(rt.get("version", ""), str))
        if not valid:
            out.append(_diag("error", "META-RUNTIME", "Invalid runtime declaration", line("runtime"), "runtime"))
    for name, allowed, code in (("type", VALID_TYPES, "META-TYPE"), ("category", VALID_CATEGORIES, "META-CATEGORY"), ("stability", VALID_STABILITY, "META-STABILITY")):
        if name in data and data[name] not in allowed:
            out.append(_diag("error", code, f"Invalid {name} '{data[name]}'", line(name), name))
    if data.get("stability") == "deprecated" and not data.get("deprecated_reason"):
        out.append(_diag("error", "META-DEPRECATED", "deprecated stability requires deprecated_reason", line("stability"), "deprecated_reason"))
    if "deprecated_reason" in data and (not isinstance(data["deprecated_reason"], str) or len(data["deprecated_reason"]) > 512):
        out.append(_diag("error", "META-LENGTH", "deprecated_reason exceeds 512 characters", line("deprecated_reason"), "deprecated_reason"))
    if "description" in data:
        value = data["description"]
        if not isinstance(value, str) or (value and not value.strip()):
            out.append(_diag("error", "META-DESC", "description must be a non-empty string", line("description"), "description"))
        elif len(value) > 1024:
            out.append(_diag("error", "META-LENGTH", "description exceeds 1024 characters", line("description"), "description"))
        elif len(value) > 500:
            out.append(_diag("warning", "META-DESC-LEN", "description exceeds recommended 500 characters", line("description"), "description"))
    if "license" in data and (not isinstance(data["license"], str) or not LICENSE_RE.match(data["license"])):
        out.append(_diag("warning", "META-LICENSE", "license should be an SPDX identifier", line("license"), "license"))
    for name in ("repository", "homepage", "documentation", "changelog_url"):
        if name in data and (not isinstance(data[name], str) or not URI_RE.match(data[name])):
            out.append(_diag("error" if name == "repository" else "warning", "META-URL", f"{name} must be an http(s) URL", line(name), name))
    for name in ("mam_version", "min_mam_version", "max_mam_version"):
        if name in data and (not isinstance(data[name], str) or not CORE_RE.match(data[name])):
            out.append(_diag("error", "META-SEMVER", f"{name} must be MAJOR.MINOR.PATCH", line(name), name))
    lo, hi = data.get("min_mam_version"), data.get("max_mam_version")
    if isinstance(lo, str) and isinstance(hi, str) and CORE_RE.match(lo) and CORE_RE.match(hi):
        if tuple(map(int, lo.split("."))) > tuple(map(int, hi.split("."))):
            out.append(_diag("error", "META-RANGE", "min_mam_version exceeds max_mam_version", line("min_mam_version"), "min_mam_version"))
    if "tags" in data:
        tags = data["tags"]
        if not isinstance(tags, list):
            out.append(_diag("error", "META-TAGS", "tags must be a list", line("tags"), "tags"))
        else:
            if len(tags) > 32:
                out.append(_diag("error", "META-TAGS", "tags may contain at most 32 entries", line("tags"), "tags"))
            seen: set[str] = set()
            for tag in tags:
                if not isinstance(tag, str) or not TAG_RE.match(tag) or len(tag) > 64:
                    out.append(_diag("error", "META-TAG", f"Invalid tag '{tag}'", line("tags"), "tags"))
                elif tag in seen:
                    out.append(_diag("error", "META-TAG-DUP", f"Duplicate tag '{tag}'", line("tags"), "tags"))
                seen.add(str(tag))
    if "keywords" in data:
        words = data["keywords"]
        if not isinstance(words, list) or len(words) > 20:
            out.append(_diag("error", "META-KEYWORDS", "keywords must be a list of at most 20 entries", line("keywords"), "keywords"))
        else:
            seen = set()
            for word in words:
                if not isinstance(word, str) or not (1 <= len(word) <= 64):
                    out.append(_diag("error", "META-KEYWORDS", "Invalid keyword", line("keywords"), "keywords"))
                elif word in seen:
                    out.append(_diag("error", "META-KEYWORDS", f"Duplicate keyword '{word}'", line("keywords"), "keywords"))
                seen.add(str(word))
    if "capabilities" in data:
        caps = data["capabilities"]
        if not isinstance(caps, list) or not all(isinstance(c, str) and c for c in caps) or len(set(caps)) != len(caps):
            out.append(_diag("error", "META-CAPABILITIES", "capabilities must be unique non-empty strings", line("capabilities"), "capabilities"))
    if "dependencies" in data:
        deps = data["dependencies"]
        if not isinstance(deps, list):
            out.append(_diag("error", "META-DEPS", "dependencies must be a list", line("dependencies"), "dependencies"))
        else:
            exact, names = set(), set()
            for dep in deps:
                if isinstance(dep, str):
                    name, canonical = dep, dep
                    if not ID_RE.match(dep) or "--" in dep or dep.endswith("-"):
                        out.append(_diag("error", "META-DEP", f"Invalid dependency id '{dep}'", line("dependencies"), "dependencies"))
                elif isinstance(dep, dict):
                    name, canonical = dep.get("name", ""), json.dumps(dep, sort_keys=True, default=str)
                    valid = (set(dep) <= {"name", "version", "source", "optional", "capabilities"}
                             and isinstance(name, str) and bool(name)
                             and ("version" not in dep or isinstance(dep["version"], str))
                             and ("source" not in dep or isinstance(dep["source"], str))
                             and ("optional" not in dep or isinstance(dep["optional"], bool))
                             and ("capabilities" not in dep or (isinstance(dep["capabilities"], list) and all(isinstance(c, str) for c in dep["capabilities"]))))
                    if not valid:
                        out.append(_diag("error", "META-DEP", "Invalid dependency object", line("dependencies"), "dependencies"))
                else:
                    out.append(_diag("error", "META-DEP", "Dependencies must be strings or objects", line("dependencies"), "dependencies"))
                    continue
                if canonical in exact:
                    out.append(_diag("error", "META-DEP-DUP", "Duplicate dependency entry", line("dependencies"), "dependencies"))
                exact.add(canonical)
                if name:
                    if name in names:
                        out.append(_diag("warning", "META-DEP-NAME", f"Dependency '{name}' listed more than once", line("dependencies"), "dependencies"))
                    names.add(str(name))
    if "permissions" in data:
        perms = data["permissions"]
        if isinstance(perms, list):
            if len(set(map(str, perms))) != len(perms) or not all(isinstance(p, str) and p in VALID_PERMISSIONS for p in perms):
                out.append(_diag("error", "META-PERM", "Invalid or duplicate permission", line("permissions"), "permissions"))
        elif isinstance(perms, dict):
            for key, value in perms.items():
                valid = key in PERMISSION_KEYS and (isinstance(value, str) if key == "exec" else (
                    isinstance(value, str) or (isinstance(value, list) and all(isinstance(v, str) for v in value))))
                if not valid:
                    out.append(_diag("error", "META-PERM", f"Invalid permission '{key}'", line("permissions"), "permissions"))
        else:
            out.append(_diag("error", "META-PERM", "permissions must be a list or object", line("permissions"), "permissions"))
    if "compatibility" in data:
        compat = data["compatibility"]
        bad = not isinstance(compat, dict) or bool(set(compat) - {"min_python", "min_node", "platforms", "architectures"})
        if isinstance(compat, dict):
            bad = bad or ("min_python" in compat and (not isinstance(compat["min_python"], str) or not PY_RE.match(compat["min_python"])))
            bad = bad or ("min_node" in compat and (not isinstance(compat["min_node"], str) or not NODE_RE.match(compat["min_node"])))
            for key, choices in (("platforms", ("linux", "darwin", "win32", "any")), ("architectures", ("x64", "arm64", "any"))):
                bad = bad or (key in compat and (not isinstance(compat[key], list) or not all(isinstance(v, str) and v in choices for v in compat[key])))
        if bad:
            out.append(_diag("error", "META-COMPAT", "Invalid compatibility configuration", line("compatibility"), "compatibility"))
    if "replaces" in data and (not isinstance(data["replaces"], str) or not ID_RE.match(data["replaces"])):
        out.append(_diag("error", "META-REPLACES", "replaces must be a module id", line("replaces"), "replaces"))
    if "authors" in data:
        authors = data["authors"]
        ok = isinstance(authors, list)
        for entry in authors if ok else []:
            ok = ok and isinstance(entry, dict)
            if isinstance(entry, dict):
                ok = ok and ("name" not in entry or (isinstance(entry["name"], str) and bool(entry["name"])))
                ok = ok and ("email" not in entry or (isinstance(entry["email"], str) and bool(EMAIL_RE.match(entry["email"]))))
                ok = ok and ("url" not in entry or (isinstance(entry["url"], str) and bool(URI_RE.match(entry["url"]))))
                ok = ok and ("role" not in entry or entry["role"] in ("author", "maintainer", "contributor"))
        if not ok:
            out.append(_diag("error", "META-AUTHORS", "Invalid authors list", line("authors"), "authors"))
    for name, required in (("exports", ("name", "type")), ("imports", ("name", "source")), ("inputs", ("name", "type")), ("outputs", ("name", "type"))):
        if name in data:
            entries = data[name]
            if not isinstance(entries, list) or any(not isinstance(e, dict) or not all(k in e for k in required) for e in entries):
                out.append(_diag("error", "META-INTERFACE", f"Invalid '{name}' entries", line(name), name))
    if "funding" in data:
        funding = data["funding"]
        if not isinstance(funding, list) or any(not isinstance(e, dict) or e.get("type") not in ("github", "open_collective", "patreon", "custom") for e in funding):
            out.append(_diag("error", "META-FUNDING", "Invalid funding entries", line("funding"), "funding"))
    return ValidationResult(out)


def normalize_metadata(data: dict[str, Any]) -> dict[str, Any]:
    """Return a copy of metadata with documented defaults applied."""
    result = dict(data)
    defaults = {"type": "module", "stability": "stable", "mam_version": "2.0.0", "tags": [],
                "capabilities": [], "dependencies": [], "permissions": [], "description": "", "license": "MIT"}
    for key, value in defaults.items():
        result.setdefault(key, value)
    runtime = result.get("runtime")
    if isinstance(runtime, str):
        result["runtime"] = {"language": runtime}
    elif isinstance(runtime, dict):
        result["runtime"] = dict(runtime)
    return result


def document_metadata(metadata: dict[str, Any]) -> str:
    """Render metadata as a deterministic Markdown fragment."""
    data = normalize_metadata(metadata)
    lines = ["# Module Metadata", ""]
    for key in ("id", "name", "version", "type", "author", "license", "stability", "mam_version"):
        lines.append(f"- **{key}**: {data.get(key, '')}")
    rt = data.get("runtime", {})
    if isinstance(rt, dict):
        lines.append(f"- **runtime**: {rt.get('language', '')}")
        if rt.get("version"):
            lines.append(f"- **runtime.version**: {rt['version']}")
    if data.get("description"):
        lines.extend(["", "## Description", "", str(data["description"]).strip()])
    if data.get("tags"):
        lines.extend(["", "## Tags", "", ", ".join(f"`{t}`" for t in data["tags"])])
    if data.get("capabilities"):
        lines.extend(["", "## Capabilities", ""] + [f"- {c}" for c in data["capabilities"]])
    if data.get("dependencies"):
        lines.extend(["", "## Dependencies", "", "| Name | Version | Source | Optional |", "|---|---|---|---|"])
        for dep in data["dependencies"]:
            if isinstance(dep, str):
                lines.append(f"| {dep} | - | - | No |")
            else:
                lines.append(f"| {dep.get('name', '')} | {dep.get('version', '-')} | {dep.get('source', '-')} | {'Yes' if dep.get('optional') else 'No'} |")
    if data.get("permissions"):
        lines.extend(["", "## Permissions", ""])
        perms = data["permissions"]
        if isinstance(perms, list):
            lines.extend(f"- {p}" for p in perms)
        else:
            for key in sorted(perms):
                value = perms[key]
                lines.append(f"- **{key}**: {', '.join(value) if isinstance(value, list) else value}")
    return "\n".join(lines) + "\n"


def validate_content(content: str) -> tuple[ParseResult, ValidationResult]:
    """Extract front matter and run schema validation in one call."""
    parsed = extract_metadata(content)
    return parsed, validate_metadata(parsed.data, parsed.line_map) if parsed.valid else ValidationResult()
```

## Tests

### Input

```yaml
content: |
  ---
  id: user-auth
  name: User Auth
  version: 2.0.0
  author: MAM Team
  runtime:
    language: python
    version: ">=3.12"
  tags:
    - auth
  permissions:
    - network
  ---
  # User Auth
```

### Expected

```yaml
valid: true
errors: []
warnings: []
```

### Test Cases

```python
def test_extract_and_validate_valid_metadata():
    content = (
        "---\nid: user-auth\nname: User Auth\nversion: 2.0.0\nauthor: MAM Team\n"
        "description: >\n  Authentication helpers\n  for user sessions.\n"
        "runtime:\n  language: python\n  version: \">=3.12\"\n"
        "tags:\n  - auth\n  - security\n"
        "permissions:\n  - network\n"
        "dependencies:\n  - name: mam-core\n    version: \"1.0.0\"\n"
        "---\n# User Auth\n"
    )
    parsed = extract_metadata(content)
    assert parsed.valid, parsed.diagnostics
    assert parsed.data["id"] == "user-auth"
    assert parsed.data["description"] == "Authentication helpers for user sessions."
    assert parsed.data["runtime"]["language"] == "python"
    assert parsed.data["permissions"] == ["network"]
    assert parsed.data["dependencies"][0]["name"] == "mam-core"
    assert parsed.body.startswith("# User Auth")
    result = validate_metadata(parsed.data, parsed.line_map)
    assert result.valid and not result.warnings


def test_parse_errors_and_edge_cases():
    assert extract_metadata("# No Front Matter").errors[0].code == "META-DELIM-OPEN"
    assert extract_metadata("---\nid: x\nbody without close").errors[0].code == "META-DELIM-CLOSE"
    assert any(d.code == "META-YAML-DUPLICATE" for d in extract_metadata("---\nid: x\nid: y\n---\nbody").diagnostics)
    assert any(d.code == "META-YAML-TAB" for d in extract_metadata("---\nid: x\n\ttags: []\n---\n").diagnostics)
    assert any(d.code == "META-YAML-ROOT" for d in extract_metadata("---\n- just\n- a list\n---\n").diagnostics)
    empty = extract_metadata("---\n---\nbody")
    assert empty.data == {} and empty.valid


def test_invalid_metadata_fields():
    base = {"id": "valid-id", "name": "Valid", "version": "2.0.0", "author": "Team", "runtime": "python"}
    assert validate_metadata(base).valid
    for bad in ("User-Auth", "123-starts", "has--double", "trailing-", "has space"):
        assert any(d.code == "META-ID" for d in validate_metadata({**base, "id": bad}).errors), bad
    for bad in ("1.0", "v2.0.0", "2.0.0.1", "2.0.x"):
        assert any(d.code == "META-VERSION" for d in validate_metadata({**base, "version": bad}).errors), bad
    assert validate_metadata({**base, "version": "2.0.0-beta.1+build.4"}).valid
    assert len([d for d in validate_metadata({"id": "only-id"}).errors if d.code == "META-REQUIRED"]) == 4
    assert any(d.code == "META-UNKNOWN" for d in validate_metadata({**base, "mystery": True}).errors)
    assert any(d.code == "META-RUNTIME" for d in validate_metadata({**base, "runtime": "mixed"}).errors)
    assert any(d.code == "META-RUNTIME" for d in validate_metadata({**base, "runtime": {"language": "python", "extra": 1}}).errors)


def test_nested_structure_rules():
    base = {"id": "valid-id", "name": "Valid", "version": "2.0.0", "author": "Team", "runtime": "python"}
    assert any(d.code == "META-TAG-DUP" for d in validate_metadata({**base, "tags": ["auth", "auth"]}).errors)
    assert any(d.code == "META-TAG" for d in validate_metadata({**base, "tags": ["Bad Tag"]}).errors)
    assert any(d.code == "META-TAGS" for d in validate_metadata({**base, "tags": [f"t{i}" for i in range(33)]}).errors)
    assert any(d.code == "META-PERM" for d in validate_metadata({**base, "permissions": ["internet"]}).errors)
    assert validate_metadata({**base, "permissions": {"filesystem": ["read", "write"], "exec": "sandbox"}}).valid
    assert any(d.code == "META-PERM" for d in validate_metadata({**base, "permissions": {"unknown": "read"}}).errors)
    assert any(d.code == "META-DEPRECATED" for d in validate_metadata({**base, "stability": "deprecated"}).errors)
    assert validate_metadata({**base, "stability": "deprecated", "deprecated_reason": "Replaced"}).valid
    assert any(d.code == "META-URL" for d in validate_metadata({**base, "repository": "ftp://example.com/repo"}).errors)
    assert any(d.code == "META-DEP" for d in validate_metadata({**base, "dependencies": ["PyJWT >= 2.8.0"]}).errors)
    assert validate_metadata({**base, "dependencies": [{"name": "mam-core", "version": "^1.0", "optional": True}]}).valid
    assert validate_metadata({**base, "compatibility": {"min_python": "3.12", "platforms": ["linux"]}}).valid
    assert any(d.code == "META-COMPAT" for d in validate_metadata({**base, "compatibility": {"platforms": ["solaris"]}}).errors)
    warning = validate_metadata({**base, "description": "x" * 501})
    assert warning.valid and any(d.code == "META-DESC-LEN" for d in warning.warnings)


def test_normalize_and_document():
    metadata = {"id": "sample", "name": "Sample", "version": "2.0.0", "author": "Team", "runtime": "python"}
    normalized = normalize_metadata(metadata)
    assert normalized["type"] == "module" and normalized["stability"] == "stable"
    assert normalized["runtime"] == {"language": "python"} and normalized["tags"] == []
    docs = document_metadata(metadata)
    assert docs.startswith("# Module Metadata") and "**id**: sample" in docs
    parsed, result = validate_content("---\nid: sample\nname: Sample\nversion: 2.0.0\nauthor: Team\nruntime: python\n---\n# Body\n")
    assert parsed.valid and result.valid
```

## Examples

### Valid Front Matter

```yaml
---
id: api-client
name: API Client
version: 1.1.0
type: module
author: MAM Team
description: Typed HTTP client with retry and pagination support.
license: MIT
runtime:
  language: python
  version: ">=3.12"
tags:
  - client
  - http
dependencies:
  - name: mam-http
    version: "^2.0"
capabilities:
  - request
  - paginate
permissions:
  network:
    - internet
  filesystem:
    - read
---
```

### Structured Runtime and Compatibility

```yaml
---
id: cross-runtime
name: Cross Runtime Tool
version: 2.0.0
author: Platform Team <platform@example.com>
description: Reference implementation with explicit compatibility bounds.
runtime:
  language: typescript
  version: ">=5.4"
mam_version: 2.0.0
category: utility
stability: beta
compatibility:
  min_node: "20"
  platforms:
    - linux
    - darwin
  architectures:
    - x64
    - arm64
license: Apache-2.0
repository: https://github.com/example/cross-runtime
---
```

### Invalid Values

```text
User-Auth      invalid because uppercase letters are not allowed
123-starts     invalid because the id must start with a lowercase letter
has--double    invalid because consecutive hyphens are rejected
trailing-      invalid because a trailing hyphen is rejected
version: 1.0   invalid because the patch component is required
runtime: mixed invalid because the v2.0.0 schema lists six runtimes
```

### Python Live Check

```python
sample_front_matter = "---\nid: demo\nname: Demo\nversion: 2.0.0\nauthor: Team\nruntime: python\n---\n# Demo\n"
parsed_demo = extract_metadata(sample_front_matter)
assert parsed_demo.valid
assert validate_metadata(parsed_demo.data, parsed_demo.line_map).valid
assert "**id**: demo" in document_metadata(parsed_demo.data)
```

## Conformance

- [ ] Opening and closing `---` delimiters are mandatory and appear before module content.
- [ ] Front matter parses as a mapping without duplicate keys or tab indentation.
- [ ] All five required fields are present with correct types and value constraints.
- [ ] `id` follows kebab-case, starts with a letter, and has no consecutive or trailing hyphens.
- [ ] `version` and `mam_version` follow the documented semantic version patterns.
- [ ] Runtime shorthand and structured runtime objects validate against the six-language enum.
- [ ] Unknown top-level fields produce errors consistent with `additionalProperties: false`.
- [ ] Tags, keywords, capabilities, dependencies, and permissions are type checked and de-duplicated.
- [ ] Repository, homepage, documentation, and changelog URLs use `http` or `https`.
- [ ] Deprecated modules provide `deprecated_reason`.
- [ ] Parsing is deterministic and emits identical mappings and diagnostics for identical input.
- [ ] No network access, filesystem writes, or secret material is used by the reference implementation.

## Failure Modes

| Failure | Cause | Diagnostic | Remedy |
|---------|-------|------------|--------|
| Missing front matter | File begins with prose or a heading | `META-DELIM-OPEN` | Add `---` as the first line and close it after metadata |
| Unclosed front matter | Closing delimiter omitted | `META-DELIM-CLOSE` | Add a line containing exactly `---` before the H1 title |
| Tab indentation | Editor inserted tabs in YAML | `META-YAML-TAB` | Replace leading tabs with two spaces |
| Duplicate key | Same field declared twice | `META-YAML-DUPLICATE` | Keep one authoritative declaration per key |
| Non-mapping root | Front matter contains a sequence | `META-YAML-ROOT` | Use `key: value` pairs at the root |
| Invalid identifier | Uppercase, leading digit, double or trailing hyphen | `META-ID` | Use lowercase kebab-case such as `user-auth` |
| Invalid version | Missing patch or prefixed with `v` | `META-VERSION` | Use `MAJOR.MINOR.PATCH` or full SemVer |
| Unsupported runtime | Uses `nodejs`, `python3`, or `mixed` | `META-RUNTIME` | Use a schema runtime or an object runtime |
| Unknown field | Typo such as `depedencies` | `META-UNKNOWN` | Remove the field or correct its spelling |
| Invalid dependency string | pip-style constraint used as string | `META-DEP` | Use a module id string or structured object |
| Deprecated without reason | `stability: deprecated` lacks explanation | `META-DEPRECATED` | Add `deprecated_reason` with migration guidance |
| Invalid URL | `ftp://` or relative repository path | `META-URL` | Use an absolute `https://` URL |
| Oversized description | Description above tooling limits | `META-DESC-LEN` or `META-LENGTH` | Shorten to one sentence and move details to Purpose |

## Quick Reference

### Minimal Valid Metadata

| Field | Example |
|-------|---------|
| id | `example-module` |
| name | `Example Module` |
| version | `2.0.0` |
| author | `MAM Team` |
| runtime | `python` or `{language: python, version: ">=3.12"}` |

### Field Cheat Sheet

| Field | Type | Constraint |
|-------|------|------------|
| type | enum | module, agent, tool, memory, workflow, team, policy, system, service, component, resource, interface, contract, plugin, extension, runtime, package, repository, documentation |
| category | enum | data-processing, api-client, cli-tool, library, framework, middleware, adapter, generator, analyzer, transformer, validator, orchestrator, utility, integration, infrastructure |
| stability | enum | experimental, beta, stable, mature, deprecated |
| tags | string[] | Unique lowercase `[a-z0-9-]+`, max 32 entries, max 64 characters |
| dependencies | array | Module ids or `{name, version, source, optional, capabilities}` objects |
| permissions | list or object | List enum or mapping of resource keys to scopes |
| compatibility | object | `min_python`, `min_node`, `platforms`, `architectures` |
| authors | object[] | `name`, `email`, `url`, `role` |

## Related Modules

- [Purpose Section](purpose.mam) defines the required narrative section that follows the front matter.
- [Inputs Section](inputs.mam) documents runtime parameters referenced by front matter inputs.
- [Outputs Section](outputs.mam) documents return values referenced by front matter outputs.
- [Tests Section](tests.mam) validates module behavior against declared metadata.
- [Dependencies Section](dependencies.mam) describes dependency resolution and version constraints.
- [MAM Specification](../SPEC.md) defines document structure and validation levels.

## References

- [MAM Specification v2.0.0](../SPEC.md)
- [Metadata JSON Schema](../schema/metadata.schema.json)
- [Metadata Grammar](../grammar/metadata-grammar.bnf)
- [YAML 1.2 Specification](https://yaml.org/spec/1.2.2/)
- [Semantic Versioning 2.0.0](https://semver.org/)
- [SPDX License List](https://spdx.org/licenses/)
- [Reference Metadata Section Documentation](metadata.md)
