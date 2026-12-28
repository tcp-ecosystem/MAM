---
# MAM Metadata
id: runtime-plugin
name: Runtime Plugin
version: 2.0.0
type: plugin

author: MAM Examples

description: >
  Registers Deno, Bun, and WebAssembly runtime contexts with capability
  reports, host compatibility ranges, permission-aware execution request
  validation, and deterministic execution planning without spawning processes.

license: MIT

runtime:
  language: typescript
  version: ">=5.0"

tags:
  - plugin
  - runtime
  - deno
  - bun
  - wasm
  - example

dependencies: []

capabilities:
  - execute-code
  - report-capabilities

permissions:
  filesystem:
    - read
  exec:
    - allowed
---

# Runtime Plugin

## Purpose

MAM modules can carry executable code blocks in several languages. This plugin
registers runtime contexts that describe which languages, file extensions,
features, sandbox permissions, and resource limits each runtime supports. It
reports those capabilities to the host and validates execution requests into
deterministic plans.

The plugin never spawns a process, loads a binary, or invokes a shell. The
`execute-code` capability produces a deterministic execution plan envelope with
status `planned` and `spawned: false`, suitable for a host adapter or sandbox
supervisor to inspect, authorize, and run elsewhere. Planning validates the
request shape, selects a compatible runtime, enforces code size and timeout and
memory limits, checks requested sandbox permissions, scans for credential
patterns, and computes stable digests for the source, standard input, and full
plan.

Built-in contexts model Deno, Bun, and WebAssembly with distinct features and
allowed sandbox permissions. Custom runtimes may be registered through the same
registry validation rules. Host compatibility is evaluated with comparator
ranges over `MAJOR.MINOR.PATCH` versions. All behavior uses only the Python 3.12
standard library and has no external side effects.

## Inputs

| Name | Type | Required | Default | Description |
|------|------|----------|---------|-------------|
| request | object | Yes | - | Execution request with `language`, `code`, optional `runtime` and options |
| language | string | Yes | - | Code language token such as `typescript`, `javascript`, `wasm`, or `wat` |
| runtime | string | No | selected | Explicit registered runtime name |
| code | string | Yes | - | Source text within the runtime's `max_code_bytes` |
| timeout_ms | int | No | runtime default | Execution timeout in milliseconds |
| memory_limit_mb | int | No | runtime default | Sandbox memory limit in megabytes |
| permissions | list | No | `[]` | Requested sandbox permissions supported by the runtime |
| args | list | No | `[]` | Up to 16 string arguments, each at most 200 characters |
| stdin | string | No | empty | Standard input text up to 4,096 characters |
| metadata | object | No | `{}` | Up to 16 string key/value labels |
| grants | list or string | No | `[]` | Host permission tokens held by the caller |
| name | string | Yes | - | Runtime name for registration |
| languages | list | Yes | - | Supported lowercase language tokens |
| extensions | object | Yes | - | Mapping of language token to file extension |
| features | list | No | `[]` | Feature tokens reported by the runtime |
| allowed_permissions | list | No | `[]` | Sandbox permission tokens the runtime may request |
| max_code_bytes | int | No | `65536` | Maximum UTF-8 source size for a custom runtime |
| default_timeout_ms | int | No | `5000` | Default timeout for a custom runtime |
| max_timeout_ms | int | No | `30000` | Maximum timeout for a custom runtime |
| default_memory_mb | int | No | `128` | Default memory limit for a custom runtime |
| max_memory_mb | int | No | `1024` | Maximum memory limit for a custom runtime |
| host_api_range | string | No | `>=1.0.0 <2.0.0` | Comparator range for host compatibility |
| host_api_version | string | No | `1.4.0` | Host API version used for compatibility checks |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| status | string | `planned` for execution plans or `registered` for runtime receipts |
| runtime | string | Selected runtime context name |
| extension | string | Deterministic entrypoint extension for the language |
| timeout_ms | int | Effective timeout carried in the plan |
| memory_limit_mb | int | Effective memory limit carried in the plan |
| permissions | list | Sorted unique sandbox permissions accepted for the request |
| code_digest | string | `sha256:` digest of UTF-8 source bytes |
| stdin_digest | string or null | `sha256:` digest of stdin, or null when stdin is empty |
| plan_digest | string | `sha256:` digest of the canonical plan body |
| spawned | boolean | Always `false`; planning never starts a process |
| authorized | boolean | `true` only when returned by `execute_code` after grant checks |
| steps | list | Deterministic human-readable planning steps |
| capabilities | object | `runtimes`, `runtime_count`, `languages`, host compatibility summary |

## Capabilities

### execute-code

Check the `exec.allowed` host grant, validate an execution request against the
selected runtime context, and return a deterministic execution plan. Requests
with unknown fields, unsupported languages, runtime mismatches, oversized code,
invalid limits, unsupported sandbox permissions, malformed arguments, or
credential patterns raise `RuntimePluginError` with a stable code and field.
The returned plan records `spawned: false` and `authorized: true`.

### report-capabilities

Check the `filesystem.read` host grant and return a deterministic capability
report listing every registered runtime descriptor, supported languages, file
extensions, features, allowed sandbox permissions, limits, host ranges, and
compatibility flags for the supplied host API version. Optionally filter by a
single language.

## Runtime Context Registry

The registry starts with three built-in runtimes:

| Runtime | Languages | Extensions | Features | Sandbox permissions | Bounds |
|---------|-----------|------------|----------|---------------------|--------|
| `deno` | javascript, jsx, tsx, typescript | `.js`, `.jsx`, `.tsx`, `.ts` | esm, top-level-await, wasm, web-apis | fs.read, wasm | 1 MiB code, 10s default, 120s max, 256/2048 MiB |
| `bun` | javascript, jsx, tsx, typescript | `.js`, `.jsx`, `.tsx`, `.ts` | commonjs, esm, jsx, node-compat, wasm | fs.read, node-compat, wasm | 1 MiB code, 8s default, 60s max, 256/2048 MiB |
| `wasm` | wasm, wat | `.wasm`, `.wat` | deterministic, linear-memory, no-network, sandboxed | memory, wasm | 512 KiB code, 5s default, 30s max, 64/1024 MiB |

Runtime selection prefers `deno`, then `bun`, then `wasm`, then custom
runtimes ordered by name. Supplying `runtime` requires the named context to
exist and support the requested language. Custom runtimes are validated for
unique names matching `^[a-z][a-z0-9-]*$`, non-empty language lists, extension
maps covering exactly those languages, unique feature and permission tokens,
ordered positive limits, printable descriptions, and syntactically valid host
ranges.

## Request Validation and Planning

A request object allows only the keys `runtime`, `language`, `code`,
`timeout_ms`, `memory_limit_mb`, `permissions`, `args`, `stdin`, and
`metadata`; unknown keys raise `invalid_request`. Language is trimmed and
lowercased before selection. Code must be a non-empty string without control
characters other than newline, carriage return, and tab, and its UTF-8 byte
length must not exceed `max_code_bytes`.

Timeouts must be integers, never booleans, between 1 and the runtime's
`max_timeout_ms`. Memory limits must be integers, never booleans, between 16
and the runtime's `max_memory_mb`. Arguments must be a list or tuple of at most
16 printable strings of at most 200 characters each. Stdin is a printable string
of at most 4,096 characters. Metadata is a mapping of at most 16 non-empty keys
of up to 40 characters to printable string values of up to 200 characters.
Sandbox permissions must be a list or tuple of unique tokens matching
`^[a-z][a-z0-9_.-]*$` and must be a subset of the runtime's
`allowed_permissions`; duplicates are deduplicated and results are sorted.

