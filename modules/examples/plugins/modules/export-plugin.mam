---
# MAM Metadata
id: export-plugin
name: Export Plugin
version: 2.0.0
type: plugin

author: MAM Examples

description: >
  Registers HTML, PDF-style, and DOCX-style export formats with content
  negotiation, deterministic structured rendering, checksum generation,
  document validation, secret scanning, and write permission enforcement.

license: MIT

runtime:
  language: typescript
  version: ">=5.0"

tags:
  - plugin
  - export
  - html
  - pdf
  - docx
  - example

dependencies: []

capabilities:
  - export-html
  - export-pdf
  - export-docx

permissions:
  filesystem:
    - write
---

# Export Plugin

## Purpose

Parsed MAM modules are portable documents, not files tied to one output format.
This plugin registers export formats and renders validated module documents to
deterministic outputs: an HTML document string, a PDF-style structured layout
serialized as canonical JSON, and a DOCX-style word-processing model serialized
as canonical JSON. No binary libraries, compression, zip archives, or network
calls are involved; every output is a pure string with a SHA-256 checksum.

The format registry records each format's name, file extension, media type, and
renderer. Content negotiation parses an HTTP-style `Accept` header and selects
the best registered format by quality value, specificity, and deterministic
name order. Exports require the declared `filesystem.write` permission grant;
missing grants raise `permission_denied` before any rendering occurs.

Documents are validated before export. Structural checks reject malformed
documents and credential patterns are rejected so secrets never reach exported
output. Unknown options and unsafe filenames are rejected with structured errors.
The reference implementation uses only the Python 3.12 standard library and has
no external side effects.

## Inputs

| Name | Type | Required | Default | Description |
|------|------|----------|---------|-------------|
| document | object | Yes | - | Module document with `id`, `title`, optional `version`, `sections`, `metadata` |
| accept | string | No | `*/*` | Accept header used by content negotiation |
| grants | list | No | `[]` | Permission tokens held by the caller |
| options | object | No | `{}` | Format-specific rendering options |
| filename | string | No | derived | Output filename ending with the format extension |
| format_name | string | Yes | - | Registered format for registration, lookup, or export |
| extension | string | Yes | - | File extension such as `.html` for format registration |
| media_type | string | Yes | - | Media type such as `text/html` for format registration |
| renderer | callable | Yes | - | Function `(document, options) -> (output, details)` |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| validation | object | `valid`, `diagnostics`, `section_count`, `character_count`, `title` |
| negotiation | object | Selected `format`, `media_type`, `extension`, `quality`, `matched` |
| export | object | `format`, `filename`, `output`, `checksum`, `size_bytes`, `diagnostics` |
| details | object | Format-specific structured payload or anchor metadata |
| status | string | `registered` after successful format registration |
| formats | list | Registered format descriptors sorted by name |

Diagnostics contain `code`, `severity`, `message`, `path`, and `line`.
Errors raised by the plugin are `ExportPluginError` instances carrying `code`,
`message`, `field`, and `details`; `to_dict()` returns a plain dictionary.

## Capabilities

### export-html

Render a validated module document to a complete HTML5 string with escaped
title, metadata tags, optional table of contents, escaped section headings and
paragraphs, and deterministic section anchors. Options control theme, language,
table-of-contents inclusion, and filename.

### export-pdf

Render a validated module document to a PDF-style structured layout containing
page size, wrapped text lines, pagination, table-of-contents page numbers, and
document metadata. The layout is serialized as canonical JSON with sorted keys
and compact separators so identical inputs produce identical bytes.

### export-docx

Render a validated module document to a DOCX-style structured document model
containing content type, core properties, body blocks with heading styles and
anchors, paragraph runs, and optional table-of-contents entries. The model is
serialized as canonical JSON with a deterministic checksum.

## Format Registry and Negotiation

`ExportRegistry` starts with built-in `html`, `pdf`, and `docx` formats. Custom
formats may be registered with a callable renderer and explicit extension and
media type. Format names match `^[a-z][a-z0-9-]*$`, extensions match
`^\.[a-z0-9]+$`, and media types match `^[a-z0-9][a-z0-9!#$&^_.+-]*/...$`.
Registration rejects duplicate names and invalid descriptors without changing
the registry. Listing returns sorted defensive copies.

Content negotiation accepts media ranges with optional `q` parameters. Exact
matches have specificity 3, `type/*` ranges have specificity 2, and `*/*` has
specificity 1. Invalid entries are ignored. Each format takes its best matching
range, then the winner is selected by highest quality, highest specificity, and
finally alphabetical format name. If no range accepts any registered format,
negotiation raises `not_acceptable` with the attempted header in details.

## Structured Output Model

HTML output is a single UTF-8 string beginning with `<!DOCTYPE html>` and
ending with `</html>`. Title, attributes, headings, and paragraphs are escaped
with `html.escape`. Paragraphs split on blank lines and join internal newlines
with spaces. Section anchors are deterministic lowercase slugs with numeric
suffixes for duplicates.

PDF-style output has schema `mam.export.pdf-style.v1` and fields `title`,
`module`, `page_size`, `page_count`, `pages`, `toc`, and `metadata`. Text wraps
using `textwrap.wrap` with hyphens disabled and deterministic line width; pages
slice the flattened line list by `lines_per_page`. Table-of-contents entries
record the one-based page containing each section heading.

DOCX-style output has schema `mam.export.docx-style.v1` and fields
`content_type`, `core_properties`, `include_toc`, `toc`, `sections`, `body`,
and `metadata`. Body blocks are ordered dictionaries with `type` values
`heading`, `paragraph`, or `toc`; heading blocks carry level, style, text, and
anchor; paragraph blocks carry style, text, and a single run.

## Permission and Security Model

The plugin declares `filesystem: write`, represented as the grant token
`filesystem.write`. A caller may pass a list of grants, a single token, or a
context mapping with a `grants` key. `filesystem.*` and `*` wildcards satisfy
the requirement. Export functions check the grant before validation and
rendering, raising `permission_denied` when it is absent or `invalid_grants`
when the collection is malformed.

Document validation rejects non-object documents, missing or invalid `id`,
`title`, `version`, or `metadata`, missing sections, non-string section fields,
control characters, oversized documents, and credential patterns in titles,
headings, content, and metadata values. Secret diagnostics report paths and
line numbers without echoing the matched value. No exported output contains the
detected credential because export refuses invalid documents.

## Rules

- Only documents that pass `validate_document` can be exported; a failed
  validation raises `invalid_document` with all diagnostics attached.
- Document `id` matches `^[a-z0-9][a-z0-9._-]*$`; `title` is 1 to 200 printable
  characters; `version`, when present, is `MAJOR.MINOR.PATCH`.
- Sections must be a non-empty list of objects with non-empty printable
  `heading` strings up to 120 characters and string `content`.
