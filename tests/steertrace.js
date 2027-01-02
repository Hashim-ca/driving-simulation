// The same thumb, the same turn, whatever the phone draws: node tests/steertrace.js
// Gestures written over time are cut into touch reports and pictures as a phone does, then go through Touch.Steer and the real car on a flat road.
// TOUCH=/path/to/old/touch.js runs another version and prints the same table. Background and numbers: data/out_steertrace.md
const Car = require('../src/car.js'), Touch = require(process.env.TOUCH || '../src/touch.js');
const STEP = 1 / 120, DEG = 180 / Math.PI, X0 = 110, TRAVEL = Touch.travel(390, 844), FLAT = { ground: () => 0, surf: () => 0 };
let bad = 0, clock = 0;
Touch.clock = () => clock * 1000;
const ok = (what, value, good) => { if (!good) bad++; console.log((good ? 'ok   ' : 'FAIL ') + what + ': ' + value); };
const ease = u => u * u * u * (10 - 15 * u + 6 * u * u); // smoothest way of a hand from place to place
const way = points => t => {
  if (t <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) {
    const [a, from] = points[i - 1], [b, to] = points[i];
    if (t < b) return from + (to - from) * ease((t - a) / (b - a));
  }
  return points.at(-1)[1];
};

// x: px from where the thumb came down, v: m/s, up: when it is lifted, end: when we look. Assumed, not recorded from people
const GESTURES = {
  slalom: { v: 13, end: 5, x: t => t < .2 || t > 4.2 ? 0 : 38 * Math.sin((t - .2) * Math.PI) },
  'lane hold': { v: 13, end: 5, x: t => 3 * Math.sin(t * 7.3) + 2 * Math.sin(t * 12.1) },
  'turn in': { v: 9, end: 3, x: way([[.2, 0], [.38, 60], [1.5, 60], [1.9, 0]]) },
  countersteer: { v: 17, end: 3, x: way([[.2, 0], [.34, 70], [.55, 70], [.69, -55], [.9, -55], [1.1, 0]]) },
  release: { v: 13, end: 3, up: 1.2, x: way([[.2, 0], [.35, 50]]) },
  flick: { v: 13, end: 2, up: .3, x: way([[.2, 0], [.3, 40]]) },
};
const RATES = { 24: [1 / 24], 30: [1 / 30], 60: [1 / 60], 120: [1 / 120], uneven: [1 / 60, 1 / 30, 1 / 60, 1 / 24, 1 / 60, 1 / 15, 1 / 30] };
const mean = L => L.reduce((a, b) => a + b, 0) / L.length, span = L => Math.max(...L) - Math.min(...L);

// pictures: seconds between them, over and over. shift 0..1: where in a picture the gesture falls. beat 0..1: the same for the touch reports. touch: reports a second. last: only the newest report of a picture arrives
function drive(g, { pictures, shift = 1, beat = 1, touch = 60, last = false }) {
  const car = new Car(FLAT), thumb = new Touch.Steer(), trace = [], start = .1, lift = g.up || Infinity;
  car.v[2] = -g.v;
  clock = 0;
  let acc = 0, report = start + beat / touch, lifted = false;
  const deliver = until => {
    let newest = -1;
    while (report <= until + 1e-9 && report < lift) {
      if (last) newest = report; else thumb.move(X0 + Math.round(g.x(report) * 3) / 3);
      report += 1 / touch;
    }
    if (newest > 0) thumb.move(X0 + Math.round(g.x(newest) * 3) / 3);
  };
  thumb.down(X0, TRAVEL);
  thumb.read(0, car);
  for (let i = 0, now = 0; now < g.end + .1; i++) {
    const dt = pictures[(i + Math.round(beat * 24)) % pictures.length] * (i ? 1 : shift);
    now += dt;
    deliver(now);
    if (!lifted && lift <= now) { clock = lift; thumb.up(); lifted = true; }
    clock = now;
    const wish = thumb.read(dt, car);
    for (acc += dt; acc >= STEP - 1e-9; acc -= STEP) {
      car.step({ steer: -wish, gas: Math.max(0, Math.min(1, .15 + (g.v - car.speed) * .3)), brake: 0 }, STEP);
      trace.push([car.p[0], -car.yaw * DEG, -car.sn, -car.o[1], now]);
    }
  }
  return trace;
}
const SHIFTS = Array.from({ length: 24 }, (_, i) => ({ shift: (i + .5) / 24, beat: (i * 7 % 24 + .5) / 24 })); // pictures and reports do not run in step

