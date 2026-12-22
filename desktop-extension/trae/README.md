# MAM for Trae

MAM (Machine Agent Modules) support for [Trae](https://www.trae.ai): use the
MAM VS Code extension for syntax highlighting and commands, plus the rule file
in this folder to teach Trae's AI assistant the MAM format and CLI workflow.

Trae is a VS Code-based editor, so it can install the MAM VS Code extension
from `../vscode/` (or from the marketplace/Open VSX listings linked from the
repository root README).

## Files

| Path | Purpose |
|------|---------|
| `README.md` | This file |
| `rules/mam.md` | Trae rules file describing MAM frontmatter, sections, capabilities format, and CLI workflow |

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
In Trae's Extensions panel, search for **MAM - Machine Agent Modules** and
install it.

### Option B — install the local VSIX

```bash
trae --install-extension ../vscode/mam-language-2.0.22.vsix
```

Or use the Extensions panel's *Install from VSIX...* action.

### Option C — develop locally

Open `../vscode/` in VS Code/Trae, press `F5` to launch the Extension
Development Host, or package the extension with `vsce` as described in
`../vscode/README.md`.

## Use the Trae rule

Copy `rules/mam.md` into your Trae workspace rules location (or reference it
in your prompt). It describes:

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
