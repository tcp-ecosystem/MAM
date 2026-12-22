/**
 * MAM language service providers.
 *
 * - MamFormattingProvider: trim trailing whitespace, collapse the tail to a
 *   single newline, and normalize frontmatter delimiter indentation.
 * - MamFoldingProvider: fold the YAML frontmatter block, each heading section,
 *   and fenced code blocks.
 * - MamDocumentSymbolProvider: `#` title → module, `##` → section,
 *   `###` → sub-section (e.g. capabilities).
 * - MamHoverProvider: rich hover over section headings and frontmatter keys.
 */

import * as vscode from 'vscode';

/**
 * Scan fenced code blocks (` ``` ` and `~~~`, three or more markers).
 * Returns the fence pairs plus a per-line flag that is true for fence
 * delimiters and their content. Used by folding, outline and hover so that
 * `#` comments inside Python/YAML/Mermaid code are never mistaken for MAM
 * headings.
 */
interface CodeFence {
  start: number;
  end: number;
}

function scanCodeFences(lines: string[]): { fences: CodeFence[]; inFence: boolean[] } {
  const inFence: boolean[] = new Array(lines.length).fill(false);
  const fences: CodeFence[] = [];
  let openLine = -1;
  let fenceChar = '';
  let fenceLen = 0;

  for (let i = 0; i < lines.length; i++) {
    const match = /^\s*(`{3,}|~{3,})(.*)$/.exec(lines[i]!);
    const marker = match ? match[1]! : '';
    const rest = match ? match[2]! : '';

    if (openLine === -1) {
      if (marker) {
        openLine = i;
        fenceChar = marker[0]!;
        fenceLen = marker.length;
        inFence[i] = true;
      }
      continue;
    }

    inFence[i] = true;
    if (
      marker &&
      marker[0] === fenceChar &&
      marker.length >= fenceLen &&
      /^\s*$/.test(rest)
    ) {
      fences.push({ start: openLine, end: i });
      openLine = -1;
      fenceChar = '';
      fenceLen = 0;
    }
  }

  // An unclosed fence still folds to the end of the document.
  if (openLine !== -1 && openLine < lines.length - 1) {
    fences.push({ start: openLine, end: lines.length - 1 });
  }

  return { fences, inFence };
}

// ---------------------------------------------------------------------------
// Formatting
// ---------------------------------------------------------------------------

export class MamFormattingProvider implements vscode.DocumentFormattingEditProvider {
  provideDocumentFormattingEdits(
    document: vscode.TextDocument,
    _options: vscode.FormattingOptions,
    _token: vscode.CancellationToken,
  ): vscode.TextEdit[] {
    const edits: vscode.TextEdit[] = [];
    const raw = document.getText();
    const lines: string[] = [];
    for (let i = 0; i < document.lineCount; i++) lines.push(document.lineAt(i).text);

    // Normalize only the frontmatter delimiters (opening/closing `---` of the
    // YAML block at the top of the file) to column 0. Other `---` lines in the
    // body (Markdown thematic breaks, YAML document separators) stay untouched.
    const delimiterLines = new Set<number>();
    if (/^\s*---\s*$/.test(lines[0] ?? '')) {
      if (/^\s+---\s*$/.test(lines[0]!)) delimiterLines.add(0);
      for (let i = 1; i < lines.length; i++) {
        if (/^\s*---\s*$/.test(lines[i]!)) {
          if (/^\s+---\s*$/.test(lines[i]!)) delimiterLines.add(i);
          break;
        }
      }
    }

    for (let i = 0; i < lines.length; i++) {
      const text = lines[i]!;
      if (delimiterLines.has(i)) {
        // One replacement for the whole line (no overlapping whitespace edit).
        edits.push(vscode.TextEdit.replace(new vscode.Range(i, 0, i, text.length), '---'));
        continue;
      }
      // Trim trailing whitespace on every other line.
      const match = /[ \t]+$/.exec(text);
      if (match) {
        edits.push(
          vscode.TextEdit.replace(
            new vscode.Range(i, match.index, i, text.length),
            '',
          ),
        );
      }
    }

    // 3. Enforce a single trailing newline at EOF.
    if (raw.length > 0) {
      const trailing = /(\n+)$/.exec(raw);
      if (trailing) {
        const extra = trailing[1].length - 1;
        if (extra > 0) {
          const start = document.positionAt(raw.length - extra);
          const end = document.positionAt(raw.length);
          edits.push(vscode.TextEdit.replace(new vscode.Range(start, end), ''));
        }
      } else {
        edits.push(vscode.TextEdit.insert(document.positionAt(raw.length), '\n'));
      }
    }

    return edits;
  }
}

// ---------------------------------------------------------------------------
// Folding
// ---------------------------------------------------------------------------

export class MamFoldingProvider implements vscode.FoldingRangeProvider {
  provideFoldingRanges(
    document: vscode.TextDocument,
    _context: vscode.FoldingContext,
    _token: vscode.CancellationToken,
  ): vscode.FoldingRange[] {
    const ranges: vscode.FoldingRange[] = [];
    const lines = document.getText().split('\n');
    const { fences, inFence } = scanCodeFences(lines);

    // Frontmatter block (--- ... ---).
    if (/^\s*---\s*$/.test(lines[0] ?? '')) {
      for (let i = 1; i < lines.length; i++) {
        if (/^\s*---\s*$/.test(lines[i]!)) {
          if (i > 1) ranges.push(new vscode.FoldingRange(0, i));
          break;
        }
      }
    }

    // Heading sections (fold each heading down to the next same-or-higher level).
    // Headings inside fenced code blocks are ignored.
    const headings: Array<{ level: number; line: number }> = [];
    for (let i = 0; i < lines.length; i++) {
      if (inFence[i]) continue;
      const m = /^(#{1,6})\s+/.exec(lines[i]!);
      if (m) headings.push({ level: m[1].length, line: i });
    }
    for (let i = 0; i < headings.length; i++) {
      const heading = headings[i]!;
      let end = lines.length - 1;
      for (let j = i + 1; j < headings.length; j++) {
        if (headings[j]!.level <= heading.level) {
          end = headings[j]!.line - 1;
          break;
        }
      }
      if (end > heading.line) ranges.push(new vscode.FoldingRange(heading.line, end));
    }

    // Fenced code blocks (``` and ~~~ fences).
    for (const fence of fences) {
      if (fence.end > fence.start) {
        ranges.push(new vscode.FoldingRange(fence.start, fence.end));
      }
    }

    return ranges;
  }
}

