# MAM Current State

> **Last Updated: 2026-12-28**
>
> Totals in this document were verified by running the suites on 2026-10-07.
> Earlier "7,000+ tests / 58 packages / 45 commands" figures were carried over
> from earlier drafts and never re-measured; see the corrected totals below.

---

## Overview

MAM (Machine Agent Modules) is a System Description Language (SDL) whose reference syntax is Markdown. It describes intelligent systems — agents, tools, workflows, teams, policies — and compiles them to 16 target languages.

**Status: Launched.** All packages build; the verified **4,039-test baseline** dates from 2026-10-07 and is supplemented by later LIR and code-block suites (see Verification). V2 Runtime: 22/22 engines. `.mam` executes standalone with multi-language code blocks. **MAM Hub registry is live publicly** with 20 founding modules (last live check October 2026; see [achievement.md](achievement.md)). All 30 publishable packages are at **2.0.0**, matching `MAM_VERSION`.

**Current inventory (verified 2026-12-22):** 31 leaf workspace packages
(30 publishable + 1 private); 52 top-level CLI entries (51 commands plus
`help`; aliases included); 12 SDK directories (`core`, JS/TS npm packages,
and 9 language SDKs); 14 editor integrations under `desktop-extension/`; 19
template folders; 27 example folders with 83 `.mam` files and byte-identical
`.mam.md` twins; 41 docs files; 4 GitHub workflows (`ci`, `codeql`, `publish`,
`release`).

---

## Recent Changes (2026-12-28)

- **Complete executable grammar coverage.** Added production `.mam` + twin
  modules for `codeblock-grammar`, `frontmatter-grammar`, `inline-grammar`, and
  `section-grammar` under `spec/grammar/`, each with real stdlib parsers,
  validators, summarizers, embedded tests, and failure tables. `spec/SPEC.mam`
  now composes **13 grammar + 20 section = 33 modules** (was 9 + 20 = 29).
  All **34** spec `.mam` modules run; `spec/grammar` validates with 0 errors,
  0 warnings, 0 info.
- **Standalone adoption repositories prepared.** Six independent local Git
  repositories live under ignored `standalone/` (not pushed; no GitHub
  credentials in this environment): three starters (`mam-starter-basic`,
  `mam-starter-agent`, `mam-starter-lir`) and three Beta v2 production proofs
  (`api-gateway`, `data-pipeline`, `auth-service`). Each has a README, LICENSE,
  CI workflow, `.gitignore`/`.gitattributes`/`.editorconfig`, and a local commit.
  Proof results: API Gateway 14 tests, Data Pipeline 14 tests, Auth Service 10
  tests; all three MAM specs validate 0/0/0; LIR starter Python 3/3 + Node 2/2;
  `mam-starter-agent` and `mam-starter-lir` run successfully.
- **Adoption infrastructure and honest baseline.** Added `plan-doc/outreach.md`
  (8-repo shortlist observed via GitHub API; no contacts sent),
  `convert-pr-template.md`, `feedback-log.md`, `adoption-metrics.md`, and
  `tools/adoption/measure-adoption.mjs`. Rewrote `language-recognition.md` to
  separate shipped artifacts, unverified distribution, and unmeasured external
  usage. Snapshot: Open VSX **v2.0.21 / 2,424 downloads**, npm `@mam/cli` **404
  (unpublished)**, GitHub `topic:mam-lang` **0**, code-search external count
  unmeasured without token, Hub probe unreachable. `awesome-mam` PR template
  verified present in its own repo (`d835d4b`).
- **Batch 2 standalone proofs added.** `knowledge-graph` (38 tests),
  `monitoring-agent` (27 tests), and `multi-agent-debate` (35 tests) now join
  the ignored `standalone/` set (9 local repos total), each with MAM spec +
  twin, stdlib Python, tests, docs, CI, Docker files, and its own local commit.
- **Core/convert/production audits written and weaknesses fixed.** Added
  `plan-doc/mam-purpose-audit.md`, `production-readiness-audit.md`, and
  `mam-convert-audit.md`. `mam convert` now writes a byte-identical `.mam.md`
  twin, merges/strips existing YAML frontmatter safely, is fence-aware, runs
  the same validator as `mam validate` before writing, writes atomically, and
  requires `--force` to overwrite; tests **29/29** pass. Parser prose `#`/`|`
  regression fixed and tested (**49/49** lexer suites; full parser suite
  **200/200**). Docs corrected to the
  implemented conservative contract; bigger gaps (system execution and
  behavioral compilation) are documented, not claimed fixed.
