// Shared helpers: escaping, seeded randomness, colour maths, font embedding,
// the animation timeline and the card frame every SVG is drawn inside.
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import subsetFont from 'subset-font';

const require = createRequire(import.meta.url);

export const esc = (s) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Round for compact, stable SVG output. */
export const n2 = (v) => {
  const r = Math.round(v * 100) / 100;
  return Object.is(r, -0) ? 0 : r;
};

export const shortHash = (text) => createHash('sha1').update(text).digest('hex').slice(0, 7);

/** Deterministic PRNG so renders only change when the inputs change. */
export function seeded(seedText) {
  let a = parseInt(createHash('sha1').update(seedText).digest('hex').slice(0, 8), 16) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- colour ----------
const hexToRgb = (h) => {
  const x = h.replace('#', '');
  const v = x.length === 3 ? x.split('').map((c) => c + c).join('') : x;
  return [0, 2, 4].map((i) => parseInt(v.slice(i, i + 2), 16));
};
const rgbToHex = (rgb) =>
  '#' + rgb.map((c) => Math.max(0, Math.min(255, Math.round(c))).toString(16).padStart(2, '0')).join('').toUpperCase();

export const mix = (a, b, t) => {
  const A = hexToRgb(a);
  const B = hexToRgb(b);
  return rgbToHex(A.map((c, i) => c + (B[i] - c) * t));
};

/** Sample `n` evenly spaced colours along a multi-stop gradient. */
export function ramp(stops, n) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const p = (i / (n - 1)) * (stops.length - 1);
    const k = Math.min(stops.length - 2, Math.floor(p));
    out.push(mix(stops[k], stops[k + 1], p - k));
  }
  return out;
}

// ---------- text ----------
/** Width of a string in a 600-unit monospace font. */
export const textWidth = (str, size) => [...String(str)].length * size * 0.6;

export function truncate(str, size, maxWidth) {
  const chars = [...String(str)];
  const max = Math.floor(maxWidth / (size * 0.6));
  return chars.length <= max ? str : chars.slice(0, Math.max(1, max - 1)).join('') + '…';
}

export function wrap(str, size, maxWidth, maxLines = Infinity) {
  const max = Math.floor(maxWidth / (size * 0.6));
  const lines = [];
  let line = '';
  for (const word of String(str).split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if ([...next].length > max && line) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    kept[maxLines - 1] = truncate(kept[maxLines - 1] + ' …', size, maxWidth);
    return kept;
  }
  return lines;
}

// ---------- font ----------
const fontCache = new Map();
const FONT_WEIGHTS = [400, 700];

async function loadFont(family, weight) {
  const file = require.resolve(`@fontsource/${family}/files/${family}-latin-${weight}-normal.woff2`);
  return readFile(file);
}

/** Collect every character drawn inside <text> elements of a card body. */
function charsIn(body) {
  const set = new Set(' ');
  for (const m of body.matchAll(/<text\b[^>]*>([\s\S]*?)<\/text>/g)) {
    const inner = m[1]
      .replace(/<[^>]+>/g, '')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&amp;/g, '&');
    for (const ch of inner) set.add(ch);
  }
  return [...set].sort().join('');
}

async function fontFaces(family, chars) {
  if (chars.trim() === '') return '';
  const faces = [];
  for (const weight of FONT_WEIGHTS) {
    const key = `${family}|${weight}|${chars}`;
    if (!fontCache.has(key)) {
      const sub = await subsetFont(await loadFont(family, weight), chars, { targetFormat: 'woff2' });
      fontCache.set(key, sub.toString('base64'));
    }
    faces.push(
      `@font-face{font-family:M;font-weight:${weight};src:url(data:font/woff2;base64,${fontCache.get(key)}) format('woff2')}`,
    );
  }
  return faces.join('');
}

// ---------- animation ----------
/**
 * Every card loops on one clock: build (staggered), hold, clear, pause.
 * Elements that start at the same moment share one @keyframes rule, so the
 * build ripples while the hold and clear stay in step across the card.
 * The non-animated style of every element is the finished card, which is what
 * shows under prefers-reduced-motion or where animation is unsupported.
 */
export class Timeline {
  constructor({ period = 12, clearAt = 10.3, clearSpread = 0.5, clearDur = 0.35 } = {}) {
    this.T = period;
    this.clearAt = clearAt;
    this.clearSpread = clearSpread;
    this.clearDur = clearDur;
    this.entries = new Map();
    this.extra = [];
  }

  /** Returns a class name for an element that appears at `start` seconds. */
  cls(type, start, opts = {}) {
    const s = Math.round(start * 50) / 50;
    const key = `${type}|${s}|${JSON.stringify(opts)}`;
    if (!this.entries.has(key)) this.entries.set(key, { id: `k${this.entries.size}`, type, start: s, opts });
    return this.entries.get(key).id;
  }

  /** Raw CSS for one-off effects (light sweeps, colour shifts). */
  raw(css) {
    this.extra.push(css);
  }

