---
# MAM Metadata
id: api-gateway
name: API Gateway with Rate Limiting
version: 2.0.0
type: system

author: MAM Team

description: >
  Production-oriented in-memory API gateway with bearer credential validation,
  per-client sliding-window rate limiting, method and path routing, structured
  error responses, and deterministic metrics hooks. Demonstrates tool based
  architecture with inbound and internal network permissions.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - api
  - gateway
  - rate-limiting
  - auth
  - advanced

dependencies:
  - name: monitoring-agent
    version: ">=1.0.0"

capabilities:
  - receive-request
  - check-limit
  - validate-token
  - match-route

permissions:
  network:
    - inbound
    - internal
  filesystem:
    - read
  exec:
    - allowed
---

# API Gateway with Rate Limiting

## Purpose

A modular in-memory API gateway that validates credentials, applies per-client
sliding-window rate limits, resolves method and path-template routes, checks
route scopes, and returns structured JSON-serializable responses. The gateway
is composed from four tool modules: Gateway orchestrates the pipeline,
AuthMiddleware verifies credentials, RateLimiter enforces throttling, and
Router resolves backend handlers. Every stage emits deterministic metrics
events without performing network or filesystem I/O.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| method | string | Yes | HTTP method such as `GET`, `POST`, or `DELETE` |
| path | string | Yes | Absolute request path, optionally including a query string |
| token | string | No | Raw credential or `Bearer <credential>` authorization value |
| payload | object | No | Optional mapping forwarded to the matched handler |
| now | float | No | Explicit clock value for deterministic rate-limit decisions |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| status | int | HTTP status code such as `200`, `401`, `429`, or `404` |
| body | object | Structured JSON-serializable response payload |
| headers | object | Response headers including rate-limit and request-id headers |

## Capabilities

### receive-request

Accept a request, validate method, path, and payload shape, allocate a
deterministic request identifier, and emit a `request.received` metrics event.

### check-limit

Enforce per-client sliding-window limits, return remaining quota, and compute a
bounded retry delay when the window is fully consumed.

### validate-token

Validate raw or bearer-prefixed credentials against the in-memory credential
store, reject missing, unknown, or disabled credentials, and return a client
identity with scopes without ever echoing the supplied credential.

### match-route

Match requests by method and path template, extract path parameters, distinguish
`404` from `405`, and report allowed methods for a matched path.

## Rules

- Reject malformed methods, paths, or payload shapes with `400` before auth.
- Reject unauthenticated requests with `401` before rate limiting or routing.
- Enforce per-client sliding-window limits with `429` and `Retry-After` headers.
- Match routes by method and path template after authentication and throttling.
- Return `405` with an `Allow` header when a path exists for another method.
- Return `403` when the authenticated client lacks a route's required scope.
- Never expose credentials, secrets, or raw authorization values in responses.
- Treat missing, empty, unknown, and disabled credentials as unauthorized.
- Use an injected clock or the deterministic logical clock for rate limiting.
- Emit metrics for receipt, auth rejection, throttling, routing, and responses.
- Keep all gateway state in memory and perform no network or disk operations.

## System Definition

module APIGateway

type:
    system

modules:
    - Gateway
    - RateLimiter
    - AuthMiddleware
    - Router

edges:
    Gateway -> AuthMiddleware
    AuthMiddleware -> RateLimiter
    RateLimiter -> Router

## Module: Gateway

module Gateway

type:
    tool

provider:
    python

role:
    Orchestrator

goal:
    Accept incoming HTTP requests, validate their shape, orchestrate auth, throttling, routing, and scope checks, and return structured responses

permissions:
    network: inbound
    exec: true

capabilities:
    - receive-request
    - forward-request
    - return-response

## Module: RateLimiter

module RateLimiter

type:
    tool

provider:
    python

role:
    Throttling

goal:
    Enforce per-client sliding-window request quotas, report remaining capacity, and reject excess requests with a bounded retry delay

permissions:
    filesystem: read
    exec: true

capabilities:
    - check-limit
    - record-request
    - get-remaining

## Module: AuthMiddleware

module AuthMiddleware

type:
    tool

provider:
    python

role:
    Authentication

goal:
    Validate bearer credentials and API keys against an in-memory identity store and reject unauthenticated requests before backend processing

permissions:
    network: internal
    exec: true

capabilities:
    - validate-token
    - extract-claims
    - reject-unauthorized

## Module: Router

module Router

type:
    tool

provider:
    python

role:
    Routing

goal:
    Resolve request method and path templates to backend handlers, extract path parameters, and report not-found or method-not-allowed outcomes

permissions:
    network: internal
    exec: true

capabilities:
    - match-route
    - forward-to-backend
    - handle-not-found

## Policy: GatewayPolicy

module GatewayPolicy

type:
    policy

allow:
    - network.inbound
    - network.internal
    - filesystem.read
    - exec

deny:
    - shell.rm
    - filesystem.write
    - network.external

permissions:
    network: inbound, internal
    filesystem: read
    exec: true

