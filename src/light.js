// Light: the light that reaches every spot of the city from the sky and from sunlit walls and streets, worked out beforehand by scripts/light, and the
// marks that weather and years leave on walls.
//
//   Light.build(app)      generator, run by main.js beside the city, or else by sky.js: unpacks light.json into two pictures on the graphics chip
//   Light.tint(x, z)      0..1, how red the light is that comes back to the ground: 1/2 = as sunlight, less = bluer (sky.js keeps it in its city map)
//   Light.open(x, z)      light from sky and walls on the ground at a place, 1 = the whole sky
//   Light.DECL            shader code: vec3 cityLight(place, normal) for walls and ground, cityFree(...) for whatever moves (a material with LT_FREE), cityCrown(...) for leaves; needs skyCity() from sky.js
//   Light.surfaces(mats)  weather for the city's materials
//
// lt_g: the ground, 0.64 m a point. lt_w: walls and open air, 2 m, in eight layers that lie closer together near the street. Both hold two numbers as
// square roots: the share of the sky that is seen, and the light thrown back. lt_p: probes, 3 m, four pictures of four numbers: 0 the sky at a person's height, mean and direction;
// 1 returned light, the same; 2 its colour on walls and in the air; 3 at the height of tree crowns, with no tree there: sky from above and from the side, returned light from the side and from below. src/light.json: {sizes, d: planes in base64}, written by
// scripts/light/bake.py; the build packs it once more, tighter and quicker to unpack (scripts/pack.mjs).
const Light = {}; window.Light = Light;
{
  const file = Load.light.then(o => { if (!o) { console.warn('the baked light did not load'); return; } const n = new Uint32Array(o, 0, 1)[0], d = Light.data = JSON.parse(new TextDecoder().decode(new Uint8Array(o, 4, n))); let at = 4 + (n + 3 & ~3); for (const [k, l] of [['G', d.gw * d.gh * 2], ['W', d.ww * d.wh * d.wl * 2], ['T', d.tw * d.th], ['Q', d.pw * d.ph * d.by.length]]) { d[k] = new Uint8Array(o.slice(at, at + l)); at += l; } Light.here = true; }); // without it the world is lit the plain way
  let built = false; Light.build = function* (app) {
    if (built) return; built = true; if (!Light.here) yield file; // main.js begins this beside the city; sky.js, which needs it, finds it done
    const dev = app.graphicsDevice, set = (n, v) => dev.scope.resolve(n).setValue(v), D = Light.data, t0 = performance.now(), E = pc.ADDRESS_CLAMP_TO_EDGE; let d = D, G, W; Light.data = null; if (!d) { console.warn('no baked light'); d = { x0: 0, z0: 0, gs: 4, gw: 4, gh: 4, ws: 4, ww: 4, wh: 4, wl: 8, ps: 4, pw: 4, ph: 4 }; }
    G = d.G || new Uint8Array(d.gw * d.gh * 2); W = d.W || new Uint8Array(d.ww * d.wh * d.wl * 2); const T = d.T, Q = d.Q || new Uint8Array(256).map((_, i) => i < 64 ? [155, 128, 230, 128][i & 3] : i < 128 ? [70, 128, 128, 128][i & 3] : i < 192 ? [142, 170, 142, 170][i & 3] : [220, 155, 70, 70][i & 3]); if (!D) for (const A of [G, W]) for (let i = 0; i < A.length; i += 2) { A[i] = A === G ? 200 : 155; A[i + 1] = 70; } yield;
    { const q = 8, w = Math.ceil(d.gw / q), h = Math.ceil(d.gh / q), A = new Uint8Array(w * h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const k = (Math.min(d.gh - 1, j * q + 4) * d.gw + Math.min(d.gw - 1, i * q + 4)) * 2; A[j * w + i] = Math.min(255, (1.3 * (G[k] / 255) ** 2 + 2.6 * .45 * (G[k + 1] / 255) ** 2) * 160); }
      Light.open = (x, z) => { const i = Math.floor((x - d.x0) / d.gs / q), j = Math.floor((z - d.z0) / d.gs / q); return i < 0 || j < 0 || i >= w || j >= h ? 1 : A[j * w + i] / 160; }; } // light from sky and walls on the ground there, 1 = the whole sky: for the exposure
    const o = { format: pc.PIXELFORMAT_RG8, mipmaps: false, minFilter: pc.FILTER_LINEAR, magFilter: pc.FILTER_LINEAR, addressU: E, addressV: E }; yield;
    set('lt_g', Tex.sent(new pc.Texture(dev, { ...o, name: 'light ground', width: d.gw, height: d.gh, levels: [G] }))); yield; set('lt_w', Tex.sent(new pc.Texture(dev, { ...o, name: 'light walls', width: d.ww, height: d.wh, depth: d.wl, volume: true, addressW: E, levels: [W] }))); { const n = d.pw * d.ph * 4; set('lt_p', Tex.sent(new pc.Texture(dev, { ...o, format: pc.PIXELFORMAT_RGBA8, name: 'light probes', width: d.pw, height: d.ph, arrayLength: 4, levels: [[0, 1, 2, 3].map(i => Q.subarray(i * n, i * n + n))] }))); set('lt_pr', [d.x0, d.z0, 1 / (d.pw * d.ps), 1 / (d.ph * d.ps)]); }
    set('lt_gr', [d.x0, d.z0, 1 / (d.gw * d.gs), 1 / (d.gh * d.gs)]); set('lt_wr', [d.x0, d.z0, 1 / (d.ww * d.ws), 1 / (d.wh * d.ws)]);
    { const w = d.ww * d.ws / (d.tw || 1), h = d.wh * d.ws / (d.th || 1); Light.tint = D ? (x, z) => { const u = Math.max(0, Math.min(d.tw - 1.001, (x - d.x0) / w - .5)), v = Math.max(0, Math.min(d.th - 1.001, (z - d.z0) / h - .5)), i = u | 0, j = v | 0, a = u - i, b = v - j, q = j * d.tw + i; return ((T[q] * (1 - a) + T[q + 1] * a) * (1 - b) + (T[q + d.tw] * (1 - a) + T[q + d.tw + 1] * a) * b) / 63; } : () => .5; }
    Light.ms = Math.round(performance.now() - t0);
  };

  // e.x = share of sky, e.y = returned light, both for a surface at p that looks along n; c = the city map there (a = height of the ground, b = tint)
  Light.DECL = `
    #ifndef LT_DECL
    #define LT_DECL
      uniform sampler2D lt_g; uniform highp sampler3D lt_w; uniform mediump sampler2DArray lt_p; uniform vec4 lt_gr; uniform vec4 lt_wr; uniform vec4 lt_pr; uniform vec3 lt_sky; uniform vec3 lt_sun; float ltPane = 0.0; float ltOpen = 1.0; vec3 ltBack = vec3(0.0); vec4 ltC = vec4(0.0);
      vec4 ltProbe(vec2 p, float k) { return textureLod(lt_p, vec3((p - lt_pr.xy) * lt_pr.zw, k), 0.0); }
      vec3 ltHue(vec2 c) { c *= vec2(1.8, 1.5); vec2 k = c * c; return vec3(mix(1.0, k.x, k.x > 1.0 ? 0.38 : 0.85), 1.0, min(1.0, mix(1.0, k.y, 0.85))); } // colour of returned light against the sun's, green = 1: scripts/light/bake.py
      vec2 ltAt(vec3 p, vec3 n, float h) {
        vec2 g = vec2(0.0), w = vec2(0.0); if (abs(n.y) > 0.1) g = textureLod(lt_g, (p.xz - lt_gr.xy) * lt_gr.zw, 0.0).rg; if (n.y < 0.996) w = textureLod(lt_w, vec3((p.xz + n.xz * 1.1 - lt_wr.xy) * lt_wr.zw, (1.7 * log2(1.0 + max(h, 0.0) / 1.5) + 0.5) * 0.125), 0.0).rg; /* efficiency: upright walls do without the ground's picture, level ground without the walls': either counts for less than a hundredth there */ g = mix(g, g * g, 0.75) * vec2(1.18, 0.39); w = mix(w, w * w, 0.75) * vec2(1.126, 0.39); // open places as baked, 1 = the whole sky over level ground; the darker a place, the more it is lifted, as a phone does with the shade
        vec2 u = mix(g, vec2(max(g.x, 1.0), g.y * 0.6), smoothstep(0.8, 16.0, h)), d = vec2(w.x * 0.22, w.y * 0.8 + g.y * 0.3); if (n.y < -0.7) { vec4 b = ltProbe(p.xz, 1.0); d.y = mix(b.x, b.x * b.x, 0.75) * 0.39 * max(0.1, 2.25 - 2.5 * b.z); } /* undersides of awnings, balconies, bridges: what the street below them sends up */ return mix(w, n.y > 0.0 ? u : d, n.y * n.y);
      }
      float skyOpen(vec3 p, vec3 n) { vec2 e = ltAt(p, n, p.y - skyCity(p, n).a - 0.15); return min(1.25, (e.x + 0.8 * e.y) * mix(1.9, 1.05, max(0.0, n.y))); }
      vec3 cityLightAt(vec3 p, vec3 n) { // ltC, the city map at this spot, has been read
        vec4 c = ltC; float h = p.y - c.a - 0.15; vec2 e = ltAt(p, n, h); e *= 1.0 - 0.45 * (1.0 - abs(n.y)) * exp(-6.0 * max(h, 0.0)); // the last hand's breadth above the pavement
        ltOpen = mix(0.22, 1.0, min(1.0, e.x * mix(1.9, 1.05, max(0.0, n.y)))); vec3 k = vec3(exp2(c.b * 1.6 - 0.8), 1.0, exp2(1.2 - c.b * 2.4)); if (n.y < 0.996) k = mix(ltHue(ltProbe(p.xz + n.xz * 1.5, 2.0).rg), k, max(n.y, 0.0)); vec3 b = lt_sun * e.y * k; ltBack = b * 1.25 * (1.0 - ltOpen); ltOpen *= 1.0 - ltPane; ltBack *= 1.0 - ltPane; /* a window pane brings its own mirror image, see ltWindow */ return lt_sky * e.x + b; // ltBack: what a pane sees instead of the sky, the walls across the street
      }
      // whatever moves or stands free: light from all sides at that place, so that the side turned to a sunlit wall or away from the sky tells
      vec3 cityFree(vec3 p, vec3 n) {
        vec4 a = ltProbe(p.xz, 0.0), b = ltProbe(p.xz, 1.0); vec2 e = vec2(mix(a.x, a.x * a.x, 0.75) * 1.126, mix(b.x, b.x * b.x, 0.75) * 0.39); float s = dot(a.yzw - 0.5, n) * 2.5, t = dot(b.yzw - 0.5, n) * 2.5; e *= max(vec2(0.06), 1.0 + vec2(s, t));
        ltOpen = mix(0.22, 1.0, min(1.0, e.x * mix(1.9, 1.05, max(0.0, n.y)))); vec3 l = lt_sun * e.y * ltHue(ltProbe(p.xz, 2.0).ba); ltBack = l * 1.25 * (1.0 - ltOpen); return lt_sky * e.x + l;
      }
      // the same for leaves, by the vertex: light of the open place at the height of a crown, no tree counted
      vec3 cityCrown(vec3 p, vec3 n) { vec4 d = ltProbe(p.xz, 3.0); d = mix(d, d * d, 0.75) * vec4(1.18, 1.126, 0.39, 0.39); float u = max(n.y, 0.0), v = max(-n.y, 0.0); return lt_sky * mix(d.y, d.x, u) * (1.0 - 0.9 * v) + lt_sun * mix(mix(d.z, d.w, v), d.z * 0.6, u) * ltHue(ltProbe(p.xz, 2.0).ba); }
      vec3 cityLight(vec3 p, vec3 n) { ltC = skyCity(p, n); return cityLightAt(p, n); }
    #endif`;

  // ---------- weather. Runs at the end of getAlbedo, so it can be added to any material
  // A window: the room behind it, worked out as a box from the direction one looks in, and in front the street it mirrors: the houses opposite, with the sky over
  // their roofs. No picture is read for it, and small things fade to their average before they could shimmer. x: place in the room, S: its width and height, in metres
  const WINDOW = `
    uniform vec3 lt_hor;
    uniform vec3 lt_zen;
    vec3 ltRoom(vec2 x, vec2 S, vec3 w, vec2 id, float px) {
      float r = ltHash(id + 11.0), r2 = fract(r * 57.3), r3 = fract(r * 191.7), D = 3.6 + 3.2 * r3, on = step(0.66, r), far = smoothstep(0.05, 0.25, px); w = vec3(abs(w.x) < 0.001 ? 0.001 : w.x, abs(w.y) < 0.001 ? 0.001 : w.y, max(w.z, 0.02));
      vec2 e = (step(0.0, w.xy) * S - x) / w.xy; float tz = D / w.z, t = min(min(e.x, e.y), tz); vec3 q = vec3(x, 0.0) + w * t, lamp = mix(vec3(1.0, 0.95, 0.86), vec3(1.0, 0.80, 0.55), step(0.80, r2));
      vec3 c = mix(vec3(0.62, 0.61, 0.58), r3 < 0.4 ? vec3(0.42, 0.30, 0.22) : r3 < 0.7 ? vec3(0.20, 0.30, 0.34) : vec3(0.50, 0.42, 0.30), step(0.70, r2)); vec3 light = on * lamp * 0.34 + vec3(0.40, 0.44, 0.48) * exp(-0.55 * q.z);
      if (tz <= min(e.x, e.y)) { float k = abs(fract(q.x / S.x * 2.0 + r) - 0.5); c *= mix(1.0, mix(0.35, 1.25, step(0.5, r3)), step(k, 0.17) * step(abs(q.y - 1.55), 0.42) * (1.0 - far)); } // a door, a picture or a shelf on the far wall
      else if (e.x < e.y) c *= 0.78;
      else if (w.y > 0.0) { float a = abs(fract(q.z / 1.7 + 0.3) - 0.5) * 1.7, b = 0.03 + 0.4 * px; c = vec3(0.55); light += on * lamp * 3.2 * mix((1.0 - smoothstep(b, b * 2.0, a)) * step(0.1, abs(fract(q.x / 2.6) - 0.08)), 0.06, far); } // rows of light under the ceiling
      else c = mix(vec3(0.10, 0.10, 0.11), vec3(0.24, 0.17, 0.11), step(0.6, r2));
      c *= light; float zf = 0.7 + 1.5 * r2, f = zf / w.z; // desks and what stands on them
      if (f < t) { vec2 g = x + w.xy * f; float n = floor(g.x / 0.72), h = ltHash(vec2(n, id.x + id.y * 3.0)), a = abs(fract(g.x / 0.72) - 0.5) * 0.72, top = 0.74, m = h > 0.72 ? (1.0 - smoothstep(-px, px + 0.004, a - 0.17 - 0.05 * sin(g.y * 9.0))) * 0.62 : h > 0.30 ? (1.0 - smoothstep(-px, px + 0.004, a - 0.27)) * step(0.10, g.y - 0.74) * 0.50 : 0.0; float s = 1.0 - smoothstep(-px, px + 0.001, g.y - top - m); vec3 k = g.y < top ? vec3(0.16, 0.14, 0.12) : h > 0.86 ? vec3(0.07, 0.12, 0.05) : h > 0.72 ? vec3(0.16, 0.10, 0.09) : vec3(0.03, 0.033, 0.04); c = mix(c, k * (on * 0.35 + 0.5 * exp(-0.55 * zf)), s * mix(1.0, 0.6, far)); }
      return c * 0.26; // by day a room has a twentieth of the street's light, or less
    }
    // The other side of the street: houses 13 m wide, each with its own windows, storeys and colour, a cornice against the sky, shops at the bottom, parked cars and here and there a tree in front
    vec3 ltMirror(vec3 p, float h, float u, vec3 r, vec3 n, float px) {
      vec2 t = vec2(n.z, -n.x); float s = min(21.0 / max(dot(r, n), 0.04), 130.0), a = u + dot(r.xz, t) * s, y = h + r.y * s, id = floor(a / 13.0) + floor(dot(p.xz, n.xz) / 40.0) * 7.0, k = ltHash(vec2(id, 3.0)), k2 = fract(k * 57.31), k3 = fract(k * 311.7), top = 7.0 + 11.0 * k, fp = px * (1.0 + s / max(length(p - view_position), 0.5)), soft = 0.05 + fp * 1.3; // fp: what one pixel covers on the houses over there
      vec3 sky = mix(lt_hor, lt_zen, sqrt(clamp(r.y, 0.0, 1.0))); float over = smoothstep(-soft, soft, y - top), away = smoothstep(0.35, 1.2, fp); if (over > 0.999) return sky;
      float shop = step(y, 4.2), sun = max(0.0, -dot(n, sky_L)) * smoothstep(top * 0.15, top * 0.5, y); vec2 bay = shop > 0.5 ? vec2(13.0 / 3.0, 4.2) : vec2(13.0 / floor(mix(3.0, 6.0, k2)), (top - 5.0) / max(1.0, floor((top - 5.0) / 3.5))), q = vec2(a, y - 4.2 * (1.0 - shop)) / bay, c = floor(q), f = fract(q) - 0.5, w = shop > 0.5 ? vec2(0.42, 0.33) : vec2(mix(0.22, 0.40, k3), mix(0.27, 0.34, k2)); if (y > top - 0.8) w = vec2(-1.0);
      vec2 e = vec2(0.012 + fp * 0.33), l = 1.0 - smoothstep(-e, e, abs(f) - w); float in_ = l.x * l.y, glass = mix(in_, y > top - 0.8 ? 0.0 : 0.42, away), one = ltHash(c + id * 3.7);
      vec3 wall = (k < 0.30 ? vec3(0.27, 0.13, 0.09) : k < 0.48 ? vec3(0.20, 0.21, 0.23) : k < 0.72 ? vec3(0.50, 0.46, 0.38) : vec3(0.56, 0.55, 0.52)) * (0.86 + 0.28 * k3); wall *= 1.0 - (1.0 - away) * 0.16 * step(0.45, k2) * smoothstep(0.42, 0.49, abs(f.y)); // a band at every floor
      wall = mix(wall, wall * 1.35 + 0.04, smoothstep(0.62 + soft, 0.62 - soft, top - y)); wall *= 1.0 - 0.45 * smoothstep(0.30, 0.0, abs(top - 0.80 - y)); wall *= lt_sky * 0.42 + lt_sun * sun;
      vec3 pane = mix(lt_hor * 0.07, lt_hor * 0.42, smoothstep(0.25, 1.0, one * 0.7 + 0.45 * y / top)) * (0.72 + 0.5 * (f.y + 0.5)); if (one > 0.72 && shop < 0.5) pane = mix(pane, vec3(0.42, 0.40, 0.35) * lt_sky, step(0.5 - fract(one * 23.0) * 0.6, f.y + 0.1)); if (shop > 0.5) pane = lt_hor * 0.05 + vec3(0.30, 0.19, 0.09) * step(0.5, fract(one * 7.0)) * (0.6 + 0.4 * f.y); // blinds; shops with their lamps on
      { vec2 b = abs(fract((f / w + 1.0) * 0.5 * vec2(2.0, shop > 0.5 ? 1.0 : 2.0)) - 0.5); float bar = smoothstep(0.44 - fp * 0.5, 0.48, max(b.x, b.y)); pane = mix(pane, wall * 0.55, bar * (1.0 - away) * 0.8); pane *= 1.0 - 0.5 * (1.0 - away) * smoothstep(w.y - 0.07, w.y, f.y); }
      vec3 o = mix(wall, pane, glass);
      if (y < 9.0) { float m = floor(a / 9.7), z = ltHash(vec2(m, 11.0)), d = 1.0 - away * 0.6; vec2 g = vec2(a - (m + 0.5) * 9.7 - (z - 0.5) * 3.0, y - 5.4); float rag = sin(a * 7.0 + y * 3.0) * 0.18 + sin(a * 3.1 - y * 6.3) * 0.22, tree = step(0.52, z) * max(smoothstep(0.12 + soft, -0.12 - soft, length(g * vec2(1.0, 0.86)) - 2.1 + rag), smoothstep(soft, -soft, abs(g.x) - 0.11) * step(g.y, 0.0)); o = mix(o, vec3(0.030, 0.052, 0.018) * (lt_sky + lt_sun * sun * 1.2) * (1.0 + 0.5 * rag + 0.18 * g.y), tree * d);
        if (y < 1.7) { m = floor(a / 5.9); z = ltHash(vec2(m, 23.0)); g = vec2(a - (m + 0.5) * 5.9, y); float roof = 1.46 - 0.16 * g.x * g.x * g.x * g.x * 0.35 - smoothstep(0.9, 2.2, abs(g.x)) * 0.55, car = step(0.25, z) * smoothstep(soft, -soft, abs(g.x) - 2.25) * smoothstep(soft, -soft, g.y - roof), side = smoothstep(soft, -soft, g.y - 0.86); o = mix(o, mix(vec3(0.03), (z < 0.6 ? vec3(0.60) : z < 0.8 ? vec3(0.045) : vec3(0.10, 0.14, 0.22)) * lt_sky * 0.7, side) * (g.y < 0.34 ? 0.15 : 1.0), car); if (y < 0.12) o = mix(o, vec3(0.10) * lt_sky, smoothstep(0.12, -0.1, y)); } }
      return mix(o, sky, over);
    }
    vec3 ltWindow(vec3 p, vec3 n, float u, float h, vec2 x, vec2 S, vec2 id, vec2 tilt, float f0, float clear, float px) { // clear: share of the pane with nothing hung behind it
      vec3 v = normalize(p - view_position); vec2 t = vec2(n.z, -n.x); vec3 m = normalize(n + vec3(t.x * tilt.x, tilt.y, t.y * tilt.x)); float c = max(-dot(v, m), 0.0), F = 1.0 - c; F = f0 + (1.0 - f0) * F * F * F * F * F;
      return clear * (1.0 - F) * 0.8 * ltRoom(x, S, vec3(dot(v.xz, t), v.y, -dot(v, n)), id, px) + F * ltMirror(p, h, u, reflect(v, m), n, px);
    }`;
  // panes without a grid of their own: rooms 4.6 m wide, a high ground floor, then a storey every 3.5 m
  const FREE = f0 => `
    void ltFree(vec3 p, vec3 n, float h, float glass, float clear) {
      float ut = dot(p.xz, vec2(n.z, -n.x)), px = max(length(dFdx(p)), length(dFdy(p))), fh = h < 4.3 ? 4.3 : 3.5, y = h < 4.3 ? h : mod(h - 4.3, 3.5); vec2 id = vec2(floor(ut / 4.6), floor((h - 0.8) / 3.5)) + floor(n.xz * 7.0) * 17.0, k = vec2(floor(ut / 1.15), floor(p.y / 1.3));
      ltTilt = (vec2(ltHash(k), ltHash(k + 5.0)) - 0.5) * 0.009 * (1.0 - smoothstep(0.1, 0.4, px)); ltGlow = glass * ltWindow(p, n, ut, h, vec2(fract(ut / 4.6) * 4.6, max(y, 0.02)), vec2(4.6, fh), id, ltTilt, ${f0}, clear, px); ltPane = glass;
    }`;
  // What a wall is like from close by, and only from there: worked out from the place, so nothing repeats, and gone before a pixel is as large as what it would show.
  // brick: every brick its own colour and its own lean, rounded edges, mortar set back. Counts the bricks of the picture underneath (textures.js, wallPixels), so both agree.
  // plaster and concrete: uneven from the trowel or the boards. One look at the noise picture, within some 35 m
  const RELIEF = {
    // boards, sheets, mouldings of the shared picture: only never quite plane
    thin: `if (side > 0.5) { vec2 tilt = (a.gb - 0.5) * vec2(0.08, 0.07); LT_LEAN(tilt) }`,
    // every brick its own colour and its own lean, rounded edges, mortar set back and of its own colour. Counts the bricks of the picture underneath, so both agree
    brick: `if (side > 0.5 && !own) {
          float px = length(fwidth(q)), near = 1.0 - smoothstep(0.008, 0.028, px), tone = 1.0 - smoothstep(0.014, 0.052, px);
          vec2 tilt = (a.rg - 0.5) * 0.07;
          float row = (1.0 - vUv0.y) * lt_B.y, c = floor(row), hd = step(abs(mod(c, 6.0) - 2.0), 0.5), bx = vUv0.x * lt_B.x * (1.0 + hd) + mod(c, 2.0) * 0.5;
          vec2 id = vec2(floor(bx) + hd * 900.0, c + age * 61.0), f = vec2(bx - floor(bx), row - c);
          // a piece that was laid anew, toothed into the old work brick by brick
          vec2 far_ = vec2(floor(floor(bx) / (1.0 + hd)) / 13.0 + ltHash(vec2(c, 5.0)) * 0.12, c / 27.0); float mend = step(0.86, ltHash(floor(far_) + floor(age * 97.0)));
          if (tone > 0.0) {
            float k = ltHash(id), k2 = ltHash(id + 7.0), len = 0.208 / (1.0 + hd), wob = (k - 0.5) * 0.003;
            float jx = (f.x < 0.5 ? f.x * len - 0.010 : (1.0 - f.x) * len) + wob, jy = (f.y < 0.37 ? f.y * 0.075 : 0.0555 - f.y * 0.075) + (k2 - 0.5) * 0.004;
            float soft = 0.0035 + px * 0.6, face = smoothstep(-soft, soft, min(jx, jy)); // how far inside the brick, in metres
            #if LT_KIND == 1
              vec3 burnt = k < 0.12 ? vec3(0.42, 0.44, 0.52) : k > 0.92 ? vec3(1.14, 1.26, 1.24) : mix(vec3(0.66, 0.60, 0.60), vec3(1.16, 1.12, 1.04), k2);
              burnt = mix(burnt, vec3(1.10, 1.02, 0.94) * (0.93 + 0.14 * k2), mend * 0.8);
              wall *= mix(vec3(1.0), burnt, max(face, 1.0 - near) * tone);
              vec3 lime = mix(vec3(0.105, 0.090, 0.075), vec3(0.20, 0.184, 0.157), max(mend, smoothstep(0.45, 0.62, a.b * 0.5 + a.g * 0.5))); // pointed at different times
              wall = mix(wall, lime * (0.85 + 0.3 * s.b), (1.0 - face) * near * 0.65);
            #else
              { float t = max(wall.r, max(wall.g, wall.b)), bare = smoothstep(0.22, 0.42, (t - min(wall.r, min(wall.g, wall.b))) / max(t, 0.01)) * step(wall.b, wall.g); wall *= 1.0 + tone * mix((k2 - 0.5) * 0.15, (k2 - 0.5) * 0.42 - 0.25 * step(k, 0.10), bare); wall = mix(wall, vec3(0.15, 0.135, 0.112), 0.6 * bare * (1.0 - face) * near); } // buff brick is not painted: its bricks differ
            #endif
            m *= 1.0 - near * (1.0 - face) * (f.y > 0.70 ? 0.08 : 0.30); // under every brick a line of shade
            float e = 0.011;
            tilt += near * (vec2(jx < e ? (f.x < 0.5 ? -1.0 : 1.0) * (1.0 - max(jx, 0.0) / e) : 0.0, jy < e ? (f.y < 0.37 ? 1.0 : -1.0) * (1.0 - max(jy, 0.0) / e) : 0.0) * 0.55 * (LT_KIND == 1 ? 1.0 : 0.28) * smoothstep(-0.004, 0.0, min(jx, jy)) + (vec2(k, k2) - 0.5) * (LT_KIND == 1 ? 0.13 : 0.06));
          }
          LT_LEAN(tilt)
        }`,
    // plaster: sand in the finish, the arcs of the trowel, and a wall that was never quite plane. Some houses smooth, some lumpy
    flat: `if (side > 0.5) {
          float px = length(fwidth(q)), near = 1.0 - smoothstep(0.006, 0.022, px), lump = mix(0.12, 0.60, smoothstep(0.40, 0.95, fract(age * 7.3)));
          vec2 tilt = (a.gb - 0.5) * vec2(0.10, 0.09);
          if (px < 0.06) {
            vec4 e = textureLod(gd_noise, q * vec2(0.53, 0.61) + n.xz * 0.21, max(0.0, log2(px * 145.0))), g = textureLod(gd_noise, q * vec2(3.1, 3.3), max(0.0, log2(px * 800.0)));
            tilt += (e.rg - 0.5) * lump * (1.0 - smoothstep(0.03, 0.06, px)) + (vec2(g.b, g.a) - 0.5) * 0.30 * near;
            m *= 1.0 + ((g.b - 0.5) * 0.18 + (g.a - 0.5) * 0.12) * near + (e.b - 0.5) * 0.20 * (1.0 - smoothstep(0.02, 0.06, px));
            LT_FLAKE
          }
          LT_LEAN(tilt)
        }`,
    // concrete poured against boards: each board a little prouder, darker, rougher than the next, its grain along it. The boards are those of the picture, 15 cm
    conc: `if (side > 0.5) {
          float px = length(fwidth(q)), near = 1.0 - smoothstep(0.006, 0.022, px), mid = 1.0 - smoothstep(0.012, 0.045, px);
          vec2 tilt = (a.gb - 0.5) * vec2(0.09, 0.08);
          if (px < 0.06) {
            float b = (1.0 - vUv0.y) * 96.0, id = floor(b), f = b - id, k = ltHash(vec2(id, floor(u / 3.7 + ltHash(vec2(id, 2.0)) * 5.0) + age * 31.0));
            vec4 e = textureLod(gd_noise, q * vec2(0.45, 0.61) + n.xz * 0.21, max(0.0, log2(px * 145.0))), g = textureLod(gd_noise, vec2(q.x * 0.55 + k * 7.0, q.y * 4.1), max(0.0, log2(px * 500.0)));
            m *= 1.0 + (k - 0.5) * 0.055 * mid + ((g.r - 0.5) * 0.10 + (g.a - 0.5) * 0.14) * near + (e.b - 0.5) * 0.18 * mid;
            m *= 1.0 - 0.45 * near * smoothstep(0.80, 0.86, g.b) * step(0.5, a.b); // pores where the air could not get out
            tilt += (e.rg - 0.5) * 0.34 * mid + vec2(g.a - 0.5, g.b - 0.5) * 0.18 * near;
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
  const LEAN = `
    #define LT_LEAN(t) { float graze = dot(n, sky_L); t *= graze > 0.0 ? min(1.0, 0.22 + 1.3 * graze) : 1.0; } /* light that only just touches a wall would make mountains of its lumps */ ltBump = vec3(n.z * t.x, t.y, -n.x * t.x); m *= clamp(1.0 + (dot(n, sky_L) > 0.0 ? 1.0 : 1.7) * (t.y + 0.35 * t.x), 0.6, 1.4); /* in the shade it is the sky that shows the lumps: what leans up sees more of it */
    #define LT_FLAKE { float d = e.b * 0.62 + g.b * 0.38 + 0.10 * a.r - (0.98 - 0.26 * smoothstep(0.62, 1.0, old) - 0.16 * exp(-1.6 * max(h, 0.0)) * old), off = smoothstep(0.0, 0.012 + px, d) * side; wall = mix(wall, LT_UNDER * (0.8 + 0.4 * g.r), off * 0.85); m *= 1.0 - 0.25 * smoothstep(-0.02, 0.0, d) * (1.0 - smoothstep(0.0, 0.03, d)) * near; }`;
  const LT_ROUGH = kind => kind && kind !== 7 && window.Lived ? Lived.DECL : ''; // how rough the place is: lived.js
  const WEATHER = (kind, glazed, pane, bay, blank, rough) => `${pane ? '\n    uniform vec2 lt_S; // width and height of a window bay in metres, the same program for all of them' : ''}${rough === 'brick' ? '\n    uniform vec2 lt_B; // bricks along and courses up in one picture' : ''}
    #define LT_KIND ${kind}
    #ifndef LT_NOISE
    #define LT_NOISE
      uniform sampler2D gd_noise;
    #endif
    ${LT_ROUGH(kind)}
    float ltRough = 1.0; vec3 ltBump = vec3(0.0); vec3 ltGlow = vec3(0.0); vec2 ltTilt = vec2(0.0);
    float ltHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    ${glazed ? WINDOW + FREE('0.12') : ''}${rough ? LEAN : ''}
    #define LT_UNDER ${rough === 'brick' ? 'vec3(0.20, 0.085, 0.06)' : 'vec3(0.30, 0.28, 0.245)'} // what shows where paint is gone
    void weather() {
      vec3 p = vPositionW, n = dVertexNormalW; ltC = skyCity(p, n); float h = p.y - ltC.a - 0.15, side = 1.0 - smoothstep(0.5, 0.8, abs(n.y)), glass = 0.0; float u = abs(n.x) > abs(n.z) ? p.z * sign(n.x) : -p.x * sign(n.z); vec2 q = side > 0.5 ? vec2(u, p.y) : p.xz;
      #if LT_KIND == 7
        { float ut = dot(p.xz, vec2(n.z, -n.x)), px = max(length(dFdx(p)), length(dFdy(p))); vec2 k = floor(vec2(ut / 1.75, 1.0)); ltTilt = (vec2(ltHash(k), ltHash(k + 5.0)) - 0.5) * 0.010; vec3 v = normalize(p - view_position), m = normalize(n + vec3(n.z * ltTilt.x, ltTilt.y, -n.x * ltTilt.x)); ltGlow = ltMirror(p, h, ut, reflect(v, m), n, px) * ltShare / dAlpha; ltPane = 1.0; dAlbedo = vec3(0.02); }
      #elif LT_KIND == 0
        vec4 a = texture2D(gd_noise, q * vec2(0.31, 0.12) + p.zx * 0.013); float m = 1.0 + (a.r - 0.5) * 0.36 + (a.b - 0.5) * 0.24, up = max(n.y, 0.0), top = max(dAlbedo.r, max(dAlbedo.g, dAlbedo.b)); vec2 t = (a.gb - 0.5) * 0.12 * side;
        dNormalW = normalize(dNormalW + vec3(n.z * t.x, t.y, -n.x * t.x)); m *= 1.0 + 1.1 * t.y; // no strip of wood or plaster is quite plane
        dAlbedo *= m * (1.0 - 0.18 * smoothstep(0.55, 0.95, top)); // the whitest paint out of doors sends back three quarters of the light
        dAlbedo = mix(dAlbedo, vec3(0.150, 0.137, 0.115) * (0.8 + 0.4 * a.b), side * 0.34 * (1.0 - smoothstep(0.0, 0.08 + 0.6 * a.g * a.g, h)) + 0.30 * up * a.g); ltRough = 0.75 + 0.5 * a.b; // splash at the foot, dust on whatever lies level
        ${glazed ? `if (vVertexColor.a < 0.8 && side > 0.5) { ltFree(p, n, h, 1.0, 1.0); dAlbedo = vec3(0.0); }` : ''}
      #else
        vec4 a = texture2D(gd_noise, q * vec2(0.037, 0.045) + n.xz * 0.37), s = texture2D(gd_noise, vec2(q.x * 0.29 + 0.11 * sin(q.x * 0.37 + n.x * 2.0) + 0.05 * sin(q.x * 0.83 + 1.7), q.y * 0.017 + 0.3)); vec3 wall = dAlbedo; // blotches of 20 cm to 7 m; runs of water, bent so that they never repeat
        float age = ltHash(vec2(floor(dot(p.xz, n.xz) * 0.2 + 0.0131) + 31.0, floor(n.z * 3.0 + 0.013) + 9.0)), lived = lvPlace(p.xz + n.xz * 2.0).r, old = LT_KIND == 1 || LT_KIND >= 4 ? 0.7 + 0.45 * lived : mix(0.25 + 0.75 * age * age, 1.0, 0.7 * lived * lived); // most painted fronts are kept clean, a few are not
        float m = 1.0 + (a.r - 0.5) * (0.24 + 0.34 * old) + (a.b - 0.5) * 0.18 + (s.b - 0.5) * 0.09 * side + (s.r - 0.5) * 0.22 * side * old, south = dot(n.xz, vec2(-0.705, 0.709)), led = vVertexColor.a * 25.5; m *= 1.0 - 0.15 * side * (1.0 - smoothstep(0.08, 0.80, led)); // led: how far below the parapet or a sill (Face.rect in buildings.js)
        { float l = dot(wall, vec3(0.30, 0.55, 0.15)); wall = mix(wall, vec3(l * 1.06 + 0.008), side * (0.05 + 0.16 * max(south, 0.0) * (0.6 + 0.8 * a.g) + 0.20 * smoothstep(0.45, 0.90, 1.0 - min(wall.r, min(wall.g, wall.b)) / max(0.01, max(wall.r, max(wall.g, wall.b)))))); } // forty years of sun take the colour out of paint and brick, most on the south side
        float soot = side * old * (0.50 * (1.0 - smoothstep(0.0, 0.12 + 2.8 * s.b * s.b, led)) * smoothstep(0.36, 0.72, s.r) + 0.24 * smoothstep(0.52, 0.80, s.b) * smoothstep(0.35, 0.65, a.g));
        float dust = side * ((0.22 + 0.34 * lived) * (1.0 - smoothstep(0.0, 0.10 + 0.75 * a.g * a.g + 0.45 * s.b * s.b, h)) + 0.20 * (1.0 - smoothstep(0.0, 0.05 + 0.10 * a.b, h))); // what rain splashes up from the pavement
        ${rough === 'brick' ? 'bool own = lt_B.y < 100.0 && min(vVertexColor.r, min(vVertexColor.g, vVertexColor.b)) > 0.9; // the doors and shutters of the ground floor picture stand untinted behind the wall: they are not made of brick' : ''}
        #if LT_KIND == 1
          if (!own) { wall = mix(vec3(dot(wall, vec3(0.30, 0.55, 0.15))), wall, 0.74); wall *= mix(vec3(1.10, 0.95, 0.88), vec3(0.90, 1.0, 1.06), smoothstep(0.3, 0.7, a.g)); wall = mix(wall, vec3(dot(wall, vec3(0.4))) + 0.10, 0.20 * smoothstep(0.66, 0.86, a.g) * smoothstep(0.40, 0.7, s.g)); } // salts bloom white on old brick
        #elif LT_KIND == 2
          float cid = ltHash(vec2(floor(u / 6.7), floor(p.y / 7.0) + 3.0)), cr = abs((fract(u / 6.7) - 0.3 - 0.4 * cid) * 6.7 + (a.g - 0.5) * 1.6 + (s.b - 0.5) * 0.10), cw = 0.004 + 0.8 * length(fwidth(q)); m *= 1.0 - 0.45 * (1.0 - smoothstep(cw * 0.6, cw * 1.4, cr)) * step(0.62, cid) * smoothstep(0.42, 0.5, a.r) * min(1.0, 0.009 / cw) * side; wall *= mix(vec3(1.03, 1.0, 0.95), vec3(0.98, 1.0, 1.03), a.r); // hair cracks
        #elif LT_KIND == 4
          wall = mix(wall, wall * vec3(1.05, 0.62, 0.40), 0.8 * smoothstep(0.62, 0.95, age) * smoothstep(0.55, 0.80, s.b * 0.6 + a.b * 0.5)); // rust
        #endif
        ${rough ? RELIEF[rough] : ''}
        ${blank ? `if (side > 0.5) { // a big bare wall is never one piece: joints, the marks of the formwork, and what was repainted last
          float px = length(fwidth(q)), st = ltHash(vec2(floor(dot(p.xz, n.xz) * 0.2 + 0.0131), floor(n.z * 3.0 + 0.013) + 9.0)), jw = 0.008 + 0.7 * px;
          #if LT_KIND == 3
            vec2 f = vec2(u / 2.44 + st, h / 1.22), d = abs(fract(f) - 0.5); d = (0.5 - d) * vec2(2.44, 1.22); vec2 b = abs(abs(fract(f) - 0.5) - vec2(0.28, 0.22)) * vec2(2.44, 1.22); m *= 1.0 + (ltHash(floor(f)) - 0.5) * 0.10; m *= 1.0 - 0.18 * (1.0 - smoothstep(jw * 0.5, jw * 1.5, min(d.x, d.y))) * min(1.0, 0.012 / jw); m *= 1.0 - (0.10 + 0.30 * step(0.8, ltHash(floor(f * 2.0) + 9.0))) * step(0.45, st) * (1.0 - smoothstep(0.012, 0.024 + px, length(b))) * (1.0 - smoothstep(0.01, 0.03, px)); { float k = (1.0 - smoothstep(0.004, 0.016, px)) * 0.5; vec2 e = sign(fract(f) - 0.5) * (1.0 - smoothstep(0.004, 0.020, d)) * step(0.004, d) * k; ltBump += vec3(-n.z * e.x, e.y, n.x * e.x); }
          #elif LT_KIND == 2
            vec2 f = vec2(u / 5.6 + st, h / 3.6 + 0.12), d = (0.5 - abs(fract(f) - 0.5)) * vec2(5.6, 3.6); m *= 1.0 + (ltHash(floor(f) + st) - 0.5) * 0.09; if (st > 0.15) { m *= 1.0 - 0.38 * (1.0 - smoothstep(jw * 0.6, jw * 1.6, min(d.x, d.y))) * min(1.0, 0.014 / jw); float k = (1.0 - smoothstep(0.004, 0.016, px)) * 0.6; vec2 e = sign(fract(f) - 0.5) * (1.0 - smoothstep(0.006, 0.024, d)) * step(0.006, d) * k; ltBump += vec3(-n.z * e.x, e.y, n.x * e.x); }
          #endif
          vec2 g = vec2(u / 7.3 + st * 5.0, h / 4.7), c = floor(g); float k = ltHash(c + 3.0); vec2 o = abs(fract(g) - 0.5) - vec2(0.18 + 0.26 * fract(k * 13.7), 0.14 + 0.28 * fract(k * 71.3)); float in_ = 1.0 - smoothstep(-0.002, 0.004 + px * 0.2, max(o.x, o.y) + (a.b - 0.5) * 0.010); wall *= mix(vec3(1.0), k < 0.5 ? vec3(0.88, 0.89, 0.91) : vec3(1.07, 1.06, 1.045), in_ * step(0.45, fract(k * 37.0)));
        }` : ''}
        // tags that the city painted over, never quite in the right colour
        if (h < 3.0 && side > 0.5) { float id = floor(u / 4.3), r = ltHash(vec2(id, floor(dot(p.xz, n.xz) * 0.25 + 0.0131) + 5.0)); if (r > 1.0 - 0.78 * smoothstep(0.12, 0.9, lived)) { r = 0.6 + 0.4 * fract(r * 13.7); float r2 = fract(r * 71.3), r3 = fract(r * 317.7); vec2 c = vec2((id + 0.3 + 0.4 * r2) * 4.3, 1.0 + 0.45 * r3), b = vec2(0.45 + 0.8 * r3, 0.28 + 0.40 * r2), o = abs(vec2(u, h) - c) - b + (a.b - 0.5) * 0.30 + (s.b - 0.5) * 0.05; float in_ = 1.0 - smoothstep(-0.02, 0.03, max(o.x, o.y)); vec3 coat = LT_KIND == 1 ? vec3(0.155, 0.085, 0.066) * (0.75 + 0.7 * r2) : wall * mix(vec3(0.74, 0.76, 0.80), vec3(1.16, 1.14, 1.08), r2); wall = mix(wall, coat, in_ * (LT_KIND == 1 ? 0.86 : 0.9)); m = mix(m, 1.0, in_ * 0.5); } }
        wall *= m * (1.0 - 0.18 * smoothstep(0.55, 0.95, max(wall.r, max(wall.g, wall.b)))); { float l = dot(wall, vec3(0.33)); wall = mix(wall, l < 0.10 ? wall * 1.35 + 0.016 : south < 0.0 ? vec3(0.050, 0.052, 0.040) : vec3(0.062, 0.056, 0.048), soot * (1.0 - 0.8 * smoothstep(0.05, 0.10, l) * (1.0 - smoothstep(0.10, 0.17, l)))); } /* runs are dark on a light wall and pale on a dark one, chalk washed out of the paint */ wall = mix(wall, vec3(0.125, 0.115, 0.100) * (0.8 + 0.4 * s.b), dust * (LT_KIND == 1 ? 0.6 : 1.0)); // dirt has a colour of its own: it darkens a white wall and greys a dark one
        ${glazed ? `glass = smoothstep(0.30, 0.55, ycMask);
        #if ${pane ? 1 : 0}
          // every window has its own story: blinds at their own height, someone's lamp, glass that never hangs quite true
          vec2 id = floor(vUv0 * 4.0 + 0.002), f = fract(vUv0 * 4.0 + 0.002); id += floor(n.xz * 7.0) * 17.0; float r = ltHash(id), r2 = fract(r * 57.1), r3 = fract(r * 331.7); vec3 pane = dAlbedo * mix(0.6, 1.25, r2); ltTilt = (vec2(r2, r3) - 0.5) * 0.05 * glass + (s.rg - 0.5) * 0.02 * glass;
          float drop = r3 > 0.45 ? step(mix(0.78, 0.25, fract(r3 * 9.0)), f.y) : 0.0; vec3 cloth = r2 < 0.5 ? vec3(0.46, 0.44, 0.39) : r2 < 0.8 ? vec3(0.30, 0.28, 0.25) : vec3(0.56, 0.55, 0.52); cloth *= 0.86 + 0.14 * step(0.35, fract(f.y * 34.0)); pane = mix(pane * 0.7, cloth * 0.46, drop * step(0.38, r)); ycMask = mix(ycMask, 0.42, glass * drop * step(0.38, r) * 0.7);
          float hung = drop * step(0.38, r), clear = smoothstep(0.60, 0.80, ycMask) * (1.0 - hung), px = length(fwidth(q)); vec2 S = lt_S;
          float ut = dot(p.xz, vec2(n.z, -n.x)); if (glass > 0.01) ltGlow = glass * ltWindow(p, n, ut, h, f * S, S, id, ltTilt, ${bay === 3.4 && kind === 3 ? '0.20' : '0.13'}, clear, px); ltPane = glass; dAlbedo = mix(wall, pane * (1.0 - clear), glass);
        #else
          ${kind === 6 ? 'glass *= step(0.596, vUv0.y);' : ''} float clear = smoothstep(0.60, 0.80, ycMask); if (glass > 0.01 && side > 0.5) ltFree(p, n, h, glass, clear);
          dAlbedo = mix(wall, dAlbedo * (1.0 - clear * ltPane), glass);
        #endif` : 'dAlbedo = wall;'} { float shine = LT_KIND == 2 || LT_KIND == 3 ? (1.0 - smoothstep(0.03, 0.16, dot(wall, vec3(0.33)))) * step(0.3, age) : 0.0; ltRough = mix((0.72 + 0.56 * a.b) * (1.0 + 1.5 * shine) * (1.0 - 0.7 * dust), 1.0, glass); } /* dark house paint is half glossy */${rough ? ' dNormalW = normalize(dNormalW + ltBump * (1.0 - glass));' : ''}
      #endif
    }`;
  Light.surfaces = (mats, dev) => {
    const src = pc.ShaderChunks.get(dev, pc.SHADERLANGUAGE_GLSL), end = (s, add) => { const k = s.lastIndexOf('}'); return s.slice(0, k) + add + '\n' + s.slice(k); }, KIND = { brick: 1, pbrick: 2, conc: 3, flat: 2, panel: 3, glass: 3, siding: 3, corr: 4 };
    dev.scope.resolve('gd_noise').setValue(Ground.tex.noise);
    for (const k in mats) {
      const m = mats[k], f = /^f_(\w+?)_/.exec(k), kind = f ? KIND[f[1]] || 3 : { ground: 5, groundb: 5, hero: 6, plain: 0, fine: 0, detail: 0, two: 0, cloth: 0, iron: 0, text2glass: 7 }[k]; if (kind === undefined || !m) continue; const c = m.shaderChunks.glsl, K = kind === 5 ? k === 'groundb' ? 1 : 2 : kind, glazed = k === 'plain' || k === 'text2glass' || /ycMask/.test(c.get('diffusePS') || ''), pane = f && glazed && !/_blank$/.test(k), BAY = { punched: 3, grid: 4.4, ribbon: 6, curtain: 3.4, bay: 3.6, arched: 3.4 }, rough = /^f_p?brick|^groundb$/.test(k) ? 'brick' : /^f_conc/.test(k) ? 'conc' : /^f_corr/.test(k) ? 'corr' : /^f_flat|^ground$/.test(k) ? 'flat' : /^f_(panel|siding)|^hero$/.test(k) ? 'thin' : '';
      const was = c.get('diffusePS') || src.get('diffusePS'); c.set('diffusePS', '\n#define LT_WEATHER\n' + Light.MAP + Light.DECL + '\nvoid weather();\n' + end(was, '\n  weather();') + WEATHER(K, glazed, pane, pane && BAY[k.split('_')[2]], /^f_(flat|conc)_blank$/.test(k), rough)); if (k === 'text2glass') c.set('opacityPS', 'uniform float material_opacity;\nfloat ltShare;\nvoid getOpacity() { float c = abs(dot(normalize(vNormalW), normalize(vPositionW - view_position))), f = 1.0 - c; ltShare = 0.08 + 0.92 * f * f * f * f * f; dAlpha = min(1.0, 0.10 + ltShare); }'); if (glazed) { c.set('metalnessPS', end(c.get('metalnessPS') || src.get('metalnessPS'), ' dMetalness *= 1.0 - ltPane; ')); c.set('glossPS', end(c.get('glossPS') || src.get('glossPS'), '\n  dGlossiness = mix(dGlossiness, 0.95, ltPane);')); c.set('emissivePS', 'void getEmission() { dEmission = ltGlow; }'); } c.set('glossPS', end(c.get('glossPS') || src.get('glossPS'), '\n  dGlossiness *= ltRough;'));
      if (rough === 'brick') m.setParameter('lt_B', k === 'groundb' ? [75, 56] : [Math.round((BAY[k.split('_')[2]] || 5) / .212) * 4, 192]);
      if (pane) { m.setParameter('lt_S', [BAY[k.split('_')[2]] || 4, 3.6]); c.set('normalMapPS', end(c.get('normalMapPS') || src.get('normalMapPS'), '\n  dNormalW = normalize(dNormalW + vec3(ltTilt.x * dVertexNormalW.z, ltTilt.y, -ltTilt.x * dVertexNormalW.x));')); }
      m.shaderChunksVersion = '2.24'; m.update();
    }
  };
}
