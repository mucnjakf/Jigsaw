// The app around the table: progress, saving, the shelf of puzzles, and moving between screens.

let cur = null; // the open puzzle: {id, added, w, h, side, photo, thumb, best}
const day = (t) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
const span = (ms) => {
  const m = round(ms / 60000),
    h = floor(m / 60);
  return m < 1 ? 'under a minute' : h ? `${h} h ${m % 60} min` : `${m} min`;
};
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
};

/* ---------- messages and sheets ---------- */
let sayT = 0;
const say = (t, ms = 3200) => {
  $('say').textContent = t;
  $('say').classList.add('on');
  clearTimeout(sayT);
  sayT = setTimeout(hush, ms);
};
const hush = () => $('say').classList.remove('on');
const shut = (id) =>
  new Promise((ok) => {
    const d = $(id);
    if (!d.open) return ok();
    d.classList.add('bye');
    setTimeout(
      () => {
        d.classList.remove('bye');
        d.close();
        ok();
      },
      calm ? 0 : 190,
    );
  });
for (const id of ['menu', 'ask', 'opts'])
  $(id).addEventListener('click', (e) => {
    if (e.target === $(id)) shut(id);
  });
const ask = (head, text, buttons) => {
  $('askh').textContent = head;
  $('askp').textContent = text;
  $('askb').replaceChildren(
    ...buttons.map(([label, run, look]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = look || 'alt';
      b.textContent = label;
      b.onclick = async () => {
        await shut('ask');
        run?.();
      };
      return b;
    }),
  );
  if (!$('ask').open) $('ask').showModal();
};

/* ---------- progress ---------- */
const tally = (hop) => {
  const h = homeOrder.length;
  $('cnt').textContent = h;
  $('of').textContent = 'of ' + n;
  $('ring').style.strokeDashoffset = 100 - (100 * h) / n;
  if (hop && !calm) {
    const c = $('cnt');
    c.classList.remove('hop');
    void c.offsetWidth;
    c.classList.add('hop');
  }
};
const milestones = () => {
  const h = homeOrder.length;
  if (h === n) {
    finish();
    return;
  }
  if (!rimDone && n > 30) {
    let all = true;
    for (let i = 0; i < n && all; i++) if (isEdge(i) && !home[i]) all = false;
    if (all) {
      rimDone = true;
      rim = clock();
      chord([523, 659, 784], 0.09);
      say('The whole edge is in.');
      if (filter === 'edge') setFilter('all');
      save();
    }
  }
  if (!halfway && h >= n / 2) {
    halfway = true;
    say('Halfway there.');
    save();
  }
};
const melt = () => {
  glow = 0;
  sweep = calm ? 0 : clock() + 500;
  chord([523, 659, 784, 1047, 1319], 0.14);
  if (!calm) {
    const c = ['#ffb9c6', '#4a61f0', '#ffd36e', '#ffffff', ...hues];
    bits = Array.from({ length: 80 }, (_, i) => ({
      x: Math.random() * vw,
      y: -20 - Math.random() * vh * 0.9,
      v: 1.8 + Math.random() * 2.2,
      s: 0.7 + Math.random() * 0.8,
      r: Math.random() * 7,
      w: (Math.random() - 0.5) * 0.09,
      p: Math.random() * 7,
      c: c[i % c.length],
    }));
  }
  paint();
};
const finish = () => {
  doneAt = Date.now();
  const before = cur.best?.[size];
  record = before && played < before;
  cur.best = { ...cur.best, [size]: min(before || Infinity, played) };
  save();
  keepThumb();
  held = null;
  hint = null;
  const id = cur.id;
  setTimeout(
    () => {
      if (cur?.id !== id || phase !== 'play') return;
      phase = 'end';
      document.body.classList.add('away');
      show('deck', false);
      show('none', false);
      closePip();
      hush();
      fit(900);
      melt();
      buzz([20, 60, 20, 60, 40]);
      setTimeout(
        () => {
          if (cur?.id === id) ending();
        },
        calm ? 0 : 2100,
      );
    },
    calm ? 0 : 420,
  );
};
let record = false,
  halfway = false;
const ending = () => {
  if (phase !== 'end') return;
  $('stats').textContent =
    `${n} pieces in ${span(played)}` +
    (days > 1 ? `, over ${days} days.` : '.') +
    (record ? ' Your fastest at this size.' : '');
  show('end', true);
  fit(700);
};

