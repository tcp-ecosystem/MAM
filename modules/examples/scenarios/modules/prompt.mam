---
# MAM Metadata
id: prompt-engine
name: Prompt Module
version: 2.0.0
type: module

author: MAM Team

description: >
  Deterministic prompt template engine with validated template registration,
  strict scalar interpolation, defaults, bounded few-shot example injection,
  chain-of-thought scaffolding, and stable token estimates.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - prompt
  - templates
  - llm
  - ai

dependencies: []

capabilities:
  - register
  - render
  - interpolate
  - list_templates

permissions:
  filesystem:
    - read
---

# Prompt Module

## Purpose

Manage reusable prompt templates without any LLM or network dependency. The
module validates template identifiers, bodies, placeholder syntax, required
variables, and defaults at registration time; interpolates scalar values
deterministically at render time; injects bounded few-shot examples in order;
and optionally appends a chain-of-thought reasoning scaffold.

Rendering is strict by default: unresolved placeholders raise a clear
`ValueError` instead of leaking literal `{{placeholder}}` text into a prompt.
Template state is stored as defensive copies and listings are sorted so tests
and pipelines observe stable behavior.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| template_id | string | Yes | Identifier matching `^[a-z0-9][a-z0-9._-]{0,63}$` |
| system | string | No | Optional system instruction text up to 10,000 characters |
| user | string | Yes | Non-empty user prompt body with optional `{{variable}}` placeholders |
| required_variables | list | No | Unique placeholder names that must be supplied at render time |
| defaults | dict | No | Scalar fallback values for placeholders |
| variables | dict | No | Scalar values used to interpolate placeholders |
| examples | list | No | Up to 20 mappings each containing `input` and `output` |
| chain_of_thought | boolean | No | Append a step-by-step reasoning scaffold when true |
| text | string | Yes | Arbitrary template text for direct interpolation |
| strict | boolean | No | Raise on unresolved placeholders when true, leave them when false |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| rendered | string | Final prompt text with system block, examples, and optional scaffold |
| token_estimate | integer | Deterministic character-based token estimate |
| template_id | string | Identifier of the rendered template |
| system | string | Interpolated system text, empty when not configured |
| user | string | Interpolated user text including examples and scaffold |
| templates | list | Sorted registered template identifiers |
| interpolated | string | Output of direct interpolation without template lookup |

## Capabilities

### register

Validate and store a prompt template. Reject duplicate identifiers unless
`replace=True` is supplied, and defensively copy variable and default maps.

### render

Resolve defaults and caller variables, enforce required variables and strict
placeholder substitution, append optionally validated examples and
chain-of-thought scaffolding, and return rendered prompt metadata.

### interpolate

Substitute `{{variable}}` placeholders in arbitrary text with validated scalar
values. In strict mode missing variables raise an error listing sorted names;
in non-strict mode unresolved placeholders are preserved verbatim.

### list_templates

Return registered template identifiers in sorted order for deterministic
discovery and UI listing.

## Rules

- Placeholders MUST use `{{name}}` syntax where `name` matches `[A-Za-z_][A-Za-z0-9_]*`.
- Stray or malformed `{{` and `}}` sequences MUST be rejected during registration.
- Template IDs MUST match `^[a-z0-9][a-z0-9._-]{0,63}$` and be unique unless replaced.
- Required variables MUST be a list of unique valid placeholder identifiers.
- Defaults and caller variables MUST be scalar values; interpolation MUST be single-pass and non-recursive.
- Missing required variables and unresolved placeholders MUST raise `ValueError` in strict mode.
- Few-shot examples MUST be a list of at most 20 mappings with `input` and `output` keys.
- `chain_of_thought` MUST be a boolean; non-boolean values MUST raise `ValueError`.
- `list_templates` MUST return sorted identifiers and registration MUST copy inputs defensively.
- Rendering and interpolation MUST be deterministic and MUST NOT perform network or filesystem I/O.

## Workflow