// ---------------------------------------------------------------------------
// Document Symbols (outline)
// ---------------------------------------------------------------------------

export class MamDocumentSymbolProvider implements vscode.DocumentSymbolProvider {
  provideDocumentSymbols(
    document: vscode.TextDocument,
    _token: vscode.CancellationToken,
  ): vscode.DocumentSymbol[] {
    const root: vscode.DocumentSymbol[] = [];
    const stackLevels: number[] = [];
    const stackSymbols: vscode.DocumentSymbol[] = [];

    const lines: string[] = [];
    for (let i = 0; i < document.lineCount; i++) lines.push(document.lineAt(i).text);
    const { inFence } = scanCodeFences(lines);

    for (let i = 0; i < document.lineCount; i++) {
      if (inFence[i]) continue;
      const text = lines[i]!;
      const match = /^(#{1,6})\s+(.*)$/.exec(text);
      if (!match) continue;

      const level = match[1].length;
      const name = match[2]!.trim();
      const lineRange = new vscode.Range(i, 0, i, text.length);

      const kind =
        level === 1
          ? vscode.SymbolKind.Module
          : level === 2
            ? vscode.SymbolKind.Namespace
            : level === 3
              ? vscode.SymbolKind.Class
              : vscode.SymbolKind.Method;

      const symbol = new vscode.DocumentSymbol(name, '', kind, lineRange, lineRange);

      while (stackLevels.length > 0 && stackLevels[stackLevels.length - 1]! >= level) {
        stackLevels.pop();
        stackSymbols.pop();
      }

      const parent = stackSymbols[stackSymbols.length - 1];
      if (parent) {
        parent.children.push(symbol);
      } else {
        root.push(symbol);
      }

      stackLevels.push(level);
      stackSymbols.push(symbol);
    }

    return root;
  }
}

// ---------------------------------------------------------------------------
// Hover
// ---------------------------------------------------------------------------

export class MamHoverProvider implements vscode.HoverProvider {
  provideHover(
    document: vscode.TextDocument,
    position: vscode.Position,
    _token: vscode.CancellationToken,
  ): vscode.Hover | undefined {
    const line = document.lineAt(position.line);

    // Hover over a heading: show the section name + its first paragraph.
    // Headings inside fenced code blocks (e.g. Python `#` comments) are not
    // MAM headings and get no hover.
    const lines: string[] = [];
    for (let i = 0; i < document.lineCount; i++) lines.push(document.lineAt(i).text);
    const { inFence } = scanCodeFences(lines);
    const headingMatch = inFence[position.line] ? null : /^(#{1,6})\s+(.*)$/.exec(line.text);
    if (headingMatch && position.character >= headingMatch[1].length) {
      const level = headingMatch[1].length;
      const name = headingMatch[2]!.trim();
      const body = this.sectionBody(document, position.line);
      const md = new vscode.MarkdownString(undefined, true);
      md.appendMarkdown(`**${'#'.repeat(level)} ${name}**`);
      if (body) {
        md.appendMarkdown('\n\n---\n\n');
        md.appendMarkdown(body);
      } else {
        md.appendMarkdown('\n\n_Empty section — add content._');
      }
      const headingRange = new vscode.Range(
        position.line,
        headingMatch[1].length,
        position.line,
        line.text.length,
      );
      return new vscode.Hover(md, headingRange);
    }

    // Hover over a frontmatter key: show metadata help.
    if (this.isFrontmatterLine(document, position.line)) {
      const kv = /^(\w[\w-]*)\s*:\s*(.*)$/.exec(line.text);
      if (kv) {
        const md = new vscode.MarkdownString(undefined, true);
        md.appendMarkdown(`**Frontmatter: \`${kv[1]}\`**`);
        if (kv[2]!.trim()) md.appendMarkdown(`\n\n\`${kv[2]!.trim()}\``);
        md.appendMarkdown('\n\n_MAM module metadata (YAML)._');
        return new vscode.Hover(md, new vscode.Range(position.line, 0, position.line, line.text.length));
      }
    }

    return undefined;
  }

  /** True when the given line is inside the YAML frontmatter block. */
  private isFrontmatterLine(document: vscode.TextDocument, line: number): boolean {
    const text = document.getText();
    const lines = text.split('\n');
    if (!/^\s*---\s*$/.test(lines[0] ?? '')) return false;
    if (line === 0) return true;
    for (let i = 1; i < lines.length && i <= line; i++) {
      if (/^\s*---\s*$/.test(lines[i]!)) return i > line;
    }
    return line > 0;
  }

  /** Collect the first non-empty paragraph after a heading (capped length). */
  private sectionBody(document: vscode.TextDocument, headingLine: number): string {
    const parts: string[] = [];
    for (let i = headingLine + 1; i < document.lineCount; i++) {
      const text = document.lineAt(i).text;
      if (/^#{1,6}\s+/.test(text)) break;
      if (text.trim() !== '') parts.push(text.trim());
      else if (parts.length > 0) break;
      if (parts.join(' ').length > 400) break;
    }
    return parts.join(' ').slice(0, 400);
  }
}