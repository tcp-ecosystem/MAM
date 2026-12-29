---
# MAM Metadata
id: example-access-policy
name: Role Based Access Policy
version: 2.0.0
type: policy

author: MAM Team

description: >
  Deterministic role based access control policy with role hierarchy, scoped
  role bindings, wildcard permission matching, deny-overrides-allow
  evaluation, effective permission inspection, and explainable access reports.
  Pure evaluation with structured diagnostics and no network or filesystem
  side effects.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - policy
  - rbac
  - access-control

dependencies: []

capabilities:
  - bind_role
  - authorize_action
  - effective_permissions
  - access_report

permissions:
  filesystem:
    - read
---

# Role Based Access Policy

## Purpose

Role Based Access Policy answers one authorization question for a subject, an
action, and a resource: is access allowed, and exactly which rule decided it?
It implements role based access control with role inheritance, bindings scoped
by resource pattern, wildcard matching, and a strict deny-overrides-allow
evaluation order. Anything that is not explicitly granted is denied by the
default-deny rule, so adding a new resource or action without granting it is
always safe.

Roles are named collections of allow and deny permission rules plus optional
parent roles. Each permission is a resource pattern and an action pattern,
written either as `resource_pattern:action_pattern` or as a mapping with
`resource` and `action` keys. Patterns support `*` for any sequence of
characters, including an empty sequence, and `?` for any single character.
Inheritance is transitive and is validated at construction: unknown parents
and hierarchy cycles raise before any binding can be created.

Subjects receive roles through bindings. A binding carries a scope wildcard,
defaulting to `*`, so the same subject can be an editor for `docs/*` without
holding that role for `billing/*`. At authorization time only bindings whose
scope matches the requested resource contribute roles; those roles are expanded
through the hierarchy and every allow and deny rule is evaluated against the
requested resource and action. Matching deny rules always win. When no rule
matches, the verdict is default deny with an explanation.

The module exposes `bind_role`, `authorize_action`, `effective_permissions`,
and `access_report`, both as methods on `AccessPolicy` and as module-level
functions taking a policy instance. It uses only the Python standard library,
performs no network or filesystem operations, reads no environment variables,
and keeps no global mutable state.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| roles | object | Yes for policy | Role name to `{parents, allow, deny, description}` definition |
| bindings | array | No for policy | Initial bindings with `subject`, `role`, optional `scope` |
| subject | string | Yes for bindings and checks | Non-empty identifier up to 128 characters, no NUL |
| role | string | Yes for binding | Defined role name up to 128 characters |
| scope | string | No for binding | Resource wildcard where binding applies, defaults to `*` |
| action | string | Yes for authorization | Non-empty action name up to 128 characters, no NUL |
| resource | string | Yes for authorization | Non-empty resource name up to 256 characters, no NUL |
| permission | string or object | Yes in role rules | `resource_pattern:action_pattern` or `{resource, action}` mapping |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| allowed | boolean | True only when an allow rule matched and no deny rule matched |
| decision | string | `allow` or `deny` |
| matched_rule | string | `role:permission` of the deciding rule, or `default-deny` |
| reason | string | Primary human-readable explanation |
| reasons | array | Ordered explanation lines |
| roles | array | Effective role names after binding scope and hierarchy expansion |
| bindings | array | Bindings contributing to the evaluation with `role` and `scope` |
| allowed_by | array | Allow matches with rule, role, permission, and patterns |
| denied_by | array | Deny matches with rule, role, permission, and patterns |
| allow_rules | array | Effective allow rule entries for `effective_permissions` |
| deny_rules | array | Effective deny rule entries for `effective_permissions` |
| bound | boolean | True when a binding exists after `bind_role` |
| added | boolean | True only when `bind_role` created a new binding |
| binding_count | integer | Total stored bindings after the call |
| kind | string | `policy` or `subject` report kind |
| diagnostics | array | Ordered machine-readable tags for logs and audit |

## Capabilities

### bind_role

Validate a subject, a defined role, and a scope wildcard, then add the binding
if an identical one does not already exist. Binding is idempotent: repeating
the same triple returns `bound=true`, `added=false`, and a `duplicate_binding`
diagnostic without changing state. Every successful call reports the binding
count and the subject's effective roles across all scopes. Invalid roles or
malformed identifiers raise before mutation.

### authorize_action

Evaluate one request end to end: find bindings for the subject whose scope
matches the resource, expand roles through the parent hierarchy, collect
matching allow and deny rules from every effective role, and apply deny
precedence. A matching deny returns `decision=deny` even when allow rules also
matched, with both sets reported. A matching allow with no deny returns
`decision=allow`. No match returns `default-deny`. Results include the deciding
rule, reasons, effective roles, applied bindings, and diagnostics.

### effective_permissions

Return the effective role set, applied bindings, and the complete allow and
deny rule lists for a subject. When a resource is supplied, only bindings whose
scope matches that resource contribute roles; when omitted, all bindings for
the subject are aggregated. Rules are sorted deterministically by role and
permission, and wildcard patterns are preserved so callers can audit exactly
what the policy grants before combining them with `authorize_action`.

### access_report

Produce an explainable report for audit or administration. With a subject and
optional resource, return all bindings, applied bindings, effective roles, rule
counts, and the nested effective permission detail. Without a subject, return
a global snapshot: sorted roles with parents, allow and deny rules, sorted
bindings, subject summaries with expanded roles, and counts. Reports are fresh
dictionaries and never mutate policy state.

## Rules

- Identifiers are validated as non-empty strings with no NUL: subject, role,
  and action up to 128 characters, resource up to 256 characters, patterns up
  to 128 characters, descriptions up to 500 characters.
- Role definitions accept only `parents`, `allow`, `deny`, and `description`.
  Unknown keys, non-sequence rule lists, duplicate parents, and malformed
  permissions raise `TypeError` or `ValueError` during construction.
