// Weather: the same streets under another sky. The game starts in the clear afternoon it was made for; fog and rain are for whoever asks for them.
//
//   Weather.init(app)      after the sky stands: remembers the clear sky
//   Weather.set(name)      'clear', 'fog' or 'rain'; at once, so whoever calls hides the change (main.js, #blink)
//   Weather.next()         the name that follows the present one
//   Weather.name           what it is now
//   Weather.wet            0 to 1, how wet the road is: the one number for looks, grip and sound
//
// Nothing here is a shader. Sky, haze, ambient light and mirrors read numbers and small pictures that every program looks up by name (sky.js, light.js), and these are what changes.
// So no program is made while driving, and clear weather is to the last bit what it was. Under a closed sky there is no sun: its shadows need not be drawn, which makes fog cheaper than sun.
const Weather = { name: 'clear', wet: 0, NAMES: ['clear', 'fog', 'rain'] };
if (typeof window !== 'undefined') window.Weather = Weather;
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

  Weather.init = a => {
    app = a;
    dev = app.graphicsDevice;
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
  function owners(L) {
    const E = pc.ADDRESS_CLAMP_TO_EDGE, half = pc.FloatPacking.float2Half, c = mix(L.low, L.high, .5);
    const plain = new pc.Texture(dev, { name: 'grey', width: 1, height: 1, format: pc.PIXELFORMAT_RGBA16F, mipmaps: false, addressU: E, addressV: E, levels: [new Uint16Array([...c.map(half), half(1)])] });
    const found = new Set(), out = [];
    for (const r of app.root.findComponents('render')) for (const q of r.meshInstances) {
      const m = q.material;
      if (!m || found.has(m)) continue;
      found.add(m);
      for (const [name, grey] of [['uSky', plain], ['far_high', c]]) {
        const p = m.getParameter(name);
        if (p) out.push({ m, name, was: p.data, grey });
      }
    }
    return out;
  }

  Weather.next = () => Weather.NAMES[(Weather.NAMES.indexOf(Weather.name) + 1) % Weather.NAMES.length];

  Weather.set = name => {
    if (!clear || name === Weather.name || !Weather.NAMES.includes(name)) return;
    Weather.name = name;
    const L = LOOKS[name];
    Weather.wet = L && L.wet || 0;
    scope('wx_wet').setValue(Weather.wet);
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
    const T = made[name] || (made[name] = { table: table(L), mirror: mirror(L) }), S = clear.sky_sun;
    if (!own.length) own = owners(L);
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
    for (const o of own) o.m.setParameter(o.name, o.grey);
    sun.intensity = 0;
    sun.shadowUpdateMode = pc.SHADOWUPDATE_NONE;
    Sky.sunny = () => 0;
    Sky.flat = true;
  };
}
