// The posts along the bicycle lanes: node tests/posts.js
// They stand where the lists have them, in nobody's way: outside every traffic lane and every bicycle's path, and no parked car touches one. Driven over they lie down and come up again.
const fs = require('fs'), { City, Sim } = require('./town.js')(), { hypot, min, max } = Math; let bad = 0;
const ok = (name, v, lo, hi) => { const good = v >= lo && v <= hi; if (!good) bad++; console.log(`${good ? 'ok  ' : 'BAD '} ${name}: ${+v.toFixed(3)} (${lo} to ${hi})`); };
for (const [street, x, z, mph, yaw] of [
  ['Bryant north side', 51, -265, 25, -1.57], ['Bryant south side', 48, -243, 25, -1.57],
  ['Townsend at Fourth', -288, 120, 20, 1.57], ['Townsend at Second', 285, 144, 20, -1.57],
  ['Fourth', -287, -15, 20, 3.14], ['Zoe', -121, -142, 15, 0]
]) ok(street + ' speed limit facing the approach', City.hw.filter(([k, X, , Z, , , o]) => k === 'face' && o.n === 'speed' + mph && hypot(X - x, Z - z) < 2 && Math.cos(o.yaw - yaw) > .99).length, 1, 1);
const Posts = new Function('City', 'Sim', 'window', fs.readFileSync(__dirname + '/../src/posts.js', 'utf8') + '\nreturn Posts;')(City, Sim, {}), all = Posts.all = Posts.place(), o = [0, 0, 0];
const gap = L => all.reduce((a, p) => { for (const l of L) { if (l.far(p.x, p.z, 3)) continue; const [q] = l.near(p.x, p.z, 0, l.len, 3); a = min(a, q); } return a; }, 9), on = (x0, x1, z0, z1) => all.filter(p => p.x > x0 && p.x < x1 && p.z > z0 && p.z < z1).length;
console.log('left out, because of:', JSON.stringify(Posts.left));
ok('posts', all.length, 150, 260); ok('on 3rd, Townsend to King', on(4, 7, 142, 230), 24, 28); ok('on 3rd south of King', on(4, 7, 270, 320), 16, 18); ok('on 2nd, west', on(268, 272, -245, 115), 60, 110); ok('on 2nd, east', on(280, 284, -245, 115), 50, 100); ok('on Townsend before 3rd', on(-72, -18, 137, 141), 14, 18);
ok('from the middle of a lane, m', gap(Sim.lanes.filter(l => !l.rail)), 1.1, 9); ok('from the middle of a bicycle lane, m', gap(Sim.bikes), .42, 9);
let near = 0; for (const p of all) City.nearPosts(p.x, p.z, s => { if (hypot(s[0] - p.x, s[1] - p.z) < .3) near++; }); ok('in the list of what stops a car', near, 0, 0);
{ // straight over one at 30 mph, then away
  const p = all.find(p => p.z > 150 && p.x < 10), car = { p: [p.x + .3, 0, p.z + 12], yaw: 0, aft: 0, v: [0, 0, -13.4], half: [.95, 2.28] }; let down = 0, t = 0, still = 0;
  for (; t < 6; t += 1 / 60) { car.p[2] -= 13.4 / 60; Posts.step(1 / 60, car); const l = hypot(p.lx, p.lz); down = max(down, l); if (!p.busy && down) { still = still || t; } }
  ok('pressed down to, rad', down, .9, 1.45); ok('at rest again after, s', still - .7, .2, 2.5); ok('stays crooked by, rad', hypot(p.lx, p.lz), .02, .25);
}
process.exit(bad ? 1 : 0);