## Workflow

```mermaid
flowchart TD
    Client[Client] --> Gateway[Gateway]
    Gateway --> Validate{Request shape valid?}
    Validate -->|No| BadRequest[400 Bad Request]
    Validate -->|Yes| Auth{AuthMiddleware credential valid?}
    Auth -->|No| Unauthorized[401 Unauthorized]
    Auth -->|Yes| Limit{RateLimiter quota available?}
    Limit -->|No| TooMany[429 Too Many Requests]
    Limit -->|Yes| Router[Router match method and path]
    Router --> Found{Route resolved?}
    Found -->|Unknown path| NotFound[404 Not Found]
    Found -->|Wrong method| MethodNotAllowed[405 Method Not Allowed]
    Found -->|Matched| Scope{Client scopes sufficient?}
    Scope -->|No| Forbidden[403 Forbidden]
    Scope -->|Yes| Handler[Backend handler simulation]
    Handler --> Response[Structured 200 or 201 response]
    Gateway --> Metrics[Metrics hooks]
```

## Python

```python
from __future__ import annotations

import math
from collections import deque
from dataclasses import dataclass
from typing import Any, Callable, Mapping, Sequence

GATEWAY_ID, GATEWAY_VERSION = "api-gateway", "2.0.0"
SUPPORTED_METHODS = frozenset({"GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"})
DEFAULT_RATE_LIMIT, DEFAULT_WINDOW_SECONDS = 5, 60.0


@dataclass(frozen=True, slots=True)
class Diagnostic:
    """Machine-readable finding with a stable diagnostic code."""

    code: str
    message: str
    severity: str = "error"

    def to_dict(self) -> dict[str, Any]:
        return {"code": self.code, "message": self.message, "severity": self.severity}


@dataclass(frozen=True, slots=True)
class ClientIdentity:
    """Authenticated client identity resolved from a credential."""

    client_id: str
    subject: str
    scopes: tuple[str, ...] = ()
    active: bool = True

    def has_scope(self, scope: str) -> bool:
        return scope in self.scopes or "*" in self.scopes

    def to_dict(self) -> dict[str, Any]:
        return {"client_id": self.client_id, "subject": self.subject,
                "scopes": list(self.scopes), "active": self.active}


@dataclass(frozen=True, slots=True)
class TokenValidation:
    """Outcome of credential validation with optional client identity."""

    valid: bool
    identity: ClientIdentity | None = None
    diagnostics: tuple[Diagnostic, ...] = ()

    def to_dict(self) -> dict[str, Any]:
        return {"valid": self.valid, "diagnostics": [d.to_dict() for d in self.diagnostics],
                "client": self.identity.to_dict() if self.identity else None}


@dataclass(frozen=True, slots=True)
class RateLimitDecision:
    """Result of atomically checking and consuming one rate-limit slot."""

    allowed: bool
    limit: int
    remaining: int
    retry_after: int
    reset_at: float

    def to_dict(self) -> dict[str, Any]:
        return {"allowed": self.allowed, "limit": self.limit, "remaining": self.remaining,
                "retry_after": self.retry_after, "reset_at": round(self.reset_at, 6)}


@dataclass(frozen=True, slots=True)
class Route:
    """Declarative route binding a method and path template to a handler."""

    method: str
    path: str
    handler: str
    backend: str = "internal"
    required_scopes: tuple[str, ...] = ()
    success_status: int = 200

    def to_dict(self) -> dict[str, Any]:
        return {"method": self.method, "path": self.path, "handler": self.handler,
                "backend": self.backend, "required_scopes": list(self.required_scopes),
                "success_status": self.success_status}


@dataclass(frozen=True, slots=True)
class RouteMatch:
    """Route resolution outcome including extracted path parameters."""

    matched: bool
    route: Route | None = None
    params: Mapping[str, str] | None = None
    allowed_methods: tuple[str, ...] = ()
    diagnostics: tuple[Diagnostic, ...] = ()

    def to_dict(self) -> dict[str, Any]:
        return {"matched": self.matched, "route": self.route.to_dict() if self.route else None,
                "params": dict(self.params or {}), "allowed_methods": list(self.allowed_methods),
                "diagnostics": [d.to_dict() for d in self.diagnostics]}


class GatewayMetrics:
    """In-memory deterministic counters and optional metrics hook fan-out."""

    def __init__(self, hook: Callable[[str, dict[str, Any]], None] | None = None) -> None:
        self._hook, self._counters, self._events = hook, {}, []

    def increment(self, name: str, amount: int = 1) -> None:
        self._counters[name] = self._counters.get(name, 0) + amount

    def emit(self, event: str, **fields: Any) -> None:
        self.increment(event)
        self._events.append({"event": event, **fields})
        if self._hook is not None:
            self._hook(event, dict(fields))

    def snapshot(self) -> dict[str, Any]:
        return {"counters": dict(sorted(self._counters.items())),
                "events": [dict(item) for item in self._events]}


class SlidingWindowRateLimiter:
    """Per-client sliding-window limiter backed by deques of timestamps."""

    def __init__(self, limit: int = DEFAULT_RATE_LIMIT, window_seconds: float = DEFAULT_WINDOW_SECONDS) -> None:
        if isinstance(limit, bool) or not isinstance(limit, int) or limit < 1:
            raise ValueError("limit must be a positive integer")
        if isinstance(window_seconds, bool) or not isinstance(window_seconds, (int, float)):
            raise ValueError("window_seconds must be a positive number")
        if not math.isfinite(float(window_seconds)) or float(window_seconds) <= 0:
            raise ValueError("window_seconds must be finite and positive")
        self.limit, self.window_seconds, self._windows = limit, float(window_seconds), {}

    def _prune(self, client_id: str, now: float) -> deque[float]:
        window = self._windows.get(client_id)
        if window is None:
            return deque()
        cutoff = now - self.window_seconds
        while window and window[0] <= cutoff:
            window.popleft()
        return window

    def check_limit(self, client_id: str, now: float) -> RateLimitDecision:
        if not isinstance(client_id, str) or not client_id:
            raise ValueError("client_id must be a non-empty string")
        current = float(now)
        window = self._prune(client_id, current)
        if len(window) >= self.limit:
            self._windows[client_id] = window
            reset_at = window[0] + self.window_seconds
            return RateLimitDecision(False, self.limit, 0, max(0, math.ceil(reset_at - current)), reset_at)
        window.append(current)
        self._windows[client_id] = window
        return RateLimitDecision(True, self.limit, self.limit - len(window), 0, window[0] + self.window_seconds)

    def record_request(self, client_id: str, now: float) -> int:
        if not isinstance(client_id, str) or not client_id:
            raise ValueError("client_id must be a non-empty string")
        window = self._prune(client_id, float(now))
        window.append(float(now))
        self._windows[client_id] = window
        return len(window)

    def get_remaining(self, client_id: str, now: float) -> int:
        return max(0, self.limit - len(self._prune(client_id, float(now))))

    def snapshot(self) -> dict[str, Any]:
        return {"limit": self.limit, "window_seconds": self.window_seconds,
                "clients": {key: len(value) for key, value in sorted(self._windows.items())}}


def validate_token(token: str | None, credentials: Mapping[str, ClientIdentity] | None = None) -> TokenValidation:
    """Validate a raw or bearer-prefixed credential without echoing it."""
    store = DEFAULT_CREDENTIALS if credentials is None else credentials
    if not isinstance(token, str) or not token.strip():
        return TokenValidation(False, diagnostics=(Diagnostic("AUTH_MISSING", "Authorization credential is required."),))
    candidate = token.strip()
    if candidate.lower() == "bearer":
        return TokenValidation(False, diagnostics=(Diagnostic("AUTH_MISSING", "Bearer credential is empty."),))
    if candidate.lower().startswith("bearer "):
        candidate = candidate[7:].strip()
        if not candidate:
            return TokenValidation(False, diagnostics=(Diagnostic("AUTH_MISSING", "Bearer credential is empty."),))
    identity = store.get(candidate)
    if not isinstance(identity, ClientIdentity):
        return TokenValidation(False, diagnostics=(Diagnostic("AUTH_INVALID", "Credential is not recognized."),))
    if not identity.active:
        return TokenValidation(False, diagnostics=(Diagnostic("AUTH_DISABLED", "Credential is disabled."),))
    return TokenValidation(True, identity=identity)


def extract_claims(validation: TokenValidation) -> dict[str, Any]:
    """Return non-sensitive identity claims or an empty mapping."""
    if not validation.valid or validation.identity is None:
        return {}
    identity = validation.identity
    return {"client_id": identity.client_id, "subject": identity.subject, "scopes": list(identity.scopes)}


def reject_unauthorized(message: str = "Unauthorized") -> dict[str, Any]:
    """Build a structured 401 response without disclosing credential details."""
    return {"status": 401, "body": {"error": "unauthorized", "message": message},
            "headers": {"WWW-Authenticate": "Bearer"}}


def _normalize_path(path: str) -> str | None:
    if not isinstance(path, str) or not path.startswith("/"):
        return None
    path_only = path.split("?", 1)[0].split("#", 1)[0]
    if not path_only or "//" in path_only:
        return None
    if any(part in (".", "..") for part in path_only.split("/")):
        return None
    if len(path_only) > 1 and path_only.endswith("/"):
        path_only = path_only.rstrip("/")
    return path_only or "/"


def _match_path(template: str, path: str) -> dict[str, str] | None:
    template_parts = [] if template == "/" else [part for part in template.strip("/").split("/") if part]
    path_parts = [] if path == "/" else [part for part in path.strip("/").split("/") if part]
    params: dict[str, str] = {}
    for index, part in enumerate(template_parts):
        if part == "*":
            if len(path_parts) < index:
                return None
            params["wildcard"] = "/".join(path_parts[index:])
            return params
        if index >= len(path_parts):
            return None
        if part.startswith("{") and part.endswith("}") and len(part) > 2:
            params[part[1:-1]] = path_parts[index]
        elif part != path_parts[index]:
            return None
    return params if len(path_parts) == len(template_parts) else None


def match_route(method: str, path: str, routes: Sequence[Route]) -> RouteMatch:
    """Resolve method and path against ordered routes with clear diagnostics."""
    if not isinstance(method, str) or method.upper() not in SUPPORTED_METHODS:
        return RouteMatch(False, diagnostics=(Diagnostic("ROUTE_INVALID_METHOD", f"Unsupported method {method!r}."),))
    normalized = _normalize_path(path)
    if normalized is None:
        return RouteMatch(False, diagnostics=(Diagnostic("ROUTE_INVALID_PATH", f"Invalid request path {path!r}."),))
    upper_method = method.upper()
    candidates = [(route, params) for route in routes if (params := _match_path(route.path, normalized)) is not None]
    if not candidates:
        return RouteMatch(False, diagnostics=(Diagnostic("ROUTE_NOT_FOUND", f"No route matches {normalized}."),))
    allowed = tuple(sorted({route.method for route, _ in candidates}))
    for route, params in candidates:
        if route.method.upper() == upper_method or route.method == "*":
            return RouteMatch(True, route=route, params=params, allowed_methods=allowed)
    message = f"Method {upper_method} is not allowed for {normalized}."
    return RouteMatch(False, allowed_methods=allowed,
                      diagnostics=(Diagnostic("ROUTE_METHOD_NOT_ALLOWED", message),))


DEFAULT_CREDENTIALS: dict[str, ClientIdentity] = {
    "secret-token-123": ClientIdentity("demo-client", "demo-user", ("read", "write")),
    "readonly-demo-key": ClientIdentity("readonly-client", "readonly-user", ("read",)),
    "disabled-demo-key": ClientIdentity("disabled-client", "disabled-user", ("read",), active=False),
}

DEFAULT_ROUTES: tuple[Route, ...] = (
    Route("GET", "/api/hello", "hello", "demo-backend"),
    Route("GET", "/api/user", "get_user", "user-service", ("read",)),
    Route("POST", "/api/users", "create_user", "user-service", ("write",), 201),
    Route("GET", "/api/users/{user_id}", "get_user_by_id", "user-service", ("read",)),
    Route("GET", "/api/admin/stats", "admin_stats", "admin-service", ("admin",)),
    Route("GET", "/health", "health", "gateway-core"),
)


class APIGateway:
    """In-memory gateway composing auth, throttling, routing, and metrics."""

    def __init__(self, routes: Sequence[Route] | None = None,
                 credentials: Mapping[str, ClientIdentity] | None = None, *,
                 rate_limit: int = DEFAULT_RATE_LIMIT, window_seconds: float = DEFAULT_WINDOW_SECONDS,
                 limiter: SlidingWindowRateLimiter | None = None,
                 metrics_hook: Callable[[str, dict[str, Any]], None] | None = None,
                 clock: Callable[[], float] | None = None) -> None:
        self.routes = tuple(DEFAULT_ROUTES if routes is None else routes)
        if any(not isinstance(route, Route) for route in self.routes):
            raise ValueError("routes must contain Route instances")
        self.credentials = dict(DEFAULT_CREDENTIALS if credentials is None else credentials)
        self.limiter = limiter or SlidingWindowRateLimiter(rate_limit, window_seconds)
        self.metrics = GatewayMetrics(metrics_hook)
        self._clock, self._logical_now, self._request_counter = clock, 0.0, 0

    def _now(self, explicit: float | None) -> float:
        if explicit is not None:
            if isinstance(explicit, bool) or not isinstance(explicit, (int, float)):
                raise ValueError("now must be a finite number")
            if not math.isfinite(float(explicit)):
                raise ValueError("now must be a finite number")
            return float(explicit)
        if self._clock is not None:
            return float(self._clock())
        current, self._logical_now = self._logical_now, self._logical_now + 1.0
        return current

    def _finish(self, result: dict[str, Any], request_id: str) -> dict[str, Any]:
        status = result["status"]
        self.metrics.increment(f"status.{status}")
        self.metrics.emit("response.sent", request_id=request_id, status=status)
        return result

    def _fail(self, status: int, code: str, message: str, request_id: str,
              headers: Mapping[str, str] | None = None, **extra: Any) -> dict[str, Any]:
        body = {"error": code, "message": message, "request_id": request_id,
                "diagnostics": [{"code": code, "message": message, "severity": "error"}], **extra}
        result = {"status": status, "body": body, "headers": {"X-Request-Id": request_id, **dict(headers or {})}}
        return self._finish(result, request_id)

    def handle(self, method: str, path: str, token: str | None = None, *,
               payload: Mapping[str, Any] | None = None, now: float | None = None) -> dict[str, Any]:
        self._request_counter += 1
        request_id = f"req-{self._request_counter:06d}"
        self.metrics.emit("request.received", request_id=request_id)
        if not isinstance(method, str) or method.upper() not in SUPPORTED_METHODS:
            self.metrics.emit("request.invalid", reason="method")
            return self._fail(400, "invalid_method", "HTTP method is not supported.", request_id)
        normalized = _normalize_path(path)
        if normalized is None:
            self.metrics.emit("request.invalid", reason="path")
            return self._fail(400, "invalid_path", "Request path must be absolute and normalized.", request_id)
        if payload is not None and not isinstance(payload, Mapping):
            self.metrics.emit("request.invalid", reason="payload")
            return self._fail(400, "invalid_payload", "Payload must be an object mapping.", request_id)
        validation = validate_token(token, self.credentials)
        if not validation.valid or validation.identity is None:
            diagnostic = validation.diagnostics[0] if validation.diagnostics else Diagnostic("AUTH_INVALID", "Unauthorized.")
            self.metrics.emit("auth.rejected", reason=diagnostic.code)
            return self._fail(401, "unauthorized", diagnostic.message, request_id,
                              {"WWW-Authenticate": "Bearer"}, reason=diagnostic.code)
        identity = validation.identity
        try:
            current = self._now(now)
        except ValueError as error:
            return self._fail(400, "invalid_clock", str(error), request_id)
        decision = self.limiter.check_limit(identity.client_id, current)
        rate_headers = {"X-RateLimit-Limit": str(decision.limit), "X-RateLimit-Remaining": str(decision.remaining),
                        "X-RateLimit-Reset": f"{decision.reset_at:.6f}"}
        if not decision.allowed:
            self.metrics.emit("rate_limited", client_id=identity.client_id, retry_after=decision.retry_after)
            return self._fail(429, "rate_limited", "Rate limit exceeded for client.", request_id,
                              {**rate_headers, "Retry-After": str(decision.retry_after)},
                              limit=decision.limit, remaining=0, retry_after=decision.retry_after)
        match = match_route(method, normalized, self.routes)
        if not match.matched or match.route is None:
            diagnostic = match.diagnostics[0] if match.diagnostics else Diagnostic("ROUTE_NOT_FOUND", "Route not found.")
            if match.allowed_methods:
                self.metrics.emit("route.method_not_allowed", path=normalized, allowed=list(match.allowed_methods))
                return self._fail(405, "method_not_allowed", diagnostic.message, request_id,
                                  {**rate_headers, "Allow": ", ".join(match.allowed_methods)},
                                  allowed_methods=list(match.allowed_methods))
            self.metrics.emit("route.not_found", path=normalized)
            return self._fail(404, "not_found", diagnostic.message, request_id, rate_headers)
        route = match.route
        missing = [scope for scope in route.required_scopes if not identity.has_scope(scope)]
        if missing:
            self.metrics.emit("auth.forbidden", client_id=identity.client_id, route=route.handler)
            return self._fail(403, "forbidden", "Client lacks required scope for this route.",
                              request_id, rate_headers, missing_scopes=missing)
        self.metrics.emit("route.matched", route=route.handler, method=route.method, path=normalized)
        body: dict[str, Any] = {"request_id": request_id, "method": method.upper(), "path": normalized,
                                "handler": route.handler, "backend": route.backend,
                                "params": dict(match.params or {}), "client_id": identity.client_id}
        if payload is not None:
            body["payload"] = dict(payload)
        headers = {**rate_headers, "X-Request-Id": request_id, "X-Route-Handler": route.handler}
        return self._finish({"status": route.success_status, "body": body, "headers": headers}, request_id)

    def metrics_snapshot(self) -> dict[str, Any]:
        """Return counters, events, routes, and limiter state for inspection."""
        return {"gateway": {"id": GATEWAY_ID, "version": GATEWAY_VERSION},
                "routes": [route.to_dict() for route in self.routes],
                "metrics": self.metrics.snapshot(), "limiter": self.limiter.snapshot()}


def create_gateway(routes: Sequence[Route] | None = None,
                   credentials: Mapping[str, ClientIdentity] | None = None, *,
                   rate_limit: int = DEFAULT_RATE_LIMIT, window_seconds: float = DEFAULT_WINDOW_SECONDS,
                   metrics_hook: Callable[[str, dict[str, Any]], None] | None = None,
                   clock: Callable[[], float] | None = None) -> APIGateway:
    """Create an isolated gateway instance with explicit configuration."""
    return APIGateway(routes, credentials, rate_limit=rate_limit, window_seconds=window_seconds,
                      metrics_hook=metrics_hook, clock=clock)


def receive_request(method: str, path: str, token: str | None = None, **kwargs: Any) -> dict[str, Any]:
    """Receive and process a request through the default gateway."""
    return handle_request(method, path, token, **kwargs)


def _limiter(limiter: SlidingWindowRateLimiter | None) -> SlidingWindowRateLimiter:
    return DEFAULT_GATEWAY.limiter if limiter is None else limiter


def check_limit(client_id: str, now: float, limiter: SlidingWindowRateLimiter | None = None) -> RateLimitDecision:
    """Atomically check and consume one slot in a client's sliding window."""
    return _limiter(limiter).check_limit(client_id, now)


def record_request(client_id: str, now: float, limiter: SlidingWindowRateLimiter | None = None) -> int:
    """Record a request timestamp independently of limit enforcement."""
    return _limiter(limiter).record_request(client_id, now)


def get_remaining(client_id: str, now: float, limiter: SlidingWindowRateLimiter | None = None) -> int:
    """Return remaining request capacity for a client at the given time."""
    return _limiter(limiter).get_remaining(client_id, now)


DEFAULT_GATEWAY = create_gateway()


def handle_request(method: str, path: str, token: str | None = None, *,
                   payload: Mapping[str, Any] | None = None, now: float | None = None,
                   gateway: APIGateway | None = None) -> dict[str, Any]:
    """Authenticate, rate limit, and route a single request."""
    target = DEFAULT_GATEWAY if gateway is None else gateway
    return target.handle(method, path, token, payload=payload, now=now)
```

