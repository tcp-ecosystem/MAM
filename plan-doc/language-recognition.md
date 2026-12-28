# MAM Language Recognition Plan - GitHub Linguist Roadmap

> **Goal:** "MAM" appears as its own language in GitHub's language bar,
> with `.mam` syntax highlighting everywhere.
>
> **Gate:** acceptance into [github-linguist/linguist](https://github.com/github-linguist/linguist)
> - requires ~200 public repositories using `.mam` files, a grammar, and
> samples. The timeline is adoption-gated, not effort-gated.
>
> **Last verified:** 2026-12-24. Checkbox state below reflects evidence that
> exists in this repository or public APIs, not aspirational plans.

---

## 1. What is done

| Item | Status | Evidence |
|------|--------|----------|
| TextMate-style grammars for `.mam` / `.mam.md` | Done in source | `desktop-extension/vscode/syntaxes/mam.tmLanguage.json`, `desktop-extension/zed/grammars/mam.tmLanguage.json`, `desktop-extension/visualstudio/syntaxes/mam.tmLanguage.json` |
| `fileTypes` cover both extensions | Done in source | Verified `["mam", "mam.md"]` in the VS Code/Zed/Visual Studio grammar files |
| `.gitattributes` hygiene | Done | `.mam`/`.mam.md` are text/LF/diff; `dist/**`, `output/**`, `*.mam.py`, `*.mam.js` are `linguist-generated`; no invalid `linguist-language=MAM` override |
| Editor integration packages | Source present, **not all published** | 14 directories under `desktop-extension/`; VS Code extension (`mam-language`) is the published one; other editor packages are source only |
| VS Code extension distribution | Published earlier | VS Code Marketplace listing (`ArkhAngelLifeJiggy.mam-language`) and Open VSX (`arkhangellifejiggy.mam-language`); Open VSX API read on 2026-12-24 reports **v2.0.21, 2,424 downloads** |
| In-repo corpus for samples | Partial: internal only | `spec/` (30 modules), `modules/examples/`, `modules/templates/`; these are authored/maintained here and are **not external evidence** |
| Reference ladder in its own repo | Done, but internal-authored | [awesome-mam](https://github.com/tcp-ecosystem/awesome-mam) has five levels, templates, CI, harness, and PR/issue templates (`d835d4b`); not external adoption |

## 2. What is not done (do not check these yet)

- [ ] **Two or more real-world samples from repositories we do not own**, with
  clear licenses and links.
- [ ] **External `.mam` usage measured**: GitHub code search
  (`extension:mam`) requires `GITHUB_TOKEN`; no token is configured in the
  current environment, so the count is unmeasured, not zero.
- [ ] **External repository gate (~200 public repositories)** actually reached.
- [ ] `github-linguist/linguist` PR opened (the gate is not met; do not open a
  "pending popularity" PR).
- [ ] `languages.yml` entry, `script/add-grammar` submission, sample files
  under Linguist paths, and the final usage-search link in the PR body.
- [ ] Other editor marketplace listings (JetBrains, Neovim, Sublime, Zed, Emacs,
  etc.) verified; only the VS Code-family distribution is public today.
- [ ] `awesome-mam` seeded with external entries; its PR template exists in its
  own repository (`awesome-mam/.github/PULL_REQUEST_TEMPLATE.md`), but external
  entries are not yet present.
- [ ] Registry module count/URLs for external modules; Hub was unreachable in
  the 2026-12-24 measurement probe.

## 3. Evidence measurement

Run the repeatable measurement script:

```powershell
node tools\adoption\measure-adoption.mjs --markdown
$env:GITHUB_TOKEN = "<read-only-token>"   # required for code search
node tools\adoption\measure-adoption.mjs --out adoption-report.json
```

Latest public snapshot and caveats are in
[adoption-metrics.md](adoption-metrics.md). Key facts verified 2026-12-24:

- Open VSX: `arkhangellifejiggy.mam-language` **v2.0.21**, **2,424 downloads**.
- npm: `@mam/cli` returns **404**, so the npm distribution remains unpublished.
- GitHub `topic:mam-lang`: **0** repositories at measurement time.
- GitHub `extension:mam` code search and unique external repositories:
  **not measured** without a token.
- Hub `/healthz`: unreachable during the probe; no fresh module count.

## 4. Linguist PR package (only after the gate is met)

- [ ] Collect at least 2 non-owned sample `.mam` files with licenses.
- [ ] Record a GitHub search link proving real-world usage and distinct owners.
- [ ] Add `languages.yml` entry (`type: programming`, color, `.mam` extension).
- [ ] Submit grammar through Linguist's `script/add-grammar` process.
- [ ] Include the sample files and review checklist in the PR body.
- [ ] State the registry/editor/CLI ecosystem as supporting context, not as a
  substitute for usage evidence.

## 5. Routes (in order)

### 5a. Editor distribution

- [x] VS Code extension published to VS Marketplace + Open VSX (historical).
- [ ] Other editor packages verified or listed in their marketplaces.

### 5b. Seed repositories and templates

- [ ] Publish 2-3 standalone starter repositories (owned by the project, with
  their own `.git`, README, CI, and `mam-lang` topic). Work is prepared locally;
  no GitHub credentials are available in this environment to push them.
- [ ] Get external repositories to use `.mam` files and add the `mam-lang`
  topic; internal repositories do not satisfy this gate.
- [ ] Seed external modules into `awesome-mam`.

### 5c. Registry and public evidence

- [x] Public Hub deployment exists (`mam-hub.onrender.com`); re-measure when
  reachable.
- [ ] Seed 100+ community modules and link each to a public source repo.
- [ ] Track external module URLs separately from the 19-20 founding seeds.

### 5d. The PR

Open once, with evidence:

- [ ] `languages.yml` entry.
- [ ] `script/add-grammar` with the VS Code `mam.tmLanguage.json`.
- [ ] 2+ real-world samples from repositories we do not own.
- [ ] Usage evidence from `tools/adoption/measure-adoption.mjs` (GitHub search
  link + owner count).
- [ ] Spec + 16 targets + native runtime + production registry as context.

## 6. Current conclusion

**Do not open a Linguist PR today.** The local corpus and editor distributions
are real, but the external repository count is unmeasured and the known
`topic:mam-lang` count is zero. The next evidence step is publishing the
standalone starter repositories and measuring authenticated GitHub code search.
Update this file only with measured results.
