// The painter: draws the big pictures of the city on another processor core while the map is still coming down and the streets are being built.
//
//   Paint.ready(name, ...)   generator: waits for a picture (Paint.LIST: the call that draws it) and gives the finished texture; nothing if the page has to draw it itself
//
// It is the very code of textures.js, plants.js, art.js, lived.js, sky.js and water.js that draws there, on canvases without a page, so the pictures are the same to the last bit.
// Finished pixels are handed over, not copied, and go to the graphics chip as they come. Where a browser has no such canvas (before iOS 16.4) or the worker fails, everything
// is drawn on the page as before: the pictures of textures.js share one row of random numbers, so then the row is walked through from its start.
const Paint = { ms: {} }; window.Paint = Paint;
{
  const F = (pat, win) => [['facade', pat, win], ['facadeNrm', pat, win]];
  // in the order in which they are needed. The facades are those of City.used, in its order (tests/flat.js compares)
  const FIRST = [['roadTex'], ['walkTex'], ['grassTex'], ['greyTex', 'road grey', 206], ['greyTex', 'walk grey', 236, 1]], CITY = [['groundTex'], ['groundTex', 'brick'], ['shopTex'], ['skipLeaf'],
    ...F('corr', 'blank'), ...F('conc', 'blank'), ...F('conc', 'grid'), ...F('conc', 'punched'), ...F('flat', 'blank'), ...F('flat', 'ribbon'), ...F('flat', 'punched'), ...F('brick', 'blank'), ...F('brick', 'grid'), ...F('siding', 'punched'), ...F('brick', 'punched'), ...F('panel', 'punched'), ...F('brick', 'arched'), ...F('pbrick', 'grid'), ...F('glass', 'curtain'), ...F('pbrick', 'blank')];
  const ROW = [...FIRST, ...CITY], LIST = Paint.LIST = [...FIRST, ['crackTex'], ['plants'], ...CITY, ['art'], ['cloud'], ['waves'], ['marks']], id = a => a.join(' '), known = new Set(LIST.map(id)), CLIPS = LIST.filter(a => /^(groundTex|shopTex|art)$/.test(a[0]) || a[0] === 'facade' && !/blank|curtain/.test(a[2])).map(id), MASK = { groundTex: 'glass', shopTex: 'glass', facade: 'glass', plants: 'cut', art: 'cut' }, FONTS = [['overpass-700', 'Overpass', 700], ['overpass-800', 'Overpass', 800]];
  const got = {}, wait = new Map(), early = []; let W = null, dead = false, quiet = 0, at = 0;

  // A shape with corners that point inwards, cut off by a clip: Chrome draws its edges a little differently on a canvas without a page, Safari does not. Where this mark is not the
  // same on both sides, the pictures with such shapes (CLIPS) are left to the page. To the eye they would be the same, but then the page could not be tested by its numbers
  const mark = c => { c.width = c.height = 200; const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#ccb'; g.fillRect(0, 0, 200, 200); g.beginPath(); g.rect(20.3, 30.2, 120.7, 100.1); g.clip(); g.fillStyle = 'rgba(74,72,68,.44)'; g.beginPath(); for (const [x, y] of [[10, 180.3], [10, 60.2], [70.1, 58.2], [70.3, 90.2], [130.3, 92.8], [130.1, 40.2], [190.2, 38.2], [190.4, 180.3]]) g.lineTo(x, y); g.fill(); const d = g.getImageData(0, 0, 200, 200).data; let h = 0; for (let i = 0; i < d.length; i++) h = Math.imul(h ^ d[i], 16777619); c.width = c.height = 0; return h; };

  // ---------- the other side. The drawing code stands before it in the worker's text
  const inside = async (JOBS, FONTS, base, CLIPS, same, TICKET) => {
    // the last visit's pictures, if they are still there (keep.js)
    const box = keeper(TICKET), n = await box.open(), parts = o => [...new Set((o || []).flatMap(t => t ? t.levels.map(l => l.buffer) : []))];
    try {
      for (let i = 0; i < n; i++) { const m = await box.take(i); if (!m) throw new Error('a picture is missing on the shelf'); postMessage(m, parts(m.o)); JOBS = JOBS.slice(1); }
    } catch { box.spoil(); }
    if (n && !JOBS.length) return close();
    if (n) throw new Error('the shelf broke off');
    const sent = {}, state = () => { const s = Tex.state(), f = {}; for (const k in s.fields) if (!sent[k]) f[k] = s.fields[k]; const w = sent.white ? null : s.whiteN; Object.assign(sent, f); if (w) sent.white = 1; return { seed: s.seed, fields: f, whiteN: w }; }; // each table of noise goes over once
    // a word on a picture needs the game's typefaces in here too. If they cannot be had, the page draws that one picture, from the same place in the row of random numbers
    let text = false; try { if (self.fonts) { await Promise.race([Promise.all(FONTS.map(([f, n, w]) => { const a = new FontFace(n, `url(${base}media/fonts/${f}.woff2) format("woff2")`, { weight: String(w) }); self.fonts.add(a); return a.load(); })), new Promise((_, no) => setTimeout(no, 9000, 'slow'))]); const g = new OffscreenCanvas(8, 8).getContext('2d'), wide = f => { g.font = f; return /40px/.test(g.font) ? g.measureText('T. ROSSI 1926 FOR LEASE').width : 0; }; text = wide('700 40px Overpass,monospace') !== wide('700 40px monospace') && wide('800 40px Overpass,monospace') !== wide('700 40px Overpass,monospace'); } } catch { }
    for (const [n, ...a] of JOBS) {
      const t0 = performance.now(), m = { k: [n, ...a].join(' ') }, move = []; if (!same && CLIPS.includes(m.k) || !text && /^(walkTex|shopTex|art)$/.test(n)) m.state = state(); Tex.dry = !!m.state; if (m.state && n === 'art') { box.put(m); postMessage(m); continue; }
      let r = n === 'plants' ? Plants.pictures() : n === 'art' ? Art.paint() : n === 'marks' ? Lived.paint() : n === 'cloud' ? cloudTex() : n === 'waves' ? waveTex({}) : Tex[n](...a); if (r && r.next) { let s, t = performance.now(); do { s = r.next(); if (performance.now() - t > 1000) { t = performance.now(); postMessage({ alive: 1 }); } } while (!s.done); r = s.value; } if (n === 'art') r = Tex.tex(r, null, { clamp: 1, name: 'art' });
      if (!m.state) { m.o = (Array.isArray(r) ? r : [r]).map(t => t && t.o ? t.o : null); for (const o of m.o) if (o) for (const l of o.levels) move.push(l.buffer); } m.ms = performance.now() - t0; box.put(m); postMessage(m, [...new Set(move)]); await box.room();
    }
    if (text) await box.close(); close();
  };
  const text = Paint.text = () => {
    const stage = `self.window = self; Math.hypot = ${Math.hypot}; const pc = new Proxy({ Texture: class { constructor(d, o) { this.o = o; } } }, { get: (t, k) => k in t ? t[k] : 'pc.' + String(k) }), document = { createElement: () => new OffscreenCanvas(1, 1) }, City = { MOVES: typeof ArrayBuffer.prototype.transfer === 'function', free: ${City.free}, Col: ${City.Col}, app: { graphicsDevice: {} } }, Tex = { full: true }, Plants = {}, Art = {}, Lived = {};`;
    return `${Keep.text}\n${stage}\n(${TEX})();\n(${PLANTS})();\n(${ART})();\n(${MARKS})();\nconst cloudTex = ${Sky.cloudTex}, waveTex = ${Water.waveTex};\n(${inside})(${JSON.stringify(LIST)}, ${JSON.stringify(FONTS)}, ${JSON.stringify(new URL(Type.base || '.', document.baseURI).href)}, ${JSON.stringify(CLIPS)}, (${mark})(new OffscreenCanvas(1, 1)) === ${mark(document.createElement('canvas'))}, ${JSON.stringify(Keep.ticket('pictures'))}).catch(e => setTimeout(() => { throw e; }));`;
  };

  // ---------- this side
  // the engine's numbers that pictures are described with. Written out, because the build keeps only what it sees used by name (scripts/engine.mjs)
  const NAMES = { ADDRESS_CLAMP_TO_EDGE: pc.ADDRESS_CLAMP_TO_EDGE, ADDRESS_REPEAT: pc.ADDRESS_REPEAT, FILTER_LINEAR: pc.FILTER_LINEAR, FILTER_LINEAR_MIPMAP_LINEAR: pc.FILTER_LINEAR_MIPMAP_LINEAR, PIXELFORMAT_R8: pc.PIXELFORMAT_R8, PIXELFORMAT_RG8: pc.PIXELFORMAT_RG8, PIXELFORMAT_RGBA8: pc.PIXELFORMAT_RGBA8, PIXELFORMAT_SRGBA8: pc.PIXELFORMAT_SRGBA8, PIXELFORMAT_RGBA16F: pc.PIXELFORMAT_RGBA16F };
  const take = (k, o) => { const n = k.split(' ')[0], dev = pc.AppBase.getApplication().graphicsDevice, T = o.map(o => { if (!o) return null; for (const q in o) if (typeof o[q] === 'string' && o[q].startsWith('pc.')) { const v = NAMES[o[q].slice(3)]; if (v === undefined) throw new Error('paint.js: NAMES lacks ' + o[q]); o[q] = v; } if (Tex.log) Tex.log(o.name, o.levels[0], o.width, o.height); const t = Tex.sent(new pc.Texture(dev, o)); if (MASK[n]) Tex.part(t, MASK[n]); return t; }); got[k] = n === 'plants' ? T : T[0]; };
  const tell = k => { const w = wait.get(k); if (w) { wait.delete(k); w(); } }, fail = e => { if (e && e.preventDefault) e.preventDefault(); if (dead) return; dead = true; console.warn('the pictures are drawn on the page', e && e.message || ''); if (W) W.terminate(); W = null; for (const k of [...wait.keys()]) tell(k); };
  const hear = m => { Paint.ms[m.k] = m.ms; if (m.state) got[m.k] = m; else take(m.k, m.o); tell(m.k); }, flush = () => { if (pc.AppBase.getApplication()) while (early.length) hear(early.shift()); };
  // The row of random numbers from its start, as far as picture k. What has come from the worker is drawn once more for the sake of the row, but not kept
  function* row(k) { if (!at) { Tex.free(); Tex.state({ seed: 5, fields: {} }); } while (at < ROW.length) { const j = ROW[at++], q = id(j), have = q in got && !(got[q] && got[q].state); Tex.dry = have; const t = Tex[j[0]](...j.slice(1)); Tex.dry = false; if (!have) got[q] = t || null; yield; if (q === k) return; } }
  Paint.ready = function* (...a) {
    const k = id(a); if (!known.has(k)) return; flush();
    // Given up only after one and a half minutes of waiting (two tracks may count at once) without a word. Seconds in which the page itself was busy do not count: what came meanwhile has not been read yet
    while (!dead && !(k in got)) { if (quiet > 45) { fail({ message: 'no answer' }); break; } yield new Promise(r => { const t = setTimeout(() => { quiet++; r(); }, 2000); wait.set(k, () => { clearTimeout(t); r(); }); }); flush(); }
    if (!(k in got) || dead && got[k] && got[k].state) { if (!ROW.some(j => id(j) === k)) return; yield* row(k); }
    if (got[k] && got[k].state) { if (a[0] === 'art') return; Tex.state(got[k].state); got[k] = Tex[a[0]](...a.slice(1)); }
    return got[k];
  };
  Paint.start = () => { try { if (/[?&]page\b/.test(location.search) || typeof OffscreenCanvas !== 'function' || !new OffscreenCanvas(1, 1).getContext('2d')) return fail(); const u = URL.createObjectURL(new Blob([text()], { type: 'text/javascript' })); W = new Worker(u); setTimeout(() => URL.revokeObjectURL(u), 30000); W.onerror = fail; W.onmessageerror = fail; W.onmessage = e => { quiet = 0; if (dead || e.data.alive) return; early.push(e.data); flush(); }; } catch (e) { fail(e); } };
  Paint.start();
}
