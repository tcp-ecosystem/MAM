# MAM Language Support for VS Code

First-class language support for **MAM** (Machine Agent Modules) — a System
Description Language whose reference syntax is Markdown — in `.mam` and
`.mam.md` files.

The extension (`mam-language`, version `2.0.22`, publisher
`arkhangellifejiggy`) provides syntax highlighting, snippets, CLI-backed
diagnostics, six commands, formatting, folding, outline symbols, hover, a
status bar item, and a native language icon.

## Features

- **Syntax highlighting** — root scope `text.html.markdown.mam`; YAML
  frontmatter anchored to the start of the file (`\A---`),
  `punctuation.definition.frontmatter.mam`, structured keys such as `runtime`,
  `permissions`, `capabilities`, `dependencies`, `tags`, `inputs`, `outputs`,
  `imports`, `exports`, `workflow`, `memory`, `prompts`, `plugins`,
  `environment`, module type keywords, booleans, numbers, strings, comments;
  Markdown headings, blockquotes, tables, lists, images, links, bold, italic,
  strikethrough, inline code, and HTML comments; dedicated `#keywords` and
  `#operators` patterns for MAM section keywords and `->` / `=>` workflow
  edges.
- **Fenced code blocks** — fence scopes mirror Markdown
  (`punctuation.definition.markdown`, `fenced_code.block.language.markdown`,
  `markup.fenced_code.block.markdown`) and embedded languages are delegated to
  their grammars: `mermaid`, `python`, `yaml`, `json`, `javascript`,
  `typescript`, `shellscript`, `powershell`, `toml`, `sql`, `html`, `css`,
  `diff`, `markdown`, `plaintext`.
- **Language configuration** — `<!-- -->` block comments, brackets and
  auto-closing pairs for `[]`, `()`, backticks, `**`, and `*`, surrounding
  pairs, `<!-- #region ... -->` / `<!-- #endregion -->` folding markers,
  on-enter rules for lists, task lists, tables, headings, code fences, and
  blockquotes, and Markdown-like indentation rules. Section/code folding is
  provided by the extension's `FoldingRangeProvider` (see below).
- **Snippets** — 18 snippets in `snippets/mam.code-snippets`: full module
  scaffolds (`mam-module`, `mam-agent`, `mam-tool`, `mam-memory`,
  `mam-workflow`, `mam-team`, `mam-policy`, `mam-system`) and section snippets
  (`mam-purpose`, `mam-inputs`, `mam-outputs`, `mam-capabilities`, `mam-rules`,
  `mam-workflow-section`, `mam-python`, `mam-tests`, `mam-examples`,
  `mam-references`).
- **Diagnostics** — validates on open and on save (when `mam.validateOnSave` is
  enabled), debounced 400 ms, by running `mam validate <file> --format json`
  and mapping diagnostics into the Problems panel with severity and rule id.
  Falls back to lightweight structural checks (frontmatter `---` and
  `## Purpose`) when the CLI is unavailable or the document is not a file on
  disk.
