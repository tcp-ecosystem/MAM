---
# MAM Metadata
id: section-permissions
name: Permissions Section
version: 2.0.0
type: module

author: MAM Team

description: >
  Specifies the Permissions section of the MAM source format. The section
  declares the security permissions that a module needs and supports
  capability based security and resource management.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - spec
  - section
  - permissions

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

# Permissions Section

## Purpose

Defines the Permissions section of the MAM specification. A module uses this
section to declare what system resources and capabilities it may access so that
runtimes can sandbox execution, enforce access control, audit behavior, and
obtain informed user consent. The section is the security boundary of a module:
it states what the module is allowed to do, while the Capabilities section
separately states what the environment must provide.

The reference implementation accepts all documented source forms: bullet
declarations such as `- network` and justified declarations such as
``- `network` - Required for API calls``; scoped declarations such as
`network:https`, `filesystem:read:/app/config`, `environment:MYAPP_*`, and
`exec:python`; YAML-style mapping blocks such as `filesystem:` followed by
`- read`; and Markdown tables carrying Permission, Scope, Reason, Escalation,
Required, and Read Only columns. It validates names, scope syntax, duplicates,
conflicts, escalation modes, platform compatibility, and justification
requirements for medium and high risk permissions, then resolves declarations
against a granted permission set.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| content | string | Yes | Full MAM module text containing the Permissions section |
| granted | list, set, or mapping | No | Permissions already granted to the module |
| platform | string | No | Target platform for compatibility checks (windows, linux, mobile) |
| permissions | list | No | Parsed or raw permission entries supplied directly to validators |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| permissions | tuple | Parsed Permission records in declaration order |
| diagnostics | tuple | Deterministic Diagnostic records with stable codes and line numbers |
| valid | bool | True when no error-severity diagnostic was emitted |
| errors | tuple | Error diagnostics with codes, messages, and source lines |
| warnings | tuple | Warning diagnostics for advisory conditions |
| denied | tuple | Required permission tokens not satisfied by the granted set |
| markdown | string | Normalized Markdown fragment rendered by the documenter |

## Capabilities

### extract

Extracts the Permissions section from a module while ignoring fenced code
blocks, comments, and group headers. Parses top-level bullets, backticked
justified entries, scoped tokens, mapping keys with nested lists, and Markdown
tables, recording the source line number and syntax form for every entry.

### validate

Validates permission bases against the documented standard set and the
extended section schema enum, enforces lowercase naming and length limits,
checks scope syntax for network, filesystem, environment, exec, memory, and
extended permissions, rejects duplicates and `none` conflicts, validates
escalation modes and table fields, and reports missing justification for
medium and high risk permissions as warnings.

### resolve

Checks required permissions against a granted list, set, or mapping. Exact
grants, base grants, wildcard grants, and scoped prefix grants are supported;
explicit `base:none` denials require no grant. Optional entries are reported
separately by the report helpers.

### normalize

Canonicalizes permission bases to lowercase, trims scope, reason, and comment
text, normalizes escalation modes, strips duplicate declarations in stable
order, and preserves the original declaration order.

### document

Renders a deterministic Markdown fragment with risk labels, reasons, optional
permission grouping, and escalation annotations.

## Rules

- Declare only the permissions the module actually needs; follow the principle
  of least privilege and never request broad or unused access.
- Use lowercase permission names matching `^[a-z][a-z0-9]{0,31}$`; spaces,
  hyphens, uppercase letters, and names longer than 32 characters are invalid.
- Standard permissions are `network`, `filesystem`, `environment`, `exec`, and
  `memory`; the section schema also accepts `database`, `cache`, `queue`,
  `secrets`, `crypto`, `audio`, `camera`, `location`, `notification`,
  `clipboard`, and `ui`.
- List each permission token once; duplicates are errors even when the
  justification or comment differs.
- Use scopes to narrow access: `network:https`, `network:api.example.com`,
  `filesystem:read`, `filesystem:write:/app/data`, `environment:MYAPP_*`,
  `exec:python`, or `filesystem:read:/app/config`.
- Never combine a permission with its `:none` denial such as `network` and
  `network:none`; conflicts cause the module to be rejected.
- Document why each medium or high risk permission is needed using the
  backticked justification form ``- `network` - Required for API calls`` or a
  trailing comment; memory is low risk and justification is optional.
- Document risk levels for elevated permissions; `filesystem` and `exec` are
  high risk, `network` and `environment` are medium risk, and `memory` is low
  risk.
- Use `(none)` as the sole body of the section when no permissions are needed,
  or omit the section entirely.
- Inline `#` comments may describe conditional, optional, or platform-specific
  access such as `- filesystem  # Not available on mobile`.
- Validate permissions before publishing, audit permission usage at runtime,
  request permissions lazily when possible, and document behavior when a
  permission is denied or revoked.
- Use tables when structured metadata is needed: Permission, Scope, Reason,
  Escalation, Required, and Read Only columns are recognized.
- Escalation values must be one of `none`, `prompt`, `auto`, or `configurable`.
- Platform compatibility follows the documented matrix: `windows` and `linux`
  allow all standard permissions while `mobile` allows only `network` and
  `filesystem`.

## Workflow

