---
# MAM Metadata
id: validation-plugin
name: Validation Plugin
version: 2.0.0
type: plugin

author: MAM Examples

description: >
  Registers deterministic business and security validation rules with
  severities, diagnostics, duplicate and conflict handling, rule selection, and
  permission-gated document checking.

license: MIT

runtime:
  language: typescript
  version: ">=5.0"

tags:
  - plugin
  - validation
  - rules
  - security
  - example

dependencies: []

capabilities:
  - check-rules
  - check-security

permissions:
  filesystem:
    - read
---

# Validation Plugin

## Purpose

MAM modules are structured documents that must satisfy conventions before they
are trusted by a system. This plugin maintains a rule registry for two
validation categories: business rules that check document identity, sections,
tags, and description quality, and security rules that scan for credentials,
risky APIs, unsafe URL schemes, and malformed permission declarations.

Rules are deterministic pure callables over a document mapping. Each rule
produces zero or more diagnostics with a stable code, severity, message, path,
and line number. Rule identifiers are namespaced under their category, unique,
and conflict-checked at registration time. Custom rules can be registered,
replaced explicitly, listed, retrieved, and unregistered; the built-in rules
cannot be removed.

The `check-rules` capability evaluates all selected business rules and returns
sorted diagnostics, severity counts, and a pass flag. The `check-security`
capability evaluates all selected security rules and adds a deterministic risk
level. Both capabilities require the declared `filesystem.read` host grant and
never read, write, or execute anything outside the supplied document. Only the
Python 3.12 standard library is used.

## Inputs

| Name | Type | Required | Default | Description |
|------|------|----------|---------|-------------|
| document | object | Yes | - | Module document mapping with identity, sections, tags, permissions |
| rule_ids | list | No | all in category | Ordered selection of rule ids to evaluate |
| grants | list or string | No | `[]` | Host permission tokens held by the caller |
| rule_id | string | Yes | - | Namespaced rule identifier such as `business.no-draft` |
| category | string | Yes | - | Rule category, either `business` or `security` |
| evaluator | callable | Yes | - | Function receiving the document and returning findings |
| severity | string | No | `error` | Default severity: `error`, `warning`, or `info` |
| description | string | No | generated | Printable rule summary up to 200 characters |
| replace | boolean | No | `False` | Allow replacing an existing rule id on registration |

Document fields inspected by built-in rules are `id`, `name`, `version`,
`type`, `description`, `tags`, `sections` (list of objects with `heading` and
`content`), and `permissions` (mapping of scope to action lists).

## Outputs

| Name | Type | Description |
|------|------|-------------|
| valid | boolean | `true` when no diagnostic has severity `error` |
| passed | boolean | Alias of `valid` for boolean checks |
| findings | list | Diagnostics sorted by severity, rule, path, line, code, message |
| diagnostics | list | Copy of `findings` for consumers that use diagnostic naming |
| summary | object | `errors`, `warnings`, `info`, and `total` counts |
| rules_evaluated | list | Sorted rule ids evaluated in this run |
| rule_count | int | Number of rules evaluated |
| risk_level | string | Security only: `none`, `low`, `medium`, or `high` |
| document | object | Extracted `id`, `name`, and `version` when strings, else null |
| status | string | `registered` or `removed` for registry mutations |
| rule | object | Rule descriptor without the callable evaluator |

Each diagnostic contains `rule_id`, `code`, `severity`, `message`, `path`, and
`line`. Plugin errors are `ValidationPluginError` instances with `code`,
`message`, `field`, and `details`; `to_dict()` returns a plain dictionary.

## Capabilities

### check-rules

Require the `filesystem.read` grant, reject non-mapping documents, select the
business rules in sorted id order or the requested subset, evaluate each rule
while isolating rule exceptions, normalize findings, and return sorted
diagnostics with summary counts and the evaluated rule list.

### check-security

Require the `filesystem.read` grant, reject non-mapping documents, select the
security rules in sorted id order or the requested subset, evaluate credential
scanning, dangerous API scanning, URL scheme scanning, and permission
declaration validation, then return diagnostics, summary counts, and a
deterministic `risk_level` derived from the highest severity present.

## Rule Registry and Conflict Handling

Rule identifiers match `^[a-z][a-z0-9-]*(?:\.[a-z][a-z0-9-]*)+$` and must
begin with their category followed by a dot. A rule registered under category
`business` with id `security.example` raises `rule_conflict`; an id without the
category prefix or with invalid characters raises `invalid_rule`. Categories
are limited to `business` and `security`; severities to `error`, `warning`,
and `info`.

Registering an id that already exists raises `duplicate_rule` and leaves the
registry unchanged. Passing `replace=True` replaces the existing rule and
returns `replaced: true`. Descriptions are trimmed printable strings of at most
200 characters; empty descriptions receive a generated summary. Evaluators must
be callable. `unregister_rule` removes custom rules and returns their id and the
remaining rule count; removing a built-in rule raises `builtin_rule`, and
unknown ids raise `unknown_rule`.

Built-in business rules:

| Rule id | Default severity | Purpose |
|---------|------------------|---------|
| `business.description-quality` | `warning` | Warn when a present description is shorter than 20 characters |
| `business.identity` | `error` | Validate `id`, `name`, `version`, `type`, and presence and size of `description` |
| `business.sections` | `error` | Require non-empty sections with unique printable headings and string content |
| `business.tags` | `warning` | Warn on missing tags; reject non-lists, invalid tokens, and duplicates |

Built-in security rules:

| Rule id | Default severity | Purpose |
|---------|------------------|---------|
| `security.dangerous-imports` | `warning` | Flag risky APIs such as process spawning and dynamic evaluation |
| `security.permissions` | `error` | Validate permission scopes, actions, uniqueness, and forbidden scopes |
| `security.secret-scan` | `error` | Detect credential patterns across all document strings without echo |
| `security.url-schemes` | `error` | Reject `javascript:` URLs; warn on `http://` and `data:text/html` |

## Evaluation Semantics and Diagnostics

Evaluators receive the document mapping and may return `None`, a single
diagnostic object or mapping, or a list or tuple of them. Diagnostic mappings
recognize `code`, `severity`, `message`, `path`, and `line`. Missing codes
default to `finding`, missing severities inherit the rule default, missing
messages default to the code, missing paths default to empty, and invalid line
numbers become zero. Returned severities must be one of `error`, `warning`, or
`info`; otherwise the rule default applies. The registry always sets
`rule_id` to the executing rule.

If an evaluator raises any `Exception`, the run continues and records a
diagnostic with code `rule_error`, severity `error`, and a message containing
only the exception class name. Unsupported return items become `invalid_finding`
diagnostics with severity `error`. Rule execution order is sorted by rule id,
and final diagnostics sort by severity rank (`error` before `warning` before
`info`), then rule id, path, line, code, and message.

