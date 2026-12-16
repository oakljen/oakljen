// Logos come from simple-icons; anything it lacks gets a plain line icon.
import * as simpleIcons from 'simple-icons';
import { n2 } from './core.mjs';

const BY_SLUG = new Map();
for (const icon of Object.values(simpleIcons)) {
  if (icon && typeof icon === 'object' && icon.slug && icon.path) BY_SLUG.set(icon.slug, icon);
}

// 24x24 line icons, drawn with strokes.
const LINE = {
  code: 'M8 7l-5 5 5 5M16 7l5 5-5 5M13.5 4l-3 16',
  hash: 'M9 3L7 21M17 3l-2 18M4 8.5h17M3 15.5h17',
  frame: 'M3 4h18v12H3zM9 20h6M12 16v4M10 8l4 2-4 2z',
  mail: 'M3 5h18v14H3zM3 6l9 7 9-7',
  globe: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M3 12h18M12 3c3 3.2 3 14.8 0 18M12 3c-3 3.2-3 14.8 0 18',
  linkedin: 'M3 3h18v18H3zM7.5 10v7M7.5 7v.01M11.5 17v-7M11.5 13a3 3 0 0 1 6 0v4',
  terminal: 'M3 4h18v16H3zM7 9l3 3-3 3M12 15h5',
  pin: 'M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21zM12 7.5a2 2 0 1 0 0 4a2 2 0 1 0 0-4',
};

/** True if simple-icons has this slug at the pinned version. */
export const hasLogo = (slug) => BY_SLUG.has(slug);

/**
 * Draw an icon in a size x size box at (x, y).
 * `ref` is a simple-icons slug, or "line:<name>" for a line icon.
 * Unknown slugs fall back to the `fallback` line icon.
 */
export function icon(ref, x, y, size, color, fallback = 'code') {
  const s = size / 24;
  const tf = `translate(${n2(x)} ${n2(y)}) scale(${n2(s)})`;
  if (ref && !String(ref).startsWith('line:') && BY_SLUG.has(ref)) {
    return `<path transform="${tf}" d="${BY_SLUG.get(ref).path}" fill="${color}"/>`;
  }
  const name = String(ref || '').startsWith('line:') ? ref.slice(5) : fallback;
  const d = LINE[name] || LINE[fallback] || LINE.code;
  return `<path transform="${tf}" d="${d}" fill="none" stroke="${color}" stroke-width="${n2(1.8)}" stroke-linecap="round" stroke-linejoin="round"/>`;
}