/* ---------- saving: one slot for each size of each photo ---------- */
const slotKey = (id, z) => `jig-${id}-${z}`;
const pack = () => {
  const t = [...tray],
    lo = groups.map((g) => [round(g.dx * 10) / 10, round(g.dy * 10) / 10, g.ps]);
  if (held) {
    if (held.single) t.unshift(held.i);
    else lo.push([round(held.g.dx), round(held.g.dy), held.ps]);
  }
  return {
    v: 1,
    z: size,
    c: cols,
    r: rows,
    s: seed,
    h: homeOrder,
    lo,
    t,
    a: started,
    l: Date.now(),
    ms: played,
    dy: days,
    ld: lastDay,
    d: doneAt,
    hw: halfway,
    rm: rimDone,
    vp: touched ? [(vw / 2 - view.x) / view.k, (vh / 2 - view.y) / view.k, view.k / kFit] : null,
  };
};
const slot2 = (id, z) => {
  // a saved game, or null if there is none or it is damaged
  const s = disk.get(slotKey(id, z));
  try {
    if (s.v !== 1 || !SIZES.includes(s.z) || !(s.c > 1 && s.r > 1 && s.c * s.r < 2400)) return null;
    const m = s.c * s.r,
      all = [...s.h, ...s.t, ...s.lo.flatMap((g) => g[2])],
      ok =
        all.length === m &&
        new Set(all).size === m &&
        all.every((i) => Number.isInteger(i) && i >= 0 && i < m) &&
        s.lo.every((g) => Number.isFinite(g[0]) && Number.isFinite(g[1]) && g[2].length);
    return ok ? s : null;
  } catch {
    return null;
  }
};
const lastSlot = (id) => {
  const z = disk.get('jig-' + id)?.last;
  return z ? slot2(id, z) : null;
};
let warned = false;
const save = () => {
  if (!cur || (phase !== 'play' && phase !== 'end')) return;
  const kept = disk.set(slotKey(cur.id, size), pack()),
    ok = disk.set('jig-' + cur.id, { last: size }) && kept;
  if (!ok && !warned) {
    warned = true;
    say('This browser is blocking saved progress, so it will be lost when you close the page.', 8000);
  }
};
// The picture on the box: the photo, faint, with the pieces placed so far in full colour.
let thumbT = 0;
const keepThumb = () => {
  if (!cur || !board || bakeQ.length || (phase !== 'play' && phase !== 'end')) return;
  const k = 640 / max(W, H),
    c = canvas(W * k, H * k),
    g = c.getContext('2d'),
    p = cur;
  g.imageSmoothingQuality = 'high';
  g.fillStyle = '#fff';
  g.fillRect(0, 0, c.width, c.height);
  if (doneAt || !homeOrder.length) g.drawImage(pic, 0, 0, c.width, c.height);
  else {
    g.globalAlpha = 0.3;
    g.drawImage(pic, 0, 0, c.width, c.height);
    g.globalAlpha = 1;
    g.drawImage(board, 0, 0, c.width, c.height);
  }
  return new Promise((ok) =>
    c.toBlob(
      async (b) => {
        if (b) {
          p.thumb = b;
          await store.put(p);
        }
        ok();
      },
      'image/jpeg',
      0.85,
    ),
  );
};
const thumbSoon = () => {
  clearTimeout(thumbT);
  thumbT = setTimeout(keepThumb, 2500);
};
addEventListener('pagehide', save);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    save();
    keepThumb();
  } else live.at = Date.now();
});

/* ---------- playing ---------- */
const enterPlay = () => {
  document.body.classList.remove('away', 'busy');
  for (const i of ['sizes', 'end']) show(i, false);
  show('deck', true);
  $('deck').dataset.y = '';
  live.at = Date.now();
};
const beginPlay = () => {
  phase = 'play';
  tray = shuffle(Array.from({ length: n }, (_, i) => i));
  filter = 'all';
  trayOpen = false;
  $('deck').classList.remove('open');
  sx = sy = sv = 0;
  trayIn = clock() + 150;
  trayH = 0;
  enterPlay();
  refilter();
  tally();
  fit(500);
  save();
  if (!prefs.tips)
    setTimeout(() => {
      if (phase === 'play' && !prefs.tips) say('Drag a piece up from the tray.', 60000);
    }, 900);
};
const resume = (s) => {
  size = s.z;
  cut(s.c, s.r, s.s);
  sortColours();
  makeChips();
  wipe();
  hint = null;
  record = false;
  bits = [];
  homeOrder = [...s.h];
  homeOrder.forEach((i) => {
    home[i] = 1;
  });
  groups = s.lo.map(([dx, dy, ps]) => {
    const g = { dx, dy, ps: [...ps] };
    ps.forEach((p) => {
      own[p] = g;
    });
    return g;
  });
  tray = [...s.t];
  started = s.a;
  played = s.ms || 0;
  days = s.dy || 1;
  lastDay = s.ld;
  doneAt = s.d || 0;
  halfway = !!s.hw;
  rimDone = !!s.rm;
  bakeQ = [...homeOrder];
  glow = 0;
  filter = 'all';
  trayOpen = false;
  $('deck').classList.remove('open');
  sx = sy = sv = 0;
  trayH = 0;
  if (doneAt) {
    phase = 'end';
    document.body.classList.add('away');
    for (const i of ['sizes', 'deck']) show(i, false);
    glow = 1;
    ending();
    fit(0);
    return;
  }
  if (lastDay !== today()) {
    days++;
    lastDay = today();
  }
  phase = 'play';
  enterPlay();
  trayIn = clock() + 200;
  refilter();
  tally();
  fit(0);
  if (s.vp) {
    const k = limit(kFit * s.vp[2]);
    view = { k, x: vw / 2 - s.vp[0] * k, y: vh / 2 - s.vp[1] * k };
    tether();
    touched = true;
  }
  if (homeOrder.length) say(`${n - homeOrder.length} pieces to go.`, 2600);
  save();
};