- **Commands** — validate, run, build, compile, create a module, and run the
  project through the MAM CLI (see [Commands](#commands)).
- **Formatting** — trims trailing whitespace, normalizes the opening/closing
  frontmatter `---` delimiters at the top of the file to column 0 (other `---`
  lines in the body are left alone), and enforces a single trailing newline.
- **Folding** - triple-backtick and `~~~` fence, heading, and frontmatter folding is
  provided by `MamFoldingProvider` (`FoldingRangeProvider`); headings inside
  fenced code are ignored and unclosed fences fold to the end of the document.
  `language-configuration.json` additionally configures optional comment-based
  `<!-- #region ... -->` / `<!-- #endregion -->` folding markers.
- **Outline / symbols** — `#` is a module symbol, `##` a namespace, `###` a
  class, and deeper headings are methods; headings inside fenced code blocks
  are skipped.
- **Hover** — shows the heading and its first paragraph for headings outside
  fenced code, and metadata help for frontmatter keys.
- **Status bar** — a `MAM` item while editing a MAM document; clicking it runs
  validate. Controlled by `mam.showStatusBar`.
- **File associations and language icon** — contributes default file/editor
  associations (see [Configuration defaults](#configuration-defaults)) and a
  native language icon (`icons/mam-light.svg` / `icons/mam-dark.svg`) on the
  `mam` language entry. The badge appears next to the user's normal file icons
  on `.mam` / `.mam.md` files.

## Requirements

- VS Code `^1.85.0`.
- The MAM CLI (`@mam/cli`, command `mam`) on your `PATH` for full diagnostics
  and all commands. If the CLI is missing, validation degrades to the two
  structural checks above and CLI commands show a warning.
- If the workspace contains a built CLI at `<workspace>/cli/dist/index.js`
  (searched up to four parent directories), the extension uses `node` with
  that workspace build instead of `mam.cliPath`.

## Install

### From a built VSIX in this folder

The latest checked-in package is `mam-language-2.0.22.vsix` (older `2.0.0`
through `2.0.21` packages are also present). The extension version is
`2.0.22` in `package.json`:

```bash
code --install-extension desktop-extension/vscode/mam-language-2.0.22.vsix
```

### From source

Open `desktop-extension/vscode/` in VS Code and press `F5` to launch the
Extension Development Host, or package it:

```bash
cd desktop-extension/vscode
npm install
npm run build          # tsc -p .
npm run package        # vsce package
# or: npx vsce package
code --install-extension mam-language-2.0.22.vsix
```

### Published listings

The repository root README links the extension on the
[VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=ArkhAngelLifeJiggy.mam-language)
and [Open VSX](https://open-vsx.org/extension/arkhangellifejiggy/mam-language)
(Cursor, Windsurf, VSCodium).

## Commands

Each command is contributed with category `MAM` and an unprefixed title (for
example `Validate Module`), so VS Code displays it as `MAM: Validate Module` in
the Command Palette and menus.

| Command | ID | Behavior |
|---------|----|----------|
| MAM: Validate Module | `mam.validate` | Validates the active MAM document with `mam validate <file> --format json`; writes results to the **MAM** output channel and updates the Problems panel; warns and runs the structural fallback if the CLI is unavailable |
| MAM: Run Module | `mam.run` | Runs the active module with `mam run <file> --format json`; writes success, time, memory, warnings, errors, and JSON output to the **MAM** output channel |
| MAM: Build Project | `mam.build` | Runs `mam build` in the first workspace folder (requires an open workspace) |
| MAM: Compile Module | `mam.compile` | Prompts for a target (`python`, `javascript`, `go`, `rust`; defaults to `mam.defaultTarget`) and runs `mam compile <file> -t <target>` |
| MAM: New Module | `mam.newModule` | Prompts for a module type and name, runs `mam new <type> <name> -d <workspace>`, and opens the first created file. Types offered: `module`, `agent`, `tool`, `memory`, `workflow`, `team`, `policy`, `system`, `service`, `component`, `resource`, `plugin`, `api` |
| MAM: Run Project | `mam.runProject` | Runs the project entry with `mam run --format json` in the first workspace folder |

`mam.validate` and `mam.run` appear in the editor title bar and editor context
menu for MAM files; `mam.compile` appears in the editor context menu. Validate,
run, and compile appear in the Command Palette while a MAM editor is active.

## Keybindings

| Key | Command |
|-----|---------|
| `Ctrl+Alt+V` | MAM: Validate Module |
| `Ctrl+Alt+R` | MAM: Run Module |

Both bindings apply when `editorLangId == mam`.

## Configuration

| Setting | Default | Description |
|---------|---------|-------------|
| `mam.cliPath` | `mam` | Path to the MAM CLI binary (expects `@mam/cli` on `PATH`). Ignored when a workspace build at `cli/dist/index.js` is found. |
| `mam.validateOnSave` | `true` | Run `mam validate` automatically when a `.mam`/`.mam.md` file is saved. Validation on open is always performed. |
| `mam.defaultTarget` | `python` | Default compile target: `python`, `javascript`, `go`, or `rust`. |
| `mam.showStatusBar` | `true` | Show the MAM status bar item while editing a MAM document. |

## Configuration defaults

The extension contributes these defaults in `package.json`:

| Default | Value |
|---------|-------|
| `files.associations` | `*.mam.md` → `mam` |
| `workbench.editorAssociations` | `*.mam` → `default`, `*.mam.md` → `default` |

The language contribution registers id `mam` with aliases `MAM`/`mam` and
extensions `.mam` and `.mam.md`, using `language-configuration.json`. Its
`icon` field points to `./icons/mam-light.svg` (light) and
`./icons/mam-dark.svg` (dark); this uses VS Code's
`contributes.languages[].icon` support (VS Code 1.151+), so the MAM badge
appears alongside the user's current file icons. The extension listing icon is
`icons/extension-icon.png`.

The extension activates on `onLanguage:mam`, on `onStartupFinished`, and
explicitly on `onCommand:mam.validate`, `onCommand:mam.run`,
`onCommand:mam.build`, `onCommand:mam.compile`, `onCommand:mam.newModule`, and
`onCommand:mam.runProject`.

## Grammar and scopes

- Grammar file: `syntaxes/mam.tmLanguage.json`
- Root scope: `text.html.markdown.mam`
- File types: `mam`, `mam.md`
- Frontmatter delimiters: `punctuation.definition.frontmatter.mam` (the
  frontmatter block is anchored to the first line with `\A---`)
- Fenced blocks: `punctuation.definition.markdown`,
  `fenced_code.block.language.markdown`, `markup.fenced_code.block.markdown`
- Embedded languages declared in `package.json` (keyed by
  `meta.embedded.block.*` content scopes): `meta.embedded.block.mermaid` →
  `mermaid`, `meta.embedded.block.python` → `python`,
  `meta.embedded.block.yaml` → `yaml`, `meta.embedded.block.json` → `json`,
  `meta.embedded.block.javascript` → `javascript`,
  `meta.embedded.block.typescript` → `typescript`,
  `meta.embedded.block.shell` → `shellscript`,
  `meta.embedded.block.powershell` → `powershell`,
  `meta.embedded.block.toml` → `toml`, `meta.embedded.block.sql` → `sql`,
  `meta.embedded.block.html` → `html`, `meta.embedded.block.css` → `css`,
  `meta.embedded.block.diff` → `diff`,
  `meta.embedded.block.markdown` → `markdown`,
  `meta.embedded.block.plaintext` → `plaintext`.

## Files

| Path | Purpose |
|------|---------|
| `package.json` | Extension manifest: contributes languages (with native icon), grammar, snippets, commands, menus, keybindings, configuration, and defaults |
| `language-configuration.json` | Comments, brackets, auto-closing/surrounding pairs, optional `<!-- #region ... -->`/`<!-- #endregion -->` folding markers, on-enter and indentation rules |
| `syntaxes/mam.tmLanguage.json` | Full TextMate grammar (root scope `text.html.markdown.mam`) |
| `snippets/mam.code-snippets` | 18 module and section snippets |
| `src/extension.ts` | Activation, commands, status bar, diagnostics wiring, providers |
| `src/cli.ts` | `CliService`: spawns the `mam` CLI for validate/run/build/compile/new/run project |
| `src/diagnostics.ts` | `MamDiagnostics`: debounced Problems-panel integration and structural fallback |
| `src/providers.ts` | Formatting, folding, document symbols, and hover providers |
| `out/` | Compiled JavaScript for `src/` (extension entry `out/extension.js`) |
| `icons/mam-dark.svg`, `icons/mam-light.svg` | Native language icon for `.mam`/`.mam.md` files (dark/light themes) |
| `icons/extension-icon.png` | Extension listing icon |
| `mam-language-2.0.*.vsix` | Built extension packages; latest is `mam-language-2.0.22.vsix` |
| `LICENSE` | MIT license |
| `tsconfig.json`, `.vscodeignore`, `package-lock.json` | Build/packaging metadata |

## Development

```bash
npm run build    # compile TypeScript with tsc -p .
npm run package  # package with vsce
```

## Notes

- `mam.validate` and `mam.run` require an active `.mam`/`.mam.md` editor;
  `mam.compile` also requires an active MAM editor. `mam.build`,
  `mam.newModule`, and `mam.runProject` require an open workspace folder.
- The compile quick pick offers four targets (`python`, `javascript`, `go`,
  `rust`) and `mam.newModule` offers the 13 types listed above, even though the
  CLI supports more targets and module types.
- `package-lock.json` is in sync with `package.json` at version `2.0.22`.
