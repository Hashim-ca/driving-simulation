// Broken: every car but the player's gets its own damage, by the laws of damage.js, on top of what the years have done to it (wear.js).
//
//   Broken.hit(s, v, nx, nz, x, z, by, slide)   a blow in the world: s a vehicle of sim.js or a parked one, v closing speed, the normal points into s, x z where; by: { type, col } or 'pole' 'wall' 'kerb'
//   Broken.rub(s, metres, press, nx, nz, x, z, by, slide)   somebody scrapes along it
//   s.broke                  its Damage state, or nothing as long as it is whole. s.broke.by: whose paint sticks to it
//   Broken.top(D)            how fast it can still go, m/s: Infinity whole, 0 it stays where it is
//   Broken.step(dt, x, z)    slow things (air, water), and what is far away is forgotten
//   Broken.list              all that are broken, no engine and no drawing here: that is main.js with dented.js
const Broken = (() => {
  const { abs, max, min, sin, cos, sqrt, hypot } = Math, list = [], KEEP = 40, FAR = 300;
  const TRUCK = /^(bus|coach|boxtruck|garbage|stepvan|foodtruck)$/, VAN = /van$|^shuttle$|^cart$/;
  const has = t => typeof Damage !== 'undefined' && (t === 'coupe' || t in Damage.TYPES), mass = t => Damage.shape(t).m;
  const what = by => typeof by === 'string' ? by : TRUCK.test(by.type) ? 'truck' : VAN.test(by.type) ? 'van' : 'car';
  const E = { x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, v: 0, energy: 0, slide: 0, what: 'car', along: 1, half: 0 };
  // the place and the way in, seen from the car
  function place(s, nx, nz, x, z, by) {
    const a = sin(s.yaw), b = cos(s.yaw), dx = x - s.x, dz = z - s.z, S = Damage.shape(s.type), T = by && by.type && has(by.type) ? Damage.shape(by.type) : null;
    E.x = dx * b - dz * a; E.z = dx * a + dz * b; E.nx = nx * b - nz * a; E.nz = nx * a + nz * b; E.ny = 0; E.what = what(by); E.half = 0;
    const low = T ? max(S.low, T.low) : S.low, high = T ? min(S.high, T.high) : S.high; E.y = T ? (low + high) / 2 : .5; // both are marked where their bumpers meet, or in the middle between them
    E.x = max(-S.w, min(S.w, E.x)); E.z = max(-S.l, min(S.l, E.z)); return S;
  }
  function state(s) {
    if (s.broke) return s.broke; if (!has(s.type)) return null; const D = s.broke = Damage.make(s.type); D.car = s; list.push(D);
    if (list.length > KEEP) { let k = 0, far = -1; list.forEach((q, i) => { const d = q.far || 0; if (q !== D && d > far) { far = d; k = i; } }); forget(list[k]); }
    return D;
  }
  function forget(D) { const i = list.indexOf(D); if (i >= 0) list.splice(i, 1); if (D.car.broke === D) D.car.broke = null; D.car = null; if (api.onForget) api.onForget(D); }
  function hit(s, v, nx, nz, x, z, by = { type: 'coupe' }, slide = 0) {
    if (!(v > .3) || !has(s.type)) return null; const D = state(s); if (!D) return null; place(s, nx, nz, x, z, by);
    const M = mass(s.type), m = by && by.type ? has(by.type) ? mass(by.type) : 110 : 0, all = .5 * (m ? m * M / (m + M) : M) * v * v * .97, k = m && has(by.type) ? Damage.share(s.type, by.type) : m ? .5 : 1; // two share the work, a post or a wall leaves it all to the car
    E.v = v; E.energy = all * k; E.slide = abs(slide); E.along = slide < 0 ? -1 : 1; if (by && by.type) { D.by = by.type; D.hue = by; }
    D.hit(E); return D;
  }
  function rub(s, metres, press, nx, nz, x, z, by = { type: 'coupe' }, slide = 0) {
    if (!has(s.type) || !(metres > .002) || !(press > .2)) return; const D = state(s); if (!D) return; place(s, nx, nz, x, z, by); E.v = 0; E.energy = 0; E.slide = abs(slide); E.along = slide < 0 ? -1 : 1; if (by && by.type) { D.by = by.type; D.hue = by; } D.rub(E, metres, press);
  }
  // how it still drives. A flat tyre rolls on its rim at a walk; a wheel that stands askew, a nose pushed into the wheels, or an engine without oil: it stays
  function top(D) {
    if (!D || D.whole) return Infinity; let v = Infinity; if (D.engine.dead) return 0;
    for (let i = 0; i < 4; i++) { const w = D.wheel[i]; if (abs(w.camber) > .10 || abs(w.back) > .07 || abs(w.toe) > .08) return 0; if (w.air < .35) v = min(v, 4.2); else if (w.air < .8) v = min(v, 8); if (abs(w.toe) > .03 || w.rim > .5) v = min(v, 7); }
    if (D.engine.water < .15) v = min(v, 5); if (D.engine.power < .5) v = min(v, 8); for (const i of [0, 1]) if (D.part[i] === 2) v = min(v, 6); /* a bumper that drags */ return v;
  }
  let lean = [0, 0, 0]; // sink, pitch, roll of a body on flat tyres: its corners come down
  function stance(D) { const a = D.wheel, r = D.shape.r * .19, c = [0, 1, 2, 3].map(i => (1 - a[i].air) * r + abs(a[i].camber) * .22), w = D.shape.w, l = D.shape.ra - D.shape.fa; lean[0] = (c[0] + c[1] + c[2] + c[3]) / 4; lean[1] = (c[0] + c[1] - c[2] - c[3]) / 2 / l; lean[2] = (c[0] + c[2] - c[1] - c[3]) / 2 / (2 * w * .85); return lean; }
  function step(dt, x, z) {
    for (let i = list.length - 1; i >= 0; i--) { const D = list[i], s = D.car; D.far = hypot(s.x - x, s.z - z); if (s.link === undefined && D.far > FAR && list.length > 12) { forget(D); continue; } if (D.far < 160) D.step(dt, s); }
  }
  const api = { list, hit, rub, top, stance, step, forget, has, onForget: null };
  return api;
})();
if (typeof window !== 'undefined') window.Broken = Broken;
if (typeof module !== 'undefined') module.exports = Broken;
