---
# MAM Metadata
id: authentication
name: Authentication Module
version: 2.0.0
type: module

author: LifeJiggy

description: >
  Offline authentication primitives using only the Python standard library:
  HMAC-SHA256 access and refresh tokens, constant-time verification,
  structured token diagnostics, and salted PBKDF2 password hashing.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - auth
  - security
  - jwt
  - tokens

dependencies: []

capabilities:
  - generate_token
  - validate_token
  - refresh_access_token
  - hash_password
  - verify_password

permissions:
  filesystem:
    - read
---

# Authentication Module

## Purpose

Provide self-contained authentication primitives that behave predictably in
offline environments and tests. Tokens use the compact JWT/JWS layout
(`base64url(header).base64url(payload).base64url(signature)`) signed with
HMAC-SHA256 using the standard library `hmac`, `hashlib`, `base64`, and `json`
modules. No third-party JWT or cryptography package is imported or required.

Passwords are hashed with PBKDF2-HMAC-SHA256 from `hashlib.pbkdf2_hmac` using
per-password random salts, an encoded parameter prefix, iteration bounds, and
constant-time verification. Time is injected through a clock callable and token
identifiers can be injected so tests are fully deterministic without wall-clock
or random dependencies.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| secret_key | string | Yes | HMAC signing secret, at least 16 bytes, 32+ recommended |
| subject | string | Yes | Non-empty user or service identifier stored in `sub` |
| claims | dict | No | Custom claims; reserved JWT claim names are rejected |
| token | string | Yes | Compact token for validation or refresh operations |
| password | string | Yes | UTF-8 password between 1 and 1024 characters |
| encoded_hash | string | Yes | Output of `hash_password` for verification |
| issuer | string | No | Expected `iss` claim, defaults to `mam-auth` |
| clock | callable | No | Zero-argument callable returning a `datetime` |
| jti_factory | callable | No | Zero-argument callable returning a unique token id |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| access_token | string | Signed access token with short lifetime |
| refresh_token | string | Signed refresh token with longer lifetime |
| token_type | string | Always `Bearer` |
| expires_in | int | Access token lifetime in seconds |
| refresh_expires_in | int | Refresh token lifetime in seconds |
| claims | dict or null | Verified token claims returned by `validate_token` |
| valid | boolean | Whether a token passed all checks in `explain_token` |
| reason | string or null | Machine-readable failure code from `explain_token` |
| encoded_hash | string | Self-describing PBKDF2 hash string |

## Capabilities

### generate_token

Issue a signed access token and refresh token pair for a subject, embedding
validated custom claims in the access token and a unique identifier in both
tokens. The returned `expires_in` value is the configured access lifetime.

### validate_token

Verify token structure, header algorithm, HMAC signature, issuer, claim types,
and time window. Return the decoded claims mapping when valid or `None` when
invalid, expired, malformed, or signed with a different secret.

### refresh_access_token

Validate a refresh token and mint a fresh access/refresh pair for the same
subject. Access tokens, invalid tokens, and expired refresh tokens are rejected
with `None`.

### hash_password

Derive a PBKDF2-HMAC-SHA256 password hash with a random 16-byte salt and an
encoded parameter prefix such as `pbkdf2_sha256$120000$<salt>$<digest>`.

### verify_password

Parse an encoded password hash, enforce safe iteration bounds, and compare the
derived key with the stored digest using constant-time comparison. Malformed
hashes return `False` instead of raising.

## Rules

- Only the Python standard library may be used; PyJWT and cryptography are not dependencies.
- Secrets MUST NOT appear in return values, diagnostics, or exception messages.
- Signature comparisons MUST use `hmac.compare_digest`.
- Token signing MUST use HMAC-SHA256 and reject `alg: none` and unknown algorithms.
- Access tokens MUST use `type: access`; refresh tokens MUST use `type: refresh`.
- `refresh_access_token` MUST reject access tokens even when their signature is valid.
- Reserved claims (`sub`, `iat`, `exp`, `nbf`, `type`, `iss`, `jti`) MUST NOT be overridden by custom claims.
- Expiration uses an injectable UTC clock and optional non-negative leeway.
- Passwords MUST be 1-1024 characters; password hashes MUST carry scheme and iteration parameters.
- PBKDF2 iterations MUST be clamped to 10,000-1,000,000 when hashing and verifying.

## Workflow

