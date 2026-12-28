// Load: the big files on their way from the line into the game.
//
//   await Load.json(name)          map.json: city.json read, parsed and put back together
//   (await Load.light).pop()       the baked light as unpack.js gives it, or undefined (light.js). Whoever comes first takes it along: a promise would hold its ten megabytes for good
//   Load.hire()                    starts the worker that unpacks models, so that it stands ready when the first bytes are there
//   Load.models(give)              give(name, glb) for each model as soon as it is unpacked, one after the other; what give returns is waited for. Gives back a promise for each bundle
//                                  (cars, cabin, people, rest): all of it has been given and taken
//   await Load.model(name)         one of them on its own, for whoever comes late
//   Load.choose(reports)           once the map is here (reports: Reports.mark): is the finished city worth its bytes on this phone and this line? Then its download begins. Load.guess: what was reckoned
//   Load.city(d, faces)            the finished city, if it is on its way and fits: a reader of its pieces, for builder.js. Null: the workers build it. Load.why says why
//   Load.tell = share => {}        how much has come in, 0 to 1. Load.over: a promise, the line is free
//
// The downloads themselves begin at the top of index.html (EARLY), before the engine and the scripts have even been read. There the pieces wait until this file is there
// and hands them on, without a copy, to a worker. It unpacks on another processor core and never is more than two models ahead of the page: that keeps memory low. If a
// worker is not to be had, the page does it, model by model. A download that breaks off is started again, three times at most.
const Load = { tell: () => { } }; if (typeof window !== 'undefined') window.Load = Load;
{
  const wait = ms => new Promise(r => setTimeout(r, ms)), AHEAD = 2, E = () => window.EARLY;
  // the file as it was begun at the top of the page; the second time, or if that went wrong, from the start
  const box = (f, again) => { const b = E().files[f]; if (b && !again && !b.taken) { b.taken = true; return b; } const n = E().open(f, /\.json$/.test(f), b ? b.size : 0); n.taken = true; return n; };
  const tries = async go => { for (let n = 0; ; n++) try { return await go(n); } catch (e) { if (n > 2) throw e; await wait(500 << n); } };
  // the reverse of apart() in scripts/pack.mjs: ['~', ten, lag, ...differences] and ['#', column, column...]
  Load.whole = v => { const W = Load.whole; if (Array.isArray(v)) {
    if (v[0] === '~') { const t = v[1], g = v[2], n = v.length - 3, o = new Array(n); for (let i = 0; i < n; i++) o[i] = g && i >= g ? v[i + 3] + o[i - g] : v[i + 3]; if (t > 1) for (let i = 0; i < n; i++) o[i] /= t; return o; }
    if (v[0] === '#') { const c = []; for (let j = 1; j < v.length; j++) c.push(W(v[j])); const o = new Array(c[0].length); for (let i = 0; i < o.length; i++) { const r = o[i] = new Array(c.length); for (let j = 0; j < c.length; j++) r[j] = c[j][i]; } return o; }
    for (let i = 0; i < v.length; i++) if (v[i] && typeof v[i] === 'object') v[i] = W(v[i]); } else if (v) for (const k in v) if (v[k] && typeof v[k] === 'object') v[k] = W(v[k]); return v; };
  let lit; Load.light = new Promise(r => lit = r);
  Load.json = f => tries(async n => { const b = box(f, n); await b.over; if (b.bad) throw b.bad; const v = Load.whole(b.value); b.value = null; return v; });
  Load.over = Promise.resolve(); if (typeof window !== 'undefined' && window.EARLY) { E().tell = () => Load.tell(Math.min(1, E().got / E().all)); Load.over = Promise.all(Object.values(E().files).map(b => b.over)); }
  // the pieces of a file, one after the other, as they come in: what a stream's reader does
  const pieces = b => ({ read: async () => { while (!b.parts.length && !b.done) await new Promise(r => b.wake = r); if (b.bad) throw b.bad; return b.parts.length ? { done: false, value: b.parts.shift() } : { done: true }; } });

  // Is the finished city worth its bytes? Only if the drive begins at least WIN sooner with it than if the phone builds. How fast the phone is, a small job tells that is like the building itself:
  // points by squares, distances, sorting. Ten times, the first three to get going, the others timed as one, because Safari's clock has whole milliseconds: 30 ms in all on a fast phone. Building takes BUILD
  // times as long as one, unpacking UNPACK of that (data/out_start.md has the numbers). How fast the line is, everything tells that came until now. Until this is said nothing of the finished
  // city is sent for: who builds, pays nothing. ?packed takes it in any case
  const BUILD = 1400, UNPACK = .15, WIN = 2000;
  const job = () => { let s = 7, sum = 0, t = 0; for (let k = 0; k < 10; k++) { if (k === 3) t = performance.now(); const m = new Map(), L = []; for (let i = 0; i < 12000; i++) { s = s * 48271 % 2147483647; const x = s / 2147483647 * 900, z = s % 450, q = Math.floor(x / 8) * 4096 + Math.floor(z / 8), l = m.get(q); if (l) { for (let j = 0; j < l.length; j += 2) if (Math.hypot(l[j] - x, l[j + 1] - z) < 3) sum++; l.push(x, z); } else { m.set(q, [x, z]); L.push([q, x, z]); } } L.sort((a, b) => a[0] - b[0]); sum += L.length; } Load.sum = sum; return (performance.now() - t) / 7; };
  Load.why = 'not asked'; Load.choose = reports => {
    const e = E(), L = e && e.city; if (!L) { Load.why = 'not to be had'; return false; } if (window.Keep && Keep.has(reports)) { Load.why = 'on the shelf'; e.city = null; return false; } const work = job() * BUILD, rate = e.rate || 1e9, rest = (e.all - e.got) / rate, build = Math.max(rest, work), pack = Math.max(rest + L[0][1] / rate, work * UNPACK) + work * UNPACK / 4;
    Load.speed = e.rate * 8e-3; /* Mbit/s */ Load.guess = { work: Math.round(work), build: Math.round(build), pack: Math.round(pack) }; if (!/[?&]packed\b/.test(location.search) && pack + WIN > build) { Load.why = 'building is as good'; e.city = null; return false; }
    Load.why = ''; e.all += L[0][1]; e.files[L[0][0]] = e.open(L[0][0], false, L[0][1]); return true;
  };
  // then the reader for it, if it fits: not if the letters are other ones, not if the reports are newer than those it was made with
  Load.city = (d, faces) => {
    const L = E() && E().city, no = why => { Load.why = why; if (L) { const b = E().files[L[0][0]]; E().all -= Math.max(0, b.size - b.had); b.left = true; if (b.cut) b.cut.abort(); b.parts.length = 0; } return null; };
    if (!L) return null; if (faces.split(',').some(s => s !== 'loaded')) return no('other letters'); if (window.Reports && Reports.mark(d.reports) !== CRATE.reports) return no('newer reports');
    try { new DecompressionStream('deflate-raw'); } catch { return no('cannot unpack'); }
    // all files as one stream. If one breaks off, it is fetched again and what was handed on already is skipped
    let at = 0, rd = null, given = 0, tries_ = 0;
    return { read: async () => { for (; at < L.length;) { const f = L[at][0]; if (at && !rd) await Load.over; /* the second part gives way to all that the drive waits for */ try {
      if (!rd) { rd = pieces(box(f, tries_)); let skip = given; while (skip) { const r = await rd.read(); if (r.done) throw new Error('shorter than before'); if (r.value.length > skip) { r.value = r.value.slice(skip); skip = 0; given += r.value.length; return r.value; } skip -= r.value.length; } }
      const r = await rd.read(); if (r.done) { at++; rd = null; given = tries_ = 0; continue; } given += r.value.length; return r.value;
    } catch (err) { if (++tries_ > 3) throw err; rd = null; await wait(500 << tries_); } } return null; } };
  };

  const work = AHEAD => { // the worker, with the code of unpack.js in front
    const J = {}, rest = []; let out = 0;
    const give = k => async (name, glb) => { while (out >= AHEAD) await new Promise(r => rest.push(r)); out++; postMessage({ k, name, glb }, [glb]); };
    onmessage = ({ data: d }) => {
      if (d.next) { out--; if (rest.length) rest.shift()(); return; }
      const j = J[d.k] = J[d.k] || { q: [] }; if (d.piece) j.q.push(d.piece); if (d.end) j.end = true; if (j.wake) { j.wake(); j.wake = null; } if (j.on) return; j.on = true;
      const read = async () => { while (!j.q.length && !j.end) await new Promise(r => j.wake = r); return j.q.length ? { done: false, value: j.q.shift() } : { done: true }; };
      Unpack.pack({ getReader: () => ({ read }) }, give(d.k)).then(() => postMessage({ k: d.k, ok: true }), e => postMessage({ k: d.k, bad: String(e && e.message || e) }));
    }; postMessage({ ready: true });
  };
  let man = null; // the worker: {w, ready, jobs}; false: not to be had
  Load.hire = () => { if (man !== null) return; try {
    const url = URL.createObjectURL(new Blob([`const Unpack = (${unpacker})(); (${work})(${AHEAD});`], { type: 'text/javascript' })), w = new Worker(url), jobs = new Map(); let up; man = { w, jobs, ready: Promise.race([new Promise(r => up = r), wait(4000)]) };
    w.onerror = e => { if (e.preventDefault) e.preventDefault(); man = false; up(false); w.terminate(); for (const j of jobs.values()) j.no(new Error('the unpacking worker stopped')); };
    w.onmessage = ({ data: d }) => { if (d.ready) { URL.revokeObjectURL(url); return up(true); } const j = jobs.get(d.k); if (!j) return; if (d.name) return j.give(d.name, d.glb).catch(j.no).then(() => w.postMessage({ next: true })); jobs.delete(d.k); d.ok ? j.ok() : j.no(new Error(d.bad)); };
  } catch { man = false; } };
  let count = 0; const unpack = async (b, give) => {
    const rd = pieces(b), m = man; if (!m || !await m.ready || !man) return Unpack.pack({ getReader: () => rd }, give);
    const k = ++count; await new Promise((ok, no) => { m.jobs.set(k, { ok, no, give }); (async () => { for (; ;) { const r = await rd.read(); if (r.done) break; m.w.postMessage({ k, piece: r.value }, [r.value.buffer]); } m.w.postMessage({ k, end: true }); })().catch(e => { m.jobs.delete(k); no(e); }); });
  };
  Load.models = give => {
    Load.hire(); const got = new Set(); let turn = Promise.resolve(); // one model at a time, whichever file it is from
    const mine = (name, glb) => { const p = turn.then(async () => { if (got.has(name)) return; await (name === 'light' ? lit([glb]) : give(name, glb)); got.add(name); }); turn = p.catch(() => { }); return p; };
    // cars_sedan, cars_van... together are 'cars'. No more than three are taken apart at the same time, in their order: each needs fifteen megabytes for it
    const kinds = {}, line = []; let busy = 0; const seat = () => busy < 3 ? (busy++, null) : new Promise(r => line.push(r)), leave = () => { if (line.length) line.shift()(); else busy--; };
    const one = p => tries(async n => { await seat(); try { await unpack(box(p.f, n), mine); } finally { leave(); } await turn; /* the worker is done up to two models before the page is */ const miss = p.m.find(n => !got.has(n)); if (miss) throw new Error('no model ' + miss); }).catch(e => { if (p.m[0] === 'light') return lit([]); if (p.m[0] !== 'cabin') throw e; return give('cabin', null); }); // without the cabin the game still runs
    for (const p of PACKS) if (!p.late) { const k = p.f.match(/([a-z]+)\w*\.\w+\.\w+$/)[1]; (kinds[k] = kinds[k] || []).push(one(p)); }
    const all = {}; for (const k in kinds) (all[k] = Promise.all(kinds[k])).catch(() => { }); Promise.allSettled(Object.values(all)).then(() => { if (man) { man.w.terminate(); man = null; } }); return all;
  };
  Load.model = name => tries(async () => { let v = null; const p = PACKS.find(p => p.m.includes(name)), had = man; if (!had) Load.hire(); /* a worker for this one: somebody is driving */ try { await unpack(box(p.f, true), async (n, glb) => { if (n === name) v = glb; }); } finally { if (!had && man && !man.jobs.size) { man.w.terminate(); man = null; } } if (!v) throw new Error('no model ' + name); return v; });
}
