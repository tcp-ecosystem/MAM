/**
 * MAM Project Commands
 *
 * Project-level composition for multi-file MAM projects described by
 * `mam.toml`: init, info, graph, validate and build.
 */

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join, resolve, relative, basename } from 'node:path';
import chalk from 'chalk';
import { MAM_VERSION } from '@mam/ast';
import { Project } from '../project/loader.js';
import { graphToMermaid, graphToText } from '../project/graph.js';
import { renderManifest, DEFAULT_MODULE_GLOBS } from '../project/manifest.js';
import { MAMCompilerEngine, ConfigLoader, getExtension, type CompileTarget } from './compile.js';

export interface ProjectOptions {
  dir?: string;
  target?: string;
  format?: 'text' | 'json' | 'mermaid';
  quiet?: boolean;
  force?: boolean;
}

export interface ProjectBuildSummary {
  project: string;
  targets: string[];
  written: string[];
  errors: string[];
  moduleCount: number;
}

async function openProject(options: ProjectOptions): Promise<Project> {
  const start = options.dir ? resolve(options.dir) : process.cwd();
  return Project.load(start);
}

// ---------------------------------------------------------------------------
// init
// ---------------------------------------------------------------------------

const STARTER_MODULE = `---
id: hello
name: Hello
version: 2.0.0
type: module
author: MAM Team
description: >
  A starter MAM module.
license: MIT
runtime:
  language: python
  version: ">=3.12"
tags:
  - starter
capabilities:
  - greet
permissions:
  filesystem:
    - read
---

# Hello

## Purpose

A starter module created by \`mam project init\`.

## Inputs

| Name | Type | Required | Description |
|------|------|----------|-------------|
| name | string | No | Name to greet |

## Outputs

| Name | Type | Description |
|------|------|-------------|
| greeting | string | Greeting message |

## Capabilities

### greet

Return a greeting for the given name.

## Rules

- Always return a greeting.

## Workflow

\`\`\`mermaid
flowchart TD
    A[Input] --> B[Greet]
    B --> C[Output]
\`\`\`

## Python

\`\`\`python
def greet(name: str = "World") -> str:
    return f"Hello, {name}!"
\`\`\`

## Tests

### Input

\`\`\`yaml
name: World
\`\`\`

### Expected

\`\`\`yaml
greeting: Hello, World!
\`\`\`

## Examples

\`\`\`python
print(greet("MAM"))
\`\`\`

## References

- MAM documentation
`;

const STARTER_SYSTEM = `---
id: system
name: My System
version: 2.0.0
type: system
author: MAM Team
description: >
  Composes the modules in this project.
license: MIT
runtime:
  language: python
  version: ">=3.12"
tags:
  - system
dependencies:
  - name: hello
    version: ">=2.0.0"
capabilities:
  - orchestrate
permissions:
  filesystem:
    - read
---

# My System

## Purpose

Entry system that composes the project modules.

## Modules

- Hello

## Rules

- Compose modules in declared order.

## Workflow

\`\`\`mermaid
flowchart LR
    Hello --> Output
\`\`\`
`;

export async function projectInitCommand(options: ProjectOptions): Promise<void> {
  const root = options.dir ? resolve(options.dir) : process.cwd();
  const manifestPath = join(root, 'mam.toml');

  try {
    await readFile(manifestPath, 'utf-8');
    if (!options.force) {
      console.error(chalk.red(`mam.toml already exists at ${manifestPath}. Use --force to overwrite.`));
      process.exit(1);
    }
  } catch {
    // expected: no existing manifest
  }

  const name = basename(root);
  const manifest = renderManifest(
    { name, version: MAM_VERSION, description: `${name} MAM project`, license: 'MIT' },
    { entry: 'system.mam', modules: DEFAULT_MODULE_GLOBS, outDir: 'dist', targets: ['python'] },
  );

  await mkdir(join(root, 'modules'), { recursive: true });
  await writeFile(manifestPath, manifest, 'utf-8');
  await writeFile(join(root, 'modules', 'hello.mam'), STARTER_MODULE, 'utf-8');
  await writeFile(join(root, 'modules', 'hello.mam.md'), STARTER_MODULE, 'utf-8');
  await writeFile(join(root, 'system.mam'), STARTER_SYSTEM, 'utf-8');
  await writeFile(join(root, 'system.mam.md'), STARTER_SYSTEM, 'utf-8');

  console.log(chalk.green(`Initialized MAM project "${name}"`));
  console.log(chalk.gray(`  ${relative(process.cwd(), manifestPath)}`));
  console.log(chalk.gray(`  ${relative(process.cwd(), join(root, 'modules', 'hello.mam'))}`));
  console.log(chalk.gray(`  ${relative(process.cwd(), join(root, 'system.mam'))}`));
}

