// Light: the light that reaches every spot of the city from the sky and from sunlit walls and streets, worked out beforehand by scripts/light, and the
// marks that weather and years leave on walls.
//
//   Light.build(app)      generator, run by sky.js: unpacks light.json into two pictures on the graphics chip
//   Light.tint(x, z)      0..1, how red the returned light is: 1/2 = as sunlight, less = bluer (sky.js keeps it in its city map)
//   Light.DECL            shader code: vec3 cityLight(place, normal), float skyOpen(place, normal); needs skyCity() from sky.js
//   Light.surfaces(mats)  weather for the city's materials
//
// lt_g: the ground, 0.64 m a point. lt_w: walls and open air, 2 m, in eight layers that lie closer together near the street. Both hold two numbers as
// square roots: the share of the sky that is seen, and the light thrown back. light.json: {sizes, d: planes in base64}, each plane guessed from its
// neighbours with the errors in an adaptive binary code (scripts/light/bake.py packs it).
const Light = {}; window.Light = Light;
{
  const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/', get = async n => { for (let i = 0; ; i++) try { const r = await fetch(n); if (!r.ok) throw new Error(n + ' ' + r.status); return await r.json(); } catch (e) { if (i > 1) { console.warn(n + ' did not load'); return null; } await new Promise(r => setTimeout(r, 600 << i)); } };
  get('light.json').then(d => { if (d) { Light.data = d; Light.here = true; } }); // without it the world is lit the plain way
  function bytes(s) { const T = new Uint8Array(128); for (let i = 0; i < 64; i++) T[B64.charCodeAt(i)] = i; let n = s.length; while (s.charCodeAt(n - 1) === 61) n--; const o = new Uint8Array(n * 3 >> 2); for (let i = 0, k = 0; i < n; i += 4) { const v = T[s.charCodeAt(i)] << 18 | T[s.charCodeAt(i + 1)] << 12 | (i + 2 < n ? T[s.charCodeAt(i + 2)] << 6 : 0) | (i + 3 < n ? T[s.charCodeAt(i + 3)] : 0); o[k++] = v >> 16; if (k < o.length) o[k++] = v >> 8; if (k < o.length) o[k++] = v; } return o; }
  // one plane of W x H small numbers, written to out[k * gap + at]
  function* plane(b, W, H, out, gap, at, mul) {
    const P = new Uint16Array(9 * 64).fill(1024); let r = 0xffffffff, c = 0, i = 1; for (; i < 5; i++) c = (c << 8 | b[i]) >>> 0; let up = new Uint8Array(W), row = new Uint8Array(W), e1 = 0;
    const bit = k => { const p = P[k], q = (r >>> 11) * p; let v; if (c < q) { r = q; P[k] = p + (2048 - p >> 5); v = 0; } else { r -= q; c -= q; P[k] = p - (p >> 5); v = 1; } while (r < 16777216) { r = r * 256; c = c * 256 + (b[i++] | 0); } return v; };
    for (let y = 0; y < H; y++) { if (!(y & 31)) yield; for (let x = 0; x < W; x++) {
      const L = x ? row[x - 1] : y ? up[0] : 0, U = y ? up[x] : L, Q = x && y ? up[x - 1] : U, mx = L > U ? L : U, mn = L < U ? L : U, p = Q >= mx ? mn : Q <= mn ? mx : L + U - Q, v = mx - mn + (Q > mx ? Q - mx : Q < mn ? mn - Q : 0) + e1, q = (v === 0 ? 0 : v < 2 ? 1 : v < 3 ? 2 : v < 5 ? 3 : v < 8 ? 4 : v < 13 ? 5 : v < 22 ? 6 : v < 40 ? 7 : 8) * 64; let m = bit(q);
      if (m) { const neg = bit(q + 1); while (m < 40 && bit(q + 1 + m)) m++; if (m === 40) { m = 0; for (let k = 7; k >= 0; k--) m |= bit(q + 50 + k) << k; } row[x] = neg ? p - m : p + m; } else row[x] = p; e1 = m; out[(y * W + x) * gap + at] = row[x] * mul; }
      const t = up; up = row; row = t; }
  }
  Light.build = function* (app) {
    while (!Light.here) yield; // the file comes down while the city is built
    const dev = app.graphicsDevice, set = (n, v) => dev.scope.resolve(n).setValue(v), D = Light.data, t0 = performance.now(), E = pc.ADDRESS_CLAMP_TO_EDGE; let d = D, G, W; Light.data = null; if (!d) { console.warn('no baked light'); d = { x0: 0, z0: 0, gs: 4, gw: 4, gh: 4, ws: 4, ww: 4, wh: 4, wl: 8 }; }
    G = new Uint8Array(d.gw * d.gh * 2); W = new Uint8Array(d.ww * d.wh * d.wl * 2); const T = new Uint8Array((d.tw || 1) * (d.th || 1)); if (!D) { for (const A of [G, W]) for (let i = 0; i < A.length; i += 2) { A[i] = A === G ? 200 : 155; A[i + 1] = 70; } } else for (const [k, w, h, o, gap, at, mul] of [[0, d.gw, d.gh, G, 2, 0, d.step], [1, d.gw, d.gh, G, 2, 1, d.step], [2, d.ww, d.wh * d.wl, W, 2, 0, d.step + 1], [3, d.ww, d.wh * d.wl, W, 2, 1, d.step + 1], [4, d.tw, d.th, T, 1, 0, 1]]) { const b = bytes(d.d[k]); d.d[k] = null; yield; yield* plane(b, w, h, o, gap, at, mul); }
    const o = { format: pc.PIXELFORMAT_RG8, mipmaps: false, minFilter: pc.FILTER_LINEAR, magFilter: pc.FILTER_LINEAR, addressU: E, addressV: E }; yield;
    set('lt_g', Tex.sent(new pc.Texture(dev, { ...o, name: 'light ground', width: d.gw, height: d.gh, levels: [G] }))); yield; set('lt_w', Tex.sent(new pc.Texture(dev, { ...o, name: 'light walls', width: d.ww, height: d.wh, depth: d.wl, volume: true, addressW: E, levels: [W] }))); set('lt_gr', [d.x0, d.z0, 1 / (d.gw * d.gs), 1 / (d.gh * d.gs)]); set('lt_wr', [d.x0, d.z0, 1 / (d.ww * d.ws), 1 / (d.wh * d.ws)]);
    { const w = d.ww * d.ws / (d.tw || 1), h = d.wh * d.ws / (d.th || 1); Light.tint = D ? (x, z) => { const u = Math.max(0, Math.min(d.tw - 1.001, (x - d.x0) / w - .5)), v = Math.max(0, Math.min(d.th - 1.001, (z - d.z0) / h - .5)), i = u | 0, j = v | 0, a = u - i, b = v - j, q = j * d.tw + i; return ((T[q] * (1 - a) + T[q + 1] * a) * (1 - b) + (T[q + d.tw] * (1 - a) + T[q + d.tw + 1] * a) * b) / 63; } : () => .5; }
    Light.ms = Math.round(performance.now() - t0);
  };

  // e.x = share of sky, e.y = returned light, both for a surface at p that looks along n; c = the city map there (a = height of the ground, b = tint)
  Light.DECL = `
    #ifndef LT_DECL
    #define LT_DECL
      uniform sampler2D lt_g; uniform highp sampler3D lt_w; uniform vec4 lt_gr; uniform vec4 lt_wr; uniform vec3 lt_sky; uniform vec3 lt_sun; float ltOpen = 1.0; vec3 ltBack = vec3(0.0); vec4 ltC = vec4(0.0);
      vec2 ltAt(vec3 p, vec3 n, float h) {
        vec2 g = vec2(0.0), w = vec2(0.0); if (abs(n.y) > 0.1) g = textureLod(lt_g, (p.xz - lt_gr.xy) * lt_gr.zw, 0.0).rg; if (n.y < 0.996) w = textureLod(lt_w, vec3((p.xz + n.xz * 1.1 - lt_wr.xy) * lt_wr.zw, (1.7 * log2(1.0 + max(h, 0.0) / 1.5) + 0.5) * 0.125), 0.0).rg; /* efficiency: upright walls do without the ground's picture, level ground without the walls': either counts for less than a hundredth there */ g = mix(g, g * g, 0.72) * vec2(1.40, 0.54); w = mix(w, w * w, 0.66) * vec2(1.38, 0.54); // not quite the square: an eye in the shade opens
        vec2 u = mix(g, vec2(max(g.x, 1.05), g.y * 0.6), smoothstep(0.8, 16.0, h)), d = vec2(w.x * 0.22, w.y * 0.8 + g.y * 0.3); return mix(w, n.y > 0.0 ? u : d, n.y * n.y);
      }
      float skyOpen(vec3 p, vec3 n) { vec2 e = ltAt(p, n, p.y - skyCity(p, n).a - 0.15); return min(1.25, (e.x + 0.8 * e.y) * mix(1.9, 1.05, max(0.0, n.y))); }
      vec3 cityLightAt(vec3 p, vec3 n) { // ltC, the city map at this spot, has been read
        vec4 c = ltC; float h = p.y - c.a - 0.15; vec2 e = ltAt(p, n, h); e *= 1.0 - 0.45 * (1.0 - abs(n.y)) * exp(-6.0 * max(h, 0.0)); // the last hand's breadth above the pavement
        ltOpen = mix(0.22, 1.0, min(1.0, e.x * mix(1.9, 1.05, max(0.0, n.y)))); vec3 b = lt_sun * e.y * vec3(exp2(c.b * 1.6 - 0.8), 1.0, exp2(1.2 - c.b * 2.4)); ltBack = b * 1.25 * (1.0 - ltOpen); return lt_sky * e.x + b; // ltBack: what a pane sees instead of the sky, the walls across the street
      }
      vec3 cityLight(vec3 p, vec3 n) { ltC = skyCity(p, n); return cityLightAt(p, n); }
    #endif`;

  // ---------- weather. Runs at the end of getAlbedo, so it can be added to any material
  const WEATHER = (kind, glazed, pane) => `
    #define LT_KIND ${kind}
    #ifndef LT_NOISE
    #define LT_NOISE
      uniform sampler2D gd_noise;
    #endif
    float ltRough = 1.0; vec3 ltGlow = vec3(0.0); vec2 ltTilt = vec2(0.0);
    float ltHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    void weather() {
      vec3 p = vPositionW, n = dVertexNormalW; ltC = skyCity(p, n); float h = p.y - ltC.a - 0.15, side = 1.0 - smoothstep(0.5, 0.8, abs(n.y)), glass = 0.0; float u = abs(n.x) > abs(n.z) ? p.z * sign(n.x) : -p.x * sign(n.z); vec2 q = side > 0.5 ? vec2(u, p.y) : p.xz;
      #if LT_KIND == 0
        vec4 a = texture2D(gd_noise, q * vec2(0.31, 0.12) + p.zx * 0.013); float m = 1.0 + (a.r - 0.5) * 0.20 + (a.b - 0.5) * 0.10; m *= 1.0 - side * 0.30 * (1.0 - smoothstep(0.0, 0.10 + 0.5 * a.g, h)); dAlbedo *= m; ltRough = 0.75 + 0.5 * a.b;
      #else
        vec4 a = texture2D(gd_noise, q * vec2(0.037, 0.045) + n.xz * 0.37), s = texture2D(gd_noise, vec2(q.x * 0.34, q.y * 0.017 + 0.3)); vec3 wall = dAlbedo;
        float m = 1.0 + (a.r - 0.5) * 0.34 + (s.r - 0.5) * 0.16 * side;
        m *= 1.0 - side * 0.24 * smoothstep(0.52, 0.80, s.b) * smoothstep(0.35, 0.65, a.g);                       // rain has drawn dirt down from ledges
        m *= 1.0 - side * 0.42 * (0.35 + a.b) * (1.0 - smoothstep(0.05, 0.35 + 1.5 * a.g, h));                     // splash and soot at the foot
        #if LT_KIND == 1
          wall = mix(vec3(dot(wall, vec3(0.30, 0.55, 0.15))), wall, 0.80); wall *= mix(vec3(1.10, 0.95, 0.88), vec3(0.90, 1.0, 1.06), smoothstep(0.3, 0.7, a.g)); wall = mix(wall, vec3(dot(wall, vec3(0.4))) + 0.10, 0.34 * smoothstep(0.60, 0.80, a.g) * smoothstep(0.35, 0.6, s.g)); // salts bloom white on old brick
        #elif LT_KIND == 2
          float cid = ltHash(vec2(floor(u / 6.7), floor(p.y / 7.0) + 3.0)), cr = abs((fract(u / 6.7) - 0.3 - 0.4 * cid) * 6.7 + (a.g - 0.5) * 1.6 + (s.b - 0.5) * 0.10), cw = 0.004 + 0.8 * length(fwidth(q)); m *= 1.0 - 0.45 * (1.0 - smoothstep(cw * 0.6, cw * 1.4, cr)) * step(0.62, cid) * smoothstep(0.42, 0.5, a.r) * min(1.0, 0.009 / cw) * side; wall *= mix(vec3(1.03, 1.0, 0.95), vec3(0.98, 1.0, 1.03), a.r); // hair cracks
        #elif LT_KIND == 4
          wall = mix(wall, wall * vec3(1.05, 0.62, 0.40), 0.8 * smoothstep(0.55, 0.80, s.b * 0.6 + a.b * 0.5)); // rust
        #endif
        // tags that the city painted over, never quite in the right colour
        if (h < 3.0 && side > 0.5) { float id = floor(u / 4.3), r = ltHash(vec2(id, floor(dot(p.xz, n.xz) * 0.25) + 5.0)); if (r > 0.60) { float r2 = fract(r * 71.3), r3 = fract(r * 317.7); vec2 c = vec2((id + 0.3 + 0.4 * r2) * 4.3, 1.0 + 0.45 * r3), b = vec2(0.45 + 0.8 * r3, 0.28 + 0.40 * r2), o = abs(vec2(u, h) - c) - b + (a.b - 0.5) * 0.30 + (s.b - 0.5) * 0.05; float in_ = 1.0 - smoothstep(-0.02, 0.03, max(o.x, o.y)); vec3 coat = LT_KIND == 1 ? vec3(0.155, 0.085, 0.066) * (0.75 + 0.7 * r2) : wall * mix(vec3(0.74, 0.76, 0.80), vec3(1.16, 1.14, 1.08), r2); wall = mix(wall, coat, in_ * (LT_KIND == 1 ? 0.86 : 0.9)); m = mix(m, 1.0, in_ * 0.5); } }
        ${glazed ? `glass = smoothstep(0.30, 0.55, ycMask);
        #if ${pane ? 1 : 0}
          // every window has its own story: blinds at their own height, someone's lamp, glass that never hangs quite true
          vec2 id = floor(vUv0 * 4.0 + 0.002), f = fract(vUv0 * 4.0 + 0.002); id += floor(n.xz * 7.0) * 17.0; float r = ltHash(id), r2 = fract(r * 57.1), r3 = fract(r * 331.7); vec3 pane = dAlbedo * mix(0.6, 1.25, r2); ltTilt = (vec2(r2, r3) - 0.5) * 0.05 * glass + (s.rg - 0.5) * 0.02 * glass;
          float drop = r3 > 0.45 ? step(mix(0.78, 0.25, fract(r3 * 9.0)), f.y) : 0.0; vec3 cloth = r2 < 0.5 ? vec3(0.46, 0.44, 0.39) : r2 < 0.8 ? vec3(0.30, 0.28, 0.25) : vec3(0.56, 0.55, 0.52); cloth *= 0.86 + 0.14 * step(0.35, fract(f.y * 34.0)); pane = mix(pane, cloth * 0.72, drop * step(0.38, r)); ycMask = mix(ycMask, 0.42, glass * drop * step(0.38, r) * 0.7);
          ltGlow = glass * (1.0 - drop) * step(0.80, r) * vec3(0.30, 0.215, 0.12) * (0.35 + 0.65 * smoothstep(0.45, 0.75, f.y)) * (0.4 + 0.8 * r2); dAlbedo = mix(wall * m, pane, glass);
        #else
          dAlbedo = mix(wall * m, dAlbedo, glass);
        #endif` : 'dAlbedo = wall * m;'} ltRough = mix(0.72 + 0.56 * a.b, 1.0, glass);
      #endif
    }`;
  Light.surfaces = (mats, dev) => {
    const src = pc.ShaderChunks.get(dev, pc.SHADERLANGUAGE_GLSL), end = (s, add) => { const k = s.lastIndexOf('}'); return s.slice(0, k) + add + '\n' + s.slice(k); }, KIND = { brick: 1, pbrick: 2, conc: 3, flat: 2, panel: 3, glass: 3, siding: 3, corr: 4 };
    dev.scope.resolve('gd_noise').setValue(Ground.tex.noise);
    for (const k in mats) {
      const m = mats[k], f = /^f_(\w+?)_/.exec(k), kind = f ? KIND[f[1]] || 3 : { ground: 5, groundb: 5, hero: 6, plain: 0, two: 0, iron: 0 }[k]; if (kind === undefined || !m) continue; const c = m.shaderChunks.glsl, K = kind === 5 ? k === 'groundb' ? 1 : 2 : kind, glazed = /ycMask/.test(c.get('diffusePS') || ''), pane = f && glazed && !/_blank$/.test(k);
      const was = c.get('diffusePS') || src.get('diffusePS'); c.set('diffusePS', '\n#define LT_WEATHER\n' + Light.MAP + Light.DECL + '\nvoid weather();\n' + end(was, '\n  weather();') + WEATHER(K, glazed, pane)); c.set('glossPS', end(c.get('glossPS') || src.get('glossPS'), '\n  dGlossiness *= ltRough;'));
      if (pane) { c.set('normalMapPS', end(c.get('normalMapPS') || src.get('normalMapPS'), '\n  dNormalW = normalize(dNormalW + vec3(ltTilt.x * dVertexNormalW.z, ltTilt.y, -ltTilt.x * dVertexNormalW.x));')); c.set('emissivePS', 'void getEmission() { dEmission = ltGlow; }'); }
      m.shaderChunksVersion = '2.24'; m.update();
    }
  };
}
