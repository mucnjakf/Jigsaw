// The front page: a wall of big glossy pieces with a lamp above it. The pieces rise under a finger and each has its own
// note, a tap turns them over into other colours in a wave, and one is always left out, to be dragged into its gap.
// There are no photos here, so the shelf keeps its surprises.

const front = (() => {
  const HOLD = 9000, // how long the colours stay
    EYE = 1150, // how far above the wall we are, in the same pixels as everything else here
    REST = 60000, // left alone for this long, the wall goes still to save the battery
    FLOATS = 22; // for each thing that is drawn, see put

  /* ---------- colours ---------- */
  const rgb = (s) => [1, 3, 5].map((k) => parseInt(s.slice(k, k + 2), 16) / 255);
  const ramp = (...stops) => {
    const c = stops.map(rgb);
    return (t) => {
      t = clamp(t, 0, 1) * (c.length - 1);
      const k = min(floor(t), c.length - 2);
      return c[k].map((a, j) => a + (c[k + 1][j] - a) * (t - k));
    };
  };
  const dusk = ramp('#17204d', '#2437b8', '#4a55e6', '#a076dc', '#ee8fa1', '#ffc3b4'),
    pearl = ramp('#ffffff', '#fdeef2', '#f9d3de', '#e9defa', '#ffffff'),
    glade = ramp('#16352c', '#2c5a4b', '#6fa58b', '#dbe8cc', '#ffe0a3'),
    wine = ramp('#2e1240', '#6a2263', '#b8386f', '#f0808a', '#ffd0a6'),
    PAINT = ['#2a3fd0', '#ffffff', '#17204d', '#ee8fa1', '#ffc3cd'].map(rgb);
  // Each gives a piece its colour from its place on the wall (0 to 1), the time and its own luck.
  // Film is how much it shimmers like mother-of-pearl.
  const SCENES = [
    { film: 0.1, at: (x, y, t, q) => dusk(y * 0.84 + 0.1 * sin(x * 3 + t * 0.35) + (q - 0.5) * 0.24 + 0.1) },
    { film: 0.5, at: (x, y, t, q) => pearl(0.5 + 0.34 * sin(x * 2.4 + y * 3.2 + t * 0.3) + (q - 0.5) * 0.4) },
    { film: 0.1, at: (x, y, t, q) => wine(x * 0.34 + y * 0.6 + 0.09 * sin(y * 5 - t * 0.4) + (q - 0.5) * 0.24 + 0.06) },
    { film: 0.05, at: (x, y, t, q, i, across) => PAINT[((i % across) * 2 + floor(i / across) * 3) % 5] },
    { film: 0.12, at: (x, y, t, q) => glade(y * 0.86 + 0.1 * sin(x * 4 - t * 0.3) + (q - 0.5) * 0.26 + 0.08) },
  ];

  let wall = null, // the layout, see lay
    chip = null, // what draws it, see plug
    set = [], // every piece: where it is, how fast it moves, see fresh
    scene = 0,
    loose = -1, // the piece that is left out
    grab = null, // while it is under the finger: { dx, dy }
    rings = [], // waves running out over the wall: { x, y, t0, high, glow }
    raf = 0,
    timer = 0,
    last = 0,
    time = 0, // runs slower and slower when nobody is there
    pace = 1,
    seen = 0, // when somebody last touched the page
    glow = 0,
    hello = false;
  const finger = { x: 0, y: 0, on: 0, down: false, cell: -1, x0: 0, y0: 0, t0: 0, far: 0 },
    hill = { x: 0, y: 0, high: 0 }, // the rise in the wall under the finger
    lamp = { x: 0, y: 0 },
    lean = { x: 0, y: 0, g: null, b: 0 }, // how the phone is tilted
    speed = { n: 0, ms: 0, slow: 0, was: 0, step: 0, k: 1 };

  // Writes an outline down as short straight lines: x, y, x, y...
  const pen = () => {
    const at = [],
      p = {
        at,
        moveTo: (x, y) => at.push(x, y),
        lineTo: (x, y) => at.push(x, y),
        closePath() {},
        bezierCurveTo(b, c, d, e, f, g) {
          const [x, y] = at.slice(-2),
            n = clamp(ceil((hypot(b - x, c - y) + hypot(d - b, e - c) + hypot(f - d, g - e)) / 3.5), 4, 40);
          for (let k = 1; k <= n; k++) {
            const t = k / n,
              i = 1 - t,
              [j, l, m, o] = [i * i * i, 3 * i * i * t, 3 * i * t * t, t * t * t];
            at.push(j * x + l * b + m * d + o * f, j * y + l * c + m * e + o * g);
          }
        },
      };
    return p;
  };

  /* ---------- the layout ----------
     Pieces are about square. On a tall screen they fill the top, on a wide one the right side.
     The side that meets the title is left ragged. */
  const lay = () => {
    const cv = $('wall'),
      w = cv.clientWidth,
      h = cv.clientHeight,
      way = $('way').getBoundingClientRect(),
      wide = w > h * 1.05;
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
    if (wall?.key === key) return null; // nothing changed
    const gap = (i) => {
        const c = i % across,
          r = floor(i / across);
        if (wide) return !c && (r === down - 1 || (r === 1 && down > 3));
        return r === down - 1 && (c >= across - 2 || (c === 2 && across > 5));
      },
      on = Array.from({ length: across * down }, (_, i) => i).filter((i) => !gap(i)),
      s = min(u, v);
    return {
      key,
      wide,
      d: min(devicePixelRatio || 1, w * h > 7e5 ? 2 : 2.5) * speed.k,
      w,
      h,
      x0,
      across,
      down,
      u,
      v,
      s,
      on,
      thick: s * 0.085,
      pad: max(u, v) * 0.46,
      lines: outlines(across, down, 11, u, v, pen).map((p) => p.at),
      first: across * (down - 2) + 1,
      // pieces with nothing next to them on some side throw a shadow on the page
      rim: on.filter((i) => {
        const c = i % across;
        return (
          c === across - 1 ||
          !c ||
          i >= across * (down - 1) ||
          [i - 1, i + 1, i + across].some((k) => k < across * down && gap(k))
        );
      }),
      // where the piece that is left out lies
      spot: wide
        ? { x: x0 + u * 0.42, y: (down - 0.52) * v, r: -0.3 }
        : { x: w - u * 0.84, y: (down - 0.34) * v, r: 0.32 },
    };
  };
  const midX = (i) => wall.x0 + ((i % wall.across) + 0.5) * wall.u,
    midY = (i) => (floor(i / wall.across) + 0.5) * wall.v - 3; // three pixels over the edge, so no rim shows there
  // Where a piece belongs, seen from its place in the wall.
  const goal = (i) =>
    i === loose ? { x: wall.spot.x - midX(i), y: wall.spot.y - midY(i), r: wall.spot.r } : { x: 0, y: 0, r: 0 };
  const fresh = () => {
    const r = rng(7);
    loose = wall.first;
    grab = null;
    rings = [];
    set = [];
    for (const i of wall.on)
      set[i] = {
        i,
        ...goal(i),
        z: i === loose ? wall.s * 0.1 : 0, // height
        a: 0, // slope across and down
        b: 0,
        vx: 0,
        vy: 0,
        vr: 0,
        vz: 0,
        va: 0,
        vb: 0,
        luck: r(),
        la: 0, // no piece lies perfectly flat, so each catches the light at another moment
        lb: 0,
        face: scene,
        turn: null, // while it turns over: { t0, kx, ky, to }
        born: 0,
        stiff: 130,
      };
    for (const i of wall.on) for (const k of ['a', 'b']) set[i][k] = set[i]['l' + k] = (r() - 0.5) * 0.05;
  };

  /* ---------- drawing ---------- */
  const LENS = `#version 300 es
    precision highp float;
    layout(location=0) in vec3 at;
    layout(location=1) in vec3 ex;
    layout(location=2) in vec3 ey;
    layout(location=3) in vec4 ink;
    layout(location=4) in vec4 box;
    layout(location=5) in vec4 what;
    layout(location=6) in float soft;
    uniform vec4 room;
    uniform vec2 eye;
    uniform vec4 cell;
    uniform vec2 grid;
    out vec2 uv, own;
    out vec3 pos;
    flat out vec3 X, Y;
    flat out vec4 tone;
    flat out vec3 how;
    void main() {
      vec2 l = mix(box.xy, box.zw, vec2(gl_VertexID & 1, gl_VertexID >> 1));
      own = l / room.w;
      pos = at + ex * l.x + ey * l.y;
      uv = (what.xy + (l + cell.zw) / cell.xy) / grid;
      X = ex;
      Y = ey;
      tone = ink;
      how = vec3(what.zw, soft);
      float w = (room.z - pos.z) / room.z;
      vec2 s = eye * w + pos.xy - eye;
      gl_Position = vec4(s.x / room.x * 2. - w, w - s.y / room.y * 2., 0., w);
    }`;
  const LIGHT = `#version 300 es
    precision highp float;
    in vec2 uv, own;
    in vec3 pos;
    flat in vec3 X, Y;
    flat in vec4 tone;
    flat in vec3 how; // what it is (0 shadow, 1 side, 2 face, 3 gap), how strong, how soft
    uniform sampler2D cut;
    uniform vec4 cell, room; // width, height, how high the eye is, size of a piece
    uniform vec2 eye;
    uniform vec3 lamp;
    uniform vec4 rings[4]; // x, y, radius, brightness
    out vec4 o;
    const vec3 NIGHT = vec3(.17, .09, .29);
    float pane(vec2 q, vec2 half_, float s) {
      vec2 e = smoothstep(half_ + s, half_ - s, abs(q));
      return e.x * e.y;
    }
    void main() {
      vec4 m = texture(cut, uv);
      if (how.x < .5) {
        vec2 rim = cell.zw / room.w, fade = smoothstep(rim, rim - .16, abs(own)); // gone before the cell ends
        float a = how.y * fade.x * fade.y * smoothstep(-how.z, how.z * .8, m.b);
        o = vec4(NIGHT * a, a);
        return;
      }
      float d = m.a, // how far inside the edge
        deep = d > room.w * .12 ? max(d, m.b) : max(d, 0.),
        a = clamp(d / max(fwidth(d), .05) + .5, 0., 1.);
      vec2 dir = normalize(m.rg + 1e-5); // towards the nearest edge
      if (a <= 0.) {
        o = vec4(0);
        return;
      }
      vec3 toLamp = lamp - pos, L = normalize(toLamp);
      if (how.x > 2.5) {
        float wallShade = exp(-deep / (room.w * .09)) * (.55 + .45 * dot(dir, normalize(toLamp.xy + 1e-3)) * smoothstep(.13, .04, d / room.w)),
          s = a * how.y * (.1 + .42 * wallShade),
          g = a * how.z * (.16 + .84 * exp(-deep / (room.w * .06)));
        o = vec4(NIGHT * s * (1. - g) + g, s * (1. - g) + g);
        return;
      }
      vec3 base = pow(tone.rgb, vec3(2.2)), x = normalize(X), y = normalize(Y), z = cross(x, y), c;
      if (how.x < 1.5) {
        vec3 n = x * dir.x + y * dir.y;
        c = base * vec3(1., .9, .94) * (.36 + .5 * max(dot(n, L), 0.) * exp(-deep / 3.)) + .01;
      } else {
        // rounded edges, and a face that is very slightly domed
        float t = clamp(1. - d / (room.w * .075), 0., 1.);
        vec2 b = dir * t * t * .82 + own * .085;
        vec3 n = normalize(x * b.x + y * b.y + z * sqrt(max(0., 1. - dot(b, b)))),
          v = normalize(vec3(eye, room.z) - pos),
          r = reflect(-v, n);
        vec3 film = .5 + .5 * cos(6.2832 * (vec3(0., .33, .67) + dot(n.xy, vec2(1.1, .8)) * 1.5
          + dot(pos.xy, vec2(.6, 1.)) / (room.w * 6.5) + dot(lamp.xy, vec2(1., .6)) / (room.w * 14.)));
        base *= mix(vec3(1.), .62 + .62 * film, tone.a);
        float away = length(toLamp.xy) / room.w,
          lit = max(dot(n, L), 0.) / (1. + away * away * .035);
        c = base * (.78 + .5 * lit + .34 * dot(n.xy, vec2(-.25, -1.)));
        // the lamp is a tall window with two panes: this is where a ray from the eye meets it after the bounce
        vec2 q = pos.xy + r.xy * (lamp.z - pos.z) / max(r.z, .12) - lamp.xy;
        q = mat2(.883, .469, -.469, .883) * q / room.w;
        float win = pane(q - vec2(-.62, 0.), vec2(.52, 1.75), .09) + .75 * pane(q - vec2(.62, 0.), vec2(.52, 1.75), .09),
          skim = pow(1. - max(dot(n, v), 0.), 3.);
        c += win * (.13 + .5 * t * t) * mix(vec3(1.), base + .35, .35);
        c += (.05 + .5 * skim) * smoothstep(-.2, .9, -r.y) * vec3(1., .93, .95);
        c += pow(max(dot(r, L), 0.), 260.) * .5;
        c *= .72 + .28 * smoothstep(0., room.w * .022, d); // the groove between two pieces
      }
      for (int i = 0; i < 4; i++) {
        float f = (length(pos.xy - rings[i].xy) - rings[i].z) / (room.w * .5);
        c += exp(-f * f) * rings[i].w * (base * 1.1 + vec3(.32, .25, .28));
      }
      c /= pow(1. + pow(c, vec3(5.)), vec3(.2)); // bright spots level off instead of clipping
      float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5;
      o = vec4(clamp(pow(c, vec3(.4545)) + grain / 160., 0., 1.), 1.) * a * how.y;
    }`;
  const plug = () => {
    const gl = $('wall').getContext('webgl2', { antialias: false });
    if (!gl || gl.isContextLost()) return null;
    const p = gl.createProgram();
    for (const [kind, code] of [
      [gl.VERTEX_SHADER, LENS],
      [gl.FRAGMENT_SHADER, LIGHT],
    ]) {
      const s = gl.createShader(kind);
      gl.shaderSource(s, code);
      gl.compileShader(s);
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    return { gl, p, at: null, key: '' };
  };
  const pause = (ms = 0) => new Promise((ok) => setTimeout(ok, ms));
  const linked = async ({ gl, p }) => {
    const x = gl.getExtension('KHR_parallel_shader_compile');
    while (x && !gl.isContextLost() && !gl.getProgramParameter(p, x.COMPLETION_STATUS_KHR)) await pause(12);
    return gl.getProgramParameter(p, gl.LINK_STATUS);
  };
  const ready = (c) => {
    const { gl, p } = c;
    gl.useProgram(p);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    [3, 3, 3, 4, 4, 4, 1].reduce((from, size, k) => {
      gl.enableVertexAttribArray(k);
      gl.vertexAttribPointer(k, size, gl.FLOAT, false, FLOATS * 4, from * 4);
      gl.vertexAttribDivisor(k, 1);
      return from + size;
    }, 0);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    c.at = {};
    for (const k of ['room', 'eye', 'cell', 'grid', 'lamp', 'rings']) c.at[k] = gl.getUniformLocation(p, k);
  };

  // Squared distance from every point to the nearest zero, along one line of the grid (Felzenszwalb and Huttenlocher).
  const spread = (grid, from, step, n, f, top, cross) => {
    top[0] = 0;
    cross[0] = -1e20;
    cross[1] = 1e20;
    f[0] = grid[from];
    for (let q = 1, k = 0, s = 0; q < n; q++) {
      f[q] = grid[from + q * step];
      do {
        const r = top[k];
        s = (f[q] - f[r] + q * q - r * r) / (q - r) / 2;
      } while (s <= cross[k] && --k > -1);
      top[++k] = q;
      cross[k] = s;
      cross[k + 1] = 1e20;
    }
    for (let q = 0, k = 0; q < n; q++) {
      while (cross[k + 1] < q) k++;
      const r = top[k];
      grid[from + q * step] = f[r] + (q - r) * (q - r);
    }
  };
  // The shape of every piece, as a picture the shader reads: the direction to the nearest edge and how far inside it we
  // are, exact near the edge, and a rougher distance that reaches further, for shadows. It lets the page breathe in between,
  // and gives up when it is no longer needed.
  const mould = async (wall, needed) => {
    const { across, down, u, v, pad, lines, s } = wall,
      q = min(1.15, 230 / (max(u, v) + 2 * pad)),
      a = ceil((u + 2 * pad) * q),
      b = ceil((v + 2 * pad) * q),
      out = new Float32Array(a * across * b * down * 4),
      reach = s * 0.13,
      sheet = (w, h, k) => {
        const g = canvas(w, h).getContext('2d', { willReadFrequently: true });
        return (l) => {
          g.setTransform(1, 0, 0, 1, 0, 0);
          g.clearRect(0, 0, w, h);
          g.setTransform(k, 0, 0, k, pad * k, pad * k);
          g.beginPath();
          for (let j = 0; j < l.length; j += 2) g.lineTo(l[j], l[j + 1]);
          g.fill();
          return g.getImageData(0, 0, w, h).data;
        };
      },
      A = ceil(a / 3),
      B = ceil(b / 3),
      fine = sheet(a, b, q),
      rough = sheet(A, B, q / 3),
      [far, inn] = [new Float32Array(A * B), new Float32Array(A * B)],
      n = max(A, B),
      [f, top, cross] = [new Float32Array(n), new Uint16Array(n), new Float32Array(n + 1)],
      [near, nx, ny, side] = [0, 0, 0, 0].map(() => new Float32Array(a * b));
    let since = clock();
    wall.box = [];
    for (const i of wall.on) {
      if (clock() - since > 9) {
        await pause();
        if (!needed()) return false;
        since = clock();
      }
      const l = lines[i];
      // far
      let px = rough(l);
      for (let k = 0; k < A * B; k++) {
        const c = px[k * 4 + 3] / 255,
          e = 0.5 - c;
        far[k] = !c ? 1e10 : e > 0 ? e * e : 0;
        inn[k] = c === 1 ? 1e10 : e < 0 ? e * e : 0;
      }
      for (const w of [far, inn]) {
        for (let x = 0; x < A; x++) spread(w, x, A, B, f, top, cross);
        for (let y = 0; y < B; y++) spread(w, y * A, 1, A, f, top, cross);
      }
      for (let k = 0; k < A * B; k++) far[k] = ((sqrt(inn[k]) - sqrt(far[k])) * 3) / q;
      // near: every bit of the outline tells the points around it how close it is
      near.fill(reach * reach);
      nx.fill(0);
      ny.fill(0);
      for (let j = 0; j < l.length; j += 2) {
        const x1 = l[j] + pad,
          y1 = l[j + 1] + pad,
          ex = l[(j + 2) % l.length] + pad - x1,
          ey = l[(j + 3) % l.length] + pad - y1,
          len = ex * ex + ey * ey;
        if (len < 1e-6) continue;
        const xa = max(0, floor((min(x1, x1 + ex) - reach) * q)),
          xb = min(a, ceil((max(x1, x1 + ex) + reach) * q)),
          ya = max(0, floor((min(y1, y1 + ey) - reach) * q)),
          yb = min(b, ceil((max(y1, y1 + ey) + reach) * q));
        for (let y = ya; y < yb; y++) {
          const dy0 = (y + 0.5) / q - y1;
          for (let x = xa, k = y * a + xa; x < xb; x++, k++) {
            const dx0 = (x + 0.5) / q - x1;
            let t = (dx0 * ex + dy0 * ey) / len;
            t = t < 0 ? 0 : t > 1 ? 1 : t;
            const dx = dx0 - t * ex,
              dy = dy0 - t * ey,
              d = dx * dx + dy * dy;
            if (d < near[k]) {
              near[k] = d;
              nx[k] = dx;
              ny[k] = dy;
              side[k] = ex * dy0 - ey * dx0;
            }
          }
        }
      }
      px = fine(l);
      let [left, high, right, low] = [a, b, 0, 0];
      for (let y = 0, k = 0; y < b; y++) {
        const Y = clamp((y + 0.5) / 3 - 0.5, 0, B - 1.001),
          r = floor(Y),
          fy = Y - r;
        for (let x = 0; x < a; x++, k++) {
          const X = clamp((x + 0.5) / 3 - 0.5, 0, A - 1.001),
            c = floor(X),
            fx = X - c,
            at = r * A + c,
            to = ((floor(i / across) * b + y) * a * across + (i % across) * a + x) * 4,
            d = sqrt(near[k]) || 1e-3,
            sign = (d < 0.4 ? side[k] >= 0 : px[k * 4 + 3] > 127) ? 1 : -1; // right on the line, the picture can't tell
          out[to] = (-sign * nx[k]) / d;
          out[to + 1] = (-sign * ny[k]) / d;
          out[to + 2] =
            (far[at] * (1 - fx) + far[at + 1] * fx) * (1 - fy) + (far[at + A] * (1 - fx) + far[at + A + 1] * fx) * fy;
          out[to + 3] = sign * d;
          if (sign > 0) {
            left = min(left, x);
            right = max(right, x);
            high = min(high, y);
            low = max(low, y);
          }
        }
      }
      const ox = pad + u / 2,
        oy = pad + v / 2;
      // as little as possible around the piece
      wall.box[i] = [(left - 2) / q - ox, (high - 2) / q - oy, (right + 3) / q - ox, (low + 3) / q - oy];
    }
    wall.all = [-pad - u / 2, -pad - v / 2, a / q - pad - u / 2, b / q - pad - v / 2];
    wall.shapes = { out, w: a * across, h: b * down, cell: [a / q, b / q, pad + u / 2, pad + v / 2] };
    wall.list = new Float32Array(FLOATS * (wall.on.length * 24 + 8));
    return true;
  };
  const load = () => {
    const { gl, at } = chip,
      { out, w, h, cell } = wall.shapes;
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.FLOAT, out);
    gl.uniform4f(at.room, wall.w, wall.h, EYE, wall.s);
    gl.uniform4f(at.cell, ...cell);
    gl.uniform2f(at.grid, wall.across, wall.down);
    chip.key = wall.key;
    wall.shapes = null; // the graphics chip has it now
  };

  let count = 0;
  const FLAT = [1, 0, 0],
    LEVEL = [0, 1, 0],
    NONE = [0, 0, 0, 0];
  // One thing to draw: where, its two axes, its colour, how much of the cell, what it is, how strong and how soft.
  const put = (i, x, y, z, ex, ey, ink, box, kind, strong, soft) => {
    const l = wall.list;
    if ((count + 1) * FLOATS > l.length) return;
    let k = count++ * FLOATS;
    l[k++] = x;
    l[k++] = y;
    l[k++] = z;
    for (let j = 0; j < 3; j++) l[k++] = ex[j];
    for (let j = 0; j < 3; j++) l[k++] = ey[j];
    for (let j = 0; j < 4; j++) l[k++] = ink[j];
    for (let j = 0; j < 4; j++) l[k++] = box[j];
    l[k++] = i % wall.across;
    l[k++] = floor(i / wall.across);
    l[k++] = kind;
    l[k++] = strong;
    l[k] = soft;
  };
  // Turns v about an axis that lies in the wall.
  const about = (v, kx, ky, angle) => {
    const c = cos(angle),
      s = sin(angle),
      d = (kx * v[0] + ky * v[1]) * (1 - c);
    return [
      v[0] * c + ky * v[2] * s + kx * d,
      v[1] * c - kx * v[2] * s + ky * d,
      v[2] * c + (kx * v[1] - ky * v[0]) * s,
    ];
  };

  const redraw = () => {
    if (!raf) raf = requestAnimationFrame(frame);
  };
  // Somebody is there.
  const stir = () => {
    seen = clock();
    redraw();
  };
  const spring = (p, k, to, stiff, damp, dt) => {
    p['v' + k] += ((to - p[k]) * stiff - p['v' + k] * damp) * dt;
    p[k] += p['v' + k] * dt;
  };
  const FAST = 0.95; // how fast waves run, in pixels per millisecond
  const wave = (x, y, high, glow) => {
    rings.push({ x, y, t0: clock(), high, glow });
    if (rings.length > 4) rings.shift();
    redraw();
  };

  // Moves every piece a little further. Gives back whether anything is still on the go.
  const move = (now, dt) => {
    const { s } = wall,
      size = s * 1.05;
    let busy = false;
    const far = hypot(wall.w, wall.h);
    rings = rings.filter((r) => (now - r.t0) * FAST < far);
    const waves = rings.map((r) => {
      const at = (now - r.t0) * FAST,
        left = 1 - at / far;
      return { ...r, at, high: r.high * left };
    });
    hill.high += ((finger.on && !grab ? finger.on : 0) - hill.high) * toward(dt * 1000, 90);
    if (finger.on) {
      hill.x += (finger.x - hill.x) * toward(dt * 1000, hill.high < 0.05 ? 1 : 55);
      hill.y += (finger.y - hill.y) * toward(dt * 1000, hill.high < 0.05 ? 1 : 55);
    }
    for (const i of wall.on) {
      const p = set[i];
      if (now < p.born) {
        busy = true;
        continue;
      }
      const x = midX(i) + p.x,
        y = midY(i) + p.y;
      // the shape of the wall here: a slow swell, the rise under the finger, and the waves
      const w = time * 0.9 + x * 0.011 + y * 0.016;
      let z = calm ? 0 : 2.4 * sin(w) + 2.4,
        a = p.la + (calm ? 0 : 0.026 * cos(w)),
        b = p.lb + (calm ? 0 : 0.038 * cos(w));
      if (i !== loose) {
        const dx = x - hill.x,
          dy = y - hill.y,
          e = hill.high * s * 0.42 * exp(-(dx * dx + dy * dy) / (2 * size * size));
        z += e;
        a -= (dx / (size * size)) * e * 1.5;
        b -= (dy / (size * size)) * e * 1.5;
      }
      for (const r of waves) {
        const dx = x - r.x,
          dy = y - r.y,
          l = hypot(dx, dy) || 1,
          f = (l - r.at) / (s * 0.8),
          e = r.high * s * exp(-f * f);
        z += e;
        a -= ((2 * f * e) / (s * 0.8)) * (dx / l) * 0.8;
        b -= ((2 * f * e) / (s * 0.8)) * (dy / l) * 0.8;
      }
      let to = goal(i),
        stiff = p.stiff;
      if (i === loose) {
        z += s * 0.1;
        if (grab) {
          // it hangs from the finger, swings with it, and is drawn to its gap when it is close
          const k = (EYE - p.z) / EYE,
            ex = lookX() + (finger.x + grab.dx - lookX()) * k - midX(i),
            ey = lookY() + (finger.y + grab.dy - lookY()) * k - midY(i),
            pull = clamp(1.25 - hypot(ex, ey) / (s * 0.5), 0, 0.8);
          to = { x: ex * (1 - pull), y: ey * (1 - pull), r: wall.spot.r * clamp(hypot(ex, ey) / s - 0.5, 0, 1) };
          z += s * (0.5 - pull * 0.3);
          a -= clamp(p.vx / 2600, -0.45, 0.45);
          b -= clamp(p.vy / 2600, -0.45, 0.45);
          stiff = 420;
        }
      }
      const damp = 2 * sqrt(stiff) * 0.82;
      spring(p, 'x', to.x, stiff, damp, dt);
      spring(p, 'y', to.y, stiff, damp, dt);
      spring(p, 'r', to.r, stiff, damp, dt);
      spring(p, 'z', z, 190, 15, dt);
      spring(p, 'a', a, 170, 14, dt);
      spring(p, 'b', b, 170, 14, dt);
      if (p.z < -4) {
        p.z = -4;
        p.vz = abs(p.vz) * 0.3;
      }
      if (p.turn && now > p.turn.t0 + TURN) {
        p.face = p.turn.to;
        p.turn = null;
      }
      if (p.turn || abs(p.vx) + abs(p.vy) + abs(p.vz) > 1.5 || abs(p.va) + abs(p.vb) + abs(p.vr) > 0.02) busy = true;
    }
    return busy || rings.length > 0 || finger.down || hill.high > 0.01;
  };
  const TURN = 820;
  const lookX = () => wall.w * 0.5 + lean.x * wall.s * 0.7,
    lookY = () => wall.h * 0.42 + lean.y * wall.s * 0.7;

  const draw = (now) => {
    const { gl, at } = chip,
      { s, thick, d, across, down } = wall,
      cv = gl.canvas,
      high = s * 3.1;
    if (cv.width !== round(wall.w * d) || cv.height !== round(wall.h * d)) {
      cv.width = round(wall.w * d);
      cv.height = round(wall.h * d);
      gl.viewport(0, 0, cv.width, cv.height);
    }
    if (chip.key !== wall.key) load();
    count = 0;
    // a shadow falls away from the lamp, further and softer the higher the piece is
    const shadow = (i, x, y, z, ground, ex, ey, strong) => {
      const k = min(0.6, (z - ground + 2) / (high - z * 0.5));
      put(
        i,
        x + clamp((x - lamp.x) * k * 0.55, -s * 0.5, s * 0.5),
        y + clamp((y - lamp.y) * k * 0.55, -s * 0.2, s * 0.5) + (z - ground) * 0.22 + 2,
        ground,
        [ex[0], ex[1], 0],
        [ey[0], ey[1], 0],
        NONE,
        wall.all,
        0,
        strong,
        min(wall.pad * 0.8, s * 0.05 + (z - ground) * 0.32),
      );
    };
    const things = [];
    for (const i of wall.on) {
      const p = set[i];
      if (now < p.born) continue;
      let face = p.face,
        z = p.z + thick,
        ex = [cos(p.r), sin(p.r), 0],
        ey = [-sin(p.r), cos(p.r), 0];
      const t = p.turn ? (now - p.turn.t0) / TURN : 0;
      if (t > 0) {
        // halfway, when it stands on its edge, it swaps sides, so that it still fits when it lands
        const e = easeIO(min(1, t));
        if (e > 0.5) face = p.turn.to;
        const angle = PI * (e > 0.5 ? e - 1 : e);
        ex = about(ex, p.turn.kx, p.turn.ky, angle);
        ey = about(ey, p.turn.kx, p.turn.ky, angle);
        z += sin(PI * min(1, t)) * s * 0.62;
      }
      const slope = hypot(p.a, p.b);
      if (slope > 1e-4) {
        ex = about(ex, p.b / slope, -p.a / slope, min(slope, 0.6));
        ey = about(ey, p.b / slope, -p.a / slope, min(slope, 0.6));
      }
      const { film, at: colour } = SCENES[face],
        c = colour(((i % across) + 0.5) / across, (floor(i / across) + 0.5) / down, time, p.luck, i, across);
      things.push({
        i,
        x: midX(i) + p.x,
        y: midY(i) + p.y,
        z,
        ex,
        ey,
        ink: [...c, film],
        a: calm ? 1 : clamp((now - p.born) / 170, 0, 1),
        up: z + (i === loose ? 400 : 0),
      });
    }
    things.sort((a, b) => a.up - b.up);
    if (loose >= 0) {
      const p = set[loose];
      put(
        loose,
        midX(loose),
        midY(loose),
        0,
        FLAT,
        LEVEL,
        NONE,
        wall.box[loose],
        3,
        now < p.born ? 0 : clamp(hypot(p.x, p.y) / (s * 0.25), 0, 1),
        glow,
      );
    }
    for (const o of things)
      if (wall.rim.includes(o.i) || o.i === loose || o.z > thick + 5)
        shadow(o.i, o.x, o.y, o.z, 0, o.ex, o.ey, 0.34 * o.a);
    for (const o of things) {
      const { i, x, y, z, ex, ey, ink, a } = o,
        lift = z - thick;
      if (lift > 6 && i !== loose) shadow(i, x, y, z, thick, ex, ey, 0.42 * clamp((lift - 6) / 40, 0, 1) * a);
      else if (i === loose && lift > s * 0.2) shadow(i, x, y, z, thick, ex, ey, 0.3 * a);
      // the side is a stack of slices, as many as it takes to look solid from this angle
      const nx = ex[1] * ey[2] - ex[2] * ey[1],
        ny = ex[2] * ey[0] - ex[0] * ey[2],
        nz = ex[0] * ey[1] - ex[1] * ey[0],
        slices = clamp(ceil(thick * d * hypot(nx, ny)), 1, 20) + (lift > 8 ? 1 : 0);
      for (let k = slices; k > 0; k--) {
        const t = (thick * k) / slices;
        put(i, x - nx * t, y - ny * t, z - nz * t, ex, ey, ink, wall.box[i], 1, a, 0);
      }
      put(i, x, y, z, ex, ey, ink, wall.box[i], 2, a, 0);
    }
    const glows = new Float32Array(16);
    rings.forEach((r, k) => {
      const at = (now - r.t0) * FAST;
      glows.set([r.x, r.y, at, r.glow * max(0, 1 - at / hypot(wall.w, wall.h)) * min(1, at / s)], k * 4);
    });
    gl.uniform4fv(at.rings, glows);
    gl.uniform2f(at.eye, lookX(), lookY());
    gl.uniform3f(at.lamp, lamp.x, lamp.y, high);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bufferData(gl.ARRAY_BUFFER, wall.list.subarray(0, count * FLOATS), gl.DYNAMIC_DRAW);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
  };

  const frame = () => {
    raf = 0;
    if (!wall || !chip?.at) return;
    if ($('front').hidden) {
      $('wall').width = $('wall').height = 1; // gives its memory to the puzzle
      last = 0;
      return;
    }
    const now = clock(),
      gone = last ? now - last : 16,
      dt = min(gone, 48);
    // a fast screen gets every frame only while something is going on
    if (last && gone < 11 && !finger.on && !rings.length && !turning()) return redraw();
    last = now;
    const awake = now - seen < REST;
    pace += ((awake ? 1 : 0) - pace) * toward(dt, 900);
    if (!calm) time += (dt / 1000) * pace;
    // the lamp wanders by itself, and comes to the finger
    const { w, s } = wall,
      x0 = max(0, wall.x0),
      tall = wall.down * wall.v,
      here = finger.on > 0,
      x = here ? finger.x - s * 0.35 : x0 + (w - x0) * (0.5 + 0.42 * sin(time * 0.43)) + lean.x * s * 2,
      y = here ? finger.y - s * 0.5 : tall * (0.36 + 0.26 * sin(time * 0.31 + 1)) + lean.y * s * 2;
    const ease = calm ? 1 : toward(dt, here ? 130 : 700);
    lamp.x += (x - lamp.x) * ease;
    lamp.y += (y - lamp.y) * ease;
    let busy = false;
    const steps = ceil(dt / 9);
    for (let k = 0; k < steps; k++) busy = move(now, dt / 1000 / steps);
    const p = set[loose],
      near = grab && p ? clamp(1.5 - hypot(p.x, p.y) / (s * 0.8), 0, 1) : 0;
    glow += (near - glow) * toward(dt, 90);
    draw(now);
    keepUp(gone);
    if (busy || (!calm && pace > 0.01)) redraw();
    else last = 0;
  };
  // On a phone that can't keep up, draws fewer pixels. If that makes no difference, something else is holding it back.
  const keepUp = (ms) => {
    if (speed.step > 1 || ms > 200) return;
    speed.ms += ms;
    if (ms > 24) speed.slow++;
    if (++speed.n < 50) return;
    const each = speed.ms / speed.n,
      slow = speed.slow > 32; // most of them, not one hiccup
    speed.n = speed.ms = speed.slow = 0;
    if (!speed.step && slow && wall.d > 1.5) {
      Object.assign(speed, { step: 1, was: each, k: 0.62 });
      wall.d *= speed.k;
    } else if (speed.step) {
      speed.step = 2;
      if (each > speed.was * 0.85) {
        wall.d /= speed.k;
        speed.k = 1;
      }
    }
  };

  /* ---------- changing the colours ---------- */
  const plan = (ms = HOLD) => {
    clearTimeout(timer);
    if (calm) return;
    timer = setTimeout(() => {
      if ($('front').hidden) return;
      if (document.hidden || finger.down || turning() || clock() - seen > REST) return plan(1500);
      flip(wall.wide ? wall.w : Math.random() * wall.w, Math.random() < 0.5 ? 0 : wall.down * wall.v);
    }, ms);
  };
  const turning = () => set.some((p) => p?.turn);
  // The pieces turn over in a wave that starts at x, y.
  const flip = (x, y, then) => {
    if (turning()) return;
    scene = (scene + 1) % SCENES.length;
    const now = clock();
    let end = 0;
    for (const i of wall.on) {
      const p = set[i],
        dx = midX(i) + p.x - x,
        dy = midY(i) + p.y - y,
        l = hypot(dx, dy) || 1;
      if (calm) p.face = scene;
      else p.turn = { t0: now + l / FAST, kx: dy / l, ky: -dx / l, to: scene };
      end = max(end, l / FAST + TURN);
    }
    if (!calm) wave(x, y, 0.05, 0.55);
    if (then) setTimeout(then, calm ? 300 : end);
    plan();
    setTimeout(tint, calm ? 0 : 420);
    redraw();
  };

  // Shows the front page's wall. The first time, the pieces drop into place one after another.
  let making = 0,
    landed = false;
  const wake = async () => {
    if (!hello) {
      hello = true;
      $('front').classList.add('hello');
      setTimeout(() => $('front').classList.remove('hello'), 1800); // or it would play again on every return
    }
    if (!chip) await new Promise((ok) => requestAnimationFrame(() => setTimeout(ok))); // the words come first
    const c = (chip ||= plug());
    $('front').classList.toggle('plain', !c); // the page works without the wall
    if (!c) return;
    const run = ++making,
      next = lay() || (chip.key !== wall.key && !wall.shapes ? { ...wall } : null); // a chip that is new needs them again
    if (next && !(await mould(next, () => run === making))) return;
    if (!c.at) {
      const ok = await linked(c);
      if (run !== making || c !== chip) return;
      if (!ok) {
        $('front').classList.toggle('plain', !c.gl.isContextLost());
        return;
      }
      ready(c);
    }
    if (next) {
      const again = next.key === wall?.key;
      wall = next;
      if (!again) {
        fresh();
        lamp.x = wall.w * 0.4;
        lamp.y = 0;
        speed.n = speed.ms = speed.slow = 0;
      }
    }
    if ($('front').hidden) return;
    if (!landed) {
      landed = true;
      if (!calm) land();
    }
    last = 0;
    stir();
    plan();
    tint();
  };
  const land = () => {
    const now = clock();
    shuffle([...wall.on])
      .sort((a, b) => (a === loose) - (b === loose))
      .forEach((i, k) => {
        const p = set[i];
        p.born = now + 60 + k * (760 / wall.on.length) + (i === loose ? 260 : 0);
        p.x += (Math.random() - 0.5) * wall.s * 1.6;
        p.y += (Math.random() - 0.2) * wall.s * 1.4;
        p.z = wall.s * 3.4;
        p.r += (Math.random() - 0.5) * 1.8;
        p.a = (Math.random() - 0.5) * 0.9;
        p.b = (Math.random() - 0.5) * 0.9;
      });
    setTimeout(() => wave(wall.wide ? wall.w * 0.7 : wall.w / 2, wall.v * 1.5, 0.1, 0.35), 1500);
    setTimeout(nudge, 2700);
  };
  // The piece that is left out gives a little hop now and then, until somebody picks it up.
  let known = false;
  const nudge = () => {
    if (known || !wall) return;
    if (!$('front').hidden && !turning() && loose >= 0 && clock() - seen < REST) {
      set[loose].vz += wall.s * 5;
      set[loose].vr += 3.2;
      redraw();
    }
    setTimeout(nudge, 7000);
  };

  /* ---------- the finger ---------- */
  const cellAt = (x, y) => {
    const c = floor((x - wall.x0) / wall.u),
      r = floor((y + 3) / wall.v),
      i = r * wall.across + c;
    return c >= 0 && c < wall.across && r >= 0 && r < wall.down && set[i] && i !== loose ? i : -1;
  };
  const overWall = (x, y) => (wall.wide ? x > wall.x0 : y < (wall.down - 1) * wall.v) || cellAt(x, y) >= 0;
  // Every piece has a note, higher to the right and to the top.
  const ring = (i) => {
    const f = SCALE[((i % wall.across) + (wall.down - 1 - floor(i / wall.across)) * 2) % SCALE.length];
    tone(f, 0, 0.8, 0.05);
    tone(f * 2, 0, 0.3, 0.014);
    knock(1700, 0.12);
    buzz(5);
  };
  const follow = (e) => {
    finger.x = e.offsetX;
    finger.y = e.offsetY;
    if (finger.down) finger.far = max(finger.far, hypot(finger.x - finger.x0, finger.y - finger.y0));
  };
  $('wall').addEventListener('pointerdown', (e) => {
    if (!wall || !chip || finger.down || !e.isPrimary) return;
    unlock();
    stir();
    follow(e);
    Object.assign(finger, { on: 1, down: true, x0: finger.x, y0: finger.y, t0: clock(), far: 0, cell: -1 });
    try {
      $('wall').setPointerCapture(e.pointerId);
    } catch {}
    const p = set[loose];
    if (p && hypot(midX(loose) + p.x - finger.x, midY(loose) + p.y - finger.y) < wall.s * 0.68) {
      grab = { dx: midX(loose) + p.x - finger.x, dy: midY(loose) + p.y - finger.y };
      known = true;
      knock(900, 0.25);
      buzz(6);
      return;
    }
    if (hill.high < 0.05) Object.assign(hill, { x: finger.x, y: finger.y });
    finger.cell = cellAt(finger.x, finger.y);
    if (finger.cell >= 0) ring(finger.cell);
  });
  $('wall').addEventListener('pointermove', (e) => {
    if (!wall || !chip || !e.isPrimary) return;
    follow(e);
    stir();
    if (!finger.down) {
      finger.on = e.pointerType === 'mouse' ? 0.6 : 0;
      return;
    }
    if (grab) return;
    const i = cellAt(finger.x, finger.y);
    if (i >= 0 && i !== finger.cell) ring(i);
    finger.cell = i;
  });
  const letGo = (e) => {
    if (!finger.down || !e.isPrimary) return;
    finger.down = false;
    finger.on = e.pointerType === 'mouse' ? 0.6 : 0;
    stir();
    const quick = finger.far < 9 && clock() - finger.t0 < 400 && e.type === 'pointerup';
    if (!grab) {
      if (quick && overWall(finger.x, finger.y)) {
        if (turning()) wave(finger.x, finger.y, 0.16, 0.4);
        else flip(finger.x, finger.y);
      }
      return;
    }
    const i = loose,
      p = set[i];
    grab = null;
    p.stiff = 130;
    if (hypot(p.x, p.y) < wall.s * 0.36) {
      // it fits: it clicks in, and the whole wall feels it
      loose = -1;
      p.stiff = 620;
      snap(2);
      chord([523, 784, 1047], 0.08);
      if (!calm) wave(midX(i), midY(i), 0.3, 0.9);
      setTimeout(() => {
        p.stiff = 130;
        if (!turning()) flip(midX(i), midY(i), leaveOut);
        else setTimeout(leaveOut, 1500);
      }, 520);
    } else if (finger.far < 9) {
      p.vz += wall.s * 5;
      p.vr += 3.2;
    }
  };
  for (const k of ['pointerup', 'pointercancel']) $('wall').addEventListener(k, letGo);
  $('wall').addEventListener('pointerleave', () => {
    if (!finger.down) finger.on = 0;
  });
  // The buttons are felt in the wall too.
  $('front').addEventListener('pointerdown', (e) => {
    stir();
    if (chip && wall && !calm && e.target.closest('button')) wave(e.clientX, e.clientY, 0.2, 0.4);
  });
  // Another piece slides out, so there is always one to put in.
  const leaveOut = () => {
    if (!wall || loose >= 0) return;
    const { across, down, on } = wall,
      inner = on.filter(
        (i) =>
          i % across &&
          (i + 1) % across &&
          floor(i / across) >= max(1, floor(down / 2)) &&
          [i - 1, i + 1, i - across, i + across].every((k) => on.includes(k)),
      );
    loose = inner.length ? inner[floor(Math.random() * inner.length)] : wall.first;
    set[loose].stiff = calm ? 130 : 34;
    set[loose].vz = wall.s * 9;
    redraw();
  };
  // Tilting the phone moves the light. Only where the browser allows it without asking.
  if (!calm)
    addEventListener('deviceorientation', (e) => {
      if (e.gamma === null || $('front').hidden || !wall || wall.wide) return;
      const g = clamp(e.gamma, -60, 60),
        b = clamp(e.beta, -80, 80);
      if (lean.g === null) Object.assign(lean, { g, b });
      lean.g += (g - lean.g) * 0.006; // however the phone is held soon counts as level
      lean.b += (b - lean.b) * 0.006;
      const x = clamp((g - lean.g) / 22, -1, 1),
        y = clamp((b - lean.b) / 22, -1, 1);
      if (hypot(x - lean.x, y - lean.y) > 0.12) stir();
      lean.x += (x - lean.x) * 0.2;
      lean.y += (y - lean.y) * 0.2;
    });
  $('wall').addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    chip = null;
  });
  $('wall').addEventListener('webglcontextrestored', () => {
    if (!$('front').hidden) wake();
  });

  return {
    wake,
    size: () => $('front').hidden || wake(),
    // the colour behind the phone's status bar
    get top() {
      if (!chip || !wall || wall.wide) return '#f6d3d8';
      const row = Array.from({ length: wall.across }, (_, i) =>
          SCENES[scene].at((i + 0.5) / wall.across, 0.5 / wall.down, time, set[i]?.luck ?? 0.5, i, wall.across),
        ),
        c = [0, 1, 2].map((k) => round((row.reduce((s, p) => s + p[k], 0) / row.length) * 255));
      return `rgb(${c.join(' ')})`;
    },
  };
})();
