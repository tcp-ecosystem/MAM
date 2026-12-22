# MAM for Neovim

MAM (Machine Agent Modules) support for Neovim: file-type detection, native
syntax highlighting, buffer options, frontmatter folding, and a `:MamValidate`
command.

The canonical TextMate grammar lives at
[`../vscode/syntaxes/mam.tmLanguage.json`](../vscode/syntaxes/mam.tmLanguage.json)
with root scope `text.html.markdown.mam`. The bundled `syntax/mam.vim` is a
native Vim-syntax equivalent that Neovim's legacy syntax engine loads for
`filetype=mam`.

## Features

- **File-type detection** (`ftdetect/mam.lua`): uses `vim.filetype.add` for
  `.mam` (`mam` extension) and `.mam.md` (pattern `.*%.mam%.md`) when
  available, with a guarded `BufRead,BufNewFile` autocmd fallback for older
  Neovim builds.
- **Syntax highlighting** (`syntax/mam.vim`):
  - leading YAML frontmatter anchored to the start of the file
    (`\%^---` ... `---`); includes `syntax/yaml.vim` when available and falls
    back to plain key/value matching otherwise
  - ATX headings `#` through `######`
  - fenced code blocks (triple-backtick fences accepting arbitrary language
    tags) and `mermaid` fenced blocks (mermaid keywords, arrows, strings); the
    mermaid rule is defined after the generic fence rule so it takes priority
    on `mermaid` fences
  - bold, italic, inline code, Markdown links
  - tables (pipes and separator rows), unordered/ordered list markers,
    blockquotes
  - HTML comments
  - MAM section keywords (`Purpose`, `Inputs`, `Outputs`, `Capabilities`,
    `Rules`, `Workflow`, `Dependencies`, `Permissions`, `Tests`, `Examples`,
    `References`), flags (`required`, `optional`, `yes`, `no`, `true`, `false`),
    and `->` / `=>` edge operators
- **Buffer options** (`plugin/mam.lua`, applied on `FileType mam` via
  `vim.bo[bufnr]`): `commentstring` `<!-- %s -->`,
  `shiftwidth`/`tabstop`/`softtabstop` 2, `expandtab`, `autoindent`, and
  expression folding for the frontmatter.
- **Frontmatter folding**: `foldmethod=expr` with
  `foldexpr=v:lua.MamFold(v:lnum)` (the Lua fold function is exposed as
  `MamFold`); lines between the first two `---` fences fold at level 1,
  everything else is level 0.
- **Validation command** `:MamValidate`: runs `mam validate <file>`
  synchronously via `vim.fn.system` and fills the quickfix list with each
  non-empty output line (filename set, line/column 0, type `I` on success or
  `E` on failure). On success it echoes `mam validate: OK` and prints any
  output; on failure it notifies with a 200-character preview (or
  `exit code <n>` if output is empty) and opens the quickfix list with
  `:copen`. On an unsaved buffer it reports an error and returns `false`. The
  `mam` CLI must be on `PATH`.

## Requirements

- Neovim 0.8+ for `vim.filetype.add` (the file also has an autocmd fallback
  for older builds; `plugin/mam.lua` uses `nvim_create_*` APIs).
- The `mam` CLI on `PATH` for `:MamValidate`; build it from the repository root
  with `pnpm install && pnpm build` or install it in your environment.

## Installation

### Direct runtime path

Add this folder to Neovim's runtime path (for example in `init.lua`):

```lua
vim.opt.rtp:append('~/path/to/MAM/desktop-extension/neovim')
```

### lazy.nvim

```lua
{
  dir = '~/path/to/MAM/desktop-extension/neovim',
}
```

Using the monorepo checkout as the plugin source works as well; point the spec
at the subfolder (as above) or append `desktop-extension/neovim` to `rtp`.

### packer.nvim

```lua
use { 'tcp-ecosystems/MAM', rtp = 'desktop-extension/neovim' }
```

### vim-plug

```vim
Plug 'tcp-ecosystems/MAM', { 'rtp': 'desktop-extension/neovim' }
```

After installing, restart Neovim and open a `.mam` or `.mam.md` file. Check the
filetype with `:set filetype?` (expect `mam`).

## Usage

- `:MamValidate` — validate the current file (see above).
- `zc` / `zo` — fold or open the YAML frontmatter region; the fold expression
  is installed automatically for `mam` buffers.
- `:set syntax=mam` forces the bundled legacy syntax if another highlighter
  (for example a tree-sitter markdown parser) takes over. Neovim's
  tree-sitter markdown/markdown_inline parsers are optional; the bundled
  `syntax/mam.vim` remains the fallback.

## Files

| Path | Purpose |
|------|---------|
| `ftdetect/mam.lua` | `vim.filetype.add` rules for `.mam` / `.mam.md` plus guarded autocmd fallback |
| `syntax/mam.vim` | Native Vim-syntax MAM highlighter |
| `plugin/mam.lua` | Buffer options, `MamFold`, `:MamValidate`, autocommands |
| `README.md` | This file |

## Language support

- File extensions: `.mam`, `.mam.md`
- Filetype: `mam`
- Highlighting: native Vim syntax (frontmatter, headings, code/mermaid, lists,
  tables, blockquotes, inline formatting, links, comments, keywords/operators)
- Canonical TextMate scope for comparison: `text.html.markdown.mam`
