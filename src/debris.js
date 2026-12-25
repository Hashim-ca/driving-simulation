// Debris: what a collision leaves behind. Crumbs of side windows, shards of lamps, flakes of paint, splinters of black plastic, dry dirt out of the arches; sparks where metal rubs on the
// road; water and oil on the asphalt; steam and smoke; the scratch that a dragged bumper leaves. The laws of breaking are in damage.js, which tells through Damage.on what has just happened.
//
//   Debris.init(app)                 once, before the shaders are warmed up
//   Debris.step(dt, car, body, eye)  once a picture, before Smoke.step. car: the player's (car.D is its damage), body: its entity
//   Debris.clear()                   the car is mended or put somewhere else: nothing new comes, what lies there stays until it is out of sight
//   Debris.hear                      (kind, D, e, x, z) => {}, set by audio.js: gets every event of Damage.on with its place in the world
//
// Everything small is one mesh in one draw, a lump with twelve faces that is stretched to a crumb, a shard or a flake. What flies is reckoned here, one small body at a time: it keeps the speed
// that the car had, falls, bounces a little, slides with the friction of its material and turns until it lies on its flat side. What lies costs nothing but its triangles.
// Fluids, scratches, sparks and steam are drawn by smoke.js, in the draws that exist for rubber and smoke. How far things fly, how much falls: docs/lived_roads.md, "After a collision".
const Debris = {}; if (typeof window !== 'undefined') window.Debris = Debris;
{
  const N = 1000; // small bodies at most; when all are in use the oldest that lies far away or out of sight makes room
  const { min, max, abs, hypot, sin, cos, sqrt, floor, exp } = Math;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, ramp = (v, a, b) => clamp((v - a) / (b - a), 0, 1);
  let seed = 11; const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647, between = (a, b) => a + (b - a) * rand(), either = () => rand() < .5 ? -1 : 1;

  // material: friction on asphalt, how much of a fall it gives back, how fast air slows it (1/s, for its size), shine
  const GLASS = 0, SHARD = 1, FLAKE = 2, PLASTIC = 3, DIRT = 4, RUBBER = 5;
  const RUB = [.50, .42, .70, .45, .85, .95], BOUNCE = [.28, .30, .05, .32, .04, .40], AIR = [.25, .35, 3.2, .7, .5, .5];

  const P = new Float32Array(N * 3), V = new Float32Array(N * 3), Q = new Float32Array(N * 4), W = new Float32Array(N * 3), HALF = new Float32Array(N * 3), TAPER = new Float32Array(N), KIND = new Uint8Array(N), HUE = new Uint16Array(N);
  const AGE = new Float32Array(N), LIES = new Uint8Array(N), WALL = new Int8Array(N).fill(-1);
  let count = 0, moving = 0, next = 0, changed = false;
  const data = new Float32Array(N * 12);

  // walls that were struck lately: nothing flies through them. x z of a point, normal towards the car
  const walls = Array.from({ length: 4 }, () => ({ x: 0, z: 0, nx: 0, nz: 1 })); let wallAt = 0;

  const pack = (r, g, b) => (Math.round(sqrt(clamp(r, 0, 1)) * 31) << 10) | (Math.round(sqrt(clamp(g, 0, 1)) * 31) << 5) | Math.round(sqrt(clamp(b, 0, 1)) * 31);
  const COLOUR = { clear: pack(.70, .80, .76), tail: pack(.42, .012, .010), amber: pack(.60, .20, .01), black: pack(.030, .030, .032), mud: pack(.17, .135, .10), dust: pack(.27, .23, .18), primer: pack(.40, .40, .39), silver: pack(.55, .56, .57), rubber: pack(.018, .018, .019) };

  const eye_ = { x: 0, z: 0 };
  function slot() {
    if (count < N) return count++;
    let best = -1, i = next;
    for (let k = 0; k < 48; k++, i = (i + 1) % N) { const far = hypot(P[i * 3] - eye_.x, P[i * 3 + 2] - eye_.z), v = AGE[i] + (far > 45 ? 1000 : 0) + (LIES[i] ? 100 : 0); if (v > best) { best = v; next = i; } }
    i = next; next = (next + 1) % N; return i;
  }
  function piece(kind, x, y, z, vx, vy, vz, hx, hy, hz, hue, wall) {
    const i = slot(), a = i * 3, q = i * 4;
    P[a] = x; P[a + 1] = y; P[a + 2] = z; V[a] = vx; V[a + 1] = vy; V[a + 2] = vz; HALF[a] = hx; HALF[a + 1] = hy; HALF[a + 2] = hz;
    let l = 0; for (let k = 0; k < 4; k++) { Q[q + k] = rand() - .5; l += Q[q + k] ** 2; } l = sqrt(l) || 1; for (let k = 0; k < 4; k++) Q[q + k] /= l;
    const spin = min(40, .16 / max(hx, hz)); for (let k = 0; k < 3; k++) W[a + k] = (rand() - .5) * 2 * spin;
    KIND[i] = kind; TAPER[i] = kind === GLASS ? rand() * .4 : kind === DIRT ? 0 : rand() * .95; HUE[i] = hue; AGE[i] = 0; LIES[i] = 0; WALL[i] = wall; moving++;
  }

  // ---------- one step of whatever still moves
  function turn(q, x, y, z, h) { // by the spin x y z for h seconds
    const a = Q[q], b = Q[q + 1], c = Q[q + 2], w = Q[q + 3], k = h / 2, e = a + k * (x * w + y * c - z * b), f = b + k * (y * w + z * a - x * c), g = c + k * (z * w + x * b - y * a), d = w - k * (x * a + y * b + z * c), l = 1 / hypot(e, f, g, d);
    Q[q] = e * l; Q[q + 1] = f * l; Q[q + 2] = g * l; Q[q + 3] = d * l;
  }
  const slope = [0, 1, 0];
  function under(ground, x, z) { const e = .15, a = ground(x - e, z) - ground(x + e, z), b = ground(x, z - e) - ground(x, z + e), l = hypot(a, 2 * e, b); if (abs(a) + abs(b) > .12) { slope[0] = slope[2] = 0; slope[1] = 1; } else { slope[0] = a / l; slope[1] = 2 * e / l; slope[2] = b / l; } }
  function fly(dt, ground) {
    moving = 0;
    for (let i = 0; i < count; i++) {
      AGE[i] += dt; if (LIES[i]) continue;
      const a = i * 3, q = i * 4, kind = KIND[i], hy = HALF[a + 1]; moving++; changed = true;
      const steps = Math.ceil(dt / .017), h = dt / steps;
      for (let s = 0; s < steps && !LIES[i]; s++) {
        const air = exp(-h * AIR[kind]); V[a] *= air; V[a + 1] = (V[a + 1] - 9.81 * h) * air; V[a + 2] *= air;
        P[a] += V[a] * h; P[a + 1] += V[a + 1] * h; P[a + 2] += V[a + 2] * h;
        if (WALL[i] >= 0) { const w = walls[WALL[i]], e = (P[a] - w.x) * w.nx + (P[a + 2] - w.z) * w.nz - .02; if (e < 0 && e > -1.5) { P[a] -= w.nx * e; P[a + 2] -= w.nz * e; const v = V[a] * w.nx + V[a + 2] * w.nz; if (v < 0) { const k = v * (1 + BOUNCE[kind]); V[a] -= w.nx * k; V[a + 2] -= w.nz * k; } } }
        // the axis across its thinnest side: that one ends up standing on the road
        const x = Q[q], y = Q[q + 1], z = Q[q + 2], w = Q[q + 3], ax = 2 * (x * y - w * z), ay = 1 - 2 * (x * x + z * z), az = 2 * (y * z + w * x), flat = abs(ay), wide = max(HALF[a], HALF[a + 2]), tall = flat * hy + sqrt(max(0, 1 - flat * flat)) * wide * .8, g = ground(P[a], P[a + 2]);
        if (P[a + 1] > g + tall) { turn(q, W[a], W[a + 1], W[a + 2], h); continue; }
        P[a + 1] = g + tall; const fall = V[a + 1], hit = max(0, -fall), along = hypot(V[a], V[a + 2]);
        if (hit > .5) { V[a + 1] = hit * BOUNCE[kind] * between(.6, 1.2); const k = max(0, 1 - RUB[kind] * hit * (1 + BOUNCE[kind]) / max(along, .01)); V[a] *= k; V[a + 2] *= k; for (let k = 0; k < 3; k++) W[a + k] = (rand() - .5) * min(60, (hit + along) * .5 / wide); turn(q, W[a], W[a + 1], W[a + 2], h); continue; }
        const calm = exp(-14 * h); for (let k = 0; k < 3; k++) W[a + k] *= calm; // the road takes its spin
        V[a + 1] = 0; const slow = max(0, along - RUB[kind] * 9.81 * h) / max(along, 1e-4); V[a] *= slow; V[a + 2] *= slow;
        // it rolls over its edges while it is fast, then tips on to its flat side
        under(ground, P[a], P[a + 2]); const up = ay < 0 ? -1 : 1, tx = up * (ay * slope[2] - az * slope[1]), ty = up * (az * slope[0] - ax * slope[2]), tz = up * (ax * slope[1] - ay * slope[0]), roll = min(30, along * .55 / wide) * (kind === FLAKE ? .2 : 1), pull = 14;
        turn(q, tx * pull + V[a + 2] / max(along, .01) * roll * (along > .8 ? 1 : 0), ty * pull + W[a + 1] * .3, tz * pull - V[a] / max(along, .01) * roll * (along > .8 ? 1 : 0), h);
        if (along < .06 && flat > .985 || AGE[i] > 12) { LIES[i] = 1; P[a + 1] = g + hy * .92; V[a] = V[a + 1] = V[a + 2] = 0; }
      }
    }
  }
  // wheels scatter what they run over
  function swept(car, ground) {
    const v = hypot(car.v[0], car.v[2]); if (v < 1.5 || !count) return;
    for (const w of car.wheels) {
      if (!w.on) continue; const O = car.turn(w.x, 0, w.z, spot), x = car.p[0] + O[0], z = car.p[2] + O[2];
      for (let i = 0; i < count; i++) {
        if (!LIES[i]) continue; const a = i * 3, dx = P[a] - x, dz = P[a + 2] - z; if (dx * dx + dz * dz > .045) continue;
        LIES[i] = 0; AGE[i] = 1; const f = rand() * .35; V[a] = car.v[0] * f + (rand() - .5) * v * .12; V[a + 1] = min(2.2, v * .10 * rand()); V[a + 2] = car.v[2] * f + (rand() - .5) * v * .12; for (let k = 0; k < 3; k++) W[a + k] = (rand() - .5) * 50;
      }
    }
  }
  const spot = [0, 0, 0];

  // ---------- drawing
  const VS = () => `
    ${Sky.glsl.HAZEFN} ${Sky.glsl.MAP.replace(/texture2DLod/g, 'textureLod')}
    attribute vec3 aPosition; attribute vec3 aNormal; attribute vec4 aA; attribute vec4 aB; attribute vec4 aC;
    uniform mat4 matrix_viewProjection; uniform vec3 view_position; uniform vec3 sky_sunRGB;
    varying vec3 vLight; varying vec3 vSun; varying vec3 vN; varying vec3 vV; flat varying vec4 vK;
    vec3 paint(float k) { float r = floor(k / 1024.0), g = floor(k / 32.0) - r * 32.0; vec3 c = vec3(r, g, k - floor(k / 32.0) * 32.0) / 31.0; return c * c; } // a colour in fifteen bits
    vec3 turned(vec3 v) { return v + 2.0 * cross(aB.xyz, cross(aB.xyz, v) + aB.w * v); }
    void main(void) {
      float kind = floor(aA.w / 32768.0), d = length(aA.xyz - view_position), big = max(aC.x, aC.z), show = smoothstep(260.0, 170.0, d / big * 0.02); // too small to be seen: it draws in instead of glittering
      vec3 q = aPosition; q.x *= 1.0 - aC.w * (0.5 + 0.5 * q.z); // some come to a point
      vec3 P = aA.xyz + turned(q * aC.xyz) * show; vN = turned(normalize(aNormal / aC.xyz)); vV = view_position - P;
      vK = vec4(paint(aA.w - kind * 32768.0), kind); vSun = sky_sunRGB * skyFarSun(aA.xyz + vec3(0.0, 0.1, 0.0), vec3(0.0));
      vLight = cityLight(aA.xyz + vec3(0.0, 0.05, 0.0), vec3(0.0, 1.0, 0.0)) * (0.62 + 0.38 * vN.y);
      gl_Position = matrix_viewProjection * vec4(P, 1.0);
    }`;
  const FS = `
    #include "gammaPS"
    #include "tonemappingPS"
    uniform vec3 sky_L; varying vec3 vLight; varying vec3 vSun; varying vec3 vN; varying vec3 vV; flat varying vec4 vK;
    void main(void) {
      vec3 n = normalize(vN), v = normalize(vV), h = normalize(v + sky_L); float glass = step(vK.w, 1.5), plastic = step(2.5, vK.w) * step(vK.w, 3.5), nl = max(dot(n, sky_L), 0.0), nv = max(dot(n, v), 0.0), rim = pow(1.0 - nv, 4.0);
      vec3 c = vK.rgb * (vSun * (nl * 0.90 + glass * 0.30 * max(dot(-n, sky_L), 0.0)) + vLight); // light goes through glass and comes out on the other side
      float s = pow(max(dot(n, h), 0.0), glass > 0.5 ? 90.0 : 24.0); c += vSun * s * (glass * 7.0 + plastic * 0.5 + 0.06) * step(0.001, nl) + vLight * rim * (glass * 0.9 + plastic * 0.30);
      float a = mix(1.0, clamp((vK.w < 0.5 ? 0.80 : 0.56) + 0.55 * rim + s * 2.0, 0.0, 1.0), glass); // glass lets the road through, but not its glints
      gl_FragColor = vec4(gammaCorrectOutput(toneMap(c)) * a, a);
    }`;
  // a lump with twelve faces: a box whose corners have been knocked about, so that every piece shows another outline from every side
  function lump() {
    const C = [], pos = [], nor = [], F = [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]];
    const K = [[.72, .95], [1, .62], [.86, 1.02], [.66, .74], [1.04, .8], [.6, 1], [.92, .7], [.8, .9]];
    for (let i = 0; i < 8; i++) C.push([(i & 1 ? 1 : -1) * K[i][0], (i & 2 ? 1 : -1) * (.86 + .14 * (i % 3) / 2), (i & 4 ? 1 : -1) * K[i][1]]);
    for (const f of F) for (const t of [[0, 1, 2], [0, 2, 3]]) {
      const [a, b, c] = t.map(k => C[f[k]]), u = [0, 1, 2].map(k => b[k] - a[k]), v = [0, 1, 2].map(k => c[k] - a[k]);
      let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const l = hypot(...n), out = n[0] * a[0] + n[1] * a[1] + n[2] * a[2] > 0 ? 1 : -1; n = n.map(q => q / l * out);
      for (const p of out > 0 ? [a, b, c] : [a, c, b]) { pos.push(...p); nor.push(...n); }
    }
    return [pos, nor];
  }
  let mi = null, vb = null, app = null;
  Debris.init = (a, keep) => {
    app = a; const dev = app.graphicsDevice, [pos, nor] = lump(), mesh = new pc.Mesh(dev); mesh.setPositions(pos); mesh.setNormals(nor); mesh.update();
    const m = new pc.ShaderMaterial({ uniqueName: 'debris' + (keep || ''), attributes: { aPosition: pc.SEMANTIC_POSITION, aNormal: pc.SEMANTIC_NORMAL, aA: pc.SEMANTIC_ATTR11, aB: pc.SEMANTIC_ATTR12, aC: pc.SEMANTIC_ATTR14 }, vertexGLSL: VS(), fragmentGLSL: FS });
    m.blendType = pc.BLEND_PREMULTIPLIED; m.depthWrite = true; m.update(); Debris.mat = m;
    vb = new pc.VertexBuffer(dev, new pc.VertexFormat(dev, [pc.SEMANTIC_ATTR11, pc.SEMANTIC_ATTR12, pc.SEMANTIC_ATTR14].map(semantic => ({ semantic, components: 4, type: pc.TYPE_FLOAT32 }))), N, { usage: pc.BUFFER_DYNAMIC, data });
    mi = new pc.MeshInstance(mesh, m); mi.setInstancing(vb); mi.instancingCount = 0; mi.visible = false; mi.cull = false;
    const e = new pc.Entity('debris'); e.addComponent('render', { meshInstances: [mi], castShadows: false, receiveShadows: false }); app.root.addChild(e); Debris.mi = mi;
  };
  function draw() {
    changed = false;
    for (let i = 0; i < count; i++) { const o = i * 12, a = i * 3, q = i * 4; data[o] = P[a]; data[o + 1] = P[a + 1]; data[o + 2] = P[a + 2]; data[o + 3] = KIND[i] * 32768 + HUE[i]; data[o + 4] = Q[q]; data[o + 5] = Q[q + 1]; data[o + 6] = Q[q + 2]; data[o + 7] = Q[q + 3]; data[o + 8] = HALF[a]; data[o + 9] = HALF[a + 1]; data[o + 10] = HALF[a + 2]; data[o + 11] = TAPER[i]; }
    if (!mi) return; mi.instancingCount = count; mi.visible = count > 0; vb.unlock(0, count * 48);
  }

  // ---------- what happened, and what it throws about
  const at = [0, 0, 0], go = [0, 0], where = (D, x, y, z) => { const A = D.at, c = cos(A.yaw), s = sin(A.yaw); at[0] = A.x + x * c + z * s; at[1] = (A.y || 0) + y; at[2] = A.z - x * s + z * c; return at; }; // from the car's frame into the world
  const aim = (D, x, z) => { const c = cos(D.at.yaw), s = sin(D.at.yaw); go[0] = x * c + z * s; go[1] = -x * s + z * c; return go; };
  // the paint of a wreck: its owner is looked for once
  let mine_ = null; const tint = D => {
    const o = debt(D); if (o.paint !== undefined) return o.paint; let t = mine_ && mine_.D === D ? mine_.tint : null;
    if (!t && typeof Sim !== 'undefined') for (const L of [Sim.cars, Sim.standing]) if (L) for (const s of L) if (s.dmg === D) t = s.tint;
    return o.paint = t ? pack(t[0], t[1], t[2]) : COLOUR.silver;
  };
  const broken = new Map(); // wrecks that leak, steam or drag something: D -> what is still owed

  // n pieces from round about one place of the car, thrown out along dx dz (car's frame) with up to `out` m/s on top of the car's own speed
  function shower(D, n, kind, x, y, z, wide, high, dx, dz, out, size, hue, wall, own = 1) {
    const A = D.at, d = aim(D, dx, dz), ex = d[0], ez = d[1];
    for (let i = 0; i < n; i++) {
      const u = (rand() - .5) * wide, p = where(D, x + dz * u, y + (rand() - .5) * high, z - dx * u), f = out * (.15 + rand() * rand()), side = (rand() - .5) * out * .8, keep = own * between(.75, 1.05), S = size(), h = hue.call ? hue() : hue;
      piece(kind, p[0], p[1], p[2], (A.vx || 0) * keep + ex * f - ez * side, rand() * (.5 + out * .30), (A.vz || 0) * keep + ez * f + ex * side, S[0], S[1], S[2], h, wall);
    }
  }
  const crumb = () => { const r = between(.0028, .0062); return [r, r * between(.55, .9), r * between(.7, 1.3)]; }, dust = () => { const r = between(.0012, .0028); return [r, r * .5, r * between(.6, 1.6)]; };
  const shard = () => { const r = between(.012, .034) * (rand() < .3 ? 1.7 : 1); return [r, .0016, r * between(.45, 1.1)]; }, flake = () => { const r = between(.004, .012) * (rand() < .2 ? 1.8 : 1); return [r, .0005, r * between(.5, 1.2)]; };
  const splinter = () => { const r = rand() < .35 ? between(.05, .15) : between(.012, .05); return [r, .0018, min(.045, r * between(.15, .5))]; }, clod = () => { const r = between(.0025, .011) * (rand() < .15 ? 2 : 1); return [r, r * between(.4, .8), r * between(.6, 1.1)]; };
  const mud = () => rand() < .6 ? COLOUR.mud : COLOUR.dust;

  function crunch(D, e) {
    if (e.what === 'part' || !D.at.set) return;
    const s = D.shape, kJ = e.energy / 1000, l = hypot(e.nx, e.nz) || 1, ox = -e.nx / l, oz = -e.nz / l, end = abs(oz) > .6; let wall = -1; // ox oz: out of the car, towards what it met
    if (/^(wall|glass|train|rail|truck)$/.test(e.what)) { const w = walls[wall = wallAt++ % 4], p = where(D, e.x, 0, e.z), x = p[0], z = p[2], n = aim(D, e.nx, e.nz); w.x = x + n[0] * .02; w.z = z + n[1] * .02; w.nx = n[0]; w.nz = n[1]; }
    // dry dirt out of arches and sills: straight down where they met
    const much = Math.round(95 * ramp(sqrt(kJ), 1.2, 11) ** 1.5); if (much) shower(D, much, DIRT, clamp(e.x, -s.w, s.w), .22, clamp(e.z, -s.l, s.l), end ? 1.5 : 1.1, .16, ox, oz, .5 + sqrt(kJ) * .10, clod, mud, wall, .5);
    // paint springs off along the folds, a flake or two at a touch
    const own = tint(D), chips = Math.round(1 + 44 * ramp(sqrt(kJ), 1.8, 11)); if (kJ > .7) shower(D, chips, FLAKE, e.x, e.y + .1, e.z, .5 + .8 * ramp(kJ, 5, 80), .25, ox, oz, .8 + sqrt(kJ) * .16, flake, () => rand() < .16 ? COLOUR.primer : own, wall);
    if (end && kJ > 9) shower(D, Math.round(5 + 27 * ramp(kJ, 9, 90)), PLASTIC, e.x, .40, e.z, 1.2, .22, ox, oz, 1 + sqrt(kJ) * .20, splinter, () => rand() < .75 ? COLOUR.black : own, wall);
  }
  function glass(D, e) {
    if (!D.at.set) return; const s = D.shape;
    if (e.pane === 0) return void shower(D, Math.round(6 + 14 * e.much), GLASS, e.x, e.y, e.z, .5, .1, 0, -1, .9, dust, COLOUR.clear, -1);
    if (e.pane === 1) return void shower(D, 240, GLASS, 0, s.deck + .04, s.l * 1.03, s.w * 1.4, .10, 0, 1, 1.6, crumb, COLOUR.clear, -1); // what does not fall on the seats slides down the lid and off its end
    const k = e.pane === 2 ? -1 : 1; shower(D, 260, GLASS, k * s.w * 1.02, s.roof * .78, .05, 1.0, .30, k, 0, 1.2, crumb, COLOUR.clear, -1); // straight below the window
  }
  const LAMP = /^lamp/, PARTS = () => Damage.PARTS;
  function drop(D, e) {
    const n = PARTS()[e.part] || ''; if (!D.at.set) return;
    if (LAMP.test(n)) { const front = n[4] === 'F', out = front ? -1 : 1; 
      shower(D, 20, SHARD, e.x, e.y, e.z + out * .05, .35, .12, 0, out, 1.6, shard, front ? COLOUR.clear : () => rand() < .7 ? COLOUR.tail : rand() < .5 ? COLOUR.amber : COLOUR.clear, -1);
      shower(D, 7, PLASTIC, e.x, e.y, e.z + out * .05, .25, .10, 0, out, 1.2, splinter, () => rand() < .5 ? COLOUR.silver : COLOUR.black, -1); // the mirror behind the lens, and the housing
    }
    if (/^mirror/.test(n)) shower(D, 6, SHARD, e.x, e.y, e.z, .15, .10, e.x < 0 ? -1 : 1, 0, .8, shard, COLOUR.silver, -1);
  }
  function burst(D, e) { // a tyre lets go: a breath of dust from the road, bits of rubber; run flat it loses strip after strip
    if (!D.at.set) return; const strip = e.much < .2, out = e.x < 0 ? -1 : 1, p = where(D, e.x, .06, e.z), A = D.at;
    shower(D, strip ? 1 : 5, RUBBER, e.x, .10, e.z, .1, .1, out, .3, strip ? 1.5 : 3, () => { const r = strip ? between(.02, .07) : between(.006, .016); return [r, .004, r * between(.25, .6)]; }, COLOUR.rubber, -1, .5);
    if (!strip && window.Smoke && Smoke.dirt) for (let i = 0; i < 7; i++) Smoke.dirt(p[0], p[1], p[2], (A.vx || 0) * .3 + (rand() - .5) * 2.4, .2 + rand() * .6, (A.vz || 0) * .3 + (rand() - .5) * 2.4);
  }
  // steel on asphalt: low, backwards against the car, and out to the sides. n: how many just now
  function sparks(D, x, z, n) {
    const A = D.at, p = where(D, x, .025, z);
    for (; n > 0; n--) { const k = between(.15, .85); Smoke.spark(p[0], p[1], p[2], A.vx * k + (rand() - .5) * 3, .3 + rand() * rand() * 3, A.vz * k + (rand() - .5) * 3, p[1] - .02); }
  }
  // what touches the road all the time, read off the state of the wreck: a bare rim, an exhaust that hangs, the end of a bumper. Metal throws sparks and leaves a bright line, plastic a dull one
  function rubs(dt, D, o) {
    const s = D.shape, v = hypot(D.at.vx || 0, D.at.vz || 0), P = Damage.P; if (v < .6) return;
    const line = (k, x, z, half, much) => { const L = o.lines.get(k) || o.lines.set(k, Smoke.pen()).get(k), p = where(D, x, 0, z); if (hypot(p[0] - L.x, p[2] - L.z) > .30 || !L.on) Smoke.line(L, p[0], p[2], half, 3, much, 3); };
    let steel = 0, sx = 0, sz = 0;
    for (let i = 0; i < 4; i++) if (D.wheel[i].shred >= 1) { const x = (i & 1 ? 1 : -1) * s.w * .86, z = i < 2 ? s.fa : s.ra; line(i, x, z, .032, .42); steel++; if (rand() * steel < 1) { sx = x; sz = z; } }
    if (D.part[P.exhaust] === 2) { line(10, .3, s.l, .012, .6); steel++; if (rand() * steel < 1) { sx = .3; sz = s.l; } }
    for (const [k, i, z] of [[11, P.bumperF, -s.l], [12, P.bumperR, s.l]]) if (D.part[i] === 2) line(k, s.w * .8 * (D.lean[i] || .5), z, .045, .34);
    if (steel && v > 2.5 && (o.sparks += dt * min(260, v * 20) * steel) > 1) { const n = floor(o.sparks); o.sparks -= n; sparks(D, sx, sz, min(n, 8)); }
  }
  function splash(D, e) { // the first gush, before it runs quietly
    if (!D.at.set || !window.Smoke || !Smoke.blot || !(D.leak.water > 0)) return; const s = D.shape, L = D.leak, back = L.z > 0 ? 1 : -1, much = min(1, L.water * 33);
    for (let i = Math.round(8 + 16 * much); i > 0; i--) { const f = rand() * rand(), p = where(D, L.x + (rand() - .5) * 1.2, 0, back * s.l * (.85 + .5 * f)); Smoke.blot(p[0], p[2], between(.03, .15) * (1.1 - f), 5, between(.7, .97)); }
  }
  function debt(D) { let o = broken.get(D); if (!o) broken.set(D, o = { lines: new Map(), sparks: 0, steam: 0, smoke: 0, pool: [null, null], trail: [0, 0], paint: undefined }); return o; }
  const DO = { crunch, glass, drop, burst, steam: splash };
  Debris.tell = (kind, D, e) => {
    if (D && e.what !== 'part') { debt(D); if (D.at.set && hypot(D.at.x - eye_.x, D.at.z - eye_.z) < 90 && DO[kind]) DO[kind](D, e); }
    if (Debris.hear) { if (e.what === 'part') Debris.hear(kind, D, e, e.x, e.z); else if (D.at.set) { const p = where(D, e.x, e.y, e.z); Debris.hear(kind, D, e, p[0], p[2]); } }
  };

  // ---------- what goes on afterwards: water and oil run out, steam and smoke rise
  function leaks(dt, D, o) {
    const s = D.shape, E = D.engine, L = D.leak, A = D.at, v = hypot(A.vx || 0, A.vz || 0), rear = s.engine > 0;
    for (let k = 0; k < 2; k++) {
      const rate = k ? L.oil : L.water, left = k ? E.oil : E.water; if (!(rate > 0) || left <= .02) { o.pool[k] = null; continue; }
      const p = where(D, k ? .15 : L.x * .9, 0, k ? (rear ? s.l * .72 : -s.l * .72) : L.z * .94), flow = min(1, rate * 33);
      if (v > .8) { // drops along the way, closer together the slower it goes
        o.pool[k] = null; o.trail[k] += dt * (5 + 12 * flow); if (o.trail[k] < 1) continue; o.trail[k] = 0;
        Smoke.blot(p[0] + (rand() - .5) * .12, p[2] + (rand() - .5) * .12, between(.013, .036) * (k ? .8 : 1.2) * (1 + flow), k ? 6 : 5, between(.55, .95));
      } else { // it stands: a pool that spreads, slower and slower
        let q = o.pool[k];
        if (!q) { q = o.pool[k] = { x: p[0], z: p[2], area: .004, slot: null, wait: 0 }; for (let i = 0; i < 5; i++) Smoke.blot(q.x + (rand() - .5) * .9, q.z + (rand() - .5) * .9, between(.012, .035), k ? 6 : 5, between(.7, .95)); }
        q.area += dt * flow * (k ? .010 : .045); if ((q.wait -= dt) > 0) continue; q.wait = .12; const r = sqrt(q.area / 3.14) * 1.35; q.slot = Smoke.blot(q.x, q.z, r, k ? 6 : 5, .95, q.slot);
      }
    }
    // steam where the water comes out on hot metal: white, from the corner that was struck, and gone when the water is gone
    const steam = (E.steam || 0) * ramp(E.water, .02, .5); o.steaming = steam;
    if (steam > 0 && (o.steam += dt * (7 + 11 * steam) * Smoke.level) > 1) {
      o.steam %= 1; const f = L.x ? L.x : (rand() - .5) * 1.3 * s.w, p = where(D, f + (rand() - .5) * .25, between(.32, .5), L.z * between(.90, 1.0));
      Smoke.vapour(p[0], p[1], p[2], (A.vx || 0) * .85, between(.35, .9), (A.vz || 0) * .85, steam * between(.6, 1.2));
    }
    // a boiled engine, or one that runs without oil: thin grey smoke out of the lid over it
    const hot = E.smoke || 0;
    if (hot > .03 && (o.smoke += dt * (3 + 10 * hot) * Smoke.level) > 1) { o.smoke %= 1; const p = where(D, (rand() - .5) * s.w, rear ? s.deck : s.hood + .1, (rear ? 1 : -1) * s.l * between(.62, .85)); Smoke.vapour(p[0], p[1], p[2], (A.vx || 0) * .75, between(.4, .9), (A.vz || 0) * .75, hot * between(.7, 1.3), 1); }
  }

  let whole = 0;
  Debris.step = (dt, car, body, eye) => {
    if (!dt) return; mine_ = car; eye_.x = eye.x; eye_.z = eye.z; if (window.Damage && Damage.on !== Debris.tell) Damage.on = Debris.tell; if (car.D && car.D.whole && broken.has(car.D)) broken.delete(car.D); // mended
    const ground = car.w.ground; if (moving) fly(dt, ground); if (count > moving) swept(car, ground);
    let mine = 0; for (const [D, o] of broken) { if (D.whole || !D.at.set || hypot(D.at.x - eye.x, D.at.z - eye.z) > 160) { broken.delete(D); continue; } if (window.Smoke && Smoke.blot) { leaks(dt, D, o); rubs(dt, D, o); } if (D === car.D) mine = o.steaming; }
    if (window.Smoke) Smoke.boil = mine; // the hiss, for the sound
    if (changed || count !== whole) { whole = count; draw(); }
  };
  Debris.clear = () => broken.clear();
  Debris.state = () => ({ count, moving, broken: broken.size, P, KIND, LIES, HALF, Q, V }); // for tests
}
if (typeof module !== 'undefined' && module.exports) module.exports = Debris;
