// The front page: one photo at a time, cut into big pieces. They turn over into the next photo every few seconds,
// and one piece is always left out, to be dragged into its gap.

const front = (() => {
  const PAINT = ['#2a3fd0', '#ffffff', '#17204d', '#ee8fa1'];
  const HOLD = 6500; // how long a photo stays
  let wall = null, // the layout, see lay
    photos = [], // what it goes through: { id, photo, w, h }
    shown = null, // the photo on the wall now, null while it is plain colour
    faces = null, // its pieces, ready to draw
    next0 = null, // the next one: { p, faces, top }
    turn = null, // pieces turning over: { t0, x, y, late, end }
    moves = [], // pieces on their way to where they belong
    grab = null, // the piece under the finger
    loose = -1,
    top = '',
    raf = 0,
    timer = 0,
    run0 = 0;

  const REST = { x: 0, y: 0, r: 0, s: 1, a: 1 };

  // Pieces are about square. On a tall screen they fill the top, on a wide one the right side.
  // The side that meets the title is left ragged.
  const lay = () => {
    const cv = $('wall'),
      w = cv.clientWidth,
      h = cv.clientHeight,
      way = $('way').getBoundingClientRect(),
      wide = w > h * 1.05,
      d = min(devicePixelRatio || 1, w * h > 7e5 ? 2 : 2.5);
    let x0 = 0,
      across,
      down,
      u,
      v;
    if (wide) {
      down = clamp(round(h / 175), 3, 6);
      v = (h + 6) / down;
      x0 = way.right + v * 0.35;
      across = max(2, round((w - x0) / v));
      u = (w + 3 - x0) / across;
    } else {
      across = clamp(round(w / 104), 4, 8);
      u = (w + 6) / across;
      x0 = -3;
      const tall = max(way.top - 10, u * 1.6);
      down = max(2, round(tall / u));
      v = tall / down;
    }
    const key = [w, h, round(x0), across, down, round(v)].join();
    if (wall?.key === key) return false;
    cv.width = round(w * d);
    cv.height = round(h * d);
    const gap = (i) => {
        const c = i % across,
          r = floor(i / across);
        if (wide) return !c && (r === down - 1 || (r === 1 && down > 3));
        return r === down - 1 && (c >= across - 2 || (c === 2 && across > 5));
      },
      on = Array.from({ length: across * down }, (_, i) => i).filter((i) => !gap(i));
    wall = {
      key,
      wide,
      d,
      w,
      h,
      x0,
      across,
      down,
      u,
      v,
      on,
      g: cv.getContext('2d'),
      pad: ceil(max(u, v) * 0.32),
      paths: outlines(across, down, 11, u, v),
      first: across * (down - 2) + 1,
      // where the piece that is left out lies
      spot: wide
        ? { x: x0 + u * 0.42, y: (down - 0.52) * v, r: -0.3 }
        : { x: w - u * 0.86, y: (down - 0.3) * v, r: 0.32 },
    };
    wall.shade = atlas((g, i) => {
      g.shadowColor = '#17204d';
      g.shadowBlur = 9 * d;
      g.fill(wall.paths[i]);
    });
    loose = wall.first;
    moves = [];
    grab = turn = next0 = null;
    return true;
  };
  const midX = (i) => wall.x0 + ((i % wall.across) + 0.5) * wall.u,
    midY = (i) => (floor(i / wall.across) + 0.5) * wall.v - 3; // three pixels over the edge, so no rim shows there

  // All pieces side by side on one canvas, each with room for its tabs.
  const atlas = (one) => {
    const { u, v, pad: m, d, across, down } = wall,
      cw = ceil((u + 2 * m) * d),
      ch = ceil((v + 2 * m) * d),
      cv = canvas(cw * across, ch * down),
      g = cv.getContext('2d');
    for (const i of wall.on) {
      g.setTransform(d, 0, 0, d, (i % across) * cw + m * d, floor(i / across) * ch + m * d);
      g.save();
      one(g, i);
      g.restore();
    }
    return { cv, cw, ch };
  };
  const cutUp = (src) =>
    atlas((g, i) => {
      const { u, v, pad: m, across, down, paths: ps, d } = wall,
        c = i % across,
        r = floor(i / across);
      g.lineWidth = 0.8;
      g.strokeStyle = '#17204d59';
      g.stroke(ps[i]);
      g.clip(ps[i]);
      if (src) {
        const a = max(0, c * u - m),
          b = max(0, r * v - m),
          e = min(across * u, (c + 1) * u + m),
          f = min(down * v, (r + 1) * v + m);
        g.drawImage(src, a * d, b * d, (e - a) * d, (f - b) * d, a - c * u, b - r * v, e - a, f - b);
      } else {
        g.fillStyle = PAINT[(c + (r % 2) * 2) % 4];
        g.fillRect(-m, -m, u + 2 * m, v + 2 * m);
      }
      g.lineWidth = 2.4;
      g.translate(0.7, 0.7);
      g.strokeStyle = src ? '#ffffff4a' : '#ffffff70';
      g.stroke(ps[i]);
      g.translate(-1.4, -1.4);
      g.strokeStyle = '#0a0f2b52';
      g.stroke(ps[i]);
    });

  // Gets a photo ready: cropped to the wall, cut into pieces, and the colour along its top edge for the status bar.
  const ready = async (p) => {
    const run = run0,
      img = await load(p.photo);
    if (run !== run0 || !wall) return null;
    const { u, v, across, down, d, wide } = wall,
      c = canvas(across * u * d, down * v * d),
      g = c.getContext('2d'),
      k = max(c.width / img.width, c.height / img.height),
      w = img.width * k,
      h = img.height * k;
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, (c.width - w) / 2, (c.height - h) * 0.42, w, h);
    const t = canvas(1, 1).getContext('2d');
    t.drawImage(c, 0, 0, c.width, 12 * d, 0, 0, 1, 1);
    const [a, b, e] = t.getImageData(0, 0, 1, 1).data;
    return { p, faces: cutUp(c), top: wide ? '' : `rgb(${a} ${b} ${e})` };
  };

  /* ---------- drawing ---------- */
  const redraw = () => {
    if (!raf) raf = requestAnimationFrame(frame);
  };
  const restOf = (i) =>
    i === loose ? { ...REST, x: wall.spot.x - midX(i), y: wall.spot.y - midY(i), r: wall.spot.r } : REST;
  const poseOf = (i, now) => {
    if (grab?.i === i) return grab;
    const to = restOf(i),
      m = moves[i];
    if (!m) return to;
    const t = (now - m.t0) / m.ms;
    if (t >= 1) {
      moves[i] = null;
      m.then?.();
      return restOf(i);
    }
    if (t <= 0) return m.from;
    const e = m.ease(t),
      o = {};
    for (const k of ['x', 'y', 'r', 's']) o[k] = m.from[k] + (to[k] - m.from[k]) * e;
    o.a = min(1, m.from.a + (1 - m.from.a) * t * 2.5);
    o.s += (m.lift || 0) * sin(PI * t);
    o.r += (m.shake || 0) * sin(t * PI * 5) * (1 - t);
    return o;
  };
  const frame = () => {
    raf = 0;
    if (!wall || $('front').hidden || !faces) return;
    const now = clock(),
      { g, d, u, v, pad: m, across, shade } = wall;
    let busy = !!grab;
    const list = wall.on.map((i) => {
      const o = { i, ...poseOf(i, now), f: faces, sx: 1 };
      if (moves[i]) busy = true;
      if (turn) {
        const t = (now - turn.t0 - hypot(midX(i) + o.x - turn.x, midY(i) + o.y - turn.y) * turn.late) / 620;
        if (t >= 1 || calm) o.f = turn.to;
        else if (t > 0) {
          const e = easeIO(t);
          o.sx = max(0.02, abs(cos(e * PI)));
          o.f = e < 0.5 ? faces : turn.to;
          o.s *= 1 + 0.09 * sin(e * PI);
          o.up = 1;
        }
      }
      o.up = grab?.i === i ? 3 : o.up || (i === loose || o.s > 1.002 ? 2 : 0);
      return o;
    });
    list.sort((a, b) => a.up - b.up);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, g.canvas.width, g.canvas.height);
    const put = (o, at, dx, dy, alpha) => {
      if (alpha <= 0) return;
      const c = cos(o.r) * o.s * d,
        s = sin(o.r) * o.s * d;
      g.globalAlpha = alpha;
      g.setTransform(c * o.sx, s * o.sx, -s, c, (midX(o.i) + o.x + dx) * d, (midY(o.i) + o.y + dy) * d);
      g.drawImage(
        at.cv,
        (o.i % across) * at.cw,
        floor(o.i / across) * at.ch,
        at.cw,
        at.ch,
        -u / 2 - m,
        -v / 2 - m,
        at.cw / d,
        at.ch / d,
      );
    };
    for (const o of list) if (!o.up) put(o, shade, 0, 5, 0.3 * o.a);
    for (const o of list) {
      if (o.up) {
        const high = 6 + (o.s - 1) * 150;
        put(o, shade, 0, high, 0.42 * o.a);
      }
      put(o, o.f, 0, 0, o.a);
    }
    g.globalAlpha = 1;
    if (turn) {
      if (now < turn.end) busy = true;
      else {
        faces = turn.to;
        const { then } = turn;
        turn = null;
        then?.();
        busy = true;
      }
    }
    if (busy) redraw();
  };

  /* ---------- changing the photo ---------- */
  const plan = (ms = HOLD) => {
    clearTimeout(timer);
    if (calm && shown) return;
    timer = setTimeout(() => {
      if ($('front').hidden) return;
      if (document.hidden || grab || turn || moves.some(Boolean)) return plan(400);
      flip(wall.x0, Math.random() < 0.5 ? 0 : wall.h * 0.5);
    }, ms);
  };
  const after = () => {
    if (!photos.length) return null;
    const at = photos.findIndex((p) => p.id === shown?.id);
    return photos[(at + 1) % photos.length];
  };
  // Pieces turn over in a wave that starts at x, y.
  const flip = async (x, y, then) => {
    if (turn) return;
    clearTimeout(timer);
    const p = after();
    let next = next0;
    next0 = null;
    if (p && next?.p.id !== p.id) next = p.id === shown?.id ? null : await ready(p).catch(() => null);
    if (!wall || $('front').hidden || turn) return;
    const late = 1.15,
      far = max(...wall.on.map((i) => hypot(midX(i) - x, midY(i) - y))) + wall.u * 2;
    turn = { t0: clock(), x, y, late, to: next?.faces || faces, end: clock() + far * late + 640 };
    turn.then = () => {
      then?.();
      plan();
      getNext();
    };
    if (next) {
      shown = next.p;
      top = next.top;
      tint();
    }
    redraw();
  };
  const getNext = () => {
    const p = after(),
      run = run0;
    if (!p || p.id === shown?.id || next0?.p.id === p.id) return;
    setTimeout(async () => {
      if (run !== run0 || $('front').hidden || turn) return;
      const r = await ready(p).catch(() => null);
      if (r && run === run0 && !turn) next0 = r;
    }, 700);
  };

  // Which photos go on the wall: the puzzle being solved first, and none that would lose too much to the crop.
  const pick = (all) => {
    const r = wall ? (wall.across * wall.u) / (wall.down * wall.v) : 0.75,
      keeps = (p) => {
        const a = p.w / p.h;
        return min(a / r, r / a) >= 0.6;
      },
      good = all.filter((p, i) => keeps(p) || (i === 0 && p.s && !p.s.d));
    photos = good.length ? good : [...all];
  };

  // Shows the front page's wall. The first time, the pieces are laid down one after another.
  let hello = false;
  const wake = async (all) => {
    const changed = lay();
    if (all) pick(all);
    const run = ++run0,
      going = photos[0]?.s && !photos[0].s.d,
      want = (!going && photos.find((p) => p.id === shown?.id)) || photos[0];
    next0 = null;
    if (changed || !faces) faces = null;
    if (want && (!faces || shown?.id !== want.id)) {
      const got = ready(want).catch(() => null),
        r = await Promise.race([got, new Promise((ok) => setTimeout(ok, 700))]);
      if (run !== run0) return;
      if (r) {
        shown = want;
        faces = r.faces;
        top = r.top;
      }
    }
    if (!faces) {
      faces = cutUp(null);
      shown = null;
      top = '';
    }
    tint();
    if (!hello) {
      hello = true;
      $('front').classList.add('hello');
      setTimeout(() => $('front').classList.remove('hello'), 1800); // or it would play again on every return
      if (!calm) {
        const order = shuffle([...wall.on]).sort((a, b) => (a === loose) - (b === loose));
        order.forEach((i, k) => {
          const far = restOf(i);
          moves[i] = {
            from: {
              x: far.x + (Math.random() - 0.5) * wall.u * 0.7,
              y: far.y + wall.v * (0.3 + Math.random() * 0.5),
              r: far.r + (Math.random() - 0.5) * 0.9,
              s: 1.5,
              a: 0,
            },
            t0: clock() + 60 + k * (720 / order.length) + (i === loose ? 260 : 0),
            ms: 460,
            ease: easeOut,
          };
        });
        setTimeout(nudge, 2300);
      }
    }
    redraw();
    plan(shown || !photos.length ? HOLD : 300);
    if (shown) getNext();
  };
  // The piece that is left out gives a little shake, to say it can be picked up.
  const nudge = () => {
    if (!wall || loose < 0 || grab || turn || moves[loose] || $('front').hidden) return;
    moves[loose] = { from: restOf(loose), t0: clock(), ms: 620, ease: easeOut, lift: 0.08, shake: 0.13 };
    redraw();
  };

  /* ---------- picking pieces up ---------- */
  const hit = (x, y) => {
    const { g, paths: ps, u, v } = wall;
    g.setTransform(1, 0, 0, 1, 0, 0);
    const inside = (i) => {
      const o = poseOf(i, clock()),
        dx = x - midX(i) - o.x,
        dy = y - midY(i) - o.y,
        c = cos(-o.r),
        s = sin(-o.r);
      return g.isPointInPath(ps[i], dx * c - dy * s + u / 2, dx * s + dy * c + v / 2);
    };
    return loose >= 0 && inside(loose) ? loose : wall.on.find((i) => i !== loose && inside(i));
  };
  $('wall').addEventListener('pointerdown', (e) => {
    if (!wall || !faces || grab || turn || !e.isPrimary) return;
    const i = hit(e.offsetX, e.offsetY);
    if (i === undefined) {
      // a tap in the gap turns the pieces too
      if (wall.wide ? e.offsetX > wall.x0 : e.offsetY < (wall.down - 1) * wall.v) {
        tap();
        flip(e.offsetX, e.offsetY);
      }
      return;
    }
    unlock();
    const o = poseOf(i, clock());
    moves[i] = null;
    grab = { ...o, i, s: 1.08, a: 1, dx: o.x - e.offsetX, dy: o.y - e.offsetY, x0: e.offsetX, y0: e.offsetY, far: 0 };
    $('wall').setPointerCapture(e.pointerId);
    knock(900, 0.25);
    redraw();
  });
  $('wall').addEventListener('pointermove', (e) => {
    if (!grab || !e.isPrimary) return;
    grab.x = e.offsetX + grab.dx;
    grab.y = e.offsetY + grab.dy;
    grab.far = max(grab.far, hypot(e.offsetX - grab.x0, e.offsetY - grab.y0));
    if (grab.i === loose) grab.r = wall.spot.r * clamp(hypot(grab.x, grab.y) / wall.u - 0.4, 0, 1);
  });
  const letGo = (e) => {
    if (!grab || !e.isPrimary) return;
    const o = grab,
      { i } = o,
      t0 = clock();
    grab = null;
    const from = { x: o.x, y: o.y, r: o.r, s: o.s, a: 1 };
    if (i === loose && hypot(o.x, o.y) < wall.u * 0.42) {
      // it fits
      loose = -1;
      moves[i] = { from, t0, ms: 150, ease: easeOut };
      snap(2);
      setTimeout(() => flip(midX(i), midY(i), leaveOut), 420);
    } else {
      moves[i] = { from, t0, ms: 420, ease: back };
      if (o.far < 7 && i !== loose) {
        tap();
        flip(midX(i), midY(i));
      } else if (o.far < 7) moves[i] = { from, t0, ms: 620, ease: easeOut, lift: 0.06, shake: 0.13 };
    }
    redraw();
  };
  $('wall').addEventListener('pointerup', letGo);
  $('wall').addEventListener('pointercancel', letGo);
  // Another piece slides out, so there is always one to put in. From the lower half, as faces tend to be higher up.
  const leaveOut = () => {
    if (!wall || loose >= 0) return;
    const inner = wall.on.filter((i) => {
      const near = [i - 1, i + 1, i - wall.across, i + wall.across];
      return (
        i % wall.across &&
        (i + 1) % wall.across &&
        floor(i / wall.across) >= max(1, floor(wall.down / 2)) &&
        near.every((k) => wall.on.includes(k))
      );
    });
    loose = inner.length ? inner[floor(Math.random() * inner.length)] : wall.first;
    moves[loose] = { from: REST, t0: clock(), ms: 720, ease: easeIO, lift: 0.22 };
    redraw();
  };

  return {
    wake,
    size: () => $('front').hidden || wake(),
    // a puzzle that came with the app has just arrived
    add(p) {
      pick([...photos, p]);
      if (!shown) plan(500);
    },
    // the colour behind the phone's status bar
    get top() {
      return top || (shown ? '#f6d3d8' : '#17204d');
    },
  };
})();
