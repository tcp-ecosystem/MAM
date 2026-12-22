---
# MAM Metadata
id: grammar-permissions
name: Permissions Grammar
version: 2.0.0
type: module

author: MAM Team

description: >
  Describes the grammar of the MAM permissions section: the security grants a
  module requests from its execution environment. Parses scoped and justified
  entries, validates bases, actions, resources, wildcards, duplicates, and
  conflicts, and assesses the highest declared risk level.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - grammar
  - permissions

capabilities:
  - parse
  - validate
  - assess

permissions:
  filesystem:
    - read
---

# Permissions Grammar

## Purpose

Describes the grammar of the MAM permissions section, a markdown bullet list
that declares the security grants a module needs: network, filesystem,
environment, exec, and memory. Permissions are explicit security requests and
are distinct from capabilities, which are functional prerequisites.

This module parses permissions blocks into typed `Permission` records with
normalized bases, scope tuples, justification text, risk levels, and source
line numbers. It validates base names, action and resource scopes, wildcard
policy, duplicates, conflicts, and optional justification requirements for high
risk grants. Risk assessment returns the highest risk across all entries.

## Inputs

| Name | Type | Required | Description |
|------|------|--------|-------------|
| document | string | Yes | Permissions section text to parse or validate |
| strict | bool | No | Reject duplicate permission entries (default: true) |
| require_justifications | bool | No | Require reasons for high risk permissions (default: false) |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| permissions | list | Parsed permission names in declaration order |
| entries | list | Structured permission records with base, scopes, and risk |
| valid | bool | Whether all permissions are well formed |
| errors | list | Rendered validation diagnostic messages |
| risk | string | Highest risk level declared: none, low, medium, or high |

## Capabilities

### parse

Parse a permissions bullet list into `Permission` records. Supports plain
entries, colon-separated scopes, resource paths and environment patterns, and
justified entries written as `` `permission` - reason ``. Records preserve raw
scope spelling, lowercased base names, and source line numbers.

### validate

Check each permission base, action, resource syntax, wildcard policy,
duplicate entries, conflicting `none` declarations, and optional
justifications for high risk grants. Validation never raises; it returns a
`ValidationResult` with structured diagnostics, rendered errors, and risk.

### assess

Report the highest risk level among all declared permissions. Base risk levels
are memory low, network and environment medium, and filesystem and exec high.
An empty permissions section assesses as none.

## Rules

- Permission entries are markdown bullets beginning with `- `.
- Valid base permissions are network, filesystem, environment, exec, and memory.
- Permissions are case insensitive for base and action names.
- Base names must be from the valid list; unknown bases are rejected.
- Plain entries are `<base>` or `<base>:<scope>` with colon-separated scopes.
- Justified entries use backticks around the permission followed by ` - reason`.
- Filesystem scopes accept read, write, none, local, shared, sandbox, or an absolute safe path.
- Filesystem paths must start with `/` and must not contain traversal segments.
- Network scopes accept http, https, dns, websocket, internet, internal, local, none, or hostnames.
- Environment scopes accept read, write, none, or environment variable prefixes ending in `*`.
- Exec scopes accept python, node, git, npm, sh, and bash commands.
- Memory scopes accept local, shared, read, write, and none.
- Wildcards are rejected everywhere except trailing environment variable prefixes.
- Duplicate normalized entries are rejected in strict mode.
- A `none` scope conflicts with any other permission for the same base.
- High risk permissions should carry justifications; strict policy can require them.
- Validation never raises and parsing has no external side effects.

## Workflow

```mermaid
flowchart TD
    A[Permissions Section] --> B[Scan Bullet Lines]
    B --> C[Parse Entry and Justification]
    C --> D[Validate Base and Scopes]
    D --> E[Detect Duplicates and Conflicts]
    E --> F[Assess Risk Level]
    F --> G{Errors?}
    G -->|Yes| H[Return Invalid Report]
    G -->|No| I[Return Valid Report]
    H --> J[Output]
    I --> J
```

## Python