Credential patterns in code, stdin, or metadata values raise `secret_detected`
with the field name and line number only; matched values are never echoed in
messages or details. The plan contains runtime name, language, extension, code
and stdin digests and byte counts, effective timeout and memory limits, accepted
permissions, arguments, metadata, runtime limit summary, deterministic planning
steps, `spawned: false`, `authorized: false` for `plan_execution` and `true` for
`execute_code`, and a `plan_digest` computed over the canonical JSON of the plan
body without the digest or authorization flag.

## Permissions and Sandbox Model

Host permissions are distinct from runtime sandbox permissions. Callers hold
host grant tokens: `execute-code` requires `exec.allowed`, and
`report-capabilities` and `register_runtime` require `filesystem.read`.
Grants accept a token string, a collection, or a mapping with a `grants` key.
Wildcards `exec.*`, `filesystem.*`, and `*` satisfy matching requirements;
missing grants raise `permission_denied` before any request validation.

Sandbox permissions live inside requests and describe what the planned program
declares it needs from its runtime. They never grant host access here; an
unsupported token raises `permission_not_supported`. Network access is not an
allowed permission in any built-in runtime, so requests asking for it are
rejected deterministically.

## Host Compatibility

Host and runtime ranges use comparators `>=`, `>`, `<=`, `<`, and `=` over
three-part semantic versions. Registration validates range syntax. Capability
reports expose `host_compatible` and `available` booleans for each runtime.
Planning rejects a runtime whose range does not include the supplied host API
version with `host_incompatible`. The default host API version is `1.4.0` and
the default custom range is `>=1.0.0 <2.0.0`.

## Rules

- Declare exactly `execute-code` and `report-capabilities`; preserve plugin
  identity, TypeScript `>=5.0` runtime metadata, tags, and permissions.
- `execute-code` requires `exec.allowed`; `report-capabilities` and
  `register_runtime` require `filesystem.read`.
- `plan_execution` performs the same validation without host grant checks and
  always returns `authorized: false` and `spawned: false`.
- `execute_code` returns a copy of the plan with `authorized: true` and the same
  `plan_digest`; it never spawns, evaluates, or imports the supplied code.
- Language selection is deterministic: explicit runtime, otherwise priority
  order `deno`, `bun`, `wasm`, then custom runtime names sorted ascending.
- Request validation is atomic and ordered: shape, language and runtime,
  host compatibility, source, limits, permissions, arguments, stdin, metadata,
  credential scan.
- Limits are validated against the selected runtime, not global defaults;
  custom runtimes must satisfy `default_timeout_ms <= max_timeout_ms` and
  `default_memory_mb <= max_memory_mb`.
- Empty source is rejected with `invalid_request`; oversized source raises
  `code_too_large`; booleans are never accepted as integers.
- Permission tokens requested by sandboxed code must be explicitly allowed by
  the runtime context; ordering and duplicate removal are canonical.
- Capability reports and plans are pure functions of registry state, request,
  and injected host API version; identical inputs produce identical digests.
- No capability touches the network, filesystem, environment, process table,
  real clock, or random sources.

## Workflow

```mermaid
flowchart TD
    A[execute_code request] --> B{exec.allowed granted}
    B -->|no| X[raise permission_denied]
    B -->|yes| C[plan_execution]
    C --> D{request shape and language valid}
    D -->|no| Y[raise invalid_request or unsupported_language]
    D -->|yes| E[select runtime context]
    E --> F{host API within runtime range}
    F -->|no| Z[raise host_incompatible]
    F -->|yes| G{code size and limits valid}
    G -->|no| W[raise code_too_large or invalid_limit]
    G -->|yes| H{sandbox permissions allowed}
    H -->|no| V[raise permission_not_supported]
    H -->|yes| I[validate args stdin metadata and scan secrets]
    I --> J{credential pattern found}
    J -->|yes| U[raise secret_detected without echoing value]
    J -->|no| K[compute code stdin and plan digests]
    K --> L[return deterministic plan with spawned false]
    L --> M[execute_code sets authorized true]
    N[report_capabilities] --> O{filesystem.read granted}
    O -->|no| X
    O -->|yes| P[wrap runtime descriptors with host compatibility]
```

## Python

