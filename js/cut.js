// How a photo is cut: piece outlines, grid sizes and colour families. Also the small helpers every file uses.

const $ = (id) => document.getElementById(id);
const { abs, min, max, round, floor, ceil, sqrt, PI, sin, cos, exp, log2, hypot } = Math;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const SIZES = [24, 54, 100, 200, 300, 500, 750, 1000, 1500, 2000];
const clamp = (v, a, b) => max(a, min(b, v));
const canvas = (w, h) =>
  Object.assign(document.createElement('canvas'), { width: max(1, ceil(w)), height: max(1, ceil(h)) });
const show = (id, on) => {
  $(id).hidden = !on;
};
const clock = () => performance.now();
const easeOut = (u) => 1 - (1 - u) ** 3,
  easeIO = (u) => (u < 0.5 ? 4 * u ** 3 : 1 - (2 - 2 * u) ** 3 / 2),
  back = (u) => 1 + 2.2 * (u - 1) ** 3 + 1.2 * (u - 1) ** 2;
const toward = (dt, ms) => 1 - exp(-dt / ms);
const prefs = { sound: true, buzz: true, ghost: false, table: 'ink', size: 100, tips: 0, ...disk.get('jig-prefs') };
const keepPrefs = () => disk.set('jig-prefs', prefs);

/* ---------- the cut ---------- */
const rng = (s) => () => {
  s = (s + 0x6d2b79f5) | 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const shuffle = (a, r = Math.random) => {
  for (let i = a.length - 1; i > 0; i--) {
    const k = floor(r() * (i + 1));
    [a[i], a[k]] = [a[k], a[i]];
  }
  return a;
};
let pic; // the photo, as a canvas
const grid = (n) => {
  // columns and rows: close to n, with nearly square pieces
  const a = pic.width / pic.height,
    mid = round(sqrt(n * a));
  let best,
    low = Infinity;
  for (let c = max(2, mid - 4); c <= mid + 4; c++) {
    const r = max(2, round(n / c)),
      s = (abs(c * r - n) / n) * 20 + abs(Math.log((a * r) / c));
    if (s < low) {
      low = s;
      best = [c, r];
    }
  }
  return best;
};
const total = (n) => {
  const [c, r] = grid(n);
  return c * r;
};

// Outlines of every piece, each in its own coordinates. The same seed always gives the same cut.
const outlines = (cols, rows, seed, pw, ph, pen = () => new Path2D()) => {
  const r = rng(seed),
    j = () => (r() - 0.5) * 0.08,
    t = 0.1;
  const edge = () => {
    const s = r() < 0.5 ? -1 : 1,
      a = j(),
      b = j(),
      c = j(),
      d = j(),
      e = j();
    return [
      [0, 0],
      [0.2, a],
      [0.5 + b + d, c - t],
      [0.5 - t + b, t + c],
      [0.5 - 2 * t + b - d, 3 * t + c],
      [0.5 + 2 * t + b - d, 3 * t + c],
      [0.5 + t + b, t + c],
      [0.5 + b + d, c - t],
      [0.8, e],
      [1, 0],
    ].map(([l, w]) => [l, w * s]);
  };
  const lines = (a, b, inner) =>
    Array.from({ length: a }, (_, y) => Array.from({ length: b }, (_, x) => (inner(y, x) ? edge() : null)));
  const Hz = lines(rows + 1, cols, (y) => y > 0 && y < rows),
    Vt = lines(rows, cols + 1, (_, x) => x > 0 && x < cols);
  const side = (p, e, map, rev) => {
    const q = (
      e || [
        [0, 0],
        [1, 0],
      ]
    ).map(([l, w]) => map(l, w));
    if (rev) q.reverse();
    if (q.length < 3) p.lineTo(...q[1]);
    else for (let i = 1; i < 10; i += 3) p.bezierCurveTo(...q[i], ...q[i + 1], ...q[i + 2]);
  };
  return Array.from({ length: cols * rows }, (_, i) => {
    const c = i % cols,
      y = floor(i / cols),
      p = pen();
    p.moveTo(0, 0);
    side(p, Hz[y][c], (l, w) => [l * pw, w * ph]);
    side(p, Vt[y][c + 1], (l, w) => [pw + w * pw, l * ph]);
    side(p, Hz[y + 1][c], (l, w) => [l * pw, ph + w * ph], true);
    side(p, Vt[y][c], (l, w) => [w * pw, l * ph], true);
    p.closePath();
    return p;
  });
};
