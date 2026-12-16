// Loads fetched GitHub data, or builds clearly labelled sample data, and
// derives streaks and language shares from it.
import { readFile } from 'node:fs/promises';
import { seeded } from './core.mjs';

const DAY = 86400000;
const iso = (d) => d.toISOString().slice(0, 10);
const parse = (s) => new Date(`${s}T00:00:00Z`);

export async function loadData(file, username) {
  try {
    const json = JSON.parse(await readFile(file, 'utf8'));
    if (json && json.calendar && json.totals) return { ...json, sample: false };
  } catch {
    /* no fetched data yet */
  }
  return sampleData(username);
}

/** Deterministic sample data, used only when profile/data/github.json is missing. */
function sampleData(username) {
  const rnd = seeded(`${username}:sample`);
  const today = new Date(`${iso(new Date())}T00:00:00Z`);
  const start = new Date(today.getTime() - 364 * DAY);
  start.setUTCDate(start.getUTCDate() - start.getUTCDay()); // back to Sunday
  const days = [];
  for (let t = start.getTime(); t <= today.getTime(); t += DAY) {
    const d = new Date(t);
    const weekend = d.getUTCDay() === 0 || d.getUTCDay() === 6;
    const r = rnd();
    const count = r < (weekend ? 0.55 : 0.3) ? 0 : Math.floor(rnd() * (weekend ? 6 : 12)) + 1;
    days.push({ date: iso(d), count });
  }
  const max = Math.max(...days.map((d) => d.count));
  for (const d of days) d.level = d.count === 0 ? 0 : Math.min(4, Math.ceil((d.count / max) * 4));
  return {
    sample: true,
    user: { login: username, createdAt: '2020-01-01T00:00:00Z', followers: 24 },
    totals: { commits: 1342, pullRequests: 48, issues: 21, stars: 37, repos: 18, followers: 24 },
    calendar: { total: days.reduce((a, d) => a + d.count, 0), days },
    allDays: days,
    languages: [
      { name: 'TypeScript', size: 382 },
      { name: 'Kotlin', size: 215 },
      { name: 'Python', size: 179 },
      { name: 'C++', size: 114 },
      { name: 'JavaScript', size: 63 },
      { name: 'Shell', size: 47 },
    ],
  };
}

/** Current and longest streaks over every fetched day. */
export function streaks(allDays) {
  const days = [...new Map(allDays.map((d) => [d.date, d])).values()].sort((a, b) => (a.date < b.date ? -1 : 1));
  let longest = { length: 0, start: null, end: null };
  let run = { length: 0, start: null, end: null };
  let prev = null;
  for (const d of days) {
    const contiguous = prev && parse(d.date) - parse(prev) === DAY;
    if (d.count > 0) {
      run = contiguous && run.length ? { ...run, length: run.length + 1, end: d.date } : { length: 1, start: d.date, end: d.date };
      if (run.length >= longest.length) longest = { ...run };
    } else run = { length: 0, start: null, end: null };
    prev = d.date;
  }
  // Current streak: a day with no contributions yet today doesn't break it.
  let i = days.length - 1;
  if (i >= 0 && days[i].count === 0) i--;
  let current = { length: 0, start: null, end: null };
  while (i >= 0 && days[i].count > 0) {
    current = { length: current.length + 1, start: days[i].date, end: current.end ?? days[i].date };
    if (i > 0 && parse(days[i].date) - parse(days[i - 1].date) !== DAY) break;
    i--;
  }
  return { current, longest };
}

/** Top languages as whole squares of a 10x10 grid (largest remainder rounding). */
export function languageSquares(languages, exclude = [], top = 5) {
  const list = languages.filter((l) => !exclude.includes(l.name)).sort((a, b) => b.size - a.size);
  const total = list.reduce((a, l) => a + l.size, 0);
  if (!total) return [];
  const head = list.slice(0, top);
  const rest = list.slice(top).reduce((a, l) => a + l.size, 0);
  if (rest > 0) head.push({ name: 'Other', size: rest, other: true });
  const exact = head.map((l) => (l.size / total) * 100);
  const squares = exact.map(Math.floor);
  let left = 100 - squares.reduce((a, b) => a + b, 0);
  exact
    .map((v, i) => [v - Math.floor(v), i])
    .sort((a, b) => b[0] - a[0])
    .forEach(([, i]) => { if (left > 0) { squares[i]++; left--; } });
  return head.map((l, i) => ({ ...l, pct: exact[i], squares: squares[i] }));
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const monthName = (dateStr) => MONTHS[parse(dateStr).getUTCMonth()];
export const shortDate = (dateStr) => {
  const d = parse(dateStr);
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
};
export const longDate = (dateStr) => `${shortDate(dateStr)} ${parse(dateStr).getUTCFullYear()}`;

/** "today", "3 days ago", "2 weeks ago", "5 months ago", "3 years ago"; free text passes through. */
export function relative(dateStr, todayStr) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
  const days = Math.round((parse(todayStr) - parse(dateStr)) / DAY);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 14) return `${days} days ago`;
  if (days < 60) return `${Math.round(days / 7)} weeks ago`;
  if (days < 365) return `${Math.round(days / 30.4)} months ago`;
  const y = Math.round(days / 365);
  return y === 1 ? 'a year ago' : `${y} years ago`;
}

export const todayOf = (data) => {
  const days = data.calendar?.days;
  return days?.length ? days[days.length - 1].date : iso(new Date());
};
