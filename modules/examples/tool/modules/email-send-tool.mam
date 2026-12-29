---
# MAM Metadata
id: example-email-send-tool
name: Email Send Tool
version: 2.0.0
type: tool
provider: python

author: MAM Team

description: >
  A deterministic offline email tool with strict recipient, subject, and body
  validation, template composition, idempotency keys with conflict detection,
  a bounded in-memory provider queue, bounded retries, delivery status lookup,
  and PII-redacted results with structured diagnostics.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - tool
  - email
  - messaging

dependencies: []

capabilities:
  - validate_email
  - compose_email
  - send_email
  - delivery_status

permissions:
  filesystem:
    - read
---

# Email Send Tool

## Purpose

This `tool` models the safe boundary around sending email without requiring an
SMTP server, API key, or network socket. Callers validate addresses, compose
messages from strict templates or explicit fields, send messages with an
idempotency key through a deterministic in-memory provider queue, and inspect
delivery status by message id. The provider is an injected
`InMemoryEmailProvider`; production deployments can replace it with a real
provider adapter behind the same tool contract while tests and examples stay
fully offline.

Production concerns are handled explicitly: header injection characters are
rejected in recipients, subjects, and rendered template subjects; template
variables are strict with no unknown or missing keys; repeated sends with the
same idempotency key return the recorded outcome without enqueueing again while
different payloads with the same key raise `IDEMPOTENCY_CONFLICT`; transient
provider failures are retried within a bounded attempt budget; permanent
failures are not retried; and results and delivery records expose only redacted
recipient addresses.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| tool | object | Yes | `EmailSendTool` target for module-level capability functions |
| address | string | Yes | Single email address without display name or surrounding whitespace |
| recipient | string | Yes | Primary `To` address validated and normalized before composition |
| subject | string | No | Plain-text subject of 1 to 200 characters, no control characters |
| body | string | No | Plain-text body of 1 to 20,000 characters allowing newline and tab |
| template | string | No | Registered template name matching `[a-z][a-z0-9_-]{0,31}` |
| variables | object | No | Mapping of template variable names to bounded scalar values |
| cc | array | No | Optional sequence of up to 10 distinct valid carbon-copy addresses |
| reply_to | string | No | Optional single valid reply-to address |
| idempotency_key | string | Yes | Key matching `[A-Za-z0-9][A-Za-z0-9._:-]{0,127}` |
| max_attempts | number | No | Provider attempts from 1 to 5, defaults to tool default of 3 |
| message_id | string | Yes | Provider message identifier such as `msg-000001` |
| provider | object | No | `InMemoryEmailProvider`; a default provider is created when omitted |
| templates | object | No | Optional template overrides or additions keyed by template name |
| max_queue_size | number | No | Provider queue capacity from 1 to 10,000, defaults to 1,000 |
| transient_failures | object | No | Mapping of address or domain to deterministic transient failure count |
| blocked_domains | array | No | Domains that always fail with `RECIPIENT_BLOCKED` |
| blocked_recipients | array | No | Exact addresses that always fail with `RECIPIENT_BLOCKED` |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| ok | boolean | `true` when the capability succeeded or validation passed |
| normalized | string | Normalized address with lowercase domain and preserved local part |
| local | string | Local part of a validated address |
| domain | string | Lowercased domain part of a validated address |
| redacted | string | Redacted form such as `a***@example.com` safe for logs |
| recipient_redacted | string | Redacted primary recipient stored in send and status records |
| recipient | string | Normalized primary recipient in a composed email |
| cc | array | Normalized carbon-copy addresses in composition order |
| reply_to | string or null | Normalized reply-to address when supplied |
| subject | string | Trimmed validated subject text |
| body | string | Validated body text |
| template | string or null | Template name used for composition, null for direct fields |
| byte_size | number | UTF-8 byte length of subject, blank line, and body |
| checksum | string | SHA-256 hex digest of canonical composed message fields |
| message_id | string | Deterministic provider identifier assigned to a send outcome |
| idempotency_key | string | Key supplied with the send request |
| status | string | `queued`, `failed`, or `rejected` for send; queue status for lookup |
| attempts | number | Provider attempts made for the send outcome |
| duplicate | boolean | `true` when the result was replayed from the idempotency store |
| accepted_count | number | Envelope recipient count, primary plus carbon-copy addresses |
| queue_position | number or null | 1-based queue position for queued messages, null otherwise |
| error_code | string | Stable terminal failure code stored in delivery records |
| diagnostics | array | Structured records with code, message, severity, and field |

## Capabilities

### validate_email

Validate one email address string with length, character, local-part,
domain-label, and top-level-domain checks, detect header injection characters,
normalize the domain to lowercase, preserve the local part, and return a
redacted representation plus a structured diagnostic when rejected.

### compose_email

Validate recipient, optional carbon-copy list, optional reply-to, and either
explicit subject and body fields or a registered template rendered with a
strict variable mapping. Reject mixed template and explicit fields, missing or
unknown variables, invalid subjects or bodies, duplicate envelope addresses,
and header injection before producing a checksummed `ComposedEmail`.

### send_email

Validate the idempotency key and compose the message, enforce idempotent replay
or conflict detection against the stored key map, allocate a deterministic
message id, submit to the provider with bounded retries for transient failures,
record permanent failures or exhausted retries, and return a redacted
`SendResult` with status, attempt count, and queue acceptance details.

### delivery_status

Validate a message id, look up the provider delivery record, compute the live
queue position for queued messages, and return status, redacted recipient,
attempt count, terminal error code, and structured diagnostics. Unknown or
malformed identifiers return `NOT_FOUND` or `INVALID_MESSAGE_ID`.

## Tool Contract

| Field | Value | Description |
|-------|-------|-------------|
| signature | `validate_email(tool, address) -> EmailValidation` | Pure address validation |
| signature | `compose_email(tool, recipient, *, template=None, variables=None, subject=None, body=None, cc=None, reply_to=None) -> ComposedEmail` | Deterministic composition |
| signature | `send_email(tool, recipient, idempotency_key, **fields) -> SendResult` | Idempotent provider send with composed fields and attempt budget |
| signature | `delivery_status(tool, message_id) -> DeliveryStatusResult` | Deterministic queue lookup |
| side effects | In-memory provider queue only | No SMTP, socket, HTTP, filesystem, clock, or randomness |
| idempotent | Per idempotency key | Same key and fingerprint replay the stored result with `duplicate=True` |
| conflict | Same key, different payload | Returns `IDEMPOTENCY_CONFLICT` without allocating or enqueueing |
| retries | Transient provider failures only | Bounded by `max_attempts` with deterministic failure counters |
| redaction | Recipient addresses | Results and delivery records never expose full recipient addresses |
| failure style | Result diagnostics | Capability calls return `ok=False` with stable codes, no partial queue effects |

### Permissions

The module declares `filesystem: read` in frontmatter but performs no host
filesystem, network, SMTP, DNS, clock, or environment access. All message
content, templates, queue records, and failure counters live in Python objects
for the lifetime of the process. Standard library imports are limited to
`dataclasses`, `hashlib`, `math`, and `re`.

### Security

- Recipient, carbon-copy, and reply-to addresses reject whitespace, control
  characters, carriage returns, line feeds, NUL, and non-string values before
  any header can be constructed, preventing header injection.
- Subjects reject all control characters including carriage return and line
  feed; bodies reject NUL, carriage return, and control characters other than
  newline and tab, and require non-whitespace content.
- Templates allow only registered names, a bounded marker syntax with valid
  identifier variables, and one-pass substitution from validated scalars; text
  inserted from variables is never recursively interpreted as a template.
- Template variable values are type-checked and bounded; unknown variables,
  missing variables, container values, non-finite floats, and oversized
  strings return structured diagnostics before composition completes.
- Message ids and idempotency keys are pattern checked; idempotency conflicts
  never mutate the provider queue and never reuse an existing message id.
- Provider queue capacity is bounded, transient failure counters are finite and
  deterministic, and permanent failures are never retried.
- Results, diagnostics, and delivery records expose only redacted recipient
  addresses in the `local-first-character + *** + @ + domain` form; message
  bodies are never included in diagnostic messages or delivery records.
- Message content is fingerprinted with SHA-256 and exposed only as a digest
  in `ComposedEmail`; no secret, credential, or environment value is read.

## Rules

- Addresses must be strings of at most 254 characters with exactly one `@`;
  any whitespace or control character returns `HEADER_INJECTION` or
  `INVALID_ADDRESS` before splitting.
- Local parts are 1 to 64 ASCII characters using letters, digits, dots, and
  common RFC-style symbols, must not start or end with a dot, and must not
  contain consecutive dots; local case is preserved in the normalized address.