/* ---------- choosing a size ---------- */
let pickT = 0;
const preview = () => {
  // the photo on the table, with the chosen cut
  const [c, r] = grid(size);
  cut(c, r, floor(Math.random() * 1e9));
  bc.setTransform(B, 0, 0, B, 0, 0);
  bc.drawImage(pic, 0, 0, W, H);
  seams = {
    t: clock(),
    at: 0,
    order: Array.from({ length: n }, (_, i) => i).sort(
      (a, b) => (a % cols) + floor(a / cols) - ((b % cols) + floor(b / cols)),
    ),
  };
  paint();
};
const setSize = (i, first) => {
  i = clamp(i, 0, SIZES.length - 1);
  size = SIZES[i];
  $('dial').value = i;
  $('dial').style.setProperty('--p', (i / 9) * 100 + '%');
  $('less').disabled = !i;
  $('plus').disabled = i === 9;
  const s = slot2(cur.id, size),
    t = s ? s.c * s.r : total(size),
    b = $('big');
  b.textContent = t;
  $('dial').setAttribute('aria-valuetext', t + ' pieces');
  if (!first && !calm) {
    b.classList.remove('tickup');
    void b.offsetWidth;
    b.classList.add('tickup');
  }
  $('about').textContent = s
    ? s.d
      ? `Solved on ${day(s.d)} in ${span(s.ms)}.`
      : `In progress, ${floor((100 * s.h.length) / t)}% done.`
    : pic.width / grid(size)[0] < 28
      ? 'This photo is small, so pieces will look soft.'
      : size < 60
        ? 'A quick one.'
        : size < 250
          ? 'One sitting, with a hot drink.'
          : size < 600
            ? 'A proper puzzle.'
            : size < 1200
              ? 'A few evenings.'
              : 'The big one. It saves as you go.';
  $('start').textContent = s ? (s.d ? 'Solve it again' : 'Carry on') : 'Start';
  clearTimeout(pickT);
  pickT = setTimeout(preview, first ? 0 : 90);
};
const chooser = (first) => {
  phase = 'pick';
  held = null;
  hint = null;
  bits = [];
  movie = null;
  glow = 0;
  trayH = 0;
  closePip();
  hush();
  document.body.classList.add('away');
  $('ring').style.strokeDashoffset = 100;
  for (const i of ['end', 'deck', 'none']) show(i, false);
  show('sizes', true);
  setSize(max(0, SIZES.indexOf(first ? prefs.size : size)), true);
  clearTimeout(pickT);
  preview();
  fit(first ? 0 : 500);
};
$('dial').oninput = (e) => {
  if (SIZES[+e.target.value] !== size) {
    setSize(+e.target.value);
    tap();
    buzz(4);
  }
};
$('less').onclick = () => {
  setSize(SIZES.indexOf(size) - 1);
  tap();
};
$('plus').onclick = () => {
  setSize(SIZES.indexOf(size) + 1);
  tap();
};
$('start').onclick = () => {
  unlock();
  clearTimeout(pickT);
  const s = slot2(cur.id, size);
  show('sizes', false);
  prefs.size = size;
  keepPrefs();
  if (s && !s.d) {
    resume(s);
    return;
  }
  if (cols * rows !== total(size)) preview();
  started = Date.now();
  played = 0;
  days = 1;
  lastDay = today();
  doneAt = 0;
  halfway = false;
  rimDone = false;
  record = false;
  sortColours();
  makeChips();
  chord([392, 523, 659], 0.07);
  startDeal();
};

