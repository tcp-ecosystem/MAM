# MAM Language Support — JetBrains (IntelliJ Platform)

JetBrains IntelliJ Platform plugin scaffold (`com.mam.ide`, version `2.0.0`)
for MAM (Machine Agent Modules) files (`*.mam` and `*.mam.md`). It registers a
MAM file type and language, a line-based syntax highlighter, a color settings
page, and a `mam validate` annotator.

The canonical TextMate grammar lives at
[`../vscode/syntaxes/mam.tmLanguage.json`](../vscode/syntaxes/mam.tmLanguage.json)
with root scope `text.html.markdown.mam`. This plugin does not consume the
TextMate grammar; it provides a lightweight native IntelliJ implementation.

## Features

- **File type / language**: `MamFileType` ("MAM File", default extension `mam`)
  and `MamLanguage` (`MAM`); `plugin.xml` registers extensions `mam;mam.md`
  plus the pattern `*.mam.md`.
- **Syntax highlighting** via `MamLexerAdapter` (extending `LexerBase`) +
  `MamSyntaxHighlighter`. The lexer is line-based and classifies a line as:
  - `FRONTMATTER` when the line is `---`
  - `HEADING` when the line matches `^\s*#{1,6}\s+.*`
  - `CODE` when the line starts with triple backticks or `~~~`
  - `COMMENT` when the line starts with `<!--`
  - `TEXT` otherwise

  Token colors map `FRONTMATTER` → metadata, `HEADING` → markup tag,
  `CODE` → constant, `COMMENT` → line comment; `TEXT` is uncolored.
- **Color settings page**: *Settings | Editor | Color Scheme | MAM* lists
  descriptors for Front matter, Heading, Inline code, Code block, Comment,
  Keyword, and Operator. The `INLINE_CODE`, `KEYWORD`, and `OPERATOR` attribute
  keys are defined, but the current lexer does not emit tokens for them.
- **Validation annotator**: `MamAnnotator` runs `mam validate <path>` for MAM
  files with combined stdout/stderr (`redirectErrorStream(true)`) and reads the
  combined stream. On a non-zero exit it creates error annotations for each
  non-blank output line (or `mam validate exited with code <n>` when the output
  is blank) at range `(0, 1)` clipped to the file text length, or with no
  range for an empty file. It does not map diagnostic line/column positions.
  Interrupted or failed process starts are logged as warnings. The `mam` CLI
  must be on `PATH`.

## Requirements

- JDK 17 or newer
- Gradle 8.x (no Gradle wrapper is checked into this folder; `gradle wrapper`
  can generate one)
- IntelliJ IDEA Community or Ultimate; `gradle.properties` targets platform
  type `IC`, version `2024.1`, `sinceBuild=241`, `untilBuild=251.*`
- MAM CLI (`mam`) on `PATH` for annotations

## Setup

1. Open this directory as a Gradle project in IntelliJ IDEA (*File | Open* →
   `desktop-extension/jetbrains`).
2. Let IntelliJ sync `build.gradle.kts`. The build applies
   `org.jetbrains.intellij` `1.17.4` and Kotlin JVM `1.9.25`; plugin sources are
   Java.
3. Settings in `gradle.properties`:

   | Property | Value |
   |----------|-------|
   | `pluginVersion` | `2.0.0` |
   | `platformType` | `IC` |
   | `platformVersion` | `2024.1` |
   | `sinceBuild` | `241` |
   | `untilBuild` | `251.*` |

4. Run from the Gradle tool window or command line:

   ```bash
   gradle runIde       # launch a development IDE with the plugin
   gradle buildPlugin  # build the plugin ZIP under build/distributions/
   ```

   The IntelliJ Platform Gradle plugin also provides verification tasks such as
   `verifyPlugin` and `runPluginVerifier`.

## Package / install

```bash
gradle buildPlugin
```

The distributable archive is written under `build/distributions/` (expected
name `mam-language-jetbrains-2.0.0.zip`). Install it from *Settings | Plugins |
Install Plugin from Disk*, or upload it to the
[JetBrains Marketplace](https://plugins.jetbrains.com) if you publish it. No
marketplace publication is implied by this folder.

## Files

| Path | Purpose |
|------|---------|
| `build.gradle.kts` | Gradle build: `org.jetbrains.intellij` `1.17.4`, Kotlin JVM plugin `1.9.25`, plugin name `mam-language-jetbrains` |
| `settings.gradle.kts` | Root project name `mam-language-jetbrains` |
| `gradle.properties` | Plugin version and IntelliJ platform/build-range settings |
| `src/main/resources/META-INF/plugin.xml` | Plugin descriptor: id `com.mam.ide`, version `2.0.0`, vendor `https://github.com/tcp-ecosystems/MAM`, `idea-version since-build="241" until-build="251.*"`, extension points |
| `src/main/java/com/mam/ide/MamLanguage.java` | `Language` definition (`MAM`) |
| `src/main/java/com/mam/ide/MamFileType.java` | File type ("MAM File", default extension `mam`) |
| `src/main/java/com/mam/ide/MamLexerAdapter.java` | Line-based `LexerBase` implementation (frontmatter fence, heading, code fence, comment) |
| `src/main/java/com/mam/ide/MamSyntaxHighlighter.java` | Token-to-color attribute map |
| `src/main/java/com/mam/ide/MamSyntaxHighlighterFactory.java` | Highlighter factory extension point |
| `src/main/java/com/mam/ide/MamColorSettingsPage.java` | MAM color settings page |
| `src/main/java/com/mam/ide/MamAnnotator.java` | Runs `mam validate`, combines stdout/stderr, reports output lines as errors |

## Extension points (`plugin.xml`)

- `com.intellij.fileType` — `MamFileType` for language `MAM`, extensions
  `mam;mam.md`, pattern `*.mam.md`
- `com.intellij.lang.syntaxHighlighterFactory` — `MamSyntaxHighlighterFactory`
- `com.intellij.colorSettingsPage` — `MamColorSettingsPage`
- `com.intellij.annotator` — `MamAnnotator`

## Language support

- File extensions: `.mam`, `.mam.md`
- Language id/name: `MAM`
- Highlighting: native line-based IntelliJ lexer (fences, headings, comments);
  not the full MAM TextMate grammar
- Canonical TextMate scope for comparison: `text.html.markdown.mam`

## References

- https://plugins.jetbrains.com/docs/intellij/welcome.html
- https://plugins.jetbrains.com/docs/intellij/creating-plugin-project.html
- https://plugins.jetbrains.com/docs/intellij/gradle-guide.html
- https://plugins.jetbrains.com/docs/intellij/tools-gradle-intellij-plugin.html
- https://github.com/JetBrains/gradle-intellij-plugin
- https://plugins.jetbrains.com/docs/intellij/build-number-ranges.html
- https://plugins.jetbrains.com/docs/intellij/syntax-highlighting-and-error-highlighting.html
- https://www.jetbrains.com/idea/download/
