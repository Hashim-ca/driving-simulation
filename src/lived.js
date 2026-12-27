// Lived: what people, weather and years leave on pavements and walls: tags, streaks, stains, leaves blown into a corner. (The things that stand about are in clutter.js.)
//
//   Lived.rough(x, z)      0..1, how rough a place is: 1 under the freeway and in the back alleys, near 0 by the ballpark and on South Park
//   Lived.busy(x, z)       0..1, how many feet pass there
//   Lived.face(W)          called by walls.js for every wall that can be seen from the street, when everything on it is known
//   Lived.ground(d, kit)   generator: the marks on the pavements, each where it has a cause: grease by the kitchen, drips by the bin, leaves on the lee side
//   Lived.paint()          the one picture all marks share, drawn on another processor where that is possible (paint.js)
//   Lived.material()       the material 'marks'
//
// A mark multiplies what lies under it, in one draw for the whole map. So it has the light, the shadow and the grain of its wall or pavement without knowing them, and costs
// no lighting. It can darken as it likes and make brighter up to twice, enough for paper on concrete or silver paint on brick.
// The picture holds two numbers a point: how much of the mark is there, and which of its two colours it has. The colours come with the corners of each mark.
//
// What is typical where, and what is only assumed: docs/lived_street.md. All words and pictures are invented here.
const Lived = {}; window.Lived = Lived;