```mermaid
flowchart TD
    A[register template] --> B[Validate id bodies and braces]
    B --> C[Detect placeholders and validate variables defaults]
    C --> D[Store defensive copy]
    E[render request] --> F{Template exists}
    F -->|no| G[Raise Unknown template]
    F -->|yes| H[Check required variables]
    H --> I{Missing required}
    I -->|yes| J[Raise missing variables]
    I -->|no| K[Merge defaults and provided variables]
    K --> L[Interpolate system and user]
    L --> M{Examples supplied}
    M -->|yes| N[Validate and append examples section]
    M -->|no| O{chain_of_thought true}
    N --> O
    O -->|yes| P[Append reasoning scaffold]
    O -->|no| Q[Assemble system separator user]
    P --> Q
    Q --> R[Compute token estimate and return]
```

## Python

### Diagnostics, Validation, and Interpolation

```python
"""Deterministic prompt template engine (standard library only)."""
from __future__ import annotations

from collections.abc import Mapping, Sequence
from dataclasses import dataclass, field
import math
import re
from typing import Any

TEMPLATE_ID_PATTERN = re.compile(r"^[a-z0-9][a-z0-9._-]{0,63}$")
PLACEHOLDER_PATTERN = re.compile(r"\{\{\s*([A-Za-z_][A-Za-z0-9_]*)\s*\}\}")
VARIABLE_NAME_PATTERN = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*$")
MAX_TEMPLATE_LENGTH = 10_000
MAX_EXAMPLES = 20
COT_SCAFFOLD = "Let me think through this step by step.\n\nStep 1:"


class MissingVariableError(ValueError):
    """Raised when interpolation cannot resolve one or more placeholders."""

    def __init__(self, message: str, variables: Sequence[str]) -> None:
        super().__init__(message)
        self.variables = list(variables)


@dataclass
class PromptTemplate:
    """Reusable prompt template definition."""

    template_id: str
    system: str = ""
    user: str = ""
    variables: list[str] = field(default_factory=list)
    required_variables: list[str] = field(default_factory=list)
    defaults: dict[str, Any] = field(default_factory=dict)


def _validate_template_id(template_id: Any) -> str:
    """Validate a prompt template identifier."""
    if not isinstance(template_id, str) or not TEMPLATE_ID_PATTERN.fullmatch(template_id):
        raise ValueError("template_id must match ^[a-z0-9][a-z0-9._-]{0,63}$")
    return template_id


def _validate_body(text: Any, field_name: str, *, required: bool) -> str:
    """Validate template body text and placeholder brace syntax."""
    if not isinstance(text, str):
        raise ValueError(f"{field_name} must be a string")
    if required and not text.strip():
        raise ValueError(f"{field_name} must not be empty")
    if len(text) > MAX_TEMPLATE_LENGTH:
        raise ValueError(f"{field_name} must be at most {MAX_TEMPLATE_LENGTH} characters")
    remainder = PLACEHOLDER_PATTERN.sub("", text)
    if "{{" in remainder or "}}" in remainder:
        raise ValueError(f"{field_name} contains malformed placeholder braces")
    return text


def extract_placeholders(text: str) -> list[str]:
    """Return unique placeholder names in first-appearance order."""
    names: list[str] = []
    for match in PLACEHOLDER_PATTERN.finditer(text):
        name = match.group(1)
        if name not in names:
            names.append(name)
    return names


def _validate_variable_names(values: Any, field_name: str) -> list[str]:
    """Validate a list of unique placeholder identifiers."""
    if isinstance(values, (str, bytes)) or not isinstance(values, Sequence):
        raise ValueError(f"{field_name} must be a list of variable names")
    names: list[str] = []
    for value in values:
        if not isinstance(value, str) or not VARIABLE_NAME_PATTERN.fullmatch(value):
            raise ValueError(f"{field_name} entries must be valid variable names")
        if value not in names:
            names.append(value)
    return names


def _validate_defaults(defaults: Any) -> dict[str, Any]:
    """Validate a defaults mapping with scalar values."""
    if defaults is None:
        return {}
    if not isinstance(defaults, Mapping):
        raise ValueError("defaults must be a mapping")
    checked: dict[str, Any] = {}
    for key, value in defaults.items():
        if not isinstance(key, str) or not VARIABLE_NAME_PATTERN.fullmatch(key):
            raise ValueError(f"default variable name is invalid: {key!r}")
        _format_value(value, key)
        checked[key] = value
    return checked


def _format_value(value: Any, name: str) -> str:
    """Convert a scalar variable value into deterministic replacement text."""
    if isinstance(value, str):
        return value
    if isinstance(value, bool):
        return "true" if value else "false"
    if isinstance(value, int):
        return str(value)
    if isinstance(value, float):
        if not math.isfinite(value):
            raise ValueError(f"variable {name!r} must be a finite number")
        return str(value)
    if value is None:
        return "null"
    raise ValueError(
        f"variable {name!r} must be a scalar string, number, boolean, or null"
    )


def _validate_variables(variables: Any) -> dict[str, Any]:
    """Validate a caller supplied interpolation mapping."""
    if variables is None:
        return {}
    if not isinstance(variables, Mapping):
        raise ValueError("variables must be a mapping")
    checked: dict[str, Any] = {}
    for key, value in variables.items():
        if not isinstance(key, str) or not VARIABLE_NAME_PATTERN.fullmatch(key):
            raise ValueError(f"variable name is invalid: {key!r}")
        _format_value(value, key)
        checked[key] = value
    return checked


def interpolate(
    text: str,
    variables: Mapping[str, Any] | None = None,
    *,
    defaults: Mapping[str, Any] | None = None,
    strict: bool = True,
) -> str:
    """Substitute placeholders in one pass without recursive expansion."""
    if not isinstance(text, str):
        raise ValueError("text must be a string")
    merged: dict[str, Any] = {}
    if defaults:
        merged.update(_validate_variables(defaults))
    merged.update(_validate_variables(variables))
    missing: list[str] = []

    def replace(match: re.Match[str]) -> str:
        name = match.group(1)
        if name in merged:
            return _format_value(merged[name], name)
        missing.append(name)
        return match.group(0)

    result = PLACEHOLDER_PATTERN.sub(replace, text)
    unique_missing = sorted(set(missing))
    if strict and unique_missing:
        raise MissingVariableError(
            f"Missing template variables: {unique_missing}", unique_missing
        )
    return result


def estimate_tokens(text: str) -> int:
    """Return a deterministic approximate token count from character length."""
    if not isinstance(text, str):
        raise ValueError("text must be a string")
    if not text:
        return 0
    return max(1, math.ceil(len(text) / 4))
```

