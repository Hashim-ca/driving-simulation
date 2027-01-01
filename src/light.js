// Light: the light that reaches every spot of the city from the sky and from sunlit walls and streets, worked out beforehand by scripts/light, and the
// marks that weather and years leave on walls.
//
//   Light.build(app)      generator, run by main.js beside the city, or else by sky.js: unpacks light.json into two pictures on the graphics chip
//   Light.tint(x, z)      0..1, how red the light is that comes back to the ground: 1/2 = as sunlight, less = bluer (sky.js keeps it in its city map)
//   Light.open(x, z)      light from sky and walls on the ground at a place, 1 = the whole sky
//   Light.DECL            shader code: vec3 cityLight(place, normal) for walls and ground, cityFree(...) for whatever moves (a material with LT_FREE), cityCrown(...) for leaves; needs skyCity() from sky.js
//   Light.probes(dev)     generator, sends the four daylight and two streetlamp layers when the city is ready
//   Light.surfaces(mats)  weather for the city's materials
//
// lt_g: the ground, 0.64 m a point. lt_w: walls and open air, 2 m, in eight layers that lie closer together near the street. Both hold two numbers as
// square roots: the share of the sky that is seen, and the light thrown back. lt_p: probes, 3 m, four baked layers and two from the street lamps: 0 the sky at a person's height, mean and direction;
// 1 returned light, the same; 2 its colour on walls and in the air; 3 at the height of tree crowns, with no tree there: sky from above and from the side, returned light from the side and from below. src/light.json: {sizes, d: planes in base64}, written by
// scripts/light/bake.py; the build packs it once more, tighter and quicker to unpack (scripts/pack.mjs).
const Light = {}; window.Light = Light;
{
  const parse = o => { if (!o) return null; const n = new Uint32Array(o, 0, 1)[0], d = JSON.parse(new TextDecoder().decode(new Uint8Array(o, 4, n))); let at = 4 + (n + 3 & ~3); for (const [k, l] of [['G', d.gw * d.gh * 2], ['W', d.ww * d.wh * d.wl * 2], ['T', d.tw * d.th], ['Q', d.pw * d.ph * d.by.length]]) { d[k] = new Uint8Array(o.slice(at, at + l)); at += l; } return d; };
  const file = Load.light.then(box => { const o = box.pop(); if (!o) { console.warn('the baked light did not load'); return; } Light.data = parse(o); Light.here = true; }); // without it the world is lit the plain way
  const prev = [];
  // The light from street lamps on the ground and 4.5 m up. Two more layers of the three-metre probes, no extra texture unit.
  // Each holds the sum of the directions towards the lamps, weighted by light, and the total strength. A head outside the
  // picture still lights the street. The wall turned away stays dark. Assumed outputs and cutoff, data/out_street_glow.md.
  function addHead(planes, d, L, k) {
    const { pw: w, ph: h, ps: s, x0, z0 } = d;
    const x = L[k], y = L[k + 1], z = L[k + 2], kind = L[k + 3], height = y - City.h(x, z);
    const power = kind === 0 ? (height > 8 ? 62 : 36) : height > 7 ? 28 : 11;
    const i0 = Math.max(0, Math.floor((x - 26 - x0) / s)), i1 = Math.min(w, Math.ceil((x + 26 - x0) / s));
    const j0 = Math.max(0, Math.floor((z - 26 - z0) / s)), j1 = Math.min(h, Math.ceil((z + 26 - z0) / s));
    for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) {
      const X = x0 + s * (i + .5), Z = z0 + s * (j + .5), dx = x - X, dz = z - Z, r = dx * dx + dz * dz;
      if (r >= 676) continue;
      const t = 4 * (j * w + i);
      for (let b = 0; b < 2; b++) {
        const dy = height - b * 4.5;
        if (dy < .35 || r > dy * dy * 13) break;
        const q = r + dy * dy, inv = 1 / Math.sqrt(q);
        const u = Math.max(0, Math.min(1, (dy * inv - .23) * 3.2, (676 - r) / 300));
        const e = Math.min(1.45, power * u * u * (3 - 2 * u) / (q + 9)), a = planes[b], f = 127 * e * inv;
        a[t] += f * dx;
        a[t + 1] += f * dy;
        a[t + 2] += f * dz;
        a[t + 3] += 127 * e;
      }
    }
  }
  function* streetGlow(d, L) {
    const count = 4 * d.pw * d.ph, planes = [new Uint8ClampedArray(count), new Uint8ClampedArray(count)];
    const dark = new Uint32Array(Uint8Array.of(128, 0, 128, 0).buffer)[0]; // signed x and z, positive y and strength
    for (const a of planes) new Uint32Array(a.buffer).fill(dark);
    for (let k = 0; k < L.length; k += 4) {
      if (!(k & 31)) yield;
      addHead(planes, d, L, k);
    }
    return planes.map(p => new Uint8Array(p.buffer));
  }
  // The first light bake arrives while Street is still being built. Send the probes as soon as the lamps are known.
  let pending;
  Light.probes = function* (dev) {
    if (!pending) return;
    const d = pending; pending = null;
    const n = d.pw * d.ph * 4, levels = [0, 1, 2, 3].map(i => d.Q.subarray(i * n, i * n + n));
    levels.push(...(yield* streetGlow(d, d.lamps && window.Street && Street.lights || [])));
    d.put(2, 'lt_p', new pc.Texture(dev, { ...d.o, format: pc.PIXELFORMAT_RGBA8, name: 'light probes', width: d.pw, height: d.ph, arrayLength: levels.length, levels: [levels] }));
  };
  const bind = (dev, D) => {
    const set = (n, v) => dev.scope.resolve(n).setValue(v), E = pc.ADDRESS_CLAMP_TO_EDGE; let d = D, G, W;
    if (!d) { console.warn('no baked light'); d = { x0: 0, z0: 0, gs: 4, gw: 4, gh: 4, ws: 4, ww: 4, wh: 4, wl: 8, ps: 4, pw: 4, ph: 4 }; }
    G = d.G || new Uint8Array(d.gw * d.gh * 2); W = d.W || new Uint8Array(d.ww * d.wh * d.wl * 2); const T = d.T; let Q = d.Q || new Uint8Array(256).map((_, i) => i < 64 ? [155, 128, 230, 128][i & 3] : i < 128 ? [70, 128, 128, 128][i & 3] : i < 192 ? [142, 170, 142, 170][i & 3] : [220, 155, 70, 70][i & 3]); if (!D) for (const A of [G, W]) for (let i = 0; i < A.length; i += 2) { A[i] = A === G ? 200 : 155; A[i + 1] = 70; }
    { const q = 8, w = Math.ceil(d.gw / q), h = Math.ceil(d.gh / q), A = new Uint8Array(w * h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const k = (Math.min(d.gh - 1, j * q + 4) * d.gw + Math.min(d.gw - 1, i * q + 4)) * 2; A[j * w + i] = Math.min(255, (1.3 * (G[k] / 255) ** 2 + 2.6 * .45 * (G[k + 1] / 255) ** 2) * 160); }
      Light.open = (x, z) => { const i = Math.floor((x - d.x0) / d.gs / q), j = Math.floor((z - d.z0) / d.gs / q); return i < 0 || j < 0 || i >= w || j >= h ? 1 : A[j * w + i] / 160; }; } // light from sky and walls on the ground there, 1 = the whole sky: for the exposure
    const o = { format: pc.PIXELFORMAT_RG8, mipmaps: false, minFilter: pc.FILTER_LINEAR, magFilter: pc.FILTER_LINEAR, addressU: E, addressV: E };
    const put = (i, name, tex) => { const old = prev[i]; set(name, prev[i] = Tex.sent(tex)); if (old) old.destroy(); };
    put(0, 'lt_g', new pc.Texture(dev, { ...o, name: 'light ground', width: d.gw, height: d.gh, levels: [G] }));
    put(1, 'lt_w', new pc.Texture(dev, { ...o, name: 'light walls', width: d.ww, height: d.wh, depth: d.wl, volume: true, addressW: E, levels: [W] }));
    pending = { x0: d.x0, z0: d.z0, pw: d.pw, ph: d.ph, ps: d.ps, Q, put, o, lamps: !!D };
    G = W = Q = d.G = d.W = d.Q = null;
    set('lt_pr', [d.x0, d.z0, 1 / (d.pw * d.ps), 1 / (d.ph * d.ps)]);
    set('lt_gr', [d.x0, d.z0, 1 / (d.gw * d.gs), 1 / (d.gh * d.gs)]); set('lt_wr', [d.x0, d.z0, 1 / (d.ww * d.ws), 1 / (d.wh * d.ws)]);
    { const w = d.ww * d.ws / (d.tw || 1), h = d.wh * d.ws / (d.th || 1); Light.tint = D ? (x, z) => { const u = Math.max(0, Math.min(d.tw - 1.001, (x - d.x0) / w - .5)), v = Math.max(0, Math.min(d.th - 1.001, (z - d.z0) / h - .5)), i = u | 0, j = v | 0, a = u - i, b = v - j, q = j * d.tw + i; return ((T[q] * (1 - a) + T[q + 1] * a) * (1 - b) + (T[q + d.tw] * (1 - a) + T[q + d.tw + 1] * a) * b) / 63; } : () => .5; }
  };
  let built = false; Light.build = function* (app) {
    if (built) return; built = true; if (!Light.here) yield file; // main.js begins this beside the city; sky.js, which needs it, finds it done
    const t0 = performance.now(), D = Light.data; Light.data = null; yield; bind(app.graphicsDevice, D); yield; Light.ms = Math.round(performance.now() - t0);
  };
  // Replaces the baked light on the graphics chip with another hour's bake, freeing the previous textures so VRAM does not grow
  Light.swap = (app, buf) => { const D = parse(buf); if (!D) return false; bind(app.graphicsDevice, D); const work = Light.probes(app.graphicsDevice); while (!work.next().done); return true; };

  // The light in the shade as the camera shows it: k times as strong as it is, while sun and sky stay as they are. A phone lifts the shade by itself and does not open for the whole picture, or
  // the sky and the sunlit end of the street would bleach (look.js says how much)
  const lifted = { sky: [0, 0, 0], sun: [0, 0, 0], k: 0 };
  Light.shade = (dev, sky, sun) => { Light.plain = { dev, sky, sun }; lifted.k = 0; Light.lift(1); };
  Light.lift = k => {
    const P = Light.plain;
    if (!P || Math.abs(k - lifted.k) < .002) return;
    lifted.k = k;
    for (let c = 0; c < 3; c++) { lifted.sky[c] = P.sky[c] * k; lifted.sun[c] = P.sun[c] * k; }
    P.dev.scope.resolve('lt_sky').setValue(lifted.sky);
    P.dev.scope.resolve('lt_sun').setValue(lifted.sun);
    P.dev.scope.resolve('lt_dark').setValue(1 / k); // black things are not lifted: the ambient light of sky.js
  };

  // e.x = share of sky, e.y = returned light, both for a surface at p that looks along n; c = the city map there (a = height of the ground, b = tint)
  Light.DECL = `
    #ifndef LT_DECL
    #define LT_DECL
      uniform sampler2D lt_g; uniform highp sampler3D lt_w; uniform mediump sampler2DArray lt_p; uniform vec4 lt_gr; uniform vec4 lt_wr; uniform vec4 lt_pr; uniform vec3 lt_sky; uniform vec3 lt_sun; float ltPane = 0.0; float ltOpen = 1.0; vec3 ltBack = vec3(0.0); vec4 ltC = vec4(0.0);
      vec4 ltProbe(vec2 p, float k) { return textureLod(lt_p, vec3((p - lt_pr.xy) * lt_pr.zw, k), 0.0); }
      uniform float lt_night;
      vec3 ltStreet(vec3 p, vec3 n) {
        float h = p.y - ltC.a;
        if (lt_night < 0.5 || h >= 9.0 || ltPane > 0.999) return vec3(0.0);
        vec4 a = ltProbe(p.xz, 4.0);
        if (h > 0.2) a = mix(a, ltProbe(p.xz, 5.0), clamp((h - 0.2) / 4.3, 0.0, 1.0));
        vec3 e = a.xyz * (255.0 / 127.0) - vec3(128.0 / 127.0, 0.0, 128.0 / 127.0);
        float beam = max(0.0, dot(n, e)) + 0.10 * a.w;
        return vec3(1.0, 0.66, 0.36) * beam * (1.0 - smoothstep(4.5, 9.0, h)) * (1.0 - ltPane);
      }
      vec3 ltHue(vec2 c) { c *= vec2(1.8, 1.5); vec2 k = c * c; return vec3(mix(1.0, k.x, k.x > 1.0 ? 0.38 : 0.85), 1.0, min(1.0, mix(1.0, k.y, 0.85))); } // colour of returned light against the sun's, green = 1: scripts/light/bake.py
      vec2 ltAt(vec3 p, vec3 n, float h) {
        vec2 g = vec2(0.0), w = vec2(0.0); if (abs(n.y) > 0.1) g = textureLod(lt_g, (p.xz - lt_gr.xy) * lt_gr.zw, 0.0).rg; if (n.y < 0.996 || h > 0.8) w = textureLod(lt_w, vec3((p.xz + n.xz * 1.1 - lt_wr.xy) * lt_wr.zw, (1.7 * log2(1.0 + max(h, 0.0) / 1.5) + 0.5) * 0.125), 0.0).rg; /* efficiency: upright walls do without the ground's picture, level ground without the walls': either counts for less than a hundredth there */ g = mix(g, g * g, 0.85) * vec2(1.197, 0.46); w = mix(w, w * w, 0.85) * vec2(1.19, 0.46); // open places as baked, 1 = the whole sky over level ground; the darker a place, the more it is lifted, as a phone does with the shade
        /* a sill or a ledge sees no more of the sky than the wall it is on, and half as much again */ vec2 u = mix(g, vec2(min(1.0, 1.5 * w.x), g.y * 0.6), smoothstep(0.8, 3.0, h)), d = vec2(w.x * 0.22, w.y * 0.8 + g.y * 0.3); if (n.y < -0.7) { vec4 b = ltProbe(p.xz, 1.0); d.y = mix(b.x, b.x * b.x, 0.85) * 0.46 * max(0.1, 2.25 - 2.5 * b.z); } /* undersides of awnings, balconies, bridges: what the street below them sends up */ return mix(w, n.y > 0.0 ? u : d, n.y * n.y);
      }
      float skyOpen(vec3 p, vec3 n) { vec2 e = ltAt(p, n, p.y - skyCity(p, n).a - 0.15); return min(1.25, (e.x + 0.8 * e.y) * mix(1.9, 1.05, max(0.0, n.y))); }
      vec3 cityLightAt(vec3 p, vec3 n) { // ltC, the city map at this spot, has been read
        vec4 c = ltC; float h = p.y - c.a - 0.15; vec2 e = ltAt(p, n, h); e *= 1.0 - 0.45 * (1.0 - abs(n.y)) * exp(-6.0 * max(h, 0.0)); // the last hand's breadth above the pavement
        ltOpen = mix(0.05, 1.0, min(1.0, e.x * mix(1.9, 1.05, max(0.0, n.y)))); vec3 k = vec3(exp2(c.b * 1.6 - 0.8), 1.0, exp2(1.2 - c.b * 2.4)); if (n.y < 0.996) k = mix(ltHue(ltProbe(p.xz + n.xz * 1.5, 2.0).rg), k, max(n.y, 0.0)); vec3 b = lt_sun * e.y * k; ltBack = b * 1.25 * (1.0 - ltOpen); ltOpen *= 1.0 - ltPane; ltBack *= 1.0 - ltPane; /* a window pane brings its own mirror image, see ltWindow */ return lt_sky * e.x + b + ltStreet(p, n); // ltBack: what a pane sees instead of the sky, the walls across the street
      }
      // whatever moves or stands free: light from all sides at that place, so that the side turned to a sunlit wall or away from the sky tells
      vec3 cityFree(vec3 p, vec3 n) {
        vec4 a = ltProbe(p.xz, 0.0), b = ltProbe(p.xz, 1.0); vec2 e = vec2(mix(a.x, a.x * a.x, 0.85) * 1.19, mix(b.x, b.x * b.x, 0.85) * 0.46); float s = dot(a.yzw - 0.5, n) * 2.5, t = dot(b.yzw - 0.5, n) * 2.5; e *= max(vec2(0.06), 1.0 + vec2(s, t));
        ltOpen = mix(0.05, 1.0, min(1.0, e.x * mix(1.9, 1.05, max(0.0, n.y)))); vec3 l = lt_sun * e.y * ltHue(ltProbe(p.xz, 2.0).ba); ltBack = l * 1.25 * (1.0 - ltOpen); return lt_sky * e.x + l + ltStreet(p, n);
      }
      // the same for leaves, by the vertex: light of the open place at the height of a crown, no tree counted
      vec3 crownLight(vec4 d, vec2 hue, vec3 n) { float u = max(n.y, 0.0), v = max(-n.y, 0.0); return lt_sky * mix(d.y, d.x, u) * (1.0 - 0.9 * v) + lt_sun * mix(mix(d.z, d.w, v), d.z * 0.6, u) * vec3(hue.x, 1.0, hue.y); }
      vec3 cityCrown(vec3 p, vec3 n) { vec4 d = ltProbe(p.xz, 3.0); return crownLight(mix(d, d * d, 0.85) * vec4(1.197, 1.19, 0.46, 0.46), ltHue(ltProbe(p.xz, 2.0).ba).rb, n); }
      vec3 cityLight(vec3 p, vec3 n) { ltC = skyCity(p, n); return cityLightAt(p, n); }
    #endif`;
  // The reads of cityCrown and of the city map alone, for a vertex shader: the pixel then only has crownLight to do
  Light.CROWN = `
    uniform sampler2D sky_city; uniform vec4 sky_cityR; uniform mediump sampler2DArray lt_p; uniform vec4 lt_pr;
    vec4 crownAt(vec3 p, float k) { return textureLod(lt_p, vec3((p.xz - lt_pr.xy) * lt_pr.zw, k), 0.0); }
    vec4 crownCity(vec3 p, vec3 n) { return textureLod(sky_city, (p.xz + n.xz * 1.4 - sky_cityR.xy) * sky_cityR.zw, 0.0); }
    vec4 crownSky(vec3 p) { vec4 d = crownAt(p, 3.0); return mix(d, d * d, 0.85) * vec4(1.197, 1.19, 0.46, 0.46); }
    vec2 crownHue(vec3 p) { vec2 k = crownAt(p, 2.0).ba * vec2(1.8, 1.5); k *= k; return vec2(mix(1.0, k.x, k.x > 1.0 ? 0.38 : 0.85), min(1.0, mix(1.0, k.y, 0.85))); }`;

  // ---------- weather. Runs at the end of getAlbedo, so it can be added to any material
  // A window, worked out from the direction one looks in: what hangs behind the glass, the room behind that, the sides of the bars, dust, and in front of it all the street it mirrors:
  // the houses opposite, with the sky over their roofs. No picture is read for it but the noise the wall has read already, and small things fade to their average before they could shimmer.
  // Along the wall, up, and into the house: that is how x, S (size of the window in metres), w (where one looks) and l (where the sun stands) are given
  const WINDOW = `
    uniform vec3 lt_hor;
    uniform vec3 lt_zen;
    vec3 ltSunny = vec3(0.0); // what the sun falls on inside: it goes into the colour of the pane, so that the shadows on the wall lie on it as well
    float ltShut = 0.0; // 1: the shop behind this pane is closed at this hour, no lamp is on
    // How bright the lamps of a room are, 0 = off, 1 = on by day. At night the eye is open: most rooms shine softly, a few brightly [assumed]
    float ltEven(float r) { r = fract(r * 463.3); return 0.5 + 3.2 * r * r; }
    // Their colour: white by day; at night, beside the blue of the sky, every office a little warmer, each its own way
    vec3 ltTone(float r, float home) { return mix(mix(vec3(1.0, 0.94, 0.84), vec3(1.0, 0.83, 0.60), lt_night * (0.25 + 0.75 * fract(r * 77.7))), vec3(1.0, 0.72, 0.42), home); }
    float ltOn(float r, float use) { return (use > 0.5 && use < 1.5 ? 1.0 : step(mix(0.80, 0.52, step(use, 0.5)) - lt_night * 0.25, r)) * (1.0 + lt_night * ltEven(r)); }
    // use: 0 office, 1 lit home, 2 home, 3 workshop or store, 4 and up: at the street, see ltShop
    vec3 ltRoom(vec2 x, vec2 S, vec2 N, vec3 w, vec3 l, vec2 id, float use, float px) {
      float r = ltHash(id + 11.0), r2 = fract(r * 57.3), r3 = fract(r * 191.7), far = smoothstep(0.05, 0.25, px), office = step(use, 0.5), store = step(2.5, use);
      float on = ltOn(r, use);
      vec3 lamp = ltTone(r, 1.0 - office);
      vec3 calm = vec3(0.020, 0.0195, 0.019) + 0.014 * step(0.52, r) * office + on * lamp * lt_night * 0.80; if (px > 0.28) return calm; // a window of five pixels: a tone
      w = vec3(abs(w.x) < 0.001 ? 0.001 : w.x, abs(w.y) < 0.001 ? 0.001 : w.y, w.z);
      float foot = S.y > 2.53 ? 0.1 : 0.85, wide = S.x + 1.0 + 2.4 * r3, D = 3.4 + 3.4 * r2;
      vec2 R = vec2(wide, S.y + foot + 0.35), o = vec2((wide - S.x) * r2, foot), P = x + o, e = (step(0.0, w.xy) * R - P) / w.xy;
      float tz = D / w.z, t = min(min(e.x, e.y), tz), shine = 0.0, cs = 1.0;
      vec3 q = vec3(P, 0.0) + w * t, c = r3 < 0.55 ? vec3(0.60, 0.585, 0.55) : r3 < 0.7 ? vec3(0.40, 0.29, 0.21) : r3 < 0.85 ? vec3(0.30, 0.36, 0.37) : vec3(0.52, 0.45, 0.34);
      c *= 1.0 - 0.45 * store;
      if (tz <= min(e.x, e.y)) { // the far wall: a door, a picture, a shelf
        float k = abs(fract(q.x / R.x * 2.0 + r) - 0.5); c *= mix(1.0, mix(0.55, 1.2, step(0.55, r2)), smoothstep(0.16, 0.13, k) * smoothstep(2.12, 2.04, q.y) * smoothstep(-0.04, 0.04, q.y - mix(-1.0, 1.15, step(0.5, r3))) * (1.0 - far)); cs = 1.0;
        c *= 1.0 - 0.35 * smoothstep(0.5, 0.0, min(min(q.x, R.x - q.x), R.y - q.y)); // darker in the corners
      }
      else if (e.x < e.y) { c *= 0.80; cs = abs(l.x) / max(l.z, 0.1); }
      else if (w.y > 0.0) { // the ceiling: rows of light in offices, one lamp at home, beams in a store
        c = vec3(0.56) * (1.0 - 0.4 * store); cs = 0.0; float a = abs(fract(q.z / 1.9 + 0.35) - 0.5) * 1.9, b = 0.045 + 0.4 * px;
        shine = on * (office > 0.5 ? mix((1.0 - smoothstep(b, b * 1.6, a)) * step(0.13, abs(fract(q.x / 2.4 + r2) - 0.5)), 0.05, far) * 2.8 : (1.0 - smoothstep(0.10, 0.16 + px, length(q.xz - vec2(R.x * 0.5, D * 0.45)))) * 3.0);
        c *= 1.0 - 0.45 * store * step(0.38, abs(fract(q.z / 1.2) - 0.5)) * (1.0 - far);
      }
      else { c = r2 < 0.5 ? vec3(0.13, 0.13, 0.14) : r2 < 0.8 ? vec3(0.27, 0.19, 0.12) : vec3(0.30, 0.29, 0.27); cs = l.y / max(l.z, 0.1); }
      // nothing stands in it: whatever was drawn here looked cut from paper, and by day one sees hardly more than the dark
      vec3 light = on * lamp * mix(0.06, 0.16, office) * (1.0 + lt_night * mix(36.0, 18.0, office)) * (1.0 - lt_night * 0.55 * (1.0 - q.y / R.y)) /* the lamps hang above: towards the floor it gets darker */ + vec3(0.40, 0.43, 0.46) * (1.0 - 0.85 * lt_night) * exp(-0.42 * q.z);
      if (l.z > 0.04) { // the sun through the window: a patch on the floor or the wall, with the shadows of the bars in it
        vec2 k = q.xy - o + l.xy * (q.z / l.z), b = abs(fract(k / S * N) - 0.5), v = smoothstep(vec2(0.0), vec2(0.06 + 0.08 * q.z), k) * smoothstep(vec2(0.0), vec2(0.06 + 0.08 * q.z), S - k); float soft = 0.04 + 0.04 * q.z;
        v *= 1.0 - (1.0 - smoothstep(0.02, 0.02 + soft, (0.5 - b) * S / N)) * 0.7 * step(1.5, N); ltSunny = 0.40 * c * v.x * v.y * min(cs, 1.6);
      }
      return mix((c * light + shine * lamp * (1.0 + lt_night * 3.5)) * 0.26, calm, smoothstep(0.18, 0.28, px)); // by day a room has a twentieth of the street's light, or less
    }
    // One of the eight rooms painted in shops.js, 5.8 m wide and 2.9 high; brightness and hue lie apart (Tex.slim)
    uniform sampler2D lt_shelf;
    uniform sampler2D lt_shelfH;
    vec3 ltPainted(float i, vec2 q, float px) {
      vec2 at = vec2((mod(i, 4.0) + clamp(q.x, 0.006, 0.994)) * 0.25, 1.0 - (floor(i * 0.25) + 1.0 - clamp(q.y, 0.012, 0.988)) * 0.125);
      float lod = log2(max(1.0, px * 170.0)), y = textureLod(lt_shelf, at, lod).r;
      vec2 k = textureLod(lt_shelfH, at, max(0.0, lod - 1.0)).rg - 0.5019608;
      vec3 c = clamp(vec3(y - k.y + k.x, y + k.y, y - k.y - k.x), 0.0, 1.0);
      return c * c;
    }
    float ltBox(vec2 d, vec2 s, float px) { vec2 k = clamp((s - abs(d)) / px + 0.5, 0.0, 1.0); return k.x * k.y; }
    vec3 ltGoods(float k) { float a = fract(k * 17.3); vec3 c = a < 0.34 ? vec3(0.50, 0.47, 0.41) : a < 0.52 ? vec3(0.085, 0.082, 0.08) : a < 0.66 ? vec3(0.30, 0.17, 0.09) : a < 0.78 ? vec3(0.07, 0.10, 0.14) : a < 0.88 ? vec3(0.13, 0.17, 0.10) : a < 0.95 ? vec3(0.32, 0.055, 0.04) : vec3(0.42, 0.28, 0.07); return c * (0.65 + 0.7 * fract(k * 31.7)); }
    // At street level one looks into a real room behind the whole front: its floor lies as high as the pavement, so what stands in it stays where it is while one drives past.
    // u, h: the place on the glass along the street and above the pavement. kind: Buildings.KIND in buildings.js. By day the first metre has the light of the street, the back wall that of the lamps
    vec3 ltShop(vec2 x, vec2 S, vec3 w, vec3 l, float u, float h, float kind, float r, float px) {
      float r2 = fract(r * 57.3), r3 = fract(r * 191.7), warm = step(kind, 2.5), bare = step(6.5, kind), on = (1.0 - bare) * step(0.15, r3) * (1.0 - ltShut);
      vec3 day = lt_sky * 0.30 + lt_sun * (0.02 + 0.05 * max(l.z, 0.0)), glow = mix(ltTone(r, 0.0), vec3(1.0, 0.70, 0.40), warm), fill = glow * on * (warm > 0.5 ? 0.020 : kind > 3.5 && kind < 5.5 ? 0.075 : 0.043) * (1.0 + lt_night * 20.0) * (1.0 + lt_night * 0.7 * ltEven(r)) /* lamps against the sky in the shade of a street, 9000 lux: a bar has 230, a market 900, an office 500 */ + lt_sky * 0.012 + lt_sun * 0.018 * smoothstep(0.02, 0.3, l.z); // what the sun on the floor throws about the room
      vec3 calm = mix(vec3(0.30, 0.29, 0.27), vec3(0.30, 0.20, 0.13), warm) * (day * 0.16 + fill); if (px > 0.12) return calm; // from there on nobody sees more than a tone
      vec2 k = w.xy / w.z, o = vec2(u, h), sun = l.xy / max(l.z, 0.04), q; float D = 3.0 + 2.4 * r2, sill = h - x.y, top = max(3.3 + 0.8 * r2, sill + S.y + 0.12), zf = k.y < -0.001 ? -h / k.y : 99.0, zc = k.y > 0.001 ? (top - h) / k.y : 99.0, z = min(D, min(zf, zc)), sunny = step(0.05, l.z), cs = 1.0; vec3 c, shine = vec3(0.0);
      #define LT_IN(Z) (sunny * ltBox(x + (k + sun) * (Z) - 0.5 * S, 0.5 * S, 0.03 + 0.06 * (Z) + px))
      q = o + k * z;
      if (zf < min(D, zc)) { c = r2 < 0.4 ? vec3(0.20, 0.135, 0.085) : r2 < 0.75 ? vec3(0.27, 0.26, 0.245) : vec3(0.13, 0.125, 0.12); c *= 0.92 + 0.16 * step(0.5, fract(q.x * 0.9 + 0.5 * floor(z * 5.0))) * (1.0 - smoothstep(0.02, 0.06, px)); cs = min(l.y / max(l.z, 0.05), 1.6); }
      else if (zc < D) { c = vec3(0.30) * (0.5 + 0.5 * r3); cs = 0.0; }
      else if (bare > 0.5 || kind > 5.5 && r3 > 0.78) { c = mix(vec3(0.40, 0.385, 0.35), vec3(0.24, 0.235, 0.225), step(0.5, r3)) * (0.86 + 0.14 * step(0.012, abs(fract(q.x / 1.22) - 0.5))); c *= 1.0 - 0.75 * ltBox(vec2((fract(q.x / 6.1 + r) - 0.5) * 6.1, q.y - 1.0), vec2(0.45, 1.05), px); }
      else {
        float at = q.x / 5.8 + r, own = ltHash(vec2(floor(at), r * 53.0)), i = kind < 1.5 ? (r3 < 0.6 ? 1.0 : 7.0) : kind < 2.5 ? 0.0 : kind < 3.5 ? 3.0 : kind < 4.5 ? 2.0 : kind < 5.5 ? 5.0 : own < 0.5 ? 6.0 : 4.0; vec2 f = vec2(fract(at), q.y / 2.9); if (fract(own * 7.0) > 0.5) f.x = 1.0 - f.x; // every piece of wall the one way or the other round
        c = ltPainted(i, f, px * 1.3); shine = glow * smoothstep(0.45, 0.95, dot(c, vec3(0.4, 0.4, 0.2))) * 0.10 * on; c *= 0.85;
      }
      if (zc >= D) fill *= 1.0 - lt_night * (0.60 * (1.0 - q.y / top) + 0.25 * step(D, zf) * smoothstep(0.35, 0.0, abs(fract(q.x / 5.8 + r) - 0.5))); // at night the floor and the corners are darker than what hangs under the lamps
      vec3 lit = c * (day / (1.0 + 0.6 * z * z) + fill) + shine, sunlit = c * LT_IN(z) * cs;
      // things in the room, 1.6 m from the glass: tables and chairs, desks, racks, shelves
      float b = 1.25 + 0.7 * r3, W = kind < 2.5 ? 1.6 : kind < 3.5 ? 1.75 : kind < 4.5 ? 2.5 : kind < 5.5 ? 2.3 : 2.05, soft = max(px * 1.9, 0.004); q = o + k * b;
      if (b < z) {
        float e = q.x / W + r * 9.0, n = ltHash(vec2(floor(e), r * 71.0)), n2 = fract(n * 37.7), f = (fract(e) - 0.5) * W + (n2 - 0.5) * 0.22, a = abs(f), there = 0.0; vec3 d = vec3(0.10, 0.075, 0.055);
        if (kind < 2.5) { there = max(max(ltBox(vec2(f, q.y - 0.73), vec2(0.36, 0.022), soft), ltBox(vec2(f, q.y - 0.36), vec2(0.028, 0.36), soft)), max(max(ltBox(vec2(a - 0.62, q.y - 0.66), vec2(0.022, 0.24), soft), ltBox(vec2(a - 0.47, q.y - 0.44), vec2(0.17, 0.022), soft)), ltBox(vec2(abs(a - 0.47) - 0.15, q.y - 0.22), vec2(0.014, 0.22), soft)));
          d = mix(d, vec3(0.36, 0.25, 0.15), step(0.69, q.y) * step(a, 0.40)); float g = ltBox(vec2(f - 0.08, q.y - 0.84), vec2(0.035, 0.09), soft) * step(0.3, n2); there = max(there, g); d = mix(d, ltGoods(n), g); }
        else if (kind < 3.5) { if (n2 < 0.5) { there = ltBox(vec2(f, q.y - 0.39), vec2(0.52, 0.39), soft); d = vec3(0.34, 0.31, 0.27); float i = floor(f / 0.27), m = ltHash(vec2(i, n * 90.0)), g = ltBox(vec2(f - (i + 0.5) * 0.27, q.y - 0.78), vec2(0.105, 0.05 + 0.30 * m), soft) * step(a, 0.5) * step(0.78, q.y); there = max(there, g); d = mix(d, ltGoods(m), g); }
          else { float i = floor(f / 0.055), m = ltHash(vec2(i, n * 90.0)); there = max(ltBox(vec2(f, q.y - 1.10 + 0.06 * m), vec2(0.52, 0.40 - 0.10 * m), soft), max(ltBox(vec2(f, q.y - 1.53), vec2(0.58, 0.012), soft), ltBox(vec2(a - 0.57, q.y - 0.76), vec2(0.013, 0.76), soft))); d = mix(mix(ltGoods(m), ltGoods(floor(m * 3.0) + n), 0.5), ltGoods(n), smoothstep(0.015, 0.04, px)); } }
        else if (kind < 4.5) { there = ltBox(vec2(f, q.y - 0.72), vec2(1.02, 0.72), soft); if (there > 0.0) d = ltPainted(2.0, vec2(fract(n + (f + 1.0) * 0.17), 0.08 + q.y * 0.62), px * 0.8); }
        else if (kind < 5.5) { there = max(max(ltBox(vec2(a - 0.52, q.y - 1.05), vec2(0.035, 1.05), soft), ltBox(vec2(f, q.y - 1.22), vec2(0.95, 0.014), soft)), max(ltBox(vec2(a - 0.76, q.y - 1.22), vec2(0.045, 0.225), soft), ltBox(vec2(f, q.y - 0.44), vec2(0.17, 0.05), soft))); d = mix(vec3(0.035), vec3(0.10, 0.030, 0.026), step(0.6, n2) * step(0.7, a)); }
        else if (kind < 6.5) { float i = ltBox(vec2(a - 0.32, q.y - 1.06), vec2(0.27, 0.165), soft); there = max(max(ltBox(vec2(f, q.y - 0.72), vec2(0.82, 0.02), soft), ltBox(vec2(f, q.y - 0.50), vec2(0.78, 0.20), soft) * step(0.4, n)), max(max(i, ltBox(vec2(a - 0.32, q.y - 0.82), vec2(0.03, 0.09), soft)), ltBox(vec2(f - 0.1, q.y - 0.76), vec2(0.23, 0.27), soft) * step(0.5, n2))); d = mix(mix(vec3(0.42, 0.40, 0.37), vec3(0.05), step(0.75, q.y)), vec3(0.03, 0.032, 0.036), i); }
        else { there = ltBox(vec2(f, q.y - 0.28 * n2), vec2(0.32, 0.28 * n2), soft) * step(0.45, n); d = vec3(0.30, 0.215, 0.13); }
        there *= step(0.18, n) * (1.0 - smoothstep(0.035, 0.075, px)); lit = mix(lit, d * (day * 0.42 + fill * 1.2), there); sunlit = mix(sunlit, d * LT_IN(b), there);
      }
      // what is put on show right behind the glass
      b = 0.42; q = o + k * b; float foot = max(sill, 0.12) + 0.03, many = sill > 1.5 || sill < 0.45 && S.x < 1.25 ? 0.0 : kind < 2.5 ? 0.45 : kind < 4.5 ? 0.80 : kind < 5.5 ? 0.0 : kind < 6.5 ? 0.30 : 0.0;
      if (b < z && many > 0.0) {
        W = kind < 2.5 ? 0.55 : kind < 4.5 ? 0.44 : 1.7; float e = q.x / W + r * 5.0, n = ltHash(vec2(floor(e), r * 37.0 + 2.0)), n2 = fract(n * 91.3), n3 = fract(n * 317.0), f = (fract(e) - 0.5) * W + (n3 - 0.5) * 0.10, y = q.y - foot, tall, half_, there; vec3 d;
        if (n < many) {
          if (kind < 2.5 && n3 < 0.5 || kind > 4.5) { float big = kind > 4.5 ? 1.9 : 1.0; tall = 0.16 * big; there = ltBox(vec2(f, y - tall * 0.5), vec2(0.075 * big, tall * 0.5), soft); d = mix(vec3(0.42, 0.40, 0.36), vec3(0.30, 0.13, 0.07), step(0.5, n2)); // a plant in its pot
            vec2 g = vec2(f, y - tall * 1.75) / big, v = g * 21.0, i = floor(v), t = v - i - 0.5; float m = ltHash(i + n * 50.0), m2 = fract(m * 37.0), rim = length(g * vec2(1.0, 0.72)) / 0.17, turn = m2 * 6.28; // leaves the size of a hand, every one turned its own way, thinner towards the rim, the dark of the crown between them
            t = vec2(t.x * cos(turn) + t.y * sin(turn), t.y * cos(turn) - t.x * sin(turn)); float a = step(rim + 0.30 * m, 1.05) * clamp((0.60 - length(t * vec2(0.80, 1.45))) * big / (21.0 * soft) + 0.5, 0.0, 1.0), deep = 0.92 * smoothstep(0.92, 0.70, rim + 0.18 * sin(atan(g.y, g.x) * 5.0 + n * 30.0));
            d = mix(mix(d, vec3(0.012, 0.018, 0.009), deep), vec3(0.030, 0.052, 0.020) * (0.5 + 1.3 * m), mix(a, deep * 0.6, smoothstep(0.015, 0.04, px))); a = max(a, deep); there = max(there, a); }
          else { tall = 0.10 + 0.42 * n2 * (kind < 2.5 ? 0.6 : 1.0); half_ = (kind < 2.5 ? 0.035 : 0.04 + 0.11 * n2 * n3); if (n3 > 0.45 && half_ < 0.08) half_ *= 1.0 - 0.6 * smoothstep(0.62, 0.74, y / tall); there = ltBox(vec2(f, y - tall * 0.5), vec2(half_, tall * 0.5), soft); d = ltGoods(n2 + 0.37) * (0.75 + 0.25 * smoothstep(1.0, 0.2, abs(f) / half_)); d = mix(d, vec3(0.55, 0.53, 0.48), 0.7 * step(abs(y / tall - 0.42), 0.13) * step(0.4, n3)); }
          there *= 1.0 - smoothstep(0.035, 0.075, px); lit = mix(lit, d * (day * 0.80 + fill), there); sunlit = mix(sunlit, d * LT_IN(b), there); }
      }
      // lamps: on wires at a bar, in rows under the ceiling elsewhere; not all of them on
      if (on > 0.5) for (float i = 0.0; i < 2.0; i++) {
        b = 1.1 + 0.5 * r2 + 1.35 * i; if (b > z) break; float sp = mix(1.5, 0.62 + 0.4 * r3, warm); q = o + k * b;
        float e = q.x / sp + r * 13.0 + i * 0.4, n = ltHash(vec2(floor(e), r * 70.0 + i)), v = mix(min(top - 0.30, 2.85), 1.95 + 0.75 * fract(n * 23.0), warm) - 0.1 * i, s = mix(0.045, 0.034, warm) + 0.95 * px; vec2 g = vec2((fract(e) - 0.35 - 0.3 * fract(n * 7.0) * warm) * sp, q.y - v); float a = length(g);
        lit = mix(lit, vec3(0.01), warm * 0.8 * ltBox(vec2(g.x, g.y - 1.0), vec2(0.004, 1.0), max(px, 0.004)) * (1.0 - smoothstep(0.012, 0.03, px)));
        lit += step(0.25, n) * (0.4 + 0.6 * fract(n * 91.0)) * glow * (5.0 * min(1.0, 0.0022 / (s * s)) * smoothstep(s, s * 0.25, a) + 0.05 * exp(-a * 9.0));
      }
      ltSunny = 0.42 * sunlit;
      return mix(lit, calm, smoothstep(0.05, 0.12, px));
    }
    // The other side of the street: houses 13 m wide, each with its own windows, storeys and colour, a cornice against the sky, shops at the bottom, parked cars and here and there a tree in front
    vec3 ltMirror(vec3 p, float h, float u, vec3 r, vec3 n, float px) {
      vec2 t = vec2(n.z, -n.x); float s = min(25.0 / max(dot(r, n), 0.04), 130.0), a = u + dot(r.xz, t) * s, y = h + r.y * s, id = floor(a / 13.0) + floor(dot(p.xz, n.xz) / 40.0) * 7.0, k = ltHash(vec2(id, 3.0)), k2 = fract(k * 57.31), k3 = fract(k * 311.7), top = 7.0 + 11.0 * k, fp = px * (1.0 + s / max(length(p - view_position), 0.5)), soft = 0.14 + fp * 1.3; // fp: what one pixel covers on the houses over there
      vec3 sky = mix(lt_hor, lt_zen, clamp(r.y * 1.15, 0.0, 1.0)); float over = smoothstep(-soft, soft, y - top), away = smoothstep(0.12, 0.35, fp), end_ = fract(a / 13.0) - 0.5, rim = (0.5 - abs(end_)) * 13.0; if (rim < soft) over = mix(over, smoothstep(-soft, soft, y - 7.0 - 11.0 * ltHash(vec2(id + sign(end_), 3.0))), 0.5 - 0.5 * smoothstep(0.0, soft, rim)); /* the corner of a house against the sky is as soft as its roof line: cut hard it went down the glass in steps */ if (over > 0.999) return sky;
      float open = 0.0;
      if (dot(n, sky_L) < 0.0 || y < 0.12) { // where one looks to, and whether the sun gets there; a front in the sun looks at the shaded side
        vec3 there = p + r * min(s, r.y < 0.0 ? max(h, 0.0) / max(-r.y, 0.004) : 999.0) * 0.94; open = skySunAt(texture2DLod(sky_city, (there.xz - sky_cityR.xy) * sky_cityR.zw, 0.0), there.y);
      }
      float shop = step(y, 4.2), sun = max(0.0, -dot(n, sky_L)) * open, glass = y > top - 0.8 ? 0.0 : shop > 0.5 ? 0.75 : 0.50; // what the windows below make up on the average
      vec3 wall = (k < 0.30 ? vec3(0.175, 0.112, 0.09) : k < 0.48 ? vec3(0.15, 0.16, 0.175) : k < 0.72 ? vec3(0.37, 0.34, 0.29) : vec3(0.41, 0.40, 0.385)) * (0.80 + 0.40 * k3), pane = shop > 0.5 ? lt_hor * 0.03 + vec3(0.09, 0.057, 0.027) : lt_hor * 0.20;
      wall = mix(wall, wall * 1.35 + 0.04, smoothstep(0.62 + soft, 0.62 - soft, top - y)); wall *= 1.0 - 0.45 * smoothstep(0.30, 0.0, abs(top - 0.80 - y)); wall *= lt_sky * 0.42 + lt_sun * 0.53 * sun; // lt_sun counts light thrown back more than once
      if (fp < 0.35) { // the windows of those houses, as long as a pixel can hold one
        vec2 bay = shop > 0.5 ? vec2(13.0 / 3.0, 4.2) : vec2(13.0 / floor(mix(3.0, 6.0, k2)), (top - 5.0) / max(1.0, floor((top - 5.0) / 3.5))), q = vec2(a, y - 4.2 * (1.0 - shop)) / bay, c = floor(q), f = fract(q) - 0.5, w = shop > 0.5 ? vec2(0.42, 0.33) : vec2(mix(0.22, 0.40, k3), mix(0.27, 0.34, k2)); if (y > top - 0.8) w = vec2(-1.0);
        vec2 e = vec2(0.16 + fp * 1.25) / bay, l = 1.0 - smoothstep(-e, e, abs(f) - w); float one = ltHash(c + id * 3.7);
        vec3 seen = mix(lt_hor * 0.07, lt_hor * 0.42, smoothstep(0.25, 1.0, one * 0.7 + 0.45 * y / top)) * (0.72 + 0.5 * (f.y + 0.5)); if (one > 0.72) seen = mix(seen, vec3(0.42, 0.40, 0.35) * lt_sky, step(0.5 - fract(one * 23.0) * 0.6, f.y + 0.1)); if (shop > 0.5) seen = lt_hor * 0.03 + vec3(0.30, 0.19, 0.09) * step(0.5, fract(one * 7.0)) * (0.6 + 0.4 * f.y); // blinds; shops with their lamps on
        glass = mix(l.x * l.y * 1.35, glass, away); pane = mix(seen, pane, away); wall *= 1.0 - (1.0 - away) * 0.16 * step(0.45, k2) * smoothstep(0.42, 0.49, abs(f.y)); // a band at every floor
      }
      vec3 o = mix(wall, pane, glass * 0.62); // no trees: whatever has a shape of its own over there gives the repeat away
      if (y < 1.9 && fp < 0.4) { // the cars parked before those houses, no more than blocks: a body, dark glass, a roof that catches the sky
        float ca = (u + dot(r.xz, t) * s * 0.86) / 5.9, cy = h + r.y * s * 0.86, ck = ltHash(vec2(floor(ca), 9.0)), cf = abs(fract(ca) - 0.5) * 5.9, tall = 1.42 + 0.35 * step(0.7, fract(ck * 7.0)), e = 0.07 + fp;
        vec3 paint = ck < 0.16 ? vec3(0.42) : ck < 0.30 ? vec3(0.27, 0.27, 0.265) : ck < 0.6 ? vec3(0.035, 0.037, 0.04) : ck < 0.8 ? vec3(0.22, 0.225, 0.23) : ck < 0.9 ? vec3(0.15, 0.03, 0.025) : vec3(0.04, 0.06, 0.12); float up = smoothstep(0.86 - e, 0.86 + e, cy), body = smoothstep(2.25 + e, 2.25 - e, cf + 0.75 * up * smoothstep(0.86, tall, cy) + 0.2 * up) * smoothstep(tall + e, tall - e, cy) * step(0.38, fract(ck * 13.0));
        vec3 car = mix(paint * (lt_sky * 0.45 + lt_sun * (0.05 + 0.50 * sun)), lt_hor * 0.16, up); car = mix(car, lt_hor * 0.34, smoothstep(0.10 + e, 0.0, tall - cy) * up); car *= smoothstep(0.05, 0.38, cy); o = mix(o, car, body);
      }
      if (y < 0.12) { // the look goes down before it gets there: pavement under the window, kerb, then the road
        float d = max(h, 0.0) / max(-r.y, 0.004) * max(dot(r, n), 0.0), e = 0.10 + fp * 0.6; vec3 g = mix(vec3(0.27, 0.265, 0.25), vec3(0.125, 0.122, 0.118), smoothstep(3.2 - e, 3.2 + e, d)) * (0.93 + 0.07 * sin(d * 1.7 + a * 0.11));
        g *= 1.0 - 0.5 * smoothstep(0.35 + e, 0.0, abs(d - 3.3)) * (1.0 - away); o = mix(o, g * (lt_sky * 0.62 + lt_sun * (0.06 + 0.66 * sky_L.y * open)), smoothstep(0.12, -0.1, y));
      }
      return mix(mix(vec3(dot(o, vec3(0.3, 0.5, 0.2))), o, 0.7) * 0.80, sky, over); // two panes and a film of dust take colour and strength out of it
    }
    // N: into how many lights the bars cut it, across and up. bars: how light they are, below 0 = drawn by the wall's own picture. hang: 0 nothing (an office upstairs may still have a shade), 1 curtains,
    // 2 a shade part of the way down, 3 slats, 4 a shade all the way down. old: single panes, some of them older than others. n1, n2: two looks at the noise. Gives the colour of the pane, ltGlow gets what shines
    vec3 ltWindow(vec3 p, vec3 n, float u, float h, vec2 x, vec2 S, vec2 N, vec2 id, float hang, float use, float bars, float old, float f0, vec4 noise, float px) {
      vec3 v = normalize(p - view_position); vec2 t = vec2(n.z, -n.x); vec3 w = vec3(dot(v.xz, t), v.y, max(-dot(v, n), 0.02)), l = vec3(dot(sky_L.xz, t), sky_L.y, dot(sky_L, n));
      vec2 L = S / N, g = clamp(x / L, vec2(0.0), N - 0.001), c = floor(g), f = g - c, rim = min(f, 1.0 - f) * L; float edge = min(rim.x, rim.y), near = 1.0 - smoothstep(0.008, 0.035, px), calm = 1.0 - smoothstep(0.045, 0.09, px / min(1.0, min(L.x, L.y))); // from afar the leans rest: what is left is that one pane mirrors more than the next
      float r = ltHash(id + 3.0), r2 = fract(r * 57.3), r3 = fract(r * 191.7), k = ltHash(id * 3.1 + c * 7.0 + 5.0), k2 = fract(k * 91.7), kind = 0.0, house = 0.0;
      if (use > 3.5) { // a front at the street: one house or shop, one room behind all its windows
        kind = floor((use - 4.0) * 10.0 + 0.5); ltShut = step(7.5, kind); kind -= 8.0 * ltShut; ltShut *= 1.0 - lt_night * step(kind, 2.5); /* bars and kitchens that are shut at 13:20 have opened by half past five [assumed] */ house = ltHash(vec2(floor((u - x.x + 0.5 * S.x) / 11.0), kind + floor(dot(p.xz, n.xz) * 0.1 + 0.0131))); if (kind < 0.5) kind = house < 0.80 ? 6.0 : 7.0;
        if (hang < 0.5) hang = kind > 6.5 && fract(house * 13.0) < 0.4 ? 4.0 : kind > 5.5 && kind < 6.5 && fract(house * 13.0 + 0.3 * r) < 0.30 ? 3.0 : 0.0; // an empty shop papered up, an office with its blinds down
      }
      // no two lights hang quite alike, putty or gasket holds each its own way; sealed double panes bulge or sink a little; old glass is wavy
      float loose = 1.0 + 2.5 * step(0.80, fract(k * 311.7)) * old; // a vent not quite shut, a pane set anew
      vec2 bend = (noise.rg - 0.5) * mix(0.0015, 0.016, old) * near;
      if (use > 3.5) { bend = vec2(0.0); if (px < 0.035) bend = (textureLod(gd_noise, vec2(u, h) * vec2(0.31, 0.19), 4.0).rg - 0.5) * vec2(0.014, 0.009) * (1.0 - smoothstep(0.010, 0.035, px)); }
      ltTilt = ((vec2(k, k2) - 0.5) * max(mix(0.006, 0.022, old), 0.017 * step(3.5, use)) * loose + (f - 0.5) * (1.0 - old) * 0.010 * (k2 - 0.3) + bend) * calm; // a large pane bends what it mirrors by a few minutes of arc
      vec3 m = normalize(n + vec3(t.x * ltTilt.x, ltTilt.y, t.y * ltTilt.x)); float F = 1.0 - max(-dot(v, m), 0.0); F = f0 * (0.74 + 0.52 * k2) + (1.0 - f0) * F * F * F * F * F;
      // what hangs a hand's breadth behind the glass
      vec2 y = x + w.xy / w.z * 0.07; float many = S.x > 2.47 ? max(1.0, floor(1.43 / L.x + 0.5)) : 99.0, part = floor(clamp(y.x / L.x, 0.0, N.x - 0.01) / many), kp = ltHash(id + part * 7.3 + 2.0), kq = fract(kp * 47.0), cover = 0.0, soft = px + 0.002; vec3 cloth = vec3(0.0);
      if (hang > 0.5 && hang < 1.5) { // curtains, more or less drawn
        float gap = r < 0.3 ? -1.0 : mix(0.10, 0.40, r3) + 0.05 * step(0.0, y.x / S.x - 0.5) * (r2 - 0.5), a = y.x * 34.0 + 2.0 * sin(y.x * 9.0 + r * 20.0) + 0.5 * sin(y.y * 2.0 + y.x * 5.0), fold = 0.5 + 0.5 * sin(a); fold = mix(0.6, fold, 1.0 - smoothstep(0.03, 0.09, px));
        cover = smoothstep(gap - soft, gap + soft, abs(y.x / S.x - 0.5) + 0.012 * fold); cloth = mix(vec3(0.60, 0.585, 0.54), r2 < 0.5 ? vec3(0.52, 0.50, 0.46) : vec3(0.42, 0.44, 0.45), step(0.35, r2)) * (0.58 + 0.42 * fold);
      } else {
        float drop = hang > 3.5 ? 1.0 : hang > 1.5 ? 0.10 + 0.75 * kp : use < 0.5 && h > 4.4 && kp < 0.42 ? 0.08 + 0.85 * kq * kq : use > 1.5 && use < 2.5 && h > 4.4 && kp < 0.45 ? 0.15 + 0.6 * kq : use > 3.5 && l.z > 0.05 && kind > 2.5 && kind < 6.5 && S.y > 1.2 && kp < 0.55 ? 0.10 + 0.45 * kq : 0.0; // whoever has the sun in the window lets the shade down a little
        if (drop > 0.0) {
          float line = S.y * (1.0 - drop) + (fract(y.x / L.x / many) - 0.5) * (kq - 0.5) * 0.03; cover = smoothstep(line - soft, line + soft, y.y);
          if (hang > 2.5 && hang < 3.5 || use > 1.5 && r3 > 0.6) { float a = fract(y.y / 0.05), b = fwidth(y.y / 0.05); cloth = vec3(0.60, 0.59, 0.555) * mix(0.84, mix(0.46, 1.08, smoothstep(0.02, 0.30, a)) * (1.0 - 0.45 * smoothstep(0.82, 0.95, a)), 1.0 - smoothstep(0.25, 0.6, b)); }
          else { cloth = r2 < 0.45 ? vec3(0.58, 0.57, 0.545) : r2 < 0.75 ? vec3(0.50, 0.46, 0.38) : vec3(0.27, 0.275, 0.28); cloth *= 1.0 - 0.45 * (1.0 - smoothstep(0.018, 0.022 + px, y.y - line)) - 0.04 * noise.b;
            if (hang > 3.5 && h < 4.8 && (N.x * N.y > 3.5 || use > 3.5)) { // a sash of many lights is papered or whitewashed from inside: sheets of unequal age that overlap, creases, a pane done twice, one left out
              float e = y.x / 0.93 + 0.05 * sin(y.y * 1.3 + r * 9.0), q = floor(e), z = ltHash(vec2(q, r * 90.0)), seam = (fract(e) - 0.03 - 0.04 * z) * 0.93; cloth = mix(vec3(0.50, 0.49, 0.45), vec3(0.40, 0.35, 0.27), z * z) * (0.62 + 0.30 * z + 0.34 * k * k2 + 0.10 * noise.r);
              cloth *= 1.0 - 0.35 * near * smoothstep(0.012, 0.0, abs(seam)) - 0.16 * smoothstep(0.10, 0.0, seam) * step(0.0, seam); cloth *= 1.0 - 0.12 * near * smoothstep(0.02, 0.0, abs(fract(y.y * 0.9 + z * 3.0 + y.x * 0.13 * (z - 0.5)) - 0.5)); cover *= 1.0 - 0.85 * step(0.955, fract(k * 171.7));
            } }
        }
      }
      if (use > 3.5 && hang < 0.5) { // on the glass itself: a frosted band, a notice or two
        float foot = h - x.y, a = kind > 4.5 && kind < 6.5 && fract(house * 29.0) > 0.70 ? 0.82 * smoothstep(px + 0.004, 0.0, abs(h - 1.12) - 0.18 - 0.2 * fract(house * 71.0)) : 0.0; cover = max(cover, a); cloth = mix(cloth, vec3(0.44, 0.47, 0.47), step(0.01, a));
        if (px < 0.05 && foot < 1.5) for (float i = 0.0; i < 2.0; i++) { float m = fract(r3 * 7.3 + i * 0.41), m2 = fract(m * 29.0); vec2 b = x - vec2(i < 0.5 ? 0.30 : S.x - 0.34, clamp(1.15 + 0.5 * m2 - foot, 0.25, S.y - 0.25)), sz = m2 < 0.4 ? vec2(0.11, 0.14) : m2 < 0.75 ? vec2(0.15, 0.10) : vec2(0.055); a = ltBox(b, sz, px + 0.002) * step(0.68, m) * (1.0 - smoothstep(0.03, 0.05, px));
          vec3 sheet = m2 < 0.45 ? vec3(0.50, 0.49, 0.45) : m2 < 0.6 ? vec3(0.30, 0.46, 0.26) : m2 < 0.92 ? vec3(0.50, 0.42, 0.27) : vec3(0.42, 0.07, 0.05); sheet *= 1.0 - 0.45 * step(0.55, fract(b.y * 34.0)) * step(abs(b.x), sz.x * 0.75) * step(abs(b.y), sz.y * 0.75) * (1.0 - smoothstep(0.004, 0.012, px)); cloth = mix(cloth, sheet, a); cover = max(cover, a); }
      }
      cloth *= 0.70 * (0.90 + 0.10 * sin(y.x * 2.1 + r * 40.0) + 0.10 * (noise.g - 0.5)); // behind glass and in the depth of the wall it never comes near the white of a sunlit wall
      cloth *= 1.0 - 0.45 * exp(-max(S.y - x.y, 0.0) * 5.0) - 0.20 * exp(-min(x.x, S.x - x.x) * 9.0); // the wall round it keeps light from its edges
      if (l.z > 0.02) { vec2 a = l.xy / max(l.z, 0.12) * 0.12, b = vec2(a.x > 0.0 ? S.x - a.x - x.x : x.x + a.x, S.y - a.y - x.y); cloth *= mix(0.35, 1.0, smoothstep(-0.01, 0.015, min(b.x, b.y))); } // and throws its shadow on it
      ltSunny = vec3(0.0); vec3 room = cover > 0.99 ? vec3(0.0) : use > 3.5 ? ltShop(x, S, w, l, u, h, kind, house, px) : ltRoom(x, S, N, w, l, id, use, px); float T = (1.0 - F) * mix(0.62, 0.85, old); // coated double panes let less through
      // dust, more of it along the bars and at the foot, and what the last rain left
      float dust = 0.005 + 0.004 * noise.b * (0.6 + old) + old * (0.004 * k + 0.022 * step(0.86, fract(k * 71.3)) * (0.5 + noise.b)) + (0.022 * exp(-edge * 45.0) * near + 0.018 * noise.g * smoothstep(0.35, 0.0, x.y)) * (0.4 + 0.6 * old);
      vec3 o = mix(ltSunny * T * T, cloth * T, cover) + dust * (1.0 + step(3.5, use) * (0.5 + 0.9 * noise.g + 0.9 * smoothstep(0.02, 0.3, l.z) * (0.4 + noise.b))) * vec3(1.0, 0.96, 0.88); ltGlow = (1.0 - cover) * T * room + F * ltMirror(p, h, u, reflect(v, m), n, px);
      if (lt_night > 0.5 && cover > 0.0) { // a lamp behind a drawn blind: the cloth glows, stronger towards the top
        float q = use > 3.5 ? house : ltHash(id + 11.0), on = use > 3.5 ? step(kind, 6.5) * step(0.15, fract(house * 191.7)) * (1.0 - ltShut) * (1.0 + 0.7 * ltEven(house)) : ltOn(q, use);
        ltGlow += cover * T * on * cloth * ltTone(q, use > 3.5 ? step(kind, 2.5) : step(0.5, use)) * mix(0.35, 0.95, x.y / S.y);
      }
      if (bars > -0.5) { // looking in from the side one sees the side of a bar, where otherwise the glass would run on behind it; next to it the glass lies in its shade
        vec2 b = 1.0 - smoothstep(vec2(0.014), vec2(0.017 + px), rim); float s = max(b.x * step(1.5, N.x), b.y * step(1.5, N.y)) * (1.0 - smoothstep(0.02, 0.05, px)), d = 1.0 - 0.35 * exp(-max(edge - 0.014, 0.0) * 60.0) * near; o = mix(o * d, vec3(bars), s); ltGlow *= d * (1.0 - s);
      }
      return o;
    }`;
  // panes without a grid of their own: rooms 4.6 m wide, a high ground floor, then a storey every 3.5 m
  const FREE = f0 => `
    vec3 ltFree(vec3 p, vec3 n, float ut, float h, float hang, vec4 noise, float px) {
      float fh = h < 4.3 ? 4.3 : 3.5, y = h < 4.3 ? h : mod(h - 4.3, 3.5); vec2 id = vec2(floor(ut / 4.6), floor((h - 0.8) / 3.5)) + floor(n.xz * 7.0 + 0.37) * 17.0;
      return ltWindow(p, n, ut, h, vec2(fract(ut / 4.6) * 4.6, max(y, 0.02)), vec2(4.6, fh), vec2(4.0, 3.0), id, hang, h < 3.9 ? 4.0 : 0.0, -1.0, 0.0, ${f0}, noise, px);
    }`;
  // What a wall is like from close by, and only from there: worked out from the place, so nothing repeats, and gone before a pixel is as large as what it would show.
  // brick: every brick its own colour and its own lean, rounded edges, mortar set back. Counts the bricks of the picture underneath (textures.js, wallPixels), so both agree.
  // plaster and concrete: uneven from the trowel or the boards. One look at the noise picture, within some 35 m
  const RELIEF = {
    // boards, sheets, mouldings of the shared picture: only never quite plane
    thin: `if (side > 0.5) { vec2 tilt = (a.gb - 0.5) * vec2(0.08, 0.07); LT_LEAN(tilt) }`,
    // drop siding: boards of 18 cm, each with its own tone and its own ends, the lap a sharp line of shade; paint laid on along the grain. The picture has points of 22 mm: its soft laps are taken out
    board: `if (side > 0.5) {
          float px = length(fwidth(q)), near = (1.0 - smoothstep(0.008, 0.028, px)) * (1.0 - smoothstep(0.13, 0.20, ycMask)) /* not over the casing of a window */, row = (1.0 - vUv0.y) * 80.0, b = floor(row), f = row - b, hy = max(fwidth(row), 0.0001) * 0.6 + 0.004, k = ltHash(vec2(b, floor(age * 57.0))); vec2 tilt = (a.gb - 0.5) * vec2(0.05, 0.07);
          float was = clamp((0.0625 - abs(f - 0.0625)) * 8.0 + 0.5, 0.0, 1.0) * near; wall /= pow(1.0 - 0.22 * was, 2.2);
          float into = dot(n, sky_L), deep = into > 0.05 ? clamp(0.012 * sky_L.y / max(into, 0.12), 0.006, 0.05) : 0.010; m *= 1.0 + 0.022 * near; m *= 1.0 - near * 0.62 * LT_STRIP(row, 0.0, deep / 0.18, hy);
          float end_ = u / 4.27 + k * 7.0 + 0.5 * mod(b, 2.0), piece = ltHash(vec2(floor(end_), b)); m *= 1.0 - near * 0.55 * LT_STRIP(end_, 0.0, 0.0007, max(fwidth(u) / 4.27, 0.00001) * 0.6 + 0.0001); m *= 1.0 + (piece - 0.5) * 0.07 * (1.0 - smoothstep(0.02, 0.06, px)); tilt.y += near * ((piece - 0.5) * 0.06 + (f > 0.93 ? -0.35 : 0.0));
          if (near > 0.0) { vec4 g = textureLod(gd_noise, vec2(q.x * 0.35 + piece * 5.0, q.y * 4.3), max(0.0, log2(px * 900.0))), e = a; float open = smoothstep(0.64, 0.80, g.b) * old; m *= 1.0 + ((g.b - 0.5) * 0.14 + (g.a - 0.5) * 0.16) * near - 0.22 * open * near; tilt.y += (g.b - 0.5) * 0.22 * near; LT_FLAKE }
          LT_LEAN(tilt)
        }`,
    // every brick its own colour and its own lean, rounded edges, mortar set back and of its own colour. Counts the bricks of the picture underneath, so both agree
    brick: `if (side > 0.5 && !own) {
          float px = length(fwidth(q)), near = 1.0 - smoothstep(0.008, 0.028, px), tone = 1.0 - smoothstep(0.012, 0.044, px);
          vec2 tilt = (a.rg - 0.5) * 0.07;
          float row = (1.0 - vUv0.y) * lt_B.y, c = floor(row + 0.125), hd = step(abs(mod(c, 6.0) - 2.0), 0.5), bx = vUv0.x * lt_B.x * (1.0 + hd) + mod(c, 2.0) * 0.5, along = dot(p.xz, vec2(n.z, -n.x));
          vec2 dots = vec2(textureSize(texture_diffuseMap, 0)) / lt_B, cell = vec2(0.212 / (1.0 + hd), 0.075), size = max(vec2(fwidth(vUv0.x) * lt_B.x * (1.0 + hd), fwidth(row)), vec2(0.0001)); // points of the picture a brick and a course; a brick with its joints, in metres; a pixel, in bricks and courses
          float wide = max(1.05, dots.x * 0.055) / dots.x * (1.0 + hd), way = sign(dFdx(vUv0.x) * dFdx(along) + dFdy(vUv0.x) * dFdy(along)); // the upright joint as it is painted, a share of the brick; whether the picture runs the way the wall does
          bx -= 0.5 * wide; vec2 id = vec2(floor(bx) + hd * 900.0, c + age * 61.0);
          // a piece that was laid anew, toothed into the old work brick by brick
          vec2 far_ = vec2(floor(floor(bx) / (1.0 + hd)) / 13.0 + ltHash(vec2(c, 5.0)) * 0.12, c / 27.0); float mend = step(0.86, ltHash(floor(far_) + floor(age * 97.0)));
          if (tone > 0.0) {
            float k = ltHash(id), k2 = ltHash(id + 7.0), close = 1.0 - smoothstep(0.005, 0.014, px); vec4 g = vec4(0.5);
            if (close > 0.0) g = textureLod(gd_noise, q * vec2(2.9, 3.3) + (id.yx + vec2(k, k2)) * 0.37, max(0.0, log2(px * 800.0))); // the skin of this one brick: no two take it from the same place
            vec2 r = vec2(bx, row + 0.125), d = r - floor(r + 0.5); // d: from the middle of the nearest joint
            // The picture has points of two or three centimetres and its joints are that wide; here they are taken out of it again and drawn as they are, 11 mm
            vec2 drawn = clamp((0.5 * vec2(wide, 0.25) - abs(d)) * dots / vec2(1.0 + hd, 1.0) + 0.5, 0.0, 1.0) * vec2(0.80, 0.92); float was = max(drawn.x, drawn.y) * tone;
            vec3 pale = LT_IS(1) ? vec3(1.10, 1.98, 2.44) : vec3(0.72); wall /= pow(mix(vec3(1.0), pow(pale, vec3(0.45)), was), vec3(2.2)); vec3 brick = wall, bare_ = wall, old_, new_; // bare_: the brick of the picture without its joints
            vec2 w = vec2(0.0100, 0.0110) / cell, at = r + vec2(g.r - 0.5, g.g - 0.5) * vec2(0.007, 0.004) / cell * close + vec2(0.0, (k - 0.5) * 0.0025 / 0.075); // edges that were never sawn
            vec2 h = size * 0.6 + 0.0009 / cell; float bed = LT_STRIP(at.y, -0.5 * w.y, w.y, h.y), head = LT_STRIP(at.x, -0.5 * w.x, w.x, h.x), face = mix(1.0, (1.0 - bed) * (1.0 - head), tone);
            // the joint lies some 7 mm back: the arris above it, and the one towards the sun, throw their shade into it
            float into = dot(n, sky_L), slope = 0.007 / max(into, 0.10), run = dot(sky_L.xz, vec2(n.z, -n.x)) * way, sunny = smoothstep(0.02, 0.15, into) * skySunAt(ltC, p.y); // in the shade of a house nothing throws shade
            vec2 dark = mix(vec2(0.0, 0.35 * w.y), min(vec2(abs(run), sky_L.y) * slope / cell, w), sunny); float share = 1.0 - (1.0 - w.x) * (1.0 - w.y), lit = 1.0 - mix(0.10 + 0.32 * dark.y / share, 0.62 * min(1.0, (dark.y + dark.x) / share), sunny); // of the wall that is joint, and how light it lies there
            float under = LT_STRIP(at.y, -0.5 * w.y, max(dark.y, 0.001), h.y), beside = LT_STRIP(at.x, run > 0.0 ? 0.5 * w.x - max(dark.x, 0.001) : -0.5 * w.x, max(dark.x, 0.001), h.x) * (1.0 - bed);
            if (LT_IS(1)) {
              vec3 burnt = k < 0.12 ? vec3(0.42, 0.44, 0.52) : k > 0.92 ? vec3(1.14, 1.26, 1.24) : mix(vec3(0.66, 0.60, 0.60), vec3(1.16, 1.12, 1.04), k2);
              burnt = mix(burnt, vec3(1.10, 1.02, 0.94) * (0.93 + 0.14 * k2), mend * 0.8);
              burnt *= 1.0 + (step(0.55, k2) * (r.x - floor(r.x) - 0.5) * (k - 0.5) * 0.9 + (g.b - 0.5) * 0.30 + (g.a - 0.5) * 0.60) * close; // one end nearer to the fire, sand, the drag of the wire
              brick *= mix(vec3(1.0), burnt, tone);
              vec3 sand = mix(vec3(0.105, 0.090, 0.075), vec3(0.20, 0.184, 0.157), max(mend, smoothstep(0.45, 0.62, a.b * 0.5 + a.g * 0.5))), lime = sand * 1.7 * (0.85 + 0.3 * s.b); // pointed at different times
              brick = mix(brick, lime * 0.6, close * 0.12 * step(0.86, fract(k * 91.7)) * smoothstep(0.40, 0.66, g.g)); // smeared over the brick by the trowel
              wall = mix(mix(wall * pale, lime, 0.65 * near) * (1.0 + (g.a - 0.5) * 0.5 * close), brick, face);
              vec3 mean = vec3(0.87, 0.84, 0.82); // of burnt
              old_ = 0.704 * bare_ * mean + 0.296 * (1.0 - 0.107 * near) * mix(bare_ * mix(vec3(1.0), pale, 0.85) * mix(mean, vec3(1.0), near), sand * 0.94, 0.65 * near); new_ = (1.0 - share) * bare_ * mean + share * lit * mix(bare_ * pale, sand * 1.7, 0.65 * near) + close * 0.0086 * sand;
            } else {
              float t = max(wall.r, max(wall.g, wall.b)), bare = smoothstep(0.22, 0.42, (t - min(wall.r, min(wall.g, wall.b))) / max(t, 0.01)) * step(wall.b, wall.g); // buff brick is not painted: its bricks differ
              brick *= 1.0 + tone * mix((k2 - 0.5) * 0.15, (k2 - 0.5) * 0.42 - 0.25 * step(k, 0.10), bare); brick *= 1.0 + ((g.b - 0.5) * 0.20 + (g.a - 0.5) * mix(0.16, 0.36, bare)) * close;
              wall = mix(mix(wall * 0.94, vec3(0.15, 0.135, 0.112), 0.6 * bare * near), brick, face);
              vec3 soil = vec3(0.15, 0.135, 0.112); old_ = 0.704 * bare_ + 0.296 * (1.0 - 0.107 * near) * mix(bare_ * 0.64, soil, 0.6 * bare * near); new_ = (1.0 - share) * bare_ + share * lit * mix(bare_ * 0.94, soil, 0.6 * bare * near);
            }
            // Thin joints take light out of a dark wall and give it to a pale one. What the wall sends back altogether must stay what it is from afar, or it changes as one drives up to it. old_: with the joints of the picture; the numbers behind it are measured, tests/walls.py
            wall *= mix(vec3(1.0), clamp(old_ / max(new_, vec3(0.001)), 0.6, 1.9) * (LT_IS(1) ? vec3(0.975, 1.0, 1.005) * (1.0 + 0.045 * sunny * smoothstep(0.45, 0.75, into) + 0.08 * near * near * (1.0 - sunny)) : vec3(0.985, 0.975, 0.975)), tone);
            m *= 1.0 - tone * mix(0.10 * (1.0 - face) + 0.32 * under, 0.62 * clamp(under + beside, 0.0, 1.0), sunny);
            vec2 e = d * cell, in_ = max(abs(e) - 0.0052, 0.0), arris = sign(e) * (1.0 - smoothstep(vec2(0.0), vec2(0.0055), in_)) * step(0.004, abs(e)); // rounded edges
            tilt += near * face * (vec2(-arris.x * way, arris.y) * (LT_IS(1) ? 0.55 : 0.28) + (vec2(k, k2) - 0.5) * (LT_IS(1) ? 0.10 : 0.05)) + (g.gb - 0.5) * 0.36 * close;
          }
          LT_LEAN(tilt)
        }`,
    // plaster: sand in the finish, the arcs of the trowel, and a wall that was never quite plane. Some houses smooth, some lumpy
    flat: `if (side > 0.5) {
          float px = length(fwidth(q)), near = 1.0 - smoothstep(0.006, 0.022, px), lump = max(mix(0.04, 0.18, smoothstep(0.40, 0.95, fract(age * 7.3))), 0.16 * black);
          float trowel = black * step(1.4 * wall.r, wall.b); vec2 tilt = (a.gb - 0.5) * mix(0.12, 0.30, fract(age * 5.7)); // a wall trowelled by hand swings by a few millimetres a metre: a low sun shows it
          { // mended places: another plaster under the same paint, or another tin of it. The edge is where the float was lifted
            vec2 v = vec2(u / 3.4 + age * 9.0, h / 2.7 + age * 5.0), id = floor(v); float z = ltHash(id), z2 = fract(z * 57.3), z3 = fract(z * 191.7);
            if (z < 0.10 + 0.34 * lived) { vec2 o = abs((v - id - 0.35 - 0.3 * vec2(z2, z3)) * vec2(3.4, 2.7)) - vec2(0.12 + 0.50 * z3, 0.10 + 0.34 * z2); float d = length(max(o, 0.0)) + min(max(o.x, o.y), 0.0) - 0.08 + (a.b - 0.5) * 0.30 + (s.b - 0.5) * 0.05, in_ = smoothstep(0.006 + 0.5 * px, -0.006 - 0.5 * px, d); m *= 1.0 + in_ * (z2 < 0.5 ? 0.11 : -0.12) - 0.06 * near * smoothstep(0.012 + px, 0.0, abs(d)); tilt *= 1.0 - 0.5 * in_; }
          }
          { // water comes down from sills and copings in narrow runs, some a hand long, some two metres; the foot stands in splash and dust
            float run = smoothstep(0.50, 0.72, s.r) * exp(-led / (0.35 + 7.0 * s.g * s.g)) * (0.20 + 0.75 * old), foot = (1.0 - smoothstep(0.04, 0.30 + 0.70 * a.g, h + (s.b - 0.5) * 0.30)) * (0.35 + 0.65 * lived);
            m *= (1.028 + (a.g - 0.5) * 0.16) * (1.0 + (0.42 * run + 0.24 * foot) * (black > 0.5 ? 0.6 : -1.0)); // and no two square metres took the paint alike. 1.028: what the stains take away, the clean parts have more (tests/walls.py)
          }
          #ifdef LT_CORNERS
          float bay = mod(floor(vUv0.x * 4.0 + 0.002), 4.0);
          if (lt_K.z > 0.5 && lt_O.z == 1.8 && px < 0.025 && abs(bay - 2.0) > 0.5) { // a house settles, and plaster tears where it is weakest: from the lower corners of a window outwards and down, a hair or two wide
            vec2 v = vUv0 * 4.0 + 0.002, id = floor(v), y = (v - id) * lt_S - vec2(bay < 0.5 ? 0.60 : bay < 1.5 ? 0.95 : 0.45, lt_O.y); float broad_ = bay < 0.5 ? 1.8 : bay < 1.5 ? 1.1 : 2.1 /* textures.js: the four bays differ */, right = step(0.5 * broad_, y.x), z = ltHash(id + right * 17.0 + age * 31.0), z2 = fract(z * 57.3); vec2 o = vec2(mix(-y.x, y.x - broad_, right), -y.y);
            if (z < 0.10 + 0.30 * old && o.y > -0.02 && o.x > -0.10) { float along = length(o), long_ = 0.25 + 0.65 * z2, off = o.x - o.y * (0.35 + 0.8 * z2) - (a.b - 0.5) * 0.10 - (s.b - 0.5) * 0.05, w = 0.0016 * (1.0 - along / long_) + 0.0004; m *= 1.0 - 0.75 * step(along, long_) * min(1.0, w / (0.5 * px + 0.0004)) * smoothstep(w + 0.6 * px + 0.0004, w, abs(off)); }
          }
          #endif
          if (px < 0.06) {
            vec4 e = textureLod(gd_noise, q * vec2(0.53, 0.61) + n.xz * 0.21, max(0.0, log2(px * 145.0))), g = textureLod(gd_noise, q * vec2(3.1, 3.3), max(0.0, log2(px * 800.0)));
            tilt += (e.rg - 0.5) * lump * (1.0 - smoothstep(0.03, 0.06, px)) + (vec2(g.b, g.a) - 0.5) * 0.30 * near;
            m *= 1.0 + ((g.b - 0.5) * 0.24 + (g.a - 0.5) * 0.18) * near + (e.b - 0.5) * 0.12 * (1.0 - smoothstep(0.02, 0.06, px));
            if (trowel > 0.0) { // plaster laid on by hand under blue-black paint (Marlowe, 500 Brannan): the edge where the trowel was lifted, a line that catches light with its shade below
              vec4 r = textureLod(gd_noise, q * vec2(0.41, 0.83) + vec2(q.y * 0.13, 0.4), max(3.0, log2(px * 210.0)));
              vec2 w = (r.rg - 0.5) * 11.0 + (e.b - 0.5) * 1.1; vec2 up = exp(-w * w * 9.0), low = exp(-(w + 0.55) * (w + 0.55) * 7.0);
              m *= 1.0 + trowel * (1.0 - smoothstep(0.02, 0.05, px)) * (0.2 + 0.9 * e.g) * (0.68 * (up.x + up.y) - 0.42 * (low.x + low.y));
            }
            LT_FLAKE
          }
          LT_LEAN(tilt)
        }`,
    // concrete poured against boards: each board a little prouder, darker, rougher than the next, its grain along it. The boards are those of the picture, 15 cm
    conc: `if (side > 0.5) {
          float px = length(fwidth(q)), near = 1.0 - smoothstep(0.006, 0.022, px), mid = 1.0 - smoothstep(0.012, 0.045, px);
          vec2 tilt = (a.gb - 0.5) * vec2(0.09, 0.07);
          { // poured in lifts: each day's concrete has its own tone, and where the next one began there is a rough line and a small step. Out of such lines water brings lime, which dries white, or rust
            float P = 1.9 + 1.2 * fract(age * 3.3), y = (h + (a.b - 0.5) * 0.035 + (s.b - 0.5) * 0.02) / P + 0.35, l = floor(y), f = (y - l) * P, z = ltHash(vec2(l, floor(u / 5.3 + ltHash(vec2(l, 7.0)) * 4.0) + age * 41.0));
            m *= 1.008 + (z - 0.5) * 0.18; float w = 0.007, e = 0.5 * px + 0.002, line = (clamp((f + e - 0.0) / (2.0 * e), 0.0, 1.0) - clamp((f - 2.0 * w + e) / (2.0 * e), 0.0, 1.0)) * min(1.0, w / e + 0.15); if (h > 0.4) { m *= 1.0 - 0.50 * line; tilt.y += mid * 0.22 * smoothstep(0.016, 0.0, abs(f - 0.022)); }
            float cu = u / 0.83 + l * 3.7, ci = floor(cu), r = ltHash(vec2(ci, l + age * 23.0)), r2 = fract(r * 57.3), r3 = fract(r * 191.7), low = P - f; // low: how far under the line above
            if (r > 0.80 - 0.25 * lived) { float x = abs((cu - ci - 0.3 - 0.4 * r2) * 0.83 + (s.b - 0.5) * 0.10), broad = 0.012 + 0.05 * r3 + 0.02 * low, got = smoothstep(broad + 0.5 * px, 0.2 * broad, x) * exp(-low / (0.25 + 1.3 * r2)) * smoothstep(0.0, 0.03, low); wall = mix(wall, r3 < 0.62 ? wall * 0.7 + vec3(0.22, 0.22, 0.21) : wall * vec3(0.66, 0.58, 0.50), got * 0.75); }
          }
          if (px < 0.06) {
            float b = (1.0 - vUv0.y) * 96.0, id = floor(b), f = b - id, k = ltHash(vec2(id, floor(u / 3.7 + ltHash(vec2(id, 2.0)) * 5.0) + age * 31.0));
            vec4 e = textureLod(gd_noise, q * vec2(0.45, 0.61) + n.xz * 0.21, max(0.0, log2(px * 145.0))), g = textureLod(gd_noise, vec2(q.x * 0.55 + k * 7.0, q.y * 4.1), max(0.0, log2(px * 500.0)));
            m *= 1.0 + (k - 0.5) * 0.15 * mid + ((g.r - 0.5) * 0.10 + (g.a - 0.5) * 0.14) * near + (e.b - 0.5) * 0.18 * mid;
            if (LT_TIES) { // the ties that held the boards: holes in rows, stopped with mortar or not, and what water has drawn out of them
              vec2 v = vec2(vUv0.x * 20.0, (1.0 - vUv0.y) * 14.4), w = vec2(mod(v.x, 5.0), mod(v.y, 3.6)), o = vec2(abs(w.x - 2.52) > 1.2 ? abs(w.x - 2.52) - 1.8 : abs(w.x - 2.52) - 0.6, abs(w.y - 1.82) - 0.9); float z = ltHash(floor(v / vec2(1.2, 1.8)) + age * 17.0), d = length(o), dn = w.y > 1.82 ? o.y : -o.y;
              float see = min(1.0, 0.018 / max(px, 0.001)), hole = smoothstep(0.018 + 0.5 * px, 0.018 - 0.5 * px, d) * see; m *= 1.0 - hole * (z < 0.45 ? 0.50 : 0.12); tilt.y += hole * (z < 0.45 ? -0.6 : 0.1) * clamp(dn / 0.018, -1.0, 1.0);
              float run_ = step(0.62, z) * step(0.0, dn) * exp(-dn * (2.5 + 9.0 * fract(z * 13.7))) * smoothstep(0.016 + px, 0.002, abs(o.x + (g.r - 0.5) * 0.02)) * mid; wall = mix(wall, z > 0.86 ? wall * vec3(0.62, 0.42, 0.28) : wall * 1.0 + 0.05, run_ * 0.6);
            }
            tilt += (e.rg - 0.5) * 0.14 * mid + vec2(g.a - 0.5, g.b - 0.5) * 0.18 * near;
            tilt.y += mid * ((k - 0.5) * 0.10 + (f < 0.5 ? 1.0 : -1.0) * 0.14 * step(0.62, k) * (1.0 - smoothstep(0.03, 0.10, min(f, 1.0 - f))));
            LT_FLAKE
          }
          LT_LEAN(tilt)
        }`,
    // ribbed sheets: the slopes of the ribs, screws, and rust that runs from them
    corr: `if (side > 0.5) {
          float px = length(fwidth(q)), near = 1.0 - smoothstep(0.010, 0.050, px), rib = vUv0.x * 64.0, f = fract(rib), v = (1.0 - vUv0.y) * 6.0, y = fract(v) * 2.4;
          vec2 tilt = (a.rg - 0.5) * 0.08; tilt.x += near * 0.55 * (smoothstep(0.62, 0.70, f) - smoothstep(0.80, 0.90, f) - (1.0 - smoothstep(0.02, 0.12, f)) - smoothstep(0.94, 1.0, f));
          float k = ltHash(vec2(floor(rib), floor(v) + age * 31.0)), x = (f - 0.32) * 0.3125, run = step(0.55, k) * (1.0 - smoothstep(0.004, 0.020 + 0.03 * k, abs(x + (s.b - 0.5) * 0.02))) * (1.0 - smoothstep(0.0, 0.25 + 1.6 * fract(k * 17.0), y - 0.05)) * step(0.05, y);
          wall = mix(wall, vec3(0.16, 0.065, 0.028), run * 0.55 * old * (1.0 - smoothstep(0.02, 0.06, px)));
          m *= 1.0 - 0.6 * near * (1.0 - smoothstep(0.006, 0.010 + px, length(vec2(x, y - 0.05))));
          LT_LEAN(tilt)
        }`,
  };
  // the lean of the surface, from along the wall and upwards into the world; and paint that has come off in scales, most near the ground, on the few houses nobody looks after
  const LEAN = all => `
    ${all ? '#define LT_CORNERS // the windows of the picture are known' : ''}
    #define LT_TIES ${all ? 'lt_K.z < 0.5 && near > 0.0' : 'false'}
    // how much of a pixel, H to each side of X, is covered by a strip that comes back in every cell, from S to S + V: right at any distance, so it neither breaks up nor glitters
    #define LT_STRIP(X, S, V, H) ((floor((X) + (H) - (S)) * (V) + min(fract((X) + (H) - (S)), V) - floor((X) - (H) - (S)) * (V) - min(fract((X) - (H) - (S)), V)) / (2.0 * (H)))
    #define LT_LEAN(t) { float graze = dot(n, sky_L); t *= graze > 0.0 ? min(1.0, 0.22 + 1.3 * graze) : 1.0; } /* light that only just touches a wall would make mountains of its lumps */ ltBump = vec3(n.z * t.x, t.y, -n.x * t.x); m *= clamp(1.0 + (dot(n, sky_L) > 0.0 ? 0.25 : 0.9) * (1.0 + 0.9 * black) * (t.y + 0.35 * t.x), 0.5, 1.8); /* in the shade it is the sky that shows the lumps: what leans up sees more of it */
    #define LT_FLAKE if (flaked > 0.0) { float wet = max(exp(-2.4 * max(h, 0.0)), 0.62 * (1.0 - smoothstep(0.0, 0.55, led))), d = a.g * 0.62 + e.b * 0.26 + g.b * 0.12 + 0.34 * wet - 0.92, off = flaked * smoothstep(0.0, 0.010 + 0.6 * px, d); wall = mix(wall, LT_UNDER * (0.85 + 0.3 * g.r), off * 0.8); }`;
  const LT_ROUGH = kind => kind && kind !== 7 && window.Lived ? Lived.DECL : ''; // how rough the place is: lived.js
  const ROUGH = ['', 'thin', 'brick', 'flat', 'conc', 'corr', 'board'];
  // kind: a number, or 'walls' for all the fronts with a picture (f_*) in one program: what kind of wall it is then stands in lt_K, and so do its relief, whether the picture has windows,
  // and whether it is a big bare wall. Eleven programs of 50 000 letters each were one and the same but for these; Safari made every one of them anew and kept no more than 96 in all
  const WEATHER = (kind, glazed, pane, rough, all = kind === 'walls') => `${all ? '\n    uniform vec4 lt_K; // kind of wall, relief, 1 windows, 1 big and bare' : ''}${pane ? '\n    uniform vec2 lt_S; // width and height of a window bay in metres, the same program for all of them\n    uniform vec4 lt_O; // the window in it: left, foot, width, height\n    uniform vec4 lt_N; // lights across and up, use of the rooms, share that glass mirrors head-on' : ''}${rough === 'brick' || all ? '\n    uniform vec2 lt_B; // bricks along and courses up in one picture' : ''}
    #define LT_KIND ${all ? 9 : kind}
    #define LT_IS(k) ${all ? '(lt_K.x == float(k))' : '(LT_KIND == k)'}
    #ifndef LT_NOISE
    #define LT_NOISE
      uniform sampler2D gd_noise;
    #endif
    ${LT_ROUGH(kind)}
    float ltRough = 1.0; vec3 ltBump = vec3(0.0); vec3 ltGlow = vec3(0.0); float ltFar = 0.0; vec2 ltTilt = vec2(0.0);
    float ltHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    ${glazed ? WINDOW + FREE('0.12') : ''}${rough || all ? LEAN(all) : ''}
    #define LT_UNDER ${all ? '(lt_K.y == 2.0 ? vec3(0.20, 0.085, 0.06) : vec3(0.30, 0.28, 0.245))' : rough === 'brick' ? 'vec3(0.20, 0.085, 0.06)' : 'vec3(0.30, 0.28, 0.245)'} // what shows where paint is gone
    void weather() {
      vec3 p = vPositionW, n = dVertexNormalW; ltC = skyCity(p, n); float h = p.y - ltC.a - 0.15, side = 1.0 - smoothstep(0.5, 0.8, abs(n.y)), glass = 0.0; float u = abs(n.x) > abs(n.z) ? p.z * sign(n.x) : -p.x * sign(n.z); vec2 q = side > 0.5 ? vec2(u, p.y) : p.xz;
      #if LT_KIND == 7
        { float ut = dot(p.xz, vec2(n.z, -n.x)), px = max(length(dFdx(p)), length(dFdy(p))); vec2 k = floor(vec2(ut / 1.75, 1.0)); vec3 e = texture2D(gd_noise, vec2(ut, p.y) * vec2(0.31, 0.12)).rgb; ltTilt = (vec2(ltHash(k), ltHash(k + 5.0)) - 0.5) * 0.018 + (e.rg - 0.5) * 0.004 * (1.0 - smoothstep(0.010, 0.035, px)); vec3 v = normalize(p - view_position), m = normalize(n + vec3(n.z * ltTilt.x, ltTilt.y, -n.x * ltTilt.x)); ltGlow = ltMirror(p, h, ut, reflect(v, m), n, px) * ltShare / dAlpha; ltPane = 1.0; dAlbedo = vec3(0.03, 0.029, 0.027) + 0.07 * e.b * (0.4 + smoothstep(1.4, 0.3, h)); }
      #elif LT_KIND == 0
        ${glazed ? `
        #ifdef VARYING_VVERTEXCOLOR
          if (vVertexColor.a > 0.8) dAlbedo = clamp(vSafe.rgb, 0.0, 1.0); // read inside the triangle, resolve.js
        #endif` : ''}
        vec4 a = texture2D(gd_noise, q * vec2(0.31, 0.12) + p.zx * 0.013); float m = 1.0 + (a.r - 0.5) * 0.09 + (a.b - 0.5) * 0.10, up = max(n.y, 0.0), top = max(dAlbedo.r, max(dAlbedo.g, dAlbedo.b)); vec2 t = (a.gb - 0.5) * 0.12 * side;
        ltBump = vec3(n.z * t.x, t.y, -n.x * t.x); m *= 1.0 + 0.6 * t.y; // no strip of wood or plaster is quite plane
        dAlbedo *= m * (1.0 - 0.18 * smoothstep(0.55, 0.95, top)); // the whitest paint out of doors sends back three quarters of the light
        dAlbedo = mix(dAlbedo, vec3(0.150, 0.137, 0.115) * (0.8 + 0.4 * a.b), side * 0.34 * (1.0 - smoothstep(0.0, 0.08 + 0.6 * a.g * a.g, h)) + 0.09 * up); ltRough = 0.75 + 0.5 * a.b; // splash at the foot, dust on whatever lies level
        ${glazed ? `{ float px = max(length(dFdx(p)), length(dFdy(p))), ut = dot(p.xz, vec2(n.z, -n.x)); vec2 near_ = vec2(dot(vNear.xz, vec2(n.z, -n.x)), vNear.y); vec4 at = vec4(abs(dFdx(vVertexColor.rg)) + abs(dFdy(vVertexColor.rg)), abs(dFdx(near_)) + abs(dFdy(near_))); // from the eye, not from the middle of the map: of numbers of six hundred metres the last digits are lost, and with them the steps from pixel to pixel
        if (vVertexColor.a > 0.82 && vVertexColor.a < 0.88) ltPane = 0.8; // flat black and dark green castings: street.js, MATT
          if (vVertexColor.a < 0.8 && side > 0.5) { // glass, see Face.glass in buildings.js: where in the window, how large it is, what hangs in it, how many lights
          float b = floor((vVertexColor.b <= 0.0031308 ? vVertexColor.b * 12.92 : 1.055 * pow(vVertexColor.b, 1.0 / 2.4) - 0.055) * 255.0 + 0.5) /* the engine's own curve turned round to the letter: with a plain 1 / 2.2 most numbers came back as their neighbours, some half way between two, and far panes changed their blinds from picture to picture */, hang = floor(b / 32.0), tone = floor(mod(b, 32.0) / 8.0), e = floor(vVertexColor.a * 255.0 + 0.5) - 1.0, k = floor(e / 4.0); vec2 N = vec2(floor(k / 6.0) + 1.0, mod(k, 6.0) + 1.0), o = vec2(mod(floor(e / 2.0), 2.0), mod(e, 2.0)) * 0.5;
          vec2 S = exp2((floor(log2(clamp(at.zw / max(at.xy, vec2(1e-6)), 0.1, 14.0)) * 9.0 - o + 0.5) + o) / 9.0), x = vVertexColor.rg * S; // measured by how fast place and share change from pixel to pixel; that trembles, so it is rounded to steps of 8 %, and the last two bits of alpha say on which of two scales it lies far from an edge
          vec2 id = floor(vec2((ut + (0.5 - vVertexColor.r) * S.x) / 1.7, (p.y + (0.5 - vVertexColor.g) * S.y) / 1.3) + mod(b, 8.0) / 8.0) + floor(n.xz * 7.0 + 0.37) * 17.0; float use = hang < 0.5 ? 0.0 : hang < 4.5 ? 2.0 : hang < 5.5 ? 1.0 : hang < 6.5 ? 2.0 : 3.0; if (h + 0.5 * S.y - x.y < 3.9 && (hang < 0.5 || hang > 4.5)) use = 4.0 + 0.1 * floor(abs(n.y) * 127.0 + 0.5); n = normalize(vec3(n.x, 0.0, n.z)); dVertexNormalW = n; // the kind of shop hides in the last bits of the normal, Face.glass
          dAlbedo = ltWindow(p, n, ut, h, x, S, N, id, hang < 4.5 ? hang : 0.0, use, tone < 0.5 ? 0.03 : tone < 1.5 ? 0.09 : tone < 2.5 ? 0.20 : 0.36, N.x * N.y > 5.5 || use > 0.5 && use < 3.5 ? 1.0 : 0.0, N.x * N.y > 5.5 || use > 0.5 && use < 3.5 ? 0.09 : 0.13, a, px); ltPane = 1.0; ltRough = 1.0; ltBump = vec3(n.z * ltTilt.x, ltTilt.y, -n.x * ltTilt.x); /* not the lumps of plaster: the sun glints in a pane as the pane leans */
        } }` : ''}
      #else
        vec4 a = texture2D(gd_noise, q * vec2(0.037, 0.045) + n.xz * 0.37), s = texture2D(gd_noise, vec2(q.x * 0.29 + 0.11 * sin(q.x * 0.37 + n.x * 2.0) + 0.05 * sin(q.x * 0.83 + 1.7), q.y * 0.017 + 0.3)); vec3 wall = dAlbedo; // blotches of 20 cm to 7 m; runs of water, bent so that they never repeat
        float age = ltHash(vec2(floor(dot(p.xz, n.xz) * 0.2 + 0.0131) + 31.0, floor(n.z * 3.0 + 0.013) + 9.0)), lived = lvPlace(p.xz + n.xz * 2.0).r, old = LT_IS(1) || LT_IS(4) || LT_IS(6) ? 0.7 + 0.45 * lived : mix(0.25 + 0.75 * age * age, 1.0, 0.7 * lived * lived)${all ? ' * (lt_K.w > 0.5 ? 0.55 : 1.0) + (lt_K.w > 0.5 ? 0.45 : 0.0)' : ''}; // most painted fronts are kept clean, a few are not
        float m = 1.0 + (a.r - 0.5) * (0.08 + 0.16 * old) + (a.b - 0.5) * 0.18 + (s.b - 0.5) * 0.09 * side + (s.r - 0.5) * 0.22 * side * old, south = dot(n.xz, vec2(-0.705, 0.709)), led = vVertexColor.a * 25.5, flaked = side * step(0.74, fract(age * 13.7)) * smoothstep(0.45, 0.75, lived); m *= 1.0 - 0.15 * side * (1.0 - smoothstep(0.08, 0.80, led)); // led: how far below the parapet or a sill (Face.rect in buildings.js)
        float black = 1.0 - smoothstep(0.025, 0.055, dot(wall, vec3(0.33))); // black paint: thick, a little glossy, its lumps mirror the sky; it does not bleach
        wall = mix(wall, vec3(dot(wall, vec3(0.30, 0.55, 0.15))) * 1.06, side * 0.14 * (1.0 - black) * max(south, 0.0) * (0.4 + 1.2 * a.g)); // forty years of sun take a little of the colour, in places, on the south side only
        float soot = side * old * (0.50 * (1.0 - smoothstep(0.0, 0.12 + 2.8 * s.b * s.b, led)) * smoothstep(0.36, 0.72, s.r) + 0.24 * smoothstep(0.52, 0.80, s.b) * smoothstep(0.35, 0.65, a.g));
        float dust = side * ((0.22 + 0.34 * lived) * (1.0 - smoothstep(0.0, 0.10 + 0.75 * a.g * a.g + 0.45 * s.b * s.b, h)) + 0.20 * (1.0 - smoothstep(0.0, 0.05 + 0.10 * a.b, h))); // what rain splashes up from the pavement
        ${rough === 'brick' || all ? 'bool own = ' + (all ? 'lt_K.y == 2.0 && ' : '') + 'lt_B.y < 100.0 && min(vVertexColor.r, min(vVertexColor.g, vVertexColor.b)) > 0.9; // the doors and shutters of the ground floor picture stand untinted behind the wall: they are not made of brick' : ''}
        if (LT_IS(1)) {
          if (${rough === 'brick' || all ? '!own' : 'true'}) { wall = mix(vec3(dot(wall, vec3(0.30, 0.55, 0.15))), wall, 0.96); wall *= mix(vec3(1.06, 0.97, 0.93), vec3(0.96, 1.0, 1.02), smoothstep(0.3, 0.7, a.g)); wall = mix(wall, vec3(dot(wall, vec3(0.4))) + 0.08, 0.13 * smoothstep(0.66, 0.86, a.g) * smoothstep(0.40, 0.7, s.g)); } // salts bloom white on old brick
        } else if (LT_IS(2)) {
          float cid = ltHash(vec2(floor(u / 6.7), floor(p.y / 7.0) + 3.0)), cr = (fract(u / 6.7) - 0.3 - 0.4 * cid) * 6.7 + (a.g - 0.5) * 1.6 + (s.b - 0.5) * 0.16, cw = 0.0022 / max(length(fwidth(q)), 0.0005), cs = max(fwidth(cr), 0.0001); // hair cracks, 4 mm, measured across in pixels: where the noise is slack they must not swell
          if (cid >= 0.62 && a.r > 0.42) { m *= 1.0 - 0.55 * (1.0 - smoothstep(cw - 0.2, cw + 0.8, abs(cr) / cs)) * min(1.0, 0.3 + cw) * smoothstep(0.42, 0.5, a.r) * side; } wall *= mix(vec3(1.03, 1.0, 0.95), vec3(0.98, 1.0, 1.03), a.r);
        } else if (LT_IS(4)) {
          wall = mix(wall, wall * vec3(1.05, 0.62, 0.40), 0.8 * smoothstep(0.62, 0.95, age) * smoothstep(0.55, 0.80, s.b * 0.6 + a.b * 0.5)); // rust
        }
        ${all ? ROUGH.slice(1).map((k, i) => `${i ? 'else ' : ''}if (lt_K.y == ${i + 1}.0) { ${RELIEF[k]} }`).join('\n        ') : rough ? RELIEF[rough] : ''}
        ${all ? `if (lt_K.w > 0.5 && side > 0.5) { // a big bare wall is never one piece: joints, the marks of the formwork, and what was repainted last
          float px = length(fwidth(q)), st = ltHash(vec2(floor(dot(p.xz, n.xz) * 0.2 + 0.0131), floor(n.z * 3.0 + 0.013) + 9.0)), jw = 0.008 + 0.7 * px;
          if (LT_IS(3)) {
            vec2 f = vec2(u / 2.44 + st, h / 1.22), d = abs(fract(f) - 0.5); d = (0.5 - d) * vec2(2.44, 1.22); vec2 b = abs(abs(fract(f) - 0.5) - vec2(0.28, 0.22)) * vec2(2.44, 1.22); m *= 1.0 + (ltHash(floor(f)) - 0.5) * 0.10; m *= 1.0 - 0.18 * (1.0 - smoothstep(jw * 0.5, jw * 1.5, min(d.x, d.y))) * min(1.0, 0.020 / jw); m *= 1.0 - (0.10 + 0.30 * step(0.8, ltHash(floor(f * 2.0) + 9.0))) * step(0.45, st) * (1.0 - smoothstep(0.012, 0.024 + px, length(b))) * (1.0 - smoothstep(0.01, 0.03, px)); { float k = (1.0 - smoothstep(0.004, 0.016, px)) * 0.5; vec2 e = sign(fract(f) - 0.5) * (1.0 - smoothstep(0.004, 0.020, d)) * step(0.004, d) * k; ltBump += vec3(-n.z * e.x, e.y, n.x * e.x); }
          } else if (LT_IS(2)) {
            vec2 f = vec2(u / 5.6 + st, h / 3.6 + 0.12), d = (0.5 - abs(fract(f) - 0.5)) * vec2(5.6, 3.6); m *= 1.0 + (ltHash(floor(f) + st) - 0.5) * 0.09; if (st > 0.15) { m *= 1.0 - 0.28 * (1.0 - smoothstep(jw * 0.6, jw * 1.6, min(d.x, d.y))) * min(1.0, 0.026 / jw); float k = (1.0 - smoothstep(0.004, 0.016, px)) * 0.6; vec2 e = sign(fract(f) - 0.5) * (1.0 - smoothstep(0.006, 0.024, d)) * step(0.006, d) * k; ltBump += vec3(-n.z * e.x, e.y, n.x * e.x); }
          }
          vec2 g = vec2(u / 7.3 + st * 5.0, h / 4.7), c = floor(g); float k = ltHash(c + 3.0); vec2 o = abs(fract(g) - 0.5) - vec2(0.18 + 0.26 * fract(k * 13.7), 0.14 + 0.28 * fract(k * 71.3)); float in_ = 1.0 - smoothstep(-0.002, 0.004 + px * 0.2, max(o.x, o.y) + (a.b - 0.5) * 0.010); wall *= mix(vec3(1.0), k < 0.5 ? vec3(0.88, 0.89, 0.91) : vec3(1.07, 1.06, 1.045), in_ * step(0.36, fract(k * 37.0)));
        }` : ''}
        // tags that the city painted over, never quite in the right colour
        if (h < 3.0 && side > 0.5) { float id = floor(u / 4.3), r = ltHash(vec2(id, floor(dot(p.xz, n.xz) * 0.25 + 0.0131) + 5.0)); if (r > 1.0 - 0.78 * smoothstep(0.12, 0.9, lived)) { r = 0.6 + 0.4 * fract(r * 13.7); float r2 = fract(r * 71.3), r3 = fract(r * 317.7); vec2 c = vec2((id + 0.3 + 0.4 * r2) * 4.3, 1.0 + 0.45 * r3), b = vec2(0.45 + 0.8 * r3, 0.28 + 0.40 * r2), o = abs(vec2(u, h) - c) - b + (a.b - 0.5) * 0.30 + (s.b - 0.5) * 0.05; float in_ = 1.0 - smoothstep(-0.02, 0.03, max(o.x, o.y)); vec3 coat = LT_IS(1) ? vec3(0.155, 0.085, 0.066) * (0.75 + 0.7 * r2) : wall * mix(vec3(0.74, 0.76, 0.80), vec3(1.16, 1.14, 1.08), r2); wall = mix(wall, coat, in_ * (LT_IS(1) ? 0.86 : 0.9)); m = mix(m, 1.0, in_ * 0.5); } }
        wall *= m * (1.0 - 0.18 * smoothstep(0.55, 0.95, max(wall.r, max(wall.g, wall.b))));
        { float l = dot(wall, vec3(0.33)), pale = 1.0 - smoothstep(0.04, 0.12, l); wall = mix(wall, wall * mix(0.34, 1.22, pale) + mix(0.010, 0.004, pale), soot * mix(1.0, 0.6, pale)); // runs: dark on a light wall, a shade paler on a dark one. The colour of the wall stays
          vec3 dirt = mix(vec3(0.125, 0.115, 0.100), wall * 0.62 + 0.012, 0.45) * (0.8 + 0.4 * s.b); wall = mix(wall, dirt, dust * (LT_IS(1) ? 0.6 : 1.0) * (1.0 - 0.65 * pale)); }
        ${glazed ? `{ vec2 tx = vUv0 * vec2(textureSize(texture_diffuseMap, 0)); ltFar = smoothstep(0.40, 1.05, max(length(dFdx(tx)), length(dFdy(tx)))); /* the longer side of the pixel: along a slanting wall the bars broke into dashes */ } glass = mix(smoothstep(0.30, 0.55, ycMask), clamp(ycMask / 0.88, 0.0, 1.0), ltFar); // from where a dot of the picture is a pixel, bars pale into the pane instead of breaking up
        ${all ? `if (lt_K.z > 0.5) {
          // every window has its own story. The picture knows where the glass is and paints bars and some of the blinds; the rest is worked out
          vec2 cell = floor(vUv0 * 4.0 + 0.002), f = fract(vUv0 * 4.0 + 0.002), id = cell + floor(n.xz * 7.0 + 0.37) * 17.0; float r = ltHash(id), clear = mix(smoothstep(0.60, 0.80, ycMask), clamp((ycMask - 0.25) / 0.6, 0.0, 1.0), ltFar), px = max(length(dFdx(p)), length(dFdy(p))), ut = dot(p.xz, vec2(n.z, -n.x)); vec3 pane = dAlbedo * mix(0.6, 1.1, fract(r * 57.1));
          // Bare wall has 0.11 in the picture (textures.js), so from afar it counts as an eighth of glass: a veil of the sky lies on it. Its look hangs on that by now, but no window need be worked out for it
          if (ycMask < 0.16) { vec3 v = normalize(p - view_position); float e = 1.0 - max(-dot(v, n), 0.0); e *= e; ltGlow = glass * lt_sky * 0.47 * e * e; }
          else if (glass > 0.01) { float hang = lt_N.z > 2.5 ? 0.0 : lt_N.z > 0.5 ? (r < 0.3 ? 2.0 : r < 0.5 ? 1.0 : r < 0.62 ? 3.0 : 0.0) : r < 0.2 ? 2.0 : 0.0; vec3 o = ltWindow(p, n, ut, h, f * lt_S - lt_O.xy, lt_O.zw, lt_N.xy, id, hang, h + 0.5 * lt_O.w - f.y * lt_S.y + lt_O.y < 3.9 ? 4.0 : lt_N.z, -1.0, step(0.5, lt_N.z), lt_N.w, a, px); ltGlow *= glass * mix(0.6, 1.0, clear); pane = mix(pane, o, clear); }
          ltPane = glass; dAlbedo = mix(wall, pane, glass);
        } else ` : ''}{
          float clear = mix(smoothstep(0.60, 0.80, ycMask), clamp((ycMask - 0.25) / 0.6, 0.0, 1.0), ltFar), px = max(length(dFdx(p)), length(dFdy(p))); if (glass > 0.01 && side > 0.5) if (ycMask < 0.16) { /* bare wall seen from afar: the same veil as above. Worked out as a window, its rooms shone through the concrete at night */ vec3 v = normalize(p - view_position); float e = 1.0 - max(-dot(v, n), 0.0); e *= e; ltGlow = glass * lt_sky * 0.47 * e * e; ltPane = glass; } else { vec3 o = ltFree(p, n, dot(p.xz, vec2(n.z, -n.x)), h, 0.0, a, px); ltGlow *= glass * mix(0.6, 1.0, clear); ltPane = glass; dAlbedo = mix(dAlbedo, o, clear); }
          dAlbedo = mix(wall, dAlbedo, glass);
        }
        ` : 'dAlbedo = wall; ltPane = 0.8 * black; /* a rough black wall mirrors a dark street, not the open sky: the reflection would outshine the paint two to one */'} { float shine = LT_IS(2) || LT_IS(3) ? (1.0 - smoothstep(0.03, 0.16, dot(wall, vec3(0.33)))) * step(0.3, age) : 0.0; ltRough = mix((0.72 + 0.56 * a.b) * (1.0 + 0.35 * shine) * (1.0 - 0.7 * dust), 1.0, glass); } /* dark house paint is half glossy */${rough || all ? ' ltBump *= 1.0 - glass;' : ''}
      #endif
    }`;
  // the windows in the pictures of textures.js: [left, from the top, width, height], [lights across, up, use (0 office, 2 home, 3 workshop), share mirrored head-on]
  const PANES = {
    brick_punched: [[.88, .78, 1.24, 2.02], [2, 2, 2, .09]], pbrick_punched: [[.88, .78, 1.24, 2.02], [2, 2, 2, .09]], siding_bay: [[.5, .72, 2.6, 1.98], [3, 2, 2, .09]], siding_punched: [[.92, .72, 1.16, 1.9], [1, 2, 2, .09]],
    brick_grid: [[.44, .62, 3.52, 2.3], [8, 5, 3, .09]], pbrick_grid: [[.44, .62, 3.52, 2.3], [8, 5, 3, .09]], conc_grid: [[.44, .62, 3.52, 2.3], [8, 5, 3, .09]], conc_punched: [[.68, .74, 1.64, 1.86], [4, 5, 3, .09]], brick_arched: [[.95, .52, 1.5, 2.42], [4, 5, 3, .09]],
    flat_punched: [[.6, .74, 1.8, 1.72], [2, 1, 2, .13]], panel_punched: [[.3, .76, 2.4, 1.98], [2, 1, 0, .13]], flat_ribbon: [[0, .75, 6, 1.7], [4, 1, 0, .13]], glass_curtain: [[0, 0, 3.4, 2.72], [2, 1, 0, .16]],
  };
  Light.surfaces = (mats, dev) => {
    const src = pc.ShaderChunks.get(dev, pc.SHADERLANGUAGE_GLSL), end = (s, add) => { const k = s.lastIndexOf('}'); return s.slice(0, k) + add + '\n' + s.slice(k); }, KIND = { brick: 1, pbrick: 2, conc: 3, flat: 2, panel: 3, glass: 3, siding: 3, corr: 4 };
    dev.scope.resolve('gd_noise').setValue(Ground.tex.noise);
    dev.scope.resolve('lt_night').setValue(0);
    for (const k in mats) {
      const m = mats[k], f = /^f_(\w+?)_/.exec(k), kind = f ? KIND[f[1]] || 3 : { ground: 5, groundb: 5, hero: 6, plain: 0, bars: 0, fine: 0, detail: 0, two: 0, cloth: 0, iron: 0, text2glass: 7 }[k]; if (kind === undefined || !m) continue; const c = m.shaderChunks.glsl, K = kind === 5 ? k === 'groundb' ? 1 : 2 : kind, glazed = k === 'plain' || k === 'text2glass' || kind !== 6 && /ycMask/.test(c.get('diffusePS') || ''), pane = f && glazed && !/_blank$/.test(k), BAY = { punched: 3, grid: 4.4, ribbon: 6, curtain: 3.4, bay: 3.6, arched: 3.4 }, all = f && glazed ? 'walls' : 0, rough = /^f_p?brick|^groundb$/.test(k) ? 'brick' : /^f_conc/.test(k) ? 'conc' : /^f_corr/.test(k) ? 'corr' : /^f_flat|^ground$/.test(k) ? 'flat' : /^f_siding/.test(k) ? 'board' : /^f_panel|^hero$/.test(k) ? 'thin' : '';
      const was = c.get('diffusePS') || src.get('diffusePS'); c.set('diffusePS', '\n#define LT_WEATHER\n' + Light.MAP + Light.DECL + '\nvoid weather();\n' + end(was, '\n  weather();') + WEATHER(all || K, glazed, pane || all, rough)); if (k === 'text2glass') c.set('opacityPS', 'uniform float material_opacity;\nfloat ltShare;\nvoid getOpacity() { float c = abs(dot(normalize(vNormalW), normalize(vPositionW - view_position))), f = 1.0 - c; ltShare = 0.08 + 0.92 * f * f * f * f * f; dAlpha = min(1.0, 0.10 + ltShare); }'); if (glazed) { c.set('metalnessPS', end(c.get('metalnessPS') || src.get('metalnessPS'), ' dMetalness *= 1.0 - ltPane; ')); c.set('glossPS', end(c.get('glossPS') || src.get('glossPS'), '\n  dGlossiness = mix(dGlossiness, 0.95, ltPane);')); c.set('emissivePS', 'void getEmission() { dEmission = ltGlow; }'); } c.set('glossPS', end(c.get('glossPS') || src.get('glossPS'), '\n  dGlossiness *= ltRough;'));
      if (f && !glazed) throw new Error('light.js: a front without windows in its picture: ' + k);
      if (all) { m.setParameter('lt_K', [K, ROUGH.indexOf(rough), pane ? 1 : 0, /^f_(flat|conc)_blank$/.test(k) ? 1 : 0]); if (rough !== 'brick') m.setParameter('lt_B', [1, 192]); if (!pane) { m.setParameter('lt_S', [4, 3.6]); m.setParameter('lt_O', [0, 0, 1, 1]); m.setParameter('lt_N', [1, 1, 0, .1]); } }
      if (rough === 'brick') m.setParameter('lt_B', k === 'groundb' ? [75, 56] : [Math.round((BAY[k.split('_')[2]] || 5) / .212) * 4, 192]);
      // the engine works out the normal after the colour and would forget what weather() found: the lean of the surface is added there
      if (K === 0 && glazed) { // the corner colour once more, see resolve.js
        const has = t => `#ifdef VARYING_VVERTEXCOLOR\n${t}\n#endif\n`, add = (n, t) => c.set(n, (c.get(n) || '') + '\n' + has(t));
        add('litUserDeclarationVS', 'centroid varying vec4 vSafe; varying vec3 vNear;'); add('litUserDeclarationPS', 'centroid varying vec4 vSafe; varying vec3 vNear;'); add('litUserMainEndVS', 'vSafe = vVertexColor; vNear = vPositionW - view_position;');
      }
      if (rough || K === 0 || all) c.set('normalMapPS', end(c.get('normalMapPS') || src.get('normalMapPS'), `\n  ${all ? 'if (lt_K.y > 0.5) ' : ''}dNormalW = normalize(dNormalW + ltBump);`));
      if (pane) { const [O, N] = PANES[k.slice(2)] || PANES.flat_punched; m.setParameter('lt_S', [BAY[k.split('_')[2]] || 4, 3.6]); m.setParameter('lt_O', [O[0], 3.6 - O[1] - O[3], O[2], O[3]]); m.setParameter('lt_N', N); }
      if (pane || all) c.set('normalMapPS', end(c.get('normalMapPS') || src.get('normalMapPS'), `\n  ${all ? 'if (lt_K.z > 0.5) ' : ''}dNormalW = normalize(dNormalW + vec3(ltTilt.x * dVertexNormalW.z, ltTilt.y, -ltTilt.x * dVertexNormalW.x));`));
      m.shaderChunksVersion = '2.24'; m.update();
    }
  };
}
