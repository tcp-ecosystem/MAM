# MAM Purpose Audit — Fixed vs Left

**Snapshot:** 2026-12-28 (post-remediation) · branch `main` · Windows PowerShell + Node 24.18.1, Python 3.14 local host
**Scope:** Core proposition from `README.md`: *"Describe Systems. Compile Anywhere."* Markdown as source of truth, deterministic description, system/project composition, native execution, multi-language interoperability, behavioral compilation, runtime safety, and `mam convert` as the adoption bridge.

**Status labels used below**
- **Fixed / verified** — implemented and covered by an executed local test in this pass.
- **Partial** — useful subset works; the remaining limitation is named explicitly.
- **Left / blocked** — not implemented, or requires external infrastructure/credentials/CI execution not available in this environment.

---

## 1. Executive verdict

| Claim | Status | What is now true | What is left |
|---|---|---|---|
| Markdown as source of truth | **Fixed / verified (supported grammar)** | Parser/AST/transformer work; `spec/SPEC.mam` composes 13 grammar + 20 section = 33 modules; all 34 spec modules run; `.mam`/`.mam.md` twins enforced; parser prose punctuation fixed for `#`, `|`, `!`, `~`; full parser suite **202/202**. | MAM is not arbitrary Markdown (required frontmatter + unique section names + MAM grammar); twin bytes are still copied, not continuously synchronized automatically (now repairable via `mam twin fix`). |
| Deterministic description + validation | **Fixed / verified (core)** | Real parser AST and validation; CLI validator + `@mam/validator`; `@mam/validator` now accepts structured `runtime: { language, version }`; schema tests **7/7**. | Two validator implementations still exist (CLI `validate.ts` vs `@mam/validator`) with different rule sets; `GEN005` is a no-op; default CLI `mam validate` runs only up to `schema` level. |
| Describe systems and compose them | **Partial** | `mam.toml` graph/load/validate; project-mode `mam run` executes reachable modules in dependency order, passes `dependencies`/`upstream` results to dependents, fails fast, and aggregates `output.modules` + `output.composition`; tests **4/4**. | `projectBuildCommand` still compiles each module independently (no linked system assembly); no integrated compile-and-execute project test; compile-mode dependency wiring not implemented. |
| Execute natively | **Partial (strong local project execution)** | Native single-module and project execution: embedded code blocks (Python, JS/TS, Shell, PowerShell, Go, Rust when toolchain exists) + LIR; data flow Python → JavaScript verified; explicit permission denials enforced preflight; `mam run --format json` JSON-only stdout + observability stderr. | Runtime v2 `executeSystem` / structural `executeByType` remains a structural engine path for direct API callers; no OS sandbox, child memory/CPU cap, filesystem/network isolation, or container/worker execution. |
| Multi-language interoperability | **Partial** | Python/Node/Shell/PowerShell/Go/Rust adapters return one normalized shape; LIR chains Python + Node JS/TS with `inputFrom`; cross-module Python → JavaScript flow verified through `INPUTS.upstream` and `INPUTS.dependencies`; real Go/Rust tests added (conditional locally, run in CI toolchain job). | No shared cross-language state/type system; adapters run in fixed language order; local host has no Go/Rust toolchains so those real tests were skipped locally and rely on the new CI `polyglot-toolchains` job; Shell/PowerShell live CI matrix not executed here. |
| Compile anywhere | **Partial (Python/JS behavioral)** | CLI `python` and `javascript` generators now embed matching implementation code blocks, execute them with `MAM_INPUTS`, and return real `{ result, variables }`; tests **2/2** (compiled artifacts executed natively). Legacy `MAMCompiler` JavaScript target no longer throws `Not implemented` (compiler tests **11/11**). | TypeScript, Go, Rust, C#, Java, WASM and non-code target generators still emit target-shaped scaffolds/configs with placeholder executors. "Compile anywhere" is not behaviorally true for those targets yet. |
| Multi-tenant / production safety | **Partial** | Explicit frontmatter execution denials (`exec: denied`, language `none`/`denied`) block code/LIR before process spawn; native v2 uses `DefaultPermissionChecker`; registry auth v2 stores only SHA-256 token hashes (+ v1 migration); auth suite **103/103**. | No sandbox/worker isolation, memory/CPU/disk/network enforcement, filesystem/network permission enforcement, multi-tenant identity/quotas, or audit trail; code blocks remain trusted local subprocesses. |
| Project/system execution | **Fixed for local CLI** | See above: dependency order + data flow + fail-fast + dry-run + validation failure handling; verified 4/4 and on `standalone/mam-starter-basic` (`mam run --inputs "@input.json" --format json` executes `greeter`). | Direct `runtime/src/v2` `executeSystem` still walks structural module results; runtime API callers do not get the CLI's real code-block/LIR pipeline. |
| `mam convert` adoption bridge | **Fixed / verified** | Conservative `.md`/`.markdown` → `.mam` + byte-identical `.mam.md` twin; frontmatter merge/safe YAML; BOM/CRLF; fence-aware; canonical `## Purpose`; full validator before write; atomic writes; `--force` policy; JSON contract; recursive directory batch conversion with per-file failures; tests **32/32**. | No optional semantic section mapping/diff mode (deliberately conservative); defaults remain pass-through. |
| Twin drift tooling | **Fixed / verified** | `mam twin verify|fix [target] [--json]` checks/repairs missing or drifted `.mam.md` twins with atomic byte copies; tests **3/3**. | Not wired as a pre-commit hook or CI step automatically. |
| Production-grade for millions before npm publish | **Left / blocked** | Local toolchain/project hardening improved; CI matrix (Ubuntu/Windows/macOS + Python) and polyglot Go/Rust job added to workflow config. | Registry still single-node filesystem/in-process locks/in-memory search/JSON auth state; no database/object storage/CDN/shared rate-limit/session/queue, no observability/SLO/backup/DR/load tests, no sandbox worker service; npm/PyPI packages unpublished (npm 404; credentials unavailable). |