### PromptEngine Registration and Rendering

```python
class PromptEngine:
    """Registry and renderer for validated prompt templates."""

    def __init__(self) -> None:
        self._templates: dict[str, PromptTemplate] = {}

    def register(self, template: PromptTemplate, *, replace: bool = False) -> str:
        """Validate, copy, and store a prompt template."""
        if not isinstance(template, PromptTemplate):
            raise ValueError("template must be a PromptTemplate instance")
        template_id = _validate_template_id(template.template_id)
        if template_id in self._templates and not replace:
            raise ValueError(f"template already registered: {template_id}")
        system = _validate_body(template.system, "system", required=False)
        user = _validate_body(template.user, "user", required=True)
        if not system.strip() and not user.strip():
            raise ValueError("template must contain system or user text")
        required = _validate_variable_names(template.required_variables, "required_variables")
        variables = _validate_variable_names(template.variables, "variables")
        defaults = _validate_defaults(template.defaults)
        stored = PromptTemplate(
            template_id=template_id,
            system=system,
            user=user,
            variables=list(dict.fromkeys([*variables, *extract_placeholders(system), *extract_placeholders(user)])),
            required_variables=required,
            defaults=dict(defaults),
        )
        self._templates[template_id] = stored
        return template_id

    def get_template(self, template_id: str) -> PromptTemplate:
        """Return a defensive copy of a registered template."""
        _validate_template_id(template_id)
        template = self._templates.get(template_id)
        if template is None:
            raise ValueError(f"Unknown template: {template_id!r}")
        return PromptTemplate(
            template_id=template.template_id,
            system=template.system,
            user=template.user,
            variables=list(template.variables),
            required_variables=list(template.required_variables),
            defaults=dict(template.defaults),
        )

    def interpolate(
        self,
        text: str,
        variables: Mapping[str, Any] | None = None,
        *,
        strict: bool = True,
    ) -> str:
        """Proxy to module-level interpolation for convenience."""
        return interpolate(text, variables, strict=strict)

    def _format_examples(self, examples: Any) -> str:
        """Validate and format few-shot examples in order."""
        if examples is None:
            return ""
        if isinstance(examples, (str, bytes)) or not isinstance(examples, Sequence):
            raise ValueError("examples must be a list of input/output mappings")
        if len(examples) > MAX_EXAMPLES:
            raise ValueError(f"at most {MAX_EXAMPLES} examples are allowed")
        blocks: list[str] = []
        for index, example in enumerate(examples, start=1):
            if not isinstance(example, Mapping):
                raise ValueError(f"example {index} must be a mapping")
            extra = set(example) - {"input", "output"}
            if extra:
                raise ValueError(f"example {index} has unknown keys: {sorted(extra)}")
            if "input" not in example or "output" not in example:
                raise ValueError(f"example {index} requires input and output keys")
            input_text = _format_value(example["input"], f"examples[{index}].input")
            output_text = _format_value(example["output"], f"examples[{index}].output")
            blocks.append(f"Input: {input_text}\nOutput: {output_text}")
        body = "\n\n".join(blocks)
        return f"\n\nExamples:\n\n{body}"

    def render(
        self,
        template_id: str,
        variables: Mapping[str, Any] | None = None,
        examples: Sequence[Mapping[str, Any]] | None = None,
        chain_of_thought: bool = False,
    ) -> dict[str, Any]:
        """Render a registered template with validation and optional sections."""
        _validate_template_id(template_id)
        template = self._templates.get(template_id)
        if template is None:
            raise ValueError(f"Unknown template: {template_id!r}")
        if not isinstance(chain_of_thought, bool):
            raise ValueError("chain_of_thought must be a boolean")
        provided = _validate_variables(variables)
        merged = {**template.defaults, **provided}
        missing_required = [
            name for name in template.required_variables if name not in merged
        ]
        if missing_required:
            raise MissingVariableError(
                f"Missing required variables: {missing_required}", missing_required
            )
        system = interpolate(template.system, merged, strict=True)
        user = interpolate(template.user, merged, strict=True)
        rendered_user = user + self._format_examples(examples)
        if chain_of_thought:
            rendered_user += f"\n\n{COT_SCAFFOLD}"
        rendered = f"{system}\n\n---\n\n{rendered_user}" if system else rendered_user
        return {
            "rendered": rendered,
            "token_estimate": estimate_tokens(rendered),
            "template_id": template_id,
            "system": system,
            "user": rendered_user,
        }

    def list_templates(self) -> list[str]:
        """Return registered template identifiers in sorted order."""
        return sorted(self._templates)
```