- Every parent name must refer to a defined role. Hierarchy cycles, including
  self-inheritance and multi-role loops, raise `ValueError` with the cycle path.
- Permissions use `resource_pattern:action_pattern` split at the last colon.
  Both sides must be non-empty. Mapping form accepts `resource` and `action`.
- Wildcard matching is anchored: `*` matches any sequence including empty, `?`
  matches exactly one character, and all other characters match literally.
  Matching is case-sensitive and deterministic.
- A binding's scope is matched with the same wildcard matcher against the
  requested resource. A binding with scope `*` applies to every resource.
- Effective roles are the transitive closure of roles from applicable bindings,
  returned sorted alphabetically. Duplicate roles across bindings collapse.
- Every allow and deny rule of every effective role is considered. A deny match
  overrides every allow match, regardless of role, hierarchy depth, or rule
  order. Within each match list, entries are ordered by role name then
  permission string; `matched_rule` is the first entry.
- If no deny or allow rule matches, the verdict is `decision=deny`,
  `allowed=false`, and `matched_rule=default-deny`.
- `effective_permissions` with no resource aggregates all bindings for the
  subject; with a resource it filters bindings by scope. It reports rule sets
  rather than collapsing wildcard patterns; concrete decisions come from
  `authorize_action`.
- `bind_role` rejects undefined roles and never removes existing bindings.
  Identical bindings are idempotent; different scopes for the same subject and
  role are stored separately. Policy bindings are capped at 10,000 entries.
- All functions are pure except the administrative append inside `bind_role`;
  no implicit role grants, environment reads, network calls, or file writes.

## Workflow

```mermaid
flowchart TD
    A[authorize_action subject action resource] --> B{inputs valid}
    B -->|no| X[raise TypeError or ValueError]
    B -->|yes| C[select bindings for subject whose scope matches resource]
    C --> D[expand bound roles through parent hierarchy]
    D --> E[collect allow and deny rules from effective roles]
    E --> F[test each rule resource pattern against resource]
    F --> G[test each rule action pattern against action]
    G --> H{any deny rule matched}
    H -->|yes| I[decision deny deny overrides allow]
    H -->|no| J{any allow rule matched}
    J -->|yes| K[decision allow with first matched rule]
    J -->|no| L[decision deny default-deny]
    I --> M[return verdict reasons roles bindings diagnostics]
    K --> M
    L --> M
    N[bind_role subject role scope] --> O{role exists and fields valid}
    O -->|no| X
    O -->|yes| P{identical binding exists}
    P -->|yes| Q[return bound true added false duplicate diagnostic]
    P -->|no| R[append binding return added true]
```

## Python

