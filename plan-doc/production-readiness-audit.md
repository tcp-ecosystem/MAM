# MAM Production Readiness Audit — Millions-of-Users Assessment

**Snapshot:** 2026-12-28 · branch `main` · local Windows host (Node 24.18.1, Python 3.14, pnpm 9)  
**Question:** How effective and reliable is the latest MAM codebase at production grade for millions of users?

This is a readiness audit, not a release approval. Ratings are evidence-based: code inspected, targeted tests run, and known gaps from `plan-doc/current-state.md` / `plan-doc/task-plan.md` reconciled with the actual source.

---

## Remediation update (post-audit implementation)

Code-level gaps addressed after the audit snapshot:

- **Auth token storage hardened:** `registry/server` auth state format v2 stores only `sha256(rawToken)` hashes plus `credentialVersion`; raw bearer tokens are never written to `auth.json`. Legacy v1 files migrate on load and are rewritten in v2. Tests added for hash-only persistence and v1 migration; auth suite **103/103** passed.
- **Execution preflight:** explicit frontmatter denials (`exec: denied`, language `none/denied`) block code/LIR before child-process spawn; CLI permission checker no longer allows everything.
- **System execution:** project-mode `mam run` now actually runs composed member modules in dependency order with fail-fast/aggregation (no longer entry-only). This removes the "entry-only" runtime correctness blocker for local/project use.
- **Behavioral compiler start:** Python and JavaScript targets embed and execute implementation code blocks; remaining generators still scaffolds.
- **Validator/parser consistency:** structured runtime accepted by `@mam/validator` (schema tests 7/7); prose punctuation `# | ! ~` fixed (full parser suite 202/202).
- **P1/P2 pass:** composed modules now pass upstream results via `INPUTS.dependencies` / single-dep `INPUTS.upstream` (system tests 4/4); recursive `mam convert <dir>` batch (32/32) and `mam twin verify|fix` (3/3); legacy compiler JS stub removed (compiler 11/11); CI matrix Ubuntu/Windows/macOS + Python 3.12 and a Go/Rust `polyglot-toolchains` job added (workflow run not yet observed). Full audit status is in `plan-doc/mam-purpose-audit.md`.

**Still requiring external infrastructure/credentials or larger work (not solvable by a single local code edit):** database + object storage + shared cache/rate-limit/session layer and stateless horizontal replicas for the registry; isolated sandbox workers with quotas/multi-tenant identity; remaining target translators; public npm/PyPI release credentials; CI OS matrix/load/chaos/DR programs; full monorepo suite rerun from a clean commit. Therefore the "not production-ready for millions of users" verdict below remains until those platform pieces exist.

---

## 1. Executive verdict

**MAM is not production-ready for millions of users today.** It is a credible **single-node developer toolchain and reference implementation**, with several well-engineered local-safety details. The blockers are architectural: single-process/filesystem registry, no distributed consistency, no tenant isolation for execution, scaffold-only compilation, and unpublished packages.

| Dimension | Rating | Short verdict |
|---|---|---|
| Parser / AST / single-module runtime | **Good (local)** | Real deterministic parsing, validation, native code-block/LIR execution; tests green on targeted suites. |
| System execution / compiler correctness | **Weak** | Systems run as metadata only; compiled targets are scaffolds with placeholder logic. |
| Registry / Hub scalability | **Prototype** | Single Node process + local JSON/filesystem + in-process locks + in-memory search; not horizontally safe. |
| Auth & registry security | **Mixed** | scrypt passwords, lockout, token scopes/expiry, path safety, body caps, error sanitization; plaintext bearer tokens on disk, in-memory-only lockout, no audit/MFA/key service. |
| Runtime security / multi-tenancy | **Not ready** | Arbitrary code blocks are trusted subprocesses; CLI permission checker allows all; no sandbox/memory cap; no tenant isolation. |
| Data durability / DR | **Weak** | Atomically written local files are nice, but no database, replication, backup/restore, migrations, object storage or DR. |
| Observability / operations | **Weak** | Console logs and `/healthz`; no metrics/tracing/audit trail/SLOs/alerting in reviewed server source. |
| Delivery / packaging | **Blocked** | 30 publishable `@mam/*` packages at 2.0.0 (plus desktop extensions, VS Code 2.0.22); npm `@mam/cli` 404/unpublished; workspace dependencies; external install path missing. |
| CI / test confidence | **Partial** | Ubuntu Node 20 CI; full suite baseline is stale (4,039 from 2026-10-07); targeted tests pass; no load/soak/security/cross-platform matrix. |
| Docs honesty | **Improving** | Convert docs corrected this pass; broader README claims still overstate system execution and compilation. |

