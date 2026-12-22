# MAM Language Support — Visual Studio (full IDE)

MAM (Machine Agent Modules) language support assets for the full Visual Studio
IDE on Windows: a standalone TextMate grammar (`*.mam` and `*.mam.md`), a valid
VSIX `PackageManifest`, a `.pkgdef` registration file, a language configuration
file, and a registration reference note.

Visual Studio colorizes files through **TextMate grammars**. This folder ships
a simplified standalone grammar with root scope `text.html.markdown.mam` and
file types `mam` and `mam.md`. It is **not** a byte-identical copy of the full
VS Code grammar in `../vscode/syntaxes/mam.tmLanguage.json` (it is much smaller
and covers a subset of scopes; the Zed grammar uses the same simplified
content).

## Features

- **TextMate grammar** (`syntaxes/mam.tmLanguage.json`):
  - YAML frontmatter anchored to the start of the file (`\A---` ... `---`):
    fence punctuation, `key: value` pairs (key as tag, value as unquoted
    string)
  - ATX headings `#` through `####+`
  - bold, italic, inline code, Markdown links, lists, and single-line HTML
    comments `<!-- ... -->`
  - fenced code blocks (triple-backtick fences with optional language tag);
    inside code blocks only `->` / `=>` edge operators are highlighted
  - MAM section keywords (`Purpose`, `Inputs`, `Outputs`, `Capabilities`,
    `Rules`, `Workflow`, `Dependencies`, `Permissions`, `Tests`, `Examples`,
    `References`), flags (`required`, `optional`, `yes`, `no`, `true`,
    `false`), and operators (`->`, `=>`, `|`)
  - Root scope: `text.html.markdown.mam`
- **VSIX `PackageManifest`** (`MAM.vsixmanifest`): identity `MAMLanguage`,
  version `2.0.0`, publisher `tcp-ecosystem`, display name `MAM Language`,
  `MoreInfo` `https://github.com/tcp-ecosystems/MAM`, tags
  `mam, markdown, language`; targets `Microsoft.VisualStudio.Community`
  `[17.0,18.0)` with the `.NET Framework` dependency and Visual Studio core
  editor prerequisite. Declares `languages.pkgdef` as a
  `Microsoft.VisualStudio.VsPackage` asset.
- **Registration file** (`languages.pkgdef`):
  - registers the TextMate grammar repository:
    `[$RootKey$\TextMate\Repositories]` → `"MAM"="$PackageFolder$\syntaxes"`
  - associates `.mam` and `.mam.md` with the Markdown file icon in Solution
    Explorer (`[$RootKey$\ShellFileAssociations]`)
  - maps `text.html.markdown.mam` to
    `$PackageFolder$\mam-language-configuration.json` under
    `[$RootKey$\TextMate\LanguageConfiguration\GrammarMapping]`
- **Language configuration** (`mam-language-configuration.json`): block
  comments `<!-- -->`, brackets and auto-closing/surrounding pairs (`[]`,
  `()`, backticks, `**`, `*`), `<!-- #region ... -->` / `<!-- #endregion -->`
  folding markers, on-enter rules for lists, task lists, tables, headings,
  code fences, and blockquotes, and indentation rules.
- **Registration reference** (`textmate-grammar-registration.md`): explains
  grammar repository registration via `.pkgdef`, file associations, language
  configuration mapping for VS 2022+, and the built-in Starterkit location.

### Scope of the grammar

The grammar does not implement tables, blockquotes, strikethrough, images,
mermaid-specific scopes, or embedded-language delegation.

## Install

### Path A — build a VSIX in a Visual Studio extension project

1. Install the **Visual Studio extension development** workload (via the
   Visual Studio Installer) and the Visual Studio SDK.
2. Create a new **VSIX Project** (*File > New > Project*, search `vsix`).
3. Use `MAM.vsixmanifest` as the project's `source.extension.vsixmanifest`
   (packaged inside the `.vsix` as `extension.vsixmanifest`).
4. Include the grammar and language configuration in the VSIX so the
   `$PackageFolder$` paths in `languages.pkgdef` resolve:
   - `syntaxes/mam.tmLanguage.json` → packaged as `syntaxes\mam.tmLanguage.json`
   - `mam-language-configuration.json` → packaged at the package root
   - Set **Build Action = Content**, **Include in VSIX = True** for both.
5. Include `languages.pkgdef` as Content / Include in VSIX; the manifest
   already registers it:

   ```xml
   <Asset Type="Microsoft.VisualStudio.VsPackage" d:Path="languages.pkgdef" />
   ```

6. Build the project. Press **F5** to launch the Experimental Instance, or
   install the generated `.vsix` from `bin\Debug` / `bin\Release`. Open a
   `.mam` file and verify colorization.

### Path B — copy the grammar into the built-in Starterkit

For local/one-off use, copy `syntaxes/mam.tmLanguage.json` into Visual Studio's
TextMate Starterkit grammar folder:

```text
%ProgramFiles(x86)%\Microsoft Visual Studio\<version>\<SKU>\
  Common7\IDE\CommonExtensions\Microsoft\TextMate\Starterkit\Grammars
```

For Visual Studio 2022 (x64) the path is under `%ProgramFiles%` instead of
`%ProgramFiles(x86)%`.

- Requires an elevated (Administrator) copy.
- Restart Visual Studio and open a `.mam` file.
- **Caveat**: the folder is part of the VS installation and is reset on repair,
  update, or reinstall. Use Path A for anything durable or shareable.

## Files

| Path | Purpose |
|------|---------|
| `README.md` | This guide |
| `syntaxes/mam.tmLanguage.json` | Simplified standalone TextMate grammar (root scope `text.html.markdown.mam`, file types `mam`, `mam.md`, frontmatter anchored with `\A---`) |
| `MAM.vsixmanifest` | Valid VSIX `PackageManifest` (identity `MAMLanguage`, version `2.0.0`, publisher `tcp-ecosystem`, declares `languages.pkgdef` asset) |
| `languages.pkgdef` | Registers the grammar repository (`$PackageFolder$\syntaxes`), file associations, and language configuration mapping |
| `mam-language-configuration.json` | Editing configuration: comments, brackets/pairs, region folding markers, on-enter and indentation rules |
| `textmate-grammar-registration.md` | How Visual Studio discovers/registers TextMate grammars, file associations, language configuration, and Starterkit location |

## Language support

- File extensions: `.mam`, `.mam.md`
- Grammar: TextMate JSON (`syntaxes/mam.tmLanguage.json`)
- Root scope: `text.html.markdown.mam`
- Highlighting: native Visual Studio TextMate grammar subset (frontmatter,
  headings, inline formatting, links, lists, comments, fenced code fences,
  keywords, operators)
- Language configuration: `mam-language-configuration.json` mapped by grammar
  scope in `languages.pkgdef`

## References

- https://learn.microsoft.com/en-us/visualstudio/extensibility/language-configuration
- https://github.com/microsoft/VSSDK-Extensibility-Samples/tree/master/TextmateGrammar
- https://learn.microsoft.com/en-us/visualstudio/extensibility/anatomy-of-a-vsix-package
- https://macromates.com/manual/en/language_grammars
