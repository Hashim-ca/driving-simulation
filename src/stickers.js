// Stickers on the player's car: one picture, one draw.
//   Stickers.on(body, shell)   body: the entity they ride on, shell: the painted mesh. Each sticker is a small net of points thrown at the paint, so it follows every curve
const Stickers = {}; if (typeof window !== 'undefined') window.Stickers = Stickers;
{
  const W = 1024, H = 512, WHITE = '#f6f4ee', INK = '#14161a', RED = '#e5262b';
  // where: [centre], towards the car, its right hand as you read, width, height, tilt in degrees, piece of the picture
  const SET = [
    { p: [-.55, .628, 3], d: [0, 0, -1], r: [1, 0, 0], w: .47, h: .141, tilt: 1.6, c: [0, 0, 1024, 307] },
    ...[-1, 1].map(s => ({ p: [s * 3, .305, -.22], d: [-s, 0, 0], r: [0, 0, -s], w: .52, h: .118, tilt: 0, c: [213, 315, 800, 197] })),
  ];
  function paint() {
    const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), F = (s, w = '') => `${w} ${s}px Poster,"League Gothic",Impact,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    const box = (x, y, w, h, r, f) => { g.fillStyle = f; g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.fill(); };
    const fit = (s, x, y, w, h, f) => { g.save(); g.font = F(200); g.textAlign = 'left'; g.textBaseline = 'alphabetic'; const m = g.measureText(s), k = Math.min(1.25, w / (m.actualBoundingBoxLeft + m.actualBoundingBoxRight) / (h / (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent))), q = h / (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent); g.fillStyle = f; const L = m.actualBoundingBoxLeft + m.actualBoundingBoxRight; g.translate(x + (w - L * q * k) / 2, y + h); g.scale(q * k, q); g.fillText(s, m.actualBoundingBoxLeft, -m.actualBoundingBoxDescent); g.restore(); };
    box(4, 4, W - 8, 299, 26, WHITE); // the bumper sticker: a heart that is taken, for now
    fit('SINGLE UNTIL', 40, 34, 944, 112, INK); box(22, 164, W - 44, 121, 14, RED); fit('SERIES B', 190, 180, 644, 90, WHITE);
    for (const x of [106, 918]) { g.fillStyle = WHITE; g.save(); g.translate(x, 226); g.scale(1.75, 1.75); g.beginPath(); g.moveTo(0, 20); g.bezierCurveTo(-34, -4, -20, -30, 0, -13); g.bezierCurveTo(20, -30, 34, -4, 0, 20); g.fill(); g.restore(); }
    box(217, 319, 792, 189, 22, '#f2b71f'); fit('HONK IF YOU’RE HIRING', 246, 352, 734, 124, INK);
    return c;
  }
  Stickers.on = (body, shell, std) => {
    const V = [], I = []; shell.getPositions(V); shell.getIndices(I); const B = new City.Buf(), hits = []; let lost = 0;
    for (const s of SET) {
      const a = s.d[0] ? 0 : 2, u = a ? 0 : 2, t = s.tilt * Math.PI / 180, C = Math.cos(t), S = Math.sin(t), sx = Math.max(2, Math.round(s.w / .04)), sy = Math.max(2, Math.round(s.h / .03)), R = Math.hypot(s.w, s.h) / 2 + .01, G = [], T = [];
      for (let i = 0; i < I.length; i += 3) { const q = [I[i] * 3, I[i + 1] * 3, I[i + 2] * 3], lo = k => Math.min(V[q[0] + k], V[q[1] + k], V[q[2] + k]), hi = k => Math.max(V[q[0] + k], V[q[1] + k], V[q[2] + k]); if (lo(u) < s.p[u] + R && hi(u) > s.p[u] - R && lo(1) < s.p[1] + R && hi(1) > s.p[1] - R && (s.d[a] < 0 ? hi(a) > 0 : lo(a) < 0)) T.push(q); }
      for (let j = 0; j <= sy; j++) for (let i = 0; i <= sx; i++) { const x = (i / sx - .5) * s.w, y = (j / sy - .5) * s.h, X = s.p[u] + s.r[u] * (x * C - y * S), Y = s.p[1] + x * S + y * C; let best = null, n = null;
        for (const q of T) { const A = [V[q[0] + u], V[q[0] + 1], V[q[0] + a]], b = [V[q[1] + u], V[q[1] + 1], V[q[1] + a]], c = [V[q[2] + u], V[q[2] + 1], V[q[2] + a]], D = (b[0] - A[0]) * (c[1] - A[1]) - (c[0] - A[0]) * (b[1] - A[1]); if (Math.abs(D) < 1e-12) continue; const e = ((X - A[0]) * (c[1] - A[1]) - (c[0] - A[0]) * (Y - A[1])) / D, f = ((b[0] - A[0]) * (Y - A[1]) - (X - A[0]) * (b[1] - A[1])) / D; if (e < -1e-4 || f < -1e-4 || e + f > 1.0001) continue; const z = A[2] + (b[2] - A[2]) * e + (c[2] - A[2]) * f; if (best === null || (z - best) * s.d[a] < 0) best = z; }
        if (best === null) lost++; const P = [0, Y, 0]; P[u] = X; P[a] = best === null ? NaN : best; G.push(P); }
      hits.push(G[(sx + 1) * (sy >> 1) + (sx >> 1)].map(v => +v.toFixed(3)));
      const at = (i, j) => G[Math.max(0, Math.min(sy, j)) * (sx + 1) + Math.max(0, Math.min(sx, i))], N = G.map((_, o) => { const i = o % (sx + 1), j = (o / (sx + 1)) | 0, p = at(i - 1, j), q = at(i + 1, j), r = at(i, j - 1), v = at(i, j + 1), e = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], f = [v[0] - r[0], v[1] - r[1], v[2] - r[2]], m = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], l = Math.hypot(m[0], m[1], m[2]) || 1; return m.map(k => k / l); });
      const o = G.map((p, k) => { const i = k % (sx + 1), j = (k / (sx + 1)) | 0; return B.v(p[0] + N[k][0] * .003, p[1] + N[k][1] * .003, p[2] + N[k][2] * .003, ...N[k], (s.c[0] + s.c[2] * i / sx) / W, 1 - (s.c[1] + s.c[3] * (1 - j / sy)) / H, [255, 255, 255]); });
      for (let j = 0; j < sy; j++) for (let i = 0; i < sx; i++) { const k = j * (sx + 1) + i; if ([k, k + 1, k + sx + 1, k + sx + 2].some(q => G[q].some(v => v !== v))) continue; B.i.push(o[k], o[k + 1], o[k + sx + 2], o[k], o[k + sx + 2], o[k + sx + 1]); }
    }
    const m = std(m => { m.diffuseMap = Tex.tex(paint(), null, { clamp: 1, name: 'stickers' }); m.gloss = .55; m.alphaTest = .5; m.opacityMap = m.diffuseMap; m.opacityMapChannel = 'a'; m.depthBias = -2; m.slopeDepthBias = -2; });
    const e = new pc.Entity('stickers'); e.addComponent('render', { meshInstances: [City.meshFrom(B, m)], castShadows: false }); body.addChild(e); City.freeBuf(B); Stickers.info = { hits, lost }; return e;
  };
}
