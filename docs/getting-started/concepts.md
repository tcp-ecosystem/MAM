# Core Concepts

> **Understand the fundamental building blocks of MAM.**

---

## What is MAM?

MAM (Machine Agent Modules) transforms Markdown into a universal Intermediate Representation (IR) for AI systems. It treats Markdown as an executable knowledge module that both humans and machines can understand.

### The Problem MAM Solves

| Problem | MAM Solution |
|---------|--------------|
| Markdown is just text | MAM makes it structured and executable |
| AI needs context | MAM provides metadata + code + instructions |
| Tools can't interoperate | MAM is runtime-agnostic |
| Documentation drifts from code | MAM keeps them in one file |
| No standard for AI modules | MAM defines a universal spec |

---

## Core Principles

### 1. Markdown First

Markdown is always the source of truth. No proprietary syntax, no hidden formats.

```markdown
## Purpose

This is readable by humans AND parseable by machines.
```

### 2. Human First

Never sacrifice readability. If a human can't read it, it's not a valid module.

```markdown
## Rules

- Keep it simple
- Be explicit
- Document everything
```

### 3. Machine Friendly

Every section must be extractable as structured data. The parser can extract any section programmatically.

### 4. Deterministic

Same module always produces the same AST. No randomness, no side effects during parsing.

### 5. Modular

Each section is independent. You can add, remove, or modify sections without affecting others.

### 6. Extensible

Users can add new section types via the plugin system.

### 7. Runtime Agnostic

Python, JavaScript, Rust, Go, Java, C# should all be able to execute MAM modules.

---

## Module Structure

Every MAM module has three layers:

```
┌─────────────────────────────────────────┐
│           YAML Front Matter             │  ← Metadata layer
├─────────────────────────────────────────┤
│           Markdown Body                 │  ← Content layer
│  ┌─────────────────────────────────┐    │
│  │       MAM Sections              │    │  ← Structure layer
│  └─────────────────────────────────┘    │
└─────────────────────────────────────────┘
```

### Front Matter

The metadata layer. Contains module identity, version, runtime, and configuration.

```yaml
---
id: my-module
version: 2.0.0
name: My Module
author: Your Name
runtime: python
---
```

### Sections

Structured content areas defined by Markdown headings:

```markdown
## Purpose

What this module does.

## Inputs

What the module expects.

## Outputs

What the module produces.
```

### Code Blocks

Executable code embedded in sections:

```markdown
## Python

```python
def process(data):
    return transformed(data)
```
```

---

## Section Types

MAM defines 19 standard section types:

| Section | Purpose | Required |
|---------|---------|----------|
| `Purpose` | Module objective | Yes |
| `Inputs` | Input parameters | No |
| `Outputs` | Output values | No |
| `Rules` | Behavioral constraints | No |
| `Workflow` | Process definition | No |
| `Mermaid` | Visual diagrams | No |
| `Python` | Python code | No |
| `JavaScript` | JavaScript code | No |
| `Prompt` | LLM instructions | No |
| `Memory` | Persistent state | No |
| `Examples` | Usage examples | No |
| `Tests` | Validation rules | No |
| `References` | External links | No |
| `Dependencies` | Required modules | No |
| `Exports` | Public interface | No |
| `Imports` | Required imports | No |
| `Plugins` | Plugin requirements | No |
| `Permissions` | Security requirements | No |
| `Capabilities` | System capabilities | No |

---

## The AST (Abstract Syntax Tree)

When you parse a MAM module, it produces an AST — a tree structure representing the document:

```
MAMModule
├── FrontMatter
│   ├── id: "my-module"
│   ├── version: "1.0.0"
│   └── runtime: "python"
├── Section: "Purpose"
│   └── Content: "What this module does."
├── Section: "Python"
│   └── CodeBlock: "python"
│       └── "def process(data): ..."
└── Section: "Examples"
    └── CodeBlock: "python"
        └── "result = process(input)"
```

### AST Node Types

```typescript
interface MAMModule {
  type: 'MAMModule';
  frontmatter: FrontMatterNode;
  sections: SectionNode[];
  location: SourceLocation;
}

interface SectionNode {
  type: 'Section';
  name: string;
  level: number;
  content: ContentNode[];
  location: SourceLocation;
}
```

---

## Parsing Pipeline

The flow from Markdown to executable output:

