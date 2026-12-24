# Basic MAM Examples

A complete MAM project that composes six small, production-oriented utility modules into one
deterministic system. Each module is a real, runnable MAM document with frontmatter metadata,
structured inputs and outputs, capabilities, rules, a Mermaid workflow, a stdlib-only Python
3.12+ reference implementation, tests, examples, conformance requirements, and failure guidance.

## Layout

```text
basic/
├── mam.toml
├── README.md
├── system.mam
├── system.mam.md
└── modules/
    ├── hello.mam + hello.mam.md
    ├── calculator.mam + calculator.mam.md
    ├── password-gen.mam + password-gen.mam.md
    ├── string-utils.mam + string-utils.mam.md
    ├── temperature.mam + temperature.mam.md
    └── text-transform.mam + text-transform.mam.md
```

Every `.mam` file ships with a byte-identical `.mam.md` twin.

## Modules

| File | Module ID | Capability | Focus |
|------|-----------|------------|-------|
| `hello.mam` | `hello-world` | `greet` | Validated greetings with deterministic timestamp injection |
| `calculator.mam` | `calculator` | `calculate` | Arithmetic operations with numeric validation and error results |
| `password-gen.mam` | `password-gen` | `generate` | Secure password generation and entropy-based strength assessment |
| `string-utils.mam` | `string-utils` | `manipulate` | Reversal, word counts, palindromes, truncation, email extraction |
| `temperature.mam` | `temperature` | `convert` | Celsius, Fahrenheit, and Kelvin conversion with absolute-zero checks |
| `text-transform.mam` | `text-transform` | `transform` | Case and format transforms with length accounting |

`system.mam` (`id: system`, type `system`) is the composition root. It declares a module registry
with inputs, outputs, dependencies, and the six utility modules; validates ids, capabilities,
dependencies, edges, and cycles; orders modules deterministically; and dispatches in-memory
handlers for `demo`, `inventory`, `route`, and `validate` modes through `run_system(...)`.

## Commands

From this directory, using the MAM CLI:

```text
mam validate
mam build
mam run modules/hello.mam --format json
mam run modules/calculator.mam --format json
mam run system.mam --format json
```

From a repository checkout with the CLI built locally:

```text
node ../../../cli/dist/index.js validate
node ../../../cli/dist/index.js run modules/hello.mam --format json
node ../../../cli/dist/index.js run system.mam --format json
```

## Quality Gates

- `mam validate` reports 0 errors, 0 warnings, and 0 info for every module and the project.
- Each `.mam` has a byte-identical `.mam.md` twin.
- Python fences are stdlib-only Python 3.12+, deterministic, and offline.
- Test functions under `## Tests` pass when Python blocks execute in document order.
- Frontmatter identities, capability names, dependency ids, and output contracts are preserved.

## What You Will Learn

- How to write MAM frontmatter: identity, type, runtime, tags, dependencies, and permissions.
- How to declare inputs, outputs, capabilities, rules, and a workflow for a module.
- How to embed production-grade Python with validation, diagnostics, and real tests.
- How to compose modules into a validated system with `mam.toml` and `system.mam`.
- How to pair executable `.mam` sources with byte-identical `.mam.md` twins.

## Related

- [Examples index](../README.md)
- [Agent example](../agent/README.md)
- [Advanced example](../advanced/README.md)
- [MAM specification](../../../spec/SPEC.md)
- [Repository README](../../../README.md)
