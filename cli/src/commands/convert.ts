/**
 * MAM Convert Command
 *
 * Converts what adopters already have (AGENTS.md, CLAUDE.md, skill files,
 * plain markdown) into a valid `.mam` module plus its byte-identical
 * `.mam.md` twin. The first-win principle: value in under two minutes,
 * conservative and predictable.
 *
 * Conversion rules (v1, deliberately conservative):
 *
 *   1. Markdown prose is kept as written (frontmatter removed, BOM stripped,
 *      line endings normalized to LF). A converter that rewrites prose is a
 *      liability, not a tool: the author can reorganize after it validates.
 *   2. Existing YAML frontmatter is parsed, stripped from the body, and merged
 *      with synthesized defaults. All output frontmatter is serialized with a
 *      YAML library, so titles/authors/descriptions with `:`, `#`, quotes, or
 *      newlines cannot break the document.
 *   3. Canonical `## Purpose` is guaranteed: if no exact `## Purpose` heading
 *      exists, one is inserted from the first paragraph (or title). It is
 *      never synthesized from nothing — empty source yields an explicit error.
 *   4. Type inference is `agent` when the evidence says agent (filename or
 *      headings mentioning role/goal/tools/handoff, CLAUDE.md by convention),
 *      otherwise `module`. Existing valid MAM `type` and `--type` are honored.
 *   5. Heading/paragraph extraction is fenced-code aware and ignores YAML
 *      frontmatter, so examples cannot corrupt title/purpose/type detection.
 *   6. The output must pass the same validator as `mam validate` with zero
 *      errors before anything is written. Warnings are surfaced, not hidden.
 *   7. Writes are atomic (temp file + rename) and emit both `<id>.mam` and a
 *      byte-identical `<id>.mam.md` twin. Existing files require `--force`.
 *
 * @module convert
 */
import { access, mkdir, readFile, readdir, rename, stat, unlink, writeFile } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { resolve, dirname, basename, join } from 'node:path';
import { userInfo } from 'node:os';
import { parse as parseYaml, stringify as stringifyYaml } from 'yaml';
import chalk from 'chalk';
import ora from 'ora';
import { MAMValidator } from './validate.js';

// ============================================================================
// Types
// ============================================================================

/** Module type the converter infers or accepts via --type. */
export type ConvertedType = 'agent' | 'module';

/** Standard MAM module types that may be preserved from existing frontmatter. */
const MAM_MODULE_TYPES = new Set([
  'module', 'agent', 'tool', 'memory', 'workflow', 'team', 'policy',
  'system', 'service', 'component', 'resource', 'interface', 'contract',
  'plugin', 'extension', 'runtime', 'package', 'repository', 'documentation',
]);

/** Options accepted by {@link convertCommand}. */
export interface ConvertOptions {
  /** Markdown file to convert. */
  file?: string;
  /** Output `.mam` path. Defaults to `<slug(source)>.mam` next to the source. */
  out?: string;
  /** Force a type instead of inferring. */
  type?: ConvertedType | 'auto';
  /** Override the frontmatter author. Defaults to existing metadata or OS user. */
  author?: string;
  /** Print the result instead of writing it. */
  dryRun?: boolean;
  /** Emit a JSON summary instead of human output. */
  json?: boolean;
  /** Verbose reporting. */
  verbose?: boolean;
  /** Overwrite existing output/twin files. */
  force?: boolean;
}

/** Failure entry for one file in a directory/batch conversion. */
export interface ConvertFailure {
  source: string;
  error: string;
}

/** Result of converting a directory (recursive Markdown batch). */
export interface ConvertDirectoryResult {
  success: boolean;
  directory: string;
  total: number;
  converted: number;
  failed: number;
  files: ConvertResult[];
  failures: ConvertFailure[];
}