The secret scanner walks mappings in sorted key order and lists in index order,
tracks container identities to detect cycles, and reports `cyclic_document`
errors for repeated containers. Matched credential values are never included
in messages, paths, or details. The dangerous API scanner looks for
`child_process`, `subprocess`, `os.system`, `eval(`, `exec(`, `__import__`,
`importlib`, `pickle.loads`, `yaml.load(`, and `shell=True`. URL scanning
reports `unsafe_url_scheme` for `javascript:`, `insecure_url` for `http://`,
and `unsafe_data_url` for `data:text/html`.

Permission validation accepts scopes `filesystem` with actions `read` and
`write`, `memory` with `read` and `write`, and `exec` with `allowed`. The
`network` scope raises `permission_scope_forbidden`; other unknown scopes raise
`unknown_permission_scope`. Non-mapping permissions raise `invalid_permissions`;
non-list values or non-string entries raise `invalid_permission`; duplicate
actions raise `duplicate_permission`; actions outside a scope raise
`permission_not_allowed`. A missing `permissions` key is allowed.

## Rules

- Declare exactly `check-rules` and `check-security`; preserve plugin identity,
  tags, permissions, version `2.0.0`, and TypeScript runtime `>=5.0`.
- Both capabilities require `filesystem.read`; grants accept a token string, a
  collection, or a mapping with a `grants` key, and wildcards `filesystem.*`
  and `*` satisfy the requirement.
- Non-mapping documents raise `invalid_document` before any rule runs.
- `rule_ids` must be a list or tuple of registered rule ids belonging to the
  capability category; other types raise `invalid_rule` and unknown or
  wrong-category ids raise `unknown_rule`.
- Selection order is ignored; selected rules are deduplicated and evaluated in
  sorted id order. Evaluated ids are reported in `rules_evaluated`.
- Built-in rules never mutate documents, never raise on malformed fields, and
  produce diagnostics instead of exceptions for invalid document data.
- Rule exceptions are isolated and recorded as `rule_error` diagnostics; a
  broken custom rule never aborts other rules or the overall result.
- `valid` is false exactly when at least one diagnostic has severity `error`.
- Security `risk_level` is `high` with errors, `medium` with warnings and no
  errors, `low` with info findings only, and `none` with no findings.
- Document summaries extract `id`, `name`, and `version` only when they are
  strings, otherwise null; results are deterministic and contain no clocks,
  random values, or environment data.
- No capability performs network, filesystem, process, or environment access.

## Workflow

```mermaid
flowchart TD
    A[check_rules or check_security] --> B{filesystem.read granted}
    B -->|no| X[raise permission_denied or invalid_grants]
    B -->|yes| C{document is mapping}
    C -->|no| Y[raise invalid_document]
    C -->|yes| D[select rules by category and rule_ids]
    D --> E{all requested ids valid for category}
    E -->|no| Z[raise unknown_rule or invalid_rule]
    E -->|yes| F[sort selected rules by id]
    F --> G[evaluate next rule on document]
    G --> H{evaluator raised Exception}
    H -->|yes| I[record rule_error diagnostic]
    H -->|no| J[normalize returned findings]
    I --> K{more rules}
    J --> K
    K -->|yes| G
    K -->|no| L[sort diagnostics by severity and location]
    L --> M[count severities and compute valid and risk]
    M --> N[return findings diagnostics summary and rules]
```

## Python

