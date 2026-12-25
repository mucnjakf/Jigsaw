// The puzzle table: pieces, tray, drawing and touch. js/app.js decides what is on it.

/* ---------- the puzzle ----------
   The board is 1000 units along its long side. A piece is in one of three places:
   the tray, a loose group on the table, or home (locked). A loose group stores how far
   it is from its solved place (dx, dy), so two neighbours fit when their groups agree. */
let size,
  n = 0,
  cols,
  rows,
  seed,
  W,
  H,
  pw,
  ph,
  bw,
  bh,
  pad,
  bev,
  q,
  paths = [];
let homeOrder = [],
  home,
  baked,
  own = [],
  groups = [],
  tray = [],
  hue,
  hues = [];
let started = 0,
  played = 0,
  days = 1,
  lastDay = '',
  doneAt = 0,
  rimDone = false;
let phase = 'none'; // none, pick, deal, play, end, replay

const cx = (i) => ((i % cols) + 0.5) * pw,
  cy = (i) => (floor(i / cols) + 0.5) * ph;
const isEdge = (i) => {
  const c = i % cols,
    r = floor(i / cols);
  return !c || !r || c === cols - 1 || r === rows - 1;
};
const nextTo = (i) => {
  const c = i % cols,
    r = floor(i / cols),
    o = [];
  if (c) o.push(i - 1);
  if (c < cols - 1) o.push(i + 1);
  if (r) o.push(i - cols);
  if (r < rows - 1) o.push(i + cols);
  return o;
};

const cut = (c, r, s) => {
  cols = c;
  rows = r;
  seed = s;
  n = c * r;
  const long = max(pic.width, pic.height);
  W = (1000 * pic.width) / long;
  H = (1000 * pic.height) / long;
  q = pic.width / W;
  pw = W / cols;
  ph = H / rows;
  pad = 0.36 * max(pw, ph);
  bw = pw + 2 * pad;
  bh = ph + 2 * pad;
  bev = clamp(min(pw, ph) * 0.017, 0.3, 1.8);
  paths = outlines(cols, rows, seed, pw, ph);
  home = new Uint8Array(n);
  baked = new Uint8Array(n);
  own = Array(n).fill(null);
  groups = [];
  homeOrder = [];
  tray = [];
  tx = new Float32Array(n);
  ty = new Float32Array(n);
  tt = new Int32Array(n).fill(-9);
  dropAtlas();
  const b = min(q, sqrt(6.5e6 / (W * H)));
  if (!board || board.width !== ceil(W * b)) {
    board = canvas(W * b, H * b);
  }
  B = board.width / W;
  bc = board.getContext('2d');
  wipe();
  bakeQ = [];
  seams = null;
  landings = [];
  gleams = [];
};
const wipe = () => {
  bc.setTransform(1, 0, 0, 1, 0, 0);
  bc.clearRect(0, 0, board.width, board.height);
  baked.fill(0);
};

// Sort pieces into a few colour families, for the tray's colour dots.
const sortColours = () => {
  const k = n < 60 ? 0 : n < 250 ? 5 : 7;
  hue = new Uint8Array(n);
  hues = [];
  if (!k) return;
  const c = canvas(cols, rows),
    g = c.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high';
  g.drawImage(small(pic, 480), 0, 0, cols, rows);
  const d = g.getImageData(0, 0, cols, rows).data,
    lin = (v) => {
      v /= 255;
      return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    };
  const lab = Array.from({ length: n }, (_, i) => {
    const [r, g, b] = [0, 1, 2].map((j) => lin(d[i * 4 + j]));
    const l = Math.cbrt(0.4122 * r + 0.5363 * g + 0.0815 * b),
      m = Math.cbrt(0.2119 * r + 0.6807 * g + 0.1074 * b),
      s = Math.cbrt(0.0883 * r + 0.2817 * g + 0.63 * b);
    return [
      (0.2105 * l + 0.7936 * m - 0.0041 * s) * 0.7,
      (1.978 * l - 2.4286 * m + 0.4506 * s) * 2,
      (0.0259 * l + 0.7828 * m - 0.8087 * s) * 2,
    ];
  });
  const far = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
  let mids = [lab[floor(n / 2)]];
  while (mids.length < k)
    mids.push(lab.reduce((a, b) => (min(...mids.map((m) => far(a, m))) >= min(...mids.map((m) => far(b, m))) ? a : b)));
  for (let t = 0; t < 10; t++) {
    const sum = mids.map(() => [0, 0, 0, 0]);
    lab.forEach((v, i) => {
      let b = 0;
      mids.forEach((m, j) => {
        if (far(v, m) < far(v, mids[b])) b = j;
      });
      hue[i] = b;
      const s = sum[b];
      s[0] += v[0];
      s[1] += v[1];
      s[2] += v[2];
      s[3]++;
    });
    mids = mids.map((m, j) => (sum[j][3] ? sum[j].slice(0, 3).map((v) => v / sum[j][3]) : m));
  }
  const order = mids
    .map((_, j) => j)
    .filter((j) => hue.includes(j))
    .sort((a, b) => mids[b][0] - mids[a][0]);
  hues = order.map((j) => {
    const s = [0, 0, 0, 0];
    hue.forEach((h, i) => {
      if (h === j) {
        s[0] += d[i * 4];
        s[1] += d[i * 4 + 1];
        s[2] += d[i * 4 + 2];
        s[3]++;
      }
    });
    return `rgb(${s.slice(0, 3).map((v) => round(v / s[3]))})`;
  });
  hue = hue.map((h) => order.indexOf(h));
};

/* ---------- drawing pieces ----------
   Pieces at home are painted once into "board". Everything else comes from sprites kept in
   a few shared sheets, drawn at about the resolution they are shown at, so zooming in stays sharp. */
let board,
  bc,
  B = 1,
  bakeQ = [],
  seams = null;
const face = (g, i, linesOnly) => {
  const p = paths[i],
    x = (i % cols) * pw,
    y = floor(i / cols) * ph;
  g.save();
  g.clip(p);
  if (!linesOnly) {
    const a = max(0, x - pad),
      b = max(0, y - pad),
      c = min(W, x + pw + pad),
      d = min(H, y + ph + pad);
    g.drawImage(pic, a * q, b * q, (c - a) * q, (d - b) * q, a - x, b - y, c - a, d - b);
  }
  g.lineWidth = 2 * bev;
  g.translate(bev * 0.55, bev * 0.55);
  g.strokeStyle = 'rgba(255,255,255,.38)';
  g.stroke(p);
  g.translate(-1.1 * bev, -1.1 * bev);
  g.strokeStyle = 'rgba(0,0,0,.4)';
  g.stroke(p);
  g.restore();
};
const place = (i) => bc.setTransform(B, 0, 0, B, (i % cols) * pw * B, floor(i / cols) * ph * B);
const bake = (i) => {
  if (!baked[i]) {
    place(i);
    face(bc, i);
    baked[i] = 1;
  }
};
const erase = (i) => {
  place(i);
  bc.globalCompositeOperation = 'destination-out';
  bc.fill(paths[i]);
  bc.lineWidth = bev;
  bc.stroke(paths[i]);
  bc.globalCompositeOperation = 'source-over';
  baked[i] = 0;
};