/** Result of converting one file. */
export interface ConvertResult {
  /** Always true on a successful result (the command throws on failure). */
  success: boolean;
  /** Absolute source path. */
  source: string;
  /** Absolute canonical `.mam` output path. */
  output: string;
  /** Absolute `.mam.md` twin path (byte-identical to output). */
  twin: string;
  /** Assigned module type and why. */
  type: string;
  /** Reasons behind the type/metadata decisions. */
  typeReasons: string[];
  /** Whether the generated module passed full validation with zero errors. */
  valid: boolean;
  /** Validation errors, when invalid. */
  errors: string[];
  /** Validation warnings (non-blocking). */
  warnings: string[];
  /** Number of informational diagnostics. */
  info: number;
  /** Whether both files were written. */
  written: boolean;
  /** Whether the twin was written (always equals `written`). */
  twinWritten: boolean;
}

/** Parsed markdown source split into metadata and body. */
export interface ParsedMarkdownSource {
  /** Parsed YAML mapping, or an empty object when no frontmatter existed. */
  metadata: Record<string, unknown>;
  /** Markdown body with BOM/frontmatter removed and line endings normalized. */
  body: string;
  /** Whether the source started with a YAML frontmatter block. */
  hadFrontmatter: boolean;
}

// ============================================================================
// Markdown parsing helpers
// ============================================================================

interface FenceState {
  char: '`' | '~';
  length: number;
}

function stripBom(content: string): string {
  return content.replace(/^\uFEFF/, '');
}

function normalizeNewlines(content: string): string {
  return content.replace(/\r\n?/g, '\n');
}

function openFence(line: string): FenceState | null {
  const match = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
  if (!match) return null;
  const marker = match[1]!;
  const info = match[2] ?? '';
  // CommonMark: a backtick fence's info string cannot contain backticks.
  if (marker[0] === '`' && info.includes('`')) return null;
  return { char: marker[0] as '`' | '~', length: marker.length };
}

