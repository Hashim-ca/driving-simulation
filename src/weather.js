// Weather: the same streets under another sky. The game starts in the clear afternoon it was made for; fog and rain are for whoever asks for them.
//
//   Weather.init(app)      after the sky stands: remembers the clear sky
//   Weather.set(name)      'clear', 'fog' or 'rain'; at once, so whoever calls hides the change (main.js, #blink)
//   Weather.next()         the name that follows the present one
//   Weather.name           what it is now
//   Weather.step(dt, eye)  every picture: lets the rain fall round the eye; nothing to do in other weather
//   Weather.wet            wet roads under rain or after it. The drying preset samples Ground.wet at each tyre.
//
// Nothing here but the falling drops is a shader, and theirs is warmed behind the loading screen. Sky, haze, ambient light and mirrors read numbers and small pictures that every program looks up by name (sky.js, light.js), and these are what changes.
// So no program is made while driving, and clear weather is to the last bit what it was. Under a closed sky there is no sun: its shadows need not be drawn, which makes fog cheaper than sun.
const Weather = { name: 'clear', wet: 0, NAMES: ['clear', 'fog', 'rain'] };
if (typeof window !== 'undefined') { window.Weather = Weather; Weather.wet = window.SOMA_WET ? 1 : 0; }
{
  // see: how far one sees, metres (contrast down to 2 %, Koschmieder: 3.912 / see). Fog begins below 1000 m, by definition of the weather services; on a street with traffic 600 m is a light one.
  // low, high: the light of the sky at the horizon and overhead, in the units of sky.js. top: how much of the light of the open sky reaches the ground. back: what walls and street throw back.
  // The levels are chosen so that a phone's picture comes out as in photos of a grey day: sky about 210 of 255, concrete about 130 [assumed, by eye]
  const LOOKS = {
    fog: { see: 600, low: [1.27, 1.34, 1.40], high: [1.63, 1.70, 1.77], top: [1.58, 1.65, 1.72], back: [.75, .75, .72] },
    // light rain, a millimetre or two an hour: some 4 km to see, clouds a third darker than fog with light coming through
    rain: { see: 4000, wet: 1, low: [1.17, 1.25, 1.34], high: [1.45, 1.54, 1.64], top: [1.38, 1.47, 1.57], back: [.65, .66, .65] },
  };
  const NAMES = ['sky_f0', 'sky_f1', 'sky_f2', 'sky_sun', 'sky_sunRGB', 'sky_amb', 'sky_ground', 'lt_hor', 'lt_zen', 'sky_lut', 'sky_env'];
  const NONE = [0, 0, 0];
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  let app, dev, sun, clear, own = [];
  const made = {};

  const scope = name => dev.scope.resolve(name);

  function surface(L) {
    // Only falling rain calls for the live reflection on grass. A drying road has a separate material.
    const rain = L && L.wet || 0;
    Weather.wet = typeof window !== 'undefined' && window.SOMA_WET ? 1 : rain;
    scope('wx_wet').setValue(rain);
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
    clear.sunny = Sky.sunny;
    clear.update = sun.shadowUpdateMode;
  };

  // The table the sky is read from (sky.js, SKYCOL): the same light at every bearing. The shader multiplies by the phase of clear air, which is taken out here
  function table(L) {
    const w = 48, h = 64, data = new Uint16Array(w * h * 4), half = pc.FloatPacking.float2Half, S = Sky.sunDir, flat = Math.hypot(S[0], S[2]);
    for (let j = 0; j < h / 2; j++) {
      const up = (j / (h / 2 - 1)) ** 2 * Math.PI / 2, c = mix(L.low, L.high, Math.sin(up));
      for (let i = 0; i < w; i++) {
        const toSun = Math.cos(up) * Math.cos(i / (w - 1) * Math.PI) * flat + Math.sin(up) * S[1], phase = .0596831 * (1 + toSun * toSun);
        for (let k = 0; k < 3; k++) data[(j * w + i) * 4 + k] = half(c[k] / phase);
      }
    }
    const E = pc.ADDRESS_CLAMP_TO_EDGE, F = pc.FILTER_LINEAR;
    return new pc.Texture(dev, { name: 'grey sky', width: w, height: h, format: pc.PIXELFORMAT_RGBA16F, mipmaps: false, minFilter: F, magFilter: F, addressU: E, addressV: E, levels: [data] });
  }

  // What shiny things mirror (sky.js, mirrors): sky above the roofs, grey fronts, a grey street; softer at every level. Colours as roots, a shared factor in alpha; that one is rounded down, or the
  // strongest colour would not fit its byte and come out as nothing
  function mirror(L) {
    const side = 128, levels = [], wall = mix(NONE, L.high, .30), road = mix(NONE, L.high, .16);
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
    const E = pc.ADDRESS_CLAMP_TO_EDGE, half = pc.FloatPacking.float2Half, c = mix(L.low, L.high, .5);
    const plain = new pc.Texture(dev, { name: 'grey', width: 1, height: 1, format: pc.PIXELFORMAT_RGBA16F, mipmaps: false, addressU: E, addressV: E, levels: [new Uint16Array([...c.map(half), half(1)])] });
    return { uSky: plain, far_high: c };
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
    rain = drops();
    rain.e.enabled = false;
  };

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
    mesh.setIndices(idx);
    mesh.update();
    mesh.aabb = new pc.BoundingBox(new pc.Vec3(), new pc.Vec3(2000, 200, 2000));
    const m = new pc.ShaderMaterial({
      uniqueName: 'rain',
      attributes: { aPosition: pc.SEMANTIC_POSITION, aUv: pc.SEMANTIC_TEXCOORD0 },
      vertexGLSL: `
        attribute vec3 aPosition; attribute vec2 aUv;
        uniform mat4 matrix_viewProjection; uniform vec3 view_position; uniform vec3 wx_fell; uniform vec3 wx_way; uniform vec4 uScreenSize;
        varying float vA; varying float vX;
        void main(void) {
          vec3 box = vec3(${BOX.map(v => v.toFixed(1)).join(', ')}), p = (fract(aPosition + (wx_fell - view_position) / box) - 0.5) * box;
          float d = length(p); vec3 edge = abs(p) * 2.0 / box, across = normalize(cross(wx_way, p) + vec3(1e-5)); // the flat side always to the eye
          vec4 c = matrix_viewProjection * vec4(p + view_position, 1.0);
          float wide = 0.0014, pixel = 1.2 * max(c.w, 0.1) * uScreenSize.w; // never thinner than a pixel; what it is made wider it loses in strength
          vA = smoothstep(2.0, 3.4, d) * (1.0 - smoothstep(0.75, 0.98, max(edge.x, max(edge.y, edge.z)))) * min(1.0, wide / pixel + 0.18); // none before the lens, none inside the car
          vX = aUv.x;
          gl_Position = matrix_viewProjection * vec4(p + view_position + across * aUv.x * max(wide, pixel) + wx_way * aUv.y, 1.0);
        }`,
      fragmentGLSL: `
        uniform vec3 wx_light; uniform float wx_much; varying float vA; varying float vX;
        void main(void) { gl_FragColor = vec4(wx_light, vA * wx_much * (1.0 - vX * vX)); }`,
    });
    m.setParameter('wx_light', [.88, .90, .92]);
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
    return { e, m, fell: [0, 0, 0], way: [0, -FALL * SHUTTER, 0], was: [0, 0, 0], first: true, much: 1 };
  }

  Weather.step = (dt, eye) => {
    if (!rain || !rain.e.enabled) return;
    const { fell, way, m, was } = rain;
    // under a bridge none falls: there the ground sees little of the sky
    const open = Math.max(0, Math.min(1, (Light.open(eye.x, eye.z) - .12) / .15));
    rain.much += (open - rain.much) * Math.min(1, dt * 6);
    for (let k = 0; k < 3; k++) {
      const now = k === 0 ? eye.x : k === 1 ? eye.y : eye.z;
      const v = !rain.first && dt > 0 ? (now - was[k]) / dt : 0;
      fell[k] = (fell[k] + wind[k] * dt) % (BOX[k] * 64);
      way[k] += ((wind[k] - Math.max(-40, Math.min(40, v))) * SHUTTER - way[k]) * Math.min(1, dt * 12);
      was[k] = now;
    }
    rain.first = false;
    m.setParameter('wx_fell', fell);
    m.setParameter('wx_way', way);
    m.setParameter('wx_much', rain.much * .8);
  };

  Weather.next = () => Weather.NAMES[(Weather.NAMES.indexOf(Weather.name) + 1) % Weather.NAMES.length];

  Weather.set = name => {
    if (!clear || name === Weather.name || !Weather.NAMES.includes(name)) return;
    Weather.name = name;
    const L = LOOKS[name];
    surface(L);
    const falling = !!(L && L.wet);
    if (falling && !rain) rain = drops();
    if (rain) { rain.e.enabled = falling; rain.first = true; }
    if (!L) {
      for (const n of NAMES) scope(n).setValue(clear[n]);
      Light.shade(dev, clear.light.sky, clear.light.sun);
      for (const o of own) o.m.setParameter(o.name, o.was);
      sun.intensity = clear.intensity;
      sun.shadowUpdateMode = clear.update;
      Sky.sunny = clear.sunny;
      Sky.flat = false;
      return;
    }
    const T = made[name] || (made[name] = { table: table(L), mirror: mirror(L), horizon: horizon(L) }), S = clear.sky_sun;
    if (!own.length) own = owners();
    scope('sky_f0').setValue(L.low);
    scope('sky_f1').setValue(NONE);
    scope('sky_f2').setValue(NONE);
    scope('sky_sun').setValue([S[0], S[1], S[2], 3.912 / L.see]);
    scope('sky_sunRGB').setValue(NONE);
    scope('sky_amb').setValue(L.top);
    scope('sky_ground').setValue(mix(NONE, L.low, .5));
    scope('lt_hor').setValue(L.low);
    scope('lt_zen').setValue(L.high);
    scope('sky_lut').setValue(T.table);
    scope('sky_env').setValue(T.mirror);
    Light.shade(dev, L.top, L.back);
    for (const o of own) o.m.setParameter(o.name, T.horizon[o.name]);
    sun.intensity = 0;
    sun.shadowUpdateMode = pc.SHADOWUPDATE_NONE;
    Sky.sunny = () => 0;
    Sky.flat = true;
  };
}