- Duplicate section headings are warnings, not errors; slugs receive numeric
  suffixes to stay unique and deterministic.
- Documents whose title, headings, content, and metadata exceed 200,000
  characters are rejected with `document_too_large`.
- Unknown option keys raise `unknown_option`; wrong option types or values
  raise `invalid_options`. Options never mutate the caller's mapping.
- Filenames must match `^[A-Za-z0-9][A-Za-z0-9._-]*$`, be at most 120
  characters, contain no path separators or `..`, and end with the format
  extension. Default filenames derive from the document id.
- Export order is format resolution, permission check, document validation,
  option validation, filename resolution, rendering, and checksumming.
- Checksums are `sha256:` followed by the hex digest of the UTF-8 output bytes;
  `size_bytes` is the UTF-8 byte length of `output`.
- Canonical JSON uses sorted keys, compact separators, and literal Unicode.
- Rendering is deterministic and pure: no filesystem writes occur even though
  the write capability is declared and permission-checked.
- No capability performs network access, process creation, clock reads, random
  draws, or environment inspection.

## Workflow

```mermaid
flowchart TD
    A[Accept header] --> B[negotiate_format]
    B --> C{matching format with q above zero}
    C -->|no| X[raise not_acceptable]
    C -->|yes| D[export_document or format function]
    D --> E[lookup format in registry]
    E --> F{format registered}
    F -->|no| Y[raise unsupported_format]
    F -->|yes| G{filesystem.write granted}
    G -->|no| Z[raise permission_denied]
    G -->|yes| H[validate_document]
    H --> I{valid without error diagnostics}
    I -->|no| W[raise invalid_document with diagnostics]
    I -->|yes| J[validate options and resolve filename]
    J --> K[render HTML or PDF-style or DOCX-style]
    K --> L[hash UTF-8 output with SHA-256]
    L --> M[return export result with checksum and details]
```

## Python

