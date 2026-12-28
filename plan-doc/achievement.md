# MAM Achievements — Launch Record

> **2026-10-05: MAM Hub launched publicly.** This file records what shipped,
> what was proven, and what remains. Dates are facts; targets live in
> [goal.md](../goal.md).

---

## 🏆 2026-10-05 — Public Registry Launch

**MAM Hub serves real traffic**: production registry (HTTP + GraphQL + typed
client), 20 founding modules seeded, publicly reachable and verified
end-to-end from the outside with no credentials.

| Proof | Result |
|-------|--------|
| Health | `{"status":"ok"}` via public URL |
| Search (anonymous) | `example-agent, example-team` |
| Download (anonymous) | real URL + `sha256-…` |
| GraphQL (anonymous) | `{"modules":20,"totalVersions":20}` |
| Tarball | 4,600 real bytes, unpacks to published files |
| Auth gating | unauthenticated writes correctly 401 |

## 🏆 2026-10-04/05 — Production Registry Service

| Work | Tests |
|------|-------|
| HTTP service (`node:http`, zero framework): routing, CORS, security headers, body limits, rate-limit headers, graceful shutdown | 58 (`http.test.ts`) |
| GraphQL execution (reference `graphql-js`, shared store) | 24 (`graphql.test.ts`) |
| Client↔server integration (published client vs live server) | 11 (`client-integration.test.ts`) |
| Auth persistence, atomic writes, per-module locks | auth/store suites |
| Path traversal closure (proven escape → fixed + 30 tests) | `store.test.ts` |
| Inverted search index, client token hydration | search/client suites |
| Real gzip tarballs with integrity; JSON scalar that parses | download + scalar fixes |
| **Total** | **400 server + 123 api + 131 client** |

Bugs the integration suite caught that unit suites missed: tagless-publish
500, stale client token after logout, JSON scalar pass-through, SDL/contract
mismatches, missing `dependencies` publish field.

## 🏆 2026-10-07 — Permanent Registry + Editor Distribution Complete

- **Render live:** `https://mam-hub.onrender.com` — self-seeding image (19/19 on
  cold boot), verified health + GraphQL + anonymous search from outside.
  Tunnels retired; Docker builds fixed clean (lockfile committed, ordered
  builds, declared `@types/node`).
- **OpenVSX v2.0.0 live** (`arkhangellifejiggy.mam-language`), **426 downloads**
  and climbing — namespace ownership granted.
- **VS Code Marketplace LIVE:** `ArkhAngelLifeJiggy.mam-language` (fixed
  invalid `Syntax Highlighting` category + v2.0.0).

## 🏆 2026-10-05 — Editor Distribution (day one)

- VS Code extension 1.0.0 published on OpenVSX, namespace ownership granted.
- TextMate `fileTypes` fixed in vscode/zed/visualstudio grammars.

## 🏆 2026-10-03/04 — Documentation Catch-Up

- README: full 45-command catalogue, complete `mam.toml`, 19-type examples
  catalogue, registry section, phased delivery (745 → 855 lines).
- purpose/goal/scope/brain + usage/relevant-file/SECURITY/CONTRIBUTING refreshed
  to real counts: 58 packages, 7,000+ tests, 19 templates.
- `DEPLOY.md`, `account.md`, `plan-doc/language-recognition.md`,
  `plan-doc/launch-kit/` (awesome-mam + announce) written.

> Note: the counts in this section were refreshed on 2026-10-05 and are
> superseded by the verified totals at the end of this file.

## 🏆 2026-10-04 — Language-Recognition Groundwork

- Grammar claims `.mam`/`.mam.md`; all regexes compile; 8/8 constructs tokenize.
- `.gitattributes`: `.mam` as text, compiled outputs as `linguist-generated`.
- Roadmap filed: ~200 public repos is the gate; registry + templates are the engine.

## 🏆 2026-10-07 — Parser Correctness, `.mam` Coverage, 2.0.0 Alignment

Two lexer defects closed, both proven pre-existing rather than assumed:

- **Standalone hyphens rejected.** `a - b` and `value -5` ended the text scan,
  were re-lexed alone where nothing matched, and raised
  `UNEXPECTED_CHARACTER`. Hyphenated words, list markers, `---` and `->` were
  always fine — only the prose dash was broken.