```mermaid
flowchart TD
    A[MAM Content] --> B[Locate Permissions Section]
    B --> C{Section Present?}
    C -->|No| D[Return Optional Section Result]
    C -->|Yes| E[Parse Bullets Mapping and Tables]
    E --> F[Validate Names Scopes Duplicates and Conflicts]
    F --> G{Platform Provided?}
    G -->|Yes| H[Check Platform Compatibility]
    G -->|No| I[Skip Platform Check]
    H --> J{Granted Set Provided?}
    I --> J
    J -->|Yes| K[Resolve Granted Permissions]
    J -->|No| L[Skip Resolution]
    K --> M[Normalize and Document Report]
    L --> M
    D --> M
```

## Python

The reference implementation uses two contiguous standard-library blocks.

```python
"""Permissions section parser, validator, resolver, and documenter."""

from __future__ import annotations

from dataclasses import dataclass, replace
from typing import Iterable, Mapping
import re

STANDARD_PERMISSIONS = frozenset(
    {"network", "filesystem", "environment", "exec", "memory"}
)
SCHEMA_PERMISSIONS = frozenset(
    {
        "network", "filesystem", "environment", "exec", "memory",
        "database", "cache", "queue", "secrets", "crypto",
        "audio", "camera", "location", "notification", "clipboard", "ui",
    }
)
KNOWN_PERMISSIONS = SCHEMA_PERMISSIONS
RISK_LEVELS = {
    "network": "medium",
    "filesystem": "high",
    "environment": "medium",
    "exec": "high",
    "memory": "low",
    "database": "high",
    "cache": "low",
    "queue": "medium",
    "secrets": "high",
    "crypto": "high",
    "audio": "medium",
    "camera": "high",
    "location": "high",
    "notification": "low",
    "clipboard": "medium",
    "ui": "low",
}
RISK_ORDER = {"low": 0, "medium": 1, "high": 2, "unknown": 3}
JUSTIFICATION_REQUIRED = frozenset(
    base for base, risk in RISK_LEVELS.items() if risk in {"medium", "high"}
)
BROAD_PERMISSIONS = frozenset({"network", "filesystem", "exec"})
ESCALATION_MODES = frozenset({"none", "prompt", "auto", "configurable"})
PLATFORM_PERMISSIONS = {
    "windows": {"network", "filesystem", "environment", "exec", "memory"},
    "linux": {"network", "filesystem", "environment", "exec", "memory"},
    "mobile": {"network", "filesystem"},
}
MAPPING_VALUES = frozenset(
    {
        "read", "write", "none", "internet", "internal", "sandbox", "full",
        "local", "shared", "allowed", "denied", "https", "http", "dns",
        "websocket", "python", "node", "git", "npm", "sh", "bash",
    }
)
BASE_RE = re.compile(r"^[a-z][a-z0-9]{0,31}$")
TOKEN_RE = re.compile(r"^[a-z][a-z0-9]{0,31}(?::[A-Za-z0-9_./*:-]+)*$")
SECTION_HEADING = re.compile(r"^##\s+Permissions\s*$", re.I)
ANY_H2 = re.compile(r"^##\s+")
BULLET_RE = re.compile(r"^(?P<indent>[ \t]*)[-*+]\s+(?P<body>.+?)\s*$")
MAPPING_RE = re.compile(r"^(?P<key>[a-z][a-z0-9]*):\s*(?P<value>.*)$")
FENCE_RE = re.compile(r"^\s*(```|~~~)")
COMMENT_RE = re.compile(r"\s+#\s?(.*)$")
HOST_RE = re.compile(
    r"^(?:\*\.)?[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?"
    r"(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)*(?::(?:\d{1,5}|\*))?$"
)
PATH_RE = re.compile(r"^(?:/|\./|\.\./)[A-Za-z0-9_.\-/*]+$")
ENV_RE = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*\*?$")
GENERIC_SCOPE_RE = re.compile(r"^[A-Za-z0-9_./*:@-]+$")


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
class Permission:
    """A parsed permission declaration with scope and metadata."""

    token: str
    base: str
    scope: str = ""
    raw: str = ""
    reason: str = ""
    required: bool = True
    escalation: str = "prompt"
    read_only: bool = False
    paths: tuple[str, ...] = ()
    hosts: tuple[str, ...] = ()
    env_vars: tuple[str, ...] = ()
    examples: tuple[str, ...] = ()
    comment: str = ""
    source: str = "list"
    line: int = 0

    @property
    def risk(self) -> str:
        return get_risk_level(self.base)

    @property
    def optional(self) -> bool:
        return not self.required

    @property
    def denial(self) -> bool:
        return self.scope.lower() == "none" or self.token.lower().endswith(":none")


@dataclass(frozen=True)
class PermissionReport:
    """Aggregate extraction, validation, and resolution result."""

    permissions: tuple[Permission, ...]
    diagnostics: tuple[Diagnostic, ...]
    denied: tuple[str, ...] = ()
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


def get_risk_level(permission: str | Permission) -> str:
    """Return the documented risk level for a permission base."""

    base = permission.base if isinstance(permission, Permission) else permission
    return RISK_LEVELS.get(base.split(":", 1)[0].lower(), "unknown")


def _split_comment(body: str) -> tuple[str, str]:
    match = COMMENT_RE.search(body)
    if not match:
        return body.strip(), ""
    return body[: match.start()].strip(), match.group(1).strip()


