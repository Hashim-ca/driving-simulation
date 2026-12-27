// The finished city as files (what for, and how it is packed: src/crate.js). A worker works it out here just as on a phone, with the same text (Builder.text), and every message it sends is
// written down. Letters are measured from the typefaces (scripts/measure.mjs). At the end everything is unpacked again and compared, number for number.
//
//   crate({ src, media, quiet })   -> { files: [{ name, data }], reports, ... }. About half a minute; kept in node_modules/.cache under a name made of all that goes into it
//   node scripts/crate.mjs         prints what it weighs
import { deflateRawSync, inflateRawSync, deflateSync } from 'node:zlib';
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, renameSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Worker } from 'node:worker_threads';
import vm from 'node:vm';
import v8 from 'node:v8';

const here = fileURLToPath(new URL('.', import.meta.url)), CACHE = join(here, '../node_modules/.cache/soma-drive');
const squeeze = b => deflateRawSync(b, { level: 9, memLevel: 9 });

// ---------- writing, the reverse of src/crate.js
const zig = v => (v << 1 ^ v >> 31) >>> 0, le = v => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); return b; };
const planes = (a, w) => { const n = a.length, b = Buffer.alloc(n * w); for (let k = 0; k < w; k++) for (let i = 0, p = k * n; i < n; i++) b[p + i] = a[i] >>> 8 * k; return b; };
const small = a => { let top = 0; const z = new Uint32Array(a.length); for (let i = 0; i < z.length; i++) top = Math.max(top, z[i] = zig(a[i])); const w = top > 0xffffff ? 4 : top > 65535 ? 3 : top > 255 ? 2 : top ? 1 : 0; return Buffer.concat([Buffer.from([w]), planes(z, w)]); };
const BACK = 24;
const lookback = (a, fresh) => { const far = Buffer.alloc(a.length), rest = []; for (let i = 0; i < a.length; i++) { let k = 1; const m = Math.min(BACK, i); while (k <= m && a[i - k] !== a[i]) k++; if (k <= m) far[i] = k; else rest.push(fresh(i)); } return [far, rest]; };
const seen = a => { const [far, rest] = lookback(a, i => a[i] - (i ? a[i - 1] : 0)); return Buffer.concat([far, le(rest.length), small(rest)]); };
const words = a => { const [far, rest] = lookback(a, i => a[i]); return Buffer.concat([far, le(rest.length), planes(rest, 4)]); };
const mapped = (t, X, Z) => {
  const n = t.length, hit = Buffer.alloc(n), off = [], fresh = [], maps = [];
  for (let i = 0; i < n; i++) {
    let b = -1, e = 1e9; maps.forEach((m, k) => { const d = t[i] - Math.round(m[0] + m[1] * (X[i] - m[3]) + m[2] * (Z[i] - m[4])); if (Math.abs(d) < Math.abs(e)) { e = d; b = k; } });
    if (Math.abs(e) <= 9) { hit[i] = b + 1; off.push(e); const [m] = maps.splice(b, 1); maps.unshift(m); continue; }
    fresh.push(t[i] - (i ? t[i - 1] : 0)); if (i < 2) continue; const x1 = X[i - 1] - X[i], z1 = Z[i - 1] - Z[i], x2 = X[i - 2] - X[i], z2 = Z[i - 2] - Z[i], d = x1 * z2 - x2 * z1; if (Math.abs(d) < 84000) continue;
    const p = t[i - 1] - t[i], q = t[i - 2] - t[i]; maps.unshift([t[i], (p * z2 - q * z1) / d, (q * x1 - p * x2) / d, X[i], Z[i]]); if (maps.length > 12) maps.pop();
  }
  return Buffer.concat([hit, le(off.length), small(off), le(fresh.length), small(fresh)]);
};
const PLACE = 2048, FORMS = { bare: 5, buf: 7, ground: 10, wear: 8 }, best = L => L.map(b => [squeeze(b).length, b]).sort((a, b) => a[0] - b[0])[0][1];
function mesh(m, lie) {
  const { key, q, keep } = m.o, n = q.n, c = q.c, W = FORMS[key], u8 = new Uint8Array(q.data.buffer || q.data, q.data.byteOffset || 0, q.data.byteLength), u = new Int32Array(u8.slice().buffer), f = new Float32Array(u.buffer), s = new Int16Array(u.buffer);
  if (u.length !== n * W) throw new Error(`crate.mjs: a mesh of another form (${key}, ${u.length / n})`);
  const col = (w, f) => Int32Array.from({ length: n }, (_, i) => f(i * W + w)), place = w => col(w, o => Math.round(f[o] * PLACE)), X = place(0), Y = place(1), Z = place(2), road = key === 'ground' || key === 'wear';
  const spot = w => { // the smallest grid on which all of these numbers lie; if there is none, the numbers as they are
    const K = [1, 16, 4096, 32768].find(K => { for (let i = 0, o = w; i < n; i++, o += W) if (f[o] * K % 1 || Math.abs(f[o] * K) > 5e8 || Object.is(f[o], -0)) return false; return true; }); if (!K) return Buffer.concat([Buffer.from([2]), words(col(w, o => u[o]))]);
    const t = col(w, o => f[o] * K), L = [Buffer.concat([Buffer.from([0]), le(K), seen(t)])]; if (road) L.push(Buffer.concat([Buffer.from([1]), le(K), mapped(t, X, Z)])); return best(L);
  };
  const out = [seen(X), seen(road ? Y.map((y, i) => y - Math.round(lie.height(X[i] / PLACE, Z[i] / PLACE) * PLACE)) : Y), seen(Z), words(col(3, o => u[o]))];
  if (key === 'buf') out.push(spot(4), spot(5), words(col(6, o => u[o]))); else if (key === 'bare') out.push(words(col(4, o => u[o]))); else for (let w = 4; w < 8; w++) out.push(spot(w));
  if (key === 'ground') for (let j = 0; j < 3; j++) out.push(small(Int32Array.from({ length: n }, (_, i) => s[i * 20 + 16 + j] - Math.round(lie.slope(X[i] / PLACE, Z[i] / PLACE)[j] * 32767))));
  let high = 0; out.push(small(Int32Array.from(q.i, v => { const d = high - v; if (!d) high++; return d; })));
  const J = Buffer.from(JSON.stringify({ key, n, c, keep, id: m.ship })); return Buffer.concat([le(J.length), J, ...out]);
}
const TYPES = [Int8Array, Uint8Array, Uint8ClampedArray, Int16Array, Uint16Array, Int32Array, Uint32Array, Float32Array, Float64Array];
function value(v) {
  const strings = [], where = new Map(), ops = [], ints = [], dbl = [], raw = [], long = [], met = new Map(); const str = s => { let i = where.get(s); if (i === undefined) { where.set(s, i = strings.length); strings.push(s); } return i; }, whole = v => Number.isInteger(v) && Math.abs(v) < 1e9 && !Object.is(v, -0);
  const put = n => { if (!whole(n)) throw new Error('crate.mjs: ' + n); ints.push(n); };
  const list = a => { // numbers on a grid of tens, hundreds or powers of two, as differences from the one before, or from the last of the same kind (x, z, x, z...)
    const n = a.length, K = n ? [1, 10, 100, 1000, 1024, 2048, 4096, 32768].find(K => { for (let i = 0; i < n; i++) { const q = Math.round(a[i] * K); if (Math.abs(q) > 5e8 || !Object.is(q / K, a[i]) || Object.is(q, -0)) return false; } return true; }) : 1;
    if (!K) { ops.push(0); put(n); for (let i = 0; i < n; i++) dbl.push(a[i]); return; }
    if (n >= 256) { // in lanes, each the way that suits it best
      const t = Int32Array.from(a, v => Math.round(v * K)), ways = m => { const L = [Buffer.concat([Buffer.from([0]), small(m.map((v, i) => v - (i ? m[i - 1] : 0)))]), Buffer.concat([Buffer.from([1]), seen(m)])]; let high = 0; if (m.every(v => { if (v < 0 || v > high) return false; if (v === high) high++; return true; })) { high = 0; L.push(Buffer.concat([Buffer.from([2]), small(m.map(v => { const d = high - v; if (!d) high++; return d; }))])); } return best(L); };
      let low = Infinity, lanes = 1, out; for (const s of [1, 2, 3, 4, 6, 8, 9]) { const L = Array.from({ length: s }, (_, c) => ways(Int32Array.from({ length: Math.ceil((n - c) / s) }, (_, i) => t[c + i * s]))), z = squeeze(Buffer.concat(L)).length; if (z < low * .99) { low = z; lanes = s; out = L; } }
      ops.push(2); put(n); put(K); put(lanes); long.push(...out); return;
    }
    const t = Array.from(a, v => Math.round(v * K)), cost = s => { let c = 0; for (let i = 0; i < n; i++) c += Math.log2(1 + Math.abs(t[i] - (i >= s ? t[i - s] : 0))); return c; }; let step = n + 1, low = cost(step); for (const s of [1, 2, 3, 4, 5, 6, 7, 8, 9]) if (s < n) { const c = cost(s); if (c < low * .98) { low = c; step = s; } }
    ops.push(1); put(n); put(K); put(step); for (let i = 0; i < n; i++) put(t[i] - (i >= step ? t[i - step] : 0));
  };
  const numbers = a => a.length > 3 && Object.keys(a).length === a.length && a.every(v => typeof v === 'number' && v === v && Math.abs(v) < Infinity);
  const alike = a => { // a list of eight or more things with the same names, or of lists with the same length; none of them met before
    if (a.length < 8) return null; const f = a[0], row = Array.isArray(f), keys = row ? null : f && Object.getPrototypeOf(f) === Object.prototype ? Object.keys(f).join('\n') : ''; if (!row && !keys || row && !f.length) return null; const once = new Set();
    for (const e of a) { if (!e || typeof e !== 'object' || met.has(e) || once.has(e)) return null; once.add(e); if (row ? !Array.isArray(e) || e.length !== f.length || Object.keys(e).length !== e.length : Object.getPrototypeOf(e) !== Object.prototype || Object.keys(e).join('\n') !== keys) return null; } return row ? { w: f.length } : { w: Object.keys(f).length, names: Object.keys(f) };
  };
  const go = v => {
    if (v === undefined) return ops.push(0); if (v === null) return ops.push(1); if (v === true) return ops.push(2); if (v === false) return ops.push(3);
    if (typeof v === 'number') { if (whole(v)) { ops.push(4); ints.push(v); } else { ops.push(5); dbl.push(v); } return; } if (typeof v === 'string') { ops.push(6); return put(str(v)); }
    if (typeof v !== 'object') throw new Error('crate.mjs: cannot pack ' + typeof v); if (met.has(v)) { ops.push(7); return put(met.get(v)); } met.set(v, met.size);
    if (ArrayBuffer.isView(v)) {
      const T = TYPES.indexOf(v.constructor); if (T < 0) throw new Error('crate.mjs: ' + v.constructor.name);
      if (T < 3 && v.length < 256) { ops.push(14, T); put(v.length); raw.push(Buffer.from(v.buffer, v.byteOffset, v.byteLength)); return; } if (T === 7) { if (![1, 1024, 2048, 4096, 32768].some(K => v.every(x => whole(Math.round(x * K)) && Object.is(Math.round(x * K) / K, x)))) { ops.push(14, T); put(v.byteLength); raw.push(Buffer.from(v.slice().buffer)); return; } }
      ops.push(13, T); return list(v);
    }
    if (Array.isArray(v)) {
      const more = Object.keys(v).slice(-20).filter(k => !/^\d+$/.test(k)); if (more.length) { ops.push(17); put(v.length); put(more.length); for (let i = 0; i < v.length; i++) if (i in v) go(v[i]); else ops.push(16); for (const k of more) { put(str(k)); go(v[k]); } return; } // a list that has names too
      if (Object.keys(v).length < v.length) { ops.push(8); put(v.length); for (let i = 0; i < v.length; i++) if (i in v) go(v[i]); else ops.push(16); return; } // with holes
      if (numbers(v)) { ops.push(12); return list(v); }
      const A = alike(v); if (A) { ops.push(15); put(v.length); put(A.w); ops.push(A.names ? 0 : 1); if (A.names) A.names.forEach(k => put(str(k))); for (const e of v) met.set(e, met.size); for (let c = 0; c < A.w; c++) { const col = v.map(e => e[A.names ? A.names[c] : c]), n = numbers(col); ops.push(n ? 1 : 0); if (n) list(col); else col.forEach(go); } return; }
      ops.push(8); put(v.length); for (let i = 0; i < v.length; i++) go(v[i]); return;
    }
    if (v instanceof Map) { ops.push(10); put(v.size); for (const [a, b] of v) { go(a); go(b); } return; } if (v instanceof Set) { ops.push(11); put(v.size); for (const a of v) go(a); return; }
    if (Object.getPrototypeOf(v) !== Object.prototype) throw new Error('crate.mjs: cannot pack a ' + v.constructor.name); const K = Object.keys(v); ops.push(9); put(K.length); for (const k of K) { put(str(k)); go(v[k]); }
  };
  go(v); const S = Buffer.from(JSON.stringify(strings)), D = Buffer.alloc(dbl.length * 8), one = Buffer.alloc(8); dbl.forEach((x, i) => { one.writeDoubleLE(x); for (let j = 0; j < 8; j++) D[j * dbl.length + i] = one[j]; });
  const R = Buffer.concat(raw), G = Buffer.concat(long); return Buffer.concat([le(S.length), S, le(ops.length), Buffer.from(ops), le(ints.length), small(ints), le(D.length), D, le(R.length), R, le(G.length), G]);
}
const crc = b => { let c = -1; for (const v of b) { c ^= v; for (let k = 0; k < 8; k++) c = c >>> 1 ^ (c & 1 ? 0xedb88320 : 0); } return ~c >>> 0; }, big = v => { const b = Buffer.alloc(4); b.writeUInt32BE(v >>> 0); return b; };
const chunk = (type, data) => { const t = Buffer.concat([Buffer.from(type), data]); return Buffer.concat([big(data.length), t, big(crc(t))]); };
const wrap = L => Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', Buffer.from([0, 0, 0, 1, 0, 0, 0, 1, 8, 0, 0, 0, 0])), chunk('ciTy', Buffer.concat([...L, Buffer.alloc(9)])), chunk('IDAT', deflateSync(Buffer.from([0, 0]))), chunk('IEND', Buffer.alloc(0))]); // a picture of one point, as the models (pack.mjs)

