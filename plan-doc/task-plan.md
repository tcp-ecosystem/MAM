# Task Plan — Adoption Phases (live status)

> Health level: **L1 Public → L2 First External Users** (2,424 Open VSX
> downloads for v2.0.21 verified 2026-12-24 — first real users in; independent
> `.mam`-in-the-wild evidence still to collect).
> Priority order: **npm release → docs site URL → before/after README →
> templates → outreach.**
> Quality pass before the NEXT release: the release itself waits until the
> remaining polish items below are finished.
> Rule 1: never manufacture evidence. Every checked item below carries proof
> (command output, file paths, or commit refs).

## Repo verification snapshot (2026-12-28)

- **Grammar coverage:** 13 executable grammar modules in `spec/grammar/` (4 new:
  codeblock, frontmatter, inline, section); `spec/SPEC.mam` composes 13 grammar
  + 20 section = 33 modules. All **34** spec `.mam` modules run; grammar
  directory validates 0 errors / 0 warnings / 0 info.
- **Examples/templates:** 27 example folders / 83 `.mam` files (last cumulative
  audit 83/83 run before concurrent example additions); 19 template folders.
- **Native runtime:** LIR (external Python/Node JS/TS) plus native code blocks
  (Python, JS/TS, Shell, PowerShell, Go, Rust) shipped; project-mode `mam run`
  now executes reachable composed modules in dependency order (4/4 tests);
  explicit frontmatter execution denials block code/LIR preflight.
- **Compilation:** `python` and `javascript` generators embed/execute matching
  implementation code blocks (2/2 behavioral tests); remaining targets still
  emit scaffolds.
- **Registry auth:** state v2 persists SHA-256 token hashes only with v1 raw
  token migration (auth suite 103/103).
- **Targeted tests:** runtime LIR 20/20, code blocks 17/17, `mam new` 7/7,
  `mam lir` 4/4 (20s timeout), convert 32/32, twin 3/3, parser full 202/202,
  validator schema 7/7, run 10/10, system-run 4/4, compile-behavior 2/2,
  compiler 11/11, auth 103/103; Go/Rust toolchain tests added (skipped locally,
  run in new CI `polyglot-toolchains` job). Full all-package baseline remains
  4,039 from 2026-10-07; full rerun not repeated.
- **Standalone adoption repos (local, ignored):** 3 starters + 3 Beta v2 proofs
  under `standalone/`, each own Git repo/commit. Tests: API Gateway 14/14,
  Data Pipeline 14/14, Auth Service 10/10; all MAM specs 0/0/0. **Not pushed**:
  no GitHub credentials; no `mam-lang` topics created.
- **Adoption baseline (2026-12-24):** Open VSX v2.0.21 / 2,424 downloads; npm
  `@mam/cli` 404; GitHub `topic:mam-lang` 0; GitHub code search unmeasured (no
  token); Hub unreachable. Script: `tools/adoption/measure-adoption.mjs`.
- **Outreach/feedback:** `plan-doc/outreach.md` has an 8-repo shortlist;
  `convert-pr-template.md` and `feedback-log.md` are prepared. No external
  contacts have been sent and no external feedback is recorded yet.
- **Still open:** publish npm/PyPI, docs site stable URL, README before/after,
  demo recording, push standalone repos, authenticated adoption measurement,
  Linguist PR (gate not met), real Go/Rust/Bash runs, full suite rerun.

## Phase 1 — `mam convert` ✅ DONE

Convert what adopters already have (`AGENTS.md`, `CLAUDE.md`, skill files)
into a valid `.mam` module. Two-minute first win.

- [x] `mam convert <file> [-o out.mam]` CLI command (type inference: agent vs module)
      — `cli/src/commands/convert.ts`, registered in `cli/src/index.ts`
      (`-o/--type/--author/--dry-run/--force/--json`)
- [x] Frontmatter synthesis + merge of existing YAML frontmatter (unknown keys,
      tags, author and valid MAM type preserved; YAML-safe serialization; BOM
      stripped; CRLF normalized to LF)
- [x] Fence-aware title/heading/paragraph/type inference (code fences cannot
      corrupt detection) and canonical `## Purpose` guarantee (exact heading)
- [x] Prose sections and fenced code blocks pass through unchanged; no heading
      remapping or code-block movement is claimed
