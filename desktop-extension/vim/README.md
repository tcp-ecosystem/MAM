# MAM for Vim

Syntax highlighting and file-type detection for MAM (Machine Agent Modules)
files (`.mam` and `.mam.md`) in Vim.

The canonical TextMate grammar lives at
[`../vscode/syntaxes/mam.tmLanguage.json`](../vscode/syntaxes/mam.tmLanguage.json)
with root scope `text.html.markdown.mam`. The bundled `syntax/mam.vim` is a
native Vim-syntax equivalent.

## Features

- **File-type detection** (`ftdetect/mam.vim`): grouped `mam_filetype`
  autocommands for `*.mam` and `*.mam.md` call `setfiletype mam`, so existing
  user/modeline filetypes are not overwritten and re-sourcing the file does
  not duplicate autocommands.
- **Syntax highlighting** (`syntax/mam.vim`):
  - leading YAML frontmatter anchored to the start of the file
    (`\%^---` ... `---`); includes `syntax/yaml.vim` when available (standard
    Vim runtime) and falls back to plain key/value matching otherwise
  - ATX headings `#` through `######`
  - fenced code blocks (triple-backtick fences accepting arbitrary language
    tags) and `mermaid` fenced blocks with mermaid keywords, arrows, and
    strings; the mermaid rule is defined after the generic fence rule so it
    takes priority on `mermaid` fences
  - bold, italic, inline code, Markdown links
  - tables (pipes and separator rows), unordered/ordered list markers,
    blockquotes
  - HTML comments `<!-- ... -->`
  - MAM section keywords (`Purpose`, `Inputs`, `Outputs`, `Capabilities`,
    `Rules`, `Workflow`, `Dependencies`, `Permissions`, `Tests`, `Examples`,
    `References`), flags (`required`, `optional`, `yes`, `no`, `true`, `false`),
    and `->` / `=>` edge operators
- All highlight groups are linked with `hi def link` to standard Vim groups
  (`Title`, `Comment`, `String`, `PreProc`, `Special`, `Statement`, `Keyword`,
  `Operator`, `Label`, `Delimiter`, `Underlined`, `Bold`, `Italic`, etc.).

This folder provides syntax highlighting and filetype detection only; it does
not include commands or validation integration.

## Files

| Path | Purpose |
|------|---------|
| `syntax/mam.vim` | Native Vim syntax file for MAM |
| `ftdetect/mam.vim` | Filetype detection for `*.mam` and `*.mam.md` |
| `README.md` | This file |

## Installation

### Option A — copy into `~/.vim` (no plugin manager)

```bash
# Unix / macOS
mkdir -p ~/.vim/syntax ~/.vim/ftdetect
cp syntax/mam.vim   ~/.vim/syntax/
cp ftdetect/mam.vim ~/.vim/ftdetect/

# Windows
mkdir "$HOME\vimfiles\syntax" "$HOME\vimfiles\ftdetect"
copy syntax\mam.vim   "%USERPROFILE%\vimfiles\syntax\"
copy ftdetect\mam.vim "%USERPROFILE%\vimfiles\ftdetect\"
```

Restart Vim and open a `.mam` or `.mam.md` file.

### Option B — add the folder to `'runtimepath'`

Add this to your `~/.vimrc`:

```vim
set runtimepath+=~/path/to/MAM/desktop-extension/vim
```

The `ftdetect/` and `syntax/` directories under the added path are picked up
automatically.

### Option C — plugin managers

- **vim-plug**: `Plug 'tcp-ecosystems/MAM', { 'rtp': 'desktop-extension/vim' }`
- **Pathogen**: symlink or clone the `desktop-extension/vim` folder into
  `~/.vim/bundle/mam`

## Usage

- Filetype detection is automatic; check with `:set filetype?` (expect `mam`).
- Force the type manually with `:setfiletype mam`.

## Language support

- File extensions: `.mam`, `.mam.md`
- Filetype: `mam`
- Highlighting: native Vim syntax (frontmatter, headings, code/mermaid, lists,
  tables, blockquotes, inline formatting, links, comments, keywords/operators)
- Canonical TextMate scope for comparison: `text.html.markdown.mam`

## Notes

- If `syntax/yaml.vim` is present, frontmatter is highlighted as YAML. Without
  it (for example under `vim --clean`), a plain key/value fallback is used.
- Mermaid blocks (`mermaid` fences) receive keyword and arrow highlighting and
  take priority over the generic code-block rule.
- Folding and validation are not part of this Vim folder; see the Neovim
  folder for an optional frontmatter fold expression and `:MamValidate`.