def _split_cells(line: str) -> list[str]:
    return [cell.strip() for cell in line.strip().strip("|").split("|")]


def _is_separator(line: str) -> bool:
    return bool(re.match(r"^\s*\|?\s*:?-{3,}:?\s*\|", line))


def _parse_bool(value: str, default: bool = True) -> bool:
    lowered = value.strip().lower()
    if lowered in {"yes", "true", "1", "y", "required"}:
        return True
    if lowered in {"no", "false", "0", "n", "optional"}:
        return False
    return default


def _split_list(value: str) -> tuple[str, ...]:
    if not value.strip():
        return ()
    return tuple(item.strip() for item in re.split(r"[,;]", value) if item.strip())


def parse_permission(text: str, line: int = 0, source: str = "list") -> Permission:
    """Parse one permission token, optional justification, and inline comment."""

    body, comment = _split_comment(text.strip())
    reason = ""
    if " - " in body:
        head, reason = body.split(" - ", 1)
        body = head.strip()
        reason = reason.strip()
    raw_token = body.strip().strip("`").strip()
    base_part, sep, scope_part = raw_token.partition(":")
    raw_base = base_part.strip()
    base = raw_base.lower()
    scope = scope_part.strip() if sep else ""
    token = f"{raw_base}:{scope}" if sep else raw_base
    return Permission(
        token=token,
        base=base,
        scope=scope,
        raw=text.strip(),
        reason=reason,
        comment=comment,
        source=source,
        line=line,
    )
```

```python
def validate_format(permission: str) -> bool:
    """Return True when a permission token follows documented naming rules."""

    raw = permission.strip().strip("`")
    if " - " in raw:
        raw = raw.split(" - ", 1)[0].strip().strip("`")
    if not raw or " " in raw or raw != raw.strip():
        return False
    base = raw.split(":", 1)[0]
    return bool(BASE_RE.match(base)) and bool(TOKEN_RE.match(raw)) and len(raw) <= 128


def validate_scope(base: str, scope: str) -> bool:
    """Validate a scope value for a permission base."""

    if not scope:
        return True
    if scope.lower() == "none":
        return True
    base = base.lower()
    if base == "network":
        if scope.lower() in {"https", "http", "dns", "websocket", "internet", "internal"}:
            return True
        if scope == "*":
            return True
        match = HOST_RE.match(scope)
        if not match:
            return False
        if ":" in scope:
            port = scope.rsplit(":", 1)[1]
            if port.isdigit() and not 0 < int(port) <= 65535:
                return False
        return True
    if base == "filesystem":
        if scope in {"read", "write"}:
            return True
        path = scope
        for prefix in ("read:", "write:"):
            if scope.startswith(prefix):
                path = scope[len(prefix):]
                break
        return bool(PATH_RE.match(path)) and ".." not in path.split("/")
    if base == "environment":
        if scope in {"read", "write"}:
            return True
        return bool(ENV_RE.match(scope))
    if base == "exec":
        return scope in {"python", "node", "git", "npm", "sh", "bash"}
    if base == "memory":
        return scope in {"local", "shared", "sandbox", "full"}
    return bool(GENERIC_SCOPE_RE.match(scope))


def validate_permission(permission: str | Permission) -> bool:
    """Return True when a permission has a known base, valid format, and scope."""

    if isinstance(permission, Permission):
        item = permission
    else:
        item = parse_permission(permission)
    if item.base not in KNOWN_PERMISSIONS:
        return False
    if not validate_format(item.token):
        return False
    if not validate_scope(item.base, item.scope):
        return False
    if item.escalation not in ESCALATION_MODES:
        return False
    return True


def check_specificity(permission: str | Permission) -> bool:
    """Return False for broad unscoped network, filesystem, or exec grants."""

    token = permission.token if isinstance(permission, Permission) else permission.strip().strip("`")
    return token not in BROAD_PERMISSIONS


def check_justification(permission: str, line: str) -> bool:
    """Return True when a justification-required permission includes a reason."""

    base = permission.split(":", 1)[0].lower()
    if base not in JUSTIFICATION_REQUIRED:
        return True
    return " - " in line or bool(COMMENT_RE.search(line))


def check_platform(permissions: Iterable[str | Permission], platform: str) -> bool:
    """Return True when every permission is allowed on the target platform."""

    allowed = PLATFORM_PERMISSIONS.get(platform.lower(), set())
    for item in permissions:
        perm = item if isinstance(item, Permission) else parse_permission(item)
        if perm.base not in allowed:
            return False
    return True


def _coerce(items: Iterable[str | Permission]) -> list[Permission]:
    result: list[Permission] = []
    for item in items:
        if isinstance(item, Permission):
            result.append(item)
        elif isinstance(item, str):
            if item.strip().lower() in {"(none)", "none", "_none_"}:
                continue
            result.append(parse_permission(item))
    return result


def _key(perm: Permission) -> str:
    return (perm.base + (f":{perm.scope}" if perm.scope else "")).lower()