/* ---------- tools ---------- */
// the reference photo: drag it anywhere, tap it to enlarge
let pip = { x: 12, y: 0, big: false };
const placePip = () => {
  const w = pip.big ? min(vw - 24, ((vh - 160) * W) / H, 620) : W > H ? 176 : 128,
    p = $('pip');
  p.style.setProperty('--w', w + 'px');
  const h = ((w - 10) * H) / W + 10,
    x = pip.big ? (vw - w) / 2 : clamp(pip.x, 6, vw - w - 6),
    y = pip.big ? max(sT + 64, (vh - h) / 2 - 30) : clamp(pip.y || sT + 68, sT + 6, vh - h - 10);
  p.style.translate = `${x}px ${y}px`;
};
const closePip = () => {
  show('pip', false);
  $('peek').setAttribute('aria-pressed', false);
};
$('peek').onclick = () => {
  tap();
  if (!$('pip').hidden) {
    closePip();
    return;
  }
  pip.big = false;
  $('pip').replaceChildren(small(pic, 1100));
  show('pip', true);
  $('peek').setAttribute('aria-pressed', true);
  placePip();
};
{
  const p = $('pip');
  let s = null;
  p.onpointerdown = (e) => {
    s = { x: e.clientX, y: e.clientY, a: pip.x, b: pip.y || sT + 68, m: false };
    p.setPointerCapture(e.pointerId);
  };
  p.onpointermove = (e) => {
    if (!s) return;
    const dx = e.clientX - s.x,
      dy = e.clientY - s.y;
    if (hypot(dx, dy) > 6) s.m = true;
    if (s.m && !pip.big) {
      pip.x = s.a + dx;
      pip.y = s.b + dy;
      placePip();
    }
  };
  p.onpointerup = () => {
    if (s && !s.m) {
      pip.big = !pip.big;
      p.style.transition = calm ? '' : 'width .32s var(--out),translate .32s var(--out)';
      placePip();
      setTimeout(() => {
        p.style.transition = '';
      }, 340);
    }
    s = null;
  };
}
$('fit').onclick = () => {
  tap();
  if (trayOpen) openTray(false);
  fit();
};
$('hint').onclick = () => {
  if (phase !== 'play') return;
  live();
  tap();
  if (hint) {
    // second tap: put it in place
    const i = hint.i,
      at = shown.indexOf(i),
      g = own[i];
    hint = null;
    if (home[i]) return;
    const from = g
      ? { x: (cx(i) + g.dx) * view.k + view.x, y: (cy(i) + g.dy) * view.k + view.y, s: view.k }
      : { ...(at >= 0 ? slotXY(at) : { x: vw / 2, y: vh }), s: kTray() };
    if (!g) tray.splice(tray.indexOf(i), 1);
    goHome(g || { ps: [i] }, { ...from, r: 0, ms: calm ? 1 : 520, arc: 40 }, i);
    refilter();
    save();
    return;
  }
  const free = [...tray, ...groups.filter((g) => g.ps.length === 1).map((g) => g.ps[0])];
  if (!free.length) {
    say('The rest are already joined up on the table. Drag them into place.');
    return;
  }
  const edgesLeft = free.some(isEdge),
    score = (i) =>
      nextTo(i).filter((x) => home[x]).length +
      (edgesLeft && isEdge(i) ? 3 : 0) +
      (nextTo(i).length === 2 && !homeOrder.length ? 5 : 0) +
      (seen(i, 10) ? 0.5 : 0) +
      Math.random() * 0.4;
  const i = free.map((i) => [score(i), i]).reduce((a, b) => (b[0] > a[0] ? b : a))[1];
  hint = { i, t: clock() };
  if (trayOpen) openTray(false);
  if (!own[i]) {
    if (!fits(i)) setFilter('all');
    const [x] = slot(shown.indexOf(i));
    sv = 0;
    sTo = clamp(x - vw / 2, 0, scrollMax());
  }
  if (!seen(i, 24) || view.k < near() * 0.5) {
    const k = limit(max(view.k, near() * 0.8));
    touched = true;
    glide({ k, x: vw / 2 - cx(i) * k, y: (sT + 60 + vh - stripH()) / 2 - cy(i) * k }, 600);
  }
  if (!prefs.hinted) {
    prefs.hinted = 1;
    keepPrefs();
    say('Tap the hint again and it goes in by itself.', 4500);
  }
  paint();
};
$('more').onclick = () => {
  tap();
  const l = groups.filter((g) => g.ps.length === 1).length;
  $('menuh').textContent = `${homeOrder.length} of ${n} pieces`;
  $('menup').textContent = span(played).replace(/^u/, 'U') + ' so far. Saved after every move.';
  $('loose').textContent = l || '';
  $('tidy').disabled = !l;
  $('ghost').checked = prefs.ghost;
  $('sound').checked = prefs.sound;
  $('buzz').checked = prefs.buzz;
  show('buzzli', 'vibrate' in navigator);
  felts();
  $('menu').showModal();
};
const felts = () => {
  $('felts').innerHTML = [
    ['ink', '#2d3977'],
    ['sage', '#436358'],
    ['plum', '#5a3165'],
    ['linen', '#eceaf1'],
  ]
    .map(
      ([t, c]) =>
        `<button type="button" data-t="${t}" aria-label="${t}" aria-pressed="${prefs.table === t}"><span style="background:${c}"></span></button>`,
    )
    .join('');
};
$('felts').onclick = (e) => {
  const b = e.target.closest('button');
  if (b) {
    prefs.table = b.dataset.t;
    keepPrefs();
    dress();
    felts();
    tap();
  }
};
for (const k of ['ghost', 'sound', 'buzz'])
  $(k).onchange = (e) => {
    prefs[k] = e.target.checked;
    keepPrefs();
    tap();
    buzz(10);
    paint();
  };