- Domains are lowercased and must contain at least one dot, at most 253
  characters, labels of 1 to 63 alphanumeric or hyphen characters that do not
  start or end with a hyphen, and a final alphabetic label of 2 to 63 letters.
- Redaction keeps the first local character and the domain, replacing the rest
  of the local part with `***`; email strings without a usable local part
  redact to `***` or `***@domain` deterministically.
- Subjects are strings of 1 to 200 characters after trimming, contain no
  control characters, and must not be blank. Bodies are strings of 1 to 20,000
  characters, allow newline and tab only, reject NUL and carriage return, and
  must contain at least one non-whitespace character.
- `cc` accepts a list or tuple of up to 10 address strings; duplicates of the
  primary recipient or within `cc` return `DUPLICATE_RECIPIENT`. `reply_to`
  accepts one optional address.
- `compose_email` requires either `template` with optional `variables`, or
  explicit `subject` and `body`, never both; mixing them returns
  `INVALID_ARGUMENT`, and variables supplied without a template also return
  `INVALID_ARGUMENT`.
- Template names match `[a-z][a-z0-9_-]{0,31}`; templates are validated for
  balanced markers, valid variable identifiers, printable subject template,
  bounded body template, and at most 16 unique variables. Unknown templates
  return `TEMPLATE_NOT_FOUND`.
- Template variables must be a mapping when supplied; every variable used by
  the template is required (`MISSING_VARIABLE`), unknown keys return
  `UNKNOWN_VARIABLE`, accepted scalar types are `str`, `int`, finite `float`,
  and `bool` with `true`/`false` rendering, and strings are capped at 1,000
  characters.
- `ComposedEmail.checksum` is the SHA-256 of the canonical fields recipient,
  comma-joined cc list, reply-to or empty, subject, and body separated by unit
  separator characters; `byte_size` counts UTF-8 bytes of subject, two
  newlines, and body.
- `idempotency_key` is required and must match
  `[A-Za-z0-9][A-Za-z0-9._:-]{0,127}`; malformed keys return
  `INVALID_IDEMPOTENCY_KEY` without composing or allocating an id.
- Validation errors from compose are returned as `status=rejected` with zero
  attempts and are not stored in the idempotency map; once a send reaches the
  provider, its terminal queued or failed result is stored with the composed
  fingerprint.
- Replaying a key with an equal fingerprint returns the stored result with
  `duplicate=True`, the same message id, status, attempts, and queue state, and
  performs no provider submission. Replaying a key with a different fingerprint
  returns `IDEMPOTENCY_CONFLICT` with no side effects.
- `max_attempts` is an integer from 1 to 5, defaulting to the tool default of
  3; values outside bounds or booleans return `INVALID_ARGUMENT` without
  affecting the queue or idempotency store.
- The provider is an `InMemoryEmailProvider` created with queue capacity 1 to
  10,000, deterministic positive transient failure counts keyed by full
  address or domain, and blocked domain or recipient sets. Full address
  failure counters take precedence over domain counters.
- For each provider submission, transients consume one failure count and return
  `transient_failure` with `PROVIDER_UNAVAILABLE`; the tool retries until
  `max_attempts` is reached, then records a failed delivery with
  `RETRIES_EXHAUSTED`. Blocked recipients, queue overflow, and duplicate
  message ids return permanent failures without retry.
- Provider message ids are allocated sequentially as `msg-` plus at least six
  zero-padded digits; delivery status requires this pattern and returns
  `INVALID_MESSAGE_ID` or `NOT_FOUND` appropriately.
- The provider queue is bounded and ordered; `queue_position` is 1-based for
  queued records and null for failed records. Delivery records are immutable
  frozen dataclasses.
- Constructor configuration and template validation errors raise `ValueError`
  or `TypeError`; capability calls return diagnostic result records and only
  raise `TypeError` for a non-`EmailSendTool` target.

## Workflow

```mermaid
flowchart TD
    A[send_email called] --> B{validate idempotency key}
    B -->|invalid| E1[return INVALID_IDEMPOTENCY_KEY]
    B -->|ok| C[compose recipient cc reply-to subject body]
    C -->|validation or template error| E2[return rejected with diagnostics]
    C -->|ok| D{fingerprint in idempotency store}
    D -->|same fingerprint| E3[return stored result duplicate true]
    D -->|different fingerprint| E4[return IDEMPOTENCY_CONFLICT]
    D -->|absent| F{validate max_attempts}
    F -->|invalid| E5[return INVALID_ARGUMENT]
    F -->|ok| G[allocate sequential message id]
    G --> H[provider submit attempt]
    H --> I{accepted}
    I -->|yes| J[record queued store result return ok]
    I -->|permanent failure| K[record failed store result return failed]
    I -->|transient failure| L{attempt under max_attempts}
    L -->|yes| H
    L -->|no| M[record RETRIES_EXHAUSTED store failed return failed]
    N[delivery_status message_id] --> O{valid id and record exists}
    O -->|no| E6[return INVALID_MESSAGE_ID or NOT_FOUND]
    O -->|yes| P[compute queue position and return status record]
```

## Python

