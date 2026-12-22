---
# MAM Metadata
id: section-tests
name: Tests Section
version: 2.0.0
type: module

author: MAM Team

description: >
  Specifies the Tests section of the MAM source format. The section defines
  the test cases for a module including unit tests, integration tests, and
  edge cases.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - spec
  - section
  - tests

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

# Tests Section

## Purpose

Defines the Tests section of the MAM specification. A module uses this section
to declare how its behavior is verified: structured thought experiments using
Input/Expected pairs or Given/When/Then scenarios, categorized test plans,
fenced test code blocks annotated with a framework, coverage thresholds, and
dependency ordering between tests.

The analyzer extracts the section without confusing fenced code for headings,
parses Markdown test subsections, fenced test blocks, and Markdown tables,
then validates completeness, independence, repeatability, clarity,
automatability, framework and tag enums, timeouts, retry bounds, skip reasons,
dependency cycles, and coverage ranges.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| content | string | Yes | Full MAM module text containing a `## Tests` section |
| tests | list | No | Standalone test strings or `TestCase` records to validate |
| functionality | list | No | Capability or function names that tests must cover |
| strict | bool | No | Promote quality warnings to errors |
| require_section | bool | No | Emit an error when the Tests section is absent |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| tests | list | Parsed `TestCase` records in declaration order |
| blocks | list | Fenced test code blocks with framework metadata |
| coverage | object | Parsed coverage thresholds or schema defaults |
| valid | bool | True when no error-severity diagnostics were emitted |
| errors | list | Error diagnostics with stable codes and line numbers |
| warnings | list | Non-fatal diagnostics for clarity and skipped tests |
| summary | mapping | Counts of tests, blocks, errors, and warnings |

## Capabilities

### extract

Extracts `## Tests` while ignoring headings and bullets inside fenced code
blocks. Parses `### Test Name` subsections, `- Input:` / `- Expected:` pairs,
`- Given:` / `- When:` / `- Then:` scenarios, categorization headings with
bulleted test names, fenced test code blocks, metadata comments, and
Markdown tables.

### validate

Validates test names, duplicates, missing expectations, repeatability
hazards, manual-only phrasing, framework and tag enums, timeout patterns,
retry bounds, skip reasons, dependency existence and cycles, coverage bounds,
Python code syntax, table shape, and completeness against required
functionality.

### document

Renders normalized test cases into a deterministic Markdown test plan and
produces schema-compatible `test-suite` and `TestCase` dictionaries.

## Rules

- Tests must cover all documented behavior and declared capabilities.
- Tests must be independent and must not depend on execution order.
- Tests must be repeatable; avoid clocks, random values, and live services.
- Tests must be automatable with deterministic assertions.
- Tests must be clear: descriptive names and explicit expected outcomes.
- Tests must include edge cases, boundary values, and failure paths.
- Every skipped test must state a skip reason.
- Test code blocks must declare a recognized framework when executed.
- Use timeout values matching `<number><ms|s|m>` and retries from 0 to 10.
- Coverage thresholds must stay between 0 and 100 percent.
- Tests must be versioned with the module and run quickly in CI.

## Workflow

```mermaid
flowchart TD
    A[MAM Content] --> B[Locate Tests Section]
    B --> C{Section Found?}
    C -->|No| D[Report Missing Section]
    C -->|Yes| E[Parse Headings Tests Blocks Tables]
    E --> F[Parse Directives and Coverage]
    F --> G[Validate Clarity Independence Repeatability]
    G --> H[Validate Enums Timeouts Dependencies]
    H --> I[Check Completeness Against Functionality]
    I --> J[Build Report and Schema Records]
    J --> K[Render Test Plan]
```

## Python

```python
"""Tests section extractor, validator, coverage model, and documenter."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Iterable, Sequence
import ast
import json
import re

SUITE_FRAMEWORKS = frozenset(
    {"pytest", "unittest", "jest", "mocha", "vitest", "cargo-test",
     "go-test", "rspec", "junit"}
)
BLOCK_FRAMEWORKS = SUITE_FRAMEWORKS | frozenset(
    {"playwright", "cypress", "selenium", "k6", "locust"}
)
VALID_TAGS = frozenset(
    {"unit", "integration", "e2e", "smoke", "regression", "performance",
     "security", "slow", "flaky", "skip", "focus", "mocked"}
)
VALID_PRIORITIES = ("p0", "p1", "p2", "p3")
BLOCK_LANGUAGES = frozenset(
    {"python", "py", "javascript", "js", "typescript", "ts", "rust", "go",
     "shell", "yaml", "json"}
)
PYTHON_LANGUAGES = frozenset({"python", "py"})
FENCE_RE = re.compile(r"^ {0,3}(?P<fence>`{3,}|~{3,})(?P<info>.*)$")
SECTION_RE = re.compile(r"^##\s+Tests\s*$", re.IGNORECASE)
STOP_HEADING_RE = re.compile(r"^#{1,2}\s+\S")
SUBHEADING_RE = re.compile(r"^###\s+(?P<name>.+?)\s*$")
DIRECTIVE_RE = re.compile(r"^\s*[-*+]\s+(?P<key>[A-Za-z][A-Za-z ]*?)\s*:\s*(?P<value>.*)$")
BULLET_RE = re.compile(r"^\s*[-*+]\s+(?P<value>.+?)\s*$")
META_RE = re.compile(
    r"^\s*(?:#|//)\s*@mam(?::|\.)(?P<key>[A-Za-z_][A-Za-z0-9_.-]*)"
    r"\s*=\s*(?P<value>.+?)\s*$"
)
TIMEOUT_RE = re.compile(r"^\d+(?:ms|s|m)$")
COVERAGE_RE = re.compile(
    r"(?i)^\s*[-*+]\s*(?:coverage|min coverage)\s*:\s*(?P<value>.+?)\s*$"
)
NON_REPEATABLE_RE = re.compile(
    r"(?i)\b(?:random|now\(\)|today|uuid4?|time\.time|datetime\.now|"
    r"date\.now|math\.random|current time|live api)\b"
)
UNSAFE_FRAMEWORK_TAGS = VALID_TAGS


@dataclass(frozen=True)
class Diagnostic:
    """A single structured diagnostic emitted by the Tests analyzer."""

    severity: str
    code: str
    message: str
    line: int = 0
    test: str = ""

    def format(self) -> str:
        """Return a stable single-line diagnostic representation."""

        location = f" line {self.line}" if self.line else ""
        return f"[{self.severity}] {self.code}{location}: {self.message}"


@dataclass(frozen=True)
class CoverageConfig:
    """Coverage thresholds mirroring the Tests section schema defaults."""

    min_line_coverage: float = 80.0
    min_branch_coverage: float = 75.0
    min_function_coverage: float = 90.0
    exclude_patterns: tuple[str, ...] = ()
    fail_on_decrease: bool = True

    def to_dict(self) -> dict[str, Any]:
        """Return only schema-permitted coverage keys."""

        record: dict[str, Any] = {
            "min_line_coverage": self.min_line_coverage,
            "min_branch_coverage": self.min_branch_coverage,
            "min_function_coverage": self.min_function_coverage,
            "fail_on_decrease": self.fail_on_decrease,
        }
        if self.exclude_patterns:
            record["exclude_patterns"] = list(self.exclude_patterns)
        return record


