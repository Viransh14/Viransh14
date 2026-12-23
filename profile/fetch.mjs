import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CONFIG_PATH = path.join(ROOT, 'profile', 'config.json');
const DATA_DIR = path.join(ROOT, 'profile', 'data');
const OUT_PATH = path.join(DATA_DIR, 'github.json');

const GRAPHQL_ENDPOINT = 'https://api.github.com/graphql';
const MAX_RETRIES = 3;
const BASE_DELAY_MS = 1000;

const OVERVIEW_QUERY = `
  query ProfileOverview($login: String!, $from: DateTime!, $to: DateTime!) {
    user(login: $login) {
      login
      name
      url
      followers {
        totalCount
      }
      pullRequests(states: [OPEN, CLOSED, MERGED]) {
        totalCount
      }
      issues(states: [OPEN, CLOSED]) {
        totalCount
      }
      contributionsCollection(from: $from, to: $to) {
        totalCommitContributions
        totalPullRequestContributions
        totalIssueContributions
        restrictedContributionsCount
        contributionCalendar {
          totalContributions
          weeks {
            contributionDays {
              date
              contributionCount
              weekday
            }
          }
        }
      }
      repositories(
        first: 100
        privacy: PUBLIC
        ownerAffiliations: OWNER
        isFork: false
      ) {
        totalCount
      }
    }
  }
`;

const REPOS_QUERY = `
  query ProfileRepos($login: String!, $cursor: String) {
    user(login: $login) {
      repositories(
        first: 50
        after: $cursor
        privacy: PUBLIC
        ownerAffiliations: OWNER
        isFork: false
        orderBy: { field: PUSHED_AT, direction: DESC }
      ) {
        totalCount
        pageInfo {
          hasNextPage
          endCursor
        }
        nodes {
          name
          url
          description
          stargazerCount
          forkCount
          pushedAt
          primaryLanguage {
            name
            color
          }
          languages(first: 20, orderBy: { field: SIZE, direction: DESC }) {
            pageInfo {
              hasNextPage
              endCursor
            }
            edges {
              size
              node {
                name
                color
              }
            }
          }
        }
      }
    }
  }
`;

const REPO_LANGUAGES_QUERY = `
  query RepoLanguages($owner: String!, $name: String!, $cursor: String) {
    repository(owner: $owner, name: $name) {
      languages(first: 50, after: $cursor, orderBy: { field: SIZE, direction: DESC }) {
        pageInfo {
          hasNextPage
          endCursor
        }
        edges {
          size
          node {
            name
            color
          }
        }
      }
    }
  }
`;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getIsoDateInTimezone(date, timeZone) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const year = parts.find((p) => p.type === 'year')?.value;
  const month = parts.find((p) => p.type === 'month')?.value;
  const day = parts.find((p) => p.type === 'day')?.value;
  return `${year}-${month}-${day}`;
}

export async function graphqlRequest(query, variables, token, fetchImpl = fetch) {
  let lastError;
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt += 1) {
    let response;
    try {
      response = await fetchImpl(GRAPHQL_ENDPOINT, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          'User-Agent': 'Viransh14-Profile-README-Generator',
        },
        body: JSON.stringify({ query, variables }),
      });
    } catch (error) {
      lastError = error;
      if (attempt < MAX_RETRIES) {
        await sleep(BASE_DELAY_MS * attempt);
        continue;
      }
      throw new Error(`GitHub GraphQL network error: ${error.message}`);
    }

    const remaining = response.headers.get('x-ratelimit-remaining');
    const retryAfter = response.headers.get('retry-after');

    if (response.status === 429 || (response.status === 403 && remaining === '0')) {
      const waitSec = retryAfter ? Number.parseInt(retryAfter, 10) : 0;
      const delayMs = Number.isFinite(waitSec) && waitSec > 0 ? Math.min(waitSec * 1000, 30000) : BASE_DELAY_MS * attempt * 2;
      lastError = new Error(`GitHub API rate limit reached (HTTP ${response.status}).`);
      if (attempt < MAX_RETRIES) {
        await sleep(delayMs);
        continue;
      }
      throw lastError;
    }

    if (response.status >= 500 && attempt < MAX_RETRIES) {
      lastError = new Error(`GitHub API temporary error (HTTP ${response.status}).`);
      await sleep(BASE_DELAY_MS * attempt * 2);
      continue;
    }

    if (!response.ok) {
      throw new Error(`GitHub GraphQL HTTP error: ${response.status} ${response.statusText}`);
    }

    const payload = await response.json();
    if (Array.isArray(payload.errors) && payload.errors.length > 0) {
      const messages = payload.errors.map((e) => e.message).join('; ');
      throw new Error(`GitHub GraphQL returned errors: ${messages}`);
    }

    if (!payload.data) {
      throw new Error('GitHub GraphQL response missing data field.');
    }

    return payload.data;
  }

  throw lastError ?? new Error('GitHub GraphQL request failed.');
}