```mermaid
flowchart TD
    A[Caller request] --> B{Operation}
    B -->|generate_token| C[Validate subject and custom claims]
    C --> D[Resolve iat and exp from clock]
    D --> E[Sign access and refresh tokens with HMAC-SHA256]
    E --> F[Return token pair and expires_in]
    B -->|validate_token| G[Split compact token into 3 segments]
    G --> H[Decode header and enforce HS256]
    H --> I[Recompute HMAC and compare digest]
    I --> J{Signature valid}
    J -->|no| K[Return None or structured reason]
    J -->|yes| L[Validate claims and time window]
    L --> M{Expired or not yet valid}
    M -->|yes| K
    M -->|no| N[Return claims mapping]
    B -->|refresh_access_token| O[Validate token as refresh type]
    O --> P{Refresh token valid}
    P -->|no| K
    P -->|yes| D
    B -->|hash_password| Q[Validate password and salt]
    Q --> R[Run PBKDF2-HMAC-SHA256]
    R --> S[Encode scheme, iterations, salt, digest]
    B -->|verify_password| T[Parse encoded hash and bounds]
    T --> U[Derive key and compare in constant time]
```

## Python

### Errors, Encoding, and Constants

```python
"""Offline HMAC token and PBKDF2 password module (standard library only)."""
from __future__ import annotations

import base64
from collections.abc import Callable, Mapping
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
import hashlib
import hmac
import json
import re
import secrets
from typing import Any

DEFAULT_ISSUER = "mam-auth"
DEFAULT_ACCESS_TTL = 3600
DEFAULT_REFRESH_TTL = 2592000
MIN_SECRET_LENGTH = 16
MAX_SECRET_LENGTH = 4096
MAX_TOKEN_LENGTH = 16384
MIN_PASSWORD_LENGTH = 1
MAX_PASSWORD_LENGTH = 1024
PBKDF2_SCHEME = "pbkdf2_sha256"
DEFAULT_ITERATIONS = 120_000
MIN_ITERATIONS = 10_000
MAX_ITERATIONS = 1_000_000
SALT_HEX_PATTERN = re.compile(r"^[0-9a-f]{16,64}$")
RESERVED_CLAIMS = frozenset({"sub", "iat", "exp", "nbf", "type", "iss", "jti"})
TOKEN_TYPES = frozenset({"access", "refresh"})
BASE64URL_PATTERN = re.compile(r"^[A-Za-z0-9_-]+$")


class TokenError(ValueError):
    """Raised when token issuance is given invalid configuration or claims."""

    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code


@dataclass(frozen=True)
class TokenDiagnostic:
    """Structured explanation for a token validation failure."""

    code: str
    message: str

    def as_dict(self) -> dict[str, str]:
        """Serialize the diagnostic for JSON-friendly callers."""
        return {"code": self.code, "message": self.message}


def _b64url_encode(data: bytes) -> str:
    """Encode bytes as unpadded URL-safe base64."""
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64url_decode(segment: str) -> bytes | None:
    """Decode an unpadded URL-safe base64 segment, returning None on error."""
    if not isinstance(segment, str) or not segment:
        return None
    if not BASE64URL_PATTERN.fullmatch(segment):
        return None
    padding = "=" * (-len(segment) % 4)
    try:
        return base64.urlsafe_b64decode(segment + padding)
    except (ValueError, base64.binascii.Error):
        return None


def _json_bytes(value: Mapping[str, Any]) -> bytes:
    """Serialize a mapping into canonical compact UTF-8 JSON."""
    return json.dumps(
        value,
        sort_keys=True,
        separators=(",", ":"),
        ensure_ascii=False,
        allow_nan=False,
    ).encode("utf-8")


def _is_int(value: Any) -> bool:
    """Return True for integers while rejecting booleans."""
    return isinstance(value, int) and not isinstance(value, bool)
```

### Password Hashing and Verification

