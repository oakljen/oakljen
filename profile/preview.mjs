// Local preview: the README's cards in light and dark side by side, each at
// GitHub's README content width. Usage: node profile/preview.mjs [port]
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.argv[2] || process.env.PORT || 4173);
const README_WIDTH = 830; // content width of a profile README on github.com (desktop)

const attr = (tag, name) => (tag.match(new RegExp(`${name}="([^"]*)"`)) || [])[1] || '';

async function page() {
  const md = await readFile(join(ROOT, 'README.md'), 'utf8');
  const rows = [...md.matchAll(/<p align="center">([\s\S]*?)<\/p>/g)].map((m) =>
    [...m[1].matchAll(/(?:<a href="([^"]*)">)?<picture><source[^>]*srcset="([^"]+)"[^>]*><img([^>]*)><\/picture>/g)].map((p) => ({
      href: p[1] || '',
      dark: p[2],
      light: attr(p[3], 'src'),
      width: attr(p[3], 'width'),
      alt: attr(p[3], 'alt'),
    })),
  );
  const column = (theme) =>
    rows
      .map(
        (items) =>
          `<p align="center">${items
            .map((i) => {
              const img = `<img src="/${theme === 'dark' ? i.dark : i.light}" width="${i.width}" alt="${i.alt}">`;
              return i.href ? `<a href="${i.href}">${img}</a>` : img;
            })
            .join('\n')}</p>`,
      )
      .join('\n');
  return `<!doctype html><html><head><meta charset="utf-8"><title>Profile cards preview</title>
<style>
  body{margin:0;font:14px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;background:#f6f8fa}
  header{padding:14px 24px;display:flex;gap:16px;align-items:center;border-bottom:1px solid #d1d9e0;background:#fff}
  header b{font-size:15px} header span{color:#59636e}
  button{font:inherit;padding:4px 12px;border-radius:6px;border:1px solid #d1d9e0;background:#f6f8fa;cursor:pointer}
  main{display:flex;flex-wrap:wrap;gap:32px;padding:24px;justify-content:center}
  .col{border-radius:6px;padding:24px;box-sizing:content-box;width:${README_WIDTH}px}
  .col h2{margin:0 0 12px;font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:.06em}
  .light{background:#fff;border:1px solid #d1d9e0;color:#59636e}
  .dark{background:#0d1117;border:1px solid #3d444d;color:#9198a1}
  .col p{margin:0 0 16px} img{max-width:100%;vertical-align:middle}
</style></head><body>
<header><b>Profile cards</b><span>Light and dark at GitHub's ${README_WIDTH}px README width. Every card loops on a 12 s cycle.</span>
<button onclick="document.querySelectorAll('main img').forEach(i=>{const u=new URL(i.src);u.searchParams.set('t',Date.now());i.src=u})">Restart animations</button></header>
<main><section class="col light"><h2>Light</h2>${column('light')}</section><section class="col dark"><h2>Dark</h2>${column('dark')}</section></main>
</body></html>`;
}

const TYPES = { '.svg': 'image/svg+xml', '.html': 'text/html; charset=utf-8', '.jpg': 'image/jpeg', '.png': 'image/png' };

createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/') {
      res.writeHead(200, { 'Content-Type': TYPES['.html'], 'Cache-Control': 'no-store' });
      return res.end(await page());
    }
    const file = normalize(join(ROOT, decodeURIComponent(url.pathname)));
    if (!file.startsWith(join(ROOT, 'profile')) || !TYPES[extname(file)]) throw Object.assign(new Error('not found'), { code: 'ENOENT' });
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)], 'Cache-Control': 'no-store' });
    res.end(body);
  } catch (e) {
    res.writeHead(e.code === 'ENOENT' ? 404 : 500, { 'Content-Type': 'text/plain' });
    res.end(e.code === 'ENOENT' ? 'Not found' : String(e));
  }
}).listen(PORT, '127.0.0.1', () => console.log(`Preview: http://localhost:${PORT}/`));
