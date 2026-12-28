/**
 * Behavioral compilation tests for the primary CLI generators.
 *
 * Proves that a compiled Python/JavaScript artifact embeds the module's
 * implementation code block and executes it, instead of emitting a placeholder
 * executor that always returns `{}`.
 */

import { afterEach, describe, expect, it } from 'vitest';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { MAMCompilerEngine, ConfigLoader } from '../../src/commands/compile.js';

const execFileAsync = promisify(execFile);
const scratch: string[] = [];

afterEach(async () => {
  await Promise.all(scratch.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

const PYTHON_MODULE = `---
id: compile-demo
name: Compile Demo
version: 2.0.0
type: module
author: Test
description: Behavioral compile demo.
license: MIT
runtime:
  language: python
  version: ">=3.12"
tags: [test]
---

# Compile Demo

## Purpose

Return an incremented value.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| x | int | No | Input value |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| result | object | Result payload |

## Python

\`\`\`python
result = {"value": int(INPUTS.get("x", 0)) + 1}
\`\`\`
`;

const JS_MODULE = `---
id: compile-js-demo
name: Compile JS Demo
version: 2.0.0
type: module
author: Test
description: Behavioral compile demo.
license: MIT
runtime:
  language: javascript
  version: ">=20"
tags: [test]
---

# Compile JS Demo

## Purpose

Return an incremented value.

## JavaScript

\`\`\`javascript
const result = { value: Number(INPUTS.x ?? 0) + 2 };
\`\`\`
`;

async function compileTo(root: string, fileName: string, source: string, target: 'python' | 'javascript'): Promise<string> {
  const file = join(root, fileName);
  await writeFile(file, source, 'utf8');
  const config = await ConfigLoader.load(root);
  const engine = new MAMCompilerEngine(config);
  const result = await engine.compileFile(file, target, { file, target });
  expect(result.errors).toEqual([]);
  expect(result.success).toBe(true);
  const outPath = join(root, `${fileName}.${target === 'python' ? 'py' : 'js'}`);
  await writeFile(outPath, result.output, 'utf8');
  return outPath;
}

describe('behavioral compilation', () => {
  it('compiles Python implementation code and executes it with MAM_INPUTS', async () => {
    const root = await mkdtemp(join(tmpdir(), 'mam-compile-py-'));
    scratch.push(root);
    const artifact = await compileTo(root, 'demo.mam', PYTHON_MODULE, 'python');
    const python = process.platform === 'win32' ? 'python' : 'python3';
    const { stdout } = await execFileAsync(python, [artifact], {
      cwd: root,
      env: { ...process.env, MAM_INPUTS: JSON.stringify({ x: 5 }) },
      timeout: 30_000,
    });
    const payload = JSON.parse(stdout);
    expect(payload.success).toBe(true);
    expect(payload.output.result).toEqual({ value: 6 });
  }, 60_000);

  it('compiles JavaScript implementation code and executes it with MAM_INPUTS', async () => {
    const root = await mkdtemp(join(tmpdir(), 'mam-compile-js-'));
    scratch.push(root);
    const artifact = await compileTo(root, 'demo-js.mam', JS_MODULE, 'javascript');
    const { stdout } = await execFileAsync(process.execPath, [artifact], {
      cwd: root,
      env: { ...process.env, MAM_INPUTS: JSON.stringify({ x: 5 }) },
      timeout: 30_000,
    });
    const payload = JSON.parse(stdout);
    expect(payload.success).toBe(true);
    expect(payload.output.result).toEqual({ value: 7 });
  }, 60_000);
});