```python
"""Deterministic offline email validation, composition, queue send, and status tool."""
from __future__ import annotations

import hashlib
import math
import re
from dataclasses import dataclass, replace
from typing import Any, Mapping, Sequence

__all__ = [
    "ComposedEmail", "DeliveryRecord", "DeliveryStatusResult", "Diagnostic",
    "EmailMessage", "EmailSendTool", "EmailTemplate", "EmailValidation",
    "InMemoryEmailProvider", "ProviderReceipt", "SendResult", "compose_email",
    "default_templates", "delivery_status", "redact_email", "send_email",
    "validate_email",
]

LOCAL_RE = re.compile(r"^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+$")
LABEL_RE = re.compile(r"^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$")
TLD_RE = re.compile(r"^[A-Za-z]{2,63}$")
TEMPLATE_NAME_RE = re.compile(r"^[a-z][a-z0-9_-]{0,31}$")
MARKER_RE = re.compile(r"\{\{\s*([A-Za-z_][A-Za-z0-9_]*)\s*\}\}")
IDEMPOTENCY_KEY_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$")
MESSAGE_ID_RE = re.compile(r"^msg-\d{6,}$")
MAX_ADDRESS_LENGTH = 254
MAX_LOCAL_LENGTH = 64
MAX_DOMAIN_LENGTH = 253
MAX_SUBJECT_LENGTH = 200
MAX_BODY_LENGTH = 20_000
MAX_CC = 10
MAX_ATTEMPTS = 5
MAX_VARIABLE_VALUE_LENGTH = 1_000
MAX_TEMPLATE_VARIABLES = 16
MAX_TEMPLATES = 32
MAX_QUEUE_SIZE = 10_000
MAX_DESCRIPTION_LENGTH = 200


@dataclass(frozen=True)
class Diagnostic:
    """Structured diagnostic record attached to capability results."""

    code: str
    message: str
    severity: str = "error"
    field: str = ""

    def as_dict(self) -> dict[str, Any]:
        return {
            "code": self.code, "message": self.message,
            "severity": self.severity, "field": self.field,
        }


def _is_int(value: Any) -> bool:
    return isinstance(value, int) and not isinstance(value, bool)


def _has_control(text: str, allow_newline_tab: bool = False) -> bool:
    for ch in text:
        if allow_newline_tab and ch in "\n\t":
            continue
        if ord(ch) < 32 or ord(ch) == 127:
            return True
    return False


def redact_email(address: str) -> str:
    """Return a deterministic redacted form of an email address."""
    if not isinstance(address, str) or "@" not in address:
        return "***"
    local, domain = address.rsplit("@", 1)
    domain = domain.lower()
    if not local:
        return f"***@{domain}" if domain else "***"
    return f"{local[0]}***@{domain}"


def _validate_address(address: Any, field: str = "address") -> tuple[EmailValidation, str, str, str]:
    raw = address if isinstance(address, str) else str(address)
    if not isinstance(address, str):
        diagnostic = Diagnostic("INVALID_ADDRESS", "email address must be a string", field=field)
        return EmailValidation(False, raw, diagnostics=(diagnostic,)), "", "", ""
    if not address or len(address) > MAX_ADDRESS_LENGTH:
        code = "ADDRESS_TOO_LONG" if len(address) > MAX_ADDRESS_LENGTH else "INVALID_ADDRESS"
        diagnostic = Diagnostic(code, "email address length is invalid", field=field)
        return EmailValidation(False, address, diagnostics=(diagnostic,)), "", "", ""
    if any(ord(ch) < 32 or ord(ch) == 127 for ch in address):
        diagnostic = Diagnostic("HEADER_INJECTION",
                                "email address contains control characters", field=field)
        return EmailValidation(False, address, diagnostics=(diagnostic,)), "", "", ""
    if any(ch.isspace() for ch in address):
        diagnostic = Diagnostic("INVALID_ADDRESS",
                                "email address must not contain whitespace", field=field)
        return EmailValidation(False, address, diagnostics=(diagnostic,)), "", "", ""
    if address.count("@") != 1:
        diagnostic = Diagnostic("INVALID_ADDRESS",
                                "email address must contain exactly one at sign",
                                field=field)
        return EmailValidation(False, address, diagnostics=(diagnostic,)), "", "", ""
    local, domain = address.split("@", 1)
    if not local or len(local) > MAX_LOCAL_LENGTH or local.startswith(".") \
            or local.endswith(".") or ".." in local or not LOCAL_RE.match(local):
        diagnostic = Diagnostic("INVALID_ADDRESS", "email local part is malformed",
                                field=field)
        return EmailValidation(False, address, diagnostics=(diagnostic,)), "", "", ""
    domain = domain.lower()
    if not domain or len(domain) > MAX_DOMAIN_LENGTH or "." not in domain \
            or domain.startswith(".") or domain.endswith(".") or ".." in domain:
        diagnostic = Diagnostic("INVALID_ADDRESS", "email domain is malformed", field=field)
        return EmailValidation(False, address, diagnostics=(diagnostic,)), "", "", ""
    labels = domain.split(".")
    if len(labels) < 2 or not all(LABEL_RE.match(label) for label in labels):
        diagnostic = Diagnostic("INVALID_ADDRESS", "email domain label is malformed",
                                field=field)
        return EmailValidation(False, address, diagnostics=(diagnostic,)), "", "", ""
    if not TLD_RE.match(labels[-1]):
        diagnostic = Diagnostic("INVALID_ADDRESS", "email top-level domain is malformed",
                                field=field)
        return EmailValidation(False, address, diagnostics=(diagnostic,)), "", "", ""
    normalized = f"{local}@{domain}"
    redacted = redact_email(normalized)
    return EmailValidation(True, address, normalized, local, domain, redacted), \
        normalized, local, domain


@dataclass(frozen=True)
class EmailValidation:
    """Result of validating one email address."""

    ok: bool
    input: str = ""
    normalized: str = ""
    local: str = ""
    domain: str = ""
    redacted: str = ""
    diagnostics: tuple[Diagnostic, ...] = ()


@dataclass(frozen=True)
class EmailTemplate:
    """Registered subject and body template with derived variable names."""

    name: str
    subject_template: str
    body_template: str
    description: str = ""
    variables: tuple[str, ...] = ()


def default_templates() -> tuple[EmailTemplate, ...]:
    """Return fresh built-in templates validated by `_validate_template`."""
    raw = (
        EmailTemplate(
            "welcome", "Welcome, {{ name }}",
            "Hello {{ name }},\n\nYour workspace is ready. Continue at "
            "{{ action_url }}\n\nRegards,\nThe team",
            "Account welcome message with name and action URL"),
        EmailTemplate(
            "notification", "{{ title }}",
            "Hello {{ name }},\n\n{{ message }}\n\nRegards,\n{{ sender }}",
            "Generic notification with title, message, and sender"),
        EmailTemplate(
            "password_reset", "Reset your password",
            "Hello {{ name }},\n\nUse this code to reset your password: "
            "{{ code }}\n\nIf you did not request this, ignore this message.",
            "Password reset instructions with one-time code"),
    )
    return tuple(_validate_template(template) for template in raw)


def _validate_template(template: Any) -> EmailTemplate:
    if not isinstance(template, EmailTemplate):
        raise TypeError("template must be an EmailTemplate")
    if not isinstance(template.name, str) or not TEMPLATE_NAME_RE.match(template.name):
        raise ValueError(f"invalid template name {template.name!r}")
    if not isinstance(template.description, str) \
            or len(template.description) > MAX_DESCRIPTION_LENGTH \
            or _has_control(template.description):
        raise ValueError("template description must be bounded printable text")
    subject_template = template.subject_template
    body_template = template.body_template
    if not isinstance(subject_template, str) or not subject_template.strip() \
            or len(subject_template) > MAX_SUBJECT_LENGTH + 128 \
            or _has_control(subject_template):
        raise ValueError("subject template is malformed")
    if not isinstance(body_template, str) or not body_template.strip() \
            or len(body_template) > MAX_BODY_LENGTH \
            or "\x00" in body_template or _has_control(body_template, True):
        raise ValueError("body template is malformed")
    subject_names = _template_variables(subject_template)
    body_names = _template_variables(body_template)
    variables = tuple(dict.fromkeys(subject_names + body_names))
    if len(variables) > MAX_TEMPLATE_VARIABLES:
        raise ValueError(f"template uses more than {MAX_TEMPLATE_VARIABLES} variables")
    return EmailTemplate(template.name, subject_template, body_template,
                         template.description, variables)


def _template_variables(text: str) -> list[str]:
    leftover = MARKER_RE.sub("", text)
    if "{{" in leftover or "}}" in leftover:
        raise ValueError("template contains an unbalanced or malformed variable marker")
    return list(dict.fromkeys(MARKER_RE.findall(text)))


@dataclass(frozen=True)
class ComposedEmail:
    """Validated message ready for sending or inspection."""

    ok: bool
    recipient: str = ""
    recipient_redacted: str = ""
    cc: tuple[str, ...] = ()
    reply_to: str | None = None
    subject: str = ""
    body: str = ""
    template: str | None = None
    byte_size: int = 0
    checksum: str = ""
    diagnostics: tuple[Diagnostic, ...] = ()


def _validate_subject(value: Any) -> tuple[str | None, Diagnostic | None]:
    if not isinstance(value, str):
        return None, Diagnostic("INVALID_SUBJECT", "subject must be a string",
                                field="subject")
    if _has_control(value):
        return None, Diagnostic("HEADER_INJECTION",
                                "subject must not contain control characters",
                                field="subject")
    if len(value) > MAX_SUBJECT_LENGTH:
        return None, Diagnostic("INVALID_SUBJECT",
                                f"subject exceeds {MAX_SUBJECT_LENGTH} characters",
                                field="subject")
    normalized = value.strip()
    if not normalized:
        return None, Diagnostic("INVALID_SUBJECT", "subject must not be blank",
                                field="subject")
    return normalized, None


def _validate_body(value: Any) -> tuple[str | None, Diagnostic | None]:
    if not isinstance(value, str):
        return None, Diagnostic("INVALID_BODY", "body must be a string", field="body")
    if not 1 <= len(value) <= MAX_BODY_LENGTH:
        return None, Diagnostic("INVALID_BODY",
                                f"body must be 1 to {MAX_BODY_LENGTH} characters",
                                field="body")
    if "\x00" in value or _has_control(value, True):
        return None, Diagnostic("INVALID_BODY",
                                "body contains forbidden control characters",
                                field="body")
    if not value.strip():
        return None, Diagnostic("INVALID_BODY", "body must not be blank", field="body")
    return value, None


def _stringify_variable(name: str, value: Any) -> tuple[str | None, Diagnostic | None]:
    if isinstance(value, bool):
        return ("true" if value else "false"), None
    if isinstance(value, str):
        if len(value) > MAX_VARIABLE_VALUE_LENGTH:
            return None, Diagnostic(
                "INVALID_VARIABLES",
                f"variable '{name}' exceeds {MAX_VARIABLE_VALUE_LENGTH} characters",
                field="variables")
        return value, None
    if isinstance(value, int):
        return str(value), None
    if isinstance(value, float):
        if not math.isfinite(value):
            return None, Diagnostic("INVALID_VARIABLES",
                                    f"variable '{name}' must be finite",
                                    field="variables")
        return str(value), None
    return None, Diagnostic("INVALID_VARIABLES",
                            f"variable '{name}' has an unsupported value type",
                            field="variables")


class InMemoryEmailProvider:
    """Deterministic bounded queue provider with scripted failure counters."""

    def __init__(self, max_queue_size: int = 1_000, *,
                 transient_failures: Mapping[str, int] | None = None,
                 blocked_domains: Sequence[str] = (),
                 blocked_recipients: Sequence[str] = ()) -> None:
        if not _is_int(max_queue_size) or not 1 <= max_queue_size <= MAX_QUEUE_SIZE:
            raise ValueError(f"max_queue_size must be between 1 and {MAX_QUEUE_SIZE}")
        self.max_queue_size = max_queue_size
        self._transient: dict[str, int] = {}
        if transient_failures is not None:
            if not isinstance(transient_failures, Mapping):
                raise TypeError("transient_failures must be a mapping")
            for key, count in transient_failures.items():
                if not isinstance(key, str) or not key.strip():
                    raise ValueError("transient failure keys must be non-empty strings")
                if not _is_int(count) or count < 0:
                    raise ValueError("transient failure counts must be non-negative integers")
                if count > 0:
                    self._transient[key.strip().lower()] = count
        if isinstance(blocked_domains, (str, bytes)) or not isinstance(blocked_domains, Sequence):
            raise TypeError("blocked_domains must be a sequence of domain strings")
        if isinstance(blocked_recipients, (str, bytes)) \
                or not isinstance(blocked_recipients, Sequence):
            raise TypeError("blocked_recipients must be a sequence of address strings")
        blocked_domain_values: set[str] = set()
        for item in blocked_domains:
            if not isinstance(item, str) or not item.strip():
                raise ValueError("blocked_domains entries must be non-empty strings")
            blocked_domain_values.add(item.strip().lower().rstrip("."))
        self._blocked_domains = blocked_domain_values
        blocked_recipient_values: set[str] = set()
        for item in blocked_recipients:
            if not isinstance(item, str) or not item.strip():
                raise ValueError("blocked_recipients entries must be non-empty strings")
            validation, normalized, _, _ = _validate_address(item.strip(), "blocked_recipients")
            if not validation.ok:
                raise ValueError("blocked_recipients entries must be valid addresses")
            blocked_recipient_values.add(normalized.lower())
        self._blocked_recipients = blocked_recipient_values
        self._records: dict[str, DeliveryRecord] = {}
        self._queue: list[str] = []
        self._sequence = 0
        self.attempts_received = 0

    @property
    def queue_size(self) -> int:
        """Current number of queued messages."""
        return len(self._queue)

    def allocate_message_id(self) -> str:
        """Allocate the next deterministic sequential message identifier."""
        self._sequence += 1
        return f"msg-{self._sequence:06d}"

    def submit(self, message: EmailMessage, attempt: int) -> ProviderReceipt:
        """Deterministically accept, transiently fail, or permanently fail a message."""
        if not isinstance(message, EmailMessage):
            raise TypeError("message must be an EmailMessage")
        if not _is_int(attempt) or attempt < 1:
            raise ValueError("attempt must be a positive integer")
        self.attempts_received += 1
        full_key = message.recipient.lower()
        domain = full_key.rsplit("@", 1)[-1]
        if self._transient.get(full_key, 0) > 0:
            self._transient[full_key] -= 1
            return ProviderReceipt(False, "transient_failure", "PROVIDER_UNAVAILABLE")
        if self._transient.get(domain, 0) > 0:
            self._transient[domain] -= 1
            return ProviderReceipt(False, "transient_failure", "PROVIDER_UNAVAILABLE")
        if full_key in self._blocked_recipients or domain in self._blocked_domains:
            return ProviderReceipt(False, "permanent_failure", "RECIPIENT_BLOCKED")
        if message.message_id in self._records:
            return ProviderReceipt(False, "permanent_failure", "DUPLICATE_MESSAGE_ID")
        if len(self._queue) >= self.max_queue_size:
            return ProviderReceipt(False, "permanent_failure", "QUEUE_FULL")
        self._queue.append(message.message_id)
        position = len(self._queue)
        self._records[message.message_id] = DeliveryRecord(
            message.message_id, redact_email(message.recipient), "queued",
            attempt, "", position)
        return ProviderReceipt(True, "queued", "")

    def record_failure(self, message_id: str, recipient_redacted: str,
                       attempts: int, error_code: str) -> None:
        """Store a terminal failed delivery record if none exists yet."""
        if message_id in self._records:
            return
        self._records[message_id] = DeliveryRecord(
            message_id, recipient_redacted, "failed", attempts, error_code, None)

    def delivery_record(self, message_id: str) -> DeliveryRecord | None:
        """Return the immutable stored delivery record for an id, if any."""
        return self._records.get(message_id)

    def queue_position(self, message_id: str) -> int | None:
        """Return the current 1-based queue position or None when not queued."""
        try:
            return self._queue.index(message_id) + 1
        except ValueError:
            return None


@dataclass(frozen=True)
class EmailMessage:
    """Provider-facing immutable message envelope."""

    message_id: str
    recipient: str
    cc: tuple[str, ...]
    reply_to: str | None
    subject: str
    body: str
    idempotency_key: str


@dataclass(frozen=True)
class ProviderReceipt:
    """Deterministic result of one provider submission attempt."""

    accepted: bool
    status: str
    error_code: str = ""


@dataclass(frozen=True)
class DeliveryRecord:
    """Stored delivery outcome with redacted recipient only."""

    message_id: str
    recipient_redacted: str
    status: str
    attempts: int
    error_code: str = ""
    queue_position: int | None = None


@dataclass(frozen=True)
class SendResult:
    """Result of an idempotent send request."""

    ok: bool
    message_id: str = ""
    idempotency_key: str = ""
    status: str = "rejected"
    attempts: int = 0
    duplicate: bool = False
    redacted_recipient: str = ""
    accepted_count: int = 0
    diagnostics: tuple[Diagnostic, ...] = ()


@dataclass(frozen=True)
class DeliveryStatusResult:
    """Result of looking up one message delivery record."""

    ok: bool
    message_id: str = ""
    status: str = ""
    recipient_redacted: str = ""
    attempts: int = 0
    queue_position: int | None = None
    error_code: str = ""
    diagnostics: tuple[Diagnostic, ...] = ()


class EmailSendTool:
    """Deterministic offline email capability facade."""

    def __init__(self, provider: InMemoryEmailProvider | None = None, *,
                 templates: Mapping[str, EmailTemplate] | None = None,
                 default_max_attempts: int = 3) -> None:
        if provider is None:
            provider = InMemoryEmailProvider()
        if not isinstance(provider, InMemoryEmailProvider):
            raise TypeError("provider must be an InMemoryEmailProvider")
        if not _is_int(default_max_attempts) or not 1 <= default_max_attempts <= MAX_ATTEMPTS:
            raise ValueError(f"default_max_attempts must be between 1 and {MAX_ATTEMPTS}")
        registry: dict[str, EmailTemplate] = {
            template.name: template for template in default_templates()
        }
        if templates is not None:
            if not isinstance(templates, Mapping):
                raise TypeError("templates must be a mapping of name to EmailTemplate")
            for name, template in templates.items():
                if not isinstance(name, str) or not TEMPLATE_NAME_RE.match(name):
                    raise ValueError(f"invalid template key {name!r}")
                if not isinstance(template, EmailTemplate) or template.name != name:
                    raise ValueError(f"template mapping key and name must match for {name!r}")
                registry[name] = _validate_template(template)
        if len(registry) > MAX_TEMPLATES:
            raise ValueError(f"at most {MAX_TEMPLATES} templates are allowed")
        self.provider = provider
        self.templates = registry
        self.default_max_attempts = default_max_attempts
        self._idempotency: dict[str, tuple[str, SendResult]] = {}

    def validate_email(self, address: str) -> EmailValidation:
        """Validate and normalize one email address."""
        validation, _, _, _ = _validate_address(address, "address")
        return validation

    def _validate_cc(self, recipient: str, cc: Any) -> tuple[tuple[str, ...] | None, Diagnostic | None]:
        if cc is None:
            return (), None
        if isinstance(cc, (str, bytes)) or not isinstance(cc, Sequence):
            return None, Diagnostic("INVALID_CC", "cc must be a list or tuple of addresses",
                                    field="cc")
        if len(cc) > MAX_CC:
            return None, Diagnostic("INVALID_CC", f"at most {MAX_CC} cc addresses allowed",
                                    field="cc")
        normalized: list[str] = []
        seen = {recipient.lower()}
        for item in cc:
            validation, address, _, _ = _validate_address(item, "cc")
            if not validation.ok:
                base = validation.diagnostics[0]
                return None, Diagnostic(base.code, base.message, base.severity, "cc")
            if address.lower() in seen:
                return None, Diagnostic("DUPLICATE_RECIPIENT",
                                        "duplicate address across recipient and cc",
                                        field="cc")
            seen.add(address.lower())
            normalized.append(address)
        return tuple(normalized), None

    def _render_template(self, template_name: Any, variables: Any) -> tuple[tuple[str, str] | None, list[Diagnostic]]:
        if not isinstance(template_name, str) or not TEMPLATE_NAME_RE.match(template_name):
            return None, [Diagnostic("INVALID_ARGUMENT", "template name is malformed",
                                     field="template")]
        template = self.templates.get(template_name)
        if template is None:
            return None, [Diagnostic("TEMPLATE_NOT_FOUND",
                                     f"template '{template_name}' is not registered",
                                     field="template")]
        if variables is None:
            supplied: Mapping[str, Any] = {}
        elif not isinstance(variables, Mapping):
            return None, [Diagnostic("INVALID_VARIABLES",
                                     "variables must be a mapping", field="variables")]
        else:
            supplied = variables
        keys = set(supplied)
        for key in keys:
            if not isinstance(key, str):
                return None, [Diagnostic("INVALID_VARIABLES",
                                         "variable names must be strings",
                                         field="variables")]
        unknown = sorted(keys - set(template.variables))
        if unknown:
            return None, [Diagnostic("UNKNOWN_VARIABLE",
                                     f"unknown template variable '{unknown[0]}'",
                                     field="variables")]
        missing = [name for name in template.variables if name not in supplied]
        if missing:
            return None, [Diagnostic("MISSING_VARIABLE",
                                     f"missing template variable '{missing[0]}'",
                                     field="variables")]
        rendered_values: dict[str, str] = {}
        for name in template.variables:
            text, diagnostic = _stringify_variable(name, supplied[name])
            if diagnostic is not None:
                return None, [diagnostic]
            assert text is not None
            rendered_values[name] = text
        subject_text = MARKER_RE.sub(lambda m: rendered_values[m.group(1)],
                                     template.subject_template)
        body_text = MARKER_RE.sub(lambda m: rendered_values[m.group(1)],
                                  template.body_template)
        subject, subject_diag = _validate_subject(subject_text)
        if subject_diag is not None:
            return None, [subject_diag]
        body, body_diag = _validate_body(body_text)
        if body_diag is not None:
            return None, [body_diag]
        assert subject is not None and body is not None
        return (subject, body), []

    def compose_email(self, recipient: str, *, template: str | None = None,
                      variables: Any = None, subject: str | None = None,
                      body: str | None = None, cc: Any = None,
                      reply_to: str | None = None) -> ComposedEmail:
        """Validate fields or render a template into a checksummed email."""
        validation, normalized, _, _ = _validate_address(recipient, "recipient")
        if not validation.ok:
            return ComposedEmail(False, diagnostics=validation.diagnostics)
        cc_values, cc_diag = self._validate_cc(normalized, cc)
        if cc_diag is not None:
            return ComposedEmail(False, recipient=normalized, diagnostics=(cc_diag,))
        assert cc_values is not None
        reply_to_value: str | None = None
        if reply_to is not None:
            reply_validation, normalized_reply, _, _ = _validate_address(reply_to, "reply_to")
            if not reply_validation.ok:
                base = reply_validation.diagnostics[0]
                return ComposedEmail(False, recipient=normalized, diagnostics=(
                    Diagnostic(base.code, base.message, base.severity, "reply_to"),))
            reply_to_value = normalized_reply
        if template is not None:
            if subject is not None or body is not None:
                return ComposedEmail(False, recipient=normalized, diagnostics=(Diagnostic(
                    "INVALID_ARGUMENT",
                    "subject and body cannot be combined with a template",
                    field="template"),))
            rendered, diagnostics = self._render_template(template, variables)
            if diagnostics:
                return ComposedEmail(False, recipient=normalized,
                                     diagnostics=tuple(diagnostics))
            assert rendered is not None
            subject_value, body_value = rendered
        else:
            if variables is not None:
                return ComposedEmail(False, recipient=normalized, diagnostics=(Diagnostic(
                    "INVALID_ARGUMENT", "variables require a template", field="variables"),))
            if subject is None or body is None:
                return ComposedEmail(False, recipient=normalized, diagnostics=(Diagnostic(
                    "INVALID_ARGUMENT", "subject and body are required without a template",
                    field="subject"),))
            subject_value, subject_diag = _validate_subject(subject)
            if subject_diag is not None:
                return ComposedEmail(False, recipient=normalized,
                                     diagnostics=(subject_diag,))
            body_value, body_diag = _validate_body(body)
            if body_diag is not None:
                return ComposedEmail(False, recipient=normalized,
                                     diagnostics=(body_diag,))
            assert subject_value is not None and body_value is not None
        canonical = "\x1f".join([
            normalized, ",".join(cc_values), reply_to_value or "",
            subject_value, body_value,
        ])
        checksum = hashlib.sha256(canonical.encode("utf-8")).hexdigest()
        byte_size = len((subject_value + "\n\n" + body_value).encode("utf-8"))
        return ComposedEmail(
            True, recipient=normalized, recipient_redacted=redact_email(normalized),
            cc=cc_values, reply_to=reply_to_value, subject=subject_value,
            body=body_value, template=template, byte_size=byte_size,
            checksum=checksum, diagnostics=())

    def send_email(self, recipient: str, idempotency_key: str, *,
                   subject: str | None = None, body: str | None = None,
                   template: str | None = None, variables: Any = None,
                   cc: Any = None, reply_to: str | None = None,
                   max_attempts: int | None = None) -> SendResult:
        """Compose and send once per idempotency key through the provider."""
        if not isinstance(idempotency_key, str) \
                or not IDEMPOTENCY_KEY_RE.match(idempotency_key):
            return SendResult(False, idempotency_key=str(idempotency_key), diagnostics=(
                Diagnostic("INVALID_IDEMPOTENCY_KEY", "idempotency key is malformed",
                           field="idempotency_key"),))
        key = idempotency_key
        composed = self.compose_email(recipient, template=template, variables=variables,
                                      subject=subject, body=body, cc=cc,
                                      reply_to=reply_to)
        if not composed.ok:
            return SendResult(False, idempotency_key=key, status="rejected",
                              diagnostics=composed.diagnostics)
        fingerprint = composed.checksum
        existing = self._idempotency.get(key)
        if existing is not None:
            stored_fingerprint, stored_result = existing
            if stored_fingerprint != fingerprint:
                return SendResult(False, idempotency_key=key, status="rejected",
                                  redacted_recipient=composed.recipient_redacted,
                                  diagnostics=(Diagnostic(
                                      "IDEMPOTENCY_CONFLICT",
                                      "idempotency key was already used with a different message",
                                      field="idempotency_key"),))
            return replace(stored_result, duplicate=True)
        if max_attempts is None:
            attempts_budget = self.default_max_attempts
        elif not _is_int(max_attempts) or not 1 <= max_attempts <= MAX_ATTEMPTS:
            return SendResult(False, idempotency_key=key, diagnostics=(Diagnostic(
                "INVALID_ARGUMENT",
                f"max_attempts must be between 1 and {MAX_ATTEMPTS}",
                field="max_attempts"),))
        else:
            attempts_budget = max_attempts
        message_id = self.provider.allocate_message_id()
        redacted = composed.recipient_redacted
        message = EmailMessage(message_id, composed.recipient, composed.cc,
                               composed.reply_to, composed.subject, composed.body, key)
        last_code = "PROVIDER_UNAVAILABLE"
        for attempt in range(1, attempts_budget + 1):
            receipt = self.provider.submit(message, attempt)
            if receipt.accepted:
                result = SendResult(
                    True, message_id=message_id, idempotency_key=key,
                    status="queued", attempts=attempt, duplicate=False,
                    redacted_recipient=redacted,
                    accepted_count=1 + len(composed.cc), diagnostics=())
                self._idempotency[key] = (fingerprint, result)
                return result
            if receipt.status == "permanent_failure":
                code = receipt.error_code or "PROVIDER_ERROR"
                self.provider.record_failure(message_id, redacted, attempt, code)
                result = SendResult(
                    False, message_id=message_id, idempotency_key=key,
                    status="failed", attempts=attempt, duplicate=False,
                    redacted_recipient=redacted, accepted_count=0,
                    diagnostics=(Diagnostic(code,
                                            f"provider rejected message with {code}",
                                            field="provider"),))
                self._idempotency[key] = (fingerprint, result)
                return result
            last_code = receipt.error_code or "PROVIDER_UNAVAILABLE"
        self.provider.record_failure(message_id, redacted, attempts_budget,
                                     "RETRIES_EXHAUSTED")
        result = SendResult(
            False, message_id=message_id, idempotency_key=key, status="failed",
            attempts=attempts_budget, duplicate=False, redacted_recipient=redacted,
            accepted_count=0, diagnostics=(Diagnostic(
                "RETRIES_EXHAUSTED",
                f"delivery failed after {attempts_budget} attempts ({last_code})",
                field="provider"),))
        self._idempotency[key] = (fingerprint, result)
        return result

    def delivery_status(self, message_id: str) -> DeliveryStatusResult:
        """Return deterministic queue or terminal failure status for a message id."""
        if not isinstance(message_id, str) or not MESSAGE_ID_RE.match(message_id):
            return DeliveryStatusResult(False, message_id=str(message_id), diagnostics=(
                Diagnostic("INVALID_MESSAGE_ID", "message id is malformed",
                           field="message_id"),))
        record = self.provider.delivery_record(message_id)
        if record is None:
            return DeliveryStatusResult(False, message_id=message_id, diagnostics=(
                Diagnostic("NOT_FOUND", f"message '{message_id}' has no delivery record",
                           field="message_id"),))
        position = self.provider.queue_position(message_id) \
            if record.status == "queued" else None
        return DeliveryStatusResult(
            True, message_id=message_id, status=record.status,
            recipient_redacted=record.recipient_redacted,
            attempts=record.attempts, queue_position=position,
            error_code=record.error_code, diagnostics=())


def _require_tool(tool: Any) -> EmailSendTool:
    if not isinstance(tool, EmailSendTool):
        raise TypeError("tool must be an EmailSendTool")
    return tool


def validate_email(tool: EmailSendTool, address: str) -> EmailValidation:
    """Module-level capability for address validation."""
    return _require_tool(tool).validate_email(address)


def compose_email(tool: EmailSendTool, recipient: str, *, template: str | None = None,
                  variables: Any = None, subject: str | None = None,
                  body: str | None = None, cc: Any = None,
                  reply_to: str | None = None) -> ComposedEmail:
    """Module-level capability for validated email composition."""
    return _require_tool(tool).compose_email(
        recipient, template=template, variables=variables, subject=subject,
        body=body, cc=cc, reply_to=reply_to)


def send_email(tool: EmailSendTool, recipient: str, idempotency_key: str, *,
               subject: str | None = None, body: str | None = None,
               template: str | None = None, variables: Any = None,
               cc: Any = None, reply_to: str | None = None,
               max_attempts: int | None = None) -> SendResult:
    """Module-level capability for idempotent provider sends."""
    return _require_tool(tool).send_email(
        recipient, idempotency_key, subject=subject, body=body,
        template=template, variables=variables, cc=cc, reply_to=reply_to,
        max_attempts=max_attempts)


def delivery_status(tool: EmailSendTool, message_id: str) -> DeliveryStatusResult:
    """Module-level capability for delivery record lookup."""
    return _require_tool(tool).delivery_status(message_id)
```

