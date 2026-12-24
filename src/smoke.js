// Smoke: what the tyres give off in a slide, and the vapour from tail pipes on a cool December afternoon. All of it in one draw; the rubber left on the road is another.
//   Smoke.init(app)                       once, before the shaders are warmed up
//   Smoke.step(dt, car, body, eye, cars)  car = the player's Car, body = its entity (its frame: ground at y 0, -z ahead), cars = Sim.cars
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
  const order = new Uint16Array(N), SH = 40, data = new Float32Array((N + SH) * 12), WIND = [.55, 0, .34], BIG = /^(boxtruck|stepvan|garbage|bus|coach)$/;
  const OUTLETS = { at: [[-.338, .388, 2.222], [.338, .388, 2.222]], dir: [0, .02, 1], r: .084 }; // the tail pipes in the car's frame, unless main.js says otherwise (Smoke.outlets)
  let big = .36, app, mi, vb, n = 0, rnd = 7, clock = 0, turn = 0, full = 0, owe = 0, was = 0, jet = 0, shift; const rand = () => (rnd = rnd * 16807 % 2147483647) / 2147483647, clamp = (v, a, b) => v < a ? a : v > b ? b : v, step = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
  Smoke.level = 1; Smoke.surf = [35, 35, 35, 35]; Smoke.pipe = 30; Smoke.clear = () => { n = 0; Smoke.surf.fill(35); }; const due = [0, 0, 0, 0], at0 = new Float32Array(12), W = new Float32Array(3), H = new Float32Array(3), inv = new Float32Array(16), eyeC = new Float32Array(3);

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
    varying vec3 vRay; varying vec3 vRayC; varying vec2 vU; varying float vSun; flat varying vec4 vP; flat varying vec3 vL; flat varying vec3 vT; flat varying vec4 vK; flat varying vec3 vAmT; flat varying vec3 vAmS; flat varying vec4 vFog; flat varying vec2 vRed;
    void main(void) {
      if (aB.y < -0.5) { // the shadow of a puff on the road, drawn out by the low sun
        vec3 g = vec3(aA.x, aC.z, aA.z) - vec3(sky_L.x, 0.0, sky_L.z) / sky_L.y * (aA.y - aC.z); vec2 h = normalize(sky_L.xz); g.xz += (h * aPosition.x / sky_L.y + vec2(-h.y, h.x) * aPosition.y) * aA.w; vU = aPosition.xy; vP = vec4(aA.w, aB.z, 0.0, -1.0); vSun = skyFarSun(g + vec3(0.0, 0.2, 0.0), vec3(0.0)); vRay = vRayC = vL = vT = vAmT = vAmS = vec3(0.0); vK = vFog = vec4(0.0); vRed = vec2(0.0);
        gl_Position = matrix_viewProjection * vec4(g.x, g.y + 0.03, g.z, 1.0); gl_Position.z -= 0.0004 * gl_Position.w; return;
      }
      vec3 C = aA.xyz, w = view_position - C; float R = aA.w, d = length(w); w /= d; vec3 r = normalize(vec3(w.z, 0.0, -w.x)), u = cross(w, r); float c = cos(aB.x), s = sin(aB.x), sort = floor(aB.y / 16.0), look = floor(aB.y) - 16.0 * sort, f = look > 3.5 ? -1.0 : 1.0;
      vec3 ex = (r * c + u * s) * f, ey = u * c - r * s, P = C + (ex * aPosition.x + ey * aPosition.y) * R; vU = aPosition.xy * 0.88; vRay = P - view_position; vRayC = mat3(sm_car) * vRay;
      vP = vec4(R, aB.z, aC.z, look > 3.5 ? look - 4.0 : look); vRed = vec2(fract(aB.y), sort); /* sort: 0 smoke, 1 dust, 2 flame */ vL = vec3(dot(sky_L, ex), dot(sky_L, ey), dot(sky_L, w)); vT = vec3(ex.y, ey.y, w.y);
      vSun = skyFarSun(P + vec3(0.0, 0.15, 0.0), vec3(0.0)) * aC.x; float m = dot(sky_L, -w); vK = vec4(0.25 * (0.80 * 0.64 / pow(1.36 - 1.2 * m, 1.5) + 0.20 * 0.91 / pow(1.09 + 0.6 * m, 1.5)), aB.w, aC.w, d); // light scattered once: mostly onward, a little back
      vec3 o = vec3(C.x, max(C.y, aC.z + 0.3), C.z); vAmT = cityLight(o, vec3(0.0, 1.0, 0.0)) * aC.y; vAmS = cityLight(o, normalize(vec3(w.x, 0.001, w.z))) * mix(0.6, 1.0, aC.y); vFog = vec4(skyHaze(-w), exp(-d * sky_sun.w));
      // the plate lies in the front part of the puff and never below the road; only its depth moves, not its place in the picture
      gl_Position = matrix_viewProjection * vec4(P, 1.0); vec3 q = vRay * max(0.15, 1.0 - 0.45 * R / d); float y = view_position.y - aC.z - 0.02; if (y > 0.0 && q.y < -y) q *= y / -q.y; vec4 g = matrix_viewProjection * vec4(view_position + q, 1.0); gl_Position.z = g.z / g.w * gl_Position.w;
    }`;
  const FS = `
    #include "gammaPS"
    #include "tonemappingPS"
    uniform sampler2D sm_a; uniform sampler2D sm_b; uniform sampler2D gd_noise; uniform vec3 view_position; uniform vec3 sky_sunRGB; uniform vec3 sm_eye;
    varying vec3 vRay; varying vec3 vRayC; varying vec2 vU; varying float vSun; flat varying vec4 vP; flat varying vec3 vL; flat varying vec3 vT; flat varying vec4 vK; flat varying vec3 vAmT; flat varying vec3 vAmS; flat varying vec4 vFog; flat varying vec2 vRed;
    vec2 box(vec3 d, vec3 c, vec3 h) { vec3 m = 1.0 / d, a = m * (sm_eye - c), k = abs(m) * h, u = -a - k, v = -a + k; float t = max(max(u.x, u.y), u.z), o = min(min(v.x, v.y), v.z); return t > o || t < 0.0 ? vec2(1e4, 0.0) : vec2(t, o - t); } // where the ray meets it, and how long it stays inside
    void main(void) {
      if (vP.w < -0.5) { float q = max(0.0, 1.0 - dot(vU, vU)), a = (1.0 - exp(-vP.y * q * q)) * 0.50 * vSun; if (a < 0.004) discard; gl_FragColor = vec4(vec3(0.010, 0.012, 0.018) * a, a); return; }
      if (vRed.y > 1.5) { float q = max(0.0, 1.0 - dot(vU, vU) * 1.29); gl_FragColor = vec4(gammaCorrectOutput(toneMap(mix(vec3(0.9, 0.35, 0.08), vec3(1.5, 1.3, 1.6), q) * q * q * vP.y)) , 0.0); return; }
      float R = vP.x * 1.136, l = length(vRay), young = vK.y; vec3 d = vRay / l;
      vec4 e = texture2D(gd_noise, vU * (0.10 + 0.10 * R) + vK.zz * vec2(1.0, 0.618)); vec2 q = vU + (e.rg - 0.5) * (0.34 - 0.22 * young); // eddies pull the picture about, more and more
      float rr = dot(q, q); if (rr > 0.98) discard; vec2 t = q * vec2(0.4844, 0.4844) * 0.5 + 0.25 + 0.5 * vec2(mod(vP.w, 2.0), floor(vP.w * 0.5)); vec4 A = texture2D(sm_a, t), B = texture2D(sm_b, t); // a: right, left, top, thickness; b: bottom, front, back, nearness
      float fine = texture2D(gd_noise, vU * (0.42 + 0.30 * R) + e.ba * 0.05 - vK.zz * vec2(0.7, 1.3)).b, D = max(0.0, A.a * (0.72 + 0.56 * fine) - (1.0 - young) * 0.30 * (1.0 - fine)) ;
      // how much of the puff lies before the road and the car
      float h = R * sqrt(1.0 - rr) * 0.9, t0 = l - h * (0.55 + 0.45 * (B.a * 2.0 - 1.0)), t1 = l + h, far = min(d.y < -0.002 ? (vP.z - view_position.y) / d.y : 1e4, 1e4); vec3 dc = normalize(vRayC);
      vec2 b1 = box(dc, vec3(0.0, 0.45, 0.0), vec3(0.93, 0.31, 2.20)), b2 = box(dc, vec3(0.0, 0.93, 0.38), vec3(0.55, 0.22, 0.90)); float car = min(b1.x, b2.x) - 0.10, met = smoothstep(0.0, 0.45, max(b1.y, b2.y)); /* two boxes as large as the body; at their corners the smoke thins out instead of being cut */ float part = clamp((far - t0) / (t1 - t0), 0.0, 1.0); part = mix(part, mix(clamp((min(far, car) - t0) / (t1 - t0), 0.0, 1.0), part, smoothstep(0.3, 0.7, l - 0.45 * vP.x - car)), met); /* what is wholly behind the car, or seen through its windows, is left to the depth test */ part *= smoothstep(0.25, 1.4, t0);
      float tau = vP.y * D * part, a = 1.0 - exp(-tau); if (a < 0.004) discard;
      vec3 w = vL * vL, v = vT * vT; A.rgb *= A.rgb; B.rgb *= B.rgb; float sun = 1.56 * dot(w, vec3(vL.x > 0.0 ? A.r : A.g, vL.y > 0.0 ? A.b : B.r, vL.z > 0.0 ? B.g : B.b)), top = 1.56 * dot(v, vec3(vT.x > 0.0 ? A.r : A.g, vT.y > 0.0 ? A.b : B.r, vT.z > 0.0 ? B.g : B.b));
      float k = 1.0 - exp(-0.9 * vP.y * A.a); sun = mix(vK.x, sun * 0.80 + vK.x * 0.35 * (1.0 - a), k); // thin smoke scatters light once, thick smoke many times
      vec3 c = 0.90 * (sky_sunRGB * (vSun * sun) + (vAmT * mix(0.45, top, k) * 0.66 + vAmS * 0.42) * vec3(0.985, 1.0, 1.02)) * mix(vec3(1.0), vec3(0.50, 0.40, 0.27), vRed.y) + vRed.x * vec3(2.4, 0.16, 0.10);
      c = mix(vFog.rgb, c, vFog.a); gl_FragColor = vec4((gammaCorrectOutput(toneMap(c)) + (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0) * a, a);
    }`;
  Smoke.init = (a, keep) => {
    app = a; const dev = app.graphicsDevice; seenBack = dev.scope.resolve('cb_smoke'); back4 = new Float32Array(4); seenBack.setValue(back4); const tex = name => new pc.Texture(dev, { name, width: 256, height: 256, format: pc.PIXELFORMAT_RGBA8, mipmaps: true, minFilter: pc.FILTER_LINEAR_MIPMAP_LINEAR, magFilter: pc.FILTER_LINEAR, addressU: pc.ADDRESS_CLAMP_TO_EDGE, addressV: pc.ADDRESS_CLAMP_TO_EDGE }), A = tex('smoke a'), B = tex('smoke b');
    { const im = new Image(); im.onload = () => { const c = document.createElement('canvas'); c.width = 256; c.height = 768; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0); const s = g.getImageData(0, 0, 256, 768).data, L = 256 * 256 * 4, a = new Uint8Array(L), b = new Uint8Array(L); c.width = 0; for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) { const i = ((255 - y) * 256 + x) * 4, o = (y * 256 + x) * 4; a[o] = s[i]; a[o + 1] = s[i + 1]; a[o + 2] = s[i + 2]; a[o + 3] = s[i + 2 * L]; b[o] = s[i + L]; b[o + 1] = s[i + L + 1]; b[o + 2] = s[i + L + 2]; b[o + 3] = s[i + 2 * L + 1]; } for (const [t, d] of [[A, a], [B, b]]) { t.lock().set(d); t.unlock(); } Smoke.ready = true; }; im.src = Smoke.puffs; Smoke.puffs = null; }
    const m = new pc.ShaderMaterial({ uniqueName: 'smoke' + (keep || ''), attributes: { aPosition: pc.SEMANTIC_POSITION, aA: pc.SEMANTIC_ATTR11, aB: pc.SEMANTIC_ATTR12, aC: pc.SEMANTIC_ATTR14 }, vertexGLSL: VS(), fragmentGLSL: FS }); m.blendType = pc.BLEND_PREMULTIPLIED; m.depthWrite = false; m.cull = pc.CULLFACE_NONE; m.setParameter('sm_a', A); m.setParameter('sm_b', B); m.setParameter('gd_noise', Ground.tex.noise); m.update(); Smoke.mat = m;
    const mesh = new pc.Mesh(dev), V = [], I = []; for (let i = 0; i < 8; i++) { const a = (i + .5) * Math.PI / 4, k = .98 / Math.cos(Math.PI / 8); V.push(Math.cos(a) * k, Math.sin(a) * k, 0); if (i > 1) I.push(0, i - 1, i); } mesh.setPositions(V); mesh.setIndices(I); mesh.update();
    vb = new pc.VertexBuffer(dev, new pc.VertexFormat(dev, [pc.SEMANTIC_ATTR11, pc.SEMANTIC_ATTR12, pc.SEMANTIC_ATTR14].map(semantic => ({ semantic, components: 4, type: pc.TYPE_FLOAT32 }))), N + SH, { usage: pc.BUFFER_DYNAMIC, data }); mi = new pc.MeshInstance(mesh, m); mi.setInstancing(vb); mi.instancingCount = 0; mi.cull = false; mi.drawBucket = 100; /* after all other glass and glow */ m.setParameter('sm_car', inv); m.setParameter('sm_eye', eyeC);
    const e = new pc.Entity('smoke'); e.addComponent('render', { meshInstances: [mi], castShadows: false, receiveShadows: false }); app.root.addChild(e); Smoke.mi = mi; Smoke.ent = e; marks(keep || ''); for (let i = 0; i < N; i++) order[i] = i;
  };

  // ---------- rubber on the road: one short piece of ribbon for each hand's breadth that a tyre slides, all in one draw. How dark it is follows from the energy lost on each
  // metre, how wide from the tyre and the angle it slides at. The dark lies on the road's stones like a thin coat, so it only takes light away: sun, shade and paint stay what they are.
  // When all pieces are used the oldest are taken again, and fade out before their turn comes.
  const Q = 1500, RUB = new Float32Array(Q * 16), last4 = [0, 1, 2, 3].map(() => ({ on: false, x: 0, y: 0, z: 0, nx: 0, nz: 0, a: 0, w: 0, s: 0, q: -1 })); let rubV, rubMi, rubber, head = 0;
  const RVS = `
    attribute vec3 aPosition; attribute vec4 aA; attribute vec4 aB; attribute vec4 aC; attribute vec4 aD; uniform mat4 matrix_viewProjection; uniform vec3 view_position; uniform float rb_head; varying vec4 vR; varying vec2 vG;
    void main(void) { bool b = aPosition.x > 0.5; vec4 e = b ? aB : aA; vec2 n = b ? aC.zw : aC.xy; float w = b ? aD.y : aD.x, age = mod(rb_head - float(gl_InstanceID) - 1.0 + ${Q}.0, ${Q}.0) / ${Q}.0; vec3 P = vec3(e.x + n.x * aPosition.y * w * 1.12, e.y + 0.012, e.z + n.y * aPosition.y * w * 1.12), v = P - view_position; float d = length(v);
      vR = vec4(aPosition.y * 1.12, e.w, (b ? aD.w : aD.z) * (1.0 - smoothstep(0.85, 1.0, age)) * (1.0 - smoothstep(70.0, 110.0, d)), w); vG = P.xz; gl_Position = matrix_viewProjection * vec4(view_position + v * 0.996, 1.0); }`; // a little nearer to the eye than the road, so the two never fight
  const RFS = `
    varying vec4 vR; varying vec2 vG; uniform sampler2D gd_noise;
    void main(void) {
      float u = vR.x, f = min(1.0, fwidth(u) * 1.5), a = vR.z, edge = 1.0 - smoothstep(0.66 - f, 1.06 + f, abs(u) + (texture2D(gd_noise, vec2(vR.y * 0.21, u * 0.1)).b - 0.5) * 0.12); edge *= edge * (3.0 - 2.0 * edge);
      float streak = texture2D(gd_noise, vec2(u * vR.w * 2.6 + 0.37, vR.y * 0.021)).b, fine = texture2D(gd_noise, vec2(u * vR.w * 9.0, vR.y * 0.10)).b, stone = texture2D(gd_noise, vG * 1.7).a, blot = texture2D(gd_noise, vG * 0.21).r;
      float rib = 0.5 + 0.5 * cos(u * 12.0); a *= edge * (0.52 + 0.75 * streak) * (0.78 + 0.44 * fine) * mix(1.0, 0.82 + 0.18 * rib, 1.0 - f) * (0.80 + 0.40 * blot) * (0.84 + 0.18 * u * u);
      a = clamp(a * 1.12 - (1.0 - stone) * 0.16 * (1.0 - a), 0.0, 0.74); if (a < 0.006) discard; gl_FragColor = vec4(vec3(0.010, 0.010, 0.011) * a, a);
    }`;
  function marks(tag) {
    const dev = app.graphicsDevice, m = new pc.ShaderMaterial({ uniqueName: 'rubber' + tag, attributes: { aPosition: pc.SEMANTIC_POSITION, aA: pc.SEMANTIC_ATTR11, aB: pc.SEMANTIC_ATTR12, aC: pc.SEMANTIC_ATTR14, aD: pc.SEMANTIC_ATTR15 }, vertexGLSL: RVS, fragmentGLSL: RFS }); m.blendType = pc.BLEND_PREMULTIPLIED; m.depthWrite = false; m.cull = pc.CULLFACE_NONE; m.setParameter('gd_noise', Ground.tex.noise); m.setParameter('rb_head', 0); m.depthBias = m.slopeDepthBias = -4; m.update(); rubber = m; /* the paint on the road has -2 */
    const mesh = new pc.Mesh(dev); mesh.setPositions([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]); mesh.setIndices([0, 1, 2, 0, 2, 3]); mesh.update(); rubV = new pc.VertexBuffer(dev, pc.VertexFormat.getDefaultInstancingFormat(dev), Q, { usage: pc.BUFFER_DYNAMIC, data: RUB }); rubMi = new pc.MeshInstance(mesh, m); rubMi.setInstancing(rubV); rubMi.instancingCount = 0; rubMi.visible = false; rubMi.cull = false; rubMi.drawBucket = 126; /* after the painted lines, before the smoke */
    const e = new pc.Entity('tracks'); e.addComponent('render', { meshInstances: [rubMi], castShadows: false, receiveShadows: false }); app.root.addChild(e); Smoke.rub = e;
  }
  let used = 0; const O3 = [0, 0, 0], H3 = [0, 0, 0], V3 = [0, 0, 0];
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
    if (any) { rubMi.instancingCount = used; rubMi.visible = true; rubber.setParameter('rb_head', head); }
  }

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

  // ---------- one step
  Smoke.step = (dt, car, body, eye, cars) => {
    if (!mi || !dt) return; clock += dt; const B = body.getWorldTransform().data, v = car.v, vx = v ? v[0] : 0, vz = v ? v[2] : 0, sp = Math.hypot(vx, vz); jet = clamp((car.over || 0) / 11, 0, 1) * (1 - step(3, 9, sp)); tracks(car); tyres(dt, car, B, vx, vz); pipes(dt, car, B, vx, vz, cars, eye);
    // the car's frame: across, up, behind. The wake lies along the way the car moves, not along its body, and is as wide as the car looks from ahead
    const ax = B[0], ay = B[1], az = B[2], ux = B[4], uy = B[5], uz = B[6], bx = B[8], by = B[9], bz = B[10], cx = B[12], cy = B[13], cz = B[14], dx = sp > .5 ? vx / sp : -bx, dz = sp > .5 ? vz / sp : -bz, cs = Math.abs(dx * bx + dz * bz), sn = Math.abs(dx * ax + dz * az), wide = 1.02 * cs + 2.2 * sn, long = 2.22 * cs + 1.02 * sn, S = Sky.sunDir, red = car.braking ? 1 : .1;
    const f = car.w.ground, gust = 1 + .5 * Math.sin(clock * .7) + .3 * Math.sin(clock * 1.9 + 1), curl = Math.min(3, sp * .18), stir = .32 + Math.min(1.5, sp * .085), T1 = clock * 1.1, T2 = clock * 2.3; let m = n, mass = 0, mid = 0, lit = 0; turn = (turn + 1) % 6;
    const cam = app.systems.camera.cameras[0], vm = cam ? cam.viewMatrix.data : null, ky = cam ? 1 / Math.tan(cam.fov * .00872665) : 1, kx = ky / (app.graphicsDevice.width / app.graphicsDevice.height); let cover = 0;
    for (let i = 0; i < m; i++) {
      const o = i * F, age = p[o + AGE] += dt, life = p[o + LIFE]; if (age >= life) { m--; if (i < m) { p.copyWithin(o, m * F, m * F + F); i--; } continue; }
      let x = p[o], y = p[o + 1], z = p[o + 2], r = p[o + R]; const kind = p[o + KIND];
      // air: wind that grows with height, the wake, two rollers behind the car's corners, eddies of two sizes
      const rx = x - cx, ry = y - cy, rz = z - cz, back = -(rx * dx + rz * dz), acr = rx * dz - rz * dx, hy = Math.max(0, ry), a = clamp(acr / wide, -2, 2), wake = sp > .5 && back > -long ? Math.exp(-Math.max(0, back - long) * .22) * Math.exp(-a * a * .8 - hy * hy * .45) * (back > long ? .74 : .40) : 0, roll = curl * wake, fill = back > long - .3 ? sp * .45 * wake * Math.exp(-(back - long) * (back - long) * .10) : 0, side_ = a * (roll * (1 - 1.1 * hy) - fill);
      const wd = gust * (.35 + .65 * Math.min(1, hy * .6)); let Ux = WIND[0] * wd + vx * wake + dz * side_, Uy = roll * (a * a * 1.1 - .35 + .5 * Math.exp(-(back - long) * (back - long) * 2)), Uz = WIND[2] * wd + vz * wake - dx * side_;
      { const q = stir * (.35 + wake), s1 = Math.sin(1.5 * z + T1), c1 = Math.cos(1.5 * y - T1), s2 = Math.sin(1.5 * x + T1 * .8), c2 = Math.cos(1.5 * z), s3 = Math.sin(1.5 * y + T1), c3 = Math.cos(1.5 * x), e = .55 / (1 + r * 2); Ux += q * (s1 * .6 + c1 * .5 + e * (Math.sin(4.1 * z + T2) + Math.cos(4.1 * y))); Uy += q * (s2 * .45 + c2 * .3 + e * (Math.sin(4.1 * x - T2) + Math.cos(4.1 * z))); Uz += q * (s3 * .5 + c3 * .6 + e * (Math.sin(4.1 * y + T2) + Math.cos(4.1 * x))); }
      let pull = 0; if (jet > .02 && !kind) { const b = rx * bx + rz * bz, q = rx * ax + rz * az; if (b > 1.3 && b < 6 && q > -2.4 && q < 2.4 && ry < 1.6) { const k = pull = jet * step(1.3, 2.0, b) * (1 - step(4, 6, b)), c = q * k * 2.6; Ux -= ax * c; Uz -= az * c; Uy += k * .9 * Math.exp(-q * q * 1.6); } } // two jets side by side use up the air between them, so they lean together, meet behind the bumper and go up
      const drag = 1 - Math.exp(-dt * (kind ? 4.5 : clamp(.62 / r, .9, 4.6) + pull * 2.5)); p[o + VX] += (Ux - p[o + VX]) * drag; p[o + VY] += (Uy - p[o + VY]) * drag + p[o + HEAT] * dt * 1.3; p[o + VZ] += (Uz - p[o + VZ]) * drag; p[o + HEAT] *= 1 - Math.min(1, dt * 1.1);
      x += p[o + VX] * dt; y += p[o + VY] * dt; z += p[o + VZ] * dt; r = p[o + R] = Math.sqrt(r * r + p[o + SPREAD] * (1 + .5 * wake) * dt); p[o + TURN] += p[o + SPIN] * dt / (1 + age); const g = p[o + GY] = ((i + turn) % 3 && age > dt * 2) ? p[o + GY] : f(x, z);
      { const lo = g + Math.min(.42 * r, .5); if (y < lo) { y += (lo - y) * Math.min(1, dt * 14); if (p[o + VY] < 0) p[o + VY] *= .6; } } // it spreads over the road, not into it
      const qx = x - cx, qy = y - cy, qz = z - cz, lx = qx * ax + qy * ay + qz * az, ly = qx * ux + qy * uy + qz * uz, lz = qx * bx + qy * by + qz * bz;
      if (age > .12 && lx > -1.6 && lx < 1.6 && lz > -2.9 && lz < 2.9 && ly < 1.7 && ly > .2) { const hx = 1.01 + r * .35, hz = 2.23 + r * .35, top = (Math.abs(lz - .2) < 1.4 ? 1.22 : .90) + r * .3, px = hx - Math.abs(lx), pz = hz - Math.abs(lz), py = top - ly; if (px > 0 && pz > 0 && py > 0) { const k = Math.min(1, dt * 9); if (lz > 0 && ly < .8 && px > pz * .3) { const s = k * pz; x += bx * s; z += bz * s; /* from under the tail it comes out behind */ } else if (px < pz && px < py) { const s = lx < 0 ? -k * px : k * px; x += ax * s; z += az * s; } else if (pz < py) { const s = lz < 0 ? -k * pz : k * pz; x += bx * s; z += bz * s; } else y += k * py; } } // round the body, not through it
      p[o] = x; p[o + 1] = y; p[o + 2] = z;
      const near = lz > 2 ? .0030 * red * step(2, 2.6, lz) / (.07 + (lz - 2.3) * (lz - 2.3) + (ly - .7) * (ly - .7) + Math.max(0, Math.abs(lx) - .7) ** 2) : 0; p[o + RED] = near;
      // the sun and the sky that get through the other puffs and past the car: a sixth of them each frame
      if (p[o + SUN] < 0 || (i + turn) % 6 === 0) { let s = 0, u = 0; for (let j = 0; j < m; j++) { if (j === i) continue; const w = j * F, q = p[w + R], jx = p[w] - x, jy = p[w + 1] - y, jz = p[w + 2] - z, e = q * q; if (jx * jx + jz * jz > 30) continue; const al = jx * S[0] + jy * S[1] + jz * S[2], pp = jx * jx + jy * jy + jz * jz - al * al, t = p[w + SEEN]; if (al > 0 && pp < e) s += t * (1 - pp / e) * Math.min(1, al / q); const h = jx * jx + jz * jz; if (jy > 0 && h < e) u += t * (1 - h / e) * Math.min(1, jy / q); }
        let hit = 0; { const sx = S[0] * ax + S[1] * ay + S[2] * az, sy = S[0] * ux + S[1] * uy + S[2] * uz, sz = S[0] * bx + S[1] * by + S[2] * bz, t = clamp(-(lx * sx + (ly - .6) * sy + lz * sz), 0, 6), mx = Math.abs(lx + sx * t) - .8, my = Math.abs(ly + sy * t - .62) - .5, mz = Math.abs(lz + sz * t) - 2.1; if (t > 0) hit = 1 - step(-.15, .35, Math.max(mx, my, mz)); }
        const a = (.72 * Math.exp(-.55 * s) + .28 * Math.exp(-.10 * s)) * (1 - .8 * hit), b = .35 + .65 * Math.exp(-.30 * u), k = p[o + SUN] < 0 ? 1 : .5; p[o + SUN] = p[o + SUN] < 0 ? a : p[o + SUN] + (a - p[o + SUN]) * k; p[o + SKY] += (b - p[o + SKY]) * k; }
      const t = age / life, out = ly < .75 && lz > -2.2 ? .25 + .75 * step(-.30, .12, Math.max(Math.abs(lx) - .93, lz - 1.70)) : 1, /* still under the car */ tau = p[o + M] / (r * r) * (kind ? 1 : out) * (kind ? (1 - t) * (1 - t) * Math.min(1, age * 14) : Math.min(1, age * 16) * (1 - step(.55, 1, t))); p[o + SEEN] = Math.min(6, tau); if (lz > 1.5 && lz < 16 && ly < 3) { const k = tau * r * r / (4 + lz * lz); mass += k; mid += k * lx / (1 + lz * .5); lit += k * p[o + SUN]; }
      // how far, how much of the picture it takes; right before the eye it fades out
      const ex = x - eye.x, ey = y - eye.y, ez = z - eye.z, d = Math.sqrt(ex * ex + ey * ey + ez * ez); p[o + DIST] = d; const lim = big * (1.15 - .6 * t), see = 1 - step(lim * .22, lim, r / d); let area = 0;
      if (vm && see > 0) { const w = -(vm[2] * x + vm[6] * y + vm[10] * z + vm[14]); if (w > .2) { const sx = (vm[0] * x + vm[4] * y + vm[8] * z + vm[12]) / w * kx, sy = (vm[1] * x + vm[5] * y + vm[9] * z + vm[13]) / w * ky, qx = r / w * kx, qy = r / w * ky; area = Math.max(0, Math.min(1, sx + qx) - Math.max(-1, sx - qx)) * Math.max(0, Math.min(1, sy + qy) - Math.max(-1, sy - qy)) * .19; } }
      const shown = tau * see > .02; if (shown) cover += area; p[o + DIST] = shown ? d : -1;
    }
    n = m; { const most = 1.15 * Smoke.level; full += (cover / most - full) * Math.min(1, dt * 5); big += ((cover > most ? big * most / cover : .36) - big) * Math.min(1, dt * (cover > most ? 16 : .8)); } /* more than the phone can draw: the ones right before the eye, which take the most, go first, and new ones come fewer and thicker */ if (back4) { const k = mass > .001 ? 1 / mass : 0; back4[0] = .30 + .85 * lit * k; back4[1] = clock * 1.1; back4[2] += (mid * k - back4[2]) * Math.min(1, dt * 6); back4[3] += (Math.min(1.5, mass * 1.2) - back4[3]) * Math.min(1, dt * 8); seenBack.setValue(back4); } /* what the driver sees of it in the mirror (cabin.js) */ Smoke.cover = cover; Smoke.count = n;
    draw(eye, B);
  };
  // far ones first. The order hardly changes from frame to frame, so putting it right takes few steps
  let last = 0; const vis = new Uint8Array(N);
  function draw(eye, B) {
    if (last !== n) { let k = 0; vis.fill(0); for (let i = 0; i < last; i++) if (order[i] < n) { vis[order[i]] = 1; order[k++] = order[i]; } for (let i = 0; i < n; i++) if (!vis[i]) order[k++] = i; last = n; }
    for (let i = 1; i < n; i++) { const a = order[i], d = p[a * F + DIST]; let j = i - 1; while (j >= 0 && p[order[j] * F + DIST] < d) { order[j + 1] = order[j]; j--; } order[j + 1] = a; }
    let c = 0; if (Smoke.level > .5) for (let i = 0; i < n && c < SH; i++) { const o = i * F, r = p[o + R], d = p[o + DIST]; if (p[o + LIFE] < 2 || p[o + KIND] || p[o + SEEN] < .1 || d < 0 || d > 40) continue; const q = c++ * 12; data[q] = p[o]; data[q + 1] = p[o + 1]; data[q + 2] = p[o + 2]; data[q + 3] = r * 1.25; data[q + 5] = -1; data[q + 6] = Math.min(1.2, p[o + SEEN] * .38) * step(.15, .6, p[o + AGE]) * p[o + SUN]; data[q + 10] = p[o + GY]; } // shadows first, then the puffs
    for (let i = 0; i < n; i++) { const o = order[i] * F, d = p[o + DIST]; if (d < 0) break; const q = c++ * 12, r = p[o + R], t = p[o + AGE] / p[o + LIFE], tau = Math.min(9, p[o + SEEN]) * (1 - step(big * (1.15 - .6 * t) * .22, big * (1.15 - .6 * t), r / d)); data[q] = p[o]; data[q + 1] = p[o + 1]; data[q + 2] = p[o + 2]; data[q + 3] = r; data[q + 4] = p[o + TURN]; data[q + 5] = p[o + LOOK] + Math.min(.99, p[o + RED]); data[q + 6] = tau * 1.25; data[q + 7] = (1 - t) * (1 - t); data[q + 8] = p[o + SUN]; data[q + 9] = p[o + SKY]; data[q + 10] = p[o + GY]; data[q + 11] = p[o + SPIN] * 7.3 + p[o + AGE] * .05; }
    mi.instancingCount = c; mi.visible = c > 0; Smoke.drawn = c; if (!c) return; vb.unlock(0, c * 48);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) inv[j * 4 + i] = B[i * 4 + j]; inv[15] = 1; const x = eye.x - B[12], y = eye.y - B[13], z = eye.z - B[14]; for (let i = 0; i < 3; i++) eyeC[i] = x * B[i * 4] + y * B[i * 4 + 1] + z * B[i * 4 + 2];
  }
}