@dataclass(frozen=True)
class TestCase:
    """A single extracted or supplied test case."""

    name: str
    description: str = ""
    given: tuple[str, ...] = ()
    when: str = ""
    then: tuple[str, ...] = ()
    tags: tuple[str, ...] = ()
    priority: str = "p2"
    skip: bool = False
    timeout: str = ""
    source: str = "markdown"
    structured: bool = True
    input_value: str = ""
    expected: str = ""
    code: str = ""
    framework: str = ""
    retries: int = 0
    skip_reason: str = ""
    depends_on: tuple[str, ...] = ()
    line: int = 0

    def searchable_text(self) -> str:
        """Return lowercased text used by completeness and quality heuristics."""

        parts = [
            self.name, self.description, self.input_value, self.expected,
            self.when, self.code, " ".join(self.given), " ".join(self.then),
        ]
        return " ".join(parts).lower()


@dataclass(frozen=True)
class TestBlock:
    """A fenced code block extracted from the Tests section."""

    index: int
    language: str
    value: str
    start_line: int
    end_line: int
    title: str = ""
    framework: str = ""
    tags: tuple[str, ...] = ()
    timeout: str = ""
    retries: int = 0
    skip: bool = False
    skip_reason: str = ""
    depends_on: tuple[str, ...] = ()
    expected_output: str = ""


@dataclass(frozen=True)
class TestReport:
    """Aggregated extraction, validation, and documentation report."""

    tests: tuple[TestCase, ...]
    blocks: tuple[TestBlock, ...]
    coverage: CoverageConfig
    diagnostics: tuple[Diagnostic, ...]
    section_found: bool = True
    section_line: int = 0

    @property
    def errors(self) -> tuple[Diagnostic, ...]:
        """Return error-severity diagnostics."""

        return tuple(d for d in self.diagnostics if d.severity == "error")

    @property
    def warnings(self) -> tuple[Diagnostic, ...]:
        """Return warning-severity diagnostics."""

        return tuple(d for d in self.diagnostics if d.severity == "warning")

    @property
    def valid(self) -> bool:
        """Return True when no error diagnostics were emitted."""

        return not self.errors

    @property
    def summary(self) -> dict[str, int]:
        """Return deterministic aggregate counts for reporting."""

        return {
            "tests": len(self.tests),
            "blocks": len(self.blocks),
            "errors": len(self.errors),
            "warnings": len(self.warnings),
        }


def _extract_section(content: str, name: str) -> tuple[list[tuple[int, str]], int, bool]:
    """Collect lines of a level-two section, ignoring fenced content."""

    target = re.compile(rf"^##\s+{re.escape(name)}\s*$", re.IGNORECASE)
    lines = content.splitlines()
    collected: list[tuple[int, str]] = []
    collecting = False
    found = False
    start_line = 0
    fence_char = ""
    fence_len = 0
    for number, line in enumerate(lines, 1):
        fence = FENCE_RE.match(line)
        if fence:
            marker = fence.group("fence")
            if not collecting:
                continue
            if not fence_char:
                fence_char, fence_len = marker[0], len(marker)
            elif marker[0] == fence_char and len(marker) >= fence_len:
                if not fence.group("info").strip():
                    fence_char, fence_len = "", 0
            collected.append((number, line))
            continue
        if not collecting:
            if target.match(line.rstrip()):
                collecting = True
                found = True
                start_line = number
            continue
        if not fence_char and STOP_HEADING_RE.match(line):
            break
        collected.append((number, line))
    return collected, start_line, found


def _parse_info_attributes(remainder: str) -> dict[str, str]:
    """Parse key=value attributes from a fence info string."""

    attrs: dict[str, str] = {}
    for attr in re.finditer(
        r"([A-Za-z_][A-Za-z0-9_-]*)=(?:\"([^\"]*)\"|'([^']*)'|([^\s]+))",
        remainder,
    ):
        value = next((group for group in attr.groups()[1:] if group is not None), "")
        attrs[attr.group(1).lower()] = value
    return attrs


def _parse_fences(
    section_lines: Sequence[tuple[int, str]],
) -> tuple[list[TestBlock], list[Diagnostic]]:
    """Parse fenced test code blocks and metadata from section lines."""

    blocks: list[TestBlock] = []
    diagnostics: list[Diagnostic] = []
    in_block = False
    fence_char = ""
    fence_len = 0
    language = ""
    attrs: dict[str, str] = {}
    start_line = 0
    buffer: list[str] = []
    for number, line in section_lines:
        fence = FENCE_RE.match(line)
        if not in_block:
            if not fence:
                continue
            marker = fence.group("fence")
            info = fence.group("info").strip()
            language = info.split()[0].lower() if info else ""
            attrs = _parse_info_attributes(info[len(language) :] if language else info)
            fence_char, fence_len = marker[0], len(marker)
            in_block = True
            start_line = number
            buffer = []
            continue
        if fence and fence.group("fence")[0] == fence_char:
            marker = fence.group("fence")
            if len(marker) >= fence_len and not fence.group("info").strip():
                index = len(blocks)
                if not language:
                    diagnostics.append(
                        Diagnostic(
                            "error",
                            "MISSING_LANGUAGE",
                            "Test code block has no language identifier",
                            start_line,
                        )
                    )
                else:
                    merged = dict(attrs)
                    for body_line in buffer:
                        match = META_RE.match(body_line)
                        if match:
                            merged[match.group("key").lower()] = match.group("value").strip()
                    try:
                        retries = int(merged.get("retries", "0"))
                    except ValueError:
                        retries = -1
                    raw_tags = merged.get("tags", "")
                    tags = tuple(
                        part.strip().strip("[]'\"")
                        for part in raw_tags.split(",")
                        if part.strip().strip("[]'\"")
                    )
                    depends = tuple(
                        part.strip()
                        for part in merged.get("depends_on", "").split(",")
                        if part.strip()
                    )
                    skip = merged.get("skip", "false").strip().lower() in ("true", "yes", "1")
                    blocks.append(
                        TestBlock(
                            index=index,
                            language=language,
                            value="\n".join(buffer),
                            start_line=start_line,
                            end_line=number,
                            title=merged.get("title", ""),
                            framework=merged.get("framework", "").lower(),
                            tags=tags,
                            timeout=merged.get("timeout", ""),
                            retries=retries,
                            skip=skip,
                            skip_reason=merged.get("skip_reason", merged.get("skip-reason", "")),
                            depends_on=depends,
                            expected_output=merged.get("expected_output", ""),
                        )
                    )
                in_block = False
                buffer = []
                continue
        buffer.append(line)
    if in_block:
        diagnostics.append(
            Diagnostic(
                "error",
                "UNTERMINATED_BLOCK",
                "Fenced test code block is not terminated",
                start_line,
            )
        )
    return blocks, diagnostics