// ---------------------------------------------------------------------------
// info
// ---------------------------------------------------------------------------

export async function projectInfoCommand(options: ProjectOptions): Promise<void> {
  const project = await openProject(options);
  const modules = await project.loadAllModules();
  const entry = await project.loadEntry();

  if (options.format === 'json') {
    console.log(JSON.stringify({
      root: project.root,
      manifest: project.manifest.project,
      entry: entry ? entry.relativePath : null,
      targets: project.manifest.build.targets,
      outDir: project.manifest.build.outDir,
      moduleCount: modules.length,
      modules: modules.map((m) => ({ id: m.id, name: m.name, type: m.type, file: m.relativePath })),
    }, null, 2));
    return;
  }

  console.log(chalk.cyan(`\n  ${project.manifest.project.name} `) + chalk.gray(`v${project.manifest.project.version}`));
  console.log(chalk.gray(`  ${project.manifest.project.description ?? ''}`));
  console.log('');
  console.log(chalk.white('  Root:     ') + chalk.gray(project.root));
  console.log(chalk.white('  Entry:    ') + chalk.gray(entry ? entry.relativePath : '(none)'));
  console.log(chalk.white('  Targets:  ') + chalk.gray(project.manifest.build.targets.join(', ')));
  console.log(chalk.white('  Out dir:  ') + chalk.gray(project.manifest.build.outDir));
  console.log(chalk.white('  Modules:  ') + chalk.gray(String(modules.length)));
  console.log('');
  for (const mod of modules) {
    console.log(chalk.gray(`    - ${mod.id} `) + chalk.gray(`(${mod.type}) ${mod.relativePath}`));
  }
  console.log('');
}

// ---------------------------------------------------------------------------
// graph
// ---------------------------------------------------------------------------

export async function projectGraphCommand(options: ProjectOptions): Promise<void> {
  const project = await openProject(options);
  const modules = await project.loadAllModules();
  const graph = project.buildGraph(modules);

  if (options.format === 'json') {
    console.log(JSON.stringify(graph, null, 2));
    return;
  }
  if (options.format === 'mermaid') {
    console.log(graphToMermaid(graph));
    return;
  }
  console.log(graphToText(graph));
  if (graph.cycles.length === 0) {
    console.log(chalk.gray(`\n${graph.nodes.filter((n) => !n.external).length} modules, ${graph.edges.length} edges`));
  }
}

// ---------------------------------------------------------------------------
// validate
// ---------------------------------------------------------------------------

export async function projectValidateCommand(options: ProjectOptions): Promise<void> {
  const project = await openProject(options);
  const result = await project.validate();

  if (options.format === 'json') {
    console.log(JSON.stringify({
      valid: result.valid,
      errors: result.errors,
      warnings: result.warnings,
      moduleCount: result.modules.length,
      externalDependencies: result.externalDependencies,
    }, null, 2));
    process.exit(result.valid ? 0 : 1);
  }

  if (result.valid) {
    console.log(chalk.green(`Project valid: ${result.modules.length} modules`));
  } else {
    console.log(chalk.red(`Project invalid: ${result.errors.length} error(s)`));
  }
  for (const err of result.errors) console.log(chalk.red(`  ✗ ${err}`));
  for (const warn of result.warnings) console.log(chalk.yellow(`  ! ${warn}`));

  process.exit(result.valid ? 0 : 1);
}

// ---------------------------------------------------------------------------
// build
// ---------------------------------------------------------------------------