```python
from __future__ import annotations

import json
import re
from dataclasses import dataclass
from typing import Any, Callable, Dict, Iterable, List, Mapping, Optional, Sequence, Tuple

PLUGIN_ID = "validation-plugin"
PLUGIN_CAPABILITIES = ("check-rules", "check-security")
CONFIG_PERMISSION = "filesystem.read"
CATEGORIES = ("business", "security")
SEVERITIES = ("error", "warning", "info")
SEVERITY_RANK = {"error": 0, "warning": 1, "info": 2}
ALLOWED_PERMISSIONS = {
    "filesystem": ("read", "write"),
    "memory": ("read", "write"),
    "exec": ("allowed",),
}
FORBIDDEN_SCOPES = frozenset({"network"})

RULE_ID_RE = re.compile(r"^[a-z][a-z0-9-]*(?:\.[a-z][a-z0-9-]*)+$")
IDENTIFIER_RE = re.compile(r"^[a-z][a-z0-9-]*$")
VERSION_RE = re.compile(r"^\d+\.\d+\.\d+$")
TAG_RE = re.compile(r"^[a-z][a-z0-9-]*$")
SECRET_PATTERNS = (
    re.compile(r"(?i)\b(?:password|passwd|pwd|api[_-]?key|secret|token|auth)\b\s*[:=]\s*['\"]?[A-Za-z0-9_\-./+]{8,}['\"]?"),
    re.compile(r"(?i)\bbearer\s+[A-Za-z0-9._\-]{16,}"),
    re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----"),
    re.compile(r"\bAKIA[0-9A-Z]{16}\b"),
    re.compile(r"\bsk-[A-Za-z0-9]{20,}\b"),
)
DANGEROUS_TOKENS = (
    "child_process", "subprocess", "os.system", "eval(", "exec(",
    "__import__", "importlib", "pickle.loads", "yaml.load(", "shell=True",
)
URL_PATTERNS = (
    ("unsafe_url_scheme", "error", re.compile(r"(?i)javascript:")),
    ("insecure_url", "warning", re.compile(r"(?i)\bhttp://")),
    ("unsafe_data_url", "warning", re.compile(r"(?i)data:text/html")),
)


class ValidationPluginError(ValueError):
    """Structured validation plugin error with stable code and details."""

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
    """Validation diagnostic with stable rule attribution and severity."""

    rule_id: str
    code: str
    severity: str
    message: str
    path: str = ""
    line: int = 0

    def to_dict(self) -> Dict[str, Any]:
        return {"rule_id": self.rule_id, "code": self.code, "severity": self.severity,
                "message": self.message, "path": self.path, "line": self.line}


@dataclass(frozen=True)
class Rule:
    """Immutable rule descriptor wrapping an evaluator callable."""

    id: str
    category: str
    severity: str
    description: str
    evaluator: Callable[[Mapping[str, Any]], Any]
    builtin: bool = False

    def to_dict(self) -> Dict[str, Any]:
        return {"id": self.id, "category": self.category, "severity": self.severity,
                "description": self.description, "builtin": self.builtin}


def normalize_grants(grants: Any) -> Tuple[str, ...]:
    if grants is None:
        return ()
    if isinstance(grants, Mapping):
        grants = grants.get("grants", ())
    if isinstance(grants, str):
        grants = [grants]
    if isinstance(grants, (bytes, bytearray)) or not isinstance(grants, (list, tuple, set, frozenset)):
        raise ValidationPluginError("invalid_grants", "grants must be a token or collection of tokens", field="grants")
    tokens: List[str] = []
    for token in grants:
        if not isinstance(token, str) or not token.strip():
            raise ValidationPluginError("invalid_grants", "each grant must be a non-empty string", field="grants")
        tokens.append(token.strip())
    return tuple(sorted(set(tokens)))


def has_permission(grants: Any, permission: str = CONFIG_PERMISSION) -> bool:
    tokens = normalize_grants(grants)
    if permission in tokens or "*" in tokens:
        return True
    namespace = permission.split(".", 1)[0]
    return namespace + ".*" in tokens


def require_permission(grants: Any, permission: str = CONFIG_PERMISSION) -> List[str]:
    tokens = list(normalize_grants(grants))
    if not has_permission(tokens, permission):
        raise ValidationPluginError("permission_denied", f"missing required permission: {permission}",
                                    field="grants", details={"required": permission, "granted": tokens})
    return tokens


def _printable(value: Any) -> bool:
    return isinstance(value, str) and not any(ord(char) < 32 or ord(char) == 127 for char in value)


def _collect_strings(value: Any) -> Tuple[List[Tuple[str, str]], List[str]]:
    strings: List[Tuple[str, str]] = []
    cycles: List[str] = []

    def walk(node: Any, path: str, seen: set[int], depth: int) -> None:
        if depth > 32:
            cycles.append(path or "$")
            return
        if isinstance(node, str):
            strings.append((path, node))
            return
        if isinstance(node, Mapping):
            marker = id(node)
            if marker in seen:
                cycles.append(path or "$")
                return
            seen.add(marker)
            for key in sorted(node.keys(), key=lambda item: str(item)):
                child = f"{path}.{key}" if path else str(key)
                walk(node[key], child, seen, depth + 1)
            seen.discard(marker)
        elif isinstance(node, (list, tuple)):
            marker = id(node)
            if marker in seen:
                cycles.append(path or "$")
                return
            seen.add(marker)
            for index, item in enumerate(node):
                walk(item, f"{path}[{index}]", seen, depth + 1)
            seen.discard(marker)

    walk(value, "", set(), 0)
    return strings, cycles


def _eval_identity(document: Mapping[str, Any]) -> List[Dict[str, Any]]:
    findings: List[Dict[str, Any]] = []
    doc_id = document.get("id")
    if not isinstance(doc_id, str) or not IDENTIFIER_RE.fullmatch(doc_id):
        findings.append({"code": "invalid_id", "severity": "error",
                         "message": "id must match [a-z][a-z0-9-]*", "path": "id"})
    name = document.get("name")
    if not _printable(name) or not name.strip() or len(name.strip()) > 100:
        findings.append({"code": "invalid_name", "severity": "error",
                         "message": "name must be 1 to 100 printable characters", "path": "name"})
    version = document.get("version")
    if not isinstance(version, str) or not VERSION_RE.fullmatch(version):
        findings.append({"code": "invalid_version", "severity": "error",
                         "message": "version must be MAJOR.MINOR.PATCH", "path": "version"})
    doc_type = document.get("type")
    if not isinstance(doc_type, str) or not IDENTIFIER_RE.fullmatch(doc_type):
        findings.append({"code": "invalid_type", "severity": "error",
                         "message": "type must match [a-z][a-z0-9-]*", "path": "type"})
    description = document.get("description")
    if not isinstance(description, str) or not description.strip():
        findings.append({"code": "missing_description", "severity": "error",
                         "message": "description is required", "path": "description"})
    elif len(description.strip()) > 500:
        findings.append({"code": "description_too_long", "severity": "error",
                         "message": "description must not exceed 500 characters", "path": "description"})
    return findings


def _eval_description_quality(document: Mapping[str, Any]) -> List[Dict[str, Any]]:
    description = document.get("description")
    if not isinstance(description, str):
        return []
    text = " ".join(description.split())
    if not text:
        return []
    findings: List[Dict[str, Any]] = []
    if len(text) < 20:
        findings.append({"code": "description_too_short", "severity": "warning",
                         "message": "description shorter than 20 characters", "path": "description"})
    if text[-1] not in ".?!":
        findings.append({"code": "description_terminator", "severity": "info",
                         "message": "description should end with sentence punctuation", "path": "description"})
    return findings


def _eval_sections(document: Mapping[str, Any]) -> List[Dict[str, Any]]:
    sections = document.get("sections")
    if not isinstance(sections, (list, tuple)) or not sections:
        return [{"code": "missing_sections", "severity": "error",
                 "message": "sections must be a non-empty list", "path": "sections"}]
    findings: List[Dict[str, Any]] = []
    seen: set[str] = set()
    for index, section in enumerate(sections):
        path = f"sections[{index}]"
        if not isinstance(section, Mapping):
            findings.append({"code": "invalid_section", "severity": "error",
                             "message": "section must be an object", "path": path})
            continue
        heading = section.get("heading")
        content = section.get("content")
        if not _printable(heading) or not heading.strip() or len(heading.strip()) > 120:
            findings.append({"code": "invalid_heading", "severity": "error",
                             "message": "heading must be 1 to 120 printable characters",
                             "path": path + ".heading"})
        else:
            key = heading.strip().casefold()
            if key in seen:
                findings.append({"code": "duplicate_section", "severity": "error",
                                 "message": f"duplicate section heading {heading.strip()!r}",
                                 "path": path + ".heading"})
            seen.add(key)
        if not isinstance(content, str) or any(ord(ch) < 32 and ch not in "\n\r\t" for ch in content):
            findings.append({"code": "invalid_content", "severity": "error",
                             "message": "content must be a string without forbidden control characters",
                             "path": path + ".content"})
    return findings


def _eval_tags(document: Mapping[str, Any]) -> List[Dict[str, Any]]:
    if "tags" not in document:
        return [{"code": "missing_tags", "severity": "warning",
                 "message": "tags should be declared", "path": "tags"}]
    tags = document.get("tags")
    if not isinstance(tags, (list, tuple)):
        return [{"code": "invalid_tags", "severity": "error",
                 "message": "tags must be a list of strings", "path": "tags"}]
    findings: List[Dict[str, Any]] = []
    if not tags:
        findings.append({"code": "empty_tags", "severity": "warning",
                         "message": "tags list is empty", "path": "tags"})
    seen: set[str] = set()
    for index, tag in enumerate(tags):
        path = f"tags[{index}]"
        if not isinstance(tag, str) or not TAG_RE.fullmatch(tag):
            findings.append({"code": "invalid_tag", "severity": "error",
                             "message": "tag must match [a-z][a-z0-9-]*", "path": path})
            continue
        if tag in seen:
            findings.append({"code": "duplicate_tag", "severity": "error",
                             "message": f"duplicate tag {tag!r}", "path": path})
        seen.add(tag)
    return findings


def _eval_secret_scan(document: Mapping[str, Any]) -> List[Dict[str, Any]]:
    strings, cycles = _collect_strings(document)
    findings: List[Dict[str, Any]] = [
        {"code": "cyclic_document", "severity": "error",
         "message": f"document contains a cycle at {path}", "path": path}
        for path in sorted(set(cycles))
    ]
    for path, text in strings:
        for number, line in enumerate(text.splitlines() or [""], start=1):
            if any(pattern.search(line) for pattern in SECRET_PATTERNS):
                findings.append({"code": "secret_detected", "severity": "error",
                                 "message": f"credential pattern in {path} at line {number}",
                                 "path": path, "line": number})
    return findings


def _eval_dangerous_imports(document: Mapping[str, Any]) -> List[Dict[str, Any]]:
    strings, _cycles = _collect_strings(document)
    findings: List[Dict[str, Any]] = []
    for path, text in strings:
        for number, line in enumerate(text.splitlines() or [""], start=1):
            lowered = line.lower()
            for token in DANGEROUS_TOKENS:
                if token.lower() in lowered:
                    findings.append({"code": "dangerous_api", "severity": "warning",
                                     "message": f"potentially dangerous API {token!r} in {path} at line {number}",
                                     "path": path, "line": number})
    return findings


def _eval_url_schemes(document: Mapping[str, Any]) -> List[Dict[str, Any]]:
    strings, _cycles = _collect_strings(document)
    findings: List[Dict[str, Any]] = []
    for path, text in strings:
        for number, line in enumerate(text.splitlines() or [""], start=1):
            for code, severity, pattern in URL_PATTERNS:
                if pattern.search(line):
                    findings.append({"code": code, "severity": severity,
                                     "message": f"{code} in {path} at line {number}",
                                     "path": path, "line": number})
    return findings


def _eval_permissions(document: Mapping[str, Any]) -> List[Dict[str, Any]]:
    if "permissions" not in document:
        return []
    permissions = document.get("permissions")
    if not isinstance(permissions, Mapping):
        return [{"code": "invalid_permissions", "severity": "error",
                 "message": "permissions must be an object", "path": "permissions"}]
    findings: List[Dict[str, Any]] = []
    for scope in sorted(permissions.keys(), key=str):
        path = f"permissions.{scope}"
        if not isinstance(scope, str):
            findings.append({"code": "invalid_permissions", "severity": "error",
                             "message": "permission scope must be a string", "path": "permissions"})
            continue
        if scope in FORBIDDEN_SCOPES:
            findings.append({"code": "permission_scope_forbidden", "severity": "error",
                             "message": f"permission scope {scope!r} is forbidden", "path": path})
            continue
        if scope not in ALLOWED_PERMISSIONS:
            findings.append({"code": "unknown_permission_scope", "severity": "error",
                             "message": f"unknown permission scope {scope!r}", "path": path})
            continue
        actions = permissions[scope]
        if not isinstance(actions, (list, tuple)):
            findings.append({"code": "invalid_permission", "severity": "error",
                             "message": "permission actions must be a list", "path": path})
            continue
        seen: set[str] = set()
        for index, action in enumerate(actions):
            action_path = f"{path}[{index}]"
            if not isinstance(action, str):
                findings.append({"code": "invalid_permission", "severity": "error",
                                 "message": "permission action must be a string", "path": action_path})
                continue
            if action not in ALLOWED_PERMISSIONS[scope]:
                findings.append({"code": "permission_not_allowed", "severity": "error",
                                 "message": f"action {action!r} is not allowed for scope {scope!r}",
                                 "path": action_path})
                continue
            if action in seen:
                findings.append({"code": "duplicate_permission", "severity": "error",
                                 "message": f"duplicate permission {scope}.{action}", "path": action_path})
            seen.add(action)
    return findings


class ValidationRegistry:
    """Registry of deterministic business and security validation rules."""

    def __init__(self) -> None:
        self._rules: Dict[str, Rule] = {}
        builtins = (
            ("business.identity", "business", "error",
             "Validate required module identity fields and formats", _eval_identity),
            ("business.description-quality", "business", "warning",
             "Warn on short descriptions and non-sentence endings", _eval_description_quality),
            ("business.sections", "business", "error",
             "Validate section structure and unique headings", _eval_sections),
            ("business.tags", "business", "warning",
             "Validate tag declarations and uniqueness", _eval_tags),
            ("security.secret-scan", "security", "error",
             "Detect credential patterns without echoing values", _eval_secret_scan),
            ("security.dangerous-imports", "security", "warning",
             "Flag risky process and dynamic evaluation APIs", _eval_dangerous_imports),
            ("security.url-schemes", "security", "error",
             "Reject unsafe URL schemes and warn on insecure ones", _eval_url_schemes),
            ("security.permissions", "security", "error",
             "Validate declared permission scopes and actions", _eval_permissions),
        )
        for rule_id, category, severity, description, evaluator in builtins:
            self._rules[rule_id] = Rule(rule_id, category, severity, description, evaluator, True)

    def size(self) -> int:
        return len(self._rules)

    def get_rule(self, rule_id: str) -> Rule:
        rule = self._rules.get(rule_id) if isinstance(rule_id, str) else None
        if rule is None:
            raise ValidationPluginError("unknown_rule", f"rule is not registered: {rule_id!r}", field="rule_id")
        return rule

    def list_rules(self, category: Optional[str] = None) -> List[Dict[str, Any]]:
        if category is not None and category not in CATEGORIES:
            raise ValidationPluginError("invalid_rule", f"category must be one of {CATEGORIES}", field="category")
        return [self._rules[rule_id].to_dict() for rule_id in sorted(self._rules)
                if category is None or self._rules[rule_id].category == category]

    def register_rule(self, rule_id: str, category: str, evaluator: Callable[[Mapping[str, Any]], Any], *,
                      severity: str = "error", description: str = "",
                      replace: bool = False) -> Dict[str, Any]:
        if category not in CATEGORIES:
            raise ValidationPluginError("invalid_rule", f"category must be one of {CATEGORIES}", field="category")
        if not isinstance(rule_id, str) or not RULE_ID_RE.fullmatch(rule_id):
            raise ValidationPluginError("invalid_rule",
                                        "rule id must match [a-z][a-z0-9-]*(.[a-z][a-z0-9-]*)+", field="rule_id")
        if not rule_id.startswith(category + "."):
            raise ValidationPluginError("rule_conflict", f"rule id {rule_id!r} must be namespaced under {category!r}",
                                        field="rule_id")
        if severity not in SEVERITIES:
            raise ValidationPluginError("invalid_rule", f"severity must be one of {SEVERITIES}", field="severity")
        if not callable(evaluator):
            raise ValidationPluginError("invalid_rule", "evaluator must be callable", field="evaluator")
        if not isinstance(description, str) or len(description) > 200 or not _printable(description):
            raise ValidationPluginError("invalid_rule",
                                        "description must be one printable line up to 200 characters", field="description")
        if not isinstance(replace, bool):
            raise ValidationPluginError("invalid_rule", "replace must be a boolean", field="replace")
        existing = self._rules.get(rule_id)
        if existing is not None and not replace:
            raise ValidationPluginError("duplicate_rule", f"rule already registered: {rule_id!r}",
                                        field="rule_id", details={"existing": existing.to_dict()})
        clean_description = description.strip() or f"Custom {category} rule {rule_id}"
        rule = Rule(rule_id, category, severity, clean_description, evaluator, False)
        self._rules[rule_id] = rule
        return {"status": "registered", "rule": rule.to_dict(), "replaced": existing is not None,
                "rule_count": len(self._rules)}

    def unregister_rule(self, rule_id: str) -> Dict[str, Any]:
        rule = self.get_rule(rule_id)
        if rule.builtin:
            raise ValidationPluginError("builtin_rule", f"built-in rule cannot be removed: {rule_id!r}", field="rule_id")
        del self._rules[rule_id]
        return {"status": "removed", "rule_id": rule_id, "removed": True, "rule_count": len(self._rules)}

    def _select_rules(self, category: str, rule_ids: Optional[Sequence[str]]) -> List[Rule]:
        if rule_ids is None:
            return [self._rules[rule_id] for rule_id in sorted(self._rules)
                    if self._rules[rule_id].category == category]
        if isinstance(rule_ids, (str, bytes)) or not isinstance(rule_ids, (list, tuple)):
            raise ValidationPluginError("invalid_rule", "rule_ids must be a list of strings", field="rule_ids")
        selected: Dict[str, Rule] = {}
        for rule_id in rule_ids:
            rule = self.get_rule(rule_id)
            if rule.category != category:
                raise ValidationPluginError("unknown_rule",
                                            f"rule {rule_id!r} is not a {category} rule", field="rule_ids")
            selected[rule.id] = rule
        return [selected[rule_id] for rule_id in sorted(selected)]

    def _normalize_finding(self, rule: Rule, item: Any) -> Diagnostic:
        if isinstance(item, Diagnostic):
            severity = item.severity if item.severity in SEVERITIES else rule.severity
            return Diagnostic(rule.id, item.code or "finding", severity, item.message,
                              item.path if isinstance(item.path, str) else "",
                              item.line if isinstance(item.line, int) and not isinstance(item.line, bool) and item.line >= 0 else 0)
        if isinstance(item, Mapping):
            code = item.get("code")
            severity = item.get("severity")
            message = item.get("message")
            path = item.get("path")
            line = item.get("line")
            return Diagnostic(rule.id, code if isinstance(code, str) and code else "finding",
                              severity if severity in SEVERITIES else rule.severity,
                              message if isinstance(message, str) and message else (code if isinstance(code, str) and code else "finding"),
                              path if isinstance(path, str) else "",
                              line if isinstance(line, int) and not isinstance(line, bool) and line >= 0 else 0)
        return Diagnostic(rule.id, "invalid_finding", "error",
                          f"rule {rule.id!r} returned unsupported finding type {type(item).__name__}")

    def _evaluate(self, capability: str, category: str, document: Any, rule_ids: Optional[Sequence[str]],
                  grants: Any) -> Dict[str, Any]:
        require_permission(grants, CONFIG_PERMISSION)
        if not isinstance(document, Mapping):
            raise ValidationPluginError("invalid_document", "document must be an object", field="document")
        selected = self._select_rules(category, rule_ids)
        diagnostics: List[Diagnostic] = []
        for rule in selected:
            try:
                raw = rule.evaluator(document)
            except Exception as error:
                diagnostics.append(Diagnostic(rule.id, "rule_error", "error",
                                              f"rule {rule.id!r} raised {type(error).__name__}", "", 0))
                continue
            if raw is None:
                items: List[Any] = []
            elif isinstance(raw, (list, tuple)):
                items = list(raw)
            else:
                items = [raw]
            for item in items:
                if item is None:
                    continue
                diagnostics.append(self._normalize_finding(rule, item))
        ordered = sorted(diagnostics, key=lambda item: (SEVERITY_RANK.get(item.severity, 9), item.rule_id,
                                                        item.path, item.line, item.code, item.message))
        findings = [item.to_dict() for item in ordered]
        counts = {severity: sum(1 for item in ordered if item.severity == severity) for severity in SEVERITIES}
        valid = counts["error"] == 0
        result: Dict[str, Any] = {
            "capability": capability, "category": category, "valid": valid, "passed": valid,
            "findings": findings, "diagnostics": [dict(item) for item in findings],
            "summary": {"errors": counts["error"], "warnings": counts["warning"],
                        "info": counts["info"], "total": len(ordered)},
            "rules_evaluated": [rule.id for rule in selected], "rule_count": len(selected),
            "document": {"id": document.get("id") if isinstance(document.get("id"), str) else None,
                         "name": document.get("name") if isinstance(document.get("name"), str) else None,
                         "version": document.get("version") if isinstance(document.get("version"), str) else None},
        }
        if capability == "check-security":
            if counts["error"]:
                risk = "high"
            elif counts["warning"]:
                risk = "medium"
            elif counts["info"]:
                risk = "low"
            else:
                risk = "none"
            result["risk_level"] = risk
        return result

    def check_rules(self, document: Any, *, rule_ids: Optional[Sequence[str]] = None,
                    grants: Any = ()) -> Dict[str, Any]:
        return self._evaluate("check-rules", "business", document, rule_ids, grants)

    def check_security(self, document: Any, *, rule_ids: Optional[Sequence[str]] = None,
                       grants: Any = ()) -> Dict[str, Any]:
        return self._evaluate("check-security", "security", document, rule_ids, grants)


_DEFAULT_VALIDATION = ValidationRegistry()


def default_registry() -> ValidationRegistry:
    return _DEFAULT_VALIDATION


def reset_default_registry() -> ValidationRegistry:
    global _DEFAULT_VALIDATION
    _DEFAULT_VALIDATION = ValidationRegistry()
    return _DEFAULT_VALIDATION


def list_rules(category: Optional[str] = None, registry: Optional[ValidationRegistry] = None) -> List[Dict[str, Any]]:
    target = _DEFAULT_VALIDATION if registry is None else registry
    return target.list_rules(category)


def get_rule(rule_id: str, registry: Optional[ValidationRegistry] = None) -> Rule:
    target = _DEFAULT_VALIDATION if registry is None else registry
    return target.get_rule(rule_id)


def register_rule(rule_id: str, category: str, evaluator: Callable[[Mapping[str, Any]], Any], *,
                  severity: str = "error", description: str = "", replace: bool = False,
                  registry: Optional[ValidationRegistry] = None) -> Dict[str, Any]:
    target = _DEFAULT_VALIDATION if registry is None else registry
    return target.register_rule(rule_id, category, evaluator, severity=severity,
                                description=description, replace=replace)


def unregister_rule(rule_id: str, registry: Optional[ValidationRegistry] = None) -> Dict[str, Any]:
    target = _DEFAULT_VALIDATION if registry is None else registry
    return target.unregister_rule(rule_id)


def check_rules(document: Any, *, rule_ids: Optional[Sequence[str]] = None, grants: Any = (),
                registry: Optional[ValidationRegistry] = None) -> Dict[str, Any]:
    target = _DEFAULT_VALIDATION if registry is None else registry
    return target.check_rules(document, rule_ids=rule_ids, grants=grants)


def check_security(document: Any, *, rule_ids: Optional[Sequence[str]] = None, grants: Any = (),
                   registry: Optional[ValidationRegistry] = None) -> Dict[str, Any]:
    target = _DEFAULT_VALIDATION if registry is None else registry
    return target.check_security(document, rule_ids=rule_ids, grants=grants)
```

