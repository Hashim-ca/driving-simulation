// The painter: draws the big pictures of the city on another processor core while the map is still coming down and the streets are being built.
//
//   Paint.ready(name, ...)   generator: waits for a picture (Paint.LIST: the call that draws it) and gives the finished texture; nothing if the page has to draw it itself
//
// It is the very code of textures.js, plants.js, art.js, sky.js and water.js that draws there, on canvases without a page, so the pictures are the same to the last bit.
// Finished pixels are handed over, not copied, and go to the graphics chip as they come. Where a browser has no such canvas (before iOS 16.4) or the worker fails, everything
// is drawn on the page as before: the pictures of textures.js share one row of random numbers, so then the row is walked through from its start.
const Paint = { ms: {} }; window.Paint = Paint;
{
  const F = (pat, win) => [['facade', pat, win], ['facadeNrm', pat, win]];
  // in the order in which they are needed. The facades are those of City.used, in its order (tests/flat.js compares)
  const FIRST = [['roadTex'], ['walkTex'], ['grassTex'], ['greyTex', 'road grey', 206], ['greyTex', 'walk grey', 236, 1]], CITY = [['groundTex'], ['groundTex', 'brick'], ['shopTex'], ['skipLeaf'],
    ...F('corr', 'blank'), ...F('conc', 'grid'), ...F('conc', 'blank'), ...F('conc', 'punched'), ...F('flat', 'ribbon'), ...F('flat', 'blank'), ...F('flat', 'punched'), ...F('brick', 'blank'), ...F('brick', 'grid'), ...F('siding', 'punched'), ...F('brick', 'punched'), ...F('panel', 'punched'), ...F('brick', 'arched'), ...F('pbrick', 'grid'), ...F('glass', 'curtain'), ...F('pbrick', 'blank')];
  const ROW = [...FIRST, ...CITY], LIST = Paint.LIST = [...FIRST, ['plants'], ...CITY, ['art'], ['cloud'], ['waves']], id = a => a.join(' '), known = new Set(LIST.map(id)), MASK = { groundTex: 'glass', shopTex: 'glass', facade: 'glass', plants: 'cut', art: 'cut' }, FONTS = [['overpass-700', 'Overpass', 700], ['overpass-800', 'Overpass', 800]];
  const got = {}, wait = new Map(), early = []; let W = null, dead = false, heard = 0, at = 0;

  // ---------- the other side. The drawing code stands before it in the worker's text
  const inside = async (JOBS, FONTS, base) => {
    // a word on a picture needs the game's typefaces in here too. If they cannot be had, the page draws that one picture, from the same place in the row of random numbers
    let text = false; try { if (self.fonts) { await Promise.race([Promise.all(FONTS.map(([f, n, w]) => { const a = new FontFace(n, `url(${base}media/fonts/${f}.woff2) format("woff2")`, { weight: String(w) }); self.fonts.add(a); return a.load(); })), new Promise((_, no) => setTimeout(no, 9000, 'slow'))]); const g = new OffscreenCanvas(8, 8).getContext('2d'), wide = f => { g.font = f; return /40px/.test(g.font) ? g.measureText('T. ROSSI 1926 FOR LEASE').width : 0; }; text = wide('700 40px Overpass,monospace') !== wide('700 40px monospace') && wide('800 40px Overpass,monospace') !== wide('700 40px Overpass,monospace'); } } catch { }
    for (const [n, ...a] of JOBS) {
      const t0 = performance.now(), m = { k: [n, ...a].join(' ') }, move = []; if (!text && /^(walkTex|shopTex)$/.test(n)) m.state = Tex.state();
      let r = n === 'plants' ? Plants.pictures() : n === 'art' ? Art.paint() : n === 'cloud' ? cloudTex() : n === 'waves' ? waveTex({}) : Tex[n](...a); if (r && r.next) { let s; do s = r.next(); while (!s.done); r = s.value; } if (n === 'art') r = Tex.tex(r, null, { clamp: 1, name: 'art' });
      if (!m.state) { m.o = (Array.isArray(r) ? r : [r]).map(t => t && t.o ? t.o : null); for (const o of m.o) if (o) for (const l of o.levels) move.push(l.buffer); } m.ms = performance.now() - t0; postMessage(m, [...new Set(move)]);
    }
    close();
  };
  const text = Paint.text = () => {
    const stage = `self.window = self; Math.hypot = ${Math.hypot}; const pc = new Proxy({ Texture: class { constructor(d, o) { this.o = o; } } }, { get: (t, k) => k in t ? t[k] : 'pc.' + String(k) }), document = { createElement: () => new OffscreenCanvas(1, 1) }, MOVES = typeof ArrayBuffer.prototype.transfer === 'function', City = { free: ${City.free}, Col: ${City.Col}, app: { graphicsDevice: {} } }, Tex = { full: true }, Plants = {}, Art = {}, mix = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => v < a ? a : v > b ? b : v;`;
    return `${stage}\n(${TEX})();\n(${PLANTS})();\n(${ART})();\nconst cloudTex = ${Sky.cloudTex}, waveTex = ${Water.waveTex};\n(${inside})(${JSON.stringify(LIST)}, ${JSON.stringify(FONTS)}, ${JSON.stringify(new URL(Type.base || '.', document.baseURI).href)}).catch(e => setTimeout(() => { throw e; }));`;
  };

  // ---------- this side
  const take = (k, o) => { const n = k.split(' ')[0], dev = pc.AppBase.getApplication().graphicsDevice, T = o.map(o => { if (!o) return null; for (const q in o) if (typeof o[q] === 'string' && o[q].startsWith('pc.')) o[q] = pc[o[q].slice(3)]; if (Tex.log) Tex.log(o.name, o.levels[0], o.width, o.height); const t = Tex.sent(new pc.Texture(dev, o)); if (MASK[n]) Tex.part(t, MASK[n]); return t; }); got[k] = n === 'plants' ? T : T[0]; };
  const tell = k => { const w = wait.get(k); if (w) { wait.delete(k); w(); } }, fail = e => { if (e && e.preventDefault) e.preventDefault(); if (dead) return; dead = true; console.warn('the pictures are drawn on the page', e && e.message || ''); if (W) W.terminate(); W = null; for (const k of [...wait.keys()]) tell(k); };
  const hear = m => { heard = performance.now(); Paint.ms[m.k] = m.ms; if (m.state) got[m.k] = m; else take(m.k, m.o); tell(m.k); }, flush = () => { if (pc.AppBase.getApplication()) while (early.length) hear(early.shift()); };
  // The row of random numbers from its start, as far as picture k. What has come from the worker is drawn once more for the sake of the row, but not kept
  function* row(k) { while (at < ROW.length) { const j = ROW[at++], q = id(j), have = q in got && !(got[q] && got[q].state); Tex.dry = have; const t = Tex[j[0]](...j.slice(1)); Tex.dry = false; if (!have) got[q] = t || null; yield; if (q === k) return; } }
  Paint.ready = function* (...a) {
    const k = id(a); if (!known.has(k)) return; flush();
    while (!dead && !(k in got)) { if (heard && performance.now() - heard > 20000) { fail({ message: 'no answer' }); break; } yield new Promise(r => { wait.set(k, r); setTimeout(r, 2000); }); flush(); }
    if (!(k in got) || dead && got[k] && got[k].state) { if (!ROW.some(j => id(j) === k)) return; yield* row(k); }
    if (got[k] && got[k].state) { Tex.state(got[k].state); got[k] = Tex[a[0]](...a.slice(1)); Tex.free(); }
    return got[k];
  };
  Paint.start = () => { try { if (typeof OffscreenCanvas !== 'function' || !new OffscreenCanvas(1, 1).getContext('2d')) return fail(); const u = URL.createObjectURL(new Blob([text()], { type: 'text/javascript' })); W = new Worker(u); setTimeout(() => URL.revokeObjectURL(u), 30000); heard = performance.now(); W.onerror = fail; W.onmessageerror = fail; W.onmessage = e => { if (dead) return; early.push(e.data); flush(); }; } catch (e) { fail(e); } };
  Paint.start();
}