// ====================================================================== the picture. A function, so that paint.js can take its text into a worker
const MARKS = () => {
  const { sin, cos, abs, min, max, floor, PI } = Math, TAU = PI * 2, W = 2048, H = 1024;
  let seed = 1;
  const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647, rr = (a, b) => a + rnd() * (b - a), pick = L => L[floor(rnd() * L.length)];

  // cells of the picture in pixels: x, y, width, height
  const CELL = Lived.cell = {};
  for (let i = 0; i < 16; i++) CELL['tag' + i] = [(i % 8) * 256, (i >> 3) * 128, 256, 128];
  for (let i = 0; i < 4; i++) CELL['throw' + i] = [i * 384, 256, 384, 192];
  Object.assign(CELL, {
    torn: [1536, 256, 256, 192], stickers: [1792, 256, 256, 192],
    grease: [0, 448, 256, 256], splash: [256, 448, 256, 256], leaves: [512, 448, 256, 256], leaves2: [768, 448, 256, 256],
    litter: [1024, 448, 256, 256], litter2: [1280, 448, 256, 256], roots: [1536, 448, 256, 256], drops: [1792, 448, 256, 256],
    wash: [0, 704, 320, 320], foot: [320, 704, 128, 256], run0: [448, 704, 128, 320], run1: [576, 704, 128, 320], run2: [704, 704, 128, 320], rust: [832, 704, 64, 320],
    drift: [896, 704, 512, 96], drift2: [896, 800, 512, 96], weeds: [896, 896, 512, 64], scuff: [896, 960, 512, 64],
    crack: [1408, 704, 256, 160], crack2: [1408, 864, 256, 160], chalk: [1664, 704, 384, 192], tyres: [1664, 896, 384, 128],
    chips: [320, 960, 128, 64],
  });
  // place in the picture, for the corners of a mark. flip: mirrored
  Lived.uv = (name, flip) => {
    const [x, y, w, h] = CELL[name], a = (x + 1) / W, b = (x + w - 1) / W;
    return [flip ? b : a, (y + h - 1) / H, flip ? a : b, (y + 1) / H];
  };

  // letters as strokes, x to the right, y down, in a box one high. Written fast, by nobody in particular
  const LET = {
    A: [[[0, 1], [.42, 0], [.72, 1]], [[-.05, .62], [.85, .5]]], C: [[[.78, .12], [.32, .02], [.04, .5], [.26, .96], [.84, .8]]],
    D: [[[.12, .96], [.16, .02], [.8, .3], [.72, .8], [-.02, 1]]], E: [[[.78, .02], [.18, .1], [.5, .44], [.1, .56], [.16, .96], [.84, .86]]],
    F: [[[.86, 0], [.14, .06], [.06, 1.1]], [[.08, .5], [.6, .42]]], G: [[[.8, .12], [.3, .0], [.04, .52], [.3, .98], [.78, .8], [.76, .5], [.44, .54]]],
    H: [[[.1, 0], [.04, 1.04]], [[.02, .56], [.7, .42]], [[.78, -.06], [.66, 1]]], I: [[[.2, 0], [.14, 1]]],
    K: [[[.1, 0], [.02, 1.06]], [[.76, -.04], [.14, .52], [.86, 1.06]]], L: [[[.14, -.04], [.06, .94], [.8, .9]]],
    M: [[[0, 1], [.14, 0], [.42, .62], [.76, -.04], [.86, 1.02]]], N: [[[.02, 1], [.1, .02], [.62, .98], [.78, -.1]]],
    O: [[[.46, 0], [.04, .3], [.1, .86], [.52, 1], [.84, .6], [.7, .08], [.36, .02]]], P: [[[.06, 1.08], [.14, 0], [.74, .14], [.62, .5], [.1, .56]]],
    R: [[[.04, 1.02], [.14, 0], [.7, .14], [.56, .46], [.12, .52], [.84, 1.04]]], S: [[[.78, .06], [.22, .06], [.16, .4], [.7, .58], [.62, .96], [-.02, .94]]],
    T: [[[-.02, .08], [.88, -.02]], [[.44, .04], [.36, 1.04]]], U: [[[.08, 0], [.1, .8], [.46, 1], [.72, .74], [.8, -.04]]], V: [[[0, 0], [.36, 1], [.82, -.1]]],
    X: [[[.04, 0], [.8, 1]], [[.84, -.02], [-.02, 1.04]]], Z: [[[.02, .06], [.8, 0], [0, .94], [.88, .92]]],
    0: [[[.44, 0], [.06, .4], [.36, 1], [.74, .6], [.46, .02]], [[.1, .9], [.74, .1]]], 4: [[[.5, 0], [0, .62], [.8, .58]], [[.56, .3], [.5, 1.06]]], 7: [[[.02, .04], [.8, 0], [.3, 1.04]]],
  };
  // a smooth line through points, sampled
  const curve = (P, n = 8) => {
    const o = [];
    for (let i = 0; i < P.length - 1; i++) {
      const a = P[max(0, i - 1)], b = P[i], c = P[i + 1], d = P[min(P.length - 1, i + 2)];
      for (let k = 0; k < n; k++) {
        const t = k / n, f = q => .5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t);
        o.push([f(0), f(1)]);
      }
    }
    o.push(P[P.length - 1]);
    return o;
  };

  // tone 0..1 is the second number of the picture (0 = the mark's first colour), a the first (how much of it is there)
  const ink = (tone, a = 1) => { const v = Math.round(tone * 255); return `rgba(${v},${v},${v},${a})`; };
  let g; // the canvas at hand
  const line = (P, w, c) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.beginPath(); for (const p of P) g.lineTo(p[0], p[1]); g.stroke(); };
  const blob = (x, y, r, c, sq = 1, turn = 0) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, r, r * sq, turn, 0, TAU); g.fill(); };
  const soft = (x, y, r, tone, a) => {
    const q = g.createRadialGradient(x, y, 0, x, y, r);
    q.addColorStop(0, ink(tone, a)); q.addColorStop(.5, ink(tone, a * .55)); q.addColorStop(1, ink(tone, 0));
    g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2);
  };
  const erase = f => { g.globalCompositeOperation = 'destination-out'; f(); g.globalCompositeOperation = 'source-over'; };
  // an uneven round patch
  const patch = (x, y, r, tone, a, rag = .25, sq = 1) => {
    const n = 26, p1 = rr(0, 6), p2 = rr(0, 6), p3 = rr(0, 6);
    g.fillStyle = ink(tone, a); g.beginPath();
    for (let i = 0; i < n; i++) {
      const t = i / n * TAU, q = r * (1 + rag * (.5 * sin(t * 2 + p1) + .3 * sin(t * 5 + p2) + .2 * sin(t * 9 + p3)));
      g.lineTo(x + cos(t) * q, y + sin(t) * q * sq);
    }
    g.fill();
  };

  // a name written by one of several hands. tool: a can (round, soft edge, drips), a wide marker (a slanted nib), a mop (fat, runs down). pen: how thick; lean: how far it falls over (either way);
  // tight: how close the letters stand; climb: the line rises; grow: the letters get larger or smaller on the way
  const strokes = (lines, tool, k, h) => {
    const mop = tool === 'mop', ends = lines.map(P => P[P.length - 1]), drip = (p, l, w) => line([p, [p[0] + rr(-.6, .6), min(h - 3, p[1] + l)]], w, ink(0, .9));
    if (tool === 'can') {
      for (const P of lines) line(P, k * 2.6, ink(0, .10));
      for (const P of lines) line(P, k, ink(0));
      for (const p of ends) if (rnd() < .3) drip(p, rr(8, 40), max(1.2, k * .3));
      for (let i = 0; i < 40; i++) { const p = pick(pick(lines)); blob(p[0] + rr(-9, 9), p[1] + rr(-9, 9), rr(.4, 1.1), ink(0, .5)); }
      return;
    }
    const a = rr(-1.1, -.3), m = 9;
    for (const P of lines) for (let i = 0; i < m; i++) { const q = (i / (m - 1) - .5) * k * 1.5; line(P.map(p => [p[0] + cos(a) * q, p[1] + sin(a) * q]), mop ? k * .55 : max(1.3, k * .3), ink(0)); }
    if (mop) for (const P of lines) for (let i = 0; i < 3; i++) if (rnd() < .6) drip(pick(P), rr(10, 52), rr(1.4, 2.8));
  };
  const tag = (word, tool, w, h, { pen = 1, lean = .2, tight = 1, climb = 0, grow = 0 } = {}) => {
    const from = [], n = word.length; let wide = 0; for (const c of word) { from.push(wide); wide += (c === 'I' ? .38 : .74) * tight; } // where each letter begins
    const s = min(h * .54, (w - 34) / (wide + .3 + abs(lean) * .5)), x0 = (w - wide * s) / 2 - 2, y0 = h * .53 - s * .46;
    const rise = Array.from({ length: n }, (_, i) => rr(-.11, .11) - climb * (i / (n - 1) - .5)), tall = Array.from({ length: n }, (_, i) => (i ? 1 : 1.18) * (1 + grow * (i / (n - 1) - .5)) * rr(.92, 1.08)), lines = [];
    const at = (i, [u, v]) => { const k = tall[i]; return [x0 + (from[i] + u * .82 * k + (.5 - v) * lean) * s, y0 + (.5 + (v - .5) * k + rise[i]) * s]; };
    for (let i = 0; i < n; i++) for (const L of LET[word[i]]) lines.push(curve(L.map(p => at(i, [p[0] + rr(-.05, .05), p[1] + rr(-.04, .04)])), 6));
    // what goes with it: a line under it, a crown, a star, two strokes for a quotation mark
    const e = rnd(), X = u => x0 + u * s, Y = v => min(h - 9, max(7, y0 + v * s)), E = wide * .97;
    if (e < .3) lines.push(curve([[X(E), Y(1.05)], [X(E * .42), Y(1.18)], [X(-.1), Y(1.12)], [X(E * .7), Y(1.3)]]));
    else if (e < .45) lines.push([[.1, -.16], [.16, -.42], [.32, -.24], [.5, -.46], [.62, -.22], [.84, -.42], [.82, -.16]].map(([u, v]) => [X(u), Y(v)]));
    else if (e < .58) lines.push([0, 1, 2, 3, 4, 5].map(i => { const t = -PI / 2 + i * TAU * .4; return [X(E) + 12 + cos(t) * 9, Y(.05) + sin(t) * 9]; }));
    else if (e < .7) for (const q of [-.12, .04]) lines.push([[X(q) - 4, Y(-.2)], [X(q) - 6, Y(-.02)]]);
    strokes(lines, tool, s * pen * (tool === 'can' ? .085 : tool === 'mop' ? .115 : .075), h);
  };
  // most tags nobody can read: one line in loops and spikes that ends in a sweep
  const scrawl = (x, y, l, s, tool, pen, h) => {
    const P = [], n = 7 + floor(rnd() * 5), lean = rr(-.1, .5); let u = 0;
    for (let i = 0; i < n; i++) {
      const k = floor(rnd() * 5), t = rr(.55, 1.25), d = l / n / s;
      if (k === 0) P.push([u, 0], [u + d * .35, -t], [u + d * .7, .05]); else if (k === 1) P.push([u + d, -t * .8], [u + d * .1, -t * .55], [u + d * .2, .1], [u + d * .9, -.1]);
      else if (k === 2) P.push([u, -t], [u + d * .1, .15], [u + d * .8, -t * .5], [u + d * .6, .05]); else if (k === 3) P.push([u, -.4], [u + d * .8, -t], [u + d * .3, -t * 1.1], [u + d * .4, .45], [u + d * .9, -.1]);
      else P.push([u, -.1], [u + d * .5, -.75 * t], [u + d * .95, -.15], [u + d * .4, .08]);
      u += d;
    }
    const at = ([a, b]) => [x + (a - b * lean) * s, y + b * s], L = [curve(P.map(at), 7)];
    if (rnd() < .6) L.push(curve([at([u, -.2]), at([u * .55, .42]), at([-.2, .34]), at([u * .7, .62])])); else L.push([at([u * .3, -1.35]), at([u * .34, -1.1])], [at([u * .42, -1.37]), at([u * .46, -1.12])]);
    strokes(L, tool, s * pen * .085, h);
  };
  // fat letters: the outline is the second colour, the filling the first
  const bubble = (word, w, h, full) => {
    const n = word.length, s = h * .66, step = (w - s * .62) / n * .98, X = i => (w - step * (n - 1)) / 2 + step * i, P = [], fat = s * .27;
    for (let i = 0; i < n; i++) {
      const turn = rr(-.14, .14), k = rr(.94, 1.1), dy = rr(-.05, .05) * h;
      for (const L of LET[word[i]]) P.push([i, curve(L.map(([u, v]) => { const a = (u - .42) * s * .74 * k, b = (v - .5) * s * .8 * k; return [X(i) + a * cos(turn) - b * sin(turn), h * .49 + dy + a * sin(turn) + b * cos(turn)]; }), 6)]);
    }
    for (let i = 5; i > 0; i--) for (const [, L] of P) line(L.map(p => [p[0] + i * 1.3, p[1] + i * 1.5]), fat + 9, ink(1));
    for (let i = 0; i < n; i++) {
      const mine = P.filter(q => q[0] === i).map(q => q[1]);
      for (const L of mine) line(L, fat + 9, ink(1));
      for (const L of mine) line(L, fat, ink(full ? 0 : .12));
      for (const L of mine) line(L.slice(0, max(3, L.length * .4 | 0)).map(p => [p[0] - fat * .2, p[1] - fat * .24]), 2.6, ink(.45));
    }
    for (let i = 0; i < 5; i++) { const x = rr(.1, .9) * w, y = h * rr(.72, .84); line([[x, y], [x, y + rr(8, 26)]], 2, ink(1)); }
    if (!full) erase(() => { for (let i = 0; i < 16; i++) { const y = rr(.1, .9) * h; line([[0, y], [w, y + rr(-9, 9)]], rr(1, 3), 'rgba(0,0,0,.55)'); } });
  };
  // drips and dirt that rain drew down a wall. The top edge is where the water leaves the ledge
  // a leaf in December: pointed ovals, and the lobed ones of the plane trees, never two alike, one half darker, some curled up to a strip
  const leaf = (x, y, r, t, tone) => {
    const c = cos(t), n = sin(t), curl = rnd() < .4 ? rr(.35, .7) : 1, at = (a, b) => [x + (a * c - b * curl * n) * r, y + (a * n + b * curl * c) * r], lobes = rnd() < .5, P = [];
    if (lobes) for (const [a, d] of [[0, 1.05], [.36, .56], [.80, .92], [1.25, .46], [1.75, .72], [2.45, .34]]) P.push([cos(a) * d * rr(.85, 1.12), sin(a) * d * rr(.85, 1.12)]);
    else for (const [a, b] of [[1, 0], [.62, .26], [.1, .40], [-.45, .30], [-.95, .04]]) P.push([a, b * rr(.8, 1.2)]);
    for (const side of [1, -1]) { // from the tip back to the stalk, first the one half, then the other
      g.fillStyle = ink(max(0, min(1, tone + (side > 0 ? 0 : .16)))); g.beginPath(); g.moveTo(...at(P[0][0], 0));
      for (const [a, b] of P) g.lineTo(...at(a, b * side)); g.lineTo(...at(-.7, 0)); g.fill();
    }
    line([at(-1.25, .06), at(-.5, 0)], max(.6, r * .08), ink(min(1, tone + .3)));
  };
  // what lies about in the wind. spread(): a place for the next one
  const scraps = (n, spread) => {
    for (let i = 0; i < n; i++) {
      const [x, y] = spread(), k = rnd();
      g.save(); g.translate(x, y); g.rotate(rr(0, TAU));
      if (k < .46) { const l = rr(3, 4.2); g.fillStyle = ink(.05); g.fillRect(-l, -1.1, l * 1.3, 2.4); g.fillStyle = ink(.62); g.fillRect(l * .3, -1.1, l * .7, 2.4); } // the end of a cigarette
      else if (k < .60) { blob(0, 0, 2.5, ink(.5)); blob(-.4, -.4, 1.5, ink(.1)); } // bottle top
      else if (k < .90) { // paper or a wrapper, crushed: a ragged piece whose folds are lit differently. No outline: nobody has drawn it
        const film = k > .78, a = film ? rr(4, 8) : rr(3, 8), b = a * rr(.45, .9), n = 9, P = Array.from({ length: n }, (_, q) => { const e = q / n * TAU, d = rr(.55, 1.12); return [cos(e) * a * d, sin(e) * b * d]; }), mid = [rr(-.3, .3) * a, rr(-.3, .3) * b], base = film ? rr(.35, .7) : rr(0, .22);
        for (let q = 0; q < n; q++) { g.fillStyle = ink(min(1, base + rr(0, .34))); g.beginPath(); for (const p of [mid, P[q], P[(q + 1) % n]]) g.lineTo(p[0], p[1]); g.fill(); }
      }
      else blob(0, 0, rr(1.5, 3.4), ink(rr(.6, 1)), rr(.5, 1));
      g.restore();
    }
  };
  const fissure = (x, y, t, l, w, deep) => { // a crack that wanders and branches
    const P = [[x, y]];
    for (let i = 0; i < l; i += 4) {
      t += rr(-.16, .16); const e = t + (rnd() < .5 ? -1 : 1) * rr(.15, .75); x += cos(e) * 4.4; y += sin(e) * 4.4; P.push([x, y]); // it breaks round the stones in the concrete: a zigzag that keeps its way
      if (deep && rnd() < .07) fissure(x, y, t + pick([-1, 1]) * rr(.5, 1.1), (l - i) * .55, w * .6, deep - 1);
    }
    for (let i = 1; i < P.length; i++) line([P[i - 1], P[i]], max(.6, w * (1 - .75 * i / P.length) * rr(.45, 1.15)), ink(1));
  };
  const heap = (w, h, n, r0, r1, flat) => { for (let i = 0; i < n; i++) leaf(rr(9, w - 9), h - 8 - rnd() ** flat * (h - 20), rr(r0, r1), rr(0, TAU), rnd()); }; // against the bottom edge

  const DRAW = {
    torn(w, h) { // sheets of printed paper pasted in a row and pulled off again. Tone 0 is the paper, .5 its yellowed back, 1 what was printed on it
      for (const [x, y, a, b] of [[10, 12, 74, 104], [90, 9, 74, 104], [170, 14, 74, 104]]) {
        const n = 7, m = 10, keep = Array.from({ length: n * m }, (_, k) => { const i = k % n, j = floor(k / n), rim = min(i, n - 1 - i, j, m - 1 - j); return rnd() < (rim === 0 ? .74 : rim === 1 ? .38 : .10); }); // glue holds at the rim
        g.save(); g.translate(x + a / 2, y + b / 2); g.rotate(rr(-.02, .02)); g.translate(-a / 2, -b / 2);
        g.fillStyle = ink(.5, .30); g.fillRect(0, 0, a, b); // the film of dried paste
        g.beginPath(); g.rect(0, 0, a, b); g.clip();
        for (let k = 0; k < n * m; k++) if (keep[k]) {
          const X = (k % n) * a / n, Y = floor(k / n) * b / m, e = a / n, f = b / m;
          g.fillStyle = ink(rr(.02, .20), .95); g.beginPath(); // torn along the fibre: long uneven edges, straight where the sheet ends
          for (const [u, v] of [[-.1, -.1], [.5, -.2], [1.1, -.1], [1.2, .5], [1.1, 1.1], [.5, 1.2], [-.1, 1.1], [-.2, .5]]) g.lineTo(X + (u + rr(-.14, .14)) * e, Y + (v + rr(-.22, .22)) * f);
          g.fill();
        }
        g.globalCompositeOperation = 'source-atop'; // the print is only where paper is left
        g.fillStyle = ink(.92, .8); g.fillRect(6, 8, a - 12, 15); g.fillRect(6, 27, (a - 12) * .66, 9); g.fillStyle = ink(.7, .5); g.beginPath(); g.arc(a * .55, b * .58, a * .24, 0, TAU); g.fill();
        for (let q = 0; q < 4; q++) { g.fillStyle = ink(.85, .7); g.fillRect(7, b - 21 + q * 4.6, (a - 14) * rr(.6, 1), 2); }
        for (let q = 0; q < 9; q++) { g.fillStyle = ink(.5, .4); g.fillRect(rr(0, a), 0, rr(.6, 1.6), b); } // creases
        g.globalCompositeOperation = 'source-over'; g.restore();
      }
    },
    stickers(w, h) { // seen from a few steps away: round, square, name badges, some half scratched off
      for (let i = 0; i < 17; i++) {
        const r = rr(8, 17), k = i % 4, back = pick([0, .06, .9]);
        g.save(); g.translate(rr(24, w - 24), rr(22, h - 22)); g.rotate(rr(-.35, .35));
        if (k === 0) { blob(0, 0, r, ink(back)); blob(0, 0, r * .62, ink(1 - back)); } else {
          g.fillStyle = ink(back); g.fillRect(-r * 1.3, -r * .8, r * 2.6, r * 1.6); g.fillStyle = ink(1 - back);
          if (k === 1) g.fillRect(-r * 1.1, -r * .25, r * 2.2, r * .8); else for (let q = 0; q < 3; q++) g.fillRect(-r, -r * .5 + q * r * .4, r * rr(.9, 2), r * .2);
        }
        if (rnd() < .4) erase(() => { for (let q = 0; q < 6; q++) line([[rr(-r, r), rr(-r, r)], [rr(-r, r), rr(-r, r)]], rr(1, 3.4), '#000'); });
        g.restore();
      }
    },
    leaves(w, h) { for (let i = 0; i < 64; i++) leaf(rr(14, w - 14), rr(14, h - 14), rr(5, 9.5), rr(0, TAU), rnd()); },
    leaves2(w, h) { for (let i = 0; i < 150; i++) { const d = rnd() ** .8 * 112, t = rr(0, TAU); leaf(w / 2 + cos(t) * d, h / 2 + sin(t) * d, rr(4.5, 9), rr(0, TAU), rnd()); } },
    litter(w, h) { scraps(15, () => [rr(16, w - 16), rr(16, h - 16)]); },
    litter2(w, h) {
      scraps(19, () => { const d = 108 * rnd() ** .8, t = rr(0, TAU); return [w / 2 + cos(t) * d, h / 2 + sin(t) * d]; });
      for (let i = 0; i < 120; i++) blob(rr(20, w - 20), rr(20, h - 20), rr(.4, 1.2), ink(rr(.5, 1), rr(.3, .8)), rr(.4, 1), rr(0, 3));
    },
    roots(w, h) { // the slabs round an old tree: lifted, split from the trunk outwards
      for (let i = 0; i < 7; i++) { const t = i / 7 * TAU + rr(-.3, .3); fissure(w / 2 + cos(t) * 26, h / 2 + sin(t) * 26, t, rr(50, 92), rr(2, 4.2), 2); soft(w / 2 + cos(t) * 60, h / 2 + sin(t) * 60, 44, .4, .16); }
    },
    drops(w, h) { // under wires and lamps: thin, grey, washed out by rain
      for (let i = 0; i < 17; i++) {
        const x = w / 2 + (rnd() + rnd() - 1) * w * .42, y = h / 2 + (rnd() + rnd() - 1) * h * .42, r = rr(1.6, 5);
        soft(x, y, r * 2.2, .3, .5); patch(x, y, r, 0, rr(.35, .7), .6);
        for (let k = 0; k < 3; k++) blob(x + rr(-2.2, 2.2) * r, y + rr(-2.2, 2.2) * r, rr(.5, 1.2), ink(.1, .5));
      }
    },
    drift(w, h) { heap(w, h, 330, 3.6, 6.6, 2.6); }, drift2(w, h) { heap(w, h, 150, 3.2, 6, 3); scraps(46, () => [rr(14, w - 14), h - 9 - rnd() ** 2.4 * (h - 24)]); },
    weeds(w, h) {
      for (let i = 0; i < 40; i++) {
        const x = rr(26, w - 26), n = 3 + rnd() * 9, k = rr(.4, 1);
        for (let q = 0; q < n; q++) { const t = -PI / 2 + rr(-1.2, 1.2), l = rr(6, 26) * k; line(curve([[x, h - 4], [x + cos(t) * l * .5, h - 4 + sin(t) * l * .7], [x + cos(t) * l, h - 4 + sin(t) * l * .8]]), rr(1.2, 2.6), ink(rnd())); }
      }
      line([[4, h - 2], [w - 4, h - 2]], 3, ink(1, .5));
    },
    chips(w, h) { // the corner of a wall lies along the lower edge: pieces broken out of it, each with a dark lower rim
      for (let i = 0; i < 13; i++) {
        const x = rr(8, w - 8), r = rr(2, 9) * (rnd() < .3 ? 1.7 : 1), y = h - 2 - r * rr(-.5, .5);
        if (rnd() < .25) continue;
        patch(x, y, r * 1.12, .9, .8, .5, rr(.5, .9)); patch(x + .8, y - .6, r, .05, .95, .5, rr(.5, .9));
      }
      for (let i = 0; i < 26; i++) blob(rr(4, w - 4), h - 3 - 26 * rnd() ** 2.2, rr(.4, 1.3), ink(rr(0, .5), .8));
    },
    scuff(w, h) { for (let i = 0; i < 60; i++) { const x = rr(6, w - 62), y = h * (.25 + .6 * rnd()), l = rr(8, 54); line(curve([[x, y], [x + l * .5, y + rr(-4, 4)], [x + l, y + rr(-7, 7)]]), rr(.8, 3.4), ink(rr(.3, 1), rr(.25, .7))); } },
    crack(w, h) { fissure(8, h * .4, .2, w * 1.1, 1.8, 2); fissure(w * .5, h * .5, 1.4, h * .6, 1.3, 1); }, crack2(w, h) { fissure(w * .3, 4, 1.3, h * 1.1, 1.9, 2); fissure(w * .35, h * .5, .1, w * .55, 1.2, 1); },
    chalk() { // children were here: squares to hop on, a sun, a house, a dog with too many legs
      const rough = (L, k = 4.4) => { for (let i = 0; i < 3; i++) line(L.map(p => [p[0] + rr(-1, 1), p[1] + rr(-1, 1)]), k * .6, ink(0, .75)); }, S = [];
      const box = (x, y, a, b) => rough([[x, y], [x + a, y], [x + a, y + b], [x, y + b], [x, y]]);
      for (let i = 0; i < 6; i++) { const x = 10 + i * 32, two = i % 3 === 2; box(x, two ? 30 : 48, 30, 32); if (two) box(x, 62, 30, 32); }
      for (let i = 0; i <= 20; i++) S.push([262 + cos(i / 20 * TAU) * 22, 46 + sin(i / 20 * TAU) * 22]);
      rough(S); for (let i = 0; i < 9; i++) { const t = i / 9 * TAU; rough([[262 + cos(t) * 28, 46 + sin(t) * 28], [262 + cos(t) * 40, 46 + sin(t) * 40]], 3.4); }
      rough([[312, 150], [312, 100], [340, 74], [368, 100], [368, 150], [312, 150]]); rough([[332, 150], [332, 122], [348, 122], [348, 150]], 3);
      rough(curve([[196, 156], [214, 140], [262, 142], [276, 124], [290, 128], [280, 142], [274, 158]])); for (const x of [212, 226, 240, 254, 266]) rough([[x, 146], [x - 3, 172]], 3.4);
    },
  };
  // ---------- liquids, worked out point by point: a film whose edge is pushed about by noise, dries darkest along its rim, and runs the way things fall
  const GRID = new Float32Array(4096); seed = 77; for (let i = 0; i < 4096; i++) GRID[i] = rnd();
  const noise = (x, y) => {
    const i = floor(x), j = floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b), k = (j & 63) * 64, m = (j + 1 & 63) * 64, p = GRID[k + (i & 63)], q = GRID[m + (i & 63)];
    return p + (GRID[k + (i + 1 & 63)] - p) * u + (q + (GRID[m + (i + 1 & 63)] - q) * u - p - (GRID[k + (i + 1 & 63)] - p) * u) * v;
  };
  const dist = (a, b) => Math.sqrt(a * a + b * b), rough = (x, y) => noise(x, y) * .55 + noise(x * 2.1 + 9, y * 2.1) * .28 + noise(x * 4.3, y * 4.3 + 5) * .17, step = (a, b, v) => { const t = max(0, min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); }, rim = (d, w) => d > 0 ? Math.exp(-d * d / w / w) : 0;
  const DROPS = Array.from({ length: 26 }, () => { const t = rr(0, TAU), d = .50 + .46 * rnd() ** 1.5, r = .010 + .045 * rnd() ** 4; return [cos(t) * d, sin(t) * d, r, cos(t), sin(t), rr(1, 1.9)]; });
  // each gives [share, tone] at u (-1 to 1 across), v (0 at its cause, 1 at its far end); x, y the same in pixels
  const LIQUID = {
    grease(u, v, x, y) { // before a kitchen or a bin, years of it: a dull film, thickest by the wall, from there a few runs
      const big = rough(x / 60, y / 60) - .5, fine = rough(x / 11, y / 11) - .5, d = .50 - v * 1.05 - u * u * .45 + 1.15 * big + .22 * fine, lane = (x + 26 * noise(y / 46, 3)) / 25, far = .25 + .85 * noise(lane, 40), q = noise(lane, y / 330) + .16 * fine;
      const run = step(.60, .72, q) * (1 - step(far - .22, far, v)) * step(.02, .12, v), spots = step(.80, .85, noise(x / 5.5 + 30, y / 5.5)) * step(-.35, .1, d);
      return [step(0, .34, d) * (.42 + .5 * fine) + .13 * rim(d, .035) + .26 * run + .30 * spots, .35 + .9 * fine - .25 * run];
    },
    splash(u, v, x, y) { // a cup that fell last week: a pale middle, a brown rim, a tongue downhill, drops thrown out from it
      const y_ = v * 2 - 1, big = rough(x / 44, y / 44) - .5, fine = rough(x / 8, y / 8) - .5; let d = .40 - dist((u + .10) * 1.05, y_ + .16) + .42 * big + .03 * fine;
      const along = y_ - .08, thin = .085 * (1 - along * 1.05); if (along > 0) d = max(d, thin * (.6 + noise(y / 17, 8)) - abs(u + .02 - .20 * (noise(y / 36, 21) - .5)));
      let k = step(0, .018, d) * (.20 + .25 * fine) + .40 * rim(d - .012, .020);
      for (const [a, b, r, c, n, long] of DROPS) { const X = u + .10 - a, Y = y_ + .16 - b; if (abs(X) > .12 || abs(Y) > .12) continue; const e = r - dist((X * c + Y * n) / long, -X * n + Y * c) + .008 * fine; k = max(k, step(0, .012, e) * .34 + .22 * rim(e, .010)); }
      return [k, .30 + .5 * rim(d - .012, .03) + fine * .4];
    },
    foot(u, v, x, y) { // what runs down a pole and away from it
      const big = rough(x / 26, y / 34) - .5, fine = rough(x / 7, y / 7) - .5, d = .30 - dist(u * .62, (v - .16) * 1.7) + .34 * big, way = u - .36 * (noise(y / 48, 12) - .5) * v * 2, e = .34 * (1 - v) ** .7 * (.45 + noise(y / 21, 33)) - abs(way) + .20 * big;
      return [step(-.04, .34, d) * .34 + .07 * rim(d, .03) + (v > .1 ? step(0, .16, e) * .30 * (1 - v) * (1 + fine) : 0), .4 + fine];
    },
    wash(u, v, x, y) { // rinsed down to the kerb: the front of the water is sharp, it breaks into fingers, and the high places dry first
      const big = rough(x / 52, y / 60) - .5, fine = rough(x / 9, y / 9) - .5, finger = noise((x + 20 * noise(y / 50, 7)) / 21, y / 420), d = .66 - abs(u) + .62 * big + .05 * fine - .9 * (1 - step(0, .18, v)) - step(.38, .98, v) * (1.25 - 1.35 * finger);
      return [step(0, .02, d) * (.52 + .12 * fine) * (1 - .75 * step(.60, .66, rough(x / 27 + 40, y / 27)) * step(.1, .5, v)) + .10 * rim(d, .02), .2 + .3 * fine];
    },
    tyres(u, v, x, y) { // along x: two wheels, streaked in the way they roll, worn into the pores and gone where the slab is smooth
      const a = min(abs(v - .27), abs(v - .74)), d = .105 - a + .035 * (noise(x / 70, y / 60) - .5), grain = noise(x / 150, y / 2.6) * .6 + noise(x / 60, y / 5 + 20) * .4, patchy = rough(x / 34, y / 20);
      return [step(0, .05, d) * step(.26, .62, grain) * (.25 + .75 * step(.34, .60, patchy)) * .62, .25 + .5 * grain];
    },
    scuff(u, v, x, y) { // rubber and boots at the foot of a wall: short strokes, more towards the ground
      const k = noise(x / 34, y / 2.1) * .65 + noise(x / 11 + 7, y / 3.4) * .35, where = rough(x / 48, y / 22);
      return [step(.60, .74, k) * step(.36, .60, where) * step(0, .25, v) * .75 + .20 * step(.4, .9, v) * where, .2 + .8 * noise(x / 40, y / 3 + 9)];
    },
  };
  // what the rain draws down a wall from a sill: many thin columns, each with its own length, fading out, broken by the roughness of the plaster
  for (const i of [0, 1, 2]) LIQUID['run' + i] = (u, v, x, y) => {
    const X = x + 5 * noise(y / 70, i * 9) + i * 311, wide = noise(X / 17, .5 + i), thin = noise(X / 4.6, y / 900 + 7), long = .22 + .85 * noise(X / 8, 50 + i), q = thin * .6 + wide * .4, pores = .75 + .5 * rough(x / 6, y / 9);
    return [(step(.40, .78, q) * .85 * (1 - step(long * .35, long, v)) + .26 * (1 - step(0, .10, v))) * pores, .35 + .5 * thin];
  };
  LIQUID.rust = (u, v, x, y) => { // from a bolt or a bracket
    const way = u - .30 * (noise(y / 80, 5) - .5), w = .20 + .30 * v, thin = noise(x / 3.6, y / 700), k = Math.exp(-way * way / w / w) * (1 - step(.45, 1, v + .3 * (noise(x / 5, 9) - .5)));
    return [k * (.45 + .75 * step(.35, .75, thin)) * (.7 + .6 * rough(x / 7, y / 11)), .3 + .6 * thin];
  };

  // sixteen hands. The last ones are pens of a finger's width, several names on one spot
  const HANDS = [['KESO', 'can', { lean: .34, climb: .5 }], ['MOTH', 'marker', { pen: 1.5, lean: -.12, tight: .82 }], ['RIVO', 'can', { pen: .6, tight: 1.25, lean: .1 }], ['NULL', 'mop', { pen: 1.25, tight: .9 }],
    ['OKRA', 'marker', { pen: .8, lean: .5, grow: -.5 }], ['DUSK', 'can', { pen: 1.7, tight: .86, lean: 0 }], ['SUDO', 'marker', { pen: 1.1, climb: -.4, tight: .78 }], ['FERN', 'mop', { pen: .8, lean: -.25, grow: .5 }], ['404', 'can', { pen: 1.2, lean: .22 }], ['HEXA', 'can', { pen: .8, grow: .6, lean: .42 }]];
  HANDS.forEach(([t, tool, o], i) => { DRAW['tag' + i] = (w, h) => tag(t, tool, w, h, o); });
  [['can', 1.1], ['marker', 1.5], ['mop', 1], ['can', .6]].forEach(([tool, pen], i) => { DRAW['tag' + (10 + i)] = (w, h) => scrawl(28, h * .62, w - 74, h * .42, tool, pen, h); });
  for (const i of [14, 15]) DRAW['tag' + i] = (w, h) => {
    for (let k = 0; k < 9; k++) { g.save(); g.translate(rr(6, w - 96), rr(16, h - 22)); g.rotate(rr(-.25, .2)); k % 3 ? scrawl(0, 0, rr(40, 74), rr(10, 17), 'marker', rr(1, 2), 99) : tag(['PLUM', 'LOMA', 'GRIT', 'TOFU', 'ROOK', 'SUDO'][(k + i) % 6], 'marker', 84, 30, { pen: rr(1, 1.8), lean: rr(-.2, .5) }); g.restore(); }
  };
  [['MOSS', 1], ['TAKO', 1], ['HUSH', 0], ['ZOOT', 0]].forEach(([t, full], i) => { DRAW['throw' + i] = (w, h) => bubble(t, w, h, full); });

  Lived.paint = function* () {
    const out = new Uint8Array(W * H * 2), c = document.createElement('canvas');
    let n = 0;
    for (const k in CELL) {
      const [X, Y, w, h] = CELL[k], wet = LIQUID[k];
      if (wet) { // nothing at the border of a cell, or its edge would show
        const a = w / 2 + 1, b = h / 2 + 1, half = new Float32Array(a * b * 2); // every second point is worked out, the rest lies between: a quarter of the time, and nobody sees it
        for (let j = 0, o = 0; j < b; j++) for (let i = 0; i < a; i++, o += 2) {
          const u = (i * 2 + .5) / w * 2 - 1, v = (j * 2 + .5) / h, q = wet(u, v, i * 2, j * 2), k = max(0, min(1, q[0] * step(1, .84, abs(u)) * step(1, .93, v)));
          half[o] = k * 255; half[o + 1] = max(0, min(1, q[1])) * k * 255;
        }
        for (let y = 0; y < h; y++) for (let x = 0, o = ((Y + y) * W + X) * 2; x < w; x++, o += 2) {
          const c = ((y >> 1) * a + (x >> 1)) * 2, r = x & 1 ? 2 : 0, d = y & 1 ? a * 2 : 0;
          out[o] = (half[c] + half[c + r] + half[c + d] + half[c + r + d]) / 4; out[o + 1] = (half[c + 1] + half[c + r + 1] + half[c + d + 1] + half[c + r + d + 1]) / 4;
        }
        n++; yield; continue;
      }
      seed = 1000 + n++ * 77; c.width = w; c.height = h; g = c.getContext('2d', { willReadFrequently: true });
      DRAW[k](w, h);
      const D = g.getImageData(0, 0, w, h).data;
      if (D.length < w * h * 4) return null; // the tests have no canvas
      for (let y = 0; y < h; y++) for (let x = 0, i = y * w * 4, o = ((Y + y) * W + X) * 2; x < w; x++, i += 4, o += 2) { out[o] = D[i + 3]; out[o + 1] = D[i] * D[i + 3] / 255; } // the tone is kept times the share, so that the smaller copies mix rightly
      yield;
    }
    c.width = c.height = 0; g = null;
    const E = pc.ADDRESS_CLAMP_TO_EDGE;
    return new pc.Texture(City.app.graphicsDevice, { name: 'marks', width: W, height: H, format: pc.PIXELFORMAT_RG8, mipmaps: true, anisotropy: 8, addressU: E, addressV: E,
      minFilter: pc.FILTER_LINEAR_MIPMAP_LINEAR, magFilter: pc.FILTER_LINEAR, levels: [out] });
  };
};
MARKS();

