// Reads public GitHub data for the profile and saves it to profile/data/github.json.
// Usage: GITHUB_TOKEN=... node profile/fetch.mjs
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, 'data', 'github.json');
const token = process.env.GITHUB_TOKEN;

if (!token) {
  console.log('GITHUB_TOKEN is not set: skipping the fetch. render.mjs will use sample data and label the cards "Sample data".');
  process.exit(0);
}

const { username } = JSON.parse(await readFile(join(HERE, 'config.json'), 'utf8'));

async function gql(query, variables) {
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: `bearer ${token}`, 'Content-Type': 'application/json', 'User-Agent': 'profile-cards' },
    body: JSON.stringify({ query, variables }),
  });
  const json = await res.json();
  if (!res.ok || json.errors) throw new Error(`GitHub GraphQL error: ${JSON.stringify(json.errors ?? json)}`);
  return json.data;
}

const LEVEL = { NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4 };

// 1. Profile, totals and the past-year calendar.
const base = await gql(
  `query($login: String!) {
    user(login: $login) {
      login name createdAt
      followers { totalCount }
      contributionsCollection {
        contributionCalendar {
          totalContributions
          weeks { contributionDays { date contributionCount contributionLevel } }
        }
      }
    }
  }`,
  { login: username },
);
const user = base.user;
if (!user) throw new Error(`No GitHub user called ${username}`);

// Public pull requests and issues only, whatever the token can see.
const counts = await gql(
  `query($prs: String!, $issues: String!) {
    prs: search(query: $prs, type: ISSUE, first: 1) { issueCount }
    issues: search(query: $issues, type: ISSUE, first: 1) { issueCount }
  }`,
  { prs: `author:${username} is:pr is:public`, issues: `author:${username} is:issue is:public` },
);

// 2. Owned, public, non-fork repositories: stars and language sizes.
const repos = [];
let cursor = null;
do {
  const page = await gql(
    `query($login: String!, $cursor: String) {
      user(login: $login) {
        repositories(first: 100, after: $cursor, ownerAffiliations: OWNER, privacy: PUBLIC, isFork: false) {
          pageInfo { hasNextPage endCursor }
          nodes {
            name stargazerCount
            languages(first: 20, orderBy: { field: SIZE, direction: DESC }) { edges { size node { name color } } }
          }
        }
      }
    }`,
    { login: username, cursor },
  );
  const r = page.user.repositories;
  repos.push(...r.nodes);
  cursor = r.pageInfo.hasNextPage ? r.pageInfo.endCursor : null;
} while (cursor);

// 3. Every year since the account was created: commit totals and daily counts for streaks.
const firstYear = new Date(user.createdAt).getUTCFullYear();
const thisYear = new Date().getUTCFullYear();
const years = [];
for (let y = firstYear; y <= thisYear; y++) years.push(y);
const yearly = await gql(
  `query($login: String!) {
    user(login: $login) {
      ${years
        .map(
          (y) => `y${y}: contributionsCollection(from: "${y}-01-01T00:00:00Z", to: "${y}-12-31T23:59:59Z") {
        commitContributionsByRepository(maxRepositories: 100) { repository { isPrivate } contributions { totalCount } }
        contributionCalendar { weeks { contributionDays { date contributionCount } } }
      }`,
        )
        .join('\n')}
    }
  }`,
  { login: username },
);

const flat = (cal) => cal.weeks.flatMap((w) => w.contributionDays);
const today = new Date().toISOString().slice(0, 10);
const allDays = new Map();
let commits = 0;
for (const y of years) {
  const c = yearly.user[`y${y}`];
  // Commits to public repositories only.
  for (const r of c.commitContributionsByRepository) if (!r.repository.isPrivate) commits += r.contributions.totalCount;
  for (const d of flat(c.contributionCalendar)) if (d.date <= today) allDays.set(d.date, { date: d.date, count: d.contributionCount });
}
const calDays = flat(user.contributionsCollection.contributionCalendar).map((d) => ({
  date: d.date,
  count: d.contributionCount,
  level: LEVEL[d.contributionLevel] ?? 0,
}));
for (const d of calDays) allDays.set(d.date, { date: d.date, count: d.count });

const langs = new Map();
for (const r of repos) {
  for (const e of r.languages.edges) {
    const cur = langs.get(e.node.name) ?? { name: e.node.name, size: 0, color: e.node.color };
    cur.size += e.size;
    langs.set(e.node.name, cur);
  }
}

const out = {
  fetchedAt: new Date().toISOString(),
  user: { login: user.login, name: user.name, createdAt: user.createdAt, followers: user.followers.totalCount },
  totals: {
    commits,
    pullRequests: counts.prs.issueCount,
    issues: counts.issues.issueCount,
    stars: repos.reduce((a, r) => a + r.stargazerCount, 0),
    repos: repos.length,
    followers: user.followers.totalCount,
  },
  calendar: { total: user.contributionsCollection.contributionCalendar.totalContributions, days: calDays },
  allDays: [...allDays.values()].sort((a, b) => (a.date < b.date ? -1 : 1)),
  languages: [...langs.values()].sort((a, b) => b.size - a.size),
};

await mkdir(dirname(OUT), { recursive: true });
await writeFile(OUT, JSON.stringify(out, null, 2) + '\n');
const t = out.totals;
console.log(
  `Saved ${OUT}: ${t.commits} commits, ${t.pullRequests} PRs, ${t.issues} issues, ${t.stars} stars, ${t.repos} repos, ` +
    `${t.followers} followers, ${out.calendar.total} contributions in the past year, ${out.languages.length} languages.`,
);
