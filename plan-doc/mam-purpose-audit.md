# MAM Purpose Audit — Does the Codebase Deliver What MAM Claims?

**Snapshot:** 2026-12-28 · branch `main` · Windows PowerShell + Node 24.18.1 local host  
**Scope:** Core claim in `README.md`: *"Describe Systems. Compile Anywhere."* Markdown as source of truth, native execution, multi-language interoperability, project/system composition, and `mam convert` as the adoption bridge.

This audit separates **what is actually verified** from **what the documentation currently implies**. It is intentionally conservative: a feature exists only where code plus an executed check proves it.

---

## Remediation update (post-audit implementation)

The original findings below are preserved as the audit record. These P0/P1 code-level gaps were addressed after the snapshot:

- **System/project execution implemented.** `mam run` in project mode (no file argument) now loads the entry system, resolves reachable dependencies/modules in topological order, executes each module through the native code-block/LIR pipeline, fails fast on a failing module, and aggregates results under `output.modules.<id>` + `output.composition`. `projectRunCommand`/`executeProjectRun` in `cli/src/commands/project.ts`; tests in `cli/tests/project/system-run.test.ts` (4/4, Python + JavaScript modules in dependency order + failure skip + dry-run + validation failure). Verified on `standalone/mam-starter-basic`: `mam run --inputs "@input.json" --format json` now executes `modules/greeter.mam` and returns the greeting under `output.modules.greeter.output.execution.result`.
- **Behavioral compilation for Python + JavaScript.** Active CLI generators embed matching implementation code blocks and execute them with JSON inputs (`MAM_INPUTS`), returning `{ result, variables }`. Tests in `cli/tests/commands/compile-behavior.test.ts` (2/2). **Still scaffold-only:** TypeScript, Go, Rust, C#, Java, WASM and the non-code config targets do not translate/embed behavior yet.
- **Execution permission preflight.** Explicit frontmatter denials (`exec: denied`, `python: none`, etc.) block code/LIR execution before spawning; CLI v2 runtime now uses `DefaultPermissionChecker` instead of an allow-all checker. Tests in `cli/tests/commands/run.test.ts` (permission denial cases). Filesystem/network isolation and OS-level sandboxing remain deployment responsibilities.
- **Validator structured runtime compatibility.** `@mam/validator` now accepts `runtime: { language, version }` (with tests), matching the parser and ecosystem modules.
- **Registry auth tokens at rest.** `registry/server` auth state v2 stores token hashes only; v1 raw-token files migrate on load. Auth suite **103/103** passed. (See production audit for remaining auth/scale gaps.)

**Still open after remediation:** runtime v2 `executeSystem` remains a structural engine path (CLI project run now uses the real execution pipeline); sandboxed multi-tenant worker execution; behavioral generation for remaining compiler targets; registry database/object storage/horizontal scale; npm/PyPI publishing credentials; load/SLO/DR programs.

---

## 1. Executive verdict

| Claim | Verdict | One-line reason |
|---|---|---|
| Markdown first / human-readable source | **Strong for authored MAM** | Real parser/AST and `.mam` + `.mam.md` twins; not arbitrary Markdown (structured frontmatter + section grammar; some prose punctuation gaps). |
| Describe modules deterministically | **Strong** | Parser, AST, transformer and 34 executable spec modules are real and tested. |
| Describe *systems* and compose them | **Partial** | `mam.toml` graph/loader/build are real; execution of a system's member modules is not wired. |
| Execute natively | **Strong single-module; weak system-wide** | Embedded code blocks and LIR run; `mam run system.mam` only executes the system file itself. |
| Multi-language interoperability | **Partial** | Python/Node/Shell/PowerShell code blocks and Python/JS/TS LIR work; languages run isolated, not shared-state; Go/Rust toolchains not proven on this host. |
| Compile anywhere | **Scaffold only today** | 19 target generators emit target-shaped skeletons with `Core logic placeholder`; module code/logic is not compiled into them. |
| Safe for production/multi-tenant execution | **Not yet** | Code blocks are trusted subprocesses; CLI permission checker allows everything; no sandbox. |
| `mam convert` as adoption bridge | **Good after this pass for conservative single-file conversion** | Now emits twin, merges frontmatter safely, is fence-aware, validates fully, writes atomically; still does not semantically remap sections/code blocks. |