function closesFence(line: string, fence: FenceState): boolean {
  const match = /^ {0,3}(`{3,}|~{3,})[ \t]*$/.exec(line);
  if (!match) return false;
  const marker = match[1]!;
  return marker[0] === fence.char && marker.length >= fence.length;
}

function stripLeadingFrontmatterBlock(content: string): string {
  const normalized = normalizeNewlines(stripBom(content));
  const lines = normalized.split('\n');
  if (lines[0]?.trim() !== '---') return normalized;
  let end = -1;
  for (let i = 1; i < lines.length; i++) {
    if (lines[i]!.trim() === '---') {
      end = i;
      break;
    }
  }
  if (end === -1) return normalized;
  return lines.slice(end + 1).join('\n');
}

/**
 * Split optional YAML frontmatter from a markdown source. Throws on
 * unterminated/invalid/non-mapping frontmatter instead of silently creating a
 * second frontmatter block.
 */
export function splitMarkdownFrontmatter(content: string): ParsedMarkdownSource {
  const normalized = normalizeNewlines(stripBom(content));
  const lines = normalized.split('\n');
  if (lines[0]?.trim() !== '---') {
    return {
      metadata: {},
      body: normalized.replace(/^\n+/, ''),
      hadFrontmatter: false,
    };
  }

  let end = -1;
  for (let i = 1; i < lines.length; i++) {
    if (lines[i]!.trim() === '---') {
      end = i;
      break;
    }
  }
  if (end === -1) {
    throw new Error('Source has unterminated YAML frontmatter (missing closing ---).');
  }

  const yamlText = lines.slice(1, end).join('\n');
  let parsed: unknown;
  try {
    parsed = yamlText.trim() ? parseYaml(yamlText) : {};
  } catch (error) {
    throw new Error(`Source has invalid YAML frontmatter: ${(error as Error).message}`);
  }
  if (parsed === null || parsed === undefined) parsed = {};
  if (typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Source YAML frontmatter must be a mapping of fields, not a list or scalar.');
  }

  return {
    metadata: parsed as Record<string, unknown>,
    body: lines.slice(end + 1).join('\n').replace(/^\n+/, ''),
    hadFrontmatter: true,
  };
}

function bodyWithoutFrontmatter(content: string): string {
  return stripLeadingFrontmatterBlock(content);
}

/** All `## ` headings in the document, ignoring fenced code and frontmatter. */
export function extractHeadings(content: string): string[] {
  const lines = bodyWithoutFrontmatter(content).split('\n');
  const headings: string[] = [];
  let fence: FenceState | null = null;
  for (const line of lines) {
    if (fence) {
      if (closesFence(line, fence)) fence = null;
      continue;
    }
    const nextFence = openFence(line);
    if (nextFence) {
      fence = nextFence;
      continue;
    }
    const match = /^##\s+(.+)$/.exec(line);
    if (match) headings.push(match[1]!.trim());
  }
  return headings;
}

/** Frontmatter `id`: lowercase slug of the basename without markdown extensions. */
export function slugify(filename: string): string {
  const base = basename(filename).replace(/\.mam\.md$|\.mam$|\.md$|\.markdown$/i, '');
  const slug = base
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'converted-module';
}

/** First `# ` title outside fenced code/frontmatter, if any. */
export function extractTitle(content: string): string | null {
  const lines = bodyWithoutFrontmatter(content).split('\n');
  let fence: FenceState | null = null;
  for (const line of lines) {
    if (fence) {
      if (closesFence(line, fence)) fence = null;
      continue;
    }
    const nextFence = openFence(line);
    if (nextFence) {
      fence = nextFence;
      continue;
    }
    const match = /^#\s+(.+)$/.exec(line);
    if (match) return match[1]!.trim();
  }
  return null;
}

/** First non-empty, non-heading paragraph outside fences/frontmatter. */
export function extractFirstParagraph(content: string): string | null {
  const lines = bodyWithoutFrontmatter(content).split('\n');
  const paragraph: string[] = [];
  let started = false;
  let fence: FenceState | null = null;

  for (const line of lines) {
    if (fence) {
      if (closesFence(line, fence)) fence = null;
      continue;
    }
    const nextFence = openFence(line);
    if (nextFence) {
      if (started) break;
      fence = nextFence;
      continue;
    }

    const trimmed = line.trim();
    if (/^#{1,6}\s/.test(trimmed) || /^(?:---|\*\*\*|___)\s*$/.test(trimmed)) {
      if (started) break;
      continue;
    }
    if (!trimmed) {
      if (started) break;
      continue;
    }
    if (/^\s*([-*]|\d+\.)\s/.test(line) || /^\s*\|/.test(line)) {
      if (started) break;
      continue;
    }
    started = true;
    paragraph.push(trimmed);
  }
  return paragraph.length > 0 ? paragraph.join(' ') : null;
}

/** Whether a canonical `## Purpose` section already exists. */
export function hasPurpose(headings: string[]): boolean {
  return headings.some((h) => h.trim() === 'Purpose');
}

const AGENT_FILENAME = /(agent|claude|assistant|bot)/i;
const AGENT_HEADING = /^##\s+(role|goal|tools|handoff|capabilities|memory)\s*$/im;
const AGENT_KEYWORD = /\b(role|goal|handoff)\b.*:|[Tt]ools\s+(available|provided|you (have|can use))/;

function stripFencesAndFrontmatter(content: string): string {
  const lines = bodyWithoutFrontmatter(content).split('\n');
  const kept: string[] = [];
  let fence: FenceState | null = null;
  for (const line of lines) {
    if (fence) {
      if (closesFence(line, fence)) fence = null;
      continue;
    }
    const nextFence = openFence(line);
    if (nextFence) {
      fence = nextFence;
      continue;
    }
    kept.push(line);
  }
  return kept.join('\n');
}

/** Infer `agent` vs `module`, with reasons for transparency. */
export function inferType(filename: string, content: string): { type: ConvertedType; reasons: string[] } {
  const reasons: string[] = [];
  const base = basename(filename);
  if (AGENT_FILENAME.test(base)) reasons.push(`filename "${base}" suggests an agent`);
  const headings = extractHeadings(content);
  const agentHeading = headings.find((h) => AGENT_HEADING.test(`## ${h}`));
  if (agentHeading) reasons.push(`heading "## ${agentHeading}" is agent structure`);
  if (!agentHeading && AGENT_KEYWORD.test(stripFencesAndFrontmatter(content))) {
    reasons.push('body mentions role/goal/tools/handoff structure');
  }
  return reasons.length > 0 ? { type: 'agent', reasons } : { type: 'module', reasons: ['no agent signals; default module'] };
}

// ============================================================================
// Conversion
// ============================================================================

function renderModule(metadata: Record<string, unknown>, body: string): string {
  const yaml = stringifyYaml(metadata, { lineWidth: 0 }).trimEnd();
  const normalizedBody = body.endsWith('\n') ? body : `${body}\n`;
  return ['---', yaml, '---', '', normalizedBody].join('\n');
}

function isMeaningful(value: unknown): boolean {
  return value !== undefined && value !== null && !(typeof value === 'string' && value.trim() === '');
}

/** Wrap converted body in synthesized frontmatter (YAML-safe). */
export function buildModule(id: string, name: string, type: string, author: string, description: string, body: string): string {
  const tags = type === 'agent' ? ['agent', 'converted'] : ['converted'];
  const metadata: Record<string, unknown> = {
    id,
    name,
    version: '1.0.0',
    type,
    author,
    license: 'MIT',
    description,
    runtime: {
      language: 'python',
      version: '>=3.12',
    },
    tags,
  };
  return renderModule(metadata, body);
}

function insertPurpose(body: string, purposeText: string): string {
  const block = `## Purpose\n\n${purposeText}\n\n`;
  const leadingTitle = /^#\s+[^\n]*\n+/.exec(body);
  if (leadingTitle) {
    return leadingTitle[0] + block + body.slice(leadingTitle[0].length);
  }
  return block + body;
}

/** Convert one markdown file to `.mam` content (no I/O). */
export function convertContent(
  filename: string,
  content: string,
  author?: string,
  forcedType?: ConvertedType,
): { mam: string; type: string; reasons: string[]; metadata: Record<string, unknown> } {
  const parsed = splitMarkdownFrontmatter(content);
  const bodyIn = parsed.body;
  if (!bodyIn.trim()) {
    throw new Error('Source file is empty after removing frontmatter: refusing to synthesize a module from nothing.');
  }
  if (forcedType && forcedType !== 'agent' && forcedType !== 'module') {
    throw new Error(`Unsupported --type "${String(forcedType)}": expected agent or module.`);
  }

  const id = slugify(filename);
  const title = extractTitle(bodyIn) ?? id;
  const headings = extractHeadings(bodyIn);
  const inferred = inferType(filename, bodyIn);
  const reasons = [...inferred.reasons];

  let type: string;
  if (forcedType) {
    type = forcedType;
    reasons.push(`forced via --type ${forcedType}`);
  } else if (typeof parsed.metadata.type === 'string' && MAM_MODULE_TYPES.has(parsed.metadata.type)) {
    type = parsed.metadata.type;
    reasons.push(`preserved existing frontmatter type "${type}"`);
  } else {
    type = inferred.type;
    if (isMeaningful(parsed.metadata.type)) {
      reasons.push(`existing frontmatter type "${String(parsed.metadata.type)}" is not a MAM module type; inferred ${type}`);
    }
  }

  let body = bodyIn;
  if (!hasPurpose(headings)) {
    const first = extractFirstParagraph(bodyIn) ?? title;
    body = insertPurpose(body, first);
    reasons.push('inserted ## Purpose from the leading paragraph (none existed)');
  }

  const description = extractFirstParagraph(bodyIn) ?? title;
  const fallbackAuthor = defaultAuthor(author);
  const existing = parsed.metadata;
  const metadata: Record<string, unknown> = {};

  // Preserve all user metadata, but fill required MAM fields with synthesized defaults.
  metadata.id = isMeaningful(existing.id) ? existing.id : id;
  metadata.name = isMeaningful(existing.name) ? existing.name : title;
  metadata.version = isMeaningful(existing.version) ? existing.version : '1.0.0';
  metadata.type = isMeaningful(existing.type) && !forcedType ? String(existing.type) : type;
  // If existing type was non-MAM, replace it with the inferred type; forced type wins.
  if (!isMeaningful(existing.type) || forcedType || !MAM_MODULE_TYPES.has(String(existing.type))) {
    metadata.type = type;
  }
  metadata.author = isMeaningful(author) ? author : (isMeaningful(existing.author) ? existing.author : fallbackAuthor);
  metadata.license = isMeaningful(existing.license) ? existing.license : 'MIT';
  metadata.description = isMeaningful(existing.description) ? existing.description : description;
  metadata.runtime = isMeaningful(existing.runtime)
    ? existing.runtime
    : { language: 'python', version: '>=3.12' };
  metadata.tags = Array.isArray(existing.tags)
    ? existing.tags
    : (type === 'agent' ? ['agent', 'converted'] : ['converted']);

  for (const [key, value] of Object.entries(existing)) {
    if (!(key in metadata)) metadata[key] = value;
  }

  return { mam: renderModule(metadata, body), type: String(metadata.type), reasons, metadata };
}

/** Default author: flag, else OS user, else explicit unknown. */
export function defaultAuthor(flag?: string): string {
  if (flag?.trim()) return flag.trim();
  try {
    const name = userInfo().username?.trim();
    if (name) return name;
  } catch {
    // Sandboxed or unusual environments have no user info; fall through.
  }
  return 'unknown';
}

// ============================================================================
// File I/O
// ============================================================================

async function pathExists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

async function writeFileAtomic(path: string, content: string): Promise<void> {
  const dir = dirname(path);
  await mkdir(dir, { recursive: true });
  const temp = join(dir, `.${basename(path)}.${process.pid}.${randomBytes(8).toString('hex')}.tmp`);
  try {
    await writeFile(temp, content, { encoding: 'utf-8', flag: 'wx' });
    await rename(temp, path);
  } catch (error) {
    await unlink(temp).catch(() => undefined);
    throw error;
  }
}

function assertMarkdownSource(source: string): void {
  if (/\.mam(?:\.md)?$/i.test(source)) {
    throw new Error('Input is already a MAM module/twin (.mam or .mam.md); convert the original Markdown source instead.');
  }
  if (!/\.(?:md|markdown)$/i.test(source)) {
    throw new Error('Input must be a Markdown file (.md or .markdown).');
  }
}

function normalizeOutputPath(out: string | undefined, source: string): string {
  const output = out ? resolve(out) : join(dirname(source), `${slugify(source)}.mam`);
  if (!/\.mam$/i.test(output) || /\.mam\.md$/i.test(output)) {
    throw new Error('Output path must end with .mam; the .mam.md twin is written automatically.');
  }
  return output;
}

function formatValidationDiagnostic(diagnostic: { severity: string; ruleId: string; line?: number; message: string }): string {
  const line = diagnostic.line ? `:${diagnostic.line}` : '';
  return `${diagnostic.severity} ${diagnostic.ruleId}${line}: ${diagnostic.message}`;
}

// ============================================================================
// Command
// ============================================================================

/** Convert one already-resolved Markdown file (no console/spinner output). */
async function convertOneFile(options: ConvertOptions, source: string): Promise<{ result: ConvertResult; mam: string }> {
  assertMarkdownSource(source);
  const content = await readFile(source, 'utf-8');
  const forced = options.type && options.type !== 'auto' ? options.type : undefined;

  const { mam, type, reasons } = convertContent(source, content, options.author, forced);
  const output = normalizeOutputPath(options.out, source);
  const twin = `${output}.md`;

  if (!options.dryRun && !options.force) {
    const existing: string[] = [];
    if (await pathExists(output)) existing.push(output);
    if (await pathExists(twin)) existing.push(twin);
    if (existing.length > 0) {
      throw new Error(`Refusing to overwrite existing file(s) without --force: ${existing.join(', ')}`);
    }
  }

  const validator = new MAMValidator({ quiet: true });
  await validator.loadConfig();
  const validation = await validator.validateContent(mam, output, {
    file: output,
    format: 'text',
    level: 'schema',
    quiet: true,
  });
  const errors = validation.diagnostics
    .filter((d) => d.severity === 'error')
    .map(formatValidationDiagnostic);
  const warnings = validation.diagnostics
    .filter((d) => d.severity === 'warning')
    .map(formatValidationDiagnostic);
  const info = validation.diagnostics.filter((d) => d.severity === 'info').length;
  const valid = errors.length === 0;

  if (!valid) {
    const detail = errors.slice(0, 5).join('; ');
    throw new Error(`Converted output does not validate (${errors.length} error(s)): ${detail}`);
  }

  if (!options.dryRun) {
    await writeFileAtomic(output, mam);
    await writeFileAtomic(twin, mam);
  }

  return {
    mam,
    result: {
      success: true,
      source,
      output,
      twin,
      type,
      typeReasons: reasons,
      valid,
      errors,
      warnings,
      info,
      written: !options.dryRun,
      twinWritten: !options.dryRun,
    },
  };
}

const SKIP_CONVERT_DIRS = new Set(['node_modules', '.git', 'dist', 'build', '.mam-cache', '.turbo', 'coverage']);

async function discoverMarkdownFiles(root: string): Promise<string[]> {
  const files: string[] = [];
  const walk = async (dir: string): Promise<void> => {
    const entries = await readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (!SKIP_CONVERT_DIRS.has(entry.name)) await walk(full);
        continue;
      }
      if (!entry.isFile()) continue;
      if (/\.mam\.md$/i.test(entry.name)) continue;
      if (/\.(?:md|markdown)$/i.test(entry.name)) files.push(full);
    }
  };
  await walk(root);
  return files.sort();
}