**Bottom line:** The single-module and local project propositions are now genuinely executable: a composed project runs its member code/LIR in dependency order, passes upstream results, and Python/JavaScript targets compile behaviorally. The broader claim is still **partial**: most compiler targets are scaffolds, direct runtime-v2 system execution is structural, execution is not sandboxed, and the registry is not yet a horizontally scalable hosted service. Keep MAM public via GitHub/Open VSX as a local-first toolchain; do **not** claim millions-of-users production or publish npm as production-ready until the "Left / blocked" items in §4 are closed.

---

## 2. What was fixed (with evidence)

### 2.1 System/project execution + composable data flow — Fixed

Files: `cli/src/project.ts` (`executeProjectRun`, `projectRunCommand`), `cli/src/index.ts`.
Behavior:
- Project mode (`mam run` with no file in a `mam.toml` project) validates the project, loads the entry system + all modules, resolves reachable modules from the entry through dependency/module/agent edges, and executes them in topological order (dependencies first).
- Each module runs through `executeRun` (embedded code blocks + LIR), not structural metadata only.
- **Data flow:** direct dependency public results are injected as:
  - `INPUTS.dependencies.<dependency-id>`
  - `INPUTS.upstream` when there is exactly one direct dependency
  - original inputs remain at top level.
- Public result selection: code-block `execution.result`, else final LIR value, else module output object.
- Fail-fast: a failed module adds `[module-id]` errors, skips remaining dependents, and exits non-zero.
- Output: entry output preserved at top level; `output.modules.<id>` contains per-module result; `output.composition` has project/entry/order/skipped.
- `--dry-run` shows resolved plan/order; validation failure returns phase `validate`; `--no-validate` support wired through index; memory limit/env passed through; `--env` accepts comma-separated string or array.

Verification:
- `cli/tests/project/system-run.test.ts` **4/4 passed** (Python + JavaScript composition, Python → JS upstream flow, failure skip, dry-run, validation refusal).
- CLI smoke on `standalone/mam-starter-basic`: `mam run --inputs "@input.json" --format json` executed `greeter` and returned `{"greeting":"Hello, Ada Lovelace!","length":12}` under `output.modules.greeter.output.execution.result`.

### 2.2 Behavioral compilation for Python + JavaScript — Fixed for those targets

Files: `cli/src/commands/compile.ts`, `cli/src/commands/run.ts`, tests `cli/tests/commands/compile-behavior.test.ts`.
Behavior:
- `python` and `javascript` generators embed matching implementation code blocks (excluding `Tests`/`Examples`) and execute them in generated artifacts.
- Python: shared namespace, safe type-validation map (no `eval`), `json.loads(_MAM_IMPLEMENTATIONS)`, result/variable collection, `MAM_INPUTS` env support, fixed `VERSION`/`version` bug.
- JavaScript: embedded sources executed via `Function` with `INPUTS`/`inputs`/`module`/`exports`, result collection, `MAM_INPUTS` env support, fixed `VERSION`/`version` bug.
- `mam run` target-artifact execution passes `MAM_INPUTS` from `--inputs` without clobbering inherited env when absent.

