---
# MAM Metadata
id: example-sql-query-tool
name: SQL Query Tool
version: 2.0.0
type: tool
provider: python

author: MAM Team

description: >
  A safe read-only SQL tool that parses and validates a SELECT subset, binds
  named or positional parameters while rejecting injection patterns, executes
  queries deterministically against an in-memory table provider with row limits,
  explains query plans, and introspects table schemas with structured diagnostics.

license: MIT

runtime:
  language: python
  version: ">=3.12"

tags:
  - example
  - tool
  - sql
  - database

dependencies: []

capabilities:
  - validate_query
  - execute_query
  - explain_query
  - query_schema

permissions:
  filesystem:
    - read
---

# SQL Query Tool

## Purpose

This `tool` exposes a deliberately small, read-only SQL contract for agents that
need tabular answers without touching a real database. It includes a tokenizer
and recursive-descent parser for a documented `SELECT` subset, a validator that
enforces a column and table allowlist through the in-memory schema, a parameter
binder that treats bound values strictly as data, a deterministic executor with
a hard row limit, an explain planner, and schema introspection.

The data provider is an `InMemoryDatabase` populated by the caller at setup
time. Capability calls never write to tables, never open files, never open
sockets, and never depend on wall-clock time or dictionary iteration accidents.
Every failure is reported through frozen result records with diagnostic codes
rather than partial rows or raised exceptions from capability functions.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| sql | string | Yes | Single read-only `SELECT` statement, at most 4,096 characters |
| params | object | No | Mapping for `:name` markers or ordered list/tuple for `?` markers |
| row_limit | number | No | Explicit result cap, integer 1 through the tool hard limit |
| table | string | No | Optional table name for `query_schema` introspection |
| tables | object | No | Mapping of table name to `(columns, rows)` used to seed the provider |
| database | object | Yes | `InMemoryDatabase` backing `SQLQueryTool` instances |
| hard_row_limit | number | No | Tool-wide cap, integer 1 to 1,000, defaults to 100 |
| max_sql_length | number | No | Maximum SQL text length, integer 16 to 16,384, defaults to 4,096 |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| ok | boolean | `true` when the capability completed without errors |
| columns | array | Projected column names in select-list order |
| rows | array | Row tuples containing scalar values, empty on failure |
| row_count | number | Number of rows actually returned |
| total_matched | number | Rows matching filters before offset and limit |
| truncated | boolean | `true` when rows remain beyond the applied offset and limit |
| limit_applied | number | Effective limit after query, request, and tool caps |
| offset | number | Deterministic offset applied after sorting |
| normalized_sql | string | Canonical SQL reconstruction produced by the parser |
| parameters | array | Parameter labels in first-use order, `:name` or `?1` style |
| plan | array | Ordered `PlanStep` records with rows and cost estimates |
| estimated_rows | number | Final row estimate from the explain plan |
| estimated_cost | number | Sum of plan step costs, rounded to four decimals |
| tables | array | `TableSchema` records with column types and nullability |
| diagnostics | array | Structured diagnostic records with code, message, severity, field, position |

## Capabilities

### validate_query

Lex and parse the statement, enforce the read-only statement allowlist, reject
comments, semicolons, forbidden keywords, and unsupported clauses, resolve the
table, projection, filter columns, and order column against the in-memory
schema, bind parameter markers to shape checks, and return a normalized
statement with ordered parameter labels.

### execute_query

Run validation, bind parameter values as data without string interpolation,
evaluate conjunctive `AND` filters, apply deterministic ordering, offset, and
the effective row limit, and return projected rows with match and truncation
counts. Type mismatches during comparison return an empty result with a
`TYPE_MISMATCH` diagnostic instead of raising.

### explain_query

Validate and analyze the query without returning data rows. The planner emits
ordered steps for table scan, optional filter, optional sort, optional offset,
and limit, with deterministic row counts and rounded cost estimates derived
from the in-memory table.

### query_schema

Return sorted schema metadata for every table or for one requested table.
Column types are inferred deterministically from stored scalar values as
`integer`, `number`, `string`, `boolean`, `null`, `mixed`, or `empty`, and
nullability reflects whether any sampled row contains `None`.

## Tool Contract

| Field | Value | Description |
|-------|-------|-------------|
| signature | `validate_query(tool, sql, params=None) -> ValidationResult` | Parse and schema-check only |
| signature | `execute_query(tool, sql, params=None, row_limit=None) -> QueryResult` | Read-only execution |
| signature | `explain_query(tool, sql, params=None, row_limit=None) -> ExplainResult` | Deterministic plan estimate |
| signature | `query_schema(tool, table=None) -> SchemaResult` | Schema introspection |
| side effects | None | In-memory read-only evaluation; provider setup happens before calls |
| idempotent | Yes | Same tool, database, SQL, and params always produce equal results |
| row cap | Enforced | Effective limit never exceeds `SQLQueryTool.hard_row_limit` |
| statements | `SELECT` only | Every write or DDL token is rejected before execution |

### Permissions

The module declares `filesystem: read` in frontmatter but opens no files at
runtime. All data enters through `InMemoryDatabase.create_table` or the
constructor mapping. The permission is the standard read-only baseline for
example tools and signals that no write permission is requested.

### Security

- The parser never concatenates caller fragments into executable code; there
  is no `eval`, dynamic import, subprocess, or database driver.
- Semicolons, line comments (`--`), block comments (`/* ... */`), and multiple
  statements are rejected with `INJECTION_PATTERN` or `MULTIPLE_STATEMENTS`.
- Statements must begin with `SELECT`; write and administrative keywords such
  as `INSERT`, `UPDATE`, `DELETE`, `DROP`, `ALTER`, `CREATE`, `PRAGMA`,
  `ATTACH`, `UNION`, and `WITH` are rejected as forbidden tokens even when they
  appear later in the text.
- Bound parameter values are compared directly as Python scalars and are never
  re-parsed as SQL, so a parameter containing quotes or `DROP TABLE` text is
  harmless data and cannot change the statement structure.
- Identifiers must match `[A-Za-z_][A-Za-z0-9_]{0,63}` and resolve against the
  in-memory schema; unknown tables and columns fail before row access.
- Limits are validated and clamped against the tool cap; tables, columns, rows,
  SQL length, and parameter value lengths are bounded.

## Rules

- Only one statement per call is accepted. Empty input, whitespace-only input,
  or SQL longer than `max_sql_length` returns structured diagnostics.
- Supported grammar is `SELECT (* | col [, col]*) FROM table [WHERE cond
  [AND cond]*] [ORDER BY col [ASC | DESC]] [LIMIT n] [OFFSET n]` where `cond`
  is `col op value` and `op` is equality, inequality in either spelling, or one
  of the four ordering comparisons. The numeric operator spellings are listed
  in the `ALLOWED_OPERATORS` constant and exercised by the tests.
- `value` in a condition is a single-quoted string with doubled-quote escapes,
  a signed or unsigned integer or finite decimal number, `TRUE`, `FALSE`, a
  named parameter `:name`, or a positional parameter `?`.
- Table and column resolution is case-insensitive while canonical schema names
  are preserved in results; schema creation rejects case-insensitive duplicates.
- Named parameters require a mapping; positional parameters require a list or
  tuple; supplying the wrong container returns `PARAMETER_TYPE_MISMATCH`.
- Missing named parameters return `MISSING_PARAMETER`; a positional count that
  does not equal the supplied sequence length returns
  `PARAMETER_COUNT_MISMATCH`; extra named keys are ignored.
- Parameter values must be scalar (`None`, `bool`, finite `int`/`float`, or a
  string of at most 1,000 characters); container, bytes, NaN, and infinity
  values return `INVALID_PARAMETER_TYPE`.
- Filter comparisons with `None` on either side never match, following SQL
  three-valued logic; `IS NULL` syntax is intentionally outside the subset.
- Numeric comparisons allow `int` against `float`; booleans compare only with
  booleans for equality and inequality; strings compare lexicographically;
  incompatible runtime comparisons return `TYPE_MISMATCH`.
- `ORDER BY` sorts `None` first, then booleans, numbers, and strings in a total
  deterministic order, descending reverses the order, and original row order
  breaks ties because Python sorting is stable.