**Who can use it now:** a developer or trusted team running locally/CI on trusted modules, with the CLI built from source.  
**Who cannot use it yet:** untrusted third-party modules, multi-tenant hosting, high-traffic registry/Hub, or a team expecting `npm install -g @mam/cli` to work.

---

## 2. What is already solid

These pieces are worth preserving while scaling:

- **Local atomic file writes** in registry store (`registry/server/src/store.ts`): temp file + rename with Windows retry/backoff; no half-written `meta.json`.
- **Per-module in-process locking** (`withModuleLock`) prevents lost updates inside one Node process, and path traversal guards (`assertSafeModuleName`, `assertSafeFilePath`) are explicit and tested.
- **HTTP hygiene** (`registry/server/src/http.ts`): loopback bind by default (`127.0.0.1`), body limits enforced while streaming, JSON-only error sanitization (500 hides internals), graceful shutdown timeout, CORS/security headers, `trustProxy` off by default to avoid spoofed rate-limit keys.
- **Auth basics** (`registry/server/src/auth.ts`): scrypt password hashing with per-user salt and constant-time comparison, password policy, lockout, random bearer tokens with scope/expiry, token revocation/password-change invalidation, persisted state with version/migration.
- **Registry tests**: 502 `describe`/`it` entries across store/auth/http/graphql/search/server/client-integration tests; documented prior run 400+ tests for server.
- **CLI observation discipline**: `mam run --format json` emits machine JSON on stdout and observability on stderr; `process.exitCode` used instead of `process.exit()` in run/validate/convert paths.
- **Local execution hardening**: allowlisted child environment, project-root cwd, timeout with process-tree kill, 1 MiB per-stream cap, explicit "not a sandbox" comment.
- **LIR path confinement**: project-relative entries, `assertInside` checks, normalized failure shapes.
- **Standalone proofs**: local repos exist for 3 starters + 6 Beta v2 production-shaped repositories; API Gateway 14/14, Data Pipeline 14/14, Auth Service 10/10, Knowledge Graph 38/38, Monitoring Agent 27/27, Multi-Agent Debate 35/35 (local only, not pushed).

---

## 3. Scale blockers for millions of users

### 3.1 Registry storage is filesystem-per-module, single-process

`registry/server/src/store.ts`:

- Data lives in `dataDir/modules/<name>/meta.json` plus version files on local disk.
- `getAllModules()` does `readdir` then reads/parses every `meta.json` sequentially. Listing/search startup and full-catalog operations are O(modules) disk reads.
- `moduleLocks` is a `Map<string, Promise<void>>` **inside one process**. It is not a distributed lock or database transaction.
- Two registry replicas writing the same module can race: both read `meta.json`, merge, then atomically rename. Atomic rename prevents truncation but **does not prevent lost updates** across processes.
- Search index (`SearchEngine`) is in-memory per process (with gram and name postings); each replica must build and keep its own index. There is no shared search cluster/queue.
- No database, object storage, replication, migration framework, backup/restore, or cache layer is wired here. `registry/server/package.json` depends only on `graphql`, workspace AST/package-manager/parser.

**Millions impact:** at high publish/download/read volume, a single Node event loop and local disk cannot serve traffic or survive instance loss. Horizontal replicas would diverge (lost publishes, stale search/auth state). This is the single largest infrastructure blocker.

### 3.2 Auth/session state is a JSON file, tokens are plaintext