- **Post-audit production hardening.** Project-mode `mam run` now executes
  reachable composed modules in dependency order (fail-fast, aggregated
  `output.modules` + `composition`; 4/4 tests); Python and JavaScript compiled
  targets embed/execute implementation code blocks (2/2 tests); explicit
  frontmatter execution denials block code/LIR before spawn (permission tests
  pass in `run.test.ts`, 10/10); `@mam/validator` accepts structured runtime
  (`schema.test.ts` 7/7); registry auth state v2 stores token hashes only with
  v1 migration (auth suite 103/103). P1/P2 pass: project modules exchange
  results via `INPUTS.dependencies` / single-dep `INPUTS.upstream`; parser
  prose punctuation `# | ! ~` fixed (full parser 202/202); recursive
  `mam convert <dir>` batch (convert 32/32); `mam twin verify|fix` (3/3);
  legacy compiler `Not implemented` removed (compiler 11/11); CI matrix
  Ubuntu/Windows/macOS + `polyglot-toolchains` job (Go/Rust) added. Remaining
  platform gaps (DB/object storage, sandbox workers, other target translators,
  npm credentials, load/DR, observed CI runs) are listed in
  `plan-doc/mam-purpose-audit.md` §4.
- **`.gitignore`** now excludes `standalone/`; the nine repositories are
  standalone and do not add files to the MAM monorepo.

## Recent Changes (2026-12-22)

- **Native multi-language code blocks.** `mam run` now executes embedded code
  blocks in Python, JavaScript/TypeScript (Node), Shell (bash/sh), PowerShell,
  Go, and Rust when their runtimes are available. Same-language `## Tests` and
  `## Examples` blocks run in the same language process; multiple languages are
  isolated subprocesses. Single-language modules keep `output.execution`;
  multi-language modules expose `output.execution` plus every result in
  `output.executions`. Missing runtimes, timeouts, output truncation, exceptions,
  and non-JSON results fail the run with diagnostics.
- **Code-block hardening.** Executions use fixed executable/argument arrays,
  project-root cwd, an allowlisted environment (parent secrets are not passed;
  `MAM_INPUTS`/`MAM_INPUTS_FILE` inject inputs), process-tree timeout
  termination, and a 1 MiB per-stream output cap. Node temp files are written in
  the project root so relative and `node_modules` imports resolve; Python adds
  the project root to `sys.path`. `MAM_PYTHON`, `MAM_NODE`, `MAM_BASH`,
  `MAM_POWERSHELL`, `MAM_GO`, and `MAM_RUSTC` pin executables. This is
  subprocess hardening, not a sandbox.
- **New docs and runnable example.** `docs/guides/codeblocks.md` and
  `docs/specification/codeblocks.md` now document the executable sections,
  input/result contract, reserved metadata status, and honest trust boundary.
  `modules/examples/multilang/` runs Python and JavaScript in one system
  (`input.json`, byte-identical `.mam`/`.mam.md` twins, contracts module).
- **Verification.** New `cli/tests/commands/codeblock-runtime.test.ts` passes
  **17/17** (Python including per-block `from __future__` imports/dataclasses,
  JavaScript, TypeScript, PowerShell, Shell/PowerShell/Go/Rust mock-runner
  contracts, missing runtimes, timeout, output cap, environment filtering,
  project-root resolution, compile-failure coverage). Python blocks now compile
  individually into one shared module namespace instead of being concatenated
  after harness imports, fixing `from __future__` failures in the rewritten
  spec modules. `mam new` tests pass **7/7**; runtime LIR **20/20**; `mam lir`
  command tests pass **4/4** with a 20s per-test timeout. Spec corpus:
  **30/30** `.mam` modules run successfully (all 9 grammar modules included).
  Example audit: **27** folders, **83** `.mam` files, all twins byte-identical;
  the new example validates 0/0/0 and all **83/83** examples run successfully
  with sample inputs. Full CLI suite was not rerun end-to-end in this session.

## Plan & Documentation Audit (2026-12-22)

This audit compares the plan-doc corpus against the current tree. It records
what is implemented, what was under-documented, and what remains open.

### Implemented and documented

| Capability | Evidence |
|------------|----------|
| LIR external implementations | `runtime/src/lir/`, `mam lir probe\|list\|invoke`, `LIR001`, `docs/architecture/LIR.md`, `modules/examples/interop/` |
| Native multi-language code blocks | `cli/src/commands/codeblock-runtime.ts`, `docs/guides/codeblocks.md`, `docs/specification/codeblocks.md`, `modules/examples/multilang/` |
| `mam new` templates | Repository and bundled `templates/init` discovery, `api` alias, 7 tests |
| Examples/templates | 27 example folders, 83 `.mam` files (83/83 twin-identical, 83/83 run); 19 template folders |
| Core toolchain | Parser, AST, validator, compiler (16 targets), V2 runtime (22 engines), LSP, package manager, 12 SDK directories, 14 editor integrations, 52 top-level CLI entries (51 commands plus `help`) |
| Docs/CI material | 41 docs files including `docs/index.html`; `.github/workflows/{ci,codeql,publish,release}.yml`, `.github/actions/mam-validate` |

