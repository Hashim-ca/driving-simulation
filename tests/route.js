// Finding the way: node tests/route.js [trips] [seed]
// A thousand trips from anywhere to anywhere: all along lanes in their direction, by turns that are allowed, never in the bus lane or on the tracks, none longer than it has to be.
// Every place can be reached. The words fit the turns. Who leaves the way gets a new one, and arrives.
const fs = require('fs'),
  path = require('path'),
  SRC = process.env.SRC || path.join(__dirname, '../src');
const Route = require(SRC + '/route.js'),
  Places = require(SRC + '/places.js');
const { Sim, City, d } = process.env.NET ? require(process.env.NET)() : require('./town.js')(SRC, 10, 0);
const { abs, atan2, cos, hypot, max, min, sin, PI } = Math,
  wrap = Route.wrap,
  TRIPS = +process.argv[2] || 1000;
let seed = +process.argv[3] || 5;
const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647,
  any = L => L[Math.floor(rnd() * L.length)];
let bad = 0;
const ok = (name, good, note = '') => {
  if (!good) bad++;
  console.log(`${good ? 'ok  ' : 'FAIL'} ${name}${note !== '' ? ': ' + note : ''}`);
};
const some = L => L.slice(0, 4).join(' | ');

const names = [];
for (const [n, L] of d.names)
  for (const l of L) for (let i = 0; i + 3 < l.length; i += 2) names.push([n, l[i] / 100, l[i + 1] / 100, l[i + 2] / 100, l[i + 3] / 100]);
const W = {};
new Function('window', fs.readFileSync(SRC + '/tech_list.js', 'utf8'))(W);
const t0 = process.cpuUsage(),
  net = Route.build({ Sim, d, names, City }),
  t1 = process.cpuUsage(t0),
  list = Places.build({ shops: d.shops, offices: W.TECH, names, play: d.play });
console.log(
  `     ${net.ways.length} lanes, ${net.ways.reduce((a, w) => a + w.exits.length, 0)} turns, worked out in ${Math.round((t1.user + t1.system) / 1e3)} ms; ${list.length} places`,
);

// ---------- what the city says, looked up afresh, without the network of route.js
const links = Sim.links.filter(k => !k.rail && !k.bike),
  tmp = [0, 0, 0],
  open = links.filter(k => !k.bus),
  bus = links.filter(k => k.bus);
const beside = (L, x, z, yaw, far, turn = 0.5) =>
  L.some(k => {
    const P = k.L || k,
      a = k.L ? k.a : 0,
      b = k.L ? k.b : P.len;
    if (P.far(x, z, far)) return false;
    const [q, s] = P.near(x, z, a, b, far);
    return q < far && abs(wrap(P.at(s, tmp)[2] - yaw)) < turn;
  });
const alley = net.ways.filter(w => w.alley).map(w => w.path);
const onAlley = (x, z, yaw) => beside(alley, x, z, yaw, 0.5);
const crossing = (x, z) => Sim.J.some(j => hypot(j.x - x, j.z - z) < 48);
// one-way alleys, by the city's signs and OpenStreetMap: [name, x from, to, z from, to, the way one drives]
const ONEWAY = [
  ['Zoe St', -128, -122, -246, -70, 0, -1],
  ['Stanford St', 207, 213, -54, 120, 0, -1],
  ['Ritch St', -69, -63, -246, -70, 0, 1],
  ['Ritch St', -69, -63, -54, 120, 0, -1],
  ['Welsh St', -262, -132, -190, -184, -1, 0],
  ['Freelon St', -262, -132, -131, -125, 1, 0],
  ['South Park, north side', 70, 210, -178, -170, -1, 0],
  ['South Park, south side', 70, 210, -146, -138, 1, 0],
  ['3rd St', -11, 11, -290, 305, 0, -1],
  ['4th St', -291, -263, -290, 118, 0, 1], // between Townsend and King it is open both ways
  ['Bryant St', -340, 262, -264, -246, 1, 0],
  ['Sterling St', 369, 383, -292, -271, 0, -1],
];