def _parse_markdown_tests(
    section_lines: Sequence[tuple[int, str]],
) -> tuple[list[TestCase], list[Diagnostic], CoverageConfig | None, list[str]]:
    """Parse Markdown test subsections and directives outside code fences."""

    tests: list[TestCase] = []
    diagnostics: list[Diagnostic] = []
    coverage: CoverageConfig | None = None
    table_lines: list[tuple[int, str]] = []
    current_name = ""
    current_line = 0
    directives: list[tuple[str, str, int]] = []
    bullets: list[tuple[str, int]] = []
    in_fence = False
    fence_char = ""
    fence_len = 0

    def flush_table() -> None:
        nonlocal table_lines
        if not table_lines:
            return
        rows = [line for _, line in table_lines]
        start = table_lines[0][0]
        cells = [[c.strip() for c in row.strip().strip("|").split("|")] for row in rows]
        if len(cells) < 2:
            diagnostics.append(
                Diagnostic("error", "MALFORMED_TABLE", "Table requires a header and separator row", start)
            )
            table_lines = []
            return
        width = len(cells[0])
        if not 2 <= width <= 6:
            diagnostics.append(
                Diagnostic("error", "MALFORMED_TABLE", "Test table must have 2 to 6 columns", start)
            )
        if not all(re.fullmatch(r":?-{2,}:?", cell) for cell in cells[1]):
            diagnostics.append(
                Diagnostic("error", "MALFORMED_TABLE", "Table separator row is malformed", start)
            )
        for line_number, row in table_lines[2:]:
            row_cells = [c.strip() for c in row.strip().strip("|").split("|")]
            if len(row_cells) != width:
                diagnostics.append(
                    Diagnostic(
                        "error",
                        "MALFORMED_ROW",
                        f"Row has {len(row_cells)} cells, expected {width}",
                        line_number,
                    )
                )
        headers = [cell.lower() for cell in cells[0]]
        if "name" in headers and "expected" in headers:
            name_idx = headers.index("name")
            expected_idx = headers.index("expected")
            input_idx = headers.index("input") if "input" in headers else None
            for line_number, row in table_lines[2:]:
                row_cells = [c.strip() for c in row.strip().strip("|").split("|")]
                if len(row_cells) != width:
                    continue
                name = row_cells[name_idx]
                expected = row_cells[expected_idx]
                input_value = row_cells[input_idx] if input_idx is not None else ""
                tests.append(
                    TestCase(
                        name=name or f"table_test_{line_number}",
                        expected=expected,
                        input_value=input_value,
                        source="table",
                        structured=True,
                        line=line_number,
                    )
                )
        table_lines = []

    def flush_subsection() -> None:
        nonlocal current_name, current_line, directives, bullets
        if not current_name and not directives and not bullets:
            return
        if directives:
            fields: dict[str, list[str]] = {}
            tags: list[str] = []
            for key, value, line in directives:
                normalized = key.strip().lower()
                fields.setdefault(normalized, []).append(value)
                if normalized == "tags":
                    tags.extend(part.strip() for part in value.split(",") if part.strip())
            name = current_name or (bullets[0][0] if bullets else "unnamed_test")
            given = tuple(fields.get("given", []))
            then = tuple(fields.get("then", []))
            skip = bool(fields.get("skip"))
            timeout = (fields.get("timeout") or [""])[0].strip()
            priority = (fields.get("priority") or ["p2"])[0].strip().lower()
            depends = tuple(
                part.strip()
                for value in fields.get("depends on", []) + fields.get("depends_on", [])
                for part in value.split(",")
                if part.strip()
            )
            tests.append(
                TestCase(
                    name=name,
                    description=" ".join(fields.get("description", [])),
                    given=given,
                    when=(fields.get("when") or [""])[0],
                    then=then,
                    tags=tuple(tags),
                    priority=priority,
                    skip=skip,
                    timeout=timeout,
                    source="markdown",
                    structured=True,
                    input_value=(fields.get("input") or [""])[0],
                    expected=(fields.get("expected") or [""])[0],
                    skip_reason=" ".join(fields.get("skip", [])),
                    depends_on=depends,
                    line=current_line or (directives[0][2] if directives else 0),
                )
            )
        else:
            for value, line in bullets:
                tests.append(
                    TestCase(
                        name=value,
                        source="markdown",
                        structured=False,
                        tags=(current_name.lower().replace(" ", "-"),) if current_name else (),
                        line=line,
                    )
                )
        current_name = ""
        current_line = 0
        directives = []
        bullets = []

    for number, line in section_lines:
        fence = FENCE_RE.match(line)
        if fence:
            flush_table()
            flush_subsection()
            marker = fence.group("fence")
            if not in_fence:
                in_fence = True
                fence_char, fence_len = marker[0], len(marker)
            elif marker[0] == fence_char and len(marker) >= fence_len:
                in_fence = False
            continue
        if in_fence:
            continue
        if line.strip().startswith("|"):
            table_lines.append((number, line))
            continue
        if table_lines:
            flush_table()
        sub = SUBHEADING_RE.match(line)
        if sub:
            flush_subsection()
            current_name = sub.group("name").strip()
            current_line = number
            continue
        cov = COVERAGE_RE.match(line)
        if cov:
            raw = cov.group("value")
            numbers: dict[str, float] = {}
            for part in raw.replace(";", ",").split(","):
                piece = part.strip()
                if not piece:
                    continue
                if "=" in piece:
                    key, value = piece.split("=", 1)
                    numbers[key.strip().lower()] = float(value.strip().rstrip("%")) if value.strip().rstrip("%").replace(".", "", 1).isdigit() else -1.0
                else:
                    try:
                        numbers["line"] = float(piece.rstrip("%"))
                    except ValueError:
                        numbers["line"] = -1.0
            if any(value < 0 or value > 100 for value in numbers.values()):
                diagnostics.append(
                    Diagnostic("error", "INVALID_COVERAGE", f"Coverage value out of range: {raw!r}", number)
                )
            else:
                coverage = CoverageConfig(
                    min_line_coverage=numbers.get("line", 80.0),
                    min_branch_coverage=numbers.get("branch", 75.0),
                    min_function_coverage=numbers.get("function", 90.0),
                )
            continue
        directive = DIRECTIVE_RE.match(line)
        if directive:
            key = directive.group("key").strip().lower()
            value = directive.group("value").strip()
            if key in ("input", "expected", "given", "when", "then", "tags",
                       "priority", "skip", "timeout", "description", "depends on",
                       "depends_on"):
                directives.append((key, value, number))
                continue
        bullet = BULLET_RE.match(line)
        if bullet:
            bullets.append((bullet.group("value"), number))
    flush_table()
    flush_subsection()
    return tests, diagnostics, coverage, []