## Tests

### Input

```yaml
recipient: "Ada@Example.COM"
template: "welcome"
variables: {"name": "Ada", "action_url": "https://app.example.com/start"}
idempotency_key: "welcome-ada-1"
```

### Expected

```yaml
ok: true
status: queued
recipient_redacted: "A***@example.com"
```

```python
def make_email_tool(provider=None, default_max_attempts=3, templates=None):
    if provider is None:
        provider = InMemoryEmailProvider(
            max_queue_size=5,
            transient_failures={"flaky.example": 1, "down.example": 5},
            blocked_domains=["blocked.example"],
            blocked_recipients=["blocked-user@allowed.example"],
        )
    return EmailSendTool(provider, templates=templates,
                         default_max_attempts=default_max_attempts)


def test_validate_email_accepts_and_normalizes():
    tool = make_email_tool()
    result = validate_email(tool, "Ada.Lovelace@Example.COM")
    assert result.ok is True
    assert result.normalized == "Ada.Lovelace@example.com"
    assert result.local == "Ada.Lovelace"
    assert result.domain == "example.com"
    assert result.redacted == "A***@example.com"
    tagged = validate_email(tool, "a.b+tag@sub.example.co.uk")
    assert tagged.ok is True and tagged.domain == "sub.example.co.uk"
    assert validate_email(tool, "x@y.io").ok is True
    assert redact_email("ab@Example.com") == "a***@example.com"
    assert redact_email("no-at-sign") == "***"


def test_validate_email_rejects_bad_addresses():
    tool = make_email_tool()
    cases = [
        ("", "INVALID_ADDRESS"),
        ("user", "INVALID_ADDRESS"),
        ("user@", "INVALID_ADDRESS"),
        ("@example.com", "INVALID_ADDRESS"),
        ("user@localhost", "INVALID_ADDRESS"),
        ("user@example", "INVALID_ADDRESS"),
        ("user@@example.com", "INVALID_ADDRESS"),
        ("user name@example.com", "INVALID_ADDRESS"),
        ("user@example..com", "INVALID_ADDRESS"),
        ("user@-bad.example.com", "INVALID_ADDRESS"),
        ("user@example.c", "INVALID_ADDRESS"),
        (".user@example.com", "INVALID_ADDRESS"),
        ("user.@example.com", "INVALID_ADDRESS"),
        ("us..er@example.com", "INVALID_ADDRESS"),
        ("user@example.1com", "INVALID_ADDRESS"),
        ("a" * 65 + "@example.com", "INVALID_ADDRESS"),
        ("user@" + "a" * 250 + ".com", "ADDRESS_TOO_LONG"),
        ("user\r\nBcc: evil@example.com", "HEADER_INJECTION"),
        ("user\x00@example.com", "HEADER_INJECTION"),
        (123, "INVALID_ADDRESS"),
    ]
    for address, code in cases:
        result = tool.validate_email(address)
        assert result.ok is False, address
        assert result.diagnostics[0].code == code, (address, result.diagnostics[0].code)


def test_compose_template_raw_and_validation_errors():
    tool = make_email_tool()
    composed = compose_email(
        tool, "Ada@Example.COM", template="welcome",
        variables={"name": "Ada", "action_url": "https://app.example.com/start"},
        cc=["ops@example.com"], reply_to="Support@Example.org")
    assert composed.ok is True
    assert composed.recipient == "Ada@example.com"
    assert composed.recipient_redacted == "A***@example.com"
    assert composed.cc == ("ops@example.com",)
    assert composed.reply_to == "Support@example.org"
    assert composed.subject == "Welcome, Ada"
    assert "Hello Ada," in composed.body
    assert "https://app.example.com/start" in composed.body
    assert composed.template == "welcome"
    assert composed.byte_size == len((composed.subject + "\n\n" + composed.body).encode("utf-8"))
    assert len(composed.checksum) == 64
    raw = tool.compose_email("user@example.com", subject="  Hello  ", body="Plain body")
    assert raw.ok is True and raw.subject == "Hello" and raw.template is None
    assert raw.cc == () and raw.reply_to is None
    failures = [
        (dict(template="missing", variables={}), "TEMPLATE_NOT_FOUND"),
        (dict(template="welcome", variables={"name": "Ada"}), "MISSING_VARIABLE"),
        (dict(template="welcome", variables={"name": "Ada", "action_url": "x", "extra": "y"}), "UNKNOWN_VARIABLE"),
        (dict(template="welcome", variables=["not", "mapping"]), "INVALID_VARIABLES"),
        (dict(template="welcome", variables={"name": "Ada", "action_url": "x"}, subject="override"), "INVALID_ARGUMENT"),
        (dict(subject="Hi\r\nBcc: evil@example.com", body="body"), "HEADER_INJECTION"),
        (dict(subject="   ", body="body"), "INVALID_SUBJECT"),
        (dict(subject="x" * 201, body="body"), "INVALID_SUBJECT"),
        (dict(subject="Hi", body="   "), "INVALID_BODY"),
        (dict(subject="Hi", body="bad\x00body"), "INVALID_BODY"),
        (dict(subject="Hi", body="x" * 20001), "INVALID_BODY"),
        (dict(subject="Hi"), "INVALID_ARGUMENT"),
        (dict(subject="Hi", body="ok", variables={"x": "y"}), "INVALID_ARGUMENT"),
        (dict(subject="Hi", body="ok", cc=["ada@example.com"]), "DUPLICATE_RECIPIENT"),
        (dict(subject="Hi", body="ok", cc=["bad address"]), "INVALID_ADDRESS"),
        (dict(subject="Hi", body="ok", reply_to="bad@@example.com"), "INVALID_ADDRESS"),
    ]
    for kwargs, expected in failures:
        recipient = "Ada@Example.COM" if kwargs.get("cc") == ["ada@example.com"] else "ada@example.com"
        result = tool.compose_email(recipient, **kwargs)
        assert result.ok is False, kwargs
        if expected is not None:
            assert result.diagnostics[0].code == expected, (kwargs, result.diagnostics[0].code)
    numeric = tool.compose_email("a@example.com", template="welcome",
                                 variables={"name": 42, "action_url": "u", "extra": "x"})
    assert numeric.diagnostics[0].code == "UNKNOWN_VARIABLE"
    numbered = tool.compose_email("a@example.com", template="notification",
                                  variables={"title": 42, "name": "Ada",
                                             "message": True, "sender": 0.5})
    assert numbered.ok is True and numbered.subject == "42"
    assert "true" in numbered.body and "0.5" in numbered.body
    bad_cc = tool.compose_email("a@example.com", subject="Hi", body="Body",
                                cc=["x@example.com"] * 2)
    assert bad_cc.diagnostics[0].code == "DUPLICATE_RECIPIENT"
    too_many_cc = tool.compose_email("a@example.com", subject="Hi", body="Body",
                                     cc=[f"u{i}@example.com" for i in range(11)])
    assert too_many_cc.diagnostics[0].code == "INVALID_CC"


def test_send_email_queue_idempotency_and_conflict():
    provider = InMemoryEmailProvider(max_queue_size=5)
    tool = EmailSendTool(provider, default_max_attempts=3)
    variables = {"name": "Ada", "action_url": "https://app.example.com/start"}
    sent = send_email(tool, "Ada@Example.COM", "welcome-1", template="welcome",
                      variables=variables)
    assert sent.ok is True
    assert sent.status == "queued"
    assert sent.message_id == "msg-000001"
    assert sent.attempts == 1 and sent.duplicate is False
    assert sent.idempotency_key == "welcome-1"
    assert sent.redacted_recipient == "A***@example.com"
    assert sent.accepted_count == 1
    assert provider.queue_size == 1
    replay = send_email(tool, "Ada@Example.COM", "welcome-1", template="welcome",
                        variables=variables)
    assert replay.duplicate is True
    assert replay.ok is True and replay.message_id == sent.message_id
    assert replay.status == "queued" and replay.attempts == 1
    assert provider.queue_size == 1 and provider.attempts_received == 1
    conflict = send_email(tool, "Ada@Example.COM", "welcome-1", template="welcome",
                          variables={"name": "Grace", "action_url": "https://x.example.com"})
    assert conflict.ok is False and conflict.status == "rejected"
    assert conflict.diagnostics[0].code == "IDEMPOTENCY_CONFLICT"
    assert provider.queue_size == 1 and provider.attempts_received == 1
    with_cc = send_email(tool, "ada@example.com", "plain-2", subject="Status",
                         body="All systems nominal", cc=["ops@example.com"],
                         reply_to="support@example.org")
    assert with_cc.ok is True and with_cc.message_id == "msg-000002"
    assert with_cc.accepted_count == 2 and provider.queue_size == 2
    status = delivery_status(tool, sent.message_id)
    assert status.ok is True and status.status == "queued"
    assert status.queue_position == 1 and status.attempts == 1
    assert status.recipient_redacted == "A***@example.com"
    assert status.error_code == ""
    status2 = delivery_status(tool, with_cc.message_id)
    assert status2.queue_position == 2 and status2.recipient_redacted == "a***@example.com"
    for bad_key in ("", " bad key", "key with space", "x" * 129, "!bad"):
        result = send_email(tool, "ada@example.com", bad_key, subject="Hi", body="Body")
        assert result.ok is False
        assert result.diagnostics[0].code == "INVALID_IDEMPOTENCY_KEY"
    invalid_recipient = send_email(tool, "bad@@example.com", "key-3",
                                   subject="Hi", body="Body")
    assert invalid_recipient.ok is False and invalid_recipient.status == "rejected"
    assert invalid_recipient.message_id == ""
    assert invalid_recipient.diagnostics[0].code == "INVALID_ADDRESS"
    assert provider.queue_size == 2
    assert provider.attempts_received == 2


def test_send_retries_transients_and_exhausts_budget():
    provider = InMemoryEmailProvider(transient_failures={"flaky.example": 1})
    tool = EmailSendTool(provider, default_max_attempts=3)
    result = send_email(tool, "user@flaky.example", "flaky-1", subject="Retry",
                        body="Transient test")
    assert result.ok is True and result.status == "queued"
    assert result.attempts == 2 and result.message_id == "msg-000001"
    assert provider.attempts_received == 2 and provider.queue_size == 1
    status = delivery_status(tool, result.message_id)
    assert status.ok is True and status.attempts == 2 and status.status == "queued"
    down_provider = InMemoryEmailProvider(transient_failures={"down.example": 5})
    down_tool = EmailSendTool(down_provider, default_max_attempts=3)
    failed = send_email(down_tool, "user@down.example", "down-1", subject="Down",
                        body="Will fail", max_attempts=2)
    assert failed.ok is False and failed.status == "failed"
    assert failed.attempts == 2 and failed.accepted_count == 0
    assert failed.diagnostics[0].code == "RETRIES_EXHAUSTED"
    assert down_provider.attempts_received == 2 and down_provider.queue_size == 0
    failed_status = delivery_status(down_tool, failed.message_id)
    assert failed_status.ok is True and failed_status.status == "failed"
    assert failed_status.attempts == 2 and failed_status.queue_position is None
    assert failed_status.error_code == "RETRIES_EXHAUSTED"
    assert failed_status.recipient_redacted == "u***@down.example"
    replay_failed = send_email(down_tool, "user@down.example", "down-1",
                               subject="Down", body="Will fail", max_attempts=2)
    assert replay_failed.duplicate is True and replay_failed.status == "failed"
    assert down_provider.attempts_received == 2
    for bad_attempts in (0, 6, True, "3"):
        bad = send_email(down_tool, "user@down.example", "fresh-" + str(bad_attempts),
                         subject="Down", body="Body", max_attempts=bad_attempts)
        assert bad.ok is False and bad.diagnostics[0].code == "INVALID_ARGUMENT"
    assert down_provider.attempts_received == 2


def test_permanent_failures_queue_capacity_and_delivery_status_errors():
    provider = InMemoryEmailProvider(max_queue_size=1, blocked_domains=["blocked.example"],
                                     blocked_recipients=["blocked-user@allowed.example"])
    tool = EmailSendTool(provider)
    blocked = send_email(tool, "user@blocked.example", "blocked-1", subject="Hi", body="Body")
    assert blocked.ok is False and blocked.status == "failed" and blocked.attempts == 1
    assert blocked.diagnostics[0].code == "RECIPIENT_BLOCKED"
    assert provider.attempts_received == 1 and provider.queue_size == 0
    blocked_user = send_email(tool, "blocked-user@allowed.example", "blocked-2",
                              subject="Hi", body="Body")
    assert blocked_user.diagnostics[0].code == "RECIPIENT_BLOCKED"
    assert blocked_user.attempts == 1
    first = send_email(tool, "ok@allowed.example", "ok-1", subject="Hi", body="Body")
    assert first.ok is True and provider.queue_size == 1
    full = send_email(tool, "second@allowed.example", "ok-2", subject="Hi", body="Body")
    assert full.ok is False and full.status == "failed" and full.attempts == 1
    assert full.diagnostics[0].code == "QUEUE_FULL"
    assert provider.queue_size == 1
    full_status = delivery_status(tool, full.message_id)
    assert full_status.ok is True and full_status.status == "failed"
    assert full_status.error_code == "QUEUE_FULL" and full_status.queue_position is None
    again_full = send_email(tool, "second@allowed.example", "ok-2", subject="Hi", body="Body")
    assert again_full.duplicate is True and again_full.diagnostics[0].code == "QUEUE_FULL"
    assert provider.attempts_received == 4
    assert delivery_status(tool, "bad-id").diagnostics[0].code == "INVALID_MESSAGE_ID"
    assert delivery_status(tool, "msg-000099").diagnostics[0].code == "NOT_FOUND"
    assert delivery_status(tool, 42).diagnostics[0].code == "INVALID_MESSAGE_ID"


def test_template_registry_and_constructor_validation():
    custom = EmailTemplate("reminder", "Reminder: {{ topic }}",
                           "Hello {{ name }},\n\nPlease review {{ topic }}.",
                           "Custom reminder")
    provider = InMemoryEmailProvider(max_queue_size=2)
    tool = EmailSendTool(provider, templates={"reminder": custom}, default_max_attempts=2)
    composed = compose_email(tool, "user@example.com", template="reminder",
                             variables={"topic": "budget", "name": "Ada"})
    assert composed.ok is True
    assert composed.subject == "Reminder: budget"
    assert "review budget" in composed.body
    assert "welcome" in tool.templates and "reminder" in tool.templates
    bad_templates = [
        EmailTemplate("Bad Name", "Subject", "Body"),
        EmailTemplate("valid", "Hello {{ name", "Body"),
        EmailTemplate("valid", "Subject", "Body }}"),
        EmailTemplate("valid", "Hi\r\nX", "Body"),
        EmailTemplate("valid", "Subject", "Body\x00"),
        EmailTemplate("valid", "Subject", "  "),
        EmailTemplate("valid", "S", "Body {{ bad-name }}"),
    ]
    for template in bad_templates:
        try:
            EmailSendTool(provider, templates={template.name: template})
        except ValueError:
            pass
        else:
            raise AssertionError(f"expected ValueError for {template}")
    for call in (
        lambda: InMemoryEmailProvider(max_queue_size=0),
        lambda: InMemoryEmailProvider(transient_failures={"x@example.com": -1}),
        lambda: InMemoryEmailProvider(blocked_recipients=["not-an-email"]),
        lambda: EmailSendTool(provider, default_max_attempts=0),
        lambda: EmailSendTool(provider, default_max_attempts=6),
    ):
        try:
            call()
        except (ValueError, TypeError):
            pass
        else:
            raise AssertionError("expected configuration error")
    try:
        EmailSendTool("not-a-provider")
    except TypeError:
        pass
    else:
        raise AssertionError("expected TypeError")
    try:
        validate_email(object(), "a@example.com")
    except TypeError:
        pass
    else:
        raise AssertionError("expected TypeError")
    direct_provider = InMemoryEmailProvider(transient_failures={"Full@Example.com": 1})
    direct = EmailSendTool(direct_provider)
    override = send_email(direct, "Full@Example.com", "direct-1", subject="Hi", body="Body")
    assert override.ok is True and override.attempts == 2
```

