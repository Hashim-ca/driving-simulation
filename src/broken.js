// Broken: every car but the player's gets its own damage, by the laws of damage.js, on top of what the years have done to it (wear.js).
//
//   s.dmg                    the wreck of a vehicle of sim.js or of a parked one (Damage.of), or nothing as long as it is whole. car.js strikes it when the player's car does
//   Broken.watch(s)          from now on it is stepped here, and drawn with a body of its own when it is near (bodies.js)
//   Broken.clash(c, q, v, hx, hz, x, z, what)   c, thrown along hx hz, runs into q (another vehicle, or null: a post or a wall, what) at v m/s
//   Broken.top(D)            how fast it can still go, m/s: Infinity whole, 0 it stays where it is
//   Broken.step(dt, x, z)    slow things (air, water, parts that work themselves off), and what is far away is forgotten
//   Broken.list              all that are broken. No engine and no drawing here
const Broken = (() => {
  const { abs, max, min, hypot } = Math, list = [], KEEP = 40, FAR = 300, HOW = { speed: 0, load: .1, hop: 0, run: true };
  const can = s => typeof Damage !== 'undefined' && !!Damage.TYPES[s.type];
  function watch(s) {
    const D = s.dmg; if (!D || D.whole || list.includes(D)) return D; D.car = s; list.push(D); const old = s.wear && typeof Wear !== 'undefined' ? Wear.bumper(s.wear) : 0; if (old > D.part[0]) { D.part[0] = old; D.open[0] = max(D.open[0], old === 3 ? .6 : .4); D.n++; } else if (old === 3) for (const o of Damage.loose) if (o.of === D && o.part === 0) o.on = false; // its front bumper had gone before (wear.js)
    if (list.length > KEEP) { let k = -1, far = -1; list.forEach((q, i) => { if (q !== D && (q.far || 0) > far) { far = q.far || 0; k = i; } }); if (k >= 0) forget(list[k]); }
    return D;
  }
  function forget(D) { const i = list.indexOf(D); if (i >= 0) list.splice(i, 1); if (D.car && D.car.dmg === D) D.car.dmg = null; D.car = null; }
  const body = (s, o) => { o.x = s.x; o.y = s.y || 0; o.z = s.z; o.yaw = s.yaw; o.w = 0; o.tint = s.tint || null; const v = s.v || 0; o.vx = -Math.sin(s.yaw) * v + (s.vx || 0); o.vz = -Math.cos(s.yaw) * v + (s.vz || 0); return o; };
  const C = { a: null, b: null, A: {}, B: {}, x: 0, z: 0, nx: 0, nz: 1, v: 0, energy: 0, sx: 0, sz: 0, what: '', lo: -9, hi: 9 };
  function clash(c, q, v, hx, hz, x, z, what = 'wall') {
    if (!can(c) || !(v > .3)) return; const M = Damage.shape(c.type).m, m = q && can(q) ? Damage.shape(q.type).m : 0; C.a = Damage.of(c); C.b = m ? Damage.of(q) : null; body(c, C.A); if (m) body(q, C.B); if (q && !m) return;
    C.x = x; C.z = z; C.nx = -hx; C.nz = -hz; C.v = v; C.energy = .5 * (m ? m * M / (m + M) : M) * v * v * (1 - (.08 + .26 * Math.exp(-v / 3.5)) ** 2); C.sx = C.sz = 0; C.what = what; C.lo = what === 'pole' ? -.12 : -9; C.hi = what === 'pole' ? .12 : 9; Damage.clash(C); C.a.free = true; if (m) C.b.free = true; watch(c); if (m) watch(q);
  }
  // Older trouble: a car that hit something long ago and was left here (wear.js). The same laws; what ran out has dried
  function past(s) {
    if (s.dmg) return watch(s); if (!can(s)) return; const D = Damage.of(s), S = Damage.shape(s.type), a = -Math.sin(s.yaw), b = -Math.cos(s.yaw), x = s.x + a * S.l + b * S.w * .45, z = s.z + b * S.l - a * S.w * .45, was = Damage.on, had = Damage.loose.map(o => o.on ? o.id : -1); Damage.on = null;
    const other = { type: 'sedan', x: x + a * 2.35, z: z + b * 2.35, yaw: s.yaw + Math.PI, y: s.y || 0 }; clash(s, other, 14.5, a, b, x, z); if (other.dmg) forget(other.dmg); for (const o of Damage.loose) if (o.on && !had.includes(o.id)) o.on = false; Damage.on = was; D.engine.water = D.leak.water = D.leak.oil = D.engine.steam = D.engine.smoke = D.engine.heat = 0; return D;
  }
  // How it still drives. A flat tyre rolls on its rim at a walk; a wheel that stands askew, a nose pushed into the wheels, an engine without oil: it stays
  function top(D) {
    if (!D || D.whole) return Infinity; if (D.drives < .4 || D.front > .35 || D.tail > .45) return 0; /* radiator in the fan, or the tail in its wheels: it is towed */ let v = Infinity;
    for (const w of D.wheel) { if (abs(w.camber) > .10 || abs(w.back) > .09 || abs(w.toe) > .09) return 0; if (w.air < .35) v = min(v, 4.2); else if (w.air < .8) v = min(v, 8); if (abs(w.toe) > .04 || w.rim > .6) v = min(v, 7); }
    if (D.engine.water < .15 || D.engine.heat > .8) v = min(v, 5); for (const i of [0, 1]) if (D.part[i] === 2) v = min(v, 6); /* a bumper that drags */ return v;
  }
  function step(dt, x, z) {
    for (let i = list.length - 1; i >= 0; i--) {
      const D = list[i], s = D.car; D.far = hypot(s.x - x, s.z - z); if (s.link === undefined && D.far > FAR && list.length > 12) { forget(D); continue; } if (D.far > 160) continue;
      const A = D.at, v = s.v || 0; if (A) { A.x = s.x; A.y = s.y || 0; A.z = s.z; A.yaw = s.yaw; A.vx = -Math.sin(s.yaw) * v + (s.vx || 0); A.vz = -Math.cos(s.yaw) * v + (s.vz || 0); A.w = 0; } HOW.speed = hypot(v, s.vx || 0, s.vz || 0); HOW.run = s.link !== undefined; HOW.hop = v > 2 ? .05 : 0; D.step(dt, HOW);
    }
  }
  return { list, watch, forget, past, clash, top, step, can };
})();
if (typeof window !== 'undefined') window.Broken = Broken;
if (typeof module !== 'undefined') module.exports = Broken;