def parse_tests(content: str) -> TestReport:
    """Extract and parse the Tests section into a structured report."""

    section_lines, start_line, found = _extract_section(content, "Tests")
    if not found:
        return TestReport(
            tests=(),
            blocks=(),
            coverage=CoverageConfig(),
            diagnostics=(
                Diagnostic("warning", "MISSING_SECTION", "No ## Tests section found"),
            ),
            section_found=False,
        )
    tests, diagnostics, coverage, _ = _parse_markdown_tests(section_lines)
    blocks, block_issues = _parse_fences(section_lines)
    diagnostics.extend(block_issues)
    return TestReport(
        tests=tuple(tests),
        blocks=tuple(blocks),
        coverage=coverage or CoverageConfig(),
        diagnostics=tuple(diagnostics),
        section_found=True,
        section_line=start_line,
    )


def extract_tests(content: str) -> list[TestCase]:
    """Return Markdown test cases extracted from the Tests section."""

    return list(parse_tests(content).tests)


def _coerce_test_cases(items: Iterable[TestCase | dict[str, Any] | str]) -> list[TestCase]:
    """Coerce strings, dictionaries, or TestCase records into TestCase objects."""

    cases: list[TestCase] = []
    for item in items:
        if isinstance(item, TestCase):
            cases.append(item)
        elif isinstance(item, dict):
            allowed = {
                "name", "description", "given", "when", "then", "tags",
                "priority", "skip", "timeout", "input_value", "expected",
                "code", "framework", "retries", "skip_reason", "depends_on",
                "source", "structured", "line",
            }
            data = {key: value for key, value in item.items() if key in allowed}
            data.setdefault("name", "")
            for key in ("given", "then", "tags", "depends_on"):
                if key in data and isinstance(data[key], list):
                    data[key] = tuple(data[key])
            cases.append(TestCase(**data))
        else:
            text = str(item).strip()
            input_value = ""
            expected = ""
            if text.lower().startswith("input:"):
                input_value = text.split(":", 1)[1].strip()
                text = f"test_case_{len(cases) + 1}"
            elif text.lower().startswith("expected:"):
                expected = text.split(":", 1)[1].strip()
                text = f"test_case_{len(cases) + 1}"
            cases.append(
                TestCase(
                    name=text,
                    input_value=input_value,
                    expected=expected,
                    structured=bool(input_value or expected),
                    source="string",
                )
            )
    return cases


def validate_completeness(
    tests: Sequence[TestCase | dict[str, Any] | str],
    functionality: Iterable[str],
) -> list[str]:
    """Return missing functionality names not mentioned by any test."""

    cases = _coerce_test_cases(tests)
    corpus = " \n".join(case.searchable_text() for case in cases)
    missing: list[str] = []
    for item in functionality:
        needle = str(item).strip().lower()
        if needle and needle not in corpus:
            missing.append(f"Missing tests for: {item}")
    return missing


def validate_independence(
    tests: Sequence[TestCase | dict[str, Any] | str],
) -> list[str]:
    """Return duplicate-name and self-dependency issues across tests."""

    cases = _coerce_test_cases(tests)
    issues: list[str] = []
    seen: dict[str, int] = {}
    for case in cases:
        key = case.name.strip().lower()
        seen[key] = seen.get(key, 0) + 1
        if seen[key] == 2:
            issues.append(f"Duplicate test: {case.name}")
        if case.name in case.depends_on:
            issues.append(f"Test depends on itself: {case.name}")
    return issues


def repeatability_issues(tests: Sequence[TestCase | dict[str, Any] | str]) -> list[str]:
    """Return repeatability issues caused by nondeterministic markers."""

    cases = _coerce_test_cases(tests)
    issues: list[str] = []
    for case in cases:
        match = NON_REPEATABLE_RE.search(case.searchable_text())
        if match:
            issues.append(f"Non-repeatable test {case.name!r}: uses {match.group(0)!r}")
    return issues


def validate_repeatable(tests: Sequence[TestCase | dict[str, Any] | str]) -> bool:
    """Return True when no test references clocks, randomness, or live state."""

    return not repeatability_issues(tests)


def validate_clarity(tests: Sequence[TestCase | dict[str, Any] | str]) -> list[str]:
    """Return issues for short names or missing expected outcomes."""

    cases = _coerce_test_cases(tests)
    issues: list[str] = []
    for case in cases:
        if len(case.name.strip()) < 5:
            issues.append(f"Test name too short: {case.name}")
        if not case.name.strip():
            issues.append("Empty test name")
        if case.structured:
            has_expectation = bool(case.expected.strip() or case.then)
            if not has_expectation:
                issues.append(f"Missing expected result: {case.name}")
    return issues


def validate_automatable(tests: Sequence[TestCase | dict[str, Any] | str]) -> list[str]:
    """Return issues when tests rely on manual or human verification."""

    cases = _coerce_test_cases(tests)
    issues: list[str] = []
    manual_markers = ("manual", "human", "visually", "by hand")
    for case in cases:
        haystack = f"{case.name} {case.input_value} {case.expected} {case.description}".lower()
        for marker in manual_markers:
            if re.search(rf"\b{marker}\b", haystack):
                issues.append(f"Test not automatable: {case.name}")
                break
        if case.structured and not case.expected.strip() and not case.then and not case.code:
            issues.append(f"Test has no automatable assertion: {case.name}")
    return issues


def _cycle_issues(cases: Sequence[TestCase]) -> list[str]:
    """Detect dependency cycles among named tests."""

    graph = {case.name: list(case.depends_on) for case in cases}
    issues: list[str] = []
    visiting: set[str] = set()
    visited: set[str] = set()

    def visit(node: str, path: list[str]) -> None:
        if node in visiting:
            cycle = " -> ".join(path[path.index(node) :] + [node])
            issues.append(f"Dependency cycle: {cycle}")
            return
        if node in visited or node not in graph:
            return
        visiting.add(node)
        for target in graph[node]:
            visit(target, path + [node])
        visiting.remove(node)
        visited.add(node)

    for name in graph:
        visit(name, [])
    return issues


def _validate_case(case: TestCase) -> list[Diagnostic]:
    """Validate one TestCase and return diagnostics."""

    issues: list[Diagnostic] = []
    name = case.name.strip()
    if not name:
        issues.append(Diagnostic("error", "EMPTY_TEST_NAME", "Test case name is empty", case.line))
    elif len(name) > 256:
        issues.append(Diagnostic("error", "TEST_NAME_TOO_LONG", f"Test name exceeds 256 characters", case.line, name))
    if case.priority not in VALID_PRIORITIES:
        issues.append(
            Diagnostic("error", "INVALID_PRIORITY", f"Priority {case.priority!r} must be p0, p1, p2, or p3", case.line, name)
        )
    if case.timeout and not TIMEOUT_RE.match(case.timeout):
        issues.append(
            Diagnostic("error", "INVALID_TIMEOUT", f"Timeout {case.timeout!r} must match <number><ms|s|m>", case.line, name)
        )
    if case.skip and not case.skip_reason.strip():
        issues.append(
            Diagnostic("warning", "SKIP_WITHOUT_REASON", f"Skipped test {name!r} has no reason", case.line, name)
        )
    if case.skip:
        issues.append(
            Diagnostic("warning", "SKIPPED_TEST", f"Test {name!r} is skipped", case.line, name)
        )
    if case.code.strip():
        issues.extend(_validate_code(case.code, "python", case.line))
    return issues


