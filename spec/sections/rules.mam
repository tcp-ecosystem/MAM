---
# MAM Metadata
id: section-rules
name: Rules Section
version: 2.0.0
type: module

author: MAM Team

description: >
  Specifies the Rules section of the MAM source format. The section defines
  the behavioral constraints for a module including error handling, validation,
  and operational guidelines.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - spec
  - section
  - rules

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

# Rules Section

## Purpose

Defines the Rules section of the MAM specification. Rules declare the behavioral
constraints that govern a module: what it must do, what it must not do, how it
handles errors, how it validates inputs, and which operational limits apply.
The section accepts checkbox lists, plain bullet lists, heading groups that
categorize rules, and structured tables with the schema columns Rule, Category,
Priority, Enforcement, and Condition.

The reference implementation extracts rules with category and line metadata,
infers enforcement from RFC 2119 modal phrases such as must, must not, should,
should not, and may, and validates specificity, measurability, testability,
consistency, completeness, enum values, redundancy, and realistic
enforceability. Normalization trims spacing and casing, and documentation
groups rules by category into deterministic Markdown.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| content | string | Yes | Full MAM module text containing the Rules section |
| rules | list | No | Rule records or strings supplied directly to validators |
| text | string | No | Single rule statement supplied to parse_rule or predicates |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| rules | tuple | Parsed Rule records with category, priority, and enforcement |
| diagnostics | tuple | Deterministic Diagnostic records with stable codes and line numbers |
| valid | bool | True when the report contains no error-severity diagnostic |
| normalized | list | Canonicalized, deduplicated Rule records in declaration order |
| markdown | string | Documentation fragment grouped by rule category |

## Capabilities

### extract

Extracts Rules section content including checkbox lists, plain bullets,
heading groups, and structured tables while preserving line numbers and checked
state.

### validate

Validates specificity, measurability, testability, category and priority enums,
enforcement values, duplicate rules, contradictions, completeness, and
unrealistic constraints.

### normalize

Canonicalizes whitespace and enum casing and removes duplicate rules while
preserving the first declaration and its order.

### document

Renders deterministic Markdown grouped by category using checkbox list items
with optional condition and consequence annotations.

## Rules

- Rules must be specific, measurable, testable, and consistent with one another.
- Rules must not contain vague terms such as good, fast, properly, or appropriate.
- Use must for required behavior, must not or never for prohibitions, should for recommendations, and may for optional behavior.
- Group related rules under descriptive headings such as Security or Validation.
- Rules must not contradict each other; negated duplicates are reported as conflicts.
- Cover security, input validation, and error handling requirements when applicable.
- A table row must provide a Rule value and may provide Category, Priority, Enforcement, and Condition.
- Category values must come from the schema enum: security, performance, reliability, compliance, style, validation, error-handling, logging, testing, accessibility, privacy, cost.
- Priority values must be critical, high, medium, low, or info.
- Enforcement values must be must, must-not, should, should-not, may, recommended, or advisory.
- Rules must be documented with clear language and may include rationale or consequence.
- Keep rules current; review and remove redundant or outdated entries.

## Workflow

```mermaid
flowchart TD
    A[Module Markdown] --> B[Extract Rules Section]
    B --> C[Parse Lists Heading Groups and Tables]
    C --> D[Infer Category Priority and Enforcement]
    D --> E[Validate Specificity and Measurability]
    E --> F[Check Conflicts Duplicates and Coverage]
    F --> G{Errors Found}
    G -->|Yes| H[Emit Diagnostics]
    G -->|No| I[Normalize Rules]
    H --> I
    I --> J[Render Grouped Documentation]
```

## Python

The reference implementation uses two contiguous standard-library blocks:
models and extraction first, validation, normalization, and documentation second.