```python
from __future__ import annotations

import hashlib
import json
import re
from dataclasses import dataclass
from typing import Any, Callable, Dict, Iterable, List, Mapping, Optional, Sequence, Tuple

PLUGIN_ID = "runtime-plugin"
PLUGIN_CAPABILITIES = ("execute-code", "report-capabilities")
HOST_API_VERSION = "1.4.0"
DEFAULT_HOST_API_RANGE = ">=1.0.0 <2.0.0"
EXEC_PERMISSION = "exec.allowed"
CONFIG_PERMISSION = "filesystem.read"
MAX_ARGS = 16
MAX_ARG_CHARS = 200
MAX_STDIN_CHARS = 4096
MAX_METADATA_ENTRIES = 16
MAX_METADATA_KEY_CHARS = 40
MAX_METADATA_VALUE_CHARS = 200

RUNTIME_NAME_RE = re.compile(r"^[a-z][a-z0-9-]*$")
LANGUAGE_RE = re.compile(r"^[a-z][a-z0-9+#._-]*$")
TOKEN_RE = re.compile(r"^[a-z][a-z0-9_.-]*$")
EXTENSION_RE = re.compile(r"^\.[a-z0-9]+$")
VERSION_RE = re.compile(r"^(\d+)\.(\d+)\.(\d+)$")
CONSTRAINT_RE = re.compile(r"(>=|<=|>|<|=)\s*(\d+\.\d+\.\d+)")
REQUEST_KEYS = frozenset({"runtime", "language", "code", "timeout_ms", "memory_limit_mb",
                          "permissions", "args", "stdin", "metadata"})
PRIORITY = {"deno": 0, "bun": 1, "wasm": 2}
SECRET_PATTERNS = (
    re.compile(r"(?i)\b(?:password|passwd|pwd|api[_-]?key|secret|token|auth)\b\s*[:=]\s*['\"]?[A-Za-z0-9_\-./+]{8,}['\"]?"),
    re.compile(r"(?i)\bbearer\s+[A-Za-z0-9._\-]{16,}"),
    re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----"),
    re.compile(r"\bAKIA[0-9A-Z]{16}\b"),
    re.compile(r"\bsk-[A-Za-z0-9]{20,}\b"),
)


class RuntimePluginError(ValueError):
    """Structured runtime plugin error with stable code and details."""

    def __init__(self, code: str, message: str, *, field: Optional[str] = None,
                 details: Optional[Dict[str, Any]] = None) -> None:
        self.code, self.message, self.field = code, message, field
        self.details = dict(details or {})
        super().__init__(f"{code}: {message}")

    def to_dict(self) -> Dict[str, Any]:
        return {"code": self.code, "message": self.message, "field": self.field,
                "details": dict(self.details)}


def parse_version(version: str) -> Tuple[int, int, int]:
    if not isinstance(version, str):
        raise RuntimePluginError("invalid_version", "version must be a string", field="version")
    match = VERSION_RE.fullmatch(version.strip())
    if not match:
        raise RuntimePluginError("invalid_version", f"invalid semantic version: {version!r}", field="version")
    return tuple(int(part) for part in match.groups())  # type: ignore[return-value]


def parse_host_range(expression: str) -> Tuple[Tuple[str, Tuple[int, int, int]], ...]:
    if not isinstance(expression, str) or not expression.strip():
        raise RuntimePluginError("invalid_host_api_range", "host API range must be non-empty", field="host_api_range")
    text, position, constraints = expression.strip(), 0, []
    for match in CONSTRAINT_RE.finditer(text):
        gap = text[position:match.start()].strip(" ,")
        if gap:
            raise RuntimePluginError("invalid_host_api_range", f"unexpected token: {gap!r}", field="host_api_range")
        constraints.append((match.group(1), parse_version(match.group(2))))
        position = match.end()
    if not constraints or text[position:].strip(" ,"):
        raise RuntimePluginError("invalid_host_api_range", f"malformed host API range: {expression!r}", field="host_api_range")
    return tuple(constraints)


def host_range_allows(expression: str, version: str) -> bool:
    current = parse_version(version)
    for operator, target in parse_host_range(expression):
        allowed = {">=": current >= target, ">": current > target, "<=": current <= target,
                   "<": current < target, "=": current == target}[operator]
        if not allowed:
            return False
    return True


def sha256_text(text: str) -> str:
    return "sha256:" + hashlib.sha256(text.encode("utf-8")).hexdigest()


def canonical_json(value: Any) -> str:
    return json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=False)


def _has_forbidden_control(text: str) -> bool:
    return any(ord(char) < 32 and char not in "\n\r\t" for char in text)


def _secret_lines(text: str) -> List[int]:
    return [number for number, line in enumerate(text.splitlines() or [""], start=1)
            if any(pattern.search(line) for pattern in SECRET_PATTERNS)]


def normalize_grants(grants: Any) -> Tuple[str, ...]:
    if grants is None:
        return ()
    if isinstance(grants, Mapping):
        grants = grants.get("grants", ())
    if isinstance(grants, str):
        grants = [grants]
    if isinstance(grants, (bytes, bytearray)) or not isinstance(grants, (list, tuple, set, frozenset)):
        raise RuntimePluginError("invalid_grants", "grants must be a token or collection of tokens", field="grants")
    tokens: List[str] = []
    for token in grants:
        if not isinstance(token, str) or not token.strip():
            raise RuntimePluginError("invalid_grants", "each grant must be a non-empty string", field="grants")
        tokens.append(token.strip())
    return tuple(sorted(set(tokens)))


def has_permission(grants: Any, permission: str) -> bool:
    tokens = normalize_grants(grants)
    if permission in tokens or "*" in tokens:
        return True
    namespace = permission.split(".", 1)[0]
    return namespace + ".*" in tokens


def require_permissions(grants: Any, permissions: Sequence[str]) -> List[str]:
    tokens = list(normalize_grants(grants))
    missing = [permission for permission in permissions if not has_permission(tokens, permission)]
    if missing:
        raise RuntimePluginError("permission_denied",
                                 f"missing required permission(s): {', '.join(missing)}", field="grants",
                                 details={"required": list(permissions), "missing": missing, "granted": tokens})
    return tokens


@dataclass(frozen=True)
class RuntimeSpec:
    """Immutable runtime context descriptor."""

    name: str
    languages: Tuple[str, ...]
    extensions: Tuple[Tuple[str, str], ...]
    features: Tuple[str, ...]
    allowed_permissions: Tuple[str, ...]
    max_code_bytes: int
    default_timeout_ms: int
    max_timeout_ms: int
    default_memory_mb: int
    max_memory_mb: int
    host_api_range: str
    description: str

    def extension_for(self, language: str) -> str:
        return dict(self.extensions)[language]

    def to_dict(self, host_api_version: str = HOST_API_VERSION) -> Dict[str, Any]:
        compatible = host_range_allows(self.host_api_range, host_api_version)
        return {"name": self.name, "languages": list(self.languages),
                "extensions": dict(self.extensions), "features": list(self.features),
                "allowed_permissions": list(self.allowed_permissions),
                "max_code_bytes": self.max_code_bytes,
                "default_timeout_ms": self.default_timeout_ms, "max_timeout_ms": self.max_timeout_ms,
                "default_memory_mb": self.default_memory_mb, "max_memory_mb": self.max_memory_mb,
                "host_api_range": self.host_api_range, "host_compatible": compatible,
                "available": compatible, "description": self.description}


def _string_list(value: Any, field: str, code: str, *, allow_none: bool = False) -> List[str]:
    if value is None and allow_none:
        return []
    if isinstance(value, (str, bytes)) or not isinstance(value, (list, tuple)):
        raise RuntimePluginError(code, f"{field} must be a list of strings", field=field)
    for item in value:
        if not isinstance(item, str):
            raise RuntimePluginError(code, f"{field} entries must be strings", field=field)
    return list(value)


def _validate_runtime_spec(name: str, languages: Sequence[str], extensions: Mapping[str, str],
                           features: Sequence[str], allowed_permissions: Sequence[str],
                           max_code_bytes: int, default_timeout_ms: int, max_timeout_ms: int,
                           default_memory_mb: int, max_memory_mb: int,
                           host_api_range: str, description: str) -> RuntimeSpec:
    if not isinstance(name, str) or not RUNTIME_NAME_RE.fullmatch(name):
        raise RuntimePluginError("invalid_runtime", "name must match [a-z][a-z0-9-]*", field="name")
    clean_languages = _string_list(languages, "languages", "invalid_runtime")
    if not clean_languages:
        raise RuntimePluginError("invalid_runtime", "languages must not be empty", field="languages")
    for language in clean_languages:
        if not LANGUAGE_RE.fullmatch(language):
            raise RuntimePluginError("invalid_runtime", f"invalid language token: {language!r}", field="languages")
    if len(set(clean_languages)) != len(clean_languages):
        raise RuntimePluginError("invalid_runtime", "languages must be unique", field="languages")
    if not isinstance(extensions, Mapping) or set(extensions) != set(clean_languages):
        raise RuntimePluginError("invalid_runtime", "extensions must map exactly the declared languages", field="extensions")
    clean_extensions: List[Tuple[str, str]] = []
    for language in sorted(clean_languages):
        extension = extensions[language]
        if not isinstance(extension, str) or not EXTENSION_RE.fullmatch(extension):
            raise RuntimePluginError("invalid_runtime", f"invalid extension for {language!r}", field="extensions")
        clean_extensions.append((language, extension))
    clean_features = _string_list(features, "features", "invalid_runtime", allow_none=True)
    for feature in clean_features:
        if not TOKEN_RE.fullmatch(feature):
            raise RuntimePluginError("invalid_runtime", f"invalid feature token: {feature!r}", field="features")
    if len(set(clean_features)) != len(clean_features):
        raise RuntimePluginError("invalid_runtime", "features must be unique", field="features")
    clean_permissions = _string_list(allowed_permissions, "allowed_permissions", "invalid_runtime", allow_none=True)
    for permission in clean_permissions:
        if not TOKEN_RE.fullmatch(permission):
            raise RuntimePluginError("invalid_runtime", f"invalid permission token: {permission!r}", field="allowed_permissions")
    if len(set(clean_permissions)) != len(clean_permissions):
        raise RuntimePluginError("invalid_runtime", "allowed_permissions must be unique", field="allowed_permissions")
    for field, value, low, high in (("max_code_bytes", max_code_bytes, 1, 10_000_000),
                                    ("max_timeout_ms", max_timeout_ms, 1, 600_000),
                                    ("max_memory_mb", max_memory_mb, 16, 65_536)):
        if isinstance(value, bool) or not isinstance(value, int) or not low <= value <= high:
            raise RuntimePluginError("invalid_runtime", f"{field} must be an integer in [{low}, {high}]", field=field)
    if isinstance(default_timeout_ms, bool) or not isinstance(default_timeout_ms, int) or not 1 <= default_timeout_ms <= max_timeout_ms:
        raise RuntimePluginError("invalid_runtime", "default_timeout_ms must be an integer within max_timeout_ms", field="default_timeout_ms")
    if isinstance(default_memory_mb, bool) or not isinstance(default_memory_mb, int) or not 16 <= default_memory_mb <= max_memory_mb:
        raise RuntimePluginError("invalid_runtime", "default_memory_mb must be an integer within max_memory_mb", field="default_memory_mb")
    parse_host_range(host_api_range)
    if not isinstance(description, str) or len(description) > 200 or any(ord(ch) < 32 for ch in description):
        raise RuntimePluginError("invalid_runtime", "description must be one printable line up to 200 characters", field="description")
    return RuntimeSpec(name, tuple(sorted(clean_languages)), tuple(clean_extensions),
                       tuple(sorted(clean_features)), tuple(sorted(clean_permissions)),
                       max_code_bytes, default_timeout_ms, max_timeout_ms, default_memory_mb,
                       max_memory_mb, host_api_range, description.strip())


class RuntimeRegistry:
    """Registry of runtime contexts with capability reporting and planning."""

    def __init__(self) -> None:
        self._runtimes: Dict[str, RuntimeSpec] = {}
        shared_languages = ["javascript", "jsx", "tsx", "typescript"]
        shared_extensions = {"javascript": ".js", "jsx": ".jsx", "tsx": ".tsx", "typescript": ".ts"}
        self._add(RuntimeSpec("deno", tuple(shared_languages),
                              tuple((lang, shared_extensions[lang]) for lang in shared_languages),
                              ("esm", "top-level-await", "wasm", "web-apis"), ("fs.read", "wasm"),
                              1_048_576, 10_000, 120_000, 256, 2048, ">=1.0.0 <2.0.0",
                              "Deno-style sandboxed TypeScript and JavaScript runtime context"))
        self._add(RuntimeSpec("bun", tuple(shared_languages),
                              tuple((lang, shared_extensions[lang]) for lang in shared_languages),
                              ("commonjs", "esm", "jsx", "node-compat", "wasm"),
                              ("fs.read", "node-compat", "wasm"), 1_048_576, 8_000, 60_000, 256, 2048,
                              ">=1.0.0 <2.0.0", "Bun-style fast JavaScript and TypeScript runtime context"))
        self._add(RuntimeSpec("wasm", ("wasm", "wat"), (("wasm", ".wasm"), ("wat", ".wat")),
                              ("deterministic", "linear-memory", "no-network", "sandboxed"),
                              ("memory", "wasm"), 524_288, 5_000, 30_000, 64, 1024, ">=1.0.0 <2.0.0",
                              "WebAssembly and WebAssembly text sandbox context"))

    def _add(self, spec: RuntimeSpec) -> None:
        self._runtimes[spec.name] = spec

    def size(self) -> int:
        return len(self._runtimes)

    def get(self, name: str) -> RuntimeSpec:
        spec = self._runtimes.get(name) if isinstance(name, str) else None
        if spec is None:
            raise RuntimePluginError("unknown_runtime", f"runtime is not registered: {name!r}", field="runtime")
        return spec

    def list_runtimes(self, host_api_version: str = HOST_API_VERSION) -> List[Dict[str, Any]]:
        parse_version(host_api_version)
        return [self._runtimes[name].to_dict(host_api_version) for name in sorted(self._runtimes)]

    def register_runtime(self, name: str, languages: Sequence[str], extensions: Mapping[str, str], *,
                         features: Sequence[str] = (), allowed_permissions: Sequence[str] = (),
                         max_code_bytes: int = 65536, default_timeout_ms: int = 5000,
                         max_timeout_ms: int = 30000, default_memory_mb: int = 128,
                         max_memory_mb: int = 1024, host_api_range: str = DEFAULT_HOST_API_RANGE,
                         description: str = "", grants: Any = (),
                         host_api_version: str = HOST_API_VERSION) -> Dict[str, Any]:
        require_permissions(grants, (CONFIG_PERMISSION,))
        if isinstance(name, str) and name in self._runtimes:
            raise RuntimePluginError("duplicate_runtime", f"runtime already registered: {name!r}", field="name")
        spec = _validate_runtime_spec(name, languages, extensions, features, allowed_permissions,
                                      max_code_bytes, default_timeout_ms, max_timeout_ms,
                                      default_memory_mb, max_memory_mb, host_api_range, description)
        self._add(spec)
        return {"status": "registered", "runtime": spec.to_dict(host_api_version), "runtime_count": len(self._runtimes)}

    def _select(self, language: Any, runtime: Any = None) -> RuntimeSpec:
        if not isinstance(language, str) or not language.strip():
            raise RuntimePluginError("invalid_request", "language must be a non-empty string", field="language")
        clean_language = language.strip().lower()
        if runtime is not None:
            spec = self.get(runtime)
            if clean_language not in spec.languages:
                raise RuntimePluginError("runtime_language_mismatch",
                                         f"runtime {spec.name!r} does not support language {clean_language!r}",
                                         field="language")
            return spec
        candidates = [spec for spec in self._runtimes.values() if clean_language in spec.languages]
        if not candidates:
            raise RuntimePluginError("unsupported_language", f"no runtime supports language {clean_language!r}", field="language")
        candidates.sort(key=lambda item: (PRIORITY.get(item.name, 50), item.name))
        return candidates[0]

    def select_runtime(self, language: str, runtime: Optional[str] = None,
                       host_api_version: str = HOST_API_VERSION) -> Dict[str, Any]:
        parse_version(host_api_version)
        spec = self._select(language, runtime)
        return {"runtime": spec.name, "language": language.strip().lower(),
                "extension": spec.extension_for(language.strip().lower()),
                "languages": list(spec.languages),
                "host_compatible": host_range_allows(spec.host_api_range, host_api_version)}

    def report_capabilities(self, *, language: Optional[str] = None, grants: Any = (),
                            host_api_version: str = HOST_API_VERSION) -> Dict[str, Any]:
        require_permissions(grants, (CONFIG_PERMISSION,))
        parse_version(host_api_version)
        filter_language: Optional[str] = None
        if language is not None:
            if not isinstance(language, str) or not language.strip():
                raise RuntimePluginError("invalid_request", "language filter must be a non-empty string", field="language")
            filter_language = language.strip().lower()
        runtimes = [spec.to_dict(host_api_version) for name, spec in sorted(self._runtimes.items())
                    if filter_language is None or filter_language in spec.languages]
        if filter_language is not None and not runtimes:
            raise RuntimePluginError("unsupported_language", f"no runtime supports language {filter_language!r}", field="language")
        languages = sorted({lang for item in runtimes for lang in item["languages"]})
        compatible = [item["name"] for item in runtimes if item["host_compatible"]]
        return {"plugin": PLUGIN_ID, "host_api_version": host_api_version,
                "host_compatible": bool(runtimes) and len(compatible) == len(runtimes),
                "runtime_count": len(runtimes), "languages": languages,
                "compatible_runtimes": compatible, "runtimes": runtimes}

    def _build_plan(self, request: Any, host_api_version: str) -> Dict[str, Any]:
        parse_version(host_api_version)
        if not isinstance(request, Mapping):
            raise RuntimePluginError("invalid_request", "request must be an object", field="request")
        unknown = sorted(set(request) - REQUEST_KEYS)
        if unknown:
            raise RuntimePluginError("invalid_request", f"unknown request field(s): {', '.join(unknown)}",
                                     field="request", details={"unknown": unknown})
        spec = self._select(request.get("language"), request.get("runtime"))
        language = request["language"].strip().lower()
        if not host_range_allows(spec.host_api_range, host_api_version):
            raise RuntimePluginError("host_incompatible",
                                     f"host API {host_api_version} is outside runtime range {spec.host_api_range}",
                                     field="host_api_version")
        code = request.get("code")
        if not isinstance(code, str) or not code:
            raise RuntimePluginError("invalid_request", "code must be a non-empty string", field="code")
        if _has_forbidden_control(code):
            raise RuntimePluginError("invalid_request", "code contains forbidden control characters", field="code")
        code_bytes = len(code.encode("utf-8"))
        if code_bytes > spec.max_code_bytes:
            raise RuntimePluginError("code_too_large",
                                     f"code exceeds runtime limit of {spec.max_code_bytes} bytes", field="code",
                                     details={"max_code_bytes": spec.max_code_bytes, "code_bytes": code_bytes})

        timeout = request.get("timeout_ms", spec.default_timeout_ms)
        if isinstance(timeout, bool) or not isinstance(timeout, int) or not 1 <= timeout <= spec.max_timeout_ms:
            raise RuntimePluginError("invalid_limit", f"timeout_ms must be an integer in [1, {spec.max_timeout_ms}]",
                                     field="timeout_ms", details={"max_timeout_ms": spec.max_timeout_ms})
        memory = request.get("memory_limit_mb", spec.default_memory_mb)
        if isinstance(memory, bool) or not isinstance(memory, int) or not 16 <= memory <= spec.max_memory_mb:
            raise RuntimePluginError("invalid_limit", f"memory_limit_mb must be an integer in [16, {spec.max_memory_mb}]",
                                     field="memory_limit_mb", details={"max_memory_mb": spec.max_memory_mb})

        raw_permissions = request.get("permissions", [])
        permissions = _string_list(raw_permissions, "permissions", "invalid_request")
        clean_permissions: List[str] = []
        for permission in permissions:
            if not TOKEN_RE.fullmatch(permission):
                raise RuntimePluginError("invalid_request", f"invalid sandbox permission token: {permission!r}",
                                         field="permissions")
            if permission not in spec.allowed_permissions:
                raise RuntimePluginError("permission_not_supported",
                                         f"runtime {spec.name!r} does not allow sandbox permission {permission!r}",
                                         field="permissions",
                                         details={"unsupported": [permission], "allowed": list(spec.allowed_permissions)})
            clean_permissions.append(permission)
        clean_permissions = sorted(set(clean_permissions))

        raw_args = request.get("args", [])
        args = _string_list(raw_args, "args", "invalid_request")
        if len(args) > MAX_ARGS:
            raise RuntimePluginError("invalid_request", f"args may contain at most {MAX_ARGS} entries", field="args")
        for argument in args:
            if len(argument) > MAX_ARG_CHARS or _has_forbidden_control(argument):
                raise RuntimePluginError("invalid_request",
                                         f"each arg must be at most {MAX_ARG_CHARS} printable characters", field="args")
        stdin = request.get("stdin", "")
        if not isinstance(stdin, str) or len(stdin) > MAX_STDIN_CHARS or _has_forbidden_control(stdin):
            raise RuntimePluginError("invalid_request",
                                     f"stdin must be a printable string of at most {MAX_STDIN_CHARS} characters", field="stdin")
        raw_metadata = request.get("metadata", {})
        if not isinstance(raw_metadata, Mapping) or len(raw_metadata) > MAX_METADATA_ENTRIES:
            raise RuntimePluginError("invalid_request",
                                     f"metadata must be an object with at most {MAX_METADATA_ENTRIES} entries", field="metadata")
        metadata: Dict[str, str] = {}
        for key, value in raw_metadata.items():
            if not isinstance(key, str) or not 1 <= len(key) <= MAX_METADATA_KEY_CHARS or _has_forbidden_control(key):
                raise RuntimePluginError("invalid_request", "metadata keys must be short printable strings", field="metadata")
            if not isinstance(value, str) or len(value) > MAX_METADATA_VALUE_CHARS or _has_forbidden_control(value):
                raise RuntimePluginError("invalid_request", "metadata values must be printable strings", field="metadata")
            metadata[key] = value

        for field, text in (("code", code), ("stdin", stdin),
                            *[(f"metadata.{key}", value) for key, value in sorted(metadata.items())]):
            hits = _secret_lines(text)
            if hits:
                raise RuntimePluginError("secret_detected",
                                         f"credential pattern detected in {field} at line {hits[0]}", field=field,
                                         details={"field": field, "line": hits[0]})

        code_digest = sha256_text(code)
        stdin_digest = sha256_text(stdin) if stdin else None
        extension = spec.extension_for(language)
        steps = [
            f"resolve runtime context {spec.name}",
            f"verify sandbox permissions {','.join(clean_permissions) if clean_permissions else 'none'}",
            f"stage source {language} bytes={code_bytes} digest={code_digest}",
            f"apply limits timeout_ms={timeout} memory_limit_mb={memory}",
            f"invoke runtime adapter for {extension} (planning only, no process spawned)",
        ]
        plan_body = {
            "status": "planned", "plugin": PLUGIN_ID, "runtime": spec.name, "language": language,
            "extension": extension, "code_digest": code_digest, "code_bytes": code_bytes,
            "stdin_digest": stdin_digest, "stdin_bytes": len(stdin.encode("utf-8")),
            "timeout_ms": timeout, "memory_limit_mb": memory, "permissions": clean_permissions,
            "args": list(args), "metadata": dict(sorted(metadata.items())),
            "limits": {"max_code_bytes": spec.max_code_bytes, "max_timeout_ms": spec.max_timeout_ms,
                       "max_memory_mb": spec.max_memory_mb, "max_args": MAX_ARGS,
                       "max_stdin_chars": MAX_STDIN_CHARS},
            "steps": steps, "spawned": False, "host_api_version": host_api_version,
        }
        plan = dict(plan_body)
        plan["plan_digest"] = sha256_text(canonical_json(plan_body))
        plan["authorized"] = False
        return plan

    def plan_execution(self, request: Any, *, host_api_version: str = HOST_API_VERSION) -> Dict[str, Any]:
        return self._build_plan(request, host_api_version)

    def execute_code(self, request: Any, *, grants: Any = (),
                     host_api_version: str = HOST_API_VERSION) -> Dict[str, Any]:
        require_permissions(grants, (EXEC_PERMISSION,))
        plan = self._build_plan(request, host_api_version)
        plan["authorized"] = True
        return plan


_DEFAULT_RUNTIME = RuntimeRegistry()


def default_registry() -> RuntimeRegistry:
    return _DEFAULT_RUNTIME


def reset_default_registry() -> RuntimeRegistry:
    global _DEFAULT_RUNTIME
    _DEFAULT_RUNTIME = RuntimeRegistry()
    return _DEFAULT_RUNTIME


def register_runtime(name: str, languages: Sequence[str], extensions: Mapping[str, str], *,
                     features: Sequence[str] = (), allowed_permissions: Sequence[str] = (),
                     max_code_bytes: int = 65536, default_timeout_ms: int = 5000,
                     max_timeout_ms: int = 30000, default_memory_mb: int = 128,
                     max_memory_mb: int = 1024, host_api_range: str = DEFAULT_HOST_API_RANGE,
                     description: str = "", grants: Any = (),
                     host_api_version: str = HOST_API_VERSION,
                     registry: Optional[RuntimeRegistry] = None) -> Dict[str, Any]:
    target = _DEFAULT_RUNTIME if registry is None else registry
    return target.register_runtime(name, languages, extensions, features=features,
                                   allowed_permissions=allowed_permissions, max_code_bytes=max_code_bytes,
                                   default_timeout_ms=default_timeout_ms, max_timeout_ms=max_timeout_ms,
                                   default_memory_mb=default_memory_mb, max_memory_mb=max_memory_mb,
                                   host_api_range=host_api_range, description=description,
                                   grants=grants, host_api_version=host_api_version)


def list_runtimes(host_api_version: str = HOST_API_VERSION,
                  registry: Optional[RuntimeRegistry] = None) -> List[Dict[str, Any]]:
    target = _DEFAULT_RUNTIME if registry is None else registry
    return target.list_runtimes(host_api_version)


def select_runtime(language: str = "typescript", runtime: Optional[str] = None, *,
                   host_api_version: str = HOST_API_VERSION,
                   registry: Optional[RuntimeRegistry] = None) -> Dict[str, Any]:
    target = _DEFAULT_RUNTIME if registry is None else registry
    return target.select_runtime(language, runtime, host_api_version=host_api_version)


def plan_execution(request: Mapping[str, Any], *, host_api_version: str = HOST_API_VERSION,
                   registry: Optional[RuntimeRegistry] = None) -> Dict[str, Any]:
    target = _DEFAULT_RUNTIME if registry is None else registry
    return target.plan_execution(request, host_api_version=host_api_version)


def execute_code(request: Mapping[str, Any], *, grants: Any = (),
                 host_api_version: str = HOST_API_VERSION,
                 registry: Optional[RuntimeRegistry] = None) -> Dict[str, Any]:
    target = _DEFAULT_RUNTIME if registry is None else registry
    return target.execute_code(request, grants=grants, host_api_version=host_api_version)


def report_capabilities(*, language: Optional[str] = None, grants: Any = (),
                        host_api_version: str = HOST_API_VERSION,
                        registry: Optional[RuntimeRegistry] = None) -> Dict[str, Any]:
    target = _DEFAULT_RUNTIME if registry is None else registry
    return target.report_capabilities(language=language, grants=grants, host_api_version=host_api_version)
```