def _validate_code(code: str, language: str, line: int = 0) -> list[Diagnostic]:
    """Validate a Python test code block and shared code quality markers."""

    issues: list[Diagnostic] = []
    if not code.strip():
        issues.append(Diagnostic("error", "EMPTY_TEST_BLOCK", "Test code block is empty", line))
        return issues
    if language in PYTHON_LANGUAGES:
        try:
            ast.parse(code)
        except SyntaxError as exc:
            issues.append(
                Diagnostic(
                    "error",
                    "INVALID_TEST_SYNTAX",
                    f"Python syntax error in test code: {exc.msg}",
                    line + (exc.lineno or 1) - 1,
                )
            )
    match = NON_REPEATABLE_RE.search(code)
    if match:
        issues.append(
            Diagnostic(
                "warning",
                "NON_REPEATABLE_CODE",
                f"Test code uses nondeterministic marker {match.group(0)!r}",
                line,
            )
        )
    return issues


def _validate_block(block: TestBlock) -> list[Diagnostic]:
    """Validate a fenced test block and return diagnostics."""

    issues: list[Diagnostic] = []
    if block.language not in BLOCK_LANGUAGES:
        issues.append(
            Diagnostic("error", "INVALID_BLOCK_LANGUAGE", f"Language {block.language!r} is not allowed in Tests", block.start_line)
        )
    if block.framework and block.framework not in BLOCK_FRAMEWORKS:
        issues.append(
            Diagnostic("error", "INVALID_FRAMEWORK", f"Framework {block.framework!r} is not recognized", block.start_line)
        )
    if not block.framework and block.language in PYTHON_LANGUAGES:
        if "pytest" in block.value or "raises" in block.value:
            inferred = "pytest"
        elif "unittest" in block.value:
            inferred = "unittest"
        else:
            inferred = ""
    else:
        inferred = block.framework
    for tag in block.tags:
        if tag not in VALID_TAGS:
            issues.append(
                Diagnostic("error", "INVALID_TEST_TAG", f"Tag {tag!r} is not a recognized test tag", block.start_line)
            )
    if block.timeout and not TIMEOUT_RE.match(block.timeout):
        issues.append(
            Diagnostic("error", "INVALID_TIMEOUT", f"Timeout {block.timeout!r} must match <number><ms|s|m>", block.start_line)
        )
    if block.retries < 0 or block.retries > 10:
        issues.append(
            Diagnostic("error", "INVALID_RETRIES", f"Retries must be between 0 and 10, got {block.retries}", block.start_line)
        )
    if block.skip and not block.skip_reason.strip():
        issues.append(
            Diagnostic("error", "SKIP_REASON_MISSING", "Skipped test block must declare skip_reason", block.start_line)
        )
    if block.skip:
        issues.append(
            Diagnostic("warning", "SKIPPED_TEST", "Test block is marked skip", block.start_line)
        )
    issues.extend(_validate_code(block.value, block.language, block.start_line))
    if block.language == "json":
        try:
            json.loads(block.value)
        except json.JSONDecodeError as exc:
            issues.append(
                Diagnostic("error", "INVALID_TEST_BLOCK", f"JSON fixture is invalid: {exc.msg}", block.start_line + exc.lineno - 1)
            )
    return issues


def validate_tests(
    tests: Sequence[TestCase | dict[str, Any] | str],
    functionality: Iterable[str] | None = None,
) -> list[str]:
    """Return a deterministic list of validation issues for supplied tests."""

    cases = _coerce_test_cases(tests)
    issues: list[str] = []
    issues.extend(validate_independence(cases))
    issues.extend(validate_clarity(cases))
    issues.extend(validate_automatable(cases))
    issues.extend(repeatability_issues(cases))
    issues.extend(_cycle_issues(cases))
    names = {case.name for case in cases}
    for case in cases:
        for dependency in case.depends_on:
            if dependency not in names:
                issues.append(f"Missing dependency {dependency!r} for {case.name}")
        if case.priority not in VALID_PRIORITIES:
            issues.append(f"Invalid priority {case.priority!r} for {case.name}")
        if case.timeout and not TIMEOUT_RE.match(case.timeout):
            issues.append(f"Invalid timeout {case.timeout!r} for {case.name}")
    if functionality is not None:
        issues.extend(validate_completeness(cases, functionality))
    return issues


def assess_tests(
    content: str,
    functionality: Iterable[str] | None = None,
    *,
    strict: bool = False,
    require_section: bool = False,
) -> TestReport:
    """Extract, parse, and validate the Tests section of a MAM module."""

    section_lines, start_line, found = _extract_section(content, "Tests")
    if not found:
        severity = "error" if require_section else "warning"
        return TestReport(
            tests=(),
            blocks=(),
            coverage=CoverageConfig(),
            diagnostics=(Diagnostic(severity, "MISSING_SECTION", "No ## Tests section found"),),
            section_found=False,
        )
    if not any(line.strip() for _, line in section_lines):
        return TestReport(
            tests=(),
            blocks=(),
            coverage=CoverageConfig(),
            diagnostics=(Diagnostic("error", "EMPTY_SECTION", "Tests section is empty", start_line),),
            section_found=True,
            section_line=start_line,
        )
    tests, diagnostics, coverage, _ = _parse_markdown_tests(section_lines)
    blocks, block_issues = _parse_fences(section_lines)
    diagnostics.extend(block_issues)
    for case in tests:
        diagnostics.extend(_validate_case(case))
    for block in blocks:
        diagnostics.extend(_validate_block(block))
    all_names = [case.name for case in tests] + [b.title for b in blocks if b.title]
    for case in tests:
        for dependency in case.depends_on:
            if dependency not in all_names:
                diagnostics.append(
                    Diagnostic(
                        "error",
                        "MISSING_DEPENDENCY",
                        f"Test {case.name!r} depends on unknown test {dependency!r}",
                        case.line,
                        case.name,
                    )
                )
    for block in blocks:
        for dependency in block.depends_on:
            if dependency not in all_names:
                diagnostics.append(
                    Diagnostic(
                        "error",
                        "MISSING_DEPENDENCY",
                        f"Test block depends on unknown test {dependency!r}",
                        block.start_line,
                    )
                )
    seen: dict[str, int] = {}
    for case in tests:
        key = case.name.strip().lower()
        seen[key] = seen.get(key, 0) + 1
        if seen[key] == 2:
            diagnostics.append(
                Diagnostic("error", "DUPLICATE_TEST", f"Duplicate test name {case.name!r}", case.line, case.name)
            )
    for issue in _cycle_issues(tests):
        diagnostics.append(Diagnostic("error", "DEPENDENCY_CYCLE", issue))
    for issue in repeatability_issues(tests):
        diagnostics.append(Diagnostic("error", "NON_REPEATABLE_TEST", issue))
    for issue in validate_automatable(tests):
        diagnostics.append(Diagnostic("error", "MANUAL_TEST", issue))
    for issue in validate_clarity(tests):
        if issue.startswith("Missing expected result"):
            diagnostics.append(Diagnostic("error", "MISSING_EXPECTATION", issue))
        else:
            diagnostics.append(Diagnostic("error", "TEST_NAME_ISSUE", issue))
    for case in tests:
        if not case.structured:
            diagnostics.append(
                Diagnostic(
                    "warning",
                    "UNDOCUMENTED_EXPECTATION",
                    f"Plan entry {case.name!r} has no explicit expected outcome",
                    case.line,
                    case.name,
                )
            )
    if functionality is not None:
        for issue in validate_completeness(tests, functionality):
            diagnostics.append(Diagnostic("error", "MISSING_COVERAGE", issue))
    if not tests and not blocks and not any(d.severity == "error" for d in diagnostics):
        diagnostics.append(
            Diagnostic("error", "NO_TESTS", "Tests section declares no tests or test blocks", start_line)
        )
    if strict:
        diagnostics = [
            Diagnostic("error", d.code, d.message, d.line, d.test)
            if d.severity == "warning"
            else d
            for d in diagnostics
        ]
    return TestReport(
        tests=tuple(tests),
        blocks=tuple(blocks),
        coverage=coverage or CoverageConfig(),
        diagnostics=tuple(diagnostics),
        section_found=True,
        section_line=start_line,
    )