```python
"""Rules section parser, validator, normalizer, and documenter."""
from __future__ import annotations
import re
from dataclasses import dataclass, replace
SECTION_HEADING = re.compile(r"^##\s+Rules\s*$", re.I)
ANY_H2 = re.compile(r"^##\s+")
H3 = re.compile(r"^###\s+(.+?)\s*$")
BULLET = re.compile(r"^\s*[-*+]\s+(?:\[([ xX])\]\s*)?(.+?)\s*$")
CATEGORIES = ("security", "performance", "reliability", "compliance", "style", "validation",
              "error-handling", "logging", "testing", "accessibility", "privacy", "cost")
PRIORITIES = ("critical", "high", "medium", "low", "info")
ENFORCEMENTS = ("must", "must-not", "should", "should-not", "may", "recommended", "advisory")
VAGUE_TERMS = frozenset({"good", "bad", "fast", "slow", "properly", "stuff", "things", "various",
                         "etc", "somehow", "appropriate", "reasonable", "nice", "better", "well", "right"})
TESTABLE_VERBS = ("validate", "check", "verify", "ensure", "log", "handle", "reject", "sanitize",
                  "encrypt", "authenticate", "authorize", "retry", "limit", "return", "use", "cache",
                  "store", "never", "always", "must", "should", "may", "catch", "report", "enforce")
CATEGORY_HINTS = (
    ("security", ("security", "secret", "encrypt", "auth", "https", "tls", "permission", "access", "injection", "sensitive", "scope", "authorized", "token", "sql", "parameterized")),
    ("validation", ("validation", "input", "sanitize", "format", "type", "range", "null", "reject")),
    ("error-handling", ("error", "exception", "fail", "graceful", "catch", "rollback", "recover")),
    ("performance", ("performance", "cache", "timeout", "memory", "batch", "concurrent", "latency", "stream", "throughput", "query")),
    ("reliability", ("reliability", "transaction", "integrity", "retry", "idempotent", "connection", "queue", "fallback", "consistent")),
    ("logging", ("logging", "log", "audit", "metrics", "monitor", "trace", "alert")),
    ("privacy", ("privacy", "pii", "personal")),
    ("compliance", ("compliance", "gdpr", "regulation", "legal", "license")),
    ("testing", ("testing", "test", "coverage", "assert")),
    ("accessibility", ("accessibility", "usability", "help", "keyboard", "screen")),
    ("cost", ("cost", "budget", "spend", "billing")),
    ("style", ("style", "document", "comment", "naming", "readable", "maintainable")),
)
@dataclass(frozen=True)
class Diagnostic:
    """A deterministic validation finding with a stable code."""
    code: str
    severity: str
    message: str
    line: int = 0
@dataclass(frozen=True)
class Rule:
    """A behavioral rule parsed from a list, heading group, or table row."""
    text: str
    category: str = "style"
    priority: str = "medium"
    enforcement: str = "should"
    condition: str = ""
    consequence: str = ""
    checked: bool | None = None
    line: int = 0
@dataclass(frozen=True)
class RuleReport:
    """Aggregate result for a Rules section analysis."""
    rules: tuple[Rule, ...]
    diagnostics: tuple[Diagnostic, ...]
    @property
    def valid(self) -> bool:
        return not any(d.severity == "error" for d in self.diagnostics)
    @property
    def errors(self) -> tuple[Diagnostic, ...]:
        return tuple(d for d in self.diagnostics if d.severity == "error")
    @property
    def warnings(self) -> tuple[Diagnostic, ...]:
        return tuple(d for d in self.diagnostics if d.severity == "warning")
def _heading_category(heading: str) -> str:
    lowered = heading.lower().strip()
    normalized = re.sub(r"[^a-z]+", "-", lowered).strip("-")
    if normalized in CATEGORIES:
        return normalized
    for category, hints in CATEGORY_HINTS:
        if any(hint in lowered for hint in hints):
            return category
    return "style"
def infer_category(text: str, heading: str | None = None) -> str:
    """Infer a schema category from a heading or rule wording."""
    if heading:
        mapped = _heading_category(heading)
        if mapped != "style" or "style" in heading.lower():
            return mapped
    lowered = text.lower()
    for category, hints in CATEGORY_HINTS:
        if any(re.search(r"\b" + re.escape(hint), lowered) for hint in hints):
            return category
    return "style"
def infer_enforcement(text: str) -> str:
    """Infer RFC 2119 style enforcement from the opening modal phrase."""
    lowered = text.strip().lower()
    if re.match(r"^(must not|never|do not|don't|prohibited|cannot)\b", lowered):
        return "must-not"
    if re.match(r"^(should not|shouldn't|avoid)\b", lowered):
        return "should-not"
    if re.match(r"^(must|always|required)\b", lowered):
        return "must"
    if re.match(r"^(should|recommended)\b", lowered):
        return "should"
    if re.match(r"^(may|optional|can)\b", lowered):
        return "may"
    return "should"
def parse_rule(
    text: str, line: int = 0, category: str = "", priority: str = "",
    enforcement: str = "", condition: str = "", consequence: str = "",
    checked: bool | None = None,
) -> Rule:
    """Parse one rule statement and fill schema defaults deterministically."""
    cleaned = re.sub(r"\s+", " ", text.strip())
    resolved_enforcement = enforcement.strip().lower() if enforcement else infer_enforcement(cleaned)
    resolved_category = category.strip().lower() if category else infer_category(cleaned)
    if priority.strip():
        resolved_priority = priority.strip().lower()
    elif "critical" in cleaned.lower():
        resolved_priority = "critical"
    elif resolved_enforcement in ("must", "must-not"):
        resolved_priority = "high"
    elif resolved_enforcement in ("should", "should-not", "recommended"):
        resolved_priority = "medium"
    else:
        resolved_priority = "low"
    return Rule(cleaned, resolved_category, resolved_priority, resolved_enforcement,
                condition.strip(), consequence.strip(), checked, line)
def _split_cells(line: str) -> list[str]:
    return [cell.strip() for cell in line.strip().strip("|").split("|")]
def extract_rules(content: str) -> list[Rule]:
    """Extract rules from checkbox lists, plain lists, heading groups, and tables."""
    pattern = re.compile(r"^##\s+Rules\s*$", re.I)
    rules: list[Rule] = []
    inside, in_fence, heading, i = False, False, None, 0
    lines = content.splitlines()
    while i < len(lines):
        line = lines[i]
        lineno = i + 1
        if line.strip().startswith("```"):
            in_fence = not in_fence
            i += 1
            continue
        if in_fence:
            i += 1
            continue
        if ANY_H2.match(line):
            if inside:
                break
            inside = bool(pattern.match(line))
            i += 1
            continue
        if not inside:
            i += 1
            continue
        h3 = H3.match(line)
        if h3:
            heading = h3.group(1).strip()
            i += 1
            continue
        if line.strip().startswith("|") and i + 1 < len(lines) and re.match(
            r"^\s*\|?\s*:?-{3,}:?\s*\|", lines[i + 1]
        ):
            headers = [h.lower() for h in _split_cells(line)]
            i += 2
            while i < len(lines) and lines[i].strip().startswith("|"):
                record = dict(zip(headers, _split_cells(lines[i])))
                text = record.get("rule") or record.get("text") or ""
                if text:
                    group = record.get("category", "") or (heading or "")
                    cat = group.lower() if group.lower() in CATEGORIES else infer_category(text, group)
                    rules.append(parse_rule(
                        text, i + 1, cat, record.get("priority", ""),
                        record.get("enforcement", ""), record.get("condition", ""),
                        record.get("consequence", ""),
                    ))
                i += 1
            continue
        bullet = BULLET.match(line)
        if bullet:
            mark, text = bullet.group(1), bullet.group(2).strip()
            checked = None if mark is None else mark.lower() == "x"
            category = _heading_category(heading) if heading else infer_category(text)
            rules.append(parse_rule(text, lineno, category, checked=checked))
        i += 1
    return rules