- [x] Output validates with the same validator as `mam validate` **before**
      writing: blocking errors abort with no files written; warnings surfaced
- [x] Writes atomically to `<slug>.mam` and byte-identical `<slug>.mam.md` twin;
      existing outputs require `--force`; non-Markdown/already-MAM/empty
      inputs rejected; JSON success/failure shape carries `success`
- [x] Tests: **29/29** in `cli/tests/commands/convert.test.ts` (frontmatter merge,
      YAML escaping, fences, BOM/CRLF, twin equality, overwrite policy, full
      validation failure, warnings, input rejections)
- [x] Docs: `usage.md` Quick Start step 3 + command table; README "Convert What
      You Already Have" section corrected to the implemented behavior
- [x] Audit: `plan-doc/mam-convert-audit.md` records the gaps, fixes, limits,
      and remaining v2 ideas; parser prose punctuation regression added for
      inline `#`/`|` (4 tests, parser lexer suites 49/49, full parser 200/200)

## Phase 2 — Pitch Visible (IN PROGRESS)

- [ ] README before/after (messy agent markdown vs same thing as MAM + caught errors)
- [x] "MAM in 5 minutes" quickstart — README Quick Start now opens with the
      5-command loop: init → convert/new → validate → run
- [x] README Convert / Validate / MCP (`mam serve --mcp`) sections — stdio config
      verified against `cli/src/commands/serve.ts:startMcpServer` (`--mcp` is the
      MCP flag; plain `mam serve` is the HTTP dev server)
- [ ] Demo recording (convert → validate → publish) — needs the user to record

## Phase 3 — Validate Action ✅ DONE

- [x] `mam validate` GitHub Action — shipped as a repo-local composite action
      `.github/actions/mam-validate` (npm or pre-built CLI mode), wired as the
      `validate-modules` CI job validating the repo's own modules on every
      push/PR. Commit `a6c5abd`. Standalone `tcp-ecosystems/mam-action`
      marketplace repo remains a nice-to-have, not required.
- [x] Pre-commit hook config example — `.pre-commit-config.yaml` (`a6c5abd`)
- [x] Clear errors with fix hints (audit of all 53 built-in rules) — added
      `suggestions:[]` to every error/warning rule that emitted a bare message:
      FM001/002/003/005/006/007, SEC002/003/004/011, CB002/004, LNK001/002/003,
      TBL001. Verified live rendering (`→ ...` hints + `Fix:` lines) via a
      broken temp module; formatter support was already in `validate.ts:1086`.
- [x] (extra, discovered by the CI dogfood) `mam validate <directory>` — accepts
      a directory or single file, walks `.mam`/`.mam.md` recursively, prints
      PASS/FAIL per file, exits non-zero on any failure. Validates all 232
      shipped modules in ~18s (`a6c5abd`).
- [x] (extra) FM002 false-positive bug: the closing-fence search was capped at
      50 lines, failing valid 52-line frontmatter (`a6c5abd`); regression
      covered in `cli/tests/validate-rules.test.ts` (5 tests).

## Phase 4 — npm Release ⛔ BLOCKED (needs user's npm token)

Everything is prepped: versions aligned to `2.0.0`, LICENSE per package,
`publishConfig.access: public`, `bin` entries fixed (`mam`, `mam-lsp`,
`mamc`), scope membership confirmed, preflight runner ready
(`tools/scripts/preflight-publish.mjs`).

- **Truth check (Oct 23, 2026):** the public npm API still returns 404 for
  `@mam/cli`, so no `@mam/*` release has landed on the public registry yet.
  If any packages were pushed to an internal/platform registry, the public
  release below is still outstanding.
- [ ] User creates a granular npm token with 2FA bypass for automation
- [ ] Run preflight: `node tools/scripts/preflight-publish.mjs`
- [ ] Publish: `pnpm -r publish --access public` (user gives the explicit go)
- [ ] Post-publish verify: `npm i -g @mam/cli` exposes `mam`, `mam-lsp`, `mamc`
- [x] Pre-publish metadata: all 30 package.json `repository`/`homepage`/`bugs`
      URLs corrected (`github.com/tcp-ecosystem/` → `tcp-ecosystems/`, 40 files)