## Tests

### Input

```yaml
template_id: greeting
variables:
  name: Alice
```

### Expected

```yaml
rendered: "Hello, Alice!"
```

```python
def test_register_render_and_list_templates() -> None:
    engine = PromptEngine()
    engine.register(
        PromptTemplate(
            template_id="greeting",
            system="You are friendly.",
            user="Hello, {{ name }}!",
            required_variables=["name"],
        )
    )
    engine.register(PromptTemplate(template_id="plain", user="Say hi."))
    result = engine.render("greeting", {"name": "Alice"})
    assert result["rendered"] == "You are friendly.\n\n---\n\nHello, Alice!"
    assert result["system"] == "You are friendly."
    assert result["user"] == "Hello, Alice!"
    assert result["template_id"] == "greeting"
    assert result["token_estimate"] == estimate_tokens(result["rendered"])
    assert engine.list_templates() == ["greeting", "plain"]


def test_unknown_template_and_missing_required_variables() -> None:
    engine = PromptEngine()
    try:
        engine.render("nope")
    except ValueError as exc:
        assert "Unknown template" in str(exc)
    else:
        raise AssertionError("unknown template must be rejected")
    engine.register(
        PromptTemplate(template_id="t", user="{{x}} and {{y}}", required_variables=["x"])
    )
    try:
        engine.render("t", {})
    except MissingVariableError as exc:
        assert exc.variables == ["x"]
        assert "Missing required variables" in str(exc)
    else:
        raise AssertionError("missing required variable must be rejected")
    try:
        engine.render("t", {"x": 1})
    except MissingVariableError as exc:
        assert exc.variables == ["y"]
    else:
        raise AssertionError("unresolved optional placeholder must be rejected")
    assert engine.interpolate("Hi {{y}}", {"x": 1}, strict=False) == "Hi {{y}}"


def test_defaults_and_override_precedence() -> None:
    engine = PromptEngine()
    engine.register(
        PromptTemplate(
            template_id="cfg",
            user="{{mode}} mode on {{host}} with {{retries}} retries",
            required_variables=["host"],
            defaults={"mode": "safe", "retries": 3, "host": "localhost"},
        )
    )
    default_result = engine.render("cfg")
    assert default_result["rendered"] == "safe mode on localhost with 3 retries"
    override = engine.render("cfg", {"host": "example.org", "mode": "fast", "retries": 0})
    assert override["rendered"] == "fast mode on example.org with 0 retries"


def test_interpolation_is_single_pass_with_scalar_formatting() -> None:
    text = "A={{a}} B={{flag}} C={{none}} D={{n}}"
    result = interpolate(
        text,
        {"a": "{{b}}", "flag": True, "none": None, "n": 2.5},
        defaults={"b": "should-not-expand"},
    )
    assert result == "A={{b}} B=true C=null D=2.5"
    assert interpolate("plain text", {}) == "plain text"
    assert PromptEngine().interpolate("Hi {{name}}", {"name": "Sam"}) == "Hi Sam"
    assert extract_placeholders("{{b}} {{ a }} {{b}}") == ["b", "a"]


def test_interpolation_validation_errors() -> None:
    bad_variables = (
        {"bad-name": 1},
        {"ok": [1, 2]},
        {"ok": {"nested": True}},
        {"ok": float("inf")},
        {"ok": float("nan")},
        "not-a-mapping",
    )
    for variables in bad_variables:
        try:
            interpolate("{{ok}}", variables)  # type: ignore[arg-type]
        except ValueError:
            pass
        else:
            raise AssertionError(f"invalid variables must be rejected: {variables!r}")
    try:
        interpolate(42, {})  # type: ignore[arg-type]
    except ValueError:
        pass
    else:
        raise AssertionError("non-string text must be rejected")


def test_register_validation_and_replace() -> None:
    engine = PromptEngine()
    engine.register(PromptTemplate(template_id="t", user="Hello {{name}}", required_variables=["name"]))
    try:
        engine.register(PromptTemplate(template_id="t", user="Other"))
    except ValueError:
        pass
    else:
        raise AssertionError("duplicate template must be rejected")
    engine.register(PromptTemplate(template_id="t", user="Replaced {{name}}"), replace=True)
    assert engine.render("t", {"name": "Ada"})["rendered"] == "Replaced Ada"

    bad_templates = (
        PromptTemplate(template_id="Bad_ID", user="Hi"),
        PromptTemplate(template_id="x", user=""),
        PromptTemplate(template_id="x", user="Hi {{bad-name}}"),
        PromptTemplate(template_id="x", user="Hi {{name"),
        PromptTemplate(template_id="x", user="Hi name}}"),
        PromptTemplate(template_id="x", user="Hi {{name}}", required_variables="name"),
        PromptTemplate(template_id="x", user="Hi {{name}}", required_variables=["bad-name"]),
        PromptTemplate(template_id="x", user="Hi {{name}}", defaults={"bad-name": 1}),
        PromptTemplate(template_id="x", user="Hi {{name}}", defaults={"name": [1]}),
    )
    for template in bad_templates:
        try:
            PromptEngine().register(template)
        except ValueError:
            pass
        else:
            raise AssertionError(f"invalid template must be rejected: {template!r}")
    try:
        engine.register("not-a-template")  # type: ignore[arg-type]
    except ValueError:
        pass
    else:
        raise AssertionError("non-template instance must be rejected")


def test_few_shot_examples_and_limits() -> None:
    engine = PromptEngine()
    engine.register(PromptTemplate(template_id="classify", user="Classify: {{text}}"))
    examples = [
        {"input": "hi", "output": "greeting"},
        {"input": "bye", "output": "farewell"},
    ]
    result = engine.render("classify", {"text": "hello"}, examples=examples)
    rendered = result["rendered"]
    assert "Examples:" in rendered
    assert rendered.index("Input: hi") < rendered.index("Input: bye")
    assert "Output: greeting" in rendered
    assert rendered.startswith("Classify: hello")
    for bad_examples in (
        [{"input": "x"}],
        [{"input": "x", "output": "y", "extra": 1}],
        ["not-a-map"],
        [{"input": ["list"], "output": "y"}],
        "examples",
        [{"input": "i", "output": "o"}] * (MAX_EXAMPLES + 1),
    ):
        try:
            engine.render("classify", {"text": "hello"}, examples=bad_examples)  # type: ignore[arg-type]
        except ValueError:
            pass
        else:
            raise AssertionError(f"invalid examples must be rejected: {bad_examples!r}")
    max_ok = engine.render(
        "classify",
        {"text": "hello"},
        examples=[{"input": "i", "output": "o"}] * MAX_EXAMPLES,
    )
    assert max_ok["rendered"].count("Input: i") == MAX_EXAMPLES


def test_chain_of_thought_and_type_validation() -> None:
    engine = PromptEngine()
    engine.register(PromptTemplate(template_id="solve", user="Solve {{problem}}"))
    plain = engine.render("solve", {"problem": "2+2"})
    assert "Step 1:" not in plain["rendered"]
    cot = engine.render("solve", {"problem": "2+2"}, chain_of_thought=True)
    assert cot["rendered"].endswith(COT_SCAFFOLD)
    assert "Let me think through this step by step." in cot["rendered"]
    try:
        engine.render("solve", {"problem": "2+2"}, chain_of_thought=1)  # type: ignore[arg-type]
    except ValueError:
        pass
    else:
        raise AssertionError("non-boolean chain_of_thought must be rejected")


def test_templates_are_copied_defensively() -> None:
    engine = PromptEngine()
    defaults = {"name": "World"}
    required = ["name"]
    template = PromptTemplate(
        template_id="copy",
        user="Hello {{name}}",
        required_variables=required,
        defaults=defaults,
    )
    engine.register(template)
    defaults["name"] = "Mutated"
    required.append("extra")
    template.user = "Changed"
    assert engine.render("copy")["rendered"] == "Hello World"
    fetched = engine.get_template("copy")
    fetched.defaults["name"] = "Other"
    assert engine.render("copy")["rendered"] == "Hello World"
```