- `AuthManager` state persists to `auth.json` (`AuthStateFile`) with users/tokens; `save()` writes the whole file on mutations (debounced/collapsed).
- `AuthStateFile` stores bearer `tokens` in plaintext in the JSON file by explicit design (comment says re-authentication on deploy is undesirable). Anyone with data-dir read access can use active tokens.
- `failures` lockout map is not included in `AuthStateFile`; lockout state resets on restart. `getStats()` reports in-memory counts.
- No key rotation, OIDC/SSO, MFA, device/session management, audit log, or rate-limit persistence in reviewed source.
- Rate limiting is an in-memory `Map<string, number[]>` per process; multiple replicas multiply effective limits unless fronted by a shared limiter.

**Millions impact:** auth state write amplification and single-file contention; plaintext credential material at rest is a compliance/incident risk; horizontal auth is inconsistent.

### 3.3 Runtime execution is trusted-code, single-process local

- `mam run` executes embedded code blocks as local subprocesses; `codeblock-runtime.ts` states "subprocesses are not a sandbox".
- `cli/src/commands/run.ts` injects `PermChecker` returning `allowed: true` always and allowed `['*']`; frontmatter permissions are not enforced on code-block execution.
- No child memory limit is passed by native code-block path; timeout + output cap + env filter exist, but a malicious module can still consume CPU/disk/network and read world-readable files accessible to the process user.
- No container/VM/worker isolation layer, seccomp, filesystem jail, per-tenant credentials, or execution quotas in CLI/runtime path. Legacy sandboxes (`runtime/src/sandboxes`) are process/vm/docker wrappers, not a hardened multi-tenant runtime.
- Code blocks can run arbitrary Python/Node/Shell/PowerShell/Go/Rust; a registry that executes modules for users would need isolated ephemeral workers with network egress controls.

**Millions impact:** never execute untrusted registry modules in a shared process on a host that also holds credentials/data. A hosted "run" service needs sandbox workers, queueing, quotas and auditing before exposure.

### 3.4 Packaging and distribution block adoption

- Inventory: **30 publishable `@mam/*` workspace packages** at version `2.0.0` across parser/compiler/runtime/cli/plugins/sdk/registry etc., plus two desktop extension manifests (`mam-jupyterlab` 2.0.0, VS Code `mam-language` 2.0.22).
- Many package dependencies are `workspace:*` (e.g. CLI depends on 17+ workspace packages). Consumers cannot install from npm until all are published/resolved consistently.
- Measured baseline 2026-12-24: npm `@mam/cli` **404/unpublished**. `publish.yml` publishes `pnpm -r publish --access public --no-git-checks` on GitHub release with `NPM_TOKEN`; token/credential is not available in this environment.
- No published docs site stable URL; no Docker image/Helm chart/SDK publication verified.
- Version skew exists: CLI/core `2.0.0` vs extension `2.0.22`; docs mention "16 targets" while generator map has 19 keys (including `typescript`, `gemini`, `autogen`, `claude`, `mam`).

**Millions impact:** users cannot install the CLI from a public registry; release engineering has not proven reproducible package contents across 30+ packages.

### 3.5 Testing, CI and reliability

- CI `.github/workflows/ci.yml` runs **Ubuntu only**, Node **20 only**, `pnpm build`, `pnpm test`, lint, validate shipped modules, and Python SDK checks. No Windows/macOS matrix, no Go/Rust/Shell/PowerShell toolchain jobs, no load/soak/security tests.
- Full suite baseline is **4,039 tests from 2026-10-07** with a known Windows `ENOTEMPTY` registry cleanup flake (per `plan-doc/current-state.md` / `achievement.md`); full rerun was not repeated in recent passes (host Vitest timeouts).
- Targeted suites verified recently: convert 29/29, parser full suite 200/200 (lexer subset 49/49), codeblock 17/17, runtime LIR 20/20, `mam lir` 4/4, spec 34/34 runs, standalone proofs 14/14 + 14/14 + 10/10 + 38/38 + 27/27 + 35/35.
- No benchmarks/load tests for parser on huge files, compile at scale, registry concurrent publishes/downloads, or memory growth; tokenizer has `maxTokenLength` 100k and `maxDepth` 50 but scans whole input in memory.
- Working tree has concurrent uncommitted example changes from other work; release should be cut from a clean, reviewed commit.

### 3.6 Observability and operations

