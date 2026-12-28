/**
 * MAM Twin Command
 *
 * Verifies or repairs the repository invariant that every canonical `.mam`
 * module has a byte-identical `.mam.md` twin.
 */
import { access, mkdir, readFile, readdir, rename, stat, unlink, writeFile } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { basename, dirname, join, resolve } from 'node:path';
import chalk from 'chalk';

export type TwinStatus = 'ok' | 'missing' | 'drift' | 'fixed';

export interface TwinEntry {
  module: string;
  twin: string;
  status: TwinStatus;
}

export interface TwinResult {
  action: 'verify' | 'fix';
  target: string;
  checked: number;
  ok: number;
  missing: number;
  drifted: number;
  fixed: number;
  success: boolean;
  results: TwinEntry[];
}

const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', '.mam-cache', '.turbo', 'coverage', 'standalone']);

async function exists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

async function discoverMamFiles(target: string): Promise<string[]> {
  const info = await stat(target);
  if (info.isFile()) {
    if (!/\.mam$/i.test(target)) {
      throw new Error(`Twin verification expects a .mam file or directory, got: ${target}`);
    }
    return [target];
  }
  if (!info.isDirectory()) throw new Error(`Not a .mam file or directory: ${target}`);

  const files: string[] = [];
  const walk = async (dir: string): Promise<void> => {
    const entries = await readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (!SKIP_DIRS.has(entry.name)) await walk(full);
        continue;
      }
      if (entry.isFile() && /\.mam$/i.test(entry.name)) files.push(full);
    }
  };
  await walk(target);
  return files.sort();
}

async function writeBytesAtomic(path: string, bytes: Buffer): Promise<void> {
  const dir = dirname(path);
  await mkdir(dir, { recursive: true });
  const temp = join(dir, `.${basename(path)}.${process.pid}.${randomBytes(8).toString('hex')}.tmp`);
  try {
    await writeFile(temp, bytes, { flag: 'wx' });
    await rename(temp, path);
  } catch (error) {
    await unlink(temp).catch(() => undefined);
    throw error;
  }
}

/** Inspect `.mam` files and their `.mam.md` twins without modifying anything. */
export async function inspectTwins(targetInput: string): Promise<{ target: string; entries: TwinEntry[]; missing: number; drifted: number; ok: number }> {
  const target = resolve(targetInput);
  const modules = await discoverMamFiles(target);
  const entries: TwinEntry[] = [];
  let missing = 0;
  let drifted = 0;
  let ok = 0;

  for (const modulePath of modules) {
    const twinPath = `${modulePath}.md`;
    if (!(await exists(twinPath))) {
      entries.push({ module: modulePath, twin: twinPath, status: 'missing' });
      missing++;
      continue;
    }
    const [canonical, twin] = await Promise.all([readFile(modulePath), readFile(twinPath)]);
    if (canonical.equals(twin)) {
      entries.push({ module: modulePath, twin: twinPath, status: 'ok' });
      ok++;
    } else {
      entries.push({ module: modulePath, twin: twinPath, status: 'drift' });
      drifted++;
    }
  }
  return { target, entries, missing, drifted, ok };
}

/** Verify or repair all `.mam` / `.mam.md` twins under a file or directory. */
export async function twinCommand(options: { action: string; target?: string; json?: boolean }): Promise<TwinResult> {
  const action = options.action === 'fix' ? 'fix' : options.action === 'verify' ? 'verify' : null;
  if (!action) throw new Error(`Unknown twin action "${options.action}". Use verify or fix.`);
  const target = options.target ?? '.';
  const inspection = await inspectTwins(target);
  const results = inspection.entries.map((entry) => ({ ...entry }));
  let fixed = 0;

  if (action === 'fix') {
    for (const entry of results) {
      if (entry.status === 'ok' || entry.status === 'fixed') continue;
      const bytes = await readFile(entry.module);
      await writeBytesAtomic(entry.twin, bytes);
      entry.status = 'fixed';
      fixed++;
    }
  }

  const unresolved = action === 'verify' ? inspection.missing + inspection.drifted : 0;
  const result: TwinResult = {
    action,
    target: inspection.target,
    checked: results.length,
    ok: inspection.ok,
    missing: inspection.missing,
    drifted: inspection.drifted,
    fixed,
    success: unresolved === 0,
    results,
  };

  if (options.json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    for (const entry of results) {
      const relModule = entry.module;
      if (entry.status === 'ok') {
        if (options.action) console.log(chalk.green(`  OK      ${relModule}`));
      } else if (entry.status === 'fixed') {
        console.log(chalk.cyan(`  FIXED   ${entry.twin}`));
      } else if (entry.status === 'missing') {
        console.log(chalk.red(`  MISSING ${entry.twin}`));
      } else {
        console.log(chalk.red(`  DRIFT   ${entry.twin}`));
      }
    }
    if (results.length === 0) {
      console.log(chalk.yellow('  No .mam files found.'));
    } else if (result.success) {
      console.log(chalk.green(`\n  Twin ${action} passed: ${result.checked} module(s)`));
    } else {
      console.log(chalk.red(`\n  Twin ${action} failed: ${result.missing} missing, ${result.drifted} drifted`));
    }
  }
  process.exitCode = result.success ? 0 : 1;
  return result;
}