**Bottom line:** MAM currently proves "Markdown description of a single module can be parsed, validated and executed natively, and can be emitted as target-shaped scaffolds." It does **not yet** prove the full proposition "a composed system described once executes natively and compiles behaviorally to any runtime." The gap is architectural, not cosmetic, and is tracked below.

---

## 2. What MAM says it is

From `README.md`:

- MAM is a **System Description Language (SDL)** whose reference syntax is Markdown.
- It transforms Markdown into a universal IR; developers **describe systems once, execute them natively**, and **compile them to any compliant runtime**.
- `.mam` / `.mam.md` are context units; modules compose into systems via `mam.toml`.
- "MAM never executes. MAM compiles" is still stated in `compiler/src/index.ts`, while the CLI/runtime advertises native execution. That wording split is itself a useful signal: the codebase has two partially overlapping paths.

---

## 3. Pillar-by-pillar evidence

### 3.1 Markdown as source of truth

**What works**

- `parser/src/` tokenizes Markdown-shaped MAM, parses YAML frontmatter, sections, tables, lists, code fences and inline constructs into a `MAMModule` AST.
- Canonical modules are authored as `.mam` with byte-identical `.mam.md` twins.
- The spec corpus (`spec/SPEC.mam`) composes **13 grammar + 20 section = 33 modules**; all **34** spec `.mam` modules run, and `spec/grammar` validates **0 errors / 0 warnings / 0 info**.
- Parser/AST tests exist beyond smoke tests (`parser/tests/lexer/*`, parser full-mam tests).

**What is not true yet**

- MAM is **not arbitrary Markdown**. Required frontmatter, unique section names and MAM's tokenizer rules mean ordinary Markdown can fail validation. This pass fixed a concrete example: inline `#` and `|` in prose (`C#`, `issue #123`, `a | b`) previously produced `Unexpected character` lexer errors because the text scanner stopped at characters that are only structural at line start. Fixed in `parser/src/lexer/tokenizer.ts`; regression tests in `parser/tests/lexer/prose-punctuation-regression.test.ts` (4/4; parser lexer suites 49/49; full parser suite **200/200**).
- YAML frontmatter and Markdown line-ending conventions interact badly with old tooling: BOM breaks frontmatter recognition, CRLF produces validator trailing-whitespace info, and `mam convert` previously passed BOM straight into output. Convert now strips BOM and normalizes to LF.
- "Twins are byte-identical" is true today, but twins are **duplicated bytes**, not a generated synchronization guarantee; there is no watcher/repair command in the core CLI path.

**Verdict:** Markdown-first is real for the supported MAM grammar. Treating MAM as a drop-in superset of all Markdown is not yet justified.

### 3.2 Deterministic description and validation

**What works**

- `parseMAM` produces a stable AST (`parser/src/parser/mam.ts`, `frontmatter.ts`, `sections.ts`).
- `MAMCompilerEngine` parses → transforms (`compiler/src/transformer.ts`) → generates target output (`cli/src/commands/compile.ts`).
- The CLI validator (`cli/src/commands/validate.ts`) implements frontmatter, section, code-block, link, table, security, performance, reference and general rules, and supports `--level schema|strict|...` plus JSON/SARIF/HTML output.
- Targeted validations in this pass: converted output from the new CLI smoke test validates with 0/0/0; standalone proof specs validate 0/0/0.

**Caveats to fix/own**

- There are **two validation implementations**: `cli/src/commands/validate.ts` (CLI `mam validate`) and `validator/src/validator.ts` (`@mam/validator`, used by `info`, `smoke`, `serve`, `create`, `harmony`). They do not implement identical rules. Example: `validator/src/rules/schema.ts` expects `runtime` to be a string in `allowedRuntimes`, while the parser and ecosystem use structured `runtime: { language, version }`. CLI validation works around this by using its own frontmatter parser.
- Some CLI rules are shallow (e.g. `GEN005` file-encoding check is a no-op returning `[]`), and default `mam validate` runs only up to `schema` level, so `strict`/`paranoid` security rules are opt-in. That is defensible, but documentation should not imply all checks always run.
- The converter now deliberately uses the **same `MAMValidator` class as `mam validate`** rather than only `parseMAM`, so "passes validation" matches the CLI contract.