- [ ] Follow-up: Open VSX/Marketplace listing metadata still shows the
      singular `tcp-ecosystem/` URLs — fix with the next extension release

## Phase 5 — Templates & Publish Flow

- [x] Verify `mam install` from live Hub end-to-end — verified and it was
      **broken three ways**, now fixed in `cli/src/commands/install.ts`:
      1. `mam install <pkg>` ignored its explicit package argument entirely and
         installed a `package.json`-manifest fallback instead (`options.packages`
         was never read).
      2. The `RegistryClient` spoke npm-registry protocol (`GET /{name}`,
         `dist-tags`, `dist.tarball`) that the Hub has never served; the real
         API is `GET /modules/:name` → `GET /modules/:name/download?version=`
         → `GET /tarballs/:name/:version.tgz`, with bare data objects (no
         envelope) and no `package/` prefix inside tarballs.
      3. Default registry was the dead domain `registry.mam.dev`; now the live
         Hub `https://mam-hub.onrender.com` (README's advertised instance).
         Plus `extractTarball` now lists entries before stripping: Hub tarballs
         have no `package/` root, so the old `--strip-components=1` ate the
         file names and installed an empty directory.
      Proof: fresh temp project, `mam install example-agent` → exit 0, real
      extracted `.mam` module with correct frontmatter, lockfile v3 with the
      resolved URL + sha256 integrity, cli tests 49/49.
- [x] `mam publish` to the Hub — same class of breakage as install, fixed in
      `cli/src/commands/publish.ts`: the client now speaks the real Hub
      protocol (`POST /modules` with a `files: {path → content}` map collected
      by walking the module folder; `GET /modules/:name` for the
      version-exists check; `DELETE /modules/:name` for unpublish, with an
      honest "no single-version unpublish" error, since the Hub has no such
      API). The dead `registry.mam.dev` default is gone here too. The npm
      spec-echoing `unpublish <pkg> <version>` form now fails with a clear
      explanation instead of silently hitting the wrong endpoint.
      Proof: real example module, `mam publish --dry-run` → parses, lists
      targets; `mam publish` against the live Hub without a token → stops at
      the gate with the exact remedy ("Set MAM_TOKEN or use --token").
- [x] Multi-ecosystem publishing links **npm / python / github** — the
      "publish to the Hub → reuse everywhere" loop from `adoption-2.md` §15.
      New `mam publish --targets npm,python,github` (default stays `hub`):
      - `npm`  → generates `dist/npm/<id>/` (package.json with the .mam in
        `files`, mam metadata, README from the module info) and publishes with
        the real `npm` CLI; `npm pack --dry-run` verified locally.
      - `python` → generates `dist/python/` (setuptools pyproject with the
        module as package data); builds via `python -m build` and uploads via
        `twine` when installed, with install instructions when not.
      - `github` → writes release notes and attaches the module files to a
        Release on the module's own repo via the `gh` CLI; no remote/gh →
        notes only, clearly reported.
      Implementation: `cli/src/commands/publish-targets.ts` +
      `cli/tests/publish-targets.test.ts` (7 tests, dry-run only — no tokens
      needed). cli suite 59/59.
- [ ] Docs site published with a stable URL (GitHub Pages) — material
      exists at `docs/`, no URL
- [ ] README before/after comparison — the last Phase-2 doc piece
- [x] `awesome-mam` production library ladder (separate repo:
      `github.com/tcp-ecosystem/awesome-mam`, pushes `c94dfc9` → `83be740`,
      Oct 23 2026) — **all five levels complete**, built on
      `plan-doc/full-mam.md`'s full component set, no placeholders:
      - `01-modules/` — 5 executable reference modules (`schema-validator`,
        `retry-policy`, `rate-limiter`, `structured-logging`, `config-loader`):
        stdlib-pure, envelope discipline (verdict + stable code +
        `duration_ms`), twins shipped
      - `02-components/` — 3 stateful components with Memory/Exports and
        config-at-construction: `http-runtime` (rate-limiter + retry-policy +
        structured-logging + schema-validator), `pacing-circuit`
        (rate-limiter + retry-policy taxonomy + schema-validator, breaker
        state machine), `config-factory` (config-loader + structured-logging,
        path-only hot-reload audit)
      - `03-workflows/` — 2 workflows with all four failure answers:
        `order-fulfillment` (validate→reserve→charge→notify, release
        compensation, ledger, idempotency keys) composed through Level 2, and
        `dataset-publish` (paced upload, retry-policy schedule, structured
        settle record) composed directly on Level 1
      - `04-services/` — 2 services: `report-worker` (boot via config-loader,
        bounded queue backpressure, criticality-aware health, drain) and
        `webhook-receiver` (stdlib HMAC constant-time auth, per-producer token
        buckets, bounded producer space, body-by-length-only logging)
      - `05-systems/` — `orders-platform`: `mam.toml` + `system.mam.md` +
        twin, 12-member manifest, downward-only Mermaid graph mirrored by a
        verifier (`SYSTEM_INCOMPLETE` / `MEMBER_INVALID` / `EDGE_UNKNOWN` /
        `LEVEL_ORDER_VIOLATION`), `describe().unconsumed` enumerates
        host-executed/boundary members, compile targets declared
        (`python`, `openai`, `langgraph`)
      - infrastructure (commit `d835d4b`): `scripts/harness.py` (portable,
        dependency-ordered execution of every file and test),
        `scripts/check_twins.py` (byte-identical twins gate), `templates/`
        with one executable starter per level (module/component/workflow/
        service, 33 tests), `docs/` (getting started, level guides,
        verification), `.github/` (CI on Ubuntu+Windows running harness,
        twins and a system-placement job; add-yours PR template; module
        proposal + bug issue templates)
      - verification on the final tree: Python harness **193/193 test cases
        executed and passing** across all 17 authored files (dependency-ordered
        module registration), `mam validate awesome-mam` **34 files PASS,
        0 errors, 0 warnings** (19 rules, 14,878 lines), `mam test` **1/1 on
        all 13 reference files**, twins **17/17 identical**; composition gate
        proof in the system root
- [x] `awesome-mam` "add yours" PR template - verified present in the standalone repository: `awesome-mam/.github/PULL_REQUEST_TEMPLATE.md` (awesome-mam commit `d835d4b`; plus issue templates and CI workflow)
- [ ] 2-3 standalone template repos (own repos, `mam-lang` topic) - **local repositories prepared** under ignored `standalone/` (`mam-starter-basic`, `mam-starter-agent`, `mam-starter-lir`), each with its own git commit; public GitHub push and topics remain open (no GitHub credentials here)

## Phase 6 — Outreach

- [x] 5-10 maintainer shortlist - `plan-doc/outreach.md` lists 8 candidates observed via GitHub API on 2026-12-24; no contacts sent yet
- [x] Convert-PR template - `plan-doc/convert-pr-template.md` (ready to use; no PRs opened yet)
- [x] Feedback log + credits - `plan-doc/feedback-log.md` (structured log + internal dogfood entries; external feedback pending)

## Phase 7 — Public Launch

- [ ] Readiness checklist (`adpotion.md` §5) all green
- [ ] Show HN + communities with working demo

## Metrics (monthly, per `adpotion.md` §7)

10 external repos → 50 → 200 (Linguist-ready). Track owners, not just files.

**Verified snapshot (Oct 23, 2026):**

- Open VSX extension: **556 downloads** (v2.0.0, published 2026-10-07) —
  read from the Open VSX API.
- Hub: **19 live modules @ 2.0.0**, all listable; one installed end-to-end.
- npm `@mam/*`: **0 public** (404 verified; release staged behind the token).
- External `.mam` repositories: not yet measured.

**Measured snapshot (2026-12-24, `tools/adoption/measure-adoption.mjs`):**

- Open VSX `arkhangellifejiggy.mam-language`: **v2.0.21**, **2,424 downloads**.
- Hub `/healthz`: unreachable during a 15s probe; no fresh module count.
- npm `@mam/cli`: **not published** (registry 404; weekly downloads n/a).
- GitHub `topic:mam-lang`: **0 repositories**; repository stars 1 / forks 0.
- GitHub `extension:mam` code search: **not measured** (requires `GITHUB_TOKEN`); external repository count is therefore unmeasured, not zero.
- Linguist ~200 public-repository gate: **NOT MET / unmeasured**.
- Local standalone repos prepared under `standalone/` (3 starters + 3 Beta v2 proofs); not pushed, no topics created.