## Examples

### Render a Prompt with Variables and Examples

```python
engine = PromptEngine()
engine.register(
    PromptTemplate(
        template_id="summarize",
        system="You are a concise summarizer.",
        user="Summarize in {{length}} sentences:\n\n{{text}}",
        required_variables=["text", "length"],
        defaults={"length": 1},
    )
)
examples = [{"input": "Long article...", "output": "Short summary."}]
result = engine.render(
    "summarize",
    {"text": "MAM transforms Markdown into executable modules.", "length": 2},
    examples=examples,
    chain_of_thought=True,
)
print(result["rendered"])
print(f"~{result['token_estimate']} tokens")
```

### Use Defaults and Non-Strict Interpolation

```python
engine = PromptEngine()
engine.register(
    PromptTemplate(
        template_id="ticket",
        user="Ticket {{id}}: {{title}} ({{priority}})",
        defaults={"priority": "normal"},
        required_variables=["id", "title"],
    )
)
print(engine.render("ticket", {"id": 42, "title": "Fix parser"})["rendered"])
print(engine.interpolate("Keep {{unknown}} as-is", {}, strict=False))
```

### Inspect Registered Templates

```python
engine = PromptEngine()
engine.register(
    PromptTemplate(
        template_id="ticket",
        user="Ticket {{id}}: {{title}} ({{priority}})",
        defaults={"priority": "normal"},
        required_variables=["id", "title"],
    )
)
print(engine.list_templates())
template = engine.get_template("ticket")
print(template.variables, template.required_variables, template.defaults)
```

