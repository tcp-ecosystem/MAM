/**
 * CLI Convert Command Tests
 *
 * convertContent is pure (no I/O): the matrix below proves inference,
 * frontmatter merge/serialization, fence awareness, and the Purpose guarantee
 * without touching disk. convertCommand is exercised through tmp files for
 * full validation, atomic/twin writes, overwrite policy, and rejections.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtemp, writeFile, readFile, rm, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseMAM } from '@mam/parser';
import {
  convertContent,
  convertCommand,
  slugify,
  inferType,
  extractTitle,
  extractFirstParagraph,
  extractHeadings,
  hasPurpose,
  splitMarkdownFrontmatter,
} from '../../src/commands/convert.js';

const AGENTS_MD = `# Support Bot

Answers customer questions from the help center.

## Role

Front-line support.

## Goal

Resolve tickets without escalation.

## Rules

- Never invent an answer.
`;

const PLAIN_MD = `# Shopping List

Buy milk and eggs before Friday.
`;

const FRONTMATTER_MD = `---
id: existing-agent
name: "Support: Bot #1"
version: 2.1.0
type: agent
author: Existing Author
license: Apache-2.0
description: "Handles: support # requests"
tags: [support, existing]
custom:
  owner: team-a
---

# Support Bot

Answers requests.

## Role

Help.

## Goal

Resolve issues.
`;

describe('slugify', () => {
  it('derives ids from filenames', () => {
    expect(slugify('AGENTS.md')).toBe('agents');
    expect(slugify('CLAUDE.md')).toBe('claude');
    expect(slugify('my skill.markdown')).toBe('my-skill');
    expect(slugify('already.mam.md')).toBe('already');
  });
});

describe('inferType', () => {
  it('detects agents by filename', () => {
    expect(inferType('AGENTS.md', PLAIN_MD).type).toBe('agent');
    expect(inferType('CLAUDE.md', PLAIN_MD).type).toBe('agent');
  });

  it('detects agents by structure', () => {
    const { type, reasons } = inferType('notes.md', AGENTS_MD);
    expect(type).toBe('agent');
    expect(reasons.length).toBeGreaterThan(0);
  });

  it('defaults to module with a reason', () => {
    const { type, reasons } = inferType('notes.md', PLAIN_MD);
    expect(type).toBe('module');
    expect(reasons).toEqual(['no agent signals; default module']);
  });

  it('ignores agent-looking headings and keywords inside fenced code', () => {
    const fenced = [
      '# Example notes',
      '',
      '```markdown',
      '# Fake Agent',
      '## Role',
      'role: pretend agent',
      '```',
      '',
      'Real prose only.',
      '',
    ].join('\n');
    expect(extractTitle(fenced)).toBe('Example notes');
    expect(extractHeadings(fenced)).toEqual([]);
    expect(extractFirstParagraph(fenced)).toBe('Real prose only.');
    expect(inferType('notes.md', fenced).type).toBe('module');
  });

  it('supports tilde fences', () => {
    const fenced = '# Real\n\n~~~md\n# Fake\n## Role\n~~~\n\nActual paragraph.\n';
    expect(extractTitle(fenced)).toBe('Real');
    expect(extractHeadings(fenced)).toEqual([]);
    expect(extractFirstParagraph(fenced)).toBe('Actual paragraph.');
  });
});

describe('extractors', () => {
  it('finds titles and paragraphs, skips fences and tables', () => {
    expect(extractTitle(AGENTS_MD)).toBe('Support Bot');
    expect(extractFirstParagraph(AGENTS_MD)).toBe('Answers customer questions from the help center.');
    expect(extractFirstParagraph('# T\n\n| a | b |\n|---|---|\n\nReal text.\n')).toBe('Real text.');
  });

  it('detects only canonical Purpose sections', () => {
    expect(hasPurpose(['Purpose', 'Rules'])).toBe(true);
    expect(hasPurpose(['purpose'])).toBe(false);
    expect(hasPurpose(['Overview'])).toBe(false);
    expect(hasPurpose(['Rules'])).toBe(false);
  });

  it('ignores headings/frontmatter when extracting document structure', () => {
    const withFrontmatter = `---\nname: X\n# comment in yaml\n---\n\n# Real Title\n\n## Purpose\n\nText.\n`;
    expect(extractTitle(withFrontmatter)).toBe('Real Title');
    expect(extractHeadings(withFrontmatter)).toEqual(['Purpose']);
  });
});

describe('splitMarkdownFrontmatter', () => {
  it('strips BOM/CRLF and separates metadata from body', () => {
    const parsed = splitMarkdownFrontmatter('\uFEFF---\r\nid: demo\r\ntags: [a, b]\r\n---\r\n\r\n# Demo\r\n\r\nText.\r\n');
    expect(parsed.hadFrontmatter).toBe(true);
    expect(parsed.metadata).toEqual({ id: 'demo', tags: ['a', 'b'] });
    expect(parsed.body).toBe('# Demo\n\nText.\n');
  });

  it('rejects unterminated, invalid, and non-mapping frontmatter', () => {
    expect(() => splitMarkdownFrontmatter('---\nid: broken\n')).toThrow(/unterminated/i);
    expect(() => splitMarkdownFrontmatter('---\n: [bad\n---\n\n# X\n')).toThrow(/invalid YAML/i);
    expect(() => splitMarkdownFrontmatter('---\n- just\n- a list\n---\n\n# X\n')).toThrow(/mapping/i);
  });
});

describe('convertContent', () => {
  it('emits YAML-safe frontmatter plus the preserved body', () => {
    const { mam, type } = convertContent('AGENTS.md', AGENTS_MD, 'tester');
    expect(type).toBe('agent');
    expect(mam).toContain('id: agents');
    expect(mam).toContain('type: agent');
    expect(mam).toContain('## Role');
    expect(mam).toContain('Answers customer questions');
    const parsed = parseMAM(mam, { source: 'converted' });
    expect(parsed.errors).toEqual([]);
  });

  it('inserts canonical ## Purpose when missing', () => {
    const withPurpose = convertContent('x.md', '# T\n\n## Purpose\n\nExists.\n', 't');
    expect(withPurpose.mam.match(/## Purpose/g)?.length).toBe(1);
    const without = convertContent('x.md', PLAIN_MD, 't');
    expect(without.mam).toContain('## Purpose');
    expect(without.mam).toContain('Buy milk and eggs');
    const overview = convertContent('x.md', '# T\n\n## Overview\n\nSummary only.\n', 't');
    expect(overview.mam.match(/## Purpose/g)?.length).toBe(1);
    expect(overview.mam).toContain('## Overview');
  });

  it('honours --type and records it', () => {
    const { type, reasons } = convertContent('AGENTS.md', AGENTS_MD, 't', 'module');
    expect(type).toBe('module');
    expect(reasons).toContain('forced via --type module');
    expect(reasons).toContain('inserted ## Purpose from the leading paragraph (none existed)');
  });

  it('strips and merges existing frontmatter without duplicate blocks', () => {
    const { mam, type, metadata } = convertContent('ignored.md', FRONTMATTER_MD);
    expect(type).toBe('agent');
    expect(metadata.id).toBe('existing-agent');
    expect(metadata.name).toBe('Support: Bot #1');
    expect(metadata.version).toBe('2.1.0');
    expect(metadata.author).toBe('Existing Author');
    expect(metadata.license).toBe('Apache-2.0');
    expect(metadata.tags).toEqual(['support', 'existing']);
    expect(metadata.custom).toEqual({ owner: 'team-a' });
    expect(mam.match(/^---$/gm)?.length).toBe(2);
    expect(mam).toContain('## Role');
    const parsed = parseMAM(mam, { source: 'converted' });
    expect(parsed.errors).toEqual([]);
    expect(parsed.ast.frontmatter?.data.description).toBe('Handles: support # requests');
  });

  it('escapes YAML-sensitive titles, authors, and descriptions', () => {
    const tricky = `# Support: "Bot" #1

Handles C# and A: B #hashtags safely.
`;
    const { mam } = convertContent('tricky.md', tricky, 'Dev: Team #1');
    const parsed = parseMAM(mam, { source: 'converted' });
    expect(parsed.errors).toEqual([]);
    expect(parsed.ast.frontmatter?.data.name).toBe('Support: "Bot" #1');
    expect(parsed.ast.frontmatter?.data.author).toBe('Dev: Team #1');
    expect(parsed.ast.frontmatter?.data.description).toBe('Handles C# and A: B #hashtags safely.');
  });

  it('strips BOM and normalizes CRLF to LF', () => {
    const source = '\uFEFF# Support Bot\r\n\r\nAnswers questions.\r\n\r\n## Role\r\n\r\nHelp.\r\n';
    const { mam } = convertContent('support.md', source, 'tester');
    expect(mam).not.toContain('\uFEFF');
    expect(mam).not.toContain('\r');
    expect(parseMAM(mam, { source: 'converted' }).errors).toEqual([]);
  });

  it('preserves a valid existing MAM type and replaces a non-MAM type with inference', () => {
    const workflowType = '---\ntype: workflow\n---\n\n# Flow\n\n## Purpose\n\nText.\n';
    expect(convertContent('flow.md', workflowType, 't').type).toBe('workflow');
    const skillType = '---\ntype: skill\n---\n\n# Helper\n\n## Purpose\n\nText.\n';
    const result = convertContent('helper.md', skillType, 't');
    expect(result.type).toBe('module');
    expect(result.mam).toContain('type: module');
    expect(result.reasons.some((r) => /not a MAM module type/.test(r))).toBe(true);
  });

  it('refuses empty input instead of hallucinating', () => {
    expect(() => convertContent('x.md', '   \n', 't')).toThrow(/empty/i);
    expect(() => convertContent('x.md', '---\nname: Only metadata\n---\n', 't')).toThrow(/empty/i);
  });
});

describe('convertCommand', () => {
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'mam-convert-'));
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it('writes a valid .mam and byte-identical .mam.md twin next to the source', async () => {
    const src = join(dir, 'AGENTS.md');
    await writeFile(src, AGENTS_MD, 'utf-8');
    const result = await convertCommand({ file: src, author: 'tester' });
    expect(result.success).toBe(true);
    expect(result.valid).toBe(true);
    expect(result.type).toBe('agent');
    expect(result.written).toBe(true);
    expect(result.twinWritten).toBe(true);
    expect(result.output).toBe(join(dir, 'agents.mam'));
    expect(result.twin).toBe(join(dir, 'agents.mam.md'));
    const mamText = await readFile(result.output, 'utf-8');
    const twinText = await readFile(result.twin, 'utf-8');
    expect(mamText).toContain('id: agents');
    expect(twinText).toBe(mamText);
  });

  it('honours a custom --out .mam path and places the twin beside it', async () => {
    const src = join(dir, 'notes.md');
    await writeFile(src, PLAIN_MD, 'utf-8');
    const output = join(dir, 'nested', 'custom.mam');
    const result = await convertCommand({ file: src, out: output, author: 't' });
    expect(result.output).toBe(output);
    expect(result.twin).toBe(`${output}.md`);
    expect(await readFile(result.twin, 'utf-8')).toBe(await readFile(output, 'utf-8'));
  });

  it('rejects non-.mam output paths', async () => {
    const src = join(dir, 'notes.md');
    await writeFile(src, PLAIN_MD, 'utf-8');
    await expect(convertCommand({ file: src, out: join(dir, 'custom.md'), author: 't' })).rejects.toThrow(/must end with \.mam/);
    await expect(convertCommand({ file: src, out: join(dir, 'custom.mam.md'), author: 't' })).rejects.toThrow(/must end with \.mam/);
  });

  it('dry-run validates and prints without writing', async () => {
    const src = join(dir, 'notes.md');
    await writeFile(src, PLAIN_MD, 'utf-8');
    const result = await convertCommand({ file: src, author: 't', dryRun: true, json: true });
    expect(result.success).toBe(true);
    expect(result.valid).toBe(true);
    expect(result.written).toBe(false);
    expect(result.twinWritten).toBe(false);
    await expect(readFile(join(dir, 'notes.mam'), 'utf-8')).rejects.toThrow();
    await expect(readFile(join(dir, 'notes.mam.md'), 'utf-8')).rejects.toThrow();
  });

  it('rejects a missing file with a usable message', async () => {
    await expect(convertCommand({ file: join(dir, 'nope.md') })).rejects.toThrow();
  });

  it('rejects non-markdown inputs and already-MAM inputs', async () => {
    const txt = join(dir, 'notes.txt');
    await writeFile(txt, PLAIN_MD, 'utf-8');
    await expect(convertCommand({ file: txt })).rejects.toThrow(/Markdown file/);
    const mam = join(dir, 'existing.mam');
    await writeFile(mam, '---\nid: existing\n---\n', 'utf-8');
    await expect(convertCommand({ file: mam })).rejects.toThrow(/already a MAM/);
    await expect(convertCommand({ file: `${mam}.md` })).rejects.toThrow(/already a MAM/);
  });

  it('refuses to overwrite existing outputs without --force and overwrites with it', async () => {
    const src = join(dir, 'notes.md');
    await writeFile(src, PLAIN_MD, 'utf-8');
    const first = await convertCommand({ file: src, author: 't' });
    await expect(convertCommand({ file: src, author: 't' })).rejects.toThrow(/Refusing to overwrite/);
    expect(await readFile(first.twin, 'utf-8')).toContain('Shopping List');

    await writeFile(src, '# Updated List\n\nBuy bread.\n', 'utf-8');
    const forced = await convertCommand({ file: src, author: 't', force: true });
    expect(forced.written).toBe(true);
    const mamText = await readFile(forced.output, 'utf-8');
    const twinText = await readFile(forced.twin, 'utf-8');
    expect(mamText).toContain('Updated List');
    expect(twinText).toBe(mamText);
  });

  it('runs full mam-validate rules before writing and leaves no files on failure', async () => {
    const src = join(dir, 'broken.md');
    await writeFile(src, [
      '# Broken',
      '',
      '## Purpose',
      '',
      'Broken table.',
      '',
      '| A | B |',
      '|---|---|',
      '| only |',
      '',
    ].join('\n'), 'utf-8');
    await expect(convertCommand({ file: src, author: 't' })).rejects.toThrow(/does not validate/);
    await expect(readFile(join(dir, 'broken.mam'), 'utf-8')).rejects.toThrow();
    await expect(readFile(join(dir, 'broken.mam.md'), 'utf-8')).rejects.toThrow();
  });

  it('surfaces non-blocking validator warnings while still writing', async () => {
    const src = join(dir, 'warn.md');
    await writeFile(src, '# Warn\n\n## Purpose\n\nText.\n\n```\nplain fence without language\n```\n', 'utf-8');
    const result = await convertCommand({ file: src, author: 't', json: true });
    expect(result.valid).toBe(true);
    expect(result.warnings.some((w) => w.includes('CB001'))).toBe(true);
    expect(await readFile(result.output, 'utf-8')).toBe(await readFile(result.twin, 'utf-8'));
  });

  it('converts a directory recursively and ignores .mam.md twins', async () => {
    const src = join(dir, 'docs');
    await mkdir(join(src, 'nested'), { recursive: true });
    await writeFile(join(src, 'one.md'), '# One\n\nFirst doc.\n', 'utf-8');
    await writeFile(join(src, 'nested', 'two.markdown'), '# Two\n\nSecond doc.\n', 'utf-8');
    await writeFile(join(src, 'already.mam.md'), 'not a source twin\n', 'utf-8');

    const result = await convertCommand({ file: src, author: 't' }) as any;
    expect(result.directory).toBe(src);
    expect(result.success).toBe(true);
    expect(result.total).toBe(2);
    expect(result.converted).toBe(2);
    expect(result.failed).toBe(0);
    for (const file of result.files) {
      expect(await readFile(file.twin, 'utf-8')).toBe(await readFile(file.output, 'utf-8'));
    }
    await expect(readFile(join(src, 'already.mam'), 'utf-8')).rejects.toThrow();
  });

  it('continues a directory conversion after a per-file failure and reports it', async () => {
    const src = join(dir, 'batch');
    await mkdir(src, { recursive: true });
    await writeFile(join(src, 'keep.md'), '# Keep\n\nValid.\n', 'utf-8');
    await writeFile(join(src, 'blocked.md'), '# Blocked\n\nValid.\n', 'utf-8');
    // Pre-create the canonical output to trigger overwrite refusal.
    await writeFile(join(src, 'blocked.mam'), 'existing', 'utf-8');

    const result = await convertCommand({ file: src, author: 't' }) as any;
    expect(result.success).toBe(false);
    expect(result.total).toBe(2);
    expect(result.converted).toBe(1);
    expect(result.failed).toBe(1);
    expect(result.failures[0].source).toContain('blocked.md');
    expect(result.failures[0].error).toContain('Refusing to overwrite');
    expect(await readFile(join(src, 'keep.mam'), 'utf-8')).toContain('id: keep');
  });

  it('rejects --out when converting a directory', async () => {
    const src = join(dir, 'batch-out');
    await mkdir(src, { recursive: true });
    await writeFile(join(src, 'one.md'), '# One\n\nText.\n', 'utf-8');
    await expect(convertCommand({ file: src, out: join(dir, 'x.mam') })).rejects.toThrow(/--out cannot be combined/);
  });

  it('merges existing frontmatter during a command conversion', async () => {
    const src = join(dir, 'support-agent.md');
    await writeFile(src, FRONTMATTER_MD, 'utf-8');
    const result = await convertCommand({ file: src });
    const mamText = await readFile(result.output, 'utf-8');
    expect(mamText).toContain('id: existing-agent');
    expect(mamText).toContain('author: Existing Author');
    expect(mamText).toContain('owner: team-a');
    expect(mamText.match(/^---$/gm)?.length).toBe(2);
  });
});