// ---------- the city's worker, here
export const SCRIPTS = src => { const t = readFileSync(join(src, 'builder.js'), 'utf8').match(/Builder\.scripts = '([^']+)'/); if (!t) throw new Error('crate.mjs: builder.js names no scripts'); return t[1].split(' '); };
// a page that has just enough for builder.js, keep.js, trains.js and sky.js to be read
function page(src) {
  const f = function () { }, stub = new Proxy(f, { get: (t, k) => k === Symbol.toPrimitive ? () => 0 : k === Symbol.iterator ? function* () { } : k === 'length' ? 0 : k === 'then' ? undefined : stub, apply: () => stub, construct: () => stub, set: () => true, has: () => true });
  const W = { console: { log() { }, warn() { }, error() { } }, document: stub, pc: stub, Tex: stub, Light: stub, Look: stub, Fade: stub, OwnShade: stub, Shade: stub, localStorage: stub, addEventListener() { }, location: { search: '' }, navigator: { hardwareConcurrency: 2, userAgent: 'node' }, matchMedia: () => stub, performance, URLSearchParams, URL, TextDecoder, setTimeout, clearTimeout, Blob }; W.window = W.self = W; vm.createContext(W); return { W, run: n => vm.runInContext(readFileSync(join(src, n + '.js'), 'utf8') + `\n;try { globalThis.${n[0].toUpperCase() + n.slice(1)} ??= ${n[0].toUpperCase() + n.slice(1)}; } catch { }`, W, { filename: n + '.js' }) };
}
// the messages of the worker. files: it gets the finished city, cut: but only the first part (both for tests/crate.js)
export async function record(src, media, { seed = SEED, files = null, cut = false } = {}) {
  const P = page(src); for (const n of ['reports', 'reports_list', 'keep', 'crate', 'water', 'city', 'builder', 'sky', 'trains']) P.run(n);
  const code = P.W.Builder.text(SCRIPTS(src).map(n => readFileSync(join(src, n + '.js'), 'utf8')), 'file:///', P.W.Keep.text, P.W.Crate.text);
  const d = JSON.parse(readFileSync(join(src, 'city.json'), 'utf8')), here_ = vm.runInContext('v => JSON.parse(v)', P.W)(JSON.stringify(d)); here_.reports = P.W.Reports.known(); P.W.Trains.prep(here_); const map = v8.deserialize(v8.serialize(JSON.parse(JSON.stringify(here_)))), reports = P.W.Reports.mark(here_.reports), sun = Array.from(P.W.Sky.sunDir); if (sun.length !== 3 || !sun.every(Number.isFinite)) throw new Error('crate.mjs: no sun');
  const boot = `const { parentPort: p, workerData: w } = require('worker_threads'); globalThis.self = globalThis; globalThis.postMessage = (m, t) => p.postMessage(m, t); console.warn = () => { };
    const early = []; p.on('message', m => early.push(m)); globalThis.fonts = { add() { } }; globalThis.FontFace = class { constructor() { this.status = 'loaded'; } async load() { return this; } };
    import(w.measure).then(({ measurer }) => { const make = measurer(w.media); globalThis.OffscreenCanvas = class { getContext() { return make(); } }; p.removeAllListeners('message'); Object.defineProperty(globalThis, 'onmessage', { set: f => { p.on('message', data => f({ data })); for (const data of early) f({ data }); } }); require('vm').runInThisContext(w.code, { filename: 'city-worker.js' }); }).catch(e => p.postMessage({ fail: String(e && e.stack || e) }));`;
  const w = new Worker(boot, { eval: true, workerData: { code, media, measure: new URL('./measure.mjs', import.meta.url).href }, resourceLimits: { maxOldGenerationSizeMb: 3000 } }), L = [];
  await new Promise((yes, no) => { w.on('error', no); w.on('message', m => { if (m.fail) return no(new Error(m.fail)); if (m.why && !cut) return no(new Error(m.why)); if (m.alive || m.share !== undefined) return; if (m.ship) w.postMessage({ took: m.size }); L.push(m); if (m.again) no(new Error(m.again)); if (files ? m.end : m.over) yes(); }); w.postMessage({ d: map, seed, chance: .5, sun, search: '', two: false, crate: files ? 1 : 0 });
    if (files) for (const p of [...files.slice(0, cut ? 1 : 9).map(f => new Uint8Array(f.data)), cut ? 0 : null]) w.postMessage(p === 0 ? { piece: 0, bad: 'cut off' } : { piece: p }); }); await w.terminate();
  return { L, map, reports, page: P };
}
const START = [668, 52]; // where a drive begins (main.js)
// What has to be there when the drive begins: all that reaches to within NEAR metres of it, and what is seen from it or from the first 300 m of the way, though it is farther off: centres of such meshes,
// measured with tests/sight.py, which also says when the list is out of date. The rest comes in a second file while one drives (Seen.place in main.js); until then an empty mesh keeps its place
const NEAR = 60, SIGHT = [[480, 92], [855, -194], [151, 22], [91, -45], [49, -143], [281, 260], [-19, 154], [-2, 42], [-88, 208]], LEAST = 2e5; // LEAST: what is smaller than that comes along anyway
export const SEED = 3; // how the billboards are dealt in the crate; a phone deals them anew (Ads.again)