## Tests

### Input

```yaml
method: GET
path: /api/hello
token: secret-token-123
```

### Expected

```yaml
status: 200
body:
  method: GET
  path: /api/hello
  handler: hello
```

```python
def test_handle_request() -> None:
    response = handle_request("GET", "/api/hello", "secret-token-123")
    assert response["status"] == 200
    assert response["body"]["method"] == "GET" and response["body"]["path"] == "/api/hello"
    assert response["body"]["handler"] == "hello" and response["body"]["client_id"] == "demo-client"
    assert response["headers"]["X-RateLimit-Limit"] == str(DEFAULT_RATE_LIMIT)
    assert "secret-token-123" not in str(response)


def test_authentication_precedes_rate_limit_and_routing() -> None:
    observed: list[tuple[str, dict[str, Any]]] = []
    gateway = create_gateway(rate_limit=1, metrics_hook=lambda event, data: observed.append((event, data)))
    missing = gateway.handle("GET", "/api/hello", None, now=0.0)
    invalid = gateway.handle("GET", "/api/hello", "unknown-credential", now=0.0)
    assert missing["status"] == 401 and invalid["status"] == 401
    assert missing["headers"]["WWW-Authenticate"] == "Bearer"
    assert missing["body"]["reason"] == "AUTH_MISSING" and invalid["body"]["reason"] == "AUTH_INVALID"
    assert "unknown-credential" not in str(invalid)
    assert gateway.limiter.get_remaining("demo-client", 0.0) == 1
    allowed = gateway.handle("GET", "/api/hello", "secret-token-123", now=0.0)
    throttled = gateway.handle("GET", "/api/hello", "secret-token-123", now=0.0)
    assert allowed["status"] == 200 and throttled["status"] == 429
    assert throttled["headers"]["Retry-After"] == "60"
    counters = gateway.metrics.snapshot()["counters"]
    assert counters["auth.rejected"] == 2 and counters["rate_limited"] == 1
    assert [event for event, _ in observed].count("response.sent") == 4


def test_bearer_prefix_and_disabled_credentials() -> None:
    gateway = create_gateway(rate_limit=10)
    bearer = gateway.handle("GET", "/api/hello", "Bearer secret-token-123", now=0.0)
    disabled = gateway.handle("GET", "/api/hello", "disabled-demo-key", now=0.0)
    empty = gateway.handle("GET", "/api/hello", "Bearer   ", now=0.0)
    assert bearer["status"] == 200
    assert disabled["status"] == 401 and disabled["body"]["reason"] == "AUTH_DISABLED"
    assert empty["status"] == 401 and empty["body"]["reason"] == "AUTH_MISSING"


def test_sliding_window_boundaries() -> None:
    limiter = SlidingWindowRateLimiter(limit=2, window_seconds=10.0)
    first, second, third = (limiter.check_limit("client-a", value) for value in (0.0, 1.0, 5.0))
    assert first.allowed and first.remaining == 1 and second.allowed and second.remaining == 0
    assert not third.allowed and third.retry_after == 5 and third.reset_at == 10.0
    assert limiter.check_limit("client-b", 5.0).allowed
    expired = limiter.check_limit("client-a", 10.0)
    assert expired.allowed and expired.remaining == 0
    still_full = limiter.check_limit("client-a", 10.0)
    assert not still_full.allowed and still_full.retry_after == 1
    assert limiter.get_remaining("client-a", 11.0) == 1 and limiter.get_remaining("client-a", 20.0) == 2
    separately = SlidingWindowRateLimiter(limit=1, window_seconds=2.0)
    assert separately.record_request("client-c", 0.0) == 1
    assert not separately.check_limit("client-c", 1.0).allowed and separately.check_limit("client-c", 2.0).allowed


def test_default_clock_and_route_scope_checks() -> None:
    clocked = create_gateway(rate_limit=1, window_seconds=2.0)
    statuses = [clocked.handle("GET", "/api/hello", "secret-token-123")["status"] for _ in range(3)]
    assert statuses == [200, 429, 200]
    gateway = create_gateway(rate_limit=100)
    detail = gateway.handle("GET", "/api/users/42?verbose=true", "secret-token-123", now=0.0)
    missing = gateway.handle("GET", "/api/missing", "secret-token-123", now=0.0)
    wrong_method = gateway.handle("POST", "/api/hello", "secret-token-123", now=0.0)
    forbidden = gateway.handle("POST", "/api/users", "readonly-demo-key", now=0.0)
    created = gateway.handle("POST", "/api/users", "secret-token-123", payload={"name": "Ada"}, now=0.0)
    admin = gateway.handle("GET", "/api/admin/stats", "secret-token-123", now=0.0)
    assert detail["status"] == 200 and detail["body"]["params"] == {"user_id": "42"}
    assert missing["status"] == 404 and missing["body"]["error"] == "not_found"
    assert wrong_method["status"] == 405 and wrong_method["headers"]["Allow"] == "GET"
    assert forbidden["status"] == 403 and forbidden["body"]["missing_scopes"] == ["write"]
    assert created["status"] == 201 and created["body"]["payload"] == {"name": "Ada"}
    assert admin["status"] == 403 and admin["body"]["missing_scopes"] == ["admin"]


def test_route_diagnostics_and_input_validation() -> None:
    routes = (Route("GET", "/api/items/{item_id}", "get_item"), Route("DELETE", "/api/items/{item_id}", "delete_item"))
    ok = match_route("GET", "/api/items/7", routes)
    assert ok.matched and ok.params == {"item_id": "7"}
    wrong = match_route("PATCH", "/api/items/7", routes)
    assert not wrong.matched and wrong.diagnostics[0].code == "ROUTE_METHOD_NOT_ALLOWED"
    assert wrong.allowed_methods == ("DELETE", "GET")
    unknown = match_route("GET", "/api/other", routes)
    assert not unknown.matched and unknown.diagnostics[0].code == "ROUTE_NOT_FOUND"
    assert match_route("TRACE", "/api/items/7", routes).diagnostics[0].code == "ROUTE_INVALID_METHOD"
    gateway = create_gateway(rate_limit=10)
    assert gateway.handle("TRACE", "/api/hello", "secret-token-123", now=0.0)["status"] == 400
    assert gateway.handle("GET", "relative/path", "secret-token-123", now=0.0)["status"] == 400
    assert gateway.handle("GET", "/api/../secret", "secret-token-123", now=0.0)["status"] == 400
    bad_payload = gateway.handle("POST", "/api/users", "secret-token-123", payload=["x"], now=0.0)
    assert bad_payload["status"] == 400 and bad_payload["body"]["error"] == "invalid_payload"
    bad_clock = gateway.handle("GET", "/api/hello", "secret-token-123", now=float("nan"))
    assert bad_clock["status"] == 400 and bad_clock["body"]["error"] == "invalid_clock"


def test_metrics_snapshot_and_helpers() -> None:
    gateway = create_gateway(rate_limit=5)
    gateway.handle("GET", "/api/hello", "secret-token-123", now=0.0)
    gateway.handle("GET", "/api/hello", None, now=0.0)
    snapshot = gateway.metrics_snapshot()
    counters = snapshot["metrics"]["counters"]
    assert counters["request.received"] == 2 and counters["auth.rejected"] == 1
    assert counters["response.sent"] == 2 and counters["route.matched"] == 1
    assert counters["status.200"] == 1 and counters["status.401"] == 1
    assert snapshot["limiter"]["clients"] == {"demo-client": 1}
    assert snapshot["gateway"] == {"id": GATEWAY_ID, "version": GATEWAY_VERSION}
    assert len(snapshot["routes"]) == len(DEFAULT_ROUTES)
    claims = extract_claims(validate_token("readonly-demo-key"))
    assert claims == {"client_id": "readonly-client", "subject": "readonly-user", "scopes": ["read"]}
    assert extract_claims(validate_token("missing")) == {}
    assert reject_unauthorized()["status"] == 401
    limited = SlidingWindowRateLimiter(limit=1, window_seconds=5.0)
    assert check_limit("client-d", 0.0, limited).allowed
    assert not check_limit("client-d", 1.0, limited).allowed
    assert get_remaining("client-d", 1.0, limited) == 0
```

