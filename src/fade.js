// Fade: how one level of detail turns into the next, and how things end far away. A fine pattern of pixels lets a growing share of the new model
// through and the same share less of the old one, so nothing jumps and no hole opens. The code of a thing: 0 = whole, 0..1 = that share of its
// pixels, -1..0 = the pixels the other model leaves free. Instanced things carry it in the unused last row of their matrix, their paint beside it.
const Fade = {};
{
  const CUT = k => `{ float fk = ${k}; if (fk != 0.0) { float fn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); if (fk > 0.0 ? fn >= fk : fn < -fk) discard; } }`;
  // The paint's green and blue may carry whole fours on top: how far the wheels are steered and turned (Fade.wheels writes them). With wheels in it, a material moves
  // every point that lies inside a tyre round its axle: no part, no draw and no bone more. fd_wheel: front and rear axle along the car, tyre radius, inner face
  const INST = `
    attribute vec4 instance_line1; attribute vec4 instance_line2; attribute vec4 instance_line3; attribute vec4 instance_line4; varying vec4 vInst; /*W0*/
    mat4 getModelMatrix() { vec2 fk = vec2(instance_line3.w, instance_line4.w), fw = floor((abs(fk) + 1.0) / 4.0); vInst = vec4(instance_line2.w, fk - sign(fk) * fw * 4.0, instance_line1.w); mat4 fm = mat4(vec4(instance_line1.xyz, 0.0), vec4(instance_line2.xyz, 0.0), vec4(instance_line3.xyz, 0.0), vec4(instance_line4.xyz, 1.0)); /*W1*/ return matrix_model * fm; }`,
    ROLL = INST.replace('/*W0*/', 'uniform vec4 fd_wheel;').replace('/*W1*/', `if (fw.x + fw.y > 0.0 && abs(vertex_position.x) > fd_wheel.w) { bool fr = vertex_position.z < 0.0; vec3 fc = vec3(sign(vertex_position.x) * (fd_wheel.w + 0.11), fd_wheel.z, fr ? fd_wheel.x : fd_wheel.y); vec2 fq = vertex_position.yz - fc.yz;
      if (dot(fq, fq) < fd_wheel.z * fd_wheel.z * 1.02) { float a = -fw.y * 0.02454369, b = fr ? (fw.x - 16.0) * 0.035 : 0.0, c = cos(a), s = sin(a), d = cos(b), e = sin(b); mat3 fr3 = mat3(d, 0.0, -e, e * s, c, d * s, e * c, -s, d * c); fm = fm * mat4(vec4(fr3[0], 0.0), vec4(fr3[1], 0.0), vec4(fr3[2], 0.0), vec4(fc - fr3 * fc, 1.0)); } }`);
  const add = (m, decl, k) => { m.setDefine('LT_FREE', ''); /* what fades also moves or stands free: light from all sides, light.js cityFree */ const c = m.shaderChunks.glsl; c.set('litUserDeclarationPS', (c.get('litUserDeclarationPS') || '') + '\n' + decl); c.set('litUserMainStartPS', (c.get('litUserMainStartPS') || '') + '\n' + CUT(k)); m.shaderChunksVersion = m.shaderChunksVersion || '2.24'; };
  Fade.init = dev => pc.ShaderChunks.get(dev, pc.SHADERLANGUAGE_GLSL).set('transformInstancingVS', INST); // for every instanced material that has none of its own
  Fade.roll = m => { m.shaderChunks.glsl.set('transformInstancingVS', ROLL); [pc.SEMANTIC_ATTR11, pc.SEMANTIC_ATTR12, pc.SEMANTIC_ATTR14, pc.SEMANTIC_ATTR15].forEach((k, i) => m.setAttribute('instance_line' + (i + 1), k)); /* the engine names these itself only for its own chunk */ m.setParameter('fd_wheel', [0, 0, 0, 9]); m.update(); return m; };
  const coat = [0, 0, 0]; Fade.wheels = (c, steer, turn) => { const k = Math.max(1, Math.min(31, Math.round(steer / .035) + 16)) * 4, n = (Math.floor(turn / 6.2831853 * 256) & 255) * 4; coat[0] = c[0]; coat[1] = c[1] + (c[1] < 0 ? -k : k); coat[2] = c[2] + (c[2] < 0 ? -n : n); return coat; };
  Fade.inst = m => { if (!m.fades) { m.fades = 1; add(m, 'varying vec4 vInst;', 'vInst.w'); } return m; }; // vInst.rgb: paint, vInst.a: code
  Fade.one = m => { if (!m.fades) { m.fades = 1; add(m, 'uniform float fd_k;', 'fd_k'); m.setParameter('fd_k', 0); m.update(); } return m; }; // things drawn one by one: Fade.set gives each its code
  // small things that lie still: whole up to a metres from the eye, gone at b
  Fade.near = (m, a, b) => { add(m, 'uniform vec2 fd_n;', 'max(0.001, (fd_n.y - distance(vPositionW, view_position)) * fd_n.x)'); m.setParameter('fd_n', [1 / (b - a), b]); m.update(); return m; };
  Fade.set = (L, k) => { for (let i = 0; i < L.length; i++) L[i].setParameter('fd_k', k); };
  Fade.band = (d, a, b) => d <= a ? 0 : d >= b ? 1 : (d - a) / (b - a);

  // the points of a mesh in arrays of fixed size: lists that grow lay about by the ten megabytes while the cars were made. n points, cs numbers a colour, big: the value of white. Fade.free gives them back
  Fade.read = mesh => { const f = mesh.vertexBuffer.format.elements.find(e => e.name === pc.SEMANTIC_COLOR), n = mesh.vertexBuffer.numVertices, cs = f ? f.numComponents : 0, vp = new Float32Array(n * 3), vn = new Float32Array(n * 3), vc = new Float32Array(n * cs), ix = new Uint32Array(mesh.indexBuffer[0] ? mesh.indexBuffer[0].numIndices : 0); Fade.stream(mesh, pc.SEMANTIC_POSITION, vp); Fade.stream(mesh, pc.SEMANTIC_NORMAL, vn); if (cs) Fade.stream(mesh, pc.SEMANTIC_COLOR, vc); mesh.getIndices(ix); let top = 0; for (let i = 0; i < vc.length; i++) if (vc[i] > top) top = vc[i]; return { n, cs, vp, vn, vc, ix, big: top > 256 ? 65535 : top > 1.01 ? 255 : 1 }; };
  // the numbers of one kind (places, normals...) of all points, as they lie in the buffer. The engine's own way asks a small object for every point
  const TYPE = [Int8Array, Uint8Array, Int16Array, Uint16Array, Int32Array, Uint32Array, Float32Array];
  Fade.stream = (mesh, kind, out) => {
    const vb = mesh.vertexBuffer, F = vb.format, e = F.elements.find(e => e.name === kind), T = e && TYPE[e.dataType], S = vb.storage; if (!e || !T || !S || mesh._geometryData && mesh._geometryData.vertexStreamDictionary[kind]) { mesh.getVertexStream(kind, out); return out; }
    const w = e.numComponents, n = Math.min(vb.numVertices, out.length / w | 0), A = new T(S, e.offset, F.interleaved ? undefined : n * w), st = F.interleaved ? e.stride / T.BYTES_PER_ELEMENT : w; if (st === w) { out.set(A.length > n * w ? A.subarray(0, n * w) : A); return out; }
    if (w === 3) for (let i = 0, k = 0, o = 0; i < n; i++, k += st, o += 3) { out[o] = A[k]; out[o + 1] = A[k + 1]; out[o + 2] = A[k + 2]; } else if (w === 4) for (let i = 0, k = 0, o = 0; i < n; i++, k += st, o += 4) { out[o] = A[k]; out[o + 1] = A[k + 1]; out[o + 2] = A[k + 2]; out[o + 3] = A[k + 3]; } else for (let i = 0, k = 0, o = 0; i < n; i++, k += st) for (let q = 0; q < w; q++) out[o++] = A[k + q]; return out;
  };
  Fade.free = r => { for (const k of ['vp', 'vn', 'vc', 'ix']) City.free(r[k]); };

  // several parts in one mesh, so that they go in one draw. alpha(part): what a dull or lit part is marked with, if anything
  Fade.join = (parts, alpha) => {
    const R = parts.map(p => Fade.read(p.mesh)), n = R.reduce((a, r) => a + r.n, 0), P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Uint8Array(n * 4), I = new Uint32Array(R.reduce((a, r) => a + r.ix.length, 0)); let k = 0, o = 0;
    R.forEach((r, w) => { P.set(r.vp, k * 3); N.set(r.vn, k * 3); const a = alpha ? alpha(parts[w]) : 0; for (let i = 0; i < r.n; i++) for (let q = 0; q < 4; q++) { const v = q < r.cs ? Math.round(r.vc[i * r.cs + q] / r.big * 255) : 255; C[(k + i) * 4 + q] = q === 3 && a && v < 40 ? a : v; } for (let i = 0; i < r.ix.length; i++) I[o++] = r.ix[i] + k; k += r.n; Fade.free(r); });
    const m = new pc.Mesh(parts[0].mesh.device); m.setPositions(P); m.setNormals(N); m.setColors32(C); m.setIndices(I); m.update(); for (const a of [P, N, C, I]) City.free(a); return m;
  };

  // a coarser copy of a model for far away: points that share a cell of the grid, face the same way and are both paint or both not become one
  Fade.thin = (parts, cell) => {
    const L = parts.map(p => Fade.read(p.mesh)), all = L.reduce((a, r) => a + r.n, 0), P = new Float64Array(all * 3), N = new Float64Array(all * 3), C = new Float64Array(all * 4), cnt = new Uint32Array(all), I = [], M = new Map(), tri = new Set(), map = new Uint32Array(all); let m = 0; // sums for every new point; m: how many there are
    for (const r of L) {
      const { vp, vn, vc, ix, n, cs, big } = r;
      for (let i = 0; i < n; i++) {
        const x = vp[i * 3], y = vp[i * 3 + 1], z = vp[i * 3 + 2], a = vn[i * 3], b = vn[i * 3 + 1], c = vn[i * 3 + 2], A = Math.abs(a), B = Math.abs(b), D = Math.abs(c), f = A > B && A > D ? (a > 0 ? 1 : 2) : B > D ? (b > 0 ? 3 : 4) : c > 0 ? 5 : 6, o = i * cs, c0 = cs > 0 ? vc[o] / big : 1, c1 = cs > 1 ? vc[o + 1] / big : 1, c2 = cs > 2 ? vc[o + 2] / big : 1, c3 = cs > 3 ? vc[o + 3] / big : 1;
        const lum = (c0 + c1 + c2) / 3, key = (((Math.round(x / cell) + 4096) * 8192 + Math.floor(y / cell + .5) + 4096) * 8192 + Math.round(z / cell) + 4096) * 21 + f * 3 + (c3 > .5 ? 2 : lum > .35 ? 1 : 0); /* cell, side it faces and kind in one number */ let k = M.get(key); if (k === undefined) M.set(key, k = m++);
        cnt[k]++; const u = k * 3, w = k * 4; P[u] += x; P[u + 1] += y; P[u + 2] += z; N[u] += a; N[u + 1] += b; N[u + 2] += c; C[w] += c0; C[w + 1] += c1; C[w + 2] += c2; C[w + 3] += c3; map[i] = k;
      }
      for (let i = 0; i < ix.length; i += 3) { const a = map[ix[i]], b = map[ix[i + 1]], c = map[ix[i + 2]]; if (a === b || b === c || a === c) continue; const lo = a < b ? a < c ? a : c : b < c ? b : c, hi = a > b ? a > c ? a : c : b > c ? b : c, k = (lo * all + (a + b + c - lo - hi)) * all + hi; if (tri.has(k)) continue; tri.add(k); I.push(a, b, c); } Fade.free(r);
    }
    for (let k = 0; k < m; k++) { const n = cnt[k], u = k * 3; for (let q = 0; q < 3; q++) P[u + q] /= n; const l = Math.hypot(N[u], N[u + 1], N[u + 2]) || 1; for (let q = 0; q < 3; q++) N[u + q] /= l; for (let q = 0; q < 4; q++) C[k * 4 + q] = Math.round(C[k * 4 + q] / n * 255); }
    const J = [], least = cell * cell * .02; for (let i = 0; i < I.length; i += 3) { const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3, u0 = P[b] - P[a], u1 = P[b + 1] - P[a + 1], u2 = P[b + 2] - P[a + 2], v0 = P[c] - P[a], v1 = P[c + 1] - P[a + 1], v2 = P[c + 2] - P[a + 2]; if (Math.hypot(u1 * v2 - u2 * v1, u2 * v0 - u0 * v2, u0 * v1 - u1 * v0) > least) J.push(I[i], I[i + 1], I[i + 2]); }
    const o = new pc.Mesh(parts[0].mesh.device); o.setPositions(P.subarray(0, m * 3)); o.setNormals(N.subarray(0, m * 3)); o.setColors32(Uint8Array.from(C.subarray(0, m * 4))); o.setIndices(J); o.update(); for (const a of [P, N, C, cnt, map]) City.free(a); return o;
  };
}
