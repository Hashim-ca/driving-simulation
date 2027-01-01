// San Francisco Bay: water surface, far shore, Bay Bridge west span, moored boats, fender piles.
// Water.build(app, cityData, {small}) -> {update(cameraPos, dt)}
//
// Heights: the city's contours use the old city datum. Mean sea level is 0.97 m NAVD88 and the Embarcadero
// promenade about 3.9-4.0 m NAVD88 (about +0.5 m in the city datum), which puts the mean water at -2.5.
// At 13:20 on 22 December 2026 the tide was falling, 0.52 m over the mean of the lowest tides (NOAA station 9414290), about 0.4 m under the mean: -2.9.
// Bridge sources: spans 1,160 / 2,310 / 2,310 / 1,160 ft per half, truss 66 ft wide x 35 ft deep, towers 458 ft (W2, W6)
// and 502 ft (W3, W5), cables 28.75 in, 612 cable bands (about one per 30 ft) from the National Register nomination
// and ketchum.org; pier positions from OpenStreetMap. Assumed: bracing panel count, cable sag of a tenth of the span,
// deck profile between known clearances, the two bents west of the Embarcadero, and all colours.
const Water = { level: -2.9 }; window.Water = Water;
{
  const LV = Water.level, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t;
  const table = T => v => { let i = 0; while (i < T.length - 2 && v > T[i + 1][0]) i++; const [a, p] = T[i], [b, q] = T[i + 1]; return lerp(p, q, clamp((v - a) / (b - a), 0, 1)); };

  // ---------- shared GLSL
  // Everything here can lie beyond the camera's far plane. Past 60% of it, depth is squeezed (linear in 1/w, so flat
  // surfaces stay exact) to end just inside the far plane. Nearer than that it matches the city's own depth.
  const DEPTH = `
uniform mat4 matrix_viewProjection; uniform vec4 camera_params;
vec4 farClip(vec3 p) {
  vec4 c = matrix_viewProjection * vec4(p, 1.0); float f = camera_params.y, n = camera_params.z, s = f * .6;
  if (c.w > s) { float iw = 1.0 / s - (1.0 / s - 1.0 / (.985 * f)) * (1.0 - s / c.w); c.z = c.w * ((f + n) / (f - n) - 2.0 * f * n / (f - n) * iw); }
  return c;
}`;
  // Light, haze and tone mapping are the ones sky.js uses: it sets the sky_* uniforms for every shader. All colours here are linear.
  // uSky holds the clear sky's radiance, for reflections.
  const SKY = `
#include "gammaPS"
#include "tonemappingPS"
uniform sampler2D uSky; uniform vec3 view_position; uniform vec3 sky_f0; uniform vec3 sky_f1; uniform vec3 sky_f2; uniform vec4 sky_sun; uniform vec3 sky_sunRGB; uniform vec3 sky_amb;
vec3 skyAt(vec3 d) { return texture2D(uSky, d.xz / (1.0 + max(d.y, 0.0)) * .5 + .5).rgb; }
vec3 hazeAt(vec3 d) { float c = dot(d.xz, sky_sun.xz) / max(1e-4, length(d.xz) * length(sky_sun.xz)), k = .5 + .5 * c; k *= k * k; return max(vec3(0.0), sky_f0 + c * sky_f1 + k * k * sky_f2); }
vec3 finish(vec3 c, vec3 d, float dist, float strength) { // haze, tone curve, a grain of dither against banding
  c = mix(hazeAt(d), c, exp(-dist * sky_sun.w * mix(strength * vec3(.80, 1.0, 1.32), vec3(1.0), smoothstep(.002, .005, sky_sun.w)))); // blue goes first, in fog all alike and by its whole strength (far.js)
  return gammaCorrectOutput(toneMap(c)) + (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255.0;
}`;

  const WATER_VS = `attribute vec3 vertex_position; varying vec3 vP;${DEPTH}
void main() { vP = vertex_position; gl_Position = farClip(vP); }`;
  const WATER_FS = `varying vec3 vP;${SKY}
uniform sampler2D uWave; uniform sampler2D uShore; uniform vec4 uBox; uniform float uT; uniform vec3 uBody; uniform float uChop;
// the bridge in the water: where the mirrored ray crosses the plane of the bridge, is there roadway, truss or tower? It gets as soft as the water is rough, so chop breaks it into streaks
float mirrored(vec2 p, vec3 R, float sg) {
  vec2 n = vec2(.0848, .9964), a = vec2(.9964, -.0848), o = vec2(1006.5, -346.5) - p; float dn = dot(R.xz, n); if (abs(dn) < .02) return 0.0;
  float t = dot(o, n) / dn; if (t < 0.0 || t > 4000.0) return 0.0; float s = dot(R.xz * t - o, a), y = R.y * t, b = 1.5 + sg * t * .10, road = 55.5 + min(max(s, -255.0) * .029, 26.0);
  float deck = smoothstep(-b, b, y - road + 10.7) * smoothstep(-b, b, road + 1.0 - y) * .8 * smoothstep(-260.0, -250.0, s); vec2 q = abs(vec2(s) - vec2(356.0, 1060.0)); float tow = max(1.0 - smoothstep(3.0, 6.0 + b, q.x), 1.0 - smoothstep(3.0, 6.0 + b, q.y)) * (1.0 - smoothstep(-b, b, y - 146.0)); tow = max(tow, (1.0 - smoothstep(4.0, 7.0 + b, abs(s))) * (1.0 - smoothstep(-b, b, y - 46.0)));
  return max(deck * 11.0 / (11.0 + b), tow * 9.0 / (9.0 + 2.0 * b) * (1.0 - smoothstep(200.0, 600.0, t))) * (1.0 - smoothstep(1200.0, 3600.0, t));
}
// a pier in the water before it: e = the ends of its edge, top = its height above the water
float pier(vec2 p, vec3 R, float sg, vec4 e, float top) {
  vec2 a = e.zw - e.xy, o = e.xy - p; float l = length(a); a /= l; vec2 n = vec2(-a.y, a.x); float t = dot(o, n) / dot(R.xz, n); if (!(t > 0.0 && t < 900.0)) return 0.0;
  float s = dot(R.xz * t - o, a), b = .3 + sg * t * .30; return (1.0 - smoothstep(top - b, top + b, R.y * t * .42)) * smoothstep(-b, b, s) * smoothstep(-b, b, l - s);
}
// slopes in rg, squared slope in b: the mip chain keeps the variance that distance filters out, so far waves turn into roughness instead of shimmer
void layer(vec2 uv, vec2 r, float w, inout vec2 s, inout float v) {
  vec3 t = texture2D(uWave, uv).rgb; vec2 q = t.rg * 2.0 - 1.0; v += w * w * max(t.b * 2.0 - dot(q, q), 0.0);
  s += w * vec2(q.x * r.x - q.y * r.y, q.x * r.y + q.y * r.x);
}
vec2 rot(vec2 p, vec2 r) { return vec2(p.x * r.x + p.y * r.y, -p.x * r.y + p.y * r.x); }
void main() {
  vec3 d = vP - view_position; float dist = length(d); vec3 V = -d / dist; vec2 p = vP.xz;
  vec4 sh = texture2D(uShore, (p - uBox.xy) * uBox.zw);                     // r: distance to a wall, g: under a deck, b: open water
  // where the wind touches the water and where it does not: broad patches, and lanes drawn out along the tide, which runs past the piers (z). Smooth lanes show the pale low sky, ruffled ones darken
  float patchy = texture2D(uWave, p * .00173 + vec2(uT * .0011, -uT * .0007)).a + texture2D(uWave, p.yx * .00061 + uT * .0004).a - 1.0;
  float lane = texture2D(uWave, vec2((p.x + patchy * 90.0) * .0062 + p.y * .0009, p.y * .0006) + uT * vec2(.0009, .0005)).a - .5;
  float amp = uChop * mix(.42, 1.0, sh.b) * mix(.6, 1.0, sh.r) * clamp(1.0 + (patchy * 3.0 + lane * 6.5) * (1.0 - .72 * smoothstep(250.0, 1400.0, dist)), mix(.62, .20, smoothstep(30.0, 150.0, dist)), 1.6);
  // wavelets of a short stretch of water under a light wind: some 3 m from crest to crest and a hand high, most of the slope in ripples under a metre. Three sheets that turn against each other
  vec2 s = vec2(0.0); float v = 0.0;
  layer(rot(p, vec2(1.0, 0.0)) / 31.0 + uT * vec2(.056, .052), vec2(1.0, 0.0), .30, s, v);
  layer(rot(p, vec2(.857, .515)) / 11.0 + uT * vec2(.117, .069), vec2(.857, .515), .66, s, v);
  layer(rot(p, vec2(.788, -.616)) / 2.9 + uT * vec2(.225, .300), vec2(.788, -.616), .95, s, v);
  float far = 1.0 - .8 * smoothstep(90.0, 420.0, dist); s *= amp; v = v * amp * amp * .5 + .0018 + .5 * dot(s, s) * (1.0 - far * far); s *= far; // far off single waves are no longer seen, only how rough the water is                                  // per-axis slope variance not resolved by the normal
  // far away the eye meets the wave faces that lean toward it
  float graze = sqrt(v) * .8; vec3 N = normalize(vec3(-s.x, 1.0, -s.y) + vec3(V.x, 0.0, V.z) * graze * (1.0 - V.y));
  float c = max(dot(N, V), .02), sg = sqrt(v), F = .02 + .98 * pow(1.0 - c, 5.0 * exp(-2.69 * sg)) / (1.0 + 22.7 * pow(sg, 1.5));
  vec3 R = reflect(-V, N); R.y = abs(R.y) + sg * .22; R = normalize(R); vec3 sky = mix(skyAt(R), hazeAt(R), mix(.35, .5, smoothstep(120.0, 900.0, dist))); /* a rough surface mixes in light from lower down */ sky = mix(sky, vec3(.10, .115, .125) * (sky_sun.y + .3) + sky * .22, mirrored(p, R, sg) * (1.0 - .45 * sh.b));
  vec3 calm = normalize(mix(vec3(-V.x, V.y + sg * .22, -V.z), R, .35)); // a pier's image is broken up by the waves as a whole: by single steep ones it would come in black dashes far from its foot
  sky = mix(sky, vec3(.10, .10, .095) * (sky_sunRGB * .25 + sky_amb), .85 * pier(p, calm, sg, vec4(863.0, -54.0, 1046.0, 102.0), 3.6)); // Piers 30-32: the edge of the deck and the dark under it
  sky = mix(sky, vec3(.42, .40, .36) * sky_amb, .8 * pier(p, calm, sg, vec4(603.0, 121.0, 816.0, 310.0), 9.5)); // the long shed of Pier 38, its shaded side
  if (sh.r < .8) { // piers and the sea wall stand mirrored in the water before them: where does the mirrored look go, and is it still low enough when it gets there?
    vec2 g = vec2(texture2DLod(uShore, (p + vec2(6.0, 0.0) - uBox.xy) * uBox.zw, 0.0).r, texture2DLod(uShore, (p + vec2(0.0, 6.0) - uBox.xy) * uBox.zw, 0.0).r) - sh.r; float run = length(R.xz), to = -dot(R.xz, g) / max(run * length(g), 1e-4);
    float wall = smoothstep(.05, .45, to) * (1.0 - smoothstep(1.4, 4.6 + 12.0 * sg, sh.r * 30.0 / max(to, .1) * R.y / run)); sky = mix(sky, vec3(.085, .080, .072) * (sky_sunRGB * .30 + sky_amb), wall * .8 * (1.0 - smoothstep(.5, .8, sh.r)));
  }
  vec3 body = uBody * (sky_sunRGB * sky_sun.y + sky_amb) * mix(.72, 1.0, sh.r) * (1.0 + 1.1 * dot(s, V.xz) + patchy * .10);
  vec3 col = mix(body, sky, F);
  vec3 H = normalize(V + sky_sun.xyz); vec2 hs = -H.xz / max(H.y, .05) - vec2(s.x, s.y); float gv = v + .0016; // sun glitter: chance that a facet has the mirror slope
  float g = exp(-dot(hs, hs) / (2.0 * gv)) / (6.283 * gv) / max(4.0 * c * pow(H.y, 4.0), .04); col += sky_sunRGB * min(g * .0628, 12.0) * (1.0 - sh.g);
  if (sh.r < .13) { // thin lace of foam where it slaps at walls and piles
    float fine = clamp(log2(dist * .09), 0.0, 8.0), lap = (1.0 - smoothstep(.0, .085, sh.r + .05 * patchy)) * smoothstep(.56, .74, texture2DLod(uWave, p * .31 + uT * vec2(.03, -.02), fine).a * .6 + texture2DLod(uWave, p.yx * .083 - uT * .012, max(0.0, fine - 1.9)).a * .5);
    col = mix(col, (sky_sunRGB * sky_sun.y + sky_amb) * .30, lap * .45);
  }
  col = mix(col, vec3(.016, .021, .018) + col * .03, sh.g); // under a deck it is dark, and what little is mirrored there is the deck
  gl_FragColor = vec4(finish(col, d, dist, .5), 1.0);
}`;

  // Lit, vertex-coloured solids (towers, decks, hills). Same tone mapping as the scene, then haze.
  const LIT = `${SKY}
vec3 lit(vec3 alb, vec3 n, vec3 p, float hz) {
  vec3 d = p - view_position; return finish(alb * (sky_sunRGB * max(dot(n, sky_sun.xyz), 0.0) + sky_amb * (.70 + .30 * n.y)), d, length(d), hz);
}`;
  const SOLID_VS = `attribute vec3 vertex_position; attribute vec3 vertex_normal; attribute vec4 vertex_color; varying vec3 vP; varying vec3 vN; varying vec4 vC;${DEPTH}
void main() { vP = vertex_position; vN = vertex_normal; vC = vertex_color; gl_Position = farClip(vP); }`;
  const SOLID_FS = `varying vec3 vP; varying vec3 vN; varying vec4 vC;
${LIT}
void main() { gl_FragColor = vec4(lit(pow(vC.rgb, vec3(2.2)), normalize(vN), vP, vC.a * .55), 1.0); }`;
  // Traffic on both roadways of the bridge: boxes a few pixels long that move along its axis. uRoad: height of the upper roadway every 80 m; uAxis: start, direction; aRun: place, speed.
  // vertex_position: ahead, up, to the side of the middle of the vehicle
  const RUN = { from: -300, step: 80, n: 41 };
  const RUN_VS = `attribute vec3 vertex_position; attribute vec3 vertex_normal; attribute vec4 vertex_color; attribute vec2 vertex_texCoord0; varying vec3 vP; varying vec3 vN; varying vec4 vC;
uniform float uRoad[${RUN.n}]; uniform float uT;${DEPTH}
void main() {
  float whole = ${((RUN.n - 1) * RUN.step).toFixed(1)}, s = mod(vertex_texCoord0.x + vertex_texCoord0.y * uT, whole), k = min(1.0, min(s, whole - s) / 40.0), at = (s + vertex_position.x) / ${RUN.step.toFixed(1)}; int i = int(clamp(floor(at), 0.0, ${(RUN.n - 2).toFixed(1)}));
  float y = mix(uRoad[i], uRoad[i + 1], at - float(i)) + (vertex_texCoord0.y > 0.0 ? -8.6 : 0.0); vec2 a = vec2(.9964, -.0848), q = vec2(1006.5, -346.5) + a * (s + vertex_position.x + ${RUN.from.toFixed(1)}) + vec2(-a.y, a.x) * vertex_position.z;
  vP = vec3(q.x, y + vertex_position.y * k, q.y); vN = vec3(a.x * vertex_normal.x - a.y * vertex_normal.z, vertex_normal.y, a.y * vertex_normal.x + a.x * vertex_normal.z); vC = vertex_color; gl_Position = farClip(vP);
}`;
  // Round members (cables, hangers, truss bars). Never thinner than about a pixel; the missing width becomes transparency, so nothing crawls.
  const LINE_VS = `attribute vec3 vertex_position; attribute vec3 vertex_normal; attribute vec2 vertex_texCoord0; attribute vec4 vertex_color; varying vec3 vP; varying vec3 vS; varying vec3 vT; varying vec2 vQ; varying vec3 vC;
uniform vec3 view_position; uniform mat4 matrix_projection; uniform float uHalfH;${DEPTH}
void main() {
  vec3 to = view_position - vertex_position; float dist = length(to); to /= dist; vec3 side = normalize(cross(vertex_normal, to) + vec3(1e-5, 0.0, 0.0));
  float px = dist / (matrix_projection[1][1] * uHalfH), r = vertex_texCoord0.y, w = max(r, px * .6);
  vP = vertex_position + side * vertex_texCoord0.x * w; vS = side; vT = normalize(cross(side, vertex_normal)); if (dot(vT, to) < 0.0) vT = -vT; vQ = vec2(vertex_texCoord0.x, min(r / w, 1.0)); vC = vertex_color.rgb; gl_Position = farClip(vP);
}`;
  const LINE_FS = `varying vec3 vP; varying vec3 vS; varying vec3 vT; varying vec2 vQ; varying vec3 vC;
${LIT}
void main() { float u = clamp(vQ.x, -1.0, 1.0); vec3 n = normalize(vS * u + vT * sqrt(max(1.0 - u * u, .05))); gl_FragColor = vec4(lit(pow(vC, vec3(2.2)), n, vP, .55), vQ.y); }`;

  // ---------- textures
  // Tiling wave field: 56 sine waves with whole-number wave vectors, spread around the wind (from the west, so toward +x +z here)
  Water.waveTex = waveTex; function* waveTex(dev) { // needs nothing from outside: paint.js takes its text into a worker
    const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
    const N = 256, a = new Uint8Array(N * N * 4), sx = new Float32Array(N * N), sy = new Float32Array(N * N), hh = new Float32Array(N * N); let seed = 11; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    const T = new Float32Array(N); for (let i = 0; i < N; i++) T[i] = Math.sin(i / N * 6.283185);
    // the sheet is bent a little before the waves run over it: crests of straight waves would be as long as the sheet, those of the bay break off after a few lengths
    const X = new Float32Array(N * N), Y = new Float32Array(N * N), bend = (a, b, p) => Math.sin((a * p[0] + b * p[1]) / N * 6.283185 + p[2]);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const m = j * N + i; X[m] = i + 5 * bend(i, j, [1, 2, .4]) + 3 * bend(i, j, [-3, 2, 2.1]) + 1.6 * bend(i, j, [4, 5, 1.2]); Y[m] = j + 5 * bend(i, j, [2, -1, 1.7]) + 3 * bend(i, j, [3, 3, .2]) + 1.6 * bend(i, j, [-5, 4, 3.3]); }
    for (let q = 0; q < 56; q++) {
      yield; const k = 2 + 54 * Math.pow(rnd(), 1.6), th = .78 + (rnd() + rnd() + rnd() - 1.5) * (1.5 + .5 * k / 56) /* the shorter, the less they care where the wind comes from */, kx = Math.round(Math.cos(th) * k), ky = Math.round(Math.sin(th) * k), kl = Math.hypot(kx, ky); if (!kl) continue;
      const slope = Math.pow(kl, -.22), ph = Math.floor(rnd() * N), Q = N / 4;
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const m = j * N + i, t = Math.round(kx * X[m] + ky * Y[m] + ph) & 255, c = T[t + Q & 255], s = T[t]; hh[m] += slope / kl * s; const sharp = c * (1 + .35 * s); sx[m] += slope * sharp * kx / kl; sy[m] += slope * sharp * ky / kl; }
    }
    let ss = 0, h2 = 0; for (let m = 0; m < N * N; m++) { ss += sx[m] * sx[m] + sy[m] * sy[m]; h2 += hh[m] * hh[m]; } const ks = .33 / Math.sqrt(ss / (N * N)), kh = .2 / Math.sqrt(h2 / (N * N));
    for (let m = 0; m < N * N; m++) { const x = clamp(sx[m] * ks, -1, 1), y = clamp(sy[m] * ks, -1, 1); a[m * 4] = (x * .5 + .5) * 255 + .5; a[m * 4 + 1] = (y * .5 + .5) * 255 + .5; a[m * 4 + 2] = Math.min(255, (x * x + y * y) * .5 * 255 + .5); a[m * 4 + 3] = clamp((hh[m] * kh * .5 + .5) * 255, 0, 255); }
    return new pc.Texture(dev, { name: 'waves', width: N, height: N, format: pc.PIXELFORMAT_RGBA8, mipmaps: true, anisotropy: 4, minFilter: pc.FILTER_LINEAR_MIPMAP_LINEAR, magFilter: pc.FILTER_LINEAR, addressU: pc.ADDRESS_REPEAT, addressV: pc.ADDRESS_REPEAT, levels: [a] });
  }
  // Upper half of the sky squashed into a disc: middle = straight up, rim = horizon
  function skyTex(dev) {
    const N = 96, a = new Uint16Array(N * N * 4), half = pc.FloatPacking.float2Half;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { let x = (i + .5) / N * 2 - 1, z = (j + .5) / N * 2 - 1, r = Math.hypot(x, z); if (r > .985) { x *= .985 / r; z *= .985 / r; r = .985; } const y = (1 - r * r) / (1 + r * r), k = 1 + y, c = Sky.seen(x * k, y, z * k), m = (j * N + i) * 4; for (let q = 0; q < 3; q++) a[m + q] = half(Math.min(c[q], 6)); a[m + 3] = half(1); }
    return new pc.Texture(dev, { name: 'watersky', width: N, height: N, format: pc.PIXELFORMAT_RGBA16F, mipmaps: false, minFilter: pc.FILTER_LINEAR, magFilter: pc.FILTER_LINEAR, addressU: pc.ADDRESS_CLAMP_TO_EDGE, addressV: pc.ADDRESS_CLAMP_TO_EDGE, levels: [a] });
  }
  // Around the shore: distance to the nearest wall, what is under a deck, and how sheltered the water is
  const BOX = [380, -456, 860, 896], SN = 192;
  function shoreTex(dev, d) {
    const wet = new Uint8Array(SN * SN), D = new Float32Array(SN * SN), px = BOX[2] / SN, pz = BOX[3] / SN;
    if (d.water) { const [V, I] = d.water; for (let k = 0; k < I.length; k += 3) { const [a, b, c] = [I[k] * 2, I[k + 1] * 2, I[k + 2] * 2], x1 = V[a] / 100, z1 = V[a + 1] / 100, x2 = V[b] / 100, z2 = V[b + 1] / 100, x3 = V[c] / 100, z3 = V[c + 1] / 100, q = (z2 - z3) * (x1 - x3) + (x3 - x2) * (z1 - z3); if (Math.abs(q) < 1e-6) continue; const i0 = Math.max(0, Math.floor((Math.min(x1, x2, x3) - BOX[0]) / px - 1)), i1 = Math.min(SN - 1, Math.ceil((Math.max(x1, x2, x3) - BOX[0]) / px)), j0 = Math.max(0, Math.floor((Math.min(z1, z2, z3) - BOX[1]) / pz - 1)), j1 = Math.min(SN - 1, Math.ceil((Math.max(z1, z2, z3) - BOX[1]) / pz)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const x = BOX[0] + (i + .5) * px, z = BOX[1] + (j + .5) * pz, u = ((z2 - z3) * (x - x3) + (x3 - x2) * (z - z3)) / q, v = ((z3 - z1) * (x - x3) + (x1 - x3) * (z - z3)) / q; if (u >= -.001 && v >= -.001 && u + v <= 1.001) wet[j * SN + i] = 1; } } } else wet.fill(1);
    for (let k = 0; k < SN * SN; k++) D[k] = wet[k] ? 1e3 : 0; const S = SN, at = (i, j) => i < 0 || j < 0 || i >= S || j >= S ? 1e3 : D[j * S + i];
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) D[j * S + i] = Math.min(at(i, j), at(i - 1, j) + 1, at(i, j - 1) + 1, at(i - 1, j - 1) + 1.41, at(i + 1, j - 1) + 1.41); for (let j = S - 1; j >= 0; j--) for (let i = S - 1; i >= 0; i--) D[j * S + i] = Math.min(at(i, j), at(i + 1, j) + 1, at(i, j + 1) + 1, at(i + 1, j + 1) + 1.41, at(i - 1, j + 1) + 1.41);
    const bay = table([[-456, 1], [150, 1], [260, 0], [900, 0]]), a = new Uint8Array(S * S * 4);
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const k = j * S + i, x = BOX[0] + (i + .5) * px, z = BOX[1] + (j + .5) * pz, edge = i < 1 || j < 1 || i > S - 2 || j > S - 2; const out = clamp((x * .755 + z * .656 - 818) / 40 + .5, 0, 1); /* seaward of the breakwater */ a[k * 4] = edge ? 255 : clamp(D[k] * px / 30, 0, 1) * 255; a[k * 4 + 1] = edge || wet[k] ? 0 : 255; a[k * 4 + 2] = 255 * Math.max(bay(z), out); a[k * 4 + 3] = 255; }
    return new pc.Texture(dev, { name: 'shore', width: S, height: S, format: pc.PIXELFORMAT_RGBA8, mipmaps: false, minFilter: pc.FILTER_LINEAR, magFilter: pc.FILTER_LINEAR, addressU: pc.ADDRESS_CLAMP_TO_EDGE, addressV: pc.ADDRESS_CLAMP_TO_EDGE, levels: [a] });
  }

  // ---------- geometry helpers
  const Q = (B, a, b, c, d, col, hz = 255) => { // flat quad, counter-clockwise seen from outside; hz = haze strength (255 = normal)
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1, k = B.p.length / 3;
    for (const p of [a, b, c, d]) { B.p.push(...p); B.n.push(n[0] / l, n[1] / l, n[2] / l); B.c.push(col[0], col[1], col[2], hz); } B.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  };
  const newBuf = () => new City.Buf(true); // normals as fractions: this file sends them to the chip itself
  // a member between two points with a rectangular section: w across (horizontal), h the other way
  const beam = (B, a, b, w, h, col, w2 = w, h2 = h, ref = [0, 1, 0]) => {
    const d = [0, 1, 2].map(k => b[k] - a[k]), l = Math.hypot(...d), t = d.map(v => v / l); if (Math.abs(t[0] * ref[0] + t[1] * ref[1] + t[2] * ref[2]) > .95) ref = [.0848, 0, .9964];
    let s = [t[1] * ref[2] - t[2] * ref[1], t[2] * ref[0] - t[0] * ref[2], t[0] * ref[1] - t[1] * ref[0]]; const m = Math.hypot(...s); s = s.map(v => v / m); const u = [s[1] * t[2] - s[2] * t[1], s[2] * t[0] - s[0] * t[2], s[0] * t[1] - s[1] * t[0]];
    const P = (o, i, j, W, H) => [0, 1, 2].map(k => o[k] + s[k] * i * W / 2 + u[k] * j * H / 2), A = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => P(a, i, j, w, h)), E = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => P(b, i, j, w2, h2));
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; Q(B, A[j], A[i], E[i], E[j], col); } Q(B, E[3], E[2], E[1], E[0], col); Q(B, A[0], A[1], A[2], A[3], col);
  };
  const line = (B, a, b, r, col) => { const d = [0, 1, 2].map(k => b[k] - a[k]), l = Math.hypot(...d), k = B.p.length / 3; for (const [p, s] of [[a, -1], [a, 1], [b, 1], [b, -1]]) { B.p.push(...p); B.n.push(d[0] / l, d[1] / l, d[2] / l); B.t.push(s, r); B.c.push(...col, 255); } B.i.push(k, k + 1, k + 2, k, k + 2, k + 3); };

  // ---------- Bay Bridge, west crossing. s = metres along the axis from pier W1 at the Embarcadero, u = metres to the right (south), heights above the water
  const AX = [.9964, -.0848], ORG = [1006.5, -346.5], SIDE = 353.6, MAIN = 704.1, W2 = 356, W3 = W2 + MAIN, W4 = W3 + SIDE + 14, W5 = W4 + 14 + SIDE, W6 = W5 + MAIN, END = W6 + SIDE;
  const at = (s, u, y) => [ORG[0] + AX[0] * s - AX[1] * u, LV + y, ORG[1] + AX[1] * s + AX[0] * u];
  const half = table([[-520, 36], [-430, 39], [-330, 42.5], [-250, 45.5], [0, 55.5], [180, 61], [W2, 66], [W2 + 180, 70.3], [W2 + 352, 73.6], [W2 + 530, 76.8], [W3, 80], [W3 + 180, 83.2], [W4, 85]]);
  const road = s => { const m = Math.min(s, 2 * W4 - s), w = 45; return m < W4 - 100 ? (half(m - w) + 2 * half(m) + half(m + w)) / 4 : half(m); }; // upper roadway, a little smoothed
  // height of the two roadways (scene y) at a given x, for joining the freeway viaduct on
  Water.deckY = x => { const y = LV + road((x - ORG[0]) / AX[0]); return { upper: y, lower: y - 8.6 }; };
  const TOP = [[W2, 139.6], [W3, 153], [W5, 153], [W6, 139.6]], SAG = MAIN / 10;
  const cable = s => { // parabolas; the side spans carry the same tension, so their sag scales with the square of their length
    const seg = [[0, 55.8, W2, 139.6], [W2, 139.6, W3, 153], [W3, 153, W4 - 14, 87], [W4 + 14, 87, W5, 153], [W5, 153, W6, 139.6], [W6, 139.6, END, 62]].find(g => s <= g[2]) || [W6, 139.6, END, 62], t = clamp((s - seg[0]) / (seg[2] - seg[0]), 0, 1), L = seg[2] - seg[0]; return lerp(seg[1], seg[3], t) - 4 * SAG * (L / MAIN) ** 2 * t * (1 - t);
  };
  function bridge() {
    const S = newBuf(), L = newBuf(), steel = [94, 104, 104], truss = [76, 86, 87], dark = [64, 73, 75], deck = [104, 106, 106], conc = [116, 117, 111], under = [58, 62, 65], HW = 10.05, DEP = 10.7, PAN = 9.2;
    const sect = (s0, s1, u0, u1, a, b, col, bot = col) => { // slab from s0 to s1 between two offsets below the roadway
      const y0 = road(s0), y1 = road(s1), P = (s, y, u, v) => at(s, u, y + v); Q(S, P(s0, y0, u1, b), P(s1, y1, u1, b), P(s1, y1, u0, b), P(s0, y0, u0, b), col); Q(S, P(s0, y0, u0, a), P(s1, y1, u0, a), P(s1, y1, u1, a), P(s0, y0, u1, a), bot);
      Q(S, P(s0, y0, u1, a), P(s1, y1, u1, a), P(s1, y1, u1, b), P(s0, y0, u1, b), col); Q(S, P(s1, y1, u0, a), P(s0, y0, u0, a), P(s0, y0, u0, b), P(s1, y1, u0, b), col);
    };
    const START = -255; // east face of the San Francisco anchorage
    for (let s = START; s < END; s += 36.8) { const e = Math.min(END, s + 36.8); if (s > W4 - 20 && e < W4 + 20) continue; sect(s, e, -9.4, 9.4, -1.5, 0, deck, under); sect(s, e, -9.4, 9.4, -9.9, -8.6, deck, under); for (const g of [-1, 1]) { const a = Math.min(g * 9.4, g * 10.5), b = Math.max(g * 9.4, g * 10.5); sect(s, e, a, b, -1.7, 1.0, truss, under); sect(s, e, a, b, -DEP, -9.0, truss, under); } }
    // stiffening truss: a post at every panel point and one diagonal per panel, alternating
    let n = 0; for (let s = START; s < END - 1; s += PAN, n++) { if (s > W4 - 14 && s < W4 + 5) continue; const e = Math.min(END, s + PAN), far = s > W4; for (const u of [-HW, HW]) { if (!far) line(L, at(s, u, road(s) - 10), at(s, u, road(s) - 1.2), .28, dark); const up = n % 2; line(L, at(s, u, road(s) - (up ? 9.9 : 1.2)), at(e, u, road(e) - (up ? 1.2 : 9.9)), .42, truss); } if (s < W2 + 120) for (const v of [-1.9, -10.3]) line(L, at(s, -9.6, road(s) + v), at(s, 9.6, road(s) + v), .45, under); }
    // main cables with their hangers, one pair of rope groups per panel
    for (const u of [-HW, HW]) {
      const pts = [], add = (a, b, k) => { for (let i = 0; i < k; i++) pts.push([lerp(a, b, i / k), lerp(a, b, (i + 1) / k)]); }; add(0, W2, 12); add(W2, W3, 26); add(W3, W4 - 14, 12); add(W4 + 14, W5, 12); add(W5, W6, 22); add(W6, END, 8);
      for (const [a, b] of pts) line(L, at(a, u, cable(a + 1e-6)), at(b, u, cable(b)), .40, [118, 126, 131]); line(L, at(START, u, road(START) - 9), at(0, u, 55.8), .40, dark);
      for (let s = PAN; s < END; s += PAN) { if (Math.abs(s - W4) < 24 || TOP.some(t => Math.abs(s - t[0]) < 5)) continue; const y = cable(s), r = road(s); if (y > r + 1.6) line(L, at(s, u, y), at(s, u, r + .8), .10, [150, 156, 158]); }
    }
    // steel towers: two battered legs of stepped, cross-shaped section, X-braced
    for (const [s, top] of TOP) {
      const r = road(s), B0 = 13.4, uu = y => lerp(12.4, 10.1, (y - B0) / (top - B0)), leg = y => { const t = (y - B0) / (top - B0); return [lerp(8.4, 5.2, t), lerp(4.6, 3.2, t)]; }, N = 6;
      for (const g of [-1, 1]) for (let i = 0; i < N; i++) { const a = lerp(B0, top, i / N), b = lerp(B0, top, (i + 1) / N), [l0, w0] = leg(a), [l1, w1] = leg(b), P = y => at(s, g * uu(y), y), ref = [AX[0], 0, AX[1]]; beam(S, P(a), P(b), w0 * .58, l0, steel, w1 * .58, l1, ref); beam(S, P(a), P(b), w0, l0 * .60, steel, w1, l1 * .60, ref); }
      const strut = (y, h) => beam(S, at(s, -uu(y), y), at(s, uu(y), y), 3.0, h, steel), cross = (a, b) => { for (const g of [-1, 1]) beam(S, at(s + g * .5, -g * uu(a), a), at(s + g * .5, g * uu(b), b), 2.3, 2.1, steel); };
      const lo = r - DEP - 2, m = (B0 + lo) / 2 + 1, up = r + 8.5, k = (up + top) / 2 - 1; strut(B0 + 2, 3.2); cross(B0 + 3, m); strut(m, 2.2); cross(m, lo); strut(lo, 2.8); strut(up, 2.8); cross(up, k); strut(k, 2.4); cross(k, top - 3); strut(top - 1.6, 3.6);
      for (const g of [-1, 1]) { beam(S, at(s, g * uu(top), top), at(s, g * uu(top), top + 3.4), 4.2, 6.4, steel, 2.6, 3.6, [AX[0], 0, AX[1]]); line(L, at(s, g * uu(top), top + 3.4), at(s, g * uu(top), top + 7), .18, dark); }
      // concrete pier with a fender skirt at the waterline
      const box = (l, w, a, b, col, l2 = l, w2 = w) => beam(S, at(s, 0, a), at(s, 0, b), w, l, col, w2, l2, [AX[0], 0, AX[1]]); box(17, 38, -6, 3.2, [106, 101, 93]); box(14, 34, 3.2, 9, conc, 13, 33); box(12.6, 32, 9, B0, conc);
    }
    const block = (s, l, w, a, b, col, l2 = l, w2 = w) => beam(S, at(s, 0, a), at(s, 0, b), w, l, col, w2, l2, [AX[0], 0, AX[1]]);
    // W4, the concrete centre anchorage both halves of the bridge pull on
    block(W4, 60, 36, -6, 5, [118, 115, 108]); block(W4, 52, 30, 5, 70, conc, 40, 27); block(W4, 40, 27, 70, 87.4, conc, 36, 26);
    // W1 beside the Embarcadero: twin concrete shafts with a cap (13 x 32 m in OpenStreetMap)
    { const g = 2.2; for (const u of [-11.5, 11.5]) beam(S, at(0, u, g), at(0, u, 44.4), 6.4, 11, conc, 4.6, 7.5, [AX[0], 0, AX[1]]); block(0, 7.6, 27.6, 41.6, 44.8, conc); block(0, 5, 22, 21, 23.6, conc); block(0, 12.6, 31, -1, g + 1.6, conc); }
    // two bents on the way up to the anchorage (assumed), then the anchorage itself, x 699-751
    for (const s of [-87, -172]) { const y = road(s) - DEP; for (const u of [-9.5, 9.5]) beam(S, at(s, u * 1.12, 1), at(s, u, y), 2.6, 3.2, steel, 2.2, 2.6, [AX[0], 0, AX[1]]); for (const g of [-1, 1]) beam(S, at(s, -g * 10.4, 4), at(s, g * 9.5, y - 2), 1.2, 1.2, steel); beam(S, at(s, -9.5, y - .9), at(s, 9.5, y - .9), 2.6, 1.8, steel); }
    { const a = -307, b = -255, y = road(b) - DEP; block((a + b) / 2, b - a, 31, -1, y + .6, conc); for (const u of [-12.5, 12.5]) beam(S, at(a, u, road(a) - 5), at(b, u, road(b) - 5), 2, 10.6, conc); sect(a, b, -11.5, 11.5, -1.5, 0, deck, under); sect(a, b, -11.5, 11.5, -9.9, -8.6, deck, under);
      // What Bryant Street looks at from 60 m: its long sides and the end. ASSUMED, as such blocks of the 1930s are: poured in lifts of 2.4 m between boards 2.6 m wide, flat buttresses, a coping, and rain that has run down from it
      const thrown = (i, j) => { const v = Math.sin(i * 12.9898 + j * 78.233) * 43758.5453; return v - Math.floor(v); }, seam = [88, 89, 84];
      const wall = (P, len, y0, hi, out, side, u) => { // P(t, h, o): t metres along the foot, at the height h, o in front of it
        const N = Math.round(len / 2.6), w = len / N, wet = i => .30 * thrown(i, u) ** 2 * (thrown(i, 3) > .3 ? 1 : .2), rows = Math.ceil((Math.max(hi(0), hi(len)) - y0) / 2.4);
        const tone = (i, h, top) => 1 - wet(i) * Math.exp((h - top) / 4.5) - .10 * Math.exp(-h / 3) + .05 * (thrown(i, 9) - .5);
        const face = (p, c, n) => { const k = S.p.length / 3; p.forEach((q, i) => { S.p.push(...q); S.n.push(...n); S.c.push(conc[0] * c[i], conc[1] * c[i], conc[2] * c[i], 255); }); S.i.push(k, k + 1, k + 2, k, k + 2, k + 3); };
        for (let i = 0; i < N; i++) { const s0 = i * w, s1 = s0 + w, t0 = hi(s0), t1 = hi(s1); for (let j = 0; j < rows; j++) { const h = y0 + j * 2.4, p0 = Math.min(t0, h + 2.4), p1 = Math.min(t1, h + 2.4), k = 1 + .07 * (thrown(i + 31, j + u) - .5); if (h >= Math.min(t0, t1)) break; face([P(s0, h, 0), P(s1, h, 0), P(s1, p1, 0), P(s0, p0, 0)], [k * tone(i, h, t0), k * tone(i + 1, h, t1), k * tone(i + 1, p1, t1), k * tone(i, p0, t0)], out); if (j) line(L, P(s0, h, .08), P(s1, h, .08), .022, seam); }
          if (i) line(L, P(s0, y0, .08), P(s0, t0, .08), .016, seam); }
        for (let i = 0; i <= N; i += 4) { const m = Math.min(len - .75, Math.max(.75, i * w)), s0 = m - .75, s1 = m + .75, t = Math.min(hi(s0), hi(s1)) - .5, c = [tone(i, y0, t), tone(i, y0, t), tone(i, t, t), tone(i, t, t)].map(v => v * 1.03), o = .45; face([P(s0, y0, o), P(s1, y0, o), P(s1, t, o), P(s0, t, o)], c, out); for (const [q, e] of [[s0, -1], [s1, 1]]) face([P(q, y0, 0), P(q, y0, o), P(q, t, o), P(q, t, 0)], c, side.map(v => v * e)); face([P(s0, t, 0), P(s1, t, 0), P(s1, t, o), P(s0, t, o)], c, [0, 1, 0]); }
        beam(S, P(0, hi(0) - .1, .05), P(len, hi(len) - .1, .05), .9, .6, [128, 129, 122]);
      };
      for (const g of [-1, 1]) { const out = [-AX[1] * g, 0, AX[0] * g], side = [AX[0], 0, AX[1]]; wall((t, h, o) => at(a + t, (15.62 + o) * g, h), b - a, 0, () => y + .3, out, side, 15); wall((t, h, o) => at(a + t, (13.62 + o) * g, h), b - a, y + .6, t => road(a + t) + .3, out, side, 13); }
      wall((t, h, o) => at(a - .12 - o, t - 15.6, h), 31.2, 0, () => y + .3, [-AX[0], 0, -AX[1]], [-AX[1], 0, AX[0]], 7); // the end towards the city
      }
    return [S, L];
  }

  // Vehicles for RUN_VS. Upper roadway towards the city (-s), lower one away from it, five lanes each; gaps as in thick but moving traffic. GUESS: which and how many
  function traffic() {
    const B = newBuf();
    let seed = 23;
    const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    const paint = [[206, 207, 206], [206, 207, 206], [150, 153, 156], [150, 153, 156], [52, 54, 58], [52, 54, 58], [30, 31, 34], [92, 98, 108], [110, 38, 34], [44, 62, 96]];
    const box = (at, v, x0, x1, y0, y1, half, u, col) => {
      const P = (x, y, z) => [x, y, u + z * half];
      for (const q of [[P(x0, y0, 1), P(x1, y0, 1), P(x1, y1, 1), P(x0, y1, 1)], [P(x1, y0, -1), P(x0, y0, -1), P(x0, y1, -1), P(x1, y1, -1)], [P(x0, y1, 1), P(x1, y1, 1), P(x1, y1, -1), P(x0, y1, -1)], [P(x1, y0, 1), P(x1, y0, -1), P(x1, y1, -1), P(x1, y1, 1)], [P(x0, y0, -1), P(x0, y0, 1), P(x0, y1, 1), P(x0, y1, -1)]]) {
        Q(B, ...q, col);
        for (let i = 0; i < 4; i++) B.t.push(at, v);
      }
    };
    for (const way of [-1, 1]) for (let lane = 0; lane < 5; lane++) {
      const u = (lane - 2) * 3.5;
      const v = way * (17 + lane * 1.3);
      for (let s = rnd() * 60; s < (RUN.n - 1) * RUN.step - 30; s += 26 + 150 * rnd() ** 1.6) {
        const kind = rnd();
        const c = paint[Math.floor(rnd() * paint.length)];
        if (kind < .07 && lane > 2) { // a lorry: cab and box
          box(s, v, -7, 5, .9, 3.9, 1.25, u, [196, 196, 192]);
          box(s, v, way > 0 ? 5.4 : -9.4, way > 0 ? 7.6 : -7.2, .5, 3, 1.2, u, c);
        } else if (kind < .13) box(s, v, -6, 6, .4, 3.2, 1.25, u, [176, 178, 180]);
        else {
          const tall = kind < .55 ? .22 : 0;
          box(s, v, -2.3, 2.3, .28, .95 + tall, .92, u, c);
          box(s, v, -1.7, 1.2, .95 + tall, 1.46 + tall * 1.6, .78, u, [38, 42, 47]);
        }
      }
    }
    return B;
  }

  // ---------- far shore: everything at its real bearing and height. Shapes are approximate, coordinates and heights from general knowledge.
  function farShore() {
    const B = newBuf(), L = newBuf(), nz = (x, s) => Math.sin(x * 1.7 + s) * .5 + Math.sin(x * 3.9 + s * 2.3) * .28 + Math.sin(x * 9.1 + s * .7) * .16 + Math.sin(x * 21 + s) * .08;
    // Hills: one smooth body from the foot to the crest, with spurs and gullies that the sun picks out. Points of the crest: [x, z, height], ordered north to south, seen from the west;
    // foot: share of the way from here to the crest at which the hill begins; cols: houses on the flats, woods in the gullies, grass on the spurs
    const range = (R, foot, cols, rough, hz = 255, sub = 5) => {
      const P = [];
      for (let i = 0; i + 1 < R.length; i++) {
        const [a, b] = [R[i], R[i + 1]];
        for (let k = 0; k < sub; k++) {
          const t = k / sub;
          P.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], (1 - Math.cos(t * Math.PI)) / 2) * (1 + rough * nz((i + t) * 1.3, R.length))]);
        }
      }
      P.push(R[R.length - 1]);
      const rows = 9, n = P.length, at = [], first = B.p.length / 3;
      const spur = (i, v) => nz(i * .55 + v * .9, 3) * .7 + nz(i * 1.7 - v * 1.3, 11) * .45; // -1 gully, 1 spur
      for (let i = 0; i < n; i++) for (let r = 0; r <= rows; r++) {
        const v = r / rows, q = lerp(foot, 1, v), top = P[i][2], body = v * v * (1.6 - .6 * v);
        at.push([lerp(900, P[i][0], q), LV + (r ? 6 + (top - 6) * body * (1 + .55 * spur(i, v) * (1 - v)) : -1), lerp(0, P[i][1], q)]);
      }
      for (let i = 0; i < n; i++) for (let r = 0; r <= rows; r++) {
        const p = (a, b) => at[clamp(a, 0, n - 1) * (rows + 1) + clamp(b, 0, rows)], [a, b, c, d] = [p(i - 1, r), p(i + 1, r), p(i, r - 1), p(i, r + 1)];
        const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [d[0] - c[0], d[1] - c[1], d[2] - c[2]], m = [u[2] * w[1] - u[1] * w[2], u[0] * w[2] - u[2] * w[0], u[1] * w[0] - u[0] * w[1]], l = Math.hypot(...m) * (m[1] < 0 ? -1 : 1) || 1;
        const v = r / rows, s = clamp(.5 + spur(i, v) * .9, 0, 1), town = clamp((.42 - v) / .3, 0, 1) * (.7 + .3 * nz(i * 5.1 + r * 3.3, 2)), k = .9 + .2 * nz(i * 3.7 + r * 5.9, 5);
        B.p.push(...p(i, r));
        B.n.push(m[0] / l, m[1] / l * 1.6, m[2] / l); // a little flatter than it is: the eye reads slopes seen from far off that way
        B.c.push(...[0, 1, 2].map(q => clamp(lerp(lerp(cols[1][q], cols[2][q], s), cols[0][q], town) * k, 0, 255)), hz);
        if (i + 1 < n && r < rows) { const g = first + i * (rows + 1) + r, h = g + rows + 1; B.i.push(g, h, h + 1, g, h + 1, g + 1); }
      }
    };
    const flats = [122, 119, 110], slope = [48, 58, 40], ridge = [98, 100, 70]; // roofs, woods in the gullies, grass that the first rain has made green
    range([[11500, -16500, 0], [13000, -13500, 60], [16500, -10500, 170], [20900, -4326, 310], [19600, -900, 390], [18940, 2570, 581], [18310, 3500, 537], [18200, 5200, 440], [18080, 6960, 537], [17000, 9000, 430], [16110, 10780, 493], [15300, 14000, 400], [14900, 18000, 340], [14450, 22130, 330], [15500, 27000, 300], [16500, 34000, 420], [11140, 52850, 600], [6000, 58000, 0]], .60, [flats, slope, ridge], .13, 50, 6);
    range([[-2600, -25500, 0], [-800, -24500, 330], [-1405, -23892, 784], [600, -21500, 420], [2500, -15000, 260], [4337, -11383, 150], [6500, -12500, 90], [9000, -13000, 60], [10400, -14500, 0]], .9, [slope, slope, ridge], .12, 50, 5);     // Marin
    range([[2500, -9900, 0], [3300, -9300, 60], [4100, -8646, 240], [4927, -7981, 80], [5600, -7400, 0]], .93, [slope, slope, ridge], .1);                                                                                         // Angel Island
    range([[-1500, 7700, 0], [-1900, 6900, 12], [-2300, 6200, 45], [-2979, 5000, 88], [-2600, 4700, 60], [-1500, 3900, 22], [-1700, 2600, 25], [-1983, 1347, 95], [-2750, 1500, 50], [-3300, 700, 0]], .93, [[132, 131, 126], [140, 139, 133], [128, 130, 118]], .1); // Potrero, Hunters Point
    // low shoreline: buildings and trees as a ragged strip
    const strip = (x0, z0, x1, z1, lo, hi, n, col, seed) => { for (let i = 0; i < n; i++) { const t = i / n, u = (i + .55 + .4 * nz(i * 1.9, seed)) / n, h = lo + (hi - lo) * Math.pow(Math.abs(nz(i * 2.7, seed * 1.3)), 1.4), a = [lerp(x0, x1, t), lerp(z0, z1, t)], b = [lerp(x0, x1, Math.max(u, t + .4 / n)), lerp(z0, z1, Math.max(u, t + .4 / n))], c = col.map(v => v * (.88 + .22 * nz(i, seed))); Q(B, [a[0], LV, a[1]], [b[0], LV, b[1]], [b[0], LV + h, b[1]], [a[0], LV + h, a[1]], c); } Q(B, [x0, LV, z0], [x1, LV, z1], [x1, LV + lo, z1], [x0, LV + lo, z0], col); };
    strip(4024, -1729, 4903, -1278, 5, 16, 16, [104, 110, 96], 1); strip(4991, -2989, 4024, -1729, 5, 20, 30, [116, 118, 106], 2);  // Treasure Island
    for (const [x, z, w, h] of [[4211, -1418, 32, 72], [4290, -1500, 40, 38], [4160, -1560, 46, 24], [4400, -1650, 60, 20]]) beam(B, [x, LV, z], [x, LV + h, z], w, w * .8, [138, 140, 140]);
    strip(4300, 3000, 5900, 8200, 5, 15, 40, [112, 114, 102], 3); strip(5900, 8200, 6900, 13500, 5, 13, 24, [112, 114, 102], 4); strip(6900, 13500, 7200, 22000, 5, 12, 20, [118, 118, 108], 5); // Alameda, San Leandro
    strip(9800, -3000, 7400, 1400, 5, 16, 24, [120, 120, 112], 6); strip(7400, 1400, 5500, 2800, 5, 18, 18, [116, 114, 108], 7);     // Emeryville, port of Oakland
    for (let i = 0; i < 16; i++) { const a = nz(i * 3.1, 9), x = 9585 + a * 700, z = 5657 + nz(i * 5.3, 4) * 600, h = 45 + 80 * Math.abs(nz(i * 1.7, 2)); beam(B, [x, LV, z], [x, LV + h, z], 42, 42, [[118, 116, 110], [96, 100, 104], [130, 124, 114], [104, 92, 84]][i % 4]); } // downtown Oakland
    for (let i = 0; i < 14; i++) { // container cranes: A-frame, boom raised on most of them
      const t = i / 13, x = lerp(7250, 5560, t) + nz(i, 1) * 60, z = lerp(1650, 2820, t), c = [158, 163, 165], P = (a, y) => [x + a * .57, LV + y, z + a * .82], w = .9; line(L, P(-14, 0), P(-14, 62), w, c); line(L, P(16, 0), P(16, 62), w, c); line(L, P(-14, 40), P(16, 40), w, c); line(L, P(-40, 45), P(18, 45), 1.6, c); line(L, P(16, 60), P(0, 84), w, c); if (i % 4) line(L, P(16, 45), P(38, 104), 1.4, c); else line(L, P(16, 45), P(78, 45), 1.4, c); line(L, P(0, 84), P(i % 4 ? 38 : 78, i % 4 ? 104 : 45), .4, c);
    }
    { const w = [196, 199, 199], x = 4910, z = -536; beam(B, [x, LV, z], [x, LV + 160, z], 11, 11, w, 7, 7); for (const e of [-1, 1]) line(L, [x, LV + 158, z], [x + (e > 0 ? 330 : -160), LV + 55, z + (e > 0 ? 190 : -60)], .8, w); let p = [5240, LV + 52, -346]; line(L, [4440, LV + 56, -590], [4910, LV + 55, -536], 2.6, w); line(L, [4910, LV + 55, -536], p, 2.6, w); for (let i = 1; i <= 8; i++) { const t = i / 8, q = [lerp(5240, 7420, t), LV + lerp(50, 7, t * t), lerp(-346, 1240, t)]; line(L, p, q, 2.6, w); line(L, [q[0], LV, q[2]], q, 2.2, w); p = q; } } // east span: tower and skyway behind the island
    // Yerba Buena Island: a wooded dome about 1 km by 0.8 km, 103 m high, a road cut at the bridge's end
    const cx = 4110, cz = -640, hgt = (x, z) => { const g = (a, b, h, r, q) => h * Math.exp(-(((x - a) / r) ** 2 + ((z - b) / q) ** 2)); return Math.max(g(4083, -653, 97, 250, 235), g(3890, -800, 58, 150, 150), g(4330, -520, 62, 190, 160), g(4180, -860, 60, 190, 140)) + 6 * nz(x * .012, z * .01) + 4 * nz(z * .021, x * .017); }, U = 40, V = 9, id = [];
    const base = B.p.length / 3; for (let j = 0; j <= V; j++) for (let i = 0; i <= U; i++) { const a = i / U * 6.2832, r = Math.pow(j / V, .8), rx = (470 + 45 * nz(a * 1.3, 2)) * r, rz = (390 + 40 * nz(a * 1.7, 5)) * r, x = cx + Math.cos(a) * rx, z = cz + Math.sin(a) * rz, y = j === V ? -1 : Math.max(4, hgt(x, z) * Math.min(1, (1 - r) * 4 + .15)), e = 8, nx = (hgt(x - e, z) - hgt(x + e, z)) / (2 * e), nq = (hgt(x, z - e) - hgt(x, z + e)) / (2 * e), l = Math.hypot(nx, 1, nq), g = .5 + .5 * nz(x * .03, z * .023), t = j >= V - 1 ? .8 : g > .82 ? .35 : 0, c = [lerp(54 + 16 * g, 112, t), lerp(66 + 16 * g, 108, t), lerp(48 + 9 * g, 90, t)]; B.p.push(x, LV + y, z); B.n.push(nx / l, 1 / l, nq / l); B.c.push(...c, 150); }
    for (let j = 0; j < V; j++) for (let i = 0; i < U; i++) { const k = base + j * (U + 1) + i; B.i.push(k, k + 1, k + U + 2, k, k + U + 2, k + U + 1); }
    return [B, L];
  }

  // ---------- South Beach Harbor: [x, z, heading, length, motor boat?] placed along the finger piers mapped in OpenStreetMap. Which slips are taken is invented.
  const SLIPS = [[500.6,288.0,5.58,12.2,0],[496.6,284.5,5.58,12.0,0],[505.0,292.2,5.58,13.4,0],[504.9,310.1,2.44,14.9,0],[536.8,318.4,5.57,14.0,1],[544.8,345.0,2.44,14.4,0],[572.4,348.3,5.58,13.9,0],[580.6,356.4,5.58,14.7,0],[566.3,364.0,2.43,13.8,1],[452.9,334.0,2.43,12.1,0],[471.9,335.5,5.58,11.8,1],[480.1,358.8,2.43,12.3,0],[476.2,355.1,2.43,12.8,1],[492.7,352.0,5.57,11.6,0],[519.6,392.8,2.44,12.2,0],[515.8,388.7,2.44,13.7,0],[527.4,399.3,2.43,12.5,0],[543.9,396.4,5.57,12.7,1],[539.5,392.9,5.57,13.2,0],[551.8,419.5,2.43,13.4,1],[547.1,416.6,2.43,11.8,0],[439.7,372.6,5.58,9.5,0],[435.5,370.2,5.58,11.3,1],[456.3,386.3,5.57,11.4,0],[456.7,402.2,2.44,11.1,0],[472.2,399.9,5.58,11.0,1],[480.6,422.1,2.43,12.2,0],[476.3,419.3,2.43,10.9,0],[515.3,437.8,5.58,12.3,1],[399.8,408.6,2.43,9.8,0],[409.9,418.2,2.44,11.1,0],[412.7,421.3,2.43,10.2,1],[429.6,422.2,5.57,10.6,1],[450.5,440.3,5.57,10.9,0],[454.5,456.4,2.45,10.9,0],[471.7,471.6,2.45,10.1,0],[475.0,460.5,5.59,9.6,0],[481.4,465.9,5.58,10.0,0],[491.9,474.8,5.58,9.7,0],[397.0,461.1,2.45,11.1,0],[406.3,456.3,5.58,10.6,0],[417.3,465.0,5.57,10.0,0],[406.8,469.7,2.43,11.5,0],[416.9,479.3,2.43,10.0,0],[427.4,474.1,5.57,10.0,0],[447.5,492.0,5.58,11.3,0],[391.3,496.0,5.58,8.9,0],[395.2,511.2,2.44,9.2,0],[402.0,516.6,2.44,10.2,0],[398.4,513.9,2.44,9.6,1],[414.4,527.9,2.44,9.1,0],[411.0,525.4,2.44,8.5,0],[433.3,532.1,5.58,9.4,0],[391.2,555.1,2.44,10.1,1],[399.7,551.3,5.57,9.9,0],[597.9,390.4,2.44,14.3,0],[603.1,375.1,5.58,13.9,0],[616.3,386.6,5.57,14.1,0],[601.8,394.7,2.43,13.1,0],[619.4,409.1,2.44,14.1,1],[642.4,409.7,5.58,15.5,0],[638.6,405.0,5.58,13.3,0],[647.0,431.8,2.44,15.3,0],[664.9,428.6,5.58,15.1,1],[669.6,451.1,2.45,14.9,1],[664.6,447.9,2.45,13.3,0],[572.0,419.8,5.58,12.0,0],[603.1,447.4,5.58,13.4,0],[615.7,457.2,5.58,12.2,0],[614.8,474.6,2.44,12.6,0],[622.9,481.0,2.43,13.6,0],[630.5,488.2,2.44,11.8,1],[535.0,454.6,5.59,11.9,0],[524.0,459.7,2.45,11.4,1],[550.9,467.8,5.57,11.6,0],[547.1,464.5,5.57,11.6,0],[583.2,494.9,5.57,11.0,0],[599.4,524.7,2.44,10.7,0],[488.3,485.9,2.43,9.9,0],[495.1,492.0,2.44,10.0,1],[505.7,500.9,2.44,10.2,0],[512.7,506.7,2.44,10.9,0],[533.5,510.8,5.59,10.2,1],[529.4,508.2,5.59,11.3,0],[540.4,516.1,5.6,10.0,0],[536.6,513.4,5.6,10.4,0],[547.0,522.5,5.57,11.1,0],[547.3,535.9,2.43,10.9,0],[560.9,534.2,5.57,10.0,0],[557.6,544.6,2.44,11.2,0],[471.9,511.9,5.58,9.9,0],[472.3,526.1,2.44,10.8,1],[468.7,522.7,2.44,11.3,0],[479.3,531.8,2.43,11.1,0],[475.6,528.6,2.43,11.0,0],[506.4,542.5,5.59,10.6,0],[513.7,561.5,2.45,11.0,0],[533.7,565.8,5.58,11.1,1],[530.5,562.2,5.58,9.7,0],[537.4,568.3,5.57,10.4,0],[538.2,582.9,2.42,9.7,0],[439.7,537.6,5.59,10.0,0],[446.4,542.9,5.57,8.9,1],[453.0,548.3,5.58,8.8,0],[465.8,559.2,5.59,9.1,1],[463.1,569.8,2.44,8.6,0],[476.0,580.7,2.44,9.1,0],[494.7,584.9,5.57,9.4,0],[495.5,597.0,2.43,9.2,0],[505.2,605.5,2.43,9.6,0],[501.8,602.5,2.43,9.6,0]];
  function boatMesh(motor, cover) { // 12 m boat, bow toward -z, y = 0 at the waterline
    const B = new City.Buf(), H = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), hull = H(motor ? '#eceded' : '#f1f1ec'), boot = H(motor ? '#20304a' : cover), deck = H('#dcd8cc'), glass = H('#1d262c'), alu = H('#c3c8ca'), teak = H('#8d6d4c');
    const beamAt = motor ? [1.75, 1.85, 1.9, 1.85, 1.55, .95, .06] : [1.15, 1.55, 1.8, 1.8, 1.45, .8, .05], sheer = motor ? [1.25, 1.3, 1.35, 1.45, 1.6, 1.8, 2] : [1.0, .95, .95, 1.0, 1.08, 1.2, 1.35], zAt = i => [5.6, 4, 2, 0, -2.4, -4.6, -6][i], rake = [0, 0, 0, 0, .1, .35, .9];
    const ring = i => { const b = beamAt[i], z = zAt(i); return [[-b, sheer[i], z], [-b * .95, .22, z + rake[i] * .7], [-b * .8, -.12, z + rake[i]], [0, -.5, z + rake[i] * 1.3], [b * .8, -.12, z + rake[i]], [b * .95, .22, z + rake[i] * .7], [b, sheer[i], z]]; };
    for (let i = 0; i < 6; i++) { const a = ring(i), b = ring(i + 1); for (let k = 0; k < 6; k++) B.quad(a[k + 1], b[k + 1], b[k], a[k], k === 0 || k === 5 ? hull : boot); B.quad(a[0], b[0], b[6], a[6], deck); }
    { const a = ring(0); B.quad(a[1], a[5], a[6], a[0], hull); }
    const trunk = (z0, z1, w0, w1, y0, y1, col, top, win) => { const P = [[-w0, y0, z0], [w0, y0, z0], [w1, y0, z1], [-w1, y0, z1]], T = P.map(p => [p[0] * .84, y1, p[2] + (p[2] === z1 ? .5 : -.15)]); B.quad(P[0], P[1], T[1], T[0], col); B.quad(P[1], P[2], T[2], T[1], col); B.quad(P[2], P[3], T[3], T[2], win ? glass : col); B.quad(P[3], P[0], T[0], T[3], col); B.quad(T[0], T[1], T[2], T[3], top); const m = (a, b, t, u, o) => [0, 1, 2].map(k => (P[a][k] * (1 - t) + P[b][k] * t) * (1 - u) + (T[a][k] * (1 - t) + T[b][k] * t) * u + (k === 0 ? o : 0)); B.quad(m(1, 2, .1, .35, .012), m(1, 2, .88, .35, .012), m(1, 2, .85, .8, .012), m(1, 2, .1, .8, .012), glass); B.quad(m(3, 0, .12, .35, -.012), m(3, 0, .9, .35, -.012), m(3, 0, .9, .8, -.012), m(3, 0, .15, .8, -.012), glass); };
    const rod = (a, b, r, n, c) => { const d = [0, 1, 2].map(k => b[k] - a[k]), l = Math.hypot(...d), w = d.map(v => v / l), t = Math.abs(w[1]) < .9 ? [0, 1, 0] : [1, 0, 0]; let u = [t[1] * w[2] - t[2] * w[1], t[2] * w[0] - t[0] * w[2], t[0] * w[1] - t[1] * w[0]]; const lu = Math.hypot(...u); u = u.map(v => v / lu); const q = [w[1] * u[2] - w[2] * u[1], w[2] * u[0] - w[0] * u[2], w[0] * u[1] - w[1] * u[0]], s = B.p.length / 3; for (let i = 0; i <= n; i++) { const g = i / n * 6.2832, N = [0, 1, 2].map(k => u[k] * Math.cos(g) + q[k] * Math.sin(g)); B.v(a[0] + N[0] * r, a[1] + N[1] * r, a[2] + N[2] * r, ...N, 0, 0, c); B.v(b[0] + N[0] * r, b[1] + N[1] * r, b[2] + N[2] * r, ...N, 0, 1, c); } for (let i = 0; i < n; i++) { const k = s + i * 2; B.i.push(k, k + 2, k + 3, k, k + 3, k + 1); } };
    if (motor) { trunk(2.6, -3, 1.45, 1.05, 1.35, 2.75, hull, deck, true); trunk(1.6, -1.2, 1.15, .95, 2.75, 3.5, hull, deck, true); rod([0, 3.4, .8], [0, 5.2, 1.3], .05, 4, alu); for (const s of [-1, 1]) { rod([s * 1.5, 1.45, -2.4], [s * .1, 2.6, -5.9], .018, 3, alu); } }
    else {
      trunk(1.2, -3.2, 1.1, .7, .98, 1.5, hull, deck, false); B.quad([-.75, 1.0, 4.6], [.75, 1.0, 4.6], [.85, 1.0, 1.4], [-.85, 1.0, 1.4], teak, [0, 0, 1, 1], teak, [0, 1, 0]);
      const top = 16.2, zm = -1.3; rod([0, 1.4, zm], [0, top, zm], .085, 6, alu); rod([0, 2.35, zm], [0, 2.3, 3.6], .06, 5, alu); rod([0, 2.55, zm + .1], [0, 2.45, 3.4], .17, 6, H(cover)); // furled mainsail in its cover
      rod([0, 1.4, -5.8], [0, top - .6, zm - .1], .06, 4, H('#e9e7df')); rod([0, 1, 5.6], [0, top, zm], .012, 3, alu); for (const s of [-1, 1]) { rod([0, 9.6, zm], [s * .95, 9.7, zm + .1], .03, 3, alu); rod([s * 1.7, 1, zm + .2], [s * .95, 9.7, zm + .1], .012, 3, alu); rod([s * .95, 9.7, zm + .1], [0, top - .3, zm], .012, 3, alu); rod([s * 1.55, 1.55, 4], [s * 1.75, 1.6, -1], .015, 3, alu); rod([s * 1.75, 1.6, -1], [s * .1, 1.95, -5.9], .015, 3, alu); }
    }
    return B;
  }

  // ---------- build
  // the two pictures that need nothing of the city: the sky it mirrors and the waves. main.js has them made while the city is worked out
  let pics = null; Water.early = function* (app) { if (pics) return; pics = [skyTex(app.graphicsDevice)]; yield; pics.push(window.Paint && (yield* Paint.ready('waves')) || (yield* waveTex(app.graphicsDevice))); };
  Water.build = function* (app, d, { small } = {}) { // a generator, run by main.js in small steps while loading
    const dev = app.graphicsDevice, root = new pc.Entity('bay'), stats = { tris: 0, draws: 0 }; app.root.addChild(root);
    yield* Water.early(app); const [st, wt] = pics; pics = null; yield; const sh = shoreTex(dev, d); yield;
    const mat = (name, vs, fs, attributes) => { const m = new pc.ShaderMaterial({ uniqueName: 'bay-' + name, vertexGLSL: vs, fragmentGLSL: fs, attributes }); m.setParameter('uSky', st); m.cull = pc.CULLFACE_NONE; m.update(); return m; };
    const A = { vertex_position: pc.SEMANTIC_POSITION, vertex_normal: pc.SEMANTIC_NORMAL, vertex_color: pc.SEMANTIC_COLOR };
    const wm = mat('water', WATER_VS, WATER_FS, { vertex_position: pc.SEMANTIC_POSITION }), solid = mat('solid', SOLID_VS, SOLID_FS, A), wire = mat('line', LINE_VS, LINE_FS, { ...A, vertex_texCoord0: pc.SEMANTIC_TEXCOORD0 });
    wm.setParameter('uWave', wt); wm.setParameter('uShore', sh); wm.setParameter('uBox', [BOX[0], BOX[1], 1 / BOX[2], 1 / BOX[3]]); wm.setParameter('uBody', [.070, .106, .090]); /* silt: grey-green */ wm.setParameter('uChop', .27); /* a light wind, 3 to 4 m/s (Cox and Munk 1954) */ wire.blendType = pc.BLEND_NORMAL; wire.depthWrite = false; wire.update();
    const mesh = (B, m, name, bucket) => { const g = new pc.Mesh(dev), n = B.p.length / 3; g.setPositions(B.p.view); if (B.n.length) g.setNormals(B.n.view); if (B.t.length) g.setUvs(0, B.t.view); if (B.c.length) g.setColors32(B.c.view); g.setIndices(n > 65535 ? new Uint32Array(B.i) : new Uint16Array(B.i)); g.update(pc.PRIMITIVE_TRIANGLES); const mi = new pc.MeshInstance(g, m); if (bucket !== undefined) mi.drawBucket = bucket; const e = new pc.Entity(name); e.addComponent('render', { meshInstances: [mi], castShadows: false, receiveShadows: false }); root.addChild(e); stats.tris += B.i.length / 3; stats.draws++; stats[name] = B.i.length / 3; return mi; };
    // beyond the far plane the engine would cull these, so test only the direction
    const f0 = new pc.Vec3(), facing = (cx, cz, r) => camera => { const n = camera._node || camera.node; if (!n) return true; const p = n.getPosition(), f = n.forward, dx = cx - p.x, dz = cz - p.z; return dx * f.x + dz * f.z > -r; };

    // a line just inland of the seawall: x for each z
    const coast = table([[-13000, -3000], [-9000, -1500], [-2700, 1040], [-2000, 1215], [-1238, 1275], [-952, 1175], [-600, 1160], [-470, 1105], [-330, 1050], [-237, 990], [-200, 955], [-71, 800], [88, 612], [154, 535], [210, 500], [252, 470], [325, 420], [425, 330], [494, 270], [560, 160], [700, 130], [900, 10], [1450, -420], [2314, -800], [3786, -1200], [5153, -2200], [6747, -2150], [9000, -4000], [26000, -4000]]);
    // water sheet: rows across the shoreline, columns stepping out from just inland of the seawall. City ground hides its inner edge.
    { const zs = [-13000, -9000, -6000, -4000, -2700, -2000, -1500, -1238, -1080, -952, -820, -700, -600]; for (let z = -520; z <= 720; z += 62) zs.push(z); zs.push(820, 940, 1080, 1250, 1450, 1800, 2314, 3000, 3786, 5153, 6747, 9000, 14000, 26000); const xs = [0, 60, 125, 195, 270, 350, 440, 540, 650, 780, 930, 1100, 1350, 1700, 2300, 3400, 6000, 14000], B = newBuf(), n = xs.length;
      zs.forEach((z, j) => xs.forEach((x, i) => { B.p.push(coast(z) + x, LV, z); if (j && i) { const k = j * n + i; B.i.push(k - n - 1, k - 1, k, k - n - 1, k, k - n); } })); const mi = mesh(B, wm, 'water', 20); mi.cull = false; }
    yield; const [S, L] = bridge(); yield; const [F, FL] = farShore(); yield; const span = mesh(S, solid, 'bridge', 30); span.isVisibleFunc = facing(2400, -465, 300); mesh(L, wire, 'cables').isVisibleFunc = facing(2400, -465, 300);
    const run = mat('run', RUN_VS, SOLID_FS, { ...A, vertex_texCoord0: pc.SEMANTIC_TEXCOORD0 }); run.setParameter('uRoad[0]', Float32Array.from({ length: RUN.n }, (_, i) => LV + road(RUN.from + i * RUN.step)));
    { const mi = mesh(traffic(), run, 'bridge traffic', 30); mi.isVisibleFunc = facing(2400, -465, 300); mi.setCustomAabb(span.aabb.clone()); } /* its corners are told round each vehicle's middle: main.js, which asks what is hidden, must hear where they are */ mesh(F, solid, 'shore', 30).cull = false; mesh(FL, wire, 'cranes').isVisibleFunc = facing(6500, 1800, 1500);

    // instanced boats and piles use the city's ordinary painted material, so they take the same sun, shadows and fog
    const fmt = pc.VertexFormat.getDefaultInstancingFormat(dev), M = new pc.Mat4(), R = new pc.Quat(), P3 = new pc.Vec3(), S3 = new pc.Vec3(), base = (g, metal) => { const m = new pc.StandardMaterial(); m.useMetalness = true; m.metalness = metal; m.gloss = g; m.diffuseVertexColor = true; m.vertexColorGamma = true; m.update(); return m; };
    const many = (B, m, n, name, aabb, dynamic, shared) => { const data = new Float32Array(n * 16), vb = new pc.VertexBuffer(dev, fmt, n, { usage: dynamic ? pc.BUFFER_DYNAMIC : pc.BUFFER_STATIC, data }), mi = shared ? new pc.MeshInstance(shared, m) : City.meshFrom(B, m); mi.setInstancing(vb, true); mi.fixed = aabb; /* the box round all of them, for main.js */ mi.instancingCount = n; mi.setCustomAabb(aabb); const e = new pc.Entity(name); e.addComponent('render', { meshInstances: [mi], castShadows: false, receiveShadows: true }); root.addChild(e); stats.tris += B.i.length / 3 * n; stats.draws++; stats[name] = B.i.length / 3 * n; return { data, vb, mi, e }; };
    yield; const boats = [], bm = base(.62, 0), HB = new pc.BoundingBox(new pc.Vec3(560, LV + 7, 430), new pc.Vec3(190, 12, 190));
    [[0, '#27466f'], [0, '#7d2f2c'], [0, '#2f5b4a'], [1, '#27466f']].forEach(([motor, cover], v) => { const list = SLIPS.filter((s, i) => s[4] === motor && (motor || i % 5 < 3 === (v === 0) && (v === 0 || i % 2 === v - 1))); if (list.length) boats.push({ list, ...many(boatMesh(motor, cover), bm, list.length, 'boats' + v, HB, true) }); });
    const bob = t => { boats.forEach((g, q) => { if (g.still) return; g.list.forEach((s, i) => { const k = s[3] / 12, p = i * 2.4 + q; R.setFromEulerAngles(Math.sin(t * .9 + p) * .5, s[2] * 57.2958, Math.sin(t * .67 + p * 1.7) * 1.3); P3.set(s[0], LV + .02 + Math.sin(t * .8 + p) * .035, s[1]); S3.set(k, k, k); M.setTRS(P3, R, S3); g.data.set(M.data, i * 16); }); g.vb.setData(g.data); }); };
    yield; { // the rest of the marina: light hulls with mast and furled sail, 30 triangles each, along the seven docks (OpenStreetMap); which berths are taken is invented. Street view, April 2025: hardly a gap
      let seed = 5; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, L = [], B = new City.Buf(), H = City.kit ? City.kit.H : null, w = [236, 236, 230], q = (a, b, c, e, col) => B.quad(a, b, c, e, col), cv = [48, 72, 108], al = [186, 190, 190], gl = [58, 66, 72], dk = [206, 202, 190];
      const S = [[0, 5.9], [1.5, 2.2], [1.72, -1.2], [1.35, -5.6]], y = [1.25, 1.05, .95, .95]; for (let i = 0; i < 3; i++) for (const s of [-1, 1]) { const [a, z0] = S[i], [b, z1] = S[i + 1], p = [[a * s, y[i], z0], [b * s, y[i + 1], z1], [b * .8 * s, -.1, z1], [a * .8 * s, -.1, z0 - (i ? 0 : .7)]]; s > 0 ? q(p[3], p[2], p[1], p[0], w) : q(p[0], p[1], p[2], p[3], w); } q([-1.35, .95, -5.6], [1.35, .95, -5.6], [1.08, -.1, -5.6], [-1.08, -.1, -5.6], w); q([-1.5, 1.05, 2.2], [1.5, 1.05, 2.2], [0, 1.25, 5.9], [0, 1.25, 5.9], dk); q([-1.35, .95, -5.6], [1.35, .95, -5.6], [1.72, 1, -1.2], [-1.72, 1, -1.2], dk); q([-1.72, 1, -1.2], [1.72, 1, -1.2], [1.5, 1.05, 2.2], [-1.5, 1.05, 2.2], dk);
      q([-1, 1.55, -2.4], [1, 1.55, -2.4], [.7, 1.45, 1.6], [-.7, 1.45, 1.6], w); for (const s of [-1, 1]) s > 0 ? q([1.05, 1, -2.4], [.8, 1, 1.9], [.7, 1.45, 1.6], [1, 1.55, -2.4], gl) : q([-.8, 1, 1.9], [-1.05, 1, -2.4], [-1, 1.55, -2.4], [-.7, 1.45, 1.6], gl);
      for (const [a, c] of [[.1, 0], [0, .1]]) for (const s of [-1, 1]) q([-a * s, 1, .6 - c * s], [a * s, 1, .6 + c * s], [a * s * .7, 15.4, .6 + c * s * .7], [-a * s * .7, 15.4, .6 - c * s * .7], al); for (const s of [-1, 1]) q([.17 * s, 2.05, .5 * -s * -1], [.17 * s, 2.05, -4.2], [.02 * s, 2.6, -4.2], [.02 * s, 2.6, .5], cv), q([.02 * s, 2.6, .5], [.02 * s, 2.6, -4.2], [.17 * s, 2.05, -4.2], [.17 * s, 2.05, .5], cv);
      for (let k = 0; k < 7; k++) { const t = k / 6, a = [484 + (314 - 484) * t, 284 + (484 - 284) * t], b = [671 + (464 - 671) * t, 444 + (612 - 444) * t], l = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; for (const s of [-1, 1]) for (let e = 9; e < l - 6; e += 5.3 + rnd() * .9) { const len = 9.5 + rnd() * 4, o = s * (len / 2 + 1.7), x = a[0] + u[0] * e + u[1] * o, z = a[1] + u[1] * e - u[0] * o; if (rnd() > (z > 440 ? .45 : .74) || SLIPS.some(p => Math.hypot(p[0] - x, p[1] - z) < 8 && Math.abs((p[0] - x) * u[0] + (p[1] - z) * u[1]) < 4.3) || !wetAt(d, x, z)) continue; L.push([x, z, Math.atan2(u[1] * s, -u[0] * s) + (rnd() < .8 ? 0 : Math.PI), len]); } }
      if (L.length) { const g = many(B, bm, L.length, 'slim', HB, false); L.forEach((s, i) => { const k = s[3] / 12; R.setFromEulerAngles(0, s[2] * 57.2958, 0); P3.set(s[0], LV + .02, s[1]); S3.set(k, k * (.86 + .3 * ((i * 37 % 11) / 11)), k); M.setTRS(P3, R, S3); g.data.set(M.data, i * 16); }); g.vb.setData(g.data); g.still = 1; boats.push({ ...g, list: [] }); } }
    yield; { // timber fender piles along the pier decks, and guide piles beside the marina fingers
      const at = [], C = v => v / 100, box = [380, 1240, -456, 440]; for (const L of d.shore || []) for (let i = 0; i + 3 < L.length; i += 2) { const x1 = C(L[i]), z1 = C(L[i + 1]), x2 = C(L[i + 2]), z2 = C(L[i + 3]), l = Math.hypot(x2 - x1, z2 - z1), nx = (z2 - z1) / l, nz = -(x2 - x1) / l; for (let q = Math.min(2.5, l / 2); q < l; q += 7.5) for (const g of [-1, 1]) { const x = x1 + (x2 - x1) * q / l + nx * g * .32, z = z1 + (z2 - z1) * q / l + nz * g * .32; if (x < box[0] || x > box[1] || z < box[2] || z > box[3] || x < coast(z) + 38 || !wetAt(d, x + nx * g * 2.2, z + nz * g * 2.2)) continue; at.push([x, z, City.h(x, z) - LV - .25 + .25 * Math.sin(q * 7 + i), .17]); } }
      SLIPS.forEach(([x, z, a, l], i) => { if (i % 2) at.push([x + Math.cos(a) * l * .2, z - Math.sin(a) * l * .2, 3.4, .16]); });
      const B = new City.Buf(), n = 5, c0 = [46, 42, 36], c1 = [104, 94, 80], c2 = [122, 111, 95]; /* tide line, bleached top */ for (let i = 0; i <= n; i++) { const g = i / n * 6.2832, c = Math.cos(g), s = Math.sin(g); B.v(c, -1, s, c, 0, s, 0, 0, c0); B.v(c, .30, s, c, 0, s, 0, 0, c0); B.v(c, .42, s, c, 0, s, 0, 0, c1); B.v(c, 1, s, c, 0, s, 0, 1, c2); B.v(c, 1, s, 0, 1, 0, 0, 1, c2); } for (let i = 0; i < n; i++) { const k = i * 5; for (let r = 0; r < 3; r++) B.i.push(k + r, k + r + 1, k + r + 6, k + r, k + r + 6, k + r + 5); if (i && i < n - 1) B.i.push(4, (i + 1) * 5 + 4, i * 5 + 4); }
      if (at.length) { // in patches of 170 m, so that those out of view cost nothing
        const cells = new Map(); at.forEach(([x, z, h, r], i) => { const k = Math.floor(x / 170) + ',' + Math.floor(z / 170); if (!cells.has(k)) cells.set(k, []); cells.get(k).push([x, z, h, r, i]); }); let first = null; const pm = base(.2, 0);
        for (const L of cells.values()) { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, y1 = 0; for (const [x, z, h] of L) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); y1 = Math.max(y1, h); } const g = many(B, pm, L.length, 'piles', new pc.BoundingBox(new pc.Vec3((x0 + x1) / 2, LV, (z0 + z1) / 2), new pc.Vec3((x1 - x0) / 2 + .5, y1 + .2, (z1 - z0) / 2 + .5)), false, first); first = first || g.mi.mesh; L.forEach(([x, z, h, r, i], q) => { R.setFromEulerAngles(0, i * 37, 0); P3.set(x, LV, z); S3.set(r, h, r); M.setTRS(P3, R, S3); g.data.set(M.data, q * 16); }); g.vb.setData(g.data); }
      }
    }
    let t = 0; bob(0);
    const update = (cam, dt) => {
      t += dt || 0; wm.setParameter('uT', t % 3600); run.setParameter('uT', t % 3600); wire.setParameter('uHalfH', dev.height / 2);
      const near = Math.hypot(cam.x - 540, cam.z - 430) < 520; for (const g of boats) if (g.e.enabled !== near) g.e.enabled = near; if (near && (!City.seen || City.seen.inView(560, LV + 5, 430, 290))) bob(t); // rock the boats while they can be seen
    };
    update({ x: 0, y: 0, z: 0 }, 0); Water.stats = stats; return { update, stats, root, material: wm };
  };
  // is a point in open water? (point in d.water's triangles)
  function wetAt(d, x, z) { if (!d.water) return true; const V = d.water[0], I = d.water[1]; x *= 100; z *= 100; for (let k = 0; k < I.length; k += 3) { const a = I[k] * 2, b = I[k + 1] * 2, c = I[k + 2] * 2; if (Math.min(V[a], V[b], V[c]) > x || Math.max(V[a], V[b], V[c]) < x || Math.min(V[a + 1], V[b + 1], V[c + 1]) > z || Math.max(V[a + 1], V[b + 1], V[c + 1]) < z) continue; const s = (p, q) => Math.sign((V[q] - V[p]) * (z - V[p + 1]) - (V[q + 1] - V[p + 1]) * (x - V[p])), u = s(a, b), v = s(b, c), w = s(c, a); if ((u >= 0 && v >= 0 && w >= 0) || (u <= 0 && v <= 0 && w <= 0)) return true; } return false; }
}