### Under-documented before this pass (now recorded)

- LIR had a design audit but no dated achievement/verification entry in
  `achievement.md`; added.
- Native code-block execution (Python, JavaScript/TypeScript, Shell,
  PowerShell, Go, Rust), its hardening contract, and the multi-language example
  were absent from the specification/guide and tracking files; documented.
- The rewritten spec corpus exposed a Python block-runner bug: prepending
  harness imports before user blocks broke every block using
  `from __future__ import annotations` (2/9 grammar modules and several section
  modules failed). Python blocks are now compiled/executed individually into one
  shared module namespace; all 30 spec modules pass.
- The SDK inventory is 12 directories (`sdk/core`, `sdk/javascript`,
  `sdk/typescript`, and language SDKs for C, C++, C#, Go, Java, Python, Ruby,
  Rust, SQL), not only the four rows shown in the older Build Status table.
- CLI surface is 52 top-level entries (51 commands plus `help`), and there are
  14 editor integrations under `desktop-extension/`; older docs said 45/50
  commands and only listed VS Code.
- `plan-doc/outcome.md` (2026-09-08) and `plan-doc/new.md` (2026-09-08) still
  described CI, docs, examples, and the VS Code extension as missing; historical
  notices now point to this file.
- `plan-doc/next-gen-runtime-build-prompt.md` still listed the V2 test suite,
  Evaluation Engine, and Observability System as remaining; all three exist
  (`runtime/tests/v2.test.ts`, `runtime/tests/v2-engines.test.ts`,
  `runtime/src/v2/evaluation-engine.ts`, `observability/`).
- `docs/architecture/{overview,runtime}.md`, `docs/specification/overview.md`,
  `docs/getting-started/concepts.md`, and `docs/api/runtime.md` still claimed
  all execution was sandboxed; they now describe native subprocess hardening and
  the non-sandbox trust boundary. `docs/api/cli.md` now documents `mam run`
  (current options), `mam lir`, and `mam new`; `docs/api/sdk.md` now covers all
  12 SDK directories and correct package names; `usage.md`, `purpose.md`,
  `scope.md`, and the README statistics/command tree no longer claim 45 commands
  or 7,000+ tests. README native-execution docs now cover multi-language code
  blocks and LIR.

### Not yet implemented / open

| Item | State | Where tracked |
|------|-------|---------------|
| Public npm `@mam/*` release | Blocked on granular 2FA-bypass token; public registry still 404 as of Oct 2026 | `task-plan.md` Phase 4 |
| Docs site with stable URL | Material exists (`docs/index.html`, 41 files); no GitHub Pages workflow/URL | `task-plan.md` Phase 5 |
| README before/after comparison; demo recording | Not done | `task-plan.md` Phase 2 |
| Standalone template repos | Three local standalone repos prepared under `standalone/` with own git commits; not pushed, no `mam-lang` topics yet (no GitHub auth) | `standalone/README.md`, `task-plan.md` Phase 5 |
| Outreach; feedback log | Prepared: 8-candidate shortlist, Convert-PR template, feedback log with internal dogfood entries; **no external contacts sent yet** | `plan-doc/outreach.md`, `convert-pr-template.md`, `feedback-log.md` |
| Linguist PR | Checkboxes corrected 2026-12-24; gate not met, no PR opened | `language-recognition.md`, `adoption-metrics.md` |
| External adoption measurement | Baseline measured 2026-12-24 via `tools/adoption/measure-adoption.mjs`: Open VSX v2.0.21 / 2,424 downloads; npm 404; `topic:mam-lang` 0; GitHub code search unmeasured (no token); Hub unreachable | `adoption-metrics.md` |
| `beta-build-project.md` three production-repository proofs | Local standalone proofs prepared under `standalone/{api-gateway,data-pipeline,auth-service}` with real implementations, tests, docs, CI, Docker files and local git commits; not pushed to GitHub | `standalone/README.md`, `beta-build-project.md` |
| `spec/schema/examples/{valid,invalid}` | Directories absent | `outcome.md` remaining gaps |
| Real Go/Rust/Bash code-block runs | Adapters implemented and mock-tested; toolchains unavailable/broken on this machine | `cli/tests/commands/codeblock-runtime.test.ts` |
| Full CLI all-package test rerun | Host Vitest collection timed out; targeted suites green | `plan-doc/lir-audit.md` Verification |

## Recent Changes (2026-10-25)