## Tests

```python
EXEC_GRANTS = ("exec.allowed",)
READ_GRANTS = ("filesystem.read",)
ALL_GRANTS = ("exec.allowed", "filesystem.read")


def _expect_runtime_error(code, fn, *args, **kwargs):
    try:
        fn(*args, **kwargs)
    except RuntimePluginError as error:
        assert error.code == code, f"expected {code}, got {error.code}"
        assert isinstance(error.to_dict(), dict)
        return error
    raise AssertionError(f"expected RuntimePluginError {code}")


def test_report_capabilities_and_permissions():
    registry = RuntimeRegistry()
    _expect_runtime_error("permission_denied", report_capabilities, registry=registry)
    _expect_runtime_error("permission_denied", report_capabilities, grants=("exec.allowed",), registry=registry)
    _expect_runtime_error("invalid_grants", report_capabilities, grants=123, registry=registry)
    report = report_capabilities(grants=READ_GRANTS, registry=registry)
    assert report["plugin"] == "runtime-plugin" and report["runtime_count"] == 3
    assert [item["name"] for item in report["runtimes"]] == ["bun", "deno", "wasm"]
    assert report["languages"] == ["javascript", "jsx", "tsx", "typescript", "wasm", "wat"]
    assert report["host_compatible"] is True and report["compatible_runtimes"] == ["bun", "deno", "wasm"]
    deno = report["runtimes"][1]
    assert deno["extensions"] == {"javascript": ".js", "jsx": ".jsx", "tsx": ".tsx", "typescript": ".ts"}
    assert deno["allowed_permissions"] == ["fs.read", "wasm"]
    assert deno["features"] == ["esm", "top-level-await", "wasm", "web-apis"]
    filtered = registry.report_capabilities(language="typescript", grants=("filesystem.*",))
    assert [item["name"] for item in filtered["runtimes"]] == ["bun", "deno"]
    wasm_only = registry.report_capabilities(language="WAT", grants=("filesystem.read",))
    assert [item["name"] for item in wasm_only["runtimes"]] == ["wasm"]
    _expect_runtime_error("unsupported_language", registry.report_capabilities, language="cobol", grants=READ_GRANTS)
    _expect_runtime_error("invalid_request", registry.report_capabilities, language="", grants=READ_GRANTS)
    future = registry.report_capabilities(grants=READ_GRANTS, host_api_version="2.0.0")
    assert future["host_compatible"] is False and future["compatible_runtimes"] == []
    assert all(item["available"] is False for item in future["runtimes"])
    repeated = registry.report_capabilities(grants=READ_GRANTS)
    assert repeated == report


def test_runtime_selection_and_mismatches():
    registry = RuntimeRegistry()
    assert registry.select_runtime("typescript")["runtime"] == "deno"
    assert registry.select_runtime("typescript")["extension"] == ".ts"
    assert registry.select_runtime("javascript", "bun")["runtime"] == "bun"
    assert registry.select_runtime("wat")["runtime"] == "wasm"
    assert registry.select_runtime("wasm", host_api_version="2.0.0")["host_compatible"] is False
    _expect_runtime_error("runtime_language_mismatch", registry.select_runtime, "typescript", "wasm")
    _expect_runtime_error("unknown_runtime", registry.select_runtime, "typescript", "node")
    _expect_runtime_error("unsupported_language", registry.select_runtime, "python")
    _expect_runtime_error("invalid_request", registry.select_runtime, "")
    _expect_runtime_error("invalid_version", registry.select_runtime, "typescript", host_api_version="1.4")
    assert registry.size() == 3


def test_register_runtime_validation_and_custom_context():
    registry = RuntimeRegistry()
    _expect_runtime_error("permission_denied", registry.register_runtime, "lua", ["lua"], {"lua": ".lua"})
    receipt = registry.register_runtime("lua", ["lua"], {"lua": ".lua"}, features=["luajit"],
                                        allowed_permissions=["fs.read"], max_code_bytes=4096,
                                        default_timeout_ms=1000, max_timeout_ms=2000,
                                        default_memory_mb=32, max_memory_mb=64,
                                        host_api_range=">=1.0.0 <3.0.0",
                                        description="Custom Lua context", grants=READ_GRANTS)
    assert receipt["status"] == "registered" and receipt["runtime_count"] == 4
    assert receipt["runtime"]["features"] == ["luajit"] and receipt["runtime"]["extensions"] == {"lua": ".lua"}
    assert registry.select_runtime("lua")["runtime"] == "lua"
    _expect_runtime_error("duplicate_runtime", registry.register_runtime, "lua", ["lua"], {"lua": ".lua"}, grants=READ_GRANTS)
    _expect_runtime_error("invalid_runtime", registry.register_runtime, "Bad", ["lua"], {"lua": ".lua"}, grants=READ_GRANTS)
    _expect_runtime_error("invalid_runtime", registry.register_runtime, "bad", [], {}, grants=READ_GRANTS)
    _expect_runtime_error("invalid_runtime", registry.register_runtime, "bad", ["lua"], {"lua": "lua"}, grants=READ_GRANTS)
    _expect_runtime_error("invalid_runtime", registry.register_runtime, "bad", ["lua"], {"lua": ".lua", "x": ".x"}, grants=READ_GRANTS)
    _expect_runtime_error("invalid_runtime", registry.register_runtime, "bad", ["lua"], {"lua": ".lua"}, features=["Bad!"], grants=READ_GRANTS)
    _expect_runtime_error("invalid_runtime", registry.register_runtime, "bad", ["lua"], {"lua": ".lua"}, features=["a", "a"], grants=READ_GRANTS)
    _expect_runtime_error("invalid_runtime", registry.register_runtime, "bad", ["lua"], {"lua": ".lua"}, allowed_permissions=["fs.read", "fs.read"], grants=READ_GRANTS)
    _expect_runtime_error("invalid_runtime", registry.register_runtime, "bad", ["lua"], {"lua": ".lua"}, max_code_bytes=0, grants=READ_GRANTS)
    _expect_runtime_error("invalid_runtime", registry.register_runtime, "bad", ["lua"], {"lua": ".lua"}, default_timeout_ms=5000, max_timeout_ms=1000, grants=READ_GRANTS)
    _expect_runtime_error("invalid_runtime", registry.register_runtime, "bad", ["lua"], {"lua": ".lua"}, default_memory_mb=128, max_memory_mb=64, grants=READ_GRANTS)
    _expect_runtime_error("invalid_host_api_range", registry.register_runtime, "bad", ["lua"], {"lua": ".lua"}, host_api_range=">=1.0", grants=READ_GRANTS)
    _expect_runtime_error("invalid_runtime", registry.register_runtime, "bad", ["lua"], {"lua": ".lua"}, description="a\nb", grants=READ_GRANTS)
    assert registry.size() == 4


def test_plan_and_execute_happy_path():
    registry = RuntimeRegistry()
    request = {"language": "TypeScript", "code": "export const value: number = 42;\n",
               "timeout_ms": 2500, "memory_limit_mb": 128, "permissions": ["wasm", "wasm"],
               "args": ["--flag", "value"], "stdin": "input\n", "metadata": {"owner": "docs"}}
    _expect_runtime_error("permission_denied", execute_code, request, registry=registry)
    _expect_runtime_error("permission_denied", execute_code, request, grants=("filesystem.read",), registry=registry)
    plan = plan_execution(request, registry=registry)
    assert plan["status"] == "planned" and plan["spawned"] is False and plan["authorized"] is False
    assert plan["runtime"] == "deno" and plan["language"] == "typescript" and plan["extension"] == ".ts"
    assert plan["code_digest"] == sha256_text(request["code"])
    assert plan["code_bytes"] == len(request["code"].encode("utf-8"))
    assert plan["stdin_digest"] == sha256_text("input\n") and plan["stdin_bytes"] == 6
    assert plan["timeout_ms"] == 2500 and plan["memory_limit_mb"] == 128
    assert plan["permissions"] == ["wasm"] and plan["args"] == ["--flag", "value"]
    assert plan["metadata"] == {"owner": "docs"}
    assert plan["plan_digest"].startswith("sha256:") and len(plan["steps"]) == 5
    assert "spawned" in plan["steps"][-1] and registry._runtimes["deno"].max_timeout_ms == 120000
    executed = execute_code(request, grants=("exec.*",), registry=registry)
    assert executed["authorized"] is True and executed["spawned"] is False
    assert executed["plan_digest"] == plan["plan_digest"]
    assert executed["code_digest"] == plan["code_digest"]
    defaults = plan_execution({"language": "wasm", "code": "(module)"}, registry=registry)
    assert defaults["runtime"] == "wasm" and defaults["extension"] == ".wasm"
    assert defaults["timeout_ms"] == 5000 and defaults["memory_limit_mb"] == 64
    assert defaults["stdin_digest"] is None and defaults["stdin_bytes"] == 0
    assert plan_execution({"language": "javascript", "code": "1", "runtime": "bun"}, registry=registry)["runtime"] == "bun"


def test_request_validation_and_limits():
    registry = RuntimeRegistry()
    base = {"language": "typescript", "code": "export {}"}
    _expect_runtime_error("invalid_request", plan_execution, ["not-dict"], registry=registry)
    _expect_runtime_error("invalid_request", plan_execution, {**base, "extra": 1}, registry=registry)
    _expect_runtime_error("invalid_request", plan_execution, {"language": "typescript"}, registry=registry)
    _expect_runtime_error("invalid_request", plan_execution, {"language": "typescript", "code": ""}, registry=registry)
    _expect_runtime_error("invalid_request", plan_execution, {"language": "typescript", "code": "a\x00b"}, registry=registry)
    _expect_runtime_error("unsupported_language", plan_execution, {"language": "cobol", "code": "x"}, registry=registry)
    _expect_runtime_error("runtime_language_mismatch", plan_execution, {"language": "typescript", "code": "x", "runtime": "wasm"}, registry=registry)
    _expect_runtime_error("unknown_runtime", plan_execution, {"language": "typescript", "code": "x", "runtime": "node"}, registry=registry)
    _expect_runtime_error("code_too_large", plan_execution, {"language": "wasm", "code": "x" * 524289}, registry=registry)
    for field, value in (("timeout_ms", 0), ("timeout_ms", 120001), ("timeout_ms", True),
                         ("timeout_ms", "1000"), ("memory_limit_mb", 8), ("memory_limit_mb", 2049),
                         ("memory_limit_mb", False)):
        _expect_runtime_error("invalid_limit", plan_execution, {**base, field: value}, registry=registry)
    _expect_runtime_error("permission_not_supported", plan_execution, {**base, "permissions": ["network"]}, registry=registry)
    _expect_runtime_error("invalid_request", plan_execution, {**base, "permissions": "wasm"}, registry=registry)
    _expect_runtime_error("invalid_request", plan_execution, {**base, "permissions": ["Bad!"]}, registry=registry)
    _expect_runtime_error("invalid_request", plan_execution, {**base, "args": ["x" * 201]}, registry=registry)
    _expect_runtime_error("invalid_request", plan_execution, {**base, "args": ["a"] * 17}, registry=registry)
    _expect_runtime_error("invalid_request", plan_execution, {**base, "args": [1]}, registry=registry)
    _expect_runtime_error("invalid_request", plan_execution, {**base, "stdin": "x" * 4097}, registry=registry)
    _expect_runtime_error("invalid_request", plan_execution, {**base, "metadata": {"k": 1}}, registry=registry)
    _expect_runtime_error("invalid_request", plan_execution, {**base, "metadata": {"k": "v"}, "x": 1}, registry=registry)
    wasm_plan = plan_execution({"language": "wat", "code": "(module)", "permissions": ["memory"], "args": []}, registry=registry)
    assert wasm_plan["permissions"] == ["memory"] and wasm_plan["runtime"] == "wasm"
    _expect_runtime_error("permission_not_supported", plan_execution, {"language": "wasm", "code": "(module)", "permissions": ["fs.read"]}, registry=registry)
    big_code = {"language": "typescript", "code": "x" * 1048577}
    _expect_runtime_error("code_too_large", plan_execution, big_code, registry=registry)


def test_secret_scanning_and_host_compatibility():
    registry = RuntimeRegistry()
    secret_code = "const value = 1;\napi" + "_key = 'demo-1234567890abcdef'"
    error = _expect_runtime_error("secret_detected", plan_execution,
                                  {"language": "typescript", "code": secret_code}, registry=registry)
    assert error.field == "code" and error.details == {"field": "code", "line": 2}
    assert "demo-1234567890abcdef" not in json.dumps(error.to_dict())
    stdin_secret = "bearer " + "abcdefghijklmnopqrstuvwxyz012345"
    _expect_runtime_error("secret_detected", plan_execution,
                          {"language": "typescript", "code": "export {}", "stdin": stdin_secret}, registry=registry)
    _expect_runtime_error("secret_detected", plan_execution,
                          {"language": "typescript", "code": "export {}",
                           "metadata": {"note": "api" + "_key = 'demo-1234567890abcdef'"}}, registry=registry)
    _expect_runtime_error("host_incompatible", plan_execution,
                          {"language": "typescript", "code": "export {}"}, host_api_version="2.0.0", registry=registry)
    registry.register_runtime("future", ["futurelang"], {"futurelang": ".future"},
                              host_api_range=">=2.0.0 <3.0.0", grants=READ_GRANTS)
    future_plan = plan_execution({"language": "futurelang", "code": "hello"}, host_api_version="2.5.0", registry=registry)
    assert future_plan["runtime"] == "future" and future_plan["host_api_version"] == "2.5.0"
    _expect_runtime_error("host_incompatible", plan_execution,
                          {"language": "futurelang", "code": "hello"}, host_api_version="1.4.0", registry=registry)
    listed = registry.list_runtimes(host_api_version="2.5.0")
    future = next(item for item in listed if item["name"] == "future")
    assert future["host_compatible"] is True and future["available"] is True


def test_host_range_helpers_and_default_registry():
    assert parse_version("1.4.0") == (1, 4, 0)
    assert host_range_allows(">=1.0.0 <2.0.0", "1.9.9") is True
    assert host_range_allows(">=1.0.0 <2.0.0", "2.0.0") is False
    assert host_range_allows("=1.4.0", "1.4.0") is True
    _expect_runtime_error("invalid_version", parse_version, "1.4")
    _expect_runtime_error("invalid_host_api_range", parse_host_range, ">=1.0.0 junk")
    assert has_permission({"grants": ["exec.allowed"]}, "exec.allowed") is True
    assert has_permission(["filesystem.*"], "filesystem.read") is True
    assert has_permission(["*"], "exec.allowed") is True
    assert has_permission(["memory.read"], "exec.allowed") is False
    reset_default_registry()
    report = report_capabilities(grants=READ_GRANTS)
    assert report["runtime_count"] == 3
    plan = execute_code({"language": "typescript", "code": "export const a = 1;"}, grants=EXEC_GRANTS)
    assert plan["authorized"] is True and plan["runtime"] == "deno"
    custom = register_runtime("ruby", ["ruby"], {"ruby": ".rb"}, grants=READ_GRANTS)
    assert custom["runtime_count"] == 4
    assert select_runtime("ruby")["runtime"] == "ruby"
    assert [item["name"] for item in list_runtimes()] == ["bun", "deno", "ruby", "wasm"]


def _run_plugin_tests():
    executed = []
    for name, value in sorted(list(globals().items())):
        if name.startswith("test_") and callable(value):
            value()
            executed.append(name)
    assert len(executed) >= 7
    return executed


_PASSED = _run_plugin_tests()
print(f"runtime-plugin tests passed: {len(_PASSED)}")
```