```python
def _validate_password(password: Any) -> str:
    """Validate password type and length bounds."""
    if not isinstance(password, str):
        raise ValueError(f"password must be a string, got {type(password).__name__}")
    if not (MIN_PASSWORD_LENGTH <= len(password) <= MAX_PASSWORD_LENGTH):
        raise ValueError(
            f"password length must be between {MIN_PASSWORD_LENGTH} and {MAX_PASSWORD_LENGTH}"
        )
    return password


def _validate_iterations(iterations: Any) -> int:
    """Validate PBKDF2 iteration count without accepting booleans."""
    if not _is_int(iterations):
        raise ValueError("iterations must be an integer")
    if not (MIN_ITERATIONS <= iterations <= MAX_ITERATIONS):
        raise ValueError(
            f"iterations must be between {MIN_ITERATIONS} and {MAX_ITERATIONS}"
        )
    return iterations


def hash_password(
    password: str,
    *,
    salt: str | None = None,
    iterations: int = DEFAULT_ITERATIONS,
) -> str:
    """Hash a password with PBKDF2-HMAC-SHA256 and an encoded parameter prefix."""
    validated = _validate_password(password)
    checked_iterations = _validate_iterations(iterations)
    if salt is None:
        salt_hex = secrets.token_hex(16)
    else:
        if not isinstance(salt, str) or not SALT_HEX_PATTERN.fullmatch(salt):
            raise ValueError("salt must be 16-64 lowercase hexadecimal characters")
        salt_hex = salt
    digest = hashlib.pbkdf2_hmac(
        "sha256",
        validated.encode("utf-8"),
        bytes.fromhex(salt_hex),
        checked_iterations,
    )
    return f"{PBKDF2_SCHEME}${checked_iterations}${salt_hex}${digest.hex()}"


def verify_password(password: str, encoded_hash: str) -> bool:
    """Verify a password against an encoded PBKDF2 hash in constant time."""
    if not isinstance(password, str) or not isinstance(encoded_hash, str):
        return False
    if not (MIN_PASSWORD_LENGTH <= len(password) <= MAX_PASSWORD_LENGTH):
        return False
    parts = encoded_hash.split("$")
    if len(parts) != 4:
        return False
    scheme, raw_iterations, salt_hex, expected_hex = parts
    if scheme != PBKDF2_SCHEME:
        return False
    if not raw_iterations.isdigit() or not SALT_HEX_PATTERN.fullmatch(salt_hex):
        return False
    if not re.fullmatch(r"[0-9a-f]{64}", expected_hex):
        return False
    iterations = int(raw_iterations)
    if not (MIN_ITERATIONS <= iterations <= MAX_ITERATIONS):
        return False
    derived = hashlib.pbkdf2_hmac(
        "sha256",
        password.encode("utf-8"),
        bytes.fromhex(salt_hex),
        iterations,
    )
    return hmac.compare_digest(derived.hex(), expected_hex)


def password_needs_rehash(
    encoded_hash: str,
    *,
    iterations: int = DEFAULT_ITERATIONS,
) -> bool:
    """Return True when a stored hash is malformed or below target iterations."""
    checked = _validate_iterations(iterations)
    parts = encoded_hash.split("$") if isinstance(encoded_hash, str) else []
    if len(parts) != 4:
        return True
    scheme, raw_iterations, salt_hex, expected_hex = parts
    if scheme != PBKDF2_SCHEME or not raw_iterations.isdigit():
        return True
    if not SALT_HEX_PATTERN.fullmatch(salt_hex):
        return True
    if not re.fullmatch(r"[0-9a-f]{64}", expected_hex):
        return True
    return int(raw_iterations) < checked
```

### Token Issuance, Validation, and Refresh