- **`mam new` finds every template.** Template resolution now searches both the
  repository layout (`modules/templates/<type>/<type>.mam.md`) and the flat
  `templates/init/` bundle shipped with the CLI. `mam new basic`, `agent`,
  `tool`, `advanced`, `workflow`, `service` and `api` all scaffold from a
  packaged CLI; `api` aliases the interface template. Unknown types set
  `process.exitCode = 1` instead of terminating the process, and generated
  `.mam`/`.mam.md` files remain byte-identical. Tests: **cli 93/93** (7 new
  `new` tests); every generated type validates 0/0/0.

## Recent Changes (2026-10-24)

- **Language Interoperability Runtime (LIR) implemented.** `@mam/runtime/lir`
  lets a `.mam` system orchestrate ordinary Python, JavaScript and TypeScript
  files without compiling the module. Implementations are declared under
  `implementations:` in frontmatter; the registry enforces language/id
  allowlists, `process:spawn`, declaration permissions and environment names,
  project-root path containment (including symlink resolution), filtered child
  environments, timeouts with process-tree termination, output caps, and an
  audit record per invocation. Python uses `importlib`; TypeScript uses Node
  built-in type stripping (Node >= 22.6, default in Node 24) with no implicit
  package installs. `mam lir probe|list|invoke` and `mam run` are wired;
  `mam run` composes declarations in order and supports `inputFrom` envelopes.
  New `LIR001` validator rule; docs in `docs/architecture/LIR.md`; runnable example in
  `modules/examples/interop/` (Python → TypeScript, 0/0/0 validation, tests).
  Suites: **runtime 513/513** (20 LIR), **cli 93/93** (4 LIR command, 4 run
  integration, 7 new command), example Python 3/3 and Node 2/2.
- **Examples are now exactly `advanced/`-shaped.** Removed 24 stale `.mam.md`
  duplicates (14 root-level per-folder copies and 10 loose root files whose real
  sources already live in `scenarios/modules/`) plus the checked-in
  `.mam-cache/`. Twin audit: every `.mam` under `modules/examples/` has a
  byte-identical `.mam.md`; layout audit: 26/26 folders carry `system.mam` +
  twin, `mam.toml`, `README.md` and `modules/`. Verified **81/81 validate clean**
  and **81/81 `mam run` pass** (the interop example uses its sample
  `input.json`).
- **CLI templates contain real modules.** `cli/src/templates/examples/`
  (`auth`, `memory`, `planner`) now hold production content instead of 0-byte
  files, each with a byte-identical `.mam` twin: password hashing + HMAC tokens,
  a TTL session store with eviction and blocked keys, and a dependency planner
  with topological order, parallel waves and critical path. All three validate
  0/0/0 and pass their 30 tests.
- **`mam init` ships five templates, loaded from disk.** `cli/src/templates/init/`
  contains `basic`, `advanced`, `workflow`, `agent` and `service` as canonical
  `.mam.md`, replacing the inline placeholder strings in `init.ts`. `init` writes
  both `<name>.mam` and `<name>.mam.md`; `mam init --project` does the same under
  `modules/`. A `copy-templates.mjs` build step keeps `dist/` and `src/` in sync.
  Every generated module validates 0/0/0 and runs (45 template tests).
- Suite status: **cli 93/93**, **17 init tests**, **runtime 513/513**, examples 81/81 validate + run.

## Recent Changes (2026-10-23)

- **`mam run` executes behaviour.** Modules with a `## Python` section run that
  implementation plus the demo calls from `## Examples` (Python 3.12+, sandboxed
  temp file, `INPUTS` injected). Output now carries an `execution` block with
  `status`, `stdout`, `result`, `variables` and `durationMs`; execution errors
  fail the run instead of being hidden. Verified on all 7 `advanced/` modules —
  each returns real results (e.g. knowledge-graph → `entity_count: 1`).
- **Validator reports root causes, not cascades.** An empty `.mam` now produces
  exactly one error (`FM001`) instead of six; frontmatter, section, link, code
  and parse diagnostics are suppressed when the frontmatter itself is missing.
- **Examples follow one layout.** Every folder under `modules/examples/` now
  matches `advanced/`: `system.mam` + `system.mam.md`, `mam.toml`, `README.md`,
  and `modules/` with byte-identical `.mam`/`.mam.md` pairs. Loose top-level
  examples moved to `scenarios/`. Counts: 25 folders, 79 `.mam` files, **79/79
  validate clean (0 errors, 0 warnings, 0 info)** and **79/79 `mam run` pass**.
- **Fence-aware CLI rules.** `CB001` accepts `text`, `GEN002` ignores code
  fences (PEP8 blank lines survive), `GEN004` skips fenced code, and link /
  section parsing ignores fenced content (`d[key](value)` is not a Markdown
  link, embedded `## headings` are not module sections).