{ // where the car goes, against the same gesture at 120 reports and 120 pictures a second
  const worst = {};
  console.log('gesture'.padEnd(14) + 'pictures   aside (m)   heading (deg)   heading at the end, span (deg)');
  for (const [name, g] of Object.entries(GESTURES)) {
    const ideal = drive(g, { pictures: [STEP], touch: 120 }), stop = Math.round(g.end / STEP);
    for (const [rate, pictures] of Object.entries(RATES)) {
      const runs = SHIFTS.map(at => drive(g, { pictures, ...at }));
      const off = k => Math.max(...runs.map(run => Math.max(...run.slice(0, stop).map((p, i) => Math.abs(p[k] - ideal[i][k])))));
      const row = worst[name + rate] = { aside: off(0), heading: off(1), span: span(runs.map(run => run[stop - 1][1])), mean: mean(runs.map(run => run[stop - 1][1])), ideal: ideal[stop - 1][1] };
      console.log(name.padEnd(14) + rate.padEnd(11) + row.aside.toFixed(2).padEnd(12) + row.heading.toFixed(2).padEnd(16) + row.span.toFixed(2));
    }
  }
  for (const name of ['slalom', 'lane hold', 'turn in']) {
    const aside = Math.max(...Object.keys(RATES).map(rate => worst[name + rate].aside));
    ok(name + ', metres aside at any rate', aside.toFixed(2), aside < .3);
  }
  for (const rate of ['24', '30', 'uneven']) {
    const f = worst['flick' + rate];
    ok(`flick at ${rate}, span of the heading as a share of it`, (f.span / f.mean).toFixed(2), f.span / f.mean < (rate === 'uneven' ? 1.2 : .8)); // pictures of up to 67 ms leave more to chance
    ok('  and on average as far as it should', `${f.mean.toFixed(2)} of ${f.ideal.toFixed(2)} deg`, Math.abs(f.mean / f.ideal - 1) < .15);
  }
}

{ // how late: from half of the thumb's way to the first picture that shows half of the answer. Without the delays of glass, browser and screen
  const g = GESTURES['turn in'], half = .29;
  console.log('pictures   wheel, mean and most (ms)   turning, mean and most (ms)');
  for (const [rate, pictures] of Object.entries(RATES)) {
    const shown = k => SHIFTS.map(at => { const run = drive(g, { pictures, ...at }), held = run[Math.round(1.4 / STEP)][k]; return (run.find(p => p[k] > held / 2)[4] - half) * 1000; });
    const wheel = shown(2), turning = shown(3);
    console.log(rate.padEnd(11) + `${mean(wheel).toFixed(0)} ${Math.max(...wheel).toFixed(0)}`.padEnd(28) + `${mean(turning).toFixed(0)} ${Math.max(...turning).toFixed(0)}`);
    if (rate === '60') ok('wheel at 60, ms after the thumb on average', mean(wheel).toFixed(0), mean(wheel) < 35);
  }
}

{ // pictures take the newest place, so it must not matter whether the places before it arrive
  let apart = 0;
  for (const g of Object.values(GESTURES)) for (const rate of ['24', '30', 'uneven']) {
    const all = drive(g, { pictures: RATES[rate], shift: .5, touch: 120 }), newest = drive(g, { pictures: RATES[rate], shift: .5, touch: 120, last: true });
    all.forEach((p, i) => { apart = Math.max(apart, Math.abs(p[0] - newest[i][0])); });
  }
  ok('metres between all reports and only the newest of each picture', apart.toFixed(3), apart < .01);
}

