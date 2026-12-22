# MAM for Jupyter

MAM (Machine Agent Modules) support for
[JupyterLab](https://jupyterlab.readthedocs.io/), consisting of two parts:

| Component | Folder | What it does |
|-----------|--------|--------------|
| **Lab extension** | `.` (`src/index.ts`) | Registers `.mam` / `.mam.md` file types, a line-based CodeMirror `mam` mode, a `text/x-mam` MIME renderer, and the `mam:openModule` command |
| **Kernel** | `kernel/` | A minimal `ipykernel`-based Jupyter kernel that writes each cell to a temporary `.mam` file and runs `mam run <file> --format json` |

The canonical TextMate grammar is
[`../vscode/syntaxes/mam.tmLanguage.json`](../vscode/syntaxes/mam.tmLanguage.json)
with root scope `text.html.markdown.mam`. The JupyterLab extension implements a
lighter line-based CodeMirror tokenizer inspired by that grammar; it does not
load the TextMate grammar directly.

## Features

### JupyterLab extension (`src/index.ts`)

- Plugin id `mam-jupyterlab:plugin`, `autoStart: true`, with optional
  `IEditorLanguageRegistry` and `IRenderMimeRegistry` dependencies.
- Registers two document file types (display name **MAM Module**, MIME type
  `text/x-mam`, `fileFormat: 'text'`) for `.mam` and `.mam.md`.
- Registers a language/mode named `mam` in JupyterLab 4's
  `EditorLanguageRegistry` (`mime: text/x-mam`,
  `extensions: ['mam', 'mam.md']`, filename `/\.mam(?:\.md)?$/i`) using
  `EditorLanguageRegistry.legacy(...)` with a line-based stream parser. It
  emits standard CodeMirror tags:
  - `meta` for the frontmatter `---` delimiter and code-fence lines
  - `property` for lines inside frontmatter (frontmatter only starts when the
    first line is `---`)
  - `string` for code-block content and inline backtick spans
  - `header` for ATX headings `#` through `######` followed by whitespace
  - `comment` for HTML comment lines
  - `keyword` for MAM section keywords/flags and `operator` for `->`, `=>`, `|`
- Registers a safe renderer factory for `text/x-mam` that delegates to
  JupyterLab's `text/markdown` renderer factory.
- Adds the command `mam:openModule` (*Open MAM Module*) which opens a supplied
  `path` through `docmanager:open`.
- `schema/plugin.json` declares one setting, `highlightFrontmatter` (boolean,
  default `true`). The current plugin code does not read or apply this setting.

### Kernel (`kernel/`)

See [`kernel/README.md`](kernel/README.md) for full details. In short, each
cell is written to a temporary `.mam` file and executed with
`mam run <file> --format json` (120 s timeout). JSON `result` values are emitted
as `application/json`, `summary` or non-JSON stdout is streamed as stdout,
stderr is streamed as stderr, CLI errors (not found, timeout, other OS errors)
are reported, and failures raise `MamRunError`.

## Requirements

- Node.js 18+ and `jlpm` (or npm/yarn) for the Lab extension
- JupyterLab 4 (`@jupyterlab/*` `^4.0.0` dependencies)
- Python 3.8+ and `ipykernel` (`kernel/requirements.txt` specifies
  `ipykernel>=6.0`) for the kernel
- The MAM CLI (`mam`) on `PATH` for the kernel and for CLI workflows; build it
  from the repository root with `pnpm install && pnpm build`

## Install the Lab extension

The checkout does not include `lib/` or a built `mam_jupyterlab/labextension/`
directory, so build first:

```bash
cd desktop-extension/jupyter
jlpm install
jlpm build                     # tsc -> lib/, then jupyter labextension build .
jupyter labextension develop . --overwrite
```

`jlpm build` runs `jlpm build:lib` (`tsc`) followed by
`jlpm build:labextension` (`jupyter labextension build .`). `jlpm run watch`
runs `jupyter labextension watch .`; `jlpm run clean` uses `rimraf` to remove
`lib`, `mam_jupyterlab/labextension`, and `tsconfig.tsbuildinfo`.

Restart JupyterLab. Opening a `.mam` or `.mam.md` file now uses the MAM file
type and CodeMirror mode.

## Install the kernel

From `desktop-extension/jupyter`:

```bash
jupyter kernelspec install kernel/ --user
```

Verify with `jupyter kernelspec list` (expect a `mam` kernelspec), then select
the **MAM** kernel in a notebook. The `mam` CLI must be on `PATH`, or set
`MAM_KERNEL_CLI` to a custom CLI path.

## Files

| Path | Purpose |
|------|---------|
| `package.json` | JupyterLab extension manifest (`mam-jupyterlab` v2.0.0), dependencies, build scripts (`build`, `build:lib`, `build:labextension`, `clean`, `watch`) |
| `tsconfig.json` | TypeScript config (`src/` → `lib/`) |
| `src/index.ts` | Extension entry: CodeMirror language/mode, file types, MIME renderer, `mam:openModule` command |
| `schema/plugin.json` | Settings schema (`highlightFrontmatter`) |
| `kernel/kernel.json` | Jupyter kernelspec (`display_name: MAM`, `language: mam`, MIME `text/x-mam`, `python {resource_dir}/kernel.py`) |
| `kernel/kernel.py` | `ipykernel` kernel implementation |
| `kernel/requirements.txt` | `ipykernel>=6.0` |
| `kernel/README.md` | Kernel-specific guide |
| `README.md` | This file |

## Language support

- File extensions: `.mam`, `.mam.md`
- MIME type: `text/x-mam`
- CodeMirror mode: `mam` (via `EditorLanguageRegistry.legacy`)
- Highlighting: line-based stream parser with standard CodeMirror tags
  (`meta`, `property`, `string`, `header`, `comment`, `keyword`, `operator`)
- Canonical TextMate scope for comparison: `text.html.markdown.mam`
