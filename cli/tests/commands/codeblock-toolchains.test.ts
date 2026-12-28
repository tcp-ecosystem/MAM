/**
 * Real Go/Rust toolchain execution tests.
 *
 * Skipped when the toolchain is not installed (developer machines vary), and
 * run unconditionally in the CI `polyglot-toolchains` job which installs both.
 */

import { afterEach, describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { executeRun } from '../../src/commands/run.js';

const scratch: string[] = [];
afterEach(async () => {
  await Promise.all(scratch.splice(0).map((dir) => rm(dir, { recursive: true, force: true }).catch(() => undefined)));
});

function hasTool(command: string, args: string[]): boolean {
  const result = spawnSync(command, args, { stdio: 'ignore' });
  return !result.error && result.status === 0;
}

const hasGo = hasTool('go', ['version']);
const hasRust = hasTool('rustc', ['--version']);

function moduleWith(language: string, code: string[]): string {
  return [
    '---',
    'id: toolchain-test',
    'name: Toolchain Test',
    'version: 2.0.0',
    'type: module',
    'author: Test',
    'description: Toolchain execution test.',
    'license: MIT',
    'runtime: python',
    'tags: [test]',
    '---',
    '',
    '# Toolchain Test',
    '',
    '## Purpose',
    '',
    'Exercise a native toolchain.',
    '',
    `## ${language}`,
    '',
    `\`\`\`${language.toLowerCase()}`,
    ...code,
    '```',
    '',
  ].join('\n');
}

describe('native Go/Rust toolchains', () => {
  (hasGo ? it : it.skip)('executes a Go code block and parses its JSON result', async () => {
    const root = await mkdtemp(join(tmpdir(), 'mam-go-real-'));
    scratch.push(root);
    const file = join(root, 'go.mam');
    await writeFile(file, moduleWith('Go', [
      'package main',
      '',
      'import (',
      '  "encoding/json"',
      '  "fmt"',
      ')',
      '',
      'func main() {',
      '  result := map[string]any{"language": "go", "value": 42}',
      '  data, err := json.Marshal(result)',
      '  if err != nil { panic(err) }',
      '  fmt.Println(string(data))',
      '}',
    ]), 'utf8');
    const result = await executeRun({ file, inputs: '{}', quiet: true, timeout: 30_000 });
    expect(result.success).toBe(true);
    expect((result.output as any).execution).toMatchObject({ language: 'go', status: 'ok' });
    expect((result.output as any).execution.result).toEqual({ language: 'go', value: 42 });
  }, 90_000);

  (hasRust ? it : it.skip)('executes a Rust code block and parses its JSON result', async () => {
    const root = await mkdtemp(join(tmpdir(), 'mam-rust-real-'));
    scratch.push(root);
    const file = join(root, 'rust.mam');
    await writeFile(file, moduleWith('Rust', [
      'fn main() {',
      '    println!("{{\\"language\\":\\"rust\\",\\"value\\":84}}");',
      '}',
    ]), 'utf8');
    const result = await executeRun({ file, inputs: '{}', quiet: true, timeout: 30_000 });
    expect(result.success).toBe(true);
    expect((result.output as any).execution).toMatchObject({ language: 'rust', status: 'ok' });
    expect((result.output as any).execution.result).toEqual({ language: 'rust', value: 84 });
  }, 90_000);
});
