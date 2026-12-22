# MAM for Zed

MAM (Machine Agent Modules) language support for the [Zed](https://zed.dev)
editor: a Zed extension manifest, a TextMate grammar for `.mam` and `.mam.md`,
and future-facing tree-sitter query files.

The canonical full grammar is
[`../vscode/syntaxes/mam.tmLanguage.json`](../vscode/syntaxes/mam.tmLanguage.json)
(root scope `text.html.markdown.mam`). The grammar in this folder is a
**simplified standalone grammar** (the same content as the Visual Studio
grammar in `../visualstudio/syntaxes/mam.tmLanguage.json`), not the full VS
Code grammar.

## Features

- **Zed extension manifest** (`extension.json`):
  - id `mam`, name `MAM`, version `2.0.0`, authors `MAM Contributors`
  - repository `https://github.com/tcp-ecosystems/MAM`
  - grammar `mam`, scope `text.html.markdown.mam`, path
    `grammars/mam.tmLanguage.json`
  - language `mam`, grammar `mam`, path `languages/mam`
- **TextMate grammar** (`grammars/mam.tmLanguage.json`):
  - root scope `text.html.markdown.mam`, file types `mam` and `mam.md`
  - YAML frontmatter anchored to the start of the file (`\A---` ... `---`),
    with `key: value` pairs
  - ATX headings `#` through `####+`
  - bold, italic, inline code, Markdown links, lists, single-line HTML comments
  - fenced code blocks (triple-backtick fences with optional language tag);
    inside code blocks only `->` / `=>` edge operators are highlighted
  - MAM section keywords, flags (`required`, `optional`, `yes`, `no`, `true`,
    `false`), and operators (`->`, `=>`, `|`)
  - Does not include tables, blockquotes, strikethrough, images,
    mermaid-specific scopes, or embedded-language delegation
- **Grammar map** (`grammars/grammars.json`): maps `mam` to name `MAM`, scope
  `text.html.markdown.mam`, path `grammars/mam.tmLanguage.json`,
  `contentName: "MAM"`.
- **Tree-sitter query files** (`languages/mam/config.scm`,
  `languages/mam/highlights.scm`):
  - `config.scm` has queries for comments (`@comment`), brackets
    (`code_inline`, `link`, `emphasis`, `strong_emphasis` → `@bracket`), folds
    (`atx_heading`, `code_fence` → `@fold`), and indents
    (`code_fence_content`, `list_item` → `@indent`). MAM has no line-comment
    syntax; HTML comments are block-style, so there is no line-comment query.
  - `highlights.scm` has capture queries for frontmatter keys/values, headings,
    code fences (fence ticks/language tag, fence body `@string`), inline code,
    mermaid blocks, section keywords, arrows, emphasis, links, list markers,
    and table separators.

  These queries are written for node types a future native tree-sitter `mam`
  grammar would emit. No tree-sitter grammar/parser is bundled in this folder,
  so the queries are not active today; Zed uses the TextMate grammar for
  highlighting.

## Files

| Path | Purpose |
|------|---------|
| `extension.json` | Zed extension manifest: id `mam`, version `2.0.0`, repository `tcp-ecosystems/MAM`, grammar and language registration |
| `grammars/mam.tmLanguage.json` | Simplified TextMate grammar (root scope `text.html.markdown.mam`, frontmatter anchored with `\A---`) |
| `grammars/grammars.json` | Scope-to-grammar metadata map |
| `languages/mam/config.scm` | Future tree-sitter language configuration queries (comments, brackets, folds, indents) |
| `languages/mam/highlights.scm` | Future tree-sitter highlight queries (fence body as `@string`) |
| `README.md` | This file |

## Install

### Option A — install as a dev extension from Zed

With Zed open, open the command palette (`Ctrl/Cmd+Shift+P`) and run
**zed: install dev extension**, then select this `desktop-extension/zed`
folder.

### Option B — link into Zed's dev extensions directory

1. Link this folder into Zed's `extensions/dev` directory:

   - **macOS / Linux**

     ```bash
     mkdir -p ~/.local/share/zed/extensions/dev
     ln -s /absolute/path/to/desktop-extension/zed ~/.local/share/zed/extensions/dev/mam
     ```

   - **Windows**

     ```powershell
     New-Item -ItemType Directory -Force -Path "$env:LOCALAPPDATA\zed\extensions\dev" | Out-Null
     New-Item -ItemType Junction -Path "$env:LOCALAPPDATA\zed\extensions\dev\mam" `
       -Target "C:\path\to\desktop-extension\zed"
     ```

2. Restart Zed.
3. Open a `.mam` or `.mam.md` file. The language selector should show **MAM**
   (scope `text.html.markdown.mam`).

This folder does not contain Rust/WASM extension code or a published Zed
extension listing; it is a manifest + grammar/query source.

## Language support

- File extensions: `.mam`, `.mam.md`
- Language name: `mam` (displayed as **MAM**)
- Grammar: TextMate JSON (`grammars/mam.tmLanguage.json`)
- Root scope: `text.html.markdown.mam`
- Highlighting: simplified TextMate grammar subset (see above)

## Notes

- `grammars/grammars.json` is present as a grammar metadata map, while
  `extension.json` directly registers `grammars/mam.tmLanguage.json`.
- If `.mam.md` opens as Markdown, select **MAM** in the language picker. Zed's
  bundled Markdown extension may otherwise claim `.md` files.