function check(r, found) {
  // goes along the line and notes whatever is wrong
  const P = r.pts,
    note = (k, x) => (found[k] = found[k] || []).push(x);
  let red = 0,
    track = 0,
    lost = 0;
  if (r.chain.slice(1).some(w => /^Sterling /.test(w.name))) note('the wrong way', 'over the ramp to the bridge');
  for (const q of r.steps) {
    if (q.turn !== 'U' || r.chain[0].rim) continue;
    for (let i = 0; i + 1 < P.length; i++) {
      if (r.s[i] < q.at - 1 || r.s[i] > q.at + 3) continue; // the turn itself is one straight piece from lane to lane
      const n = Math.ceil((r.s[i + 1] - r.s[i]) / 0.5);
      if (r.s[i + 1] - r.s[i] < 25)
        for (let k = 0; k <= n; k++)
          if (City.surf(P[i][0] + ((P[i + 1][0] - P[i][0]) * k) / n, P[i][1] + ((P[i + 1][1] - P[i][1]) * k) / n))
            note('over a kerb', `turning round on ${q.name} at ${P[i][0].toFixed(0)},${P[i][1].toFixed(0)}`);
    }
  }
  for (const q of r.steps)
    if (q.turn === 'U' && !q.first && !r.chain[0].rim && /^(3rd|4th|Sterling) /.test(q.name))
      note('the wrong way', 'turns round on ' + q.name);
  for (let s = 0, i = 0; s < r.len; s += 2) {
    while (i + 2 < P.length && r.s[i + 1] < s) i++;
    const l = r.s[i + 1] - r.s[i] || 1,
      t = (s - r.s[i]) / l,
      x = P[i][0] + (P[i + 1][0] - P[i][0]) * t,
      z = P[i][1] + (P[i + 1][1] - P[i][1]) * t,
      yaw = atan2(-(P[i + 1][0] - P[i][0]), -(P[i + 1][1] - P[i][1])),
      here = `${x.toFixed(0)},${z.toFixed(0)}`;
    red = beside(bus, x, z, yaw, 1.1, 0.35) ? red + 2 : 0;
    if (red > 12) {
      note('in the bus lane', here);
      red = -1e9;
    }
    track = beside(Sim.rails, x, z, yaw, 0.9, 0.3) ? track + 2 : 0;
    if (track > 12) {
      note('on the tracks', here);
      track = -1e9;
    }
    const lane = beside(open, x, z, yaw, 1.2) || onAlley(x, z, yaw);
    lost = lane ? 0 : lost + 2;
    if (lost > 34 && !crossing(x, z) && !r.steps.some(q => q.turn === 'U' && abs(q.at - s) < 60)) {
      note('beside every lane', here);
      lost = -1e9;
    }
    const behind = r.chain[0].rim && s < 60; // the car stands behind the last junction, before the wall at the end of the map: there it can only turn round
    if (behind) continue;
    for (const [n, x0, x1, z0, z1, dx, dz] of ONEWAY)
      if (x > x0 && x < x1 && z > z0 && z < z1 && -sin(yaw) * dx - cos(yaw) * dz < -0.5) note('the wrong way', `${n} ${here}`);
  }
}
// turns: each one is a movement the traffic makes, or an arrow painted on the road, or belongs to an alley; none against a sign
const lefts = d.arr.filter(a => !a[0]).map(a => [a[1] / 100, a[2] / 100, a[3]]),
  rights = d.arr.filter(a => a[0]).map(a => [a[1] / 100, a[2] / 100, a[3]]),
  signs = d.signs.map(q => [d.sgn[q[0]], q[1] / 100, q[2] / 100, q[3]]);