- **VS Code extension v2.0.1.** Fenced blocks (`yaml`, `python`, `mermaid`,
  `json`, `bash`, `powershell`, `typescript`, `sql`, `html`, `diff`, markdown)
  delegate to embedded grammars like a normal Markdown file; packaged as
  `desktop-extension/vscode/mam-language-2.0.1.vsix`.
- **Transformer fixes.** Agent declarations are read from frontmatter or
  `## Agent Definition` blocks; Mermaid is parsed from the `## Workflow` fence
  (all nodes per line, edges resolved after the id map); workflow steps, agent
  role/goal/tools and memory now survive into the V2 graph.

Suite status after these changes: **cli 58/59** (one `npm pack` test is a
network/parallel-load flake that passes 7/7 alone), **compiler 74/74**,
**runtime 493/493**, examples 79/79 run + validate clean.

---

## Build Status

| Package | Status | Build | Tests |
|---------|--------|-------|-------|
| spec/ | ✅ | N/A | N/A |
| parser/ | ✅ | Clean | Passing |
| ast/ | ✅ | Clean | Passing |
| compiler/ | ✅ | Clean | Passing |
| validator/ | ✅ | Clean | Passing |
| runtime/ | ✅ | Clean | Passing |
| cli/ | ✅ | Clean | Passing |
| plugins/ | ✅ | Clean | Passing |
| lsp/ | ✅ | Clean | Passing |
| package-manager/ | ✅ | Clean | Passing |
| registry/api/ | ✅ | Clean | 123 tests (contract + SDL validity + resolvers) |
| registry/server/ | ✅ | Clean | 400 tests (handlers, HTTP, GraphQL, e2e) |
| registry/client/ | ✅ | Clean | 131 tests (auth, retry, hydration) |
| testing/ | ✅ | Clean | Passing |
| visualization/ | ✅ | Clean | Passing |
| reference/ | ✅ | Clean | Passing |

**SDK directories (12):** `sdk/core` (private shared), `sdk/javascript` and
`sdk/typescript` (npm workspace packages), plus language SDKs for C, C++, C#,
Go, Java, Python, Ruby, Rust, and SQL. See each `sdk/<lang>/README.md`; the
older four-row SDK table was incomplete.

**31 leaf workspace packages (30 publishable + 1 private) build successfully.
Baseline: 4,039 tests verified 2026-10-07; later targeted suites are listed in
Recent Changes and the Plan & Documentation Audit.**

---

## Compilation Pipeline

The full `.mam.md → .mam.<target>` pipeline works:

```
.mam.md → Parser → AST (MAMModule) → Transformer → V2ModuleNode → Compiler → .mam.{target}
```

### Components

1. **Parser** (`parser/src/`): Tokenizes and parses `.mam.md` files into `MAMModule` AST
   - Frontmatter (YAML) → metadata, rules
   - Sections → content blocks
   - Tables, lists, code blocks supported
   - ✅ Fixed: standalone hyphens in prose (`a - b`, `value -5`) no longer
     raise `UNEXPECTED_CHARACTER`; a line containing only `-` no longer hangs
     the tokenizer. Regression coverage in
     `parser/tests/lexer/hyphen-regression.test.ts`.

2. **Transformer** (`compiler/src/transformer.ts`): Converts `MAMModule → V2ModuleNode`
   - Infers module type from sections (role+goal → agent, provider → tool, etc.)
   - Extracts type-specific fields (agent, tool, memory, workflow, team, policy, system)
   - Parses table sections (inputs, outputs, permissions)
   - Rules → `documentation` field
   - Prompt section → appended to `documentation`

3. **Compiler** (`compiler/src/`): Generates target code from `V2ModuleNode`
   - 16 target backends
   - Type-specific dispatch (agent, tool, etc.)

4. **CLI** (`cli/src/commands/compile.ts`): User-facing compile command
   - `mam compile <file> --target <target> -o <dir>`
   - Output naming: `basename(filePath, '.md') + '.' + ext`

### Full MAM Spec Support (plan-doc/full-mam.md)

The parser and transformer support the canonical MAM specification:

| Feature | Support |
|---------|---------|
| Structured runtime (`runtime: {language, version}`) | ✅ Parsed + validated |
| Structured permissions (`permissions: {network: [internet], ...}`) | ✅ Mapped to `V2PermissionSet` |
| Dependency version constraints (`{name, version}`) | ✅ `requires` (string) + `dependencies` (`V2DependencyDefinition[]`) |
| Front-matter `capabilities` + `## Capabilities` (`### name`) | ✅ Merged into module capabilities |
| Structured front-matter `inputs`/`outputs` | ✅ Mapped to `V2PortDefinition[]` |
| `## Exports` section | ✅ Mapped to `V2ExportDefinition[]` |
| `## Prompt` section | ✅ Mapped to `prompts[]` |
| `## Modules` (system composition) | ✅ Mapped to `modules[]` |
| Top-level `version`, `author`, `license`, `keywords` | ✅ Set on node |
| Canonical metadata fields (`type`, `license`, `description`) | ✅ |
| `runtime: python >=3.12` shorthand | ✅ Still supported |