// ====================================================================== where a place is rough, where it is cared for
{
  const { min, max, hypot, floor, exp } = Math;
  // [rough, busy] by street. South Park, King Street and the waterfront are swept every day; Bryant and the lanes behind it are not
  const STREET = {
    Bryant: [.86, .45], Brannan: [.55, .5], Townsend: [.38, .65], King: [.10, .95], 'The Embarcadero': [.06, .8], '2nd': [.32, .85], '3rd': [.55, .85], '4th': [.6, .9], 'South Park': [.08, .6], Delancey: [.12, .3],
    Taber: [.88, .15], Welsh: [.86, .12], Freelon: [.85, .12], Ritch: [.76, .2], Zoe: [.78, .15], Clyde: [.6, .2], Lusk: [.52, .35], Varney: [.5, .3], Stanford: [.75, .15], Clarence: [.78, .12], Bluxome: [.7, .3],
    Federal: [.62, .15], 'De Boom': [.45, .2], 'Jack London': [.42, .3], Rincon: [.6, .1], Sterling: [1, .1], Colin: [.4, .2], Bayside: [.15, .2], Beale: [.3, .2], Main: [.3, .2],
  };
  const X0 = -360, Z0 = -316, CS = 8, NX = 176, NZ = 82;
  let map = null; // two numbers a square of 8 m
  const hash = (i, j) => { const v = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return v - floor(v); };
  Lived.map = d => {
    if (map) return map;
    const best = new Float64Array(NX * NZ * 3); // nearness, rough, busy: the nearest street counts, out to some 34 m
    for (const [n, L] of d.names) {
      const [r, b] = STREET[Object.keys(STREET).find(k => n.startsWith(k))] || [.4, .4];
      for (const l of L) for (let i = 0; i + 3 < l.length; i += 2) {
        const ax = l[i] / 100, az = l[i + 1] / 100, ex = l[i + 2] / 100 - ax, ez = l[i + 3] / 100 - az, q = ex * ex + ez * ez || 1, cell = (v, o, n) => max(0, min(n - 1, floor((v - o) / CS)));
        for (let j = cell(min(az, az + ez) - 34, Z0, NZ); j <= cell(max(az, az + ez) + 34, Z0, NZ); j++) for (let a = cell(min(ax, ax + ex) - 34, X0, NX); a <= cell(max(ax, ax + ex) + 34, X0, NX); a++) {
          const x = X0 + (a + .5) * CS, z = Z0 + (j + .5) * CS, t = max(0, min(1, ((x - ax) * ex + (z - az) * ez) / q)), w = exp(-(hypot(x - ax - ex * t, z - az - ez * t) ** 2) / 160), o = (j * NX + a) * 3;
          if (w > best[o]) { best[o] = w; best[o + 1] = r; best[o + 2] = b; }
        }
      }
    }
    map = new Uint8Array(NX * NZ * 2);
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
      const o = (j * NX + i) * 3, x = X0 + (i + .5) * CS, z = Z0 + (j + .5) * CS, known = best[o] > .002, b = known ? best[o + 2] : .25;
      let r = known ? best[o + 1] : .35;
      if (z < -262 && x < 470) r = max(r, min(1, (-262 - z) / 14)); // the freeway goes over the block north of Bryant
      if (x > 480) r *= z < -200 ? .8 : .35; // the shore side is new
      r += (hash(i >> 1, j >> 1) - .5) * .30 * min(1, r * 2.2); // one house is looked after, the next is not
      map[(j * NX + i) * 2] = max(0, min(1, r)) * 255; map[(j * NX + i) * 2 + 1] = b * 255;
    }
    return map;
  };
  const read = k => (x, z) => {
    const m = Lived.map(City.d), u = max(0, min(NX - 1.001, (x - X0) / CS - .5)), v = max(0, min(NZ - 1.001, (z - Z0) / CS - .5)), i = u | 0, j = v | 0, a = u - i, b = v - j, q = (j * NX + i) * 2 + k, n = NX * 2;
    return ((m[q] * (1 - a) + m[q + 2] * a) * (1 - b) + (m[q + n] * (1 - a) + m[q + n + 2] * a) * b) / 255;
  };
  Lived.rough = read(0); Lived.busy = read(1);
  // the same map for the shaders of pavements and walls: lvPlace(place) = rough, busy
  Lived.DECL = `
    #ifndef LV_DECL
    #define LV_DECL
      uniform sampler2D lv_map;
      vec2 lvPlace(vec2 p) { return textureLod(lv_map, (p - vec2(${X0}.0, ${Z0}.0)) * vec2(${(1 / (NX * CS)).toFixed(8)}, ${(1 / (NZ * CS)).toFixed(8)}), 0.0).rg; }
    #endif`;
  Lived.start = dev => { // on the page, before the first of these shaders is made
    const E = pc.ADDRESS_CLAMP_TO_EDGE, F = pc.FILTER_LINEAR;
    dev.scope.resolve('lv_map').setValue(Tex.sent(new pc.Texture(dev, { name: 'rough places', width: NX, height: NZ, format: pc.PIXELFORMAT_RG8, mipmaps: false, minFilter: F, magFilter: F, addressU: E, addressV: E, levels: [Lived.map(City.d).slice()] })));
  };
}