- The effective limit is `min(query LIMIT if present, explicit row_limit if
  present, tool hard_row_limit)`. An explicit `row_limit` outside
  `[1, hard_row_limit]` returns `ROW_LIMIT_EXCEEDED`; a SQL `LIMIT` above
  `hard_row_limit` is capped by the executor and reported as `limit_applied`.
- Validation failures return `ok=False` with empty rows and no mutation; the
  database is never altered by any capability and repeated calls are idempotent.
- Constructor, schema, and type-shape mistakes raise `TypeError`, `ValueError`,
  or `SqlError` at setup time; capability calls return diagnostic records
  instead of raising for bad SQL, bad parameters, or bad limits.

## Workflow

```mermaid
flowchart TD
    A[execute_query tool sql params] --> B{sql length and characters}
    B -->|empty or too long| E1[return diagnostic result]
    B -->|ok| C[tokenize and detect comments semicolons keywords]
    C -->|injection or syntax| E2[return diagnostic result]
    C -->|tokens| D[parse SELECT grammar]
    D --> E[resolve table projection filters order]
    E -->|unknown table or column| E3[return diagnostic result]
    E --> F[bind named or positional parameters]
    F -->|missing or mismatched| E4[return diagnostic result]
    F -->|bound| G[filter rows with AND conjuncts]
    G -->|type mismatch| E5[return TYPE_MISMATCH result]
    G --> H[sort with deterministic key]
    H --> I[apply offset and effective limit]
    I --> J[compute truncation and return QueryResult]
```

## Python