def check_duplicates(permissions: Iterable[str | Permission]) -> list[str]:
    """Return duplicate permission tokens in first-repeat order."""

    seen: set[str] = set()
    duplicates: list[str] = []
    for item in permissions:
        if isinstance(item, str):
            token = item.strip().strip("`").split(" - ", 1)[0].strip()
            key = token.lower()
        else:
            token = item.token
            key = _key(item)
        if key in seen and token not in duplicates:
            duplicates.append(token)
        seen.add(key)
    return duplicates


def check_conflicts(permissions: Iterable[str | Permission]) -> list[tuple[str, str]]:
    """Return pairs of a granted token and its conflicting `:none` denial."""

    entries = _coerce(permissions)
    by_base: dict[str, list[Permission]] = {}
    for perm in entries:
        by_base.setdefault(perm.base, []).append(perm)
    conflicts: list[tuple[str, str]] = []
    for base, members in by_base.items():
        denials = [p for p in members if p.denial]
        others = [p for p in members if not p.denial]
        for denial in denials:
            for other in others:
                conflicts.append((other.token, denial.token))
    return conflicts


def _validate_one(perm: Permission) -> list[Diagnostic]:
    diagnostics: list[Diagnostic] = []
    raw_base = perm.token.split(":", 1)[0]
    if raw_base != perm.base:
        diagnostics.append(
            Diagnostic("error", "E_CASE", f"Permission must be lowercase: {raw_base!r}", perm.line)
        )
    if not BASE_RE.match(perm.base) or len(perm.base) > 32:
        diagnostics.append(
            Diagnostic("error", "E_FORMAT", f"Invalid permission name: {perm.token!r}", perm.line)
        )
    if perm.base not in KNOWN_PERMISSIONS:
        diagnostics.append(
            Diagnostic(
                "error",
                "E_UNKNOWN_PERMISSION",
                f"Unknown permission: {perm.base or '(empty)'}",
                perm.line,
            )
        )
    elif not validate_format(perm.token.lower() if raw_base != perm.base else perm.token):
        diagnostics.append(
            Diagnostic("error", "E_FORMAT", f"Invalid permission token: {perm.token!r}", perm.line)
        )
    if perm.scope and not validate_scope(perm.base, perm.scope):
        diagnostics.append(
            Diagnostic(
                "error",
                "E_INVALID_SCOPE",
                f"Invalid scope {perm.scope!r} for permission {perm.base!r}",
                perm.line,
            )
        )
    if len(perm.reason) > 256:
        diagnostics.append(
            Diagnostic("error", "E_REASON_LENGTH", "Permission reason exceeds 256 characters", perm.line)
        )
    if perm.escalation not in ESCALATION_MODES:
        diagnostics.append(
            Diagnostic(
                "error",
                "E_ESCALATION",
                f"Invalid escalation mode: {perm.escalation!r}",
                perm.line,
            )
        )
    if perm.paths and perm.base != "filesystem":
        diagnostics.append(
            Diagnostic(
                "warning",
                "W_FIELD_MISMATCH",
                "The paths field applies only to filesystem permissions",
                perm.line,
            )
        )
    if perm.hosts and perm.base != "network":
        diagnostics.append(
            Diagnostic(
                "warning",
                "W_FIELD_MISMATCH",
                "The hosts field applies only to network permissions",
                perm.line,
            )
        )
    if perm.env_vars and perm.base != "environment":
        diagnostics.append(
            Diagnostic(
                "warning",
                "W_FIELD_MISMATCH",
                "The env_vars field applies only to environment permissions",
                perm.line,
            )
        )
    if perm.read_only and perm.base not in {"filesystem", "database"}:
        diagnostics.append(
            Diagnostic(
                "warning",
                "W_READ_ONLY_IGNORED",
                f"read_only has no effect for permission {perm.base!r}",
                perm.line,
            )
        )
    if perm.required and perm.risk in {"medium", "high"} and not (perm.reason or perm.comment):
        diagnostics.append(
            Diagnostic(
                "warning",
                "W_MISSING_JUSTIFICATION",
                f"{perm.base} permission should document why it is needed",
                perm.line,
            )
        )
    if perm.token in BROAD_PERMISSIONS and not perm.denial:
        diagnostics.append(
            Diagnostic(
                "warning",
                "W_BROAD_PERMISSION",
                f"Prefer a scoped permission instead of broad {perm.token!r}",
                perm.line,
            )
        )
    return diagnostics


def validate_permissions(permissions: Iterable[str | Permission]) -> list[Diagnostic]:
    """Validate permission entries and return deterministic diagnostics."""

    entries = _coerce(permissions)
    diagnostics: list[Diagnostic] = []
    seen: dict[str, Permission] = {}
    for perm in entries:
        diagnostics.extend(_validate_one(perm))
        key = _key(perm)
        if key in seen:
            diagnostics.append(
                Diagnostic(
                    "error",
                    "E_DUPLICATE",
                    f"Duplicate permission {perm.token!r} (first declared at line {seen[key].line})",
                    perm.line,
                )
            )
        else:
            seen[key] = perm
    for other_token, denial_token in check_conflicts(entries):
        line = next((p.line for p in entries if p.token == denial_token), 0)
        diagnostics.append(
            Diagnostic(
                "error",
                "E_CONFLICT",
                f"Permission {other_token!r} conflicts with {denial_token!r}",
                line,
            )
        )
    return diagnostics


