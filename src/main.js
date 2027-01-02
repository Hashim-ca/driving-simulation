// SoMa Drive: engine setup, player, camera, controls, sound.
{
  const $ = id => document.getElementById(id), store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { if (window.phoneTest) return; try { localStorage.setItem(k, v); } catch { } } };
  const Q = new URLSearchParams(location.search), test = Q.has('test');
  const small = Math.min(innerWidth, innerHeight) < 620, reduce = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const PEOPLE = META.length, MODELS = window.MODELS || {}, INNER = MODELS.cabin || 0;
  const pace = Pace.make({ dpr: devicePixelRatio || 1, most: small ? 3 : 2, small, kept: test ? null : store.get('soma-pace5'), now: Date.now() }); // what this phone can do: pace.js, tune() below
  const beats = [0, 0, 0]; if (!test) { let was = 0; const count = t => { const g = t - was; was = t; if (g > 14 && g < 20) beats[0]++; else if (g > 30 && g < 36) beats[1]++; else if (g > 39 && g < 44.5) beats[2]++; if (state === 'load' || state === 'menu') requestAnimationFrame(count); }; requestAnimationFrame(count); } // the beat of the screen while the game loads: a phone that saves its battery never comes in under 30 ms
  let app, city, cam, sun, player, car, wheels = [], state = 'load', camMode = 0, muted = store.get('soma-mute') === '1', last = 0, acc = 0, alpha = 1;
  const input = { steer: 0, gas: 0, brake: 0, hand: 0 }, keys = {}, P = { x: 0, z: 0, yaw: 0, speed: 0 }, models = {}, groups = {}, crowd = [];
  const fail = e => { console.error(e); $('msg').className = 'say'; $('msg').textContent = 'The city did not load: ' + (e.message || e) + '. Reload to try again.'; };

  // ---------- loading. A phone closes the page when memory runs out, so nothing big is held twice: models are fetched, unpacked and sent to the
  // graphics chip a few at a time while the city is built in small steps, and every step hands the screen back after about 24 ms.
  const STEP = 24, stage = s => { if (window.STAGE) STAGE(s); }, pause = (() => { const c = new MessageChannel(), q = []; c.port1.onmessage = () => q.shift()(); return () => new Promise(r => { if (app) app.graphicsDevice.gl.flush(); q.push(r); c.port2.postMessage(0); }); })(); // flush: the graphics chip starts on what it has been sent, so uploads do not pile up in memory
  // The bar is made of shares of the waiting time, one for each kind of work (SHARES, estimated, not measured yet). Tracks run side by side, so each fills its own share
  const SHARES = { line: .14, city: .40, garage: .08, sky: .10, folk: .14, warm: .14 }, done = {}, bar = (k, v) => { done[k] = Math.max(done[k] || 0, Math.min(1, v)); let x = 0; for (const n in done) x += done[n] * SHARES[n]; PROGRESS(x); }; Load.tell = v => bar('line', v);
  // runs a generator in slices of STEP; numbers it yields are the share done of kind k, from a to b. A promise it yields is waited for (a worker, a file)
  async function steps(gen, k, a = 0, b = 1) { let t = performance.now(); for (; ;) { const s = gen.next(); if (s.done) { if (k) bar(k, b); return s.value; } if (s.value && s.value.then) { await s.value; t = performance.now(); continue; } if (k && typeof s.value === 'number') bar(k, a + (b - a) * s.value); if (performance.now() - t > STEP) { await pause(); t = performance.now(); } } }
  // The programs for the graphics chip are begun with everything else, one small step at a time between the slices of the others, or alone while all of them wait (shaders.js). warm() does the rest
  let early = { next: () => ({ done: true }) }; async function programs() { while (state === 'load' && !early.over) { const s = early.next(); if (s.done) return; if (s.value) await new Promise(r => setTimeout(r, s.value === 2 ? 30 : 8)); else await pause(); } }
  let idle = false; async function shapes() { const g = window.Detail && Detail.early ? Detail.early() : null; idle = !!g; while (idle && !g.next().done) await new Promise(r => setTimeout(r, 6)); } // while the page has nothing to do but wait for the city
  function loadModels(res) { // each model as it comes: what it is needed for later is kept, the rest only lives on the graphics chip
    return Load.models(async (n, glb) => {
      if (n === 'cabin') return inner.give(glb); await pause(); res[n] = await container(n, glb); City.free(glb);
      if (!/^(p\d|coupe$|bird|dog|train)|_(lo|mid)$/.test(n) && !(PAINT[n] && !MODELS[n + '_lo'])) for (const q of res[n].renders) q.resource.meshes.forEach(City.drop); /* the others are read back later */ await pause();
    });
  }
  // The driver's cabin: a drive begins in the seat, so it is built beside everything else. Without its file, or if that takes too long, the drive begins behind the car
  const fonts = () => document.fonts && Promise.race([Promise.resolve(window.FONTS), new Promise(r => setTimeout(r, 8000))]), inner = { ms: 4000 }; inner.file = new Promise(r => inner.give = r);
  const cabinFile = async () => { const glb = !test && await inner.file; inner.file = null; return glb || Load.model('cabin'); };
  const container = (name, buf) => new Promise((ok, no) => {
    const a = new pc.Asset(name, 'container', { url: name + '.glb', filename: name + '.glb', contents: buf }); a.on('error', e => no(new Error(name + ': ' + e))); app.assets.add(a); a.on('load', () => {
      const r = a.resource; app.assets.remove(a); app.loader.clearCache(a.getFileUrl(), 'container'); /* it would keep every model file's leavings for good */ a.file.contents = null; for (const q of r.animations) for (const d of [...q.resource._inputs, ...q.resource._outputs]) d._data = d._data.slice(); // the clips were windows on the whole file, and so are the triangle lists
      Tex.glb(r); for (const q of r.renders) for (const m of q.resource.meshes) { if (m.skin && !m.boneAabb) m._initBoneAabbs(); for (const b of m.indexBuffer) if (b && ArrayBuffer.isView(b.storage)) b.storage = b.storage.slice(); } ok(r);
    }); app.assets.load(a);
  });

  // ---------- cars drawn with instancing: one draw per model part and colour
  const SHARE = ['#eba61c', '#e8641b'], SCOOT = ['#dfe6db']; // rented mopeds: a warm yellow and an orange one; rented scooters: one white fleet (its colour is assumed)
  // the order of the colours is that of HUES in sim.js
  const PAINT = {
    sedan: ['#eceeee', '#0e1012', '#8e9499', '#3a3e42', '#1b2f49', '#c2c6c9'], suv: ['#f0f1f0', '#0d0f11', '#686d71', '#a7abae', '#1c3028', '#2a3c55'], hatch: ['#eceded', '#7d8488', '#223c5e', '#141619', '#b7bbbb', '#8c2a22'], cross: ['#f1f2f2', '#101214', '#83888b', '#861a1d', '#1e324d', '#b9bdbe'],
    boxy: ['#868b8c', '#0f1113', '#e4e3dd', '#37443a', '#7b8f98'], pickup: ['#e9eaea', '#131517', '#54585c', '#8d9296', '#22344e'], van: ['#f2f2f0', '#e6e4da', '#c9cccd', '#34373a', '#1c2c4a'],
    // white, silver, champagne, dark green, black, dark red, navy, beige, grey
    oldsedan: ['#e6e7e3', '#a9acac', '#a69a80', '#1f3a2e', '#15171a', '#541a1f', '#1c2a47', '#b7aa8e', '#5c6062'], oldhatch: ['#b1b4b4', '#e8e9e6', '#93201d', '#24467a', '#16181a', '#63686b', '#6f8fa6', '#b9a13a'],
    oldsuv: ['#a5a9a9', '#15171a', '#e6e7e4', '#26402f', '#5e1b20', '#9b907a', '#4a5c70', '#71675a'], oldpickup: ['#e6e5de', '#8a1d1a', '#1d2f55', '#17191b', '#a2a5a5', '#aa9c7e', '#2b6268'], oldvan: ['#e4e3dc', '#22335a', '#a89b80', '#4d1c1d', '#7e97a8', '#6d7072'], oldestate: ['#cfc4a4', '#5b4130', '#5a1c1e', '#1f2d4a', '#dedcd2', '#9b9d9b', '#6f7a4e'],
    robotaxi: ['#dee1e1'], robovan: ['#a8b9d1'], shuttle: ['#1b1c1e'], bus: ['#ffffff'], scooter: SCOOT, ebike: ['#ffffff'],
    stepvan: ['#dedcd2', '#56707a', '#44506a', '#6d7a5c'], boxtruck: ['#e6e7e3', '#2f6d8c', '#e6e5de', '#b5532f'], garbage: ['#3d6f78', '#66704a'], coach: ['#dee1e1', '#33383e', '#7d8a92', '#5a2630'], foodtruck: ['#3a747a', '#d9a13a', '#a83a32'], cart: ['#ffffff'], moped: SHARE, moped_r: SHARE,
    cyclist: ['#2b6f8f', '#1f2124', '#c9cdd0', '#a33a2a'], ebike_r: ['#e9ebec', '#1d1f22', '#7b2f2a'], scooter_r: SCOOT, scooter_h: SCOOT, cargobike: ['#2f3a45', '#7a5a2a'], dock: ['#ffffff'], kiosk: ['#ffffff'] };
  const WHEEL = { oldsedan: [-1.385, 1.285, .314, .637], oldhatch: [-1.235, 1.30, .303, .622], oldsuv: [-1.29, 1.33, .342, .637], oldpickup: [-1.59, 1.30, .335, .612], oldvan: [-1.83, 1.64, .362, .722], oldestate: [-1.42, 1.35, .312, .612], sedan: [-1.545, 1.42, .345, .678], suv: [-1.5, 1.4, .378, .678], hatch: [-1.39, 1.3, .35, .655], cross: [-1.545, 1.425, .375, .685], boxy: [-1.45, 1.42, .408, .686], pickup: [-1.9, 1.76, .42, .705], van: [-2.04, 1.7, .36, .731], robotaxi: [-1.5, 1.47, .372, .70], robovan: [-1.5, 1.5, .362, .72], shuttle: [-1.345, 1.345, .368, .685], bus: [-3.90, 3.30, .48, .605], stepvan: [-2.62, 1.90, .405, .775], boxtruck: [-2.83, 1.64, .405, .77], coach: [-4.43, 2.37, .52, .92], garbage: [-3.42, 1.42, .48, .83], foodtruck: [-2.62, 2.12, .385, .775] }; // front and rear axle, tyre radius, inner face
  const CART = [-9, 1.0, .265, .46]; // the patrol car: two wheels at the back; the one at the front stands in Wear.TWIN
  Wear.axles = WHEEL; const SEAT = { oldsedan: [-.36, .44, -.02], oldhatch: [-.35, .50, -.02], oldsuv: [-.37, .64, -.02], oldpickup: [-.36, .66, -.10], oldvan: [-.44, .80, -.92], oldestate: [-.35, .46, -.04], sedan: [-.37, .43, -.02], suv: [-.39, .62, .02], hatch: [-.36, .55, 0], cross: [-.39, .58, 0], boxy: [-.42, .74, .06], pickup: [-.42, .80, -.22], van: [-.42, .92, -1.02], garbage: [-.56, 1.32, -3.42], coach: [-.62, 1.52, -5.02], bus: [-.62, 1.12, -4.98], foodtruck: [-.50, 1.30, -2.02], stepvan: [-.50, 1.32, -1.78], boxtruck: [-.48, 1.20, -2.72], cart: [0, .64, .05] }, COAT = ['#23303f', '#5a5d60', '#7a2f2a']; // where the driver's hips are
  const lin = h => { const c = City.hex(h).map(v => v / 255); return new pc.Color(c[0], c[1], c[2]); };
  function flatten(res) { // glb -> list of {mesh, gloss} with node transforms applied
    const e = res.instantiateRenderEntity(), out = []; for (const r of e.findComponents('render')) for (const mi of r.meshInstances) out.push({ mesh: mi.mesh, name: r.entity.name }); return { ent: e, parts: out };
  }
  // Four levels of detail: the model itself, <name>_mid, <name>_lo and a coarse copy made here for far away. Which one is drawn goes by size on the screen as
  // seen from the camera, and each dissolves into the next (fade.js). All colours of a type go in one draw: the paint travels with each vehicle.
  const SOLID = /^#(eceeee|f0f1f0|eceded|f1f2f2|e9eaea|f2f2f0|0e1012|0d0f11|101214|141619|0f1113|131517|83888b|868b8c|7d8488|e4e3dd|861a1d|dee1e1|a8b9d1|1b1c1e|eba61c|e8641b|e6e7e3|e8e9e6|e6e7e4|e6e5de|e4e3dc|dedcd2|cfc4a4|93201d|8a1d1a|b9a13a|5b4130|6f7a4e|e6e4da|15171a|17191b|16181a|56707a|44506a|6d7a5c|2f6d8c|b5532f)$/; // plain colours; the rest are metallic
  const ROW = Wear.ROW, KIT = {}, SHOW = 262; // type -> levels, colours, shadow list. Past SHOW metres a car is 3 or 4 dots
  function* instanced() {
    const dev = app.graphicsDevice, fmt = Wear.format(dev), root = new pc.Entity('fleet'), mats = {}; app.root.addChild(root);
    const coat = (name, whole = false) => mats[name + whole] || (mats[name + whole] = Look.material(name === 'clear' ? 'glass' : name, { inst: true, inside: true, hurt: name === 'gloss', opacity: name === 'clear' ? .62 : 0, whole })); // look.js. The signs of the paint say more: red below zero = metallic, green = braking, blue = lamps off
    const list = (parts, cap, node, kind, cut = false) => { const data = new Float32Array(cap * ROW), vb = new pc.VertexBuffer(dev, fmt, cap, { usage: pc.BUFFER_DYNAMIC, data }), mis = parts.map(p => { const name = kind === 'cab' && p.name === 'glass' ? 'clear' : /^(gloss|matte|glass|lamps)$/.test(p.name) ? p.name : 'gloss', pane = name === 'clear' || name === 'glass', mi = new pc.MeshInstance(p.mesh, coat(name, !pane && !cut), node); if (!pane && !cut) mi.pair = [mi.material, coat(name)]; mi.setInstancing(vb); mi.instancingCount = 0; mi.cull = false; return mi; }); return { data, vb, mis, n: 0, cap, cut: 0, was: 0 }; };
    const mk = (key, parts, cap, kind) => { const e = new pc.Entity(key), dots = /\.far$/.test(key) /* a few points each and nearly always dissolving: one draw is worth more */, g = list(parts, cap, null, kind, dots); g.F = cap > 1 && !dots ? list(parts, Math.min(cap, 24), null, kind, true) : null; /* those that are dissolving just now, in the paint that can (fade.js) */ g.all = g.F ? g.mis.concat(g.F.mis) : g.mis; e.addComponent('render', { meshInstances: g.all, castShadows: false }); root.addChild(e); g.e = e; g.S = null; return groups[key] = g; }, rgb = h => City.hex(h).map(v => Math.pow(v / 255, 2.2));
    // where a paper under the wiper lies on the windscreen, on the kerb's side: straight through the triangles from the front, at two heights
    const screen = (parts, y0) => { const x = .36, z = [0, 0]; for (const p of parts) { const r = Fade.read(p.mesh), V = r.vp, I = r.ix; for (let i = 0; i < I.length; i += 3) { const code = r.cs > 3 ? Math.round(r.vc[I[i] * r.cs + 3] / r.big * 255) : 51; if (code > 43 && code < 59 && code !== 51) continue; /* a part that not every car has */ const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3, ux = V[b] - V[a], uy = V[b + 1] - V[a + 1], vx = V[c] - V[a], vy = V[c + 1] - V[a + 1], D = ux * vy - uy * vx; if (Math.abs(D) < 1e-7) continue; for (let k = 0; k < 2; k++) { const px = x - V[a], py = y0 + k * .12 - V[a + 1], u = (px * vy - py * vx) / D, v = (ux * py - uy * px) / D; if (u < 0 || v < 0 || u + v > 1) continue; const q = V[a + 2] + u * (V[b + 2] - V[a + 2]) + v * (V[c + 2] - V[a + 2]); if (q < z[k]) z[k] = q; } } Fade.free(r); } const dz = z[1] - z[0]; if (!z[0] || !z[1] || dz < 0 || dz > .5) return null; const l = Math.hypot(.12, dz), uy = .12 / l, uz = dz / l; return [x, y0 + .02 + uz * .016, z[0] + .02 * dz / .12 - uy * .016, uy, uz]; };
    for (const t in PAINT) { if (!models[t]) continue; yield; const len = Sim.TYPES[t] || 1.9, tiny = len < 3.1, long = len > 6.5, H = models[t].parts, mid0 = models[t + '_mid']?.parts, pane = mid0 && mid0.filter(p => p.name === 'glass'), solid = mid0 && mid0.filter(p => p.name !== 'glass'), mid = mid0 && [{ name: 'gloss', mesh: Look.join(solid) }, ...pane] /* with panes of their own there is a cabin behind them */, rooms = pane && pane.length ? 2 : 1, light = H.reduce((a, p) => a + p.mesh.primitive[0].count / 3, 0) < 9000, /* so few triangles need not be spared so soon */ own = models[t + '_lo']?.parts, lo = own || [{ mesh: Fade.thin(H, tiny ? .075 : long ? .22 : .12) }], far = tiny ? null : [{ mesh: Fade.thin(lo, long ? .6 : .34) }], few = long ? 14 : 0, kind = RIDE[t] ? 'cab' : mid ? 'lacquer' : 'plain';
      const L = [[mk(t + '.hi', H, tiny ? 60 : few || 30, kind), ...(tiny ? mid ? [9, 14] : [20, 27] : mid ? light ? [36, 46] : !small ? [28, 38] : rooms > 1 ? [16, 24] : [22, 31] : [38, 48])]]; if (mid) L.push([mk(t + '.mid', mid, few || 90, kind), ...(tiny ? [30, 40] : [50, 66])]); L.push([mk(t + '.lo', lo, few || (tiny ? 200 : 150), kind), ...(tiny ? [125, 155] : [108, 130])]); if (far) L.push([mk(t + '.far', far, few || 260, kind), 225, SHOW]);
      const S = list(lo, tiny ? 90 : few || 90, root, kind); for (const mi of S.mis) mi.castShadows = true; app.scene.layers.getLayerById(pc.LAYERID_WORLD).addShadowCasters(S.mis); L[0][0].S = S; // drawn and shadow casting vehicles are two lists: few are in both. The simple model, a few centimetres smaller so that it never speckles the finer ones, throws the shadow for all
      const b = [1e9, -1e9, 1e9, -1e9]; for (const p of H) { const q = p.mesh.aabb, c = q.center, h = q.halfExtents; b[0] = Math.min(b[0], c.x - h.x); b[1] = Math.max(b[1], c.x + h.x); b[2] = Math.min(b[2], c.z - h.z); b[3] = Math.max(b[3], c.z + h.z); } const box = [(b[0] + b[1]) / 2, (b[2] + b[3]) / 2, (b[1] - b[0]) / 2, (b[3] - b[2]) / 2, long ? 3.7 : tiny ? 1.9 : 2.4]; if (/^old/.test(t)) b.splice(0, 4, .03 - Sim.halfW(t), Sim.halfW(t) - .03, -len / 2, len / 2); /* ladders and leaves do not count */ for (const l of L) l[0].e.plan = b; const rolls = WHEEL[t] || (t === 'cart' ? CART : null); if (rolls) for (const l of L.slice(0, mid ? 2 : 1)) for (const mi of l[0].all) mi.setParameter('fd_wheel', rolls); for (const l of L) for (const mi of l[0].all) { mi.setParameter('wr_pane', Wear.pane(t, L.indexOf(l) < rooms && !!SEAT[t])); mi.setParameter('wr_cab', Wear.cab(t)); if (WHEEL[t]) mi.setParameter('wr_type', WHEEL[t]); if (Wear.TWIN[t]) mi.setParameter('wr_twin', Wear.TWIN[t]); mi.setParameter('wr_plate', Wear.plate(t)); mi.setParameter('wr_side', Wear.side(t)); } if (Wear.LEGS[t]) for (const mi of L.flatMap(l => l[0].all).concat(S.mis)) mi.setParameter('wr_leg[0]', Float32Array.from(Wear.LEGS[t])); // floor plan for the shade underneath
      KIT[t] = { box, L, S, rooms /* so many levels have a cabin one sees into */, end: L[L.length - 1][2], col: PAINT[t].map(h => { const c = rgb(h).map(v => v + 1e-4); if (mid && !SOLID.test(h)) c[0] = -c[0]; return [c, [c[0], -c[1], c[2]], [c[0], c[1], -c[2]]]; }) /* lamps on, braking, lamps off */, glow: Look.lampsOf((mid0 || H).map(p => p.mesh)) /* read off the simpler model: the lamps are the same */, wheel: WHEEL[t], rolls, slip: Sim.HUES[t] && mid0 ? screen(mid0, Wear.cab(t)[1] + .07) : null, seat: mid && models.driver && SEAT[t], r: long ? len * .6 : tiny ? 1.7 : 3.8, h: long ? 3.7 : tiny ? 1.9 : 2.4 }; for (const p of [...(own || H), ...(mid0 || [])]) City.drop(p.mesh); if (mid && solid.length > 1) for (const p of solid) p.mesh.destroy(); }
    const LEAVES = { robotaxi: ['leaf_e'], robovan: ['leaf_c', 'leaf_d'], shuttle: ['leaf_a', 'leaf_b'] }; // the doors that open are meshes of their own
    { // the nearest broken cars: the same materials and rows, meshes of their own (bodies.js)
      for (const t in KIT) if (KIT[t].wheel && Damage.TYPES[t]) Bodies.type(t, models.pax && LEAVES[t] ? models[t].parts.concat(...LEAVES[t].map(k => models[k].parts.flatMap(p => t === 'shuttle' ? [{ mesh: p.mesh, name: p.name }, { mesh: p.mesh, name: p.name, turn: true }] : [{ mesh: p.mesh, name: p.name }]))) /* a broken one has its doors shut and dented with the rest */ : models[t].parts, KIT[t].glow, KIT[t].wheel, KIT[t].L[0][0].e.plan);
      Bodies.init(dev, (i, bit) => { const f = Bodies.format, vb = new pc.VertexBuffer(dev, f, 3, { data: new ArrayBuffer(3 * f.size) }), kinds = bit ? ['gloss'] : ['gloss', 'glass'], parts = kinds.map(name => { const mesh = new pc.Mesh(dev); mesh.vertexBuffer = vb; mesh.indexBuffer = [new pc.IndexBuffer(dev, pc.INDEXFORMAT_UINT16, 3, pc.BUFFER_STATIC, new Uint16Array(3).buffer)]; mesh.primitive = [{ type: pc.PRIMITIVE_TRIANGLES, base: 0, count: 3, indexed: true }]; mesh.aabb = new pc.BoundingBox(new pc.Vec3(0, 1, 0), new pc.Vec3(4, 2, 4)); return { mesh, name }; }), g = mk((bit ? 'bit' : 'broken') + i, parts, 1, 'cab'), S = g.S = list(parts.slice(0, 1), 1, root, 'cab'); /* glass throws no shadow */ for (const mi of S.mis) mi.castShadows = true; app.scene.layers.getLayerById(pc.LAYERID_WORLD).addShadowCasters(S.mis); g.e.plan = [0, 0, 0, 0];
        g.set = (slot, runs) => { const t = slot.D.type, D = slot.D; for (const L of [g.mis, S.mis]) L.forEach((mi, k) => { const u = runs[kinds[k]], m = mi.mesh; mi.off = !u || !u[1]; if (mi.off) return; m.vertexBuffer = slot.vb; m.indexBuffer[0] = slot.ib; m.primitive[0].base = u[0]; m.primitive[0].count = u[1]; mi.setParameter('fd_wheel', WHEEL[t]); mi.setParameter('wr_type', WHEEL[t]); mi.setParameter('wr_twin', Wear.TWIN[t] || 0); mi.setParameter('wr_plate', Wear.plate(t)); mi.setParameter('wr_side', Wear.side(t)); mi.setParameter('wr_pane', Wear.pane(t, true)); mi.setParameter('wr_cab', Wear.cab(t)); mi.setParameter('bk_wheel[0]', slot.wheel); if (kinds[k] === 'glass') mi.material = coat(RIDE[t] ? 'clear' : 'glass'); mi.setParameter('bk_glass', [D.glass[0], D.crack[0], .35, D.crack[0] * 7.3]); }); }; return g; }); }
    if (models.pax) { const one = (k, name, n) => { const g = mk(k, models[k].parts.map(p => ({ mesh: p.mesh, name: name || p.name })), n, 'cab'); g.e.plan = [0, 0, 0, 0]; return g; }; KIT.av = { pax: one('pax', 'matte', 60), steer: one('steer', 'matte', 30), a: one('leaf_a', 0, 24), b: one('leaf_b', 0, 24), c: one('leaf_c', 0, 24), d: one('leaf_d', 0, 24), e: one('leaf_e', 0, 30), col: ['#4a5049', '#3a434d', '#8f8a80', '#26282b', '#5a4643', '#777a7e'].map(rgb) }; }
    { const mesh = new pc.Mesh(dev), P = [], N = [], K = [], I = [], sheet = (x0, y0, x1, y1, z, c) => { const o = P.length / 3; P.push(x0, y0, z, x1, y0, z, x1, y1, z, x0, y1, z); for (let i = 0; i < 4; i++) { N.push(0, 0, 1); K.push(...c, 51); } I.push(o, o + 1, o + 2, o, o + 2, o + 3); }; sheet(-.055, -.09, .055, .09, 0, [206, 203, 186]); sheet(-.055, .048, .055, .072, .0015, [30, 66, 112]); sheet(-.036, -.055, .036, -.047, .0015, [90, 92, 92]); sheet(-.036, -.030, .020, -.022, .0015, [90, 92, 92]);
      mesh.setPositions(P); mesh.setNormals(N); mesh.setColors32(K); mesh.setIndices(I); mesh.update(); KIT.slip = mk('slip', [{ mesh, name: 'matte' }], 24, 'plain'); KIT.slip.e.plan = [0, 0, 0, 0]; const own = models.coupe.parts.filter(p => p.name === 'glass'); for (let y = .84; y < 1.1 && !MINE.at; y += .02) if (screen(own, y)) MINE.at = screen(own, y + .05); } // the envelope with a parking ticket (sim.js: slip)
    { // people far away (sim.js: Sim.far), two figures of some fifty triangles: legs apart and legs together
      const HUE = { hair: [52, 40, 32, 51], skin: [188, 140, 112, 51], legs: [30, 33, 43, 51], coat: [255, 255, 255, 255], shoe: [40, 38, 38, 51] }, figure = s => { const P = [], N = [], K = [], I = []; const tube = (x, y0, z0, w0, d0, y1, z1, w1, d1, c) => { /* four sides and a lid between two rectangles */ const A = [[-1, -1], [1, -1], [1, 1], [-1, 1]]; for (let i = 0; i < 4; i++) { const a = A[i], b = A[(i + 1) % 4], o = P.length / 3, nx = (a[0] + b[0]) / 2, nz = (a[1] + b[1]) / 2; P.push(x + a[0] * w0, y0, z0 + a[1] * d0, x + b[0] * w0, y0, z0 + b[1] * d0, x + b[0] * w1, y1, z1 + b[1] * d1, x + a[0] * w1, y1, z1 + a[1] * d1); for (let k = 0; k < 4; k++) { const v = k === 0 || k === 3 ? a : b; N.push((nx + v[0] * .7) / 1.4, .1, (nz + v[1] * .7) / 1.4); K.push(...c); } I.push(o, o + 2, o + 1, o, o + 3, o + 2); } const o = P.length / 3; for (const a of A) { P.push(x + a[0] * w1, y1, z1 + a[1] * d1); N.push(0, 1, 0); K.push(...c); } I.push(o, o + 2, o + 1, o, o + 3, o + 2); };
        for (const e of [-1, 1]) { tube(e * .09, .02, e * s * .30, .055, .075, .90, 0, .085, .10, HUE.legs); tube(e * .215, .80, -e * s * .20, .04, .045, 1.40, 0, .05, .06, HUE.coat); } tube(0, .86, 0, .15, .10, 1.46, 0, .19, .11, HUE.coat); tube(0, 1.46, 0, .06, .06, 1.62, 0, .075, .09, HUE.skin); tube(0, 1.60, .01, .08, .095, 1.75, .01, .065, .08, HUE.hair);
        const m = new pc.Mesh(dev); m.setPositions(P); m.setNormals(N); m.setColors32(K); m.setIndices(I); m.update(); return m; };
      KIT.far = { g: [1, .15].map((s, i) => mk('passer' + i, [{ mesh: figure(s), name: 'matte' }], 64, 'plain')), col: ['#23303f', '#5a5d60', '#7a2f2a', '#1d1f22', '#c9c6bd', '#3f5a4a', '#8a8d90', '#2b3a63', '#a88a62', '#e4e3dd'].map(rgb) }; for (const g of KIT.far.g) g.e.plan = [0, 0, 0, 0]; Sim.farther(small ? 34 : 48); }
    if (models.driver) { KIT.driver = { g: mk('driver', models.driver.parts.map(p => ({ mesh: p.mesh, name: 'matte' })), 40, 'plain'), col: COAT.map(rgb) }; KIT.driver.g.e.plan = [0, 0, 0, 0]; }
  }
  const M = new pc.Mat4(), EU = new pc.Quat(), V3 = new pc.Vec3(), ONE = new pc.Vec3(1, 1, 1), R2D = 180 / Math.PI;
  // ---------- what can be seen. City blocks are solid down to the street, so along every line of sight the steepest roof so far hides what lies
  // lower behind it. A fan of rays over a coarse map of roof heights gives that for the whole view, and city pieces, vehicles, trees and
  // people behind it are not drawn. The map is a metre or two smaller than the buildings, so a gap between two of them is never missed.
  const Seen = (() => {
    const X0 = -470, Z0 = -450, CS = 2, NX = 900, NZ = 450, NB = 53, BIN = 8, MAXR = 440, STEP = .0065; let solid = null, gaps = null, tab = new Float32Array(MAXR * NB), n = 0, a0 = 0, shade = null; const rayX = new Float64Array(MAXR), rayZ = new Float64Array(MAXR);
    const V = { x: 0.1, y: 0.1, z: 0.1, fx: 0.1, fy: 0.1, fz: 0.1, rx: 0.1, ry: 0.1, rz: 0.1, ch: 0.1, sh: 0.1, hx: 0.1, hz: 0.1, half: 0.1 }, last = { x: 1e9, y: 0.1, z: 0.1, hx: 0.1, hz: 0.1, half: 0.1 }, still = [], sun_ = { x: 0.1, z: 0.1, k: 0.1, ax: 0.1, ay: 0.1, az: 0.1, bx: 0.1, by: 0.1, bz: 0.1, ca: 0.1, cb: 0.1, hs: -1, px: 1e9, pz: 0.1, pa: 1e9, pb: 0.1, set: false }; let fresh = true; let view = null, all = false, round = 0; // round: counts how often the fan of rays was worked out anew
    function init() { City.seen = this; // roof heights, in metres above y = 0; 0 = open
      const L = (Buildings.list || []).filter(q => !q.drop && !q.gone && (!q.special || q.hide || q.solid) && q.b[2] / 100 < City.h(...q.c) + 1.2), W = NX * CS, H = NZ * CS, a = new Float32Array(W * H);
      for (const q of L) { const P = q.b[0], I = q.b[1], top = q.hide || q.solid ? Math.max(q.hide || 0, q.solid || 0) - .6 : q.b[3] / 100 - (q.pitched ? 3 : .6); for (let k = 0; k < I.length; k += 3) { const x1 = P[I[k] * 2] / 100 - X0, z1 = P[I[k] * 2 + 1] / 100 - Z0, x2 = P[I[k + 1] * 2] / 100 - X0, z2 = P[I[k + 1] * 2 + 1] / 100 - Z0, x3 = P[I[k + 2] * 2] / 100 - X0, z3 = P[I[k + 2] * 2 + 1] / 100 - Z0, D = (z2 - z3) * (x1 - x3) + (x3 - x2) * (z1 - z3); if (Math.abs(D) < 1e-6) continue; for (let j = Math.max(0, Math.ceil(Math.min(z1, z2, z3))), j1 = Math.min(H - 1, Math.max(z1, z2, z3)); j <= j1; j++) for (let i = Math.max(0, Math.ceil(Math.min(x1, x2, x3))), i1 = Math.min(W - 1, Math.max(x1, x2, x3)); i <= i1; i++) { const u = ((z2 - z3) * (i - x3) + (x3 - x2) * (j - z3)) / D, v = ((z3 - z1) * (i - x3) + (x1 - x3) * (j - z3)) / D; if (u >= -1e-4 && v >= -1e-4 && u + v <= 1.0001 && top > a[j * W + i]) a[j * W + i] = top; } } }
      // some walls start above the ground because a neighbour stands there. Where the neighbour is lower than the wall's foot one can look in and out again: mark those spots
      gaps = new Uint8Array(NX * NZ); for (const [x, z, tx, tz, nx, nz, l, y] of Buildings.raised || []) for (let u = .4; u < l; u += .8) { const px = x + tx * u - X0, pz = z + tz * u - Z0; if (Math.max(a[Math.round(pz + nz * .8) * W + Math.round(px + nx * .8)], a[Math.round(pz + nz * 1.7) * W + Math.round(px + nx * 1.7)]) > y - 1.5) continue; for (let j = Math.floor((pz - 4) / CS); j <= (pz + 4) / CS; j++) for (let i = Math.floor((px - 4) / CS); i <= (px + 4) / CS; i++) if (i >= 0 && j >= 0 && i < NX && j < NZ) gaps[j * NX + i] = 1; } Buildings.raised = null;
      for (let j = 1; j < NZ - 1; j++) for (let i = 1; i < NX - 1; i++) { let any = 0; for (let p = 0; p < 2; p++) { const o = (j * CS + p) * W + i * CS; for (let c = 0; c < 2; c++) if (a[o + c] + a[o + c + 1] + a[o + W + c] + a[o + W + c + 1] > 0) any |= 1 << p * 2 + c; } gaps[j * NX + i] |= any << 1; } // 1: a gap; 2, 4, 8, 16: some building in this quarter of the cell
      for (let j = 1; j < H - 1; j++) { let prev = a[j * W], cur = a[j * W + 1]; for (let i = 1, o = j * W + 1; i < W - 1; i++, o++) { const nxt = a[o + 1]; a[o] = prev < cur ? (prev < nxt ? prev : nxt) : (cur < nxt ? cur : nxt); prev = cur; cur = nxt; } } solid = new Float32Array(NX * NZ); // shrink by a metre in-place, then keep the lowest of each 2 m cell
      for (let j = 1; j < NZ - 1; j++) for (let i = 1; i < NX - 1; i++) { let m = 1e9; for (let p = -1; p < 3; p++) { const o = (j * CS + p) * W + i * CS; m = Math.min(m, a[o], a[o + 1]); } solid[j * NX + i] = m; } City.free(a);
      for (const [k, mi] of ['yes', 'no', 'ground', 'ads', 'ads-real', 'posters', 'tech', 'lots', 'fine', 'marks', 'stops', 'bay'].flatMap(k => { const e = app.root.findByName(k); return e ? e.findComponents('render').flatMap(c => c.meshInstances.map(m => [k, m])) : []; })) { if (mi.instancingData && !mi.fixed || (!mi.cull && k !== 'bay') || !mi.visible) continue; const A = (mi.fixed || mi.aabb).clone(), own = mi.isVisibleFunc, s = { mi, x: A.center.x, y: A.center.y, z: A.center.z, a: A.halfExtents.x, b: A.halfExtents.y, c: A.halfExtents.z, on: true, cast: true, cells: mi.mesh.cells, blocks: mi.mesh.blocks, end: mi.material === City.mats.fine ? Walls.FAR[1] + 1 : mi.material === City.mats.marks ? Lived.FAR[1] + 1 : 0, cv: null, cs: null }; if (k === 'bay' && !mi.fixed) { if (mi.material.uniqueName === 'bay-water') continue; mi.cull = true; still.push(s); mi.isVisibleFunc = c => s.on && (!own || own(c)); continue; } still.push(s); mi.isVisibleFunc = c => { if (c !== view) shade = c; return (c === view ? s.on : s.cast) && c.frustum.containsAabb(A); }; }
    }
    let fanAx = 0, fanAz = 0, fanBx = 0, fanBz = 0;
    // for every ray and every 8 m: the steepest roof line so far
    function rays() {
      const m = V.half + .07, cy = V.y, ci = (V.x - X0) / CS | 0, cj = (V.z - Z0) / CS | 0, tanM = Math.tan(m + STEP * 2); fanAx = -V.hz - V.hx * tanM; fanAz = V.hx - V.hz * tanM; fanBx = V.hz - V.hx * tanM; fanBz = -V.hx - V.hz * tanM; n = Math.min(MAXR, Math.ceil(2 * m / STEP) + 1); a0 = -m; for (let r = 0; r < n; r++) { const a = a0 + r * STEP, c = Math.cos(a), s = Math.sin(a); rayX[r] = V.hx * c - V.hz * s; rayZ[r] = V.hz * c + V.hx * s; } if (ci >= 0 && cj >= 0 && ci < NX && cj < NZ && gaps[cj * NX + ci] >> 1 + ((V.z - Z0) % CS >= 1 ? 2 : 0) + ((V.x - X0) % CS >= 1 ? 1 : 0) & 1) { tab.fill(-9); return; } // the eye is in a wall or inside a building: nothing is hidden
      for (let r = 0; r < n; r++) { const dx = rayX[r], dz = rayZ[r]; let m = -9, o = r * NB, open = false; for (let k = 0; k < NB; k++) { tab[o + k] = m; for (let d = k * BIN + 1; d < (k + 1) * BIN; d += CS) { const i = (V.x + dx * d - X0) / CS | 0, j = (V.z + dz * d - Z0) / CS | 0; if (i < 0 || j < 0 || i >= NX || j >= NZ) continue; const h = solid[j * NX + i]; if (!(h > 0)) open = false; else if (open || gaps[j * NX + i] & 1) open = true; /* came in by a gap: this building hides nothing */ else { const t = (h - cy) / d; if (t > m) m = t; } } } } // tab holds roofs up to the start of the bin
    }
    const ang = (x, z) => Math.atan2(x * -V.hz + z * V.hx, x * V.hx + z * V.hz); // of a direction, from straight ahead, the way the rays turn
    function hidden(x, z, rad, top) { // a round thing that reaches up to top
      if (!solid || all) return false; const dx = x - V.x, dz = z - V.z, d = Math.hypot(dx, dz); if (d < rad + 14) return false; const a = ang(dx, dz), w = Math.asin(rad / d); let i = Math.floor((a - w - a0) / STEP), j = Math.ceil((a + w - a0) / STEP); if (j < 0 || i >= n) return false; i = Math.max(0, i); j = Math.min(n - 1, j); const e = d - rad, k = Math.min(NB - 1, e / BIN | 0), h = top - V.y, t = h > 0 ? h / e : h / (d + rad); for (; i <= j; i++) if (tab[i * NB + k] <= t) return false; return true;
    }
    function box(s) { // an upright box
      const x0 = s.x - s.a - V.x, x1 = s.x + s.a - V.x, z0 = s.z - s.c - V.z, z1 = s.z + s.c - V.z; if (x0 < 1 && x1 > -1 && z0 < 1 && z1 > -1) return true;
      if ((V.hx > 0 ? x1 : x0) * V.hx + (V.hz > 0 ? z1 : z0) * V.hz <= 0 || (fanAx > 0 ? x0 : x1) * fanAx + (fanAz > 0 ? z0 : z1) * fanAz > 0 || (fanBx > 0 ? x0 : x1) * fanBx + (fanBz > 0 ? z0 : z1) * fanBz > 0) return false;
      let lo = 9, hi = -9; const near = Math.hypot(Math.max(x0, -x1, 0), Math.max(z0, -z1, 0)), h = s.y + s.b - V.y, m = ang((x0 + x1) / 2, (z0 + z1) / 2);
      for (let q = 0; q < 4; q++) { let a = ang(q & 1 ? x1 : x0, q & 2 ? z1 : z0) - m; if (a > Math.PI) a -= 2 * Math.PI; else if (a < -Math.PI) a += 2 * Math.PI; if (a < lo) lo = a; if (a > hi) hi = a; }
      for (let g = -1; g < 2; g++) { let i = Math.max(0, Math.floor((m + g * 2 * Math.PI + lo - a0) / STEP)); const j = Math.min(n - 1, Math.ceil((m + g * 2 * Math.PI + hi - a0) / STEP)); for (; i <= j; i++) {
        const dx = rayX[i], dz = rayZ[i]; let e = 0, f = 1e9; // where the ray enters and leaves; one that just misses counts from the nearest corner
        if (Math.abs(dx) > 1e-6) { const p = (x0 - 1) / dx, r = (x1 + 1) / dx; e = Math.max(e, Math.min(p, r)); f = Math.min(f, Math.max(p, r)); } if (Math.abs(dz) > 1e-6) { const p = (z0 - 1) / dz, r = (z1 + 1) / dz; e = Math.max(e, Math.min(p, r)); f = Math.min(f, Math.max(p, r)); }
        if (e > f) { e = near; f = near + s.a + s.c; } const t = h > 0 ? h / Math.max(e, .1) : h / f; if (tab[i * NB + Math.min(NB - 1, e / BIN | 0)] <= t) return true; } }
      return false;
    }
    // the squares of a big mesh (city.js, sorted) that camera c has to draw, neighbours in one go. False: none
    function pick(s, c, test) {
      const C = s.cells, k = c === view ? 'cv' : 'cs'; let D = s[k], n = 0, f = 0, l = 0; if (!D) { const d = s.mi._shaderDefs; D = s[k] = s.mi.setMultiDraw({ camera: c }, C.length); s.mi._updateShaderDefs(d); /* the engine's mark for draws in parts only matters to WebGPU; here it would build every shader twice */ }
      for (const b of s.blocks) { if (s.end && off(b) > s.end || !test(b)) continue; for (let i = b.from; i < b.to; i++) { const q = C[i]; if (s.end && off(q) > s.end || !test(q)) continue; if (l && f + l === q.first) l += q.n; else { if (l) D.add(n++, l, 1, f); f = q.first; l = q.n; } } } if (l) D.add(n++, l, 1, f); D.update(n); return n > 0;
    }
    const off = q => Math.hypot(Math.max(0, Math.abs(q.x - V.x) - q.a), Math.max(0, Math.abs(q.z - V.z) - q.c)); // how far away the nearest side of a square is
    const every = () => true, inBox = q => { const S = sun_, A = Math.abs; return A(S.ax * q.x + S.ay * q.y + S.az * q.z - S.ca) <= S.hs + 1 + A(S.ax) * q.a + A(S.ay) * q.b + A(S.az) * q.c && A(S.bx * q.x + S.by * q.y + S.bz * q.z - S.cb) <= S.hs + 1 + A(S.bx) * q.a + A(S.by) * q.b + A(S.bz) * q.c; };
    function lands(s) { // the piece and its shadow, against the sides of the view and the eye
      const S = sun_, h = Math.max(0, s.y + s.b - V.y + 12), ox = S.x * h * S.k, oz = S.z * h * S.k, e = 1 + .045 * (Math.abs(s.x - V.x) + Math.abs(s.z - V.z)); // e: what the view may move or turn until this is worked out again
      for (let q = 0; q < 3; q++) { const w = q === 1 ? 1 : -1, nx = q ? V.rx * V.ch * w - V.fx * V.sh : -V.fx, ny = q ? V.ry * V.ch * w - V.fy * V.sh : -V.fy, nz = q ? V.rz * V.ch * w - V.fz * V.sh : -V.fz, m = (s.x - V.x) * nx + (s.y - V.y) * ny + (s.z - V.z) * nz - Math.abs(nx) * s.a - Math.abs(ny) * s.b - Math.abs(nz) * s.c; if (m > e && m + ox * nx - h * ny + oz * nz > e) return false; } return true;
    }
    // could anyone see its shadow? The way from its top down to the street in three steps, each a box: if houses hide all of them, there is nothing to draw
    const T3 = { x: 0.1, y: 0.1, z: 0.1, a: 0.1, b: 0.1, c: 0.1 };
    function shown(q) { const S = sun_, h = Math.max(0, q.y + q.b - V.y + 12) / 3, dx = S.x * h * S.k, dz = S.z * h * S.k; T3.a = q.a + Math.abs(dx) / 2; T3.b = q.b; T3.c = q.c + Math.abs(dz) / 2; for (let i = 0; i < 3; i++) { T3.x = q.x + dx * (i + .5); T3.y = q.y - h * i; T3.z = q.z + dz * (i + .5); if (box(T3)) return true; } return false; }
    const falls = q => inBox(q) && lands(q) && shown(q);
    // is a ball in view? Only the sides of the picture and the plane of the eye are tested
    const inView = (x, y, z, r) => { if (all) return true; const dx = x - V.x, dy = y - V.y, dz = z - V.z, a = dx * V.fx + dy * V.fy + dz * V.fz, b = dx * V.rx + dy * V.ry + dz * V.rz; return a > -r && (b < 0 ? -b : b) * V.ch - a * V.sh < r; };
    // does something from the ground up to h metres throw a shadow that lands in the shadow map and in view?
    // Does any of a placed box show? inView asks with a ball round it, and the ball round a car reaches three metres past its doors: whoever stood beside the camera was drawn in full for nothing.
    // m: where it stands; b: middle and half size across and along it, height; more: how far beyond it may still matter, metres (the shade on the road ends .8 m out)
    const boxed = (m, b, more) => {
      if (all) return true; const h = b[4] / 2, x = m[0] * b[0] + m[4] * h + m[8] * b[1] + m[12] - V.x, y = m[1] * b[0] + m[5] * h + m[9] * b[1] + m[13] - V.y, z = m[2] * b[0] + m[6] * h + m[10] * b[1] + m[14] - V.z;
      for (let q = -1; q < 2; q++) { // the left side of the view, the eye, the right side
        const sh = q ? V.sh : 1, ch = q * V.ch, nx = V.rx * ch - V.fx * sh, ny = V.ry * ch - V.fy * sh, nz = V.rz * ch - V.fz * sh;
        if (x * nx + y * ny + z * nz - Math.abs(m[0] * nx + m[1] * ny + m[2] * nz) * b[2] - Math.abs(m[4] * nx + m[5] * ny + m[6] * nz) * h - Math.abs(m[8] * nx + m[9] * ny + m[10] * nz) * b[3] > more) return false;
      }
      return true;
    };
    const casts = (x, y, z, r, h) => { const S = sun_; if (S.hs < 0 || all) return true; const a = x * S.ax + y * S.ay + z * S.az - S.ca, b = x * S.bx + y * S.by + z * S.bz - S.cb, q = S.hs + r + h; if (a > q || a < -q || b > q || b < -q) return false; const l = h * S.k * .5; return inView(x + S.x * l, y, z + S.z * l, r + l); };
    // the same for what stands high or in rows (trees, parked cars), more closely: it must reach the square of the shadow map, and no house may hide the whole way of its shadow, from its foot (y) to the
    // spot where the shadow of its top (h) falls. Three pieces of that way, each as high as the light still is there
    const shades = (x, y, z, r, h) => {
      const S = sun_; if (S.hs < 0 || all) return true;
      const a = x * S.ax + y * S.ay + z * S.az - S.ca, b = x * S.bx + y * S.by + z * S.bz - S.cb, da = h * S.ay, db = h * S.by, e = S.hs + r;
      if (Math.min(a, a + da) > e || Math.max(a, a + da) < -e || Math.min(b, b + db) > e || Math.max(b, b + db) < -e) return false;
      const l = h * S.k / 3; for (let i = 0; i < 3; i++) { const px = x + S.x * l * (i + .5), pz = z + S.z * l * (i + .5), top = y + h * (1 - i / 3), R = r + l / 2; if (inView(px, y + h * (1 - i / 3) / 2, pz, R + top / 2 - y / 2) && !hidden(px, pz, R, top)) return true; }
      return false;
    };
    function eye() { // once the camera stands
      const C = cam.camera, p = cam.getPosition(), f = cam.forward, q = cam.right, g = app.graphicsDevice; view = C.camera; V.x = p.x; V.y = p.y; V.z = p.z; V.fx = f.x; V.fy = f.y; V.fz = f.z; V.rx = q.x; V.ry = q.y; V.rz = q.z; const t = Math.tan(C.fov * Math.PI / 360) * g.width / g.height * 1.02, l = Math.hypot(f.x, f.z) || 1, k = Math.hypot(1, t); V.ch = 1 / k; V.sh = t / k; V.hx = f.x / l; V.hz = f.z / l;
      const ty = Math.tan(C.fov * Math.PI / 360) * 1.02, low = Math.max(.05, l - ty * Math.abs(f.y)); V.half = Math.min(1.25, Math.atan(t / low)); // sideways reach of the corners when the camera looks down
      if (Math.hypot(p.x - sun_.px, p.z - sun_.pz) > 4) sun_.hs = -1; // far from the last shadow box: no telling yet
      if (all) { for (const s of still) { s.on = s.cast = true; if (s.cv) pick(s, view, every); if (s.cs) pick(s, shade, every); } last.x = 1e9; return; } if (!solid) return; if (Math.hypot(p.x - last.x, p.z - last.z) > .5 || Math.abs(p.y - last.y) > .25 || V.hx * last.hx + V.hz * last.hz < .9992 || Math.abs(V.half - last.half) > .02) { last.x = p.x; last.y = p.y; last.z = p.z; last.hx = V.hx; last.hz = V.hz; last.half = V.half; rays(); round++; fresh = true; for (const s of still) { s.on = box(s); if (s.on && s.cells) s.on = pick(s, view, box); } }
    }
    function look(bounds) { // at the start of a drawn frame, once the shadow box stands too
      eye(); sun_.px = V.x; sun_.pz = V.z; if (!sun_.set) { const a = sun.right, b = sun.forward, u = sky.sunDir, h = Math.hypot(u[0], u[2]); Object.assign(sun_, { set: true, x: -u[0] / h, z: -u[2] / h, k: h / u[1], ax: a.x, ay: a.y, az: a.z, bx: b.x, by: b.y, bz: b.z }); }
      { const S = sun_, c = bounds.center, e = bounds.halfExtents, m = (x, y, z) => Math.abs(x) * e.x + Math.abs(y) * e.y + Math.abs(z) * e.z; S.ca = c.x * S.ax + c.y * S.ay + c.z * S.az; S.cb = c.x * S.bx + c.y * S.by + c.z * S.bz; S.hs = Math.max(m(S.ax, S.ay, S.az), m(S.bx, S.by, S.bz)) * 1.01; }
      const S = sun_; if (all) { fresh = true; return; } if (!fresh && Math.abs(S.ca - S.pa) < .9 && Math.abs(S.cb - S.pb) < .9) return; if (shade) fresh = false; S.pa = S.ca; S.pb = S.cb; for (const s of still) if (s.mi.castShadows) { s.cast = lands(s) && (!solid || shown(s)); if (s.cells && s.cast && shade) s.cast = pick(s, shade, falls); }
    }
    // a mesh that has come while one drives (Builder.fill): it takes its place when none of its squares is in sight and none throws a shadow there, or if one that is lies close by: then a hole would be worse
    function place(m, full, must) {
      const s = still.find(s => s.mi.mesh === m); if (s) {
        if (!must && !all && solid && last.x < 1e8) { let near = 1e9; for (const q of full.cells || [s]) { const d = off(q); if (d < near && !(s.end && d > s.end) && (box(q) || s.mi.castShadows && sun_.set && sun_.hs > 0 && falls(q))) near = d; } if (near < 1e9 && near > 60) return false; }
        s.cells = full.cells; s.blocks = full.blocks; last.x = 1e9; fresh = true; } City.fill(m, full); return true;
    }
    return { init, eye, look, place, inView, boxed, hidden, casts, shades, V, still, resetSun() { sun_.set = false; fresh = true; }, get solid() { return solid; }, get round() { return round; }, set all(v) { all = v; round++; } }; // all = true draws everything, for tests
  })();

  Sim.onDoor = (c, open) => Sound.play('chime', open, { x: c.x, z: c.z }); // a driverless car's doors begin to open or to close
  Sim.onGone = s => Look.gone(s);
  Sim.onParked = s => { if (s.m) s.m.set(pose4(s.x, s.y, s.z, s.yaw, s.pitch, s.roll)); around.x = 1e9; }; // one has come to stand at the kerb or has left it
  // a ticket for the player's car (sim.js: yours). What it costs is what the city asks (src/beats.js)
  Sim.onTicket = (kind, fine) => { if (state !== 'drive') return; Object.assign(MINE, { on: 1, x: P.x, z: P.z, line: `Parking ticket, $${fine}` }); toast(MINE.line, { meter: 'Nobody paid the meter', loading: 'This is a loading zone', bike: 'You stood in the bike lane', bus: 'You stood in a bus stop', barred: 'No stopping here' }[kind] || ''); };
  Sim.onRock = s => { if (s.m) s.m.set(pose4(s.x, s.y, s.z, s.yaw, s.pitch, s.roll)); }; // a parked car rocks after a knock
  let dots = 1500; // how many points of the screen somebody 1.75 m tall fills at a distance of one metre
  let zoom = 1; // distance times zoom = the distance at which a thing is as large on a phone held upright (860 px high, 66 degrees)
  const NEW = new Float32Array(Wear.NUM); let worn = NEW; // the years of the car that is being put down (wear.js)
  const put = (g, m, code, c) => { if (code && g.F && g.F.n < g.F.cap) g = g.F; if (g.n >= g.cap) return; const o = g.n++ * ROW, D = g.data; for (let i = 0; i < 16; i++) D[o + i] = m[i]; D[o + 3] = code; if (code) g.cut = 1; D[o + 7] = c[0]; D[o + 11] = c[1]; D[o + 15] = c[2]; for (let i = 0; i < Wear.NUM; i++) D[o + 16 + i] = worn[i]; };
  const repaint = g => { g.was = g.cut; for (const mi of g.mis) if (mi.pair) { mi.material = mi.pair[g.cut]; mi.drawBucket = g.cut ? 90 : 150; } }; // a broken body, or more dissolving at once than F holds: the whole group takes the paint that can. Buckets as in order()
  const pose4 = (x, y, z, yaw, pitch, roll) => { EU.setFromEulerAngles(pitch * R2D, yaw * R2D, 0); V3.set(x, y, z); M.setTRS(V3, EU, ONE); const m = M.data; if (roll) { const c = Math.cos(roll), s = Math.sin(roll); for (let q = 0; q < 3; q++) { const a = m[q], b = m[4 + q]; m[q] = a * c + b * s; m[4 + q] = b * c - a * s; } } return m; }; // roll: two wheels lean into a bend
  let parked, scoot = null, tick = 0, step = 0; const around = Object.assign([], { x: 1e9, z: 1e9, zoom: 0 });
  let dead = null; const blind = q => dead && dead.part[Damage.P.lampFL + (q.red ? 2 : 0) + (q.p[0] < 0 ? 0 : 1)] > 1; // a lamp that is broken gives no light
  function glow(m, L, back, front, ex, ey, ez, wide = 9, ends = 0, halo = 1) { // the light that spills round lit lamps that look at the eye. At night it carries for blocks: it does not fade, and far off it stays a few points wide
    const night = Weather.night;
    for (const q of L) { if (blind(q) || q.stop && !lit && daytimeBeams()) continue; if (q.red && Math.abs(q.p[0]) > wide) continue; const p = q.p, x = m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], y = m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], z = m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14], dx = ex - x, dy = ey - y, dz = ez - z, l = Math.hypot(dx, dy, dz) || 1, f = (m[8] * dx + m[9] * dy + m[10] * dz) / l * (q.red ? 1 : -1); if (f < .15) continue; const k = f * f * (q.red ? back * (1 - ends * Math.max(0, Math.min(1, (Math.abs(p[0]) - .45) / .35))) /* no light past the edge of the body */ : front) * (night ? 1 : Math.min(1, 1.3 - l / 90)); if (k < .01) continue; const h = Math.hypot(dx, dz) || 1, far = night ? Math.max(0, l - 10) * .004 * halo : 0; Look.lamp(x, y, z, q.w + .13 * halo + far, q.h + .15 * halo + far, k * (q.red ? .85 : .5), k * (q.red ? .07 : .5), k * (q.red ? .04 : .47), dz / h, -dx / h, ex, ey, ez, night ? q.red ? .77 : .63 : q.red ? 1.2 : .68); }
  }
  const shadM = new Float32Array(16), seatM = new Float32Array(16);
  // ---------- inside a driverless car, near by: passengers, the steering wheel turning by itself, the pod's doors. Seats: x, y, z, 1 = facing back
  const RIDE = { robotaxi: { seats: [[.36, .60, .90, 0], [-.36, .60, .90, 0]], wheel: [-.36, .945, -.715], hinge: [.915, .19, 1.08] }, robovan: { seats: [[.5, .765, 1.13, 0], [-.5, .765, 1.13, 0]], wheel: [-.39, 1.0, -.84], doors: ['c', 'd'], slide: [.62, .86], sides: 1, out: .078 }, shuttle: { seats: [[.34, .79, .96, 0], [-.34, .79, -.96, 1]], doors: ['a', 'b'], slide: [.42, .42], sides: 2, out: .062 } }, WHITE = [1, 1, 1];
  const inside = (g, m, code, c, x, y, z, turn) => { const o = seatM, t = turn ? -1 : 1; for (let i = 0; i < 3; i++) { o[i] = m[i] * t; o[4 + i] = m[4 + i]; o[8 + i] = m[8 + i] * t; o[12 + i] = m[12 + i] + (m[i] * x + m[8 + i] * z) * t + m[4 + i] * y; } o[3] = o[7] = o[11] = 0; o[15] = 1; put(g, o, code, c); };
  function riders(s, m, code, c, shut, sit) { // shut: a broken body or the middle model, whose doors are part of it (LEAVES). sit: the seats and the wheel, not the doors
    const R = RIDE[s.type], K = KIT.av; if (!R || !K) return; if (sit && s.pax) R.seats.forEach((q, i) => { if (s.pax >> i & 1) inside(K.pax, m, code, K.col[(s.col + i * 2 + s.pax) % 6], q[3] ? -q[0] : q[0], q[1], q[3] ? -q[2] : q[2], q[3]); });
    if (R.hinge && !shut) { const [X, Z, w] = R.hinge, d = s.door || 0, a = w * d * d * (3 - 2 * d), C = Math.cos(a), S = Math.sin(a), tx = X - C * X - S * Z, tz = Z + S * X - C * Z, o = seatM; for (let i = 0; i < 3; i++) { o[i] = m[i] * C - m[8 + i] * S; o[4 + i] = m[4 + i]; o[8 + i] = m[i] * S + m[8 + i] * C; o[12 + i] = m[12 + i] + m[i] * tx + m[8 + i] * tz; } o[3] = o[7] = o[11] = 0; o[15] = 1; put(K.e, o, code, c); } // the older car's rear door, on hinges
    if (R.doors && !shut) { const d = s.door || 0, e = d * d * (3 - 2 * d), w = R.out * Math.min(1, d * 6); for (let t = 0; t < R.sides; t++) for (let i = 0; i < 2; i++) inside(K[R.doors[i]], m, code, c, t ? 0 : w, 0, t ? 0 : R.slide[i] * (i ? e : -e), t); /* first a hand's breadth out, then along the body; only the kerb side opens */
      if (d > 0) { const x = .62, y = 1.62, V = Seen.V; Look.lamp(m[0] * x + m[4] * y + m[12], m[1] * x + m[5] * y + m[13], m[2] * x + m[6] * y + m[14], .85 * d, .10, .30 * d, .29 * d, .26 * d, m[8], m[10], V.x, V.y, V.z); } }
    if (sit && R.wheel) { const [x, y, z] = R.wheel, a = s.steer || 0, ca = Math.cos(a), sa = Math.sin(a), ct = .91, st = -.415, o = seatM; for (let i = 0; i < 3; i++) { const X = m[i], Y = m[4 + i], Z = m[8 + i]; o[i] = X * ca + Y * ct * sa + Z * st * sa; o[4 + i] = -X * sa + Y * ct * ca + Z * st * ca; o[8 + i] = -Y * st + Z * ct; o[12 + i] = m[12 + i] + X * x + Y * y + Z * z; } o[3] = o[7] = o[11] = 0; o[15] = 1; put(K.steer, o, code, WHITE); }
  }
  // Each car has its own flasher. Assume 82–92 flashes per minute around the player's 87.
  // Use the vehicle's position once per trip to vary the rate without drawing from the traffic generator.
  function trafficBlink(s, t) {
    if (!s.sig || s.alarm) { s.blinkSide = 0; return false; }
    const trip = s.n || 0; // put and pullOut reuse the same object for a new vehicle
    if (s.blinkTrip !== trip) {
      s.blinkTrip = trip;
      s.blinkHz = 1.37 + .16 * (Math.abs(s.x + Math.SQRT2 * s.z + trip) * .6180339 % 1);
      s.blinkSide = 0;
    }
    if (s.blinkSide !== s.sig || t < s.blinkAt) { s.blinkSide = s.sig; s.blinkAt = t; }
    return (t - s.blinkAt) * s.blinkHz % 1 < .52;
  }
  function blink(m, L, sig, ex, ey, ez, on, big = 1) { // indicators: the light of the outer lamps in amber, front and back
    if (!on) return; for (const q of L) { const p = q.p; if (blind(q) || Math.abs(p[0]) < .3 || !(sig & (p[0] > 0 ? 1 : 2))) continue; const sd = p[0] > 0 ? .06 : -.06, X = p[0] + sd, x = m[0] * X + m[4] * p[1] + m[8] * p[2] + m[12], y = m[1] * X + m[5] * p[1] + m[9] * p[2] + m[13], z = m[2] * X + m[6] * p[1] + m[10] * p[2] + m[14], dx = ex - x, dy = ey - y, dz = ez - z, l = Math.hypot(dx, dy, dz) || 1, f = (m[8] * dx + m[9] * dy + m[10] * dz) / l * (q.red ? 1 : -1); if (f < -.1) continue; const k = Math.min(1, .55 + f) * Math.min(1, 1.4 - l / 110), h = Math.hypot(dx, dz) || 1; if (k > .02) for (const w of [.10 * big, .26 * big]) Look.lamp(x, y, z, w, w * .8, k * 1.0, k * .40, k * .02, dz / h, -dx / h, ex, ey, ez, w < .2 ? 1 : 0); } /* two rings, one streak on a wet road */
  }
  // Show the same indication on the stalk, the dash and the lamps. Traffic reads it through P.sig, even before we start steering.
  const stalk = new Touch.Stalk();
  function signal(dt) {
    if (state !== 'drive') return;
    const prev = car.sig, lit = car.sigOn;
    car.sig = stalk.step(dt, car, input, input.direct);
    car.sigOn = !!car.sig && stalk.time * 1.45 % 1 < .52;
    if (car.sigOn !== !!lit) Sound.play('tick', car.sigOn ? 1 : 0);
    if (car.sig !== prev) {
      $('leftSignal').setAttribute('aria-pressed', !!(car.sig & 2));
      $('rightSignal').setAttribute('aria-pressed', !!(car.sig & 1));
    }
    if (car.sigOn !== lit) $('stalk').classList.toggle('lit', car.sigOn);
  }
  // The first time the tail is seen on a drive, its line of light fills from the middle outwards
  let line = 0, lineT = 0; function ignite(dt) { if (lineT > 1 || state !== 'drive' || veil || camMode === 2) return; lineT += dt / (lineT < .25 ? 1 : .8); const u = Math.max(0, Math.min(1, (lineT - .25) / .75)); line = 1.15 * u * (1.6 - .6 * u); if (u === 1) line = 9; player.brake.setParameter('lk_fill', line); player.lamps.setParameter('lk_fill', line); }
  let day = 1; // how much sun lies on the player's car: the rings in front burn brighter in the shade, and so does the tail light
  // The wing. In town it lies low and flat; faster than 56 mph or in a slide it comes up and leans into the wind, below 37 it goes down again; hard on the brakes from 62 mph on it stands up as an air brake (data/out_drive.md).
  // Only seen, not felt: the push it gives is in car.js at every speed. PIN: height and place of the pins it turns about, in the model's frame (models/coupe.py prints them)
  const PIN = [1.199, 2.071], fin = { up: -.09, vu: 0, tilt: -.12, vt: 0, high: false, air: false, y: 9 };
  function spoiler(dt) {
    const f = fin, v = car.speed; f.high = v > (f.high ? 16.7 : 25) || car.play > .3 && v > 4; f.air = car.braking && !car.reversing && (f.air ? v > 4 : v > 28 && car.accel < -7);
    const U = f.air ? .03 : f.high ? 0 : -.09, T = f.air ? .63 : f.high ? .05 : -.12, a = U > f.up ? 16 : 6.5, b = T > f.tilt ? 16 : 6.5; // springs that never swing past: there in a quarter of a second on the way up, slower down
    let x = f.up - U, k = (f.vu + a * x) * dt, e = Math.exp(-a * dt); f.vu = (f.vu - a * k) * e; f.up = U + (x + k) * e; x = f.tilt - T; k = (f.vt + b * x) * dt; e = Math.exp(-b * dt); f.vt = (f.vt - b * k) * e; f.tilt = T + (x + k) * e;
    if (Math.abs(f.up + f.tilt - f.y) < 1e-5) return; f.y = f.up + f.tilt; const c = Math.cos(f.tilt), n = -Math.sin(f.tilt), y = PIN[0] + f.up; player.neck.setLocalPosition(0, f.up, 0); player.blade.setLocalPosition(0, y - PIN[0] * c + PIN[1] * n, PIN[1] - PIN[0] * n - PIN[1] * c); player.blade.setLocalEulerAngles(-f.tilt * R2D, 0, 0);
    for (let i = 0; i < player.high.length; i++) { const q = player.high[i]; q.p[1] = y + q.y * c - q.z * n; q.p[2] = PIN[1] + q.y * n + q.z * c; } // the glow of the third brake lamp goes with it
  }
  const RUN = [[.075, .032, 1.8], [.15, .13, .60]], BACKUP = [.097, .142, .187, .232], OUTLETS = { at: [[-.338, .456, 2.201], [.338, .456, 2.201]], dir: [0, .02, 1], r: .068 }; /* the mouths of the exhaust pipes in the model's frame, for smoke.js: models/coupe.py prints them */
  const BACKUP_GLOW = [[.045, .017, 1.5], [.10, .07, .22]];
  // A pooled patch represents two lamps. A bent lamp stays lit, a hanging or lost one goes dark.
  function poolPower(D, rear) {
    if (!D) return 1;
    const P = Damage.P, p = D.part;
    return (p[rear ? P.lampRL : P.lampFL] > 1 ? 0 : .5) + (p[rear ? P.lampRR : P.lampFR] > 1 ? 0 : .5);
  }
  const POOL = { X: 0.1, Z: 0.1, fx: 0.1, fz: 0.1, k: 0.1 };
  function pool(d, w, l, r, g, b) {
    const q = POOL, k = q.k * poolPower(car.D, d < 0);
    if (k) Look.pool(q.X + q.fx * d, q.Z + q.fz * d, q.fx, q.fz, w, l, r * k, g * k, b * k);
  }
  const SIG_K = ['0x', '0z', '1x', '1z'], SIG_C = [['g', .08, .92, .48], ['y', 1.0, .62, .05], ['r', 1.0, .10, .06]];
  function streetLights(V) { // the halos only. Lighted walls, road and cars use the fixed lamp positions in light.js.
    if (!Weather.night) return;
    const L = window.Street && Street.lights;
    if (L && L.length) for (let i = 0; i < L.length; i += 4) {
      const x = L[i], y = L[i + 1], z = L[i + 2], dx = V.x - x, dz = V.z - z, q = dx * dx + dz * dz;
      if (q > 15625) continue;
      const seen = Seen.inView(x, y, z, 3);
      if (!seen && !(Weather.wet && q < 6400)) continue;
      const d = Math.sqrt(q) || 1, fade = Math.min(1, (125 - d) / 40), warm = L[i + 3] > .5;
      const r = fade * (warm ? 1.15 : 1.05), g = fade * (warm ? .78 : .82), b = fade * (warm ? .34 : .46);
      if (!seen) { Look.mirrored(x, y, z, warm ? .62 : .75, r * .65, g * .65, b * .65, V.x, V.y, V.z); continue; } // over the upper edge of the picture, but its streak still lies on the road
      const core = .65 + Math.min(1, Math.max(0, (d - 5) / 25)); // from afar the middle burns out, close by one sees the lantern itself
      Look.lamp(x, y, z, warm ? .62 : .75, warm ? .62 : .55, r * core, g * core, b * core * 1.25, dz / d, -dx / d, V.x, V.y, V.z, .65 / core); // the last number: its streak stays as strong as that of Look.mirrored
    }
    const H = window.Street && Street.heads, lamps = City.lamps;
    if (H && H.length && lamps) for (let i = 0; i < H.length; i += 7) {
      const x = H[i], y = H[i + 1], z = H[i + 2], dx = V.x - x, dz = V.z - z, q = dx * dx + dz * dz;
      if (q > 13225) continue;
      const d = Math.sqrt(q) || 1, face = (dx * H[i + 3] + dz * H[i + 4]) / d;
      if (face < .25) continue;
      const s = H[i + 5];
      if (!Seen.inView(x, y + s * 1.5, z, 1.2)) continue;
      const pre = SIG_K[H[i + 6]];
      for (let c = 0; c < 3; c++) {
        const e = lamps[pre + SIG_C[c][0]];
        if (!e || !e.enabled) continue;
        const k = .48 * Math.min(1, (115 - d) / 35) * face, w = s * 1.45;
        Look.lamp(x, y + s * (c + .5), z, w, w, k * SIG_C[c][1], k * SIG_C[c][2], k * SIG_C[c][3], dz / d, -dx / d, V.x, V.y, V.z);
        break;
      }
    }
  }
  // Dipped beams in the rendered body's frame, including nose dive and roll.
  const origin = new Float32Array(4), axis = new Float32Array(4), across = new Float32Array(4);
  function headlights(m, night) {
    const D = car && car.D, scope = app.graphicsDevice.scope;
    if (!night && !origin[3]) return;
    for (let i = 0; i < 3; i++) {
      origin[i] = m[12 + i] + .606 * m[4 + i] - 2.012 * m[8 + i];
      axis[i] = -m[8 + i]; across[i] = m[i];
    }
    origin[3] = night;
    axis[3] = D && D.part[Damage.P.lampFL] > 1 ? 0 : 1;
    across[3] = D && D.part[Damage.P.lampFR] > 1 ? 0 : 1;
    scope.resolve('beam_origin').setValue(origin);
    scope.resolve('beam_axis').setValue(axis);
    scope.resolve('beam_across').setValue(across);
  }
  function extras(m, V) { // the player's own: a white bar each side under the light line while reversing; the indicators; what its lamps throw on the road where no sun is
    { const dim = (1 - day) * (1 - day), nt = Weather.night || 0, dipped = nt || Weather.name === 'rain' || Weather.name === 'fog', fx = -m[8], fz = -m[10], X = m[12], Z = m[14];
      headlights(m, dipped);
      if (nt > 0) {
        POOL.X = X; POOL.Z = Z; POOL.fx = fx; POOL.fz = fz; POOL.k = nt;
        if (camMode !== 2) {
          if (lit) { pool(-2.9, 1.9, 2.4, .095, .007, .005); pool(-2.4, 1.25, 1.0, .13, .009, .006); }
          else pool(-2.6, 1.4, 1.3, .035, .003, .002);
          if (car.reversing) pool(-3.0, 1.5, 1.8, .16, .16, .14);
        }
      } else if (camMode !== 2 && dim > .03) { POOL.X = X; POOL.Z = Z; POOL.fx = fx; POOL.fz = fz; POOL.k = dim; if (lit) { pool(-2.9, 1.7, 2.3, .020, .0012, .0009); pool(-2.4, 1.15, .9, .026, .0015, .001); } else pool(-2.5, 1.2, 1.1, .005, .0003, .0003); /* by day even in the shade the sky outshines a brake lamp on the road: a breath of red, no carpet */ if (car.reversing) pool(-3.0, 1.4, 1.6, .06, .06, .056); pool(4.9, 1.6, 3.2, .035, .035, .033); } }
    if (camMode === 2) return;
    if (car.reversing) for (let e = -1; e <= 1; e += 2) {
      if (car.D && car.D.part[e < 0 ? Damage.P.lampRL : Damage.P.lampRR] > 1) continue;
      for (const a of BACKUP) { const p = a * e, x = m[0] * p + m[4] * .696 + m[8] * 2.165 + m[12], y = m[1] * p + m[5] * .696 + m[9] * 2.165 + m[13], z = m[2] * p + m[6] * .696 + m[10] * 2.165 + m[14], dx = V.x - x, dy = V.y - y, dz = V.z - z, l = Math.hypot(dx, dy, dz) || 1, f = (m[8] * dx + m[9] * dy + m[10] * dz) / l, h = Math.hypot(dx, dz) || 1; if (f > .1) for (const [w, u, g] of BACKUP_GLOW) Look.lamp(x, y, z, w, u, f * g, f * g * .98, f * g * .93, dz / h, -dx / h, V.x, V.y, V.z); }
    }
    if (car.sig) blink(m, player.eyes, car.sig, V.x, V.y, V.z, car.sigOn, 1.35);
    if (car.sigOn) { const far = .555 + .075 * Math.floor((stalk.time * 1.45 % 1) / .05); /* it runs outwards in eight quick steps, then stands */ for (const q of player.run) { const p = q.p; if (!(car.sig & (p[0] > 0 ? 1 : 2)) || Math.abs(p[0]) > far) continue; const x = m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], y = m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], z = m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14], dx = V.x - x, dy = V.y - y, dz = V.z - z, l = Math.hypot(dx, dy, dz) || 1, f = (m[8] * dx + m[9] * dy + m[10] * dz) / l + Math.sign(p[0]) * (m[0] * dx + m[1] * dy + m[2] * dz) / l * .5, h = Math.hypot(dx, dz) || 1; if (f > .05) for (const [w, u, g] of RUN) Look.lamp(x, y, z, w, u, g, g * .60, g * .02, dz / h, -dx / h, V.x, V.y, V.z); } } // behind, the outer quarter of the light line turns amber
  }
  // Look.lampsOf finds pairs on opposite sides of a car. The small lenses here
  // sit on the centre line. Local coordinates and half sizes from street_vehicles.py.
  const riderPair = (fy, fz, fw, fh, ry, rz, rw, rh) => [
    { p: [0, fy, fz], w: fw, h: fh, red: false }, { p: [0, ry, rz], w: rw, h: rh, red: true }
  ];
  const scooterLights = riderPair(1.066, -.466, .013, .013, .182, .613, .026, .013);
  const RIDER_LIGHTS = {
    cyclist: riderPair(.975, -.473, .020, .018, .870, .256, .016, .022),
    cargobike: riderPair(.800, -.887, .025, .025, .500, 1.125, .030, .020),
    ebike_r: riderPair(.800, -.820, .050, .023, .520, .915, .035, .020),
    scooter_r: scooterLights, scooter_h: scooterLights
  };
  // The road can still be wet after the rain stops. See data/out_rainlamps.md.
  const daytimeBeams = () => Weather.name === 'rain' || Weather.name === 'fog';
  function playerLights(m, V) {
    const dipped = daytimeBeams();
    const rear = Weather.night ? lit ? 1.25 : .45 : dipped ? lit ? .62 : .20 : lit ? .16 + .46 * (1 - day) : .03;
    const front = Weather.night ? 1.35 : dipped ? 1.5 : .14 + .26 * (1 - day);
    glow(m, player.glow, rear, front, V.x, V.y, V.z, line, .85);
  }
  function roadLights(s, m, T, V, d, on) {
    if (s.bike && Weather.night) {
      const pair = RIDER_LIGHTS[s.type];
      if (!s.link || !pair) return;
      // Steady even when pedalling stops. Fade with the rider and at the visibility limit.
      const k = (s.thin < 1 ? s.thin : 1) * Math.min(1, (90 - d) / 18);
      if (k <= 0) return;
      glow(m, pair, .82 * k, 1.22 * k, V.x, V.y, V.z, 9, 0, .48);
      if (d < 55) {
        const fx = -m[8], fz = -m[10], power = k * Math.min(1, (55 - d) / 18);
        // Downward aim and falloff are estimates. See data/out_rider_lights.md.
        Look.pool(m[12] + fx * 4.5, m[14] + fz * 4.5, fx, fz, .60, 2.5, .090 * power, .089 * power, .084 * power, 1);
      }
      return;
    }
    const end = Weather.night ? Math.min(1, (T.end - d) / 20) : 1; // gone when the car is
    const flash = s.flash > 0 && s.flash % .31 > .13, dipped = daytimeBeams();
    const rear = Weather.night ? (on ? 1.5 : .75) * end : on ? dipped ? .84 : .62 : Sky.flat ? .42 : .14;
    const front = Weather.night ? (flash ? 3.6 : 2.3) * end : flash ? dipped ? 2.8 : 1.5 : Sky.flat ? 2 : .30;
    glow(m, T.glow, rear, front, V.x, V.y, V.z);
    if (Weather.night && d < 55) {
      const fx = -m[8], fz = -m[10], k = Math.min(1, (55 - d) / 18) * poolPower(s.dmg, false);
      if (k) Look.pool(m[12] + fx * 6.5, m[14] + fz * 6.5, fx, fz, 2.1, 5.2, .20 * k, .195 * k, .17 * k);
    }
  }
  function vehicle(s, m) {
    // Observe changes even out of view. Multiple passes for the same frame read the same clock.
    const flashing = (s.sig || s.blinkSide) && trafficBlink(s, Sim.t);
    const T = KIT[s.type], V = Seen.V, dx = s.x - V.x, dz = s.z - V.z, q = dx * dx + dz * dz, d = Math.sqrt(q) * zoom; if (d >= T.end && q > 14400) return;
    const see = d < T.end && Seen.inView(s.x, s.y + 1, s.z, T.r) && !Seen.hidden(s.x, s.z, T.r, s.y + T.h), cast = !Sky.flat && q < 14400 && Seen.shades(s.x, s.y - .3, s.z, T.r, T.h + .3); if (!see && !cast) return; if (!m) m = pose4(s.x, s.y, s.z, s.yaw, s.pitch, s.roll);
    if (s.v !== undefined && step > 0) { const a = (s.v - (s.v0 ?? s.v)) / step; s.v0 = s.v; s.br = a < -.9 || Math.abs(s.v) < .3 ? .3 : Math.max(0, (s.br || 0) - step); } const runs = s.link !== undefined, /* a parked one that was pushed has a speed, but nobody in it */ on = runs ? s.br > 0 ? 1 : 0 : s.run ? 1 : 2; let c = T.col[s.col % T.col.length][on]; const own = c, bent = s.dmg ? Bodies.of(s) : null; dead = s.dmg || null; // standing cars are dark, slowing ones brake
    if (see && on < 2 && (d < 90 || Weather.night)) roadLights(s, m, T, V, d, on);
    if (see && s.sig && d < 110) s.alarm ? blink(m, T.glow, 3, V.x, V.y, V.z, Sim.t > s.since && (Sim.t - s.since) % .9 < .45, 1.2) : blink(m, T.glow, s.sig, V.x, V.y, V.z, flashing);
    if (s.wearT !== s.type || s.wearN !== s.col) { s.wear = Wear.of(s); s.wearT = s.type; s.wearN = s.col; s.tint = T.col[s.col % T.col.length][0].map(Math.abs); } worn = s.wear; dead = null; if (s.dmg ? !s.dmg.car : Math.floor(s.wear[2] / 8192) % 8 === 7 && q < 8000) Broken.past(s); if (s.dmg && !bent && !Bodies.soon(s)) worn = Wear.hurt(s.wear, s.dmg);
    if (Wear.STRIDE[s.type] && d < 70 && runs) { s.spin = ((s.spin ?? s.f * 97) + (s.a > -.4 ? s.v * step / Wear.STRIDE[s.type] : 0)) % 6.2831853; c = Fade.wheels(c, 0, s.spin); } // legs and cranks go round, and rest while the brakes are on
    if (cast) { shadM.set(m); const low = bent && q < 260; if (low) worn = Wear.own(s.wear); for (let i = 0; i < 3; i++) { shadM[i] *= .955; shadM[4 + i] *= .97; shadM[8 + i] *= .985; } put(low ? bent.g.S : T.S, shadM, 0, c); worn = s.wear; if (s.dmg && !bent && !Bodies.soon(s)) worn = Wear.hurt(s.wear, s.dmg); } if (!see || q < 2500 && !(s.door > 0) && !Seen.boxed(m, T.box, 1)) return; /* its lamps and its shadow are laid out above: they reach into the picture sooner than the car */
    // the level goes by distance, with some slack so that it does not flip back and forth. A change is a quick dissolve, over in a quarter of a second: a car that keeps its distance is never left half way
    const L = T.L, n = L.length - 1, shows = d < 70 && (s.door > 0 || !!s.pick && s.pick.t >= 0); /* only the near model has doors that open */ let k = s.lod; const off = i => i > 1 || i >= n ? d : i ? d / Math.min(1.65, reach) : d / reach; /* how far detail goes is for the finer models; the far ones stay as they are */ if (s.fr !== tick - 1 || k === undefined) { for (k = 0; k < n && off(k) >= (L[k][1] + L[k][2]) / 2;) k++; s.lf = 1; } else { if (s.lf < 1) s.lf = Math.min(1, s.lf + step * 4); else if (!shows && k < n && off(k) > L[k][2]) { s.lo = k++; s.lf = 0.01; } else if (k > 0 && (shows || off(k - 1) < L[k - 1][1])) { s.lo = k; k = shows ? 0 : k - 1; s.lf = 0.01; } } s.lod = k; s.fr = tick;
    if (T.rolls && d < 70) { if (runs) s.spin = ((s.spin || 0) + s.v * step / T.rolls[2]) % 6.2831853; else if (s.steer === undefined) { const q = Math.abs(Math.round(s.x * 7 + s.z * 3)) % 10; s.steer = q < 7 ? 0 : (q - 8) * 3.4 || 1.6; } c = Fade.wheels(c, s.steer / 14 || 0, s.spin || 0); } // whoever parks leaves the wheels turned now and then
    const e = k === n && d > L[n][1] ? 1 - (d - L[n][1]) / (L[n][2] - L[n][1]) : 1, w = s.thin < 1 ? Math.min(s.thin, e) : e, near = bent ? Math.min(1, Math.max(0, (92 - Math.sqrt(q)) / 8)) : 0; if (near > 0) { const old = worn; worn = Wear.own(s.wear); const age = bent.age = Math.min(1, (bent.age || .02) + step / .13); if (age < 1 && near === 1) { put(bent.g, m, age, c); worn = old; put(L[k][0], m, -age, c); } else put(bent.g, m, near < 1 ? near : 0, c); /* the broken body takes the place of the whole one within an eighth of a second, not from one picture to the next */ worn = old; if (near < 1) { worn = Wear.hurt(s.wear, s.dmg); put(L[k][0], m, -near, c); } } else if (w < 1) put(L[k][0], m, w, c); else if (s.lf < 1) { put(L[s.lo][0], m, -s.lf, c); put(L[k][0], m, s.lf, c); } else put(L[k][0], m, 0, c);
    const turns = s.lf < 1, now = k < T.rooms, was_ = turns ? s.lo < T.rooms : now, code = now === was_ ? w < 1 ? w : 0 : now ? s.lf : -s.lf; // whoever sits inside fades only when the cabin does
    if (RIDE[s.type]) { if (!k || turns && !s.lo) riders(s, m, turns ? k ? -s.lf : s.lf : w < 1 ? w : 0, own, near > 0, false); if (now || was_) riders(s, m, code, own, true, true); }
    if (s.slip && T.slip && d < 46) paper(m, T.slip, d > 38 ? (46 - d) / 8 : 0);
    if (s.beam && d < 130) beams(m, V);
    if ((now || was_) && (runs || s.sat) && T.seat) { const D = KIT.driver, o = T.seat; seatM.set(m); for (let i = 0; i < 3; i++) seatM[12 + i] += m[i] * o[0] + m[4 + i] * o[1] + m[8 + i] * o[2]; worn = NEW; put(D.g, seatM, code, D.col[s.col % 3]); } // someone at the wheel of what moves
  }
  function paper(m, [x, y, z, uy, uz], code) { const o = seatM; for (let i = 0; i < 3; i++) { const X = m[i], Y = m[4 + i], Z = m[8 + i]; o[i] = -X; o[4 + i] = Y * uy + Z * uz; o[8 + i] = Y * uz - Z * uy; o[12 + i] = m[12 + i] + X * x + Y * y + Z * z; } o[3] = o[7] = o[11] = 0; o[15] = 1; worn = NEW; put(KIT.slip, o, code, WHITE); }
  // The player's own envelope: it lies there while the car stands, and is gone within a quarter of a second when it drives off. It is a picture only: nothing in car.js knows of it
  const MINE = { at: null, on: 0, x: 0, z: 0 };
  function mine() { if (MINE.on >= 1 && (Math.abs(P.speed) > .8 || Math.hypot(P.x - MINE.x, P.z - MINE.z) > 1.5 || Wreck.on)) { MINE.on = .99; if (toastT > .01 && MINE.line === $('tA').textContent) toastT = .01; } else if (MINE.on < 1) MINE.on = Math.max(0, MINE.on - step * 4); if (MINE.on > 0 && MINE.at) paper(player.body_.getWorldTransform().data, MINE.at, MINE.on < 1 ? MINE.on : 0); }
  // The two amber lamps on the patrol car's roof, one after the other, twice each
  function beams(m, V) { const t = Sim.t * 1.1 % 1, s = t < .5 ? -1 : 1, u = t * 2 % 1; if (u > .62 || u > .22 && u < .34) return; const x = s * .19, X = m[0] * x + m[4] * 1.832 + m[8] * -.02 + m[12], Y = m[1] * x + m[5] * 1.832 + m[9] * -.02 + m[13], Z = m[2] * x + m[6] * 1.832 + m[10] * -.02 + m[14], dx = V.x - X, dz = V.z - Z, h = Math.hypot(dx, dz) || 1; for (const [w, g] of [[.11, 1.5], [.34, .5]]) Look.lamp(X, Y, Z, w, w * .62, g, g * .52, g * .03, dz / h, -dx / h, V.x, V.y, V.z); }
  function passers() { // the people beyond the crowd: they come in where those go out (GONE1, GONE2)
    const V = Seen.V, K = KIT.far, far = Pace.WORK[pace.work].far ? 160 : 235, far2 = far * far, lo2 = GONE1 * GONE1; worn = NEW; for (let i = 0; i < Sim.far.length; i++) { const f = Sim.far[i]; if (!f.on) continue; const dx = f.x - V.x, dz = f.z - V.z, q = dx * dx + dz * dz; if (q < lo2 || q > far2 || !Seen.inView(f.x, f.y + 1, f.z, 1) || Seen.hidden(f.x, f.z, .6, f.y + 1.9)) continue;
      const d = Math.sqrt(q), a = Math.min(f.a, (far - d) / 25, (d - GONE1) / (GONE2 - 3 - GONE1)); if (a <= .01) continue; put(K.g[f.still || f.t * 3.7 % 2 < 1 ? 1 : 0], pose4(f.x, f.y, f.z, f.yaw, 0, 0), a < 1 ? a : 0, K.col[f.col % K.col.length]); }
  }
  function fleet() { // which vehicles to draw, and which throw a shadow
    Bodies.near(Seen.V.x, Seen.V.z);
    tick++;    const C = cam.camera, D = app.graphicsDevice; dots = .875 * D.height / Math.tan(C.fov * Math.PI / 360); zoom = Math.max(.7, Math.tan(C.fov * Math.PI / 360) * 1324 / (D.height / Math.min(D.maxPixelRatio, devicePixelRatio || 1))); for (const k in groups) { const g = groups[k]; g.n = g.cut = 0; if (g.S) g.S.n = 0; if (g.F) g.F.n = 0; }
    for (const s of Sim.cars) if (s.type !== 'lrv') vehicle(s, null); if (MINE.on > 0) mine(); if (KIT.far) passers();
    if (!scoot || scoot.of !== City.scoot) { scoot = City.scoot.map(([x, y, z, yaw, t, col = 0, roll = 0]) => ({ x, y, z, type: t, col, m: pose4(x, y, z, yaw, 0, roll).slice() })); scoot.of = City.scoot; for (const s of parked) s.m = pose4(s.x, s.y, s.z, s.yaw, s.pitch, s.roll).slice(); around.x = 1e9; }
    Bodies.fallen(Seen.V.x, Seen.V.z, (b, o) => { // what came off them: where damage.js has it. Dirt and age as on its car
      const s = o.of.car, c = KIT[s.type].col[(s.col || 0) % KIT[s.type].col.length][2]; EU.set(...o.q); V3.set(...o.p); M.setTRS(V3, EU, ONE); worn = Wear.own(s.wear || NEW); worn[2] -= Math.floor(worn[2] / 8192) % 8 * 8192; worn[3] -= worn[3] % 16384; put(b.g, M.data, 0, c); put(b.g.S, M.data, 0, c); worn = NEW; });
    { const V = Seen.V, A = around; if (Math.abs(V.x - A.x) + Math.abs(V.z - A.z) > 8 || Math.abs(zoom - A.zoom) > .03) { A.x = V.x; A.z = V.z; A.zoom = zoom; A.length = 0; for (const L of [parked, scoot]) for (const s of L) { const r = Math.max(120, KIT[s.type].end / zoom * 1.05) + 9, dx = s.x - V.x, dz = s.z - V.z; if (dx * dx + dz * dz < r * r) A.push(s); } } for (let i = 0; i < A.length; i++) vehicle(A[i], A[i].m); } // of what stands still, only what is near is looked at
    let all = 0; for (const k in groups) { const g = groups[k], S = g.S; const F = g.F, any = g.n + (F ? F.n : 0); if (any) all += any * (g.tris || (g.tris = g.mis.reduce((a, mi) => a + mi.mesh.primitive[0].count / 3, 0))); if (g.n && g.cut !== g.was) repaint(g); for (const mi of g.mis) { mi.instancingCount = g.n; if (mi.off !== undefined) mi.visible = !mi.off && g.n > 0; } if (F) { for (const mi of F.mis) { mi.instancingCount = F.n; mi.visible = F.n > 0; } for (const mi of g.mis) mi.visible = g.n > 0; if (F.n) F.vb.unlock(0, F.n * ROW * 4); } if (g.e.enabled !== any > 0) g.e.enabled = any > 0; if (g.n) g.vb.unlock(0, g.n * ROW * 4); if (!S) continue; for (const mi of S.mis) { mi.instancingCount = S.n; mi.visible = S.n > 0 && !mi.off; } if (S.n) S.vb.unlock(0, S.n * ROW * 4); }
    if (all > FULLEST) spare = Math.max(.55, spare - .1 * step); else if (all < FULLEST * .8 && spare < 1) spare = Math.min(1, spare + .04 * step);
    if (player && player.glow) { const V = Seen.V; if (camMode !== 2) playerLights(player.children[0].getWorldTransform().data, V); extras(player.children[0].getWorldTransform().data, V); Trains.shine(V); streetLights(V); Look.lamps(); const at = player.getPosition(), far = Math.hypot(at.x - V.x, at.z - V.z) > 60; /* from where the car is drawn, not from its last step */ far ? Look.mirror(V.x, City.ground(V.x, V.z), V.z) : Look.mirror(at.x, at.y - car.ride, at.z); if (camMode === 2) { const m = player.children[0].getWorldTransform(); Look.behind(m.data, Cabin.mirrors(m, cam, app.graphicsDevice.width / app.graphicsDevice.height)); } }
  }

  // ---------- people
  let speeds = [];
  // A person's material. The vertex alpha says what a point is: jacket (.66) and trousers (.33), which take the other colours that the material carries in its name; skin (.92), eyes (.96)
  // The picture of a person is also its relief: folds, seams, stubble and lids are darker where they lie deep. Two more looks at it, one pixel to the right and one down (at least most of a texel), give the slope
  const DYE = `
  float dye = vVertexColor.a;
  if (dye < 0.83) {
    dAlbedo *= dye > 0.5 ? ppl_a : dye > 0.25 ? ppl_b : ppl_c;
  } else if (dye < 0.94) ppSkin = 1.0; else if (dye < 0.98) ppEye = 1.0;
  #ifdef STD_DIFFUSE_TEXTURE
  {
    vec2 px = dFdx(vUv0), py = dFdy(vUv0), size = vec2(640.0, 560.0);
    float lx = length(px * size), ly = length(py * size), kx = max(1.0, 0.9 / (lx + 1e-4)), ky = max(1.0, 0.9 / (ly + 1e-4));
    const vec3 Y = vec3(0.3, 0.59, 0.11);
    float h = dot(albedoTexture, Y) + 0.012, hx = dot(texture2D({STD_DIFFUSE_TEXTURE_NAME}, vUv0 + px * kx).rgb, Y), hy = dot(texture2D({STD_DIFFUSE_TEXTURE_NAME}, vUv0 + py * ky).rgb, Y);
    hx = {STD_DIFFUSE_TEXTURE_DECODE}(vec4(hx)).r + 0.012; hy = {STD_DIFFUSE_TEXTURE_DECODE}(vec4(hy)).r + 0.012;
    if (ppSkin + ppEye < 0.5) { // folds stand out from the cloth round them (the same picture, softer), or the light of the whole sky would iron them flat
      float round_ = {STD_DIFFUSE_TEXTURE_DECODE}(vec4(dot(texture2D({STD_DIFFUSE_TEXTURE_NAME}, vUv0, 2.2).rgb, Y))).r + 0.012; dAlbedo *= clamp(pow(h / round_, 0.8), 0.72, 1.20);
    }
    ppSlope = clamp(vec2((hx - h) / ((hx + h) * kx), (hy - h) / ((hy + h) * ky)), -0.22, 0.22) * (1.0 - smoothstep(2.0, 5.0, max(lx, ly)));
    ppSlope *= ppEye > 0.5 ? 0.0 : ppSkin > 0.5 ? 0.0035 * (1.0 - smoothstep(0.04, 0.14, length(ppSlope))) : 0.027; // the edge of a brow or a beard is a change of colour, not a step
  }
  #endif
}`,
    RELIEF = `void getNormal() {
      vec3 n = dVertexNormalW, a = dFdx(vPositionW), b = dFdy(vPositionW), r = cross(b, n), q = cross(n, a);
      float d = dot(a, r); vec3 g = (r * ppSlope.x + q * ppSlope.y) * sign(d) / max(abs(d), 1e-9); g *= min(1.0, 0.85 / (length(g) + 1e-4));
      dNormalW = normalize(n - g);
    }`,
    // skin is dry (gloss .30, a wide weak sheen) and shines a little more on forehead, nose and lip: the vertex alpha says where
    SHINE = 'void getGlossiness() { float sheen = clamp((vVertexColor.a - 0.845) / 0.088, 0.0, 1.0); dGlossiness = ppEye > 0.5 ? 0.92 : ppSkin > 0.5 ? 0.30 + 0.24 * sheen : 0.10; }',
    WET = 'void getSpecularityFactor() { dSpecularityFactor = ppEye > 0.5 ? 1.0 : ppSkin > 0.5 ? 0.40 + 0.40 * clamp((vVertexColor.a - 0.845) / 0.088, 0.0, 1.0) : 0.16; }',
    // Sunlight goes into skin and comes out again a little farther on: 3.7 mm for red, 1.4 for green, 0.7 for blue. On a flat cheek that is nothing, round a nose, a lip or a finger it carries the light well past
    // the edge of the shade, red farthest (after Penner's skin that depends on the curvature). Thin ears and fingers let the sun through from behind. Cloth has a nap that catches light along its edge
    FLESH = `{
      float nv = 1.0 - max(dot(litArgs_worldNormal, dViewDirW), 0.0);
      if (ppSkin > 0.5) {
        vec3 sun = lt_sun * skySunAt(ltC, vPositionW.y);
        float bend = clamp(length(fwidth(dVertexNormalW)) / (length(fwidth(vPositionW)) + 1e-6), 32.0, 110.0), l = dot(dVertexNormalW, sky_L), sharp = max(dot(litArgs_worldNormal, sky_L), 0.0);
        vec3 w = vec3(0.0034, 0.0015, 0.0009) * bend, soft = max((l + w) / (1.0 + w), 0.0);
        dDiffuseLight += sun * max(soft - max(sharp, max(l, 0.0)), 0.0) * 0.70;
        float through = max(-l, 0.0) * smoothstep(0.1, 0.9, -dot(dViewDirW, sky_L)) * smoothstep(45.0, 100.0, bend);
        dDiffuseLight += sun * through * vec3(0.13, 0.035, 0.015);
      } else if (ppEye < 0.5) dDiffuseLight *= 1.0 + 0.22 * nv * nv * nv;
    }\n`,
    // Hair: strands run along v of the picture. Light glides off a strand as off a wire: a band across the head that moves with the eye, white from its skin, coloured from inside (after Kajiya, Kay and Scheuermann)
    // The strands run down the head from the crown; at the crown itself, where that says nothing, the light lies on the hair as on any rough thing
    LOCKS = `{ vec3 n = litArgs_worldNormal, T = vec3(0.0, 1.0, 0.0) - n * n.y; float side = length(T); T = side > 0.02 ? T / side : dViewDirW; side = smoothstep(0.15, 0.6, side);
      float g = ppGrey - 0.42; vec3 h = normalize(sky_L + dViewDirW), u = normalize(vec3(0.0, 1.0, 0.0) + dViewDirW); float p = dot(normalize(T + n * (0.10 + 0.70 * g)), h), q = dot(normalize(T + n * (0.70 * g - 0.12)), h), r = dot(normalize(T + n * (0.05 + 0.60 * g)), u), k = max(dot(n, h), 0.0); p = max(0.0, 1.0 - p * p); q = max(0.0, 1.0 - q * q); r = max(0.0, 1.0 - r * r);
      p = mix(pow(k, 24.0) * 0.6, pow(p, 60.0), side); q = mix(pow(k, 6.0) * 0.6, pow(q, 10.0), side); r = pow(r, 14.0) * side; float shine = 0.15 + 2.0 * ppGrey * ppGrey * 2.4;
      float nl = max(dot(n, sky_L), 0.0), sun = nl > 0.0 ? dAtten / (nl + 0.08) * smoothstep(-0.1, 0.4, nl) : 0.0; litArgs_emission += lt_sun * sun * (0.016 * p * shine + 0.11 * litArgs_albedo * q) + lt_sky * ltOpen * r * (0.010 + 0.20 * litArgs_albedo) * shine * smoothstep(-0.3, 0.5, n.y); }\n`,
    // each strand has a light back and lies in the shade of the one over it: the picture's grey, drawn apart, and its slope
    STRANDS = `
#ifdef STD_DIFFUSE_TEXTURE
  {
    ppGrey = albedoTexture.g; float lift = clamp(ppGrey * 2.38, 0.0, 2.2); dAlbedo *= 0.48 + 0.52 * lift;
    vec2 uv = {STD_DIFFUSE_TEXTURE_UV}, px = dFdx(uv), py = dFdy(uv); float far = smoothstep(2.0, 5.0, max(length(px * vec2(512.0, 640.0)), length(py * vec2(512.0, 640.0))));
    float hx = {STD_DIFFUSE_TEXTURE_DECODE}(texture2D({STD_DIFFUSE_TEXTURE_NAME}, uv + px)).g, hy = {STD_DIFFUSE_TEXTURE_DECODE}(texture2D({STD_DIFFUSE_TEXTURE_NAME}, uv + py)).g;
    ppSlope = clamp(vec2(hx - ppGrey, hy - ppGrey), -0.25, 0.25) * 0.0024 * (1.0 - far);
  }
#endif
`;
  // Their own shadow is thrown by the simple figure, and one point of the map is 8 cm wide: read it 3.5 cm towards the sun, or the cloth is speckled with the shade of itself
  let NEAR = '';
  // what light shoes are multiplied by: worn white, black, brown, blue grey, sand, dark grey
  const SHOES = [[.92, .90, .86], [.16, .16, .17], [.46, .36, .27], [.36, .41, .47], [.66, .60, .50], [.28, .27, .26]];
  function dress(r) {
    const looks = [[[1, 1, 1], [1, 1, 1]]]; let pram = false, src = pc.ShaderChunks.get(app.graphicsDevice, pc.SHADERLANGUAGE_GLSL); NEAR = NEAR || src.get('lightFunctionShadowPS').replace('vec3 surfacePosition = worldPosition;', 'vec3 surfacePosition = worldPosition + sky_L * 0.035;'); const end = (s, add) => { const k = s.lastIndexOf('}'); return s.slice(0, k) + add + s.slice(k); };
    for (const a of r.materials) { const m = a.resource, c = m.shaderChunks.glsl;
      if (/^hair/.test(m.name)) { // the picture's alpha is made as steep as one pixel, so the edge of a lock is a line and no pattern of dots
        c.set('litUserDeclarationPS', 'float ppGrey = 0.42; vec2 ppSlope = vec2(0.0);\n'); c.set('opacityPS', end(src.get('opacityPS'), ' dAlpha = clamp((dAlpha - 0.45) / max(fwidth(dAlpha), 0.05) + 0.5, 0.0, 1.0);\n')); c.set('diffusePS', end(c.get('diffusePS') || src.get('diffusePS'), STRANDS)); c.set('normalMapPS', RELIEF); c.set('lightFunctionShadowPS', NEAR); c.set('endPS', LOCKS + src.get('endPS')); m.shaderChunksVersion = '2.24'; m.alphaToCoverage = true; m.alphaTest = .3; m.update(); continue; }
      if (!/^person/.test(m.name)) continue; pram = /#pram/.test(m.name); for (const l of m.name.split('|').slice(1)) looks.push(l.split(';').map(c => c.split(',').map(Number)));
      const s = c.get('diffusePS') || src.get('diffusePS'); c.set('litUserDeclarationPS', 'float ppSkin = 0.0, ppEye = 0.0; vec2 ppSlope = vec2(0.0);\n'); c.set('diffusePS', 'uniform vec3 ppl_a;\nuniform vec3 ppl_b;\nuniform vec3 ppl_c;\n' + s.slice(0, s.lastIndexOf('}')) + DYE + s.slice(s.lastIndexOf('}') + 1)); c.set('normalMapPS', RELIEF); c.set('lightFunctionShadowPS', NEAR); c.set('glossPS', SHINE); c.set('specularityFactorPS', WET); c.set('endPS', FLESH + src.get('endPS')); m.shaderChunksVersion = '2.24'; m.useMetalnessSpecularColor = true; m.specularityFactor = .5; m.setParameter('ppl_a', [1, 1, 1]); m.setParameter('ppl_b', [1, 1, 1]); m.setParameter('ppl_c', [1, 1, 1]); m.update(); }
    r.looks = looks; return { looks, pram }; // trains.js dresses the people at the stops
  }
  // needs only the models and how many people there are, so it may run long before Sim knows them. Who pushes a pram is told to Sim afterwards: prams()
  const FOLK = small ? pace.known && pace.rung() >= pace.top - 1 ? 32 : 26 : 40, /* a phone that held everything on the last visit has more people out */ prams = () => crowd.forEach((o, i) => { Sim.peds[i].pram = o.pram; });
  function* people(res, n = FOLK) {
    const BOX = new pc.BoundingBox(new pc.Vec3(0, 1, 0), new pc.Vec3(1.4, 1.25, 1.4));
    speeds = Array.from({ length: PEOPLE }, (_, i) => META[i]); const dressed = res.slice(0, PEOPLE).map(dress); for (const r of res) for (const q of r.materials) if (q.resource) { const m = Fade.one(q.resource); if (!m.alphaToCoverage && !m.whole) m.whole = Fade.whole(m); }
    for (let i = 0; i < n; i++) {
      yield; const r = res[i % PEOPLE], e = r.instantiateRenderEntity({ castShadows: true }); Swag.hang(e, i % PEOPLE, app.graphicsDevice);
      const o = { e, hi: [], lo: [], mh: [], ml: [], clip: '', lh: undefined, ll: undefined, kh: 0, kl: 0, a: 1, x: 0.1, z: 0.1, i, cs: undefined, names: r.animations.map(a => a.resource.name || a.name), rig: Folk.rig(e), spin: .01, yaw: .01, amp: 1, go: 0, stay: 0, round: false, does: '' };
      for (const c of e.findComponents('render')) { const lo = /^lod/.test(c.entity.name); (lo ? o.lo : o.hi).push(c); (lo ? o.ml : o.mh).push(...c.meshInstances); const { looks, pram } = dressed[i % PEOPLE], l = looks[(Math.floor(i / PEOPLE) + (i % PEOPLE === 13 ? 2 : 0)) % looks.length]; /* the courier who is met most wears blue, not yellow */ o.pram = pram; c.customAabb = BOX; if (lo) for (const m of c.meshInstances) m.isVisibleFunc = v => o.show || v !== cam.camera.camera && v.projection === pc.PROJECTION_ORTHOGRAPHIC; /* a simple figure throws the shadow of the fine one too, unseen itself; one box for all saves working it out from the bones */ else c.castShadows = false; for (const m of c.meshInstances) { if (m.material.whole) Fade.both(m, m.material.whole); m.setParameter('ppl_a', l[0]); m.setParameter('ppl_b', l[1]); m.setParameter('ppl_c', SHOES[(i * 5 + Math.floor(i / PEOPLE)) % 6]); } }
      e.addComponent('anim', { activate: true, speed: 1 }); o.anims = {}; r.animations.forEach(a => { const t = a.resource; o.anims[(t.name || a.name).split('.')[0]] = t; }); app.root.addChild(e); crowd.push(o); e.enabled = false;
    }
  }
  let beat = 0;
  const LOD1 = 14, LOD2 = 18, GONE1 = 70, GONE2 = 81; // simple model from here on, dissolved by there. Sim puts new people beyond GONE2 or out of sight
  const UNIFORM = [[.045, .066, .135], [.10, .13, .19]]; // what jacket and trousers of the figure are multiplied by: dark blue
  function wear(o, on) { o.uniform = on; for (const m of [...o.mh, ...o.ml]) { if (on && !m.own) m.own = [m.getParameter('ppl_a')?.data, m.getParameter('ppl_b')?.data]; m.setParameter('ppl_a', on ? UNIFORM[0] : m.own[0]); m.setParameter('ppl_b', on ? UNIFORM[1] : m.own[1]); } }
  function pose(o, q, dt, cut) {
    if (q.on) {
      const tx = q.x, tz = q.z, px = o.tx === undefined ? tx : o.tx, pz = o.tz === undefined ? tz : o.tz;
      const step = Math.hypot(tx - px, tz - pz), targetD = Math.hypot(tx - Seen.V.x, tz - Seen.V.z), active = o.a > 0;
      o.tx = tx; o.tz = tz;
      if (Math.abs(tx - o.x) + Math.abs(tz - o.z) > 3) o.a = cut ? 1 : 0;
      const leap = active && !cut && step > .25 && step < 3 && q.leap > .3 && targetD > 18;
      if (leap) o.ease = .15;
      if (o.rx === undefined || o.rz === undefined || cut || targetD <= 12 || o.a <= 0) { o.rx = tx; o.rz = tz; o.ease = 0; }
      if (o.ease > 0 && targetD > 18 && o.a > 0 && !cut) {
        const k = 1 - Math.exp(-dt * 10);
        o.rx += (tx - o.rx) * k; o.rz += (tz - o.rz) * k; o.ease = Math.max(0, o.ease - dt);
        if (Math.hypot(tx - o.rx, tz - o.rz) < .02 || o.ease === 0) { o.rx = tx; o.rz = tz; o.ease = 0; }
      } else { o.rx = tx; o.rz = tz; }
      o.x = o.rx; o.z = o.rz;
    } o.a = q.on ? cut ? 1 : Math.min(1, o.a + dt * 3) : Math.max(0, o.a - dt * 3); if (!o.a && q.leave) q.held = q.leave = false;
    if (!!q.uniform !== !!o.uniform) wear(o, !!q.uniform); const c = Seen.V, e = o.e, dx = o.x - c.x, dz = o.z - c.z, d = Math.hypot(dx, dz), y = City.ground(o.x, o.z); let vis = o.a > 0 && d < GONE2 && dx * c.fx + dz * c.fz > -6; if (vis && d > 12) vis = Seen.inView(o.x, c.y, o.z, 1.2 + d * (e.enabled ? .09 : .06)) && !Seen.hidden(o.x, o.z, 1.2, y + 2.2) || d < 60 && Seen.casts(o.x, y + .9, o.z, 2, 1.9); q.seen = vis; if (e.enabled !== vis) e.enabled = vis; if (!vis) { o.ran = false; o.does = ''; return; } // what they have with them shows with them
    const busy = o.rig && Folk.busy(q, o.rig), want = Folk.does(o, q, dt, o.anims), walk = want === 'walk' || want === 'walkphone', round = o.round, a = e.anim; if (o.clip !== want) { const has = o.has = o.has || {}; if (!has[want]) { has[want] = true; a.assignAnimation(want, o.anims[want], undefined, 1, true); } if (o.clip) a.baseLayer.transition(want, walk ? .22 : /^walk/.test(o.clip) ? .32 : .5); else { a.baseLayer.play(want); if (!walk) a.baseLayer.activeStateCurrentTime = o.i * 1.37 % 3.9; } o.clip = want; }
    const tall = dots / d, every = busy || tall > (o.every === 1 ? 56 : 62) ? 1 : tall > (o.every === 2 ? 28 : 32) ? 2 : 3; o.every = every; const go = q.st === 'walk' || q.dodge > 0 ? q.k : .35, near = o.rig && !q.act && d * zoom < 22, amp = near ? Math.min(1, Math.sqrt(go)) : 1;
    if (walk) o.amp = o.go > 0 ? o.amp + (amp - o.amp) * Math.min(1, dt * 6) : amp; o.go = Math.max(0, Math.min(1, o.go + (walk ? dt / .22 : -dt / .32))); o.stay = Math.max(0, Math.min(1, o.stay + (q.pram || q.phone ? dt : -dt) / .3)); /* how far the clips have blended over to walking, to a phone */ a.speed = (walk ? (q.dodge > 0 ? 2.2 : go / o.amp) : .72 + .06 * (o.i * 7 % 11)) * every; a.playing = every === 1 || (beat + o.i) % every === 0; // below 60 points of height every second picture, below 30 every third: larger, and the legs are seen to stand still while the body moves on
    const far = d * zoom > (o.far ? LOD1 : LOD2) * share; if (o.far === undefined || cut) o.ft = +far; o.far = far; o.ft = far ? Math.min(1, o.ft + dt * 4) : Math.max(0, o.ft - dt * 4); const t = o.ft, v = o.a * (1 - Fade.turn(o, 'gone', d, GONE1, GONE2 - 3, o.now = (o.now || 0) + dt)), hi = t < 1, lo = t > 0, kh = t > 0 ? -t : v < 1 ? v || .001 : 0, kl = t < 1 ? t : v < 1 ? v || .001 : 0; if (hi !== o.lh) { o.lh = hi; for (const r of o.hi) r.enabled = hi; } const cs = d < 60 && Seen.casts(o.x, y + .9, o.z, 2, 1.9), on = lo || cs, ks = lo ? kl : 0; o.show = lo; if (on !== o.ll) { o.ll = on; for (const r of o.lo) r.enabled = on; } if (hi && kh !== o.kh) Fade.set(o.mh, o.kh = kh); if (on && ks !== o.kl) Fade.set(o.ml, o.kl = ks);
    if (cs !== o.cs) { o.cs = cs; for (const r of o.lo) r.castShadows = cs; } // as far as the shadow map reaches, and into the picture
    if (o.ran && o.rig && !q.clip) { // the clip has written the bones since the last picture
      Folk.self(o.rig, o.i % PEOPLE, o.i, o.t = (o.t || o.i * 7.3) + dt * every, o.go, q.pram ? 1 : o.stay);
    }
    const fresh = o.ran; o.ran = a.playing;
    const short = 1 + (o.amp - 1) * o.go; if (fresh && near && short < .985) Folk.stride(o.rig, short, !q.pram && !q.phone); // the shorter steps come and go with the walking
    if (o.rig) { const stay = q.clip && q.clip !== 'talk' && q.clip !== 'wait' || q.act ? 0 : Math.min(1, (16 - d * zoom) / 3); if (stay <= 0) o.rig.fresh = 0; else if (fresh) Folk.plant(o.rig, q, dt, stay, !walk && q.v < .05); } // feet do not slide where one could see it
    e.setPosition(o.x, busy ? Folk.pose(o.rig, q, dt, y, City.ground) : y, o.z); e.setEulerAngles(0, q.yaw * R2D + 180, 0);
  }

  // ---------- where one is, and what the page says
  let names = []; // [name, x1, z1, x2, z2]
  const streetBest = new Map(), streetBig = n => /King|Embarcadero/.test(n) ? 17 : 11;
  const streetOf = (x, z) => { streetBest.clear(); for (let i = 0; i < names.length; i++) { const q = names[i], a = q[1], b = q[2], c = q[3], e = q[4]; if ((a < c ? a : c) - 30 > x || (a > c ? a : c) + 30 < x || (b < e ? b : e) - 30 > z || (b > e ? b : e) + 30 < z) continue; const ex = c - a, ez = e - b, t = Math.max(0, Math.min(1, ((x - a) * ex + (z - b) * ez) / (ex * ex + ez * ez || 1))), d = Math.hypot(x - a - ex * t, z - b - ez * t), n = q[0]; if (d < (streetBest.get(n) ?? 1e9)) streetBest.set(n, d); } let n0 = '', d0 = 1e9, n1 = '', d1 = 1e9; for (const [n, d] of streetBest) { if (d < d0) { n1 = n0; d1 = d0; n0 = n; d0 = d; } else if (d < d1) { n1 = n; d1 = d; } } if (!n0 || d0 > 24) return z > 200 && x > 5 && x < 290 ? 'Oracle Park' : 'SoMa'; return n1 && d0 < streetBig(n0) && d1 < streetBig(n1) && !/King|Embar/.test(n0 + n1) || (n1 && d1 < 9) ? n0 + ' & ' + n1 : n0; };
  const was = {}, text = (id, v) => { if (was[id] !== v) { was[id] = v; $(id).textContent = v; } }; // the page is only touched when something changed
  let told311 = null, toastT = 0; const toast = (a, b = '') => { $('tA').textContent = a; $('tB').textContent = b; $('toast').classList.add('on'); toastT = 3.6; }, sayHole = (a, b) => { toast(a, b); return true; };

  // ---------- minimap
  // Still parts (blocks, buildings, water, parks) are one small picture; the streets are drawn as lines each time, so they stay sharp at any size
  let mapImg, ways; const MS = 1.1, mapCtx = () => $('map').getContext('2d'), MAJOR = /^(2nd|3rd|4th|King|The Emb|Bryant|Brannan|Townsend)/, INKS = { road: '#4b555b', block: '#283034', house: '#374147', water: '#16465f', park: '#2f5a41', minor: '#6d787f', major: '#aeb8bd', car: '#0f1315', hot: '#ff5a2a', ink: '#101416' };
  function makeMap(d) { const [x0, x1, z0, z1] = [-460, 1140, -410, 430], c = document.createElement('canvas'); c.width = (x1 - x0) * MS; c.height = (z1 - z0) * MS; const g = c.getContext('2d'), X = v => (v / 100 - x0) * MS, Z = v => (v / 100 - z0) * MS; g.fillStyle = INKS.road; g.fillRect(0, 0, c.width, c.height); const T = (t, col) => { g.fillStyle = col; g.strokeStyle = col; g.lineWidth = .6; g.beginPath(); for (let i = 0; i < t[1].length; i += 3) { const [a, b, e] = [t[1][i] * 2, t[1][i + 1] * 2, t[1][i + 2] * 2]; g.moveTo(X(t[0][a]), Z(t[0][a + 1])); g.lineTo(X(t[0][b]), Z(t[0][b + 1])); g.lineTo(X(t[0][e]), Z(t[0][e + 1])); } g.fill(); }; if (d.water) T(d.water, INKS.water); T(d.side, INKS.block); T(d.isl, INKS.block); for (const b of d.b) T([b[0], b[1]], INKS.house); T(d.sf.grass, INKS.park); Edge.map(g, X, Z, c.width, c.height, d.play); mapImg = { c, x0, z0, play: new Path2D(), rect: [X(d.play[0] * 100), X(d.play[1] * 100), Z(d.play[2] * 100), Z(d.play[3] * 100)] }; mapImg.play.rect(X(d.play[0] * 100), Z(d.play[2] * 100), (d.play[1] - d.play[0]) * MS, (d.play[3] - d.play[2]) * MS);
    ways = [[], []]; for (const [n, a, b, e, f] of names) ways[+MAJOR.test(n)].push([(a - x0) * MS, (b - z0) * MS, (e - x0) * MS, (f - z0) * MS]); Nav.keep(d); }
  // What the small maps need of it, ten times a second. x, z: the car in points of the picture; r: how far one sees. Safari copies a whole canvas each time it is drawn from, six megabytes
  // here: so each map has a cut-out of its own, renewed after 36 m; and only streets in reach are drawn, and nothing is cut off at the edge of the world where that is far
  const cuts = {}, ROOM = 40; function around_(who, x, z, r) {
    const H = Math.ceil(r + ROOM), t = cuts[who] || (cuts[who] = { x: 1e9, z: 1e9 }); if (!t.c) { t.c = document.createElement('canvas'); t.c.width = t.c.height = H * 2; t.g = t.c.getContext('2d', who === 'cabin' ? { willReadFrequently: true } : undefined); }
    if (Math.abs(x - t.x) > ROOM || Math.abs(z - t.z) > ROOM) { t.x = Math.round(x); t.z = Math.round(z); t.g.clearRect(0, 0, H * 2, H * 2); t.g.drawImage(mapImg.c, t.x - H, t.z - H, H * 2, H * 2, 0, 0, H * 2, H * 2); } t.left = t.x - H; t.top = t.z - H; return t;
  }
  function streets(g, i, x, z, r) { r += 8; g.beginPath(); for (const [a, b, c, d] of ways[i]) { const X = c - a, Z = d - b, t = Math.max(0, Math.min(1, ((x - a) * X + (z - b) * Z) / (X * X + Z * Z || 1))); if (Math.hypot(a + X * t - x, b + Z * t - z) < r) { g.moveTo(a, b); g.lineTo(c, d); } } g.stroke(); }
  const rimmed = (g, x, z, r) => { const [a, b, c, d] = mapImg.rect; if (x - a < r || b - x < r || z - c < r || d - z < r) g.clip(mapImg.play); };
  function drawMap() { const c = $('map'), g = mapCtx(), n = c.width, k = 1.42 * n / 260, u = n / 354, my = n * .62; g.setTransform(1, 0, 0, 1, 0, 0); g.save(); g.fillStyle = Edge.tint || INKS.road; g.fillRect(0, 0, n, n); g.translate(n / 2, my); g.rotate(P.yaw); g.scale(k, k); const px = (P.x - mapImg.x0) * MS, pz = (P.z - mapImg.z0) * MS, R = 148 /* to the corners */, t = around_('hud', px, pz, R); g.translate(-px, -pz); g.drawImage(t.c, t.left, t.top);
    rimmed(g, px, pz, R); g.lineCap = g.lineJoin = 'round'; g.strokeStyle = INKS.minor; g.lineWidth = 3.4 * MS; streets(g, 0, px, pz, R); g.strokeStyle = INKS.major; g.lineWidth = 7.5 * MS; streets(g, 1, px, pz, R); Nav.mini(g, { x0: mapImg.x0, z0: mapImg.z0, s: MS, w: 6.5 }); g.fillStyle = INKS.car; for (const s of Sim.cars) if (Math.hypot(s.x - P.x, s.z - P.z) < 120) { g.beginPath(); g.arc((s.x - mapImg.x0) * MS, (s.z - mapImg.z0) * MS, 1.6, 0, 7); g.fill(); } g.restore();
    g.fillStyle = '#fff'; g.strokeStyle = INKS.ink; g.lineWidth = 7 * u; g.lineJoin = 'round'; g.beginPath(); g.moveTo(n / 2, my - 22 * u); g.lineTo(n / 2 + 15 * u, my + 16 * u); g.lineTo(n / 2, my + 8 * u); g.lineTo(n / 2 - 15 * u, my + 16 * u); g.closePath(); g.stroke(); g.fill();
    Nav.rim(g, n, my, k * MS); }

  // ---------- controls
  // A tap signals, a hold in the seat looks at the mirror until the finger lifts. Check in real time, even on a slow phone.
  function signals(grab) {
    let active = null, way = 0, timer = 0, long = false;
    const press = (id, side) => {
      if (active !== null || held || state !== 'drive') return;
      active = id; way = side;
      if (camMode === 2) {
        intro = 0; // stay in the seat for this drive. Only the camera and settings buttons save a preference.
        // A second finger may be panning the view. That blocks a glance but must not turn a hold into a tap.
        timer = setTimeout(() => { long = true; if (camMode === 2 && orb.id === null) orb.mirror = way; }, 220);
      }
    };
    const end = (id, ok) => {
      if (active !== id || active === null) return;
      clearTimeout(timer);
      if (ok && !long) stalk.tap(way);
      active = null; long = false; orb.mirror = 0;
    };
    const button = (el, side) => {
      el.addEventListener('pointerdown', e => { if (e.button) return; grab(el, e); press(e.pointerId, side); });
      el.addEventListener('pointerup', e => end(e.pointerId, true));
      el.addEventListener('pointercancel', e => end(e.pointerId, false));
      el.addEventListener('lostpointercapture', e => end(e.pointerId, false));
      el.onclick = e => { if (!e.detail && active === null && !held && state === 'drive') stalk.tap(side); }; // keyboard and voice
    };
    button($('leftSignal'), 2); button($('rightSignal'), 1);
    addEventListener('keydown', e => {
      if (!e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey && (e.code === 'Comma' || e.code === 'Period')) press(e.code, e.code === 'Comma' ? 2 : 1);
    });
    addEventListener('keyup', e => end(e.code, true));
    const cancel = () => end(active, false);
    addEventListener('blur', cancel); addEventListener('pagehide', cancel); document.addEventListener('visibilitychange', cancel);
    return cancel;
  }
  function options(mode, view) {
    const box = $('setup'), form = $('choices'), fields = form.elements, wet = !!window.SOMA_WET;
    const update = () => {
      $('pedalHelp').textContent = fields.driving.value === '1' ? 'Direct throttle. You control corner speed and signals.' : 'Gas holds speed. The car eases off and signals in turns.';
      $('apply').textContent = (fields.road.value === 'wet') === wet ? 'Resume' : 'Reload drive';
    };
    mode(store.get('soma-sim') === '1');
    $('report').onclick = $('options').onclick = e => {
      if (held || state !== 'drive') return;
      const report = e.currentTarget === $('report');
      box.classList.toggle('report', report);
      $('setupTitle').textContent = report ? 'Performance report' : 'Driving settings';
      $('sendCheck').checked = false;
      fields.driving.value = input.direct ? '1' : '0';
      fields.road.value = wet ? 'wet' : 'dry';
      fields.view.value = String(camMode);
      update(); box.showModal(); hold(true);
    };
    form.onchange = update;
    $('discard').onclick = () => box.close();
    box.onclose = () => hold(false);
    form.onsubmit = e => {
      e.preventDefault();
      const direct = fields.driving.value === '1', rain = fields.road.value === 'wet';
      mode(direct); store.set('soma-sim', direct ? '1' : '0');
      view(+fields.view.value);
      box.close();
      if (rain !== wet) RoadWeather.set(rain);
    };
  }
  // A drag points the camera. Only a finger still moving as it leaves the screen gives it momentum.
  function pan(e) {
    if (e.type === 'pointerdown') {
      if (orb.id !== null || orb.mirror || e.target.closest('#steer,#ped,button')) return;
      e.preventDefault(); orb.returning = 0; orb.id = e.pointerId; orb.x = e.clientX; orb.yy = e.clientY;
      orb.stamp = e.timeStamp; orb.t = orb.v = 0;
    } else if (e.pointerId === orb.id) {
      if (e.type === 'pointermove') {
        const k = 4.2 / Math.min(innerWidth, 560), a = (e.clientX - orb.x) * k * (camMode === 2 ? 1 : -1);
        // Estimate angular speed in seconds, independent of how often the browser sends moves.
        const dt = e.timeStamp > orb.stamp ? (e.timeStamp - orb.stamp) / 1000 : 1 / 60, keep = Math.exp(-30 * dt);
        orb.v = orb.v * keep + a / dt * (1 - keep); orb.y += a; orb.p += (e.clientY - orb.yy) * k * .55;
        orb.x = e.clientX; orb.yy = e.clientY; orb.stamp = e.timeStamp;
      } else {
        // Allow a sample at 30 Hz. After 100 ms without motion the driver has settled on a view.
        const flick = !reduce && e.type === 'pointerup' ? Math.max(0, Math.min(1, (100 - (e.timeStamp - orb.stamp)) / 66)) : 0;
        orb.v = Math.max(-3.5, Math.min(3.5, orb.v)) * flick; orb.id = null; orb.t = 0;
      }
    }
  }
  function controls() {
    const horn = $('horn'); let hornId = null;
    const quiet = () => { hornId = null; input.hn = 0; horn.classList.remove('on'); };
    horn.addEventListener('pointerdown', e => { grab(horn, e); hornId = e.pointerId; input.hn = 1; horn.classList.add('on'); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) horn.addEventListener(t, e => { if (e.pointerId === hornId) quiet(); });
    // Two thumbs, see touch.js. They are followed on the whole window, so one that slides out of its corner keeps its job; a newer finger in the same corner takes over, so a touch whose end the browser never told cannot stay
    const st = $('steer'), ped = $('ped'), gas = $('gas'), brk = $('brake'), slip = $('slip'), knob = $('knob'), S = new Touch.Steer(), F = new Touch.Foot(), W = new Touch.Flick(), gears = d => { if (state !== 'drive') return; const ok = car.paddle(d); hud = 1; if (ok) { store.set('soma-gears', '9'); shown2 = 9; if (navigator.vibrate && !reduce) navigator.vibrate(12); } knob.classList.remove('up', 'dn'); void knob.offsetWidth; knob.classList.add(d > 0 ? 'up' : 'dn'); }; let sid = null, pid = null, thumbs = matchMedia('(pointer:coarse)').matches, shown = 0, foot = '', knows = store.get('soma-slid') === '1', kg = 0, kb = 0;
    // Each pedal fills from below by as much as it gives. The bar follows with a small, even lag, so that it glides between two reports of the thumb
    const press = () => { if (F.on === foot) return; foot = F.on; gas.classList.toggle('on', foot === 'gas'); brk.classList.toggle('on', foot === 'brake'); }, fills = [gas, brk].map(key => ({ key, bar: key.querySelector('i'), v: 0, drawn: -1, low: false, full: false }));
    const mark = (f, name, on) => { if (f[name] !== on) { f[name] = on; f.key.classList.toggle(name, on); } };
    const fill = (f, v, dt) => {
      f.v += (v - f.v) * (1 - Math.exp(-dt * (v > 0 ? 30 : 16)));
      if (Math.abs(v - f.v) < .002) f.v = v;
      if (Math.abs(f.v - f.drawn) < .0005) return;
      f.drawn = f.v;
      f.bar.style.transform = `translate3d(0,${(101 - f.v * 101).toFixed(2)}%,0)`;
      mark(f, 'low', f.v > (f.low ? .15 : .19)); // the bar is behind the word; not the same height on the way back, or it would blink there
      mark(f, 'full', f.v > (f.full ? .86 : .90));
    };
    const land = e => { const g = gas.getBoundingClientRect(), b = brk.getBoundingClientRect(); F.down(e.clientX, e.clientY, e.timeStamp, { mid: (b.right + g.left) / 2, top: (b.top + slip.getBoundingClientRect().bottom) / 2, way: Touch.reach(innerWidth, innerHeight), foot: innerHeight }, P.speed); press(); }; // the page's layout is read once, when the thumb comes down
    const offS = () => { sid = null; S.up(); st.classList.remove('on'); }, offP = t => { pid = null; F.up(t); press(); }, off = () => { offS(); offP(); if (orb.id !== null) orb.v = 0; orb.id = null; }, grab = (el, e) => { e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch { } };
    const cancel = signals(grab), view = m => {
      cancel(); intro = 0; pull = 0;
      look(m); store.set('soma-view', String(m)); orb.y = orb.p = orb.v = orb.returning = 0;
      $('cam').classList.remove('here');
    };
    options(direct => { S.direct = F.direct = input.direct = direct; kg = kb = input.key = 0; }, view);
    // A finger on the open picture walks round the car, or turns the driver's head. It lets go by itself once the car drives on
    $('ui').addEventListener('pointerdown', pan);
    for (const t of ['pointermove', 'pointerup', 'pointercancel']) addEventListener(t, pan);
    st.addEventListener('pointerdown', e => { grab(st, e); sid = e.pointerId; thumbs = true; S.down(e.clientX, Touch.travel(innerWidth, innerHeight)); W.down(e.clientX, e.clientY, e.timeStamp); st.classList.add('on'); }); ped.addEventListener('pointerdown', e => { grab(ped, e); pid = e.pointerId; land(e); });
    addEventListener('pointermove', e => { if (e.pointerId === sid) { S.move(e.clientX); const f = W.move(e.clientX, e.clientY, e.timeStamp); if (f) gears(f); } else if (e.pointerId === pid) { F.move(e.clientX, e.clientY, e.timeStamp, P.speed); press(); } }); for (const t of ['pointerup', 'pointercancel']) addEventListener(t, e => { if (e.pointerId === sid) offS(); if (e.pointerId === pid) offP(e.type === 'pointerup' ? e.timeStamp : 0); });
    for (const t of ['touchend', 'touchcancel']) addEventListener(t, e => { if (!e.touches.length) off(); });
    // Losing focus can swallow the release. Do not sound the horn or carry a pedal press through a pause.
    const interrupt = () => {
      off(); quiet(); F.twice = false;
      for (const k in keys) keys[k] = 0;
      kg = kb = input.key = 0;
    };
    addEventListener('blur', interrupt); addEventListener('pagehide', interrupt); document.addEventListener('visibilitychange', interrupt);
    addEventListener('keydown', e => { if (e.repeat || held) return;
      if (e.code === 'KeyP' && !e.ctrlKey && !e.metaKey && !e.altKey) { $('options').click(); return; }
      // Space always drifts, even just after a toolbar click. Enter activates a focused button.
      keys[e.code] = 1; if (/Arrow|Space/.test(e.code)) e.preventDefault(); if (e.code === 'KeyC') $('cam').click(); if (e.code === 'KeyR') $('reset').click(); if (e.code === 'KeyM') $('mute').click(); if (e.code === 'KeyV') $('air').click(); if (e.code === 'KeyE') F.twice = true; if (e.code === 'KeyX') gears(1); if (e.code === 'KeyZ') gears(-1); if (e.code === 'Enter' && state === 'menu') start(); }); addEventListener('keyup', e => keys[e.code] = 0);
    for (const t of ['contextmenu', 'gesturestart', 'dblclick']) document.addEventListener(t, e => e.preventDefault()); $('ui').addEventListener('touchmove', e => e.preventDefault(), { passive: false });
    { const T = $('tools'), M = $('more'); let t = 0; const open = on => { T.classList.toggle('open', on); M.setAttribute('aria-expanded', on); }, wait = () => { clearTimeout(t); t = setTimeout(open, 3500, false); }; M.onclick = () => { open(!T.classList.contains('open')); wait(); }; T.addEventListener('pointerdown', wait); } /* upright, one key holds the other five */
    $('cam').onclick = () => view([2, 0, 1][camMode]); $('mute').onclick = () => { muted = !muted; store.set('soma-mute', muted ? '1' : '0'); Sound.mute(muted); $('mute').setAttribute('aria-pressed', muted); $('mute').classList.toggle('off', muted); }; $('mute').classList.toggle('off', muted); $('reset').onclick = () => { cancel(); stalk.reset(); unstick(); if (Wreck.on) { Wreck.mend(car); mended(); } }; $('mend').onclick = repair; $('air').onclick = () => weather(Weather.next());
    document.addEventListener('visibilitychange', () => Sound.pause(document.hidden || held));
    input.held = () => sid !== null || pid !== null;
    input.read = dt => { const k = (keys.ArrowRight || keys.KeyD ? 1 : 0) - (keys.ArrowLeft || keys.KeyA ? 1 : 0); if (k) thumbs = false; input.key = (input.key || 0) + ((k - (input.key || 0)) * Math.min(1, dt * 7)); if (sid === null) S.key(input.key); const t = S.read(dt, car); if (F.twice) { F.twice = false; if (state === 'drive') { car.enliven(); hud = 1; asked = 9; store.set('soma-20', '9'); } }
      input.steer = -t; const f = F.read(dt, car), slide = f.drift || input.td || keys.Space; { const w = keys.ArrowUp || keys.KeyW, s = keys.ArrowDown || keys.KeyS; kg = Touch.key(kg, w, dt, s); kb = s ? Touch.key(kb, s, dt) : Math.max(0, kb - dt * 8); } input.gas = Math.max(input.tg || 0, f.gas, slide ? 1 : kg); input.brake = Math.max(input.tb || 0, f.brake, kb); { const q = S.feet(dt, car, input.gas, input.brake, input.gas === 1 && (foot === 'gas' || !!slide), Math.min(kg > 0 ? .84 : 1, Math.abs(S.raw)) /* W stays down: round the corner on the gas, not turning round on the spot */, foot === 'gas' ? Math.max(0, Math.min(1, (F.p - .80) * 6)) : 0, foot === 'gas' ? F.p : -1); input.gas = q.gas; input.brake = q.brake; input.grip = q.grip; input.drag = q.drag; input.round = q.round; } input.drift = slide ? 1 : 0; if (input.drift && !input.brake) input.gas = 1; /* the Drift button is a gas pedal that lets the tail go */ if (!knows && foot === 'gas') { if (Math.abs(F.p - F.p0) > .15 && F.held > .15) { knows = true; store.set('soma-slid', '1'); } ped.classList.toggle('more', !knows && F.held > .9); } input.ped = foot === 'gas' ? F.p : input.gas === 1 ? 1 : 0; { const on = foot === 'drift' || !!slide; if (was.slip !== on) { was.slip = on; slip.classList.toggle('on', on); } } /* under a thumb the pedals show where the thumb has them, with keys what the car gets */ fill(fills[0], foot === 'gas' ? F.p : foot ? 0 : input.gas, dt); fill(fills[1], foot === 'brake' ? F.b : foot ? 0 : input.brake, dt); input.horn = input.hn || keys.KeyH ? 1 : 0;
      shown += (Math.max(-1, Math.min(1, S.raw)) - shown) * Math.min(1, dt * (S.on ? 40 : 13)); const at = Math.round(shown * 200) / 4; if (was.knob !== at) { was.knob = at; knob.style.transform = `translateX(${at}%)`; } };
  }
  // Another weather comes while the picture is closed for a blink. It is remembered; whoever has never asked for one has the clear afternoon
  let changing = 0;
  const SKIES = { clear: 'Clear', morning: 'Morning mist', golden: 'Golden hour', night: 'Night', wetnight: 'Wet night', fog: 'Fog', rain: 'Rain' };
  const air = name => { const p = Weather.set(name); $('air').setAttribute('aria-label', 'Weather: ' + Weather.name); return p; };
  function weather(name) {
    if (window.READY !== 1 || changing) return; // V is already bound while the initial sky is loading
    const b = $('blink');
    b.classList.add('on');
    changing = setTimeout(async () => {
      try { await air(name); } catch { }
      store.set('soma-weather', name);
      toast(SKIES[name]);
      requestAnimationFrame(() => { b.classList.remove('on'); changing = 0; });
    }, reduce ? 0 : 170);
  }
  // Mending: the picture closes for a blink, and the car is whole
  const mended = () => { document.body.classList.remove('hurt'); if (card) card.clear(); Smoke.clear(); if (window.Debris) Debris.clear(); }; /* nor does its steam hang before the new car */ let mending = 0, card = null; function repair() { if (mending || !Wreck.on) return; const b = $('blink'); b.classList.add('on'); Sound.play('tick', 1); mending = setTimeout(() => { Wreck.mend(car); mended(); requestAnimationFrame(() => { b.classList.remove('on'); mending = 0; }); }, reduce ? 0 : 170); }
  function wreck(dt) {
    Wreck.car = car; Wreck.step(dt, car, camMode === 2); if (Wreck.on !== !!was.hurt) { if (was.hurt) mended(); was.hurt = Wreck.on; document.body.classList.toggle('hurt', Wreck.on); }
    if (state === 'drive') (card || (card = new Hurt.Card($('hurt')))).step(dt, car); // what is broken, in words: hurt.js
  }
  function unstick() { // nearest traffic lane, facing the right way
    let b = [1e9]; const o = [0, 0, 0]; for (const L of Sim.lanes) if (!L.rail) for (let d = 60; d < L.len - 45; d += 4) { L.at(d, o); const r = Math.hypot(o[0] - P.x, o[1] - P.z) + (Sim.cars.some(c => Math.hypot(c.x - o[0], c.z - o[1]) < 9) ? 40 : 0); if (r < b[0]) b = [r, ...o]; } car.reset(b[1], b[2], b[3]); snap = true; tick++; /* seen afresh: no vehicle is half way between two levels of detail */
  }
  const orb = { id: null, stamp: 0, mirror: 0, returning: 0, side: 0, phase: 0, y0: 0, p0: 0, x: 0, yy: 0, y: 0, p: 0, v: 0, t: 0 }; // y: how far round, radians; p: up and down; t: since the finger left
  // The baked trim ends just behind the driver's head (cabin.py, vis). Keep the outer
  // corner of a wide or tilted view inside it, including when looking into a bend.
  function seatYaw(yaw, pitch, wide, fov) {
    const t = Math.tan(fov * Math.PI / 360);
    const half = Math.atan2(wide * t, Math.cos(pitch) - t * Math.abs(Math.sin(pitch)));
    const limit = Math.max(0, 1.49 - half); // allow another 4.6 degrees for body movement
    return Math.min(limit, Math.max(-limit, yaw));
  }
  function roam(dt, wide, head) {
    if (head && (orb.mirror || orb.returning)) {
      // Turn between the visible bearings. On wide screens the cabin edge is reached well before a full turn.
      const { yaw, pitch, fov } = head;
      if (!orb.returning || orb.side !== orb.mirror) {
        orb.y0 = seatYaw(yaw + orb.y, pitch + orb.p, wide, fov) - yaw;
        orb.p0 = orb.p; orb.phase = orb.v = 0; orb.side = orb.mirror;
      }
      // Allow a quarter second each way, easing into and out of the movement. Follow the mirror even as the driver looks into a bend.
      const t = orb.phase = reduce ? 1 : Math.min(1, orb.phase + dt * 4), k = t * t * (3 - 2 * t);
      const goal = orb.mirror ? seatYaw(orb.mirror === 2 ? .62 : -1, pitch, wide, fov) - yaw : 0;
      orb.y = orb.y0 * (1 - k) + goal * k; orb.p = orb.p0 * (1 - k);
      orb.returning = !!orb.mirror || t < 1;
      return;
    }
    const seat = camMode === 2, held = orb.id !== null, m = seat ? 1 : Math.PI; if (!held) { orb.t += dt; const keep = Math.exp(-dt * 9); orb.y += orb.v * (1 - keep) / 9; orb.v *= keep; }
    orb.y = seat ? Math.max(-m, Math.min(m, orb.y)) : orb.y - Math.round(orb.y / (2 * m)) * 2 * m; orb.p = Math.max(seat ? -.45 : -.55, Math.min(seat ? .45 : 1, orb.p));
    if (!held && orb.t > (Math.abs(P.speed) > 6 ? 1.1 : 1.6) && (Math.abs(P.speed) > 2 || input.gas > .1)) { const k = Math.exp(-dt * 3.4); orb.y *= k; orb.p *= k; if (Math.abs(orb.y) < .004) orb.y = 0; if (Math.abs(orb.p) < .004) orb.p = 0; }
  }
  let snap = true, menuT = 0, cabin; const CAB = /^(steer|arm\d|needle\d)$/;
  // Browsers allow sound only from inside a finished touch, a click or a key, and phones ignore a sound engine made at any other moment (a finger going down is too early).
  // So it is made there, and every further touch tries again until it really runs.
  let heard = false; const GO = ['touchend', 'click', 'mousedown', 'keydown'], wakeSound = () => { if (state !== 'drive') return; const t = performance.now(), first = !Sound.running(); Sound.start(muted); if (first && !heard) { heard = true; Gauge.note('sound on', performance.now() - t); } setTimeout(() => { if (muted || Sound.running()) for (const e of GO) removeEventListener(e, wakeSound, true); }, 400); };
  function start() { if (state !== 'menu') return; for (const e of GO) addEventListener(e, wakeSound, true); state = 'drive'; snap = true; drawMap(); hud = 1; if (!test) { const v = store.get('soma-view'); look(v ? +v || 0 : Cabin.ready ? 2 : 0); if (!v && camMode === 2) intro = 3.6; } if (test) lift(); else veil = { t: performance.now(), last: 0, n: 0, calm: 0 }; }
  // The first pictures of a drive take several times as long as later ones: the browser meets most of the code for the first time. So the game already runs, car held and clock of the
  // opening stopped, while the loading picture still covers it, until eight pictures in a row came on time; 1.5 seconds at the most.
  let veil = null; function lift() { veil = null; { const [a, b, c] = beats; if (c > 15 && c > b * 2 && a < c * .1) pace.saver(24); else if (b > 15 && a < b * .1) pace.saver(true); } rig.wake = camMode === 2 && !test ? 0 : 9; pace.pause(1); const c = document.body.classList; c.remove('load', 'menu'); c.add('drive');  if (!test) took = performance.now() / 1000; Gauge.off(); Keep.arrived(); }
  function rolling() { const v = veil, t = performance.now(), g = t - v.last; v.last = t; v.n++; v.calm = g < 1300 * screen ? v.calm + 1 : 0; if (v.n > 7 && v.calm > 5 || t - v.t > 1500) lift(); }
  // A drive begins in the view one left it in. Whoever has never chosen one begins in the seat, to learn that there is one, and the lens draws straight back out of the car: with the first touch
  // of a control or after some seconds, whichever comes first. So it never moves by itself while somebody already steers, and it does not turn. Then the key for the views shows itself
  let intro = 0, pull = 0; const opening = dt => { if (intro > 0 && !veil && ((intro -= dt) <= 0 || input.held && input.held() || input.gas > .02 || Math.abs(input.steer) > .02)) { intro = 0; look(0); pull = reduce ? 0 : 1; orb.y = orb.p = orb.v = 0; $('cam').classList.add('here'); setTimeout(() => $('cam').classList.remove('here'), 4500); } if (pull > 0) pull = Math.max(0, pull - dt / 1.5); };
  let ask = 0; const look = m => { ask = m; if (m === 2 && !Cabin.ready) { Cabin.load().then(() => { if (ask === 2 && Cabin.ready) look(2); }).catch(() => { }); m = 0; } /* the view stays behind the car until the cabin is there, then the seat opens by itself */ camMode = m; snap = true; document.body.classList.toggle('seat', m === 2); };

  // ---------- camera
  const cp = new pc.Vec3(), ct = new pc.Vec3(), qa = new pc.Quat(), qb = new pc.Quat(), wallP = { x: .5, z: .5, hit: false }, tall = Object.assign([], { n: 0 }), TALL = /^(bus|coach|boxtruck|garbage|stepvan|foodtruck|lrv)$/; let cy = 0, bend = 0;
  const wallHit = s => { if (wallP.hit) return; const a = s[0], b = s[1], ex = s[2] - a, ez = s[3] - b, u = Math.max(0, Math.min(1, ((wallP.x - a) * ex + (wallP.z - b) * ez) / (ex * ex + ez * ez || 1))); if (Math.hypot(wallP.x - a - ex * u, wallP.z - b - ez * u) < .55) wallP.hit = true; };
  // ---------- the wheel in the simple cabin, which only other views see, through the glass. Its hands and needles (arm0, arm1, needle0..2) are left out
  const HUB = new pc.Vec3(-.37, .705, -.07), COL = new pc.Vec3(0, .407, .914), v0 = new pc.Vec3(), qc = new pc.Quat(); let swing = 0;
  const about = (e, q, c) => { q.transformVector(c, v0); e.setLocalRotation(q); e.setLocalPosition(c.x - v0.x, c.y - v0.y, c.z - v0.z); };
  const rig = { car: null, P, input, oil: 62, trip: 0, street: '', aid: 0, wake: 9 }; // wake: seconds since the ignition came on, for the dial
  function cockpit(dt) {
    rig.car = car; rig.street = was.street || ''; if (rig.wake < 9) rig.wake += dt; if (Cabin.step(dt, camMode === 2, rig) && camMode === 2) return; // from outside, through the glass: only the wheel turns
    const angle = car.handwheel(reduce); if (Math.abs(angle - swing) < .002) return;
    swing = angle; qc.setFromAxisAngle(COL, swing * R2D); about(cabin.steer, qc, HUB);
  }
  // The wheels as they stand. They lean in at the top (camber: 1.2 and 1.9 degrees, more as the spring goes in), the front ones turn about an axis that leans back by 8 degrees, and
  // the tread is pressed flat on the road (look.js: LKTYRE). A picture sixty times a second cannot show a rim that turns fast: past 9 mph it turns no faster for the eye and smears into a disc
  const STRAIGHT = { camber: 0, toe: 0, back: 0, rim: 0, air: 1, shred: 0, skew: 0 }, CASTER = new pc.Vec3(0, Math.cos(.14), Math.sin(.14)), turned = [0, 1, 2, 3].map(() => ({ a: 0, was: 0, w: 0, size: new Float32Array(4), spin: new Float32Array(4), up: new Float32Array(4), hurt: new Float32Array(4), bent: { ...STRAIGHT } })), qw = new pc.Quat(), vu = new pc.Vec3(), road = new pc.Vec3();
  function stand(dt, a) {
    const q = car.wheels, hy = k => q[k].cy0 + (q[k].cy - q[k].cy0) * a - q[k].r, h0 = hy(0), h1 = hy(1), h2 = hy(2), h3 = hy(3); road.set(-(h1 + h3 - h0 - h2) / (q[1].x - q[0].x + q[3].x - q[2].x), 1, -(h2 + h3 - h0 - h1) / (q[2].z - q[0].z) / 2).normalize(); // which way is up on the road, seen from the leaning body: from where its four wheels stand
    for (let i = 0; i < 4; i++) {
      const w = wheels[i], s = car.wheels[i], o = turned[i], side = s.x < 0 ? -1 : 1, now = s.spin0 + (s.spin - s.spin0) * a, d = now - o.was, v = dt > 0 && Math.abs(d) < 9 ? Math.abs(d) / dt : 0; o.was = now; o.w += (v - o.w) * Math.min(1, dt * 20); o.a = (o.a + (Math.abs(d) < 9 ? d : 0) * (o.w > 12 ? (12 + (o.w - 12) * .03) / o.w : 1)) % 6.2831853;
      const D = car.D && !car.D.whole ? car.D.wheel[i] : null, hurt = D ? o.bent : null; if (D) { const f = Wreck.follow(car.D); for (const k of ['camber', 'toe', 'back', 'rim']) hurt[k] += (D[k] - hurt[k]) * f; hurt.air = D.air; hurt.shred = D.shred; if (s.front) hurt.skew += ((car.D.skew || 0) - hurt.skew) * f; } else if (o.bent.air !== 1 || o.bent.rim + Math.abs(o.bent.back) + Math.abs(o.bent.camber) + Math.abs(o.bent.toe) + Math.abs(o.bent.skew)) Object.assign(o.bent, STRAIGHT); /* bent as far as the metal round it has come */ const soft = hurt ? 1 - hurt.air : 0, lean = side * ((s.front ? .021 : .033) + Math.max(-.02, Math.min(.03, (s.comp || 0) * .5)) - (hurt ? hurt.camber : 0)); qw.setFromAxisAngle(CASTER, ((s.front ? s.st : car.rear) + (hurt ? hurt.toe * side + hurt.skew /* a nose pushed in pulls both front wheels to one side */ : 0)) * R2D); EU.setFromEulerAngles(0, 0, lean * R2D); qw.mul(EU); EU.copy(qw).invert().transformVector(road, vu); qa.setFromEulerAngles(-o.a * R2D, 0, 0); if (hurt && hurt.rim > .02) { qb.setFromEulerAngles(0, 0, hurt.rim * 2.6); qa.mul(qb); } /* a bent rim wobbles as it turns */ w.setLocalRotation(EU.copy(qw).mul(qa));
      w.setLocalPosition(s.x, s.cy0 + (s.cy - s.cy0) * a - .005, s.z + (hurt ? hurt.back : 0)); const load = Math.min(1, s.load / 9000), b = Math.max(0, Math.min(1, (o.w - 10) / 24)); // car.js draws it 2 to 6 mm in the road
      o.up[0] = vu.x; o.up[1] = vu.y; o.up[2] = vu.z; o.up[3] = s.on ? s.r - .005 - .004 * load : 1; o.spin[0] = -Math.sin(o.a); o.spin[1] = Math.cos(o.a); o.spin[2] = .003 + .008 * load + .034 * soft * Math.min(1, load + .3); o.hurt[0] = hurt ? hurt.shred || 0 : 0; o.hurt[1] = hurt ? hurt.rim : 0; o.hurt[2] = soft; o.size[2] = b * b * (3 - 2 * b); o.size[3] = Math.max(0, Math.min(1, (s.T - 70) / 60));
    }
  }
  let wPx = null;
  function camera(dt) {
    const wide = app.graphicsDevice.width / app.graphicsDevice.height, port = wide < 1; const p = car.p, a = alpha, x = car.pp[0] + (p[0] - car.pp[0]) * a, y = car.pp[1] + (p[1] - car.pp[1]) * a, z = car.pp[2] + (p[2] - car.pp[2]) * a;
    player.setPosition(x, y, z); const u = car.pq, w = car.q; qa.set(u[0], u[1], u[2], u[3]); qb.set(w[0], w[1], w[2], w[3]); player.setRotation(EU.slerp(qa, qb, a));
    stand(dt, a);
    player.children[0].setLocalEulerAngles(car.pitch * .2, 0, car.roll * .2); // the body leans, dives and squats as its springs do, and a fifth more, for the links the springs do not show
    spoiler(dt); ignite(dt); if (state !== 'drive') { menuT += dt * (reduce ? 0 : 1); const g = 2.55 + Math.sin(menuT * .07) * .5, r = port ? 8.2 : 6.9; cam.setPosition(x + Math.sin(g) * r, y + 1.10, z + Math.cos(g) * r); cam.lookAt(x, y + (port ? 0 : .45), z); cam.camera.fov = port ? 54 : 40; chase.clear(y); const px = 2 * Math.tan(cam.camera.fov / 2 / R2D) / app.graphicsDevice.height; (wPx || (wPx = app.graphicsDevice.scope.resolve('w_px'))).setValue(px); if (City.mats.wire) City.mats.wire.setParameter('w_px', px); return; }
    cockpit(dt); { const w = 2 * Math.tan(cam.camera.fov / 2 / R2D) / app.graphicsDevice.height; (wPx || (wPx = app.graphicsDevice.scope.resolve('w_px'))).setValue(w); if (City.mats.wire) City.mats.wire.setParameter('w_px', w); } /* what a pixel covers a metre away, for wires and whatever else must not get thinner than one */
    { const dim = camMode === 2 ? .78 : 0; if (player.paint && player.dim !== dim) { player.paint.setParameter('lk_dim', player.dim = dim); Wreck.paint.setParameter('lk_dim', dim); } } // from the seat a hood full of bare sky looks like a hole in the car
    { const near = camMode === 2 ? .2 : .45; if (cam.camera.nearClip !== near) { cam.camera.nearClip = near; Ground.near(near); } } // depth is spent close to the lens: starting at 12 cm, two panes 2 cm apart took turns 200 m down the street. In the seat 20 cm, for what stands beside the door is 35 cm deep at the edge of the picture, less when the head sways: the cabin, which comes nearer, keeps a depth of its own (cabin.js)
    const v = camMode === 2 ? Cabin.view(dt, car, wide, reduce) : null;
    roam(dt, wide, v);
    if (v) { const pitch = v.pitch + orb.p; cp.set(v.p[0], v.p[1], v.p[2]); player.children[0].getWorldTransform().transformPoint(cp, cp); cam.setPosition(cp); qa.setFromEulerAngles(pitch * R2D, seatYaw(v.yaw + orb.y, pitch, wide, v.fov) * R2D, (v.roll || 0) * R2D); cam.setRotation(EU.copy(player.getRotation()).mul(qa)); cam.camera.fov = v.fov; snap = false; return; }
    if (snap || reduce) late.clear(car); else late.step(dt, car); // a knock: the car stops or is thrown aside, the camera comes up behind with its weight, nods once and falls back
    const vx = car.v[0], vz = car.v[2], sp = Math.hypot(vx, vz); { const goal = P.speed < -.8 && !camMode ? 1 : 0; camera.rev = snap ? 0 : camera.rev + (goal - camera.rev) * (1 - Math.exp(-dt * (goal ? 2.2 : 3))); } /* backing up, the lens draws back and rises a little: it still looks ahead, but the road behind the bumper is in the picture */ let want = car.yaw; if (sp > 5 && P.speed > 0) { let d = Math.atan2(-vx, -vz) - want; d = Math.atan2(Math.sin(d), Math.cos(d)); want += d * (.35 + .33 * car.play); } if (!reduce) { const lead = Math.max(-1.6, Math.min(1.6, P.speed * Math.tan(car.steer) / 2.45)), w = car.o[1] + (lead - car.o[1]) * .6; bend += (w - bend) * (1 - Math.exp(-dt * 9)); want += Math.max(-.35, Math.min(.35, bend * .38)) * (1 - Math.min(1, car.play * 2)) * Math.min(1, sp / 6) * (P.speed > 0 ? 1 : 0); } /* the lens swings to the outside of a bend and looks into it, so the street one turns into is in the picture before the car is */ cy = chase.turn(dt, want, snap);
    // the lens hangs at roof height: low enough to see the rear tyres stand on the road. From higher up the bumper hides them and the car seems to float. How it follows: lurch.js, Chase
    chase.step(dt, car, y, snap);
    const slid = reduce ? 0 : car.play * Math.min(1, Math.abs(car.angle) / 24); const out = pull * pull * (3 - 2 * pull), D = (camMode ? 10 : port ? 8.0 : 5.7) * (1 - (port ? .58 : .42) * out) + slid * .55 + Math.min(1.2, sp * .045) + (reduce ? 0 : chase.gap) + camera.rev * 1.5, Hh = (camMode ? 4.35 /* under the wires, the lights and the signs over the street, not through them */ : (port ? 2.05 : 1.45) - .35 * out - .13 * Math.min(1, sp / 28)) - (camMode ? 0 : slid * .12) + camera.rev * 1.05; const turned = Math.min(1, Math.abs(orb.y) / .55), round = turned * turned * (3 - 2 * turned), lean = reduce || camMode ? 0 : chase.side * (1 - round), ca = cy + orb.y, near = D * Math.cos(Math.max(0, orb.p) * .9) + round * Math.abs(Math.sin(orb.y)) * (port ? 3.2 : 0), wx = x + Math.sin(ca) * near + Math.cos(ca) * lean * .45, wz = z + Math.cos(ca) * near - Math.sin(ca) * lean * .45; /* swings to the outside of a corner, a little late */ // pull in if a wall is in the way
    // over a car behind the lens rises, below. A truck, a bus or a train is too high for that, it would stand inside it: before those it comes closer, as before a wall
    tall.n = 0;
    car.w.others(x + (wx - x) * .7, z + (wz - z) * .7, (ox, oz, ow, vx, vz, s) => {
      if (s && !TALL.test(s.type) || Math.hypot(ox - x, oz - z) > 12) return;
      tall[tall.n++] = ox; tall[tall.n++] = oz; tall[tall.n++] = ow + .45;
    });
    const blocked = t => {
      wallP.x = x + (wx - x) * t; wallP.z = z + (wz - z) * t; wallP.hit = false; City.near(wallP.x, wallP.z, wallHit);
      for (let i = 0; i < tall.n && !wallP.hit; i += 3) wallP.hit = Math.hypot(wallP.x - tall[i], wallP.z - tall[i + 1]) < tall[i + 2];
      return wallP.hit;
    };
    let k = 1; for (let t = .42; t < 1.05; t += .1) if (blocked(Math.min(1, t))) { let a = t - .1, b = Math.min(1, t); for (let i = 0; i < 4; i++) { const m = (a + b) / 2; if (blocked(m)) b = m; else a = m; } k = Math.max(.42, a); break; } // the exact place, or the camera would move in steps
    camera.k = snap ? k : camera.k + (k - camera.k) * (1 - Math.exp(-dt * (k < camera.k ? 7 : 1.8))); const fx = x + (wx - x) * camera.k, fz = z + (wz - z) * camera.k; let up = 0; for (const t of [1, .75]) { const mx = x + (fx - x) * t, mz = z + (fz - z) * t; car.w.others(mx, mz, (ox, oz, ow, vx, vz, s) => { if (!s || TALL.test(s.type)) return; const q = 1.35 - (Math.hypot(ox - mx, oz - mz) - ow) / 1.6; if (q > up) up = Math.min(1, q); }); } camera.up += (up - camera.up) * (snap ? 1 : 1 - Math.exp(-dt * (up > camera.up ? 6 : 1.6))); // rises over a car that stands or drives where the camera would be
    const la = Math.max(-.35, Math.min(.75, late.ahead)), lr = Math.max(-.35, Math.min(.35, late.right)), lx = -Math.sin(car.yaw) * la + Math.cos(car.yaw) * lr, lz = -Math.cos(car.yaw) * la - Math.sin(car.yaw) * lr; cp.set(fx + lx, Math.max(chase.y + Hh - round * .25 + orb.p * (orb.p > 0 ? 3.6 : 1.5) + Math.max((1 - camera.k) * 1.5, camera.up * 1.6), City.ground(fx, fz) + (orb.p < 0 ? .35 : .6)), fz + lz); /* close in, it looks over the roof */ cam.setPosition(cp); { const f = 5 * (1 - round) + round * Math.abs(Math.sin(orb.y)) * .3; const e = lean * .9 + (reduce ? 0 : chase.look * (port ? .35 : .75) * (1 - round)); ct.set(x - Math.sin(cy) * f - Math.cos(cy) * e + lx * .6, chase.y + (port ? 1.0 : .75), z - Math.cos(cy) * f + Math.sin(cy) * e + lz * .6); } cam.lookAt(ct); if (!reduce) cam.rotateLocal(((car.tremor || 0) * (camMode ? .4 : .7) + late.nod + late.fine) * R2D, 0, lean * .8 - late.tilt * R2D); /* looks and leans into it */ cam.camera.fov = (port ? 63 : 53) + (reduce ? 0 : chase.lens); snap = false;
  } const late = new Lurch(Lurch.CHASE); camera.k = 1; camera.up = camera.rev = 0; const chase = new Lurch.Chase();

  // once a texture is on the GPU its copy in script memory is only wasted (saves about 170 MB)
  let sweepT = 0; const sweep = dt => { if ((sweepT += dt) < 2.5) return; sweepT = 0; for (const t of app.graphicsDevice.textures) { if (t._needsUpload || t.cubemap || t.keep || !t.impl || !t._levels || !t._levels.length) continue; const s = t._levels[0]; if (!s) continue; if (ArrayBuffer.isView(s) && s.length > 2e5) t._levels = t._levels.map(() => null); else if (typeof HTMLCanvasElement !== 'undefined' && s instanceof HTMLCanvasElement) { s.width = s.height = 0; t._levels = t._levels.map(() => null); } else if (typeof HTMLImageElement !== 'undefined' && s instanceof HTMLImageElement) t._levels = t._levels.map(() => null); } };
  // ---------- frame
  let lit = null, hud = 0, rolled = 0, been = 0, asked = +(store.get('soma-20') || 0), shown2 = +(store.get('soma-gears') || 0);
  // The sign that the car is helping, as the real one's in the dial: it blinks while stability control works and for a moment after, and stands still, in red, when the car brakes for somebody. Not for the
  // drive wheels at a fast start: that would be every time
  const aid = { t: 0, k: 0, p: 0, on: 0 }; function helping(dt) {
    const k = car.care > .15 ? 2 : car.plow > .25 || car.esc > 2500 ? 1 : 0; if (k) { if (k === 2 && aid.k !== 2) Sound.play('warn'); if (aid.t <= 0) aid.p = 0; if (k >= aid.k || aid.t < .3) aid.k = k; aid.t = .8; } else if ((aid.t -= dt) <= 0) aid.k = 0;
    aid.p += dt * 3; const on = aid.t > 0 ? aid.k === 2 || aid.p % 1 < .58 ? aid.k : 0 : 0; if (on !== aid.on) { aid.on = on; const c = $('aid').classList; c.toggle('on', on > 0); c.toggle('care', aid.k === 2); } rig.aid = on; rig.trip += Math.abs(car.speed) * dt / 1609; rig.oil += ((car.run ? 192 + 26 * car.load : 62) - rig.oil) * dt / (car.run ? 110 : 900); /* the oil warms up in some minutes, as it does */
    // after a while on the road, twice at the most: how to ask for the lively twenty seconds
    const hand = matchMedia('(pointer:coarse)').matches; if (was.hurt) return; /* one thing at a time */ if (shown2 < 2 && car.speed > 6 && toastT <= 0 && (been += dt) > (shown2 ? 70 : 18)) { been = 0; store.set('soma-gears', String(++shown2)); toast('Shift gears yourself', hand ? 'Flick your steering thumb up or down' : 'X for up, Z for down'); }
    if (asked < 2 && car.speed > 6 && toastT <= 0 && (rolled += dt) > 40) { rolled = 0; store.set('soma-20', String(++asked)); toast(hand ? 'Tap Gas twice' : 'Press E', '20 seconds of everything the engine has'); }
  }
  // What this phone can do is watched all the time (pace.js) and spent here: on points of the picture, on how far off vehicles and people keep their detail (reach), on the length of
  // shadows and of the view. All but the points glides, a tenth a second at most, and each vehicle dissolves into its other model by itself: nobody sees it happen.
  let told = 0, busy = 0, headed = 0, script = 0, knocks = 0, reach = Pace.WORK[pace.work].reach, spare = 1, shade = 0, share = 1; // spare: less than 1 where so many vehicles stand that their triangles would be too many
  const FULLEST = 330000; // triangles for all vehicles together
  function tune() {
    const now = performance.now(), ms = now - told; told = now; if (document.hidden || ms > 1000) { pace.pause(1); return; }
    const turn = Math.abs(P.yaw - headed) / Math.max(4, ms) * 1000; headed = P.yaw; busy = car.knock !== knocks ? 3 : turn > .15 && turn < 60 || car.play > .1 ? Math.max(busy, .6) : Math.max(0, busy - ms / 1000); knocks = car.knock; // a turn, a slide, a knock and the three seconds after it
    pace.now = Date.now(); pace.frame(ms, script, busy > 0); if (app.graphicsDevice.maxPixelRatio !== pace.ratio) app.graphicsDevice.maxPixelRatio = pace.ratio; const kept = pace.keep(); if (kept) store.set('soma-pace5', kept);
  }
  // The chip's own time for a picture. No browser on a phone tells it. So now and then a mark is set behind a picture's last command (fenceSync), and the page asks every millisecond or so whether the chip has
  // come to it. It must never wait for the chip: reading a point back did, and on a phone that saves its battery, where the chip is busy for 31 of 33 ms, every such question made a picture late.
  function clock(dev) {
    const gl = dev.gl, line = new MessageChannel(); let from = 0, next = 0, mark = null, begun = 0;
    const look = () => {
      if (!mark) return; const now = performance.now(), on = gl.isContextLost() ? -1 : gl.getSyncParameter(mark, gl.SYNC_STATUS) === gl.SIGNALED;
      if (on === false && now - begun < 300) { line.port2.postMessage(0); return; }
      if (on !== -1) gl.deleteSync(mark); mark = null; next = now + pace.ask() * 1000; if (on === true) pace.chip(now - begun);
    };
    line.port1.onmessage = () => setTimeout(look, 1); /* by way of a message: a timer set by a timer waits at least 4 ms */
    app.on('framerender', () => { from = performance.now(); });
    app.on('frameend', () => {
      if (mark || state !== 'drive' || veil || document.hidden || !app.autoRender || from < next) return; /* nothing drawn: map open, or the measuring test */
      mark = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); if (!mark) return; begun = from; gl.flush(); setTimeout(look, 4);
    });
  }
  function spend(dt) {
    const W = Pace.WORK[pace.work], L = sun.light, C = cam.camera, most = Math.min(shade, W.shade || shade), end = W.far ? 420 : 950, to = Math.max(.7, Math.min(W.reach, small ? 9 : 1.35) * spare); Smoke.level = W.smoke;
    reach += Math.max(-.12 * dt, Math.min(.12 * dt, to - reach)); share = Math.max(1, Math.min(1.35, reach * .8)); if (L.shadowDistance !== most) L.shadowDistance = L.shadowDistance > most ? Math.max(most, L.shadowDistance - dt * 5) : Math.min(most, L.shadowDistance + dt * 3);
    const sRes = W.shade ? 1024 : 2048; if (L.shadowResolution !== sRes && (sRes === 1024 ? L.shadowDistance <= most + 2 : L.shadowDistance >= most - 6)) L.shadowResolution = sRes;
    if (C.farClip !== end) C.farClip = C.farClip > end ? Math.max(end, C.farClip - dt * 80) : Math.min(end, C.farClip + dt * 80);
    for (let i = 18; i < crowd.length; i++) { const q = Sim.peds[i]; if (W.far) { if (!q.held && !crowd[i].e.enabled) { q.on = false; q.held = q.shed = true; } } else if (q.shed) q.held = q.shed = false; } // fewer people out: only who is out of sight stays away
  }
  let took = 0; // seconds from opening the page to the first picture of the drive
  const measures = () => ({
    engine: app.graphicsDevice, start: took, visit: Keep.visit,
    ratio: Math.min(app.graphicsDevice.maxPixelRatio, devicePixelRatio || 1), full: Math.min(small ? 3 : 2, devicePixelRatio || 1),
    steps: pace.downs, path: pace.path.join(' · '), rung: `${pace.rung() + 1} of ${pace.top + 1}`, reach, chip: pace.spent() ? pace.spent().toFixed(1) + (pace.half() ? ', held at ' + pace.beat() : '') : pace.half() ? 'held at ' + pace.beat() : '-',
  });
  // The browser's clock tells the time of a picture to the millisecond only, but the screen shows them at even steps. Moving by 16, 17, 17 where the eye sees 16.7 each time is a fine
  // tremble at speed. So a step that is a whole number of screen steps, give or take a little, counts as exactly that; the length of a screen step is learnt from the average.
  let began = 0; // when the script of this picture began, for the gauge
  let screen = 1 / 60, odd = 0; function even(dt) { const k = Math.max(1, Math.round(dt / screen)), e = dt / k - screen; if (k < 5 && Math.abs(e) < .0022) { odd = 0; screen += e * .02; return screen * k; } if (++odd > 20 && dt < .04) { odd = 0; screen = dt; } return dt; }
  // The big map stops the game: nothing moves, nothing is drawn, no sound. Afterwards the world gathers way again within half a second, so that nobody is thrown back into full speed
  let held = false, ease = 1;
  const hold = on => {
    if (on === held) return;
    held = on; ease = .1;
    if (on) dispatchEvent(new Event('blur')); // lets go of the wheel, the pedals and the keys
    app.autoRender = !on && !test; Sound.pause(on || document.hidden); pace.pause(1);
  };
  function frame(dt) {
    began = performance.now();
    if (held) { window.BEAT = began; return; } dt = step = Math.min(even(dt), .066); if (ease < 1) dt = step = dt * (ease = Math.min(1, ease + dt * 1.6)); if (state === 'load') return; sweep(dt); if (veil) rolling(); input.read(dt); if (state === 'drive') opening(dt); signal(dt); const drv = state === 'drive' && !veil ? input : { steer: 0, gas: 0, brake: 1, hand: 0 };
    car.care = Sim.save || 0; acc += dt; let n = 0; while (acc >= 1 / 120 && n++ < 9) { car.save(); car.step(drv, 1 / 120); acc -= 1 / 120; } if (window.Damage) Damage.move(dt, car.w); if (n >= 9) acc = 0; alpha = acc * 120; P.yaw = car.yaw; P.x = car.p[0] - Math.sin(P.yaw) * car.aft; P.z = car.p[2] - Math.cos(P.yaw) * car.aft; P.speed = car.speed; P.vx = car.v[0]; P.vz = car.v[2]; P.horn = input.horn ? 1 : 0; P.sig = car.sig || 0; P.noise = Math.min(1, Math.max(car.skid || 0, (car.rpm - 3800) / 3200 * (.35 + .65 * (car.load || 0)))); P.show = car.play > .3 && car.speed > 5 ? Math.min(1, (car.play - .3) * 1.7) : 0; P.knock = car.knock || 0; P.knocks = car.knocks; if (car.flip > 1.6) unstick();
    { const u = Sky.sunny(P.x, P.z); day += (u - day) * Math.min(1, dt * 2.5); const e = Math.round((3.6 + 2.4 * day) * 20) / 20; if (player.lamps && player.lamps.emissiveIntensity !== e) { player.lamps.emissiveIntensity = e; player.lamps.update(); } }
    { const b = (car.braking ?? (input.brake > 0 && P.speed > .3)) && !car.reversing; /* driving backwards is not braking */ if (b !== lit && player.brake) { lit = b; for (const m of [player.brake, player.third]) { m.emissiveIntensity = b ? 11 : .10; m.update(); } } } Sim.step(dt, P); Sim.pedStep(dt, P, speeds); const cut = snap || state !== 'drive'; camera(dt); wreck(dt); Posts.step(dt, car); if (told311 && state === 'drive' && toastT <= 0) Reports.step(dt, car, told311, Ground.holes, names, sayHole); if (test && window.SOMA && SOMA.shot) SOMA.shot(cam); /* films and pictures stand elsewhere: everything after this goes by that eye */ if (Edge.step(dt, car.p, cam.getPosition()) && state === 'drive') Sound.play('tap'); if (window.Builder) Builder.fill(Seen.place); Seen.eye(); Look.step(dt, cam.getPosition(), cam.forward, cut); Weather.step(dt, cam.getPosition(), cut && state === 'drive', car.v); if (window.Detail) { const e = cam.getPosition(), f = cam.forward; Detail.update(e.x, e.z, f.x, f.z); } beat++; for (let i = 0; i < crowd.length; i++) pose(crowd[i], Sim.peds[i], dt, cut); const c = cam.getPosition(); sky.update(c, dt, P); if (window.Debris) Debris.step(dt, car, player.children[0], c); Smoke.step(dt, car, player.children[0], c, Sim.cars); if (water) water.update(c, dt); if (Plants.update) Plants.update(dt, c, P); if (window.Animals && Animals.step) Animals.step(dt, P, c, state); Trains.step(dt, P, c, state); Sound.update(dt, { car, input, P, state, cam });
    { const s = car.play > .3 && Math.abs(car.angle) > 8; if (s !== was.slide) { was.slide = s; document.body.classList.toggle('slide', s); if (s && navigator.vibrate) navigator.vibrate(14); } }
    if (state === 'drive') { helping(dt); if ((hud += dt) > .1 || was.knock !== car.knock) { Nav.tick(hud); hud = 0; if (was.knock !== car.knock) { const k = car.knocks[(car.knock + 7) % 8]; if (navigator.vibrate && !reduce && k.v > .5) navigator.vibrate(Math.round(Math.min(60, 8 + (k.what === 'kerb' ? k.v : k.dv * 6)))); } was.knock = car.knock; /* a knock shows at once, and phones that can tap the hand (not the iPhone) do so */ text('mph', Math.round(Math.abs(P.speed) * 2.237)); { const n = car.vivid > 0 ? String(Math.ceil(car.vivid)) : ''; if (was.lively !== n) { $('dash').classList.toggle('lively', !!n); text('lively', n); } } text('gear', car.gear < 0 ? 'R' : Math.abs(P.speed) < .3 && car.th < .02 ? 'N' : (car.man > 0 ? 'M' : '') + car.cog); $('revs').style.transform = `scaleX(${Math.min(1, car.rpm / 7500).toFixed(3)})`; $('revs').style.background = car.rpm > 6700 ? '#ff5a2a' : '#fff'; { const moving = Math.abs(P.speed) > (was.moving ? 1.5 : 4); if (was.moving !== moving) { was.moving = moving; document.body.classList.toggle('moving', moving); } } if (Math.hypot(P.x - (was.x ?? 1e9), P.z - (was.z ?? 1e9)) > 1) { was.x = P.x; was.z = P.z; text('street', streetOf(P.x, P.z)); } drawMap(); } if (toastT > 0 && (toastT -= dt) <= 0) $('toast').classList.remove('on'); }
    // step quality down on slower phones: already behind the menu, so little changes on the road
    if (!test) tune(); spend(dt);
    window.BEAT = began; // this picture was worked out to its end: index.html looks at it after an error
  }
  let sky, water;

  // The graphics chip needs a program for every kind of surface. Left alone, it makes them all in the first picture: a freeze of seconds just as the button
  // appears, and hiccups later at things first met on the road. So draw one of each behind the loading screen, a few at a time; the canvas is small until loading is over (see boot).
  async function warm(only) { // only(m): not all of it, just these
    early.over = Shaders.hurry = true; const t0 = performance.now(), had = Shaders.drawn; for (let t = performance.now(); ;) { const s = early.next(); if (s.done || s.value === 2) break; if (s.value || performance.now() - t > STEP) { await new Promise(r => setTimeout(r, s.value ? 4 : 0)); t = performance.now(); } } /* what is left of the programs begun ahead, see shaders.js */ if (!only && Shaders.cost.length) Gauge.note('slowest ' + Shaders.cost.slice().sort((a, b) => b[1] - a[1]).slice(0, 8).map(([i, ms]) => `${i}: ${Math.round(ms)}`).join(', ') + ' ms, all', Shaders.cost.reduce((s, q) => s + q[1], 0)); if (!only) Gauge.note(`programs ${had} ready, ${Shaders.drawn - had} more${Shaders.each ? ', ' + Math.round(Shaders.each) + ' ms each,' : ''}`, performance.now() - t0);
    const was = new Map(), seen = new Set(), list = [], next = () => new Promise(r => { let n = 0; const t = setInterval(() => { if (document.hidden || ++n > 9) { clearInterval(t); r(); } }, 1500) /* a slow chip gets its time, else a batch would be put away undrawn; a hidden page draws nothing */; app.once('frameend', () => { clearInterval(t); setTimeout(r); }); }), near = new pc.BoundingBox(cam.getPosition().clone(), new pc.Vec3(900, 90, 900)); /* everything counts as close by: the engine leaves out shadows of what lies behind the shadow box, and one wall by the park got its program only on the road */
    crowd.slice(0, PEOPLE).forEach(o => o.e.enabled = true); const off = []; app.root.forEach(e => { if (!e._enabled) off.push(e); }); for (const e of off) e.enabled = true; /* trains, the people at the stops, signal lamps: switched off until needed, but their programs are made now */ const fleet = new Map(); for (const k in groups) { groups[k].e.enabled = true; for (const m of groups[k].mis) fleet.set(m.material, 'fleet' + m.material.id); } // the paints differ in colour only
    for (const l of app.scene.layers.layerList) for (const m of [...l.meshInstances, ...l.shadowCasters]) { if (was.has(m) || !m.material || only && !only(m)) continue; was.set(m, [m.visible, m.cull]); m.visible = false; const k = [fleet.get(m.material) || m.material.id, m._shaderDefs, m.castShadows, m.mesh.vertexBuffer && m.mesh.vertexBuffer.format.batchingHash].join(); if (m.material !== City.mats.leaf && !seen.has(k)) { seen.add(k); list.push(m); } }
    const world = app.scene.layers.getLayerById(pc.LAYERID_WORLD), twins = list.filter(m => m.pair).map(m => { const t = new pc.MeshInstance(m.mesh, m.pair[1], m.node); if (m.instancingData) { t.setInstancing(m.instancingData.vertexBuffer); t.instancingCount = 0; } t.skinInstance = m.skinInstance; t.castShadows = !m.instancingData && m.castShadows; t.visible = false; for (const k in m.parameters) t.setParameter(k, m.parameters[k].data); return t; }); world.addMeshInstances(twins); list.push(...twins); /* the other paint of the vehicles, see repaint */
    list.push(...list.slice(0, 2)); /* the very first picture has no shadows yet: its two come once more, else their shadow programs are built on the road */ try { let k = 2; for (let i = 0; i < list.length;) { const t = performance.now(), L = list.slice(i, i += k), n = L.map(m => m.instancingCount); L.forEach(m => { for (const b of [m.mesh.vertexBuffer, m.mesh.indexBuffer[0], m.instancingData && m.instancingData.vertexBuffer]) if (b && !b.impl.initialized) b.unlock(); m.visible = true; m.cull = false; m.own = m._customAabb && m._customAabb.clone(); m.setCustomAabb(near); if (m.instancingData) m.instancingCount = 1; }); app.renderNextFrame = true; await next(); L.forEach((m, k) => { m.visible = false; m.setCustomAabb(m.own); delete m.own; if (m.instancingData) m.instancingCount = n[k]; }); bar('warm', i / list.length); { const ms = performance.now() - t; k = ms < 24 ? Math.min(32, k * 2) : ms < 40 ? Math.min(12, k + 2) : 2; } /* twice as many while they fit between two refreshes of the screen: the programs are made already, it is only waiting */ } }
    finally { world.removeMeshInstances(twins); for (const [m, [v, c]] of was) { m.visible = v; m.cull = c; } for (const e of off) e.enabled = false; }
  }

  // Which solid things are drawn first. A graphics chip can skip what is hidden only if whatever hides it came earlier, and a phone's chip only as long as nothing before it had holes
  // (discard, coverage): so the player's car, then walls, then the ground, then things whose edges dissolve or have cut-outs, leaves last (plants.js). The engine would begin with those.
  // Higher buckets come first; the engine's own is 127 and whoever has chosen another keeps it.
  function order() {
    const holes = new Map(), pierced = m => { let v = holes.get(m); if (v === undefined) { v = m.alphaTest > 0 || m.alphaToCoverage || m.shaderChunks && [...m.shaderChunks.glsl.values()].some(s => /\bdiscard\b/.test(s)); holes.set(m, v); } return v; };
    const go = (e, k) => { if (e === player) k = 220; else if (e.name === 'cabin') k = 230; /* from the seat it hides most of the car's own body */ else if (e.name === 'ground') k = 120; else if (e.name === 'plants') return; if (e.render) for (const mi of e.render.meshInstances) if (mi.drawBucket === 127 && !mi.transparent) mi.drawBucket = pierced(mi.material) ? k > 200 ? k - 10 : 90 : k === 220 && mi.material === player.paint ? 222 : k; for (const c of e.children) go(c, k); }; go(app.root, 150);
  }

  // How the finished picture leaves the graphics chip. A phone's chip draws in small tiles and is fast as long as it may skip what is hidden and need not copy
  // out what nobody reads. (1) A canvas without alpha looks cheaper but is not: Metal has no such format, so Safari shields the alpha of every single draw, and
  // a chip that has to keep one channel of what lies underneath must shade that too, hidden walls included. So the canvas has alpha, and the last step makes it
  // solid. (2) The depths are thrown away before the picture is put together; else four of them per pixel are copied to memory every frame.
  function finish(dev) {
    const gl = dev.gl, end = dev.endRenderPass, solid = new pc.BlendState(false, pc.BLENDEQUATION_ADD, pc.BLENDMODE_ONE, pc.BLENDMODE_ZERO, undefined, undefined, undefined, false, false, false, true);
    dev.endRenderPass = function (p) {
      if (this.renderTarget === this.backBuffer) { this.setBlendState(solid); gl.clearColor(0, 0, 0, 1); this.clearColor.set(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.invalidateFramebuffer(gl.FRAMEBUFFER, [this.backBuffer.impl._glFrameBuffer ? gl.DEPTH_ATTACHMENT : gl.DEPTH]); }
      return end.call(this, p);
    };
  }

  // Lists of cars, trees and moving meshes change every frame. If a part of a buffer is sent while the chip still reads the picture before, Safari makes a new
  // buffer and has the chip copy the rest over: some thirty times a frame, half a megabyte. So on the chip a buffer is only as long as its list is now, in
  // steps of two, and it always goes whole. Each one costs Safari a buffer of its own, however short: so what is the very same as last time (most cars stand) does not go at all.
  function lists(gl) {
    const send = pc.VertexBuffer.prototype.unlock;
    pc.VertexBuffer.prototype.unlock = function (at = 0, n = this.numBytes - at) {
      const all = this.numBytes, had = this.fits || all, end = at + n; if (!this.impl.bufferId || this.usage !== pc.BUFFER_DYNAMIC) return send.call(this, at, n);
      const S = this.storage, B = S.buffer || S; if (!this.bytes || this.bytes.buffer !== B) { this.bytes = new Uint8Array(B, S.byteOffset || 0, all); this.words = new Uint32Array(B, S.byteOffset || 0, all >> 2); this.told = 0; }
      if (at || end & 3) this.told = 0; else {
        const m = end >> 2, W = this.words; if (this.told && this.gone !== this.impl.bufferId) this.told = 0; let K = this.kept, i = 0; const most = Math.min(m, this.told); while (i < most && W[i] === K[i]) i++; if (i === m) return;
        if (!K || K.length < m) { const old = K; K = this.kept = new Uint32Array(Math.min(all >> 2, Math.max(64, 1 << Math.ceil(Math.log2(m))))); if (old && i) K.set(old); } for (; i < m; i++) K[i] = W[i]; this.told = m; this.gone = this.impl.bufferId;
      }
      if (n === all && had === all || at && end <= had) return send.call(this, at, n);
      const size = end > had || end * 4 < had ? Math.min(all, Math.max(256, 1 << Math.ceil(Math.log2(end)))) : had;
      gl.bindBuffer(gl.ARRAY_BUFFER, this.impl.bufferId); if (size === had) gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.bytes, 0, size); else { this.fits = size; gl.bufferData(gl.ARRAY_BUFFER, this.bytes, gl.DYNAMIC_DRAW, 0, size); }
    };
  }

  // The bones of people nearby go to the chip as a tiny texture each, every picture. Writing a texture that a picture still being drawn reads makes Safari's page stand still
  // until the chip has finished it (Texture::replaceRegion in ANGLE for Metal, every Safari up to 26): page and chip then work one after the other instead of side by side.
  // So every skeleton has four of them and always writes the one that has rested longest.
  function bones() {
    const S = pc.SkinInstance.prototype, end = S.destroy;
    S.uploadBones = function (dev) {
      const r = this.ring || (this.ring = [this.boneTexture]), t = r[0]; this.turn = (this.turn + 1 | 0) % 4;
      if (this.turn < r.length) (this.boneTexture = r[this.turn]).upload();
      else r.push(this.boneTexture = new pc.Texture(dev, { name: 'skin', width: t.width, height: t.height, format: t.format, mipmaps: false, minFilter: pc.FILTER_NEAREST, magFilter: pc.FILTER_NEAREST, levels: [this.matrixPalette] })); // all four share the one list of numbers
    };
    S.destroy = function () { if (this.ring) for (const t of this.ring) if (t !== this.boneTexture) t.destroy(); this.ring = null; end.call(this); };
  }

  // Screens of 120 or 144 pictures a second: twice the work, a hot phone, and a pace that jumps as soon as one picture is late. On a phone every second one is
  // left out. The clock of the screen decides, not a count: after a late picture the next one is due at once, so the steps stay even.
  function steady() {
    const run = app.tick, gaps = new Float64Array(24); let last = 0, ran = 0, n = 0, wait = 0;
    app.tick = (t, x) => { gaps[n++] = t - last; last = t; if (n === 24) { n = 0; gaps.sort(); const g = gaps[6]; wait = g > 2 && g < 10 ? (Math.floor(17.3 / g) - .5) * g : 0; } if (t - ran < wait) app.requestAnimationFrame(); else { ran = t; run(t, x); } };
  }

  // The garage: the camera, every kind of car, the player's and its cabin, trains, birds and people before they are given a place. Needs the models but nothing of the city, so it runs beside the builders
  async function garage() {
    const res = {}, come = loadModels(res); Look.init(app); await come.cars;
    cam = new pc.Entity('cam'); cam.addComponent('camera', { clearColor: new pc.Color(.76, .82, .87), farClip: 950, nearClip: .2, fov: 60, toneMapping: pc.TONEMAP_ACES2, gammaCorrection: pc.GAMMA_SRGB }); app.root.addChild(cam);
    for (const n in res) if (!/^p\d+$/.test(n) && !/^(train|bird|dog|gull|pigeon|pelican|corm|seal|sealion)/.test(n)) models[n] = flatten(res[n]); await pause(); await steps(instanced(), 'garage'); await pause();
    // player: the black coupe; body, glass, lamps and four turning wheels
    player = new pc.Entity('player'); const pm = models.coupe, body = new pc.Entity('body'), probe = new Car({ ground: () => 0, surf: () => 0 }); for (let i = 0; i < 360; i++) probe.step({ steer: 0, gas: 0, brake: 1, hand: 0 }, 1 / 120); body.setLocalPosition(0, -probe.p[1], -probe.aft);
    const mats = { gloss: Look.material('gloss', { metal: true, flake: true }), matte: Look.material('matte', { inside: true }), glass: Look.material('glass', { opacity: .5, crack: true }) /* one program with the broken one of wreck.js */, lamps: Look.material('lamps', { fill: true }), brake: Look.material('lamps', { fill: true }), blade: Look.material('gloss', { metal: true }) /* a paint of its own, as its brake lamp goes on and off */ }; mats.gloss.diffuse = lin('#0c0e13'); mats.gloss.update(); mats.lamps.emissiveIntensity = 2.6; mats.lamps.update(); for (const m of [mats.brake, mats.blade]) { m.emissiveIntensity = .10; m.update(); }
    const shell = {}, fin_ = player.fin = new pc.Entity('fin'); body.addChild(fin_); /* the wing on its necks: leans when one of them breaks (wreck.js) */ body.addComponent('render', { meshInstances: pm.parts.filter(p => !/^(wheels|blade|neck)$/.test(p.name) && !CAB.test(p.name)).map(p => { const mi = shell[p.name] = new pc.MeshInstance(p.mesh, mats[p.name] || mats.matte); return mi; }), castShadows: false }); player.addChild(body); player.body_ = body;
    { const e = new pc.Entity('shade'), own = Object.fromEntries(pm.parts.filter(p => /^(gloss|matte|glass|wheels|blade|neck)$/.test(p.name)).map(p => [p.name, Fade.read(p.mesh)])), H = Wreck.hull(own), hull = new pc.Mesh(app.graphicsDevice); hull.setPositions(H.p); hull.setNormals(H.n); hull.setColors32(new Uint8Array(H.p.length / 3 * 4).fill(51)); hull.setIndices(H.i); hull.update(); for (const k in own) Fade.free(own[k]); const mi = new pc.MeshInstance(hull, mats.matte, e); e.setLocalScale(.97, .985, .99); body.addChild(e); mi.castShadow = true; mi.cull = false; app.scene.layers.getLayerById(pc.LAYERID_WORLD).addShadowCasters([mi]); shell.shade = player.shade = mi; } /* a closed hull of body, floor and wheels makes the shadow (wreck.js), a finger smaller so that it does not speckle the paint; without the floor the sun came through in spots */ player.brake = mats.brake; player.third = mats.blade; for (const n of ['blade', 'neck']) { const e = player[n] = new pc.Entity(n); e.addComponent('render', { meshInstances: [new pc.MeshInstance(pm.parts.find(p => p.name === n).mesh, n === 'neck' ? mats.gloss : mats.blade)], castShadows: false }); fin_.addChild(e); } player.lamps = mats.lamps; player.paint = mats.gloss; { const M = pm.parts.filter(p => /^(lamps|brake)$/.test(p.name)).map(p => p.mesh), row = (step, from, L = M, low = 0, high = 1) => { const B = new Map(); for (const mesh of L) { const { n, cs: st, vp: V, vc: C, big } = Fade.read(mesh), k = big > 1 ? 255 : 1; for (let i = 0; i < n; i++) if (V[i * 3 + 2] > 1 && V[i * 3 + 1] > low && V[i * 3 + 1] < high && Math.abs(V[i * 3]) >= from && C[i * st] / k > .6 && C[i * st + 1] / k < .15) { const c = Math.round(V[i * 3] / step), q = B.get(c) || [0, 0, 0, -9]; q[0]++; q[1] += V[i * 3]; q[2] += V[i * 3 + 1]; q[3] = Math.max(q[3], V[i * 3 + 2]); B.set(c, q); } } return [...B.values()].map(q => ({ red: true, p: [q[1] / q[0], q[2] / q[0], q[3]], w: .06, h: -.075 })); };
      player.eyes = Look.lampsOf(M).filter(q => !q.red).map(q => ({ ...q, w: q.w - .06, h: q.h - .08 })); player.run = row(.07, .50); player.glow = [...player.eyes, ...row(.115, 0).filter(q => Math.abs(q.p[0]) < .86).map(q => ({ ...q, w: .02, h: -.075 })), ...player.high = row(.09, 0, [pm.parts.find(p => p.name === 'blade').mesh], 1, 2).map(q => ({ ...q, w: 0, h: -.10, stop: true, y: q.p[1] - PIN[0], z: q.p[2] - PIN[1] }))]; } /* the tail lamp is one long line, so its light is a row of small ones; */ /* only the lamps themselves: the orange callipers once counted as tail lamps and laid a red smudge on the bumper */
    const wm = pm.parts.find(p => p.name === 'wheels').mesh, rW = Fade.read(wm), { cs, vp, vn, vc, ix, big: white } = rW, big = white > 1 ? 255 : 1; await pause();
    const HUBX = [.815, .791], mat = Look.material('gloss', { wheel: true, metal: true }); /* HUBX: WX in models/coupe.py */ mat.diffuse = lin('#780910'); mat.update(); /* the colour of the rims, where the model leaves it to the game */ for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const WR = probe.wheels[sz < 0 ? 0 : 2].r, WX = HUBX[sz < 0 ? 0 : 1], WZ = (probe.wheels[sz < 0 ? 0 : 2].z + probe.aft) * sz; const w = new pc.Mesh(app.graphicsDevice), I = []; for (let i = 0; i < ix.length; i += 3) { const a = ix[i]; if (Math.sign(vp[a * 3]) === sx && Math.sign(vp[a * 3 + 2]) === sz) I.push(ix[i], ix[i + 1], ix[i + 2]); } const map = new Map(), p = [], nn = [], c = [], J = I.map(v => { if (!map.has(v)) { map.set(v, p.length / 3); p.push(vp[v * 3] - sx * WX, vp[v * 3 + 1] - WR, vp[v * 3 + 2] - sz * WZ); nn.push(vn[v * 3], vn[v * 3 + 1], vn[v * 3 + 2]); for (let q = 0; q < 4; q++) c.push(q < cs ? Math.round(vc[v * cs + q] / big * 255) : 255); } return map.get(v); }); w.setPositions(p); w.setNormals(nn); w.setColors32(new Uint8Array(c)); w.setIndices(J); w.update(); const e = new pc.Entity('w'); e.addComponent('render', { meshInstances: [new pc.MeshInstance(w, mat)], castShadows: false }); player.addChild(e); const o = turned[wheels.length], mi = e.render.meshInstances[0]; o.size[0] = WR; o.size[1] = sz < 0 ? .1275 : .1575; o.spin[1] = 1; o.up[1] = o.up[3] = 1; mi.setParameter('lk_size', o.size); mi.setParameter('lk_spin', o.spin); mi.setParameter('lk_up', o.up); mi.setParameter('lk_hurt', o.hurt); wheels.push(e); }
    Fade.free(rW);
    cabin = Object.fromEntries(pm.parts.filter(p => p.name === 'steer').map(p => { const e = new pc.Entity(p.name), mi = new pc.MeshInstance(p.mesh, mats.matte); e.addComponent('render', { meshInstances: [mi], castShadows: false }); body.addChild(e); return [p.name, e]; }));
    Cabin.strip(['matte', 'gloss', 'lamps'].map(n => pm.parts.find(p => p.name === n).mesh), [...Object.values(cabin), ...wheels, player.blade, player.neck]); /* the driver never sees the wheels */ Cabin.init(app, { body, load: cabinFile, map: () => mapImg && { x0: mapImg.x0, z0: mapImg.z0, around: around_, streets, rimmed, names, s: MS } }); Wreck.init({ app, body, player, kinds: shell, shade: shell.shade, fin: fin_, blade: player.blade, neck: player.neck, coloured: () => player.paint.diffuse }); { const all = { eyes: player.eyes, run: player.run, glow: player.glow }; Wreck.changed = () => { for (const k in all) player[k] = Wreck.lamps(all[k]); }; }
    for (const k in models) delete models[k]; for (const k in res) if (!/^p\d+$/.test(k) && !/^(train|bird|dog|gull|pigeon|pelican|corm|seal|sealion)/.test(k)) delete res[k];
    app.root.addChild(player); inner.stands = INNER && !test ? Cabin.make(pause).then(() => true, e => { console.warn('cabin', e); return false; }) : false;
    // every bundle is taken in hand as soon as it is there: on a slow line the last ones come long after the cars
    await come.people; await steps(people(Array.from({ length: PEOPLE }, (_, i) => res['p' + i]))); await come.rest; await fonts(); Swag.paint();
    if (window.Animals) Animals.early(app, res, { small }); await pause(); await steps(Trains.early(app, res, { small })); return res;
  }

  // What waits for what. Downloads: from the first bytes of the page (index.html, load.js). Workers: one unpacks the models, one works out the city (builder.js). On the page
  // four tracks take turns, 24 ms each: the city on its way to the graphics chip, the garage, sky, waves and baked light, the first shaders. Then what needs the finished city: the shade of its roofs, the shore, people and traffic; then the shaders.
  async function boot() {
    try {
      stage('starting graphics'); Load.hire(); app = new pc.Application($('c'), { graphicsDeviceOptions: { antialias: true, powerPreference: 'high-performance', alpha: true, stencil: false, deviceTypes: [pc.DEVICETYPE_WEBGL2] } }); app.scene.clusteredLightingEnabled = Q.has('clu'); /* one sun and no lamps: every shader is shorter without the light grid */ app.graphicsDevice.samples = Math.min(4, app.graphicsDevice.samples); (wPx = app.graphicsDevice.scope.resolve('w_px')).setValue(.0014); Resolve.attach(app.graphicsDevice); Shaders.attach(app.graphicsDevice, window.SHADERS && !window.NOSHADERS ? Load.json('shaders.json') : null); early = Shaders.early(); Fade.init(app.graphicsDevice); finish(app.graphicsDevice); lists(app.graphicsDevice.gl); bones(); const ratio = Math.min(devicePixelRatio || 1, small ? 2 : 1.6); app.graphicsDevice.maxPixelRatio = .25; { // reading the page's layout every frame is slow, so the picture size is worked out again only after a change (and once a second to be safe)
        const size = app.updateCanvasSize.bind(app), fit = app.resizeCanvas.bind(app); let old = 1, r = 0, t = 0; app.resizeCanvas = (...a) => { old = 1; return fit(...a); }; app.updateCanvasSize = () => { const n = performance.now(), p = app.graphicsDevice.maxPixelRatio; if (old || p !== r || n - t > 1000) { old = 0; r = p; t = n; size(); } };
      }
      { const d = app.graphicsDevice; if (d.samples > 4) { d.samples = 4; d._defaultFramebufferChanged = true; } } // the engine takes as many samples a point as there are, and some chips have eight
      app.setCanvasFillMode(pc.FILLMODE_NONE); /* the style sheet gives the size: the whole screen, also behind the browser's bars */ app.setCanvasResolution(pc.RESOLUTION_AUTO); let asked = 0; { const d = app.graphicsDevice, ask = d.updateClientRect; d.updateClientRect = function () { if (!(asked++ & 63)) ask.call(this); }; } /* the engine measured the page for every picture, which makes the browser lay it out anew; now when it changes, and once a second */ addEventListener('resize', () => { asked = 0; app.resizeCanvas(); }); if (window.ResizeObserver) new ResizeObserver(() => { asked = 0; app.resizeCanvas(); }).observe($('c')); /* a page inside an app may be opened small or wide and grow: the picture follows at once, never stretched */ app.autoRender = false; app.start(); Sky.texts(app); /* before the first material */ if (INNER && !test) Cabin.start(cabinFile);
      if (!test) clock(app.graphicsDevice);
      stage('downloading');
      programs().catch(() => { }); if (window.Builder) Builder.start(); const garage_ = garage(); garage_.catch(() => { }); Load.over.then(() => window.NETFREE && NETFREE()); const d = await Load.json(MAP[0]); d.reports = await Reports.ready(); const packed = window.Builder && Load.choose(Reports.mark(d.reports)); if (packed) d.reports = Reports.now = Reports.known(); /* the finished city was made with these; what is newer comes with the next visit */ await fonts(); $('msg').textContent = 'Building the block'; await pause();
      for (const [n, L] of d.names) for (const l of L) for (let i = 0; i + 3 < l.length; i += 2) names.push([n, l[i] / 100, l[i + 1] / 100, l[i + 2] / 100, l[i + 3] / 100]);
      stage('building the city'); Trains.prep(d); if (window.Builder) Builder.go(d); await pause(); const air_ = Promise.all([steps(Sky.early(app)), window.Water && Water.early ? steps(Water.early(app)) : 0]); air_.catch(() => { }); shapes().catch(() => { }); await steps(City.steps(app, d), 'city'); idle = false; stage('sky and water'); await air_; await pause(); sky = await steps(Sky.build(app, { small }), 'sky', 0, .6); sun = sky.sun; Look.glows(); await pause(); if (window.Water && Water.build && d.water) water = await steps(Water.build(app, d, { small }), 'sky', .6, 1); await pause();
      stage('people and cars'); let res = await garage_; OwnShade.init(app.graphicsDevice, sky.sunDir, player.shade); if (window.Animals && Animals.init) Animals.init(app, d, res, { small }); await pause();
      parked = [];
      const PG = new Map(), K = (x, z) => Math.floor(x / 14) * 4096 + Math.floor(z / 14);
      const three = (s, f, vx, vz) => { const w = Math.min(1.3, Sim.halfW(s.type) - .03), l = (Sim.TYPES[s.type] || 4.6) / 2 - w, sx = -Math.sin(s.yaw), sz = -Math.cos(s.yaw), n = l > 4 ? 7 : l > 2.3 ? 5 : 3; for (let i = 0; i < n; i++) { const o = l * (i / (n - 1) * 2 - 1); f(s.x + sx * o, s.z + sz * o, w, vx, vz, s); } };
      await pause(); await steps(Sim.steps(d, small ? 26 : 34, FOLK), 'folk', 0, .5); await pause(); /* Sim supplies the rail paths before Road indexes the wheel contacts */
      Road.rails(Sim.rails); Road.sort(); car = new Car({ road: Road, wet: window.SOMA_WET ? Ground.wet : null, ground: City.ground, surf: City.surf, near: City.near, nearPosts: City.nearPosts, bounds: d.play, others: (x, z, f) => { const a = Math.floor(x / 14), b = Math.floor(z / 14); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const l = PG.get((a + i) * 4096 + b + j); if (l) for (const s of l) if (Math.abs(s.x - x) + Math.abs(s.z - z) < 11) three(s, f, s.vx || 0, s.vz || 0); } Trains.near(x, z, f); for (const s of Sim.cars) if (s.type !== 'lrv' && Math.abs(s.x - x) < 16 && Math.abs(s.z - z) < 16) s.vx === undefined ? three(s, f, -Math.sin(s.yaw) * s.v, -Math.cos(s.yaw) * s.v) : three(s, f, s.vx, s.vz); },
        glass: City.glass, mass: Sim.mass, long: t => Sim.TYPES[t], leant: Sim.leant, shoved: Sim.shoved, struck: (s, dv, nx, nz, x, z, told) => { if (Sim.struck) Sim.struck(s, dv, nx, nz, x, z, told); else if (s.link || s.s !== undefined) { s.wait = 2.2; s.v = 0; } } }); if (window.Damage) { car.D = Damage.make('coupe'); if (!car.tint && player.paint) { const c = player.paint.diffuse; car.tint = [c.r, c.g, c.b]; } car.w.me = car; car.w.cars = Sim.cars; } /* the car can break (damage.js); what falls off is run over by all */
      let turn = 0; for (const s of Sim.standing.map(({ x, z, y, yaw, pitch, roll, type, col, sig, box, rough }) => ({ x, z, y, yaw, pitch, roll, type, col, sig, box, rough, vx: 0, vz: 0, alarm: 0, since: 0, blinkTrip: -1, blinkSide: 0, blinkAt: 0, blinkHz: 0 }))) { if (!(++turn & 127)) await pause(); if (Sim.blocks(s.x, s.z, s.yaw, s.type)) continue; parked.push(s); if (s.box) s.box.who = s; const k = K(s.x, s.z); PG.has(k) ? PG.get(k).push(s) : PG.set(k, [s]); }
      prams(); await pause(); await steps(Trains.init(app, d, res, { small }), 'folk', .5, .8); for (const k in res) if (res[k]) res[k].flat = null; res = null; await pause(); makeMap(d); await pause(); Posts.init(app); await pause(); await steps(City.last(), 'folk', .8, .8); Seen.init(); await pause(); app.on('look', b => { if (state !== 'load') { Seen.look(b); fleet(); Plants.pick(); } }); await pause(); await steps(Look.build(parked, s => { const c = KIT[s.type]; return c ? c.col[s.col % c.col.length][0].map(Math.abs) : [.3, .3, .3]; }, (d.site || {}).ground || {}), 'folk', .8, 1); await pause();
      Edge.init(app, app.root, d.play); Smoke.outlets = OUTLETS; Smoke.init(app); Debris.init(app); Weather.prepare(app);
      P.x = 650; P.z = 26; unstick(); { // open on the Embarcadero by Bayside Village, heading for the bridge
        const L = Sim.lanes.filter(l => !l.rail && l.st === 'King' && l.dir > 0)[1]; if (L) { let b = 1e9, o = [0, 0, 0], q; for (let s = 0; s < L.len; s += 3) { L.at(s, o); const r = Math.hypot(o[0] - 668, o[1] - 52); if (r < b) { b = r; q = o.slice(); } } car.reset(...q); } }
      try { const [t, x, z, yaw] = JSON.parse(sessionStorage.getItem('soma.place')); if (!test && !window.phoneTest && Date.now() - t < 18e5 && [x, z, yaw].every(Number.isFinite)) car.reset(x, z, yaw); } catch { } /* where the car stood when the phone closed the page, see index.html */ window.PLACE = () => state === 'drive' && [car.p[0], car.p[2], car.yaw];
      P.x = car.p[0]; P.z = car.p[2]; P.yaw = car.yaw; Sim.placeAll(P);
      controls(); Nav.init({ car: () => P, names, MS, Sim, offices: window.TECH, reports: Reports.dots(told311 = d.reports, Ground.holes, names), hold, toast, play: n => Sound.play(n) }); City.kit = null; City.release(app, test); sweep(99); await pause(); await steps(Wreck.gather()); await pause(); /* before the shaders are made, which needs the most room */ stage('warming up'); const by = ms => inner.stands && Promise.race([inner.stands, new Promise(r => setTimeout(r, ms))]), inside = await by(0); /* the cabin, if it stands by now; if not, everything else first */ if (inside) Cabin.warm(true); OwnShade.draw(true); { const t = performance.now(); await warm(); Gauge.note('drawn once', performance.now() - t); } OwnShade.on = true; if (inside) Cabin.warm(false); else if (inner.stands) { const t = performance.now(), late = await by(inner.ms); Gauge.note('waited for the cabin', performance.now() - t); if (late) { Cabin.warm(true); await warm(m => { for (let e = m.node; e; e = e.parent) if (e.name === 'cabin') return true; }); Cabin.warm(false); } } Shaders.done(); { const load = Cabin.load; Cabin.load = () => load().then(v => { order(); return v; }); } order(); if (test && window.Builder && !Q.has('later')) while (Builder.fill((m, full) => Seen.place(m, full, true))) await pause(); /* a test starts with all of the city, before its clock runs; ?later: as for everybody */ state = 'menu'; frame(1 / 60); await pause(); app.on('update', frame); app.on('frameend', () => Gauge.frame(script = performance.now() - began)); PROGRESS(1); $('msg').textContent = 'Ready'; document.body.className = 'menu'; setTimeout(Wreck.settle, 250); /* the worker gets the car while the start screen is up, so that the first crash finds everything ready */
      window.SOMA = { open(t) { look(2); intro = t; }, pace, kit: KIT, get reach() { return reach; }, get parked() { return parked; }, rig, app, car, P, Sim, City, cam, start, frame, input, groups, set mode(v) { intro = 0; pull = 0; look(v); }, tp(x, z, y) { car.reset(x, z, y); snap = true; tick++; P.x = x; P.z = z; P.yaw = y; Sim.placeAll(P); } }; app.graphicsDevice.maxPixelRatio = test ? ratio : pace.ratio; shade = sun.light.shadowDistance; if (!test) { const W = Pace.WORK[pace.work]; reach = W.reach; if (W.shade) { sun.light.shadowDistance = W.shade; sun.light.shadowResolution = 1024; } } app.resizeCanvas(); app.autoRender = !test; if (!test && matchMedia('(pointer:coarse)').matches) steady(); Gauge.init($('street'), measures);
      Weather.init(app);
      air(Q.get('weather') || !test && store.get('soma-weather') || 'clear');
      window.READY = 1; stage('first picture'); requestAnimationFrame(() => requestAnimationFrame(() => { stage('done'); }));
      if (!test) { let n = 0; const go = () => { if (state !== 'menu') return; if (!document.hidden && $('sheet').hidden && ++n > 3) start(); else requestAnimationFrame(go); }; go(); } // straight into driving, once a few real pictures are drawn behind the still one; waits while the credits are open
    } catch (e) { fail(e); window.READY = 'fail ' + (e.stack || e); }
  }
  boot();
}
