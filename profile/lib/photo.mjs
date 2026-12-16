// Turns the profile photo into an N x N grid of shade levels (0..6) with the
// plain background marked empty.
import sharp from 'sharp';

const lum = (r, g, b) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;

/**
 * cfg: { crop: { left, top, size } | null, grid, backgroundTolerance, gamma }; file: absolute path
 * Returns { n, cells: [{ x, y, empty, q }] } where q is 0 (darkest) .. 6 (lightest).
 */
export async function photoGrid(cfg, file) {
  const n = cfg.grid ?? 40;
  const sub = 4; // sample 4x4 pixels per cell
  let img = sharp(file).removeAlpha();
  if (cfg.crop) {
    const { left, top, size } = cfg.crop;
    img = img.extract({ left, top, width: size, height: size });
  }
  const { data } = await img
    .resize(n * sub, n * sub, { fit: 'cover', position: cfg.crop ? 'centre' : 'attention' })
    .raw()
    .toBuffer({ resolveWithObject: true });

  const W = n * sub;
  const rgb = [];
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      let r = 0, g = 0, b = 0;
      for (let dy = 0; dy < sub; dy++) {
        for (let dx = 0; dx < sub; dx++) {
          const i = ((y * sub + dy) * W + (x * sub + dx)) * 3;
          r += data[i];
          g += data[i + 1];
          b += data[i + 2];
        }
      }
      const k = sub * sub;
      rgb.push([r / k, g / k, b / k]);
    }
  }

  // Background colour = median of the border cells.
  const border = [];
  for (let i = 0; i < n; i++) border.push(rgb[i], rgb[(n - 1) * n + i], rgb[i * n], rgb[i * n + n - 1]);
  const med = [0, 1, 2].map((c) => {
    const v = border.map((p) => p[c]).sort((a, b) => a - b);
    return v[Math.floor(v.length / 2)];
  });
  const tol = (cfg.backgroundTolerance ?? 0.12) * 255;
  const dist = (p) => Math.hypot(p[0] - med[0], p[1] - med[1], p[2] - med[2]);

  // Flood fill from the edges through cells close to the background colour.
  const empty = new Uint8Array(n * n);
  const stack = [];
  for (let i = 0; i < n; i++) stack.push([i, 0], [i, n - 1], [0, i], [n - 1, i]);
  while (stack.length) {
    const [x, y] = stack.pop();
    if (x < 0 || y < 0 || x >= n || y >= n) continue;
    const idx = y * n + x;
    if (empty[idx] || dist(rgb[idx]) > tol) continue;
    empty[idx] = 1;
    stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
  }

  // Normalise foreground brightness so the face uses the full shade range.
  const fg = [];
  rgb.forEach((p, i) => { if (!empty[i]) fg.push(lum(...p)); });
  fg.sort((a, b) => a - b);
  const lo = fg[Math.floor(fg.length * 0.03)] ?? 0;
  const hi = fg[Math.floor(fg.length * 0.97)] ?? 1;
  const gamma = cfg.gamma ?? 0.9;

  const cells = rgb.map((p, i) => {
    const v = Math.min(1, Math.max(0, (lum(...p) - lo) / Math.max(1e-6, hi - lo)));
    return { x: i % n, y: Math.floor(i / n), empty: !!empty[i], q: Math.round(Math.pow(v, gamma) * 6) };
  });
  return { n, cells };
}