```python
class Authenticator:
    """Deterministic HMAC-SHA256 token issuer and verifier."""

    def __init__(
        self,
        secret_key: str,
        *,
        issuer: str = DEFAULT_ISSUER,
        access_ttl: int = DEFAULT_ACCESS_TTL,
        refresh_ttl: int = DEFAULT_REFRESH_TTL,
        leeway: int = 0,
        clock: Callable[[], datetime] | None = None,
        jti_factory: Callable[[], str] | None = None,
    ) -> None:
        if not isinstance(secret_key, str):
            raise ValueError("secret_key must be a string")
        if not (MIN_SECRET_LENGTH <= len(secret_key) <= MAX_SECRET_LENGTH):
            raise ValueError(
                f"secret_key length must be between {MIN_SECRET_LENGTH} and {MAX_SECRET_LENGTH}"
            )
        if not isinstance(issuer, str) or not issuer.strip():
            raise ValueError("issuer must be a non-empty string")
        for label, value in (("access_ttl", access_ttl), ("refresh_ttl", refresh_ttl), ("leeway", leeway)):
            if not _is_int(value) or value < 0:
                raise ValueError(f"{label} must be a non-negative integer")
        if access_ttl == 0 or refresh_ttl == 0:
            raise ValueError("token lifetimes must be positive")
        self._secret = secret_key.encode("utf-8")
        self.issuer = issuer
        self.access_ttl = access_ttl
        self.refresh_ttl = refresh_ttl
        self.leeway = leeway
        self._clock = clock or (lambda: datetime.now(timezone.utc))
        self._jti_factory = jti_factory or (lambda: secrets.token_hex(16))

    def _now(self) -> int:
        """Resolve the current UTC epoch seconds from the injected clock."""
        current = self._clock()
        if not isinstance(current, datetime):
            raise TokenError("INVALID_CLOCK", "clock must return a datetime")
        if current.tzinfo is None:
            current = current.replace(tzinfo=timezone.utc)
        return int(current.astimezone(timezone.utc).timestamp())

    def _validate_subject(self, subject: Any) -> str:
        """Validate the token subject identifier."""
        if not isinstance(subject, str) or not subject.strip():
            raise TokenError("INVALID_SUBJECT", "subject must be a non-empty string")
        if len(subject) > 256:
            raise TokenError("INVALID_SUBJECT", "subject must be at most 256 characters")
        return subject

    def _clean_claims(self, claims: Mapping[str, Any] | None) -> dict[str, Any]:
        """Validate custom claims and reject reserved names and non-JSON values."""
        if claims is None:
            return {}
        if not isinstance(claims, Mapping):
            raise TokenError("INVALID_CLAIMS", "claims must be a mapping or None")
        reserved = sorted(RESERVED_CLAIMS.intersection(claims))
        if reserved:
            raise TokenError("RESERVED_CLAIM", f"reserved claims cannot be set: {reserved}")
        cleaned: dict[str, Any] = {}
        for key, value in claims.items():
            if not isinstance(key, str) or not key:
                raise TokenError("INVALID_CLAIMS", "claim keys must be non-empty strings")
            cleaned[key] = value
        try:
            _json_bytes(cleaned)
        except (TypeError, ValueError) as exc:
            raise TokenError("INVALID_CLAIMS", f"claims must be JSON serializable: {exc}") from exc
        return cleaned

    def _sign(self, signing_input: str) -> str:
        """Sign an encoded header.payload string with HMAC-SHA256."""
        digest = hmac.new(
            self._secret,
            signing_input.encode("ascii"),
            hashlib.sha256,
        ).digest()
        return _b64url_encode(digest)

    def _issue(self, payload: dict[str, Any]) -> str:
        """Encode and sign a complete token payload."""
        header = {"alg": "HS256", "typ": "JWT"}
        header_part = _b64url_encode(_json_bytes(header))
        payload_part = _b64url_encode(_json_bytes(payload))
        signing_input = f"{header_part}.{payload_part}"
        return f"{signing_input}.{self._sign(signing_input)}"

    def _new_jti(self) -> str:
        """Generate a token identifier through the injected factory."""
        value = self._jti_factory()
        if not isinstance(value, str) or not value.strip():
            raise TokenError("INVALID_JTI", "jti_factory must return a non-empty string")
        return value

    def generate_token(
        self,
        subject: str,
        claims: Mapping[str, Any] | None = None,
    ) -> dict[str, Any]:
        """Issue a signed access/refresh token pair for a validated subject."""
        checked_subject = self._validate_subject(subject)
        custom_claims = self._clean_claims(claims)
        issued_at = self._now()
        access_payload: dict[str, Any] = {
            "sub": checked_subject,
            "iat": issued_at,
            "exp": issued_at + self.access_ttl,
            "type": "access",
            "iss": self.issuer,
            "jti": self._new_jti(),
            **custom_claims,
        }
        refresh_payload: dict[str, Any] = {
            "sub": checked_subject,
            "iat": issued_at,
            "exp": issued_at + self.refresh_ttl,
            "type": "refresh",
            "iss": self.issuer,
            "jti": self._new_jti(),
        }
        return {
            "access_token": self._issue(access_payload),
            "refresh_token": self._issue(refresh_payload),
            "token_type": "Bearer",
            "expires_in": self.access_ttl,
            "refresh_expires_in": self.refresh_ttl,
        }

    def _verify(self, token: Any) -> tuple[dict[str, Any] | None, TokenDiagnostic | None]:
        """Verify structure, signature, and claims, returning claims or a diagnostic."""
        if not isinstance(token, str) or not token:
            return None, TokenDiagnostic("MALFORMED_TOKEN", "token must be a non-empty string")
        if len(token) > MAX_TOKEN_LENGTH:
            return None, TokenDiagnostic("TOKEN_TOO_LARGE", "token exceeds maximum length")
        parts = token.split(".")
        if len(parts) != 3 or any(not part for part in parts):
            return None, TokenDiagnostic("MALFORMED_TOKEN", "token must have three segments")
        header_segment, payload_segment, signature_segment = parts
        header_bytes = _b64url_decode(header_segment)
        payload_bytes = _b64url_decode(payload_segment)
        signature_bytes = _b64url_decode(signature_segment)
        if header_bytes is None or payload_bytes is None or signature_bytes is None:
            return None, TokenDiagnostic("MALFORMED_TOKEN", "token contains invalid base64url")
        try:
            header = json.loads(header_bytes.decode("utf-8"))
            payload = json.loads(payload_bytes.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError):
            return None, TokenDiagnostic("MALFORMED_TOKEN", "token segments must be JSON objects")
        if not isinstance(header, dict) or not isinstance(payload, dict):
            return None, TokenDiagnostic("MALFORMED_TOKEN", "header and payload must be objects")
        if header.get("alg") != "HS256" or header.get("typ", "JWT") != "JWT":
            return None, TokenDiagnostic("UNSUPPORTED_ALGORITHM", "only HS256 JWTs are accepted")
        signing_input = f"{header_segment}.{payload_segment}"
        expected_signature = hmac.new(
            self._secret,
            signing_input.encode("ascii"),
            hashlib.sha256,
        ).digest()
        if not hmac.compare_digest(signature_bytes, expected_signature):
            return None, TokenDiagnostic("INVALID_SIGNATURE", "signature verification failed")
        required = ("sub", "iat", "exp", "type", "iss", "jti")
        for field in required:
            if field not in payload:
                return None, TokenDiagnostic("MISSING_CLAIM", f"required claim missing: {field}")
        if not isinstance(payload["sub"], str) or not payload["sub"].strip():
            return None, TokenDiagnostic("INVALID_CLAIM", "sub must be a non-empty string")
        if not isinstance(payload["jti"], str) or not payload["jti"].strip():
            return None, TokenDiagnostic("INVALID_CLAIM", "jti must be a non-empty string")
        if payload["type"] not in TOKEN_TYPES:
            return None, TokenDiagnostic("INVALID_CLAIM", "type must be access or refresh")
        if not isinstance(payload["iss"], str) or payload["iss"] != self.issuer:
            return None, TokenDiagnostic("INVALID_ISSUER", "issuer does not match")
        if not _is_int(payload["iat"]) or not _is_int(payload["exp"]):
            return None, TokenDiagnostic("INVALID_CLAIM", "iat and exp must be integers")
        if payload["exp"] <= payload["iat"]:
            return None, TokenDiagnostic("INVALID_CLAIM", "exp must be later than iat")
        current = self._now()
        if current >= payload["exp"] + self.leeway:
            return None, TokenDiagnostic("TOKEN_EXPIRED", "token has expired")
        if current + self.leeway < payload["iat"]:
            return None, TokenDiagnostic("TOKEN_NOT_YET_VALID", "token was issued in the future")
        if "nbf" in payload:
            if not _is_int(payload["nbf"]):
                return None, TokenDiagnostic("INVALID_CLAIM", "nbf must be an integer")
            if current + self.leeway < payload["nbf"]:
                return None, TokenDiagnostic("TOKEN_NOT_YET_VALID", "token is not active yet")
        return payload, None

    def validate_token(
        self,
        token: str,
        *,
        expected_type: str | None = None,
    ) -> dict[str, Any] | None:
        """Return verified claims when the token is valid, otherwise None."""
        claims, _ = self._verify(token)
        if claims is None:
            return None
        if expected_type is not None:
            if expected_type not in TOKEN_TYPES:
                raise ValueError("expected_type must be access, refresh, or None")
            if claims["type"] != expected_type:
                return None
        return dict(claims)

    def explain_token(
        self,
        token: str,
        *,
        expected_type: str | None = None,
    ) -> dict[str, Any]:
        """Return a structured validation result with an optional failure reason."""
        claims, diagnostic = self._verify(token)
        if claims is not None and expected_type is not None:
            if expected_type not in TOKEN_TYPES:
                raise ValueError("expected_type must be access, refresh, or None")
            if claims["type"] != expected_type:
                claims = None
                diagnostic = TokenDiagnostic(
                    "WRONG_TOKEN_TYPE",
                    f"expected {expected_type} token, got {claims['type'] if claims else 'unknown'}",
                )
        return {
            "valid": claims is not None,
            "claims": dict(claims) if claims is not None else None,
            "reason": diagnostic.code if diagnostic else None,
            "message": diagnostic.message if diagnostic else None,
        }

    def refresh_access_token(self, refresh_token: str) -> dict[str, Any] | None:
        """Exchange a valid refresh token for a new access/refresh token pair."""
        claims = self.validate_token(refresh_token, expected_type="refresh")
        if claims is None:
            return None
        return self.generate_token(claims["sub"])
```

