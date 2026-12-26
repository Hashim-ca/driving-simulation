// Numbers finer than anybody can see cost bytes on the line. Before a model is packed (scripts/build.mjs) its numbers go onto a grid: points in space at most a sixteenth of a millimetre off,
// places on a picture a sixteenth of a texel, normals a fortieth of a degree. The files in models/ stay as they are. Seams stay closed: equal numbers stay equal.
const SIZE = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }, WIDE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const near = v => v < 0 ? -Math.round(-v) : Math.round(v); // the same to both sides: the halves of a car stay each other's mirror image
export function fine(glb) {
  const g = Buffer.from(glb), n = g.readUInt32LE(12), J = JSON.parse(g.subarray(20, 20 + n)), at = 28 + n, A = J.accessors || [], done = new Set(), fresh = new Map(); let hit = 0;
  const walk = (i, f) => { const a = A[i], v = J.bufferViews[a.bufferView], w = SIZE[a.componentType], k = WIDE[a.type], st = v.byteStride || w * k, o = at + (v.byteOffset || 0) + (a.byteOffset || 0); for (let q = 0; q < a.count; q++) f(o + q * st, q, k); };
  const once = (i, f) => { if (i !== undefined && !done.has(i)) { done.add(i); f(A[i], i); } };
  const floats = (i, f) => walk(i, (p, q, k) => { for (let c = 0; c < k; c++) { const x = g.readFloatLE(p + c * 4), y = Math.fround(f(x)); if (y !== x) { g.writeFloatLE(y, p + c * 4); hit++; } } });
  const lies = (i, K) => { let all = 0, on = 0; walk(i, (p, q, k) => { for (let c = 0; c < k; c++) { const x = g.readFloatLE(p + c * 4); all++; if (Math.fround(near(x * K) / K) === x) on++; } }); return on === all; };
  const other = (i, type, make) => { const a = A[i], k = WIDE[a.type], out = Buffer.alloc(a.count * k * SIZE[type] + 3 & ~3); walk(i, (p, q) => { const v = []; for (let c = 0; c < k; c++) v.push(g.readFloatLE(p + c * 4)); make(v).forEach((x, c) => type === 5121 ? out.writeUInt8(x, q * k + c) : out.writeInt16LE(x, (q * k + c) * 2)); }); fresh.set(i, { type, out }); }; // floats as small whole numbers
  for (const [mi, m] of (J.meshes || []).entries()) for (const p of m.primitives) { const a = p.attributes;
    const skin = (J.nodes || []).find(q => q.mesh === mi && q.skin !== undefined); // a body: about 1.8 m from -1 to 1 (it is stretched by its bones)
    once(a.POSITION, (c, i) => { if (c.componentType === 5126) { if (![4096, 8192].some(K => lies(i, K))) floats(i, x => near(x * 8192) / 8192); }
      else if (c.componentType === 5122 && skin) { const d = 4; walk(i, (o, q, k) => { for (let c = 0; c < k; c++) { const x = g.readInt16LE(o + c * 2), y = Math.max(-32764, Math.min(32764, near(x / d) * d)); if (y !== x) { g.writeInt16LE(y, o + c * 2); hit++; } } }); } if (c.min) { const lo = Array(3).fill(Infinity), hi = Array(3).fill(-Infinity); walk(i, (o, q, k) => { for (let e = 0; e < k; e++) { const v = c.componentType === 5126 ? g.readFloatLE(o + e * 4) : g.readInt16LE(o + e * 2); lo[e] = Math.min(lo[e], v); hi[e] = Math.max(hi[e], v); } }); if (c.componentType === 5126 || skin) { c.min = lo; c.max = hi; } } });
    once(a.NORMAL, (c, i) => { if (c.componentType === 5126) floats(i, x => near(x * 2048) / 2048); });
    once(a.TEXCOORD_0, (c, i) => { if (c.componentType === 5126) { if (!lies(i, 4096)) floats(i, x => near(x * 8192) / 8192); } else if (c.componentType === 5123 && skin) walk(i, (o, q, k) => { for (let c = 0; c < k; c++) { const x = g.readUInt16LE(o + c * 2), y = Math.min(65528, Math.round(x / 8) * 8); if (y !== x) { g.writeUInt16LE(y, o + c * 2); hit++; } } }); });
    once(a.WEIGHTS_0, (c, i) => { if (c.componentType === 5126) other(i, 5121, v => { const r = v.map(x => Math.round(x * 255)), k = v.indexOf(Math.max(...v)); r[k] += 255 - r.reduce((s, x) => s + x, 0); return r; }); });
  }
  for (const m of J.animations || []) for (const c of m.channels) if (c.target.path === 'rotation') once(m.samplers[c.sampler].output, (a, i) => { if (a.componentType === 5126) other(i, 5122, v => v.map(x => near(Math.max(-1, Math.min(1, x)) * 32767))); });
  if (!hit && !fresh.size) return glb;
  // the file anew: every list in a place of its own where one has changed its kind, all else as it was
  if (fresh.size) { const bin = [], views = []; let off = 0; const put = (b, v) => { views.push({ buffer: 0, byteOffset: off, byteLength: b.length, ...v }); bin.push(b, Buffer.alloc(-b.length & 3)); off += b.length + 3 & ~3; return views.length - 1; }, moved = new Map(), used = new Set(A.map((a, i) => fresh.has(i) ? -1 : a.bufferView));
    J.bufferViews.forEach((v, i) => { const pic = (J.images || []).some(m => m.bufferView === i); if (pic || used.has(i)) { const { buffer, byteOffset, byteLength, ...rest } = v; moved.set(i, put(g.subarray(at + (v.byteOffset || 0), at + (v.byteOffset || 0) + v.byteLength), rest)); } });
    A.forEach((a, i) => { const f = fresh.get(i); if (f) { const t = J.bufferViews[a.bufferView].target; a.bufferView = put(f.out, t ? { target: t } : {}); delete a.byteOffset; delete a.min; delete a.max; a.componentType = f.type; a.normalized = true; } else if (a.bufferView !== undefined) a.bufferView = moved.get(a.bufferView); }); for (const m of J.images || []) if (m.bufferView !== undefined) m.bufferView = moved.get(m.bufferView);
    J.bufferViews = views; J.buffers = [{ byteLength: off }]; return join(J, Buffer.concat(bin)); }
  return join(J, g.subarray(at));
}
function join(J, bin) { let t = Buffer.from(JSON.stringify(J)); t = Buffer.concat([t, Buffer.alloc(-t.length & 3, ' ')]); const h = Buffer.alloc(20), b = Buffer.alloc(8); h.writeUInt32LE(0x46546c67, 0); h.writeUInt32LE(2, 4); h.writeUInt32LE(28 + t.length + bin.length, 8); h.writeUInt32LE(t.length, 12); h.writeUInt32LE(0x4e4f534a, 16); b.writeUInt32LE(bin.length, 0); b.writeUInt32LE(0x004e4942, 4); return Buffer.concat([h, t, b, bin]); }
