// Offices of technology companies (data: tech_list.js). As on the real streets there is hardly ever a sign for them: one tenant has its name in small letters on the glass of the
// door or on a plate beside it, several share a directory plate with suite numbers and an entry phone. A large outdoor sign appears only where a photo shows one.
// Companies and addresses are real; plates and lettering are the game's own, never a logo. One texture and one mesh for the lot.
// The companies also join City.shops, so that riders ask to be taken there.
window.Tech = {};
{
  const W = 1024, PX = 256, MAIN = { '2nd': [276, 0], '3rd': [0, 0], '4th': [-277, 0], 'Colin P Kelly': [380, 0], Bryant: [-256, 1], Brannan: [-63, 1], Townsend: [129, 1], King: [250, 1] };
  const PLATE = [['#23272a', '#f1eee6', '#a9adad'], ['#c9cbc8', '#1b1e20', '#5b6062'], ['#f3f1ea', '#1d2124', '#73787a'], ['#3a332c', '#efe3cf', '#b5a58c']]; // black, brushed steel, white, bronze: ground, name, suite
  const FACES = ['hg', 'jo', 'hg', 'fr', 'an', 'dm']; // typefaces of type.js

  // the wall of building i on the street of its address: the middle of the best edge and the way it faces
  Tech.wall = (d, i, st) => {
    const near = { 'B135King': [-47, 227, 1], 'B072South Park': [264, -188], B192Brannan: [-93.8, -49.6] }[d.bid[i] + st]; // where the way in is, if the address doesn't say it: a block with many fronts (1 = no door in the model), a corner house entered from the other street
    const E = d.b[i][8].map(e => [e[0] / 100, e[1] / 100, e[2] / 100, e[3] / 100, e[4]]), inside = (x, z) => { let c = false; for (const e of E) if ((e[1] > z) !== (e[3] > z) && x < (e[2] - e[0]) * (z - e[1]) / (e[3] - e[1]) + e[0]) c = !c; return c; };
    const lane = MAIN[st] ? null : d.names.filter(n => n[0].replace(/ (St|Pl|Way|Ave)$/, '') === st).flatMap(n => n[1]); let best = null;
    for (const e of E) {
      const L = Math.hypot(e[2] - e[0], e[3] - e[1]); if (L < 2.4) continue; const x = (e[0] + e[2]) / 2, z = (e[1] + e[3]) / 2; let nx = -(e[3] - e[1]) / L, nz = (e[2] - e[0]) / L, s = Math.min(L, 24) * .1 + (e[4] === 2 ? 7 : 0); if (inside(x + nx * .3, z + nz * .3)) { nx = -nx; nz = -nz; }
      if (MAIN[st]) { const [v, a] = MAIN[st], q = v - (a ? z : x), n = a ? nz : nx; if (q * n > 0 && Math.abs(n) > .7) s += Math.abs(q) < 40 ? 20 : 4; }
      else if (lane) { let m = 1e9, a = 0; for (const P of lane) for (let k = 0; k + 3 < P.length; k += 2) { const ax = P[k] / 100, az = P[k + 1] / 100, bx = P[k + 2] / 100 - ax, bz = P[k + 3] / 100 - az, t = Math.max(0, Math.min(1, ((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz || 1))), X = ax + bx * t - x, Z = az + bz * t - z, D = Math.hypot(X, Z) || 1; if (D < m) { m = D; a = (X * nx + Z * nz) / D; } } if (m < 45 && a > .6) s += 26 - m * .4; }
      if (near) s -= Math.hypot(near[0] - x, near[1] - z) * 2;
      if (!best || s > best.s) best = { s, e, L, nx, nz, x, z, near };
    }
    return best;
  };

  Tech.build = function* (d, kit) {
    if (!window.TECH) return; const B = new City.Buf(), cv = document.createElement('canvas'), g = cv.getContext('2d', { willReadFrequently: true }), WHITE = [255, 255, 255]; cv.width = W; cv.height = 2048;
    // ---------- one picture: cells packed in rows, see-through where nothing is drawn
    let cx = 0, cy = 0, rowH = 0; const cell = (w, h) => { if (cx + w > W) { cx = 0; cy += rowH; rowH = 0; } const r = [cx, cy, w, h]; cx += w; rowH = Math.max(rowH, h); return cy + h <= cv.height ? r : null; }, uv = ([x, y, w, h]) => [(x + .5) / W, 1 - (y + h - .5) / cv.height, (x + w - .5) / W, 1 - (y + .5) / cv.height];
    // one line of lettering: capitals cap high, baseline y, at most w wide, at 0 left or .5 centred
    const put = (f, cap, t, x, y, w, at = 0) => { if (window.Type && Type.line) { Type.line(g, f, cap, t, x, y, { w, al: at, min: .86 }); return; } let px = cap * 1.4; do g.font = `600 ${px--}px "Helvetica Neue",Overpass,Arial,sans-serif`; while (g.measureText(t).width > w && px > 8); g.textAlign = at ? 'center' : 'left'; g.textBaseline = 'alphabetic'; g.fillText(t, x, y); };
    const sheet = (c, bg, k) => { g.fillStyle = bg; g.fillRect(...c); const q = g.createLinearGradient(c[0], c[1], c[0] + c[2], c[1] + c[3]); q.addColorStop(0, 'rgba(255,255,255,.16)'); q.addColorStop(.45, 'rgba(255,255,255,0)'); q.addColorStop(1, 'rgba(0,0,0,.16)'); g.fillStyle = q; g.fillRect(...c); if (k === 1) for (let y = 0; y < c[3]; y += 2) { g.fillStyle = `rgba(${y % 4 ? '255,255,255' : '40,44,46'},.05)`; g.fillRect(c[0], c[1] + y, c[2], 1); } g.fillStyle = 'rgba(20,22,24,.5)'; for (const [a, b] of [[5, 5], [c[2] - 8, 5], [5, c[3] - 8], [c[2] - 8, c[3] - 8]]) g.fillRect(c[0] + a, c[1] + b, 3, 3); };
    g.clearRect(0, 0, W, cv.height); const LIST = TECH.map((q, k) => ({ q, k, i: d.bid.indexOf(q[0]) })).filter(o => o.i >= 0), solid = cell(8, 8), phone = cell(40, 80), glassy = o => o.q[6] && !o.q[6][7]; g.fillStyle = '#ffffff'; g.fillRect(...solid);
    { const [x, y, w, h] = phone; sheet(phone, '#b4b7b6', 1); g.fillStyle = '#15181a'; g.fillRect(x + 7, y + 7, 26, 15); g.fillStyle = '#4f86a8'; g.fillRect(x + 9, y + 9, 22, 11); g.fillStyle = '#2b2f31'; for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) g.fillRect(x + 8 + c * 9, y + 28 + r * 9, 6, 6); for (let r = 0; r < 3; r++) g.fillRect(x + 10, y + h - 13 + r * 3, 20, 1); }
    // a name that shops.js already shows on this building doesn't come twice
    const shown = (o, n) => City.shops.some(s => s.name === n && s.kind !== 'tech' && Math.hypot(s.x - o.w.x, s.z - o.w.z) < 60), steel = [96, 100, 104], T = Tech.list = []; let lost = 0;
    for (const o of LIST) { o.w = Tech.wall(d, o.i, o.q[1]); o.rows = o.q[3].filter(r => !shown(o, r[1]) || o.q[3].length > 3); }
    const dirs = LIST.filter(o => o.rows.length > 1).sort((a, b) => b.rows.length - a.rows.length); for (const o of dirs) o.cell = cell(204, 46 + o.rows.length * 23 + 9); cx = 0; cy += rowH; rowH = 0;
    for (const o of LIST) if (o.rows.length === 1) o.cell = cell(256, 64); for (const o of LIST) if (o.q[5]) o.big = o.q[5][0] === 'over' ? cell(256, 64) : cell(512, o.q[5][0] === 'banner' ? 76 : 96);
    // Where the list has a door the house may have been built anew since, with a wall there, or its door nearer: a name lies before whatever stands there now. How far out, and what it is on
    const outer = (T, x, z, nx, nz, u, y0, y1, o) => Buildings.ahead(T, x, z, nx, nz, -u, u, y0, y1, o - .01, .4) || [o, 2, false];
    for (const o of LIST) {
      yield; const { q, k, w } = o, [id, st, no, , first, , D] = q; if (!w) continue; const { nx, nz } = w, tx = nz, tz = -nx; // t points right for someone looking at the wall
      let door; if (D) door = { x: D[0], z: D[1], dep: D[2], half: D[3], px: D[4], pz: D[5], po: D[6], wall: D[7] };
      else { let m = null; for (let j = 0; j <= 24; j++) { const t = 1.1 + (w.L - 2.2) * j / 24, s = Math.sign((w.e[2] - w.e[0]) * tx + (w.e[3] - w.e[1]) * tz), x = w.x + tx * s * (t - w.L / 2), z = w.z + tz * s * (t - w.L / 2); let v = -Math.abs(j - 12) * .03; for (const p of City.shops) if (Math.hypot(p.x - x, p.z - z) < (p.w || 4) / 2 + 1) v -= 2; if (!m || v > m.v) m = { v, x, z }; } door = { x: m.x, z: m.z, dep: .02, half: .7, px: m.x + tx * 1.3, pz: m.z + tz * 1.3, po: .02, wall: 1 }; }
      const at = (x, z, u, y, a) => [x + tx * u + nx * a, y, z + tz * u + nz * a], pave = (x, z) => City.h(x + nx * .8, z + nz * .8) + .15, face = (x, z, u0, u1, y0, y1, a, c) => B.quad(at(x, z, u0, y0, a), at(x, z, u1, y0, a), at(x, z, u1, y1, a), at(x, z, u0, y1, a), WHITE, uv(c), WHITE, [nx, 0, nz]);
      const rim = (x, z, u0, u1, y0, y1, a0, a1, col) => { const S = uv(solid), Q = (p, q, r, s, n) => B.quad(p, q, r, s, col, S, col, n); Q(at(x, z, u0, y0, a0), at(x, z, u0, y0, a1), at(x, z, u0, y1, a1), at(x, z, u0, y1, a0), [-tx, 0, -tz]); Q(at(x, z, u1, y0, a1), at(x, z, u1, y0, a0), at(x, z, u1, y1, a0), at(x, z, u1, y1, a1), [tx, 0, tz]); Q(at(x, z, u0, y1, a1), at(x, z, u1, y1, a1), at(x, z, u1, y1, a0), at(x, z, u0, y1, a0), [0, 1, 0]); Q(at(x, z, u0, y0, a0), at(x, z, u1, y0, a0), at(x, z, u1, y0, a1), at(x, z, u0, y0, a1), [0, -1, 0]); };
      const gd = pave(door.x, door.z), gp = pave(door.px, door.pz), P = o.rows.length ? PLATE[(k * 5) % 4] : null, c = o.cell; if (o.rows.length && !c) lost++;
      if (o.rows.length && c) Buildings.late([[door.x, door.z], [door.px, door.pz]], (...T) => { if (o.rows.length > 1) { // directory: address on top, then suite and name
        sheet(c, P[0], (k * 5) % 4); g.fillStyle = P[1]; put('hg', 17, `${no} ${st}`, c[0] + 13, c[1] + 31, 178); g.fillStyle = P[2]; g.fillRect(c[0] + 13, c[1] + 39, 178, 1.5); const tab = o.rows.some(r => r[0]) ? 42 : 0;
        o.rows.forEach(([u, n], j) => { const y = c[1] + 62 + j * 23; if (u) { g.fillStyle = P[2]; put('hg', 10.5, u, c[0] + 13, y, 38); } g.fillStyle = P[1]; put('hg', 13.5, n, c[0] + 13 + tab, y, 178 - tab); });
        const w2 = .8 / 2, h = .8 * c[3] / 204, y1 = Math.max(gp + 1.98, gp + .7 + h); if (door.wall) { door.po = outer(T[1], door.px, door.pz, nx, nz, w2, y1 - h, y1, door.po)[0]; face(door.px, door.pz, -w2, w2, y1 - h, y1, door.po + .025, c); rim(door.px, door.pz, -w2, w2, y1 - h, y1, door.po - .02, door.po + .025, steel); const s = (door.px - door.x) * tx + (door.pz - door.z) * tz > 0 ? -1 : 1, u = s * (w2 + .02), v = u + s * .125, X = [Math.min(u, v), Math.max(u, v)]; face(door.px, door.pz, ...X, gp + 1.2, gp + 1.45, door.po + .04, phone); rim(door.px, door.pz, ...X, gp + 1.2, gp + 1.45, door.po - .02, door.po + .04, steel); }
        else { const s = Math.min(1, door.half * 1.8 / .8); face(door.x, door.z, -w2 * s, w2 * s, gd + 1.9 - h * s, gd + 1.9, door.dep + .02, c); } // no wall beside the door: the sheet hangs behind its glass
      } else { // one office: letters on the door glass, or a small plate
        const n = o.rows[0][1], F = FACES[(k * 7) % FACES.length], w2 = Math.min(.5, door.half * .84), [dep, what] = outer(T[0], door.x, door.z, nx, nz, w2, gd + 1.5 - w2 / 4, gd + 1.5 + w2 / 4, door.dep), glass = (!door.wall || (door.dep < door.po - .1 && k % 3)) && (what === 2 || dep < door.dep + .1); // a wall takes no letters of film
        if (glass) { g.fillStyle = '#f4f3ee'; put(F, 33, n, c[0] + 128, c[1] + 46, 246, .5); face(door.x, door.z, -w2, w2, gd + 1.5 - w2 / 4, gd + 1.5 + w2 / 4, dep + .025, c); }
        else { sheet(c, P[0], (k * 5) % 4); g.fillStyle = P[1]; put(F, 23, n, c[0] + 128, c[1] + 35, 226, .5); g.fillStyle = P[2]; let au = 0; if (what !== 2) for (let j = 0; j < 29; j++) { const s = (j % 2 ? 1 : -1) * Math.ceil(j / 2) * .15, [, on, flat] = outer(T[1], door.px + tx * s, door.pz + tz * s, nx, nz, .34, gp + 1.47, gp + 1.65, door.po); if (on === 1 && flat) { au = s; break; } } door.px += tx * au; door.pz += tz * au; /* on the wall beside the door, not on a shutter or half over a frame */ const t = `${no} ${st}${o.rows[0][0] ? '  ·  ' + (/^FL/.test(o.rows[0][0]) ? o.rows[0][0] : 'Suite ' + o.rows[0][0]) : ''}`; put('hg', 9.5, t, c[0] + 128, c[1] + 54, 220, .5); door.po = outer(T[1], door.px, door.pz, nx, nz, .32, gp + 1.48, gp + 1.64, door.po)[0]; face(door.px, door.pz, -.32, .32, gp + 1.48, gp + 1.64, door.po + .02, c); rim(door.px, door.pz, -.32, .32, gp + 1.48, gp + 1.64, door.po - .02, door.po + .02, steel); }
      } Tech.stats.tris = B.i.length / 3; });
      if (o.big) { // a real outdoor sign. All three SOURCED from street photos, dates in out_tech.json; the lettering is ordinary, the companies' own marks are left out
        const [kind, n, sx, sz, sy] = q[5], c = o.big, g0 = (x, z) => City.h(x, z) + .15;
        if (kind === 'over') { g.fillStyle = '#f6f6f3'; put('hg', 44, n, c[0] + 128, c[1] + 48, 250, .5); const y = pave(sx, sz) + sy, O = (sx - w.x) * nx + (sz - w.z) * nz, X = sx - nx * O, Z = sz - nz * O; face(X, Z, -1.1, 1.1, y - .275, y + .275, Math.max(.09, O + .05), c); }
        else {
          const col = kind === 'banner' ? ['#e4702a', '#ffffff'] : ['#eceae4', '#d9562b']; g.fillStyle = col[0]; g.fillRect(...c); g.fillStyle = col[1]; put('hg', 38, kind === 'banner' ? n.toUpperCase() : n.toLowerCase(), c[0] + 256, c[1] + c[3] / 2 + 18, 420, .5);
          // blade at x, z on the wall, standing out along (bx, bz): from y0 up H metres, W wide, T thick. up: read from the bottom up
          const blade = (x, z, bx, bz, y0, H, Wd, Th, off, up) => { const U = uv(c), ax = bz, az = -bx, S = uv(solid), edge = kit.H(col[0]).map(v => v * .8), at = (o, y, s) => [x + bx * o + ax * s, y, z + bz * o + az * s];
            for (const f of [1, -1]) { const nn = [ax * f, 0, az * f], R = nn[2] * bx - nn[0] * bz, o = s => off + (R > 0 ? s : 1 - s) * Wd, tex = (s, t) => up ? [U[0] + (U[2] - U[0]) * t, s ? U[1] : U[3]] : [U[2] - (U[2] - U[0]) * t, s ? U[3] : U[1]], v = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([s, t]) => B.v(...at(o(s), y0 + H * t, Th / 2 * f), ...nn, ...tex(s, t), WHITE)); B.i.push(v[0], v[1], v[2], v[0], v[2], v[3]); }
            const h = Th / 2, a = off, b = off + Wd, y1 = y0 + H, both = (p, q, r, s, m, c) => { B.quad(p, q, r, s, c, S, c, m); B.quad(s, r, q, p, c, S, c, m); }; // thin edges, drawn for either side
            both(at(b, y0, h), at(b, y0, -h), at(b, y1, -h), at(b, y1, h), [bx, 0, bz], edge); both(at(a, y0, -h), at(b, y0, -h), at(b, y0, h), at(a, y0, h), [0, -1, 0], edge); both(at(a, y1, h), at(b, y1, h), at(b, y1, -h), at(a, y1, -h), [0, 1, 0], edge);
            for (const y of [y0 + .3, y1 - .3]) for (const s of [h * .6, -h * .6]) both(at(0, y - .03, s), at(off, y - .03, s), at(off, y + .03, s), at(0, y + .03, s), [ax * Math.sign(s), 0, az * Math.sign(s)], steel); };
          if (kind === 'blade') blade(sx, w.z, nx, nz, g0(sx, sz + nz) + sy - 5.6, 5.6, 1.05, .22, .12, false);
          else { let C = null; for (const f of d.b[o.i][8]) for (const p of [0, 2]) { const X = f[p] / 100, Z = f[p + 1] / 100; if (!C || X - Z > C[0] - C[1]) C = [X, Z]; } const y0 = g0(C[0], C[1]) + 5.4; blade(C[0] - 1.1, C[1], 0, -1, y0, 5.3, .78, .05, .25, true); blade(C[0], C[1] + 1.1, 1, 0, y0, 5.3, .78, .05, .25, true); } // one on Townsend, one on 2nd, over the second and third floor
        }
      }
      T.push({ x: door.x, z: door.z, nx, nz, id, names: o.q[3].map(r => r[1]) }); for (const n of first.slice(0, o.q[3].length > 5 ? 3 : 2)) if (!City.shops.some(s => s.name === n)) City.shops.push({ x: door.x, z: door.z, nx, nz, name: n, kind: 'tech', num: no, status: 0, y: gd - .15, w: 1.6 });
    }
    Tech.stats = { doors: T.length, px: cy + rowH, lost, tris: B.i.length / 3 }; Tech.buf = B; Tech.cv = cv;
  };
  // handing over from the other processor, see City.save
  Tech.save = () => ({ stats: Tech.stats, list: Tech.list, buf: City.cookBuf(Tech.buf), cv: Tech.cv }); Tech.load = function* (o) { Tech.stats = o.stats; Tech.list = o.list; Tech.buf = o.buf; if (o.cv) { Tech.cv = document.createElement('canvas'); yield* Builder.play(o.cv, Tech.cv); } };
  Tech.finish = (tex, std, root) => { // called with the other materials
    const B = Tech.buf; if (!B || !B.i.length) return; const m = std(m => { m.diffuseMap = tex(Tech.cv, null, { clamp: 1, name: 'tech' }); m.gloss = .4; m.alphaTest = .4; m.opacityMap = m.diffuseMap; m.opacityMapChannel = 'a'; }); Tex.slim(m.diffuseMap, [m], 'cut'); Tex.cut(m, .4);
    const e = new pc.Entity('tech'); e.addComponent('render', { meshInstances: [City.meshFrom(B, m)], castShadows: false }); root.addChild(e); City.freeBuf(B); Tech.buf = null; Tech.cv = null;
  };
}