## Tests

### Input

```yaml
secret: synthetic-test-secret-key-32-bytes-minimum
user: test-user
```

### Expected

```yaml
access_token: present
refresh_token: present
expires_in: 3600
```

```python
FIXED_NOW = datetime(2026, 1, 1, 12, 0, 0, tzinfo=timezone.utc)
SECRET = "test-secret-key-for-unit-tests-only-32"


def make_auth(now: datetime = FIXED_NOW, **kwargs: Any) -> Authenticator:
    counter = iter(range(1, 1000))
    return Authenticator(
        SECRET,
        clock=lambda: now,
        jti_factory=lambda: f"jti-{next(counter)}",
        **kwargs,
    )


def test_generate_token_returns_pair_and_claims() -> None:
    auth = make_auth()
    tokens = auth.generate_token("test-user", {"role": "admin"})
    assert tokens["token_type"] == "Bearer"
    assert tokens["expires_in"] == 3600
    assert tokens["refresh_expires_in"] == 2592000
    access_claims = auth.validate_token(tokens["access_token"])
    assert access_claims is not None
    assert access_claims["sub"] == "test-user"
    assert access_claims["role"] == "admin"
    assert access_claims["type"] == "access"
    assert access_claims["iss"] == DEFAULT_ISSUER
    assert access_claims["exp"] - access_claims["iat"] == 3600
    refresh_claims = auth.validate_token(tokens["refresh_token"])
    assert refresh_claims is not None
    assert refresh_claims["type"] == "refresh"
    assert "role" not in refresh_claims


def test_token_is_compact_three_segment_format() -> None:
    auth = make_auth()
    token = auth.generate_token("alice")["access_token"]
    header_segment, payload_segment, signature_segment = token.split(".")
    header = json.loads(_b64url_decode(header_segment).decode("utf-8"))
    assert header == {"alg": "HS256", "typ": "JWT"}
    assert len(signature_segment) == 43
    assert "=" not in token
    assert _b64url_decode(payload_segment) is not None


def test_tampered_tokens_are_rejected() -> None:
    auth = make_auth()
    token = auth.generate_token("alice")["access_token"]
    header, payload, signature = token.split(".")
    flipped = ("A" if signature[0] != "A" else "B") + signature[1:]
    assert auth.validate_token(f"{header}.{payload}.{flipped}") is None
    altered_payload = payload[:-1] + ("A" if payload[-1] != "A" else "B")
    assert auth.validate_token(f"{header}.{altered_payload}.{signature}") is None
    assert auth.validate_token("not-a-token") is None
    assert auth.validate_token("") is None
    assert auth.validate_token(None) is None


def test_wrong_secret_and_wrong_type_are_rejected() -> None:
    auth = make_auth()
    other = Authenticator("different-secret-key-for-tests-32-bytes", clock=lambda: FIXED_NOW)
    tokens = auth.generate_token("alice")
    assert other.validate_token(tokens["access_token"]) is None
    assert auth.validate_token(tokens["access_token"], expected_type="refresh") is None
    assert auth.validate_token(tokens["refresh_token"], expected_type="access") is None
    assert auth.validate_token(tokens["access_token"], expected_type="access") is not None


def test_expired_tokens_report_reason_and_honor_leeway() -> None:
    current = [FIXED_NOW]
    auth = Authenticator(
        SECRET,
        access_ttl=60,
        clock=lambda: current[0],
        jti_factory=lambda: "jti",
    )
    tokens = auth.generate_token("alice")
    current[0] = FIXED_NOW + timedelta(seconds=60)
    result = auth.explain_token(tokens["access_token"])
    assert result["valid"] is False
    assert result["reason"] == "TOKEN_EXPIRED"
    tolerant = Authenticator(
        SECRET,
        access_ttl=60,
        leeway=5,
        clock=lambda: current[0],
        jti_factory=lambda: "jti",
    )
    assert tolerant.validate_token(tokens["access_token"]) is not None
    current[0] = FIXED_NOW + timedelta(seconds=66)
    assert tolerant.validate_token(tokens["access_token"]) is None


def test_refresh_flow_and_rejects_access_token() -> None:
    auth = make_auth()
    tokens = auth.generate_token("alice", {"scope": "read"})
    refreshed = auth.refresh_access_token(tokens["refresh_token"])
    assert refreshed is not None
    assert refreshed["access_token"] != tokens["access_token"]
    claims = auth.validate_token(refreshed["access_token"])
    assert claims is not None and claims["sub"] == "alice"
    assert auth.refresh_access_token(tokens["access_token"]) is None
    assert auth.refresh_access_token("garbage") is None


def test_claims_validation_rejects_reserved_and_non_json() -> None:
    auth = make_auth()
    for reserved in ("sub", "iat", "exp", "type", "iss", "jti", "nbf"):
        try:
            auth.generate_token("alice", {reserved: "override"})
        except TokenError as exc:
            assert exc.code == "RESERVED_CLAIM"
        else:
            raise AssertionError(f"reserved claim {reserved} must be rejected")
    try:
        auth.generate_token("alice", {"bad": {"nested": float("nan")}})
    except TokenError as exc:
        assert exc.code == "INVALID_CLAIMS"
    else:
        raise AssertionError("non-finite claims must be rejected")
    try:
        auth.generate_token("  ")
    except TokenError as exc:
        assert exc.code == "INVALID_SUBJECT"
    else:
        raise AssertionError("blank subject must be rejected")


def test_constructor_and_algorithm_validation() -> None:
    for bad_secret in ("", "short", None):
        try:
            Authenticator(bad_secret)  # type: ignore[arg-type]
        except ValueError:
            pass
        else:
            raise AssertionError("invalid secret must be rejected")
    for kwargs in ({"access_ttl": 0}, {"refresh_ttl": -1}, {"leeway": -1}, {"access_ttl": True}):
        try:
            Authenticator(SECRET, **kwargs)
        except ValueError:
            pass
        else:
            raise AssertionError(f"invalid config must be rejected: {kwargs}")
    auth = make_auth()
    token = auth.generate_token("alice")["access_token"]
    header_segment, payload_segment, signature_segment = token.split(".")
    forged_header = _b64url_encode(b'{"alg":"none","typ":"JWT"}')
    forged = f"{forged_header}.{payload_segment}.{signature_segment}"
    result = auth.explain_token(forged)
    assert result["reason"] == "UNSUPPORTED_ALGORITHM"


def test_missing_and_invalid_claims_are_reported() -> None:
    auth = make_auth()
    header = _b64url_encode(b'{"alg":"HS256","typ":"JWT"}')
    payload = _b64url_encode(b'{"sub":"alice"}')
    signing_input = f"{header}.{payload}"
    token = f"{signing_input}.{auth._sign(signing_input)}"
    result = auth.explain_token(token)
    assert result["valid"] is False
    assert result["reason"] == "MISSING_CLAIM"


def test_password_hashing_round_trip_and_salt() -> None:
    salt_a = "00112233445566778899aabbccddeeff"
    salt_b = "ffeeddccbbaa99887766554433221100"
    hashed = hash_password("secure-password", salt=salt_a, iterations=10_000)
    parts = hashed.split("$")
    assert parts[0] == "pbkdf2_sha256"
    assert parts[1] == "10000"
    assert parts[2] == salt_a
    assert len(parts[3]) == 64
    assert verify_password("secure-password", hashed) is True
    assert verify_password("wrong-password", hashed) is False
    other = hash_password("secure-password", salt=salt_b, iterations=10_000)
    assert other != hashed
    assert verify_password("secure-password", other) is True


def test_password_validation_and_malformed_hash_edges() -> None:
    assert verify_password("x", "not-a-valid-hash") is False
    assert verify_password("x", "pbkdf2_sha256$100$aa$bb") is False
    assert verify_password("x", "pbkdf2_sha256$10000$zz$00") is False
    assert verify_password("x", "md5$10000$0011223344556677$" + "0" * 64) is False
    assert verify_password(123, "anything") is False
    for bad in ("", "x" * 1025, 42):
        try:
            hash_password(bad)  # type: ignore[arg-type]
        except ValueError:
            pass
        else:
            raise AssertionError("invalid password must be rejected")
    for bad_iterations in (9999, 1_000_001, True):
        try:
            hash_password("secret", iterations=bad_iterations)  # type: ignore[arg-type]
        except ValueError:
            pass
        else:
            raise AssertionError("unsafe iteration count must be rejected")
    try:
        hash_password("secret", salt="not-hex")
    except ValueError:
        pass
    else:
        raise AssertionError("invalid salt must be rejected")


def test_password_needs_rehash() -> None:
    hashed = hash_password("secret", salt="00112233445566778899aabbccddeeff", iterations=10_000)
    assert password_needs_rehash(hashed, iterations=20_000) is True
    assert password_needs_rehash(hashed, iterations=10_000) is False
    assert password_needs_rehash("malformed") is True
```