- `mam run` has in-process trace/metrics/evaluator with a single observability line; `mam run --format json` sends it to stderr (good).
- Registry server exposes `/healthz` (status/uptime) and console logger; no `/metrics`, no Prometheus/OpenTelemetry tracing, no structured request IDs/audit log, no alerting/SLO dashboards found in reviewed `registry/server/src` (search for metrics/trace/audit returned only unrelated hits).
- Graceful shutdown exists in HTTP layer (`shutdownTimeoutMs` default 10s); no draining/readiness distinction, no leader election, no job queue, no dead-letter/replay.
- No backup/restore or data-retention tooling documented for `dataDir`.
- Deployment assumptions (TLS termination, reverse proxy, persistent volume, firewall, secrets manager) are left to the operator and should be documented as mandatory, not optional.

### 3.7 Cross-platform behavior

- Local audits and standalone repos were built on Windows; parser/validator/convert needed explicit BOM/CRLF/LF cleanup. New convert normalizes to LF and strips BOM; old CRLF files can produce validator trailing-whitespace info.
- Code-block runtime path-discovery handles Windows Git Bash, PowerShell (`pwsh`/`powershell`), and POSIX shells; tests for real Go/Rust/Bash runs are not proven on this host.
- CI only exercises Ubuntu Node 20; Windows-specific rename retry logic exists in registry store but no Windows CI job proves it.

---

## 4. Security and trust assessment

| Area | Strengths | Gaps / risks |
|---|---|---|
| Registry HTTP | loopback default, streaming body cap, error sanitization, security headers, trustProxy off | no TLS built in (expected proxy), no WAF, no request audit log |
| Registry auth | scrypt + random salt + timingSafeEqual, policy, lockout, scoped/expiring tokens, revocation, password-change invalidation | plaintext tokens in `auth.json`, lockout resets on restart, no MFA/SSO/OIDC, no audit trail, in-memory rate limits |
| Registry storage | path traversal validation, atomic writes, per-module lock in one process | no cross-process lock/transaction, no backup/DR, no artifact signing/scanning, full-file auth saves |
| Module execution | env allowlist, project root, timeout/tree kill, output cap, explicit trust warning | arbitrary code exec, allow-all permissions in CLI, no sandbox/memory cap, no tenant isolation |
| Supply chain | integrity hash per module in store; tests for clients | npm/PyPI not published; no signed releases/SBOM/provenance visible in workflows |
| Publish pipeline | GitHub release workflow + publish workflow with NPM_TOKEN | token unavailable/blocked; no staged release gates in workflow beyond build; 30 `@mam/*` packages must publish consistently enough for CLI install |

---

## 5. What "millions of users" actually requires

A realistic architecture path, ordered:

### Phase 0 — Make claims and local product honest (now)

1. Keep `standalone/` local; do not claim external adoption/push.
2. Correct README claims about system execution and compilation (audit docs P0).
3. Fix `mam convert` (done this pass) and add parser/prose regression tests (done: `#`/`|`).
4. Get package publishing unblocked (credentials), add CI matrix Windows/Linux/macOS, and rerun the full suite from a clean commit.

### Phase 1 — Single-region production for a trusted team (hundreds–thousands)

1. Registry persistence: move modules/versions/users/tokens to PostgreSQL (or equivalent) with transactions and unique constraints; store module files/tarballs in object storage (S3-compatible) behind signed URLs/CDN.
2. Shared Redis (or DB) for rate limits, auth sessions/token cache, and ephemeral state; stop writing whole `auth.json` on each mutation; encrypt/rotate secrets; add audit events.
3. Stateless registry replicas behind a load balancer; explicit readiness/liveness; structured JSON logs; Prometheus metrics + tracing; error budgets.
4. Backups/PITR, migration tooling, restore drills, data retention/deletion policy.
5. Publish all `@mam/*` packages with reproducible build, provenance, CLI smoke install on clean OS images; publish docs site.

### Phase 2 — Platform for untrusted modules / larger scale (tens of thousands+)

