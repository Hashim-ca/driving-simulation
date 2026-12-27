// All surface textures, drawn in code. Tex.device must be set before calling anything.
// Masked textures: rgb = colour, alpha = glass amount (drives metalness and gloss).
//
// Facades are painted in true display colours, then divided by REF[pattern] so that the per-building vertex colour can
// multiply back in. With Tex.full = true they stay in true colours, and the caller passes Tex.tint(pattern, rgb) as vertex
// colour instead of the wall colour. That keeps white frames, blinds and glass neutral on dark brick.
const Tex = { full: false };
const TEX = () => { // a function, so that paint.js can take its text into a worker
  let seed = 5;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const rr = (a, b) => a + (b - a) * rand();
  const pick = a => a[rand() * a.length | 0];
  const canvas = (w, h = w) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const ctx = c => c.getContext('2d', { willReadFrequently: true });
  const rgb = (c, k = 1, a = 1) => `rgba(${Math.min(255, c[0] * k) | 0},${Math.min(255, c[1] * k) | 0},${Math.min(255, c[2] * k) | 0},${a})`;
  const blk = a => `rgba(0,0,0,${a})`, wht = a => `rgba(255,255,255,${a})`;

  // ---------- noise, tileable, cached. field: about -1..1
  const fields = {};
  const field = (n, base, oct, gain = .5) => {
    const key = n + '_' + base + '_' + oct + '_' + gain; if (fields[key]) return fields[key];
    const f = new Float32Array(n * n); let amp = 1, tot = 0;
    for (let o = 0, m = base; o < oct && m <= n; o++, m *= 2, amp *= gain) {
      const L = new Float32Array(m * m); for (let i = 0; i < L.length; i++) L[i] = rand() * 2 - 1;
      const i0 = new Int32Array(n), i1 = new Int32Array(n), w = new Float32Array(n);
      for (let x = 0; x < n; x++) { const u = x * m / n, a = u | 0, t = u - a; i0[x] = a; i1[x] = (a + 1) % m; w[x] = t * t * (3 - 2 * t); }
      for (let y = 0; y < n; y++) { const a = i0[y] * m, b = i1[y] * m, v = w[y], r = y * n; for (let x = 0; x < n; x++) { const p = i0[x], q = i1[x], u = w[x], t = L[a + p] + (L[a + q] - L[a + p]) * u, s = L[b + p] + (L[b + q] - L[b + p]) * u; f[r + x] += (t + (s - t) * v) * amp; } }
      tot += amp;
    }
    const k = 1.6 / tot; for (let i = 0; i < f.length; i++) f[i] *= k;
    return fields[key] = f;
  };
  let whiteN; const white = () => { if (!whiteN) { whiteN = new Float32Array(65536); for (let i = 0; i < 65536; i++) whiteN[i] = rand() * 2 - 1; } return whiteN; };
  const hash = (a, b) => { let h = Math.imul(a + 71, 374761393) ^ Math.imul(b + 13, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

  // ---------- upload
  const upload = (d, W, Hh, opt = {}) => {
    if (Tex.dry) return null; if (Tex.log) Tex.log(opt.name || 'tex', d, W, Hh); // rows are flipped in place (d is always the caller's own scratch copy), so no second copy is made
    const s = new Uint32Array(d.buffer, d.byteOffset, W * Hh), row = new Uint32Array(W); for (let y = 0, z = Hh - 1; y < z; y++, z--) { row.set(s.subarray(y * W, y * W + W)); s.copyWithin(y * W, z * W, z * W + W); s.set(row, z * W); }
    const ad = opt.clamp ? pc.ADDRESS_CLAMP_TO_EDGE : pc.ADDRESS_REPEAT, o = { name: opt.name || 'tex', levels: [new Uint8Array(d.buffer, d.byteOffset, W * Hh * 4)], width: W, height: Hh, format: opt.linear ? pc.PIXELFORMAT_RGBA8 : pc.PIXELFORMAT_SRGBA8, mipmaps: true, anisotropy: opt.aniso || 8, addressU: ad, addressV: ad, minFilter: pc.FILTER_LINEAR_MIPMAP_LINEAR, magFilter: pc.FILTER_LINEAR };
    return Tex.sent(new pc.Texture(Tex.device, o));
  };
  // a texture made with its pixels is on the GPU as soon as the constructor returns: let go of the copy in script memory at once
  Tex.sent = t => { if (!t._needsUpload && t.releaseSources) { if (City.free) for (const l of t._levels || []) if (ArrayBuffer.isView(l)) City.free(l); t.releaseSources(); } return t; };
  // a small copy of a person's picture in script memory, taken before the picture goes: trains.js colours its frozen passengers with it, then main.js drops it
  let flatC = null; Tex.flat = t => { const s = t._levels && t._levels[0], w = 128, h = 112; if (!s || ArrayBuffer.isView(s)) return null; try { if (!flatC) { const c = document.createElement('canvas'); c.width = w; c.height = h; flatC = c.getContext('2d', { willReadFrequently: true }); } flatC.imageSmoothingQuality = 'high'; flatC.drawImage(s, 0, 0, w, h); return { w, h, d: flatC.getImageData(0, 0, w, h).data }; } catch (e) { return null; } };
  // pictures that came inside a model file: free the decoded image, and let all people share one copy of the hair strands (the same picture in every file)
  Tex.glb = r => { for (const a of r.textures || []) { const t = a.resource, h = Tex.hair; if (!t) continue; if (!/^strands/.test(t.name)) { if ((r.materials || []).some(q => q.resource && /^person/.test(q.resource.name))) r.flat = Tex.flat(t); Tex.sent(t); const L = (r.materials || []).map(q => q.resource).filter(m => m && m.diffuseMap === t); for (const m of L) if (m.opacityMap === t && !m.alphaTest && m.blendType === pc.BLEND_NONE) m.opacityMap = null; // solid cloth and skin: the loader hangs an unused opacity map on them
      if (L.length && !L.some(m => m.opacityMap === t || m.emissiveMap === t)) Tex.slim(t, L); continue; } const L = (r.materials || []).map(q => q.resource).filter(m => m && (m.diffuseMap === t || m.opacityMap === t)), give = (M, h) => { for (const m of M) { m.diffuseMap = m.opacityMap = h; m.update(); } };
    if (t.width > 4 && !h) { Tex.hair = Tex.sent(t); give(Tex.bald || [], t); Tex.bald = null; } else if (h) { give(L, h); Tex.sent(t); t.destroy(); } else (Tex.bald = Tex.bald || []).push(...L); } }; // only p0 brings the strands (models/pslim.py); whoever is loaded before it waits for them
  // ---------- smaller on the graphics chip: brightness at full size (with the glass mask beside it), hue at half size, each in 8-bit channels.
  // 1.5 bytes a texel in place of 4, or 2.5 with a mask. Photos and film are stored the same way: the eye cannot tell. The split is drawn by the
  // graphics chip itself, one mip level at a time from the finished texture, so distant levels keep exactly their brightness.
  const SPLIT = hue => `uniform sampler2D yc_src; uniform float yc_lev; void main(void) { int l = int(yc_lev + 0.5); vec4 s = texelFetch(yc_src, min(ivec2(gl_FragCoord.xy), textureSize(yc_src, l) - 1), l); vec3 k = vec3(0.0031308), c = mix(1.055 * pow(max(s.rgb, k), vec3(1.0 / 2.4)) - 0.055, s.rgb * 12.92, vec3(lessThanEqual(s.rgb, k))); gl_FragColor = ${hue ? 'vec4((c.r - c.b) * 0.5 + 0.5019608, c.g * 0.5 - (c.r + c.b) * 0.25 + 0.5019608, 0.0, 1.0)' : 'vec4(dot(c, vec3(0.25, 0.5, 0.25)), s.a, 0.0, 1.0)'}; }`;
  const JOIN = '\n#ifndef YC_JOIN\n#define YC_JOIN\nuniform sampler2D yc_hue;\nvec3 ycJoin(float y, vec2 h) { h -= 0.5019608; float t = y - h.y; vec3 c = clamp(vec3(t + h.x, y + h.y, t - h.x), 0.0, 1.0); return mix(pow(c * 0.9478672986 + 0.0521327014, vec3(2.4)), c * 0.0773993808, vec3(lessThanEqual(c, vec3(0.04045)))); }\n#endif\n';
  const TAP = 'float ycMask = 0.0; float ycTap(vec2 t) { ycMask = t.y; return t.x; }\n';
  const split = (t, mask) => {
    const dev = t.device, set = (n, v) => dev.scope.resolve(n).setValue(v), make = hue => {
      const q = new pc.Texture(dev, { name: t.name + (hue ? '-hue' : '-light'), width: hue ? t.width >> 1 : t.width, height: hue ? t.height >> 1 : t.height, format: hue || mask ? pc.PIXELFORMAT_RG8 : pc.PIXELFORMAT_R8, mipmaps: true, anisotropy: t.anisotropy, addressU: t.addressU, addressV: t.addressV, minFilter: pc.FILTER_LINEAR_MIPMAP_LINEAR, magFilter: pc.FILTER_LINEAR });
      const sh = pc.ShaderUtils.createShader(dev, { uniqueName: hue ? 'ycHue' : 'ycLight', attributes: { aPosition: pc.SEMANTIC_POSITION }, vertexGLSL: 'attribute vec2 aPosition; void main(void) { gl_Position = vec4(aPosition, 0.0, 1.0); }', fragmentGLSL: SPLIT(hue) });
      for (let l = 0, n = Math.floor(Math.log2(Math.max(q.width, q.height))); l <= n; l++) { const rt = new pc.RenderTarget({ name: 'split', colorBuffer: q, depth: false, mipLevel: l }); set('yc_src', t); set('yc_lev', hue ? l + 1 : l); dev.setBlendState(pc.BlendState.NOBLEND); pc.drawQuadWithShader(dev, rt, sh); rt.destroy(); }
      return q;
    }, r = { light: make(false), hue: make(true) }; set('yc_src', null); t.destroy(); return r;
  };
  // mats: the StandardMaterials that show picture t as diffuse or emissive map; mask: what its alpha is for, 'glass' (metalness and gloss) or 'cut' (opacity)
  Tex.slim = (t, mats, mask) => {
    const r = t.parts || split(t, mask), src = pc.ShaderChunks.get(Tex.device || r.hue.device, pc.SHADERLANGUAGE_GLSL);
    for (const m of mats) { for (const [map, chunk, N] of [['diffuseMap', 'diffusePS', 'STD_DIFFUSE_TEXTURE'], ['emissiveMap', 'emissivePS', 'STD_EMISSIVE_TEXTURE']]) if (m[map] === t) {
      m[map] = r.light; const S = n => `texture2DBias(${n}, {${N}_UV}, {STD_TEXTURE_BIAS})`, a = `{${N}_DECODE}(${S(`{${N}_NAME}`)}).{${N}_CHANNEL}`, s = m.shaderChunks.glsl.get(chunk) || src.get(chunk), g = mask === 'glass' && map === 'diffuseMap', o = s.replace(a, g ? `ycJoin(ycTap(${S(`{${N}_NAME}`)}.rg), ${S('yc_hue')}.rg)` : `ycJoin(${S(`{${N}_NAME}`)}.r, ${S('yc_hue')}.rg)`); if (o === s) console.error('slim: engine chunk has changed', chunk); m.shaderChunks.glsl.set(chunk, JOIN + (g ? TAP : '') + o); if (!m.shaderChunksVersion) m.shaderChunksVersion = '2.24'; }
      if (mask === 'cut') { m.opacityMap = r.light; m.opacityMapChannel = 'g'; } else if (mask) { m.metalnessMap = m.glossMap = null; m.shaderChunks.glsl.set('metalnessPS', `void getMetalness() { dMetalness = ycMask * ${m.metalness.toFixed(3)}; }`); m.shaderChunks.glsl.set('glossPS', `void getGlossiness() { dGlossiness = ycMask * ${m.gloss.toFixed(3)} + 0.0000001;\n}`); } /* the glass mask came with the picture: no second and third look at it */ m.setParameter('yc_hue', r.hue); m.update(); }
  };
  // Something cut out of its picture: rails, letters, signs, murals. A plain limit leaves stairs along every edge, and thin bars go wholly once they are smaller than a pixel. So close by the
  // edge is one pixel wide, and from where a pixel holds more than a point of the picture the share of the pixel that is filled counts itself; coverage makes a soft edge of either
  // soft: mixed with what is drawn already instead of coverage, which has four steps only: the pickets of a railing across the street jumped between them. For what stands before solid things
  Tex.cut = (m, limit = .5, soft) => {
    m.shaderChunks.glsl.set('opacityPS', `
      uniform float material_opacity;
      uniform float cut_at; // a number of the material, not of the text: one program for all limits
      void getOpacity() {
        float cut = texture2DBias({STD_OPACITY_TEXTURE_NAME}, {STD_OPACITY_TEXTURE_UV}, {STD_TEXTURE_BIAS}).{STD_OPACITY_TEXTURE_CHANNEL};
        #ifdef SHADOW_PASS
          dAlpha = step(cut_at, cut);
        #else
          vec2 cutAt = {STD_OPACITY_TEXTURE_UV} * vec2(textureSize({STD_OPACITY_TEXTURE_NAME}, 0));
          float cutHolds = max(length(dFdx(cutAt)), length(dFdy(cutAt)));
          dAlpha = mix(clamp((cut - cut_at) / max(fwidth(cut), 0.02) + 0.5, 0.0, 1.0), min(1.0, cut * 1.15), smoothstep(0.6, 1.5, cutHolds));
          ${soft ? '' : 'dAlpha = floor(dAlpha * 4.0 + 0.5) * 0.25; // whole quarters, or some chips mix two steps in a chequer'}
        #endif
      }`);
    m.setParameter('cut_at', limit);
    if (!m.shaderChunksVersion) m.shaderChunksVersion = '2.24';
    m.alphaTest = soft ? .02 : .1;
    m.alphaToCoverage = !soft;
    if (soft) m.blendType = pc.BLEND_NORMAL; // depth is written all the same: a front railing hides the one behind it
    m.update();
  };
  Tex.part = (t, mask) => { t.parts = split(t, mask); }; // ahead of Tex.slim, as soon as the picture is there (paint.js)
  Tex.state = s => { if (!s) return { seed, fields: { ...fields }, whiteN }; seed = s.seed; Object.assign(fields, s.fields); if (s.whiteN) whiteN = s.whiteN; }; // where the row of random numbers stands
  Tex.free = () => { for (const k in fields) delete fields[k]; whiteN = null; }; // noise tables, only needed while painting
  // phones cap total canvas memory, so finished canvases are emptied at once
  const drop = c => { c.width = c.height = 0; };
  const stamp = (g, im, x, y) => { g.putImageData(im, x, y); City.free(im.data); };
  const tex = (c, mask, opt = {}) => {
    const W = c.width, Hh = c.height, d = c.getContext('2d').getImageData(0, 0, W, Hh).data;
    if (mask && mask.width < W) { const w = mask.width, h = mask.height, a = mask.getContext('2d').getImageData(0, 0, w, h).data; // a mask at half size, blown up smoothly
      for (let y = 0, i = 3; y < Hh; y++) { const v = Math.min(h - 1.001, Math.max(0, (y - .5) / 2)), j = v | 0, f = v - j; for (let x = 0; x < W; x++, i += 4) { const u = Math.min(w - 1.001, Math.max(0, (x - .5) / 2)), k = u | 0, e = u - k, p = (j * w + k) * 4 + 3; d[i] = (a[p] * (1 - e) + a[p + 4] * e) * (1 - f) + (a[p + w * 4] * (1 - e) + a[p + w * 4 + 4] * e) * f; } } City.free(a);
    } else if (mask) { const a = mask.getContext('2d').getImageData(0, 0, W, Hh).data; for (let i = 3; i < d.length; i += 4) d[i] = a[i - 3]; City.free(a); }
    drop(c); if (mask) drop(mask);
    return upload(d, W, Hh, opt);
  };
  // tangent-space normal map from a tileable height field; k = slope strength
  const normals = (h, W, Hh, k, name) => {
    const d = new Uint8Array(W * Hh * 4);
    for (let y = 0, p = 0; y < Hh; y++) { const u = ((y + Hh - 1) % Hh) * W, v = ((y + 1) % Hh) * W, r = y * W; for (let x = 0; x < W; x++, p += 4) { const nx = (h[r + (x + W - 1) % W] - h[r + (x + 1) % W]) * k, ny = (h[v + x] - h[u + x]) * k, l = 127.5 / Math.sqrt(nx * nx + ny * ny + 1); d[p] = 127.5 + nx * l; d[p + 1] = 127.5 + ny * l; d[p + 2] = 127.5 + l; d[p + 3] = 255; } }
    return upload(d, W, Hh, { linear: 1, name });
  };

  // ---------- walls
  // REF: colour of a clean wall of each pattern (display 0..1)
  const REF = { brick: [.61, .40, .32], pbrick: [.80, .78, .73], conc: [.78, .75, .69], flat: [.87, .84, .76], panel: [.69, .71, .72], siding: [.86, .84, .79], corr: [.62, .64, .64], glass: [.60, .68, .72] };
  // part of the hue difference is dropped, so that frames and blinds painted into the same picture stay close to neutral
  Tex.ref = pat => REF[pat] || REF.flat; // a wall's corner colour times this is what one sees
  Tex.tint = (pat, c) => { const r = REF[pat] || REF.flat, q = [0, 1, 2].map(i => c[i] / r[i]), l = q[0] * .3 + q[1] * .59 + q[2] * .11; const k = pat === 'brick' ? .6 : .85; return q.map(v => Math.max(0, Math.min(255, l + (v - l) * k))); };
  const FL = 3.6, BAY = { punched: 3, grid: 4.4, ribbon: 6, curtain: 3.4, bay: 3.6, arched: 3.4, blank: 5 };
  // pixel size of the 4 bay x 4 floor tile. Brick needs 192 rows a floor so that one course is exactly 4 texels
  const SIZE = { brick_grid: [768, 768], brick_punched: [768, 768], brick_arched: [640, 768], brick_blank: [640, 768], pbrick_grid: [768, 768], conc_grid: [1024, 768], conc_punched: [768, 768], flat_punched: [1024, 768], flat_ribbon: [768, 512], glass_curtain: [768, 640], siding_bay: [640, 640], corr_blank: [512, 256] };
  const COURSES = 48;
  // openings per bay in metres (x, y from the top of the storey, w, h, arch rise); used by the painter and by the normal maps
  const OPEN = { brick_punched: [.88, .78, 1.24, 2.02, .16], pbrick_punched: [.88, .78, 1.24, 2.02, 0], brick_grid: [.44, .62, 3.52, 2.3, 0], pbrick_grid: [.44, .62, 3.52, 2.3, 0], brick_arched: [.95, .82, 1.5, 2.12, .3], pbrick_arched: [.95, .82, 1.5, 2.12, .3], brick_ribbon: [0, .75, 6, 1.7, 0], pbrick_ribbon: [0, .75, 6, 1.7, 0] };

  const wallPixels = (pat, win, W, Hh, opt) => {
    const img = new Uint8ClampedArray(W * Hh * 4), R = REF[pat].map(v => v * 255), big = field(256, 4, 5, .55), fine = white(), flr = Hh / 4;
    const put = (p, l, a, b, c) => { img[p] = R[0] * l * a; img[p + 1] = R[1] * l * b; img[p + 2] = R[2] * l * c; img[p + 3] = 255; };
    const sx = 256 / W, sy = 256 / Hh;
    if (pat === 'brick' || pat === 'pbrick') {
      const red = pat === 'brick', per = opt ? opt.per : Math.round(BAY[win] / .212) * 4, ph = Hh / (opt ? opt.rows : 4 * COURSES), jw = Math.max(1.05, W / per * .055);
      // stretcher and header layouts: brick index and joint coverage for every x
      const lay = [0, 1].map(hd => { const n = hd ? per * 2 : per, w = W / n, id = new Int16Array(W * 2), j = new Float32Array(W * 2); for (const o of [0, 1]) for (let x = 0; x < W; x++) { const u = (x + .5) / w + o * .5, i = Math.floor(u), f = (u - i) * w; id[o * W + x] = i % n; j[o * W + x] = Math.max(0, Math.min(1, jw - f)); } return { id, j }; });
      for (let y = 0; y < Hh; y++) {
        const c = y / ph | 0, sub = y / ph - c, head = c % 6 === 2, L = lay[head ? 1 : 0], o = (c % 2) * W, bedJ = sub >= .74 ? .60 : 0, top = sub < .25 ? 1.05 : (sub < .5 ? 1 : .955);
        const yy = (y * sy | 0) * 256, wy = (y & 255) << 8;
        for (let x = 0; x < W; x++) {
          const id = L.id[o + x], h1 = hash(id + (head ? 900 : 0), c), h2 = hash(c, id + 400), m = Math.max(bedJ, L.j[o + x] * .36) /* a joint is 11 mm and a point of the picture up to 30: as much of it as belongs there */, st = big[yy + (x * sx | 0)], w = fine[wy + ((x * 7 + y * 131) & 255)], p = (y * W + x) * 4;
          if (red) { // kiln variation: mostly mid red, a few burnt, a few pale
            let b = .84 + (h1 - .5) * .2; if (h2 < .06) b *= .80; else if (h2 > .95) b *= 1.09; b = (b * top + w * .02) * (1 + st * .05); const hu = (h2 - .5) * .07;
            const mo = .86 + st * .08, g = 1 - m; put(p, 1, b * g + mo * .98 * m, b * (1 - hu) * g + mo * 1.3 * m, b * (1 - hu * 1.6) * g + mo * 1.44 * m);
          } else { const b = (.965 + (h1 - .5) * .035) * top * (1 + st * .025) + w * .008, l = b * (1 - m * .15); put(p, l, 1, 1, .995 - m * .01); }
        }
      }
    } else if (pat === 'conc') { // board-formed: boards 15 cm, ends staggered, pour joint at each floor
      const nb = 24, bh = flr / nb, seg = W / 4;
      for (let y = 0; y < Hh; y++) {
        const b = y / bh | 0, f = y - b * bh, yy = (y * sy | 0) * 256, y3 = ((y * sy * 3 | 0) & 255) * 256, wy = (y & 255) << 8, off = hash(b, 3) * W, l0 = ((y % flr) < 1.5 ? .88 : 1) * (f < 1.2 ? .972 : (f < 2.2 ? 1.008 : 1)), tone = [0, 1, 2, 3].map(k => .985 + (hash(k, b) - .5) * .032);
        for (let x = 0; x < W; x++) { const e = (x + off) % W, k = e / seg | 0, st = big[yy + (x * sx | 0)], st2 = big[y3 + ((x * sx * 2 + 91 | 0) & 255)], l = tone[k] * l0 * (e - k * seg < 1 ? .975 : 1) * (.965 + st * .05 + st2 * .03 + fine[wy + ((x * 7 + y * 131) & 255)] * .012); put((y * W + x) * 4, l, 1, 1 - st2 * .006, 1 - st2 * .018); }
      }
    } else if (pat === 'siding') { // drop siding, 16 to 20 cm to the weather
      const n = 20, bh = flr / n;
      for (let y = 0; y < Hh; y++) { const b = y / bh | 0, f = y - b * bh, yy = (y * sy | 0) * 256, wy = (y & 255) << 8, l0 = f < 1 ? .78 : (f < 2 ? .95 : .97 + .03 * f / bh), o = hash(b, 9) * W; for (let x = 0; x < W; x++) { const st = big[yy + (x * sx | 0)], t = .98 + (hash(b, ((x + o) % W) * 5 / W | 0) - .5) * .03; put((y * W + x) * 4, l0 * t * (1 + st * .025 + fine[wy + ((x + y * 131) & 255)] * .01), 1, 1, 1); } }
    } else if (pat === 'corr') { // ribbed steel sheet, 64 ribs a tile
      const RIB = [.80, .97, 1.05, 1.04, 1.03, .90, .74, .72];
      for (let y = 0; y < Hh; y++) { const yy = (y * sy | 0) * 256, sheet = y * 6 / Hh | 0, lap = y % (Hh / 6) < 1 ? .8 : 1; for (let x = 0; x < W; x++) { const st = big[yy + (x * sx | 0)], sh = .97 + (hash(x >> 5, sheet) - .5) * .05, rust = Math.max(0, st - .72) * .8; put((y * W + x) * 4, RIB[x & 7] * lap * sh * (.96 + st * .04), 1 + rust * .25, 1 - rust * .25, 1 - rust * .55); } }
    } else { // stucco, metal panel and curtain-wall frame: smooth
      const hard = pat === 'flat';
      for (let y = 0; y < Hh; y++) { const yy = (y * sy | 0) * 256, y4 = ((y * sy * 4 | 0) & 255) * 256, wy = (y & 255) << 8; for (let x = 0; x < W; x++) { const st = big[yy + (x * sx | 0)], st2 = big[y4 + ((x * sx * 4 + 37 | 0) & 255)]; put((y * W + x) * 4, hard ? .95 + st * .034 + st2 * .014 + fine[wy + ((x * 7 + y * 131) & 255)] * .014 : .96 + st * .012, 1, 1, 1 - st2 * .006); } }
    }
    return new ImageData(img, W, Hh);
  };

  // roofs across the street as mirrored in a long run of glass: edge positions, or heights as a share of the pane
  const skyline = (a, row, ht) => ht ? .30 + .42 * hash(a % 9, 50 + row) : (a % 9) * 1.5 + 13.6 * Math.floor(a / 9) + (a % 9 ? (hash(a % 9, 60) - .5) * 1.1 : 0);

  // ---------- painting helpers, all in metres. g = colour, m = glass mask
  const painter = (g, m) => {
    const P = {
      g, m,
      at(X, Y, kx, ky) { P.kx = kx; P.ky = ky; g.setTransform(kx, 0, 0, ky, X, Y); m.setTransform(kx, 0, 0, ky, X, Y); },
      r(x, y, w, h, c) { g.fillStyle = c; g.fillRect(x, y, w, h); },
      mask(x, y, w, h, v) { m.fillStyle = `rgb(${v},${v},${v})`; m.fillRect(x, y, w, h); },
      fadeY(x, y, w, h, a0, a1, c = '0,0,0') { const q = g.createLinearGradient(0, y, 0, y + h); q.addColorStop(0, `rgba(${c},${a0})`); q.addColorStop(1, `rgba(${c},${a1})`); g.fillStyle = q; g.fillRect(x, y, w, h); },
      fadeX(x, y, w, h, a0, a1, c = '0,0,0') { const q = g.createLinearGradient(x, 0, x + w, 0); q.addColorStop(0, `rgba(${c},${a0})`); q.addColorStop(1, `rgba(${c},${a1})`); g.fillStyle = q; g.fillRect(x, y, w, h); },
      // solid bar with a lit top or left edge and a shaded far edge
      bar(x, y, w, h, c) { P.r(x, y, w, h, rgb(c)); const e = 1 / P.kx, f = 1 / P.ky; if (w > h) { P.r(x, y, w, f, wht(.16)); P.r(x, y + h - f, w, f, blk(.28)); } else { P.r(x, y, e, h, wht(.14)); P.r(x + w - e, y, e, h, blk(.26)); } P.mask(x, y, w, h, 60); },
      // water marks running down from (x,y)
      streak(x, y, h, w, a, c = '20,18,14') { const q = g.createLinearGradient(0, y, 0, y + h); q.addColorStop(0, `rgba(${c},${a})`); q.addColorStop(.35, `rgba(${c},${a * .55})`); q.addColorStop(1, `rgba(${c},0)`); g.fillStyle = q; g.beginPath(); g.moveTo(x - w / 2, y); g.lineTo(x + w / 2, y); g.lineTo(x + w * .2, y + h); g.lineTo(x - w * .2, y + h); g.fill(); },
      // glass with something behind it. kind: dark, blind, shade, curtain, lit, stuff
      glass(x, y, w, h, o = {}) {
        const kind = o.kind || pick(['dark', 'dark', 'dark', 'dark', 'stuff', 'blind', 'shade', 'curtain', 'lit']), s = o.sky === undefined ? rand() : o.sky, top = [138 + s * 44, 156 + s * 44, 168 + s * 44], low = [60 + s * 16, 67 + s * 16, 72 + s * 16];
        g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
        const q = g.createLinearGradient(x, y, x + w * (s - .5) * .5, y + h); q.addColorStop(0, rgb(top)); q.addColorStop(.42 + s * .12, rgb([0, 1, 2].map(i => (top[i] + low[i]) / 2))); q.addColorStop(1, rgb(low)); g.fillStyle = q; g.fillRect(x, y, w, h); P.mask(x, y, w, h, o.m || 222);
        // the building across the street, reflected and a little wavy
        if (o.skyX !== undefined) { const X0 = o.skyX, jit = rr(-.035, .035) * h; g.fillStyle = 'rgba(74,73,70,.48)'; g.beginPath(); g.moveTo(x, y + h); for (let a = 0; a < 60; a++) { const e = skyline(a, 0), f = skyline(a + 1, 0); if (f < X0 || e > X0 + w) continue; const yy = y + h * skyline(a, o.row || 0, 1) + jit; g.lineTo(Math.max(x, x + e - X0), yy); g.lineTo(Math.min(x + w, x + f - X0), yy); } g.lineTo(x + w, y + h); g.fill(); }
        else { g.fillStyle = 'rgba(74,72,68,.44)'; g.beginPath(); g.moveTo(x, y + h); let yy = y + h * rr(.36, .6); g.lineTo(x, yy); const n = 2 + (rand() * 2 | 0); for (let i = 1; i <= n; i++) { const xx = x + w * i / n + rr(-.03, .03) * w; g.lineTo(xx, yy + rr(-.02, .02) * h); yy = y + h * rr(.34, .66); g.lineTo(xx, yy); } g.lineTo(x + w, y + h); g.fill(); }
        if (kind === 'blind' || kind === 'shade') { const d = kind === 'blind' ? pick([1, 1, .72, .5]) : rr(.22, .62), c = (kind === 'blind' ? [178, 174, 163] : [168, 160, 142]).map(v => v * (o.skyX === undefined ? 1 : .72)); P.r(x, y, w, h * d, rgb(c, 1, .86)); P.mask(x, y, w, h * d, 96); if (kind === 'blind') for (let v = y; v < y + h * d; v += .085) P.r(x, v, w, .03, blk(.09)); P.fadeY(x, y + h * d, w, .06, .3, 0); P.fadeY(x, y, w, h * d, 0, .14); }
        else if (kind === 'curtain') { for (const [a, b] of [[x, w * rr(.16, .34)], [x + w * rr(.68, .84), w]]) { const e = Math.min(b, x + w - a); P.r(a, y, e, h, 'rgba(182,176,163,.8)'); P.mask(a, y, e, h, 100); for (let v = a; v < a + e; v += .1) P.r(v, y, .04, h, blk(.12)); } }
        else if (kind === 'lit') { P.fadeY(x, y, w, h * .8, .34, .04, '236,196,128'); for (let i = 0; i < 2; i++) P.r(x + w * rr(.05, .6), y + h * rr(.06, .16), w * .28, .035, 'rgba(255,236,196,.75)'); P.mask(x, y, w, h * .5, 150); }
        else if (kind === 'stuff') { for (let i = 0; i < 3; i++) { const b = w * rr(.1, .3), t = h * rr(.08, .3); P.r(x + (w - b) * rand(), y + h - t, b, t, pick(['rgba(28,30,32,.75)', 'rgba(120,112,98,.55)', 'rgba(52,70,48,.7)', 'rgba(92,70,52,.6)'])); } }
        g.restore();
        // the reveal shades the top and the left of the glass
        const d = o.reveal === undefined ? .2 : o.reveal; if (d) { P.fadeY(x, y, w, d, .62, 0); P.fadeX(x, y, d * .55, h, .36, 0); P.fadeX(x + w - d * .25, y, d * .25, h, 0, .16); }
      },
      // opening in the wall: soft occlusion round it and dark returns
      hole(x, y, w, h, d = .06) { P.r(x - .035, y - .03, w + .07, h + .05, blk(.12)); P.r(x, y, w, h, '#26272a'); P.mask(x, y, w, h, 30); P.r(x, y, w, d, blk(.4)); },
      sill(x, y, w, h, c, a = .13) { P.r(x, y, w, h, rgb(c)); P.r(x, y, w, 1 / P.ky, wht(.35)); P.fadeY(x, y + h, w, .14, .34, 0); P.r(x + w, y, 1 / P.kx, h, blk(.2)); const n = 2 + rand() * 4 | 0; for (let i = 0; i < n; i++) P.streak(x + (rand() < .5 ? rr(0, .12) : rr(.88, 1)) * w, y + h, rr(.25, 1.0), rr(.04, .12), a * rr(.4, 1)); },
      // steel sash: nx by ny lites, vents drawn as heavier frames
      sash(x, y, w, h, nx, ny, c, o = {}) {
        P.r(x, y, w, h, rgb(c)); const f = .05, X = x + f, Y = y + f, w2 = w - 2 * f, h2 = h - 2 * f, lw = w2 / nx, lh = h2 / ny; P.glass(X, Y, w2, h2, { kind: o.kind || pick(['dark', 'dark', 'dark', 'dark', 'stuff', 'shade', 'lit']), reveal: .26, sky: o.sky });
        for (let a = 0; a < nx; a++) for (let b = 0; b < ny; b++) { const v = rand(); if (v < .34) P.r(X + a * lw, Y + b * lh, lw, lh, v < .17 ? wht(rr(.02, .09)) : blk(rr(.03, .16))); else if (v < .355) { P.r(X + a * lw, Y + b * lh, lw, lh, pick(['rgba(150,152,146,.8)', 'rgba(58,62,62,.9)', 'rgba(126,132,122,.7)'])); P.mask(X + a * lw, Y + b * lh, lw, lh, 70); } }
        const t = .032, bars = (x0, y0, x1, y1, nx, ny) => { for (let a = 0; a <= nx; a++) P.r(x0 + (x1 - x0) * a / nx - t / 2, y0, t, y1 - y0, rgb(c)); for (let b = 0; b <= ny; b++) P.r(x0, y0 + (y1 - y0) * b / ny - t / 2, x1 - x0, t, rgb(c, 1.15)); };
        bars(X, Y, X + w2, Y + h2, nx, ny);
        for (const [a, b, p, q, open] of o.vents || []) { const vx = X + a * lw, vy = Y + b * lh, vw = p * lw, vh = q * lh; if (open && rand() < .13) { P.r(vx, vy, vw, vh, blk(.55)); P.mask(vx, vy, vw, vh, 60); bars(vx, vy + vh * .1, vx + vw, vy + vh * .92, p, q); P.r(vx, vy + vh * .9, vw, .05, rgb(c, 1.3)); } g.strokeStyle = rgb(c, 1.05); g.lineWidth = .055; g.strokeRect(vx, vy, vw, vh); P.r(vx, vy + vh, vw, 1 / P.ky, blk(.4)); }
        for (let a = 0; a <= nx; a++) P.mask(X + a * lw - t / 2, Y, t, h2, 60); for (let b = 0; b <= ny; b++) P.mask(X, Y + b * lh - t / 2, w2, t, 60);
      },
      // double-hung wood window: the top sash sits in front of the lower one
      hung(x, y, w, h, c, o = {}) {
        P.r(x, y, w, h, rgb(c)); const f = .07, mid = y + h * .5, kind = o.kind; P.glass(x + f, y + f, w - 2 * f, h / 2 - f * 1.2, { kind: kind || pick(['dark', 'dark', 'blind', 'shade', 'curtain', 'blind']), reveal: .16 }); P.glass(x + f, mid + .02, w - 2 * f, h / 2 - f * 1.4, { reveal: .1, kind: kind || pick(['dark', 'dark', 'dark', 'stuff', 'curtain']) });
        P.bar(x + .02, mid - .03, w - .04, .06, c); P.fadeY(x + f, mid + .03, w - 2 * f, .07, .5, 0); if (o.split) { P.bar(x + w / 2 - .018, y + f, .036, h / 2 - f, c); P.bar(x + w / 2 - .018, mid + .03, .036, h / 2 - f, c); }
        P.r(x, y, 1 / P.kx, h, wht(.2)); P.r(x + w - 1 / P.kx, y, 1 / P.kx, h, blk(.3)); P.r(x, y + h - .03, w, .03, blk(.12));
      },
      // aluminium window: panes given as fractions of the width
      alum(x, y, w, h, cols, c, o = {}) {
        P.r(x, y, w, h, rgb(c)); const f = .045, tot = cols.reduce((a, b) => a + b, 0); let X = x + f; const kind = o.kind || pick(['dark', 'dark', 'dark', 'blind', 'shade', 'curtain', 'stuff', 'lit']), s = rand();
        for (const v of cols) { const w2 = (w - f) * v / tot - f; P.glass(X, y + f, w2, h - 2 * f, { kind: rand() < .75 ? kind : 'dark', sky: s * .7 + rand() * .3, reveal: o.reveal === undefined ? .16 : o.reveal }); if (o.rail) P.bar(X, y + h * o.rail, w2, f, c); X += w2 + f; }
        P.r(x, y, w, 1 / P.ky, wht(.2)); P.r(x + w - 1 / P.kx, y, 1 / P.kx, h, blk(.25)); P.r(x, y + h - 1 / P.ky, w, 1 / P.ky, blk(.3));
      },
    };
    return P;
  };
  // the arch over an opening: rowlock bricks set on a curve
  const archPath = (g, x, y, w, rise, o = 0) => { const r = (w * w / 4 + rise * rise) / (2 * rise), cx = x + w / 2, cy = y - rise + r, a = Math.asin(Math.min(1, w / 2 / r)); g.arc(cx, cy, r + o, -Math.PI / 2 - a, -Math.PI / 2 + a); return { r, cx, cy, a }; };
  const arch = (P, x, y, w, rise, rings, pat) => {
    const g = P.g, base = REF[pat], t = .115; for (let k = rings - 1; k >= 0; k--) {
      g.beginPath(); const A = archPath(g, x, y, w, rise, k * t + t / 2); g.lineWidth = t; g.strokeStyle = rgb(base, 205 * (pat === 'brick' ? .95 : 1.12)); g.stroke();
      const n = Math.round(A.a * 2 * (A.r + k * t) / .078); g.lineWidth = .014; g.strokeStyle = pat === 'brick' ? 'rgba(190,170,152,.55)' : blk(.13); g.beginPath(); for (let i = 0; i <= n; i++) { const q = -Math.PI / 2 - A.a + 2 * A.a * i / n; g.moveTo(A.cx + Math.cos(q) * (A.r + k * t), A.cy + Math.sin(q) * (A.r + k * t)); g.lineTo(A.cx + Math.cos(q) * (A.r + k * t + t), A.cy + Math.sin(q) * (A.r + k * t + t)); } g.stroke();
      g.beginPath(); archPath(g, x, y, w, rise, k * t + t); g.lineWidth = .016; g.stroke(); }
  };

  const STONE = [176, 168, 152], SASH = { brick: [40, 52, 47], pbrick: [62, 66, 66], conc: [47, 50, 52], flat: [60, 62, 64], panel: [52, 55, 58], siding: [214, 210, 200] };
  const facade = (pat, win) => {
    if (win === 'curtain') pat = 'glass'; if (!REF[pat]) pat = 'flat';
    const key = pat + '_' + win, [W, Hh] = SIZE[key] || (pat === 'brick' || pat === 'pbrick' ? [512, 768] : [512, 512]), c = canvas(W, Hh), k = canvas(W, Hh), g = ctx(c), m = ctx(k), BW = BAY[win] || 3, kx = W / 4 / BW, ky = Hh / 4 / FL, P = painter(g, m), red = pat === 'brick', col = SASH[pat] || SASH.flat;
    stamp(g, wallPixels(pat, win, W, Hh), 0, 0); m.fillStyle = 'rgb(28,28,28)'; m.fillRect(0, 0, W, Hh);
    const wallC = REF[pat].map(v => v * 255), O = OPEN[key];
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
      P.at(i * W / 4, j * Hh / 4, kx, ky);
      if (win === 'punched') {
        if (red || pat === 'pbrick') {
          const [x, y, w, h, rise] = O; if (red) arch(P, x - .02, y, w + .04, rise, 2, pat); else { P.r(x - .16, y - .25, w + .32, .25, rgb(wallC, 1.0)); P.r(x - .16, y - .02, w + .32, .02, blk(.2)); P.r(x - .16, y - .25, w + .32, 1 / ky, wht(.25)); }
          if (rise) { g.fillStyle = '#232427'; g.beginPath(); archPath(g, x, y, w, rise); g.fill(); g.fillStyle = rgb(col); g.beginPath(); archPath(g, x + .03, y + .03, w - .06, rise * .8); g.fill(); }
          P.hole(x, y, w, h); P.hung(x + .05, y + .05, w - .1, h - .07, red ? [58, 64, 60] : [196, 192, 182], { split: 1 }); if (rise) P.fadeY(x + .05, y, w - .1, .12, .35, 0);
          P.sill(x - .1, y + h, w + .2, .11, red ? STONE : wallC.map(v => v * .98), .2);
        } else if (pat === 'siding') {
          const x = .92, y = .72, w = 1.16, h = 1.9; P.r(x - .15, y - .17, w + .3, h + .3, blk(.13)); P.bar(x - .12, y - .14, w + .24, h + .22, [222, 219, 210]); P.r(x - .17, y - .2, w + .34, .07, 'rgb(230,227,218)'); P.fadeY(x - .15, y - .13, w + .3, .06, .3, 0); P.hole(x, y, w, h, .03); P.mask(x, y, w, h, 60); /* no boards on the sash */ P.hung(x + .02, y + .02, w - .04, h - .03, [212, 208, 198]); P.sill(x - .17, y + h + .02, w + .34, .07, [224, 221, 212], .12);
        } else if (pat === 'conc') {
          const x = .68, y = .74, w = 1.64, h = 1.86; P.hole(x, y, w, h); P.sash(x + .05, y + .07, w - .1, h - .09, 4, 5, col, { vents: [[0, 1, 4, 2, 1]] }); P.sill(x - .06, y + h, w + .12, .1, wallC.map(v => v * .97), .2);
        } else if (pat === 'panel') {
          P.r(0, 0, BW, .02, blk(.35)); P.r(0, .02, BW, .012, wht(.25)); for (const v of [0, 1.5]) { P.r(v, 0, .018, FL, blk(.32)); P.r(v + .018, 0, .012, FL, wht(.2)); } P.r(0, 2.78, BW, .018, blk(.28)); if ((i + j * 3) % 5 === 1) P.r(1.5, .03, 1.5, 2.75, blk(.05)); const x = i % 2 ? .3 : .55, w = i % 2 ? 2.4 : 1.9; P.hole(x, .76, w, 1.98, .05); P.alum(x + .03, .8, w - .06, 1.92, i % 2 ? [1, 1, 1] : [1.5, 1], col, { rail: .72 }); P.streak(x + .05, 2.75, .5, .06, .1);
        } else { // stucco: live/work lofts and condos. Four different bays, slab joints, one with a French balcony
          const bz = [66, 62, 58]; P.r(0, 0, BW, .016, blk(.24)); P.r(0, .016, BW, .012, wht(.3)); if (i % 2 === 0) { P.r(0, 0, .013, FL, blk(.17)); P.r(.013, 0, .01, FL, wht(.2)); }
          if (i === 2) { P.r(.42, .02, 2.16, FL - .02, blk(.05)); P.r(.42, .02, .02, FL - .02, blk(.22)); P.r(2.56, .02, .02, FL - .02, wht(.2)); const x = .6, w = 1.8; P.hole(x, .62, w, 2.62, .09); P.alum(x + .04, .7, w - .08, 2.5, [1, 1], bz, { reveal: .24 }); P.r(x - .08, 3.24, w + .16, .1, 'rgb(150,146,138)'); P.fadeY(x - .08, 3.34, w + .16, .16, .4, 0);
            P.r(x - .08, 2.2, w + .16, .045, 'rgb(48,49,51)'); P.r(x - .08, 2.2, w + .16, .012, wht(.25)); for (let v = 0; v <= 16; v++) P.r(x - .07 + v * (w + .12) / 16, 2.24, .022, 1.0, 'rgb(46,47,49)'); P.r(x - .08, 3.2, w + .16, .04, 'rgb(44,45,47)'); }
          else { const [x, w, y, h, cs, rl] = [[.6, 1.8, .74, 1.72, [1, 1], 0], [.95, 1.1, .74, 1.72, [1], .66], 0, [.45, 2.1, .74, 1.72, [1, 1.6, 1], 0]][i]; P.hole(x, y, w, h, .07); P.alum(x + .04, y + .07, w - .08, h - .1, cs, bz, { rail: rl, reveal: .2 }); P.sill(x - .03, y + h, w + .06, .05, wallC.map(v => v * .93), .13);
            if (rand() < .3) { const vx = i === 1 ? .35 : .18; P.r(vx, 2.9, .2, .2, 'rgb(150,150,146)'); for (let q = 0; q < 4; q++) P.r(vx + .02, 2.925 + q * .045, .16, .018, blk(.45)); P.streak(vx + .1, 3.1, .35, .12, .1); } }
        }
      } else if (win === 'grid') {
        const x = .44, y = .62, w = BW - .88, h = 2.3; // piers between bays, spandrel beam between floors
        if (red || pat === 'pbrick') { P.r(x - .12, y - .3, w + .24, .3, red ? 'rgb(120,112,100)' : rgb(wallC, .97)); P.r(x - .12, y - .3, w + .24, .014, wht(.3)); P.fadeY(x - .12, y - .08, w + .24, .08, 0, .25); if (red) P.streak(x + w * rand(), y - .3, .3, .5, .12, '80,46,26'); }
        else { P.r(x - .05, .16, w + .1, .012, blk(.2)); P.r(x - .05, .17, w + .1, .012, wht(.25)); P.r(x - .05, y - .05, w + .1, .05, blk(.07)); for (const v of [x - .09, x + w + .07]) P.r(v, 0, .02, FL, blk(.09)); }
        P.hole(x, y, w, h, .1); const half = (w - .14) / 2; for (const q of [0, 1]) P.sash(x + .05 + q * (half + .04), y + .1, half, h - .12, 4, 5, col, { vents: [[1, 1, 2, 2, 1]] });
        P.sill(x - .06, y + h, w + .12, .12, red ? STONE : wallC.map(v => v * .98), .22); if (rand() < .4) P.streak(x + rr(0, w), y + h + .1, rr(.3, .9), .06, .14, '96,58,30');
      } else if (win === 'arched') {
        const [x, y, w, h, rise] = O || OPEN.brick_arched; arch(P, x - .02, y, w + .04, rise, 3, red ? 'brick' : 'pbrick'); g.fillStyle = '#202124'; g.beginPath(); archPath(g, x, y, w, rise); g.fill();
        g.fillStyle = rgb(col); g.beginPath(); archPath(g, x + .05, y + .03, w - .1, rise * .92); g.fill(); g.fillStyle = 'rgb(50,58,62)'; g.beginPath(); archPath(g, x + .12, y + .02, w - .24, rise * .74); g.fill(); m.fillStyle = 'rgb(170,170,170)'; m.beginPath(); archPath(m, x + .12, y + .02, w - .24, rise * .74); m.fill();
        P.hole(x, y, w, h, 0); P.sash(x + .05, y, w - .1, h - .02, 4, 5, col, { vents: [[1, 1, 2, 2, 1]] }); P.sill(x - .12, y + h, w + .24, .13, STONE, .22);
      } else if (win === 'ribbon') {
        const y = .75, h = 1.7; P.r(0, y - .06, BW, .06, blk(.16)); P.r(0, y, BW, h, 'rgb(50,53,56)'); P.mask(0, y, BW, h, 60); for (let a = 0; a < 4; a++) P.glass(a * 1.5 + .04, y + .05, 1.42, h - .1, { reveal: .22, kind: pick(['dark', 'dark', 'blind', 'blind', 'shade', 'lit']) }); for (let a = 0; a < 4; a++) P.bar(a * 1.5 - .03, y + .02, .07, h - .04, [92, 96, 99]);
        P.sill(0, y + h, BW, .06, red ? STONE : wallC.map(v => v * .95), .1); for (const v of [0, 3]) { P.r(v, 0, .014, y - .06, blk(.2)); P.r(v, y + h + .06, .014, FL - y - h, blk(.2)); }
      } else if (win === 'curtain') {
        const vis = 2.72, al = [150, 155, 158];
        for (let a = 0; a < 2; a++) { const x = a * 1.7; P.glass(x, 0, 1.7, vis, { reveal: 0, m: 229, skyX: i * 3.4 + x, row: j, kind: pick(['dark', 'dark', 'dark', 'dark', 'dark', 'dark', 'shade', 'shade', 'blind', 'lit']), sky: rr(.2, 1) });
          P.r(x, .0, 1.7, .2, 'rgba(26,30,33,.45)'); for (let q = 0; q < 2; q++) P.r(x + .25 + q * .75, .09, .42, .025, 'rgba(236,238,228,.35)'); // ceiling void and light strips just inside
          P.r(x, vis, 1.7, FL - vis, rgb([92, 104, 111], rr(.75, 1.05))); P.fadeY(x, vis, 1.7, FL - vis, .12, .02, '225,235,240'); P.mask(x, vis, 1.7, FL - vis, 226); }
        P.bar(0, vis - .025, BW, .05, al); P.fadeY(0, vis + .025, BW, .08, .3, 0); P.bar(0, FL - .05, BW, .05, al); P.fadeY(0, 0, BW, .08, .35, 0); for (const v of [0, 1.7]) { P.bar(v, 0, .065, FL, al); P.fadeX(v + .065, 0, .07, FL, .3, 0); }
        if (rand() < .3) { const x = pick([0, 1.7]); g.strokeStyle = 'rgba(40,44,47,.8)'; g.lineWidth = .035; g.strokeRect(x + .1, .9, 1.54, 1.1); }
      } else if (win === 'bay') { // a projecting three-sided bay drawn in elevation, side faces foreshortened
        const x = .5, w = 2.6, sd = .52, tr = [222, 219, 210], y0 = .1, y1 = 3.5; P.fadeX(x + w, y0, .42, y1 - y0, .4, 0); P.fadeX(x - .12, y0, .12, y1 - y0, 0, .2); P.r(x, y0, w, y1 - y0, rgb(wallC, 1.0)); for (let v = y0; v < y1; v += .24) P.r(x, v, w, .02, blk(.13)); P.r(x, y0, sd, y1 - y0, blk(.1)); P.r(x + w - sd, y0, sd, y1 - y0, blk(.24));
        for (const v of [x + sd, x + w - sd]) { P.r(v - .035, y0, .07, y1 - y0, rgb(tr)); P.r(v + .03, y0, .012, y1 - y0, blk(.25)); } P.r(x, y0, .05, y1 - y0, rgb(tr, .92)); P.r(x + w - .05, y0, .05, y1 - y0, rgb(tr, .72));
        for (const [a, b, l] of [[x + .1, sd - .18, .92], [x + sd + .16, w - 2 * sd - .32, 1], [x + w - sd + .08, sd - .18, .78]]) { P.r(a - .05, .72, b + .1, 1.98, rgb(tr, l)); P.hung(a, .78, b, 1.84, tr.map(v => v * l * .96)); P.r(a - .06, 2.68, b + .12, .06, rgb(tr, l)); P.fadeY(a - .06, 2.74, b + .12, .08, .3, 0); P.r(a, 2.92, b, .4, blk(.06)); P.r(a, 2.92, b, .015, blk(.25)); P.r(a, 3.31, b, .015, wht(.4)); }
        P.r(x - .06, y0 - .08, w + .12, .1, rgb(tr)); P.r(x - .06, .36, w + .12, .09, rgb(tr, .97)); P.fadeY(x - .03, .45, w + .06, .12, .34, 0); P.r(x - .06, y1 - .06, w + .12, .1, rgb(tr)); P.fadeY(x - .02, y1 + .04, w + .04, .06, .4, .1);
      } else { // blank side walls: downpipes, bricked-up openings, tie holes
        if (red || pat === 'pbrick') { if ((i + j * 3) % 7 === 2) { const x = 1.7, y = .85, w = 1.3, h = 1.9; if (red) arch(P, x, y, w, .16, 2, pat); P.r(x, y, w, h, blk(.10)); P.r(x, y, w, .04, blk(.35)); P.r(x, y, .03, h, blk(.28)); P.r(x + w - .02, y, .02, h, wht(.08)); P.sill(x - .08, y + h, w + .16, .1, red ? STONE : wallC, .2); } if (rand() < .4) P.streak(rr(.4, 4.2), 0, rr(1, 3), rr(.2, .5), .12); if (rand() < .25) P.streak(rr(.4, 4.2), 0, rr(1, 2.4), rr(.1, .3), .13, '224,218,206'); }
        else if (pat === 'conc' || pat === 'flat') { P.r(0, 0, BW, .015, blk(.2)); P.r(0, .015, BW, .012, wht(.2)); if (pat === 'conc') { for (const x of [.7, 1.9, 3.1, 4.3]) for (const y of [.9, 2.7]) P.r(x, y, .04, .04, blk(.15)); /* the holes of the ties: seen from close by light.js draws them */ } else P.r(0, 0, .014, FL, blk(.13)); if (rand() < .45) P.streak(rr(.4, 4.2), .02, rr(.8, 3), rr(.15, .5), .1); }
        else if (pat === 'panel') { for (const v of [0, 1.25, 2.5, 3.75]) { P.r(v, 0, .03, FL, blk(.28)); P.r(v + .03, 0, .03, FL, wht(.14)); } P.r(0, 0, BW, .03, blk(.3)); P.r(0, 1.8, BW, .02, blk(.18)); }
        else if (pat === 'corr') { if (rand() < .5) P.streak(rr(.4, 4.6), 0, rr(1, 3), rr(.2, .5), .16, '104,62,34'); }
        if (i === 3) { const x = 4.45; P.r(x + .12, 0, .07, FL, blk(.2)); P.r(x, 0, .12, FL, rgb(wallC, .82)); P.r(x + .02, 0, .035, FL, wht(.18)); P.r(x + .09, 0, .03, FL, blk(.22)); P.r(x - .03, 1.7, .18, .06, rgb(wallC, .6)); }
      }
    }
    return finish(g, m, W, Hh, pat, 'f_' + key);
  };
  // pack glass into alpha and, unless Tex.full, divide by the reference wall colour
  const finish = (g, m, W, Hh, pat, name) => {
    const d = g.getImageData(0, 0, W, Hh).data, a = m.getImageData(0, 0, W, Hh).data;
    drop(g.canvas); drop(m.canvas);
    if (Tex.full) for (let p = 3; p < d.length; p += 4) d[p] = a[p - 3];
    else { const lut = REF[pat].map(r => { const t = new Uint8Array(256); for (let v = 0; v < 256; v++) t[v] = Math.min(255, v / r); return t; }), [A, B, C] = lut, r = REF[pat], l = 1 / (r[0] * .3 + r[1] * .59 + r[2] * .11), k = pat === 'brick' ? Math.min(l, 1.5) : l; for (let p = 0; p < d.length; p += 4) { if (a[p] > 29) { d[p] *= k; d[p + 1] *= k; d[p + 2] *= k; } else { d[p] = A[d[p]]; d[p + 1] = B[d[p + 1]]; d[p + 2] = C[d[p + 2]]; } d[p + 3] = a[p]; } }
    City.free(a);
    return upload(d, W, Hh, { name });
  };
  // City data material (0 brick, 1 painted brick, 2 concrete, 3 stucco, 4 metal, 5 glass, 6 wood, 7 corrugated, 8 stone) and window
  // type -> the [pattern, window] to use. Combinations with next to no wall area fall back to a near match to save memory
  const choose = (mat, win) => {
    if (mat === 5) return win === 'blank' ? ['panel', 'blank'] : ['glass', 'curtain'];
    const p = ['brick', 'pbrick', 'conc', 'flat', 'panel', 'glass', 'siding', 'corr', 'conc'][mat] || 'flat';
    if (win === 'blank' || p === 'corr') return [p, 'blank']; if (win === 'curtain') return ['glass', 'curtain']; if (p === 'siding') return [p, 'bay']; if (win === 'bay') return ['flat', 'punched']; if (p === 'panel') return [p, 'punched'];
    if (win === 'arched') return p === 'brick' ? [p, win] : [p, 'grid']; if (win === 'ribbon') return p === 'brick' || p === 'pbrick' ? [p, 'grid'] : ['flat', 'ribbon']; if (p === 'pbrick') return [p, 'grid']; if (p === 'flat' && win === 'grid') return ['conc', 'grid'];
    return [p, win];
  };
  // normal map for one bay by one storey of a facade (set normalMapTiling to 4,4). Null where it would add nothing
  const facadeNrm = (pat, win) => {
    const key = pat + '_' + win, brick = pat === 'brick' || pat === 'pbrick'; if (brick || win === 'curtain' || pat !== 'siding') return null; // bricks get their relief in the shader (light.js, RELIEF)
    const Hh = 192, W = brick ? 192 : 64, h = new Float32Array(W * Hh);
    if (brick) { const per = Math.round(BAY[win] / .212); for (let y = 0; y < Hh; y++) { const c = y >> 2, head = c % 6 === 2, bw = W / (head ? per * 2 : per); for (let x = 0; x < W; x++) { const u = (x + .5) / bw + (c % 2) * .5, f = (u - Math.floor(u)) * bw; h[y * W + x] = ((y & 3) === 3 || f < 1 ? 0 : .8 + .3 * hash(Math.floor(u) % (per * 2), c)); } } }
    else for (let y = 0; y < Hh; y++) { const f = (y % 9.6) / 9.6; for (let x = 0; x < W; x++) h[y * W + x] = f * 1.6; }
    const O = OPEN[key]; if (O) { const kx = W / BAY[win], ky = Hh / FL, [x, y, w, q, rise] = O; for (let yy = Math.floor((y - (rise || 0) * .6) * ky); yy < (y + q + .11) * ky; yy++) for (let xx = Math.floor(x * kx); xx < (x + w) * kx; xx++) if (xx >= 0 && xx < W) h[yy * W + xx] = yy > (y + q) * ky ? 2 : 0; }
    return normals(h, W, Hh, brick ? .42 : .5, 'n_' + key);
  };

  // ---------- road and sidewalk, four things in one picture so that one look gives them all: r = brightness (1/2 on average), g, b = slope of the surface, a = shine
  const pack = (n, l, h, k, gl, name) => { let m = 0; for (let i = 0; i < l.length; i += 7) m += l[i]; m = 127 / (m / Math.ceil(l.length / 7)); const d = new Uint8Array(n * n * 4), c = v => v < 0 ? 0 : v > 255 ? 255 : v, M = n - 1; for (let y = 0, p = 0; y < n; y++) { const u = (y + M & M) * n, v = (y + 1 & M) * n, r = y * n; for (let x = 0; x < n; x++, p += 4) { d[p] = c(l[r + x] * m); d[p + 1] = c(127.5 + (h[r + (x + M & M)] - h[r + (x + 1 & M)]) * k); d[p + 2] = c(127.5 + (h[v + x] - h[u + x]) * k); d[p + 3] = gl[r + x]; } } City.free(l); City.free(h); City.free(gl); return upload(d, n, n, { name, linear: 1, aniso: 12 }); };
  // asphalt, 3.5 m a tile, 3.4 mm a point: crushed stone packed shoulder to shoulder, 3 to 13 mm, in black binder with sand. Traffic has bared the stones: most are grey, one in fifteen paler, one in ten nearly black.
  // Here and there a stone is gone, and drops of oil and trodden gum have left round dark spots
  const roadTex = () => {
    const n = 1024, M = n - 1, l = new Float32Array(n * n), h = new Float32Array(n * n), gl = new Uint8Array(n * n), mid = field(256, 32, 3, .6), w = white();
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x, m = mid[(y >> 2) * 256 + (x >> 2)], q = w[((y & 255) << 8) + (x + (y >> 8) * 53 + (x >> 8) * 91 & 255)]; l[i] = .60 + m * .05 + q * .14; h[i] = q * .25; gl[i] = 66 + m * 16; }
    const stone = (X, Y, r, v, top) => { const R = Math.ceil(r + .5), x0 = Math.floor(X), y0 = Math.floor(Y), e = 1 / (r * r), g = rr(.7, 1.3); for (let y = y0 - R; y <= y0 + R; y++) for (let x = x0 - R; x <= x0 + R; x++) { const dx = x + .5 - X, dy = y + .5 - Y, q = (dx * dx * g + dy * dy / g) * e; if (q > 1.2) continue; const k = (y & M) * n + (x & M), t = q < .6 ? 1 : (1.2 - q) / .6; if (top - q * .5 < h[k] - .3) continue; l[k] += (v - l[k]) * t; h[k] = top - q * .55; gl[k] = 84 + 22 * v; } };
    const shade = () => { const t = rand(); return t < .045 ? rr(1.40, 1.85) : t < .16 ? rr(.52, .68) : t < .60 ? rr(.82, 1.02) : rr(1.02, 1.28); };
    for (let j = 0; j < n; j += 2) for (let i = 0; i < n; i += 2) if (rand() < .62) stone(i + rand() * 2, j + rand() * 2, rr(.55, 1.05), shade(), .7);
    for (let j = 0; j < n; j += 4) for (let i = 0; i < n; i += 4) if (rand() < .26) stone(i + rand() * 4, j + rand() * 4, rr(1, 1.75), shade(), 1);
    for (let s = 0; s < 900; s++) stone(rand() * n, rand() * n, rr(.8, 1.9), .34, -.4); // holes
    for (let s = 0; s < 92; s++) { const X = rand() * n, Y = rand() * n, r = rand() < .75 ? rr(1.6, 3.6) : rr(3.6, 8), a = rr(.35, .75), R = Math.ceil(r * 1.4), f = rr(.7, 1); for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const q = Math.hypot(i, j / f) / r + mid[((Y + j) & 255) * 256 + ((X + i) & 255)] * .3; if (q > 1.2) continue; const k = (Y + j & M) * n + (X + i & M), t = a * Math.min(1, (1.2 - q) * 2.5); l[k] *= 1 - t * .72; gl[k] += 30 * t; h[k] += (.5 - h[k]) * t * .6; } }
    return pack(n, l, h, 34, gl, 'road');
  };
  // How old asphalt breaks: the net of cracks called alligator skin, 24 pieces to a tile (ground.js, BROKEN). Its own random numbers: the row that all other pictures share must not be moved.
  //   r  distance to the nearest crack, 1 = .012 of a tile     g, b  two numbers for each piece     a  distance to the second nearest: small in the corners where cracks meet
  const crackTex = () => {
    const N = 512, d = new Uint8Array(N * N * 4);
    const chance = (i, j, s) => { let h = Math.imul(i + 71, 374761393) ^ Math.imul(j + 13, 668265263) ^ Math.imul(s + 5, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
    const wave = (V, m, s, amp) => { // smooth noise added to V, m waves to a tile, -amp to amp
      const L = new Float32Array(m * m), ease = t => t * t * (3 - 2 * t); for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) L[j * m + i] = (chance(i, j, s) * 2 - 1) * amp;
      for (let y = 0; y < N; y++) { const v = (y + .5) / N * m, j = v | 0, q = ease(v - j), a = j * m, b = (j + 1) % m * m; for (let x = 0; x < N; x++) { const u = (x + .5) / N * m, i = u | 0, p = ease(u - i), k = (i + 1) % m, top = L[a + i] + (L[a + k] - L[a + i]) * p; V[y * N + x] += top + (L[b + i] + (L[b + k] - L[b + i]) * p - top) * q; } }
    };
    const net = (m, bend, s, out) => { // m x m pieces; bend: how crooked the lines are
      const px = new Float32Array(m * m), py = new Float32Array(m * m), U = new Float32Array(N * N), V = new Float32Array(N * N); for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { px[j * m + i] = .5 + .84 * (chance(i, j, s) - .5); py[j * m + i] = .5 + .84 * (chance(i, j, s + 1) - .5); }
      [1, 3, 7].forEach((k, q) => { const amp = bend * [1, .5, .3][q]; wave(U, m * k, s + 2 + q, amp); wave(V, m * k, s + 5 + q, amp); });
      const DX = new Float32Array(25), DY = new Float32Array(25), K = new Int32Array(25);
      for (let y = 0, o = 0; y < N; y++) for (let x = 0; x < N; x++, o++) {
        const u = (x + .5) / N * m + U[o], v = (y + .5) / N * m + V[o], I = Math.floor(u), J = Math.floor(v); let best = 9, at = 0;
        for (let j = -2, n = 0; j < 3; j++) { const row = (J + j + m) % m * m; for (let i = -2; i < 3; i++, n++) { const k = K[n] = row + (I + i + m) % m, dx = DX[n] = I + i + px[k] - u, dy = DY[n] = J + j + py[k] - v, e = dx * dx + dy * dy; if (e < best) { best = e; at = n; } } }
        const k0 = K[at], x0 = DX[at], y0 = DY[at]; let one = 9, two = 9; for (let n = 0; n < 25; n++) {
          if (n === at) continue; const dx = DX[n], dy = DY[n], f = dx * dx + dy * dy - best; if (f > 4 * two * two + 4 * two * 1.6) continue; const ax = dx - x0, ay = dy - y0, e = f / (2 * Math.sqrt(ax * ax + ay * ay));
          if (e > two) continue; if (e < one) { two = one; one = e; } else two = e;
        }
        out(o * 4, one / m, two / m, k0);
      }
    };
    const byte = v => v > 1 ? 255 : v * 255 + .5 | 0;
    net(24, .20, 1, (o, a, b, k) => { d[o] = byte(a / .012); d[o + 1] = byte(chance(k, 5, 9)); d[o + 2] = byte(chance(k, 3, 9)); d[o + 3] = byte(b / .012); });
    return upload(d, N, N, { name: 'cracks', linear: 1, aniso: 8 });
  };
  // sidewalk: 4 x 4 flags of 3 feet. 0-9 plain, each with its own broom strokes and stains; 10 cracked across, 11 a corner gone and filled, 12 stones laid bare, 13 the paver's stamp, 14 stained by rust, 15 patched
  const walkTex = () => {
    const n = 1024, F = 256, l = new Float32Array(n * n), h = new Float32Array(n * n), gl = new Uint8Array(n * n), big = field(256, 4, 6, .6), w = white(), c = canvas(n), g = ctx(c); g.fillStyle = '#808080'; g.fillRect(0, 0, n, n);
    const at = (i, f) => { g.save(); g.translate((i & 3) * F, (i >> 2) * F); g.beginPath(); g.rect(3, 3, F - 6, F - 6); g.clip(); f(); g.restore(); }, crack = (x, y, a, m, o) => { g.strokeStyle = `rgba(26,24,22,${o})`; g.lineWidth = 1.6; g.beginPath(); g.moveTo(x, y); for (let q = 0; q < m; q++) { a += rr(-.55, .55); x += Math.cos(a) * 9; y += Math.sin(a) * 9; g.lineTo(x, y); } g.stroke(); };
    for (let i = 0; i < 16; i++) at(i, () => { // no gum and no stains here: they would come back on every twelfth flag. The pavement shader (ground.js) strews them, lived.js lays them where they have a cause. Only a little unevenness
      const m = rr(1, 7) | 0; for (let q = 0; q < m * 6; q++) rand();
      for (let q = 0; q < 2; q++) { const x = rr(20, 236), y = rr(20, 236), r = rr(16, 60), z = g.createRadialGradient(x, y, 0, x, y, r), a = rr(.02, .07); z.addColorStop(0, `rgba(62,54,44,${a})`); z.addColorStop(1, 'rgba(62,54,44,0)'); g.fillStyle = z; g.fillRect(x - r, y - r, 2 * r, 2 * r); } });
    at(10, () => { crack(2, 88, .3, 34, .95); crack(120, 128, 1.4, 16, .8); }); at(11, () => { g.fillStyle = 'rgba(72,70,68,.8)'; g.beginPath(); g.moveTo(256, 150); g.lineTo(212, 176); g.lineTo(188, 214); g.lineTo(160, 256); g.lineTo(256, 256); g.fill(); crack(256, 146, 2.7, 9, .9); crack(200, 190, 3.6, 12, .7); });
    at(13, () => { g.translate(F, 0); g.scale(-1, 1); /* the pavement's own frame is a mirror image */ g.font = '700 21px "Barlow Condensed","Overpass",Arial,sans-serif'; g.textAlign = 'center'; for (const [o, k] of [[1.6, 'rgba(214,210,202,.9)'], [0, 'rgba(58,54,50,.95)']]) { g.fillStyle = g.strokeStyle = k; g.lineWidth = 2; g.strokeRect(66 + o, 92 + o, 124, 72); g.fillText('T. ROSSI', 128 + o, 118 + o); g.fillText('CEMENT WORK', 128 + o, 138 + o, 112); g.fillText('1926', 128 + o, 158 + o); } });
    at(14, () => { for (let q = 0; q < 5; q++) { const x = rr(60, 190); g.fillStyle = `rgba(70,46,30,${rr(.12, .3)})`; g.fillRect(x, 0, rr(4, 16), rr(90, 250)); } }); at(15, () => { g.fillStyle = 'rgba(176,172,164,.75)'; g.fillRect(40, 60, 130, 116); g.strokeStyle = 'rgba(36,34,32,.8)'; g.lineWidth = 1.6; g.strokeRect(40, 60, 130, 116); });
    const T = g.getImageData(0, 0, n, n).data; drop(c); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const i = y * n + x, a = x & F - 1, b = y & F - 1, q = Math.min(a, F - a, b, F - b), id = (y >> 8) * 4 + (x >> 8), st = big[(y >> 2) * 256 + (x >> 2)], s2 = big[((y * 3 >> 1) & 255) * 256 + ((x * 3 >> 1) + 50 & 255)], sp = w[((y & 255) << 8) + (x + (y >> 8) * 53 & 255)], br = w[((id & 1 ? y : x) + id * 37 & 255) * 256 + ((id & 1 ? x : y) >> 5) + id * 11 & 65535], t = T[i * 4] / 128, bare = id === 12 && q > 5 ? 1 : 0;
      l[i] = (1 + st * .055 + s2 * .03 + sp * (.03 + .16 * bare) + br * .018) * t * (q < 1.5 ? .60 : q < 3 ? .90 : q < 11 ? 1.045 : 1); h[i] = (q < 1.5 ? -1.6 : q < 4 ? -.7 : 0) + sp * (.2 + bare) + br * (q > 12 ? .5 : .05) + st * .7 + (t < .75 ? -1 : 0); gl[i] = 52 + st * 14 + (t < .8 ? 26 : 0); }
    City.free(T); return pack(n, l, h, 17, gl, 'walk');
  };
  // small plain copies for roofs and the few things that want an ordinary picture
  const greyTex = (name, v, flags) => { const n = flags ? 512 : 256, b = field(256, 4, 6, .6), w = white(), d = new Uint8ClampedArray(n * n * 4), h = n >> 8; for (let y = 0, i = 0; y < n; y++) for (let x = 0; x < n; x++, i += 4) { let q = v * (1 + b[(y >> h) * 256 + (x >> h)] * .06 + w[(y & 255) * 256 + (x * 5 + (y >> 8) * 77 & 255)] * .05); if (flags) { const e = Math.min(x & 127, 127 - (x & 127), y & 127, 127 - (y & 127)); q *= (e < 1 ? .55 : e < 2 ? .85 : e < 6 ? 1.03 : 1) * (.93 + .12 * hash(x >> 7, (y >> 7) + 40)); } d[i] = q; d[i + 1] = q * .997; d[i + 2] = q * .985; d[i + 3] = 255; } return upload(d, n, n, { name }); };
  // mown lawn seen from standing height: short blades that cross each other, light ones over dark ones, soft clumps, a little dry thatch
  const grassTex = () => {
    const n = 512, w = white(), big = field(256, 4, 5, .55), clump = field(256, 32, 3, .6), d = new Uint8ClampedArray(n * n * 4);
    const at = (a, b) => w[((b & 255) << 8) + (((a & 511) + ((b & 511) >> 8) * 97) & 255)], smear = (x, y, i, j) => at(x, y) + at(x + i, y + j) + at(x + 2 * i, y + 2 * j) + at(x + 3 * i, y + 3 * j); // white noise drawn out along a direction
    for (let y = 0, p = 0; y < n; y++) for (let x = 0; x < n; x++, p += 4) {
      const dir = clump[(y >> 1) * 256 + (x >> 1)], turn = (dir * 3 | 0), s = Math.max(smear(x, y, turn, 1), smear(x + 71, y + 38, -1 - turn, 2), smear(x + 190, y + 123, 2, -turn)) * .5 - .45;
      const b = big[(y >> 1) * 256 + (x >> 1)], c = clump[((y >> 1) + 90 & 255) * 256 + ((x >> 1) + 40 & 255)], dry = Math.max(0, c - .45) * 40, v = 186 + s * 52 + b * 11 + dir * 7;
      d[p] = v * .94 + dry; d[p + 1] = v + dry * .5; d[p + 2] = v * .82; d[p + 3] = 255;
    }
    return upload(d, n, n, { name: 'grass' });
  };

  // ---------- street level: 16 m x 4.2 m, four self-contained 4 m modules. The bottom 0.45 m is below the sidewalk
  const groundTex = (pat = 'flat') => {
    if (!REF[pat]) pat = 'flat'; const W = 1536, Hh = 384, c = canvas(W, Hh), k = canvas(W, Hh), g = ctx(c), m = ctx(k), P = painter(g, m), wc = REF[pat].map(v => v * 255), r = P.r, F = 3.75, dark = SASH[pat] || SASH.flat, brick = pat === 'brick' || pat === 'pbrick';
    stamp(g, wallPixels(pat, 'punched', W, Hh, brick ? { rows: 56, per: 75 } : 0), 0, 0); m.fillStyle = 'rgb(28,28,28)'; m.fillRect(0, 0, W, Hh); P.at(0, 0, W / 16, Hh / 4.2);
    r(0, 0, 16, .22, rgb(wc, .97)); r(0, .22, 16, .012, wht(.3)); P.fadeY(0, .23, 16, .12, .3, 0); // underside of the belt course
    r(0, 3.12, 16, 1.1, rgb(wc, .74)); r(0, 3.12, 16, .012, wht(.35)); r(0, 3.132, 16, .02, blk(.18)); for (let i = 0; i < 40; i++) P.streak(rand() * 16, 3.15, rr(.2, .5), rr(.04, .2), .1); P.fadeY(0, 3.3, 16, .45, 0, .3, '34,30,26'); r(0, F, 16, .5, blk(.4));
    const box = (x, y, w, h, c) => { r(x + .02, y + .03, w, h, blk(.3)); r(x, y, w, h, rgb(c)); r(x, y, w, .012, wht(.3)); r(x, y, .012, h, wht(.18)); r(x + w - .012, y, .012, h, blk(.3)); r(x, y + h - .012, w, .012, blk(.35)); };
    const lamp = (x, y) => { r(x - .02, y + .02, .16, .3, blk(.18)); box(x, y, .11, .24, [44, 46, 48]); r(x + .02, y + .15, .07, .07, 'rgb(236,226,196)'); };
    const door = (x, y, w, c, glazed) => { P.hole(x - .05, y - .05, w + .1, F - y + .5, .07); r(x, y, w, F - y - .03, rgb(c)); if (glazed) { P.glass(x + .13, y + .14, w - .26, F - y - .55, { kind: 'dark', reveal: .08 }); r(x, F - .27, w, .24, rgb(c, .82)); } else { for (const [a, b] of [[.16, .75], [1.08, .72]]) { r(x + .13, y + a, w - .26, b, blk(.12)); r(x + .13, y + a, w - .26, .014, blk(.35)); r(x + .13, y + a + b, w - .26, .014, wht(.22)); } r(x + .02, F - .25, w - .04, .2, 'rgb(118,120,120)'); } r(x, y, .012, F - y, wht(.2)); P.fadeY(x, y, w, .14, .55, 0); box(x + w - .12, y + 1.02, .05, .22, [168, 166, 158]); r(x - .05, F - .03, w + .1, .06, 'rgb(128,126,120)'); };
    // 0-4 m: entrance with side light and transom, entry phone, fire department connection
    P.hole(.55, .72, 2.5, F - .62, .12); r(.6, .8, 2.4, F - .8, rgb(dark)); P.glass(.68, .88, 2.24, .52, { reveal: .16, kind: 'dark' }); P.glass(1.86, 1.52, 1.06, 1.66, { kind: 'stuff', reveal: .12 }); r(1.86, 3.2, 1.06, .52, rgb(dark, 1.25)); door(.72, 1.5, 1.0, [86, 60, 44], 1); P.bar(.6, 1.42, 2.4, .07, dark); P.bar(1.77, 1.42, .07, F - 1.42, dark); box(3.3, 2.05, .17, .3, [150, 152, 152]); r(3.33, 2.09, .11, .07, 'rgb(40,46,48)'); for (let i = 0; i < 6; i++) r(3.335 + (i % 3) * .04, 2.2 + (i / 3 | 0) * .05, .025, .03, 'rgb(70,72,72)'); lamp(3.33, .72);
    for (const x of [3.42, 3.66]) { g.fillStyle = blk(.3); g.beginPath(); g.arc(x + .02, 3.42, .1, 0, 7); g.fill(); g.fillStyle = 'rgb(152,120,62)'; g.beginPath(); g.arc(x, 3.4, .09, 0, 7); g.fill(); g.fillStyle = 'rgb(112,34,28)'; g.beginPath(); g.arc(x, 3.4, .066, 0, 7); g.fill(); }
    // 4-8 m: wide steel sash over a bulkhead that has been painted over more than once
    P.hole(4.45, .8, 3.1, 2.1, .1); P.sash(4.5, .9, 1.5, 1.98, 4, 4, dark, { kind: 'dark', vents: [[1, 1, 2, 2]] }); P.sash(6.02, .9, 1.48, 1.98, 4, 4, dark, { kind: 'stuff', vents: [[1, 1, 2, 2]] }); P.sill(4.38, 2.9, 3.24, .11, pat === 'brick' ? STONE : wc.map(v => v * .95), .22); r(5.1, 3.22, 1.15, .4, rgb(wc, .80)); r(6.7, 3.3, .6, .3, rgb(wc, .69)); box(7.66, 2.86, .13, .2, [128, 130, 130]); r(7.705, .3, .035, 2.56, rgb(wc, .8)); r(7.74, .3, .012, 2.56, blk(.25));
    // 8-12 m: roll-up door with steel guides, hood and bollard-scuffed jambs
    P.hole(8.42, .62, 3.16, F - .5, .1); r(8.42, .62, 3.16, .3, 'rgb(104,107,108)'); r(8.42, .62, 3.16, .015, wht(.35)); r(8.42, .9, 3.16, .025, blk(.5)); const sl = .075; for (let y = .92, i = 0; y < F - .1; y += sl, i++) { const v = 146 + (hash(i, 5) - .5) * 9; r(8.52, y, 2.96, sl, `rgb(${v},${v + 2},${v + 2})`); r(8.52, y, 2.96, .014, wht(.22)); r(8.52, y + sl - .02, 2.96, .02, blk(.42)); } r(8.52, F - .1, 2.96, .1, 'rgb(70,72,73)'); P.fadeY(8.52, .92, 2.96, .3, .5, 0); P.fadeY(8.52, 2.7, 2.96, 1.05, 0, .22, '52,44,34'); for (const x of [8.42, 11.48]) { r(x, .9, .1, F, 'rgb(88,91,92)'); r(x, .9, .014, F, wht(.25)); } for (let i = 0; i < 5; i++) r(rr(8.6, 10.6), rr(2.4, 3.5), rr(.2, .8), .012, blk(.22)); box(9.92, 3.38, .16, .06, [40, 41, 42]); for (const x of [8.3, 11.58]) r(x, 2.75, .12, 1.0, 'rgb(170,142,54)'); for (const x of [8.3, 11.58]) for (let y = 2.8; y < F; y += .25) r(x, y, .12, .1, blk(.5)); lamp(11.74, .8);
    // 12-16 m: barred window, louvred utility door, gas meters
    P.hole(12.4, 1.0, 1.35, 1.35, .08); P.alum(12.44, 1.07, 1.27, 1.26, [1, 1], dark, { kind: 'dark', reveal: .18 }); for (let i = 0; i <= 10; i++) { r(12.42 + i * .129, 1.0, .022, 1.36, 'rgb(50,51,53)'); r(12.442 + i * .129, 1.0, .01, 1.36, blk(.3)); } for (const y of [1.12, 2.2]) r(12.4, y, 1.35, .03, 'rgb(56,57,59)'); P.sill(12.32, 2.36, 1.5, .08, pat === 'brick' ? STONE : wc.map(v => v * .95), .2);
    door(14.3, 1.5, 1.0, [104, 110, 110], 0); r(14.42, 2.66, .76, .6, 'rgb(84,88,88)'); for (let y = 2.68; y < 3.24; y += .055) { r(14.44, y, .72, .02, blk(.5)); r(14.44, y + .02, .72, .012, wht(.16)); }
    r(12.35, 3.02, 1.55, .035, 'rgb(150,152,150)'); r(12.35, 3.055, 1.55, .015, blk(.4)); for (let i = 0; i < 3; i++) { const x = 12.45 + i * .5; r(x + .05, 3.03, .03, .2, 'rgb(142,144,142)'); r(x + .22, 3.03, .03, .2, 'rgb(142,144,142)'); g.fillStyle = blk(.32); g.beginPath(); g.ellipse(x + .18, 3.38, .15, .17, 0, 0, 7); g.fill(); g.fillStyle = 'rgb(146,149,148)'; g.beginPath(); g.ellipse(x + .15, 3.34, .14, .16, 0, 0, 7); g.fill(); g.fillStyle = wht(.2); g.beginPath(); g.ellipse(x + .12, 3.29, .08, .08, 0, 0, 7); g.fill(); r(x + .08, 3.24, .14, .07, 'rgb(38,40,42)'); r(x + .09, 3.25, .12, .03, 'rgb(188,190,184)'); } r(13.94, .3, .05, F - .3, 'rgb(136,138,136)'); r(13.99, .3, .014, F - .3, blk(.35)); box(15.5, 1.7, .24, .24, [158, 160, 158]); for (let i = 0; i < 4; i++) r(15.53, 1.735 + i * .05, .18, .02, blk(.45)); P.streak(15.62, 1.95, .5, .16, .14);
    return finish(g, m, W, Hh, pat, 'ground_' + pat);
  };

  // ---------- shopfronts: 2 columns x 5 rows, each cell stands for 6.5 m x 3.3 m, the sidewalk at 3.05 m
  const KIND = { cafe: 0, restaurant: 1, bar: 2, club: 2, shop: 3, gallery: 9, market: 4, gym: 5, salon: 3, bank: 6, office: 6, hotel: 6, garage: 7, vacant: 8, other: 6 };
  const shopTex = () => {
    const c = canvas(1024, 1280), k = canvas(1024, 1280), g = ctx(c), m = ctx(k), P = painter(g, m), r = P.r; m.fillStyle = 'rgb(28,28,28)'; m.fillRect(0, 0, 1024, 1280);
    const LENS = 6, F = 3.05, VX = 3.25, VY = 1.45, pr = (x, y, d) => { const s = LENS / (LENS + d); return [VX + (x - VX) * s, VY + (y - VY) * s]; };
    const poly = (pts, c) => { g.fillStyle = c; g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.fill(); };
    const dim = d => 1.3 / (1 + d * .13), face = (x, y, w, h, d, c, a = 1) => { const p = pr(x, y, d), q = pr(x + w, y + h, d); r(p[0], p[1], q[0] - p[0], q[1] - p[1], rgb(c, dim(d), a)); };
    // solid block with its front at depth d, going back t
    const block = (x, y, w, h, d, t, c) => { const a = [pr(x, y, d), pr(x + w, y, d), pr(x + w, y, d + t), pr(x, y, d + t)]; if (y > VY) poly(a, rgb(c, dim(d) * 1.35)); if (x > VX) poly([pr(x, y, d), pr(x, y, d + t), pr(x, y + h, d + t), pr(x, y + h, d)], rgb(c, dim(d) * .6)); if (x + w < VX) poly([pr(x + w, y, d), pr(x + w, y, d + t), pr(x + w, y + h, d + t), pr(x + w, y + h, d)], rgb(c, dim(d) * .6)); face(x, y, w, h, d, c); };
    const glow = (x, y, rad, c, a) => { const q = g.createRadialGradient(x, y, 0, x, y, rad); q.addColorStop(0, `rgba(${c},${a})`); q.addColorStop(1, `rgba(${c},0)`); g.fillStyle = q; g.fillRect(x - rad, y - rad, 2 * rad, 2 * rad); };
    const pendant = (x, y, d, c = '255,214,150') => { const p = pr(x, y, d), s = LENS / (LENS + d); r(p[0] - .006, .1, .012, p[1] - .1, 'rgba(14,13,12,.8)'); glow(p[0], p[1] + .06 * s, .5 * s, c, .3); r(p[0] - .09 * s, p[1] - .06 * s, .18 * s, .09 * s, 'rgb(30,29,28)'); r(p[0] - .07 * s, p[1] + .03 * s, .14 * s, .025 * s, 'rgb(255,234,190)'); };
    const strip = (x, y, w, d, c = 'rgba(244,246,240,.9)') => { const a = pr(x, y, d), b = pr(x + w, y, d + .12); r(a[0], a[1], b[0] - a[0], .025, c); };
    const table = (x, d, w = .7, wood = [92, 66, 46]) => { block(x, F - .76, w, .04, d, .6, wood); face(x + w / 2 - .03, F - .72, .06, .7, d + .3, [26, 25, 25]); for (const e of [-.42, w + .06]) { face(x + e, F - .46, .36, .05, d + .25, wood, .95); face(x + e + (e < 0 ? 0 : .32), F - .92, .045, .5, d + .25, [38, 32, 28]); for (const l of [.02, .31]) face(x + e + l, F - .42, .03, .42, d + .3, [30, 27, 25]); } };
    const goods = (x, y, w, d, hmax, pal, step = .1) => { for (let a = x; a < x + w - step * .6; a += step * rr(.9, 1.15)) { const h = hmax * rr(.45, 1); face(a, y - h, step * .84, h, d, pick(pal).map(v => v * rr(.8, 1.1))); } };
    const shelves = (x, w, y0, y1, n, d, frame, pal, step) => { block(x, y0, w, y1 - y0, d + .4, .1, frame.map(v => v * .55)); for (let i = 1; i <= n; i++) { const y = y0 + (y1 - y0) * i / n; goods(x + .04, y - .02, w - .08, d, (y1 - y0) / n * .72, pal, step); face(x, y - .02, w, .035, d, frame); } face(x, y0, .04, y1 - y0, d, frame); face(x + w - .04, y0, .04, y1 - y0, d, frame); };
    const MUTED = [[132, 58, 48], [164, 128, 70], [70, 92, 84], [58, 74, 102], [172, 164, 148], [96, 82, 68], [188, 180, 166], [120, 92, 108]], BOX = [[168, 58, 44], [196, 158, 62], [70, 112, 74], [72, 98, 142], [206, 200, 186], [150, 92, 52], [214, 208, 196]], BOTTLE = [[86, 58, 30], [40, 66, 44], [122, 94, 48], [150, 146, 134], [60, 34, 26]];
    for (let q = 0; q < 10; q++) {
      const X = (q % 2) * 512, Y = (q >> 1) * 256; for (const u of [g, m]) { u.save(); u.setTransform(1, 0, 0, 1, 0, 0); u.beginPath(); u.rect(X, Y, 512, 256); u.clip(); } P.at(X, Y, 512 / 6.5, 256 / 3.3);
      const fr = [[34, 37, 39], [58, 42, 33], [24, 25, 27], [206, 203, 194], [44, 66, 54], [30, 32, 35], [72, 77, 81], [92, 96, 98], [96, 98, 99], [36, 37, 38]][q];
      const [wall, floor, ceil] = [[[124, 104, 82], [92, 80, 68], [48, 44, 40]], [[96, 62, 46], [62, 48, 40], [38, 32, 29]], [[46, 36, 34], [34, 29, 28], [22, 20, 20]], [[164, 158, 148], [122, 106, 88], [142, 140, 134]], [[142, 142, 130], [118, 116, 110], [120, 122, 118]], [[74, 78, 82], [42, 43, 45], [52, 54, 57]], [[136, 140, 142], [86, 88, 90], [116, 118, 118]], [[96, 96, 92], [84, 82, 78], [60, 60, 58]], [[118, 112, 102], [96, 90, 82], [84, 82, 78]], [[186, 184, 178], [128, 124, 118], [150, 149, 146]]][q], D = 5.2;
      // the room, seen in one-point perspective from the street
      const A = [pr(0, .1, 0), pr(6.5, .1, 0), pr(6.5, F, 0), pr(0, F, 0)], B = [pr(0, .1, D), pr(6.5, .1, D), pr(6.5, F, D), pr(0, F, D)]; r(0, 0, 6.5, 3.3, rgb(wall, .5));
      const grad = (y0, y1, c, a, b) => { const z = g.createLinearGradient(0, y0, 0, y1); z.addColorStop(0, rgb(c, a)); z.addColorStop(1, rgb(c, b)); return z; };
      poly([A[0], A[1], B[1], B[0]], grad(A[0][1], B[0][1], ceil, 1.05, .7)); poly([A[3], A[2], B[2], B[3]], grad(B[3][1], A[3][1], floor, .7, 1.45)); poly([A[0], B[0], B[3], A[3]], rgb(wall, .82)); poly([A[1], B[1], B[2], A[2]], rgb(wall, .95)); poly(B, rgb(wall, .78));
      if (q === 0) { face(.4, .5, 5.6, 1.0, D, [58, 54, 50]); for (let i = 0; i < 3; i++) { face(.7 + i * 1.75, .62, 1.5, .72, D - .05, [34, 34, 33]); for (let l = 0; l < 6; l++) face(.8 + i * 1.75, .72 + l * .09, rr(.6, 1.25), .025, D - .06, [176, 172, 160]); } block(1.0, F - 1.08, 4.4, 1.08, 3.3, .7, [104, 76, 52]); block(1.3, F - 1.5, .85, .42, 3.4, .4, [158, 160, 160]); block(3.2, F - 1.42, 1.2, .34, 3.4, .4, [150, 148, 138]); goods(3.25, F - 1.1, 1.1, 3.38, .14, [[150, 104, 58], [176, 138, 88]], .14); table(.5, 1.5); table(4.9, 1.7); table(4.4, .5); for (const x of [1.0, 2.3, 4.0, 5.3]) pendant(x, 1.02, 1.8); }
      if (q === 1) { shelves(2.0, 2.6, .75, 2.0, 3, 4.7, [70, 50, 38], BOTTLE, .12); for (const s of [.2, 4.9]) { block(s, F - 1.15, 1.5, 1.15, 2.2, .3, [92, 34, 30]); block(s, F - .5, 1.5, .5, 1.8, .4, [78, 30, 27]); } table(.45, .8, .9); table(2.75, 1.7, .9); table(4.95, .7, .9); for (const x of [.9, 1.7, 5.4]) face(x, F - .84, .07, .08, .9, [196, 192, 184]); for (const x of [.9, 2.2, 3.4, 4.6, 5.8]) pendant(x, 1.12, 1.3, '255,190,110'); face(.4, .8, .8, .7, 4.9, [120, 100, 70]); face(5.1, .8, .8, .7, 4.9, [104, 84, 66]); }
      if (q === 2) { shelves(1.2, 4.1, .6, 1.95, 3, 4.4, [62, 44, 34], BOTTLE, .1); const p = pr(3.25, 1.3, 4.4); glow(p[0], p[1], 1.25, '255,170,84', .34); block(.7, F - 1.1, 5.0, 1.1, 2.7, .6, [66, 42, 32]); face(.7, F - 1.12, 5.0, .05, 2.66, [134, 96, 62]); for (let i = 0; i < 6; i++) { face(.95 + i * .85, F - .78, .34, .07, 2.0, [44, 28, 24]); face(1.1 + i * .85, F - .7, .04, .7, 2.0, [52, 52, 52]); } for (const x of [1.1, 2.5, 4.0, 5.4]) pendant(x, 1.15, 2.4, '255,170,90'); strip(.5, .52, 1.3, 1.2, 'rgba(214,84,96,.9)'); }
      if (q === 3) { for (const [x, w] of [[.2, 1.7], [4.5, 1.8]]) shelves(x, w, .75, 2.5, 4, 3.6, [136, 122, 102], MUTED, .15); for (const [x, d] of [[.7, 1.5], [4.6, 1.3]]) { face(x, 1.45, 1.35, .03, d, [40, 40, 42]); for (const e of [0, 1.31]) face(x + e, 1.45, .035, 1.6, d, [40, 40, 42]); for (let a = .06; a < 1.24; a += .085) { const cl = pick(MUTED); face(x + a, 1.52, .075, rr(.7, .98), d, cl); face(x + a, 1.52, .016, .8, d - .01, cl.map(v => v * .6)); } } block(2.5, F - .8, 1.5, .8, 1.9, .8, [146, 120, 92]); goods(2.6, F - .81, 1.3, 2.0, .16, MUTED, .28); for (const x of [.8, 1.9, 3.1, 4.4, 5.6]) { const p = pr(x, .42, 1.6); r(p[0] - .04, p[1] - .06, .08, .1, 'rgb(40,40,40)'); glow(p[0], p[1] + .09, .42, '255,240,214', .32); } }
      if (q === 4) { for (const [x, d] of [[.1, 2.4], [2.35, 3.4], [4.6, 2.4]]) shelves(x, 1.8, 1.25, 2.95, 4, d, [176, 178, 172], BOX, .11); face(.5, .7, 5.5, 1.7, 5.0, [150, 172, 176]); for (let i = 0; i < 8; i++) face(.55 + i * .69, .75, .04, 1.6, 4.98, [54, 58, 60]); for (let i = 0; i < 3; i++) goods(.6, 1.2 + i * .4, 5.3, 4.99, .24, BOX, .13); for (const x of [.3, 4.9]) { block(x, F - .82, 1.4, .3, .5, .6, [112, 84, 56]); goods(x + .05, F - .82, 1.3, .55, .14, [[176, 74, 44], [196, 160, 56], [104, 132, 62]], .12); } for (const d of [.6, 1.8, 3]) { strip(.8, .2, 1.4, d); strip(4.2, .2, 1.4, d); } }
      if (q === 5) { face(.3, .7, 5.9, 1.9, D, [104, 112, 118]); for (let i = 0; i < 4; i++) face(1.6 + i * 1.3, .7, .03, 1.9, D - .02, [40, 42, 44]); for (const [x, d] of [[.4, 2.2], [4.5, 2.3]]) { for (const e of [0, 1.35]) face(x + e, .75, .07, 2.3, d, [28, 29, 31]); face(x, .75, 1.42, .06, d, [28, 29, 31]); face(x - .2, 1.45, 1.8, .035, d - .1, [150, 152, 152]); for (const e of [-.22, 1.5]) face(x + e, 1.22, .09, .46, d - .12, [34, 36, 40]); } for (let i = 0; i < 3; i++) { const x = .9 + i * 1.7; block(x, F - .24, .72, .2, .9, 1.2, [40, 42, 45]); face(x, F - 1.4, .05, 1.25, .95, [52, 54, 57]); face(x + .67, F - 1.4, .05, 1.25, .95, [52, 54, 57]); face(x + .08, F - 1.52, .56, .26, .92, [24, 26, 29]); } for (const d of [.5, 1.6, 2.8]) { strip(.6, .18, 2.3, d); strip(3.6, .18, 2.3, d); } }
      if (q === 6) { face(.6, .8, 2.2, 1.5, D, [164, 168, 170]); face(3.8, .9, 1.9, 1.0, D, [90, 106, 116]); for (const [x, d] of [[.4, 2.6], [2.5, 3.2], [4.5, 2.5]]) { block(x, F - .76, 1.6, .05, d, .8, [172, 164, 148]); for (const e of [.05, 1.5]) face(x + e, F - .72, .05, .72, d, [66, 68, 70]); face(x + .2, F - 1.24, .5, .32, d + .1, [22, 25, 29]); face(x + .9, F - 1.24, .5, .32, d + .1, [22, 25, 29]); face(x + .55, F - 1.02, .44, .56, d - .35, [46, 50, 54]); } block(2.35, F - 1.05, 1.7, 1.05, 1.5, .5, [150, 140, 122]); for (const x of [.5, 5.75]) { face(x - .13, F - .42, .3, .42, .7, [120, 114, 104]); for (let i = 0; i < 26; i++) { const p = pr(x + rr(-.32, .36), F - rr(.45, 1.35), .7); g.fillStyle = rgb([62, 88, 52], rr(.6, 1.15)); g.beginPath(); g.ellipse(p[0], p[1], .09, .03, rr(-1.4, 1.4), 0, 7); g.fill(); } } for (const d of [.7, 2, 3.4]) { strip(.7, .24, 2.1, d); strip(3.6, .24, 2.1, d); } }
      if (q === 9) { for (const [x, w, y, h] of [[.55, 1.3, 1.0, 1.2], [2.35, 1.8, .9, 1.3], [4.7, 1.1, 1.05, 1.3]]) { face(x + .04, y + .05, w, h, D - .04, [120, 118, 114]); face(x, y, w, h, D - .05, [214, 211, 204]); const pc2 = pick([[[150, 70, 48], [38, 56, 74]], [[188, 150, 72], [70, 82, 70]], [[54, 74, 104], [176, 110, 82]]]); face(x + .1, y + .1, w - .2, h - .2, D - .06, pc2[0]); face(x + .1, y + h * .55, w - .2, h * .45 - .1, D - .07, pc2[1]); } block(2.8, F - .95, .5, .95, 2.2, .5, [206, 204, 198]); face(2.9, F - 1.35, .3, .4, 2.4, [70, 66, 60]); for (const x of [.9, 2.1, 3.4, 4.6, 5.7]) { const p = pr(x, .3, 3.2); r(p[0] - .03, p[1] - .04, .06, .07, 'rgb(40,40,40)'); glow(p[0], p[1] + .22, .4, '255,244,224', .34); } }
      if (q === 8) { for (let i = 0; i < 8; i++) face(rr(.3, 5.8), F - rr(.1, .5), rr(.2, .6), .5, rr(1.5, 4), [120, 100, 74]); face(4.6, .9, .05, 2.1, 3, [150, 150, 144]); face(5.3, .9, .05, 2.1, 3, [150, 150, 144]); for (let i = 0; i < 7; i++) face(4.6, 1.1 + i * .28, .75, .04, 3, [150, 150, 144]); }
      P.fadeY(0, 0, 6.5, .9, .34, 0);
      // glazing: list of panes, everything else becomes frame and wall
      const doorPane = q === 7 ? [] : q === 6 || q === 5 ? [[2.36, .28, .86, .4], [3.28, .28, .86, .4], [2.42, .8, .74, 2.02], [3.34, .8, .74, 2.02]] : [[2.78, .28, .94, .4], [2.86, .82, .78, 1.82]];
      const panes = q === 7 ? [[4.95, .62, 1.2, 1.5]] : q === 6 || q === 5 ? [[.14, .28, 1.0, 2.6], [1.22, .28, 1.0, 2.6], [4.28, .28, 1.0, 2.6], [5.36, .28, 1.0, 2.6], ...doorPane] : [[.18, .28, 1.2, 2.17], [1.44, .28, 1.12, 2.17], [3.94, .28, 1.12, 2.17], [5.12, .28, 1.2, 2.17], ...doorPane];
      // papered windows
      if (q === 8) for (const [x, y, w, h] of panes.slice(0, 4)) { r(x, y, w, h * .97, 'rgb(150,132,102)'); for (let a = 0; a < 5; a++) r(x + a * w / 4 + rr(-.02, .02), y, .012, h, blk(.16)); P.fadeY(x, y, w, h, .1, .22); r(x + rr(.1, .5) * w, y, .02, h, wht(.08)); }
      // street reflections in the glass
      for (const [x, y, w, h] of panes) { const z = g.createLinearGradient(0, y, 0, y + h); z.addColorStop(0, 'rgba(150,172,188,.36)'); z.addColorStop(.45, 'rgba(140,156,168,.16)'); z.addColorStop(1, 'rgba(120,120,116,.10)'); g.fillStyle = z; g.fillRect(x, y, w, h); P.mask(x, y, w, h, q === 8 ? 84 : 120); }
      g.save(); g.beginPath(); for (const p of panes) g.rect(...p); g.clip(); g.fillStyle = 'rgba(52,50,46,.20)'; g.beginPath(); g.moveTo(0, 3.3); let hx = 0; g.lineTo(0, 1.0); while (hx < 6.5) { const y = rr(.75, 1.35), w = rr(.8, 1.8); g.lineTo(hx, y); g.lineTo(hx + w, y); hx += w; } g.lineTo(6.5, 3.3); g.fill(); { const x = rr(.4, 3.6); g.fillStyle = 'rgba(196,204,208,.16)'; g.beginPath(); g.ellipse(x + 1, 2.35, 1.0, .2, 0, Math.PI, 0); g.fill(); g.fillRect(x - .1, 2.35, 2.2, .22); } g.fillStyle = 'rgba(206,220,230,.09)'; for (const x of [.5, 4.4]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + .7, 0); g.lineTo(x - .3, 3); g.lineTo(x - 1, 3); g.fill(); } g.restore();
      // frame: everything outside the panes
      const frame = u => { u.beginPath(); u.rect(0, 0, 6.5, 3.3); for (const [x, y, w, h] of panes) { u.moveTo(x, y); u.lineTo(x, y + h); u.lineTo(x + w, y + h); u.lineTo(x + w, y); u.closePath(); } u.fill('evenodd'); }; g.fillStyle = rgb(fr); frame(g); m.fillStyle = 'rgb(56,56,56)'; frame(m);
      for (const [x, y, w, h] of panes) { P.fadeY(x, y, w, .16, .5, 0); P.fadeX(x, y, .07, h, .4, 0); r(x - .03, y - .03, w + .06, .014, blk(.3)); r(x - .02, y + h + .006, w + .04, .016, wht(.2)); r(x + w + .006, y, .014, h, wht(.12)); r(x - .02, y, .014, h, blk(.3)); }
      r(0, 0, 6.5, .02, wht(.2)); P.fadeY(0, .02, 6.5, .2, .4, 0);
      if (q === 7) { // repair garage: sectional door shut, office window
        const L = .22, WW = 4.4; r(0, 0, 6.5, 3.3, 'rgb(150,148,140)'); P.fadeY(0, 0, 6.5, .3, .3, 0); r(L - .08, .22, WW + .16, 3.1, blk(.45)); for (let i = 0; i < 5; i++) { const y = .3 + i * .56; r(L, y, WW, .56, `rgb(${152 - i * 3},${156 - i * 3},${157 - i * 3})`); r(L, y, WW, .018, wht(.3)); r(L, y + .535, WW, .025, blk(.42)); for (let a = 0; a < 5; a++) { const x = L + .1 + a * .86; if (i === 2) { P.glass(x, y + .1, .7, .34, { kind: 'dark', reveal: .06, m: 170 }); g.strokeStyle = 'rgb(84,87,88)'; g.lineWidth = .04; g.strokeRect(x, y + .1, .7, .34); } else { r(x, y + .1, .7, .34, blk(.05)); r(x, y + .1, .7, .014, blk(.22)); r(x, y + .44, .7, .014, wht(.28)); } } } P.fadeY(L, .3, WW, .3, .5, 0); P.fadeY(L, 2.4, WW, .7, 0, .28, '46,40,32'); r(L, 3.02, WW, .05, 'rgb(30,30,31)');
        P.hole(4.88, .55, 1.34, 1.62, .08); P.alum(4.92, .6, 1.26, 1.52, [1, 1], [76, 80, 82], { kind: 'stuff' }); P.sill(4.84, 2.17, 1.42, .08, [158, 156, 148], .2); for (const x of [.04, 4.68]) { r(x, 2.05, .13, 1.1, 'rgb(202,168,52)'); r(x + .1, 2.05, .03, 1.1, blk(.25)); r(x, 2.05, .02, 1.1, wht(.3)); } P.fadeY(0, 2.5, 6.5, .6, 0, .22, '40,34,28');
      } else {
        const two = q === 6 || q === 5; // doors sit back from the glass line
        for (const [x, y, w, h] of doorPane.slice(two ? 2 : 1)) { r(x - .055, y - .055, w + .11, h + .3, 'rgba(0,0,0,0)'); g.strokeStyle = rgb(fr, fr[0] > 150 ? .9 : 1.25); g.lineWidth = .05; g.strokeRect(x - .03, y - .03, w + .06, F - y); r(x + (two && x < 3 ? w - .06 : two ? .03 : w - .07), y + .75, .035, .5, 'rgb(178,178,172)'); r(x + (two && x < 3 ? w - .025 : two ? .065 : w - .035), y + .75, .014, .5, blk(.4)); } P.fadeX(two ? 2.3 : 2.62, .24, .14, F, .45, 0);
        if (!two) for (const [x, w] of [[0, 2.68], [3.82, 2.68]]) { const b = q === 0 || q === 9 ? [70, 70, 68] : q === 3 ? [182, 178, 168] : fr.map(v => v * 1.15); r(x, 2.53, w, .55, rgb(b)); r(x, 2.53, w, .02, wht(.3)); if (q === 0 || q === 2) { for (let y = 2.56; y < F; y += .1) { r(x, y, w, .01, blk(.35)); for (let a = 0; a < w; a += .2) r(x + a + ((y * 10 | 0) % 2) * .1, y, .01, .1, blk(.3)); } } else for (let a = .12; a < w - .5; a += 1.24) { r(x + a, 2.62, 1.1, .32, blk(.1)); r(x + a, 2.62, 1.1, .016, blk(.35)); r(x + a, 2.93, 1.1, .016, wht(.22)); } P.fadeY(x, 2.8, w, .28, 0, .35, '28,24,20'); }
        // lettering and notices on the glass
        const pale = 'rgba(232,230,222,.8)'; if (q !== 8) { for (let i = 0; i < 4; i++) r(2.98 + (two ? .5 : 0) + rr(0, .04), 1.0 + i * .07, rr(.26, .4), .022, pale); if (q < 5) { r(5.3, 1.9, .3, .4, 'rgba(206,196,172,.85)'); r(5.33, 1.94, .24, .16, pick(['rgba(140,60,46,.9)', 'rgba(56,86,96,.9)'])); for (let i = 0; i < 4; i++) r(5.34, 2.13 + i * .04, .2, .014, blk(.5)); } }
        else { r(.55, .85, .92, .62, 'rgb(228,226,218)'); g.fillStyle = 'rgb(168,40,32)'; g.font = '800 .24px Overpass,Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('FOR', 1.01, 1.03); g.fillText('LEASE', 1.01, 1.29); }
        r(0, F - .02, 6.5, .06, blk(.45));
      }
      g.restore(); m.restore();
    }
    return tex(c, k, { clamp: 1, name: 'shop' });
  };

  // ---------- foliage: 4 x 2 cells. 0 palm frond, 1 plane, 2 ficus, 3 brush box and magnolia, 4 ginkgo and elm, 5 plum and pear, 6 poplar and cypress, 7 shrubs
  Tex.skipLeaf = () => { seed = 1159346654; }; // where the random row stands after leafTex, so later textures come out the same without drawing it
  const leafTex = () => {
    const W = 1024, Hh = 512, c = canvas(W, Hh), g = ctx(c), C = [[104, 118, 66], [110, 128, 66], [66, 90, 46], [78, 100, 52], [126, 140, 68], [104, 118, 62], [88, 108, 62], [98, 114, 66]];
    // outlines in leaf units: base at 0,0, tip at 1,0
    const oval = w => u => { u.moveTo(0, 0); u.quadraticCurveTo(.35, -w, 1, 0); u.quadraticCurveTo(.35, w, 0, 0); };
    const lobed = u => { const p = [[0, 0], [.02, -.42], [.3, -.3], [.42, -.62], [.6, -.24], [1, 0], [.6, .24], [.42, .62], [.3, .3], [.02, .42]]; p.forEach((q, i) => i ? u.lineTo(q[0], q[1]) : u.moveTo(q[0], q[1])); u.closePath(); };
    const fan = u => { u.moveTo(0, 0); u.quadraticCurveTo(.5, -.2, .72, -.62); u.quadraticCurveTo(1.05, -.3, .84, 0); u.quadraticCurveTo(1.05, .3, .72, .62); u.quadraticCurveTo(.5, .2, 0, 0); };
    const delta = u => { u.moveTo(0, 0); u.lineTo(.2, -.5); u.lineTo(1, 0); u.lineTo(.2, .5); u.closePath(); };
    //        outline, leaf length px, leaves per twig, twigs, spread
    const S = [0, [lobed, 16, 11, 88], [oval(.42), 12, 14, 118], [oval(.40), 18, 12, 84], [fan, 12, 14, 100], [oval(.5), 12, 14, 104], [delta, 10, 16, 116], [oval(.4), 11, 14, 108]];
    for (let q = 0; q < 8; q++) {
      const X = (q % 4) * 256, Y = (q >> 2) * 256, b = C[q]; g.save(); g.beginPath(); g.rect(X + 3, Y + 3, 250, 250); g.clip();
      if (!q) { // pinnate frond, base at the left, leaflets swept towards the tip
        for (const pass of [0, 1]) for (let i = 0; i < 74; i++) for (const s of [-1, 1]) { const t = (i + rand() * .7) / 74, x = X + 14 + t * 228, y = Y + 128 + Math.sin(t * 3) * -3, l = (pass ? 82 : 70) * Math.pow(Math.sin(Math.PI * (.13 + t * .8)), .7) * (t > .8 ? 1 - (t - .8) * 2.6 : 1) * rr(.85, 1.1), a = (1.02 - t * .55) + rr(-.09, .09), ex = x + Math.cos(a) * l, ey = y + s * Math.sin(a) * l, w = 2.3; g.fillStyle = rgb(b, (pass ? .98 : .55) * rr(.86, 1.14) * (s < 0 ? 1.08 : .84)); g.beginPath(); g.moveTo(x, y - w); g.quadraticCurveTo((x + ex) / 2 + 5, (y + ey) / 2 - s * 2, ex, ey); g.quadraticCurveTo((x + ex) / 2 - 1, (y + ey) / 2 + s * 2, x, y + w); g.fill(); }
        g.strokeStyle = 'rgb(140,134,88)'; g.lineWidth = 4; g.beginPath(); g.moveTo(X, Y + 128); g.quadraticCurveTo(X + 128, Y + 124, X + 246, Y + 127); g.stroke();
      } else {
        const [out, len, per, twigs] = S[q], cx = X + 128, cy = Y + 128, T = [];
        for (let i = 0; i < twigs; i++) { const a = i * 2.39996 + rr(-.3, .3), d = Math.sqrt((i + .6) / twigs) * 96 * rr(.84, 1.06); T.push({ x: cx + Math.cos(a) * d, y: cy + Math.sin(a) * d * .96, a: a + rr(-.6, .6), z: rand() }); }
        T.sort((p, r) => p.z - r.z); g.strokeStyle = 'rgb(70,60,48)'; g.lineCap = 'round'; for (const t of T) if (rand() < .55) { g.lineWidth = rr(.8, 2.4); g.beginPath(); g.moveTo(cx + rr(-8, 8), cy + rr(0, 26)); g.quadraticCurveTo((cx + t.x) / 2 + rr(-10, 10), (cy + t.y) / 2 + 10, t.x, t.y); g.stroke(); }
        for (const t of T) { // back twigs are in shade, front ones and the tops of clumps catch the light
          const lit = .5 + t.z * .42 + (cy - t.y) / 128 * .10, tw = len * 2.1;
          for (let i = 0; i < per; i++) { const u = i / per, sd = i % 2 ? 1 : -1, px = t.x + Math.cos(t.a) * tw * (u - .4) + rr(-3, 3), py = t.y + Math.sin(t.a) * tw * (u - .4) + rr(-3, 3) + u * 3, a = t.a + sd * rr(.45, 1.25) + .12, L = len * rr(.72, 1.12), sq = rr(.55, 1), k = lit * rr(.84, 1.14) * (1 + .13 * sd * -Math.cos(a)), y = rand() < .05 ? 1 : 0;
            const co = Math.cos(a) * L, si = Math.sin(a) * L; g.setTransform(co, si, -si * sq, co * sq, px, py); g.fillStyle = rgb([b[0] + y * 34, b[1] + y * 14, b[2]], k); g.beginPath(); out(g); g.fill();
            if (t.z > .4 && len > 11) { g.fillStyle = `rgba(255,255,220,${.07 + .05 * rand()})`; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(.35, -.32, .96, 0); g.closePath(); g.fill(); } }
        }
        g.setTransform(1, 0, 0, 1, 0, 0);
        if (q === 7) for (let i = 0; i < 9; i++) { g.fillStyle = pick(['rgb(168,148,170)', 'rgb(188,180,150)']); g.beginPath(); g.arc(cx + rr(-80, 80), cy + rr(-84, 50), rr(2, 3.6), 0, 7); g.fill(); }
      }
      g.restore();
    }
    // Mips are built here: colour weighted by coverage, then alpha raised so that crowns keep their density in the distance.
    const im = g.getImageData(0, 0, W, Hh).data; drop(c); for (let p = 0; p < im.length; p += 4) if (im[p + 3] < 40) { const n = p >> 2, q = ((n % W) >> 8) + (n >= W * 256 ? 4 : 0); im[p] = C[q][0] * .7; im[p + 1] = C[q][1] * .7; im[p + 2] = C[q][2] * .7; if (im[p + 3] < 8) im[p + 3] = 0; }
    if (Tex.log) Tex.log('leaf', im, W, Hh);
    let w = W, h = Hh, cur = new Uint8Array(im.length); for (let y = 0; y < Hh; y++) cur.set(im.subarray(y * W * 4, y * W * 4 + W * 4), (Hh - 1 - y) * W * 4);
    const want = (() => { let n = 0; for (let p = 3; p < cur.length; p += 4) if (cur[p] >= 107) n++; return n * 4 / cur.length; })(), levels = [cur];
    while (w > 1 || h > 1) {
      const nw = Math.max(1, w >> 1), nh = Math.max(1, h >> 1), d = new Uint8Array(nw * nh * 4), dx = w > 1 ? 4 : 0, dy = h > 1 ? w * 4 : 0, H = new Uint32Array(256);
      for (let y = 0, p = 0; y < nh; y++) for (let x = 0, s = y * (h > 1 ? 2 : 1) * w * 4; x < nw; x++, p += 4, s += dx * 2 || 4) { const j = s + dx, k = s + dy, l = k + dx, a = cur[s + 3] + 1, b = cur[j + 3] + 1, c = cur[k + 3] + 1, e = cur[l + 3] + 1, A = a + b + c + e; d[p] = (cur[s] * a + cur[j] * b + cur[k] * c + cur[l] * e) / A; d[p + 1] = (cur[s + 1] * a + cur[j + 1] * b + cur[k + 1] * c + cur[l + 1] * e) / A; d[p + 2] = (cur[s + 2] * a + cur[j + 2] * b + cur[k + 2] * c + cur[l + 2] * e) / A; H[d[p + 3] = (A - 4) >> 2]++; }
      cur = d; w = nw; h = nh; if (w < 16) { levels.push(d); continue; }
      let n = 0, v = 255; const lim = want * w * h; while (v > 36 && (n += H[v]) < lim) v--; const s = Math.max(1, 107 / v); // alpha value above which the wanted share of texels lies
      const o = d.slice(); if (s > 1) for (let p = 3; p < o.length; p += 4) o[p] = Math.min(255, o[p] * s); levels.push(o);
    }
    return new pc.Texture(Tex.device, { width: W, height: Hh, format: pc.PIXELFORMAT_SRGBA8, mipmaps: true, anisotropy: 4, addressU: pc.ADDRESS_CLAMP_TO_EDGE, addressV: pc.ADDRESS_CLAMP_TO_EDGE, minFilter: pc.FILTER_LINEAR_MIPMAP_LINEAR, magFilter: pc.FILTER_LINEAR, levels });
  };

  // ---------- traffic signs: 8 x 4 cells of 128 px. Each face is stretched to fill its cell, and the plate it goes on has the
  // true proportions below (metres), which is what street.js uses. One-way arrows fill the middle 58% of the cell height.
  const PLATE = { stop: [.762, .762], oneway_r: [.914, .305], oneway_l: [.914, .305], rtl: [.762, .762], ltl: [.762, .762], dne: [.762, .762], ped: [.762, .762], noleft: [.61, .61], noright: [.61, .61], nouturn: [.61, .61], hump: [.61, .61], muni: [.46, .56], bikeway: [.61, .46], tow: [.31, .46], nopark: [.31, .46], p2hr: [.31, .46], load: [.31, .46], hc: [.31, .46], hist: [.46, .46], photo: [.61, .457] };
  const signTex = names => {
    const c = canvas(1024, 512), g = ctx(c); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    const RED = 'rgb(176,28,36)', GRN = 'rgb(0,98,62)', K = 'rgb(18,18,20)', YEL = 'rgb(246,186,10)', LIME = 'rgb(201,222,40)', WH = 'rgb(238,238,234)', BLU = 'rgb(20,72,148)';
    names.forEach((n, i) => {
      const [sw, sh] = PLATE[n] || [.61, .762], one = n.startsWith('oneway'), w = 100, h = 100 * sh / sw; g.save(); g.setTransform(1.275, 0, 0, (one ? 74 : 127.5) / h, (i % 8) * 128 + 64, (i >> 3) * 128 + 64); // 100 units across, origin at the centre
      // highway lettering (Overpass) with capitals c high, middle at y. L sets the exact width too, as the sign standards give both; T squeezes a line that is too wide
      const L = (s, y, c, wd, col = K, f = 'ov') => { g.fillStyle = col; const q = Type.width(g, f, c, s, .015); g.save(); g.translate(0, y + c / 2); g.scale(wd / q, 1); Type.line(g, f, c, s, 0, 0, { tr: .015 }); g.restore(); };
      const T = (s, y, z, col = K, mw = 88, f = 700) => { const c = z * .70, k = f > 700 ? 'ox' : 'ov'; L(s, y, c, Math.min(mw, Type.width(g, k, c, s, .015)), col, k); };
      const rrect = (x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
      const plate = (col, bd, t = 2.2, inset = 2.4) => { g.fillStyle = col; rrect(-w / 2, -h / 2, w, h, 6); g.fill(); if (bd) { g.strokeStyle = bd; g.lineWidth = t; rrect(-w / 2 + inset, -h / 2 + inset, w - 2 * inset, h - 2 * inset, 4.5); g.stroke(); } };
      const diamond = (col, bd) => { const d = (s, r) => { g.beginPath(); g.moveTo(-r, -s + r); g.quadraticCurveTo(0, -s - 0, r, -s + r); g.lineTo(s - r, -r); g.quadraticCurveTo(s, 0, s - r, r); g.lineTo(r, s - r); g.quadraticCurveTo(0, s, -r, s - r); g.lineTo(-s + r, r); g.quadraticCurveTo(-s, 0, -s + r, -r); g.closePath(); }; g.fillStyle = col; d(50, 4); g.fill(); g.strokeStyle = bd; g.lineWidth = 1.8; d(47, 4); g.stroke(); };
      const ban = () => { g.strokeStyle = RED; g.lineWidth = 8.5; g.beginPath(); g.arc(0, 0, 40, 0, 7); g.moveTo(-28.3, -28.3); g.lineTo(28.3, 28.3); g.stroke(); };
      const head = (x, y, a, s) => { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(s, 0); g.lineTo(-s * .5, -s * .92); g.lineTo(-s * .5, s * .92); g.fill(); g.restore(); };
      const turn = s => { g.strokeStyle = g.fillStyle = K; g.lineWidth = 9.5; g.lineJoin = 'miter'; g.beginPath(); g.moveTo(-s * 13, 31); g.lineTo(-s * 13, -2); g.quadraticCurveTo(-s * 13, -13, -s * 2, -13); g.lineTo(s * 10, -13); g.stroke(); head(s * 15, -13, s > 0 ? 0 : Math.PI, 14); };
      const twoWay = (y, col) => { g.fillStyle = g.strokeStyle = col; g.lineWidth = 4; g.beginPath(); g.moveTo(-26, y); g.lineTo(26, y); g.stroke(); head(31, y, 0, 9); head(-31, y, Math.PI, 9); };
      if (n === 'stop') { const o = r => { g.beginPath(); for (let a = 0; a < 8; a++) g.lineTo(r * Math.cos(.3927 + a * .7854), r * Math.sin(.3927 + a * .7854)); g.closePath(); }; g.fillStyle = WH; o(54.1); g.fill(); g.fillStyle = RED; o(51.6); g.fill(); L('STOP', 0, 33.3, 79, WH); }
      else if (n.startsWith('oneway')) { const s = n === 'oneway_r' ? 1 : -1; plate(K, WH, 1.2, 1.6); g.fillStyle = WH; g.beginPath(); g.moveTo(s * 46.5, 0); g.lineTo(s * 31, -12.7); g.lineTo(s * 31, -8.2); g.lineTo(-s * 46, -8.2); g.lineTo(-s * 46, 8.2); g.lineTo(s * 31, 8.2); g.lineTo(s * 31, 12.7); g.fill(); g.save(); g.translate(-s * 7, 0); L('ONE WAY', 0, 11.1, 60, K); g.restore(); }
      else if (n === 'dne') { plate(WH); g.fillStyle = RED; g.beginPath(); g.arc(0, 0, 48, 0, 7); g.fill(); g.fillStyle = WH; g.fillRect(-39, -8, 78, 16); L('DO NOT', -21.5, 13, 56, WH); L('ENTER', 21.5, 13, 48, WH); }
      else if (n.startsWith('speed')) { plate(WH, K); L('SPEED', -41.7, 16.7, 71, K); L('LIMIT', -16.7, 16.7, 57, K); L(n.slice(5), 25, 41.7, 62, K); }
      else if (n === 'noleft') { plate(WH, K, 1.4); turn(-1); ban(); } else if (n === 'noright') { plate(WH, K, 1.4); turn(1); ban(); }
      else if (n === 'nouturn') { plate(WH, K, 1.4); g.strokeStyle = g.fillStyle = K; g.lineWidth = 9.5; g.beginPath(); g.moveTo(15, 31); g.lineTo(15, -8); g.arc(0, -8, 15, 0, Math.PI, true); g.lineTo(-15, 4); g.stroke(); head(-15, 14, Math.PI / 2, 14); ban(); }
      else if (n === 'nor_red') { plate(WH, K); L('NO', -42, 19, 33, K); L('TURN', -14, 19, 68, K); L('ON', 14, 19, 33, K); L('RED', 42, 19, 50, K); }
      else if (n === 'ped') { diamond(LIME, K); g.fillStyle = g.strokeStyle = K; g.lineCap = 'round'; g.beginPath(); g.arc(1.5, -25, 5, 0, 7); g.fill(); g.beginPath(); g.moveTo(-3.5, -17); g.lineTo(5, -17); g.lineTo(6, 3); g.lineTo(-4.5, 3); g.fill(); g.lineWidth = 5; g.beginPath(); g.moveTo(3, 2); g.lineTo(8, 14); g.lineTo(13, 27); g.moveTo(-1.5, 2); g.lineTo(-5, 15); g.lineTo(-14, 25); g.stroke(); g.lineWidth = 3.8; g.beginPath(); g.moveTo(4.5, -15); g.lineTo(11, -5); g.lineTo(17, -2); g.moveTo(-3, -15); g.lineTo(-10, -7); g.lineTo(-12, 1); g.stroke(); }
      else if (n === 'muni') { plate(WH, K, 1.6); g.fillStyle = K; rrect(-26, -52, 52, 48, 7); g.fill(); g.fillStyle = WH; g.fillRect(-20, -42, 18.5, 17); g.fillRect(1.5, -42, 18.5, 17); g.fillRect(-13, -49, 26, 4); for (const x of [-17, 17]) { g.beginPath(); g.arc(x, -13, 3.6, 0, 7); g.fill(); } g.fillStyle = K; g.fillRect(-22, -6, 9, 7); g.fillRect(13, -6, 9, 7); T('BUS', 19, 24, K); T('STOP', 45, 24, K); }
      else if (n === 'bikeway') { plate(GRN, WH, 1.6); g.strokeStyle = WH; g.lineWidth = 2.6; for (const x of [-15, 15]) { g.beginPath(); g.arc(x, -9, 9.5, 0, 7); g.stroke(); } g.beginPath(); g.moveTo(-15, -9); g.lineTo(-7, -22); g.lineTo(9.5, -22); g.lineTo(-1, -9); g.closePath(); g.moveTo(-1, -9); g.lineTo(-9, -26); g.moveTo(-13, -26); g.lineTo(-5, -26); g.moveTo(15, -9); g.lineTo(8, -28); g.lineTo(14, -28); g.stroke(); T('BIKE ROUTE', 22, 18, WH, 86); }
      else if (n === 'tow') { plate(WH, RED, 1.8); g.fillStyle = RED; g.fillRect(-44, -70, 88, 34); g.fillStyle = WH; g.fillRect(-32, -56, 34, 9); g.beginPath(); g.moveTo(4, -47); g.lineTo(4, -63); g.lineTo(15, -63); g.lineTo(21, -55); g.lineTo(30, -53); g.lineTo(30, -47); g.fill(); g.strokeStyle = WH; g.lineWidth = 2.6; g.beginPath(); g.moveTo(-8, -56); g.lineTo(-30, -65); g.lineTo(-34, -60); g.stroke(); for (const x of [-22, 19]) { g.beginPath(); g.arc(x, -46, 5, 0, 7); g.fillStyle = WH; g.fill(); g.beginPath(); g.arc(x, -46, 2.4, 0, 7); g.fillStyle = RED; g.fill(); } T('TOW-AWAY', -24, 17, RED, 86, 800); T('NO', -2, 24, RED, 84, 800); T('STOPPING', 20, 19, RED, 86, 800); T('3PM TO 7PM', 42, 14, RED, 82); T('MON THRU FRI', 59, 12, RED, 82); }
      else if (n === 'nopark') { plate(WH, RED, 1.8); T('P', -46, 38, K, 80, 800); g.strokeStyle = RED; g.lineWidth = 5; g.beginPath(); g.arc(0, -46, 21, 0, 7); g.moveTo(-14.8, -60.8); g.lineTo(14.8, -31.2); g.stroke(); T('NO PARKING', -14, 17, RED, 84, 800); T('8AM TO 10AM', 7, 15, RED, 84); T('TUESDAY', 26, 16, RED, 80); T('STREET', 46, 13, RED, 80); T('CLEANING', 60, 13, RED, 80); }
      else if (n === 'p2hr') { plate(WH, GRN, 1.8); T('2', -38, 58, GRN, 80, 800); T('HOUR', -4, 22, GRN, 80, 800); T('PARKING', 18, 20, GRN, 84, 800); T('9AM TO 6PM', 41, 14, GRN, 84); T('MON THRU SAT', 58, 12, GRN, 84); }
      else if (n === 'load') { plate(WH, RED, 1.8); T('PASSENGER', -52, 17, RED, 86, 800); T('LOADING', -31, 20, RED, 84, 800); T('ONLY', -8, 22, RED, 70, 800); T('5 MINUTE', 16, 17, RED, 84); T('LIMIT', 33, 17, RED, 70); twoWay(56, RED); }
      else if (n === 'hist') { plate('rgb(92,56,34)', WH, 1.6); T('SOUTH END', -19, 17, WH, 86); T('HISTORIC', 2, 15, WH, 80); T('DISTRICT', 20, 15, WH, 80); }
      else if (n === 'rtl' || n === 'ltl') { const s = n === 'rtl'; plate(WH, K); L(s ? 'RIGHT LANE' : 'LEFT LANE', -27, 15.5, s ? 82 : 74, K); L('MUST', 0, 15.5, 42, K); L(s ? 'TURN RIGHT' : 'TURN LEFT', 27, 15.5, s ? 82 : 74, K); }
      else if (n === 'photo') { plate(WH, K, 1.6); T('PHOTO', -14, 28, K, 84, 800); T('ENFORCED', 15, 24, K, 86, 800); }
      else if (n === 'hump') { diamond(YEL, K); T('SPEED', -10, 18, K, 56); T('HUMP', 11, 18, K, 54); }
      else { plate(BLU, WH, 1.8); g.strokeStyle = g.fillStyle = WH; g.lineWidth = 6; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); g.arc(-7, -58, 6, 0, 7); g.fill(); g.beginPath(); g.moveTo(-6, -46); g.lineTo(-4, -21); g.lineTo(13, -21); g.lineTo(20, -3); g.lineTo(27, -6); g.moveTo(-5, -36); g.lineTo(11, -36); g.stroke(); g.lineWidth = 5; g.beginPath(); g.arc(-1, -14, 20, -.05, 3.95); g.stroke(); T('PARKING', 25, 18, WH, 84, 800); T('ONLY', 42, 16, WH, 70, 800); T('MINIMUM FINE $250', 61, 11, WH, 86); }
      g.restore();
    });
    // transparent texels take the colour of the plate edge so that outlines stay clean when the sign is small
    const d = g.getImageData(0, 0, 1024, 512).data; drop(c); const EDGE = names.map(n => n.startsWith('oneway') ? [24, 24, 26] : n === 'ped' ? [201, 222, 40] : n === 'hump' ? [246, 186, 10] : n === 'bikeway' ? [0, 98, 62] : n === 'hist' ? [92, 56, 34] : n === 'hc' ? [20, 72, 148] : [238, 238, 234]);
    for (let p = 3, n = 0; p < d.length; p += 4, n++) if (d[p] < 40) { const e = EDGE[((n & 1023) >> 7) + (n >> 17 << 3)] || EDGE[0]; d[p - 3] = e[0]; d[p - 2] = e[1]; d[p - 1] = e[2]; }
    return upload(d, 1024, 512, { clamp: 1, name: 'sign' });
  };

  // ground.js and city.js share these, so each is drawn once and the same texture is handed out again
  const once = f => { let t, dev; return () => dev === Tex.device && t ? t : (dev = Tex.device, t = f()); };
  // painted wall: layered hills, sun and leaves in weathered house paint; an original design
  const muralTex = () => {
    const n = 512, c = canvas(n), g = ctx(c), big = field(256, 4, 6, .6); const q = g.createLinearGradient(0, 0, 0, 330); q.addColorStop(0, 'rgb(44,92,122)'); q.addColorStop(.6, 'rgb(198,146,96)'); q.addColorStop(1, 'rgb(222,186,122)'); g.fillStyle = q; g.fillRect(0, 0, n, n);
    for (const [r, col] of [[92, 'rgb(226,168,84)'], [72, 'rgb(234,190,104)'], [52, 'rgb(240,212,146)']]) { g.fillStyle = col; g.beginPath(); g.arc(352, 196, r, 0, 7); g.fill(); }
    ['rgb(150,96,86)', 'rgb(116,72,82)', 'rgb(62,92,96)', 'rgb(38,78,84)', 'rgb(30,56,66)'].forEach((col, i) => { g.fillStyle = col; g.beginPath(); g.moveTo(0, n); for (let x = 0; x <= n; x += 16) g.lineTo(x, 236 + i * 48 + Math.sin(x / 512 * 6.283 * (1 + i % 3) + i * 1.7) * (32 - i * 3)); g.lineTo(n, n); g.fill(); });
    for (let i = 0; i < 15; i++) { const x = 20 + i * 34, y = 520, h = rr(120, 230), l = rr(-30, 30), col = pick(['rgb(92,132,92)', 'rgb(176,92,64)', 'rgb(66,118,112)', 'rgb(214,170,96)']); g.strokeStyle = col; g.lineWidth = 4; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x, y - h * .6, x + l, y - h); g.stroke(); g.fillStyle = col; for (let k = 0; k < 9; k++) for (const s of [-1, 1]) { const t = .25 + k / 9 * .75, X = x + l * t * t, Y = y - h * t; g.beginPath(); g.ellipse(X + s * 13, Y - 5, 15, 5, s * -.55, 0, 7); g.fill(); } }
    const d = g.getImageData(0, 0, n, n).data; for (let y = 0, p = 0; y < n; y++) for (let x = 0; x < n; x++, p += 4) { const b = .94 + big[(y >> 1) * 256 + (x >> 1)] * .07 + (y % 128 < 1 ? -.1 : 0); d[p] *= b; d[p + 1] *= b; d[p + 2] *= b; } return upload(d, n, n, { name: 'mural' });
  };
  Object.assign(Tex, { canvas, tex, facade, facadeNrm, choose, roadTex: once(roadTex), crackTex: once(crackTex), walkTex: once(walkTex), greyTex, grassTex: once(grassTex), groundTex, shopTex, leafTex, signTex, muralTex, KIND });
};
TEX();
