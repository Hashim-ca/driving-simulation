// Clutter: the things that stand about in a lived-in street, and where. Never alone and never by dice only: three to five things that together say what happened here.
// A kitchen's back door has its carts, its oil tank and the mop bucket; a warehouse its pallets; somebody who moved out left a sofa with a sign on it.
//
//   Clutter.build(d, kit)   generator, after Walls.gather, when every wall, tree and post stands: finds the places and writes them into City.stands, with a post for whoever walks there
//   Clutter.spots           [x, z, out x, out z, what, width] of every group, for lived.js, which lays the grease and the splinters under it
//
// The models are shown by detail.js, one draw a kind however many stand around, and dissolve at some 40 m. What is large also has a plain shape in the city's own
// buffers, a little smaller, for the distance and for its shadow. Frame of a model: the wall is behind it (o = 0), a runs to the right along it, u up, o out into the street.
//
// What is typical where, and what is only assumed: docs/lived_street.md.
const Clutter = {}; window.Clutter = Clutter;

// ====================================================================== cloth that moves: flags, tarpaulins, the net of a scaffold. All of it is one material of the city, 'cloth'
{
  const { hypot, round } = Math;
  // a sheet of nu by nv pieces. at(i, j): a corner, i and j from 0 to 1; colour(i, j); loose(i, j): how freely it moves there, 0 = held fast
  Clutter.sheet = (kit, x, z, nu, nv, at, colour, loose) => {
    const B = kit.buf('cloth', x, z), base = B.p.length / 3;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = i / nu, v = j / nv, p = at(u, v), a = at(Math.min(1, u + .01), v), b = at(Math.max(0, u - .01), v), c = at(u, Math.min(1, v + .01)), e = at(u, Math.max(0, v - .01)), s = a.map((q, k) => q - b[k]), t = c.map((q, k) => q - e[k]);
      const n = [s[1] * t[2] - s[2] * t[1], s[2] * t[0] - s[0] * t[2], s[0] * t[1] - s[1] * t[0]], m = hypot(...n), l = m > 1e-9 ? m : 1, col = colour(u, v); if (m <= 1e-9) n[1] = 1; // where all corners meet
      B.v(p[0], p[1], p[2], n[0] / l, n[1] / l, n[2] / l, 0, 0, [col[0], col[1], col[2], 255 - round(loose(u, v) * 200)]);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const k = base + j * (nu + 1) + i; B.i.push(k, k + 1, k + nu + 2, k, k + nu + 2, k + nu + 1); }
  };
  // The alpha of a corner says how freely it moves: 255 not at all. The wind is that of the trees (plants.js)
  Clutter.cloth = std => std(m => {
    m.gloss = .2; m.cull = pc.CULLFACE_NONE; m.twoSidedLighting = true; const c = m.shaderChunks.glsl;
    c.set('litUserDeclarationVS', 'uniform vec4 pl_wind;');
    c.set('litUserMainEndVS', `
      #ifdef VERTEX_COLOR
      { float f = (1.0 - vertex_color.a) * 1.275; if (f > 0.0) { vec3 p = vPositionW; float t = pl_wind.w, k = dot(p, vec3(1.9, 1.1, 1.6)), gust = 0.55 + 0.45 * sin(t * 0.7 + p.x * 0.05);
        vec2 w = normalize(pl_wind.xy + vec2(0.0001)); float s = (sin(t * 5.1 + k * 1.7) * 0.6 + sin(t * 8.3 - k * 2.9) * 0.3 + 0.35) * gust; vPositionW += vec3(w.x, 0.0, w.y) * s * f * 0.16 + vec3(0.0, sin(t * 6.7 + k * 2.1) * 0.03 * f * gust, 0.0); gl_Position = matrix_viewProjection * vec4(vPositionW, 1.0); } }
      #endif
`);
    m.shaderChunksVersion = '2.24';
  });
}