## Examples

### Validate, compose, and inspect a template message

```python
email_demo_tool = EmailSendTool(InMemoryEmailProvider(max_queue_size=10))
email_demo_validation = validate_email(email_demo_tool, "Ada@Example.COM")
print("valid:", email_demo_validation.ok, email_demo_validation.normalized,
      email_demo_validation.redacted)
email_demo_composed = compose_email(
    email_demo_tool, "Ada@Example.COM", template="password_reset",
    variables={"name": "Ada", "code": 482913},
    cc=["security@example.com"])
print("composed:", email_demo_composed.subject, email_demo_composed.byte_size,
      email_demo_composed.checksum[:12])
print("body_preview:", email_demo_composed.body.splitlines()[0])
```

### Send with idempotency and query delivery status

```python
email_demo_provider = InMemoryEmailProvider(
    max_queue_size=10, transient_failures={"example.com": 1})
email_demo_sender = EmailSendTool(email_demo_provider, default_max_attempts=3)
email_demo_sent = send_email(
    email_demo_sender, "ada@example.com", "demo-welcome-1",
    template="welcome",
    variables={"name": "Ada", "action_url": "https://app.example.com/start"})
print("sent:", email_demo_sent.ok, email_demo_sent.status, email_demo_sent.attempts,
      email_demo_sent.message_id, email_demo_sent.redacted_recipient)
email_demo_replay = send_email(
    email_demo_sender, "ada@example.com", "demo-welcome-1",
    template="welcome",
    variables={"name": "Ada", "action_url": "https://app.example.com/start"})
print("replay:", email_demo_replay.duplicate, email_demo_replay.message_id)
email_demo_status = delivery_status(email_demo_sender, email_demo_sent.message_id)
print("status:", email_demo_status.status, email_demo_status.queue_position,
      email_demo_status.attempts, email_demo_status.recipient_redacted)
```