let sheets = [],
  sprites = new Map(),
  have = [],
  sheetPx = 0,
  tick = 0,
  deadline = 0,
  fresh = 0,
  layer = 1;
const SHADE = -60,
  ROOM = 17e6;
const dropAtlas = () => {
  sheets.forEach((s) => {
    s.cv.width = s.cv.height = 1;
  });
  sheets = [];
  sprites = new Map();
  have = [];
  sheetPx = 0;
};
const scaleOf = (L) => (L === SHADE ? 60 / max(bw, bh) : 2 ** (L / 2));
const levelFor = (px) => min(ceil(2 * log2(px) - 0.15), floor(2 * log2(min(960 / max(bw, bh), q * 3))));
const sprite = (i, L, must) => {
  const key = i * 128 + L + 64;
  let e = sprites.get(key);
  if (e) {
    e.s.used = tick;
    return e;
  }
  if (!must && clock() > deadline && fresh > 3) return null; // always a few per frame, so a slow phone still gets there
  fresh++;
  const k = scaleOf(L),
    w = bw * k,
    h = bh * k,
    cw = ceil(w) + 2,
    ch = ceil(h) + 2;
  let s = sheets.find((s) => s.L === L && s.n < s.cap);
  if (!s) {
    const side = max(cw, ch) > 300 ? 2048 : 1024,
      nx = floor(side / cw),
      ny = floor(side / ch),
      W2 = nx * cw,
      H2 = ny * ch;
    while (sheetPx + W2 * H2 > ROOM) {
      // make room: let go of the sheet used longest ago
      const old = sheets.filter((s) => s.used < tick - 1).sort((a, b) => a.used - b.used)[0];
      if (!old) break;
      sheets.splice(sheets.indexOf(old), 1);
      sheetPx -= old.cv.width * old.cv.height;
      old.keys.forEach((k) => sprites.delete(k));
      old.cv.width = old.cv.height = 1;
      old.gone = true;
    }
    const cv = canvas(W2, H2);
    sheetPx += W2 * H2;
    s = { L, cv, g: cv.getContext('2d'), n: 0, nx, cap: nx * ny, keys: [], used: tick };
    sheets.push(s);
  }
  const x = (s.n % s.nx) * cw + 1,
    y = floor(s.n / s.nx) * ch + 1;
  s.n++;
  s.keys.push(key);
  s.used = tick;
  s.g.setTransform(k, 0, 0, k, x + pad * k, y + pad * k);
  if (L === SHADE) {
    s.g.shadowColor = '#000';
    s.g.shadowBlur = 5;
    s.g.fill(paths[i]);
  } else face(s.g, i);
  e = { s, x, y, w, h };
  sprites.set(key, e);
  if (L !== SHADE) have[i] = e;
  return e;
};
const look = (i, L) =>
  sprite(i, L) ||
  (have[i] && !have[i].s.gone ? ((have[i].s.used = tick), (keep |= layer), have[i]) : sprite(i, L, true));
// Draw pieces in board units, with a shadow under the whole group first.
const drawPs = (g, ps, L, drop, dark) => {
  const a = g.globalAlpha;
  if (drop) {
    g.globalAlpha = a * dark;
    for (const i of ps) {
      const e = sprite(i, SHADE, true);
      g.drawImage(
        e.s.cv,
        e.x,
        e.y,
        e.w,
        e.h,
        (i % cols) * pw - pad + drop * 0.35,
        floor(i / cols) * ph - pad + drop,
        bw,
        bh,
      );
    }
    g.globalAlpha = a;
  }
  for (const i of ps) {
    const e = look(i, L);
    g.drawImage(e.s.cv, e.x, e.y, e.w, e.h, (i % cols) * pw - pad, floor(i / cols) * ph - pad, bw, bh);
  }
};

/* ---------- screen and view ---------- */
const mainCv = $('table'),
  airCv = $('air'),
  mg = mainCv.getContext('2d'),
  ag = airCv.getContext('2d');
let vw = 0,
  vh = 0,
  dpr = 1,
  sT = 0,
  sB = 0,
  theme = {};
let view = { x: 0, y: 0, k: 1 },
  kFit = 1,
  tween = null,
  fling = null,
  touched = false,
  movedAt = 0;
const measure = () => {
  vw = mainCv.clientWidth;
  vh = mainCv.clientHeight;
  dpr = min(devicePixelRatio || 1, cap);
  if (vw * vh * dpr * dpr > 4.2e6) dpr = min(dpr, 2);
  for (const c of [mainCv, airCv]) {
    const w = round(vw * dpr),
      h = round(vh * dpr);
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
    }
  }
  const s = getComputedStyle($('safe'));
  sT = parseFloat(s.paddingTop) || 0;
  sB = parseFloat(s.paddingBottom) || 0;
};
const dress = () => {
  document.documentElement.dataset.table = prefs.table;
  const s = getComputedStyle(document.documentElement);
  for (const k of ['felt', 'well', 'panel', 'line', 'on', 'dim']) theme[k] = s.getPropertyValue('--' + k).trim();
  tint();
  paint();
};
const foot = () =>
  phase === 'pick'
    ? $('sizes').offsetHeight + 10
    : phase === 'end' && !$('end').hidden
      ? $('end').offsetHeight + 10
      : phase === 'end' || phase === 'replay'
        ? sB + 16
        : stripH();
const fitView = () => {
  const top = sT + 64,
    h = max(80, vh - top - foot()),
    k = min((vw - 24) / W, (h - 16) / H);
  return { k, x: (vw - W * k) / 2, y: top + (h - H * k) / 2 };
};
const glide = (to, ms = 460) => {
  fling = null;
  if (calm || !ms) {
    tween = null;
    view = to;
  } else tween = { a: { ...view }, b: to, t: clock(), ms };
  paint();
};
const fit = (ms) => {
  const f = fitView();
  kFit = f.k;
  touched = false;
  glide(f, ms);
};
const tether = () => {
  const { k } = view,
    m = 30 / k,
    mx = (vw / 2 - view.x) / k,
    my = (vh * 0.42 - view.y) / k;
  view.x += (mx - clamp(mx, -m, W + m)) * k;
  view.y += (my - clamp(my, -m, H + m)) * k;
};
const near = () => 42 / min(pw, ph); // a zoom where pieces are easy to handle
const limit = (k) => clamp(k, kFit * 0.7, max(kFit * 3, 130 / pw));
const zoomed = (x, y, k, v = view) => {
  k = limit(k);
  const f = k / v.k;
  return { k, x: x - (x - v.x) * f, y: y - (y - v.y) * f };
};
const world = (x, y) => ({ x: (x - view.x) / view.k, y: (y - view.y) / view.k });
const seen = (i, m = 0) => {
  const x = cx(i) * view.k + view.x,
    y = cy(i) * view.k + view.y;
  return x > m && x < vw - m && y > sT + 60 + m && y < trayTop() - m;
};