## Examples

### Issue, Validate, and Refresh Tokens

```python
auth = Authenticator(
    "example-signing-key-at-least-32-bytes",
    clock=lambda: datetime(2026, 1, 1, tzinfo=timezone.utc),
    jti_factory=lambda: "shared-demo-jti",
)
tokens = auth.generate_token("user-123", {"role": "admin"})
claims = auth.validate_token(tokens["access_token"])
print(claims["sub"], claims["role"], claims["type"])
renewed = auth.refresh_access_token(tokens["refresh_token"])
print(renewed["token_type"], renewed["expires_in"])
```

### Explain an Attack Attempt

```python
auth = Authenticator(
    "example-signing-key-at-least-32-bytes",
    clock=lambda: datetime(2026, 1, 1, tzinfo=timezone.utc),
    jti_factory=lambda: "shared-demo-jti",
)
tokens = auth.generate_token("user-123")
tampered = tokens["access_token"][:-1] + "x"
report = auth.explain_token(tampered)
print(report["valid"], report["reason"])
```

### Hash and Verify a Password

```python
encoded = hash_password("correct horse battery staple", salt="00112233445566778899aabbccddeeff", iterations=10_000)
print(encoded.split("$")[0], len(encoded))
print(verify_password("correct horse battery staple", encoded))
print(verify_password("wrong", encoded))
print(password_needs_rehash(encoded, iterations=250_000))
```

