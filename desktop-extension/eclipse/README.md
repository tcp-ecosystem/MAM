# MAM Language Support — Eclipse

Eclipse plugin scaffold (`com.mam.ide.eclipse`) for MAM (Machine Agent
Modules) files (`*.mam` and `*.mam.md`). It registers a MAM content type, a
custom text editor with partition-based syntax coloring, and a project
builder/nature that runs `mam validate` and creates problem markers.

The canonical grammar lives at
[`../vscode/syntaxes/mam.tmLanguage.json`](../vscode/syntaxes/mam.tmLanguage.json)
with root scope `text.html.markdown.mam`. The Eclipse plugin does not consume
the TextMate grammar; it implements a lighter native Eclipse editor.

## Features

- **Content type** `com.mam.ide.eclipse.contentType` ("MAM Module", base type
  `org.eclipse.core.runtime.text`, file extensions `mam,mam.md`, priority high).
- **Editor** `com.mam.ide.eclipse.editor` ("MAM Editor", default for the MAM
  content type) with a `FastPartitioner` and `PresentationReconciler`.
- **Partition-based coloring** in `MamPartitionScanner` using multi-line rules
  that span lines:
  - YAML frontmatter between `---` ... `---` fences (grey)
  - fenced code between triple-backtick fences (purple)
  - HTML block comments `<!--` ... `-->` (grey)
  - default text (black)
- **Heading coloring**: the default scanner applies a `#`-to-end-of-line rule
  using `MamColorManager.HEADING` (blue) for hash-prefixed heading text.
- **Builder/nature**:
  - Builder `com.mam.ide.eclipse.builder` (`hasNature="true"`) runs
    `MamBuilder` on full, incremental, and auto builds.
  - Nature `com.mam.ide.eclipse.nature` is registered as
    **MAM Project Nature**.
  - The builder scans `.mam` files and `.mam.md` files
    (case-insensitive extension/name check), runs
    `mam validate <path>` via `ProcessBuilder` with combined stdout/stderr
    (`redirectErrorStream(true)`), and reads the combined stream safely.
  - On a non-zero exit it creates a `com.mam.ide.eclipse.marker` problem marker
    (error severity, line 1) with the trimmed output, or
    `mam validate failed with exit code <n>` when the output is blank.
  - On interruption it restores the interrupt flag and reports
    `mam validate was interrupted`; if the CLI cannot start it reports
    `mam validate could not run: ...`.
- **Marker** `com.mam.ide.eclipse.marker` ("MAM Validation Problem",
  extending `org.eclipse.core.resources.problemmarker`).

### Current limitations

- The partition scanner recognizes `---` frontmatter, triple-backtick code
  fences, and `<!-- ... -->` block comments; the default scanner adds a
  `#`-prefixed heading rule. It does not implement the full TextMate grammar
  (no dedicated mermaid, table, list, or inline-code tokens).
- The plugin contributes the builder and nature definitions; it does not ship
  a project wizard or automatically attach the MAM nature to existing
  projects.
- The builder has no configurable CLI path; `mam` must be on `PATH`.

## Requirements

- JDK 17 (bundle execution environment JavaSE-17)
- Eclipse IDE for Eclipse Committers / RCP and RAP Developers (includes PDE)
- Apache Maven 3.8+ for Tycho builds (`tycho.version` 4.0.7, p2 repository
  `https://download.eclipse.org/releases/2024-06/`)
- MAM CLI (`mam`) on `PATH` for builder validation

## Setup and run

### Import and launch with PDE

1. *File | Import | Plug-in Development | Existing Projects into Workspace*
   and select this directory.
2. The bundle appears as `com.mam.ide.eclipse`. Open the manifest editor.
3. Launch an Eclipse application from the *Overview* tab (or launch in debug
   mode) to test the runtime workbench.
4. In the runtime workbench, open a `demo.mam` file — the MAM editor opens with
   partition-aware coloring.
5. To run validation, attach the MAM builder/nature to a project (for example
   through the project's `.project` natures/builders or the Eclipse resource
   API). Builds create problem markers for failing files.

### Build with Tycho (headless)

From this directory:

```bash
mvn clean verify
```

The build produces an `eclipse-plugin` artifact under `target/`. The `pom.xml`
is currently a single-plugin build; promote it to a Tycho aggregator with
feature and repository modules if you need an update site.

## Files

| Path | Purpose |
|------|---------|
| `pom.xml` | Tycho 4.0.7 build (`com.mam.ide.eclipse`, version `2.0.0-SNAPSHOT`, `eclipse-plugin` packaging) |
| `META-INF/MANIFEST.MF` | OSGi bundle `com.mam.ide.eclipse`, version `2.0.0`, JavaSE-17 |
| `plugin.xml` | Content type, editor, builder, nature, and marker extension points |
| `src/com/mam/ide/eclipse/MamEditor.java` | `TextEditor` plus partition-aware `SourceViewerConfiguration` and heading rule |
| `src/com/mam/ide/eclipse/MamPartitionScanner.java` | Multi-line frontmatter, code, and HTML-comment partition rules |
| `src/com/mam/ide/eclipse/MamColorManager.java` | SWT color provider/token factory |
| `src/com/mam/ide/eclipse/MamBuilder.java` | `IncrementalProjectBuilder` running `mam validate` with combined output |

## Language support

- File extensions: `.mam`, `.mam.md`
- Content type: `com.mam.ide.eclipse.contentType`
- Highlighting: native Eclipse partitions/colors (frontmatter, code blocks,
  block comments, `#` heading rule; subset of the MAM syntax)
- Canonical TextMate scope for comparison: `text.html.markdown.mam`

## References

- https://www.eclipse.org/pde/
- https://www.eclipse.org/tycho/
- https://wiki.eclipse.org/Tycho
- https://download.eclipse.org/releases/2024-06/
- https://www.eclipse.org/articles/Article-Text-Editors/Article-Text-Editors.html