```python
"""Safe read-only SQL subset parser, validator, and in-memory executor."""
from __future__ import annotations

import math
import re
from dataclasses import dataclass
from typing import Any, Mapping, Sequence

__all__ = [
    "ColumnSchema", "Condition", "Diagnostic", "ExplainResult",
    "InMemoryDatabase", "PlanStep", "Query", "QueryResult", "SQLQueryTool",
    "SchemaResult", "SqlError", "TableSchema", "ValidationResult",
    "execute_query", "explain_query", "query_schema", "validate_query",
]

IDENTIFIER_RE = re.compile(r"^[A-Za-z_][A-Za-z0-9_]{0,63}$")
WRITE_KEYWORDS = {
    "INSERT", "UPDATE", "DELETE", "DROP", "ALTER", "CREATE", "REPLACE",
    "TRUNCATE", "ATTACH", "DETACH", "PRAGMA", "VACUUM", "REINDEX", "GRANT",
    "REVOKE", "MERGE", "CALL", "EXEC", "EXECUTE", "UNION", "INTERSECT",
    "EXCEPT", "WITH", "BEGIN", "COMMIT", "ROLLBACK", "SAVEPOINT", "RELEASE",
    "LOAD", "COPY", "INTO", "SET", "VALUES",
}
SQL_KEYWORDS = {
    "SELECT", "FROM", "WHERE", "AND", "ORDER", "BY", "ASC", "DESC", "LIMIT",
    "OFFSET", "TRUE", "FALSE",
}
MAX_SQL_LENGTH = 4_096
MIN_SQL_LENGTH_LIMIT = 16
MAX_SQL_LENGTH_LIMIT = 16_384
MAX_TABLE_COUNT = 64
MAX_COLUMN_COUNT = 64
MAX_ROWS_PER_TABLE = 10_000
MAX_ROW_LIMIT = 1_000
MAX_OFFSET = 1_000_000
MAX_PARAMETER_LENGTH = 1_000
MAX_IDENTIFIER_LENGTH = 64
ALLOWED_OPERATORS = ("=", "!=", "<>", "<", "<=", ">", ">=")


@dataclass(frozen=True)
class Diagnostic:
    """Structured diagnostic record attached to capability results."""

    code: str
    message: str
    severity: str = "error"
    field: str = ""
    position: int = 0

    def as_dict(self) -> dict[str, Any]:
        return {
            "code": self.code, "message": self.message,
            "severity": self.severity, "field": self.field,
            "position": self.position,
        }


class SqlError(Exception):
    """Structured parse, schema, or execution error with a stable code."""

    def __init__(self, code: str, message: str, position: int = 0,
                 field: str = "sql") -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.position = position
        self.field = field

    def diagnostic(self) -> Diagnostic:
        return Diagnostic(self.code, self.message, "error", self.field, self.position)


def _is_int(value: Any) -> bool:
    return isinstance(value, int) and not isinstance(value, bool)


def _is_scalar(value: Any) -> bool:
    if value is None or isinstance(value, bool):
        return True
    if isinstance(value, str):
        return len(value) <= MAX_PARAMETER_LENGTH
    if isinstance(value, int):
        return True
    if isinstance(value, float):
        return math.isfinite(value)
    return False


@dataclass(frozen=True)
class Token:
    """Lexical token with kind, decoded value, raw text, and offset."""

    kind: str
    value: Any
    raw: str
    position: int


@dataclass(frozen=True)
class Condition:
    """Single comparison in a WHERE clause in conjunctive normal form."""

    column: str
    operator: str
    value: Any
    parameter: str | None = None


@dataclass(frozen=True)
class Query:
    """Parsed SELECT statement independent of any schema."""

    columns: tuple[str, ...]
    table: str
    conditions: tuple[Condition, ...]
    order_by: str | None
    descending: bool
    limit: int | None
    offset: int


@dataclass(frozen=True)
class ColumnSchema:
    """Introspected column metadata."""

    name: str
    data_type: str
    nullable: bool


@dataclass(frozen=True)
class TableSchema:
    """Introspected table metadata with ordered columns and row count."""

    name: str
    columns: tuple[ColumnSchema, ...]
    row_count: int


@dataclass(frozen=True)
class ValidationResult:
    """Result of parse, scan-guard, and schema validation."""

    ok: bool
    normalized_sql: str = ""
    statement_type: str = ""
    parameters: tuple[str, ...] = ()
    table: str = ""
    columns: tuple[str, ...] = ()
    limit: int | None = None
    diagnostics: tuple[Diagnostic, ...] = ()


@dataclass(frozen=True)
class QueryResult:
    """Result of read-only query execution."""

    ok: bool
    columns: tuple[str, ...] = ()
    rows: tuple[tuple[Any, ...], ...] = ()
    row_count: int = 0
    total_matched: int = 0
    truncated: bool = False
    limit_applied: int = 0
    offset: int = 0
    diagnostics: tuple[Diagnostic, ...] = ()


@dataclass(frozen=True)
class PlanStep:
    """One deterministic step in an explain plan."""

    step: int
    operation: str
    detail: str
    rows_in: int
    rows_out: int
    cost: float


@dataclass(frozen=True)
class ExplainResult:
    """Result of planning a SELECT statement without returning rows."""

    ok: bool
    plan: tuple[PlanStep, ...] = ()
    estimated_rows: int = 0
    estimated_cost: float = 0.0
    normalized_sql: str = ""
    diagnostics: tuple[Diagnostic, ...] = ()


@dataclass(frozen=True)
class SchemaResult:
    """Result of schema introspection."""

    ok: bool
    tables: tuple[TableSchema, ...] = ()
    table_count: int = 0
    diagnostics: tuple[Diagnostic, ...] = ()


@dataclass(frozen=True)
class _Table:
    name: str
    columns: tuple[str, ...]
    rows: tuple[tuple[Any, ...], ...]

    def column_index(self, column: str) -> int:
        lowered = column.lower()
        for index, name in enumerate(self.columns):
            if name.lower() == lowered:
                return index
        raise SqlError("COLUMN_NOT_FOUND",
                       f"column '{column}' does not exist in table '{self.name}'",
                       field="column")

    def canonical_column(self, column: str) -> str:
        return self.columns[self.column_index(column)]

    def schema(self) -> TableSchema:
        columns = []
        for index, name in enumerate(self.columns):
            values = [row[index] for row in self.rows]
            non_null_types = {_value_type(value) for value in values
                              if value is not None}
            nullable = any(value is None for value in values)
            if not values:
                data_type = "empty"
            elif not non_null_types:
                data_type = "null"
            elif len(non_null_types) == 1:
                data_type = next(iter(non_null_types))
            else:
                data_type = "mixed"
            columns.append(ColumnSchema(name, data_type, nullable))
        return TableSchema(self.name, tuple(columns), len(self.rows))


def _value_type(value: Any) -> str:
    if value is None:
        return "null"
    if isinstance(value, bool):
        return "boolean"
    if isinstance(value, int):
        return "integer"
    if isinstance(value, float):
        return "number"
    return "string"


class _Lexer:
    """Strict tokenizer for the read-only SQL subset."""

    def __init__(self, sql: str) -> None:
        self.sql = sql
        self.length = len(sql)
        self.position = 0

    def tokenize(self) -> list[Token]:
        tokens: list[Token] = []
        while self.position < self.length:
            char = self.sql[self.position]
            if char in " \t\r\n":
                self.position += 1
                continue
            if self.sql.startswith("--", self.position):
                raise SqlError("INJECTION_PATTERN", "line comments are not allowed",
                               self.position)
            if self.sql.startswith("/*", self.position):
                raise SqlError("INJECTION_PATTERN", "block comments are not allowed",
                               self.position)
            if char == ";":
                raise SqlError("MULTIPLE_STATEMENTS",
                               "multiple statements are not allowed", self.position)
            if char == "'":
                tokens.append(self._string())
                continue
            if char == ":":
                tokens.append(self._named_parameter())
                continue
            if char == "?":
                tokens.append(Token("PARAM", "", "?", self.position))
                self.position += 1
                continue
            if char.isdigit() or (char == "-" and self.position + 1 < self.length
                                  and (self.sql[self.position + 1].isdigit()
                                       or self.sql[self.position + 1] == ".")):
                tokens.append(self._number())
                continue
            if char.isalpha() or char == "_":
                tokens.append(self._identifier())
                continue
            matched = False
            for operator in ("<=", ">=", "!=", "<>", "=", "<", ">"):
                if self.sql.startswith(operator, self.position):
                    tokens.append(Token("OP", operator, operator, self.position))
                    self.position += len(operator)
                    matched = True
                    break
            if matched:
                continue
            if char == ",":
                tokens.append(Token("COMMA", ",", ",", self.position))
                self.position += 1
                continue
            if char == "*":
                tokens.append(Token("STAR", "*", "*", self.position))
                self.position += 1
                continue
            raise SqlError("UNEXPECTED_CHARACTER",
                           f"unexpected character {char!r}", self.position)
        tokens.append(Token("EOF", "", "", self.position))
        return tokens

    def _string(self) -> Token:
        start = self.position
        self.position += 1
        chunks: list[str] = []
        while self.position < self.length:
            char = self.sql[self.position]
            if char == "'":
                if self.position + 1 < self.length and self.sql[self.position + 1] == "'":
                    chunks.append("'")
                    self.position += 2
                    continue
                self.position += 1
                return Token("STRING", "".join(chunks), self.sql[start:self.position], start)
            chunks.append(char)
            self.position += 1
        raise SqlError("UNTERMINATED_STRING", "string literal is not terminated", start)

    def _named_parameter(self) -> Token:
        start = self.position
        self.position += 1
        begin = self.position
        while self.position < self.length and (self.sql[self.position].isalnum()
                                               or self.sql[self.position] == "_"):
            self.position += 1
        name = self.sql[begin:self.position]
        if not name or not IDENTIFIER_RE.match(name):
            raise SqlError("INVALID_PARAMETER", "invalid named parameter marker", start)
        return Token("PARAM", name, self.sql[start:self.position], start)

    def _number(self) -> Token:
        start = self.position
        if self.sql[self.position] == "-":
            self.position += 1
        while self.position < self.length and self.sql[self.position].isdigit():
            self.position += 1
        is_float = False
        if self.position < self.length and self.sql[self.position] == ".":
            is_float = True
            self.position += 1
            while self.position < self.length and self.sql[self.position].isdigit():
                self.position += 1
        raw = self.sql[start:self.position]
        if raw in ("-", ".", "-."):
            raise SqlError("INVALID_LITERAL", "malformed number literal", start)
        value: int | float = float(raw) if is_float else int(raw)
        if isinstance(value, float) and not math.isfinite(value):
            raise SqlError("INVALID_LITERAL", "number must be finite", start)
        return Token("NUMBER", value, raw, start)

    def _identifier(self) -> Token:
        start = self.position
        while self.position < self.length and (self.sql[self.position].isalnum()
                                               or self.sql[self.position] == "_"):
            self.position += 1
        value = self.sql[start:self.position]
        if len(value) > MAX_IDENTIFIER_LENGTH:
            raise SqlError("INVALID_IDENTIFIER", "identifier is too long", start)
        return Token("IDENT", value, value, start)


class _Parser:
    """Recursive-descent parser for the documented SELECT grammar."""

    def __init__(self, tokens: Sequence[Token]) -> None:
        self.tokens = list(tokens)
        self.index = 0

    @property
    def current(self) -> Token:
        return self.tokens[self.index]

    def _advance(self) -> Token:
        token = self.current
        self.index += 1
        return token

    def _is_keyword(self, word: str) -> bool:
        token = self.current
        return token.kind == "IDENT" and token.value.upper() == word

    def _match_keyword(self, word: str) -> bool:
        if self._is_keyword(word):
            self._advance()
            return True
        return False

    def _expect_keyword(self, word: str) -> None:
        if not self._match_keyword(word):
            token = self.current
            raise SqlError("SYNTAX_ERROR",
                           f"expected {word}, found {token.raw or 'end of input'!r}",
                           token.position)

    def _expect_identifier(self, field: str) -> str:
        token = self.current
        if token.kind != "IDENT":
            raise SqlError("SYNTAX_ERROR", f"expected identifier for {field}",
                           token.position, field)
        if token.value.upper() in WRITE_KEYWORDS:
            raise SqlError("FORBIDDEN_KEYWORD",
                           f"keyword {token.value.upper()} is not allowed",
                           token.position, field)
        if not IDENTIFIER_RE.match(token.value):
            raise SqlError("INVALID_IDENTIFIER",
                           f"invalid identifier {token.value!r}",
                           token.position, field)
        self._advance()
        return token.value

    def parse(self) -> Query:
        self._expect_keyword("SELECT")
        columns: list[str] = []
        if self.current.kind == "STAR":
            self._advance()
            columns.append("*")
        else:
            columns.append(self._expect_identifier("columns"))
            while self.current.kind == "COMMA":
                self._advance()
                columns.append(self._expect_identifier("columns"))
            lowered = [item.lower() for item in columns]
            if len(set(lowered)) != len(lowered):
                raise SqlError("DUPLICATE_COLUMN", "duplicate projected column",
                               self.current.position, "columns")
        self._expect_keyword("FROM")
        table = self._expect_identifier("table")
        conditions: list[Condition] = []
        if self._match_keyword("WHERE"):
            conditions.append(self._parse_condition())
            while self._match_keyword("AND"):
                conditions.append(self._parse_condition())
            if self._is_keyword("OR"):
                raise SqlError("UNSUPPORTED_CLAUSE",
                               "OR is not supported; use AND conjuncts only",
                               self.current.position, "where")
        order_by: str | None = None
        descending = False
        if self._match_keyword("ORDER"):
            self._expect_keyword("BY")
            order_by = self._expect_identifier("order_by")
            if self._match_keyword("DESC"):
                descending = True
            else:
                self._match_keyword("ASC")
        limit: int | None = None
        offset = 0
        if self._match_keyword("LIMIT"):
            token = self.current
            if token.kind != "NUMBER" or not _is_int(token.value):
                raise SqlError("INVALID_LIMIT", "LIMIT requires an integer",
                               token.position, "limit")
            self._advance()
            limit = int(token.value)
            if limit < 0 or limit > MAX_ROW_LIMIT:
                raise SqlError("LIMIT_OUT_OF_RANGE",
                               f"LIMIT must be between 0 and {MAX_ROW_LIMIT}",
                               token.position, "limit")
        if self._match_keyword("OFFSET"):
            token = self.current
            if token.kind != "NUMBER" or not _is_int(token.value):
                raise SqlError("INVALID_OFFSET", "OFFSET requires an integer",
                               token.position, "offset")
            self._advance()
            offset = int(token.value)
            if offset < 0 or offset > MAX_OFFSET:
                raise SqlError("OFFSET_OUT_OF_RANGE",
                               f"OFFSET must be between 0 and {MAX_OFFSET}",
                               token.position, "offset")
        if self.current.kind != "EOF":
            if self._is_keyword("OR"):
                raise SqlError("UNSUPPORTED_CLAUSE", "OR is not supported",
                               self.current.position, "where")
            if self.current.kind == "IDENT" and self.current.value.upper() in WRITE_KEYWORDS:
                raise SqlError("FORBIDDEN_KEYWORD",
                               f"keyword {self.current.value.upper()} is not allowed",
                               self.current.position)
            raise SqlError("SYNTAX_ERROR",
                           f"unexpected token {self.current.raw!r}",
                           self.current.position)
        return Query(tuple(columns), table, tuple(conditions), order_by,
                     descending, limit, offset)

    def _parse_condition(self) -> Condition:
        column = self._expect_identifier("where_column")
        token = self.current
        if token.kind != "OP" or token.value not in ALLOWED_OPERATORS:
            raise SqlError("UNSUPPORTED_OPERATOR",
                           "expected comparison operator in WHERE",
                           token.position, "where")
        operator = self._advance().value
        value_token = self.current
        if value_token.kind == "STRING":
            self._advance()
            return Condition(column, operator, value_token.value)
        if value_token.kind == "NUMBER":
            self._advance()
            return Condition(column, operator, value_token.value)
        if value_token.kind == "PARAM":
            self._advance()
            return Condition(column, operator, None, value_token.value)
        if value_token.kind == "IDENT":
            upper = value_token.value.upper()
            if upper in ("TRUE", "FALSE"):
                self._advance()
                return Condition(column, operator, upper == "TRUE")
            if upper in WRITE_KEYWORDS:
                raise SqlError("FORBIDDEN_KEYWORD",
                               f"keyword {upper} is not allowed",
                               value_token.position, "where")
        raise SqlError("INVALID_LITERAL",
                       "WHERE values must be quoted strings, numbers, booleans, or parameters",
                       value_token.position, "where")


def parse_sql(sql: str) -> Query:
    """Tokenize and parse one SELECT statement, raising SqlError on problems."""
    if not isinstance(sql, str):
        raise SqlError("INVALID_ARGUMENT", "sql must be a string", field="sql")
    if not sql.strip():
        raise SqlError("EMPTY_QUERY", "sql must not be empty", field="sql")
    tokens = _Lexer(sql).tokenize()
    for token in tokens:
        if token.kind == "IDENT" and token.value.upper() in WRITE_KEYWORDS:
            raise SqlError("FORBIDDEN_KEYWORD",
                           f"keyword {token.value.upper()} is not allowed",
                           token.position)
    return _Parser(tokens).parse()


def _format_literal(value: Any, parameter: str | None) -> str:
    if parameter is not None:
        return f":{parameter}" if parameter else "?"
    if value is None:
        return "NULL"
    if isinstance(value, bool):
        return "TRUE" if value else "FALSE"
    if isinstance(value, str):
        return "'" + value.replace("'", "''") + "'"
    return str(value)


def _normalize_query(query: Query, resolved_columns: Sequence[str] | None = None) -> str:
    columns = ", ".join(resolved_columns or query.columns)
    parts = [f"SELECT {columns} FROM {query.table}"]
    if query.conditions:
        rendered = [
            f"{condition.column} {condition.operator} "
            f"{_format_literal(condition.value, condition.parameter)}"
            for condition in query.conditions
        ]
        parts.append("WHERE " + " AND ".join(rendered))
    if query.order_by is not None:
        parts.append(f"ORDER BY {query.order_by} {'DESC' if query.descending else 'ASC'}")
    if query.limit is not None:
        parts.append(f"LIMIT {query.limit}")
    if query.offset:
        parts.append(f"OFFSET {query.offset}")
    return " ".join(parts)


class InMemoryDatabase:
    """Read-only deterministic table provider populated before querying."""

    def __init__(self, tables: Mapping[str, tuple[Sequence[str], Sequence[Sequence[Any]]]] | None = None) -> None:
        self._tables: dict[str, _Table] = {}
        if tables is not None:
            if not isinstance(tables, Mapping):
                raise TypeError("tables must be a mapping")
            for name, spec in tables.items():
                if not isinstance(spec, tuple) or len(spec) != 2:
                    raise TypeError("each table spec must be (columns, rows)")
                columns, rows = spec
                self.create_table(name, columns, rows)

    def create_table(self, name: str, columns: Sequence[str],
                     rows: Sequence[Sequence[Any]]) -> TableSchema:
        """Validate and store a table exactly once."""
        if not isinstance(name, str) or not IDENTIFIER_RE.match(name):
            raise SqlError("INVALID_IDENTIFIER", f"invalid table name {name!r}", field="table")
        if len(self._tables) >= MAX_TABLE_COUNT:
            raise SqlError("TABLE_LIMIT", f"at most {MAX_TABLE_COUNT} tables allowed")
        if name.lower() in {item.lower() for item in self._tables}:
            raise SqlError("DUPLICATE_TABLE", f"table '{name}' already exists")
        if isinstance(columns, (str, bytes)) or not isinstance(columns, Sequence):
            raise TypeError("columns must be a sequence of names")
        if not columns or len(columns) > MAX_COLUMN_COUNT:
            raise SqlError("INVALID_SCHEMA",
                           f"table needs 1 to {MAX_COLUMN_COUNT} columns")
        column_names: list[str] = []
        for column in columns:
            if not isinstance(column, str) or not IDENTIFIER_RE.match(column):
                raise SqlError("INVALID_IDENTIFIER",
                               f"invalid column name {column!r}", field="column")
            lowered = column.lower()
            if lowered in {item.lower() for item in column_names}:
                raise SqlError("DUPLICATE_COLUMN", f"duplicate column '{column}'")
            column_names.append(column)
        if isinstance(rows, (str, bytes)) or not isinstance(rows, Sequence):
            raise TypeError("rows must be a sequence of row sequences")
        if len(rows) > MAX_ROWS_PER_TABLE:
            raise SqlError("ROW_LIMIT", f"at most {MAX_ROWS_PER_TABLE} rows per table")
        stored_rows: list[tuple[Any, ...]] = []
        for row in rows:
            if isinstance(row, (str, bytes)) or not isinstance(row, Sequence):
                raise TypeError("each row must be a sequence")
            if len(row) != len(column_names):
                raise SqlError("ROW_SHAPE_MISMATCH",
                               f"expected {len(column_names)} values per row")
            values = tuple(row)
            for value in values:
                if not _is_scalar(value):
                    raise SqlError("CELL_TYPE",
                                   f"unsupported cell value of type {type(value).__name__}")
            stored_rows.append(values)
        table = _Table(name, tuple(column_names), tuple(stored_rows))
        self._tables[name] = table
        return table.schema()

    def get_table(self, name: str) -> _Table:
        if not isinstance(name, str):
            raise SqlError("INVALID_ARGUMENT", "table name must be a string", field="table")
        lowered = name.lower()
        for key, table in self._tables.items():
            if key.lower() == lowered:
                return table
        raise SqlError("TABLE_NOT_FOUND", f"table '{name}' does not exist", field="table")

    def table_schemas(self, table: str | None = None) -> tuple[TableSchema, ...]:
        if table is not None:
            return (self.get_table(table).schema(),)
        return tuple(self._tables[key].schema() for key in sorted(self._tables, key=str.lower))


def _bind_parameters(query: Query, params: Any) -> tuple[tuple[Any, ...], tuple[str, ...], list[Diagnostic]]:
    diagnostics: list[Diagnostic] = []
    bound: list[Any] = []
    labels: list[str] = []
    named = [c for c in query.conditions if c.parameter]
    positional = [c for c in query.conditions if c.parameter == ""]
    if params is None:
        if named or positional:
            diagnostics.append(Diagnostic(
                "MISSING_PARAMETER", "query requires parameters but none were supplied",
                field="params"))
            return tuple(bound), tuple(labels), diagnostics
        return (tuple(condition.value for condition in query.conditions),
                tuple(labels), diagnostics)
    if isinstance(params, Mapping):
        if positional:
            diagnostics.append(Diagnostic(
                "PARAMETER_TYPE_MISMATCH",
                "positional markers require a list or tuple, not a mapping",
                field="params"))
            return tuple(bound), tuple(labels), diagnostics
        for condition in query.conditions:
            if condition.parameter:
                if condition.parameter not in params:
                    diagnostics.append(Diagnostic(
                        "MISSING_PARAMETER",
                        f"missing named parameter '{condition.parameter}'",
                        field="params"))
                    return tuple(bound), tuple(labels), diagnostics
                value = params[condition.parameter]
                if not _is_scalar(value):
                    diagnostics.append(Diagnostic(
                        "INVALID_PARAMETER_TYPE",
                        f"parameter '{condition.parameter}' is not a supported scalar",
                        field="params"))
                    return tuple(bound), tuple(labels), diagnostics
                bound.append(value)
                labels.append(condition.parameter)
            else:
                bound.append(condition.value)
    elif isinstance(params, (list, tuple)):
        if named:
            diagnostics.append(Diagnostic(
                "PARAMETER_TYPE_MISMATCH",
                "named markers require a mapping, not a sequence",
                field="params"))
            return tuple(bound), tuple(labels), diagnostics
        if len(params) != len(positional):
            diagnostics.append(Diagnostic(
                "PARAMETER_COUNT_MISMATCH",
                f"expected {len(positional)} positional parameters, got {len(params)}",
                field="params"))
            return tuple(bound), tuple(labels), diagnostics
        position = 0
        for condition in query.conditions:
            if condition.parameter == "":
                value = params[position]
                if not _is_scalar(value):
                    diagnostics.append(Diagnostic(
                        "INVALID_PARAMETER_TYPE",
                        f"positional parameter {position + 1} is not a supported scalar",
                        field="params"))
                    return tuple(bound), tuple(labels), diagnostics
                bound.append(value)
                labels.append(f"?{position + 1}")
                position += 1
            else:
                bound.append(condition.value)
    else:
        diagnostics.append(Diagnostic(
            "PARAMETER_TYPE_MISMATCH",
            "params must be a mapping, list, tuple, or None",
            field="params"))
    return tuple(bound), tuple(labels), diagnostics


@dataclass(frozen=True)
class _Prepared:
    query: Query
    projection: tuple[str, ...]
    bound_values: tuple[Any, ...]
    normalized_sql: str


def _prepare(database: InMemoryDatabase, sql: Any, params: Any,
             max_sql_length: int) -> tuple[_Prepared | None, ValidationResult]:
    if not isinstance(sql, str):
        result = ValidationResult(False, diagnostics=(
            Diagnostic("INVALID_ARGUMENT", "sql must be a string", field="sql"),))
        return None, result
    if len(sql) > max_sql_length:
        result = ValidationResult(False, diagnostics=(
            Diagnostic("SQL_TOO_LONG",
                       f"sql exceeds {max_sql_length} characters", field="sql"),))
        return None, result
    try:
        query = parse_sql(sql)
    except SqlError as exc:
        return None, ValidationResult(False, diagnostics=(exc.diagnostic(),))
    try:
        table = database.get_table(query.table)
        if query.columns == ("*",):
            projection = table.columns
            resolved_projection = list(table.columns)
        else:
            resolved_projection = [table.canonical_column(name) for name in query.columns]
            projection = tuple(resolved_projection)
        conditions: list[Condition] = []
        for condition in query.conditions:
            canonical = table.canonical_column(condition.column)
            conditions.append(Condition(canonical, condition.operator,
                                        condition.value, condition.parameter))
        order_by = (table.canonical_column(query.order_by)
                    if query.order_by is not None else None)
        query = Query(tuple(resolved_projection), table.name, tuple(conditions),
                      order_by, query.descending, query.limit, query.offset)
    except SqlError as exc:
        return None, ValidationResult(False, diagnostics=(exc.diagnostic(),))
    bound, labels, diagnostics = _bind_parameters(query, params)
    if diagnostics:
        return None, ValidationResult(False, diagnostics=tuple(diagnostics))
    normalized = _normalize_query(query)
    validation = ValidationResult(
        True, normalized_sql=normalized, statement_type="SELECT",
        parameters=labels, table=query.table, columns=tuple(projection),
        limit=query.limit, diagnostics=())
    return _Prepared(query, tuple(projection), bound, normalized), validation


def _coerce_comparable(left: Any, right: Any, operator: str, column: str) -> bool:
    if left is None or right is None:
        return False
    left_bool = isinstance(left, bool)
    right_bool = isinstance(right, bool)
    if left_bool or right_bool:
        if left_bool and right_bool:
            if operator in ("=", "<>"):
                return (left == right) if operator == "=" else (left != right)
            raise SqlError("TYPE_MISMATCH",
                           f"ordering comparison on boolean column '{column}' is not supported",
                           field=column)
        raise SqlError("TYPE_MISMATCH",
                       f"cannot compare boolean with non-boolean in column '{column}'",
                       field=column)
    left_number = isinstance(left, (int, float)) and not left_bool
    right_number = isinstance(right, (int, float)) and not right_bool
    if left_number and right_number:
        a, b = left, right
    elif isinstance(left, str) and isinstance(right, str):
        a, b = left, right
    else:
        raise SqlError("TYPE_MISMATCH",
                       f"cannot compare {type(left).__name__} with "
                       f"{type(right).__name__} in column '{column}'",
                       field=column)
    if operator == "=":
        return a == b
    if operator in ("!=", "<>"):
        return a != b
    if operator == "<":
        return a < b
    if operator == "<=":
        return a <= b
    if operator == ">":
        return a > b
    if operator == ">=":
        return a >= b
    raise SqlError("UNSUPPORTED_OPERATOR", f"unsupported operator {operator}")


def _sort_key(value: Any) -> tuple[int, Any]:
    if value is None:
        return (0, 0)
    if isinstance(value, bool):
        return (1, int(value))
    if isinstance(value, (int, float)):
        return (2, float(value))
    return (3, value)


def _effective_limit(query: Query, hard_limit: int,
                     requested: int | None) -> tuple[int | None, list[Diagnostic]]:
    diagnostics: list[Diagnostic] = []
    if requested is not None:
        if isinstance(requested, bool) or not isinstance(requested, int):
            diagnostics.append(Diagnostic("INVALID_ARGUMENT",
                                          "row_limit must be an integer", field="row_limit"))
            return None, diagnostics
        if requested < 1 or requested > hard_limit:
            diagnostics.append(Diagnostic(
                "ROW_LIMIT_EXCEEDED",
                f"row_limit must be between 1 and {hard_limit}", field="row_limit"))
            return None, diagnostics
    limit = hard_limit if requested is None else requested
    if query.limit is not None:
        limit = min(limit, query.limit)
    return limit, diagnostics


class SQLQueryTool:
    """Read-only SQL tool backed by an in-memory database provider."""

    def __init__(self, database: InMemoryDatabase, *,
                 hard_row_limit: int = 100,
                 max_sql_length: int = MAX_SQL_LENGTH) -> None:
        if not isinstance(database, InMemoryDatabase):
            raise TypeError("database must be an InMemoryDatabase")
        if isinstance(hard_row_limit, bool) or not isinstance(hard_row_limit, int):
            raise TypeError("hard_row_limit must be an integer")
        if not 1 <= hard_row_limit <= MAX_ROW_LIMIT:
            raise ValueError(f"hard_row_limit must be between 1 and {MAX_ROW_LIMIT}")
        if isinstance(max_sql_length, bool) or not isinstance(max_sql_length, int):
            raise TypeError("max_sql_length must be an integer")
        if not MIN_SQL_LENGTH_LIMIT <= max_sql_length <= MAX_SQL_LENGTH_LIMIT:
            raise ValueError("max_sql_length is outside supported bounds")
        self.database = database
        self.hard_row_limit = hard_row_limit
        self.max_sql_length = max_sql_length

    def validate_query(self, sql: str, params: Any = None) -> ValidationResult:
        """Validate syntax, schema references, and parameter shape."""
        _, validation = _prepare(self.database, sql, params, self.max_sql_length)
        return validation

    def execute_query(self, sql: str, params: Any = None,
                      row_limit: int | None = None) -> QueryResult:
        """Execute a read-only query with deterministic filtering and limits."""
        prepared, validation = _prepare(self.database, sql, params, self.max_sql_length)
        if prepared is None:
            return QueryResult(False, diagnostics=validation.diagnostics)
        limit, limit_diagnostics = _effective_limit(prepared.query, self.hard_row_limit,
                                                    row_limit)
        if limit_diagnostics:
            return QueryResult(False, diagnostics=tuple(limit_diagnostics))
        query = prepared.query
        table = self.database.get_table(query.table)
        try:
            filtered: list[tuple[Any, ...]] = []
            for row in table.rows:
                matched = True
                for index, condition in enumerate(query.conditions):
                    column_index = table.column_index(condition.column)
                    value = prepared.bound_values[index]
                    if not _coerce_comparable(row[column_index], value,
                                              condition.operator, condition.column):
                        matched = False
                        break
                if matched:
                    filtered.append(row)
            if query.order_by is not None:
                order_index = table.column_index(query.order_by)
                filtered.sort(key=lambda item: _sort_key(item[order_index]),
                              reverse=query.descending)
        except SqlError as exc:
            return QueryResult(False, diagnostics=(exc.diagnostic(),))
        projected_indexes = [table.column_index(name) for name in prepared.projection]
        total_matched = len(filtered)
        offset = query.offset
        window = filtered[offset:offset + limit]
        rows = tuple(tuple(row[index] for index in projected_indexes) for row in window)
        truncated = offset + len(rows) < total_matched
        return QueryResult(
            True, columns=prepared.projection, rows=rows, row_count=len(rows),
            total_matched=total_matched, truncated=truncated,
            limit_applied=limit, offset=offset, diagnostics=())

    def explain_query(self, sql: str, params: Any = None,
                      row_limit: int | None = None) -> ExplainResult:
        """Produce a deterministic plan with row and cost estimates."""
        prepared, validation = _prepare(self.database, sql, params, self.max_sql_length)
        if prepared is None:
            return ExplainResult(False, diagnostics=validation.diagnostics)
        limit, limit_diagnostics = _effective_limit(prepared.query, self.hard_row_limit,
                                                    row_limit)
        if limit_diagnostics:
            return ExplainResult(False, diagnostics=tuple(limit_diagnostics))
        query = prepared.query
        table = self.database.get_table(query.table)
        try:
            matched_rows = table.rows
            if query.conditions:
                kept: list[tuple[Any, ...]] = []
                for row in matched_rows:
                    if all(_coerce_comparable(
                            row[table.column_index(condition.column)],
                            prepared.bound_values[index], condition.operator,
                            condition.column)
                           for index, condition in enumerate(query.conditions)):
                        kept.append(row)
                matched_rows = tuple(kept)
        except SqlError as exc:
            return ExplainResult(False, diagnostics=(exc.diagnostic(),))
        steps: list[PlanStep] = []
        scan_rows = len(table.rows)
        steps.append(PlanStep(1, "scan", f"table {table.name}", 0, scan_rows,
                              round(float(scan_rows), 4)))
        current = scan_rows
        if query.conditions:
            detail = " AND ".join(
                f"{c.column} {c.operator} {_format_literal(c.value, c.parameter)}"
                for c in query.conditions)
            out_rows = len(matched_rows)
            steps.append(PlanStep(len(steps) + 1, "filter", detail, current, out_rows,
                                  round(current * 0.5, 4)))
            current = out_rows
        if query.order_by is not None:
            comparisons = current * math.log2(max(current, 1))
            steps.append(PlanStep(len(steps) + 1, "sort",
                                  f"{query.order_by} {'DESC' if query.descending else 'ASC'}",
                                  current, current, round(comparisons, 4)))
        if query.offset:
            after = max(0, current - query.offset)
            steps.append(PlanStep(len(steps) + 1, "offset", f"skip {query.offset}",
                                  current, after, round(float(min(current, query.offset)), 4)))
            current = after
        after_limit = min(current, limit)
        steps.append(PlanStep(len(steps) + 1, "limit", f"keep {limit}",
                              current, after_limit, round(float(current) * 0.1, 4)))
        total_cost = round(sum(step.cost for step in steps), 4)
        return ExplainResult(True, tuple(steps), after_limit, total_cost,
                             prepared.normalized_sql, ())

    def query_schema(self, table: str | None = None) -> SchemaResult:
        """Introspect all tables or one named table."""
        try:
            schemas = self.database.table_schemas(table)
        except SqlError as exc:
            return SchemaResult(False, diagnostics=(exc.diagnostic(),))
        return SchemaResult(True, schemas, len(schemas), ())


def _require_tool(tool: Any) -> SQLQueryTool:
    if not isinstance(tool, SQLQueryTool):
        raise TypeError("tool must be a SQLQueryTool")
    return tool


def validate_query(tool: SQLQueryTool, sql: str, params: Any = None) -> ValidationResult:
    """Module-level capability for query validation."""
    return _require_tool(tool).validate_query(sql, params)


def execute_query(tool: SQLQueryTool, sql: str, params: Any = None,
                  row_limit: int | None = None) -> QueryResult:
    """Module-level capability for read-only query execution."""
    return _require_tool(tool).execute_query(sql, params, row_limit)


def explain_query(tool: SQLQueryTool, sql: str, params: Any = None,
                  row_limit: int | None = None) -> ExplainResult:
    """Module-level capability for deterministic plan explanation."""
    return _require_tool(tool).explain_query(sql, params, row_limit)


def query_schema(tool: SQLQueryTool, table: str | None = None) -> SchemaResult:
    """Module-level capability for schema introspection."""
    return _require_tool(tool).query_schema(table)
```