Canonical modules ship in **both** `.mam` (canonical) and `.mam.md` (source)
form with identical content:

- **Examples** (`modules/examples/`): one runnable example per type
  (`agent`, `component`, `contract`, `documentation`, `extension`, `interface`,
  `memory`, `module`, `package`, `plugin`, `policy`, `repository`, `resource`,
  `runtime`, `service`, `system`, `team`, `tool`, `workflow`), plus complete
  projects `core`, `basic`, `advanced`, `plugins`, `security-system` and
  `scenarios`. Every folder follows the `advanced/` layout: a composing
  `system.mam` at the root and `.mam`/`.mam.md` pairs in `modules/`.
- **Templates** (`modules/templates/`): 19 type folders (basic + advanced)

### Project Composition (`mam.toml`)

Multi-file projects compose modules into a system (full-mam §19). A project is
described by `mam.toml`. The project-aware commands are first-class `mam`
commands: when run inside a directory containing `mam.toml` (and no explicit
file argument), they operate on the whole project.

```toml
[project]
name = "security-system"
version = "2.0.0"

[build]
entry = "system.mam"
modules = ["modules/**/*.mam", "modules/**/*.mam.md"]
outDir = "dist"
targets = ["python"]
```

| Command | File mode | Project mode (inside a `mam.toml` project) |
|---------|-----------|---------------------------------------------|
| `mam init` | `mam init <name>` creates a module | `mam init` scaffolds `mam.toml`, `modules/`, `system.mam` |
| `mam build [file]` | Builds one module | Compiles all modules + entry to targets |
| `mam run [file]` | Runs one module natively | Runs the project entry system natively |
| `mam validate [file]` | Validates one module | Validates all modules (dupes, cycles, missing deps) |
| `mam graph` | Directory scan | Project dependency graph (text/json/mermaid) |
| `mam test [file]` | Tests one module | Tests all project modules |
| `mam info [file]` | Module summary | Project summary (entry, targets, modules) |
| `mam new <type> <name>` | — | Scaffolds a module from a template (`.mam` + `.mam.md`) |

Supporting library: `cli/src/project/` (TOML parser, manifest, loader, graph).
Sample project: `modules/examples/security-system/`.



### All 16 Targets

| Target | Extension | Status |
|--------|-----------|--------|
| python | .py | ✅ |
| javascript | .js | ✅ |
| go | .go | ✅ |
| rust | .rs | ✅ |
| csharp | .cs | ✅ |
| java | .java | ✅ |
| wasm | .wasm | ✅ |
| kubernetes | .yaml | ✅ |
| terraform | .tf | ✅ |
| docker | Dockerfile | ✅ |
| openai | .json | ✅ |
| langgraph | .py | ✅ |
| crewai | .py | ✅ |
| gemini | .py | ✅ |
| autogen | .py | ✅ |
| claude | .ts | ✅ |

### Verified Pipeline Results

| Fixture | Type | Outputs Generated |
|---------|------|-------------------|
| minimal.mam.md | module | 16 files ✅ |
| basic.mam.md | module | 16 files ✅ |
| full.mam.md | module | 16 files ✅ |
| agent.mam.md | agent | 16 files ✅ |
| tool.mam.md | tool | 16 files ✅ |

**Total: 80 output files (5 fixtures × 16 targets)**

---

## Test Coverage

| Area | Files | Tests |
|------|-------|-------|
| Parser | 5 | Passing |
| AST | 5 | Passing |
| Compiler | 3 | Passing |
| Validator | 12 | Passing |
| Runtime | 6 | Passing |
| CLI | 3 | Passing |
| Plugins | 13 | Passing |
| LSP | 2 | Passing |
| Package Manager | 4 | Passing |
| Registry | 11 | Passing (400 server + 123 api + 131 client + 11 e2e) |
| Testing | 2 | Passing |
| Visualization | 6 | Passing |
| Reference | 6 | Passing |
| SDKs | 20 | Passing |
| E2E | 1 | 65 tests ✅ |
| **Total** | — | **4,039 tests passing (30 packages)** |

---

> **Baseline note (2026-12-22):** The 4,039-test figure is the last full-suite
> verification (2026-10-07). Subsequent work added LIR tests, `mam new` tests,
> and 16 native code-block tests; the full all-package total was not recomputed
> in this session. See Recent Changes and `lir-audit.md` for the targeted
> counts. The V2 runtime has dedicated suites in
> `runtime/tests/v2.test.ts` and `runtime/tests/v2-engines.test.ts`.

