# `mam convert` Audit — `.md` → `.mam` + Twin

**Snapshot:** 2026-12-28 · files changed: `cli/src/commands/convert.ts`, `cli/src/index.ts`, `cli/tests/commands/convert.test.ts`, `parser/src/lexer/tokenizer.ts`, `parser/tests/lexer/prose-punctuation-regression.test.ts`, `README.md`, `usage.md`, `plan-doc/task-plan.md`

This document records why `mam convert` was not production-usable, what was fixed, how it was verified, and what remains intentionally out of scope.

---

## 1. Why this was the focus

`mam convert` is the adoption first-win: an adopter already has `AGENTS.md`, `CLAUDE.md`, a skill file, or plain agent Markdown. The promise is a valid MAM module in under two minutes, without rewriting their prose.

Before this pass, the command was a thin parser-only wrapper and the documentation overstated it. Concrete failures:

| # | Original weakness | Evidence / impact |
|---|---|---|
| 1 | Wrote only one `.mam` file | No `.mam.md` twin, violating the repository's byte-identical twin invariant and MAM's source model. |
| 2 | Existing YAML frontmatter was not stripped/merged | A Markdown file with frontmatter produced a second frontmatter block or duplicate keys; subsequent parse/validate failed or metadata was lost. |
| 3 | No BOM handling | A UTF-8 BOM caused parser frontmatter detection to fail and produced `Unexpected character: '#' (0x23)` (observed on a Windows PowerShell `Set-Content -Encoding utf8` file during audit). |
| 4 | Unsafe YAML interpolation | `name`, `author`, `description` were inserted raw into frontmatter. Values containing `:`, `#`, quotes, or newlines could break YAML or inject keys. |
| 5 | Fence-unaware extraction | `extractTitle`, `extractFirstParagraph`, `extractHeadings`, and `inferType` scanned raw lines, so `#`/`## Role` or `role:` inside a fenced code example could be picked as the module title, create a fake section, or infer `agent` incorrectly. |
| 6 | Parser-only validation | Only `parseMAM` errors were checked. It did not run the same rule set as `mam validate` (`TBL001`, `FM007`, `SEC003`, `CB002`, etc.). Docs claimed "passes `mam validate`"; that was not guaranteed. |
| 7 | Non-atomic writes and silent overwrite | `writeFile` directly replaced existing outputs; partial write risk and accidental clobbering. No overwrite policy. |
| 8 | Missing input/extension validation | Non-Markdown files and already-MAM `.mam` / `.mam.md` inputs were accepted; task-plan claimed non-markdown rejection tests that did not exist. |
| 9 | Inconsistent `--json` contract and exit handling | Success JSON lacked `success`; failure JSON was a different shape (`{success:false,error}`); thrown action errors produced unhandled stack traces and no `process.exitCode` handling in the CLI action. |
| 10 | `## Purpose` guarantee was false | `hasPurpose()` treated `Overview`/`Introduction`/`Summary` as satisfying Purpose, but MAM's canonical required section is `## Purpose`. A file with only `## Overview` got no `## Purpose`. |
| 11 | Docs claimed unimplemented features | `usage.md` claimed section mapping and code-block routing to Python/JavaScript sections; `task-plan.md` repeated it. The code only prepended frontmatter/Purpose and passed the body through. |
| 12 | Line-ending hazards | CRLF was read raw; MAM validation flags trailing whitespace on CRLF lines and generated frontmatter could be mixed with CRLF body. |

One root cause worth separating: ordinary Markdown prose punctuation (`C#`, `issue #123`, `a | b`) triggered lexer `UNEXPECTED_CHARACTER` errors because `parser/src/lexer/tokenizer.ts` stopped `readText` at `#` and `|` even mid-line, where they are not structural (only line-start heading/table syntax). That meant even safely converted prose could fail validation. Fixed in `readText` + regression tests.

---

## 2. New `mam convert` contract

### CLI

```text
mam convert <file> [options]

Options:
  -o, --out <path>      Output .mam path (default: <slug>.mam next to source)
  -t, --type <type>     Force type: agent|module|auto (default auto)
      --author <name>   Override frontmatter author
      --dry-run         Validate and print result without writing
      --force           Overwrite existing .mam and .mam.md files
  -v, --verbose         Show conversion notes
      --json            Machine-readable summary
```

### Behavior

