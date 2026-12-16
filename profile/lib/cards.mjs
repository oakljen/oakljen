// Every card builder. Each returns { w, h, body, tl, alt, sample? } for one theme.
import { Timeline, esc, n2, seeded, shortHash, text, textWidth, truncate, wrap, heading } from './core.mjs';
import { pixelWord } from './font5x7.mjs';
import { icon } from './icons.mjs';
import { languageSquares, longDate, monthName, relative, shortDate, streaks, todayOf } from './data.mjs';

const FULL = 1280;
const HALF = 630;
const fmt = (v) => (v >= 10000 ? `${(v / 1000).toFixed(1).replace(/\.0$/, '')}k` : v.toLocaleString('en-US'));
const sq = (x, y, s, fill, cls = '', rx = 2) =>
  `<rect x="${n2(x)}" y="${n2(y)}" width="${n2(s)}" height="${n2(s)}" rx="${n2(rx)}" fill="${fill}"${cls ? ` class="${cls}"` : ''}/>`;

// ---------------------------------------------------------------- 1. header
export function header({ cfg, pal, theme, photo }) {
  const W = FULL;
  const H = 420;
  const tl = new Timeline();
  const rnd = seeded(`${cfg.username}:header`);
  let body = '';

  // Portrait: 40x40 rounded squares, the plain background left as empty squares.
  const n = photo.n;
  const pitch = 340 / n;
  const cell = Math.round(pitch * 8.2) / 10;
  // Shades as classes keep the 1,600-square portrait small. Light mode reads the
  // ramp light→dark and dark mode dark→light, so bright skin is always drawn bright.
  tl.raw(`.e{fill:${pal.sq[0]}}` + pal.photo.map((f, i) => `.p${i}{fill:${f}}`).join('') + pal.sq.map((f, i) => `.l${i}{fill:${f}}`).join(''));
  for (const c of photo.cells) {
    const shade = c.empty ? 'e' : `p${theme === 'light' ? 6 - c.q : c.q}`;
    const start = 0.15 + ((c.x + c.y) / (2 * (n - 1))) * 1.5 + rnd() * 0.12;
    body += `<rect x="${n2(40 + c.x * pitch)}" y="${n2(40 + c.y * pitch)}" width="${cell}" height="${cell}" rx="1.6" class="${shade} ${tl.cls('pop', start, { dur: 0.4 })}"/>`;
  }

  // Name: a 5x7 pixel font on a contribution-graph grid.
  const cols = 51;
  const rows = 9;
  const gx = 430;
  const gy = 86;
  const gp = Math.min(15.8, (W - 40 - gx) / cols);
  const gc = gp * 0.8;
  const word = pixelWord(cfg.name.slice(0, 8));
  const offX = Math.floor((cols - word.cols) / 2);
  const weights = [0.42, 0.26, 0.16, 0.1, 0.06];
  const pickLevel = () => {
    let r = rnd();
    for (let i = 0; i < weights.length; i++) if ((r -= weights[i]) < 0) return i;
    return 0;
  };
  const used = new Set();
  let clip = '';
  let grid = '';
  for (let col = 0; col < cols; col++) {
    for (let row = 0; row < rows; row++) {
      const isName = word.pixels.has(`${col - offX},${row - 1}`);
      const nearName = col >= offX - 1 && col <= offX + word.cols;
      const from = pickLevel();
      // Finished state: the name at full strength, a clean field around it and
      // a little leftover graph texture out at the edges.
      const to = isName ? 4 : !nearName && rnd() < 0.14 ? 1 : 0;
      const x = gx + col * gp;
      const y = gy + row * gp;
      const pop = tl.cls('pop', 0.45 + col * 0.018 + rnd() * 0.1, { dur: 0.4 });
      let fillCls = `l${to}`;
      if (from !== to) {
        used.add(`${from}${to}`);
        fillCls += ` f${from}${to} c${col}`;
      }
      grid += `<g class="${pop}"><rect x="${n2(x)}" y="${n2(y)}" width="${n2(gc)}" height="${n2(gc)}" rx="2.5" class="${fillCls}"/></g>`;
      if (isName) clip += `<rect x="${n2(x)}" y="${n2(y)}" width="${n2(gc)}" height="${n2(gc)}" rx="2.5"/>`;
    }
  }
  // Colour shift from the random graph to the name, column by column. The cycle
  // of each shift starts while its square is hidden, so the reset never shows.
  for (const k of used) {
    const [a, b] = k;
    tl.raw(`@keyframes f${k}{0%,22.5%{fill:${pal.sq[a]}}25%,100%{fill:${pal.sq[b]}}}.f${k}{animation:f${k} ${tl.T}s linear infinite}`);
  }
  for (let col = 0; col < cols; col++) tl.raw(`.c${col}{animation-delay:${n2(-0.7 + col * 0.03)}s}`);

  // Soft light sweeping across the lit name squares.
  const gw = cols * gp;
  const gh = rows * gp;
  tl.raw(
    `@keyframes sw{0%,30%{opacity:1;transform:translateX(0)}42%{opacity:1;transform:translateX(${n2(gw + 240)}px)}42.1%,100%{opacity:0;transform:translateX(${n2(gw + 240)}px)}}.sw{animation:sw ${tl.T}s linear infinite}`,
  );
  body +=
    `<defs><linearGradient id="sg" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity="${theme === 'dark' ? 0.5 : 0.42}"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>` +
    `<clipPath id="nm">${clip}</clipPath></defs>` +
    grid +
    `<g clip-path="url(#nm)"><rect class="sw" x="${n2(gx - 240)}" y="${gy}" width="240" height="${n2(gh)}" fill="url(#sg)" opacity="0"/></g>`;

  // Handle, role and location.
  body += text(gx, 64, `@${cfg.username}`, { size: 17, fill: pal.muted, cls: tl.cls('fade', 0.3) });
  const roleLines = wrap(cfg.role, 24, W - 40 - gx, 2);
  roleLines.forEach((line, i) => {
    body += text(gx, gy + gh + 52 + i * 34, line, { size: 24, fill: pal.text, cls: tl.cls('fade', 1.5 + i * 0.15) });
  });
  const metaY = gy + gh + 52 + roleLines.length * 34 + 22;
  const meta = [cfg.location, cfg.website?.replace(/^https?:\/\//, '').replace(/\/$/, '')].filter(Boolean);
  if (meta.length) {
    const cls = tl.cls('fade', 1.9);
    body += `<g class="${cls}">${icon('line:pin', gx, metaY - 17, 20, pal.accent)}${text(gx + 30, metaY, meta.join('  ·  '), { size: 18, fill: pal.muted })}</g>`;
  }

  const alt = `${cfg.name}: ${cfg.role}${cfg.location ? `, ${cfg.location}` : ''}. Pixel portrait and name drawn in contribution-graph squares.`;
  return { w: W, h: H, body, tl, alt };
}

// ---------------------------------------------------------------- 2. about
export function about({ cfg, pal, data }) {
  const items = cfg.about;
  const W = FULL;
  const rowH = 46;
  const top = 118;
  const H = top + (items.length - 1) * rowH + 50;
  const tl = new Timeline();
  const today = todayOf(data);
  let body = heading(40, 52, 'about', pal, { sub: 'git log --graph' });

  const cx = 60;
  const cy0 = top - 6;
  const cyN = cy0 + (items.length - 1) * rowH;
  const stepT = 0.42;
  // Branch line: small squares that draw down as the commits appear.
  for (let y = cy0; y <= cyN; y += 9) {
    const t = 0.35 + ((y - cy0) / rowH) * stepT;
    body += sq(cx - 2.5, y - 2.5, 5, pal.sq[2], `${tl.cls('pop', t, { dur: 0.25 })}`, 1);
  }
  items.forEach((item, i) => {
    const y = top + i * rowH;
    const t = 0.35 + i * stepT;
    const head = i === 0;
    if (head) body += `<rect x="${cx - 12}" y="${y - 18}" width="24" height="24" rx="5" fill="none" stroke="${pal.accent}" stroke-width="2" class="${tl.cls('pop', t + 0.1)}"/>`;
    body += sq(cx - 7, y - 13, 14, head ? pal.accent : pal.sq[3], `${tl.cls('pop', t)}`, 3);

    const hash = shortHash(item.message);
    const date = relative(item.date, today);
    const size = 19;
    const x0 = 96;
    const dateW = textWidth(date, 16);
    const prefix = `${hash} ` + (head ? `(HEAD -> ${cfg.branch || 'main'}) ` : '');
    const avail = W - 40 - dateW - 28 - x0 - textWidth(prefix, size);
    const msg = truncate(item.message, size, avail);
    let line = `<tspan fill="${pal.accent}" font-weight="700">${hash}</tspan> `;
    if (head) {
      line += `<tspan fill="${pal.muted}">(</tspan><tspan fill="${pal.accent}" font-weight="700">HEAD -&gt;</tspan> <tspan fill="${pal.text}" font-weight="700">${esc(cfg.branch || 'main')}</tspan><tspan fill="${pal.muted}">)</tspan> `;
    }
    line += `<tspan fill="${pal.text}">${esc(msg)}</tspan>`;
    body += `<text x="${x0}" y="${y}" font-size="${size}" class="${tl.cls('fade', t + 0.12)}">${line}</text>`;
    body += text(W - 40, y, date, { size: 16, fill: pal.muted, anchor: 'end', cls: tl.cls('fade', t + 0.2) });
  });
  const alt = `About ${cfg.name}, as a git log: ` + items.map((i) => `${i.message} (${relative(i.date, today)})`).join('; ') + '.';
  return { w: W, h: H, body, tl, alt };
}

// ---------------------------------------------------------------- 3. stack
export function stack({ cfg, pal }) {
  const items = cfg.stack.slice(0, 16);
  const W = FULL;
  const per = 8;
  const gap = 14;
  const tile = (W - 80 - gap * (per - 1)) / per;
  const top = 76;
  const rows = Math.ceil(items.length / per);
  const H = top + rows * (tile + gap) - gap + 36;
  const tl = new Timeline();
  let body = heading(40, 48, 'stack', pal, { sub: `${items.length} tools` });
  items.forEach((it, i) => {
    const x = 40 + (i % per) * (tile + gap);
    const y = top + Math.floor(i / per) * (tile + gap);
    const size = Math.min(15, (tile - 18) / (0.6 * [...it.name].length));
    body +=
      `<g class="${tl.cls('flip', 0.35 + i * 0.1, { dur: 0.5 })}">` +
      `<rect x="${n2(x)}" y="${n2(y)}" width="${n2(tile)}" height="${n2(tile)}" rx="8" fill="${pal.sq[0]}"/>` +
      icon(it.icon, x + (tile - 46) / 2, y + 26, 46, pal.accent) +
      text(x + tile / 2, y + tile - 22, it.name, { size: n2(size), fill: pal.text, anchor: 'middle' }) +
      `</g>`;
  });
  const alt = `Tools ${cfg.name} works with: ${items.map((i) => i.name).join(', ')}.`;
  return { w: W, h: H, body, tl, alt };
}

// ---------------------------------------------------------------- 4. stats
export function stats({ cfg, pal, data }) {
  const W = HALF;
  const H = 400;
  const tl = new Timeline();
  const t = data.totals;
  const metrics = [
    ['commits', t.commits],
    ['PRs', t.pullRequests],
    ['issues', t.issues],
    ['stars', t.stars],
    ['repos', t.repos],
  ];
  const since = new Date(data.user.createdAt).getUTCFullYear();
  let body = heading(32, 48, 'activity', pal, { sub: `${fmt(t.followers)} followers · since ${since}` });
  const MAXB = 11;
  const max = Math.max(1, ...metrics.map((m) => m[1]));
  const slot = (W - 64) / metrics.length;
  const base = 326;
  const p = 16;
  const b = 13;
  metrics.forEach(([label, v], k) => {
    const cx = 32 + slot * (k + 0.5);
    const nB = v > 0 ? Math.max(1, Math.round((MAXB * Math.log10(v + 1)) / Math.log10(max + 1))) : 0;
    const t0 = 0.4 + k * 0.3;
    for (let r = 0; r < nB; r++) {
      const lvl = Math.max(2, 4 - Math.floor((r / MAXB) * 3));
      for (let c = 0; c < 3; c++) {
        body += sq(cx - 22.5 + c * p, base - (r + 1) * p + 3, b, pal.sq[lvl], tl.cls('drop', t0 + r * 0.05 + c * 0.02, { dur: 0.4, h: 36 }), 2);
      }
    }
    if (nB === 0) for (let c = 0; c < 3; c++) body += sq(cx - 22.5 + c * p, base - p + 3, b, pal.sq[0], tl.cls('pop', t0), 2);
    const topY = base - Math.max(1, nB) * p - 10;
    body += text(cx, topY, fmt(v), { size: 22, weight: 700, fill: pal.text, anchor: 'middle', cls: tl.cls('fade', t0 + nB * 0.05 + 0.1) });
    body += text(cx, base + 30, label, { size: 14, fill: pal.muted, anchor: 'middle', cls: tl.cls('fade', 0.3) });
  });
  body += text(W - 32, H - 22, 'log scale · all time', { size: 12, fill: pal.muted, anchor: 'end' });
  const alt = `GitHub activity${data.sample ? ' (sample data)' : ''}: ` + metrics.map(([l, v]) => `${fmt(v)} ${l}`).join(', ') + `, ${fmt(t.followers)} followers.`;
  return { w: W, h: H, body, tl, alt, sample: data.sample };
}

// ---------------------------------------------------------------- 5. languages
export function languages({ cfg, pal, data }) {
  const W = HALF;
  const H = 400;
  const tl = new Timeline();
  const langs = languageSquares(data.languages, cfg.languages?.exclude ?? [], cfg.languages?.top ?? 5);
  let body = heading(32, 48, 'languages', pal, { sub: 'by bytes · own public repos' });
  const gx = 32;
  const gy = 84;
  const p = 25;
  const c = 21;
  const colorOf = (l, i) => (l.other ? pal.other : pal.lang[i % pal.lang.length]);
  let i = 0;
  langs.forEach((l, li) => {
    const firstStart = 0.4 + i * 0.022;
    for (let s = 0; s < l.squares; s++, i++) {
      body += sq(gx + (i % 10) * p, gy + Math.floor(i / 10) * p, c, colorOf(l, li), `${tl.cls('pop', 0.4 + i * 0.022, { dur: 0.3 })}`, 3);
    }
    const y = 108 + li * 34;
    body +=
      `<g class="${tl.cls('fade', firstStart)}">` +
      `<rect x="316" y="${y - 13}" width="15" height="15" rx="3" fill="${colorOf(l, li)}" stroke="${pal.border}"/>` +
      text(342, y, truncate(l.name, 16, 170), { size: 16, fill: pal.text }) +
      text(W - 32, y, `${l.pct.toFixed(1)}%`, { size: 16, fill: pal.muted, anchor: 'end' }) +
      `</g>`;
  });
  for (; i < 100; i++) body += sq(gx + (i % 10) * p, gy + Math.floor(i / 10) * p, c, pal.sq[0], '', 3);
  body += text(gx, H - 22, '1 square = 1%', { size: 12, fill: pal.muted });
  const alt = `Languages${data.sample ? ' (sample data)' : ''}: ` + langs.map((l) => `${l.name} ${l.pct.toFixed(1)}%`).join(', ') + '.';
  return { w: W, h: H, body, tl, alt, sample: data.sample };
}

// ---------------------------------------------------------------- 6. streak
export function streak({ cfg, pal, data }) {
  const W = FULL;
  const H = 300;
  const tl = new Timeline();
  const rnd = seeded(`${cfg.username}:streak`);
  const days = data.calendar.days;
  // The current streak may run back past the graph; the longest is the one the
  // graph can show, so its squares can light up.
  const { current } = streaks(data.allDays?.length ? data.allDays : days);
  const { longest } = streaks(days);
  let body = heading(40, 48, 'contributions', pal, { sub: 'past year' });

  const gx = 82;
  const gy = 96;
  const p = 15;
  const c = 12;
  const firstDow = new Date(`${days[0].date}T00:00:00Z`).getUTCDay();
  const pos = days.map((d, i) => {
    const k = i + firstDow;
    return { ...d, col: Math.floor(k / 7), row: k % 7 };
  });
  // Month and weekday labels.
  let lastLabelCol = -9;
  let lastMonth = '';
  const colFirst = new Map();
  for (const d of pos) if (!colFirst.has(d.col)) colFirst.set(d.col, d);
  for (const [col, d] of colFirst) {
    const m = monthName(d.date);
    if (m === lastMonth) continue;
    if (col - lastLabelCol >= 3) {
      body += text(gx + col * p, gy - 10, m, { size: 12, fill: pal.muted });
      lastLabelCol = col;
    }
    lastMonth = m;
  }
  [['Mon', 1], ['Wed', 3], ['Fri', 5]].forEach(([l, r]) => {
    body += text(gx - 10, gy + r * p + 10, l, { size: 12, fill: pal.muted, anchor: 'end' });
  });
  for (const d of pos) {
    body += sq(gx + d.col * p, gy + d.row * p, c, pal.sq[d.level ?? 0], `${tl.cls('pop', 0.3 + d.col * 0.022 + rnd() * 0.08, { dur: 0.35 })}`, 2.5);
  }
  // Longest streak: its squares light up one day at a time.
  const inStreak = longest.length ? pos.filter((d) => d.date >= longest.start && d.date <= longest.end) : [];
  const step = inStreak.length ? Math.min(0.09, 2.4 / inStreak.length) : 0;
  inStreak.forEach((d, j) => {
    body += `<rect x="${n2(gx + d.col * p - 1.5)}" y="${n2(gy + d.row * p - 1.5)}" width="${c + 3}" height="${c + 3}" rx="3.5" fill="none" stroke="${pal.text}" stroke-width="1.6" class="${tl.cls('pop', 1.9 + j * step, { dur: 0.3 })}"/>`;
  });
  // Legend.
  const ly = gy + 7 * p + 26;
  body += text(gx, ly, 'Less', { size: 12, fill: pal.muted });
  for (let k = 0; k < 5; k++) body += sq(gx + 38 + k * p, ly - 11, c, pal.sq[k], '', 2.5);
  body += text(gx + 46 + 5 * p, ly, 'More', { size: 12, fill: pal.muted });
  body += `<rect x="${gx + 104 + 5 * p}" y="${ly - 12.5}" width="${c + 3}" height="${c + 3}" rx="3.5" fill="none" stroke="${pal.text}" stroke-width="1.6"/>`;
  body += text(gx + 126 + 5 * p, ly, 'longest streak', { size: 12, fill: pal.muted });

  // Totals beside the graph.
  const px = 940;
  const thisYear = days[days.length - 1].date.slice(0, 4);
  const fmtDay = (d) => (d.slice(0, 4) === thisYear ? shortDate(d) : longDate(d));
  const range = (s) => (s.length ? (s.start === s.end ? fmtDay(s.start) : `${fmtDay(s.start)} – ${fmtDay(s.end)}`) : 'none yet');
  const days_ = (k) => `${fmt(k)} ${k === 1 ? 'day' : 'days'}`;
  const blocks = [
    [fmt(data.calendar.total), 'contributions, past year'],
    [days_(current.length), `current streak · ${current.length ? range(current) : 'none active'}`],
    [days_(longest.length), `longest streak, past year · ${range(longest)}`],
  ];
  blocks.forEach(([big, small], k) => {
    const y = 104 + k * 66;
    body += `<g class="${tl.cls('fade', 0.8 + k * 0.25)}">${text(px, y, big, { size: 30, weight: 700, fill: k === 2 ? pal.accent : pal.text })}${text(px, y + 24, small, { size: 14, fill: pal.muted })}</g>`;
  });
  const alt = `Contribution graph for the past year${data.sample ? ' (sample data)' : ''}: ${fmt(data.calendar.total)} contributions, current streak ${days_(current.length)}, longest streak in the past year ${days_(longest.length)}${longest.length ? ` (${range(longest)})` : ''}.`;
  return { w: W, h: H, body, tl, alt, sample: data.sample };
}

// ---------------------------------------------------------------- 7. projects
export function projectsHeading({ cfg, pal }) {
  const W = FULL;
  const H = 116;
  const tl = new Timeline();
  const rnd = seeded(`${cfg.username}:projects`);
  let body = `<rect x="40" y="38" width="18" height="18" rx="3" fill="${pal.accent}" class="${tl.cls('pop', 0.2)}"/>`;
  body += text(70, 56, 'projects', { size: 28, weight: 700, fill: pal.text, cls: tl.cls('fade', 0.3) });
  body += text(70, 86, `${cfg.projects.length} public repos · github.com/${cfg.username}`, { size: 15, fill: pal.muted, cls: tl.cls('fade', 0.45) });
  const cols = 30;
  for (let col = 0; col < cols; col++) {
    for (let row = 0; row < 3; row++) {
      const lvl = Math.floor(rnd() * 5);
      body += sq(W - 40 - (cols - col) * 16 + 4, 34 + row * 16, 12, pal.sq[lvl], `${tl.cls('pop', 0.3 + (cols - col) * 0.035 + rnd() * 0.06, { dur: 0.3 })}`, 2.5);
    }
  }
  return { w: W, h: H, body, tl, alt: `Projects: ${cfg.projects.map((p) => p.name).join(', ')}.` };
}

export function project({ cfg, pal, project: pr, index }) {
  const W = HALF;
  const H = 210;
  const tl = new Timeline();
  const rnd = seeded(`${cfg.username}:${pr.name}`);
  let body = sq(32, 34, 16, pal.accent, `${tl.cls('pop', 0.2)}`, 3);
  body += text(60, 49, truncate(pr.name, 22, W - 200), { size: 22, weight: 700, fill: pal.text, cls: tl.cls('fade', 0.3) });
  for (let k = 0; k < 8; k++) {
    body += sq(W - 32 - 4 * 14 + (k % 4) * 14, 30 + Math.floor(k / 4) * 14, 10, pal.sq[1 + Math.floor(rnd() * 4)], `${tl.cls('pop', 0.25 + k * 0.05, { dur: 0.3 })}`, 2);
  }
  wrap(pr.description, 16, W - 64, 3).forEach((line, i) => {
    body += text(32, 88 + i * 24, line, { size: 16, fill: pal.muted, cls: tl.cls('fade', 0.5 + i * 0.12) });
  });
  const by = H - 30;
  body += sq(32, by - 11, 12, pal.accent, `${tl.cls('pop', 0.95)}`, 2);
  body += text(52, by, pr.language, { size: 14, fill: pal.text, cls: tl.cls('fade', 0.95) });
  let x = 52 + textWidth(pr.language, 14) + 18;
  (pr.tags || []).slice(0, 3).forEach((tag, k) => {
    const w = textWidth(tag, 13) + 16;
    if (x + w > W - 32) return;
    body +=
      `<g class="${tl.cls('pop', 1.1 + k * 0.12)}"><rect x="${n2(x)}" y="${by - 17}" width="${n2(w)}" height="24" rx="4" fill="${pal.sq[0]}"/>` +
      text(x + w / 2, by, tag, { size: 13, fill: pal.text, anchor: 'middle' }) +
      `</g>`;
    x += w + 8;
  });
  const alt = `${pr.name}: ${pr.description} (${pr.language}${pr.tags?.length ? `; ${pr.tags.join(', ')}` : ''})`;
  return { w: W, h: H, body, tl, alt, index };
}

// ---------------------------------------------------------------- 8. links
export function link({ pal, link: l }) {
  const W = 280;
  const H = 80;
  const tl = new Timeline();
  let body = `<g class="${tl.cls('pop', 0.25)}">${icon(l.icon, 24, 22, 36, pal.accent, l.fallbackIcon || 'globe')}</g>`;
  body += text(76, 48, truncate(l.label, 21, W - 76 - 44), { size: 21, weight: 700, fill: pal.text, cls: tl.cls('fade', 0.45) });
  body += `<path d="M${W - 40} 46l10-10M${W - 38} 36h8v8" fill="none" stroke="${pal.muted}" stroke-width="2" stroke-linecap="round" class="${tl.cls('fade', 0.7)}"/>`;
  return { w: W, h: H, body, tl, alt: l.alt || `${l.label}` };
}

// ---------------------------------------------------------------- 9. footer
export function footer({ cfg, pal }) {
  const W = FULL;
  const H = 200;
  const tl = new Timeline();
  let body = '';
  const cmd = `git push origin ${cfg.branch || 'main'}`;
  const y1 = 66;
  const w1 = textWidth(`$ ${cmd}`, 22) + 6;
  body += `<text x="40" y="${y1}" font-size="22"><tspan fill="${pal.accent}" font-weight="700">$</tspan> <tspan fill="${pal.text}">${esc(cmd)}</tspan></text>`;
  body += `<rect x="38" y="${y1 - 24}" width="${n2(w1)}" height="32" fill="${pal.bg}" opacity="0" class="tr ${tl.cls('wipe', 0.3, { dur: cmd.length * 0.05, steps: cmd.length + 2 })}"/>`;
  const cells = Math.floor((W - 80 + 4) / 16);
  for (let i = 0; i < cells; i++) {
    const lvl = 2 + Math.round((i / (cells - 1)) * 2);
    body += sq(40 + i * 16, 92, 12, pal.sq[lvl], `${tl.cls('pop', 1.0 + i * 0.024, { dur: 0.25 })}`, 2.5);
  }
  const done = 'Everything up-to-date';
  const y3 = 150;
  const w3 = textWidth(done, 22);
  body += text(40, y3, done, { size: 22, fill: pal.accent, weight: 700 });
  body += `<rect x="38" y="${y3 - 24}" width="${n2(w3 + 6)}" height="32" fill="${pal.bg}" opacity="0" class="tr ${tl.cls('wipe', 2.85, { dur: done.length * 0.04, steps: done.length })}"/>`;
  tl.raw(`@keyframes bl{0%,49%{opacity:1}50%,100%{opacity:0}}.bl{animation:bl 1.1s steps(1) infinite}`);
  body += `<g class="${tl.cls('fade', 2.85 + done.length * 0.04)}"><rect x="${n2(40 + w3 + 4)}" y="${y3 - 18}" width="12" height="22" fill="${pal.accent}" class="bl"/></g>`;
  body += text(W - 40, y3, `github.com/${cfg.username}`, { size: 15, fill: pal.muted, anchor: 'end', cls: tl.cls('fade', 3.3) });
  return { w: W, h: H, body, tl, alt: `git push origin ${cfg.branch || 'main'}: Everything up-to-date.` };
}
