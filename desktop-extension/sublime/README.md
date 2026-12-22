# MAM for Sublime Text

Syntax highlighting and file-type detection for MAM (Machine Agent Modules)
files (`.mam` and `.mam.md`) in Sublime Text.

The syntax is a native Sublime Text YAML syntax definition with root scope
`text.html.markdown.mam`, modeled on the canonical TextMate grammar at
[`../vscode/syntaxes/mam.tmLanguage.json`](../vscode/syntaxes/mam.tmLanguage.json).

## Features

- **Root scope**: `text.html.markdown.mam`
- **File extensions** declared by the syntax: `mam.md` then `mam`
- **YAML frontmatter** anchored to the start of the file (`\A---`): fence
  punctuation, top-level keys as tags, values as unquoted strings, list
  markers, booleans (`true`, `false`, `null`, `yes`, `no`), quoted strings,
  and key/value separators. Nested YAML structure is handled lightly (this is a
  syntax highlighter, not a YAML parser).
- **Headings** `#` through `######` with marker/title scopes and inline
  emphasis/code inside titles
- **Fenced code blocks** using triple-backtick or `~~~` fences with optional
  language tag; body scoped as `markup.fenced_code.block.markdown`
- **Mermaid blocks** matched before the generic fence rule (so `mermaid`
  blocks are not shadowed): standard fence scopes
  `punctuation.definition.markdown`, `fenced_code.block.language.markdown`,
  and `markup.fenced_code.block.markdown`, with mermaid keywords
  (`graph`, `flowchart`, `sequenceDiagram`, `classDiagram`, `stateDiagram-v2`,
  `erDiagram`, `gantt`, `pie`, `mindmap`, `timeline`), edge operators, bracket
  punctuation, and inline content
- **GFM pipe tables**: `markup.table.mam`, separator rows, pipe delimiters,
  and inline content in cells
- **Lists**: unordered (`-`, `*`, `+`) and ordered (`1.`) markers
- **HTML comments** `<!-- ... -->` as block comments
- **Inline formatting**: bold, italic, inline code, Markdown links
  `[text](url)`, bare URLs, and MAM edge/pipe operators (`->`, `=>`, `|`)
- **MAM keywords**: `Purpose`, `Inputs`, `Outputs`, `Capabilities`, `Rules`,
  `Workflow`, `Dependencies`, `Permissions`, `Tests`, `Examples`, `References`,
  plus `required`, `optional`, `yes`, `no`, `true`, `false`

### Syntax contexts

`mam.sublime-syntax` defines the contexts `main`, `prototype`, `frontmatter`,
`frontmatter-body`, `heading`, `code-fence`, `mermaid`, `table`, `list`,
`comment`, and `inline`. In `main`, `mermaid` is included before `code-fence`
so the more specific mermaid rule wins.

## Files

| Path | Purpose |
|------|---------|
| `mam.sublime-syntax` | Sublime Text syntax definition (root scope `text.html.markdown.mam`, `file_extensions: [mam.md, mam]`) |
| `mam.sublime-settings` | Companion settings: `extensions` list (`mam.md`, `mam`), `color_scheme` hint (`Monokai.sublime-color-scheme`), `tab_size` 2, `trim_trailing_white_space_on_save`, `word_wrap` |
| `README.md` | This file |

## Install

### Option A — per-user (recommended)

1. In Sublime Text choose **Preferences ▸ Browse Packages…**.
2. Copy both files into `Packages/User/`:
   - `mam.sublime-syntax`
   - `mam.sublime-settings`
3. Restart Sublime Text (or use **Tools ▸ Developer ▸ Reload Syntax** after
   editing the syntax). Open a `.mam` or `.mam.md` file and confirm **MAM** is
   selected in **View ▸ Syntax**.

### Option B — as a dedicated package

1. From **Preferences ▸ Browse Packages…**, create a folder named `MAM`.
2. Copy both files into `Packages/MAM/`.
3. Restart Sublime Text.

### Option C — copy from the repository

```bash
# Windows (from desktop-extension/sublime)
copy mam.sublime-syntax "%APPDATA%\Sublime Text\Packages\User\"
copy mam.sublime-settings "%APPDATA%\Sublime Text\Packages\User\"

# macOS
cp mam.sublime-syntax mam.sublime-settings \
  "$HOME/Library/Application Support/Sublime Text/Packages/User/"
```

## Language support

- File extensions: `.mam`, `.mam.md`
- Syntax name: `MAM`
- Root scope: `text.html.markdown.mam`
- Highlighting: native Sublime `.sublime-syntax` (frontmatter, headings,
  fences, mermaid, tables, lists, comments, inline formatting, keywords)

## Troubleshooting

- **`.mam.md` opens as Markdown**: confirm both files were copied and that
  `mam.md` is listed before `mam` in the syntax's `file_extensions` and in the
  `extensions` setting (it is in both checked-in files); reload the syntax and
  restart Sublime Text.
- **No syntax selected**: verify the files are in `Packages/User/` or a
  package folder and that `MAM` is not listed in `ignored_packages`.
- **Color scheme**: `mam.sublime-settings` sets
  `"color_scheme": "Monokai.sublime-color-scheme"`; remove that key to keep
  your own theme. The scopes still work with any theme that styles
  TextMate/Markdown scopes.
