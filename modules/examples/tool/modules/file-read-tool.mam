---
# MAM Metadata
id: example-file-read-tool
name: Scoped File Read Tool
version: 2.0.0
type: tool
provider: python

author: MAM Team

description: >
  A scoped read-only file tool over a deterministic in-memory virtual
  filesystem that lists, stats, reads, and searches text with path traversal,
  symlink escape and loop, binary decoding, extension allowlist, and size
  guards plus structured diagnostics and SHA-256 digests.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - tool
  - filesystem
  - security

dependencies: []

capabilities:
  - list_files
  - read_file
  - stat_file
  - search_text

permissions:
  filesystem:
    - read
---

# Scoped File Read Tool

## Purpose

A `tool` is something an agent calls with arguments and gets a typed result
back. This module gives an agent read-only access to a file tree without any
access to the host filesystem: every file lives in a `VirtualFileSystem`
provider created in memory, rooted at a configurable scope such as
`/workspace`. The tool offers four capabilities that agents actually need for
repository or document inspection: directory listing, bounded text reading
with line ranges, file metadata, and literal text search with line and column
locations.

Production safety is enforced at every boundary. Relative and absolute paths
are normalized inside the scope, parent traversal segments are rejected
outright, symlinks are resolved with a depth bound and containment check,
binary and undecodable files are refused, file size and read size are capped,
extensions can be allowlisted, and every failure returns a frozen result
record with structured diagnostics instead of raising or leaking partial
content. Nothing touches the real filesystem, network, environment, or clock.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| tool | object | Yes | `ScopedFileReadTool` target for module-level capability functions |
| provider | object | No | `VirtualFileSystem` instance; a default empty scoped provider is created if omitted |
| path | string | No | Scope-relative path or absolute path inside the scope; defaults to `.` for listing and search |
| pattern | string | No | Case-sensitive `fnmatch` glob matched against basename or relative path during listing |
| recursive | boolean | No | Whether `list_files` and `search_text` descend into nested directories |
| limit | number | No | Maximum listing entries, integer 1 through the tool result cap |
| start_line | number | No | First 1-based line to return from `read_file`, defaults to 1 |
| end_line | number | No | Last 1-based line to return inclusively, defaults to end of file |
| max_bytes | number | No | Explicit read cap that cannot exceed `ScopedFileReadTool.max_read_bytes` |
| query | string | Yes | Non-empty literal search text of at most 200 characters |
| case_sensitive | boolean | No | Search comparison mode, defaults to `false` |
| extensions | array | No | Optional extension filter such as `[".md", ".txt"]` for search output |
| files | object | No | Mapping of relative paths to string or byte content used to seed the provider |
| symlinks | object | No | Mapping of relative link paths to raw target strings used to seed the provider |
| root | string | No | Absolute virtual root such as `/workspace`, defaults to `/workspace` |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| ok | boolean | `true` when the capability completed within all guards |
| entries | array | `FileEntry` records with path, kind, size, extension, and symlink target |
| count | number | Number of entries or matches returned after truncation |
| total_matched | number | Total listing entries that matched before `limit` was applied |
| truncated | boolean | `true` when listing, reading, or search output omitted additional items |
| content | string | Decoded selected text for `read_file`, empty on failure |
| encoding | string | Decoding used by `read_file`, always `utf-8` for successful text |
| byte_size | number | Full file size in bytes from metadata or read |
| returned_bytes | number | UTF-8 byte length of the selected content returned by `read_file` |
| total_lines | number | Total line count of the decoded file |
| line_count | number | Selected line count for reads or total line count for a stat |
| start_line | number | Effective first line returned by `read_file` |
| end_line | number | Effective last line returned by `read_file` |
| sha256 | string | Lowercase SHA-256 hex digest of full file bytes, empty for directories |
| kind | string | `file`, `dir`, or resolved kind reported by `stat_file` |
| is_text | boolean | Whether file bytes decode as UTF-8 without NUL bytes |
| is_symlink | boolean | Whether the requested path itself is a symbolic link |
| symlink_target | string or null | Raw target stored for a symbolic link, otherwise null |
| resolved_path | string | Scope-relative path after symlink resolution |
| matches | array | `SearchMatch` records with path, line number, column, and clipped line |
| match_count | number | Number of search match records returned |
| files_scanned | number | Files decoded and scanned during `search_text` |
| diagnostics | array | Structured records with code, message, severity, path, and field |

## Capabilities

### list_files

Resolve the requested directory inside the scope, collect immediate or
recursive directory, file, and symlink nodes deterministically sorted by
scope-relative path, filter by an optional glob pattern matched against the
basename or path relative to the listed directory, and return up to `limit`
entries with total matched and truncation flags.

### read_file

Resolve the requested file inside the scope, enforce the extension allowlist
and effective read cap, reject binary or undecodable bytes, digest the full
bytes with SHA-256, split lines while preserving original line endings, and
return a selected inclusive line range joined verbatim with line and byte
counts.

### stat_file

Resolve the requested path, follow symbolic links within containment and depth
limits, and return metadata without exposing host paths: kind, byte size,
extension, line count, text detection, symlink status and raw target, resolved
scope path, and file SHA-256 digest.

### search_text

Walk a file or directory subtree in sorted path order, apply extension filters
and read guards, skip binary, oversized, or undecodable files with warning
diagnostics, perform a literal case-sensitive or case-insensitive scan, and
return match records with 1-based line and column numbers, clipped context
lines, scanned file count, and truncation when the result cap is reached.

## Tool Contract

| Field | Value | Description |
|-------|-------|-------------|
| signature | `list_files(tool, path=".", pattern=None, recursive=False, limit=None)` | Deterministic listing |
| signature | `read_file(tool, path, start_line=None, end_line=None, max_bytes=None)` | Bounded text read |
| signature | `stat_file(tool, path)` | Metadata and digest |
| signature | `search_text(tool, query, path=".", case_sensitive=False, extensions=None, max_results=None)` | Literal text search |
| side effects | None | Read-only queries over in-memory provider state |
| provider setup | `VirtualFileSystem.add_file/add_directory/add_symlink` | Explicit setup before capability calls |
| idempotent | Yes | Repeated calls with equal arguments return equal results |
| failure style | Result diagnostics | Capability calls return `ok=False` with diagnostic codes, never partial content |
| exceptions | Setup and type misuse | Provider mutation, constructor validation, and wrong tool type raise typed errors |

### Permissions

The module declares only `filesystem: read` in frontmatter. Even that permission
is not exercised against the host: the provider is a pure in-memory mapping of
scope-relative paths to bytes, symlink targets, and directory names. No `open`,
`os`, `pathlib`, `shutil`, `glob`, `tempfile`, subprocess, or socket call is
present in the implementation, and no environment variable is read.

### Security

- Input paths must be non-empty strings of at most 512 characters with no NUL,
  control characters, backslashes, colons, or overlong segments; any `..`
  segment is rejected as `PATH_TRAVERSAL` even if it would stay inside root.
- Absolute input paths must equal the configured root or begin with the root
  followed by a slash; anything else is rejected as `PATH_OUTSIDE_ROOT`.
- Symbolic links resolve iteratively by longest matching prefix, relative links
  resolve against the link parent directory, absolute links must stay inside
  root, and any target that escapes root returns `SYMLINK_ESCAPE`.
- Link chains are bounded to `MAX_SYMLINK_DEPTH` eight expansions; exceeding the
  bound returns `SYMLINK_LOOP` and dangling links return `DANGLING_SYMLINK`.
- Directory listings expose link entries without following them; `read_file`,
  `stat_file`, and `search_text` resolve links with the same containment rules.
- Files above the provider creation cap or the effective read cap return
  `FILE_TOO_LARGE`; no partial content is returned on size rejection.