```python
from __future__ import annotations

import hashlib
import html
import json
import re
import textwrap
from dataclasses import dataclass
from typing import Any, Callable, Dict, Iterable, List, Mapping, Optional, Sequence, Tuple

PLUGIN_ID = "export-plugin"
PLUGIN_CAPABILITIES = ("export-html", "export-pdf", "export-docx")
WRITE_PERMISSION = "filesystem.write"
PDF_SCHEMA = "mam.export.pdf-style.v1"
DOCX_SCHEMA = "mam.export.docx-style.v1"
DOCX_MEDIA_TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
MAX_DOCUMENT_CHARS = 200000
MAX_FILENAME_CHARS = 120

FORMAT_NAME_RE = re.compile(r"^[a-z][a-z0-9-]*$")
EXTENSION_RE = re.compile(r"^\.[a-z0-9]+$")
MEDIA_TYPE_RE = re.compile(r"^[a-z0-9][a-z0-9!#$&^_.+-]*/[a-z0-9][a-z0-9!#$&^_.+-]*$")
MODULE_ID_RE = re.compile(r"^[a-z0-9][a-z0-9._-]*$")
VERSION_RE = re.compile(r"^\d+\.\d+\.\d+$")
FILENAME_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]*$")
ACCEPT_RE = re.compile(r"^[a-z0-9*][a-z0-9!#$&^_.+-]*/[a-z0-9*][a-z0-9!#$&^_.+-]*$")
SECRET_PATTERNS = (
    re.compile(r"(?i)\b(?:password|passwd|pwd|api[_-]?key|secret|token|auth)\b\s*[:=]\s*['\"]?[A-Za-z0-9_\-./+]{8,}['\"]?"),
    re.compile(r"(?i)\bbearer\s+[A-Za-z0-9._\-]{16,}"),
    re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----"),
    re.compile(r"\bAKIA[0-9A-Z]{16}\b"),
    re.compile(r"\bsk-[A-Za-z0-9]{20,}\b"),
)

DEFAULT_OPTIONS: Dict[str, Dict[str, Any]] = {
    "html": {"theme": "light", "include_toc": False, "lang": "en", "filename": None},
    "pdf": {"page_size": "A4", "lines_per_page": 45, "wrap": 80, "filename": None},
    "docx": {"include_toc": False, "orientation": "portrait", "creator": "MAM Export Plugin", "filename": None},
}
ALLOWED_OPTIONS: Dict[str, set[str]] = {
    name: set(values) for name, values in DEFAULT_OPTIONS.items()
}


class ExportPluginError(ValueError):
    """Structured export plugin error with stable code and details."""

    def __init__(self, code: str, message: str, *, field: Optional[str] = None,
                 details: Optional[Dict[str, Any]] = None) -> None:
        self.code, self.message, self.field = code, message, field
        self.details = dict(details or {})
        super().__init__(f"{code}: {message}")

    def to_dict(self) -> Dict[str, Any]:
        return {"code": self.code, "message": self.message, "field": self.field,
                "details": dict(self.details)}


@dataclass(frozen=True)
class Diagnostic:
    """Validation finding with code, severity, message, path, and line."""

    code: str
    severity: str
    message: str
    path: str = ""
    line: int = 0

    def to_dict(self) -> Dict[str, Any]:
        return {"code": self.code, "severity": self.severity, "message": self.message,
                "path": self.path, "line": self.line}


def _has_control(text: str) -> bool:
    return any(ord(char) < 32 or ord(char) == 127 for char in text)


def _scan_secret_lines(text: str) -> List[int]:
    hits: List[int] = []
    for number, line in enumerate(text.splitlines() or [""], start=1):
        if any(pattern.search(line) for pattern in SECRET_PATTERNS):
            hits.append(number)
    return hits


def normalize_grants(grants: Any) -> Tuple[str, ...]:
    """Normalize a grant collection, token string, or context mapping."""
    if grants is None:
        return ()
    if isinstance(grants, Mapping):
        grants = grants.get("grants", ())
    if isinstance(grants, str):
        grants = [grants]
    if isinstance(grants, (bytes, bytearray)) or not isinstance(grants, (list, tuple, set, frozenset)):
        raise ExportPluginError("invalid_grants", "grants must be a token or collection of tokens", field="grants")
    tokens: List[str] = []
    for token in grants:
        if not isinstance(token, str) or not token.strip():
            raise ExportPluginError("invalid_grants", "each grant must be a non-empty string", field="grants")
        tokens.append(token.strip())
    return tuple(sorted(set(tokens)))


def check_write_permission(grants: Any = (), required: str = WRITE_PERMISSION) -> bool:
    """Return True when grants include the required write token or wildcard."""
    tokens = normalize_grants(grants)
    if required in tokens or "filesystem.*" in tokens or "*" in tokens:
        return True
    return False


def validate_document(document: Any) -> Dict[str, Any]:
    """Validate a module document and scan it for credential patterns."""
    diagnostics: List[Diagnostic] = []
    if not isinstance(document, Mapping):
        diagnostics.append(Diagnostic("invalid_document", "error", "document must be an object"))
        return {"valid": False, "diagnostics": [item.to_dict() for item in diagnostics],
                "section_count": 0, "character_count": 0, "title": ""}

    doc_id = document.get("id")
    if not isinstance(doc_id, str) or not MODULE_ID_RE.fullmatch(doc_id):
        diagnostics.append(Diagnostic("invalid_field", "error",
            "id must match [a-z0-9][a-z0-9._-]*", "id"))

    title = document.get("title")
    if not isinstance(title, str) or not title.strip() or len(title) > 200 or _has_control(title):
        diagnostics.append(Diagnostic("invalid_field", "error",
            "title must be 1 to 200 printable characters", "title"))
        title = ""

    version = document.get("version", "0.0.0")
    if not isinstance(version, str) or not VERSION_RE.fullmatch(version):
        diagnostics.append(Diagnostic("invalid_field", "error",
            "version must be MAJOR.MINOR.PATCH", "version"))

    metadata = document.get("metadata", {})
    if not isinstance(metadata, Mapping):
        diagnostics.append(Diagnostic("invalid_field", "error", "metadata must be an object", "metadata"))
        metadata = {}

    sections = document.get("sections")
    character_count = len(title)
    seen_headings: Dict[str, int] = {}
    section_count = 0
    if not isinstance(sections, list) or not sections:
        diagnostics.append(Diagnostic("missing_sections", "error",
            "sections must be a non-empty list", "sections"))
        sections = []
    for index, section in enumerate(sections):
        path = f"sections[{index}]"
        if not isinstance(section, Mapping):
            diagnostics.append(Diagnostic("invalid_section", "error", "section must be an object", path))
            continue
        heading = section.get("heading")
        content = section.get("content")
        if not isinstance(heading, str) or not heading.strip() or len(heading) > 120 or _has_control(heading):
            diagnostics.append(Diagnostic("invalid_section", "error",
                "heading must be 1 to 120 printable characters", path + ".heading"))
            heading = ""
        if not isinstance(content, str) or _has_control(content.replace("\n", "").replace("\r", "")):
            diagnostics.append(Diagnostic("invalid_section", "error",
                "content must be a string without control characters", path + ".content"))
            content = ""
        section_count += 1
        character_count += len(heading) + len(content)
        if heading:
            key = heading.strip().casefold()
            if key in seen_headings:
                diagnostics.append(Diagnostic("duplicate_heading", "warning",
                    f"duplicate section heading {heading.strip()!r}", path + ".heading"))
            seen_headings[key] = index
            for line_no in _scan_secret_lines(heading):
                diagnostics.append(Diagnostic("secret_detected", "error",
                    f"credential pattern in section heading at line {line_no}", path + ".heading", line_no))
        for line_no in _scan_secret_lines(content):
            diagnostics.append(Diagnostic("secret_detected", "error",
                f"credential pattern in section content at line {line_no}", path + ".content", line_no))

    if title:
        for line_no in _scan_secret_lines(title):
            diagnostics.append(Diagnostic("secret_detected", "error",
                "credential pattern in document title", "title", line_no))
    for key, value in metadata.items():
        if not isinstance(key, str) or not key:
            diagnostics.append(Diagnostic("invalid_field", "error",
                "metadata keys must be non-empty strings", "metadata"))
            continue
        if not isinstance(value, str):
            diagnostics.append(Diagnostic("invalid_field", "error",
                f"metadata value for {key!r} must be a string", f"metadata.{key}"))
            continue
        character_count += len(key) + len(value)
        for line_no in _scan_secret_lines(value):
            diagnostics.append(Diagnostic("secret_detected", "error",
                f"credential pattern in metadata at line {line_no}", f"metadata.{key}", line_no))

    if character_count > MAX_DOCUMENT_CHARS:
        diagnostics.append(Diagnostic("document_too_large", "error",
            f"document exceeds {MAX_DOCUMENT_CHARS} characters", "sections"))
    valid = not any(item.severity == "error" for item in diagnostics)
    return {"valid": valid, "diagnostics": [item.to_dict() for item in diagnostics],
            "section_count": section_count, "character_count": character_count,
            "title": title}


def _paragraphs(content: str) -> List[str]:
    text = content.replace("\r\n", "\n").replace("\r", "\n").strip()
    if not text:
        return []
    parts = re.split(r"\n\s*\n", text)
    return [" ".join(part.split()) for part in parts if part.strip()]


def _slugify(text: str, used: set[str]) -> str:
    base = re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-") or "section"
    slug = base
    counter = 2
    while slug in used:
        slug = f"{base}-{counter}"
        counter += 1
    used.add(slug)
    return slug


def _section_views(document: Mapping[str, Any]) -> List[Dict[str, Any]]:
    used: set[str] = set()
    views: List[Dict[str, Any]] = []
    for index, section in enumerate(document.get("sections", []), start=1):
        heading = section["heading"].strip()
        views.append({"index": index, "heading": heading, "slug": _slugify(heading, used),
                      "paragraphs": _paragraphs(section["content"])})
    return views


def _render_html(document: Mapping[str, Any], options: Mapping[str, Any]) -> Tuple[str, Dict[str, Any]]:
    title = html.escape(document["title"].strip())
    module_id = html.escape(document["id"], quote=True)
    version = html.escape(str(document.get("version", "0.0.0")), quote=True)
    lang = html.escape(options["lang"], quote=True)
    theme = options["theme"]
    views = _section_views(document)
    lines = [
        "<!DOCTYPE html>",
        f'<html lang="{lang}">',
        "<head>",
        '<meta charset="utf-8">',
        f'<meta name="mam-module" content="{module_id}">',
        f'<meta name="mam-version" content="{version}">',
        f"<title>{title}</title>",
        f'<style>body{{font-family:system-ui,sans-serif;max-width:52rem;margin:2rem auto;padding:0 1rem;line-height:1.5}}'
        f'.theme-dark{{background:#111;color:#eee}}code{{font-family:ui-monospace,monospace}}</style>',
        "</head>",
        f'<body class="theme-{theme}">',
        f"<h1>{title}</h1>",
    ]
    if options["include_toc"]:
        lines.append('<nav class="toc" aria-label="Table of contents">')
        lines.append("<ul>")
        for view in views:
            lines.append(f'<li><a href="#{view["slug"]}">{html.escape(view["heading"])}</a></li>')
        lines.append("</ul>")
        lines.append("</nav>")
    paragraph_count = 0
    for view in views:
        heading = html.escape(view["heading"])
        lines.append(f'<section id="{view["slug"]}" data-section="{html.escape(view["heading"], quote=True)}">')
        lines.append(f"<h2>{heading}</h2>")
        for paragraph in view["paragraphs"]:
            lines.append(f"<p>{html.escape(paragraph)}</p>")
            paragraph_count += 1
        lines.append("</section>")
    lines.append("</body>")
    lines.append("</html>")
    output = "\n".join(lines)
    details = {"title": document["title"].strip(), "module_id": document["id"], "theme": theme,
               "paragraph_count": paragraph_count,
               "sections": [{"heading": view["heading"], "anchor": view["slug"]} for view in views]}
    return output, details


def _render_pdf(document: Mapping[str, Any], options: Mapping[str, Any]) -> Tuple[str, Dict[str, Any]]:
    title = document["title"].strip()
    version = str(document.get("version", "0.0.0"))
    width = options["wrap"]
    per_page = options["lines_per_page"]
    lines: List[str] = ["MAM Export", title, f"Module: {document['id']} v{version}", ""]
    heading_lines: List[Tuple[str, int]] = []
    views = _section_views(document)
    for position, view in enumerate(views):
        heading_lines.append((view["heading"], len(lines)))
        lines.append(f"## {view['heading']}")
        for paragraph in view["paragraphs"]:
            wrapped = textwrap.wrap(paragraph, width=width, break_long_words=True,
                                    break_on_hyphens=False, replace_whitespace=True)
            lines.extend(wrapped or [""])
            lines.append("")
        if position != len(views) - 1 and (not lines or lines[-1] != ""):
            lines.append("")
    if not lines:
        lines = [""]
    pages = [lines[start:start + per_page] for start in range(0, len(lines), per_page)]
    toc = [{"title": heading, "page": index // per_page + 1} for heading, index in heading_lines]
    payload = {
        "schema": PDF_SCHEMA,
        "title": title,
        "module": {"id": document["id"], "version": version},
        "page_size": options["page_size"],
        "page_count": len(pages),
        "pages": [{"number": number, "lines": page} for number, page in enumerate(pages, start=1)],
        "toc": toc,
        "metadata": {"producer": "MAM Export Plugin", "format": "pdf-style", "lines_per_page": per_page,
                     "wrap": width, "metadata": dict(document.get("metadata", {}))},
    }
    output = json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    details = {"structured": payload, "page_count": len(pages), "line_count": len(lines), "toc": toc}
    return output, details


def _render_docx(document: Mapping[str, Any], options: Mapping[str, Any]) -> Tuple[str, Dict[str, Any]]:
    title = document["title"].strip()
    version = str(document.get("version", "0.0.0"))
    views = _section_views(document)
    toc = [{"text": view["heading"], "anchor": view["slug"]} for view in views]
    body: List[Dict[str, Any]] = [
        {"type": "heading", "level": 1, "style": "Heading1", "text": title, "anchor": "title"}
    ]
    if options["include_toc"]:
        body.append({"type": "toc", "style": "TOCHeading", "entries": [dict(item) for item in toc]})
    sections_model = []
    for view in views:
        body.append({"type": "heading", "level": 2, "style": "Heading2",
                     "text": view["heading"], "anchor": view["slug"]})
        for paragraph in view["paragraphs"]:
            body.append({"type": "paragraph", "style": "Normal", "text": paragraph,
                         "runs": [{"text": paragraph}]})
        sections_model.append({"index": view["index"], "heading": view["heading"],
                               "anchor": view["slug"], "paragraph_count": len(view["paragraphs"])})
    payload = {
        "schema": DOCX_SCHEMA,
        "content_type": DOCX_MEDIA_TYPE,
        "core_properties": {"title": title, "creator": options["creator"], "subject": document["id"],
                            "version": version, "orientation": options["orientation"]},
        "include_toc": options["include_toc"],
        "toc": toc,
        "sections": sections_model,
        "body": body,
        "metadata": dict(document.get("metadata", {})),
    }
    output = json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    details = {"structured": payload, "block_count": len(body), "toc": [dict(item) for item in toc]}
    return output, details


@dataclass(frozen=True)
class FormatSpec:
    name: str
    extension: str
    media_type: str
    description: str
    renderer: Callable[[Mapping[str, Any], Mapping[str, Any]], Tuple[str, Dict[str, Any]]]

    def to_dict(self) -> Dict[str, Any]:
        return {"name": self.name, "extension": self.extension, "media_type": self.media_type,
                "description": self.description}


def _validate_options(format_name: str, options: Any) -> Dict[str, Any]:
    if options is None:
        options = {}
    if not isinstance(options, Mapping):
        raise ExportPluginError("invalid_options", "options must be an object", field="options")
    if format_name not in ALLOWED_OPTIONS:
        return dict(options)
    unknown = sorted(set(options) - ALLOWED_OPTIONS[format_name])
    if unknown:
        raise ExportPluginError("unknown_option", f"unknown option(s): {', '.join(unknown)}",
                                field="options", details={"unknown": unknown})
    merged = {**DEFAULT_OPTIONS[format_name], **dict(options)}
    filename = merged.get("filename")
    if filename is not None and not isinstance(filename, str):
        raise ExportPluginError("invalid_options", "filename option must be a string", field="filename")
    if format_name == "html":
        if merged["theme"] not in ("light", "dark"):
            raise ExportPluginError("invalid_options", "theme must be light or dark", field="theme")
        if not isinstance(merged["include_toc"], bool):
            raise ExportPluginError("invalid_options", "include_toc must be a boolean", field="include_toc")
        if not isinstance(merged["lang"], str) or not re.fullmatch(r"[a-z]{2}(?:-[A-Za-z0-9]{2,8})*", merged["lang"]):
            raise ExportPluginError("invalid_options", "lang must be a language tag such as en or en-US", field="lang")
    elif format_name == "pdf":
        if merged["page_size"] not in ("A4", "Letter"):
            raise ExportPluginError("invalid_options", "page_size must be A4 or Letter", field="page_size")
        for key, low, high in (("lines_per_page", 10, 60), ("wrap", 20, 120)):
            value = merged[key]
            if isinstance(value, bool) or not isinstance(value, int) or not low <= value <= high:
                raise ExportPluginError("invalid_options", f"{key} must be an integer in [{low}, {high}]", field=key)
    elif format_name == "docx":
        if not isinstance(merged["include_toc"], bool):
            raise ExportPluginError("invalid_options", "include_toc must be a boolean", field="include_toc")
        if merged["orientation"] not in ("portrait", "landscape"):
            raise ExportPluginError("invalid_options", "orientation must be portrait or landscape", field="orientation")
        creator = merged["creator"]
        if not isinstance(creator, str) or not 1 <= len(creator.strip()) <= 80 or _has_control(creator):
            raise ExportPluginError("invalid_options", "creator must be 1 to 80 printable characters", field="creator")
    return merged


class ExportRegistry:
    """Registry of export formats, negotiation, validation, and rendering."""

    def __init__(self) -> None:
        self._formats: Dict[str, FormatSpec] = {}
        self.register_format("html", _render_html, extension=".html", media_type="text/html",
                             description="HTML5 document string")
        self.register_format("pdf", _render_pdf, extension=".pdf", media_type="application/pdf",
                             description="PDF-style structured layout")
        self.register_format("docx", _render_docx, extension=".docx", media_type=DOCX_MEDIA_TYPE,
                             description="DOCX-style structured document model")

    def register_format(self, name: str, renderer: Callable[..., Tuple[str, Dict[str, Any]]], *,
                        extension: str, media_type: str, description: str = "") -> Dict[str, Any]:
        if not isinstance(name, str) or not FORMAT_NAME_RE.fullmatch(name):
            raise ExportPluginError("invalid_format", "format name must match [a-z][a-z0-9-]*", field="name")
        if name in self._formats:
            raise ExportPluginError("duplicate_format", f"format already registered: {name!r}", field="name")
        if not isinstance(extension, str) or not EXTENSION_RE.fullmatch(extension):
            raise ExportPluginError("invalid_format", "extension must match .[a-z0-9]+", field="extension")
        if not isinstance(media_type, str) or not MEDIA_TYPE_RE.fullmatch(media_type):
            raise ExportPluginError("invalid_format", "media_type must be a valid lowercase media type", field="media_type")
        if not callable(renderer):
            raise ExportPluginError("invalid_format", "renderer must be callable", field="renderer")
        if not isinstance(description, str) or _has_control(description):
            raise ExportPluginError("invalid_format", "description must be a printable string", field="description")
        if any(spec.media_type == media_type or spec.extension == extension for spec in self._formats.values()):
            raise ExportPluginError("format_conflict", "extension and media_type must be unique", field="extension")
        spec = FormatSpec(name, extension, media_type, description.strip(), renderer)
        self._formats[name] = spec
        return {"status": "registered", "format": spec.to_dict(), "registry_size": len(self._formats)}

    def get_format(self, name: str) -> FormatSpec:
        spec = self._formats.get(name)
        if spec is None:
            raise ExportPluginError("unsupported_format", f"format is not registered: {name!r}", field="format")
        return spec

    def list_formats(self) -> List[Dict[str, Any]]:
        return [self._formats[name].to_dict() for name in sorted(self._formats)]

    def negotiate(self, accept: str = "*/*") -> Dict[str, Any]:
        if not isinstance(accept, str):
            raise ExportPluginError("invalid_accept_header", "accept must be a string", field="accept")
        header = accept.strip() or "*/*"
        ranges: List[Tuple[str, float]] = []
        for part in header.split(","):
            tokens = [token.strip() for token in part.split(";") if token.strip()]
            if not tokens:
                continue
            media_range = tokens[0].lower()
            if not ACCEPT_RE.fullmatch(media_range):
                continue
            quality = 1.0
            valid = True
            for parameter in tokens[1:]:
                if parameter.lower().startswith("q="):
                    try:
                        quality = float(parameter[2:].strip())
                    except ValueError:
                        valid = False
                    if valid and not (0.0 <= quality <= 1.0):
                        valid = False
            if valid:
                ranges.append((media_range, quality))
        if not ranges:
            raise ExportPluginError("invalid_accept_header", f"no valid media ranges in {accept!r}", field="accept")
        best: Optional[Tuple[float, int, str, str, FormatSpec]] = None
        for name in sorted(self._formats):
            spec = self._formats[name]
            for media_range, quality in ranges:
                if quality <= 0.0:
                    continue
                if media_range == spec.media_type:
                    specificity = 3
                elif media_range == "*/*":
                    specificity = 1
                elif media_range.endswith("/*") and media_range.split("/")[0] == spec.media_type.split("/")[0]:
                    specificity = 2
                else:
                    continue
                candidate = (quality, specificity, spec.name, media_range, spec)
                if best is None or (-candidate[0], -candidate[1], candidate[2]) < (-best[0], -best[1], best[2]):
                    best = candidate
        if best is None:
            raise ExportPluginError("not_acceptable", f"no registered format satisfies {accept!r}",
                                    field="accept", details={"accept": accept})
        quality, specificity, name, matched, spec = best
        return {"format": spec.name, "media_type": spec.media_type, "extension": spec.extension,
                "quality": quality, "specificity": specificity, "matched": matched}

    def check_permission(self, grants: Any = ()) -> List[str]:
        tokens = normalize_grants(grants)
        if not check_write_permission(tokens):
            raise ExportPluginError("permission_denied", f"missing required permission: {WRITE_PERMISSION}",
                                    field="grants", details={"required": WRITE_PERMISSION, "granted": list(tokens)})
        return list(tokens)

    def _resolve_filename(self, document: Mapping[str, Any], spec: FormatSpec,
                          options: Mapping[str, Any], filename: Optional[str]) -> str:
        chosen = filename if filename is not None else options.get("filename")
        if chosen is None:
            chosen = document["id"].strip().lower() + spec.extension
        if (not isinstance(chosen, str) or not 1 <= len(chosen) <= MAX_FILENAME_CHARS
                or not FILENAME_RE.fullmatch(chosen) or ".." in chosen
                or not chosen.endswith(spec.extension)):
            raise ExportPluginError("invalid_filename",
                f"filename must be a safe basename of at most {MAX_FILENAME_CHARS} characters ending in {spec.extension}",
                field="filename")
        return chosen

    def export(self, format_name: str, document: Any, *, grants: Any = (),
               options: Optional[Mapping[str, Any]] = None,
               filename: Optional[str] = None) -> Dict[str, Any]:
        spec = self.get_format(format_name)
        self.check_permission(grants)
        validation = validate_document(document)
        if not validation["valid"]:
            raise ExportPluginError("invalid_document", "document failed validation",
                                    field="document", details={"diagnostics": validation["diagnostics"]})
        merged = _validate_options(format_name, options)
        resolved = self._resolve_filename(document, spec, merged, filename)
        output, extra = spec.renderer(document, merged)
        checksum = "sha256:" + hashlib.sha256(output.encode("utf-8")).hexdigest()
        result = {"format": spec.name, "media_type": spec.media_type, "extension": spec.extension,
                  "filename": resolved, "valid": True, "checksum": checksum,
                  "size_bytes": len(output.encode("utf-8")), "output": output,
                  "diagnostics": validation["diagnostics"],
                  "metadata": {"title": validation["title"], "module_id": document["id"],
                               "version": str(document.get("version", "0.0.0"))}}
        result["details"] = extra
        return result


_DEFAULT_EXPORT_REGISTRY = ExportRegistry()


def default_registry() -> ExportRegistry:
    return _DEFAULT_EXPORT_REGISTRY


def reset_default_registry() -> ExportRegistry:
    global _DEFAULT_EXPORT_REGISTRY
    _DEFAULT_EXPORT_REGISTRY = ExportRegistry()
    return _DEFAULT_EXPORT_REGISTRY


def register_format(name: str, renderer: Callable[..., Tuple[str, Dict[str, Any]]], *,
                    extension: str, media_type: str, description: str = "",
                    registry: Optional[ExportRegistry] = None) -> Dict[str, Any]:
    target = _DEFAULT_EXPORT_REGISTRY if registry is None else registry
    return target.register_format(name, renderer, extension=extension, media_type=media_type,
                                  description=description)


def list_formats(registry: Optional[ExportRegistry] = None) -> List[Dict[str, Any]]:
    target = _DEFAULT_EXPORT_REGISTRY if registry is None else registry
    return target.list_formats()


def negotiate_format(accept: str = "*/*", registry: Optional[ExportRegistry] = None) -> Dict[str, Any]:
    target = _DEFAULT_EXPORT_REGISTRY if registry is None else registry
    return target.negotiate(accept)


def export_html(document: Mapping[str, Any], *, grants: Any = (), options: Optional[Mapping[str, Any]] = None,
                filename: Optional[str] = None, registry: Optional[ExportRegistry] = None) -> Dict[str, Any]:
    target = _DEFAULT_EXPORT_REGISTRY if registry is None else registry
    return target.export("html", document, grants=grants, options=options, filename=filename)


def export_pdf(document: Mapping[str, Any], *, grants: Any = (), options: Optional[Mapping[str, Any]] = None,
               filename: Optional[str] = None, registry: Optional[ExportRegistry] = None) -> Dict[str, Any]:
    target = _DEFAULT_EXPORT_REGISTRY if registry is None else registry
    return target.export("pdf", document, grants=grants, options=options, filename=filename)


def export_docx(document: Mapping[str, Any], *, grants: Any = (), options: Optional[Mapping[str, Any]] = None,
                filename: Optional[str] = None, registry: Optional[ExportRegistry] = None) -> Dict[str, Any]:
    target = _DEFAULT_EXPORT_REGISTRY if registry is None else registry
    return target.export("docx", document, grants=grants, options=options, filename=filename)


def export_document(document: Mapping[str, Any], *, accept: str = "*/*", grants: Any = (),
                    options: Optional[Mapping[str, Any]] = None, filename: Optional[str] = None,
                    registry: Optional[ExportRegistry] = None) -> Dict[str, Any]:
    target = _DEFAULT_EXPORT_REGISTRY if registry is None else registry
    chosen = target.negotiate(accept)
    return target.export(chosen["format"], document, grants=grants, options=options, filename=filename)
```

