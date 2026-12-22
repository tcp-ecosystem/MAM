# MAM for Emacs

A standalone major mode, `mam-mode`, for editing MAM (Machine Agent Modules)
files in Emacs. It covers `.mam` and `.mam.md` files and requires Emacs 26.1+.

The mode derives from `text-mode`, so it works without `markdown-mode`. The
canonical TextMate grammar lives at
[`../vscode/syntaxes/mam.tmLanguage.json`](../vscode/syntaxes/mam.tmLanguage.json)
with root scope `text.html.markdown.mam`; `mam-mode.el` provides a native
Emacs equivalent.

## Features

- **Font-lock highlighting**:
  - leading YAML frontmatter anchored to the first line of the buffer
    (`^---` ... `^---`; fences as preprocessor face; keys as variable-name
    face, values as string face)
  - ATX headings `#` through `######` followed by whitespace (markers and
    title faces); headings inside frontmatter or fenced blocks are skipped
  - fenced code blocks (triple-backtick fences with optional language tag) as
    string face, with fence lines as preprocessor face; unclosed blocks
    highlight to the end of the region
  - Mermaid blocks (`mermaid` fenced blocks) with a dedicated face and mermaid
    keywords (`graph`, `flowchart`, `sequenceDiagram`, `classDiagram`,
    `stateDiagram`, `erDiagram`, `gantt`, `journey`, `pie`); the generic
    fence rule skips mermaid blocks so they are not double-matched
  - HTML comments `<!-- ... -->` outside fenced blocks
  - Unordered (`-`, `*`, `+`) and ordered (`1.`) list markers outside
    frontmatter and fenced blocks
  - Inline bold, italic, inline code (delimiter face for backticks, string
    face for content), Markdown links, and flow operators
    (`-->`, `==>`, `->`, `=>`) outside frontmatter and fenced blocks
- **Editing defaults**: 2-space indentation without tabs, `fill-column` 80,
  HTML comment settings (`<!--` / `-->`), a syntax table that treats `#` as
  punctuation, `outline-regexp` for headings, and `imenu-generic-expression`
  over headings.
- **Validation command** `mam-validate` (bound to `C-c C-v` in `mam-mode-map`):
  runs `mam validate <file>` via `shell-command` and displays the output in the
  read-only `*mam-validate*` buffer (`special-mode`). Errors if the buffer is
  not visiting a file. Requires the `mam` binary on `exec-path`/`PATH`.

The mode does not currently add table or blockquote-specific font-lock rules,
and it does not use `markdown-mode`.

## Files

| Path | Purpose |
|------|---------|
| `mam-mode.el` | Major mode (`mam-mode`), font-lock keywords, faces, syntax table, `mam-validate`, keymap |
| `README.md` | This file |

## Installation

Add this folder to `load-path` and register the mode for `.mam` and `.mam.md`
files. In your init file:

```elisp
(add-to-list 'load-path "~/path/to/MAM/desktop-extension/emacs")
(require 'mam-mode)
(add-to-list 'auto-mode-alist '("\\.mam\\'\\|\\.mam\\.md\\'" . mam-mode))
```

### With `use-package`

```elisp
(use-package mam-mode
  :ensure nil
  :load-path "~/path/to/MAM/desktop-extension/emacs"
  :mode (("\\.mam\\'\\|\\.mam\\.md\\'" . mam-mode))
  :hook (mam-mode . outline-minor-mode))
```

### With `straight.el` / `elpaca`

```elisp
(straight-use-package
  '(mam-mode :type git :host github
             :repo "tcp-ecosystems/MAM"
             :files ("desktop-extension/emacs/*.el")))
```

## Usage

- Open a `.mam` or `.mam.md` file; highlighting starts automatically once
  `auto-mode-alist` is configured.
- Run `M-x mam-validate` or `C-c C-v` to validate the current file. The `mam`
  CLI must be installed and on `PATH`; build it from the repository root with
  `pnpm install && pnpm build` or install it in your environment.
- Enable `M-x outline-minor-mode` (or use the `use-package` hook above) to
  fold and navigate headings; `imenu` lists the headings in the current buffer.

## Language support

- File extensions: `.mam`, `.mam.md`
- Major mode: `mam-mode` (derived from `text-mode`)
- Highlighting: native Emacs font-lock (frontmatter, headings, code/mermaid
  fences, lists, inline formatting, links, comments, flow operators)
- Canonical TextMate scope for comparison: `text.html.markdown.mam`