## Tests

```python
READ_GRANTS = ("filesystem.read",)


def _expect_validation_error(code, fn, *args, **kwargs):
    try:
        fn(*args, **kwargs)
    except ValidationPluginError as error:
        assert error.code == code, f"expected {code}, got {error.code}"
        assert isinstance(error.to_dict(), dict)
        return error
    raise AssertionError(f"expected ValidationPluginError {code}")


def clean_document():
    return {
        "id": "custom-section",
        "name": "Custom Section",
        "version": "2.0.0",
        "type": "plugin",
        "description": "Adds a deterministic custom diagram section with validation.",
        "tags": ["plugin", "section", "diagram"],
        "sections": [
            {"heading": "Purpose", "content": "Describe the purpose of the plugin."},
            {"heading": "Rules", "content": "Register unique names and validate content."},
        ],
        "permissions": {"filesystem": ["read"], "memory": ["read", "write"], "exec": ["allowed"]},
    }


def test_registry_listing_and_custom_rules():
    registry = ValidationRegistry()
    listed = registry.list_rules()
    assert [item["id"] for item in listed] == [
        "business.description-quality", "business.identity", "business.sections", "business.tags",
        "security.dangerous-imports", "security.permissions", "security.secret-scan", "security.url-schemes"]
    assert all(item["builtin"] is True for item in listed)
    assert len(registry.list_rules("business")) == 4 and len(registry.list_rules("security")) == 4
    assert registry.get_rule("business.identity").category == "business"
    _expect_validation_error("unknown_rule", registry.get_rule, "business.missing")
    _expect_validation_error("invalid_rule", registry.list_rules, "other")

    def evaluator(document):
        return [{"code": "draft_marker", "severity": "warning",
                 "message": "draft marker found", "path": "sections", "line": 0}]

    receipt = register_rule("business.no-draft", "business", evaluator, severity="warning",
                            description="Warn when a section mentions draft markers", registry=registry)
    assert receipt["status"] == "registered" and receipt["replaced"] is False and receipt["rule_count"] == 9
    assert receipt["rule"]["builtin"] is False and receipt["rule"]["severity"] == "warning"
    assert "business.no-draft" in [item["id"] for item in registry.list_rules("business")]
    _expect_validation_error("duplicate_rule", registry.register_rule, "business.no-draft", "business", evaluator)
    _expect_validation_error("rule_conflict", registry.register_rule, "security.no-draft", "business", evaluator)
    _expect_validation_error("invalid_rule", registry.register_rule, "bad", "business", evaluator)
    _expect_validation_error("invalid_rule", registry.register_rule, "business.bad", "other", evaluator)
    _expect_validation_error("invalid_rule", registry.register_rule, "business.bad", "business", evaluator, severity="fatal")
    _expect_validation_error("invalid_rule", registry.register_rule, "business.bad", "business", "not-callable")
    _expect_validation_error("invalid_rule", registry.register_rule, "business.bad", "business", evaluator, description="a\nb")
    monitored = {"count": 0}

    def replacement(document):
        monitored["count"] += 1
        return None

    replaced = registry.register_rule("business.no-draft", "business", replacement, severity="info",
                                      replace=True)
    assert replaced["replaced"] is True and replaced["rule_count"] == 9
    assert replaced["rule"]["severity"] == "info"
    assert registry.check_rules(clean_document(), rule_ids=["business.no-draft"], grants=READ_GRANTS)["findings"] == []
    assert monitored["count"] == 1
    removed = registry.unregister_rule("business.no-draft")
    assert removed == {"status": "removed", "rule_id": "business.no-draft", "removed": True, "rule_count": 8}
    _expect_validation_error("builtin_rule", registry.unregister_rule, "business.identity")
    _expect_validation_error("unknown_rule", registry.unregister_rule, "business.no-draft")


def test_clean_document_passes_both_capabilities():
    registry = ValidationRegistry()
    _expect_validation_error("permission_denied", check_rules, clean_document(), registry=registry)
    _expect_validation_error("permission_denied", check_security, clean_document(), grants=("exec.allowed",), registry=registry)
    _expect_validation_error("invalid_grants", check_rules, clean_document(), grants=123, registry=registry)
    business = check_rules(clean_document(), grants=READ_GRANTS, registry=registry)
    assert business["valid"] is True and business["passed"] is True
    assert business["findings"] == [] and business["diagnostics"] == []
    assert business["summary"] == {"errors": 0, "warnings": 0, "info": 0, "total": 0}
    assert business["rules_evaluated"] == ["business.description-quality", "business.identity",
                                           "business.sections", "business.tags"]
    assert business["rule_count"] == 4 and business["document"] == {"id": "custom-section",
                                                                    "name": "Custom Section", "version": "2.0.0"}
    security = check_security(clean_document(), grants=("filesystem.*",), registry=registry)
    assert security["valid"] is True and security["risk_level"] == "none"
    assert security["rules_evaluated"] == ["security.dangerous-imports", "security.permissions",
                                           "security.secret-scan", "security.url-schemes"]
    assert security["findings"] == []
    assert check_rules(clean_document(), grants={"grants": ["*"]}, registry=registry) == business
    _expect_validation_error("invalid_document", check_rules, ["not", "object"], grants=READ_GRANTS, registry=registry)


def test_business_rule_failures_and_ordering():
    registry = ValidationRegistry()
    broken = {}
    identity = registry.check_rules(broken, rule_ids=["business.identity"], grants=READ_GRANTS)
    codes = {item["code"] for item in identity["findings"]}
    assert codes == {"invalid_id", "invalid_name", "invalid_version", "invalid_type", "missing_description"}
    assert identity["valid"] is False and identity["summary"]["errors"] == 5
    assert all(item["rule_id"] == "business.identity" and item["severity"] == "error" for item in identity["findings"])
    sections = registry.check_rules(broken, rule_ids=["business.sections"], grants=READ_GRANTS)
    assert sections["findings"][0]["code"] == "missing_sections"
    tags_missing = registry.check_rules(broken, rule_ids=["business.tags"], grants=READ_GRANTS)
    assert tags_missing["valid"] is True and tags_missing["summary"]["warnings"] == 1
    assert tags_missing["findings"][0]["code"] == "missing_tags"

    doc = clean_document()
    doc["id"] = "Bad Id"
    doc["description"] = "Short"
    doc["tags"] = ["plugin", "plugin", "Bad Tag", 5]
    doc["sections"].append({"heading": "Purpose", "content": "Duplicate heading."})
    doc["sections"].append({"heading": "", "content": 5})
    result = registry.check_rules(doc, grants=READ_GRANTS)
    assert result["valid"] is False
    codes = [item["code"] for item in result["findings"]]
    for expected in ("invalid_id", "duplicate_section", "invalid_heading", "invalid_content",
                     "invalid_tag", "duplicate_tag"):
        assert expected in codes
    assert "description_too_short" in codes and "description_terminator" in codes
    severities = [item["severity"] for item in result["findings"]]
    assert severities == sorted(severities, key=lambda value: {"error": 0, "warning": 1, "info": 2}[value])
    assert result["summary"]["errors"] == sum(1 for item in result["findings"] if item["severity"] == "error")
    assert result["summary"]["warnings"] == 1 and result["summary"]["info"] == 1

    long_doc = clean_document()
    long_doc["description"] = "x" * 501
    long_result = registry.check_rules(long_doc, rule_ids=["business.identity"], grants=READ_GRANTS)
    assert [item["code"] for item in long_result["findings"]] == ["description_too_long"]
    empty_tags = clean_document()
    empty_tags["tags"] = []
    assert registry.check_rules(empty_tags, rule_ids=["business.tags"], grants=READ_GRANTS)["findings"][0]["code"] == "empty_tags"


def test_security_secrets_dangerous_apis_and_urls():
    registry = ValidationRegistry()
    doc = clean_document()
    doc["title"] = "Module"
    doc["sections"][0]["content"] = "Intro\napi" + "_key = 'demo-1234567890abcdef'"
    doc["metadata"] = {"note": "See http://example.com and javascript:alert(1)"}
    doc["sections"][1]["content"] = "Use child_" + "process or eval( input ) carefully."
    result = registry.check_security(doc, grants=READ_GRANTS)
    assert result["valid"] is False and result["risk_level"] == "high"
    secrets = [item for item in result["findings"] if item["code"] == "secret_detected"]
    assert len(secrets) == 1 and secrets[0]["line"] == 2
    assert secrets[0]["path"] == "sections[0].content" and secrets[0]["rule_id"] == "security.secret-scan"
    assert "demo-1234567890abcdef" not in json.dumps(result)
    codes = [item["code"] for item in result["findings"]]
    assert "dangerous_api" in codes and "insecure_url" in codes and "unsafe_url_scheme" in codes
    assert result["summary"]["errors"] >= 2 and result["summary"]["warnings"] >= 2
    warnings_only = clean_document()
    warnings_only["sections"][0]["content"] = "Documentation link: http://example.com/guide"
    warn_result = registry.check_security(warnings_only, grants=READ_GRANTS)
    assert warn_result["valid"] is True and warn_result["risk_level"] == "medium"
    assert [item["code"] for item in warn_result["findings"]] == ["insecure_url"]
    data_url = clean_document()
    data_url["sections"][0]["content"] = "Embed data:text/html payload"
    assert registry.check_security(data_url, grants=READ_GRANTS)["findings"][0]["code"] == "unsafe_data_url"
    cycle = clean_document()
    cycle["metadata"] = {}
    cycle["metadata"]["self"] = cycle
    cycle_result = registry.check_security(cycle, grants=READ_GRANTS)
    assert any(item["code"] == "cyclic_document" for item in cycle_result["findings"])
    assert cycle_result["valid"] is False
    assert "metadata.self" in json.dumps(cycle_result)


def test_security_permission_declaration_checks():
    registry = ValidationRegistry()
    doc = clean_document()
    doc["permissions"] = "filesystem:read"
    assert [item["code"] for item in registry.check_security(doc, grants=READ_GRANTS)["findings"]] == ["invalid_permissions"]
    doc["permissions"] = {
        "network": ["read"],
        "browser": ["read"],
        "filesystem": "read",
        "memory": ["read", "read", "delete", 5],
        "exec": ["allowed"],
    }
    result = registry.check_security(doc, grants=READ_GRANTS)
    codes = [item["code"] for item in result["findings"]]
    assert "permission_scope_forbidden" in codes and "unknown_permission_scope" in codes
    assert "invalid_permission" in codes and "duplicate_permission" in codes and "permission_not_allowed" in codes
    assert result["valid"] is False and result["risk_level"] == "high"
    assert all(item["rule_id"] == "security.permissions" for item in result["findings"])
    empty = clean_document()
    empty.pop("permissions")
    assert registry.check_security(empty, grants=READ_GRANTS)["findings"] == []


def test_rule_selection_custom_findings_and_error_isolation():
    registry = ValidationRegistry()
    selected = registry.check_rules(clean_document(), rule_ids=["business.tags"], grants=READ_GRANTS)
    assert selected["rule_count"] == 1 and selected["rules_evaluated"] == ["business.tags"]
    deduped = registry.check_rules(clean_document(), rule_ids=["business.tags", "business.tags"], grants=READ_GRANTS)
    assert deduped["rules_evaluated"] == ["business.tags"]
    _expect_validation_error("unknown_rule", registry.check_rules, clean_document(),
                             rule_ids=["business.missing"], grants=READ_GRANTS)
    _expect_validation_error("unknown_rule", registry.check_rules, clean_document(),
                             rule_ids=["security.secret-scan"], grants=READ_GRANTS)
    _expect_validation_error("invalid_rule", registry.check_rules, clean_document(),
                             rule_ids="business.tags", grants=READ_GRANTS)
    _expect_validation_error("unknown_rule", registry.check_security, clean_document(),
                             rule_ids=["business.identity"], grants=READ_GRANTS)

    def mixed_evaluator(document):
        return [
            Diagnostic("", "custom_diagnostic", "warning", "diagnostic object", "sections", 3),
            {"code": "custom_mapping", "severity": "info", "message": "mapping finding", "path": "tags"},
            {"code": "custom_default", "severity": "info"},
            None,
        ]

    registry.register_rule("business.mixed", "business", mixed_evaluator, severity="warning")
    mixed = registry.check_rules(clean_document(), rule_ids=["business.mixed"], grants=READ_GRANTS)
    assert mixed["valid"] is True and mixed["summary"] == {"errors": 0, "warnings": 1, "info": 2, "total": 3}
    assert all(item["rule_id"] == "business.mixed" for item in mixed["findings"])
    assert [item["code"] for item in mixed["findings"]] == ["custom_diagnostic", "custom_default", "custom_mapping"]

    def bad_return(document):
        return ["unexpected-string"]

    registry.register_rule("business.bad-return", "business", bad_return)
    bad = registry.check_rules(clean_document(), rule_ids=["business.bad-return"], grants=READ_GRANTS)
    assert bad["valid"] is False and bad["findings"][0]["code"] == "invalid_finding"

    def exploding(document):
        raise ValueError("hidden detail")

    registry.register_rule("business.exploding", "business", exploding)
    crashed = registry.check_rules(clean_document(), rule_ids=["business.exploding"], grants=READ_GRANTS)
    assert crashed["valid"] is False and crashed["findings"][0]["code"] == "rule_error"
    assert "ValueError" in crashed["findings"][0]["message"] and "hidden detail" not in json.dumps(crashed)

    def draft_rule(document):
        findings = []
        for index, section in enumerate(document.get("sections", [])):
            if isinstance(section, dict) and "DRAFT" in str(section.get("content", "")):
                findings.append({"code": "draft_marker", "severity": "warning",
                                 "message": "draft marker in section", "path": f"sections[{index}].content"})
        return findings

    registry.register_rule("business.no-draft", "business", draft_rule, severity="warning")
    draft_doc = clean_document()
    draft_doc["sections"][0]["content"] = "DRAFT content awaiting review."
    draft_result = registry.check_rules(draft_doc, rule_ids=["business.no-draft"], grants=READ_GRANTS)
    assert draft_result["valid"] is True and draft_result["summary"]["warnings"] == 1
    assert draft_result["findings"][0]["rule_id"] == "business.no-draft"


def test_default_registry_integration():
    reset_default_registry()
    assert len(list_rules()) == 8 and len(get_rule("security.url-schemes").id) == len("security.url-schemes")
    clean = clean_document()
    assert check_rules(clean, grants=READ_GRANTS)["valid"] is True
    assert check_security(clean, grants=READ_GRANTS)["risk_level"] == "none"
    receipt = register_rule("security.no-http", "security", lambda document: None,
                            severity="warning", description="Custom rule that accepts every document")
    assert receipt["status"] == "registered" and len(list_rules("security")) == 5
    assert get_rule("security.no-http").description == "Custom rule that accepts every document"
    assert check_rules(clean, grants=READ_GRANTS)["rule_count"] == 4
    assert unregister_rule("security.no-http")["rule_count"] == 8


def _run_plugin_tests():
    executed = []
    for name, value in sorted(list(globals().items())):
        if name.startswith("test_") and callable(value):
            value()
            executed.append(name)
    assert len(executed) >= 7
    return executed


_PASSED = _run_plugin_tests()
print(f"validation-plugin tests passed: {len(_PASSED)}")
```

