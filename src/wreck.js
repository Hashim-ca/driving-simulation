// Wreck: shows on the player's car what car.D (damage.js) says has happened to it. The bending itself is dented.js, done in a worker, so that a crash costs the page no more than handing the
// new points to the graphics chip. A whole car is drawn from its own model as ever and costs nothing here.
//
//   Wreck.init({ app, body, player, kinds, blade, neck, shade, coloured })   kinds: the MeshInstances of the car by name; shade: the one that throws the shadow; coloured: () => the paint
//   Wreck.settle()                a quiet moment: the worker gets the car, so that the first crash finds everything ready
//   Wreck.step(dt, car, seat)     every picture
//   Wreck.mend(car)               the car from before
//   Wreck.lamps(list)             those of a list of lamps (Look.lampsOf) that still burn
//   Wreck.on                      true while anything is broken
const Wreck = { on: false }; if (typeof window !== 'undefined') window.Wreck = Wreck;
{
  const KINDS = Dented.KINDS, P = Dented.P, STONE = [150, 145, 136], GREY = [96, 98, 100], R2D = 180 / Math.PI;
  const EMPTY = new ArrayBuffer(0);
  let o = null, dev, fmt, mats, kin = {}, first = null, given = false, busy = false, turn = 0, shown = false, inner = null;
  const seen = { n: -1, dents: new Float32Array(32), ends: new Float32Array(32 * 8), part: new Uint8Array(20), open: new Float32Array(20), glass: new Float32Array(4) };
  const hung = new Map(), road = new Map(), off = new Map(); // parts that hang on the car, bodies on the road by number, parts that came off and wait for their body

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

  // ---------- the bench: in a worker, or here if there is none
  let bench = null;
  function hire() {
    if (bench) return;
    try {
      const w = new Worker(URL.createObjectURL(new Blob([`const Dented = (${denting})(); const work = Dented.bench((r, L) => postMessage(r, L)); onmessage = e => { try { work(e.data); } catch (x) { postMessage({ bad: String(x && x.stack || x) }); } };`], { type: 'text/javascript' })));
      const here = () => { const b = Dented.bench(take); bench = d => setTimeout(b, 0, d); given = sent = busy = false; seen.n = -1; for (const k of ['dents', 'ends', 'part', 'open', 'glass']) seen[k].fill(0); Wreck.settle(); };
      w.onmessage = e => { if (e.data.bad) { console.error(e.data.bad); w.terminate(); here(); } else take(e.data); }; w.onerror = e => { if (e.preventDefault) e.preventDefault(); w.terminate(); here(); };
      bench = d => w.postMessage(d);
    } catch { const b = Dented.bench(take); bench = d => setTimeout(b, 0, d); }
  }
  // after loading a mesh lives on the graphics chip alone (city.js: release); here it is read back once
  const fetch_ = b => { if (b.storage && b.storage.byteLength) return; const { gl } = dev, s = new ArrayBuffer(b.numBytes), at = gl.COPY_READ_BUFFER; gl.bindBuffer(at, b.impl.bufferId); gl.getBufferSubData(at, 0, new Uint8Array(s)); gl.bindBuffer(at, null); b.storage = s; };
  const arrays = (mesh, kind) => { const L = [mesh.vertexBuffer, mesh.indexBuffer[0]]; L.forEach(fetch_); const r = Fade.read(mesh); L.forEach(b => { b.storage = EMPTY; }); const n = r.n, c = new Uint8Array(n * 4), k = r.big > 1 ? 255 / r.big : 255; for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) c[i * 4 + j] = j < r.cs ? Math.round(r.vc[i * r.cs + j] * k) : 255; for (let i = 0; i < n * 3; i += 3) { const l = 1 / (Math.hypot(r.vn[i], r.vn[i + 1], r.vn[i + 2]) || 1); r.vn[i] *= l; r.vn[i + 1] *= l; r.vn[i + 2] *= l; } /* some are bytes */ return { kind, vp: r.vp, vn: r.vn, vc: c, ix: r.ix }; };
  let sent = false; Wreck.settle = async () => { // a mesh at a time, with a breath between: nobody notices
    if (given || !o) return; given = true; hire(); const L = [], rest = () => new Promise(r => setTimeout(r, 20)); for (const k of KINDS) { L.push(arrays((kin[k] || o.kinds[k]).mesh, k)); await rest(); }
    Look.hurtTile(true); await rest(); bench({ sources: L, shade: arrays((kin.shade || o.shade).mesh, 'gloss'), inner, rehearse: !Wreck.on }); sent = true; await rest();
    if (window.MODELS && MODELS.coupe_in && !inner) Load.model('coupe_in').then(glb => { inner = read(glb); bench({ inner }); seen.n = -1; }).catch(e => console.warn('wreck', e)); // what lies behind the panels: comes when all else has been loaded
  };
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
    const D = car.D; if (!o || !D) return; if (D.whole) { if (Wreck.on) fresh(); if (road.size) lying(); return; }
    if (!given) Wreck.settle(); Wreck.on = true;
    if (sent && D.n !== seen.n && !busy) { seen.n = D.n; const w = news(D); if (w) { busy = true; bench({ ...w, turn, state: { part: Array.from(D.part), open: Array.from(D.open), lean: Array.from(D.lean || []), glass: Array.from(D.glass), place: D.place && Array.from({ length: 20 }, (_, i) => D.place(i)) } }); } }
    swing(dt, car); lying(); fin(D); if (seat) inside(D);
  };

  // ---------- what comes back from the bench goes to the graphics chip
  function take(r) {
    busy = false; if (r.turn !== turn) return; const vb = new pc.VertexBuffer(dev, fmt, r.count, { data: r.points }), old = shown; shown = {};
    KINDS.forEach((k, i) => {
      const mi = o.kinds[k], L = r.lists[i], mesh = solid(vb, r.count, L.index); if (!kin[k]) kin[k] = { mesh: mi.mesh, material: mi.material, bucket: mi.drawBucket };
      mi.mesh = mesh; if (mats[k] && mi.material !== mats[k]) mi.material = mats[k]; shown[k] = mesh; Cabin.swap(kin[k].mesh, { mesh, all: L.index.length, out: L.seen });
    });
    shown.vb = vb; if (old) letGo(old); if (r.crack) { Look.crackPicture(r.crack); mats.glass.setParameter('hu_much', 1); Cabin.crack(true); }
    if (r.shade) { const m = new pc.Mesh(dev), s = r.shade; m.setPositions(s.p); m.setNormals(s.m); m.setColors32(s.c); m.setIndices(s.i); m.update(); if (!kin.shade) kin.shade = { mesh: o.shade.mesh }; else o.shade.mesh.destroy(); o.shade.mesh = m; }
    for (const q of r.pieces) q.state === 3 ? loosen(q) : hang(q); Wreck.ms = r.ms; if (Wreck.changed) Wreck.changed();
  }
  const letGo = s => { for (const k of KINDS) { s[k].vertexBuffer = null; s[k].destroy(); } s.vb.destroy(); };
  const thing = (q, parent) => { const e = new pc.Entity('part ' + Dented.PARTS[q.part]), mi = new pc.MeshInstance(solid(q.points, q.count, q.index), mats.gloss); e.addComponent('render', { meshInstances: [mi], castShadows: false }); mi.drawBucket = 200; parent.addChild(e); return e; };
  const drop = h => { const m = h.e.render.meshInstances[0].mesh; h.e.destroy(); if (m.vertexBuffer) m.destroy(); };

  // ---------- parts that hang: each turns about what still holds it, driven by its weight, the wind and the way the car moves
  function hang(q) { const h = hung.get(q.part) || { a: 0, v: 0 }; if (h.e) drop(h); h.e = thing(q, o.body); h.e.setLocalPosition(q.at[0], q.at[1], q.at[2]); h.axis = new pc.Vec3(...q.axis); hung.set(q.part, h); }
  const Q = new pc.Quat();
  function swing(dt, car) {
    const D = car.D, v = Math.abs(car.speed || 0), jolt = car.wheels ? Math.max(car.wheels[0].jolt || 0, car.wheels[1].jolt || 0) : 0, h_ = Math.min(dt, .033);
    for (const [w, h] of hung) {
      if (D.part[w] !== 2) { drop(h); hung.delete(w); continue; }
      const open = Math.max(.08, D.open[w]), t = performance.now() / 1000; let want = open, k = 160, c = 9, push = 0;
      if (w === P.bonnet) { want = open * Dented.LID * (.8 + .2 * Math.sin(t * 1.3)) + Math.min(.55, v * v * .0011); k = 70; push = Math.sin(t * 31) * v * .10 + jolt * 9; } // the wind gets under it
      else if (w === P.lid) { k = 90; push = Math.sin(t * 27) * v * .04 + jolt * 9; }
      else if (w === P.doorL || w === P.doorR) { const s = w === P.doorL ? -1 : 1; want = open + Math.max(-.2, Math.min(.5, (car.gLat || 0) * s * -.35)); k = 24; c = 4; push = -v * v * .012; }
      else if (w === P.bumperF || w === P.bumperR) { const low = h.low ?? (h.low = reach(w)); want = Math.min(low, .012 + Math.max(0, open - .20) * .62); k = 260; c = 7; push = (Math.sin(t * 53) + Math.sin(t * 37.7)) * Math.min(1, v * .2) * 3 + jolt * 14; if (h.a > low) { h.a = low; h.v *= -.35; } }
      else if (w >= P.wingFL && w <= P.wingRR) { want = open * .3; k = 220; push = jolt * 8 + Math.sin(t * 33) * v * .04; } // a wing is stiff and still bolted to the pillar
      else { want = w === P.mirrorL || w === P.mirrorR ? 1.15 : open; k = 60; c = 2.2; push = (car.gLat || 0) * 14 + Math.sin(t * 23) * v * .5 + jolt * 20; }
      const n = 3, d = h_ / n; for (let i = 0; i < n; i++) { h.v += ((want - h.a) * k - h.v * c + push) * d; h.a += h.v * d; } if (h.a < 0) { h.a = 0; h.v *= -.3; } h.a = Math.min(h.a, 1.5);
      Q.setFromAxisAngle(h.axis, h.a * R2D); h.e.setLocalRotation(Q);
    }
  }
  // from the seat: mirrors that hang, windows that are out
  function inside(D) { const a = i => D.part[i] === 3 ? 9 : D.part[i] === 2 ? (hung.has(i) ? Math.max(.01, hung.get(i).a) : .3) : 0; Cabin.broken(a(P.mirrorL), a(P.mirrorR), D.glass[2] >= 1 ? 1 : 0, D.glass[3] >= 1 ? 1 : 0); }
  const reach = w => w === P.bumperF ? .195 : .285; // a bumper that hangs by one end touches the road with the other at this angle

  // ---------- parts on the road
  function loosen(q) { if (hung.has(q.part)) { drop(hung.get(q.part)); hung.delete(q.part); } off.set(q.part, q); }
  const VQ = new pc.Quat();
  function lying() {
    if (!window.Damage || !Damage.loose) return; const now = new Set();
    for (const b of Damage.loose) {
      if (!b.on || b.type !== 'coupe' && !(o.car && b.of === o.car.D)) continue; const key = b.id; let h = road.get(key);
      if (!h) { const q = b.part === P.spoiler ? 'wing' : off.get(b.part); if (!q) continue; h = q === 'wing' ? { e: wing() } : { e: thing(q, o.app.root) }; if (q !== 'wing') off.delete(b.part); road.set(key, h); }
      now.add(key); h.e.setPosition(b.p[0], b.p[1], b.p[2]); h.e.setRotation(VQ.set(b.q[0], b.q[1], b.q[2], b.q[3])); const f = b.flat ? .35 : 1; if (h.f !== f) h.e.setLocalScale(1, h.f = f, 1);
    }
    for (const [k, h] of road) if (!now.has(k)) { if (h.e.children.length) h.e.destroy(); else drop(h); road.delete(k); }
  }
  // The wing: on the car it leans when a neck gives way; on the road it is drawn from the same two meshes
  function wing() { const e = new pc.Entity('part spoiler'), m = Dented.COUPE.place(P.spoiler); for (const s of [o.blade, o.neck]) { const c = new pc.Entity(), a = s.render.meshInstances[0]; c.addComponent('render', { meshInstances: [new pc.MeshInstance(a.mesh, a.material)], castShadows: false }); c.setLocalPosition(-m[0], -m[1], -m[2]); e.addChild(c); } o.app.root.addChild(e); return e; }
  let leant = -1;
  function fin(D) {
    const s = D.part[P.spoiler], a = s === 3 ? 9 : s ? (D.lean && D.lean[P.spoiler] < 0 ? 1 : -1) * (s === 1 ? D.open[P.spoiler] * .25 : .16 + D.open[P.spoiler] * .2) : 0; if (a === leant) return; leant = a; const h = o.fin; h.enabled = s !== 3;
    if (s !== 3) { h.setLocalEulerAngles(0, 0, a * R2D); h.setLocalPosition(Math.sin(a) * .8, .8 - .8 * Math.cos(a) - Math.abs(a) * .12, 0); }
  }

  // ---------- whole again
  function fresh() {
    turn++; busy = false; Wreck.on = false; seen.n = -1; for (const k of ['dents', 'ends', 'part', 'open', 'glass']) seen[k].fill(0);
    for (const k of KINDS) if (kin[k]) { const mi = o.kinds[k]; mi.mesh = kin[k].mesh; mi.material = kin[k].material; Cabin.swap(kin[k].mesh, null); }
    if (shown) letGo(shown); shown = false; if (kin.shade) { const m = o.shade.mesh; o.shade.mesh = kin.shade.mesh; m.destroy(); kin.shade = null; }
    for (const h of hung.values()) drop(h); hung.clear(); off.clear(); leant = -1; o.fin.enabled = true; o.fin.setLocalEulerAngles(0, 0, 0); o.fin.setLocalPosition(0, 0, 0);
    mats.glass.setParameter('hu_much', 0); Cabin.crack(false); Cabin.broken(0, 0, 0, 0); kin = {}; if (bench) bench({ fresh: true }); if (Wreck.changed) Wreck.changed();
  }
  Wreck.mend = car => { if (car.D) car.D.mend(); if (Wreck.on) fresh(); };
  // a lamp burns as long as it sits in its place or only stands askew
  Wreck.burns = (x, front) => !Wreck.on || seen.part[(front ? P.lampFL : P.lampRL) + (x < 0 ? 0 : 1)] < 2;
  Wreck.lamps = list => list.filter(q => Math.abs(q.p[0]) < .02 || Wreck.burns(q.p[0], !q.red));
  Wreck.debug = () => ({ seen, hung, road, off, kin, get busy() { return busy; }, mats, bench });
}