$('tidy').onclick = async () => {
  await shut('menu');
  const g = groups.filter((g) => g.ps.length === 1);
  groups = groups.filter((g) => g.ps.length > 1);
  filter = 'all';
  pos(0);
  sv = 0;
  sTo = null;
  g.forEach((o) => putInTray(o.ps[0]));
  refilter();
  g.forEach((o, k) => {
    const i = o.ps[0];
    landings.push({
      ps: [i],
      i,
      tray: i,
      x: (cx(i) + o.dx) * view.k + view.x,
      y: (cy(i) + o.dy) * view.k + view.y,
      s: view.k,
      r: 0,
      t: clock() + min(k, 30) * 22,
      ms: 380,
      arc: 30,
      to: () => {
        const p = slotXY(max(0, shown.indexOf(i)));
        return { x: min(p.x, vw + 40), y: p.y, s: kTray() };
      },
      end: () => {
        paint();
        return true;
      },
    });
  });
  save();
};
$('size').onclick = async () => {
  save();
  keepThumb();
  await shut('menu');
  chooser();
};
$('over').onclick = async () => {
  await shut('menu');
  ask(
    'Start this one over?',
    `The ${homeOrder.length} pieces you have placed go back in the box. Other sizes keep their progress.`,
    [
      [
        'Start over',
        () => {
          disk.del(slotKey(cur.id, size));
          chooser();
        },
        'go',
      ],
      ['Keep my progress'],
    ],
  );
};
$('replay').onclick = () => {
  unlock();
  show('end', false);
  phase = 'replay';
  bits = [];
  glow = 0;
  wipe();
  bakeQ = [];
  fit(500);
  movie = { t: clock() + 550, ms: clamp(n * 12, 3500, 9000), at: 0 };
  paint();
};
$('again').onclick = () => chooser();

/* ---------- photos ---------- */
const small = (src, side) => {
  const w = src.naturalWidth || src.width,
    h = src.naturalHeight || src.height,
    k = min(1, side / max(w, h)),
    c = canvas(round(w * k), round(h * k)),
    g = c.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(src, 0, 0, c.width, c.height);
  return c;
};
const load = async (blob) => {
  const url = URL.createObjectURL(blob),
    i = new Image();
  try {
    await new Promise((ok, no) => {
      i.onload = ok;
      i.onerror = no;
      i.src = url;
    });
    return small(i, 2800);
  } finally {
    URL.revokeObjectURL(url);
  }
};
const jpeg = (c, q) => new Promise((ok) => c.toBlob(ok, 'image/jpeg', q));
const sideColour = (c) => {
  // the box's sides take a deep version of the photo's strongest colour
  const s = small(c, 24),
    d = s.getContext('2d').getImageData(0, 0, s.width, s.height).data,
    px = [];
  for (let i = 0; i < d.length; i += 4) {
    const [r, g, b] = [d[i], d[i + 1], d[i + 2]];
    px.push([max(r, g, b) - min(r, g, b), r, g, b]);
  }
  const top = px.sort((a, b) => b[0] - a[0]).slice(0, ceil(px.length / 4)),
    [r, g, b] = [1, 2, 3].map((k) => top.reduce((s, p) => s + p[k], 0) / top.length / 255);
  const hi = max(r, g, b),
    lo = min(r, g, b),
    e = hi - lo || 1e-6,
    h = hi === r ? (g - b) / e + 6 : hi === g ? (b - r) / e + 2 : (r - g) / e + 4,
    l = (hi + lo) / 2,
    sat = hi === lo ? 0 : e / (1 - abs(2 * l - 1) || 1);
  return `hsl(${round(h * 60) % 360} ${round(clamp(sat, 0.08, 0.5) * 100)}% 29%)`;
};
// Everything the shelf and the table need to know about a photo.
const wrap = async (blob, id, added) => {
  const c = await load(blob);
  return {
    id,
    added,
    w: c.width,
    h: c.height,
    side: sideColour(c),
    photo: await jpeg(c, 0.88),
    thumb: await jpeg(small(c, 640), 0.85),
    best: {},
  };
};
let adding = false;
const bring = async (files) => {
  files = [...files].filter(
    (f) => f.type.startsWith('image/') || /\.(jpe?g|png|webp|gif|heic|heif|avif|bmp)$/i.test(f.name),
  );
  if (!files.length || adding) return;
  adding = true;
  $('new').classList.add('wait');
  $('new').disabled = true;
  let one = null,
    failed = 0,
    stored = true;
  for (const f of files) {
    try {
      const p = await wrap(f, Date.now().toString(36) + floor(Math.random() * 1e6).toString(36), Date.now());
      stored = (await store.put(p)) && stored;
      one = p;
    } catch {
      failed++;
    }
  }
  adding = false;
  $('new').classList.remove('wait');
  $('new').disabled = false;
  try {
    navigator.storage?.persist?.();
  } catch {}
  if (one && files.length === 1) await openPuzzle(one.id);
  else {
    await stock();
    if (one && !cur) toShelf();
  }
  if (failed)
    say(
      failed === files.length
        ? 'That photo can’t be opened here. Try a JPG or PNG.'
        : `${failed} of ${files.length} photos couldn’t be opened.`,
      5000,
    );
  else if (!stored) say('There’s no room to store this photo, so it will be gone when you close the page.', 7000);
};
$('new').onclick = () => {
  unlock();
  $('file').click();
};
$('file').onchange = (e) => {
  const f = [...e.target.files];
  e.target.value = '';
  bring(f);
};
addEventListener('dragover', (e) => e.preventDefault());
addEventListener('drop', (e) => {
  e.preventDefault();
  if (!cur) bring(e.dataTransfer.files);
});
addEventListener('paste', (e) => {
  if (!cur && e.clipboardData?.files.length) bring(e.clipboardData.files);
});

