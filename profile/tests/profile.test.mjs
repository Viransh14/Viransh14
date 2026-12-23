import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { validateSvgBasic, escapeXml, wrapText } from '../lib/xml.mjs';
import { computeLanguageGrid, computeStreaks, scaleLogBlocks } from '../lib/stats.mjs';
import { processPortrait } from '../lib/portrait.mjs';
import { generateAccentShades, contrastRatio, buildTheme } from '../lib/palette.mjs';
import { renderStatsCard } from '../lib/cards/stats.mjs';
import { createSampleData, createUnavailableData, fetchGitHubData } from '../fetch.mjs';
import { renderAll } from '../render.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');
const CARDS_DIR = path.join(ROOT, 'profile', 'cards');
const CONFIG_PATH = path.join(ROOT, 'profile', 'config.json');
const README_PATH = path.join(ROOT, 'README.md');
const WORKFLOW_PATH = path.join(ROOT, '.github', 'workflows', 'profile-cards.yml');

async function loadConfig() {
  return JSON.parse(await readFile(CONFIG_PATH, 'utf8'));
}

test('XML escaping sanitizes all special XML characters and validator distinguishes attributes from text', () => {
  const escaped = escapeXml(`A & B < C > "D" 'E'`);
  assert.equal(escaped, 'A &amp; B &lt; C &gt; &quot;D&quot; &apos;E&apos;');

  const safeText = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><text>readonly=true</text></svg>`;
  assert.deepEqual(validateSvgBasic(safeText), []);

  const badHandler = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect onload="x"/></svg>`;
  assert.ok(validateSvgBasic(badHandler).length > 0);

  const badRelUrl = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><image href="other.png"/></svg>`;
  assert.ok(validateSvgBasic(badRelUrl).length > 0);

  const wrapped = wrapText('a superlongword', 6, 2);
  assert.ok(wrapped.every((line) => line.length <= 6), `Expected lines <= 6 chars, got ${JSON.stringify(wrapped)}`);
});

test('All generated SVG cards pass strict XML, no-JS, no-external-resource, and reduced-motion checks', async () => {
  const files = (await readdir(CARDS_DIR)).filter((f) => f.endsWith('.svg'));
  assert.ok(files.length >= 22, `Expected at least 22 SVG cards, got ${files.length}`);

  for (const file of files) {
    const svg = await readFile(path.join(CARDS_DIR, file), 'utf8');
    const errors = validateSvgBasic(svg);
    assert.deepEqual(errors, [], `${file} failed validation: ${errors.join('; ')}`);
    assert.ok(svg.includes('prefers-reduced-motion: reduce'), `${file} missing reduced-motion rule`);
    assert.ok(svg.includes('@keyframes'), `${file} missing CSS @keyframes`);
    assert.ok(svg.includes('12s'), `${file} should use 12s animation cycle (within 10-14s)`);
    assert.ok(!/animation[^;]*ease-in\b/.test(svg), `${file} must not use ease-in`);
    assert.ok(!/transition\s*:\s*all\b/.test(svg), `${file} must not use transition: all`);
    assert.ok(svg.includes('data:font/woff2;base64,'), `${file} should embed subsetted JetBrains Mono`);
    assert.ok(
      !/<(?:g|rect|text|circle|path)[^>]*class="[^"]*anim-done[^"]*"[^>]*transform="translate/.test(svg) &&
        !/<(?:g|rect|text|circle|path)[^>]*transform="translate[^>]*class="[^"]*anim-done[^"]*"/.test(svg),
      `${file} must not combine SVG transform="translate(...)" with animated class .anim-done on the same node`,
    );
    const waveRuleStart = /@keyframes\s+(?:pReveal|langWave)\d+\s*\{/g;
    let wm;
    while ((wm = waveRuleStart.exec(svg)) !== null) {
      let depth = 1;
      let pos = wm.index + wm[0].length;
      while (pos < svg.length && depth > 0) {
        if (svg[pos] === '{') depth += 1;
        else if (svg[pos] === '}') depth -= 1;
        pos += 1;
      }
      const block = svg.slice(wm.index, pos);
      assert.ok(
        !/\bscale\s*\(/.test(block),
        `${file} must animate grid wave bands with opacity only (found scale() in ${wm[0].trim()})`,
      );
    }
  }
});

test('Header card has exact 1280x420 dimensions and portrait renders 40x40 grid with 7 shades', async () => {
  const config = await loadConfig();
  const portrait = await processPortrait(ROOT, config.visual.portrait);
  assert.equal(portrait.width, 40);
  assert.equal(portrait.height, 40);
  assert.equal(portrait.cells.length, 1600);
  assert.ok(portrait.foregroundCount > 400, 'Portrait should preserve substantial foreground pixels');

  const usedShades = new Set(portrait.cells.filter((c) => !c.isBg).map((c) => c.shade));
  assert.ok(usedShades.size >= 5, `Expected broad shade distribution across 7 shades, got ${usedShades.size}`);
  for (const s of usedShades) {
    assert.ok(s >= 0 && s <= 6, `Invalid shade index ${s}`);
  }

  const darkHeader = await readFile(path.join(CARDS_DIR, 'header-dark.svg'), 'utf8');
  assert.ok(darkHeader.includes('viewBox="0 0 1280 420"'));
  assert.ok(darkHeader.includes('width="1280" height="420"'));

  const darkShades = generateAccentShades('dark', config.visual.themes.dark);
  const lightShades = generateAccentShades('light', config.visual.themes.light);
  assert.equal(darkShades.length, 7);
  assert.equal(lightShades.length, 7);
  assert.ok(contrastRatio(config.visual.themes.dark.textPrimary, config.visual.themes.dark.card) >= 7);
  assert.ok(contrastRatio(config.visual.themes.light.textPrimary, config.visual.themes.light.card) >= 7);
});

test('Language grid rounding always yields EXACTLY 100 squares including tiny shares and handles empty input', () => {
  const tricky = computeLanguageGrid([
    { name: 'TypeScript', bytes: 333 },
    { name: 'Python', bytes: 333 },
    { name: 'JavaScript', bytes: 333 },
    { name: 'Shell', bytes: 1 },
  ]);
  assert.equal(tricky.totalSquares, 100);
  assert.equal(tricky.cells.length, 100);
  assert.equal(tricky.items.reduce((s, i) => s + i.squares, 0), 100);

  const many = computeLanguageGrid([
    { name: 'A', bytes: 500 },
    { name: 'B', bytes: 200 },
    { name: 'C', bytes: 100 },
    { name: 'D', bytes: 60 },
    { name: 'E', bytes: 50 },
    { name: 'F', bytes: 40 },
    { name: 'G', bytes: 30 },
    { name: 'H', bytes: 20 },
  ]);
  assert.equal(many.totalSquares, 100);
  assert.ok(many.items.some((i) => i.name === 'Other'));

  const empty = computeLanguageGrid([]);
  assert.equal(empty.totalSquares, 0);
  assert.deepEqual(empty.cells, []);
});

test('Logarithmic tower scaling maps zero to 0, positive small values to >= 1, and max to maxBlocks', () => {
  assert.equal(scaleLogBlocks(0, 500, 10), 0);
  assert.equal(scaleLogBlocks(1, 500, 10), 1);
  assert.equal(scaleLogBlocks(500, 500, 10), 10);
  assert.ok(scaleLogBlocks(15, 500, 10) > 1 && scaleLogBlocks(15, 500, 10) < 10);
});

test('Streak calculation handles incomplete current day without breaking active streak', () => {
  const calendar = {
    totalContributions: 12,
    weeks: [
      {
        contributionDays: [
          { date: '2026-12-18', contributionCount: 2, weekday: 5 },
          { date: '2026-12-19', contributionCount: 0, weekday: 6 },
          { date: '2026-12-20', contributionCount: 1, weekday: 0 },
          { date: '2026-12-21', contributionCount: 3, weekday: 1 },
          { date: '2026-12-22', contributionCount: 6, weekday: 2 },
          { date: '2026-12-23', contributionCount: 0, weekday: 3 }, // incomplete today
        ],
      },
    ],
  };
  const streaks = computeStreaks(calendar, '2026-12-23');
  assert.equal(streaks.total, 12);
  assert.equal(streaks.currentStreak.length, 3);
  assert.equal(streaks.currentStreak.start, '2026-12-20');
  assert.equal(streaks.currentStreak.end, '2026-12-22');
  assert.equal(streaks.longestStreak.length, 3);
  assert.equal(streaks.longestDates.size, 3);

  const broken = computeStreaks(
    {
      totalContributions: 2,
      weeks: [
        {
          contributionDays: [
            { date: '2026-12-21', contributionCount: 2, weekday: 1 },
            { date: '2026-12-22', contributionCount: 0, weekday: 2 },
            { date: '2026-12-23', contributionCount: 0, weekday: 3 },
          ],
        },
      ],
    },
    '2026-12-23',
  );
  assert.equal(broken.currentStreak.length, 0);
  assert.equal(broken.longestStreak.length, 1);
});

test('Missing token sample and unavailable states are explicitly labelled and never throw', async () => {
  const config = await loadConfig();
  const sample = createSampleData(config);
  assert.equal(sample.source, 'sample');
  assert.equal(sample.isSample, true);
  assert.equal(sample.isUnavailable, false);

  const unavailable = createUnavailableData(config, 'No token');
  assert.equal(unavailable.source, 'unavailable');
  assert.equal(unavailable.isUnavailable, true);
  assert.equal(unavailable.stats.commits, null);

  const theme = buildTheme('dark', config.visual.themes.dark);
  const sampleStatsSvg = renderStatsCard({ config, data: sample, theme, fontCss: '' });
  assert.ok(sampleStatsSvg.includes('SAMPLE DATA'), 'Sample mode stats card must display SAMPLE DATA badge');

  const unavailableStatsSvg = renderStatsCard({ config, data: unavailable, theme, fontCss: '' });
  assert.ok(unavailableStatsSvg.includes('UNAVAILABLE'), 'Unavailable mode stats card must display UNAVAILABLE badge');
});

test('GraphQL fetcher paginates repositories and aggregates stars and languages', async () => {
  const config = await loadConfig();
  const calls = [];
  const mockFetch = async (_url, init) => {
    const { query, variables } = JSON.parse(init.body);
    calls.push({ query, variables });

    if (query.includes('ProfileOverview')) {
      return new Response(
        JSON.stringify({
          data: {
            user: {
              login: 'Viransh14',
              name: 'Viransh Jain',
              url: 'https://github.com/Viransh14',
              followers: { totalCount: 2 },
              pullRequests: { totalCount: 5 },
              issues: { totalCount: 3 },
              repositories: { totalCount: 2 },
              contributionsCollection: {
                totalCommitContributions: 40,
                totalPullRequestContributions: 5,
                totalIssueContributions: 3,
                restrictedContributionsCount: 2,
                contributionCalendar: { totalContributions: 50, weeks: [] },
              },
            },
          },
        }),
        { status: 200 },
      );
    }

    if (query.includes('ProfileRepos') && !variables.cursor) {
      return new Response(
        JSON.stringify({
          data: {
            user: {
              repositories: {
                totalCount: 2,
                pageInfo: { hasNextPage: true, endCursor: 'cursor-1' },
                nodes: [
                  {
                    name: 'RepoA',
                    url: 'https://github.com/Viransh14/RepoA',
                    description: 'A & B',
                    stargazerCount: 3,
                    forkCount: 0,
                    pushedAt: '2026-12-01T00:00:00Z',
                    primaryLanguage: { name: 'TypeScript', color: '#3178C6' },
                    languages: {
                      pageInfo: { hasNextPage: false, endCursor: null },
                      edges: [{ size: 1000, node: { name: 'TypeScript', color: '#3178C6' } }],
                    },
                  },
                ],
              },
            },
          },
        }),
        { status: 200 },
      );
    }

    return new Response(
      JSON.stringify({
        data: {
          user: {
            repositories: {
              totalCount: 2,
              pageInfo: { hasNextPage: false, endCursor: null },
              nodes: [
                {
                  name: 'RepoB',
                  url: 'https://github.com/Viransh14/RepoB',
                  description: null,
                  stargazerCount: 2,
                  forkCount: 1,
                  pushedAt: '2026-12-02T00:00:00Z',
                  primaryLanguage: { name: 'Python', color: '#3572A5' },
                  languages: {
                    pageInfo: { hasNextPage: false, endCursor: null },
                    edges: [{ size: 500, node: { name: 'Python', color: '#3572A5' } }],
                  },
                },
              ],
            },
          },
        },
      }),
      { status: 200 },
    );
  };

  const result = await fetchGitHubData(config, 'fake-token-for-unit-test', mockFetch);
  assert.equal(result.source, 'live');
  assert.equal(result.stats.stars, 5);
  assert.equal(result.stats.commits, 40);
  assert.equal(result.stats.restrictedContributions, 2);
  assert.equal(result.stats.repositories, 2);
  assert.equal(result.repositories.length, 2);
  assert.equal(result.languages[0].name, 'TypeScript');
  assert.equal(result.languages[1].name, 'Python');
  assert.equal(calls.length, 3);
});

test('README uses GitHub-compatible picture elements, valid image paths, and omits unconfigured contact links', async () => {
  const config = await loadConfig();
  const readme = await readFile(README_PATH, 'utf8');

  assert.ok(readme.includes('prefers-color-scheme: dark'));
  assert.ok(readme.includes('prefers-color-scheme: light'));
  assert.ok(!/<script/i.test(readme));
  assert.ok(!/<style/i.test(readme));

  // Verify every referenced card path exists in profile/cards/ and cache-buster hash matches.
  const refs = [...readme.matchAll(/(?:src|srcset)="(profile\/cards\/([^"?]+\.svg)(?:\?v=([0-9a-f]{8}))?)"/g)];
  assert.ok(refs.length >= 20, `Expected >=20 card refs in README, got ${refs.length}`);
  const cardFiles = new Set(await readdir(CARDS_DIR));
  for (const [, , fileName, hash] of refs) {
    assert.ok(cardFiles.has(fileName), `Missing card referenced in README: profile/cards/${fileName}`);
    if (hash) {
      const content = await readFile(path.join(CARDS_DIR, fileName), 'utf8');
      const expectedHash = createHash('sha256').update(content).digest('hex').slice(0, 8);
      assert.equal(hash, expectedHash, `Cache-buster hash mismatch for ${fileName}`);
    }
  }

  // Verify project links match config.
  for (const proj of config.featuredProjects) {
    assert.ok(readme.includes(`href="${proj.url}"`), `Missing project link: ${proj.url}`);
  }

  // Unconfigured links must be omitted.
  const unconfigured = config.contact.filter((c) => !c.url);
  for (const item of unconfigured) {
    assert.ok(!readme.includes(`contact-${item.id}`), `Unconfigured contact ${item.id} should be omitted`);
  }
});

test('Deterministic rendering produces byte-for-byte identical outputs across runs', async () => {
  const beforeHeader = await readFile(path.join(CARDS_DIR, 'header-dark.svg'), 'utf8');
  const beforeStreak = await readFile(path.join(CARDS_DIR, 'streak-light.svg'), 'utf8');
  const beforeReadme = await readFile(README_PATH, 'utf8');

  await renderAll();

  const afterHeader = await readFile(path.join(CARDS_DIR, 'header-dark.svg'), 'utf8');
  const afterStreak = await readFile(path.join(CARDS_DIR, 'streak-light.svg'), 'utf8');
  const afterReadme = await readFile(README_PATH, 'utf8');

  assert.equal(afterHeader, beforeHeader);
  assert.equal(afterStreak, beforeStreak);
  assert.equal(afterReadme, beforeReadme);
});

test('GitHub Actions workflow enforces safety rules and no secrets are hardcoded', async () => {
  const wf = await readFile(WORKFLOW_PATH, 'utf8');
  assert.ok(wf.includes('cron:'));
  assert.ok(wf.includes('workflow_dispatch:'));
  assert.ok(wf.includes('paths-ignore:'));
  assert.ok(wf.includes('contents: write'));
  assert.ok(wf.includes('concurrency:'));
  assert.ok(wf.includes('npm ci'));
  assert.ok(wf.includes('npm test'));
  assert.ok(wf.includes('[skip ci]'));
  assert.ok(wf.includes('secrets.GITHUB_TOKEN'));

  // Scan repo source files for accidental token patterns.
  const secretPattern = /(?:ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|AKIA[0-9A-Z]{16})/;
  for (const file of ['profile/config.json', 'profile/fetch.mjs', 'profile/render.mjs', 'README.md']) {
    const content = await readFile(path.join(ROOT, file), 'utf8');
    assert.ok(!secretPattern.test(content), `Potential hardcoded secret detected in ${file}`);
  }
});