## Tests

```python
def _expect_export_error(code, fn, *args, **kwargs):
    try:
        fn(*args, **kwargs)
    except ExportPluginError as error:
        assert error.code == code, f"expected {code}, got {error.code}"
        assert isinstance(error.to_dict(), dict)
        return error
    raise AssertionError(f"expected ExportPluginError {code}")


def sample_document():
    return {
        "id": "plugin-demo",
        "title": "Plugin Demo <Module>",
        "version": "2.0.0",
        "metadata": {"owner": "MAM Examples", "language": "en"},
        "sections": [
            {"heading": "Purpose", "content": "First paragraph line one.\nLine two.\n\nSecond paragraph."},
            {"heading": "Rules", "content": "Rule one & rule two."},
            {"heading": "Purpose", "content": "Duplicate heading content."},
        ],
    }


def test_validate_document_shapes_and_warnings():
    valid = validate_document(sample_document())
    assert valid["valid"] is True
    assert valid["section_count"] == 3
    assert valid["title"] == "Plugin Demo <Module>"
    assert any(item["code"] == "duplicate_heading" and item["severity"] == "warning"
               for item in valid["diagnostics"])
    not_object = validate_document(["bad"])
    assert not_object["valid"] is False
    assert not_object["diagnostics"][0]["code"] == "invalid_document"
    broken = validate_document({"id": "Bad Id", "title": "", "version": "2.0",
                                "sections": [{"heading": "", "content": 5}], "metadata": {"x": 1}})
    assert broken["valid"] is False
    paths = {item["path"] for item in broken["diagnostics"]}
    assert {"id", "title", "version", "sections[0].heading", "sections[0].content", "metadata.x"} <= paths
    empty_sections = validate_document({"id": "ok", "title": "Ok", "sections": []})
    assert empty_sections["diagnostics"][0]["code"] == "missing_sections"
    huge = validate_document({"id": "ok", "title": "Ok",
                              "sections": [{"heading": "Purpose", "content": "x" * 200001}]})
    assert any(item["code"] == "document_too_large" for item in huge["diagnostics"])


def test_validate_document_detects_secrets_without_echoing():
    secret_text = "api" + "_key = 'demo-1234567890abcdef'"
    document = {"id": "secret-doc", "title": "Safe title",
                "sections": [{"heading": "Purpose", "content": "Intro\n" + secret_text}]}
    result = validate_document(document)
    assert result["valid"] is False
    hits = [item for item in result["diagnostics"] if item["code"] == "secret_detected"]
    assert len(hits) == 1 and hits[0]["line"] == 2
    assert "demo-1234567890abcdef" not in json.dumps(result)
    registry = ExportRegistry()
    error = _expect_export_error("invalid_document", registry.export, "html", document,
                                 grants=("filesystem.write",))
    assert error.details["diagnostics"][0]["code"] == "secret_detected"


def test_format_registry_registration_and_conflicts():
    registry = ExportRegistry()
    assert [item["name"] for item in registry.list_formats()] == ["docx", "html", "pdf"]
    _expect_export_error("duplicate_format", registry.register_format, "html", lambda d, o: ("", {}),
                         extension=".html2", media_type="text/html2")
    _expect_export_error("invalid_format", registry.register_format, "Bad Name", lambda d, o: ("", {}),
                         extension=".x", media_type="application/x-test")
    _expect_export_error("invalid_format", registry.register_format, "textfmt", lambda d, o: ("", {}),
                         extension="txt", media_type="text/plain")
    _expect_export_error("invalid_format", registry.register_format, "textfmt", "not-callable",
                         extension=".txt", media_type="text/plain")
    _expect_export_error("format_conflict", registry.register_format, "textfmt", lambda d, o: ("", {}),
                         extension=".txt", media_type="text/html")
    def renderer(doc, opts):
        return f"TEXT:{doc['title']}\n" + "\n".join(s["heading"] for s in doc["sections"]), {"kind": "text"}
    receipt = registry.register_format("text", renderer, extension=".txt", media_type="text/plain",
                                       description="Plain text")
    assert receipt["status"] == "registered" and receipt["registry_size"] == 4
    result = registry.export("text", sample_document(), grants=("filesystem.write",))
    assert result["format"] == "text" and result["output"].startswith("TEXT:Plugin Demo")
    assert result["checksum"].startswith("sha256:") and result["details"]["kind"] == "text"
    _expect_export_error("unsupported_format", registry.export, "markdown", sample_document(),
                         grants=("filesystem.write",))


def test_negotiate_format_content_negotiation():
    registry = ExportRegistry()
    assert registry.negotiate("application/pdf;q=0.9, text/html;q=0.8")["format"] == "pdf"
    assert registry.negotiate("application/pdf;q=0, */*;q=0.2")["format"] == "docx"
    assert registry.negotiate("text/*")["format"] == "html"
    assert registry.negotiate("")["format"] == "docx"
    assert registry.negotiate("text/html; q=0.5, text/html; q=0.7")["quality"] == 0.7
    assert registry.negotiate("bad-range, text/html")["format"] == "html"
    _expect_export_error("not_acceptable", registry.negotiate, "image/png")
    _expect_export_error("not_acceptable", registry.negotiate, "text/html;q=0")
    _expect_export_error("invalid_accept_header", registry.negotiate, ";q=1")
    _expect_export_error("invalid_accept_header", registry.negotiate, None)


def test_permission_handling():
    registry = ExportRegistry()
    document = sample_document()
    error = _expect_export_error("permission_denied", export_html, document, registry=registry)
    assert error.details["required"] == "filesystem.write"
    assert check_write_permission(()) is False
    assert check_write_permission("filesystem.write") is True
    assert check_write_permission(["filesystem.*"]) is True
    assert check_write_permission(["*"]) is True
    assert check_write_permission({"grants": ["filesystem.write"]}) is True
    assert check_write_permission(["memory.read"]) is False
    _expect_export_error("invalid_grants", export_html, document, grants=123, registry=registry)
    _expect_export_error("invalid_grants", export_html, document, grants=[""], registry=registry)
    granted = export_pdf(document, grants={"grants": ["filesystem.write"]}, registry=registry)
    assert granted["format"] == "pdf" and granted["valid"] is True


def test_export_html_output_options_and_filenames():
    registry = ExportRegistry()
    document = sample_document()
    first = export_html(document, grants=("filesystem.write",), registry=registry)
    second = export_html(document, grants=("filesystem.write",), registry=registry)
    assert first == second
    assert first["format"] == "html" and first["media_type"] == "text/html"
    assert first["extension"] == ".html" and first["filename"] == "plugin-demo.html"
    assert first["output"].startswith("<!DOCTYPE html>")
    assert "Plugin Demo &lt;Module&gt;" in first["output"]
    assert '<meta name="mam-module" content="plugin-demo">' in first["output"]
    assert '<section id="purpose" data-section="Purpose">' in first["output"]
    assert '<section id="purpose-2" data-section="Purpose">' in first["output"]
    assert "First paragraph line one. Line two." in first["output"]
    assert "Rule one &amp; rule two." in first["output"]
    assert len(first["details"]["sections"]) == 3
    assert first["checksum"] == "sha256:" + hashlib.sha256(first["output"].encode("utf-8")).hexdigest()
    assert first["size_bytes"] == len(first["output"].encode("utf-8"))
    toc = export_html(document, grants=("filesystem.write",),
                      options={"theme": "dark", "include_toc": True, "lang": "en-US", "filename": "custom.html"},
                      registry=registry)
    assert '<body class="theme-dark">' in toc["output"] and '<html lang="en-US">' in toc["output"]
    assert '<nav class="toc"' in toc["output"] and 'href="#purpose-2"' in toc["output"]
    assert toc["filename"] == "custom.html"
    _expect_export_error("unknown_option", export_html, document, grants=("filesystem.write",),
                         options={"unknown": True}, registry=registry)
    _expect_export_error("invalid_options", export_html, document, grants=("filesystem.write",),
                         options={"theme": "neon"}, registry=registry)
    _expect_export_error("invalid_options", export_html, document, grants=("filesystem.write",),
                         options={"include_toc": "yes"}, registry=registry)
    _expect_export_error("invalid_filename", export_html, document, grants=("filesystem.write",),
                         filename="../escape.html", registry=registry)
    _expect_export_error("invalid_filename", export_html, document, grants=("filesystem.write",),
                         filename="report.txt", registry=registry)


def test_export_pdf_structured_layout_and_pagination():
    registry = ExportRegistry()
    document = sample_document()
    result = export_pdf(document, grants=("filesystem.write",), registry=registry)
    assert result["format"] == "pdf" and result["media_type"] == "application/pdf"
    assert result["filename"] == "plugin-demo.pdf" and result["extension"] == ".pdf"
    payload = json.loads(result["output"])
    assert payload["schema"] == "mam.export.pdf-style.v1"
    assert payload["title"] == "Plugin Demo <Module>"
    assert payload["page_size"] == "A4" and payload["page_count"] == 1
    assert payload["pages"][0]["number"] == 1
    assert payload["toc"][0] == {"title": "Purpose", "page": 1}
    assert result["details"]["structured"] == payload
    text = "\n".join(payload["pages"][0]["lines"])
    assert "## Purpose" in text and "Rule one & rule two." in text
    assert result["checksum"].startswith("sha256:")
    paged = export_pdf(document, grants=("filesystem.write",),
                       options={"page_size": "Letter", "lines_per_page": 10, "wrap": 30},
                       registry=registry)
    paged_payload = json.loads(paged["output"])
    assert paged_payload["page_size"] == "Letter" and paged_payload["page_count"] >= 2
    assert paged_payload["toc"][1]["page"] >= 1
    assert all(len(page["lines"]) <= 10 for page in paged_payload["pages"])
    assert export_pdf(document, grants=("filesystem.write",), registry=registry)["output"] == result["output"]
    _expect_export_error("invalid_options", export_pdf, document, grants=("filesystem.write",),
                         options={"lines_per_page": True}, registry=registry)
    _expect_export_error("invalid_options", export_pdf, document, grants=("filesystem.write",),
                         options={"page_size": "A3"}, registry=registry)


def test_export_docx_structured_model_and_toc():
    registry = ExportRegistry()
    document = sample_document()
    result = export_docx(document, grants=("filesystem.write",), registry=registry)
    assert result["format"] == "docx" and result["filename"] == "plugin-demo.docx"
    assert result["media_type"] == DOCX_MEDIA_TYPE
    payload = json.loads(result["output"])
    assert payload["schema"] == "mam.export.docx-style.v1"
    assert payload["content_type"] == DOCX_MEDIA_TYPE
    assert payload["core_properties"] == {"title": "Plugin Demo <Module>", "creator": "MAM Export Plugin",
                                          "subject": "plugin-demo", "version": "2.0.0",
                                          "orientation": "portrait"}
    assert payload["include_toc"] is False
    assert payload["body"][0]["type"] == "heading" and payload["body"][0]["level"] == 1
    assert not any(block["type"] == "toc" for block in payload["body"])
    paragraph_blocks = [block for block in payload["body"] if block["type"] == "paragraph"]
    assert paragraph_blocks[0]["runs"] == [{"text": "First paragraph line one. Line two."}]
    assert payload["sections"][0] == {"index": 1, "heading": "Purpose", "anchor": "purpose", "paragraph_count": 2}
    assert result["details"]["structured"] == payload and result["checksum"].startswith("sha256:")
    with_toc = export_docx(document, grants=("filesystem.write",),
                           options={"include_toc": True, "orientation": "landscape", "creator": "Docs Team"},
                           registry=registry)
    model = json.loads(with_toc["output"])
    assert model["core_properties"]["orientation"] == "landscape"
    assert model["core_properties"]["creator"] == "Docs Team"
    toc_block = next(block for block in model["body"] if block["type"] == "toc")
    assert toc_block["entries"][0] == {"text": "Purpose", "anchor": "purpose"}
    assert result["output"] == export_docx(document, grants=("filesystem.write",), registry=registry)["output"]
    _expect_export_error("invalid_options", export_docx, document, grants=("filesystem.write",),
                         options={"orientation": "sideways"}, registry=registry)


def test_export_document_negotiates_and_default_registry():
    reset_default_registry()
    document = sample_document()
    pdf = export_document(document, accept="application/pdf", grants=("filesystem.write",))
    assert pdf["format"] == "pdf" and pdf["filename"] == "plugin-demo.pdf"
    docx = export_document(document, accept="text/html;q=0.1, */*;q=0.5", grants=("filesystem.write",))
    assert docx["format"] == "docx"
    assert [item["name"] for item in list_formats()] == ["docx", "html", "pdf"]
    assert negotiate_format("text/html")["extension"] == ".html"
    custom = register_format("note", lambda d, o: ("NOTE " + d["id"], {}),
                             extension=".note", media_type="text/x-note")
    assert custom["status"] == "registered"
    assert negotiate_format("text/x-note")["format"] == "note"


def _run_plugin_tests():
    executed = []
    for name, value in sorted(list(globals().items())):
        if name.startswith("test_") and callable(value):
            value()
            executed.append(name)
    assert len(executed) >= 9
    return executed


_PASSED = _run_plugin_tests()
print(f"export-plugin tests passed: {len(_PASSED)}")
```