## Tests

### Input

```yaml
sql: "SELECT name, age FROM users WHERE age >= :min_age ORDER BY age DESC LIMIT 2"
params: {"min_age": 30}
tables: users with columns id, name, age, active
```

### Expected

```yaml
ok: true
columns: ["name", "age"]
limit_applied: 2
```

```python
def make_sql_tool(hard_row_limit=2):
    db = InMemoryDatabase()
    db.create_table("users", ("id", "name", "age", "active"),
                    [(1, "Ada", 36, True), (2, "Grace", 40, True),
                     (3, "Linus", 28, False), (4, "Alan", 40, False),
                     (5, "Ken", None, True)])
    return SQLQueryTool(db, hard_row_limit=hard_row_limit)


def expect_sql_error(call, code):
    try:
        call()
    except SqlError as exc:
        assert exc.code == code, f"expected {code}, got {exc.code}"
        return
    raise AssertionError(f"expected SqlError {code}")


def test_validate_columns_and_normalization():
    tool = make_sql_tool()
    result = validate_query(tool, "select NAME, age from users where age >= :min and active = true order by age desc limit 2 offset 1", {"min": 30})
    assert result.ok is True
    assert result.statement_type == "SELECT"
    assert result.columns == ("name", "age")
    assert result.table == "users"
    assert result.parameters == ("min",)
    assert result.normalized_sql == "SELECT name, age FROM users WHERE age >= :min AND active = TRUE ORDER BY age DESC LIMIT 2 OFFSET 1"
    star = validate_query(tool, "SELECT * FROM users")
    assert star.columns == ("id", "name", "age", "active")
    assert star.parameters == ()


def test_execute_filter_order_limit_and_truncation():
    tool = make_sql_tool(hard_row_limit=2)
    result = execute_query(tool, "SELECT name, age FROM users WHERE age >= :min ORDER BY age DESC", {"min": 30})
    assert result.ok is True
    assert result.columns == ("name", "age")
    assert result.rows == (("Grace", 40), ("Alan", 40))
    assert result.row_count == 2
    assert result.total_matched == 3
    assert result.limit_applied == 2
    assert result.truncated is True
    page = execute_query(tool, "SELECT name FROM users WHERE active = TRUE ORDER BY id ASC LIMIT 5 OFFSET 1")
    assert page.rows == (("Grace",), ("Ken",))
    assert page.total_matched == 3
    assert page.limit_applied == 2
    assert page.truncated is False
    assert page.offset == 1


def test_positional_parameters_and_literals():
    tool = make_sql_tool(hard_row_limit=10)
    result = execute_query(tool, "SELECT id, name FROM users WHERE name = ? AND age <> ?", ["Ada", 0])
    assert result.ok is True
    assert result.rows == ((1, "Ada"),)
    quoted = execute_query(tool, "SELECT name FROM users WHERE name = 'O''Brien'")
    assert quoted.ok is True and quoted.rows == ()
    empty = execute_query(tool, "SELECT name FROM users WHERE name = :n", {"n": "nobody"})
    assert empty.ok is True and empty.rows == () and empty.total_matched == 0
    assert execute_query(tool, "SELECT id FROM users WHERE age >= 30 LIMIT 0").rows == ()


def test_injection_patterns_and_write_keywords_rejected():
    tool = make_sql_tool()
    attacks = [
        "SELECT * FROM users; DROP TABLE users",
        "SELECT * FROM users -- comment",
        "SELECT * FROM users /* comment */",
        "DELETE FROM users",
        "SELECT * FROM users UNION SELECT * FROM users",
        "SELECT * FROM users WHERE id = 1 OR id = 2",
        "SELECT * FROM users WHERE id = 1 AND 1=1",
        "WITH x AS (SELECT 1) SELECT * FROM x",
    ]
    for sql in attacks:
        result = execute_query(tool, sql)
        assert result.ok is False, sql
        assert result.rows == ()
        assert result.diagnostics and result.diagnostics[0].code in (
            "INJECTION_PATTERN", "MULTIPLE_STATEMENTS", "FORBIDDEN_KEYWORD",
            "UNSUPPORTED_CLAUSE", "SYNTAX_ERROR", "UNEXPECTED_CHARACTER")


def test_parameter_values_are_data_not_sql():
    tool = make_sql_tool()
    payload = "x'; DROP TABLE users; --"
    result = execute_query(tool, "SELECT id FROM users WHERE name = :name", {"name": payload})
    assert result.ok is True and result.rows == ()
    schema = query_schema(tool)
    assert schema.ok is True and schema.tables[0].name == "users"
    assert schema.tables[0].row_count == 5


def test_schema_introspection_and_types():
    tool = make_sql_tool()
    all_schema = query_schema(tool)
    assert all_schema.ok is True and all_schema.table_count == 1
    table = all_schema.tables[0]
    assert table.columns[0] == ColumnSchema("id", "integer", False)
    assert table.columns[2] == ColumnSchema("age", "integer", True)
    assert table.columns[3] == ColumnSchema("active", "boolean", False)
    one = query_schema(tool, "USERS")
    assert one.ok is True and len(one.tables) == 1
    missing = query_schema(tool, "missing")
    assert missing.ok is False and missing.diagnostics[0].code == "TABLE_NOT_FOUND"
    empty_db = InMemoryDatabase()
    empty_db.create_table("empty", ("a", "b"), [])
    empty_schema = SQLQueryTool(empty_db).query_schema()
    assert empty_schema.tables[0].columns[0].data_type == "empty"
    mixed_db = InMemoryDatabase({"mixed": (["v"], [[1], ["two"], [None]])})
    mixed = SQLQueryTool(mixed_db).query_schema("mixed").tables[0].columns[0]
    assert mixed.data_type == "mixed" and mixed.nullable is True


def test_explain_plan_cost_and_steps():
    tool = make_sql_tool(hard_row_limit=2)
    plan = explain_query(tool, "SELECT name FROM users WHERE age >= :a ORDER BY age DESC OFFSET 1", {"a": 30})
    assert plan.ok is True
    assert [step.operation for step in plan.plan] == ["scan", "filter", "sort", "offset", "limit"]
    assert plan.plan[0].rows_out == 5
    assert plan.plan[1].rows_out == 3
    assert plan.plan[3].rows_out == 2
    assert plan.estimated_rows == 2
    assert plan.estimated_cost == round(sum(s.cost for s in plan.plan), 4)
    bad = explain_query(tool, "SELECT nope FROM users")
    assert bad.ok is False and bad.plan == ()


def test_validation_errors_and_limits():
    tool = make_sql_tool(hard_row_limit=3)
    cases = [
        ("", "EMPTY_QUERY"),
        ("   ", "EMPTY_QUERY"),
        ("SELECT * FROM missing", "TABLE_NOT_FOUND"),
        ("SELECT nope FROM users", "COLUMN_NOT_FOUND"),
        ("SELECT id FROM users WHERE nope = 1", "COLUMN_NOT_FOUND"),
        ("SELECT id FROM users ORDER BY nope", "COLUMN_NOT_FOUND"),
        ("SELECT id, id FROM users", "DUPLICATE_COLUMN"),
        ("SELECT id FROM users WHERE id =", "INVALID_LITERAL"),
        ("SELECT id FROM users WHERE id LIKE 1", "UNSUPPORTED_OPERATOR"),
        ("SELECT id FROM users LIMIT 100000", "LIMIT_OUT_OF_RANGE"),
        ("SELECT id FROM users LIMIT -1", "LIMIT_OUT_OF_RANGE"),
        ("SELECT id FROM users OFFSET -2", "OFFSET_OUT_OF_RANGE"),
        ("SELECT id FROM users WHERE id = 'unterminated", "UNTERMINATED_STRING"),
        ("SELECT id FROM users WHERE id = $1", "UNEXPECTED_CHARACTER"),
    ]
    for sql, code in cases:
        result = tool.validate_query(sql)
        assert result.ok is False, sql
        assert result.diagnostics[0].code == code, (sql, result.diagnostics[0].code)
    too_long = tool.validate_query("SELECT id FROM users WHERE name = '" + "a" * 5000 + "'")
    assert too_long.diagnostics[0].code == "SQL_TOO_LONG"
    over = execute_query(tool, "SELECT id FROM users", row_limit=4)
    assert over.ok is False and over.diagnostics[0].code == "ROW_LIMIT_EXCEEDED"
    non_int = execute_query(tool, "SELECT id FROM users", row_limit=True)
    assert non_int.ok is False and non_int.diagnostics[0].code == "INVALID_ARGUMENT"


def test_parameter_errors_and_type_mismatch():
    tool = make_sql_tool()
    missing = execute_query(tool, "SELECT id FROM users WHERE id = :id")
    assert missing.diagnostics[0].code == "MISSING_PARAMETER"
    partial = execute_query(tool, "SELECT id FROM users WHERE id = :id", {})
    assert partial.diagnostics[0].code == "MISSING_PARAMETER"
    wrong_kind = execute_query(tool, "SELECT id FROM users WHERE id = :id", [1])
    assert wrong_kind.diagnostics[0].code == "PARAMETER_TYPE_MISMATCH"
    wrong_kind2 = execute_query(tool, "SELECT id FROM users WHERE id = ?", {"id": 1})
    assert wrong_kind2.diagnostics[0].code == "PARAMETER_TYPE_MISMATCH"
    count = execute_query(tool, "SELECT id FROM users WHERE id = ?", [1, 2])
    assert count.diagnostics[0].code == "PARAMETER_COUNT_MISMATCH"
    bad_value = execute_query(tool, "SELECT id FROM users WHERE id = ?", [[1]])
    assert bad_value.diagnostics[0].code == "INVALID_PARAMETER_TYPE"
    bad_float = execute_query(tool, "SELECT id FROM users WHERE id = ?", [float("nan")])
    assert bad_float.diagnostics[0].code == "INVALID_PARAMETER_TYPE"
    mismatch = execute_query(tool, "SELECT id FROM users WHERE age > 'thirty'")
    assert mismatch.ok is False and mismatch.diagnostics[0].code == "TYPE_MISMATCH"
    null_filter = execute_query(tool, "SELECT id FROM users WHERE age > :a", {"a": None})
    assert null_filter.ok is True and null_filter.rows == ()
    bool_order = execute_query(tool, "SELECT id FROM users WHERE active > FALSE")
    assert bool_order.ok is False and bool_order.diagnostics[0].code == "TYPE_MISMATCH"


def test_database_setup_validation_and_module_guards():
    db = InMemoryDatabase()
    db.create_table("t", ["a", "b"], [(1, "x")])
    expect_sql_error(lambda: db.create_table("T", ["a"], []), "DUPLICATE_TABLE")
    expect_sql_error(lambda: db.create_table("bad-name", ["a"], []), "INVALID_IDENTIFIER")
    expect_sql_error(lambda: db.create_table("x", ["a", "A"], []), "DUPLICATE_COLUMN")
    expect_sql_error(lambda: db.create_table("y", ["a"], [(1, 2)]), "ROW_SHAPE_MISMATCH")
    expect_sql_error(lambda: db.create_table("z", ["a"], [[{"x": 1}]]), "CELL_TYPE")
    expect_sql_error(lambda: db.get_table("missing"), "TABLE_NOT_FOUND")
    try:
        SQLQueryTool("not-a-database")
    except TypeError:
        pass
    else:
        raise AssertionError("expected TypeError")
    for bad_limit in (0, 1001):
        try:
            SQLQueryTool(db, hard_row_limit=bad_limit)
        except ValueError:
            pass
        else:
            raise AssertionError("expected ValueError")
    try:
        validate_query(object(), "SELECT * FROM t")
    except TypeError:
        pass
    else:
        raise AssertionError("expected TypeError")
    seeded = InMemoryDatabase({"seed": (["id"], [[1], [2]])})
    seeded_tool = SQLQueryTool(seeded)
    assert execute_query(seeded_tool, "SELECT id FROM seed ORDER BY id").rows == ((1,), (2,))
```