Verification: `cli/tests/commands/compile-behavior.test.ts` **2/2 passed** — compiled Python artifact returned `{value:6}` for `x=5`; compiled JavaScript artifact returned `{value:7}`.

### 2.3 Legacy compiler not-implemented path removed — Fixed

File: `compiler/src/compiler.ts`; test `compiler/tests/compiler.test.ts`.
- Legacy JavaScript target handler no longer emits `throw new Error("Not implemented")`; it emits a working metadata/task-returning `execute`.
- Compiler tests **11/11 passed**.

### 2.4 Execution permission preflight — Fixed for explicit denials

Files: `cli/src/commands/run.ts`, tests `cli/tests/commands/run.test.ts`.
- Explicit frontmatter denials (`exec: denied|none|false|...`, language keys `python: none`, `javascript: denied`, etc.) produce errors and stop code-block/LIR execution before any child process.
- Replaced inline allow-all `PermChecker` in native v2 context with `DefaultPermissionChecker(module.permissions)`.
- Denial details are recorded in `metadata.permissions`.

Verification: permission denial tests included in `cli/tests/commands/run.test.ts` **10/10 passed**.

**Not fixed here:** filesystem/network/python/memory restrictions are still not OS-enforced; a module with `filesystem: read` is advisory. True sandbox/memory/CPU/worker isolation remains §4 P1.

### 2.5 Registry auth tokens hashed at rest — Fixed

Files: `registry/server/src/auth.ts`, tests `registry/server/tests/auth.test.ts`.
- Auth state format **v2**: tokens stored under `sha256(rawToken)` with `{ tokenHash, username, expiresAt, scope, credentialVersion }`; raw bearer token never written to `auth.json`.
- v1 raw-token state files migrate on load and are rewritten as v2; expired/revoked/credential-version behavior preserved.
- Auth suite **103/103 passed** (including hash-only persistence and v1 migration tests); controlled clock test removed timing flake.

**Not fixed here:** lockout state still in-memory; no distributed session store, MFA/SSO/OIDC, audit trail, key rotation/encryption-at-rest; `auth.json` single-file writes remain.

### 2.6 Validator structured runtime compatibility — Fixed

Files: `validator/src/rules/schema.ts`, `validator/tests/rules/schema.test.ts`.
- `validateFrontMatter` extracts language from scalar or structured `runtime` object; still rejects unsupported language.
- Schema tests **7/7 passed**.

**Not fixed here:** CLI validator and `@mam/validator` remain separate implementations with different rule sets.

### 2.7 Parser Markdown prose punctuation — Fixed for `#`, `|`, `!`, `~`

Files: `parser/src/lexer/tokenizer.ts`, `parser/tests/lexer/prose-punctuation-regression.test.ts`.
- `#` and `|` only structural at line start; inline prose `C#`, `issue #123`, `a | b` parse as text.
- `!` and `~` only trigger image/strikethrough when followed by `[`/`~`; `Hello!` and `~5` parse as text while `![...](...)` and `~~...~~` still work.
- Parser full suite **202/202 passed** (6 prose-punctuation tests).

### 2.8 `mam convert` hardening + P2 batch/twin — Fixed

Files: `cli/src/commands/convert.ts`, `cli/tests/commands/convert.test.ts`.
- Existing earlier fixes retained: twin output, frontmatter merge, YAML stringify, BOM/CRLF, fence-aware extraction, canonical Purpose, full validator before write, atomic writes, `--force`, consistent JSON.
- **P2 batch/directory:** `mam convert <dir>` recursively converts `.md`/`.markdown` (skips `.mam.md`, node_modules, .git, dist/build/cache dirs), continues after per-file failure, reports `{ success, total, converted, failed, files, failures }`, rejects `--out` with directories, and sets CLI exit code 1 on any failure.
- **P2 twin drift:** new `mam twin verify|fix [target] [--json]` (`cli/src/commands/twin.ts`) checks byte equality and atomically repairs missing/drifted `.mam.md` twins.

Verification:
- `cli/tests/commands/convert.test.ts` **32/32 passed**.
- `cli/tests/commands/twin.test.ts` **3/3 passed**.

### 2.9 CI cross-platform + toolchain job added — Config fixed, not yet executed on GitHub

File: `.github/workflows/ci.yml`.
- `build-test` matrix now `ubuntu-latest`, `windows-latest`, `macos-latest` × Node 20 + Python 3.12, `fail-fast: false`.
- New `polyglot-toolchains` job installs Node 20, Python 3.12, Go stable, Rust stable, builds CLI, runs real Go/Rust code-block tests + behavioral compile tests.
- New `cli/tests/commands/codeblock-toolchains.test.ts` contains real Go/Rust execution tests; skipped locally where toolchains are absent, intended to run in that CI job.