- Invalid UTF-8 returns `DECODING_ERROR`, files containing NUL return
  `BINARY_FILE`, and non-text files never reach line splitting or search.
- Optional `allowed_extensions` on the tool blocks reads and explicit file
  searches outside the allowlist with `DISALLOWED_EXTENSION`; directory walks
  skip disallowed files deterministically.
- Search is literal substring matching only; there is no regular expression,
  shell, or evaluator path, and match context lines are clipped to bound output.

## Rules

- Paths accept forward slashes only. Empty segments and `.` segments are
  ignored during normalization, but `..` is never normalized away and always
  raises `PATH_TRAVERSAL`.
- Provider setup validates names and structure at add time: duplicates raise
  `ALREADY_EXISTS`, adding through a file parent raises `NOT_A_DIRECTORY`,
  file content must be `str` or `bytes`, and UTF-8 or ASCII encoding names are
  accepted for text content.
- The root itself cannot be replaced by a file or link; adding a file at root
  raises `INVALID_PATH`, while `add_directory` on the root is a no-op.
- `list_files` returns entries sorted by scop-relative path; immediate listing
  includes direct children only, recursive listing includes all descendants,
  and the listed directory itself is never included.
- Glob patterns are matched case-sensitively with `fnmatch.fnmatchcase` against
  both the basename and the path relative to the listed directory.
- Effective listing limit is the requested `limit` or the tool's `max_results`;
  a limit outside `[1, max_results]` returns `RESULT_LIMIT_EXCEEDED`, and more
  matches than the limit sets `truncated=True` with accurate `total_matched`.
- `read_file` returns lines inclusively from `start_line` through `end_line`
  with original line endings preserved; `start_line` below 1, non-integer line
  arguments, or `end_line` below `start_line` return `INVALID_LINE_RANGE`.
- Reading past the final line returns `ok=True` with empty content and zero
  selected lines; `truncated=True` whenever fewer than all lines are selected.
- `max_bytes` for `read_file` must be an integer in `[1, max_read_bytes]`; a
  larger explicit request returns `READ_LIMIT_EXCEEDED` rather than silently
  clamping, and a file larger than the effective cap returns `FILE_TOO_LARGE`.
- `stat_file` returns `line_count` and `is_text` from strict UTF-8 decoding
  without NUL bytes; an undecodable file is still statable with `is_text=False`
  and `line_count=0`.
- `search_text` requires a non-empty string query up to 200 characters without
  NUL or control characters; invalid queries return `INVALID_QUERY`.
- Extension strings normalize to lowercase with a leading dot and must match
  `\.[a-z0-9]+`; malformed extension filters return `INVALID_FILTER`.
- All capability results are frozen dataclasses; none mutate provider state, so
  every capability is idempotent and safe to retry.
- Provider setup and constructor errors raise `FileSystemError`, `TypeError`,
  or `ValueError` with descriptive fields; capability functions additionally
  raise `TypeError` when passed a non-`ScopedFileReadTool` target.

## Workflow

```mermaid
flowchart TD
    A[capability called] --> B[validate arguments]
    B -->|invalid| E1[return diagnostic result]
    B -->|valid| C[scope input path]
    C --> D{.. segment}
    D -->|yes| E2[PATH_TRAVERSAL]
    D -->|no| F{inside root}
    F -->|no| E3[PATH_OUTSIDE_ROOT]
    F -->|yes| G[resolve symlink chain with depth bound]
    G --> H{escaped root}
    H -->|yes| E4[SYMLINK_ESCAPE]
    H -->|no| I{chain too deep}
    I -->|yes| E5[SYMLINK_LOOP]
    I -->|no| J{node exists}
    J -->|no| E6[DANGLING_SYMLINK or NOT_FOUND]
    J -->|yes| K{capability}
    K -->|list_files| L[filter sort apply limit return entries]
    K -->|read_file| M{extension and size guards}
    M -->|fail| E7[DISALLOWED_EXTENSION or FILE_TOO_LARGE]
    M -->|pass| N{decode text}
    N -->|binary or undecodable| E8[BINARY_FILE or DECODING_ERROR]
    N -->|text| O[apply line range and digest return content]
    K -->|stat_file| P[collect metadata digest return stat]
    K -->|search_text| Q[walk sorted files skip guarded decode scan return matches]
```

## Python