## Examples

Validate a clean plugin document with both capabilities, then inspect findings
for a document containing a short description, a risky URL, and a bad
permission scope.

```python
registry = ValidationRegistry()
clean = {
    "id": "memory-plugin",
    "name": "Memory Plugin",
    "version": "2.0.0",
    "type": "plugin",
    "description": "Provides deterministic in-memory storage with injected clock.",
    "tags": ["plugin", "memory", "cache"],
    "sections": [
        {"heading": "Purpose", "content": "Store and expire values in namespaces."},
        {"heading": "Rules", "content": "Enforce read and write grants."},
    ],
    "permissions": {"memory": ["read", "write"], "filesystem": ["read"]},
}
business = check_rules(clean, grants=("filesystem.read",), registry=registry)
security = check_security(clean, grants=("filesystem.read",), registry=registry)
print(business["valid"], business["summary"])
print(security["valid"], security["risk_level"], security["rule_count"])

bad = {
    "id": "Bad Id",
    "version": "2.0",
    "type": "plugin",
    "description": "Too short",
    "tags": ["plugin", "plugin"],
    "sections": [{"heading": "Purpose", "content": "See http://example.com and eval( input )."}],
    "permissions": {"network": ["read"], "exec": ["run"]},
}
bad_business = check_rules(bad, grants=("filesystem.read",), registry=registry)
bad_security = check_security(bad, grants=("filesystem.read",), registry=registry)
print(bad_business["valid"], bad_business["summary"])
print([item["code"] for item in bad_business["findings"]])
print(bad_security["valid"], bad_security["risk_level"])
print([(item["severity"], item["code"]) for item in bad_security["findings"]])
```