export const same = (a, b, at = '', met = new Map()) => { // the first difference, or nothing. What is one thing twice in a must be one thing twice in b
  if (Object.is(a, b)) return ''; if (typeof a !== typeof b || !a || !b || typeof a !== 'object') return `${at}: ${String(a).slice(0, 40)} | ${String(b).slice(0, 40)}`;
  if (met.has(a)) return met.get(a) === b ? '' : at + ': two things instead of one'; met.set(a, b);
  if (a instanceof ArrayBuffer) return b instanceof ArrayBuffer && Buffer.from(a).equals(Buffer.from(b)) ? '' : at + ': other bytes';
  if (ArrayBuffer.isView(a) || ArrayBuffer.isView(b)) { if (!ArrayBuffer.isView(a) || !ArrayBuffer.isView(b)) return at + ': another kind of list'; const A = Buffer.from(a.buffer, a.byteOffset, a.byteLength), B = Buffer.from(b.buffer, b.byteOffset, b.byteLength); return A.equals(B) ? '' : `${at}: other bytes (${a.constructor.name} ${A.length}, ${b.constructor.name} ${B.length})`; }
  if (a instanceof Map) { if (!(b instanceof Map) || a.size !== b.size) return at + ': another map'; const B = [...b]; let i = 0; for (const e of a) { const d = same(e, B[i], `${at}<${i++}>`, met); if (d) return d; } return ''; } if (a instanceof Set) return same([...a], [...b], at + '{}', met);
  const K = Object.keys(a), M = Object.keys(b); if (K.length !== M.length || Array.isArray(a) !== Array.isArray(b) || a.length !== b.length) return `${at}: other names ${K.filter(k => !M.includes(k)).slice(0, 5)} | ${M.filter(k => !K.includes(k)).slice(0, 5)}`; for (const k of K) { const d = same(a[k], b[k], at + '.' + k, met); if (d) return d; } return '';
};