```python
"""Scoped read-only file tool over an in-memory virtual filesystem."""
from __future__ import annotations

import fnmatch
import hashlib
import re
from dataclasses import dataclass
from typing import Any, Mapping, Sequence

__all__ = [
    "Diagnostic", "FileEntry", "FileSystemError", "ListResult", "ReadResult",
    "ScopedFileReadTool", "SearchMatch", "SearchResult", "StatResult",
    "VirtualFileSystem", "list_files", "read_file", "search_text", "stat_file",
]

DEFAULT_ROOT = "/workspace"
MAX_PATH_LENGTH = 512
MAX_SEGMENT_LENGTH = 128
MAX_SYMLINK_DEPTH = 8
MAX_PROVIDER_FILE_BYTES = 1_000_000
MAX_READ_CAP = 1_000_000
MAX_LIST_LIMIT = 1_000
MAX_SEARCH_RESULTS = 500
MAX_QUERY_LENGTH = 200
MAX_PATTERN_LENGTH = 128
EXTENSION_RE = re.compile(r"^\.[A-Za-z0-9]+$")
ALLOWED_ENCODINGS = ("utf-8", "ascii")


@dataclass(frozen=True)
class Diagnostic:
    """Structured diagnostic attached to capability result records."""

    code: str
    message: str
    severity: str = "error"
    path: str = ""
    field: str = "path"

    def as_dict(self) -> dict[str, Any]:
        return {
            "code": self.code, "message": self.message,
            "severity": self.severity, "path": self.path, "field": self.field,
        }


class FileSystemError(Exception):
    """Typed setup or path-resolution error with a stable diagnostic code."""

    def __init__(self, code: str, message: str, path: str = "",
                 field: str = "path") -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.path = path
        self.field = field

    def diagnostic(self) -> Diagnostic:
        return Diagnostic(self.code, self.message, "error", self.path, self.field)


@dataclass(frozen=True)
class FileEntry:
    """One directory or file node reported by `list_files`."""

    path: str
    kind: str
    size_bytes: int
    extension: str
    symlink_target: str | None = None


@dataclass(frozen=True)
class ListResult:
    """Result of a deterministic scoped directory listing."""

    ok: bool
    path: str = ""
    entries: tuple[FileEntry, ...] = ()
    count: int = 0
    total_matched: int = 0
    truncated: bool = False
    diagnostics: tuple[Diagnostic, ...] = ()


@dataclass(frozen=True)
class ReadResult:
    """Result of a bounded, decoded text read with digest metadata."""

    ok: bool
    path: str = ""
    content: str = ""
    encoding: str = "utf-8"
    byte_size: int = 0
    returned_bytes: int = 0
    total_lines: int = 0
    line_count: int = 0
    start_line: int = 1
    end_line: int = 0
    truncated: bool = False
    sha256: str = ""
    diagnostics: tuple[Diagnostic, ...] = ()


@dataclass(frozen=True)
class StatResult:
    """Result of scoped path metadata inspection."""

    ok: bool
    path: str = ""
    kind: str = ""
    size_bytes: int = 0
    extension: str = ""
    line_count: int = 0
    is_text: bool = False
    is_symlink: bool = False
    symlink_target: str | None = None
    resolved_path: str = ""
    sha256: str = ""
    diagnostics: tuple[Diagnostic, ...] = ()


@dataclass(frozen=True)
class SearchMatch:
    """One literal text match with 1-based line and column location."""

    path: str
    line_number: int
    column: int
    line_text: str


@dataclass(frozen=True)
class SearchResult:
    """Result of a deterministic literal text search."""

    ok: bool
    query: str = ""
    path: str = ""
    matches: tuple[SearchMatch, ...] = ()
    match_count: int = 0
    files_scanned: int = 0
    truncated: bool = False
    diagnostics: tuple[Diagnostic, ...] = ()


def _is_int(value: Any) -> bool:
    return isinstance(value, int) and not isinstance(value, bool)


def _normalize_segments(raw: str, absolute: bool = False) -> tuple[list[str], bool]:
    """Split a virtual path into clean segments; return (segments, escaped)."""
    stack: list[str] = []
    for segment in raw.split("/"):
        if segment in ("", "."):
            continue
        if segment == "..":
            if not stack:
                return [], True
            stack.pop()
            continue
        stack.append(segment)
    return stack, False


class VirtualFileSystem:
    """Deterministic in-memory scoped filesystem provider (read-only tool view)."""

    def __init__(self, root: str = DEFAULT_ROOT,
                 files: Mapping[str, str | bytes] | None = None,
                 directories: Sequence[str] = (),
                 symlinks: Mapping[str, str] | None = None,
                 *, max_file_bytes: int = MAX_PROVIDER_FILE_BYTES) -> None:
        if not isinstance(root, str) or not root.startswith("/") or len(root) > 256 \
                or "\\" in root or any(ord(ch) < 32 or ord(ch) == 127 for ch in root):
            raise FileSystemError("INVALID_ROOT", "root must be an absolute virtual path",
                                  str(root), "root")
        parts, escaped = _normalize_segments(root)
        if escaped or root == "/":
            self.root = "/"
        else:
            self.root = "/" + "/".join(parts)
        if not _is_int(max_file_bytes) or not 1 <= max_file_bytes <= MAX_PROVIDER_FILE_BYTES:
            raise ValueError("max_file_bytes is outside supported bounds")
        self.max_file_bytes = max_file_bytes
        self._files: dict[str, bytes] = {}
        self._dirs: set[str] = {self.root}
        self._symlinks: dict[str, str] = {}
        if files is not None:
            if not isinstance(files, Mapping):
                raise TypeError("files must be a mapping")
            for path, content in files.items():
                self.add_file(path, content)
        if directories:
            for directory in directories:
                self.add_directory(directory)
        if symlinks is not None:
            if not isinstance(symlinks, Mapping):
                raise TypeError("symlinks must be a mapping")
            for path, target in symlinks.items():
                self.add_symlink(path, target)

    def _rel_from_virtual(self, virtual: str) -> str:
        if virtual == self.root:
            return ""
        if self.root == "/":
            return virtual.lstrip("/")
        return virtual[len(self.root) + 1:]

    def _virtual_from_rel(self, rel: str) -> str:
        if not rel:
            return self.root
        if self.root == "/":
            return "/" + rel
        return self.root + "/" + rel

    def _parent_virtual(self, virtual: str) -> str:
        if virtual == "/":
            return "/"
        parent = virtual.rsplit("/", 1)[0]
        return parent or "/"

    def scope_path(self, raw: Any, field: str = "path") -> tuple[str, str]:
        """Validate and scope a raw path; return (relative, virtual)."""
        if not isinstance(raw, str):
            raise FileSystemError("INVALID_PATH", "path must be a string", "", field)
        if raw == "":
            raise FileSystemError("INVALID_PATH", "path must not be empty", "", field)
        if len(raw) > MAX_PATH_LENGTH:
            raise FileSystemError("PATH_TOO_LONG",
                                  f"path exceeds {MAX_PATH_LENGTH} characters",
                                  raw[:64], field)
        if "\\" in raw or ":" in raw or any(ord(ch) < 32 or ord(ch) == 127 for ch in raw):
            raise FileSystemError("INVALID_PATH",
                                  "path contains a forbidden character", raw, field)
        absolute = raw.startswith("/")
        segments: list[str] = []
        for segment in raw.split("/"):
            if segment == "..":
                raise FileSystemError("PATH_TRAVERSAL",
                                      "parent traversal segments are not allowed",
                                      raw, field)
            if segment in ("", "."):
                continue
            if len(segment) > MAX_SEGMENT_LENGTH:
                raise FileSystemError("INVALID_PATH", "path segment is too long",
                                      raw, field)
            segments.append(segment)
        joined = "/".join(segments)
        if absolute:
            absolute_path = "/" + joined
            if self.root == "/":
                rel = joined
            elif absolute_path == self.root:
                rel = ""
            elif absolute_path.startswith(self.root + "/"):
                rel = absolute_path[len(self.root) + 1:]
            else:
                raise FileSystemError("PATH_OUTSIDE_ROOT",
                                      "absolute path is outside the configured root",
                                      raw, field)
        else:
            rel = joined
        return rel, self._virtual_from_rel(rel)

    def _normalize_target(self, raw: str) -> str | None:
        """Normalize an absolute virtual symlink target; None when it escapes."""
        parts: list[str] = []
        for segment in raw.split("/"):
            if segment in ("", "."):
                continue
            if segment == "..":
                if not parts:
                    return None
                parts.pop()
                continue
            parts.append(segment)
        return "/" + "/".join(parts) if parts else "/"

    def _inside_root(self, virtual: str) -> bool:
        return self.root == "/" or virtual == self.root \
            or virtual.startswith(self.root + "/")

    def resolve_virtual(self, virtual: str) -> str:
        """Follow symlink prefixes with containment and loop guards."""
        current = virtual
        for _ in range(MAX_SYMLINK_DEPTH + 1):
            replaced = False
            for link in sorted(self._symlinks, key=len, reverse=True):
                if current == link or current.startswith(link + "/"):
                    target = self._symlinks[link]
                    remainder = current[len(link):]
                    if target.startswith("/"):
                        base = self._normalize_target(target)
                    else:
                        parent = self._parent_virtual(link)
                        base = self._normalize_target(parent + "/" + target)
                    if base is None:
                        raise FileSystemError("SYMLINK_ESCAPE",
                                              "symbolic link target escapes the root",
                                              self._rel_from_virtual(virtual))
                    resolved = base + remainder
                    if not self._inside_root(resolved):
                        raise FileSystemError("SYMLINK_ESCAPE",
                                              "symbolic link target escapes the root",
                                              self._rel_from_virtual(virtual))
                    current = resolved
                    replaced = True
                    break
            if not replaced:
                return current
        raise FileSystemError("SYMLINK_LOOP",
                              f"symbolic link chain exceeds {MAX_SYMLINK_DEPTH} hops",
                              self._rel_from_virtual(virtual))

    def _ensure_parents(self, rel: str, raw: str) -> None:
        parts = rel.split("/")
        current = self.root
        for segment in parts[:-1]:
            current = (current.rstrip("/") + "/" + segment) if current != "/" \
                else "/" + segment
            if current in self._files or current in self._symlinks:
                raise FileSystemError("NOT_A_DIRECTORY",
                                      "a parent component is not a directory", raw)
            self._dirs.add(current)

    def add_file(self, path: str, content: str | bytes,
                 encoding: str = "utf-8") -> str:
        """Add a file inside the scope; create missing parent directories."""
        rel, virtual = self.scope_path(path)
        if not rel:
            raise FileSystemError("INVALID_PATH", "cannot create a file at the root", path)
        if virtual in self._files or virtual in self._dirs or virtual in self._symlinks:
            raise FileSystemError("ALREADY_EXISTS", "path already exists", path)
        if isinstance(content, str):
            if encoding not in ALLOWED_ENCODINGS:
                raise ValueError("encoding must be utf-8 or ascii")
            try:
                data = content.encode(encoding)
            except UnicodeEncodeError as exc:
                raise ValueError(f"content cannot be encoded as {encoding}") from exc
        elif isinstance(content, bytes):
            data = bytes(content)
        else:
            raise TypeError("content must be str or bytes")
        if len(data) > self.max_file_bytes:
            raise FileSystemError("FILE_TOO_LARGE",
                                  f"file exceeds {self.max_file_bytes} bytes", path)
        self._ensure_parents(rel, path)
        self._files[virtual] = data
        return rel

    def add_directory(self, path: str) -> str:
        """Create a directory and missing ancestors inside the scope."""
        rel, virtual = self.scope_path(path)
        if not rel:
            return ""
        if virtual in self._files or virtual in self._symlinks:
            raise FileSystemError("ALREADY_EXISTS", "path already exists", path)
        self._ensure_parents(rel, path)
        self._dirs.add(virtual)
        return rel

    def add_symlink(self, path: str, target: str) -> str:
        """Add a symbolic link whose target is validated during resolution."""
        rel, virtual = self.scope_path(path)
        if not rel:
            raise FileSystemError("INVALID_PATH", "cannot create a link at the root", path)
        if virtual in self._files or virtual in self._dirs or virtual in self._symlinks:
            raise FileSystemError("ALREADY_EXISTS", "path already exists", path)
        if not isinstance(target, str) or not target or len(target) > MAX_PATH_LENGTH:
            raise FileSystemError("INVALID_TARGET", "symlink target must be a bounded string",
                                  path, "target")
        if "\\" in target or ":" in target or any(ord(ch) < 32 or ord(ch) == 127
                                                   for ch in target):
            raise FileSystemError("INVALID_TARGET",
                                  "symlink target contains a forbidden character",
                                  path, "target")
        self._ensure_parents(rel, path)
        self._symlinks[virtual] = target
        return rel

    def all_nodes(self) -> tuple[tuple[str, str, str, int, str | None], ...]:
        """Return sorted (rel, virtual, kind, size, target) node records."""
        virtuals = set(self._files) | self._dirs | set(self._symlinks)
        records = []
        for virtual in sorted(virtuals, key=lambda item: self._rel_from_virtual(item)):
            rel = self._rel_from_virtual(virtual)
            if virtual in self._symlinks:
                kind, size, target = "symlink", 0, self._symlinks[virtual]
            elif virtual in self._dirs:
                kind, size, target = "dir", 0, None
            else:
                kind, size, target = "file", len(self._files[virtual]), None
            records.append((rel, virtual, kind, size, target))
        return tuple(records)

    def read_bytes(self, virtual: str) -> bytes:
        """Return raw bytes for a stored file node or raise NOT_FOUND."""
        if virtual not in self._files:
            raise FileSystemError("NOT_FOUND", "file does not exist",
                                  self._rel_from_virtual(virtual))
        return self._files[virtual]

    def is_file(self, virtual: str) -> bool:
        return virtual in self._files

    def is_dir(self, virtual: str) -> bool:
        return virtual in self._dirs

    def is_symlink(self, virtual: str) -> bool:
        return virtual in self._symlinks

    def symlink_target(self, virtual: str) -> str | None:
        return self._symlinks.get(virtual)


def _extension(rel: str) -> str:
    name = rel.rsplit("/", 1)[-1]
    if "." not in name or name.endswith("."):
        return ""
    return "." + name.rsplit(".", 1)[-1].lower()


def _normalize_extensions(value: Any, field: str = "extensions") -> tuple[str, ...] | None:
    if value is None:
        return None
    if isinstance(value, (str, bytes)) or not isinstance(value, Sequence):
        raise ValueError(f"{field} must be a sequence of extension strings")
    result: list[str] = []
    for item in value:
        if not isinstance(item, str):
            raise ValueError(f"{field} entries must be strings")
        normalized = item.lower()
        if not normalized.startswith("."):
            normalized = "." + normalized
        if not EXTENSION_RE.match(normalized):
            raise ValueError(f"invalid extension {item!r}")
        if normalized not in result:
            result.append(normalized)
    return tuple(result)


def _decode_text(data: bytes) -> tuple[str | None, str | None]:
    """Decode UTF-8 text; return (text, error_code)."""
    if b"\x00" in data:
        return None, "BINARY_FILE"
    try:
        return data.decode("utf-8"), None
    except UnicodeDecodeError:
        return None, "DECODING_ERROR"


def _clip_line(line: str, column_index: int, query_length: int,
               width: int = 160) -> str:
    if len(line) <= width:
        return line
    start = max(0, column_index - width // 3)
    end = min(len(line), max(start + width, column_index + query_length))
    start = max(0, end - width)
    prefix = "..." if start > 0 else ""
    suffix = "..." if end < len(line) else ""
    return prefix + line[start:end] + suffix


class ScopedFileReadTool:
    """Read-only capability facade over a `VirtualFileSystem` provider."""

    def __init__(self, provider: VirtualFileSystem | None = None, *,
                 max_read_bytes: int = 65_536,
                 max_results: int = 100,
                 allowed_extensions: Sequence[str] | None = None) -> None:
        if provider is None:
            provider = VirtualFileSystem()
        if not isinstance(provider, VirtualFileSystem):
            raise TypeError("provider must be a VirtualFileSystem")
        if not _is_int(max_read_bytes) or not 1 <= max_read_bytes <= MAX_READ_CAP:
            raise ValueError(f"max_read_bytes must be between 1 and {MAX_READ_CAP}")
        if not _is_int(max_results) or not 1 <= max_results <= MAX_SEARCH_RESULTS:
            raise ValueError(f"max_results must be between 1 and {MAX_SEARCH_RESULTS}")
        try:
            normalized_ext = _normalize_extensions(allowed_extensions,
                                                   "allowed_extensions")
        except ValueError as exc:
            raise ValueError(str(exc)) from exc
        self.provider = provider
        self.max_read_bytes = max_read_bytes
        self.max_results = max_results
        self.allowed_extensions = normalized_ext

    def _existing(self, raw: str) -> tuple[str, str, str, bool]:
        """Return (input_rel, input_virtual, resolved_virtual, is_symlink)."""
        rel, virtual = self.provider.scope_path(raw)
        resolved = self.provider.resolve_virtual(virtual)
        link = self.provider.is_symlink(virtual)
        if not self.provider.is_file(resolved) and not self.provider.is_dir(resolved):
            if link:
                raise FileSystemError("DANGLING_SYMLINK",
                                      "symbolic link target does not exist", rel)
            raise FileSystemError("NOT_FOUND", "path does not exist", rel)
        return rel, virtual, resolved, link

    def _extension_allowed(self, rel: str) -> bool:
        if self.allowed_extensions is None:
            return True
        return _extension(rel) in self.allowed_extensions

    def list_files(self, path: str = ".", pattern: str | None = None,
                   recursive: bool = False, limit: int | None = None) -> ListResult:
        """List immediate or recursive scoped entries deterministically."""
        if pattern is not None:
            if not isinstance(pattern, str) or not 1 <= len(pattern) <= MAX_PATTERN_LENGTH \
                    or any(ord(ch) < 32 or ord(ch) == 127 for ch in pattern):
                return ListResult(False, path=str(path), diagnostics=(
                    Diagnostic("INVALID_ARGUMENT", "pattern must be a bounded string",
                               path=str(path), field="pattern"),))
        if not isinstance(recursive, bool):
            return ListResult(False, path=str(path), diagnostics=(
                Diagnostic("INVALID_ARGUMENT", "recursive must be a boolean",
                           path=str(path), field="recursive"),))
        if limit is None:
            effective_limit = self.max_results
        elif not _is_int(limit) or not 1 <= limit <= self.max_results:
            return ListResult(False, path=str(path), diagnostics=(
                Diagnostic("RESULT_LIMIT_EXCEEDED",
                           f"limit must be between 1 and {self.max_results}",
                           path=str(path), field="limit"),))
        else:
            effective_limit = limit
        try:
            rel, _, resolved, _ = self._existing(path)
        except FileSystemError as exc:
            return ListResult(False, path=str(path), diagnostics=(exc.diagnostic(),))
        if not self.provider.is_dir(resolved):
            return ListResult(False, path=rel or ".", diagnostics=(
                Diagnostic("NOT_A_DIRECTORY", "path is not a directory",
                           path=rel or ".", field="path"),))
        base_virtual = resolved
        base_rel = self.provider._rel_from_virtual(resolved)
        entries: list[FileEntry] = []
        for node_rel, node_virtual, kind, size, target in self.provider.all_nodes():
            if node_virtual == base_virtual:
                continue
            if self.provider.is_symlink(node_virtual) and not node_rel:
                continue
            if recursive:
                under = base_virtual == "/" or node_virtual.startswith(base_virtual + "/")
            else:
                under = self.provider._parent_virtual(node_virtual) == base_virtual
            if not under:
                continue
            if pattern is not None:
                basename = node_rel.rsplit("/", 1)[-1]
                relative = node_rel[len(base_rel) + 1:] if base_rel and \
                    node_rel.startswith(base_rel + "/") else node_rel
                if not (fnmatch.fnmatchcase(basename, pattern)
                        or fnmatch.fnmatchcase(relative, pattern)):
                    continue
            entries.append(FileEntry(node_rel, kind, size, _extension(node_rel), target))
        entries.sort(key=lambda item: item.path)
        total_matched = len(entries)
        returned = tuple(entries[:effective_limit])
        return ListResult(True, path=base_rel or ".", entries=returned,
                          count=len(returned), total_matched=total_matched,
                          truncated=total_matched > effective_limit, diagnostics=())

    def read_file(self, path: str, start_line: int | None = None,
                  end_line: int | None = None,
                  max_bytes: int | None = None) -> ReadResult:
        """Read a text file with line range, size, extension, and decode guards."""
        if max_bytes is None:
            effective_max = self.max_read_bytes
        elif not _is_int(max_bytes) or max_bytes < 1:
            return ReadResult(False, path=str(path), diagnostics=(
                Diagnostic("INVALID_ARGUMENT", "max_bytes must be a positive integer",
                           path=str(path), field="max_bytes"),))
        elif max_bytes > self.max_read_bytes:
            return ReadResult(False, path=str(path), diagnostics=(
                Diagnostic("READ_LIMIT_EXCEEDED",
                           f"max_bytes cannot exceed {self.max_read_bytes}",
                           path=str(path), field="max_bytes"),))
        else:
            effective_max = max_bytes
        try:
            rel, _, resolved, _ = self._existing(path)
        except FileSystemError as exc:
            return ReadResult(False, path=str(path), diagnostics=(exc.diagnostic(),))
        if not self.provider.is_file(resolved):
            return ReadResult(False, path=rel or ".", diagnostics=(
                Diagnostic("IS_A_DIRECTORY", "path is a directory, not a file",
                           path=rel or ".", field="path"),))
        if not self._extension_allowed(rel):
            return ReadResult(False, path=rel, diagnostics=(
                Diagnostic("DISALLOWED_EXTENSION",
                           "file extension is not in the allowlist",
                           path=rel, field="path"),))
        data = self.provider.read_bytes(resolved)
        if len(data) > effective_max:
            return ReadResult(False, path=rel, byte_size=len(data), diagnostics=(
                Diagnostic("FILE_TOO_LARGE",
                           f"file size {len(data)} exceeds limit {effective_max}",
                           path=rel, field="max_bytes"),))
        text, error_code = _decode_text(data)
        if error_code is not None:
            return ReadResult(False, path=rel, byte_size=len(data), diagnostics=(
                Diagnostic(error_code,
                           "binary content" if error_code == "BINARY_FILE"
                           else "content is not valid UTF-8",
                           path=rel, field="path"),))
        assert text is not None
        if start_line is None:
            start = 1
        elif not _is_int(start_line) or start_line < 1:
            return ReadResult(False, path=rel, diagnostics=(
                Diagnostic("INVALID_LINE_RANGE", "start_line must be an integer >= 1",
                           path=rel, field="start_line"),))
        else:
            start = start_line
        lines = text.splitlines(keepends=True)
        total_lines = len(lines)
        if end_line is None:
            end = total_lines
        elif not _is_int(end_line) or end_line < 1:
            return ReadResult(False, path=rel, byte_size=len(data), diagnostics=(
                Diagnostic("INVALID_LINE_RANGE", "end_line must be an integer >= 1",
                           path=rel, field="end_line"),))
        elif end_line < start:
            return ReadResult(False, path=rel, byte_size=len(data), diagnostics=(
                Diagnostic("INVALID_LINE_RANGE", "end_line must not be before start_line",
                           path=rel, field="end_line"),))
        else:
            end = min(end_line, total_lines)
        selected = lines[start - 1:end] if start <= total_lines else []
        content = "".join(selected)
        digest = hashlib.sha256(data).hexdigest()
        return ReadResult(
            True, path=rel, content=content, encoding="utf-8",
            byte_size=len(data), returned_bytes=len(content.encode("utf-8")),
            total_lines=total_lines, line_count=len(selected),
            start_line=start, end_line=end, truncated=len(selected) < total_lines,
            sha256=digest, diagnostics=())

    def stat_file(self, path: str) -> StatResult:
        """Return bounded metadata and digest without exposing host paths."""
        try:
            rel, virtual, resolved, is_link = self._existing(path)
        except FileSystemError as exc:
            return StatResult(False, path=str(path), diagnostics=(exc.diagnostic(),))
        resolved_rel = self.provider._rel_from_virtual(resolved) or "."
        target = self.provider.symlink_target(virtual)
        if self.provider.is_dir(resolved):
            return StatResult(True, path=rel or ".", kind="dir", size_bytes=0,
                              extension="", line_count=0, is_text=False,
                              is_symlink=is_link, symlink_target=target,
                              resolved_path=resolved_rel, sha256="", diagnostics=())
        data = self.provider.read_bytes(resolved)
        text, error_code = _decode_text(data)
        is_text = error_code is None
        line_count = len(text.splitlines()) if is_text and text is not None else 0
        return StatResult(
            True, path=rel, kind="file", size_bytes=len(data),
            extension=_extension(rel), line_count=line_count, is_text=is_text,
            is_symlink=is_link, symlink_target=target,
            resolved_path=resolved_rel,
            sha256=hashlib.sha256(data).hexdigest(), diagnostics=())

    def search_text(self, query: str, path: str = ".",
                    case_sensitive: bool = False,
                    extensions: Sequence[str] | None = None,
                    max_results: int | None = None) -> SearchResult:
        """Search literal text across scoped files with clipped context."""
        if not isinstance(query, str) or not query.strip() \
                or len(query) > MAX_QUERY_LENGTH \
                or any(ord(ch) < 32 or ord(ch) == 127 for ch in query):
            return SearchResult(False, query=str(query), path=str(path), diagnostics=(
                Diagnostic("INVALID_QUERY",
                           f"query must be 1 to {MAX_QUERY_LENGTH} printable characters",
                           path=str(path), field="query"),))
        if not isinstance(case_sensitive, bool):
            return SearchResult(False, query=query, path=str(path), diagnostics=(
                Diagnostic("INVALID_ARGUMENT", "case_sensitive must be a boolean",
                           path=str(path), field="case_sensitive"),))
        try:
            requested_ext = _normalize_extensions(extensions)
        except ValueError as exc:
            return SearchResult(False, query=query, path=str(path), diagnostics=(
                Diagnostic("INVALID_FILTER", str(exc),
                           path=str(path), field="extensions"),))
        if max_results is None:
            limit = self.max_results
        elif not _is_int(max_results) or not 1 <= max_results <= self.max_results:
            return SearchResult(False, query=query, path=str(path), diagnostics=(
                Diagnostic("RESULT_LIMIT_EXCEEDED",
                           f"max_results must be between 1 and {self.max_results}",
                           path=str(path), field="max_results"),))
        else:
            limit = max_results
        try:
            _, _, resolved, _ = self._existing(path)
        except FileSystemError as exc:
            return SearchResult(False, query=query, path=str(path),
                                diagnostics=(exc.diagnostic(),))
        if self.provider.is_file(resolved):
            if not self._extension_allowed(self.provider._rel_from_virtual(resolved)):
                rel = self.provider._rel_from_virtual(resolved)
                return SearchResult(False, query=query, path=rel, diagnostics=(
                    Diagnostic("DISALLOWED_EXTENSION",
                               "file extension is not in the allowlist",
                               path=rel, field="path"),))
            candidate_virtuals = [resolved]
        else:
            candidate_virtuals = [
                virtual for rel, virtual, kind, _, _ in self.provider.all_nodes()
                if kind == "file" and (
                    resolved == "/" or virtual.startswith(resolved + "/"))
            ]
        matches: list[SearchMatch] = []
        diagnostics: list[Diagnostic] = []
        files_scanned = 0
        truncated = False
        needle = query if case_sensitive else query.lower()
        for virtual in sorted(candidate_virtuals,
                              key=lambda item: self.provider._rel_from_virtual(item)):
            rel = self.provider._rel_from_virtual(virtual)
            extension = _extension(rel)
            if not self._extension_allowed(rel):
                continue
            if requested_ext is not None and extension not in requested_ext:
                continue
            data = self.provider.read_bytes(virtual)
            if len(data) > self.max_read_bytes:
                diagnostics.append(Diagnostic(
                    "SKIPPED_LARGE_FILE",
                    f"file size {len(data)} exceeds search limit {self.max_read_bytes}",
                    "warning", rel, "max_read_bytes"))
                continue
            text, error_code = _decode_text(data)
            if error_code is not None:
                diagnostics.append(Diagnostic(
                    error_code, "file skipped during text search", "warning",
                    rel, "path"))
                continue
            assert text is not None
            files_scanned += 1
            for line_number, line in enumerate(text.splitlines(), start=1):
                haystack = line if case_sensitive else line.lower()
                start = 0
                while True:
                    index = haystack.find(needle, start)
                    if index < 0:
                        break
                    if len(matches) >= limit:
                        truncated = True
                        break
                    matches.append(SearchMatch(
                        rel, line_number, index + 1,
                        _clip_line(line, index, len(query))))
                    start = index + max(1, len(needle))
                if truncated:
                    break
            if truncated:
                break
        return SearchResult(True, query=query, path=self.provider._rel_from_virtual(resolved)
                            or ".", matches=tuple(matches), match_count=len(matches),
                            files_scanned=files_scanned, truncated=truncated,
                            diagnostics=tuple(diagnostics))


def _require_tool(tool: Any) -> ScopedFileReadTool:
    if not isinstance(tool, ScopedFileReadTool):
        raise TypeError("tool must be a ScopedFileReadTool")
    return tool


def list_files(tool: ScopedFileReadTool, path: str = ".",
               pattern: str | None = None, recursive: bool = False,
               limit: int | None = None) -> ListResult:
    """Module-level capability for deterministic scoped listing."""
    return _require_tool(tool).list_files(path, pattern, recursive, limit)


def read_file(tool: ScopedFileReadTool, path: str,
              start_line: int | None = None, end_line: int | None = None,
              max_bytes: int | None = None) -> ReadResult:
    """Module-level capability for bounded scoped text reads."""
    return _require_tool(tool).read_file(path, start_line, end_line, max_bytes)


def stat_file(tool: ScopedFileReadTool, path: str) -> StatResult:
    """Module-level capability for scoped metadata inspection."""
    return _require_tool(tool).stat_file(path)


def search_text(tool: ScopedFileReadTool, query: str, path: str = ".",
                case_sensitive: bool = False,
                extensions: Sequence[str] | None = None,
                max_results: int | None = None) -> SearchResult:
    """Module-level capability for literal scoped text search."""
    return _require_tool(tool).search_text(query, path, case_sensitive,
                                           extensions, max_results)
```

