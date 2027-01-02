// Cabin: the inside of the player's car, drawn only in the driver's-seat view. The model is models/cars/cabin.glb (models/cabin.py makes it).
//
//   Cabin.init(app, {body, parts, load, map, names})   once the car stands. load(): the model as an ArrayBuffer; map(): the drawn map {c, x0, z0, s}
//   Cabin.start(load)                            before the engine stands: fetches the model and has a worker draw the detail tiles
//   Cabin.make(gap)                              builds it in small steps beside other work; gap() hands the screen back. Not to be seen or used yet
//   Cabin.warm(on)                               true: main.js draws it now with everything else, to have its programs made; false: that is over, it is ready
//   Cabin.load()                                 all of that at once, if nobody has done it. Called by the first look into the seat
//   Cabin.step(dt, show, {car, P, input, street, aid, wake, oil, trip})   everything that moves: wheel, hands, screens, light
//   Cabin.view(dt, car, wide)                    where the driver's head is: {p: [x, y, z] in the car model's frame, yaw, pitch, fov}
//
// Light: a baked map says how much of the light outside gets to each spot through the front, the left and the right windows. The sun comes on top with a
// shadow picture of its own (1024 x 1024 for the cabin alone, 2 mm a point), so patches of sun wander over the dashboard as the car turns. Grain,
// weave, stitches and knurling are drawn here in code: one stack of small tiles, normals and height. All solid parts share one shader; what a spot is made of
// is a number in its vertex colour (MATS in cabin.py, MAT below).
const Cabin = {}; window.Cabin = Cabin;
{
  const R2D = 180 / Math.PI, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  let app, dev, o, state = 0, ent, glass, node = {}, meta, mats = [], shade, scr = [], U = {}, wait, made, early = {}, first = false; const EYE = [-.37, 1.07, .38];
  const pause = () => new Promise(r => setTimeout(r, 0)), idle = () => new Promise(r => window.requestIdleCallback ? requestIdleCallback(r, { timeout: 120 }) : setTimeout(r, 30));

  // ---------- detail tiles: heights from -1 to 1, turned into normals. b holds the height, or what is thread and what is leather
  // The function stands alone: it runs in a worker, so that nobody notices, or here in slices where a page may not start one.
  const TILES = 13, N = 256, tiles = () => {
  const N = 256, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t; let seed = 11; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, M = N - 1;
  const noise = (nx, ny) => { const L = new Float32Array(nx * ny), f = new Float32Array(N * N); for (let i = 0; i < L.length; i++) L[i] = rnd() * 2 - 1; for (let y = 0; y < N; y++) { const v = y * ny / N, b = v | 0, q = (v - b) * (v - b) * (3 - 2 * (v - b)), r0 = b * nx, r1 = (b + 1) % ny * nx; for (let x = 0; x < N; x++) { const u = x * nx / N, a = u | 0, p = (u - a) * (u - a) * (3 - 2 * (u - a)), c = (a + 1) % nx; f[y * N + x] = mix(mix(L[r0 + a], L[r0 + c], p), mix(L[r1 + a], L[r1 + c], p), q); } } return f; };
  const cells = (n, jit, edge) => { // cracked skin: distance to the border between cells, tileable
    const P = new Float32Array(n * n * 3), f = new Float32Array(N * N); for (let i = 0; i < n * n; i++) { P[i * 3] = .5 + (rnd() - .5) * jit; P[i * 3 + 1] = .5 + (rnd() - .5) * jit; P[i * 3 + 2] = rnd(); }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x * n / N, v = y * n / N, i = u | 0, j = v | 0; let a = 9, b = 9, h = 0; for (let q = -1; q < 2; q++) for (let p = -1; p < 2; p++) { const k = ((j + q + n) % n * n + (i + p + n) % n) * 3, dx = i + p + P[k] - u, dy = j + q + P[k + 1] - v, d = Math.sqrt(dx * dx + dy * dy); if (d < a) { b = a; a = d; h = P[k + 2]; } else if (d < b) b = d; } f[y * N + x] = Math.min(1, (b - a) / edge) * (.75 + .25 * h); } return f; };
  const dots = (nx, r, s = 1) => { const f = new Float32Array(N * N), c = N / nx, h = c * .5; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const j = Math.floor(y / h), u = (x + (j & 1 ? h : 0)) % c - h, v = y - j * h - h / 2; let d = Math.hypot(u, v * s); const u2 = (x + (j & 1 ? 0 : h)) % c - h; d = Math.min(d, Math.hypot(u2, (h - Math.abs(v)) * s)); f[y * N + x] = clamp((d - r * c) * 1.2 + .5, 0, 1); } return f; };
  const each = g => { const f = new Float32Array(N * N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) f[y * N + x] = g(x / N, y / N, y * N + x); return f; }, T = 6.283185;
  const LAYERS = [ // [height, strength of the slope, what goes in b (height if none)]
    () => { const c = cells(46, .95, .34), d = cells(17, 1, .5), n = noise(64, 64), w = noise(8, 8); return [each((x, y, i) => c[i] * .62 + d[i] * .22 + n[i] * .06 + w[i] * .2), 1.5]; }, // 0 leather
    () => { const c = cells(40, .95, .4), h = dots(8, .115), n = noise(64, 64); return [each((x, y, i) => Math.min(c[i] * .22 + n[i] * .03, 0) + c[i] * .22 + (h[i] - 1) * 1.6), 1.35, h]; }, // 1 perforated leather
    () => { const a = noise(128, 128), b = noise(9, 13), c = noise(22, 30), d = noise(64, 40); return [each((x, y, i) => a[i] * .55 + d[i] * .35), .7, each((x, y, i) => .5 + b[i] * .11 + c[i] * .09 + a[i] * .16)]; }, // 2 suede: the nap lies this way and that
    () => { const c = cells(84, .9, .5), n = noise(128, 128); return [each((x, y, i) => c[i] * .5 + n[i] * .12), .9]; }, // 3 soft plastic
    () => { const a = noise(3, 256), b = noise(7, 256), c = noise(2, 128); const f = each((x, y, i) => a[i] * .5 + b[i] * .35 + c[i] * .15); return [f, .30, each((x, y, i) => .5 + .4 * f[i])]; }, // 4 brushed metal
    () => { const f = each((x, y) => { const a = Math.abs(((x + y) * 14) % 1 - .5) * 2, b = Math.abs(((x - y + 1) * 14) % 1 - .5) * 2; return Math.min(1, Math.min(a, b) * 1.7); }); return [f, 2.6]; }, // 5 knurling
    () => { const a = noise(70, 70), b = noise(128, 128), c = noise(12, 12); return [each((x, y, i) => a[i] * .8 + b[i] * .6), 2.2, each((x, y, i) => .5 + a[i] * .28 + b[i] * .16 + c[i] * .1)]; }, // 6 carpet
    () => { const n = noise(90, 60), th = [.30, .70], m = new Float32Array(N * N), h = each((x, y, i) => { let v = n[i] * .02 - Math.exp(-(((y - .5) / .035) ** 2)) * 1.4 - .18 * Math.exp(-(((y - .5) / .16) ** 2)); for (const c of th) { const u = x * 8, k = Math.floor(u), l = (u - k - .5) / .40, w = (y - c - (u - k - .5) * .035) / .050, d = l * l * l * l + w * w; if (d < 1) { const q = Math.sqrt(1 - d); v = .35 + q * .75 + .09 * Math.sin((u * 5 + w * 1.1) * T); m[i] = Math.min(1, q * 2.4); } else v -= .5 * Math.exp(-(d - 1) * 1.6); } return v; }); return [h, 3.4, m]; }, // 7 a seam with a row of stitches on either side
    () => { const f = each((x, y) => { const u = x * 26, v = y * 20 + .32 * Math.sin(u * T); return .55 * Math.cos(v * T) * (.6 + .4 * Math.cos(u * T)); }), n = noise(20, 20), k = noise(128, 128); return [each((x, y, i) => f[i] + k[i] * .2), 1.1, each((x, y, i) => .5 + .22 * f[i] + .025 * n[i] + .06 * k[i])]; }, // 8 knit
    () => { const a = cells(38, 1, .42), b = noise(50, 90), c = noise(128, 128), d = noise(14, 34); return [each((x, y, i) => a[i] * .45 + b[i] * .16 + d[i] * .2 + c[i] * .06), .8]; }, // 9 skin
    () => { const n = noise(128, 128), w = noise(40, 6), z = noise(6, 40), f = each((x, y) => { const u = x * 32, v = y * 32, k = ((Math.floor(u) + Math.floor(v)) % 4 + 4) % 4 < 2, a = u % 1 - .5, b = v % 1 - .5; return k ? (1 - a * a * 3.2) * .9 : (1 - b * b * 3.2) * .55; }); return [each((x, y, i) => f[i] + n[i] * .2), 1.3, each((x, y, i) => .32 + .30 * f[i] + .08 * n[i] + .08 * w[i] + .08 * z[i])]; }, // 10 twill
    () => [each((x, y) => { const u = x * 10, v = y * 14, z = Math.abs(v % 2 - 1); return .5 + .5 * Math.cos((u + z * 1.0) * T); }), 1.6], // 11 belt webbing
    () => { const d = dots(6, .30); return [each((x, y, i) => (d[i] < .5 ? 1 - d[i] : 0) * -1.2 + 1), 1.6, each((x, y, i) => d[i])]; }, // 12 pierced metal
  ];
  // The fourth channel of the first three tiles carries what lies over everything: 0 the touch of fingers and a cloth on a screen, 1 dust, 2 slow clouds of wear.
  const OVER = (() => {
    const wipe = noise(5, 40), soft = noise(6, 6), fine = noise(128, 128), mid = noise(24, 24), slow = noise(3, 4), next = noise(11, 9), P = [];
    for (let i = 0; i < 15; i++) P.push([rnd(), rnd(), rnd() * 3.14, .028 + rnd() * .014, .35 + rnd() * .65, rnd() < .4 ? 1.5 + rnd() * 2.5 : 1]); // x, y, turn, size, how clear, how far it slid
    const wrap = d => d - Math.round(d);
    const touch = (x, y, i) => {
      let v = .10 + .10 * soft[i] + .07 * Math.max(0, wipe[i]);
      for (const [px, py, a, r, k, slid] of P) {
        const dx = wrap(x - px), dy = wrap(y - py), u = (dx * Math.cos(a) + dy * Math.sin(a)) / slid, w = -dx * Math.sin(a) + dy * Math.cos(a), d = Math.hypot(u, w * 1.35) / r;
        if (d < 1.2) v += k * .55 * clamp((1.15 - d) * 3, 0, 1) * (.62 + .38 * fine[i]) * (slid > 1 ? .5 : 1);
      }
      return v;
    };
    const dust = (x, y, i) => .30 + .16 * mid[i] + .12 * slow[i] + (fine[i] > .74 ? (fine[i] - .74) * 2.6 : 0);
    const cloud = (x, y, i) => .5 + .26 * slow[i] + .17 * next[i] + .09 * mid[i];
    return [touch, dust, cloud];
  })();
  function tile(k) { const [h, s, b] = LAYERS[k](), d = new Uint8Array(N * N * 4); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x, dx = (h[y * N + (x + 1 & M)] - h[y * N + (x - 1 & M)]) * s, dy = (h[(y + 1 & M) * N + x] - h[(y - 1 & M) * N + x]) * s, l = 127 / Math.sqrt(1 + dx * dx + dy * dy); d[i * 4] = 128 - dx * l; d[i * 4 + 1] = 128 - dy * l; d[i * 4 + 2] = clamp((b ? b[i] : .5 + h[i] * .5) * 255, 0, 255); d[i * 4 + 3] = k < 3 ? clamp(OVER[k](x / N, y / N, i) * 255, 0, 255) : 255; } return d; }
  return tile; };
  async function detailTiles() {
    try { const w = new Worker(URL.createObjectURL(new Blob([`const t = (${tiles})(); onmessage = e => { const d = t(e.data); postMessage(d, [d.buffer]); };`], { type: 'text/javascript' }))), L = []; for (let k = 0; k < TILES; k++) L.push(await new Promise((ok, no) => { const t = setTimeout(no, 8000, new Error('slow')); w.onmessage = e => { clearTimeout(t); ok(e.data); }; w.onerror = e => { clearTimeout(t); no(e); }; w.postMessage(k); })); w.terminate(); return L; }
    catch { const t = tiles(), L = []; for (let k = 0; k < TILES; k++) { L.push(t(k)); await idle(); } return L; }
  }

  // the picture of the arm: the file holds four grey ones, slope across and along above, lightness and what lies under the skin below, which become its four channels
  function skinPic(i) { const c = document.createElement('canvas'), S = i.width, N = S / 2; c.width = c.height = S; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(i, 0, 0); const d = g.getImageData(0, 0, S, S).data, o = new Uint8Array(N * N * 4); for (let k = 0; k < 4; k++) for (let y = 0; y < N; y++) for (let x = 0, a = ((y + (k >> 1) * N) * S + (k & 1) * N) * 4, b = (y * N) * 4 + k; x < N; x++, a += 4, b += 4) o[b] = d[a]; return o; }

  // ---------- signs on the keys: an own set, eight by eight, strokes on a field of 24
  const SIGNS = { phone: 'M7 4c-3 2-3 6 2 11s9 5 11 2l-3-3-3 1-5-5 1-3z', voice: 'M12 4v9M9 6v5M15 6v5M6 8v2M18 8v2M12 16v4M8 20h8', up: 'M6 15l6-7 6 7', down: 'M6 9l6 7 6-7', left: 'M15 5l-7 7 7 7', right: 'M9 5l7 7-7 7', ok: 'M5 12l5 5 9-10', menu: 'M5 7h14M5 12h14M5 17h14', plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', lane: 'M7 20L10 4M17 20L14 4M12 5v3M12 11v3M12 17v3', mode: 'M12 4v8M7 7a7 7 0 1 0 10 0', lamp: 'M10 6c-6 0-6 12 0 12zM13 7h7M13 10.500h7M13 14h7M13 17.500h7', wiper: 'M4 9c5-5 11-5 16 0l-3 8H7zM12 16L8 8', fan: 'M12 12c-1-6 4-8 5-6s-1 5-5 6c6-1 8 4 6 5s-5-1-6-5c1 6-4 8-5 6s1-5 5-6c-6 1-8-4-6-5s5 1 6 5', defrost: 'M4 8c5-4 11-4 16 0l-2 5H6zM8 21c-2-2 2-3 0-5M12 21c-2-2 2-3 0-5M16 21c-2-2 2-3 0-5', rdefrost: 'M4 6h16v8H4zM8 21c-2-2 2-3 0-5M16 21c-2-2 2-3 0-5', seat: 'M8 4l1 9h7l1 6M8 19h9M12 9c-1-1 1-2 0-4M16 9c-1-1 1-2 0-4', heat: 'M7 20c-4-5 4-7 0-14M12 20c-4-5 4-7 0-14M17 20c-4-5 4-7 0-14', lock: 'M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3', hazard: 'M12 4l9 16H3zM12 10l3.500 6h-7z', park: 'M12 3a9 9 0 1 0 .01 0M10 17V8h3a2.500 2.500 0 0 1 0 5h-3', start: 'M12 4v8', cam: 'M4 8h11v9H4zM15 11l5-3v9l-5-3', mute: 'M5 10v4h3l4 4V6l-4 4zM16 9l5 6M21 9l-5 6', cool: 'M12 3v18M4 8l16 8M20 8L4 16', ac: 'M12 3v18M4.500 7.500l15 9M19.500 7.500l-15 9M9 4l3 3 3-3M9 20l3-3 3 3', recirc: 'M18 9a6 6 0 1 0 1 5M18 4v5h-5', handl: 'M5 12h14', home: 'M4 12l8-7 8 7M7 11v8h10v-8', map: 'M4 6l5-2 6 2 5-2v14l-5 2-6-2-5 2zM9 4v14M15 6v14', car: 'M4 15v-3l3-5h10l3 5v3zM7 15v3M17 15v3M4 12h16', auto: 'M4 18L9 6l5 12M6 14h6M17 7v11M14.500 9.500L17 7l2.500 2.500', beam: 'M4 12h16', track: 'M12 12h1', winup: 'M5 20V8l5-4h9v16zM12 17v-6M9 13l3-3 3 3', windn: 'M5 20V8l5-4h9v16z', mirror: 'M4 7h14l2 5-2 5H7c-2 0-3-4-3-10zM12 17v3', key: 'M4 12h16', light: 'M12 4a5 5 0 0 0-3 9v3h6v-3a5 5 0 0 0-3-9M10 19h4', airbag: 'M4 12h16', belt: 'M4 12h16', fuel: 'M4 12h16', gear_p: 'P', gear_r: 'R', gear_n: 'N', gear_d: 'D', vol: 'M5 10v4h3l4 4V6l-4 4zM15 9c2 2 2 4 0 6', esc: 'M8 5h8l2 4-1 6H7L6 9zM7 21c3-2-1-3 2-5M15 21c3-2-1-3 2-5', hold: 'M12 5a7 7 0 1 0 .01 0M12 9v4M12 15.500v.5M3 8c-1 3-1 5 0 8M21 8c1 3 1 5 0 8', usb: 'M12 3l7 3v6c0 5-4 7-7 9-3-2-7-4-7-9V6z', wash: 'M4 12h16', horn: 'M4 12h16', mark: 'M12 4l9 8-9 8-9-8zM8 15l8-6', s1: '1', s2: '2', dot: 'M12 12h.01' };
  function signs() { const c = document.createElement('canvas'), S = 512, g = c.getContext('2d', { willReadFrequently: true }); c.width = c.height = S; g.fillStyle = '#000'; g.fillRect(0, 0, S, S); g.strokeStyle = g.fillStyle = '#fff'; g.lineCap = g.lineJoin = 'round'; g.lineWidth = 1.9; g.textAlign = 'center'; g.textBaseline = 'middle'; Object.values(SIGNS).forEach((p, i) => { g.setTransform(2.35, 0, 0, 2.35, (i % 8) * 64 + 3.8, (i >> 3) * 64 + 3.8); if (p.length < 2) { g.font = '800 22px Overpass,Arial,sans-serif'; g.fillText(p, 12, 13.5); } else g.stroke(new Path2D(p)); }); const q = g.getImageData(0, 0, S, S).data, d = new Uint8Array(S * S); for (let i = 0; i < d.length; i++) d[i] = q[i * 4]; return d; }

  // ---------- shaders. Everything is reckoned in the car model's own frame; cb_car takes it to the world
  // number: [detail tile or -1, strength of its relief, roughness, metal], [brightness of its reflections, how much the tile's height colours it, velvet, special]
  const MAT = [
    [0, .95, .50, 0, 1.0, .09, .02, 0], [1, 1, .50, 0, .95, .3, .02, 1], [2, .34, .94, 0, .25, .24, .8, 0], [3, .50, .52, 0, .95, .10, 0, 0], // leather, pierced leather, suede, hard plastic
    [-1, 0, .07, 0, 1, 0, 0, 0], [4, .15, .40, 1, 1, .08, 0, 0], [5, 1, .30, 1, 1, .5, 0, 0], [6, 1, .95, 0, .2, .8, .5, 0], [3, .8, .74, 0, .6, .1, 0, 0], [7, 1, .58, 0, .9, 0, 0, 2], // black gloss, brushed metal, knurling, carpet, rubber, seam
    [8, .60, .95, 0, .2, .34, .5, 0], [9, .8, .47, 0, .80, .16, 0, 3], [-1, 0, .6, 0, .5, 0, 0, 4], [-1, 0, .5, 0, 0, 0, 0, 5], [10, 1, .88, 0, .3, .8, .55, 0], [-1, 0, .8, 0, .2, 0, 0, 0], // roof lining, skin, sign, light, cloth, dark gap
    [11, 1, .55, 0, .6, .5, .1, 0], [-1, 0, .22, 0, 1, 0, 0, 3], [-1, 0, .16, 1, 1, 0, 0, 0], [-1, 0, .6, 0, .5, 0, 0, 6], [-1, 0, .02, 1, 1, 0, 0, 7], [7, 1, .58, 0, .9, 0, 0, 8], // webbing, nail, chrome, slots, mirror, seam in tan
    [12, 1, .4, 1, .9, 1, 0, 9], [-1, 0, .75, 0, .5, 0, .2, 0], [7, .7, .8, 0, .4, 0, .3, 10], [-1, 0, .05, 0, 1, 0, 0, 0], [-1, 0, .02, 1, 1, 0, 0, 11], // pierced metal, thread, hem, lens, door mirror
  ];
  const MIRROR = MAT.findIndex(m => m[7] === 11), INSIDE = MAT.findIndex(m => m[7] === 7); // the glass of the door mirrors, and of the one inside
  const GLOB = `
    uniform mat4 cb_car; uniform mat4 cb_sunM; uniform vec3 cb_eye; uniform vec3 cb_sun; uniform vec3 cb_sunC; uniform vec3 cb_a0; uniform vec3 cb_a1; uniform vec3 cb_a2; uniform highp sampler2DShadow cb_shadow; uniform float cb_shade;`;
  const BEND = `
    attribute vec4 aBone; attribute vec4 aWt; uniform vec4 cb_b[42];
    // fifteen finger bones as dual quaternions (turn, shift): joints keep their volume when they bend. What the three shares leave open stays with the palm.
    // Skin that no finger moves has bone 0, the twist of the forearm: all of it at the wrist, none at the elbow. aBone.z is its share of the upper arm then
    void bend(inout vec3 p, inout vec3 n) { ivec3 i = ivec3(aBone.xyz * 255.0 + 0.5) * 2; vec4 r = vec4(0.0, 0.0, 0.0, 1.0 - aWt.x - aWt.y - aWt.z) + cb_b[i.x] * aWt.x + cb_b[i.y] * aWt.y + cb_b[i.z] * aWt.z, d = cb_b[i.x + 1] * aWt.x + cb_b[i.y + 1] * aWt.y + cb_b[i.z + 1] * aWt.z; float l = 1.0 / length(r); r *= l; d *= l;
      p += 2.0 * (cross(r.xyz, cross(r.xyz, p) + r.w * p) + r.w * d.xyz - d.w * r.xyz + cross(r.xyz, d.xyz)); n += 2.0 * cross(r.xyz, cross(r.xyz, n) + r.w * n); }
    uniform mat4 cb_fore; uniform mat4 cb_up;
    void limb(inout vec3 p, inout vec3 n, mat4 hand) { vec3 p0 = p, n0 = n; bend(p, n); if (aBone.x * 255.0 > 15.5) return; // legs, feet and pedals have bones of their own, in the car's frame
      float w = aBone.w, u = aWt.z > 0.0 ? 0.0 : aBone.z; w = w * w * (3.0 - 2.0 * w); u = u * u * (3.0 - 2.0 * u); if (aBone.x > 0.0) { p0 = p; n0 = n; }
      p = mix(mix((cb_fore * vec4(p, 1.0)).xyz, (cb_up * vec4(p, 1.0)).xyz, u), (hand * vec4(p0, 1.0)).xyz, w); n = mix(mix(mat3(cb_fore) * n, mat3(cb_up) * n, u), mat3(hand) * n0, w); }`;
  const VERT = arm => `
    attribute vec4 aPosition; attribute vec4 aNormal; attribute vec2 aUv; attribute vec4 aCol; attribute vec2 aLm; ${arm ? BEND + ' varying float vThin;' : ''}
    uniform mat4 cb_car; uniform mat4 cb_part; uniform vec4 cb_q; uniform vec2 cb_hang; uniform float cb_uv; uniform mat4 matrix_viewProjection; ${Sky.glsl.MAP.replace(/texture2DLod/g, "textureLod")}
    varying vec3 vP; centroid varying vec3 vN; varying vec2 vU; centroid varying vec2 vL; centroid varying vec4 vC; flat varying float vId; varying float vOut; varying float vWorn; uniform float cb_worn;
    void main(void) { vec3 p = aPosition.xyz * cb_q.w + cb_q.xyz, n = aNormal.xyz;
      ${arm ? 'vThin = aWt.w; limb(p, n, cb_part); vP = p; vN = n;' : `vP = (cb_part * vec4(p, 1.0)).xyz; vN = mat3(cb_part) * n;
      if (abs(vP.x) > 0.80 && aCol.a * 255.0 > ${MIRROR - .5} && aCol.a * 255.0 < ${MIRROR + .5}) { // the glass of a door mirror hangs with its broken housing (wreck.js); past 8: it is gone
        float s = sign(vP.x), t = s < 0.0 ? cb_hang.x : cb_hang.y; if (t > 8.0) vP = vec3(0.0); else if (t > 0.0) { vec2 h = vec2(s * 0.785, 0.868), d = vP.xy - h; float c = cos(t), k = -s * sin(t); vP.xy = h + vec2(c * d.x - k * d.y, k * d.x + c * d.y); vN.xy = vec2(c * vN.x - k * vN.y, k * vN.x + c * vN.y); }
      }`}
      vU = aUv * cb_uv; vL = aLm; vC = aCol; vId = aCol.a; vec4 W = cb_car * vec4(vP, 1.0); vOut = skyFarSun(W.xyz, vec3(0.0)); vWorn = cb_worn * smoothstep(0.105, 0.165, abs(aPosition.x * cb_q.w + cb_q.x)); gl_Position = matrix_viewProjection * W; gl_Position.z = -0.9 * gl_Position.w - 0.012; }`; // the cabin has the nearest twentieth of the depth to itself, from 12 cm on wherever the camera's near plane lies: grass, kerbs and posts that a parked car stands in never come up through its floor
  // where a line from p along r leaves the cabin: 1 through glass, 0 at trim. s: how soft the answer is
  const WINDOWS = `
    float cbWindow(vec3 p, vec3 r, float s) {
      vec3 n = vec3(0.0, 0.931, 0.366); float d = dot(n, vec3(0.0, 0.84, -0.93)) , t = (d + 0.0 - dot(n, p)) / max(dot(n, r), 1e-3); vec3 q = p + r * t; float e = s * (0.4 + t) + 0.004, w = 0.0;
      if (t > 0.0) w = smoothstep(-e, e, q.y - 0.875) * smoothstep(-e, e, 1.222 - q.y) * smoothstep(-e, e, mix(0.685, 0.50, (q.y - 0.85) * 2.6) - abs(q.x));
      float x = 0.75, u = (sign(r.x) * x - p.x) / (abs(r.x) < 1e-3 ? 1e-3 : r.x); vec3 g = p + r * u; e = s * (0.4 + u) + 0.004;
      if (u > 0.0) w = max(w, smoothstep(-e, e, g.y - 0.895) * smoothstep(-e, e, min(1.13, 1.03 + (g.z + 0.30) * 0.3) - g.y) * smoothstep(-e, e, g.z + 0.42) * smoothstep(-e, e, 0.66 - g.z));
      return w;
    }`;
  const WAY = `
    vec3 cbWay(vec3 d) { d = mat3(cb_car) * d; return d * min(min(1.0 / max(-d.y, 0.001), 13.0 / max(length(d.xz), 0.05)), 40.0) + mir_off; } // to the road or the fronts, seen from where the picture was taken (look.js: REFLECT)
    vec3 cbStreet(vec3 r, float rough) { vec3 c = textureLod(mir_map, cbWay(r), rough * 6.5).rgb; return c * c * 8.0; }`;
  const LIGHT = `
    float cbShadow(vec3 p, float b) { vec3 q = (cb_sunM * vec4(p, 1.0)).xyz; q.z -= b; float s = 0.0; for (int i = 0; i < 9; i++) s += texture(cb_shadow, q + vec3(float(i / 3) - 1.0, float(i - i / 3 * 3) - 1.0, 0.0) * 0.0015); return s / 9.0; } /* nine looks, a good point of the map apart: with five close together its squares showed as teeth along slanting edges */
    ${WAY}`;
  const NOISE = `float cbHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); } float cbNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(cbHash(i), cbHash(i + vec2(1, 0)), f.x), mix(cbHash(i + vec2(0, 1)), cbHash(i + vec2(1, 1)), f.x), f.y); }`;
  const FRAG = `
    #include "gammaPS"
    #define TONE_CABIN
    #include "tonemappingPS"
    ${GLOB} uniform samplerCube mir_map; uniform vec3 mir_off; uniform vec4 cb_smoke; uniform sampler2D cb_light; uniform highp sampler2DArray cb_detail; uniform sampler2D cb_signs; uniform sampler2D cb_back; uniform vec4 cb_m[${MAT.length}]; uniform vec4 cb_k[${MAT.length}]; uniform vec3 cb_glow; uniform float cb_gain; uniform vec4 cb_hand[2];
    #ifdef SKIN
    uniform sampler2D cb_skin;
    #endif
    varying vec3 vP; centroid varying vec3 vN; varying vec2 vU; centroid varying vec2 vL; centroid varying vec4 vC; flat varying float vId; varying float vOut; varying float vWorn;
    ${WINDOWS} ${LIGHT} ${NOISE}
    void main(void) {
      int id = int(vId * 255.0 + 0.5); vec4 m = cb_m[id], k = cb_k[id]; int sp = int(k.w + 0.5); vec3 al = vC.rgb * vC.rgb, V = normalize(cb_eye - vP), g = normalize(vN), n = g; float rough = m.z, metal = m.w, a = 1.0, cave = 1.0, nail = 0.0; vec3 em = vec3(0.0);
      vec3 dx = dFdx(vP), dy = dFdy(vP); vec2 ux = dFdx(vU), uy = dFdy(vU);
      if (m.x >= 0.0) {
        vec4 t = textureGrad(cb_detail, vec3(vU, m.x), ux, uy); vec2 r = (t.xy * 2.0 - 1.0) * m.y;
        float fine = clamp(0.25 * log2(max(max(dot(ux, ux), dot(uy, uy)) * 65536.0, 1.0)), 0.0, 1.0); r *= 1.0 - 0.85 * fine; rough += fine * m.y * (1.0 - rough) * 0.28; // grain too small to be seen widens the sheen; left in the slope it sparkled
        #ifdef SKIN
        if (sp == 3) { vec4 h = textureGrad(cb_skin, vU / 11.0, ux / 11.0, uy / 11.0); nail = smoothstep(0.72, 0.90, h.a); r = r * (1.0 - nail) + (h.xy * 2.0 - 1.0) * 0.95; float b = clamp((h.a - 0.375) * 3.33, -1.0, 1.0) * (1.0 - nail); float hue = texture(cb_detail, vec3(vU * 0.19, 2.0)).a - 0.5; al *= pow(vec3(h.z * 2.0), vec3(1.25, 1.6, 1.7)) * (1.0 + b * (b > 0.0 ? vec3(-0.04, -0.32, -0.30) : vec3(0.22, 0.07, 0.03))) * (1.0 + hue * vec3(0.06, -0.13, -0.11)); rough += hue * 0.16; rough = mix(rough, 0.24, nail); }
        #endif
        vec3 py = cross(dy, g), px = cross(g, dx), S = py * ux.x + px * uy.x, B = py * ux.y + px * uy.y; float f = inversesqrt(max(max(dot(S, S), dot(B, B)), 1e-20)); n = normalize(g + (S * r.x + B * r.y) * f);
        al *= 1.0 + (t.z - 0.5) * 2.0 * k.y;
        if (sp == 1) { cave = mix(0.25, 1.0, t.z); }
        if (sp == 2 || sp == 8 || sp == 10) { al = mix(al * 0.82, sp == 2 ? vec3(0.36, 0.245, 0.16) * (1.0 - 0.45 * fine) : sp == 8 ? vec3(0.085, 0.052, 0.036) : al * 1.9, t.z); rough = mix(rough, 0.75, t.z); }
        if (sp == 9) { cave = mix(1.0, 0.10, 1.0 - t.z); al *= cave; }
        rough = clamp(rough + (0.5 - t.z) * 0.12 * m.y, 0.05, 1.0);
      }
      // Hide lies over foam and is never quite even, hard plastic is wiped here and not there: both shine in slow clouds. Edges and what hands touch are rubbed smooth.
      float bend = min(length(fwidth(g)) / max(length(fwidth(vP)), 1e-5), 900.0);
      if (id == 0 || id == 1 || id == 3 || id == 9 || id == 21) {
        float cloud = texture(cb_detail, vec3(vU * 0.21, 2.0)).a - 0.5, plastic = id == 3 ? 1.0 : 0.0, edge = smoothstep(90.0, 420.0, bend) * (0.35 + 0.65 * plastic);
        // dust on what lies flat, most of it under the windscreen, where no cloth gets
        float dust = smoothstep(0.35, 0.95, g.y) * smoothstep(0.66, 0.84, vP.y) * mix(0.35, 1.0, smoothstep(-0.50, -0.80, vP.z)) * (0.5 + cloud);
        al *= 1.0 + cloud * 0.08; al += vec3(0.0052, 0.0050, 0.0045) * dust; rough += dust * 0.10 + cloud * 0.24 - edge * 0.12 - vWorn * (0.13 + 0.20 * cloud);
        n = normalize(mix(n, g, vWorn * 0.45)); k.x *= 1.0 + 0.25 * edge;
        rough = clamp(rough, 0.24, 0.95);
      }
      vec3 lm = texture(cb_light, vL).rgb; lm *= lm; float open = lm.r + lm.g + lm.b;
      vec3 amb = cb_a0 * lm.r + cb_a1 * lm.g + cb_a2 * lm.b, dir = normalize(lm.r * vec3(0.0, 0.5, -1.0) + lm.g * vec3(-1.0, 0.5, 0.0) + lm.b * vec3(1.0, 0.5, 0.0) + g * (open * 0.4 + 1e-4)); amb *= (0.22 + 0.78 * max(0.0, 0.35 + 0.65 * dot(n, dir))) / (0.22 + 0.78 * max(0.0, 0.35 + 0.65 * dot(g, dir)));
      if (vP.y < 0.62) { vec3 l = vec3(-0.40, 0.56, -0.60) - vP; float d = dot(l, l); amb += vec3(0.040, 0.037, 0.032) * max(0.0, dot(n, l) + 0.10) / (0.02 + d * (0.35 + 3.0 * d)) * smoothstep(0.62, 0.48, vP.y) * smoothstep(-0.05, -0.34, vP.z) * smoothstep(0.38, 0.26, abs(vP.x + 0.40)); } // a soft lamp under the dashboard lights the feet
      amb *= mix(0.50, 1.25, smoothstep(0.03, 0.60, open)); // what the windows do not reach stays dark in a photo
      if (sp == 4) { a = smoothstep(0.30, 0.70, texture(cb_signs, vU).r); em = al * 0.10; }
      if (id == 23) al *= mix(1.0, 0.55, smoothstep(0.00035, 0.0009, length(dx))); // a stitch only a few points wide would twinkle: it sinks into the hide
      if (sp == 5) { em = al * cb_glow * 0.30; /* a thread of light hardly shows by day */ al = vec3(0.25); }
      if (sp == 6) { float s = abs(fract(vU.x) - 0.5) * 2.0, w = fwidth(vU.x) * 2.0; al *= mix(0.35, 2.4, smoothstep(0.45 - w, 0.45 + w, s)); }
      vec3 h0 = vP - cb_hand[0].xyz, h1 = vP - cb_hand[1].xyz; float d0 = dot(h0, h0), d1 = dot(h1, h1); if (min(d0, d1) < 0.012) amb *= (1.0 - cb_hand[0].w * exp(-d0 * 420.0)) * (1.0 - cb_hand[1].w * exp(-d1 * 420.0)); // a hand darkens what it lies on
      float nl = dot(n, cb_sun), nv = clamp(dot(n, V), 1e-3, 1.0), sh = 0.0; vec3 sun = cb_sunC * vOut;
      float ng = dot(g, cb_sun); if (ng > 0.02 && cb_shade > 0.0 && vOut > 0.01) sh = sp == 3 ? cbShadow(vP + g * 0.004 + cb_sun * 0.004, 0.0015) : cbShadow(vP + g * 0.0035, 0.0012) * smoothstep(0.02, 0.36, ng); /* where the sun only brushes along a panel the edge of a shadow came out as teeth: there it fades */ // light creeps round skin, so its edge is soft
      vec3 dif = al * (1.0 - metal) * cave, c;
#ifdef SKIN
      if (sp == 3) { // light goes into skin and comes out redder a little further on; where it is thin some comes through from behind
        amb *= 0.40; dif *= vec3(0.72, 0.688, 0.665); /* measured against the lit road outside: skin under a roof is darker than that */ vec3 w = vec3(0.24, 0.11, 0.07); float gl = dot(g, cb_sun), thin = vThin * vThin; float lit = cb_shade > 0.0 && vOut > 0.01 ? (gl > 0.0 ? sh : cbShadow(vP + cb_sun * (0.006 + 0.020 * thin), 0.002)) : 0.0;
        c = dif * (amb * (1.0 + 0.25 * vec3(1.0, 0.25, 0.1) * (1.0 - nv)) + sun * 0.5 * lit * (max(vec3(0.0), (nl + w) / (1.0 + w)) * smoothstep(-0.05, 0.30, gl) + thin * vec3(0.080, 0.028, 0.014) * smoothstep(0.35, -0.55, gl))); }
      else
      #endif
      c = dif * (amb + sun * max(nl, 0.0) * sh);
      c += k.z * al * pow(1.0 - nv, 2.5) * (amb * 1.6 + sun * sh * 0.35); // the pile of velvet and wool catches the light edge-on
      if (k.x > 0.35) { // cloth, lining, carpet and dark gaps mirror nothing worth reckoning, and they fill a third of the picture
      vec3 F0 = mix(vec3(0.04) * k.x, al, metal), r = reflect(-V, normalize(mix(n, g, 0.65 * smoothstep(0.3, 0.6, rough)))); /* dull things mirror the street with their shape, not with every grain: that sparkled */ vec4 q = rough * vec4(-1.0, -0.0275, -0.572, 0.022) + vec4(1.0, 0.0425, 1.04, -0.04); float a4 = min(q.x * q.x, exp2(-9.28 * nv)) * q.x + q.y; vec2 ab = vec2(-1.04, 1.04) * a4 + q.zw; vec3 F = F0 * ab.x + ab.y * k.x;
      float see = cbWindow(vP, r, 0.02 + rough * rough * 0.9), occ = clamp(open * (3.0 + 9.0 * (1.0 - rough)), 0.0, 1.0);
      vec3 env = vec3(0.0); if (see * occ > 0.004) { env = cbStreet(r, 0.12 + rough); env = mix(vec3(dot(env, vec3(0.2126, 0.7152, 0.0722))), env, 0.62) * see * occ; }
      env += (cb_a0 + cb_a1 + cb_a2) * 0.018 * (0.6 + 0.4 * r.y) * (0.3 + occ); c += env * F * cave;
      if (sh > 0.0 && nl > 0.0) { vec3 h = normalize(V + cb_sun); float nh = max(dot(n, h), 0.0), A = max(rough * rough, 0.012), d = nh * nh * (A * A - 1.0) + 1.0, D = A * A / (d * d), G = 0.25 / mix(nv * nl, 1.0, A * 0.6 + 0.05); c += min(D * G, 60.0) * nl * F * sun * sh * 0.32 * cave; }
      }
      if (sp == 7) { vec3 w = reflect(normalize(vP - cb_eye), g); w.xy = w.xy * vec2(2.4, 2.0) + vec2(0.0, 0.135); w.z = 1.0; c = texture(cb_back, w.xy * vec2(${(.5 / Look.BACK.x).toFixed(4)}, ${(.5 / Look.BACK.y).toFixed(4)}) + 0.5).rgb; c = c * c * 8.0; c *= vec3(0.66, 0.70, 0.72) / (1.0 + 0.35 * max(c.g - 0.6, 0.0)); w /= length(w); if (cb_smoke.w > 0.0) { vec2 u = vec2(w.x * 7.0, w.y * 11.0 - cb_smoke.y), v = u * 2.3 + 7.0; float n = 0.65 * cbNoise(u) + 0.35 * cbNoise(v), sk = 1.0 - exp(-cb_smoke.w * (0.35 + 1.5 * n) * smoothstep(0.09, -0.05, w.y + (0.5 - n) * 0.20) * exp(-pow((w.x - cb_smoke.z) * 1.6, 2.0))); /* the smoke behind the car, as lumps with a torn upper edge */ c = mix(c, cb_smoke.x * (0.50 + 0.85 * n) * vec3(0.97, 0.985, 1.0), sk); } c /= cb_gain; } // Look.behind: a little wider than a flat mirror would show it
      if (sp == 11) { // a door mirror: the same picture as the inside one, and the car's own side along its inner edge
        float sd = sign(vP.x); vec3 o = vec3(sd * 0.9373, 0.9429, -0.4205), h = normalize(normalize(normalize(vec3(-0.37, 1.07, 0.38) - o) + normalize(vec3(sd * 0.225, -0.006, 1.0))) + vec3((vP.xy - o.xy) * 0.42, 0.0)); /* the bulge of the glass, reckoned here: as eight-bit normals it came in steps (models/cabin.py has the same) */ vec3 w = reflect(normalize(vP - cb_eye), h); w /= max(w.z, 0.2); c = texture(cb_back, w.xy * vec2(${(.5 / Look.BACK.x).toFixed(4)}, ${(.5 / Look.BACK.y).toFixed(4)}) + 0.5).rgb; c = c * c * 8.0; c *= vec3(0.70, 0.73, 0.74) / (1.0 + 0.35 * max(c.g - 0.6, 0.0)); float in_ = -sign(vP.x) * w.x, own = smoothstep(-0.152, -0.144, in_ + 0.10 * max(w.y - 0.02, 0.0)); c = mix(c, (cb_a1 + cb_a2) * 0.22 * (0.010 + 0.10 * smoothstep(-0.075, -0.045, w.y) * smoothstep(0.03, -0.03, w.y) + 0.05 * smoothstep(0.03, 0.05, w.y)), own) / cb_gain; }
      gl_FragColor = vec4(gammaCorrectOutput(toneMap(c * cb_gain + em)) + (cbHash(gl_FragCoord.xy * 0.37) - 0.5) / 255.0, a);
    }`;
  const SCREEN = `
    #include "gammaPS"
    #define TONE_CABIN
    #include "tonemappingPS"
    ${GLOB} uniform samplerCube mir_map; uniform vec3 mir_off; uniform sampler2D cb_pic; uniform highp sampler2DArray cb_detail; uniform vec4 cb_rev; uniform float cb_lum; uniform float cb_gain;
    varying vec3 vP; centroid varying vec3 vN; varying vec2 vU; centroid varying vec2 vL; centroid varying vec4 vC; flat varying float vId; varying float vOut;
    ${WINDOWS} ${LIGHT}
    void main(void) {
      vec3 c = texture(cb_pic, vU).rgb; c *= c; vec3 V = normalize(cb_eye - vP), n = normalize(vN), r = reflect(-V, n);
      if (cb_rev.w > 0.5) { // the bar of revs grows smoothly between two pictures of the dial
        float x = (vU.x - 0.045) / 0.91, e = abs(vU.x * 2.0 - 1.0), y = vU.y - (0.125 + 0.42 * pow(e, 2.2)), sl = 0.72 * pow(e, 1.2), h = 0.034 * sqrt(1.0 + sl * sl), w = fwidth(vU.y), wx = fwidth(vU.x), in_ = smoothstep(h + w, h - w, abs(y)) * step(0.0, x) * step(x, 1.0), seg = smoothstep(0.0, wx * 1.4, abs(fract(x * 40.0 + 0.5) - 0.5) / 40.0 - 0.0007);
        vec3 k = mix(vec3(0.80, 0.86, 0.90), vec3(1.0, 0.42, 0.10), smoothstep(0.55, 0.80, x)); k = mix(k, vec3(1.0, 0.07, 0.03), smoothstep(0.835, 0.845, x));
        float on = smoothstep(cb_rev.x + wx, cb_rev.x - wx, x), tip = exp(-abs(x - cb_rev.x) * 26.0) * step(x, cb_rev.x + 0.004); c = mix(c, k * (0.035 + on * (0.42 + 0.9 * tip)) * mix(0.35, 1.0, seg), in_);
        if (cb_rev.y > 0.5) c += vec3(1.0, 0.10, 0.04) * in_ * 0.8 * on;
      }
      // The panel gives light of its own: its black is never quite black and it fades a little when seen from the side. Over it lies glass: it mirrors the room behind the driver (the pale
      // lining above, the dark seats below) and the windows, and where fingers have been the reflection is dull and the sun shows them.
      float nv = clamp(dot(n, V), 0.0, 1.0), F = 0.035 + 0.6 * pow(1.0 - nv, 5.0), touch = texture(cb_detail, vec3(vU * vec2(1.9, 1.35) + 0.13, 0.0)).a * (cb_rev.w > 0.5 ? 0.35 : 1.0);
      c = (c + vec3(0.0016, 0.0019, 0.0024)) * mix(0.72, 1.0, smoothstep(0.35, 0.95, nv));
      vec3 room = (cb_a0 + cb_a1 + cb_a2) * mix(0.006, 0.050, smoothstep(0.02, 0.50, r.y + 0.16 * r.x)), env = room;
      env += cbStreet(r, 0.18 + 0.3 * touch) * cbWindow(vP, r, 0.03 + 0.1 * touch);
      env *= F * (1.0 - 0.35 * touch); env += (cb_a0 + cb_a1 + cb_a2) * touch * 0.0011;
      float sh = vOut > 0.01 && dot(n, cb_sun) > 0.0 ? cbShadow(vP + n * 0.003, 0.001) : 0.0; env += cb_sunC * vOut * sh * dot(n, cb_sun) * (0.004 + 0.020 * touch * touch);
      gl_FragColor = vec4(gammaCorrectOutput(toneMap(c * cb_lum + env * cb_gain)), 1.0);
    }`;
  // the glass seen from inside: a printed edge that breaks up into dots, a darker band at the top, the dashboard mirrored in it, a breath of dust in the sun
  const GLASS = `
    #include "gammaPS"
    #define TONE_CABIN
    #include "tonemappingPS"
    ${GLOB} uniform float cb_gain; uniform vec2 cb_open; uniform float cb_rain; uniform vec4 cb_wipe; uniform float cb_haste; uniform float lt_night; uniform samplerCube mir_map; uniform vec3 mir_off; uniform highp sampler2DArray cb_detail; varying vec3 vP; centroid varying vec3 vN; varying vec2 vU; centroid varying vec2 vL; centroid varying vec4 vC; flat varying float vId; varying float vOut;
    ${NOISE} ${WAY} ${Look.CRACK}
    // The coupe has one wiper. Measure the tip's reach from the arm socket in car space,
    // so the slope of the glass counts too (models/coupe.py, loose, 0.721 m to the tip).
    float cbWiper(vec3 p) { return distance(p, vec3(-0.480, 0.843, -1.065)) - 0.721; }
    // How far a place of the pane lies ahead of the blade on its way up, metres; way: cosine and sine of its turn. The blade is bowed as the model has it, with the line parked at 0
    float cbAhead(vec3 p, vec2 way) {
      vec3 o = p - vec3(-0.480, 0.843, -1.065); vec2 q = vec2(o.x, length(o.yz)); float s = dot(q, way) / 0.72;
      return way.x * q.y - way.y * q.x - (0.05 + s * (0.16 - 0.20 * s));
    }
    void main(void) {
      float side = vC.b, d = vU.x, a = 0.0; vec3 c = vec3(0.0), v = normalize(vP - cb_eye), n = normalize(vN); float w = fwidth(d);
      float solid = 1.0 - smoothstep(0.0085 - w, 0.0085 + w, d + side * 0.0015);
      float frit = solid; a = 0.0; // a clean printed edge: a wide soft one looked like a black smear along the pillar
      if (side < 0.5) {
        // the shade band: a hand's breadth along the top edge and nearly grey. A wider one turned the trees and half the sky teal
        float band = smoothstep(1.165, 1.200, vP.y) * (1.0 - smoothstep(0.022, 0.085, d));
        c += vec3(0.010, 0.020, 0.026) * band * 0.5; a = mix(a, 0.40, band);
        vec3 r = reflect(v, n); float t = (0.862 - vP.y) / min(r.y, -1e-3); vec3 p = vP + r * t; float e = 1.0 - min(1.0, abs(dot(v, n))), F = 0.05 + 0.95 * e * e * e * e * e, in_ = smoothstep(-0.95, -0.72, p.z) * smoothstep(-0.385, -0.62, p.z) * smoothstep(0.74, 0.40, abs(p.x));
        c += in_ * F * 1.8 * vec3(0.036, 0.037, 0.039) * (cb_a0 * 0.55 * smoothstep(-0.55, -0.92, vP.z) + cb_sunC * vOut * cb_sun.y * mix(0.25, 1.0, smoothstep(0.0, 0.7, -cb_sun.z))); // two faces of the pane mirror // even and soft: lines, shadows and streaks in the glass read as faults in the sky and on the road
        // Looking towards the sun the film of dust on the glass lights up; the wipers have left it thinner where they pass, in faint arcs
        float to = max(dot(v, cb_sun), 0.0), glare = to * to; glare *= glare; glare *= glare; glare = vOut * (0.5 * glare * glare - 0.05); // the sixteenth power; nothing is reckoned farther than 30 degrees from the sun
        if (glare > 0.0) {
          vec2 q = vec2(vP.x, (vP.z + 0.95) * 1.25);
          float film = texture(cb_detail, vec3(q * vec2(4.3, 7.0), 1.0), 2.5).a, /* blurred: single grains twinkled in the sky like snow */ swept = mix(0.55, 1.0, smoothstep(-0.010, 0.010, cbWiper(vP)));
          c += cb_sunC * glare * swept * (0.45 + film * film * 1.1) * 0.017;
        }
      }
      if (hu_much > 0.0 && side < 0.5) { // cracks: against the bright street a dark line with a bright edge, where the sun is on them they burn
        vec2 k = huPane(vP, v * 2.0); float sunny = cb_sun.y > 0.0 ? vOut * pow(max(0.0, dot(v, cb_sun)) * 0.5 + 0.5, 3.0) : 0.0; vec3 sky = cb_a0 * 0.9 + cb_sunC * sunny * 0.30;
        c = mix(c, sky * (0.12 + 1.1 * k.x * k.x), min(1.0, k.x * 1.3)); a = max(a, min(0.88, k.x * 1.25)); c = mix(c, sky * 0.55, k.y); a = max(a, k.y * 0.75);
      }
      vec3 col = vec3(0.0); if (solid > 0.0 || a > 0.0 || c.r + c.g + c.b > 0.0) { col = mix(gammaCorrectOutput(toneMap(c * cb_gain)), vec3(0.012), frit); a = mix(a, 1.0, frit); } // most of the pane is clear: nothing to work out 
      // Beads cling to the unwiped margins and the door glass, anchored in pane coordinates. After a shower the swept view is clear.
      // While it rains (cb_wipe.w, the number of the wipe) drops land there too, one by one, until the blade takes them along.
      // A drop is a lens: it shows the street upside down, the sky at its foot and the road at its crown.
      if (cb_rain > 0.5 && solid < 1.0) {
        vec2 pane = side < 0.5 ? vec2(vP.x, (vP.z + 0.95) * 1.25) : vP.zy;
        float arc = cbWiper(vP), edge = side > 0.5 ? 0.66 : max(1.0 - smoothstep(0.014, 0.072, d), smoothstep(-0.018, 0.018, arc));
        vec2 cell = pane * 56.0;
        float fine = length(fwidth(cell)), aa = clamp(0.5 * fine, 0.023, 0.28), ahead = 1.0;
        bool falls = cb_wipe.w > 0.5 && side < 0.5, swept = false;
        if (falls) {
          ahead = cbAhead(vP, cb_wipe.xy);
          float last = cbAhead(vP, vec2(-0.119, 0.993)); /* where it turns back, short of the pillar */
          swept = edge < 0.5 && last < 0.0;
          edge = max(edge, smoothstep(-0.01, 0.01, last));
        }
        if (edge > 0.01 || swept) {
          vec2 id = floor(cell);
          if (swept) id += cb_wipe.w * 7.0;
          float h = cbHash(id), size = cbHash(id + 19.3), there = step(0.38, h) * edge, radius = 0.047 + 0.10 * size * size;
          if (swept) {
            // some hundred drops of light rain a second and square metre: a third of the cells has one after five seconds [reckoned]
            float since = cb_wipe.z - 15.0 * cbHash(id + 41.7);
            there = smoothstep(0.0, 0.25, since) * step(0.0, ahead);
            radius = 0.058 + 0.065 * size * size;
          }
          vec2 s = fract(cell) - (0.22 + 0.56 * vec2(fract(h * 57.0), fract(h * 89.0)));
          s.y *= 1.03 - 0.29 * size;
          float bead = (1.0 - smoothstep(radius - aa, radius + aa, length(s))) * there;
          if (bead > 0.0) {
            vec2 k = s / max(radius, length(s));
            vec3 up = side < 0.5 ? vec3(0.0, 0.366, 0.931) : vec3(0.0, 1.0, 0.0), over = side < 0.5 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 0.0, 1.0);
            vec3 seen = cbStreet(normalize(v - 1.25 * (k.x * over + k.y * up)), 0.5);
            seen += lt_night * vec3(0.110, 0.100, 0.085) * max(0.0, k.y); // the road in the car's own beams, which the mirror does not know [by eye]
            float alpha = bead * 0.62;
            col = col * (1.0 - alpha) + gammaCorrectOutput(toneMap(seen)) * alpha;
            a += alpha * (1.0 - a);
          }
        }
        if (falls && cb_wipe.y > 0.0 && arc < 0.01) { // the blade on its way, drawn on the pane; the one of the model is left out meanwhile (wiper). What it covers in a 120th of a second is smeared
          float reach = arc + 0.721, half_ = 0.0055 + 0.0055 * smoothstep(0.46, 0.05, reach), blur = 0.5 * fine / 56.0 + 0.5 * cb_haste * reach;
          float rod = clamp((half_ + blur - abs(ahead)) / (2.0 * min(half_, blur)), 0.0, 1.0) * min(1.0, half_ / blur) * smoothstep(0.004, -0.004, arc) * 0.94;
          col = col * (1.0 - rod) + vec3(0.045, 0.048, 0.052) * sqrt(clamp(cb_a0, 0.0, 1.0)) * rod;
          a += rod * (1.0 - a);
        }
      }
      if (side > 0.5 && (vP.x < 0.0 ? cb_open.x : cb_open.y) > 0.5) { // the window is out: crumbs of a few millimetres stay in its seal, here more, there none
        vec2 q = mat2(0.82, 0.57, -0.57, 0.82) * vP.yz * 260.0, i = floor(q); float k = fract(sin(dot(i, vec2(127.1, 311.7))) * 43758.5453), m = fract(k * 57.31), more = smoothstep(-0.5, 0.9, sin(vP.z * 23.0 + vP.y * 31.0) + 0.5 * sin(vP.z * 61.0));
        float in_ = 1.0 - smoothstep(-w, w, d - 0.009 - 0.011 * k * k * more); vec3 crumb = (cb_a0 * 0.22 + cb_sunC * vOut * max(0.0, cb_sun.y) * 0.10 * m * m) * vec3(0.72, 0.86, 0.80) * (0.15 + 0.85 * m * m);
                a = max(solid, in_ * 0.85); col = mix(gammaCorrectOutput(toneMap(crumb * cb_gain)) * a, vec3(0.012), solid);
      }
      gl_FragColor = vec4(col, a);
    }`;

  // ---------- the model: the file's blocks go to the graphics chip as they are
  function parse(buf) {
    const v = new DataView(buf), n = v.getUint32(12, true), J = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, n))), at = 28 + n, SEM = { POSITION: pc.SEMANTIC_POSITION, NORMAL: pc.SEMANTIC_NORMAL, TEXCOORD_0: pc.SEMANTIC_TEXCOORD0, COLOR_0: pc.SEMANTIC_COLOR, TEXCOORD_1: pc.SEMANTIC_TEXCOORD1, TEXCOORD_2: pc.SEMANTIC_TEXCOORD2, TEXCOORD_3: pc.SEMANTIC_TEXCOORD3 }, TYPE = { 5120: pc.TYPE_INT8, 5121: pc.TYPE_UINT8, 5122: pc.TYPE_INT16, 5123: pc.TYPE_UINT16 }, WIDE = { 5120: 4, 5121: 4, 5122: 2, 5123: 2 };
    const part = nd => { const p = J.meshes[nd.mesh].primitives[0], A = Object.entries(p.attributes).map(([k, i]) => [k, J.accessors[i]]).sort((a, b) => a[1].byteOffset - b[1].byteOffset), bv = J.bufferViews[A[0][1].bufferView], cnt = A[0][1].count, I = J.accessors[p.indices], iv = J.bufferViews[I.bufferView], big = I.componentType === 5125;
      const f = new pc.VertexFormat(dev, A.map(([k, a]) => ({ semantic: SEM[k], components: Math.max(k === 'POSITION' ? 4 : 0, WIDE[a.componentType] === 4 ? 4 : 2), type: TYPE[a.componentType], normalize: true }))); if (f.size !== bv.byteStride) throw new Error('cabin: vertex layout');
      const m = new pc.Mesh(dev); m.vertexBuffer = new pc.VertexBuffer(dev, f, cnt, { data: buf.slice(at + bv.byteOffset, at + bv.byteOffset + bv.byteLength) }); m.indexBuffer[0] = new pc.IndexBuffer(dev, big ? pc.INDEXFORMAT_UINT32 : pc.INDEXFORMAT_UINT16, I.count, pc.BUFFER_STATIC, buf.slice(at + iv.byteOffset, at + iv.byteOffset + iv.byteLength)); m.primitive[0] = { type: pc.PRIMITIVE_TRIANGLES, base: 0, baseVertex: 0, count: I.count, indexed: true }; m.aabb = new pc.BoundingBox(new pc.Vec3(), new pc.Vec3(3, 3, 3)); return { mesh: m, q: [...nd.translation, nd.scale[0]] }; };
    const pic = i => { const L = J.bufferViews[J.images[i].bufferView]; return new Blob([new Uint8Array(buf, at + L.byteOffset, L.byteLength)], { type: 'image/webp' }); }; return { parts: Object.fromEntries(J.nodes.map(n => [n.name, part(n)])), extras: J.extras, light: pic(0), hand: pic(1) };
  }
  const texture = (name, w, h, format, x = {}) => new pc.Texture(dev, { name, width: w, height: h, format, mipmaps: true, minFilter: pc.FILTER_LINEAR_MIPMAP_LINEAR, magFilter: pc.FILTER_LINEAR, addressU: pc.ADDRESS_CLAMP_TO_EDGE, addressV: pc.ADDRESS_CLAMP_TO_EDGE, ...x }), sent = t => { t.upload(); return Tex.sent(t); };
  Cabin.init = (a, opt) => { app = a; dev = a.graphicsDevice; o = opt; dev.scope.resolve('cb_hang').setValue(hang); dev.scope.resolve('cb_open').setValue(open); app.on('look', () => { if (state === 3 && ent.enabled) sunPass(); else if (state === 2 && first) { first = false; sunMatrix(); pass.render(); } }); };
  Cabin.start = load => { early.buf = load(); early.buf.catch(() => { }); early.tiles = detailTiles(); };
  Cabin.make = (gap = idle) => made || (made = (async () => {
    state = 1; const idle = gap, buf = await (early.buf || o.load()).catch(o.load); early.buf = null; await idle(); const G = parse(buf); City.free(buf); meta = G.extras; await idle();
    const open = async b => { const i = await new Promise((ok, no) => { const i = new Image(), u = URL.createObjectURL(b); i.onload = () => { URL.revokeObjectURL(u); ok(i); }; i.onerror = no; i.src = u; }); if (i.decode) await i.decode().catch(() => { }); return i; }, img = await open(G.light);
    const light = texture('cabin light', img.width, img.height, pc.PIXELFORMAT_RGBA8, { mipmaps: false, minFilter: pc.FILTER_LINEAR }); light.setSource(img); light.upload(); await idle();
    const L = await (early.tiles || detailTiles()), H = await open(G.hand), skin = texture('cabin skin', H.width / 2, H.width / 2, pc.PIXELFORMAT_RGBA8, { levels: [skinPic(H)], anisotropy: 4 }); sent(skin); await idle(); const detail = texture('cabin detail', N, N, pc.PIXELFORMAT_RGBA8, { arrayLength: L.length, levels: [L], addressU: pc.ADDRESS_REPEAT, addressV: pc.ADDRESS_REPEAT, anisotropy: 4 }); detail.upload(); detail._levels = [null]; await idle();
    const sg = texture('cabin signs', 512, 512, pc.PIXELFORMAT_R8, { levels: [signs()], anisotropy: 4 }); sent(sg); await idle();
    const K = pc.SEMANTIC_POSITION, base = { aPosition: K, aNormal: pc.SEMANTIC_NORMAL, aUv: pc.SEMANTIC_TEXCOORD0, aCol: pc.SEMANTIC_COLOR, aLm: pc.SEMANTIC_TEXCOORD1 }, make = (n, v, f, at) => { const m = new pc.ShaderMaterial({ uniqueName: 'cabin-' + n.replace(/\d$/, '') /* the name stands in the shader's text: the two screens share one program */, vertexGLSL: v, fragmentGLSL: f, attributes: at }); mats.push(m); return m; }, noLm = v => v.replace('attribute vec2 aLm;', '').replace('vL = aLm;', 'vL = vec2(0.0);');
    const solid = make('solid', VERT(false), FRAG, base), arm = make('arm', VERT(true), '#define SKIN\n varying float vThin;\n' + FRAG, { ...base, aBone: pc.SEMANTIC_TEXCOORD2, aWt: pc.SEMANTIC_TEXCOORD3 }), { aLm, ...few } = base; for (const m of [solid, arm]) { m.setParameter('cb_light', light); m.setParameter('cb_detail', detail); m.setParameter('cb_signs', sg); m.setParameter('cb_m[0]', new Float32Array(MAT.flatMap(q => q.slice(0, 4)))); m.setParameter('cb_k[0]', new Float32Array(MAT.flatMap(q => q.slice(4)))); m.setParameter('cb_glow', [.9, .9, .9]); m.setParameter('cb_hand[0]', m === solid ? NEAR : new Float32Array(8)); m.alphaToCoverage = true; } arm.setParameter('cb_skin', skin);
    scr = [['screen0', 640, 262], ['screen1', 448, 320]].map(([n, w, h], i) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { alpha: false, willReadFrequently: true /* drawn by the processor: Safari would have to fetch the picture back from the graphics chip for each of 18 uploads a second */ }), [t, u] = [0, 1].map(() => { const t = texture('cabin ' + n, w, h, pc.PIXELFORMAT_RGBA8, { anisotropy: 4 }); t.keep = true; t.setSource(c); return t; }); const m = make(n, noLm(VERT(false)), SCREEN, few); m.setParameter('cb_pic', t); m.setParameter('cb_detail', detail); m.setParameter('cb_rev', [0, 0, 0, i ? 0 : 1]); m.setParameter('cb_lum', 1.25); return { n, c, g, t, u, m, w, h, key: '' }; });
    glass = make('glass', noLm(VERT(false)), GLASS, few); glass.setParameter('cb_detail', detail); glass.blendType = pc.BLEND_PREMULTIPLIED; glass.depthWrite = false; glass.bare = true; for (const m of mats) { m.cull = pc.CULLFACE_BACK; m.setParameter('cb_car', car_.data); m.setParameter('cb_sunM', look); m.setParameter('cb_sun', s3); m.setParameter('cb_sunC', Sky.sunColor); m.setParameter('cb_a0', AMB[0]); m.setParameter('cb_a1', AMB[1]); m.setParameter('cb_a2', AMB[2]); m.setParameter('cb_shade', 0); m.setParameter('cb_eye', eye); m.setParameter('cb_gain', Cabin.gain); m.update(); }
    ent = new pc.Entity('cabin'); const of = { static: solid, wheel: solid, hang: solid, arm0: arm, arm1: arm, screen0: scr[0].m, screen1: scr[1].m, glass }, mis = []; for (const k in of) { const p = G.parts[k]; if (!p) { delete of[k]; continue; } /* the charm is not in every model */ const mi = new pc.MeshInstance(p.mesh, of[k]); mi.cull = false; mi.setParameter('cb_q', p.q); mi.setParameter('cb_uv', { s: k[1] === 'c' ? 1.01 : 40, g: 6 }[k[0]] || 40); if (k === 'glass') mi.drawOrder = 9; node[k] = { mi, m: new pc.Mat4(), fore: new pc.Mat4(), up: new pc.Mat4(), bones: new Float32Array(168), ...p }; if (k[0] === 'a') { for (let b = 0; b < 21; b++) node[k].bones[b * 8 + 3] = 1; mi.setParameter('cb_b[0]', node[k].bones); } mi.setParameter('cb_part', node[k].m.data); mi.setParameter('cb_worn', k === 'wheel' ? 1 : 0); mis.push(mi); }
    node.shade = { ...G.parts.shade, m: new pc.Mat4() }; glasses = glassOf(G.parts.static); ent.addComponent('render', { meshInstances: mis, castShadows: false, receiveShadows: false }); ent.enabled = false; app.root.addChild(ent); sunInit(); await idle(); for (const s of scr) draw(s, null);
  })());
  Cabin.warm = on => { if (on) { state = 2; first = true; place(0, null); if (seen) lights(0, seen); } else { first = false; ent.enabled = false; state = 3; } };
  Cabin.load = () => wait || (wait = (async () => {
    await Cabin.make(); if (state === 3) return; const mis = ent.render.meshInstances, q = mis.map(mi => mi.getParameter('cb_q').data);
    // one frame with everything behind a closed shutter, so that the first look does not stutter
    Cabin.warm(true); ent.enabled = true; for (const mi of mis) mi.setParameter('cb_q', [0, -999, 0, 0]); for (const mi of mis) { mis.forEach(q => q.visible = q === mi); app.renderNextFrame = true; await new Promise(r => { const t = setTimeout(r, 400); requestAnimationFrame(() => { clearTimeout(t); setTimeout(r); }); }); } mis.forEach((mi, i) => { mi.visible = true; mi.setParameter('cb_q', q[i]); }); Cabin.warm(false);
  })().catch(e => { console.error('cabin', e); state = -1; }));

  // ---------- the sun's own picture of the cabin
  let shadow, sunProg, sunSkin, pass; const sm = new Float32Array(16), prim = {};
  function sunInit() {
    shadow = new pc.Texture(dev, { name: 'cabin shadow', width: 1024, height: 1024, format: pc.PIXELFORMAT_DEPTH16, mipmaps: false, minFilter: pc.FILTER_LINEAR, magFilter: pc.FILTER_LINEAR, addressU: pc.ADDRESS_CLAMP_TO_EDGE, addressV: pc.ADDRESS_CLAMP_TO_EDGE, compareOnRead: true, compareFunc: pc.FUNC_LESSEQUAL }); dev.scope.resolve('cb_shadow').setValue(shadow);
    const src = arm => `attribute vec4 aPosition; ${arm ? BEND : ''} uniform mat4 cs_part; uniform vec4 cs_q; uniform mat4 cs_sun; void main(void) { vec4 p = vec4(aPosition.xyz * cs_q.w + cs_q.xyz, 1.0); ${arm ? 'vec3 n = p.xyz; limb(p.xyz, n, cs_part);' : 'p = cs_part * p;'} gl_Position = cs_sun * p; }`, fs = 'void main(void) { gl_FragColor = vec4(1.0); }';
    sunProg = pc.ShaderUtils.createShader(dev, { uniqueName: 'cabinSun', attributes: { aPosition: pc.SEMANTIC_POSITION }, vertexGLSL: src(false), fragmentGLSL: fs }); sunSkin = pc.ShaderUtils.createShader(dev, { uniqueName: 'cabinSunArm', attributes: { aPosition: pc.SEMANTIC_POSITION, aBone: pc.SEMANTIC_TEXCOORD2, aWt: pc.SEMANTIC_TEXCOORD3 }, vertexGLSL: src(true), fragmentGLSL: fs });
    const rt = new pc.RenderTarget({ name: 'cabin shadow', depthBuffer: shadow }); pass = new pc.RenderPass(dev); pass.init(rt); pass.setClearDepth(1); pass.name = 'cabin shadow'; const S = Object.fromEntries(['cs_part', 'cb_fore', 'cb_up', 'cs_q', 'cs_sun', 'cb_b[0]'].map(k => [k, dev.scope.resolve(k)]));
    pass.execute = () => { dev.setDrawStates(pc.BlendState.NOWRITE || pc.BlendState.NOBLEND, pc.DepthState.DEFAULT, pc.CULLFACE_NONE); S.cs_sun.setValue(sm); for (const k of ['static', 'shade', 'wheel', 'arm0', 'arm1']) { const p = node[k], arm = k[0] === 'a'; S.cs_q.setValue(p.q); S.cs_part.setValue(p.m.data); if (arm) { S.cb_fore.setValue(p.fore.data); S.cb_up.setValue(p.up.data); S['cb_b[0]'].setValue(p.bones); } dev.setVertexBuffer(p.mesh.vertexBuffer); dev.setShader(arm ? sunSkin : sunProg); dev.draw(p.mesh.primitive[0], p.mesh.indexBuffer[0]); } };
  }
  const sun = [0, 1, 0], last = [9, 9, 9], look = new Float32Array(16); let lit = 0, beat = 0, moved = 9;
  function sunMatrix() { // an upright box round what the driver sees, looked at from the sun; the part ahead of the seats fills the picture
    const [x, y, z] = sun, h = Math.hypot(x, z) || 1, s = [z / h, 0, -x / h], t = [y * s[2] - z * s[1], z * s[0] - x * s[2], x * s[1] - y * s[0]], B = [[-.76, .74], [.30, 1.26], [-.96, .34]], lo = [9, 9], hi = [-9, -9]; for (let i = 0; i < 8; i++) { const p = [B[0][i & 1], B[1][i >> 1 & 1], B[2][i >> 2]]; [s, t].forEach((a, k) => { const v = a[0] * p[0] + a[1] * p[1] + a[2] * p[2]; lo[k] = Math.min(lo[k], v); hi[k] = Math.max(hi[k], v); }); }
    for (let k = 0; k < 2; k++) { const a = k ? t : s, w = 2 / (hi[k] - lo[k]); for (let i = 0; i < 3; i++) sm[i * 4 + k] = a[i] * w; sm[12 + k] = -(hi[k] + lo[k]) / (hi[k] - lo[k]); } for (let i = 0; i < 3; i++) sm[i * 4 + 2] = -sun[i] / 2.6; sm[14] = (sun[0] * 0 + sun[1] * .8 + sun[2] * -.3) / 2.6; sm[3] = sm[7] = sm[11] = 0; sm[15] = 1;
    for (let c = 0; c < 4; c++) for (let r = 0; r < 3; r++) look[c * 4 + r] = sm[c * 4 + r] * .5 + (c === 3 ? .5 : 0); look[3] = look[7] = look[11] = 0; look[15] = 1;
  }
  function sunPass() { if (lit <= 0) return; const d = Math.abs(sun[0] - last[0]) + Math.abs(sun[1] - last[1]) + Math.abs(sun[2] - last[2]); if (d < .003 && moved < .004) return; if (d < .02 && beat++ & 1) return; last[0] = sun[0]; last[1] = sun[1]; last[2] = sun[2]; moved = 0; sunMatrix(); pass.render(); }

  // ---------- the hands: each holds the rim until the arm runs out, then lets go, moves back along the rim and takes hold again, never both at once
  const V = () => new pc.Vec3(), qA = new pc.Quat(), qB = new pc.Quat(), mA = new pc.Mat4(), mB = new pc.Mat4(), va = V(), vb = V(), vc = V(), AX = V(), HUB = V(), HANDS = [{ s: -1, g: 0, d: 0, t: 1, a: 0, b: 0, open: 0 }, { s: 1, g: 0, d: 0, t: 1, a: 0, b: 0, open: 0 }];
  const about = (m, q, c, dx = 0, dy = 0, dz = 0) => { m.setTRS(pc.Vec3.ZERO, q, pc.Vec3.ONE); m.transformPoint(c, va); m.data[12] = c.x - va.x + dx; m.data[13] = c.y - va.y + dy; m.data[14] = c.z - va.z + dz; return m; };
  let swing = 0;
  // The fog bank under the top of the windscreen: a real pendulum, 55 mm from its pin to its middle. It feels gravity and everything the car does, in all three directions, and air holds it back a little
  const bob = { x: 0, y: -1, z: 0, u: 0, v: 0, w: 0, vx: 0, vy: 0, vz: 0, on: false }, HK = V(), HD = V(), DOWN = new pc.Vec3(0, -1, 0), pull = [0, -9.81, 0];
  function sway(dt, car) {
    const b = bob, v = car.v, q = car.q, k = 1 / Math.max(dt, .004); let ax = (b.vx - v[0]) * k, ay = (b.vy - v[1]) * k, az = (b.vz - v[2]) * k; b.vx = v[0]; b.vy = v[1]; b.vz = v[2]; if (!b.on || Math.abs(ax) + Math.abs(ay) + Math.abs(az) > 200) { b.on = true; ax = ay = az = 0; } /* set down somewhere else */ ay -= 9.81;
    const tx = 2 * (q[2] * ay - q[1] * az), ty = 2 * (q[0] * az - q[2] * ax), tz = 2 * (q[1] * ax - q[0] * ay), e = Math.min(1, dt * 30); // the pull as the car feels it, in its own frame
    pull[0] += (clamp(ax + q[3] * tx + q[2] * ty - q[1] * tz, -25, 25) - pull[0]) * e; pull[1] += (clamp(ay + q[3] * ty + q[0] * tz - q[2] * tx, -30, 12) - pull[1]) * e; pull[2] += (clamp(az + q[3] * tz + q[1] * tx - q[0] * ty, -25, 25) - pull[2]) * e;
    const n = Math.max(1, Math.ceil(dt / .004)), h = dt / n, L = .055; for (let i = 0; i < n; i++) {
      const s = pull[0] * b.x + pull[1] * b.y + pull[2] * b.z; b.u += ((pull[0] - s * b.x) / L - 1.5 * b.u) * h; b.v += ((pull[1] - s * b.y) / L - 1.5 * b.v) * h; b.w += ((pull[2] - s * b.z) / L - 1.5 * b.w) * h; b.x += b.u * h; b.y += b.v * h; b.z += b.w * h;
      if (b.y > -.5) { b.y = -.5; if (b.v > 0) b.v *= -.3; } /* the cord is stopped by the glass */ const l = 1 / Math.hypot(b.x, b.y, b.z); b.x *= l; b.y *= l; b.z *= l; const r = b.u * b.x + b.v * b.y + b.w * b.z; b.u -= r * b.x; b.v -= r * b.y; b.w -= r * b.z; }
  }
  // Changing gear: when the next one is near, the right hand goes from the rim to the selector on the console, pushes it as the gear goes in, stays while more are to come and returns.
  // In a bend and in a slide both hands stay on the wheel, and a finger pulls the paddle instead.
  const STICK = { k: 0, v: 0, way: 0, glance: 0, vg: 0, on: 0, push: 0, dir: 1, was: null, cog: 1, pop: 0, pull: [0, 0] }, qC = new pc.Quat(), qD = new pc.Quat(), NEAR = new Float32Array(8);
  function stick(dt, car) {
    const S = STICK, calm = Math.abs(swing) < .42 && !(car.play > .15) && HANDS[1].t >= 1 && car.speed > .5; if (S.was === null) { S.was = car.shift; S.cog = car.cog; }
    if (car.shift !== S.was) { S.dir = car.cog > S.cog ? 1 : -1; S.was = car.shift; S.cog = car.cog; S.pop = .45; if (calm) { S.on = Math.max(S.on, .95); S.push = S.k > .5 ? 1 : 1.35; } else S.pull[S.dir > 0 ? 1 : 0] = 1; } else if (car.soon && calm) S.on = Math.max(S.on, .5);
    if (!calm) S.on = 0;
    S.on -= dt;
    // On its way the hand does not change its mind, unless the wheel needs it; and it gathers and loses speed like a hand
    if (S.k <= 0 || S.k >= 1 || !calm) S.way = S.on > 0 ? 1 : 0;
    S.v += ((S.way ? 1 / .34 : -1 / .40) - S.v) * Math.min(1, dt * 16);
    S.k = clamp(S.k + S.v * dt, 0, 1);
    if (S.k <= 0 && S.v < 0 || S.k >= 1 && S.v > 0) S.v = 0;
    // The eyes stay on the road. The head only gives by less than a degree, once, however often the gears change
    const n = Math.ceil(dt * 120 - .01); for (let i = 0; i < n; i++) { S.vg += (((S.way ? 1 : 0) - S.glance) * 12 - 7 * S.vg) * dt / n; S.glance += S.vg * dt / n; }
    S.push = Math.max(0, S.push - dt / .26); S.pop = Math.max(0, S.pop - dt); for (const i of [0, 1]) S.pull[i] = Math.max(0, S.pull[i] - dt / .30);
  }
  // The joints: the file holds the hand closed on the rim, and for its other poses (open, a finger at the paddle, over the selector) how each finger bone turns against the one before it.
  // Fingers do not move as one: the forefinger lands first, the little finger last. k: way to the selector, open: hand let go of the rim, pull: at the paddle
  const life = { t: 0, ease: 0 }, restless = f => { const t = life.t * (.31 + .07 * (f * 3 % 5)) + f * 2.4, w = .5 + .5 * Math.sin(t) * Math.sin(t * .43 + f); return [.05, .085, .035, .03, .06][f % 5] * w * w; };
  const share = new Float32Array(3), qt = new Float32Array(4);
  // ease: how loosely the rim is held, 0 to 1. A resting finger is never quite still: each gives a millimetre at its own time, the forefinger most; in a bend the grip closes
  function fingers(n, A, k, open, pull, ease = 0, side = 0) {
    const B = n.bones, X = A.poses, key = k * 97 + open * 11 + pull * 1.7 + ease * life.t; if (n.key === key) return; n.key = key;
    for (let f = 0; f < 5; f++) {
      const late = (f ? f - 1 : 1.5) * .035; share[2] = X[2] ? ss(.42 + late, .84 + late, k) : 0; share[0] = Math.max(open, ss(.02 + late * .6, .24 + late * .6, k), ease * restless(f + side * 5)) * (1 - share[2]); share[1] = pull * (1 - share[0] - share[2]); const rest = 1 - share[0] - share[1] - share[2];
      for (let j = 0; j < 3; j++) {
        const b = f * 3 + j, c = A.joints[b], o = (b + 1) * 8, u = o - 8; qt[0] = qt[1] = qt[2] = 0; qt[3] = rest; for (let p = 0; p < X.length; p++) if (share[p] > 0) for (let i = 0; i < 4; i++) qt[i] += X[p][b][i] * share[p];
        const l = 1 / Math.hypot(qt[0], qt[1], qt[2], qt[3]), x = qt[0] * l, y = qt[1] * l, z = qt[2] * l, w = qt[3] * l;
        const P = j ? u : 0, a = j ? B[P] : 0, e = j ? B[P + 1] : 0, g = j ? B[P + 2] : 0, h = j ? B[P + 3] : 1; // the bone before this one, or the palm
        const X_ = h * x + a * w + e * z - g * y, Y_ = h * y - a * z + e * w + g * x, Z_ = h * z + a * y - e * x + g * w, W_ = h * w - a * x - e * y - g * z; B[o] = X_; B[o + 1] = Y_; B[o + 2] = Z_; B[o + 3] = W_;
        // the joint itself stays where the bone before it puts it: shift = moved(joint) - turned(joint)
        let mx = c[0], my = c[1], mz = c[2]; if (j) { const d = turnAt(B, P, c), D = shiftOf(B, P); mx = d[0] + D[0]; my = d[1] + D[1]; mz = d[2] + D[2]; } const r = turnAt(B, o, c), tx = (mx - r[0]) * .5, ty = (my - r[1]) * .5, tz = (mz - r[2]) * .5;
        B[o + 4] = tx * W_ + ty * Z_ - tz * Y_; B[o + 5] = ty * W_ + tz * X_ - tx * Z_; B[o + 6] = tz * W_ + tx * Y_ - ty * X_; B[o + 7] = -tx * X_ - ty * Y_ - tz * Z_;
      }
    }
  }
  const tA = new Float32Array(3), tB = new Float32Array(3); let tt = 0;
  function turnAt(B, o, v) { const x = B[o], y = B[o + 1], z = B[o + 2], w = B[o + 3], a = y * v[2] - z * v[1] + w * v[0], b = z * v[0] - x * v[2] + w * v[1], c = x * v[1] - y * v[0] + w * v[2], r = (tt ^= 1) ? tA : tB; r[0] = v[0] + 2 * (y * c - z * b); r[1] = v[1] + 2 * (z * a - x * c); r[2] = v[2] + 2 * (x * b - y * a); return r; }
  const tC = new Float32Array(3); function shiftOf(B, o) { const x = B[o], y = B[o + 1], z = B[o + 2], w = B[o + 3], a = B[o + 4], b = B[o + 5], c = B[o + 6], d = B[o + 7]; tC[0] = 2 * (w * a - d * x + y * c - z * b); tC[1] = 2 * (w * b - d * y + z * a - x * c); tC[2] = 2 * (w * c - d * z + x * b - y * a); return tC; }
  const at0 = V(), w0 = V(), e0 = V(), w1 = V(), e1 = V(), s1 = V(), d0 = V(), d1 = V(), u0 = V(), u1 = V(), h0 = V(), h1 = V(), R = V(), tw = new pc.Quat(), GO = V(), UPLEN = .295, FOLEN = .255;
  // The elbow for a wrist at w1: it hangs down and a little outwards from the line to the shoulder. Too far away, the shoulder comes along. (hand.py: reach)
  function reach(S, sg, out) {
    s1.set(S[0], S[1], S[2]); u1.sub2(s1, w1); let d = u1.length(); const m = .985 * (UPLEN + FOLEN); u1.mulScalar(1 / d); if (d > m) { d = m; s1.copy(u1).mulScalar(d).add(w1); } const t = (d * d + FOLEN * FOLEN - UPLEN * UPLEN) / (2 * d), h = Math.sqrt(Math.max(FOLEN * FOLEN - t * t, 0));
    h1.set(.25 * sg, -1, .10); const k = h1.dot(u1); h1.x -= u1.x * k; h1.y -= u1.y * k; h1.z -= u1.z * k; h1.normalize(); h0.cross(u1, h1); { const c = Math.cos(out), q = -Math.sin(out) * sg; h1.x = h1.x * c + h0.x * q; h1.y = h1.y * c + h0.y * q; h1.z = h1.z * c + h0.z * q; } e1.set(w1.x + u1.x * t + h1.x * h, w1.y + u1.y * t + h1.y * h, w1.z + u1.z * t + h1.z * h);
  }
  // the turn that takes one bone with its hinge to another place: a along the bone, h the hinge, both of length 1 and square to each other
  const turnTo = (q, a, h, b, g) => { qC.setFromDirections(a, b); qC.transformVector(h, va); vb.cross(va, g); return q.setFromAxisAngle(b, Math.atan2(vb.dot(b), va.dot(g)) * R2D).mul(qC); };
  const body = [0, 0, 0];
  function hands(dt) {
    life.t += dt; life.ease += (1 - ss(.10, .55, Math.abs(swing)) - life.ease) * Math.min(1, dt * 5);
    const L = [deg(64), deg(84)]; // how far a hand goes down towards the lap, and up over the top
    HANDS.forEach((h, i) => { const other = HANDS[1 - i], dn = h.s < 0 ? 1 : -1; // turning left (+) takes the left hand down
      if (h.t < 1) { h.t = Math.min(1, h.t + dt / .30); const k = ss(0, 1, h.t); h.d = mix(h.a, h.b, k); h.open = Math.min(1, 1.25 * Math.sin(Math.PI * h.t)); if (h.t >= 1) { h.g = h.d - swing; h.open = 0; } }
      else { let d = swing + h.g; const lo = dn > 0 ? -L[1] : -L[0], hi = dn > 0 ? L[0] : L[1], out = d > hi ? d - hi : d < lo ? d - lo : 0, home = Math.abs(swing) < .10 && Math.abs(h.g) > .12; if ((out || home) && other.t >= 1) { h.t = 0; h.a = clamp(d, lo - .3, hi + .3); h.b = home ? swing : out > 0 ? lo * .35 : hi * .35; d = h.a; } else if (out) { d = clamp(d, lo - .25, hi + .25); h.g = d - swing; } h.d = d; }
      const A = meta.arms[i], n = node['arm' + i], a = h.d, lift = h.open * .034, S = STICK, k = i ? S.k : 0; w0.set(...A.wrist); e0.set(...A.elbow); qA.setFromAxisAngle(AX, a * R2D);
      const side = Math.PI * (h.s < 0 ? 1 : 0) + a; R.set(Math.cos(side), Math.sin(side) * AX.z, -Math.sin(side) * AX.y); // what spares the wrist: the grip turns a little on the rim, and the elbow comes out as the hand goes down, in as it goes up (hand.py: ease)
      const rise = a * A.side, out = (-.63 * rise + .165 * (Math.hypot(rise, .21) - .21)) * (1 - ss(.05, .94, k)), t0 = 5 / R2D, sg = A.side; vc.set(-Math.sin(t0) * sg, Math.cos(t0) * AX.z, -Math.cos(t0) * AX.y); qB.setFromAxisAngle(vc, -.08 * rise * sg * R2D); vb.set(Math.cos(t0) * sg, Math.sin(t0) * AX.z, -Math.sin(t0) * AX.y); qA.transformVector(vb, GO).mulScalar(meta.rim); vb.mulScalar(meta.rim).add(HUB); GO.add(HUB); qA.mul(qB);
      about(n.m, qA, vb, GO.x - vb.x + AX.x * lift + R.x * lift * .5, GO.y - vb.y + AX.y * lift + R.y * lift * .5, GO.z - vb.z + AX.z * lift + R.z * lift * .5);
      if (k > 0) { // off the rim towards the driver, over in an arc, down on the selector; the push comes from the wrist
        const v = ss(.05, .94, k), hop = Math.sin(Math.PI * v), p = Math.sin(Math.PI * Math.min(1, S.push)) * (S.dir > 0 ? 1 : -1), T = A.lever, K = Cabin.grip; qC.set(...T.turn); if (p) qC.mul2(qB.setFromEulerAngles(-4 * p, 0, 0), qC); qD.slerp(qA, qC, v); n.m.transformPoint(w0, at0); GO.set(T.at[0] + K[0], T.at[1] + K[1], T.at[2] + K[2] - p * .009); at0.lerp(at0, GO, v); about(n.m, qD, w0, at0.x - w0.x, at0.y - w0.y + hop * .030, at0.z - w0.z + hop * .040); qA.copy(qD); }
      const x = 1 - S.pull[i]; fingers(n, A, k, h.open, S.pull[i] > 0 ? ss(0, .35, x) * (1 - ss(.55, 1, x)) * (Math.abs(h.g) < .2 ? 1 : .35) : 0, life.ease, i);
      const c = A.palm; for (let q = 0; q < 3; q++) NEAR[i * 4 + q] = n.m.data[q] * c[0] + n.m.data[4 + q] * c[1] + n.m.data[8 + q] * c[2] + n.m.data[12 + q]; NEAR[i * 4 + 3] = .62;
      // the forearm runs from the wrist to the elbow, which finds its place between hand and shoulder; what the hand turns more than it does is given to the skin little by little
      n.m.transformPoint(w0, w1); body[0] = A.shoulder[0] + neck.x * .7; body[1] = A.shoulder[1] + neck.y * .7 + .0016 * Math.sin(life.t * 1.6); body[2] = A.shoulder[2] + neck.z * .7; reach(body, A.side, out); // the shoulders go with the head and with the breath
      d0.sub2(e0, w0).normalize(); d1.sub2(e1, w1).normalize(); u0.set(...A.upper); u1.sub2(s1, e1).normalize(); h0.cross(d0, u0).normalize(); h1.cross(d1, u1).normalize();
      turnTo(qB, d0, h0, d1, h1); about(n.fore, qB, w0, w1.x - w0.x, w1.y - w0.y, w1.z - w0.z); tw.copy(qB).invert().mul(qA); let an = 2 * Math.atan2(tw.x * d0.x + tw.y * d0.y + tw.z * d0.z, tw.w); an = Math.atan2(Math.sin(an), Math.cos(an)) * .5; const B = n.bones, S1 = Math.sin(an); B[0] = d0.x * S1; B[1] = d0.y * S1; B[2] = d0.z * S1; B[3] = Math.cos(an); // about the line through the wrist: shift = half of (wrist - turned wrist)
      { const r = turnAt(B, 0, A.wrist), x = (w0.x - r[0]) * .5, y = (w0.y - r[1]) * .5, z = (w0.z - r[2]) * .5; B[4] = x * B[3] + y * B[2] - z * B[1]; B[5] = y * B[3] + z * B[0] - x * B[2]; B[6] = z * B[3] + x * B[1] - y * B[0]; B[7] = -x * B[0] - y * B[1] - z * B[2]; }
      turnTo(qB, u0, h0, u1, h1); about(n.up, qB, e0, e1.x - e0.x, e1.y - e0.y, e1.z - e0.z); n.mi.setParameter('cb_up', n.up.data);
      n.mi.setParameter('cb_part', n.m.data); n.mi.setParameter('cb_fore', n.fore.data); });
  }
  // ---------- the feet (leg.py has the same reckoning). Heels stand on the floor; the ball of the foot, 195 mm in front of the heel, lies on the pedal, so the foot stands as steep as the pedal asks.
  // The right foot rocks on its heel for the gas and swings over to the brake in about .15 s, a little off the floor. The left one lies on its rest and braces in hard bends and slides
  const PEDAL = [{ y: .300, z: -.735, t: 34 / R2D, x: -.318, py: .520, go: .14 }, { y: .338, z: -.735, t: 38 / R2D, x: -.430, py: .558, go: .08 }, { y: .305, z: -.780, t: 42 / R2D, go: 0 }], HEEL = [[-.342, .184, -.600], [-.421, .186, -.592], [-.560, .184, -.640]], YAW = [.11, -.04, -.08], HIP = [[-.440, .488, .200], [-.300, .488, .235]], KNEE = [-.42, .34], THIGH = .44, SHANK = .425;
  const FOOT = { gas: 0, brake: 0, over: 0, brace: 0, dab: 0, t: 0, still: 0 }, LEG = [0, 1].map(() => ({ h: V(), a: V(), k: V(), q: new pc.Quat(), s: new pc.Quat(), th: new pc.Quat() })), BIND = [0, 1].map(() => ({ h: V(), a: V(), k: V(), q: new pc.Quat(), s: new pc.Quat(), th: new pc.Quat() })), hp = V(), kw = V(), qE = new pc.Quat(), XA = new pc.Vec3(1, 0, 0), UPV = new pc.Vec3(0, 1, 0); let bound = false;
  function steep(i, a, hy, hz) { const P = PEDAL[i]; let y = P.y, z = P.z, ny = Math.sin(P.t), nz = Math.cos(P.t); if (P.go) { const q = P.go * a, c = Math.cos(q), s = Math.sin(q), dy = y - P.py, dz = z + .835, n = ny; y = P.py + dy * c - dz * s; z = -.835 + dy * s + dz * c; ny = n * c - nz * s; nz = n * s + nz * c; } return Math.asin(clamp(((y + ny * .004 - hy) * ny + (z + nz * .004 - hz) * nz) / .195, -1, 1)) + Math.atan2(nz, ny); }
  function leg(L, i, gas, brake, over, lift, brace) { // i: 0 left, 1 right
    const A = HEEL[i ? 0 : 2], B = HEEL[i ? 1 : 2]; L.h.set(mix(A[0], B[0], over), mix(A[1], B[1], over), mix(A[2], B[2], over) + .004 * brace); const y = mix(YAW[i ? 0 : 2], YAW[i ? 1 : 2], over); let f = i ? steep(0, gas, L.h.y, L.h.z) * (1 - over) + steep(1, brake, L.h.y, L.h.z) * over : steep(2, 0, L.h.y, L.h.z - .004 * brace) - .05 * brace;
    f += lift * .16; L.h.y += lift * .014; L.h.z += lift * .016; qE.setFromAxisAngle(UPV, -y * R2D); L.q.setFromAxisAngle(XA, f * R2D); L.q.mul2(qE, L.q); hp.set(0, .092, -.058); L.q.transformVector(hp, L.a); L.a.add(L.h);
    const H = HIP[i]; hp.set(H[0], H[1], H[2]); u1.sub2(hp, L.a); let d = u1.length(); u1.mulScalar(1 / d); d = Math.min(d, .995 * (THIGH + SHANK)); const t = (d * d + SHANK * SHANK - THIGH * THIGH) / (2 * d), h = Math.sqrt(Math.max(SHANK * SHANK - t * t, 0)); kw.set(KNEE[i] + (i ? .10 : -.10) * brace, 1, 0); const k = kw.dot(u1); kw.x -= u1.x * k; kw.y -= u1.y * k; kw.z -= u1.z * k; kw.normalize(); L.k.set(L.a.x + u1.x * t + kw.x * h, L.a.y + u1.y * t + kw.y * h, L.a.z + u1.z * t + kw.z * h);
    // shin and thigh as turns away from the file's pose, about the ankle and the hip
    const Z = BIND[i]; if (bound) { d0.sub2(Z.k, Z.a).normalize(); d1.sub2(L.k, L.a).normalize(); L.s.setFromDirections(d0, d1); d0.set(Z.k.x - H[0], Z.k.y - H[1], Z.k.z - H[2]).normalize(); d1.set(L.k.x - H[0], L.k.y - H[1], L.k.z - H[2]).normalize(); L.th.setFromDirections(d0, d1); }
  }
  const pt = new Float32Array(3); function bone(B, o, q, cx, cy, cz, x, y, z) { // a turn that takes the point c to x, as a dual quaternion
    B[o] = q.x; B[o + 1] = q.y; B[o + 2] = q.z; B[o + 3] = q.w; pt[0] = cx; pt[1] = cy; pt[2] = cz; const r = turnAt(B, o, pt), a = (x - r[0]) * .5, b = (y - r[1]) * .5, c = (z - r[2]) * .5; B[o + 4] = a * q.w + b * q.z - c * q.y; B[o + 5] = b * q.w + c * q.x - a * q.z; B[o + 6] = c * q.w + a * q.y - b * q.x; B[o + 7] = -a * q.x - b * q.y - c * q.z; }
  function footwork(dt, car, input) {
    const F = FOOT; if (!bound) { leg(BIND[0], 0, 0, 0, 0, 0, 0); leg(BIND[1], 1, 0, 0, 0, 0, 0); bound = true; }
    if (dt > 0 && car) {
      const g = clamp(input ? input.gas || 0 : 0, 0, 1), b = clamp(input ? input.brake || 0 : 0, 0, 1), sp = Math.abs(car.speed || 0), slide = car.play > .15, to = b > .02 ? 1 : 0; F.t += dt;
      F.over = clamp(F.over + (to ? 1 : -1) * dt / .15, 0, 1); // held on the brake until the gas is wanted or the pedal is let go
      F.dab = g > .6 && (slide || sp > .8 && sp < 9) ? .30 * Math.max(0, Math.sin(F.t * (slide ? 17 : 13)) + .45 * Math.sin(F.t * 7.3 + 1)) : 0; // quick dabs in a slide and just after the start
      const want = F.over > .5 ? 0 : clamp(g - F.dab + (g > .05 ? .018 * Math.sin(F.t * 2.3) + .012 * Math.sin(F.t * 5.1) : .05), 0, 1), e = want > F.gas ? 22 : 16; F.gas += (want - F.gas) * (1 - Math.exp(-dt * e)); F.brake += ((F.over > .6 ? b : 0) - F.brake) * (1 - Math.exp(-dt * 24));
      const lat = clamp(Math.abs((car.o ? car.o[1] : 0) * sp) / 9, 0, 1), hard = Math.max(slide ? .9 : 0, ss(.35, .9, lat), b * ss(3, 12, sp) * .7); F.brace += (hard - F.brace) * (1 - Math.exp(-dt * 7));
    }
    const k = ss(0, 1, F.over), lift = Math.sin(Math.PI * F.over); leg(LEG[0], 0, 0, 0, 0, 0, F.brace); const push = F.brake * (1 - .14 * (car && car.abs > .3 ? Math.min(1, car.abs) * (.5 - .5 * Math.sin(car.beat)) : 0)); /* anti-lock: the pedal pushes the foot back in quick strokes */ leg(LEG[1], 1, F.gas, push, k, lift, 0); let s = 0;
    for (let i = 0; i < 2; i++) { const L = LEG[i], Z = BIND[i], B = node['arm' + i].bones, H = HIP[i]; qE.copy(Z.q).invert(); qE.mul2(L.q, qE); bone(B, 128, qE, Z.h.x, Z.h.y, Z.h.z, L.h.x, L.h.y, L.h.z); bone(B, 136, L.s, Z.a.x, Z.a.y, Z.a.z, L.a.x, L.a.y, L.a.z); bone(B, 144, L.th, H[0], H[1], H[2], H[0], H[1], H[2]); s += L.a.y + L.a.z * 1.7 + L.k.x; }
    const B = node.arm1.bones; for (let i = 0; i < 2; i++) { const P = PEDAL[i], a = P.go * (i ? push : F.gas); qE.setFromAxisAngle(XA, a * R2D); bone(B, 152 + i * 8, qE, P.x, P.py, -.835, P.x, P.py, -.835); }
    if (Math.abs(s - F.still) > .002) { moved += .05; F.still = s; } // the sun's picture of the cabin is drawn again
  }
  Cabin.grip = [0, 0, 0]; // moves the wrist over the selector, metres, for trying things out
  const deg = a => a / R2D;
  function place(dt, C) { AX.set(...meta.axis); HUB.set(...meta.hub); qA.setFromAxisAngle(AX, swing * R2D); const w = node.wheel; w.m.setTRS(HUB, qA, pc.Vec3.ONE); w.mi.setParameter('cb_part', w.m.data); if (dt > 0) { stick(dt, C.car); if (node.hang) sway(dt, C.car); } const h = node.hang; if (h) { HK.set(meta.hang[0], meta.hang[1], meta.hang[2]); about(h.m, qA.setFromDirections(DOWN, HD.set(bob.x, bob.y, bob.z)), HK); h.mi.setParameter('cb_part', h.m.data); } hands(dt); footwork(dt, C && C.car, C && C.input); }

  // ---------- light: what comes in by the front, the left and the right window, in the car's frame
  const car_ = new pc.Mat4(), inv = new pc.Mat4(), s3 = [0, 0, 0], AMB = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], TO = [[0, -1], [-1, 0], [1, 0]]; let bright = 1;
  function lights(dt, C) {
    const m = o.body.getWorldTransform(); car_.copy(m); inv.copy(m).invert(); const S = Sky.sunDir, d = inv.data; for (let i = 0; i < 3; i++) sun[i] = d[i] * S[0] + d[4 + i] * S[1] + d[8 + i] * S[2];
    let sunny = 0; const P = C.P, fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw); for (const q of [-.6, .6]) sunny += Sky.sunny(P.x + fx * q, P.z + fz * q) * .5; lit = sunny; bright += (sunny - bright) * (1 - Math.exp(-dt * 5)); const h = Math.hypot(sun[0], sun[2]) || 1, sk = Sky.skyLight, sc = Sky.sunColor;
    TO.forEach(([x, z], i) => { const face = Math.max(0, -(x * sun[0] + z * sun[2]) / h), toward = Math.max(0, (x * sun[0] + z * sun[2]) / h); for (let c = 0; c < 3; c++) AMB[i][c] = sk[c] * [1.32, 1.22, 1.08][c] * (1.05 + .5 * toward) + sc[c] * (.10 + .20 * face) + sc[c] * bright * [.055, .046, .038][c] * 1.4; const L = AMB[i][0] * .3 + AMB[i][1] * .6 + AMB[i][2] * .1; for (let c = 0; c < 3; c++) AMB[i][c] += (L * [1.03, 1, .95][c] - AMB[i][c]) * .62; }); // the eye takes the light of the room it sits in for white: what the sky adds in blue is mostly gone
    for (const q of mats) { q.setParameter('cb_car', car_.data); q.setParameter('cb_sunM', look); q.setParameter('cb_sun', s3); q.setParameter('cb_sunC', sc); q.setParameter('cb_a0', AMB[0]); q.setParameter('cb_a1', AMB[1]); q.setParameter('cb_a2', AMB[2]); q.setParameter('cb_shade', sunny > 0 ? 1 : 0); q.setParameter('cb_eye', eye); q.setParameter('cb_gain', Cabin.gain * (q.bare ? 1 : Math.sqrt(Look.lift || 1))); /* the shade in the cabin is lifted with the shade outside, but not what hangs in the windscreen: it would lie over the street like a veil */ } s3[0] = sun[0]; s3[1] = sun[1]; s3[2] = sun[2];
  }
  Cabin.gain = 1.75;

  // ---------- the driver's head: leans against braking and bends, rides over bumps, looks a little into the turn
  const eye = EYE.slice(), hd = { yaw: 0, vyaw: 0 }, belt = new Lurch(Lurch.HEAD), neck = new Lurch.Neck();
  Cabin.view = (dt, car, wide, still) => {
    const port = wide < 1, sp = car.speed; if (dt > 0) { const d = o.body.getWorldTransform().data; neck.step(dt, car, -d[9], d[1], still ? Lurch.Neck.STILL : Lurch.Neck.HOLD); } if (!still && dt > 0) { { // Eyes go where the car will be in a good second, as every driver's do in a bend (one to two seconds: data/out_feel_feel.md): half the angle it turns in that time, a share of it with the head. The wheels
        // tell a little before the car turns. In a slide they stay on the way the car really goes. A spring that never swings past, and no quicker than a head
        const lead = clamp(sp * Math.tan(car.steer) / 2.45, -1.6, 1.6), w = car.o[1] + (lead - car.o[1]) * .7 * (1 - Math.min(1, car.play * 2)), goal = clamp((w * .39 - car.angle / 57.3) * clamp((sp - 1) / 3, 0, 1), -.42, .42), n = Math.ceil(dt * 120 - .01), q = dt / n; for (let i = 0; i < n; i++) { hd.vyaw = clamp(hd.vyaw + ((goal - hd.yaw) * 36 - 12 * hd.vyaw) * q, -.6, .6); hd.yaw += hd.vyaw * q; } } }
    // in a knock the head goes on against the belt: centimetres and a few degrees, then back past the middle once. It swings about the hips, so forwards it also sinks a little
    if (dt > 0) { if (still) belt.clear(car); else belt.step(dt, car); } const go = clamp(belt.ahead, -.08, .165), si = clamp(belt.right, -.09, .09);
    const at = still ? 0 : 1; eye[0] = EYE[0] + neck.x * at + si; eye[1] = EYE[1] + neck.y * at - Math.abs(go) * .22 - Math.abs(si) * .12; eye[2] = EYE[2] + neck.z * at - go; Cabin.V = { p: eye, roll: neck.roll - belt.tilt + belt.quakeR, yaw: hd.yaw + belt.turn - STICK.glance * .013, pitch: (port ? -.125 : -.07) + neck.pitch + belt.nod + belt.fine + belt.quake + (still ? 0 : (car.tremor || 0) * .6), fov: port ? 78 : clamp(62 - (wide - 1.6) * 9, 50, 64) }; return Cabin.V;
  };

  // ---------- the two screens
  const FONT = (w, s) => `${w} ${s}px Overpass,"Highway Gothic",Arial,sans-serif`, put = (g, s, x, y, f, c, a = 'left', max) => { g.font = f; g.fillStyle = c; g.textAlign = a; max ? g.fillText(s, x, y, max) : g.fillText(s, x, y); }, box = (g, x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
  const clock = () => { return Nav.time ? Nav.time() : '1:20'; }, WIND = ['N', 'NW', 'W', 'SW', 'S', 'SE', 'E', 'NE'];
  const INK = '#e9edf0', DIM = '#8d979f', HOT = '#ff7a3c', COOL = '#6fc3d8';
  function arrow(g, x, y, r, a) { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(0, -r); g.lineTo(r * .72, r * .8); g.lineTo(0, r * .42); g.lineTo(-r * .72, r * .8); g.closePath(); g.fill(); g.restore(); }
  const arch = e => .125 + .42 * Math.abs(e) ** 2.2; // the scale of revs follows the wheel's rim, which hides the corners
  // Signs of our own, on a field of 24 by 24: stability, charge, oil, brake, engine, belt. When the ignition comes on they all light up for a moment, as they must in every car, and go out again
  const SIGN = ['M6.4 10.4 7.900 5.700Q8.300 4.500 9.500 4.500h5Q15.700 4.500 16.100 5.700L17.600 10.400M5 10.400h14v3.700H5zM6.500 14.100v1.800h2.200v-1.800M15.300 14.100v1.800h2.200v-1.800M8.200 18.200c2.300 1.100-2.300 2.300 0 3.500M15.800 18.200c2.300 1.100-2.300 2.300 0 3.500', 'M3.500 8.500h17v10h-17zM6.500 8.500V6h3.500v2.500M14 8.500V6h3.500v2.500M6.500 13.500h4M15.500 11.500v4M13.500 13.500h4', 'M12 4c3.600 4.700 5.200 7.100 5.200 9.800a5.200 5.200 0 0 1-10.400 0C6.800 11.100 8.400 8.700 12 4z', 'M12 6a6 6 0 1 0 .01 0zM12 8.800v4M12 15.100v.1M4.600 6.300a9.400 9.400 0 0 0 0 11.400M19.400 6.300a9.400 9.400 0 0 1 0 11.400', 'M5.500 10.500H8l1.800-2.300h5.400l1.800 2.300h2.500v6.200H17l-1.800 2.300H9.300l-1.800-2.300h-2zM12.300 8.200V5.500M10 5.500h4.600M3 11v5', 'M12 3.800a2.100 2.100 0 1 0 .01 0zM7.500 20v-6.300q0-3.700 4.500-3.700t4.500 3.700V20M8.500 11.300 16 18.500'], RED = '#ff4a30', AMB_ = '#ffb020', SHOW = [[1, RED], [2, RED], [4, AMB_], [0, AMB_], [3, RED], [5, RED]], paths = []; function sign(g, i, x, y, size, c) { const p = paths[i] || (paths[i] = new Path2D(SIGN[i])), k = size / 24; g.save(); g.translate(x - size / 2, y - size / 2); g.scale(k, k); g.strokeStyle = c; g.lineWidth = 1.9; g.lineCap = g.lineJoin = 'round'; g.stroke(p); g.restore(); }
  // what a broken car tells its driver: water, oil, engine, tyres, stability, charge, the belts and bags after a hard blow, a door or lid that is open, a lamp that is out. At most six, the worst first
  SIGN.push('M12 14V5.500a2 2 0 0 0-4 0V14a4 4 0 1 0 4 0zM15 7h3M15 10.500h3M3.500 20.500c1.500-1.500 2.800-1.500 4.200 0s2.800 1.500 4.300 0 2.800-1.500 4.200 0 2.800 1.500 4.300 0', 'M7 5.500C4.500 9 4.500 14 7.500 18.500h9C19.500 14 19.500 9 17 5.500M7.500 18.500v2M10.500 18.500v2M13.500 18.500v2M16.500 18.500v2M12 8.500v4.500M12 15.600v.1');
  SIGN.push('M12 4.500a5.500 5.500 0 0 0-3 10v2.500h6v-2.500a5.500 5.500 0 0 0-3-10zM10 19.800h4M3.200 10h1.800M19 10h1.800M5.400 3.800l1.300 1.300M18.600 3.800l-1.300 1.300',
    'M8.500 5.200q3.500-2 7 0v13.600q-3.500 1.800-7 0zM8.500 9.800q3.500-1.600 7 0M8.500 15.800h7M8.500 10 4 13.800M15.500 10 20 13.800', 'M8.500 4a2.100 2.100 0 1 0 .01 0zM5.500 20.500v-7q0-3 2.800-3 2.200 0 2.700 2.600l.7 3.700h3.600v3.700M16 7.200a3.900 3.900 0 1 0 .01 0z');
  function ills(car) {
    const D = car && car.D, L = []; if (!D || D.whole) return L; const E = D.engine, P = Dented.P, open = w => D.part[w] > 1 || D.part[w] === 1 && D.open[w] > .10;
    if (E.heat > .3 || E.water < .85) L.push([6, E.heat > .3 || E.water < .4 ? RED : AMB_]);
    if (E.oil < .4) L.push([2, RED]);
    let hard = false; for (let k = Math.min(D.nd, 32) - 1; k >= 0; k--) hard = hard || D.dents[k * 8 + 7] > .22; if (hard) L.push([10, RED]);
    if (E.knock > .1 || E.miss > .02 || E.dead) L.push([4, E.dead ? RED : AMB_]);
    if (E.dead) L.push([1, RED]);
    if (D.wheel.some(q => q.air < .75)) L.push([7, AMB_]);
    if ([P.doorL, P.doorR, P.bonnet, P.lid].some(open)) L.push([9, RED]);
    if (D.wheel.some(q => q.rim > .3 || Math.abs(q.toe) > .04)) L.push([0, AMB_]);
    if ([P.lampFL, P.lampFR, P.lampRL, P.lampRR].some(w => D.part[w] > 1)) L.push([8, AMB_]);
    return L.slice(0, 6);
  }
  function dial(s, C) { // in front of the driver: revs across the top, the speed below, oil and the way driven on the left, power on the right
    const wk = C ? C.wake : 9, { g, w, h } = s, car = C && C.car, P = C && C.P, mph = P ? Math.round(Math.abs(P.speed) * 2.237) : 0, gear = !car ? 'N' : car.gear < 0 ? 'R' : Math.abs(P.speed) < .3 && car.th < .02 ? 'N' : (car.man > 0 ? 'M' : 'D') + car.cog, oil = C ? C.oil : 62, trip = C ? C.trip : 0, push = car ? clamp(car.hyb || 0, -1, 1) : 0, boost = car ? clamp(car.boost || 0, 0, 1) : 0;
    const wind = P ? WIND[Math.round(P.yaw * 4 / Math.PI + .9958) & 7] : 'N'; // the grid lies aslant: -z points to 315.19 degrees from true north (data/tools/geo.py)
    const warn = ills(car), key = [warn.join(':'), mph, gear, Math.round(oil), trip.toFixed(1), Math.round(push * 12), Math.round(boost * 14), clock(), C && C.street, wind, STICK.pop > 0, car && car.sigOn ? car.sig : 0, C && C.aid, car && Math.round(car.vivid * 6), Math.min(54, Math.round(wk * 30))].join(); if (key === s.key) return false; s.key = key;
    if (wk < .12) { g.fillStyle = '#040506'; g.fillRect(0, 0, w, h); return true; }
    const b = g.createLinearGradient(0, 0, 0, h); b.addColorStop(0, '#0a0d10'); b.addColorStop(1, '#12171b'); g.fillStyle = b; g.fillRect(0, 0, w, h); g.textBaseline = 'alphabetic'; g.globalAlpha = ss(.12, .45, wk);
    for (let i = 0; i <= 16; i++) { const u = .045 + .91 * i / 16, e = u * 2 - 1, y = arch(e) * h; g.fillStyle = i >= 13.4 ? '#ff4a30' : i % 2 ? '#56616a' : INK; const sl = Math.atan(.72 * Math.abs(e) ** 1.2) * Math.sign(e); g.save(); g.translate(u * w, y); g.rotate(sl); g.fillRect(-1, 13, 2, i % 2 ? 5 : 9); if (!(i % 2)) { g.translate(0, 34); g.rotate(-sl); put(g, String(i / 2), 0, 6, FONT(700, 17), i >= 13.4 ? '#ff5a40' : '#aeb8bf', 'center'); } g.restore(); }
    if (wk < 1.5) { g.globalAlpha = ss(.28, .36, wk) * (1 - ss(1.10, 1.24, wk)); SHOW.forEach(([i, c], n) => sign(g, i, w / 2 + (n - 2.5) * 66, 158, 44, c)); } g.globalAlpha = ss(1.26, 1.58, wk);
    warn.forEach(([i, c], n) => sign(g, i, (n % 2 ? w - 78 : 78) + (n % 2 ? -34 : 34) * (n >> 1), 134, 28, c));
    const live = car ? car.vivid : 0; put(g, String(mph), w / 2, 188, FONT(800, 112), '#ffffff', 'center'); put(g, live > 0 ? String(Math.ceil(live)) : 'MPH', w / 2, live > 0 ? 217 : 214, FONT(live > 0 ? 800 : 700, live > 0 ? 25 : 17), live > 0 ? HOT : DIM, 'center'); if (C && C.aid) sign(g, 0, 182, 118, 46, C.aid === 2 ? RED : AMB_);
    box(g, w / 2 + 112, 100, 54, 42, 8); const pop = STICK.pop > 0; if (pop) { g.fillStyle = HOT; g.fill(); } g.strokeStyle = gear === 'R' || pop ? HOT : '#4a555d'; g.lineWidth = 2; g.stroke(); put(g, gear, w / 2 + 139, 131, FONT(800, 27), pop ? '#101416' : gear === 'R' ? HOT : INK, 'center');
    if (car && car.sigOn) { g.fillStyle = '#4fe08a'; if (car.sig & 2) arrow(g, w / 2 - 84, 116, 19, -Math.PI / 2); if (car.sig & 1) arrow(g, w / 2 + 84, 116, 19, Math.PI / 2); }
    put(g, 'OIL', 62, 171, FONT(700, 13), DIM); put(g, Math.round(oil) + '\u00b0F', 192, 171, FONT(700, 15), INK, 'right'); g.fillStyle = '#273038'; box(g, 62, 176, 130, 8, 4); g.fill(); g.fillStyle = oil < 150 ? COOL : INK; box(g, 62, 176, 130 * clamp((oil - 50) / 200, .06, 1), 8, 4); g.fill(); put(g, 'TRIP', 62, 216, FONT(700, 13), DIM); put(g, trip.toFixed(1) + ' mi', 192, 217, FONT(800, 21), INK, 'right');
    const x0 = w - 186, bw = 146; put(g, 'POWER', x0, 170, FONT(700, 13), DIM); g.fillStyle = '#273038'; box(g, x0, 176, bw, 8, 4); g.fill(); g.fillStyle = push < 0 ? '#63d08f' : COOL; const c0 = x0 + bw * .35; push < 0 ? g.fillRect(c0 + push * bw * .35, 176, -push * bw * .35, 8) : g.fillRect(c0, 176, push * bw * .65, 8); g.fillStyle = INK; g.fillRect(c0 - 1, 173, 2, 14);
    put(g, 'BOOST', x0, 205, FONT(700, 13), DIM); for (let i = 0; i < 12; i++) { g.fillStyle = i / 12 < boost ? i > 9 ? HOT : INK : '#273038'; g.fillRect(x0 + i * (bw / 12), 211, bw / 12 - 2.5, 8); }
    g.fillStyle = '#242c33'; g.fillRect(40, 224, w - 80, 1.5); if (live > 0) { const l = (w - 80) * live / 20; g.fillStyle = HOT; g.fillRect(w / 2 - l / 2, 222.5, l, 4); } /* what is left of the twenty seconds */ put(g, clock(), 40, 248, FONT(700, 18), '#c3ccd2'); put(g, C ? C.street : '', w / 2, 248, FONT(700, 18), '#c3ccd2', 'center', 300); put(g, wind, w - 40, 248, FONT(700, 18), '#c3ccd2', 'right'); g.globalAlpha = 1; return true;
  }
  function nav(s, C) { // in the middle: the neighbourhood from above, the way the car is heading
    const { g, w, h } = s, P = C && C.P, map = o.map(), top = 44; g.textBaseline = 'alphabetic'; if (P && map) { const key = [Math.round(P.x * 2), Math.round(P.z * 2), Math.round(P.yaw * 40), C.street, clock(), performance.now() / 1000 | 0, Nav.guide && Nav.guide.far + Nav.guide.name].join(); if (key === s.key) return false; s.key = key; } /* standing still, once a second is enough */ g.fillStyle = '#12171b'; g.fillRect(0, 0, w, h); if (!P || !map) return true;
    g.save(); g.beginPath(); g.rect(0, top, w, h - top); g.clip(); const k = 2.1, S = map.s, cx = w * .5, cy = top + (h - top) * .66, c0 = Math.cos(P.yaw), s0 = Math.sin(P.yaw); g.fillStyle = '#20272c'; g.fillRect(0, top, w, h); g.translate(cx, cy); g.rotate(P.yaw); g.scale(k, k); const px = (P.x - map.x0) * S, pz = (P.z - map.z0) * S, R = 140 /* to the corners */, t = map.around('cabin', px, pz, R); g.translate(-px, -pz); g.globalAlpha = .72; g.drawImage(t.c, t.left, t.top); g.globalAlpha = 1;
    g.save(); map.rimmed(g, px, pz, R); g.lineCap = g.lineJoin = 'round'; for (const [i, lw, c] of [[0, 4.6, '#171d21'], [1, 10.4, '#171d21'], [0, 3.4, '#56626a'], [1, 8.8, '#7b8992']]) { g.strokeStyle = c; g.lineWidth = lw * S; map.streets(g, i, px, pz, R); } Nav.mini(g, { x0: map.x0, z0: map.z0, s: S, w: 6 }); g.restore();
    g.fillStyle = '#e4e9ec'; for (const c of Sim.cars) if (Math.abs(c.x - P.x) + Math.abs(c.z - P.z) < 150) { g.beginPath(); g.arc((c.x - map.x0) * S, (c.z - map.z0) * S, 1.05, 0, 7); g.fill(); } g.restore();
    // names of the streets, each once, along its line and never upside down
    { const best = {}; for (const q of map.names) { const [n, a, b, e, f] = q, l2 = (e - a) ** 2 + (f - b) ** 2; if (!n || l2 < 900) continue; const ax = P.x - s0 * 34, az = P.z - c0 * 34, t = clamp(((ax - a) * (e - a) + (az - b) * (f - b)) / l2, .12, .88), x = a + (e - a) * t, z = b + (f - b) * t, d = Math.hypot(x - ax, z - az); if (d < 92 && (!best[n] || d < best[n][0])) best[n] = [d, x, z, Math.atan2(f - b, e - a)]; }
      g.save(); g.beginPath(); g.rect(0, top, w, h - top); g.clip(); g.font = FONT(700, 15); g.textAlign = 'center'; g.lineJoin = 'round'; for (const n in best) { if (n === C.street) continue; const [, x, z, a] = best[n], dx = (x - P.x) * S * k, dz = (z - P.z) * S * k; let r = a + P.yaw; r = Math.atan2(Math.sin(r), Math.cos(r)); if (Math.abs(r) > 1.58) r += Math.PI; g.save(); g.translate(cx + dx * c0 - dz * s0, cy + dx * s0 + dz * c0); g.rotate(r); g.strokeStyle = '#171d21'; g.lineWidth = 4; g.strokeText(n, 0, 5); g.fillStyle = '#eef2f4'; g.fillText(n, 0, 5); g.restore(); } g.restore(); }
    { const l = g.createRadialGradient(cx, cy, 4, cx, cy, 30); l.addColorStop(0, 'rgba(84,170,255,.55)'); l.addColorStop(1, 'rgba(84,170,255,0)'); g.fillStyle = l; g.fillRect(cx - 30, cy - 30, 60, 60); }
    g.fillStyle = '#ffffff'; g.strokeStyle = '#0d1114'; g.lineWidth = 3; g.save(); g.translate(cx, cy); g.beginPath(); g.moveTo(0, -14); g.lineTo(9, 10); g.lineTo(0, 5); g.lineTo(-9, 10); g.closePath(); g.stroke(); g.fill(); g.restore();
    g.fillStyle = '#12171b'; g.fillRect(0, 0, w, top); if (Nav.guide) { Nav.sign(g, 10, 7, 30, INK); put(g, `${Nav.guide.far}  ${Nav.guide.name}`, 48, 30, FONT(800, 21), INK, 'left', w - 150); } else put(g, C.street || '', 16, 30, FONT(800, 21), INK, 'left', w - 120); put(g, clock(), w - 16, 30, FONT(700, 20), '#c3ccd2', 'right');
    return true;
  }
  // two textures a screen, by turns: written is the one no picture has read since the last change, because Safari's page waits for the chip when it writes one still being read (see bones in main.js)
  const draw = (s, C) => { if (!(s.n === 'screen0' ? dial : nav)(s, C)) return; const t = s.u; s.u = s.t; s.t = t; t.upload(); s.m.setParameter('cb_pic', t); };
  // ---------- the wiper. While it rains the swept part of the windscreen takes FULL seconds to fill at rest, then the blade goes up and back once, a STROKE each way. Who asked for less
  // motion keeps a few drops that stay. wipe: cosine and sine of its turn, equivalent seconds of rain at rest, the number of the wipe (0: no rain)
  const FULL = 5, STROKE = .7, TURN = 1.69, wipe = [1, 0, 0, 0]; let stroke = -1, wiped = 0, falls = null;
  Cabin.wipes = 0; // goes up by one when a sweep begins; the sound hangs on it
  const wiper = (dt, P) => {
    falls = falls || dev.scope.resolve('wx_wet'); const was = stroke; let angle = 0, haste = 0;
    if (!(falls.value > 0)) { stroke = -1; wipe[2] = wipe[3] = 0; }
    else {
      wipe[3] = wiped + 1;
      if (calm) wipe[2] = 2;
      else if (stroke < 0) {
        // Rain crossing the pane relative to rest: rise/run of the swept glass, fall speed in m/s (weather.js). See data/out_windshield.md.
        const open = clamp((Light.open(P.x, P.z) - .12) / .15, 0, 1), rate = Math.max(0, 1 + (P.speed ?? 0) * (.47 / 5.5));
        if ((wipe[2] += dt * open * rate) > FULL) { wipe[2] = FULL; stroke = 0; Cabin.wipes++; }
      }
      else if ((stroke += dt) >= 2 * STROKE) { stroke = -1; wipe[2] = 0; wiped = (wiped + 1) % 50; }
      if (stroke > 0) { const q = Math.PI * stroke / STROKE; angle = TURN * .5 * (1 - Math.cos(q)); haste = TURN * .5 * Math.PI / STROKE * Math.abs(Math.sin(q)) / 120; if (stroke > STROKE) wipe[2] = -1; /* on its way back the pane behind it is clean */ }
    }
    wipe[0] = Math.cos(angle); wipe[1] = Math.sin(angle); glass.setParameter('cb_wipe', wipe); glass.setParameter('cb_haste', haste);
    if (was > 0 !== stroke > 0) strip(bare);
  };
  let tick = 0, turn = 0, rev = 0, seen = null, told = 0; const tach = [0, 0, 0, 1], calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  Cabin.step = (dt, show, C) => {
    seen = C;     if (state === 0 && show) Cabin.load(); if (state !== 3) return false; if (ent.enabled !== show) { ent.enabled = show; last[0] = 9; strip(show); if (show) { for (const h of HANDS) { h.t = 1; h.g = h.open = 0; h.d = 0; } for (const s of scr) { s.key = ''; draw(s, C); } } } if (!show) return true;
    const was = swing; swing = C.car.handwheel(calm); moved += Math.abs(swing - was) + (HANDS[0].t < 1 || HANDS[1].t < 1 || STICK.k > 0 ? .05 : 0); place(dt, C); lights(dt, C); wiper(dt, C.P);
    rev += (clamp((C.car.rpm || 0) / 8000, 0, 1) - rev) * Math.min(1, dt * 14); const hot = C.car.rpm > 6900 && (performance.now() / 70 | 0) & 1 ? 1 : 0; const wk = C.wake;
    if (wk < 1.4) { tach[0] = ss(.28, .74, wk) * (1 - ss(.78, 1.32, wk)); tach[1] = 0; tach[3] = wk < .12 ? 0 : 1; } /* the bar runs up and back once */
    else { tach[0] = rev; tach[1] = hot; tach[3] = 1; }
    scr[0].m.setParameter('cb_rev', tach); if (C.car.knock !== told) { told = C.car.knock; draw(scr[0], C); } /* after a knock the speed is right in the same picture */ if ((tick += dt) > .055) { tick = 0; draw(scr[wk < 1.8 ? 0 : turn ^= 1], C); } return true;
  };

  // ---------- the simple cabin that the model of the car carries gives way: its triangles go to the end of the list and are left out while this one is drawn
  // So does whatever of the body can never face the driver: doors, roof, bumpers, seen from behind, which the chip works out only to throw it away. HEAD: how far the eye may be from
  // where it usually is, metres (neck, belt and a knock together stay under 25 cm)
  const cut = [], HEAD = .30; let extra = [];
  const faces = (P, a, b, c) => { const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; return x * (EYE[0] - P[a]) + y * (EYE[1] - P[a + 1]) + z * (EYE[2] - P[a + 2]) > -HEAD * Math.hypot(x, y, z); };
  Cabin.strip = (meshes, more) => { extra = more; for (const mesh of meshes) { // the dull and the glossy parts of the body
    const P = Fade.stream(mesh, pc.SEMANTIC_POSITION, new Float32Array(mesh.vertexBuffer.numVertices * 3)), I = new Uint32Array(mesh.indexBuffer[0].numIndices); mesh.getIndices(I); const A = [], B = [], back = [], rod = []; for (let i = 0; i < I.length; i += 3) { const [a, b, c] = [I[i] * 3, I[i + 1] * 3, I[i + 2] * 3], x = (P[a] + P[b] + P[c]) / 3, y = (P[a + 1] + P[b + 1] + P[c + 1]) / 3, z = (P[a + 2] + P[b + 2] + P[c + 2]) / 3, glass = .84 + (z + .935) * .393; const wipes = mesh === meshes[0] && [a, b, c].every(k => P[k] > -.502 && P[k] < .244 && P[k + 1] > .829 && P[k + 1] < .893 && P[k + 2] > -1.075 && P[k + 2] < -.980); /* the parked wiper: last of those that are drawn, so that it can be left out while it wipes */ const in_ = Math.abs(x) < .72 && y > .20 && z > -.925 && z < 1.45 && (z > .06 ? y < 1.235 : y < glass - .012) || meshes.length > 1 && mesh === meshes[0] && Math.abs(x) < .80 && y > .20 && y < 1.30 && z > .06 && z < 1.45 || mesh === meshes[0] && Math.abs(x) < .80 && y > .20 && z > -.925 && z <= .06 && y < glass - .010; (in_ ? B : faces(P, a, b, c) ? wipes ? rod : A : back).push(I[i], I[i + 1], I[i + 2]); }
    const ib = mesh.indexBuffer[0], T = ib.format === pc.INDEXFORMAT_UINT32 ? Uint32Array : Uint16Array; const blade = rod.length; for (const i of rod) A.push(i); const s = ib.lock(); (ArrayBuffer.isView(s) ? new T(s.buffer, s.byteOffset, I.length) : new T(s)).set(A.concat(back, B)); ib.unlock(); cut.push({ mesh, all: I.length, out: A.length, blade, was: { mesh, all: I.length, out: A.length, blade } }); }
  };
  // another mesh in place of one of them (wreck.js), null: the first one again
  Cabin.swap = (was, now) => { const c = cut.find(q => q.was.mesh === was); if (!c) return; Object.assign(c, { blade: 0 }, now || c.was); c.mesh.primitive[0].count = bare ? c.out - (stroke > 0 ? c.blade : 0) : c.all; };
  // what else is broken, as seen from the seat: how far the door mirrors hang (radians, 9: gone), and which windows are out
  const hang = new Float32Array(2), open = new Float32Array(2); Cabin.broken = (l, r, wl, wr) => {
    hang[0] = l; hang[1] = r; open[0] = wl; open[1] = wr;
    if (dev) { dev.scope.resolve('cb_hang').setValue(hang); dev.scope.resolve('cb_open').setValue(open); } // set anew: the engine does not look into a list it was given before
  };
  // Is the glass of a mirror in the picture? Held upright, a phone shows none of the three; then what they would show need not be drawn (look.js: behind). Boxes a little larger than the glass
  let glasses = null; const clip = new pc.Mat4(), corner = new pc.Vec4();
  function glassOf(p) { // [x from, to, y from, to, z from, to] of the inside mirror and of the two at the doors, read off the model
    const vb = p.mesh.vertexBuffer, F = vb.format, S = vb.storage, at = k => F.elements.find(e => e.name === k).offset / 2, n = vb.numVertices, st = F.size / 2, P = new Int16Array(S), C = new Uint8Array(S), a = at(pc.SEMANTIC_POSITION), c = at(pc.SEMANTIC_COLOR) * 2 + 3, [x, y, z, w] = p.q, B = [0, 1, 2].map(() => [9, -9, 9, -9, 9, -9]);
    for (let i = 0; i < n; i++) { const id = C[i * F.size + c]; if (id !== INSIDE && id !== MIRROR) continue; const o = i * st + a, q = [P[o] / 32767 * w + x, P[o + 1] / 32767 * w + y, P[o + 2] / 32767 * w + z], b = B[id === INSIDE ? 0 : q[0] < 0 ? 1 : 2]; for (let k = 0; k < 3; k++) { b[k * 2] = Math.min(b[k * 2], q[k] - .03); b[k * 2 + 1] = Math.max(b[k * 2 + 1], q[k] + .03); } }
    return B;
  }
  Cabin.mirrors = (m, cam, wide) => {
    if (state !== 3 || !glasses || hang[0] > 0 || hang[1] > 0) return true; const p = cam.camera.projectionMatrix.data, kx = Math.abs(p[5]) / wide; clip.copy(cam.getWorldTransform()).invert().mul(m); // not cam.camera.viewMatrix: that is kept from the picture before. The shape of the picture as it is now, not as it was before the phone was turned
    for (const b of glasses) { let l = 0, r = 0, u = 0, d = 0, h = 0; for (let i = 0; i < 8; i++) { corner.set(b[i & 1], b[2 + (i >> 1 & 1)], b[4 + (i >> 2)], 1); clip.transformVec4(corner, corner); const w = -corner.z * 1.04 + .01, x = corner.x * kx, y = corner.y * p[5]; if (x < -w) l++; if (x > w) r++; if (y < -w) d++; if (y > w) u++; if (w < 0) h++; } if (l < 8 && r < 8 && u < 8 && d < 8 && h < 8) return true; }
    return false;
  };
  Cabin.crack = on => { if (dev) dev.scope.resolve('hu_much').setValue(on ? 1 : 0); };
  let bare = false; const strip = on => { bare = on; for (const c of cut) c.mesh.primitive[0].count = on ? c.out - (stroke > 0 ? c.blade : 0) : c.all; for (const e of extra) e.enabled = !on; };
  Object.defineProperty(Cabin, 'ready', { get: () => state === 3 }); Cabin.debug = () => ({ bob, sway, node, scr, mats, HANDS, STICK, set swing(v) { swing = v; }, get swing() { return swing; }, sun, AMB, shadow });
}