const moves = links.flatMap(k =>
  k.mv.filter(m => !m.only && !m.to.bus).map(m => ({ turn: m.turn, a: k.at(k.len, [0, 0, 0]), b: m.to.at(0, [0, 0, 0]) })),
);
function turns(found) {
  const note = (k, x) => (found[k] = found[k] || []).push(x);
  for (const w of net.ways)
    for (const e of w.exits) {
      if (w.alley || e.to.alley) continue;
      const a = w.path.at(w.len, [0, 0, 0]),
        b = e.to.path.at(e.in, [0, 0, 0]),
        here = `${w.name} ${e.turn} ${e.to.name} at ${a[0].toFixed(0)},${a[1].toFixed(0)}`,
        made = moves.some(m => m.turn === e.turn && hypot(m.a[0] - a[0], m.a[1] - a[1]) < 2 && hypot(m.b[0] - b[0], m.b[1] - b[1]) < 2);
      const paint =
        e.turn !== 'S' &&
        (e.turn === 'L' ? lefts : rights).some(q => {
          const ahead = (a[0] - q[0]) * -sin(a[2]) + (a[1] - q[1]) * -cos(a[2]),
            side = (a[0] - q[0]) * cos(a[2]) - (a[1] - q[1]) * sin(a[2]);
          return ahead > -14 && ahead < 80 && abs(side) < 14 && abs(wrap(q[2] - a[2])) < 0.8;
        });
      if (!made && !paint) note('a turn nobody makes', here);
      if (
        e.turn !== 'S' &&
        !paint &&
        signs.some(
          q => q[0] === (e.turn === 'L' ? 'noleft' : 'noright') && hypot(q[1] - w.j.x, q[2] - w.j.z) < 28 && abs(wrap(q[3] - a[2])) < 0.5,
        )
      )
        note('against a sign', here);
    }
}
{
  const f = {};
  turns(f);
  ok(
    'turns at the lights are allowed ones',
    !Object.keys(f).length,
    Object.entries(f)
      .map(([k, v]) => `${v.length} ${k}: ${some(v)}`)
      .join('; '),
  );
}

{
  // the right turns off 3rd run through the turning lane at the kerb: nothing may stand in the way there, and both corners need one
  const L = net.ways.flatMap(w => w.exits.filter(e => e.pocket).map(e => ({ w, e }))),
    hits = [];
  for (const { w, e } of L)
    for (let i = 0; i + 1 < e.pts.length; i++)
      for (let k = 0; k < 5; k++) {
        const x = e.pts[i][0] + ((e.pts[i + 1][0] - e.pts[i][0]) * k) / 5,
          z = e.pts[i][1] + ((e.pts[i + 1][1] - e.pts[i][1]) * k) / 5;
        City.nearPosts(x, z, p => {
          if (hypot(p[0] - x, p[1] - z) < 1.05 + p[2]) hits.push(`${w.name} to ${e.to.name} at ${x.toFixed(1)},${z.toFixed(1)}`);
        });
      }
  const to = [...new Set(L.map(q => q.e.to.name))].sort().join(' and ');
  ok(
    'right turns off 3rd have room',
    !hits.length && to === 'Brannan St and Bryant St',
    `${L.length} ways, to ${to}${hits.length ? '; ' + some(hits) : ''}`,
  );
}

