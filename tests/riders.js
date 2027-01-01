// Nobody on two wheels is ever touched: node tests/riders.js [approaches] [seed]
// The real player's car is driven at riders in traffic on purpose: from ahead, from behind, from the side, backwards and faster and faster, and creeping up to one who stands, with a sound car and with a battered one. Each time it starts far enough away
// that a car could still stop, for nobody can get out of the way of one that falls from the sky. Fails if one is touched. SRC=folder takes another sim.js
const { City, Sim, car, P, tick, T, parked, rnd, idle, away, d, world } = require('./traffic.js'), { sin, cos, abs, min, max, hypot, atan2, PI } = Math, wrap = a => atan2(sin(a), cos(a)), N = +process.argv[2] || 200;
const KIND = ['ahead', 'behind', 'side', 'backwards', 'creep'], S = {}, box = c => { const a = -sin(P.yaw), b = -cos(P.yaw), l = c.len / 2 - .3; let m = 99; for (let u = -1; u < 2; u++) { const x = c.x - sin(c.yaw) * l * u - P.x, z = c.z - cos(c.yaw) * l * u - P.z, p = abs(x * a + z * b) - 2.28, q = abs(x * b - z * a) - .95; m = min(m, p > 0 && q > 0 ? hypot(p, q) : max(p, q)); } return m - .3; };
// Check before the warm-up hides a burst at motor traffic speed.
const assert = require('node:assert/strict'), riders = Sim.cars.filter(c => c.link && c.bike);
assert(riders.some(c => c.link.st === '2nd' && c.L.sg === '-z' && c.link.len - c.s >= 40), 'missing open stretch on Second');
for (const c of riders) {
  assert(c.v > 0 && c.v <= c.top, `${c.type} on ${c.link.st} starts at ${c.v} m/s for a cruising speed of ${c.top} m/s`);
  if (c.link.len - c.s < 40) assert(c.v <= 4, 'rider lost the approach speed limit');
}
const rider = { ...riders[0] };
let who = null; const struck = world.struck; world.struck = (q, ...a) => { if (q.bike) who = q; struck(q, ...a); };
away(); Sim.placeAll(P); for (let i = 0; i < 1800; i++) tick(idle); let n = 0, saved = 0, steps = 0, least = 9;
for (let g = 0; g < N * 40 && n < N; g++) {
  const kind = KIND[Math.floor(rnd() * KIND.length)], L = Sim.cars.filter(c => c.link && c.bike && (kind !== 'creep' || c.v < .3) && c.x > d.play[0] + 30 && c.x < d.play[1] - 30 && c.z > d.play[2] + 30 && c.z < d.play[3] - 30); if (!L.length) { for (let i = 0; i < 60; i++) tick(idle); continue; }
  const c = L[Math.floor(rnd() * L.length)], v = kind === 'creep' ? 0 : kind === 'backwards' ? rnd() * 3 : 3 + rnd() * 13; let ok = false, x, z, w; for (let k = 0; k < 24 && !ok; k++) {
    const e = (rnd() - .5) * .7, to = kind === 'ahead' ? 0 : kind === 'behind' || kind === 'creep' ? PI : kind === 'side' ? (rnd() < .5 ? 1 : -1) * PI / 2 : rnd() * 2 * PI, y = c.yaw + to + e, r = kind === 'creep' ? 4.2 + rnd() * 2 : v * v / 14 + (v + (to === PI ? 0 : c.v)) * .6 + 4.5 + rnd() * 8, X = c.x - sin(c.yaw) * c.v * (kind === 'side' ? r / max(v, 4) : 0), Z = c.z - cos(c.yaw) * c.v * (kind === 'side' ? r / max(v, 4) : 0);
    // Only riders need the close start. At 3.6 m the player can spawn inside a moving SUV.
    x = X - sin(y) * r; z = Z - cos(y) * r; w = atan2(-(X - x), -(Z - z)); ok = City.surf(x, z) === 0 && !Sim.cars.some(q => q.link && hypot(q.x - x, q.z - z) < (kind === 'creep' && q.bike ? 3.6 : 7)) && !parked.some(q => hypot(q.x - x, q.z - z) < 4.5) && !Sim.cars.some(q => { if (!q.bike || !q.link || q === c) return false; const u = q.x - x, h = q.z - z, r = hypot(u, h); if (kind === 'creep') return r < 4 + q.v * 2.5; return r < v * v / 14 + (v + q.v) * .6 + 4.5 && (u * -sin(w) + h * -cos(w)) / r > .75; }) /* nor any other rider so near in its way */; } if (!ok) { tick(idle); continue; }
  const back = kind === 'backwards' || kind === 'creep' && rnd() < .6; n++; if (n % 3 && car.D) car.D.mend(); /* every third time with whatever is broken by now */ car.reset(x, z, back ? w + PI : w); car.v[0] = -sin(w) * v; car.v[2] = -cos(w) * v; const was = T.riders, st = S[kind] = S[kind] || { n: 0, hit: 0, least: 9 }; st.n++; let held = false, deep = 9;
  for (let i = 0; i < 60 * (kind === 'creep' ? 7 : 4.5); i++) { if (!c.link) break; const t = min(1.5, hypot(c.x - P.x, c.z - P.z) / max(4, hypot(car.v[0], car.v[2]))), tx = c.x - sin(c.yaw) * c.v * t, tz = c.z - cos(c.yaw) * c.v * t, a = wrap(atan2(-(tx - P.x), -(tz - P.z)) - car.yaw - (back ? PI : 0)); tick(back ? { steer: max(-1, min(1, -a * 2)), gas: 0, brake: i < 2 ? 0 : 1, hand: 0 } : { steer: max(-1, min(1, a * 2)), gas: kind === 'creep' ? .5 : abs(car.speed) < v ? .7 : .2, brake: 0, hand: 0 }); steps++; if (Sim.save) held = true; if (hypot(c.x - P.x, c.z - P.z) < 12) { const m = box(c); least = min(least, m); st.least = min(st.least, m); if (m < deep) deep = m; if (m < -.06) { T.riders++; who = c; } /* also one that stands against it, which nothing else counts */ } if (process.env.TELL && n === +process.env.TELL && i % 6 === 0) { let o = null, e = 99; for (const q of Sim.cars) if (q.bike && q.link && box(q) < e) { e = box(q); o = q; } console.log(i, 'you', P.x.toFixed(2), P.z.toFixed(2), P.yaw.toFixed(2), 'v', car.v[0].toFixed(1), car.v[2].toFixed(1), 'save', Sim.save, o && [o.type, o.x.toFixed(2), o.z.toFixed(2), o.yaw.toFixed(2), 'v', o.v.toFixed(2), 'off', o.off.toFixed(2), 'want', o.want.toFixed(2), 'lv', o.lv.toFixed(2), 'gap', e.toFixed(2), o === c].join(' ')); } if (T.riders > was) break; }
  if (held) saved++; if (T.riders > was) { st.hit++; console.log(`   ${n} touched: ${kind}${back ? ' (backwards)' : ''} from ${v.toFixed(1)} m/s, ${who === c ? '' : 'another one, '}${who.type} at ${who.x.toFixed(1)},${who.z.toFixed(1)} v ${who.v.toFixed(1)} off ${who.off.toFixed(2)} want ${who.want.toFixed(2)} on ${who.link && who.link.st}, the car ${car.speed.toFixed(1)} m/s`); } away(); for (let i = 0; i < 90; i++) tick(idle);
}
const hit = Object.values(S).reduce((a, s) => a + s.hit, 0); console.log(`${n} approaches: ${Object.entries(S).map(([k, s]) => `${k} ${s.n} (nearest ${s.least.toFixed(2)} m${s.hit ? ', touched ' + s.hit : ''})`).join(', ')}; the car braked by itself in ${saved}`); if (n < N * .6) console.log('too few approaches'); console.log(hit || n < N * .6 ? `FAIL riders touched ${hit}` : 'ok   nobody on two wheels was touched'); process.exitCode = hit || n < N * .6 ? 1 : 0;
secondStreet(rider);