```python
"""Deterministic role based access policy evaluation (stdlib only)."""

from __future__ import annotations

import re
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from typing import Any

MAX_ID_LENGTH = 128
MAX_RESOURCE_LENGTH = 256
MAX_DESCRIPTION_LENGTH = 500
MAX_ROLES = 256
MAX_RULES_PER_ROLE = 512
MAX_BINDINGS = 10_000
ROLE_KEYS = frozenset({"parents", "allow", "deny", "description"})
BINDING_KEYS = frozenset({"subject", "role", "scope"})
PERMISSION_KEYS = frozenset({"resource", "action"})


def _validate_text(value: Any, label: str, max_length: int) -> str:
    if not isinstance(value, str):
        raise TypeError(f"{label} must be a string")
    if value.strip() == "":
        raise ValueError(f"{label} must be non-empty")
    if "\x00" in value:
        raise ValueError(f"{label} must not contain NUL characters")
    if len(value) > max_length:
        raise ValueError(f"{label} must be at most {max_length} characters")
    return value


def _validate_pattern(value: Any, label: str) -> str:
    return _validate_text(value, label, MAX_ID_LENGTH)


def _wildcard_match(pattern: str, value: str) -> bool:
    parts = [
        ".*" if char == "*" else "." if char == "?" else re.escape(char)
        for char in pattern
    ]
    return re.fullmatch("".join(parts), value) is not None


@dataclass(frozen=True, slots=True)
class _Permission:
    resource: str
    action: str
    raw: str


@dataclass(frozen=True, slots=True)
class _Role:
    name: str
    parents: tuple[str, ...]
    allow: tuple[_Permission, ...]
    deny: tuple[_Permission, ...]
    description: str


@dataclass(frozen=True, slots=True)
class _Binding:
    subject: str
    role: str
    scope: str


def _parse_permission(entry: Any, label: str) -> _Permission:
    if isinstance(entry, str):
        _validate_text(entry, label, MAX_ID_LENGTH * 2 + 1)
        resource, separator, action = entry.rpartition(":")
        if separator == "" or resource == "" or action == "":
            raise ValueError(f"{label} must use resource_pattern:action_pattern")
    elif isinstance(entry, Mapping):
        unknown = set(entry) - PERMISSION_KEYS
        if unknown:
            raise ValueError(f"{label} has unknown fields: {sorted(unknown)}")
        resource = entry.get("resource")
        action = entry.get("action")
        if not isinstance(resource, str) or not isinstance(action, str):
            raise TypeError(f"{label} resource and action must be strings")
    else:
        raise TypeError(f"{label} must be a string or mapping")
    resource_pattern = _validate_pattern(resource, f"{label}.resource")
    action_pattern = _validate_pattern(action, f"{label}.action")
    return _Permission(
        resource_pattern, action_pattern, f"{resource_pattern}:{action_pattern}"
    )


def _normalize_role(name: Any, raw: Any) -> _Role:
    role_name = _validate_text(name, "role name", MAX_ID_LENGTH)
    if not isinstance(raw, Mapping):
        raise TypeError(f"role {role_name!r} definition must be a mapping")
    unknown = set(raw) - ROLE_KEYS
    if unknown:
        raise ValueError(f"role {role_name!r} has unknown fields: {sorted(unknown)}")
    raw_parents = raw.get("parents", [])
    if isinstance(raw_parents, (str, bytes)) or not isinstance(raw_parents, Sequence):
        raise TypeError(f"role {role_name!r} parents must be a sequence")
    parents: list[str] = []
    for index, parent in enumerate(raw_parents):
        parent_name = _validate_text(parent, f"role {role_name!r} parent[{index}]", MAX_ID_LENGTH)
        if parent_name in parents:
            raise ValueError(f"role {role_name!r} has duplicate parent {parent_name!r}")
        parents.append(parent_name)
    lists: dict[str, tuple[_Permission, ...]] = {}
    for key in ("allow", "deny"):
        raw_rules = raw.get(key, [])
        if isinstance(raw_rules, (str, bytes)) or not isinstance(raw_rules, Sequence):
            raise TypeError(f"role {role_name!r} {key} must be a sequence")
        if len(raw_rules) > MAX_RULES_PER_ROLE:
            raise ValueError(f"role {role_name!r} {key} exceeds {MAX_RULES_PER_ROLE} rules")
        lists[key] = tuple(
            _parse_permission(item, f"role {role_name!r} {key}[{index}]")
            for index, item in enumerate(raw_rules)
        )
    description = raw.get("description", "")
    if not isinstance(description, str):
        raise TypeError(f"role {role_name!r} description must be a string")
    if "\x00" in description or len(description) > MAX_DESCRIPTION_LENGTH:
        raise ValueError(f"role {role_name!r} description is invalid")
    return _Role(role_name, tuple(parents), lists["allow"], lists["deny"], description)


class AccessPolicy:
    """Role hierarchy, scoped bindings, and deny-overrides-allow evaluation."""

    def __init__(self, roles: Mapping[str, Mapping[str, Any]],
                 bindings: Sequence[Mapping[str, Any] | tuple[str, str, str]] | None = None) -> None:
        if not isinstance(roles, Mapping):
            raise TypeError("roles must be a mapping")
        if len(roles) > MAX_ROLES:
            raise ValueError(f"roles must contain at most {MAX_ROLES} entries")
        self._roles: dict[str, _Role] = {}
        for raw_name, raw_def in roles.items():
            role = _normalize_role(raw_name, raw_def)
            if role.name in self._roles:
                raise ValueError(f"duplicate role name {role.name!r}")
            self._roles[role.name] = role
        for role in self._roles.values():
            for parent in role.parents:
                if parent not in self._roles:
                    raise ValueError(
                        f"role {role.name!r} references unknown parent {parent!r}"
                    )
        self._validate_hierarchy()
        self._bindings: list[_Binding] = []
        if bindings is not None:
            if isinstance(bindings, (str, bytes)) or not isinstance(bindings, Sequence):
                raise TypeError("bindings must be a sequence")
            if len(bindings) > MAX_BINDINGS:
                raise ValueError(f"bindings must contain at most {MAX_BINDINGS} entries")
            for index, raw in enumerate(bindings):
                binding = self._parse_binding(raw, index)
                if binding not in self._bindings:
                    self._bindings.append(binding)

    def _validate_hierarchy(self) -> None:
        state: dict[str, int] = {}

        def visit(name: str, path: list[str]) -> None:
            if state.get(name) == 1:
                cycle = " -> ".join(path + [name])
                raise ValueError(f"role hierarchy cycle detected: {cycle}")
            if state.get(name) == 2:
                return
            state[name] = 1
            for parent in self._roles[name].parents:
                visit(parent, path + [name])
            state[name] = 2

        for name in sorted(self._roles):
            visit(name, [])

    def _parse_binding(self, raw: Any, index: int) -> _Binding:
        if isinstance(raw, Mapping):
            unknown = set(raw) - BINDING_KEYS
            if unknown:
                raise ValueError(f"bindings[{index}] has unknown fields: {sorted(unknown)}")
            subject = raw.get("subject")
            role = raw.get("role")
            scope = raw.get("scope", "*")
        elif isinstance(raw, (tuple, list)) and len(raw) in (2, 3):
            subject = raw[0]
            role = raw[1]
            scope = raw[2] if len(raw) == 3 else "*"
        else:
            raise TypeError(f"bindings[{index}] must be a mapping or 2-3 tuple")
        subject_name = _validate_text(subject, f"bindings[{index}].subject", MAX_ID_LENGTH)
        role_name = _validate_text(role, f"bindings[{index}].role", MAX_ID_LENGTH)
        if role_name not in self._roles:
            raise ValueError(f"bindings[{index}] references unknown role {role_name!r}")
        scope_pattern = _validate_pattern(scope, f"bindings[{index}].scope")
        return _Binding(subject_name, role_name, scope_pattern)

    def _expanded_roles(self, base_roles: set[str]) -> list[str]:
        seen: set[str] = set()
        stack = list(base_roles)
        while stack:
            role_name = stack.pop()
            if role_name in seen:
                continue
            seen.add(role_name)
            stack.extend(self._roles[role_name].parents)
        return sorted(seen)

    def _subject_bindings(self, subject: str, resource: str | None) -> list[_Binding]:
        matches = [binding for binding in self._bindings if binding.subject == subject]
        if resource is not None:
            matches = [
                binding for binding in matches
                if _wildcard_match(binding.scope, resource)
            ]
        return sorted(matches, key=lambda item: (item.role, item.scope))

    def bind_role(self, subject: str, role: str, scope: str = "*") -> dict[str, Any]:
        subject_name = _validate_text(subject, "subject", MAX_ID_LENGTH)
        role_name = _validate_text(role, "role", MAX_ID_LENGTH)
        if role_name not in self._roles:
            raise ValueError(f"unknown role {role_name!r}")
        scope_pattern = _validate_pattern(scope, "scope")
        binding = _Binding(subject_name, role_name, scope_pattern)
        if binding in self._bindings:
            effective = self._expanded_roles({
                item.role for item in self._bindings if item.subject == subject_name
            })
            return {
                "bound": True, "added": False, "subject": subject_name,
                "role": role_name, "scope": scope_pattern,
                "binding_count": len(self._bindings),
                "effective_roles": effective,
                "reasons": [f"binding already exists for {subject_name} as {role_name}"],
                "diagnostics": ["duplicate_binding"],
            }
        if len(self._bindings) >= MAX_BINDINGS:
            raise ValueError(f"bindings are limited to {MAX_BINDINGS} entries")
        self._bindings.append(binding)
        effective = self._expanded_roles({
            item.role for item in self._bindings if item.subject == subject_name
        })
        return {
            "bound": True, "added": True, "subject": subject_name,
            "role": role_name, "scope": scope_pattern,
            "binding_count": len(self._bindings),
            "effective_roles": effective,
            "reasons": [f"bound {subject_name} to role {role_name} for scope {scope_pattern}"],
            "diagnostics": [f"bound:{subject_name}:{role_name}:{scope_pattern}"],
        }

    def authorize_action(self, subject: str, action: str,
                         resource: str) -> dict[str, Any]:
        subject_name = _validate_text(subject, "subject", MAX_ID_LENGTH)
        action_name = _validate_text(action, "action", MAX_ID_LENGTH)
        resource_name = _validate_text(resource, "resource", MAX_RESOURCE_LENGTH)
        bindings = self._subject_bindings(subject_name, resource_name)
        roles = self._expanded_roles({binding.role for binding in bindings})
        allow_matches: list[dict[str, Any]] = []
        deny_matches: list[dict[str, Any]] = []
        for role_name in roles:
            role = self._roles[role_name]
            for permission in role.allow:
                if (_wildcard_match(permission.resource, resource_name)
                        and _wildcard_match(permission.action, action_name)):
                    allow_matches.append({
                        "rule": f"{role_name}:{permission.raw}",
                        "role": role_name,
                        "permission": permission.raw,
                        "resource_pattern": permission.resource,
                        "action_pattern": permission.action,
                    })
            for permission in role.deny:
                if (_wildcard_match(permission.resource, resource_name)
                        and _wildcard_match(permission.action, action_name)):
                    deny_matches.append({
                        "rule": f"{role_name}:{permission.raw}",
                        "role": role_name,
                        "permission": permission.raw,
                        "resource_pattern": permission.resource,
                        "action_pattern": permission.action,
                    })
        allow_matches.sort(key=lambda item: (item["role"], item["permission"]))
        deny_matches.sort(key=lambda item: (item["role"], item["permission"]))
        binding_entries = [{"role": item.role, "scope": item.scope} for item in bindings]
        base = {
            "subject": subject_name, "action": action_name, "resource": resource_name,
            "roles": roles, "bindings": binding_entries,
            "allowed_by": allow_matches, "denied_by": deny_matches,
        }
        if deny_matches:
            rule = deny_matches[0]["rule"]
            reasons = [f"explicit deny rule {rule} matches {action_name} on {resource_name}"]
            if allow_matches:
                reasons.append(
                    f"deny overrides {len(allow_matches)} matching allow rule(s)"
                )
            return {
                **base, "allowed": False, "decision": "deny", "matched_rule": rule,
                "reason": reasons[0], "reasons": reasons,
                "diagnostics": [
                    "decision:deny", "deny_overrides_allow",
                    f"denied_by:{rule}", f"effective_roles:{len(roles)}",
                ],
            }
        if allow_matches:
            rule = allow_matches[0]["rule"]
            reason = f"allow rule {rule} grants {action_name} on {resource_name}"
            return {
                **base, "allowed": True, "decision": "allow", "matched_rule": rule,
                "reason": reason, "reasons": [reason],
                "diagnostics": [
                    "decision:allow", f"matched:{rule}",
                    f"effective_roles:{len(roles)}",
                ],
            }
        if not bindings:
            reason = (
                f"subject {subject_name!r} has no binding whose scope matches "
                f"{resource_name!r}"
            )
        else:
            reason = (
                f"no allow rule grants {action_name} on {resource_name} to "
                f"{subject_name!r}; default deny applies"
            )
        return {
            **base, "allowed": False, "decision": "deny",
            "matched_rule": "default-deny", "reason": reason, "reasons": [reason],
            "diagnostics": ["decision:deny", "default_deny"],
        }

    def effective_permissions(self, subject: str,
                              resource: str | None = None) -> dict[str, Any]:
        subject_name = _validate_text(subject, "subject", MAX_ID_LENGTH)
        resource_name = None
        if resource is not None:
            resource_name = _validate_text(resource, "resource", MAX_RESOURCE_LENGTH)
        bindings = self._subject_bindings(subject_name, resource_name)
        roles = self._expanded_roles({binding.role for binding in bindings})
        allow_entries: list[dict[str, Any]] = []
        deny_entries: list[dict[str, Any]] = []
        for role_name in roles:
            role = self._roles[role_name]
            for permission in role.allow:
                allow_entries.append({
                    "role": role_name, "permission": permission.raw,
                    "resource_pattern": permission.resource,
                    "action_pattern": permission.action,
                })
            for permission in role.deny:
                deny_entries.append({
                    "role": role_name, "permission": permission.raw,
                    "resource_pattern": permission.resource,
                    "action_pattern": permission.action,
                })
        allow_entries.sort(key=lambda item: (item["role"], item["permission"]))
        deny_entries.sort(key=lambda item: (item["role"], item["permission"]))
        binding_entries = [
            {"role": item.role, "scope": item.scope} for item in bindings
        ]
        reasons = [
            f"{subject_name} has effective roles {', '.join(roles) if roles else 'none'}"
        ]
        if resource_name is not None:
            reasons.append(f"bindings filtered by scope matching {resource_name!r}")
        diagnostics = ["permissions:effective"]
        if not bindings:
            diagnostics.append("no_bindings")
        return {
            "subject": subject_name,
            "resource": resource_name,
            "scope": "all" if resource_name is None else "resource",
            "bindings": binding_entries,
            "roles": roles,
            "allow_rules": allow_entries,
            "deny_rules": deny_entries,
            "rule_counts": {"allow": len(allow_entries), "deny": len(deny_entries)},
            "deny_overrides_allow": True,
            "reasons": reasons,
            "diagnostics": diagnostics,
        }

    def access_report(self, subject: str | None = None,
                      resource: str | None = None) -> dict[str, Any]:
        if subject is None:
            if resource is not None:
                raise ValueError("resource requires a subject")
            subjects = sorted({binding.subject for binding in self._bindings})
            subject_reports: dict[str, dict[str, Any]] = {}
            for name in subjects:
                bindings = self._subject_bindings(name, None)
                roles = self._expanded_roles({item.role for item in bindings})
                subject_reports[name] = {
                    "bindings": [
                        {"role": item.role, "scope": item.scope} for item in bindings
                    ],
                    "roles": roles,
                }
            binding_entries = [
                {"subject": item.subject, "role": item.role, "scope": item.scope}
                for item in sorted(
                    self._bindings,
                    key=lambda entry: (entry.subject, entry.role, entry.scope),
                )
            ]
            roles_snapshot = {
                name: {
                    "parents": list(role.parents),
                    "allow": [item.raw for item in role.allow],
                    "deny": [item.raw for item in role.deny],
                    "description": role.description,
                }
                for name, role in sorted(self._roles.items())
            }
            return {
                "kind": "policy",
                "role_count": len(roles_snapshot),
                "subject_count": len(subjects),
                "binding_count": len(binding_entries),
                "roles": roles_snapshot,
                "bindings": binding_entries,
                "subjects": subject_reports,
                "deny_overrides_allow": True,
                "reasons": [
                    f"{len(roles_snapshot)} roles, {len(subjects)} subjects, "
                    f"{len(binding_entries)} bindings"
                ],
                "diagnostics": ["report:policy"],
            }
        subject_name = _validate_text(subject, "subject", MAX_ID_LENGTH)
        if resource is not None:
            resource = _validate_text(resource, "resource", MAX_RESOURCE_LENGTH)
        all_bindings = self._subject_bindings(subject_name, None)
        permissions = self.effective_permissions(subject_name, resource)
        return {
            "kind": "subject",
            "subject": subject_name,
            "resource": resource,
            "bindings": [
                {"role": item.role, "scope": item.scope} for item in all_bindings
            ],
            "applied_bindings": permissions["bindings"],
            "roles": permissions["roles"],
            "allow_rule_count": len(permissions["allow_rules"]),
            "deny_rule_count": len(permissions["deny_rules"]),
            "deny_overrides_allow": True,
            "permissions": permissions,
            "reasons": [
                f"{subject_name} holds {len(permissions['roles'])} effective role(s) "
                f"with {len(permissions['allow_rules'])} allow and "
                f"{len(permissions['deny_rules'])} deny rule(s)"
            ],
            "diagnostics": [
                "report:subject", f"bindings:{len(all_bindings)}",
            ],
        }


def bind_role(policy: AccessPolicy, subject: str, role: str,
              scope: str = "*") -> dict[str, Any]:
    """Bind a subject to a defined role within a resource scope wildcard."""
    if not isinstance(policy, AccessPolicy):
        raise TypeError("policy must be an AccessPolicy")
    return policy.bind_role(subject, role, scope)


def authorize_action(policy: AccessPolicy, subject: str, action: str,
                     resource: str) -> dict[str, Any]:
    """Authorize one action on one resource using deny-overrides-allow."""
    if not isinstance(policy, AccessPolicy):
        raise TypeError("policy must be an AccessPolicy")
    return policy.authorize_action(subject, action, resource)


def effective_permissions(policy: AccessPolicy, subject: str,
                          resource: str | None = None) -> dict[str, Any]:
    """Return effective roles, bindings, and allow/deny rules for a subject."""
    if not isinstance(policy, AccessPolicy):
        raise TypeError("policy must be an AccessPolicy")
    return policy.effective_permissions(subject, resource)


def access_report(policy: AccessPolicy, subject: str | None = None,
                  resource: str | None = None) -> dict[str, Any]:
    """Return a global or subject-scoped explainable access report."""
    if not isinstance(policy, AccessPolicy):
        raise TypeError("policy must be an AccessPolicy")
    return policy.access_report(subject, resource)
```