### Failure diagnostics and conflict handling

```python
email_demo_conflict = send_email(
    email_demo_sender, "ada@example.com", "demo-welcome-1",
    subject="Different subject", body="Different body")
print("conflict:", email_demo_conflict.ok, email_demo_conflict.diagnostics[0].code)
email_demo_bad = validate_email(email_demo_sender, "user\r\nBcc: attacker@example.com")
print("injection:", email_demo_bad.ok, email_demo_bad.diagnostics[0].code)
email_demo_templates = sorted(email_demo_sender.templates)
print("templates:", email_demo_templates)
```

## Conformance

| Requirement | Status | Evidence |
|-------------|--------|----------|
| Frontmatter identity and capabilities | Conformant | `example-email-send-tool`, four declared capabilities, version `2.0.0` |
| Recipient validation | Conformant | Normalization, local-part, domain, TLD, length, injection tests |
| Subject and body validation | Conformant | Header injection, blank, length, control character tests |
| Template composition | Conformant | Built-in and custom templates, variables, missing/unknown errors tested |
| Idempotency key handling | Conformant | Replay returns duplicate result without provider submission; conflict rejected |
| Deterministic provider queue | Conformant | Sequential message ids, queue positions, bounded capacity tested |
| Retry behavior | Conformant | Transient retry success and exhausted budget failure tested |
| Permanent failures | Conformant | Blocked domain, blocked recipient, and queue full do not retry |
| Delivery status | Conformant | Queued and failed records, invalid and missing ids tested |
| Redaction | Conformant | Results and records expose only `first***@domain`, no full address |
| No external side effects | Conformant | Pure in-memory provider; no SMTP, network, filesystem, or clock |

