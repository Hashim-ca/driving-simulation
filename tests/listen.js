// Drives the car for 40 seconds without a picture and writes what the player would hear. No browser.
//   node tests/listen.js out.wav [folder with audio.js and car.js, src by default] [far|cabin]
// Prints one line per half second (speed, gear, revs, level) and the cost of Sound.update. A street with walls 11 m either side, then the open bay after 24 s.
'use strict'; const fs = require('fs'), path = require('path'), vm = require('vm'), { performance } = require('perf_hooks'), { Offline } = require('./webaudio.js');
const [out = 'engine.wav', dir = path.join(__dirname, '../src'), view = 'far'] = process.argv.slice(2), SR = 48000, END = +(process.env.SECONDS || 40);
let sd = 7; Math.random = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
const G = globalThis; G.self = G; G.document = {}; if (!G.performance) G.performance = performance; let t = 0;
G.City_ = { surf: () => 0, d: {}, near: (x, z, f) => { if (t < 24) for (const s of [-11, 11]) f([s, car.p[2] - 30, s, car.p[2] + 30]); } };
const run = f => vm.runInThisContext(fs.readFileSync(path.join(dir, f), 'utf8'), { filename: f });
vm.runInThisContext('var City = globalThis.City_;'); const Car = require(path.resolve(dir, 'car.js')); let car = new Car({ ground: () => 0, surf: () => 0 }); run('audio.js'); car.reset(0, 1500, 0);
const ctx = new Offline(2, END * SR, SR), T0 = performance.now(); Sound.start(false, ctx); const bank = performance.now() - T0;
const low = v => Math.max(0, Math.min(.75, .14 + (13.4 - v) * .3)), I = { steer: 0, gas: 0, brake: 0, hand: 0 }, P = { x: 0, z: 0, yaw: 0, speed: 0 };
// what the driver does: [from, gas (a number, or 'low' for the gas button that holds a city pace), brake, steer, handbrake]
const DO = [[0, 0, 0, 0, 0, 'start, idle'], [3, 1, 0, 0, 0, 'full gas'], [8, 0, 0, 0, 0, 'lift'], [9.6, 0, 1, 0, 0, 'brake'], [12.4, 'low', 0, 0, 0, 'city pace'], [17, 0, 0, 0, 0, 'lift'], [18.2, 'low', 0, .45, 0, 'corner'], [20.5, 'low', 0, 0, 0, 'city pace'], [23, 1, 0, 0, 0, 'kick down'], [25, 0, 0, 0, 0, 'lift'], [26, .3, 0, .95, 0, 'hard corner'], [28, 1, 0, 1, 1, 'slide'], [29, 1, 0, 1, 0, 'slide'], [30.5, 0, 0, 0, 0, 'catch'], [32, 0, .7, 0, 0, 'stop'], [35, .3, 0, 1, 0, 'parking'], [38, 0, 1, 0, 0, 'idle']];
const cam = { p: { x: 0, y: 0, z: 0 }, f: { x: 0, y: 0, z: -1 }, getPosition() { return this.p; }, get forward() { return this.f; } }; let cost = 0, worst = 0, n = 0, lines = []; const FR = 60;
for (let f = 0; f < END * FR; f++) {
  t = f / FR; const d = DO.filter(d => d[0] <= t).pop(); I.gas = d[1] === 'low' ? low(car.speed) : d[1]; I.brake = d[2]; I.steer = d[3]; I.hand = d[4]; if (d[5] === 'parking' && car.speed > 2.2) I.gas = 0; if (I.brake && car.speed < .4) I.brake = 0;
  car.step(I, 1 / 120); car.step(I, 1 / 120); P.x = car.p[0]; P.z = car.p[2]; P.yaw = car.yaw; P.speed = car.speed; const c = view === 'cabin' ? .3 : 6, s = Math.sin(P.yaw), k = Math.cos(P.yaw); cam.p = { x: P.x + s * c, y: car.p[1] + (view === 'cabin' ? .3 : 1.6), z: P.z + k * c }; cam.f = { x: -s, y: 0, z: -k };
  ctx.until(t); const a = performance.now(); Sound.update(1 / FR, { car, input: I, P, state: 'drive', cam }); const ms = performance.now() - a; if (f > 60) { cost += ms; n++; worst = Math.max(worst, ms); }
  if (f % 30 === 0) lines.push([t, car.speed, car.cog, car.rpm, car.load, car.skid, Math.abs(car.o[1] * car.speed) / 9.81, d[5]]);
}
ctx.until(END); const [L, R] = ctx.res, N = L.length, o = Buffer.alloc(44 + N * 4); let peak = 0, step = 0; for (let i = 0; i < N; i++) { peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i])); o.writeInt16LE(Math.round(Math.max(-1, Math.min(1, L[i])) * 32767), 44 + i * 4); o.writeInt16LE(Math.round(Math.max(-1, Math.min(1, R[i])) * 32767), 46 + i * 4); }
o.write('RIFF', 0); o.writeUInt32LE(36 + N * 4, 4); o.write('WAVEfmt ', 8); o.writeUInt32LE(16, 16); o.writeUInt16LE(1, 20); o.writeUInt16LE(2, 22); o.writeUInt32LE(SR, 24); o.writeUInt32LE(SR * 4, 28); o.writeUInt16LE(4, 32); o.writeUInt16LE(16, 34); o.write('data', 36); o.writeUInt32LE(N * 4, 40); fs.writeFileSync(out, o);
fs.writeFileSync(out.replace(/\.wav$/, '.json'), JSON.stringify(lines)); if (!process.env.QUIET) for (const l of lines) { const a = l[0] * SR, s = L.subarray(a, a + SR / 2); console.log(l[0].toFixed(1).padStart(5), (l[1] * 2.237).toFixed(0).padStart(3) + ' mph', 'gear ' + l[2], l[3].toFixed(0).padStart(5) + ' rpm', 'load ' + l[4].toFixed(2), 'skid ' + l[5].toFixed(2), l[6].toFixed(2) + ' g', (10 * Math.log10(s.reduce((p, v) => p + v * v, 0) / s.length + 1e-12)).toFixed(1).padStart(6) + ' dB', l[7]); }
console.log(out, 'peak', peak.toFixed(3), '| update', (cost / n).toFixed(3), 'ms, worst', worst.toFixed(1), '| bank', bank.toFixed(0), 'ms', JSON.stringify(Sound.stats()));