## Examples

### Authenticated request through the default gateway

```python
response = handle_request("GET", "/api/user", "secret-token-123")
print(response["status"], response["body"]["handler"], response["body"]["client_id"])
```

### Declare custom routes and issue a bearer request

```python
routes = (Route("GET", "/api/orders/{order_id}", "get_order", "orders-service", ("read",)),
          Route("POST", "/api/orders", "create_order", "orders-service", ("write",), 201))
gateway = create_gateway(routes=routes, rate_limit=2, window_seconds=30.0)
order = gateway.handle("GET", "/api/orders/1001", "Bearer secret-token-123", now=10.0)
print(order["status"], order["body"]["params"])
```

### Inspect a throttled response and routing diagnostics

```python
gateway = create_gateway(rate_limit=1, window_seconds=30.0)
first = gateway.handle("GET", "/health", "secret-token-123", now=0.0)
second = gateway.handle("GET", "/health", "secret-token-123", now=5.0)
print(first["status"], second["status"], second["headers"]["Retry-After"])
print(match_route("POST", "/api/user", DEFAULT_ROUTES).to_dict()["diagnostics"])
```

### Snapshot metrics after mixed traffic

```python
gateway = create_gateway(rate_limit=10)
gateway.handle("GET", "/api/hello", "secret-token-123", now=0.0)
gateway.handle("GET", "/api/hello", None, now=0.0)
print(gateway.metrics_snapshot()["metrics"]["counters"])
```

