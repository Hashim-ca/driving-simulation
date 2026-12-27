// Builder: a second processor works out the city (City.plan) while the page paints and gets the graphics chip ready.
//
//   Builder.start()      as early as you like: a worker with the same scripts as the page, and its fonts
//   Builder.go(d)        gives it the map (after Trains.prep). false: there is no worker, the page does it itself
//   Builder.wait()       generator: takes the meshes as they come and puts them on the graphics chip, piece by piece. At the end what City.load needs, or null, and
//                        then the page does it itself. It yields a promise whenever there is nothing to do
//   Builder.late()       after that: the streets (Sim.give), or a promise of them while the worker is at it
//   Builder.rest()       generator, last: the meshes nobody had to wait for (City.more). Then the worker is ended
//   Builder.play(s, c)   generator: paints canvas c with the strokes s that were recorded in the worker
//
// Where the phone has cores for it, there are two workers. The second one draws the ground and grows the trees (City.floor), a third of the work, while the first one works out only its heights and lists
// and goes on to the houses; and when that is through, it packs the finished meshes for the chip, which the first one hands it over a line of their own (City.hand). The page puts it all
// together. If one of them breaks, both are given up. Their shelves (keep.js) count only together: they tell each other whether they have one.
//
// It is the same code both ways, so the city is the same to the last bit. Nothing is shared: meshes are moved, not copied, each as soon as it is worked out, and the
// worker is ended when it is done. If it cannot start, has no canvas or not the same typefaces, breaks or falls silent, City.steps goes on as if it had never been there.
const Builder = { why: '', from: 'built' }; if (typeof document !== 'undefined') window.Builder = Builder;
{
  const LIMIT = 16e6, SILENT = 40; // bytes under way at most before the worker waits; how often in a row the page waits a second for nothing before it gives the worker up (time in which the page itself was busy says nothing about the worker)
  const ROOT = function (a, b, c) { const n = arguments.length; return n === 2 ? Math.sqrt(a * a + b * b) : n === 3 ? Math.sqrt(a * a + b * b + c * c) : slow.apply(Math, arguments); }; // as in index.html
  const FLOOR = 1e6; // the second worker numbers its meshes from here on
  let hollow = {}, full = [], rest = false, count = 0, marked = ''; // meshes that come while one drives: their places by number, those that are there but still in sight, whether more will come
  let W = null, W2 = null, split = false, print = '', started = 0, asked = false, box = [], ring = null, quiet = 0, out = false; let tell = null, streets = null, told = false;
  const give = v => { if (told) return; told = true; streets = v; if (tell) tell(v); }, end = one => { if (W) W.terminate(); W = null; if (W2 && !one) { W2.terminate(); W2 = null; } give(null); if (ring) ring(); }, fail = why => { if (out) return; out = true; Builder.why = why; end(); };
  // what the worker is made of; scripts/crate.mjs makes the same one
  Builder.scripts = 'type reports road water textures lived ground buildings heroes heroes_second heroes_third heroes_blocks heroes_fourth heroes_bay heroes_fifth heroes_sixth walls plants shops tech_list tech lots_data lots street posters art ads clutter life city sim';
  Builder.text = (texts, base, ...more) => [...more, `(${stage})(${JSON.stringify(base)});\nMath.hypot = (slow => ${ROOT})(Math.hypot);\n`, texts.join('\n;\n'), `\n;(${work})(${LIMIT});`].join('\n');
  Builder.start = () => started || (started = (async () => {
    if (typeof Worker !== 'function' || typeof OffscreenCanvas !== 'function' || typeof FontFace !== 'function' || /[?&]page\b/.test(location.search)) return fail('no worker here'); // ?page: for the tests
    try {
      const S = [...document.querySelectorAll('script[src]')].map(s => s.src), of = n => S.find(s => s.split('?')[0].endsWith('/' + n + '.js')), text = await Promise.all(Builder.scripts.split(' ').map(async n => { const r = await fetch(of(n), { cache: 'force-cache' }); if (!r.ok) throw new Error(n + ' ' + r.status); return r.text(); }));
      const base = new URL('.', document.baseURI).href, code = Builder.text(text, base, Keep.text, Crate.text), u = URL.createObjectURL(new Blob([code], { type: 'text/javascript' })); print = code.replace(JSON.stringify(base), '') + window.MAP; // not the address the page has: it is another one after each release
      W = new Worker(u); W.onerror = e => { if (e.preventDefault) e.preventDefault(); if (out) end(); fail('stopped: ' + (e.message || 'not started')); }; W.onmessageerror = () => { if (out) end(); fail('message lost'); }; W.onmessage = e => { quiet = 0; if (e.data.kept) { Builder.kept = 1; Builder.from = 'shelf'; return; } if (e.data.why) Builder.why = e.data.why; if (e.data.late !== undefined) return give(e.data.late); if (e.data.fail) return fail(e.data.fail); if (!e.data.alive) box.push(e.data); if (ring) ring(); };
      if ((navigator.hardwareConcurrency || 4) > 3 || /[?&]two\b/.test(location.search)) { W2 = new Worker(u); W2.onerror = e => { if (e.preventDefault) e.preventDefault(); fail('the ground stopped: ' + (e.message || 'not started')); }; W2.onmessageerror = () => fail('message lost'); W2.onmessage = e => { quiet = 0; if (e.data.fail) return fail(e.data.fail); if (e.data.closed) { if (W2) W2.terminate(); W2 = null; return; } if (!e.data.alive) box.push(e.data); if (ring) ring(); }; }
    } catch (e) { fail(String(e && e.message || e)); }
  })());
  Builder.go = d => {
    if (out) return false; if (!asked) { asked = true; marked = window.Reports ? Reports.mark(d.reports) : ''; Builder.start().then(() => { if (!W) return;
      const faces = Type.faces.map(f => f.status).join(), sun = window.Sky && Sky.sunDir, two = !!W2, of = shelf => Keep.ticket(shelf, print, [faces, window.Ads && Ads.seed, sun, two, window.Reports && Reports.mark(d.reports)].join('/')), crate = window.Load ? Load.city(d, faces) : null, all = { d, faces, seed: window.Ads && Ads.seed, chance: Math.random(), sun, search: location.search, two };
      if (crate) { // the finished city: the first worker unpacks it, the second is not needed
        Builder.from = 'crate'; if (W2) { W2.terminate(); W2 = null; } W.postMessage({ ...all, two: false, crate: 1, keep: null });
        (async () => { for (; ;) { const v = await crate.read(); if (!W) return; quiet = 0; if (!v) return W.postMessage({ piece: null }); W.postMessage({ piece: v }, v.byteLength === v.buffer.byteLength ? [v.buffer] : []); } })().catch(e => { if (W) W.postMessage({ piece: 0, bad: String(e && e.message || e) }); }); return;
      }
      split = two; const line = two && new MessageChannel(); W.postMessage({ ...all, keep: of('city'), line: two && line.port1 }, two ? [line.port1] : []); if (two) W2.postMessage({ ...all, floor: FLOOR, keep: of('floor'), line: line.port2 }, [line.port2]);
    }).catch(e => fail(String(e && e.message || e))); } return !out;
  };
  Builder.wait = function* () {
    const t0 = performance.now(), made = {}, got = { mesh: [] }, after = []; let floor = null, trees = null, all = false; // after: what the first worker sends when it has gone on already and the second is not through
    for (let done = false; !done || split && !all;) {
      if (out) { for (const k in made) made[k].destroy(); box = []; return null; }
      const m = box.shift(); if (!m) { if (quiet > SILENT) { fail('silent'); continue; } yield new Promise(r => { const t = setTimeout(() => { quiet++; r(); }, 1000); ring = () => { clearTimeout(t); ring = null; r(); }; }); continue; }
      if (m.again) { for (const k in made) { made[k].destroy(); delete made[k]; } for (const k in got) delete got[k]; got.mesh = []; hollow = {}; Builder.from = 'built'; Load.why = m.again; console.warn('the finished city could not be used: ' + m.again); continue; } // the worker starts on its own
      if (m.finished) { all = true; continue; } if (done && !m.two && m.name !== 'floor' && m.name !== 'trees') { after.push(m); continue; }
      if (m.ship) { made[m.ship] = City.early(m.o); const w = m.two ? W2 : W; if (w) w.postMessage({ took: m.size }); yield; } else if (m.name === 'later') for (const o of m.v) hollow[o.id] = made[o.id] = City.hollow(o); else if (m.name === 'floor') floor = m.v; else if (m.name === 'trees') trees = m.v; else if (m.name === 'mesh') got.mesh.push([m.n, m.v]); else if (m.name) got[m.name] = m.v; else if (m.share) yield m.share * .7; else if (m.done) { done = true; Builder.ms = m.done; }
    }
    box = [...after, ...box]; if (floor) Object.assign(got.Ground, floor); if (trees) got.Plants.models = trees;
    out = true; /* the worker goes on with the streets, see Builder.late */ Builder.waited = Math.round(performance.now() - t0); City.made = made; Builder.two = split; return got;
  };

  // what the worker does after the city: the first half of Sim (Sim.give). Null if it did not get there; then the page does it itself
  Builder.late = () => { if (told || !W) return streets; const t0 = performance.now(), t = setTimeout(() => end(), 6000); return new Promise(r => { tell = r; }).then(v => { clearTimeout(t); Builder.lateBy = Math.round(performance.now() - t0); return v; }); }; // a promise only while the worker is still at it

  // The last meshes. Whatever goes wrong here, the city stands without them: then there are none, rather than some
  Builder.rest = function* () {
    const t0 = performance.now(), made = City.made || {} /* the places that are kept */, L = []; quiet = 0;
    for (; ;) {
      const m = box.shift();
      if (!m) { if (!W || quiet > 8) break; yield new Promise(r => { const t = setTimeout(() => { quiet++; r(); }, 1000); ring = () => { clearTimeout(t); ring = null; r(); }; }); continue; }
      if (m.ship) { made[m.ship] = City.early(m.o); if (W) W.postMessage({ took: m.size }); yield; } else if (m.name === 'mesh') L.push(['mesh', m.n, m.v]); else if (m.gone) break; else if (m.over) { rest = Object.keys(hollow).length > 0; if (!rest) { end(true); if (Builder.from !== 'crate') Keep.full(marked); } /* the second may still be writing down its part; it is ended when it says so */ Builder.restBy = Math.round(performance.now() - t0); City.made = made; return L; }
    }
    end(); for (const k in made) made[k].destroy(); console.warn('builder: the walls stay bare. ' + Builder.why); return [];
  };

  // The rest of the finished city, while one drives. Once a picture, before the eye is placed: takes in one mesh at most (on the chip at once, so that showing it costs nothing), and gives one to
  // place(mesh, full, must) (Seen in main.js), which puts it where a place was kept as soon as nobody is looking there, or says no. After ten seconds it must. True: more to come
  const HOLD = 600; Builder.forced = 0;
  Builder.fill = place => {
    if (!rest) return false; const m = box.shift(); if (m && m.ship && hollow[m.ship]) { full.push([hollow[m.ship], City.early(m.o), 0]); delete hollow[m.ship]; if (W) W.postMessage({ took: m.size }); }
    if (full.length) { const q = full[count++ % full.length], must = (q[2] += full.length) > HOLD; if (place(q[0], q[1], must)) { full.splice(full.indexOf(q), 1); if (must) Builder.forced++; } }
    if (m && (m.end || m.gone) || out && !W) { if (m && m.gone) console.warn('builder: a part of the city is missing. ' + Builder.why); if (W) { W.terminate(); W = null; } hollow = {}; } if (!Object.keys(hollow).length && !full.length) { rest = false; if (W) { W.terminate(); W = null; } Builder.whole = Math.round(performance.now()); } return rest;
  };
  Object.defineProperty(Builder, 'missing', { get: () => Object.keys(hollow).length + full.length });

  // ---------- strokes: what was done to a canvas in the worker, as numbers. The words of a line decide how much room a sign takes, so signs are planned and painted in one go;
  // the worker only measures. Painting stays with the page, on the same kind of canvas as ever
  Builder.play = function* (s, c) {
    const { n, w, inner } = s, G = [], I = [], opt = s.opt || undefined; for (const q of inner) { const e = document.createElement('canvas'); yield* Builder.play(q, e); I.push(e); }
    let g = null, k = 0, t = performance.now(); const val = () => { const a = n[k++]; if (a === 0) return n[k++]; if (a === 1) return w[n[k++]]; if (a === 2) return G[n[k++]]; if (a === 3) return I[n[k++]]; if (a === 4) return true; if (a === 5) return false; if (a === 6) return undefined; const L = []; for (let q = n[k++]; q > 0; q--) L.push(val()); return L; };
    for (let i = 0; k < n.length; i++) {
      if (!(i & 255) && performance.now() - t > 8) { yield; t = performance.now(); } const op = n[k++];
      if (op === 0) { const x = n[k++], y = n[k++]; if (x >= 0) c.width = x; if (y >= 0) c.height = y; continue; } if (!g) g = c.getContext('2d', opt); const f = n[k++]; if (op === 1) { g[w[f]] = val(); continue; } if (op === 4) { const a = val(); G[f].addColorStop(a, val()); continue; }
      const L = []; for (let q = n[k++]; q > 0; q--) L.push(val()); if (op === 2) g[w[f]](...L); else G.push(g[w[f]](...L));
    }
  };

  // ---------- from here on: what runs in the worker, sent as text
  function stage(base) { // a page without a page: a canvas that takes notes
    self.window = self; self.BASE = base;
    // Whatever else the page has is not here. A builder that asks for it all the same must not get 'undefined' and quietly build something else: it stops, and the page does the work
    for (const n of ['Sky', 'Look', 'Fade', 'Light', 'Edge', 'Animals', 'Trains', 'Smoke', 'Cabin', 'Car', 'Sound', 'Touch', 'pc']) Object.defineProperty(self, n, { configurable: true, get() { throw new Error('the worker has no ' + n); }, set(v) { Object.defineProperty(self, n, { value: v, writable: true, configurable: true }); } });
    const TEXT = /^(font|letterSpacing|wordSpacing|fontKerning|fontStretch|fontVariantCaps|textRendering|direction|lang)$/, SEEN = /^(font|letterSpacing|wordSpacing|globalAlpha|lineWidth)$/, KNOWN = /^(fillStyle|strokeStyle|lineCap|lineJoin|miterLimit|lineDashOffset|textAlign|textBaseline|shadowColor|shadowBlur|shadowOffsetX|shadowOffsetY|globalCompositeOperation|filter|imageSmoothingEnabled|imageSmoothingQuality)$/;
    const CALL = /^(scale|rotate|translate|transform|setTransform|resetTransform|clearRect|fillRect|strokeRect|beginPath|closePath|moveTo|lineTo|bezierCurveTo|quadraticCurveTo|arc|arcTo|ellipse|rect|roundRect|fill|stroke|clip|fillText|strokeText|drawImage|setLineDash)$/, MAKE = /^create(Linear|Radial|Conic)Gradient$/;
    self.NoteCanvas = class {
      constructor() { this.n = []; this.w = []; this.at = new Map(); this.inner = []; this.W = 300; this.H = 150; this.opt = null; this.note = 1; }
      word(s) { let k = this.at.get(s); if (k === undefined) { this.at.set(s, k = this.w.length); this.w.push(s); } return k; }
      get width() { return this.W; } set width(v) { this.W = v; this.n.push(0, v, -1); } get height() { return this.H; } set height(v) { this.H = v; this.n.push(0, -1, v); }
      put(v) {
        const n = this.n; if (typeof v === 'number') n.push(0, v); else if (typeof v === 'string') n.push(1, this.word(v)); else if (v === true) n.push(4); else if (v === false) n.push(5); else if (v === undefined) n.push(6); else if (v.of === this) n.push(2, v.id);
        else if (v instanceof self.NoteCanvas) { const s = v.strokes(); n.push(3, this.inner.length); this.inner.push(s); } else if (Array.isArray(v)) { n.push(7, v.length); for (const q of v) this.put(q); } else throw new Error('a canvas in the worker cannot take this');
      }
      getContext(kind, opt) {
        if (this.g) return this.g; if (kind !== '2d') throw new Error('only 2d here'); this.opt = opt || null; const me = this, real = new OffscreenCanvas(4, 4).getContext('2d'), fn = {}, known = new Map(); let grads = 0; if (!real || !real.measureText) throw new Error('no text here');
        const call = k => {
          if (k === 'measureText') return t => real.measureText(t); const f = me.word(k); if (k === 'save' || k === 'restore') return () => { real[k](); me.n.push(2, f, 0); };
          if (MAKE.test(k)) return (...a) => { me.n.push(3, f, a.length); for (const v of a) me.put(v); const id = grads++; return { of: me, id, addColorStop(o, c) { me.n.push(4, id); me.put(o); me.put(c); } }; };
          if (CALL.test(k)) return function () { const n = arguments.length; me.n.push(2, f, n); for (let i = 0; i < n; i++) me.put(arguments[i]); }; throw new Error('a canvas in the worker has no ' + String(k));
        }, kindOf = k => { let v = known.get(k); if (v === undefined) known.set(k, v = TEXT.test(k) || SEEN.test(k) ? 2 : KNOWN.test(k) ? 1 : 0); return v; };
        return this.g = new Proxy({}, { get: (_, k) => fn[k] || (k === 'canvas' ? me : SEEN.test(k) ? real[k] : fn[k] = call(k)), set: (_, k, v) => { const a = kindOf(k); if (!a) throw new Error('a canvas in the worker has no ' + String(k)); if (a === 2) real[k] = v; me.n.push(1, me.word(k)); me.put(v); return true; } });
      }
      strokes() { return { n: Float64Array.from(this.n), w: this.w, inner: this.inner, opt: this.opt }; }
    };
    self.document = { fonts: self.fonts, createElement: k => { if (k !== 'canvas') throw new Error('no ' + k + ' here'); return new self.NoteCanvas(); } };
  }
  function work(LIMIT) {
    let away = 0, open = null, ships = 0, floor = 0; const inbox = []; let bell = null; // pieces of the finished city, as they come down
    const goods = (v, L, deep) => { // canvases into strokes, and which blocks of memory are moved instead of copied
      if (!v || typeof v !== 'object' || deep > 5) return v; if (v instanceof NoteCanvas) v = v.strokes(); if (ArrayBuffer.isView(v)) { if (v.byteLength > 2048 && v.byteLength === v.buffer.byteLength) L.add(v.buffer); return v; } if (v instanceof ArrayBuffer) { L.add(v); return v; }
      if (Array.isArray(v)) { if (v.length < 300) for (let i = 0; i < v.length; i++) if (i in v) v[i] = goods(v[i], L, deep + 1); } else if (Object.getPrototypeOf(v) === Object.prototype) for (const k in v) v[k] = goods(v[k], L, deep + 1); return v;
    };
    // the builders correct the map here and there. What is not as it came goes back: [path, value]
    const prints = (d, old) => { const o = new Map(), look = (p, v, deep) => { if (deep) { for (const k in v) look([...p, k], v[k], deep[k]); return; } const t = JSON.stringify(v), k = p.join('/'); if (!old) o.set(k, t); else if (old.get(k) !== t) o.set(p, v); }; for (const k in d) if (k !== 'h') look([k], d[k], { b: {}, pr: {}, sf: {}, site: { ground: {} } }[k]); return o; };
    let box = null, need = null; /* need: numbers of the meshes the page still waits for, if the second part of the finished city never came: everything is worked out once more and only they are sent */ const send = m => { if (need && !m.ship) return; const L = new Set(); m = goods(m, L, 0); box.put(m); postMessage(m, [...L]); };
    // everything as it was sent last time (keep.js), a few pieces ahead of the page
    const replay = async n => {
      const coming = [];
      for (let i = 0; i < n; i++) {
        for (let k = i + coming.length; k < Math.min(n, i + 4); k++) coming.push(box.take(k));
        const m = await coming.shift(), L = new Set();
        if (!m) throw new Error('a piece is missing on the shelf');
        if (m.ship) away += m.size;
        goods(m, L, 0);
        postMessage(m, [...L]);
        if (away > LIMIT) await new Promise(r => { open = r; });
      }
    };
    City.ship = o => { const id = ++ships, q = o.q; if (need && !need.delete(id)) return { cooked: 1, ship: id, key: o.key, i: { length: o.i.length } }; const size = q.data.byteLength + q.i.byteLength, l = o.i.length; away += size; send({ ship: id, size, o, two: floor ? 1 : 0 }); return { cooked: 1, ship: id, key: o.key, i: { length: l } }; }; // the mesh goes at once, a ticket stays
    self.onmessage = async e => {
      const m = e.data; let done = false, all = false, owed = null; if ('piece' in m) { inbox.push(m); if (bell) { bell(); bell = null; } return; } if (m.took) { away -= m.took; if (open && away < LIMIT) { open(); open = null; } return; }
      try {
        await window.FONTS; if (m.faces && Type.faces.map(f => f.status).join() !== m.faces) throw new Error('other typefaces'); if (m.seed) Ads.seed = m.seed; { const roll = Math.random; let first = true; Math.random = () => { if (!first) return roll(); first = false; return m.chance; }; } /* the page throws the dice */ City.search = m.search; ships = floor = m.floor || 0; box = keeper(m.keep);
        if (m.crate) try {
          const read = async () => { while (!inbox.length) await new Promise(r => { bell = r; }); const p = inbox.shift(); if (p.bad) throw new Error(p.bad); return p.piece; }, c = uncrate(read, state => { City.lay(m.d); return Ground.lie(state); }); let deal = null, sheet = 0; owed = new Set();
          for (; ;) {
            const v = await c.next(); if (!v) return; if (v.name === 'Ads') { deal = Ads.again(v.v); sheet = v.v.bufR && v.v.bufR.ship; } if (v.ship) { if (v.ship === sheet) deal(v.o.q); away += v.size; } if (v.done) done = true; if (v.name === 'later') for (const o of v.v) owed.add(o.id); if (v.over) all = true; owed.delete(v.ship);
            const L = new Set(); goods(v, L, 0); postMessage(v, [...L]); if (away > LIMIT) await new Promise(r => { open = r; });
          }
        } catch (err) { if (all) { need = owed; postMessage({ alive: 1, why: 'worked out what did not come: ' + String(err && err.message || err) }); } else if (done) throw err; else { away = 0; postMessage({ again: String(err && err.message || err) }); } }
        const line = m.line, heard = [], ask = () => heard.length ? Promise.resolve(heard.shift()) : new Promise(r => { line.onmessage = e => { line.onmessage = e => heard.push(e.data); r(e.data); }; }); if (line) line.onmessage = e => heard.push(e.data);
        { let n = await box.open(); if (line) { line.postMessage({ have: n > 0 }); if (!(await ask()).have) n = 0; } if (n) { if (!floor) postMessage({ kept: 1 }); try { await replay(n); if (floor) { postMessage({ finished: 1 }); postMessage({ closed: 1 }); } return; } catch (e) { box.spoil(); throw e; } } } if (m.sun) self.Sky = { sunDir: m.sun }; let alive = performance.now(), cost = 0;
        const run = async g => { for (; ;) { const t = performance.now(), s = g.next(), u = performance.now(); cost += u - t; if (s.done) return; if (typeof s.value === 'number') { if (!floor && !need) postMessage({ share: s.value }); } else if (Array.isArray(s.value)) { const [name, n, v] = s.value; send({ name, n, v }); } if (u - alive > 1000) { alive = u; postMessage({ alive: 1 }); } if (away > LIMIT) await new Promise(r => { open = r; }); const disk = box.room(); if (disk) await disk; } };
        if (floor) { // the second worker: the ground, then whatever the first one hands over
          await run(City.floor(m.d)); for (; ;) { const q = await ask(); if (q.last) break; ships = q.id - 1; City.cookRaw(q.o, q.keep, q.bare); if (away > LIMIT) await new Promise(r => { open = r; }); const disk = box.room(); if (disk) await disk; }
          postMessage({ finished: 1 }); await box.close(); /* the page need not wait for the disk */ return postMessage({ closed: 1 });
        }
        if (line) City.hand = (B, keep, bare) => { const id = ++ships, o = City.raw_(B), length = B.i.length; line.postMessage({ id, o, keep, bare }, [...'pntci'].map(k => o[k][0].buffer)); return { cooked: 1, ship: id, key: bare ? 'bare' : 'buf', i: { length } }; };
        const old = prints(m.d); await run(City.plan(m.d, undefined, m.two ? 'lists' : undefined)); send({ name: 'map', v: [...prints(m.d, old)] }); old.clear(); await run(City.save()); if (line) { City.hand = null; line.postMessage({ last: 1 }); } if (need) { await run(City.more()); return postMessage({ end: 1 }); } send({ done: Math.round(cost) }); done = true;
        let streets = null; await run((function* () { streets = yield* Sim.give(m.d); })()); const last = { late: streets }; box.put(last); postMessage(last, [streets.open.buffer]);
        await run(City.more()); const over = { over: 1 }; box.put(over); await box.close(); /* before the page hears of it: then it ends this worker */ postMessage(over);
      } catch (err) { if (done) { postMessage({ late: null, why: String(err && err.stack || err) }); postMessage({ gone: 1 }); } else postMessage({ fail: String(err && err.stack || err) }); }
    };
  }
}