## Examples

### Parameterized filter, ordering, and row cap

```python
sql_demo_db = InMemoryDatabase()
sql_demo_db.create_table(
    "orders",
    ["id", "customer", "total", "status"],
    [(1, "ada", 120.5, "paid"), (2, "grace", 80.0, "paid"),
     (3, "linus", 42.25, "open"), (4, "ada", 15.0, "open")],
)
sql_demo_tool = SQLQueryTool(sql_demo_db, hard_row_limit=3)
sql_demo_result = sql_demo_tool.execute_query(
    "SELECT customer, total FROM orders WHERE status = :status ORDER BY total DESC",
    {"status": "paid"},
)
print("columns:", sql_demo_result.columns)
print("rows:", sql_demo_result.rows)
print("matched:", sql_demo_result.total_matched, "truncated:", sql_demo_result.truncated)
```

### Validation failure and injection guard

```python
sql_attack = sql_demo_tool.execute_query("SELECT * FROM orders; DELETE FROM orders")
print("attack:", sql_attack.ok, sql_attack.diagnostics[0].code)
sql_safe = sql_demo_tool.execute_query(
    "SELECT id FROM orders WHERE customer = :name",
    {"name": "ada'; DROP TABLE orders; --"},
)
print("safe_data:", sql_safe.ok, sql_safe.rows)
print("validation:", sql_demo_tool.validate_query("SELECT nope FROM orders").diagnostics[0].code)
```

