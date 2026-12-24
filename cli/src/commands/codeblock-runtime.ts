/**
 * Native code-block execution for `.mam` modules.
 *
 * A MAM module can carry executable implementations in language sections such
 * as `## Python`, `## JavaScript`, `## Shell`, `## Go`, and `## Rust`. This
 * module runs those blocks in their native runtimes and normalizes the result.
 *
 * It is deliberately separate from LIR: LIR invokes external entry files,
 * while this module executes code embedded in the `.mam` document. Code blocks
 * are trusted module code; subprocesses are not a sandbox.
 */

import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import {
  filterEnvironment,
  runProcess,
  type ProcessOutcome,
  type ProcessRequest,
} from '@mam/runtime/lir';

export type CodeBlockLanguage =
  | 'python'
  | 'javascript'
  | 'typescript'
  | 'shell'
  | 'powershell'
  | 'go'
  | 'rust';

/** Result of executing one language section from a module. */
export interface CodeBlockExecutionResult {
  language: CodeBlockLanguage;
  status: 'ok' | 'error';
  stdout?: string;
  stderr?: string;
  result?: unknown;
  variables?: Record<string, unknown>;
  error?: string;
  durationMs: number;
  outputTruncated?: boolean;
}

export type CodeBlockRunner = (request: ProcessRequest) => Promise<ProcessOutcome>;

export interface CodeBlockRuntimeOptions {
  /** Directory used as cwd and for module resolution. Defaults to cwd. */
  projectRoot?: string;
  /** Source environment before allowlist filtering. Defaults to process.env. */
  env?: NodeJS.ProcessEnv;
  /** Per-stream output cap. Defaults to 1 MiB. */
  maxOutputBytes?: number;
  /** Injectable process runner; used by tests and embedders. */
  runner?: CodeBlockRunner;
}

export interface CodeBlockSectionDescriptor {
  language: CodeBlockLanguage;
  blocks: number;
}

const DEFAULT_MAX_OUTPUT_BYTES = 1_048_576;
const RESULT_MARKER = '__MAM_RESULT__';
const PROBE_TIMEOUT_MS = 5_000;
const PROBE_MAX_OUTPUT_BYTES = 64 * 1024;

/**
 * Toolchain variables passed to child processes in addition to the standard
 * PATH/home/temp allowlist from LIR. Arbitrary parent variables are excluded.
 */
const TOOLCHAIN_ENV = [
  'GOROOT',
  'GOPATH',
  'GOBIN',
  'GOCACHE',
  'GOMODCACHE',
  'GOENV',
  'GOTOOLCHAIN',
  'GOPROXY',
  'GOSUMDB',
  'GOPRIVATE',
  'GONOSUMDB',
  'GOFLAGS',
  'CGO_ENABLED',
  'CC',
  'CXX',
  'PKG_CONFIG',
  'CARGO_HOME',
  'RUSTUP_HOME',
  'RUSTUP_TOOLCHAIN',
  'CARGO_TARGET_DIR',
  'RUSTFLAGS',
  'VIRTUAL_ENV',
  'SystemDrive',
  'ComSpec',
  'ProgramFiles',
  'ProgramFiles(x86)',
  'ProgramData',
  'NUMBER_OF_PROCESSORS',
  'PROCESSOR_ARCHITECTURE',
] as const;

const PYTHON_SECTIONS = ['python', 'py'];
const PYTHON_FENCES = ['python', 'py'];
const NODE_SECTIONS = ['javascript', 'typescript', 'js', 'ts'];
const NODE_FENCES = ['javascript', 'js', 'typescript', 'ts'];
const SHELL_SECTIONS = ['shell', 'bash', 'sh'];
const SHELL_FENCES = ['shell', 'bash', 'sh'];
const POWERSHELL_SECTIONS = ['powershell', 'pwsh', 'ps1'];
const POWERSHELL_FENCES = ['powershell', 'pwsh', 'ps1'];
const GO_SECTIONS = ['go', 'golang'];
const GO_FENCES = ['go', 'golang'];
const RUST_SECTIONS = ['rust', 'rs'];
const RUST_FENCES = ['rust', 'rs'];

type AstContentNode = { type?: string; language?: string; value?: string };
type AstSection = { name?: string; content?: AstContentNode[] };
type CodeUnit = { language: string; value: string };

interface BlockSet {
  implementation: CodeUnit[];
  tests: CodeUnit[];
  examples: CodeUnit[];
}

interface RuntimeContext {
  projectRoot: string;
  sourceEnv: NodeJS.ProcessEnv;
  childEnv: NodeJS.ProcessEnv;
  inputsJson: string;
  maxOutputBytes: number;
  runner: CodeBlockRunner;
}

function normalize(value: unknown): string {
  return String(value ?? '').trim().toLowerCase();
}

