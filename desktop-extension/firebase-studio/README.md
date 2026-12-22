# MAM Language Support — Firebase Studio

[Firebase Studio](https://firebase.google.com/docs/studio) is Google's
cloud, browser-based IDE built on Code OSS (the open-source core of Visual
Studio Code). MAM (Machine Agent Modules) language support comes from the MAM
VS Code extension in [`../vscode/`](../vscode/) — same TextMate grammar
(`text.html.markdown.mam`), commands, and diagnostics.

This folder only provides workspace installation metadata and this guide.

## Files

| Path | Purpose |
|------|---------|
| `README.md` | This guide |
| `.idx/install.json` | Workspace extension install manifest with an `extensions` array |

Current `.idx/install.json` content:

```json
{
  "extensions": [
    {
      "openVsxId": "arkhangellifejiggy.mam-language",
      "vscodeMarketplaceId": "arkhangellifejiggy.mam-language"
    }
  ]
}
```

The manifest matches the extension publisher/name in `../vscode/package.json`
(`arkhangellifejiggy.mam-language`, version `2.0.22`). The root README links
the Open VSX listing as
`https://open-vsx.org/extension/arkhangellifejiggy/mam-language`.

## Install the language support

Firebase Studio is a VS Code-based environment and installs extensions from
[Open VSX](https://open-vsx.org/) or from a `.vsix`.

1. **Workspace manifest.** Copy `.idx/install.json` into your Firebase Studio
   project's `.idx/` directory so the workspace installs the MAM extension
   (`arkhangellifejiggy.mam-language`).
2. **Extensions panel.** Open the Extensions panel in the workspace, search
   for **MAM - Machine Agent Modules**, and install it from Open VSX.
3. **Side-load a `.vsix`.** The latest built package in `../vscode/` is
   `mam-language-2.0.22.vsix`. Install it from the Extensions panel
   (`...` → *Install from VSIX...*) or, if the `code` CLI is available in the
   workspace terminal:

   ```bash
   code --install-extension ../vscode/mam-language-2.0.22.vsix
   ```

If your Firebase Studio workspace uses `.idx/dev.nix`, add the extension ID to
`idx.extensions` there yourself; this folder does not ship a `dev.nix`.

## Using the MAM CLI

The extension's diagnostics and commands call the `mam` CLI on `PATH`
(`mam validate`, `mam run`, `mam build`, `mam compile`, `mam new`). Build it
from the repository root in the workspace terminal:

```bash
pnpm install
pnpm build
```

Then run the usual commands:

```bash
mam validate                      # validate the project
mam validate path/to/module.mam   # validate one module
mam run                           # run the project entry natively
mam run path/to/module.mam        # run a module
```

See [`../vscode/README.md`](../vscode/README.md) for commands, settings, and
keybindings. The grammar root scope is `text.html.markdown.mam`.