async function convertDirectory(options: ConvertOptions, directory: string): Promise<ConvertDirectoryResult> {
  if (options.out) throw new Error('--out cannot be combined with directory conversion; outputs are written beside each source.');
  const sources = await discoverMarkdownFiles(directory);
  if (sources.length === 0) {
    throw new Error(`No Markdown files (.md/.markdown) found under ${directory}`);
  }
  const files: ConvertResult[] = [];
  const failures: ConvertFailure[] = [];
  for (const source of sources) {
    try {
      files.push((await convertOneFile(options, source)).result);
    } catch (error) {
      failures.push({ source, error: (error as Error).message });
    }
  }
  return {
    success: failures.length === 0,
    directory,
    total: sources.length,
    converted: files.length,
    failed: failures.length,
    files,
    failures,
  };
}

/** Convert a markdown file (or recursive directory) to `.mam` + `.mam.md`. */
export async function convertCommand(options: ConvertOptions): Promise<ConvertResult | ConvertDirectoryResult> {
  const spinner = options.json ? null : ora('Converting to .mam...').start();
  try {
    if (!options.file) throw new Error('No input file. Usage: mam convert <file> [-o out.mam]');
    const source = resolve(options.file);
    // Reject MAM/twin extensions before touching the filesystem so a missing
    // `.mam.md` still gets the actionable "already a MAM" explanation.
    if (/\.mam(?:\.md)?$/i.test(source)) assertMarkdownSource(source);
    const info = await stat(source);

    if (info.isDirectory()) {
      const result = await convertDirectory(options, source);
      if (options.json) {
        console.log(JSON.stringify(result, null, 2));
      } else {
        spinner?.succeed(chalk.green(
          `Converted ${result.converted}/${result.total} file(s) under ${result.directory}`,
        ));
        for (const file of result.files) {
          if (options.verbose) {
            console.log(chalk.dim(`  · ${file.source} → ${file.output} (+ twin)`));
            file.typeReasons.forEach((r) => console.log(chalk.dim(`      ${r}`)));
          }
          if (options.dryRun) console.log(file.output);
        }
        for (const failure of result.failures) {
          console.log(chalk.red(`  ✖ ${failure.source}: ${failure.error}`));
        }
      }
      return result;
    }

    const outcome = await convertOneFile(options, source);
    const result = outcome.result;
    if (options.json) {
      console.log(JSON.stringify(result, null, 2));
    } else {
      spinner?.succeed(chalk.green(`Converted to ${result.type} → ${result.output} (+ twin, valid, ${result.typeReasons.length} note(s))`));
      if (options.verbose) result.typeReasons.forEach((r) => console.log(chalk.dim(`  · ${r}`)));
      if (result.warnings.length > 0) {
        result.warnings.forEach((w) => console.log(chalk.yellow(`  ! ${w}`)));
      }
      if (options.dryRun) console.log(outcome.mam);
    }
    return result;
  } catch (error) {
    const message = (error as Error).message;
    spinner?.fail(chalk.red(`Convert failed: ${message}`));
    if (options.json) {
      console.log(JSON.stringify({
        success: false,
        valid: false,
        written: false,
        twinWritten: false,
        errors: [message],
        error: message,
      }));
    }
    throw error;
  }
}