function sectionUnits(
  ast: unknown,
  sectionNames: string[],
  fenceLanguages: string[],
): CodeUnit[] {
  const wantedSections = new Set(sectionNames.map(normalize));
  const wantedLanguages = new Set(fenceLanguages.map(normalize));
  const sections = ((ast as { sections?: AstSection[] }).sections ?? []);

  return sections
    .filter((section) => wantedSections.has(normalize(section.name)))
    .flatMap((section) => section.content ?? [])
    .filter((node) => (
      node.type === 'codeblock'
      && typeof node.value === 'string'
      && wantedLanguages.has(normalize(node.language))
    ))
    .map((node) => ({
      language: normalize(node.language),
      value: node.value as string,
    }));
}

function collectBlocks(
  ast: unknown,
  sectionNames: string[],
  fenceLanguages: string[],
): BlockSet {
  return {
    implementation: sectionUnits(ast, sectionNames, fenceLanguages),
    tests: sectionUnits(ast, ['Tests'], fenceLanguages),
    examples: sectionUnits(ast, ['Examples'], fenceLanguages),
  };
}

function allUnits(blocks: BlockSet): CodeUnit[] {
  return [...blocks.implementation, ...blocks.tests, ...blocks.examples];
}

function unitValues(units: CodeUnit[]): string[] {
  return units.map((unit) => unit.value);
}

function isTypeScriptUnit(unit: CodeUnit): boolean {
  return unit.language === 'typescript' || unit.language === 'ts';
}

function hasTypeScript(blocks: BlockSet): boolean {
  return allUnits(blocks).some(isTypeScriptUnit);
}

function createContext(
  inputs: Record<string, unknown>,
  options: CodeBlockRuntimeOptions,
): RuntimeContext {
  const projectRoot = resolve(options.projectRoot ?? process.cwd());
  const sourceEnv = options.env ?? process.env;
  const inputsJson = JSON.stringify(inputs ?? {});
  const childEnv: NodeJS.ProcessEnv = {
    ...filterEnvironment(sourceEnv, undefined, TOOLCHAIN_ENV),
    MAM_INPUTS: inputsJson,
    PYTHONIOENCODING: 'utf-8',
    PYTHONUTF8: '1',
  };

  return {
    projectRoot,
    sourceEnv,
    childEnv,
    inputsJson,
    maxOutputBytes: options.maxOutputBytes ?? DEFAULT_MAX_OUTPUT_BYTES,
    runner: options.runner ?? runProcess,
  };
}

function configuredCommand(sourceEnv: NodeJS.ProcessEnv, names: string[]): string | undefined {
  for (const name of names) {
    const value = sourceEnv[name]?.trim();
    if (value) return value;
  }
  return undefined;
}

function spawnMissing(outcome: ProcessOutcome): boolean {
  return outcome.spawnError?.code === 'ENOENT';
}

function runRequest(
  ctx: RuntimeContext,
  command: string,
  args: string[],
  timeoutMs: number,
  options: {
    cwd?: string;
    env?: NodeJS.ProcessEnv;
    maxOutputBytes?: number;
  } = {},
): Promise<ProcessOutcome> {
  const request: ProcessRequest = {
    command,
    args,
    cwd: options.cwd ?? ctx.projectRoot,
    env: options.env ?? ctx.childEnv,
    timeoutMs,
    maxOutputBytes: options.maxOutputBytes ?? ctx.maxOutputBytes,
  };
  return ctx.runner(request);
}

function processError(
  language: CodeBlockLanguage,
  outcome: ProcessOutcome,
  timeoutMs: number,
  maxOutputBytes: number,
  command?: string,
): string {
  if (outcome.outputTruncated) {
    return `${language} output exceeded ${maxOutputBytes} bytes`;
  }
  if (outcome.timedOut) {
    return `${language} execution timed out after ${timeoutMs}ms`;
  }
  if (outcome.spawnError) {
    if (outcome.spawnError.code === 'ENOENT') {
      return `${language} runtime not found${command ? ` (${command})` : ''}`;
    }
    return `${language} failed to start: ${outcome.spawnError.message}`;
  }
  return outcome.stderr.trim() || `${language} exited with code ${outcome.exitCode ?? 'unknown'}`;
}

function compileError(
  language: CodeBlockLanguage,
  outcome: ProcessOutcome,
  timeoutMs: number,
  maxOutputBytes: number,
  command?: string,
): string {
  if (outcome.outputTruncated) {
    return `${language} compiler output exceeded ${maxOutputBytes} bytes`;
  }
  if (outcome.timedOut) {
    return `${language} compilation timed out after ${timeoutMs}ms`;
  }
  if (outcome.spawnError) {
    if (outcome.spawnError.code === 'ENOENT') {
      return `${language} runtime not found${command ? ` (${command})` : ''}`;
    }
    return `${language} compiler failed to start: ${outcome.spawnError.message}`;
  }
  return outcome.stderr.trim() || `${language} compiler exited with code ${outcome.exitCode ?? 'unknown'}`;
}

function formatStdout(value: string): string | undefined {
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
}

function formatStderr(value: string): string | undefined {
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
}

interface ParsedOutput {
  result?: unknown;
  variables?: Record<string, unknown>;
  stdout: string;
  error?: string;
}