```

```python
def _coerce(rules: list[Rule] | list[str]) -> list[Rule]:
    return [parse_rule(rule) if isinstance(rule, str) else rule for rule in rules]
def _text(rule: Rule | str) -> str:
    return rule.text if isinstance(rule, Rule) else rule
def validate_specificity(rule: Rule | str) -> bool:
    """Return True when a rule avoids vague wording and is reasonably concrete."""
    text = _text(rule).strip()
    words = set(re.findall(r"[a-z]+", text.lower()))
    return len(text.split()) >= 3 and not (words & VAGUE_TERMS)
def validate_measurable(rule: Rule | str) -> bool:
    """Return True when a rule has an enforceable modal or measurable bound."""
    text = _text(rule).strip()
    lowered = text.lower()
    modal = re.search(r"\b(must|should|may|never|always|required)\b", lowered)
    bound = bool(re.search(r"\b\d+(?:\.\d+)?\s*(?:ms|s|sec|seconds?|m|min|minutes?|%|bytes?|kb|mb|gb)?\b", lowered))
    phrase = re.search(r"\b(within|at least|at most|no more than|no less than|before|after)\b", lowered)
    return len(text) >= 12 and bool(modal or bound or phrase)
def validate_testable(rule: Rule | str) -> bool:
    """Return True when a rule contains a checkable action or modal verb."""
    lowered = _text(rule).lower()
    return any(re.search(r"\b" + re.escape(verb) + r"\b", lowered) for verb in TESTABLE_VERBS)