class PermissionChecker:
    """Checks required permissions against a granted permission set."""

    def __init__(self, granted: Iterable[str] | Mapping[str, object] | str):
        if isinstance(granted, str):
            raw = {granted}
        elif isinstance(granted, Mapping):
            raw = {str(key) for key in granted.keys()}
        else:
            raw = {str(item) for item in granted}
        self.granted = frozenset(self._canonical_token(item) for item in raw if item.strip())

    @staticmethod
    def _canonical_token(value: str) -> str:
        token = value.strip().strip("`")
        base, sep, scope = token.partition(":")
        return base.strip().lower() + (f":{scope.strip()}" if sep else "")

    def is_granted(self, permission: str | Permission) -> bool:
        """Return True when the granted set satisfies one permission."""

        perm = permission if isinstance(permission, Permission) else parse_permission(permission)
        if perm.denial:
            return True
        if "*" in self.granted:
            return True
        token = self._canonical_token(perm.token)
        base = perm.base.lower()
        if token in self.granted or base in self.granted:
            return True
        for grant in self.granted:
            if grant.endswith(":*"):
                prefix = grant[:-1]
                if token == grant[:-2] or token.startswith(prefix):
                    return True
            if token.startswith(grant + ":") or token.startswith(grant + "/"):
                return True
        return False

    def check(self, required: Iterable[str | Permission]) -> list[str]:
        """Return required permission tokens not covered by the granted set."""

        denied: list[str] = []
        for item in required:
            perm = item if isinstance(item, Permission) else parse_permission(item)
            if not self.is_granted(perm):
                denied.append(perm.token)
        return denied


def parse_permissions(body: str, start_line: int = 1) -> list[Permission]:
    """Parse a Permissions section body into ordered Permission records."""

    lines = body.splitlines()
    entries: list[Permission] = []
    in_fence = False
    current_map: tuple[str, int] | None = None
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
        if stripped.startswith("#") and not stripped.startswith("# "):
            index += 1
            continue
        if stripped.startswith("|") and index + 1 < len(lines) and _is_separator(lines[index + 1]):
            headers = [h.lower().replace(" ", "_").replace("-", "_") for h in _split_cells(raw)]
            index += 2
            while index < len(lines) and lines[index].strip().startswith("|"):
                row_line = start_line + index
                cells = _split_cells(lines[index])
                record = dict(zip(headers, cells))
                perm = _permission_from_record(record, row_line)
                if perm is not None:
                    entries.append(perm)
                index += 1
            current_map = None
            continue
        mapping = MAPPING_RE.match(raw) if not raw.startswith((" ", "\t")) else None
        if mapping and (mapping.group("key") in KNOWN_PERMISSIONS or mapping.group("key") == "python"):
            key = mapping.group("key")
            value = mapping.group("value").strip()
            if value:
                values = value.strip("[]").split(",") if value.startswith("[") else [value]
                for item in values:
                    if item.strip():
                        token = f"{key}:{item.strip()}"
                        entries.append(parse_permission(token, lineno, "mapping"))
                current_map = None
            else:
                current_map = (key, lineno)
            index += 1
            continue
        bullet = BULLET_RE.match(raw)
        if bullet and current_map and bullet.group("indent"):
            token = f"{current_map[0]}:{bullet.group('body').strip().strip('`')}"
            entries.append(parse_permission(token, lineno, "mapping"))
            index += 1
            continue
        if stripped.lower() in {"(none)", "_none_"}:
            current_map = None
            index += 1
            continue
        if bullet and not bullet.group("indent"):
            current_map = None
            body = bullet.group("body").strip()
            if body.lower() not in {"(none)", "none"}:
                entries.append(parse_permission(body, lineno, "list"))
        index += 1
    return entries


def _permission_from_record(record: Mapping[str, str], line: int) -> Permission | None:
    raw_perm = record.get("permission") or record.get("name") or ""
    raw_perm = raw_perm.strip().strip("`")
    if not raw_perm:
        return None
    base, sep, existing_scope = raw_perm.partition(":")
    raw_base = base.strip()
    base_lower = raw_base.lower()
    scope_cell = (record.get("scope") or "").strip().strip("`")
    scope = scope_cell or existing_scope.strip()
    token = f"{raw_base}:{scope}" if scope else raw_base
    reason = (record.get("reason") or "").strip()
    required = _parse_bool(record.get("required", "yes"), True)
    escalation = (record.get("escalation") or "prompt").strip().lower()
    read_only = _parse_bool(record.get("read_only", "no"), False)
    return Permission(
        token=token,
        base=base_lower,
        scope=scope,
        raw="|".join(record.values()),
        reason=reason,
        required=required,
        escalation=escalation,
        read_only=read_only,
        paths=_split_list(record.get("paths", "")),
        hosts=_split_list(record.get("hosts", "")),
        env_vars=_split_list(record.get("env_vars", "")),
        examples=_split_list(record.get("examples", "")),
        source="table",
        line=line,
    )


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


def extract_permissions(content: str) -> list[Permission]:
    """Extract permission declarations from the Permissions section."""

    section_lines, found = _locate_section(content)
    if not found:
        return []
    if not section_lines:
        return []
    start = section_lines[0][0]
    body = "\n".join(line for _, line in section_lines)
    return parse_permissions(body, start_line=start)