1. Isolated execution service: queued jobs to ephemeral sandbox workers (container/VM/gVisor/Firecracker-class), no network egress by default, CPU/memory/disk quotas, read-only rootfs, per-tenant identity, signed artifacts, content scanning.
2. Enforce MAM permissions at the runtime boundary (not allow-all), with explicit capability tokens.
3. Asynchronous publish pipeline: upload → scan/validate → index update → release; dead-letter/replay; idempotency keys; distributed locks/CAS for module versions.
4. Dedicated search service/index (OpenSearch/Postgres FTS) updated by events; CDN edge cache for downloads and metadata; pagination everywhere.
5. Multi-tenancy: orgs, RBAC, quotas, billing/metering, SSO/OIDC, MFA, audit/compliance exports, regional data residency.

### Phase 3 — Millions of users

- Global CDN + multi-region read replicas/object storage; autoscaling stateless services; queue-based backpressure; load shedding/rate limits at edge; chaos/load/soak test programs; SLOs (availability, p50/p95/p99 latency, error rate) with on-call runbooks; incident response and DR exercises.
- Capacity benchmarks for parser/compile/conversion, registry downloads/publishes, and sandbox execution. Current codebase has no such measurements.

---

## 6. Production readiness checklist

| Capability | Status | Evidence / next step |
|---|---|---|
| Installable public CLI | ❌ | npm 404; publish 30 `@mam/*` packages after credentials + release job dry run |
| Deterministic parser/validator | ✅ local | parser/AST tests, 34 spec modules, convert validation |
| Single-module native execution | ✅ local | codeblock/LIR targeted tests + starter runs |
| System composition execution | ❌ | entry-only `projectRunCommand`; no dependency wiring |
| Behavioral compile to targets | ❌ | `Core logic placeholder`; generated Python outputs `{}` |
| Registry single-node correctness | ✅ reasonable | atomic writes, path guards, 502 test entries |
| Registry horizontal scale | ❌ | local FS + in-process locks/search/auth file |
| Durable DB + object storage | ❌ | filesystem only |
| Auth hardening/SSO/audit | ⚠️ partial | scrypt/lockout/scopes good; plaintext tokens, no audit/MFA/SSO |
| Runtime sandbox/multi-tenancy | ❌ | trusted subprocesses, allow-all permissions |
| Observability/SLOs | ❌ | healthz + console; no metrics/tracing/load tests |
| Cross-platform CI | ⚠️ partial | Ubuntu Node 20 only; Windows/macOS/Go/Rust jobs absent |
| Backups/DR/migrations | ❌ | none in repo |
| Trusted-team pilot | ⚠️ possible with caveats | run locally/CI on trusted modules; no untrusted execution |

---

## 7. Final recommendation

- **Do not market MAM as production-grade for millions of users yet.** Market it accurately as a local-first MAM toolchain + single-node reference registry, with the system/composition and compile gaps called out.
- **Do not expose `mam run` or `mam serve` to untrusted modules or public multi-tenant traffic** until execution isolation and permission enforcement exist.
- **Treat the registry server as a solid single-node reference**, not a horizontally scalable Hub; its next engineering milestone is database + object storage + stateless replicas + shared rate/auth state.
- **Sequence:** unblock npm/PyPI publication and CI matrix → rebuild registry persistence/scale layer → sandboxed execution + permission enforcement → behavioral compiler/system execution → load/security/DR programs → then make the millions-of-users claim with measured evidence.

---

## 8. Verification performed for this audit

- Inspected: `cli/src/commands/{convert,run,project,validate,compile,codeblock-runtime}.ts`, `cli/src/project/*`, `runtime/src/v2/*`, `runtime/src/lir/*`, `runtime/src/sandboxes/*`, `parser/src/lexer/tokenizer.ts`, `compiler/src/{compiler,targets/*}.ts`, `registry/server/src/{store,auth,server,http,search}.ts`, CI workflows, package manifests.
- Executed: convert 29/29, parser full suite 200/200, CLI typecheck/build, CLI convert smoke + validate 0/0/0, starter basic system vs module run comparison, Python compile demo (`Core logic placeholder`), registry code/test inventory, package inventory (30 publishable `@mam/*` at 2.0.0 + 2 desktop extensions).
- Not re-executed: full monorepo suite (baseline 4,039 from 2026-10-07), load/security tests, real Go/Rust/Bash code-block runs, npm publish (no credentials).