function parseEnvelope(text: string): {
  result?: unknown;
  variables?: Record<string, unknown>;
  error?: string;
} {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch (error) {
    return { error: `invalid result marker: ${(error as Error).message}` };
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return { error: 'invalid result marker: expected a JSON object' };
  }
  const payload = value as Record<string, unknown>;
  const variables = payload.variables && typeof payload.variables === 'object' && !Array.isArray(payload.variables)
    ? payload.variables as Record<string, unknown>
    : undefined;
  return {
    result: payload.result ?? undefined,
    variables: variables && Object.keys(variables).length > 0 ? variables : undefined,
  };
}

function findMarkerLine(stdout: string): { lines: string[]; index: number } | null {
  const lines = stdout.split(/\r?\n/);
  for (let index = lines.length - 1; index >= 0; index -= 1) {
    if (lines[index]!.startsWith(RESULT_MARKER)) return { lines, index };
  }
  return null;
}

function parseMarkerOutput(stdout: string): ParsedOutput {
  const marker = findMarkerLine(stdout);
  if (!marker) return { stdout: stdout.trim() };
  const line = marker.lines[marker.index]!;
  const parsed = parseEnvelope(line.slice(RESULT_MARKER.length));
  marker.lines.splice(marker.index, 1);
  return {
    ...parsed,
    stdout: marker.lines.join('\n').trim(),
  };
}

/**
 * Shell/Go/Rust/PowerShell output may be a marker envelope or plain JSON
 * printed on stdout. Non-JSON stdout is captured but produces no result.
 */
function parseAutoOutput(stdout: string): ParsedOutput {
  const marker = findMarkerLine(stdout);
  if (marker) return parseMarkerOutput(stdout);

  const trimmed = stdout.trim();
  if (!trimmed) return { stdout: '' };
  try {
    return { result: JSON.parse(trimmed) as unknown, stdout: trimmed };
  } catch {
    return { stdout: trimmed };
  }
}

function isSuccessful(outcome: ProcessOutcome, parsed: ParsedOutput): boolean {
  return (
    outcome.exitCode === 0
    && !outcome.timedOut
    && !outcome.spawnError
    && !outcome.outputTruncated
    && !parsed.error
  );
}

function truncationField(outcome: ProcessOutcome): { outputTruncated?: true } {
  return outcome.outputTruncated ? { outputTruncated: true } : {};
}

// ---------------------------------------------------------------------------
// Python
// ---------------------------------------------------------------------------

function pythonCommands(sourceEnv: NodeJS.ProcessEnv): string[] {
  const configured = configuredCommand(sourceEnv, ['MAM_PYTHON']);
  if (configured) return [configured];
  return process.platform === 'win32' ? ['python', 'py'] : ['python3', 'python'];
}

function pythonLiteral(value: unknown): string {
  return JSON.stringify(JSON.stringify(value));
}

function pythonScript(blocks: BlockSet, inputsJson: string): string {
  const implementation = pythonLiteral(unitValues(blocks.implementation));
  const tests = pythonLiteral(unitValues(blocks.tests));
  const examples = pythonLiteral(unitValues(blocks.examples));
  const lines = [
    'import json as _mam_json, os as _mam_os, sys as _mam_sys, types as _mam_types',
    '_mam_root = _mam_os.getcwd()',
    'if _mam_root not in _mam_sys.path: _mam_sys.path.insert(0, _mam_root)',
    '_mam_user = _mam_types.ModuleType("__main__")',
    '_mam_user.__dict__["__file__"] = __file__',
    '_mam_sys.modules["__main__"] = _mam_user',
    '_mam_ns = _mam_user.__dict__',
    `_mam_ns["INPUTS"] = _mam_json.loads(${JSON.stringify(inputsJson)})`,
    `_mam_implementation = _mam_json.loads(${implementation})`,
    `_mam_tests = _mam_json.loads(${tests})`,
    `_mam_examples = _mam_json.loads(${examples})`,
    '_mam_run = [("implementation", _mam_implementation), ("tests", _mam_tests), ("examples", _mam_examples)]',
    '_mam_before = None',
    'for _mam_phase, _mam_blocks in _mam_run:',
    '    for _mam_index, _mam_source in enumerate(_mam_blocks):',
    '        exec(compile(_mam_source, "<mam-%s-%d>" % (_mam_phase, _mam_index + 1), "exec"), _mam_ns)',
    '    if _mam_phase == "tests":',
    '        _mam_before = set(_mam_ns)',
    '_mam_payload = {"result": None, "variables": {}}',
    'for _mam_name in ("result", "output", "findings", "response", "report", "verdict"):',
    '    if _mam_name in _mam_ns:',
    '        _mam_payload["result"] = _mam_ns[_mam_name]',
    '        break',
    'for _mam_name, _mam_value in list(_mam_ns.items()):',
    '    if _mam_before is None or _mam_name in _mam_before or _mam_name.startswith("_") or _mam_name == "INPUTS":',
    '        continue',
    '    if callable(_mam_value) or isinstance(_mam_value, _mam_types.ModuleType):',
    '        continue',
    '    try:',
    '        _mam_json.dumps(_mam_value, allow_nan=False)',
    '    except Exception:',
    '        continue',
    '    _mam_payload["variables"][_mam_name] = _mam_value',
    'if _mam_payload["result"] is None and len(_mam_payload["variables"]) == 1:',
    '    _mam_payload["result"] = next(iter(_mam_payload["variables"].values()))',
    `print("${RESULT_MARKER}" + _mam_json.dumps(_mam_payload, default=str, allow_nan=False))`,
  ];
  return lines.join('\n');
}