## Tests

### Input

```yaml
root: "/workspace"
files:
  docs/readme.md: "# Readme\nToken budget is 120\nsecond line\n"
  docs/guide.txt: "guide token reference\n"
  src/app.py: "print('hello')\n"
path: "docs/readme.md"
```

### Expected

```yaml
ok: true
kind: file
is_text: true
```

```python
def make_fs_tool(max_read_bytes=64, max_results=10, allowed_extensions=None):
    provider = VirtualFileSystem(
        root="/workspace",
        files={
            "docs/readme.md": "# Readme\nToken budget is 120\nsecond line\n",
            "docs/guide.txt": "guide token reference\n",
            "docs/nested/note.md": "nested token note\n",
            "src/app.py": "print('hello token')\n",
            "data.bin": b"\x00\x01binary",
            "bad.txt": b"\xff\xfeinvalid",
            "large.txt": "L" * 200,
        },
        directories=["empty"],
        symlinks={
            "link_ok": "docs/readme.md",
            "link_dir": "docs",
            "link_escape": "../../etc/passwd",
            "link_loop_a": "link_loop_b",
            "link_loop_b": "link_loop_a",
            "link_dangling": "missing.txt",
        },
    )
    return ScopedFileReadTool(provider, max_read_bytes=max_read_bytes,
                              max_results=max_results,
                              allowed_extensions=allowed_extensions)


def test_list_files_basic_recursive_pattern_and_limit():
    tool = make_fs_tool()
    root = list_files(tool)
    assert root.ok is True and root.path == "."
    names = [entry.path for entry in root.entries]
    assert names == sorted(names)
    assert "docs" in names and "docs/readme.md" not in names
    assert root.count == len(root.entries)
    docs = list_files(tool, "docs")
    assert [entry.path for entry in docs.entries] == [
        "docs/guide.txt", "docs/nested", "docs/readme.md"]
    md = list_files(tool, ".", pattern="*.md", recursive=True)
    assert {entry.path for entry in md.entries} == {
        "docs/readme.md", "docs/nested/note.md"}
    limited = list_files(tool, ".", recursive=True, limit=2)
    assert limited.truncated is True and limited.count == 2
    assert limited.total_matched > 2
    empty = list_files(tool, "empty")
    assert empty.ok is True and empty.entries == ()
    file_path = list_files(tool, "docs/readme.md")
    assert file_path.ok is False
    assert file_path.diagnostics[0].code == "NOT_A_DIRECTORY"
    bad_limit = list_files(tool, ".", limit=11)
    assert bad_limit.ok is False and bad_limit.diagnostics[0].code == "RESULT_LIMIT_EXCEEDED"
    bad_pattern = list_files(tool, ".", pattern="")
    assert bad_pattern.ok is False


def test_path_traversal_outside_root_and_invalid_paths():
    tool = make_fs_tool()
    cases = [
        ("../secret", "PATH_TRAVERSAL"),
        ("docs/../../secret", "PATH_TRAVERSAL"),
        ("/workspace/../etc/passwd", "PATH_TRAVERSAL"),
        ("/etc/passwd", "PATH_OUTSIDE_ROOT"),
        ("/workspace2/file", "PATH_OUTSIDE_ROOT"),
        ("docs\\readme.md", "INVALID_PATH"),
        ("C:/secret", "INVALID_PATH"),
        ("bad\x00name", "INVALID_PATH"),
        ("a" * 600, "PATH_TOO_LONG"),
        ("", "INVALID_PATH"),
    ]
    for path, code in cases:
        result = read_file(tool, path)
        assert result.ok is False, path
        assert result.diagnostics[0].code == code, (path, result.diagnostics[0].code)
    too_long_segment = read_file(tool, "x" * 200 + ".txt")
    assert too_long_segment.diagnostics[0].code == "INVALID_PATH"
    absolute_ok = read_file(tool, "/workspace/docs/readme.md")
    assert absolute_ok.ok is True


def test_read_file_lines_encoding_and_errors():
    tool = make_fs_tool()
    full = read_file(tool, "docs/readme.md")
    assert full.ok is True
    assert full.content == "# Readme\nToken budget is 120\nsecond line\n"
    assert full.total_lines == 3 and full.line_count == 3
    assert full.start_line == 1 and full.end_line == 3
    assert full.truncated is False
    assert full.byte_size == len(full.content.encode("utf-8"))
    assert full.returned_bytes == full.byte_size
    assert len(full.sha256) == 64
    sliced = read_file(tool, "docs/readme.md", start_line=2, end_line=2)
    assert sliced.content == "Token budget is 120\n"
    assert sliced.line_count == 1 and sliced.truncated is True
    past_end = read_file(tool, "docs/readme.md", start_line=9)
    assert past_end.ok is True and past_end.content == "" and past_end.line_count == 0
    bad_range = read_file(tool, "docs/readme.md", start_line=3, end_line=2)
    assert bad_range.ok is False
    assert bad_range.diagnostics[0].code == "INVALID_LINE_RANGE"
    bad_start = read_file(tool, "docs/readme.md", start_line=0)
    assert bad_start.diagnostics[0].code == "INVALID_LINE_RANGE"
    directory = read_file(tool, "docs")
    assert directory.diagnostics[0].code == "IS_A_DIRECTORY"
    missing = read_file(tool, "docs/missing.md")
    assert missing.diagnostics[0].code == "NOT_FOUND"
    binary = read_file(tool, "data.bin")
    assert binary.diagnostics[0].code == "BINARY_FILE"
    invalid = read_file(tool, "bad.txt")
    assert invalid.diagnostics[0].code == "DECODING_ERROR"
    large = read_file(tool, "large.txt")
    assert large.diagnostics[0].code == "FILE_TOO_LARGE"
    too_much = read_file(tool, "docs/readme.md", max_bytes=100)
    assert too_much.diagnostics[0].code == "READ_LIMIT_EXCEEDED"
    assert tool.max_read_bytes == 64


def test_extension_allowlist_blocks_read_and_explicit_search():
    tool = make_fs_tool(allowed_extensions=[".md"])
    allowed = read_file(tool, "docs/readme.md")
    assert allowed.ok is True
    blocked = read_file(tool, "src/app.py")
    assert blocked.diagnostics[0].code == "DISALLOWED_EXTENSION"
    explicit_search = search_text(tool, "token", path="src/app.py")
    assert explicit_search.diagnostics[0].code == "DISALLOWED_EXTENSION"
    directory_search = search_text(tool, "token")
    assert directory_search.ok is True
    assert all(match.path.endswith(".md") for match in directory_search.matches)
    assert list_files(tool, "src").ok is True


def test_symlink_resolution_escape_loop_and_dangling():
    tool = make_fs_tool()
    via_link = read_file(tool, "link_ok")
    assert via_link.ok is True and via_link.path == "link_ok"
    assert via_link.content.startswith("# Readme")
    dir_link = list_files(tool, "link_dir")
    assert dir_link.ok is True
    assert any(entry.path == "docs/readme.md" for entry in dir_link.entries)
    search_link = search_text(tool, "guide", path="link_dir")
    assert search_link.ok is True and search_link.match_count == 1
    escape = read_file(tool, "link_escape")
    assert escape.ok is False and escape.diagnostics[0].code == "SYMLINK_ESCAPE"
    escape_stat = stat_file(tool, "link_escape")
    assert escape_stat.ok is False and escape_stat.diagnostics[0].code == "SYMLINK_ESCAPE"
    loop = read_file(tool, "link_loop_a")
    assert loop.ok is False and loop.diagnostics[0].code == "SYMLINK_LOOP"
    dangling = read_file(tool, "link_dangling")
    assert dangling.ok is False and dangling.diagnostics[0].code == "DANGLING_SYMLINK"


def test_stat_file_metadata_text_flags_and_digest():
    tool = make_fs_tool()
    info = stat_file(tool, "docs/readme.md")
    assert info.ok is True and info.kind == "file"
    assert info.size_bytes == len("# Readme\nToken budget is 120\nsecond line\n")
    assert info.extension == ".md" and info.line_count == 3
    assert info.is_text is True and info.is_symlink is False
    assert info.symlink_target is None and info.resolved_path == "docs/readme.md"
    assert len(info.sha256) == 64
    binary = stat_file(tool, "data.bin")
    assert binary.ok is True and binary.is_text is False and binary.line_count == 0
    directory = stat_file(tool, "docs")
    assert directory.ok is True and directory.kind == "dir" and directory.sha256 == ""
    link = stat_file(tool, "link_ok")
    assert link.ok is True and link.kind == "file" and link.is_symlink is True
    assert link.symlink_target == "docs/readme.md"
    assert link.resolved_path == "docs/readme.md"
    missing = stat_file(tool, "nope.txt")
    assert missing.ok is False and missing.diagnostics[0].code == "NOT_FOUND"


def test_search_text_literal_case_results_and_warnings():
    tool = make_fs_tool()
    found = search_text(tool, "token")
    assert found.ok is True
    paths = {match.path for match in found.matches}
    assert {"docs/readme.md", "docs/guide.txt", "docs/nested/note.md",
            "src/app.py"} <= paths
    assert found.files_scanned == 4
    warning_codes = {diag.code for diag in found.diagnostics}
    assert "BINARY_FILE" in warning_codes and "DECODING_ERROR" in warning_codes
    assert "SKIPPED_LARGE_FILE" in warning_codes
    sensitive = search_text(tool, "Token", case_sensitive=True)
    assert {match.path for match in sensitive.matches} == {"docs/readme.md"}
    md_only = search_text(tool, "token", extensions=[".md"])
    assert all(match.path.endswith(".md") for match in md_only.matches)
    limited = search_text(tool, "token", max_results=1)
    assert limited.match_count == 1 and limited.truncated is True
    exact_line = search_text(tool, "budget", path="docs/readme.md")
    assert exact_line.matches[0].line_number == 2
    assert exact_line.matches[0].column == 7
    assert search_text(tool, "   ").diagnostics[0].code == "INVALID_QUERY"
    assert search_text(tool, "x" * 201).diagnostics[0].code == "INVALID_QUERY"
    assert search_text(tool, "token", max_results=0).diagnostics[0].code == "RESULT_LIMIT_EXCEEDED"
    assert search_text(tool, "token", extensions=["bad ext"]).diagnostics[0].code == "INVALID_FILTER"


def test_provider_setup_and_constructor_validation():
    provider = VirtualFileSystem(root="/workspace", max_file_bytes=10)
    provider.add_file("a/b.txt", "hello")
    provider.add_directory("a")
    provider.add_symlink("link", "a/b.txt")
    for call, code in [
        (lambda: provider.add_file("a/b.txt", "x"), "ALREADY_EXISTS"),
        (lambda: provider.add_file("a", "x"), "ALREADY_EXISTS"),
        (lambda: provider.add_file("a/b.txt/child", "x"), "NOT_A_DIRECTORY"),
        (lambda: provider.add_file("/outside.txt", "x"), "PATH_OUTSIDE_ROOT"),
        (lambda: provider.add_symlink("a", "target"), "ALREADY_EXISTS"),
        (lambda: provider.add_symlink("bad", ""), "INVALID_TARGET"),
        (lambda: provider.add_file("a/big.txt", "x" * 20), "FILE_TOO_LARGE"),
    ]:
        try:
            call()
        except FileSystemError as exc:
            assert exc.code == code, (code, exc.code)
        else:
            raise AssertionError(f"expected {code}")
    assert provider.resolve_virtual("/workspace/link") == "/workspace/a/b.txt"
    try:
        provider.add_file("a/bytes.bin", 123)
    except TypeError:
        pass
    else:
        raise AssertionError("expected TypeError")
    try:
        ScopedFileReadTool(provider, max_read_bytes=0)
    except ValueError:
        pass
    else:
        raise AssertionError("expected ValueError")
    try:
        ScopedFileReadTool(provider, allowed_extensions=["bad ext"])
    except ValueError:
        pass
    else:
        raise AssertionError("expected ValueError")
    try:
        ScopedFileReadTool("not-a-provider")
    except TypeError:
        pass
    else:
        raise AssertionError("expected TypeError")
    try:
        read_file(object(), "x")
    except TypeError:
        pass
    else:
        raise AssertionError("expected TypeError")
    seeded = VirtualFileSystem(files={"seed.txt": "seeded"})
    seeded_tool = ScopedFileReadTool(seeded)
    assert read_file(seeded_tool, "seed.txt").content == "seeded"
```