## Examples

Validate a module document, negotiate a format from an `Accept` header, and
render all three built-in export formats with the required write grant.

```python
registry = ExportRegistry()
document = {
    "id": "release-notes",
    "title": "Release Notes",
    "version": "2.0.0",
    "sections": [
        {"heading": "Summary", "content": "Adds export formats and content negotiation."},
        {"heading": "Usage", "content": "Call the exporter with a valid document.\n\nGrant filesystem.write."},
    ],
}
print(validate_document(document)["valid"])
chosen = negotiate_format("application/pdf;q=0.9, text/html;q=0.7", registry=registry)
print(chosen["format"], chosen["media_type"], chosen["quality"])

for function in (export_html, export_pdf, export_docx):
    result = function(document, grants=("filesystem.write",), registry=registry)
    print(result["format"], result["filename"], result["size_bytes"], result["checksum"][:19])

html_result = export_html(document, grants=("filesystem.write",),
                          options={"include_toc": True, "theme": "dark"}, registry=registry)
print(html_result["output"].splitlines()[0], len(html_result["details"]["sections"]))
pdf_payload = json.loads(export_pdf(document, grants=("filesystem.write",), registry=registry)["output"])
print(pdf_payload["schema"], pdf_payload["page_count"], pdf_payload["toc"][0]["title"])
docx_payload = json.loads(export_docx(document, grants=("filesystem.write",), registry=registry)["output"])
print(docx_payload["schema"], len(docx_payload["body"]))
```