  css() {
    const list = [...this.entries.values()];
    if (!list.length && !this.extra.length) return '';
    const starts = list.map((e) => e.start);
    const lo = Math.min(...starts);
    const hi = Math.max(...starts);
    const pct = (sec) => `${n2(Math.min(100, Math.max(0, (sec / this.T) * 100)))}%`;
    const rules = [];
    for (const e of list) {
      const { id, type, start, opts } = e;
      const dur = opts.dur ?? 0.45;
      const clear = this.clearAt + (hi > lo ? ((start - lo) / (hi - lo)) * this.clearSpread : 0);
      const a = pct(start);
      const b = pct(start + dur * 0.6);
      const c = pct(start + dur);
      const d = pct(clear);
      const f = pct(clear + this.clearDur);
      let kf;
      switch (type) {
        case 'pop':
          kf = `0%,${a}{opacity:0;transform:scale(.2)}${b}{opacity:1;transform:scale(1.15)}${c},${d}{opacity:1;transform:scale(1)}${f},100%{opacity:0;transform:scale(.2)}`;
          break;
        case 'drop': {
          const h = opts.h ?? 40;
          kf = `0%,${a}{opacity:0;transform:translateY(-${h}px)}${b}{opacity:1;transform:translateY(2px)}${c},${d}{opacity:1;transform:translateY(0)}${f},100%{opacity:0;transform:translateY(0)}`;
          break;
        }
        case 'flip':
          kf = `0%,${a}{opacity:0;transform:scaleX(0)}${b}{opacity:1;transform:scaleX(1.06)}${c},${d}{opacity:1;transform:scaleX(1)}${f},100%{opacity:0;transform:scaleX(0)}`;
          break;
        case 'fade':
          kf = `0%,${a}{opacity:0;transform:translateY(6px)}${c},${d}{opacity:1;transform:translateY(0)}${f},100%{opacity:0;transform:translateY(0)}`;
          break;
        case 'wipe': {
          // A background-coloured cover that shrinks to its right edge in steps:
          // a typing effect. The element carries opacity="0", so at rest it hides nothing.
          const steps = opts.steps ?? 20;
          kf = `0%,${a}{opacity:1;transform:scaleX(1);animation-timing-function:steps(${steps},end)}${c},${d}{opacity:1;transform:scaleX(0)}${f},100%{opacity:1;transform:scaleX(1)}`;
          break;
        }
        default:
          throw new Error(`unknown animation type ${type}`);
      }
      const ease = type === 'wipe' ? '' : ';animation-timing-function:cubic-bezier(.3,.7,.4,1)';
      rules.push(`@keyframes ${id}{${kf}}.${id}{animation:${id} ${this.T}s infinite both${ease}}`);
    }
    return rules.join('') + this.extra.join('');
  }
}

const BASE_CSS =
  'text{font-family:M,ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}' +
  '*{transform-box:fill-box;transform-origin:50% 50%}' +
  '.tr{transform-origin:100% 50%}' +
  '@media (prefers-reduced-motion:reduce){*{animation:none!important}}';

/**
 * Wrap a card body in the SVG root, frame, embedded font subset and CSS.
 * `sample` adds the "Sample data" label used when no fetched data exists.
 */
export async function card({ w, h, pal, body, tl, alt, sample = false, font = 'ibm-plex-mono', frame = true }) {
  let content = body;
  if (sample) {
    const label = 'Sample data';
    const lw = textWidth(label, 12) + 20;
    content += `<g><rect x="${n2(w - lw - 16)}" y="14" width="${n2(lw)}" height="22" rx="4" fill="none" stroke="${pal.muted}" stroke-dasharray="3 3"/><text x="${n2(w - lw / 2 - 16)}" y="29.5" font-size="12" fill="${pal.muted}" text-anchor="middle">${label}</text></g>`;
  }
  const faces = await fontFaces(font, charsIn(content));
  const css = faces + BASE_CSS + (tl ? tl.css() : '');
  const frameRect = frame
    ? `<rect x="0.5" y="0.5" width="${w - 1}" height="${h - 1}" rx="10" fill="${pal.bg}" stroke="${pal.border}"/>`
    : '';
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-labelledby="t">` +
    `<title id="t">${esc(alt)}</title><style>${css}</style>${frameRect}${content}</svg>\n`
  );
}

/** Compact <text> element. */
export function text(x, y, str, { size = 16, fill, weight, anchor, cls, extra = '' } = {}) {
  const attrs = [`x="${n2(x)}"`, `y="${n2(y)}"`, `font-size="${size}"`];
  if (fill) attrs.push(`fill="${fill}"`);
  if (weight) attrs.push(`font-weight="${weight}"`);
  if (anchor) attrs.push(`text-anchor="${anchor}"`);
  if (cls) attrs.push(`class="${cls}"`);
  if (extra) attrs.push(extra);
  return `<text ${attrs.join(' ')}>${esc(str)}</text>`;
}

/** The small "~/name" heading every card starts with. */
export function heading(x, y, label, pal, { size = 18, sub } = {}) {
  let out = `<rect x="${x}" y="${y - 12}" width="12" height="12" rx="2" fill="${pal.accent}"/>`;
  out += text(x + 22, y, label, { size, fill: pal.text, weight: 700 });
  if (sub) out += text(x + 22 + textWidth(label, size) + 14, y, sub, { size: 14, fill: pal.muted });
  return out;
}
