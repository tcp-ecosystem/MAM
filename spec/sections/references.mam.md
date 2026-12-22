---
# MAM Metadata
id: section-references
name: References Section
version: 2.0.0
type: module

author: MAM Team

description: >
  Specifies the References section of the MAM source format. The section lists
  external links and documentation that complement the module functionality.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - spec
  - section
  - references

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

# References Section

## Purpose

Defines the References section of the MAM specification. A module uses this
section to list external documentation, API references, standards, RFCs,
papers, books, tutorials, blog posts, videos, source code, specifications,
internal documents, and module references that complement the module and let it
carry its own knowledge context.

The reference implementation accepts Markdown link bullets such as
`- [Python Documentation](https://docs.python.org/3/) - Official Python docs`,
categorized headings such as `### Standards` and `### Tutorials`, nested
metadata bullets for schema fields, and Markdown tables carrying Title, URL,
Type, Description, and Last Verified columns. It validates URL syntax, scheme,
HTTPS preference, secret-free URLs, descriptive titles, types, priorities,
verification dates, module reference identifiers, duplicate links, and field
lengths, then normalizes and renders deterministic documentation.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| content | string | Yes | Full MAM module text containing the References section |
| refs | list | No | Parsed or raw reference entries supplied directly to validators |
| topic | string | No | Topic text supplied to relevance checks |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| references | tuple | Parsed Reference records in declaration order |
| diagnostics | tuple | Deterministic Diagnostic records with stable codes and line numbers |
| valid | bool | True when no error-severity diagnostic was emitted |
| errors | tuple | Error diagnostics with codes, messages, and source lines |
| warnings | tuple | Warning diagnostics for advisory conditions |
| markdown | string | Normalized Markdown fragment rendered by the documenter |

## Capabilities

### extract

Extracts the References section from a module while ignoring fenced code
blocks. Parses Markdown link bullets, optional descriptions after ` - ` or
whitespace, categorized headings that infer reference types, nested metadata
bullets for schema fields, and structured Markdown tables, recording source
line numbers and syntax forms.

### validate

Validates titles, descriptive text, URL syntax, HTTP or HTTPS schemes, HTTPS
preference, credential and query secret patterns, duplicate links, reference
types, priorities, ISO dates, module reference identifiers, required URLs for
external types, and field lengths against the section schema.

### normalize

Trims titles, URLs, descriptions, authors, versions, citations, and module
references; canonicalizes types and priorities to lowercase; deduplicates tags;
and removes duplicate references in stable declaration order.

### document

Renders a deterministic Markdown fragment grouped by reference type with link
text, descriptions, priority, verification dates, tags, and module references.

## Rules

- All external URLs must be valid HTTP or HTTPS URLs with a non-empty host;
  malformed URLs, unsupported schemes, and trailing whitespace are errors.
- Prefer HTTPS over HTTP when available; HTTP links emit an advisory warning
  because HTTP is acceptable only when HTTPS is not offered.
- Link text must describe the destination; generic text such as `click here`,
  `here`, `link`, or `website` is rejected.
- Never include credentials, passwords, tokens, API keys, or secret query
  parameters in URLs; embedded userinfo and secret query keys are errors.
- Each reference must appear once; duplicate URLs or module references are
  errors even when titles differ.
- Reference titles must be non-empty and at most 512 characters; descriptions
  are at most 512 characters.
- Use documented reference types: `documentation`, `api-reference`, `standard`,
  `rfc`, `paper`, `book`, `tutorial`, `blog-post`, `video`, `source-code`,
  `specification`, `internal`, or `module-ref`.
- Use documented priorities: `critical`, `recommended`, or `optional`; the
  default priority is `recommended`.
- External and standards references require an HTTP or HTTPS URL; internal
  references may use relative paths or anchors; `module-ref` entries require a
  `module_ref` matching `^[a-z][a-z0-9-]{0,63}$`.
- Verification dates use `YYYY-MM-DD` and must be valid calendar dates.
- Use ` - Description` after a link to explain why the reference is relevant.
- Group related references under level-three headings such as `### Documentation`,
  `### Standards`, `### Tutorials`, `### Tools`, or `### Security`.
- Use nested metadata bullets or table columns for type, description, author,
  version, last verified date, citation, module reference, tags, required flag,
  and priority.
- Include relevant references only, keep them current, verify links before
  publishing, and remove or replace broken, dead, or deprecated resources.
- Note authentication requirements, paywalls, languages, or version constraints
  in the description when they apply.
- Avoid shortened URLs and do not overload a module with low-value links.

## Workflow

```mermaid
flowchart TD
    A[MAM Content] --> B[Locate References Section]
    B --> C{Section Present?}
    C -->|No| D[Return Optional Section Result]
    C -->|Yes| E[Parse Links Categories Metadata and Tables]
    E --> F[Validate URLs Secrets Titles Types Dates and Duplicates]
    F --> G[Check HTTPS Preference and Relevance]
    G --> H[Normalize and Document Report]
    D --> H
```

## Python

The reference implementation uses three contiguous standard-library blocks.