1. **Input checks**
   - Accepts `.md` / `.markdown` (case-insensitive).
   - Rejects `.mam` / `.mam.md` inputs with a clear message (don't convert an existing twin/module).
   - Rejects missing files and non-Markdown extensions.
   - Strips leading UTF-8 BOM and normalizes `\r\n` / `\r` to `\n`.
   - Splits optional leading YAML frontmatter:
     - unterminated block → explicit error;
     - invalid YAML → explicit error;
     - non-mapping YAML (list/scalar) → explicit error.
   - Refuses empty sources *and* frontmatter-only sources with no Markdown body ("refusing to synthesize a module from nothing").

2. **Fence-aware extraction**
   - `extractTitle` / `extractHeadings` / `extractFirstParagraph` / `inferType` ignore fenced blocks (backtick and tilde fences, length-aware closing) and ignore leading frontmatter.
   - Paragraph extraction also skips headings, horizontal rules, lists and tables.
   - Agent type inference uses filename, `## Role/Goal/Tools/Handoff/Capabilities/Memory` headings, or `role:`/`goal:`/`handoff:`/tools keywords outside fences.

3. **Canonical Purpose**
   - `hasPurpose()` now checks for the exact canonical `## Purpose` heading (case-sensitive).
   - If absent, inserts:
     ```markdown
     ## Purpose

     <first paragraph or title>
     ```
     after a leading `# Title` heading when present, otherwise at the top. Original body prose (including the leading paragraph) remains untouched, so the purpose sentence may appear both in Purpose and in the body; this preserves author bytes rather than moving them.
   - `Overview`/`Summary` are preserved as written, and a canonical `## Purpose` is still added.

4. **Frontmatter synthesis/merge**
   - Existing metadata is parsed with the `yaml` package and merged key-by-key.
   - Standard keys get synthesized defaults only when missing:
     - `id`: existing value or `slugify(filename)` (lowercase slug; strips `.md`/`.markdown`/`.mam`/`.mam.md`);
     - `name`: existing or H1 title or id;
     - `version`: existing or `1.0.0`;
     - `type`: forced `--type`, else existing valid MAM module type, else inferred (`agent`/`module`);
     - `author`: explicit `--author` override, else existing, else OS user, else `unknown`;
     - `license`: existing or `MIT`;
     - `description`: existing or first paragraph or title;
     - `runtime`: existing or `{ language: python, version: ">=3.12" }`;
     - `tags`: existing array or `[converted]` / `[agent, converted]`.
   - Unknown existing keys (e.g. `custom.owner`) are preserved.
   - Existing invalid type values (e.g. `type: skill`) are replaced with the inferred type and a reason is recorded.
   - All frontmatter is serialized with `yaml.stringify(..., { lineWidth: 0 })`, eliminating `:`, `#`, quote and newline injection/breakage.

5. **Full pre-write validation**
   - Uses the same `MAMValidator` class as `mam validate` at default `schema` level, quiet mode, with `validate.ts`'s rules (`FM*`, `SEC*`, `CB*`, `LNK*`, `TBL*`, `PERF*`, `GEN*`, `LIR001`, parser errors).
   - `valid` is true only when there are **zero errors**. Warnings and info are returned in the JSON result and printed (warnings) in text mode; warnings do not block because that matches `mam validate`'s exit code contract.
   - On errors, throws before writing any file (verified with an inconsistent table → `TBL001` stops before output creation).

6. **Output + twin**
   - Output must end in `.mam`; `-o custom.md` / `-o custom.mam.md` are rejected.
   - Default output is `<slug(source)>.mam` beside the source (e.g. `AGENTS.md` → `agents.mam`).
   - Twin is always `<output>.md` (e.g. `agents.mam.md`) and is written with exactly the same bytes.
   - Parent directories are created as needed.
   - Writes use a unique temp file in the destination directory + `fs.rename` (atomic replace), with temp cleanup on failure.
   - If either output or twin exists and `--force` was not passed, conversion fails before validation/writing with the list of existing paths.
   - `--dry-run` validates and prints but writes neither file (overwrite check skipped for a preview).

7. **JSON / exit behavior**
   - Success JSON:
     ```json
     {
       "success": true,
       "source": "...",
       "output": "...",
       "twin": "...",
       "type": "agent",
       "typeReasons": ["..."],
       "valid": true,
       "errors": [],
       "warnings": [],
       "info": 0,
       "written": true,
       "twinWritten": true
     }
     ```
   - Failure JSON (with `--json`):
     ```json
     {
       "success": false,
       "valid": false,
       "written": false,
       "twinWritten": false,
       "errors": ["..."],
       "error": "..."
     }
     ```
   - CLI action catches the already-reported failure and sets `process.exitCode = 1` instead of rethrowing, so JSON stdout flushes cleanly and no stack trace is printed. Programmatic `convertCommand()` still rejects for callers/tests.

8. **Parser prose punctuation fix**
   - `parser/src/lexer/tokenizer.ts`: `readText` no longer stops at `#` or `|` mid-line; both remain structural at line start (headings/tables are dispatched before `readText`).
   - New `parser/tests/lexer/prose-punctuation-regression.test.ts` covers `C#`, `issue #123`, `a | b`, headings/tables still recognized, and end-to-end `parseMAM`.
   - This unblocks realistic converted prose such as titles/paragraphs containing `#`/`|`.

---

## 3. Files changed

| File | Change |
|---|---|
| `cli/src/commands/convert.ts` | Rewritten conservative converter: frontmatter split/merge, YAML-safe serialization, fence-aware extractors, canonical Purpose, full `MAMValidator` check, twin + atomic writes, overwrite/input checks, result diagnostics. |
| `cli/src/index.ts` | `convert` options: `--force`, `-v/--verbose`; updated descriptions; action catches and sets `process.exitCode = 1`. |
| `cli/tests/commands/convert.test.ts` | Expanded from 13 to **29 tests** covering all above. |
| `parser/src/lexer/tokenizer.ts` | Inline `#`/`|` no longer trigger unexpected-character lexer errors. |
| `parser/tests/lexer/prose-punctuation-regression.test.ts` | New 4-test regression suite. |
| `README.md` | Corrected convert examples/default filename; replaced "mapped sections"/overclaim with exact conservative behavior + validation/twin/force contract. |
| `usage.md` | Rewrote Step 3 and command table; removed unimplemented section-mapping/code-block-routing claims. |
| `plan-doc/task-plan.md` | Phase 1 checklist updated to actual behavior, tests, options, audit reference; stale 556 Open VSX figure updated to measured 2,424. |
| `plan-doc/mam-convert-audit.md` | This document. |

---

## 4. Verification results

Executed on Windows PowerShell in `cli/` and `parser/`:

| Check | Command (run from package dir) | Result |
|---|---|---|
| Convert tests | `npx vitest run tests/commands/convert.test.ts --reporter=dot` | **29/29 passed** |
| Parser lexer suites | `npx vitest run tests/lexer/prose-punctuation-regression.test.ts tests/lexer/hyphen-regression.test.ts tests/lexer/tokenizer.test.ts --reporter=dot` | **49/49 passed** (4 + 14 + 31) |
| Full parser suite | `npx vitest run --reporter=dot` (in `parser/`) | **200/200 passed** (9 files) |
| CLI typecheck | `npx tsc --noEmit` | Passed |
| Parser build | `npx tsc` | Passed |
| CLI build + templates | `npx tsc`, `node scripts/copy-templates.mjs` | Passed |
| CLI convert smoke | `node cli/dist/index.js convert notes.md --author "Dev: Team" --json` | `success: true`, `written: true`, `twinWritten: true`, 0 errors/0 warnings/0 info; both files 316 bytes and SHA-256 equal; generated module passes `mam validate` with 0/0/0 |
| Overwrite policy smoke | second convert without `--force` | exit code 1, refusal message |
| Full validation failure test | broken table input | rejects with `TBL001`, neither `.mam` nor `.mam.md` created |
| Warnings test | unlabeled code fence | valid true, writes files, warning `CB001` surfaced |
| BOM/CRLF test | BOM + CRLF source | output has no BOM/`\r`, parses cleanly |
| YAML-sensitive test | title `Support: "Bot" #1`, author `Dev: Team #1`, description with `C#`, `A: B`, `#hashtags` | parser errors `[]`; metadata round-trips exact strings |

Not run: full monorepo suite (known host Vitest timeout issue; baseline 4,039 from 2026-10-07). Convert tests, parser full suite, CLI/validate targeted tests (33/33 across the two CLI files), and typecheck were run after the final edits.

---

## 5. Deliberate limits and non-goals

1. **No semantic section mapping.** Headings are not renamed/moved to `Purpose/Rules/Prompt/...`. The converter is a conservative wrapper; semantic reorganization is left to the author or a future opt-in mode with a diff preview.
2. **No code-block routing.** Fenced code blocks stay where they are and keep their language tag. A Markdown file with a ```` ```python ```` block in an arbitrary section remains valid MAM if parser/validator accept it; `mam run` executes recognized code blocks by fence language/section.
3. **Existing frontmatter invalid values are not silently "fixed".** Invalid `version`, bad tags, etc. fail full validation with rule diagnostics rather than guessing. Valid types are preserved; non-MAM type string is replaced by inferred type with a visible reason.
4. **Warnings do not block.** Matches `mam validate` (`valid = errors === 0`); they are included in result/docs. If a stricter policy is desired later, add `--strict` to promote warnings.
5. **Purpose duplication.** Because source prose is preserved verbatim, inserted `## Purpose` repeats the first paragraph (and the original paragraph remains). This is intentional for byte preservation; a future opt-in could move it.
6. **Markdown is a subset.** MAM syntax still has structured requirements; invalid prose punctuation or malformed Markdown can fail validation and conversion refuses to write. This is safer than emitting invalid modules.
7. **No batch/directory conversion** yet; single file only.
8. **Overwrite rename atomicity per file.** Each file is atomically replaced individually; the pair `.mam` + `.mam.md` is not a single filesystem transaction across power loss (same limitation as most dual-file writes). Pre-write existence check is not a lock against another concurrent converter; use VCS/unique `--out` if concurrent runs matter.

---

## 6. Recommended v2 follow-ups

- `--strict` (warnings as errors) and `--keep-strict` style controls.
- Optional `--map-sections` with dry-run diff, never default.
- Batch mode over directories, preserving per-file result JSON array.
- Twin drift check/fix command (`mam twin verify|fix`) reused by convert.
- Explicit warning when first paragraph exceeds frontmatter description limit, plus optional title+description fallback formatting.
- Add fuzz/property tests for YAML frontmatter round-tripping and fence parsing (nested/backtick-info edge cases).
- Improve `MAMValidator` consolidated API so convert can simply call the canonical validator package.
