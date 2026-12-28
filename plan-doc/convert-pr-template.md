# Convert-to-MAM PR template

Use this body when proposing a sidecar MAM module to an existing public
repository. Keep the original files untouched unless the maintainer explicitly
asks for a migration.

---

## Summary

Adds a **sidecar MAM module** for `<source-file>` so the workflow can be
validated and run with the MAM CLI while keeping the original Markdown as the
source material.

- Source file: `<path-or-URL>`
- Converted module: `<path-to-.mam>`
- Twin: `<path-to.mam.md>` (byte-identical)
- Conversion command: `mam convert <source-file> -o <output.mam>`

## Why

- Preserves the existing Markdown; this is an optional, reversible addition.
- Makes inputs, outputs, rules, and examples explicit.
- Adds deterministic validation and a runnable contract for contributors.
- No generated implementation or runtime dependency is required when the
  module is documentation-only.

## Validation

```text
$ mam validate <path-to-.mam>
PASS <path-to-.mam> — 0 errors, 0 warnings, 0 info
```

```text
$ mam run <path-to-.mam> --format json
# attach the actual result when the module has executable blocks
```

## Files changed

| File | Purpose |
|------|---------|
| `<path-to-.mam>` | Canonical MAM sidecar |
| `<path-to-.mam.md>` | Byte-identical Markdown twin |
| `README.md` (optional) | Link or usage note |

## Compatibility

- Existing files changed: **none** (or list them).
- Runtime required for local validation: MAM CLI plus the runtimes used by any
  executable blocks.
- If executable host-language implementations are declared under
  `implementations:`, list their files and required runtimes here.

## Checklist

- [ ] I did not replace or rewrite the existing source files.
- [ ] The `.mam` and `.mam.md` files are byte-identical.
- [ ] `mam validate` reports zero errors, warnings, and info.
- [ ] If executable code is included, I ran it and attached the result.
- [ ] I checked the repository license and contribution policy.
- [ ] I credited or attributed the original source as required.

## Feedback

If MAM is not a fit for this repository, that is useful feedback too. Please
reply with the validation or conversion issue you hit, and I will record it in
the public MAM feedback log.
