#!/usr/bin/env node
/**
 * Measure external adoption signals for MAM without manufacturing evidence.
 *
 * Unauthenticated sources (GitHub repo metadata, Open VSX, npm registry)
 * are queried directly. GitHub code search requires GITHUB_TOKEN; when the
 * token is absent the metric is reported as `not_measured` rather than zero.
 *
 * Usage:
 *   node tools/adoption/measure-adoption.mjs
 *   node tools/adoption/measure-adoption.mjs --markdown
 *   node tools/adoption/measure-adoption.mjs --out adoption.json
 */

import { writeFile } from 'node:fs/promises';

const DEFAULT_TIMEOUT_MS = 20_000;
const LINGUIST_THRESHOLD = 200;

function parseArgs(argv) {
  const options = { markdown: false, out: null, timeoutMs: DEFAULT_TIMEOUT_MS };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--markdown') options.markdown = true;
    else if (arg === '--out') options.out = argv[++index] ?? null;
    else if (arg === '--timeout-ms') {
      const parsed = Number(argv[++index]);
      if (!Number.isFinite(parsed) || parsed <= 0) throw new Error('--timeout-ms must be a positive number');
      options.timeoutMs = parsed;
    } else if (arg === '--help' || arg === '-h') {
      console.log('Usage: node tools/adoption/measure-adoption.mjs [--markdown] [--out <file>] [--timeout-ms <ms>]');
      process.exit(0);
    } else {
      throw new Error(`Unknown option: ${arg}`);
    }
  }
  return options;
}

async function getJson(url, options = {}) {
  const { timeoutMs = DEFAULT_TIMEOUT_MS, headers = {} } = options;
  try {
    const response = await fetch(url, {
      headers: { 'User-Agent': 'MAM-adoption-measurement', Accept: 'application/json', ...headers },
      signal: AbortSignal.timeout(timeoutMs),
    });
    const text = await response.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = null;
    }
    return { ok: response.ok, status: response.status, data, error: response.ok ? null : `HTTP ${response.status}` };
  } catch (error) {
    return { ok: false, status: null, data: null, error: String(error?.message ?? error) };
  }
}

async function measureGitHub(token, timeoutMs) {
  const baseHeaders = token ? { Authorization: `Bearer ${token}` } : {};
  const repoResponse = await getJson('https://api.github.com/repos/tcp-ecosystems/MAM', {
    timeoutMs,
    headers: baseHeaders,
  });
  const repository = repoResponse.ok
    ? {
        fullName: repoResponse.data.full_name,
        stars: repoResponse.data.stargazers_count,
        forks: repoResponse.data.forks_count,
        openIssues: repoResponse.data.open_issues_count,
        defaultBranch: repoResponse.data.default_branch,
      }
    : { error: repoResponse.error, status: repoResponse.status };

  const topicResponse = await getJson(
    'https://api.github.com/search/repositories?q=topic:mam-lang&per_page=100&sort=updated&order=desc',
    { timeoutMs, headers: baseHeaders },
  );
  const topicSearch = topicResponse.ok
    ? {
        status: 'measured',
        totalCount: topicResponse.data.total_count,
        sample: (topicResponse.data.items ?? []).map((item) => ({
          fullName: item.full_name,
          htmlUrl: item.html_url,
          stars: item.stargazers_count,
          updatedAt: item.updated_at,
        })),
      }
    : { status: 'error', statusCode: topicResponse.status, error: topicResponse.error };

  let codeSearch;
  if (!token) {
    codeSearch = {
      status: 'not_measured',
      reason: 'GITHUB_TOKEN or GH_TOKEN is not configured; GitHub code search requires authentication',
    };
  } else {
    const files = new Map();
    let totalCount = null;
    let pagesFetched = 0;
    let page = 1;
    let error = null;
    while (page <= 10 && pagesFetched < 10) {
      const query = encodeURIComponent('extension:mam');
      const response = await getJson(
        `https://api.github.com/search/code?q=${query}&per_page=100&page=${page}`,
        { timeoutMs, headers: baseHeaders },
      );
      if (!response.ok) {
        error = response.error;
        break;
      }
      totalCount = response.data.total_count;
      pagesFetched += 1;
      for (const item of response.data.items ?? []) {
        const repo = item.repository?.full_name;
        if (repo) files.set(repo, { fullName: repo, htmlUrl: item.repository.html_url });
      }
      if ((response.data.items ?? []).length < 100) break;
      if (totalCount !== null && pagesFetched * 100 >= totalCount) break;
      page += 1;
    }
    const repositories = [...files.values()].sort((a, b) => a.fullName.localeCompare(b.fullName));
    const own = new Set(['tcp-ecosystems/MAM', 'tcp-ecosystem/MAM']);
    const external = repositories.filter((repo) => !own.has(repo.fullName));
    codeSearch = {
      status: error ? 'error' : 'measured',
      query: 'extension:mam',
      totalFiles: totalCount,
      pagesFetched,
      uniqueRepositoriesSampled: repositories.length,
      externalRepositoriesSampled: external.length,
      repositories,
      ...(error ? { error } : {}),
    };
  }

  return { repository, topicSearch, codeSearch };
}