## Examples

### Listing, reading lines, and metadata

```python
fs_demo_provider = VirtualFileSystem(
    root="/workspace",
    files={
        "docs/readme.md": "# Project\nStatus: active\nOwner: platform\n",
        "src/main.py": "def main():\n    return 'ok'\n",
    },
    symlinks={"latest.md": "docs/readme.md"},
)
fs_demo_tool = ScopedFileReadTool(fs_demo_provider, max_results=50)
fs_listing = fs_demo_tool.list_files(".", recursive=True)
print("entries:", [(item.path, item.kind) for item in fs_listing.entries])
fs_read = fs_demo_tool.read_file("latest.md", start_line=2, end_line=2)
print("line 2:", fs_read.content.strip(), "truncated:", fs_read.truncated)
fs_stat = fs_demo_tool.stat_file("latest.md")
print("stat:", fs_stat.kind, fs_stat.size_bytes, fs_stat.is_symlink,
      fs_stat.symlink_target, fs_stat.sha256[:12])
```

### Search with filters and summary diagnostics

```python
fs_search = fs_demo_tool.search_text("platform", extensions=[".md"])
for fs_match in fs_search.matches:
    print(fs_match.path, fs_match.line_number, fs_match.column, fs_match.line_text)
print("scanned:", fs_search.files_scanned, "matches:", fs_search.match_count)
fs_ext_only = fs_demo_tool.search_text("ok", extensions=[".py"])
print("python matches:", [(m.path, m.line_number) for m in fs_ext_only.matches])
```

