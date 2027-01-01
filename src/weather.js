// Weather: the same streets under another sky. The game starts in the clear afternoon it was made for; golden hour, night, fog and rain are for whoever asks for them.
//
//   Weather.init(app)      after the sky stands: remembers the clear sky
//   Weather.set(name)      'clear', 'golden', 'night', 'fog' or 'rain'; returns a promise when a light bake is swapped on demand
//   Weather.next()         the name that follows the present one
//   Weather.name           what it is now
//   Weather.step(dt, eye, cut, velocity)  rain round the eye, using the car's velocity when the view changes
//   Weather.wet            wet roads under rain or after it. The drying preset samples Ground.wet at each tyre.
//   Weather.night          0 by day, 1 at night/dusk: drives lit windows, streetlights and headlights
//
// Nothing here is a program of its own: the falling drops share the one of the lamps' glow (look.js). Sky, haze, ambient light and mirrors read numbers and small pictures that every program looks up by name (sky.js, light.js), and these are what changes.
// So no program is made while driving, and clear weather is to the last bit what it was. Under a closed sky there is no sun: its shadows need not be drawn, which makes night and fog cheaper than sun.
const Weather = { name: 'clear', wet: 0, night: 0, NAMES: ['clear', 'morning', 'golden', 'night', 'wetnight', 'fog', 'rain'] };
if (typeof window !== 'undefined') { window.Weather = Weather; Weather.wet = window.SOMA_WET ? 1 : 0; }
{
  // 22 December, 08:30 PST, San Francisco (68 min after sunrise at 07:22 PST, NOAA with refraction): altitude 10.27 deg, azimuth 130.58 deg, shining over the bay
  const MORNING_SUN = [0.0791, 0.1783, 0.9808];
  // 22 December, 16:00 PST, San Francisco (54 min before sunset at 16:54 PST, NOAA solar ephemeris with refraction): altitude 8.25 deg, azimuth 231.74 deg
  // haze: its colour round the horizon (sky.js, skyHaze). The fit in sky.js follows the glare beside a low sun so closely that hardly any red is left elsewhere, and the sky and all that
  // is far stood in a dull teal. This is the same fit to the glare as the picture shows it (after skyKnee): right at 0, 90 and 180 degrees from the sun
  const GOLDEN = { alt: 8.25, az: 231.74, light: 'light_golden', haze: [[.615, .674, .682], [-.552, -.615, -.635], [3.159, 2.499, 1.688]] };
  // see: how far one sees, metres (contrast down to 2 %, Koschmieder: 3.912 / see). Fog begins below 1000 m, by definition of the weather services; on a street with traffic 600 m is a light one.
  // f1, f2: what the haze has more towards the sun than away from it, and close to the sun (skyHaze). fade: how fast the sky loses that with height, for red, green and blue
  // low, high: the light of the sky at the horizon and overhead, in the units of sky.js. top: how much of the light of the open sky reaches the ground. back: what walls and street throw back.
  // The levels are chosen so that a phone's picture comes out as in photos of a grey day: sky about 210 of 255, concrete about 130 [assumed, by eye]
  const NONE = [0, 0, 0], DUSK = [-.935, .017, -.355];
  const LOOKS = {
    // 08:30 PST, mist over the bay that is lifting: one sees 1500 m (mist, not fog, by definition of the weather services) [assumed], so the bridge and the towers stand in it in layers.
    // Overhead it is thin and pale blue, towards the sun peach, away from it cool [by eye]
    morning: { see: 1500, sun: MORNING_SUN, low: [1.13, 1.15, 1.18], high: [1.04, 1.26, 1.62], top: [1.36, 1.44, 1.56], back: [.90, .78, .62], f1: [.20, .12, .02], f2: [.95, .66, .30], fade: [1.6, 1.6, 1.6], glow: [.32, .21, .08] },
    // 22 December, ~17:30 PST (36 min after sunset): deep twilight-indigo sky, warm sodium/LED street-level bounce, lit windows and streetlights. The sun is 7.1 deg under the horizon at azimuth 246:
    // a band of orange is left there, paler above it, gone some 15 deg up and to the sides [colours and brightness assumed]
    night: { see: 3500, night: 1, sun: DUSK, f1: NONE, f2: [.30, .12, -.05], fade: [13, 8, 5], glow: [.20, .085, .012], low: [.082, .098, .158], high: [.026, .044, .105], top: [.120, .155, .250], back: [.44, .30, .16] },
    // rainy night: wet asphalt mirrors streetlights, headlights and lit shopfronts; falling drops catch the street glow
    wetnight: { see: 2600, night: 1, wet: 1, sun: DUSK, f1: NONE, f2: [.05, .03, .012], fade: [13, 8, 5], low: [.068, .082, .132], high: [.022, .036, .085], top: [.105, .135, .220], back: [.40, .28, .15] },
    fog: { see: 600, low: [1.27, 1.34, 1.40], high: [1.63, 1.70, 1.77], top: [1.58, 1.65, 1.72], back: [.75, .75, .72] },
    // light rain, a millimetre or two an hour: some 4 km to see, clouds a fifth darker than fog with light coming through
    rain: { see: 4000, wet: 1, low: [1.00, 1.07, 1.15], high: [1.23, 1.31, 1.40], top: [1.24, 1.32, 1.41], back: [.65, .66, .65] },
  };
  const NAMES = ['sky_f0', 'sky_f1', 'sky_f2', 'sky_sun', 'sky_sunRGB', 'sky_amb', 'sky_ground', 'lt_hor', 'lt_zen', 'sky_lut', 'sky_env'];
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  let app, dev, sun, clear, own = [], baked = 'light', swept = 'clear', sweptSun, seq = 0;
  const made = {};

  const scope = name => dev.scope.resolve(name);

  function surface(L) {
    // Only falling rain calls for the live reflection on grass. A drying road has a separate material.
    const rain = L && L.wet || 0;
    Weather.wet = typeof window !== 'undefined' && window.SOMA_WET ? 1 : rain;
    Weather.night = L && L.night || 0;
    scope('wx_wet').setValue(rain);
    scope('cb_rain').setValue(Weather.wet); // beads on the unwiped glass during a shower and after it
    scope('lt_night').setValue(Weather.night);
    scope('pl_grey').setValue(L && !L.night ? 1 : 0); // leaves under a closed sky (plants.js)
    if (typeof Ads !== 'undefined' && Ads.plane) Ads.plane.enabled = !L; // nobody tows a banner in the dark, in rain or in fog
    if (typeof Sim !== 'undefined') Sim.wet = Weather.wet > 0;
  }

  Weather.init = a => {
    app = a;
    dev = app.graphicsDevice;
    surface(null);
    sun = app.root.findByName('sun').light;
    clear = {};
    for (const name of NAMES) {
      const v = scope(name).value;
      clear[name] = v && v.length ? Array.from(v) : v;
    }
    clear.light = { sky: Light.plain.sky, sun: Light.plain.sun };
    clear.intensity = sun.intensity;
    clear.color = sun.color ? [sun.color.r, sun.color.g, sun.color.b] : null;
    clear.sunDir = Sky.sunDir;
    clear.sunColor = Sky.sunColor;
    clear.skyLight = Sky.skyLight;
    clear.sunny = Sky.sunny;
    clear.update = sun.shadowUpdateMode;
  };

  // Directional sky cubemap for another hour, built on the CPU (no extra shaders) and downsampled through 8 mip levels
  function sunMirror(G) {
    const side = 128, RAD = Math.PI / 180, S = G.sun, SC = G.sunColor, SK = G.skyLight;
    const FACES = [(u, v) => [1, -v, -u], (u, v) => [-1, -v, u], (u, v) => [u, 1, v], (u, v) => [u, -1, -v], (u, v) => [u, -v, 1], (u, v) => [-u, -v, -1]];
    const step = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    const wall = [.40, .36, .31], road = [.17, .165, .155], amb = c => SK[c] * .62 + SC[c] * .055;
    const packFace = (lin, n) => {
      const out = new Uint8Array(n * n * 4);
      for (let i = 0; i < n * n; i++) {
        const r = Math.sqrt(Math.max(0, lin[i * 3])), g = Math.sqrt(Math.max(0, lin[i * 3 + 1])), b = Math.sqrt(Math.max(0, lin[i * 3 + 2]));
        const a = Math.floor((1 - (Math.max(1, r, g, b) - 1) / 7) * 255) / 255, k = 8 - 7 * a, o = i * 4;
        out[o] = r / k * 255 + .5; out[o + 1] = g / k * 255 + .5; out[o + 2] = b / k * 255 + .5; out[o + 3] = a * 255 + .5;
      }
      return out;
    };
    let cur = FACES.map(face => {
      const lin = new Float32Array(side * side * 3);
      for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) {
        const d = face((i + .5) / side * 2 - 1, (j + .5) / side * 2 - 1), l = Math.sqrt(d[0] * d[0] + d[1] * d[1] + d[2] * d[2]);
        const x = d[0] / l, y = d[1] / l, z = d[2] / l, az = Math.atan2(z, x), o = G.seen(x, Math.max(y, .001), z);
        const e = Math.atan2(y, Math.hypot(x, z)) / RAD, roof = 9 + 13 * Math.abs(Math.sin(az * 2)) + 3 * Math.sin(az * 7 + 1);
        const facing = Math.max(0, -(Math.abs(x) > Math.abs(z) ? Math.sign(x) * S[0] : Math.sign(z) * S[2])), sunny = facing * step(-6, 10, e);
        const t = step(roof - 2, roof + 2, e), g = step(-14, -3, e), idx = (j * side + i) * 3;
        for (let c = 0; c < 3; c++) {
          const w = wall[c] * (amb(c) * .85 + SC[c] * sunny * .62), f = road[c] * (amb(c) + SC[c] * S[1] * .42);
          lin[idx + c] = Math.min(6, (f + (w - f) * g) * (1 - t) + o[c] * t);
        }
      }
      return lin;
    });
    const levels = [cur.map(f => packFace(f, side))];
    for (let n = side >> 1; n >= 1; n >>= 1) {
      cur = cur.map(src => {
        const dst = new Float32Array(n * n * 3), s = n * 2;
        for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
          const o = (j * n + i) * 3, a = (j * 2 * s + i * 2) * 3, b = a + 3, c = a + s * 3, d = c + 3;
          for (let k = 0; k < 3; k++) dst[o + k] = (src[a + k] + src[b + k] + src[c + k] + src[d + k]) * .25;
        }
        return dst;
      });
      levels.push(cur.map(f => packFace(f, n)));
    }
    const E = pc.ADDRESS_CLAMP_TO_EDGE;
    return new pc.Texture(dev, {
      name: 'golden mirror', cubemap: true, width: side, height: side, format: pc.PIXELFORMAT_RGBA8, mipmaps: true,
      minFilter: pc.FILTER_LINEAR_MIPMAP_LINEAR, magFilter: pc.FILTER_LINEAR, addressU: E, addressV: E, levels,
    });
  }

  // Inverse of skyAt in water.js. The centre looks straight up, the rim along the horizon.
  function waterSky(N, seen) {
    const a = new Uint16Array(N * N * 4), half = pc.FloatPacking.float2Half, E = pc.ADDRESS_CLAMP_TO_EDGE, F = pc.FILTER_LINEAR;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      let x = (i + .5) / N * 2 - 1, z = (j + .5) / N * 2 - 1, r = Math.hypot(x, z);
      if (r > .985) { x *= .985 / r; z *= .985 / r; r = .985; }
      const y = (1 - r * r) / (1 + r * r), k = 2 / (1 + r * r), c = seen(x * k, Math.max(y, .001), z * k), o = (j * N + i) * 4;
      a[o] = half(c[0]); a[o + 1] = half(c[1]); a[o + 2] = half(c[2]); a[o + 3] = half(1);
    }
    return new pc.Texture(dev, { name: 'water sky', width: N, height: N, format: pc.PIXELFORMAT_RGBA16F, mipmaps: false, minFilter: F, magFilter: F, addressU: E, addressV: E, levels: [a] });
  }

  function buildGolden() {
    const G = Sky.at(GOLDEN.alt, GOLDEN.az), E = pc.ADDRESS_CLAMP_TO_EDGE, F = pc.FILTER_LINEAR;
    const table = new pc.Texture(dev, { name: 'golden sky', width: 48, height: 64, format: pc.PIXELFORMAT_RGBA16F, mipmaps: false, minFilter: F, magFilter: F, addressU: E, addressV: E, levels: [G.lutData()] });
    G.fit = GOLDEN.haze;
    return { G, table, mirror: sunMirror(G), horizon: { uSky: waterSky(96, G.seen), far_high: G.seen(-.2, .55, .8) } };
  }

  // The light thrown back by streets and walls. Golden hour has a bake of its own; every other sky was made with the one of noon, whichever sky came before it
  async function bake(want, token) {
    if (baked === want || typeof Load === 'undefined' || !Load.model || !Light.swap) return;
    try {
      const buf = await Load.model(want);
      if (token === seq && Light.swap(app, buf)) baked = want;
    } catch (e) { console.warn('light bake ' + want + ' did not load', e); }
  }

  async function swapLight(want, sunDir, mode, token) {
    await bake(want, token);
    if (token !== seq) return;
    // Overcast skies replace the exposure sampler with zero but leave the shadow map in place.
    if (Sky.sweep && swept !== mode) { Sky.sweep(sunDir); swept = mode; if (mode === 'clear') Sky.sunny = clear.sunny; sweptSun = Sky.sunny; }
    else if (swept === mode && sweptSun) Sky.sunny = sweptSun;
  }

  // The sky of a look, height su (sine), cc: cosine of the bearing from the sun. At the horizon it is the haze (sky.js, skyHaze), or far houses stand against it in another colour
  function air(L, cc, su) {
    const k = ((1 + cc) / 2) ** 6, c = mix(L.low, L.high, L.night ? su : 1 - Math.exp(-L.fade[0] * su));
    return c.map((v, i) => v + (cc * L.f1[i] + k * L.f2[i]) * Math.exp(-L.fade[i] * su));
  }

  // The glow round the sun fades with height, after sunset sooner. None at the horizon: the haze before the houses has none either
  const glowing = (L, su) => Math.exp(-su * (L.night ? 8 : 3.5)) * Math.min(1, su * 12);

  // The table the sky is read from (sky.js, SKYCOL): the same light at every bearing. The shader multiplies by the phase of clear air, which is taken out here
  function table(L) {
    const w = 48, h = 64, halfH = h / 2, data = new Uint16Array(w * h * 4), half = pc.FloatPacking.float2Half, S = L.sun || clear.sky_sun, flat = Math.hypot(S[0], S[2]);
    for (let j = 0; j < halfH; j++) {
      const up = (j / (halfH - 1)) ** 2 * Math.PI / 2, su = Math.sin(up), grey = mix(L.low, L.high, su), gFade = glowing(L, su);
      for (let i = 0; i < w; i++) {
        const cc = Math.cos(i / (w - 1) * Math.PI), toSun = Math.cos(up) * cc * flat + su * S[1], phase = .0596831 * (1 + toSun * toSun);
        let c = grey;
        if (L.fade) { // SKYCOL lays a pale band of sky_f0 over the lowest sky: taken out here, so that air() is what one sees
          const bay = .5 + .5 * cc * S[0] / flat, band = (.55 + .20 * bay * bay) * Math.exp(-su * (15 - 3 * bay));
          c = air(L, cc, su).map((v, k) => Math.max(0, v - band * L.low[k] * 1.08) / (1 - band));
        }
        for (let k = 0; k < 3; k++) data[(j * w + i) * 4 + k] = half(c[k] / phase);
        if (L.glow) for (let k = 0; k < 3; k++) data[((j + halfH) * w + i) * 4 + k] = half(L.glow[k] * gFade);
      }
    }
    const E = pc.ADDRESS_CLAMP_TO_EDGE, F = pc.FILTER_LINEAR;
    return new pc.Texture(dev, { name: 'grey sky', width: w, height: h, format: pc.PIXELFORMAT_RGBA16F, mipmaps: false, minFilter: F, magFilter: F, addressU: E, addressV: E, levels: [data] });
  }

  // What shiny things mirror (sky.js, mirrors): sky above the roofs, grey fronts, a grey street; softer at every level. Colours as roots, a shared factor in alpha; that one is rounded down, or the
  // strongest colour would not fit its byte and come out as nothing
  function mirror(L) {
    const side = 128, levels = [], wall = mix(NONE, L.night ? L.back : L.high, L.night ? .22 : .30), road = mix(NONE, L.night ? L.back : L.high, L.night ? .10 : .16);
    const FACES = [(u, v) => [1, -v, -u], (u, v) => [-1, -v, u], (u, v) => [u, 1, v], (u, v) => [u, -1, -v], (u, v) => [u, -v, 1], (u, v) => [-u, -v, -1]];
    const step = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    for (let n = side, l = 0; n >= 1; n >>= 1, l++) {
      const soft = .05 + .16 * Math.min(l, 5);
      levels.push(FACES.map(face => {
        const out = new Uint8Array(n * n * 4);
        for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
          const d = face((i + .5) / n * 2 - 1, (j + .5) / n * 2 - 1), y = d[1] / Math.sqrt(d[0] * d[0] + d[1] * d[1] + d[2] * d[2]);
          const sky = step(.28 - soft, .28 + soft, y), down = step(-.12 + soft, -.12 - soft, y), root = [0, 0, 0];
          for (let k = 0; k < 3; k++) {
            const front = wall[k] + (road[k] - wall[k]) * down, over = L.low[k] + (L.high[k] - L.low[k]) * Math.max(0, y);
            root[k] = Math.sqrt(front + (over - front) * sky);
          }
          const a = Math.floor((1 - (Math.max(1, root[0], root[1], root[2]) - 1) / 7) * 255) / 255, o = (j * n + i) * 4;
          for (let k = 0; k < 3; k++) out[o + k] = root[k] / (8 - 7 * a) * 255 + .5;
          out[o + 3] = a * 255 + .5;
        }
        return out;
      }));
    }
    const E = pc.ADDRESS_CLAMP_TO_EDGE;
    return new pc.Texture(dev, {
      name: 'grey mirror', cubemap: true, width: side, height: side, format: pc.PIXELFORMAT_RGBA8, mipmaps: true,
      minFilter: pc.FILTER_LINEAR_MIPMAP_LINEAR, magFilter: pc.FILTER_LINEAR, addressU: E, addressV: E, levels,
    });
  }

  // The bay and the far towers keep a picture of the sky of their own
  function horizon(L) {
    // A tilted wave sees a different part of the sky. Only a glow
    // needs finer steps. In the morning the same forward scattering as table() and sky.js.
    const uSky = waterSky(L.fade ? 32 : 16, (x, y, z) => {
      const S = L.sun, c = L.fade ? air(L, (x * S[0] + z * S[2]) / Math.max(1e-4, Math.hypot(x, z) * Math.hypot(S[0], S[2])), y) : mix(L.low, L.high, y);
      if (L.glow) {
        const t = x * S[0] + y * S[1] + z * S[2];
        const f = glowing(L, y) * Math.min(3.2, Sky.phaseM(t));
        for (let i = 0; i < 3; i++) c[i] += L.glow[i] * f;
      }
      return c;
    });
    return { uSky, far_high: mix(L.low, L.high, .5) };
  }
  // Save each original once. Fog and rain need different pictures when switching directly between them.
  function owners() {
    const found = new Set(), out = [];
    for (const r of app.root.findComponents('render')) for (const q of r.meshInstances) {
      const m = q.material;
      if (!m || found.has(m)) continue;
      found.add(m);
      for (const name of ['uSky', 'far_high']) {
        const p = m.getParameter(name);
        if (p) out.push({ m, name, was: p.data });
      }
    }
    return out;
  }

  // ---------- the drops: one mesh of thin quads in a box that goes with the eye. Every drop keeps its place in the world while the eye drives through; what leaves the box on one side comes in on the other.
  // Light rain has drops of about 1.5 mm, which fall at 5.5 m/s (Gunn and Kinzer, 1949). A phone's camera holds the shutter open for some 1/45 of a second under a dark sky, and the way they go against the eye in that time is the streak
  const BOX = [15, 9, 15], FALL = 5.5, SHUTTER = 1 / 45, SMALL = 1200, LARGE = 1900;
  const wind = [.7, -FALL, .5];
  let rain = null;

  // Let warm() see the disabled mesh too. The first switch to rain must not link a program while driving.
  Weather.prepare = a => {
    if (rain) return;
    app = a;
    dev = app.graphicsDevice;
    scope('cb_rain').setValue(Weather.wet); // the cabin can warm up before Weather.init
    rain = drops();
    rain.e.enabled = false;
  };

  // Part of the lamps' glow (look.js), so that rain needs no program more: Safari forgets a third of them at the 97th. seed: where in the box; corner: -1 or 1 across, 0 or 1 along. Gives the place, and in fade how much is seen
  Weather.DROP = `
    uniform vec3 view_position; uniform vec3 wx_fell; uniform vec3 wx_way; uniform vec3 wx_sky; uniform vec3 wx_ahead; uniform float wx_much; uniform vec4 uScreenSize;
    uniform highp vec4 beam_origin; uniform highp vec4 beam_axis; uniform highp vec4 beam_across;
    vec3 wx_light; // what a drop shines with: look.js paints with it
    // At night the player's own lamps (main.js) light the drops before the car: most below the cut of the dipped beam, a little above it
    float dropBeam(vec3 p) {
      if (beam_origin.w <= 0.0) return 0.0;
      vec3 ray = p - beam_origin.xyz; float f = dot(ray, beam_axis.xyz), side = dot(ray, beam_across.xyz) / (0.9 + 0.30 * max(f, 0.0)), up = dot(ray, cross(beam_across.xyz, beam_axis.xyz));
      return smoothstep(0.0, 1.0, f) * exp(-0.10 * max(f, 0.0) - side * side) * mix(1.0, 0.35, smoothstep(-0.1, 0.5, up)) * exp(-0.6 * max(up, 0.0)) * 0.8 * (beam_axis.w + beam_across.w);
    }
    vec3 dropAt(vec3 seed, vec2 corner, out float fade) {
      vec3 box = vec3(${BOX.map(v => v.toFixed(1)).join(', ')}), q = (fract(seed + (wx_fell - view_position - wx_ahead) / box) - 0.5) * box, p = q + wx_ahead;
      float d = length(p), lit = dropBeam(p + view_position); wx_light = wx_sky + vec3(1.0, 0.96, 0.87) * lit; vec3 edge = abs(q) * 2.0 / box, side = cross(wx_way, p);
      float inv = inversesqrt(max(dot(side, side), 1e-8));
      vec3 across = side * inv; // the flat side always to the eye
      vec4 c = matrix_viewProjection * vec4(p + view_position, 1.0);
      float wide = 0.0014, pixel = 1.2 * max(c.w, 0.1) * uScreenSize.w; // never thinner than a pixel; what it is made wider it loses in strength
      fade = smoothstep(2.0, 3.4, d) * (1.0 - smoothstep(0.75, 0.98, max(edge.x, max(edge.y, edge.z)))) * min(1.0, wide / pixel + 0.18 + 0.30 * lit) * wx_much; // none before the lens, none inside the car
      // Spread the same light along a longer streak. Only travel across the
      // line of sight stretches it. Its length there is length(side) / d.
      fade *= min(1.0, ${(Math.hypot(...wind) * SHUTTER).toFixed(7)} * d * inv);
      return p + view_position + across * corner.x * max(wide, pixel) + wx_way * corner.y;
    }`;

  function drops() {
    const n = Math.min(innerWidth, innerHeight) < 620 ? SMALL : LARGE, at = new Float32Array(n * 12), end = new Float32Array(n * 8), idx = new Uint16Array(n * 6);
    let seed = 7;
    const chance = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    for (let i = 0; i < n; i++) {
      const p = [chance(), chance(), chance()];
      for (let k = 0; k < 4; k++) {
        at.set(p, (i * 4 + k) * 3);
        end[(i * 4 + k) * 2] = k === 1 || k === 2 ? 1 : -1;
        end[(i * 4 + k) * 2 + 1] = k > 1 ? 1 : 0;
      }
      idx.set([0, 1, 2, 0, 2, 3].map(v => i * 4 + v), i * 6);
    }
    const mesh = new pc.Mesh(dev);
    mesh.setPositions(at);
    mesh.setUvs(0, end);
    mesh.setColors32(new Uint8Array(n * 16));
    mesh.setIndices(idx);
    mesh.update();
    mesh.aabb = new pc.BoundingBox(new pc.Vec3(), new pc.Vec3(2000, 200, 2000));
    const m = Look.glowing(); // the program of the lamps' glow, which knows drops by the colour's last number: no program of their own
    m.setParameter('wx_sky', [.88, .90, .92]);
    m.setParameter('wx_ahead', NONE);
    m.setParameter('wx_fell', [0, 0, 0]);
    m.setParameter('wx_way', [0, -FALL * SHUTTER, 0]);
    m.setParameter('wx_much', .5);
    m.blendType = pc.BLEND_NORMAL;
    m.depthWrite = false;
    m.cull = pc.CULLFACE_NONE;
    m.update();
    const mi = new pc.MeshInstance(mesh, m), e = new pc.Entity('rain');
    mi.cull = false;
    mi.drawOrder = 9;
    e.addComponent('render', { meshInstances: [mi], castShadows: false, receiveShadows: false });
    app.root.addChild(e);
    return { e, m, fell: [0, 0, 0], way: [0, -FALL * SHUTTER, 0], ahead: [0, 0, 0], was: [0, 0, 0], first: true, much: 1 };
  }

  Weather.step = (dt, eye, cut, velocity) => {
    if (!rain || !rain.e.enabled) return;
    const { fell, way, ahead, m, was } = rain;
    // A switch from chase to seat moves the eye several metres in one frame.
    // Start where the car is, or the drops can briefly streak upwards.
    const fresh = rain.first || cut, follow = fresh ? 1 : Math.min(1, dt * 12);
    // under a bridge none falls: there the ground sees little of the sky
    const open = Math.max(0, Math.min(1, (Light.open(eye.x, eye.z) - .12) / .15));
    rain.much = fresh ? open : rain.much + (open - rain.much) * Math.min(1, dt * 6);
    for (let k = 0; k < 3; k++) {
      const now = k === 0 ? eye.x : k === 1 ? eye.y : eye.z;
      const v = fresh ? velocity?.[k] ?? 0 : dt > 0 ? (now - was[k]) / dt : 0;
      fell[k] = (fell[k] + wind[k] * dt) % (BOX[k] * 64);
      way[k] += ((wind[k] - Math.max(-40, Math.min(40, v))) * SHUTTER - way[k]) * follow;
      was[k] = now;
    }
    // From behind the car the drops stand some 7 m ahead, round the car and in its lamps, not half of them behind the camera. Nothing jumps when it moves: a drop keeps its place, only the edge of the box goes
    const P = typeof window !== 'undefined' && window.SOMA && window.SOMA.P, x = P ? P.x - eye.x : 0, z = P ? P.z - eye.z : 0, far = Math.hypot(x, z), k = far > 2.5 ? Math.min(1, (far - 2.5) / 1.5) * 7 / far : 0;
    ahead[0] = x * k; ahead[2] = z * k;
    rain.first = false;
    m.setParameter('wx_ahead', ahead);
    m.setParameter('wx_fell', fell);
    m.setParameter('wx_way', way);
    m.setParameter('wx_much', rain.much * .8);
  };

  Weather.next = () => Weather.NAMES[(Weather.NAMES.indexOf(Weather.name) + 1) % Weather.NAMES.length];

  Weather.set = name => {
    if (!clear || name === Weather.name || !Weather.NAMES.includes(name)) return;
    Weather.name = name;
    const token = ++seq, L = LOOKS[name];
    surface(L);
    const falling = !!(L && L.wet);
    if (falling && !rain) rain = drops();
    if (rain) {
      rain.e.enabled = falling;
      rain.first = true;
      if (falling) rain.m.setParameter('wx_sky', L.night ? [.38, .36, .34] : [.88, .90, .92]);
    }
    if (name === 'golden') {
      const T = made.golden || (made.golden = buildGolden()), G = T.G, m = Math.max(...G.sunColor);
      if (!own.length) own = owners();
      scope('sky_f0').setValue(G.fit[0]);
      scope('sky_f1').setValue(G.fit[1]);
      scope('sky_f2').setValue(G.fit[2]);
      scope('sky_sun').setValue([...G.sun, G.haze]);
      scope('sky_sunRGB').setValue(G.sunColor);
      scope('sky_amb').setValue(G.amb);
      scope('sky_ground').setValue(G.farGround);
      scope('lt_hor').setValue(G.hor);
      scope('lt_zen').setValue(G.zen);
      scope('sky_lut').setValue(T.table);
      scope('sky_env').setValue(T.mirror);
      Sky.sunColor = G.sunColor;
      Sky.skyLight = G.skyLight;
      Light.shade(dev, G.amb, G.back);
      for (const o of own) o.m.setParameter(o.name, T.horizon[o.name]);
      if (sun.color) sun.color.set(...G.sunColor.map(v => G.enc(v / m) / 255));
      sun.intensity = m;
      sun.shadowUpdateMode = clear.update;
      Sky.flat = false;
      if (Sky.aim) Sky.aim(G.sun);
      return swapLight(GOLDEN.light, G.sun, 'golden', token);
    }
    if (!L) {
      for (const n of NAMES) scope(n).setValue(clear[n]);
      Sky.sunColor = clear.sunColor;
      Sky.skyLight = clear.skyLight;
      Light.shade(dev, clear.light.sky, clear.light.sun);
      for (const o of own) o.m.setParameter(o.name, o.was);
      if (sun.color && clear.color) sun.color.set(...clear.color);
      sun.intensity = clear.intensity;
      sun.shadowUpdateMode = clear.update;
      Sky.flat = false;
      if (Sky.aim) Sky.aim(clear.sunDir);
      if (baked !== 'light' || swept !== 'clear') return swapLight('light', clear.sunDir, 'clear', token);
      Sky.sunny = clear.sunny;
      return;
    }
    const T = made[name] || (made[name] = { table: table(L), mirror: mirror(L), horizon: horizon(L) }), S = L.sun || clear.sky_sun;
    if (!own.length) own = owners();
    scope('sky_f0').setValue(L.low);
    scope('sky_f1').setValue(L.f1 || NONE);
    scope('sky_f2').setValue(L.f2 || NONE);
    scope('sky_sun').setValue([S[0], S[1], S[2], 3.912 / L.see]);
    scope('sky_sunRGB').setValue(NONE);
    scope('sky_amb').setValue(L.top);
    scope('sky_ground').setValue(mix(NONE, L.low, .5));
    scope('lt_hor').setValue(L.low);
    scope('lt_zen').setValue(L.high);
    scope('sky_lut').setValue(T.table);
    scope('sky_env').setValue(T.mirror);
    Sky.sunColor = NONE;
    Sky.skyLight = L.top;
    Light.shade(dev, L.top, L.back);
    for (const o of own) o.m.setParameter(o.name, T.horizon[o.name]);
    sun.intensity = 0;
    sun.shadowUpdateMode = pc.SHADOWUPDATE_NONE;
    Sky.sunny = () => 0;
    Sky.flat = true;
    if (baked !== 'light') return bake('light', token);
  };
}