async function measureOpenVsx(timeoutMs) {
  const response = await getJson('https://open-vsx.org/api/arkhangellifejiggy/mam-language', { timeoutMs });
  if (!response.ok) return { status: 'error', statusCode: response.status, error: response.error };
  return {
    status: 'measured',
    namespace: 'arkhangellifejiggy',
    extension: 'mam-language',
    version: response.data.version ?? null,
    downloads: response.data.downloadCount ?? null,
    timestamp: response.data.timestamp ?? null,
  };
}

async function measureNpm(timeoutMs) {
  const registry = await getJson('https://registry.npmjs.org/@mam%2fcli', { timeoutMs });
  const downloads = await getJson('https://api.npmjs.org/downloads/point/last-week/@mam/cli', { timeoutMs });
  return {
    status: 'measured',
    package: '@mam/cli',
    registryStatus: registry.status,
    published: registry.ok,
    version: registry.ok ? registry.data['dist-tags']?.latest ?? null : null,
    weeklyDownloads: downloads.ok ? downloads.data.downloads ?? null : null,
    downloadsError: downloads.ok ? null : downloads.error,
  };
}

async function measureHub(timeoutMs) {
  const health = await getJson('https://mam-hub.onrender.com/healthz', { timeoutMs });
  if (!health.ok) {
    return { status: 'unreachable', health: { statusCode: health.status, error: health.error } };
  }
  const modules = await getJson('https://mam-hub.onrender.com/modules?limit=100', { timeoutMs });
  let moduleCount = null;
  if (modules.ok && modules.data) {
    const payload = modules.data;
    if (Array.isArray(payload)) moduleCount = payload.length;
    else if (Array.isArray(payload.modules)) moduleCount = payload.modules.length;
    else if (Array.isArray(payload.items)) moduleCount = payload.items.length;
    else if (typeof payload.total === 'number') moduleCount = payload.total;
    else if (typeof payload.count === 'number') moduleCount = payload.count;
  }
  return {
    status: 'measured',
    health: health.data,
    modules: { statusCode: modules.status, count: moduleCount, error: modules.error },
  };
}

