// Sky, sun, haze and image-based light for 22 December, 14:30 PST, San Francisco. Everything here comes from one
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
  // Azimuth 214.5 deg, altitude 20.3 deg (+0.05 refraction). geo.py's axes: +x points to azimuth 45.19, +z to 135.19.
  const ALT = 20.38 * RAD, AZ = 214.54, AX = 45.19, SUN = [Math.cos(ALT) * Math.cos((AZ - AX) * RAD), Math.sin(ALT), Math.cos(ALT) * Math.cos((AZ - AX - 90) * RAD)], SUNH = Math.hypot(SUN[0], SUN[2]);

  // ---------- atmosphere (red, green, blue at 680, 550, 440 nm); clear winter air with a light haze
  const RG = 6371e3, RT = 6451e3, HR = 8000, HM = 1200, AOD = .07, G = .76, BR = [5.8e-6, 13.5e-6, 33.1e-6], BO = [.65e-6, 1.88e-6, .085e-6], BM = [680, 550, 440].map(l => AOD * Math.pow(l / 550, -1.2) / HM);
  // camera: exposure of the sunlight, and white balance most of the way to neutral for sun + sky together
  const EXPO = 7.2, WB = [.86, 1.02, 1.20], K = WB.map(v => v * EXPO), HAZE = 2.3e-4; // HAZE: extinction per metre, the clear air after rain, about 17 km
  const phaseR = c => .75 * (1 + c * c) / (4 * Math.PI), phaseM = c => 3 / (8 * Math.PI) * (1 - G * G) * (1 + c * c) / ((2 + G * G) * Math.pow(1 + G * G - 2 * G * c, 1.5));
  const NA = 48, NE = 32, LR = new Float32Array(NA * NE * 3), LM = new Float32Array(NA * NE * 3); // sky tables: azimuth from the sun 0..180, elevation 0..90 (squared spacing)
  let SUNLIGHT;
  {
    const NH = 28, NM = 48, TT = new Float32Array(NH * NM * 3), out = (r, m) => -r * m + Math.sqrt(r * r * m * m - r * r + RT * RT);
    const den = (h, k) => { k[0] = Math.exp(-h / HR); k[1] = Math.exp(-h / HM); k[2] = Math.max(0, 1 - Math.abs(h - 25e3) / 15e3); return k; }, k = [0, 0, 0], ext = (a, c) => Math.exp(-(BR[c] * a[0] + BM[c] * 1.08 * a[1] + BO[c] * a[2]));
    const depth = (r, mu, n) => { const L = out(r, mu), a = [0, 0, 0]; let p = 0; for (let i = 0; i < n; i++) { const q = L * ((i + 1) / n) ** 2, t = (p + q) / 2, d = q - p; p = q; den(Math.sqrt(r * r + t * t + 2 * r * t * mu) - RG, k); a[0] += k[0] * d; a[1] += k[1] * d; a[2] += k[2] * d; } return a; };
    for (let i = 0; i < NH; i++) for (let j = 0; j < NM; j++) { const h = 80e3 * (i / (NH - 1)) ** 2.5, a = depth(RG + h + 1, j / (NM - 1) * .9, 16); for (let c = 0; c < 3; c++) TT[(i * NM + j) * 3 + c] = ext(a, c); }
    const sunAt = (h, mu, o) => { const u = Math.min(NH - 1.001, Math.pow(Math.max(0, h) / 80e3, .4) * (NH - 1)), v = clamp(mu / .9, 0, .9999) * (NM - 1), i = u | 0, j = v | 0, a = u - i, b = v - j, q = (i * NM + j) * 3; for (let c = 0; c < 3; c++) o[c] = mix(mix(TT[q + c], TT[q + 3 + c], b), mix(TT[q + NM * 3 + c], TT[q + NM * 3 + 3 + c], b), a); return o; };
    const T0 = [0, 1, 2].map(c => ext(depth(RG + 5, SUN[1], 60), c)); let U = [0, 0, 0]; const R = [0, 0, 0], M = [0, 0, 0], s = [0, 0, 0];
    const ray = (el, az, n) => { // single scattering along a view ray, plus an even glow U standing in for light scattered more than once
      const dx = Math.cos(el) * Math.cos(az), dy = Math.sin(el), dz = Math.cos(el) * Math.sin(az), L = out(RG + 5, dy), od = [0, 0, 0]; R.fill(0); M.fill(0); let p = 0;
      for (let i = 0; i < n; i++) { const q = L * ((i + 1) / n) ** 2, t = (p + q) / 2, d = q - p; p = q; const x = dx * t, y = RG + 5 + dy * t, z = dz * t, r = Math.hypot(x, y, z), h = r - RG; den(h, k); sunAt(h, (x * SUNH + y * SUN[1]) / r, s); for (let c = 0; c < 3; c++) { const v = Math.exp(-(BR[c] * (od[0] + k[0] * d / 2) + BM[c] * 1.08 * (od[1] + k[1] * d / 2) + BO[c] * (od[2] + k[2] * d / 2))) * d, g = U[c] * Math.exp(-h / 12e3); R[c] += v * (BR[c] * k[0] * (s[c] + g / .06) + BM[c] * k[1] * g / .06); M[c] += v * BM[c] * k[1] * s[c]; } for (let j = 0; j < 3; j++) od[j] += k[j] * d; }
    };
    for (let pass = 0; pass < 3; pass++) { const E = [0, 0, 0], B = [0, 0, 0]; for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { const el = (i + .5) / 8 * Math.PI / 2, az = (j + .5) / 8 * Math.PI, w = Math.cos(el) * Math.PI / 16 * Math.PI / 4, C = Math.cos(el) * Math.cos(az) * SUNH + Math.sin(el) * SUN[1]; ray(el, az, 12); for (let c = 0; c < 3; c++) { const l = R[c] * phaseR(C) + M[c] * phaseM(C); E[c] += l * w * Math.sin(el); B[c] += l * w / (4 * Math.PI); } } U = B.map((v, c) => v + .12 * (E[c] + T0[c] * SUN[1]) / (2 * Math.PI)); }
    for (let j = 0; j < NE; j++) for (let i = 0; i < NA; i++) { ray(Math.max(.004, (j / (NE - 1)) ** 2 * Math.PI / 2), i / (NA - 1) * Math.PI, 26); for (let c = 0; c < 3; c++) { LR[(j * NA + i) * 3 + c] = R[c] * Math.PI * K[c]; LM[(j * NA + i) * 3 + c] = M[c] * Math.PI * K[c]; } }
    SUNLIGHT = T0.map((v, c) => Math.pow(v, .72) * .92 * EXPO * [.945, .97, 1.02][c] * .965); // slightly less orange than three single wavelengths give; the camera's white: level concrete in the sun comes out neutral, as phones make it (data/out_real_light.md)
  }
  // What a phone makes of the sky next to a sunlit street: half as bright again as it is higher up, and bluer (measured in photos, data/out_real_light.md). For what is
  // seen and mirrored, never for the light on things. It goes into the tables, so it costs nothing in the picture.
  const seenAs = y => { const t = step(0, .35, y), g = 1.22 + .56 * step(.02, .45, y); return [g * mix(1, 1.10, t), g * mix(1, 1.05, t), g]; }, tinted = T => { const o = new Float32Array(T.length); for (let j = 0; j < NE; j++) { const q = seenAs(Math.sin((j / (NE - 1)) ** 2 * Math.PI / 2)); for (let i = 0; i < NA * 3; i++) o[j * NA * 3 + i] = T[j * NA * 3 + i] * q[i % 3]; } return o; };
  const clear = (x, y, z, o) => { // clear sky radiance, y >= 0, unit direction
    const h = Math.hypot(x, z) || 1e-6, u = Math.acos(clamp((x * SUN[0] + z * SUN[2]) / (h * SUNH), -1, 1)) / Math.PI * (NA - 1), v = Math.sqrt(Math.asin(clamp(y, 0, 1)) / (Math.PI / 2)) * (NE - 1), i = Math.min(NA - 2, u | 0), j = Math.min(NE - 2, v | 0), a = u - i, b = v - j, q = (j * NA + i) * 3, C = x * SUN[0] + y * SUN[1] + z * SUN[2], pr = phaseR(C), pm = Math.min(3.2, phaseM(C)), f = T => c => mix(mix(T[q + c], T[q + 3 + c], a), mix(T[q + NA * 3 + c], T[q + NA * 3 + 3 + c], a), b), r = f(LR), m = f(LM); for (let c = 0; c < 3; c++) o[c] = r(c) * pr + m(c) * pm; return o;
  };
  const FAR = [.20, .195, .18]; // distant rooftops and streets, average colour
  const skyLight = [0, 0, 0]; { const o = [0, 0, 0]; for (let i = 0; i < 10; i++) for (let j = 0; j < 20; j++) { const el = (i + .5) / 10 * Math.PI / 2, az = j / 20 * 2 * Math.PI, w = Math.sin(el) * Math.cos(el) * Math.PI / 20 * Math.PI / 10; clear(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az), o); for (let c = 0; c < 3; c++) skyLight[c] += o[c] * w / Math.PI; } }
    const shadeTint = (o, k = 2.2, hue = .26) => { const l = .2126 * o[0] + .7152 * o[1] + .0722 * o[2]; return o.map(v => k * mix(l, v, hue)); }; // k: a phone lifts the shade a little; hue: how much of the sky's blue its white balance leaves there. A white wall in open shade is Lab b -5 on an iPhone (data/out_deep_light.md); with .07 it was +2, and skin orange. The middle looks best beside sunlit walls
  const farGround = FAR.map((a, c) => a * (skyLight[c] + SUNLIGHT[c] * SUN[1] * .5));
  Sky.radiance = (x, y, z) => { const l = Math.hypot(x, y, z) || 1, o = [0, 0, 0]; x /= l; y /= l; z /= l; if (y >= 0) return clear(x, y, z, o); const h = Math.hypot(x, z) || 1e-6; clear(x / h, .012, z / h, o); const t = Math.exp(HAZE * 14 / y); return o.map((v, c) => mix(v, farGround[c], t)); };
  Sky.seen = (x, y, z) => { const o = Sky.radiance(x, y, z), l = Math.hypot(x, y, z) || 1; return y > 0 ? seenAs(y / l).map((v, c) => v * o[c]) : o; }; // the same as the dome shows it
  const enc = v => 255 * (v <= .0031308 ? 12.92 * v : 1.055 * Math.pow(Math.min(1, v), 1 / 2.4) - .055);
  Sky.color = (x, y, z) => Sky.radiance(x, y, z).map(enc); Sky.sunColor = SUNLIGHT; Sky.sunDir = SUN; Sky.skyLight = skyLight;

  // Haze colour by direction, fitted so the fog of the city meets the sky at the horizon: a + b*c + d*((1+c)/2)^6, c = cosine to the sun's azimuth
  const fogFit = () => {
    const m = [0, 0, 0].map(() => [0, 0, 0]), Y = [0, 0, 0].map(() => [0, 0, 0]), o = [0, 0, 0], h = SUN[0] / SUNH, g = SUN[2] / SUNH, det = q => q[0][0] * (q[1][1] * q[2][2] - q[1][2] * q[2][1]) - q[0][1] * (q[1][0] * q[2][2] - q[1][2] * q[2][0]) + q[0][2] * (q[1][0] * q[2][1] - q[1][1] * q[2][0]);
    for (let i = 0; i <= 60; i++) { const a = i / 60 * Math.PI, x = Math.cos(a), y = Math.sin(a), b = [1, x, ((1 + x) / 2) ** 6]; clear((h * x - g * y) * .9998, .02, (g * x + h * y) * .9998, o); const w = 1 / (.1 + o[1]); for (let r = 0; r < 3; r++) { for (let q = 0; q < 3; q++) m[r][q] += b[r] * b[q] * w; for (let c = 0; c < 3; c++) Y[r][c] += b[r] * o[c] * w; } }
    const D = det(m); return [0, 1, 2].map(k => { const f = [0, 1, 2].map(c => det(m.map((r, i) => r.map((v, j) => j === k ? Y[i][c] : v))) / D), l = .2126 * f[0] + .7152 * f[1] + .0722 * f[2]; return f.map((v, c) => mix(l, v, .65) * [1.56, 1.68, 1.80][c]); }); // droplets scatter all colours alike; the pale blue is the one phones show over a clear bay
  };

  // ---------- shaders
  const HAZEFN = `
    uniform vec3 sky_f0; uniform vec3 sky_f1; uniform vec3 sky_f2; uniform vec4 sky_sun; uniform float sky_far;
    vec3 skyKnee(vec3 c) { float l = max(c.r, max(c.g, c.b)), t = max(0.0, l - 1.2); return l > 1.2 ? c * (1.2 + t / (1.0 + 0.45 * t)) / l : c; } // the glare round the sun keeps its colour, as a phone's camera makes it do
    vec3 skyHaze(vec3 d) { float c = dot(d.xz, sky_sun.xz) / max(1e-4, length(d.xz) * length(sky_sun.xz)); float k = 0.5 + 0.5 * c; k *= k * k; return skyKnee(max(vec3(0.0), sky_f0 + c * sky_f1 + k * k * sky_f2)); }
    `;
  const FOG = `
    float dBlendModeFogFactor = 1.0;
    #if (FOG != NONE)
      ${HAZEFN}
      uniform vec3 view_position;
    #endif
    vec3 addFog(vec3 color) {
      #if (FOG != NONE) && defined(LIT_NONE_SLICE_MODE)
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
  const PCF = `${MAP}${Light.DECL}
    float getShadowPCF5x5(SHADOWMAP_ACCEPT(shadowMap), vec3 sc, vec4 shadowParams) {
      vec3 dx = dFdx(sc), dy = dFdy(sc);
      if (dot(dVertexNormalW, sky_L) <= 0.0 && material_twoSidedLighting < 0.5) return 1.0;
      vec2 e = abs(sc.xy - 0.5); float w = (1.0 - smoothstep(0.30, 0.495, max(e.x, e.y))) * (1.0 - step(0.9995, sc.z));
      float far = w < 1.0 ? skySunAt(ltC, vPositionW.y) : 1.0; if (w <= 0.0) return far;
      float px = 1.0 / shadowParams.x, det = dx.x * dy.y - dx.y * dy.x;
      vec2 g = abs(det) > 1e-14 ? vec2(dy.y * dx.z - dx.y * dy.z, dx.x * dy.z - dy.x * dx.z) / det : vec2(0.0); g = clamp(g * px, -0.0016, 0.0016);
      float z = sc.z - 0.00004 - (abs(g.x) + abs(g.y)) * 0.45;
      vec2 uv = sc.xy * shadowParams.x, b = floor(uv + 0.5), f = uv + 0.5 - b; b -= 0.5; vec2 fr = uv - b;
      vec3 wx = vec3(4.0 - 3.0 * f.x, 7.0, 1.0 + 3.0 * f.x), wy = vec3(4.0 - 3.0 * f.y, 7.0, 1.0 + 3.0 * f.y);
      vec3 ox = vec3((3.0 - 2.0 * f.x) / wx.x - 2.0, (3.0 + f.x) / wx.y, f.x / wx.z + 2.0), oy = vec3((3.0 - 2.0 * f.y) / wy.x - 2.0, (3.0 + f.y) / wy.y, f.y / wy.z + 2.0);
      #define SKY_TAP(X, Y) textureShadow(shadowMap, vec3((b + vec2(X, Y)) * px, z + dot(g, vec2(X, Y) - fr)))
      vec4 q = vec4(SKY_TAP(ox.x, oy.x), SKY_TAP(ox.z, oy.x), SKY_TAP(ox.x, oy.z), SKY_TAP(ox.z, oy.z)); float m = SKY_TAP(ox.y, oy.y), t = m + q.x + q.y + q.z + q.w, s; bool off = dot(dx.xy, dx.xy) + dot(dy.xy, dy.xy) > 0.08 * px * px, bare = ltC.g < vPositionW.y - 1.0;
      if (bare && t < 0.001 && (off || ltC.r - vPositionW.y > 2.5)) s = 0.0;
      else if (bare && off && t > 4.999) s = 1.0;
      else s = clamp((m * 49.0 + dot(q, vec4(wx.x * wy.x, wx.z * wy.x, wx.x * wy.z, wx.z * wy.z)) + 7.0 * (SKY_TAP(ox.y, oy.x) * wy.x + SKY_TAP(ox.x, oy.y) * wx.x + SKY_TAP(ox.z, oy.y) * wx.z + SKY_TAP(ox.y, oy.z) * wy.z)) / 144.0, 0.0, 1.0);
      return mix(far, s, w);
    }
    float getShadowSpotPCF5x5(SHADOWMAP_ACCEPT(shadowMap), vec3 sc, vec4 shadowParams) { return getShadowPCF5x5(SHADOWMAP_PASS(shadowMap), sc, shadowParams); }`;
  // Tone curve of a phone's camera, fitted to street photos of known things in the same light: nearly straight at the dark end, so that shade keeps its true, dull colours
  // (a bent toe makes dark things more colourful than they are), white paint in the sun just under white, then a shoulder. Per channel, so sun, sky and lamps bleach as they do in
  // a picture. It stands in for the engine's ACES2 option, which main.js selects. Numbers: data/out_real3_light.md
  const TONE = `
    vec3 toneMap(vec3 color) {
      vec3 x = max(vec3(0.0), color * getExposure()); x = min(x * (0.3874 * x + 0.4600) / (x * (0.3587 * x + 0.3514) + 1.0), vec3(1.0));
      float hi = max(x.r, max(x.g, x.b)), pure = (hi - min(x.r, min(x.g, x.b))) / max(hi, 0.0001); // strong colours are held back a little, greys keep theirs: paint and leaves of a real street
      return clamp(mix(vec3(dot(x, vec3(0.2126, 0.7152, 0.0722))), x, 1.05 - 0.20 * pure * pure), 0.0, 1.0);
    }`;
  const VS = `
    attribute vec3 aPosition; uniform mat4 matrix_viewProjection; uniform vec3 view_position; varying vec3 vDir; varying float vEye;
    void main(void) { vDir = aPosition; vEye = max(6.0, view_position.y); gl_Position = matrix_viewProjection * vec4(aPosition + view_position, 1.0); gl_Position.z = gl_Position.w * 0.999999; }`;
  const GRAIN = `float grain() { return (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0; }`;
  // the sky in one direction: air, then thin high cloud (its cover comes back in cl)
  const SKYCOL = `
    uniform sampler2D sky_lut; uniform sampler2D sky_cloud; uniform vec3 sky_sunRGB; uniform vec3 sky_amb; uniform vec2 sky_wind;
    vec3 skyColour(vec3 d, out float cl) {
      vec3 s = sky_sun.xyz; float C = dot(d, s), up = max(d.y, 0.0);
      float u = acos(clamp(dot(d.xz, s.xz) / max(1e-5, length(d.xz) * length(s.xz)), -1.0, 1.0)) / 3.14159265, v = sqrt(asin(min(up, 1.0)) / 1.5707963);
      vec2 q = vec2(u * ${(NA - 1)}.0 + 0.5, v * ${(NE - 1)}.0 + 0.5) / vec2(${NA}.0, ${NE * 2}.0);
      vec3 ray = texture2DLod(sky_lut, q, 0.0).rgb, mie = texture2DLod(sky_lut, q + vec2(0.0, 0.5), 0.0).rgb;
      float g = ${G.toFixed(3)}, pr = 0.0596831 * (1.0 + C * C), pm = 0.1193662 * (1.0 - g * g) * (1.0 + C * C) / ((2.0 + g * g) * pow(1.0 + g * g - 2.0 * g * C, 1.5));
      vec3 col = ray * pr + mie * min(pm, 3.2); float bay = 0.5 + 0.5 * d.x / max(1e-4, length(d.xz)); // winter air: a pale band low down, thicker over the bay
      col = mix(col, max(vec3(0.0), sky_f0) * 1.08, (0.46 + 0.22 * bay * bay) * exp(-up * (7.5 - 2.0 * bay)));
      // thin high cloud: ice crystals scatter mostly forward, so it glows near the sun and is a soft white elsewhere
      cl = 0.0;
      if (d.y > 0.01) {
        vec2 p = d.xz / (d.y + 0.12); p = vec2(p.x * 0.83 + p.y * 0.56, p.y * 0.83 - p.x * 0.56); // the wind up there blows across the streets
        vec4 a = texture2D(sky_cloud, p * 0.075 + vec2(0.31, 0.12) + sky_wind), b = texture2D(sky_cloud, p * vec2(0.23, 0.29) + vec2(0.1, 0.6) + sky_wind * 1.7);
        float cover = smoothstep(0.06, 0.72, a.g + 0.18 * (1.0 - smoothstep(0.05, 0.30, d.y)) + 0.14 * dot(d.xz, vec2(0.42, 0.29))); // more of it seen edge on near the horizon
        cl = cover * (0.30 + 0.70 * smoothstep(0.10, 0.85, a.r * 0.75 + b.b * 0.35)) * (0.60 + 0.40 * b.r) * smoothstep(0.01, 0.12, d.y);
        float h2 = 0.5 + 0.5 * C; h2 *= h2; h2 *= h2; vec3 lit = (sky_sunRGB * (0.30 + 0.32 * h2 * h2 + 0.6 * pow(max(0.0, C), 60.0)) + sky_amb * 0.8) * vec3(1.06, 1.27, 1.45); col = mix(col, max(lit, col * 1.03), cl * 0.9);
      }
      return col;
    }`;
  const FS = `
    #include "gammaPS"
    #include "tonemappingPS"
    ${HAZEFN}
    ${GRAIN}
    ${SKYCOL}
    varying vec3 vDir; varying float vEye; uniform vec3 sky_ground;
    void main(void) {
      vec3 d = normalize(vDir), s = sky_sun.xyz; float C = dot(d, s), cl; vec3 col = skyColour(d, cl);
      // sun: a disc 0.53 deg wide with limb darkening, and the small bloom a lens gives it
      col = skyKnee(col); float ang = acos(clamp(C, -1.0, 1.0)), r = ang / 0.00465;
      col += sky_sunRGB * (1.0 - 0.75 * cl) * (90.0 * (1.0 - smoothstep(0.90, 1.12, r)) * (1.0 - 0.45 * min(1.0, r * r)) + 2.2 * exp(-ang * 60.0) + 0.22 * exp(-ang * 14.0));
      if (d.y < 0.0) { float t = exp(1.6 * sky_sun.w * (vEye - 1.0) / min(-0.0002, d.y)); col = mix(skyHaze(d), sky_ground, t); }
      else col = mix(skyHaze(d), col, smoothstep(0.0, 0.03, d.y)) * mix(1.0, pow(getExposure(), -0.8), smoothstep(0.02, 0.45, d.y)); // the eye opens for the street, less so for the sky: what a phone does with its frames
      gl_FragColor = vec4(gammaCorrectOutput(toneMap(col)) + grain(), 1.0);
    }`;
  const VS2 = `
    attribute vec3 aPosition; attribute vec3 aNormal; attribute vec4 aColor; uniform mat4 matrix_viewProjection; varying vec3 vP; varying vec3 vN; varying vec4 vC;
    void main(void) { vP = aPosition; vN = aNormal; vC = aColor; gl_Position = matrix_viewProjection * vec4(aPosition, 1.0); gl_Position.z = gl_Position.w * 0.999998; }`;
  const FS2 = `
    #include "gammaPS"
    #include "tonemappingPS"
    ${HAZEFN}
    ${GRAIN}
    varying vec3 vP; varying vec3 vN; varying vec4 vC; uniform vec3 view_position; uniform vec3 sky_sunRGB; uniform vec3 sky_amb;
    void main(void) {
      vec3 v = vP - view_position, n = normalize(vN), d = normalize(v); float l = length(v), sunny = max(0.0, dot(n, sky_sun.xyz)); vec3 al = vC.rgb * vC.rgb;
      vec3 refl = vec3(0.0);
      if (vC.a < 0.99 && abs(n.y) < 0.5) { // window grid, fading to its average before it can shimmer
        vec2 g = vec2(dot(vP.xz, vec2(-n.z, n.x)) / 3.1, vP.y / 3.9), w = fwidth(g); vec2 k = smoothstep(vec2(0.18) - w, vec2(0.18) + w, abs(fract(g) - 0.5)); float m = 1.0 - (1.0 - k.x) * (1.0 - k.y);
        float glass = mix(0.62, 1.0 - m, exp(-3.0 * max(w.x, w.y))) * (0.45 + 0.55 * vC.a * 2.0); al = mix(al, vec3(0.035, 0.045, 0.055), glass);
        vec3 r = reflect(d, n); refl = skyHaze(r) * glass * (0.10 + 0.6 * pow(1.0 - abs(dot(d, n)), 4.0)) * mix(1.0, 0.45, clamp(r.y * 2.0, 0.0, 1.0));
      }
      vec3 c = al * (sky_sunRGB * sunny + sky_amb * (0.75 + 0.25 * n.y)) + refl;
      c = mix(skyHaze(v), c, exp(-l * sky_sun.w));
      gl_FragColor = vec4(gammaCorrectOutput(toneMap(c)) + grain(), 1.0);
    }`;

  Sky.glsl = { HAZEFN, MAP: MAP + Light.DECL, SKYCOL }; // for look.js

  // ---------- skyline beyond the playable blocks. Footprints and heights: OpenStreetMap (ODbL), "height, x, z, x, z ..." in metres.
  const TOWERS = '27,-19,-571,-19,-524,-24,-524,-24,-466,-77,-467,-77,-572;24,-266,-629,-189,-629,-189,-590,-266,-590;24,-377,350,-376,401,-444,401,-444,350;106,263,-772,222,-772,222,-795,216,-795,216,-822,263,-822;70,47,-677,49,-677,49,-701,125,-701,125,-662,49,-662;93,222,-795,222,-772,203,-772,202,-822,216,-822,216,-795;46,70,-822,70,-778,12,-778,12,-822;96,34,-885,53,-885,53,-850,43,-849,42,-846,23,-845,24,-864,33,-864;57,169,-772,169,-767,205,-767,205,-760,212,-760,212,-738,144,-738,144,-767,147,-767,147,-772;24,165,-462,165,-480,171,-480,171,-490,165,-490,165,-502,262,-501,262,-463;48,262,-555,222,-555,222,-612,262,-612;52,256,-598,256,-590,246,-590,246,-598;52,253,-564,253,-557,246,-557,247,-564;48,262,-612,262,-555,222,-555,222,-612;48,147,-626,184,-626,183,-559,146,-560;82,191,-591,198,-591,198,-603,200,-603,203,-625,215,-625,218,-575,206,-575,206,-578,191,-578;29,215,-612,222,-612,222,-545,192,-546,191,-625,215,-625;30,351,-511,351,-498,323,-463,296,-463,288,-471,291,-495,315,-519,308,-526,329,-547,336,-540,343,-546,364,-525;34,351,-511,351,-498,323,-463,296,-463,288,-471,291,-495,315,-519,308,-526,329,-547,358,-518;39,358,-518,343,-504,336,-511,329,-504,308,-526,329,-547;30,336,-553,277,-612,319,-654,378,-595;37,291,-598,287,-622,295,-630,316,-630,323,-623,330,-630,357,-602,358,-588,336,-567,316,-587,308,-580;44,357,-602,358,-588,336,-567,294,-609,298,-612,292,-621,299,-625,305,-619,309,-623,323,-609,337,-623;23,322,-566,315,-573,322,-580,329,-574;50,335,-701,336,-686,309,-686,309,-669,334,-669,334,-657,287,-658,290,-690,287,-690,287,-701;32,234,-655,234,-680,263,-680,263,-654;73,235,-717,261,-718,263,-716,263,-686,261,-684,233,-684,233,-715;31,218,-654,179,-654,179,-692,218,-692;39,179,-700,179,-654,145,-654,145,-700;99,211,-738,211,-700,156,-700,156,-705,160,-705,160,-738;42,178,-543,178,-515,144,-515,144,-544;24,-262,-545,-262,-548,-266,-548,-267,-577,-258,-577,-258,-580,-242,-578,-241,-545;19,174,-504,165,-504,165,-462,144,-462,144,-515,174,-515;27,-367,-580,-387,-579,-387,-628,-367,-629;21,71,-535,75,-510,75,-492,63,-492,63,-495,57,-495,55,-511,52,-514,50,-538;25,84,-591,90,-559,91,-541,72,-542,68,-575,66,-575,66,-593;25,-83,-513,-83,-492,-89,-492,-89,-473,-84,-473,-84,-463,-113,-462,-114,-513;26,-173,-494,-177,-494,-177,-474,-174,-474,-174,-462,-187,-462,-188,-509,-174,-510;15,-512,81,-487,80,-487,117,-512,117;20,-466,79,-487,79,-486,64,-467,64,-470,58,-486,58,-486,44,-466,44;18,-568,41,-568,81,-598,80,-599,42;131,500,-462,470,-462,470,-507,500,-507;20,-458,-481,-459,-461,-479,-461,-479,-482;24,456,-576,445,-573,435,-561,431,-566,440,-586,443,-586,443,-590,451,-597,456,-593;25,126,-528,124,-528,123,-513,121,-513,121,-504,103,-502,105,-535,108,-535,109,-544,126,-546;23,75,-465,75,-484,93,-484,93,-482,108,-480,108,-462;93,203,-772,181,-772,181,-822,202,-822;93,181,-789,165,-789,165,-822,181,-822;93,165,-786,174,-786,174,-772,144,-772,144,-822,165,-822;26,501,-518,456,-518,456,-550,442,-550,445,-557,455,-565,477,-566,477,-555,472,-555,472,-539,501,-539;22,539,-541,539,-518,501,-518,501,-530,504,-530,504,-541;51,-498,298,-515,298,-515,277,-497,277;24,-497,277,-425,277,-425,327,-445,327,-445,297,-498,298;57,-515,298,-541,298,-541,277,-515,277;24,-425,327,-445,327,-445,297,-541,298,-541,277,-425,277;15,-542,315,-538,315,-540,313,-456,314,-456,325,-541,325;40,-35,-607,-70,-604,-104,-606,-103,-629,-93,-626,-17,-628,-15,-623,-15,-578,-36,-578,-38,-594;40,-37,-577,-83,-577,-84,-586,-46,-587,-46,-584,-42,-584,-42,-581,-37,-581;27,-342,-522,-354,-521,-354,-523,-359,-524,-359,-538,-356,-539,-356,-545,-359,-546,-359,-564,-355,-564,-356,-568,-343,-568;27,-397,-564,-398,-547,-400,-545,-400,-539,-397,-538,-397,-524,-402,-523,-402,-521,-414,-521,-415,-566,-401,-568;25,-257,-461,-263,-463,-265,-469,-264,-473,-265,-539,-241,-539,-241,-510,-206,-510,-207,-462;58,-93,524,-92,540,-87,544,-106,566,-121,553,-115,545,-126,545,-126,524;20,-201,591,-246,554,-241,548,-259,542,-252,524,-236,530,-236,524,-166,524,-166,546,-220,546,-187,575;31,-126,524,-126,545,-154,545,-154,524;31,-126,591,-142,578,-121,553,-106,566;20,-70,591,-259,592,-259,524,-70,524;21,-130,-541,-196,-541,-202,-550,-196,-562,-131,-562;41,539,-463,500,-462,500,-507,538,-507;73,-19,710,-42,690,-18,662,5,681;31,-96,685,-137,651,-93,596,-52,632;64,11,585,48,629,17,666,-26,630;73,-43,566,-46,569,-43,571,-48,580,-46,582,-51,587,-49,589,-59,603,-82,583,-57,554;138,825,-960,810,-971,805,-984,804,-1008,822,-1008,835,-997,841,-985,841,-960;197,703,-1015,705,-983,703,-982,703,-968,672,-968,672,-1006,675,-1006,675,-1016;34,1050,-725,1050,-709,1056,-709,1056,-706,1059,-707,1060,-692,1056,-692,1056,-688,1050,-688,1050,-676,1005,-675,1005,-724;44,1056,-706,1056,-692,1041,-692,1041,-706;48,1054,-704,1054,-694,1044,-694,1043,-704;34,999,-733,1004,-737,1083,-737,1084,-660,999,-664;50,641,-894,641,-849,589,-849,589,-894;55,586,-739,586,-774,564,-774,564,-799,587,-799,588,-822,648,-822,648,-739;85,932,-824,932,-774,890,-774,890,-824;57,932,-889,932,-849,892,-849,891,-889;44,974,-849,939,-849,939,-896,974,-896;34,975,-546,975,-463,936,-463,936,-546;43,782,-463,782,-534,865,-534,865,-463;115,758,-851,747,-849,747,-847,725,-849,723,-851,722,-879,718,-879,717,-903,756,-904;51,648,-561,618,-560,617,-629,648,-629;44,525,-799,539,-799,539,-773,470,-773,470,-809,472,-809,472,-822,525,-822;134,681,-497,702,-497,701,-468,693,-464,674,-464,674,-488;28,716,-567,716,-547,674,-547,674,-580,696,-580,696,-567,699,-567,699,-573,710,-573,710,-567;29,419,-629,463,-630,464,-611,419,-610;54,564,-511,606,-511,606,-502,612,-502,612,-484,607,-484,606,-469,597,-469,597,-472,583,-470,564,-474;20,539,-541,504,-541,504,-566,539,-566;83,930,-894,891,-896,894,-930,925,-932,934,-916;81,1002,-824,1031,-823,1030,-784,1002,-785;58,1029,-785,1031,-781,1028,-775,1005,-777,1004,-775,1002,-776,1003,-784;75,756,-464,738,-464,723,-479,724,-500,719,-504,728,-507,718,-513,719,-547,756,-547;76,972,-721,934,-721,934,-712,907,-713,904,-759,929,-759,929,-765,971,-765,976,-759;134,620,-512,627,-522,629,-533,647,-534,647,-499,621,-499;31,628,-555,647,-555,647,-534,629,-533;24,647,-492,621,-492,621,-499,647,-499;35,892,-556,892,-589,905,-589,905,-587,914,-585,914,-577,933,-577,934,-553,895,-553,895,-556;132,947,-553,940,-559,942,-570,940,-581,946,-587,957,-586,968,-588,974,-582,973,-557,966,-553,958,-555;117,897,-596,891,-602,893,-613,890,-624,897,-630,908,-629,918,-631,925,-625,924,-600,916,-596,908,-598;134,492,-660,492,-687,528,-687,528,-659;116,476,-738,398,-738,398,-763,475,-763;244,713,-879,699,-879,700,-868,673,-868,673,-904,713,-904;34,892,-463,892,-546,936,-546,936,-463;183,815,-890,815,-848,795,-848,795,-890;92,795,-848,782,-848,781,-890,795,-890;188,599,-696,600,-663,566,-663,565,-702;129,934,-656,936,-704,974,-704,974,-656;34,934,-656,891,-656,891,-703,936,-704;34,974,-656,891,-656,891,-703,974,-704;97,749,-822,756,-816,756,-785,727,-785,718,-793,718,-821;58,864,-657,829,-658,830,-680,843,-680,843,-692,830,-692,831,-699,865,-698;31,820,-692,811,-692,810,-681,820,-681,820,-657,786,-658,786,-699,820,-699;24,-528,402,-527,346,-456,346,-457,401;56,1079,-508,1079,-463,1004,-463,1004,-506,1031,-507,1030,-520,1046,-520,1046,-507;51,1028,-630,1028,-601,999,-602,999,-631;24,1024,-580,1024,-552,1004,-552,1004,-581';
  // West of that extract, from memory and approximate: x, z, height, width of downtown towers; then hills: x, z, height, half width
  const DOWNTOWN = [[589, -980, 326, 48], [651, -1779, 260, 46], [344, -1582, 237, 50], [611, -1427, 212, 36], [601, -1092, 183, 44], [758, -1312, 183, 44], [278, -1304, 172, 42], [400, -1277, 168, 40], [601, -1217, 160, 50], [342, -1193, 168, 40], [497, -1212, 161, 48], [1058, -1390, 174, 40], [797, -1539, 173, 40], [275, -1463, 151, 38], [-253, -1081, 133, 50], [-524, -833, 104, 34], [-164, -1196, 121, 34], [-570, -1536, 150, 40]];
  const HILLS = [[-9768, 4690, 400, 2300], [-6932, -425, 283, 900], [-5650, -2265, 277, 800], [-5555, -1137, 281, 700], [-5200, 400, 190, 1300], [-4128, 1609, 132, 520], [-1998, 1363, 95, 650]];
  function skyline(app) {
    const P = [], N = [], C = [], I = [], L = []; let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, v = (x, y, z, nx, ny, nz, c, a) => { P.push(x, y, z); N.push(nx, ny, nz); C.push(...c.map(q => Math.round(Math.sqrt(q) * 255)), a); return P.length / 3 - 1; };
    const prism = (R, y0, y1, k, col, a) => { const n = R.length / 2; let cx = 0, cz = 0, ar = 0; for (let i = 0; i < n; i++) { const j = (i + 1) % n; cx += R[i * 2] / n; cz += R[i * 2 + 1] / n; ar += R[i * 2] * R[j * 2 + 1] - R[j * 2] * R[i * 2 + 1]; } const s = ar > 0 ? 1 : -1, T = i => [cx + (R[i * 2] - cx) * k, cz + (R[i * 2 + 1] - cz) * k]; for (let i = 0; i < n; i++) { const j = (i + 1) % n, x0 = R[i * 2], z0 = R[i * 2 + 1], x1 = R[j * 2], z1 = R[j * 2 + 1], l = Math.hypot(x1 - x0, z1 - z0) || 1, nx = (z1 - z0) / l * s, nz = -(x1 - x0) / l * s, [u0, w0] = T(i), [u1, w1] = T(j), q = [v(x0, y0, z0, nx, 0, nz, col, a), v(x1, y0, z1, nx, 0, nz, col, a), v(u1, y1, w1, nx, 0, nz, col, a), v(u0, y1, w0, nx, 0, nz, col, a)]; s > 0 ? I.push(q[0], q[2], q[1], q[0], q[3], q[2]) : I.push(q[0], q[1], q[2], q[0], q[2], q[3]); } if (k > .1) { const o = []; for (let i = 0; i < n; i++) { const [x, z] = T(i); o.push(v(x, y1, z, 0, 1, 0, [.32, .31, .29], 255)); } for (let i = 1; i < n - 1; i++) s > 0 ? I.push(o[0], o[i + 1], o[i]) : I.push(o[0], o[i], o[i + 1]); } };
    const COL = [[.52, .49, .43], [.42, .41, .39], [.30, .33, .36], [.58, .56, .52], [.40, .34, .29], [.24, .28, .32], [.47, .46, .43], [.33, .33, .34]];
    for (const t of TOWERS.split(';')) { const a = t.split(',').map(Number); if (a.length > 6) L.push([a[1], a[2], a[0], a.slice(1)]); }
    DOWNTOWN.forEach(([x, z, h, w], i) => { const c = Math.cos(.02), r = w / 2; L.push([x, z, h, [x - r, z - r * c, x + r, z - r, x + r, z + r, x - r, z + r], i]); });
    const far = L.map(t => [Math.hypot(t[0] - 330, t[1]), t]).sort((a, b) => b[0] - a[0]);
    for (const [x, z, h, w] of HILLS) { const d = Math.hypot(x, z), tx = -z / d, tz = x / d, n = 36, k = P.length / 3, c = d > 9000 ? [.10, .11, .075] : [.15, .15, .115]; for (let i = 0; i <= n; i++) { const u = (i / n * 2 - 1) * 2.1, y = h * Math.exp(-u * u) * (1 + .05 * Math.sin(i * 1.9 + x) + .035 * Math.sin(i * 4.3 + z)) - h * .012; v(x + tx * u * w, -30, z + tz * u * w, -x / d, .3, -z / d, c, 255); v(x + tx * u * w, y, z + tz * u * w, -x / d * .8, .6, -z / d * .8, c, 255); } for (let i = 0; i < n; i++) { const q = k + i * 2; I.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); } }
    for (const y of [254]) { const x = -5599, z = -1729, c = [.42, .30, .27]; for (const o of [-14, 0, 14]) prism([x - 3, z + o - 3, x + 3, z + o - 3, x + 3, z + o + 3, x - 3, z + o + 3], y, y + 298, .5, c, 255); for (const u of [110, 180, 226]) prism([x - 4, z - 18, x + 4, z - 18, x + 4, z + 18, x - 4, z + 18], y + u, y + u + 7, 1, c, 255); } // Sutro Tower
    // Mission Rock, across the bridge at the south end of 3rd Street: The Canyon, red-brown and stepped (73 m), the Visa building, sand-coloured bays of unequal height (64 m), Verde, bands of green glazed tile (73 m).
    // Heights and colours: sfyimby.com (September 2022, 2024), Wikipedia; how the masses are cut: GUESS
    const mission = (R, h) => { const at = R[0] + ',' + R[1]; let cx = 0, cz = 0; for (let i = 0; i < R.length; i += 2) { cx += R[i] * 2 / R.length; cz += R[i + 1] * 2 / R.length; } const S = (k, x = 0, z = 0) => R.map((v, i) => i & 1 ? cz + z + (v - cz) * k : cx + x + (v - cx) * k), U = (u, v) => [0, 1].map(k => (R[k] * (1 - u) + R[2 + k] * u) * (1 - v) + (R[6 + k] * (1 - u) + R[4 + k] * u) * v), part = (u0, u1, v0, v1) => [...U(u0, v0), ...U(u1, v0), ...U(u1, v1), ...U(u0, v1)];
      if (at === '-43,566') { const c = [.30, .15, .11]; prism(R, 0, 21, 1, c, 100); prism(S(.92), 21, 46, 1, c, 110); prism(S(.80, -2, 2), 46, h, 1, c, 110); return 1; } if (at === '11,585') { const c = [.42, .35, .27]; for (const [a, b, e, f, y] of [[0, .48, 0, .52, 58], [.48, 1, 0, .46, h], [0, .54, .52, 1, h - 2], [.54, 1, .46, 1, 51]]) prism(part(a, b, e, f), 0, y, 1, c, 80); return 1; }
      if (at === '-19,710') { const c = [.27, .35, .29]; prism(R, 0, 19, 1, c, 120); prism(S(.86), 19, h, 1, c, 130); return 1; } return 0; };
    for (const [, t] of far) { const [, , h, R, i] = t, c = COL[Math.floor(rnd() * COL.length)].map(q => q * (.85 + rnd() * .3)), a = Math.round(40 + rnd() * 190); if (i === 0) { const [X, Z] = t, W = [[0, 25], [.42, 25], [.62, 23.6], [.80, 20.6], [.93, 17.2], [1, 14.8]], ring = r => Array.from({ length: 16 }, (_, q) => { const a = (q + .5) * Math.PI / 8, c = Math.cos(a), s = Math.sin(a), m = r / Math.pow(c ** 4 + s ** 4, .25); return [X + c * m, Z + s * m]; }).flat(); for (let q = 0; q < 5; q++) prism(ring(W[q][1]), h * W[q][0], h * W[q + 1][0], W[q + 1][1] / W[q][1], q === 4 ? [.70, .71, .70] : [.60, .62, .62], q === 4 ? 40 : 150); } /* Salesforce Tower: a square with round corners that draws in towards an open crown */ else if (i === 1) prism(R, 0, h, .04, [.62, .60, .55], 90); else if (!mission(R, h)) prism(R, 0, h, 1, c, a); }
    const m = new pc.Mesh(app.graphicsDevice); m.setPositions(P); m.setNormals(N); m.setColors32(new Uint8Array(C)); m.setIndices(new Uint16Array(I)); m.update(); return m;
  }

  // ---------- contact shade: the sky a car body or a pair of feet hides from the ground right beneath. It is what makes
  // things sit on the road where no sun reaches them. One draw, rebuilt each frame from what is on screen.
  function contacts(app) {
    const MAXQ = 420, dev = app.graphicsDevice, mesh = new pc.Mesh(dev), D = new Float32Array(MAXQ * 40), idx = new Uint16Array(MAXQ * 6); for (let i = 0; i < MAXQ; i++) idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
    const vb = new pc.VertexBuffer(dev, new pc.VertexFormat(dev, [{ semantic: pc.SEMANTIC_POSITION, components: 3, type: pc.TYPE_FLOAT32 }, { semantic: pc.SEMANTIC_TEXCOORD0, components: 4, type: pc.TYPE_FLOAT32 }, { semantic: pc.SEMANTIC_TEXCOORD1, components: 3, type: pc.TYPE_FLOAT32 }]), MAXQ * 4, { usage: pc.BUFFER_DYNAMIC, data: D }); mesh.vertexBuffer = vb; mesh.indexBuffer[0] = new pc.IndexBuffer(dev, pc.INDEXFORMAT_UINT16, MAXQ * 6, pc.BUFFER_STATIC, idx); mesh.primitive[0] = { type: pc.PRIMITIVE_TRIANGLES, base: 0, baseVertex: 0, count: 0, indexed: true }; mesh.aabb = new pc.BoundingBox(new pc.Vec3(), new pc.Vec3(2000, 200, 2000));
    // Under a car: how much of the sky a spot on the road still sees (measured on photographs of dark cars on asphalt: a third of it a hand's breadth off the bumper, a twentieth under the sill, all of it a
    // metre away). In the sun the sky is only a quarter of the light, so beside the lit flank the shade is thin; under the body and in the car's own shadow it is all there is.
    const m = new pc.ShaderMaterial({ uniqueName: 'skyContact', attributes: { aPosition: pc.SEMANTIC_POSITION, aBox: pc.SEMANTIC_TEXCOORD0, aSun: pc.SEMANTIC_TEXCOORD1 }, vertexGLSL: `attribute vec3 aPosition; attribute vec4 aBox; attribute vec3 aSun; uniform mat4 matrix_viewProjection; uniform vec3 view_position; varying vec4 vB; varying vec3 vS; varying float vD; void main(void) { vB = aBox; vS = aSun; vD = distance(aPosition, view_position); gl_Position = matrix_viewProjection * vec4(aPosition, 1.0); }`,
      fragmentGLSL: `varying vec4 vB; varying vec3 vS; varying float vD;
        float off(vec2 p, vec2 h) { vec2 q = abs(p) - h + 0.42; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.42; }
        void main(void) {
          vec2 h = abs(vB.zw), q = abs(vB.xy) - h; float a;
          if (vB.w < 0.0) { float r = h.x, d = length(vB.xy) - r; a = 1.0 - smoothstep(-0.2 * r, 0.12 + r, d); a *= a * 0.55 * (1.0 - smoothstep(26.0, 44.0, vD)); }
          else if (vB.w > 100.0) { h.y -= 200.0; vec2 k = max(abs(vB.xy) - h, 0.0) / vec2(0.09, 0.12); a = 1.0 - smoothstep(0.0, 1.0, length(k)); a *= a * 0.72; }
          else if (vB.z < 0.0) { float s = min(0.34, min(h.x, h.y) * 0.8); vec2 e = 1.0 - smoothstep(vec2(-s), vec2(s * 0.7), q); a = e.x * e.y * 0.42 * (1.0 - smoothstep(38.0, 58.0, vD)); }
          else {
            float d = off(vB.xy, h), o = d > 0.0 ? 0.5 + 0.5 * d / sqrt(d * d + 0.42) : 0.5 + 0.5 * d / sqrt(d * d + 0.018);
            float in_ = min(min(off(vB.xy + vS.xy * 0.15, h), off(vB.xy + vS.xy * 0.42, h)), min(off(vB.xy + vS.xy * 0.70, h), off(vB.xy + vS.xy * 0.98, h - 0.12)));
            a = 0.85 * (1.0 - o) * (1.0 - smoothstep(0.25, 0.80, d)) * mix(1.0, 0.26, vS.z * smoothstep(-0.10, 0.16, in_)) * (1.0 - smoothstep(70.0, 110.0, vD));
          }
          gl_FragColor = vec4(0.0, 0.0, 0.0, a);
        }` // the shade thins out long before it is left away
      });
    m.blendType = pc.BLEND_NORMAL; m.depthWrite = false; m.cull = pc.CULLFACE_NONE; m.depthBias = -3; m.slopeDepthBias = -3; m.update();
    const mi = new pc.MeshInstance(mesh, m); mi.cull = false; const e = new pc.Entity('contact'); e.addComponent('render', { meshInstances: [mi], castShadows: false, receiveShadows: false }); app.root.addChild(e); let n = 0;
    const SA = [-1, 1, 1, -1], SB = [-1, -1, 1, 1];
    const quad = (M, m, x0, x1, z0, z1, y, foot) => { // M from m on: a placed box; its floor plan is x0..x1, z0..z1
      if (n >= MAXQ) return; const hx = (x1 - x0) / 2, hz = (z1 - z0) / 2, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, g = foot === 3 ? .13 : foot === 2 ? .12 + hx * 1.1 : Math.min(.8, Math.min(hx, hz)); let o = n * 40; n++; let sx = 0, sz = 0, lit = 0; if (!foot) { sx = (M[m] * SUN[0] + M[m + 2] * SUN[2]) / SUN[1]; sz = (M[m + 8] * SUN[0] + M[m + 10] * SUN[2]) / SUN[1]; lit = Sky.sunny ? Sky.sunny(M[m + 12], M[m + 14]) : 1; }
      for (let i = 0; i < 4; i++, o += 10) { const p = SA[i] * (hx + g), q = SB[i] * (hz + g), X = cx + p, Z = cz + q; D[o] = M[m] * X + M[m + 4] * y + M[m + 8] * Z + M[m + 12]; D[o + 1] = M[m + 1] * X + M[m + 5] * y + M[m + 9] * Z + M[m + 13]; D[o + 2] = M[m + 2] * X + M[m + 6] * y + M[m + 10] * Z + M[m + 14]; D[o + 3] = p; D[o + 4] = q; D[o + 5] = foot && foot !== 3 ? -hx : hx; D[o + 6] = foot === 3 ? 200 + hz : foot === 2 ? -hz : hz; D[o + 7] = sx; D[o + 8] = sz; D[o + 9] = lit; }
    };
    const TYRES = [[-.815, -1.2605, .118, .062], [.815, -1.2605, .118, .062], [-.791, 1.1895, .148, .070], [.791, 1.1895, .148, .070]], posts = [], at = { x: 1e9, z: 0 }; let fleet, player, body = null, plan = null; const I = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
    const F = { x: 0.1, z: 0.1, rx: 0.1, rz: 0.1, sx: 0.1, sz: 0.1, lit: 0.1 }, HT = new Float32Array(70), HU = new Float32Array(70);
    const lay = (cx, cz, hx, hz, g, nx, nz, foot) => { // a sheet of nx by nz pieces under the player's car, each corner on the ground where it lies
      const X = hx + g, Z = hz + g, { x, z, rx, rz } = F; for (let j = 0, k = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const p = cx - X + 2 * X * i / nx, q = cz - Z + 2 * Z * j / nz; HT[k++] = City.ground(x + rx * p - rz * q, z + rz * p + rx * q) + .012; }
      // at a kerb the sheet lies on the upper edge: otherwise the stone looks through it, bright
      if (!foot) { const w = nx + 1; HU.set(HT); for (let j = 0, k = 0; j <= nz; j++) for (let i = 0; i < w; i++, k++) { let h = HU[k]; const up = o => { const d = HU[o] - HU[k]; if (d > .03 && d < .3 && HU[o] > h) h = HU[o]; }; if (i) up(k - 1); if (i < nx) up(k + 1); if (j) up(k - w); if (j < nz) up(k + w); HT[k] = h; } }
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { let o = n * 40; n++; for (let c = 0; c < 4; c++, o += 10) { const u = i + (c === 1 || c === 2 ? 1 : 0), v = j + (c > 1 ? 1 : 0), p = -X + 2 * X * u / nx, q = -Z + 2 * Z * v / nz; D[o] = x + rx * (cx + p) - rz * (cz + q); D[o + 1] = HT[v * (nx + 1) + u]; D[o + 2] = z + rz * (cx + p) + rx * (cz + q); D[o + 3] = p; D[o + 4] = q; D[o + 5] = hx; D[o + 6] = foot ? 200 + hz : hz; D[o + 7] = F.sx; D[o + 8] = F.sz; D[o + 9] = F.lit; } }
    };
    const planOf = L => { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const q of L) { const b = q.mesh.aabb; x0 = Math.min(x0, b.center.x - b.halfExtents.x); x1 = Math.max(x1, b.center.x + b.halfExtents.x); z0 = Math.min(z0, b.center.z - b.halfExtents.z); z1 = Math.max(z1, b.center.z + b.halfExtents.z); } return [x0, x1, z0, z1]; };
    return c => {
      n = 0; fleet = fleet || app.root.findByName('fleet'); player = player || app.root.findByName('player');
      if (player && !body) { const b = player.findByName('body'); if (b && b.render && b.render.meshInstances[0]) { body = b; plan = planOf(b.render.meshInstances.slice(0, 1)); } }
      if (body) { // laid on the road point by point, not on the body: a squatting car would push one end of it into the road, and at a kerb one flat sheet would hang in the air
        const M = body.getWorldTransform().data, l = Math.hypot(M[0], M[2]) || 1, rx = M[0] / l, rz = M[2] / l, x = M[12], z = M[14], sx = (rx * SUN[0] + rz * SUN[2]) / SUN[1], sz = (-rz * SUN[0] + rx * SUN[2]) / SUN[1], lit = Sky.sunny ? Sky.sunny(x, z) : 1;
        F.x = x; F.z = z; F.rx = rx; F.rz = rz; F.sx = sx; F.sz = sz; F.lit = lit; lay(0, -.02, .925, 2.13, .8, 6, 9, 0); for (let i = 0; i < 4; i++) { const t = TYRES[i]; lay(t[0], t[1], t[2], t[3], .13, 1, 1, 1); }
      }
      if (fleet) for (const g of fleet.children) { const a = g.enabled && g.render && g.render.meshInstances[0]; if (!a || !a.instancingData) continue; const B = g.plan || (g.plan = planOf(g.render.meshInstances)); if (B[0] === B[1]) continue; const M = a.instancingData.vertexBuffer.storage, k = a.instancingCount * Wear.ROW; for (let m = 0; m < k; m += Wear.ROW) if (M[m + 3] >= 0 && (M[m + 12] - c.x) ** 2 + (M[m + 14] - c.z) ** 2 < 12100) quad(M, m, B[0], B[1], B[2], B[3], .03); }
      if (typeof Sim !== 'undefined' && Sim.peds) for (const q of Sim.peds) if (q.on && (q.x - c.x) ** 2 + (q.z - c.z) ** 2 < 3400) { I[12] = q.x; I[13] = City.ground(q.x, q.z); I[14] = q.z; quad(I, 0, -.2, .2, -.2, .2, .015, 1); }
      if (City.nearPosts) { if (Math.hypot(c.x - at.x, c.z - at.z) > 1.5) { at.x = c.x; at.z = c.z; posts.length = 0; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) City.nearPosts(c.x + i * 36, c.z + j * 36, q => { const d = (q[0] - c.x) ** 2 + (q[1] - c.z) ** 2; if (d < 2000) posts.push([d, q[0], q[1], q[2]]); }); posts.sort((a, b) => a[0] - b[0]); if (posts.length > 150) posts.length = 150; }
        for (const q of posts) { I[12] = q[1]; I[13] = City.ground(q[1], q[2]); I[14] = q[2]; const r = Math.min(.6, q[3] + .03); quad(I, 0, -r, r, -r, r, .012, 2); } }
      mesh.primitive[0].count = n * 6; if (n) vb.unlock(0, n * 160); e.enabled = n > 0;
    };
  }

  // ---------- cloud texture: r = ice threads drawn out by the wind, g = where there is cloud, b = finer threads. Tiles, made once
  Sky.cloudTex = cloudTex; function cloudTex(app) { // needs nothing from outside but Tex.sent: paint.js takes its text into a worker
    const mix = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
    const S = 256, H = new Float32Array(65536); let seed = 3; for (let i = 0; i < 65536; i++) { seed = seed * 16807 % 2147483647; H[i] = seed / 2147483647; }
    const n = (x, y, px, py, s) => { const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * a * (a * (a * 6 - 15) + 10), w = b * b * b * (b * (b * 6 - 15) + 10), h = (i, j) => H[(((i % px) + px) % px * 73 + ((j % py) + py) % py * 1117 + s * 4099) & 65535]; return mix(mix(h(i, j), h(i + 1, j), u), mix(h(i, j + 1), h(i + 1, j + 1), u), w); };
    const fbm = (x, y, p, q, s, o, g = .55) => { let v = 0, a = .5, t = 0; for (let k = 0; k < o; k++) { v += a * n(x * p, y * q, p, q, s + k); t += a; a *= g; p *= 2; q *= 2; } return v / t; }, D = new Uint8Array(S * S * 4);
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const x = i / S, y = j / S, w1 = fbm(x, y, 2, 2, 11, 2, .3) - .5, w2 = fbm(x, y, 2, 3, 23, 2, .3) - .5, k = (j * S + i) * 4, Y = y + w1 * .34 + w2 * .10, X = x + w2 * .16;
      const f = fbm(X, Y, 2, 13, 37, 5, .66), g = fbm(X, Y, 5, 40, 91, 3, .6); // hair-fine ice threads drawn out by the wind, in bundles
      D[k] = 255 * clamp((f * .72 + g * .28) * 2.3 - .68, 0, 1); D[k + 1] = 255 * clamp(fbm(x + w2 * .25, y + w1 * .25, 3, 4, 51, 5) * 2.4 - .78, 0, 1); D[k + 2] = 255 * clamp(g * 2.2 - .6, 0, 1); D[k + 3] = 255; }
    return Tex.sent(new pc.Texture(app && app.graphicsDevice, { name: 'cloud', width: S, height: S, format: pc.PIXELFORMAT_RGBA8, mipmaps: true, anisotropy: 4, addressU: pc.ADDRESS_REPEAT, addressV: pc.ADDRESS_REPEAT, minFilter: pc.FILTER_LINEAR_MIPMAP_LINEAR, magFilter: pc.FILTER_LINEAR, levels: [D] }));
  }

  // ---------- city map: the sun does not move, so the shadow of every roof can be swept once and then read at any distance
  function* cityMap(app, small) {
    const yes = app.root.findByName('yes'), mis = yes ? yes.render.meshInstances : [], roofs = mis.filter(m => m.material === City.mats.roof), leaves = mis.filter(m => m.material === City.mats.leaf), RS = small ? 1.5 : 1.15; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; const geo = m => { const p = [], i = []; m.mesh.getPositions(p); m.mesh.getIndices(i); return [p, i]; }, R = roofs.map(geo);
    for (const [p] of R) for (let i = 0; i < p.length; i += 3) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); z0 = Math.min(z0, p[i + 2]); z1 = Math.max(z1, p[i + 2]); } if (x1 < x0) { x0 = z0 = -10; x1 = z1 = 10; } x0 -= 60; x1 += 120; z0 -= 50; z1 += 50;
    const W = Math.ceil((x1 - x0) / RS), D = Math.ceil((z1 - z0) / RS), B = new Float32Array(W * D).fill(-50), T = new Float32Array(W * D).fill(-50), HB = new Float32Array(W * D).fill(-50), HT = new Float32Array(W * D).fill(-50);
    for (const [p, I] of R) for (let t = 0; t < I.length; t += 3) { if (t % 96 === 0) yield; const [a, b, c] = [I[t] * 3, I[t + 1] * 3, I[t + 2] * 3], ax = (p[a] - x0) / RS, az = (p[a + 2] - z0) / RS, bx = (p[b] - x0) / RS, bz = (p[b + 2] - z0) / RS, cx = (p[c] - x0) / RS, cz = (p[c + 2] - z0) / RS, y = p[a + 1], ar = (bx - ax) * (cz - az) - (cx - ax) * (bz - az); if (Math.abs(ar) < 1e-6) continue; for (let j = Math.max(0, Math.ceil(Math.min(az, bz, cz) - .5)); j + .5 <= Math.max(az, bz, cz) && j < D; j++) for (let i = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - .5)); i + .5 <= Math.max(ax, bx, cx) && i < W; i++) { const u = ((bx - ax) * (j + .5 - az) - (i + .5 - ax) * (bz - az)) / ar, w = ((i + .5 - ax) * (cz - az) - (cx - ax) * (j + .5 - az)) / ar; if (u >= -.001 && w >= -.001 && u + w <= 1.001 && y > B[j * W + i]) B[j * W + i] = y; } }
    for (const m of leaves) { yield; const p = geo(m)[0]; for (let i = 0; i < p.length; i += 6) { const a = Math.floor((p[i] - x0) / RS), b = Math.floor((p[i + 2] - z0) / RS); if (a > 0 && b > 0 && a < W - 1 && b < D - 1) for (const o of [0, 1, -1, W, -W]) { const k = b * W + a + o; if (p[i + 1] > T[k]) T[k] = p[i + 1]; } } }
    const slope = SUN[2] / -SUN[0], drop = RS / -SUN[0] * SUN[1]; for (let k = -Math.ceil(Math.abs(slope) * W) - 1; k < D + Math.abs(slope) * W + 1; k++) { if (!(k & 63)) yield; let b = -50, t = -50; for (let i = 0; i < W; i++) { const j = Math.round(k - slope * i); b -= drop; t -= drop; if (j < 0 || j >= D) { b = t = -50; continue; } const q = j * W + i; if (B[q] > b) b = B[q]; if (T[q] > t) t = T[q]; HB[q] = b; HT[q] = t; } }
    const CS = 6, cw = Math.ceil(W * RS / CS) + 1, cd = Math.ceil(D * RS / CS) + 1, V = new Float32Array(cw * cd), GY = new Float32Array(cw * cd); for (let j = 0; j < cd; j++) for (let i = 0; i < cw; i++) { if (!i && !(j & 15)) yield; const x = x0 + i * CS, z = z0 + j * CS; GY[j * cw + i] = City.h(x, z); V[j * cw + i] = Light.tint(x, z); }
    const lerpC = (A, i, j) => { const u = Math.min(cw - 1.001, i * RS / CS), v = Math.min(cd - 1.001, j * RS / CS), a = u | 0, b = v | 0, q = b * cw + a; return mix(mix(A[q], A[q + 1], u - a), mix(A[q + cw], A[q + cw + 1], u - a), v - b); }, half = pc.FloatPacking.float2Half, out = new Uint16Array(W * D * 4);
    for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) { if (!i && !(j & 31)) yield; const k = j * W + i; out[k * 4] = half(HB[k]); out[k * 4 + 1] = half(HT[k]); out[k * 4 + 2] = half(lerpC(V, i, j)); out[k * 4 + 3] = half(lerpC(GY, i, j)); }
    Sky.forget = () => { City.free(HB); Sky.shadeAt = Sky.forget = null; }; Sky.shadeAt = (x, y, z) => { const i = Math.floor((x - x0) / RS), j = Math.floor((z - z0) / RS); return i < 0 || j < 0 || i >= W || j >= D || HB[j * W + i] < y ? 1 : 0; };
    { const q = Math.max(1, Math.round(3 / RS)), w = Math.ceil(W / q), d = Math.ceil(D / q), a = new Uint8Array(w * d); for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) { const k = Math.min(D - 1, j * q) * W + Math.min(W - 1, i * q), y = City.h(x0 + i * q * RS, z0 + j * q * RS) + 1.2; a[j * w + i] = HB[k] < y ? HT[k] < y ? 255 : 120 : 0; }
      Sky.sunny = (x, z) => { const i = Math.floor((x - x0) / RS / q), j = Math.floor((z - z0) / RS / q); return i < 0 || j < 0 || i >= w || j >= d ? 1 : a[j * w + i] / 255; }; } // 1 in the sun, 0 in the shade of a building, between under a tree
    const tex = Tex.sent(new pc.Texture(app.graphicsDevice, { name: 'cityshade', width: W, height: D, format: pc.PIXELFORMAT_RGBA16F, mipmaps: false, minFilter: pc.FILTER_LINEAR, magFilter: pc.FILTER_LINEAR, addressU: pc.ADDRESS_CLAMP_TO_EDGE, addressV: pc.ADDRESS_CLAMP_TO_EDGE, levels: [out] })); for (const a of [B, T, HT, V, GY]) City.free(a); return { tex, rect: [x0, z0, 1 / (W * RS), 1 / (D * RS)], mb: W * D * 8 / 1e6 };
  }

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
      void addAmbient(vec3 worldNormal) {
        #ifndef LT_WEATHER
          ltC = skyCity(vPositionW, dVertexNormalW); // light.js has read it already for walls that show weather
        #endif
        #if LIT_AMBIENT_SOURCE == ENVALATLAS
          dDiffuseLight += processEnvironment(skyOpen(vPositionW, worldNormal));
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
      vec3 calcReflection(vec3 r, float gloss) { vec4 t = textureLod(sky_env, r, saturate(1.0 - gloss) * 5.0); vec3 c = t.rgb * (8.0 - 7.0 * t.a); return processEnvironment(c * c) * ltOpen + ltBack; }
      void addReflection(vec3 r, float gloss) { dReflection += vec4(calcReflection(r, gloss), material_reflectivity); }`);
    app.scene.sky.enabled = false; app.scene.fog.type = pc.FOG_LINEAR; app.scene.fog.start = 0; app.scene.fog.end = 9000; app.scene.fog.color = new pc.Color(...[0, 1, 2].map(c => enc(fit[0][c]) / 255)); app.scene.ambientLight = new pc.Color(0, 0, 0);
  };

  // What the sky is on its own: its colours, tables and pictures, what shiny things mirror of it, and the baked light. main.js runs this while the city is worked out; Sky.build does it if nobody has
  let begun = null; Sky.early = function* (app) {
    if (begun === app) return; begun = app; Sky.texts(app); const dev = app.graphicsDevice, set = (n, v) => dev.scope.resolve(n).setValue(v), fit = fogFit();
    set('sky_f0', fit[0]); set('sky_f1', fit[1]); set('sky_f2', fit[2]); set('sky_sun', [...SUN, HAZE]); set('sky_far', 950); set('sky_sunRGB', SUNLIGHT); set('sky_amb', shadeTint(skyLight)); set('sky_ground', farGround); set('sky_L', SUN); set('sky_wind', [0, 0]);
    const lut = new Uint16Array(NA * NE * 2 * 4); [tinted(LR), tinted(LM)].forEach((T, h) => { for (let k = 0; k < NA * NE; k++) for (let c = 0; c < 4; c++) lut[(h * NA * NE + k) * 4 + c] = pc.FloatPacking.float2Half(c < 3 ? T[k * 3 + c] : 1); });
    set('sky_lut', new pc.Texture(dev, { name: 'skylut', width: NA, height: NE * 2, format: pc.PIXELFORMAT_RGBA16F, mipmaps: false, minFilter: pc.FILTER_LINEAR, magFilter: pc.FILTER_LINEAR, addressU: pc.ADDRESS_CLAMP_TO_EDGE, addressV: pc.ADDRESS_CLAMP_TO_EDGE, levels: [lut] })); yield; set('sky_cloud', window.Paint && (yield* Paint.ready('cloud')) || cloudTex(app)); yield; yield* environment(app); yield; yield* Light.build(app); set('lt_sky', shadeTint(skyLight)); { const l = .2126 * SUNLIGHT[0] + .7152 * SUNLIGHT[1] + .0722 * SUNLIGHT[2]; set('lt_sun', SUNLIGHT.map(v => mix(l, v, .85) * 2.4)); } /* the same white balance takes its share of the sun's warmth out of the light thrown back */ { const o = [0, 0, 0], q = el => { const s = [0, 0, 0]; for (let i = 0; i < 12; i++) { const a = i / 12 * 6.2832; clear(Math.cos(el) * Math.cos(a), Math.sin(el), Math.cos(el) * Math.sin(a), o); const t = seenAs(Math.sin(el)); for (let c = 0; c < 3; c++) s[c] += Math.min(1.6, o[c]) * t[c] / 12; } return s; }; set('lt_hor', q(.06)); set('lt_zen', q(1.0)); Light.sky = [q(.06), q(1)]; } yield;
  };

  Sky.build = function* (app, { small }) { // a generator, run by main.js in small steps while loading
    const t0 = performance.now();
    const dev = app.graphicsDevice, set = (n, v) => dev.scope.resolve(n).setValue(v), chunks = pc.ShaderChunks.get(dev, pc.SHADERLANGUAGE_GLSL), fit = fogFit();
    yield* Sky.early(app);
    const t1 = performance.now(), map = yield* cityMap(app, small), t2 = performance.now(); set('sky_city', map.tex); set('sky_cityR', map.rect); Light.surfaces(City.mats, dev); if (window.Plants && Plants.lit) Plants.lit(chunks); yield; Sky.stats = { parts: [t1 - t0, t2 - t1, performance.now() - t2].map(Math.round), mapMB: map.mb, SUNLIGHT, skyLight, amb: shadeTint(skyLight), farGround, fit };

    Sky.stats.ms = performance.now() - t0; const m = Math.max(...SUNLIGHT), sun = new pc.Entity('sun'); sun.addComponent('light', { type: 'directional', color: new pc.Color(...SUNLIGHT.map(v => enc(v / m) / 255)), intensity: m, castShadows: true, shadowDistance: small ? 58 : 85, shadowResolution: 2048, shadowBias: .02, normalOffsetBias: .02, shadowType: pc.SHADOW_PCF5_16F, numCascades: 1 });
    sun.lookAt(-SUN[0], -SUN[1], -SUN[2]); sun.rotateLocal(90, 0, 0); app.root.addChild(sun);

    const mat = (n, v, f, at) => { const q = new pc.ShaderMaterial({ uniqueName: n, vertexGLSL: v, fragmentGLSL: f, attributes: at }); q.cull = pc.CULLFACE_NONE; q.depthWrite = false; q.update(); return q; }, add = (n, mesh, q, o) => { const mi = new pc.MeshInstance(mesh, q); mi.cull = false; mi.drawOrder = o; const e = new pc.Entity(n); e.addComponent('render', { meshInstances: [mi], castShadows: false, receiveShadows: false, layers: [pc.LAYERID_SKYBOX] }); app.root.addChild(e); return e; };
    const box = new pc.Mesh(dev), s = 10; box.setPositions([-s, -s, -s, s, -s, -s, s, s, -s, -s, s, -s, -s, -s, s, s, -s, s, s, s, s, -s, s, s]); box.setIndices([0, 1, 2, 0, 2, 3, 5, 4, 7, 5, 7, 6, 4, 0, 3, 4, 3, 7, 1, 5, 6, 1, 6, 2, 3, 2, 6, 3, 6, 7, 4, 5, 1, 4, 1, 0]); box.update();
    const dome = add('dome', box, mat('skyDome', VS, FS, { aPosition: pc.SEMANTIC_POSITION }), 0), line = mat('skyLine', VS2, FS2, { aPosition: pc.SEMANTIC_POSITION, aNormal: pc.SEMANTIC_NORMAL, aColor: pc.SEMANTIC_COLOR }); line.cull = pc.CULLFACE_BACK; line.update(); yield; add('skyline', skyline(app), line, 1); yield;

    // Shadow map: a box fixed in size and snapped to whole texels, laid ahead of the camera, so edges never crawl. It is long
    // along the sun's azimuth because low sun flattens the ground in that direction. Beyond it the city map takes over.
    const ground = contacts(app), bounds = new pc.BoundingBox(), hx = -SUN[0] / SUNH, hz = -SUN[2] / SUNH; let far = 0; app.on('framerender', () => {
      const cam = app.systems.camera.cameras[0]; if (!cam) return; const c = cam.entity.getPosition(), f = cam.entity.forward, l = Math.hypot(f.x, f.z) || 1, r = sun.light.shadowDistance * .54, a = (f.x * hx + f.z * hz) / l, b = (-f.x * hz + f.z * hx) / l, u = a * r * 1.5, v = b * r * .74, y = City.h(c.x, c.z) + r * .24;
      bounds.center.set(c.x + hx * u - hz * v, y, c.z + hz * u + hx * v); { const b = bounds.center, z = -(b.x * SUN[0] + b.y * SUN[1] + b.z * SUN[2]), k = Math.ceil(z / 24) * 24 - z; b.x -= SUN[0] * k; b.y -= SUN[1] * k; b.z -= SUN[2] * k; } /* the depth range moves in steps of 24 m along the light: were it to slide, the rounding of depths would make leaf shadows crawl */ bounds.halfExtents.set(r * 1.7, r * .40, r * .70); sun.light.shadowBounds = bounds; app.fire('look', bounds); ground(c); if (far !== cam.farClip) set('sky_far', far = cam.farClip); // 'look': main.js picks what this view and this shadow box need
    });
    let time = 0; const wind = [0, 0]; return { sun, dome, sunDir: SUN, update(c, dt) { time += dt; wind[0] = time * .00022; wind[1] = time * .00009; set('sky_wind', wind); } };
  };
}