**Verdict:** Strong deterministic parsing/validation foundation; consolidate validators before claiming uniform behavior across CLI, MCP, SDK and server.

### 3.3 Native execution

**What works**

- `cli/src/commands/run.ts` executes embedded code blocks in their native runtimes through `cli/src/commands/codeblock-runtime.ts`: Python, JavaScript/TypeScript (Node with type stripping), Shell, PowerShell, Go, Rust.
- LIR (`runtime/src/lir/`) invokes declared external Python/Node implementations, resolves entries inside project root, filters environment, enforces timeouts and output caps, and returns normalized success/failure JSON.
- Verified single-module behavior: `standalone/mam-starter-basic/modules/greeter.mam` runs with `--inputs "@input.json"` and returns `{"greeting":"Hello, Ada Lovelace!","length":12}` from the embedded Python block; `standalone/mam-starter-lir` runs Python + TypeScript LIR (`score: 122`).
- `mam run --format json` keeps machine JSON on stdout and observability on stderr, uses `process.exitCode`.

**What is weak or missing**

1. **System/project execution is not implemented as composition.**  
   `cli/src/commands/project.ts: projectRunCommand` loads only the project entry (`project.loadEntry()`) and calls `runCommand` on that file. It does not load the member modules or execute their code blocks/LIR.  
   Observed: in `standalone/mam-starter-basic`, `mam run system.mam --format json` returns:
   ```json
   {
     "success": true,
     "output": {
       "name": "Starter Basic System",
       "type": "system",
       "description": "...",
       "inputs": [],
       "outputs": [],
       "capabilities": ["greet"]
     }
   }
   ```
   It does **not** run `modules/greeter.mam`; running the greeter module directly is what produces the greeting. `mam run` with no file in a project also routes to the same entry-only behavior.
2. **Runtime v2 is structural simulation for most types.**  
   `runtime/src/v2/runtime.ts` `executeAgent`, `executeTool`, `executeMemory`, `executeWorkflow`, `executePolicy`, `executeGeneric` construct metadata/state and mark success; they do not run embedded code or tools. `executeSystem()` exists and topologically walks modules, but it is not wired to `projectRunCommand`/`runCommand`, and each module still goes through the structural `executeByType`. `workflow-engine` and `tool-engine` contain mock/simulated paths (`simulated`, `mockTool`).
3. **Permissions are not enforced by the native run path.**  
   `cli/src/commands/run.ts` supplies an inline `PermChecker` whose `check()` always returns `{ allowed: true }` and `getAllowed()` returns `['*']`. Module frontmatter permissions are not a runtime boundary. Code blocks are explicitly "trusted module code; subprocesses are not a sandbox" (`codeblock-runtime.ts` header).
4. **Resource limits are partial.**  
   Code-block execution gets a timeout and 1 MiB per-stream cap and kills process trees, but no memory cap is passed to child runtimes from the native path; `--memory-limit` is only used in the legacy sandbox/native v2 config, not in codeblock adapters. No CPU/disk/network isolation.
5. **Cross-language sharing is limited.**  
   Each language adapter runs its section in its own process; inputs are passed as JSON/environment and result capture is per-language. There is no shared in-process variable namespace across Python/JS/Shell/etc. LIR supports chained implementations only through explicit `inputFrom`.
6. **Toolchain reality differs by host.**  
   Python/Node/Shell/PowerShell code-block tests pass on this host; Go/Rust real runs are not verified here (earlier notes record mock-tested adapters / unavailable toolchains). Cross-platform CI only runs Ubuntu Node 20.

**Verdict:** Native execution is real for a single module's embedded code and LIR entries; it is not yet real for a composed system, and it is not a security sandbox.

### 3.4 Compile anywhere

**What exists**

- `cli/src/commands/compile.ts` has a `GENERATORS` map with 19 target keys: `python`, `javascript`, `typescript`, `go`, `rust`, `csharp`, `java`, `wasm`, `json`, `openai`, `langgraph`, `crewai`, `gemini`, `autogen`, `kubernetes`, `terraform`, `docker`, `claude`, `mam`.
- Tests in `compiler/tests/targets.test.ts` cover many targets (`target.compile(...)` snippets), and the CLI compile pipeline writes files with target extensions.
- `mam compile` on a simple module succeeds and writes a target file.