## Conformance

- [ ] Frontmatter preserves id `authentication`, name `Authentication Module`, type `module`, version `2.0.0`, author, license, runtime, tags, capability list, and compatible permissions.
- [ ] Dependencies are empty and no third-party JWT or cryptography package is imported.
- [ ] Token creation uses compact JWT-compatible HS256 headers and standard-library HMAC-SHA256.
- [ ] Signature verification and password comparison use constant-time comparisons.
- [ ] Expired, tampered, wrong-secret, wrong-type, malformed, and unsupported-algorithm tokens are rejected.
- [ ] Access and refresh lifetimes are configurable and observable through `expires_in`.
- [ ] Password hashing embeds scheme, iterations, salt, and digest and verifies round-trip.
- [ ] Clock and token-id injection make token issuance deterministic in tests.
- [ ] All Python test functions pass when fences execute in document order.

## Failure Modes

| Failure | Cause | Diagnostic or Result | Remedy |
|---------|-------|----------------------|--------|
| Weak secret | Secret shorter than 16 bytes | `ValueError` at construction | Use a 32+ byte random secret from configuration |
| Invalid subject | Blank, non-string, or over 256 characters | `TokenError(INVALID_SUBJECT)` | Pass a bounded identifier |
| Reserved claim | Caller supplies `sub`, `exp`, or another reserved key | `TokenError(RESERVED_CLAIM)` | Use custom claim names |
| Non-JSON claim | Value cannot be serialized without NaN | `TokenError(INVALID_CLAIMS)` | Pass JSON-safe claim values |
| Malformed token | Wrong segment count, padding, or invalid base64url | `explain_token` reason `MALFORMED_TOKEN` | Send the token exactly as issued |
| Wrong algorithm | Header algorithm is not HS256 | `UNSUPPORTED_ALGORITHM` | Accept only HS256 tokens |
| Bad signature | Token modified or signed with another secret | `INVALID_SIGNATURE` | Reissue with the correct secret |
| Expired token | Current time reached `exp` plus leeway | `TOKEN_EXPIRED` | Refresh or re-authenticate |
| Wrong token type | Access token used as refresh or vice versa | `WRONG_TOKEN_TYPE` | Use the matching token type |
| Weak stored hash | Iterations below accepted bounds | `verify_password` returns `False` | Rehash with current parameters |
| Malformed password hash | Missing prefix, salt, or digest | `verify_password` returns `False` | Reject the credential and reset the password |