def _negated_predicate(text: str) -> tuple[bool, str]:
    lowered = text.lower().strip().rstrip(".!;")
    negated = False
    match = re.match(r"^(must not|should not|do not|don't|never|avoid|prohibited|cannot)\s+(.+)$", lowered)
    if match:
        return True, match.group(2).strip()
    match = re.match(r"^(must|should|may|always|required|recommended)\s+(.+)$", lowered)
    if match:
        return False, match.group(2).strip()
    return negated, lowered
def validate_consistency(rules: list[Rule] | list[str]) -> list[str]:
    """Return contradiction messages for negated duplicate predicates and known clashes."""
    texts = [_text(rule) for rule in rules]
    conflicts: list[str] = []
    seen: dict[str, tuple[int, str, bool]] = {}
    for index, text in enumerate(texts):
        negated, predicate = _negated_predicate(text)
        if predicate in seen and seen[predicate][2] != negated:
            conflicts.append(f"Conflict: {seen[predicate][1]} vs {text}")
        else:
            seen.setdefault(predicate, (index, text, negated))
    for i, first in enumerate(texts):
        lower_a = first.lower()
        for second in texts[i + 1:]:
            lower_b = second.lower()
            if ("use https" in lower_a and ("offline" in lower_b or "no network" in lower_b)) or (
                "use https" in lower_b and ("offline" in lower_a or "no network" in lower_a)
            ):
                conflicts.append(f"Conflict: {first} vs {second}")
            elif ("encrypt" in lower_a and "plaintext" in lower_b) or ("encrypt" in lower_b and "plaintext" in lower_a):
                conflicts.append(f"Conflict: {first} vs {second}")
    return conflicts
def validate_completeness(rules: list[Rule] | list[str]) -> list[str]:
    """Return missing required categories for security, validation, and error handling."""
    items = _coerce(rules)
    present = {rule.category for rule in items}
    joined = " ".join(rule.text.lower() for rule in items)
    checks = (
        ("security", any(c in joined for c in ("secret", "encrypt", "auth", "https", "sensitive", "permission", "scope", "token"))),
        ("validation", any(c in joined for c in ("validate", "input", "sanitize", "format", "reject"))),
        ("error-handling", any(c in joined for c in ("error", "exception", "fail", "catch", "recover"))),
    )
    missing: list[str] = []
    for category, keyword_hit in checks:
        if category not in present and not keyword_hit:
            missing.append(f"Missing category: {category}")
    return missing
