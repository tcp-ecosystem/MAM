# MAM Desktop Extensions

Editor and IDE support for **MAM** (Machine Agent Modules), a System Description
Language whose reference syntax is Markdown. MAM modules use the `.mam`
(canonical) and `.mam.md` (source twin) extensions.

The canonical TextMate grammar and full language extension live in
[`vscode/`](vscode/). Other editors either reuse that extension, ship a native
syntax file, or provide a scaffold/rule pack.

## Editor index

| Editor | Folder | What is in the folder | Status |
|--------|--------|-----------------------|--------|
| Visual Studio Code | [`vscode/`](vscode/) | Full extension (see `vscode/package.json` for version): TextMate grammar, language configuration, snippets, six commands, diagnostics, providers, native language icon, built VSIXs | Source of truth; published listings linked from the root README |
| Cursor | [`cursor/`](cursor/) | `.cursor/rules/mam.mdc` AI rules; reuses the VS Code extension | Rule pack |
| Windsurf | [`windsurf/`](windsurf/) | `.windsurfrules` AI rules; reuses the VS Code extension | Rule pack |
| Trae | [`trae/`](trae/) | `rules/mam.md` AI rules; reuses the VS Code extension | Rule pack |
| Firebase Studio | [`firebase-studio/`](firebase-studio/) | `.idx/install.json` workspace extension manifest; reuses the VS Code extension | Workspace config |
| JetBrains (IntelliJ Platform) | [`jetbrains/`](jetbrains/) | Gradle plugin scaffold with Java sources: file type, line-based lexer/highlighter, color settings page, `mam validate` annotator | Source scaffold |
| Eclipse | [`eclipse/`](eclipse/) | Tycho/OSGi plugin scaffold: content type, editor with partitions/colors, builder/nature/marker for `mam validate` | Source scaffold |
| Vim | [`vim/`](vim/) | `ftdetect/mam.vim` and native `syntax/mam.vim` | Source plugin |
| Neovim | [`neovim/`](neovim/) | `ftdetect/mam.lua`, `syntax/mam.vim`, and `plugin/mam.lua` (`:MamValidate`, buffer options, frontmatter folding) | Source plugin |
| Emacs | [`emacs/`](emacs/) | `mam-mode.el` major mode with font-lock, outline/imenu support, and `mam-validate` | Source package |
| Sublime Text | [`sublime/`](sublime/) | `mam.sublime-syntax` and `mam.sublime-settings` | Source package |
| Zed | [`zed/`](zed/) | `extension.json`, TextMate grammar + grammar map, tree-sitter query files (future-facing) | Source extension scaffold |
| Visual Studio (full IDE) | [`visualstudio/`](visualstudio/) | Simplified TextMate grammar, valid VSIX `PackageManifest`, `languages.pkgdef`, `mam-language-configuration.json`, and `textmate-grammar-registration.md` | Source extension package |
| JupyterLab / Jupyter | [`jupyter/`](jupyter/) | JupyterLab extension source (file types, CodeMirror mode, MIME renderer, command) and `kernel/` MAM kernel | Source packages |

## Grammar and scope

- Canonical grammar: [`vscode/syntaxes/mam.tmLanguage.json`](vscode/syntaxes/mam.tmLanguage.json)
  with root scope **`text.html.markdown.mam`**.
- VS Code, Sublime Text, Visual Studio, and Zed use the root scope
  `text.html.markdown.mam`. Visual Studio and Zed ship the same simplified
  TextMate grammar; it is **not** the full VS Code grammar.
- Vim, Neovim, and Emacs provide native syntax highlighting equivalents.
- Eclipse, JetBrains, and Jupyter provide lighter native or line-based
  highlighting and do not consume the TextMate grammar directly.
- Fenced code blocks in the VS Code grammar mirror Markdown scopes
  (`punctuation.definition.markdown`, `fenced_code.block.language.markdown`,
  `markup.fenced_code.block.markdown`) and delegate embedded languages
  (`yaml`, `python`, `mermaid`, `json`, `javascript`, `typescript`, `shellscript`,
  `powershell`, `toml`, `sql`, `html`, `css`, `diff`, `markdown`, `plaintext`).

## Install from source

```bash
# Build the MAM CLI/runtime first (from the repository root)
pnpm install
pnpm build
```

Then follow the per-editor `README.md` in each folder. Only the VS Code
extension has built `.vsix` artifacts checked into this tree; the other folders
are source/scaffolds/rules for local installation and are not marketplace
packages in this repository.
