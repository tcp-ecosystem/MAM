/**
 * CLI New Command Tests
 *
 * `mam new` must find both repository templates (`modules/templates/<type>/`)
 * and the flat templates bundled with the CLI (`templates/init/`).
 */

import { describe, it, expect, afterEach, vi } from 'vitest';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  listTemplateTypes,
  newCommand,
  renderTemplateByName,
} from '../../src/commands/new.js';

const scratch: string[] = [];

async function tempDir(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'mam-new-'));
  scratch.push(dir);
  return dir;
}

afterEach(async () => {
  await Promise.all(scratch.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

describe('mam new template discovery', () => {
  it('lists repository and bundled templates', async () => {
    const types = await listTemplateTypes();
    expect(types).toContain('basic');
    expect(types).toContain('advanced');
    expect(types).toContain('agent');
    expect(types).toContain('tool');
    expect(types).toContain('interface');
  });

  it('renders a bundled flat template', async () => {
    const content = await renderTemplateByName('basic', 'demo-module');
    expect(content).toBeDefined();
    expect(content).toContain('id: demo-module');
    expect(content).toContain('name: Demo Module');
  });

  it('renders a nested repository template', async () => {
    const content = await renderTemplateByName('agent', 'triage-agent');
    expect(content).toBeDefined();
    expect(content).toContain('id: triage-agent');
    expect(content).toContain('name: Triage Agent');
  });
});

describe('mam new scaffolding', () => {
  it('writes byte-identical .mam and .mam.md files from the fallback template', async () => {
    const dir = await tempDir();
    const paths = await newCommand('basic', 'demo-module', { dir, quiet: true });

    expect(paths).toHaveLength(2);
    const [mam, md] = await Promise.all(paths.map((path) => readFile(path, 'utf8')));
    expect(mam).toBe(md);
    expect(mam).toContain('id: demo-module');
    expect(mam).toContain('name: Demo Module');
  });

  it('writes a nested repository template', async () => {
    const dir = await tempDir();
    const paths = await newCommand('agent', 'triage-agent', { dir, quiet: true });
    const content = await readFile(paths[0]!, 'utf8');

    expect(content).toContain('id: triage-agent');
    expect(content).toContain('name: Triage Agent');
  });

  it('maps api to the interface template', async () => {
    const dir = await tempDir();
    const paths = await newCommand('api', 'gateway', { dir, quiet: true });
    const content = await readFile(paths[0]!, 'utf8');

    expect(content).toContain('id: gateway');
    expect(content).toContain('type: interface');
  });

  it('sets an exit code instead of terminating on an unknown type', async () => {
    const dir = await tempDir();
    const previous = process.exitCode;
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});

    try {
      const paths = await newCommand('not-a-template', 'demo', { dir, quiet: true });
      expect(paths).toEqual([]);
      expect(process.exitCode).toBe(1);
    } finally {
      error.mockRestore();
      process.exitCode = previous;
    }
  });
});
