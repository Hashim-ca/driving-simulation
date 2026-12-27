// In the page, before everything else: counts what one picture asks of the graphics chip, draw by draw, so that two builds can be held against each other without a clock.
//   WORK.count()   draws the picture that stands now twice and gives one row for every draw:
//     pass, thing, the two texts of its program (numbers into WORK.texts), corners after the chip's reuse, triangles (shape: how large they are and which parts of the shader their corners go through), pixels painted at their turn, pixels still in front at the end, see-through or pierced
(() => {
  // Parts of a shader that only some pixels go through: MARKS says where such a part begins (work.py fills it in). A second twin writes down who came by, four parts to a draw
  const proto = WebGL2RenderingContext.prototype, real = {}, texts = [], numbers = new Map(), sources = new WeakMap(), parts = new WeakMap(), W = window.WORK = { texts };
  const number = t => { let n = numbers.get(t); if (n === undefined) { numbers.set(t, n = texts.length); texts.push(t); } return n; };
  const wrap = (name, f) => { const o = real[name] = proto[name]; proto[name] = function (...a) { return f.call(this, o, a); }; };
  const context = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (kind, o) { return context.call(this, kind, kind === 'webgl2' ? { ...o, antialias: false } : o); }; // one sample a pixel can be counted
  wrap('shaderSource', function (o, a) { sources.set(a[0], a[1]); return o.apply(this, a); });
  wrap('attachShader', function (o, a) { const p = parts.get(a[0]) || {}; p[this.getShaderParameter(a[1], 0x8B4F) === 0x8B31 ? 'v' : 'f'] = sources.get(a[1]); parts.set(a[0], p); return o.apply(this, a); });
  let rows = null, mode = 0, thing = '?', pixels = null;
  wrap('clear', function (o, a) { if (mode === 4 && !this.getParameter(0x8CA6)) { if (a[0] & 0x100 && !W.wiped) { W.wiped = true; this.colorMask(true, true, true, true); this.clearColor(0, 0, 0, 0); return o.call(this, 0x4000); } if (W.wiped && !W.got) { W.got = new Uint8Array(W.box[2] * W.box[3] * 4); this.readPixels(...W.box, 0x1908, 0x1401, W.got); } return; } return o.call(this, mode === 2 && !this.getParameter(0x8CA6) ? a[0] & ~0x100 : a[0]); });
  wrap('invalidateFramebuffer', function (o, a) { if (!mode) return o.apply(this, a); });

  // the same corners, every pixel the same small number
  const twins = new Map(), PLAIN = '#version 300 es\nprecision highp float; out vec4 one; void main() { one = vec4(1.0 / 255.0); }';
  function twin(gl, p) {
    let t = twins.get(p);
    if (t === undefined) twins.set(p, t = link(gl, p, parts.get(p).v, PLAIN));
    return t;
  }
  function link(gl, p, vert, frag, keep) { // a program with the same places, uniforms and blocks as p
    const make = (kind, text) => { const s = gl.createShader(kind); real.shaderSource.call(gl, s, text); gl.compileShader(s); return s; }, q = gl.createProgram();
    real.attachShader.call(gl, q, make(0x8B31, vert)); real.attachShader.call(gl, q, make(0x8B30, frag));
    for (let i = 0, n = gl.getProgramParameter(p, 0x8B89); i < n; i++) { const a = gl.getActiveAttrib(p, i), at = gl.getAttribLocation(p, a.name); if (at >= 0) gl.bindAttribLocation(q, at, a.name); }
    if (keep) gl.transformFeedbackVaryings(q, keep, 0x8C8C);
    gl.linkProgram(q);
    if (!gl.getProgramParameter(q, 0x8B82)) { console.log('WORK twin: ' + gl.getProgramInfoLog(q) + gl.getAttachedShaders(q).map(x => gl.getShaderInfoLog(x)).join().slice(0, 300)); return null; }
    const t = { q, u: [] };
    for (let i = 0, n = gl.getProgramParameter(q, 0x8B86); i < n; i++) {
      const u = gl.getActiveUniform(q, i), base = u.name.replace(/\[0\]$/, '');
      for (let k = 0; k < u.size; k++) { const name = u.size > 1 ? `${base}[${k}]` : u.name, from = gl.getUniformLocation(p, name), to = gl.getUniformLocation(q, name); if (from && to) t.u.push([from, to, u.type]); }
    }
    for (let i = 0, n = gl.getProgramParameter(q, 0x8A36); i < n; i++) { const name = gl.getActiveUniformBlockName(q, i), k = gl.getUniformBlockIndex(p, name); gl.uniformBlockBinding(q, i, gl.getActiveUniformBlockParameter(p, k, 0x8A3F)); }
    return t;
  }
  const markTwins = new Map();
  function spots(text) { // the parts this text has, in groups of four
    const found = (window.MARKS || []).filter(m => new RegExp(m.at).test(text) && (!m.needs || new RegExp(m.needs).test(text))), out = [];
    for (let i = 0; i < found.length; i += 4) out.push(found.slice(i, i + 4));
    return out;
  }
  function marked(gl, p) {
    let L = markTwins.get(p);
    if (L) return L;
    const f = parts.get(p).f; L = [];
    for (const group of spots(f)) {
      let t = f; group.forEach((m, i) => { const set = ` wkHit.${'xyzw'[i]} = 1.0; `; t = m.wrap ? t.replace(new RegExp(m.at + '[^;]*;'), hit => `{${set}${hit}}`) : t.replace(new RegExp(m.at), hit => hit + set); });
      t = t.replace(/void main\s*\((void)?\)/, 'void wkMain()') + `\nvoid main() { wkMain(); ${/pcFragColor0/.test(t) ? 'pcFragColor0' : 'gl_FragColor'} = wkHit / 255.0; }`;
      const at = t.lastIndexOf('layout(location = 0) out'), end = at < 0 ? 0 : t.indexOf('\n', at); t = t.slice(0, end) + '\nhighp vec4 wkHit = vec4(0.0);\n' + t.slice(end);
      const q = link(gl, p, parts.get(p).v, t); if (q) L.push({ ...q, names: group.map(m => m.name) });
    }
    markTwins.set(p, L); return L;
  }
  const SET = { 0x1406: '1f', 0x8B50: '2fv', 0x8B51: '3fv', 0x8B52: '4fv', 0x1404: '1i', 0x8B53: '2iv', 0x8B54: '3iv', 0x8B55: '4iv', 0x8B56: '1i', 0x1405: '1ui', 0x8B5A: 'Matrix2fv', 0x8B5B: 'Matrix3fv', 0x8B5C: 'Matrix4fv' };
  function tell(gl, p, t) { for (const [from, to, type] of t.u) { const v = gl.getUniform(p, from), s = SET[type] || '1i'; if (s[0] === 'M') gl['uniform' + s](to, false, v); else gl['uniform' + s](to, v); } }

  function painted(gl, p, draw, least, t = parts.get(p) && twin(gl, p)) { // how many pixels this draw paints now; with a marked twin how many came by each of its parts
    const box = gl.getParameter(0x0BA2);
    if (!t) return -1;
    const was = [gl.isEnabled(0x0BE2), gl.getParameter(0x0B72), gl.getParameter(0x0C23), gl.getParameter(0x0C22), [0x80C9, 0x80C8, 0x80CB, 0x80CA].map(k => gl.getParameter(k)), gl.getParameter(0x8009), gl.getParameter(0x883D), gl.getParameter(0x0B74), gl.isEnabled(0x8037), gl.getParameter(0x8038), gl.getParameter(0x2A00), gl.isEnabled(0x0C11)];
    gl.useProgram(t.q); tell(gl, p, t); gl.colorMask(true, true, true, true); gl.disable(0x0C11); gl.clearColor(0, 0, 0, 0); real.clear.call(gl, 0x4000); if (was[11]) gl.enable(0x0C11);
    gl.enable(0x0BE2); gl.blendEquation(0x8006); gl.blendFunc(1, 1); gl.depthMask(false);
    if (least) { gl.depthFunc(0x0203); gl.enable(0x8037); gl.polygonOffset(-1, -2); }
    draw();
    const w = box[2], h = box[3]; if (!pixels || pixels.length < w * h * 4) pixels = new Uint8Array(w * h * 4);
    while (gl.getError()); gl.readPixels(box[0], box[1], w, h, 0x1908, 0x1401, pixels); let sum = 0; const each = [0, 0, 0, 0];
    if (gl.getError()) sum = -1; else if (t.names) for (let i = 0, n = w * h * 4; i < n; i++) each[i & 3] += pixels[i]; else for (let i = 0, n = w * h * 4; i < n; i += 4) sum += pixels[i];
    gl.useProgram(p); if (!was[0]) gl.disable(0x0BE2); gl.depthMask(was[1]); gl.colorMask(...was[2]); gl.clearColor(...was[3]); gl.blendFuncSeparate(was[4][0] === undefined ? 1 : gl.getParameter(0x80C9) && was[4][1], was[4][0], was[4][3], was[4][2]); gl.blendEquationSeparate(was[5], was[6]); gl.depthFunc(was[7]);
    if (!was[8]) gl.disable(0x8037); gl.polygonOffset(was[9], was[10]);
    return t.names ? each : sum;
  }

  function ways(gl, p, draw, least) { const out = {}; for (const t of marked(gl, p)) painted(gl, p, draw, least, t).forEach((n, i) => { if (t.names[i]) out[t.names[i]] = n; }); return out; }

  // What a shader has in hand at each pixel: `after` is a place in its text, `value` a vec4 between 0 and 1 to be read out there. Only of the things named, where they are in front
  const peeks = new Map();
  function peek(gl, p, draw) {
    let t = peeks.get(p);
    if (t === undefined) {
      const f = parts.get(p).f, k = f.lastIndexOf('layout(location = 0) out'), end = f.indexOf('\n', k);
      let g = f.slice(0, end) + '\nhighp vec4 wkHit = vec4(0.0);\n' + f.slice(end);
      g = g.includes(W.after) ? g.replace(W.after, () => W.after + ` wkHit = ${W.value}; `).replace(/void main\s*\((void)?\)/, 'void wkMain()') + '\nvoid main() { wkMain(); pcFragColor0 = wkHit; }' : null;
      peeks.set(p, t = g && link(gl, p, parts.get(p).v, g));
    }
    if (!t) return;
    const was = [gl.isEnabled(0x0BE2), gl.getParameter(0x0B74), gl.getParameter(0x0B72), gl.getParameter(0x0C23)];
    gl.useProgram(t.q); tell(gl, p, t); gl.disable(0x0BE2); gl.depthFunc(0x0203); gl.depthMask(false); gl.colorMask(true, true, true, true); gl.enable(0x8037); gl.polygonOffset(-1, -2);
    draw();
    gl.disable(0x8037); gl.useProgram(p); if (was[0]) gl.enable(0x0BE2); gl.depthFunc(was[1]); gl.depthMask(was[2]); gl.colorMask(...was[3]);
  }
  W.peek = (after, value, only, x, y, w, h) => { // x, y from the lower left
    if (W.after !== after || W.value !== value) { peeks.clear(); W.after = after; W.value = value; }
    W.only = new RegExp(only); W.box = [x, y, w, h];
    W.count(3);
    return Array.from(W.got);
  };

  // corners the chip works out: a small memory of the last 32, as in every phone
  const reuse = new WeakMap();
  function corners(gl, type, at, count) {
    const b = gl.getParameter(0x8895); if (!b) return count; let M = reuse.get(b); if (!M) reuse.set(b, M = new Map()); const key = at + ':' + count; let n = M.get(key); if (n !== undefined) return n;
    const T = type === 0x1405 ? Uint32Array : type === 0x1403 ? Uint16Array : Uint8Array, I = new T(count), was = gl.getParameter(0x8F36); gl.bindBuffer(0x8F36, b); gl.getBufferSubData(0x8F36, at, I); gl.bindBuffer(0x8F36, was);
    const last = new Map(); n = 0; for (let i = 0; i < count; i++) { const v = I[i], s = last.get(v); if (s === undefined || n - s >= 32) { last.set(v, n); n++; } } M.set(key, n); return n;
  }
  // Where every corner of a draw lands and which of the marked parts of the corner shader it goes through, written into a buffer by the chip itself. `at`: the pieces of the index list,
  // times: how many of them are drawn. Sizes of triangles are given in points of a picture of PHONE. Gives {ways: share of the corners in each part, out, back, near, size: [...]}
  const PHONE = [880, 1680], STEPS = [.25, 1, 2, 4, 16], shapes = new Map(), lists = new WeakMap();
  function shapeTwin(gl, p) {
    let t = shapes.get(p); if (t !== undefined) return t;
    let v = parts.get(p).v; const marks = (window.CORNERS || []).filter(m => new RegExp(m.at).test(v)).slice(0, 8);
    marks.forEach((m, i) => { v = v.replace(new RegExp(m.at), hit => hit + ` wk${i >> 2}.${'xyzw'[i & 3]} = 1.0; `); });
    const k = v.search(/\n[ \t]*(varying|centroid|flat|attribute|uniform|layout|in|out|vec[234]|float)\b/); v = v.slice(0, k) + '\nout highp vec4 wk0; out highp vec4 wk1;' + v.slice(k); v = v.replace(/void main\s*\((void)?\)\s*\{/, hit => hit + ' wk0 = vec4(0.0); wk1 = vec4(0.0); ');
    t = link(gl, p, v, PLAIN, ['gl_Position', 'wk0', 'wk1']); if (t) t.names = marks.map(m => m.name); shapes.set(p, t); return t;
  }
  function shape(gl, p, type, at, times) {
    const b = gl.getParameter(0x8895), t = shapeTwin(gl, p); if (!b || !t) return null;
    const size = type === 0x1405 ? 4 : type === 0x1403 ? 2 : 1, T = size === 4 ? Uint32Array : size === 2 ? Uint16Array : Uint8Array;
    let I = lists.get(b); if (!I) { const was = gl.getParameter(0x8F36); gl.bindBuffer(0x8F36, b); I = new Uint8Array(gl.getBufferParameter(0x8F36, 0x8764)); gl.getBufferSubData(0x8F36, 0, I); gl.bindBuffer(0x8F36, was); I = new T(I.buffer, 0, I.length / size | 0); lists.set(b, I); }
    let lo = 1e9, hi = 0; for (const [o, n] of at) for (let i = o / size, e = i + n; i < e; i++) { if (I[i] < lo) lo = I[i]; if (I[i] > hi) hi = I[i]; }
    const n = hi - lo + 1, out = gl.createBuffer(), F = new Float32Array(n * times * 12), tf = gl.createTransformFeedback(); gl.useProgram(t.q); tell(gl, p, t);
    gl.bindTransformFeedback(0x8E22, tf); gl.bindBuffer(0x8C8E, out); gl.bufferData(0x8C8E, F.byteLength, 0x88E1); gl.bindBufferBase(0x8C8E, 0, out); gl.enable(0x8C89); gl.beginTransformFeedback(0);
    real.drawArraysInstanced.call(gl, 0, lo, n, times); gl.endTransformFeedback(); gl.disable(0x8C89); gl.bindBufferBase(0x8C8E, 0, null); gl.bindTransformFeedback(0x8E22, null);
    gl.bindBuffer(0x8C8E, out); gl.getBufferSubData(0x8C8E, 0, F); gl.bindBuffer(0x8C8E, null); gl.deleteBuffer(out); gl.deleteTransformFeedback(tf); gl.useProgram(p);
    if (soup) { const V = new Float32Array(n * times * 4); for (let i = 0, m = n * times; i < m; i++) for (let k = 0; k < 4; k++) V[i * 4 + k] = F[i * 12 + k]; const L = []; for (const [o, m] of at) for (let i = o / size, e = i + m; i < e; i++) L.push(I[i] - lo); soup.push({ row: rows.length - 1, V, n, times, L: Uint32Array.from(L), cull: gl.isEnabled(0x0B44) ? (gl.getParameter(0x0B46) === 0x0901 ? 1 : -1) * (gl.getParameter(0x0B45) === 0x0405 ? 1 : -1) : 0 }); }
    const R = { ways: {}, out: 0, back: 0, near: 0, size: [0, 0, 0, 0, 0, 0] }, hits = new Float64Array(8); let count = 0; const cull = gl.isEnabled(0x0B44), turn = (gl.getParameter(0x0B46) === 0x0901 ? 1 : -1) * (gl.getParameter(0x0B45) === 0x0405 ? 1 : -1), seen = new Uint8Array(n);
    for (const [o, m] of at) for (let i = o / size, e = i + m; i < e; i++) seen[I[i] - lo] = 1;
    for (let q = 0; q < times; q++) {
      const base = q * n * 12; for (let i = 0; i < n; i++) if (seen[i]) { count++; for (let k = 0; k < t.names.length; k++) hits[k] += F[base + i * 12 + 4 + k]; }
      for (const [o, m] of at) for (let i = o / size, e = i + m; i < e; i += 3) {
        const a = base + (I[i] - lo) * 12, b = base + (I[i + 1] - lo) * 12, c = base + (I[i + 2] - lo) * 12, A = [a, b, c], w = A.map(k => F[k + 3]);
        if ([0, 1].some(x => A.every((k, j) => F[k + x] > w[j]) || A.every((k, j) => F[k + x] < -w[j])) || A.every((k, j) => F[k + 2] > w[j]) || A.every((k, j) => F[k + 2] < -w[j])) { R.out++; continue; }
        if (w.some(x => x <= 1e-6)) { R.near++; continue; }
        const X = A.map((k, j) => F[k] / w[j] * PHONE[0] / 2), Y = A.map((k, j) => F[k + 1] / w[j] * PHONE[1] / 2), s = ((X[1] - X[0]) * (Y[2] - Y[0]) - (X[2] - X[0]) * (Y[1] - Y[0])) / 2;
        if (cull && s * turn <= 0) { R.back++; continue; } let g = 0; while (g < 5 && Math.abs(s) >= STEPS[g]) g++; R.size[g]++;
      }
    }
    t.names.forEach((k, i) => { R.ways[k] = hits[i] / Math.max(1, count); }); return R;
  }
  // A chip shades blocks of 2 x 2 points, and each block once for every triangle that shows in it, even if it is a speck: four points of work for one that is hardly there. So: all solid triangles of
  // the picture into a depth buffer of PHONE with four samples a point, then for each triangle the blocks in which at least one sample of it is in front. Gives rows[i].blocks
  let soup = null;
  function blocks() {
    const W4 = PHONE[0] * 2, H4 = PHONE[1] * 2, Z = new Float32Array(W4 * H4).fill(2), mark = new Uint32Array((PHONE[0] >> 1) * (PHONE[1] >> 1)), BW = PHONE[0] >> 1; let id = 0;
    const flat = (A, B, C, cull, put) => { // corners as x, y in samples, depth
      const s = (B[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (B[1] - A[1]); if (!s || cull && s * cull <= 0) return 0; if (s < 0) { const t = B; B = C; C = t; } const S = Math.abs(s);
      const x0 = Math.max(0, Math.ceil(Math.min(A[0], B[0], C[0]) - .5)), x1 = Math.min(W4 - 1, Math.floor(Math.max(A[0], B[0], C[0]) - .5)), y0 = Math.max(0, Math.ceil(Math.min(A[1], B[1], C[1]) - .5)), y1 = Math.min(H4 - 1, Math.floor(Math.max(A[1], B[1], C[1]) - .5));
      let hit = 0; const E = [[A, B], [B, C], [C, A]].map(([p, q]) => [p[1] - q[1], q[0] - p[0], p[0] * q[1] - q[0] * p[1]]); id++;
      for (let y = y0; y <= y1; y++) { let l = x0, r = x1; const Y = y + .5; for (const [a, b, c] of E) { const v = b * Y + c; if (Math.abs(a) < 1e-12) { if (v < 0) { l = 1; r = 0; } } else { const x = -v / a - .5; if (a > 0) l = Math.max(l, Math.ceil(x - 1e-6)); else r = Math.min(r, Math.floor(x + 1e-6)); } }
        for (let x = l; x <= r; x++) { const X = x + .5, u = (E[1][0] * X + E[1][1] * Y + E[1][2]) / S, v = (E[2][0] * X + E[2][1] * Y + E[2][2]) / S, z = u * A[2] + v * B[2] + (1 - u - v) * C[2], o = y * W4 + x; if (put) { if (z < Z[o]) Z[o] = z; } else if (z <= Z[o] + 2e-6) { const k = (y >> 2) * BW + (x >> 2); if (mark[k] !== id) { mark[k] = id; hit++; } } } } return hit; };
    const tri = (V, a, b, c, cull, put) => { // cut at the eye
      const P = [a, b, c].map(i => [V[i * 4], V[i * 4 + 1], V[i * 4 + 2], V[i * 4 + 3]]); if ([0, 1].some(k => P.every(p => p[k] > p[3]) || P.every(p => p[k] < -p[3])) || P.every(p => p[2] < -p[3])) return 0;
      const N = []; for (let i = 0; i < 3; i++) { const p = P[i], q = P[(i + 1) % 3], dp = p[2] + p[3], dq = q[2] + q[3]; if (dp >= 0) N.push(p); if (dp >= 0 !== dq >= 0) { const t = dp / (dp - dq); N.push(p.map((v, k) => v + (q[k] - v) * t)); } }
      const S = N.map(p => { const w = Math.max(p[3], 1e-6); return [(p[0] / w + 1) / 2 * W4, (p[1] / w + 1) / 2 * H4, p[2] / w]; }); let hit = 0; for (let i = 1; i + 1 < S.length; i++) hit += flat(S[0], S[i], S[i + 1], cull, put); return hit; };
    const solid = q => { const r = rows[q.row]; return !(r.blend || r.cover && !(W.solid && W.solid.test(r.thing)) || /\bdiscard\b/.test(texts[r.f]) && !(W.solid && W.solid.test(r.thing))); }, each = (q, f) => { let sum = 0; for (let t = 0; t < q.times; t++) for (let i = 0; i < q.L.length; i += 3) sum += f(q.L[i] + t * q.n, q.L[i + 1] + t * q.n, q.L[i + 2] + t * q.n); return sum; };
    const S = soup.filter(q => rows[q.row].pass === 'picture'); for (const q of S) if (solid(q)) each(q, (a, b, c) => tri(q.V, a, b, c, q.cull, true)); for (const q of S) rows[q.row].blocks = each(q, (a, b, c) => tri(q.V, a, b, c, q.cull, false));
  }
  const three = (m, n) => m === 4 ? n / 3 : m === 5 || m === 6 ? Math.max(0, n - 2) : 0;

  function draw(gl, go, count, triangles, list) {
    if (!mode) return go();
    if (mode === 4) { if (!gl.getParameter(0x8CA6) && W.only.test(thing)) peek(gl, gl.getParameter(0x8B8D), go); return; }
    if (mode === 3) return go();
    const fb = gl.getParameter(0x8CA6), p = gl.getParameter(0x8B8D), t = parts.get(p), dev = SOMA.app.graphicsDevice, pass = fb ? dev.renderTarget && dev.renderTarget.name || 'other' : 'picture', depthOnly = fb && gl.checkFramebufferStatus(0x8D40) === 0x8CD5 && !gl.getFramebufferAttachmentParameter(0x8D40, 0x8CE0, 0x8CD0);
    if (mode === 1) rows.push({ pass, thing, v: number(t.v), f: number(t.f), corners: count(), triangles, painted: depthOnly ? -2 : painted(gl, p, go, false), blend: gl.isEnabled(0x0BE2), cover: dev.alphaToCoverage, front: -1 });
    if (mode === 1 && list) { const r = rows[rows.length - 1]; if (r.triangles) r.shape = shape(gl, p, ...list()); }
    if (mode === 1 && !depthOnly) { const r = rows[rows.length - 1]; if (r.painted > 0) { const now = r.blend || r.cover || /\bdiscard\b/.test(t.f); if (now) r.ways = ways(gl, p, go, false); } }
    if (mode === 2) { const r = rows[W.at++]; if (r && r.v === number(t.v) && r.thing === thing && r.pass === pass) { if (!fb) { r.front = painted(gl, p, go, true); if (!r.ways && r.front > 0) r.ways = ways(gl, p, go, true); } } else W.lost++; return; }
    return go();
  }
  wrap('drawElements', function (o, a) { return draw(this, () => o.apply(this, a), () => corners(this, a[2], a[3], a[1]), three(a[0], a[1]), a[0] === 4 && (() => [a[2], [[a[3], a[1]]], 1])); });
  wrap('drawArrays', function (o, a) { return draw(this, () => o.apply(this, a), () => a[2], three(a[0], a[2])); });
  wrap('drawElementsInstanced', function (o, a) { return draw(this, () => o.apply(this, a), () => corners(this, a[2], a[3], a[1]) * a[4], three(a[0], a[1]) * a[4], a[0] === 4 && (() => [a[2], [[a[3], a[1]]], a[4]])); });
  wrap('drawArraysInstanced', function (o, a) { return draw(this, () => o.apply(this, a), () => a[2] * a[3], three(a[0], a[2]) * a[3]); });
  const many = new WeakSet();
  wrap('getExtension', function (o, a) {
    const e = o.apply(this, a), gl = this;
    if (e && /multi_draw$/.test(a[0]) && !many.has(e)) {
      many.add(e); const E = e.multiDrawElementsWEBGL.bind(e), A = e.multiDrawArraysWEBGL.bind(e), I = e.multiDrawElementsInstancedWEBGL.bind(e);
      e.multiDrawElementsWEBGL = (...a) => draw(gl, () => E(...a), () => { let n = 0; for (let i = 0; i < a[6]; i++) n += corners(gl, a[3], a[4][a[5] + i], a[1][a[2] + i]); return n; }, (() => { let n = 0; for (let i = 0; i < a[6]; i++) n += a[1][a[2] + i] / 3; return n; })(), a[0] === 4 && (() => [a[3], Array.from({ length: a[6] }, (_, i) => [a[4][a[5] + i], a[1][a[2] + i]]), 1]));
      e.multiDrawArraysWEBGL = (...a) => draw(gl, () => A(...a), () => 0, 0);
      e.multiDrawElementsInstancedWEBGL = (...a) => draw(gl, () => I(...a), () => { let n = 0; for (let i = 0; i < a[8]; i++) n += corners(gl, a[3], a[4][a[5] + i], a[1][a[2] + i]) * a[6][a[7] + i]; return n; }, (() => { let n = 0; for (let i = 0; i < a[8]; i++) n += a[1][a[2] + i] / 3 * a[6][a[7] + i]; return n; })(), a[0] === 4 && (() => [a[3], Array.from({ length: a[8] }, (_, i) => [a[4][a[5] + i], a[1][a[2] + i]]), a[6][a[7]]]));
    }
    return e;
  });

  W.count = (how = 1) => {
    const app = SOMA.app, dev = app.graphicsDevice, set = dev.setVertexBuffer, own = new Map(), list = [];
    for (const l of app.scene.layers.layerList) for (const m of [...l.meshInstances, ...l.shadowCasters]) list.push(m);
    const name = m => { const k = Object.keys(City.mats).find(k => City.mats[k] === m.material), n = []; for (let e = m.node; e && n.length < 2; e = e.parent) if (e.name && !/^(Untitled|root)/i.test(e.name)) n.push(e.name); return ((k ? k.replace(/^f_.*/, 'f_*') : m.material && m.material.name !== 'Untitled' && m.material.name || '') + '@' + n.join('<')).replace(/person[^@<]*/, 'person').replace(/^@?p\d+/, 'person').replace(/\d+/g, '#'); };
    for (const m of new Set(list)) if (m.mesh && m.mesh.vertexBuffer) own.set(m.mesh.vertexBuffer, name(m));
    dev.setVertexBuffer = function (v) { const n = own.get(v); if (n) thing = n; else if (!(v && v.format && v.format.instancing)) thing = 'other'; return set.call(this, v); };
    rows = []; W.at = W.lost = 0;
    try { W.got = null; W.wiped = false; soup = how === 1 ? [] : null; mode = how; app.render(); if (soup) { const s = soup; mode = 0; blocks(); soup = null; } mode = how + 1; app.render(); } finally { mode = 0; delete dev.setVertexBuffer; }
    soup = null; return { rows, lost: W.lost + rows.length - W.at };
  };
})();