def document_tests(
    source: str | Sequence[TestCase],
    title: str = "Test Plan",
) -> str:
    """Render test cases into a deterministic Markdown test plan."""

    if isinstance(source, str):
        cases = extract_tests(source)
    else:
        cases = _coerce_test_cases(source)
    lines = [f"## {title}", ""]
    if not cases:
        lines.extend(["No tests declared.", ""])
        return "\n".join(lines)
    for case in cases:
        lines.append(f"### {case.name}")
        lines.append("")
        if case.description:
            lines.append(case.description)
            lines.append("")
        if case.input_value:
            lines.append(f"- Input: {case.input_value}")
        for item in case.given:
            lines.append(f"- Given: {item}")
        if case.when:
            lines.append(f"- When: {case.when}")
        if case.expected:
            lines.append(f"- Expected: {case.expected}")
        for item in case.then:
            lines.append(f"- Then: {item}")
        if case.tags:
            lines.append(f"- Tags: {', '.join(case.tags)}")
        if case.timeout:
            lines.append(f"- Timeout: {case.timeout}")
        lines.append("")
    return "\n".join(lines).rstrip() + "\n"


def to_schema_suite(
    source: str | Sequence[TestCase],
    name: str = "Module Tests",
    framework: str = "pytest",
) -> dict[str, Any]:
    """Convert test cases into a schema-compatible test-suite dictionary."""

    if isinstance(source, str):
        report = parse_tests(source)
        cases = list(report.tests)
        coverage = report.coverage
        blocks = list(report.blocks)
    else:
        cases = _coerce_test_cases(source)
        coverage = CoverageConfig()
        blocks = []
    records: list[dict[str, Any]] = []
    for case in cases:
        record: dict[str, Any] = {
            "name": case.name[:256],
            "priority": case.priority if case.priority in VALID_PRIORITIES else "p2",
            "skip": case.skip,
        }
        if case.description:
            record["description"] = case.description[:512]
        if case.given:
            record["given"] = list(case.given)
        if case.when:
            record["when"] = case.when
        if case.then:
            record["then"] = list(case.then)
        if case.tags:
            record["tags"] = list(case.tags)
        if case.timeout:
            record["timeout"] = case.timeout
        records.append(record)
    for block in blocks:
        record = {
            "name": (block.title or f"test_block_{block.index + 1}")[:256],
            "priority": "p2",
            "skip": block.skip,
        }
        if block.framework in BLOCK_FRAMEWORKS:
            record["tags"] = list(block.tags)
        records.append(record)
    suite: dict[str, Any] = {
        "type": "test-suite",
        "name": name[:128],
        "framework": framework if framework in SUITE_FRAMEWORKS else "pytest",
        "tests": records if records else [{"name": "no_tests_declared", "priority": "p2", "skip": True}],
        "coverage": coverage.to_dict(),
    }
    return suite


def validate_suite_record(record: dict[str, Any]) -> list[str]:
    """Validate a schema-shaped test-suite dictionary."""

    issues: list[str] = []
    if record.get("type") != "test-suite":
        issues.append("Suite type must be 'test-suite'")
    name = record.get("name", "")
    if not isinstance(name, str) or not 1 <= len(name) <= 128:
        issues.append("Suite name must be 1 to 128 characters")
    if record.get("framework") not in SUITE_FRAMEWORKS:
        issues.append("Suite framework is not recognized")
    tests = record.get("tests")
    if not isinstance(tests, list) or not tests:
        issues.append("Suite must contain at least one test")
    else:
        for test in tests:
            allowed = {"name", "description", "given", "when", "then", "tags",
                       "priority", "skip", "timeout"}
            extra = set(test) - allowed
            if extra:
                issues.append(f"Test {test.get('name')!r} has unknown fields: {sorted(extra)}")
            if test.get("priority") not in VALID_PRIORITIES:
                issues.append(f"Test {test.get('name')!r} has invalid priority")
    coverage = record.get("coverage", {})
    for key in ("min_line_coverage", "min_branch_coverage", "min_function_coverage"):
        value = coverage.get(key)
        if value is not None and not isinstance(value, (int, float)):
            issues.append(f"Coverage field {key} must be numeric")
        if isinstance(value, (int, float)) and not 0 <= value <= 100:
            issues.append(f"Coverage field {key} must be between 0 and 100")
    return issues
```

## Tests

### Input

```yaml
content: |
  ## Tests

  ### add handles positive numbers
  - Input: add(2, 3)
  - Expected: 5
  - Tags: unit, regression
  - Priority: p0

  ### add rejects non-numeric input
  - Given: an invalid operand string
  - When: add("two", 3)
  - Then: TypeError is raised

  ```python framework=pytest
  # @mam:timeout=5s
  def test_add_zero():
      assert add(0, 0) == 0
  ```