- **Tokenizer hang on a dash-only line.** `isListMarker` tested `[-*+]\s`
  against the remaining input, so `\s` matched the newline of a line holding
  only `-`. `readListItem` then matched against the line text, matched
  nothing, consumed nothing and emitted no token — the tokenizer spun forever.
  Predicate now requires a space/tab, and `readListItem` consumes a character
  rather than stall.

Covered by `parser/tests/lexer/hyphen-regression.test.ts` (14 tests). Parser
suite: **196 tests, all passing**.

**`.mam` was silently unsupported.** `lsp/src/protocol/mam.ts` declared only
`**/*.mam.md`, so plain `.mam` files received no language features at all. The
selector now comes from a shared `MAM_FILE_PATTERNS` covering both, and the
same `.mam.md`-only declarations in `testing`, `cli` (build/new/graph/docs/
execute), `package-manager` and `reference` were corrected — behaviour had
been depending on which code path happened to run. Also declared the missing
`@jupyterlab/settingregistry` dependency that `desktop-extension/jupyter`
imported but never listed.

**Versions realigned to 2.0.0.** All 30 publishable packages had drifted to
`2.0.0` while the canonical `MAM_VERSION` in `ast/src/constants/version.ts` was
already `2.0.0`. Package versions, the hardcoded constants in mcp / validator /
lsp / registry-api / reference / plugins, CLI templates and runtime v2 are now
all `2.0.0`.

**npm release staged (not yet published).** LICENSE shipped into every package,
repository/homepage/bugs/publishConfig metadata added, and three `bin` entries
found that npm was silently dropping because their paths started with `./` —
`mam`, `mam-lsp` and `mamc` would all have been missing from the published
tarballs. `pnpm preflight:publish` now checks auth, `@mam` scope membership,
build artifacts, bin targets and version collisions before anything uploads.

## 2026-12-28 — Four Complete Grammar Modules + Standalone Adoption Repositories

- **Spec grammar coverage completed:** added `codeblock-grammar`, `frontmatter-grammar`, `inline-grammar`, and `section-grammar` `.mam` modules with byte-identical twins, real stdlib parsers/validators/summarizers, embedded executable tests, and failure tables. `spec/SPEC.mam` now composes **13 grammar + 20 section = 33 modules** (was 9 + 20 = 29). All **34** spec `.mam` modules run; grammar validation is 0/0/0.
- **Six standalone local Git repositories prepared under ignored `standalone/`:** starters `mam-starter-basic`, `mam-starter-agent`, `mam-starter-lir`; Beta v2 proofs `api-gateway`, `data-pipeline`, `auth-service`. Proof tests: API Gateway **14/14**, Data Pipeline **14/14**, Auth Service **10/10**; all MAM specs validate 0/0/0. None are pushed to GitHub and no `mam-lang` topics exist yet.
- **Adoption infrastructure:** `plan-doc/outreach.md` (8-repo shortlist, no contacts sent), `convert-pr-template.md`, `feedback-log.md`, `adoption-metrics.md`, `tools/adoption/measure-adoption.mjs`; `language-recognition.md` corrected to separate shipped artifacts, unverified distribution, and unmeasured external usage.
- **Measured baseline (2026-12-24):** Open VSX `arkhangellifejiggy.mam-language` v2.0.21 / **2,424 downloads**; npm `@mam/cli` **404/unpublished**; GitHub `topic:mam-lang` **0**; GitHub code search unmeasured without token; Hub probe unreachable; Linguist gate (~200 public repos) not met.

## 🏆 2026-12-22 — Native Multi-Language Code Blocks

`mam run` now executes code blocks embedded in `.mam` documents in their native
runtime, with a normalized result shape across languages.

| Capability | Evidence |
|------------|----------|
| Languages | Python, JavaScript/TypeScript (Node type stripping), Shell (bash/sh), PowerShell, Go, Rust |
| Execution model | One process per language section; same-language `## Tests` and `## Examples` run together; `output.execution` for one language, `output.executions` for many |
| Hardening | Allowlisted child environment, project-root cwd, process-tree timeout, 1 MiB per-stream output cap, runtime override envs; explicitly **not a sandbox** |
| Module resolution | Node temp file in project root (relative and `node_modules` imports work); Python adds project root to `sys.path` |
| Docs | `docs/guides/codeblocks.md`, `docs/specification/codeblocks.md`, `docs/index.md` |
| Example | `modules/examples/multilang/` (Python + JavaScript, `input.json`, contracts, twins) |
| Verification | `codeblock-runtime.test.ts`: **17/17**; 27 example folders / 83 `.mam` files, twins identical, **83/83** run; all **30/30** spec modules run; commits `bb960b8`, Python future-import fix |