def normalize_permissions(permissions: Iterable[str | Permission]) -> list[Permission]:
    """Canonicalize and deduplicate permissions in stable declaration order."""

    result: list[Permission] = []
    seen: set[str] = set()
    for perm in _coerce(permissions):
        base = perm.base.lower()
        scope = perm.scope.strip()
        canonical = replace(
            perm,
            token=f"{base}:{scope}" if scope else base,
            base=base,
            scope=scope,
            reason=perm.reason.strip(),
            comment=perm.comment.strip(),
            escalation=perm.escalation.strip().lower(),
            paths=tuple(p.strip() for p in perm.paths if p.strip()),
            hosts=tuple(h.strip() for h in perm.hosts if h.strip()),
            env_vars=tuple(v.strip() for v in perm.env_vars if v.strip()),
            examples=tuple(e.strip() for e in perm.examples if e.strip()),
        )
        key = _key(canonical)
        if key not in seen:
            seen.add(key)
            result.append(canonical)
    return result


def _render_permission(perm: Permission) -> str:
    risk = get_risk_level(perm)
    line = f"- `{perm.token}` ({risk} risk)"
    if perm.required is False:
        line += " (optional)"
    if perm.reason:
        line += f" - {perm.reason}"
    if perm.comment:
        line += f" [{perm.comment}]"
    if perm.escalation != "prompt":
        line += f" (escalation: {perm.escalation})"
    return line


def document_permissions(permissions: Iterable[str | Permission]) -> str:
    """Render permissions into deterministic Markdown documentation."""

    items = _coerce(permissions)
    lines = ["# Required Permissions", ""]
    if not items:
        lines.extend(["_No permissions declared._", ""])
        return "\n".join(lines)
    required = [p for p in items if p.required]
    optional = [p for p in items if not p.required]
    if required:
        lines.extend(_render_permission(perm) for perm in required)
        lines.append("")
    if optional:
        lines.extend(["## Optional", ""])
        lines.extend(_render_permission(perm) for perm in optional)
        lines.append("")
    return "\n".join(lines)


def analyze_permissions(
    content: str,
    granted: Iterable[str] | Mapping[str, object] | None = None,
    platform: str | None = None,
) -> PermissionReport:
    """Extract, validate, check platform compatibility, and resolve permissions."""

    section_lines, found = _locate_section(content)
    if not found:
        return PermissionReport(
            permissions=(),
            diagnostics=(
                Diagnostic(
                    "warning",
                    "MISSING_SECTION",
                    "No ## Permissions section found; the section is optional",
                ),
            ),
            denied=(),
            section_found=False,
        )
    entries = extract_permissions(content)
    diagnostics: list[Diagnostic] = []
    if not entries:
        body_text = "\n".join(line for _, line in section_lines).strip().lower()
        has_none = "(none)" in body_text or "_none_" in body_text
        if not has_none:
            line = section_lines[0][0] if section_lines else 0
            diagnostics.append(
                Diagnostic(
                    "error",
                    "E_EMPTY_SECTION",
                    "Permissions section contains no permission entries",
                    line,
                )
            )
    else:
        body_text = "\n".join(line for _, line in section_lines).lower()
        if "(none)" in body_text or "_none_" in body_text:
            line = section_lines[0][0] if section_lines else 0
            diagnostics.append(
                Diagnostic(
                    "warning",
                    "W_NONE_WITH_ENTRIES",
                    "(none) marker should not be combined with permission entries",
                    line,
                )
            )
    diagnostics.extend(validate_permissions(entries))
    if platform is not None:
        allowed = PLATFORM_PERMISSIONS.get(platform.lower(), set())
        for perm in entries:
            if perm.base not in allowed and not perm.denial:
                diagnostics.append(
                    Diagnostic(
                        "error",
                        "E_PLATFORM_UNSUPPORTED",
                        f"Permission {perm.token!r} is not available on platform {platform!r}",
                        perm.line,
                    )
                )
    denied: tuple[str, ...] = ()
    if granted is not None:
        denied = tuple(PermissionChecker(granted).check(entries))
    return PermissionReport(
        permissions=tuple(entries),
        diagnostics=tuple(diagnostics),
        denied=denied,
        section_found=True,
    )
```

## Tests

### Input

```yaml
content: |
  ## Permissions

  - `network` - Required for API calls
  - `filesystem:read:/app/config` - Required for configuration
  - memory
granted: [network, filesystem, memory]
platform: linux
```

### Expected

```yaml
valid: true
denied: []
errors: []
```

```python
def test_permission_names_and_scopes():
    assert validate_permission("network")
    assert validate_permission("network:https")
    assert validate_permission("network:api.example.com")
    assert validate_permission("filesystem:read:/app/config")
    assert validate_permission("environment:MYAPP_*")
    assert validate_permission("exec:python")
    assert validate_permission("memory")
    assert validate_permission("database")
    assert not validate_permission("Network")
    assert not validate_permission("file system")
    assert not validate_permission("unknown")
    assert not validate_permission("network:https:bad")
    assert not validate_permission("exec:ruby")
    assert not validate_permission("filesystem:read:/../secret")
    assert not validate_permission("network:bad host")
    assert validate_format("network") and not validate_format("network space")
    assert get_risk_level("exec") == "high"
    assert get_risk_level("memory") == "low"
    assert get_risk_level("database") == "high"