// ====================================================================== the models: on the page only
if (window.Detail) {
  const { sin, cos, PI } = Math, TAU = PI * 2, { ball, flat, stick } = Detail.tools, hex = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16)), mul = (c, k) => c.map(v => Math.min(255, Math.round(v * k)));
  const WHITE = [255, 255, 255], RUBBER = hex('#1f2022'), BLACK = hex('#1a1b1d'), DARK = hex('#33373a'), STEEL = hex('#a9adaf'), CARD = [hex('#8f7b61'), hex('#816d52'), hex('#978469')], TAPE = hex('#a89a7c'), PINE = [hex('#94826a'), hex('#827462'), hex('#a1907a')], GREY = hex('#8b8d8c');
  const wheel = (M, a, u, o, r, w) => { M.bar([[a - w / 2, u, o], [a + w / 2, u, o]], r, 18, RUBBER, 'plastic', true); M.bar([[a - w / 2 - .004, u, o], [a + w / 2 + .004, u, o]], r * .5, 12, GREY, 'plastic', true); };

  // ---------- soft shapes. Real things bulge, sag and crease: a face is a grid whose points are moved, with normals worked out from the moved surface
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], clamp = (v, a, b) => Math.max(a, Math.min(b, v)), bell = v => Math.exp(-v * v);
  // a sheet: f(s, t) gives the point, s to the right and t up as seen from outside; c a colour or c(s, t)
  const skin = (M, nu, nv, f, c, code) => {
    const at = M.p.length / 3, e = .001;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = i / nu, v = j / nv, n = cross(sub(f(u + e, v), f(u - e, v)), sub(f(u, v + e), f(u, v - e)));
      M.v(f(u, v), n, typeof c === 'function' ? c(u, v) : c, code);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const k = at + j * (nu + 1) + i, q = k + nu + 1; M.i.push(k, k + 1, q + 1, k, q + 1, q); }
  };
  // a block with round edges (r 0: sharp), its faces in n cells each way: bend moves a point [a, u, o], measured from the middle of its foot. under: it is seen from below too
  const soft = (M, a, u, o, w, h, d, r, n, c, code, bend = p => p, under = false) => {
    const H = [w / 2, h / 2, d / 2], e = .003; r = Math.min(r, H[0] * .98, H[1] * .98, H[2] * .98);
    const stops = k => { const L = r ? [-H[k]] : []; for (let i = 0; i <= n[k]; i++) L.push((2 * i / n[k] - 1) * (H[k] - r)); if (r) L.push(H[k]); return L; };
    const at = p => {
      const q = p.map((v, k) => clamp(v, r - H[k], H[k] - r)), b = sub(p, q), l = Math.hypot(...b) || 1;
      const m = bend([q[0] + b[0] / l * r, q[1] + b[1] / l * r + H[1], q[2] + b[2] / l * r]); return [m[0] + a, m[1] + u, m[2] + o];
    };
    for (let k = 0; k < 3; k++) for (const side of [1, -1]) {
      if (k === 1 && side < 0 && !under) continue; const i = (k + 1) % 3, j = (k + 2) % 3, I = stops(i), J = stops(j), from = M.p.length / 3, wide = I.length;
      for (const y of J) for (const x of I) {
        const p = []; p[k] = H[k] * side; p[i] = x; p[j] = y; const to = (q, s) => { const m = p.slice(); m[q] += s; return at(m); };
        M.v(at(p), cross(sub(to(i, e), to(i, -e)), sub(to(j, e), to(j, -e))).map(v => v * side), c, code);
      }
      for (let y = 0; y + 1 < J.length; y++) for (let x = 0; x + 1 < wide; x++) { const q = from + y * wide + x; M.i.push(q, q + 1, q + wide + 1, q, q + wide + 1, q + wide); }
    }
  };
  // a carton that has carried something and stood outside for a night. open: its flaps stand up; without a number for the print it has none
  const carton = (M, a, u, o, w, h, d, yaw, n = 0, open = false) => M.at(a, u, o, yaw, m => {
    const sag = .012 + .010 * (n % 3), tilt = .012 * ((n * 7) % 5 - 2), cx = n & 1 ? 1 : -1, cz = n & 2 ? 1 : -1, full = .010 + .006 * ((n * 3) % 4);
    const bend = ([x, y, z]) => {
      const X = x / w * 2, Y = y / h, Z = z / d * 2, side = sin(PI * clamp(Y, 0, 1)), hit = bell(Math.hypot(X - cx, Z - cz) * 1.7) * Y * Y * Y;
      return [x + X * full * (1 - Z * Z) * side + tilt * Y - cx * .020 * hit, y - (open ? 0 : sag * (1 - X * X) * (1 - Z * Z) * Y) - .035 * hit, z + Z * full * (1 - X * X) * side + tilt * .6 * Y - cz * .014 * hit];
    };
    soft(m, 0, 0, 0, w, h, d, .005, [4, 4, 4], CARD[n % 3], 'card', bend);
    if (open) { // dark inside, four flaps in four moods
      skin(m, 3, 3, (s, t) => { const p = bend([(s - .5) * (w - .016), h, (.5 - t) * (d - .016)]); p[1] += .0015; return p; }, mul(CARD[1], .16), 'card');
      for (const [i, turn] of [[0, 1.9], [1, 2.5], [2, 1.2], [3, 2.1]]) for (const back of [0, 1]) {
        const wide = i & 1 ? d : w, far = (i & 1 ? w : d) / 2, long = Math.min(w, d) * .48, g = i * PI / 2, ca = cos(turn), sa = sin(turn);
        skin(m, 3, 3, (s, t) => { if (back) s = 1 - s; const x = (s - .5) * wide * (1 - .04 * t), l = t * long, z = far - ca * l * .98 + .02 * sin(t * PI + i), p = bend([cos(g) * x + sin(g) * far, h, -sin(g) * x + cos(g) * far]); return [p[0] + sin(g) * (z - far), p[1] + sa * l + .012 * sin(s * 3 + i) * t, p[2] + cos(g) * (z - far)]; }, back ? mul(CARD[n % 3], .82) : CARD[(n + 1) % 3], 'card');
      }
    } else { // brown tape along the seam, down over both ends, never quite straight; its end has come loose
      skin(m, 1, 12, (s, t) => { const p = bend([(s - .5) * .050 + .006 * sin(t * 4 + n), h, (.5 - t) * d]); p[1] += .0040; return p; }, TAPE, 'plastic');
      skin(m, 2, 3, (s, t) => { const p = bend([(s - .5) * .050 + .006 * sin(n), h - .004 - (1 - t) * h * .26, d / 2]); p[2] += .0030; return p; }, TAPE, 'plastic');
    }
    if (n % 2 === 0) skin(m, 4, 3, (s, t) => { const p = bend([-w * .08 + (s - .5) * w * .62, h * (.16 + t * .42), d / 2]); p[2] += .0030; return p; }, (s, t) => [Math.round(s * 255), Math.round(t * 255), 14], 'print');
  });
  // a pallet lying flat, .14 high: three stringers, boards over and under. broken: boards are missing
  // boards that dried crooked, one a little short, one split at its end, one newer than the rest
  const pallet = (M, a, u, o, yaw, broken, n = 0) => M.at(a, u, o, yaw, m => {
    const some = i => { const v = sin(i * 12.9 + n * 4.1) * 43758.5; return v - Math.floor(v); }, board = (x, y, z, w, h, d, i, c) => soft(m, x, y, z, w, h, d, 0, d > .5 ? [1, 1, 2] : [1, 1, 1], c, 'plank', ([p, q, r]) => [p + .010 * (some(i) - .5) * r * r * 4, q + (some(i + 3) - .4) * .016 * (d > .5 ? r * r * 4 : 0) + (some(i + 5) - .5) * .05 * p * (d > .5 ? 1 : 0), r], broken);
    const tone = i => mul(some(i + 40) > .88 ? hex('#a99368') : PINE[Math.floor(some(i + 20) * 3)], .78 + .34 * some(i + 9));
    for (const k of [-1, 0, 1]) board(0, .02, k * .46 + .01 * (some(k + 60) - .5), 1.2, .09, .038, k + 50, tone(k + 50));
    for (let i = 0; i < 7; i++) if (!(broken && (i === 2 || i === 5))) board(-.55 + i * .183 + .022 * (some(i) - .5), .111, .008 * (some(i + 7) - .5), .088 + .022 * some(i + 2), .017, some(i + 30) > .85 ? .93 : 1.0, i, tone(i));
    for (let i = 0; i < 4; i++) board(-.55 + i * .366 + .015 * (some(i + 80) - .5), 0, 0, .10, .017, 1.0, i + 90, tone(i + 90));
  });
  const crate = (M, a, u, o, yaw) => M.at(a, u, o, yaw, m => { // a milk crate: a stout rim, solid corners, lattice between; open at the top
    for (let i = 0; i < 4; i++) m.at(0, 0, 0, i * PI / 2, q => {
      q.box(0, .232, .160, .334, .046, .014, .004, WHITE, 'plastic'); q.box(0, .004, .160, .334, .022, .012, .003, WHITE, 'plastic');
      for (const k of [-1, 1]) q.box(k * .148, .02, .160, .036, .22, .012, 0, WHITE, 'plastic');
      for (const y of [.075, .125, .178]) q.box(0, y, .159, .27, .012, .008, 0, WHITE, 'plastic'); for (let k = 0; k < 7; k++) q.box(-.114 + k * .038, .022, .160, .010, .215, .008, 0, WHITE, 'plastic');
    });
    for (let k = 0; k < 7; k++) { m.box(-.138 + k * .046, .010, 0, .012, .008, .31, 0, WHITE, 'plastic'); m.box(0, .012, -.138 + k * .046, .31, .008, .012, 0, WHITE, 'plastic'); }
  });
  // a full bag: flat where it lies, widest low down, lumps of what is in it, pleats that run together at the knot, and the tuft above
  const sack = (M, a, o, r, seed, u = 0) => {
    const high = r * (1.55 + .25 * sin(seed * 3.3)), fold = 9 + seed % 4, way = seed * 2.4, lean = r * (.10 + .22 * Math.abs(sin(seed * 1.9)));
    const ROW = [[.10, 0], [.62, 0], [.90, .035], [1.03, .15], [1.05, .29], [.98, .44], [.84, .58], [.64, .70], [.42, .80], [.23, .875], [.11, .93], [.07, .965]];
    const row = t => { const k = clamp(t, 0, 1) * (ROW.length - 1), i = Math.min(ROW.length - 2, k | 0), f = k - i, e = f * f * (3 - 2 * f); return [ROW[i][0] + (ROW[i + 1][0] - ROW[i][0]) * (f * .6 + e * .4), ROW[i][1] + (ROW[i + 1][1] - ROW[i][1]) * (f * .6 + e * .4)]; };
    skin(M, 40, 22, (s, t) => {
      const g = s * TAU, [R, Y] = row(t), up = clamp((Y - .30) / .60, 0, 1), low = 1 - up;
      const lump = .10 * sin(2 * g + seed) * sin(Y * 5 + seed) + .07 * sin(3 * g + seed * 2.1 + Y * 6) + .045 * sin(5 * g - Y * 9 + seed * 1.3) * low;
      const pleat = up * up * (.16 * Math.abs(sin(fold * g / 2 + seed + 1.2 * Y)) - .10) + .018 * sin(fold * 1.7 * g + Y * 14 + seed) * up, k = r * R * (1 + lump * (1 - up * .6) + pleat);
      return [a + sin(g) * k + cos(way) * lean * Y * Y, u + high * Y * (1 + .06 * sin(g + seed) * low), o + cos(g) * k + sin(way) * lean * Y * Y];
    }, BLACK, 'bag');
    for (const back of [0, 1]) skin(M, 18, 3, (s, t) => { // gathered plastic above the knot
      const g = (back ? 1 - s : s) * TAU, k = r * (.07 + .24 * t * (1 + .5 * sin(5 * g + seed) + .25 * sin(9 * g))) - back * .002, y = high * .965 + r * (.30 + .10 * sin(3 * g + seed)) * t * (1 - .35 * t);
      return [a + sin(g) * k + cos(way) * lean * (1 + t * .5), u + y, o + cos(g) * k + sin(way) * lean * (1 + t * .5)];
    }, BLACK, 'bag');
  };
  // a rolling cart: walls that narrow downwards and bow in a little, a rolled rim, two ribs, a lid that no longer lies flat
  const sackAt = (M, a, o, r, n) => sack(M, a, o, r, n);
  const cartBody = (M, lid) => {
    const walls = ([x, y, z]) => { const t = y / .885, k = .78 + .22 * t, in_ = .007 * sin(PI * t); return [x * k - Math.sign(x) * in_ * (Math.abs(x) > .2 ? 1 : 0), y, z * (.80 + .20 * t) - .035 * (1 - t)]; };
    soft(M, 0, .015, 0, .555, .895, .66, .050, [4, 5, 4], WHITE, 'plastic', walls); soft(M, 0, .885, 0, .60, .050, .705, .021, [3, 1, 3], WHITE, 'plastic');
    for (const k of [-1, 1]) { soft(M, k * .17, .075, .262, .045, .64, .05, .018, [1, 2, 1], WHITE, 'plastic', ([x, y, z]) => [x, y, z + y * .078]); wheel(M, k * .262, .125, -.275, .125, .052); }
    M.bar([[-.26, .125, -.275], [.26, .125, -.275]], .010, 7, GREY, 'steel'); M.bar([[-.15, .70, .335], [.15, .70, .335]], .011, 7, mul(GREY, .8), 'steel'); for (const k of [-.16, .16]) soft(M, k, .665, .318, .035, .07, .045, .012, [1, 1, 1], WHITE, 'plastic');
    M.bar([[-.23, .905, -.335], [-.235, .965, -.405], [.235, .965, -.405], [.23, .905, -.335]], .015, 9, WHITE, 'plastic');
    M.tip('a', -lid, 0, .940, -.345, m => soft(m, 0, 0, .362, .615, .042, .745, .018, [5, 1, 5], WHITE, 'plastic', ([x, y, z]) => {
      const X = x / .31, Z = z / .37; return [x, y + .030 * (1 - X ** 4) * (1 - Z ** 4) + .010 * X * Z - .008 * Z * (1 - lid), z];
    }));
  };

  Object.assign(Detail.models, {
    cart(M) { cartBody(M, 0); }, // one of the three the city hands out, shut
    cartFull(M) { cartBody(M, .52); skin(M, 6, 6, (s, t) => [(s - .5) * .54, .936 + .012 * sin(s * 9) * sin(t * 7), (.5 - t) * .64], hex('#161616'), 'bag'); sack(M, .02, .02, .22, 4, .74); carton(M, -.10, .86, .19, .22, .26, .10, .4, 1); M.tip('o', .3, .15, 1.02, .2, m => m.box(0, 0, 0, .10, .24, .09, .01, hex('#d8d4c8'), 'card')); flat(M, .38, .30, .7, .09, hex('#dcd8cc'), 5); },
    dumpster(M) { // two yards, on small wheels, two lids: one never quite shuts. Middle of its back at the wall
      const side = [[.06, .17], [1.02, .17], [1.06, .92], [.06, 1.22]], dent = (a, u) => .035 * bell((a - .45) * 3.2) * bell((u - .5) * 3.6) + .022 * bell((a + .30) * 4) * bell((u - .72) * 5) + .012 * bell((a + .7) * 3) * bell((u - .35) * 3);
      for (const s of [-1, 1]) {
        for (const a of [.92, .895]) { const from = M.p.length / 3; for (const [o, u] of side) M.v([s * a, u, o], [a > .9 ? s : -s, 0, 0], a > .9 ? WHITE : hex('#3b3733'), a > .9 ? 'tint' : 'iron'); M.i.push(from, from + 1, from + 2, from, from + 2, from + 3); } // the wall from outside and from inside
        soft(M, s * .965, .55, .56, .11, .16, .88, .012, [1, 1, 4], WHITE, 'tint', ([x, y, z]) => [x - s * .012 * bell(z * 5 - 1), y - .01 * bell(z * 4 + 1), z]);
        for (const [o, turn] of [[.22, s * .9], [.92, s * -.5 + .3]]) { M.box(s * .74, .11, o, .13, .06, .12, .004, DARK, 'paint'); M.at(s * .74, 0, o, turn, m => { wheel(m, 0, .065, -.03, .065, .04); for (const k of [-1, 1]) m.box(k * .032, .05, -.012, .006, .075, .06, .002, STEEL, 'steel'); }); } // castors stand as they were last pushed
      }
      skin(M, 26, 9, (s, t) => { const a = (s - .5) * 1.84, u = .17 + t * .75; return [a, u, 1.02 + .04 * t - dent(a, u)]; }, WHITE, 'tint'); M.face([[.92, .17, .06], [-.92, .17, .06], [-.92, 1.22, .06], [.92, 1.22, .06]], WHITE, 'tint'); M.face([[-.9, .2, .085], [.9, .2, .085], [.9, 1.2, .085], [-.9, 1.2, .085]], hex('#3b3733'), 'iron');
      for (const a of [-.62, 0, .62]) M.tip('a', -.052, a, .17, 1.035 - dent(a, .5) * .6, m => soft(m, 0, 0, 0, .09, .75, .045, .008, [1, 3, 1], WHITE, 'tint'));
      for (const [u, o] of [[.885, 1.065], [.17, 1.03]]) soft(M, 0, u, o, 1.88, .06, .05, .012, [12, 1, 1], WHITE, 'tint', ([x, y, z]) => [x, y - .012 * bell((x - .42) * 4), z - .020 * bell((x - .42) * 4)]);
      const slope = Math.atan2(.30, 1.02); for (const [a, up] of [[-.47, 0], [.47, .16]]) M.tip('a', slope - up, a, 1.235, .04, m => { const f = ([x, y, z]) => [x, y - .030 * bell(x * 2.4) * (z + .54) + (up ? .035 * x * (z + .5) : 0), z]; soft(m, 0, 0, .53, .92, .030, 1.08, .012, [6, 1, 5], BLACK, 'plastic', f); for (const k of [-.3, 0, .3]) soft(m, k, .026, .53, .07, .018, .96, .008, [1, 1, 5], BLACK, 'plastic', ([x, y, z]) => { const p = f([x + k, y, z]); return [p[0] - k, p[1], p[2]]; }); });
      skin(M, 12, 8, (s, t) => [(s - .5) * 1.78, .66 + .05 * sin(s * 17 + t * 5) + .04 * sin(t * 13 - s * 6), 1.0 - t * .9], hex('#1b1b1a'), 'bag'); // what is in it, deep in its own shade
      sack(M, .50, .70, .24, 9, .56); sack(M, .12, .50, .21, 5, .52); M.print(-.31, .42, 1.052, .34, .35, 13); M.at(0, 0, 0, 0, m => m.print(.31, .48, 1.053, .22, .22, 249, 'stick'));
    },
    pallets(M) { for (let i = 0; i < 5; i++) pallet(M, .035 * sin(i * 7), i * .139, .58 + .03 * cos(i * 5), .07 * sin(i * 3) + (i === 4 ? .10 : 0), i === 4, i); },
    palletLean(M) { M.tip('a', -1.34, 0, .52, .30, m => pallet(m, 0, 0, 0, PI / 2, true, 7)); },
    crates(M) { crate(M, -.20, 0, .20, .08); crate(M, -.19, .275, .21, -.06); crate(M, -.21, .55, .20, .15); crate(M, .22, 0, .24, -.25); },
    cardboard(M) { // boxes cut open, stood against the wall and tied. Every sheet bows and shows where it used to be folded
      for (let i = 0; i < 8; i++) M.tip('a', -.19 - i * .005, .035 * sin(i * 9), 0, .23 + i * .024, m => m.tip('o', .025 * sin(i * 4), 0, 0, 0, q => {
        const w = .96 - (i % 3) * .15, h = 1.14 - (i % 4) * .13, at = .22 * sin(i * 2.3), k = i === 7 ? 1 : .5;
        soft(q, 0, 0, 0, w, h, .007, .002, [8, 6, 1], CARD[i % 3], 'card', ([x, y, z]) => {
          const X = x / w * 2, Y = y / h, fold = Math.max(0, Math.abs(X - at) - .55); return [x, y - .02 * X * X * (i % 2), z - .030 * sin(PI * Y) * k + .05 * fold * fold * k + .018 * X * (Y - .4) * (i % 2 ? 1 : -1) * k + (i === 7 ? .06 * Math.max(0, Y - .78) * (1 + X) : 0)];
        });
      }));
      for (const u of [.33, .71]) M.bar([[-.49, u + .01, .23 - u * .19], [-.485, u, .425 - u * .20], [-.2, u - .008, .447 - u * .20], [.2, u + .006, .447 - u * .20], [.485, u + .004, .425 - u * .20], [.49, u, .23 - u * .19]], .0028, 5, hex('#c9c6ba'), 'plastic');
      for (let i = 0; i < 4; i++) soft(M, .72 + .03 * sin(i * 5), i * .014, .42 + .03 * cos(i * 4), .62 - .05 * i, .009, .48 - .03 * (i % 2), .003, [4, 1, 3], CARD[(i + 1) % 3], 'card', ([x, y, z]) => [x, y + (.05 * x * x + .03 * x * z) * (i + 1) * .5, z]);
      carton(M, .74, .066, .40, .42, .30, .32, .3, 2);
    },
    cartons(M) { carton(M, 0, 0, .28, .50, .40, .42, .06, 0); carton(M, .48, 0, .30, .38, .30, .36, -.12, 1); carton(M, -.03, .385, .27, .40, .30, .34, -.10, 2); carton(M, .47, .275, .30, .30, .22, .28, .20, 3, true); carton(M, .02, .675, .27, .32, .18, .26, .22, 4); carton(M, -.46, 0, .34, .34, .44, .34, .16, 5); },
    sacks(M) { sack(M, -.36, .34, .30, 2); sack(M, .20, .32, .33, 7); sack(M, -.08, .74, .25, 12); sack(M, .62, .52, .22, 5); sack(M, -.04, .34, .24, 3, .40); carton(M, .68, 0, .22, .36, .28, .30, .5, 1); ball(M, .36, .92, .05, hex('#d9d5c9'), 3, 'plastic'); flat(M, -.55, .85, .5, .10, hex('#dedace'), 4); M.turn([[.030, 0], [.041, .10], [.043, .102]], 14, hex('#e6e2d8'), 'plastic', { a: .10, o: 1.02 }); },
    // ---------- what people reported to the city (reports.js), in our own shapes
    armchair(M) { // one seat worn into, the back gone soft, stuffing at a split seam. Middle of its back at the wall
      const c = WHITE; soft(M, 0, .10, .46, .62, .24, .74, .03, [3, 2, 3], c, 'cloth'); soft(M, 0, .28, .17, .74, .62, .22, .085, [5, 5, 2], c, 'cloth', ([x, y, z]) => [x, y - .035 * bell(x * 3) * y / .6, z + .02 * sin(x * 7) * y]);
      for (const s of [-1, 1]) { soft(M, s * .38, .10, .46, .19, .50, .80, .075, [2, 4, 5], c, 'cloth', ([x, y, z]) => [x + .012 * Math.sign(x) * bell((y - .38) * 7), y - .02 * bell((z - .1) * 5) * y / .5, z]); for (const o of [.12, .78]) M.box(s * .38, 0, o, .05, .11, .05, .008, PINE[1], 'plank'); }
      M.at(.02, .33, .56, .10, m => m.tip('o', -.06, 0, 0, 0, q => soft(q, 0, 0, 0, .56, .16, .62, .060, [6, 2, 6], c, 'cloth', ([x, y, z]) => { const X = x / .28, Y = y / .08 - 1, Z = z / .31; return [x + .02 * X * (1 - Y * Y) * (1 - Z * Z), y + .024 * Y * (1 - X * X) * (1 - Z * Z) - .02 * bell(x * 5) * bell(z * 4), z]; })));
      soft(M, .33, .585, .72, .10, .022, .13, .010, [3, 1, 3], hex('#c9bf9f'), 'cloth', ([x, y, z]) => [x + .01 * sin(z * 60), y + .01 * sin(x * 70), z]);
    },
    fridge(M) { // open: its door is off, as the rules ask, and leans beside it; shelves, one hangs, food forgotten, rust from below, and what ran out of it
      M.tip('a', -.17, .64, .01, .32, m => { const c = hex('#cfcdc2'); m.box(0, 0, 0, .60, 1.04, .055, .012, c, 'paint'); m.box(0, .03, .031, .54, .98, .010, .003, hex('#b9beba'), 'plastic'); for (const u of [.16, .42, .70]) { m.box(0, u, .062, .48, .012, .07, .003, hex('#a9b0ad'), 'plastic'); m.box(0, u + .01, .094, .48, .055, .006, .002, hex('#a9b0ad'), 'plastic'); } for (const [a, u, w, h] of [[-.285, .02, .016, 1.0], [.285, .02, .016, 1.0], [0, .014, .56, .016], [0, 1.012, .56, .016]]) m.box(a, u, .034, w, h, .010, .003, hex('#4a4e4d'), 'plastic'); m.turn([[0, .43], [.030, .43], [.030, .56], [.012, .60], [0, .60]], 12, hex('#5f7a4a'), 'plastic', { a: -.12, o: .062 }); });
      { const n = 26, R = i => .32 + .07 * sin(i / n * TAU * 2 + 1) + .035 * sin(i / n * TAU * 5), at = M.p.length / 3; M.v([.02, .0045, .80], [0, 1, 0], hex('#5b554a'), 'bag'); for (let i = 0; i <= n; i++) { const g = i / n * TAU, q = R(i % n); M.v([.02 + cos(g) * q * .85, .003, Math.max(.66, .82 + sin(g) * q * .62)], [0, 1, 0], hex('#6b655a'), 'bag'); } for (let i = 0; i < n; i++) M.i.push(at, at + 2 + i, at + 1 + i); }
      const c = hex('#d6d4ca'), in_ = hex('#c3c6c1'), W = .62, H = 1.60, D = .60, o = .36; M.at(0, 0, 0, .05, m => {
        for (const s of [-1, 1]) m.box(s * (W / 2 - .022), .03, o, .044, H, D, .008, c, 'paint'); m.box(0, .03, o - D / 2 + .022, W - .08, H, .044, .006, c, 'paint'); for (const u of [.03, H - .014]) m.box(0, u, o, W - .08, .044, D, .006, c, 'paint');
        m.box(0, 1.13, o + .01, W - .085, .05, D - .05, .006, in_, 'plastic'); m.box(0, .075, o - D / 2 + .05, W - .09, H - .10, .012, .003, in_, 'plastic'); for (const s of [-1, 1]) m.box(s * (W / 2 - .049), .075, o, .010, H - .10, D - .03, .003, in_, 'plastic');
        for (const [u, tilt] of [[.46, 0], [.70, .10], [.93, 0]]) m.tip('o', tilt, 0, u, o - .02, q => { for (let i = 0; i < 13; i++) q.bar([[-.25 + i * .0417, 0, -.22], [-.25 + i * .0417, 0, .22]], .0026, 4, STEEL, 'steel'); for (const z of [-.22, 0, .22]) q.bar([[-.262, 0, z], [.262, 0, z]], .0036, 5, STEEL, 'steel'); });
        soft(m, 0, .085, o + .02, .50, .20, .40, .02, [2, 2, 2], hex('#a9b6bb'), 'plastic', ([x, y, z]) => [x * (.94 + .3 * y), y, z]); m.box(0, .09, o - .22, .54, .16, .10, .006, hex('#8d8f8b'), 'plastic'); m.box(.09, 1.20, o + .06, .26, .07, .20, .006, hex('#8ea2ab'), 'plastic');
        for (const [a, u, w, h] of [[-W / 2 + .012, .06, .016, H - .06], [W / 2 - .012, .06, .016, H - .06], [0, .048, W - .05, .016], [0, H - .012, W - .05, .016], [0, 1.146, W - .05, .02]]) m.box(a, u, o + D / 2 + .003, w, h, .010, .003, hex('#565a59'), 'plastic');
        for (const u of [.16, 1.14, 1.55]) m.box(W / 2 - .02, u, o + D / 2 + .010, .05, .035, .016, .003, STEEL, 'steel'); for (const s of [-1, 1]) for (const z of [.12, .60]) m.turn([[.022, 0], [.022, .032]], 10, BLACK, 'plastic', { a: s * .25, o: z });
        for (const [a, w, h] of [[-.22, .10, .10], [.05, .16, .05], [.24, .07, .14]]) skin(m, 3, 3, (s, t) => [W / 2 + .0012 * (1 + a), .032 + t * h * (.6 + .4 * sin(s * 9 + a * 20)), o + a + (.5 - s) * w], hex('#6e4427'), 'iron');
      });
    },
    trolley(M) { // a shopping cart: wire basket on a bent tube, a child's flap, a handle worn pale, one wheel gone. Middle at 0
      const st = hex('#a4a8aa'), top = [.54, .90, 1.00], low = [.42, .66, .50], P = (s, t, k) => { const w = low[0] + (top[0] - low[0]) * k, d = low[1] + (top[1] - low[1]) * k, back = -.30 - .10 * k; return [s * w / 2, low[2] + (top[2] - low[2]) * k, back + t * d]; };
      for (let j = 0; j <= 5; j++) { const k = j / 5, r = j === 5 ? .0055 : j === 0 ? .004 : .0024; M.bar([P(-1, 0, k), P(-1, 1, k), P(1, 1, k), P(1, 0, k), P(-1, 0, k)], r, 5, st, 'steel'); }
      for (let i = 0; i <= 15; i++) for (const s of [-1, 1]) M.bar([P(s, i / 15, 0), P(s, i / 15, 1)], .0021, 4, st, 'steel'); for (let i = 1; i < 10; i++) { const a = i / 5 - 1; for (const t of [0, 1]) M.bar([P(a, t, 0), P(a, t, 1)], .0021, 4, st, 'steel'); M.bar([P(a, 0, 0), P(a, 1, 0)], .0024, 4, st, 'steel'); } for (let i = 1; i < 9; i++) M.bar([P(-1, i / 9, 0), P(1, i / 9, 0)], .0024, 4, st, 'steel');
      for (const s of [-1, 1]) M.bar([P(s, 0, 1), [s * .26, .99, -.47], [s * .255, .52, -.30], [s * .25, .20, -.33], [s * .17, .17, .42]], .0115, 8, st, 'steel', true); M.bar([[-.25, .20, -.33], [.25, .20, -.33]], .010, 8, st, 'steel'); M.bar([[-.17, .17, .42], [.17, .17, .42]], .010, 8, st, 'steel'); for (let i = 1; i < 8; i++) M.bar([[-.23 + i * .0575, .20, -.33], [-.155 + i * .039, .17, .42]], .003, 4, st, 'steel');
      M.bar([[-.27, 1.00, -.475], [.27, 1.00, -.475]], .0165, 10, hex('#7e3f39'), 'plastic', true); skin(M, 3, 3, (s, t) => [(s - .5) * .40, .72 + t * .24, -.345 - t * .035], hex('#8a8d8c'), 'plastic');
      for (const [a, o, turn] of [[-.22, -.31, .5], [.22, -.31, -.2], [-.155, .38, 1.1]]) M.at(a, 0, o, turn, m => { m.box(0, .085, 0, .034, .085, .030, .004, DARK, 'steel'); wheel(m, 0, .055, -.022, .055, .026); }); M.bar([[.155, .17, .38], [.155, .10, .38]], .007, 6, hex('#6e4427'), 'iron', true);
      M.at(.05, .515, -.02, .3, m => { sackAt(m, 0, 0, .15, 8); }); M.at(-.10, .512, .20, .9, m => m.box(0, 0, 0, .18, .10, .13, .003, CARD[0], 'card'));
    },
    shards(M) { // a window or a bottle: a heap of crumbs and a few larger pieces, green at the edge
      let s = 7; const r = () => (s = s * 48271 % 2147483647) / 2147483647, G = [hex('#a9bdb6'), hex('#8fa89f'), hex('#c4d0cb')]; for (let i = 0; i < 90; i++) { const g = r() * TAU, e = .52 * r() * (.35 + .65 * r()), q = i < 12 ? .018 + .016 * r() : .006 + .007 * r(); M.at(cos(g) * e * 1.4, .0005, sin(g) * e, r() * 6, m => m.box(0, 0, 0, q * 1.5, q * (i < 12 ? .25 : .7), q, 0, G[i % 3], 'steel')); }
    },
    overfull(M) { // round a can that is full (street.js, bin): bags against it, a box jammed into the hood, cups on top. Its middle is the can's
      sackAt(M, .50, .10, .27, 6); sackAt(M, -.40, .36, .22, 13); sackAt(M, .20, .52, .19, 4); carton(M, -.52, 0, -.12, .34, .26, .28, .5, 2); M.tip('a', .5, .03, .93, .20, m => m.box(0, 0, 0, .31, .30, .045, .004, CARD[1], 'card'));
      for (const [a, o, up, c, lie] of [[.09, -.06, 1.115, '#d8d2c4', 0], [-.10, .03, 1.112, '#b9c4c6', 0], [.44, .55, .035, '#d8d2c4', 1], [-.16, .62, .035, '#9c5a40', 1]]) { const cup = m => m.turn([[.028, 0], [.040, .11], [.042, .112], [.036, .112], [.0, .02]], 14, hex(c), 'card'); lie ? M.tip('o', 1.5, a, up, o, cup) : M.at(a, up, o, 0, cup); }
    },
    sacksFew(M) { sack(M, -.22, .30, .27, 11); sack(M, .24, .38, .21, 6); },
    seat(M) { // two crates and a piece of cardboard: where the kitchen takes its break. A tin for the ends
      crate(M, 0, 0, 0, .05); M.at(0, .235, 0, 0, m => crate(m, 0, 0, 0, -.08)); M.box(0, .511, 0, .36, .012, .36, .003, CARD[1], 'card');
      M.at(.30, 0, .27, 0, m => m.turn([[0, .004], [.055, .004], [.058, .11], [.050, .11], [.048, .04], [0, .04]], 16, hex('#8f3a2c'), 'paint'));
    },
    mattress(M) { // it gives way under its own weight: bowed, one corner folded over, the quilting gone flat
      M.tip('a', -.20, 0, .02, .34, m => m.tip('o', .05, 0, 0, 0, q => {
        const w = 1.36, h = 1.86, c = hex('#bfb9aa'), sag = ([x, y, z]) => {
          const X = x / w * 2, Y = y / h, corner = Math.max(0, X * .8 + Y * 1.6 - 1.75);
          return [x * (1 + .025 * bell((Y - .12) * 6)) - .10 * corner, y - .035 * X * X * Y - .16 * corner * corner, z - .10 * sin(PI * Y) + .05 * Y * Y + .03 * X * (Y - .3) + .30 * corner * corner + .025 * bell((Y - .06) * 9) * Math.sign(z)];
        };
        soft(q, 0, 0, 0, w, h, .20, .055, [10, 14, 1], c, 'cloth', sag);
        skin(q, 34, 44, (s, t) => { // the face: stitched in squares set on their corner
          const x = (s - .5) * (w - .10), y = .05 + t * (h - .10), a = Math.abs(sin((x + y) * PI / .19)), b = Math.abs(sin((x - y) * PI / .19)), rim = Math.min(1, 12 * Math.min(s, 1 - s, t, 1 - t)), p = sag([x, y, .10]); p[2] += .002 + .007 * Math.sqrt(a * b) * rim; return p;
        }, c, 'cloth');
        for (const z of [.085, -.085]) { const P = []; for (let i = 0; i <= 44; i++) { const g = i / 44 * 4, k = g | 0, f = g - k, X = [f, 1, 1 - f, 0][k & 3], Y = [0, f, 1, 1 - f][k & 3]; P.push(sag([(X - .5) * (w - .006), .004 + Y * (h - .008), z])); } P.push(P[0]); q.bar(P, .0095, 6, hex('#8f9499'), 'cloth'); }
      }));
    },
    sofa(M) { // two seats worn into, one cushion askew, and the sign
      const c = WHITE, puff = (k, w, h, d) => ([x, y, z]) => { const X = x / w * 2, Y = y / h * 2 - 1, Z = z / d * 2; return [x + k * X * (1 - Y * Y) * (1 - Z * Z), y + k * Y * (1 - X * X) * (1 - Z * Z) - .035 * bell(X * 1.6) * bell(Z * 1.4) * (Y > 0 ? 1 : 0), z + k * Z * (1 - X * X) * (1 - Y * Y)]; };
      soft(M, 0, .10, .47, 1.62, .24, .80, .03, [6, 2, 3], c, 'cloth', ([x, y, z]) => [x, y - .015 * bell(x * 2.5) * y / .24, z]);
      soft(M, 0, .28, .16, 1.60, .55, .21, .075, [8, 4, 2], c, 'cloth', ([x, y, z]) => [x, y - .03 * bell(x * 2) * y / .55, z + .02 * sin(x * 4) * y]);
      for (const s of [-1, 1]) { soft(M, s * .80, .10, .47, .20, .50, .84, .075, [2, 4, 5], c, 'cloth', ([x, y, z]) => [x + .015 * Math.sign(x) * bell((y - .36) * 7), y - .02 * bell((z - .1) * 5) * y * 2, z]); for (const o of [.12, .82]) M.box(s * .74, 0, o, .06, .10, .06, .01, hex('#4b3626'), 'plank'); }
      soft(M, -.36, .325, .54, .69, .16, .64, .060, [6, 2, 6], c, 'cloth', puff(.022, .69, .16, .64)); M.at(.38, .335, .60, .16, m => m.tip('o', .07, 0, 0, 0, q => soft(q, 0, 0, 0, .69, .16, .64, .060, [6, 2, 6], c, 'cloth', puff(.022, .69, .16, .64))));
      for (const [a, n] of [[-.37, 1], [.36, 2]]) M.tip('a', -.22, a, .47, .30, m => soft(m, 0, 0, 0, .68, .40, .15, .065, [6, 4, 2], c, 'cloth', ([x, y, z]) => [x, y - .03 * bell(x * 4 + n) * y / .4, z + .03 * Math.sign(z) * (1 - (x / .34) ** 2) * sin(PI * y / .4)]));
      M.tip('a', -.30, -.34, .50, .475, m => { const f = ([x, y, z]) => [x, y, z - .10 * x * x + .02 * sin(y * 6)]; soft(m, 0, 0, 0, .40, .43, .006, .002, [5, 4, 1], CARD[1], 'card', f); skin(m, 5, 4, (s, t) => { const p = f([(s - .5) * .39, .005 + t * .42, .003]); p[2] += .0012; return p; }, (s, t) => [Math.round(s * 255), Math.round(t * 255), 12], 'print'); });
    },
    officechair(M) { // the gas spring gave up; one castor is gone, so it leans
      M.tip('o', .06, 0, 0, .40, m => { for (let i = 0; i < 5; i++) m.at(0, 0, 0, i / 5 * TAU + .3, q => { q.bar([[0, .11, .03], [0, .075, .30]], [.026, .016], 8, BLACK, 'plastic', true); if (i !== 1) { wheel(q, -.016, .03, .30, .03, .018); wheel(q, .016, .03, .30, .03, .018); } }); m.turn([[.03, .10], [.03, .22], [.018, .23], [.018, .34]], 12, STEEL, 'steel');
        m.box(0, .33, 0, .20, .045, .24, .012, BLACK, 'plastic'); soft(m, 0, .37, .01, .50, .085, .48, .036, [6, 1, 6], WHITE, 'cloth', ([x, y, z]) => [x, y - .035 * Math.max(0, z * 4 - .45) ** 2 - .016 * bell(x * 7) * bell((z + .03) * 6) * y / .085 + .010 * (x * 4) ** 2, z]); m.tip('a', -.16, 0, .42, -.23, q => { soft(q, 0, .10, 0, .46, .56, .07, .03, [6, 8, 1], WHITE, 'cloth', ([x, y, z]) => { const Y = y / .56; return [x * (1 - .10 * Y * Y), y, z + .05 * (x * 4) ** 2 * .5 + .035 * sin(PI * Y * 1.1) - .012 * bell(x * 6) * bell((Y - .4) * 3)]; }); q.box(0, -.04, -.03, .07, .22, .02, .005, BLACK, 'plastic'); }); for (const s of [-1, 1]) { m.bar([[s * .24, .38, .02], [s * .30, .42, .02], [s * .30, .57, .0]], .013, 7, BLACK, 'plastic'); if (s > 0) m.box(s * .30, .56, .02, .06, .03, .25, .012, BLACK, 'plastic'); } ball(m, .10, .12, .035, hex('#c9b46a'), 3, 'plastic'); });
    },
    mopbucket(M) { // yellow bucket with its wringer, mop in it, broom against the wall, two pails
      const y = hex('#a48644'); soft(M, 0, .08, .42, .42, .30, .32, .045, [4, 3, 4], y, 'plastic', ([x, p, z]) => { const k = .80 + .20 * p / .30; return [x * k, p, z * (.76 + .24 * p / .30)]; }); soft(M, 0, .365, .42, .455, .022, .355, .010, [3, 1, 3], y, 'plastic');
      skin(M, 3, 3, (s, t) => [(s - .5) * .38, .3885, .42 + (.5 - t) * .28], hex('#2a2a26'), 'bag');
      for (const a of [-.15, .15]) for (const o of [.32, .52]) wheel(M, a, .04, o, .04, .025); soft(M, 0, .36, .33, .33, .15, .13, .020, [3, 2, 1], mul(y, .85), 'plastic', ([x, p, z]) => [x, p, z * (.7 + .5 * p / .15)]); M.bar([[.15, .47, .33], [.19, .56, .36], [.19, .66, .41]], .009, 7, STEEL, 'steel', true); M.tip('a', -.32, .05, .20, .46, m => { m.bar([[0, 0, 0], [0, 1.28, 0]], .012, 8, PINE[0], 'plank', true); m.turn([[.07, -.06], [.085, .02], [.05, .10], [.02, .13]], 12, hex('#b9b3a4'), 'cloth'); });
      M.tip('a', -.13, -.42, 0, .20, m => { m.bar([[0, .10, 0], [0, 1.36, 0]], .011, 8, hex('#3f6d9a'), 'plastic', true); m.taper(0, 0, 0, .32, .07, .26, .04, .11, hex('#2f3234'), 'cloth'); });
      for (const [a, o, c] of [[.46, .30, '#d9d7cf'], [.60, .56, '#a85a38']]) { M.turn([[.0, .006], [.125, .006], [.148, .36], [.154, .362], [.154, .378], [.142, .378], [.120, .02]], 20, hex(c), 'plastic', { a, o }); const P = []; for (let i = 0; i <= 14; i++) { const g = i / 14 * PI; P.push([a - cos(g) * .152, .352 - .150 * sin(g), o + .155 * sin(g) + .004]); } M.bar(P, P.map(() => .0028), 5, STEEL, 'steel'); }
    },
    oiltank(M) { // old frying oil, collected on Tuesdays: a locked steel box on feet, run over many times
      const c = hex('#50534d'); for (const a of [-.42, .42]) for (const o of [.12, .62]) M.box(a, 0, o, .08, .10, .08, .004, c, 'paint'); soft(M, 0, .09, .38, 1.04, .82, .64, .02, [8, 6, 2], c, 'paint', ([x, y, z]) => [x, y, z - (z > .2 ? .022 * bell((x - .26) * 4) * bell((y - .30) * 5) + .012 * bell((x + .3) * 5) * bell((y - .16) * 6) : 0)]); M.tip('a', .10, 0, .92, .06, m => { m.box(0, 0, .33, 1.08, .035, .70, .010, mul(c, 1.1), 'paint'); m.box(0, .03, .36, .46, .03, .40, .008, mul(c, .8), 'paint'); }); M.bar([[-.12, .72, .705], [-.12, .72, .75], [.12, .72, .75], [.12, .72, .705]], .010, 7, STEEL, 'steel'); M.print(-.24, .42, .7035, .22, .22, 13);
      for (const [a, long, w] of [[-.33, .20, .020], [-.17, .52, .034], [-.11, .30, .016], [.06, .66, .042], [.13, .24, .020], [.30, .42, .026]]) skin(M, 2, 12, (s, t) => { // what ran over, ran where it wanted: wide at the rim, thin on the way, a drop at the end
        const d = (1 - t) * long, k = w * (.42 + .9 * bell(d * 14) + .35 * bell((d - long) * 26)) * (t < .02 ? .3 : 1); return [a + .010 * sin(d * 19 + a * 40) + (s - .5) * k * 2, .905 - d, .7008 + .0035 * (1 - (2 * s - 1) ** 2)];
      }, hex('#1a150e'), 'bag');
    },
    bikewreck(M) { // still locked, but only what the lock held is left: frame, fork, a bent back wheel
      const r = (a, u, R, bend) => { const P = []; for (let i = 0; i <= 40; i++) { const g = i / 40 * TAU; P.push([a + cos(g) * R, Math.max(.02, u + sin(g) * R), .30 + bend * sin(g * 2 + .7)]); } M.bar(P, .017, 7, RUBBER, 'plastic'); M.bar(P.map(p => [a + (p[0] - a) * .92, u + (p[1] - u) * .92, p[2]]), .007, 5, STEEL, 'steel'); for (let i = 0; i < 20; i++) if (i % 5) { const q = P[i * 2]; M.bar([[a, u, .30], [a + (q[0] - a) * .92, u + (q[1] - u) * .92, q[2]]], .0014, 3, STEEL, 'steel'); } };
      const T = (a, b, w = .018, c = WHITE, k = 'tint') => M.bar([[a[0], a[1], .30], [b[0], b[1], .30]], w, 9, c, k, true); r(-.52, .33, .32, .07); T([-.10, .29], [-.17, .84]); T([-.16, .79], [.36, .82]); T([-.10, .29], [.385, .72], .021); T([.335, .89], [.40, .68], .020); T([-.10, .29], [-.52, .33], .010); T([-.165, .80], [-.52, .33], .009); for (const s of [-1, 1]) M.bar([[.40, .69, .30 + s * .035], [.47, .46, .30 + s * .045], [.52, .30, .30 + s * .045]], .010, 7, WHITE, 'tint', true);
      M.bar([[.34, .93, .02], [.36, .95, .16], [.37, .94, .30], [.36, .95, .44], [.33, .90, .55]], .012, 8, BLACK, 'plastic', true); T([.335, .89], [.35, .95], .014, BLACK, 'plastic'); M.bar([[-.10, .29, .24], [-.10, .29, .36]], .055, 14, DARK, 'iron', true); M.bar([[-.10, .30, .38], [.03, .18, .38]], .010, 6, STEEL, 'steel', true); M.bar([[-.24, .46, .22], [-.24, .46, .42], [-.36, .52, .42], [-.36, .52, .22], [-.24, .46, .22]], .009, 7, BLACK, 'plastic');
    },
    ewaste(M) { // a set nobody wants, a printer nobody understood
      soft(M, -.22, 0, .36, .56, .46, .34, .022, [3, 3, 3], hex('#34363a'), 'plastic', ([x, y, z]) => [x * (z < 0 ? 1 + z * .9 : 1), y * (z < 0 ? 1 + z * .7 : 1), z]); skin(M, 8, 7, (s, t) => { const x = (s - .5) * 2, y = (t - .5) * 2; return [-.22 + x * .222, .255 + y * .160, .536 + .018 * (1 - x * x) * (1 - y * y)]; }, hex('#3a4442'), 'screen'); // dead glass is grey-green and bulges
      M.box(-.22, .015, .54, .44, .03, .008, .004, hex('#4b4e50'), 'plastic');
      M.bar([[-.22, .1, .08], [-.05, .01, .12], [.2, .008, .72], [.05, .008, .82], [-.2, .008, .70]], .005, 5, BLACK, 'plastic');
      M.at(.36, 0, .36, -.35, m => { m.box(0, 0, 0, .46, .20, .38, .03, hex('#c9c6bb'), 'plastic'); m.box(0, .19, -.04, .42, .035, .28, .014, hex('#b1aea4'), 'plastic'); m.box(0, .06, .19, .34, .03, .02, .004, BLACK, 'plastic'); });
    },
    shelf: L => L.at(-.10, 0, 0, 0, M => { // a bookcase that did not fit, one board has given way and leans beside it. Its back is hardboard and has come off at the top
      const W = PINE[2]; for (const a of [-.42, .42]) M.box(a, 0, .16, .02, 1.16, .28, .002, W, 'plank'); M.box(0, .02, .025, .82, 1.12, .006, .001, PINE[1], 'plank');
      for (const u of [.05, .42, 1.14]) M.box(0, u, .16, .82, .02, .28, .002, W, 'plank'); M.tip('o', .20, .60, 0, .17, m => soft(m, 0, 0, 0, .02, .78, .27, .003, [1, 4, 1], mul(W, .9), 'plank', ([x, y, z]) => [x - .02 * sin(PI * y / .78), y, z]));
      for (const [a, h, c] of [[-.34, .24, '#8a3b30'], [-.30, .22, '#2f4a63'], [-.262, .26, '#c9bd9c'], [-.22, .21, '#3f5b46']]) M.box(a, .44, .17, .034, h, .17, .002, hex(c), 'card'); carton(M, .16, .07, .17, .34, .20, .22, .06, 1);
    }),
    lampset(M) { // a standing lamp and a drawer without its chest
      M.at(-.22, 0, .22, 0, m => {
        m.turn([[0, .02], [.13, .02], [.14, 0]], 18, DARK, 'plastic'); m.bar([[0, .02, 0], [0, 1.28, 0]], .011, 8, GREY, 'steel');
        m.turn([[.17, 1.16], [.10, 1.42]], 18, hex('#cfc4a4'), 'paint'); m.turn([[.098, 1.418], [.168, 1.162]], 18, hex('#b9ae90'), 'paint');
      });
      M.at(.18, 0, .42, .3, m => {
        for (const [a, o, w, d] of [[0, .20, .52, .02], [0, -.20, .52, .02], [-.25, 0, .02, .40], [.25, 0, .02, .40]]) m.box(a, 0, o, w, .15, d, .003, PINE[0], 'plank');
        m.box(0, .012, 0, .50, .01, .40, .002, PINE[1], 'plank'); m.box(0, .06, .222, .10, .02, .02, .006, STEEL, 'steel'); m.box(-.12, .022, -.04, .16, .05, .22, .004, hex('#7b3a34'), 'card');
      });
    },
    cone(M) { const d = hex('#d1531f'), w = hex('#d6d3c9'); M.box(0, 0, 0, .37, .035, .37, .012, hex('#26282a'), 'plastic'); for (const [a, b, c] of [[.03, .33, d], [.33, .46, w], [.46, .54, d], [.54, .62, w], [.62, .72, d]]) M.turn([[.137 - .155 * a, a], [.137 - .155 * b, b]], 22, c, 'plastic'); M.turn([[.026, .72], [.020, .725], [.018, .70]], 16, d, 'plastic'); },
    barricade(M) { // two boards on folding legs, a lamp that has stopped blinking
      for (const u of [.70, .30]) for (const side of [-1, 1]) {
        const o = side * (.012 + (.98 - u) * .21), W = .6, H = .20; M.box(0, u, o, W * 2, H, .020, .003, hex('#cfccc2'), 'paint');
        for (let i = -1; i < 7; i += 2) { // slanted stripes, cut off where the board ends
          const line = x => clamp(x, -W, W), a = -W + i * .2, P = []; // along the lower edge from a to a + .2, along the upper one .2 further
          for (const [x, y] of [[a, 0], [a + .2, 0], [a + .4, H], [a + .2, H]]) P.push([x, y]); const cut = P.map(([x, y]) => [x, y]);
          const inside = []; for (let k = 0; k < 4; k++) { const p = cut[k], q = cut[(k + 1) % 4]; if (Math.abs(p[0]) <= W) inside.push(p); for (const e of [-W, W]) if ((p[0] - e) * (q[0] - e) < 0) inside.push([line(e), p[1] + (q[1] - p[1]) * (e - p[0]) / (q[0] - p[0])]); }
          if (inside.length > 2) M.face(inside.map(([x, y]) => [x * side, u + y, o + side * .0112]), hex('#c4532a'), 'paint');
        }
      } for (const s of [-1, 1]) for (const k of [-1, 1]) M.bar([[s * .5, 0, k * .24], [s * .5, 1.02, k * .02]], .019, 7, hex('#c9c8c0'), 'galv', true);
      M.box(.5, 1.0, 0, .12, .10, .06, .015, hex('#d9a21f'), 'plastic'); M.at(.5, 1.10, 0, 0, m => { m.bar([[0, .075, -.035], [0, .075, .035]], .075, 18, hex('#d98a1c'), 'screen', true); }); soft(M, -.35, 0, 0, .30, .115, .52, .045, [4, 2, 6], hex('#857554'), 'cloth', ([x, y, z]) => [x * (1 + .10 * sin(z * 9)), y * (1 - .35 * bell(z * 5) - .25 * Math.abs(z) * 3.6 * .5), z + .015 * sin(x * 20)]);
    },
    paintjob(M) { // step ladder, dust sheet, tins: somebody is painting, or went for lunch
      for (const [o, s] of [[.62, -1], [1.30, 1]]) for (const a of [-1, 1]) M.bar([[a * .24, 0, o], [a * .16, 1.72, .96 + s * -.03]], .018, 12, hex('#a9acac'), 'galv', true); for (let i = 1; i < 6; i++) M.box(0, i * .29, 1.30 - i * .058, .44 - i * .024, .025, .08, .004, hex('#c9cccb'), 'steel'); M.box(0, 1.70, .96, .36, .03, .20, .008, hex('#c8572a'), 'plastic');
      skin(M, 34, 26, (s, t) => { // the dust sheet lies on the ground, in long folds from being spread by hand
        const x = (s - .5) * 1.5, z = (.5 - t) * 1.15, rim = Math.min(1, 9 * Math.min(s, 1 - s, t, 1 - t)), fold = Math.abs(sin(x * 5.2 + z * 3.1 + .8 * sin(z * 4))) ** 14 * .020 + Math.abs(sin(x * 2.3 - z * 6.4 + 1.1)) ** 22 * .017;
        return [x - .06 + .05 * sin(z * 5 + 1), .006 + fold * (.25 + .75 * rim), z + .86 + .05 * sin(x * 4)];
      }, hex('#8e8879'), 'cloth'); for (const [a, o, c] of [[.55, .60, '#7f97a0'], [.72, .86, '#d8d3c4']]) { M.turn([[0, .004], [.085, .004], [.085, .185], [.09, .19], [.075, .19], [.072, .15], [0, .15]], 20, hex(c), 'paint', { a, o }); M.turn([[.0862, .05], [.0862, .15]], 20, hex('#e4e0d4'), 'card', { a, o }); } M.at(.42, 0, .92, .5, m => { m.box(0, 0, 0, .27, .05, .36, .01, BLACK, 'plastic'); m.bar([[-.1, .07, .1], [.12, .07, .1]], .028, 10, hex('#7f97a0'), 'cloth', true); });
    },
    planter(M) { // knocked over last week, half its soil on the pavement
      M.tip('o', 1.35, .30, .20, .42, m => { m.turn([[0, .01], [.15, .01], [.20, .36], [.215, .365], [.215, .40], [.19, .40], [.18, .34]], 24, hex('#86593f'), 'plastic'); m.turn([[.18, .335], [0, .33]], 16, hex('#2c2018'), 'iron'); for (let i = 0; i < 9; i++) { const g = i * .7; m.bar([[0, .33, 0], [cos(g) * .10, .50 + .02 * (i % 3), sin(g) * .10], [cos(g) * .24, .52 + .06 * (i % 2), sin(g) * .24]], [.006, .004, .002], 4, hex(i % 3 ? '#6c6a3a' : '#7f8a4a'), 'plastic'); } });
      const soil = (x, z) => { // a heap that slid out: steep where it left the pot, thin and ragged at its rim
        const g = Math.atan2(z, x), far = Math.hypot(x / .30, z / .25) + .16 * sin(3 * g + 1) + .10 * sin(7 * g) + .06 * sin(13 * g + 2) + .05 * sin(x * 130) * sin(z * 117); const k = clamp(1 - far, 0, 1); return .062 * k * k * (3 - 2 * k) * (.8 + .3 * sin(x * 19 + 1) * sin(z * 23)) + .006 * sin(x * 61 + 2) * sin(z * 57) * clamp(1.2 - far, 0, 1) + clamp((1.04 - far) * .05, -.012, .004);
      };
      const from = M.i.length; skin(M, 46, 34, (s, t) => { const x = (s - .5) * .74, z = (.5 - t) * .62; return [x - .22, soil(x, z), z + .42]; }, hex('#3b3129'), 'cloth');
      const kept = []; for (let k = from; k < M.i.length; k += 3) if ([0, 1, 2].some(q => M.p[M.i[k + q] * 3 + 1] > -.004)) kept.push(M.i[k], M.i[k + 1], M.i[k + 2]); M.i.length = from; M.i.push(...kept); // what lies under the pavement is left out
      for (let i = 0; i < 14; i++) { const g = i * 2.4, r = .30 + .11 * Math.abs(sin(i * 5.1)), k = .006 + .010 * Math.abs(sin(i * 3.7)); soft(M, cos(g) * r - .22, -.002, sin(g) * r * .85 + .42, k * 2.2, k * 1.3, k * 1.8, k * .6, [1, 1, 1], hex('#352b24'), 'cloth'); }
    },
    scaffold(M) { // one bay, 2.1 m wide, 1.05 deep, two lifts of 2 m: frames, braces, planks above the heads of the people, netting
      const t = hex('#8f9597'), P = (a, b, r = .021) => M.bar([a, b], r, 8, t, 'galv', true); for (const a of [-1.05]) for (const o of [.18, 1.23]) { M.box(a, 0, o, .15, .035, .15, .004, PINE[1], 'plank'); M.box(a, .035, o, .12, .01, .12, .002, t, 'galv'); P([a, .04, o], [a, 4.55, o]); } for (const u of [2.18, 4.18]) { P([-1.05, u, .18], [-1.05, u, 1.23]); for (const o of [.18, 1.23]) P([-1.05, u, o], [1.05, u, o]); for (let i = 0; i < 4; i++) M.box(0, u + .022, .30 + i * .262, 2.16, .042, .245, .005, PINE[i % 3], 'plank'); }
      P([-1.05, 2.25, 1.23], [1.05, 4.10, 1.23], .014); P([-1.05, .30, .18], [1.05, 2.10, .18], .014); P([-1.05, 3.1, 1.23], [1.05, 3.1, 1.23], .017); P([-1.05, 3.65, 1.23], [1.05, 3.65, 1.23], .017); for (const u of [.1, 2.0]) M.turn([[.030, u + 2], [.030, u + 2.14]], 10, mul(t, .8), 'galv', { a: -1.05, o: 1.23 });
    },
    pail(M) { // suds, a sponge over the rim, the long pole beside it
      M.turn([[.0, .006], [.125, .006], [.148, .30], [.154, .302], [.154, .318], [.142, .318], [.132, .24], [0, .24]], 22, hex('#2f64a0'), 'plastic'); M.turn([[.13, .245], [.10, .268], [.05, .262], [0, .274]], 16, hex('#e8eaea'), 'plastic'); M.bar([[-.15, .29, 0], [-.12, .18, .11], [0, .14, .165], [.12, .18, .11], [.15, .29, 0]], .003, 5, STEEL, 'steel');
      M.box(.14, .30, .02, .10, .05, .07, .015, hex('#d8b13a'), 'cloth'); M.bar([[-.75, .012, .22], [.65, .012, .30]], .012, 8, STEEL, 'steel', true); M.box(.68, .004, .30, .05, .02, .34, .006, BLACK, 'plastic');
    },
    pump(M) { // the hose, the nozzle and the screens on a plain fuel pump; its body is in buildings.js
      for (const s of [-1, 1]) { M.at(0, 0, 0, s > 0 ? 0 : PI, m => { m.print(-.22, 1.24, .315, .34, .30, 9); m.box(-.22, 1.20, .312, .42, .40, .01, .01, BLACK, 'screen'); m.box(.26, .82, .33, .16, .30, .06, .02, DARK, 'plastic'); m.bar([[.26, 1.02, .37], [.26, .90, .40], [.24, .80, .46]], [.026, .020, .012], 9, hex('#1d5f3a'), 'plastic', true); m.bar([[.27, 1.06, .38], [.36, .70, .46], [.40, .28, .48], [.30, .16, .46], [.14, .34, .42], [.10, .90, .36], [.12, 1.52, .32]], .013, 8, RUBBER, 'plastic'); m.box(-.22, .62, .312, .30, .20, .012, .006, hex('#c9c6bb'), 'plastic'); }); }
    },
    squeegee(M) { // at the end of the island: a tub of grey water, the squeegee, paper towels
      M.taper(0, .55, 0, .20, .20, .26, .26, .26, hex('#27508c'), 'plastic'); M.bar([[0, 0, 0], [0, .56, 0]], .035, 10, GREY, 'steel'); M.box(0, 0, 0, .30, .03, .30, .008, DARK, 'plastic'); M.tip('o', .22, .04, .62, .02, m => { m.bar([[0, 0, 0], [0, .52, 0]], .010, 7, BLACK, 'plastic', true); m.box(0, .50, 0, .22, .05, .03, .008, hex('#c8a22c'), 'plastic'); }); M.box(0, .95, -.10, .28, .26, .14, .03, hex('#d6d4cb'), 'plastic'); M.bar([[0, .56, -.10], [0, 1.0, -.10]], .018, 8, GREY, 'steel'); flat(M, 0, .02, 0, .06, hex('#eceae2'), 3);
    },
  });
}