## Failure Modes

| Condition | Behavior | Recovery |
|-----------|----------|----------|
| Address malformed, too long, bad local or domain | `ok=False` with `INVALID_ADDRESS` or `ADDRESS_TOO_LONG` | Supply a single RFC-like address without whitespace |
| Address contains CR, LF, NUL, or control characters | `ok=False` with `HEADER_INJECTION` | Strip control characters; never build headers from raw input |
| Subject blank, too long, or control laced | `ok=False` with `INVALID_SUBJECT` or `HEADER_INJECTION` | Use 1 to 200 printable characters |
| Body empty, oversized, or contains forbidden controls | `ok=False` with `INVALID_BODY` | Use 1 to 20,000 characters with newline and tab only |
| Template unknown or mixing template with explicit fields | `ok=False` with `TEMPLATE_NOT_FOUND` or `INVALID_ARGUMENT` | Choose one composition mode with a registered template |
| Template variable missing, unknown, or bad type | `ok=False` with `MISSING_VARIABLE`, `UNKNOWN_VARIABLE`, or `INVALID_VARIABLES` | Pass exactly the documented template variables as scalars |
| Duplicate recipient across cc or invalid cc/reply-to | `ok=False` with `DUPLICATE_RECIPIENT` or `INVALID_ADDRESS` | Deduplicate and validate envelope addresses |
| Idempotency key missing or malformed | `ok=False` with `INVALID_IDEMPOTENCY_KEY` | Use 1 to 128 characters from the allowed set |
| Same key replayed with identical content | `ok=True`, `duplicate=True`, same message id, no new submission | Treat as safe confirmation of the original outcome |
| Same key reused with different content | `ok=False` with `IDEMPOTENCY_CONFLICT`, no queue change | Use a new idempotency key for a different message |
| Transient provider failures remain under budget | Retried deterministically until accepted; attempts recorded | No action needed; inspect attempts in status |
| Transient failures exhaust budget | `ok=False`, `status=failed`, `RETRIES_EXHAUSTED`, failed record stored | Retry later with a new key after provider recovery |
| Blocked recipient or domain | `ok=False` with `RECIPIENT_BLOCKED`, one attempt, no retry | Remove recipient from blocked set or choose another address |
| Provider queue at capacity | `ok=False` with `QUEUE_FULL`, one attempt, failed record | Drain the deterministic queue before sending more |
| Delivery status id malformed or unknown | `ok=False` with `INVALID_MESSAGE_ID` or `NOT_FOUND` | Use a message id returned by `send_email` |