def validate_rules(rules: list[Rule] | list[str]) -> list[Diagnostic]:
    """Validate specificity, measurability, testability, enums, conflicts, and coverage."""
    items = _coerce(rules)
    diagnostics: list[Diagnostic] = []
    for rule in items:
        if not rule.text:
            diagnostics.append(Diagnostic("E_EMPTY", "error", "Rule text is empty", rule.line))
            continue
        if not validate_specificity(rule):
            diagnostics.append(Diagnostic("E_VAGUE", "error", f"Rule is vague: {rule.text}", rule.line))
        if not validate_measurable(rule):
            diagnostics.append(Diagnostic("E_MEASURABLE", "error", f"Rule is not measurable: {rule.text}", rule.line))
        if not validate_testable(rule):
            diagnostics.append(Diagnostic("E_UNTESTABLE", "error", f"Rule is not testable: {rule.text}", rule.line))
        if rule.category not in CATEGORIES:
            diagnostics.append(Diagnostic("E_CATEGORY", "error", f"Unknown rule category: {rule.category}", rule.line))
        if rule.priority not in PRIORITIES:
            diagnostics.append(Diagnostic("E_PRIORITY", "error", f"Unknown rule priority: {rule.priority}", rule.line))
        if rule.enforcement not in ENFORCEMENTS:
            diagnostics.append(Diagnostic("E_ENFORCEMENT", "error", f"Unknown enforcement: {rule.enforcement}", rule.line))
        if re.search(r"\bnever fail\b", rule.text.lower()):
            diagnostics.append(Diagnostic("W_UNREALISTIC", "warning", f"Rule may be unattainable: {rule.text}", rule.line))
    seen: dict[str, int] = {}
    for rule in items:
        key = re.sub(r"[^a-z0-9]+", " ", rule.text.lower()).strip()
        if key in seen:
            diagnostics.append(Diagnostic("W_REDUNDANT", "warning", f"Redundant rule duplicates line {seen[key]}: {rule.text}", rule.line))
        else:
            seen[key] = rule.line
    for conflict in validate_consistency(items):
        diagnostics.append(Diagnostic("E_CONFLICT", "error", conflict))
    for missing in validate_completeness(items):
        diagnostics.append(Diagnostic("E_INCOMPLETE", "error", missing))
    return diagnostics
def normalize_rules(rules: list[Rule] | list[str]) -> list[Rule]:
    """Normalize spacing, casing, and enum values while removing duplicates."""
    result: list[Rule] = []
    seen: set[str] = set()
    for rule in _coerce(rules):
        canonical = replace(
            rule,
            text=re.sub(r"\s+", " ", rule.text.strip()),
            category=rule.category.lower(),
            priority=rule.priority.lower(),
            enforcement=rule.enforcement.lower(),
        )
        key = canonical.text.lower().rstrip(".!")
        if key not in seen:
            seen.add(key)
            result.append(canonical)
    return result
def document_rules(rules: list[Rule] | list[str]) -> str:
    """Render deterministic Markdown documentation grouped by category."""
    items = _coerce(rules)
    lines = ["## Rules", ""]
    if not items:
        return "\n".join(lines + ["_No rules declared._", ""])
    groups: dict[str, list[Rule]] = {}
    for rule in items:
        groups.setdefault(rule.category, []).append(rule)
    for category, group in groups.items():
        lines.extend([f"### {category.replace('-', ' ').title()}", ""])
        for rule in group:
            box = "x" if rule.checked is True else " "
            suffix = ""
            if rule.condition:
                suffix += f" (when {rule.condition})"
            if rule.consequence:
                suffix += f" — {rule.consequence}"
            lines.append(f"- [{box}] {rule.text}{suffix}")
        lines.append("")
    return "\n".join(lines)
def analyze_rules(content: str) -> RuleReport:
    """Extract and validate the Rules section of a module."""
    rules = extract_rules(content)
    diagnostics: list[Diagnostic] = []
    if not rules and SECTION_HEADING.search(content) is None:
        diagnostics.append(Diagnostic("E_MISSING_SECTION", "error", "Module has no Rules section"))
    diagnostics.extend(validate_rules(rules))
    return RuleReport(tuple(rules), tuple(diagnostics))
```

## Tests

### Input

```yaml
content: |
  ## Rules

  ### Security
  - [ ] Must not expose sensitive data
  - [ ] Must use HTTPS for external calls

  ### Validation
  - [ ] Must validate all inputs

  ### Error Handling
  - [ ] Must handle errors gracefully