## Examples

Report runtime capabilities, plan a TypeScript execution request, inspect its
digest and limits, and plan a sandboxed WebAssembly request.

```python
registry = RuntimeRegistry()
report = report_capabilities(grants=("filesystem.read",), registry=registry)
print(report["runtime_count"], report["languages"])
for item in report["runtimes"]:
    print(item["name"], item["host_compatible"], item["allowed_permissions"])

request = {
    "language": "typescript",
    "code": "export function add(a: number, b: number): number { return a + b; }",
    "timeout_ms": 3000,
    "memory_limit_mb": 128,
    "permissions": ["wasm"],
    "args": ["--quiet"],
}
plan = execute_code(request, grants=("exec.allowed",), registry=registry)
print(plan["status"], plan["runtime"], plan["extension"], plan["spawned"])
print(plan["timeout_ms"], plan["memory_limit_mb"], plan["permissions"])
print(plan["code_digest"][:19], plan["plan_digest"][:19])
for step in plan["steps"]:
    print("-", step)

wasm_plan = plan_execution(
    {"language": "wat", "code": "(module (func (export \"answer\") (result i32) i32.const 42))",
     "permissions": ["memory"]},
    registry=registry,
)
print(wasm_plan["runtime"], wasm_plan["extension"], wasm_plan["memory_limit_mb"])
```

