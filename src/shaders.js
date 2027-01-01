// Shaders: the programs for the graphics chip, begun early and made once each.
//
//   Shaders.attach(device, data)   before the first shader is made; data: a promise of shaders.json, or null
//   Shaders.early()                generator for the time while the city is built. One step now and then: it never holds the page for long, and it may stop anywhere.
//                                  It gives 1 if there is nothing to do but wait for the chip, 2 if the file is not here yet
//   Shaders.hurry = true            nothing else is left to do: early() no longer makes way
//   Shaders.done()                 after the warm-up: throws away what only the start needs
//
// Safari hands compileShader and linkProgram to its graphics process and goes on at once; only a question (is it linked? where is this uniform?) waits, and then for all that was
// sent before. The chip's own code for a program is made later still, at its first draw, and one after the other. So as soon as the engine stands, the finished texts of all programs
// are sent off (shaders.json, written by scripts/shaders.py), and then each is drawn with once, a triangle without any size into a hidden picture of the same format, while the page
// is busy with the city. When the engine asks for a program it gets the ready one, but only if its two texts and the places of the attributes are the same letter by letter;
// everything else is made as ever. So a stale file costs time and nothing else.
// In Safari every question waits until the graphics process has done all that was sent before, the making of a program's code too, a fifth of a second each on a phone that saves its battery. Asked in
// between, the page stood still with it, and city, people and cars stood behind. So there all questions come first; then the draws go off at the rate the chip was seen to take them (each), a second's
// worth ahead, and only every twelfth is waited for, when it should be through. Not all at once: pictures sent after them would pile up in memory.
// The engine also makes a program anew for every material, even if the texts are the same: 19 of 119. They now share one, and with it the engine's memory of what its uniforms hold.
const Shaders = { cost: [], each: 0, made: 0, taken: 0, shared: 0, drawn: 0 }; if (typeof window !== 'undefined') window.Shaders = Shaders;
{
  let dev, gl, proto = null, make, ask, D = null, none = false, lost = false, free = false, zero = null, blocks = null; const L = new Map(), targets = new Map(), vid = new Map(), fid = new Map(), own = new Set(); // L: programs by their texts
  const COMPLETE = 0x91B1, key = (v, f, places) => v + '|' + f + '|' + Object.keys(places).sort().map(n => n + places[n]).join(), id = (M, t) => { let i = M.get(t); if (i === undefined) M.set(t, i = M.size); return i; };

  Shaders.attach = (device, data) => {
    dev = device; gl = dev.gl; const o = dev.createShaderImpl; dev.canvas.addEventListener('webglcontextlost', () => { lost = true; forget(); });
    try { proto = Object.getPrototypeOf(o.call(dev, { device: { gl: { isContextLost: () => true } }, definition: { vshader: '', fshader: '' } })); if (!['link', 'finalize', 'destroy', 'loseContext', '_compileShaderSource'].every(k => typeof proto[k] === 'function')) proto = null; } catch { proto = null; }
    if (proto) sharing(); none = !proto || !data; if (!none) data.then(d => { if (d.mark === window.SHADERMARK) { outputs(d.lines, dev.maxColorAttachments, /^(osx|ios)$/.test(pc.platform.name)); D = d; } else none = true; }).catch(() => { none = true; });
  };
  const tidy = t => t && t.replace(/\n\s*\n+/g, '\n'); // two of the shadow programs differed by one empty line
  // What only throws a shadow needs a place and nothing else, but the engine's texts carry the names of all it might look up: five programs that did the same differed in those. If nothing is
  // cut out, the points' half is one line, and the corners' half loses the lists and numbers it never reads
  const bare = p => {
    let v = p._vsource, f = p._fsource; const i = f ? f.indexOf('#define gl_FragColor') : -1; if (!v || i < 0 || !/#define SHADOW_PASS\b/.test(f) || /\bdiscard\b|gl_FragDepth/.test(f) || !/gl_FragColor = vec4\(1\.0\);\s*\}\s*$/.test(f)) return;
    p._fsource = f.slice(0, f.indexOf('\n', i) + 1) + 'precision highp float;\nvoid main(void) { gl_FragColor = vec4(1.0); }\n'; const often = n => v.split(new RegExp(`\\b${n}\\b`)).length - 1;
    v = v.replace(/layout\(std140\) uniform ub_material \{([^}]*)\};\n/, (all, names) => names.match(/\w+(?=(\[\w+\])?;)/g).some(n => often(n) > 1) ? all : ''); v = v.replace(/^[ \t]*uniform \w+(?: \w+)? (\w+)(\[\w+\])?;\n/gm, (all, n) => often(n) > 1 ? all : ''); if (often('LT_FREE') === 1) v = v.replace(/^#define LT_FREE.*\n/m, ''); p._vsource = v;
  };
  const forget = () => { L.clear(); vid.clear(); fid.clear(); targets.clear(); D = null; };

  // The engine's own steps, run against a stand-in for the chip that listens or answers from the file
  const names = def => { const places = {}; let xfb = false; return { places, get xfb() { return xfb; }, gl: { isContextLost: () => false, createProgram: () => ({}), attachShader() { }, bindAttribLocation(_, l, n) { places[n] = l; }, transformFeedbackVaryings() { xfb = true; }, linkProgram() { } } }; };
  function sharing() {
    const { link, finalize, destroy, loseContext, _compileShaderSource: compile } = proto;
    proto._compileShaderSource = function () { return null; }; // the texts are kept (_vsource, _fsource) and looked at in link
    proto.link = function (device, shader) {
      if (this.glProgram || gl.isContextLost()) return; this._vsource = tidy(this._vsource); this._fsource = tidy(this._fsource); bare(this); const say = names(); if (!shader.definition.useTransformFeedback) link.call(this, { gl: say.gl, _shaderStats: {} }, shader); const real = () => { this.glProgram = null; this.glVertexShader = compile.call(this, device, this._vsource, true); this.glFragmentShader = compile.call(this, device, this._fsource, false); link.call(this, device, shader); Shaders.made++; };
      if (shader.definition.useTransformFeedback || free) return real(); lost = false;
      const k = key(id(vid, this._vsource), id(fid, this._fsource), say.places); let r = L.get(k); if (r) { this.glProgram = r.program; if (r.n) Shaders.shared++; else Shaders.taken++; } else { real(); L.set(k, r = { program: this.glProgram, n: 0, k }); }
      r.n++; this.rec = r;
    };
    proto.finalize = function (device, shader) {
      const r = this.rec; if (!r) return finalize.call(this, device, shader); if (gl.isContextLost()) return true;
      if (!r.found) { const ok = r.table ? ask(r) : finalize.call(this, device, shader); if (!ok) return false; if (!r.table) r.found = { uniforms: this.uniforms, samplers: this.samplers, attributes: new Map(shader.attributes) }; }
      this.uniforms = r.found.uniforms; this.samplers = r.found.samplers; shader.attributes.clear(); for (const [l, n] of r.found.attributes) shader.attributes.set(l, n); if (free) this._vsource = this._fsource = null; return shader.ready = true;
    };
    proto.destroy = function (shader) { const r = this.rec; if (r && --r.n > 0) { this.glProgram = null; this.rec = null; return; } if (r && L.get(r.k) === r) L.delete(r.k); this.rec = null; destroy.call(this, shader); };
    proto.loseContext = function () { this.rec = null; loseContext.call(this); };
    // Uniforms and attributes of a program from the file. Safari before 26.4 answers each question about one of them with a trip to the graphics process, 16 000 trips in all;
    // the names, kinds and sizes are known, so only the 1 500 places are asked for. If the count is not what the file says, the program is asked for everything
    ask = r => {
      const t = r.table, p = r.program, n = t.u.length / 3; if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return !!(r.table = null);
      const same = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) === t.all && gl.getProgramParameter(p, gl.ACTIVE_ATTRIBUTES) === t.l.length, stub = { glProgram: p, uniforms: [], samplers: [] }, sh = { definition: { attributes: Object.fromEntries(Object.keys(t.a).map(k => [k, k])) }, attributes: new Map() };
      const G = same ? { isContextLost: () => false, LINK_STATUS: 1, ACTIVE_ATTRIBUTES: 2, ACTIVE_UNIFORMS: 3, ACTIVE_UNIFORM_BLOCKS: 4, getProgramParameter: (_, w) => w === 1 ? true : w === 2 ? t.l.length : w === 3 ? n : gl.getProgramParameter(p, gl.ACTIVE_UNIFORM_BLOCKS), getActiveAttrib: (_, i) => ({ name: t.l[i] }), getAttribLocation: (_, k) => t.a[k], getActiveUniform: (_, i) => ({ name: t.u[i * 3], type: t.u[i * 3 + 1], size: t.u[i * 3 + 2] }), getUniformLocation: (_, k) => { const l = gl.getUniformLocation(p, k); if (!l) r.odd = 1; return l; }, getActiveUniformBlockName: (_, i) => gl.getActiveUniformBlockName(p, i), uniformBlockBinding: (_, i, b) => gl.uniformBlockBinding(p, i, b) } : gl;
      let ok = finalize.call(stub, same ? { gl: G, _samplerTypes: dev._samplerTypes, pcUniformType: dev.pcUniformType, scope: dev.scope, _shaderStats: {} } : dev, sh); if (r.odd) { stub.uniforms = []; stub.samplers = []; ok = finalize.call(stub, dev, sh); Shaders.odd = (Shaders.odd || 0) + 1; }
      if (ok) r.found = { uniforms: stub.uniforms, samplers: stub.samplers, attributes: sh.attributes }; return ok;
    };
    make = (type, text) => { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); return s; };
  }

  // A cache captured on another GPU can have four, six or eight colour attachments.
  // Match PlayCanvas's defines and output locations on this device, including Apple's removal of unused outputs.
  function outputs(lines, count, apple) {
    const declarations = [], locations = [];
    for (let i = 0; i < count; i++) {
      declarations.push(`#define COLOR_ATTACHMENT_${i}`, `#define outType_${i} vec4`);
      if (i && i < 8 && !apple) locations.push(`layout(location = ${i}) out highp outType_${i} pcFragColor${i};`);
    }
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      if (l === '#define COLOR_ATTACHMENT_0') lines[i] = declarations.join('\n');
      else if (l.startsWith('#define COLOR_ATTACHMENT_') || l.startsWith('#define outType_')) lines[i] = null;
      else if (l === '@colours') lines[i] = locations.length ? locations.join('\n') : null;
    }
  }
  function text(i) { // a text of the file as this device has it: what it can do stands in a few lines at the top
    const R = D.texts[i], out = [];
    for (let k = 0; k < R.length; k += 2) for (let j = R[k], e = j + R[k + 1]; j < e; j++) {
      const l = D.lines[j];
      if (l === null) continue;
      if (l.charCodeAt(0) !== 64) out.push(l);
      else if (l === '@caps') dev.capsDefines.forEach((v, n) => out.push(`#define ${n} ${v}`.trimEnd()));
      else if (l === '@multi' && dev.supportsMultiDraw) out.push('#extension GL_ANGLE_multi_draw : enable');
    }
    return out.join('\n');
  }
  function target(t) { // a small picture of the same format as the one the program will draw to
    const k = JSON.stringify(t); let f = targets.get(k); if (f !== undefined) return f; if (t === 0) return targets.set(k, null).get(k); f = gl.createFramebuffer(); dev.setFramebuffer(f); f.rb = [];
    const one = (at, fmt) => { const r = gl.createRenderbuffer(); f.rb.push(r); gl.bindRenderbuffer(gl.RENDERBUFFER, r); if (t.s > 1) gl.renderbufferStorageMultisample(gl.RENDERBUFFER, Math.min(t.s, dev.maxSamples), fmt, 4, 4); else gl.renderbufferStorage(gl.RENDERBUFFER, fmt, 4, 4); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at, gl.RENDERBUFFER, r); };
    t.c.forEach((c, i) => one(gl.COLOR_ATTACHMENT0 + i, c)); if (t.d) one(t.ds ? gl.DEPTH_STENCIL_ATTACHMENT : gl.DEPTH_ATTACHMENT, t.d); if (!t.c.length) { gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); } gl.bindRenderbuffer(gl.RENDERBUFFER, null); targets.set(k, f); return f;
  }
  function draw(r, [, , blend, cover, to, mode, inst, A]) { // three points at one spot: the chip makes its code for this program, this format and this layout of points, and paints nothing
    const was = [null /* the one before may be gone by now; every pass binds its own */, dev.alphaToCoverage, dev.vx, dev.vy, dev.vw, dev.vh, dev.sx, dev.sy, dev.sw, dev.sh], old = dev.blendState.clone(), f = target(to); if (!f) return;
    if (!zero) { zero = [0, 1, 2].map(() => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, 4096, gl.STATIC_DRAW); return b; }); blocks = gl.createBuffer(); gl.bindBuffer(gl.UNIFORM_BUFFER, blocks); gl.bufferData(gl.UNIFORM_BUFFER, 16384, gl.STATIC_DRAW); }
    dev.setFramebuffer(f); dev.setViewport(0, 0, 4, 4); dev.setScissor(0, 0, 4, 4); const b = old.clone(); b.attachment0 = blend; b._keyDirty = true; dev.setBlendState(b); dev.setAlphaToCoverage(!!cover);
    gl.useProgram(r.program); dev.shader = null; let u = 0; for (const s of r.found.samplers) { const n = r.sizes.get(s.scopeId.name) || 1; if (n > 1 || s.scopeId.name.endsWith(']')) { gl.uniform1iv(s.locationId, Array.from({ length: n }, () => u++)); } else { gl.uniform1i(s.locationId, s.slot = u++); } }
    // A warm-up draw needs no image. A 2D texture left by the loader may not match a shadow sampler (WebGL 2, "A sampler type must match the internal texture format").
    const slot = dev.targetToSlot[gl.TEXTURE_2D];
    for (let i = 0; i < u; i++) if (dev.textureUnits[i][slot]) { dev.activeTexture(i); gl.bindTexture(gl.TEXTURE_2D, null); dev.textureUnits[i][slot] = null; }
    for (let i = 0; i < 4; i++) gl.bindBufferBase(gl.UNIFORM_BUFFER, i, blocks);
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao); for (let i = 0; i < A.length; i += 9) { const [l, size, type, norm, stride, off, div, buf, int] = A.slice(i, i + 9); gl.bindBuffer(gl.ARRAY_BUFFER, zero[buf]); if (int) gl.vertexAttribIPointer(l, size, type, stride, off); else gl.vertexAttribPointer(l, size, type, !!norm, stride, off); gl.enableVertexAttribArray(l); if (div) gl.vertexAttribDivisor(l, div); }
    if (inst) gl.drawArraysInstanced(mode, 0, 3, 1); else gl.drawArrays(mode, 0, 3);
    gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, null); gl.deleteVertexArray(vao); dev.boundVao = null; dev.setBlendState(old); dev.setAlphaToCoverage(was[1]); dev.setFramebuffer(was[0]); dev.setViewport(...was.slice(2, 6)); dev.setScissor(...was.slice(6)); Shaders.drawn++;
  }

  Shaders.early = function* () {
    while (!D) { if (none || lost || free) return; yield 2; } const par = !!dev.extParallelShaderCompile, bit = Math.min(innerWidth, innerHeight) < 620 ? 1 : 2 /* phone or big screen, as in main.js */; lost = false;
    const pipes = new Map(); for (const p of D.pipes) if (p[0] & bit) pipes.has(p[1]) ? pipes.get(p[1]).push(p) : pipes.set(p[1], [p]); const vs = new Map(), fs = new Map(), todo = D.progs.map((q, i) => ({ q, i })).filter(e => e.q[0] & bit), sent = [];
    let room = 6, rest = 0, gap = 24, mark = null, each = 0, due = 0, since = 0; const ready = []; const apple = /Apple/.test(navigator.vendor); /* in Safari even a fence is a question that waits, so there the clock decides */ const now = () => performance.now(), over = () => lost || !D || free;
    for (let at = 0; at < todo.length || sent.length || ready.length;) {
      if (over()) return;
      if (at < todo.length && (apple || sent.length < room)) {
        const { q, i } = todo[at++], [, v, f, a, u, all, l] = q, V = text(v), F = text(f), k = key(id(vid, V), id(fid, F), a); if (L.has(k)) { yield; continue; }
        if (!vs.has(v)) vs.set(v, make(gl.VERTEX_SHADER, V)); if (!fs.has(f)) fs.set(f, make(gl.FRAGMENT_SHADER, F)); const p = gl.createProgram(); gl.attachShader(p, vs.get(v)); gl.attachShader(p, fs.get(f)); for (const n in a) gl.bindAttribLocation(p, a[n], n); gl.linkProgram(p);
        const r = { i, program: p, parts: [vs.get(v), fs.get(f)], n: 0, k, table: { u, all, l, a }, sizes: new Map(), pipes: pipes.get(i) || [] }; for (let j = 0; j < u.length; j += 3) r.sizes.set(u[j], u[j + 2]); L.set(k, r); own.add(r); sent.push(r); if (at === todo.length) D.lines = D.texts = null; yield; continue;
      }
      if (!sent.length) { // Safari: all is asked, now the draws. due: when the chip should be through with what it has
        const t = now(), slow = Shaders.drawn < 3 || since >= 12 || Shaders.hurry /* nobody waits for the page then, and each one's time is known */; if (!Shaders.hurry && each && due - t > (slow ? 0 : 1000)) { yield 1; continue; }
        const r = ready[0]; draw(r, r.pipes.shift()); gl.flush(); if (!r.pipes.length) ready.shift(); since++;
        if (slow) { gl.getProgramParameter(r.program, gl.ACTIVE_UNIFORM_BLOCKS); /* LINK_STATUS is known to the page, this one is not */ const w = now() - t; if (Shaders.hurry) Shaders.cost.push([r.i, w]); each = !each ? w : w < each ? (each + w) / 2 : Math.min(500, each + (w - each) / since); each = Math.max(2, each); Shaders.each = each; since = 0; due = now(); } else due = Math.max(due, t) + each;
        yield; continue;
      }
      if (now() < rest) { yield 1; continue; } if (mark) { if (gl.getSyncParameter(mark, gl.SYNC_STATUS) !== gl.SIGNALED && now() < rest + 3000) { yield 1; continue; } gl.deleteSync(mark); mark = null; }
      const r = sent[0], t = now(); if (par && !gl.getProgramParameter(r.program, COMPLETE)) { const w = now() - t; rest = now() + (apple ? Math.max(8, Math.min(400, w * 3)) /* the question itself had to wait: the next one later */ : 8); if (w > 12) room = Math.max(3, room - 1); else room = Math.min(16, room + 1); yield 1; continue; }
      if (over()) return; if (!r.found && !ask(r)) { L.delete(r.k); own.delete(r); sent.shift(); yield; continue; } const w = now() - t; gap = w > 6 ? Math.min(60, gap * 1.6) : Math.max(8, gap * .9);
      if (apple) { sent.shift(); if (r.pipes.length) ready.push(r); yield; continue; }
      if (r.pipes.length) { draw(r, r.pipes.shift()); mark = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); } if (!r.pipes.length) sent.shift(); yield;
    }
    Shaders.all = 1;
  };
  Shaders.done = () => {
    free = true; if (!lost && gl) { for (const r of own) { if (!r.n) { gl.deleteProgram(r.program); L.delete(r.k); Shaders.left = (Shaders.left || 0) + 1; } else for (const s of r.parts) { gl.detachShader(r.program, s); gl.deleteShader(s); } }
      for (const f of targets.values()) if (f) { for (const b of f.rb) gl.deleteRenderbuffer(b); gl.deleteFramebuffer(f); } if (zero) for (const b of [...zero, blocks]) gl.deleteBuffer(b); } own.clear(); zero = null; targets.clear(); vid.clear(); fid.clear(); D = null; if (dev) for (const s of dev.shaders) if (s.impl && s.ready) s.impl._vsource = s.impl._fsource = null;
  };
}