## Conformance

- `handle_request(method, path, token)` remains compatible and returns `status`, `body`, and `headers`.
- Missing, empty, unknown, and disabled credentials return `401` with `WWW-Authenticate: Bearer`.
- Credential values never appear in response bodies, headers, or diagnostics.
- Authentication is enforced before rate limiting and routing; rejected auth consumes no quota.
- Sliding-window decisions expire entries at `now - window` and report bounded retry delays.
- Rate-limited requests return `429` with `Retry-After`, limit, remaining, and reset metadata.
- Route matching supports literal segments, `{param}` captures, and trailing `*` wildcards.
- Unknown paths return `404`; known paths with other methods return `405` with `Allow`.
- Route scopes are checked after matching; missing scopes return `403` with missing scope names.
- Malformed methods, paths, payloads, and clock values return structured `400` diagnostics.
- Metrics hooks observe receipts, auth rejections, throttling, routing, and responses.
- Every Python test in this module compiles and passes against the reference implementation.

## Failure Modes

| Condition | Diagnostic | Remedy |
|-----------|------------|--------|
| Missing or empty credential | `AUTH_MISSING` | Supply a raw credential or `Bearer <credential>` value |
| Unknown credential | `AUTH_INVALID` | Use a credential registered in the gateway credential store |
| Disabled credential | `AUTH_DISABLED` | Re-enable the client identity or issue a new credential |
| Unsupported HTTP method | `ROUTE_INVALID_METHOD` | Use `GET`, `POST`, `PUT`, `PATCH`, `DELETE`, `HEAD`, or `OPTIONS` |
| Malformed or traversal path | `ROUTE_INVALID_PATH` | Send an absolute normalized path without `.` or `..` segments |
| Non-mapping payload | `invalid_payload` | Send JSON object payloads only |
| Invalid clock value | `invalid_clock` | Pass a finite numeric `now` value or omit it |
| Quota exhausted | `rate_limited` | Wait for `Retry-After` seconds or raise the client limit |
| No matching route | `ROUTE_NOT_FOUND` | Register a route for the requested path |
| Path exists for another method | `ROUTE_METHOD_NOT_ALLOWED` | Use a method listed in the `Allow` header |
| Missing route scope | `forbidden` | Grant the required scope to the client identity |