### Explain plan and schema introspection

```python
sql_plan = sql_demo_tool.explain_query(
    "SELECT customer, total FROM orders WHERE status = :status ORDER BY total DESC",
    {"status": "paid"},
)
for sql_step in sql_plan.plan:
    print(sql_step.step, sql_step.operation, sql_step.rows_out, sql_step.cost)
print("estimated:", sql_plan.estimated_rows, sql_plan.estimated_cost)
sql_schema = sql_demo_tool.query_schema()
for sql_table in sql_schema.tables:
    types = [(column.name, column.data_type, column.nullable) for column in sql_table.columns]
    print(sql_table.name, sql_table.row_count, types)
```

## Conformance

| Requirement | Status | Evidence |
|-------------|--------|----------|
| Frontmatter identity and capabilities | Conformant | `example-sql-query-tool`, four declared capabilities, version `2.0.0` |
| Read-only SQL subset parser | Conformant | Lexer and recursive-descent parser with documented grammar |
| Injection guard | Conformant | Semicolons, comments, forbidden keywords, and OR rejected by tests |
| Parameter binding | Conformant | Named mapping, positional sequence, missing/count/type errors tested |
| Parameter values treated as data | Conformant | Injection string bound as value leaves schema intact |
| Deterministic in-memory executor | Conformant | Stable filter, sort, offset, limit, total matched, truncation tests |
| Row limit enforcement | Conformant | Hard cap, explicit cap validation, SQL LIMIT clamping |
| Explain plan | Conformant | Ordered steps, rows, costs, total cost and estimate tested |
| Schema introspection | Conformant | Types, nullability, empty and mixed tables, missing table tested |
| No external side effects | Conformant | Standard library only; no files, sockets, clock, or dynamic code |

