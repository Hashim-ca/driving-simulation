// Crate: the finished city as it travels. scripts/crate.mjs lets the city's worker (builder.js) work it out once, writes down every message it sends and packs them; a phone only unpacks them.
//
//   Crate.text                   the code of `uncrate`, for the text of a worker
//   uncrate(read, land)          in a worker: read() gives the next piece of the files as they come (a Uint8Array, null at the end), land(state) the ground's heights and slopes (Ground.lie).
//                                Gives back an object: await next() is the next message, null after the last
//
// A message is a mesh or a value. Both come apart into columns, one kind of number after the other, and each column is plain DEFLATE, which every browser undoes by itself.
//   a mesh   Nearly every number of a point was already there a few points before (walls are boxes): so it says how many points back, and only what is new is written, as a difference.
//            The ground's height and slope follow from the map, its places on the road from a flat map through earlier points. Boxes and squares are worked out again.
//   a value  lists of numbers as typed columns, lists of things that are all made alike column by column, a thing that turns up twice as a reference: it is one thing afterwards too
// What comes out is what went in, to the last bit; scripts/crate.mjs unpacks everything again and stops if a number differs.
const Crate = {}; if (typeof window !== 'undefined') window.Crate = Crate;
{
  function uncrate(read, land) {
    const back = v => v >>> 1 ^ -(v & 1), TYPES = [Int8Array, Uint8Array, Uint8ClampedArray, Int16Array, Uint16Array, Int32Array, Uint32Array, Float32Array, Float64Array];
    let lie = null;

    // ---------- pieces of a block: b its bytes, at where we are
    const reader = b => {
      let at = 0;
      const u32 = () => { const v = (b[at] | b[at + 1] << 8 | b[at + 2] << 16 | b[at + 3] << 24) >>> 0; at += 4; return v; };
      const bytes = n => { at += n; return b.subarray(at - n, at); };
      // n whole numbers of w bytes: all low bytes first, then the next ones
      const planes = (n, w) => { const o = new Int32Array(n), p = at; at += n * w; if (w > 0) for (let i = 0; i < n; i++) o[i] = b[p + i]; for (let k = 1; k < w; k++) for (let i = 0, q = p + k * n, s = k * 8; i < n; i++) o[i] |= b[q + i] << s; return o; };
      const small = n => { const w = b[at++], o = planes(n, w); for (let i = 0; i < n; i++) o[i] = o[i] >>> 1 ^ -(o[i] & 1); return o; };
      const text = n => new TextDecoder().decode(bytes(n));
      return { u32, bytes, planes, small, text, byte: () => b[at++] };
    };

    // ---------- meshes
    // a column in which most numbers were there up to 255 points before
    const seen = (R, n) => { const far = R.bytes(n), fresh = R.small(R.u32()), o = new Int32Array(n); for (let i = 0, k = 0; i < n; i++) o[i] = far[i] ? o[i - far[i]] : i ? o[i - 1] + fresh[k++] : fresh[k++]; return o; };
    const words = (R, n) => { const far = R.bytes(n), fresh = R.planes(R.u32(), 4), o = new Int32Array(n); for (let i = 0, k = 0; i < n; i++) o[i] = far[i] ? o[i - far[i]] : fresh[k++]; return o; };
    // the ground: on flat maps through three points met before, the one used last first
    const mapped = (R, n, X, Z) => {
      const hit = R.bytes(n), off = R.small(R.u32()), fresh = R.small(R.u32()), o = new Int32Array(n), maps = [];
      for (let i = 0, a = 0, k = 0; i < n; i++) {
        if (hit[i]) { const w = hit[i] - 1, m = maps[w]; o[i] = Math.round(m[0] + m[1] * (X[i] - m[3]) + m[2] * (Z[i] - m[4])) + off[a++]; if (w) { maps.splice(w, 1); maps.unshift(m); } }
        else { o[i] = fresh[k++] + (i ? o[i - 1] : 0); learn(maps, o, X, Z, i); }
      }
      return o;
    };
    const learn = (maps, t, X, Z, i) => {
      if (i < 2) return; const x1 = X[i - 1] - X[i], z1 = Z[i - 1] - Z[i], x2 = X[i - 2] - X[i], z2 = Z[i - 2] - Z[i], d = x1 * z2 - x2 * z1; if (Math.abs(d) < 84000) return; // three points in a row say nothing
      const a = t[i - 1] - t[i], b = t[i - 2] - t[i]; maps.unshift([t[i], (a * z2 - b * z1) / d, (b * x1 - a * x2) / d, X[i], Z[i]]); if (maps.length > 12) maps.pop();
    };
    const PLACE = 2048;
    const FORMS = { bare: 5, buf: 7, ground: 10, wear: 8 }; // numbers of four bytes a point
    const mesh = (R, J) => {
      const { key, n, c, keep, id } = J, W = FORMS[key], u = new Uint32Array(n * W), f = new Float32Array(u.buffer), P = new Float32Array(n * 3), road = key === 'ground' || key === 'wear';
      const put = (a, w, K) => { for (let i = 0, o = w; i < n; i++, o += W) f[o] = a[i] / K; };
      const X = seen(R, n), Y = seen(R, n), Z = seen(R, n); if (road) for (let i = 0; i < n; i++) Y[i] += Math.round(lie.height(X[i] / PLACE, Z[i] / PLACE) * PLACE);
      [X, Y, Z].forEach((a, j) => { put(a, j, PLACE); for (let i = 0; i < n; i++) P[i * 3 + j] = a[i] / PLACE; });
      const word = w => { const a = words(R, n); for (let i = 0, o = w; i < n; i++, o += W) u[o] = a[i]; };
      const spot = w => { const how = R.byte(); if (how === 2) return word(w); const K = R.u32(); put(how ? mapped(R, n, X, Z) : seen(R, n), w, K); };
      word(3); // the normal, or the ground's colour
      if (key === 'buf') { spot(4); spot(5); word(6); } else if (key === 'bare') word(4); else for (let w = 4; w < 8; w++) spot(w);
      if (key === 'ground') { const s = new Int16Array(u.buffer), off = [R.small(n), R.small(n), R.small(n)]; for (let i = 0, o = 16; i < n; i++, o += 20) { const N = lie.slope(X[i] / PLACE, Z[i] / PLACE); for (let j = 0; j < 3; j++) s[o + j] = off[j][i] + Math.round(N[j] * 32767); } }
      const near = R.small(c), I = n > 65535 ? new Uint32Array(c) : new Uint16Array(c); let high = 0; for (let i = 0; i < c; i++) { const v = I[i] = high - near[i]; if (v === high) high++; }
      const box = [P[0], P[1], P[2], P[0], P[1], P[2]]; for (let i = 3; i < P.length; i += 3) for (let j = 0; j < 3; j++) { const v = P[i + j]; if (v < box[j]) box[j] = v; if (v > box[j + 3]) box[j + 3] = v; }
      const m = {}; if (!keep && c > 1200) City.squares(m, P, { a: I }, c);
      return { ship: id, size: u.byteLength + I.byteLength, o: { cooked: 1, key, box, keep, m, q: { data: keep ? u.buffer : u, n, c, i: I } /* what is kept is read back by its buffer (sky.js) */, i: { length: c } }, two: 0 };
    };

    // ---------- values
    const value = R => {
      const strings = JSON.parse(R.text(R.u32())), ops = R.bytes(R.u32()), ints = R.small(R.u32()), D = R.bytes(R.u32()), raw = R.bytes(R.u32()), long = reader(R.bytes(R.u32())), met = []; let p = 0, k = 0, q = 0, r = 0;
      const nd = D.length / 8, dbl = new DataView(new ArrayBuffer(8)), double = () => { for (let j = 0; j < 8; j++) dbl.setUint8(j, D[j * nd + q]); q++; return dbl.getFloat64(0, true); };
      const list = () => { // numbers: [how, count, ...]
        const how = ops[p++], n = ints[k++];
        if (how === 2) { // a long one, in lanes: every so-manieth number belongs together (x, y, z, x, y, z...)
          const K = ints[k++], lanes = ints[k++], o = new Float64Array(n);
          for (let c = 0; c < lanes; c++) { const m = Math.ceil((n - c) / lanes), way = long.byte(); let a; if (way === 1) a = seen(long, m); else { a = long.small(m); if (way === 2) { let high = 0; for (let i = 0; i < m; i++) { a[i] = high - a[i]; if (a[i] === high) high++; } } else for (let i = 1; i < m; i++) a[i] += a[i - 1]; } for (let i = 0, q = c; i < m; i++, q += lanes) o[q] = a[i] / K; }
          return o;
        }
        if (!how) { const o = new Float64Array(n); for (let i = 0; i < n; i++) o[i] = double(); return o; }
        const K = ints[k++], step = ints[k++], o = new Float64Array(n), a = new Float64Array(n); for (let i = 0; i < n; i++) { a[i] = ints[k++] + (i >= step ? a[i - step] : 0); o[i] = a[i] / K; } return o;
      };
      const get = () => {
        const op = ops[p++];
        switch (op) {
          case 0: return undefined; case 1: return null; case 2: return true; case 3: return false;
          case 4: return ints[k++]; case 5: return double(); case 6: return strings[ints[k++]]; case 7: return met[ints[k++]];
          case 8: { const n = ints[k++], o = []; met.push(o); for (let i = 0; i < n; i++) if (ops[p] === 16) { p++; o.length++; } else o.push(get()); return o; }
          case 9: { const n = ints[k++], o = {}; met.push(o); for (let i = 0; i < n; i++) { const name = strings[ints[k++]]; o[name] = get(); } return o; }
          case 10: { const n = ints[k++], o = new Map(); met.push(o); for (let i = 0; i < n; i++) { const a = get(); o.set(a, get()); } return o; }
          case 11: { const n = ints[k++], o = new Set(); met.push(o); for (let i = 0; i < n; i++) o.add(get()); return o; }
          case 12: { const o = []; met.push(o); const v = list(); for (let i = 0; i < v.length; i++) o.push(v[i]); return o; }
          case 13: { const T = TYPES[ops[p++]], v = T.from(list()); met.push(v); return v; }
          case 14: { const T = TYPES[ops[p++]], n = ints[k++], b = new Uint8Array(n); b.set(raw.subarray(r, r += n)); const v = new T(b.buffer); met.push(v); return v; }
          case 15: { // things that are all made alike, column by column: objects (names) or lists (their length)
            const n = ints[k++], w = ints[k++], names = ops[p++] ? null : Array.from({ length: w }, () => strings[ints[k++]]), o = []; met.push(o); for (let i = 0; i < n; i++) { const e = names ? {} : new Array(w); o.push(e); met.push(e); }
            for (let c = 0; c < w; c++) { const key = names ? names[c] : c; if (ops[p++]) { const v = list(); for (let i = 0; i < n; i++) o[i][key] = v[i]; } else for (let i = 0; i < n; i++) o[i][key] = get(); } return o;
          }
          case 17: { const n = ints[k++], w = ints[k++], o = []; met.push(o); for (let i = 0; i < n; i++) if (ops[p] === 16) { p++; o.length++; } else o.push(get()); for (let i = 0; i < w; i++) { const name = strings[ints[k++]]; o[name] = get(); } return o; }
          default: throw new Error('crate: ' + op);
        }
      };
      return get();
    };

    // ---------- the files, one after the other: blocks of [packed size, size, kind, bytes]
    let L = [], have = 0, off = 0;
    const more = async () => { const v = await read(); if (!v) throw new Error('the city was cut off'); L.push(v); have += v.length; };
    const take = async n => { while (have < n) await more(); have -= n; const o = new Uint8Array(n); for (let k = 0; k < n;) { const f = L[0], m = Math.min(n - k, f.length - off); o.set(f.subarray(off, off + m), k); k += m; off += m; if (off === f.length) { L.shift(); off = 0; } } return o; };
    const flat = async (d, size) => { const o = new Uint8Array(await new Response(new Blob([d]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()); if (o.length !== size) throw new Error('a block of the city is damaged'); return o; };
    let inside = false; const block = async () => {
      if (!inside) { if (!have) { const v = await read(); if (!v) return null; L.push(v); have = v.length; } const h = await take(41); if (h[0] !== 137 || h[37] !== 99 || h[38] !== 105) throw new Error('not a city'); inside = true; }
      const h = reader(await take(9)), z = h.u32(), size = h.u32(), kind = h.byte(); if (kind) return { kind, raw: flat(await take(z), size) };
      inside = false; await take(4); for (; ;) { const c = await take(8); await take((c[2] << 8 | c[3]) + 4); if (c[5] === 69) break; } /* what makes it a picture, down to IEND */ return block();
    };
    const AHEAD = 3, coming = []; let over = false, bad = null, bell = null, room = null; const ring = () => { if (bell) { bell(); bell = null; } };
    (async () => { // a few blocks ahead: the browser undoes the DEFLATE while the one before is put together
      for (; ;) { const b = await block(); if (!b) break; b.raw.catch(() => { }); coming.push(b); ring(); if (coming.length >= AHEAD) await new Promise(r => { room = r; }); }
    })().catch(e => { bad = e; }).then(() => { over = true; ring(); });
    const unpack = (kind, raw) => { const R = reader(raw), J = kind === 2 ? JSON.parse(R.text(R.u32())) : null; if (J) return mesh(R, J); const v = value(R); if (v && v.name === 'Ground' && land) lie = land(v.v); return v; };
    return {
      async next() {
        while (!coming.length) { if (bad) throw bad; if (over) return null; await new Promise(r => { bell = r; }); }
        const b = coming.shift(); if (room) { room(); room = null; } return unpack(b.kind, await b.raw);
      },
    };
  }
  Crate.text = `const uncrate = ${uncrate};`; Crate.open = uncrate;
}