/* ---------- the tray ---------- */
const HEAD = 58,
  TILE = 72;
let filter = 'all',
  shown = [],
  trayOpen = false,
  trayH = 0,
  trayIn = 0,
  sx = 0,
  sy = 0,
  sv = 0,
  sTo = null,
  dragging = false;
let tx,
  ty,
  tt,
  drawn = 0; // where each tray piece is now, so gaps close smoothly
const stripRows = () => (n >= 150 && vh >= 620 ? 2 : 1);
const stripH = () => HEAD + stripRows() * TILE + 8 + sB;
const openH = () => round(vh * 0.74);
const trayTop = () => vh - trayH;
const kTray = () => 47 / max(pw, ph);
const perRow = () => max(1, floor((vw - 12) / TILE));
const slot = (i) => {
  if (trayOpen) {
    const c = perRow();
    return [(vw - c * TILE) / 2 + ((i % c) + 0.5) * TILE, HEAD + (floor(i / c) + 0.5) * TILE];
  }
  const r = stripRows();
  return [12 + (floor(i / r) + 0.5) * TILE, HEAD + ((i % r) + 0.5) * TILE];
};
const scrollMax = () =>
  trayOpen
    ? max(0, ceil(shown.length / perRow()) * TILE + HEAD + 14 + sB - openH())
    : max(0, ceil(shown.length / stripRows()) * TILE + 24 - vw);
const pos = (v) => (v === undefined ? (trayOpen ? sy : sx) : trayOpen ? (sy = v) : (sx = v));
const fits = (i) => filter === 'all' || (filter === 'edge' ? isEdge(i) : hue[i] === filter);
const refilter = () => {
  shown = filter === 'all' ? tray : tray.filter(fits);
  const m = scrollMax();
  if (pos() > m && !dragging) sTo = m;
  const e = tray.reduce((s, i) => s + isEdge(i), 0),
    left = hues.map((_, h) => tray.some((i) => hue[i] === h));
  for (const b of $('chips').children) {
    const f = b.dataset.f;
    b.setAttribute('aria-pressed', String(filter) === f);
    if (f === 'all') b.firstChild.textContent = 'All ' + tray.length;
    else if (f === 'edge') {
      b.firstChild.textContent = 'Edges ' + e;
      b.disabled = !e && filter !== 'edge';
    } else b.disabled = !left[+f] && filter !== +f;
  }
  const none = phase === 'play' && !shown.length;
  show('none', none);
  if (none)
    $('none').textContent = tray.length
      ? 'None of these left in the tray.'
      : 'The tray is empty. The rest are on the table.';
  paint();
};
const setFilter = (f) => {
  filter = f;
  pos(0);
  sv = 0;
  sTo = null;
  tt.fill(-9);
  trayIn = clock();
  refilter();
};
const makeChips = () => {
  $('chips').innerHTML =
    '<button type="button" class="t" data-f="all"><span></span></button><button type="button" class="t" data-f="edge"><span></span></button>' +
    hues
      .map(
        (c, i) =>
          `<button type="button" class="c" data-f="${i}" aria-label="Colour ${i + 1}"><span style="background:${c}"></span></button>`,
      )
      .join('');
};
$('chips').onclick = (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  const f = isNaN(b.dataset.f) ? b.dataset.f : +b.dataset.f;
  setFilter(filter === f ? 'all' : f);
  tap();
};
const range = () =>
  trayOpen
    ? [max(0, floor(sy / TILE)) * perRow(), min(shown.length, (ceil((sy + openH()) / TILE) + 1) * perRow())]
    : [max(0, floor((sx - 12) / TILE)) * stripRows(), min(shown.length, (ceil((sx + vw) / TILE) + 1) * stripRows())];
const openTray = (on) => {
  if (on === trayOpen || phase !== 'play') return;
  const [a, b] = range(),
    px = sx,
    py = sy,
    top = trayTop();
  trayOpen = on;
  sv = 0;
  sTo = null;
  const m = scrollMax();
  if (on) sy = clamp(floor(a / perRow()) * TILE, 0, m);
  else sx = clamp(floor(a / stripRows()) * TILE, 0, m);
  for (let i = a; i < b; i++) {
    const p = shown[i];
    tx[p] += (on ? 0 : sx) - (on ? px : 0);
    ty[p] += (on ? sy : 0) - (on ? 0 : py);
  }
  $('deck').classList.toggle('open', on);
  $('grip').setAttribute('aria-expanded', on);
  paint();
};
const trayAt = (x, y) => {
  // index of the slot under a point
  const lx = x + (trayOpen ? 0 : sx),
    ly = y - trayTop() + (trayOpen ? sy : 0) - HEAD;
  if (ly < 0) return -1;
  if (trayOpen) {
    const c = perRow(),
      i = floor((lx - (vw - c * TILE) / 2) / TILE);
    return i < 0 || i >= c ? -1 : floor(ly / TILE) * c + i;
  }
  const r = stripRows(),
    w = floor(ly / TILE);
  return w >= r || lx < 12 ? -1 : floor((lx - 12) / TILE) * r + w;
};
const slotXY = (i) => {
  const [x, y] = slot(i);
  return { x: x - (trayOpen ? 0 : sx), y: trayTop() + y - (trayOpen ? sy : 0) };
};
const putInTray = (i, at = 0) => {
  own[i] = null;
  tray.splice(at, 0, i);
};

/* ---------- the frame loop ---------- */
let raf = 0,
  last = 0,
  keep = 0,
  dirty = 3; // 1 = the table needs drawing, 2 = the layer above it, 4 = only the tray
const paint = (bits = 3) => {
  dirty |= bits;
  if (!raf) raf = requestAnimationFrame(frame);
};
let held = null,
  landings = [],
  gleams = [],
  deal = null,
  hint = null,
  rim = 0,
  glow = 0,
  sweep = 0,
  bits = [],
  movie = null;
const frame = (now) => {
  raf = 0;
  tick++;
  const raw = keep ? now - last : 0,
    dt = clamp(now - last, 4, 48);
  last = now;
  keep = 0;
  fresh = 0;
  deadline = clock() + 7;
  pace(raw);
  step(now, dt);
  const d = dirty | (keep & 5);
  dirty = 0;
  if (d & 1) drawTable(now);
  else if (d & 4 && trayH > 1) {
    mg.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawn++;
    drawTray(mg, now, trayTop(), true);
  }
  if (d & 2 || keep & 2) drawAir(now);
  if (keep) paint(keep);
};
// If the phone can't keep up while things move, draw at a lower resolution from then on.
let lag = 16,
  late = 0,
  cap = 3;
