// Wreck: shows on the player's car what car.D (damage.js) says has happened to it. The bending itself is dented.js, done in a worker, so that a crash costs the page no more than handing the
// new points to the graphics chip. A whole car is drawn from its own model as ever and costs nothing here.
// The worker takes a few tenths of a second, the metal only one. So the page keeps the whole car laid out like a broken one (rest) and folds that one itself, coarser (Dented.push): as far in every
// picture as the car has moved into what it struck (folding), so that bumper, lid and wings go with the blow, not at once and not after it. Parts come off when half of it is done, by leaving
// out their triangles (detach). The good body from the worker goes to the graphics chip a part a picture and takes over when the metal is at rest.
//
//   Wreck.init({ app, body, player, kinds, blade, neck, shade, coloured })   kinds: the MeshInstances of the car by name; shade: the one that throws the shadow; coloured: () => the paint
//   Wreck.hull(parts)             the simple closed hull that throws the car's shadow: { p, n, i }
//   Wreck.settle()                a quiet moment: the worker gets the car, so that the first crash finds everything ready
//   Wreck.step(dt, car, seat)     every picture
//   Wreck.mend(car)               the car from before
//   Wreck.lamps(list)             those of a list of lamps (Look.lampsOf) that still burn
//   Wreck.on                      true while anything is broken
//   Wreck.top, Wreck.whole        the car from above as it is and as it was new, { w, h, data } (Dented.above), for the damage card; null until there is one
const Wreck = { on: false, top: null, whole: null }; if (typeof window !== 'undefined') window.Wreck = Wreck;
{
  const KINDS = Dented.KINDS, P = Dented.P, STONE = [150, 145, 136], GREY = [96, 98, 100], R2D = 180 / Math.PI;
  const EMPTY = new ArrayBuffer(0);
  let o = null, dev, fmt, mats, kin = {}, first = null, given = false, busy = false, turn = 0, shown = null, rest = null, coming = null, waiting = null, inner = null;
  const seen = { n: -1, dents: new Float32Array(32), ends: new Float32Array(32 * 8), part: new Uint8Array(20), open: new Float32Array(20), glass: new Float32Array(4) };
  const hung = new Map(), road = new Map(), off = new Map(); // parts that hang on the car, bodies on the road by number, parts that came off and wait for their body

  // What throws the car's shadow: one closed, simple hull. A rough copy of the shell had gaps of a hand's breadth between its pieces, and spots of sun jumped about in the shadow while the car
  // rolled. parts: { name: { vp, ix } } as Fade.read gives them. Cuts across the car every few centimetres, each from its widest place over the top and back along the bottom, joined to a tube
  Wreck.hull = parts => {
    const { min, max, abs, sin, cos, hypot, PI } = Math, V = [], I = [], RING = 7, CUTS = 30;
    const tube = (rings, closed = true) => { // rings of equal length, one behind the other, seen from outside anticlockwise
      const k = V.length / 3, m = rings[0].length; for (const r of rings) for (const q of r) V.push(q[0], q[1], q[2]);
      for (let j = 0; j + 1 < rings.length; j++) for (let i = 0; i < m; i++) { const u = k + j * m + i, v = k + j * m + (i + 1) % m; I.push(u, v, u + m, v, v + m, u + m); }
      if (closed) for (const [j, turn] of [[0, 0], [rings.length - 1, 1]]) for (let i = 1; i + 1 < m; i++) { const u = k + j * m; turn ? I.push(u, u + i, u + i + 1) : I.push(u, u + i + 1, u + i); }
    };
    // the body
    const shell = ['gloss', 'matte', 'glass'].map(n => parts[n]).filter(Boolean), side = (x, y, z) => abs(x) > .80 && y > .80 && abs(z + .5) < .28; let z0 = 9, z1 = -9; // side: the mirrors, which get boxes of their own
    const M = [[9, -9, 9, -9, 9, -9], [9, -9, 9, -9, 9, -9]];
    for (const { vp } of shell) for (let i = 0; i < vp.length; i += 3) { z0 = min(z0, vp[i + 2]); z1 = max(z1, vp[i + 2]); if (side(vp[i], vp[i + 1], vp[i + 2])) { const b = M[vp[i] < 0 ? 0 : 1]; for (let k = 0; k < 3; k++) { b[k * 2] = min(b[k * 2], vp[i + k]); b[k * 2 + 1] = max(b[k * 2 + 1], vp[i + k]); } } }
    const at = Array.from({ length: CUTS }, (_, j) => { const t = j / (CUTS - 1); return z0 + .004 + (z1 - z0 - .008) * (.45 * t + .55 * (1 - cos(PI * t)) / 2); }), cut = at.map(() => []), per = 255 / (z1 - z0), first = Uint8Array.from({ length: 256 }, (_, i) => { let j = 0; while (j < CUTS && at[j] <= z0 + (i - 1) / per) j++; return j; }); // closer together at nose and tail; first: with which cut to begin at a place
    for (const { vp, ix } of shell) for (let t = 0; t < ix.length; t += 3) {
      const a = ix[t] * 3, b = ix[t + 1] * 3, c = ix[t + 2] * 3, A = vp[a + 2], B = vp[b + 2], C = vp[c + 2], lo = min(A, B, C), hi = max(A, B, C); let j = first[max(0, (lo - z0) * per | 0)]; while (j < CUTS && at[j] <= lo) j++;
      if (j === CUTS || at[j] >= hi || side(vp[a], vp[a + 1], A)) continue; // most lie between two cuts
      for (; j < CUTS && at[j] < hi; j++) {
        const z = at[j], q = []; for (const [u, v] of [[a, b], [b, c], [c, a]]) { const d = vp[u + 2] - z, e = vp[v + 2] - z; if (d < 0 === e < 0) continue; const f = d / (d - e); q.push(vp[u] + (vp[v] - vp[u]) * f, vp[u + 1] + (vp[v + 1] - vp[u + 1]) * f); }
        if (q.length === 4) cut[j].push(q);
      }
    }
    const rings = cut.map((L, j) => {
      let w = .05; for (const q of L) w = max(w, abs(q[0]), abs(q[2])); w = min(w, 1.02);
      const over = [], under = []; for (let i = 0; i <= RING; i++) { // both sides of the car are alike: the right half, mirrored
        const x = w * .996 * sin(i / RING * PI / 2); let up = -9, low = 9;
        for (const [a, b, c, d] of L) { const u = min(abs(a), abs(c)), v = max(abs(a), abs(c)); if (a * c < 0 ? x > v : x < u || x > v) continue; const f = v - u < 1e-6 ? 0 : (x - abs(a)) / (abs(c) - abs(a)), y = a * c < 0 ? (b + d) / 2 : b + (d - b) * f; up = max(up, y); low = min(low, y); }
        over.push([x, up]); under.push([x, low]);
      }
      for (const [N, bad] of [[over, -9], [under, 9]]) for (let i = 0; i <= RING; i++) if (N[i][1] === bad) { const near = N.filter(q => q[1] !== bad).sort((p, q) => abs(p[0] - N[i][0]) - abs(q[0] - N[i][0]))[0]; N[i][1] = near ? near[1] : .4; }
      for (let i = 0; i <= RING; i++) if (over[i][1] - under[i][1] < .02) over[i][1] = under[i][1] + .02;
      const R = []; for (let i = RING; i > 0; i--) R.push([over[i][0], over[i][1], at[j]]); for (let i = 0; i <= RING; i++) R.push([-over[i][0], over[i][1], at[j]]); for (let i = RING; i > 0; i--) R.push([-under[i][0], under[i][1], at[j]]); for (let i = 0; i <= RING; i++) R.push([under[i][0], under[i][1], at[j]]); return R;
    });
    tube(rings);
    const box = (x0, x1, y0, y1, za, zb) => tube([za, zb].map(z => [[x1, y0, z], [x1, y1, z], [x0, y1, z], [x0, y0, z]])); for (const b of M) if (b[0] < 8) box(b[0] + .005, b[1] - .005, b[2] + .01, b[3] - .01, b[4] + .01, b[5] - .01);
    // the wheels: closed cylinders, measured on the model
    { const { vp } = parts.wheels, W = [0, 1, 2, 3].map(() => [9, -9, 9, -9, 9, -9]); for (let i = 0; i < vp.length; i += 3) { const b = W[(vp[i] < 0 ? 0 : 1) + (vp[i + 2] < 0 ? 0 : 2)]; for (let k = 0; k < 3; k++) { b[k * 2] = min(b[k * 2], vp[i + k]); b[k * 2 + 1] = max(b[k * 2 + 1], vp[i + k]); } }
      for (const b of W) { const r = (b[3] - b[2]) / 2, y = (b[2] + b[3]) / 2, z = (b[4] + b[5]) / 2; tube([b[0], b[1]].map(x => Array.from({ length: 18 }, (_, i) => { const a = i / 18 * 2 * PI; return [x, y + r * cos(a), z + r * sin(a)]; }))); } }
    // the wing: cuts along its length, never thinner than the shadow map can hold; its two necks as posts
    const slab = (vp, axis, n, pick) => { let lo = 9, hi = -9; for (let i = 0; i < vp.length; i += 3) if (pick(vp[i])) { lo = min(lo, vp[i + axis]); hi = max(hi, vp[i + axis]); } const step = (hi - lo) / n, B = Array.from({ length: n + 1 }, () => [9, -9, 9, -9, 9, -9]);
      for (let i = 0; i < vp.length; i += 3) if (pick(vp[i])) for (const j of [Math.floor((vp[i + axis] - lo) / step), Math.ceil((vp[i + axis] - lo) / step)]) { const b = B[max(0, min(n, j))]; for (let k = 0; k < 3; k++) { b[k * 2] = min(b[k * 2], vp[i + k]); b[k * 2 + 1] = max(b[k * 2 + 1], vp[i + k]); } }
      const wide = b => { for (let k = 0; k < 6; k += 2) if (b[k + 1] - b[k] < .032) { const m = (b[k] + b[k + 1]) / 2; b[k] = m - .016; b[k + 1] = m + .016; } return b; };
      tube(B.filter(b => b[0] < 8).map(wide).map((b, j) => { const v = lo + step * j; return axis ? [[b[1], v, b[4]], [b[1], v, b[5]], [b[0], v, b[5]], [b[0], v, b[4]]].reverse() : [[v, b[2], (b[4] + b[5]) / 2], [v, (b[2] + b[3]) / 2, b[5]], [v, b[3], (b[4] + b[5]) / 2], [v, (b[2] + b[3]) / 2, b[4]]].reverse(); })); };
    if (parts.blade) slab(parts.blade.vp, 0, 12, () => true); if (parts.neck) for (const s of [-1, 1]) slab(parts.neck.vp, 1, 3, x => x * s > 0);
    const N = new Float32Array(V.length); for (let t = 0; t < I.length; t += 3) { const [a, b, c] = [I[t] * 3, I[t + 1] * 3, I[t + 2] * 3], e = [0, 1, 2].map(k => V[b + k] - V[a + k]), f = [0, 1, 2].map(k => V[c + k] - V[a + k]), n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]; for (const v of [a, b, c]) for (let k = 0; k < 3; k++) N[v + k] += n[k]; }
    for (let i = 0; i < N.length; i += 3) { const l = 1 / (hypot(N[i], N[i + 1], N[i + 2]) || 1); N[i] *= l; N[i + 1] *= l; N[i + 2] *= l; }
    return { p: Float32Array.from(V), n: N, i: I };
  };

  Wreck.init = given_ => {
    o = given_; dev = o.app.graphicsDevice;
    fmt = new pc.VertexFormat(dev, [{ semantic: pc.SEMANTIC_POSITION, components: 3, type: pc.TYPE_FLOAT32 }, { semantic: pc.SEMANTIC_NORMAL, components: 4, type: pc.TYPE_INT16, normalize: true }, { semantic: pc.SEMANTIC_COLOR, components: 4, type: pc.TYPE_UINT8, normalize: true },
      { semantic: pc.SEMANTIC_ATTR7, components: 3, type: pc.TYPE_FLOAT32 }, { semantic: pc.SEMANTIC_ATTR8, components: 4, type: pc.TYPE_UINT8, normalize: true }, { semantic: pc.SEMANTIC_ATTR9, components: 4, type: pc.TYPE_INT8, normalize: true }, { semantic: pc.SEMANTIC_ATTR10, components: 4, type: pc.TYPE_UINT8, normalize: true }]);
    if (fmt.size !== Dented.STRIDE) throw new Error('wreck.js: the points are laid out otherwise in dented.js');
    mats = { gloss: Look.material('gloss', { metal: true, flake: true, hurt: true }), matte: Look.material('matte', { inside: true, hurt: true }), glass: Look.material('glass', { opacity: .5, crack: true }) };
    mats.gloss.diffuse = o.coloured().clone(); mats.gloss.update(); Wreck.paint = mats.gloss;
    // one triangle of each new kind, switched off: the warm-up draws whatever is switched off once, so that no program is made on the road
    const e = first = new pc.Entity('broken'), tri = new ArrayBuffer(Dented.STRIDE * 3); new Float32Array(tri).set([0, .5, 0]); new Float32Array(tri, 48).set([.01, .5, 0]); new Float32Array(tri, 96).set([0, .51, 0]);
    e.addComponent('render', { meshInstances: ['gloss', 'matte', 'glass'].map(k => new pc.MeshInstance(solid(tri, 3, Uint16Array.of(0, 1, 2)), mats[k])), castShadows: false }); e.enabled = false; o.body.addChild(e);
  };
  const solid = (points, n, index) => {
    const m = new pc.Mesh(dev), wide = index instanceof Uint32Array; m.vertexBuffer = points instanceof pc.VertexBuffer ? points : new pc.VertexBuffer(dev, fmt, n, { data: points });
    m.indexBuffer[0] = new pc.IndexBuffer(dev, wide ? pc.INDEXFORMAT_UINT32 : pc.INDEXFORMAT_UINT16, index.length, pc.BUFFER_STATIC, index.buffer);
    m.primitive[0] = { type: pc.PRIMITIVE_TRIANGLES, base: 0, baseVertex: 0, count: index.length, indexed: true }; m.aabb = new pc.BoundingBox(new pc.Vec3(0, .7, 0), new pc.Vec3(1.4, 1.1, 2.7)); m.vertexBuffer.storage = m.indexBuffer[0].storage = EMPTY; return m;
  };

  // A body on the graphics chip: { r: what the worker gave, vb, mesh: by kind, users: parts that are drawn from its points }. Built a step a picture, none larger than a megabyte or so
  const MEG = 1 << 20, GL = () => dev.gl;
  const write = (buffer, from, bytes) => { const gl = GL(), at = gl.COPY_WRITE_BUFFER; gl.bindBuffer(at, buffer.impl.bufferId); gl.bufferSubData(at, from, bytes); gl.bindBuffer(at, null); };
  function* build(r) {
    const S = { r, vb: null, mesh: {}, users: 0, dirty: new Uint8Array(Math.ceil(r.count / Dented.PAGE)), up: 0 }, bytes = new Uint8Array(r.points); coming.S = S;
    const vb = S.vb = new pc.VertexBuffer(dev, fmt, 0), gl = GL(); vb.numVertices = r.count; vb.numBytes = r.count * fmt.size; vb.storage = EMPTY; vb.impl.bufferId = gl.createBuffer(); // the engine would make a copy full of zeros first
    gl.bindBuffer(gl.ARRAY_BUFFER, vb.impl.bufferId); gl.bufferData(gl.ARRAY_BUFFER, bytes.length, gl.STATIC_DRAW); gl.bindBuffer(gl.ARRAY_BUFFER, null);
    for (let at = 0; at < bytes.length; at += MEG) { write(vb, at, bytes.subarray(at, Math.min(bytes.length, at + MEG))); S.up = at + MEG; yield; }
    let sum = 0; for (let i = 0; i < KINDS.length; i++) { const L = r.lists[i].index; S.mesh[KINDS[i]] = solid(vb, r.count, L); sum += L.byteLength; if (sum > MEG / 2) { sum = 0; yield; } }
    if (r.crack) { Look.crackPicture(r.crack); yield; }
    if (r.shade) { const m = S.shade = new pc.Mesh(dev), q = r.shade; m.setPositions(q.p); m.setNormals(q.m); m.setColors32(q.c); m.setIndices(q.i); m.update(); yield; }
    for (const q of r.pieces) { q.mesh = solid(q.points, q.count, q.index); yield; }
    return S;
  }
  const refresh = S => { const page = Dented.PAGE * Dented.STRIDE, all = new Uint8Array(S.r.points); for (let i = 0; i < S.dirty.length; i++) if (S.dirty[i]) { let j = i; while (S.dirty[j + 1]) j++; write(S.vb, i * page, all.subarray(i * page, Math.min(all.length, (j + 1) * page))); S.dirty.fill(0, i, j + 1); i = j; } };
  const letGo = S => { S.old = true; if (S.users) return; for (const k in S.mesh) { S.mesh[k].vertexBuffer = null; S.mesh[k].destroy(); } S.vb.destroy(); };

  // ---------- the bench: in a worker, or here if there is none
  let bench = null;
  function hire() {
    if (bench) return;
    try {
      const w = new Worker(URL.createObjectURL(new Blob([`const Dented = (${denting})(); const work = Dented.bench((r, L) => postMessage(r, L)); onmessage = e => { try { work(e.data); } catch (x) { postMessage({ bad: String(x && x.stack || x) }); } };`], { type: 'text/javascript' })));
      const here = () => { const b = Dented.bench(take); bench = d => setTimeout(b, 0, d); given = sent = busy = false; waiting = null; seen.n = -1; for (const k of ['dents', 'ends', 'part', 'open', 'glass']) seen[k].fill(0); Wreck.settle(); };
      w.onmessage = e => { if (e.data.bad) { console.error(e.data.bad); w.terminate(); here(); } else take(e.data); }; w.onerror = e => { if (e.preventDefault) e.preventDefault(); w.terminate(); here(); };
      bench = d => w.postMessage(d);
    } catch { const b = Dented.bench(take); bench = d => setTimeout(b, 0, d); }
  }
  // after loading a mesh lives on the graphics chip alone (city.js: release); here it is read back once
  const fetch_ = b => { if (b.storage && b.storage.byteLength) return; const { gl } = dev, s = new ArrayBuffer(b.numBytes), at = gl.COPY_READ_BUFFER; gl.bindBuffer(at, b.impl.bufferId); gl.getBufferSubData(at, 0, new Uint8Array(s)); gl.bindBuffer(at, null); b.storage = s; };
  const arrays = (mesh, kind) => { const L = [mesh.vertexBuffer, mesh.indexBuffer[0]]; L.forEach(fetch_); const r = Fade.read(mesh); L.forEach(b => { b.storage = EMPTY; }); const n = r.n, c = new Uint8Array(n * 4), k = r.big > 1 ? 255 / r.big : 255; for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) c[i * 4 + j] = j < r.cs ? Math.round(r.vc[i * r.cs + j] * k) : 255; for (let i = 0; i < n * 3; i += 3) { const l = 1 / (Math.hypot(r.vn[i], r.vn[i + 1], r.vn[i + 2]) || 1); r.vn[i] *= l; r.vn[i + 1] *= l; r.vn[i + 2] *= l; } /* some are bytes */ return { kind, vp: r.vp, vn: r.vn, vc: c, ix: r.ix }; };
  // The car's meshes as lists, taken while the game loads and they are still in memory: read back from the chip later, each of them made the page wait for the picture being drawn
  let took = null; Wreck.gather = function* () { if (!o || given) return; const L = []; for (const k of KINDS) { L.push(arrays((kin[k] || o.kinds[k]).mesh, k)); yield; } const shade = arrays((kin.shade || o.shade).mesh, 'gloss'); yield; Look.hurtTile(true); took = { L, shade }; };
  let sent = false; Wreck.settle = async () => { // a mesh at a time, with a breath between: nobody notices
    if (given || !o) return; given = true; hire(); const had = took, L = had ? had.L : [], rest = () => new Promise(r => setTimeout(r, 20)); took = null; if (!had) for (const k of KINDS) { L.push(arrays((kin[k] || o.kinds[k]).mesh, k)); await rest(); }
    if (!had) { Look.hurtTile(true); await rest(); } bench({ sources: L, shade: had ? had.shade : arrays((kin.shade || o.shade).mesh, 'gloss'), inner, rehearse: !Wreck.on }); sent = true; await rest();
    if (window.MODELS && MODELS.coupe_in && !inner) Load.model('coupe_in').then(glb => { inner = read(glb); bench({ inner }); seen.n = -1; }).catch(e => console.warn('wreck', e)).then(ask); else ask(); // what lies behind the panels: comes when all else has been loaded
  };
  const ask = () => { if (!Wreck.on && !rest && !coming) bench({ rest: true, turn }); };
  // the parts of coupe_in.glb as plain lists. Each node is named after its panel, or 'inner'
  function read(glb) {
    const v = new DataView(glb), n = v.getUint32(12, true), J = JSON.parse(new TextDecoder().decode(new Uint8Array(glb, 20, n))), at = 28 + n, T = { 5120: Int8Array, 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }, W = { SCALAR: 1, VEC3: 3, VEC4: 4 };
    const list = i => { const a = J.accessors[i], b = J.bufferViews[a.bufferView], A = T[a.componentType], w = W[a.type], st = (b.byteStride || A.BYTES_PER_ELEMENT * w) / A.BYTES_PER_ELEMENT, s = new A(glb.slice(at + b.byteOffset, at + b.byteOffset + b.byteLength)), r = new Float32Array(a.count * w), k = a.componentType === 5120 ? 1 / 127 : 1; for (let q = 0; q < a.count; q++) for (let c = 0; c < w; c++) r[q * w + c] = s[q * st + c] * k; return r; };
    return J.nodes.map(nd => { const p = J.meshes[nd.mesh].primitives[0]; return { kind: 'matte', part: P[nd.name] ?? Dented.INNER, vp: list(p.attributes.POSITION), vn: list(p.attributes.NORMAL), vc: list(p.attributes.COLOR_0), ix: Uint32Array.from(list(p.indices)) }; });
  }

  // ---------- what has changed since the last time
  const colour = (L, k, what) => { const a = k * 3, r = L ? [L[a], L[a + 1], L[a + 2]] : [0, 0, 0]; return r[0] + r[1] + r[2] > 0 ? r.map(v => Math.round(Math.sqrt(Math.min(1, v)) * 255)) : what; }; // the shader squares it again
  function news(D) {
    const jobs = [], E = D.dents, S = D.scrapes; let other = false;
    for (let j = Math.max(0, D.nd - 32); j < D.nd; j++) { const k = j % 32, a = k * 8; if (seen.dents[k] > E[a + 7] + 1e-6) seen.dents[k] = 0; const d = E[a + 7] - seen.dents[k]; if (d < .002) continue; seen.dents[k] = E[a + 7]; jobs.push({ dent: { x: E[a], y: E[a + 1], z: E[a + 2], nx: E[a + 3], nz: E[a + 5], radius: E[a + 6], depth: d, kind: D.kind[k] } }); }
    for (let j = Math.max(0, D.ns - 32); j < D.ns; j++) {
      const k = j % 32, a = k * 8; let d = 0; for (let q = 0; q < 8; q++) d = Math.max(d, Math.abs(S[a + q] - seen.ends[a + q]) * (q > 5 ? 2 : 1)); if (d < .08) continue; for (let q = 0; q < 8; q++) seen.ends[a + q] = S[a + q];
      jobs.push({ scrape: { x0: S[a], y0: S[a + 1], z0: S[a + 2], x1: S[a + 3], y1: S[a + 4], z1: S[a + 5], width: S[a + 6], deep: S[a + 7] }, tint: colour(D.tint, k, STONE), stick: D.tint && D.tint[k * 3] + D.tint[k * 3 + 1] + D.tint[k * 3 + 2] > 0 ? .55 : .35 });
    }
    for (let i = 0; i < 20; i++) if (D.part[i] !== seen.part[i] || D.part[i] === 1 && Math.abs(D.open[i] - seen.open[i]) > .03) { seen.part[i] = D.part[i]; seen.open[i] = D.open[i]; other = true; }
    let glass = null; for (let i = 0; i < 4; i++) if (D.glass[i] > seen.glass[i] + (i ? 0 : .08) || D.glass[i] >= 1 && seen.glass[i] < 1) { seen.glass[i] = D.glass[i]; other = true; if (!i) glass = { much: D.glass[0], x: D.crack[0], struck: D.crack[1] > .92 }; }
    return jobs.length || other ? { jobs, glass } : null;
  }

  Wreck.step = (dt, car, seat) => {
    const D = car.D; if (!o || !D) return; if (D.whole) { if (Wreck.on) fresh(); if (coming) on(D); if (road.size) lying(); return; }
    if (!given) Wreck.settle(); Wreck.on = true;
    if (rest || coming && coming.rest) { while (coming && coming.rest) on(D); if (rest) { const S = rest; rest = null; change(S, D); } } // the first blow
    if (D.n !== seen.n && sent) {
      seen.n = D.n; const w = news(D); if (w) { begin(w.jobs, D); if (w.glass) { bench({ pane: w.glass, turn }); w.glass = null; } if (waiting) waiting.jobs.push(...w.jobs); else waiting = w; }
    }
    if (shown) fold(D, dt);
    if (waiting && !busy) {
      const w = waiting; waiting = null; busy = true;
      bench({ ...w, turn, state: { part: Array.from(D.part), open: Array.from(D.open), lean: Array.from(D.lean || []), glass: Array.from(D.glass), place: D.place && Array.from({ length: 20 }, (_, i) => D.place(i)) } });
    }
    if (coming) on(D); swing(dt, car); lying(); if (!slack) fin(D); if (seat) inside(D);
    for (const w of [P.doorL, P.doorR]) if (hung.has(w)) hung.get(w).e.enabled = !seat; // the driver sees the lining of the cabin there; the pushed-in skin would come out through it
  };

  // ---------- with the blow: the metal folds, the parts let go
  const gone = new Uint8Array(32); // parts that lie on the road: no blow to the car moves them
  const folding = [], FOLD = .18, LEAST = .035, DEEP = 1.19; let slack = false, share = 1; // blows whose metal is still on its way; how long it takes where nothing moves in, and at least, s; at the deepest moment, before it springs back, the outline has done .84 of its way, and there the metal is done; parts have let go and still hang on the car
  // The outline that others touch follows the car's way into the thing (damage.js: give). How much of the last bend it still lacks, in metres
  const lacks = D => { if (!D.soft) return 0; let m = 0; for (let i = 0; i < D.ux.length; i++) m = Math.max(m, Math.hypot(D.ux[i] - D.ex[i], D.uz[i] - D.ez[i])); return m; };
  // which part of the way that is left the metal has gone in the last picture: wheels and wing lean along (main.js: stand)
  Wreck.follow = D => shown && D.n !== seen.n ? 0 : share;
  function begin(jobs, D) {
    if (!shown) return; slack = true;
    for (const { dent } of jobs) if (dent) folding.push({ rec: Dented.push(shown.r, dent, gone), at: 0, t: 0, idle: 0, left: 9, from: Math.max(.01, lacks(D)) });
  }
  function fold(D, dt) {
    let least = 1, was = 1; const left = folding.length ? lacks(D) : 0;
    for (let i = 0; i < folding.length; i++) {
      const q = folding[i]; if (!q.rec.m) { Dented.lean(shown.r, q.rec); least = was = 0; continue; } // the picture after the blow: now it begins to move
      q.t += dt; q.idle = left < q.left - 1e-5 ? 0 : q.idle + dt; q.left = left; // the car moves in, and the metal with it; where nothing moves in, it goes by itself
      const to = Math.max(q.at, Math.min(1, q.t / LEAST, Math.max((1 - left / q.from) * DEEP, q.idle > .03 ? q.at + dt / FOLD : 0))), b = to > .985 ? 1 : to; Dented.move(shown.r, q.rec, q.at, b, shown.dirty); was = Math.min(was, q.at); q.at = b; least = Math.min(least, b);
    }
    share = was < 1 ? (least - was) / (1 - was) : 1; for (let i = folding.length - 1; i >= 0; i--) if (folding[i].at >= 1) folding.splice(i, 1);
    if (slack && least > .45) { slack = false; for (let w = P.lampFL; w <= P.lampRR; w++) if (D.part[w] > 1) unlit(shown, w); for (let w = 0; w < 20; w++) if (D.part[w] > 1) detach(w, D); if (Wreck.changed) Wreck.changed(); }
    refresh(shown);
  }
  function unlit(S, w) { // a lamp goes out in the same instant
    const u = new Uint8Array(S.r.points), c = w < P.lampRL ? [70, 72, 74] : [38, 5, 6];
    for (const k of [2, 3]) { const L = S.r.lists[k]; for (let q = 0; q < L.runs.length; q += 3) if (L.runs[q] === w) for (let j = L.runs[q + 1], end = j + L.runs[q + 2]; j < end; j++) { const i = L.index[j], o = i * Dented.STRIDE + 20; u[o] = c[0]; u[o + 1] = c[1]; u[o + 2] = c[2]; S.dirty[i / Dented.PAGE | 0] = 1; } }
  }
  const whose = (w, D) => { const L = [w]; for (const k in Dented.COUPE.sits) if (Dented.COUPE.sits[k] === w && D.part[k] < 2) L.push(+k); return L; }; // a plate goes with its bumper
  // takes the triangles of these parts out of a body; gives back those of the painted sheets and of what is dull
  function cut(S, parts) {
    const out = [null, null];
    S.r.lists.forEach((L, i) => {
      const got = []; for (let k = 0; k < L.runs.length; k += 3) if (L.runs[k + 2] && parts.includes(L.runs[k])) { const from = L.runs[k + 1], n = L.runs[k + 2]; if (i < 2) got.push(L.index.slice(from, from + n)); L.index.fill(0, from, from + n); L.runs[k + 2] = 0; const m = S.mesh[KINDS[i]]; if (m) write(m.indexBuffer[0], from * 4, new Uint8Array(L.index.buffer, from * 4, n * 4)); }
      if (got.length) { const all = out[i] = new Uint32Array(got.reduce((a, q) => a + q.length, 0)); let n = 0; for (const q of got) { all.set(q, n); n += q.length; } }
    });
    return out;
  }
  function detach(w, D) {
    if (w === P.spoiler || w >= P.lampFL && w <= P.lampRR) return; const lost = D.part[w] === 3; if (lost && gone[w] || !lost && hung.has(w)) return;
    const on_ = whose(w, D), h = hung.get(w), hinge = h || Dented.COUPE.hinge(w, D.lean ? D.lean[w] : 0), at = lost ? D.place && D.place(w) || Dented.COUPE.place(w) : hinge.at; let e;
    if (coming && coming.S) cut(coming.S, on_);
    if (h) { hung.delete(w); e = new pc.Entity('part'); h.e.setLocalRotation(pc.Quat.IDENTITY); h.e.setLocalPosition(h.at[0] - at[0], h.at[1] - at[1], h.at[2] - at[2]); h.e.reparent(e); }
    else {
      const L = cut(shown, on_), S = shown; if (!L[0] && !L[1]) return; S.users++; e = new pc.Entity('part'); const c = new pc.Entity('of the body');
      c.addComponent('render', { meshInstances: L.map((ix, i) => ix && new pc.MeshInstance(solid(S.vb, S.r.count, ix), i ? mats.matte : mats.gloss)).filter(Boolean), castShadows: false }); for (const m of c.render.meshInstances) m.drawBucket = 200; c.of = S; c.setLocalPosition(-at[0], -at[1], -at[2]); e.addChild(c);
    }
    if (lost) { gone[w] = 1; off.set(w, { part: w, e }); } else { o.body.addChild(e); e.setLocalPosition(at[0], at[1], at[2]); hung.set(w, { a: 0, v: 0, e, at, axis: new pc.Vec3(...hinge.axis) }); }
  }

  // ---------- what comes back from the bench goes to the graphics chip, a step a picture, and then takes over
  function take(r) {
    if (r.turn !== turn) return; if (r.top) { if (r.whole) Wreck.whole = r.top; else Wreck.top = r.top; return; } if (r.pane) { Look.crackPicture(r.pane); mats.glass.setParameter('hu_much', 1); Cabin.crack(true); return; } if (r.rest && (Wreck.on || rest)) return;
        coming = { rest: !!r.rest, S: null, go: null }; coming.go = build(r); if (r.rest) rehearse(r);
  }
  function on(D) {
    if (!coming.done) { const q = coming.go.next(); if (!q.done) return; coming.done = q.value; } if (folding.length && !coming.rest) return; // the metal comes to rest first
    const S = coming.done, first = coming.rest; coming = null; if (first) { rest = S; return; } busy = false;
    if (waiting) for (const { dent } of waiting.jobs) if (dent) { const q = Dented.push(S.r, dent, gone); Dented.move(S.r, q, 0, 1, S.dirty); } // struck again meanwhile: the worker does not know of it yet
    change(S, D);
  }
  // the quick push on a small part of the car, many times on little: the machine learns it before it is needed, and no picture is late for it (5 000 points at a time took a phone that saves its battery 45 ms, 36 times over)
  function rehearse(r) { const m = 1000, R = { points: r.points.slice(0, m * Dented.STRIDE), of: r.of.slice(0, m), hem: r.hem.slice(0, m), count: m, lists: r.lists.slice(0, 2).map(L => ({ index: L.index.filter((_, i) => { const t = i - i % 3; return L.index[t] < m && L.index[t + 1] < m && L.index[t + 2] < m; }) })) }, none = new Uint8Array(32), dirty = new Uint8Array(9); let n = 0; const go = () => { if (n > 71 || Wreck.on) return; const q = Dented.push(R, { x: .2, y: .45, z: -2.28, nx: 0, nz: 1, radius: .5, depth: .12, kind: [1, 2, 0][n++ % 3] }, none); Dented.lean(R, q); Dented.move(R, q, 0, .5, dirty); Dented.move(R, q, .5, 0, dirty); /* one kind a time: all three held a picture up, and the drive has just begun */ setTimeout(go, 60); }; setTimeout(go, 60); }
  function change(S, D) {
    const { r } = S, old = shown; shown = S;
    for (const k of KINDS) {
      const mi = o.kinds[k], L = r.lists[KINDS.indexOf(k)], mesh = S.mesh[k]; if (!kin[k]) kin[k] = { mesh: mi.mesh, material: mi.material, bucket: mi.drawBucket };
      mi.mesh = mesh; if (mats[k] && mi.material !== mats[k]) mi.material = mats[k]; Cabin.swap(kin[k].mesh, { mesh, all: L.index.length, out: L.seen });
    }
    if (r.crack) { mats.glass.setParameter('hu_much', 1); Cabin.crack(true); }
    if (S.shade) { if (!kin.shade) kin.shade = { mesh: o.shade.mesh }; else o.shade.mesh.destroy(); o.shade.mesh = S.shade; }
    for (const q of r.pieces) q.state === 3 ? loosen(q) : D.part[q.part] === 2 ? hang(q) : q.mesh.destroy(); // one that hung when the worker began may lie on the road by now
    for (let w = 0; w < 20; w++) if (D.part[w] > 1 && !slack) { if (hung.has(w) || gone[w]) cut(S, whose(w, D)); else detach(w, D); }
    refresh(S); r.pieces = []; r.crack = r.shade = null; if (old) letGo(old); Wreck.ms = r.ms; if (Wreck.changed) Wreck.changed();
  }
  const thing = (q, parent) => { const e = new pc.Entity('part ' + Dented.PARTS[q.part]), mi = new pc.MeshInstance(q.mesh, mats.gloss); e.addComponent('render', { meshInstances: [mi], castShadows: false }); mi.drawBucket = 200; parent.addChild(e); return e; };
  const drop = h => { // an entity takes its meshes along when nobody else draws them; the points of the body stay with the body
    if (h.shadow) { o.app.scene.layers.getLayerById(pc.LAYERID_WORLD).removeShadowCasters(h.shadow); for (const mi of h.shadow) mi.destroy(); }
    const of = h.e.findComponents('render').map(c => [c, c.entity.of]).filter(q => q[1]); for (const [c, S] of of) { for (const mi of c.meshInstances) mi.mesh.vertexBuffer = null; S.users--; }
    h.e.destroy(); for (const [, S] of of) if (S.old) letGo(S);
  };

  // ---------- parts that hang: each turns about what still holds it, driven by its weight, the wind and the way the car moves
  function hang(q) { const h = hung.get(q.part) || { a: 0, v: 0 }; if (h.e) drop(h); h.e = thing(q, o.body); h.at = q.at; h.e.setLocalPosition(q.at[0], q.at[1], q.at[2]); h.axis = new pc.Vec3(...q.axis); hung.set(q.part, h); }
  const Q = new pc.Quat();
  function swing(dt, car) {
    const D = car.D, v = Math.abs(car.speed || 0), jolt = car.wheels ? Math.max(car.wheels[0].jolt || 0, car.wheels[1].jolt || 0) : 0, h_ = Math.min(dt, .033);
    for (const [w, h] of hung) {
      if (D.part[w] !== 2) { if (slack) continue; /* torn off by the blow that is just happening: detach() takes it over */ drop(h); hung.delete(w); continue; }
      const open = Math.max(.08, D.open[w]), t = performance.now() / 1000; let want = open, k = 160, c = 9, push = 0;
      if (w === P.bonnet) { want = open * Dented.LID * (.8 + .2 * Math.sin(t * 1.3)) + Math.min(.55, v * v * .0011); k = 70; push = Math.sin(t * 31) * v * .10 + jolt * 9; } // the wind gets under it
      else if (w === P.lid) { k = 90; push = Math.sin(t * 27) * v * .04 + jolt * 9; }
      else if (w === P.doorL || w === P.doorR) { const s = w === P.doorL ? -1 : 1; want = open + Math.max(-.2, Math.min(.5, (car.gLat || 0) * s * -.35)); k = 24; c = 4; push = -v * v * .012; }
      else if (w === P.bumperF || w === P.bumperR) { const low = Math.min(reach(w), .03 + Math.max(0, open - .20) * .60) /* a cover that has only let go in part sags a hand's breadth, it does not drop to the road */; want = Math.min(low, .012 + Math.max(0, open - .20) * .62); k = 260; c = 7; push = (Math.sin(t * 53) + Math.sin(t * 37.7)) * Math.min(1, v * .2) * 3 + jolt * 14; if (h.a > low) { h.a = low; h.v *= -.35; } }
      else if (w >= P.wingFL && w <= P.wingRR) { want = open * .3; k = 220; push = jolt * 8 + Math.sin(t * 33) * v * .04; } // a wing is stiff and still bolted to the pillar
      else { want = w === P.mirrorL || w === P.mirrorR ? .56 : open; /* on its cable and half its foot: low, but still in the driver's view */ k = 60; c = 2.2; push = (car.gLat || 0) * 14 + Math.sin(t * 23) * v * .5 + jolt * 20; }
      const n = 3, d = h_ / n; for (let i = 0; i < n; i++) { h.v += ((want - h.a) * k - h.v * c + push) * d; h.a += h.v * d; } if (h.a < 0) { h.a = 0; h.v *= -.3; } h.a = Math.min(h.a, 1.5);
      if (w === P.doorL || w === P.doorR) { const most = Damage.room(D, h.at[0], h.at[2], 1.25, w === P.doorL ? -1 : 1, h.a); if (h.a > most) { h.a = most; h.v = Math.min(0, h.v); } } // it rests against the car beside it, not in it
      Q.setFromAxisAngle(h.axis, h.a * R2D); h.e.setLocalRotation(Q);
    }
  }
  // from the seat: mirrors that hang, windows that are out
  function inside(D) { const a = i => D.part[i] === 3 ? 9 : D.part[i] === 2 ? (hung.has(i) ? Math.max(.01, hung.get(i).a) : .3) : 0; Cabin.broken(a(P.mirrorL), a(P.mirrorR), D.glass[2] >= 1 ? 1 : 0, D.glass[3] >= 1 ? 1 : 0); }
  const reach = w => w === P.bumperF ? .195 : .285; // a bumper that hangs by one end touches the road with the other at this angle

  // ---------- parts on the road
  function loosen(q) {
    const w = q.part; gone[w] = 1; if (hung.has(w)) { drop(hung.get(w)); hung.delete(w); } if (off.has(w)) drop(off.get(w)); off.delete(w);
    for (const h of road.values()) if (h.part === w && h.rough) { const e = thing(q, o.app.root); e.setPosition(h.e.getPosition()); e.setRotation(h.e.getRotation()); e.setLocalScale(h.e.getLocalScale()); drop(h); h.e = e; h.rough = false; h.shadow = shade(e); return; } // it lies there already, taken off in a hurry
    off.set(w, { part: w, e: thing(q, o.app.root) }); off.get(w).e.enabled = false;
  }
  // it throws a shadow with the simple material of the car's own shadow: that program is there already
  function shade(e) {
    const L = []; for (const c of e.findComponents('render')) for (const mi of c.meshInstances) { const m = new pc.MeshInstance(mi.mesh, o.shade.material, c.entity); m.castShadow = true; m.cull = false; L.push(m); }
    o.app.scene.layers.getLayerById(pc.LAYERID_WORLD).addShadowCasters(L); return L;
  }
  const VQ = new pc.Quat();
  function lying() {
    if (!window.Damage || !Damage.loose) return; const now = new Set();
    for (const b of Damage.loose) {
      if (!b.on || b.type !== 'coupe' && !(o.car && b.of === o.car.D)) continue; const key = b.id; let h = road.get(key);
      if (!h) {
        const q = b.part === P.spoiler ? { e: wing() } : off.get(b.part); if (!q) continue; off.delete(b.part); if (!q.e.parent) o.app.root.addChild(q.e); q.e.enabled = true;
        h = { e: q.e, part: b.part, rough: b.part !== P.spoiler && !!q.e.children.length, shadow: shade(q.e) }; road.set(key, h);
      }
      now.add(key); h.e.setPosition(b.p[0], b.p[1], b.p[2]); h.e.setRotation(VQ.set(b.q[0], b.q[1], b.q[2], b.q[3])); const f = b.flat ? .35 : 1; if (h.f !== f) h.e.setLocalScale(1, h.f = f, 1);
    }
    for (const [k, h] of road) if (!now.has(k)) { drop(h); road.delete(k); }
  }
  // The wing: on the car it leans when a neck gives way; on the road it is drawn from the same two meshes
  function wing() { const e = new pc.Entity('part spoiler'), m = Dented.COUPE.place(P.spoiler); for (const s of [o.blade, o.neck]) { const c = new pc.Entity(), a = s.render.meshInstances[0]; c.addComponent('render', { meshInstances: [new pc.MeshInstance(a.mesh, a.material)], castShadows: false }); c.setLocalPosition(-m[0], -m[1], -m[2]); e.addChild(c); } return e; }
  let leant = -1;
  function fin(D) {
    const s = D.part[P.spoiler], a = s === 3 ? 9 : s ? (D.lean && D.lean[P.spoiler] < 0 ? 1 : -1) * (s === 1 ? D.open[P.spoiler] * .25 : .16 + D.open[P.spoiler] * .2) : 0; if (a === leant) return; leant = a; const h = o.fin; h.enabled = s !== 3;
    if (s !== 3) { h.setLocalEulerAngles(0, 0, a * R2D); h.setLocalPosition(Math.sin(a) * .8, .8 - .8 * Math.cos(a) - Math.abs(a) * .12, 0); }
  }

  // ---------- whole again
  const scrap = S => { if (S.shade) S.shade.destroy(); for (const q of S.r.pieces) if (q.mesh) q.mesh.destroy(); letGo(S); };
  function fresh() {
    turn++; busy = false; waiting = null; if (coming) { while (!coming.go.next().done); scrap(coming.S); coming = null; } gone.fill(0); folding.length = 0; slack = false; share = 1; Wreck.on = false; Wreck.top = null; seen.n = -1; for (const k of ['dents', 'ends', 'part', 'open', 'glass']) seen[k].fill(0);
    for (const k of KINDS) if (kin[k]) { const mi = o.kinds[k]; mi.mesh = kin[k].mesh; mi.material = kin[k].material; Cabin.swap(kin[k].mesh, null); }
    if (window.Damage && Damage.loose) for (const b of Damage.loose) if (b.on && (b.type === 'coupe' || o.car && b.of === o.car.D)) b.on = false; lying(); // what has been put back on the car does not lie on the road as well
    if (shown) letGo(shown); shown = null; if (kin.shade) { const m = o.shade.mesh; o.shade.mesh = kin.shade.mesh; m.destroy(); kin.shade = null; }
    for (const L of [hung, off]) { for (const h of L.values()) drop(h); L.clear(); } leant = -1; o.fin.enabled = true; o.fin.setLocalEulerAngles(0, 0, 0); o.fin.setLocalPosition(0, 0, 0);
    mats.glass.setParameter('hu_much', 0); Cabin.crack(false); Cabin.broken(0, 0, 0, 0); kin = {}; if (bench) { bench({ fresh: true }); ask(); } if (Wreck.changed) Wreck.changed();
  }
  Wreck.mend = car => { if (car.D) car.D.mend(); if (Wreck.on) fresh(); };
  // a lamp burns as long as it sits in its place or only stands askew
  Wreck.burns = (x, front) => !Wreck.on || seen.part[(front ? P.lampFL : P.lampRL) + (x < 0 ? 0 : 1)] < 2;
  Wreck.lamps = list => list.filter(q => Math.abs(q.p[0]) < .02 || Wreck.burns(q.p[0], !q.red));
  Wreck.debug = () => ({ folding, slack, seen, hung, road, off, kin, get busy() { return busy || !!coming; }, get shown() { return shown; }, get rest() { return rest; }, mats, bench });
}
