// Animals: dogs walked on leashes, pigeons, western gulls, brown pelicans, cormorants, harbour seals and a sea lion.
// Animals.init(app, cityData, res, {small}); Animals.step(dt, player, cameraPos, state)
// Dogs are skinned glbs (dog_lab, dog_french, dog_doodle). Every bird, seal and leash goes into one dynamic mesh.
const Animals = {}; window.Animals = Animals;
{
  const R2D = 180 / Math.PI, TAU = Math.PI * 2, C = v => v / 100;
  let seed = 23; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647, rng = (a, b) => a + (b - a) * rnd();
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, mix = (a, b, t) => a + (b - a) * t, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), ease = t => t * t * (3 - 2 * t);
  let app, small, d, time = 0, cam = null, waterY = 0;

  // ---------- where things are: roof heights, water, places to stand
  const G = 4, grid = (x0, x1, z0, z1) => { const n = Math.ceil((x1 - x0) / G) + 1, m = Math.ceil((z1 - z0) / G) + 1; return { x0, z0, n, m, a: new Float32Array(n * m) }; };
  const get = (g, x, z) => { const i = Math.round((x - g.x0) / G), j = Math.round((z - g.z0) / G); return i < 0 || j < 0 || i >= g.n || j >= g.m ? 0 : g.a[j * g.n + i]; };
  const fill = (g, V, I, val, pad) => { // triangles [x,z in cm] into the grid, keeping the largest value
    for (let k = 0; k < I.length; k += 3) {
      const a = I[k] * 2, b = I[k + 1] * 2, c = I[k + 2] * 2, x1 = C(V[a]), z1 = C(V[a + 1]), x2 = C(V[b]), z2 = C(V[b + 1]), x3 = C(V[c]), z3 = C(V[c + 1]), D = (z2 - z3) * (x1 - x3) + (x3 - x2) * (z1 - z3); if (Math.abs(D) < 1e-6) continue;
      const i0 = Math.max(0, Math.floor((Math.min(x1, x2, x3) - g.x0) / G)), i1 = Math.min(g.n - 1, Math.ceil((Math.max(x1, x2, x3) - g.x0) / G)), j0 = Math.max(0, Math.floor((Math.min(z1, z2, z3) - g.z0) / G)), j1 = Math.min(g.m - 1, Math.ceil((Math.max(z1, z2, z3) - g.z0) / G));
      const e1 = (z2 - z3) / D, e2 = (z3 - z1) / D, e3 = -(e1 + e2); let lo = 0, hi = 0; const lim = (m, c) => { if (Math.abs(m) < 1e-9) return; const i = (c / m + x3 - g.x0) / G; if (m > 0) lo = Math.max(lo, Math.floor(i) - 1); else hi = Math.min(hi, Math.ceil(i) + 1); }; // of each row only the part that can lie inside, and a cell each side; the test itself decides
      for (let j = j0; j <= j1; j++) { lo = i0; hi = i1; if (i1 - i0 > 6) { const q = g.z0 + j * G - z3, U = (x3 - x2) * q / D, W = (x1 - x3) * q / D; lim(e1, -pad - U); lim(e2, -pad - W); lim(e3, U + W - 1 - pad); } for (let i = lo; i <= hi; i++) { const x = g.x0 + i * G, z = g.z0 + j * G, u = ((z2 - z3) * (x - x3) + (x3 - x2) * (z - z3)) / D, v = ((z3 - z1) * (x - x3) + (x1 - x3) * (z - z3)) / D; if (u >= -pad && v >= -pad && u + v <= 1 + pad) { const q = j * g.n + i; if (g.a[q] < val) g.a[q] = val; } } }
    }
  };
  let roofs, wet = null, shore = [], ledges = [], lamps = [], piles = [];
  const roof = (x, z) => get(roofs, x, z), inWater = (x, z) => wet !== null && get(wet, x, z) > 0;
  const wallDist = (x, z) => { let m = 9; City.near(x, z, ([a, b, c, e]) => { const ex = c - a, ez = e - b, u = clamp(((x - a) * ex + (z - b) * ez) / (ex * ex + ez * ez || 1), 0, 1), q = Math.hypot(x - a - ex * u, z - b - ez * u); if (q < m) m = q; }); return m; };
  const standable = (x, z, r) => City.surf(x, z) > 0 && roof(x, z) < 1 && !inWater(x, z) && wallDist(x, z) > r;
  function places() {
    let x0 = -460, x1 = 460, z0 = -460, z1 = 460; for (const b of d.b) { const V = b[0]; for (let i = 0; i < V.length; i += 2) { const x = C(V[i]), z = C(V[i + 1]); if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; } }
    roofs = grid(x0 - 8, x1 + 8, z0 - 8, z1 + 8);
    for (const b of d.b) {
      const T = C(b[3]); fill(roofs, b[0], b[1], T, .15);
      for (const [a, c, e, f, kind] of b[8]) if (kind === 2) { const ax = C(a), az = C(c), bx = C(e), bz = C(f), len = Math.hypot(bx - ax, bz - az); if (len < 6) continue; const nx = (bz - az) / len, nz = -(bx - ax) / len, h = T - City.h(ax, az); if (h > 3 && h < 21) ledges.push({ x: (ax + bx) / 2, z: (az + bz) / 2, y: T + .3, tx: (bx - ax) / len, tz: (bz - az) / len, len, yaw: Math.atan2(-nx, -nz) }); }
    }
    // lamp tops: street.js keeps a register of poles [kind, x, y, z, radius, height]
    const TOP = { lamp: -.4, twin: .02, promlamp: 0, parklamp: 0 }; if (City.hw) { for (const [k, x, y, z, , top] of City.hw) if (k in TOP) lamps.push({ x, z, y: y + top + TOP[k], yaw: rnd() * TAU }); }
    else for (const [X, Z, yaw] of (d.pr && d.pr.street_lamp) || []) { const x = C(X), z = C(Z); lamps.push({ x: x + Math.sin(yaw) * 2.1, z: z + Math.cos(yaw) * 2.1, y: City.ground(x, z) + 8.8, yaw: yaw + Math.PI + (rnd() - .5) * 1.4 }); }
    // the top bar of the waterfront railing (ground.js puts it 1.10 m above the walk along d.shore)
    for (const L of d.shore || []) for (let i = 0; i + 3 < L.length; i += 2) { const ax = C(L[i]), az = C(L[i + 1]), bx = C(L[i + 2]), bz = C(L[i + 3]), len = Math.hypot(bx - ax, bz - az); for (let q = 3; q < len - 1; q += 11) { const x = ax + (bx - ax) * q / len, z = az + (bz - az) * q / len; if (x > 1035 || z < -315 || z > 325) continue; lamps.push({ x, z, y: City.h(x, z) + 1.25, yaw: Math.atan2(bz - az, -(bx - ax)) + (rnd() < .5 ? Math.PI : 0) + rng(-.4, .4), rail: true, low: true }); } }
    if (d.water && d.water[1] && d.water[1].length) {
      const V = d.water[0], I = d.water[1]; let a = 1e9, b = -1e9, c = 1e9, e = -1e9; for (let i = 0; i < V.length; i += 2) { const x = C(V[i]), z = C(V[i + 1]); if (x < a) a = x; if (x > b) b = x; if (z < c) c = z; if (z > e) e = z; }
      wet = grid(a, Math.min(b, a + 1800), c, e); fill(wet, V, I, 1, 0); if (d.docks) { const n = wet.a.length, keep = grid(a, Math.min(b, a + 1800), c, e); fill(keep, d.docks[0], d.docks[1], 1, .4); for (let i = 0; i < n; i++) if (keep.a[i]) { const x = i % wet.n, z = (i / wet.n) | 0; for (let p = -3; p < 4; p++) for (let q = -3; q < 4; q++) if (x + p >= 0 && x + p < wet.n && z + q >= 0 && z + q < wet.m) wet.a[(z + q) * wet.n + x + p] = 0; } } // no swimming among the marina fingers
      const E = new Map(); for (let k = 0; k < I.length; k += 3) for (let q = 0; q < 3; q++) { const u = I[k + q], v = I[k + (q + 1) % 3], key = u < v ? u * 4194304 + v : v * 4194304 + u; E.has(key) ? E.set(key, null) : E.set(key, [u, v, I[k + (q + 2) % 3]]); }
      for (const s of E.values()) { // edges used once are the shoreline, apart from the straight outer limits of the map
        if (!s) continue; const ax = C(V[s[0] * 2]), az = C(V[s[0] * 2 + 1]), bx = C(V[s[1] * 2]), bz = C(V[s[1] * 2 + 1]), len = Math.hypot(bx - ax, bz - az); if (len < .3) continue; if ((ax > b - 1 && bx > b - 1) || (az < c + 1 && bz < c + 1) || (az > e - 1 && bz > e - 1)) continue;
        let nx = -(bz - az) / len, nz = (bx - ax) / len; const ox = C(V[s[2] * 2]) - ax, oz = C(V[s[2] * 2 + 1]) - az; if (nx * ox + nz * oz < 0) { nx = -nx; nz = -nz; } // n points into the water
        for (let q = 2; q < len - 1 || q === 2; q += 9) { const t = Math.min(q, len / 2) / len; shore.push({ x: ax + (bx - ax) * t, z: az + (bz - az) * t, nx, nz }); }
      }
      pilings();
    }
  }
  // clusters of timber piles a few metres off the shore, for cormorants and gulls to stand on
  function pilings() {
    const B = new City.Buf(), at = [], wood = City.hex('#5a4e42'), low = City.hex('#33352b'), top = City.hex('#cfcabd'), L = shore.slice().sort((a, b) => (a.x * 7.3 + a.z * 3.1) % 5 - (b.x * 7.3 + b.z * 3.1) % 5);
    for (const s of L) {
      if (at.length > 7) break; const x = s.x + s.nx * 9, z = s.z + s.nz * 9; if (at.some(q => Math.hypot(q[0] - x, q[1] - z) < 48)) continue; let ok = Math.abs(x) < 1000 && z > -330 && z < 330; for (let i = 0; i < 8 && ok; i++) ok = inWater(x + Math.cos(i * .785) * 6, z + Math.sin(i * .785) * 6) && roof(x + Math.cos(i * .785) * 5, z + Math.sin(i * .785) * 5) < 1; if (!ok || !inWater(x, z)) continue; at.push([x, z]);
      const n = 3 + at.length % 3; for (let i = 0; i < n; i++) {
        const a = i / n * TAU + at.length, r = .52 + .14 * (i % 2), px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r, h = 2.7 + ((i * 7 + at.length * 3) % 5) * .24, lx = Math.cos(a) * .10, lz = Math.sin(a) * .10, N = 9, ring = [[-1.5, low], [.45, low], [.75, wood], [h - .09, wood], [h - .05, top], [h, top]], k = B.p.length / 3;
        for (const [y, c] of ring) for (let j = 0; j <= N; j++) { const g = j / N * TAU, q = .165 - (y === h ? .02 : 0), v = .85 + .3 * ((j * 5 + i) % 4) / 4; B.v(px - lx * y + Math.cos(g) * q, waterY + y, pz - lz * y + Math.sin(g) * q, Math.cos(g), 0, Math.sin(g), 0, 0, [c[0] * v, c[1] * v, c[2] * v].map(w => Math.min(255, w))); }
        for (let r2 = 0; r2 < ring.length - 1; r2++) for (let j = 0; j < N; j++) { const p = k + r2 * (N + 1) + j; B.i.push(p, p + N + 1, p + 1, p + 1, p + N + 1, p + N + 2); }
        const m = B.v(px - lx * h, waterY + h, pz - lz * h, 0, 1, 0, 0, 0, top); for (let j = 0; j <= N; j++) { const g = j / N * TAU; B.v(px - lx * h + Math.cos(g) * .145, waterY + h, pz - lz * h + Math.sin(g) * .145, 0, 1, 0, 0, 0, top); } for (let j = 0; j < N; j++) B.i.push(m, m + 2 + j, m + 1 + j);
        piles.push({ x: px - lx * h, z: pz - lz * h, y: waterY + h, yaw: Math.atan2(-s.nx, -s.nz) + rng(-1.2, 1.2), group: at.length });
      }
    }
    if (B.i.length) { const e = new pc.Entity('pilings'), m = City.mats.plain.clone(); m.cull = pc.CULLFACE_NONE; m.gloss = .3; m.update(); e.addComponent('render', { meshInstances: [City.meshFrom(B, m)], castShadows: true }); app.root.addChild(e); }
  }

  // ---------- the shared dynamic mesh
  const VMAX = 10000, IMAX = 45000, STRIDE = 20; let vb, ib, mesh, meshI, f32, i8, u8, u32, u16, nv = 0, ni = 0, list = 0, sent = -1, frameN = 0; // list: a number for which shapes are in the mesh, in order
  const kinds = {};
  function dynamicMesh() {
    const dev = app.graphicsDevice, fmt = new pc.VertexFormat(dev, [{ semantic: pc.SEMANTIC_POSITION, components: 3, type: pc.TYPE_FLOAT32 }, { semantic: pc.SEMANTIC_NORMAL, components: 4, type: pc.TYPE_INT8, normalize: true }, { semantic: pc.SEMANTIC_COLOR, components: 4, type: pc.TYPE_UINT8, normalize: true }]);
    vb = new pc.VertexBuffer(dev, fmt, VMAX, { usage: pc.BUFFER_DYNAMIC }); ib = new pc.IndexBuffer(dev, pc.INDEXFORMAT_UINT16, IMAX, pc.BUFFER_DYNAMIC); const b = vb.lock(); f32 = new Float32Array(b); i8 = new Int8Array(b); u8 = new Uint8Array(b); u32 = new Uint32Array(b); u16 = new Uint16Array(ib.lock());
    mesh = new pc.Mesh(dev); mesh.vertexBuffer = vb; mesh.indexBuffer[0] = ib; mesh.primitive[0] = { type: pc.PRIMITIVE_TRIANGLES, base: 0, baseVertex: 0, count: 0, indexed: true }; mesh.aabb = new pc.BoundingBox(new pc.Vec3(), new pc.Vec3(2000, 200, 2000));
    const m = new pc.StandardMaterial(); m.useMetalness = true; m.metalness = 0; m.gloss = .34; m.diffuseVertexColor = true; m.vertexColorGamma = true; m.cull = pc.CULLFACE_NONE; m.twoSidedLighting = true; m.update();
    meshI = new pc.MeshInstance(mesh, m); meshI.cull = false; meshI.visible = false; /* until the first birds are placed */ const e = new pc.Entity('birds'); e.addComponent('render', { meshInstances: [meshI], castShadows: true }); app.root.addChild(e);
  }
  const srgb = v => Math.round(255 * (v <= .0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - .055));
  const TINT = { pigeon: [[1, 1, 1], [1, 1, 1], [1.03, 1.03, 1.03], [.62, .62, .64], [.55, .54, .56], [1.05, .74, .62], [1, 1, 1], [1.9, 1.85, 1.8]] };
  function shapes(r) { // take the bird meshes out of the glb: verts sorted by moving part
    const e = r.instantiateRenderEntity(); for (const c of e.findComponents('render')) for (const mi of c.meshInstances) {
      const p = [], n = [], u = [], col = [], ix = []; mi.mesh.getPositions(p); mi.mesh.getNormals(n); mi.mesh.getUvs(0, u); mi.mesh.getColors(col); mi.mesh.getIndices(ix); const N = p.length / 3, cs = col.length / N, big = col.reduce((a, b) => Math.max(a, b), 0), dv = big > 256 ? 65535 : big > 1.01 ? 255 : 1, part = i => Math.floor(u[i * 2] * 16), ord = Array.from({ length: N }, (_, i) => i).sort((a, b) => part(a) - part(b)), inv = new Uint16Array(N); ord.forEach((v, i) => inv[v] = i);
      const s = { n: N, p: new Float32Array(N * 3), q: new Float32Array(N * 3), i: Uint16Array.from(ix, v => inv[v]), start: new Array(9).fill(0), c: [] }; ord.forEach((v, i) => { for (let k = 0; k < 3; k++) { s.p[i * 3 + k] = p[v * 3 + k]; s.q[i * 3 + k] = n[v * 3 + k]; } s.start[part(v) + 1]++; }); for (let k = 1; k < 9; k++) s.start[k] += s.start[k - 1];
      const name = c.entity.name, tints = TINT[name.split('_')[0]] || [[1, 1, 1]]; for (const t of tints) { const a = new Uint8Array(N * 4); ord.forEach((v, i) => { for (let k = 0; k < 3; k++) a[i * 4 + k] = srgb(Math.min(1, col[v * cs + k] / dv * t[k])); a[i * 4 + 3] = 255; }); s.c.push(a); } kinds[name] = s; s.id = Object.keys(kinds).length;
    } e.destroy();
  }
  // 3x4 matrices: columns x y z then translation
  const M8 = Array.from({ length: 8 }, () => new Float64Array(12)), base = new Float64Array(12), loc = new Float64Array(12), tmpM = new Float64Array(12);
  const euler = (o, yaw, pitch, roll) => { const a = Math.cos(yaw), b = Math.sin(yaw), c = Math.cos(pitch), s = Math.sin(pitch), e = Math.cos(roll), f = Math.sin(roll); // yaw * pitch * roll
    o[0] = a * e + b * s * f; o[1] = c * f; o[2] = -b * e + a * s * f; o[3] = -a * f + b * s * e; o[4] = c * e; o[5] = b * f + a * s * e; o[6] = b * c; o[7] = -s; o[8] = a * c; };
  const mul = (o, a, b) => { for (let k = 0; k < 4; k++) { const x = b[k * 3], y = b[k * 3 + 1], z = b[k * 3 + 2]; for (let r = 0; r < 3; r++) o[k * 3 + r] = a[r] * x + a[3 + r] * y + a[6 + r] * z + (k === 3 ? a[9 + r] : 0); } };
  // rotate about a pivot in the parent's space
  const joint = (o, par, px, py, pz, yaw, pitch, roll) => { euler(loc, yaw, pitch, roll); loc[9] = px - (loc[0] * px + loc[3] * py + loc[6] * pz); loc[10] = py - (loc[1] * px + loc[4] * py + loc[7] * pz); loc[11] = pz - (loc[2] * px + loc[5] * py + loc[8] * pz); mul(o, par, loc); };
  // models face +z; yaw follows the game's rule (0 faces -z)
  const root = (x, y, z, yaw, pitch, roll, s = 1) => { euler(base, yaw + Math.PI, pitch, roll); for (let i = 0; i < 9; i++) base[i] *= s; base[9] = x; base[10] = y; base[11] = z; };
  function emit(s, tint) {
    if (nv + s.n > VMAX || ni + s.i.length > IMAX) return; const c = s.c[tint % s.c.length], P = s.p, Q = s.q;
    for (let k = 0; k < 8; k++) {
      const a0 = s.start[k], e = s.start[k + 1]; if (a0 === e) continue;
      const m = M8[k], m0 = m[0], m1 = m[1], m2 = m[2], m3 = m[3], m4 = m[4], m5 = m[5], m6 = m[6], m7 = m[7], m8 = m[8], m9 = m[9], m10 = m[10], m11 = m[11], sc = 127 / (Math.hypot(m0, m1, m2) || 1);
      for (let i = a0, p3 = a0 * 3, c4 = a0 * 4, o = (nv + a0) * 5; i < e; i++, p3 += 3, c4 += 4, o += 5) {
        const x = P[p3], y = P[p3 + 1], z = P[p3 + 2], a = Q[p3], b = Q[p3 + 1], g = Q[p3 + 2], w = o * 4 + 12;
        f32[o] = m0 * x + m3 * y + m6 * z + m9; f32[o + 1] = m1 * x + m4 * y + m7 * z + m10; f32[o + 2] = m2 * x + m5 * y + m8 * z + m11;
        i8[w] = (m0 * a + m3 * b + m6 * g) * sc; i8[w + 1] = (m1 * a + m4 * b + m7 * g) * sc; i8[w + 2] = (m2 * a + m5 * b + m8 * g) * sc;
        u8[w + 4] = c[c4]; u8[w + 5] = c[c4 + 1]; u8[w + 6] = c[c4 + 2]; u8[w + 7] = 255;
      }
    }
    const I = s.i, baseV = nv; for (let i = 0, len = I.length; i < len; i++) u16[ni + i] = I[i] + baseV; nv += s.n; ni += I.length; list = Math.imul(list ^ s.id, 16777619);
  }
  // is it worth drawing, and how finely
  const fwd = { x: 0, z: -1 }; let cx = 0, cy = 0, cz = 0;
  const seen = (x, z, r) => { const a = x - cx, b = z - cz; return a * fwd.x + b * fwd.z > -r; };
  // in the picture, or throwing a shadow into it (h: height above the ground)
  const drawn = (x, y, z, r) => { const S = City.seen; if (!S) return seen(x, z, r); const d = Math.abs(x - cx) + Math.abs(z - cz); if (S.inView(x, y, z, r + d * .05) && !S.hidden(x, z, r, y + 1)) return true; const h = Math.max(0, y - City.h(x, z)); return S.casts(x, y, z, r, h + 1); };
  const pick = (name, x, y, z, near) => { const q = (x - cx) ** 2 + (y - cy) ** 2 + (z - cz) ** 2; near *= (small ? 1.25 : 2.0) * Math.min(1.15, window.SOMA ? SOMA.reach : 1); return kinds[q < near * near ? name : name + '_lo'] || kinds[name]; };

  // ---------- drawing each kind of bird
  const WING = { pigeon: { r: [.030, .010, 0], w: [.150, .012, .02], n: 13 }, gull: { r: [.045, .014, 0], w: [.27, .022, .06], n: 30 }, pelican: { r: [.08, .03, .02], w: [.46, .04, .12], n: 45 } };
  const OPT = { look: 0, head: 0, lean: 0, step: 0, bob: 0, mesh: null, dry: 0 }, NO_OPT = {};
  const setOpt = (look = 0, head = 0, lean = 0, step = 0, bob = 0, mesh = null, dry = 0) => { OPT.look = look; OPT.head = head; OPT.lean = lean; OPT.step = step; OPT.bob = bob; OPT.mesh = mesh; OPT.dry = dry; return OPT; };
  // flap: a = shoulder lift, b = extra bend at the wrist (radians, up positive), sweep folds the hand back
  function drawFly(kind, b, a, w, sweep = 0) {
    if (!seen(b.x, b.z, 3) || !drawn(b.x, b.y, b.z, 1.6)) return; const J = WING[kind], s = pick(kind + '_fly', b.x, b.y, b.z, J.n); root(b.x, b.y, b.z, b.yaw, -b.pitch, b.roll, b.s || 1); M8[0].set(base); joint(M8[1], base, 0, .015, .1, b.look || 0, -(b.nod || 0), 0);
    joint(M8[2], base, J.r[0], J.r[1], J.r[2], 0, 0, a); joint(M8[3], M8[2], J.w[0], J.w[1], J.w[2], sweep, 0, w);
    joint(M8[4], base, -J.r[0], J.r[1], J.r[2], 0, 0, -a); joint(M8[5], M8[4], -J.w[0], J.w[1], J.w[2], -sweep, 0, -w);
    M8[6].set(M8[0]); M8[7].set(M8[0]); emit(s, b.tint || 0);
  }
  function emitCopy(s, buf) {
    if (nv + s.n > VMAX || ni + s.i.length > IMAX) return;
    u32.set(buf, nv * 5);
    const I = s.i, baseV = nv; for (let i = 0, len = I.length; i < len; i++) u16[ni + i] = I[i] + baseV;
    nv += s.n; ni += I.length; list = Math.imul(list ^ s.id, 16777619);
  }
  function drawStand(kind, b, o = NO_OPT) { // o: lean (body pitch down), head, look, bob, step
    const dx = b.x - cx, dz = b.z - cz, d2 = dx * dx + dz * dz;
    if (small && kind === 'pigeon' && d2 > 5625) return;
    if (!seen(b.x, b.z, 1) || !drawn(b.x, b.y, b.z, .8)) return;
    const J = STAND[kind], s = pick(o.mesh || kind + '_stand', b.x, b.y, b.z, J.n);
    const slow = d2 > 400 && !o.step && !(o.head && kind === 'pigeon');
    if (slow && b._v && b._s === s && b._x === b.x && b._y === b.y && b._z === b.z && b._w === b.yaw && ((frameN + b.i) & 3) !== 0) { emitCopy(s, b._v); return; }
    const nv0 = nv;
    root(b.x, b.y, b.z, b.yaw, b.tilt || 0, 0, b.s || 1); joint(M8[0], base, 0, J.hip, 0, 0, o.lean || 0, 0); joint(M8[1], M8[0], 0, J.neck[0], J.neck[1], o.look || 0, o.head || 0, 0);
    if (o.bob) for (let r = 0; r < 3; r++) M8[1][9 + r] += M8[0][6 + r] * o.bob; const st = o.step || 0; joint(M8[6], base, J.leg, J.hip, 0, 0, -st, 0); joint(M8[7], base, -J.leg, J.hip, 0, 0, st, 0); M8[2].set(M8[0]); M8[4].set(M8[0]); if (o.dry) { joint(M8[2], M8[0], .03, .42, 0, 0, 0, o.dry); joint(M8[4], M8[0], -.03, .42, 0, 0, 0, -o.dry); } M8[3].set(M8[2]); M8[5].set(M8[4]); emit(s, b.tint || 0);
    if (slow && nv === nv0 + s.n) { if (!b._v || b._v.length !== s.n * 5) b._v = new Uint32Array(s.n * 5); b._v.set(u32.subarray(nv0 * 5, nv * 5)); b._s = s; b._x = b.x; b._y = b.y; b._z = b.z; b._w = b.yaw; }
  }
  const STAND = { pigeon: { hip: .068, neck: [.155, .050], leg: .022, n: 12 }, gull: { hip: .151, neck: [.241, .095], leg: .030, n: 17 }, cormorant: { hip: .12, neck: [.43, .045], leg: .038, n: 26 } };

  // a flight from one place to another along a cubic curve; q runs 0 to 1
  const VEL = [0, 0, 0];
  const curve = (b, q) => { const p = b.path, u = 1 - q, A = u * u * u, B = 3 * u * u * q, D = 3 * u * q * q, E = q * q * q, u2 = 3 * u * u, uq = 6 * u * q, q2 = 3 * q * q; b.x = A * p[0] + B * p[3] + D * p[6] + E * p[9]; b.y = A * p[1] + B * p[4] + D * p[7] + E * p[10]; b.z = A * p[2] + B * p[5] + D * p[8] + E * p[11]; VEL[0] = u2 * (p[3] - p[0]) + uq * (p[6] - p[3]) + q2 * (p[9] - p[6]); VEL[1] = u2 * (p[4] - p[1]) + uq * (p[7] - p[4]) + q2 * (p[10] - p[7]); VEL[2] = u2 * (p[5] - p[2]) + uq * (p[8] - p[5]) + q2 * (p[11] - p[8]); return VEL; };
  const face = (b, v, dt, k = 9) => { const h = Math.hypot(v[0], v[2]); if (h > .05) { const w = Math.atan2(-v[0], -v[2]), dy = wrap(w - b.yaw), t = dy * Math.min(1, dt * k); b.yaw += t; b.roll = mix(b.roll || 0, clamp(-dy * 1.1, -.9, .9), Math.min(1, dt * 5)); } b.climb = Math.atan2(v[1], h); };
  // no building between two points at the heights flown
  const clear = (p) => { const b = { path: p }; for (let q = .04; q < 1; q += .08) { curve(b, q); if (roof(b.x, b.z) + .8 > b.y && !(q > .85)) return false; } return true; };

  // ---------- birds and people keep apart
  const nobody = (x, z, r) => !Sim.peds.some(q => q.on && Math.abs(q.x - x) < r && Math.abs(q.z - z) < r && Math.hypot(q.x - x, q.z - z) < r);
  // how much higher than its path a bird flies here, so that it passes three metres above everybody within four; eased, so that it climbs over and does not jump. k: 0 while it leaves or reaches the ground
  function over(b, dt, k = 1) {
    let up = 0;
    for (const q of Sim.peds) {
      if (!q.on || Math.abs(q.x - b.x) > 5 || Math.abs(q.z - b.z) > 5) continue;
      up = Math.max(up, (City.ground(q.x, q.z) + 3.1 - b.y) * (1 - ease(clamp((Math.hypot(q.x - b.x, q.z - b.z) - 3.6) / 1.4, 0, 1))));
    }
    b.lift = mix(b.lift || 0, up * k, Math.min(1, dt * 5)); return b.lift;
  }
  // the way that leads away from everybody near by, the one who startled it first of all
  function awayFrom(x, z, from) {
    const l = Math.hypot(x - from.x, z - from.z) || 1; let ax = (x - from.x) / l, az = (z - from.z) / l;
    for (const q of Sim.peds) if (q.on) { const dx = x - q.x, dz = z - q.z, d = Math.hypot(dx, dz); if (d < 7 && d > .01) { ax += dx / d * (7 - d) / 3; az += dz / d * (7 - d) / 3; } }
    const k = Math.hypot(ax, az) || 1; return [ax / k, az / k];
  }

  // ---------- pigeons
  const flocks = [];
  const FED = /spilt|bulk|kitchen|bakery|pause/;
  function flockSpot(f, P, near, far, hidden) { // sidewalk or park spot with room for the birds, first of all where something to eat was dropped (clutter.js)
    const fed = (window.Clutter && Clutter.spots || []).filter(s => FED.test(s[4]) && Math.abs(s[0] - P.x) < far && Math.abs(s[1] - P.z) < far);
    for (let t = 0; t < 40; t++) {
      let x, z; if (t < 6 && fed.length) { const s = fed[Math.floor(rnd() * fed.length)], o = rng(1.3, 2.2); x = s[0] + s[2] * o; z = s[1] + s[3] * o; } else if (rnd() < .3 && Math.hypot(P.x - 150, P.z + 160) < 120) { x = rng(60, 240); z = rng(-178, -146); } else { const a = rnd() * TAU, r = rng(near, far); x = P.x + Math.cos(a) * r; z = P.z + Math.sin(a) * r; }
      const r = Math.hypot(x - P.x, z - P.z); if (r < near || r > far + 25 || !standable(x, z, .9) || !standable(x + 1, z, .3) || !standable(x - 1, z, .3) || !nobody(x, z, 4)) continue; if (hidden && r < 45 && seen(x, z, 2)) continue; if (flocks.some(o => o !== f && Math.hypot(o.x - x, o.z - z) < 14)) continue; return { x, z };
    } return null;
  }
  const flockSeat = (f, i) => { for (let t = 0; t < 12; t++) { const a = rnd() * TAU, r = .35 + Math.sqrt(rnd()) * 1.7, x = f.x + Math.cos(a) * r, z = f.z + Math.sin(a) * r; if (standable(x, z, .25) && (t > 8 || nobody(x, z, 2.5))) return [x, City.ground(x, z), z]; } return [f.x, City.ground(f.x, f.z), f.z]; };
  function ledgeNear(x, z, r0, r1) { const L = ledges.filter(l => { const r = Math.hypot(l.x - x, l.z - z); return r > r0 && r < r1; }); return L.length ? L[Math.floor(rnd() * L.length)] : null; }
  function settle(f, s) { f.x = s.x; f.z = s.z; f.ledge = null; f.up = false; for (const b of f.b) { [b.x, b.y, b.z] = flockSeat(f); b.yaw = rnd() * TAU; b.st = 'idle'; b.t = rng(.1, 1.5); } }
  function flush(f, P, from) {
    if (f.up) return; f.up = true; f.cool = 0; let to = null, ledge = null;
    for (let t = 0; t < 14 && !to; t++) { // somewhere else that can be reached without passing through a building
      const useLedge = t % 3 === 2, l = useLedge && ledgeNear(f.x, f.z, 8, 60), s = l || flockSpot(f, { x: f.x, z: f.z }, 18, 52, false); if (!s) continue; const y1 = l ? l.y : City.ground(s.x, s.z), y0 = City.ground(f.x, f.z), D = Math.hypot(s.x - f.x, s.z - f.z), H = 6 + D * .16; const p = [f.x, y0, f.z, f.x + (s.x - f.x) * .22, y0 + H * 1.25, f.z + (s.z - f.z) * .22, f.x + (s.x - f.x) * .75, y1 + H, f.z + (s.z - f.z) * .75, s.x, y1, s.z]; if (clear(p)) { to = s; ledge = l || null; }
    }
    if (!to) { ledge = ledgeNear(f.x, f.z, 0, 45); to = ledge || { x: f.x, z: f.z }; }
    const ox = f.x, oz = f.z; f.x = to.x; f.z = to.z; f.ledge = ledge; const m = f.b.length;
    f.b.forEach((b, i) => {
      const e = ledge ? [ledge.x + ledge.tx * (i - m / 2) * Math.min(.3, (ledge.len - 1) / m), ledge.y, ledge.z + ledge.tz * (i - m / 2) * Math.min(.3, (ledge.len - 1) / m)] : flockSeat(f), D = Math.hypot(e[0] - b.x, e[2] - b.z), H = 6 + D * .16 + rng(-1, 1.5), [ax, az] = awayFrom(b.x, b.z, from), s = rng(.8, 1.2) * 4;
      b.path = [b.x, b.y, b.z, b.x + ax * s + (e[0] - b.x) * .10, b.y + H * 1.2, b.z + az * s + (e[2] - b.z) * .10, e[0] - (e[0] - ox) * .25 + rng(-1.5, 1.5), e[1] + H * .9, e[2] - (e[2] - oz) * .25 + rng(-1.5, 1.5), ...e]; b.st = 'wait'; b.t = .05 + Math.hypot(b.x - from.x, b.z - from.z) * .035 + rnd() * .22; b.T = (D + H * 1.6) / 9.5 + 1; b.q = 0; b.yaw0 = ledge ? ledge.yaw + rng(-.4, .4) : rnd() * TAU;
    });
  }
  function pigeons(dt, P, state) {
    const vs = Math.abs(P.speed);
    for (const f of flocks) {
      const r = Math.hypot(f.x - P.x, f.z - P.z); if (r > 105 || (r > 60 && !seen(f.x, f.z, 4))) { const s = flockSpot(f, P, 22, 70, true); if (s) settle(f, s); else if (r > 130) continue; }
      if (!f.up && !f.ledge) { // the car, a walker or a dog too close
        if (r < 3.2 + vs * .85) flush(f, P, P); else if (boom.r && Math.hypot(f.x - boom.x, f.z - boom.z) < boom.r) flush(f, P, boom); else for (const q of Sim.peds) if (q.on && Math.abs(q.x - f.x) < 4 && Math.abs(q.z - f.z) < 4) { for (const b of f.b) { const e = Math.hypot(b.x - q.x, b.z - q.z); if (e < 1.25 && b.st !== 'wait') { flush(f, P, q); break; } if (e < 2.3 && b.st !== 'fly' && b.st !== 'wait') { b.st = 'walk'; b.t = .8; b.gx = b.x + (b.x - q.x) / e * 1.5; b.gz = b.z + (b.z - q.z) / e * 1.5; b.v = .75; } } if (f.up) break; }
        if (!f.up) for (const g of dogs) if (g.vis && Math.hypot(g.x - f.x, g.z - f.z) < 2.6) { flush(f, P, g); break; }
      } else if (f.ledge && !f.up && (f.cool += dt) > f.stay) { f.stay = rng(18, 45); flush(f, P, { x: f.x, z: f.z }); }
      let flying = false;
      for (const b of f.b) {
        if (b.st === 'wait') { flying = true; if ((b.t -= dt) < 0) { b.st = 'fly'; b.q = 0; b.phase = rnd(); } drawStand('pigeon', b, setOpt(0, -.2)); continue; }
        if (b.st === 'fly') {
          flying = true; const s = b.q, rate = (.55 + .9 * Math.sin(Math.PI * Math.min(1, s * 1.05 + .12))) / b.T; b.q += rate * dt; if (b.q >= 1) { b.st = 'idle'; b.t = rng(.3, 2); [b.x, b.y, b.z] = b.path.slice(9); b.roll = 0; b.yaw = b.ledge ? b.yaw0 : b.yaw; if (f.ledge) b.yaw = b.yaw0; drawStand('pigeon', b); continue; }
          const v = curve(b, b.q); face(b, v, dt); const land = ease(clamp((b.q - .80) / .15, 0, 1)), up = 1 - ease(clamp(b.q / .25, 0, 1)); b.pitch = mix(clamp(b.climb * .55, -.3, .6), .75, Math.max(land, up * .7)); b.y += .10 + over(b, dt, ease(clamp((b.q - .06) / .2, 0, 1)) * ease(clamp((1 - b.q) / .12, 0, 1)));
          if (!f.ledge && b.q > .62 && b.q < .86 && !nobody(b.path[9], b.path[11], 2.6)) { // somebody has walked to where it wanted to come down: once more up and round to a free place
            let e = null; for (let t = 0; t < 14 && !e; t++) { const a = rnd() * TAU, d = rng(5, 13), x = f.x + Math.cos(a) * d, z = f.z + Math.sin(a) * d; if (standable(x, z, .3) && nobody(x, z, 4)) e = [x, City.ground(x, z), z]; }
            if (e) { const l = Math.hypot(v[0], v[1], v[2]) || 1, D = Math.hypot(e[0] - b.x, e[2] - b.z); b.path = [b.x, b.y - .10 - b.lift, b.z, b.x + v[0] / l * 5, b.y + 2.5, b.z + v[2] / l * 5, e[0] - v[0] / l * 2, e[1] + 6, e[2] - v[2] / l * 2, ...e]; b.T = (D + 9) / 8.5 + .8; b.q = 0; }
          }
          // beats: about 8 a second leaving and landing, 6 in level flight, with short glides
          b.phase += dt * (up > .2 || land > .2 ? 8.5 : 6.2); const gl = land < .1 && up < .1 && Math.sin(time * 1.7 + b.i * 1.3) > .55, w = b.phase * TAU, amp = gl ? 0 : mix(.75, 1.15, Math.max(up, land)); drawFly('pigeon', b, gl ? .30 : .18 + amp * Math.sin(w), gl ? -.10 : .55 * amp * Math.sin(w - 1.15) - .12, gl ? .1 : .30 * Math.max(0, -Math.cos(w - .6)) * amp); continue;
        }
        b.t -= dt; let o = setOpt(b.look || 0);
        if (b.t <= 0) { const k = rnd(); if (f.ledge) { b.st = 'idle'; b.t = rng(1, 4); b.look = rng(-1, 1); } else if (k < .46) { b.st = 'walk'; const s = flockSeat(f); b.gx = s[0]; b.gz = s[2]; b.v = rng(.22, .42); b.t = rng(1, 3.5); } else if (k < .85) { b.st = 'peck'; b.t = b.T = (1 + Math.floor(rnd() * 3)) * .62; } else { b.st = 'idle'; b.t = rng(.5, 2); b.look = rng(-1, 1); } }
        if (b.st === 'walk') { const dx = b.gx - b.x, dz = b.gz - b.z, l = Math.hypot(dx, dz); if (l < .06) b.t = 0; else { const dy = wrap(Math.atan2(-dx, -dz) - b.yaw); b.yaw += clamp(dy, -dt * 7, dt * 7); const v = b.v * Math.max(0, Math.cos(dy)), nx = b.x - Math.sin(b.yaw) * v * dt, nz = b.z - Math.cos(b.yaw) * v * dt; if (City.surf(nx, nz) > 0) { b.x = nx; b.z = nz; } else b.t = 0; b.y = City.ground(b.x, b.z); b.phase = (b.phase + v * dt / .085) % 2; // one head thrust per step: the head stays still in space, then snaps forward
              const h = b.phase % 1; o = setOpt(0, 0, .06, .5 * Math.sin(b.phase * Math.PI), h < .6 ? mix(.016, -.016, h / .6) : mix(-.016, .016, (h - .6) / .4)); } }
        else if (b.st === 'peck') { const k = Math.pow(Math.max(0, Math.sin((b.T - b.t) / .62 * Math.PI)), .7); o = setOpt(0, 1.22 * k, .80 * k); }
        drawStand('pigeon', b, o);
      }
      if (f.up && !flying) f.up = false;
    }
  }

  // ---------- western gulls
  const gulls = [];
  function perchFor(g, P, r0, r1, unseen) {
    const free = p => !p.by || p.by === g, ok = p => { const r = Math.hypot(p.x - P.x, p.z - P.z); return r > r0 && r < r1 && free(p) && !(unseen && r < 60 && seen(p.x, p.z, 1)); }, L = [];
    for (const p of lamps) if (ok(p)) L.push(p); for (const p of piles) if (ok(p)) L.push(p, p); for (const l of ledges) if (ok(l)) L.push(l); for (const s of shore) { if (s.p === undefined) { const x = s.x - s.nx * .45, z = s.z - s.nz * .45; s.p = roof(x, z) < 1 ? { x, z, y: Math.max(City.ground(x, z), waterY + .3), yaw: Math.atan2(-s.nx, -s.nz) + rng(-1, 1), low: true } : null; } if (s.p && ok(s.p) && nobody(s.p.x, s.p.z, 4)) L.push(s.p); }
    return L.length ? L[Math.floor(rnd() * L.length)] : null;
  }
  const sit = (g, p) => { if (g.p) g.p.by = null; g.p = p; p.by = g; g.st = 'perch'; g.x = p.x; g.y = p.y; g.z = p.z; g.yaw = p.yaw; g.roll = 0; g.t = rng(14, 50); g.look = 0; g.lt = rng(.5, 3); };
  const spawnGull = (g, P) => { const a = Math.atan2(-Math.cos(P.yaw), -Math.sin(P.yaw)) + rng(-1, 1), r = rng(70, 105); g.x = P.x + Math.cos(a) * r; g.z = P.z + Math.sin(a) * r; g.y = Math.max(rng(20, 38), roof(g.x, g.z) + 8); g.yaw = rnd() * TAU; g.st = 'soar'; g.t = 0; g.v = 10; g.roll = 0; g.climb = 0; if (g.p) { g.p.by = null; g.p = null; } };
  const GULL_AHEAD = [0, 9, 20, 34], PEL_AHEAD = [0, 12, 26, 42];
  function gullStep(dt, P) {
    for (const g of gulls) {
      const r = Math.hypot(g.x - P.x, g.z - P.z);
      if (g.st === 'perch') {
        if (r > 105) { const p = perchFor(g, P, 22, 85, true); if (p) sit(g, p); else spawnGull(g, P); continue; }
        if ((g.lt -= dt) < 0) { g.want = rng(-1.5, 1.5); g.lt = rng(.8, 4); g.preen = rnd() < .15 ? 1 : 0; } g.look = mix(g.look, g.want || 0, Math.min(1, dt * 7)); g.pr = mix(g.pr || 0, g.preen || 0, Math.min(1, dt * 4)); drawStand('gull', g, setOpt(g.look + g.pr * 1.6, g.pr * .9, .02 * Math.sin(time * 1.3 + g.i)));
        if ((g.t -= dt) < 0 || (g.p.low && (r < 5 + Math.abs(P.speed) || !nobody(g.x, g.z, 2.6)))) { g.p.by = null; g.p = null; g.st = 'soar'; g.v = 5; g.climb = .5; g.t = 3; g.up = 1.6; if (!nobody(g.x, g.z, 7)) { const [ax, az] = awayFrom(g.x, g.z, P); g.yaw = Math.atan2(-ax, -az); } const a = g.yaw; g.tx = g.x - Math.sin(a) * 40; g.tz = g.z - Math.cos(a) * 40; g.y += .15; } continue;
      }
      if (g.st === 'land') {
        g.q += dt / g.T * (1.25 - .75 * g.q); if (g.q >= 1) { sit(g, g.p); continue; } const v = curve(g, g.q); face(g, v, dt, 6); const l = ease(clamp((g.q - .72) / .25, 0, 1)); g.pitch = mix(clamp(g.climb * .6, -.35, .3), .62, l); g.y += .16 + over(g, dt, ease(clamp((1 - g.q) / .12, 0, 1))); g.ph += dt * 3.6; const w = g.ph * TAU, a = l; drawFly('gull', g, .28 + a * .55 * Math.sin(w), -.22 + a * .4 * Math.sin(w - 1.1), .15); if (r > 130) spawnGull(g, P); continue;
      }
      // soaring: steer to a wandering point, bank into turns, flap in short runs
      if (r > 135) { spawnGull(g, P); continue; } g.t -= dt; if (g.t <= 0) {
        g.t = rng(4, 9); if (rnd() < .16) { const p = perchFor(g, g, 14, 45, false); if (p) { const y = p.y, dx = p.x - g.x, dz = p.z - g.z, D = Math.hypot(dx, dz), fx = -Math.sin(g.yaw), fz = -Math.cos(g.yaw), path = [g.x, g.y, g.z, g.x + fx * D * .4, g.y - 1, g.z + fz * D * .4, p.x - dx / D * 7, y + 1.2, p.z - dz / D * 7, p.x, y, p.z]; if (clear(path)) { g.st = 'land'; g.q = 0; g.T = (D + Math.abs(g.y - y)) / 8.5 + .8; g.path = path; g.p = p; p.by = g; continue; } } }
        const a = rnd() * TAU, R = rng(10, 60); g.tx = P.x - Math.sin(P.yaw) * 22 + Math.cos(a) * R; g.tz = P.z - Math.cos(P.yaw) * 22 + Math.sin(a) * R; g.ty = rng(12, 30); }
      const want = Math.atan2(-(g.tx - g.x), -(g.tz - g.z)), dy = clamp(wrap(want - g.yaw), -1, 1), wr = clamp(dy * .8, -.62, .62); g.w = mix(g.w || 0, wr, Math.min(1, dt * 1.6)); g.yaw += g.w * dt; g.roll = mix(g.roll, Math.atan(g.w * g.v / 9.8) * 1.25, Math.min(1, dt * 4)); g.v = mix(g.v, 9.8 + 1.5 * Math.sin(time * .4 + g.i), Math.min(1, dt * .7));
      const fx = -Math.sin(g.yaw), fz = -Math.cos(g.yaw); let floor = 0; for (let j = 0; j < 4; j++) { const s = GULL_AHEAD[j]; floor = Math.max(floor, roof(g.x + fx * s, g.z + fz * s)); } floor = inWater(g.x, g.z) && floor < 1 ? waterY + 4 : Math.max(floor + 5, 10); const ty = Math.max(g.ty || 18, floor), vy = clamp((ty - g.y) * .45, -1.6, 2.6); g.climb = mix(g.climb, vy, Math.min(1, dt * 1.4)); g.y = Math.max(g.y + g.climb * dt, roof(g.x, g.z) + 1.2); g.x += fx * g.v * dt; g.z += fz * g.v * dt; g.pitch = Math.atan2(g.climb, g.v) + .03; g.y += over(g, dt) * Math.min(1, dt * 2.5);
      g.fl = mix(g.fl || 0, g.up > 0 || g.climb > .55 || Math.sin(time * .9 + g.i * 2.1) > .62 ? 1 : 0, Math.min(1, dt * 3)); if (g.up > 0) g.up -= dt; g.ph = (g.ph || 0) + dt * (g.up > 0 ? 3.6 : 2.9); const w = g.ph * TAU, a = g.fl; g.look = clamp(g.w, -.4, .4); drawFly('gull', g, mix(.20 + .02 * Math.sin(time * 1.1 + g.i), .16 + .52 * Math.sin(w), a), mix(-.34, -.16 + .42 * Math.sin(w - 1.1), a), mix(.10, .05 + .16 * Math.max(0, -Math.cos(w - .5)), a));
    }
  }

  // ---------- brown pelicans, one behind another, low over the water
  const PEL_MAX = 400, pel = { b: [], trail: new Float64Array(PEL_MAX * 7), head: 0, count: 0, on: false };
  function waterPoint(P, r0, r1, off) { if (!shore.length) return null; for (let t = 0; t < 30; t++) { const s = shore[Math.floor(rnd() * shore.length)], o = rng(off[0], off[1]), x = s.x + s.nx * o + rng(-6, 6), z = s.z + s.nz * o + rng(-6, 6), r = Math.hypot(x - P.x, z - P.z); if (r > r0 && r < r1 && inWater(x, z) && inWater(x + 4, z) && inWater(x - 4, z) && inWater(x, z + 4) && inWater(x, z - 4) && roof(x, z) < 1) return { x, z }; } return null; }
  function pelicans(dt, P) {
    const L = pel.lead; if (!L || Math.hypot(L.x - P.x, L.z - P.z) > 230) { const s = waterPoint(P, 60, 210, [25, 70]); if (!s) return; pel.lead = { x: s.x, z: s.z, y: waterY + 2, yaw: rnd() * TAU, w: 0, climb: 0, t: 0 }; pel.head = pel.count = 0; return; }
    if ((L.t -= dt) < 0 || Math.hypot(L.tx - L.x, L.tz - L.z) < 14) { const s = waterPoint(P, 10, 170, [18, 80]); if (s) { L.tx = s.x; L.tz = s.z; } else { L.tx = L.x + 50; L.tz = L.z; } L.t = 14; }
    const dy = clamp(wrap(Math.atan2(-(L.tx - L.x), -(L.tz - L.z)) - L.yaw), -1, 1); L.w = mix(L.w, dy * .42, Math.min(1, dt)); L.yaw += L.w * dt; const fx = -Math.sin(L.yaw), fz = -Math.cos(L.yaw), V = 10.5; let top = 0; for (let j = 0; j < 4; j++) { const s = PEL_AHEAD[j], x = L.x + fx * s, z = L.z + fz * s; top = Math.max(top, roof(x, z) > 1 ? roof(x, z) + 4 : inWater(x, z) ? waterY + 1.6 : City.h(x, z) + 9); }
    L.climb = mix(L.climb, clamp((top - L.y) * .7, -1.6, 3.4), Math.min(1, dt * 1.5)); L.y = Math.max(waterY + .75, L.y + L.climb * dt); L.x += fx * V * dt; L.z += fz * V * dt;
    const T = pel.trail, h0 = pel.head, o0 = h0 * 7; T[o0] = time; T[o0 + 1] = L.x; T[o0 + 2] = L.y; T[o0 + 3] = L.z; T[o0 + 4] = L.yaw; T[o0 + 5] = L.w; T[o0 + 6] = L.climb; pel.head = (h0 + 1) % PEL_MAX; if (pel.count < PEL_MAX) pel.count++;
    const cnt = pel.count, oldest = ((pel.head - cnt) % PEL_MAX + PEL_MAX) % PEL_MAX, oldestT = T[oldest * 7];
    for (let i = 0; i < pel.b.length; i++) {
      const b = pel.b[i], t0 = time - i * .24; if (!cnt || time - oldestT < i * .24) continue;
      let a = 0, c = cnt - 1; while (c - a > 1) { const m = (a + c) >> 1, idx = ((h0 - m) % PEL_MAX + PEL_MAX) % PEL_MAX; T[idx * 7] >= t0 ? a = m : c = m; }
      const q = (((h0 - a) % PEL_MAX + PEL_MAX) % PEL_MAX) * 7, sy = T[q + 4], e = (i % 2 ? .35 : -.25) * i * .5;
      b.x = T[q + 1] + Math.cos(sy) * e; b.z = T[q + 3] - Math.sin(sy) * e; b.y = T[q + 2] + .12 * Math.sin(time * .8 + i); b.yaw = sy; b.roll = Math.atan(T[q + 5] * V / 9.8) * 1.2; b.pitch = Math.atan2(T[q + 6], V) + .02; // a few beats, then a long glide, passed down the line
      const cyc = (time - i * .42) % 6.5, on = ease(clamp(Math.min(cyc, 2.4 - cyc) * 2.5, 0, 1)), up = T[q + 6] > .7 ? 1 : on, w = (time - i * .42) * 2.5 * TAU; drawFly('pelican', b, mix(.05, .10 + .48 * Math.sin(w), up), mix(-.10, -.10 + .34 * Math.sin(w - 1.1), up), .06);
    }
  }

  // ---------- cormorants on the pilings
  const corm = [];
  function cormorants(dt, P) {
    const far = small ? 135 : 170;
    for (const b of corm) { const p = b.p, r = Math.hypot(p.x - P.x, p.z - P.z); if (r > far) continue; if ((b.t -= dt) < 0) { b.t = rng(1.5, 6); b.want = rng(-1.2, 1.2); } b.look = mix(b.look, b.want, Math.min(1, dt * 4)); b.x = p.x; b.y = p.y; b.z = p.z; b.yaw = p.yaw; drawStand('cormorant', b, setOpt(b.look, .05 * Math.sin(time + b.i), 0, 0, 0, b.dry ? 'cormorant_dry' : null, b.dry ? .05 + .06 * Math.sin(time * 2.2 + b.i) * (Math.sin(time * .5 + b.i) > .3 ? 1 : .15) : 0)); }
  }

  // ---------- harbour seals and one sea lion: head, sometimes the back, just above the surface
  const seals = [];
  function sealStep(dt, P) {
    for (const s of seals) {
      if (s.st === 'away' || Math.hypot(s.x - P.x, s.z - P.z) > 150) { if ((s.t -= dt) > 0) continue; const q = waterPoint(P, 8, 110, s.lion ? [10, 40] : [5, 26]); if (!q) { s.t = 2; s.st = 'away'; continue; } s.x = q.x; s.z = q.z; s.yaw = rnd() * TAU; s.st = 'up'; s.t = rng(9, 22); s.k = 0; s.swim = rnd() < .5 ? 1 : 0; }
      s.t -= dt; if (s.st === 'up' && s.t < 0) { s.st = 'down'; s.t = rng(4, 9); } else if (s.st === 'down' && s.t < 0) { const a = rnd() * TAU, x = s.x + Math.cos(a) * 9, z = s.z + Math.sin(a) * 9; if (inWater(x, z) && inWater(x + Math.cos(a) * 5, z + Math.sin(a) * 5)) { s.x = x; s.z = z; } s.yaw = rnd() * TAU; s.swim = rnd() < .5 ? 1 : 0; s.st = 'up'; s.t = rng(9, 24); }
      s.k = clamp(s.k + (s.st === 'up' ? dt / 1.6 : -dt / 1.3), 0, 1); const k = ease(s.k); if (k <= 0) continue; if (s.swim) { const v = .55 * k, x = s.x - Math.sin(s.yaw) * v * dt, z = s.z - Math.cos(s.yaw) * v * dt; if (inWater(x - Math.sin(s.yaw) * 4, z - Math.cos(s.yaw) * 4) && inWater(x, z)) { s.x = x; s.z = z; } else s.yaw += dt * .8; s.yaw += Math.sin(time * .3 + s.i) * dt * .15; }
      if (!seen(s.x, s.z, 2)) continue; if ((s.lt = (s.lt || 0) - dt) < 0) { s.want = rng(-1, 1); s.lt = rng(1.5, 5); } s.look = mix(s.look || 0, s.want, Math.min(1, dt * 2)); const bob = .025 * Math.sin(time * 1.5 + s.i * 2), up = s.lion ? .20 : .10, y = waterY + mix(-.42, s.swim ? -.07 : up, k) + bob, tilt = s.swim ? -.13 : -1.02; root(s.x, y, s.z, s.yaw, tilt, 0, s.lion ? 1 : .98); M8[0].set(base); joint(M8[1], base, 0, 0, 0, s.look * (s.swim ? .5 : .15), -tilt - (s.swim ? .34 : s.lion ? .30 : .12) + (1 - k) * .3, 0); for (let i = 2; i < 8; i++) M8[i].set(base); emit(pick(s.lion ? 'sealion' : 'seal', s.x, y, s.z, 26), 0);
    }
  }

  // ---------- dogs
  // stride = metres per clip cycle, matching the feet; trot = speed where the gait changes (short legs trot sooner)
  const BREED = { dog_lab: { walk: .80, trot: 1.20, at: 1.85, len: .30, rad: .22 }, dog_french: { walk: .40, trot: .56, at: .95, len: .15, rad: .14 }, dog_doodle: { walk: .50, trot: .70, at: 1.1, len: .17, rad: .14 } };
  const PACK = [['dog_lab', [1, 1, 1], '#7a2320'], ['dog_french', [1, 1, 1], '#1f3f63'], ['dog_doodle', [1, 1, 1], '#24543c'], ['dog_lab', [.36, .26, .19], '#2b2d30'], ['dog_doodle', [1.28, 1.45, 1.75], '#6a2f5c'], ['dog_french', [.42, .42, .48], '#8a5a24']];
  const dogs = []; let furMap, furNormal, crowd = null;
  function furTextures() { // short strands running along v
    const N = 128, h = new Float32Array(N * N), dev = app.graphicsDevice; for (let s = 0; s < 1500; s++) { let x = rnd() * N, y = rnd() * N; const l = 9 + rnd() * 16, v = .35 + rnd() * .65, sl = (rnd() - .5) * .45; for (let i = 0; i < l; i++) { const k = ((y | 0) & 127) * N + ((x | 0) & 127), e = v * (1 - Math.abs(i / l * 2 - 1) * .7); h[k] = h[k] * .45 + e * .55; y++; x = (x + sl + N) % N; } }
    const make = f => { const t = new pc.Texture(dev, { name: 'fur', width: N, height: N, format: f === 0 ? pc.PIXELFORMAT_SRGBA8 : pc.PIXELFORMAT_RGBA8, mipmaps: true, addressU: pc.ADDRESS_REPEAT, addressV: pc.ADDRESS_REPEAT, minFilter: pc.FILTER_LINEAR_MIPMAP_LINEAR, magFilter: pc.FILTER_LINEAR, anisotropy: 4 }), p = t.lock(); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i, q = k * 4; if (f === 0) { const c = Math.min(255, 200 + h[k] * 78); p[q] = p[q + 1] = p[q + 2] = c; } else { p[q] = clamp(128 + (h[j * N + ((i + N - 1) & 127)] - h[j * N + ((i + 1) & 127)]) * 95, 0, 255); p[q + 1] = clamp(128 + (h[((j + N - 1) & 127) * N + i] - h[((j + 1) & 127) * N + i]) * 60, 0, 255); p[q + 2] = 235; } p[q + 3] = 255; } t.unlock(); return t; }; furMap = make(0); furNormal = make(1);
  }
  function makeDogs(res) {
    furTextures(); const n = small ? 5 : 6;
    for (const [name, tint, leash] of PACK) {
      const r = res[name]; if (!r || dogs.length >= n) continue; const e = r.instantiateRenderEntity({ castShadows: true }), g = { e, name, B: BREED[name], hi: [], lo: [], leash: City.hex(leash), ped: null, x: 0, y: 0, z: 0, yaw: 0, vx: 0, vz: 0, side: 1, clip: '', lod: -1, vis: false, t: 0, st: 'go', i: dogs.length };
      const m = new pc.StandardMaterial(); m.useMetalness = true; m.metalness = 0; m.gloss = .30; m.diffuse = new pc.Color(tint[0] * 1.1, tint[1] * 1.1, tint[2] * 1.1); m.diffuseVertexColor = true; m.diffuseMap = furMap; m.normalMap = furNormal; m.bumpiness = .5; Fade.one(m);
      for (const c of e.findComponents('render')) { (/^lod/.test(c.entity.name) ? g.lo : g.hi).push(c); for (const mi of c.meshInstances) mi.material = m; (/^lod/.test(c.entity.name) ? g.ml = g.ml || [] : g.mh = g.mh || []).push(...c.meshInstances); } g.ring = e.findByName('collar');
      e.addComponent('anim', { activate: true, speed: 1 }); for (const a of r.animations) { const t = a.resource, k = (t.name || a.name).split('.')[0]; e.anim.assignAnimation(k, t, undefined, 1, true); } app.root.addChild(e); e.enabled = false; dogs.push(g);
    }
  }
  const play = (g, k, t = .28) => { if (g.clip === k) return; const L = g.e.anim.baseLayer; if (!L) return; if (!g.clip) L.play(k); else { if (time - g.since < .6 || L.transitioning) return; L.transition(k, t); } g.clip = k; g.since = time; }; // one blend at a time
  // the side of the walker with more sidewalk, away from the road
  // who holds a cup, a phone or a laptop has one free hand: +1 right, -1 left (numbers of models/cast.py)
  const FREE = { 1: 1, 2: -1, 3: -1, 8: 1, 10: 1, 11: -1, 14: 1, 16: -1 };
  const NODOG = { 6: 1, 11: 1, 12: 1, 13: 1, 14: 1, 17: 1 }; // at work, or with both hands full
  function pickSide(q) { const rx = Math.cos(q.yaw), rz = -Math.sin(q.yaw), f = s => { let v = 0; for (const o of [.6, 1.4, 2.4]) v += City.surf(q.x + rx * s * o, q.z + rz * s * o) ? 1 : 0; const w = wallDist(q.x + rx * s * .55, q.z + rz * s * .55); return v + (w < .45 ? -3 : 0); }; const a = f(1), b = f(-1), h = FREE[q.i % 18]; if (h && (h > 0 ? a : b) >= 1) return h; return a === b ? 0 : a > b ? 1 : -1; }
  function heel(g, q) { const fx = -Math.sin(q.yaw), fz = -Math.cos(q.yaw), o = .44 + g.B.rad * .4, at = a => [q.x + fx * a - fz * g.side * o, q.z + fz * a + fx * g.side * o], p = at(.18 + g.B.len * .7);
    if (City.surf(q.x, q.z)) { const n = g.B.len + .12; if (!City.surf(p[0] + fx * n, p[1] + fz * n)) return at(-.12 - g.B.len * .5); } return p; } // at a kerb the dog waits behind the edge
  function adopt(g, P, first) { // join a walker who is out of sight, so a dog never pops into view
    if (g.i > 1 && P.x < 300 && P.z < 205 && !(P.x > 10 && P.x < 232 && P.z > -196 && P.z < -124)) return; // between offices one or two dogs, all of them where people live, in South Park and by the water
    let best = null, bd = 1e9; for (const q of Sim.peds) { if (!q.on || q.held || q.st !== 'walk' || q.back || NODOG[q.i % 18] || dogs.some(o => o.ped === q)) continue; const r = Math.hypot(q.x - P.x, q.z - P.z); if (r > 85 || (!first && r < 60 && seen(q.x, q.z, 1.5))) continue; const s = r + (q.i * 7 % 5) * 6; if (s < bd) { bd = s; best = q; } }
    if (!best) return; g.ped = best; g.side = pickSide(best) || 1; [g.x, g.z] = heel(g, best); g.y = City.ground(g.x, g.z); g.yaw = best.yaw; g.vx = g.vz = 0; g.st = 'go'; g.px = best.x; g.pz = best.z; g.L = null;
  }
  // keep a dog out of a car's footprint; the push goes to the walker's side
  function avoid(g, x, z, yaw, hl, q, dt) {
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw), dx = g.x - x, dz = g.z - z, al = dx * fx + dz * fz, la = dx * fz - dz * fx, hw = 1.12 + g.B.rad, e = hl + g.B.len + .25; if (Math.abs(al) > e || Math.abs(la) > hw) return; const pl = (q.x - x) * fz - (q.z - z) * fx, s = Math.sign(Math.abs(la) > .5 ? la : pl || la || 1), m = s * hw - la; g.x += fz * m; g.z -= fx * m;
  }
  let dog = null; const sep = (x, z, m) => { const g = dog, a = g.x - x, b = g.z - z, l = Math.hypot(a, b); if (l < m && l > .001) { g.x += a / l * (m - l); g.z += b / l * (m - l); } }; // push the dog away from a point
  const offWall = s => { const g = dog, a = s[0], b = s[1], ex = s[2] - a, ez = s[3] - b, u = clamp(((g.x - a) * ex + (g.z - b) * ez) / (ex * ex + ez * ez || 1), 0, 1); sep(a + ex * u, b + ez * u, g.B.rad + .10); }, offPost = s => sep(s[0], s[1], s[2] + dog.B.rad);
  function dogStep(g, dt, P) {
    const q = g.ped; if (!q || !q.on || q.held) { g.ped = null; g.vis = false; if (g.e.enabled) g.e.enabled = false; adopt(g, P, !g.ever); if (!g.ped) return; g.ever = true; return; }
    if (Math.hypot(q.x - g.px, q.z - g.pz) > 5) { g.px = q.x; g.pz = q.z; g.side = pickSide(q) || g.side; [g.x, g.z] = heel(g, q); g.y = City.ground(g.x, g.z); g.yaw = q.yaw; g.vx = g.vz = 0; g.L = null; } // the walker was moved, out of view
    const pvx = (q.x - g.px) / Math.max(dt, .001), pvz = (q.z - g.pz) / Math.max(dt, .001), pv = Math.hypot(pvx, pvz); g.px = q.x; g.pz = q.z; const quick = q.dodge > 0 || q.act === 2 || q.act === 1 && q.alarm > .3, moving = q.st === 'walk' || q.dodge > 0 || q.act > 0 && q.far > .3; if ((g.t -= dt) < 0) { g.t = rng(1.2, 2.2); const s = pickSide(q); if (s && moving) g.side = s; }
    // follow the heel position
    const h = heel(g, q); let dx = h[0] - g.x, dz = h[1] - g.z, dl = Math.hypot(dx, dz), wx = 0, wz = 0, max = quick ? 6.5 : 3.2;
    if (moving) { g.idle = 0; g.st = 'go'; g.pose = null; const k = quick ? 6 : 1.7; wx = pvx * (quick ? 1 : .96) + dx * k; wz = pvz * (quick ? 1 : .96) + dz * k; } else { g.idle = (g.idle || 0) + dt; if (dl > .75 && g.st === 'go') { wx = dx * 1.3; wz = dz * 1.3; } else g.st = 'rest'; }
    // step away from a car coming at the pair, to the walker's side
    const cfx = -Math.sin(P.yaw), cfz = -Math.cos(P.yaw), vs = Math.abs(P.speed), ax = g.x - P.x, az = g.z - P.z, al = (ax * cfx + az * cfz) * (P.speed < 0 ? -1 : 1), la = ax * cfz - az * cfx; if (vs > .8 && al > -3 && al < 4.5 + vs * 1.2 && Math.abs(la) < 2.5) { const pl = (q.x - P.x) * cfz - (q.z - P.z) * cfx, s = Math.sign(pl || la || 1); wx = cfz * s * 5.5; wz = -cfx * s * 5.5; max = 6.5; g.st = 'go'; g.idle = 0; g.pose = null; }
    const wl = Math.hypot(wx, wz); if (wl > max) { wx *= max / wl; wz *= max / wl; } const ac = Math.min(1, dt * (max > 4 ? 14 : 5)); g.vx += (wx - g.vx) * ac; g.vz += (wz - g.vz) * ac; if (g.st === 'rest') { g.vx *= Math.max(0, 1 - dt * 8); g.vz *= Math.max(0, 1 - dt * 8); } const ox = g.x, oz = g.z; g.x += g.vx * dt; g.z += g.vz * dt;
    // not through the walker, walls, other people or cars
    dog = g; sep(q.x, q.z, .24 + g.B.rad); for (const o of Sim.peds) if (o !== q && o.on && Math.abs(o.x - g.x) < 1 && Math.abs(o.z - g.z) < 1) sep(o.x, o.z, .22 + g.B.rad); for (const o of dogs) if (o !== g && o.ped) sep(o.x, o.z, o.B.len + g.B.len);
    City.near(g.x, g.z, offWall); City.nearPosts(g.x, g.z, offPost);
    const hl = Math.hypot(g.x - q.x, g.z - q.z); if (hl > 1.45) { g.x = q.x + (g.x - q.x) * 1.45 / hl; g.z = q.z + (g.z - q.z) * 1.45 / hl; } // the leash is only so long
    { const a = g.x - ox, b = g.z - oz, l = Math.hypot(a, b), m = Math.max(.02, 7.5 * dt); if (l > m) { g.x = ox + a / l * m; g.z = oz + b / l * m; } }
    for (const c of Sim.cars) if (Math.abs(c.x - g.x) < 14 && Math.abs(c.z - g.z) < 14) avoid(g, c.x, c.z, c.yaw, c.len / 2, q, dt); avoid(g, P.x, P.z, P.yaw, 2.15, q, dt);
    const sp = Math.min(7, Math.hypot(g.x - ox, g.z - oz) / Math.max(dt, .001)); g.sp = mix(g.sp || 0, sp, Math.min(1, dt * 9)); if (sp > .3 && g.st === 'go') { const w = Math.atan2(-(g.x - ox), -(g.z - oz)); g.yaw += clamp(wrap(w - g.yaw), -dt * 6, dt * 6); } else if (moving) g.yaw += clamp(wrap(q.yaw - g.yaw), -dt * 3, dt * 3);
    const gy = City.ground(g.x, g.z); g.y += clamp(gy - g.y, -dt * 2.2, dt * 2.2); if (Math.abs(gy - g.y) > .4) g.y = gy;
    draw(g, q, dt, P);
  }
  const RP = new pc.Vec3();
  function draw(g, q, dt, P) {
    const r = Math.hypot(g.x - cx, g.z - cz), vis = r < 80 && seen(g.x, g.z, 2); g.vis = vis; if (g.e.enabled !== vis) { g.e.enabled = vis; g.clip = ''; } if (!vis) return;
    g.now = (g.now || 0) + dt; const lod = Fade.turn(g, 'coarse', r, small ? 15 : 24, small ? 20 : 30, g.now), v = 1 - Fade.turn(g, 'gone', r, 70, 76, g.now), hi = lod < 1, lo = lod > 0; if (hi !== g.lh) { g.lh = hi; for (const c of g.hi) c.enabled = hi; } if (lo !== g.ll) { g.ll = lo; for (const c of g.lo) c.enabled = lo; } if (hi) Fade.set(g.mh, -lod); if (lo) Fade.set(g.ml, lod < 1 ? lod : v < 1 ? v || .001 : 0);
    let k; if (g.sp > .16 && g.st === 'go') { g.trot = g.trot ? g.sp > g.B.at * .85 : g.sp > g.B.at; k = g.trot ? 'trot' : 'walk'; g.e.anim.speed = clamp(g.sp / g.B[k], .35, 4.5); }
    else { if (g.idle > .9 && (!g.pose || (g.hold -= dt) < 0)) { const s = (g.i * 3 + Math.floor(rnd() * 10)) % 10; g.pose = !g.pose ? (s < 6 ? 'sit' : 'sniff') : g.pose === 'sit' ? 'sit' : g.pose === 'sniff' ? 'stand' : s < 5 ? 'sit' : 'sniff'; g.hold = g.pose === 'sniff' ? rng(3, 6) : g.pose === 'stand' ? rng(2, 4) : 30; } k = g.pose || 'stand'; g.e.anim.speed = k === 'sit' ? .2 : k === 'sniff' ? .33 : .25; }
    play(g, k, k === 'sit' || g.was === 'sit' ? .55 : .26); g.was = k; const f = .3, fx = -Math.sin(g.yaw), fz = -Math.cos(g.yaw), sl = Math.atan2(City.h(g.x + fx * f, g.z + fz * f) - City.h(g.x - fx * f, g.z - fz * f), 2 * f); g.e.setPosition(g.x, g.y, g.z); g.e.setEulerAngles(0, g.yaw * R2D + 180, 0); if (Math.abs(sl) > .01) g.e.rotateLocal(-sl * R2D, 0, 0); leash(g, q, r);
  }
  // a hand that is free: not the one with a phone or a cup
  function leash(g, q, r) {
    if (r > 60) return; let hand = g.side > 0 ? 'R' : 'L'; const fr = FREE[q.i % 18]; if (fr) hand = fr > 0 ? 'R' : 'L'; const s = hand === 'R' ? 1 : -1, rx = Math.cos(q.yaw), rz = -Math.sin(q.yaw); let hx = q.x + rx * .27 * s, hy = City.ground(q.x, q.z) + .82, hz = q.z + rz * .27 * s;
    if (!crowd) { crowd = app.root.children.filter(e => e.anim && e.findByName('hand.L')); if (!crowd.length) crowd = null; } const e = crowd && crowd[q.i]; if (e && e.enabled) { const b = g.hand && g.hand.of === e && g.hand.s === hand ? g.hand : g.hand = { of: e, s: hand, h: e.findByName('hand.' + hand), f: e.findByName('forearm.' + hand) }; if (b.h && b.f) { const a = b.h.getPosition(), x = a.x, y = a.y, z = a.z, c = b.f.getPosition(), l = Math.hypot(x - c.x, y - c.y, z - c.z) || 1; if (Math.hypot(x - q.x, z - q.z) < 1.2) { hx = x + (x - c.x) / l * .085; hy = y + (y - c.y) / l * .085; hz = z + (z - c.z) / l * .085; } } }
    g.ring ? RP.copy(g.ring.getPosition()) : RP.set(g.x, g.y + .4, g.z); const dx = RP.x - hx, dy = RP.y - hy, dz = RP.z - hz, D = Math.hypot(dx, dy, dz); if (D > 3) return; const want = Math.min(1.75, D * 1.10 + .10); g.L = g.L ? mix(g.L, want, .06) : want; const slack = Math.max(0, g.L - D), sag = Math.min(.42, Math.sqrt(slack * D * .375)), n = r < 14 ? 12 : 6, w = Math.max(.0055, r * .0007), W = 3, k0 = nv; if (nv + (n + 1) * W > VMAX || ni + n * W * 6 > IMAX) return;
    const hd = Math.hypot(dx, dz) || 1, sx = dz / hd, sz = -dx / hd, c = g.leash, bow = sag * clamp(1 - hd / D * 1.3, 0, 1) * .7, bx = Math.sin(g.yaw) * bow, bz = Math.cos(g.yaw) * bow; // a short, steep leash bows back over the shoulders instead of down
    for (let i = 0; i <= n; i++) { const t = i / n, y = hy + dy * t - sag * 4 * t * (1 - t), u1 = 4 * t * (1 - t), x = hx + dx * t + bx * u1, z = hz + dz * t + bz * u1, fl = Math.max(City.h(x, z) + .02, y); for (let j = 0; j < W; j++) { const a = j / W * TAU, u = Math.cos(a), v = Math.sin(a), o = nv * 5, b = o * 4 + 12; f32[o] = x + sx * u * w; f32[o + 1] = fl + v * w; f32[o + 2] = z + sz * u * w; i8[b] = sx * u * 127; i8[b + 1] = v * 127; i8[b + 2] = sz * u * 127; u8[b + 4] = c[0]; u8[b + 5] = c[1]; u8[b + 6] = c[2]; u8[b + 7] = 255; nv++; } }
    for (let i = 0; i < n; i++) for (let j = 0; j < W; j++) { const a = k0 + i * W + j, b = k0 + i * W + (j + 1) % W; u16[ni++] = a; u16[ni++] = b; u16[ni++] = b + W; u16[ni++] = a; u16[ni++] = b + W; u16[ni++] = a + W; } list = Math.imul(list ^ 1000 + n, 16777619);
  }

  // ---------- setup and frame
  let ready = false, nearWater = false, wt = 0;
  // What needs only the models: the mesh of all birds and the shapes that go into it. It may be called long before Animals.init, which calls it if nobody did. The dogs wait: they share their random numbers with places()
  let made = false; Animals.early = (a, res, o) => { if (made) return; made = true; app = a; small = !!(o && o.small); dynamicMesh(); if (res.birds) shapes(res.birds); };
  Animals.init = function (a, data, res, o) {
    app = a; d = data; small = !!(o && o.small); waterY = window.Water && typeof Water.level === 'number' ? Water.level : 0; places(); Animals.early(a, res, o); makeDogs(res);
    if (kinds.pigeon_stand) for (let f = 0; f < 3; f++) { const n = small ? 7 + f : 9 + f; flocks.push({ x: 1e4, z: 0, b: Array.from({ length: n }, (_, i) => ({ i, x: 0, y: 0, z: 0, yaw: 0, roll: 0, pitch: 0, st: 'idle', t: 0, phase: rnd() * 2, s: rng(.94, 1.06), tint: Math.floor(rnd() * 8) })), stay: rng(18, 40), cool: 0, up: false, ledge: null }); }
    if (kinds.gull_fly) for (let i = 0; i < (small ? 9 : 13); i++) gulls.push({ i, x: 0, y: 0, z: 0, yaw: 0, roll: 0, pitch: 0, climb: 0, v: 9, w: 0, st: 'new', s: rng(.95, 1.05), t: 0 });
    if (shore.length && kinds.seal) { for (let i = 0; i < 5; i++) pel.b.push({ i, roll: 0, pitch: 0 }); for (let i = 0; i < 4; i++) seals.push({ i, st: 'away', t: i * 1.3, lion: i === 3 }); piles.forEach((p, i) => { if (i % 4 !== 1) { p.by = corm.length + 1; corm.push({ i, p, look: 0, t: rnd() * 3, dry: i % 5 === 2 }); } }); }
    ready = true;
  };
  let started = false; const boom = { n: -1, r: 0, x: .5, z: .5 };
  Animals.step = function (dt, P, camPos, state) {
    if (!ready || !window.Sim && typeof Sim === 'undefined') return; frameN++; dt = Math.min(dt, .066); time += dt; nv = ni = 0; list = 2166136261; cam = cam || app.root.findByName('cam'); cx = camPos.x; cy = camPos.y; cz = camPos.z; if (cam) { const f = cam.forward, l = Math.hypot(f.x, f.z) || 1; fwd.x = f.x / l; fwd.z = f.z / l; }
    if (!started) { started = true; flocks.forEach((f, i) => { const s = flockSpot(f, P, i ? 16 : 7, i ? 60 : 17, false); if (s) settle(f, s); }); gulls.forEach((g, i) => { const p = i % 5 < 3 ? perchFor(g, P, 8, 70, false) : null; if (p) sit(g, p); else { spawnGull(g, P); g.x = P.x + rng(-50, 50); g.z = P.z + rng(-50, 50); g.y = Math.max(rng(16, 30), roof(g.x, g.z) + 6); } }); }
    if (Math.hypot(P.x - (Animals.lx ?? P.x), P.z - (Animals.lz ?? P.z)) > 30) { flocks.forEach((f, i) => { const s = flockSpot(f, P, i ? 16 : 8, i ? 60 : 20, false); if (s) settle(f, s); }); gulls.forEach((g, i) => { const p = i % 5 < 3 ? perchFor(g, P, 8, 70, false) : null; if (p) sit(g, p); else spawnGull(g, P); }); } Animals.lx = P.x; Animals.lz = P.z; // the car was moved
    if ((wt -= dt) < 0) { wt = .5; nearWater = false; for (const s of shore) if (Math.abs(s.x - P.x) < 190 && Math.abs(s.z - P.z) < 190) { nearWater = true; break; } }
    boom.r = 0; if (P.knocks) { if (boom.n < 0 || P.knock < boom.n) boom.n = P.knock; for (; boom.n < P.knock; boom.n++) { const k = P.knocks[boom.n % P.knocks.length], g = Math.max(Math.abs(k.dv), Math.abs(k.v) * .7); if (g > 2 && k.what !== 'kerb') { boom.r = Math.min(45, 8 + g * 5); boom.x = k.x; boom.z = k.z; } } } if (P.horn && !boom.beep) { boom.r = Math.max(boom.r, 13); boom.x = P.x; boom.z = P.z; } boom.beep = P.horn; // a loud crash, or the horn close by: pigeons go up
    for (const g of dogs) dogStep(g, dt, P); pigeons(dt, P, state); gullStep(dt, P); if (nearWater) { pelicans(dt, P); cormorants(dt, P); sealStep(dt, P); }
    mesh.primitive[0].count = ni; meshI.visible = ni > 0; if (ni) { vb.unlock(0, nv * STRIDE); if (list !== sent) { sent = list; const gl = app.graphicsDevice.gl; if (gl && ib.impl && ib.impl.bufferId) { gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib.impl.bufferId); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ib.storage, gl.DYNAMIC_DRAW); } else ib.unlock(); } } /* the triangle list goes whole via bufferData orphaning, and only when it is another one: sent in part, Safari waits for the graphics chip in the middle of the picture to read it back */ Animals.stats = { tris: ni / 3, verts: nv };
  };
  Animals.debug = { lamps, ledges, inWater, sit, spawnGull, settle, adopt, dogs, flocks, gulls, pel, seals, corm, piles, shore, kinds, flush: P => flocks.forEach(f => flush(f, P, P)), roof: (x, z) => roof(x, z) };
}