**Verification caveat:** workflow YAML and tests were added/checked locally, but GitHub-hosted runs have not been observed yet; local Go/Rust tests skipped (toolchains unavailable on this host).

### 2.10 Documentation honesty updates

Updated `README.md`, `usage.md`, `plan-doc/current-state.md`, `plan-doc/task-plan.md`, `plan-doc/production-readiness-audit.md`, and this file to distinguish behavioral Python/JS compilation from scaffolds, composed execution from structural runtime paths, explicit permission denials from real sandboxing, and single-node registry from hosted multi-region scale.

---

## 3. What is fixed vs left by audit priority

### P0 originally listed

| Item | Status | Detail |
|---|---|---|
| Wire project/system execution + dependency order | **Fixed** | `executeProjectRun`; tests 4/4; starter basic verified. |
| Pass outputs/inputs between modules | **Fixed** | `INPUTS.dependencies.<id>` and single-dep `INPUTS.upstream`; Python → JS test verifies `upstream.value + 2` from upstream result. |
| Integrated A → B system test + fail fast | **Fixed** | `cli/tests/project/system-run.test.ts` covers Python → JavaScript flow, failure skip, validation failure. |
| Runtime v2 `executeSystem` drive real code-block/LIR (direct API) | **Left** | CLI project mode uses `executeRun`; direct `runtime/src/v2` `executeSystem` still surrounds structural `executeByType` and mock/simulated tool/workflow paths. |
| Behavioral compilation for Python + JS | **Fixed** | Tests 2/2 executing generated artifacts. |
| Remove reachable legacy `Not implemented` JS path | **Fixed** | Compiler tests 11/11. |
| End-to-end compile test executes generated artifact | **Fixed for Python/JS** | `compile-behavior.test.ts`. |
| Behavioral compilation for all other targets | **Left** | TypeScript, Go, Rust, C#, Java, WASM, config/AI targets still scaffolds/placeholders. |

### P1 originally listed

| Item | Status | Detail |
|---|---|---|
| Honor frontmatter permissions / remove allow-all checker | **Fixed for explicit denials + checker** | Preflight blocks denied exec/languages; `DefaultPermissionChecker`; filesystem/network not OS-enforced. |
| Per-process memory/CPU limits + worker/container isolation for untrusted modules | **Left** | Still local subprocesses; timeout + 1 MiB output cap + env allowlist only; no memory/CPU cap or sandbox/container worker. |
| Consolidate CLI validator and `@mam/validator` (or one authoritative) | **Partially addressed** | Structured-runtime bug fixed; two validators still exist; consolidation left. |
| CI matrix Windows/Linux/macOS with Python/Node/Shell/PowerShell | **Config added** | `.github/workflows/ci.yml` matrix + Python setup; actual GitHub run not verified here. |
| Optional Go/Rust CI job pinning toolchains | **Config + tests added** | `polyglot-toolchains` job + conditional real Go/Rust tests; local skipped; CI run unverified. |
| Cross-language integration test proving inputs/results flow | **Fixed** | Python module alpha → JavaScript module beta via `INPUTS.upstream` / `INPUTS.dependencies`; tests 4/4. |
| Explicit unsupported-language errors | **Verified existing** | Codeblock runtime returns clear missing-runtime errors (`go runtime not found`, etc.); mock-runner tests in `codeblock-runtime.test.ts` remain green. |
| Parser prose punctuation edge cases (`!`, `~`) | **Fixed** | 6 regression tests; full parser 202/202. |

### P2 originally listed

| Item | Status | Detail |
|---|---|---|
| Batch conversion / directory support | **Fixed** | Recursive `mam convert <dir>` with per-file failures; convert tests 32/32. |
| Optional section mapping proposal (dry-run diff first) | **Left (deliberately)** | Convert remains conservative pass-through; no automatic heading remap/code-block move. |
| Generated twin drift check/fix | **Fixed** | `mam twin verify|fix`; tests 3/3. |
| Docs site stable URL | **Left / external** | No published stable URL; exists as local docs/HTML material. GitHub Pages/deployment not verified. |

---

## 4. What is left before "production for millions" and before npm publish

These remain genuine blockers and are not solved by local code edits alone:

### 4.1 Core/compiler left