```

### Expected

```yaml
valid: true
categories: [security, security, validation, error-handling]
conflicts: []
```

```python
def test_extract_categories_tables_and_checkboxes():
    content = ("## Rules\n\n### Security\n- [ ] Must not expose sensitive data\n"
               "- [x] Must use HTTPS for external calls\n\n### Validation\n- Must validate all inputs\n\n"
               "| Rule | Category | Priority | Enforcement | Condition |\n"
               "|------|----------|----------|-------------|-----------|\n"
               "| Must handle errors gracefully | error-handling | high | must | env == prod |\n")
    rules = extract_rules(content)
    assert [r.category for r in rules] == ["security", "security", "validation", "error-handling"]
    assert rules[0].checked is False and rules[1].checked is True and rules[2].checked is None
    assert rules[1].enforcement == "must" and rules[0].enforcement == "must-not"
    assert rules[3].priority == "high" and rules[3].condition == "env == prod"
def test_predicates_and_vague_rules():
    assert validate_specificity(parse_rule("Must validate inputs before processing"))
    assert not validate_specificity(parse_rule("Must be fast and proper"))
    assert validate_measurable(parse_rule("Must respond within 100ms"))
    assert not validate_measurable(parse_rule("Be nice"))
    assert validate_testable(parse_rule("Must reject invalid payloads"))
    assert infer_enforcement("Never expose secrets") == "must-not"
    assert infer_enforcement("Should log actions") == "should" and infer_enforcement("May provide metrics") == "may"
    assert infer_category("Must use parameterized queries for SQL") == "security"
def test_conflicts_duplicates_completeness_and_report():
    rules = [parse_rule("Must validate all inputs", category="validation"),
             parse_rule("Must not expose sensitive data", category="security"),
             parse_rule("Must handle errors gracefully", category="error-handling")]
    assert validate_consistency(rules) == [] and validate_completeness(rules) == []
    assert validate_rules(rules) == []
    conflict = rules + [parse_rule("Must not validate all inputs", category="validation")]
    assert any(c.startswith("Conflict:") for c in validate_consistency(conflict))
    dup = rules + [parse_rule("Must validate all inputs", category="validation")]
    assert "W_REDUNDANT" in {d.code for d in validate_rules(dup)}
    incomplete = validate_rules([parse_rule("Must log errors", category="logging")])
    assert any(d.code == "E_INCOMPLETE" for d in incomplete)
    unrealistic = validate_rules([parse_rule("Must never fail", category="reliability")])
    assert "W_UNREALISTIC" in {d.code for d in unrealistic}
    report = analyze_rules("## Rules\n\n- Must validate all inputs\n- Must not expose secrets\n- Must handle errors\n")
    assert report.valid and len(report.rules) == 3
    missing = analyze_rules("# M\n\n## Purpose\n\nText.\n")
    assert not missing.valid and missing.diagnostics[0].code == "E_MISSING_SECTION"
def test_normalize_and_document():
    rules = [parse_rule("Must not expose secrets", category="security", checked=False),
             parse_rule("  Must  validate  inputs  ", category="validation", enforcement="MUST"),
             parse_rule("Must not expose secrets", category="security", checked=False)]
    normalized = normalize_rules(rules)
    assert len(normalized) == 2 and normalized[1].text == "Must validate inputs"
    doc = document_rules(normalized)
    assert "### Security" in doc and "- [ ] Must not expose secrets" in doc
    assert "### Validation" in doc and "- [ ] Must validate inputs" in doc
if __name__ == "__main__":
    tests = sorted((name, obj) for name, obj in globals().items() if name.startswith("test_") and callable(obj))
    for name, fn in tests:
        fn()
        print("PASS", name)
    print(f"{len(tests)} rules tests passed")
```

## Examples

### Categorized authentication rules

```markdown
## Rules

### Security
- [ ] Must not store plaintext credentials
- [ ] Must hash credentials with a slow adaptive function
- [ ] Must validate tokens using constant-time comparison
- [ ] Must not expose tokens in URLs

### Validation
- [ ] Must validate email format
- [ ] Must enforce password strength
- [ ] Must limit input length

### Error Handling
- [ ] Must not reveal whether an account exists
- [ ] Must rate limit login attempts
- [ ] Must log authentication failures
```

### Structured rule table

```markdown
## Rules