{ // a thumb that went too far comes back: how long until the car's wheel leaves its stop, and until it is past the middle
  const first = (trace, from, test) => (trace.findIndex((p, i) => i * STEP > from && test(p)) + 1) * STEP * 1000 - from * 1000;
  console.log('px too far    pictures   wheel leaves the stop (ms)   past the middle (ms)');
  for (const rate of ['30', '60']) {
    const wait = {};
    for (const far of [0, 10, 20, 30]) for (const [kind, back] of [['flick over', way([[.1, 0], [.24, TRAVEL + far], [.5, TRAVEL + far], [.68, -60]])], ['unwind', way([[.1, 0], [.3, TRAVEL + far], [.5, TRAVEL + far], [1, 0]])]]) {
      const runs = SHIFTS.map(at => drive({ v: 9, end: 1.3, x: back }, { pictures: RATES[rate], ...at })), stop = runs[0][Math.round(.5 / STEP)][2];
      const leaves = wait[kind + far] = mean(runs.map(run => first(run, .5, p => p[2] < stop * .95))), middle = kind === 'unwind' ? '' : mean(runs.map(run => first(run, .5, p => p[2] < 0))).toFixed(0);
      console.log(`${kind} ${far}`.padEnd(14) + rate.padEnd(11) + leaves.toFixed(0).padEnd(29) + middle);
    }
    for (const kind of ['flick over', 'unwind']) ok(`${kind} at ${rate}, 30 px too far, ms later than from the stop itself`, (wait[kind + 30] - wait[kind + 0]).toFixed(0), wait[kind + 30] - wait[kind + 0] < 10);
  }
}

{ // what going too far must not change
  const s = new Touch.Steer(), at = x => { s.move(x); return s.raw; };
  s.down(X0, TRAVEL);
  const before = [20, -20].map(d => at(X0 + d));
  ok('full lock all the way out', [TRAVEL, TRAVEL + 30].map(d => at(X0 + d)).join(' '), Math.abs(s.raw - 1) < 1e-9);
  ok('the middle stays where the thumb came down', at(X0), s.raw === 0);
  ok('past it both sides are as before', [20, -20].map(d => at(X0 + d).toFixed(3)).join(' '), before.every((r, i) => r === at(X0 + [20, -20][i])));
  s.down(60, TRAVEL);
  at(0);
  ok('near the edge, out and back to the left, no jump', [1, 5, 20, 40].map(x => at(x).toFixed(2)).join(' '), at(1) < -.9 && at(5) < at(20) && at(20) < at(40) && at(60) === 0);
}

{ // a lift owes at most half a picture, once, and nothing to the next touch
  const car = { speed: 13 }, run = (moment, again) => {
    const s = new Touch.Steer(), dt = 1 / 30;
    clock = 0;
    s.down(X0, TRAVEL);
    s.move(X0 + 50);
    for (let i = 0; i < 20; i++) { clock += dt; s.read(dt, car); }
    const held = s.wish;
    clock += dt * moment;
    s.up();
    if (again) s.down(X0, TRAVEL);
    s.up();
    clock += dt * (1 - moment);
    return [s.read(dt, car) / held, (clock += dt, s.read(dt, car)) / held];
  };
  const early = run(.1), late = run(1 - 1e-6), touched = run(.9, true);
  ok('lifted early and late in a picture, share of the wheel in this one and the next', [...early, ...late].map(v => v.toFixed(2)).join(' '), early[0] < .15 && late[0] > .45 && late[0] < .55 && early[1] === 0 && late[1] < .03);
  ok('a new touch in the same picture starts straight', touched[0].toFixed(2), touched[0] < .15);
}
console.log(bad ? bad + ' FAILED' : 'all ok');
process.exit(bad ? 1 : 0);