```python
"""References section parser, validator, normalizer, and documenter."""

from __future__ import annotations

from dataclasses import dataclass, replace
from datetime import date
from typing import Iterable, Mapping
from urllib.parse import parse_qsl, urlparse
import re

REFERENCE_TYPES = frozenset(
    {
        "documentation", "api-reference", "standard", "rfc", "paper", "book",
        "tutorial", "blog-post", "video", "source-code", "specification",
        "internal", "module-ref",
    }
)
PRIORITIES = frozenset({"critical", "recommended", "optional"})
BAD_TEXT = frozenset({"click here", "here", "link", "website"})
SECRET_QUERY_KEYS = frozenset(
    {
        "token", "key", "api_key", "apikey", "access_token", "auth",
        "authorization", "secret", "password", "passwd", "signature", "sig",
        "credential", "credentials", "session", "session_id",
    }
)
CATEGORY_TYPES = {
    "documentation": "documentation",
    "docs": "documentation",
    "api": "api-reference",
    "api reference": "api-reference",
    "standards": "standard",
    "standard": "standard",
    "rfc": "rfc",
    "rfcs": "rfc",
    "papers": "paper",
    "paper": "paper",
    "books": "book",
    "book": "book",
    "tutorials": "tutorial",
    "tutorial": "tutorial",
    "guides": "tutorial",
    "blog": "blog-post",
    "blog posts": "blog-post",
    "videos": "video",
    "video": "video",
    "source code": "source-code",
    "source-code": "source-code",
    "specification": "specification",
    "specifications": "specification",
    "internal": "internal",
    "module references": "module-ref",
    "module-ref": "module-ref",
}
SECTION_HEADING = re.compile(r"^##\s+References\s*$", re.I)
ANY_H2 = re.compile(r"^##\s+")
SUBHEADING = re.compile(r"^#{3,6}\s+(.+?)\s*$")
BULLET_RE = re.compile(r"^(?P<indent>[ \t]*)[-*+]\s+(?P<body>.+?)\s*$")
FENCE_RE = re.compile(r"^\s*(```|~~~)")
LINK_RE = re.compile(r"^\[(?P<title>[^\]]*)\]\((?P<url>[^)]*)\)(?P<rest>.*)$")
DETAIL_RE = re.compile(r"^(?P<key>[A-Za-z_][A-Za-z0-9_-]*)\s*:\s*(?P<value>.*)$")
DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
MODULE_REF_RE = re.compile(r"^[a-z][a-z0-9-]{0,63}$")
RELATIVE_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._/#-]*$")
HOST_RE = re.compile(r"^[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?$")
SECRET_KEY_RE = re.compile(
    r"(^|_)(token|secret|password|passwd|api_?key|key|auth|signature|sig|credential|session)(_|$)"
)
METADATA_KEYS = frozenset(
    {
        "type", "description", "author", "version", "last_verified",
        "last-verified", "citation", "module_ref", "module-ref", "tags",
        "required", "priority", "category",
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
class Reference:
    """A parsed reference declaration with schema fields and metadata."""

    title: str
    url: str = ""
    type: str = "documentation"
    description: str = ""
    author: str = ""
    version: str = ""
    last_verified: str = ""
    citation: str = ""
    module_ref: str = ""
    tags: tuple[str, ...] = ()
    required: bool = False
    priority: str = "recommended"
    category: str = ""
    raw: str = ""
    source: str = "list"
    line: int = 0
    field_issues: tuple[tuple[str, str, str], ...] = ()

    @property
    def identifier(self) -> str:
        if self.type == "module-ref" and self.module_ref:
            return f"module:{self.module_ref.lower()}"
        if self.url:
            return self.url.strip().lower()
        return self.title.strip().lower()


@dataclass(frozen=True)
class ReferenceReport:
    """Aggregate extraction and validation result for a References section."""

    references: tuple[Reference, ...]
    diagnostics: tuple[Diagnostic, ...]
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


def validate_type(value: str) -> bool:
    """Return True when a reference type is in the schema enum."""

    return value.strip().lower() in REFERENCE_TYPES


def validate_priority(value: str) -> bool:
    """Return True when a reference priority is critical, recommended, or optional."""

    return value.strip().lower() in PRIORITIES


def validate_date(value: str) -> bool:
    """Return True when a value is a valid YYYY-MM-DD calendar date."""

    text = value.strip()
    if not DATE_RE.match(text):
        return False
    try:
        date.fromisoformat(text)
    except ValueError:
        return False
    return True


def validate_url(url: str) -> bool:
    """Return True when a URL is a valid HTTP or HTTPS URL with a host."""

    if not url or url != url.strip() or any(ch.isspace() for ch in url):
        return False
    try:
        parsed = urlparse(url)
    except ValueError:
        return False
    if parsed.scheme.lower() not in {"http", "https"}:
        return False
    if not parsed.netloc or not parsed.hostname:
        return False
    if not HOST_RE.match(parsed.hostname) and ":" not in parsed.hostname:
        return False
    try:
        port = parsed.port
    except ValueError:
        return False
    if port is not None and not 0 < port <= 65535:
        return False
    return True


def check_https(url: str) -> bool:
    """Return True when a URL uses the HTTPS scheme."""

    return url.strip().lower().startswith("https://")


def check_secrets(url: str) -> bool:
    """Return True when a URL contains no credentials or secret query values."""

    if not url:
        return True
    try:
        parsed = urlparse(url.strip())
    except ValueError:
        return False
    if parsed.username is not None or parsed.password is not None:
        return False
    if "@" in parsed.netloc:
        return False
    for key, _ in parse_qsl(parsed.query, keep_blank_values=True):
        lowered = key.strip().lower()
        if lowered in SECRET_QUERY_KEYS or SECRET_KEY_RE.search(lowered):
            return False
    if parsed.fragment and "=" in parsed.fragment:
        for key, _ in parse_qsl(parsed.fragment, keep_blank_values=True):
            lowered = key.strip().lower()
            if lowered in SECRET_QUERY_KEYS or SECRET_KEY_RE.search(lowered):
                return False
    return True


def check_descriptive(text: str) -> bool:
    """Return True when link text is specific and not a generic placeholder."""

    cleaned = text.strip()
    if len(cleaned) < 3:
        return False
    normalized = cleaned.lower().strip(" .,:;!?-")
    if normalized in BAD_TEXT:
        return False
    if not any(ch.isalnum() for ch in cleaned):
        return False
    if cleaned.lower().startswith(("http://", "https://")):
        return False
    return True


def validate_format(ref: str | Reference) -> bool:
    """Return True when a reference uses valid Markdown link or record syntax."""

    if isinstance(ref, Reference):
        return bool(ref.title.strip()) and (bool(ref.url.strip()) or ref.type == "module-ref")
    text = ref.strip()
    if text.startswith(("- ", "* ", "+ ")):
        text = text[2:].strip()
    match = LINK_RE.match(text)
    if not match:
        return False
    return bool(match.group("title").strip()) and bool(match.group("url").strip())


def _is_relative_link(url: str) -> bool:
    text = url.strip()
    if not text:
        return False
    if text.startswith(("./", "../", "/", "#")):
        return True
    if "://" in text or ":" in text or any(ch.isspace() for ch in text):
        return False
    return bool(RELATIVE_RE.match(text))


def _split_list(value: str) -> tuple[str, ...]:
    if not value.strip():
        return ()
    return tuple(item.strip() for item in re.split(r"[,;]", value) if item.strip())


def _parse_bool(value: str) -> bool | None:
    lowered = value.strip().lower()
    if lowered in {"yes", "true", "1", "y"}:
        return True
    if lowered in {"no", "false", "0", "n"}:
        return False
    return None


def _split_cells(line: str) -> list[str]:
    return [cell.strip() for cell in line.strip().strip("|").split("|")]


def _is_separator(line: str) -> bool:
    return bool(re.match(r"^\s*\|?\s*:?-{3,}:?\s*\|", line))


def parse_reference(
    text: str,
    line: int = 0,
    source: str = "list",
    category: str = "",
) -> Reference | None:
    """Parse one Markdown link bullet or raw link into a Reference record."""

    body = text.strip()
    if body.startswith(("- ", "* ", "+ ")):
        body = body[2:].strip()
    match = LINK_RE.match(body)
    if not match:
        return None
    title = match.group("title").strip()
    url = match.group("url").strip()
    rest = match.group("rest")
    description = ""
    if rest.startswith(" - "):
        description = rest[3:].strip()
    elif rest.startswith("- "):
        description = rest[2:].strip()
    elif rest.strip():
        description = rest.strip().lstrip("#").strip()
    default_type = "internal" if _is_relative_link(url) else "documentation"
    inferred = CATEGORY_TYPES.get(category.strip().lower())
    if _is_relative_link(url):
        ref_type = "internal"
    elif inferred:
        ref_type = inferred
    else:
        ref_type = default_type
    return Reference(
        title=title,
        url=url,
        type=ref_type,
        description=description,
        category=category.strip(),
        raw=text.strip(),
        source=source,
        line=line,
    )
```

```python
def _apply_detail(ref: Reference, detail: str, line: int = 0) -> Reference:
    """Apply one nested metadata line to a Reference record."""

    text = detail.strip()
    if text.startswith(("- ", "* ", "+ ")):
        text = text[2:].strip()
    match = DETAIL_RE.match(text)
    if not match:
        return replace(
            ref,
            field_issues=ref.field_issues + (
                ("error", "E_METADATA_FORMAT", f"Expected key: value metadata, got {text!r}"),
            ),
        )
    key = match.group("key").strip().lower().replace("-", "_")
    value = match.group("value").strip()
    if key not in METADATA_KEYS:
        return replace(
            ref,
            field_issues=ref.field_issues + (
                ("warning", "W_UNKNOWN_FIELD", f"Unknown reference metadata field: {key!r}"),
            ),
        )
    if key == "type":
        return replace(ref, type=value.lower())
    if key == "description":
        return replace(ref, description=value)
    if key == "author":
        return replace(ref, author=value)
    if key == "version":
        return replace(ref, version=value)
    if key == "last_verified":
        return replace(ref, last_verified=value)
    if key == "citation":
        return replace(ref, citation=value)
    if key == "module_ref":
        return replace(ref, module_ref=value)
    if key == "tags":
        return replace(ref, tags=ref.tags + _split_list(value))
    if key == "required":
        flag = _parse_bool(value)
        if flag is None:
            return replace(
                ref,
                field_issues=ref.field_issues + (
                    ("error", "E_BOOLEAN", f"Invalid boolean value for required: {value!r}"),
                ),
            )
        return replace(ref, required=flag)
    if key == "priority":
        return replace(ref, priority=value.lower())
    if key == "category":
        return replace(ref, category=value)
    return ref


def _reference_from_record(record: Mapping[str, str], line: int) -> Reference:
    """Build a Reference from one normalized Markdown table row."""

    title = (record.get("title") or record.get("name") or "").strip().strip("`")
    url = (record.get("url") or record.get("link") or "").strip().strip("<>")
    if url in {"-", "—", "none"}:
        url = ""
    raw_type = (record.get("type") or "").strip().lower()
    module_ref = (record.get("module_ref") or record.get("module ref") or "").strip().strip("`")
    if not raw_type:
        if module_ref:
            raw_type = "module-ref"
        elif url and _is_relative_link(url):
            raw_type = "internal"
        else:
            raw_type = "documentation"
    description = (record.get("description") or record.get("reason") or "").strip()
    last_verified = (record.get("last_verified") or record.get("last verified") or record.get("verified") or "").strip()
    author = (record.get("author") or "").strip()
    version = (record.get("version") or "").strip()
    citation = (record.get("citation") or "").strip()
    tags = _split_list(record.get("tags", ""))
    raw_required = (record.get("required") or "").strip()
    required = False
    issues: list[tuple[str, str, str]] = []
    if raw_required:
        flag = _parse_bool(raw_required)
        if flag is None:
            issues.append(("error", "E_BOOLEAN", f"Invalid boolean value for required: {raw_required!r}"))
        else:
            required = flag
    priority = (record.get("priority") or "recommended").strip().lower()
    category = (record.get("category") or "").strip()
    known_headers = {
        "title", "name", "url", "link", "type", "module_ref", "module ref",
        "description", "reason", "last_verified", "last verified", "verified",
        "author", "version", "citation", "tags", "required", "priority", "category",
    }
    for header in record:
        if header not in known_headers:
            issues.append(("warning", "W_UNKNOWN_COLUMN", f"Unknown reference table column: {header!r}", line))
    return Reference(
        title=title,
        url=url,
        type=raw_type,
        description=description,
        author=author,
        version=version,
        last_verified=last_verified,
        citation=citation,
        module_ref=module_ref,
        tags=tags,
        required=required,
        priority=priority,
        category=category,
        raw="|".join(record.values()),
        source="table",
        line=line,
        field_issues=tuple(issues),
    )


def parse_references(body: str, start_line: int = 1) -> list[Reference]:
    """Parse a References section body into ordered Reference records."""

    lines = body.splitlines()
    refs: list[Reference] = []
    in_fence = False
    current: int | None = None
    category = ""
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
                refs.append(_reference_from_record(record, start_line + index))
                current = len(refs) - 1
                index += 1
            continue
        heading = SUBHEADING.match(raw)
        if heading:
            category = heading.group(1).strip()
            current = None
            index += 1
            continue
        if stripped.startswith("#"):
            index += 1
            continue
        bullet = BULLET_RE.match(raw)
        if bullet:
            indent = len(bullet.group("indent").expandtabs(2))
            body_text = bullet.group("body").strip()
            if indent == 0:
                if body_text.startswith("["):
                    ref = parse_reference(body_text, lineno, "list", category)
                    if ref is None:
                        ref = Reference(
                            title="",
                            url="",
                            type="documentation",
                            category=category,
                            raw=body_text,
                            source="list",
                            line=lineno,
                            field_issues=(
                                ("error", "E_FORMAT", f"Invalid reference format: {body_text!r}"),
                            ),
                        )
                    refs.append(ref)
                    current = len(refs) - 1
            elif current is not None:
                refs[current] = _apply_detail(refs[current], body_text, lineno)
            index += 1
            continue
        if current is not None and raw[:1] in {" ", "\t"}:
            refs[current] = _apply_detail(refs[current], stripped, lineno)
        index += 1
    return refs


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


def extract_references(content: str) -> list[Reference]:
    """Extract reference declarations from the References section."""

    section_lines, found = _locate_section(content)
    if not found or not section_lines:
        return []
    start = section_lines[0][0]
    body = "\n".join(line for _, line in section_lines)
    return parse_references(body, start_line=start)
```

```python
def _coerce(items: Iterable[str | Reference]) -> list[Reference]:
    result: list[Reference] = []
    for item in items:
        if isinstance(item, Reference):
            result.append(item)
        elif isinstance(item, str):
            parsed = parse_reference(item)
            if parsed is not None:
                result.append(parsed)
            else:
                result.append(
                    Reference(
                        title="",
                        url="",
                        raw=item,
                        source="string",
                        field_issues=(("error", "E_FORMAT", f"Invalid reference format: {item!r}"),),
                    )
                )
    return result


def _ref_key(ref: Reference) -> str:
    return ref.identifier


def check_duplicates(refs: Iterable[str | Reference]) -> list[str]:
    """Return duplicate URLs, module references, or titles in first-repeat order."""

    seen: set[str] = set()
    duplicates: list[str] = []
    for ref in _coerce(refs):
        key = _ref_key(ref)
        display = ref.url.strip() or ref.module_ref.strip() or ref.title.strip()
        if key in seen and display not in duplicates:
            duplicates.append(display)
        seen.add(key)
    return duplicates


def _validate_one(ref: Reference) -> list[Diagnostic]:
    diagnostics: list[Diagnostic] = []
    for severity, code, message in ref.field_issues:
        diagnostics.append(Diagnostic(severity, code, message, ref.line))
    title = ref.title.strip()
    if not title:
        diagnostics.append(Diagnostic("error", "E_TITLE", "Reference title is required", ref.line))
    else:
        if len(title) > 512:
            diagnostics.append(
                Diagnostic("error", "E_TITLE_LENGTH", "Reference title exceeds 512 characters", ref.line)
            )
        if not check_descriptive(title):
            diagnostics.append(
                Diagnostic(
                    "error",
                    "E_NON_DESCRIPTIVE",
                    f"Reference title is not descriptive: {title!r}",
                    ref.line,
                )
            )
    ref_type = ref.type.strip().lower()
    if not validate_type(ref_type):
        diagnostics.append(
            Diagnostic("error", "E_TYPE", f"Unknown reference type: {ref.type!r}", ref.line)
        )
    if not validate_priority(ref.priority):
        diagnostics.append(
            Diagnostic("error", "E_PRIORITY", f"Invalid reference priority: {ref.priority!r}", ref.line)
        )
    if len(ref.description) > 512:
        diagnostics.append(
            Diagnostic("error", "E_DESCRIPTION_LENGTH", "Reference description exceeds 512 characters", ref.line)
        )
    url = ref.url.strip()
    if ref.url != url or any(ch.isspace() for ch in ref.url):
        diagnostics.append(
            Diagnostic("error", "E_URL", f"Reference URL contains whitespace: {ref.url!r}", ref.line)
        )
    if url:
        if _is_relative_link(url):
            if ref_type not in {"internal", "module-ref"}:
                diagnostics.append(
                    Diagnostic(
                        "error",
                        "E_URL",
                        f"Reference type {ref_type!r} requires an HTTP or HTTPS URL",
                        ref.line,
                    )
                )
        else:
            if not validate_url(url):
                diagnostics.append(
                    Diagnostic("error", "E_URL", f"Invalid URL: {url!r}", ref.line)
                )
            else:
                if not check_https(url):
                    diagnostics.append(
                        Diagnostic(
                            "warning",
                            "W_INSECURE_HTTP",
                            f"Prefer HTTPS over HTTP: {url}",
                            ref.line,
                        )
                    )
        if not check_secrets(url):
            diagnostics.append(
                Diagnostic(
                    "error",
                    "E_SECRET",
                    f"URL may contain credentials or a secret parameter: {url}",
                    ref.line,
                )
            )
    else:
        if ref_type not in {"internal", "module-ref"}:
            diagnostics.append(
                Diagnostic("error", "E_MISSING_URL", f"Reference {title!r} requires a URL", ref.line)
            )
        elif ref_type == "internal" and not ref.module_ref:
            diagnostics.append(
                Diagnostic(
                    "error",
                    "E_MISSING_URL",
                    f"Internal reference {title!r} requires a relative URL or module_ref",
                    ref.line,
                )
            )
    if ref.module_ref:
        if not MODULE_REF_RE.match(ref.module_ref):
            diagnostics.append(
                Diagnostic(
                    "error",
                    "E_MODULE_REF_FORMAT",
                    f"Invalid module_ref identifier: {ref.module_ref!r}",
                    ref.line,
                )
            )
        if ref_type != "module-ref":
            diagnostics.append(
                Diagnostic(
                    "warning",
                    "W_MODULE_REF_TYPE",
                    f"module_ref is intended for type module-ref, got {ref_type!r}",
                    ref.line,
                )
            )
    elif ref_type == "module-ref":
        diagnostics.append(
            Diagnostic("error", "E_MODULE_REF", "module-ref reference requires module_ref", ref.line)
        )
    if ref.last_verified and not validate_date(ref.last_verified):
        diagnostics.append(
            Diagnostic(
                "error",
                "E_DATE",
                f"Invalid last_verified date: {ref.last_verified!r}",
                ref.line,
            )
        )
    for tag in ref.tags:
        if not tag.strip():
            diagnostics.append(
                Diagnostic("warning", "W_EMPTY_TAG", "Reference tag must not be empty", ref.line)
            )
    return diagnostics


def validate_references(refs: Iterable[str | Reference]) -> list[Diagnostic]:
    """Validate reference entries and return deterministic diagnostics."""

    entries = _coerce(refs)
    diagnostics: list[Diagnostic] = []
    seen: dict[str, Reference] = {}
    for ref in entries:
        diagnostics.extend(_validate_one(ref))
        key = _ref_key(ref)
        if key in seen:
            diagnostics.append(
                Diagnostic(
                    "error",
                    "E_DUPLICATE",
                    f"Duplicate reference {ref.url or ref.module_ref or ref.title!r} "
                    f"(first declared at line {seen[key].line})",
                    ref.line,
                )
            )
        else:
            seen[key] = ref
    return diagnostics


def check_relevance(ref: Reference, topic: str) -> bool:
    """Return True when topic terms occur in a reference title, description, tags, or URL."""

    tokens = [t for t in re.split(r"[^a-z0-9]+", topic.lower()) if len(t) >= 3]
    if not tokens:
        return True
    haystack = " ".join(
        [ref.title, ref.description, ref.url, ref.module_ref, " ".join(ref.tags)]
    ).lower()
    return any(token in haystack for token in tokens)


def normalize_references(refs: Iterable[str | Reference]) -> list[Reference]:
    """Canonicalize, trim, and deduplicate references in stable order."""

    result: list[Reference] = []
    seen: set[str] = set()
    for ref in _coerce(refs):
        canonical = replace(
            ref,
            title=ref.title.strip(),
            url=ref.url.strip(),
            type=ref.type.strip().lower(),
            description=ref.description.strip(),
            author=ref.author.strip(),
            version=ref.version.strip(),
            last_verified=ref.last_verified.strip(),
            citation=ref.citation.strip(),
            module_ref=ref.module_ref.strip(),
            tags=tuple(dict.fromkeys(t.strip() for t in ref.tags if t.strip())),
            priority=ref.priority.strip().lower(),
            category=ref.category.strip(),
        )
        key = _ref_key(canonical)
        if key not in seen:
            seen.add(key)
            result.append(canonical)
    return result


def _render_reference(ref: Reference) -> list[str]:
    if ref.url:
        line = f"- [{ref.title}]({ref.url})"
    else:
        line = f"- **{ref.title}**"
    if ref.type == "module-ref" and ref.module_ref:
        line += f" (`module-ref`: `{ref.module_ref}`)"
    if ref.description:
        line += f" - {ref.description}"
    if ref.priority and ref.priority != "recommended":
        line += f" [{ref.priority}]"
    lines = [line]
    if ref.author:
        lines.append(f"  - author: {ref.author}")
    if ref.version:
        lines.append(f"  - version: {ref.version}")
    if ref.last_verified:
        lines.append(f"  - last_verified: {ref.last_verified}")
    if ref.tags:
        lines.append(f"  - tags: {', '.join(ref.tags)}")
    if ref.required:
        lines.append("  - required: yes")
    if ref.citation:
        lines.append(f"  - citation: {ref.citation}")
    return lines


def document_references(refs: Iterable[str | Reference]) -> str:
    """Render references into deterministic Markdown grouped by type."""

    items = _coerce(refs)
    lines = ["# External References", ""]
    if not items:
        lines.extend(["_No references declared._", ""])
        return "\n".join(lines)
    grouped: dict[str, list[Reference]] = {}
    for ref in items:
        grouped.setdefault(ref.type or "documentation", []).append(ref)
    for ref_type, members in grouped.items():
        lines.extend([f"## {ref_type}", ""])
        for ref in members:
            lines.extend(_render_reference(ref))
        lines.append("")
    return "\n".join(lines)


def analyze_references(content: str) -> ReferenceReport:
    """Extract and validate the References section of a module."""

    section_lines, found = _locate_section(content)
    if not found:
        return ReferenceReport(
            references=(),
            diagnostics=(
                Diagnostic(
                    "warning",
                    "MISSING_SECTION",
                    "No ## References section found; the section is optional",
                ),
            ),
            section_found=False,
        )
    entries = extract_references(content)
    diagnostics: list[Diagnostic] = []
    if not entries:
        line = section_lines[0][0] if section_lines else 0
        diagnostics.append(
            Diagnostic("error", "E_EMPTY_SECTION", "References section contains no reference entries", line)
        )
    diagnostics.extend(validate_references(entries))
    return ReferenceReport(
        references=tuple(entries),
        diagnostics=tuple(diagnostics),
        section_found=True,
    )
```

## Tests

### Input

```yaml
content: |
  ## References

  - [Python Documentation](https://docs.python.org/3/) - Official Python docs
  - [MAM Specification](https://example.com/spec) - Source format specification
```

### Expected

```yaml
valid: true
errors: []
```

```python
def test_url_secret_https_and_descriptive():
    assert validate_url("https://docs.python.org/3/")
    assert validate_url("http://example.com")
    assert not validate_url("https://")
    assert not validate_url("ftp://example.com")
    assert not validate_url("https://example.com path")
    assert not validate_url("https://example.com:99999/")
    assert check_https("https://example.com") and not check_https("http://example.com")
    assert check_secrets("https://example.com/page")
    assert not check_secrets("https://example.com?token=abc")
    assert not check_secrets("https://example.com?api_key=xyz")
    assert not check_secrets("https://user:pass@example.com/page")
    assert check_descriptive("Python Documentation")
    assert not check_descriptive("click here")
    assert not check_descriptive("here")
    assert not check_descriptive("x")
    assert validate_format("[Python Docs](https://docs.python.org/3/)")
    assert not validate_format("not a link")
    assert validate_date("2025-01-15")
    assert not validate_date("2025-13-40")
    assert validate_type("rfc") and not validate_type("bogus")
    assert validate_priority("critical") and not validate_priority("urgent")


def test_parse_extract_links_categories_and_metadata():
    sample = """## References

### Documentation
- [Python Documentation](https://docs.python.org/3/) - Official Python docs
- [MAM Specification](https://example.com/spec)  Reference specification
  - type: specification
  - priority: critical
  - last_verified: 2025-01-15
  - tags: mam, spec
  - required: yes

### Standards
- [RFC 7519](https://datatracker.ietf.org/doc/html/rfc7519) - JSON Web Token specification
- [mam-utils module](mam-utils) - Utility functions
  - type: module-ref
  - module_ref: mam-utils
  - priority: critical

| Title | URL | Type | Description | Last Verified |
|-------|-----|------|-------------|---------------|
| Python asyncio docs | https://docs.python.org/3/library/asyncio.html | documentation | Async runtime | 2025-01-15 |
| Internal guide | ./guide.md | internal | Local guide | 2025-01-10 |
"""
    refs = extract_references(sample)
    assert len(refs) == 6
    assert refs[0].title == "Python Documentation"
    assert refs[0].type == "documentation"
    assert refs[0].description == "Official Python docs"
    spec = refs[1]
    assert spec.type == "specification"
    assert spec.priority == "critical"
    assert spec.last_verified == "2025-01-15"
    assert spec.tags == ("mam", "spec")
    assert spec.required is True
    assert refs[2].type == "standard"
    module_ref = refs[3]
    assert module_ref.type == "module-ref"
    assert module_ref.module_ref == "mam-utils"
    assert module_ref.url == "mam-utils"
    table_ref = refs[4]
    assert table_ref.type == "documentation"
    assert table_ref.last_verified == "2025-01-15"
    assert table_ref.source == "table"
    assert refs[5].type == "internal"
    report = analyze_references(sample)
    assert report.valid, [d.format() for d in report.errors]
    assert report.references == tuple(refs)


def test_validation_errors_duplicates_and_secrets():
    sample = """## References

- [Click here](http://example.com/a?token=abc) - bad link
- [Broken](https://)
- [Bad Type](https://example.com/b)
  - type: blog
  - priority: urgent
  - last_verified: 2025-99-99
  - module_ref: Bad_Ref
  - unknown_field: value
- [Duplicate One](https://example.com/dup)
- [Duplicate Two](https://example.com/dup)
- [mam-utils](mam-utils)
  - type: module-ref

| Title | URL | Type |
|-------|-----|------|
| Missing URL | | documentation |
"""
    report = analyze_references(sample)
    codes = {d.code for d in report.errors}
    assert not report.valid
    assert {"E_NON_DESCRIPTIVE", "E_SECRET", "E_URL", "E_TYPE", "E_PRIORITY",
            "E_DATE", "E_MODULE_REF_FORMAT", "E_DUPLICATE", "E_MODULE_REF",
            "E_MISSING_URL"} <= codes
    warnings = {d.code for d in report.warnings}
    assert "W_INSECURE_HTTP" in warnings
    assert "W_UNKNOWN_FIELD" in warnings
    assert "W_MODULE_REF_TYPE" in warnings
    assert check_duplicates(["[A](https://example.com/x)", "[B](https://example.com/x)"]) == [
        "https://example.com/x"
    ]
    assert check_duplicates(["[Python](https://docs.python.org/3/)"]) == []
    assert validate_references(["not a link"])[0].code == "E_FORMAT"
    assert validate_references(["[Python Docs](https://docs.python.org/3/)"]) == []
    malformed = analyze_references("## References\n\n- [Broken link\n")
    assert not malformed.valid
    empty = analyze_references("## References\n\n")
    assert not empty.valid and empty.errors[0].code == "E_EMPTY_SECTION"
    missing = analyze_references("## Purpose\n\nNo references.\n")
    assert missing.valid and not missing.section_found
    assert missing.diagnostics[0].code == "MISSING_SECTION"


def test_normalize_document_relevance_and_fenced_content():
    fence = "`" * 3
    sample = (
        "## References\n\n"
        "- [Python Documentation](https://docs.python.org/3/) - Official Python docs\n"
        "  - priority: critical\n"
        "  - tags: python, docs\n"
        "- [Python Documentation Copy](https://docs.python.org/3/) - Duplicate URL\n"
        "- [mam-utils module](mam-utils) - Utility functions\n"
        "  - type: module-ref\n"
        "  - module_ref: mam-utils\n\n"
        f"{fence}markdown\n"
        "- [Ignored Example](https://example.com/ignored)\n"
        f"{fence}\n"
    )
    refs = extract_references(sample)
    assert len(refs) == 3
    normalized = normalize_references(refs)
    assert len(normalized) == 2
    assert normalized[0].priority == "critical"
    assert normalized[0].tags == ("python", "docs")
    docs = document_references(normalized)
    assert "External References" in docs
    assert "## documentation" in docs and "## module-ref" in docs
    assert "[Python Documentation](https://docs.python.org/3/)" in docs
    assert "module-ref`: `mam-utils`" in docs
    assert check_relevance(normalized[0], "python")
    assert not check_relevance(normalized[0], "cooking")
    assert document_references([]).find("No references declared") >= 0
    report = analyze_references(sample)
    assert not report.valid and any(d.code == "E_DUPLICATE" for d in report.errors)


if __name__ == "__main__":
    tests = sorted(
        (name, obj)
        for name, obj in globals().items()
        if name.startswith("test_") and callable(obj)
    )
    for name, fn in tests:
        fn()
        print("PASS", name)
    print(f"{len(tests)} reference tests passed")
```

## Examples

### Official documentation

```markdown
## References

- [Python Documentation](https://docs.python.org/3/) - Official Python docs
- [FastAPI Documentation](https://fastapi.tiangolo.com/) - FastAPI framework
- [SQLAlchemy Documentation](https://docs.sqlalchemy.org/) - SQLAlchemy ORM
```

### Categorized references

```markdown
## References

### Documentation
- [Official Docs](https://docs.example.com) - Official documentation
- [API Reference](https://api.example.com) - API reference

### Standards
- [RFC 7519 - JWT](https://datatracker.ietf.org/doc/html/rfc7519) - JSON Web Token specification
- [RFC 6749 - OAuth](https://datatracker.ietf.org/doc/html/rfc6749) - OAuth 2.0 framework

### Tutorials
- [Getting Started](https://example.com/getting-started) - Introductory guide
- [Advanced Usage](https://example.com/advanced) - Advanced topics
```

### Nested metadata

```markdown
## References

- [Python asyncio documentation](https://docs.python.org/3/library/asyncio.html) - Async runtime reference
  - type: documentation
  - priority: critical
  - last_verified: 2025-01-15
  - tags: python, asyncio
  - required: yes
- [mam-utils module](mam-utils) - Utility functions used by this module
  - type: module-ref
  - module_ref: mam-utils
  - priority: critical
```

### Structured table form

```markdown
## References

| Title | URL | Type | Description | Last Verified |
|-------|-----|------|-------------|---------------|
| Python asyncio documentation | https://docs.python.org/3/library/asyncio.html | documentation | Core async runtime | 2025-01-15 |
| RFC 7231 HTTP Semantics | https://tools.ietf.org/html/rfc7231 | rfc | HTTP method semantics | 2025-01-15 |
| mam-utils module | | module-ref | Utility helpers | 2025-01-15 |
```

### Invalid links and secrets

```markdown
## References

- [Click here](http://example.com/page?token=abc) - Generic text and secret query
- [Broken](https://) - Missing host
```

The analyzer emits `E_NON_DESCRIPTIVE`, `E_SECRET`, `E_URL`, and
`W_INSECURE_HTTP` for these entries.

### Programmatic use

```python
sample = "## References\n\n- [Python Documentation](https://docs.python.org/3/) - Docs\n"
report = analyze_references(sample)
print([(r.title, r.type, r.priority) for r in report.references])
print(report.valid)
```

## Conformance

| Level | Required Behavior | Reference Evidence | Status |
|-------|-------------------|--------------------|--------|
| Basic | Parse link bullets, descriptions, categories, nested metadata, and tables | test_parse_extract_links_categories_and_metadata | Required |
| Standard | Reject invalid URLs, secrets, generic titles, duplicates, bad types and dates | test_validation_errors_duplicates_and_secrets | Required |
| Strict | Warn on HTTP links, unknown fields, and module reference type mismatches | validate_references | Required |
| Extended | Normalize duplicates, render grouped documentation, check relevance, ignore fences | test_normalize_document_relevance_and_fenced_content | Required |

## Failure Modes

| Failure | Cause | Detection | Recovery |
|---------|-------|-----------|----------|
| Invalid URL | Missing host, whitespace, or unsupported scheme | `E_URL` diagnostic | Use an absolute `https://` URL with a valid host |
| URL secret | Embedded credentials or secret query parameter | `E_SECRET` diagnostic | Remove credentials, tokens, keys, and secret query values |
| Insecure link | URL uses HTTP instead of HTTPS | `W_INSECURE_HTTP` warning | Switch to HTTPS when the destination supports it |
| Generic title | Link text is `click here`, `here`, `link`, or `website` | `E_NON_DESCRIPTIVE` diagnostic | Describe the destination with a specific title |
| Duplicate link | Same URL or module reference appears twice | `E_DUPLICATE` diagnostic | Keep one entry and merge metadata |
| Unknown type | Type outside the documented enum | `E_TYPE` diagnostic | Use documentation, rfc, standard, tutorial, module-ref, or another enum value |
| Invalid priority | Priority is not critical, recommended, or optional | `E_PRIORITY` diagnostic | Use a documented priority value |
| Invalid date | Date is not a real YYYY-MM-DD calendar date | `E_DATE` diagnostic | Correct the year, month, and day |
| Missing URL | External reference has no URL | `E_MISSING_URL` diagnostic | Add an HTTP or HTTPS URL |
| Missing module ref | Type is module-ref without module_ref | `E_MODULE_REF` diagnostic | Add a lowercase hyphenated module_ref identifier |
| Malformed metadata | Nested bullet is not `key: value` | `E_METADATA_FORMAT` diagnostic | Use supported metadata keys with values |
| Empty section | Heading present with no reference entries | `E_EMPTY_SECTION` diagnostic | Add references or remove the empty section |

## Quick Reference

| Item | Syntax or Value | Notes |
|------|-----------------|-------|
| Link bullet | `- [Title](https://url) - Description` | Description is optional but recommended |
| Categorized heading | `### Standards` | Infers type for HTTP links; relative links remain internal |
| Nested metadata | `  - type: rfc` | Indented bullet under the reference |
| Table columns | Title, URL, Type, Description, Last Verified | Author, Version, Priority, Tags, Module Ref accepted |
| External types | documentation, api-reference, standard, rfc, paper, book, tutorial | Require HTTP or HTTPS URL |
| Additional types | blog-post, video, source-code, specification, internal, module-ref | module-ref requires module_ref |
| Priorities | critical, recommended, optional | Default is recommended |
| Date format | `YYYY-MM-DD` | Must be a valid calendar date |
| Module reference | `module_ref: mam-utils` | Pattern `^[a-z][a-z0-9-]{0,63}$` |
| Secret query keys | token, key, api_key, secret, password, auth, signature | Rejected by `E_SECRET` |
| Key diagnostic codes | E_URL, E_SECRET, E_NON_DESCRIPTIVE, E_DUPLICATE, E_DATE | Stable codes with line numbers |

## Related Modules

- [Purpose](./purpose.mam): Module objective and knowledge context.
- [Dependencies](./dependencies.mam): External package dependencies.
- [Tests](./tests.mam): Validation test conventions for reference checks.
- [Examples](./examples.mam): Usage examples and expected behavior.
- [Python](./python.mam): Python implementation blocks and imports.
- [Permissions](./permissions.mam): Security grants for link and data access.

## References

- [MAM Specification](../SPEC.md): Canonical source format and section ordering.
- [References Section Reference](./references.md): Detailed syntax, examples, and FAQ.
- [References JSON Schema](../schema/sections/references.schema.json): Structured section schema.
- [Section Grammar](../grammar/section-grammar.bnf): Shared section content grammar.
- [Python urllib.parse](https://docs.python.org/3/library/urllib.parse.html): URL parsing standard library reference.
- [Markdown Links](https://www.markdownguide.org/basic-syntax/#links): Markdown link syntax guide.