Go/Rust/Bash adapters were contract-tested with a deterministic mock runner;
their toolchains were unavailable or broken on the authoring machine. PowerShell,
Python, and Node/JS/TS were executed for real.

## 🏆 2026-10-25 — `mam new` Finds Every Template

`mam new` now searches both repository template layouts
(`modules/templates/<type>/<type>.mam.md`) and the flat `templates/init/` bundle
shipped with the CLI. `api` aliases the interface template, unknown types set
`process.exitCode = 1` instead of terminating the process, and generated
`.mam`/`.mam.md` files remain byte-identical. **7/7** command tests pass.
Commit `f9f7028`.

## 🏆 2026-10-24 — Language Interoperability Runtime (LIR)

`@mam/runtime/lir` lets a native MAM system invoke external Python and Node
(JavaScript/TypeScript) files through a subprocess JSON boundary. The registry
enforces language/id allowlists, `process:spawn`, permissions, path containment
with realpath checks, filtered env, process-tree timeout, output caps, and an
audit record. `mam lir probe|list|invoke` and `mam run` composition (`inputFrom`)
shipped, with `LIR001`, `docs/architecture/LIR.md`, and the Python → TypeScript
`modules/examples/interop/` example. Runtime LIR tests **20/20** verified
2026-12-22. Commit `c948139`.

## Running Totals

Verified by running the suites (or by direct inventory where noted), not by
summing the docs:

- **Tests:** 4,039-passing baseline (2026-10-07, 30 packages; `registry/server`
  had a Windows `ENOTEMPTY` cleanup flake). Later targeted suites: runtime LIR
  20/20, CLI code blocks 17/17, `mam new` 7/7, examples 83/83 run, spec 34/34
  run, standalone proof suites 14/14 + 14/14 + 10/10.
- **Spec grammar:** 13 grammar modules + 20 section modules = 33 composed in
  `spec/SPEC.mam`; all grammar modules validate 0/0/0.
- **Standalone adoption repos:** 6 local Git repos under ignored `standalone/`
  (3 starters + 3 Beta v2 proofs); not pushed, no `mam-lang` topics yet.
- **Packages:** 31 leaf workspace packages (30 publishable + 1 private)
- **CLI:** 52 top-level entries (51 commands plus `help`; aliases included)
- **Templates/examples:** 19 template folders; 27 example folders / 83 `.mam`
  files with byte-identical `.mam.md` twins
- **SDKs:** 12 directories (`sdk/core`, `sdk/javascript`, `sdk/typescript`,
  plus C, C++, C#, Go, Java, Python, Ruby, Rust, SQL)
- **Editors:** 14 integrations under `desktop-extension/`
- **Docs:** 41 files under `docs/` (including `docs/index.html`; no published
  stable URL yet)
- **Registry modules live:** 20 (last verified October 2026)

## Open Threads (not ours to close today)

- Public npm release of the 30 publishable packages is blocked on a granular
  token with 2FA bypass; `@mam/*` still returns 404 publicly (checked Oct 2026)
- Docs site hosting/stable URL (GitHub Pages) not published; material exists
- README before/after comparison and demo recording remain open
- Standalone starter/beta repositories are prepared locally under ignored
  `standalone/` but not pushed; no GitHub credentials are configured here
- Outreach is prepared (`plan-doc/outreach.md`, 8-repo shortlist, Convert-PR
  template, feedback log) but no maintainer contacts have been sent yet
- External adoption baseline measured 2026-12-24 (`plan-doc/adoption-metrics.md`):
  Open VSX v2.0.21 / 2,424 downloads, npm 404, topic:mam-lang 0, GitHub code
  search unmeasured without token; Linguist PR gate (~200 repos) NOT met
- `spec/schema/examples/{valid,invalid}` directories are still absent
- Real Go/Rust/Bash code-block runs need machines with those toolchains;
  adapters are implemented and mock-tested
- VPS + custom domain -> when funded (Render free holds the launch now)
- Multi-process store locking, `getRecent` ranking -> accepted limitations
- Full all-package test rerun after LIR/code-block additions (host Vitest
  collection timed out; targeted suites green)