const pace = (raw) => {
  if (!raw || raw > 500 || phase !== 'play') return;
  lag += (raw - lag) * 0.06;
  late = lag > 30 ? late + 1 : 0;
  if (late > 20 && dpr > 1.5) {
    cap = dpr > 2 ? 2 : 1.5;
    lag = 16;
    late = 0;
    measure();
    dirty |= 3;
  }
};
const step = (now, dt) => {
  if (tween) {
    const { a, b, t, ms } = tween,
      u = clamp((now - t) / ms, 0, 1),
      e = easeIO(u),
      k = a.k * (b.k / a.k) ** e,
      w = abs(b.k - a.k) < a.k * 1e-3 ? e : (k - a.k) / (b.k - a.k);
    view = { k, x: a.x + (b.x - a.x) * w, y: a.y + (b.y - a.y) * w };
    movedAt = now;
    keep |= 3;
    if (u === 1) {
      tween = null;
      view = { ...b };
    }
  }
  if (fling) {
    view.x += fling.x * dt;
    view.y += fling.y * dt;
    const f = exp(-dt / 280);
    fling.x *= f;
    fling.y *= f;
    tether();
    movedAt = now;
    keep |= 3;
    if (hypot(fling.x, fling.y) < 0.02) fling = null;
  }
  // the tray: height, then scrolling with some weight to it
  const want = phase === 'play' ? (trayOpen ? openH() : stripH()) : 0,
    was = trayH;
  if (trayH !== want) {
    trayH = calm || abs(want - trayH) < 0.6 ? want : trayH + (want - trayH) * toward(dt, 75);
    keep |= 3;
  }
  if (was !== trayH || !$('deck').dataset.y) {
    $('deck').style.transform = `translateY(${trayTop()}px)`;
    $('deck').dataset.y = 1;
  }
  if (!dragging && phase === 'play') {
    const p = pos(),
      m = scrollMax();
    if (sTo !== null) {
      const d = sTo - p;
      if (abs(d) < 0.5) {
        pos(sTo);
        sTo = null;
      } else pos(p + d * toward(dt, 90));
      keep |= 4;
    } else if (sv || p < 0 || p > m) {
      let v = p + sv * dt;
      sv *= exp(-dt / 340);
      if (v < 0 || v > m) {
        const e = v < 0 ? 0 : m;
        sv *= exp(-dt / 40);
        v += (e - v) * toward(dt, 80);
        if (abs(v - e) < 0.4 && abs(sv) < 0.05) {
          v = e;
          sv = 0;
        }
      }
      if (abs(sv) < 0.012) sv = 0;
      pos(v);
      keep |= 4;
    }
  }
  if (held) carry(now, dt);
  if (seams) {
    // the cut lines sweep across the photo
    const goal = calm ? n : min(n, ceil(((now - seams.t) / 520) * n));
    while (seams.at < goal && clock() < deadline + 4) {
      const i = seams.order[seams.at++];
      place(i);
      face(bc, i, true);
    }
    if (seams.at >= n) seams = null;
    keep |= 1;
  }
  if (bakeQ.length) {
    let c = 0;
    while (c < bakeQ.length && clock() < deadline + 2) bake(bakeQ[c++]);
    bakeQ.splice(0, c);
    keep |= 1;
  }
  if (deal) stepDeal(now);
  if (movie) {
    const u = clamp((now - movie.t) / movie.ms, 0, 1),
      goal = round(u * n);
    while (movie.at < goal) bake(homeOrder[movie.at++]);
    keep |= 1;
    if (u === 1) {
      movie = null;
      setTimeout(() => {
        if (phase === 'replay') {
          phase = 'end';
          melt();
          setTimeout(() => {
            if (phase === 'end') {
              show('end', true);
              fit();
            }
          }, 1700);
        }
      }, 450);
    }
  }
  if (phase === 'end' && glow < 1) {
    glow = min(1, glow + (calm ? 1 : dt / 1300));
    keep |= 1;
  }
  if (sweep) {
    if (now - sweep > 1500) sweep = 0;
    keep |= 1;
  }
  if (rim) {
    if (now - rim > 1900) rim = 0;
    keep |= 1;
  }
  if (hint) {
    if (now - hint.t > 7000) hint = null;
    keep |= 1;
  }
  // redraw once more after moving stops, to sharpen the pieces on the board
  if (phase === 'play' && view.k * dpr > B * 1.15 && now - movedAt < 160) keep |= 1;
};
const drawTable = (now) => {
  const g = mg,
    top = trayTop(),
    k = view.k;
  drawn++;
  layer = 1;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, vw, vh);
  g.globalAlpha = 1;
  if (phase === 'none') return;
  const onBoard = () => g.setTransform(k * dpr, 0, 0, k * dpr, view.x * dpr, view.y * dpr);
  g.save();
  g.beginPath();
  g.rect(0, 0, vw, top + 24);
  g.clip();
  onBoard();
  const m = 7 / k;
  g.fillStyle = theme.well;
  g.beginPath();
  g.roundRect(-m, -m, W + 2 * m, H + 2 * m, 7 / k);
  g.fill();
  g.strokeStyle = theme.line;
  g.globalAlpha = 0.4;
  g.lineWidth = 1 / k;
  g.stroke();
  g.globalAlpha = 1;
  if (prefs.ghost && phase === 'play') {
    g.globalAlpha = 0.16;
    g.drawImage(pic, 0, 0, W, H);
    g.globalAlpha = 1;
  }
  g.imageSmoothingQuality = 'medium';
  g.drawImage(board, 0, 0, W, H);
  if (phase === 'play' && k * dpr > B * 1.15 && now - movedAt >= 120) {
    const a = world(0, 0),
      b = world(vw, top),
      c0 = clamp(floor(a.x / pw) - 1, 0, cols - 1),
      c1 = clamp(ceil(b.x / pw), 0, cols - 1),
      r0 = clamp(floor(a.y / ph) - 1, 0, rows - 1),
      r1 = clamp(ceil(b.y / ph), 0, rows - 1);
    if ((c1 - c0 + 1) * (r1 - r0 + 1) < 420) {
      const L = levelFor(k * dpr);
      for (let r = r0; r <= r1; r++)
        for (let c = c0; c <= c1; c++) {
          const i = r * cols + c;
          if (!baked[i]) continue;
          const e = sprite(i, L);
          if (e) g.drawImage(e.s.cv, e.x, e.y, e.w, e.h, c * pw - pad, r * ph - pad, bw, bh);
          else keep |= 1;
        }
    }
  }
  if (hint) {
    const a = 0.5 + 0.5 * sin((now - hint.t) / 210);
    g.save();
    g.translate(cx(hint.i) - pw / 2, cy(hint.i) - ph / 2);
    g.fillStyle = theme.line;
    g.globalAlpha = 0.22 + 0.4 * a;
    g.fill(paths[hint.i]);
    g.globalAlpha = 1;
    g.strokeStyle = theme.line;
    g.lineWidth = 2 / k;
    g.stroke(paths[hint.i]);
    g.restore();
  }
  const L = levelFor(k * dpr),
    a = world(0, 0),
    b = world(vw, top);
  for (const o of groups) {
    const ps =
      o.ps.length < 3
        ? o.ps
        : o.ps.filter((i) => {
            const x = cx(i) + o.dx,
              y = cy(i) + o.dy;
            return x > a.x - pw && x < b.x + pw && y > a.y - ph && y < b.y + ph;
          });
    if (!ps.length) continue;
    g.save();
    g.translate(o.dx, o.dy);
    drawPs(g, ps, L, 2.6 / k + pw * 0.02, 0.5);
    g.restore();
  }
  if (rim) {
    const u = (now - rim) / 1900,
      P = 2 * (W + H);
    g.strokeStyle = '#fff';
    g.lineWidth = 4 / k;
    g.lineCap = 'round';
    g.setLineDash([P * 0.2, P]);
    g.lineDashOffset = P * 0.2 - P * 1.2 * easeIO(u);
    g.globalAlpha = 1 - u ** 4;
    g.strokeRect(0, 0, W, H);
    g.setLineDash([]);
    g.globalAlpha = 1;
  }
  if (phase === 'end') {
    g.globalAlpha = glow;
    g.drawImage(pic, 0, 0, W, H);
    g.globalAlpha = 1;
    if (sweep) {
      const u = easeIO(clamp((now - sweep) / 1500, 0, 1)),
        x = -W * 0.6 + u * W * 2.2,
        l = g.createLinearGradient(x - W * 0.3, 0, x + W * 0.3, H * 0.35);
      l.addColorStop(0, 'rgba(255,255,255,0)');
      l.addColorStop(0.5, 'rgba(255,250,245,.62)');
      l.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = l;
      g.fillRect(0, 0, W, H);
    }
  }
  g.restore();
  if (trayH > 1) drawTray(g, now, top);
};
const drawTray = (g, now, top, only) => {
  layer = 4;
  g.save();
  g.globalAlpha = 1;
  if (!only) {
    const s = g.createLinearGradient(0, top - 22, 0, top + 22);
    s.addColorStop(0, 'rgba(0,0,0,0)');
    s.addColorStop(1, 'rgba(0,0,0,.3)');
    g.fillStyle = s;
    g.fillRect(0, top - 22, vw, 44);
    g.fillStyle = theme.panel;
    g.beginPath();
    g.roundRect(0, top, vw, trayH + 40, [22, 22, 0, 0]);
    g.fill();
  }
  g.beginPath();
  g.rect(0, top + HEAD - 4, vw, vh);
  g.clip();
  if (only) {
    g.fillStyle = theme.panel;
    g.fillRect(0, top + HEAD - 5, vw, vh);
  }
  const [a, b] = range(),
    k = kTray(),
    L = levelFor(k * dpr),
    ox = trayOpen ? 0 : sx,
    oy = trayOpen ? sy : 0;
  let popping = false;
  for (let i = a; i < b; i++) {
    const p = shown[i],
      [x, y] = slot(i);
    if (tt[p] < drawn - 1) {
      tx[p] = x;
      ty[p] = y;
    } else if (abs(tx[p] - x) + abs(ty[p] - y) > 0.5) {
      tx[p] += (x - tx[p]) * 0.2;
      ty[p] += (y - ty[p]) * 0.2;
      keep |= 4;
    } else {
      tx[p] = x;
      ty[p] = y;
    }
    tt[p] = drawn;
    if (landings.some((l) => l.tray === p)) continue;
    let s = 1;
    if (trayIn && !calm) {
      const u = clamp((now - trayIn - (i - a) * 22) / 300, 0, 1);
      s = u ? max(0, back(u)) : 0;
      if (u < 1) {
        popping = true;
        keep |= 4;
      }
    }
    if (hint?.i === p) s = 1.12 + 0.08 * sin((now - hint.t) / 210);
    if (!s) continue;
    const f = k * s;
    g.save();
    g.translate(tx[p] - ox, top + ty[p] - oy);
    g.scale(f, f);
    g.translate(-cx(p), -cy(p));
    drawPs(g, [p], L, 2.4 / k, 0.38);
    g.restore();
  }
  g.restore();
  if (!popping) trayIn = 0;
};
const BIT = outlines(3, 3, 4, 14, 14)[4];
const drawAir = (now) => {
  const g = ag;
  layer = 2;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, vw, vh);
  g.globalAlpha = 1;
  if (deal) drawDeal(g, now);
  for (const l of [...landings]) {
    const u = clamp((now - l.t) / l.ms, 0, 1),
      to = l.to(),
      e = u <= 0 ? 0 : easeOut(u),
      s = l.s + (to.s - l.s) * e;
    if (u < 1 || !l.end || !l.end()) {
      const i = l.i;
      g.save();
      g.translate(l.x + (to.x - l.x) * e, l.y + (to.y - l.y) * e - sin(PI * e) * (l.arc || 0));
      g.rotate(l.r * (1 - e));
      g.scale(s, s);
      g.translate(-cx(i), -cy(i));
      drawPs(g, l.ps, levelFor(view.k * dpr), ((1 - e) * 9) / s, 0.3);
      g.restore();
      keep |= 2;
    } else {
      landings.splice(landings.indexOf(l), 1);
      keep |= 3;
    }
  }
  for (const f of [...gleams]) {
    const u = (now - f.t) / 460;
    if (u >= 1) {
      gleams.splice(gleams.indexOf(f), 1);
      keep |= 2;
      continue;
    }
    keep |= 2;
    for (const i of f.ps) {
      const o = own[i] || { dx: 0, dy: 0 },
        x = (cx(i) + o.dx) * view.k + view.x,
        y = (cy(i) + o.dy) * view.k + view.y;
      if (y > trayTop() + 20) continue;
      g.save();
      g.translate(x, y);
      if (f.ps.length === 1) {
        const z = 1 + easeOut(u) * 0.45;
        g.save();
        g.scale(view.k * z, view.k * z);
        g.translate(-pw / 2, -ph / 2);
        g.strokeStyle = '#fff';
        g.globalAlpha = 0.55 * (1 - u);
        g.lineWidth = 1.6 / view.k;
        g.stroke(paths[i]);
        g.restore();
      }
      g.scale(view.k, view.k);
      g.translate(-pw / 2, -ph / 2);
      g.globalAlpha = 0.6 * (1 - u) ** 2;
      g.fillStyle = '#fff';
      g.fill(paths[i]);
      g.restore();
    }
  }
  if (held) {
    const h = held;
    g.save();
    g.translate(h.sx, h.sy);
    g.rotate(h.r);
    g.scale(h.s * 1.05, h.s * 1.05);
    g.translate(-cx(h.i), -cy(h.i));
    drawPs(g, h.ps, levelFor(max(h.s, 1e-3) * dpr), 13 / h.s, 0.3);
    g.restore();
  }
  if (bits.length) {
    // confetti, cut like the pieces
    for (const f of bits) {
      f.y += f.v;
      f.r += f.w;
      f.x += sin(now / 700 + f.p) * 0.6;
      if (f.y < -20) continue;
      g.save();
      g.translate(f.x, f.y);
      g.rotate(f.r);
      g.scale(f.s, f.s * cos(now / 300 + f.p));
      g.translate(-7, -7);
      g.fillStyle = f.c;
      g.fill(BIT);
      g.restore();
    }
    bits = bits.filter((f) => f.y < vh + 30);
    keep |= 2;
  }
};