// ====================================================================== where they stand
{
  const { sin, cos, abs, min, max, floor, hypot, ceil, atan2, round } = Math;
  // A plain shape for the distance and the shadow, well inside the real one: it may taper and lean as that does.
  // At the foot and at the top: [width, height, depth, how far its middle is from the wall]. at(a, o): a place, y: the ground
  Clutter.plain = (kit, at, y, [w0, y0, d0, o0], [w1, y1, d1, o1], c) => {
    const [x, z] = at(0, 0), B = kit.buf('plain', x, z);
    const P = (i, k, t) => { const p = at(i * (t ? w1 : w0) / 2, (t ? o1 : o0) + k * (t ? d1 : d0) / 2); return [p[0], y + (t ? y1 : y0), p[1]]; };
    for (const [i, k, m, n] of [[-1, 1, 1, 1], [1, 1, 1, -1], [1, -1, -1, -1], [-1, -1, -1, 1]]) B.quad(P(i, k, 0), P(m, n, 0), P(m, n, 1), P(i, k, 1), kit.shade(c, .85));
    B.quad(P(-1, 1, 1), P(1, 1, 1), P(1, -1, 1), P(-1, -1, 1), kit.shade(c, 1.08));
  };
  const SOFT = /^(sacks|sacksFew|cartons|cardboard|mattress|crates|planter)$/; // no two of these are quite the same size
  Clutter.CART = [[.34, .06, .38, -.03], [.48, .92, .58, 0]];
  // each thing: w along the wall, d out from it (what must be free), o where its middle goes if it does not have the wall at its back, box: its plain shape, foot and top, c its colour
  const THING = {
    cart: { w: .70, d: .90, o: .47, box: Clutter.CART, c: 'tint' }, cartFull: { w: .72, d: .92, o: .47, box: Clutter.CART, c: 'tint' },
    dumpster: { w: 2.1, d: 1.2, box: [[1.76, .20, .86, .53], [1.76, .60, .84, .53]], c: 'tint' }, pallets: { w: 1.35, d: 1.15, box: [[1.02, .03, .80, .58], [1.02, .52, .80, .58]], c: [66, 57, 46] }, palletLean: { w: 1.15, d: .58 }, crates: { w: .9, d: .5 },
    cardboard: { w: 1.75, d: .75, box: [[.56, .03, .04, .13], [.56, .62, .03, 0]], c: [138, 115, 86] }, cartons: { w: 1.3, d: .58, box: [[.44, .02, .32, .28], [.44, .37, .32, .28]], c: [140, 118, 90] }, sacks: { w: 1.55, d: 1.0, box: [[.30, .05, .14, .36], [.30, .28, .14, .36]], c: [26, 27, 29] }, sacksFew: { w: 1.0, d: .75 },
    mattress: { w: 1.55, d: .62, box: [[1.02, .14, .08, .265], [1.02, 1.56, .06, -.02]], c: [205, 200, 188] }, armchair: { w: 1.05, d: .98, box: [[.88, .13, .72, .46], [.80, .40, .68, .44]], c: 'tint' }, fridge: { w: 1.95, d: .95, box: [[.55, .05, .26, .22], [.55, 1.58, .26, .22]], c: [96, 98, 94] }, trolley: { w: .72, d: 1.10, o: .56 }, sofa: { w: 1.9, d: 1.0, box: [[1.50, .13, .62, .46], [1.50, .32, .62, .46]], c: 'tint' }, seat: { w: .55, d: .75, o: .30, size: [.9, .9] }, officechair: { w: .75, d: .8 }, mopbucket: { w: 1.35, d: .72 }, oiltank: { w: 1.15, d: .8, box: [[.96, .13, .56, .38], [.96, .86, .56, .38]], c: [70, 74, 70] },
    ewaste: { w: 1.25, d: .72 }, lampset: { w: 1.0, d: .75 }, shelf: { w: .95, d: .45, box: [[.60, .03, .01, .012], [.60, 1.10, .01, .012]], c: [150, 128, 98] }, paintjob: { w: 1.5, d: 1.45 }, planter: { w: 1.1, d: .8 },
  };
  // where each thing meets the ground, or how close it comes, for the contact shade (shade.js): [along, out, half width, half depth, clear height below (0: it stands), height].
  // A little inside the real edge; frame of the model, with its wall at 0 or, where T.o is given, its middle
  const BIN = [[0, -.02, .20, .25, 0, .9]];
  const FOOT = {
    cart: BIN, cartFull: BIN, dumpster: [[0, .55, .90, .47, .15, 0]], pallets: [[0, .58, .57, .47, 0, .6]], palletLean: [[0, .44, .56, .05, 0, .6]], crates: [[-.20, .20, .155, .155, 0, .8], [.22, .24, .155, .155, 0, .27]],
    cardboard: [[0, .32, .44, .08, 0, .7], [.74, .40, .27, .19, 0, .35]], cartons: [[0, .28, .23, .19, 0, .8], [.48, .30, .17, .16, 0, .5], [-.46, .34, .15, .15, 0, .44]],
    sacks: [[-.36, .34, .20, .20, 0, .4], [.20, .32, .23, .22, 0, .4], [-.08, .74, .17, .17, 0, .3], [.62, .52, .15, .15, 0, .3]], sacksFew: [[-.22, .30, .18, .18, 0, .4], [.24, .38, .14, .14, 0, .3]],
    mattress: [[0, .34, .62, .08, 0, .9]], sofa: [[0, .47, .80, .38, .10, 0]], armchair: [[0, .46, .42, .38, .10, 0]], fridge: [[0, .36, .28, .27, 0, 1.6], [.64, .30, .28, .06, 0, .9]], trolley: [[0, 0, .20, .36, .15, 0]], officechair: [[0, .40, .22, .21, .33, 0], [0, .40, .06, .06, 0, .3]], seat: [[0, 0, .14, .14, 0, .45]],
    mopbucket: [[0, .42, .16, .12, .08, 0], [.46, .30, .10, .10, 0, .37], [.60, .56, .10, .10, 0, .37]], oiltank: [[0, .38, .49, .29, .09, 0]], ewaste: [[-.22, .36, .25, .14, 0, .4], [.36, .36, .19, .15, 0, .2]],
    shelf: [[-.10, .16, .41, .12, 0, .8]], lampset: [[-.22, .22, .10, .10, 0, .03], [.18, .42, .23, .17, 0, .15]], paintjob: [[.55, .60, .07, .07, 0, .18], [.72, .86, .07, .07, 0, .18]], planter: [[.13, .42, .14, .11, 0, .28]],
  };
  const CART = [[38, 74, 122], [48, 92, 60], [50, 52, 55]], STEELS = [[52, 92, 66], [44, 74, 110], [96, 74, 52], [70, 76, 78]], CLOTH = [[98, 90, 90], [90, 98, 86], [122, 102, 80], [84, 90, 102], [106, 68, 60]], COOK = [12], LOADERS = [8, 14, 11, 10, 4], CRATES = [[62, 82, 114], [128, 60, 50], [62, 63, 66], [150, 126, 66]];
  // what happened here. The first thing is always there, of the others two or three, by chance and in any order; MOST: no more groups of a kind than this
  const GROUP = {
    kitchen: ['cart', 'cartFull', 'oiltank', 'crates', 'mopbucket', 'cart'], bakery: ['cart', 'crates', 'cardboard', 'sacksFew', 'mopbucket'],
    warehouse: ['pallets', 'palletLean', 'cardboard', 'crates', 'cartons'], pause: ['seat', 'crates'], bulk: ['dumpster', 'sacks', 'cardboard', 'sacksFew', 'palletLean'],
    works: ['paintjob', 'palletLean', 'cartons', 'crates', 'cardboard', 'mopbucket'], parcels: ['cartons', 'cardboard', 'cartons'], carts: ['cart', 'cartFull', 'cart', 'crates'],
  }, MOST = { works: 6, pause: 7, carts: 32 };
  // What people dump is not made up: it stands where somebody reported it (reports.js). By kind of report: what stands there after one report, and what is added with the second, the fourth
  const DUMPED = { couch: [['sofa'], ['officechair'], ['shelf']], mattress: [['mattress'], ['shelf'], ['lampset']], fridge: [['fridge'], ['cardboard']], tv: [['ewaste'], ['cartons']], cart: [['trolley'], ['sacksFew']], bags: [['sacksFew'], ['cartons'], ['sacks']] };
  Clutter.save = () => ({ told: Clutter.told, spots: Clutter.spots, stats: Clutter.stats, vents: Clutter.vents }); Clutter.load = o => { Object.assign(Clutter, o); }; // handing over from the other processor, see City.save

  Clutter.build = function* (d, kit) {
    const { box, cyl, buf, addPost, shade } = kit, spots = Clutter.spots = [], vents = Clutter.vents = [], stat = Clutter.stats = {}, [X0, X1, Z0, Z1] = d.play, inPlay = (x, z) => x > X0 + 4 && x < X1 - 4 && z > Z0 + 4 && z < Z1 - 4;
    let seed = 271, cart = 0; const r = () => (seed = seed * 48271 % 2147483647) / 2147483647, rr = (a, b) => a + r() * (b - a), pick = l => l[floor(r() * l.length)], add = (k, n = 1) => { stat[k] = (stat[k] || 0) + n; };
    const trees = d.trees.map(t => [t[0] / 100, t[1] / 100]), cross = (d.x || []).map(q => q.map(v => v / 100)), shops = City.shops || [], doors = Buildings.doors || [], ramps = Street.ramps || [], spot = (x, z) => (floor(x) + 4096) * 8192 + floor(z), planted = new Set((Plants.beds || []).map(b => spot(b[0], b[1]))), food = shops.filter(s => /^(cafe|restaurant|bar|market)$/.test(s.kind) && !s.status); delete Plants.beds;
    // a place at a wall: u along it, o out from it
    const frame = (F, u, out = 0) => { const [x, , z] = F.put(u, 0, out), P = (a, o) => [x + F.tx * a + F.nx * o, z + F.tz * a + F.nz * o]; return Object.assign(P, { x, z, nx: F.nx, nz: F.nz, tx: F.tx, tz: F.tz, yaw: atan2(F.nx, F.nz) }); };
    const local = (P, x, z) => [(x - P.x) * P.tx + (z - P.z) * P.tz, (x - P.x) * P.nx + (z - P.z) * P.nz];
    // is a strip w wide and deep out from the wall free, and does a way of 1.3 m stay beside it?
    const close2 = (q, P) => { const [a, o] = local(P, q.x, q.z); return abs(a) < q.w / 2 + 2.5 && abs(o) < 2; }; // a break is taken at the back, not before the guests
    // lists of places by squares of 16 m: does f say yes to one within r of (x, z)? It is asked for more than that, never for less
    const squares = (L, at) => { const m = new Map(); for (const q of L) { const [x, z] = at(q), k = spot(x / 16, z / 16); m.has(k) ? m.get(k).push(q) : m.set(k, [q]); } return (x, z, r, f) => { for (let i = floor((x - r) / 16), i1 = floor((x + r) / 16); i <= i1; i++) for (let j = floor((z - r) / 16), j1 = floor((z + r) / 16); j <= j1; j++) { const l = m.get(spot(i, j)); if (l) for (const q of l) if (f(q)) return true; } return false; }; }, own = q => [q.x, q.z];
    const byTree = squares(trees, t => t), byRamp = squares(ramps, own), byCross = squares(cross.flatMap(q => [[q[0], q[1]], [q[2], q[3]]]), q => q), byShop = squares(shops, own), byDoor = squares(doors, own);
    const WAY = 1.3, free = (P, w, deep, way = WAY) => {
      for (const a of [-w / 2, 0, w / 2]) for (const o of [.12, deep / 2, deep]) { const [x, z] = P(a, o); if (City.surf(x, z) !== 1 || !City.kerbed(x, z) || Street.inBld(x, z)) return false; }
      const y = City.ground(...P(0, deep / 2)); for (const a of [-w / 2, w / 2]) if (abs(City.ground(...P(a, deep / 2)) - y) > .10 * w / 2 + .02) return false;
      for (let a = -w / 2 - .4; a <= w / 2 + .4; a += .4) for (let o = .3; o <= deep + way; o += .25) { const [x, z] = P(a, o); if (City.surf(x, z) === 0 || Street.inBld(x, z) || planted.has(spot(x, z))) return false; }
      const far = w / 2 + deep + 5, close = (x, z, m, front) => { if (abs(x - P.x) > far || abs(z - P.z) > far) return false; const [a, o] = local(P, x, z); return abs(a) < w / 2 + m && o > -.6 && o < deep + front; }; let ok = true;
      City.nearPosts(P.x, P.z, p => { if (close(p[0], p[1], p[2] + .15, p[2] + 1.05)) ok = false; });
      City.near(P.x + P.nx * 1.2, P.z + P.nz * 1.2, ([a, b, c, e]) => { for (const t of [0, .25, .5, .75, 1]) { const [u, o] = local(P, a + (c - a) * t, b + (e - b) * t); if (o > .15 && o < deep + 1 && abs(u) < w / 2 + .05) ok = false; } });
      return ok && !byTree(P.x, P.z, far, t => close(t[0], t[1], .55, 1.2)) && !byRamp(P.x, P.z, far, q => close(q.x, q.z, 1.6, 1.9)) && !byCross(P.x, P.z, far, q => close(q[0], q[1], 2, 2.6)) && !byShop(P.x, P.z, far, s => close(s.x, s.z, max(.9, min(1.4, s.w / 2)), .4) && s.nx * P.nx + s.nz * P.nz > .8)
        && !byDoor(P.x, P.z, far, q => close(q.x, q.z, q.w / 2 + .12, .4) && q.nx * P.nx + q.nz * P.nz > .8) && !(Life.scenes || []).some(S => S.parts.some(p => close(p.x, p.z, .5, .5)));
    };
    const stand = (P, kind, a, o, turn, tint, size) => { const [x, z] = P(a, o); City.stand(kind, x, City.ground(x, z), z, P.yaw + turn, tint, size); add(kind); };
    // one thing, its plain shape, its shade, its posts
    const thing = (P, kind, a) => {
      const T = THING[kind], o = T.o || .05, paint = /^cart/.test(kind) ? CART[cart++ % 3] : kind === 'dumpster' ? pick(STEELS) : kind === 'sofa' || kind === 'armchair' || kind === 'officechair' ? pick(CLOTH) : kind === 'crates' || kind === 'seat' ? pick(CRATES) : [128, 128, 128], way = T.o ? rr(-1, 1) : 0, turn = .09 * way + .38 * way ** 5, [x, z] = P(a, o), y = City.ground(x, z); // most stand fairly straight, now and then one was just let go of
      const age = hash(x * 3.1 + z), grey = paint[0] * .3 + paint[1] * .55 + paint[2] * .15, tint = paint.map(v => round((v + (grey * 1.12 + 8 - v) * .38 * age) * (.86 + .26 * hash(z * 2.3 - x)))); // no two bleached alike
      City.stand(kind, x, y, z, P.yaw + turn, tint, T.size || (SOFT.test(kind) ? [.95 + .12 * hash(x - z), .93 + .13 * hash(x + z * 1.7)] : undefined)); add(kind);
      if (T.box) { const c = cos(turn), n = sin(turn); Clutter.plain(kit, (i, k) => T.o ? P(a + i * c + k * n, o - i * n + k * c) : P(a + i, o + k), y, ...T.box, T.c === 'tint' ? tint : T.c); }
      for (const [i, k, hw, hd, gap, high] of FOOT[kind]) { // turned with the thing
        const c = cos(turn), n = sin(turn), q = T.o ? P(a + i * c + k * n, o - i * n + k * c) : P(a + i, o + k); Life.shade.push([q[0], q[1], P.yaw + turn, hw, hd, gap, high]);
      }
      const n = max(1, ceil(T.w / T.d - .3)); for (let i = 0; i < n; i++) { const p = P(a + (i - (n - 1) / 2) * T.w / n, T.d * .48); addPost(p[0], p[1], min(T.d, T.w / n) * .48, 0); }
    };
    const who = (P, a, o, da, out, clip, cast) => { const [x, z] = P(a, o), l = hypot(da, out), X = (da * P.tx + out * P.nx) / l, Z = (da * P.tz + out * P.nz) / l; return { x, z, yaw: atan2(-X, -Z), clip, who: [cast[spots.length % cast.length], cast[(spots.length + 1) % cast.length]] }; }; // two of those who fit, others at the next place: sim.js takes the first of them it finds, so a longer list would mean the same face everywhere
    // a tarpaulin over a stack: flat on top, its skirt flaps
    let tarps = 0; const tarp = (P, a) => {
      const c = tarps % 4 < 2 ? [48, 80, 120] : [92, 98, 78], [x, z] = P(a, .58), y = City.ground(x, z), top = .785, W = 1.36, D = 1.14; add('tarp');
      Clutter.sheet(kit, x, z, 16, 6, (u, v) => { // round the stack: v from the middle of the top (0) over the edge (.5) down to the hem (1)
        const g = u * 4, side = min(3, floor(g)), t = (g - side) * 2 - 1, k = min(1, v * 2), [i, o] = [[t, -1], [1, t], [-t, 1], [-1, -t]][side], drop = max(0, v - .5) * 2, puff = 1 + .10 * drop * (1 + sin(u * 38) * .8), p = P(a + i * W / 2 * k * puff, .58 + o * D / 2 * k * puff);
        return [p[0], y + top + .02 - drop * (.42 + .10 * sin(u * 23)) - .03 * sin(v * 6), p[1]];
      }, (u, v) => shade(c, .82 + .22 * abs(sin(u * 31 + v * 5))), (u, v) => max(0, v - .55) * 1.6);
    };
    // a group: as many of its things as fit in w metres, side by side
    const group = (P, name, room) => {
      const [first, ...rest] = GROUP[name], many = (name === 'works' ? 2 : 3) + floor(r() * 2), L = []; let w = 0;
      for (let i = rest.length - 1; i > 0; i--) { const k = floor(r() * (i + 1)), t = rest[i]; rest[i] = rest[k]; rest[k] = t; }
      for (const k of [first, ...rest]) { const q = THING[k].w + .10; if (w + q > room || L.length >= many) continue; L.push(k); w += q; }
      if (L.length < 2) return 0;
      const deep = max(...L.map(k => THING[k].d)); if (!free(P, w, deep)) return 0; if (/works|parcels/.test(name) || r() < .5) L.reverse(); // whoever works there stands behind the last one
      let a = -w / 2; for (const k of L) { const q = THING[k].w + .10; thing(P, k, a + q / 2); if (k === 'seat') Life.scenes.push({ x: P.x, z: P.z, need: 1, parts: [who(P, a + q / 2, .62, rr(-.3, .3), 1, 'sit', COOK)] }); if (k === 'pallets' && tarps++ % 2) tarp(P, a + q / 2); a += q; } spots.push([P.x, P.z, P.nx, P.nz, name, w]); add('group ' + name); return w;
    };

    // ---------- fuel stations: hoses and screens on the pumps (their bodies: buildings.js, fuel()), a tub with the squeegee, a full bin at the end of an island
    for (const q of Buildings.list) if (q.special === 'fuel' && !q.drop) for (const [i, [dx, dz]] of [[-.25, -.22], [.25, -.22], [.25, .22], [-.25, .22]].entries()) {
      const x = (q.x0 + q.x1) / 2 + dx * (q.x1 - q.x0) + 1.1, z = (q.z0 + q.z1) / 2 + dz * (q.z1 - q.z0), y = City.h(x - 1.1, z);
      City.stand('pump', x, y + .15, z, 0); add('pump'); spots.push([x, z, 0, 1, 'fuel', 3]);
      if (i % 2 === 0) City.stand('squeegee', x + .82, y + .16, z, Math.PI / 2); else { City.stand('bin', x - 1.95, y + .16, z, 0); cyl(buf('plain', x, z), [x - 1.95, y + .16, z], [x - 1.95, y + 1.05, z], .27, .29, 9, [47, 91, 70]); addPost(x - 1.95, z, .32); }
    }
    // ---------- what is left of a bicycle, on racks that nobody uses
    for (const p of City.hw || []) if (p[0] === 'rack' && inPlay(p[1], p[3])) {
      const g = Street.kerbAt(p[1], p[3]); if (!g || Lived.rough(p[1], p[3]) < .3 || (City.stands || []).some(s => s[0] === 'bicycle' && hypot(s[1] - p[1], s[3] - p[3]) < 1) || r() < .45) continue;
      const s = r() < .5 ? 1 : -1; City.stand('bikewreck', p[1] - g.nx * .24 * s, City.ground(p[1], p[3]), p[3] - g.nz * .24 * s, atan2(g.nx * s, g.nz * s), pick([[60, 90, 100], [120, 44, 38], [44, 46, 50], [150, 140, 110]])); add('bikewreck');
    } yield;
    // ---------- scaffolds: a front that is being repaired. The way goes on beside it
    const scaffolds = []; {
      for (const F of Walls.seen()) {
        const q = F.q; if (q.special || scaffolds.length > 4 || q.b[3] / 100 - City.h(...q.c) < 6) continue; const n = min(8, floor((F.L - .6) / 2.1)); if (n < 3 || scaffolds.length > 4) continue;
        const P = frame(F, F.L / 2), R = Lived.rough(P.x + P.nx * 2, P.z + P.nz * 2), g = Street.kerbAt(P.x + P.nx * 2, P.z + P.nz * 2, 0); if (!inPlay(P.x, P.z) || R < .3 || Lived.busy(P.x + P.nx * 2, P.z + P.nz * 2) < .4 || !g || hypot(g.x - P.x, g.z - P.z) < 3.1 || scaffolds.some(s => hypot(s[0] - P.x, s[1] - P.z) < 110)) continue;
        const w = n * 2.1 + .3, clear = P => { // the legs on the pavement, off posts, trees, corners and out of the doors
          let ok = true; const inside = (x, z, m) => { const [a, o] = local(P, x, z); return abs(a) < w / 2 + m && o > -.3 && o < 1.35 + m; };
          for (let i = 0; i <= n && ok; i++) for (const o of [.18, 1.23, 2.6]) { const [x, z] = P((i - n / 2) * 2.1, o); ok = ok && City.surf(x, z) === 1 && City.kerbed(x, z) && !Street.inBld(x, z); }
          City.nearPosts(P.x, P.z, p => { if (inside(p[0], p[1], p[2] + .1)) ok = false; }); for (const e of [-w / 3, w / 3]) City.nearPosts(...P(e, 1), p => { if (inside(p[0], p[1], p[2] + .1)) ok = false; });
          const leg = (x, z, half) => { const [a, o] = local(P, x, z); return abs(o) < 1 && abs(a) < w / 2 + half && abs(((a / 2.1 + n / 2) % 1 + 1.5) % 1 - .5) * 2.1 < half + .1; };
          return ok && !trees.some(t => inside(t[0], t[1], .7)) && !ramps.some(t => inside(t.x, t.z, 1)) && !doors.some(D => leg(D.x, D.z, D.w / 2)) && !shops.some(D => leg(D.x, D.z, .8)) && !(Life.scenes || []).some(S => S.parts.some(p => inside(p.x, p.z, .4)));
        };
        if (![.15, .5, .85].every(t => [1, 3.1, 4.3].every(y => { const v = Walls.stands(F, F.L * t, F.ground(F.L * t) + y); return v && v[1] < 4; }))) continue;
        let shift = null; for (let k = 0; k < 9 && shift === null; k++) { const e = (k & 1 ? 1 : -1) * ceil(k / 2) * .25; if (abs(e) < (F.L - w) / 2 && clear(frame(F, F.L / 2 + e))) shift = e; } if (shift === null) continue; const Q = frame(F, F.L / 2 + shift);
        for (let i = 0; i <= n; i++) {
          const a = (i - n / 2) * 2.1, [x, z] = Q(a, 0), y = City.ground(...Q(a, .6)), B = buf('plain', x, z), at = (b, u, o) => { const p = Q(a + b, o); return [p[0], y + u, p[1]]; }, T = [136, 142, 144];
          for (const o of [.18, 1.23]) { cyl(B, at(0, 0, o), at(0, 4.52, o), .017, .017, 4, T, false); addPost(...[at(0, 0, o)].map(p => [p[0], p[2]])[0], .06, 2); }
          if (i === n) continue; const m = Q(a + 1.05, 0); City.stand('scaffold', m[0], y, m[1], P.yaw); add('scaffold bays');
          for (const u of [2.18, 4.18]) { const p = Q(a + 1.05, .69); box(B, p[0], y + u + .026, p[1], 2.1, .03, .98, P.yaw, [150, 122, 88]); }
          const c = shade([44, 74, 62], .9 + .2 * r()); // debris net, tied at its corners
          Clutter.sheet(kit, x, z, 5, 5, (u, v) => at(.02 + 2.06 * u, 2.30 + 2.08 * v - .06 * sin(u * 3.14) * v, 1.265), (u, v) => shade(c, .85 + .3 * v), (u, v) => .55 * sin(u * 3.14) * sin(v * 3.14));
        }
        scaffolds.push([P.x, P.z]); spots.push([P.x, P.z, P.nx, P.nz, 'works', 3]); for (const s of [-1, 1]) { const [x, z] = Q(s * (n * 1.05 + .55), 1.1); if (City.surf(x, z) === 1 && !Street.inBld(x, z)) { City.stand('cone', x, City.ground(x, z), z, r() * 6); addPost(x, z, .17); add('cone'); } }
      }
    } yield;

    // ---------- somebody washes a shop window: where people care for their street, so on the better ones
    { let n = 0; for (const s of shops) {
      if (n >= 4 || s.w < 4.5 || s.status || !/^(cafe|office|tech|gallery|salon|bank|shop)$/.test(s.kind) || !inPlay(s.x, s.z) || Lived.rough(s.x, s.z) > .5 || spots.some(q => q[4] === 'wash' && hypot(q[0] - s.x, q[1] - s.z) < 170)) continue;
      const P = Object.assign((a, o) => [s.x + s.nz * a + s.nx * o, s.z - s.nx * a + s.nz * o], { x: s.x, z: s.z, nx: s.nx, nz: s.nz, tx: s.nz, tz: -s.nx, yaw: atan2(s.nx, s.nz) }), face = Walls.seen().find(F => {
        const u = (s.x - F.x) * F.tx + (s.z - F.z) * F.tz; return F.nx * s.nx + F.nz * s.nz > .99 && abs((s.x - F.x) * F.nx + (s.z - F.z) * F.nz) < .6 && u > 0 && u < F.L;
      }); if (!face) continue;
      const [sx, sz] = P(0, 0), pane = a => [-.45, 0, .45].every(b => { // a wall needs no washing
        const u = (sx + P.tx * (a + b) - face.x) * face.tx + (sz + P.tz * (a + b) - face.z) * face.tz, q = u > 0 && u < face.L && Walls.stands(face, u, face.ground(u) + 1.6); return q && q[1] > 2;
      }), e = [1.7, 2.2, 2.8, -1.7, -2.2, -2.8].find(a => abs(a) < s.w / 2 - .5 && pane(a)); if (!e) continue;
      const ok = (a, o, m) => { const [x, z] = P(a, o); let q = City.surf(x, z) === 1 && !Street.inBld(x, z); City.nearPosts(x, z, p => { if (hypot(p[0] - x, p[1] - z) < p[2] + m) q = false; }); return q && !(Life.scenes || []).some(S => S.parts.some(p => hypot(p.x - x, p.z - z) < .7)); };
      const g = Street.kerbAt(...P(e, 1), 0); if (!ok(e, .55, .3) || !ok(e - .7, .7, .3) || !g || g.d < 1.9) continue;
      Life.scenes.push({ x: s.x, z: s.z, need: 1, parts: [who(P, e, .55, 0, -1, 'reach', [6, 8, 9, 11])] }); const [x, z] = P(e - .75, .75); City.stand('pail', x, City.ground(x, z), z, r() * 6); addPost(x, z, .17); Life.shade.push([x, z, 0, .16, .16]); spots.push([s.x + s.nz * e, s.z - s.nx * e, s.nx, s.nz, 'wash', 2]); n++; add('window washers');
    } } yield;
    // ---------- Townsend by the station: people who wait for a train or for somebody, bicycles that were left for the day
    { const line = []; for (let x = -262; x < -140; x += 1) { const g = Street.kerbAt(x, 141, 0); if (g && g.d < 9 && g.nz < -.8) line.push(g); } let last = -999, k = 0;
      for (const g of line) { if (g.x - last < 8.5) continue; const at = (a, o) => [g.x - g.nz * a - g.nx * o, g.z + g.nx * a - g.nz * o], yaw = atan2(g.nx, g.nz), P = Object.assign((a, o) => at(a, 1.35 - o), { x: g.x - g.nx * 1.35, z: g.z - g.nz * 1.35, nx: g.nx, nz: g.nz, tx: -g.nz, tz: g.nx, yaw });
        const ok = (a, o, m) => { const [x, z] = at(a, o); let q = City.surf(x, z) === 1 && !Street.inBld(x, z); City.nearPosts(x, z, p => { if (hypot(p[0] - x, p[1] - z) < p[2] + m) q = false; }); return q && !trees.some(t => hypot(t[0] - x, t[1] - z) < .6 + m) && !ramps.some(t => hypot(t.x - x, t.z - z) < 1.6 + m) && !cross.some(q => hypot(q[0] - x, q[1] - z) < 2.4 + m || hypot(q[2] - x, q[3] - z) < 2.4 + m); };
        if (k % 3 !== 1) { if (![-.9, 0, .9].every(a => ok(a, .62, .35))) continue; const [x, z] = at(0, .62), y = City.ground(x, z); City.stand('rack', x, y, z, yaw); for (const [o, tilt, on] of [[.17, .06, 1], [-.17, -.06, k % 2]]) if (on) { City.stand('bicycle', x - g.nx * o, y, z - g.nz * o, yaw, pick([[52, 92, 88], [150, 56, 44], [36, 38, 44], [196, 170, 92]])); City.stands[City.stands.length - 1][6] = tilt; } addPost(x, z, .42, 2); Life.shade.push([x, z, yaw, .75, .25]); add('station bicycles'); }
        else { const spots_ = [[-.7, 1.1], [.1, 1.25], [.85, 1.05]].filter(([a, o]) => ok(a, o, .28)); if (spots_.length < 2) continue; Life.scenes.push({ x: P.x, z: P.z, need: 2, parts: spots_.map(([a, o], i) => who(P, a, 1.35 - o, i === 1 ? .3 : 1 - i, i === 1 ? 1 : .35, ['wait', 'phone', 'talk'][i], [[5, 9, 10, 15, 16], [2, 3, 16, 12], [1, 10, 8, 14, 4]][i])) }); add('station people'); }
        last = g.x; k++; spots.push([P.x, P.z, g.nx, g.nz, 'wait', 1.6]); }
    } yield;

    // ---------- warm water in the sewer: a few covers in the road give off a little vapour, a street apart
    const steam = []; for (const [x, z, size] of Ground.lids || []) {
      if (size < .3 || !inPlay(x, z) || steam.length >= 9 || steam.some(q => hypot(q[0] - x, q[2] - z) < 150)) continue;
      steam.push([x, City.ground(x, z) + .03, z, 0, 0]); add('steaming covers');
    }
    delete Ground.lids; vents.push(...steam); yield;

    // ---------- along the walls. Quiet stretches lie between the loud ones: near is the nearest other group
    const done = [], near = (x, z, m) => done.some(q => hypot(q[0] - x, q[1] - z) < m); let turn = 0; yield;
    // a stretch of wall that is really there, and has no door in it as far as one can tell: how far out it stands, or null
    const solid = (F, u, w) => {
      let out = -1; for (const a of [-w / 2, -w / 4, 0, w / 4, w / 2]) { if (u + a < .1 || u + a > F.L - .1) return null; const g = F.ground(u + a), q = Walls.stands(F, u + a, g + .32), p = Walls.stands(F, u + a, g + 1.1); if (!q || !p || q[1] > 2 || F.q.special && p[1] !== 1) return null; out = max(out, q[0], p[0]); }
      return out;
    };
    // A piece of wall with no door in it, whoever drew it: as deep, of one colour and without glass from the ankle to over the head, and a step beyond the thing on both sides
    const shut = (F, u, w) => { let o = null, c = 0; for (let a = -w / 2 - .9; a <= w / 2 + .91; a += .3) for (const y of [.35, 1.0, 1.7, 2.05]) { const s = Walls.stands(F, u + a, F.ground(u + a) + y); if (!s || s[1] > 2) return false; if (o === null) { o = s[0]; c = s[2] & 0xffffff; } if (abs(s[0] - o) > .05) return false; if (y === 1.0 && s[1] === 1) { const d = s[2] & 0xffffff; for (const k of [0, 8, 16]) if (abs((d >> k & 255) - (c >> k & 255)) > 26) return false; } } return true; };
    // before no door, shop or garage, as far as the kerb is from it
    const MOUTH = [...doors.map(q => [q.x, q.z, q.w / 2]), ...shops.map(s => [s.x, s.z, 1]), ...[...d.shops || [], ...d.cuts || []].filter(s => s[5] === 'garage').map(s => [s[0] / 100, s[1] / 100, (s[12] || 3.7) / 2])], WIDE = max(...MOUTH.map(q => q[2])), byMouth = squares(MOUTH, q => q), open = (P, w) => !byMouth(P.x, P.z, hypot(w / 2 + WIDE + .3, 8), ([x, z, m]) => { const [a, o] = local(P, x, z); return abs(a) < w / 2 + m + .3 && abs(o) < 8; });
    // first what was reported to the city: against the wall nearest to the reported place, else at the kerb. Oldest first, so that a new one never moves another
    { const told = ['couch', 'mattress', 'fridge', 'tv', 'cart', 'bags'].flatMap(k => window.Reports ? Reports.shown(d.reports, k) : []).sort((a, b) => a.day - b.day || a.x - b.x || a.z - b.z), out = Clutter.told = { stood: [], unplaced: [], things: (City.stands || []).filter(s => /^(lamp|lampS|twin|trolleypole|ocs|signal|signalWide|utility|cabinet|utilbox|mailbox|hydrant|hydrantHP|bin)$/.test(s[0])).map(s => s.slice(0, 6)) }; // things: for the tags (lived.js), which come when the lists of the street have been handed over
      const faces = Walls.seen().filter(F => F.L > 1.2), kerb = (x, z) => { const g = Street.kerbAt(x, z, 0); if (!g) return null; const nx = -g.nx, nz = -g.nz, X = g.x + nx * .38, Z = g.z + nz * .38, P = (a, o) => [X + nz * a + nx * o, Z - nx * a + nz * o]; return Object.assign(P, { x: X, z: Z, nx, nz, tx: nz, tz: -nx, yaw: atan2(nx, nz) }); };
      for (const p of told) {
        yield; let L = DUMPED[p.k].slice(0, p.n > 3 ? 3 : p.n > 1 ? 2 : 1).flat(); if (p.k === 'couch' && hash(p.x * .7 + p.z) < .4) L[0] = 'armchair'; if (p.k === 'bags' && hash(p.x + p.z * .3) < .4) L[0] = 'cartons'; const C = [];
        if (p.k !== 'cart') for (const F of faces) { const e = max(0, hypot(F.mx - p.x, F.mz - p.z) - F.L / 2); if (e > 60) continue; for (let u = .7; u < F.L - .6; u += .8) { const x = F.x + F.tx * u, z = F.z + F.tz * u, q = hypot(x - p.x, z - p.z); if (q < 60) C.push([q, F, u]); } }
        if (!/mattress|fridge/.test(L[0])) for (let i = -10; i < 11; i++) for (const [x, z] of [[p.x + i * 3, p.z], [p.x, p.z + i * 3]]) { const P = kerb(x, z); if (P) C.push([hypot(P.x - p.x, P.z - p.z) + 7, null, P]); } // a wall is the likelier place
        C.sort((a, b) => a[0] - b[0]); let P = null;
        for (; L.length && !P; L = P ? L : L.slice(0, -1)) { const w = L.reduce((a, k) => a + THING[k].w + .10, 0), deep = max(...L.map(k => THING[k].d)); for (const [, F, u] of C) { let Q = F ? frame(F, u) : u; if (!inPlay(Q.x, Q.z) || near(Q.x, Q.z, 2.6) || !free(Q, w, deep, F ? 1.8 : 2.2)) continue; if (!open(Q, w) || !F && ![-w / 2 - .5, 0, w / 2 + .5].every(a => { for (let o = deep; o < 9; o += .4) if (Street.inBld(...Q(a, o))) return true; return false; })) continue; /* at the kerb only with a house behind the pavement: else it is the way into a lot */ if (F) { const o = solid(F, u, w); if (o === null || !shut(F, u, w) || ![1, 2, 3, 4, 5, 6, 7, 8].some(o => City.surf(...Q(0, o)) === 0)) continue; /* the street runs past this wall, not a lot */ Q = frame(F, u, o); } P = Q; let a = -w / 2; for (const k of L) { const q = THING[k].w + .10; thing(P, k, a + q / 2); a += q; } done.push([P.x, P.z]); spots.push([P.x, P.z, P.nx, P.nz, p.k === 'bags' ? 'bags' : 'dumped', w]); out.stood.push([p.id, round(P.x * 10) / 10, round(P.z * 10) / 10, w, deep, P.nx, P.nz]); add('reported ' + p.k); break; } }
        if (!P) out.unplaced.push(p.id);
      }
      // cans that ran over: the can nearest to the place. Glass: by the kerb there
      const cans = (City.stands || []).filter(s => s[0] === 'bin'), full = new Set(); for (const p of window.Reports ? Reports.shown(d.reports, 'can') : []) { const s = cans.filter(s => !full.has(s) && hypot(s[1] - p.x, s[3] - p.z) < 40).sort((a, b) => hypot(a[1] - p.x, a[3] - p.z) - hypot(b[1] - p.x, b[3] - p.z))[0]; if (!s || ![.8, 1.2, 1.6, 2.0].every(o => { const x = s[1] + sin(s[4]) * o, z = s[3] + cos(s[4]) * o; return City.surf(x, z) === 1 && !Street.inBld(x, z); }) && ![.8, 1.2, 1.6, 2.0].every(o => { const x = s[1] - sin(s[4]) * o, z = s[3] - cos(s[4]) * o; return City.surf(x, z) === 1 && !Street.inBld(x, z); })) { out.unplaced.push(p.id); continue; } full.add(s); City.stand('overfull', s[1], s[2], s[3], s[4]); for (const [a, o, q] of [[.50, .10, .26], [-.40, .36, .22]]) addPost(s[1] + cos(s[4]) * a + sin(s[4]) * o, s[3] - sin(s[4]) * a + cos(s[4]) * o, q, 0); Life.shade.push([s[1], s[3], s[4], .62, .45, 0, .4]); spots.push([s[1], s[3], sin(s[4]), cos(s[4]), 'bags', 1.4]); out.stood.push([p.id, s[1], s[3]]); add('reported can'); }
      for (const p of window.Reports ? Reports.shown(d.reports, 'glass') : []) { let g = null; for (const [i, k] of [[0, 0], [5, 0], [-5, 0], [0, 5], [0, -5], [10, 0], [-10, 0], [0, 10], [0, -10], [16, 0], [-16, 0], [0, 16], [0, -16]]) { const P = kerb(p.x + i, p.z + k); if (!P || !inPlay(P.x, P.z)) continue; const [x, z] = P(0, .45); if (City.surf(x, z) !== 1 || !City.kerbed(x, z) || Street.inBld(x, z) || ramps.some(q => hypot(q.x - x, q.z - z) < 2)) continue; g = [x, z, P.yaw]; break; } if (!g) { out.unplaced.push(p.id); continue; } City.stand('shards', g[0], City.ground(g[0], g[1]), g[1], g[2] + hash(p.x) * 6); out.stood.push([p.id, g[0], g[1]]); add('reported glass'); }
    }
    Lived.assign(d); // which walls were reported for their tags
    for (const F of Walls.seen()) {
      if (F.L < 3) continue; yield;
      for (let u = 1.2 + r() * 2; u < F.L - 1; u += rr(1.4, 2.6)) {
        let P = frame(F, u); if (!inPlay(P.x, P.z)) continue; const R = Lived.rough(P.x + P.nx * 2, P.z + P.nz * 2), B = Lived.busy(P.x + P.nx * 2, P.z + P.nz * 2); if (R < .42 || City.surf(P.x + P.nx, P.z + P.nz) !== 1) continue;
        const lane = B < .4, gap = lane ? 14 + 18 * hash(P.x) : 38 + 44 * (1 - R); if (near(P.x, P.z, gap) || !free(P, 1.6, .5)) continue; const out = solid(F, u, 2.2); if (out === null) continue; P = frame(F, u, out);
        const cook = food.some(s => hypot(s.x - P.x, s.z - P.z) < 26), by = doors.find(D => { const [a, o] = local(P, D.x, D.z); return abs(a) < 4 && abs(o) < .5; }), names = by && by.kind !== 'roll' && !shops.some(q => q.nx * P.nx + q.nz * P.nz > .8 && close2(q, P)) && food.some(s => hypot(s.x - P.x, s.z - P.z) < 60) && (stat['group pause'] || 0) < MOST.pause ? ['pause', 'pause', 'pause', 'pause', 'pause'] : cook && r() < .7 ? ['kitchen', 'bakery', 'kitchen'] : by && by.kind === 'roll' ? ['warehouse', 'bulk', 'works', 'parcels'] : lane ? ['bulk', 'carts', 'warehouse', 'works'] : ['carts', 'parcels'];
        let w = 0; for (let i = 0; i < 5 && !w; i++) { const name = names[(turn + i) % names.length], most = lane ? 5.4 : 3.6; if ((stat['group ' + name] || 0) >= (MOST[name] || 99) || spots.some(s => s[4] === name && hypot(s[0] - P.x, s[1] - P.z) < 52)) continue; /* no two alike in one view */ w = solid(F, u, most) !== null && group(P, name, most) || group(P, name, 2.4); } if (!w) continue; turn++; done.push([P.x, P.z]); u += w; if (/kitchen|bakery/.test(spots[spots.length - 1][4])) { const [x, z] = P(rr(-1, 1), .12); vents.push([x, City.ground(x, z) + 2.7, z, P.nx, P.nz]); }
        // somebody only where they have work to do: a painter at the wall, somebody bringing parcels (and the cook on a break, see 'seat'). Nobody lingers by things that were thrown out
        const name = spots[spots.length - 1][4], a = w / 2 + .5;
        if (!/works|parcels/.test(name) || City.surf(...P(a, .6)) !== 1 || !free(frame(F, min(F.L - .4, u - w / 2 + .5), out), .5, .7)) continue;
        Life.scenes.push({ x: P.x, z: P.z, need: 1, parts: [name === 'works' ? who(P, a, .72, 0, -1, 'reach', [6]) : who(P, a, .8, -1, 0, 'kneel', LOADERS)] });
      }
    }
  };
  const hash = v => { const q = sin(v * 12.9898) * 43758.5453; return q - floor(q); };
}