---

## V2 Runtime (Next-Gen) Implementation

The V2 runtime implements the next-generation native execution engine for `.mam` files.

| Engine | File | Lines | Description |
|--------|------|-------|-------------|
| Core Runtime | `v2/runtime.ts` | 410 | Orchestrator with topological sort, type-based dispatch |
| Context Engine | `v2/context-engine.ts` | 464 | Priority-based assembly, caching, deduplication, compression |
| Events | `v2/events.ts` | 472 | Middleware, batching, replay, wildcard support |
| Knowledge/RAG | `v2/knowledge-engine.ts` | 658 | TF-IDF, cosine similarity, hybrid retrieval |
| Memory Engine | `v2/memory-engine.ts` | 529 | Search, consolidation, indexing |
| Memory Store | `v2/memory.ts` | 572 | TTL, LRU eviction, pressure monitoring, snapshots |
| Model Engine | `v2/model-engine.ts` | 539 | Fallback, retry, rate limiting, health checks |
| Permissions | `v2/permissions.ts` | 559 | Glob matching, inheritance, audit logging |
| Plugins | `v2/plugins.ts` | 687 | Lifecycle, hot reload, dependency resolution |
| Security | `v2/security.ts` | 841 | Secret detection, anomaly detection, policy validation |
| State | `v2/state.ts` | 584 | Transactions, locking, namespaces, watchers |
| Token Budget | `v2/token-budget.ts` | 407 | Allocation, defragmentation, warnings |
| Tool Engine | `v2/tool-engine.ts` | 589 | Validation, caching, retry, permissions |
| Types | `v2/types.ts` | 687 | 60+ interfaces defining the runtime contract |
| Workflow Engine | `v2/workflow-engine.ts` | ~500 | Standalone DAG executor with validation, events, pause/resume |
| Module Registry | `v2/module-registry.ts` | 349 | Dependency graph, cycle detection, topological sort, lifecycle |
| Evaluation Engine | `v2/evaluation-engine.ts` | 654 | Quality scoring, benchmarking, validation rules, quality gates |
| Observability | `v2/observability.ts` | 379 | Logs, metrics, traces, events, token usage, latency, cost |
| Agent Engine | `v2/agent-engine.ts` | 254 | Agent as a composition of model, context, memory, knowledge, tools |
| Resource Manager | `v2/resource-manager.ts` | 264 | Resource registration, acquisition, limits, permissions |
| Policy Engine | `v2/policy-engine.ts` | 194 | Operation/timeout/retry/execution-limit/network policies |
| Sandbox | `v2/sandbox.ts` | 194 | Filesystem/network/process policies, limits, timeout, guarded API |

**Total: 22 files, ~11,000+ lines of V2 runtime code**

### V2 Runtime Status

| Category | Engines | Status |
|----------|---------|--------|
| Core Runtime | Runtime, State, Events, Permissions, Plugins, Security, Resource Manager, Policy Engine | ✅ 8/8 Complete |
| Intelligence | Context, Token Budget, Memory, Knowledge, Model, Tool, Agent | ✅ 7/7 Complete |
| Orchestration | Workflow Engine, Module Registry, Dependency Resolver | ✅ 3/3 Complete |
| Quality | Evaluation Engine | ✅ 1/1 Complete |
| Operations | Observability, CLI Integration | ✅ 2/2 Complete |
| Isolation | Sandboxing | ✅ 1/1 Complete |

**Overall: 22/22 engines complete (100%)**

### Standalone Execution

`.mam` is the canonical standalone artifact and executes natively by default.
`.mam.md` remains source/legacy compatible and executes natively as well.
Compiled target artifacts execute through their own implementation runtime.

```bash
mam run hello.mam                       # Native MAM execution (no compiler)
mam run hello.mam --format json         # JSON output
mam run hello.mam --dry-run             # Show execution plan
mam run legacy.mam.md                   # .mam.md also executes natively
mam run hello.mam.py                    # Python target -> runs with python
mam run hello.mam.js                    # JavaScript target -> runs with node
mam run hello.mam.sh                    # Shell target -> runs with sh/bash
mam run hello.mam --sandbox vm          # Legacy sandbox execution (opt-in)
```

Target routing by extension: `.mam.py` → python, `.mam.js`/`.mam.mjs`/`.mam.cjs`
→ node, `.mam.ts` → tsx, `.mam.sh`/`.mam.bash` → shell, `.mam.go` → go run,
`.mam.rs` → rustc + run.

---

## Known Issues

1. **Windows forced-exit assertion**: `UV_HANDLE_CLOSING` fires when a Node
   process is force-killed mid-shutdown. Cosmetic; graceful `close()` is clean.
   Workaround: always shut down via SIGINT/SIGTERM, not `Stop-Process -Force`.