/* ---------- breaking the photo into pieces ---------- */
const startDeal = () => {
  while (seams && seams.at < n) {
    const i = seams.order[seams.at++];
    place(i);
    face(bc, i, true);
  }
  seams = null;
  phase = 'deal';
  if (calm) {
    wipe();
    beginPlay();
    return;
  }
  fit(500);
  const D = 700 + min(n, 1600) * 0.75,
    v = Math.random;
  deal = {
    t: clock() + 480,
    at: 0,
    D,
    list: Array.from({ length: n }, (_, i) => ({
      i,
      s: ((1 - floor(i / cols) / rows) * 0.62 + v() * 0.38) * D,
      r: (v() - 0.5) * 2.6,
      x: (v() - 0.5) * vw * 0.5,
      h: 14 + v() * 40,
    })).sort((a, b) => a.s - b.s),
    live: [],
  };
  paint();
};
const stepDeal = (now) => {
  const e = now - deal.t;
  keep |= 2;
  while (deal.at < n && deal.list[deal.at].s <= e) {
    const f = deal.list[deal.at++];
    erase(f.i);
    deal.live.push(f);
    keep |= 1;
  }
  deal.live = deal.live.filter((f) => e - f.s < 640);
  if (deal.at >= n && !deal.live.length) {
    deal = null;
    wipe();
    beginPlay();
  }
};
const drawDeal = (g, now) => {
  const e = now - deal.t,
    L = levelFor(view.k * dpr),
    y1 = vh + 40;
  for (const f of deal.live) {
    const u = clamp((e - f.s) / 640, 0, 1),
      x = cx(f.i) * view.k + view.x,
      y = cy(f.i) * view.k + view.y,
      s = view.k * (1 + sin(PI * min(1, u * 1.6)) * 0.25);
    const p = sprite(f.i, L, true),
      a = f.r * u * u;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.translate(x + f.x * u * u, y + (y1 - y) * u ** 2.6 - sin(PI * min(1, u * 1.5)) * f.h);
    g.rotate(a);
    g.scale(s, s);
    g.drawImage(p.s.cv, p.x, p.y, p.w, p.h, -bw / 2, -bh / 2, bw, bh);
  }
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
};

