/**
 * Project/system execution tests.
 *
 * Proves `mam run` in project mode executes the entry system's composed
 * member modules in dependency order (embedded code blocks included), not just
 * the entry file's structural metadata.
 */

import { afterEach, describe, expect, it } from 'vitest';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { executeProjectRun } from '../../src/commands/project.js';

const scratch: string[] = [];

async function writeProject(files: Record<string, string>): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), 'mam-project-run-'));
  scratch.push(root);
  for (const [name, content] of Object.entries(files)) {
    const path = join(root, name);
    await mkdir(join(path, '..'), { recursive: true });
    await writeFile(path, content, 'utf8');
  }
  return root;
}

afterEach(async () => {
  await Promise.all(scratch.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

const MANIFEST = `[project]
name = "composition-proof"
version = "1.0.0"
description = "Project execution proof"
license = "MIT"

[build]
entry = "system.mam"
modules = ["modules/**/*.mam"]
outDir = "dist"
targets = ["python"]
`;

function mam(header: string, sections: string): string {
  return `---
# MAM Metadata
id: ${header}
name: ${header}
version: 1.0.0
type: ${header === 'sys' ? 'system' : 'module'}
author: Test
description: Test module.
license: MIT
runtime:
  language: python
  version: ">=3.12"
tags: [test]
---

# ${header}

## Purpose

Test module.
${sections}
`;
}

const SYSTEM = `---
# MAM Metadata
id: sys
name: Sys
version: 1.0.0
type: system
author: Test
description: Test system.
license: MIT
runtime:
  language: python
  version: ">=3.12"
tags: [test]
dependencies:
  - name: alpha
  - name: beta
capabilities:
  - compose
---

# Sys

## Purpose

Compose alpha and beta.

## Modules

- alpha
- beta
`;

const ALPHA = `${mam('alpha', `
## Workflow

\`\`\`mermaid
flowchart LR
    A[Input] --> B[Output]
\`\`\`

## Python

\`\`\`python
result = {"value": int(INPUTS.get("x", 0)) + 1}
\`\`\`
`)}`;

const BETA = `---
# MAM Metadata
id: beta
name: beta
version: 1.0.0
type: module
author: Test
description: Test module.
license: MIT
runtime:
  language: python
  version: ">=3.12"
tags: [test]
dependencies:
  - name: alpha
---

# beta

## Purpose

Test module.

## JavaScript

\`\`\`javascript
const result = {
  value: Number(INPUTS.upstream?.value ?? 0) + 2,
  hasDependencyMap: Boolean(INPUTS.dependencies?.alpha),
  originalInput: INPUTS.x,
};
\`\`\`
`;

describe('project/system execution', () => {
  it('executes composed modules (Python + JavaScript) in dependency order', async () => {
    const root = await writeProject({
      'mam.toml': MANIFEST,
      'system.mam': SYSTEM,
      'modules/alpha.mam': ALPHA,
      'modules/beta.mam': BETA,
    });

    const result = await executeProjectRun({
      dir: root,
      inputs: '{"x":5}',
      quiet: true,
    });

    expect(result.success).toBe(true);
    expect(result.errors).toEqual([]);
    const output = result.output as any;
    expect(output.name).toBe('Sys');
    expect(output.modules.alpha.success).toBe(true);
    expect(output.modules.alpha.output.execution.result).toEqual({ value: 6 });
    expect(output.modules.beta.success).toBe(true);
    expect(output.modules.beta.output.execution.result).toEqual({
      value: 8,
      hasDependencyMap: true,
      originalInput: 5,
    });
    expect(output.composition.order).toEqual(['alpha', 'beta', 'sys']);
    expect(result.metadata.composition).toBe(true);
  }, 90_000);

  it('fails the system and skips dependents when a composed module fails', async () => {
    const broken = `---
# MAM Metadata
id: beta
name: beta
version: 1.0.0
type: module
author: Test
description: Test module.
license: MIT
runtime:
  language: python
  version: ">=3.12"
tags: [test]
dependencies:
  - name: alpha
---

# beta

## Purpose

Test module.

## Python

\`\`\`python
raise RuntimeError("beta exploded")
\`\`\`
`;
    const root = await writeProject({
      'mam.toml': MANIFEST,
      'system.mam': SYSTEM,
      'modules/alpha.mam': ALPHA,
      'modules/beta.mam': broken,
    });

    const result = await executeProjectRun({
      dir: root,
      inputs: '{"x":5}',
      quiet: true,
    });

    expect(result.success).toBe(false);
    expect(result.errors.join('\n')).toContain('[beta]');
    const output = result.output as any;
    expect(output.modules.alpha.success).toBe(true);
    expect(output.modules.beta.success).toBe(false);
    expect(output.composition.skipped).toContain('sys');
    expect(result.metadata.entry).toBe('sys');
  }, 90_000);

  it('returns a dry-run plan with the resolved execution order', async () => {
    const root = await writeProject({
      'mam.toml': MANIFEST,
      'system.mam': SYSTEM,
      'modules/alpha.mam': ALPHA,
      'modules/beta.mam': BETA,
    });

    const result = await executeProjectRun({ dir: root, dryRun: true, quiet: true });
    expect(result.success).toBe(true);
    const output = result.output as any;
    expect(output.dryRun).toBe(true);
    expect(output.executionOrder).toEqual(['alpha', 'beta', 'sys']);
  });

  it('refuses to run a project whose modules fail validation', async () => {
    const root = await writeProject({
      'mam.toml': MANIFEST,
      'system.mam': SYSTEM,
      'modules/alpha.mam': ALPHA,
      'modules/beta.mam': '# not a valid MAM module\n',
    });

    const result = await executeProjectRun({ dir: root, quiet: true });
    expect(result.success).toBe(false);
    expect(result.metadata.phase).toBe('validate');
    expect(result.errors.join('\n')).toContain('modules/beta.mam');
  });
});
