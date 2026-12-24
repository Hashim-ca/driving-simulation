// Unpack: turns a model file (models/*.json, written by scripts/pack.mjs) back into the .glb it was made from, bit for bit.
//
//   await Unpack.glb(buffer)   buffer: the file as it came, one JSON string. '!' at its start means packed; without it the string is the plain .glb in base64
//   await Unpack.pack(source, give, tick)   a bundle of models (written by scripts/pack.mjs). source: Response, ReadableStream or ArrayBuffer. give(name, glb) is called for each model
//                              as soon as its bytes are there, and waited for; the glb is an ArrayBuffer of its own. tick(n): n more bytes came in. Fails on a cut or damaged file
//   Unpack.rows(glb, back)     the reversible half of the packing: true undoes it, false does it (used by scripts/pack.mjs)
//
// Neighbouring points of a model are nearly alike. So each number is stored as its difference from the one before, all low bytes first, then all high ones: long
// runs that pack well. A phone downloads a quarter less, and undoing it costs a few thousandths of a second per model.
// All of it is one function that uses nothing from outside, so that a worker can be made of its text: `(${unpacker})()`.
const unpacker = () => {
  const Unpack = {};
  const B64 = new Uint8Array(256), SIZE = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }, WIDE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }; 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'.split('').forEach((c, i) => B64[c.charCodeAt(0)] = i);
  function bytes(s, a, b) { // base64 between a and b
    while (s[b - 1] === 61) b--; const n = (b - a) * 3 >> 2, o = new Uint8Array(n); let k = 0;
    for (; a + 3 < b; a += 4) { const v = B64[s[a]] << 18 | B64[s[a + 1]] << 12 | B64[s[a + 2]] << 6 | B64[s[a + 3]]; o[k++] = v >> 16; o[k++] = v >> 8; o[k++] = v; } if (k < n) { const v = B64[s[a]] << 18 | B64[s[a + 1]] << 12 | (a + 2 < b ? B64[s[a + 2]] << 6 : 0); o[k++] = v >> 16; if (k < n) o[k++] = v >> 8; } return o;
  }
  Unpack.rows = (g, back) => {
    const D = new DataView(g.buffer, g.byteOffset, g.byteLength), n = D.getUint32(12, true), J = JSON.parse(new TextDecoder().decode(g.subarray(20, 20 + n))), at = 28 + n, seen = new Set(), o = g.slice();
    for (const A of J.accessors || []) {
      const i = A.bufferView; if (i === undefined || seen.has(i)) continue; seen.add(i); const v = J.bufferViews[i], w = SIZE[A.componentType], st = v.byteStride || w * WIDE[A.type], s = at + (v.byteOffset || 0), c = Math.floor(v.byteLength / st), u = w === 4 && A.type === 'SCALAR' && A.componentType === 5125 ? 4 : w === 2 ? 2 : 1, top = u === 4 ? 0 : u === 2 ? 65535 : 255, half = top + 1 >> 1; let k = s;
      for (let j = 0; j + u <= st; j += u, k += c * u) { // one number of every point after the other. In the file: differences with the sign in the lowest bit, split into bytes
        let p = 0; for (let q = 0; q < c; q++) { const r = s + q * st + j;
          if (back) { let e = g[k + q]; if (u > 1) e |= g[k + c + q] << 8; if (u > 2) e |= g[k + 2 * c + q] << 16 | g[k + 3 * c + q] << 24; p = p + (e >>> 1 ^ -(e & 1)) | 0; o[r] = p; if (u > 1) o[r + 1] = p >> 8; if (u > 2) { o[r + 2] = p >> 16; o[r + 3] = p >> 24; } }
          else { let x = g[r]; if (u > 1) x |= g[r + 1] << 8; if (u > 2) x |= g[r + 2] << 16 | g[r + 3] << 24; let e = x - p | 0; p = x; if (top) { e &= top; if (e >= half) e -= top + 1; } e = e << 1 ^ e >> 31; o[k + q] = e; if (u > 1) o[k + c + q] = e >> 8; if (u > 2) { o[k + 2 * c + q] = e >> 16; o[k + 3 * c + q] = e >> 24; } } }
      }
    }
    return o;
  };
  // DEFLATE in plain code, for browsers without DecompressionStream (iPhones before iOS 16.4)
  Unpack.inflate = (s, size) => {
    const o = new Uint8Array(size), LB = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258], LX = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0], DB = [], DX = []; for (let i = 0, d = 1; i < 30; i++) { DB[i] = d; DX[i] = i < 4 ? 0 : (i >> 1) - 1; d += 1 << DX[i]; }
    let i = 0, hold = 0, have = 0, k = 0; const bits = n => { while (have < n) { hold |= s[i++] << have; have += 8; } const v = hold & (1 << n) - 1; hold >>>= n; have -= n; return v; };
    const tree = L => { const cnt = new Uint16Array(16), at = new Uint16Array(16), sym = new Uint16Array(L.length); for (const l of L) cnt[l]++; cnt[0] = 0; for (let q = 1; q < 16; q++) at[q] = at[q - 1] + cnt[q - 1]; L.forEach((l, q) => { if (l) sym[at[l]++] = q; }); return { cnt, sym }; };
    const read = T => { let code = 0, first = 0, at = 0; for (let l = 1; l < 16; l++) { code |= bits(1); const c = T.cnt[l]; if (code - c < first) return T.sym[at + code - first]; at += c; first = first + c << 1; code <<= 1; } throw new Error('model file is damaged'); };
    for (let end = 0; !end;) { end = bits(1); const type = bits(2); if (type === 0) { hold = have = 0; const n = s[i] | s[i + 1] << 8; i += 4; o.set(s.subarray(i, i + n), k); i += n; k += n; continue; }
      let lit, dist; if (type === 1) { lit = tree(Array.from({ length: 288 }, (_, q) => q < 144 ? 8 : q < 256 ? 9 : q < 280 ? 7 : 8)); dist = tree(new Array(30).fill(5)); }
      else { const nl = bits(5) + 257, nd = bits(5) + 1, nc = bits(4) + 4, C = new Array(19).fill(0), L = []; for (let q = 0; q < nc; q++) C[[16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15][q]] = bits(3); const T = tree(C); while (L.length < nl + nd) { const q = read(T); if (q < 16) L.push(q); else { const v = q === 16 ? L[L.length - 1] : 0; for (let r = q === 16 ? 3 + bits(2) : q === 17 ? 3 + bits(3) : 11 + bits(7); r > 0; r--) L.push(v); } } lit = tree(L.slice(0, nl)); dist = tree(L.slice(nl)); }
      for (; ;) { const q = read(lit); if (q === 256) break; if (q < 256) { o[k++] = q; continue; } let l = LB[q - 257] + bits(LX[q - 257]); const d = read(dist), f = DB[d] + bits(DX[d]); for (; l > 0; l--, k++) o[k] = o[k - f]; }
    } return o;
  };
  Unpack.glb = async buf => {
    const s = new Uint8Array(buf), a = s.indexOf(34) + 1, b = s.lastIndexOf(34); if (s[a] !== 33) return bytes(s, a, b).buffer;
    const z = bytes(s, a + 1, b), size = z[0] | z[1] << 8 | z[2] << 16 | z[3] << 24, d = z.subarray(4); return Unpack.rows(await flat(d, size), true).buffer;
  };
  const flat = async (d, size) => { let g = null; if (typeof DecompressionStream === 'function') try { g = new Uint8Array(await new Response(new Blob([d]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()); } catch { } return g && g.length === size ? g : Unpack.inflate(d, size); };
  // A bundle is a picture of one point (PNG: every host serves those as they are, byte for byte) with a private chunk 'soMa' that holds the models. The picture is never drawn, only the bytes are read
  Unpack.pack = async (src, give, tick) => {
    const own = src instanceof ArrayBuffer, body = own ? null : src.getReader ? src : src.body, rd = body ? body.getReader() : null, L = [], cut = () => { throw new Error('a model file was cut off'); }; let have = 0, off = 0, last = false;
    const more = async () => { let v; if (rd) { const r = await rd.read(); if (r.done) cut(); v = r.value; } else { if (last) cut(); last = true; v = new Uint8Array(own ? src : await src.arrayBuffer()); } have += v.length; L.push(v); if (tick) tick(v.length); };
    const take = async n => { while (have < n) await more(); have -= n; const f = L[0]; if (f && f.length - off >= n) { const r = f.subarray(off, off + n); off += n; if (off === f.length) { L.shift(); off = 0; } return r; } const o = new Uint8Array(n); let k = 0; while (k < n) { const f = L[0], m = Math.min(n - k, f.length - off); o.set(f.subarray(off, off + m), k); k += m; off += m; if (off === f.length) { L.shift(); off = 0; } } return o; };
    const u32 = async () => { const b = await take(4); return (b[0] | b[1] << 8 | b[2] << 16 | b[3] << 24) >>> 0; };
    const h = await take(41); if (h[0] !== 137 || h[37] !== 115 || h[39] !== 77) throw new Error('not a model file');
    for (let n = await u32(); n > 0; n--) { const name = String.fromCharCode(...await take((await take(1))[0])), z = await u32(), size = await u32(), d = await take(z); await give(name, Unpack.rows(await flat(d, size), true).buffer); }
    while (rd) { const r = await rd.read(); if (r.done) break; if (tick) tick(r.value.length); }
  };
  return Unpack;
}, Unpack = unpacker();
if (typeof window !== 'undefined') window.Unpack = Unpack;