## Conformance

- Declares exactly `export-html`, `export-pdf`, and `export-docx`, each backed
  by a public function with validation, permission checks, and structured errors.
- Preserves `id: export-plugin`, `name: Export Plugin`, `type: plugin`,
  `version: 2.0.0`, `license: MIT`, tags, and TypeScript runtime `>=5.0`.
- Registers three unique formats with extension and media type metadata and
  supports custom format registration without mutating on failure.
- Negotiates content deterministically by quality, specificity, and format name.
- Requires the declared `filesystem.write` grant before any rendering.
- Rejects malformed documents, credential patterns, unknown options, and unsafe
  filenames with stable error codes and details.
- Emits deterministic HTML, PDF-style JSON, and DOCX-style JSON with SHA-256
  checksums computed from UTF-8 output bytes.
- Uses only the Python standard library and performs no actual file writes,
  network calls, process creation, or environment access.

## Failure Modes

| Failure | Code | Behavior |
|---------|------|----------|
| Missing write grant | `permission_denied` | Export stops before validation and rendering |
| Malformed grant collection | `invalid_grants` | Structured error raised |
| Unregistered format | `unsupported_format` | Structured error raised |
| Invalid document structure | `invalid_document` | Raised with validation diagnostics in details |
| Credential pattern found | `secret_detected` | Diagnostic with path and line, value never echoed |
| No acceptable media range | `not_acceptable` | Negotiation raises with accept header details |
| Malformed accept header | `invalid_accept_header` | Negotiation raises |
| Duplicate format name | `duplicate_format` | Registration rejected, registry unchanged |
| Conflicting extension or type | `format_conflict` | Registration rejected |
| Unknown or invalid option | `unknown_option`, `invalid_options` | Export raises before rendering |
| Unsafe or wrong filename | `invalid_filename` | Export raises before rendering |

## Quick Reference

| Capability | Public Function | Output |
|------------|-----------------|--------|
| `export-html` | `export_html` | HTML5 string with escaped content and anchors |
| `export-pdf` | `export_pdf` | Canonical JSON PDF-style paginated layout |
| `export-docx` | `export_docx` | Canonical JSON DOCX-style block model |
| Negotiation | `negotiate_format` | Selected format, media type, quality |
| Validation | `validate_document` | `valid`, diagnostics, counts |
| Permissions | `check_write_permission` | Boolean grant decision |

## Related Modules

- `custom-section` renders section content that can populate export documents.
- `memory-plugin` can cache export checksums and rendered metadata.
- `validation-plugin` validates module structure before export documents form.
- The composed `system` module wires all five plugins in dependency order.

## References

- MAM Plugin API documentation
- HTML5 living standard
- PDF 1.7 reference for page and metadata concepts
- Office Open XML wordprocessingml overview
- RFC 9110 content negotiation
- Python 3.12 standard library documentation