/* ---------- puzzles that come with the app ----------
   puzzles/list.json names the photos. Each one is copied to this device the first time it is seen. From then on it is
   a puzzle like any other: it works offline, and once deleted it stays deleted. */
const coming = new Set();
const setId = (f) => 'set_' + f.replace(/\W/g, '_');
const findNew = async () => {
  const had = disk.get('jig-had') || [];
  try {
    const r = await fetch('puzzles/list.json', { cache: 'no-cache' });
    if (r.ok) for (const f of await r.json()) if (!had.includes(f)) coming.add(f);
  } catch {} // offline: the ones already here are enough
};
const unpack = async () => {
  const t = Date.now(),
    files = [...coming].map((f) => [
      f,
      fetch('puzzles/' + encodeURIComponent(f))
        .then((r) => (r.ok ? r.blob() : null))
        .catch(() => null),
    ]);
  for (const [i, [f, file]] of files.entries()) {
    let p;
    try {
      p = await store.get(setId(f));
      const blob = p ? null : await file;
      if (blob) p = await wrap(blob, setId(f), t - i);
      if (p && (!blob || (await store.put(p)))) disk.set('jig-had', [...(disk.get('jig-had') || []), f]);
    } catch {} // tried again next time
    coming.delete(f);
    const li = [...$('boxes').children].find((l) => l.dataset.file === f);
    if (p) {
      puzzles.push(p);
      if (!$('front').hidden) front.add(p);
    }
    if (!li) continue;
    if (p) {
      const box = boxFor({ ...p, s: lastSlot(p.id) });
      box.classList.add('land');
      li.replaceWith(box);
    } else li.remove();
  }
  if (files.length && !cur && !$('boxes').children.length) await stock();
};

/* ---------- the shelf ---------- */
let urls = [],
  picked = null;
const TICK = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.500 4.500L19 7.500"/></svg>',
  DOTS = '<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h.01M12 12h.01M18 12h.01"/></svg>';
const boxFor = (p, first) => {
  const li = document.createElement('li'),
    url = URL.createObjectURL(p.thumb),
    t = p.s ? p.s.c * p.s.r : 0,
    h = p.s?.h.length || 0;
  urls.push(url);
  li.className = first ? 'first' : '';
  li.dataset.id = p.id;
  li.style.cssText = `--side:${p.side};--r:${clamp(p.w / p.h, 0.6, 1.9)}`;
  li.innerHTML = `<button type="button" class="box"><img alt="">${p.s && !p.s.d ? `<span class="bar"><i style="width:${(100 * h) / t}%"></i></span>` : ''}<span class="lab">${!p.s ? '<span>New</span>' : p.s.d ? `<span><b>${t}</b> solved</span>${TICK}` : `<span><b>${h}</b> of ${t}</span>${first ? '<span class="pill">Carry on</span>' : ''}`}</span></button><button type="button" class="dots" aria-label="Options for this puzzle">${DOTS}</button>`;
  li.querySelector('img').src = url;
  li.firstChild.setAttribute(
    'aria-label',
    !p.s ? 'New puzzle, not started' : p.s.d ? `Solved puzzle, ${t} pieces` : `Carry on, ${h} of ${t} pieces placed`,
  );
  li.firstChild.onclick = () => openPuzzle(p.id, li);
  li.lastChild.onclick = () => {
    picked = p;
    $('optsh').textContent = !p.s ? 'New puzzle' : p.s.d ? `${t} pieces, solved` : `${h} of ${t} pieces`;
    $('optsp').textContent = p.s ? `Last played on ${day(p.s.l)}.` : `Added on ${day(p.added)}.`;
    $('opts').showModal();
  };
  return li;
};
// Holds the place of a puzzle that is still on its way.
const blankFor = (f) => {
  const li = document.createElement('li');
  li.dataset.file = f;
  li.className = 'coming';
  li.innerHTML = '<div class="box"><span class="blank"></span><span class="lab"></span></div>';
  return li;
};
const stock = async () => {
  const all = (await store.all())
      .map((p) => ({ ...p, s: lastSlot(p.id) }))
      .sort((a, b) => (b.s?.l || b.added) - (a.s?.l || a.added)),
    old = urls;
  urls = [];
  const going = all.findIndex((p) => p.s && !p.s.d && p.s.h.length);
  if (going > 0) all.unshift(...all.splice(going, 1));
  const boxes = all.map((p, i) => boxFor(p, i === 0 && going >= 0));
  boxes.splice(going >= 0 ? 1 : 0, 0, ...[...coming].map(blankFor));
  boxes.forEach((b, i) => b.style.setProperty('--i', min(i, 8)));
  $('boxes').replaceChildren(...boxes);
  greet(all, going >= 0 ? all[0] : null);
  setTimeout(() => old.forEach((u) => URL.revokeObjectURL(u)), 1000);
  offerInstall();
};
$('optsize').onclick = async () => {
  await shut('opts');
  openPuzzle(picked.id, null, true);
};
$('optdel').onclick = async () => {
  await shut('opts');
  const p = picked;
  ask(
    'Delete this puzzle?',
    p.id.startsWith('set_')
      ? 'The puzzle and its progress are removed from this device.'
      : 'The photo and its progress are removed from this device. The original stays in your photos.',
    [
      [
        'Delete it',
        async () => {
          await store.del(p.id);
          disk
            .keys()
            .filter((k) => k === 'jig-' + p.id || k.startsWith(`jig-${p.id}-`))
            .forEach((k) => disk.del(k));
          await stock();
          if (!puzzles.length && !coming.size) $('tofront').click(); // nothing left to look at here
        },
        'go bad',
      ],
      ['Keep it'],
    ],
  );
};

