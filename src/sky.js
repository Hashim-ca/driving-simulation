// Sky, sun, haze and image-based light for 22 December, 13:20 PST, San Francisco. Everything here comes from one
// Rayleigh + Mie + ozone model, so the dome, the fog, the ambient light and the reflections always agree.
//
//   Sky.build(app, {small})  -> {sun, dome, sunDir (unit vector toward the sun), update(camPos, dt, P)}
//   Sky.color(x, y, z)       -> [r, g, b] 0-255 sRGB, clear sky toward a direction (below the horizon: distant ground)
//   Sky.radiance(x, y, z)    -> [r, g, b] linear scene radiance, the same units as the lit scene before tone mapping
//   Sky.sunColor             -> [r, g, b] linear, what the sun light uses
//   Sky.shadeAt(x, y, z)     -> 0 in the shade of a building, 1 in the sun (coarse, any distance)
const Sky = {}; window.Sky = Sky;
{
  const RAD = Math.PI / 180, clamp = (v, a, b) => v < a ? a : v > b ? b : v, mix = (a, b, t) => a + (b - a) * t, step = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

  // ---------- where the sun is
  // 13:20: azimuth 198.4 deg, altitude 26.55 deg, refraction in it. geo.py's axes: +x points to azimuth 45.19, +z to 135.19. A house 12 m high throws 24 m of shade: 21 m
  // across the numbered streets, 11 m across the named ones, so that nearly every street has a sunlit side. The baked light (scripts/light) and mirror.json belong to this direction
  const AX = 45.19, dirOf = (altDeg, azDeg) => { const a = altDeg * RAD; return [Math.cos(a) * Math.cos((azDeg - AX) * RAD), Math.sin(a), Math.cos(a) * Math.cos((azDeg - AX - 90) * RAD)]; };

  // ---------- atmosphere (red, green, blue at 680, 550, 440 nm); clear winter air with a light haze
  const RG = 6371e3, RT = 6451e3, HR = 8000, HM = 1200, AOD = .07, G = .76, BR = [5.8e-6, 13.5e-6, 33.1e-6], BO = [.65e-6, 1.88e-6, .085e-6], BM = [680, 550, 440].map(l => AOD * Math.pow(l / 550, -1.2) / HM);
  // camera: exposure of the sunlight, and white balance most of the way to neutral for sun + sky together
  const EXPO = 7.2, WB = [.86, 1.02, 1.20], K = WB.map(v => v * EXPO), HAZE = 2.3e-4; // HAZE: extinction per metre, the clear air after rain, about 17 km
  const phaseR = c => .75 * (1 + c * c) / (4 * Math.PI), phaseM = c => 3 / (8 * Math.PI) * (1 - G * G) * (1 + c * c) / ((2 + G * G) * Math.pow(1 + G * G - 2 * G * c, 1.5));
  Sky.phaseM = phaseM; // forward scattering for the morning sky reflected in the bay
  const NA = 48, NE = 32, NH = 28, NM = 48, TT = new Float32Array(NH * NM * 3), out = (r, m) => -r * m + Math.sqrt(Math.max(0, r * r * m * m - r * r + RT * RT));
  const den = (h, k) => { k[0] = Math.exp(-h / HR); k[1] = Math.exp(-h / HM); k[2] = Math.max(0, 1 - Math.abs(h - 25e3) / 15e3); return k; }, ext = (a, c) => Math.exp(-(BR[c] * a[0] + BM[c] * 1.08 * a[1] + BO[c] * a[2]));
  const depth = (r, mu, n, k = [0, 0, 0]) => { const L = out(r, mu), a = [0, 0, 0]; let p = 0; for (let i = 0; i < n; i++) { const q = L * ((i + 1) / n) ** 2, t = (p + q) / 2, d = q - p; p = q; den(Math.sqrt(r * r + t * t + 2 * r * t * mu) - RG, k); a[0] += k[0] * d; a[1] += k[1] * d; a[2] += k[2] * d; } return a; };
  for (let i = 0; i < NH; i++) for (let j = 0; j < NM; j++) { const h = 80e3 * (i / (NH - 1)) ** 2.5, a = depth(RG + h + 1, j / (NM - 1) * .9, 16); for (let c = 0; c < 3; c++) TT[(i * NM + j) * 3 + c] = ext(a, c); }
  const sunAt = (h, mu, o) => { const u = Math.min(NH - 1.001, Math.pow(Math.max(0, h) / 80e3, .4) * (NH - 1)), v = clamp(mu / .9, 0, .9999) * (NM - 1), i = u | 0, j = v | 0, a = u - i, b = v - j, q = (i * NM + j) * 3; for (let c = 0; c < 3; c++) o[c] = mix(mix(TT[q + c], TT[q + 3 + c], b), mix(TT[q + NM * 3 + c], TT[q + NM * 3 + 3 + c], b), a); return o; };
  // What a phone makes of the sky next to a sunlit street: half as bright again as it is higher up, and bluer (measured in photos, data/out_real_light.md). For what is
  // seen and mirrored, never for the light on things. It goes into the tables, so it costs nothing in the picture.
  // The blue of the air is made deeper from some eight degrees up, the white glare of the haze round the sun is not. How deep: in 343 street photos of these blocks the deepest quarter of a clear sky
  // has .10 to .43 times as much red as blue (the middle .27, one in ten below .16); a clear winter day belongs to the deep end: .17
  const seenAs = (y, glare) => {
    const t = step(.02, .30, y), g = 1.22 + .50 * step(.02, .45, y);
    return glare ? [g, g * mix(1, 1.08, t), g * mix(1.04, 1.16, t)] : [g * mix(1, .84, t), g * mix(1, .98, t), g * mix(1.04, 1.32, t)];
  };
  const tinted = (T, glare) => {
    const o = new Float32Array(T.length);
    for (let j = 0; j < NE; j++) {
      const q = seenAs(Math.sin((j / (NE - 1)) ** 2 * Math.PI / 2), glare);
      for (let i = 0; i < NA * 3; i++) o[j * NA * 3 + i] = T[j * NA * 3 + i] * q[i % 3];
    }
    return o;
  };
  const ONE = [1, 1, 1], FAR = [.20, .195, .18]; // distant rooftops and streets, average colour
  const shadeTint = (o, k = 1.2, hue = .52) => { const l = .2126 * o[0] + .7152 * o[1] + .0722 * o[2]; return o.map(v => k * mix(l, v, hue)); }; // k: a phone lifts the shade a little; hue: how much of the sky's blue is left there. In photos of these streets concrete goes from 165 165 158 in the sun to 64 81 103 (Canon) or 97 108 121 in the shade
  const enc = v => 255 * (v <= .0031308 ? 12.92 * v : 1.055 * Math.pow(Math.min(1, v), 1 / 2.4) - .055);

  // Full atmosphere for any sun altitude and azimuth (degrees): tables, sunlight, ambient, haze fit, and horizon/zenith sky averages
  Sky.at = (altDeg, azDeg, haze = HAZE) => {
    const S = dirOf(altDeg, azDeg), SH = Math.hypot(S[0], S[2]), LR = new Float32Array(NA * NE * 3), LM = new Float32Array(NA * NE * 3);
    const k = [0, 0, 0], T0 = [0, 1, 2].map(c => ext(depth(RG + 5, S[1], 60, k), c)); let U = [0, 0, 0]; const R = [0, 0, 0], M = [0, 0, 0], s = [0, 0, 0];
    const ray = (el, az, n) => { // single scattering along a view ray, plus an even glow U standing in for light scattered more than once
      const dx = Math.cos(el) * Math.cos(az), dy = Math.sin(el), dz = Math.cos(el) * Math.sin(az), L = out(RG + 5, dy), od = [0, 0, 0]; R.fill(0); M.fill(0); let p = 0;
      for (let i = 0; i < n; i++) { const q = L * ((i + 1) / n) ** 2, t = (p + q) / 2, d = q - p; p = q; const x = dx * t, y = RG + 5 + dy * t, z = dz * t, r = Math.hypot(x, y, z), h = r - RG; den(h, k); sunAt(h, (x * SH + y * S[1]) / r, s); for (let c = 0; c < 3; c++) { const v = Math.exp(-(BR[c] * (od[0] + k[0] * d / 2) + BM[c] * 1.08 * (od[1] + k[1] * d / 2) + BO[c] * (od[2] + k[2] * d / 2))) * d, g = U[c] * Math.exp(-h / 12e3); R[c] += v * (BR[c] * k[0] * (s[c] + g / .06) + BM[c] * k[1] * g / .06); M[c] += v * BM[c] * k[1] * s[c]; } for (let j = 0; j < 3; j++) od[j] += k[j] * d; }
    };
    for (let pass = 0; pass < 3; pass++) { const E = [0, 0, 0], B = [0, 0, 0]; for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { const el = (i + .5) / 8 * Math.PI / 2, az = (j + .5) / 8 * Math.PI, w = Math.cos(el) * Math.PI / 16 * Math.PI / 4, C = Math.cos(el) * Math.cos(az) * SH + Math.sin(el) * S[1]; ray(el, az, 12); for (let c = 0; c < 3; c++) { const l = R[c] * phaseR(C) + M[c] * phaseM(C); E[c] += l * w * Math.sin(el); B[c] += l * w / (4 * Math.PI); } } U = B.map((v, c) => v + .12 * (E[c] + T0[c] * S[1]) / (2 * Math.PI)); }
    for (let j = 0; j < NE; j++) for (let i = 0; i < NA; i++) { ray(Math.max(.004, (j / (NE - 1)) ** 2 * Math.PI / 2), i / (NA - 1) * Math.PI, 26); for (let c = 0; c < 3; c++) { LR[(j * NA + i) * 3 + c] = R[c] * Math.PI * K[c]; LM[(j * NA + i) * 3 + c] = M[c] * Math.PI * K[c]; } }
    const sunColor = T0.map((v, c) => Math.pow(v, .72) * .92 * EXPO * [.945, .97, 1.02][c] * .965); // slightly less orange than three single wavelengths give; the camera's white: level concrete in the sun comes out neutral, as phones make it (data/out_real_light.md)
    const clear = (x, y, z, o, air = ONE, glare = ONE) => {
      const h = Math.hypot(x, z) || 1e-6, u = Math.acos(clamp((x * S[0] + z * S[2]) / (h * SH), -1, 1)) / Math.PI * (NA - 1), v = Math.sqrt(Math.asin(clamp(y, 0, 1)) / (Math.PI / 2)) * (NE - 1), i = Math.min(NA - 2, u | 0), j = Math.min(NE - 2, v | 0), a = u - i, b = v - j, q = (j * NA + i) * 3, C = x * S[0] + y * S[1] + z * S[2], pr = phaseR(C), pm = Math.min(3.2, phaseM(C)), f = T => c => mix(mix(T[q + c], T[q + 3 + c], a), mix(T[q + NA * 3 + c], T[q + NA * 3 + 3 + c], a), b), r = f(LR), m = f(LM); for (let c = 0; c < 3; c++) o[c] = r(c) * pr * air[c] + m(c) * pm * glare[c]; return o;
    };
    const skyLight = [0, 0, 0]; { const o = [0, 0, 0]; for (let i = 0; i < 10; i++) for (let j = 0; j < 20; j++) { const el = (i + .5) / 10 * Math.PI / 2, az = j / 20 * 2 * Math.PI, w = Math.sin(el) * Math.cos(el) * Math.PI / 20 * Math.PI / 10; clear(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az), o); for (let c = 0; c < 3; c++) skyLight[c] += o[c] * w / Math.PI; } }
    const farGround = FAR.map((a, c) => a * (skyLight[c] + sunColor[c] * S[1] * .5));
    const radiance = (x, y, z) => { const l = Math.hypot(x, y, z) || 1, o = [0, 0, 0]; x /= l; y /= l; z /= l; if (y >= 0) return clear(x, y, z, o); const h = Math.hypot(x, z) || 1e-6; clear(x / h, .012, z / h, o); const t = Math.exp(haze * 14 / y); return o.map((v, c) => mix(v, farGround[c], t)); };
    const seen = (x, y, z) => { const l = Math.hypot(x, y, z) || 1; return y > 0 ? clear(x / l, y / l, z / l, [0, 0, 0], seenAs(y / l), seenAs(y / l, 1)) : radiance(x, y, z); };
    // Haze colour by direction, fitted so the fog of the city meets the sky at the horizon: a + b*c + d*((1+c)/2)^6, c = cosine to the sun's azimuth
    const fit = (() => {
      const m = [0, 0, 0].map(() => [0, 0, 0]), Y = [0, 0, 0].map(() => [0, 0, 0]), o = [0, 0, 0], h = S[0] / SH, g = S[2] / SH, det = q => q[0][0] * (q[1][1] * q[2][2] - q[1][2] * q[2][1]) - q[0][1] * (q[1][0] * q[2][2] - q[1][2] * q[2][0]) + q[0][2] * (q[1][0] * q[2][1] - q[1][1] * q[2][0]);
      for (let i = 0; i <= 60; i++) { const a = i / 60 * Math.PI, x = Math.cos(a), y = Math.sin(a), b = [1, x, ((1 + x) / 2) ** 6]; clear((h * x - g * y) * .9998, .02, (g * x + h * y) * .9998, o); const w = 1 / (.1 + o[1]); for (let r = 0; r < 3; r++) { for (let q = 0; q < 3; q++) m[r][q] += b[r] * b[q] * w; for (let c = 0; c < 3; c++) Y[r][c] += b[r] * o[c] * w; } }
      const D = det(m); return [0, 1, 2].map(k => { const f = [0, 1, 2].map(c => det(m.map((r, i) => r.map((v, j) => j === k ? Y[i][c] : v))) / D), l = .2126 * f[0] + .7152 * f[1] + .0722 * f[2]; return f.map((v, c) => mix(l, v, .65) * [1.56, 1.68, 1.80][c]); }); // droplets scatter all colours alike; the pale blue is the one phones show over a clear bay
    })();
    const avg = el => { const o = [0, 0, 0], q = [0, 0, 0]; for (let i = 0; i < 12; i++) { const a = i / 12 * 6.2832; clear(Math.cos(el) * Math.cos(a), Math.sin(el), Math.cos(el) * Math.sin(a), o, seenAs(Math.sin(el)), seenAs(Math.sin(el), 1)); for (let c = 0; c < 3; c++) q[c] += Math.min(2.2, o[c]) / 12; } return q; };
    const lutData = () => { const a = new Uint16Array(NA * NE * 2 * 4); [tinted(LR), tinted(LM, 1)].forEach((T, h) => { for (let q = 0; q < NA * NE; q++) for (let c = 0; c < 4; c++) a[(h * NA * NE + q) * 4 + c] = pc.FloatPacking.float2Half(c < 3 ? T[q * 3 + c] : 1); }); return a; };
    const lSun = .2126 * sunColor[0] + .7152 * sunColor[1] + .0722 * sunColor[2];
    return { sun: S, sunH: SH, haze, sunColor, skyLight, amb: shadeTint(skyLight), back: sunColor.map(v => mix(lSun, v, .85) * 1.5), farGround, fit, hor: avg(.06), zen: avg(1), LR, LM, lutData, clear, radiance, seen, enc };
  };

  const NOON = Sky.at(26.55, 198.38);
  const SUN = NOON.sun, SUNH = NOON.sunH, LR = NOON.LR, LM = NOON.LM, SUNLIGHT = NOON.sunColor, skyLight = NOON.skyLight, farGround = NOON.farGround, clear = NOON.clear;
  Sky.radiance = NOON.radiance; Sky.seen = NOON.seen; Sky.color = (x, y, z) => NOON.radiance(x, y, z).map(enc);
  Sky.sunColor = SUNLIGHT; Sky.sunDir = SUN; Sky.skyLight = skyLight;
  const fogFit = () => NOON.fit;

  // ---------- shaders
  const HAZEFN = `
    uniform vec3 sky_f0; uniform vec3 sky_f1; uniform vec3 sky_f2; uniform vec4 sky_sun; uniform float sky_far;
    vec3 skyKnee(vec3 c) { float l = max(c.r, max(c.g, c.b)), t = max(0.0, l - 1.2); return l > 1.2 ? c * (1.2 + t / (1.0 + 0.45 * t)) / l : c; } // the glare round the sun keeps its colour, as a phone's camera makes it do
    vec3 skyHaze(vec3 d) { float c = dot(d.xz, sky_sun.xz) / max(1e-4, length(d.xz) * length(sky_sun.xz)); float k = 0.5 + 0.5 * c; k *= k * k; return skyKnee(max(vec3(0.0), sky_f0 + c * sky_f1 + k * k * sky_f2)); }
    `;
  // the same by the corner, for small things that are painted many times over (leaves): a material with SKY_FOGV
  Sky.HAZE = `
    #ifndef SHADOW_PASS
      ${HAZEFN}
      vec4 skyHazeAt(vec3 p) { vec3 v = p - view_position; float l = length(v); return vec4(skyHaze(v), 1.0 - exp(-l * sky_sun.w) * (1.0 - smoothstep(0.86, 1.0, l / sky_far))); }
    #endif`;
  const FOG = `
    float dBlendModeFogFactor = 1.0;
    #if (FOG != NONE) && !defined(SKY_FOGV)
      ${HAZEFN}
      uniform vec3 view_position;
    #endif
    vec3 addFog(vec3 color) {
      #if (FOG != NONE) && defined(SKY_FOGV)
        return mix(color, vHaze.rgb, vHaze.a);
      #elif (FOG != NONE) && defined(LIT_NONE_SLICE_MODE)
        if (!(color.r + color.g + color.b >= 0.0)) color = vec3(0.30); // no number (see TONE): the grey that stands in for it lies in the haze as well, or poles and blade signs far off in fog are set with black dashes
        vec3 v = vPositionW - view_position; float l = length(v);
        float a = 1.0 - exp(-l * sky_sun.w) * (1.0 - smoothstep(0.86, 1.0, l / sky_far));
        return mix(color, skyHaze(v) * dBlendModeFogFactor, a);
      #elif (FOG != NONE)
        return mix(color, sky_f0 * dBlendModeFogFactor, 1.0 - exp(-sky_sun.w * gl_FragCoord.z / gl_FragCoord.w));
      #endif
      return color;
    }`;
  // One low, wide map of the whole city: r = height the building shadow reaches, g = the same for tree crowns, b = tint of the light that comes back from walls and street (light.js), a = ground height
  const MAP = `
    #ifndef SKY_CITY
    #define SKY_CITY
      uniform sampler2D sky_city; uniform vec4 sky_cityR; uniform vec3 sky_L;
      vec4 skyCity(vec3 p, vec3 n) { return texture2DLod(sky_city, (p.xz + n.xz * 1.4 - sky_cityR.xy) * sky_cityR.zw, 0.0); }
      float skySunAt(vec4 h, float py) { float y = py + 0.35, t = smoothstep(-0.8, 0.8, y - h.g) + smoothstep(3.6, 5.2, h.g - y); return smoothstep(-0.5, 0.5, y - h.r) * mix(0.25, 1.0, min(1.0, t)); }
      float skyFarSun(vec3 p, vec3 n) { return skySunAt(skyCity(p, n), p.y); }
    #endif`;
  Light.MAP = MAP;
  // 5x5 filter with the depth of each tap moved along the lit surface, so contact stays tight without acne. (Efficiency:) nine reads only where they matter.
  // Five will do, the middle and the four corners, if they agree, no tree throws its shadow here (a single leaf between them would show as a square), and either this is deep in the
  // shade of a house or some way off, where a point of the shadow map is only a few pixels large. ltC, the city map at this spot, knows of houses and trees; addAmbient has read it before the sun is worked out.
  const PCF = `${MAP}${Light.DECL}${OwnShade.glsl(SUN)}
    float cityShade(SHADOWMAP_ACCEPT(shadowMap), vec3 sc, vec4 shadowParams) {
      vec3 dx = dFdx(sc), dy = dFdy(sc);
      if (dot(dVertexNormalW, sky_L) <= 0.0 && material_twoSidedLighting < 0.5) return 1.0;
      vec2 e = abs(sc.xy - 0.5); float w = (1.0 - smoothstep(0.41, 0.495, max(e.x, e.y))) * (1.0 - step(0.9995, sc.z));
      float far = w < 1.0 ? skySunAt(ltC, vPositionW.y) : 1.0; if (w <= 0.0) return far;
      float px = 1.0 / shadowParams.x, det = dx.x * dy.y - dx.y * dy.x;
      vec2 g = abs(det) > 1e-14 ? vec2(dy.y * dx.z - dx.y * dy.z, dx.x * dy.z - dy.x * dx.z) / det : vec2(0.0); g = clamp(g * px, -0.0016, 0.0016);
      float z = sc.z - 0.00004 - (abs(g.x) + abs(g.y)) * 0.45;
      // Down the street one pixel covers metres of road and much less across: the shadow of a pole, read at one point of it, came in dashes. Five reads along that stretch: it fades instead, as it does for the eye
      vec3 lay = dot(dx.xy, dx.xy) > dot(dy.xy, dy.xy) ? dx : dy;
      if (dot(lay.xy, lay.xy) > 16.0 * px * px) { lay *= min(1.0, 0.012 / length(lay.xy)) * 0.2;
        #define SKY_LAY(K) textureShadow(shadowMap, vec3(sc.xy + lay.xy * (K), z + lay.z * (K)))
        return mix(far, (SKY_LAY(-2.0) + SKY_LAY(-1.0) + SKY_LAY(0.0) + SKY_LAY(1.0) + SKY_LAY(2.0)) * 0.2, w); }
      vec2 uv = sc.xy * shadowParams.x, b = floor(uv + 0.5), f = uv + 0.5 - b; b -= 0.5; vec2 fr = uv - b;
      vec3 wx = vec3(4.0 - 3.0 * f.x, 7.0, 1.0 + 3.0 * f.x), wy = vec3(4.0 - 3.0 * f.y, 7.0, 1.0 + 3.0 * f.y);
      vec3 ox = vec3((3.0 - 2.0 * f.x) / wx.x - 2.0, (3.0 + f.x) / wx.y, f.x / wx.z + 2.0), oy = vec3((3.0 - 2.0 * f.y) / wy.x - 2.0, (3.0 + f.y) / wy.y, f.y / wy.z + 2.0);
      #define SKY_TAP(X, Y) textureShadow(shadowMap, vec3((b + vec2(X, Y)) * px, z + dot(g, vec2(X, Y) - fr)))
      vec4 q = vec4(SKY_TAP(ox.x, oy.x), SKY_TAP(ox.z, oy.x), SKY_TAP(ox.x, oy.z), SKY_TAP(ox.z, oy.z)); float m = SKY_TAP(ox.y, oy.y), t = m + q.x + q.y + q.z + q.w, s; bool off = dot(dx.xy, dx.xy) + dot(dy.xy, dy.xy) > 0.08 * px * px, bare = ltC.g < vPositionW.y - 1.0;
      if (bare && t < 0.001 && (off || ltC.r - vPositionW.y > 2.5)) s = 0.0;
      else if (bare && off && t > 4.999) s = 1.0;
      // No roof throws its shadow here, so it is a pole, a parked car, a railing close by: a narrow edge, four reads. Roofs and crowns are far from their shadow, and its edge is wide. Wide also
      // round the player's car: it moves over the points of the shadow map, and with a narrow edge its pillars and windows would jump from one point to the next in every picture
      else if (bare && ltC.r < vPositionW.y - 3.0) {
        vec2 lo = 3.0 - 2.0 * f, hi = 1.0 + 2.0 * f, p0 = (2.0 - f) / lo - 1.0, p1 = f / hi + 1.0;
        s = (lo.x * lo.y * SKY_TAP(p0.x, p0.y) + hi.x * lo.y * SKY_TAP(p1.x, p0.y) + lo.x * hi.y * SKY_TAP(p0.x, p1.y) + hi.x * hi.y * SKY_TAP(p1.x, p1.y)) / 16.0;
      }
      else s = clamp((m * 49.0 + dot(q, vec4(wx.x * wy.x, wx.z * wy.x, wx.x * wy.z, wx.z * wy.z)) + 7.0 * (SKY_TAP(ox.y, oy.x) * wy.x + SKY_TAP(ox.x, oy.y) * wx.x + SKY_TAP(ox.z, oy.y) * wx.z + SKY_TAP(ox.y, oy.z) * wy.z)) / 144.0, 0.0, 1.0);
      return mix(far, s, w);
    }
    float getShadowPCF5x5(SHADOWMAP_ACCEPT(shadowMap), vec3 sc, vec4 shadowParams) { 
      float s = cityShade(SHADOWMAP_PASS(shadowMap), sc, shadowParams);
      if (material_twoSidedLighting < 0.5) s *= smoothstep(0.02, 0.15, dot(dVertexNormalW, sky_L)); // where the light only grazes a surface, the points of the map show as teeth
      return s > 0.001 ? min(s, ownShade(vPositionW, dVertexNormalW)) : s;
    }
    float getShadowSpotPCF5x5(SHADOWMAP_ACCEPT(shadowMap), vec3 sc, vec4 shadowParams) { return getShadowPCF5x5(SHADOWMAP_PASS(shadowMap), sc, shadowParams); }`;
  // Tone curve of a phone's camera, fitted to things measured in photos of the same streets: concrete in the sun 165, in the shade 80, dark things in the shade 15 to 25, white
  // paint in the sun just under white, then a shoulder. Per channel, so sun, sky and lamps bleach as they do in a picture. It stands in for the engine's ACES2 option, which
  // main.js selects. Numbers: data/out_real3_light.md
  const TONE = `
    vec3 toneMap(vec3 color) {
      if (!(color.r + color.g + color.b >= 0.0)) color = vec3(0.30) / max(getExposure(), 0.1); // at the rim of a thing thinner than a pixel a value is sometimes no number: a black dash that jumps along the pipe. A middle grey is not seen there
      vec3 x = max(vec3(0.0), color * getExposure()); x = min(x * (0.8820 * x + 0.3000) / (x * (0.8020 * x + 0.4900) + 1.0), vec3(1.0));
      #ifndef TONE_CABIN
      x *= x / (x + 0.0032) * (0.98 + 0.08 * x); // gaps under cars, doorways and the hearts of crowns fall to 5 to 15 as in the photos (17 to 27 before), white cars and paint in the sun come to 240 and more
      #endif
      return clamp(mix(vec3(dot(x, vec3(0.2126, 0.7152, 0.0722))), x, 1.04), 0.0, 1.0);
    }`;
  const VS = `
    attribute vec3 aPosition; uniform mat4 matrix_viewProjection; uniform vec3 view_position; varying vec3 vDir; varying float vEye; varying float vOpen; uniform float exposure;
    void main(void) { vOpen = pow(exposure, -0.8); vDir = aPosition; vEye = max(6.0, view_position.y); gl_Position = matrix_viewProjection * vec4(aPosition + view_position, 1.0); gl_Position.z = gl_Position.w * 0.999999; }`;
  const GRAIN = `float grain() { return (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0; }`;
  // the sky in one direction: air, then thin high cloud (its cover comes back in cl)
  const SKYCOL = `
    uniform sampler2D sky_lut; uniform sampler2D sky_cloud; uniform vec3 sky_sunRGB; uniform vec3 sky_amb; uniform vec2 sky_wind;
    vec3 skyColour(vec3 d, out float cl) {
      vec3 s = sky_sun.xyz; float C = dot(d, s), up = max(d.y, 0.0);
      float u = acos(clamp(dot(d.xz, s.xz) / max(1e-5, length(d.xz) * length(s.xz)), -1.0, 1.0)) / 3.14159265, v = sqrt(asin(min(up, 1.0)) / 1.5707963);
      vec2 q = vec2(u * ${(NA - 1)}.0 + 0.5, v * ${(NE - 1)}.0 + 0.5) / vec2(${NA}.0, ${NE * 2}.0);
      vec3 ray = texture2DLod(sky_lut, q, 0.0).rgb, mie = texture2DLod(sky_lut, q + vec2(0.0, 0.5), 0.0).rgb;
      float g = ${G.toFixed(3)}, pr = 0.0596831 * (1.0 + C * C), k = 1.0 + g * g - 2.0 * g * C, pm = 0.1193662 * (1.0 - g * g) * (1.0 + C * C) / ((2.0 + g * g) * k * sqrt(k));
      vec3 col = ray * pr + mie * min(pm, 3.2); float bay = 0.5 + 0.5 * d.x / max(1e-4, length(d.xz)); // winter air: a pale band low down, thicker over the bay
      col = mix(col, max(vec3(0.0), sky_f0) * 1.08, (0.55 + 0.20 * bay * bay) * exp(-up * (15.0 - 3.0 * bay)));
      // thin high cloud: ice crystals scatter mostly forward, so it glows near the sun and is a soft white elsewhere. One sheet (media/cirrus.jpg); the same again, finer and turned, tears its threads
      cl = 0.0;
      if (d.y > 0.01) {
        vec2 p = d.xz / (d.y + 0.12); p = vec2(p.x * 0.83 + p.y * 0.56, p.y * 0.83 - p.x * 0.56); // the wind up there blows across the streets
        float a = texture2D(sky_cloud, p * 0.111 + vec2(0.31, 0.12) + sky_wind).r, b = texture2D(sky_cloud, p * vec2(0.31, 0.47) + vec2(0.1, 0.6) + sky_wind * 1.6).r;
        cl = a * (0.62 + 0.75 * b) * smoothstep(0.01, 0.13, d.y) * 0.52;
        float h2 = 0.5 + 0.5 * C; h2 *= h2; h2 *= h2; h2 = 0.30 + 0.32 * h2 * h2; if (C > 0.80) { h2 += 0.6 * pow(C, 60.0); } vec3 lit = (sky_sunRGB * h2 + sky_amb * 0.8) * vec3(1.06, 1.20, 1.32); col = mix(col, max(lit, col * 1.03), cl);
      }
      return col;
    }`;
  const FS = `
    #include "gammaPS"
    #include "tonemappingPS"
    ${HAZEFN}
    ${GRAIN}
    ${SKYCOL}
    varying vec3 vDir; varying float vEye; varying float vOpen; uniform vec3 sky_ground;
    void main(void) {
      vec3 d = normalize(vDir), s = sky_sun.xyz; float C = dot(d, s), cl; vec3 col = skyColour(d, cl);
      // sun: a disc 0.53 deg wide with limb darkening, and the small bloom a lens gives it
      col = skyKnee(col);
      if (C > 0.70) { // beyond 45 degrees less than a millionth of it is left
        float ang = acos(min(C, 1.0)), r = ang / 0.00465;
        col += sky_sunRGB * (1.0 - 0.75 * cl) * (90.0 * (1.0 - smoothstep(0.90, 1.12, r)) * (1.0 - 0.45 * min(1.0, r * r)) + 2.2 * exp(-ang * 60.0) + 0.22 * exp(-ang * 14.0));
      }
      if (d.y < 0.0) { float t = exp(1.6 * sky_sun.w * (vEye - 1.0) / min(-0.0002, d.y)); col = mix(skyHaze(d), sky_ground, t); }
      // In fog the skyline fades to air. Give the sky behind it the same colour and exposure as far.js, or even fully obscured towers have dark outlines.
      else if (sky_sun.w >= 0.005) col = mix(skyHaze(d), col, smoothstep(0.30, 1.0, d.y)) * mix(1.0, vOpen, smoothstep(0.0, 0.30, d.y));
      else { if (d.y < 0.03) { col = mix(skyHaze(d), col, smoothstep(0.0, 0.03, d.y)); } col *= mix(1.0, vOpen, smoothstep(0.02, 0.45, d.y)); } // the eye opens for the street, less so for the sky: what a phone does with its frames
      gl_FragColor = vec4(gammaCorrectOutput(toneMap(col)) + grain(), 1.0);
    }`;
  Sky.glsl = { HAZEFN, MAP: MAP + Light.DECL, SKYCOL }; // for look.js

  // ---------- contact shade: the sky a car body or a pair of feet hides from the ground right beneath. It is what makes
  // things sit on the road where no sun reaches them. One draw, rebuilt each frame from what is on screen.
  function contacts(app) {
    const MAXQ = 420, dev = app.graphicsDevice, mesh = new pc.Mesh(dev), D = new Float32Array(MAXQ * 40), idx = new Uint16Array(MAXQ * 6); for (let i = 0; i < MAXQ; i++) idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
    const vb = new pc.VertexBuffer(dev, Shade.format(dev), MAXQ * 4, { usage: pc.BUFFER_DYNAMIC, data: D }), m = Shade.material(); // how much is hidden: shade.js
    mesh.vertexBuffer = vb; mesh.indexBuffer[0] = new pc.IndexBuffer(dev, pc.INDEXFORMAT_UINT16, MAXQ * 6, pc.BUFFER_STATIC, idx);
    mesh.primitive[0] = { type: pc.PRIMITIVE_TRIANGLES, base: 0, baseVertex: 0, count: 0, indexed: true }; mesh.aabb = new pc.BoundingBox(new pc.Vec3(), new pc.Vec3(2000, 200, 2000));
    const mi = new pc.MeshInstance(mesh, m); mi.cull = false; const e = new pc.Entity('contact'); e.addComponent('render', { meshInstances: [mi], castShadows: false, receiveShadows: false }); app.root.addChild(e); let n = 0;
    const SA = [-1, 1, 1, -1], SB = [-1, -1, 1, 1], lit = (x, z) => Sky.sunny ? Math.min(1, Sky.sunny(x, z)) : 1;
    const quad = (M, m, x0, x1, z0, z1, y) => { // under a car. M from m on: a placed box; its floor plan is x0..x1, z0..z1
      if (n >= MAXQ) return;
      const hx = (x1 - x0) / 2, hz = (z1 - z0) / 2, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, g = Math.min(.8, hx, hz);
      const S = Sky.sunDir, sx = (M[m] * S[0] + M[m + 2] * S[2]) / S[1], sz = (M[m + 8] * S[0] + M[m + 10] * S[2]) / S[1], sun = lit(M[m + 12], M[m + 14]);
      let o = n++ * 40;
      for (let i = 0; i < 4; i++, o += 10) {
        const p = SA[i] * (hx + g), q = SB[i] * (hz + g), X = cx + p, Z = cz + q;
        for (let k = 0; k < 3; k++) D[o + k] = M[m + k] * X + M[m + 4 + k] * y + M[m + 8 + k] * Z + M[m + 12 + k];
        D[o + 3] = p; D[o + 4] = q; D[o + 5] = hx; D[o + 6] = hz; D[o + 7] = sx; D[o + 8] = sz; D[o + 9] = sun;
      }
    };
    const spot = (shape, x, y, z, c, s, a, b, hx, hz, h, strong, sun) => { // under what stands on its feet: a to the right and b behind of x, z, heading with cosine c and sine s
      if (n >= MAXQ) return;
      const g = Shade.reach(shape, hx, h), X = x + a * c + b * s, Z = z - a * s + b * c;
      let o = n++ * 40;
      for (let i = 0; i < 4; i++, o += 10) {
        const p = SA[i] * (hx + g), q = SB[i] * (hz + g);
        D[o] = X + p * c + q * s; D[o + 1] = y; D[o + 2] = Z - p * s + q * c;
        D[o + 3] = p; D[o + 4] = q; D[o + 5] = hx; D[o + 6] = hz; D[o + 7] = h; D[o + 8] = strong; D[o + 9] = 10 * shape + sun * .99;
      }
    };
    const person = q => { // two legs that hide some of the sky, and the shoes while the person stands; on the move the feet are elsewhere at every moment
      const y = City.ground(q.x, q.z) + .013, sun = lit(q.x, q.z), c = Math.cos(q.yaw), s = Math.sin(q.yaw), still = q.st !== 'walk' && Math.abs(q.v || 0) < .05;
      q.rest = (q.rest || 0) + ((still ? 1 : 0) - (q.rest || 0)) * .12;
      spot(Shade.POLE, q.x, y, q.z, c, s, 0, 0, .13, .13, 1.3, .7, sun);
      if (q.rest > .04) for (const e of [-.10, .10]) spot(Shade.BOX, q.x, y, q.z, c, s, e, -.04, .045, .13, .10, q.rest, sun);
    };
    const TYRES = [[-.815, -1.2605, .118, .062], [.815, -1.2605, .118, .062], [-.791, 1.1895, .148, .070], [.791, 1.1895, .148, .070]]; let fleet, player, body = null, plan = null;
    const F = { x: 0.1, z: 0.1, rx: 0.1, rz: 0.1, sx: 0.1, sz: 0.1, lit: 0.1 }, HT = new Float32Array(70), HU = new Float32Array(70);
    const lay = (cx, cz, hx, hz, g, nx, nz, foot) => { // a sheet of nx by nz pieces under the player's car, each corner on the ground where it lies
      const X = hx + g, Z = hz + g, { x, z, rx, rz } = F; for (let j = 0, k = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const p = cx - X + 2 * X * i / nx, q = cz - Z + 2 * Z * j / nz; HT[k++] = City.ground(x + rx * p - rz * q, z + rz * p + rx * q) + .012; }
      // at a kerb the sheet lies on the upper edge: otherwise the stone looks through it, bright
      if (!foot) { const w = nx + 1; HU.set(HT); for (let j = 0, k = 0; j <= nz; j++) for (let i = 0; i < w; i++, k++) { let h = HU[k]; const up = o => { const d = HU[o] - HU[k]; if (d > .03 && d < .3 && HU[o] > h) h = HU[o]; }; if (i) up(k - 1); if (i < nx) up(k + 1); if (j) up(k - w); if (j < nz) up(k + w); HT[k] = h; } }
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { let o = n * 40; n++; for (let c = 0; c < 4; c++, o += 10) { const u = i + (c === 1 || c === 2 ? 1 : 0), v = j + (c > 1 ? 1 : 0), p = -X + 2 * X * u / nx, q = -Z + 2 * Z * v / nz; D[o] = x + rx * (cx + p) - rz * (cz + q); D[o + 1] = HT[v * (nx + 1) + u]; D[o + 2] = z + rz * (cx + p) + rx * (cz + q); D[o + 3] = p; D[o + 4] = q; D[o + 5] = hx; D[o + 6] = hz; D[o + 7] = F.sx; D[o + 8] = F.sz; D[o + 9] = foot ? 40 : F.lit; } }
    };
    const planOf = L => { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const q of L) { const b = q.mesh.aabb; x0 = Math.min(x0, b.center.x - b.halfExtents.x); x1 = Math.max(x1, b.center.x + b.halfExtents.x); z0 = Math.min(z0, b.center.z - b.halfExtents.z); z1 = Math.max(z1, b.center.z + b.halfExtents.z); } return [x0, x1, z0, z1]; };
    return c => {
      n = 0; fleet = fleet || app.root.findByName('fleet'); player = player || app.root.findByName('player');
      if (player && !body) { const b = player.findByName('body'); if (b && b.render && b.render.meshInstances[0]) { body = b; plan = planOf(b.render.meshInstances.slice(0, 1)); } }
      if (body) { // laid on the road point by point, not on the body: a squatting car would push one end of it into the road, and at a kerb one flat sheet would hang in the air
        const S = Sky.sunDir, M = body.getWorldTransform().data, l = Math.hypot(M[0], M[2]) || 1, rx = M[0] / l, rz = M[2] / l, x = M[12], z = M[14], sx = (rx * S[0] + rz * S[2]) / S[1], sz = (-rz * S[0] + rx * S[2]) / S[1];
        F.x = x; F.z = z; F.rx = rx; F.rz = rz; F.sx = sx; F.sz = sz; F.lit = lit(x, z); lay(0, -.02, .925, 2.13, .8, 6, 9, 0); for (let i = 0; i < 4; i++) { const t = TYRES[i]; lay(t[0], t[1], t[2], t[3], .13, 1, 1, 1); }
      }
      if (fleet) for (const g of fleet.children) { const a = g.enabled && g.render && g.render.meshInstances[0]; if (!a || !a.instancingData) continue; const B = g.plan || (g.plan = planOf(g.render.meshInstances)); if (B[0] === B[1]) continue; let last = null; for (const q of g.render.meshInstances) { /* two lists: what is whole, and what is dissolving into another level just now. Without the second the road under a car lit up for a quarter of a second */ const b = q.instancingData.vertexBuffer; if (b === last) continue; last = b; const M = b.storage, k = q.instancingCount * Wear.ROW; for (let m = 0; m < k; m += Wear.ROW) { const far = (M[m + 12] - c.x) ** 2 + (M[m + 14] - c.z) ** 2; if (M[m + 3] >= 0 && far < 48400) quad(M, m, B[0], B[1], B[2], B[3], far < 3600 ? .03 : .03 + (Math.sqrt(far) - 60) * .0006); } } } // far cars too, a little higher, or they stand on stilts
      if (window.Trains && Trains.ready) for (let i = 0; i < Trains.under.n; i++) quad(Trains.under[i], 0, -1.24, 1.24, -10.9, 0, .03); // a tram's section, from the joint to its front
      Shade.look(c.x);
      if (typeof Sim !== 'undefined' && Sim.peds) for (const q of Sim.peds) if (q.on && (q.x - c.x) ** 2 + (q.z - c.z) ** 2 < 3400) person(q);
      mesh.primitive[0].count = n * 6; if (n) vb.unlock(0, n * 160); e.enabled = n > 0;
    };
  }

  // ---------- city map: the sun does not move, so the shadow of every roof can be swept once and then read at any distance
  function* cityMap(app, small) {
    const yes = app.root.findByName('yes'), mis = yes ? yes.render.meshInstances : [], roofs = mis.filter(m => m.material === City.mats.roof), leaves = mis.filter(m => m.material === City.mats.leaf), RS = small ? 1.5 : 1.15; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; const geo = m => { const p = [], i = []; m.mesh.getPositions(p); m.mesh.getIndices(i); return [p, i]; }, R = roofs.map(geo);
    for (const [p] of R) for (let i = 0; i < p.length; i += 3) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); z0 = Math.min(z0, p[i + 2]); z1 = Math.max(z1, p[i + 2]); } if (x1 < x0) { x0 = z0 = -10; x1 = z1 = 10; } x0 -= 60; x1 += 120; z0 -= 50; z1 += 50;
    const W = Math.ceil((x1 - x0) / RS), D = Math.ceil((z1 - z0) / RS), B = new Float32Array(W * D).fill(-50), T = new Float32Array(W * D).fill(-50), HB = new Float32Array(W * D).fill(-50), HT = new Float32Array(W * D).fill(-50);
    for (const [p, I] of R) for (let t = 0; t < I.length; t += 3) { if (t % 96 === 0) yield; const [a, b, c] = [I[t] * 3, I[t + 1] * 3, I[t + 2] * 3], ax = (p[a] - x0) / RS, az = (p[a + 2] - z0) / RS, bx = (p[b] - x0) / RS, bz = (p[b + 2] - z0) / RS, cx = (p[c] - x0) / RS, cz = (p[c + 2] - z0) / RS, y = p[a + 1], ar = (bx - ax) * (cz - az) - (cx - ax) * (bz - az); if (Math.abs(ar) < 1e-6) continue; for (let j = Math.max(0, Math.ceil(Math.min(az, bz, cz) - .5)); j + .5 <= Math.max(az, bz, cz) && j < D; j++) for (let i = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - .5)); i + .5 <= Math.max(ax, bx, cx) && i < W; i++) { const u = ((bx - ax) * (j + .5 - az) - (i + .5 - ax) * (bz - az)) / ar, w = ((i + .5 - ax) * (cz - az) - (cx - ax) * (j + .5 - az)) / ar; if (u >= -.001 && w >= -.001 && u + w <= 1.001 && y > B[j * W + i]) B[j * W + i] = y; } }
    R.length = 0; for (const m of roofs) City.drop(m.mesh);
    for (const m of leaves) { yield; const p = geo(m)[0]; for (let i = 0; i < p.length; i += 6) { const a = Math.floor((p[i] - x0) / RS), b = Math.floor((p[i + 2] - z0) / RS); if (a > 0 && b > 0 && a < W - 1 && b < D - 1) for (const o of [0, 1, -1, W, -W]) { const k = b * W + a + o; if (p[i + 1] > T[k]) T[k] = p[i + 1]; } } City.drop(m.mesh); }
    const slope = SUN[2] / -SUN[0], drop = RS / -SUN[0] * SUN[1]; for (let k = -Math.ceil(Math.abs(slope) * W) - 1; k < D + Math.abs(slope) * W + 1; k++) { if (!(k & 63)) yield; let b = -50, t = -50; for (let i = 0; i < W; i++) { const j = Math.round(k - slope * i); b -= drop; t -= drop; if (j < 0 || j >= D) { b = t = -50; continue; } const q = j * W + i; if (B[q] > b) b = B[q]; if (T[q] > t) t = T[q]; HB[q] = b; HT[q] = t; } }
    // Keep compact height grids (3 mm a step, 4 bytes a point) so switching the sun's hour can re-sweep shadows in place with zero extra GPU memory. In steps of 0.7 m a roof threw its shade up to 2.5 m off under the low sun
    const encH = y => y <= -10 ? 0 : Math.max(1, Math.min(65535, Math.round((y + 10) * 360))), BH = new Uint16Array(W * D), TH = new Uint16Array(W * D);
    for (let i = 0; i < W * D; i++) { BH[i] = encH(B[i]); TH[i] = encH(T[i]); }
    City.free(B); City.free(T);
    const CS = 6, cw = Math.ceil(W * RS / CS) + 1, cd = Math.ceil(D * RS / CS) + 1, V = new Float32Array(cw * cd), GY = new Float32Array(cw * cd); for (let j = 0; j < cd; j++) for (let i = 0; i < cw; i++) { if (!i && !(j & 15)) yield; const x = x0 + i * CS, z = z0 + j * CS; GY[j * cw + i] = City.h(x, z); V[j * cw + i] = Light.tint(x, z); }
    const lerpC = (A, i, j) => { const u = Math.min(cw - 1.001, i * RS / CS), v = Math.min(cd - 1.001, j * RS / CS), a = u | 0, b = v | 0, q = b * cw + a; return mix(mix(A[q], A[q + 1], u - a), mix(A[q + cw], A[q + cw + 1], u - a), v - b); }, half = pc.FloatPacking.float2Half, out = new Uint16Array(W * D * 4);
    for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) { if (!i && !(j & 31)) yield; const k = j * W + i; out[k * 4] = half(HB[k]); out[k * 4 + 1] = half(HT[k]); out[k * 4 + 2] = half(lerpC(V, i, j)); out[k * 4 + 3] = half(lerpC(GY, i, j)); }
    Sky.forget = () => { City.free(HB); Sky.shadeAt = Sky.forget = null; }; Sky.shadeAt = (x, y, z) => { const i = Math.floor((x - x0) / RS), j = Math.floor((z - z0) / RS); return i < 0 || j < 0 || i >= W || j >= D || HB[j * W + i] < y ? 1 : 0; };
    const makeSunny = (hb, ht) => { const q = Math.max(1, Math.round(3 / RS)), w = Math.ceil(W / q), d = Math.ceil(D / q), a = new Uint8Array(w * d); for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) { const k = Math.min(D - 1, j * q) * W + Math.min(W - 1, i * q), y = City.h(x0 + i * q * RS, z0 + j * q * RS) + 1.2; a[j * w + i] = hb[k] < y ? ht[k] < y ? 255 : 120 : 0; }
      return (x, z) => { const i = Math.floor((x - x0) / RS / q), j = Math.floor((z - z0) / RS / q); return i < 0 || j < 0 || i >= w || j >= d ? 1 : a[j * w + i] / 255; }; };
    Sky.sunny = makeSunny(HB, HT); // 1 in the sun, 0 in the shade of a building, between under a tree
    const tex = Tex.sent(new pc.Texture(app.graphicsDevice, { name: 'cityshade', width: W, height: D, format: pc.PIXELFORMAT_RGBA16F, mipmaps: false, minFilter: pc.FILTER_LINEAR, magFilter: pc.FILTER_LINEAR, addressU: pc.ADDRESS_CLAMP_TO_EDGE, addressV: pc.ADDRESS_CLAMP_TO_EDGE, levels: [out] })); for (const a of [HT, V]) City.free(a);
    Sky.sweep = (S, tint = Light.tint) => {
      const hb = new Float32Array(W * D).fill(-50), ht = new Float32Array(W * D).fill(-50), sl = S[2] / -S[0], dr = RS / -S[0] * S[1];
      for (let k = -Math.ceil(Math.abs(sl) * W) - 1; k < D + Math.abs(sl) * W + 1; k++) {
        let b = -50, t = -50;
        for (let i = 0; i < W; i++) {
          const j = Math.round(k - sl * i);
          b -= dr; t -= dr;
          if (j < 0 || j >= D) { b = t = -50; continue; }
          const q = j * W + i, bv = BH[q] ? BH[q] / 360 - 10 : -50, tv = TH[q] ? TH[q] / 360 - 10 : -50;
          if (bv > b) b = bv;
          if (tv > t) t = tv;
          hb[q] = b; ht[q] = t;
        }
      }
      const V2 = new Float32Array(cw * cd);
      for (let j = 0; j < cd; j++) for (let i = 0; i < cw; i++) V2[j * cw + i] = tint(x0 + i * CS, z0 + j * CS);
      const buf = tex.lock(); // the texture's own store: the engine does not look at a list put in `levels` afterwards and sent nothing but noughts, so the whole city lay in blue shade
      for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) { const k = j * W + i; buf[k * 4] = half(hb[k]); buf[k * 4 + 1] = half(ht[k]); buf[k * 4 + 2] = half(lerpC(V2, i, j)); buf[k * 4 + 3] = half(lerpC(GY, i, j)); }
      tex.unlock(); Tex.sent(tex);
      Sky.sunny = makeSunny(hb, ht);
    };
    return { tex, rect: [x0, z0, 1 / (W * RS), 1 / (D * RS)], mb: W * D * 8 / 1e6 };
  }

  Sky.cityMap = cityMap; // for the tests

  // ---------- light from the sky, the lit and shaded walls of a street, and the ground
  Sky.faces = function* () {
    const N = 128, half = pc.FloatPacking.float2Half, dirs = [(u, v) => [1, -v, -u], (u, v) => [-1, -v, u], (u, v) => [u, 1, v], (u, v) => [u, -1, -v], (u, v) => [u, -v, 1], (u, v) => [-u, -v, -1]], wall = [.40, .36, .31], road = [.17, .165, .155], amb = c => skyLight[c] * .62 + SUNLIGHT[c] * .055, faces = [];
    for (const f of dirs) {
      yield; const a = new Uint16Array(N * N * 4); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const d = f((i + .5) / N * 2 - 1, (j + .5) / N * 2 - 1), l = Math.hypot(...d), x = d[0] / l, y = d[1] / l, z = d[2] / l, az = Math.atan2(z, x), o = Sky.seen(x, Math.max(y, .001), z), e = Math.atan2(y, Math.hypot(x, z)) / RAD, q = Math.abs(Math.sin(az * 2)), roof = 9 + 13 * q + 3 * Math.sin(az * 7 + 1) + 2 * Math.sin(az * 17);
        const facing = Math.max(0, -(Math.abs(x) > Math.abs(z) ? Math.sign(x) * SUN[0] : Math.sign(z) * SUN[2])), sunny = facing * step(-6, 10, e), W = c => wall[c] * (amb(c) * .85 + SUNLIGHT[c] * sunny * .62) * (.88 + .12 * Math.sin(az * 23)), F = c => road[c] * (amb(c) + SUNLIGHT[c] * SUN[1] * .42), t = step(roof - 2, roof + 2, e), g = step(-14, -3, e);
        const k = (j * N + i) * 4, q3 = shadeTint([0, 1, 2].map(c => Math.min(6, mix(mix(F(c), W(c), g), o[c], t))), 1.1, .85); for (let c = 0; c < 3; c++) a[k + c] = half(q3[c]); a[k + 3] = half(1);
      } faces.push(a);
    }
    return faces;
  };
  // Working it out takes the graphics chip some 60 million looks at the picture and half a dozen shaders of its own, so the finished mirror picture comes with the game:
  // mirror.json, read back from the chip by scripts/light/mirror.py; run that again after a change here or in the sky (npm test compares). Without the file it is worked out as before.
  const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/', get = async n => { for (let i = 0; ; i++) try { const r = await fetch(n); if (!r.ok) throw new Error(n + ' ' + r.status); return await r.json(); } catch (e) { if (i > 1) { console.warn(n + ' did not load'); return null; } await new Promise(r => setTimeout(r, 600 << i)); } };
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
  Sky.mirror = undefined; if (typeof fetch === 'function') get('mirror.json').then(d => { Sky.mirror = d || null; }); else Sky.mirror = null;
  function* baked(app) {
    while (Sky.mirror === undefined) yield; const M = Sky.mirror, E = pc.ADDRESS_CLAMP_TO_EDGE; Sky.mirror = null; if (!M) return false;
    const levels = []; for (let L = 0; L < 8; L++) { const n = 128 >> L, a = new Uint8Array(n * n * 24); if (M.d[L]) for (let c = 0; c < 4; c++) yield* plane(bytes(M.d[L][c]), n, n * 6, a, 4, c, 1); levels.push(Array.from({ length: 6 }, (_, f) => a.subarray(n * n * 4 * f, n * n * 4 * (f + 1)))); }
    const cube = Tex.sent(new pc.Texture(app.graphicsDevice, { name: 'sky mirror', cubemap: true, width: 128, height: 128, format: pc.PIXELFORMAT_RGBA8, mipmaps: true, minFilter: pc.FILTER_LINEAR_MIPMAP_LINEAR, magFilter: pc.FILTER_LINEAR, addressU: E, addressV: E, levels })); cube.keep = true; app.graphicsDevice.scope.resolve('sky_env').setValue(cube);
    // the engine must know that there is an atlas, which decides the text of the shaders; none of them looks at it
    app.scene.envAtlas = new pc.Texture(app.graphicsDevice, { name: 'envAtlas', width: 4, height: 4, format: pc.PIXELFORMAT_RGBA8, type: pc.TEXTURETYPE_RGBP, projection: pc.TEXTUREPROJECTION_EQUIRECT, addressU: E, addressV: E, mipmaps: false, levels: [new Uint8Array(64)] }); app.scene.skyboxIntensity = 1; app.scene.exposure = 1; return true;
  }
  function* environment(app) {
    if (yield* baked(app)) return; const N = 128, faces = yield* Sky.faces();
    const t = new pc.Texture(app.graphicsDevice, { name: 'sky', cubemap: true, width: N, height: N, format: pc.PIXELFORMAT_RGBA16F, mipmaps: false, addressU: pc.ADDRESS_CLAMP_TO_EDGE, addressV: pc.ADDRESS_CLAMP_TO_EDGE, levels: [faces] }), src = pc.EnvLighting.generateLightingSource(t); yield; const atlas = pc.EnvLighting.generateAtlas(src); src.destroy(); t.destroy(); mirrors(app.graphicsDevice, atlas); app.scene.envAtlas = atlas; app.scene.skyboxIntensity = 1; app.scene.exposure = 1;
  }

  // the engine's atlas (sharp, then five steps of blur) laid out as a cube: side 128 sharp, 64 ... 4 blurred. Colours as roots, with a shared factor in alpha
  function mirrors(dev, atlas) {
    const cube = new pc.Texture(dev, { name: 'sky mirror', cubemap: true, width: 128, height: 128, format: pc.PIXELFORMAT_RGBA8, mipmaps: true, minFilter: pc.FILTER_LINEAR_MIPMAP_LINEAR, magFilter: pc.FILTER_LINEAR, addressU: pc.ADDRESS_CLAMP_TO_EDGE, addressV: pc.ADDRESS_CLAMP_TO_EDGE }), set = (n, v) => dev.scope.resolve(n).setValue(v); cube.keep = true;
    const decode = { rgbp: 'c.rgb * (8.0 - 7.0 * c.a) * c.rgb * (8.0 - 7.0 * c.a)', rgbm: '64.0 * c.a * c.a * c.rgb * c.rgb', rgbe: 'c.rgb * exp2(c.a * 255.0 - 128.0)' }[atlas.encoding] || 'c.rgb';
    const shader = pc.ShaderUtils.createShader(dev, { uniqueName: 'skyMirrors', attributes: { aPosition: pc.SEMANTIC_POSITION }, vertexGLSL: 'attribute vec2 aPosition; void main(void) { gl_Position = vec4(aPosition, 0.0, 1.0); }', fragmentGLSL: `
      uniform sampler2D sky_atlas; uniform vec4 sky_side;
      void main(void) {
        vec2 q = gl_FragCoord.xy / sky_side.y * 2.0 - 1.0; float f = sky_side.x, L = sky_side.z, t = exp2(-L);
        vec3 d = f < 0.5 ? vec3(1.0, -q.y, -q.x) : f < 1.5 ? vec3(-1.0, -q.y, q.x) : f < 2.5 ? vec3(q.x, 1.0, q.y) : f < 3.5 ? vec3(q.x, -1.0, -q.y) : f < 4.5 ? vec3(q.x, -q.y, 1.0) : vec3(-q.x, -q.y, -1.0); d = normalize(d) * vec3(-1.0, 1.0, 1.0);
        vec2 uv = vec2(atan(d.x, d.z) / 6.2831853 + 0.5, 0.5 - asin(clamp(d.y, -1.0, 1.0)) / 3.14159265); vec4 r = L < 0.5 ? vec4(0.0, 0.0, 1.0, 0.5) : vec4(0.0, 1.0 - t, t, t * 0.5);
        vec4 c = texture2DLod(sky_atlas, mix(r.xy + 1.0 / 512.0, r.xy + r.zw - 1.0 / 512.0, uv), 0.0); vec3 g = sqrt(max(vec3(0.0), ${decode})); float m = clamp(max(g.r, max(g.g, g.b)), 1.0, 8.0), v = ceil((1.0 - (m - 1.0) / 7.0) * 255.0) / 255.0; gl_FragColor = vec4(g / (8.0 - 7.0 * v), v);
      }` });
    dev.setBlendState(pc.BlendState.NOBLEND); set('sky_atlas', atlas); for (let L = 0; L < 6; L++) for (let f = 0; f < 6; f++) { const rt = new pc.RenderTarget({ name: 'skyMirror', colorBuffer: cube, face: f, mipLevel: L, depth: false, samples: 1 }); set('sky_side', [f, 128 >> L, L, 0]); pc.drawQuadWithShader(dev, rt, shader); rt.destroy(); } set('sky_env', cube);
  }

  // The texts for light, haze and reflections that every shader of the game takes over, and the settings of the scene. They need nothing of the city, and they must stand before the
  // first material is made: look.js copies some of them at that moment. main.js calls this before anything else
  let told = null; Sky.texts = app => {
    if (told === app) return; told = app; const chunks = pc.ShaderChunks.get(app.graphicsDevice, pc.SHADERLANGUAGE_GLSL), fit = fogFit();
    chunks.set('fogPS', FOG); chunks.set('tonemappingAces2PS', TONE); chunks.set('shadowPCF5PS', PCF); chunks.set('ambientPS', MAP + Light.DECL + `
      #ifdef LT_FREE
        #define skyOpen(p, n) cityFree(p, n)
      #else
        #define skyOpen(p, n) cityLightAt(p, n) // look.js multiplies this very text by the shade on a car's own body
      #endif
      uniform float lt_dark;
      uniform highp vec4 beam_origin;
      uniform highp vec4 beam_axis;
      uniform highp vec4 beam_across;
      vec3 dippedBeam(vec3 p, vec3 n) {
        vec3 ray = p - beam_origin.xyz;
        float f = dot(ray, beam_axis.xyz);
        if (f <= 0.05 || f >= 64.0) return vec3(0.0);
        float side = dot(ray, beam_across.xyz);
        float drop = -dot(ray, cross(beam_across.xyz, beam_axis.xyz));
        // A low cut toward opposing traffic and a wider spread onto the right verge.
        float cut = mix(0.014, 0.004, smoothstep(-0.02, 0.14, side / f));
        float down = drop / f;
        // Keep a finite penumbra on nearby bodywork instead of painting a thin stripe.
        float edge = 0.125 * (1.0 - smoothstep(3.0, 12.0, f)) / f;
        float lobe = smoothstep(cut - 0.019 - edge, cut + 0.016 + edge, down) * (1.0 - smoothstep(0.08, 0.34, down));
        float spread = 0.46 + f * 0.235;
        vec2 u = (vec2(side - 0.027 * f) + vec2(0.632, -0.632)) / spread;
        vec2 v = u * u;
        vec2 lamps = vec2(beam_axis.w, beam_across.w) / (1.0 + v * (1.8 + v));
        float reach = 1.0 - smoothstep(40.0, 64.0, f);
        float d2 = max(0.01, dot(ray, ray)), facing = max(0.0, -dot(ray,n) * inversesqrt(d2));
        float intensity = 4800.0 / (d2 + 170.0) * (lamps.x + lamps.y) * lobe * reach;
        float e = intensity * facing;
        float knee = 0.24 + 0.40 * (1.0 - abs(n.y)) * (1.0 - smoothstep(5.0, 15.0, f));
        return vec3(1.0, 0.96, 0.87) * (e / (1.0 + knee * e));
      }
      void addAmbient(vec3 worldNormal) {
        #ifndef LT_WEATHER
          ltC = skyCity(vPositionW, dVertexNormalW); // light.js has read it already for walls that show weather
        #endif
        #if LIT_AMBIENT_SOURCE == ENVALATLAS
          // the shade is lifted (light.js), but black paint, tyres and doorways stay black in it
          float ltTone = max(litArgs_albedo.r, max(litArgs_albedo.g, litArgs_albedo.b));
          dDiffuseLight += processEnvironment(skyOpen(vPositionW, worldNormal)) * vec3(0.93, 1.0, 1.11) * mix(lt_dark, 1.0, smoothstep(0.02, 0.08, ltTone));
          if (beam_origin.w > 0.0) dDiffuseLight += dippedBeam(vPositionW, worldNormal);
        #else
          dDiffuseLight += light_globalAmbient;
        #endif
      }
      #undef skyOpen`);
    // what rough and shiny surfaces mirror: a small cube picture whose copies get blurrier step by step (mirrors(), below), so one read does the work of the engine's three or four from
    // a flat atlas with two arcs worked out for each spot
    chunks.set('reflectionEnvPS', MAP + Light.DECL + `
      uniform samplerCube sky_env;
      uniform float material_reflectivity;
      vec3 calcReflection(vec3 r, float gloss) { vec4 t = textureLod(sky_env, r, saturate(1.0 - gloss) * 5.0); vec3 c = t.rgb * (8.0 - 7.0 * t.a); return (processEnvironment(c * c) * ltOpen + ltBack) * mix(0.25, 1.0, smoothstep(0.15, 0.55, gloss)); } // what a matt thing mirrors is in its colour already: counted twice, black paint in the shade is grey
      void addReflection(vec3 r, float gloss) { dReflection += vec4(calcReflection(r, gloss), material_reflectivity); }`);
    // At a flat angle everything turns shiny: a road ahead under a low sun glares, painted steel catches the sky. The engine leaves both out: whatever is no metal mirrors no more there
    // than seen straight on, and its sun (Blinn's) forgets that at a flat angle fewer of the small facets hide each other. Straight on nothing changes
    chunks.set('fresnelSchlickPS', `
      float pow5(float x) { float x2 = x * x; return x2 * x2 * x; }
      vec3 getFresnel(float cosTheta, float gloss, vec3 specularity) { return specularity + (max(0.8 * gloss * min(vec3(1.0), specularity * 25.0), specularity) - specularity) * pow5(1.0 - saturate(cosTheta)); }`);
    chunks.set('lightSpecularBlinnPS', `
      float getLightSpecular(vec3 h, vec3 reflDir, vec3 worldNormal, vec3 viewDir, vec3 lightDirNorm, float gloss, mat3 tbn) {
        if (dAtten <= 0.0) return 0.0; // in the shade there is no glint to work out
        float p = exp2(gloss * 11.0), a = 2.0 / (p + 2.0), nh = max(dot(worldNormal, h), 0.0), nv = max(dot(worldNormal, viewDir), 0.0), nl = max(dot(worldNormal, -lightDirNorm), 0.0);
        return pow(nh, p) / a * 0.5 / max(nl * sqrt(mix(nv * nv, 1.0, a)) + nv * sqrt(mix(nl * nl, 1.0, a)), 0.01);
      }`);
    app.scene.sky.enabled = false; app.scene.fog.type = pc.FOG_LINEAR; app.scene.fog.start = 0; app.scene.fog.end = 9000; app.scene.fog.color = new pc.Color(...[0, 1, 2].map(c => enc(fit[0][c]) / 255)); app.scene.ambientLight = new pc.Color(0, 0, 0);
  };

  // What the sky is on its own: its colours, tables and pictures, what shiny things mirror of it, and the baked light. main.js runs this while the city is worked out; Sky.build does it if nobody has
  let begun = null; Sky.early = function* (app) {
    if (begun === app) return; begun = app; Sky.texts(app); const dev = app.graphicsDevice, set = (n, v) => dev.scope.resolve(n).setValue(v), fit = fogFit();
    set('sky_f0', fit[0]); set('sky_f1', fit[1]); set('sky_f2', fit[2]); set('sky_sun', [...SUN, HAZE]); set('sky_far', 950); set('sky_sunRGB', SUNLIGHT); set('sky_amb', shadeTint(skyLight)); set('sky_ground', farGround); set('sky_L', SUN); set('sky_wind', [0, 0]);
    const lut = new Uint16Array(NA * NE * 2 * 4); [tinted(LR), tinted(LM, 1)].forEach((T, h) => { for (let k = 0; k < NA * NE; k++) for (let c = 0; c < 4; c++) lut[(h * NA * NE + k) * 4 + c] = pc.FloatPacking.float2Half(c < 3 ? T[k * 3 + c] : 1); });
    set('sky_lut', new pc.Texture(dev, { name: 'skylut', width: NA, height: NE * 2, format: pc.PIXELFORMAT_RGBA16F, mipmaps: false, minFilter: pc.FILTER_LINEAR, magFilter: pc.FILTER_LINEAR, addressU: pc.ADDRESS_CLAMP_TO_EDGE, addressV: pc.ADDRESS_CLAMP_TO_EDGE, levels: [lut] })); yield; Far.cirrus(app, set); yield; yield* environment(app); yield; yield* Light.build(app); { const l = .2126 * SUNLIGHT[0] + .7152 * SUNLIGHT[1] + .0722 * SUNLIGHT[2]; Light.shade(dev, shadeTint(skyLight), SUNLIGHT.map(v => mix(l, v, .85) * 1.5)); } /* the same white balance takes its share of the sun's warmth out of the light thrown back */ { const o = [0, 0, 0], q = el => { const s = [0, 0, 0]; for (let i = 0; i < 12; i++) { const a = i / 12 * 6.2832; clear(Math.cos(el) * Math.cos(a), Math.sin(el), Math.cos(el) * Math.sin(a), o, seenAs(Math.sin(el)), seenAs(Math.sin(el), 1)); for (let c = 0; c < 3; c++) s[c] += Math.min(2.2, o[c]) / 12; } return s; }; set('lt_hor', q(.06)); set('lt_zen', q(1.0)); Light.sky = [q(.06), q(1)]; } yield;
  };

  Sky.build = function* (app, { small }) { // a generator, run by main.js in small steps while loading
    const t0 = performance.now();
    const dev = app.graphicsDevice, set = (n, v) => dev.scope.resolve(n).setValue(v), chunks = pc.ShaderChunks.get(dev, pc.SHADERLANGUAGE_GLSL), fit = fogFit();
    yield* Sky.early(app);
    yield* Light.probes(dev);
    const t1 = performance.now(), map = yield* cityMap(app, small), t2 = performance.now(); set('sky_city', map.tex); set('sky_cityR', map.rect); Light.surfaces(City.mats, dev); if (window.Plants && Plants.lit) Plants.lit(chunks); yield; Sky.stats = { parts: [t1 - t0, t2 - t1, performance.now() - t2].map(Math.round), mapMB: map.mb, SUNLIGHT, skyLight, amb: shadeTint(skyLight), farGround, fit };

    Sky.stats.ms = performance.now() - t0; const m = Math.max(...SUNLIGHT), sun = new pc.Entity('sun'); sun.addComponent('light', { type: 'directional', color: new pc.Color(...SUNLIGHT.map(v => enc(v / m) / 255)), intensity: m, castShadows: true, shadowDistance: small ? 58 : 85, shadowResolution: 2048, shadowBias: .02, normalOffsetBias: .02, shadowType: pc.SHADOW_PCF5_16F, numCascades: 1 });
    sun.lookAt(-SUN[0], -SUN[1], -SUN[2]); sun.rotateLocal(90, 0, 0); app.root.addChild(sun);

    const mat = (n, v, f, at) => { const q = new pc.ShaderMaterial({ uniqueName: n, vertexGLSL: v, fragmentGLSL: f, attributes: at }); q.cull = pc.CULLFACE_NONE; q.depthWrite = false; q.update(); return q; }, add = (n, mesh, q, o) => { const mi = new pc.MeshInstance(mesh, q); mi.cull = false; mi.drawOrder = o; const e = new pc.Entity(n); e.addComponent('render', { meshInstances: [mi], castShadows: false, receiveShadows: false, layers: [pc.LAYERID_SKYBOX] }); app.root.addChild(e); return e; };
    const box = new pc.Mesh(dev), s = 10; box.setPositions([-s, -s, -s, s, -s, -s, s, s, -s, -s, s, -s, -s, -s, s, s, -s, s, s, s, s, -s, s, s]); box.setIndices([0, 1, 2, 0, 2, 3, 5, 4, 7, 5, 7, 6, 4, 0, 3, 4, 3, 7, 1, 5, 6, 1, 6, 2, 3, 2, 6, 3, 6, 7, 4, 5, 1, 4, 1, 0]); box.update();
    const dome = add('dome', box, mat('skyDome', VS, FS, { aPosition: pc.SEMANTIC_POSITION }), 0), line = mat('farTower', Far.VS, Far.FS(HAZEFN, GRAIN), { aPosition: pc.SEMANTIC_POSITION, aNormal: pc.SEMANTIC_NORMAL, aColor: pc.SEMANTIC_COLOR, aFront: pc.SEMANTIC_TEXCOORD0, aKind: pc.SEMANTIC_TEXCOORD1, aGlass: pc.SEMANTIC_TEXCOORD2 });
    line.cull = pc.CULLFACE_BACK; line.depthWrite = true; line.setParameter('far_high', Sky.seen(-.2, .55, .8)); line.setParameter('far_fronts', yield* Far.fronts(app)); line.update(); yield; add('skyline', yield* Far.towers(app), line, 1); yield;

    // Shadow map: a box fixed in size and snapped to whole texels, laid ahead of the camera, so edges never crawl. It is long
    // along the sun's azimuth because low sun flattens the ground in that direction. Beyond it the city map takes over.
    const ground = contacts(app), bounds = new pc.BoundingBox(); let far = 0;
    Sky.aim = S => {
      Sky.sunDir = S;
      sun.setPosition(0, 0, 0);
      sun.lookAt(-S[0], -S[1], -S[2]);
      sun.rotateLocal(90, 0, 0);
      set('sky_L', S);
      set('pl_sun', S);
      if (window.Ground && Ground.mats && Ground.mats.road) Ground.mats.road.setParameter('gd_sun', S);
      if (window.OwnShade && OwnShade.aim) OwnShade.aim(S);
      if (window.City && City.seen && City.seen.resetSun) City.seen.resetSun();
    };
    app.on('framerender', () => {
      const cam = app.systems.camera.cameras[0]; if (!cam) return;
      const S = Sky.sunDir, SH = Math.hypot(S[0], S[2]), hx = -S[0] / SH, hz = -S[2] / SH;
      const c = cam.entity.getPosition(), f = cam.entity.forward, l = Math.hypot(f.x, f.z) || 1, H = sun.light.shadowDistance * .50, a = (f.x * hx + f.z * hz) / l, b = (-f.x * hz + f.z * hx) / l;
      const u = a * H * 1.55, v = b * H * .64, y = City.h(c.x, c.z) + H * .22, m = bounds.center;
      m.set(c.x + hx * u - hz * v, y, c.z + hz * u + hx * v);
      { const z = -(m.x * S[0] + m.y * S[1] + m.z * S[2]), k = Math.ceil(z / 24) * 24 - z; m.x -= S[0] * k; m.y -= S[1] * k; m.z -= S[2] * k; } // the depth range moves in steps of 24 m along the light: were it to slide, the rounding of depths would make leaf shadows crawl
      // The engine asks for a box along the axes of the world and makes the map as wide as that box looks from the sun. This one looks 2 H wide and high whatever the direction, and is as deep as it can be:
      // on the ground 2 H across the light and more than twice that along it
      if (Math.abs(hz) < .25) { const ez = H / Math.abs(hx); bounds.halfExtents.set(0, Math.max(0, (H - Math.abs(hz) * S[1] * ez) / SH), ez); }
      else { const ex = H / Math.abs(hz); bounds.halfExtents.set(ex, Math.max(0, (H - Math.abs(hx) * S[1] * ex) / SH), 0); }
      sun.light.shadowBounds = bounds; app.fire('look', bounds); OwnShade.draw(); ground(c); if (far !== cam.farClip) set('sky_far', far = cam.farClip); // 'look': main.js picks what this view and this shadow box need
    });
    let time = 0; const wind = [0, 0]; return { sun, dome, get sunDir() { return Sky.sunDir; }, update(c, dt) { time += dt; wind[0] = time * .00022; wind[1] = time * .00009; set('sky_wind', wind); } };
  };
}
