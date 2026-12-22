# MAM Jupyter Kernel

A minimal Jupyter kernel for MAM (Machine Agent Modules). On each
`execute_request`, `kernel.py` writes the cell source to a temporary `.mam`
file and runs:

```bash
mam run <temp-file> --format json
```

The CLI output is then turned into Jupyter execution results or an error.

## Files

| Path | Purpose |
|------|---------|
| `kernel.json` | Kernelspec: `argv` `python {resource_dir}/kernel.py -f {connection_file}`, `display_name: MAM`, `language: mam`, `interrupt_mode: message`, `codemirror_mode` name `mam` / MIME `text/x-mam`, env `MAM_KERNEL_CLI=mam` |
| `kernel.py` | `ipykernel`-based `MamKernel` (`implementation: mam_kernel`, version `2.0.0`), launched via `IPKernelApp.instance(kernel_class=MamKernel, connection_file=...)` |
| `requirements.txt` | `ipykernel>=6.0` |
| `README.md` | This file |

## Behavior

- Empty/whitespace-only cells return `status: ok` without running the CLI.
- Non-empty cells are written to a temporary `.mam` file, run with
  `mam run <file> --format json` using the CLI from `MAM_KERNEL_CLI` (default
  `mam`, or `shutil.which("mam")`), with a 120 s timeout. Execution is
  serialized with a lock.
- CLI launch failures are captured explicitly:
  - timeout: `error: "mam run timed out after 120s"` (`returncode: null`)
  - missing/non-executable CLI (`FileNotFoundError`):
    `error: "mam CLI not found or not executable: <cli>"` (`returncode: 127`)
  - other `OSError`:
    `error: "failed to run mam CLI (<cli>): <exc>"` (`returncode: 1`)
- If stdout is a JSON object:
  - a non-null `result` field is sent as an `execute_result` with
    `application/json` data
  - a non-empty `summary` field is sent as an stdout stream
- If stdout is not JSON, stdout is streamed as stdout; stderr is streamed as
  stderr. When stderr is empty and the run failed with an explicit `error`, the
  error text is streamed to stderr.
- A non-zero CLI exit returns `status: error` with `ename: MamRunError` and
  `evalue`/`traceback` taken from the explicit `error`, stderr, stdout, or
  `mam run failed` (in that order).
- `do_shutdown` returns `status: ok`.
- Language metadata: name `mam`, MIME `text/x-mam`, extension `.mam`,
  CodeMirror mode `mam`, Pygments lexer `markdown`.

## Requirements

- Python 3.8+
- `ipykernel>=6.0` (`pip install -r requirements.txt` or `pip install ipykernel`)
- The MAM CLI (`mam`) on `PATH`, or `MAM_KERNEL_CLI` set to a custom CLI path.
  Build the CLI from the repository root with `pnpm install && pnpm build`.

## Install

From `desktop-extension/jupyter` (the parent of `kernel/`):

```bash
jupyter kernelspec install kernel/ --user
```

Or, from this `kernel/` directory:

```bash
jupyter kernelspec install . --user
```

Verify:

```bash
jupyter kernelspec list
# shows a "mam" kernelspec
```

Then start JupyterLab, create a notebook, and select the **MAM** kernel.

`kernel.json` launches the kernel as `python {resource_dir}/kernel.py -f
{connection_file}`, so the script path resolves from the installed kernelspec
directory.

## Language support

- File extensions: `.mam`, `.mam.md`
- Kernel language: `mam` (display name **MAM**), MIME type `text/x-mam`
- Canonical MAM TextMate scope used by the editor extensions:
  `text.html.markdown.mam`
- Cell execution: `mam run <temp-file> --format json`

## Testing

```bash
jupyter kernelspec install . --user
jupyter console --kernel mam
```

Uninstall when no longer needed:

```bash
jupyter kernelspec uninstall mam
```
