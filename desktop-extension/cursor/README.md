# MAM for Cursor

MAM (Machine Agent Modules) support for [Cursor](https://cursor.com): use the
MAM VS Code extension for syntax highlighting and commands, plus the Cursor
rule file in this folder to teach Cursor's AI assistant the MAM format and CLI
workflow.

Cursor is a VS Code fork, so it can install the MAM VS Code extension from
`../vscode/` (or from the marketplace/Open VSX listings linked from the
repository root README).

## Files

| Path | Purpose |
|------|---------|
| `README.md` | This file |
| `.cursor/rules/mam.mdc` | Cursor rule (`alwaysApply: true`) describing MAM frontmatter, sections, capabilities format, and CLI workflow |

This folder does **not** contain a grammar or extension manifest; highlighting
comes from the VS Code extension in [`../vscode/`](../vscode/).

## Install the language support

The VS Code extension in `../vscode/` (publisher `arkhangellifejiggy`, name
`mam-language`, version `2.0.22`) has its latest checked-in built package at
`../vscode/mam-language-2.0.22.vsix`.

### Option A — install from the VS Code Marketplace or Open VSX

The repository root README links the extension on the
[VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=ArkhAngelLifeJiggy.mam-language)
and [Open VSX](https://open-vsx.org/extension/arkhangellifejiggy/mam-language).
In Cursor's Extensions panel, search for **MAM - Machine Agent Modules** and
install it.

### Option B — install the local VSIX

```bash
cursor --install-extension ../vscode/mam-language-2.0.22.vsix
```

Or use the Extensions panel's *Install from VSIX...* action.

### Option C — develop locally

Open `../vscode/` in VS Code or Cursor, press `F5` to launch the Extension
Development Host, or package the extension with `vsce` as described in
`../vscode/README.md`.

## Use the Cursor rule

Copy `.cursor/rules/mam.mdc` into your project's `.cursor/rules/` directory
(or keep the MAM repository open as the workspace). The rule applies
automatically and covers:

- `.mam` / `.mam.md` file structure, YAML frontmatter fields, and section
  layout (`Purpose`, `Inputs`, `Outputs`, `Capabilities`, `Rules`, `Workflow`,
  `Python`, `Tests`, `Examples`, `References`, ...)
- the capability sub-section format
- CLI workflow: `mam init`, `mam new`, `mam validate`, `mam build`, `mam run`,
  and `mam test`

## Usage

With the extension installed, `.mam` and `.mam.md` files use the MAM grammar
(root scope `text.html.markdown.mam`) and the six MAM commands, diagnostics,
snippets, formatting, folding, outline, hover, and native language icon. See
[`../vscode/README.md`](../vscode/README.md) for the command, setting, and
keybinding reference.

The MAM CLI (`mam`) must be available on `PATH` for diagnostics and commands;
build it from the repository root with `pnpm install && pnpm build` or install
it in your environment.
