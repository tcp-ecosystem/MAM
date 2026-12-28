# MAM Outreach Plan

> Status: **prepared, not sent** (2026-12-24). No maintainer has been contacted
> for MAM adoption yet. This file tracks candidate repositories, messaging, and
> follow-up without manufacturing engagement.

## Guardrails

- Contact only public repositories whose authors accept external contributions
  or issue reports.
- Lead with a working local conversion (`mam convert <file>`), not a request to
  rewrite a project.
- Never promise Linguist acceptance; the ~200 public repository gate is not met.
- Record every contact and reply in [feedback-log.md](feedback-log.md), including
  non-responses and declines.
- Do not include private email addresses, credentials, or scraped personal data
  in this repository.

## Maintainer shortlist (observed via GitHub API on 2026-12-24)

Stars/licenses are point-in-time observations. Verify the license and current
contribution policy in the target repository before opening a PR.

| Repository | Stars | License | Why it is a fit | Suggested first conversion | Status |
|------------|------:|---------|-----------------|----------------------------|--------|
| [addyosmani/agent-skills](https://github.com/addyosmani/agent-skills) | 126,596 | MIT | Production-grade engineering skills as Markdown for coding agents | Convert one skill (e.g. testing or review) into a MAM module; keep source Markdown as reference | Not contacted |
| [mattpocock/skills](https://github.com/mattpocock/skills) | 356,790 | MIT | Personal `.agents` skill collection with practical engineering workflows | `mam convert` one small skill; compare readability and validation hints | Not contacted |
| [obra/superpowers](https://github.com/obra/superpowers) | 343,222 | MIT | Agentic skills framework and methodology with many Markdown skills | Propose a sidecar `mam/` example; do not modify the existing skill format | Not contacted |
| [cloudflare/security-audit-skill](https://github.com/cloudflare/security-audit-skill) | 90,029 | MIT | Multi-phase security audit skill with machine-readable findings | Convert one phase into a MAM module with typed inputs/outputs and tests | Not contacted |
| [anthropics/skills](https://github.com/anthropics/skills) | 211,698 | **No license detected by API — verify before proposing conversion** | Public Agent Skills repository | Wait for license clarity; open an issue asking whether sidecar examples are welcome | Not contacted |
| [affaan-m/ECC](https://github.com/affaan-m/ECC) | 327,809 | MIT | Skills, memory, security, and research workflows for multiple agents | Convert one self-contained skill and attach a MAM validation report | Not contacted |
| [Leonxlnx/taste-skill](https://github.com/Leonxlnx/taste-skill) | 133,201 | MIT | Agent skill for design direction and browser checks | Convert the skill contract into a module with an explicit rules section | Not contacted |
| [K-Dense-AI/scientific-agent-skills](https://github.com/K-Dense-AI/scientific-agent-skills) | 61,637 | MIT | Large validated skill library across scientific domains | Convert one scientific workflow into a module + tests; keep scientific content intact | Not contacted |

## Outreach message template

```text
Hi — I maintain MAM (Machine Agent Modules), a Markdown-first system
description format that compiles to Python/JS/Go/Rust and can run natively.

I converted one of your public skills into a sidecar `.mam` file using
`mam convert`:

  <link or inline file>

The conversion keeps the original Markdown as the source of truth and adds
structured inputs, outputs, rules, and validation. It is a draft and has no
strings attached.

Would you be open to a small PR adding this as an optional example, or would
you prefer I keep it in my own examples? Any feedback on the conversion is
useful — especially anything that makes it less useful for your repository.
```

## Send sequence

1. Pick 3 candidates whose license and contribution guidelines are clear.
2. Run `mam convert <candidate-file>` locally; inspect with `mam validate` and
   `mam run` if the converted module contains executable code.
3. Open a conversion PR only when the target policy allows it; otherwise open a
   short issue or discussion and attach the converted file.
4. Record date, repository, PR/issue URL, status, and feedback in
   [feedback-log.md](feedback-log.md).
5. Credit useful feedback in release notes with permission.

## Convert-PR template

Use [convert-pr-template.md](convert-pr-template.md) as the PR body. It keeps
the MAM sidecar optional and preserves the target repository's files.

## Metrics

Run `node tools/adoption/measure-adoption.mjs --markdown` to update external
counts. The current measurement policy and baseline are in
[adoption-metrics.md](adoption-metrics.md).