// ====================================================================== the marks themselves
{
  const { sin, cos, abs, min, max, floor, hypot, round, ceil } = Math, TAU = Math.PI * 2;
  const FAR = Lived.FAR = [95, 130]; // whole up to there, gone there
  let K = null;
  const stat = Lived.stats = {}, add = name => { const k = name.replace(/\d+$/, ''); stat[k] = (stat[k] || 0) + 1; };
  const stream = s => { s = abs(s * 7919 | 0) % 2147483646 + 1; const f = () => (s = s * 16807 % 2147483647) / 2147483647; f(); f(); return f; };

  // colours: 128 leaves what is under it as it is, 0 is black, 255 twice as bright. Two for each mark: [first, second]
  const DIRT = [[70, 67, 62], [46, 43, 40]], OIL = [[62, 58, 54], [48, 45, 42]], COFFEE = [[104, 84, 62], [66, 50, 38]], WET = [[82, 82, 84], [82, 82, 84]], RUST = [[150, 84, 40], [120, 62, 30]], SPLIT = [[66, 62, 58], [40, 38, 36]], CHIPS = [[[150, 143, 132], [84, 78, 70]], [[214, 206, 190], [110, 102, 92]]];
  const PAPER = [[216, 211, 198], [90, 78, 64]], TORN = [[176, 168, 146], [74, 66, 60]], LEAVES = [[142, 114, 76], [96, 74, 51]], BLOWN = [[168, 150, 120], [80, 65, 50]], WEED = [[84, 100, 50], [44, 58, 28]], BIRD = [[196, 197, 192], [150, 152, 148]], RIM = [[62, 58, 54], [104, 66, 40]];
  // paints as they come out of a can. On a dark wall only the pale ones can be seen
  const INK = [[20, 20, 22], [24, 24, 26], [32, 32, 36], [44, 42, 44], [20, 20, 22], [118, 34, 30], [34, 48, 104], [120, 122, 126]], LIGHT = [[238, 238, 236], [206, 208, 210], [178, 182, 186], [226, 222, 206]]; // black and silver cans, most of them; colours are rare and bleach first
  const FILL = [[[206, 209, 212], [22, 22, 24]], [[230, 230, 228], [30, 38, 84]], [[196, 152, 160], [62, 32, 56]], [[138, 170, 186], [26, 34, 58]], [[214, 212, 206], [24, 24, 26]], [[212, 212, 210], [92, 34, 32]]];

  // four corners, the lower left one first, against the clock as one looks at them. k: how strong, 0..1. crisp: a mark with edges (paint, paper), not a stain
  // The place in the picture is kept in its pixels. rows: the wall has a relief, 1 = brick, 2 = slats; rows.at(y) counts its courses. The count goes on top of the picture's own number, in steps of 1/64
  const quad = (B, P, uv, [c, c2], k, crisp, rows) => {
    const low = rows ? floor(min(...P.map(p => rows.at(p[1])))) : 0, U = u => round(u * 2048) + (rows ? rows.kind * 4096 : 0), V = (v, y) => round(v * 1024) + (rows ? 2048 * round((rows.at(y) - low) * 64) : 0);
    const at = B.p.length / 3, col = [c[0], c[1], c[2], round(max(0, min(1, k)) * 127) + (crisp ? 128 : 0)];
    P.forEach((p, i) => B.v(p[0], p[1], p[2], c2[0] / 255, c2[1] / 255, c2[2] / 255, U(i === 0 || i === 3 ? uv[0] : uv[2]), V(i < 2 ? uv[1] : uv[3], p[1]), col));
    B.i.push(at, at + 1, at + 2, at, at + 2, at + 3);
  };

  // ---------- on the pavement. (x, z): the middle; (dx, dz): the way the picture's lower edge points; w, l: size across and along that way.
  // False where any part of it would leave the pavement, climb a ramp or go into a house. touch: its lower edge may touch a wall
  const ramp = (x, z, r) => { for (const q of Street.ramps || []) { const a = q.x - x, b = q.z - z; if (a < r && a > -r && a * a + b * b < r * r) return true; } return false; }, level = (x, z) => City.surf(x, z) === 1 && City.kerbed(x, z) && !Street.inBld(x, z);
  const lay = (x, z, dx, dz, w, l, name, c, k, { crisp = false, flip = false, touch = false, yard = false } = {}) => { // yard: on asphalt off the street
    if (ramp(x, z, 1.3 + hypot(w, l) / 2)) return false;
    const nu = max(1, ceil(w / 1.5)), nv = max(1, ceil(l / 1.5)), n = nu + 1, P = [], [u0, v0, u1, v1] = Lived.uv(name, flip), U = t => u0 + (u1 - u0) * t, V = t => v0 + (v1 - v0) * t;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = (i / nu - .5) * w, v = (.5 - j / nv) * l, X = x + dz * u + dx * v, Z = z - dx * u + dz * v;
      if (!level(X, Z) && !(touch && j === 0) && !yard) return false;
      P.push([X, City.ground(touch && j === 0 ? X - dx * .3 : X, touch && j === 0 ? Z - dz * .3 : Z) + .027, Z]);
    }
    if (P.some(p => abs(p[1] - P[0][1]) > .1 * hypot(w, l) + .02)) return false; // over a kerb or a step
    const B = K.buf('marks', x, z);
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const q = j * n + i; quad(B, [P[q], P[q + 1], P[q + 1 + n], P[q + n]], [U(i / nu), V(j / nv), U((i + 1) / nu), V((j + 1) / nv)], c, k, crisp); }
    add(name); return true;
  };

  // ---------- what was reported to the city (reports.js). Tags on shops and other business houses: each goes to the wall nearest to the reported place. [wall] -> how often
  // Called while the list of the walls is still there (clutter.js); Lived.face comes later
  const marked = Lived.marked = [], told = new Map(), reported = F => told.get(F) || 0; Lived.assign = d => {
    { told.clear(); const list = window.Reports ? Reports.shown(d.reports, 'tagWall') : [], L = Walls.seen().filter(F => F.L > 3); const room = F => { if (F.bare_ === undefined) { let n = 0; for (let i = 1; i < 12; i++) { const u = F.L * i / 12, g = F.ground(u), a = Walls.stands(F, u - .3, g + 1.0), c = Walls.stands(F, u + .3, g + 1.5); if (a && c && a[1] < 3 && c[1] < 3 && abs(a[0] - c[0]) < .03) n++; } F.bare_ = n; } return F.bare_ > 1; }; // glass from end to end cannot be sprayed
      for (const p of list) { let b = null, m = 40; for (const F of L) { const u = max(1, min(F.L - 1, (p.x - F.x) * F.tx + (p.z - F.z) * F.tz)), x = F.x + F.tx * u, z = F.z + F.tz * u, e = hypot(x - p.x, z - p.z) + (City.surf(x + F.nx * 1.2, z + F.nz * 1.2) === 1 ? 0 : 12); if (e < m && room(F)) { m = e; b = F; } } if (b) told.set(b, (told.get(b) || 0) + p.n); } }
  };
  // ---------- on a wall: called by walls.js when the wall has been scanned and dressed.
  // W: { F the wall, L its length, near (0 on the street, more behind it), openings, gates, hung (what walls.js hung up: [kind, u, y]), r random numbers, g0 the ground, top, full (top is the roof line),
  //      bare(u0, u1, y0, y1, slack): how far out the bare wall stands there or null, depth(u, y), colour(u, y), P(u, y, o) }
  Lived.face = W => {
    const { F, L, r, bare } = W, R = Lived.rough(F.x + F.tx * L / 2 + F.nx, F.z + F.tz * L / 2 + F.nz), lane = W.near > 0, B = K.buf('marks', F.mx, F.mz);
    const rr = (a, b) => a + r() * (b - a), pick = l => l[floor(r() * l.length)], ground = u => F.ground(max(0, min(L, u))), some = (name, n) => name + floor(r() * n);
    const course = /^f_p?brick_blank/.test(F.skin) ? { kind: 1, at: y => 600 - y / .075 } : null; // buildings.js counts its courses from sea level
    const put = (u0, u1, y0, y1, o, name, c, k, crisp, tilt = 0, rows = course) => { const t = tilt * (u1 - u0) / 2; quad(B, [W.P(u0, y0 - t, o + .006), W.P(u1, y0 + t, o + .006), W.P(u1, y1 + t, o + .006), W.P(u0, y1 - t, o + .006)], Lived.uv(name), c, k, crisp, crisp ? rows : null); add(name); };
    const lum = (u, y) => { const c = W.colour(u, y); return c[0] * .3 + c[1] * .55 + c[2] * .15; }, paint = (u, y) => { const c = lum(u, y) < 96 || r() < .16 ? pick(LIGHT) : pick(INK); return [c, c]; };
    const size = () => { const k = r(); return k < .52 ? rr(.24, .55) : k < .90 ? rr(.65, 1.25) : rr(1.6, 2.6); }; // many small ones, a few that take the wall
    // Tags and big letters stand on the streets only where they were reported; in the alleys, where few people report, half of what there was is still made up [assumed]
    const real = reported(F), tended = real ? .4 + .25 * min(6, real) : lane ? (r() < .34 ? .1 : .6) : 0; if (real) add('reported wall'); const before = (stat.tag || 0) + (stat.throw || 0);

    // dirt that hangs from sills, vents and the top of the wall
    const hang = (u0, u1, y, l, gap, name, c, k) => { const p = bare(u0 + .1, u1 - .1, y - gap - l, y - gap, .02); if (p !== null) put(u0, u1, y - l, y, p, name, c, k, false); };
    for (const o of W.openings) if (!o.foot && o.y0 < W.g0 + 11 && r() < .20 + .5 * R) hang(o.u0 - .05, o.u1 + .05, o.y0 - .08, rr(.45, 1.5), .28, some('run', 3), DIRT, rr(.25, .6) + .25 * R);
    // most water leaves a sill at its two ends
    for (const o of W.openings) if (!o.foot && o.y0 < W.g0 + 9) for (const u of [o.u0 - .04, o.u1 + .04]) if (r() < .25 + .35 * R) { const w = rr(.10, .19), p = bare(u - .1, u + .1, o.y0 - .75, o.y0 - .25, .02); if (p !== null) put(u - w / 2, u + w / 2, o.y0 - rr(.5, 1.5), o.y0 - .03, p, some('run', 3), DIRT, rr(.35, .8), false); }
    // the free corner of a house, as high as a hand truck, a bumper or a dustbin reaches: knocked off in small pieces, paint gone, the plaster showing
    for (const s of [0, 1]) {
      const U = s ? L : 0, q = F.at(s ? L + .35 : -.35, 0, -.35); if (L < 2.5 || Street.inBld(q[0], q[2]) || r() > .35 + .5 * R) continue;
      const g = ground(U), y0 = g + rr(.08, .3), y1 = y0 + rr(.6, 1.5), w = rr(.09, .17), a = s ? L - w : 0, b = a + w, p = bare(max(.01, a), min(L - .01, b), y0, y1, .02); if (p === null) continue;
      const T = [W.P(a, y1, p + .006), W.P(a, y0, p + .006), W.P(b, y0, p + .006), W.P(b, y1, p + .006)]; // the picture's lower edge along the corner
      quad(B, s ? [T[2], T[3], T[0], T[1]] : T, Lived.uv('chips'), lum(max(.1, a), y0 + .5) > 110 ? CHIPS[0] : CHIPS[1], rr(.6, .95), true); add('chips');
    }
    for (const [kind, u, y] of W.hung) if (kind === 'vent' && r() < .55) hang(u - .17, u + .17, y, rr(.5, 1.2), .12, r() < .6 ? 'rust' : 'run1', RUST, rr(.35, .8));
    if (W.full) for (let i = 0, n = round(L / 7 * (.4 + R)); i < n; i++) { const w = rr(1.2, 3.4), u = rr(0, L - w); if (u > 0 && w < L) hang(u, u + w, W.top - .1, rr(.9, 2.6), .06, some('run', 3), DIRT, rr(.25, .65)); }

    // roller shutters are painted first: they are smooth, and nobody looks at night
    for (const q of W.gates) {
      const g = ground(q.u), o = W.depth(q.u, g + 1.4), h = min(q.h, 2.7), dark = o !== null && lum(q.u, g + 1.2) < 70, slats = { kind: 2, at: y => (2.83 - (y - q.y) / q.s) / .075 }; if (o === null) continue; // 7.5 cm each, see groundTex in textures.js
      if (r() < R * R * .9 * tended) { const w = min(q.w - .3, h * 1.7); put(q.u - w / 2, q.u + w / 2, g + .25, g + .25 + w / 2, o, some('throw', 4), pick(FILL), rr(.8, 1), true, rr(-.03, .03), slats); }
      for (let i = 0, n = floor(R * 4 * tended + r()); i < n; i++) { const w = min(q.w - .4, size()), u = q.u + rr(-.5, .5) * (q.w - w - .2), y = g + rr(.6, max(.7, h - w / 2 - .3)), c = dark ? pick(LIGHT) : pick(INK); put(u - w / 2, u + w / 2, y, y + w / 2, o, some('tag', 16), [c, c], i < n / 3 ? rr(.25, .5) : rr(.7, 1), true, rr(-.08, .08), slats); }
      put(q.u - q.w / 2, q.u + q.w / 2, g + .02, g + .42, o, 'scuff', DIRT, rr(.4, .9), false);
    }

    // big letters, then names round them: one brings the next. Where hands reach
    const spot = (w, h, y0, y1) => { if (w + .3 < L) for (let i = 0; i < (real ? 40 : 9); i++) { const u = rr(w / 2 + .1, L - w / 2 - .1), y = ground(u) + rr(y0, y1), p = bare(u - w / 2, u + w / 2, y, y + h, .03); if (p !== null) return [u, y, p]; } return null; };
    if (L > 4 && r() < (real ? .10 * real : R * R * L / (lane ? 16 : 34) * tended)) { const w = rr(2.3, 3.5), q = spot(w, w / 2, .3, .8); if (q) put(q[0] - w / 2, q[0] + w / 2, q[1], q[1] + w / 2, q[2], some('throw', 4), lum(q[0], q[1] + .5) < 80 ? FILL[0] : pick(FILL), rr(.75, 1), true, rr(-.04, .04)); }
    for (let left = real ? min(9, 1 + real) : tended ? floor(L * R ** 1.6 * .50 * tended + r() * .9) : 0, miss = 0; left > 0; left--) {
      const w = miss ? rr(.3, .9) : real ? max(.6, size()) : size(), q = spot(w, w / 2, w < .6 ? 1.05 : max(.35, 1.1 - w * .4), w < .6 ? 1.6 : 1.5); if (!q) { if (++miss > (real ? 8 : 3)) break; continue; }
      put(q[0] - w / 2, q[0] + w / 2, q[1], q[1] + w / 2, q[2], some('tag', 16), paint(q[0], q[1] + .2), real ? rr(.7, 1) : r() < .55 ? rr(.16, .45) : rr(.6, .95), true, rr(-.10, .10)); // more than half are old and bleached; what somebody reports is not
      for (let m = floor(r() * 4); m > 0; m--) { const v = size() * .7, u = q[0] + rr(-1, 1) * (w + v) * .45, y = q[1] + rr(-.3, .5), p = u - v / 2 > .1 && u + v / 2 < L - .1 ? bare(u - v / 2, u + v / 2, y, y + v / 2, .03) : null; if (p !== null) { put(u - v / 2, u + v / 2, y, y + v / 2, p, some('tag', 16), paint(u, y), rr(.6, 1), true, rr(-.12, .12)); left--; } }
    }
    if (real) marked.push(['tagWall', F.mx + F.nx, F.mz + F.nz, (stat.tag || 0) + (stat.throw || 0) - before]);
    if (L > 5 && r() < R * .55 * tended) { const w = rr(1.5, 1.75), q = spot(w, w * .75, .8, 1.15); if (q) put(q[0] - w / 2, q[0] + w / 2, q[1], q[1] + w * .75, q[2], 'torn', TORN, rr(.6, .9), true); } // paper that was pasted and torn off again
    // by doors: stickers at the height of the hand, dirt from hands, black heels and wheels at the bottom
    for (const o of W.openings) if (o.foot && o.w < 5.5) for (const s of [-1, 1]) {
      const u = s < 0 ? o.u0 - .3 : o.u1 + .3, y = o.y0; if (r() > .25 + .6 * R) continue;
      const a = bare(u - .15, u + .15, y + 1.15, y + 1.5, .03), b = bare(u - .22, u + .22, y + .14, y + .3, .03);
      if (a !== null) r() < R ? put(u - .2, u + .2, y + 1.12, y + 1.42, a, 'stickers', [PAPER[0], [22, 22, 24]], rr(.7, 1), true) : put(u - .14, u + .14, y + .85, y + 1.4, a, 'run2', DIRT, rr(.2, .5), false);
      if (b !== null) put(u - .3, u + .3, y + .06, y + .5, b, 'scuff', DIRT, rr(.3, .8), false);
    }
    if (/flat|conc|pbrick|ground$/.test(F.skin)) for (let i = 0, n = floor(L / 9 * (.3 + R) + r()); i < n; i++) { const w = rr(.8, 1.7), h = w * .62, q = spot(w, h, .5, 2.4); if (q) put(q[0] - w / 2, q[0] + w / 2, q[1], q[1] + h, q[2], r() < .5 ? 'crack' : 'crack2', SPLIT, rr(.14, .38), true); } // cracks in plaster and concrete

    // along the foot: leaves and paper where the wind lets them drop, most in corners; weeds where nobody pulls them
    let calm = r();
    for (let u = .3; u < L - 1.2;) {
      const m = min(L - .1, u + rr(1.6, 3.4)), c = (u + m) / 2, end = 1 - min(1, u / 3, (L - m) / 3), g = ground(c), o = bare(u + .1, m - .1, g + .13, g + .4, .4), kind = r(); calm = calm * .5 + r() * .5;
      if (o !== null) {
        const heap = (d, name, col) => lay(F.x + F.tx * c + F.nx * (o + d / 2 + .02), F.z + F.tz * c + F.nz * (o + d / 2 + .02), -F.nx, -F.nz, m - u, d, name, col, rr(.75, 1), { crisp: true, flip: r() < .5, touch: true });
        if (kind < .14 + .4 * end * calm + .12 * R) heap(rr(.32, .6), 'drift', LEAVES); else if (kind < .18 + .5 * end * calm + .42 * R) heap(rr(.35, .6), 'drift2', BLOWN);
        if (r() < .02 + .6 * R * R + (lane ? .15 : 0)) put(u, m, g + .005, g + .005 + rr(.10, .24), o + .02, 'weeds', WEED, rr(.7, 1), true);
      }
      u = m + rr(0, 1.6) * (1.2 - R);
    }
  };

  // ---------- on the pavements, each with its cause
  Lived.ground = function* (d) {
    const r = stream(17.3), rr = (a, b) => a + r() * (b - a), pick = l => l[floor(r() * l.length)], [x0, x1, z0, z1] = d.play, inPlay = (x, z) => x > x0 && x < x1 && z > z0 && z < z1, CRISP = { crisp: true };
    const kerbBy = (x, z) => { const g = Street.kerbAt(x, z, 0); return g && g.d < 6.5 ? g : null; }, turned = (x, z, w, name, c, k, o) => { const t = r() * TAU; return lay(x, z, cos(t), sin(t), w, w, name, c, k, o); };
    // before doors: trodden, at kitchens greasy, now and then rinsed down to the kerb
    for (const s of City.shops || []) {
      if (!inPlay(s.x, s.z)) continue; const R = Lived.rough(s.x, s.z), food = /^(cafe|restaurant|bar|market)$/.test(s.kind), at = (o, a = 0) => [s.x + s.nx * o + s.nz * a, s.z + s.nz * o - s.nx * a], n = [s.nx, s.nz];
      lay(...at(1.05), ...n, rr(1.5, 2.1), 1.9, 'grease', OIL, food ? rr(.4, .75) : rr(.12, .35));
      if (food && r() < .2) { const g = Street.kerbAt(...at(2), 0), l = g ? min(3.6, g.d + 1.7) : 0; if (l > 2) lay(...at(l / 2 + .12), ...n, min(l * .9, rr(2.2, 3)), l, 'wash', WET, rr(.6, .9)); }
      if (food && r() < .55) lay(...at(rr(1.2, 2.6), rr(-1.6, 1.6)), ...n, 1.3, 1.3, 'splash', COFFEE, rr(.5, .9));
      if (r() < .55 * R) { const w = rr(1.1, 1.6); lay(...at(rr(.8, 2.4), rr(-2.4, 2.4)), ...n, w, w, 'litter2', PAPER, rr(.7, 1), CRISP); }
    }
    yield;
    // at the foot of everything that stands by the kerb
    for (const [kind, x, , z] of City.hw || []) {
      const g = inPlay(x, z) && kerbBy(x, z); if (!g) continue; const R = Lived.rough(x, z), n = [g.nx, g.nz];
      if (/^(lamp|signal|sign|utility|trolleypole|ocs|meter|namepost|stop|hydrant)$/.test(kind)) {
        const thin = /meter|sign$|namepost/.test(kind), w = thin ? rr(.32, .5) : rr(.55, .9), l = min(w * 2, (g.d - .12) / .82);
        if (r() < (thin ? .3 : .5) + .3 * R) lay(x + n[0] * l * .32, z + n[1] * l * .32, ...n, w, l, 'foot', kind === 'hydrant' ? RIM : OIL, rr(.35, .8));
        if (R > .25 && r() < (kind === 'utility' ? .35 : kind === 'lamp' ? .12 * R : 0)) turned(x - n[0] * .95 + n[1] * rr(-1, 1), z - n[1] * .95 - n[0] * rr(-1, 1), 1.7, 'drops', BIRD, rr(.6, .95));
      } else if (/^(bin|bigbelly|binPark)$/.test(kind)) {
        lay(x + n[0] * .1, z + n[1] * .1, ...n, 1.7, 1.7, 'grease', OIL, rr(.45, .9)); if (r() < .7) lay(x + n[1] * rr(-.7, .7), z - n[0] * rr(-.7, .7), ...n, 1.2, 1.2, 'splash', COFFEE, rr(.6, 1));
        if (r() < .25 + .7 * R) turned(x + rr(-.3, .3), z + rr(-.3, .3), 1.5, 'litter2', PAPER, rr(.8, 1), CRISP);
      } else if (/^(bench|table|shelter|newsrack)$/.test(kind) && r() < .3 + .5 * R) turned(x + n[0] * .5, z + n[1] * .5, 1.5, 'litter2', PAPER, rr(.7, 1), CRISP);
    }
    yield;
    // trees: big ones have lifted the slabs, all of them drop leaves in December
    let nt = 0;
    for (const [X, Z, , tall] of d.trees) {
      const x = X / 100, z = Z / 100; if (!(++nt & 255)) yield; if (!inPlay(x, z) || City.surf(x, z) !== 1 || !kerbBy(x, z)) continue;
      if (tall > 6.5 && r() < .30 + .35 * Lived.rough(x, z)) turned(x, z, 2.6, 'roots', SPLIT, rr(.6, .95), CRISP);
      if (r() < .45) turned(x + rr(-.8, .8), z + rr(-.8, .8), 2.1, r() < .5 ? 'leaves' : 'leaves2', LEAVES, rr(.7, 1), { crisp: true, flip: r() < .5 });
    }
    // out of garages and over the pavement
    for (const q of Buildings.doors || []) if (q.kind === 'roll' && inPlay(q.x, q.z)) { const g = Street.kerbAt(q.x + q.nx, q.z + q.nz, 0), l = min(5, g ? g.d + .8 : 2.6); if (l > 1.4) lay(q.x + q.nx * (l / 2 + .15), q.z + q.nz * (l / 2 + .15), q.nz, -q.nx, l, 2.1, 'tyres', DIRT, rr(.5, .9)); }
    yield;
    // along the kerbs: what fell and stayed, slabs that broke
    for (const Lk of d.kerb) for (let i = 0, left = 4; i + 3 < Lk.length; i += 2) {
      const ax = Lk[i] / 100, az = Lk[i + 1] / 100, ex = Lk[i + 2] / 100 - ax, ez = Lk[i + 3] / 100 - az, l = hypot(ex, ez); if (l < .1) continue;
      for (; left < l; left += rr(3.4, 6.4)) {
        const x = ax + ex * left / l, z = az + ez * left / l, g = inPlay(x, z) && Street.kerbAt(x, z, 0); if (!g) continue;
        const R = Lived.rough(x, z), o = rr(.75, 2.6), X = g.x - g.nx * o, Z = g.z - g.nz * o, k = r();
        if (k < .40 * R) continue; /* paper on the pavement lies where it was reported, see below */
        if (k < .14 + .56 * R) { const w = rr(1.3, 2.4); lay(X, Z, g.nx, g.nz, w, w * .62, r() < .5 ? 'crack' : 'crack2', SPLIT, rr(.5, .9), { crisp: true, flip: r() < .5 }); }
        else if (k < .24 + .60 * R) turned(X, Z, rr(1, 1.5), r() < .5 ? 'splash' : 'grease', OIL, rr(.25, .6));
      }
      left -= l;
    }
    yield;
    // under the things that stand about (clutter.js)
    for (const [x, z, nx, nz, what, w] of window.Clutter && Clutter.spots || []) {
      const at = (o, a = 0) => [x + nx * o + nz * a, z + nz * o - nx * a], n = [nx, nz];
      if (what === 'wash') { lay(...at(1.1), ...n, 1.7, 2.0, 'wash', WET, .85); continue; }
      if (what === 'wait') { turned(x, z, 1.4, r() < .5 ? 'litter2' : 'litter', PAPER, rr(.7, 1), CRISP); lay(x, z, ...n, 1.1, 1.1, 'splash', COFFEE, rr(.5, .9)); continue; }
      if (what === 'fuel') { for (const a of [-1.5, 1.5]) turned(...at(a, rr(-.6, .6)), rr(1.6, 2.2), 'grease', OIL, rr(.6, .95), { yard: true }); lay(...at(1.5), nz, -nx, 4.6, 2.0, 'tyres', DIRT, .8, { yard: true }); continue; }
      const wet = /kitchen|bakery|bulk|carts|bags/.test(what); lay(...at(1.0), ...n, min(w, 2.6), 1.8, 'grease', OIL, wet ? rr(.6, .95) : rr(.25, .5)); if (wet) for (let i = 0; i < 2; i++) lay(...at(1.15, rr(-.4, .4) * w), ...n, .7, 2.0, 'foot', OIL, rr(.5, .9));
      if (r() < .5) turned(...at(rr(.6, 1.6), rr(-.6, .6) * w), rr(1.3, 1.8), r() < .5 ? 'litter2' : 'litter', PAPER, rr(.7, 1), { crisp: true, flip: r() < .5 });
    }
    yield;
    // loose rubbish that was reported: two or three spills of paper and wrappers within a few steps, more the more often
    const L_ = k => window.Reports ? Reports.shown(d.reports, k) : [], own = p => stream(p.x * 1.37 + p.z * 7.77 + 911); /* for the tests */ Lived.lost = 0;
    for (const p of L_('loose')) {
      const q = own(p); let n = 0, want = 2 + (p.n > 1) + (p.n > 3); if (!inPlay(p.x, p.z)) { Lived.lost++; continue; }
      for (let t = 0; t < 60 && n < want; t++) { const g = q() * TAU, e = (n ? 3 : 1) + t * .45, a = p.x + cos(g) * e, b = p.z + sin(g) * e, K_ = Street.kerbAt(a, b, 0); let X = a, Z = b; if (City.surf(a, b) !== 1) { if (!K_) continue; const o = .8 + q() * 1.4; X = K_.x - K_.nx * o; Z = K_.z - K_.nz * o; } const w = 1.2 + q() * .8; if (lay(X, Z, cos(g), sin(g), w, w, q() < .55 ? 'litter' : 'litter2', PAPER, .7 + .3 * q(), CRISP)) { n++; add('reported litter'); } }
      if (n) { add('reported loose'); marked.push(['loose', p.x, p.z]); } else Lived.lost++;
    }
    yield;
    // tags on what stands in the street, each on the thing that was named: the nearest one of its kind that has none yet
    { const ROUND = { lamp: .108, lampS: .108, twin: .134, trolleypole: .128, ocs: .133, signal: .078, signalWide: .132, utility: .196, hydrant: .112, hydrantHP: .142, bin: .325 }, BOX = { cabinet: [.545, .368, .35, 1.45], utilbox: [.578, .334, .14, .92], mailbox: [.285, .272, .36, .92] };
      const S = (Clutter.told && Clutter.told.things || []).filter(s => ROUND[s[0]] || BOX[s[0]]), used = new Set(), face = s => { const g = Street.kerbAt(s[1], s[3], 0); return g ? Math.atan2(g.nx, g.nz) : 0; }, /* the first one towards the road, where drivers see it */ NAMED = { tagPole: /^(lamp|lampS|twin|trolleypole|ocs|signal|signalWide|utility)$/, tagBox: /^(cabinet|utilbox)$/, tagMail: /^mailbox$/, tagHydrant: /^hydrant/, tagBin: /^bin$/ };
      for (const k in NAMED) for (const p of L_(k)) {
        const s = S.filter(s => NAMED[k].test(s[0]) && !used.has(s) && hypot(s[1] - p.x, s[3] - p.z) < 45).sort((a, b) => hypot(a[1] - p.x, a[3] - p.z) - hypot(b[1] - p.x, b[3] - p.z))[0]; if (!s) { Lived.lost++; continue; } used.add(s); add('reported ' + k); marked.push([k, s[1], s[3]]);
        const q = own(p), B = K.buf('marks', s[1], s[3]), R = ROUND[s[0]], pale = s[0] === 'utility' || k === 'tagBin' || k === 'tagMail' || s[5] && s[5][0] + s[5][1] + s[5][2] < 350, inks = pale ? LIGHT : INK;
        for (let i = 0, n = min(4, 1 + p.n); i < n; i++) {
          const c = inks[floor(q() * inks.length)], uv = Lived.uv('tag' + floor(q() * 16)), strong = .7 + .3 * q();
          if (R) { // round it, in narrow strips
            const low = /hydrant/.test(s[0]) ? .16 : k === 'tagBin' ? .16 : .95, room = /hydrant/.test(s[0]) ? .30 : k === 'tagBin' ? .55 : 1.0, w = min(R * 2.5, k === 'tagBin' ? .5 : .30), h = w * .52, y = low + (room - h) * (i + q() * .6) / n, g0 = face(s) + (i & 1 ? Math.PI : 0) + (q() - .5) * 1.6, m = 6, at = (j, u) => { const g = g0 + (j / m - .5) * w / R; return [s[1] + sin(g) * R, s[2] + u, s[3] + cos(g) * R]; };
            for (let j = 0; j < m; j++) { const a = uv[0] + (uv[2] - uv[0]) * j / m, b = uv[0] + (uv[2] - uv[0]) * (j + 1) / m; quad(B, [at(j, y), at(j + 1, y), at(j + 1, y + h), at(j, y + h)], [a, uv[1], b, uv[3]], [c, c], strong, true); }
          } else { // on one of its four sides
            const [ha, ho, y0, y1] = BOX[s[0]], side = (i + floor(q() * 2)) % 4, half = side & 1 ? ho : ha, w = min(half * 1.7, .35 + .5 * q()), h = w * .5, u = (half * 1.9 - w) * (q() - .5), y = y0 + (y1 - y0 - h) * q(), C = cos(s[4]), N = sin(s[4]), [oa, oo] = [[0, 1], [1, 0], [0, -1], [-1, 0]][side], out = side & 1 ? ha : ho, P = (v, t) => { const a = oa * out + oo * v, o = oo * out - oa * v; return [s[1] + C * a + N * o, s[2] + t, s[3] - N * a + C * o]; };
            quad(B, [P(u - w / 2, y), P(u + w / 2, y), P(u + w / 2, y + h), P(u - w / 2, y + h)], uv, [c, c], strong, true);
          }
          add('reported tag');
        }
      }
    }
    yield;
    // children on South Park
    for (const [x, z, t] of [[84, -149.6, .4], [122, -151, 0], [170, -150.5, .3], [150, -166.5, 2.9]]) lay(x, z, cos(t), sin(t), 3.4, 1.7, 'chalk', pick([[[250, 226, 236], PAPER[0]], [[226, 240, 252], PAPER[0]], [[250, 244, 200], PAPER[0]]]), .8, CRISP);
    delete Buildings.doors;
  };
  Lived.begin = kit => { K = kit; }; // before either of the two

  Lived.material = map => {
    const m = new pc.ShaderMaterial({ uniqueName: 'marks', attributes: { aPosition: pc.SEMANTIC_POSITION, aSecond: pc.SEMANTIC_NORMAL, aUv: pc.SEMANTIC_TEXCOORD0, aFirst: pc.SEMANTIC_COLOR },
      vertexGLSL: `attribute vec3 aPosition; attribute vec3 aSecond; attribute vec2 aUv; attribute vec4 aFirst; uniform mat4 matrix_viewProjection; uniform vec3 view_position; uniform vec2 mk_far;
        varying vec2 vU; varying vec3 vA; varying vec3 vB; varying vec2 vK; varying vec2 vP; varying vec2 vR;
        void main(void) {
          float a = floor(aFirst.a * 255.0 + 0.5), crisp = step(127.5, a);
          vec2 q = floor(aUv / vec2(4096.0, 2048.0)); vU = (aUv - q * vec2(4096.0, 2048.0)) / vec2(2048.0, 1024.0); vR = vec2(q.x, q.y / 64.0); vA = aFirst.rgb * 2.0; vB = aSecond * 2.0; vP = vec2(aPosition.x + aPosition.z * 0.73, aPosition.y * 1.3 + aPosition.z * 0.51);
          vK = vec2((a - crisp * 128.0) / 127.0 * clamp((mk_far.y - distance(aPosition, view_position)) / (mk_far.y - mk_far.x), 0.0, 1.0), crisp);
          gl_Position = matrix_viewProjection * vec4(aPosition, 1.0);
        }`,
      fragmentGLSL: `uniform sampler2D mk_map; uniform sampler2D gd_noise; varying vec2 vU; varying vec3 vA; varying vec3 vB; varying vec2 vK; varying vec2 vP; varying vec2 vR;
        void main(void) {
          vec2 m = texture2D(mk_map, vU).rg, e = fwidth(vU) * vec2(2048.0, 1024.0); float a = m.r, t = clamp(m.g / max(a, 0.02), 0.0, 1.0), n = texture2D(gd_noise, vP * 1.7).b * 0.6 + texture2D(gd_noise, vP * 0.31).r * 0.4;
          float zoom = clamp(1.0 / max(max(e.x, e.y), 0.05), 1.0, 7.0); // points of the picture that one pixel covers: from close by, paint and paper keep their edges
          a = mix(a * (0.72 + 0.56 * n), clamp((a - 0.5) * zoom + 0.5, 0.0, 1.0) * (1.0 - 0.75 * smoothstep(0.60, 0.72, n)), vK.y);
          if (vR.x > 0.5) { // paint misses the joints of a brick wall and the shaded underside of every slat
            float f = fract(vR.y), fw = fwidth(vR.y), groove = smoothstep(0.70 - fw, 0.76 + fw, f) * (1.0 - smoothstep(0.97, 1.0, f)); a *= 1.0 - (vR.x > 1.5 ? 0.55 : 0.70) * mix(groove, 0.24, smoothstep(0.25, 0.7, fw));
          }
          gl_FragColor = vec4(mix(vec3(1.0), mix(vA, vB, t), min(a, 1.0) * vK.x) * 0.5, 1.0);
        }` });
    m.name = 'marks'; m.blendType = pc.BLEND_MULTIPLICATIVE2X; m.depthWrite = false; m.depthBias = -4; m.slopeDepthBias = -4; m.setParameter('mk_far', FAR); m.setParameter('mk_map', map); m.update();
    return m;
  };
}