strict: false
```

### Expected

```yaml
valid: true
errors: []
test_count: 3
block_count: 1
coverage: {min_line_coverage: 80, min_branch_coverage: 75, min_function_coverage: 90}
```

```python
def test_tests_extraction_and_markdown():
    sample = (
        "## Tests\n\n"
        "### add handles positive numbers\n"
        "- Input: add(2, 3)\n"
        "- Expected: 5\n"
        "- Tags: unit, regression\n"
        "- Priority: p0\n\n"
        "### add rejects non-numeric input\n"
        "- Given: an invalid operand string\n"
        "- When: add(\"two\", 3)\n"
        "- Then: TypeError is raised\n\n"
        "### Unit Tests\n"
        "- add returns zero for empty input\n\n"
        "```python framework=pytest\n"
        "# @mam:timeout=5s\n"
        "def test_add_zero():\n"
        "    assert add(0, 0) == 0\n"
        "```\n\n"
        "## Examples\n\n"
        "- Ignored\n"
    )
    report = assess_tests(sample)
    assert report.section_found is True
    assert report.valid is True
    assert len(report.tests) == 3
    assert len(report.blocks) == 1
    first = report.tests[0]
    assert first.name == "add handles positive numbers"
    assert first.input_value == "add(2, 3)"
    assert first.expected == "5"
    assert first.tags == ("unit", "regression")
    assert first.priority == "p0"
    assert report.tests[1].when == "add(\"two\", 3)"
    assert report.tests[1].then == ("TypeError is raised",)
    assert report.tests[2].structured is False
    assert report.blocks[0].framework == "pytest"
    assert report.blocks[0].timeout == "5s"
    assert len(extract_tests(sample)) == 3
    assert report.summary["tests"] == 3


def test_tests_validation_rules():
    good = [
        TestCase(name="add returns sum", input_value="add(1, 2)", expected="3"),
        TestCase(name="add handles zero", input_value="add(0, 0)", expected="0"),
    ]
    assert validate_tests(good, ["add"]) == []
    assert validate_completeness(good, ["add", "subtract"]) == ["Missing tests for: subtract"]
    assert validate_independence(good) == []
    assert validate_repeatable(good) is True
    assert validate_clarity(good) == []
    assert validate_automatable(good) == []
    duplicated = good + [good[0]]
    assert any("Duplicate" in issue for issue in validate_independence(duplicated))
    random_case = TestCase(
        name="random id is stable",
        input_value="random.uuid4()",
        expected="fixed",
    )
    assert validate_repeatable([random_case]) is False
    assert "Non-repeatable" in repeatability_issues([random_case])[0]
    short = TestCase(name="x", input_value="f()", expected="")
    clarity = validate_clarity([short])
    assert any("too short" in issue for issue in clarity)
    assert any("Missing expected" in issue for issue in clarity)
    manual = TestCase(name="verify visually", input_value="render()", expected="looks right")
    assert any("not automatable" in issue for issue in validate_automatable([manual]))
    cycle = [
        TestCase(name="first step", expected="ok", depends_on=("second step",)),
        TestCase(name="second step", expected="ok", depends_on=("first step",)),
    ]
    assert any("Missing dependency" not in issue for issue in validate_tests(cycle))
    assert any("cycle" in issue.lower() for issue in validate_tests(cycle))
    invalid = [TestCase(name="bad timeout", input_value="f()", expected="ok", timeout="30 seconds", priority="p9")]
    issues = validate_tests(invalid)
    assert any("Invalid timeout" in issue for issue in issues)
    assert any("Invalid priority" in issue for issue in issues)


def test_tests_assess_invalid_and_dependencies():
    missing_reason = (
        "## Tests\n\n"
        "```python framework=pytest skip=true\n"
        "def test_skipped():\n"
        "    assert True\n"
        "```\n"
    )
    report = assess_tests(missing_reason)
    assert report.valid is False
    assert "SKIP_REASON_MISSING" in {d.code for d in report.errors}
    bad = (
        "## Tests\n\n"
        "### short\n"
        "- Input: f(1)\n"
        "- Expected: 2\n"
        "- Timeout: forever\n"
        "- Priority: p7\n"
        "- Tags: unit\n\n"
        "### short\n"
        "- Given: state\n"
        "- When: call()\n"
        "- Then: ok\n\n"
        "```python framework=unknown tags=bogus timeout=later retries=12\n"
        "def broken(:\n"
        "```\n"
    )
    bad_report = assess_tests(bad)
    codes = {d.code for d in bad_report.errors}
    assert "DUPLICATE_TEST" in codes
    assert "INVALID_TIMEOUT" in codes
    assert "INVALID_PRIORITY" in codes
    assert "INVALID_FRAMEWORK" in codes
    assert "INVALID_TEST_TAG" in codes
    assert "INVALID_RETRIES" in codes
    assert "INVALID_TEST_SYNTAX" in codes
    structured_missing = "## Tests\n\n### missing outcome\n- Input: f(1)\n"
    assert "MISSING_EXPECTATION" in {d.code for d in assess_tests(structured_missing).errors}
    dependency = (
        "## Tests\n\n"
        "### dependent test case\n"
        "- Given: data\n"
        "- When: run()\n"
        "- Then: ok\n"
        "- Depends on: absent test\n"
    )
    dep_report = assess_tests(dependency)
    assert "MISSING_DEPENDENCY" in {d.code for d in dep_report.errors}
    completeness = assess_tests(
        "## Tests\n\n### add works\n- Input: add(1, 2)\n- Expected: 3\n",
        functionality=["add", "divide"],
    )
    assert "MISSING_COVERAGE" in {d.code for d in completeness.errors}
    non_repeatable = (
        "## Tests\n\n### clock test\n"
        "- Input: Date.now()\n- Expected: numeric\n"
    )
    assert "NON_REPEATABLE_TEST" in {d.code for d in assess_tests(non_repeatable).errors}


def test_tests_schema_documentation_and_edges():
    sample = (
        "## Tests\n\n"
        "- Coverage: line=90, branch=85, function=95\n\n"
        "### add handles positive numbers\n"
        "- Input: add(2, 3)\n"
        "- Expected: 5\n"
        "- Tags: unit, regression\n"
        "- Priority: p0\n"
    )
    report = assess_tests(sample)
    assert report.valid is True
    assert report.coverage.min_line_coverage == 90.0
    assert report.coverage.min_branch_coverage == 85.0
    assert report.coverage.min_function_coverage == 95.0
    docs = document_tests(sample)
    assert "## Test Plan" in docs
    assert "### add handles positive numbers" in docs
    suite = to_schema_suite(sample, name="Arithmetic Tests")
    assert suite["type"] == "test-suite"
    assert suite["framework"] == "pytest"
    assert suite["tests"][0]["name"] == "add handles positive numbers"
    assert suite["tests"][0]["priority"] == "p0"
    assert validate_suite_record(suite) == []
    assert set(suite["tests"][0]) <= {
        "name", "description", "given", "when", "then", "tags",
        "priority", "skip", "timeout",
    }
    assert suite["coverage"]["min_line_coverage"] == 90.0
    malformed = "## Tests\n\n| Name | Expected |\n| bad |\n"
    assert "MALFORMED_TABLE" in {d.code for d in assess_tests(malformed).errors}
    missing = assess_tests("## Purpose\n\nText.\n")
    assert missing.section_found is False
    assert "MISSING_SECTION" in {d.code for d in missing.warnings}
    assert not assess_tests("## Purpose\n\nText.\n", require_section=True).valid
    empty = assess_tests("## Tests\n\n")
    assert "EMPTY_SECTION" in {d.code for d in empty.errors}
    bad_cov = "## Tests\n\n- Coverage: line=120\n\n### valid case\n- Input: f()\n- Expected: ok\n"
    assert "INVALID_COVERAGE" in {d.code for d in assess_tests(bad_cov).errors}
    strict = assess_tests(
        "## Tests\n\n### plan entry\n- smoke path\n",
        strict=True,
    )
    assert not strict.valid
    assert "UNDOCUMENTED_EXPECTATION" in {d.code for d in strict.errors}