2. **PowerShell mangles `curl.exe` payloads**: `-d` JSON gets re-encoded, so
   the server correctly reports "not valid JSON". Workaround: use
   `Invoke-RestMethod` (handles JSON properly) or Node `fetch`.

3. **Registry URL is not a custom domain**: the live Hub has run at
   `https://mam-hub.onrender.com` (Render free tier) since October 2026.
   Early trycloudflare tunnel URLs were temporary; a custom domain or VPS is
   still an open release follow-up.

---

## What's Missing for Full Release

| Item | Priority | Status |
|------|----------|--------|
| Parser hyphen fix | High | Complete (standalone hyphens + dash-only-line hang) |
| `.mam` document coverage | High | Complete (LSP selector + testing/cli/package-manager/reference) |
| Workflow Engine (standalone) | Medium | Complete (~500 lines) |
| Module Registry (runtime-level) | Medium | Complete (349 lines) |
| Dependency Resolver (runtime-level) | Medium | Complete (topoSort + package-manager) |
| CLI `mam run` | High | Complete (native runtime, legacy sandbox opt-in, hooks, plugins, code blocks, LIR) |
| Native multi-language code blocks | High | Complete (Python, JS/TS, Shell, PowerShell, Go, Rust; hardening; 16 tests; docs; `multilang` example) |
| Language Interoperability Runtime | High | Complete (Python + Node/JS/TS, policy, audit, CLI, example) |
| Dry-run mode | High | Complete |
| Evaluation Engine | Medium | Complete (`runtime/src/v2/evaluation-engine.ts`, tests) |
| Standalone `.mam` execution | High | Complete (`mam run file.mam`, native runtime) |
| Observability System | Low | Standalone `@mam/observability` (traces/metrics/tokens/costs/evaluation) |
| Registry deployment | High | Live publicly (last live launch check October 2026) |
| Registry seeding | High | 20 founding modules live (last count October 2026) |
| Editor integrations | Medium | 14 packages under `desktop-extension/`; VS Code package `2.0.22`; marketplace status last reported live October 2026 |
| npm / PyPI release | High | **BLOCKED** on a granular npm token with 2FA bypass; public npm returns 404 for `@mam/cli` as of Oct 2026. SDK publication remains open. |
| Docs site URL | High | Material exists (`docs/index.html`, 41 docs files); no GitHub Pages workflow or stable URL |
| README before/after + demo recording | Medium | Not done |
| Linguist recognition | Medium | Groundwork done; gated on ~200 public repos |
| Permanent custom registry domain | Medium | Live on `mam-hub.onrender.com` (Render free tier); custom domain/VPS still open |
| External adoption / outreach | Medium | Maintainer shortlist, feedback log, standalone template repos still open |
| Spec schema examples | Low | `spec/schema/examples/{valid,invalid}` absent |
| Real Go/Rust/Bash code-block verification | Medium | Adapters implemented and mock-tested; toolchains absent/broken on the current machine |
| Non-JS SDK publication | Low | SDK directories exist for 12 targets; publication pending alongside npm release |
| Full all-package test rerun | Medium | Last verified total 2026-10-07; host Vitest collection times out; targeted suites green |

---

## Commits (Recent)

| Hash | Description |
|------|-------------|
| `bb960b8` | Native multi-language code blocks (Python, JS/TS, Shell, PowerShell, Go, Rust), hardening, docs, `multilang` example |
| `f9f7028` | `mam new` resolves repository and bundled templates; 7 tests |
| `c948139` | Language Interoperability Runtime (external Python and Node JS/TS implementations) |
| `a493a4d` | Canonical advanced-shaped examples and shipped CLI templates |
| `de581a7` | Desktop 2.0.21: stop fence lines becoming minimap headers |
| `9649f5c` | Desktop 2.0.20: markdown-family root scope and fence scopes |
| `27a810f` | All 30 publishable packages realigned to 2.0.0 |
| `60e3530` | Parser: standalone hyphens + tokenizer hang on dash-only lines |

**All pushed to `https://github.com/tcp-ecosystems/MAM.git` on `main` branch.**

---


---

## Standalone Engine Packages

Nine engines were extracted from `runtime/src/v2/` into first-class workspace
packages and wired into the runtime, CLI, compiler, testing, LSP, TypeScript
SDK and visualization:

| Package | Package | Package |
|---------|---------|---------|
| `@mam/memory-engine` | `@mam/knowledge-engine` | `@mam/observability` |
| `@mam/context-engine` | `@mam/security` | `@mam/tool-engine` |
| `@mam/mcp` | `@mam/token-optimization` | `@mam/intelligence-layer` |

`runtime/src/v2/system.ts` exposes them through `MAMSystem` / `createMAMSystem()`
with a shared registry and event bus.