### Security guard outcomes

```python
fs_guards = (
    ("traversal", lambda: fs_demo_tool.read_file("../etc/passwd")),
    ("outside", lambda: fs_demo_tool.read_file("/etc/passwd")),
    ("missing", lambda: fs_demo_tool.stat_file("missing.bin")),
)
for fs_label, fs_call in fs_guards:
    fs_result = fs_call()
    print(fs_label, fs_result.ok,
          fs_result.diagnostics[0].code if fs_result.diagnostics else "ok")
```

## Conformance

| Requirement | Status | Evidence |
|-------------|--------|----------|
| Frontmatter identity and capabilities | Conformant | `example-file-read-tool`, four declared capabilities, version `2.0.0` |
| Virtual filesystem provider | Conformant | `VirtualFileSystem` setup with files, directories, symlinks tested |
| Path traversal guard | Conformant | Relative and absolute `..` paths return `PATH_TRAVERSAL` |
| Scope containment | Conformant | Absolute paths outside `/workspace` return `PATH_OUTSIDE_ROOT` |
| Symlink guards | Conformant | Resolution, directory links, escape, loop, and dangling cases tested |
| Encoding and binary guards | Conformant | NUL and invalid UTF-8 return `BINARY_FILE` and `DECODING_ERROR` |
| Size and read caps | Conformant | Provider cap, file cap, explicit `max_bytes` cap tests |
| Extension allowlist | Conformant | Blocked direct read and explicit search, skipped during walks |
| List, read, stat, search | Conformant | Deterministic ordering, line ranges, digest, literal matches tested |
| No external side effects | Conformant | Pure in-memory provider, standard library only, no host I/O |