| Rule | Category | Priority | Enforcement | Condition |
|------|----------|----------|-------------|-----------|
| Must validate all external input | validation | high | must | always |
| Must not log sensitive fields | privacy | critical | must-not | env == production |
| Should set timeouts on API calls | reliability | medium | should | env == production |
```

### Measurable rules

`Must respond within 100ms for cached requests` and `Must retry failed requests at most 3 times` demonstrate quantitative bounds accepted by the measurability check.

### Edge cases

Vague rules such as "Must be fast" fail specificity and measurability checks.
Conflicting rules such as "Must use HTTPS" and "Must work offline" report
`E_CONFLICT`. An incomplete set lacking security, validation, or error handling
reports `E_INCOMPLETE`. A rule such as "Must never fail" receives the
`W_UNREALISTIC` warning.

## Conformance

| Level | Required Behavior | Reference Evidence | Status |
|-------|-------------------|--------------------|--------|
| Basic | Parse checkbox lists, plain bullets, and heading groups | test_extract_categories_tables_and_checkboxes | Required |
| Standard | Validate specificity, measurability, and testability | test_predicates_and_vague_rules | Required |
| Strict | Detect conflicts, duplicates, coverage gaps, and enums | test_conflicts_duplicates_completeness_and_report | Required |
| Extended | Support structured tables, normalization, and grouped documentation | test_normalize_and_document | Required |

## Failure Modes

| Failure | Cause | Detection | Recovery |
|---------|-------|-----------|----------|
| Vague rule | Uses words such as fast, good, or properly | `E_VAGUE` diagnostic | Replace with a measurable bound or concrete action |
| Unmeasurable rule | Lacks modal verb, bound, or measurable phrase | `E_MEASURABLE` diagnostic | State the threshold or observable behavior |
| Untestable rule | Contains no checkable action or modal verb | `E_UNTESTABLE` diagnostic | Name the action, check, or enforcement verb |
| Contradiction | Positive and negated rules share a predicate | `E_CONFLICT` diagnostic | Remove one rule or narrow its condition |
| Incomplete coverage | Missing security, validation, or error-handling rule | `E_INCOMPLETE` diagnostic | Add the missing category of constraint |
| Redundant rule | Duplicate wording after normalization | `W_REDUNDANT` warning | Remove the duplicate entry |
| Unknown enum value | Category, priority, or enforcement outside schema enum | `E_CATEGORY`, `E_PRIORITY`, `E_ENFORCEMENT` | Use a documented enum value |

## Quick Reference

| Item | Syntax or Value | Notes |
|------|-----------------|-------|
| Checkbox rule | `- [ ] Must validate all inputs` | Checked state preserved as true, false, or unknown |
| Plain bullet | `- Must not expose sensitive data` | Accepted for canonical MAM modules |
| Heading group | `### Security` | Sets category context for following rules |
| Table columns | Rule, Category, Priority, Enforcement, Condition | Category maps to schema enum |
| Enforcement set | must, must-not, should, should-not, may, recommended, advisory | Inferred from leading modal phrase |
| Priority set | critical, high, medium, low, info | Inferred when omitted |
| Categories | security, performance, reliability, compliance, style, validation, error-handling, logging, testing, accessibility, privacy, cost | Schema enum |
| Key diagnostic codes | E_VAGUE, E_MEASURABLE, E_UNTESTABLE, E_CONFLICT, E_INCOMPLETE | Stable codes with line numbers |

## Related Modules

- [Purpose](./purpose.mam): Module intent that rules constrain.
- [Capabilities](./capabilities.mam): Environment prerequisites versus behavioral constraints.
- [Permissions](./permissions.mam): Security grants enforced by the sandbox.
- [Tests](./tests.mam): Verification tests that check rule compliance.
- [Outputs](./outputs.mam): Output contracts governed by validation rules.

## References

- [MAM Specification](../SPEC.md): Canonical source format and section ordering.
- [Rules Section Reference](./rules.md): Detailed syntax, examples, and FAQ.
- [Rules JSON Schema](../schema/sections/rules.schema.json): Structured rule entry schema.
- [MAM Section Grammar](../grammar/section-grammar.bnf): Rules content grammar.
- [RFC 2119](https://datatracker.ietf.org/doc/html/rfc2119): Normative modal keyword conventions.
