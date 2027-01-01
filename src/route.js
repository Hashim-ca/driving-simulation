// Route: from where the car stands to any place, along real lanes, and what to say on the way. No pictures and no page in here: nav.js draws, tests/route.js tries it.
//
//   Route.build({ Sim, d, names })          the network, once, when the map is first opened (a few milliseconds). d: names, arr, signs, sgn, play of the city map
//   Route.goal(net, place)                  where a car can stop for a place { x, z, nx, nz, street }: a list of spots on lanes, best first
//   Route.find(net, { x, z, yaw }, goal)    the fastest way there as { pts, s, steps, len, time }, or null
//   Route.fields(Sim.links, ends)           for the traffic: seconds from every lane to each way out of the map
//   Route.follow(route, { x, z, yaw })      how far along the car is; off: it has left the route
//
// Roads are the lanes the traffic drives on (Sim.links), without the bus lanes, the tracks and the bicycle lanes, plus the alleys, where no traffic drives in the game.
// Turns are those the traffic makes, plus those that are painted on the road (arrows in the map) and that traffic here leaves out, minus those a sign forbids.
// On 3rd the right turns have a lane of their own beyond the bus lane: one crosses that quickly, and never drives along it.
// Nobody is told to turn round on a one-way street. The one exception stands behind the last junction, with nothing but the wall at the end of the map ahead. King St and the bridge ramp end at the wall too, and lead
// nowhere else: who is on them goes to the end and turns round there.
const Route = {};
if (typeof window !== 'undefined') window.Route = Route;
{
  const { abs, atan2, cos, hypot, max, min, sin, round } = Math;
  const wrap = a => atan2(sin(a), cos(a));
  const RIM = 9; // metres the car keeps from the wall at the end of the map
  const CHANGE = 30, // metres a change of lane takes
    SHORT = 14; // and when there is little room left
  const ONEWAY = /^(3rd|4th|Bryant|Sterling) /; // nobody turns round at their ends; Bryant is open both ways east of 2nd, and there one may where no kerb lies between
  const RAMP = /^Sterling /; // up to the bridge and out of the map: a way to nowhere
  const ALLEY = 5.2,
    TOP = 13.4; // metres a second: in an alley, and the fastest anybody gets anywhere
  const WAIT = { S: 8, R: 9, L: 14 }; // seconds lost at a junction with lights, on average
  const YIELD = { S: 1, R: 3, L: 5 }; // and where an alley comes out
  const ROUND = 45; // turning round costs as much as this many seconds: it is the last resort

  // Alleys, from the city's one-way signs and OpenStreetMap (data/out_streets.json); the lines of one-way ones run the way one may drive.
  // For the ones east of 2nd (De Boom, Federal, Colin P. Kelly, Delancey) no sign says one-way, so they are taken as open both ways.
  // side: metres from the middle of the alley to the middle of the lane. 0: one car wide, whoever comes first drives in the middle
  const ALLEYS = {
    'South Park': { side: 1.7, ring: -0.5 },
    'Jack London Alley': { side: 1 },
    'Taber Pl': { side: 0 },
    'Varney Pl': { side: 0 },
    'De Boom St': { side: 1.5 },
    'Federal St': { side: 1.5 },
    'Colin P. Kelly Junior St': { side: 1.2 },
    'Delancey St': { side: 1.8 },
    'Lusk St': { side: 0 },
    'Ritch St': { side: 0, one: true },
    'Zoe St': { side: 0, one: true },
    'Welsh St': { side: -0.3, one: true },
    'Freelon St': { side: 0.6, one: true },
    'Stanford St': { side: 0, one: true },
  };
  // Clyde St and Clarence Pl are not in it: in the game they are raised like a pavement. West of 4th the alleys lead out of the map, and Delancey St east of 560 is only a bank under Bryant
  const LIMITS = [-272, 570];

  // ---------- the network
  const tmp = [0, 0, 0],
    tmp2 = [0, 0, 0];
  const heading = (path, s) => path.at(max(0, min(path.len, s)), tmp2)[2];
  const turned = (from, to) => {
    const t = wrap(to - from);
    return abs(t) < 0.6 ? 'S' : abs(t) > 2.65 ? 'U' : t > 0 ? 'L' : 'R';
  };

  // the part of a path that lies inside the map, or null
  function inside(path, play) {
    const [x0, x1, z0, z1] = [play[0] + RIM, play[1] - RIM, play[2] + RIM, play[3] - RIM];
    let a = -1,
      b = -1;
    for (let s = 0; ; s = min(path.len, s + 1)) {
      path.at(s, tmp);
      if (tmp[0] > x0 && tmp[0] < x1 && tmp[1] > z0 && tmp[1] < z1) {
        if (a < 0) a = s;
        b = s;
      } else if (a >= 0) break;
      if (s >= path.len) break;
    }
    return b - a > 6 ? [a, b] : null;
  }

  // the name of the street a lane runs along: the nearest named line that points the same way
  function nameAt(names, x, z, yaw) {
    let best = 1e9,
      name = '';
    for (const [n, a, b, c, e] of names) {
      const ex = c - a,
        ez = e - b,
        l = hypot(ex, ez);
      if (l < 1 || abs(ex * -sin(yaw) + ez * -cos(yaw)) / l < 0.8) continue;
      const t = max(0, min(1, ((x - a) * ex + (z - b) * ez) / (l * l)));
      const q = hypot(x - a - ex * t, z - b - ez * t);
      if (q < best) {
        best = q;
        name = n;
      }
    }
    return best < 28 ? name : '';
  }

  const TIGHT = 0.6; // a sharp turn does not swing out further than half its width
  // a smooth way from a to b, both [x, z, yaw]: straight on to where the two lines meet, rounded off
  function curve(a, b) {
    const ax = -sin(a[2]),
      az = -cos(a[2]),
      bx = -sin(b[2]),
      bz = -cos(b[2]),
      D = ax * bz - az * bx,
      dx = b[0] - a[0],
      dz = b[1] - a[1],
      l = hypot(dx, dz);
    let t = abs(D) > 0.2 ? (dx * bz - dz * bx) / D : l / 2,
      u = abs(D) > 0.2 ? (dx * az - dz * ax) / D : -l / 2;
    t = max(l * 0.2, min(l * TIGHT, t * 0.7));
    u = min(-l * 0.2, max(-l * TIGHT, u * 0.7));
    const c1 = [a[0] + ax * t, a[1] + az * t],
      c2 = [b[0] + bx * u, b[1] + bz * u],
      o = [];
    for (let i = 0; i <= 12; i++) {
      const v = i / 12,
        w = 1 - v,
        k = [w * w * w, 3 * w * w * v, 3 * w * v * v, v * v * v];
      o.push([k[0] * a[0] + k[1] * c1[0] + k[2] * c2[0] + k[3] * b[0], k[0] * a[1] + k[1] * c1[1] + k[2] * c2[1] + k[3] * b[1]]);
    }
    return o;
  }

  Route.build = o => {
    const g = Route.steps(o);
    for (;;) {
      const v = g.next();
      if (v.done) return v.value;
    }
  };
  Route.steps = function* ({ Sim, d, names, City }) {
    // the same in small steps, so that the map can be moved meanwhile
    const Path = Sim.Path,
      ways = [],
      of = new Map(),
      play = d.play;
    const add = (path, o) => {
      const w = { id: ways.length, path, len: path.len, exits: [], sides: [], rim: false, start: false, ...o };
      ways.push(w);
      return w;
    };

    // lanes
    for (const k of Sim.links) {
      if (k.rail || k.bike) continue;
      const whole = k.L.cut(k.a, k.b),
        r = inside(whole, play);
      if (!r) continue;
      const cut = r[0] > 0.5 || r[1] < whole.len - 0.5,
        path = cut ? whole.cut(r[0], r[1]) : whole;
      path.at(path.len / 2, tmp);
      const w = add(path, {
        st: k.st,
        sg: k.L.sg,
        bus: !!k.bus,
        j: k.j,
        speed: k.lim * 0.8,
        name: nameAt(names, ...tmp),
        rim: r[1] < whole.len - 0.5 || !k.j,
        cut: r[0],
      });
      of.set(k, w);
      yield;
    }
    yield* beside([...of.values()]);

    // turns at the lights: as the traffic makes them
    const d2 = q => q / 100,
      signs = (d.signs || [])
        .filter(q => /^(noleft|noright)$/.test(d.sgn[q[0]]))
        .map(q => ({ L: d.sgn[q[0]] === 'noleft', x: d2(q[1]), z: d2(q[2]), yaw: q[3] }));
    const lefts = (d.arr || []).filter(a => !a[0]).map(a => ({ x: d2(a[1]), z: d2(a[2]), yaw: a[3] }));
    const painted = w =>
      lefts.some(a => {
        const [q, s] = w.path.near(a.x, a.z);
        return q < 14 && w.len - s < 75 && abs(wrap(a.yaw - heading(w.path, s))) < 0.5;
      });
    const forbidden = (w, turn) => {
      // a sign at the junction, for whoever comes this way, unless the arrow on the road says otherwise
      const yaw = heading(w.path, w.len),
        hit = signs.some(q => q.L === (turn === 'L') && hypot(q.x - w.j.x, q.z - w.j.z) < 30 && abs(wrap(q.yaw - yaw)) < 0.5);
      return hit && !(turn === 'L' && painted(w));
    };
    for (const [k, w] of of) {
      yield;
      if (w.rim) continue;
      for (const m of k.mv) {
        const to = of.get(m.to);
        if (!to || to.bus || RAMP.test(to.name) || m.only || to.cut > 0.5 || (m.turn !== 'S' && forbidden(w, m.turn))) continue;
        w.exits.push({ at: w.len, to, in: 0, turn: m.turn, pts: m.P.p.map(p => [p[0], p[1]]), time: WAIT[m.turn] });
      }
    }
    const lefter = w =>
      [...of.values()].some(o => {
        if (o === w || o.j !== w.j || o.st !== w.st || o.sg !== w.sg) return false;
        w.path.at(w.len, tmp);
        o.path.at(o.len, tmp2);
        return (tmp2[0] - tmp[0]) * -cos(tmp[2]) + (tmp2[1] - tmp[1]) * sin(tmp[2]) > 0.5;
      });
    for (const w of of.values()) {
      // left turns painted on the road that no traffic takes here: from King to 2nd and 3rd, from the Embarcadero to Brannan and Bryant
      yield;
      if (w.rim || w.bus || w.exits.some(e => e.turn === 'L') || lefter(w) || !painted(w)) continue;
      const a = w.path.at(w.len, [0, 0, 0]);
      const T = [...of.values()]
        .filter(o => o.st !== w.st && !o.bus && w.j.outs.some(q => of.get(q.out) === o))
        .map(o => ({ o, b: o.path.at(0, [0, 0, 0]) }))
        .filter(q => turned(a[2], q.b[2]) === 'L');
      T.sort((p, q) => hypot(p.b[0] - a[0], p.b[1] - a[1]) - hypot(q.b[0] - a[0], q.b[1] - a[1]));
      if (T.length && !forbidden(w, 'L')) w.exits.push({ at: w.len, to: T[0].o, in: 0, turn: 'L', pts: curve(a, T[0].b), time: WAIT.L });
    }

    pockets(
      of,
      (d.arr || []).filter(a => a[0]).map(a => ({ x: d2(a[1]), z: d2(a[2]) })),
      room(City, Sim),
    );
    alleys(Path, d, play, add);
    yield* joints(ways, Sim.rails || []);
    const net = { ways, play, Path, paved: (x, z) => !City || !City.surf || City.surf(x, z) === 0 };
    for (const w of ways) {
      w.box = [1e9, -1e9, 1e9, -1e9];
      for (const p of w.path.p) {
        w.box = [min(w.box[0], p[0]), max(w.box[1], p[0]), min(w.box[2], p[1]), max(w.box[3], p[1])];
      }
    }
    return net;
  };

  // Is there room for the car at this spot? Posts, racks of scooters and parked cars stand at the kerb, and here and there in a turning lane
  const WIDTH = 1.2;
  const room = (City, Sim) => (x, z) => {
    let free = true;
    if (City && City.nearPosts) City.nearPosts(x, z, p => (free = free && hypot(p[0] - x, p[1] - z) > WIDTH + p[2]));
    for (const s of (free && Sim.standing) || []) {
      const dx = x - s.x,
        dz = z - s.z;
      if (abs(dx) + abs(dz) > 9) continue;
      const along = abs(dx * sin(s.yaw) + dz * cos(s.yaw)),
        across = abs(dx * cos(s.yaw) - dz * sin(s.yaw));
      if (along < Sim.TYPES[s.type] / 2 + 0.4 && across < Sim.halfW(s.type) + WIDTH - 0.1) return false;
    }
    return free;
  };
  const clear = (pts, free) =>
    // every metre of a line
    pts.every((p, i) => {
      if (!i) return free(...p);
      const q = pts[i - 1],
        n = max(1, round(hypot(p[0] - q[0], p[1] - q[1])));
      for (let k = 1; k <= n; k++) if (!free(q[0] + ((p[0] - q[0]) * k) / n, q[1] + ((p[1] - q[1]) * k) / n)) return false;
      return true;
    });

  // Right turns from a lane of their own beyond the bus lane, where right arrows are painted (3rd at Brannan and at Bryant): early, with an easy curve, or late and dearer.
  // At Brannan a rack of scooters stands in that lane: there one moves over behind it
  function pockets(of, arrows, free) {
    for (const w of of.values()) {
      const bus = w.sides.find(o => o.right && o.to.bus);
      if (w.bus || w.rim || !bus) continue;
      const turn = bus.to.exits.find(e => e.turn === 'R');
      if (!turn) continue;
      const end = w.path.at(w.len, [0, 0, 0]),
        off = a => (a.x - end[0]) * cos(end[2]) - (a.z - end[1]) * sin(end[2]),
        ahead = a => (a.x - end[0]) * -sin(end[2]) + (a.z - end[1]) * -cos(end[2]),
        arrow = arrows.find(a => off(a) > 4.5 && off(a) < 14 && ahead(a) > -40 && ahead(a) < 12);
      if (!arrow) continue;
      const side = off(arrow);
      for (const [from, over, more, part] of [
        [54, 30, 0, 1],
        [29, 17, 4, 1],
        [16, 15, 7, 0.8], // part: not all the way over
      ]) {
        if (w.len < from + 4) continue;
        const pts = [];
        for (let i = 0; i <= 10; i++) {
          const t = i / 10,
            p = w.path.at(w.len - from + over * t, [0, 0, 0]),
            q = side * part * t * t * (3 - 2 * t);
          pts.push([p[0] + cos(end[2]) * q, p[1] - sin(end[2]) * q]);
        }
        const stop = [end[0] + cos(end[2]) * side * part, end[1] - sin(end[2]) * side * part, end[2]];
        pts.push(...curve(stop, turn.to.path.at(0, [0, 0, 0])));
        if (!clear(pts, free)) continue;
        w.exits.push({ at: w.len - from, to: turn.to, in: 0, turn: 'R', pts, time: WAIT.R + more, lead: from, pocket: true });
      }
    }
  }

  // Lanes side by side: for each lane its neighbours the same way, how far along they lie beside it (a to b), and which side
  function* beside(lanes) {
    const p = [0, 0, 0],
      q = [0, 0, 0];
    for (const w of lanes)
      for (const o of lanes) {
        if (o === lanes[0]) yield;
        if (o === w || o.st !== w.st || o.sg !== w.sg) continue;
        let a = -1,
          b = -1,
          off = 0;
        for (let s = 0; s <= w.len; s += 5) {
          w.path.at(s, p);
          const [d, u] = o.path.near(p[0], p[1], 0, o.len, 5);
          if (d < 2.2 || d > 4.8 || u < 0.5 || u > o.len - 0.5) {
            if (a >= 0) break;
            continue;
          }
          o.path.at(u, q);
          off = (q[0] - p[0]) * cos(p[2]) - (q[1] - p[1]) * sin(p[2]);
          if (a < 0) a = s;
          b = s;
        }
        if (b - a > 14) w.sides.push({ to: o, right: off > 0, a, b });
      }
  }

  // one-way lanes of the alleys
  function alleys(Path, d, play, add) {
    for (const [name, lines] of d.names) {
      const A = ALLEYS[name];
      if (!A) continue;
      for (const l of lines) {
        let p = [];
        for (let i = 0; i < l.length; i += 2) p.push([l[i] / 100, l[i + 1] / 100]);
        if (p.every(q => q[0] < LIMITS[0]) || p.some(q => q[0] > LIMITS[1])) continue;
        const ring = hypot(p[0][0] - p[p.length - 1][0], p[0][1] - p[p.length - 1][1]) < 1,
          one = A.one || ring;
        const make = q => {
          const r = inside(new Path(q), play);
          if (!r) return;
          const path = shifted(Path, new Path(q).cut(r[0], r[1]), ring ? A.ring : A.side);
          add(path, { st: name, sg: '', name, alley: true, speed: ALLEY, bus: false, j: null, ring });
        };
        if (ring) {
          const w = p.reduce((a, q, i) => (q[0] < p[a][0] ? i : a), 0);
          make(p.slice(0, w + 1));
          make(p.slice(w));
        } // the oval: from its east end to its west end, and back
        else {
          make(p);
          if (!one) make(p.slice().reverse());
        }
      }
    }
  }
  function shifted(Path, path, side) {
    // the same line, side metres further to the right
    if (!side) return path;
    const o = [],
      n = Math.ceil(path.len / 4);
    for (let i = 0; i <= n; i++) {
      const s = (path.len * i) / n,
        a = path.at(max(0, s - 2), [0, 0, 0])[2],
        b = path.at(min(path.len, s + 2), [0, 0, 0])[2],
        m = a + wrap(b - a) / 2;
      path.at(s, tmp);
      o.push([tmp[0] + cos(m) * side, tmp[1] - sin(m) * side]);
    }
    return new Path(o);
  }

  // Where alleys meet streets and one another. Two ways are joined where their lines cross; at a junction with lights a lane ends before the crossing and the next one begins
  // after it, so every line reaches on a little at both ends
  const REACH = 13;
  function* joints(ways, rails) {
    const line = w => {
      // [x, z, metres along], and the box round it
      const a = w.path.at(0, [0, 0, 0]),
        b = w.path.at(w.len, [0, 0, 0]);
      const p = [
        [a[0] + sin(a[2]) * REACH, a[1] + cos(a[2]) * REACH, -REACH],
        ...w.path.p.map((q, i) => [q[0], q[1], w.path.s[i]]),
        [b[0] - sin(b[2]) * REACH, b[1] - cos(b[2]) * REACH, w.len + REACH],
      ];
      return { w, p, box: [min(...p.map(q => q[0])), max(...p.map(q => q[0])), min(...p.map(q => q[1])), max(...p.map(q => q[1]))] };
    };
    const cross = (A, B) => {
      // where they meet: metres along each, or null
      for (let m = 0; m + 1 < A.p.length; m++) {
        const p = A.p[m],
          q = A.p[m + 1],
          ex = q[0] - p[0],
          ez = q[1] - p[1],
          l = q[2] - p[2];
        if (max(p[0], q[0]) < B.box[0] || min(p[0], q[0]) > B.box[1] || max(p[1], q[1]) < B.box[2] || min(p[1], q[1]) > B.box[3]) continue;
        for (let n = 0; n + 1 < B.p.length; n++) {
          const r = B.p[n],
            t = B.p[n + 1],
            fx = t[0] - r[0],
            fz = t[1] - r[1],
            g = t[2] - r[2],
            D = ex * fz - ez * fx;
          if (abs(D) < 0.3 * l * g) continue;
          const u = ((r[0] - p[0]) * fz - (r[1] - p[1]) * fx) / D,
            v = ((r[0] - p[0]) * ez - (r[1] - p[1]) * ex) / D;
          if (u >= 0 && u <= 1 && v >= 0 && v <= 1) return [p[2] + u * l, r[2] + v * g];
        }
      }
      return null;
    };
    const outer = (w, s, right, bus) => !w.sides.some(o => o.right === right && o.a <= s + 3 && o.b >= s - 3 && (bus || !o.to.bus)); // no lane further out, those for buses counted or not
    const railed = pts => rails.some(R => pts.some(p => R.within(p[0], p[1], 1)));
    const L = ways.filter(w => !w.bus).map(line);
    for (const A of L)
      for (const B of L) {
        const w = A.w,
          o = B.w;
        if (B === L[0]) yield;
        if (w === o || (!w.alley && !o.alley) || A.box[1] < B.box[0] || A.box[0] > B.box[1] || A.box[3] < B.box[2] || A.box[2] > B.box[3])
          continue;
        if (w.alley && o.alley) {
          // one alley goes over into the next
          const end = w.path.at(w.len, [0, 0, 0]),
            begin = o.path.at(0, [0, 0, 0]);
          if (hypot(end[0] - begin[0], end[1] - begin[1]) < 4.6 && turned(end[2], begin[2]) !== 'U') {
            const P = w.path.at(max(w.len / 2, w.len - 4), [0, 0, 0]),
              Q = o.path.at(min(o.len / 2, 4), [0, 0, 0]);
            w.exits.push({
              at: max(w.len / 2, w.len - 4),
              to: o,
              in: min(o.len / 2, 4),
              turn: turned(P[2], Q[2]),
              pts: curve(P, Q),
              time: 1,
            });
            continue;
          }
        }
        const c = cross(A, B);
        if (!c) continue;
        const wide = w.alley && o.alley ? 6 : 8,
          at = min(w.len, c[0] - wide),
          on = max(0, c[1] + wide);
        if (at < 3 || c[1] + wide < -5 || on > o.len - 3) continue;
        const P = w.path.at(at, [0, 0, 0]),
          Q = o.path.at(on, [0, 0, 0]),
          turn = turned(P[2], Q[2]),
          right = turn === 'R';
        if (turn === 'S' || turn === 'U') continue;
        if (!w.alley && !outer(w, at, right, true)) continue; // one turns off from the outermost lane, and never through the bus lane
        if (!o.alley && !outer(o, on, right, false)) continue; // into the nearest one that is not for buses
        const pts = curve(P, Q);
        if (!railed(pts)) w.exits.push({ at, to: o, in: on, turn, pts, time: YIELD[turn] });
      }
  }

  // ---------- goals
  // place: { x, z } and, for a house, which way its front looks (nx, nz) and the name of its street
  Route.goal = (net, place) => {
    const L = [],
      { x, z, nx = 0, nz = 0, street = '' } = place;
    for (const w of net.ways) {
      if (w.bus || RAMP.test(w.name)) continue; // the ramp to the bridge is no place to stop
      const reach = 105;
      if (x < w.box[0] - reach || x > w.box[1] + reach || z < w.box[2] - reach || z > w.box[3] + reach) continue;
      const lo = min(4, w.len / 2),
        hi = max(lo, w.len - (w.rim ? 1 : 3)),
        [q, s] = w.path.near(x, z, lo, hi);
      if (q > reach) continue;
      w.path.at(s, tmp);
      const dx = x - tmp[0],
        dz = z - tmp[1],
        right = dx * cos(tmp[2]) - dz * sin(tmp[2]) > 0;
      let cost = q * (place.spot ? 8 : 2) + (right || place.spot ? 0 : 12) + (w.rim && !w.exits.length ? 25 : 0); // nobody wants to walk, or to cross the street
      if ((nx || nz) && -(dx * nx + dz * nz) < q * 0.5) cost += 40; // it would stop behind the house
      if (street && w.name !== street) cost += 25;
      if (!right && !place.spot && /^(King|The Emb)/.test(w.name)) cost += 45; // eight lanes and the trains lie between
      L.push({ w, s, q, right, cost });
    }
    return L.sort((a, b) => a.cost - b.cost); // all of them: here and there the best one can only be reached through streets outside the map
  };

  // ---------- the search: the shortest time first (A*)
  class Heap {
    // smallest .f first
    constructor() {
      this.a = [];
    }
    push(v) {
      const a = this.a;
      let i = a.length;
      a.push(v);
      while (i) {
        const p = (i - 1) >> 1;
        if (a[p].f <= v.f) break;
        a[i] = a[p];
        i = p;
      }
      a[i] = v;
    }
    pop() {
      const a = this.a,
        top = a[0],
        v = a.pop(),
        n = a.length;
      if (!n) return top;
      let i = 0;
      for (;;) {
        let c = i * 2 + 1;
        if (c >= n) break;
        if (c + 1 < n && a[c + 1].f < a[c].f) c++;
        if (a[c].f >= v.f) break;
        a[i] = a[c];
        i = c;
      }
      a[i] = v;
      return top;
    }
  }

  // where a drive can begin: lanes under or beside the car that run its way; else the nearest one, and the car has to turn first
  function starts(net, { x, z, yaw }) {
    const L = [];
    for (const w of net.ways) {
      if (w.bus || x < w.box[0] - 60 || x > w.box[1] + 60 || z < w.box[2] - 60 || z > w.box[3] + 60) continue;
      const [q, u] = w.path.near(x, z),
        off = wrap(heading(w.path, u) - yaw),
        s = w.exits.length ? min(u, max(...w.exits.map(e => e.at))) : u; // just past the last turning is not too late
      L.push({ w, s, q, off });
    }
    if (!L.length) {
      for (const w of net.ways)
        if (!w.bus) {
          const [q, s] = w.path.near(x, z);
          L.push({ w, s, q, off: wrap(heading(w.path, s) - yaw) });
        }
    }
    L.sort((a, b) => a.q - b.q);
    const with_ = L.filter(o => o.q < 7.5 && abs(o.off) < 0.9);
    if (with_.length) return with_.map(o => ({ ...o, turn: '', cost: o.q * 0.5 }));
    const near = L.length ? L[0].q : 0;
    return L.filter(o => o.q < near + 14)
      .slice(0, 8)
      .map(o => ({
        ...o,
        turn: abs(o.off) > 2.2 ? 'U' : abs(o.off) < 0.9 ? 'S' : o.off > 0 ? 'L' : 'R',
        cost: o.q * 0.7 + abs(o.off) * 6,
      }));
  }

  // lanes on the other side of the street, for turning round
  const other = (net, w, s) => {
    w.path.at(s, tmp);
    const [x, z, yaw] = tmp,
      L = [];
    for (const o of net.ways) {
      if (o === w || o.bus || o.name !== w.name || x < o.box[0] - 20 || x > o.box[1] + 20 || z < o.box[2] - 20 || z > o.box[3] + 20)
        continue;
      const [q, u] = o.path.near(x, z);
      if (q < 17 && abs(wrap(heading(o.path, u) - yaw)) > 2.4) L.push({ o, u, q });
    }
    return L.sort((a, b) => a.q - b.q)[0];
  };
  // The first spot from s on where one can turn round: a lane the other way, and no raised strip in between
  const opening = (net, w, s) => {
    if (/^(3rd|4th) /.test(w.name)) return -1;
    for (let at = min(w.len, s); ; at = min(w.len, at + 8)) {
      const o = other(net, w, at);
      if (o) {
        const p = w.path.at(at, [0, 0, 0]),
          q = o.o.path.at(o.u, [0, 0, 0]),
          n = Math.ceil(hypot(q[0] - p[0], q[1] - p[1]) / 0.5);
        let open = true;
        for (let i = 0; i <= n && open; i++) open = net.paved(p[0] + ((q[0] - p[0]) * i) / (n || 1), p[1] + ((q[1] - p[1]) * i) / (n || 1));
        if (open) return at;
      }
      if (at >= w.len) return -1;
    }
  };
  // Too near the lights to change lanes any more: the turns of the lanes beside this one, across them once they are clear. A last resort too
  const late = w => {
    if (w.late) return w.late;
    w.late = [];
    if (w.rim || w.against) return w.late;
    const row = [w];
    for (let i = 0; i < row.length; i++)
      for (const o of row[i].sides) if (!o.to.bus && o.b > row[i].len - 12 && !row.includes(o.to)) row.push(o.to);
    const end = w.path.at(w.len, [0, 0, 0]),
      own = new Set(w.exits.filter(e => e.at > w.len - 1).map(e => e.to));
    for (const o of row)
      for (const e of o.exits) {
        if (e.turn === 'S' || !(e.pocket || e.at > o.len - 1) || own.has(e.to)) continue;
        own.add(e.to);
        w.late.push({ at: w.len, to: e.to, in: e.in, turn: e.turn, pts: curve(end, e.to.path.at(e.in, [0, 0, 0])), time: WAIT[e.turn] });
      }
    return w.late;
  };
  // The street ends at the edge of the map and there is no lane back: the only way out is to turn round and go back to the last junction
  const back = (net, w) => {
    if (w.back !== undefined) return w.back;
    const path = new net.Path(w.path.p.slice().reverse()),
      o = {
        id: net.ways.length + w.id,
        path,
        len: path.len,
        exits: [],
        sides: [],
        name: w.name,
        st: w.st,
        sg: w.sg,
        speed: ALLEY,
        back: null,
        box: w.box,
        against: true,
      };
    const end = path.at(path.len, [0, 0, 0]),
      to = new Set();
    for (const v of net.ways) for (const e of v.exits) if (e.to !== w && !e.to.alley && e.in === 0) to.add(e.to);
    for (const v of to) {
      const b = v.path.at(0, [0, 0, 0]),
        q = hypot(b[0] - end[0], b[1] - end[1]),
        ahead = (b[0] - end[0]) * -sin(end[2]) + (b[1] - end[1]) * -cos(end[2]),
        t = turned(end[2], b[2]);
      if (q < 52 && ahead > 0 && t !== 'U') o.exits.push({ at: path.len, to: v, in: 0, turn: t, pts: curve(end, b), time: WAIT[t] });
    }
    return (w.back = o);
  };

  Route.find = (net, car, goals, blind) => {
    // blind: without looking ahead, slower, for the test
    if (!goals.length) return null;
    return search(net, car, goals, false, blind) || search(net, car, goals, true, blind);
  };
  function search(net, car, goals, round_, blind) {
    const at = goals.map(g => g.w.path.at(g.s, [0, 0, 0])),
      left = (w, s) => {
        if (blind) return 0;
        w.path.at(s, tmp);
        let m = 1e9;
        for (const p of at) m = min(m, hypot(p[0] - tmp[0], p[1] - tmp[1]));
        return m / TOP;
      };
    const best = new Map(),
      heap = new Heap(),
      key = (w, s) => w.id * 4096 + round(s);
    const go = (w, s, t, from, via) => {
      const k = key(w, s);
      if (best.has(k) && best.get(k) <= t) return;
      best.set(k, t);
      heap.push({ f: t + left(w, s), t, w, s, k, from, via });
    };
    for (const o of starts(net, car)) go(o.w, o.s, o.cost, null, { start: o });
    for (let n = 0; heap.a.length && n < 20000; n++) {
      const c = heap.pop();
      if (c.goal) return Object.assign(trace(net, car, c), { cost: c.t });
      if (best.get(c.k) < c.t) continue;
      for (const g of goals)
        if (g.w === c.w && g.s >= c.s) {
          const t = c.t + (g.s - c.s) / c.w.speed + g.cost;
          heap.push({ f: t, t, goal: g, from: c });
        }
      for (const e of c.w.exits) if (e.at >= c.s - 0.5) go(e.to, e.in, c.t + max(0, e.at - c.s) / c.w.speed + e.time, c, { exit: e });
      for (const [length, more] of [
        [CHANGE, 3],
        [SHORT, 12],
      ]) {
        const over = c.s + length;
        if (over >= c.w.len) continue;
        for (const o of c.w.sides) {
          if (o.to.bus || over < o.a || over > o.b) continue;
          c.w.path.at(over, tmp);
          const u = o.to.path.near(tmp[0], tmp[1])[1];
          if (u < o.to.len - 2) go(o.to, u, c.t + length / c.w.speed + more, c, { change: o, length });
        }
      }
      if (!round_) continue;
      for (const e of late(c.w)) go(e.to, e.in, c.t + (c.w.len - c.s) / c.w.speed + e.time + ROUND, c, { exit: e });
      const next = opening(net, c.w, c.s + 12),
        s = next < 0 && c.w.alley ? opening(net, c.w, c.s) : next, // at the end of an alley: on the spot
        o = s < 0 ? null : other(net, c.w, s);
      if (o) go(o.o, o.u, c.t + max(0, s - c.s) / c.w.speed + ROUND, c, { round: s });
      else if (c.w.rim && (!c.from || !ONEWAY.test(c.w.name))) {
        const b = back(net, c.w);
        const e = min(c.w.len, c.s + 12);
        go(b, max(0, b.len - e), c.t + ROUND * 2, c, { round: e });
      }
    }
    return null;
  }

  // ---------- from the chain of lanes to a line, its length and time, and what to do where
  function trace(net, car, last) {
    const chain = [];
    for (let c = last; c; c = c.from) chain.unshift(c);
    const pts = [],
      T = [],
      steps = [];
    let len = 0,
      time = 0;
    const put = (x, z, v) => {
      const n = pts.length;
      if (n) {
        const l = hypot(x - pts[n - 1][0], z - pts[n - 1][1]);
        if (l < 0.05) return;
        len += l;
        time += l / v;
      }
      pts.push([x, z]);
      T.push(time);
    };
    const along = (w, a, b) => {
      const P = w.path;
      put(...P.at(a, tmp).slice(0, 2), w.speed);
      for (let i = 0; i < P.p.length; i++) if (P.s[i] > a + 0.1 && P.s[i] < b - 0.1) put(P.p[i][0], P.p[i][1], w.speed);
      put(...P.at(b, tmp).slice(0, 2), w.speed);
    };
    const first = chain[0].via.start;
    if (first.turn && first.turn !== 'S') steps.push({ turn: first.turn, at: 0, name: first.w.name, first: true });
    const G = last.goal;
    for (let i = 0; i < chain.length - 1; i++) {
      const c = chain[i],
        next = chain[i + 1],
        w = c.w,
        v = next.via;
      if (next.goal) {
        along(w, c.s, G.s);
        break;
      }
      if (v.exit) {
        const e = v.exit;
        along(w, c.s, max(c.s, e.at));
        const quiet = e.turn === 'S' || (w.name === e.to.name && w.alley);
        if (!quiet) steps.push({ turn: e.turn, at: len + (e.lead || 0), till: len, name: e.to.name, lanes: lanes(w, e), way: w });
        for (const p of e.pts) put(p[0], p[1], 5);
        if (!quiet) {
          const q = steps[steps.length - 1];
          q.till = q.at + (len - q.at) * 0.6;
        } // said until the car is well round the corner
        time += e.time;
        T[T.length - 1] = time;
      } else if (v.change) {
        // over to the next lane, in a long easy curve
        const o = next.w;
        for (let k = 0; k <= 10; k++) {
          const t = k / 10,
            q = t * t * (3 - 2 * t);
          w.path.at(c.s + v.length * t, tmp);
          const s = next.s - v.length * (1 - t),
            b = o.path.at(max(0, s), [0, 0, 0]);
          put(tmp[0] + (b[0] - tmp[0]) * q, tmp[1] + (b[1] - tmp[1]) * q, w.speed);
        }
      } else {
        along(w, c.s, v.round);
        if (steps.length || len > 25) steps.push({ turn: 'U', at: len, name: w.name });
        else steps.unshift({ turn: 'U', at: len, name: w.name, first: true });
        time += 6;
      }
    }
    G.w.path.at(G.s, tmp);
    steps.push({ turn: 'end', at: len, name: G.w.name, right: G.right, walk: G.q });
    const s = [0];
    for (let i = 1; i < pts.length; i++) s.push(s[i - 1] + hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    return { pts, s, T, steps, len, time, goal: G, chain: chain.map(c => c.w).filter(Boolean), i: 0, at: 0, off: 0 };
  }

  // The lanes side by side before a turn, from left to right: { L, S, R: what each may do, ok: right for this turn }. Nothing if there is only one
  function lanes(w, exit) {
    if (w.alley || !w.sides.length) return null;
    const row = [w],
      seen = new Set(row),
      last = exit.pocket || exit.at > w.len - 12,
      at = last ? w.len : exit.at; // last: at the lights; else into an alley on the way there
    for (let i = 0; i < row.length; i++)
      for (const o of row[i].sides)
        if (!o.to.bus && o.a < at && o.b > min(at, row[i].len - 12) - 6 && !seen.has(o.to)) {
          seen.add(o.to);
          row.push(o.to);
        }
    const e = w.path.at(at, [0, 0, 0]),
      off = new Map();
    for (const o of row) {
      o.path.at(o.path.near(e[0], e[1])[1], tmp);
      off.set(o, (tmp[0] - e[0]) * cos(e[2]) - (tmp[1] - e[1]) * sin(e[2]));
    }
    row.sort((a, b) => off.get(a) - off.get(b));
    const signs = row.map(o => {
      const X = last ? o.exits.filter(q => q.at > o.len - 1 && !q.pocket) : o === w ? [exit] : [],
        may = t => X.some(q => q.turn === t);
      return { L: may('L'), S: !last || may('S'), R: may('R'), ok: may(exit.turn) };
    });
    if (last && row.some(o => o.exits.some(q => q.pocket))) signs.push({ L: false, S: false, R: true, ok: exit.turn === 'R' }); // the lane of its own, right of the bus lane
    return signs;
  }

  // For the traffic (sim.js), which has no time to search: from every stretch of lane the seconds to each way out of the map, worked out once and backwards from its end.
  // links: Sim.links. ends: for each goal the stretches it ends on. Every link gets k.eta[goal], and every movement m.eta[goal]: what it takes by that turn. Infinity: no way there
  const SHIFTED = 5; // seconds a change of lane costs
  Route.fields = (links, ends) => {
    const K = links.filter(k => !k.rail && !k.bike);
    for (const k of K) {
      k.eta = ends.map(E => (E.includes(k) ? k.len / k.lim : Infinity));
      for (const m of k.mv) m.eta = ends.map(() => Infinity);
    }
    for (let again = true; again; ) {
      again = false;
      for (const k of K)
        for (let g = 0; g < ends.length; g++) {
          let t = k.eta[g];
          for (const m of k.mv) {
            if (m.only || (k.bus && m.turn !== 'R')) continue; // for buses
            m.eta[g] = WAIT[m.turn] + m.len / m.lim + m.to.eta[g];
            t = min(t, k.len / k.lim + m.eta[g]);
          }
          for (const q of k.side) if (!q.k.bus) t = min(t, q.k.eta[g] + SHIFTED);
          if (t < k.eta[g] - 0.01) {
            k.eta[g] = t;
            again = true;
          }
        }
    }
  };

  // ---------- on the way
  // Finds the car on the line, a little behind and well ahead of where it last was. at: metres done; off: seconds it has been away from it. dt: seconds since the last look
  Route.follow = (r, car, dt = 0.1) => {
    const P = r.pts,
      S = r.s;
    let b = 1e9,
      w = r.at,
      k = r.i,
      yaw = 0;
    const lo = r.at - 12,
      hi = r.at + 70;
    for (let i = max(0, r.i - 12); i + 1 < P.length && S[i] < hi; i++) {
      if (S[i + 1] < lo) continue;
      const p = P[i],
        q = P[i + 1],
        ex = q[0] - p[0],
        ez = q[1] - p[1],
        l = S[i + 1] - S[i] || 1e-3,
        t = max(0, min(1, ((car.x - p[0]) * ex + (car.z - p[1]) * ez) / (l * l)));
      const against = -ex * sin(car.yaw) - ez * cos(car.yaw) < -0.4 * l; // the line comes back the same way after turning round: the leg that points as the car does
      const o = hypot(car.x - p[0] - ex * t, car.z - p[1] - ez * t) + abs(S[i] + t * l - r.at) * 0.02 + (against ? 5 : 0); // of two equal places the one nearer to the last
      if (o < b) {
        b = o;
        w = S[i] + t * l;
        k = i;
        yaw = atan2(-ex, -ez);
      }
    }
    r.i = k;
    r.at = w;
    r.dist = b = hypot(
      car.x - P[k][0] - ((P[k + 1][0] - P[k][0]) * (w - S[k])) / (S[k + 1] - S[k] || 1),
      car.z - P[k][1] - ((P[k + 1][1] - P[k][1]) * (w - S[k])) / (S[k + 1] - S[k] || 1),
    );
    // Once the car has lined up, a later corner cannot bring back the starting instruction.
    const first = r.steps[0],
      starting = first.first && (!r.step || r.step === first) && w < 30,
      angle = abs(wrap(yaw - car.yaw)),
      wrong = angle > 1.9 && !starting,
      far = b > 8.5;
    r.off = far || wrong ? r.off + dt * (b > 14 ? 2 : 1) : 0;
    const i = r.i,
      l = S[i + 1] - S[i] || 1;
    r.left = r.len - w;
    r.secs = r.time - (r.T[i] + ((r.T[i + 1] - r.T[i]) * (w - S[i])) / l);
    r.step = starting && angle > 0.8 ? first : r.steps.find(q => (q.till || q.at) > w + 1 || q.turn === 'end');
    return r;
  };

  // ---------- words
  const FEET = 3.2808;
  Route.far = m => {
    // as the signs here have it: feet up to a fifth of a mile, then miles
    const f = m * FEET;
    if (f < 1000) return (f < 95 ? max(10, round(f / 10) * 10) : round(f / 50) * 50) + ' ft';
    const mi = m / 1609.34;
    return (mi < 9.95 ? mi.toFixed(1) : round(mi)) + ' mi';
  };
  Route.mins = s => max(1, round(s / 60)) + ' min';
  const TURN = { L: 'Left', R: 'Right', S: 'Straight', U: 'Turn round' };
  Route.say = (step, place) => {
    if (step.turn === 'end')
      return (place || 'Your stop') + (step.walk > 34 ? ' is a short walk away' : step.right ? ' on the right' : ' on the left');
    if (step.turn === 'U') return 'Turn round when it is safe';
    return TURN[step.turn] + (step.name ? ' on ' + step.name.replace(/ Junior St$/, ' St') : '');
  };
  Route.ALLEYS = ALLEYS;
  Route.wrap = wrap;
  Route.nameAt = nameAt;
}
if (typeof module === 'object' && module && module.exports) module.exports = Route;