def test_parse_extract_list_mapping_and_table():
    sample = """## Permissions

# Network
- `network` - Required for API calls
- filesystem:read:/app/config  # Read configuration
- `exec` - HIGH RISK: Requires approval

# Mapping form
network:
  - internet
environment:
  - read

| Permission | Scope | Reason | Escalation | Required |
|------------|-------|--------|------------|----------|
| filesystem | ./data/** | Read input data | prompt | yes |
| memory | | Large dataset | none | no |
"""
    report = analyze_permissions(sample)
    assert report.valid, [d.format() for d in report.errors]
    tokens = [p.token for p in report.permissions]
    assert tokens == [
        "network", "filesystem:read:/app/config", "exec",
        "network:internet", "environment:read",
        "filesystem:./data/**", "memory",
    ]
    assert report.permissions[0].reason == "Required for API calls"
    assert report.permissions[1].comment == "Read configuration"
    assert report.permissions[5].reason == "Read input data"
    assert report.permissions[5].read_only is False
    assert report.permissions[6].required is False
    assert report.permissions[6].escalation == "none"
    codes = {d.code for d in report.diagnostics}
    assert "W_MISSING_JUSTIFICATION" in codes
    assert "W_BROAD_PERMISSION" in codes


def test_validation_duplicates_conflicts_and_errors():
    sample = """## Permissions

- network
- network
- filesystem
- filesystem:none
- bad name
- Network:https
- exec:ruby
- memory:invalid

| Permission | Escalation | Required | Reason |
|------------|------------|----------|--------|
| network | sometimes | maybe | too short ok |
| filesystem | prompt | yes | x |
"""
    report = analyze_permissions(sample)
    codes = {d.code for d in report.errors}
    assert not report.valid
    assert {"E_DUPLICATE", "E_CONFLICT", "E_FORMAT", "E_UNKNOWN_PERMISSION",
            "E_CASE", "E_INVALID_SCOPE", "E_ESCALATION"} <= codes
    assert check_duplicates(["a", "a", "b"]) == ["a"]
    assert check_conflicts(["network", "network:none"]) == [("network", "network:none")]
    assert not check_specificity("filesystem")
    assert check_specificity("filesystem:read")
    assert check_justification("network", "- network - API access")
    assert not check_justification("network", "- network")
    assert check_justification("memory", "- memory")


def test_resolution_platform_normalize_and_document():
    entries = extract_permissions(
        "## Permissions\n\n- `network:https` - API\n"
        "- `filesystem:read:/app/config` - Config\n"
        "- `memory` - Cache\n"
    )
    checker = PermissionChecker(["network", "filesystem", "memory"])
    assert checker.check(entries) == []
    assert PermissionChecker(["filesystem:read", "memory"]).check(entries) == ["network:https"]
    assert PermissionChecker(["network:https", "filesystem:read:/app", "memory"]).check(entries) == []
    assert PermissionChecker(["*"]).check(entries) == []
    assert check_platform(entries, "mobile") is False
    assert check_platform(entries, "linux") is True
    assert check_platform(["network"], "mobile") is True
    normalized = normalize_permissions(entries + [parse_permission("Network:https")])
    assert len(normalized) == 3
    docs = document_permissions(normalized)
    assert "Required Permissions" in docs and "(medium risk)" in docs
    assert "`memory` (low risk)" in docs
    report = analyze_permissions(
        "## Permissions\n\n- `network` - API\n- memory\n",
        granted={"network": True, "memory": True},
        platform="linux",
    )
    assert report.valid and report.denied == ()
    missing = analyze_permissions("## Purpose\n\nNo permissions.\n")
    assert missing.valid and not missing.section_found
    assert missing.diagnostics[0].code == "MISSING_SECTION"
    none_body = analyze_permissions("## Permissions\n\n(none)\n")
    assert none_body.valid and none_body.permissions == ()
    empty = analyze_permissions("## Permissions\n\n")
    assert not empty.valid and empty.errors[0].code == "E_EMPTY_SECTION"
    fenced = analyze_permissions("## Permissions\n\n```markdown\n- network\n```\n")
    assert not fenced.valid and fenced.permissions == ()


if __name__ == "__main__":
    tests = sorted(
        (name, obj)
        for name, obj in globals().items()
        if name.startswith("test_") and callable(obj)
    )
    for name, fn in tests:
        fn()
        print("PASS", name)
    print(f"{len(tests)} permission tests passed")
```

## Examples

### Network access with justification

```markdown
## Permissions

- `network` - Required for OAuth callbacks
- `filesystem` - Required for key storage
```

### Scoped network and filesystem grants

```markdown
## Permissions

- `network:https` - HTTPS only
- `network:api.example.com` - Specific API host
- `filesystem:read:/app/config` - Read configuration
- `filesystem:write:/app/data` - Write output data
```

### Mapping form

```markdown
## Permissions

filesystem:
  - read
network:
  - internet
environment:
  - read
```

### Structured table form

```markdown
## Permissions

