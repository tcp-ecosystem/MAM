# External Adoption Measurement

> Baseline measured **2026-12-24** with
> `node tools/adoption/measure-adoption.mjs --markdown`.
> This replaces the "not yet measured" placeholder for sources that can be
> queried locally. Unmeasured fields are explicitly `not measured`, never `0`.

## Latest verified snapshot (2026-12-24)

| Metric | Observed value | Source |
|--------|----------------|--------|
| GitHub repository | `tcp-ecosystems/MAM`; 1 star, 0 forks, 0 open issues | GitHub REST API |
| GitHub topic `mam-lang` repositories | 0 | GitHub search API |
| GitHub `extension:mam` files | **not measured** — code search requires `GITHUB_TOKEN` | GitHub code search API |
| External `.mam` repositories (unique, sampled) | **not measured** | GitHub code search API |
| Open VSX extension | `arkhangellifejiggy.mam-language` v2.0.21; **2,424 downloads** | Open VSX API |
| npm `@mam/cli` | **not published** (registry 404) | npm registry |
| npm weekly downloads | n/a (package absent) | npm downloads API |
| MAM Hub | **unreachable** during the 15s probe (Render); no module count observed | `https://mam-hub.onrender.com/healthz` |
| Linguist ~200 public repository gate | **NOT MET / unmeasured** | Code-search metric not configured |

## Why the measurement is honest

- Open VSX and npm are read from their public APIs.
- GitHub code search returns 401 without authentication; the script reports
  `not_measured` and the reason instead of reporting zero external usage.
- Topic count is not a proxy for `.mam` usage; a repository may mention
  `mam-lang` without containing `.mam` files. It is reported separately.
- The Hub probe timed out; its previous historical count (20 founding modules
  seeded; earlier 19 after a version check) is not presented as a fresh result.
- The 200-public-repository threshold is the adoption gate for opening a
  GitHub Linguist PR, not a claim that the feature is implemented.

## Reproduce

```powershell
# Public sources only; code-search metric stays not_measured
node tools\adoption\measure-adoption.mjs --markdown

# With a read-only GitHub token for code/repository search
$env:GITHUB_TOKEN = "<read-only-token>"
node tools\adoption\measure-adoption.mjs --markdown --out adoption-report.md
node tools\adoption\measure-adoption.mjs --out adoption-report.json
```

Optional `--timeout-ms <ms>` bounds each request (default 20,000). The script
never writes tokens to output and uses `process.stdout` for reports only; run
with `--out` to persist.

## Metrics to trend

| Signal | Cadence | Notes |
|--------|---------|-------|
| Distinct external owners/repos containing `.mam` | Monthly | Requires GitHub token; exclude `tcp-ecosystems/MAM` and own starter/proof repos |
| Unique `.mam` files | Monthly | `extension:mam` code search; separate `.mam` from `.mam.md` if desired |
| GitHub `topic:mam-lang` repositories | Monthly | Adoption signaling, not compile evidence |
| Open VSX downloads/version | Monthly | Public API; current version is 2.0.21 / 2,424 downloads |
| Marketplace installs | Monthly | Dashboard/manual; not available from Open VSX API |
| npm weekly downloads | After release | Zero/404 until `@mam/cli` is published |
| Hub external modules vs seeded modules | Monthly | Exclude the founding seeds |
| MCP-configured adopters / issue count | Monthly | Self-reported only; never infer from downloads |

## Current conclusion

The external adoption evidence is still **pre-evidence**:

- Shipped distribution: Open VSX (and historically VS Code Marketplace) plus
  local downloadable source.
- Missing distribution: public npm/PyPI packages and the standalone template
  repositories being prepared outside the MAM monorepo.
- Missing measurement: authenticated GitHub code search and a reachable Hub
  count.
- Linguist PR: **do not open** until the external repository gate is actually
  measured and met; update `language-recognition.md` with the resulting numbers.