/* ---------- moving between the front page, the shelf and a puzzle ----------
   The address says where we are: nothing for the front page, #puzzles for the shelf, #id for a puzzle. So the phone's
   back button always goes one step out, and a reload stays put. */
const SHELF = 'puzzles';
const where = () => location.hash.slice(1);
const tint = () => {
  const on = (id) => !$(id).hidden && !$(id).classList.contains('off');
  document.querySelector('meta[name=theme-color]').content = on('front')
    ? front.top
    : on('shelf')
      ? '#fbe4e7'
      : theme.felt;
};
const go = (to, replace) => {
  try {
    history[replace ? 'replaceState' : 'pushState'](
      to ? { at: to } : null,
      '',
      to ? '#' + to : location.pathname + location.search,
    );
  } catch {}
};
// Brings up the front page or the shelf. The new page fades in over whatever was there.
let pageT = 0;
const page = (id, atOnce) => {
  const s = $(id),
    other = $(id === 'front' ? 'shelf' : 'front'),
    late = !other.hidden;
  s.style.zIndex = 13;
  other.style.zIndex = 12;
  show(id, true);
  if (!atOnce) {
    s.classList.add('off');
    void s.offsetWidth;
  }
  s.classList.remove('off');
  show('add', id === 'shelf');
  if (id === 'shelf') {
    s.scrollTop = 0;
    $('boxes').classList.toggle('deal', late);
  } else front.wake(puzzles);
  clearTimeout(pageT);
  pageT = setTimeout(
    () => {
      if (!s.hidden && !s.classList.contains('off')) show(other.id, false);
    },
    calm ? 0 : 320,
  );
  tint();
};
const toShelf = () => {
  if (where() !== SHELF) go(SHELF);
  page('shelf');
};
$('toshelf').onclick = () => {
  tap();
  toShelf();
};
$('tofront').onclick = () => {
  tap();
  if (history.state?.at === SHELF) history.back();
  else {
    go(null, true);
    page('front');
  }
};
$('onward').onclick = () => {
  tap();
  if (current) openPuzzle(current.id);
  else if (puzzles.length || coming.size) toShelf();
  else $('file').click();
};
$('fresh').onclick = () => {
  tap();
  $('file').click();
};
// What the front page says and offers.
let puzzles = [],
  current = null,
  onUrl = '';