function buildReport(parts) {
  const { github, openvsx, npm, hub } = parts;
  const codeSearch = github.codeSearch;
  const externalRepos = codeSearch.status === 'measured' ? codeSearch.externalRepositoriesSampled : null;
  const measured = codeSearch.status === 'measured';
  return {
    schemaVersion: 1,
    measuredAt: new Date().toISOString(),
    sources: { github, openvsx, npm, hub },
    metrics: {
      githubStars: github.repository.stars ?? null,
      githubForks: github.repository.forks ?? null,
      githubMamTopicRepositories: github.topicSearch.status === 'measured' ? github.topicSearch.totalCount : null,
      githubCodeSearchFiles: measured ? codeSearch.totalFiles : null,
      externalMamRepositoriesSampled: externalRepos,
      openVsxVersion: openvsx.version ?? null,
      openVsxDownloads: openvsx.downloads ?? null,
      npmCliPublished: npm.published,
      npmCliWeeklyDownloads: npm.weeklyDownloads,
      hubStatus: hub.status,
      hubModules: hub.modules?.count ?? null,
    },
    linguist: {
      thresholdPublicRepositories: LINGUIST_THRESHOLD,
      observedExternalRepositories: externalRepos,
      measured,
      gateMet: measured && externalRepos !== null ? externalRepos >= LINGUIST_THRESHOLD : false,
      note: measured
        ? 'Count is from the sampled GitHub code-search pages; fetch all pages before opening a Linguist PR.'
        : 'GitHub code search is not configured; external repository usage is unmeasured, not zero.',
    },
  };
}

function renderMarkdown(report) {
  const m = report.metrics;
  const rows = [
    ['Measured at', report.measuredAt],
    ['GitHub stars / forks', `${m.githubStars ?? 'n/a'} / ${m.githubForks ?? 'n/a'}`],
    ['GitHub topic:mam-lang repositories', m.githubMamTopicRepositories ?? 'n/a'],
    ['GitHub extension:mam files', m.githubCodeSearchFiles ?? 'not measured'],
    ['External .mam repositories sampled', m.externalMamRepositoriesSampled ?? 'not measured'],
    ['Open VSX version', m.openVsxVersion ?? 'n/a'],
    ['Open VSX downloads', m.openVsxDownloads ?? 'n/a'],
    ['npm @mam/cli published', m.npmCliPublished ? 'yes' : 'no'],
    ['npm @mam/cli weekly downloads', m.npmCliWeeklyDownloads ?? 'n/a'],
    ['Hub status', m.hubStatus],
    ['Hub modules', m.hubModules ?? 'n/a'],
    ['Linguist gate (200 public repos)', report.linguist.gateMet ? 'MET' : 'NOT MET'],
  ];
  const lines = ['# MAM External Adoption Measurement', ''];
  lines.push(`> Generated ${report.measuredAt} by \`tools/adoption/measure-adoption.mjs\`.`);
  lines.push('> Values are observations; unmeasured fields are never reported as zero.', '');
  lines.push('| Metric | Value |');
  lines.push('|--------|-------|');
  for (const [key, value] of rows) lines.push(`| ${key} | ${value} |`);
  lines.push('');
  if (!report.linguist.measured) {
    lines.push(`**Linguist status:** ${report.linguist.note}`);
    lines.push('');
  }
  if (report.sources.github.codeSearch.status === 'not_measured') {
    lines.push(`**Code search:** ${report.sources.github.codeSearch.reason}`);
    lines.push('');
  }
  for (const [name, source] of Object.entries(report.sources)) {
    if (source.error || source.status === 'error' || source.status === 'unreachable') {
      lines.push(`- Source \`${name}\`: ${source.error ?? source.status}`);
    }
  }
  return lines.join('\n').trimEnd() + '\n';
}

const options = parseArgs(process.argv.slice(2));
const token = process.env.GITHUB_TOKEN?.trim() || process.env.GH_TOKEN?.trim() || null;
const [github, openvsx, npm, hub] = await Promise.all([
  measureGitHub(token, options.timeoutMs),
  measureOpenVsx(options.timeoutMs),
  measureNpm(options.timeoutMs),
  measureHub(options.timeoutMs),
]);
const report = buildReport({ github, openvsx, npm, hub });
const output = options.markdown ? renderMarkdown(report) : JSON.stringify(report, null, 2) + '\n';
if (options.out) {
  await writeFile(options.out, output, 'utf8');
  console.error(`wrote ${options.out}`);
} else {
  process.stdout.write(output);
}
