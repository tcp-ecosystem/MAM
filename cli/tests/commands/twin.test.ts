import { afterEach, describe, expect, it } from 'vitest';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { inspectTwins, twinCommand } from '../../src/commands/twin.js';

const dirs: string[] = [];

async function fixture(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'mam-twin-'));
  dirs.push(dir);
  await writeFile(join(dir, 'a.mam'), 'canonical a\n', 'utf8');
  await writeFile(join(dir, 'a.mam.md'), 'canonical a\n', 'utf8');
  await writeFile(join(dir, 'b.mam'), 'canonical b\n', 'utf8');
  await writeFile(join(dir, 'c.mam'), 'canonical c\n', 'utf8');
  await writeFile(join(dir, 'c.mam.md'), 'stale twin\n', 'utf8');
  return dir;
}

afterEach(async () => {
  process.exitCode = 0;
  await Promise.all(dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

describe('mam twin', () => {
  it('reports ok, missing, and drifted twins', async () => {
    const dir = await fixture();
    const inspection = await inspectTwins(dir);
    expect(inspection.entries.map((entry) => `${entry.module.split(/[\\/]/).pop()!}:${entry.status}`)).toEqual([
      'a.mam:ok',
      'b.mam:missing',
      'c.mam:drift',
    ]);
    expect(inspection).toMatchObject({ ok: 1, missing: 1, drifted: 1 });
  });

  it('fixes missing and drifted twins with byte-identical copies', async () => {
    const dir = await fixture();
    const result = await twinCommand({ action: 'fix', target: dir, json: true });
    expect(result.success).toBe(true);
    expect(result.fixed).toBe(2);
    expect(await readFile(join(dir, 'b.mam.md'), 'utf8')).toBe('canonical b\n');
    expect(await readFile(join(dir, 'c.mam.md'), 'utf8')).toBe('canonical c\n');
    await expect(readFile(join(dir, 'a.mam.md'), 'utf8')).resolves.toBe('canonical a\n');
    const after = await inspectTwins(dir);
    expect(after).toMatchObject({ ok: 3, missing: 0, drifted: 0 });
  });

  it('verify fails while drift exists and rejects unknown actions', async () => {
    const dir = await fixture();
    const verify = await twinCommand({ action: 'verify', target: dir, json: true });
    expect(verify.success).toBe(false);
    expect(process.exitCode).toBe(1);
    await expect(twinCommand({ action: 'unknown', target: dir })).rejects.toThrow(/Unknown twin action/);
  });
});