/* ---------- holding a piece ---------- */
const grab = (ps, i, g, x, y, at, s, finger) => {
  held = {
    ps,
    i,
    g,
    fx: x,
    fy: y,
    ox: at.x - x,
    oy: at.y - y,
    sx: at.x,
    sy: at.y,
    s,
    r: 0,
    vx: 0,
    lift: 0,
    finger,
    t: clock(),
    free: false,
    still: { x, y, t: clock() },
    single: ps.length === 1,
  };
  if (hint && ps.includes(hint.i)) hint.t = max(hint.t, clock() - 3500);
  document.body.classList.add('busy');
  buzz(6);
  if (!prefs.tips) {
    prefs.tips = 1;
    keepPrefs();
    hush();
  }
  if (prefs.tips < 2 && view.k < near() * 0.62) {
    prefs.tips = 2;
    keepPrefs();
    say('Hold it still over the board to zoom in.', 5000);
  }
  paint();
};
const carry = (now, dt) => {
  const h = held,
    over = h.single && h.sy > trayTop() - 4,
    ts = over ? kTray() : view.k,
    up = h.finger ? -48 : 0;
  h.lift += (up - h.lift) * toward(dt, 70);
  if (h.single) {
    h.ox *= 1 - toward(dt, 90);
    h.oy *= 1 - toward(dt, 90);
  }
  h.s += (ts - h.s) * toward(dt, 65);
  h.vx *= exp(-dt / 90);
  h.r += (clamp(h.vx * 0.011, -0.16, 0.16) * (h.single ? 1 : 0.15) - h.r) * toward(dt, 80);
  h.sx = h.fx + h.ox;
  h.sy = h.fy + h.oy + h.lift;
  if (h.sy < trayTop() - 56) h.free = true;
  keep |= 2; // stays awake while a piece is up, for the two helpers below
  if (tween || !h.free) return;
  // near the edge of the screen: slide the board along
  const z = 30,
    p = (7 * dt) / 16,
    l = view.x,
    r = view.x + W * view.k,
    t = view.y,
    b = view.y + H * view.k;
  let dx = 0,
    dy = 0;
  if (h.fx < z && l < 30) dx = p;
  else if (h.fx > vw - z && r > vw - 30) dx = -p;
  if (h.sy < sT + 78 && t < sT + 90) dy = p;
  else if (h.sy > trayTop() - 30 && h.sy < trayTop() + 4 && b > trayTop() - 30) dy = -p;
  if (dx || dy) {
    view.x += dx;
    view.y += dy;
    touched = true;
    movedAt = now;
    h.still.t = now;
    keep |= 1;
    return;
  }
  // held still over tiny pieces: zoom in around the piece
  if (hypot(h.fx - h.still.x, h.fy - h.still.y) > 9) h.still = { x: h.fx, y: h.fy, t: now };
  const w = world(h.sx, h.sy);
  if (now - h.still.t > 430 && view.k < near() * 0.62 && w.x > -pw && w.x < W + pw && w.y > -ph && w.y < H + ph) {
    touched = true;
    glide(zoomed(h.sx, h.sy, near()), 420);
    h.still.t = now + 500;
    buzz(4);
  }
};
const release = () => {
  const h = held;
  held = null;
  document.body.classList.remove('busy');
  const { i, g } = h;
  if (h.single && h.sy > trayTop() - 2) {
    const at = trayAt(h.fx, max(h.fy, trayTop() + HEAD + 4)),
      k = at < 0 ? 0 : shown[at] === undefined ? tray.length : tray.indexOf(shown[at]);
    putInTray(i, k);
    refilter();
    const s = shown.indexOf(i);
    if (s >= 0)
      landings.push({
        ps: [i],
        i,
        tray: i,
        x: h.sx,
        y: h.sy,
        s: h.s,
        r: h.r,
        t: clock(),
        ms: 200,
        to: () => ({ ...slotXY(s), s: kTray() }),
        end: () => {
          paint();
          return true;
        },
      });
    save();
    paint();
    return;
  }
  const y = min(h.sy, trayTop() - 16),
    w = world(h.sx, y);
  g.dx = w.x - cx(i);
  g.dy = w.y - cy(i);
  groups.push(g);
  settle(g, { x: h.sx, y: h.sy, s: h.s * 1.05, r: h.r }, i);
  refilter();
  save();
  paint();
};
const settle = (g, from, i) => {
  const m = min(pw, ph),
    tol = clamp(15 / view.k, m * 0.2, m * 0.42),
    close = (o) => abs(g.dx - o.dx) < tol && abs(g.dy - o.dy) < tol,
    ps = [...g.ps],
    zero = { dx: 0, dy: 0 };
  let joined = false;
  if (close(zero)) return goHome(g, from, i);
  for (let more = true; more;) {
    more = false;
    for (const p of [...g.ps])
      for (const x of nextTo(p)) {
        const o = own[x];
        if (!o || o === g || !groups.includes(o) || !close(o)) continue;
        if (o.ps.length >= g.ps.length || !joined) {
          g.dx = o.dx;
          g.dy = o.dy;
        }
        o.ps.forEach((k) => {
          own[k] = g;
          g.ps.push(k);
        });
        groups.splice(groups.indexOf(o), 1);
        joined = more = true;
      }
  }
  if (joined && (close(zero) || g.ps.length === n))
    return goHome(g, { x: (cx(i) + g.dx) * view.k + view.x, y: (cy(i) + g.dy) * view.k + view.y, s: view.k, r: 0 }, i);
  if (joined) {
    gleams.push({ ps: ps.slice(0, 80), t: clock() });
    snap(1);
  }
};
const goHome = (g, from, i) => {
  const ps = g.ps,
    k = groups.indexOf(g);
  if (k >= 0) groups.splice(k, 1);
  ps.forEach((p) => {
    home[p] = 1;
    own[p] = null;
    homeOrder.push(p);
  });
  if (hint && home[hint.i]) hint = null;
  let queued = false;
  landings.push({
    ps,
    i,
    ...from,
    t: clock(),
    ms: from.ms || (calm ? 1 : 130),
    arc: from.arc,
    to: () => ({ x: cx(i) * view.k + view.x, y: cy(i) * view.k + view.y, s: view.k }),
    end() {
      if (!queued) {
        queued = true;
        bakeQ.push(...ps);
        gleams.push({ ps: ps.slice(0, 80), t: clock() });
        snap(2);
        milestones();
        thumbSoon();
      }
      return ps.every((p) => baked[p]);
    },
  });
  tally(true);
};