## Tests

### Input

```yaml
roles:
  viewer:
    allow: ["docs/*:read", "reports/*:read"]
  editor:
    parents: ["viewer"]
    allow: ["docs/*:write"]
  admin:
    parents: ["editor"]
    allow: ["*:*"]
    deny: ["billing/*:*"]
bindings:
  - subject: alice
    role: admin
    scope: "*"
request:
  action: delete
  resource: billing/invoice-7
```

### Expected

```yaml
allowed: false
decision: deny
matched_rule: "admin:billing/*:*"
roles: ["admin", "editor", "viewer"]
```

```python
def expect_error(error_type, call):
    try:
        call()
    except error_type:
        return
    raise AssertionError(f"expected {error_type.__name__}")


def make_policy():
    roles = {
        "viewer": {"allow": ["docs/*:read", "reports/*:read"]},
        "editor": {
            "parents": ["viewer"],
            "allow": ["docs/*:write", {"resource": "docs/*", "action": "create"}],
            "description": "Can author documents",
        },
        "admin": {
            "parents": ["editor"],
            "allow": ["*:*"],
            "deny": ["billing/*:*"],
        },
        "support": {
            "allow": ["tickets/*:read", "tickets/*:update"],
            "deny": ["tickets/*:delete"],
        },
    }
    bindings = [
        {"subject": "alice", "role": "admin", "scope": "*"},
        {"subject": "bob", "role": "editor", "scope": "docs/*"},
        {"subject": "carol", "role": "support", "scope": "*"},
    ]
    return AccessPolicy(roles, bindings)


def test_role_hierarchy_grants_inherited_permissions_and_default_denies():
    policy = make_policy()
    read = authorize_action(policy, "bob", "read", "docs/guide")
    assert read["allowed"] is True
    assert read["decision"] == "allow"
    assert read["matched_rule"] == "viewer:docs/*:read"
    assert read["roles"] == ["editor", "viewer"]
    assert read["bindings"] == [{"role": "editor", "scope": "docs/*"}]
    assert len(read["allowed_by"]) >= 1
    assert read["denied_by"] == []
    write = policy.authorize_action("bob", "write", "docs/guide")
    assert write["allowed"] is True
    assert write["matched_rule"] == "editor:docs/*:write"
    create = policy.authorize_action("bob", "create", "docs/new")
    assert create["allowed"] is True
    assert create["matched_rule"] == "editor:docs/*:create"
    read_any = authorize_action(policy, "alice", "archive", "warehouse/box-1")
    assert read_any["allowed"] is True
    assert read_any["matched_rule"] == "admin:*:*"
    assert read_any["roles"] == ["admin", "editor", "viewer"]
    denied = policy.authorize_action("bob", "delete", "docs/guide")
    assert denied["allowed"] is False
    assert denied["decision"] == "deny"
    assert denied["matched_rule"] == "default-deny"
    assert denied["allowed_by"] == []
    assert denied["denied_by"] == []
    assert denied["diagnostics"] == ["decision:deny", "default_deny"]


def test_deny_overrides_allow_even_with_wildcard_grant():
    policy = make_policy()
    denied = authorize_action(policy, "alice", "delete", "billing/invoice-7")
    assert denied["allowed"] is False
    assert denied["decision"] == "deny"
    assert denied["matched_rule"] == "admin:billing/*:*"
    assert [item["rule"] for item in denied["denied_by"]] == ["admin:billing/*:*"]
    assert [item["rule"] for item in denied["allowed_by"]] == ["admin:*:*"]
    assert "deny overrides 1 matching allow rule(s)" in denied["reasons"]
    assert "deny_overrides_allow" in denied["diagnostics"]
    allowed = authorize_action(policy, "alice", "read", "reports/q3")
    assert allowed["allowed"] is True
    assert allowed["matched_rule"] == "admin:*:*"


def test_scoped_bindings_restrict_roles_to_matching_resources():
    policy = make_policy()
    in_scope = authorize_action(policy, "bob", "write", "docs/roadmap")
    assert in_scope["allowed"] is True
    assert in_scope["roles"] == ["editor", "viewer"]
    assert in_scope["matched_rule"] == "editor:docs/*:write"
    out_scope = authorize_action(policy, "bob", "write", "reports/q3")
    assert out_scope["allowed"] is False
    assert out_scope["roles"] == []
    assert out_scope["bindings"] == []
    assert out_scope["matched_rule"] == "default-deny"
    assert "no binding whose scope matches" in out_scope["reason"]
    support_delete = authorize_action(policy, "carol", "delete", "tickets/55")
    assert support_delete["allowed"] is False
    assert support_delete["matched_rule"] == "support:tickets/*:delete"
    assert support_delete["allowed_by"] == []
    support_update = authorize_action(policy, "carol", "update", "tickets/55")
    assert support_update["allowed"] is True
    assert support_update["matched_rule"] == "support:tickets/*:update"


def test_wildcard_question_mark_and_pattern_anchoring():
    policy = AccessPolicy(
        {
            "reader": {"allow": ["docs/?.md:read", "docs/*:list"]},
            "shared": {"parents": ["reader"], "allow": ["shared/*:read"]},
        },
        bindings=[{"subject": "dana", "role": "shared", "scope": "docs/*"}],
    )
    exact_question = authorize_action(policy, "dana", "read", "docs/a.md")
    assert exact_question["allowed"] is True
    assert exact_question["matched_rule"] == "reader:docs/?.md:read"
    assert exact_question["roles"] == ["reader", "shared"]
    too_long = authorize_action(policy, "dana", "read", "docs/ab.md")
    assert too_long["allowed"] is False
    assert too_long["matched_rule"] == "default-deny"
    scope_filtered = authorize_action(policy, "dana", "list", "reports/a")
    assert scope_filtered["allowed"] is False
    unscoped_policy = AccessPolicy(
        {"reader": {"allow": ["docs/?.md:read"]}},
        bindings=[{"subject": "erin", "role": "reader"}],
    )
    assert authorize_action(unscoped_policy, "erin", "read", "docs/x.md")["allowed"] is True
    assert authorize_action(unscoped_policy, "erin", "read", "xdocs/x.md")["allowed"] is False


def test_bind_role_is_idempotent_and_validates_assignments():
    policy = make_policy()
    before = policy.access_report()["binding_count"]
    first = bind_role(policy, "frank", "support", "tickets/*")
    assert first["bound"] is True
    assert first["added"] is True
    assert first["binding_count"] == before + 1
    assert first["effective_roles"] == ["support"]
    assert first["diagnostics"] == ["bound:frank:support:tickets/*"]
    duplicate = bind_role(policy, "frank", "support", "tickets/*")
    assert duplicate["bound"] is True
    assert duplicate["added"] is False
    assert duplicate["binding_count"] == before + 1
    assert duplicate["diagnostics"] == ["duplicate_binding"]
    second = policy.bind_role("frank", "admin", "*")
    assert second["added"] is True
    assert second["effective_roles"] == ["admin", "editor", "support", "viewer"]
    expect_error(ValueError, lambda: policy.bind_role("gina", "wizard", "*"))
    expect_error(ValueError, lambda: policy.bind_role("", "viewer", "*"))
    expect_error(ValueError, lambda: policy.bind_role("gina", "viewer", ""))
    expect_error(ValueError, lambda: policy.bind_role("gina", "viewer", "bad\x00scope"))
    expect_error(TypeError, lambda: policy.bind_role(42, "viewer", "*"))


def test_effective_permissions_all_scopes_and_filtered_resource():
    policy = make_policy()
    all_scopes = effective_permissions(policy, "bob")
    assert all_scopes["scope"] == "all"
    assert all_scopes["resource"] is None
    assert all_scopes["roles"] == ["editor", "viewer"]
    assert all_scopes["rule_counts"] == {"allow": 4, "deny": 0}
    assert all_scopes["bindings"] == [{"role": "editor", "scope": "docs/*"}]
    assert [rule["permission"] for rule in all_scopes["allow_rules"]] == [
        "docs/*:create", "docs/*:write", "docs/*:read", "reports/*:read",
    ]
    filtered = policy.effective_permissions("bob", "docs/guide")
    assert filtered["scope"] == "resource"
    assert filtered["resource"] == "docs/guide"
    assert filtered["roles"] == ["editor", "viewer"]
    outside = policy.effective_permissions("bob", "reports/q3")
    assert outside["roles"] == []
    assert outside["allow_rules"] == []
    assert "no_bindings" in outside["diagnostics"]
    admin = policy.effective_permissions("alice")
    assert admin["rule_counts"]["deny"] == 1
    assert admin["deny_rules"][0]["permission"] == "billing/*:*"
    unknown_subject = policy.effective_permissions("nobody")
    assert unknown_subject["roles"] == []
    assert unknown_subject["allow_rules"] == []


def test_access_report_global_and_subject_views_are_immutable():
    policy = make_policy()
    report = access_report(policy)
    assert report["kind"] == "policy"
    assert report["role_count"] == 4
    assert report["subject_count"] == 3
    assert report["binding_count"] == 3
    assert list(report["roles"]) == ["admin", "editor", "support", "viewer"]
    assert report["subjects"]["alice"]["roles"] == ["admin", "editor", "viewer"]
    assert report["subjects"]["bob"]["bindings"] == [{"role": "editor", "scope": "docs/*"}]
    assert report["bindings"] == [
        {"subject": "alice", "role": "admin", "scope": "*"},
        {"subject": "bob", "role": "editor", "scope": "docs/*"},
        {"subject": "carol", "role": "support", "scope": "*"},
    ]
    report["bindings"].clear()
    report["roles"]["admin"]["allow"].append("mutated")
    assert policy.access_report()["binding_count"] == 3
    assert "mutated" not in policy.access_report()["roles"]["admin"]["allow"]
    subject_report = policy.access_report("bob", "docs/guide")
    assert subject_report["kind"] == "subject"
    assert subject_report["subject"] == "bob"
    assert subject_report["resource"] == "docs/guide"
    assert subject_report["roles"] == ["editor", "viewer"]
    assert subject_report["allow_rule_count"] == 4
    assert subject_report["permissions"]["roles"] == ["editor", "viewer"]
    empty_report = policy.access_report("nobody")
    assert empty_report["bindings"] == []
    assert empty_report["roles"] == []
    expect_error(ValueError, lambda: policy.access_report(resource="docs/x"))
    expect_error(ValueError, lambda: policy.access_report("", None))
    expect_error(ValueError, lambda: policy.access_report("bob", ""))


def test_invalid_definitions_cycles_and_bad_requests_raise_before_changes():
    expect_error(TypeError, lambda: AccessPolicy([]))
    expect_error(ValueError, lambda: AccessPolicy({
        "bad": {"unknown": []}}))
    expect_error(ValueError, lambda: AccessPolicy({
        "bad": {"allow": ["no-colon"]}}))
    expect_error(ValueError, lambda: AccessPolicy({
        "bad": {"allow": ["docs/*:"]}}))
    expect_error(TypeError, lambda: AccessPolicy({
        "bad": {"allow": "docs/*:read"}}))
    expect_error(ValueError, lambda: AccessPolicy({
        "child": {"parents": ["missing"]}}))
    expect_error(ValueError, lambda: AccessPolicy({
        "a": {"parents": ["b"]}, "b": {"parents": ["a"]}}))
    expect_error(ValueError, lambda: AccessPolicy({
        "a": {"parents": ["a"]}}))
    expect_error(ValueError, lambda: AccessPolicy({
        "a": {"parents": ["b", "b"]}, "b": {}}))
    expect_error(ValueError, lambda: AccessPolicy({}, bindings=[
        {"subject": "s", "role": "ghost"}]))
    expect_error(ValueError, lambda: AccessPolicy({"viewer": {}}, bindings=[
        {"subject": "s", "role": "viewer", "extra": 1}]))
    expect_error(TypeError, lambda: AccessPolicy({"viewer": {}}, bindings="nope"))
    policy = make_policy()
    expect_error(TypeError, lambda: authorize_action(policy, None, "read", "docs/x"))
    expect_error(ValueError, lambda: policy.authorize_action("alice", "", "docs/x"))
    expect_error(ValueError, lambda: policy.authorize_action("alice", "bad\x00", "docs/x"))
    expect_error(ValueError, lambda: policy.authorize_action("alice", "read", ""))
    expect_error(TypeError, lambda: bind_role({}, "s", "viewer"))
    expect_error(TypeError, lambda: effective_permissions("policy", "s"))
    expect_error(TypeError, lambda: access_report(None))
    expect_error(ValueError, lambda: policy.effective_permissions("alice", ""))


TESTS = [
    test_role_hierarchy_grants_inherited_permissions_and_default_denies,
    test_deny_overrides_allow_even_with_wildcard_grant,
    test_scoped_bindings_restrict_roles_to_matching_resources,
    test_wildcard_question_mark_and_pattern_anchoring,
    test_bind_role_is_idempotent_and_validates_assignments,
    test_effective_permissions_all_scopes_and_filtered_resource,
    test_access_report_global_and_subject_views_are_immutable,
    test_invalid_definitions_cycles_and_bad_requests_raise_before_changes,
]


def _run_tests():
    for test in TESTS:
        test()
        print(f"PASS {test.__name__}")
    print(f"PASS {len(TESTS)} access policy tests")


_run_tests()
```