## Conformance

- [ ] Frontmatter preserves id `prompt-engine`, name `Prompt Module`, type `module`, version `2.0.0`, author, license, runtime, tags, capabilities, and permissions.
- [ ] Dependencies are empty and rendering uses only the standard library.
- [ ] Template identifiers, bodies, braces, required variables, and defaults are validated at registration.
- [ ] Duplicate registration fails unless `replace=True`, and stored templates are defensive copies.
- [ ] Defaults merge beneath caller variables and required variables are enforced.
- [ ] Interpolation is single-pass, scalar-only, and strict by default with non-strict fallback.
- [ ] Few-shot examples are validated, capped at 20, and injected in order under `Examples:`.
- [ ] Chain-of-thought scaffolding appends only when the boolean flag is true.
- [ ] `list_templates` returns sorted identifiers and token estimates are deterministic.
- [ ] All Python test functions pass when fences execute in document order.

## Failure Modes

| Failure | Cause | Error | Remedy |
|---------|-------|-------|--------|
| Invalid template id | Uppercase, empty, or unsafe characters | `ValueError` | Use lowercase letters, digits, dot, dash, underscore |
| Malformed placeholders | Unclosed or stray `{{` / `}}` | `ValueError` | Use `{{variable}}` pairs only |
| Empty user body | Blank template body | `ValueError` | Provide non-empty user text |
| Duplicate template | Identifier already registered | `ValueError` | Choose a new id or pass `replace=True` |
| Missing required variable | Required name absent from defaults and variables | `MissingVariableError` | Supply the variable or add a default |
| Unresolved placeholder | Placeholder has no value | `MissingVariableError` | Provide all placeholders or use `strict=False` |
| Non-scalar variable | List, mapping, or object supplied | `ValueError` | Convert to string before rendering |
| Too many examples | More than 20 examples supplied | `ValueError` | Trim to 20 or fewer examples |
| Malformed example | Missing `input`/`output` or extra keys | `ValueError` | Use only input and output keys |
| Unknown template | Render id not registered | `ValueError` | Register the template before rendering |