**What actually gets emitted**

- The active CLI generators are **scaffolds**. For example, compiling a module with a real `## Python` handler (`return 42`) to `python` produced `demo.mam.py` (~6 KB) containing:
  - `Core logic placeholder`
  - `result.output = {}`
  - no `return 42` / no embedded code-block content
  - running the generated Python prints `{"success": true, "output": {}, "errors": []}`.
- The JavaScript, Go, Rust, Wasm and other active generator snippets visibly contain `Core logic placeholder`.
- Separately, legacy `compiler/src/compiler.ts` has a JavaScript path emitting `throw new Error("Not implemented")`; `runtime/src/v2/system.ts` registers that legacy `MAMCompiler` as a plugin. The CLI compile command does not use that legacy JS path (it uses the generator map), but the legacy class remains exported as `@mam/compiler` `MAMCompiler`, so SDK/runtime callers can hit it.

**Verdict:** "Compile anywhere" is currently **code generation for target-shaped scaffolds/configs**, not behavioral compilation. Real compilation would embed or translate code-block behavior (and link module dependencies) rather than emit a placeholder executor. This is the largest gap against the headline claim. `plan-doc/current-state.md`'s broad "16 targets ✅" table should be read as "generators emit files and are tested", not "same behavior runs in all targets".

### 3.5 Multi-language interoperability

**What works**

- Python, JS/TS, Shell, PowerShell, Go and Rust adapters share a normalized `CodeBlockExecutionResult` shape (`language`, `status`, `stdout`, `stderr`, `result`, `variables`, `error`, `durationMs`).
- Python code blocks compile into one shared module namespace per module so `from __future__` imports / dataclasses work; tests cover 17 code-block cases.
- LIR supports Python and Node JS/TS implementations, path-confined entries and `inputFrom` chaining; runtime LIR tests 20/20, CLI `mam lir` tests 4/4.
- `docs/guides/codeblocks.md` documents the contract and hardening limits.

**Limits**

- Interoperability today means "same module can declare multiple language sections and MAM gives normalized results", not "languages call each other with shared types/state". There is no cross-language type system/bridge; data crosses via `MAM_INPUTS` JSON and per-language result markers.
- Execution order is fixed adapter order (Python, JS/TS, Shell, PowerShell, Go, Rust), not a dependency graph between language sections.
- Same-host runtime availability is environment-dependent; missing `go`/`rustc`/`bash`/`pwsh` turns into explicit failure, which is good, but no CI proof exists for every language/platform combination.
- Security boundary: environment allowlist and path confinement help; arbitrary code execution remains by design.

**Verdict:** Credible seed for multi-language modules; not yet an interoperability runtime for composed multi-language systems.

### 3.6 Project and system composition

**What works**

- `cli/src/project/` has TOML manifest parsing, module discovery, duplicate detection, dependency graph, cycle detection and external dependency warnings (`projectValidateCommand`).
- `projectBuildCommand` loads all modules and compiles each module for each configured target.
- Example/project corpora validate and run at module level; 9 standalone local repos exist under `standalone/` (3 starters + 6 Beta v2 proofs; not pushed).

**Gaps**

- `projectBuildCommand` compiles modules **individually**; no cross-module linking, no generated system assembly, no wiring of dependency outputs.
- `projectRunCommand` runs the entry only (see 3.3).
- `projectTestCommand` runs each module's tests, not integrated system tests.
- No project-level system execution test exists that asserts a member module's output flows into the system.

**Verdict:** Project structure/tooling is real; project execution semantics are not yet delivered.

### 3.7 `mam convert` adoption bridge

The focused audit and fixes are documented in `plan-doc/mam-convert-audit.md`.

Summary after this pass:

- Conservative single-file Markdown → `.mam` + byte-identical `.mam.md` twin.
- Existing YAML frontmatter is parsed, merged and serialized safely; BOM/CRLF are normalized; extraction is fence-aware; canonical `## Purpose` is guaranteed; full CLI validation runs before any write; writes are atomic; existing outputs require `--force`; JSON success/failure has a consistent `success` flag and detailed diagnostics.
- It does **not** claim heading remapping or code-block routing (previous README/task-plan claims were corrected). It preserves prose headings and fences as written.
- Tests: `cli/tests/commands/convert.test.ts` **29/29**.