The plans contain no process invocation. `spawned` is always `false`, and the
same request returns the same `code_digest` and `plan_digest` on every run.

## Conformance

- Declares exactly `execute-code` and `report-capabilities`, each backed by a
  public function with permission checks, validation, and structured errors.
- Preserves `id: runtime-plugin`, `name: Runtime Plugin`, `type: plugin`,
  `version: 2.0.0`, `license: MIT`, tags, and TypeScript runtime `>=5.0`.
- Registers Deno, Bun, and WebAssembly contexts with languages, extensions,
  features, sandbox permissions, limits, and host API ranges.
- Requires `exec.allowed` for execution planning and `filesystem.read` for
  capability reports and custom runtime registration.
- Validates request shape, runtime selection, limits, sandbox permissions,
  arguments, stdin, metadata, credentials, and host compatibility.
- Never spawns a process, evaluates code, imports modules, or performs I/O.
- Produces deterministic plans and capability reports with stable digests and
  `spawned: false`, using only the Python standard library.

## Failure Modes

| Failure | Code | Behavior |
|---------|------|----------|
| Missing host grant | `permission_denied` | Rejected before request validation |
| Malformed grants | `invalid_grants` | Structured error raised |
| Unknown runtime | `unknown_runtime` | Selection or planning raises |
| Language not supported | `unsupported_language` | Selection or reporting raises |
| Runtime cannot run language | `runtime_language_mismatch` | Planning raises before compatibility checks |
| Host outside runtime range | `host_incompatible` | Planning rejected |
| Unknown request field | `invalid_request` | Planning rejected with unknown keys |
| Oversized source | `code_too_large` | Planning rejected with byte limits |
| Invalid timeout or memory | `invalid_limit` | Planning rejected with runtime bounds |
| Sandbox permission not allowed | `permission_not_supported` | Planning rejected with allowed list |
| Credential pattern detected | `secret_detected` | Field and line reported, value never echoed |
| Duplicate or invalid runtime | `duplicate_runtime`, `invalid_runtime` | Registration rejected |

## Quick Reference

| Capability | Public Function | Key Result |
|------------|-----------------|------------|
| `execute-code` | `execute_code` | Authorized deterministic plan, `spawned: false` |
| `report-capabilities` | `report_capabilities` | Sorted runtime descriptors and compatibility |
| Planning helper | `plan_execution` | Plan without host grant check, `authorized: false` |
| Runtime selection | `select_runtime` | Chosen runtime, extension, compatibility |
| Runtime registry | `RuntimeRegistry` | `register_runtime`, `list_runtimes`, `size` |
| Errors | `RuntimePluginError` | `code`, `message`, `field`, `details` |

## Related Modules

- `memory-plugin` can cache capability reports and plan digests.
- `validation-plugin` can validate runtime request structures as rules.
- `export-plugin` can render execution plans into structured documents.
- The composed `system` module wires all five plugins in dependency order.

## References

- MAM Plugin API documentation
- Deno runtime and permissions documentation
- Bun runtime documentation
- WebAssembly core specification
- Python 3.12 standard library documentation
