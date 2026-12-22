# CLI API Reference

> **API documentation for the MAM CLI.**

---

## Overview

The CLI provides command-line tools for working with MAM modules. This reference covers the core commands and options; run `mam --help` for the current full list (51 commands plus `help`, with aliases).

---

## Installation

```bash
npm install -g @mam/cli
```

---

## Commands

### mam init

Initialize a new MAM module.

```bash
mam init [options]
```

**Options:**

| Option | Description |
|--------|-------------|
| `--template <name>` | Template to use (basic, full, agent) |
| `--name <name>` | Module name |
| `--author <name>` | Author name |
| `--runtime <runtime>` | Runtime (python, javascript) |

**Example:**

```bash
mam init --template full --name my-module --author LifeJiggy
```

---

### mam validate

Validate a MAM module.

```bash
mam validate <file> [options]
```

**Options:**

| Option | Description |
|--------|-------------|
| `--level <level>` | Validation level (syntax, schema, semantic, strict) |
| `--format <format>` | Output format (json, text) |

**Example:**

```bash
mam validate my-module.mam.md --level strict
```

---

### mam build

Build module to AST.

```bash
mam build <file> [options]
```

**Options:**

| Option | Description |
|--------|-------------|
| `--output <path>` | Output directory |
| `--format <format>` | Output format (json, yaml) |

---

### mam lint

Lint a MAM module.

```bash
mam lint <file> [options]
```

**Options:**

| Option | Description |
|--------|-------------|
| `--fix` | Auto-fix issues |
| `--format <format>` | Output format |

---

### mam format

Format a MAM module.

```bash
mam format <file> [options]
```

**Options:**

| Option | Description |
|--------|-------------|
| `--in-place` | Format in place |
| `--check` | Check only, don't modify |

---

### mam ast

Dump AST.

```bash
mam ast <file> [options]
```

**Options:**

| Option | Description |
|--------|-------------|
| `--format <format>` | Output format (json, yaml, pretty) |
| `--stats` | Show statistics |

---

### mam export

Export to other formats.

```bash
mam export <file> [options]
```

**Options:**

| Option | Description |
|--------|-------------|
| `--format <format>` | Export format (json, html, markdown) |
| `--output <path>` | Output file |

---

### mam compile

Compile to target language.

```bash
mam compile <file> [options]
```

**Options:**

| Option | Description |
|--------|-------------|
| `-t, --target <target>` | Target language |
| `--output <path>` | Output file |

**Targets:**

- `python`
- `javascript`
- `typescript`
- `go`
- `rust`
- `openai`
- `langgraph`
- `crewai`
- `claude`

---

### mam doctor

Check environment.

```bash
mam doctor
```

---

### mam docs

Generate documentation.

```bash
mam docs <file> [options]
```

**Options:**

| Option | Description |
|--------|-------------|
| `--output <path>` | Output directory |

---

### mam test

Run module tests.

```bash
mam test <file> [options]
```

**Options:**

| Option | Description |
|--------|-------------|
| `--verbose` | Verbose output |

---

### mam serve

Start development server.

```bash
mam serve [options]
```

**Options:**

| Option | Description |
|--------|-------------|
| `--port <port>` | Server port |
| `--host <host>` | Server host |

---

### mam install

Install dependencies.

```bash
mam install [options]
```

---

### mam publish

Publish to registry.

```bash
mam publish [options]
```

**Options:**

| Option | Description |
|--------|-------------|
| `--registry <url>` | Registry URL |
| `--tag <tag>` | Version tag |

---

### mam run

Run a `.mam` module natively, or the project entry when inside a `mam.toml`
project.

```bash
mam run [file] [options]
```

**Options:**

| Option | Description |
|--------|-------------|
| `-i, --inputs <inputs>` | Input JSON string or `@file.json` |
| `-t, --timeout <timeout>` | Execution timeout in ms (default `30000`) |
| `--target <target>` | Execution target (`python`, `javascript`, `go`, `rust`) |
| `--sandbox <sandbox>` | Opt-in legacy sandbox (`process`, `vm`, `docker`) |
| `--env <env>` | Environment variables (`KEY=VALUE,...`) |
| `--memory-limit <limit>` | Memory limit in MB (default `256`) |
| `--no-validate` | Skip validation before execution |
| `--no-memory` | Disable memory/context persistence |
| `-v, --verbose` | Verbose output |
| `-f, --format <format>` | `text` or `json` (default `text`) |
| `--dry-run` | Show execution plan without running |

Native execution runs embedded code blocks (Python, JavaScript/TypeScript,
Shell, PowerShell, Go, Rust) and any declared LIR implementations. The
single-language result is under `output.execution`; multi-language results are
also listed in `output.executions`. `--format json` keeps stdout JSON-only;
observability goes to stderr. Code blocks are subprocess-hardened but **not
sandboxed**; see the [Code Blocks Guide](../guides/codeblocks.md).

---

### mam lir

Inspect and invoke external (host-language) implementations declared under
frontmatter `implementations:`. LIR supports Python and Node
(JavaScript/TypeScript).

```bash
mam lir probe [--language python|javascript|typescript] [--format json]
mam lir list <file> [--format json]
mam lir invoke <file> <id> [--input <json|@file>] [--timeout <ms>] [--format json]
```

`mam run` composes declared implementations in document order and supports
`inputFrom` envelopes. See [LIR](../architecture/LIR.md).

---

### mam new

Create a `.mam` module plus its byte-identical `.mam.md` twin from a template.

```bash
mam new <type> <name> [options]
```

**Options:**

| Option | Description |
|--------|-------------|
| `-d, --dir <dir>` | Output directory |
| `--force` | Overwrite existing files |
| `-q, --quiet` | Suppress non-essential output |

Template lookup searches the repository layout (`modules/templates`) and the
flat CLI bundle (`templates/init`). `api` aliases the interface template.

---

### mam migrate

Migrate module to new version.

```bash
mam migrate <file> [options]
```

**Options:**

| Option | Description |
|--------|-------------|
| `--from <version>` | Source version |
| `--to <version>` | Target version |

---

### mam graph

Show dependency graph.

```bash
mam graph [options]
```

**Options:**

| Option | Description |
|--------|-------------|
| `--format <format>` | Output format (text, mermaid) |

---

## Global Options

| Option | Description |
|--------|-------------|
| `--help` | Show help |
| `--version` | Show version |
| `--verbose` | Verbose output |
| `--quiet` | Quiet output |

---

## Configuration

### mam.config.json

```json
{
  "defaultRuntime": "python",
  "validationLevel": "schema",
  "sandboxType": "process",
  "outputFormat": "json",
  "plugins": []
}
```

---

## Example Workflow

```bash
# Initialize
mam init --name my-module

# Develop
mam validate my-module.mam.md
mam lint my-module.mam.md

# Build
mam build my-module.mam.md

# Test
mam test my-module.mam.md

# Export
mam export my-module.mam.md --format json

# Publish
mam publish
```

---

## References

- [CLI Architecture](../architecture/cli.md)
- [Writing Modules](../guides/writing-modules.md)

---

**Last Updated:** 2026-07-24
**MAM Version:** 1.0.0