```
Markdown (.mam.md)
      │
      ▼
   Lexer ──────────────────────────────────┐
      │                                     │
      ▼                                     │
   Parser ─────────────────────────────────┐│
      │                                     ││
      ▼                                     ││
   AST Construction ──────────────────────┐││
      │                                    │││
      ▼                                    │││
   Validator ────────────────────────────┐│││
      │                                    ││││
      ▼                                    ││││
   Runtime ──────────────────────────────┐││││
      │                                    │││││
      ▼                                    │││││
   Output (JSON, HTML, Executable)        │││││
                                          │││││
   Error Handling ◄───────────────────────┘││││
   Logging ◄───────────────────────────────┘│││
   Security ◄───────────────────────────────┘││
   Memory ◄──────────────────────────────────┘│
   Caching ◄──────────────────────────────────┘
```

---

## Execution and Compilation

`.mam` modules execute natively by default (`mam run file.mam`); compilation to
target languages is a separate path (`mam compile file.mam --target <target>`).
Native code-block execution and LIR are described in the
[Code Blocks Guide](../guides/codeblocks.md) and
[LIR](../architecture/LIR.md).

Target compilation outputs:

| Target | Output |
|--------|--------|
| Python | Python module |
| JavaScript | JS/TS module |
| Go | Go package |
| Rust | Rust crate |
| OpenAI | API config |
| LangGraph | Graph definition |
| CrewAI | Agent config |
| Claude | Tool definition |
| Docker | Container config |

---

## Native Runtime Contexts

`mam run` executes embedded code blocks in their own runtimes. All detected
languages in a module run as separate subprocesses; same-language
implementation, test, and example blocks run together.

| Section / fences | Runtime | Requirement |
|------------------|---------|-------------|
| `## Python` (`python`, `py`) | Python | `python` (or `py` on Windows) |
| `## JavaScript` / `## TypeScript` (`javascript`, `js`, `typescript`, `ts`) | Node.js | `node`; TypeScript needs Node 22.6+ type stripping |
| `## Shell` (`bash`, `sh`, `shell`) | Bash / sh | `bash` or `sh` (Git Bash paths probed on Windows) |
| `## PowerShell` (`powershell`, `pwsh`, `ps1`) | PowerShell | `pwsh` or `powershell` |
| `## Go` (`go`, `golang`) | Go | `go` toolchain |
| `## Rust` (`rust`, `rs`) | Rust | `rustc` |

Runtime executables can be pinned with `MAM_PYTHON`, `MAM_NODE`, `MAM_BASH`,
`MAM_POWERSHELL`, `MAM_GO`, and `MAM_RUSTC`.

---

## Trust Boundary

Native code-block execution is **not a sandbox**. Each language runs in a local
subprocess with an allowlisted environment, project-root cwd, a process-tree
timeout, and a 1 MiB per-stream output cap. Executed code still has the OS
permissions of the user running `mam`, including filesystem and network access.
Only run trusted `.mam` modules; use OS-level isolation for untrusted code.

The legacy `mam run --sandbox process|vm|docker` path is opt-in and separate.
See the [Code Blocks Guide](../guides/codeblocks.md).

---

## Plugin System

Extend MAM with plugins:

```typescript
interface MAMPlugin {
  name: string;
  version: string;
  sections?: SectionDefinition[];
  rules?: ValidationRule[];
  contexts?: ExecutionContext[];
  exporters?: Exporter[];
}
```

### Plugin Types

| Type | Purpose |
|------|---------|
| Section plugins | Add new section types |
| Validation plugins | Add custom validation rules |
| Runtime plugins | Add execution contexts |
| Export plugins | Add output formats |

---

## Validation Levels

| Level | What It Checks |
|-------|----------------|
| `syntax` | Valid Markdown structure |
| `schema` | Valid YAML front matter |
| `semantic` | Correct section content |
| `strict` | All rules enforced |

---

## Memory System

Modules can maintain state across executions:

```markdown
## Memory

```yaml
user_preferences:
  language: en
  theme: dark
session_count: 0
```
```

Memory is persisted between runs and shared across sections.

---

## Summary

| Concept | Description |
|---------|-------------|
| Module | A `.mam.md` file with front matter + sections |
| Front Matter | YAML metadata at the top of the file |
| Section | Content area defined by `##` heading |
| AST | Parsed tree representation of the module |
| Compiler | Transforms AST to target language |
| Runtime | Executes compiled modules |
| Sandbox | Isolated execution environment |
| Plugin | Extension that adds capabilities |

---

## Next Steps

- [Specification](../specification/overview.md) — Formal language spec
- [Architecture](../architecture/overview.md) — System design
- [Writing Modules](../guides/writing-modules.md) — Hands-on guide

---

**Last Updated:** 2026-07-24
**MAM Version:** 1.0.0