## Examples

```python
roles = {
    "viewer": {"allow": ["docs/*:read"]},
    "editor": {
        "parents": ["viewer"],
        "allow": ["docs/*:write", "docs/*:create"],
    },
    "admin": {
        "parents": ["editor"],
        "allow": ["*:*"],
        "deny": ["billing/*:*"],
    },
}
policy = AccessPolicy(
    roles,
    bindings=[
        {"subject": "alice", "role": "admin", "scope": "*"},
        {"subject": "bob", "role": "editor", "scope": "docs/*"},
    ],
)

for subject, action, resource in [
    ("alice", "read", "docs/guide"),
    ("alice", "delete", "billing/invoice-7"),
    ("bob", "write", "docs/roadmap"),
    ("bob", "write", "billing/invoice-7"),
    ("nobody", "read", "docs/guide"),
]:
    verdict = authorize_action(policy, subject, action, resource)
    print(f"{subject:>6} {action:>6} {resource:>18} -> "
          f"{verdict['decision']:>5} via {verdict['matched_rule']} "
          f"roles={verdict['roles']}")

bound = bind_role(policy, "carol", "viewer", "reports/*")
print("bound:", bound["bound"], "added:", bound["added"],
      "roles:", bound["effective_roles"])

bob_permissions = effective_permissions(policy, "bob", "docs/guide")
print("bob allow rules:", [item["permission"] for item in bob_permissions["allow_rules"]])
summary = access_report(policy)
print("policy:", summary["role_count"], "roles,",
      summary["subject_count"], "subjects,",
      summary["binding_count"], "bindings")
bob_report = policy.access_report("bob", "docs/guide")
print("bob roles:", bob_report["roles"],
      "allow:", bob_report["allow_rule_count"])
```

