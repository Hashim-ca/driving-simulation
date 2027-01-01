// All plant life: street trees, palms, shrubs, beds, lawns, tree wells and fallen leaves, as they stand in San Francisco on 22 December.
//   Plants.build(d, kit)         grows the tree and shrub models, plants every tree at its city-data position, makes the wells
//   Plants.materials(mats)       adds the soil material (called by city.js before the merged meshes are made)
//   Plants.update(dt, cam, P)    wind, level of detail, grass and leaf litter streamed around the camera
//   Plants.stats                 counts for the last refresh
// Everything is drawn in code; no outside art. One 3584 x 1024 atlas holds bark, twigs, leaves, fronds and grass.
//
// Seasonal state is horticultural judgement for a mild coastal winter: planes, lindens, plums, cherries and poplars bare or nearly so, planes with
// a few olive and brown leaves and seed balls; ginkgos dropped, with yellow litter; sweetgums and callery pears still holding red leaves; Chinese elm half
// green; ficus, magnolia, Brisbane box, tristania, olive, Victorian box and New Zealand Christmas tree full.
const Plants = {}; window.Plants = Plants;
const PLANTS = () => { // a function, so that paint.js can take its text into a worker
  // ---------- small helpers
  let rs = 1; const R = () => (rs = (rs * 16807) % 2147483647) / 2147483647, seed = s => { rs = 1 + (Math.abs(Math.floor(s)) * 7919 + 13) % 2147483645; R(); R(); R(); };
  const { min, max, abs, sin, cos, hypot, floor, sqrt, PI, pow } = Math, clamp = (v, a, b) => v < a ? a : v > b ? b : v, mix = (a, b, t) => a + (b - a) * t, smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const norm = v => { const l = hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const hash2 = (i, j) => { let h = (i * 374761393 + j * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const noise2 = (x, y) => { const i = floor(x), j = floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b); return mix(mix(hash2(i, j), hash2(i + 1, j), u), mix(hash2(i, j + 1), hash2(i + 1, j + 1), u), v); };

  // ---------- the atlas: bark strips on the left (they repeat along v, so the height is one bark tile), 11 x 4 cells of foliage on the right
  const AW = 3584, AH = 1024, BX = 768, BARK = { plane: [0, 128], fan: [128, 128], palm: [256, 128], furrow: [384, 128], smooth: [512, 128], peel: [640, 128] }, PAD = 5;
  const CELL = {}; ['twPlane', 'twPlaneLf', 'twElm', 'twFine', 'twUp', 'lfElm', 'lfFicus', 'lfMagnolia', 'lfBox', 'lfPitto', 'lfOlive', 'lfMetro', 'lfGinkgo', 'lfGum', 'lfPear', 'frond', 'frond2', 'fan', 'fanDead', 'fruit', 'salvia', 'rush', 'sedge', 'strap', 'shrub', 'rosemary', 'ivy', 'hedge', 'agave', 'flower', 'tuft', 'tuftLong', 'clover', 'litterA', 'litterB', 'stub', 'sfFicus', 'sfBox', 'sfPitto', 'sfMagnolia', 'sfMetro', 'lfFicus2', 'spare', 'lfPitto2'].forEach((n, i) => CELL[n] = i);
  const cellXY = i => i < 36 ? [BX + (i % 9) * 256, (i / 9 | 0) * 256] : [BX + (9 + (i & 1)) * 256, (i - 36 >> 1) * 256];
  const rgb = (c, k = 1) => `rgb(${min(255, c[0] * k) | 0},${min(255, c[1] * k) | 0},${min(255, c[2] * k) | 0})`;
  // leaf outlines in a unit frame: stalk at the origin, tip at (0,-1)
  const lobes = (g, pts, half) => { g.moveTo(0, 0); for (const [x, y] of pts) g.lineTo(x, -y); g.lineTo(0, -1); if (!half) for (let i = pts.length - 1; i >= 0; i--) g.lineTo(-pts[i][0], -pts[i][1]); g.closePath(); };
  const LEAF = {
    oval: (g, w, half) => { g.moveTo(0, 0); g.bezierCurveTo(w * .75, -.2, w * .72, -.72, 0, -1); if (half) g.lineTo(0, 0); else g.bezierCurveTo(-w * .72, -.72, -w * .75, -.2, 0, 0); },
    plane: (g, w, half) => lobes(g, [[.16, .02], [.34, .1], [.30, .2], [.58, .30], [.46, .38], [.56, .56], [.36, .55], [.26, .60], [.30, .76], [.14, .78]], half),
    star: (g, w, half) => lobes(g, [[.1, .06], [.40, .02], [.22, .22], [.62, .40], [.24, .46], [.34, .82], [.10, .60]], half),
    fan: (g, w, half) => { g.moveTo(0, 0); g.lineTo(.06, -.3); g.quadraticCurveTo(.5, -.45, .56, -.72); g.quadraticCurveTo(.34, -1, .05, -.98); g.lineTo(0, -.72); if (half) g.lineTo(0, 0); else { g.lineTo(-.05, -.98); g.quadraticCurveTo(-.34, -1, -.56, -.72); g.quadraticCurveTo(-.5, -.45, -.06, -.3); g.lineTo(0, 0); } },
  };
  const leaf = (g, kind, x, y, a, L, w, c, k, vein = 1, turn = 1) => { // one leaf: base colour, one half lighter, midrib; turn: how broad it is seen
    g.save(); g.translate(x, y); g.rotate(a); g.scale(L * turn, L); g.beginPath(); LEAF[kind](g, w); g.fillStyle = rgb(c, k); g.fill(); g.beginPath(); LEAF[kind](g, w, true); g.fillStyle = rgb(c, k * 1.2); g.fill();
    if (vein && L > 9) { g.strokeStyle = rgb([c[0] + 22, c[1] + 24, c[2] + 12], k); g.lineWidth = .03; g.beginPath(); g.moveTo(0, .1); g.lineTo(0, -.9); g.stroke(); } g.restore();
  };
  // a branchlet growing up from the bottom middle of a cell
  const spray = (g, i, o) => {
    const [X, Y] = cellXY(i), segs = []; seed(i * 31 + 5); g.save(); g.beginPath(); g.rect(X + 1, Y + 1, 254, 254); g.clip(); g.translate(X, Y); g.lineCap = 'round';
    const rec = (x, y, a, len, w, dep) => {
      const b = a + (R() - .5) * .35, cx = x + sin(b) * len * .5, cy = y - cos(b) * len * .5, x1 = x + sin(a) * len + (R() - .5) * len * .1, y1 = y - cos(a) * len; segs.push([x, y, cx, cy, x1, y1, w, dep]); if (!dep) return;
      const n = max(2, Math.round((o.kids || 6) * (.65 + R() * .6))); let s = R() < .5 ? 1 : -1; for (let k = 0; k < n; k++) { const t = .14 + .84 * (k + R()) / n, u = 1 - t, px = u * u * x + 2 * u * t * cx + t * t * x1, py = u * u * y + 2 * u * t * cy + t * t * y1; s = R() < .22 ? s : -s; rec(px, py, a + s * ((o.ang || .75) + (R() - .5) * .7), len * (.72 - .42 * t) * (.55 + R() * .7), max(o.min || 1.5, w * .55), dep - 1); }
    };
    rec(128, 256, 0, o.len || 205, o.tw || 4.5, o.dep ?? 1);
    const drawTwigs = () => { for (const [x, y, cx, cy, x1, y1, w] of segs) { g.strokeStyle = rgb(o.twig, .82 + R() * .3); const l = hypot(x1 - x, y1 - y) || 1, nx = (y1 - y) / l * w * .55, ny = -(x1 - x) / l * w * .55; g.fillStyle = g.strokeStyle; g.beginPath(); g.moveTo(x - nx, y - ny); g.quadraticCurveTo(cx - nx * .7, cy - ny * .7, x1, y1); g.quadraticCurveTo(cx + nx * .7, cy + ny * .7, x + nx, y + ny); g.fill(); g.lineWidth = .7; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(cx, cy, x1, y1); g.stroke(); } }; // thick at the foot, a hair at the tip
    const L = []; if (o.clump) for (const [x, y, cx, cy, x1, y1, , dep] of segs) { // clusters
      if (dep || R() > o.clump) continue; const tone = floor(R() * o.cols.length), a0 = Math.atan2(x1 - x, y - y1), n = 3 + floor(R() * (o.per || 5)), dim = .75 + R() * .4;
      for (let k = 0; k < n; k++) { const t = 1 - pow(R(), 1.4) * .55, u = 1 - t, l = o.L * (.62 + R() * .55); L.push([clamp(u * u * x + 2 * u * t * cx + t * t * x1, l * .8, 256 - l * .8), clamp(u * u * y + 2 * u * t * cy + t * t * y1, l, 252), a0 + (k % 2 ? 1 : -1) * (.4 + R() * 1.1) + (o.droop || 0) * (R() < .5 ? 1.6 : -1.6) * R(), l, o.cols[R() < .7 ? tone : floor(R() * o.cols.length)], dim * (.72 + R() * .5)]); }
    } else if (o.kind) for (const [x, y, cx, cy, x1, y1, w, dep] of segs) { const n = Math.round((o.per || 6) * (dep === (o.dep ?? 1) ? 1.5 : 1)), a0 = Math.atan2(x1 - x, y - y1); for (let k = 0; k < n; k++) { if (R() > (o.keep || 1)) continue; const t = (o.t0 || .15) + (1 - (o.t0 || .15)) * (k + 1) / n, u = 1 - t, s = k === n - 1 ? 0 : k % 2 ? 1 : -1, l = o.L * (.72 + R() * .5); const px = clamp(u * u * x + 2 * u * t * cx + t * t * x1, l * .8, 256 - l * .8), py = clamp(u * u * y + 2 * u * t * cy + t * t * y1, l, 252); L.push([px, py, a0 + s * (.55 + R() * .6) + (R() - .5) * .4 + (o.droop ? (R() * .8 + .3) * (R() < .5 ? 1 : -1) * o.droop : 0), l, o.cols[floor(R() * o.cols.length)], .72 + R() * .5]); } }
    if (o.behind) L.slice().forEach(q => { if (R() < o.behind) leaf(g, o.kind, clamp(q[0] + (R() - .5) * 40, 20, 236), clamp(q[1] + (R() - .5) * 36, 26, 250), R() * 6.28, q[3], o.w, q[4], .52, 0); });
    drawTwigs(); L.sort((a, b) => a[5] - b[5]).forEach(q => leaf(g, o.kind, q[0], q[1], q[2], q[3], o.w, q[4], q[5], 1, .34 + .66 * R()));
    if (o.balls) for (let k = 0; k < o.balls; k++) { const s = segs[1 + floor(R() * (segs.length - 1))], x = clamp(s[4], 14, 242), y = clamp(s[5] + 14 + R() * 14, 14, 246); g.strokeStyle = rgb(o.twig); g.lineWidth = 1.4; g.beginPath(); g.moveTo(s[4], s[5]); g.lineTo(x, y); g.stroke(); g.fillStyle = '#6b5638'; g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); g.fillStyle = '#8c7450'; g.beginPath(); g.arc(x - 1.5, y - 1.5, 2.8, 0, 7); g.fill(); }
    g.restore();
  };
  // An evergreen branchlet, worked out in three dimensions: a twig with side shoots, some of them forked, and stiff blades one after the other along each. A blade is drawn as it is seen, broad,
  // narrow or from below (paler and dull), folded along its midrib, and lit by how it lies; what stands further back is darker.
  // o: n side shoots, arm the longest of them, fork how often one splits, step the way from blade to blade, span the share of a shoot that carries blades (short: they crowd at the tips),
  // L length and w width of a blade, open: how far the blades stand off the shoot (radians, tip and foot), droop, fold, len: share of the cell the twig fills, cols, young: colour of the
  // newest blades, old: colour of the odd dying one, dull: share of blades that are torn or dusty, felt: colour of the underside where it is not that of a leaf, gleam: how broad the shine is
  const shoots = (g, i, o) => {
    const [X, Y] = cellXY(i), S = [], L = [], n = o.n, top = 256 * (1 - (o.len || .89)), lean = (R() - .5) * 26, m = o.L * .8 + 3;
    seed(i * 53 + 11); g.save(); g.beginPath(); g.rect(X + 1, Y + 1, 254, 254); g.clip(); g.translate(X, Y); g.lineCap = 'round';
    const at = t => [128 + lean * t * t + sin(t * 5 + i) * 6 * t, 256 - (256 - top) * t];
    const shoot = (x0, y0, a, len, z, fork) => { // from x0, y0 at the angle a; z: toward the eye or away from it
      const c = sqrt(1 / (1 + z * z * .5)), x1 = clamp(x0 + sin(a) * len * c, m, 256 - m), y1 = clamp(y0 - cos(a) * len * c, m, 252);
      S.push([x1, y1, x0, y0, norm([sin(a), -cos(a) - (o.up || 0), z]), z, (R() - .5) * min(26, len * .3)]);
      if (R() < fork) { const t = .3 + R() * .4, b = a + (R() < .5 ? -1 : 1) * (.55 + R() * .4); shoot(mix(x0, x1, t), mix(y0, y1, t), b, len * (.42 + R() * .34), z + (R() - .5) * .7, fork - .7); }
    };
    for (let k = 0; k < n; k++) {
      const t = .06 + .86 * (k + R() * .5) / n, sd = (k % 2 ? 1 : -1) * (R() < .15 ? -1 : 1), wide = pow(sin(PI * clamp(.30 + t * .58, 0, 1)), .6);
      shoot(...at(t), sd * ((o.ang || .95) + (R() - .5) * .8) * (1.15 - t * .55), o.arm * (.62 + R() * .45) * wide, (R() - .5) * 1.5, o.fork || 0);
    }
    { const [x0, y0] = at(.72), [x1, y1] = at(1); S.push([x1, y1, x0, y0, norm([.06 * lean, -1, .2]), .2, 0]); }
    for (const [x, y, x0, y0, d, z, sag] of S) { // sag: how far its middle bends to one side
      const [u, w] = frame(d), long = hypot(x - x0, y - y0), k1 = max(4, Math.round(long / o.step * (.8 + R() * .4)));
      for (let k = 0; k < k1; k++) {
        if (R() < (o.bare || .06)) continue;
        const q = k / k1, back = q * (o.span || .9), f = k * 2.39996 + R() * .8, th = mix(o.open[0], o.open[1], pow(q, .6)) + (R() - .5) * .45;
        const p = [0, 1, 2].map(j => u[j] * cos(f) + w[j] * sin(f));
        let e = norm([0, 1, 2].map(j => d[j] * cos(th) + p[j] * sin(th)));
        e = norm([e[0], e[1] + (o.droop || 0) * (.5 + R()), e[2]]);
        const v = norm(cross(d, e)), nn = cross(e, v), under = dot3(nn, d) < 0 ? nn[2] > 0 : nn[2] < 0, N = nn[2] < 0 ? nn.map(q => -q) : nn;
        const l = o.L * (.62 + .5 * pow(R(), .8)) * (q < .10 ? .62 : 1), odd = R(), c = odd < (o.odd ?? .008) ? o.old || o.cols[0] : q < .10 && o.young ? o.young : o.cols[floor(R() * o.cols.length)];
        const bow = 4 * back * (1 - back) * sag; L.push([z * 40 + e[2] * l * .6 + (R() - .5) * 8, clamp(mix(x, x0, back) + bow * (y - y0) / long, 5, 251), clamp(mix(y, y0, back) - bow * (x - x0) / long, 5, 254), e, v, l, c, N, under, R() < (o.dull || .12)]);
      }
    }
    L.sort((a, b) => a[0] - b[0]);
    const z0 = L[0][0], zz = L[L.length - 1][0] - z0 || 1;
    const edge = (g, w, c) => { g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(w * .75 + c, -.24, w * .70 + c, -.70, c * .5, -1); g.bezierCurveTo(-w * .70 + c, -.70, -w * .75 + c, -.24, 0, 0); g.closePath(); };
    const twigs = front => { for (const [x, y, x0, y0, , z, sag] of S) if (front === (z > .25)) { const long = hypot(x - x0, y - y0) || 1; g.strokeStyle = rgb(o.twig, front ? 1 : .7); g.lineWidth = o.tw * .5; g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(mix(x0, x, .5) + 2 * sag * (y - y0) / long, mix(y0, y, .5) - 2 * sag * (x - x0) / long, x, y); g.stroke(); } };
    g.strokeStyle = rgb(o.twig, .8); g.lineWidth = o.tw; g.beginPath(); for (let k = 0; k <= 10; k++) { const q = at(k / 10); k ? g.lineTo(...q) : g.moveTo(...q); } g.stroke(); twigs(false);
    let mid = false;
    for (const [z, x, y, e, v, l, c, N, under, dull] of L) {
      const far = (z - z0) / zz; if (!mid && far > .55) { mid = true; twigs(true); }
      let ex = e[0] * l, ey = e[1] * l, vx = v[0] * l, vy = v[1] * l;
      if (hypot(ex, ey) < l * .34) { const q = l * .34 / (hypot(ex, ey) + .01); ex *= q; ey *= q; }
      const det = abs(ex * vy - ey * vx) / (hypot(ex, ey) + .01);
      if (det < l * .26) { const h = hypot(ex, ey), sg = ex * vy - ey * vx < 0 ? -1 : 1; vx = -ey / h * l * .26 * sg; vy = ex / h * l * .26 * sg; } // a blade on its edge still shows a sliver
      const lit = .54 + .68 * max(0, N[2] * .50 - N[1] * .60 + N[0] * .25), k = mix(o.deep || .48, 1.06, pow(far, .9)) * lit * (.84 + R() * .30) * (dull ? .90 : 1), bend = (R() - .5) * .20, f = (o.fold || .16) * (vx < 0 ? -1 : 1);
      const grey = (c[0] + c[1] + c[2]) / 3, q = under ? o.felt && R() < .3 ? o.felt : [c[0] * .80 + grey * .16 + 12, c[1] * .80 + grey * .16 + 10, c[2] * .80 + grey * .16 + 13] : dull ? [c[0] * .8 + 21, c[1] * .8 + 18, c[2] * .8 + 13] : c;
      if (far > .2 && (l > 17 || N[0] > .1)) { g.save(); g.globalAlpha = .42; g.globalCompositeOperation = 'source-atop'; g.transform(vx * 1.1, vy * 1.1, -ex * 1.03, -ey * 1.03, x + 1.6, y + 2.6); edge(g, o.w, bend); g.fillStyle = 'rgb(9,14,6)'; g.fill(); g.restore(); }
      g.save(); g.transform(vx, vy, -ex, -ey, x, y); edge(g, o.w, bend); g.fillStyle = rgb(q, k * (1 - f)); g.fill();
      g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(bend * 1.1, -.5, bend * .5, -1); g.bezierCurveTo(-o.w * .70 + bend, -.70, -o.w * .75 + bend, -.24, 0, 0); g.fillStyle = rgb(under ? q : [q[0] + 4, q[1] + 5, q[2] + 5], k * (1 + f)); g.fill();
      if (l > 15) { g.strokeStyle = rgb([q[0] + 26, q[1] + 27, q[2] + 14], k); g.lineWidth = o.rib || .035; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(bend * 1.1, -.5, bend * .45, -.92); g.stroke(); }
      if (!under && !dull && far > .4 && R() < (o.shine || 0)) { g.globalAlpha = .5; g.strokeStyle = rgb([c[0] + 88, c[1] + 92, c[2] + 100]); g.lineWidth = o.gleam || .10; g.beginPath(); g.moveTo(o.w * .2 + bend, -.24); g.quadraticCurveTo(o.w * .3 + bend, -.5, o.w * .16 + bend, -.80); g.stroke(); }
      g.restore();
    }
    g.restore();
  };
  const blades = (g, X, Y, W, HH, o) => { // a tuft of blades rising from the bottom edge
    seed(o.s); g.save(); g.beginPath(); g.rect(X + 1, Y + 1, W - 2, HH - 1); g.clip(); g.lineCap = 'round';
    for (let i = 0; i < o.n; i++) { const f = i / o.n, back = f < .45, x = X + W * (.5 + (R() - .5) * o.base), a = (R() - .5) * 2 * o.fan + (x - X - W / 2) / W * o.fan * 1.2, l = HH * (.45 + R() * .53) * (back ? 1 : .9), c = o.cols[floor(R() * o.cols.length)], k = (back ? .62 : .88) + R() * .28, x1 = clamp(x + sin(a) * l, X + 4, X + W - 4), y1 = Y + HH - cos(a) * l * (1 - o.arch * abs(a) * .5), cx = x + sin(a) * l * .22, cy = Y + HH - l * .62, w = o.w * (.7 + R() * .6), nx = w * .5; g.fillStyle = rgb(c, k); g.beginPath(); g.moveTo(x - nx, Y + HH); g.quadraticCurveTo(cx - nx, cy, x1, y1); g.quadraticCurveTo(cx + nx, cy, x + nx, Y + HH); g.fill(); if (o.head && R() < o.head) { g.strokeStyle = rgb(o.headCol, .8 + R() * .4); g.lineWidth = 3.5; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x1 + (R() - .5) * 6, max(Y + 3, y1 - 15)); g.stroke(); } }
    g.restore();
  };
  function* paintAtlas() {
    const c = document.createElement('canvas'); c.width = AW; c.height = AH; const g = c.getContext('2d', { willReadFrequently: true });
    // bark, one 1024 px tile per strip
    // Every strip meets itself after PAD pixels less than its width, so it runs round a trunk without a seam or a mirror; the edges carry on a little for the coarser levels
    // Value noise that repeats after 1024 rows and nx cells across the strip. All strips are equally wide: a row of a net is worked out once, at its first use, and then looked up (column `col`)
    const im = g.createImageData(BX, 1024), D = im.data, WIDE = 128 - 2 * PAD, NET = []; let col = 0;
    const tn = (nx, y, sy, s) => {
      const key = s * 256 + nx; let N = NET[key];
      if (!N) {
        const rows = 1024 / sy, dots = new Float64Array(nx * rows), left = new Int32Array(WIDE), share = new Float64Array(WIDE);
        for (let j = 0; j < rows; j++) for (let i = 0; i < nx; i++) dots[j * nx + i] = hash2(i, j + s * 97);
        for (let c = 0; c < WIDE; c++) { const u = c / WIDE * nx, a = u - floor(u); left[c] = floor(u); share[c] = a * a * (3 - 2 * a); }
        N = NET[key] = { rows, dots, left, share, at: -1, row: new Float64Array(WIDE) };
      }
      if (N.at !== y) {
        N.at = y; const j = floor(y / sy), b = y / sy - j, q = b * b * (3 - 2 * b), k0 = j % N.rows * nx, k1 = (j + 1) % N.rows * nx, G = N.dots;
        for (let c = 0; c < WIDE; c++) { const i = N.left[c], n = (i + 1) % nx, p = N.share[c]; N.row[c] = mix(mix(G[k0 + i], G[k0 + n], p), mix(G[k1 + i], G[k1 + n], p), q); }
      }
      return N.row[col];
    };
    for (let y = 0; y < 1024; y++) for (let x = 0; x < BX; x++) { if (!x && !(y & 63)) yield;
      const x0 = x & ~127, W = WIDE; col = (x - x0 - PAD + W) % W; const X = col / W, f = tn(W >> 2, y, 4, 9), f2 = tn(W >> 1, y, 2, 3); let r, gg, b, k;
      if (x < 128) { // London plane: cream, olive and grey-brown flakes, old plates that fall and leave paler ones
        const m = tn(5, y, 64, 1) * .50 + tn(11, y, 32, 2) * .3 + tn(23, y, 16, 6) * .20, e = tn(3, y, 128, 4) * .6 + tn(11, y, 32, 5) * .4, q = smooth(.46, .54, m), v = smooth(.42, .62, e);
        [r, gg, b] = [mix(mix(118, 132, v), mix(154, 168, v), q), mix(mix(111, 124, v), mix(146, 159, v), q), mix(mix(96, 104, v), mix(124, 139, v), q)]; k = .88 + f2 * .10 + (f - .5) * .18 - (1 - smooth(0, .022, abs(m - .5))) * .08 - smooth(.62, .8, tn(7, y, 32, 17)) * .10;
      } else if (x < 256) { // Mexican fan palm: old leaf scars run round the trunk every two or three centimetres, never quite level, and the grey rind has split along its length
        const wave = (tn(3, y, 128, 20) - .5) * 1.1 + (tn(9, y, 32, 21) - .5) * .7, ring = y / 1024 * 74 + wave, a = ring - floor(ring), id = hash2(floor(ring) % 74 + 74, 5), split = tn(15, y, 128, 22) * .6 + tn(29, y, 64, 23) * .4, crack = 1 - smooth(.0, .045, abs(split - .47));
        k = (.78 + id * .10 + (tn(5, y, 64, 34) - .5) * .16) * (1 - .15 * (1 - smooth(0, .30, a)) * (.3 + 1.2 * tn(7, y, 32, 35))) * (1 - .20 * crack) * (1 + (f - .5) * .26 + (f2 - .5) * .16); const moss = smooth(.55, .8, tn(3, y, 128, 24)); [r, gg, b] = [mix(134, 122, moss), mix(126, 119, moss), mix(113, 106, moss)];
      } else if (x < 384) { // Canary palm: diamond leaf scars
        // each is the foot of a leaf that was sawn off: a pale fibrous cut, a shadow under its upper edge, dirt and lichen in the seams. No two alike, and the seams wander
        const u = X * 4 + (tn(8, y, 16, 13) - .5) * .5, v = y / 32 + (tn(12, y, 16, 14) - .5) * .6, s = (u + v) / 2, t = (u - v) / 2, i = floor(s), j = floor(t), a = s - i - .5, q = t - j - .5, e = max(abs(a), abs(q)) * 2, up = a - q, id = (((i - j) % 32 + 32) % 32) * 4 + ((i + j) % 4 + 4) % 4, h = abs(sin(id * 12.9898 + 4.1) * 43758.5453) % 1, h2 = h * 57.3 % 1;
        const seam = smooth(.50 + h * .24, 1, e), fibre = tn(W >> 1, y, 16, 15) - .5, moss = smooth(.56, .74, tn(5, y, 64, 16)); k = (.62 + h2 * .20) * (1 + up * .26 + fibre * .46 + (f - .5) * .30) * (1 - seam * (.34 + f2 * .20)) * (1 - .18 * smooth(.25, .62, -up)); [r, gg, b] = [mix(mix(132, 120, h), 110, moss * .6), mix(mix(121, 112, h), 109, moss * .6), mix(mix(106, 101, h), 92, moss * .6)];
      } else if (x < 512) { // furrowed grey-brown: long ridges that part and meet again, with narrow dark clefts between them
        const m = tn(9, y, 128, 6) * .62 + tn(19, y, 64, 7) * .38, n = tn(14, y, 64, 25) * .6 + tn(29, y, 32, 26) * .4, c = min(abs(m - .5), abs(n - .5) * 1.5), cleft = 1 - smooth(.01, .085, c); k = (1.02 - .50 * cleft) * (1 + (f - .5) * .30 + (f2 - .5) * .20) * (.92 + .16 * tn(4, y, 32, 27)); [r, gg, b] = [118, 109, 98];
      } else if (x < 640) { // smooth grey: faint folds, blotches of lichen, tiny pores
        const m = tn(3, y, 128, 8), fold = tn(7, y, 256, 28), l = tn(24, y, 2, 10), lich = smooth(.60, .74, tn(7, y, 32, 29) * .7 + tn(21, y, 16, 30) * .3); k = .80 + (m - .5) * .20 + (fold - .5) * .22 + (f - .5) * .12 + (f2 - .5) * .10 - (l > .84 ? .12 : 0) + lich * .08; [r, gg, b] = [mix(134, 142, lich), mix(129, 142, lich), mix(119, 128, lich)];
      } else { // Brisbane box, tristania: rough grey-brown rind that comes off in strips and leaves smooth fawn wood
        const m = tn(7, y, 256, 11) * .45 + tn(13, y, 64, 12) * .33 + tn(27, y, 32, 31) * .22, q = smooth(.49, .55, m), rough = tn(27, y, 16, 32) - .5, lip = smooth(.44, .50, m) * (1 - smooth(.50, .53, m));
        [r, gg, b] = [mix(116, 148, q), mix(103, 130, q), mix(90, 111, q)]; k = (.82 + (tn(4, y, 64, 33) - .5) * .16) * (1 + (f - .5) * .20 + (f2 - .5) * .14 + rough * .34 * (1 - q)) * (1 - .24 * lip);
      }
      const o = (y * BX + x) * 4; D[o] = clamp(r * k, 0, 255); D[o + 1] = clamp(gg * k, 0, 255); D[o + 2] = clamp(b * k, 0, 255); D[o + 3] = 255;
    }
    g.putImageData(im, 0, 0); City.free(D);
    const S = (n, o) => spray(g, CELL[n], o);
    S('twPlane', { twig: [78, 70, 60], tw: 6, dep: 2, kids: 7, len: 212, min: 1.7, balls: 7 });
    // What a plane still carries in the last third of December: few leaves, olive to yellow-green with brown edges or wholly brown, 12 to 16 cm long (data/out_winter_canopy.md)
    S('twPlaneLf', { twig: [78, 70, 60], tw: 6, dep: 2, kids: 6, len: 208, min: 1.7, balls: 5, kind: 'plane', cols: [[82, 77, 46], [92, 86, 51], [70, 66, 41], [90, 74, 53], [76, 63, 47]], L: 28, w: 1, per: 2, clump: .30, droop: 1 });
    S('twElm', { twig: [59, 52, 45], tw: 5, dep: 3, kids: 4, len: 205, min: 1.5, ang: .7 });
    yield; S('twFine', { twig: [67, 58, 50], tw: 5, dep: 2, kids: 7, len: 205, min: 1.6, ang: .65 });
    yield; S('twUp', { twig: [72, 62, 50], tw: 5, dep: 2, kids: 7, len: 215, min: 1.6, ang: .38 });
    yield; S('lfElm', { twig: [92, 80, 68], tw: 4, dep: 2, kids: 5, kind: 'oval', w: .5, L: 17, per: 6, keep: .55, cols: [[66, 75, 37], [76, 80, 41], [57, 68, 33], [90, 84, 46]] });
    // Leaf sizes are those of the trees: ficus 6 to 9 cm, Brisbane box 9 to 14 in whorls at the twig ends, Victorian box 8 to 13 with a wavy edge, magnolia 14 to 22, New Zealand Christmas tree 4 to 6. A branch is a metre long, a sprig (sf) six tenths
    // Colours after photos of these streets: a ficus on Brannan in the sun has red : green : blue = 78 : 100 : 47 in the middle, 157 : 181 : 113 where it glints, 22 : 34 : 15 in its gaps
    const T = (n, o) => shoots(g, CELL[n], o);
    const FIC = { twig: [94, 85, 71], w: .60, open: [.35, 1.30], span: .92, step: 5.2, fork: 1.5, shine: .3, cols: [[63, 92, 39], [74, 106, 46], [53, 79, 34], [87, 116, 53], [68, 98, 43]], young: [116, 134, 70], old: [150, 142, 74] };
    const BOX = { twig: [104, 80, 63], w: .43, open: [.50, 1.42], span: .46, step: 4.6, fork: 1.3, up: .3, shine: .25, cols: [[70, 99, 43], [82, 110, 50], [60, 87, 37], [93, 119, 56], [75, 103, 46]], young: [120, 122, 72], old: [134, 92, 58], odd: .02 };
    const PIT = { twig: [84, 75, 62], w: .40, open: [.55, 1.45], span: .42, step: 4.4, fork: 1.4, shine: .22, fold: .22, cols: [[72, 98, 42], [86, 112, 50], [62, 86, 36], [98, 122, 56], [78, 104, 46]], young: [122, 134, 72], old: [150, 138, 72] };
    const MAG = { twig: [104, 88, 70], w: .42, open: [.5, 1.35], span: .40, step: 7, fork: .5, shine: .7, gleam: .15, rib: .05, felt: [118, 84, 54], cols: [[58, 84, 40], [72, 100, 48], [50, 74, 36], [84, 112, 55]], old: [122, 96, 64], odd: .02 };
    const MET = { twig: [104, 96, 84], w: .50, open: [.35, 1.4], span: .85, step: 4.6, fork: 1.3, cols: [[61, 75, 37], [72, 86, 44], [52, 65, 32], [90, 98, 62]] };
    yield; T('lfFicus', { ...FIC, tw: 4, n: 14, L: 13, step: 3.6, arm: 122, droop: .3 }); yield; T('lfFicus2', { ...FIC, tw: 3.5, n: 12, L: 14, step: 3.7, arm: 126, ang: .8, droop: .5 }); yield; T('sfFicus', { ...FIC, tw: 4, n: 10, L: 18, step: 4.8, arm: 116, droop: .25, ang: .85 });
    yield; T('lfMagnolia', { ...MAG, tw: 5.5, n: 11, L: 34, step: 6, arm: 104 }); yield; T('sfMagnolia', { ...MAG, odd: 0, tw: 7, n: 7, L: 52, step: 8, arm: 84 });
    yield; T('lfBox', { ...BOX, tw: 4.5, n: 13, L: 22, step: 4.4, arm: 112 }); yield; T('sfBox', { ...BOX, odd: 0, tw: 5, n: 9, L: 31, step: 5.6, arm: 100 });
    yield; T('lfPitto', { ...PIT, tw: 4, n: 12, L: 25, step: 5, arm: 112, droop: .15 }); yield; T('sfPitto', { ...PIT, tw: 4.5, n: 8, L: 36, step: 6.5, arm: 98, droop: .2 });
    yield; T('lfOlive', { twig: [92, 82, 66], tw: 3, n: 14, L: 24, w: .23, open: [.30, 1.0], span: .95, step: 4.2, fork: 1.3, bare: .16, droop: .35, shine: .1, arm: 118, cols: [[82, 90, 52], [96, 102, 62], [69, 77, 43], [116, 120, 83]], young: [116, 120, 82] });
    yield; T('lfMetro', { ...MET, tw: 4, n: 14, L: 13, arm: 118, step: 3.3 }); yield; T('sfMetro', { ...MET, tw: 5, n: 10, L: 19, step: 4.6, arm: 108 });
    yield; S('lfGinkgo', { twig: [128, 116, 96], tw: 5, dep: 1, kids: 8, len: 215, min: 2.2, kind: 'fan', L: 24, w: 1, per: 5, keep: .1, cols: [[186, 158, 70], [170, 140, 62]] });
    yield; S('lfGum', { twig: [98, 84, 70], tw: 4, dep: 2, kids: 5, kind: 'star', w: 1, L: 25, per: 6, clump: .7, droop: .8, cols: [[94, 52, 42], [106, 67, 47], [80, 44, 39], [114, 88, 55], [90, 60, 46], [90, 87, 53]] });
    yield; S('lfPear', { twig: [92, 78, 66], tw: 4, dep: 2, kids: 6, kind: 'oval', w: .56, L: 20, per: 8, clump: .72, droop: .5, cols: [[95, 50, 41], [109, 65, 46], [81, 44, 40], [115, 87, 53], [88, 84, 50], [74, 79, 45]] });
    { // date palm frond, base at the left, two cells long
      const [X, Y] = cellXY(CELL.frond), N = 74, cols = [[68, 80, 48], [80, 91, 56], [57, 68, 43], [92, 97, 62]]; seed(77);
      for (const back of [1, 0]) for (let i = 0; i < N; i++) for (const s of [-1, 1]) {
        const t = (i + R() * .6) / N, x = X + 22 + t * 474, l = 122 * pow(sin(PI * min(1, t * .80 + .17)), .6) * (.80 + R() * .24) * (back ? .92 : 1), a = mix(1.05, .32, t) + (R() - .5) * .22 + (back ? .16 : 0), q = R() < .03 ? [128, 112, 80] : cols[floor(R() * 4)];
        const x1 = min(X + 508, x + cos(a) * l * .70), y1 = Y + 128 + s * min(123, sin(a) * l * 1.12 + 4), mx = mix(x, x1, .5) - 3, my = mix(Y + 128, y1, .54), w = back ? 2.7 : 2.8, k = (back ? .62 : s > 0 ? .90 : 1.05) * (.82 + R() * .30);
        g.fillStyle = rgb(q, k); g.beginPath(); g.moveTo(x - w * .6, Y + 128); g.quadraticCurveTo(mx - w, my, x1, y1); g.quadraticCurveTo(mx + w, my, x + w * .6, Y + 128); g.fill();
      }
      g.strokeStyle = '#8c8860'; g.lineWidth = 6; g.beginPath(); g.moveTo(X + 1, Y + 128); g.lineTo(X + 300, Y + 128); g.stroke(); g.lineWidth = 3; g.beginPath(); g.moveTo(X + 290, Y + 128); g.lineTo(X + 506, Y + 128); g.stroke();
    }
    for (const [n, dead] of [['fan', 0], ['fanDead', 1]]) { // Washingtonia leaf
      // folded like a paper fan as far as its middle, from there split into narrow tongues, each with a lit and a shaded half, of unlike length, some bent or torn
      const [X, Y] = cellXY(CELL[n]), N = 40, ox = X + 128, oy = Y + 214; seed(dead + 91);
      const cols = dead ? [[142, 120, 88], [122, 101, 72], [156, 136, 104]] : [[84, 93, 66], [96, 105, 76], [72, 82, 58]], order = Array.from({ length: N }, (_, i) => i).sort((a, b) => (a % 3) - (b % 3));
      g.save(); g.beginPath(); g.rect(X + 1, Y + 1, 254, 254); g.clip();
      for (const i of order) {
        const t = i / (N - 1), a = (t - .5) * 4.1, l = (dead ? 106 : 122) * (.84 + R() * .20) * (1 + .32 * cos(a)), q = cols[floor(R() * 3)], k = .82 + R() * .26, bend = (R() - .5) * (dead ? .34 : .16) + a * .05, split = .40 + R() * .16, w = l * split * 4.1 / N * .62;
        const ux = sin(a), uy = -cos(a), px = -uy, py = ux, bx = sin(a + bend), by = -cos(a + bend), mx = ox + ux * l * split, my = oy + uy * l * split, x1 = mx + bx * l * (1 - split), y1 = my + by * l * (1 - split) + (dead ? 12 : 4) * abs(ux);
        for (const s of [-1, 1]) { g.fillStyle = rgb(q, k * (s < 0 ? 1.14 : .80)); g.beginPath(); g.moveTo(ox, oy); g.lineTo(mx + px * w * s, my + py * w * s); g.quadraticCurveTo(mix(mx, x1, .5) + px * w * s * .8, mix(my, y1, .5) + py * w * s * .8, x1, y1); g.lineTo(mx, my); g.closePath(); g.fill(); }
        if (!dead && R() < .5) { g.strokeStyle = rgb([128, 116, 84], .9); g.lineWidth = 2.2; g.beginPath(); g.moveTo(mix(mx, x1, .86), mix(my, y1, .86)); g.lineTo(x1, y1); g.stroke(); } // dry tips
      }
      g.restore();
    }
    yield; { const [X, Y] = cellXY(CELL.fruit); seed(12); for (let i = 0; i < 26; i++) { const x1 = X + 128 + (R() - .5) * 200, y1 = Y + 30 + R() * 120; g.strokeStyle = rgb([128, 104, 66], .8 + R() * .3); g.lineWidth = 2.4; g.beginPath(); g.moveTo(X + 128, Y + 254); g.quadraticCurveTo(X + 128 + (x1 - X - 128) * .2, Y + 90, x1, y1); g.stroke(); for (let k = 0; k < 12; k++) { const t = .55 + .45 * k / 12, u = 1 - t, px = u * u * (X + 128) + 2 * u * t * (X + 128 + (x1 - X - 128) * .2) + t * t * x1, py = u * u * (Y + 254) + 2 * u * t * (Y + 90) + t * t * y1; g.fillStyle = rgb([120, 88, 54], .7 + R() * .5); g.beginPath(); g.arc(px + (R() - .5) * 7, py + (R() - .5) * 7, 3, 0, 7); g.fill(); } } }
    const B = (n, o) => { const [X, Y] = cellXY(CELL[n]); blades(g, X, Y, 256, 256, { s: CELL[n], base: .16, fan: .75, arch: .5, w: 6, ...o }); };
    yield; B('salvia', { n: 90, w: 5, fan: .9, base: .11, cols: [[98, 109, 80], [117, 126, 98], [82, 92, 66]], head: .25, headCol: [104, 88, 128] });
    yield; B('rush', { n: 130, w: 4, fan: .52, base: .08, arch: .2, cols: [[70, 82, 46], [82, 94, 52], [60, 72, 40], [74, 86, 48], [104, 94, 62]], head: .06, headCol: [110, 82, 50] });
    yield; B('sedge', { n: 170, w: 3.6, fan: 1.2, base: .07, arch: .8, cols: [[92, 98, 56], [82, 92, 50], [112, 106, 70], [72, 84, 44]] });
    yield; B('strap', { n: 34, w: 15, fan: .9, base: .08, arch: .7, cols: [[70, 90, 44], [82, 101, 50], [58, 75, 38], [92, 98, 54]] });
    yield; T('shrub', { twig: [100, 90, 74], w: .46, open: [.35, 1.4], span: .9, step: 5, fork: .8, shine: .2, tw: 3.5, n: 12, L: 22, arm: 108, len: .9, cols: [[60, 88, 29], [71, 101, 33], [51, 75, 25], [85, 111, 39]], young: [112, 118, 70], old: [128, 104, 62], odd: .02 });
    yield; spray(g, CELL.rosemary, { twig: [110, 98, 82], tw: 3, dep: 1, kids: 10, len: 215, ang: .4, kind: 'oval', w: .16, L: 17, per: 18, cols: [[82, 96, 71], [99, 111, 87], [68, 81, 58]] });
    yield; spray(g, CELL.ivy, { twig: [92, 82, 60], tw: 3, dep: 1, kids: 8, kind: 'plane', w: 1, L: 34, per: 6, behind: 1, cols: [[54, 65, 42], [64, 76, 48], [46, 56, 37], [80, 88, 56]] });
    yield; { const [X, Y] = cellXY(CELL.hedge); seed(41); g.save(); g.beginPath(); g.rect(X, Y, 256, 256); g.clip(); g.fillStyle = '#0c110a'; g.fillRect(X, Y, 256, 256); for (let i = 0; i < 1500; i++) { const x = R() * 256, y = R() * 256, q = noise2(x / 21 + 7, y / 21); if (q < .30 && i > 600) continue; leaf(g, 'oval', X + x, Y + y, R() * 6.28, 10 + R() * 7, .56, [[60, 78, 40], [73, 92, 47], [50, 66, 35], [90, 104, 56]][i & 3], (.34 + i / 1500 * .72) * (.62 + q * .62), 0, .4 + .6 * R()); } g.restore(); }
    yield; { const [X, Y] = cellXY(CELL.agave), q = g.createLinearGradient(X, 0, X + 256, 0); q.addColorStop(0, '#6f674c'); q.addColorStop(.06, '#455546'); q.addColorStop(.5, '#5b6a59'); q.addColorStop(.94, '#455546'); q.addColorStop(1, '#6f674c'); g.fillStyle = q; g.fillRect(X, Y, 256, 256); const v = g.createLinearGradient(0, Y, 0, Y + 256); v.addColorStop(0, 'rgba(70,50,40,.75)'); v.addColorStop(.06, 'rgba(255,255,230,0)'); v.addColorStop(.7, 'rgba(20,30,20,0)'); v.addColorStop(1, 'rgba(10,20,10,.55)'); g.fillStyle = v; g.fillRect(X, Y, 256, 256); }
    yield; { const [X, Y] = cellXY(CELL.flower); B('flower', { n: 60, w: 4, fan: .75, base: .1, cols: [[84, 108, 56], [70, 92, 48]] }); seed(8); for (let i = 0; i < 22; i++) { const x = X + 20 + R() * 216, y = Y + 16 + R() * 110; for (let a = 0; a < 7; a++) { g.fillStyle = rgb([[186, 172, 98], [192, 188, 172], [158, 104, 62]][i % 3], .85 + R() * .2); g.beginPath(); g.ellipse(x + cos(a * .9) * 4.5, y + sin(a * .9) * 3.5, 3.6, 2.2, a * .9, 0, 7); g.fill(); } } }
    // lawn blades: four tufts in one cell (128 px each), and longer ones
    const lawn = [[84, 98, 56], [98, 110, 64], [71, 84, 48], [112, 116, 72], [138, 128, 88]]; { const [X, Y] = cellXY(CELL.tuft); for (let k = 0; k < 4; k++) blades(g, X + (k % 2) * 128, Y + (k >> 1) * 128, 128, 128, { s: 200 + k, n: 34, w: 5.4, base: .86, fan: .5, arch: .4, cols: lawn }); }
    { const [X, Y] = cellXY(CELL.tuftLong); for (let k = 0; k < 4; k++) blades(g, X + (k % 2) * 128, Y + (k >> 1) * 128, 128, 128, { s: 300 + k, n: 22, w: 4, base: .5, fan: .75, arch: .7, cols: [...lawn, [168, 156, 100]], head: k === 3 ? .3 : 0, headCol: [176, 160, 108] }); }
    { const [X, Y] = cellXY(CELL.clover); for (let k = 0; k < 4; k++) { seed(400 + k); const x0 = X + (k % 2) * 128, y0 = Y + (k >> 1) * 128; for (let i = 0; i < 46; i++) { const a = R() * 6.28, r = sqrt(R()) * 48, x = x0 + 64 + cos(a) * r, y = y0 + 64 + sin(a) * r, q = .6 + i / 46 * .55; for (let j = 0; j < 3; j++) { const b = a + j * 2.094; g.fillStyle = rgb([78, 100, 56], q); g.beginPath(); g.ellipse(x + cos(b) * 5, y + sin(b) * 5, 5.4, 4.2, b, 0, 7); g.fill(); g.strokeStyle = rgb([138, 154, 112], q); g.lineWidth = 1; g.beginPath(); g.arc(x + cos(b) * 4, y + sin(b) * 4, 2.6, b - 1, b + 1); g.stroke(); } } } }
    { const [X, Y] = cellXY(CELL.litterA), q = (k, kind, c, w = 1) => leaf(g, kind, X + (k % 2) * 128 + 64, Y + (k >> 1) * 128 + 118, 0, 108, w, c, 1); q(0, 'plane', [128, 101, 68]); q(1, 'plane', [104, 80, 54]); q(2, 'fan', [186, 156, 74]); q(3, 'star', [104, 56, 44]); }
    { const [X, Y] = cellXY(CELL.litterB), q = (k, kind, c, w = 1) => leaf(g, kind, X + (k % 2) * 128 + 64, Y + (k >> 1) * 128 + 118, 0, 108, w, c, 1); q(0, 'oval', [108, 62, 48], .62); q(1, 'oval', [102, 78, 54], .46); q(2, 'oval', [92, 96, 58], .5); q(3, 'oval', [132, 112, 72], .56); }
    { const [X, Y] = cellXY(CELL.stub); seed(55); g.save(); g.beginPath(); g.rect(X, Y, 256, 256); g.clip(); g.fillStyle = '#4c3a28'; g.fillRect(X, Y, 256, 256); for (let r = 0; r < 9; r++) for (let k = -1; k < 6; k++) { const x = X + k * 48 + (r % 2) * 24, y = Y + 256 - r * 30, q = R(); g.fillStyle = rgb([150, 116, 74], .7 + q * .5); g.beginPath(); g.moveTo(x + 4, y); g.lineTo(x + 10, y - 40); g.lineTo(x + 38, y - 44); g.lineTo(x + 44, y); g.fill(); g.fillStyle = 'rgba(30,20,12,.5)'; g.fillRect(x + 10, y - 44, 28, 5); } g.restore(); }
    return c;
  }
  // canvas -> texture, with mip levels that keep each cell's coverage so thin twigs and blades do not vanish with distance
  // One cell of a smaller level of a dense spray. Single holes would blink with the bright sky behind them, single points would float before the rim: a hole in the thick of it closes, a
  // point that stands alone goes. And its lights and darks, which each halving evens out, are drawn apart again, so that from afar it still looks like leaves and not like cut paper
  const knit = (px, w, X, Y, s, from) => { // from: how full it must be round a hole for it to begin to close
    const a = new Float32Array(s * s), mean = [0, 0, 0]; let full = 0;
    for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) { const k = ((Y + y) * w + X + x) * 4, t = a[y * s + x] = px[k + 3] / 255; full += t; for (let q = 0; q < 3; q++) mean[q] += px[k + q] * t; }
    if (!full) return; for (let q = 0; q < 3; q++) mean[q] /= full;
    for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
      let sum = 0; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) if ((i || j) && x + i >= 0 && x + i < s && y + j >= 0 && y + j < s) sum += a[(y + j) * s + x + i];
      const k = ((Y + y) * w + X + x) * 4, t = a[y * s + x], near = sum / 8; px[k + 3] = 255 * clamp(mix(t, max(t, .95), smooth(from, from + .23, near)) * smooth(.04, .22, near + t * .12), 0, 1);
      for (let q = 0; q < 3; q++) px[k + q] = clamp(mean[q] + (px[k + q] - mean[q]) * 1.4, 0, 255);
    }
  };
  function cutout(c, x0, cs, name, dense) { // dense: the cells that knit() is for
    const W = c.width, HH = c.height, src = c.px || new Uint8Array(c.getContext('2d').getImageData(0, 0, W, HH).data.buffer), nx = (W - x0) / cs, ny = HH / cs, cov = new Float32Array(nx * ny); c.width = c.height = 0;
    for (let q = 0; q < nx * ny; q++) { const X = x0 + (q % nx) * cs, Y = (q / nx | 0) * cs; let n = 0, r = 0, g = 0, b = 0; for (let y = Y; y < Y + cs; y++) for (let k = (y * W + X) * 4, e = k + cs * 4; k < e; k += 4) if (src[k + 3] > 127) { n++; r += src[k]; g += src[k + 1]; b += src[k + 2]; } cov[q] = n / (cs * cs); if (!n) continue; r = r / n; g = g / n; b = b / n; for (let y = Y; y < Y + cs; y++) for (let k = (y * W + X) * 4, e = k + cs * 4; k < e; k += 4) { const a = src[k + 3]; if (a < 250) { const t = a / 255; src[k] = src[k] * t + r * (1 - t); src[k + 1] = src[k + 1] * t + g * (1 - t); src[k + 2] = src[k + 2] * t + b * (1 - t); } } }
    const levels = [src]; let p = src, w = W, h = HH, l = 0;
    while (w > 1 || h > 1) {
      const w1 = max(1, w >> 1), h1 = max(1, h >> 1), o = new Uint8Array(w1 * h1 * 4), sx = w > 1 ? 4 : 0, sy = h > 1 ? w * 4 : 0; l++;
      for (let y = 0; y < h1; y++) for (let x = 0; x < w1; x++) { const i = (y * 2 * w + x * 2) * 4, k = (y * w1 + x) * 4; for (let q = 0; q < 4; q++) o[k + q] = (p[i + q] + p[i + sx + q] + p[i + sy + q] + p[i + sx + sy + q] + 2) >> 2; }
      const s = cs >> l, out = s >= 2 ? o.slice() : o; if (s >= 2) for (let q = 0; q < nx * ny; q++) { if (!cov[q] || cov[q] > .995) continue; const X = (x0 >> l) + (q % nx) * s, Y = (q / nx | 0) * s, hi = new Uint32Array(256); for (let y = Y; y < Y + s; y++) for (let x = X; x < X + s; x++) hi[o[(y * w1 + x) * 4 + 3]]++; let want = cov[q] * s * s, t = 255; for (; t > 28; t--) if ((want -= hi[t]) <= 0) break; const m = min(cov[q] > .22 ? 1.15 : 4, 128 / t); /* bare twigs are kept whole; dense sprays may fray, or whole branches turn into one lobed leaf from afar */ if (m > 1) for (let y = Y; y < Y + s; y++) for (let x = X; x < X + s; x++) { const k = (y * w1 + x) * 4 + 3; out[k] = min(255, o[k] * m); } }
      if (s >= 8) for (let q = 0; q < nx * ny; q++) if (cov[q] > .2 && dense(q, l)) knit(out, w1, (x0 >> l) + (q % nx) * s, (q / nx | 0) * s, s, dense(q, l));
      levels.push(out); p = o; w = w1; h = h1;
    }
    return Tex.sent(new pc.Texture(City.app.graphicsDevice, { name, width: W, height: HH, format: pc.PIXELFORMAT_SRGBA8, mipmaps: true, anisotropy: 4, addressU: pc.ADDRESS_CLAMP_TO_EDGE, addressV: pc.ADDRESS_REPEAT, minFilter: pc.FILTER_LINEAR_MIPMAP_LINEAR, magFilter: pc.FILTER_LINEAR, levels }));;
  }

  // ---------- geometry: position.w carries how freely a vertex moves in the wind
  class Geo {
    constructor() { const C = City.Col; this.p = new C(Float32Array, 128); this.n = new C(); this.t = new C(Float32Array, 64); this.c = new C(Uint8Array, 128); this.i = new C(Uint32Array, 48); this.g = new C(Int8Array, 128); this.l = new C(Uint8Array, 128); this.k = null; this.lit = null; this.up = 1.12; }
    // k = [x, y, z, code] while it is set: with distance the new points move to x, y, z (code 0.. .9: gone, the low ones first; 1: moved over) or away from it (below 0: a card that grows by this share)
    // lit = [sky, +x, +z, -x, -z] while it is set: the share of the open sky's light that gets here through the crown (it goes into the colour's fourth number) and of a low sun's from four sides
    v(p, n, u, w, k, f) { const m = this.k, Q = this.lit; if (Q) this.l.push(Q[1] * 255, Q[2] * 255, Q[3] * 255, Q[4] * 255); else this.l.push(255, 255, 255, 255); if (m) this.g.push(...[0, 1, 2].map(q => clamp(Math.round((m[q] - p[q]) * 63.5), -127, 127)), Math.round(m[3] * 127)); else this.g.push(0, 0, 0, 0); this.p.push(p[0], p[1], p[2], f); this.n.push(n[0], n[1], n[2]); this.t.push(u, w); const q = typeof k === 'number' ? [k, k, k] : k; this.c.push(clamp(q[0] * 255, 0, 255), clamp(q[1] * 255, 0, 255), clamp(q[2] * 255, 0, 255), Q ? clamp(Q[0] * 255, 0, 255) : 255); return this.p.length / 4 - 1; }
    // a card growing from `b` along `d` (length L), `s` across (width W), cell name or [x,y,w,h] in atlas pixels
    // lit0, lit1: the light at its foot and at its tip; splay: how far the normals of its two sides turn away from each other, so that a spray has a lit and a shaded half
    card(b, d, s, L, W, cell, k, n, f0, f1, lit0 = null, lit1 = null, splay = 0) {
      const r = typeof cell === 'string' ? [...cellXY(CELL[cell]), 256, 256] : cell, u0 = (r[0] + 2) / AW, u1 = (r[0] + r[2] - 2) / AW, v0 = (r[1] + 2) / AH, v1 = (r[1] + r[3] - .5) / AH, h = W / 2, e = add(b, d, L), k1 = typeof k === 'number' ? min(1, k * this.up) : k.map(v => min(1, v * this.up)); // up: how much brighter the tip is
      const nl = splay ? norm(add(add(n, s, -splay), d, -splay * .4)) : n, nr = splay ? norm(add(add(n, s, splay), d, -splay * .4)) : n, ml = splay ? norm(add(add(n, s, -splay), d, splay * .5)) : n, mr = splay ? norm(add(add(n, s, splay), d, splay * .5)) : n; this.lit = lit0; const a = this.v(add(b, s, -h), nl, u0, v1, k, f0); this.v(add(b, s, h), nr, u1, v1, k, f0); this.lit = lit1; this.v(add(e, s, h), mr, u1, v0, k1, f1); this.v(add(e, s, -h), ml, u0, v0, k1, f1); this.lit = null; this.i.push(a, a + 1, a + 2, a, a + 2, a + 3);
    }
    // efficiency: the outer leaves first, in ten shells round the middle of the plant. Whatever side one looks from, they hide the inner ones, which then need no shading
    shells() {
      const P = this.p.a, n = this.p.length / 4, I = this.i.view, t = I ? I.length / 3 : 0; if (t < 40) return; const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < n; i++) for (let q = 0; q < 3; q++) { const v = P[i * 4 + q]; if (v < lo[q]) lo[q] = v; if (v > hi[q]) hi[q] = v; }
      if (hi[1] > 2.5) { let y = 0; for (let i = 0; i < n; i++) y += P[i * 4 + 1]; lo[1] = max(lo[1], 2 * y / n - hi[1]); } /* a tree: round the middle of its crown */ const B = Array.from({ length: 10 }, () => []);
      for (let k = 0; k < t; k++) { let d = 0; for (let q = 0; q < 3; q++) { const v = (P[I[k * 3] * 4 + q] + P[I[k * 3 + 1] * 4 + q] + P[I[k * 3 + 2] * 4 + q]) / 3; d += ((v - (lo[q] + hi[q]) / 2) / max(.01, (hi[q] - lo[q]) / 2)) ** 2; } B[max(0, 9 - floor(sqrt(d) * 8))].push(I[k * 3], I[k * 3 + 1], I[k * 3 + 2]); } I.set(B.flat());
    }
    // the finished numbers, trimmed: { p, n, g, l, t, c, i, tris }. The plan is not needed any more
    plain() { this.shells(); even(this.p.a, this.p.length); const n = this.p.length / 4, N = this.n.view, q = new Int8Array(n * 4), of = a => a.view ? a.view.slice() : a; for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) q[i * 4 + k] = Math.round(N[i * 3 + k] * 127); const o = { p: of(this.p), n: q, g: of(this.g), l: of(this.l), t: of(this.t), c: of(this.c), i: n > 65535 ? new Uint32Array(this.i) : new Uint16Array(this.i), tris: this.i.length / 3 }; for (const a of [this.p, this.n, this.t, this.c, this.i, this.g, this.l]) if (a.free) a.free(); this.p = this.n = this.t = this.c = this.i = this.g = this.l = null; this.tris = o.tris; return o; }
    mesh() { return stand(this); }
  }
  // on to the graphics chip. b: a Geo, or its numbers from the other processor
  function even(P, n = P.length) { for (let i = 0; i < n; i++) P[i] = (Math.round(P[i] * 2048) + 0) / 2048; return P; } // a quarter of a millimetre at most, as everywhere in the city (city.js, even)
  function stand(b) { const o = b.plain ? b.plain() : b, m = new pc.Mesh(City.app.graphicsDevice), n = o.p.length / 4; m.setPositions(o.p, 4); m.setVertexStream(pc.SEMANTIC_NORMAL, o.n, 4, n, pc.TYPE_INT8, true); m.setVertexStream(pc.SEMANTIC_ATTR13, o.g, 4, n, pc.TYPE_INT8, true); m.setVertexStream(pc.SEMANTIC_ATTR15, o.l, 4, n, pc.TYPE_UINT8, true); m.setUvs(0, o.t); m.setColors32(o.c); m.setIndices(o.i); m.update(pc.PRIMITIVE_TRIANGLES); o.p = o.n = o.g = o.l = o.t = o.c = o.i = null; City.drop(m); return m; }
  const frame = d => { const t = abs(d[1]) < .92 ? [0, 1, 0] : [1, 0, 0], u = norm(cross(t, d)); return [u, cross(d, u)]; };
  const foot = p => mix(.74, 1, smooth(-.02, .5, p[1])); // splashes and moss: a trunk is darker where it leaves the ground
  // more rings near the ground, where a trunk turns into its roots
  const rooted = (P, rad, at) => { const p = [], q = []; P.forEach((a, i) => { p.push(a); q.push(rad(i)); const b = P[i + 1]; if (b) for (const y of at) if (y > a[1] + .02 && y < b[1] - .02) { const t = (y - a[1]) / (b[1] - a[1]); p.push([0, 1, 2].map(k => mix(a[k], b[k], t))); q.push(mix(rad(i), rad(i + 1), t)); } }); return [p, i => q[i]]; };
  // tapered tube through points; rad(i) radius, tint(p) brightness, flex(p) wind
  function tube(B, P, rad, sides, bark, tint, flex, flare = 0, gone = 0, light = null) { // gone: thins to nothing with distance
    const [bx, bw] = BARK[bark], n = P.length, M = flare ? (bark === 'plane' ? [3] : [4, 3, 2]).find(m => sides % m === 0) || 1 : 1 /* how often the strip goes round: the same on a tree's fine and simple trunk */, per = sides / M, rows = []; let [u, w] = frame(norm(add(P[1], P[0], -1))), V = 0;
    for (let i = 0; i < n; i++) {
      const d = norm(add(P[min(n - 1, i + 1)], P[max(0, i - 1)], -1)); u = norm(add(u, d, -dot3(u, d))); w = cross(d, u); if (i) V += hypot(...add(P[i], P[i - 1], -1)); const r = rad(i), k = tint(P[i]), f = flex(P[i]), row = []; if (gone) B.k = [...P[i], gone]; if (light) B.lit = light(P[i]);
      for (let q = 0; q <= sides; q++) { const a = q / sides * 6.2832, N = [u[0] * cos(a) + w[0] * sin(a), u[1] * cos(a) + w[1] * sin(a), u[2] * cos(a) + w[2] * sin(a)], fl = flare ? (1 + flare * Math.exp(-max(0, P[i][1]) * 4.6) * (.62 + .38 * cos(a * 4 + 1.3 + sin(a * 2 + bx))) + flare * .30 * Math.exp(-max(0, P[i][1]) * 18)) * (1 + .035 * sin(a * 2 + P[i][1] * 2.7 + bx) + .03 * sin(a * 3 - P[i][1] * 4.3)) : 1, at = add(P[i], N, r * fl), uu = m => (bx + PAD + m * (bw - 2 * PAD)) / AW; if (q) row.push(B.v(at, N, uu((q % per || per) / per), V / 1.95, k, f)); if (q < sides) row.push(q % per ? row[row.length - 1] : B.v(at, N, uu(0), V / 1.95, k, f)); }
      rows.push(row);
    } B.k = B.lit = null;
    for (let i = 0; i < n - 1; i++) for (let q = 0; q < sides; q++) { const a = q * 2, b = a + 1; B.i.push(rows[i][a], rows[i + 1][a], rows[i + 1][b], rows[i][a], rows[i + 1][b], rows[i][b]); }
  }

  // ---------- trees: a trunk, then branches that grow toward random points inside the species' crown (space colonisation)
  const SHAPE = { round: t => sqrt(max(0, 1 - pow(abs(2 * t - 1), 2.2))), oval: t => pow(sin(PI * pow(t, .8)), .7), broad: t => pow(sin(PI * pow(t, 1.15)), .6), cone: t => t < .14 ? t / .14 : pow(1 - (t - .14) / .86, .85), vase: t => .25 + .75 * pow(sin(PI * min(1, t * .82)), 1.1) * (t > .97 ? .6 : 1), column: t => pow(sin(PI * pow(t, .55)), .5) };
  // h height, y0 clear trunk, r crown radius, lead how far a central leader runs, rt trunk radius, cells pictures of the cards, size m, n cards. Leafy crowns: ns sprigs that break the outline, boughs how many
  // masses, wide their half width (share of r, least and most), long how much longer than wide, lift how steeply they rise, thin how much of the light a leaf stops (1 a dense evergreen)
  // last: the picture of a spray that still has its leaves late in December, and the share of the sprays that do. They hold on in patches near the ends of the branches, not evenly
  const SPEC = {
    P1: { h: 9.5, y0: 3.1, r: 3.1, shape: 'oval', lead: .7, pts: 330, rt: .16, bark: 'plane', cells: ['twPlane'], size: 1.25, n: 330, ao: .8, up: .25 },
    P2: { h: 9.5, y0: 3, r: 3.3, shape: 'broad', lead: .55, pts: 330, rt: .17, bark: 'plane', cells: ['twPlane'], last: ['twPlaneLf', .12], size: 1.25, n: 330, ao: .74, up: .2 },
    P3: { h: 9.5, y0: 2.9, r: 3, shape: 'round', lead: .6, pts: 330, rt: .16, bark: 'plane', cells: ['twPlane'], last: ['twPlaneLf', .26], size: 1.25, n: 340, ao: .7, up: .2 },
    E: { h: 14, y0: 3.6, r: 5.8, shape: 'broad', lead: .25, pts: 420, rt: .36, bark: 'furrow', cells: ['twElm'], size: 1.75, n: 400, ao: .78, up: .25, droop: .25 },
    Q: { h: 14, y0: 4.2, r: 5.2, shape: 'broad', lead: .4, pts: 420, rt: .36, bark: 'plane', cells: ['twPlane'], last: ['twPlaneLf', .16], size: 1.75, n: 400, ao: .76, up: .2 },
    C: { h: 8.5, y0: 2.6, r: 3.3, shape: 'broad', lead: .2, pts: 300, rt: .15, bark: 'peel', cells: ['lfElm'], size: 1.15, n: 230, ns: 230, sprig: 'lfElm', boughs: 11, wide: [.34, .54], long: 1.35, droop: .5, thin: .5 },
    F1: { h: 8, y0: 2.6, r: 2.9, shape: 'round', lead: .3, pts: 300, rt: .19, bark: 'smooth', root: 1, cells: ['lfFicus', 'lfFicus2'], core: 1, sprig: 'sfFicus', size: 1.08, n: 186, ns: 396, boughs: 16, wide: [.40, .62], long: 1.08, glow: 0.32 },
    F2: { h: 8, y0: 2.5, r: 3.1, shape: 'broad', lead: .2, pts: 300, rt: .2, bark: 'smooth', root: 1, cells: ['lfFicus', 'lfFicus2'], core: 1, sprig: 'sfFicus', size: 1.08, n: 186, ns: 384, boughs: 15, wide: [.40, .60], long: 1.12, glow: 0.32 },
    M1: { h: 8.2, y0: 2.4, r: 2.3, shape: 'oval', lead: .92, pts: 280, rt: .14, bark: 'smooth', cells: ['lfMagnolia'], core: 1, sprig: 'sfMagnolia', size: 1.05, n: 162, ns: 300, boughs: 14, wide: [.38, .58], long: 1.3, glow: 0.3 },
    M2: { h: 8.2, y0: 2.5, r: 2.6, shape: 'oval', lead: .8, pts: 280, rt: .15, bark: 'smooth', cells: ['lfMagnolia'], core: 1, sprig: 'sfMagnolia', size: 1.05, n: 170, ns: 300, boughs: 13, wide: [.40, .58], long: 1.25, glow: 0.3 },
    B1: { h: 9, y0: 2.7, r: 2.3, shape: 'oval', lead: .8, pts: 280, rt: .14, bark: 'peel', cells: ['lfBox'], core: 1, sprig: 'sfBox', size: 1.08, n: 166, ns: 350, boughs: 15, wide: [.33, .56], long: 1.4, lift: .7, up: .3, glow: 0.34 },
    B2: { h: 9, y0: 2.6, r: 2.6, shape: 'round', lead: .6, pts: 280, rt: .15, bark: 'peel', cells: ['lfBox'], core: 1, sprig: 'sfBox', size: 1.08, n: 176, ns: 325, boughs: 14, wide: [.35, .57], long: 1.35, lift: .6, up: .2, glow: 0.34 },
    V: { h: 7, y0: 2.2, r: 2.95, shape: 'broad', lead: .18, pts: 280, rt: .14, bark: 'furrow', cells: ['lfPitto'], core: 1, sprig: 'sfPitto', size: 1.02, n: 150, ns: 292, boughs: 13, wide: [.38, .60], long: 1.2, glow: 0.42 },
    X: { h: 7.5, y0: 2.1, r: 3, shape: 'broad', lead: .1, pts: 300, rt: .22, bark: 'furrow', cells: ['lfMetro'], core: 1, sprig: 'sfMetro', size: 1.05, n: 190, ns: 290, boughs: 13, wide: [.36, .58], long: 1.2, lift: .3 },
    O: { h: 6, y0: 2, r: 2.3, shape: 'broad', lead: .2, pts: 260, rt: .13, bark: 'furrow', cells: ['lfOlive', 'lfOlive', 'twFine'], sprig: 'lfOlive', size: 1, n: 180, ns: 260, boughs: 11, wide: [.32, .52], long: 1.3, droop: .2, thin: .7 },
    G: { h: 9, y0: 2.8, r: 2.4, shape: 'oval', lead: .95, pts: 170, rt: .13, bark: 'furrow', cells: ['lfGinkgo'], size: 1.05, n: 260, ao: .85, up: .35 },
    R: { h: 9, y0: 2.6, r: 2.1, shape: 'cone', lead: .95, pts: 260, rt: .13, bark: 'furrow', cells: ['lfGum'], sprig: 'lfGum', size: 1.05, n: 220, ns: 280, boughs: 13, wide: [.32, .52], long: 1.3, up: .15, thin: .55 },
    L: { h: 8, y0: 2.6, r: 2.5, shape: 'oval', lead: .6, pts: 260, rt: .12, bark: 'smooth', cells: ['twFine'], size: 1.15, n: 330, ao: .8, up: .3 },
    K1: { h: 7.5, y0: 2.4, r: 2.1, shape: 'oval', lead: .6, pts: 260, rt: .12, bark: 'furrow', cells: ['lfPear', 'lfPear', 'twUp'], sprig: 'lfPear', size: .98, n: 240, ns: 280, boughs: 13, wide: [.32, .54], long: 1.5, lift: .8, up: .5, thin: .6 },
    H: { h: 5.8, y0: 2, r: 2.6, shape: 'vase', lead: .1, pts: 260, rt: .12, bark: 'smooth', cells: ['twFine'], size: 1.05, n: 330, ao: .8, up: .3 },
  };
  function skeleton(s) {
    const N = [], put = (x, y, z, p) => { N.push({ x, y, z, p, c: [], r: 0 }); if (p >= 0) N[p].c.push(N.length - 1); return N.length - 1; }, prof = SHAPE[s.shape], ch = s.h - s.y0, D = s.h * .052;
    let i = put(0, -.15, 0, -1), wx = 0, wz = 0; i = put(0, .12, 0, i); const top = s.y0 + ch * s.lead; for (let y = .55; y < top; y += y < s.y0 ? .6 : D) { wx += (R() - .5) * .07 * (y < s.y0 ? 1 : 1.6); wz += (R() - .5) * .07 * (y < s.y0 ? 1 : 1.6); i = put(wx, y, wz, i); }
    // a leafy crown is a handful of boughs, each its own round mass with air between them, not one ball
    // unlike in size, longer than wide, pointing out and up from the trunk
    const T = [], lobes = N.lobes = s.boughs ? Array.from({ length: s.boughs }, (_, i) => { const n = s.boughs, t = clamp((i + .5) / n * .94 + (R() - .5) * .10, .06, .95), a = i * 2.39996 + (R() - .5) * 1.1, w = s.r * mix(s.wide[0], s.wide[1], pow(R(), .8)) * (t > .8 ? .92 : 1), l = w * s.long, env = s.r * max(.34, prof(clamp(t, .1, .9))), q = max(0, env - (i % 3 === 0 ? .72 : .88) * l) * (t > .88 ? .45 : 1), up = (s.lift ?? .35) + max(0, t - .5) * 1.6 - (t < .2 ? .25 : 0), ax = norm([cos(a), up, sin(a)]); return { x: cos(a) * q, y: s.y0 + .12 * ch + t * ch * .84, z: sin(a) * q, r: w, l, ax }; }) : null;
    if (lobes) for (let k = 0; k < s.pts; k++) { const c = lobes[k % lobes.length], a = R() * 6.2832, e = R() * 2 - 1, q = pow(R(), .4) * c.r * .92, w = sqrt(1 - e * e) * q, p = [cos(a) * w, e * q, sin(a) * w], m = dot3(p, c.ax) * (c.l / c.r - 1); T.push({ x: c.x + p[0] + c.ax[0] * m, y: max(s.y0 * .96, c.y + p[1] + c.ax[1] * m), z: c.z + p[2] + c.ax[2] * m, n: -1, d: 1e9 }); }
    else for (let k = 0, g = 0; k < s.pts && g < 9999; g++) { const t = R(), a = R() * 6.2832, q = pow(R(), .42) * s.r * prof(t); if (q < .1 * s.r && R() < .5) continue; T.push({ x: cos(a) * q, y: s.y0 + .12 * ch * (1 - t) + t * ch, z: sin(a) * q, n: -1, d: 1e9 }); k++; }
    const start = N.findIndex(n => n.y > s.y0 * .93), kill = D * 1.5, reach = s.h * .42; const see = (t, a, b) => { for (let k = a; k < b; k++) { const n = N[k], d = hypot(n.x - t.x, n.y - t.y, n.z - t.z); if (d < t.d) { t.d = d; t.n = k; } } }; let A = T.slice(), known = max(1, start); for (const t of A) see(t, known, N.length); known = N.length;
    for (let it = 0; it < 70 && A.length; it++) {
      const g = new Map(); for (const t of A) if (t.d < reach) { const n = N[t.n], v = g.get(t.n) || [0, 0, 0], l = t.d || 1; v[0] += (t.x - n.x) / l; v[1] += (t.y - n.y) / l; v[2] += (t.z - n.z) / l; g.set(t.n, v); } if (!g.size) break;
      for (const [k, v] of g) { const n = N[k], b = norm(v), o = n.p >= 0 ? norm([n.x - N[n.p].x, n.y - N[n.p].y, n.z - N[n.p].z]) : [0, 1, 0], out = hypot(n.x, n.z) / s.r, d = norm([b[0] + o[0] * .45 + (R() - .5) * .25, b[1] + o[1] * .45 + (s.up || .05) * .5 - (s.droop || 0) * out * .8, b[2] + o[2] * .45 + (R() - .5) * .25]); if (n.c.length > 3) continue; put(n.x + d[0] * D, n.y + d[1] * D, n.z + d[2] * D, k); }
      if (N.length === known) break; for (const t of A) see(t, known, N.length); known = N.length; A = A.filter(t => t.d > kill);
    }
    for (let k = N.length - 1; k >= 0; k--) { const n = N[k]; n.r = n.c.length ? pow(n.c.reduce((a, c) => a + pow(N[c].r, 2.15), 0), 1 / 2.15) : 1; } const r0 = N[0].r, tip = .009, g = Math.log(s.rt / tip) / Math.log(r0); for (const n of N) n.r = tip * pow(n.r, g); // tips 9 mm, trunk as specified
    return N;
  }
  // How much light gets through a crown: leaves are counted in cubes of 40 cm, then followed toward the sky and toward a sun 26 degrees high in four directions. stop: how much of the light a card
  // holds back. Gives a function: place -> what Geo.lit wants
  function crownLight(cards, r, h, stop) {
    const Q = .4, gx = Math.ceil(r / Q), gw = gx * 2, gh = Math.ceil(h / Q), D = new Float32Array(gw * gw * gh); for (const c of cards) for (const t of [.2, .5, .8]) for (const w of [-.25, .25]) { const p = add(add(c.b, c.e, c.L * t), c.side, w * c.L), i = floor(p[0] / Q) + gx, j = floor(p[1] / Q), k = floor(p[2] / Q) + gx; if (i >= 0 && k >= 0 && j >= 0 && i < gw && k < gw && j < gh) D[(j * gw + k) * gw + i] += c.L * c.L * stop / 6 / (Q * Q * Q); }
    const through = (p, d) => { let v = 0; for (let t = .3; t < 7; t += Q) { const i = floor((p[0] + d[0] * t) / Q) + gx, j = floor((p[1] + d[1] * t) / Q), k = floor((p[2] + d[2] * t) / Q) + gx; if (i < 0 || k < 0 || i >= gw || k >= gw || j >= gh) break; if (j >= 0) v += D[(j * gw + k) * gw + i]; } return Math.exp(-v * Q); }, UP = [[0, 1, 0, .28], ...[0, 1, 2, 3, 4].map(i => [cos(i * 1.257) * .8, .6, sin(i * 1.257) * .8, .108]), ...[0, 1, 2].map(i => [cos(i * 2.094 + .5) * .85, -.5, sin(i * 2.094 + .5) * .85, .06])], LOW = [[.895, .446, 0], [0, .446, .895], [-.895, .446, 0], [0, .446, -.895]];
    return p => { let a = 0; for (const u of UP) a += through(p, u) * u[3]; return [mix(.32, 1, a), through(p, LOW[0]), through(p, LOW[1]), through(p, LOW[2]), through(p, LOW[3])]; };
  }
  // the square that a model fills in its far picture, in metres
  const span = (B, h) => { const P = B.p.view; let y = h, x = 0; for (let i = 0; i < P.length; i += 4) { y = max(y, P[i + 1]); x = max(x, abs(P[i])); } return max(y, x * 2) * 1.045; };
  // height and reach: all that planting asks of a model, so that another processor can grow them meanwhile (Plants.grown)
  const size = s => ({ h: s.h, r: s.r + s.size * .4 }), SIZE = { D: { h: 12.3, r: 4.2 }, U: { h: 5, r: 1.9 }, N: { h: 14, r: 1.7 }, J: { h: 3.2, r: 1.35 } };
  function growTree(s, sd) {
    seed(sd); const N = skeleton(s), P = k => [N[k].x, N[k].y, N[k].z], hi = new Geo(), lo = new Geo(), low = new Geo(), ch = s.h - s.y0, o = [0, s.y0 + ch * .42, 0];
    const flex = p => clamp(pow(max(0, (p[1] - s.y0 * .5) / (s.h - s.y0 * .5)), 1.4) * .55 + hypot(p[0], p[2]) / s.r * .3 * smooth(s.y0 * .6, s.y0, p[1]), 0, 1), wood = p => p[1] < s.y0 ? mix(.92, .8, smooth(s.y0 * .6, s.y0, p[1])) * foot(p) : .78;
    const near = p => { let b = null, m = 9; for (const c of N.lobes) { const q = [p[0] - c.x, p[1] - c.y, p[2] - c.z], a = dot3(q, c.ax), d = sqrt(max(0, dot3(q, q) - a * a) / (c.r * c.r) + a * a / (c.l * c.l)); if (d < m) { m = d; b = c; } } return [m, b]; }, facing = (p, c) => { const q = [p[0] - c.x, p[1] - c.y, p[2] - c.z], a = dot3(q, c.ax); return norm([0, 1, 2].map(k => (q[k] - c.ax[k] * a) / (c.r * c.r) + c.ax[k] * a / (c.l * c.l))); };
    // ----- the cards: where each stands and what it shows. The first nl of them make the simple model: with distance they grow while the others shrink away one after the other
    const leafy = !!s.boughs, cards = [], site = []; N.forEach((n, k) => { if (n.r > .034 || n.y < s.y0 * .9) return; const p = P(k), q = P(n.p), d = norm(add(p, q, -1)), tips = !n.c.length; site.push([p, d, tips ? 0 : 1]); if (tips) site.push([p, d, 2], [add(p, d, -s.size * .3), d, 3]); }); for (let i = site.length - 1; i > 0; i--) { const j = floor(R() * (i + 1)); [site[i], site[j]] = [site[j], site[i]]; }
    const glow = N.lobes ? N.lobes.map((_, i) => .5 + .5 * sin(i * 2.4 + 1)) : null; // with s.glow whole boughs and whole sprays stand in the light and others in the shade, not one leaf beside the next
    const place = (p, d, L, cell, wide, m, hang) => { // a card at p, along d
      const e = norm(d), a = R() * 6.28, [u, w] = frame(e), side = [0, 1, 2].map(k => u[k] * cos(a) + w[k] * sin(a)), b = add(p, e, -L * .16), tip = add(b, e, L), q = add(b, e, L * .6), out = norm(add(p, o, -1)); let n, k = (leafy ? .92 : .80) + R() * .16, yg = (R() - .5) * .5; if (leafy) { const [dist, c] = near(q); n = norm(add(add(add(facing(q, c), out, .55), [0, 1, 0], .30), [R() - .5, R() - .5, R() - .5], .75)); if (s.glow) k *= 1 - s.glow * (.6 * glow[N.lobes.indexOf(c)] + .4 * hash2(cards.length, 7)); yg += smooth(.7, 1.2, dist) * .28 + (hang ? .10 : 0); } else n = norm(add(add(out, [0, 1, 0], .3), e, .25));
      cards.push({ b, e, side, L, wide, cell, k: [k * (1 + yg * .20), k * (1 + yg * .07), k * (1 - yg * .16)], n, f: flex(p), f1: min(1, flex(tip) + .12), mid: add(b, e, L / 2), tip });
    };
    // the middle of each bough: two broad dark sprays, through which hardly any sky comes. First in the list, so that the simple trees have them too
    if (s.core) for (const c of N.lobes) for (let i = 0; i < 2; i++) {
      const a = R() * 3.14 + i * 1.57, d = norm([cos(a) * .6 + c.ax[0], .5 + R() * .5, sin(a) * .6 + c.ax[2]]), L = c.r * 1.75, b = [c.x, c.y, c.z].map((v, q) => v - d[q] * L * .34);
      place(b, d, L, i ? 'lfFicus2' : 'lfFicus', 1, 0); /* always the picture with the smallest leaves: these sprays are twice as large as the others, and with their own the leaves were a foot long */ const q = cards[cards.length - 1]; q.k = q.k.map(v => v * .72); q.dark = true;
    }
    const held = new Set(); if (s.last) { const patch = ([p, , m]) => sin(p[0] * 1.3 + 1.7 * sin(p[2] * .9)) + sin(p[1] * 1.1 + p[2] * .8) + hypot(p[0], p[2]) / s.r - (m === 1 ? 9 : 0); site.slice().sort((a, b) => patch(b) - patch(a)).slice(0, Math.round(site.length * s.last[1])).forEach(q => held.add(q)); }
    for (let i = 0, g = 0; cards.length < s.n && g < 4000; i++, g++) { const [p, d, m] = site[i % site.length], out = norm(add(p, o, -1)), rnd = [R() - .5, R() - .5, R() - .5]; if (leafy && near(p)[0] < .55 && R() < .7) continue; /* hardly a leaf grows in the dark middle */ let e = norm(add(add(add(d, out, .5), rnd, m ? 1.7 : .7), [0, 1, 0], (s.up || 0) * .5 - (leafy ? .15 : 0) - (s.droop || 0))); if (leafy && e[1] < -.75) e = norm([e[0], -.4, e[2]]); place(p, e, s.size * (leafy ? 1.13 : 1) * (.78 + R() * .44), held.has(site[i % site.length]) ? s.last[0] : s.cells[i % s.cells.length], leafy ? .98 : .92, m); }
    const nl = leafy ? s.n : 170, ns = leafy ? 84 : 64;
    if (leafy) for (let i = 0, g = 0; i < s.ns && g < 9000; g++) { // sprigs on the skin of the boughs, reaching out of it by a hand or two; none where another bough covers the place
      const c = N.lobes[g % N.lobes.length], y = R() * 2 - 1, a = R() * 6.2832, w = sqrt(1 - y * y), v = [cos(a) * w, y, sin(a) * w], m = dot3(v, c.ax) * (c.l / c.r - 1), p = [0, 1, 2].map(k => [c.x, c.y, c.z][k] + (v[k] + c.ax[k] * m) * c.r * (.78 + pow(R(), 2.2) * .44)); if (p[1] < s.y0 * .92 || near(p)[1] !== c || v[1] < -.6 && R() < .5 || !N.some(n => n.y > s.y0 * .8 && abs(n.x - p[0]) + abs(n.y - p[1]) + abs(n.z - p[2]) < .95)) continue; /* a twig must be there to carry it */ const L = s.size * (.54 + R() * .28); place(p, add(add(add(facing(p, c), [0, 1, 0], .35 + (s.up || 0) * .8 - (s.droop || 0) * 1.3), c.ax, .4), [R() - .5, R() - .5, R() - .5], 1.1), L, s.sprig, .98, 0, true); i++; }
    if (leafy) { // the simple trees are the first of the list: the dark middles, then branches and sprigs in turn, so that their outline is made of sprigs as well
      const core = cards.filter(c => c.dark), twig = cards.slice(0, s.n).filter(c => !c.dark), rim = cards.slice(s.n), mixed = [];
      while (twig.length || rim.length) { if (twig.length) mixed.push(twig.shift()); if (rim.length) mixed.push(rim.shift()); }
      cards.length = 0; cards.push(...core, ...mixed);
    }
    const light = crownLight(cards, s.r + 1.6, s.h + 1.5, leafy ? .22 * (s.thin || 1) : .07);
    for (const c of cards) { c.l0 = light(add(c.b, c.e, c.L * .15)); c.l1 = light(add(c.tip, c.n, .1)); if (c.dark) { c.l0 = c.l0.map(v => v * .78); c.l1 = c.l1.map(v => v * .78); } }
    // chains of nodes along the thickest child
    const chains = [], walk = (k, from) => { const c = from >= 0 ? [from, k] : [k]; for (; ;) { const n = N[k]; if (!n.c.length) break; let b = n.c[0]; for (const q of n.c) if (N[q].r > N[b].r) b = q; for (const q of n.c) if (q !== b) walk(q, k); c.push(k = b); } chains.push(c); }; walk(0, -1);
    for (const c of chains) {
      const r1 = c.length > 1 ? N[c[1]].r : 0, trunk = c[0] === 0, pts = c.map(P); if (!trunk) pts[0] = add(pts[0], add(pts[1], pts[0], -1), .1);
      const rad = L => i => (i === 0 && !trunk ? min(N[c[1]].r * 1.12, N[L[0]].r) : N[L[i]].r);
      const thin = (L, keep) => L.filter((_, i) => i < 2 || i === L.length - 1 || i % keep === 0);
      if (trunk) { const t = thin(c, 2), roots = s.root || .9, three = s.bark === 'plane'; tube(hi, ...rooted(pts, rad(c), [.04, .26]), 12, s.bark, wood, flex, roots, 0, light); tube(lo, ...rooted(t.map(P), rad(t), [.26]), three ? 6 : 8, s.bark, wood, flex, roots, 0, light); tube(low, t.map(P), rad(t), three ? 3 : 4, s.bark, wood, flex, roots, 0, light); }
      else { if (r1 > .011) { const t = thin(c, r1 > .03 ? 1 : 2); tube(hi, t.map((k, i) => i ? P(k) : pts[0]), rad(t), r1 > .055 ? 6 : r1 > .025 ? 4 : 3, s.bark, wood, flex, 0, r1 > .032 ? 0 : clamp((r1 - .011) / .021, .02, .9), light); } if (r1 > .032) { const t = thin(c, 2); tube(lo, t.map((k, i) => i ? P(k) : pts[0]), rad(t), 3, s.bark, wood, flex, 0, clamp((r1 - .03) / .1, .05, .9), light); } }
    }
    const sum = (a, z) => { let v = 0; for (let i = a; i < z; i++) v += cards[i].L * cards[i].L; return v; }, nc = cards.length, grown = pow(sum(0, nc) / sum(0, nl), leafy ? .52 : .42), mored = pow(nl / ns, leafy ? .44 : .36), splay = leafy ? .55 : 0;
    cards.forEach(({ b, e, side, L, wide, cell, k, n, f, f1, mid, l0, l1, dark }, i) => {
      const grow = dark ? 1 : grown, more = dark ? 1 : mored; // the dark middles are large enough from the start; code 0: they neither grow nor thin out
      hi.k = [...mid, i < nl ? 1 - grow : .02 + .88 * (i - nl) / max(1, nc - nl)]; hi.card(b, e, side, L, L * wide, cell, k, n, f, f1, l0, l1, splay); if (i >= nl) return; const L1 = L * grow, L2 = L1 * more;
      lo.k = [...mid, i < ns ? 1 - more : .02 + .88 * (i - ns) / (nl - ns)]; lo.card(add(mid, e, -L1 / 2), e, side, L1, L1 * wide, cell, k, n, f, f1, l0, l1, splay); if (i < ns) low.card(add(mid, e, -L2 / 2), e, side, L2, L2 * wide, cell, k, n, f, f1, l0, l1, splay); }); hi.k = lo.k = null;
    return { hi, lo, low, ...size(s), far: span(hi, s.h) };
  }
  // ---------- palms
  function palm(kind) {
    seed(kind === 'D' ? 501 : 777); const hi = new Geo(), lo = new Geo(), queen = kind === 'U', big = kind === 'D', date = big || queen, h = big ? 11 : queen ? 4.6 : 14, yc = big ? 8.6 : queen ? 3.5 : 12.6; const bend = p => pow(clamp(p[1] / h, 0, 1), 2) * (date ? .1 : .22), lx = date ? .1 : .35, line = n => Array.from({ length: n }, (_, i) => { const t = i / (n - 1); return [lx * t * t, i ? t * yc : -.25, lx * .4 * t * t]; });
    const rt = queen ? (t => .10 + .05 * Math.exp(-t * 12)) : date ? (t => t < .06 ? .47 : t > .82 ? mix(.37, .52, (t - .82) / .18) : .37 + .03 * sin(t * 17)) : (t => .145 + .075 * Math.exp(-t * 16) + .040 * (1 - t) + .006 * sin(t * 23) + (t > .93 ? .05 * (t - .93) / .07 : 0));
    // the leaves first, as a plan, then the light that gets through them, then the numbers
    const top = [lx, yc, lx * .4], cards = [], todo = []; let light = null;
    if (date) { // the trimmed "pineapple" of old leaf bases under the crown
      if (big) todo.push(() => { for (const [B, n] of [[hi, 12], [lo, 12]]) { const Y = [-1.15, -.55, .1, .75], Q = [.40, .66, .70, .3], [X0, Y0] = cellXY(CELL.stub), row = Y.map((y, j) => Array.from({ length: n + 1 }, (_, q) => { const a = q / n * 6.2832, N = [cos(a), .1, sin(a)]; const at = [top[0] + N[0] * Q[j], top[1] + y, top[2] + N[2] * Q[j]]; B.lit = light(add(at, N, .1)); const v = B.v(at, N, (X0 + 3 + 250 * (q / n * 3 % 1.0001)) / AW, (Y0 + 250 - j / 3 * 244) / AH, mix(1, .7, j / 3), .1); B.lit = null; return v; })); for (let j = 0; j < 3; j++) for (let q = 0; q < n; q++) B.i.push(row[j][q], row[j + 1][q], row[j + 1][q + 1], row[j][q], row[j + 1][q + 1], row[j][q + 1]); } });
      const [FX, FY] = cellXY(CELL.frond), frond = (B, a, el, L, segs, k, dead) => { // rachis arcs over under its own weight
        const q0 = big ? 1 : .2; let last2, p = add(top, [cos(a) * .3 * q0, .55 * q0, sin(a) * .3 * q0]), e = el; const s = [-sin(a), 0, cos(a)], P0 = [p], E = [e]; for (let i = 0; i < segs; i++) { const l = L / segs; p = add(p, [cos(a) * cos(e) * l, sin(e) * l, sin(a) * cos(e) * l]); e -= (1.5 + max(0, el) * .55) / segs * (.55 + .45 * i / segs); P0.push(p); E.push(e); }
        const W = big ? .62 : .42; for (let i = 0; i < segs; i++) cards.push({ b: P0[i], e: norm(add(P0[i + 1], P0[i], -1)), side: s, L: L / segs * 1.2 }); todo.push(() => { let last; for (let i = 0; i <= segs; i++) { const t = i / segs, u = (FX + 2 + t * 508) / AW, c = P0[i], up = [-cos(a) * sin(E[i]), cos(E[i]), -sin(a) * sin(E[i])], n = norm(add(up, [cos(a), .2, sin(a)], .4)), f = .15 + t * .75, kd = k * mix(.55, 1.05, smooth(0, .4, t)), kk = dead ? [kd * .98, kd * .77, kd * .74] : [kd, kd, kd], dim = q => kk.map(v => v * q), hw = dead ? W * .7 : W, eL = add(add(c, s, -hw), up, .2), eR = add(add(c, s, hw), up, .2), lit = light(add(c, up, .15)), sd = add(n, s, .55), sl = add(n, s, -.55), side = (G, p, y, k, m) => { G.k = m; G.lit = lit; const q = G.v(p, y < 100 ? norm(sl) : y > 200 ? norm(sd) : n, u, (FY + y) / AH, k, f); G.k = G.lit = null; return q; }, row = [side(hi, eL, 3, kk), side(hi, c, 128, dim(.9), [...add(c, up, .2), 1]), side(hi, eR, 253, kk)], flat = [side(lo, eL, 3, dim(.97)), side(lo, eR, 253, dim(.97))]; if (last2) lo.i.push(last2[0], flat[0], flat[1], last2[0], flat[1], last2[1]); last2 = flat; if (last) for (let q = 0; q < row.length - 1; q++) B.i.push(last[q], row[q], row[q + 1], last[q], row[q + 1], last[q + 1]); last = row; } });
      };
      const nf = big ? 66 : 17, Lf = big ? [2.9, 4.1] : [1.5, 2.1], dn = big ? -.62 : -.15; for (let i = 0; i < nf; i++) { const t = i / (nf - 1), el = mix(1.38, dn, pow(t, .85)); frond(hi, i * 2.39996 + R() * .2, el + (R() - .5) * .12, mix(Lf[0], Lf[1], min(1, t * 2.4)) * (.88 + R() * .20), 5, mix(.92, .74, t) * (.84 + R() * .28)); } if (big) for (let i = 0; i < 26; i++) frond(hi, i * 2.39996 + R() * .8, -.78 - R() * .56, 2.4 + R() * 1.3, 5, .50 + R() * .34, true); /* the last to die still hang, brown, against the trunk */ // the simple palm has the same fronds without the fold along the middle, which flattens out with distance
      if (big) for (let i = 0; i < 5; i++) { const a = i * 2.2, d = norm([cos(a), .15, sin(a)]); for (const B of [hi, lo]) B.card(add(top, [0, .45, 0]), d, norm(cross(d, [0, 1, 0])), 1.7, .9, 'fruit', .95, [0, 1, 0], .1, .5); }
    } else for (let i = 0, n = 62; i < n; i++) { // Mexican fan palm: a small round head on a thin trunk. Each leaf is folded along its middle and hangs over at the tips; under them a short skirt of dead ones
      const t = i / (n - 1), dead = t > .72, a = i * 2.39996 + R() * .4, el = dead ? mix(-.85, -1.35, (t - .72) / .28) + (R() - .5) * .2 : mix(1.35, -.62, pow(t / .72, .85)) + (R() - .5) * .16, d = [cos(a) * cos(el), sin(el), sin(a) * cos(el)], s = norm([-sin(a) + (R() - .5) * .3, (R() - .5) * .3, cos(a)]), stalk = dead ? .30 + R() * .25 : mix(.34, .66, t / .72) * (.80 + R() * .36), b = add(top, [cos(a) * .1, dead ? -.12 : .1, sin(a) * .1]), e = add(b, d, stalk), fd = norm(add(d, [0, -1, 0], dead ? .5 : .18 + .35 * t)), up = norm(cross(fd, s)), k = (dead ? .8 : mix(.95, .78, t)) * (.86 + R() * .26), S = (dead ? .78 : 1.02) * (.84 + R() * .28), cell = dead ? 'fanDead' : 'fan', [X, Y] = cellXY(CELL[cell]), hang = dead ? .10 : .20 + .18 * t, f0 = add(e, fd, -S * .18), un = up[1] < 0 ? -1 : 1;
      cards.push({ b: e, e: fd, side: s, L: S }); todo.push(() => {
        const v0 = (cellXY(CELL.agave)[0] + 128) / AW, vy = (cellXY(CELL.agave)[1] + 100) / AH, q = hi.p.length / 4, nn = add(up, [0, 0, 0], 0).map(v => v * un), l0 = light(e), l1 = light(add(e, fd, S)); const rib = norm(add(s, up)); hi.lit = l0; for (const [p, w] of [[b, -.030], [b, .030], [e, .020], [e, -.020]]) hi.v(add(p, rib, w), nn, v0, vy, [.58, .56, .38], p === b ? .1 : .5); hi.i.push(q, q + 1, q + 2, q, q + 2, q + 3);
        for (const [B, rows] of [[hi, [0, .62, 1]], [lo, [0, 1]]]) { let last = null; for (const r of rows) { const c = add(add(f0, fd, S * r), up, -un * hang * S * r * r), row = [-1, 0, 1].map(w => { B.lit = r > .5 ? l1 : l0; const v = B.v(add(add(c, s, w * S * .54), up, -un * abs(w) * S * .16), norm(add(add(nn, s, w * .6), d, .5)), (X + 128 + w * 125) / AW, (Y + 254 - r * 252) / AH, k * (r > .5 ? 1.08 : .9), .4 + r * .55); return v; }); if (last) for (let j = 0; j < 2; j++) B.i.push(last[j], last[j + 1], row[j + 1], last[j], row[j + 1], row[j]); last = row; } } hi.lit = lo.lit = null; });
    }
    light = crownLight(cards, big ? 5.6 : 3.2, h + 3, big ? .34 : .30); for (const [B, n, sd] of [[hi, queen ? 7 : date ? 16 : 14, 16], [lo, 8, 8]]) tube(B, ...rooted(line(n), i => rt(i / (n - 1)), B === hi ? [.04, .16, .34, .6] : [.2]), sd, big ? 'palm' : 'fan', p => (date ? .92 : .86) * foot(p), bend, big ? .30 : .55, 0, light); for (const f of todo) f();
    return { hi, lo, ...SIZE[kind], far: span(hi, h) };
  }

  // Mediterranean fan palm: several stems from one foot, each leaning out, brown with old fibre, stiff grey-green fans on thin stalks close above one's head
  function clump() {
    seed(913); const hi = new Geo(), lo = new Geo(), cards = [], todo = [], tops = []; let light = null;
    [[.10, 2.55, .05], [.72, 1.95, .18], [-.55, 1.60, .42], [-.18, 1.15, -.62], [.50, .80, -.48]].forEach(([tx, ty, tz], j) => {
      const top = [tx, ty, tz], line = n => Array.from({ length: n }, (_, i) => { const t = i / (n - 1); return [tx * (.22 + .78 * pow(t, .8)), i ? t * ty : -.12, tz * (.22 + .78 * pow(t, .8))]; }); tops.push([line, ty]);
      const n = j < 3 ? 34 : 24, low = [tx * .12, ty * .10 + .05, tz * .12]; for (let i = 0; i < n; i++) { const t = i / (n - 1), dead = t > .90, a = i * 2.39996 + j + R() * .4, el = (dead ? mix(-.75, -1.2, (t - .9) / .1) : mix(1.42, -.55, pow(t / .9, .85))) + (R() - .5) * .16, d = [cos(a) * cos(el), sin(el), sin(a) * cos(el)], s = norm([-sin(a) + (R() - .5) * .3, (R() - .5) * .3, cos(a)]), stalk = (dead ? .16 : mix(.30, .50, t)) * (.88 + R() * .24), b = add(add(top, low, -min(1.6, t * 1.7)), [cos(a) * .05, .03, sin(a) * .05]), e = add(b, d, stalk), fd = norm(add(d, [0, 1, 0], dead ? -.4 : .10)), up = norm(cross(fd, s)), k = (dead ? .8 : mix(.98, .78, t)) * (.86 + R() * .26), S = (dead ? .42 : j < 3 ? .66 : .54) * (.86 + R() * .26), [X, Y] = cellXY(CELL[dead ? 'fanDead' : 'fan']), hang = dead ? .10 : .05, f0 = add(e, fd, -S * .16), un = up[1] < 0 ? -1 : 1;
        cards.push({ b: e, e: fd, side: s, L: S }); todo.push(() => {
          const v0 = (cellXY(CELL.agave)[0] + 128) / AW, vy = (cellXY(CELL.agave)[1] + 100) / AH, q = hi.p.length / 4, nn = up.map(v => v * un), l0 = light(e), l1 = light(add(e, fd, S)); const rib = norm(add(s, up)); hi.lit = l0; for (const [p, w] of [[b, -.016], [b, .016], [e, .011], [e, -.011]]) hi.v(add(p, rib, w), nn, v0, vy, [.54, .55, .42], .3); hi.i.push(q, q + 1, q + 2, q, q + 2, q + 3);
          for (const [B, rows] of [[hi, [0, .62, 1]], [lo, [0, 1]]]) { let last = null; for (const r of rows) { const c = add(add(f0, fd, S * r), up, -un * hang * S * r * r), row = [-1, 0, 1].map(w => { B.lit = r > .5 ? l1 : l0; return B.v(add(add(c, s, w * S * .54), up, un * abs(w) * S * .14), norm(add(add(nn, s, -w * .5), d, .5)), (X + 128 + w * 125) / AW, (Y + 254 - r * 252) / AH, k * (r > .5 ? 1.06 : .9), .2 + r * .3); }); if (last) for (let j = 0; j < 2; j++) B.i.push(last[j], last[j + 1], row[j + 1], last[j], row[j + 1], row[j]); last = row; } } hi.lit = lo.lit = null; });
      }
    });
    light = crownLight(cards, 1.7, 3.2, .30); for (const [line, ty] of tops) for (const [B, n, sd] of [[hi, 6, 9], [lo, 4, 6]]) tube(B, line(n), i => i === n - 1 ? .035 : .070 + .02 * Math.exp(-i / (n - 1) * 5) + (i === n - 2 ? .012 : 0), sd, 'palm', p => .84 * foot(p), () => .02, .4, 0, light); for (const f of todo) f();
    return { hi, lo, ...SIZE.J, far: span(hi, 3.2) };
  }

  // ---------- shrubs, grasses and succulents
  function shrub(kind) {
    const B = new Geo(); seed(kind.length * 97 + kind.charCodeAt(0));
    const DEEP = [.16, .22, .22, .22, .22], OUT = [1, 1, 1, 1, 1], spiky = (cell, n, L, W, lean) => { B.up = 2.1; for (let i = 0; i < n; i++) { const a = i * 2.4, q = lean * (.3 + .7 * (i % 4) / 3), d = norm([cos(a) * q, 1, sin(a) * q]), s = [-sin(a), 0, cos(a)]; B.card([cos(a) * .05, -.05 - R() * .03, sin(a) * .05], d, s, L * (.62 + R() * .62), W * (.8 + R() * .4), cell, .34 + R() * .14, norm([cos(a) * .5, 1, sin(a) * .5]), 0, .8, DEEP, OUT); } };
    const dome = (cell, n, r, h, size, ao, up) => { for (let i = 0; i < n; i++) { const t = (i + .5) / n, y = pow(t, .8), a = i * 2.39996, q = sqrt(max(0, 1 - y * y * .92)), p = [cos(a) * q * r * .72, y * h * .74 + .02, sin(a) * q * r * .72], d = norm([cos(a) * q * 1.1 + (R() - .5) * .5, y * .9 + up, sin(a) * q * 1.1 + (R() - .5) * .5]), g = R() * 6.28, [u, w] = frame(d), s = [0, 1, 2].map(k => u[k] * cos(g) + w[k] * sin(g)); B.card(add(p, d, -size * .35), d, s, size * (.7 + R() * .65), size, cell, mix(ao, 1, y * .5 + .5 * R()), norm([p[0] + R() - .5, p[1] * .8 + .15 + (R() - .5) * .5, p[2] + R() - .5]), .1, .5, [.12 + y * .4, .15, .15, .15, .15].map(v => v + y * .2), [.45 + y * .55, .8, .8, .8, .8].map(v => min(1, v + y * .2))); } };
    if (kind === 'sedge') spiky('sedge', 9, .72, .95, .5); else if (kind === 'rush') spiky('rush', 8, .85, .62, .3); else if (kind === 'strap') spiky('strap', 9, .72, .8, .55); else if (kind === 'salvia') { spiky('salvia', 10, .72, .8, .6); } else if (kind === 'flower') spiky('flower', 7, .5, .6, .4);
    else if (kind === 'shrub') dome('shrub', 42, .62, 1.05, .58, .45, .35); else if (kind === 'rosemary') dome('rosemary', 25, .52, .62, .48, .55, .5);
    else if (kind === 'ivy') { for (let i = 0; i < 16; i++) { const a = i * 2.4, r = .12 + .5 * sqrt(i / 16), d = norm([cos(a), .22 + R() * .3, sin(a)]), s = [-sin(a), (R() - .5) * .3, cos(a)]; B.card([cos(a) * r * .6 + (R() - .5) * .3, .04 + R() * .08, sin(a) * r * .6 + (R() - .5) * .3], d, s, .55, .55, 'ivy', .7 + R() * .3, [0, 1, 0], .02, .1); } }
    else if (kind === 'hedge') { // one clipped metre: a solid body with loose shoots breaking the edges
      const [X, Y] = cellXY(CELL.hedge), w = .52, half = .22, top = .87;
      // the body in plan: a long hexagon with blunt noses, so that a row of them is one hedge with soft dents, and its end is round. As a box it ended in a black square with razor edges
      const plan = [[-w, -.09], [-w + .16, -half], [0, -half - .02], [w - .16, -half], [w, -.09], [w, .09], [w - .16, half], [0, half + .02], [-w + .16, half], [-w, .09]].map(([x, z]) => [x + (R() - .5) * .03, z + (R() - .5) * .04]);
      const n = plan.length, way = [0]; plan.forEach((a, i) => { const b = plan[(i + 1) % n]; way.push(way[i] + hypot(b[0] - a[0], b[1] - a[1])); });
      const TILE = .52, turn = [0]; for (let i = 0, u = 0, s = 1; i < n; i++) { const l = (way[i + 1] - way[i]) / TILE; if (u + s * l > 1 || u + s * l < 0) s = -s; turn.push(u = clamp(u + s * l, 0, 1)); } // the picture runs round the body there and back, and turns only at corners
      const U = (u, v) => [(X + 12 + u * 232) / AW, (Y + 244 - v * 232) / AH];
      const rows = [[-.05, .70, .30, .22, 0], [.44, 1.04, .72, .62, 1], [top - .12, 1, .80, .88, .40], [top, .70, .84, 1, .12]].map(([y, wide, k, l, v]) => plan.concat([plan[0]]).map(([x, z], i) => {
        B.lit = [l, l, l, l, l]; const N = norm([x / w * .7 + (R() - .5) * .3, y > .8 ? 1.2 : .28, z / half + (R() - .5) * .3]), at = wide < 1 ? .5 + .5 * wide : wide; return B.v([x * at, y + (y > 0 ? (i % n % 3 - 1) * .018 : 0), z * wide], N, ...U(turn[i], v), k, max(0, y) * .08);
      }));
      for (let j = 0; j < 3; j++) for (let i = 0; i < n; i++) B.i.push(rows[j][i], rows[j + 1][i], rows[j + 1][i + 1], rows[j][i], rows[j + 1][i + 1], rows[j][i + 1]);
      B.lit = [1, 1, 1, 1, 1]; const lid = plan.map(([x, z], i) => B.v([x * .85, top + (i % 3 - 1) * .018, z * .70], [0, 1, 0], ...U(clamp(.5 + x / 1.1, 0, 1), clamp(.5 + z / 1.1, 0, 1)), .80, .08)); // the top has the picture from above, or it is drawn out into stripes
      for (let i = 1; i < n - 1; i++) B.i.push(lid[0], lid[i + 1], lid[i]);
      B.lit = null; const round = s => { let i = 0; while (way[i + 1] < s) i++; const a = plan[i], b = plan[(i + 1) % n], q = (s - way[i]) / (way[i + 1] - way[i]), l = hypot(b[0] - a[0], b[1] - a[1]); return [mix(a[0], b[0], q), mix(a[1], b[1], q), (b[1] - a[1]) / l, -(b[0] - a[0]) / l]; };
      for (let i = 0; i < 54; i++) { // loose shoots: on the top upright, round the body lying against it, one over the other
        const side = i % 10 > 2, L = side ? .27 + R() * .17 : .17 + R() * .14; let p, dir, N;
        if (side) { const [x, z, nx, nz] = round((i * .6180 + R() * .1) % 1 * way[n] * .9999), a = (R() - .5) * 1.1, skirt = i % 10 > 6, y = skirt ? .13 + R() * .12 : .06 + .62 * R(); p = [x - nx * .01, y, z - nz * .01]; dir = skirt ? norm([-nz * a + nx * .34, -.35 - R() * .6, nx * a + nz * .34]) /* round the foot they hang to the ground, no two alike */ : norm([-nz * a + nx * (.22 + R() * .3), .5 + R() * .7, nx * a + nz * (.22 + R() * .3)]); N = norm([nx * 1.2 + (R() - .5) * .5, .5, nz * 1.2 + (R() - .5) * .5]); }
        else { p = [(R() * 2 - 1) * w * .92, top - .06, (R() * 2 - 1) * half * .8]; dir = norm([(R() - .5) * .8, 1, (R() - .5) * .8]); N = norm([(R() - .5) * .6, 1, (R() - .5) * 1.2]); }
        const [u] = frame(dir), flat = side ? norm(cross(dir, N)) : u, q = side ? .38 + p[1] * .7 : 1; B.card(p, dir, flat, L, L * 1.05, 'shrub', .66 + R() * .34, N, .05, .2, [q, q, q, q, q], [1, 1, 1, 1, 1]);
      }
    } else if (kind === 'agave') for (let i = 0; i < 26; i++) { const t = i / 26, a = i * 2.39996, el = mix(.18, 1.35, t), L = mix(.62, .4, t), d = [cos(a) * cos(el), sin(el), sin(a) * cos(el)], s = [-sin(a), 0, cos(a)], n = norm(cross(s, d)).map(v => -v), [X, Y] = cellXY(CELL.agave), b = [cos(a) * .04, .05, sin(a) * .04], m = add(add(b, d, L * .5), n, -.05), e = add(add(b, d, L), n, .03), W = .075, k = mix(.62, 1, t), V = (p, u, v, kk) => B.v(p, n, (X + 4 + u * 248) / AW, (Y + 252 - v * 248) / AH, kk, 0), q = V(add(b, s, -W * .7), 0, 0, k * .6); V(add(b, s, W * .7), 1, 0, k * .6); V(add(add(m, s, W), n, .04), 1, .55, k); V(m, .5, .55, k * .9); V(add(add(m, s, -W), n, .04), 0, .55, k); V(e, .5, 1, k); B.i.push(q, q + 1, q + 3, q + 1, q + 2, q + 3, q, q + 3, q + 4, q + 4, q + 3, q + 5, q + 3, q + 2, q + 5); }
    return B;
  }

  // ---------- far trees: each model seen once from the front, in a cell of 128 points, shown as a card facing the camera; 5 x 5 cells. It is the model itself that is drawn, triangle by triangle into
  // a depth buffer at twice the size, with the light of its crown: so the outline and the brightness stay what they were when a tree goes over into its picture
  function* paintFar(atlas, models) {
    let W = AW, H = AH, A = atlas; for (let i = 0; i < 3; i++) { W >>= 1; H >>= 1; const c = document.createElement('canvas'); c.width = W; c.height = H; c.getContext('2d', { willReadFrequently: true }).drawImage(A, 0, 0, W, H); if (A !== atlas) A.width = A.height = 0; A = c; } const T = A.getContext('2d').getImageData(0, 0, W, H).data; A.width = A.height = 0; yield; // the leaves an eighth as large
    const N = 256, CS = 128, out = { width: CS * 5, height: CS * 5, px: new Uint8Array(CS * CS * 100) }, zb = new Float32Array(N * N), cb = new Uint8Array(N * N * 4), of = a => a.view || a;
    for (const [q, m] of models.entries()) {
      const B = m.hi; const P = B.plain ? even(B.p.view.slice()) : B.p, /* whoever paints them, before or after they are handed over: the same picture */ U = of(B.t), C = of(B.c), I = of(B.i), s = N / m.far; zb.fill(-1e9); cb.fill(0);
      for (let t = 0; t < I.length; t += 3) {
        const a = I[t], b = I[t + 1], c = I[t + 2], ax = N / 2 + P[a * 4] * s, ay = N - 2 - P[a * 4 + 1] * s, bx = N / 2 + P[b * 4] * s, by = N - 2 - P[b * 4 + 1] * s, cx = N / 2 + P[c * 4] * s, cy = N - 2 - P[c * 4 + 1] * s, ar = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay); if (abs(ar) < 1e-3) continue; const wood = U[a * 2] * AW < BX, x0 = max(0, floor(min(ax, bx, cx))), x1 = min(N - 1, Math.ceil(max(ax, bx, cx))), y0 = max(0, floor(min(ay, by, cy))), y1 = min(N - 1, Math.ceil(max(ay, by, cy)));
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
          const u = x + .5, v = y + .5, w1 = ((u - ax) * (cy - ay) - (cx - ax) * (v - ay)) / ar, w2 = ((bx - ax) * (v - ay) - (u - ax) * (by - ay)) / ar, w0 = 1 - w1 - w2; if (w0 < 0 || w1 < 0 || w2 < 0) continue; const k = y * N + x, z = P[a * 4 + 2] * w0 + P[b * 4 + 2] * w1 + P[c * 4 + 2] * w2; if (z <= zb[k]) continue;
          const tv = U[a * 2 + 1] * w0 + U[b * 2 + 1] * w1 + U[c * 2 + 1] * w2, o = (min(H - 1, floor((tv - floor(tv)) * H)) * W + min(W - 1, floor((U[a * 2] * w0 + U[b * 2] * w1 + U[c * 2] * w2) * W))) * 4; if (!wood && T[o + 3] < 248 && (T[o + 3] < 12 || T[o + 3] < 12 + 236 * hash2(k, t))) continue; // a leaf covers part of a point: so often it is hit
          zb[k] = z; const l = (.24 + .76 * (C[a * 4 + 3] * w0 + C[b * 4 + 3] * w1 + C[c * 4 + 3] * w2) / 255) * (wood ? 1 : mix(.62, T[o + 1] > T[o] ? 1.8 : 1.12, smooth(35, 115, max(T[o], T[o + 1])))) /* lit blades and dark gaps keep apart, or the picture is one even green */; for (let j = 0; j < 3; j++) cb[k * 4 + j] = T[o + j] * (C[a * 4 + j] * w0 + C[b * 4 + j] * w1 + C[c * 4 + j] * w2) / 255 * l; cb[k * 4 + 3] = 255;
        }
      }
      const X = (q % 5) * CS, Y = floor(q / 5) * CS; for (let y = 0; y < CS; y++) for (let x = 0; x < CS; x++) { let r = 0, g = 0, b = 0, n = 0; for (const k of [0, 1, N, N + 1]) { const o = (y * 2 * N + x * 2 + k) * 4; if (cb[o + 3]) { n++; r += cb[o]; g += cb[o + 1]; b += cb[o + 2]; } } if (n) { const o = ((Y + y) * CS * 5 + X + x) * 4; out.px[o] = r / n; out.px[o + 1] = g / n; out.px[o + 2] = b / n; out.px[o + 3] = n * 63.75; } } yield;
    }
    return cutout(out, 0, CS, 'plants-far', (q, level) => level > 1 ? .52 : 0);
  }

  // metres. Between NEAR the fine tree turns card by card into the simple one, between MID the simple one into the sparse one; each pair is swapped at the
  // third number, when the two are the same. Beyond FAR[1] a tree goes over into its picture, below FAR[0] back again: distance starts it, time ends it (half a second), so that no tree stands
  // half dissolved, as a pattern of dots, when the car does. SWAP: the clock of these changes, ticks a second and ticks before it starts again
  const NEAR = [9, 29, 30.6], MID = [50, 88, 89.6], FAR = [112, 119], OFF = [900, 901], SWAP = [16, 8000], swapTick = () => floor(windV[3] * SWAP[0]) % SWAP[1];

  // ---------- shaders: chunks laid over the engine's lit material
  // One tree is not like the next, though both are the same model: plHoles thins its crown here and there, more on one side, so that sky and branches show; plLean bends its trunk.
  // plSway: the trunk and the boughs move slowly and little, each bough in its own time; plTwig turns every spray about its middle, faster, in gusts that run through the crown
  const WIND = `
    uniform vec4 pl_wind; uniform vec3 pl_cam; uniform vec4 pl_lod; varying vec4 vPl; varying vec2 vDust; // vDust: dust, and how much of a far picture is there
    float plHoles(vec3 p, vec2 o, float bare) { // how much of a spray in the middle of p is there
      if (bare <= 0.0) return 1.0;
      vec3 h = p * vec3(1.25, 1.55, 1.25) + o.xyx * vec3(0.71, 0.53, 0.37); float n = 0.5 + 0.10 * (sin(h.x + 1.7 * sin(h.z * 0.8)) + sin(h.y + 1.9 * sin(h.x * 0.7 + h.z * 0.6))) + 0.18 * (sin(h.x * 3.3 + 2.1 * sin(h.z * 2.6)) + sin(h.y * 3.1 + 2.3 * sin(h.x * 2.2 + h.z * 2.9))) + dot(p.xz, vec2(sin(o.x * 3.1), cos(o.y * 2.7))) * 0.06; // many small gaps, few large
      float k = smoothstep(bare - 0.03, bare + 0.05, n); return k * step(0.25, k);
    }
    vec2 plLean(vec2 o, float y) { return vec2(sin(o.x * 1.9 + o.y), cos(o.y * 2.3 - o.x)) * 0.0042 * y * y; }
    vec3 plSway(vec3 q, vec2 o, float f) { // q: metres from the foot, f: freedom 0..1
      float ph = o.x * 0.11 + o.y * 0.07, t = pl_wind.w, g = (0.55 + 0.45 * sin(t * 0.31 + ph * 0.5) * sin(t * 0.13 + ph)) * f * f;
      float a = (0.40 + 0.35 * sin(t * 0.95 + ph * 3.0) + 0.25 * sin(t * 1.7 + q.x * 0.9 + q.z * 0.7 + ph)) * g, b = 0.30 * sin(t * 1.3 + ph * 5.0 + q.y * 0.5 + q.z * 0.8) * g; // with the wind and across it
      return vec3(pl_wind.x * a - pl_wind.y * b, 0.15 * b, pl_wind.y * a + pl_wind.x * b);
    }
    vec3 plTwig(vec3 d, vec3 m, vec2 o) { // d: from the middle of the spray, m: that middle from the foot
      float t = pl_wind.w, g = 0.35 + 0.65 * smoothstep(-0.3, 1.0, sin(t * 0.8 - dot(o + m.xz, pl_wind.xy) * 1.6)); vec2 a = vec2(sin(t * 5.1 + m.x * 2.9 + m.y * 1.7), sin(t * 4.3 + m.z * 3.1 + m.y * 1.3)) * 0.075 * g;
      return vec3(a.x * d.y, -dot(a, d.xz), a.y * d.y);
    }`;
  const SWAPS = `
    // trees, line1.w: heading + 8 *; pictures, line2.w: cell + 32 * (0: whole; else 1 + tick at which it began to go, or 1 + SWAP[1] + tick at which it began to come). Gives how much of the near tree and of its picture is there
    vec2 plSwap(float code) {
      if (code < 0.5) return vec2(1.0); float back = step(${SWAP[1] + 0.5}, code), e = mod(mod(pl_wind.w * ${SWAP[0]}.0, ${SWAP[1]}.0) - (code - 1.0 - back * ${SWAP[1]}.0), ${SWAP[1]}.0) / ${SWAP[0]}.0;
      float a = clamp(e * 4.0, 0.0, 1.0), b = clamp(e * 4.0 - 1.0, 0.0, 1.0); return back > 0.5 ? vec2(a, 1.0 - b) : vec2(1.0 - b, a);
    }`;
  // What of the light changes only over metres is worked out at the corners of a card, not at every point of it: the haze, the map of the houses' shade, the light of the open place (light.js).
  // The leaves of a street are painted three times over, and on a phone each card has a hundred points for every corner. In: the point and its normal in the world
  const FROM_CORNERS = 'varying vec4 vHaze; varying vec4 vCity; varying vec4 vCrown; varying vec2 vHue;';
  const CORNERS = () => `${FROM_CORNERS} ${Sky.HAZE}
    #ifndef SHADOW_PASS
      ${Light.CROWN}
      void plLight(vec3 p, vec3 n) { vHaze = skyHazeAt(p); vCity = crownCity(p, n); vCrown = crownSky(p); vHue = crownHue(p); }
    #endif`;
  const TREE_INST = `
    attribute vec4 instance_line1; attribute vec4 instance_line2; attribute vec4 instance_line3; ${SWAPS}
    vec2 plTurn; // cosine and sine of the heading
    vec3 plRot(vec3 v) { vec2 k = plTurn * instance_line2.x; return vec3(k.x * v.x + k.y * v.z, instance_line2.y * v.y, k.x * v.z - k.y * v.x); } // from the model's frame to the street's: turned, wide and high as this tree is
    mat4 getModelMatrix() { return mat4(1.0); }`;
  // line2: width, height, tint, warmth. line3: xy pushes the crown back from a wall, zw lifts it clear of traffic beyond the kerb
  const TREE_POS = `
    vec3 getWorldPosition() { return dPositionW; }
    attribute vec4 pl_card; attribute vec4 pl_lit; uniform vec3 pl_sun; uniform vec2 pl_near; // to the middle of the card (2 m = 1) and what becomes of it far away: see Geo.v
    vec4 getPosition() {
      float yaw = mod(instance_line1.w, 8.0); plTurn = vec2(cos(yaw), sin(yaw)); dModelMatrix = mat4(1.0);
      vec3 o = instance_line1.xyz, to = pl_card.xyz * 2.0, mid = vertex_position.xyz + to; float d = distance(pl_cam.xz, o.xz), near = smoothstep(pl_near.x, pl_near.y, d), cw = pl_card.w, go = cw < 0.0 || cw > 0.95 ? cw * near : cw > 0.0 ? smoothstep(cw * 0.7, cw * 0.7 + 0.35, near) : 0.0;
      vec3 mq = plRot(mid), arm = plRot(to * (go - 1.0)); vec4 e = instance_line3; float leaf = step(${(BX / AW).toFixed(4)}, vertex_texCoord0.x), bare = floor(instance_line2.z * 0.125); // mq: the middle of the spray. It is moved as a whole, or its leaves are drawn out into streaks. arm: from there to this corner
      if (leaf > 0.5 && cw != 0.0) { arm *= plHoles(mid, o.xz, bare / 32.0); arm += plTwig(arm, mq, o.xz); } vec3 q = mq + arm; float m = dot(e.xy, e.xy), give = max(leaf, smoothstep(2.0, 3.2, mq.y)); // only the crown gives way to walls and traffic: a trunk with wide roots by the kerb was once drawn up into a curtain
      if (m > 0.0) { float u = max(dot(mq.xz, e.xy) - 0.45, 0.0) * give; q.xz += e.xy / m * (0.5 * (1.0 - exp(-u / 0.5)) - u); }
      float k = smoothstep(0.7, 1.3, dot(mq.xz, e.zw)); q.y += k * give * max(0.0, 4.5 - mq.y) * 0.9;
      q.xz += plLean(o.xz, q.y); q += plSway(q, o.xz, vertex_position.w); vDust = vec2(leaf * floor((instance_line2.w + 1.0) * 0.5) / 16.0, 1.0); vec2 l = pl_sun.xz / length(pl_sun.xz), c = plTurn; l = vec2(c.x * l.x - c.y * l.y, c.y * l.x + c.x * l.y); vec4 w4 = max(vec4(l, -l), 0.0); /* where the sun stands for this tree as it is turned */ vPl = vec4(instance_line2.z - 8.0 * bare, mod(instance_line2.w + 1.0, 2.0) - 1.0, dot(pl_lit, w4 * w4), plSwap(floor(instance_line1.w * 0.125)).x);
      q *= 1.0 - smoothstep(pl_lod.z, pl_lod.w, d + 8.0 * fract(o.x * 7.3 + o.z * 3.1)); /* bushes shrink away, each at its own distance */ dPositionW = o + q; return matrix_viewProjection * vec4(dPositionW, 1.0);
    }`;
  const FAR_INST = `
    attribute vec4 instance_line1; attribute vec4 instance_line2; uniform vec3 pl_sun; vec3 plN; vec2 plUv; ${SWAPS}
    mat4 getModelMatrix() { return mat4(1.0); }`;
  const FAR_POS = `
    vec3 getWorldPosition() { return dPositionW; }
    vec4 getPosition() { // line1: foot, cell size in metres; line2: width factor, tint, warmth, cell
      dModelMatrix = mat4(1.0); vec3 o = instance_line1.xyz; vec2 v = o.xz - pl_cam.xz; float d = length(v); v /= max(d, 0.01); vec2 r = vec2(-v.y, v.x); vec2 c = vertex_position.xy; float S = instance_line1.w;
      float w = abs(instance_line2.x), cell = mod(instance_line2.w, 32.0), k = plSwap(floor(instance_line2.w / 32.0)).y, a = sin(pl_wind.w * 1.1 + o.x * 0.3) * 0.004 * S * c.y * c.y; float bare = floor(instance_line2.y * 0.125); vPl = vec4(instance_line2.y - 8.0 * bare, mod(instance_line2.z + 1.0, 2.0) - 1.0, 0.0, k); vDust = vec2(floor((instance_line2.z + 1.0) * 0.5) / 16.0, plHoles(vec3(c.x * S * w, c.y * S, 0.0), o.xz, bare / 32.0));
      plUv = vec2(cell - 5.0 * floor((cell + 0.5) / 5.0) + 0.5 + c.x * sign(instance_line2.x) * 0.98, floor((cell + 0.5) / 5.0) + 1.0 - c.y * 0.99) * 0.2; plN = normalize(vec3(r * c.x * 1.7 - v * 0.75, c.y * 1.5 - 0.35).xzy); { float q = max(0.0, 0.55 + 0.5 * dot(plN, pl_sun)); vPl.z = max(q * q, max(dot(v, normalize(pl_sun.xz)), 0.0) * (0.62 + 3.4 * c.x * c.x + 0.40 * c.y)); } // against the sun a crown is full of light, most at its rim: without that it stood before the sky like black card
      dPositionW = o + vec3(r.x * (c.x * S * w + a), c.y * S * instance_line2.x * sign(instance_line2.x) / w, r.y * (c.x * S * w + a)); dPositionW.xz += plLean(o.xz, c.y * S); return matrix_viewProjection * vec4(k > 0.0 ? dPositionW : vec3(0.0, -99.0, 0.0), 1.0);
    }`;
  // grass and litter: one vec4 each; w packs heading 6 bits, height 6, tint 6, picture 2, rank 4
  const GRASS_INST = `
    attribute vec4 instance_line1; uniform vec4 pl_cell; vec2 plUv; vec2 plPart; // plPart: how much of the picture's width a tuft shows, and which part
    mat4 getModelMatrix() { return mat4(1.0); }`;
  const GRASS_POS = `
    vec3 getWorldPosition() { return dPositionW; }
    vec4 getPosition() {
      dModelMatrix = mat4(1.0); vec3 o = instance_line1.xyz; float b = floor(instance_line1.w + 0.5), yaw = mod(b, 64.0) * 0.0981748, hh = mod(floor(b / 64.0), 64.0) / 63.0, tint = mod(floor(b / 4096.0), 64.0) / 63.0, pic = mod(floor(b / 262144.0), 4.0), rank = floor(b / 1048576.0) / 16.0;
      float d = distance(pl_cam, o), c = cos(yaw), s = sin(yaw), flat_ = pl_cell.w, big = 1.0 + smoothstep(6.0, 20.0, d) * 0.7 * (1.0 - flat_), k = 1.0 - smoothstep(0.8, 1.0, d / pl_lod.x + rank * pl_lod.y);
      float h = mix(mix(0.045, 0.30, hh * hh), 0.55 + 0.75 * hh, flat_) , w = mix(mix(0.11, 0.26, hh) * big, h, flat_); vec3 p = vertex_position.xyz * vec3(w, h, w) * vec3(1.0, 1.0, 1.0); p = vec3(p.x * c + p.z * s, p.y, p.z * c - p.x * s);
      vec2 g = pl_wind.xy * (0.5 + 0.5 * sin(pl_wind.w * 2.1 + o.x * 0.9 + o.z * 0.6)) * 0.55 * vertex_position.y * h * (1.0 - flat_); p.xz += g; p *= max(k, 0.0); vPl = vec4(tint, rank, flat_, 1.0); vDust = vec2(0.0, 1.0);
      plUv = pl_cell.xy + vec2(mod(pic, 2.0), floor(pic * 0.5)) * pl_cell.z * vec2(1.0, ${(AW / AH).toFixed(1)}); plPart = vec2(mix(0.45, 1.0, max(flat_, step(0.5, hh))), fract(rank * 5.3 + tint * 3.7)); dPositionW = o + p; return matrix_viewProjection * vec4(dPositionW, 1.0);
    }`;
  const FRAG_DECL = o => (o.corners ? FROM_CORNERS : '') + 'varying vec4 vPl; varying vec2 vDust; uniform vec3 pl_sun;';
  const DIFFUSE = leafX => `
    uniform vec3 material_diffuse; float plLeaf; float plOpen; float plWood; float plThin = 0.0; vec3 plShade = vec3(0.0);
    void getAlbedo() {
      dAlbedo = {STD_DIFFUSE_TEXTURE_DECODE}(texture2DBias({STD_DIFFUSE_TEXTURE_NAME}, {STD_DIFFUSE_TEXTURE_UV}, {STD_TEXTURE_BIAS})).{STD_DIFFUSE_TEXTURE_CHANNEL} * material_diffuse; plOpen = 1.0; plWood = smoothstep(0.38, 0.52, dAlbedo.b / (max(dAlbedo.r, dAlbedo.g) + 0.001)); // a twig on a card is grey, a leaf has hardly any blue. No light comes through a twig
      #ifdef STD_DIFFUSE_VERTEX
        dAlbedo *= saturate(vVertexColor.{STD_DIFFUSE_VERTEX_CHANNEL}); plOpen = vVertexColor.a;
      #endif
      plLeaf = ${leafX}; float w = plLeaf * vPl.y * (1.0 - plWood); dAlbedo *= vPl.x * (1.0 + vec3(0.55, 0.12, -0.30) * w); dAlbedo.b *= 1.0 + 0.34 * plLeaf * smoothstep(0.95, 1.20, dAlbedo.g / (dAlbedo.r + 0.001)); // the tone curve (sky.js) deepens colours: without this green leaves come out yellow, 2.5 times as much green as blue on screen where photos have 2
      dAlbedo = mix(dAlbedo, dot(dAlbedo, vec3(0.36, 0.48, 0.16)) * vec3(1.16, 1.04, 0.86), vDust.x); // dust
    }`;
  // How a leaf takes the sun. A blade sends back about as much as it lets through, and what comes through is yellower. Leaves lie every way, so with the sun behind the eye one sees blades lit
  // from the front (R), against the sun blades with the light in them (T); between the two both. The crown's round normal only shades it softly
  const LAMBERT = `
    float getLightDiffuse(vec3 worldNormal, vec3 viewDir, vec3 lightDirNorm) {
      float d = dot(worldNormal, -lightDirNorm); if (plLeaf < 0.5) return max(d, 0.0);
      float b = 0.5 + 0.5 * dot(dViewDirW, lightDirNorm), R = clamp(0.50 + 0.58 * d, 0.0, 1.08) * (1.0 - 0.62 * b), T = (0.13 + 0.78 * b * b * b) * clamp(0.9 - 0.25 * d, 0.0, 1.0) * mix(0.40, 1.0, smoothstep(0.75, 1.10, dAlbedo.g / (dAlbedo.r + 0.001))) /* a dry leaf lets little through */ * (1.0 - plWood); plThin = T / max(R + T, 0.001); /* a twig turned from the sun gets neither: 0 / 0 once made white brooms of them */ return R + T;
    }`;
  // The far pictures of trees get no cast shadows. Without this every tree beyond 120 m stood in full sun, also in the shade of a row of houses: the same height of the shade as in SEEP, and the
  // side of the crown that is turned away (vPl.z). Their light from the sky is that of the middle of a crown
  const FARLIT = c => {
    const a = c.get('lightDiffuseLambertPS'), b = a.replace('return R + T;', 'return (R + T) * smoothstep(-0.5, 0.5, vPositionW.y + 0.35 - ltC.r) * mix(0.10, 1.0, vPl.z);'), d = c.get('diffusePS'), e = d.replace('plOpen = 1.0;', 'plOpen = 0.70;');
    if (a === b || d === e) console.error('plants: FARLIT finds nothing to change'); c.set('lightDiffuseLambertPS', b); c.set('diffusePS', e);
  };
  // Leaves need no fine filter: four reads of the shadow picture in place of five to nine. Where a leaf lies in its own crown's shade, a little of the sun still seeps through, as much as was
  // worked out for this spot of the crown (vPl.z); beyond the shadow picture that alone tells the lit side from the dark one. A house in the way stops all of it
  const SEEP = MAP => `${MAP}
    float getShadowPCF5x5(SHADOWMAP_ACCEPT(shadowMap), vec3 sc, vec4 shadowParams) {
      vec2 e = abs(sc.xy - 0.5); float w = (1.0 - smoothstep(0.30, 0.495, max(e.x, e.y))) * (1.0 - step(0.9995, sc.z)), free = smoothstep(-0.5, 0.5, vPositionW.y + 0.35 - ltC.r), far = plLeaf > 0.5 ? free * mix(0.10, 1.0, vPl.z) : skySunAt(ltC, vPositionW.y), s = 0.0; if (w > 0.0) {
        vec2 px = vec2(0.8, 0.3) / shadowParams.x; float z = sc.z - 0.0004; s = 0.25 * (textureShadow(shadowMap, vec3(sc.xy + px, z)) + textureShadow(shadowMap, vec3(sc.xy - px, z)) + textureShadow(shadowMap, vec3(sc.xy + vec2(-px.y, px.x), z)) + textureShadow(shadowMap, vec3(sc.xy + vec2(px.y, -px.x), z)));
        if (plLeaf > 0.5) s = max(s, 0.24 * sqrt(vPl.z) * free); }
      return mix(far, s, w);
    }`;
  // bark has relief: its plates and furrows are as high as they are bright. Only on wood, and only as far as a point of the picture is smaller than a plate
  const BARKED = `
    void getNormal() {
      dNormalW = dVertexNormalW; float h = sqrt(dAlbedo.g), hx = dFdx(h), hy = dFdy(h); if (plLeaf < 0.5) { vec3 a = cross(plDy, dNormalW), b = cross(dNormalW, plDx); float d = dot(plDx, a); vec3 up = 0.036 * (hx * a + hy * b) / (d + (d < 0.0 ? -1e-9 : 1e-9)) * smoothstep(0.0006, 0.0024, length(plDx)) * (1.0 - smoothstep(0.01, 0.05, length(plDx))); dNormalW = normalize(dNormalW - up / max(1.0, length(up) * 1.1)) /* never steeper than that, or single points of the bark flash */; }
    }`;
  const one = m => { const c = m.getShaderChunks(pc.SHADERLANGUAGE_GLSL), a = c.get('diffusePS'), b = a.replace('texture2DBias({STD_DIFFUSE_TEXTURE_NAME}, {STD_DIFFUSE_TEXTURE_UV}, {STD_TEXTURE_BIAS}).r,', 'plTap.r,'); if (a === b) console.error('plants: Tex.slim has changed'); c.set('diffusePS', b); m.update(); };
  // Waxy leaves glint: those that lie flat toward the sun and the eye throw it back white, the more so the glossier; the drawn blades that are brightest lie so (plTap). In the shade the sky does the
  // same, faintly. The engine's own highlight and its look into the picture of the sky are left out for that (see material)
  const COMBINE = `
    vec3 combineColor(vec3 albedo, vec3 sheenSpecularity, float clearcoatSpecularity) {
      vec3 sun = max(dDiffuseLight - plShade, vec3(0.0)); vec3 own = sqrt(albedo / max(max(albedo.r, max(albedo.g, albedo.b)), 0.0001)) * vec3(1.12, 1.10, 0.66); /* the leaf's own colour, deeper and a little warmer; more than this and a crown against the sun glows like neon */
      float alive = smoothstep(0.75, 1.10, albedo.g / (albedo.r + 0.001)); /* dry leaves are dull */
      if (plLeaf > 0.5) sun *= mix(0.80, 1.05 + 1.05 * smoothstep(0.20, 0.50, plTap.r), alive) * (1.0 + 0.35 * plThin * smoothstep(0.20, 0.50, plTap.r)); /* with 1.45 and 0.9 single blades stood in the crown like flakes of lime */ // one blade takes the sun full, its neighbour hardly
      float flat_ = smoothstep(0.36, 0.60, plTap.r) * (1.0 - 1.4 * vDust.x) * alive, nh = max(dot(dNormalW, normalize(dViewDirW - dLightDirNormW)), 0.0), glint = plLeaf * (0.008 + 0.15 * flat_) * nh * nh * nh, sky = plLeaf * (0.003 + 0.022 * flat_); vec3 hue = sqrt(albedo / max(max(albedo.r, max(albedo.g, albedo.b)), 0.0001)); // light between leaves has their colour
      return albedo * (plShade * mix(vec3(1.0), hue * 1.12, plLeaf * 0.85) + sun * mix(vec3(1.0), own, plThin * mix(0.3, 0.8, alive))) + sun * glint + plShade * vec3(1.0, 1.0, 0.9) * sky;
    }`;
  const OPACITY = (fade) => `
    uniform float material_opacity; uniform float material_alphaDitherScale; vec4 plTap; vec3 plDx; vec3 plDy;
    void getOpacity() {
      vec2 plTx = {STD_OPACITY_TEXTURE_UV} * vec2(textureSize({STD_OPACITY_TEXTURE_NAME}, 0)), plTu = dFdx(plTx), plTv = dFdy(plTx); float plLong = max(dot(plTu, plTu), dot(plTv, plTv)) + 1e-6;
      #ifdef SHADOW_PASS
        float level = -1.0; // finer than its points ask for: in the coarse levels the holes are closed (knit), and it is through them that the sun dapples the road
      #else
        float level = ${fade === 1 ? '0.10' : '0.45'};
        ${fade === 2 ? `vec2 plCell = vec2((vUv0.x - ${(BX / AW).toFixed(6)}) * ${(AW / 256).toFixed(1)}, vUv0.y * ${(AH / 256).toFixed(1)}); bool frond = abs(plCell.x - 7.0) < 1.0 && abs(plCell.y - 1.5) < 0.5;
        // Seen aslant, a picture is squeezed one way only, and the chip then reads the finer level that fits the other way: the leaflets of a palm are thinner than a pixel there and blink against
        // the sky with every centimetre. So the level follows the squeezed way too, most of it for the frond's comb of leaflets, half for leaves, and thin things turn into a steady part of the pixel
        if (plCell.x > 0.0) level += min(0.5 * log2(plLong / (min(dot(plTu, plTu), dot(plTv, plTv)) + 1e-6)), 2.0) * (frond ? 0.9 : 0.5);` : ''}
      #endif
      plTap = texture2DBias({STD_OPACITY_TEXTURE_NAME}, {STD_OPACITY_TEXTURE_UV}, {STD_TEXTURE_BIAS} + level); dAlpha = plTap.{STD_OPACITY_TEXTURE_CHANNEL}; // the same reading gives the brightness, see one()
      #ifndef SHADOW_PASS
        plDx = dFdx(vPositionW); plDy = dFdy(vPositionW);
        // Sharp edges one pixel wide, softened by coverage. How steep follows from how many points of the picture a pixel holds; measured by the difference between
        // neighbouring pixels it would jump with every centimetre the car moves, and the crowns would sparkle
        float plThere = ${fade === 1 ? 'max(vDust.y, 0.8)' : 'vDust.y'}; // the gaps of a crown (plHoles) are small near by, but a far picture knows them at its few corners only: there one took a quarter of the crown, and left it standing in the sky like a pane of frosted glass. From afar a crown only gets thinner
        dAlpha = clamp((dAlpha - 1.10 + 0.70 * plThere) * max(1.5, 0.9 * inversesqrt(plLong)) + 0.5, 0.0, 1.0);
        if (dAlpha < 0.125) discard; // half the points of all cards are air: what follows only takes away
        ${fade === 2 ? `{ vec2 to = 0.5 - abs(fract(plCell) - 0.5); if (frond) to.x = 0.5; if (plCell.x > 0.0 && plCell.y < 3.0) dAlpha *= smoothstep(0.2, 1.0, min(to.x, to.y) * 256.0 * inversesqrt(plLong)); } // a pixel that a card only grazes reads beyond its edge, where the next picture lies: that drew dotted lines (the palm's frond is two cells long)` : ''}
        ${fade === 2 ? 'if (!frond && plCell.x > 0.0 && plCell.y < 3.0) { vec3 fn = cross(plDx, plDy), vw = vPositionW - view_position; dAlpha *= smoothstep(0.31, 0.36, abs(dot(fn, vw)) / (length(fn) * length(vw) + 1e-9)); } // a spray seen on its edge is only a smear: leave it out. Not the lowest row (hedge, old leaf bases: solid bodies, which became glass at their rim) and not the frond of a palm: it is a narrow strip, and faded it stood in the sky as a flat grey ghost with its tip hanging loose' : ''}
        ${fade ? 'if (vPl.w < 1.0) dAlpha *= vPl.w;' : ''}
        dAlpha = floor(dAlpha * 4.0 + 0.5) * 0.25; // coverage knows only quarters: for a value between two of them the chip lays both in a chequer over the crown
      #endif
    }`;
  function material(name, tex, o) {
    const m = new pc.StandardMaterial(); m.name = name; m.useMetalness = true; m.metalness = 0; m.gloss = o.gloss; m.specularityFactor = .12; m.useMetalnessSpecularColor = true; m.diffuseMap = tex; m.opacityMap = tex; m.opacityMapChannel = 'a'; m.alphaTest = o.test || .25; m.alphaToCoverage = true; m.cull = pc.CULLFACE_NONE; m.twoSidedLighting = true; m.diffuseVertexColor = !!o.vc; m.vertexColorGamma = true;
    m.shaderChunksVersion = '2.23'; if (o.pos === TREE_POS) { m.setAttribute('pl_card', pc.SEMANTIC_ATTR13); m.setAttribute('pl_lit', pc.SEMANTIC_ATTR15); } ['instance_line1', 'instance_line2', 'instance_line3'].slice(0, o.vec).forEach((n, i) => m.setAttribute(n, [pc.SEMANTIC_ATTR11, pc.SEMANTIC_ATTR12, pc.SEMANTIC_ATTR14][i]));
    const c = m.getShaderChunks(pc.SHADERLANGUAGE_GLSL); c.set('litUserDeclarationVS', WIND + (o.corners ? CORNERS() : '')); if (o.corners) m.setDefine('SKY_FOGV', ''); c.set('transformInstancingVS', o.inst); c.set('transformVS', o.pos); c.set('litUserDeclarationPS', FRAG_DECL(o)); c.set('diffusePS', DIFFUSE(o.leaf)); c.set('lightDiffuseLambertPS', LAMBERT); c.set('combinePS', COMBINE); c.set('opacityPS', OPACITY(o.fade)); c.set('lightSpecularBlinnPS', 'float getLightSpecular(vec3 h, vec3 reflDir, vec3 worldNormal, vec3 viewDir, vec3 lightDirNorm, float gloss, mat3 tbn) { return 0.0; }'); c.set('reflectionEnvPS', 'vec3 calcReflection(vec3 r, float gloss) { return vec3(0.0); } void addReflection(vec3 r, float gloss) {}'); c.set('twoSidedLightingPS', 'uniform float material_twoSidedLighting; void handleTwoSidedLighting() {}');
    m.corners = !!o.corners; if (o.pos === TREE_POS) c.set('normalMapPS', BARKED); if (o.uv) c.set('uv0VS', o.uv); if (o.normal) c.set('normalVS', o.normal); m.update(); return m;
  }

  // ---------- planting plan
  const TREE_KEYS = 'whVUc2k[xUc2^rFUc9hUBUc3hvHUc/Sq#Uc0B{FUc,%o0Uc1rG(Uc4HXrUc-iyPUc.T-lUc,a%RUc16NnUc.k/nUc..ZzUc0vyDUc,;stVy98URVy:/q,Vy;l:FVy<JPxVyDFtDVyT,-rVy6H/#Vy@[xvVy8erXXyTT$>Ly>TsfLyDi9tLy<>JpVyByO<Vy<mEJVy8@1fBc87ojBcIhJZBc:wDBBcCH3vBc?@qZBc51XpBc;g3LBc<Ve#Bc@=>zBc:=YFBc6i:HBc8I2rBcE>[XBc@WT#Vy4B#zFy,6yLFy,>I<Fy.;drFy-1gBFy-YiBFy,Pa%Fy,1x.Fy,JJ,Vy.4I6Vy.W#LVy.oQVVy,Qs]Vy,09NVy0:U>Vy,fe2Vy0f8pVy?SwLVy/^;4Vy0-AtVy,*s4Vy,vABVy-i/2Vy,c1nVy,rv(Vy,yGlVy.D.]Vy2T=PVy<%h6Vy.x&vVy-G]tVy/<%@Vy.ni2By8BG_ByFL=(ByAFB#By7fLxBy@?[NByE#GjByGevdBybn3>Vc3Q^]Vc8Hw#VyFpXRVy4IcZVyA4htVyTqO*LyJ]R:Fy4_sbFy<{ifFy27:4Fy4xF.Fy8^y6Vy8Vs4Vy<M[RVy.9^fVy3gv(Vy0Cf_Vy0k9RVy04L@Vy46=JVy-5+,Vy,AANVy,j2zVy,F{jVy.+F8Vy,-8rVy>Y,BVy220pVy1$CZVy4WL%Vy,bV<Vy4{x:Vy.sNbVy8{(@Vy-%2@sy0hJLsy,-#Bsy5c*Fsy.p;zVy.zfbVy,$]LVy,;KxByJmi.XyXEMrFyH/-8FyHuOvVy8xcPVy<.]ZVy@6h@Fy2*B*Fy2uulFy2iOTFy2[+>Fy2N^(Fy2B8jFy25lRFy2)F<Fy2tz%Fy2hShFy2Z/PFy2nnvFyZ]TPVy8y0vVy4.?bVy8.)_Vy8XBHVy4_)dVy54NpFy@=f:Fy<0[%Fy<{QjFy<B)<Vy:kE*Vy4_@HVy9PRlDc2inZDc2I%jDc2y.4Dc2q+vDc2Y=fDc2CElDc2Wb(Dc2SxFDc2(5zDc2*XfDc2@?%Dc8o)RDc8uDrDc6sB_Dc8*-.Dc8^a]Dc61ndDc6Q7JDc6Tb<Dc6l5DDc6+hrDc9asvDc6M6<Dc5C{vVyJ;r(DcHZcDVy4:pnVy@sWpVy6mdTCy5ZYTCy5IPTCy58GTCy5EbhCy5cl>Cy5ze6Cy5n)<Cy5BCzCy50OHCy5W#6Cy5f=HCy59znCy53;,Cy5JwTCy5FQbVy2w56Vy0hCfVy:I2@Vy21ahVy2E(LVy2oljVy2@9ZVy2_]ZVy2]w4Vy2P3JVy2q0LFyBFU:Fy:QixFy8MD.Fy=kSJFy<Hx<Fy=73JFy>.&bFy:SZLFy674_Fy8rELFy:S-JVy9_lpVy1VV#Vy1xqdVy1kFDVy1jsdVy1gGxVy6q/%Vy5VyLsy.hcNVy0E^4Vy086LVy.lCdVc.Hg2Vc.jGhVc.Y<2Vc.>DtVc=nF6Vc7q^8Vc2z_*Vc1)pPVc:jZ#Vy,M#8Vy7{VxVy;&##Vy,CUNVy;E%]VyEx_bVyJLKNVy,IpnVy+x7zVyBm_zVyMWAtVy.28PVy1j,dVy@5iVVy:0s%VyB%=xVy-m/_Vy,3>vPy5S66Py2bj4Py+Ne0Py>LGBPy;sjvPy9>=*Py>nvLPy?nw:Py@t*rPy8R;pPy6.]XPy??u>Py@w)2PyB4EHPy2[atPy9)XrPy<HUTPyE{#DPy4IBPPy5E{PPy2$]rPy-X1RPyF+m_PyLZ)4PyD6AtPyC#@hPy8*bNPy0azRPy1DQ2Py,J2@Py0zU%Py5+E.Py1@X_Py3h$6Py.E9>Py0g>8Py/ANrPy0givPy6pGpPy32CPPy2Q6:Py22RfPy2gr8Py4M_@Py3e:,Py2>[VPy2okvPy2QSFPy3)W%Py3rF0Py10z#Py+y#jPy0@-TPy6>fFPy88oJPy1H-ZPy3-RrPy,^unPy1{8]Py-<KlPy+5y.Py-?I%Py/RuNPy2%C]Py5ABVVyB0MHVy4q:<VyRkCZVy>edTVy0DB,Vy,(Z,VyG5gpVyOwc(Vy,5_HVy,Sf%Vy:SYVVy,C:]Vy.K68Vy;5mhVy1)4TVy,zWxVc@iTZVc1Mz(Vc4L7FVc.WZ*Vc;Ti.Vc/,.4Vc=]VTVc-:MpVc24{:Vc1S+vVc1qwtVcP?N.VyE6n@VyHq7XVy,c[fVy4NP#Vy2TzxVy56/pVyHf4zVy,wjdVy>)l]Vy>ttRVy?(F(Vy8R40Vy?/S4Vy.4ClVy+dJ>VyDoJnVy@T6JVy-qALVy>x*BVy6*W<Vy9TH,Vy7%)rVy2MW0VyJ]yLVy]SfDVyb%V8VyP+;6VyH3nNFyHPqRFyHotVFyHv2(FyHre2FyH7h6FyH4A@FyH0tJFyH-MTFyH=e*Lc+?qLLc+q{xLc+$2tLc+GcZLc+5o*Lc+J;@Vc-LGdVc-<aTVc-e(*Vc-=2TVc-AKBVc-xhLVc-+$JVc-++lMy-[6>My-HV4My-XiBMy--c6My-WqPMy-9A%My-ONDMy-7^ZMy-5oTCyHu2fCyFB^rVyJiYPVy4w7_Vy6KE_Vy:TGhVy@t/,Vy@*whVy8JX,Cy0k$,Cy0]9BCy0:)zCy0,5fVy8?TJVy8sk]Vy2MtnVy2$rVVy4S6HVy21:dsy61(tsy4)Y.sy6%-]sy8gTBVyPuMJsy4Ob<sy0-ybsy0(V(sy4Y^tsy4zHFsy0QK@sy.)DHsy0TApsy84Z4XyX?r>XyDOKbVyBR^#Vy2X=TVyH0M>VyTLp4VyPKs#VyPE)2Vy@(((Vy@mk_VyDkIzVy@_O*Vy<I{dVc@1NbVc@.)lVc@xxVVc@(uNVc@$NXVc@z)dVc@vZnVc@X..Vy>kgDVy>h@NVy>yyfVy>aLdVy>Ev_PyH1wTPyb01XVy,?qxVy,.p8Vy2avxVy2-7LVy2=NhVy2:)rVy2+96Vy2Ck@Vy2rgFVy2wN#Vy2,d6Vy2:yfVy2(bXVy2)VXVc4{edVc4=[pVc8?f@FyD&9>FyD{lHFyDxERFyD^rPFyDavDFy<g:@Fy<W7VFy<&$LFy<=@PVy8)#,Vy4_fBVy4LqjVy2;$8Vy2V+PVy69p@Vy6C%,Vy6QwjVy.wY>Vy.e_FVy4L:.sy2E0%Vc<kMdVc4#,Lsy4rwzDc>a4rDc>?uZDc>V64Dc>TWPDc>fZJDc>K6pDc>i>PDc>bUjDc>mN_Dc>9RTDc>/CDDc>$44Dc>8KpDc>/=6Dc>g-vDc>@#vDc>z0BDc>g-rDc>UNzDc>028Dc>4)fDc>Q;BDc>[dRDc>hq,Dc>xt]Dc>5o6Dc>eadDc>$uNDc>egXDc>#GXDc>>92Dc>4wlDc>ZkJDc>8>_Dc>(g_Dc>N%PDc>evRDc>O%XFy6@p4Fy:8DbFy:)abFy3bwpXyjU.xXyLd:6XyPK.:Fy8p70Vy8dedVy:J_jVy@zErVy2iW]Vy4&Y<XyH?6dXyPi,xXyHx+8XyDs6:XyDQ/@XyDb?:Xy@jlFVyD8QjVyL,M<VyT{hNVyT@y8VyP>q(Vy8zx<VyBbH4Vy:<wJsy@GJ2Vy8{a%sy8NBhsy46-*sy0DK.XyH85Hsy@K=.CyJ/-zCyLj<VVyP9+jVcN$.rVcPh)8VyXD>tVyTuxhVyL^g]Vy@[LRsy8&>lLyDr{PLyHtU#Vy@XCHVy864JPc6)y6Pc6L6<Pc6eO>Pc6(<6Pc6268Pc6K>*Pc6L{0Pc66),Pc6c?tPc6#>#Pc6[j(Pc6vqrPc6VCvPc6jRtPc6UGHFc#22BGa#>jrVc#54uVb#<LVKc#=@mPc#X#EVc#TJHGc#PBEVb#u80Ly#L(PHc#&-NRc#)c5Pc#^MmFc#e%9Dm#1v/Hc#4-{Lb#[1mGb#VBpPc#l{7Bc#j^nCy#saCBc#op?Bc#t+>Oc#=cgLb#3d*Kb#=O9Fc#H-RPa#^^yVc#qI&Bb#4R_Bc#^6RDm#2.5Bc#@]YTc#uTcTc#P^ZPm#7k[Bc#h->Pc#j8CBc#3XUFc#{pzXc#<sCOc#VHJHy#ukKLa#qF3Fc#wHNLc#k^iVa#Rq,Vy#I(LPa#;<CKc#zXWHc#R*.Gc#_rvFa#;MoBc#Zn3Gc#Jv^Oc#7xLHc#4CVHc#Q^kHc#1a&Gb#+esDm#8{PKb#an7Pc#4v%Pc#dFcFc#tm:Fa#B>qFc#MiLMc#H=eBy#Wl=Bb#z<7Ha#Q18Vc#?[,Pc#?NWPa#cNBPc#yVXRc#8cLPc#0]DPc#a()Ga#1cZGa#I1LFc#l0IFc#Q?tGy#jf1Pa#{RXRc##FbPc#Fh+Cy#>bDVc#m-KBc#[(-Lc#^%6Bc#yvfBc#t;6Mc#1WJBc#:J<Kc#[o>Hc#0IjTc#YCiMc#:hXLc#{yWOc#4{xVa#$6(Fc#3zHOc#=OELb#X(KPc#m[]Pc#nRLGb#E[SBc#{siPm#^T>Kc#jQ0Lb#JEzVa#va?Kc#$0UBc#i>sVb#6?5Hc#dacBy#l4wPc#70-Vb#.@LBc#DX3Fc#@QqBc#Gy.Fc#SPGHc#?61Kc#x<AXc#[xHBc#:e0Bc#qZ6Rb#%4WKc#f8iTc#9W?Fc#&HiPc#77&Xc#%$QFc#YvGFc#E4QFa#+iTBc#;?GKc#&8nLc#EcbGc#kXoFa#w-yFc#v4TLc#$$hDm#l4)Va#NVTPc#c;sFc#yOjHc#0nWPc#a1wPc#?d=Vy#QngBc#VL_Pc#+h8Lc#axlPa#mf7Pm#7pXFc#zhdBc#<?:Kc#?IqBc#qpvPc#Z,.By#iHnBc#TgVFa#fYYBc#Q^iVc#{;9Bc#Sd4Pm#Z%MFc#.(kPc#UE4Bc#G{XVc#QIfXc#ED_Bc#A$dHc#pFLKc#9kPPc#bbxVa#5S{Tc#qkEPm#%#hBc#]D=Pc#VuSLa#B$DPm#kHyOc#(xOTc#)WWPc#Es;Ga#chdPa#b</Ta#[x*Pa#>.^Fc#5{vPm#N({Sc#CvJGa#LPbVa#C3YXc#c7.Pc#r{)Rc#T6;Sc#M[&Bc#dF-Hc#KeuBc#qvwRc#E^APm#uE3Pa#2WhPc#,a#Fc#j;bLb#,i9Bc#D)LVc#dRSPc#GV]Xc#rQfKb#WD9Tc#a7-Oc#.HeVa#_]jDb#NgiHc#2JOBc#8cxVc#lA&Mc##G4Kc#uD@Bc#)NyFc#e^9Dm#VA7Kc#NUJXc#3E]Fa#kS0Dm#<NMGb#aKFHc#W3yKc#nEmGa#Z08Gc#xwWPa#KEcBb#rh/Tc#n0sDc#%#NPc#9:SVy#2TEVc#K=GBc#bhLBy#,yHVa#xZuPc#S$:Bc#;r0Pc#T-:Vb#*X4Sc#XJTBc#0.LBc#YY2Dm#y%.Lb#PYoKb#68DBc#6uXPc#yApBc#AT1Bb#-P9Fc#Lw?Xc#O0ZFc#BH(Gc#QXgKb#qd;Pc#0mPGc#kVdLa#-2TPa#_k:Pc#S1wLb#$2aVb##XZFc#DtnHc#;T7Fc#nuxPa#A$=Pc#?zhBc#zH0Dm#e2ZDc#9M)Bb#$(CTc#tkQDc#V@4Gc#FLjLb#NiHBc#-^]Bc#j*sCy#3A7Mc#J%%Xc#XX#Va#fJtFa#DpDTc#RWuPc#NJ/Pc#G%[Cy#x)=Tc#iZIPm#BcOPc#ibRPc#de.Bc#>)IHc#_8@Nc#>*GKb#Y_oVc#5t6Va#Pr5Kc#-/0Bc#Vv3Hc#Lt7Vb#eD1Lb#LS4Tc#tD-Kc#D2[Vb#ONoFc#3zKVc#$h>Fc#;EPPc#YY[Bc#JPhTa#v]nVc#K_)Ha#){{Fc#p/uKb#*:,Dm#w<?Pc#*fFDm#0/uPc#.HWGc#$9sPc#zjtVb#y9,Pm#%toPc#C,-Lc#w$2Bc#ezeHc#{xKPc#nv0Mc#>[EBc#hHiLc#UiNBc#{.$Sc#zNwBc#UQ^Bc#m$4Gb#[6iTa#2{fBc#p{uHc#*qWPc#L#MBc#$qsBy#f+#Bc#EtXHa#zjoPc#f#-Ha#FRAMc#5i-Tc#/*dFc#{s.Bc#BfcFc#=iPVc#VKYHc#?:pGc#l46Bc#rrWPc#Sc[Va#?imBc#OO;Pc#MqzBy#$<*Dm#z_-Hc#C3]Kc#5jtPc#{]^Lb#K0=Pc#Lx*Lb#<8HFc#DK$Bc#XcTGc#TJMHc#]Z3Mc#IRKPc#PNTBc#j*CHc#%V<Cy#CqKCy#YAoPa#T#{Kc#:ABKb#XHZDm#]U,Lb#9e.Pc#{rVPc#a0TPc#N{WPc#nh<Gc#Z$RPa#,fLCy#yg;Ha#i?YBc#)/@Gc#RVCPc#;m/Vb#nfnPc#1f_Bc#7nNOc#qU@Fc#@U*Pm#nL5Pc##-0Pc#>tdCy#1)9Kc#7D:Fc#Id3Ta#dx;Fa#gwoFc#B^6Bb#JDBPm#_CkPc#WJGVb#N>oVc#AHYBc#[G9Fc#5A/Pc#waADm#?B0Fc#UeaPc#/WFKa#.0#Pc#OHhBc#_GNPc#bCqHc#<DTRc#@svBc#*s8Bc#(8ZVc#8cbPc#)6^Vb#i=ODm#ehfPa#HG.Dm#RyVBy#p1=Mc#y^dFc#1FwBc#/1UBc#Tb(Va#c5CMc#O7sPa#AGzFa#cO6Fc#:-1Pa#*XpPm#<DhKb#@$$Ha#5x0Sc#/QQMc##BWVb#UN-Va#qnZDm#s_#Bc#*<OBc#bG%Gb#Mn>Va#YPtXc#N=ELc#0m+Pc#Bf:Pc#y[jDm#KdXBc#L+gPc#i,WPc#TJ7Vc#pKLBc#wK.Mc#0l.Lb#y4<Vc#;:tXc#QFZVc#]5tDm#)r1Rc#45cBc#L+hBc#AtZOc#4:cFc#><fBc#4bhGc#&ZIBc#-,3Vb#f33Bc#PZ.Bc#4g_Lb#V$.Hc#4.IFc#s7tDm#5]EPc#>9wKc#^IUPc#egrLa#uOXGc#eYaPa#x{(Pm#K;WPc#*(PPc#HAHRy#1&&Rc#3>oBc#%+KLb#Zk$Nc#$QNKc#n/TPc#Q/;Pc#>I&Fc#^U/Bb#2plHa#hYiXc#P[:Lb#8KzOc#y/bPc#*csKc#ZJLPm#LigKc#shoPa#jG2Dm#+^6Pc#15,Bc#C/]Bc#+MGPc#(XjPc#RFHTc#KTtDm#7R>Mc#;L8Pc#SA=Sb#<+KGc#+jEXc#=1/Dm#=KxBc#K2cPc#2J%Lc#em&Bc#sjrPb#Z+APc#/lCPc#Z7BTc#%8]Xc#d@<Pc#kp@By#7l/Fc#P8dFc#,ztPc#*-GKa#2RgMc#a5wPm#A.zFc#b1iKb#-(]Kc#F++Pc#d:RBc#I02Vc#{*aFc#CfJBc#eR;Sc#f9yCy#,;]Va#e)BPc#N:YGb#{WiVc#B?MBc#p&9Kc#$?(Lc#z3mOc#-DUFc#+7nVc#7k6Vy#{+XBc#mV3Hc#ae{Fc#ZesVc#0loHc#0)kPa#m:fFa#c9DPm#OYMPc#.iDCy#UGVXc#$-bHa#8n^Vc#GLQHa#HtvBc#;>mKc#kg,Pc#Yj]Pc#/LYPc#N?]Vc#Rt3Pc#E_oMc#oWYPc#?8qKb#^qzTc#^(qFc#h[HPc#KSCPc#4I]Oc#c#SBc#j0pPa#(_2Oc#O.IMc##pARc#aMgOc#BlQFc#Fd{Bc#RL3Pb#fGkPc#Bw,Pc#XEtBc#ewKTc#]&=Pc#opaPc#?PfPc#vM_Vc#vicDm#8S#Pc#s=]Vc#G#HBc#SE<Vb#<R^Lc#.-YLb#>;)Vc#bZUVc#s#OVc#,4*Kc#1P@Vc#:gLBc#:K1Ha#vB&Mc#Aw#Pc#si;Vc#f,nPc#+RLPm#z_cBb#<4RGc#3WvPc#^[KMa#as_Vc#M^JDm#/NZPc#7QzPc#VkZBc#u6/Bb#)5SLb#,SoPa#*r8Dc#q_0Pc#.-FBc#/;5Lb#Kg*Pc#F8nPc#CvwVb#%,vPc#vx^Bc#.5VPc#9jHBy#H/8Vy#,9HKc#nMXPc#&?YOc#-4SFc#@G?Pc#px;Xc#fxRRc#0&bFc#yH7Pa#JANPa#jprHc#2frFc#YtkPm#UQwPc#{HGHc#g?;Bb#T;PTc#f)@Pc#i;JKc#J1,Bc#3=OPm#dV;Ha#4N4Gb#w^tBc#xQuDm#ZEdFa#dq=Fc#87*Pc#un@Bc#(jzGc#-TzPc#yG@Pc#3TYFc#+iMTc#:&vBy#a/cPa#MkqHc#+j[Va#Cv(Bc#^)VXc#qoRVa#HnfPc#DH/Ba#I=NPc#QE.Bb#^OQPc#Zd]Va#5(sVc#ewwKc#NlqBc#bphBc#d32Pa#Rf1Xc#SxsBc#C<YVa#+Z.Hc#O^2Pc#_-BVa#ci_Bc#j;XPc#?O3Lb#4*8Gc#6%oBc#UCtDm#ISAHa#LM6Pc#fOoFc#kNBVy#n>4Bc#8duTc#YO=Kc#c+aTc#m]oHc#svwXc#)NcGa#x5/Ha#WG8Fc#J0XPa#Eg-Fc#p5.Dc#XflFc#5_wBc#kb=Pc#y9_Bc#xs8Va#k=tKb#wQ6Dm#vEXTb#(,jBc#&DZSc#Z.FNc#Z]+Dm#Z;3Bb#<@=Bc#VZzBc#q-+Bc#a:sBc#)]kBa#=C-Bc#/>0Kc#u3XBc#oo{Xc#=%oPc#AkKPc#8O]Hc#HMZLb#kjCPm#jM=Va#(<zFc#VRpHc#R;FPc#[Y#Pc#78oHc#xx3Tc#uUWSc##S)Mc#G7OBc#aO9Bc#rAhFc#WUVOc#BNBVa#;4YKc#KNOPc#(WgLb#ZxfFc#PS?Ha#*z,Pa#A<+Tc#C@BBc#jNrBc#bH=Pc#,,%Kb#au@Ta#Cx>Tc#avWKc#$t>Xc#;h4Lb#NNgHc#[>jFc#^N0Gb#GOFBc#Ke[Bc#-mwTc#Q_oKb#kNtPa#vkWPa#(>IPa#(?%Bc#)(2Mc#J5/Pm#4G7Pc#w2yBc#:K6Bc#00XPc#rqBBb#>=lGc#)LxBc#BfJMc#vIvBc#7w/Tc#vW?Pa#&_qPc#HQhKc#@v(Pm#I7/Bc#A75Vc#-8?Kc#3vALc#V_kHa#sYdVa#-^1Va#X%eKc#{DAMc#er#Pc#C+[Lc#9F?Sb#y$aNc#Z]RMc#SIyTa#1NUPc#/[zPc#Rt_Xc#%b9Hc#8VGCy#/RqFc#LW-Vc#lydPc#N=WDm#=/hVc#@s?Ga#]y0Hc#dvNBc#94UDm#Ui?Mc#(DdPc#iaUPc#1Y]Bc#=W_Cy#b7HGb#&VXPc#a$LVb#I>SHc#gD$Bc#moAFc#5vKFc#ANNOa#R5RBc#tTMVc#sURBc#a0@Kc#7s]Pc#DFCVb#)j.Hc#_PnFc#v9JPc#)sDVa#[huMc#2W-Pm#_xaKc#bs<Bc#:FAPc#Q&ZPa#3LoDm#r6rKc#EY;Bc#sL1Bc#(SLLb#3EuPm#AVOFa#qXmKc#tCQLb#7MlSc#-UnVc#NzpFc#j2)Vc#=4=Bc#F+8Bc#[L2Ta#Ld8Vb#ZvBBc#=,KPc#YOxPc#+-vOc#Y(FBb#t,wPc#Fp8Dc#6^ZOc#lh^Hc#$G{Kc#2>pPc#I@0Pc#T4aLb#3h2Vc#pqwLa#2y<Vc#:o[Dm#JwyBc#<aIVb#b=wVa#jxvBc#o<<Bc#u6AHa#jL(Fc#.@nPc#SlJCy#xWLMc#ZrwHc#+?=Ha#CF6Vc##MbOc#4iGBc#GrqOc#ancXc#bP4Lb#+D4Mc#I)fLc#qpnPc#js@Pm#KjDPc#ML-Vc#xBjBc#H&JFc#mq&Pa#>%pDm#bTEOa#GshBc#(d#Bc#V/YVb#,o*Pc#7D5Hc#Tm;Vb#62gBb#UtSBc#p/oMc#ZqOPb#,X3Pc#WJQVa#*2?Lb#V3sBc#f@wPc#ri)Xc#:.]Bc#.<IKc#Dz5Bc#z4hNc#l@)Bc#@T{Bc#@a/Bc#OqpPm#<,[Oc#ffKDm#wXvHc#X?wGc#)RmGa#ejVFa#=ypPc#fa^Pc#P${Gc#th;Bc#62;Pa#RvePc#qhqDm#7,PMc#cN#Bc#UoRBc#gbGGc#,mKLb#:zgLc#zA;Pc#w#WLc#Op/Vb#6/6Gb#Yv/Fc#Dw^Dm#5v:Tc#/I/Bc#8hqHa#KFdTc#I]5Vb#%oyFc#q[iPc#>yvDm#i>4Cy#bj_Pm#M*3Fc#BmTPc#wboVa#FE%Bc#(>_Vb#)C.Tc#/{%Kc#N,lKc#=QCHc#O&uBc#kTEFc#ILzOc#pSUFc#1IbDm#@KgKc#[#DBc#X*[Hc#C9aPc#gU^Kc#p>HVb#S1HFc#:]#Pc#BNwPm#PONXc#4C&Ma#zkmVb#ohBMc#p)cDm#&UyFc#oN2Fc#HRyFc#OA1Oa#o85Fc#C85Vc#&v@Fc#PRmPc#8YMVc#yzCFc#q:HPc#Y1BPc#i$3Pc#ZLAPc#o4FBc#e8BBc#HzXBb#eGOTc#jTyMc#,P%Fc##QaHc#j,WLb#[O#Bc#j6UMc#)@FVc#/xFFc#?PxPm#U8,Vb#vkdXc#Y2APc#+#uPc#/gAVc#,R-Tc#.YYDm#g%+Bc#bO_Bc#oOgVb#1B(Pc#B/.Pa#3hvBc#.+#Vb#4EzVb#1J@Bc#fdCDc#JPMBc#Lw9Bc#oxsBc#uC)Vc#,=*Xc#Tr)Va#,#3Vb##N-Bc#$2wCy#Re/Kc#+b;Pc#V77Vc#DT)Pc#uBwXc#nb/Pc#vBlTa#aW=Dc#?;YKa#z#UPc#:+AXc#g@1Hc#&A=Oc#70DPc#yJlBc#,Y9Dm#r^=Bc#&:)Dm#))hPc#oX,Oc#WMqPc#-$1Pc#*uzVc#UDcFc#Ss$Pa#w?1Pc#ca^Vb#kTKPc#]-pBc#a0hXc#JhGBc#Tr]Va#DQ_Bb#{JeBc#Sp_Va#Ri@Pa#zy<Pm#wUNGc#-L@Vc#gvWGa#Hg#Fc#M.UPm#DYOPa#{WOBc#[ywDm#ciQPc#lfeGc#TDBFc#?(&Vc#TCnBc#lR=Pm#2]UHc#z&TFa#Kj9Kc#p7NKc#CPBFc#9cIDc#<+yOc#io_Vc#ApJPm#p7yPc#07.Fc#[dbXc#=,SKc#gSjRy#=NeMc#b4bTc#N)CPc#De@Oc#=]{Va#rqGKc#akoPm#FWvBc#]9zBc#*{?Bc#i<TVa#/huKc#sKUGb#F^HPc#E{pDm#&U?Lb#$K;Pc#@HmFc#qiqTa#BDTKc#G,#Gb#Xr-Dm#YtvFc#ll#Pm#$@nBy#OGFGc#UR]Pc##^OPc#+;xPc#K&@Xc#l_iFc#cIBPc#RN-Fc#sEaHc#LfHBc#qD.Oc#dZxBc#z2)Bc#WZFGb#qYOHc#t5SBc#g(tKc#SCgVc#uCUBc#0Y&Fc#7VRPa#*EXOa#4fJGc#Bg9Ha#xY#Pc#tzYGc#$VMKc#pkgDm#l,*Lb#H@XHc#UU7Tc#Tk$Pc#j1)Kc#.h6Ha#Y).Pc#igaVb#4_xRc#tkGVc#z=TKc#e@kKa#S9/Bc#h^%Kc#{j_Pc##@aBc#pESPc#xeYVb#a6=Pc#HiaKc#;hOPc#jaFLa#$a3Fc#WdJBc#S+zSc#{*QHc#8cGBc#X8GBc#$uRHa#/3MVc#S{=Dm#5),Vc#j>PLb#K_JBc#_eRBc#zKGVc#(C2By#nZ&Xc#KwKTa#nVUBc#9E3Oc#9;,Lc#_-jBc#59*Pc#&qsBc#i5IVb#m:ARc#_CsFc#%HtPa#c=^Bb#ZTnPc#UC#Ma#2stLc#2]ZVc#0<(Oc#bzkPc#g*YMa#UHbPc#caHBb#iUePc#0.cVb#f0dPc#3TkPm#{1FBc#.i,Vc#-(ULb#&q=Dm#YHDXc#>0?Pc#,(lOc#kzXFc#x/8Bc#RV)Lc#ed7Gy#*jrTa#RsoPc#^q^Kc#xE>Pc#?ONBc#(NrDm#nmPFc#E8_Vc#7N3Hc#1M7Ha#k6tHa#.h4Fc#64sFc#9+ECy#z+0Kc#obaVc#+8iBc#O4;Lb#1jEKc#OlrKc#sw-Xc#RU0Dm#[;ZPc#&4RVc#A0xPc#K^ODm#(wiLc#^8kVc#AO%Pc#V62Fc#PlOPc#Ti>Lb#RH]Bc#@)2Lb#hMCPm#v*/Pc#:pPPc#XlrHc#LD+Pc#4]lPm#-rJVb#,_1Nc#5BPPm#hLeKc#P$NFc#4xHPa#uHOFc#2ZtOc#4wKVa#fp9Hc#UZDVc#Ea-Bc#^LlHa#am*Dm#xL9Gc#%/8Fc#m:eFc#DXUPc#LrJLb#';
  let S = null; // everything update() needs
  let SUN = [-.80, .45, .40]; // toward the sun; finish() takes it from sky.js. Not here: the worker that builds the city has no sky
  const CODES = 'P1 P2 P3 E Q C F1 F2 M1 M2 B1 B2 V X O G R L K1 H D N U J'.split(' ');
  // species code -> [models, height factor, tint, warmth]
  const PLANT = { P: [['P1', 'P2', 'P3', 'P2'], 1, 1, 0], E: [['E'], 1.12, 1, 0], Q: [['Q'], 1.12, 1, 0], C: [['C'], 1, .84, -.06], F: [['F1', 'F2'], 1, 1.66, -.10], M: [['M1', 'M2'], 1, 1.18, -.06], B: [['B1', 'B2'], 1, 1.24, -.08], T: [['B1', 'B2'], .85, 1.04, -.06], V: [['V'], 1, 1.36, -.06], X: [['X'], 1, .98, -.03], O: [['O'], .9, .94, 0], G: [['G'], 1, 1, 0], R: [['R'], 1, .86, 0], L: [['L'], 1, 1, 0], K: [['K1'], 1, .86, 0], H: [['H'], .85, 1, 0], U: [['U'], 1, 1, 0], D: [['D'], 1.05, 1, 0], N: [['N'], 1.25, .84, -.02], J: [['J'], 1, .92, -.02] };
  // how bare a tree of each kind can be, least and most (share of its sprays that are missing), and how much street dust lies on it
  const BARE = { P: [.05, .45], E: [0, .3], Q: [.05, .4], C: [.25, .6], F: [0, .10], M: [.02, .24], B: [.02, .26], T: [.04, .30], V: [.02, .24], X: [0, .16], O: [.1, .4], G: [0, .4], R: [.2, .55], L: [0, .3], K: [.12, .5], H: [0, .3], };
  // South Park's young trees along the oval, read off the USGS aerial photo and corrected for lean: [x, z, species code, crown width in metres]. They are
  // planted only where no other tree stands. The species is not known; a small half-green one is assumed.
  const AERIAL = [[97.7, -168.1, 'C', 5], [106.7, -168.1, 'C', 6], [126.7, -169.1, 'C', 5], [138.2, -168.6, 'C', 6.5], [146.7, -169.6, 'C', 7], [156.7, -168.6, 'C', 8], [164.7, -168.6, 'C', 7], [173.2, -168.1, 'C', 5], [180.2, -169.1, 'C', 6], [86.2, -148.1, 'C', 6], [117.7, -148.6, 'C', 5.5], [136.2, -148.6, 'C', 5.5], [160.7, -148.1, 'C', 6]];
  // whole rows measured the same way: [x0, x1, z0, z1, species codes, crown width, least height]
  const ROWS = [[-262, -228, -54, -48, 'F', 8.6, 11], [5, 14, -196, -172, 'F', 9.4, 10], [-64, -46, -76, -68, 'F', 9.6, 13], [560, 765, -262, -235, 'BT', 7.4, 10.5], [560, 740, -82, -46, 'PBT', 5.8, 8], [-420, 1230, -470, 430, 'D', 7.1, 11.5]];
  const LITTER = { P: [70, 0, 1, 'A'], E: [24, 3, 3, 'B'], Q: [80, 0, 1, 'A'], C: [26, 2, 3, 'B'], G: [170, 2, 2, 'A'], R: [60, 3, 3, 'A'], L: [20, 3, 1, 'B'], K: [44, 0, 0, 'B'], M: [15, 1, 1, 'B'], B: [8, 2, 1, 'B'], F: [9, 2, 3, 'B'], H: [10, 0, 3, 'B'] }; // count, first and last picture, sheet
  const TS = 4, isFwy = (x, z) => z < -262 && x > 350 && x < 700, inTri = (t, x, z) => { const D = (t[3] - t[5]) * (t[0] - t[4]) + (t[4] - t[2]) * (t[1] - t[5]), u = ((t[3] - t[5]) * (x - t[4]) + (t[4] - t[2]) * (z - t[5])) / D, v = ((t[5] - t[1]) * (x - t[4]) + (t[0] - t[4]) * (z - t[5])) / D; return u >= 0 && v >= 0 && u + v <= 1; };
  // where grass grows, how high it lies and how far its edge is: asked while planting, and in the game when a lawn comes near. It keeps only the lists it is made from
  const lawns = ({ LG, cover, PLANK, up }) => {
    const h = City.h, surf = City.surf;
    const inPoly = (L, x, z) => { let c = false; for (let i = 0, j = L.length - 1; i < L.length; j = i++) if (L[i][1] > z !== L[j][1] > z && x < (L[j][0] - L[i][0]) * (z - L[i][1]) / (L[j][1] - L[i][1]) + L[i][0]) c = !c; return c; }, onTop = (q, x, z) => { for (let i = up.indexOf(q) + 1; i < up.length; i++) if (inPoly(up[i].p, x, z)) return true; return false; };
    const covered = (x, z) => { const l = cover.get(floor(x / TS) + ',' + floor(z / TS)); return !!l && l.some(t => inTri(t, x, z)); };
    const onPlank = (x, z, m = .03) => { const l = z > -171 && z < -147 && PLANK.get(floor((x - 57) / .92)); if (l) for (let i = 0; i < l.length; i += 2) if (z > l[i] - m && z < l[i + 1] + m) return true; return false; }; // South Park's planks run out over the grass and the beds
    const lawnY = (x, z) => { if (onPlank(x, z)) return null; const l = LG.get(floor(x / TS) + ',' + floor(z / TS)); if (!l) return null; if (l.r) for (const q of l.r) if (inPoly(q.p, x, z)) return onTop(q, x, z) ? null : +q.y; for (const t of l.t) { const D = (t[4] - t[7]) * (t[0] - t[6]) + (t[6] - t[3]) * (t[1] - t[7]), u = ((t[4] - t[7]) * (x - t[6]) + (t[6] - t[3]) * (z - t[7])) / D, v = ((t[7] - t[1]) * (x - t[6]) + (t[0] - t[6]) * (z - t[7])) / D; if (u >= -1e-4 && v >= -1e-4 && u + v <= 1.0001) { if (t.old && covered(x, z)) continue; return h(x, z) + (surf(x, z) ? .168 : .02); } } return null; };
    const edgeD = (x, z) => { const l = LG.get(floor(x / TS) + ',' + floor(z / TS)); let b = 9; if (l) for (const [x1, z1, x2, z2] of l.e) { const ex = x2 - x1, ez = z2 - z1, t = clamp(((x - x1) * ex + (z - z1) * ez) / (ex * ex + ez * ez || 1), 0, 1); b = min(b, hypot(x1 + ex * t - x, z1 + ez * t - z)); } return b; };
    return { inPoly, onTop, onPlank, lawnY, edgeD };
  };

  const grow = function* (models) { for (let i = 0; i < CODES.length; i++) { const k = CODES[i]; models.push(k === 'J' ? clump() : /[DNU]/.test(k) ? palm(k) : growTree(SPEC[k], 100 + i * 17)); yield; } };
  const pictures = function* (models) { const c = yield* paintAtlas(); yield; const far = yield* paintFar(c, models); yield; const cells = r => new Set(Object.keys(CELL).filter(n => r.test(n)).map(n => { const [x, y] = cellXY(CELL[n]); return y / 256 * (AW - BX) / 256 + (x - BX) / 256; })), fronds = cells(/^frond/) /* their gaps are the finest: from the first level on */, sprays = cells(/^[ls]f|^shrub$|^frond|^fan/); return [cutout(c, BX, 256, 'plants', (q, level) => fronds.has(q) ? .64 : sprays.has(q) && level > 1 ? .52 : 0), far]; }; Plants.pictures = function* () { const models = []; yield* grow(models); return yield* pictures(models); }; // for paint.js, which grows its own trees
  Plants.grown = function* () { const models = []; yield* grow(models); return models.map(bare); };
  const bare = m => { for (const k of ['hi', 'lo', 'low']) if (m[k] && m[k].plain) m[k] = m[k].plain(); return m; };
  Plants.build = function* (d, kit, only) { // only 'lists': the other worker grows the models
    const t0 = performance.now(), { buf, addPost } = kit, C = v => v / 100, h = City.h, surf = City.surf;
    // ----- models
    const models = []; yield; if (only === 'lists') models.push(...CODES.map(k => SIZE[k] || size(SPEC[k]))); else yield* grow(models); const tB = performance.now(); yield;
    // ----- walls near a tree, from the building outlines
    const WG = new Map(), key = (x, z) => floor(x / 8) + ',' + floor(z / 8); for (const b of d.b) for (const [a, e, c, f, kind] of b[8]) { if (!kind) continue; const x1 = C(a), z1 = C(e), x2 = C(c), z2 = C(f), n = max(1, Math.ceil(hypot(x2 - x1, z2 - z1) / 4)); for (let i = 0; i <= n; i++) { const k = key(mix(x1, x2, i / n), mix(z1, z2, i / n)); let l = WG.get(k); if (!l) WG.set(k, l = new Set()); l.add([x1, z1, x2, z2].join()); } }
    const wall = (x, z, R) => { let best = R, r = null; const i0 = floor((x - R) / 8), i1 = floor((x + R) / 8), j0 = floor((z - R) / 8), j1 = floor((z + R) / 8); for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) for (const s of WG.get(i + ',' + j) || []) { const [a, b, c, e] = typeof s === 'string' ? s.split(',').map(Number) : s, ex = c - a, ez = e - b, t = clamp(((x - a) * ex + (z - b) * ez) / (ex * ex + ez * ez || 1), 0, 1), dx = a + ex * t - x, dz = b + ez * t - z, q = hypot(dx, dz); if (q < best) { best = q; r = [dx / (q || 1), dz / (q || 1), q]; } } return r; };
    yield; for (const [k, v] of WG) WG.set(k, [...v].map(s => s.split(',').map(Number)));
    const kerb = (x, z, R) => { for (let q = .5; q <= R; q += .25) { let ax = 0, az = 0, n = 0; for (let i = 0; i < 24; i++) { const a = i * .2618; if (surf(x + cos(a) * q, z + sin(a) * q) === 0 && !inB(x + cos(a) * q, z + sin(a) * q)) { ax += cos(a); az += sin(a); n++; } } if (n) { const l = hypot(ax, az); return l > .1 ? [ax / l, az / l, q] : null; } } return null; };
    // building footprints on a half-metre-ish grid, so paved forecourts are not taken for the road
    const BG = new Uint8Array(1700 * 900), inB = (x, z) => { const i = x + 420 | 0, j = z + 440 | 0; return i < 0 || j < 0 || i >= 1700 || j >= 900 ? 0 : BG[j * 1700 + i]; };
    yield; for (const b of d.b) { const V = b[0], I = b[1]; for (let k = 0; k < I.length; k += 3) { const [x1, z1, x2, z2, x3, z3] = [V[I[k] * 2], V[I[k] * 2 + 1], V[I[k + 1] * 2], V[I[k + 1] * 2 + 1], V[I[k + 2] * 2], V[I[k + 2] * 2 + 1]].map(C), D = (z2 - z3) * (x1 - x3) + (x3 - x2) * (z1 - z3); if (abs(D) < 1e-6) continue; for (let j = floor(min(z1, z2, z3)); j <= max(z1, z2, z3); j++) for (let i = floor(min(x1, x2, x3)); i <= max(x1, x2, x3); i++) { const px = i + .5, pz = j + .5, u = ((z2 - z3) * (px - x3) + (x3 - x2) * (pz - z3)) / D, v = ((z3 - z1) * (px - x3) + (x1 - x3) * (pz - z3)) / D; if (u >= 0 && v >= 0 && u + v <= 1 && i > -420 && j > -440) BG[(j + 440) * 1700 + i + 420] = 1; } } }
    const frame4 = d.b.map(b => { let a = 1e9, c = 1e9, e = -1e9, f = -1e9; const V = b[0]; for (let i = 0; i < V.length; i += 2) { a = min(a, V[i]); e = max(e, V[i]); c = min(c, V[i + 1]); f = max(f, V[i + 1]); } return [a, c, e, f]; }), inHouse = (x, z) => { const X = x * 100, Z = z * 100; for (const [n, b] of d.b.entries()) { const F = frame4[n]; if (X < F[0] || X > F[2] || Z < F[1] || Z > F[3]) continue; const V = b[0], I = b[1]; for (let k = 0; k < I.length; k += 3) { const a = I[k] * 2, q = I[k + 1] * 2, c = I[k + 2] * 2, s1 = (V[q] - V[a]) * (Z - V[a + 1]) - (V[q + 1] - V[a + 1]) * (X - V[a]), s2 = (V[c] - V[q]) * (Z - V[q + 1]) - (V[c + 1] - V[q + 1]) * (X - V[q]), s3 = (V[a] - V[c]) * (Z - V[c + 1]) - (V[a + 1] - V[c + 1]) * (X - V[c]); if ((s1 > 0 && s2 > 0 && s3 > 0) || (s1 < 0 && s2 < 0 && s3 < 0)) return true; } } return false; };
    // cars that stand still, and traffic lanes, for trees whose mapped point falls in the road
    const PK = new Map(); for (const [X, Z, y] of d.parked) { const k = floor(C(X) / 6) + ',' + floor(C(Z) / 6); PK.has(k) ? PK.get(k).push([C(X), C(Z), y]) : PK.set(k, [[C(X), C(Z), y]]); }
    const onCar = (x, z, r) => { const a = floor(x / 6), b = floor(z / 6); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const [px, pz, y] of PK.get((a + i) + ',' + (b + j)) || []) { const dx = x - px, dz = z - pz; if (abs(dx * sin(y) + dz * cos(y)) < 2.5 + r && abs(dx * cos(y) - dz * sin(y)) < 1 + r) return true; } return false; };
    const lanes = d.lanes.map(l => l.slice(2).map(C)), onLane = (x, z, r) => { for (const L of lanes) for (let i = 0; i + 3 < L.length; i += 2) { const ex = L[i + 2] - L[i], ez = L[i + 3] - L[i + 1], t = clamp(((x - L[i]) * ex + (z - L[i + 1]) * ez) / (ex * ex + ez * ez || 1), 0, 1); if (hypot(L[i] + ex * t - x, L[i + 1] + ez * t - z) < r) return true; } return false; };
    const lampAt = Float64Array.from((d.pr.street_lamp || []).flatMap(p => [C(p[0]), C(p[1])]));
    // ----- species by exact position
    const KEY = new Map(); for (let i = 0; i < TREE_KEYS.length; i += 6) KEY.set(TREE_KEYS.substr(i, 3), TREE_KEYS.substr(i + 3, 3)); const A64 = Array.from({ length: 91 }, (_, i) => String.fromCharCode(35 + i)).filter(c => !"\\'`\"".includes(c)).slice(0, 86).join(''), nameOf = (X, Z) => { const q = ((X * 7919 + Z * 104729) % 636056 + 636056) % 636056; return KEY.get(A64[floor(q / 7396)] + A64[floor(q / 86) % 86] + A64[q % 86]); };
    const trees = [], marks = [], wells = [], shrubs = [], out = { moved: 0, dropped: 0, empty: 0 };
    const plant = (x, z, code, well, hh, r, yard, crown, thin) => { // thin: how bare it is at least
      // the foot of a trunk is up to twice as thick as the trunk: a hand's breadth behind the kerbstone, unless a wall stands in the way
      const offKerb = (name, sy) => { const q = window.Street && Street.kerbAt && Street.kerbAt(x, z, 0); if (!q || q.d > 1.5) return 0; const S = SPEC[name] || {}, foot = (S.rt || .15) * sy * (1.1 + .55 * (S.root || .9)) + .22, u = (x - q.x) * q.nx + (z - q.z) * q.nz, m = u + foot; if (m <= .01) return 0; const a = x - q.nx * m, b = z - q.nz * m, w = wall(a, b, 2); if (surf(a, b) !== 1 || inB(a, b) || w && w[2] < 1.25) return 0; x = a; z = b; out.back = (out.back || 0) + 1; out.far = max(out.far || 0, m); return m; };
      if (code === 'D' && x > -268 && x < -266 && z > -179 && z < -138) { code = 'J'; hh = 3.1 + r * 1.1; } // 4th by Welsh: the city lists six Mediterranean fan palms
      for (const [x0, x1, z0, z1, c, w, h1] of ROWS) if (c.includes(code) && x > x0 && x < x1 && z > z0 && z < z1) { crown = crown || w * (.9 + (r * 19 % 1) * .2); hh = max(hh, h1 * (.88 + (r * 23 % 1) * .24)); break; }
      if (code === 'N' && x < 75 && z > 269) hh = max(hh, 17 + r * 3.6); /* the plaza's fan palms stand 17 to 21 m high (street view, January 2025, measured against the clock tower) */ const [names, hf, tint, warm] = PLANT[code] || PLANT.L, name = names[floor(r * 97) % names.length], m = CODES.indexOf(name), M = models[m], sc = crown ? crown / 2 / M.r : 0, sy = max(hh * hf / M.h, sc * .62), behind = offKerb(name, sy), k = kerb(x, z, 7), w = wall(x, z, 7), inPark = x > 55 && x < 220 && z > -173 && z < -146, sx = max(sc || sy * (.92 + (r * 13 % 1) * .2) * (inPark ? 1.05 : code === 'F' ? 1.28 : 1), /[DNUJ]/.test(code) ? 0 : sy * .78), y = City.ground(x, z) - (yard ? 0 : .02);
      const e = [0, 0, 0, 0], palmy = /[DNUJ]/.test(code); if (w && !palmy) { const lim = max(.8, w[2] - (w[2] > 2.2 ? 1.15 : .45)); if (lim < M.r * sx * 1.25) { e[0] = w[0] / lim; e[1] = w[1] / lim; } } if (k && !palmy && !inPark) { const lim = max(.45, k[2]); e[2] = k[0] / lim; e[3] = k[1] / lim; }
      const T = { x, y, z, yaw: r * 6.2832, q: .1, sx, sy, tint: tint * (.80 + (r * 31 % 1) * .34), warm: warm + ((r * 57 % 1) - .5) * .20, bare: BARE[code] ? max(thin || 0, mix(...BARE[code], pow(r * 71 % 1, 1.4))) : 0, dust: .02 + .14 * (r * 43 % 1), e, m, code, k, h: M.h * sy, r }; trees.push(T); addPost(x, z, palmy ? (code === 'D' ? .42 : code === 'N' ? .22 : .13) : max(.14, SPEC[name].rt * sy * 1.1), 3);
      if (well !== 'g' && well !== 'y' && !yard) wells.push([x, z, well, k, code, r]); if (!/[NUJ]/.test(code)) { const full = /[FMBTVXO]/.test(code); for (let i = 0; i < (full ? 14 : 3); i++) { const a = i * 2.4 + r * 6, q = sqrt((i + .5) / (full ? 14 : 3)) * M.r * sx * .85; marks.push(x + cos(a) * q, y + T.h * (.72 + .25 * cos(i)), z + sin(a) * q); } }
      return T;
    };
    const palmAt = d.trees.filter(t => t[2] === 0).map(t => [C(t[0]), C(t[1])]);
    const setTree = ([X, Z, g, H0, r]) => {
      let x = C(X), z = C(Z), id = nameOf(X, Z); const known = !!id, park = x > 55 && x < 220 && z > -173 && z < -146; if (!known) { // from OpenStreetMap, no species: elms and planes in South Park, fan palms at the ballpark; next to a listed palm it is that palm again
        if (g === 1 && palmAt.some(p => abs(p[0] - x) < 7 && abs(p[1] - z) < 7)) return; id = (park ? (r > .55 ? 'E' : 'P') : x > 8 && x < 75 && z > 269 && z < 310 ? 'N' : 'DPFMLHL'[g]) + (park ? 'g' : 'c') + '#'; }
      const well = id[1], crown = id[2] === '#' ? 0 : A64.indexOf(id[2]) / 4; let code = id[0]; if (code === 's') { const s = clamp(crown / 1.5, .8, 2.4); for (let i = 0; i < 3; i++) { const u = x + cos(i * 2.1 + r * 6) * s * .35, v = z + sin(i * 2.1 + r * 6) * s * .35; if (!inB(u, v)) shrubs.push({ kind: 'shrub', x: u, y: City.ground(u, v) - .03, z: v, yaw: i * 2 + r, sx: s * .8, sy: clamp(H0 / 1.4, .8, 2) * (.8 + i * .15), tint: .9 + r * .15, warm: 0 }); } return; }
      if (code === 'P' && well === 'g') code = 'Q';
      const oval = code === 'V' && park && x > 80; // the row round South Park: the list gives all of them the same 8 m; in the photo of 2025 they are 8 to 11 m high and nearly as wide, with bare limbs below and sky between the boughs
      if (surf(x, z) === 0) { // the mapped point is in the roadway: take the nearest kerbed ground, or keep it if it stands clear of traffic
        let b = null; for (let q = .5; q <= 3.6 && !b; q += .25) for (let i = 0; i < 24; i++) { const a = i * .2618, u = x + cos(a) * (q + .55), v = z + sin(a) * (q + .55); if (surf(u, v) && surf(x + cos(a) * q, z + sin(a) * q) && !inB(u, v)) { b = [u, v]; break; } } for (let q = .25; q <= 3.6 && !b; q += .25) for (let i = 0; i < 24; i++) { /* the lanes: a pavement hardly a metre wide */ const a = i * .2618, u = x + cos(a) * (q + .35), v = z + sin(a) * (q + .35); if (surf(u, v) && !inHouse(u, v)) { b = [u, v]; break; } } if (b) { [x, z] = b; out.moved++; } else if (onLane(x, z, 2.1) || onCar(x, z, .4)) { out.dropped++; return; }
      }
      if (onCar(x, z, .1) && surf(x, z) === 0) { out.dropped++; return; } const w = wall(x, z, 4), hs = w && inHouse(x, z); if (hs) { /* the mapped point lies in a house: out through the nearest wall, and on to where street trees stand, a metre from the kerb */ x += w[0] * (w[2] + .6); z += w[1] * (w[2] + .6); const q = kerb(x, z, 7); if (q && q[2] > 1.7) { x += q[0] * (q[2] - 1.05); z += q[1] * (q[2] - 1.05); } if (inHouse(x, z)) { out.dropped++; return; } out.moved++; } else if (w && w[2] < .5) { x -= w[0] * (.55 - w[2]); z -= w[1] * (.55 - w[2]); }
      for (const q of City.shops || []) { const dx = x - q.x, dz = z - q.z, o = dx * q.nx + dz * q.nz, u = dx * q.nz - dz * q.nx; if (o > -.2 && o < 2.2 && abs(u) < .95) { const m = (u < 0 ? -1 : 1) * 1.05 - u; x += q.nz * m; z -= q.nx * m; } } // nobody plants a tree before a shop door
      for (let i = 0; i < lampAt.length; i += 2) { const a = lampAt[i], b = lampAt[i + 1]; if (a - x > .75 || x - a > .75 || b - z > .75 || z - b > .75) continue; const q = hypot(a - x, b - z); if (q < .75) { const n = q || 1; x += (x - a) / n * (.85 - q); z += (z - b) / n * (.85 - q); } }
      if (code === 'S') { wells.push([x, z, well, kerb(x, z, 6), 'S', r]); out.empty++; return; } plant(x, z, code, well, oval ? 7.6 + r * 2.0 : H0, r, well === 'y' && known && crown > 0, oval ? 6.5 + r * 1.3 : crown, oval ? .26 + .12 * r : 0);
    }; for (let i = 0; i < d.trees.length; i++) { setTree(d.trees[i]); if (!(i & 31)) yield; }
    // ----- lawns: triangles in 4 m tiles, their open edges, and shrubs along the buildings
    const LG = new Map(), lawnT = []; const site = d.site && d.site.ground || {}, cover = new Map(), trisOf = S => { const o = []; if (S) for (let k = 0; k < S[1].length; k += 3) o.push([0, 1, 2].flatMap(i => [C(S[0][S[1][k + i] * 2]), C(S[0][S[1][k + i] * 2 + 1])])); return o; };
    // surveyed paving, beds and buildings lie over the older lawn outlines, so no grass grows through them
    yield; for (const n in site) if (n !== 'lawn' && Array.isArray(site[n]) && site[n].length === 2) for (const t of trisOf(site[n])) for (let i = floor(min(t[0], t[2], t[4]) / TS); i <= floor(max(t[0], t[2], t[4]) / TS); i++) for (let j = floor(min(t[1], t[3], t[5]) / TS); j <= floor(max(t[1], t[3], t[5]) / TS); j++) { const k = i + ',' + j; cover.has(k) ? cover.get(k).push(t) : cover.set(k, [t]); }
    const edgeN = new Map(); for (const set of [d.sf.grass, site.lawn]) { if (!set) continue; const old = set === d.sf.grass, GV = set[0], GI = set[1], vk = i => GV[i * 2] + ',' + GV[i * 2 + 1];
    yield; for (let k = 0; k < GI.length; k += 3) { const q = [0, 1, 2].map(i => [C(GV[GI[k + i] * 2]), C(GV[GI[k + i] * 2 + 1])]), y = q.map(p => h(...p) + .168), t = [q[0][0], q[0][1], y[0], q[1][0], q[1][1], y[1], q[2][0], q[2][1], y[2]]; if (abs((t[3] - t[0]) * (t[7] - t[1]) - (t[6] - t[0]) * (t[4] - t[1])) < 1e-4) continue; lawnT.push(t); for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { const s = vk(GI[k + a]), e = vk(GI[k + b]), n = s < e ? s + '|' + e : e + '|' + s; edgeN.has(n) ? edgeN.set(n, null) : edgeN.set(n, [q[a], q[b], q[3 - a - b]]); } for (let i = floor(min(t[0], t[3], t[6]) / TS); i <= floor(max(t[0], t[3], t[6]) / TS); i++) for (let j = floor(min(t[1], t[4], t[7]) / TS); j <= floor(max(t[1], t[4], t[7]) / TS); j++) { const n = i + ',' + j; let l = LG.get(n); if (!l) LG.set(n, l = { t: [], e: [] }); t.old = old; l.t.push(t); } } }
    for (const [k] of cover) { const q = LG.get(k); if (!q || !q.t.some(t => t.old)) cover.delete(k); } /* only asked where an old lawn lies: 5 MB less */
    const edges = [...edgeN.values()].filter(Boolean); for (const [a, b] of edges) { const n = max(1, Math.ceil(hypot(b[0] - a[0], b[1] - a[1]) / 2)), done = new Set(); for (let i = 0; i <= n; i++) { const k = floor(mix(a[0], b[0], i / n) / TS) + ',' + floor(mix(a[1], b[1], i / n) / TS); if (done.has(k)) continue; done.add(k); const l = LG.get(k); if (l) l.e.push([a[0], a[1], b[0], b[1]]); } }
    const up = d.site && d.site.raised || []; // later surveyed items lie on earlier ones
    yield; for (const q of up) if (q.t === 'lawn') { const X = q.p.map(p => p[0]), Z = q.p.map(p => p[1]); for (let i = floor(min(...X) / TS); i <= floor(max(...X) / TS); i++) for (let j = floor(min(...Z) / TS); j <= floor(max(...Z) / TS); j++) { const n = i + ',' + j; let l = LG.get(n); if (!l) LG.set(n, l = { t: [], e: [] }); (l.r = l.r || []).push(q); q.p.forEach((a, k) => { const b = q.p[(k + 1) % q.p.length]; l.e.push([a[0], a[1], b[0], b[1]]); }); } }
    const PLANK = new Map(); for (let k = 0, Q = d.planks || []; k < Q.length; k += 4) { const i = Math.round((C(Q[k]) - 57) / .92), l = PLANK.get(i); l ? l.push(C(Q[k + 2]), C(Q[k + 3])) : PLANK.set(i, [C(Q[k + 2]), C(Q[k + 3])]); }     const { inPoly, onTop, onPlank, lawnY } = lawns({ LG, cover, PLANK, up });
    const bush = (kind, x, y, z, s, sy = s, tint = 1, yaw = R() * 6.28, warm = 0) => { const a = R(), b = R() - .5, even = kind === 'hedge'; shrubs.push({ kind, x, y, z, yaw: (yaw % (2 * PI) + (even && a > .5 ? 3 : 2) * PI) % (2 * PI), sx: s, sy, tint: tint * (even ? .86 + a * .12 : .66 + a * .44), warm: warm + b * (even ? .10 : .42) }); }; // the metres of one hedge are one plant
    seed(4242); const bay = (x, z) => x > 562 && x < 775 && z > -246 && z < -70;
    yield; for (const [a, b, c] of edges) { // foundation planting: only where the lawn's edge runs along a building
      const l = hypot(b[0] - a[0], b[1] - a[1]); if (l < .6) continue; const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, w = wall(mx, mz, 3.6); if (!w || isFwy(mx, mz)) continue; let nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l; if ((c[0] - mx) * nx + (c[1] - mz) * nz < 0) { nx = -nx; nz = -nz; }
      const run = floor(noise2(mx / 17, mz / 17) * 4), n = max(1, Math.round(l / 1.02)), yaw = Math.atan2(-(b[1] - a[1]), b[0] - a[0]); for (let i = 0; i < n; i++) { const t = (i + .5) / n, x = mix(a[0], b[0], t), z = mix(a[1], b[1], t), door = noise2(x / 3.1 + 40, z / 3.1) > .74, g = lawnY(x + nx * .45, z + nz * .45); if (g === null || door) continue; if (run < 2) { bush('hedge', x + nx * .4, g, z + nz * .4, l / n / 1.04 + .02, .9, .95, yaw); if (R() < .5) bush(R() < .5 ? 'strap' : 'sedge', x + nx * 1.05, g, z + nz * 1.05, .8 + R() * .3); } else { bush(['shrub', 'shrub', 'rosemary', 'strap'][floor(R() * 4)], x + nx * (.5 + R() * .3), g, z + nz * (.5 + R() * .3), .9 + R() * .5); if (R() < .6) bush(['strap', 'sedge', 'flower'][floor(R() * 3)], x + nx * (1.2 + R() * .3), g, z + nz * (1.2 + R() * .3), .75 + R() * .35); } }
    }
    // trees the city list lacks, seen on the aerial photo
    let yardN = 0; for (const [x, z, code, w] of AERIAL) { if (inB(x, z) || trees.some(t => hypot(t.x - x, t.z - z) < max(2.4, w * .4))) continue; plant(x, z, code, 'g', w * .5 + 3, hash2(x * 10 | 0, z * 10 | 0), false, w); yardN++; }
    // surveyed beds and hedges
    const onTri = (t, dens, f) => { const ar = abs((t[2] - t[0]) * (t[5] - t[1]) - (t[4] - t[0]) * (t[3] - t[1])) / 2, n = floor(ar * dens + R()); for (let i = 0; i < n; i++) { let u = R(), v = R(); if (u + v > 1) { u = 1 - u; v = 1 - v; } const w = 1 - u - v, x = u * t[0] + v * t[2] + w * t[4], z = u * t[1] + v * t[3] + w * t[5]; if (!inB(x, z)) f(x, z, City.ground(x, z) + .01); } };
    const bed = (x, z, y) => { if (x > 56.6 && x < 216.2 && z > -170.6 && z < -148) { if (onPlank(x, z, .3) || (d.site.lines || []).some(L => L.t === 'wall' && L.p.length > 4 && inPoly(L.p, x, z))) return; const f = noise2(x / 2.6, z / 2.6), k = f < .2 ? 'rush' : f < .4 ? 'sedge' : f < .47 ? 'salvia' : f < .84 ? 'strap' : f < .91 ? 'rosemary' : 'agave'; /* mostly broad green blades that lean over one another: photo of 2025 */ { const odd = hash2(x * 97 | 0, z * 97 | 0), a = R(); bush(k, x, y, z, k === 'agave' ? .7 + a * .4 : .55 + a * (.25 + odd * .75)); if (k !== 'agave' && R() < .6) { const b = R(), c = R(); bush(odd < .8 ? k : 'rush', x + .35 * (odd * 3 - 1), y, z + (b - .5) * .7, .35 + c * .5); } } return; } // South Park: low grasses, flax and cordyline in dark mulch (Landezine photos 3, 19)
      const f = noise2(x / 2.8 + 11, z / 2.8), k = f < .2 ? 'strap' : f < .36 ? 'sedge' : f < .48 ? 'rosemary' : f < .56 ? 'flower' : f < .66 ? 'ivy' : 'shrub'; bush(R() < .08 ? 'strap' : k, x, y, z, k === 'ivy' ? 1 + R() * .4 : .55 + R() * .75, k === 'shrub' ? .4 + R() * .7 : .6 + R() * .6); };
    yield; for (const t of trisOf(site.planting)) onTri(t, 1.7, bed);
    yield; for (const q of up) if (/planting|hedge/.test(q.t)) { const X = q.p.map(p => p[0]), Z = q.p.map(p => p[1]); for (let x = min(...X); x < max(...X); x += .72) for (let z = min(...Z); z < max(...Z); z += .72) { const u = x + R() * .5, v = z + R() * .5; if (inPoly(q.p, u, v) && !onTop(q, u, v)) bed(u, v, +q.y); } }
    const hedgeAt = new Set(), clip = (x, z, yaw, h1 = 1) => { const k = Math.round(x / .75) + ',' + Math.round(z / .75); if (hedgeAt.has(k) || inB(x, z)) return; hedgeAt.add(k); bush('hedge', x, City.ground(x, z), z, 1.02, h1, .95, yaw); };
    yield; for (const t of trisOf(site.hedge)) { let b = 0, yaw = 0; for (const [i, j] of [[0, 2], [2, 4], [4, 0]]) { const ex = t[j] - t[i], ez = t[j + 1] - t[i + 1], l = hypot(ex, ez); if (l > b) { b = l; yaw = Math.atan2(-ez, ex); } } const c = cos(yaw), q = -sin(yaw), cx = (t[0] + t[2] + t[4]) / 3, cz = (t[1] + t[3] + t[5]) / 3; for (let a = -Math.ceil(b); a <= b; a++) for (let e = -6; e <= 6; e++) { const x = cx + a * c - e * .5 * q, z = cz + a * q + e * .5 * c; if (inTri(t, x, z)) clip(x, z, yaw); } }
    yield; for (const L of d.site && d.site.lines || []) if (L.t === 'hedge' && L.p) for (let i = 0; i + 1 < L.p.length; i++) { const [a, b] = [L.p[i], L.p[i + 1]], l = hypot(b[0] - a[0], b[1] - a[1]), n = max(1, Math.round(l)), yaw = Math.atan2(-(b[1] - a[1]), b[0] - a[0]); for (let k = 0; k < n; k++) for (const o of [-.17, .17]) { const x = mix(a[0], b[0], (k + .5) / n) + o * sin(yaw), z = mix(a[1], b[1], (k + .5) / n) + o * cos(yaw); if (!inB(x, z)) bush('hedge', x, City.ground(x, z), z, 1.04, ((+L.h || 1.1) + .05) / .92, .95, yaw); } }
    // the freeway slopes north of Bryant: ivy mats, rough shrubs
    yield; for (const t of lawnT) { const cx = (t[0] + t[3] + t[6]) / 3, cz = (t[1] + t[4] + t[7]) / 3; if (!isFwy(cx, cz)) continue; const ar = abs((t[3] - t[0]) * (t[7] - t[1]) - (t[6] - t[0]) * (t[4] - t[1])) / 2, n = floor(ar * .42 + R()); for (let i = 0; i < n; i++) { let u = R(), v = R(); if (u + v > 1) { u = 1 - u; v = 1 - v; } const w = 1 - u - v, x = u * t[0] + v * t[3] + w * t[6], z = u * t[1] + v * t[4] + w * t[7], y = u * t[2] + v * t[5] + w * t[8], q = noise2(x / 9, z / 9); if (q < .62) bush('ivy', x, y, z, 1.2 + R() * .5); else if (R() < .35) bush('shrub', x, y, z, 1.3 + R() * 1.1, 1.4 + R(), .9); } }
    // South Park's beds: drought-tolerant drifts. The park's published pages say native and drought-tolerant plants and planted basins, without species; this mix is assumed
    yield; { const V = d.sf.bed[0], I = d.sf.bed[1]; for (let i = 0; i < I.length; i += 3) { const P = [0, 1, 2].map(k => [C(V[I[i + k] * 2]), C(V[I[i + k] * 2 + 1])]), Y = P.map(p => h(...p) + .172), ar = abs((P[1][0] - P[0][0]) * (P[2][1] - P[0][1]) - (P[2][0] - P[0][0]) * (P[1][1] - P[0][1])) / 2, n = floor(ar * 2.1 + R()); for (let q = 0; q < n; q++) { let u = R(), v = R(); if (u + v > 1) { u = 1 - u; v = 1 - v; } const w = 1 - u - v, x = u * P[0][0] + v * P[1][0] + w * P[2][0], z = u * P[0][1] + v * P[1][1] + w * P[2][1], y = u * Y[0] + v * Y[1] + w * Y[2]; if (d.pwall.some(L => { for (let k = 0; k + 3 < L.length; k += 2) { const ax = C(L[k]), az = C(L[k + 1]), ex = C(L[k + 2]) - ax, ez = C(L[k + 3]) - az, t = clamp(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1), 0, 1); if (hypot(ax + ex * t - x, az + ez * t - z) < .34) return true; } return false; })) continue; const f = noise2(x / 2.6, z / 2.6), k = f < .24 ? 'rush' : f < .46 ? 'sedge' : f < .56 ? 'salvia' : f < .68 ? 'strap' : f < .76 ? 'rosemary' : f < .9 ? 'shrub' : 'agave'; bush(R() < .1 ? 'flower' : k, x, y, z, k === 'shrub' ? .7 + R() * .4 : k === 'agave' ? .8 + R() * .5 : .75 + R() * .5); } } }
    // ----- tree wells: bare soil set in the paving, some of them planted
    const soilC = H => kit.H(H); for (const [x, z, w, k, code, r] of wells) {
      const road = surf(x, z) === 0, lift = road ? .15 : 0; if (road && (code === 'S' || z < -262)) continue; /* the lanes have no pavement in the map: there a tree stands in a low concrete frame of its own */ const b = road ? 1.1 : w === 'b' ? 1.6 : w === 'a' ? .8 : w === 'm' ? 1.7 : 1.05, s = (code === 'D' ? 2.1 : code === 'N' ? 1.9 : b) / 2, s2 = s * (w === 'b' && r > .5 ? 1.5 : 1), yaw = k ? Math.atan2(k[1], k[0]) : 0, c = cos(yaw), q = sin(yaw), G = buf('walk_soil', x, z), P = (a, e, up) => { const X = x + a * c - e * q, Z = z + a * q + e * c; return [X, (road ? City.h(x, z) : City.ground(X, Z)) + up + lift, Z]; }; if (road) kit.box(buf('plain', x, z), x, City.h(x, z) - .12, z, (s + .1) * 2, .27, (s2 + .1) * 2, -yaw, [160, 156, 148]); let ok = true; for (const [a, e] of [[-s, -s2], [s, -s2], [s, s2], [-s, s2]]) { const p = P(a, e, 0); if (!road && surf(p[0], p[2]) === 0) ok = false; } const f = ok ? 1 : .62, a = s * f, e = s2 * f;
      const vert = (p, col) => G.v(p[0], p[1], p[2], 0, 1, 0, p[0] / 1.6, p[2] / 1.6, col), dark = [70, 66, 62], soil = r > .8 ? [176, 160, 138] : [150, 142, 134], rim = .05, i0 = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => vert(P(i * a, j * e, .008), dark)), i1 = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => vert(P(i * (a - rim), j * (e - rim), .009), soil)), mid = vert(P(0, 0, .03), soil); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; G.i.push(i0[i], i1[j], i0[j], i0[i], i1[i], i1[j], i1[i], mid, i1[j]); }
      if (!/[SN]/.test(code) && w !== 'a' && w !== 'p' && r * 7 % 1 < (w === 'b' ? .5 : .22)) { const kind = ['strap', 'sedge', 'agave', 'flower', 'rosemary'][floor(r * 41 % 1 * 5)], n = w === 'b' ? 5 : 3; for (let i = 0; i < n; i++) { const t = i / n * 6.28 + r * 9, u = cos(t) * a * .62, v = sin(t) * e * .7, p = P(u, v, .02); bush(kind, p[0], p[1], p[2], .42 + R() * .25); } } else if (code !== 'S' && r * 11 % 1 < .3) for (let i = 0; i < 3; i++) { const p = P((R() - .5) * a * 1.5, (R() - .5) * e * 1.5, .01); bush('sedge', p[0], p[1], p[2], .2 + R() * .14, .22, 1, undefined, -.3); }
    }
    // sky.js sweeps far tree shadows from the vertices of the 'leaf' material: give it crown points, as triangles without area
    yield; for (let i = 0; i < marks.length; i += 3) { const B = buf('leaf', marks[i], marks[i + 2]), k = B.v(marks[i], marks[i + 1], marks[i + 2], 0, 1, 0, 0, 0, [0, 0, 0]); B.i.push(k, k, k); }

    for (const q of [WG, PK, KEY, edgeN, hedgeAt]) q.clear(); City.free(BG);
    // the planted court of 577 2nd St, a bay open to the street: x, z, breadth, height. That it is planted: street photo; which plants, and how high: GUESS
    const COURT = [[290.2, -110.2, 1.15, 1.9], [290.3, -108.7, 1.3, 2.3], [290.2, -107.2, 1.1, 1.7], [289.5, -109.5, .8, .7], [289.5, -107.9, .75, .65]]; COURT.forEach(([x, z, s, t], i) => shrubs.push({ kind: 'shrub', x, y: City.ground(288.3, z) - .02, z, yaw: i * 1.7, sx: s, sy: t, tint: .9 + i % 3 * .08, warm: 0 }));
    // the planters along the ballpark (City.tubs): three kinds each, mixed anew. GUESS
    for (const [x, z, i] of City.tubs(d)) for (let k = 0; k < 4; k++) { const q = (i * 5 + k * 3) % 7 / 7, kind = ['shrub', 'rosemary', 'sedge', 'shrub', 'strap', 'rosemary', 'shrub'][(i * 3 + k) % 7], big = kind === 'shrub'; shrubs.push({ kind, x: x - .62 + .41 * k, y: City.ground(x, z) + .70, z: z + (k & 1 ? .13 : -.13), yaw: (i * 1.3 + k * 2.1) % 6.28 /* from 8 on it means: fading in */, sx: (big ? .50 : .62) + .14 * q, sy: (big ? .42 : .60) + .24 * q, tint: .84 + .3 * q, warm: 0 }); }
    Plants.beds = shrubs.map(q => [q.x, q.z]); // where something grows by the ground: clutter.js puts nothing there, and forgets the list
    for (const b of shrubs) for (const k of ['x', 'y', 'z', 'yaw', 'sx', 'sy', 'tint', 'warm']) b[k] = (Math.round(b[k] * 1024) + 0) / 1024; // half a millimetre: packs to a fifth
    plan = { models, trees, shrubs, LG, cover, PLANK, up, stats: { trees: trees.length, yard: yardN, shrubs: shrubs.length, wells: wells.length, ...out }, ms: [tB - t0, performance.now() - tB] };
  };
  // two numbers in one: brightness (below 8) and, in 32 steps, how bare a tree is; warmth (-1 to 1) and, in 16 steps, how dusty
  const tintOf = t => t.tint + 8 * floor((t.bare || 0) * 31.99), warmOf = t => t.warm + 2 * floor((t.dust ?? .10 + .22 * hash2(t.x * 53 | 0, t.z * 53 | 0)) * 15.99); // bushes have no number of their own: it follows from where they stand
  let plan = null; // what was planted, until the meshes stand
  Plants.save = () => { plan.models.forEach(bare); return { ...plan, shrubs: bushes.pack(plan.shrubs), LG: turf.pack(plan.LG) }; };
  Plants.load = function* (o) { const shrubs = bushes.open(o.shrubs); yield; plan = { ...o, shrubs, LG: turf.open(o.LG) }; };
  // 38,000 bushes and the triangles of the lawns go over as rows of numbers: taking them apart one by one would hold the page up for a fifth of a second
  const bushes = {
    pack: L => { const kinds = [...new Set(L.map(b => b.kind))], k = new Uint8Array(L.length), n = new Float64Array(L.length * 8); L.forEach((b, i) => { k[i] = kinds.indexOf(b.kind); n[i * 8] = b.x; n[i * 8 + 1] = b.y; n[i * 8 + 2] = b.z; n[i * 8 + 3] = b.yaw; n[i * 8 + 4] = b.sx; n[i * 8 + 5] = b.sy; n[i * 8 + 6] = b.tint; n[i * 8 + 7] = b.warm; }); return { kinds, k, n }; },
    open: ({ kinds, k, n }) => { const L = new Array(k.length); for (let i = 0, o = 0; i < k.length; i++, o += 8) L[i] = { kind: kinds[k[i]], x: n[o], y: n[o + 1], z: n[o + 2], yaw: n[o + 3], sx: n[o + 4], sy: n[o + 5], tint: n[o + 6], warm: n[o + 7] }; return L; }
  };
  const turf = { // the squares of the lawn: triangles (one can lie in several), edges, and the raised lawns as they are
    pack: LG => { const at = new Map(), T = [], old = [], I = [], E = [], c = [], r = []; for (const [k, l] of LG) { for (const t of l.t) { let i = at.get(t); if (i === undefined) { at.set(t, i = old.length); T.push(...t); old.push(t.old === undefined ? 2 : +t.old); } I.push(i); } for (const e of l.e) E.push(...e); if (l.r) r.push([k, l.r]); c.push(l.t.length, l.e.length); } return { keys: [...LG.keys()], T: Float64Array.from(T), old: Uint8Array.from(old), I: Int32Array.from(I), E: Float64Array.from(E), c: Int32Array.from(c), r }; },
    open: ({ keys, T, old, I, E, c, r }) => { const tri = Array.from(old, (o, i) => { const t = Array.from(T.subarray(i * 9, i * 9 + 9)); if (o < 2) t.old = o === 1; return t; }), LG = new Map(); let a = 0, b = 0; keys.forEach((k, i) => { const t = [], e = []; for (let q = 0; q < c[i * 2]; q++) t.push(tri[I[a++]]); for (let q = 0; q < c[i * 2 + 1]; q++, b += 4) e.push([E[b], E[b + 1], E[b + 2], E[b + 3]]); LG.set(k, { t, e }); }); for (const [k, v] of r) LG.get(k).r = v; return LG; }
  };
  Plants.finish = function* (app) {
    const { models, trees, shrubs, LG, cover, PLANK, up } = plan, dev = app.graphicsDevice, { lawnY, edgeD } = lawns(plan), t0 = performance.now(), [atlas, farTex] = window.Paint && (yield* Paint.ready('plants')) || (yield* pictures(models)), tA = performance.now(); yield;
    // ----- materials and instanced meshes
    const mat = material('foliage', atlas, { gloss: .34, vc: 1, vec: 3, inst: TREE_INST, pos: TREE_POS, leaf: `step(${(BX / AW).toFixed(4)}, vUv0.x)`, fade: 2, corners: 1, normal: 'mat3 dNormalMatrix; vec3 getNormal() { dNormalMatrix = mat3(1.0); vec3 n = normalize(plRot(vertex_normal)); plLight(dPositionW, n); return n; }' });
    const uv = 'vec2 getUv0() { return plUv; }', nv = n => `mat3 dNormalMatrix; vec3 getNormal() { dNormalMatrix = mat3(1.0); return ${n}; }`;
    const far = material('trees-far', farTex, { gloss: .2, vec: 2, inst: FAR_INST, pos: FAR_POS, leaf: '1.0', fade: 1, corners: 1, uv, normal: nv('plN').replace('return', 'plLight(dPositionW, plN); return') });
    FARLIT(far.getShaderChunks(pc.SHADERLANGUAGE_GLSL)); far.update();
    const lawn = material('lawn', atlas, { gloss: .22, vec: 1, inst: GRASS_INST, pos: GRASS_POS, leaf: '1.0', vc: 1, uv: `vec2 getUv0() { return plUv + vec2(vertex_texCoord0.x * plPart.x + plPart.y * (1.0 - plPart.x), vertex_texCoord0.y) * pl_cell.z * vec2(1.0, ${(AW / AH).toFixed(1)}); }`, normal: nv('normalize(vec3(vertex_normal.x * 0.3, 1.0, vertex_normal.z * 0.3))') });
    lawn.getShaderChunks(pc.SHADERLANGUAGE_GLSL).set('diffusePS', DIFFUSE('0.15').replace(/dAlbedo = mix.*/, '').replace('dAlbedo *= vPl.x * (1.0 + vec3(0.55, 0.12, -0.30) * w);', 'dAlbedo *= vPl.z > 0.5 ? mix(vec3(0.60, 0.57, 0.54), vec3(1.10, 1.06, 1.00), vPl.x) : mix(vec3(0.86, 1.23, 0.43), vec3(1.48, 1.34, 0.90), vPl.x); // fallen leaves, blades (as light as the ground they stand on: ground.js, k < 0.5)')); lawn.update(); Tex.slim(atlas, [mat, lawn], 'cut'); Tex.slim(farTex, [far], 'cut'); for (const m of [mat, far, lawn]) one(m);
    const root = new pc.Entity('plants'), layer = City.app.scene.layers.getLayerById(pc.LAYERID_WORLD), fmt = n => new pc.VertexFormat(dev, [pc.SEMANTIC_ATTR11, pc.SEMANTIC_ATTR12, pc.SEMANTIC_ATTR14].slice(0, n).map(semantic => ({ semantic, components: 4, type: pc.TYPE_FLOAT32 })));
    // The engine takes the box of the one mesh, at the middle of the map, for the place of all the trees, and leaves it out of the shadow map if that lies too far down the light: west of 3rd Street no
    // tree threw a shadow. The same wide box as cars and people have
    const wide = new pc.BoundingBox(new pc.Vec3(), new pc.Vec3(2000, 200, 2000)), everywhere = mi => mi.setCustomAabb(wide);
    const inst = (mesh, m, n, vec, lod, o = {}) => { const data = o.data || new Float32Array(n * vec * 4), vb = new pc.VertexBuffer(dev, fmt(vec), n, { usage: pc.BUFFER_DYNAMIC, data }), mi = new pc.MeshInstance(mesh, m, root); mi.setInstancing(vb); mi.instancingCount = o.data ? n : 0; mi.castShadows = false; mi.receiveShadows = !o.far; mi.setParameter('pl_lod', lod); mi.setParameter('pl_near', o.near || OFF); if (o.cell) mi.setParameter('pl_cell', o.cell); mi.visible = !!o.data; const G = { mi, vb, data, n: 0, cap: n, vec, tris: mesh.primitive[0].count / 3 }; if (o.shadow) { mi.castShadows = true; G.shadow = true; everywhere(mi); } return G; };
    const near = models.map(m => inst(stand(m.hi), mat, 40, 3, [-2, -1, ...OFF], { near: NEAR.slice(0, 2) })), lom = models.map(m => stand(m.lo)), midG = lom.map((m, i) => inst(m, mat, 180, 3, [-2, -1, ...OFF], { near: MID.slice(0, 2) })), lowG = models.map((m, i) => inst(m.low ? stand(m.low) : lom[i], mat, 240, 3, [-2, -1, ...OFF])), cast = lom.map(m => inst(m, mat, 90, 3, [-2, -1, ...OFF], { shadow: 1 }));
    const quad = new Geo(), GX = 3; for (let j = 0; j <= GX; j++) for (let i = 0; i <= GX; i++) { quad.v([i / GX - .5, j / GX, 0], [0, 0, 1], i / GX, 1 - j / GX, 1, 0); if (i < GX && j < GX) { const a = j * (GX + 1) + i, b = a + GX + 1; quad.i.push(a, a + 1, b + 1, a, b + 1, b); } } /* a net, so that the far picture can have the same holes as the tree */ trees.forEach(t => { t.out = true; t.at = 0; });
    const farG = inst(quad.mesh(), far, trees.length, 2, [0, 0, 0, 0], { far: 1 }); // filled with those in view, see refresh
    // shrubs by kind, near ones only
    const kinds = [...new Set(shrubs.map(s => s.kind))], bushG = kinds.map(k => ({ ...inst(shrub(k).mesh(), mat, /shrub|rosemary|hedge/.test(k) ? 330 : 420, 3, [-2, -1, 40, 44]), list: shrubs.filter(s => s.kind === k), grid: new Map() })); for (const g of bushG) for (const b of g.list) { const k = floor(b.x / 16) + ',' + floor(b.z / 16); g.grid.has(k) ? g.grid.get(k).push(b) : g.grid.set(k, [b]); }
    // lawn tuft: two crossed cards; litter: a leaf folded along its midrib
    const tuft = new Geo(); for (const a of [0, 2.2]) { const c = cos(a) * .5, s = sin(a) * .5, n = [-s * 2, 0, c * 2], ox = -s * .34, oz = c * .34, k = tuft.v([-c - ox * .3, 0, -s - oz * .3], n, .03, .93, .82, 0); tuft.v([c - ox * .3, 0, s - oz * .3], n, .97, .93, .82, 0); tuft.v([c + ox, 1, s + oz], n, .97, .03, 1, 0); tuft.v([-c + ox, 1, -s + oz], n, .03, .03, 1, 0); tuft.i.push(k, k + 1, k + 2, k, k + 2, k + 3); }
    const dry = new Geo(); for (const [x, z, y] of [[-.08, .08, .022], [0, .09, .004], [0, -.09, .012], [-.08, -.08, .034], [.08, .08, .03], [.08, -.08, .018]]) dry.v([x, y, z], [x * 5, 1, 0], x / .16 * .96 + .5, z / .18 * .96 + .5, 1, 0); dry.i = [0, 1, 2, 0, 2, 3, 1, 4, 5, 1, 5, 2]; const cellP = n => { const [X, Y] = cellXY(CELL[n]); return [X / AW, Y / AH, 128 / AW, /litter/.test(n) ? 1 : 0]; };
    const tm = tuft.mesh(), dm = dry.mesh(), grassG = inst(tm, lawn, 14000, 1, [GR, .55, 0, 0], { cell: cellP('tuft') }), longG = inst(tm, lawn, 2200, 1, [GR, .3, 0, 0], { cell: cellP('tuftLong') }), clovG = inst(dm, lawn, 700, 1, [GR, .2, 0, 0], { cell: cellP('clover') }), litA = inst(dm, lawn, 3600, 1, [LR, .3, 0, 0], { cell: cellP('litterA') }), litB = inst(dm, lawn, 1800, 1, [LR, .3, 0, 0], { cell: cellP('litterB') });
    const all = [...near, ...midG, ...lowG, ...bushG, farG, grassG, longG, clovG, litA, litB]; for (const [L, k] of [[near, 70], [bushG, 66], [[grassG, longG, clovG, litA, litB], 64], [midG, 60], [lowG, 50], [[farG], 40]]) for (const g of L) g.mi.drawBucket = k; /* efficiency: leaves after all solid things (main.js, order), near ones first, so that what is hidden is never shaded */ layer.addMeshInstances(all.map(g => g.mi), true); layer.addShadowCasters(cast.map(g => g.mi)); for (const g of bushG) if (/hedge|shrub/.test(g.list[0].kind)) { g.mi.castShadows = true; everywhere(g.mi); layer.addShadowCasters([g.mi]); } City.app.root.addChild(root);
    const TG = new Map(); trees.forEach(t => { const k = floor(t.x / 16) + ',' + floor(t.z / 16); TG.has(k) ? TG.get(k).push(t) : TG.set(k, [t]); });
    S = { models, trees, farG, near, midG, lowG, cast, bushG, grassG, longG, clovG, litA, litB, LG, lawnY, edgeD, tiles: new Map(), litter: new Map(), isFwy, queue: [], cam: null, t: 0, dev, all, TG, nigh: [], outs: [], round: -1 };
    Plants.trees = trees; const set = (n, v) => dev.scope.resolve(n).setValue(v); if (window.Sky && Sky.sunDir) SUN = Sky.sunDir; set('pl_sun', SUN); set('pl_cam', [0, 0, 0]); set('pl_wind', [.2, .1, 0, 0]);
    Plants.stats = { ...plan.stats, near: models.map(m => m.hi.tris), mid: models.map(m => m.lo.tris), low: models.map(m => (m.low || m.lo).tris), bush: bushG.map((g, i) => kinds[i] + ' ' + g.tris + ' x' + g.list.length), ms: [tA - t0, ...plan.ms, performance.now() - tA].map(Math.round) }; plan = null;
  };
  // All light on plants that is not the sun itself, in one place; sky.js calls this once its own is ready. The crown lets plOpen of it through (baked, see growTree), and what has passed other
  // leaves is green: so the inside of a crown is dark green and never black. From below comes what the pavement throws back
  Plants.lit = chunks => {
    const probe = Light.DECL.includes('cityCrown('), AMB = corners => Light.MAP + Light.DECL + `
      uniform float pl_grey; // 1 under a closed sky by day: light comes from all sides and through the leaves, so the inside of a crown is not as dark as against the sun [ASSUMED, by eye]
      void addAmbient(vec3 worldNormal) {
        ltC = ${corners ? 'vCity' : 'skyCity(vPositionW, dVertexNormalW)'}; vec3 a; if (plLeaf > 0.5) { a = ${corners ? 'crownLight(vCrown, vHue, worldNormal) * 1.55' : probe ? 'cityCrown(vPositionW, worldNormal) * 1.55' : 'max(cityLightAt(vPositionW, worldNormal) * 1.6, lt_sky * mix(0.22, 0.54, 0.5 + 0.5 * worldNormal.y) + lt_sun * 0.030)'} * vec3(plOpen, pow(plOpen, 0.88), plOpen) * mix(0.70, 1.15, plOpen) * mix(1.0, 3.2 - 1.9 * plOpen, pl_grey); ltOpen = 0.6; ltBack = vec3(0.0); } else a = cityLightAt(vPositionW, worldNormal) * mix(0.35, 1.0, plOpen); ltOpen *= plOpen; ltBack *= plOpen;
        dDiffuseLight += processEnvironment(a); plShade = dDiffuseLight;
      }`, seep = SEEP(Light.MAP);
    for (const m of new Set(S.all.map(g => g.mi.material))) { const c = m.getShaderChunks(pc.SHADERLANGUAGE_GLSL); c.set('ambientPS', AMB(m.corners)); c.set('shadowPCF5PS', seep); m.update(); }
  };
  const GR = 26, LR = 30; // radii of streamed grass and litter

  Plants.materials = function (mats) { // soil for wells and beds
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d', { willReadFrequently: true }); seed(99); g.fillStyle = '#6a5a49'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 5200; i++) { const x = R() * 256, y = R() * 256, a = R() * 3.14, l = 1 + R() * 5, q = [[96, 80, 62], [70, 58, 46], [122, 104, 82], [48, 40, 32], [146, 130, 108]][floor(R() * 5)]; g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = rgb(q, .8 + R() * .4); g.globalAlpha = .75; g.fillRect(-l / 2, -1, l, 1 + R() * 1.6); g.restore(); }
    mats.walk_soil = new pc.StandardMaterial(); const m = mats.walk_soil; m.useMetalness = true; m.metalness = 0; m.gloss = .12; m.diffuseMap = Tex.tex(c); m.diffuseVertexColor = true; m.vertexColorGamma = true; m.depthBias = -1; m.slopeDepthBias = -1; m.update();
  };

  // ---------- streaming
  const RING = []; for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) RING.push([i, j]); RING.sort((a, b) => hypot(...a) - hypot(...b)); // nearest cells first, so a full buffer only loses distant plants
  const pack = (yaw, hh, tint, pic, rank) => (floor(yaw * 63.99) + floor(clamp(hh, 0, 1) * 63) * 64 + floor(clamp(tint, 0, 1) * 63) * 4096 + pic * 262144 + floor(clamp(rank, 0, .999) * 16) * 1048576);
  function grassTile(i, j) { // jittered points, each kept only if it lies on a lawn triangle; sorted so a prefix is an even thinning
    const l = S.LG.get(i + ',' + j), out = { n: [], l: [], c: [] }; if (!l) return out; seed(i * 733 + j * 1291 + 500000); const N = 31, st = 4 / N, near = [], a = floor((i * 4 + 2) / 16), b = floor((j * 4 + 2) / 16); for (let p = -1; p < 2; p++) for (let q = -1; q < 2; q++) for (const t of S.TG.get((a + p) + ',' + (b + q)) || []) if (abs(t.x - i * 4 - 2) < 4 && abs(t.z - j * 4 - 2) < 4) near.push(t);
    for (let p = 0; p < N; p++) for (let q = 0; q < N; q++) {
      const x = i * 4 + (p + R()) * st, z = j * 4 + (q + R()) * st, r1 = R(), r2 = R(), r3 = R(), rank = R(), y = S.lawnY(x, z); if (y === null) continue; const e = S.edgeD(x, z); if (e < .07) continue; const worn = noise2(x / 2.3 + 9, z / 2.3) * .65 + (z > 200 ? .05 : 0) + noise2(x / .8, z / .8 + 5) * .35, green = noise2(x / 5, z / 5 + 77); let foot = 9; for (const t of near) foot = min(foot, hypot(t.x - x, t.z - z)); if (foot < .3) continue; const wild = S.isFwy(x, z);
      if (worn > .68 && !wild && r1 < .75) continue; const tint = clamp(.16 + green * .3 + smooth(.52, .72, worn) * .5 + r3 * .22, 0, 1);
      if (wild ? r1 < .3 : (e < .3 && r1 < .5) || (foot < .75 && r1 < .6) || r1 < .008) { out.l.push([x, y - .012, z, pack(r2, (wild ? .75 : .42) + r3 * .35, tint + .1, floor(r1 * 997) % 4, rank), rank]); continue; }
      const clov = noise2(x / 1.7 + 31, z / 1.7 + 8); if (clov > .74 && r1 < .16) out.c.push([x, y + .012, z, pack(r2, .5 + r3 * .5, .1 + r3 * .2, floor(r1 * 997) % 4, rank), rank]); out.n.push([x, y - .012, z, pack(r2, .10 + r3 * .22 - smooth(.5, .7, worn) * .08, tint, floor(r1 * 997) % 4, rank), rank]);
    }
    for (const k in out) { out[k].sort((a, b) => a[4] - b[4]); const f = new Float32Array(out[k].length * 4); out[k].forEach((v, i) => { f[i * 4] = v[0]; f[i * 4 + 1] = v[1]; f[i * 4 + 2] = v[2]; f[i * 4 + 3] = v[3]; }); out[k] = f; } return out;
  }
  function litterOf(t) { // leaves under one tree: most of them blown against the kerb, the rest in the well and on the paving
    const L = LITTER[t.code]; if (!L) return null; seed(t.x * 97 + t.z * 31 + 90000); const n = L[0], a = []; const k = t.k, tx = k ? -k[1] : 0, tz = k ? k[0] : 0; for (let i = 0; i < n; i++) { const q = R(); let x, z; if (k && k[2] < 3.5 && q < .55) { const along = (R() + R() - 1) * 5, off = k[2] + .12 + R() * R() * .55; x = t.x + k[0] * off + tx * along; z = t.z + k[1] * off + tz * along; } else { const r = q < .75 ? sqrt(R()) * .6 + .15 : pow(R(), .6) * 3.6, g = R() * 6.28; x = t.x + cos(g) * r; z = t.z + sin(g) * r; } const y0 = S.lawnY(x, z), y = y0 === null ? City.ground(x, z) + .012 : y0 + .035; a.push(x, y, z, pack(R(), R() * .8, R(), L[1] + floor(R() * (L[2] - L[1] + 1)), R())); } return new Float32Array(a);
  }
  // a tree changes over to its picture (out) or back. at: 0, or the code of the running change (see SWAPS)
  const swap = (t, out, at) => { t.out = out; t.at = at; };
  const pushFar = t => {
    const g = S.farG, m = S.models[t.m], o = g.n++ * 8, D = g.data;
    D[o] = t.x; D[o + 1] = t.y; D[o + 2] = t.z; D[o + 3] = m.far * t.sy;
    D[o + 4] = (t.r > .5 ? 1 : -1) * t.sx / t.sy; D[o + 5] = tintOf(t); D[o + 6] = warmOf(t); D[o + 7] = t.m + 32 * t.at;
  };
  const push = (g, t) => { if (g.n >= g.cap) return; const o = g.n++ * 12, D = g.data; D[o] = t.x; D[o + 1] = t.y; D[o + 2] = t.z; D[o + 3] = t.yaw + 8 * (t.at || 0); D[o + 4] = t.sx; D[o + 5] = t.sy; D[o + 6] = tintOf(t); D[o + 7] = warmOf(t); const e = t.e; if (e) { D[o + 8] = e[0]; D[o + 9] = e[1]; D[o + 10] = e[2]; D[o + 11] = e[3]; } };
  const bulk = (g, a, n = a.length) => { n = min(n, (g.cap - g.n) * 4) & ~3; if (n > 0) { g.data.set(n === a.length ? a : a.subarray(0, n), g.n * 4); g.n += n / 4; } };
  const nearer = (a, b) => a.q - b.q;
  const flush = g => { if (!g.n && !g.mi.visible) return; g.mi.instancingCount = g.n; g.mi.visible = g.n > 0; if (g.n) g.vb.unlock(0, g.n * g.vec * 16); }; // only the part in use is sent
  function refresh(c, f, hx, tan, part) { // part 1: trees and shrubs, part 2: grass and litter // c camera, f heading, tan half-width of the view
    const cx = c.x, cz = c.z, ang = Math.atan(tan), sn = sin(ang), cs = cos(ang), see = (x, z, r) => { const dx = x - cx, dz = z - cz, a = dx * f[0] + dz * f[1], b = abs(dx * hx[0] + dz * hx[1]); return b * cs - a * sn < r; }; // inside the wedge of view, widened by r
    if (part & 1) { for (const g of S.bushG) g.n = 0; const sx = SUN[0] / SUN[1], sz = SUN[2] / SUN[1]; // how far a shadow reaches for each metre of height
    // efficiency: nearest trees first, so that a crown hides those behind it before they are shaded
    const N = S.nigh; N.length = 0; const tick = swapTick(), jump = !S.last || hypot(cx - S.last[0], cz - S.last[1]) > 30; S.last = [cx, cz]; S.pending = false; S.outs.length = 0;
    for (const t of S.trees) {
      const dx = t.x - cx, dz = t.z - cz, off = dx > 138 || dx < -138 || dz > 138 || dz < -138, q = t.q = off ? 1e9 : dx * dx + dz * dz, out = q > (t.out ? FAR[0] : FAR[1]) ** 2;
      if (out !== t.out) swap(t, out, jump || off ? 0 : 1 + tick + (out ? 0 : SWAP[1])); else if (t.at && (jump || (tick - (t.at - 1) % SWAP[1] + SWAP[1]) % SWAP[1] > SWAP[0] * .6)) swap(t, out, 0);
      if (t.at) S.pending = true; if (!off) N.push(t);
      if ((t.out || t.at) && see(t.x, t.z, S.models[t.m].r * t.sx + 5)) S.outs.push(t); // pictures: only of trees in view
    } N.sort(nearer);
    for (const t of N) {
      const q = t.q, r = S.models[t.m].r * t.sx + 3; let k = 0; // 1: in the wedge of view, 2: its shadow may be
      if ((!t.out || t.at) && see(t.x, t.z, r + 2)) k = 1;
      if (q < 10000) { let on = see(t.x, t.z, r + 2); for (let n = 1; n < 4 && !on; n++) on = see(t.x - sx * t.h * n / 3, t.z - sz * t.h * n / 3, r + 2); if (on) k |= 2; }
      t.may = k;
    }
    S.sorted = true;
    { const bx = floor(cx / 16), bz = floor(cz / 16); for (const [i, j] of RING) { const x = (bx + i) * 16 + 8, z = (bz + j) * 16 + 8; if (!see(x, z, 14)) continue; const k = (bx + i) + ',' + (bz + j); for (const g of S.bushG) { const l = g.grid.get(k); if (l) for (const b of l) { const dx = b.x - cx, dz = b.z - cz; if (dx * dx + dz * dz < 2800 && see(b.x, b.z, 2.5)) push(g, b); } } } }
    for (const g of S.bushG) flush(g); }
    if (!(part & 2)) return;
    const G = [S.grassG, S.longG, S.clovG, S.litA, S.litB]; for (const g of G) g.n = 0; let made = 0; S.queue.length = 0; const i0 = floor((cx - GR) / 4), i1 = floor((cx + GR) / 4), j0 = floor((cz - GR) / 4), j1 = floor((cz + GR) / 4), T = [];
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const k = i + ',' + j; if (!S.LG.has(k)) continue; const x = i * 4 + 2, z = j * 4 + 2, q = hypot(x - cx, z - cz); if (q < GR + 2 && see(x, z, 4)) T.push([q, k, i, j]); } T.sort((a, b) => a[0] - b[0]);
    for (const [q, k, i, j] of T) { let t = S.tiles.get(k); if (!t) { if (made++ >= S.budget) { S.queue.push([k, i, j]); continue; } S.tiles.set(k, t = grassTile(i, j)); } const lim = clamp((1 - max(0, q - 3) / GR) / .55, 0, 1), dens = min(lim, pow(8 / max(8, q - 1), 1.7)); bulk(S.grassG, t.n, floor(t.n.length / 4 * dens) * 4); bulk(S.longG, t.l, q < 14 ? t.l.length : floor(t.l.length / 4 * .6) * 4); bulk(S.clovG, t.c); }
    if (S.tiles.size > 500) for (const k of S.tiles.keys()) { const [i, j] = k.split(',').map(Number); if (hypot(i * 4 - cx, j * 4 - cz) > 60) S.tiles.delete(k); }
    const a = floor(cx / 16), b = floor(cz / 16); for (let p = -2; p <= 2; p++) for (let q = -2; q <= 2; q++) for (const t of S.TG.get((a + p) + ',' + (b + q)) || []) { if (hypot(t.x - cx, t.z - cz) > LR + 2 || !see(t.x, t.z, 5)) continue; let l = S.litter.get(t); if (l === undefined) { l = litterOf(t); S.litter.set(t, l); } if (l) bulk(LITTER[t.code][3] === 'A' ? S.litA : S.litB, l); }
    for (const g of G) flush(g);
  }
  // Of the trees near by only those are sent that no house hides, and of the shadows only those that fall on the shadow map and on something one can see. Asked for every picture (main.js, once the
  // camera and the shadow box stand), sent only when the answer has changed
  Plants.pick = () => {
    if (!S) return;
    const E = City.seen, N = S.nigh; let news = S.sorted; S.sorted = false;
    if (news || E && E.round !== S.round) { // four out of five of the far pictures stand behind houses
      let sent = false; if (E) S.round = E.round;
      for (const t of S.outs) { const on = !E || !E.hidden(t.x, t.z, S.models[t.m].r * t.sx + 1, t.y + t.h + 1); if (on !== t.far) { t.far = on; sent = true; } }
      if (news || sent) { S.farG.n = 0; for (const t of S.outs) if (t.far) pushFar(t); flush(S.farG); }
    }
    for (const t of N) {
      let k = t.may;
      if (k && E) {
        const r = S.models[t.m].r * t.sx + 1, top = t.y + t.h + 1;
        if (k & 1 && E.hidden(t.x, t.z, r, top)) k &= 2;
        if (k & 2 && (typeof Sky !== 'undefined' && Sky.flat || !E.shades(t.x, t.y, t.z, r, t.h + 1))) k &= 1;
      }
      if (k !== t.on) { t.on = k; news = true; }
    }
    if (!news) return;
    const lists = S.lists || (S.lists = [S.near, S.midG, S.lowG, S.cast]); for (const L of lists) for (const g of L) g.n = 0;
    // The kind whose nearest tree is nearest goes first: then its crown hides the others before they are shaded, not only those of its own kind
    let n0 = 88, n1 = 63, n2 = 50;
    for (const t of N) {
      if (t.on & 1) {
        const k = t.q < NEAR[2] * NEAR[2] ? 0 : t.q < MID[2] * MID[2] ? 1 : 2, g = lists[k][t.m];
        if (!g.n) { const b = k === 0 ? n0 : k === 1 ? n1 : n2; if (g.mi.drawBucket !== b) g.mi.drawBucket = b; if (k === 0) { if (n0 > 71) n0--; } else if (k === 1) { if (n1 > 52) n1--; } else if (n2 > 41) n2--; }
        push(g, t);
      }
      if (t.on & 2) push(S.cast[t.m], t);
    }
    for (const L of lists) for (const g of L) flush(g);
  };
  const windV = [0, 0, 0, 0], camV = [0, 0, 0], fwd2 = [0, 0], right2 = [0, 0], cam4 = [0, 0, 0, 0]; let first = true, plWind = null, plCam = null;
  Plants.update = function (dt, c, P) {
    if (!S) return; if (first) { first = false; S.budget = 999; plWind = S.dev.scope.resolve('pl_wind'); plCam = S.dev.scope.resolve('pl_cam'); const yes = City.app.root.findByName('yes'); if (yes) for (const mi of yes.render.meshInstances) if (mi.material === City.mats.leaf) { mi.visible = false; mi.castShadows = false; } } // the shadow markers have done their work
    S.t += dt; const w = 1 + .5 * sin(S.t * .21) * sin(S.t * .083 + 1); windV[0] = .20 * w; windV[1] = .13 * w; windV[2] = 0; windV[3] = S.t % 6283.185; camV[0] = c.x; camV[1] = c.y; camV[2] = c.z; plWind.setValue(windV); plCam.setValue(camV);
    const cam = City.app.systems.camera.cameras[0]; if (!cam) return; const v = cam.entity.forward, l = hypot(v.x, v.z) || 1, fx = v.x / l, fz = v.z / l, o = S.cam; const first2 = !o; let filled = false; if (S.queue.length) { { const q = S.queue.shift(); if (!S.tiles.has(q[0])) S.tiles.set(q[0], grassTile(q[1], q[2])); } filled = !S.queue.length; }
    const move = !o || hypot(c.x - o[0], c.z - o[1]) > 1.2 || fx * o[2] + fz * o[3] < .9965, late = S.pending && S.t - S.done > .7, part = first2 ? 3 : (move || late ? 1 : 0) | (filled || S.half ? 2 : 0); if (!part) return; S.half = move && part === 1;
    const t = performance.now(), asp = cam.aspectRatio, tan = Math.tan(cam.fov * PI / 360) * asp * 1.12 + .12; fwd2[0] = fx; fwd2[1] = fz; right2[0] = -fz; right2[1] = fx; refresh(c, fwd2, right2, tan, part); if (part & 1) S.done = S.t; S.budget = 0; if (move) { cam4[0] = c.x; cam4[1] = c.z; cam4[2] = fx; cam4[3] = fz; S.cam = cam4; } let tri = 0, dr = 0; for (const g of S.all) if (g.mi.visible) { dr++; tri += g.tris * g.mi.instancingCount; } let sh = 0, sd = 0; for (const g of S.cast) if (g.n) { sd++; sh += g.tris * g.n; } const st = Plants.stats; st.draws = dr; st.tris = tri; st.shadowDraws = sd; st.shadowTris = sh; st.refreshMs = performance.now() - t; st.tufts = S.grassG.n; st.litter = S.litA.n + S.litB.n;
  };
  Plants.recam = () => { S.cam = null; S.budget = 999; }; // for tests: refresh at once wherever the camera is
};
PLANTS();