export async function projectBuildCommand(options: ProjectOptions): Promise<ProjectBuildSummary> {
  const project = await openProject(options);
  const modules = await project.loadAllModules();

  const targets = options.target ? [options.target] : project.manifest.build.targets;
  const outDir = resolve(project.root, project.manifest.build.outDir);
  await mkdir(outDir, { recursive: true });

  const config = await ConfigLoader.load(project.root);
  const engine = new MAMCompilerEngine(config);

  const all = modules;

  const written: string[] = [];
  const errors: string[] = [];

  for (const target of targets) {
    for (const mod of all) {
      if (mod.errors.length > 0) {
        errors.push(`${mod.relativePath}: ${mod.errors.join(', ')}`);
        continue;
      }
      const result = await engine.compileFile(mod.filePath, target as CompileTarget, { file: mod.filePath, target: target as CompileTarget });
      if (!result.success) {
        errors.push(`${mod.relativePath} [${target}]: ${result.errors.join(', ')}`);
        continue;
      }
      const base = basename(mod.relativePath).replace(/\.mam(\.md)?$/, '');
      const outPath = join(outDir, `${base}.mam.${getExtension(target as CompileTarget)}`);
      await writeFile(outPath, result.output, 'utf-8');
      written.push(relative(project.root, outPath).replace(/\\/g, '/'));
    }
  }

  const summary: ProjectBuildSummary = {
    project: project.manifest.project.name,
    targets,
    written,
    errors,
    moduleCount: all.length,
  };

  if (options.format === 'json') {
    console.log(JSON.stringify(summary, null, 2));
    return summary;
  }

  console.log(chalk.cyan(`\n  Built ${summary.project} (${summary.moduleCount} modules × ${targets.length} target(s))`));
  for (const file of written) console.log(chalk.gray(`    ${file}`));
  for (const err of errors) console.log(chalk.red(`    ✗ ${err}`));
  if (errors.length === 0) console.log(chalk.green('\n  Build complete.'));

  return summary;
}

// ---------------------------------------------------------------------------
// run
// ---------------------------------------------------------------------------

export interface ProjectRunOptions extends ProjectOptions {
  inputs?: string;
  timeout?: number;
  verbose?: boolean;
  quiet?: boolean;
  dryRun?: boolean;
  /** Skip project manifest/module validation (mirrors `mam run --no-validate`). */
  skipValidation?: boolean;
  /** Passed through to native module execution. */
  memoryLimit?: string;
  env?: string | string[];
}

interface ProjectExecutionModuleResult {
  id: string;
  path: string;
  success: boolean;
  output: Record<string, unknown>;
  errors: string[];
  warnings: string[];
  timeMs: number;
  metadata: Record<string, unknown>;
}

/**
 * Execute the project entry system and the member modules it composes.
 *
 * Modules are executed in dependency order (dependencies first) using the same
 * native pipeline as `mam run <module>`: embedded code blocks and LIR
 * implementations run for every reachable module, not just the entry file.
 * The entry's own output is preserved at the top level; every member's result
 * is exposed under `output.modules.<id>`, with ordering/failure metadata under
 * `output.composition`.
 */