## Failure Modes

| Condition | Behavior | Recovery |
|-----------|----------|----------|
| Path empty, too long, non-string, control or backslash character | `ok=False` with `INVALID_PATH` or `PATH_TOO_LONG` | Supply a clean scope-relative path with forward slashes |
| Any `..` path segment | `ok=False` with `PATH_TRAVERSAL` | Remove parent traversal; use an absolute path inside root |
| Absolute path outside configured root | `ok=False` with `PATH_OUTSIDE_ROOT` | Prefix with the scope root or use a relative path |
| Missing target or broken link | `NOT_FOUND` or `DANGLING_SYMLINK` | Verify listing and link target |
| Symlink target escapes root or chain exceeds depth | `SYMLINK_ESCAPE` or `SYMLINK_LOOP` | Fix provider link target; links may not leave scope or cycle |
| Read or stat targets a directory | `IS_A_DIRECTORY` or listing `NOT_A_DIRECTORY` | Use `list_files` for directories, `read_file` for files |
| File extension outside allowlist | `DISALLOWED_EXTENSION` | Use an allowed extension or omit allowlist at setup |
| File larger than read cap or invalid `max_bytes` | `FILE_TOO_LARGE` or `READ_LIMIT_EXCEEDED` | Request a bounded range or raise configured cap within bounds |
| Invalid UTF-8 or NUL bytes | `DECODING_ERROR` or `BINARY_FILE` | Treat as binary; inspect with `stat_file` instead |
| Invalid line range | `INVALID_LINE_RANGE` | Use positive integers with `end_line` at or after `start_line` |
| Query blank, too long, or control characters | `INVALID_QUERY` | Provide 1 to 200 printable characters |
| Listing or search exceeds result cap | `ok=True` with `truncated=True` and accurate totals | Narrow pattern, path, or raise tool cap at setup |
| Provider setup duplicate, wrong parent, or oversized file | Setup raises `FileSystemError` with stable code | Fix provider construction before capability calls |