## Quick Reference

| Task | Function or Method |
|------|--------------------|
| Create authenticator | `Authenticator(secret_key, issuer=..., access_ttl=..., refresh_ttl=..., leeway=..., clock=..., jti_factory=...)` |
| Issue tokens | `auth.generate_token(subject, claims=None)` |
| Validate token | `auth.validate_token(token, expected_type=None)` |
| Explain failure | `auth.explain_token(token, expected_type=None)` |
| Refresh pair | `auth.refresh_access_token(refresh_token)` |
| Hash password | `hash_password(password, salt=None, iterations=120000)` |
| Verify password | `verify_password(password, encoded_hash)` |
| Check rehash need | `password_needs_rehash(encoded_hash, iterations=120000)` |
| Inspect defaults | `DEFAULT_ACCESS_TTL`, `DEFAULT_REFRESH_TTL`, `DEFAULT_ITERATIONS` |

## Related Modules

- [Security Module](security.mam) scans text for credentials and enforces rate limits around authentication endpoints.
- [Scenarios System](../../system.mam) composes this module as the identity boundary for the example system.
- [BugHunter System](bug-hunter.mam) uses the same authorization-first refusal pattern for sensitive operations.
- [Memory Module](memory.mam) can store session metadata without persisting raw token secrets.

## References

- [RFC 7519: JSON Web Token](https://datatracker.ietf.org/doc/html/rfc7519)
- [RFC 7515: JSON Web Signature](https://datatracker.ietf.org/doc/html/rfc7515)
- [RFC 8018: PBKDF2](https://datatracker.ietf.org/doc/html/rfc8018)
- [OWASP Authentication Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html)
- [MAM Specification v2.0.0](../../../../spec/SPEC.md)
