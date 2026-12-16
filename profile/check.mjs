// Validates every card: parses as SVG (sharp/librsvg rejects malformed XML),
// follows GitHub's image rules, and renders the resting state to PNG for review.
// Usage: node profile/check.mjs   (PNGs go to profile/data/png/, which is gitignored)
import { mkdir, readdir, readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const HERE = dirname(fileURLToPath(import.meta.url));
const CARDS = join(HERE, 'cards');
const PNG = join(HERE, 'data', 'png');
await mkdir(PNG, { recursive: true });

const files = (await readdir(CARDS)).filter((f) => f.endsWith('.svg')).sort();
let failed = 0;
for (const f of files) {
  const svg = await readFile(join(CARDS, f), 'utf8');
  const problems = [];
  if (!svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')) problems.push('missing SVG root/namespace');
  if (/<script/i.test(svg)) problems.push('contains <script>');
  if (/:hover/.test(svg)) problems.push('uses :hover');
  if (/(href|src)="(?!#|data:)/i.test(svg) || /url\((?!#|data:)/i.test(svg)) problems.push('references an outside file');
  if (!/<title[^>]*>[^<]+<\/title>/.test(svg)) problems.push('no <title>');
  if (!svg.includes('prefers-reduced-motion')) problems.push('no reduced-motion rule');
  if (/<text/.test(svg) && !svg.includes('@font-face')) problems.push('text without embedded font');
  const ids = [...svg.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
  if (new Set(ids).size !== ids.length) problems.push('duplicate ids');
  try {
    const meta = await sharp(Buffer.from(svg)).metadata();
    if (meta.format !== 'svg') problems.push(`parsed as ${meta.format}`);
    await sharp(Buffer.from(svg), { density: 72 }).png().toFile(join(PNG, f.replace('.svg', '.png')));
  } catch (e) {
    problems.push(`does not parse: ${e.message}`);
  }
  const kb = (Buffer.byteLength(svg) / 1024).toFixed(0).padStart(4);
  console.log(`${problems.length ? 'FAIL' : ' ok '} ${kb} KB  ${f}${problems.length ? '  -> ' + problems.join('; ') : ''}`);
  if (problems.length) failed++;
}
console.log(failed ? `\n${failed} of ${files.length} cards failed.` : `\nAll ${files.length} cards are valid.`);
process.exit(failed ? 1 : 0);