## Conformance

| Requirement | Status | Evidence |
|-------------|--------|----------|
| Frontmatter identity and capabilities | Conformant | `example-access-policy`, `Role Based Access Policy`, four capabilities |
| Role hierarchy | Conformant | Transitive parent expansion with cycle and unknown-parent validation |
| Scoped bindings | Conformant | Binding scopes matched with wildcard matcher against resource |
| Wildcard matching | Conformant | Anchored `*` and `?` patterns on resource, action, and scope |
| Deny overrides allow | Conformant | Deny matches take precedence across all effective roles |
| Default deny | Conformant | Unmatched requests return `default-deny` |
| Effective permissions | Conformant | Effective roles, bindings, and sorted allow/deny rules |
| Explainable access report | Conformant | Global and subject reports with counts, rules, bindings, reasons |
| Idempotent bindings | Conformant | Duplicate bind returns `added=false` without mutation |
| Offline stdlib-only implementation | Conformant | No network, filesystem writes, environment reads, or global state |

## Failure Modes

| Condition | Behavior | Recovery |
|-----------|----------|----------|
| Role definition is not a mapping | Raises `TypeError` | Supply a role mapping |
| Unknown role definition key | Raises `ValueError` with sorted keys | Use only `parents`, `allow`, `deny`, `description` |
| Malformed permission or missing colon | Raises `ValueError` | Use `resource_pattern:action_pattern` or mapping form |
| Unknown parent role | Raises `ValueError` before bindings | Define the parent role |
| Role hierarchy cycle | Raises `ValueError` naming the cycle | Remove the cyclic parent link |
| Binding references undefined role | Raises `ValueError` | Define the role first |
| Duplicate binding call | Returns `bound=true`, `added=false`, `duplicate_binding` | Treat as idempotent success |
| Request has no applicable binding | Returns `default-deny` with no-binding reason | Add a binding whose scope matches the resource |
| Allow rule matches but deny rule also matches | Returns deny with both `allowed_by` and `denied_by` | Remove or narrow the deny rule if intended |
| Subject has multiple roles with different scopes | Roles combine for matching scopes; deny still wins | Inspect `bindings` and `roles` in the verdict |
| Binding registry reaches 10,000 entries | Raises `ValueError` | Remove unused roles or split policies |
| Empty or non-string identifier | Raises `TypeError` or `ValueError` before evaluation | Supply valid non-empty strings |

