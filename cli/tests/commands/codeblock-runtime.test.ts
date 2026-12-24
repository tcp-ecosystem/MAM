/**
 * Native code-block execution tests.
 *
 * Covers Python, JavaScript, TypeScript, PowerShell, process hardening, module
 * resolution, and the Go/Rust adapters (including deterministic mock-runner
 * tests so the source/argument contract is verified even without toolchains).
 */

import { afterEach, describe, expect, it } from 'vitest';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import type { ProcessOutcome, ProcessRequest } from '@mam/runtime/lir';
import {
  describeCodeBlockSections,
  executeCodeBlockSections,
} from '../../src/commands/codeblock-runtime.js';

const scratch: string[] = [];

async function fixture(files: Record<string, string> = {}): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), 'mam-codeblock-'));
  scratch.push(root);
  for (const [name, content] of Object.entries(files)) {
    const path = join(root, name);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, content, 'utf8');
  }
  return root;
}

afterEach(async () => {
  await Promise.all(scratch.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

type Block = [language: string, code: string];

function astWith(sections: Record<string, Block[]>): unknown {
  return {
    sections: Object.entries(sections).map(([name, blocks]) => ({
      name,
      content: blocks.map(([language, value]) => ({ type: 'codeblock', language, value })),
    })),
  };
}

function tsSupported(): boolean {
  const [major = 0, minor = 0] = process.versions.node.split('.').map(Number);
  return major > 22 || (major === 22 && minor >= 6);
}

function outcome(partial: Partial<ProcessOutcome> = {}): ProcessOutcome {
  return {
    stdout: '',
    stderr: '',
    exitCode: 0,
    timedOut: false,
    aborted: false,
    outputTruncated: false,
    durationMs: 0,
    ...partial,
  };
}

function spawnError(code: string): NodeJS.ErrnoException {
  const error = new Error(`spawn ${code}`) as NodeJS.ErrnoException;
  error.code = code;
  return error;
}

describe('native code-block execution', () => {
  it('runs Python and JavaScript sections separately', async () => {
    const root = await fixture();
    const ast = astWith({
      Python: [[
        'python',
        [
          'def total(payload):',
          '    labels = payload.get("labels") or []',
          '    return len(labels) * int(payload.get("weight") or 1)',
        ].join('\n'),
      ]],
      JavaScript: [[
        'javascript',
        [
          'function summarize(payload) {',
          '  const labels = Array.isArray(payload.labels) ? payload.labels.map(String) : [];',
          '  return { labels, count: labels.length };',
          '}',
        ].join('\n'),
      ]],
      Tests: [
        ['python', 'assert total({"labels": ["a", "b"], "weight": 2}) == 4'],
        ['javascript', 'import assert from "node:assert"; assert.equal(summarize({ labels: ["a"] }).count, 1);'],
      ],
      Examples: [
        ['python', 'result = {"total": total(INPUTS)}'],
        ['javascript', 'const result = summarize(INPUTS); console.log("summary", result.labels.join(","));'],
      ],
    });

    const results = await executeCodeBlockSections(ast, { labels: ['a', 'b'], weight: 2 }, 15_000, {
      projectRoot: root,
    });

    expect(results).toHaveLength(2);
    expect(results[0].language).toBe('python');
    expect(results[0].status).toBe('ok');
    expect(results[0].result).toEqual({ total: 4 });
    expect(results[0].variables).toEqual({ result: { total: 4 } });
    expect(results[1].language).toBe('javascript');
    expect(results[1].status).toBe('ok');
    expect(results[1].result).toEqual({ labels: ['a', 'b'], count: 2 });
    expect(results[1].stdout).toBe('summary a,b');
  }, 30_000);

  it('resolves Node modules from the project root and filters the environment', async () => {
    const root = await fixture({
      'helper.mjs': 'export const suffix = "!";\n',
      'node_modules/mam-fixture-pkg/package.json': JSON.stringify({
        name: 'mam-fixture-pkg',
        version: '1.0.0',
        type: 'module',
        exports: './index.mjs',
      }),
      'node_modules/mam-fixture-pkg/index.mjs': 'export const value = 41;\n',
    });

    const ast = astWith({
      JavaScript: [[
        'javascript',
        [
          'import { suffix } from "./helper.mjs";',
          'import { value } from "mam-fixture-pkg";',
          'const result = {',
          '  answer: value + 1,',
          '  greeting: "Hello" + suffix,',
          '  secret: process.env.MAM_TEST_SECRET ?? null,',
          '  hasPath: Boolean(process.env.PATH || process.env.Path),',
          '};',
        ].join('\n'),
      ]],
    });

    const results = await executeCodeBlockSections(ast, {}, 15_000, {
      projectRoot: root,
      env: { ...process.env, MAM_TEST_SECRET: 'top-secret' },
    });

    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({
      language: 'javascript',
      status: 'ok',
      result: {
        answer: 42,
        greeting: 'Hello!',
        secret: null,
        hasPath: true,
      },
    });
  }, 30_000);

  it('executes Python blocks independently so __future__ imports and dataclasses work', async () => {
    const root = await fixture();
    const implementation = [
      '"""Python block with a module docstring and future import."""',
      'from __future__ import annotations',
      '',
      'from dataclasses import dataclass',
      '',
      '@dataclass',
      'class Item:',
      '    name: str',
      '    count: int = 1',
      '',
      'def describe(payload: dict) -> dict[str, object]:',
      '    item: Item = Item(str(payload.get("name", "world")), int(payload.get("count", 1)))',
      '    return {"name": item.name.upper(), "count": item.count}',
    ].join('\n');
    const tests = [
      'from __future__ import annotations',
      '',
      'sample: Item = Item("ada", 2)',
      'assert sample.name == "ada" and sample.count == 2',
    ].join('\n');
    const examples = [
      'from __future__ import annotations',
      '',
      'result: dict[str, object] = describe(INPUTS)',
    ].join('\n');

    const results = await executeCodeBlockSections(astWith({
      Python: [['python', implementation]],
      Tests: [['python', tests]],
      Examples: [['python', examples]],
    }), { name: 'Ada', count: 3 }, 15_000, { projectRoot: root });

    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({
      language: 'python',
      status: 'ok',
      result: { name: 'ADA', count: 3 },
    });
    expect(results[0].error).toBeUndefined();
  }, 30_000);

  it('resolves Python imports from the project root', async () => {
    const root = await fixture({
      'helper.py': 'def double(value):\n    return value * 2\n',
    });

    const results = await executeCodeBlockSections(astWith({
      Python: [[
        'python',
        [
          'import helper',
          'result = {"value": helper.double(21)}',
        ].join('\n'),
      ]],
    }), {}, 15_000, { projectRoot: root });

    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({
      language: 'python',
      status: 'ok',
      result: { value: 42 },
    });
  }, 30_000);

  it('executes TypeScript using Node type stripping', async () => {
    if (!tsSupported()) return;

    const root = await fixture();
    const ast = astWith({
      TypeScript: [[
        'typescript',
        [
          'interface Payload { name?: string }',
          'function greet(payload: Payload): { greeting: string } {',
          '  return { greeting: "Hello, " + (payload.name ?? "world") + "!" };',
          '}',
        ].join('\n'),
      ]],
      Tests: [[
        'typescript',
        [
          'import assert from "node:assert";',
          'assert.equal(greet({ name: "Ada" }).greeting, "Hello, Ada!");',
        ].join('\n'),
      ]],
      Examples: [[
        'typescript',
        'const result: { greeting: string } = greet(INPUTS);',
      ]],
    });

    const results = await executeCodeBlockSections(ast, { name: 'Ada' }, 15_000, { projectRoot: root });
    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({
      language: 'typescript',
      status: 'ok',
      result: { greeting: 'Hello, Ada!' },
    });
  }, 30_000);

  it('executes PowerShell blocks and parses a result marker', async () => {
    if (process.platform !== 'win32') return;

    const root = await fixture();
    const script = [
      '$payload = $env:MAM_INPUTS | ConvertFrom-Json',
      '$greeting = "Hello, " + $payload.name + "!"',
      '$result = [pscustomobject]@{ greeting = $greeting; count = @($payload.labels).Count }',
      '$envelope = [pscustomobject]@{ result = $result; variables = @{} }',
      'Write-Output ("__MAM_RESULT__" + ($envelope | ConvertTo-Json -Compress -Depth 5))',
    ].join('\n');

    const results = await executeCodeBlockSections(astWith({
      PowerShell: [['powershell', script]],
    }), { name: 'Ada', labels: ['a', 'b'] }, 20_000, { projectRoot: root });

    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({
      language: 'powershell',
      status: 'ok',
      result: { greeting: 'Hello, Ada!', count: 2 },
    });
  }, 30_000);

  it('reports a JavaScript exception with its diagnostic', async () => {
    const root = await fixture();
    const results = await executeCodeBlockSections(astWith({
      JavaScript: [['javascript', 'throw new Error("block exploded");']],
    }), {}, 15_000, { projectRoot: root });

    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({ language: 'javascript', status: 'error' });
    expect(results[0].error).toContain('block exploded');
  }, 30_000);

  it('rejects non-JSON JavaScript results', async () => {
    const root = await fixture();
    const results = await executeCodeBlockSections(astWith({
      JavaScript: [['javascript', 'const result = { bad: 1n };']],
    }), {}, 15_000, { projectRoot: root });

    expect(results[0].status).toBe('error');
    expect(results[0].error).toMatch(/BigInt|JSON/i);
  }, 30_000);

  it('terminates a timed-out code block and reports the timeout', async () => {
    const root = await fixture();
    const results = await executeCodeBlockSections(astWith({
      JavaScript: [['javascript', 'setInterval(() => {}, 1000);']],
    }), {}, 300, { projectRoot: root });

    expect(results[0].status).toBe('error');
    expect(results[0].error).toContain('timed out after 300ms');
  }, 20_000);

  it('errors when output exceeds the configured cap', async () => {
    const root = await fixture();
    const results = await executeCodeBlockSections(astWith({
      JavaScript: [['javascript', 'console.log("x".repeat(10000)); const result = "done";']],
    }), {}, 15_000, { projectRoot: root, maxOutputBytes: 1024 });

    expect(results[0].status).toBe('error');
    expect(results[0].outputTruncated).toBe(true);
    expect(results[0].error).toContain('output exceeded 1024 bytes');
  }, 30_000);

  it('reports missing runtimes without trying to execute the block', async () => {
    const root = await fixture();
    const env = {
      ...process.env,
      MAM_NODE: 'mam-node-missing-xyz',
      MAM_PYTHON: 'mam-python-missing-xyz',
      MAM_BASH: 'mam-bash-missing-xyz',
    };

    const results = await executeCodeBlockSections(astWith({
      Python: [['python', 'result = 1']],
      JavaScript: [['javascript', 'const result = 1;']],
      Shell: [['bash', 'echo 1']],
    }), {}, 5_000, { projectRoot: root, env });

    expect(results.map((item) => item.language)).toEqual(['python', 'javascript', 'shell']);
    expect(results.every((item) => item.status === 'error')).toBe(true);
    expect(results[0].error).toContain('python runtime not found');
    expect(results[1].error).toContain('javascript runtime not found');
    expect(results[2].error).toContain('shell runtime not found');
  }, 20_000);

  it('runs Shell blocks with an input file and filtered environment (mock runner)', async () => {
    const root = await fixture();
    let script = '';
    let scriptPath = '';
    let inputFile = '';
    let inputText = '';
    let childEnv: NodeJS.ProcessEnv | undefined;

    const results = await executeCodeBlockSections(astWith({
      Shell: [['bash', 'echo "$MAM_INPUTS_FILE"']],
    }), { value: 9 }, 10_000, {
      projectRoot: root,
      env: { ...process.env, SECRET_VALUE: 'hidden' },
      runner: async (request) => {
        scriptPath = request.args[0]!;
        script = await readFile(scriptPath, 'utf8');
        childEnv = request.env;
        inputFile = request.env.MAM_INPUTS_FILE!;
        inputText = await readFile(inputFile, 'utf8');
        return outcome({ stdout: '{"ok":true}' });
      },
    });

    expect(scriptPath.endsWith('main.sh')).toBe(true);
    expect(script).toContain('echo "$MAM_INPUTS_FILE"');
    expect(childEnv?.MAM_INPUTS).toBe('{"value":9}');
    expect(childEnv?.MAM_INPUTS_FILE).toBe(inputFile);
    expect(inputText).toBe('{"value":9}');
    expect(childEnv?.SECRET_VALUE).toBeUndefined();
    expect(results[0]).toMatchObject({
      language: 'shell',
      status: 'ok',
      result: { ok: true },
    });
  }, 20_000);

  it('runs Go programs with project-root cwd and injected inputs (mock runner)', async () => {
    const root = await fixture();
    const requests: ProcessRequest[] = [];
    let source = '';
    let childEnv: NodeJS.ProcessEnv | undefined;

    const results = await executeCodeBlockSections(astWith({
      Go: [[
        'go',
        [
          'import "fmt"',
          '',
          'func main() {',
          '  fmt.Println(`{"sum": 7}`)',
          '}',
        ].join('\n'),
      ]],
    }), { value: 7 }, 10_000, {
      projectRoot: root,
      env: { ...process.env, GOFLAGS: '-mod=mod', SECRET_VALUE: 'hidden' },
      runner: async (request) => {
        requests.push(request);
        source = await readFile(request.args[1]!, 'utf8');
        childEnv = request.env;
        return outcome({ stdout: '{"sum": 7}' });
      },
    });

    expect(requests).toHaveLength(1);
    expect(requests[0].command).toBe('go');
    expect(requests[0].args[0]).toBe('run');
    expect(requests[0].cwd).toBe(root);
    expect(source).toContain('package main');
    expect(source).toContain('func main()');
    expect(childEnv?.MAM_INPUTS).toBe('{"value":7}');
    expect(childEnv?.GOFLAGS).toBe('-mod=mod');
    expect(childEnv?.SECRET_VALUE).toBeUndefined();
    expect(results[0]).toMatchObject({
      language: 'go',
      status: 'ok',
      result: { sum: 7 },
    });
  }, 20_000);

  it('compiles and runs Rust blocks, wrapping a snippet without main (mock runner)', async () => {
    const root = await fixture();
    const calls: ProcessRequest[] = [];
    let source = '';
    let compiledBinary = '';

    const results = await executeCodeBlockSections(astWith({
      Rust: [['rust', 'println!("{}", 21 * 2);']],
    }), {}, 10_000, {
      projectRoot: root,
      runner: async (request) => {
        calls.push(request);
        if (calls.length === 1) {
          source = await readFile(request.args[2]!, 'utf8');
          compiledBinary = request.args[4]!;
          return outcome();
        }
        expect(request.command).toBe(compiledBinary);
        return outcome({ stdout: '__MAM_RESULT__{"result":{"answer":42},"variables":{}}' });
      },
    });

    expect(calls).toHaveLength(2);
    expect(calls[0].args.slice(0, 2)).toEqual(['--edition=2021', '-O']);
    expect(calls[0].cwd).toBe(root);
    expect(source).toContain('fn main() {');
    expect(source).toContain('println!');
    expect(results[0]).toMatchObject({
      language: 'rust',
      status: 'ok',
      result: { answer: 42 },
    });
  }, 20_000);

  it('reports compile failures from the Rust adapter', async () => {
    const root = await fixture();
    const results = await executeCodeBlockSections(astWith({
      Rust: [['rust', 'let x: i32 = "bad";']],
    }), {}, 10_000, {
      projectRoot: root,
      runner: async () => outcome({ exitCode: 1, stderr: 'mismatched types' }),
    });

    expect(results[0].status).toBe('error');
    expect(results[0].error).toContain('mismatched types');
  }, 20_000);

  it('reports missing Go and Rust runtimes', async () => {
    const root = await fixture();
    const results = await executeCodeBlockSections(astWith({
      Go: [['go', 'func main() {}']],
      Rust: [['rust', 'fn main() {}']],
    }), {}, 5_000, {
      projectRoot: root,
      runner: async () => outcome({ spawnError: spawnError('ENOENT'), exitCode: null }),
    });

    expect(results).toHaveLength(2);
    expect(results[0].error).toContain('go runtime not found');
    expect(results[1].error).toContain('rust runtime not found');
  }, 20_000);

  it('describes executable sections without running them', () => {
    const sections = describeCodeBlockSections(astWith({
      Python: [['python', 'x = 1']],
      JavaScript: [['javascript', 'const x = 1;']],
      TypeScript: [['typescript', 'const x: number = 1;']],
      Shell: [['bash', 'echo hi']],
      Go: [['go', 'package main']],
      Rust: [['rust', 'fn main() {}']],
    }));

    expect(sections).toEqual([
      { language: 'python', blocks: 1 },
      { language: 'typescript', blocks: 2 },
      { language: 'shell', blocks: 1 },
      { language: 'go', blocks: 1 },
      { language: 'rust', blocks: 1 },
    ]);
  });
});