async function executePythonCodeBlocks(
  ast: unknown,
  timeoutMs: number,
  ctx: RuntimeContext,
): Promise<CodeBlockExecutionResult | null> {
  const blocks = collectBlocks(ast, PYTHON_SECTIONS, PYTHON_FENCES);
  if (blocks.implementation.length === 0) return null;

  const started = Date.now();
  const dir = await mkdtemp(join(tmpdir(), 'mam-py-'));
  try {
    const file = join(dir, 'main.py');
    await writeFile(file, pythonScript(blocks, ctx.inputsJson), 'utf8');
    const commands = pythonCommands(ctx.sourceEnv);

    for (const command of commands) {
      const outcome = await runRequest(ctx, command, [file], timeoutMs);
      if (spawnMissing(outcome)) continue;

      const parsed = parseMarkerOutput(outcome.stdout);
      const status = isSuccessful(outcome, parsed) ? 'ok' : 'error';
      return {
        language: 'python',
        status,
        stdout: formatStdout(parsed.stdout),
        stderr: formatStderr(outcome.stderr),
        result: parsed.result,
        variables: parsed.variables,
        error: status === 'ok'
          ? undefined
          : (parsed.error || processError('python', outcome, timeoutMs, ctx.maxOutputBytes, command)),
        durationMs: Date.now() - started,
        ...truncationField(outcome),
      };
    }

    return {
      language: 'python',
      status: 'error',
      error: `python runtime not found (tried ${commands.join(', ')})`,
      durationMs: Date.now() - started,
    };
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}

// ---------------------------------------------------------------------------
// JavaScript / TypeScript (Node.js)
// ---------------------------------------------------------------------------

function nodeCommands(sourceEnv: NodeJS.ProcessEnv): string[] {
  const configured = configuredCommand(sourceEnv, ['MAM_NODE']);
  return configured ? [configured] : ['node'];
}

interface NodeProbeResult {
  version: string;
  typescript: boolean;
  typescriptFlag?: string;
}

function nodeProbeScript(): string {
  return 'process.stdout.write(JSON.stringify({ version: process.version, typescript: process.features && process.features.typescript || "" }))';
}

async function probeNodeTypescript(
  ctx: RuntimeContext,
  command: string,
): Promise<{ probe?: NodeProbeResult; error?: string; missing?: boolean }> {
  const featureOutcome = await runRequest(
    ctx,
    command,
    ['-e', nodeProbeScript()],
    PROBE_TIMEOUT_MS,
    { maxOutputBytes: PROBE_MAX_OUTPUT_BYTES },
  );
  if (spawnMissing(featureOutcome)) return { missing: true };
  if (featureOutcome.spawnError) {
    return { error: processError('typescript', featureOutcome, PROBE_TIMEOUT_MS, PROBE_MAX_OUTPUT_BYTES, command) };
  }
  if (featureOutcome.timedOut) {
    return { error: `typescript runtime probe timed out after ${PROBE_TIMEOUT_MS}ms` };
  }

  let version = '';
  let feature = '';
  try {
    const parsed = JSON.parse(featureOutcome.stdout) as { version?: string; typescript?: string };
    version = parsed.version ?? '';
    feature = parsed.typescript ?? '';
  } catch {
    // Older Node versions may not have process.features; try the flag below.
  }
  if (featureOutcome.exitCode !== 0) {
    return {
      error: featureOutcome.stderr.trim() || `Node.js runtime probe exited with code ${featureOutcome.exitCode ?? 'unknown'}`,
    };
  }
  if (feature && feature !== 'false' && feature !== 'none') {
    return { probe: { version, typescript: true } };
  }

  const flagOutcome = await runRequest(
    ctx,
    command,
    ['--experimental-strip-types', '-e', 'process.stdout.write("ok")'],
    PROBE_TIMEOUT_MS,
    { maxOutputBytes: PROBE_MAX_OUTPUT_BYTES },
  );
  if (!flagOutcome.spawnError && !flagOutcome.timedOut && flagOutcome.exitCode === 0) {
    return {
      probe: {
        version,
        typescript: true,
        typescriptFlag: '--experimental-strip-types',
      },
    };
  }
  return {
    probe: { version, typescript: false },
    error: `${version || 'This Node.js runtime'} does not support TypeScript type stripping; use Node 22.6+ or a JavaScript block`,
  };
}

function nodePrelude(inputsJson: string): string {
  return [
    "import { createRequire } from 'node:module';",
    "import { fileURLToPath } from 'node:url';",
    'const __mam_filename = fileURLToPath(import.meta.url);',
    'const __filename = __mam_filename;',
    "const __dirname = fileURLToPath(new URL('.', import.meta.url));",
    'const require = createRequire(import.meta.url);',
    `const INPUTS = ${inputsJson};`,
    'const inputs = INPUTS;',
    'const module = { exports: {} };',
    'const exports = module.exports;',
    '',
  ].join('\n');
}

function nodeCollector(): string {
  return [
    '',
    'const __mam_variables = {};',
    'if (typeof result !== "undefined") __mam_variables.result = result;',
    'if (typeof output !== "undefined") __mam_variables.output = output;',
    'if (typeof findings !== "undefined") __mam_variables.findings = findings;',
    'if (typeof response !== "undefined") __mam_variables.response = response;',
    'if (typeof report !== "undefined") __mam_variables.report = report;',
    'if (typeof verdict !== "undefined") __mam_variables.verdict = verdict;',
    'if (module.exports && (typeof module.exports !== "object" || Object.keys(module.exports).length > 0)) {',
    '  __mam_variables.exports = module.exports;',
    '}',
    'let __mam_result = null;',
    'for (const __mam_name of ["result", "output", "findings", "response", "report", "verdict"]) {',
    '  if (Object.prototype.hasOwnProperty.call(__mam_variables, __mam_name)) {',
    '    __mam_result = __mam_variables[__mam_name];',
    '    break;',
    '  }',
    '}',
    'if (__mam_result === null && Object.prototype.hasOwnProperty.call(__mam_variables, "exports")) {',
    '  __mam_result = __mam_variables.exports;',
    '}',
    'if (__mam_result === null) {',
    '  const __mam_keys = Object.keys(__mam_variables);',
    '  if (__mam_keys.length === 1) __mam_result = __mam_variables[__mam_keys[0]];',
    '}',
    'const __mam_strict = (_key, value) => {',
    '  if (typeof value === "number" && !Number.isFinite(value)) throw new Error("result contains a non-finite number");',
    '  if (typeof value === "bigint") throw new Error("result contains a BigInt; convert it to a JSON value first");',
    '  if (typeof value === "function" || typeof value === "symbol") throw new Error("result contains a " + typeof value + "; return a JSON value");',
    '  return value;',
    '};',
    'const __mam_safe = (_key, value) => {',
    '  if (typeof value === "number" && !Number.isFinite(value)) return undefined;',
    '  if (typeof value === "bigint") return undefined;',
    '  if (typeof value === "function" || typeof value === "symbol") return undefined;',
    '  return value;',
    '};',
    'const __mam_result_json = JSON.stringify(__mam_result, __mam_strict) ?? "null";',
    'let __mam_variables_json = "{}";',
    'try {',
    '  __mam_variables_json = JSON.stringify(__mam_variables, __mam_safe) ?? "{}";',
    '} catch {',
    '  __mam_variables_json = "{}";',
    '}',
    `console.log("${RESULT_MARKER}" + '{"result":' + __mam_result_json + ',"variables":' + __mam_variables_json + '}');`,
    '',
  ].join('\n');
}

async function writeNodeFile(
  projectRoot: string,
  extension: string,
  source: string,
): Promise<{ file: string; cleanup: () => Promise<void> }> {
  const name = `.mam-run-${process.pid}-${randomUUID()}.${extension}`;
  const projectFile = join(projectRoot, name);
  try {
    await writeFile(projectFile, source, { encoding: 'utf8', flag: 'wx', mode: 0o600 });
    return {
      file: projectFile,
      cleanup: async () => {
        await rm(projectFile, { force: true }).catch(() => undefined);
      },
    };
  } catch {
    const dir = await mkdtemp(join(tmpdir(), 'mam-node-'));
    const file = join(dir, `main.${extension}`);
    await writeFile(file, source, 'utf8');
    return {
      file,
      cleanup: async () => {
        await rm(dir, { recursive: true, force: true }).catch(() => undefined);
      },
    };
  }
}

async function executeNodeCodeBlocks(
  ast: unknown,
  timeoutMs: number,
  ctx: RuntimeContext,
): Promise<CodeBlockExecutionResult | null> {
  const blocks = collectBlocks(ast, NODE_SECTIONS, NODE_FENCES);
  if (blocks.implementation.length === 0) return null;

  const typeScript = hasTypeScript(blocks);
  const language: CodeBlockLanguage = typeScript ? 'typescript' : 'javascript';
  const started = Date.now();
  const commands = nodeCommands(ctx.sourceEnv);
  const command = commands[0]!;
  let typescriptFlag: string | undefined;

  if (typeScript) {
    const probe = await probeNodeTypescript(ctx, command);
    if (probe.missing) {
      return {
        language,
        status: 'error',
        error: `typescript runtime not found (${command})`,
        durationMs: Date.now() - started,
      };
    }
    if (!probe.probe?.typescript) {
      return {
        language,
        status: 'error',
        error: probe.error || `typescript runtime not available (${command})`,
        durationMs: Date.now() - started,
      };
    }
    typescriptFlag = probe.probe.typescriptFlag;
  }

  const extension = typeScript ? 'ts' : 'mjs';
  const source = [
    nodePrelude(ctx.inputsJson),
    ...unitValues(blocks.implementation),
    ...unitValues(blocks.tests),
    ...unitValues(blocks.examples),
    nodeCollector(),
  ].join('\n\n');

  let written: { file: string; cleanup: () => Promise<void> } | undefined;
  try {
    written = await writeNodeFile(ctx.projectRoot, extension, source);
    const args = typeScript && typescriptFlag ? [typescriptFlag, written.file] : [written.file];
    const outcome = await runRequest(ctx, command, args, timeoutMs);
    const parsed = parseMarkerOutput(outcome.stdout);
    const status = isSuccessful(outcome, parsed) ? 'ok' : 'error';

    return {
      language,
      status,
      stdout: formatStdout(parsed.stdout),
      stderr: formatStderr(outcome.stderr),
      result: parsed.result,
      variables: parsed.variables,
      error: status === 'ok'
        ? undefined
        : (parsed.error || processError(language, outcome, timeoutMs, ctx.maxOutputBytes, command)),
      durationMs: Date.now() - started,
      ...truncationField(outcome),
    };
  } catch (error) {
    return {
      language,
      status: 'error',
      error: `javascript execution could not be prepared: ${error instanceof Error ? error.message : String(error)}`,
      durationMs: Date.now() - started,
    };
  } finally {
    if (written) await written.cleanup();
  }
}

// ---------------------------------------------------------------------------
// Shell / PowerShell
// ---------------------------------------------------------------------------

function shellCommands(sourceEnv: NodeJS.ProcessEnv): string[] {
  const configured = configuredCommand(sourceEnv, ['MAM_BASH', 'MAM_SH']);
  if (configured) return [configured];

  const candidates: string[] = [];
  if (process.platform === 'win32') {
    const roots = [
      sourceEnv.ProgramFiles,
      sourceEnv['ProgramFiles(x86)'],
      sourceEnv.LOCALAPPDATA ? join(sourceEnv.LOCALAPPDATA, 'Programs') : undefined,
    ].filter((value): value is string => Boolean(value));
    for (const root of roots) {
      for (const relative of ['Git\\bin\\bash.exe', 'Git\\usr\\bin\\bash.exe']) {
        const candidate = join(root, relative);
        if (existsSync(candidate)) candidates.push(candidate);
      }
    }
  }
  candidates.push('bash', 'sh');
  return [...new Set(candidates)];
}

function powershellCommands(sourceEnv: NodeJS.ProcessEnv): string[] {
  const configured = configuredCommand(sourceEnv, ['MAM_POWERSHELL']);
  return configured ? [configured] : ['pwsh', 'powershell'];
}

async function prepareInputFile(dir: string, inputsJson: string): Promise<string> {
  const file = join(dir, 'inputs.json');
  await writeFile(file, inputsJson, 'utf8');
  return file;
}

async function executeShellCodeBlocks(
  ast: unknown,
  timeoutMs: number,
  ctx: RuntimeContext,
): Promise<CodeBlockExecutionResult | null> {
  const blocks = collectBlocks(ast, SHELL_SECTIONS, SHELL_FENCES);
  if (blocks.implementation.length === 0) return null;

  const started = Date.now();
  const dir = await mkdtemp(join(tmpdir(), 'mam-sh-'));
  try {
    const file = join(dir, 'main.sh');
    const source = allUnits(blocks).map((unit) => unit.value).join('\n\n');
    await writeFile(file, `${source}\n`, 'utf8');
    const inputsFile = await prepareInputFile(dir, ctx.inputsJson);
    const env: NodeJS.ProcessEnv = { ...ctx.childEnv, MAM_INPUTS_FILE: inputsFile };
    const commands = shellCommands(ctx.sourceEnv);

    for (const command of commands) {
      const outcome = await runRequest(ctx, command, [file], timeoutMs, { env });
      if (spawnMissing(outcome)) continue;

      const parsed = parseAutoOutput(outcome.stdout);
      const status = isSuccessful(outcome, parsed) ? 'ok' : 'error';
      return {
        language: 'shell',
        status,
        stdout: formatStdout(parsed.stdout),
        stderr: formatStderr(outcome.stderr),
        result: parsed.result,
        variables: parsed.variables,
        error: status === 'ok'
          ? undefined
          : (parsed.error || processError('shell', outcome, timeoutMs, ctx.maxOutputBytes, command)),
        durationMs: Date.now() - started,
        ...truncationField(outcome),
      };
    }

    return {
      language: 'shell',
      status: 'error',
      error: `shell runtime not found (tried ${commands.join(', ')})`,
      durationMs: Date.now() - started,
    };
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}

async function executePowerShellCodeBlocks(
  ast: unknown,
  timeoutMs: number,
  ctx: RuntimeContext,
): Promise<CodeBlockExecutionResult | null> {
  const blocks = collectBlocks(ast, POWERSHELL_SECTIONS, POWERSHELL_FENCES);
  if (blocks.implementation.length === 0) return null;

  const started = Date.now();
  const dir = await mkdtemp(join(tmpdir(), 'mam-ps-'));
  try {
    const file = join(dir, 'main.ps1');
    const prelude = [
      "$ErrorActionPreference = 'Stop'",
      'try { [Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false) } catch { }',
      '',
    ].join('\n');
    const source = [prelude, ...unitValues(allUnits(blocks))].join('\n\n');
    await writeFile(file, `${source}\n`, 'utf8');
    const inputsFile = await prepareInputFile(dir, ctx.inputsJson);
    const env: NodeJS.ProcessEnv = { ...ctx.childEnv, MAM_INPUTS_FILE: inputsFile };
    const commands = powershellCommands(ctx.sourceEnv);
    const args = ['-NoProfile', '-NonInteractive'];
    if (process.platform === 'win32') args.push('-ExecutionPolicy', 'Bypass');
    args.push('-File', file);

    for (const command of commands) {
      const outcome = await runRequest(ctx, command, args, timeoutMs, { env });
      if (spawnMissing(outcome)) continue;

      const parsed = parseAutoOutput(outcome.stdout);
      const status = isSuccessful(outcome, parsed) ? 'ok' : 'error';
      return {
        language: 'powershell',
        status,
        stdout: formatStdout(parsed.stdout),
        stderr: formatStderr(outcome.stderr),
        result: parsed.result,
        variables: parsed.variables,
        error: status === 'ok'
          ? undefined
          : (parsed.error || processError('powershell', outcome, timeoutMs, ctx.maxOutputBytes, command)),
        durationMs: Date.now() - started,
        ...truncationField(outcome),
      };
    }

    return {
      language: 'powershell',
      status: 'error',
      error: `powershell runtime not found (tried ${commands.join(', ')})`,
      durationMs: Date.now() - started,
    };
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}

// ---------------------------------------------------------------------------
// Go
// ---------------------------------------------------------------------------

function goCommands(sourceEnv: NodeJS.ProcessEnv): string[] {
  const configured = configuredCommand(sourceEnv, ['MAM_GO']);
  return configured ? [configured] : ['go'];
}

function goProgram(units: CodeUnit[]): string {
  const body = units.map((unit) => unit.value).join('\n\n');
  if (/^\s*package\s+[A-Za-z_]\w*/m.test(body)) return body;
  return `package main\n\n${body}`;
}

async function executeGoCodeBlocks(
  ast: unknown,
  timeoutMs: number,
  ctx: RuntimeContext,
): Promise<CodeBlockExecutionResult | null> {
  const blocks = collectBlocks(ast, GO_SECTIONS, GO_FENCES);
  if (blocks.implementation.length === 0) return null;

  const started = Date.now();
  const dir = await mkdtemp(join(tmpdir(), 'mam-go-'));
  try {
    const file = join(dir, 'main.go');
    await writeFile(file, `${goProgram(allUnits(blocks))}\n`, 'utf8');
    const inputsFile = await prepareInputFile(dir, ctx.inputsJson);
    const env: NodeJS.ProcessEnv = { ...ctx.childEnv, MAM_INPUTS_FILE: inputsFile };
    const commands = goCommands(ctx.sourceEnv);

    for (const command of commands) {
      const outcome = await runRequest(ctx, command, ['run', file], timeoutMs, { env });
      if (spawnMissing(outcome)) continue;

      const parsed = parseAutoOutput(outcome.stdout);
      const status = isSuccessful(outcome, parsed) ? 'ok' : 'error';
      return {
        language: 'go',
        status,
        stdout: formatStdout(parsed.stdout),
        stderr: formatStderr(outcome.stderr),
        result: parsed.result,
        variables: parsed.variables,
        error: status === 'ok'
          ? undefined
          : (parsed.error || processError('go', outcome, timeoutMs, ctx.maxOutputBytes, command)),
        durationMs: Date.now() - started,
        ...truncationField(outcome),
      };
    }

    return {
      language: 'go',
      status: 'error',
      error: `go runtime not found (tried ${commands.join(', ')})`,
      durationMs: Date.now() - started,
    };
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}

// ---------------------------------------------------------------------------
// Rust
// ---------------------------------------------------------------------------

function rustCommands(sourceEnv: NodeJS.ProcessEnv): string[] {
  const configured = configuredCommand(sourceEnv, ['MAM_RUSTC']);
  return configured ? [configured] : ['rustc'];
}

function rustProgram(units: CodeUnit[]): string {
  const body = units.map((unit) => unit.value).join('\n\n');
  if (/\bfn\s+main\s*\(/.test(body)) return body;
  return `fn main() {\n${body}\n}`;
}

async function executeRustCodeBlocks(
  ast: unknown,
  timeoutMs: number,
  ctx: RuntimeContext,
): Promise<CodeBlockExecutionResult | null> {
  const blocks = collectBlocks(ast, RUST_SECTIONS, RUST_FENCES);
  if (blocks.implementation.length === 0) return null;

  const started = Date.now();
  const dir = await mkdtemp(join(tmpdir(), 'mam-rs-'));
  try {
    const file = join(dir, 'main.rs');
    const binary = join(dir, process.platform === 'win32' ? 'main.exe' : 'main');
    await writeFile(file, `${rustProgram(allUnits(blocks))}\n`, 'utf8');
    const inputsFile = await prepareInputFile(dir, ctx.inputsJson);
    const env: NodeJS.ProcessEnv = { ...ctx.childEnv, MAM_INPUTS_FILE: inputsFile };
    const commands = rustCommands(ctx.sourceEnv);

    for (const command of commands) {
      const compile = await runRequest(
        ctx,
        command,
        ['--edition=2021', '-O', file, '-o', binary],
        timeoutMs,
        { env },
      );
      if (spawnMissing(compile)) continue;

      const compileFailed = Boolean(
        compile.spawnError
        || compile.timedOut
        || compile.outputTruncated
        || compile.exitCode !== 0,
      );
      if (compileFailed) {
        return {
          language: 'rust',
          status: 'error',
          stdout: formatStdout(compile.stdout),
          stderr: formatStderr(compile.stderr),
          error: compileError('rust', compile, timeoutMs, ctx.maxOutputBytes, command),
          durationMs: Date.now() - started,
          ...truncationField(compile),
        };
      }

      const remaining = Math.max(1, timeoutMs - (Date.now() - started));
      const run = await runRequest(ctx, binary, [], remaining, { env });
      const parsed = parseAutoOutput(run.stdout);
      const status = isSuccessful(run, parsed) ? 'ok' : 'error';
      const stderr = formatStderr([compile.stderr, run.stderr].filter((value) => value.trim()).join('\n'));

      return {
        language: 'rust',
        status,
        stdout: formatStdout(parsed.stdout),
        stderr,
        result: parsed.result,
        variables: parsed.variables,
        error: status === 'ok'
          ? undefined
          : (parsed.error || processError('rust', run, remaining, ctx.maxOutputBytes, binary)),
        durationMs: Date.now() - started,
        ...truncationField(run),
      };
    }

    return {
      language: 'rust',
      status: 'error',
      error: `rust runtime not found (tried ${commands.join(', ')})`,
      durationMs: Date.now() - started,
    };
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}

// ---------------------------------------------------------------------------
// Discovery and public entry point
// ---------------------------------------------------------------------------

const DESCRIPTORS: Array<{
  language: CodeBlockLanguage;
  sections: string[];
  fences: string[];
  usesTypeScript?: boolean;
}> = [
  { language: 'python', sections: PYTHON_SECTIONS, fences: PYTHON_FENCES },
  { language: 'javascript', sections: NODE_SECTIONS, fences: NODE_FENCES, usesTypeScript: true },
  { language: 'shell', sections: SHELL_SECTIONS, fences: SHELL_FENCES },
  { language: 'powershell', sections: POWERSHELL_SECTIONS, fences: POWERSHELL_FENCES },
  { language: 'go', sections: GO_SECTIONS, fences: GO_FENCES },
  { language: 'rust', sections: RUST_SECTIONS, fences: RUST_FENCES },
];

/** Summary used by `mam run --dry-run`. */
export function describeCodeBlockSections(ast: unknown): CodeBlockSectionDescriptor[] {
  const result: CodeBlockSectionDescriptor[] = [];
  for (const descriptor of DESCRIPTORS) {
    const blocks = collectBlocks(ast, descriptor.sections, descriptor.fences);
    if (blocks.implementation.length === 0) continue;
    result.push({
      language: descriptor.usesTypeScript && hasTypeScript(blocks)
        ? 'typescript'
        : descriptor.language,
      blocks: blocks.implementation.length,
    });
  }
  return result;
}

/**
 * Execute every recognized code-block language in the module.
 *
 * Adapters run in a fixed order: Python, JavaScript/TypeScript, Shell,
 * PowerShell, Go, Rust. A module with no executable implementation blocks
 * returns an empty array and requires no runtime.
 */
export async function executeCodeBlockSections(
  ast: unknown,
  inputs: Record<string, unknown>,
  timeoutMs: number,
  options: CodeBlockRuntimeOptions = {},
): Promise<CodeBlockExecutionResult[]> {
  const ctx = createContext(inputs, options);
  const results: CodeBlockExecutionResult[] = [];
  const adapters = [
    executePythonCodeBlocks,
    executeNodeCodeBlocks,
    executeShellCodeBlocks,
    executePowerShellCodeBlocks,
    executeGoCodeBlocks,
    executeRustCodeBlocks,
  ];

  for (const adapter of adapters) {
    const result = await adapter(ast, timeoutMs, ctx);
    if (result) results.push(result);
  }
  return results;
}