const start = () => {
  for (;;) {
    const w = any(net.ways);
    if (w.bus || w.len < 20) continue;
    const s = 4 + rnd() * (w.len - 8),
      p = w.path.at(s, [0, 0, 0]);

    return { x: p[0], z: p[1], yaw: p[2] + (rnd() < 0.15 ? PI : 0) };
  }
};
{
  // trips
  const found = {},
    L = [],
    long = [],
    words = [];
  let none = 0,
    ms = 0,
    worst = 0,
    n = 0,
    again = 0;
  for (; n < TRIPS; n++) {
    const from = start(),
      place =
        rnd() < 0.6
          ? any(list)
          : (() => {
              const p = start();
              return { x: p.x + rnd() * 20 - 10, z: p.z + rnd() * 20 - 10, name: 'a spot' };
            })(),
      goal = Route.goal(net, place),
      t = process.hrtime.bigint(),
      r = Route.find(net, from, goal),
      took = Number(process.hrtime.bigint() - t) / 1e6;
    ms += took;
    worst = max(worst, took);
    if (!r) {
      none++;
      continue;
    }
    check(r, found);
    const flat = abs(r.pts[r.pts.length - 1][0] - from.x) + abs(r.pts[r.pts.length - 1][1] - from.z),
      first = r.steps[0].turn === 'U';
    L.push(r.len / max(60, flat));
    if (r.len > flat * 1.5 + 1950)
      long.push(`${from.x.toFixed(0)},${from.z.toFixed(0)} to ${place.name}: ${r.len.toFixed(0)} m for ${flat.toFixed(0)}`);
    if (!first && r.steps.some(q => q.turn === 'U')) again++;
    // the words: what is said has to be what the line does
    for (const q of r.steps) {
      if (q.turn !== 'L' && q.turn !== 'R') continue;
      if (q.first || r.steps.some(o => o.turn === 'U' && q.at - o.at >= 0 && q.at - o.at < 12)) continue; // just turned round: the line before points the other way

      const at = (s, o = []) => {
          let i = 0;
          while (i + 2 < r.pts.length && r.s[i + 1] < s) i++;
          return atan2(-(r.pts[i + 1][0] - r.pts[i][0]), -(r.pts[i + 1][1] - r.pts[i][1]));
        },
        a = at(max(0, q.at - 3)),
        e = r.steps.find(o => o.at > q.at + 1),
        b = at(min(q.at + 26, e ? max(q.at + 12, e.at - 1) : r.len)),
        t = wrap(b - a);
      if (abs(t) > 0.5 && t > 0 !== (q.turn === 'L'))
        words.push(
          `from ${from.x.toFixed(0)},${from.z.toFixed(0)},${from.yaw.toFixed(1)} to ${place.name}: ${Route.say(q)} but the line turns ${t.toFixed(1)} at ${q.at.toFixed(0)} of ${r.len.toFixed(0)}`,
        );
      if (!q.name) words.push('a turn into a street without a name');
      if (q.lanes && !q.lanes.some(l => l.ok)) words.push('no lane is right for ' + Route.say(q));
    }
  }
  L.sort((a, b) => a - b);
  ok(`${n} trips, each has a way`, !none, none || '');
  for (const k of ['in the bus lane', 'on the tracks', 'beside every lane', 'the wrong way', 'over a kerb'])
    ok(`never ${k}`, !found[k], found[k] ? found[k].length + ' times: ' + some(found[k]) : '');
  ok(
    'no trip much longer than it has to be',
    !long.length,
    `${L[L.length >> 1].toFixed(2)} times the blocks between (median), ${L[Math.floor(L.length * 0.95)].toFixed(2)} (one in twenty)${long.length ? '; ' + long.length + ': ' + some(long) : ''}`,
  );
  ok('turning round on the way only where a street ends', again < n * 0.12, again + ' trips');
  ok('words fit the turns', !words.length, words.length ? words.length + ': ' + some(words) : '');
  console.log(`     ${(ms / n).toFixed(2)} ms a trip, ${worst.toFixed(1)} at worst`);
}
{
  // the ends of the map: from every lane that leads to a last junction, late in the block, where a guide is tempted to say "turn round"
  const found = {},
    none = [];
  let n = 0;
  for (const w of net.ways) {
    if (w.bus || w.alley || w.len < 30) continue;
    for (const left of [10, 16, 24, 32, 45, 60]) {
      if (left > w.len - 2) continue;
      const p = w.path.at(w.len - left, [0, 0, 0]);
      for (let k = 0; k < 6; k++) {
        const place = any(list),
          r = Route.find(net, { x: p[0], z: p[1], yaw: p[2] }, Route.goal(net, place));
        n++;
        if (r) check(r, found);
        else none.push(`${p[0].toFixed(0)},${p[1].toFixed(0)} to ${place.name}`);
      }
    }
  }
  const all = Object.entries(found).map(([k, v]) => `${v.length} ${k}: ${some(v)}`);
  ok(
    `${n} trips from the last metres before a junction`,
    !all.length && !none.length,
    all.concat(none.length ? `${none.length} without a way: ${some(none)}` : []).join('; '),
  );
}
{
  // the search finds the quickest one: the same without looking ahead takes just as long
  let off = 0;
  for (let n = 0; n < 120; n++) {
    const from = start(),
      goal = Route.goal(net, any(list)),
      a = Route.find(net, from, goal),
      b = Route.find(net, from, goal, true);
    if (a && b && abs(a.cost - b.cost) > 0.01) off++;
  }
  ok('there is no quicker way than the one found', !off, off || '');
}
{
  // places
  const far = [],
    none = [],
    seen = new Map(),
    S = [
      { x: 668, z: 52, yaw: -0.85 },
      { x: 1, z: -120, yaw: 0 },
      { x: -200, z: 236, yaw: PI / 2 },
      { x: 500, z: -254, yaw: -PI / 2 },
    ];
  for (const p of list) {
    const g = Route.goal(net, p);
    for (const s of S) {
      const r = Route.find(net, s, g);
      if (!r) {
        none.push(p.name);
        break;
      }
      if (r.goal.q > 105) far.push(`${p.name} ${r.goal.q.toFixed(0)} m`);
    }
    if (seen.has(p.name + p.addr)) none.push('twice: ' + p.name);
    seen.set(p.name + p.addr, 1);
    if (!p.addr || !Places.GROUPS.includes(p.group)) none.push('no address or group: ' + p.name);
  }
  ok('every place can be reached', !none.length, none.length ? none.length + ': ' + some(none) : '');
  ok('and the car stops within 105 m of it', !far.length, some(far));
  const find = (q, want) => {
    const p = Places.search(list, q, S[0])[0];
    ok(`looking for "${q}"`, p && want.test(p.name + ' ' + p.group), p && p.name);
  };
  for (const [q, w] of [
    ['caltrain', /^Caltrain/],
    ['calltrain', /^Caltrain/],
    ['Coffee', /Coffee$/],
    ['oracle', /^Oracle Park /],
    ['ball park', /^Oracle Park/],
    ['giants', /Oracle|Willie/],
    ['reds', /^Red's/],
    ["red's java house", /^Red's/],
    ['cafe centro', /^Caffe Centro/],
    ['sixtyfour', /^Sixtyfour/],
    ['south prak', /^South Park/],
    ['que viet', /^Quê Việt/],
    ['marina', /^South Beach Harbor/],
    ['gas', /^Shell/],
    ['680 2nd', /Chronicle|Seda|North/],
    ['4th and king', /4th & King/],
    ['utah', /Utah/],
  ])
    find(q, w);
  ok('nonsense finds nothing', !Places.search(list, 'xqzwv').length);
}
{
  // Facing south on one-way 3rd. Once pointed north, starting the turn onto Townsend must never bring back "Turn round".
  const from = { x: -3, z: 205, yaw: PI },
    wrong = [];
  let n = 0;
  for (const place of list) {
    const r = Route.find(net, from, Route.goal(net, place)),
      [first, q] = r.steps;
    if (!first.first || first.turn !== 'U' || q.name !== 'Townsend St' || !q.way) continue;
    n++;
    if (Route.follow(r, from).step !== first) wrong.push(place.name);
    for (let s = 0; s <= 50; s += 2) Route.follow(r, { x: -3, z: 205 - s, yaw: 0 });
    const [x, z, yaw] = q.way.path.at(q.way.len - 4, tmp);
    Route.follow(r, { x, z, yaw: yaw + (q.turn === 'L' ? 1 : -1) });
    if (r.step !== q || r.off) wrong.push(place.name);
    if (n === 1) {
      const again = Route.find(net, from, Route.goal(net, place));
      Route.follow(again, { ...from, yaw: 0 });
      for (let i = 0; i < 8; i++) Route.follow(again, from, 0.1);
      ok('turning back after lining up calls for a new way', again.off > 0.7);
    }
  }
  ok('the starting direction stays behind at Townsend', n > 0 && !wrong.length, `${wrong.length} errors in ${n} trips`);
}
{
  // on the way: a car that follows the line, and one that misses a turn
  const drive = (miss, from, place) => {
    let r = Route.find(net, from, Route.goal(net, place));
    if (!r) return 'no way';
    const car = { x: from.x, z: from.z, yaw: from.yaw };
    let ways = 0,
      lateMost = 0,
      away = 0,
      astray = null,
      back = 0;
    for (let t = 0; t < 1500; t += 0.1) {
      const v = 9 * 0.1;
      let next;
      if (astray) {
        astray.s += v;
        if (astray.s > astray.w.len - 1) {
          const e = astray.w.exits.find(q => q.turn === 'S') || astray.w.exits[0];
          if (!e) return 'left the map';
          astray = { w: e.to, s: e.in };
        }
        next = astray.w.path.at(astray.s, [0, 0, 0]);
      } else {
        const s = min(r.len, r.at + v + 0.3);
        let i = r.i;
        while (i + 2 < r.pts.length && r.s[i + 1] < s) i++;
        const l = r.s[i + 1] - r.s[i] || 1,
          k = (s - r.s[i]) / l,
          a = r.pts[i],
          b = r.pts[i + 1];
        next = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, atan2(-(b[0] - a[0]), -(b[1] - a[1]))];
      }
      car.x = next[0];
      car.z = next[1];
      car.yaw = next[2];
      Route.follow(r, car, 0.1);
      if (miss && !ways && !astray && r.step && /[LR]/.test(r.step.turn) && r.step.way && abs(r.step.at - r.at) < 1.5) {
        const e = r.step.way.exits.find(q => q.turn === 'S' && q.at > r.step.way.len - 1);
        if (e) {
          astray = { w: e.to, s: e.in };
          away = 0;
        }
      }
      if (astray) away += 0.1;
      if (r.off > 0.7) {
        const n = Route.find(net, car, Route.goal(net, place));
        if (!n) return 'no new way';
        ways++;
        lateMost = max(lateMost, away);
        r = n;
        Route.follow(r, car, 0);
        astray = null;
        back = t;
      }
      if (r.left < 5 || (r.step.turn === 'end' && r.left < 14)) return { ways, lateMost, t };
    }
    return 'never there';
  };
  const wrong = [],
    late = [];
  let stray = 0;
  for (let n = 0; n < 260; n++) {
    const from = start(),
      p = any(list),
      o = drive(n % 2, { ...from }, p);
    if (typeof o === 'string') {
      if (o !== 'left the map') wrong.push(`${o}: ${from.x.toFixed(0)},${from.z.toFixed(0)} to ${p.name}`);
      continue;
    }
    if (!(n % 2) && o.ways)
      wrong.push(`${o.ways} new ways without leaving the old one: ${from.x.toFixed(0)},${from.z.toFixed(0)} to ${p.name}`);
    if (o.ways) {
      stray++;
      late.push(o.lateMost);
    }
  }
  late.sort((a, b) => a - b);
  ok(
    'who follows the line arrives, who misses a turn too',
    !wrong.length,
    wrong.length
      ? wrong.length + ': ' + some(wrong)
      : `${stray} new ways, ${late.length ? late[late.length >> 1].toFixed(1) + ' s after the turn (median), ' + late[late.length - 1].toFixed(1) + ' at most' : ''}`,
  );
  ok('a new way within three seconds of the missed turn', !late.length || late[late.length - 1] < 3.2);
}
for (const [m, s] of [
  [3, '10 ft'],
  [20, '70 ft'],
  [92, '300 ft'],
  [300, '1000 ft'],
  [330, '0.2 mi'],
  [1609, '1.0 mi'],
])
  ok(`${m} m`, Route.far(m) === s, Route.far(m));
console.log(bad ? bad + ' BAD' : 'all ok');
process.exitCode = bad ? 1 : 0;
