// Smoke: what comes out of tail pipes on a cool December afternoon, and tire smoke. One mesh of soft puffs, one draw.
//   Smoke.init(app)                       once, before the shaders are warmed up
//   Smoke.step(dt, car, body, eye, cars)  car = the player's Car, body = its entity (the pipes are given in its frame), cars = Sim.cars
// Mostly water vapour: thick and slow at idle, thrown out by the throttle and by gear changes, gone at speed. It is lit and shaded like everything else.
const Smoke = {}; window.Smoke = Smoke;
{
  const N = 210, PIPES = [[-.35, .385, 2.27], [.35, .385, 2.27]], WIND = [.42, .05, .26], p = new Float32Array(N * 14); // x y z  vx vy vz  age life  size0 size1  alpha  grey  turn  spin
  const pos = new Float32Array(N * 12), col = new Uint8Array(N * 16), GAS = /^(pickup|van|suv|boxy|boxtruck|stepvan|garbage|foodtruck|bus|coach|hatch)$/, BIG = /^(boxtruck|stepvan|garbage|bus|coach)$/;
  let mesh, mi, next = 0, rnd = 7, owe = 0, was = 0, shift = 0, tyre = 0, alive = 0; const R = () => (rnd = rnd * 16807 % 2147483647) / 2147483647, tmp = [], v = { x: 0, y: 0, z: 0 };
  function puff(x, y, z, vx, vy, vz, life, s0, s1, a, g) { const o = next * 14; next = (next + 1) % N; p.set([x, y, z, vx, vy, vz, 0, life, s0, s1, a, g, R() * 6.28, (R() - .5) * 1.4], o); }
  // Rubber on the road: the last few dozen metres of each rear wheel's slide, as dark strips just above the ground. They fade towards the ends and the oldest pieces are used again.
  const Q = 420, tp = new Float32Array(Q * 12), tc = new Uint8Array(Q * 16), end = [null, null]; let track = null, trackMi, tn = 0;
  function tracks(car, burn) {
    let fresh = false; for (const k of [0, 1]) { const w = car.wheels[2 + k], r = car.rot([w.x, 0, w.z]), x = car.p[0] + r[0], z = car.p[2] + r[2], a = w.on ? burn * 105 : 0, e = end[k]; if (a < 4 || !w.on) { end[k] = null; continue; } if (!e) { end[k] = { x, z, l: null, a: 0 }; continue; }
      const dx = x - e.x, dz = z - e.z, d = Math.hypot(dx, dz); if (d < .28) continue; if (d > 3) { end[k] = null; continue; } const nx = -dz / d * .13, nz = dx / d * .13, H = (u, v) => car.w.ground(u, v) + .016, A = e.l || [e.x + nx, H(e.x + nx, e.z + nz), e.z + nz, e.x - nx, H(e.x - nx, e.z - nz), e.z - nz], B = [x + nx, H(x + nx, z + nz), z + nz, x - nx, H(x - nx, z - nz), z - nz];
      tp.set(A, tn * 12); tp.set([B[3], B[4], B[5], B[0], B[1], B[2]], tn * 12 + 6); for (let j = 0; j < 4; j++) { const c = tn * 16 + j * 4; tc[c] = tc[c + 1] = tc[c + 2] = 16; tc[c + 3] = j < 2 ? e.a : a; } tn = (tn + 1) % Q; end[k] = { x, z, l: B, a }; fresh = true; }
    if (fresh && track) { track.setPositions(tp); track.setColors32(tc); track.update(pc.PRIMITIVE_TRIANGLES, false); trackMi.visible = true; }
  }
  Smoke.init = app => {
    const S = 64, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'); let k = 5; const r = () => (k = k * 16807 % 2147483647) / 2147483647; // a cluster of soft blots, so that no puff is a clean disc
    for (let i = 0; i < 26; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * 15, w = 7 + r() * 9, x = 32 + Math.cos(a) * d, y = 32 + Math.sin(a) * d, q = g.createRadialGradient(x, y, 0, x, y, w); q.addColorStop(0, 'rgba(255,255,255,.17)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, S, S); }
    const im = g.getImageData(0, 0, S, S); for (let i = 0; i < S * S; i++) { const e = Math.max(0, 1 - Math.hypot(i % S - 31.5, (i / S | 0) - 31.5) / 31); im.data[i * 4 + 3] *= Math.min(1, e * 2.2); im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = 255; } g.putImageData(im, 0, 0);
    const t = new pc.Texture(app.graphicsDevice, { width: S, height: S, format: pc.PIXELFORMAT_RGBA8, mipmaps: true, addressU: pc.ADDRESS_CLAMP_TO_EDGE, addressV: pc.ADDRESS_CLAMP_TO_EDGE, name: 'smoke' }); t.setSource(c);
    const m = new pc.StandardMaterial(); m.diffuseVertexColor = true; m.opacityMap = t; m.opacityMapChannel = 'a'; m.opacityVertexColor = true; m.opacityVertexColorChannel = 'a'; m.blendType = pc.BLEND_NORMAL; m.depthWrite = false; m.cull = pc.CULLFACE_NONE; m.gloss = 0; m.specular = new pc.Color(0, 0, 0); m.useMetalness = false; m.alphaTest = 0; m.update();
    mesh = new pc.Mesh(app.graphicsDevice); mesh.clear(true, false); const uv = new Float32Array(N * 8), nr = new Float32Array(N * 12), ix = new Uint16Array(N * 6); for (let i = 0; i < N; i++) { uv.set([0, 0, 1, 0, 1, 1, 0, 1], i * 8); for (let j = 0; j < 4; j++) nr[i * 12 + j * 3 + 1] = 1; ix.set([0, 1, 2, 0, 2, 3].map(q => q + i * 4), i * 6); }
    mesh.setPositions(pos); mesh.setNormals(nr); mesh.setUvs(0, uv); mesh.setColors32(col); mesh.setIndices(ix); mesh.update(); mi = new pc.MeshInstance(mesh, m); mi.castShadow = false; mi.cull = false; const e = new pc.Entity('smoke'); e.addComponent('render', { meshInstances: [mi], castShadows: false }); app.root.addChild(e); Smoke.mi = mi;
    { const t = m.clone(); t.opacityMap = null; t.depthBias = -2; t.slopeDepthBias = -2; t.update(); track = new pc.Mesh(app.graphicsDevice); track.clear(true, false); const n = new Float32Array(Q * 12), I = new Uint16Array(Q * 6); for (let i = 0; i < Q; i++) { for (let j = 0; j < 4; j++) n[i * 12 + j * 3 + 1] = 1; I.set([0, 1, 2, 0, 2, 3].map(q => q + i * 4), i * 6); } track.setPositions(tp); track.setNormals(n); track.setColors32(tc); track.setIndices(I); track.update(); trackMi = new pc.MeshInstance(track, t); trackMi.castShadow = false; trackMi.cull = false; trackMi.visible = false; const g = new pc.Entity('tracks'); g.addComponent('render', { meshInstances: [trackMi], castShadows: false }); app.root.addChild(g); }
  };
  Smoke.step = (dt, car, body, eye, cars) => {
    if (!mesh || !dt) return; const sp = Math.abs(car.speed), th = Math.max(0, car.load || 0), f = car.rot([0, 0, -1]), vx = car.v ? car.v[0] : f[0] * car.speed, vz = car.v ? car.v[2] : f[2] * car.speed, M = body.getWorldTransform().data, thin = Math.max(.12, 1 - sp / 19);
    const at = q => { for (let i = 0; i < 3; i++) tmp[i] = M[i] * q[0] + M[4 + i] * q[1] + M[8 + i] * q[2] + M[12 + i]; return tmp; };
    const blow = (n, a, g, push) => { for (let i = 0; i < n; i++) for (const q of PIPES) { const w = at(q), b = push * (.7 + R() * .6), c = Math.max(0, .5 - sp * .02), e = R() * (n > 1 ? .22 : .03) * b; puff(w[0] - f[0] * e, w[1] - e * .12, w[2] - f[2] * e, vx * c - f[0] * b + (R() - .5) * .5, .06 + R() * .22, vz * c - f[2] * b + (R() - .5) * .5, .95 + R() * .8, .06 + R() * .02, .34 + R() * .26 + push * .07, Math.min(.8, a * thin * (.75 + R() * .5)), g); } };
    owe += dt * (7 + 13 * th) * (.35 + .65 * thin); while (owe > 1) { owe--; blow(1, .30 + .28 * th, 232 - 26 * th, .7 + th * 1.9); }
    if (th > .55 && was < .3 && sp < 9) blow(6, .55, 178, 2.6); was += (th - was) * Math.min(1, dt * 6); // a stab at the throttle from low speed
    if (car.shift !== shift) { if (shift !== undefined && th > .4) blow(2, .55, 170, 2.2); shift = car.shift; }
    const burn = Math.max(0, Math.min(1, Math.max(((car.slipR || 0) - 1.15) / .75, (car.wheelspin || 0) * 2.4 - .9, (car.play || 0) * (Math.abs(car.angle || 0) - 8) / 14))); tracks(car, burn); // only when the rear tyres really slide or spin, not in every corner
    if (burn > 0 && sp > 1) { tyre += dt * (12 + 62 * burn); while (tyre > 1) { tyre--; const w = at([R() < .5 ? -.78 : .78, .05, 1.25]); puff(w[0], w[1], w[2], vx * .22 + (R() - .5), .35 + R() * .5, vz * .22 + (R() - .5), 1.1 + R() * .9, .22, 1.1 + R() * .7, .42 * burn, 222); } }
    if (cars) for (let i = 0; i < cars.length; i++) { const s = cars[i]; if (!GAS.test(s.type) || (s.type === 'hatch' || s.type === 'suv') && s.col % 2) continue; const dx = s.x - eye.x, dz = s.z - eye.z; if (dx * dx + dz * dz > 1700) continue; const big = BIG.test(s.type), k = Math.abs(s.v || 0); if (R() > dt * (big ? 6 : 3.2) * Math.max(.25, 1 - k / 14)) continue;
      const fx = -Math.sin(s.yaw), fz = -Math.cos(s.yaw), l = (Sim.TYPES[s.type] || 4.6) / 2, side = big ? -.9 : .55; puff(s.x - fx * l - fz * side, (s.y || 0) + (big ? .5 : .34), s.z - fz * l + fx * side, fx * k * .3 - fx * .6, .14 + R() * .1, fz * k * .3 - fz * .6, 1 + R() * .6, .06, big ? .62 : .42, (big ? .34 : .26) * Math.max(.2, 1 - k / 13), big ? 176 : 224); }
    let any = 0; const drag = Math.exp(-dt * 2.4);
    for (let i = 0; i < N; i++) {
      const o = i * 14, q = i * 12, c = i * 16; if (!(p[o + 7] > 0)) continue; p[o + 6] += dt; const t = p[o + 6] / p[o + 7]; if (t >= 1) { p[o + 7] = 0; pos.fill(0, q, q + 12); any++; continue; } any++;
      for (let j = 0; j < 3; j++) { p[o + 3 + j] = WIND[j] + (p[o + 3 + j] - WIND[j]) * drag; p[o + j] += p[o + 3 + j] * dt; } p[o + 12] += p[o + 13] * dt;
      const x = p[o], y = p[o + 1], z = p[o + 2], s = p[o + 8] + (p[o + 9] - p[o + 8]) * Math.sqrt(t), ex = eye.x - x, ey = eye.y - y, ez = eye.z - z, l = Math.hypot(ex, ez) || 1, d = Math.hypot(l, ey) || 1, rx = ez / l, rz = -ex / l, ux = -ex * ey / (l * d), uy = l / d, uz = -ez * ey / (l * d), C = Math.cos(p[o + 12]) * s, S = Math.sin(p[o + 12]) * s;
      const ax = rx * C + ux * S, ay = uy * S, az = rz * C + uz * S, bx = -rx * S + ux * C, by = uy * C, bz = -rz * S + uz * C; pos[q] = x - ax - bx; pos[q + 1] = y - ay - by; pos[q + 2] = z - az - bz; pos[q + 3] = x + ax - bx; pos[q + 4] = y + ay - by; pos[q + 5] = z + az - bz; pos[q + 6] = x + ax + bx; pos[q + 7] = y + ay + by; pos[q + 8] = z + az + bz; pos[q + 9] = x - ax + bx; pos[q + 10] = y - ay + by; pos[q + 11] = z - az + bz;
      const a = 255 * p[o + 10] * Math.min(1, t * 9) * (1 - t) * (1 - t) * Math.min(1, Math.max(0, d - .8)), g = p[o + 11]; for (let j = 0; j < 4; j++) { col[c + j * 4] = col[c + j * 4 + 1] = g; col[c + j * 4 + 2] = Math.min(255, g + 4); col[c + j * 4 + 3] = a; }
    }
    if (any || alive) { mesh.setPositions(pos); mesh.setColors32(col); mesh.update(pc.PRIMITIVE_TRIANGLES, false); } mi.visible = any > 0; alive = any;
  };
}