## Failure Modes

| Condition | Behavior | Recovery |
|-----------|----------|----------|
| SQL empty, whitespace, or longer than limit | `ok=False` with `EMPTY_QUERY` or `SQL_TOO_LONG` | Send one bounded SELECT statement |
| Semicolon, comment markers, or multiple statements | `ok=False` with `INJECTION_PATTERN` or `MULTIPLE_STATEMENTS` | Pass values through parameters instead of SQL text |
| Forbidden write or administrative keyword | `ok=False` with `FORBIDDEN_KEYWORD` | Rewrite as a supported SELECT |
| Malformed syntax, unterminated string, unknown operator | `ok=False` with syntax or literal diagnostic and position | Fix statement according to supported grammar |
| Unknown table, column, or order column | `ok=False` with `TABLE_NOT_FOUND` or `COLUMN_NOT_FOUND` | Call `query_schema` and use canonical names |
| Missing, extra, or wrong-kinded parameters | `ok=False` with parameter diagnostic | Match markers to mapping keys or ordered values |
| Non-scalar or non-finite parameter value | `ok=False` with `INVALID_PARAMETER_TYPE` | Pass `None`, bool, finite number, or bounded string |
| Comparison between incompatible types | `ok=False` with `TYPE_MISMATCH`, no rows returned | Cast or compare like-typed values |
| Explicit `row_limit` outside hard cap | `ok=False` with `ROW_LIMIT_EXCEEDED` | Omit `row_limit` or stay within `1..hard_row_limit` |
| Zero matches or offset beyond table | `ok=True`, empty rows, accurate `total_matched` | Treat as empty page and adjust filter or offset |
| Schema setup duplicate or malformed | Setup raises `SqlError`, `TypeError`, or `ValueError` | Fix provider setup before capability calls |