export async function executeProjectRun(options: ProjectRunOptions): Promise<import('./run.js').ExecutionResult> {
  const startTime = Date.now();
  const project = await openProject(options);
  const { executeRun, InputParser } = await import('./run.js');
  const baseInputs = InputParser.parse(options.inputs) as Record<string, unknown>;

  const emptyMetadata = (extra: Record<string, unknown> = {}): Record<string, unknown> => ({
    project: project.manifest.project.name,
    entry: null,
    executionOrder: [],
    modules: {},
    ...extra,
  });

  if (!options.skipValidation) {
    const validation = await project.validate();
    if (!validation.valid) {
      return {
        success: false,
        output: {
          composition: {
            project: project.manifest.project.name,
            entry: null,
            order: [],
            skipped: [],
          },
        },
        errors: validation.errors,
        warnings: validation.warnings,
        timeMs: Date.now() - startTime,
        memoryUsedBytes: 0,
        metadata: emptyMetadata({ phase: 'validate', validationErrors: validation.errors }),
        trace: [],
      };
    }
  }

  const entry = await project.loadEntry();
  if (!entry) {
    return {
      success: false,
      output: {},
      errors: ['No entry system found. Set build.entry in mam.toml or add system.mam.'],
      warnings: [],
      timeMs: Date.now() - startTime,
      memoryUsedBytes: 0,
      metadata: emptyMetadata({ phase: 'load' }),
      trace: [],
    };
  }

  const modules = await project.loadAllModules();
  const graph = project.buildGraph(modules);

  // Resolve modules by lower-cased id and name (project ids are normalized by
  // the loader; matching lower-case keeps hand-authored casing forgiving).
  const byKey = new Map<string, (typeof modules)[number]>();
  for (const mod of modules) {
    byKey.set(mod.id.toLowerCase(), mod);
    byKey.set(mod.name.toLowerCase(), mod);
  }
  const entryKey = entry.id.toLowerCase();
  byKey.set(entryKey, entry);

  const outgoing = new Map<string, string[]>();
  for (const edge of graph.edges) {
    const from = byKey.get(edge.from.toLowerCase())?.id.toLowerCase();
    const to = byKey.get(edge.to.toLowerCase())?.id.toLowerCase();
    if (!from || !to) continue;
    const list = outgoing.get(from) ?? [];
    if (!list.includes(to)) list.push(to);
    outgoing.set(from, list);
  }

  // Reachability from the entry through declared dependencies/modules/agents.
  const reachable = new Set<string>();
  const stack = [entryKey];
  while (stack.length > 0) {
    const current = stack.pop()!;
    if (reachable.has(current)) continue;
    reachable.add(current);
    for (const next of outgoing.get(current) ?? []) {
      if (!reachable.has(next)) stack.push(next);
    }
  }

  const ordered = graph.order
    .map((id) => byKey.get(id.toLowerCase()))
    .filter((mod): mod is (typeof modules)[number] => Boolean(mod))
    .filter((mod) => reachable.has(mod.id.toLowerCase()));

  // Defensive: include the entry even if graph ordering missed it.
  if (!ordered.some((mod) => mod.id.toLowerCase() === entryKey)) ordered.push(entry);
  // Ensure the entry is last when it depends on everything else.
  const orderedIds = ordered.map((mod) => mod.id);
  if (options.dryRun) {
    const plan = {
      dryRun: true,
      project: project.manifest.project.name,
      entry: entry.id,
      executionOrder: orderedIds,
      modules: ordered.map((mod) => ({
        id: mod.id,
        name: mod.name,
        type: mod.type,
        path: mod.relativePath,
      })),
    };
    return {
      success: true,
      output: plan,
      errors: [],
      warnings: [],
      timeMs: Date.now() - startTime,
      memoryUsedBytes: 0,
      metadata: emptyMetadata({ dryRun: true, executionOrder: orderedIds }),
      trace: [],
    };
  }

  const moduleResults: Record<string, ProjectExecutionModuleResult> = {};
  const moduleMetadata: Record<string, unknown> = {};
  const results = new Map<string, import('./run.js').ExecutionResult>();
  const skipped: string[] = [];
  const errors: string[] = [];
  const warnings: string[] = [];
  let failed = false;

  /**
   * What a dependent module receives as its upstream value: the embedded
   * code-block result when present, otherwise the final LIR value, otherwise
   * the module's output object. This keeps composition useful without leaking
   * execution bookkeeping into business inputs.
   */
  const publicResultFor = (output: Record<string, unknown>): unknown => {
    const execution = output.execution as { result?: unknown } | undefined;
    if (execution && Object.prototype.hasOwnProperty.call(execution, 'result') && execution.result !== undefined) {
      return execution.result;
    }
    const lir = output.lir as { implementations?: Array<{ value?: unknown }> } | undefined;
    const lastLir = lir?.implementations?.filter((item) => item.value !== undefined).at(-1);
    if (lastLir) return lastLir.value;
    return output;
  };

  for (const mod of ordered) {
    if (failed) {
      skipped.push(mod.id);
      continue;
    }

    // Inject direct dependency results for modular data flow:
    //   INPUTS.dependencies.<depId> = public result of that dependency
    //   INPUTS.upstream = that result when there is exactly one direct dependency
    // Original inputs remain at the top level.
    const modKey = mod.id.toLowerCase();
    const directDeps = (outgoing.get(modKey) ?? []).filter((depKey) => results.has(depKey));
    const childInputs: Record<string, unknown> = { ...baseInputs };
    if (directDeps.length > 0) {
      const dependencyValues: Record<string, unknown> = {};
      for (const depKey of directDeps) {
        const depMod = byKey.get(depKey);
        const depId = depMod?.id ?? depKey;
        dependencyValues[depId] = publicResultFor(results.get(depKey)!.output);
      }
      childInputs.dependencies = dependencyValues;
      if (directDeps.length === 1) {
        const onlyId = byKey.get(directDeps[0])?.id ?? directDeps[0];
        childInputs.upstream = dependencyValues[onlyId];
      }
    }
    const childInputString = directDeps.length > 0 ? JSON.stringify(childInputs) : options.inputs;

    const child = await executeRun({
      file: mod.filePath,
      inputs: childInputString,
      timeout: options.timeout,
      verbose: options.verbose,
      quiet: true,
      format: 'json',
      memoryLimit: options.memoryLimit,
      env: options.env,
    });
    results.set(mod.id.toLowerCase(), child);
    moduleResults[mod.id] = {
      id: mod.id,
      path: mod.relativePath,
      success: child.success,
      output: child.output,
      errors: child.errors,
      warnings: child.warnings,
      timeMs: child.timeMs,
      metadata: child.metadata,
    };
    moduleMetadata[mod.id] = {
      success: child.success,
      timeMs: child.timeMs,
      errors: child.errors.length,
      warnings: child.warnings.length,
    };
    for (const error of child.errors) errors.push(`[${mod.id}] ${error}`);
    for (const warning of child.warnings) warnings.push(`[${mod.id}] ${warning}`);
    if (!child.success) failed = true;
  }

  const entryResult = results.get(entryKey);
  const success = !failed && Boolean(entryResult?.success ?? false);
  const output: Record<string, unknown> = {
    ...(entryResult?.output ?? {}),
    modules: moduleResults,
    composition: {
      project: project.manifest.project.name,
      entry: entry.id,
      order: orderedIds,
      skipped,
    },
  };

  return {
    success,
    output,
    errors,
    warnings,
    timeMs: Date.now() - startTime,
    memoryUsedBytes: [...results.values()].reduce((sum, result) => sum + result.memoryUsedBytes, 0),
    metadata: {
      ...(entryResult?.metadata ?? {}),
      project: project.manifest.project.name,
      entry: entry.id,
      executionOrder: orderedIds,
      modules: moduleMetadata,
      composition: true,
    },
    trace: [...results.values()].flatMap((result) => result.trace),
  };
}