```

## Examples

### Live check

```python
sample = (
    "## Tests\n\n"
    "### add returns sum\n"
    "- Input: add(2, 3)\n"
    "- Expected: 5\n"
)
report = assess_tests(sample, functionality=["add"])
assert report.valid and len(report.tests) == 1
print(report.summary)
```

### Unit Test Plan

```markdown
## Tests

### add handles positive numbers
- Input: add(2, 3)
- Expected: 5
- Tags: unit, regression
- Priority: p0

### add handles negative numbers
- Input: add(-2, -3)
- Expected: -5
- Tags: unit
- Priority: p1
```

### Given-When-Then Scenario

```markdown
## Tests

### expired token is rejected
- Given: a token whose expiry is in the past
- When: verify_token(token) is called
- Then: the result is None
- Tags: unit, security
- Priority: p0
```

### Edge Case Tests

```markdown
## Tests

### empty input returns empty result
- Input: process([])
- Expected: []
- Tags: unit, regression
- Priority: p1

### unicode input is preserved
- Input: process(["café", "東京"])
- Expected: ["café", "東京"]
- Tags: unit
- Priority: p2
```

### Framework Code Block

```python
def parse_positive(text: str) -> int:
    """Parse a strictly positive integer."""
    value = int(text)
    if value <= 0:
        raise ValueError("value must be positive")
    return value


# @mam:framework=pytest
# @mam:tags=[unit, mocked]
def test_parse_rejects_empty():
    try:
        parse_positive("")
    except ValueError:
        return
    raise AssertionError("expected ValueError")
```

### Integration Flow

```markdown
## Tests

### create then read user
- Given: a clean user store
- When: create_user("ada") then read_user("ada")
- Then: the stored name equals "ada"
- Then: no validation errors are logged
- Tags: integration
- Priority: p1
- Timeout: 30s
```

## Conformance

- [ ] The extractor ignores `## Tests` and `###` headings inside fenced blocks.
- [ ] `- Input:` and `- Expected:` pairs parse into structured test cases.
- [ ] `- Given:`, `- When:`, and `- Then:` scenarios parse correctly.
- [ ] Categorized bullet plans produce lower-severity expectation warnings.
- [ ] Fenced blocks capture framework, tags, timeout, retries, and skip state.
- [ ] Duplicate test names emit `DUPLICATE_TEST`.
- [ ] Missing expectations emit `MISSING_EXPECTATION` for structured tests.
- [ ] Nondeterministic clocks and randomness are rejected.
- [ ] Manual or human-only phrasing emits `MANUAL_TEST`.
- [ ] Dependency cycles and missing dependencies are detected.
- [ ] Coverage thresholds reject values outside 0 to 100.
- [ ] Schema conversion emits only documented suite and test keys.

## Failure Modes

| Symptom | Diagnostic Code | Cause | Remedy |
|---------|-----------------|-------|--------|
| Missing expectation | `MISSING_EXPECTATION` | Structured test lacks Expected or Then | Add `- Expected: value` or a Then clause |
| Duplicate test | `DUPLICATE_TEST` | Two tests share the same name | Rename or merge the cases |
| Non-repeatable test | `NON_REPEATABLE_TEST` | Test uses random, clock, or live state | Inject fixed inputs and freeze time |
| Manual verification | `MANUAL_TEST` | Name or input mentions human or visual checks | Replace with an automated assertion |
| Bad timeout | `INVALID_TIMEOUT` | Timeout such as `30 seconds` | Use `30s`, `500ms`, or `5m` |
| Bad priority | `INVALID_PRIORITY` | Priority outside p0 to p3 | Use `p0`, `p1`, `p2`, or `p3` |
| Bad framework | `INVALID_FRAMEWORK` | Unknown framework in block metadata | Use pytest, unittest, jest, or a documented enum |
| Bad tag | `INVALID_TEST_TAG` | Tag not in the schema enum | Use unit, integration, e2e, regression, or similar |
| Bad retries | `INVALID_RETRIES` | Retry count below 0 or above 10 | Use an integer from 0 to 10 |
| Missing skip reason | `SKIP_REASON_MISSING` | Skipped block has no reason | Add `skip_reason="tracked in issue 42"` |
| Missing dependency | `MISSING_DEPENDENCY` | `depends_on` names an unknown test | Add the test or fix the reference |
| Dependency cycle | `DEPENDENCY_CYCLE` | Tests depend on each other recursively | Break the cycle with shared setup fixtures |
| Bad coverage | `INVALID_COVERAGE` | Threshold above 100 or below 0 | Use a percentage from 0 to 100 |
| Missing coverage | `MISSING_COVERAGE` | Functionality has no matching test | Add a test mentioning the capability |
| Malformed table | `MALFORMED_TABLE` | Table missing separator or wrong width | Use 2 to 6 columns with a separator row |
| Invalid test code | `INVALID_TEST_SYNTAX` | Python test block fails to parse | Fix syntax reported at the given line |

## Quick Reference

| Syntax | Meaning | Example |
|--------|---------|---------|
| `### Test Name` | Named test subsection | `### add returns sum` |
| `- Input: value` | Action input | `- Input: add(2, 3)` |
| `- Expected: value` | Expected result | `- Expected: 5` |
| `- Given:` / `- When:` / `- Then:` | BDD scenario | `- When: add(2, 3)` |
| `- Tags: unit, slow` | Test classification | `- Tags: unit, regression` |
| `- Priority: p0` | Priority from p0 to p3 | `- Priority: p0` |
| `- Timeout: 30s` | Per-test timeout | `- Timeout: 30s` |
| `- Skip: reason` | Skipped test with reason | `- Skip: flaky network` |
| `- Depends on: name` | Ordering dependency | `- Depends on: seed database` |
| `- Coverage: line=90` | Coverage thresholds | `- Coverage: line=90, branch=85` |
| ` ```python framework=pytest ` | Framework-tagged block | ` ```python framework=pytest` |

## Related Modules

- [Purpose Section](purpose.mam): module objective and behavior scope
- [Examples Section](examples.mam): usage demonstrations validated by tests
- [Rules Section](rules.mam): constraints that tests must enforce
- [Workflow Section](workflow.mam): process steps covered by integration tests
- [Python Section](python.mam): Python implementation and test code style
- [JavaScript Section](javascript.mam): JavaScript implementation and test code style
- [References Section](references.mam): external testing references

## References

- MAM Specification v2.0.0, Tests section of the canonical source format
- Tests section reference documentation in `spec/sections/tests.md`
- Tests section schema in `spec/schema/sections/tests.schema.json`
- pytest documentation and Python `unittest` documentation
- Given-When-Then specification by example conventions
- Section grammar in `spec/grammar/section-grammar.bnf`