/* ---------- touch ---------- */
const fingers = new Map();
let act = null,
  press = null,
  lastTap = null,
  longT = 0,
  trail = [];
const pick = (x, y, finger) => {
  const w = world(x, y);
  const hit = (g, r) => {
    const c = floor((w.x - g.dx) / pw),
      y0 = floor((w.y - g.dy) / ph);
    for (let b = y0 - r; b <= y0 + r; b++)
      for (let a = c - r; a <= c + r; a++) {
        if (a < 0 || b < 0 || a >= cols || b >= rows) continue;
        const i = b * cols + a;
        if (own[i] === g && ag.isPointInPath(paths[i], w.x - g.dx - a * pw, w.y - g.dy - b * ph)) return i;
      }
    return -1;
  };
  ag.setTransform(1, 0, 0, 1, 0, 0);
  for (let j = groups.length - 1; j >= 0; j--) {
    const i = hit(groups[j], 1);
    if (i >= 0) return { g: groups[j], i };
  }
  let best = null,
    low = finger ? 26 / view.k : 0; // a fingertip is wide: accept a near miss
  for (const g of groups)
    if (g.ps.length < 4)
      for (const i of g.ps) {
        const d = hypot(w.x - cx(i) - g.dx, w.y - cy(i) - g.dy);
        if (d < low) {
          low = d;
          best = { g, i };
        }
      }
  return best;
};
const lift = (g, i, x, y, finger) => {
  groups.splice(groups.indexOf(g), 1);
  grab(g.ps, i, g, x, y, { x: (cx(i) + g.dx) * view.k + view.x, y: (cy(i) + g.dy) * view.k + view.y }, view.k, finger);
};
const pull = (idx, x, y, finger) => {
  const i = shown[idx];
  if (i === undefined) return false;
  const at = slotXY(idx),
    g = { ps: [i], dx: 0, dy: 0 };
  tray.splice(tray.indexOf(i), 1);
  own[i] = g;
  dragging = false;
  sv = 0;
  clearTimeout(longT);
  act = 'hold';
  grab(g.ps, i, g, x, y, at, kTray(), finger);
  if (trayOpen) openTray(false);
  refilter();
  return true;
};
const live = () => {
  const t = Date.now(),
    d = t - (live.at || 0);
  if (d < 60000) played += d;
  live.at = t;
  awake();
};
mainCv.addEventListener('pointerdown', (e) => {
  if (e.button) return;
  unlock();
  if (phase === 'deal') {
    if (deal && clock() > deal.t + 300) {
      deal = null;
      wipe();
      beginPlay();
    }
    return;
  }
  if (phase === 'end') {
    press = { x: e.clientX, y: e.clientY };
    return;
  }
  if (phase !== 'play') return;
  live();
  const x = e.clientX,
    y = e.clientY,
    finger = e.pointerType !== 'mouse';
  if (act === 'hold') return;
  try {
    mainCv.setPointerCapture(e.pointerId);
  } catch {}
  fingers.set(e.pointerId, { x, y });
  fling = null;
  trail = [{ x, y, t: clock() }];
  clearTimeout(longT);
  if (fingers.size === 2) {
    act = 'pinch';
    tween = null;
    dragging = false;
    press = null;
    return;
  }
  if (fingers.size > 2) return;
  if (y >= trayTop()) {
    act = 'tray';
    press = { x, y, idx: trayAt(x, y), p0: pos(), finger, mode: '' };
    sv = 0;
    sTo = null;
    dragging = true;
    if (finger)
      longT = setTimeout(() => {
        if (act === 'tray' && !press.mode) pull(press.idx, press.x, press.y, true);
      }, 260);
    return;
  }
  if (trayOpen) openTray(false);
  tween = null;
  const hit = pick(x, y, finger);
  press = { x, y, hit, finger };
  act = hit ? 'press' : 'pan';
});
mainCv.addEventListener('pointermove', (e) => {
  const was = fingers.get(e.pointerId);
  if (!was) return;
  const x = e.clientX,
    y = e.clientY,
    t = clock();
  if (act === 'pinch') {
    const two = () => {
      const [a, b] = fingers.values();
      return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: max(24, hypot(a.x - b.x, a.y - b.y)) };
    };
    const a = two();
    fingers.set(e.pointerId, { x, y });
    const b = two();
    view.x += b.x - a.x;
    view.y += b.y - a.y;
    view = zoomed(b.x, b.y, (view.k * b.d) / a.d);
    tether();
    touched = true;
    movedAt = t;
    paint();
    return;
  }
  fingers.set(e.pointerId, { x, y });
  trail.push({ x, y, t });
  while (trail.length > 2 && t - trail[0].t > 90) trail.shift();
  if (act === 'hold') {
    held.vx = held.vx * 0.6 + (x - was.x) * 6;
    held.fx = x;
    held.fy = y;
    paint(2);
    return;
  }
  const dx = x - press.x,
    dy = y - press.y;
  if (act === 'tray') {
    if (!press.mode) {
      const along = trayOpen ? abs(dy) : abs(dx),
        across = trayOpen ? abs(dx) : -dy;
      if (!press.finger ? hypot(dx, dy) > 5 && press.idx >= 0 : across > 9 && across > along * 0.75) {
        if (pull(press.idx, x, y, press.finger)) return;
      }
      if (hypot(dx, dy) > 9) {
        press.mode = 'scroll';
        press.x = x;
        press.y = y;
        clearTimeout(longT);
      }
      return;
    }
    const m = scrollMax();
    let v = press.p0 - (trayOpen ? y - press.y : x - press.x);
    if (v < 0) v *= 0.4;
    else if (v > m) v = m + (v - m) * 0.4;
    pos(v);
    paint(4);
    return;
  }
  if (act === 'press' && hypot(dx, dy) > 5) {
    act = 'hold';
    lift(press.hit.g, press.hit.i, x, y, press.finger);
    return;
  }
  if (act === 'pan') {
    if (!press.far && hypot(dx, dy) < 5) return;
    press.far = true;
    view.x += x - was.x;
    view.y += y - was.y;
    tether();
    touched = true;
    movedAt = t;
    paint();
  }
});
const lifted = (e) => {
  if (phase === 'end') {
    if (press && hypot(e.clientX - press.x, e.clientY - press.y) < 8 && glow === 1) {
      show('end', $('end').hidden);
      fit();
    }
    press = null;
    return;
  }
  if (!fingers.delete(e.pointerId)) return;
  clearTimeout(longT);
  const a = act,
    t = clock(),
    o = trail[0],
    gap = o ? t - o.t : 0;
  if (a === 'pinch') {
    if (fingers.size === 1) {
      const [p] = fingers.values();
      act = 'pan';
      press = { ...p, far: true };
      trail = [];
    } else if (!fingers.size) act = null;
    return;
  }
  if (fingers.size) return;
  act = null;
  if (a === 'hold') {
    if (held) release();
    return;
  }
  if (a === 'tray') {
    dragging = false;
    if (press.mode && gap > 5 && t - trail[trail.length - 1].t < 60)
      sv = clamp(-(trayOpen ? e.clientY - o.y : e.clientX - o.x) / gap, -5, 5);
    paint(4);
    return;
  }
  if (a === 'pan' && press.far && gap > 5 && t - trail[trail.length - 1].t < 50) {
    const v = { x: (e.clientX - o.x) / gap, y: (e.clientY - o.y) / gap };
    if (hypot(v.x, v.y) > 0.15 && !calm) fling = v;
    paint();
  }
  if ((a === 'pan' || a === 'press') && !press.far) {
    // double tap: zoom in here, or back out
    if (lastTap && t - lastTap.t < 320 && hypot(lastTap.x - press.x, lastTap.y - press.y) < 34) {
      lastTap = null;
      if (view.k < near() * 0.8 || view.k < kFit * 1.3) {
        touched = true;
        glide(zoomed(press.x, press.y, max(near(), kFit * 2)));
      } else fit();
    } else lastTap = { x: press.x, y: press.y, t };
  }
};
mainCv.addEventListener('pointerup', lifted);
mainCv.addEventListener('pointercancel', lifted);
mainCv.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    if (phase !== 'play') return;
    live();
    if (e.clientY > trayTop()) {
      sTo = clamp((sTo ?? pos()) + e.deltaY + e.deltaX, 0, scrollMax());
      sv = 0;
      paint(4);
    } else {
      tween = null;
      view = zoomed(e.clientX, e.clientY, view.k * exp(-clamp(e.deltaY, -120, 120) * (e.ctrlKey ? 0.01 : 0.002)));
      tether();
      touched = true;
      movedAt = clock();
      paint();
    }
  },
  { passive: false },
);
for (const t of ['gesturestart', 'contextmenu'])
  document.addEventListener(t, (e) => {
    if ($('shelf').hidden || t === 'gesturestart') e.preventDefault();
  });
{
  let y0 = 0,
    done = false;
  const g = $('grip');
  g.onpointerdown = (e) => {
    y0 = e.clientY;
    done = false;
    try {
      g.setPointerCapture(e.pointerId);
    } catch {}
  };
  g.onpointermove = (e) => {
    if (!done && e.buttons && abs(e.clientY - y0) > 14) {
      done = true;
      openTray(e.clientY < y0);
    }
  };
  g.onclick = () => {
    if (!done) openTray(!trayOpen);
    done = false;
    tap();
  };
}
addEventListener('resize', () => {
  measure();
  if (phase !== 'none') {
    if (!touched || phase !== 'play') fit(0);
    else tether();
    tt.fill(-9);
    const m = scrollMax();
    if (pos() > m) pos(m);
    $('deck').dataset.y = '';
  }
  if (!$('pip').hidden) placePip();
  front.size?.(); // not there yet while the page is loading
  paint();
});