function buildDeterministicSampleCalendar(endDateStr) {
  // Deterministic PRNG (Mulberry32) so sample output is repeatable across runs.
  let seed = 20261223;
  const nextRand = () => {
    seed += 0x6d2b79f5;
    let t = seed;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const endDate = new Date(`${endDateStr}T00:00:00Z`);
  const startDate = new Date(endDate);
  startDate.setUTCDate(startDate.getUTCDate() - 364);

  // Align to Sunday at the beginning of the calendar grid.
  const firstDay = new Date(startDate);
  firstDay.setUTCDate(firstDay.getUTCDate() - firstDay.getUTCDay());

  const weeks = [];
  let current = new Date(firstDay);
  let totalContributions = 0;

  // Create a clear, realistic sample longest streak around days 190..213 (24 days)
  // and a modest current streak on the trailing 6 days.
  let dayIdx = 0;
  while (current <= endDate) {
    const contributionDays = [];
    for (let w = 0; w < 7 && current <= endDate; w += 1) {
      const dateStr = current.toISOString().slice(0, 10);
      const r = nextRand();
      let count = 0;
      const daysFromEnd = Math.round((endDate - current) / 86400000);

      if (dayIdx >= 190 && dayIdx <= 213) {
        count = 2 + Math.floor(r * 7);
      } else if (daysFromEnd >= 1 && daysFromEnd <= 6) {
        count = 1 + Math.floor(r * 5);
      } else if (daysFromEnd === 0) {
        // Simulate incomplete current day
        count = 0;
      } else if (r > 0.54) {
        count = Math.floor((r - 0.52) * 14) + 1;
      }

      totalContributions += count;
      contributionDays.push({
        date: dateStr,
        contributionCount: count,
        weekday: current.getUTCDay(),
      });
      current.setUTCDate(current.getUTCDate() + 1);
      dayIdx += 1;
    }
    if (contributionDays.length > 0) {
      weeks.push({ contributionDays });
    }
  }

  return { totalContributions, weeks };
}

export function createSampleData(config) {
  const timeZone = config.profile.timezone || 'UTC';
  const todayStr = getIsoDateInTimezone(new Date('2026-12-23T12:00:00Z'), timeZone);
  const calendar = buildDeterministicSampleCalendar(todayStr);

  return {
    schemaVersion: 1,
    source: 'sample',
    isSample: true,
    isUnavailable: false,
    note: 'Sample data generated because GITHUB_TOKEN was not provided. Not real live metrics.',
    fetchedAt: null,
    timeZone,
    today: todayStr,
    window: 'sample-52-weeks',
    user: {
      login: config.profile.username,
      name: config.profile.fullName,
      url: config.profile.githubUrl,
      followers: null,
    },
    stats: {
      commits: 412,
      pullRequests: 28,
      issues: 19,
      stars: 24,
      repositories: 19,
      followers: 2,
      restrictedContributions: 0,
    },
    languages: [
      { name: 'TypeScript', bytes: 1120000, color: '#3178C6' },
      { name: 'Python', bytes: 540000, color: '#3572A5' },
      { name: 'JavaScript', bytes: 320000, color: '#F1E05A' },
      { name: 'HTML', bytes: 190000, color: '#E34C26' },
      { name: 'CSS', bytes: 84000, color: '#563D7C' },
      { name: 'Java', bytes: 42000, color: '#B07219' },
      { name: 'C', bytes: 24000, color: '#555555' },
    ],
    calendar,
    repositories: config.featuredProjects.map((proj) => ({
      name: proj.repo,
      url: proj.url,
      description: proj.description,
      stars: null,
      forks: null,
      primaryLanguage: proj.language,
    })),
  };
}

export function createUnavailableData(config, reason = 'GITHUB_TOKEN not available') {
  const timeZone = config.profile.timezone || 'UTC';
  const todayStr = getIsoDateInTimezone(new Date(), timeZone);
  return {
    schemaVersion: 1,
    source: 'unavailable',
    isSample: false,
    isUnavailable: true,
    note: reason,
    fetchedAt: null,
    timeZone,
    today: todayStr,
    window: 'unavailable',
    user: {
      login: config.profile.username,
      name: config.profile.fullName,
      url: config.profile.githubUrl,
      followers: null,
    },
    stats: {
      commits: null,
      pullRequests: null,
      issues: null,
      stars: null,
      repositories: null,
      followers: null,
      restrictedContributions: null,
    },
    languages: [],
    calendar: {
      totalContributions: null,
      weeks: [],
    },
    repositories: [],
  };
}

export async function fetchGitHubData(config, token, fetchImpl = fetch) {
  const login = config.profile.username;
  const timeZone = config.profile.timezone || 'UTC';
  const now = new Date();
  const to = now.toISOString();
  const fromDate = new Date(now);
  fromDate.setUTCDate(fromDate.getUTCDate() - 365);
  const from = fromDate.toISOString();

  const overview = await graphqlRequest(
    OVERVIEW_QUERY,
    { login, from, to },
    token,
    fetchImpl,
  );

  const user = overview.user;
  if (!user) {
    throw new Error(`GitHub user "${login}" not found.`);
  }

  // Paginate public non-fork owned repositories and aggregate stars + language bytes.
  const repositories = [];
  const languageMap = new Map();
  let totalStars = 0;
  let cursor = null;
  let hasNextPage = true;
  let repoPages = 0;

  while (hasNextPage && repoPages < 20) {
    repoPages += 1;
    const pageData = await graphqlRequest(
      REPOS_QUERY,
      { login, cursor },
      token,
      fetchImpl,
    );
    const repoConn = pageData.user?.repositories;
    if (!repoConn) break;

    for (const repo of repoConn.nodes ?? []) {
      if (!repo) continue;
      totalStars += Number(repo.stargazerCount ?? 0);
      repositories.push({
        name: repo.name,
        url: repo.url,
        description: repo.description ?? null,
        stars: Number(repo.stargazerCount ?? 0),
        forks: Number(repo.forkCount ?? 0),
        pushedAt: repo.pushedAt ?? null,
        primaryLanguage: repo.primaryLanguage?.name ?? null,
      });

      const edges = [...(repo.languages?.edges ?? [])];
      let langHasNext = Boolean(repo.languages?.pageInfo?.hasNextPage);
      let langCursor = repo.languages?.pageInfo?.endCursor ?? null;
      let langPages = 0;

      while (langHasNext && langPages < 10) {
        langPages += 1;
        const langData = await graphqlRequest(
          REPO_LANGUAGES_QUERY,
          { owner: login, name: repo.name, cursor: langCursor },
          token,
          fetchImpl,
        );
        const conn = langData.repository?.languages;
        if (!conn) break;
        edges.push(...(conn.edges ?? []));
        langHasNext = Boolean(conn.pageInfo?.hasNextPage);
        langCursor = conn.pageInfo?.endCursor ?? null;
      }

      if (langHasNext) {
        throw new Error(`Incomplete language pagination for repository "${repo.name}" after ${langPages} pages.`);
      }

      for (const edge of edges) {
        const langName = edge?.node?.name;
        const size = Number(edge?.size ?? 0);
        if (!langName || size <= 0) continue;
        const prev = languageMap.get(langName);
        if (prev) {
          prev.bytes += size;
        } else {
          languageMap.set(langName, {
            name: langName,
            bytes: size,
            color: edge.node.color ?? null,
          });
        }
      }
    }

    hasNextPage = Boolean(repoConn.pageInfo?.hasNextPage);
    cursor = repoConn.pageInfo?.endCursor ?? null;
  }

  if (hasNextPage) {
    throw new Error(`Incomplete repository pagination for user "${login}" after ${repoPages} pages.`);
  }

  const contrib = user.contributionsCollection ?? {};
  const languages = [...languageMap.values()].sort(
    (a, b) => b.bytes - a.bytes || a.name.localeCompare(b.name),
  );

  const commits = Number(contrib.totalCommitContributions ?? 0);

  return {
    schemaVersion: 1,
    source: 'live',
    isSample: false,
    isUnavailable: false,
    note: 'Fetched via GitHub GraphQL API (trailing 12-month contribution window; public non-fork owned repositories).',
    fetchedAt: now.toISOString(),
    timeZone,
    today: getIsoDateInTimezone(now, timeZone),
    window: `${from.slice(0, 10)}..${to.slice(0, 10)}`,
    user: {
      login: user.login ?? login,
      name: user.name ?? config.profile.fullName,
      url: user.url ?? config.profile.githubUrl,
      followers: Number(user.followers?.totalCount ?? 0),
    },
    stats: {
      commits,
      pullRequests: Number(user.pullRequests?.totalCount ?? 0),
      issues: Number(user.issues?.totalCount ?? 0),
      stars: totalStars,
      repositories: Number(user.repositories?.totalCount ?? repositories.length),
      followers: Number(user.followers?.totalCount ?? 0),
      restrictedContributions: Number(contrib.restrictedContributionsCount ?? 0),
    },
    languages,
    calendar: {
      totalContributions: Number(contrib.contributionCalendar?.totalContributions ?? 0),
      weeks: contrib.contributionCalendar?.weeks ?? [],
    },
    repositories: repositories.sort((a, b) => a.name.localeCompare(b.name)),
  };
}

async function main() {
  const args = new Set(process.argv.slice(2));
  const forceSample = args.has('--sample');
  const forceUnavailable = args.has('--unavailable');
  const fallbackUnavailable = args.has('--fallback-unavailable');

  const config = JSON.parse(await readFile(CONFIG_PATH, 'utf8'));
  const token = process.env.GITHUB_TOKEN?.trim() || '';

  await mkdir(DATA_DIR, { recursive: true });

  let payload;
  if (forceUnavailable) {
    payload = createUnavailableData(config, 'Rendered in explicit unavailable state (--unavailable).');
    console.log('Wrote unavailable profile data state.');
  } else if (forceSample || !token) {
    if (!token && !forceSample && fallbackUnavailable) {
      payload = createUnavailableData(config, 'GITHUB_TOKEN environment variable is not set.');
      console.log('GITHUB_TOKEN missing; wrote unavailable state (--fallback-unavailable).');
    } else {
      payload = createSampleData(config);
      console.log(
        forceSample
          ? 'Wrote clearly labelled deterministic sample data (--sample).'
          : 'GITHUB_TOKEN not set; wrote clearly labelled sample data (set GITHUB_TOKEN for live GraphQL data).',
      );
    }
  } else {
    try {
      payload = await fetchGitHubData(config, token);
      console.log(
        `Fetched live GitHub GraphQL data for ${payload.user.login}: ${payload.stats.repositories} repos, ${payload.stats.stars} stars, ${payload.calendar.totalContributions} contributions.`,
      );
    } catch (error) {
      console.error(`Live GitHub fetch failed: ${error.message}`);
      if (fallbackUnavailable) {
        payload = createUnavailableData(config, `Live GitHub API fetch failed: ${error.message}`);
      } else {
        throw error;
      }
    }
  }

  await writeFile(OUT_PATH, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
  console.log(`Saved ${path.relative(ROOT, OUT_PATH)}`);
}

const isEntrypoint = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isEntrypoint) {
  main().catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
  });
}