// Sample the actual rider pose after the randomized drives so the fixture can't affect them.
// 2nd northbound has two raised stretches and an at-grade block between. Coordinates below
// are inside the surveyed paint (ground.js, 2nd G), independent of the traffic planner.
function secondStreet(seed) {
  const observer = { x: 420, z: 0, yaw: 0, speed: 0 };
  const links = Sim.links.filter(k => k.bike && k.st === '2nd' && k.L.sg === '-z').flatMap(k => [k, ...k.mv.filter(m => m.turn === 'S')]), cars = Sim.cars;
  // The left turn reaches the raised strip before the end of the bend.
  assert(Sim.links.some(k => k.bike && k.st === 'Townsend' && k.L.sg === '+x' &&
    k.mv.some(m => m.turn === 'L' && m.to.st === '2nd' && m.to.L.sg === '-z')), 'missing left turn onto the track from Townsend');
  // Solid green intervals and edges in metres from the 2nd St survey, before its map offset.
  const strips = [[-240, -198, 6, 7.6], [-178, -162, 6, 7.6], [-146, -128, 5.4, 7.3], [-113, -80, 5.4, 7.3],
    [-47, -26, 5.4, 7.2], [-9, 29, 5.2, 7.1], [44, 68, 5, 6.9], [91, 113.5, 4.9, 6.7]];
  const lanes = [...new Set(links.filter(k => k.L).map(k => k.L))];
  const fs = require('node:fs');
  const Posts = new Function('City', 'Sim', 'window', fs.readFileSync(__dirname + '/../src/posts.js', 'utf8') + '\nreturn Posts;')(City, Sim, {});
  for (const post of Posts.place()) {
    assert(!lanes.some(l => l.within(post.x, post.z, .42)), '2nd rider path crosses a flexible post');
  }
  for (const [start, end, left, right] of strips) {
    const x = 277.3 + (left + right) / 2;
    for (let s = start; s < end; s += .125) {
      assert(lanes.some(l => l.within(x, s + 1.4, (right - left) / 2)), `northbound cycle track missed the paint near z=${s + 1.4}`);
    }
  }
  for (const type of ['cyclist', 'cargobike']) {
    const c = { ...seed, type, len: Sim.TYPES[type], mv: null, live: false, v: 0, a: 0, dwell: 1 };
    const w = Sim.halfW(type), l = c.len / 2 - w;
    let gap = Infinity, nearest, step = 0, steepest, pitch = 0, south = 0, north = 0, flat = 0;
    Sim.cars = [c];
    for (const k of links) {
      c.link = { ...k, cars: [c] }; c.L = k.L || k.from.L;
      let last;
      for (let i = 10; i < k.len * 10 - 10; i++) {
        c.s = i / 10; Sim.step(0, observer); // frozen clock, pose both wheels every 10 cm
        const { x, y, z, yaw } = c;
        if (z < -241 || z > 116) continue;
        assert(Number.isFinite(x + y + z + yaw), `non-finite 2nd ${type} pose at ${c.s} m`);
        const lift = y - City.h(x, z); // remove the slope of the street
        // At the utility boxes the solid green mesh extends beyond the coarse kerb mask.
        if (abs(z + 166) < .5 || abs(z + 168) < .5 || abs(z + 40) < .5 || abs(z - 3) < .5)
          assert(lift > .14 && lift < .195, `wheel below or above raised paint at z=${z}`);
        if (last !== undefined && abs(lift - last) > step) { step = abs(lift - last); steepest = z; }
        last = lift; pitch = max(pitch, abs(c.pitch));
        if (City.kerbed(x, z) && lift > .115 && abs(y - City.ground(x, z)) < .035) {
          if (z > -50 && x > 282.3 && x < 284.5) south++;
          if (z < -170 && x > 283.3 && x < 284.9) north++;
        }
        if (z < -78 && z > -143 && x > 282.7 && x < 284.6 && abs(lift) < .035) flat++;
        // Exact distance to the capsule of the rider, including the front and rear wheels.
        City.nearPosts(x, z, ([a, b, r]) => {
          const u = (a - x) * sin(yaw) + (b - z) * cos(yaw), v = (a - x) * cos(yaw) - (b - z) * sin(yaw);
          const spare = hypot(max(0, abs(u) - l), v) - w - r;
          if (spare < gap) { gap = spare; nearest = b; }
        });
      }
    }
    Sim.cars = cars;
    console.log(`2nd ${type}: ${(south + north) / 10} m riding on the raised track (${south / 10} + ${north / 10}), ${flat / 10} m at grade, nearest post ${gap.toFixed(3)} m, largest step ${step.toFixed(3)} m`);
    assert(south >= 1250 && north >= 440 && flat >= 550, '2nd riders should follow both raised sections and return to street level in between');
    assert(Number.isFinite(gap) && gap >= .04, `2nd ${type} too close to post at z=${nearest}`);
    assert(step < .035 && pitch < .17, `2nd ${type} abrupt climb at z=${steepest}, peak pitch ${pitch} rad`);
  }
}