## Quick Reference

| Task | Function or Method |
|------|--------------------|
| Create engine | `PromptEngine()` |
| Register template | `engine.register(template, replace=False)` |
| Inspect template | `engine.get_template(template_id)` |
| List templates | `engine.list_templates()` |
| Render prompt | `engine.render(template_id, variables=None, examples=None, chain_of_thought=False)` |
| Interpolate text | `interpolate(text, variables=None, defaults=None, strict=True)` |
| Engine interpolation | `engine.interpolate(text, variables=None, strict=True)` |
| Discover placeholders | `extract_placeholders(text)` |
| Estimate tokens | `estimate_tokens(text)` |
| Inspect constants | `MAX_EXAMPLES`, `COT_SCAFFOLD`, `PLACEHOLDER_PATTERN` |

## Related Modules

- [Hello Module](hello.mam) uses a similar validated `{name}` template approach for greetings.
- [Scenarios System](../../system.mam) composes this module into the scenario graph.
- [RAG Module](rag.mam) supplies retrieved context that can be inserted into prompt variables.
- [Memory Module](memory.mam) can cache rendered templates or prompt variables.

## References

- [MAM Specification v2.0.0](../../../../spec/SPEC.md)
- [Full MAM Architecture Guide](../../../../plan-doc/full-mam.md)
- [Scenarios README](../README.md)
- Chain-of-thought prompting and few-shot prompting literature for prompt design context
