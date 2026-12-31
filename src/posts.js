// Posts: the slim plastic posts that keep cars out of the bicycle lanes, and the yellow ones on the noses of the islands. They bend: whoever drives over them presses them flat,
// they swing up again behind him and stay a little crooked. So they stop nobody, neither the player nor the traffic, and are in nobody's list of obstacles.
//
//   Posts.place()            works out where they stand; needs the city and the bicycle lanes (City, Sim). For the page and for tests
//   Posts.init(app)          page side, once, after the traffic is there
//   Posts.step(dt, car)      every frame: the ones the player's car touches
//   Posts.all                [{ x, y, z, tint, lx, lz, ... }], lx and lz: how far it leans, in radians, towards +x and +z
//
// Near by a post is a model of detail.js, one draw for all of them. Farther off a post of 8 cm is thinner than a pixel and would glitter, so there it is a ribbon of the kind the overhead wires are made of
// (Street.wire): what it covers of each pixel is worked out. Both use materials that are there anyway. A plain square one that nobody sees throws the shadow.
const Posts = {}; window.Posts = Posts;
{
  const { sin, cos, hypot, min, max, abs, round } = Math, HIGH = .92, R = .04, WHITE = null, YELLOW = [226, 178, 34];
  // Rows along a bicycle lane: street, way it is ridden, metres from the middle of the lane towards the traffic, from, to (along the street), distance between two.
  // 2nd: the signs list of the city (DataSF m48z-6ji4) gives one point a row and "every 10 ft", its list of bicycle lanes (ygmz-vaxd) says which blocks have posts. Where a row ends is assumed.
  const ALONG = [
    ['2nd', '-z', .85, -238, -219, 3], ['2nd', '-z', .85, -153, -132, 3], ['2nd', '-z', .85, -107, -80, 3], ['2nd', '-z', .85, -43, -7, 3], ['2nd', '-z', .85, -4, 53, 3], ['2nd', '-z', .85, 60, 111, 3],
    ['2nd', '+z', .85, -235, -205, 3], ['2nd', '+z', .85, -201, -168, 3], ['2nd', '+z', .85, -127, -110, 3], ['2nd', '+z', .85, -108, -84, 3], ['2nd', '+z', .85, -46, -18, 3], ['2nd', '+z', .85, -15, 67, 3], ['2nd', '+z', .85, 73, 109, 3],
    ['Townsend', '+x', 1.27, -70, -21, 3], // signs list: one point at the stop line, "every 10 ft" westwards; from where on is assumed
    ['Brannan', '-x', .85, 373, 405, 3], // signs list: from 405 going west, renewed November 2026
  ];
  // Rows from place to place: x0, z0, x1, z1, distance, tint
  const FREE = [
    // 3rd, Townsend to King: 28 of them, numbers and distances from the signs list (29 March 2024), places in the hatching from the plan drawing (sfmta.com/media/38522)
    [5.25, 149, 5.25, 152, 1.5], [5.25, 157, 5.25, 169, 6], [5.25, 170, 5.25, 180.5, 1.5], [5.25, 184.5, 5.25, 187.5, 1.5], [5.25, 193, 5.25, 205, 6], [5.25, 211.5, 5.25, 222, 1.5],
    // and 18 south of King, 1.5 m apart (signs list); that they begin at the crossing is assumed
    [5.25, 278.5, 5.25, 304, 1.5],
    // 4th: noses of the islands at Bryant, Brannan and Townsend, the white ones beside them (signs list, December 2022, one renewed December 2026)
    [-287, -282, -287, -282, 1, YELLOW], [-279, -254, -279, -254, 1, YELLOW], [-279, -71, -279, -71, 1, YELLOW], [-277, 128, -277, 128, 1, YELLOW],
    [-280, -285.4, -280, -285.4, 1, WHITE, 1], [-272.8, -70.4, -272.8, -70.4, 1, WHITE, 1],
  ];
  const AXIS = { '2nd': [277.3, 'z'], Townsend: [133.4, 'x'], Brannan: [-59.6, 'x'] };
  Posts.place = () => {
    const out = [], left = { kerb: 0, lane: 0, car: 0, crossing: 0, door: 0, bike: 0 }, a = [0, 0, 0], lanes = Sim.lanes.filter(l => !l.rail), doors = Sim.gates();
    const put = (x, z, tint, nose) => { // nose: it may stand on the kerb of an island
      for (const [u, v] of [[0, 0], [.15, 0], [-.15, 0], [0, .15], [0, -.15]]) if (City.kerbed(x + u, z + v) && !nose) return left.kerb++;
      if (Sim.zebra(x, z, 1.7)) return left.crossing++;
      if (doors.some(d => abs(d[0] - x) + abs(d[1] - z) < 14 && hypot(d[0] - x, d[1] - z) < d[2] + 5.5 && min(abs(d[0] - x), abs(d[1] - z)) < d[2] + .8)) return left.door++; // before a garage door
      if (lanes.some(l => l.within(x, z, nose ? 1.1 : 1.36))) return left.lane++; // a bus is 2.6 m wide
      if (Sim.bikes.some(l => l.within(x, z, .42))) return left.bike++;
      if (Sim.standing.some(s => { const dx = x - s.x, dz = z - s.z, c = cos(s.yaw), n = sin(s.yaw); return abs(dx * n + dz * c) < Sim.TYPES[s.type] / 2 + .1 && abs(dx * c - dz * n) < Sim.halfW(s.type) + R; })) return left.car++;
      out.push({ x, z, y: City.ground(x, z), tint: tint || WHITE, lx: 0, lz: 0, vx: 0, vz: 0, rx: 0, rz: 0, on: false, busy: false });
    };
    for (const [st, sg, off, from, to, step] of ALONG) { const [c, ax] = AXIS[st], L = Sim.bikes.filter(l => l.st === st && l.sg === sg); for (let s = from; s <= to + .01; s += step) for (const l of L) {
      const q = ax === 'z' ? [c, s] : [s, c]; if (l.far(q[0], q[1], 14)) continue; const [d, at] = l.near(q[0], q[1], 0, l.len, 14); if (d > 13) continue; l.at(at, a); if (abs((ax === 'z' ? a[1] : a[0]) - s) > 1) continue;
      put(a[0] - cos(a[2]) * off, a[1] + sin(a[2]) * off); break; } }
    for (const [x0, z0, x1, z1, step, tint, nose] of FREE) { const l = hypot(x1 - x0, z1 - z0), n = round(l / step); for (let i = 0; i <= n; i++) put(x0 + (x1 - x0) * (n ? i / n : 0), z0 + (z1 - z0) * (n ? i / n : 0), tint, nose || tint === YELLOW); }
    Posts.left = left; return out;
  };

  let far = null, shade = null, moved = false;
  const top = [0, 0, 0], tip = p => { const l = hypot(p.lx, p.lz), k = l > 1e-4 ? sin(l) / l : 1; top[0] = p.lx * k; top[1] = cos(min(1.5, l)); top[2] = p.lz * k; return top; }; // which way it points
  // both far shapes of post i, as it leans now
  const shape = (p, i) => {
    const t = tip(p), F = far.p, N = far.n, S = shade.p;
    for (let e = 0; e < 2; e++) for (let k = 0; k < 2; k++) { const o = (i * 4 + e * 2 + k) * 3, h = e ? (far.paired ? .894 : HIGH) : .02; /* stop below the rounded cap */ F[o] = p.x + t[0] * h; F[o + 1] = p.y + t[1] * h; F[o + 2] = p.z + t[2] * h; N[o] = t[0]; N[o + 1] = t[1]; N[o + 2] = t[2]; }
    for (let e = 0; e < 2; e++) for (let k = 0; k < 4; k++) { const o = (i * 8 + e * 4 + k) * 3, h = e ? HIGH : 0, u = k === 0 || k === 3 ? -.034 : .034, w = k < 2 ? -.034 : .034; S[o] = p.x + t[0] * h + u; S[o + 1] = p.y + t[1] * h; S[o + 2] = p.z + t[2] * h + w; }
  };
  const load = () => { far.mesh.setPositions(far.p); far.mesh.setNormals(far.n); far.mesh.update(); shade.mesh.setPositions(shade.p); shade.mesh.update(); };
  Posts.init = app => {
    const all = Posts.all = Posts.place(), n = all.length, dev = app.graphicsDevice; if (!n) return;
    far = { paired: !!(window.Detail && Detail.add), mesh: new pc.Mesh(dev), p: new Float32Array(n * 12), n: new Float32Array(n * 12) }; shade = { mesh: new pc.Mesh(dev), p: new Float32Array(n * 24) };
    far.mesh.clear(true); shade.mesh.clear(true); // written again whenever a post bends: City.release empties the page's copy of every buffer that is marked as still
    const C = new Uint8Array(n * 16), I = [], N = new Float32Array(n * 24), D = new Uint8Array(n * 32).fill(255), J = [];
    all.forEach((p, i) => {
      // the ribbon is lit as if the sun reached it: in the shade of a house its paint is taken down to what the sky alone gives
      const lit = Sky.sunny ? min(1, Sky.sunny(p.x, p.z)) : 1, k = round(255 * .87 * Math.sqrt(.32 + .68 * lit)); for (let v = 0; v < 4; v++) { const o = (i * 4 + v) * 4; C[o] = p.tint ? k * .9 : k; C[o + 1] = p.tint ? 255 : 0; C[o + 2] = 200; C[o + 3] = far.paired ? (v & 1 ? 191 : 64) : (v & 1 ? 255 : 0); /* mark a paired post for Street.wire */ } const o = i * 4; I.push(o, o + 1, o + 3, o, o + 3, o + 2);
      const s = i * 8; for (let k = 0; k < 4; k++) { const m = (k + 1) % 4; J.push(s + k, s + 4 + k, s + 4 + m, s + k, s + 4 + m, s + m); N[(s + k) * 3] = N[(s + k + 4) * 3] = k === 0 || k === 3 ? -1 : 1; }
      p.stand = ['flexpost', p.x, p.y, p.z, (p.x * 7.3 + p.z * 3.1) % 6.28, p.tint || [224, 224, 219], 0, 1, 1]; shape(p, i);
    });
    far.mesh.setPositions(far.p); far.mesh.setNormals(far.n); far.mesh.setColors32(C); far.mesh.setIndices(I); shade.mesh.setPositions(shade.p); shade.mesh.setNormals(N); shade.mesh.setColors32(D); shade.mesh.setIndices(J); far.mesh.update(); shade.mesh.update();
    const e = new pc.Entity('posts'), mi = new pc.MeshInstance(far.mesh, City.mats.wire), sh = new pc.MeshInstance(shade.mesh, City.mats.plain); mi.cull = sh.cull = false; e.addComponent('render', { meshInstances: [mi], castShadows: false, receiveShadows: false }); City.root.addChild(e);
    sh.node = new pc.GraphNode(); sh.castShadow = true; app.scene.layers.getLayerById(pc.LAYERID_WORLD).addShadowCasters([sh]);
    if (far.paired) Detail.add(all.map(p => p.stand));
  };
  Posts.step = (dt, car) => {
    if (!Posts.all || !car) return; dt = min(dt, .05); const X = car.p[0] - sin(car.yaw) * (car.aft || 0), Z = car.p[2] - cos(car.yaw) * (car.aft || 0), c = cos(car.yaw), n = sin(car.yaw), v = hypot(car.v[0], car.v[2]), W = car.half[0] + R, L = car.half[1] + R;
    for (let i = 0; i < Posts.all.length; i++) {
      const p = Posts.all[i], dx = p.x - X, dz = p.z - Z; if (!p.busy && (abs(dx) > 4 || abs(dz) > 4)) continue;
      const u = dx * c - dz * n, w = -dx * n - dz * c, on = abs(u) < W && abs(w) < L; // u to the right of the car's middle, w ahead of it
      if (on) {
        if (!p.on) { // it goes the way the car goes; at a standstill away from the car
          const q = v > .3 ? v : 1; p.gx = v > .3 ? car.v[0] / q : c * Math.sign(u); p.gz = v > .3 ? car.v[2] / q : -n * Math.sign(u); p.on = p.busy = true; const crook = min(.24, .03 + v * .006), old = hypot(p.rx, p.rz); p.rx = p.gx * max(crook, old); p.rz = p.gz * max(crook, old);
          if (v > .8 && far) Sound.play('post', min(1, v / 12));
        }
        // how far down: right at the edge of the body it is only pushed aside, further in it lies under the floor
        const deep = min(W - abs(u), L - abs(w)), want = min(1.38, .25 + deep * 3.2), k = min(1, dt * max(9, v * 2.4)); p.lx += (p.gx * want - p.lx) * k; p.lz += (p.gz * want - p.lz) * k; p.vx = p.vz = 0;
      } else if (p.busy) { // a stiff spring with little damping: two or three swings of a quarter of a second
        p.on = false; for (let g = 0; g < 4; g++) { const h = dt / 4; p.vx += ((p.rx - p.lx) * 420 - p.vx * 9) * h; p.vz += ((p.rz - p.lz) * 420 - p.vz * 9) * h; p.lx += p.vx * h; p.lz += p.vz * h; }
        if (hypot(p.vx, p.vz) < .05 && hypot(p.lx - p.rx, p.lz - p.rz) < .004) { p.lx = p.rx; p.lz = p.rz; p.vx = p.vz = 0; p.busy = false; }
      } else continue;
      if (!far) continue; /* a test, without pictures */ shape(p, i); const l = hypot(p.lx, p.lz), s = p.stand; if (l > .001) s[4] = Math.atan2(p.lx, p.lz); s[6] = sin(min(1.45, l)); s[8] = cos(min(1.45, l)); moved = true;
    }
    if (moved) { moved = false; load(); if (window.Detail && Detail.wake) Detail.wake(); }
  };
}