**Verdict:** Now a solid, honest first-win conversion utility. It is not a semantic rewriter; that is the right conservative default.

---

## 4. What would make the core proposition true?

Ordered by impact on the claim:

### P0 — Make system execution real

1. Wire `projectRunCommand` (and `mam run` in project mode) to load all project modules, resolve dependencies, execute in topological order, and pass outputs/inputs between modules.
2. Make runtime v2's `executeSystem` drive real code-block/LIR execution (or explicitly delegate modules to `run` execution) instead of structural success objects.
3. Add an integrated test: a system with module A (Python block) → module B (JS or LIR block) where B consumes A's output and the CLI exits non-zero if either fails.

**Acceptance test:** `standalone/mam-starter-basic`'s `system.mam` run with `--inputs '{"name":"Ada"}'` returns the greeting produced by `greeter.mam`, and deleting greeter's code makes the system run fail.

### P0 — Make "compile anywhere" honest or behavioral

1. Either generate target code that includes/executes module behavior (start with Python and JS, embedding code-block sections or translating simple handlers/rules), or rename/position current outputs as **scaffolds/stubs** in CLI help and docs.
2. Remove `throw new Error("Not implemented")` from any reachable legacy target path, or mark `MAMCompiler` legacy-only and stop registering it in runtime v2.
3. Add an end-to-end compile test that runs generated Python/JS for a module with a handler and asserts the handler's result, not just that a string contains a class.

### P1 — Enforce boundaries

1. Honor frontmatter permissions in native execution; replace the allow-all `PermChecker` in `cli/src/commands/run.ts` with policy evaluation and deny-by-default for declared restrictions.
2. Add per-process memory/CPU limits/worker/container execution for untrusted modules; document trust model prominently.
3. Consolidate CLI validator and `@mam/validator` or make one authoritative; fix structured-runtime handling.

### P1 — Prove multi-language and cross-platform

1. CI matrix for Windows/Linux/macOS with Python/Node/Shell/PowerShell; optional Go/Rust job pinning toolchains.
2. Cross-language integration test proving inputs/results flow, plus explicit unsupported-language errors.
3. Add parser tests for Markdown prose punctuation (this pass added `#`/`|`; continue with `!`/`~` edge cases as discovered).

### P2 — Adoption polish

- Batch conversion/directory support, optional section mapping proposal (dry-run diff first), generated twin drift check, and docs site stable URL.

---

## 5. Verified in this audit

| Check | Result |
|---|---|
| `mam convert` targeted suite (`cli/tests/commands/convert.test.ts`) | **29/29 passed** |
| Parser lexer suites (`prose-punctuation-regression`, `hyphen-regression`, `tokenizer`) | **49/49 passed** |
| CLI TypeScript typecheck (`npx tsc --noEmit`) | passed |
| CLI build + templates copy | passed |
| CLI smoke: convert Markdown → `.mam` + `.mam.md`, hashes equal, `mam validate` | 0 errors / 0 warnings / 0 info |
| Starter module run (`modules/greeter.mam`) | returns `Hello, Ada Lovelace!` / length 12 |
| Starter system run (`system.mam`) | returns structural metadata only; does **not** run greeter |
| Compile Python demo (`demo.mam` with `return 42`) | emits `Core logic placeholder`; generated program outputs `{}` |
| Inline prose `#` validation before fix | `PARSE_ERROR L18: Unexpected character: '#' (0x23)` (2 errors) |

---

## 6. Bottom line

MAM is **not a façade**: parser, AST, spec corpus, single-module native code execution, LIR, validation, project graph and standalone proof apps are real engineering. But the headline promise overshoots the implementation in two decisive places:

1. **Systems do not yet execute as systems** (entry-only run; structural v2 runtime; allow-all permissions).
2. **"Compile anywhere" emits scaffolds, not behavior** (placeholder core logic; legacy not-implemented path).

Closing those two gaps — and then saying exactly that in the README — is what turns MAM from "a credible Markdown module runtime/compiler prototype" into the proposition it claims to be.