## Quick Reference

| API | Signature | Returns |
|-----|-----------|---------|
| `AccessPolicy` | `AccessPolicy(roles, bindings=None)` | Validated policy with hierarchy |
| `bind_role` | `bind_role(policy, subject, role, scope="*")` or method | Binding result, count, effective roles, diagnostics |
| `authorize_action` | `authorize_action(policy, subject, action, resource)` or method | Allow/deny verdict, matched rule, reasons, matches |
| `effective_permissions` | `effective_permissions(policy, subject, resource=None)` or method | Roles, bindings, allow and deny rule lists |
| `access_report` | `access_report(policy, subject=None, resource=None)` or method | Global or subject audit report |
| Wildcard syntax | `*` any sequence, `?` one character | Anchored, case-sensitive matching |
| Decision order | Deny match, then allow match, then default deny | Explainable precedence |

## Related Modules

- [Data Access Policy](./policy.mam) - role clearance and classification checks
- [Data Retention Policy](./retention-policy.mam) - retention deadlines and disposal verdicts
- [Rate and Quota Policy](./rate-policy.mam) - deterministic quota verdicts
- [Content Safety Policy](./content-policy.mam) - text risk scanning and sanitization
- [Policy System](../system.mam) - composition root for this example folder
- [Policy Template](../../../templates/policy/policy.mam) - canonical policy pattern

## References

- [MAM Specification](../../../../plan-doc/full-mam.md)
- [Policy templates](../../../templates/policy/)
- [Data Access Policy](./policy.mam)