const greet = (all, going) => {
  const some = all.length + coming.size;
  puzzles = all;
  current = going;
  URL.revokeObjectURL(onUrl);
  onUrl = going ? URL.createObjectURL(going.thumb) : '';
  show('onpic', going);
  if (going) $('onpic').src = onUrl;
  $('ont').textContent = going ? 'Carry on' : some ? 'Choose a puzzle' : 'Choose a photo';
  $('onn').textContent = going ? `${going.s.h.length} of ${going.s.c * going.s.r}` : '';
  show('wayp', !going);
  $('wayp').textContent = some
    ? some === 1
      ? 'One puzzle is waiting on the shelf.'
      : `${some} puzzles are waiting on the shelf.`
    : 'Turn any photo into a puzzle, from 24 to 2000 pieces.';
  show('toshelf', going);
  show('fresh', some);
};
let moving = false;
const openPuzzle = async (id, li, choose, fromHistory) => {
  if (moving) return;
  moving = true;
  unlock();
  const box = li?.querySelector('.box'),
    img = box?.querySelector('img');
  box?.classList.add('up');
  try {
    const p = await store.get(id);
    if (!p) {
      moving = false;
      await stock();
      return;
    }
    pic = await load(p.photo);
    cur = p;
    if (!fromHistory) {
      if (!where()) go(SHELF); // so that back leads to the shelf
      go(id);
    }
    measure();
    const s = lastSlot(id);
    if (s && !choose) resume(s);
    else {
      if (s) size = s.z;
      chooser(!s);
    }
    const from = img?.getBoundingClientRect();
    for (const s of ['shelf', 'front']) $(s).classList.add('off');
    show('add', false);
    tint();
    if (from && !calm) {
      // the picture on the box travels to the table
      const f = new Image();
      f.className = 'fly';
      f.src = img.src;
      f.style.width = from.width + 'px';
      f.style.height = from.height + 'px';
      document.body.append(f);
      const v = fitView(),
        a = `translate(${from.left}px,${from.top}px)`,
        b = `translate(${v.x}px,${v.y}px) scale(${(W * v.k) / from.width},${(H * v.k) / from.height})`;
      f.animate([{ transform: a }, { transform: b }], {
        duration: 420,
        easing: 'cubic-bezier(.3,.7,.2,1)',
        fill: 'forwards',
      });
      f.animate([{ opacity: 1 }, { opacity: 1, offset: 0.75 }, { opacity: 0 }], {
        duration: 560,
        fill: 'forwards',
      }).onfinish = () => f.remove();
    }
    setTimeout(
      () => {
        if (cur) for (const s of ['shelf', 'front']) show(s, false);
        moving = false;
      },
      calm ? 0 : 300,
    );
  } catch {
    moving = false;
    box?.classList.remove('up');
    say('That puzzle can’t be opened.');
  }
};
const leave = async (to) => {
  if (!cur) return;
  if (deal) {
    deal = null;
    wipe();
    beginPlay();
  }
  if (held) release();
  clearTimeout(thumbT);
  clearTimeout(pickT);
  for (const i of ['menu', 'ask', 'opts']) if ($(i).open) $(i).close();
  if (bakeQ.length) {
    bakeQ.forEach(bake);
    bakeQ = [];
  }
  save();
  await keepThumb();
  cur = null;
  phase = 'none';
  movie = null;
  bits = [];
  hint = null;
  landings = [];
  gleams = [];
  closePip();
  hush();
  await stock();
  page(to);
  setTimeout(() => {
    if (cur) return;
    for (const i of ['sizes', 'end', 'deck', 'none']) show(i, false);
    document.body.classList.add('away');
    dropAtlas();
    if (board) {
      board.width = board.height = 1;
      board = null;
    }
    pic = null;
    paint();
  }, 300);
};
const goBack = () => {
  tap();
  if (history.state?.at) history.back();
  else {
    go(SHELF, true);
    leave('shelf');
  }
};
$('home').onclick = goBack;
$('done').onclick = goBack;
addEventListener('popstate', async () => {
  const at = where(),
    to = !at ? 'front' : at === SHELF ? 'shelf' : '';
  if (!to) {
    if (cur?.id !== at) openPuzzle(at, null, false, true);
  } else if (cur) await leave(to);
  else page(to);
});

/* ---------- installing ---------- */
let installer = null;
const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone,
  apple =
    /iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const offerInstall = () => {
  const on = !standalone && !prefs.noInstall && (installer || apple);
  show('install', on);
  if (!on) return;
  show('installgo', installer);
  $('installt').textContent = installer
    ? 'Install this as an app. It opens from your home screen and works offline.'
    : 'Before you start: tap Share, then Add to Home Screen, and play from there. Safari can clear saved puzzles after a week without a visit. The Home Screen app keeps them.';
  $('installno').textContent = installer ? 'Not now' : 'Got it';
};
addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installer = e;
  offerInstall();
});
$('installgo').onclick = async () => {
  const i = installer;
  installer = null;
  await i.prompt();
  offerInstall();
};
$('installno').onclick = () => {
  prefs.noInstall = true;
  keepPrefs();
  offerInstall();
};
if ('serviceWorker' in navigator && location.protocol.startsWith('http'))
  navigator.serviceWorker.register('sw.js').catch(() => {});

/* ---------- go ---------- */
(async () => {
  measure();
  dress();
  const at = where(),
    kept = !!at && history.state?.at === at, // a reload, as opposed to a link
    looked = findNew();
  if (at && !kept) go(null, true);
  if (at && at !== SHELF && (await store.get(at))) await openPuzzle(at, null, false, kept);
  if (!cur) {
    // the first time, wait a moment for the list of puzzles that come with the app
    if (!disk.get('jig-had')) await Promise.race([looked, new Promise((ok) => setTimeout(ok, 3000))]);
    const known = coming.size;
    await stock();
    if (at === SHELF && (puzzles.length || known)) {
      if (!kept) go(SHELF);
      page('shelf', true);
    } else {
      if (at) go(null, true);
      page('front', true);
    }
    await looked;
    if (coming.size > known && !cur) await stock();
  }
  await looked;
  unpack();
})();
