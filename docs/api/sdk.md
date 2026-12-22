# SDK Reference

> **Language SDK documentation for MAM.**

---

## Overview

The SDK family lives under `sdk/` and shares one conformance layer. The
normative contract is [sdk/core/CONFORMANCE.md](../../sdk/core/CONFORMANCE.md);
fixtures, JSON schemas and the reference runner live in `sdk/core/`.

| SDK | Path | Package / artifact | Notes |
|-----|------|--------------------|-------|
| Core conformance | `sdk/core/` | `@mam/core` (private workspace package) | Contract, schemas, fixtures, fixture runner |
| TypeScript (reference) | `sdk/typescript/` | `@mam/sdk-typescript` | ESM, workspace engine dependencies, Vitest |
| JavaScript | `sdk/javascript/` | `@mam/sdk-javascript` | ESM, TypeScript declarations, Vitest |
| Python | `sdk/python/` | `mam-sdk` (`pyproject.toml`) | `mam` CLI entry, pytest suite |
| Go | `sdk/go/` | Go module | Includes parser, validator, runtime, CLI support modules |
| Rust | `sdk/rust/` | Cargo crate | Parser, validator, runtime, support modules |
| Java | `sdk/java/` | Maven/Gradle source tree | Dependency-free parser/validator/runtime |
| C# | `sdk/csharp/` | .NET source tree | Parser, validator, runtime, test harness |
| C | `sdk/c/` | C11 sources | Dependency-free parser/runtime, tests |
| C++ | `sdk/cpp/` | C++17 sources | Parser/runtime, test |
| Ruby | `sdk/ruby/` | Gem sources | Parser, runtime, test |
| SQL | `sdk/sql/` | SQL schemas/queries | Storage and query layer for parsed modules |

Each directory has a `README.md` with its language-specific build and test
instructions. **Publication status:** the npm packages (`@mam/*`) and the
Python package are staged in this repository but were not published to public
registries as of October 2026; see `plan-doc/task-plan.md` Phase 4. Install from
the workspace or build from source until the release lands.

---

## Core conformance

`sdk/core/` defines the shared contract for all language SDKs:

- `CONFORMANCE.md` — normative semantics (frontmatter, sections, AST, validator,
  runtime, plugins, support modules)
- `schema/frontmatter.schema.json`, `schema/section.schema.json` — JSON schemas
- `fixtures/` — shared `.mam.md` cases and expected JSON
- `runner/index.mjs` — runs the fixtures against the TypeScript reference SDK

```bash
pnpm --filter @mam/sdk-typescript build
node sdk/core/runner/index.mjs
```

---

## TypeScript SDK

Install command once published: `npm install @mam/sdk-typescript`.

```ts
import { parseFile, validate, userAgent } from '@mam/sdk-typescript';

const module = await parseFile('agent.mam.md');
const report = validate(module);
console.log(userAgent(), report.is_valid);
```

The parser preserves unknown section titles as `Custom` sections. SDK support
modules include `config`, `cache`, `format`, `graph`, `template`, and `doctor`.
See [sdk/typescript/README.md](../../sdk/typescript/README.md).

---

## JavaScript SDK

Install command once published: `npm install @mam/sdk-javascript`.

```ts
import { parseMAM, MAMModule } from '@mam/sdk-javascript';

const result = parseMAM(content);
const module = new MAMModule({ name: 'my-module', version: '1.0.0' });
```

See [sdk/javascript/README.md](../../sdk/javascript/README.md).

---

## Python SDK

Build from source or install `mam-sdk` once published.

```python
from mam import parse_mam, validate, MAMModule

result = parse_mam(content)
issues = validate(result.ast)
module = MAMModule.from_ast(result.ast)
```

The Python package also exposes CLI formatting, diagnostics, cache, config,
graph, template, and runtime modules. Run its tests with `pytest` in
`sdk/python/`. See [sdk/python/README.md](../../sdk/python/README.md).

---

## Other language SDKs

| Language | Quick start |
|----------|-------------|
| Go | See [sdk/go/README.md](../../sdk/go/README.md) |
| Rust | See [sdk/rust/README.md](../../sdk/rust/README.md) |
| Java | See [sdk/java/README.md](../../sdk/java/README.md) |
| C# | See [sdk/csharp/README.md](../../sdk/csharp/README.md) |
| C | See [sdk/c/README.md](../../sdk/c/README.md) |
| C++ | See [sdk/cpp/README.md](../../sdk/cpp/README.md) |
| Ruby | See [sdk/ruby/README.md](../../sdk/ruby/README.md) |
| SQL | See [sdk/sql/README.md](../../sdk/sql/README.md) |

These SDKs implement the same conformance contract in their own language and
are maintained independently of the compiler workspace packages.

---

## References

- [Core conformance](../../sdk/core/CONFORMANCE.md)
- [Parser API](./parser.md)
- [AST API](./ast.md)
- [Validator API](./validator.md)
- [Runtime API](./runtime.md)
- [Task plan: npm/PyPI release](../../plan-doc/task-plan.md)