## Quick Reference

| Function | Purpose |
|----------|---------|
| `handle_request(method, path, token, ...)` | Process one request through the default gateway |
| `receive_request(method, path, token, ...)` | Entry point for request receipt and forwarding |
| `create_gateway(routes, credentials, ...)` | Construct an isolated gateway instance |
| `APIGateway.handle(method, path, token, ...)` | Authenticate, throttle, route, and build a response |
| `APIGateway.metrics_snapshot()` | Inspect counters, events, routes, and limiter state |
| `validate_token(token, credentials)` | Validate a credential and return identity plus diagnostics |
| `extract_claims(validation)` | Extract non-sensitive identity claims from a validation |
| `reject_unauthorized(message)` | Build a structured `401` response |
| `check_limit`, `record_request`, `get_remaining` | Sliding-window consumption and quota inspection |
| `match_route(method, path, routes)` | Resolve method and path to a route match |

| Constant | Value |
|----------|-------|
| Gateway id | `api-gateway` |
| Gateway version | `2.0.0` |
| Default rate limit | `5` requests per client |
| Default window | `60.0` seconds |
| Supported methods | `GET`, `POST`, `PUT`, `PATCH`, `DELETE`, `HEAD`, `OPTIONS` |
| Default routes | `6` routes across hello, user, users, admin, and health |
| Default credentials | `3` identities including one disabled fixture |

## Related Modules

- `monitoring-agent` — consumes gateway metrics events for alerting and health reports
- `data-pipeline` — batch processing module composed alongside this gateway
- `content-pipeline` — workflow dependency transitively required by `data-pipeline`
- `system` — advanced composition entry that wires this module into the demo system

## References

- MAM documentation — module structure, sections, and metadata conventions
- `plan-doc/full-mam.md` — canonical MAM source format and examples
- `spec/SPEC.md` — MAM v2 specification and section contracts
- `spec/grammar/grammar-v3.bnf` — declaration grammar used by the DSL sections
- `spec/sections/python.md` — Python section contract
- `spec/sections/tests.md` — Tests section contract
