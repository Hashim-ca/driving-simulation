// Smoke: what the tyres give off in a slide, and the vapour from tail pipes on a cool December afternoon. All of it in one draw; the rubber left on the road is another.
//   Smoke.init(app)                       once, before the shaders are warmed up
//   Smoke.step(dt, car, body, eye, cars)  car = the player's Car, body = its entity (its frame: ground at y 0, -z ahead), cars = Sim.cars
//   For debris.js, all in the world's metres, all in the same draws:
//   Smoke.spark(x, y, z, vx, vy, vz, g)   one spark; g = height of the road there
//   Smoke.vapour(x, y, z, vx, vy, vz, much, grey)   one puff of steam, or of thin grey smoke
//   Smoke.dirt(x, y, z, vx, vy, vz)       one puff of road dust
//   Smoke.line(pen, x, z, half, kind, strength, far)   a line on the road drawn on from where the pen was; pen = Smoke.pen(). kind 1 water, 2 oil, 3 a pale scratch
//   Smoke.splash(x, z, dx, dz, size, strength)        water thrown out from x z towards dx dz (length 1)
//   Smoke.wall(x0, z0, x1, z1, y, nx, nz, half, colour, kind, strength, s)   paint left on something upright, y over the sea, n its normal, s metres along the scrape. kind 11 scraped along, 12 struck
//   Smoke.keep(place, x, z, r)     what lies within r of x z moves out of the row into one of the PLACES that stay; Smoke.drop(place) wipes it
//   Smoke.blot(x, z, radius, kind, strength, slot)     a drop or a pool: kind 5 water, 6 oil. Gives its place in the row; hand it in again to let the pool grow
//   Smoke.boil                            0..1, set by debris.js: how much steam comes from the player's car, for the hiss
//   Smoke.level                           1, or less on a phone that has trouble (main.js): fewer and larger puffs, never more pixels
//
// Physics (figures and sources: data/out_smoke.md). A tyre that slides turns power into heat, friction force times sliding speed: 30 to 120 kW a wheel (car.js: w.work). Half of
// it goes into the tread. The skin of the tread warms up over seconds; in the contact patch it is hotter still, the more so the more power is lost there. Above some 170 degrees
// the oils in the rubber boil off and condense in the air behind the tyre: that is the smoke. So a flick leaves a haze, a long slide a cloud, a clean start or ABS nothing.
// The smoke leaves the back of the contact patch with the tread, which throws it rearwards when the wheel spins, and some goes round with the tyre and rolls out of the arch. It is
// slowed by the air it mixes with, drawn into the car's wake, stirred by eddies (a flow without sources, so nothing bunches up), lifted by its heat and carried by the wind.
// It widens with the square root of time and keeps its mass, so it thins as it grows. It cannot pass through the road or the car.
// Exhaust. What can be seen is water. Mixed into air of 14 degrees it only condenses while the pipes are cold (below some 75 degrees at the end), so there is a wisp in the first
// minute and then nothing; a lift at high revs now and then burns a little fuel in the pipe.
// Light. A puff is one of four small clouds, each lit beforehand from six sides (scripts/smoke/bake.py). The sun and the sky are put together from those for the way the puff
// is turned. Puffs shade each other, the car shades them, and so do the houses. How much shows in a pixel follows from the smoke that its line of sight really crosses
// before it meets the road or the car: no hard edges there, and no copy of the depth picture is needed.
const Smoke = {}; window.Smoke = Smoke;
{
  const N = 288, F = 22, p = new Float32Array(N * F), X = 0, Y = 1, Z = 2, VX = 3, VY = 4, VZ = 5, AGE = 6, LIFE = 7, R = 8, M = 9, HEAT = 10, TURN = 11, SPIN = 12, LOOK = 13, SUN = 14, SKY = 15, GY = 16, RED = 17, SPREAD = 18, KIND = 19, DIST = 20, SEEN = 21;
  const order = new Uint16Array(N), SH = 40, BITS = 140, data = new Float32Array((N + SH + BITS) * 12), WIND = [.55, 0, .34], BIG = /^(boxtruck|stepvan|garbage|bus|coach)$/;
  const OUTLETS = { at: [[-.338, .388, 2.222], [.338, .388, 2.222]], dir: [0, .02, 1], r: .084 }; // the tail pipes in the car's frame, unless main.js says otherwise (Smoke.outlets)
  let nb = 0, steam = 0, ahead = 0, big = .36, app, mi, vb, n = 0, rnd = 7, clock = 0, turn = 0, full = 0, owe = 0, was = 0, jet = 0, shift; const rand = () => (rnd = rnd * 16807 % 2147483647) / 2147483647, clamp = (v, a, b) => v < a ? a : v > b ? b : v, step = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
  Smoke.level = 1; Smoke.surf = [35, 35, 35, 35]; Smoke.pipe = 30; Smoke.clear = () => { n = nb = 0; steam = 0; told.fill(0); Smoke.surf.fill(35); }; const due = [0, 0, 0, 0], at0 = new Float32Array(12), W = new Float32Array(3), H = new Float32Array(3), inv = new Float32Array(16), eyeC = new Float32Array(3);

  // ---------- one more puff. When all places are taken the oldest goes, which by then can hardly be seen
  function puff(x, y, z, vx, vy, vz, life, r, m, heat, spread, kind) {
    let i = n; if (n < N) n++; else { let a = -1; for (let k = 0; k < N; k++) { const q = p[k * F + AGE] / p[k * F + LIFE]; if (q > a) { a = q; i = k; } } }
    const o = i * F; p[o] = x; p[o + 1] = y; p[o + 2] = z; p[o + VX] = vx; p[o + VY] = vy; p[o + VZ] = vz; p[o + AGE] = 0; p[o + LIFE] = life; p[o + R] = r; p[o + M] = m; p[o + HEAT] = heat; p[o + TURN] = rand() * 6.283; p[o + SPIN] = (rand() - .5) * 1.6; p[o + LOOK] = Math.floor(rand() * 8); p[o + SUN] = -1; p[o + SKY] = 1; p[o + GY] = y; p[o + RED] = 0; p[o + SPREAD] = spread; p[o + KIND] = kind; p[o + SEEN] = 0; return o;
  }

  // ---------- drawing: eight-cornered plates that face the eye, one instance per puff
  const VS = () => `
    ${Sky.glsl.HAZEFN} ${Sky.glsl.MAP.replace(/texture2DLod/g, "textureLod")}
    attribute vec3 aPosition; attribute vec4 aA; attribute vec4 aB; attribute vec4 aC;
    uniform mat4 matrix_viewProjection; uniform vec3 view_position; uniform vec3 sky_sunRGB; uniform mat4 sm_car;
    varying vec3 vRay; varying vec3 vRayC; varying vec2 vU; varying float vSun; flat varying vec4 vP; flat varying vec3 vL; flat varying vec3 vT; flat varying vec4 vK; flat varying vec3 vAmT; flat varying vec3 vAmS; flat varying vec4 vFog; flat varying vec4 vRed; flat varying float vSoft;
    vec3 paint(float k) { k = floor(k); float r = floor(k / 1024.0), g = floor(k / 32.0) - r * 32.0; vec3 c = vec3(r, g, k - floor(k / 32.0) * 32.0) / 31.0; return c * c; } // a colour in fifteen bits
    void main(void) {
      if (aB.y < -1.5) { // something small that flies: a spark drawn out by its speed (-2), a crumb, a splinter, a leaf (-3)
        vec3 L = aC.xyz, w = aA.xyz - view_position, P = aA.xyz + L * aPosition.y + normalize(cross(L, w)) * aA.w * aPosition.x; vU = aPosition.xy; vP = vec4(aA.w, aB.z, 0.0, aB.y); vSun = skyFarSun(aA.xyz, vec3(0.0)); vRay = vRayC = vT = vAmT = vAmS = vec3(0.0); vK = vFog = vRed = vec4(0.0); vSoft = 0.0;
        vL = aB.y < -2.5 ? paint(aC.w) * (sky_sunRGB * vSun * (0.12 + 0.55 * aB.x) + cityLight(aA.xyz, vec3(0.0, 1.0, 0.0)) * 0.75) + sky_sunRGB * vSun * aB.w : mix(vec3(1.5, 0.42, 0.07), vec3(3.2, 2.1, 0.95), aB.w) * (1.0 - 0.45 * vSun); // the eye has shut its iris in the sun
        gl_Position = matrix_viewProjection * vec4(P, 1.0); return;
      }
      if (aB.y < -0.5) { // the shadow of a puff on the road, drawn out by the low sun
        vec3 g = vec3(aA.x, aC.z, aA.z) - vec3(sky_L.x, 0.0, sky_L.z) / sky_L.y * (aA.y - aC.z); vec2 h = normalize(sky_L.xz); g.xz += (h * aPosition.x / sky_L.y + vec2(-h.y, h.x) * aPosition.y) * aA.w; vU = aPosition.xy; vP = vec4(aA.w, aB.z, 0.0, -1.0); vSun = skyFarSun(g + vec3(0.0, 0.2, 0.0), vec3(0.0)); vRay = vRayC = vL = vT = vAmT = vAmS = vec3(0.0); vK = vFog = vec4(0.0); vRed = vec4(0.0); vSoft = 0.0;
        gl_Position = matrix_viewProjection * vec4(g.x, g.y + 0.03, g.z, 1.0); gl_Position.z -= 0.0004 * gl_Position.w; return;
      }
      vec3 C = aA.xyz, w = view_position - C; float R = aA.w, d = length(w); w /= d; vec3 r = normalize(vec3(w.z, 0.0, -w.x)), u = cross(w, r); float c = cos(aB.x), s = sin(aB.x), sort = floor(aB.y / 16.0), look = floor(aB.y) - 16.0 * sort, f = look > 3.5 ? -1.0 : 1.0;
      vec3 ex = (r * c + u * s) * f, ey = u * c - r * s, P = C + (ex * aPosition.x + ey * aPosition.y) * R; vU = aPosition.xy * 0.88; vRay = P - view_position; vRayC = mat3(sm_car) * vRay;
      vP = vec4(R, aB.z, aC.z, look > 3.5 ? look - 4.0 : look); vRed = vec4(sort == 2.0 ? -1.0 : fract(aB.y), sort < 0.5 ? vec3(1.0) : sort < 2.5 ? vec3(0.50, 0.40, 0.27) : paint(sort - 3.0)); vSoft = sort > 2.5 ? 0.80 : 0.0; /* sort: 0 smoke, 1 dirt, 2 flame, from 3 on dust of that colour */ vL = vec3(dot(sky_L, ex), dot(sky_L, ey), dot(sky_L, w)); vT = vec3(ex.y, ey.y, w.y);
      vSun = skyFarSun(P + vec3(0.0, 0.15, 0.0), vec3(0.0)) * aC.x; float m = dot(sky_L, -w); vK = vec4(0.25 * (0.80 * 0.64 / pow(1.36 - 1.2 * m, 1.5) + 0.20 * 0.91 / pow(1.09 + 0.6 * m, 1.5)), aB.w, aC.w, d); // light scattered once: mostly onward, a little back
      vec3 o = vec3(C.x, max(C.y, aC.z + 0.3), C.z); vAmT = cityLight(o, vec3(0.0, 1.0, 0.0)) * aC.y; vAmS = cityLight(o, normalize(vec3(w.x, 0.001, w.z))) * mix(0.6, 1.0, aC.y); vFog = vec4(skyHaze(-w), exp(-d * sky_sun.w));
      // the plate lies in the front part of the puff and never below the road; only its depth moves, not its place in the picture
      gl_Position = matrix_viewProjection * vec4(P, 1.0); vec3 q = vRay * max(0.15, 1.0 - 0.45 * R / d); float y = view_position.y - aC.z - 0.02; if (y > 0.0 && q.y < -y) q *= y / -q.y; vec4 g = matrix_viewProjection * vec4(view_position + q, 1.0); gl_Position.z = g.z / g.w * gl_Position.w;
    }`;
  const FS = `
    #include "gammaPS"
    #include "tonemappingPS"
    uniform sampler2D sm_a; uniform sampler2D sm_b; uniform sampler2D gd_noise; uniform vec3 view_position; uniform vec3 sky_sunRGB; uniform vec3 sm_eye;
    varying vec3 vRay; varying vec3 vRayC; varying vec2 vU; varying float vSun; flat varying vec4 vP; flat varying vec3 vL; flat varying vec3 vT; flat varying vec4 vK; flat varying vec3 vAmT; flat varying vec3 vAmS; flat varying vec4 vFog; flat varying vec4 vRed; flat varying float vSoft;
    vec2 box(vec3 d, vec3 c, vec3 h) { vec3 m = 1.0 / d, a = m * (sm_eye - c), k = abs(m) * h, u = -a - k, v = -a + k; float t = max(max(u.x, u.y), u.z), o = min(min(v.x, v.y), v.z); return t > o || t < 0.0 ? vec2(1e4, 0.0) : vec2(t, o - t); } // where the ray meets it, and how long it stays inside
    void main(void) {
      if (vP.w < -1.5) { vec2 q = vU * vU; if (vP.w < -2.5) { float a = vP.y * (1.0 - smoothstep(0.75, 1.05, q.x + q.y)); gl_FragColor = vec4(gammaCorrectOutput(toneMap(vL)) * a, a); } else { float a = max(0.0, 1.0 - q.x) * smoothstep(-1.05, 0.7, vU.y) * (1.0 - smoothstep(0.8, 1.06, vU.y)); gl_FragColor = vec4(gammaCorrectOutput(toneMap(vL * (0.4 + 0.6 * a))) * (a * vP.y), 0.0); } return; }
      if (vP.w < -0.5) { float q = max(0.0, 1.0 - dot(vU, vU)), a = (1.0 - exp(-vP.y * q * q)) * 0.50 * vSun; if (a < 0.004) discard; gl_FragColor = vec4(vec3(0.010, 0.012, 0.018) * a, a); return; }
      if (vRed.x < -0.5) { float q = max(0.0, 1.0 - dot(vU, vU) * 1.29); gl_FragColor = vec4(gammaCorrectOutput(toneMap(mix(vec3(0.9, 0.35, 0.08), vec3(1.5, 1.3, 1.6), q) * q * q * vP.y)) , 0.0); return; }
      float R = vP.x * 1.136, l = length(vRay), young = vK.y; vec3 d = vRay / l;
      vec4 e = texture2D(gd_noise, vU * (0.10 + 0.10 * R) + vK.zz * vec2(1.0, 0.618)); vec2 q = vU + (e.rg - 0.5) * (0.34 - 0.22 * young); // eddies pull the picture about, more and more
      float rr = dot(q, q); if (rr > 0.98) discard; vec2 t = q * vec2(0.4844, 0.4844) * 0.5 + 0.25 + 0.5 * vec2(mod(vP.w, 2.0), floor(vP.w * 0.5)); vec4 A = texture2D(sm_a, t), B = texture2D(sm_b, t); // a: right, left, top, thickness; b: bottom, front, back, nearness
      float fine = texture2D(gd_noise, vU * (0.42 + 0.30 * R) + e.ba * 0.05 - vK.zz * vec2(0.7, 1.3)).b, D = max(0.0, A.a * (0.72 + 0.56 * fine) - (1.0 - young) * 0.30 * (1.0 - fine)); D = mix(D, (1.0 - rr) * (1.0 - rr) * (0.25 + 0.75 * A.a) * (0.7 + 0.6 * fine), vSoft); // dust has no billows with a rim, it only thins out
      // how much of the puff lies before the road and the car
      float h = R * sqrt(1.0 - rr) * 0.9, t0 = l - h * (0.55 + 0.45 * (B.a * 2.0 - 1.0)), t1 = l + h, far = min(d.y < -0.002 ? (vP.z - view_position.y) / d.y : 1e4, 1e4); vec3 dc = normalize(vRayC);
      vec2 b1 = box(dc, vec3(0.0, 0.45, 0.0), vec3(0.93, 0.31, 2.20)), b2 = box(dc, vec3(0.0, 0.93, 0.38), vec3(0.55, 0.22, 0.90)); float car = min(b1.x, b2.x) - 0.10, met = smoothstep(0.0, 0.45, max(b1.y, b2.y)); /* two boxes as large as the body; at their corners the smoke thins out instead of being cut */ float part = clamp((far - t0) / (t1 - t0), 0.0, 1.0); part = mix(part, mix(clamp((min(far, car) - t0) / (t1 - t0), 0.0, 1.0), part, smoothstep(0.3, 0.7, l - 0.45 * vP.x - car)), met); /* what is wholly behind the car, or seen through its windows, is left to the depth test */ part *= smoothstep(0.25, 1.4, t0);
      float tau = vP.y * D * part, a = 1.0 - exp(-tau); if (a < 0.004) discard;
      vec3 w = vL * vL, v = vT * vT; A.rgb *= A.rgb; B.rgb *= B.rgb; float sun = 1.56 * dot(w, vec3(vL.x > 0.0 ? A.r : A.g, vL.y > 0.0 ? A.b : B.r, vL.z > 0.0 ? B.g : B.b)), top = 1.56 * dot(v, vec3(vT.x > 0.0 ? A.r : A.g, vT.y > 0.0 ? A.b : B.r, vT.z > 0.0 ? B.g : B.b));
      float k = 1.0 - exp(-0.9 * vP.y * A.a); sun = mix(vK.x, sun * 0.80 + vK.x * 0.35 * (1.0 - a), k); // thin smoke scatters light once, thick smoke many times
      vec3 c = 0.90 * (sky_sunRGB * (vSun * sun) + (vAmT * mix(0.45, top, k) * 0.66 + vAmS * 0.42) * vec3(0.985, 1.0, 1.02)) * vRed.yzw + vRed.x * vec3(2.4, 0.16, 0.10);
      c = mix(vFog.rgb, c, vFog.a); gl_FragColor = vec4((gammaCorrectOutput(toneMap(c)) + (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0) * a, a);
    }`;
  Smoke.init = (a, keep) => {
    app = a; const dev = app.graphicsDevice; seenBack = dev.scope.resolve('cb_smoke'); back4 = new Float32Array(4); seenBack.setValue(back4); const tex = name => new pc.Texture(dev, { name, width: 256, height: 256, format: pc.PIXELFORMAT_RGBA8, mipmaps: true, minFilter: pc.FILTER_LINEAR_MIPMAP_LINEAR, magFilter: pc.FILTER_LINEAR, addressU: pc.ADDRESS_CLAMP_TO_EDGE, addressV: pc.ADDRESS_CLAMP_TO_EDGE }), A = tex('smoke a'), B = tex('smoke b');
    { const im = new Image(); im.onload = () => { const c = document.createElement('canvas'); c.width = 256; c.height = 768; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0); const s = g.getImageData(0, 0, 256, 768).data, L = 256 * 256 * 4, a = new Uint8Array(L), b = new Uint8Array(L); c.width = 0; for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) { const i = ((255 - y) * 256 + x) * 4, o = (y * 256 + x) * 4; a[o] = s[i]; a[o + 1] = s[i + 1]; a[o + 2] = s[i + 2]; a[o + 3] = s[i + 2 * L]; b[o] = s[i + L]; b[o + 1] = s[i + L + 1]; b[o + 2] = s[i + L + 2]; b[o + 3] = s[i + 2 * L + 1]; } for (const [t, d] of [[A, a], [B, b]]) { t.lock().set(d); t.unlock(); } Smoke.ready = true; }; im.src = Smoke.puffs; Smoke.puffs = null; }
    const m = new pc.ShaderMaterial({ uniqueName: 'smoke' + (keep || ''), attributes: { aPosition: pc.SEMANTIC_POSITION, aA: pc.SEMANTIC_ATTR11, aB: pc.SEMANTIC_ATTR12, aC: pc.SEMANTIC_ATTR14 }, vertexGLSL: VS(), fragmentGLSL: FS }); m.blendType = pc.BLEND_PREMULTIPLIED; m.depthWrite = false; m.cull = pc.CULLFACE_NONE; m.setParameter('sm_a', A); m.setParameter('sm_b', B); m.setParameter('gd_noise', Ground.tex.noise); m.update(); Smoke.mat = m;
    const mesh = new pc.Mesh(dev), V = [], I = []; for (let i = 0; i < 8; i++) { const a = (i + .5) * Math.PI / 4, k = .98 / Math.cos(Math.PI / 8); V.push(Math.cos(a) * k, Math.sin(a) * k, 0); if (i > 1) I.push(0, i - 1, i); } mesh.setPositions(V); mesh.setIndices(I); mesh.update();
    vb = new pc.VertexBuffer(dev, new pc.VertexFormat(dev, [pc.SEMANTIC_ATTR11, pc.SEMANTIC_ATTR12, pc.SEMANTIC_ATTR14].map(semantic => ({ semantic, components: 4, type: pc.TYPE_FLOAT32 }))), N + SH + BITS, { usage: pc.BUFFER_DYNAMIC, data }); mi = new pc.MeshInstance(mesh, m); mi.setInstancing(vb); mi.instancingCount = 0; mi.cull = false; mi.drawBucket = 100; /* after all other glass and glow */ m.setParameter('sm_car', inv); m.setParameter('sm_eye', eyeC);
    const e = new pc.Entity('smoke'); e.addComponent('render', { meshInstances: [mi], castShadows: false, receiveShadows: false }); app.root.addChild(e); Smoke.mi = mi; Smoke.ent = e; marks(keep || ''); for (let i = 0; i < N; i++) order[i] = i; if (!keep) houses(City.d);
  };

  // ---------- rubber on the road: one short piece of ribbon for each hand's breadth that a tyre slides, all in one draw. How dark it is follows from the energy lost on each
  // metre, how wide from the tyre and the angle it slides at. The dark lies on the road's stones like a thin coat, so it only takes light away: sun, shade and paint stay what they are.
  // When all pieces are used the oldest are taken again, and fade out before their turn comes.
  const Q = 1500, PLACES = 10, ROOM = 100, RUB = new Float32Array((Q + PLACES * ROOM) * 16), last4 = [0, 1, 2, 3].map(() => ({ on: false, x: 0, y: 0, z: 0, nx: 0, nz: 0, a: 0, w: 0, s: 0, q: -1 })); let rubV, rubMi, rubber, head = 0;
  const RVS = () => `
    ${Sky.glsl.HAZEFN} ${Sky.glsl.MAP.replace(/texture2DLod/g, 'textureLod')}
    uniform vec3 sky_sunRGB; uniform vec3 sky_L; flat varying vec3 vPale; flat varying vec3 vDye; // the light on fresh stone, for scratches; the colour of paint on a wall
    attribute vec3 aPosition; attribute vec4 aA; attribute vec4 aB; attribute vec4 aC; attribute vec4 aD; uniform mat4 matrix_viewProjection; uniform vec3 view_position; uniform float rb_head; varying vec4 vR; varying vec2 vG; varying vec3 vV; flat varying float vK; flat varying float vK0; // vK: 0 rubber, 1 water, 2 oil, 3 scratch, 5 and 6 pools, 9 a splash of water, 11 and 12 paint on a wall. vK0: another number for each piece. It is the whole part of a strength below zero
    void main(void) { bool b = aPosition.x > 0.5; vec4 e = b ? aB : aA; vec2 n = b ? aC.zw : aC.xy; float w = b ? aD.y : aD.x, age = gl_InstanceID >= ${Q} ? 0.0 : mod(rb_head - float(gl_InstanceID) - 1.0 + ${Q}.0, ${Q}.0) / ${Q}.0; vec3 P = vec3(e.x + n.x * aPosition.y * w * 1.12, e.y + 0.012, e.z + n.y * aPosition.y * w * 1.12), v = P - view_position; float d = length(v), much = b ? aD.w : aD.z; vV = v; vK = much < 0.0 ? floor(-aD.z) : 0.0; if (vK > 10.5) { P = e.xyz + vec3(aC.x * 0.012, aPosition.y * w * 1.12, aC.y * 0.012); v = P - view_position; d = length(v); vV = v; } if (much < 0.0) much = fract(-much); vK0 = fract(aA.x * 0.37 + aA.z * 0.61);
      vPale = vK > 2.5 && vK < 3.5 ? 0.62 * (sky_sunRGB * skyFarSun(e.xyz + vec3(0.0, 0.1, 0.0), vec3(0.0)) * 0.55 + cityLight(e.xyz, vec3(0.0, 1.0, 0.0))) : vec3(0.0);
      if (vK > 10.5) { vec3 m = vec3(aC.x, 0.0, aC.y); float k = aC.z, r = floor(k / 1024.0), g = floor(k / 32.0) - r * 32.0; vDye = vec3(r, g, k - floor(k / 32.0) * 32.0) / 31.0; vDye *= vDye; vPale = sky_sunRGB * skyFarSun(P + m * 0.1, vec3(0.0)) * max(0.0, dot(m, sky_L)) + cityLight(P + m * 0.1, m); } else vDye = vec3(0.0);
      vR = vec4(aPosition.y * 1.12, e.w, much * (1.0 - smoothstep(0.85, 1.0, age)) * (1.0 - smoothstep(70.0, 110.0, d)), w); vG = vK > 10.5 ? vec2(e.w, P.y) : P.xz; gl_Position = matrix_viewProjection * vec4(view_position + v * 0.996, 1.0); }`; // a little nearer to the eye than the road, so the two never fight
  const RFS = `
    #include "gammaPS"
    #include "tonemappingPS"
    flat varying vec3 vPale; flat varying vec3 vDye; flat varying float vK0; varying vec4 vR; varying vec2 vG; varying vec3 vV; flat varying float vK; uniform sampler2D gd_noise;
    void main(void) {
      if (vK > 10.5) { // on a wall: the car's paint and the black of its bumper, drawn out in level lines; or, where it was struck, blots, and the wall's own stone laid bare
        float u = vR.x, w = vR.w, hit = step(11.5, vK), a = vR.z * (1.0 - smoothstep(0.55, 1.06, abs(u) + (texture2D(gd_noise, vec2(vR.y * 0.5, 0.3)).b - 0.5) * 0.7));
        vec4 lines = texture2D(gd_noise, vec2(vR.y * 0.045, vG.y * 5.0)), blots = texture2D(gd_noise, vG * vec2(1.1, 2.6)), grain = texture2D(gd_noise, vG * 4.0);
        float much = mix(smoothstep(0.47, 0.60, lines.b * 0.75 + grain.a * 0.25), smoothstep(0.50, 0.62, blots.b * 0.5 + lines.b * 0.3 + grain.a * 0.2), hit); a *= much; if (a < 0.012) discard;
        float bare = smoothstep(0.56, 0.64, mix(lines.r, blots.r * 0.6 + grain.g * 0.4, hit)); vec3 c = mix(mix(vDye, vec3(0.035), step(0.55, lines.a) * 0.7), vec3(0.42, 0.40, 0.37), bare * 0.75);
        gl_FragColor = vec4(gammaCorrectOutput(toneMap(c * vPale)) * a, a); return;
      }
      if (vK > 2.5 && vK < 3.5) { // a scratch: many fine lines side by side, broken where the road is low
        float u = vR.x, n = texture2D(gd_noise, vec2(u * vR.w * 7.0 + 0.2, vR.y * 0.03)).a, stone = texture2D(gd_noise, vG * 1.9).a, a = vR.z * (1.0 - smoothstep(0.6, 1.05, abs(u))) * smoothstep(0.40, 0.58, n * 0.7 + stone * 0.45);
        if (a < 0.01) discard; gl_FragColor = vec4(gammaCorrectOutput(toneMap(vPale)) * a, a); return;
      }
      if (vK > 0.5) { // something wet: the road is darker under it, it has a little colour of its own, and it mirrors the sky the more the flatter one looks at it
        float pool = step(4.5, vK), oil = step(0.5, abs(mod(vK, 4.0) - 1.0)); vec4 n = texture2D(gd_noise, vG * 0.55), m = texture2D(gd_noise, vG * 2.3); float size = min(1.0, vR.w * 4.0);
        float r;
        if (vK > 8.5) { // a splash: one ragged shape, tongues away from the blow (vR.y grows that way), drops farther out. vG only makes each one different
          vec2 o = vec2(vR.x, vR.y + 0.72); float l = length(o), a = atan(o.x, o.y), seed = vK0; vec4 t = texture2D(gd_noise, vec2(a * 0.22 + seed, seed * 3.1)), u = texture2D(gd_noise, vec2(a * 0.50 + seed * 5.0, seed));
          float way = 0.5 + 0.5 * cos(a), far = 0.26 + 0.22 * way + way * (0.60 * smoothstep(0.35, 0.80, t.b) + 0.35 * smoothstep(0.40, 0.80, u.r)); r = l / far * 0.8 + (m.b - 0.5) * (0.30 + 0.9 * smoothstep(0.35, 1.1, l)) + (n.r - 0.5) * 0.5; // the tips break up into drops
          float drops = smoothstep(0.62, 0.70, texture2D(gd_noise, vG * 1.15 + seed).b + 0.10 * way - 0.16 * l) * step(l, 1.65) * step(abs(vR.x), 1.05); r = min(r, 1.0 - 0.45 * drops);
        } else r = pool > 0.5 ? length(vec2(vR.x, vR.y)) + ((n.r - 0.5) * 0.95 + (n.b - 0.5) * 0.60) * size + (m.b - 0.5) * 0.09 : abs(vR.x) + (m.b - 0.5) * 0.7; float w = fwidth(r) + 0.02, in_ = 1.0 - smoothstep(0.80 - w, 0.80 + w, r), soak = 1.0 - smoothstep(0.78, 1.04, r);
        if (soak * vR.z < 0.01) discard;
        float nv = max(0.0, -normalize(vV).y), f = 0.025 + 0.975 * pow(1.0 - nv, 5.0); vec3 own = oil > 0.5 ? vec3(0.030, 0.024, 0.018) : vec3(0.115, 0.165, 0.095), sky = mix(vec3(0.70, 0.77, 0.83), vec3(0.45, 0.60, 0.78), nv);
        if (oil > 0.5) sky *= mix(vec3(1.0), vec3(1.0) + 0.20 * cos(vec3(0.0, 2.1, 4.2) + n.r * 26.0 + nv * 6.0), 0.8 * smoothstep(0.55, 0.80, r)); // a thin film shows colours at its rim
        float dark = vR.z * soak * (oil > 0.5 ? 0.80 : 0.40), shine = f * in_ * vR.z * (0.75 + 0.25 * m.a); gl_FragColor = vec4(own * dark * (oil > 0.5 ? 1.0 : 0.42) + sky * shine, min(1.0, dark + shine)); return;
      }
      float u = vR.x, f = min(1.0, fwidth(u) * 1.5), a = vR.z, edge = 1.0 - smoothstep(0.66 - f, 1.06 + f, abs(u) + (texture2D(gd_noise, vec2(vR.y * 0.21, u * 0.1)).b - 0.5) * 0.12); edge *= edge * (3.0 - 2.0 * edge);
      float streak = texture2D(gd_noise, vec2(u * vR.w * 2.6 + 0.37, vR.y * 0.021)).b, fine = texture2D(gd_noise, vec2(u * vR.w * 9.0, vR.y * 0.10)).b, stone = texture2D(gd_noise, vG * 1.7).a, blot = texture2D(gd_noise, vG * 0.21).r;
      float rib = 0.5 + 0.5 * cos(u * 12.0); a *= edge * (0.52 + 0.75 * streak) * (0.78 + 0.44 * fine) * mix(1.0, 0.82 + 0.18 * rib, 1.0 - f) * (0.80 + 0.40 * blot) * (0.84 + 0.18 * u * u);
      a = clamp(a * 1.12 - (1.0 - stone) * 0.16 * (1.0 - a), 0.0, 0.74); if (a < 0.006) discard; gl_FragColor = vec4(vec3(0.010, 0.010, 0.011) * a, a);
    }`;
  function marks(tag) {
    const dev = app.graphicsDevice, m = new pc.ShaderMaterial({ uniqueName: 'rubber' + tag, attributes: { aPosition: pc.SEMANTIC_POSITION, aA: pc.SEMANTIC_ATTR11, aB: pc.SEMANTIC_ATTR12, aC: pc.SEMANTIC_ATTR14, aD: pc.SEMANTIC_ATTR15 }, vertexGLSL: RVS(), fragmentGLSL: RFS }); m.blendType = pc.BLEND_PREMULTIPLIED; m.depthWrite = false; m.cull = pc.CULLFACE_NONE; m.setParameter('gd_noise', Ground.tex.noise); m.setParameter('rb_head', 0); m.depthBias = m.slopeDepthBias = -4; m.update(); rubber = m; /* the paint on the road has -2 */
    const mesh = new pc.Mesh(dev); mesh.setPositions([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]); mesh.setIndices([0, 1, 2, 0, 2, 3]); mesh.update(); rubV = new pc.VertexBuffer(dev, pc.VertexFormat.getDefaultInstancingFormat(dev), Q + PLACES * ROOM, { usage: pc.BUFFER_DYNAMIC, data: RUB }); rubMi = new pc.MeshInstance(mesh, m); rubMi.setInstancing(rubV); rubMi.instancingCount = 0; rubMi.visible = false; rubMi.cull = false; rubMi.drawBucket = 126; /* after the painted lines, before the smoke */
    const e = new pc.Entity('tracks'); e.addComponent('render', { meshInstances: [rubMi], castShadows: false, receiveShadows: false }); app.root.addChild(e); Smoke.rub = e;
  }
  let used = 0, top = 0; const O3 = [0, 0, 0], H3 = [0, 0, 0], V3 = [0, 0, 0];
  function send(q) { rubV.unlock(q * 64, 64); }
  function tracks(car) {
    let any = false; for (let k = 0; k < 4; k++) {
      const w = car.wheels[k], e = last4[k]; V3[0] = w.x; V3[1] = 0; V3[2] = w.z; car.turn(V3[0], 0, V3[2], O3); const x = car.p[0] + O3[0], z = car.p[2] + O3[2], arm = O3, vx = car.v[0] + car.o[1] * arm[2], vz = car.v[2] - car.o[1] * arm[0], v = Math.hypot(vx, vz);
      const E = w.on && !w.grass ? w.work / Math.max(v, 1.2) : 0; let a = E > 700 ? .74 * (1 - Math.exp(-(E - 700) / 3400)) : 0; const dx = x - e.x, dz = z - e.z, d = Math.hypot(dx, dz);
      if (!a && !e.on || d > 4) { e.on = !!a && d > 4; if (e.on) { e.x = x; e.z = z; e.y = car.w.ground(x, z); e.a = 0; e.s = 0; e.q = -1; e.nx = e.nz = 0; } else { e.x = x; e.z = z; } continue; }
      if (!e.on) { e.on = true; e.x = x; e.z = z; e.y = car.w.ground(x, z); e.a = 0; e.w = 0; e.s = 0; e.q = -1; e.nx = e.nz = 0; continue; } if (d < .03) continue;
      // across the way it slides. A tyre 30 cm wide with a print 14 cm long, turned against its way, wipes a strip as wide as it looks from ahead
      let nx = -dz / d, nz = dx / d; if (e.nx || e.nz) { nx = nx * .7 + e.nx * .3; nz = nz * .7 + e.nz * .3; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l; } car.head(H3); const st = w.front ? w.st : car.rear, hx = H3[0] * Math.cos(st) + H3[2] * Math.sin(st), hz = H3[2] * Math.cos(st) - H3[0] * Math.sin(st), sn = Math.abs(hx * nx + hz * nz), cs = Math.sqrt(Math.max(0, 1 - sn * sn)), half = ((w.front ? .235 : .295) * cs + .14 * sn) * .5 * (.82 + .18 * Math.min(1, w.load / 5500)); a += (e.a - a) * Math.exp(-d * 2.2);
      if (e.q < 0) { e.q = head; head = (head + 1) % Q; used = Math.min(Q, used + 1); if (!e.nx && !e.nz) { e.nx = nx; e.nz = nz; e.w = half; } }
      const o = e.q * 16, y = car.w.ground(x, z); RUB[o] = e.x; RUB[o + 1] = e.y; RUB[o + 2] = e.z; RUB[o + 3] = e.s; RUB[o + 4] = x; RUB[o + 5] = y; RUB[o + 6] = z; RUB[o + 7] = e.s + d; RUB[o + 8] = e.nx; RUB[o + 9] = e.nz; RUB[o + 10] = nx; RUB[o + 11] = nz; RUB[o + 12] = e.w; RUB[o + 13] = half; RUB[o + 14] = e.a; RUB[o + 15] = a; send(e.q); any = true;
      if (d > .24) { e.x = x; e.y = y; e.z = z; e.nx = nx; e.nz = nz; e.a = a; e.w = half; e.s += d; e.q = -1; if (a < .012 && !(E > 700)) e.on = false; }
    }
    if (any) { rubMi.instancingCount = top || used; rubMi.visible = true; rubber.setParameter('rb_head', head); }
  }

  // ---------- lines and blots for debris.js: pieces of the same row
  const ROUND = Math.fround(-1.12); // as the row of 32-bit numbers gives it back
  const grip = () => { const k = head; head = (head + 1) % Q; used = Math.min(Q, used + 1); return k; }, laid = k => { send(k); rubMi.instancingCount = top || used; rubMi.visible = true; rubber.setParameter('rb_head', head); };
  Smoke.pen = () => ({ on: false, x: 0, y: 0, z: 0, nx: 0, nz: 0, s: 0, q: -1 });
  Smoke.line = (e, x, z, half, kind, much, far = 3) => {
    const dx = x - e.x, dz = z - e.z, d = Math.hypot(dx, dz), y = City.ground(x, z); if (!rubMi) return;
    if (!e.on || d > far) { e.on = true; e.x = x; e.y = y; e.z = z; e.nx = e.nz = 0; return; } if (d < .04) return;
    const nx = -dz / d, nz = dx / d, k = grip(), o = k * 16, a = -(kind + clamp(much, .01, .98)); RUB.set([e.x, e.y, e.z, e.s, x, y, z, e.s + d, e.nx || nx, e.nz || nz, nx, nz, half, half, a, a], o); laid(k); e.x = x; e.y = y; e.z = z; e.nx = nx; e.nz = nz; e.s += d;
  };
  Smoke.blot = (x, z, r, kind, much, slot) => {
    if (!rubMi) return null;
    const age = slot ? (head - slot.k + Q) % Q : 0, k = slot && RUB[slot.k * 16 + 3] === ROUND && age < Q * .8 ? slot.k : grip(), o = k * 16, a = -(kind + clamp(much, .01, .98));
    // what runs, runs downhill: a pool is drawn out towards the lower side, the farther the steeper; on the level it stays round
    const e = r * 1.12, y = City.ground(x, z), h = .4; let gx = City.ground(x - h, z) - City.ground(x + h, z), gz = City.ground(x, z - h) - City.ground(x, z + h), fall = Math.hypot(gx, gz) / (2 * h);
    if (fall > .10 || fall < .004) { gx = 1; gz = fall = 0; } else { const l = Math.hypot(gx, gz); gx /= l; gz /= l; } // over a kerb it stays where it is
    const run = r > .12 ? 1 + Math.min(1.6, fall * 45) : 1, w = r / Math.sqrt(run), ax = x - gx * e * .9, az = z - gz * e * .9, bx = x + gx * e * (2 * run - 1.1), bz = z + gz * e * (2 * run - 1.1);
    let ya = City.ground(ax, az), yb = City.ground(bx, bz); if (Math.abs(ya - y) > .06 || Math.abs(yb - y) > .06) ya = yb = y;
    RUB.set([ax, ya, az, ROUND, bx, yb, bz, 1.12, -gz, gx, -gz, gx, w, w, a, a], o); laid(k); return { k };
  };
  Smoke.splash = (x, z, dx, dz, r, much) => { // from x z towards dx dz, all of it one piece, for water that lies on water is no darker
    if (!rubMi) return; const k = grip(), o = k * 16, bx = x + dx * r * 2, bz = z + dz * r * 2, y = City.ground(x, z), h = City.ground(bx, bz), a = -(9 + clamp(much, .01, .98));
    RUB.set([x, y, z, ROUND, bx, Math.abs(h - y) > .06 ? y : h, bz, 1.12, -dz, dx, -dz, dx, r, r, a, a], o); laid(k);
  };
  Smoke.wall = (x0, z0, x1, z1, y, nx, nz, half, colour, kind, much, s) => {
    if (!rubMi) return; const k = grip(), l = Math.hypot(x1 - x0, z1 - z0), a = -(kind + clamp(much, .01, .98)); RUB.set([x0, y, z0, s, x1, y, z1, s + l, nx, nz, colour, 0, half, half, a, a], k * 16); laid(k);
  };
  // The row forgets: its oldest pieces are used again. What belongs to a crash is taken out of it and stays. The nearest pieces come first, and what is not rubber before the rubber
  const kept = new Uint16Array(PLACES);
  Smoke.keep = (place, x, z, r = 12) => {
    const found = [];
    for (let k = 0; k < Q; k++) { const o = k * 16; if (!RUB[o + 14] && !RUB[o + 15]) continue; const d = Math.hypot((RUB[o] + RUB[o + 4]) / 2 - x, (RUB[o + 2] + RUB[o + 6]) / 2 - z); if (d < r) found.push([d + (RUB[o + 14] < 0 ? 0 : 100), k]); }
    if (!found.length || !rubMi) return; found.sort((a, b) => a[0] - b[0]); const first = Q + place * ROOM;
    for (const [, k] of found.slice(0, ROOM - kept[place])) { RUB.copyWithin((first + kept[place]++) * 16, k * 16, k * 16 + 16); RUB.fill(0, k * 16, k * 16 + 16); }
    top = Math.max(top, first + ROOM); rubV.unlock(0, Q * 64); rubV.unlock(first * 64, ROOM * 64); rubMi.instancingCount = top; rubMi.visible = true;
  };
  Smoke.drop = place => { const a = Q + place * ROOM; kept[place] = 0; RUB.fill(0, a * 16, (a + ROOM) * 16); if (rubMi) rubV.unlock(a * 64, ROOM * 64); };
  Smoke.PLACES = PLACES; Smoke.kept = kept;
  Smoke.spark = (x, y, z, vx, vy, vz, g) => bit(x, y, z, vx, vy, vz, .16 + rand() * rand() * .55, 0, .0030 + rand() * .0026, 3, g);
  Smoke.vapour = (x, y, z, vx, vy, vz, much, grey) => { const o = puff(x, y, z, vx + (rand() - .5) * .3, vy, vz + (rand() - .5) * .3, grey ? 2 + rand() * 1.6 : 1.1 + rand() * 1.2, .10 + rand() * .07, (grey ? .026 : .034) * much / Smoke.level, 1, .11 + rand() * .13, 0); if (grey) p[o + LOOK] += 16 * SOOT; };
  Smoke.dirt = (x, y, z, vx, vy, vz) => dust(x, y, z, vx, vy, vz, 0, .7 + rand() * .7, .07, .02, .1, .25, DUST);
  Smoke.boil = 0;

  // ---------- what makes smoke
  const place = (B, x, y, z, O) => { O[0] = B[0] * x + B[4] * y + B[8] * z + B[12]; O[1] = B[1] * x + B[5] * y + B[9] * z + B[13]; O[2] = B[2] * x + B[6] * y + B[10] * z + B[14]; return O; }; // from the car's frame to the world
  function tyres(dt, car, B, vx, vz) {
    const sp = Math.hypot(vx, vz), lean = full > 1 ? full : 1, S = Smoke.surf;
    for (let k = 0; k < 4; k++) {
      const w = car.wheels[k], kw = w.on ? w.work / 1000 : 0, rub = w.grass ? 0 : kw; S[k] += dt * (rub * .5 / .85 - (S[k] - 25) * (.10 + sp * .006)); const hot = S[k] + rub * 3.4; // skin of the tread, and the contact patch: degrees
      const sn = Math.sin(w.front ? w.st : car.rear), cs = Math.cos(w.front ? w.st : car.rear), back = w.z + car.aft + .13, now = place(B, w.x + sn * .13, .05, back, W), ox = at0[k * 3], oy = at0[k * 3 + 1], oz = at0[k * 3 + 2]; at0[k * 3] = now[0]; at0[k * 3 + 1] = now[1]; at0[k * 3 + 2] = now[2];
      const rate = w.grass ? Math.min(.8, kw / 30) : Math.min(1.8, rub / 45) * step(135, 270, hot); if (rate < .015) { due[k] = Math.min(due[k], .9); continue; } if (Math.hypot(now[0] - ox, now[2] - oz) > 4) continue;
      const many = clamp(20 + 28 * Math.sqrt(rate), 0, 50) * Smoke.level / lean, side = w.x < 0 ? -1 : 1, weak = Math.max(0, 1 - rate * 1.6), sl = Math.hypot(w.tx, w.tz); due[k] += dt * many; const c = Math.floor(due[k]); due[k] -= c; // each puff carries its share of the smoke, so fewer puffs are thicker ones
      for (let i = 0; i < c; i++) {
        const s = (i + rand()) / c, x = ox + (now[0] - ox) * s, y = oy + (now[1] - oy) * s, z = oz + (now[2] - oz) * s, arch = !w.grass && rand() < .30, old = rand() < .46, /* many small ones close to the tyre, from which fewer and thicker ones carry on */ j = .35 + sl * .10, wide = w.front ? .22 : .28, off = (rand() - .5) * wide;
        const b = arch ? .45 + rand() * .3 : .06 + rand() * .26, th = arch ? .10 : (.34 + rand() * .42) * (1 - .35 * jet), out = arch ? side * (.3 + rand() * 1.1) : side * ((rand() - .62) * (.7 + sl * .10) - jet * rand() * 5.5), /* a tyre that spins on the spot blows a good part in under the tail */ up = arch ? .5 + rand() * 1.1 : .12 + rand() * .45, h = arch ? .22 + rand() * .30 : rand() * .07, bk = arch ? .16 + rand() * .16 : rand() * .10;
        const o = puff(x + B[0] * off + B[8] * bk, y + h, z + B[2] * off + B[10] * bk, vx * b + w.tx * th + B[0] * out + (rand() - .5) * j, up, vz * b + w.tz * th + B[2] * out + (rand() - .5) * j, (old ? 2.3 + 1.7 * Math.min(1, rate) + rand() * 1.3 : .5 + rand() * .5) * (w.grass ? .5 : 1), (.10 + rand() * .06) * (1 + 1.3 * weak), 25 / many * rate * (.6 + rand() * .8) * (old ? 1.4 : .9) * (arch ? .38 : .95), w.grass ? 0 : .35 + .45 * Math.min(1.4, hot / 260), (old ? .50 + rand() * .80 : .40 + rand() * .50) * (arch ? 1.35 : 1), 0); if (w.grass) p[o + LOOK] += 16;
      }
    }
  }
  // the exhaust of our car, and of the traffic. v: how fast it leaves, m: how much of it can be seen
  function blow(B, vx, vz, v, m, life, heat, len) {
    const O = Smoke.outlets || OUTLETS, D = O.dir; for (const q of O.at) { const w = place(B, q[0], q[1], q[2], W), e = rand() * len, u = v * (.8 + rand() * .4), dx = B[0] * D[0] + B[4] * D[1] + B[8] * D[2], dy = B[1] * D[0] + B[5] * D[1] + B[9] * D[2], dz = B[2] * D[0] + B[6] * D[1] + B[10] * D[2], j = .10 + v * .05; puff(w[0] + dx * e, w[1] + dy * e, w[2] + dz * e, vx + dx * u + (rand() - .5) * j, dy * u + (rand() - .4) * j, vz + dz * u + (rand() - .5) * j, life * (.8 + rand() * .5), O.r * (.55 + rand() * .15), m * (.6 + rand() * .8), heat, .05 + v * .035, 1); }
  }
  let fires, pop = 0, wait = 0, back4 = null, seenBack;
  function pipes(dt, car, B, vx, vz, cars, eye) {
    const sp = Math.abs(car.speed), th = Math.max(0, car.load || 0), rpm = car.rpm || 800, flow = rpm / 7500 * (.25 + .75 * th); // share of the most the engine breathes
    Smoke.pipe += dt * (60 + 420 * flow - Smoke.pipe) / 45; const wet = 1 - step(48, 78, Smoke.pipe), thin = Math.max(0, 1 - sp / 9); // at speed the wake tears it apart at once
    if (car.run === 0) owe = 0; if (car.fires !== fires) { if (fires !== undefined) for (let i = 0; i < 9; i++) blow(B, vx, vz, 2.5 + 5 * rand(), .0030 + .0075 * wet, .8 + 1.1 * wet, 1.2, .5); fires = car.fires; } /* the engine catches: a breath out of cold pipes, thin when they are hot */
    if (car.run !== 0 && wet * thin > .03) { owe += dt * (9 + 9 * th); while (owe > 1) { owe--; blow(B, vx, vz, .9 + 9 * flow, .0042 * wet * thin, 1.2, 1.1, .06); } }
    if (car.shift !== shift) { if (shift !== undefined && th > .7 && rpm > 5200) for (let i = 0; i < 3; i++) blow(B, vx, vz, 7, .0022, .32, .4, .25); shift = car.shift; } // a full-power shift: a breath of soot
    if (was > .75 && th < .25) { if (rpm > 5600 && wait <= 0 && rand() < .7) { pop = .5; wait = 4; } was = th; } else if (th > was) was = th; else was += (th - was) * Math.min(1, dt * 2.5); wait -= dt; // the foot off at high revs: a crackle, not each time
    if (pop > 0) { pop -= dt; if (rand() < dt * 9) { blow(B, vx, vz, 5, .02, .055, 0, .10); for (let i = 1; i < 3; i++) p[(n - i) * F + LOOK] = 32; blow(B, vx, vz, 6, .0018, .3, .5, .2); } }
    if (cars) for (let i = 0; i < cars.length; i++) { const s = cars[i]; if (!BIG.test(s.type)) continue; const dx = s.x - eye.x, dz = s.z - eye.z; if (dx * dx + dz * dz > 1200) continue; const k = Math.abs(s.v || 0); if (rand() > dt * 5 * Math.max(0, 1 - k / 7)) continue; // cars run warm; only an old diesel pulling away can be seen
      const gx = -Math.sin(s.yaw), gz = -Math.cos(s.yaw), l = (Sim.TYPES[s.type] || 4.6) / 2, side = -.9; puff(s.x - gx * l - gz * side, (s.y || 0) + .5, s.z - gz * l + gx * side, gx * (k * .6 - .8), .1 + rand() * .1, gz * (k * .6 - .8), 1 + rand() * .6, .07, .010, .7, .16, 1); }
  }

  // ---------- what a contact shakes loose (car.knocks, written in car.js). Sources and numbers: data/out_feel_dust.md
  // Road and brake dust that sits in the arches and under the bumpers keeps some of the speed the car has just lost, so it comes out ahead of the wheels, meets the wall and rolls along it. Brick,
  // stucco and concrete give a little powder of their own colour where they are touched, a tree some bark and leaves. Sparks need steel or stone on steel and more than a brisk walk along it;
  // they are iron burning in the air: a tenth of a millimetre, a few tenths of a second. Whatever flies is one more kind in the same draw. A hit is told by dv (m/s), a scrape by slide and press.
  const wall = { x: .5, z: .5, nx: .5, nz: .5, till: -1 }, told = new Int32Array(8), dueD = new Float32Array(8), dueS = new Float32Array(8), ROAD = [.475, .46, .44], BARK = [.36, .27, .19], GREY = [.58, .55, .50], CLAY = [.60, .50, .42], rgb = [0, 0, 0]; let EDGE = new Float32Array(0), HUE = new Uint16Array(0), bite = 0, gap = 0, hue = 0, hueOf = -1;
  Smoke.steam = 0; // 0..1: the hiss from the front after a hard knock, for the sound
  const part = v => Math.round(Math.sqrt(clamp(v, 0, 1)) * 31), pack = c => 3 + (part(c[0]) << 10 | part(c[1]) << 5 | part(c[2])), blend = (a, b, k) => { for (let i = 0; i < 3; i++) rgb[i] = a[i] + (b[i] - a[i]) * k; return rgb; };
  const DUST = pack(ROAD), WOOD = pack(BARK), STONE = pack(GREY), INK = pack([.05, .05, .055]), CLEAR = pack([.55, .60, .62]), SOOT = pack([.34, .34, .36]);
  function houses(d) { // the walls of the map with the colour of their powder: material 0 1 brick, 5 glass, 7 iron; the rest stucco, stone, boards. The map itself is given back after loading
    if (!d || !d.b) return; let n = 0; for (const b of d.b) n += b[8].length; EDGE = new Float32Array(n * 4); HUE = new Uint16Array(n); n = 0; const c = [0, 0, 0];
    for (const b of d.b) { for (let i = 0; i < 3; i++) c[i] = Math.pow((b[7] >> 16 - i * 8 & 255) / 255, 2.2); const h = b[5] === 5 || b[5] === 7 ? 0 : pack(b[5] < 2 ? blend(c, CLAY, .72) : blend(c, GREY, .60)); for (const e of b[8]) { for (let i = 0; i < 4; i++) EDGE[n * 4 + i] = e[i] / 100; HUE[n++] = h; } }
  }
  function powder(x, z) { let best = .8, h = STONE; for (let i = 0; i < HUE.length; i++) { const o = i * 4, a = EDGE[o], b = EDGE[o + 1], ex = EDGE[o + 2] - a, ez = EDGE[o + 3] - b, px = x - a, pz = z - b, l = Math.sqrt(ex * ex + ez * ez), q = Math.abs(px * ez - pz * ex); if (q > best * l || l < .1) continue; const t = px * ex + pz * ez; if (t < -.3 * l || t > (l + .3) * l) continue; best = q / l; h = HUE[i]; } return h; } // 0: nothing comes off
  const tone = h => { h -= 3; for (let i = 0; i < 3; i++) { const v = (h >> 10 - i * 5 & 31) / 31; rgb[i] = ROAD[i] + (v * v - ROAD[i]) * .4; } return pack(rgb); }; // in the cloud the two are one colour
  function dust(x, y, z, vx, vy, vz, wait, life, r, m, fall, spread, hue) { const o = puff(x, y, z, vx, vy, vz, life, r, m, -fall, spread, 2); p[o + AGE] = -wait; p[o + LOOK] += 16 * hue; p[o + DIST] = -1; }

  // small things in flight: 0 spark, 1 crumb, 2 splinter that glints, 3 leaf. Place, speed, age, life, kind, half its length, turn, spin, ground under it, colour, landings
  const G = 15, q = new Float32Array(BITS * G);
  function bit(x, y, z, vx, vy, vz, life, kind, size, hue, g) { if (nb === BITS) return; const o = nb++ * G; q[o] = x; q[o + 1] = y; q[o + 2] = z; q[o + 3] = vx; q[o + 4] = vy; q[o + 5] = vz; q[o + 6] = 0; q[o + 7] = life; q[o + 8] = kind; q[o + 9] = size; q[o + 10] = rand() * 6.28; q[o + 11] = (rand() - .5) * (kind === 3 ? 7 : 46); q[o + 12] = g; q[o + 13] = hue - 3; q[o + 14] = 0; }
  function fly(dt, B, vx, vz) {
    for (let i = 0; i < nb; i++) {
      const o = i * G, kind = q[o + 8], age = q[o + 6] += dt; if (age >= q[o + 7]) { nb--; if (i < nb) { q.copyWithin(o, nb * G, nb * G + G); i--; } continue; } if (q[o + 14] > 3) continue;
      if (kind === 3) { const k = Math.min(1, dt * 5), s = q[o + 10] += q[o + 11] * dt; q[o + 3] += (WIND[0] + Math.sin(s) * .9 - q[o + 3]) * k; q[o + 5] += (WIND[2] + Math.cos(s * .8 + i) * .9 - q[o + 5]) * k; q[o + 4] += (-.95 - .45 * Math.sin(s * 1.6) - q[o + 4]) * k; } // a leaf swings down
      else { const d = Math.exp(-dt / (kind ? .9 : .17)); q[o + 3] *= d; q[o + 4] = (q[o + 4] - 9.81 * dt) * d; q[o + 5] *= d; q[o + 10] += q[o + 11] * dt; }
      q[o] += q[o + 3] * dt; q[o + 1] += q[o + 4] * dt; q[o + 2] += q[o + 5] * dt; const g = q[o + 12] + .008;
      { // never into the car: what comes down on the roof, the glass or the lids slides off them. Under its floor there is room
        const x = q[o] - B[12], y = q[o + 1] - B[13], z = q[o + 2] - B[14], lx = x * B[0] + y * B[1] + z * B[2], lz = x * B[8] + y * B[9] + z * B[10]; if (lx > -1.04 && lx < 1.04 && lz > -2.32 && lz < 2.32) {
          const ly = x * B[4] + y * B[5] + z * B[6], top = (lz < -1.2 ? .82 + (lz + 1.2) * .2 : lz < 0 ? .82 + (lz + 1.2) * .40 : lz < .7 ? 1.30 : 1.30 - (lz - .7) * .27) - .12 * lx * lx * (lz > -1.2 ? 1 : 0), dz = 2.32 - Math.abs(lz), dx = 1.04 - Math.abs(lx);
          if (ly > .13 && ly < top) { const u = ly > top - .25, a = u ? (lx < 0 ? -.5 : .5) : lx < 0 ? -1 : 1, b = u ? (lz < 0 ? -.35 : .35) : lz < 0 ? -1 : 1; if (u) { q[o + 1] += top - ly; q[o + 4] = Math.max(0, q[o + 4]); q[o + 3] = vx + B[0] * a + B[8] * b; q[o + 5] = vz + B[2] * a + B[10] * b; q[o + 11] *= .8; } else if (dx < dz) { q[o] += B[0] * a * dx; q[o + 2] += B[2] * a * dx; } else { q[o] += B[8] * b * dz; q[o + 2] += B[10] * b * dz; } }
        }
      }
      if (q[o + 1] < g) { q[o + 1] = g; const n = ++q[o + 14]; if (kind === 3 || kind && (n > 2 || q[o + 4] > -.6)) { q[o + 14] = 4; q[o + 3] = q[o + 4] = q[o + 5] = 0; q[o + 7] = Math.min(q[o + 7], age + (kind === 3 ? 3 : .7)); } else { q[o + 4] *= kind ? -.28 : -.38; q[o + 3] *= .62; q[o + 5] *= .62; q[o + 11] *= .6; if (!kind && n > 1) q[o + 7] = Math.min(q[o + 7], age + .03); } }
    }
  }
  function small(c, eye, vx, vz, px) { // px: how wide one dot of the screen is a metre away. Nothing is drawn thinner than a dot, only weaker
    for (let i = 0; i < nb; i++) {
      const o = i * G, w = c * 12, kind = q[o + 8], t = q[o + 6] / q[o + 7], x = q[o], y = q[o + 1], z = q[o + 2], dot = px * Math.hypot(x - eye.x, y - eye.y, z - eye.z), s = q[o + 9]; data[w] = x; data[w + 1] = y; data[w + 2] = z;
      if (!kind) { const lx = q[o + 3] - vx * .85, ly = q[o + 4], lz = q[o + 5] - vz * .85, l = Math.hypot(lx, ly, lz) + .001, h = Math.max(l * .009, dot * 1.2) / l, k = Math.max(s, dot * .62); data[w + 3] = k; data[w + 4] = 0; data[w + 5] = -2; data[w + 6] = Math.pow(s / k, .45) * (1 - t * t) * Math.min(1, 2.2 - 2 * t); data[w + 7] = Math.max(0, 1 - t * 1.3); data[w + 8] = lx * h; data[w + 9] = ly * h; data[w + 10] = lz * h; data[w + 11] = 0; } // as long as its way in a fiftieth of a second, as the eye that rides along sees it
      else { const a = q[o + 10], lies = q[o + 14] > 3, face = lies ? .55 : Math.abs(Math.cos(a)), h = Math.max(s, dot * .55), wd = s * (kind === 3 ? .55 : .7) * (.12 + .88 * face), k = Math.max(wd, dot * .5), up = lies ? .1 : Math.sin(a * .7), e = q[o + 11]; data[w + 3] = k; data[w + 4] = face; data[w + 5] = -3; data[w + 6] = Math.min(1, s / h * 1.4) * Math.min(1, wd / k * 1.4) * Math.min(1, (1 - t) * 5) * Math.min(1, q[o + 6] * 40); data[w + 7] = kind === 2 && face > .93 ? 1.6 : 0; data[w + 8] = Math.cos(a * .37 + e) * h; data[w + 9] = up * h; data[w + 10] = Math.sin(a * .37 + e) * h; data[w + 11] = q[o + 13]; }
      c++;
    } return c;
  }
  const PL = new Float32Array(3); // a place on the car
  function spark(k, car, B, vx, vz, much, g) { // along the way the car slides, a little off the wall, some up, most down
    const s = vx * -k.nz + vz * k.nx, tx = -k.nz * s, tz = k.nx * s, on = .15 + rand() * .8, off = .2 + rand() * rand() * 2.2, w = (rand() - .5) * .8, e = rand() * .03; rubs(k, car, B, g, .30 + rand() * .38); bit(PL[0] - tx * e, PL[1], PL[2] - tz * e, tx * on + k.nx * off - k.nz * w, (rand() - .45) * (1.2 + much * 1.6), tz * on + k.nz * off + k.nx * w, .16 + rand() * rand() * .40, 0, .0021 + rand() * .0018, 3, g);
  }
  function rubs(k, car, B, g, y) { // a place in the scrape: at the corner that touches, or anywhere along the side when it lies flat against the thing
    if ((k.side === 'left' || k.side === 'right') && Math.abs(k.nx * B[0] + k.nz * B[2]) > .985) { place(B, k.side === 'left' ? -1.03 : 1.03, y, rand() * 3.7 - 1.8, PL); PL[1] = g + y; } else { PL[0] = k.x + k.nx * .03; PL[1] = g + y; PL[2] = k.z + k.nz * .03; } return PL;
  }
  function strike(k, car, B, vx, vz) {
    const dv = k.dv, A = Math.pow(clamp((dv - 1) / 11, 0, 1), .85), what = k.what, nx = k.nx, nz = k.nz, g = car.w.ground(k.x + nx * .4, k.z + nz * .4), tx = -nz, tz = nx, lv = Smoke.level, s = .45 + 1.7 * Math.sqrt(A), end = k.side === 'front' ? -1 : k.side === 'rear' ? 1 : 0, sd = k.side === 'left' ? -1 : 1;
    if (what === 'edge') return;
    if (what === 'kerb') { if (k.v > 2.2) for (let i = 0; i < 2; i++) dust(k.x + (rand() - .5) * .2, g + .05, k.z + (rand() - .5) * .2, vx * .3 + nx * rand(), .2 + rand() * .4, vz * .3 + nz * rand(), rand() * .05, .5 + rand() * .5, .06, .006 + .0012 * Math.min(8, k.v), .1, .25, DUST); return; }
    if (what !== 'pole' && what !== 'tree' && what !== 'rail') { wall.x = k.x; wall.z = k.z; wall.nx = nx; wall.nz = nz; wall.till = clock + 3; } else wall.till = -1;
    const h = what === 'wall' ? powder(k.x, k.z) : what === 'tree' ? WOOD : 0, mix = h ? tone(h) : DUST;
    // from the arches, the underside and the lip of the bumper
    if (dv > 1.1) for (let i = Math.round((4 + 13 * A) * lv); i > 0; i--) {
      const arch = rand() < .5, a = rand() < .5 ? -1 : 1, far = rand() < .30 * A, low = arch ? .08 + rand() * .22 : .05 + rand() * .12; /* a hard blow shakes the whole car: some of it comes from the other axle */ if (end) place(B, arch || far ? a * (1 + rand() * .05) : (rand() - .5) * 1.8, low, far ? end * -(end < 0 ? 1.19 : 1.26) + (rand() - .5) * 1.2 : end * (arch ? (end < 0 ? 1.26 : 1.19) + (rand() - .3) * .5 : 2.05 + rand() * .12), PL); else place(B, (far ? -sd : sd) * (1 + rand() * .05), low, arch ? (a < 0 ? -1.26 : 1.19) + (rand() - .5) * .6 : (rand() - .5) * 1.8, PL);
      const on = -k.v * (.10 + rand() * .30), e = arch && end ? a * (.6 + rand() * 2.3) * s : (rand() - .5) * 3.4 * s, ex = arch && end ? B[0] : tx, ez = arch && end ? B[2] : tz; dust(PL[0], PL[1], PL[2], vx * .5 + nx * on + ex * e, (arch || far ? .05 + rand() * .55 : .15 + rand() * 1.05) * s, vz * .5 + nz * on + ez * e, rand() * (.03 + .08 * A), 1.0 + rand() * .6, .16 + rand() * .12 + (far ? .12 : .06) * A, (.04 + .24 * A) * (.5 + rand()) / lv * (far ? .4 : 1), .12, .14 + rand() * .22 + .20 * A, mix);
    }
    // from the thing itself, where it was touched
    const flat = end && Math.abs(nx * B[8] + nz * B[10]) > .97 ? 1.5 : .35;
    if (h && dv > 1.8) for (let i = Math.round((3 + (what === 'tree' ? 4 : 10) * A) * lv); i > 0; i--) { const w = (rand() - .5) * flat, e = (w / flat * 2 + rand() - .5) * 2 * s, f = (.2 + rand() * 1.3) * s; dust(k.x + tx * w + nx * .05, g + .25 + rand() * .45, k.z + tz * w + nz * .05, tx * e + nx * f, (rand() * 1.25 - .15) * s, tz * e + nz * f, rand() * .07, .9 + rand() * .7, .13 + rand() * .10 + .05 * A, (.02 + .075 * A) * (.5 + rand()) / lv, .24, .15 + rand() * .3 + .2 * A, h); }
    if (h && dv > 3.5) for (let i = Math.round(2 + 9 * A); i > 0; i--) { const w = (rand() - .5) * flat, e = (rand() - .5) * 2.4, f = .3 + rand() * 1.6; bit(k.x + tx * w + nx * .04, g + .2 + rand() * .4, k.z + tz * w + nz * .04, tx * e + nx * f, rand() * 1.8, tz * e + nz * f, 1.5, 1, .003 + rand() * rand() * .007, h, g); }
    if (end && dv > 4) for (let i = Math.round(2 + 8 * A); i > 0; i--) { place(B, (rand() < .5 ? -1 : 1) * (.45 + rand() * .45), .35 + rand() * .3, end * 2.22, PL); const e = (rand() - .5) * 3.4, f = rand() * 1.4; bit(PL[0], PL[1], PL[2], vx + tx * e + nx * f, .3 + rand() * 1.9, vz + tz * e + nz * f, 1.4, 2, .003 + rand() * .005, rand() < .5 ? INK : CLEAR, g); } // a clip, a corner of a lamp
    if (what === 'tree' && dv > 1.5) leaves(k.x, k.z, g, Math.round(2 + 15 * A));
    if (SPARKS[what] > 40 && dv > 2.5 && k.slide > 2.5) for (let i = Math.round(3 + 9 * A); i > 0; i--) spark(k, car, B, vx, vz, 1, g);
    if (end < 0 && k.v > 10 && dv > 8.5 && steam <= 0 && !car.D) steam = 7.5; // with damage.js the hose bursts by the law, and debris.js does the steam
  }
  function leaves(x, z, g, n) { // of the tree that stands there, in its colour, out of the lower part of the crown
    const L = window.Plants && Plants.trees; let t = null; if (L) for (let i = 0; i < L.length; i++) if (Math.abs(L[i].x - x) < 1.1 && Math.abs(L[i].z - z) < 1.1) { t = L[i]; break; } const c = t && LEAF[t.code]; if (!c) return; const h = t.h;
    for (let i = 0; i < n; i++) { const a = rand() * 6.28, r = .3 + rand() * h * .20; bit(x + Math.cos(a) * r, g + h * (.38 + rand() * .22), z + Math.sin(a) * r, 0, -.3, 0, 7, 3, c[3] * (.7 + rand() * .5), pack(blend(c, BARK, rand() * .35)), g); }
  }
  const LEAF = { P: [.27, .15, .06, .055], Q: [.27, .15, .06, .055], E: [.24, .15, .06, .04], C: [.30, .25, .08, .025], F: [.08, .14, .045, .035], M: [.07, .12, .04, .06], B: [.09, .14, .045, .04], V: [.10, .16, .05, .035], X: [.10, .13, .07, .03], O: [.20, .23, .14, .03], R: [.33, .055, .03, .045], K: [.30, .06, .035, .035] }; // colour and half the length of a leaf still on the tree in December, by kind (plants.js)
  const SPARKS = { rail: 145, train: 130, pole: 92, truck: 80, van: 48, car: 35, wall: 32 }; // a second, at a fast scrape
  function knocks(dt, car, B, vx, vz) {
    const K = car.knocks; if (!K) return; gap -= dt; if (gap < 0) { bite = bite ? 0 : 1; gap = bite ? .04 + rand() * .11 : .03 + rand() * rand() * .34; } // metal bites, lets go and bites again
    for (let i = 0; i < 8; i++) {
      const k = K[i]; if (!k.id) continue; if (k.id !== told[i]) { told[i] = k.id; dueD[i] = dueS[i] = 0; if (car.time - k.t < .4) strike(k, car, B, vx, vz); }
      if (!k.on || k.slide < 1.2 || k.what === 'kerb' || k.what === 'edge') continue; const nx = k.nx, nz = k.nz, g = car.w.ground(k.x + nx * .4, k.z + nz * .4), press = clamp(.4 + (k.press || 0) / 6, 0, 1), fast = Math.min(1, k.slide / 9);
      if (k.what === 'wall' && (dueD[i] += dt * 40 * fast * (.4 + .6 * press) * Smoke.level) > 1) { if (dueD[i] > 3) dueD[i] = 3; if (told[i] !== hueOf) { hueOf = told[i]; hue = powder(k.x, k.z); } while (dueD[i] > 1) { dueD[i]--; if (!hue) continue; const e = rand() * dt, f = rand() * .7; rubs(k, car, B, g, .22 + rand() * .45); dust(PL[0] - vx * e, PL[1], PL[2] - vz * e, vx * .35 + nx * f, rand() * .5, vz * .35 + nz * f, 0, .8 + rand() * .9, .06 + rand() * .05, .054 * (.5 + rand()) * (.5 + press) / Smoke.level, .2, .10 + rand() * .15, hue); } }
      const f = SPARKS[k.what]; if (f && k.slide > 2.6 && bite) { dueS[i] = Math.min(6, dueS[i] + dt * f * 2.2 * clamp((k.slide - 2) / 8, 0, 1) * press); while (dueS[i] > 1) { dueS[i]--; spark(k, car, B, vx, vz, fast, g); } }
    }
    // after a blow that would split a hose: some seconds of thin steam from the coolers in the corners of the front bumper
    if (steam > 0) { steam -= dt; const a = Smoke.steam = (1 - step(6.2, 7.2, steam)) * step(0, 4.5, steam), th = a * Math.max(0, 1 - Math.hypot(vx, vz) / 9); if ((ahead += dt * 15 * Smoke.level) > 1) { ahead--; if (th > .02) { place(B, (rand() < .7 ? 1 : -1) * (.50 + rand() * .22), .34 + rand() * .10, -2.20, W); const f = .2 + rand() * .3; puff(W[0], W[1], W[2], vx * .8 - B[8] * f + (rand() - .5) * .2, .35 + rand() * .5, vz * .8 - B[10] * f + (rand() - .5) * .2, 1 + rand() * 1.1, .09 + rand() * .05, .016 * th * (.6 + rand() * .8) / Smoke.level, 1, .10 + rand() * .12, 0); } } } else Smoke.steam = Smoke.boil;
  }

  // ---------- the vapour that a kitchen or a laundry blows out into a cool afternoon: and what rises from a cover in the road (no way out to a side): Clutter.vents, [x, y, z, out x, out z]. Only the nearest one, and only near by
  let breath = 0;
  function vents(dt, eye) {
    let q = null, least = 34; for (const v of window.Clutter && Clutter.vents || []) { const d = Math.hypot(v[0] - eye.x, v[2] - eye.z); if (d < least) { least = d; q = v; } }
    if (!q || (breath += dt * 7 * Smoke.level) < 1) return;
    breath = 0; const thin = Math.min(1, (34 - least) / 8), out = .5 + rand() * .4;
    puff(q[0] + (rand() - .5) * .16, q[1] + rand() * .1, q[2] + (rand() - .5) * .16, q[3] * out, .25 + rand() * .3, q[4] * out, 1.7 + rand() * 1.3, .10 + rand() * .05, .020 * thin * (.6 + rand() * .8) / Smoke.level, .9, .11 + rand() * .06, 1);
  }

  // ---------- one step
  Smoke.step = (dt, car, body, eye, cars) => {
    if (!mi || !dt) return; clock += dt; const B = body.getWorldTransform().data, v = car.v, vx = v ? v[0] : 0, vz = v ? v[2] : 0, sp = Math.hypot(vx, vz); jet = clamp((car.over || 0) / 11, 0, 1) * (1 - step(3, 9, sp)); tracks(car); tyres(dt, car, B, vx, vz); knocks(dt, car, B, vx, vz); pipes(dt, car, B, vx, vz, cars, eye); vents(dt, eye);
    // the car's frame: across, up, behind. The wake lies along the way the car moves, not along its body, and is as wide as the car looks from ahead
    const ax = B[0], ay = B[1], az = B[2], ux = B[4], uy = B[5], uz = B[6], bx = B[8], by = B[9], bz = B[10], cx = B[12], cy = B[13], cz = B[14], dx = sp > .5 ? vx / sp : -bx, dz = sp > .5 ? vz / sp : -bz, cs = Math.abs(dx * bx + dz * bz), sn = Math.abs(dx * ax + dz * az), wide = 1.02 * cs + 2.2 * sn, long = 2.22 * cs + 1.02 * sn, S = Sky.sunDir, red = car.braking ? 1 : .1;
    const f = car.w.ground, gust = 1 + .5 * Math.sin(clock * .7) + .3 * Math.sin(clock * 1.9 + 1), curl = Math.min(3, sp * .18), stir = .32 + Math.min(1.5, sp * .085), T1 = clock * 1.1, T2 = clock * 2.3; let m = n, mass = 0, mid = 0, lit = 0; turn = (turn + 1) % 6;
    const cam = app.systems.camera.cameras[0], vm = cam ? cam.viewMatrix.data : null, ky = cam ? 1 / Math.tan(cam.fov * .00872665) : 1, kx = ky / (app.graphicsDevice.width / app.graphicsDevice.height); let cover = 0;
    for (let i = 0; i < m; i++) {
      const o = i * F, age = p[o + AGE] += dt, life = p[o + LIFE]; if (age >= life) { m--; if (i < m) { p.copyWithin(o, m * F, m * F + F); i--; } continue; } if (age <= 0) { p[o + SEEN] = 0; p[o + DIST] = -1; continue; } /* not out yet */
      let x = p[o], y = p[o + 1], z = p[o + 2], r = p[o + R]; const kind = p[o + KIND];
      // air: wind that grows with height, the wake, two rollers behind the car's corners, eddies of two sizes
      const rx = x - cx, ry = y - cy, rz = z - cz, back = -(rx * dx + rz * dz), acr = rx * dz - rz * dx, hy = Math.max(0, ry), a = clamp(acr / wide, -2, 2), wake = sp > .5 && back > -long ? Math.exp(-Math.max(0, back - long) * .22) * Math.exp(-a * a * .8 - hy * hy * .45) * (back > long ? .74 : .40) : 0, roll = curl * wake, fill = back > long - .3 ? sp * .45 * wake * Math.exp(-(back - long) * (back - long) * .10) : 0, side_ = a * (roll * (1 - 1.1 * hy) - fill);
      const wd = gust * (.35 + .65 * Math.min(1, hy * .6)); let Ux = WIND[0] * wd + vx * wake + dz * side_, Uy = roll * (a * a * 1.1 - .35 + .5 * Math.exp(-(back - long) * (back - long) * 2)), Uz = WIND[2] * wd + vz * wake - dx * side_;
      { const q = stir * (.35 + wake), s1 = Math.sin(1.5 * z + T1), c1 = Math.cos(1.5 * y - T1), s2 = Math.sin(1.5 * x + T1 * .8), c2 = Math.cos(1.5 * z), s3 = Math.sin(1.5 * y + T1), c3 = Math.cos(1.5 * x), e = .55 / (1 + r * 2); Ux += q * (s1 * .6 + c1 * .5 + e * (Math.sin(4.1 * z + T2) + Math.cos(4.1 * y))); Uy += q * (s2 * .45 + c2 * .3 + e * (Math.sin(4.1 * x - T2) + Math.cos(4.1 * z))); Uz += q * (s3 * .5 + c3 * .6 + e * (Math.sin(4.1 * y + T2) + Math.cos(4.1 * x))); }
      let pull = 0; if (jet > .02 && !kind) { const b = rx * bx + rz * bz, q = rx * ax + rz * az; if (b > 1.3 && b < 6 && q > -2.4 && q < 2.4 && ry < 1.6) { const k = pull = jet * step(1.3, 2.0, b) * (1 - step(4, 6, b)), c = q * k * 2.6; Ux -= ax * c; Uz -= az * c; Uy += k * .9 * Math.exp(-q * q * 1.6); } } // two jets side by side use up the air between them, so they lean together, meet behind the bumper and go up
      const drag = 1 - Math.exp(-dt * (kind === 1 ? 4.5 : kind === 2 ? clamp(.36 / r, .8, 3) : clamp(.62 / r, .9, 4.6) + pull * 2.5)); p[o + VX] += (Ux - p[o + VX]) * drag; p[o + VY] += (Uy - p[o + VY]) * drag + p[o + HEAT] * dt * 1.3; p[o + VZ] += (Uz - p[o + VZ]) * drag; p[o + HEAT] *= 1 - Math.min(1, dt * 1.1);
      x += p[o + VX] * dt; y += p[o + VY] * dt; z += p[o + VZ] * dt; r = p[o + R] = Math.sqrt(r * r + p[o + SPREAD] * (1 + .5 * wake) * dt); if (kind === 2) r = p[o + R] = r + .20 * Math.hypot(p[o + VX] - Ux, p[o + VY] - Uy, p[o + VZ] - Uz) * dt; /* a puff thrown into still air takes in a fifth of its way */ p[o + TURN] += p[o + SPIN] * dt / (1 + age); const g = p[o + GY] = ((i + turn) % 3 && age > dt * 2) ? p[o + GY] : f(x, z);
      { const lo = g + Math.min(.42 * r, .5); if (y < lo) { y += (lo - y) * Math.min(1, dt * 14); if (p[o + VY] < 0) p[o + VY] *= .6; } } // it spreads over the road, not into it
      if (kind === 2 && clock < wall.till) { const e = (x - wall.x) * wall.nx + (z - wall.z) * wall.nz, k = .30 * r + .03 - e; if (k > 0 && e > -1.5) { x += wall.nx * k; z += wall.nz * k; const w = p[o + VX] * wall.nx + p[o + VZ] * wall.nz; if (w < 0) { p[o + VX] -= wall.nx * w; p[o + VZ] -= wall.nz * w; p[o + VY] -= w * .30; } } } // dust runs up against the wall and rolls out along it
      const qx = x - cx, qy = y - cy, qz = z - cz, lx = qx * ax + qy * ay + qz * az, ly = qx * ux + qy * uy + qz * uz, lz = qx * bx + qy * by + qz * bz;
      if (age > .12 && lx > -1.6 && lx < 1.6 && lz > -2.9 && lz < 2.9 && ly < 1.7 && ly > .2) { const hx = 1.01 + r * .35, hz = 2.23 + r * .35, top = (Math.abs(lz - .2) < 1.4 ? 1.22 : .90) + r * .3, px = hx - Math.abs(lx), pz = hz - Math.abs(lz), py = top - ly; if (px > 0 && pz > 0 && py > 0) { const k = Math.min(1, dt * 9); if (lz > 0 && ly < .8 && px > pz * .3) { const s = k * pz; x += bx * s; z += bz * s; /* from under the tail it comes out behind */ } else if (px < pz && px < py) { const s = lx < 0 ? -k * px : k * px; x += ax * s; z += az * s; } else if (pz < py) { const s = lz < 0 ? -k * pz : k * pz; x += bx * s; z += bz * s; } else y += k * py; } } // round the body, not through it
      p[o] = x; p[o + 1] = y; p[o + 2] = z;
      const near = lz > 2 ? .0030 * red * step(2, 2.6, lz) / (.07 + (lz - 2.3) * (lz - 2.3) + (ly - .7) * (ly - .7) + Math.max(0, Math.abs(lx) - .7) ** 2) : 0; p[o + RED] = near;
      // the sun and the sky that get through the other puffs and past the car: a sixth of them each frame
      if (p[o + SUN] < 0 || (i + turn) % 6 === 0) { let s = 0, u = 0; for (let j = 0; j < m; j++) { if (j === i) continue; const w = j * F, q = p[w + R], jx = p[w] - x, jy = p[w + 1] - y, jz = p[w + 2] - z, e = q * q; if (jx * jx + jz * jz > 30) continue; const al = jx * S[0] + jy * S[1] + jz * S[2], pp = jx * jx + jy * jy + jz * jz - al * al, t = p[w + SEEN]; if (al > 0 && pp < e) s += t * (1 - pp / e) * Math.min(1, al / q); const h = jx * jx + jz * jz; if (jy > 0 && h < e) u += t * (1 - h / e) * Math.min(1, jy / q); }
        let hit = 0; { const sx = S[0] * ax + S[1] * ay + S[2] * az, sy = S[0] * ux + S[1] * uy + S[2] * uz, sz = S[0] * bx + S[1] * by + S[2] * bz, t = clamp(-(lx * sx + (ly - .6) * sy + lz * sz), 0, 6), mx = Math.abs(lx + sx * t) - .8, my = Math.abs(ly + sy * t - .62) - .5, mz = Math.abs(lz + sz * t) - 2.1; if (t > 0) hit = 1 - step(-.15, .35, Math.max(mx, my, mz)); }
        const a = (.72 * Math.exp(-.55 * s) + .28 * Math.exp(-.10 * s)) * (1 - .8 * hit), b = .35 + .65 * Math.exp(-.30 * u), k = p[o + SUN] < 0 ? 1 : .5; p[o + SUN] = p[o + SUN] < 0 ? a : p[o + SUN] + (a - p[o + SUN]) * k; p[o + SKY] += (b - p[o + SKY]) * k; }
      const t = age / life, out = ly < .75 && lz > -2.2 ? .25 + .75 * step(-.30, .12, Math.max(Math.abs(lx) - .93, lz - 1.70)) : 1, /* still under the car */ tau = p[o + M] / (r * r) * (kind === 1 ? (1 - t) * (1 - t) * Math.min(1, age * 14) : kind === 2 ? out * Math.min(1, .4 + age * 6) * (1 - t) * (1 - .5 * t) : out * Math.min(1, age * 16) * (1 - step(.55, 1, t))); p[o + SEEN] = Math.min(6, tau); if (lz > 1.5 && lz < 16 && ly < 3) { const k = tau * r * r / (4 + lz * lz); mass += k; mid += k * lx / (1 + lz * .5); lit += k * p[o + SUN]; }
      // how far, how much of the picture it takes; right before the eye it fades out
      const ex = x - eye.x, ey = y - eye.y, ez = z - eye.z, d = Math.sqrt(ex * ex + ey * ey + ez * ez); p[o + DIST] = d; const lim = near_(kind, t), see = 1 - step(lim * .22, lim, r / d); let area = 0;
      if (vm && see > 0) { const w = -(vm[2] * x + vm[6] * y + vm[10] * z + vm[14]); if (w > .2) { const sx = (vm[0] * x + vm[4] * y + vm[8] * z + vm[12]) / w * kx, sy = (vm[1] * x + vm[5] * y + vm[9] * z + vm[13]) / w * ky, qx = r / w * kx, qy = r / w * ky; area = Math.max(0, Math.min(1, sx + qx) - Math.max(-1, sx - qx)) * Math.max(0, Math.min(1, sy + qy) - Math.max(-1, sy - qy)) * .19; } }
      const shown = tau * see > .02; if (shown) cover += area; p[o + DIST] = shown ? d : -1;
    }
    n = m; { const most = 1.15 * Smoke.level; full += (cover / most - full) * Math.min(1, dt * 5); big += ((cover > most ? big * most / cover : .36) - big) * Math.min(1, dt * (cover > most ? 16 : .8)); } /* more than the phone can draw: the ones right before the eye, which take the most, go first, and new ones come fewer and thicker */ if (back4) { const k = mass > .001 ? 1 / mass : 0; back4[0] = .30 + .85 * lit * k; back4[1] = clock * 1.1; back4[2] += (mid * k - back4[2]) * Math.min(1, dt * 6); back4[3] += (Math.min(1.5, mass * 1.2) - back4[3]) * Math.min(1, dt * 8); seenBack.setValue(back4); } /* what the driver sees of it in the mirror (cabin.js) */ Smoke.cover = cover; Smoke.count = n;
    if (nb) fly(dt, B, vx, vz); draw(eye, B, vx, vz, 2 / (ky * app.graphicsDevice.height));
  };
  const near_ = (kind, t) => kind === 2 ? Math.max(.5, big * 2.4) : big * (1.15 - .6 * t); // how large a puff may stand before the eye. Thin dust may roll over the bonnet right up to the glass
  // far ones first. The order hardly changes from frame to frame, so putting it right takes few steps
  let last = 0; const vis = new Uint8Array(N);
  function draw(eye, B, vx, vz, px) {
    if (last !== n) { let k = 0; vis.fill(0); for (let i = 0; i < last; i++) if (order[i] < n) { vis[order[i]] = 1; order[k++] = order[i]; } for (let i = 0; i < n; i++) if (!vis[i]) order[k++] = i; last = n; }
    for (let i = 1; i < n; i++) { const a = order[i], d = p[a * F + DIST]; let j = i - 1; while (j >= 0 && p[order[j] * F + DIST] < d) { order[j + 1] = order[j]; j--; } order[j + 1] = a; }
    let c = 0; if (Smoke.level > .5) for (let i = 0; i < n && c < SH; i++) { const o = i * F, r = p[o + R], d = p[o + DIST]; if (p[o + LIFE] < 1.6 || p[o + KIND] === 1 || p[o + SEEN] < .1 || d < 0 || d > 40) continue; const q = c++ * 12; data[q] = p[o]; data[q + 1] = p[o + 1]; data[q + 2] = p[o + 2]; data[q + 3] = r * 1.25; data[q + 5] = -1; data[q + 6] = Math.min(1.2, p[o + SEEN] * .38) * step(.15, .6, p[o + AGE]) * p[o + SUN]; data[q + 10] = p[o + GY]; } // shadows first, then the puffs
    for (let i = 0; i < n; i++) { const o = order[i] * F, d = p[o + DIST]; if (d < 0) break; const q = c++ * 12, r = p[o + R], t = p[o + AGE] / p[o + LIFE], dusty = p[o + KIND] === 2, most = dusty ? 1.4 + 2 * step(.06, .26, p[o + AGE]) : 4, up = dusty ? .58 + .42 * step(0, .45, p[o + AGE]) : 1, /* dust never hides what is behind it, and comes out of the shade under the car */ tau = most * (1 - Math.exp(-p[o + SEEN] / most)) * (1 - step(near_(p[o + KIND], t) * .22, near_(p[o + KIND], t), r / d)); data[q] = p[o]; data[q + 1] = p[o + 1]; data[q + 2] = p[o + 2]; data[q + 3] = r; data[q + 4] = p[o + TURN]; data[q + 5] = p[o + KIND] === 2 ? p[o + LOOK] : p[o + LOOK] + Math.min(.99, p[o + RED]); data[q + 6] = tau * 1.25; data[q + 7] = (1 - t) * (1 - t); data[q + 8] = p[o + SUN] * up; data[q + 9] = p[o + SKY] * up; data[q + 10] = p[o + GY]; data[q + 11] = p[o + SPIN] * 7.3 + p[o + AGE] * .05; }
    if (nb) c = small(c, eye, vx, vz, px);
    mi.instancingCount = c; mi.visible = c > 0; Smoke.drawn = c; if (!c) return; vb.unlock(0, c * 48);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) inv[j * 4 + i] = B[i * 4 + j]; inv[15] = 1; const x = eye.x - B[12], y = eye.y - B[13], z = eye.z - B[14]; for (let i = 0; i < 3; i++) eyeC[i] = x * B[i * 4] + y * B[i * 4 + 1] + z * B[i * 4 + 2];
  }
}