1. **Behavioral translation for remaining targets:** TypeScript, Go, Rust, C#, Java, WASM and config/AI target generators remain scaffolds/placeholders. "Compile anywhere" is only behaviorally true for Python/JavaScript.
2. **Project build linking:** `projectBuildCommand` compiles each module separately; no cross-module generated system assembly or build-time dependency wiring.
3. **Runtime v2 direct API:** `executeSystem`/`executeByType` structural path; workflow/tool mock paths remain for direct runtime callers.
4. **Validator consolidation:** CLI `validate.ts` and `@mam/validator` still diverge; decide one canonical schema/semantic source.
5. **Cross-language semantics:** fixed adapter order, JSON boundary only, no shared typed state.

### 4.2 Runtime security left (P1)

1. **Sandbox/worker execution:** run untrusted modules in isolated ephemeral workers/containers with read-only filesystem, no default network egress, and per-tenant identity/quotas.
2. **Resource enforcement:** CPU, memory, disk, process count, wall-clock; current timeout/output-cap/allowlist is not a security boundary.
3. **Permission enforcement:** filesystem/network/python/memory values are advisory except explicit execution denials; wire policy enforcement into the sandbox layer and audit decisions.
4. **Trust model docs + warnings:** keep `README`/`usage` clear that local native `mam run` is for trusted modules only.

### 4.3 Registry / million-user scale left

1. **Persistence:** replace filesystem `modules/<name>/meta.json` + version files with PostgreSQL (transactions/constraints) + S3-compatible object storage for artifacts/tarballs; signed download URLs/CDN.
2. **Horizontal consistency:** per-module locks today are in-process only; two replicas can lose updates. Need DB transactions/CAS/distributed lock, stateless replicas, shared queue for publish/indexing.
3. **Shared state/services:** Redis/DB for auth sessions, rate limits, caching; move search to shared search service/index; avoid whole-file `auth.json` writes; persist lockout/audit events.
4. **Observability/operations:** metrics, tracing, structured logs, audit trail, health/readiness, SLOs/alerts, backups/PITR/DR, migrations, load/soak tests.
5. **Release/distribution:** npm `@mam/cli` is still 404/unpublished; 30 `@mam/*` packages + desktop extensions at version skew (core 2.0.0, VS Code `mam-language` 2.0.22); no public docs URL; npm/PyPI credentials and clean-install smoke verification are required before publishing as production.

### 4.4 Verification left

- GitHub Actions runs for the new OS matrix and `polyglot-toolchains` job are not yet observed.
- Full monorepo suite baseline remains 4,039 from 2026-10-07; full rerun from a clean commit is still outstanding (host Vitest timeouts).
- Local Go/Rust real code-block tests were skipped because toolchains are absent on this host.
- No load/performance/security/chaos tests exist for registry/runtime at scale.

---

## 5. Verification summary (this remediation pass)

| Check | Result |
|---|---|
| Parser full suite | **202/202 passed** (9 files; prose punctuation 6/6) |
| `mam convert` suite | **32/32 passed** |
| `mam twin` suite | **3/3 passed** |
| Behavioral compile suite | **2/2 passed** (compiled Python/JS executed) |
| Project/system execution suite | **4/4 passed** (Python + JS, upstream flow, fail-fast, dry-run, validation) |
| Native run suite | **10/10 passed** (target detection, LIR, permissions, missing runtime) |
| Compiler legacy suite | **11/11 passed** |
| Validator schema suite | **7/7 passed** |
| Registry auth suite | **103/103 passed** (hashed-at-rest + v1 migration) |
| Go/Rust real toolchain tests | **2 skipped locally** (toolchain absent); added to CI `polyglot-toolchains` job |
| CLI typecheck/build | passed (`npx tsc --noEmit`, `npx tsc`, templates copy) |
| CLI smoke | starter project `mam run --inputs "@input.json" --format json` executes `greeter`; compiled Python artifact returned real result |

---

## 6. Bottom line

**Fixed now:** local composed-system execution with upstream data flow; behavioral Python + JavaScript compilation; explicit execution permission denials; hashed registry auth tokens; structured-runtime validator compatibility; parser prose punctuation; hardened/batch `mam convert`; `mam twin`; legacy JS stub removal; CI OS matrix + toolchain job config; honest docs.

**Still left:** behavioral compilation for the remaining 17 targets; linking in `project build`; direct runtime-v2 `executeSystem` behavior; OS sandbox/resource/tenant isolation; validator consolidation; registry database/object storage/horizontal scale/observability/DR; actual CI execution evidence; and npm/PyPI release credentials/smoke verification.

That is the honest boundary for "production for millions before npm publish" as of 2026-12-28.