| Permission | Scope | Reason | Escalation | Required |
|------------|-------|--------|------------|----------|
| filesystem | ./data/** | Read input data files | prompt | yes |
| network | api.example.com | Call external API | prompt | yes |
| environment | API_KEY | API authentication | configurable | no |
```

### Conditional and platform notes

```markdown
## Permissions

- network  # Required if remote storage enabled
- filesystem  # Not available on mobile
- memory  # Optional, for large datasets
```

### Conflicting entries

```markdown
## Permissions

- network
- network:none  # Conflict - module will be rejected
```

The analyzer emits `E_CONFLICT` because the same permission base is both granted
and explicitly denied.

### Programmatic use

```python
sample = "## Permissions\n\n- `network:https` - API access\n- memory\n"
report = analyze_permissions(sample, granted=["network"], platform="linux")
print([(p.token, p.risk) for p in report.permissions])
print(report.valid, report.denied)
```

## Conformance

| Level | Required Behavior | Reference Evidence | Status |
|-------|-------------------|--------------------|--------|
| Basic | Parse bullet, backticked justification, mapping, and table entries | test_parse_extract_list_mapping_and_table | Required |
| Standard | Reject invalid names, scopes, duplicates, conflicts, and bad escalation | test_validation_duplicates_conflicts_and_errors | Required |
| Strict | Emit warnings for missing justification and broad permissions | validate_permissions | Required |
| Extended | Resolve granted sets, platform compatibility, normalization, documentation | test_resolution_platform_normalize_and_document | Required |

## Failure Modes

| Failure | Cause | Detection | Recovery |
|---------|-------|-----------|----------|
| Unknown permission | Base is not a standard or schema permission | `E_UNKNOWN_PERMISSION` diagnostic | Use a documented base or a scoped standard permission |
| Invalid name format | Uppercase, spaces, or overlong base | `E_CASE` or `E_FORMAT` diagnostic | Use lowercase alphanumeric names of at most 32 characters |
| Invalid scope | Command or path violates the documented scope grammar | `E_INVALID_SCOPE` diagnostic | Use `read`, `write`, a safe path, a hostname, or an allowed command |
| Duplicate entry | Same token listed twice | `E_DUPLICATE` diagnostic | Keep one declaration and merge its justification |
| Permission conflict | Base permission paired with `base:none` | `E_CONFLICT` diagnostic | Remove the denial or the conflicting grant |
| Missing justification | Medium or high risk grant without reason or comment | `W_MISSING_JUSTIFICATION` warning | Add a backticked reason or trailing comment |
| Broad permission | Bare `network`, `filesystem`, or `exec` | `W_BROAD_PERMISSION` warning | Narrow with a scope such as `network:https` |
| Platform mismatch | Permission not allowed on target platform | `E_PLATFORM_UNSUPPORTED` diagnostic | Choose a supported permission set or target platform |
| Empty section | Heading present with no entries and no `(none)` marker | `E_EMPTY_SECTION` diagnostic | Add entries, write `(none)`, or omit the section |
| Denied grant | Required token absent from granted set | `denied` result from checker | Grant the permission or mark the entry optional |

## Quick Reference

| Item | Syntax or Value | Notes |
|------|-----------------|-------|
| Standard permission | `network`, `filesystem`, `environment`, `exec`, `memory` | Risk levels medium, high, medium, high, low |
| Extended permission | `database`, `cache`, `queue`, `secrets`, `crypto` | Accepted by section schema enum |
| Network scope | `network:https`, `network:api.example.com` | Keywords or host patterns with optional port |
| Filesystem scope | `filesystem:read:/app/config` | Read, write, or path-scoped access |
| Environment scope | `environment:MYAPP_*` | Exact variable name or trailing wildcard |
| Exec scope | `exec:python` | python, node, git, npm, sh, bash |
| Justification | ``- `network` - Required for API calls`` | Required for medium and high risk grants |
| Mapping form | `filesystem:` followed by `- read` | YAML-style section body |
| Table columns | Permission, Scope, Reason, Escalation, Required | Read Only and list columns also accepted |
| Escalation values | none, prompt, auto, configurable | Default is prompt |
| Key diagnostic codes | E_UNKNOWN_PERMISSION, E_INVALID_SCOPE, E_DUPLICATE, E_CONFLICT | Stable codes with line numbers |

## Related Modules

- [Capabilities](./capabilities.mam): Environment prerequisites distinct from security grants.
- [Dependencies](./dependencies.mam): Package dependencies and version constraints.
- [Metadata](./metadata.mam): Front matter permission declarations and module identity.
- [Python](./python.mam): Code blocks executed inside the permission sandbox.
- [Tests](./tests.mam): Validation test conventions for security declarations.
- [References](./references.mam): Security standards and documentation links.

## References

- [MAM Specification](../SPEC.md): Canonical source format and section ordering.
- [Permissions Section Reference](./permissions.md): Detailed syntax, examples, and FAQ.
- [Permissions JSON Schema](../schema/sections/permissions.schema.json): Structured section schema.
- [Permissions Grammar](../grammar/permissions-grammar.bnf): Permissions section BNF grammar.
- [Section Grammar](../grammar/section-grammar.bnf): Shared section content grammar.
- [Principle of Least Privilege](https://en.wikipedia.org/wiki/Principle_of_least_privilege): Security design principle.
- [Capability-Based Security](https://en.wikipedia.org/wiki/Capability-based_security): Access control model.
