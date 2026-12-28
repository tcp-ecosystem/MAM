# MAM Feedback Log

> External feedback and credits. Internal dogfood findings are recorded
> separately and are not counted as adoption evidence.

## External feedback

_No external feedback has been collected yet._ The currently prepared outreach
shortlist is in [outreach.md](outreach.md); contacts have not been sent.

When a contact happens, append one row:

| Date | Source | Contact / link | Outcome | Summary | Follow-up | Credit |
|------|--------|----------------|---------|---------|-----------|--------|
| YYYY-MM-DD | GitHub issue/PR/discussion | URL | open / replied / declined / converted / fixed | what they said | linked issue or task | permission + preferred name |

## Internal dogfood findings

These came from running the repository itself, not from external adopters.

| Date | Area | Finding | Resolution |
|------|------|---------|------------|
| 2026-12-22 | `mam run` Python blocks | Prepending harness imports before user blocks broke every block using `from __future__ import annotations` in the rewritten spec corpus; 2/9 grammar modules failed. | Python blocks now compile individually into one shared module namespace; all 30 spec modules run (`eddfba4`). |
| 2026-12-22 | `spec/grammar` coverage | `codeblock-grammar.bnf`, `frontmatter-grammar.bnf`, `inline-grammar.bnf`, and `section-grammar.bnf` had no executable `.mam`/`.mam.md` modules, and `SPEC.mam` composed 9 grammar modules. | Added four production modules with real parsers/tests; `SPEC.mam` now composes 13 grammar + 20 section modules (33 total) (`321a3f3`). |
| 2026-12-24 | `language-recognition.md` | Several checkboxes claimed public repo distribution that had not happened; download counts were from October. | Checklist rewritten to distinguish shipped artifacts, unverified distribution, and unmeasured external usage; Open VSX re-read at 2.0.21 / 2,424 downloads. |

## Credit policy

- Ask permission before naming a contributor in release notes.
- Link only public feedback URLs.
- Do not publish private email addresses, tokens, or contact details.