export async function projectRunCommand(options: ProjectRunOptions): Promise<void> {
  const result = await executeProjectRun(options);
  const { ResultFormatter } = await import('./run.js');
  const format = options.format === 'json' ? 'json' : 'text';
  const formatted = ResultFormatter.format(result, format, options.verbose ?? false);
  console.log(formatted);
  process.exitCode = result.success ? 0 : 1;
}

// ---------------------------------------------------------------------------
// test
// ---------------------------------------------------------------------------

export async function projectTestCommand(
  options: ProjectOptions & { verbose?: boolean; timeout?: number },
): Promise<void> {
  const project = await openProject(options);
  const modules = await project.loadAllModules();
  const { runTests, formatTestResult } = await import('./test.js');

  let total = 0;
  let passed = 0;
  let failed = 0;

  for (const mod of modules) {
    const result = await runTests({ file: mod.filePath, verbose: options.verbose, timeout: options.timeout });
    total += result.total;
    passed += result.passed;
    failed += result.failed;
    if (result.total > 0) {
      console.log(chalk.cyan(`\n${mod.relativePath}`));
      console.log(formatTestResult(result, !!options.verbose));
    }
  }

  console.log(chalk.cyan(`\nProject tests: ${passed}/${total} passed, ${failed} failed (${modules.length} modules)`));
  process.exit(failed > 0 ? 1 : 0);
}