## Quick Reference

| API | Signature | Returns |
|-----|-----------|---------|
| Database | `InMemoryDatabase(tables=None)` or `create_table(name, columns, rows)` | Configured provider |
| Tool | `SQLQueryTool(database, *, hard_row_limit=100, max_sql_length=4096)` | Read-only tool |
| `validate_query` | `validate_query(tool, sql, params=None)` | `ValidationResult` |
| `execute_query` | `execute_query(tool, sql, params=None, row_limit=None)` | `QueryResult` |
| `explain_query` | `explain_query(tool, sql, params=None, row_limit=None)` | `ExplainResult` |
| `query_schema` | `query_schema(tool, table=None)` | `SchemaResult` |
| `parse_sql` | `parse_sql(sql)` | `Query` or raises `SqlError` |
| `SqlError` | `SqlError(code, message, position=0, field="sql")` | Exception with `diagnostic()` |

## Related Modules

- [Tool System](../system.mam) — composition root for this example folder
- [Rate-Limited HTTP Fetcher](./tool.mam) — sibling tool with structured diagnostics
- [Scoped File Read Tool](./file-read-tool.mam) — sibling read-only data access tool
- [Tool Template (Advanced)](../../../templates/tool/tool-advanced.mam) — reusable production tool pattern

## References

- [MAM Specification](../../../../plan-doc/full-mam.md)
- [Tool templates](../../../../modules/templates/tool/)
- [SQL SELECT syntax overview](https://www.sqlite.org/lang_select.html)
- [Tool README](../README.md)