/* ---------- sound and touch feedback ---------- */
let audio,
  noise,
  combo = 0,
  comboAt = 0;
const unlock = () => {
  if (!prefs.sound) return;
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state !== 'running') audio.resume();
  } catch {}
};
const tone = (f, at, len, vol, type = 'sine') => {
  if (!prefs.sound || !audio) return;
  try {
    const o = audio.createOscillator(),
      g = audio.createGain(),
      t = audio.currentTime + at;
    o.type = type;
    o.frequency.value = f;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(audio.destination);
    o.start(t);
    o.stop(t + len + 0.02);
  } catch {}
};
const knock = (f, vol) => {
  if (!prefs.sound || !audio) return;
  try {
    if (!noise) {
      noise = audio.createBuffer(1, audio.sampleRate * 0.05, audio.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3;
    }
    const s = audio.createBufferSource(),
      b = audio.createBiquadFilter(),
      g = audio.createGain();
    s.buffer = noise;
    b.type = 'bandpass';
    b.frequency.value = f;
    b.Q.value = 1.4;
    g.gain.value = vol;
    s.connect(b).connect(g).connect(audio.destination);
    s.start();
  } catch {}
};
const SCALE = [523, 587, 659, 784, 880, 1047, 1175, 1319];
const snap = (k) => {
  knock(k === 2 ? 1500 : 1100, 0.7);
  buzz(k === 2 ? 14 : 9);
  if (k === 2) {
    const t = clock();
    combo = t - comboAt < 9000 ? min(combo + 1, SCALE.length - 1) : 0;
    comboAt = t;
    tone(SCALE[combo], 0.01, 0.5, 0.07);
  }
};
const chord = (a, gap = 0.11) => a.forEach((f, i) => tone(f, i * gap, 1.5, 0.08));
const tap = () => {
  unlock();
  knock(2200, 0.2);
};
const buzz = (ms) => {
  if (prefs.buzz)
    try {
      navigator.vibrate?.(ms);
    } catch {}
};
let wake = null;
const awake = async () => {
  if (wake || !navigator.wakeLock || document.hidden) return;
  wake = 1;
  try {
    wake = await navigator.wakeLock.request('screen');
    wake.addEventListener('release', () => {
      wake = null;
    });
  } catch {
    setTimeout(() => {
      wake = null;
    }, 60000);
  }
};
setInterval(() => {
  if (wake?.release && Date.now() - (live.at || 0) > 240000) wake.release();
}, 30000);