## Quick Reference

| API | Signature | Returns |
|-----|-----------|---------|
| Provider | `VirtualFileSystem(root, files, directories, symlinks, *, max_file_bytes)` | Scoped in-memory provider |
| Provider setup | `add_file`, `add_directory`, `add_symlink`, `all_nodes`, `resolve_virtual` | Mutation during setup or node inspection |
| Tool | `ScopedFileReadTool(provider=None, *, max_read_bytes=65536, max_results=100, allowed_extensions=None)` | Read-only facade |
| `list_files` | `list_files(tool, path=".", pattern=None, recursive=False, limit=None)` | `ListResult` |
| `read_file` | `read_file(tool, path, start_line=None, end_line=None, max_bytes=None)` | `ReadResult` |
| `stat_file` | `stat_file(tool, path)` | `StatResult` |
| `search_text` | `search_text(tool, query, path=".", case_sensitive=False, extensions=None, max_results=None)` | `SearchResult` |
| `FileSystemError` | `FileSystemError(code, message, path="", field="path")` | Setup/path exception with `diagnostic()` |

## Related Modules

- [Tool System](../system.mam) — composition root for this example folder
- [SQL Query Tool](./sql-query-tool.mam) — sibling read-only structured data tool
- [Web Search Tool](./search-tool.mam) — sibling search capability over an offline corpus
- [Rate-Limited HTTP Fetcher](./tool.mam) — sibling tool demonstrating diagnostics and caching

## References

- [MAM Specification](../../../../plan-doc/full-mam.md)
- [Tool templates](../../../../modules/templates/tool/)
- [Python `fnmatch` documentation](https://docs.python.org/3/library/fnmatch.html)
- [Python `hashlib` documentation](https://docs.python.org/3/library/hashlib.html)