Business results report `valid` and severity counts, while security results add
`risk_level`. Findings are sorted with errors first and carry the rule id, path,
and line for deterministic reporting.

## Conformance

- Declares exactly `check-rules` and `check-security`, each backed by a public
  function with permission checks, validation, and structured errors.
- Preserves `id: validation-plugin`, `name: Validation Plugin`, `type: plugin`,
  `version: 2.0.0`, `license: MIT`, tags, and TypeScript runtime `>=5.0`.
- Registers four built-in business rules and four built-in security rules with
  unique category-prefixed identifiers.
- Rejects duplicate ids, category namespace conflicts, invalid categories,
  severities, evaluator types, and descriptions without partial registration.
- Supports explicit replacement, listing, retrieval, and removal of custom
  rules while protecting built-in rules from removal.
- Produces deterministic, sorted diagnostics with stable codes, paths, line
  numbers, severity counts, evaluated rule lists, and security risk levels.
- Isolates rule exceptions and unsupported return values as diagnostics.
- Requires `filesystem.read`, scans credentials without echoing values, and
  uses only the Python standard library with no external side effects.

## Failure Modes

| Failure | Code | Behavior |
|---------|------|----------|
| Missing host grant | `permission_denied` | Rejected before rule selection |
| Malformed grants | `invalid_grants` | Structured error raised |
| Non-mapping document | `invalid_document` | Rejected before rule selection |
| Unknown rule id | `unknown_rule` | Selection or lookup raises |
| Wrong-category rule selection | `unknown_rule` | Selection rejected with field `rule_ids` |
| Invalid rule id or descriptor | `invalid_rule` | Registration or selection raises |
| Rule id outside category prefix | `rule_conflict` | Registration rejected |
| Duplicate rule without replace | `duplicate_rule` | Registration rejected, existing kept |
| Removing built-in rule | `builtin_rule` | Removal rejected |
| Rule evaluator raises | `rule_error` | Diagnostic error recorded, other rules continue |
| Unsupported finding type | `invalid_finding` | Diagnostic error recorded |
| Credential pattern in document | `secret_detected` | Error diagnostic, matched value never echoed |
| Cyclic document container | `cyclic_document` | Error diagnostic with cycle path |
| Forbidden or invalid permission | `permission_scope_forbidden`, `invalid_permission` | Error diagnostics from security rule |

## Quick Reference

| Capability | Public Function | Key Result |
|------------|-----------------|------------|
| `check-rules` | `check_rules` | `valid`, findings, summary, evaluated business rules |
| `check-security` | `check_security` | `valid`, findings, summary, `risk_level` |
| Registration | `register_rule` | Status, descriptor, replacement flag, rule count |
| Inspection | `list_rules`, `get_rule` | Sorted descriptors, immutable rule record |
| Removal | `unregister_rule` | Removed id and remaining rule count |
| Errors | `ValidationPluginError` | `code`, `message`, `field`, `details` |

## Related Modules

- `custom-section` emits section diagnostics that can be mapped into rules.
- `export-plugin` validates documents before rendering them to exports.
- `runtime-plugin` produces execution plans that validation rules can inspect.
- `memory-plugin` stores validation summaries and snapshot checksums.
- The composed `system` module wires all five plugins in dependency order.

## References

- MAM Plugin API documentation
- MAM validation specification
- MAM module metadata conventions
- Python 3.12 standard library documentation