```python
"""Reference implementation of the MAM permissions grammar."""

import re
from dataclasses import dataclass, field
from typing import Any, Sequence

VALID_BASES = frozenset({"network", "filesystem", "environment", "exec", "memory"})
HIGH_RISK_BASES = frozenset({"filesystem", "exec"})
RISK_BY_BASE = {
    "network": "medium",
    "filesystem": "high",
    "environment": "medium",
    "exec": "high",
    "memory": "low",
}
RISK_ORDER = {"none": 0, "low": 1, "medium": 2, "high": 3}
NETWORK_SCOPES = frozenset({
    "http", "https", "dns", "websocket", "internet", "internal", "local", "none",
})
FILESYSTEM_SCOPES = frozenset({"read", "write", "none", "local", "shared", "sandbox"})
ENVIRONMENT_SCOPES = frozenset({"read", "write", "none"})
EXEC_COMMANDS = frozenset({"python", "node", "git", "npm", "sh", "bash"})
MEMORY_SCOPES = frozenset({"local", "shared", "read", "write", "none"})
MAX_EXPRESSION_LENGTH = 256
DNS_NAME = re.compile(r"^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$")
PATH_PATTERN = re.compile(r"^/[A-Za-z0-9._/-]*$")
ENV_PATTERN = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*\*?$")
JUSTIFIED_PATTERN = re.compile(r"^`([^`]+)`(?:\s+-\s+(.+))?$")


@dataclass(frozen=True)
class Diagnostic:
    """Single validation finding with a stable code and optional line."""

    code: str
    message: str
    line: int | None = None

    def render(self) -> str:
        return f"{self.message} (line {self.line})" if self.line else self.message


@dataclass(frozen=True)
class Permission:
    """Parsed permission declaration."""

    raw: str
    name: str
    base: str
    scopes: tuple[str, ...]
    justification: str
    justified: bool
    line: int
    well_formed: bool
    risk: str

    @property
    def normalized(self) -> str:
        return self.name.casefold()


@dataclass(frozen=True)
class ParsedSection:
    """Parse result including malformed-line diagnostics."""

    permissions: tuple[Permission, ...]
    diagnostics: tuple[Diagnostic, ...]


@dataclass
class ValidationResult:
    """Validation outcome for a permissions section."""

    permissions: list[str]
    entries: list[Permission]
    valid: bool
    errors: list[str]
    diagnostics: list[Diagnostic] = field(default_factory=list)
    risk: str = "none"

    def to_dict(self) -> dict[str, Any]:
        return {
            "permissions": list(self.permissions),
            "valid": self.valid,
            "errors": list(self.errors),
            "risk": self.risk,
        }


def _validate_scopes(
    base: str, scopes: Sequence[str], line_no: int, diagnostics: list[Diagnostic]
) -> None:
    def add(message: str, code: str = "PERM_ACTION") -> None:
        diagnostics.append(Diagnostic(code, message, line_no))

    for scope in scopes:
        lowered = scope.lower()
        if "*" in scope:
            if base == "environment" and ENV_PATTERN.match(scope):
                continue
            add("Wildcard permissions are not allowed")
            continue
        if base == "network":
            if lowered in NETWORK_SCOPES or DNS_NAME.match(lowered):
                continue
            add(f"Unknown permission action: {scope}")
        elif base == "filesystem":
            if lowered in FILESYSTEM_SCOPES:
                continue
            if scope.startswith("/"):
                segments = scope.split("/")
                if not PATH_PATTERN.match(scope) or ".." in segments:
                    add(f"Invalid filesystem path: {scope}", "PERM_PATH")
                continue
            add(f"Unknown permission action: {scope}")
        elif base == "environment":
            if lowered in ENVIRONMENT_SCOPES or ENV_PATTERN.match(scope):
                continue
            add(f"Unknown permission action: {scope}")
        elif base == "exec":
            if lowered in EXEC_COMMANDS:
                continue
            add(f"Unknown permission action: {scope}")
        elif base == "memory":
            if lowered in MEMORY_SCOPES:
                continue
            add(f"Unknown permission action: {scope}")


def _parse_item(payload: str, line_no: int) -> tuple[Permission | None, list[Diagnostic]]:
    diagnostics: list[Diagnostic] = []
    rest = payload.strip()
    if not rest:
        diagnostics.append(Diagnostic("PERM_NAME", "Missing permission name", line_no))
        return None, diagnostics
    justified = False
    justification = ""
    expression = rest
    if rest.startswith("`"):
        match = JUSTIFIED_PATTERN.match(rest)
        if not match:
            diagnostics.append(Diagnostic(
                "PERM_JUSTIFIED",
                "Malformed justified permission: use `name` - reason",
                line_no,
            ))
            return None, diagnostics
        expression = match.group(1).strip()
        justification = (match.group(2) or "").strip()
        justified = True
        if not justification:
            diagnostics.append(Diagnostic(
                "PERM_JUSTIFIED", "Malformed justified permission: missing reason", line_no
            ))
    if not expression:
        diagnostics.append(Diagnostic("PERM_NAME", "Missing permission name", line_no))
        return None, diagnostics
    if any(char.isspace() for char in expression):
        diagnostics.append(Diagnostic(
            "PERM_NAME", f"Invalid permission name: {expression}", line_no
        ))
    if len(expression) > MAX_EXPRESSION_LENGTH:
        diagnostics.append(Diagnostic(
            "PERM_NAME",
            f"Invalid permission name: exceeds {MAX_EXPRESSION_LENGTH} characters",
            line_no,
        ))
    segments = expression.split(":")
    if any(segment == "" for segment in segments):
        diagnostics.append(Diagnostic(
            "PERM_NAME", f"Invalid permission name: {expression}", line_no
        ))
        segments = [segment for segment in segments if segment] or [""]
    base_raw = segments[0]
    base = base_raw.lower()
    scopes = tuple(segments[1:]) if len(segments) > 1 else ()
    if base not in VALID_BASES:
        diagnostics.append(Diagnostic(
            "PERM_SCOPE", f"Unknown permission scope: {base_raw}", line_no
        ))
    else:
        _validate_scopes(base, scopes, line_no, diagnostics)
        lowered_scopes = [scope.lower() for scope in scopes]
        if "none" in lowered_scopes and len(lowered_scopes) > 1:
            diagnostics.append(Diagnostic(
                "PERM_CONFLICT",
                f"Conflicting permission scopes: {expression}",
                line_no,
            ))
    unique: list[Diagnostic] = []
    seen: set[tuple[str, str]] = set()
    for item in diagnostics:
        key = (item.code, item.message)
        if key not in seen:
            seen.add(key)
            unique.append(item)
    return Permission(
        raw=expression,
        name=expression,
        base=base,
        scopes=scopes,
        justification=justification,
        justified=justified,
        line=line_no,
        well_formed=not unique,
        risk=RISK_BY_BASE.get(base, "unknown"),
    ), unique


def parse_section(document: str) -> ParsedSection:
    """Parse a permissions section with diagnostics for malformed lines."""
    if not isinstance(document, str):
        raise TypeError("document must be a string")
    permissions: list[Permission] = []
    diagnostics: list[Diagnostic] = []
    for line_no, raw in enumerate(document.split("\n"), start=1):
        stripped = raw.strip()
        if not stripped or stripped.startswith("#"):
            continue
        if stripped == "-" or stripped.startswith("- "):
            payload = stripped[2:].strip() if stripped.startswith("- ") else ""
            item, item_diags = _parse_item(payload, line_no)
            diagnostics.extend(item_diags)
            if item is not None:
                permissions.append(item)
            continue
        diagnostics.append(Diagnostic(
            "PERM_LINE", f"Malformed permission line: {stripped}", line_no
        ))
    return ParsedSection(tuple(permissions), tuple(diagnostics))


def parse(document: str) -> list[Permission]:
    """Parse a permissions section into permission records."""
    return list(parse_section(document).permissions)


def _conflicts(first: Permission, second: Permission) -> bool:
    if first.base != second.base or first.normalized == second.normalized:
        return False
    first_none = any(scope.lower() == "none" for scope in first.scopes)
    second_none = any(scope.lower() == "none" for scope in second.scopes)
    return first_none or second_none


def _assess(permissions: Sequence[Permission]) -> str:
    best = "none"
    for permission in permissions:
        if RISK_ORDER.get(permission.risk, 0) > RISK_ORDER[best]:
            best = permission.risk
    return best


def validate(
    document: str,
    strict: bool = True,
    *,
    require_justifications: bool = False,
) -> ValidationResult:
    """Validate a permissions section without raising."""
    parsed = parse_section(document)
    diagnostics = list(parsed.diagnostics)

    def add(code: str, message: str, line: int | None) -> None:
        diagnostics.append(Diagnostic(code, message, line))

    seen: dict[str, int] = {}
    for permission in parsed.permissions:
        if strict:
            key = permission.normalized
            if key in seen:
                add("PERM_DUPLICATE", f"Duplicate permission: {permission.name}", permission.line)
            else:
                seen[key] = permission.line
        if (require_justifications and permission.well_formed
                and permission.base in HIGH_RISK_BASES and not permission.justification):
            add(
                "PERM_JUSTIFY",
                f"Missing justification for high risk permission: {permission.name}",
                permission.line,
            )
    well_formed = [entry for entry in parsed.permissions if entry.well_formed]
    for position, first in enumerate(well_formed):
        for second in well_formed[position + 1:]:
            if _conflicts(first, second):
                add(
                    "PERM_CONFLICT",
                    f"Conflicting permissions: {first.name} and {second.name}",
                    second.line,
                )
    errors = [item.render() for item in diagnostics]
    return ValidationResult(
        permissions=[permission.name for permission in parsed.permissions],
        entries=list(parsed.permissions),
        valid=not errors,
        errors=errors,
        diagnostics=diagnostics,
        risk=_assess(parsed.permissions),
    )


def assess(document: str) -> str:
    """Report the highest risk level declared by a permissions section."""
    return _assess(parse_section(document).permissions)
```

## Tests

### Input

```yaml
document: |
  - network
  - filesystem
```

### Expected

```yaml
valid: true
risk: high
```

### Test Cases

```python
def test_parse_basic():
    entries = parse("- network\n- filesystem")
    assert [entry.name for entry in entries] == ["network", "filesystem"]
    assert entries[0].base == "network"
    assert entries[0].scopes == ()
    assert entries[0].risk == "medium"
    assert entries[1].risk == "high"
    assert all(entry.well_formed for entry in entries)

def test_parse_scoped_filesystem():
    entries = parse("- filesystem:read:/app/config\n- filesystem:write:/app/data")
    assert entries[0].base == "filesystem"
    assert entries[0].scopes == ("read", "/app/config")
    assert entries[1].scopes == ("write", "/app/data")
    assert all(entry.well_formed for entry in entries)

def test_parse_justified():
    entries = parse("- `network` - Required for API authentication")
    entry = entries[0]
    assert entry.name == "network"
    assert entry.justified is True
    assert entry.justification == "Required for API authentication"
    assert entry.well_formed is True

def test_parse_documented_scopes():
    doc = (
        "- network:https\n"
        "- network:api.example.com\n"
        "- environment:MYAPP_*\n"
        "- exec:python\n"
        "- exec:git\n"
        "- memory:local\n"
    )
    result = validate(doc)
    assert result.valid is True
    assert result.errors == []
    assert result.risk == "high"

def test_validate_ok():
    doc = "- network\n- filesystem\n"
    result = validate(doc)
    assert result.valid is True
    assert result.risk == "high"
    assert result.to_dict()["risk"] == "high"

def test_validate_invalid_name():
    result = validate("- File System")
    assert result.valid is False
    assert any("Invalid permission name" in e for e in result.errors)

def test_validate_unknown_base_and_action():
    unknown_base = validate("- teleport")
    assert unknown_base.valid is False
    assert any("Unknown permission scope: teleport" in e for e in unknown_base.errors)
    unknown_action = validate("- exec:ruby")
    assert unknown_action.valid is False
    assert any("Unknown permission action: ruby" in e for e in unknown_action.errors)
    bad_network = validate("- network:ftp")
    assert bad_network.valid is False
    assert any("Unknown permission action: ftp" in e for e in bad_network.errors)

def test_validate_wildcards():
    for doc in ("- filesystem:*", "- network:*", "- environment:*"):
        result = validate(doc)
        assert result.valid is False
        assert any("Wildcard permissions are not allowed" in e for e in result.errors)
    allowed = validate("- environment:MYAPP_*")
    assert allowed.valid is True

def test_validate_duplicates_strict_toggle():
    doc = "- network\n- network"
    strict_result = validate(doc)
    assert strict_result.valid is False
    assert any("Duplicate permission: network" in e for e in strict_result.errors)
    relaxed = validate(doc, strict=False)
    assert relaxed.valid is True

def test_validate_conflicts():
    for doc in ("- network\n- network:none", "- network:https\n- network:none"):
        result = validate(doc)
        assert result.valid is False
        assert any("Conflicting permissions: network" in e for e in result.errors)
    compatible = validate("- network:https\n- filesystem:read")
    assert compatible.valid is True

def test_validate_justification_policy():
    doc = "- filesystem"
    assert validate(doc).valid is True
    required = validate(doc, require_justifications=True)
    assert required.valid is False
    assert any("Missing justification for high risk permission: filesystem" in e
               for e in required.errors)
    justified = validate(
        "- `filesystem` - Required for certificate storage", require_justifications=True
    )
    assert justified.valid is True

def test_validate_malformed_entries_and_paths():
    missing_reason = validate("- `network`")
    assert missing_reason.valid is False
    assert any("Malformed justified permission" in e for e in missing_reason.errors)
    malformed = validate("network")
    assert malformed.valid is False
    assert any("Malformed permission line" in e for e in malformed.errors)
    traversal = validate("- filesystem:read:/app/../etc")
    assert traversal.valid is False
    assert any("Invalid filesystem path" in e for e in traversal.errors)
    empty = validate("- ")
    assert empty.valid is False
    assert any("Missing permission name" in e for e in empty.errors)

def test_assess_levels():
    assert assess("") == "none"
    assert assess("- memory") == "low"
    assert assess("- network") == "medium"
    assert assess("- filesystem") == "high"
    assert assess("- memory\n- environment") == "medium"
    assert assess("- memory\n- exec") == "high"
```

## Examples

### Parse and Assess Permissions

```yaml
document: |
  - `network` - Required for API authentication
  - `filesystem` - Required for certificate storage
  - memory:local
```

```python
sample = (
    "- `network` - Required for API authentication\n"
    "- `filesystem` - Required for certificate storage\n"
    "- memory:local\n"
)
report = validate(sample)
print(report.risk, report.valid)
for entry in report.entries:
    print(entry.name, entry.risk, entry.justified)
```

### Invalid Scoped Request

```python
broken = "- filesystem:*\n- network:none\n- network:https\n"
result = validate(broken)
for message in result.errors:
    print(message)
```

### Expected Flow

```text
Section → Parse Entries → Validate Scopes → Detect Conflicts → Assess Risk → Output
```

## Conformance

- Entries are markdown bullets starting with `- `.
- Bases are network, filesystem, environment, exec, and memory.
- Plain entries use `<base>` or `<base>:<scope>` with colon separators.
- Justified entries use backticks and a ` - reason` suffix.
- Filesystem paths are absolute, safe, and free of traversal segments.
- Network scopes accept known protocol actions or DNS hostnames.
- Environment scopes accept actions or variable prefixes with trailing wildcard.
- Exec scopes accept only documented commands.
- Wildcards are rejected except environment variable prefixes.
- Duplicate normalized entries are rejected in strict mode.
- A `none` scope conflicts with any other permission for the same base.
- High risk grants can require justifications through validation policy.
- Risk assessment maps memory low, network and environment medium, filesystem and exec high.
- Validation returns deterministic diagnostics without raising.

## Failure Modes

| Condition | Diagnostic | Remedy |
|-----------|------------|--------|
| unknown base | `Unknown permission scope: ...` | use a declared permission base |
| unknown action | `Unknown permission action: ...` | use a declared action or valid resource |
| wildcard | `Wildcard permissions are not allowed` | enumerate scopes or use env prefix |
| duplicate entry | `Duplicate permission: ...` | remove or merge duplicate entries |
| conflicting scopes | `Conflicting permission scopes: ...` | remove `none` or the other scope |
| conflicting entries | `Conflicting permissions: ...` | keep either `none` or the scope |
| unsafe path | `Invalid filesystem path: ...` | use an absolute path without `..` |
| malformed justification | `Malformed justified permission: ...` | use `` `name` - reason `` |
| missing justification | `Missing justification for high risk permission: ...` | add a reason after the dash |
| malformed line | `Malformed permission line: ...` | prefix every entry with `- ` |
| missing name | `Missing permission name` | provide a permission after `- ` |

## Quick Reference

- Bases: network, filesystem, environment, exec, memory.
- Scope syntax: `base:action`, `filesystem:read:/path`, `network:host.example`.
- Justification: `` `permission` - reason ``.
- Wildcards: only trailing `*` in environment prefixes.
- Conflicts: `none` cannot coexist with other scopes for the same base.
- Risk levels: high for filesystem and exec, medium for network and environment, low for memory.
- Least privilege: request the narrowest scope that satisfies declared capabilities.

## Related Modules

- `grammar-metadata`
- `grammar-system`
- `grammar-tokens`

## References

- `spec/grammar/permissions-grammar.md`
- `spec/grammar/permissions-grammar.bnf`
- `spec/grammar/section-grammar.bnf`
- `spec/grammar/token-reference.md`
- `spec/grammar/ast-specification.md`
- `plan-doc/full-mam.md`