## Quick Reference

| API | Signature | Returns |
|-----|-----------|---------|
| Provider | `InMemoryEmailProvider(max_queue_size=1000, *, transient_failures=None, blocked_domains=(), blocked_recipients=())` | Deterministic provider |
| Template | `EmailTemplate(name, subject_template, body_template, description="", variables=())` | Template record |
| Tool | `EmailSendTool(provider=None, *, templates=None, default_max_attempts=3)` | Email capability facade |
| `validate_email` | `validate_email(tool, address)` | `EmailValidation` |
| `compose_email` | `compose_email(tool, recipient, *, template=None, variables=None, subject=None, body=None, cc=None, reply_to=None)` | `ComposedEmail` |
| `send_email` | `send_email(tool, recipient, idempotency_key, *, subject=None, body=None, template=None, variables=None, cc=None, reply_to=None, max_attempts=None)` | `SendResult` |
| `delivery_status` | `delivery_status(tool, message_id)` | `DeliveryStatusResult` |
| `redact_email` | `redact_email(address)` | Redacted address string |

## Related Modules

- [Tool System](../system.mam) — composition root for this example folder
- [Rate-Limited HTTP Fetcher](./tool.mam) — sibling side-effecting tool with injected transport
- [Web Search Tool](./search-tool.mam) — sibling deterministic retrieval tool with citations
- [Tool Template (Advanced)](../../../templates/tool/tool-advanced.mam) — reusable production tool pattern

## References

- [MAM Specification](../../../../plan-doc/full-mam.md)
- [Tool templates](../../../../modules/templates/tool/)
- [Python `hashlib` documentation](https://docs.python.org/3/library/hashlib.html)
- [Tool README](../README.md)