export async function crate({ src = join(here, '../src'), media = join(here, '../media/fonts'), quiet = false, make = true } = {}) {
  const H = createHash('sha1'); for (const f of [...new Set([...SCRIPTS(src), 'keep', 'crate', 'builder', 'sky', 'trains', 'reports_list'])]) H.update(readFileSync(join(src, f + '.js'))); H.update(readFileSync(join(src, 'city.json'))); for (const f of ['crate.mjs', 'measure.mjs']) H.update(readFileSync(join(here, f))); for (const f of readdirSync(media).filter(f => f.endsWith('.woff2'))) H.update(readFileSync(join(media, f)));
  const file = join(CACHE, 'city-' + H.digest('hex') + '.bin'); if (existsSync(file)) return v8.deserialize(readFileSync(file)); if (!make) return null;
  const say = quiet ? () => { } : s => console.log(s), t0 = Date.now(); say('Working out the city, once for everybody (about half a minute) ...'); const { L, map, reports, page: P } = await record(src, media), t1 = Date.now();
  // the ground first, it says how high everything lies
  { // the ground first, it says how high everything lies; then all lists; then the meshes the drive waits for, nearest to the start first; then the word that this is all of it, and what nobody waits for
    const end = L.findIndex(m => m.done), head = L.slice(0, end), far = m => { const b = m.o.box, x = Math.max(b[0] - START[0], 0, START[0] - b[3]), z = Math.max(b[2] - START[1], 0, START[1] - b[5]); return Math.hypot(x, z); };
    const rank = m => m.ship ? 2 : m.name === 'Ground' ? 0 : 1; L.splice(0, end, ...head.map((m, i) => [rank(m), m.ship ? far(m) : 0, i, m]).sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]).map(q => q[3]));
    // two parts: `rest` holds the meshes the drive does not wait for, `later` is what is said about them in the first
    const sheet = L.find(m => m.name === 'Ads').v.bufR.ship, wait = m => m.ship && m.ship !== sheet && !m.o.keep && m.size > LEAST && far(m) > NEAR && !SIGHT.some(([x, z]) => Math.abs((m.o.box[0] + m.o.box[3]) / 2 - x) < 4 && Math.abs((m.o.box[2] + m.o.box[5]) / 2 - z) < 4);
    const rest = L.filter(wait).sort((a, b) => far(a) - far(b)), first = L.filter(m => !wait(m)); first.splice(first.findIndex(m => m.ship), 0, { name: 'later', n: 0, v: rest.map(m => ({ id: m.ship, key: m.o.key, box: m.o.box, size: m.o.q.data.byteLength / m.o.q.n })) }); L.splice(0, L.length, ...first, ...rest, { end: 1 });
  }
  const G = page(src); for (const n of ['water', 'reports', 'city', 'ground']) G.run(n); const land = state => { G.W.City.lay(vm.runInContext('v => JSON.parse(v)', G.W)(JSON.stringify(map))); return G.W.Ground.lie(state); };
  G.run('crate'); globalThis.City = G.W.City; const lie = land(L[0].v), blocks = L.map(m => { const raw = m.ship ? mesh(m, lie) : value(m), z = squeeze(raw); return { m, kind: m.ship ? 2 : 1, raw, z, block: Buffer.concat([le(z.length), le(raw.length), Buffer.from([m.ship ? 2 : 1]), z]) }; });
  const cut = blocks.findIndex(b => b.m.over) + 1, files = [['city', blocks.slice(0, cut)], ['city_rest', blocks.slice(cut)]].map(([name, L]) => ({ name, data: wrap(L.map(b => b.block)) }));
  // the proof: unpacked by the phone's own code
  const { Crate } = new Function('window', readFileSync(join(src, 'crate.js'), 'utf8') + '; return { Crate };')(undefined); { let sent = 0; const data = new Uint8Array(Buffer.concat(files.map(f => f.data))), box = Crate.open(async () => sent >= data.length ? null : data.subarray(sent, sent += 65536), land); for (const [i, b] of blocks.entries()) { const got = await box.next(), d = same(b.m, got, b.m.name || 'mesh ' + b.m.ship); if (d) throw new Error(`crate.mjs: message ${i} does not come back as it was: ${d}`); } if (await box.next()) throw new Error('crate.mjs: more comes out than went in'); }
  const out = { files, reports, weigh: blocks.map(({ m, z, raw }) => [m.ship ? 'mesh ' + m.o.key : m.name || Object.keys(m)[0], m.n || 0, z.length, m.ship ? m.size : raw.length]) }; say(`City: ${files.map(f => (f.data.length / 1e6).toFixed(2)).join(' + ')} MB, worked out in ${((t1 - t0) / 1000).toFixed(0)} s, packed and checked in ${((Date.now() - t1) / 1000).toFixed(0)} s`);
  mkdirSync(CACHE, { recursive: true }); writeFileSync(file + '.' + process.pid, v8.serialize(out)); renameSync(file + '.' + process.pid, file); return out;
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) { const o = await crate(), g = {}; for (const [n, k, z, r] of o.weigh) { const e = g[n] = g[n] || [0, 0, 0]; e[0]++; e[1] += z; e[2] += r; } for (const [n, e] of Object.entries(g).sort((a, b) => b[1][1] - a[1][1])) if (e[1] > 1000) console.log(n.padEnd(14), String(e[0]).padStart(4), (e[1] / 1e6).toFixed(3).padStart(8), 'MB of', (e[2] / 1e6).toFixed(2)); }
