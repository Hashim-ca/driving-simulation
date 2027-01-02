// Does the sound start, stop and come back as it should? Without a browser, with a stand-in for the sound engine that behaves like Safari's: it starts asleep, wakes only
// from inside a finished touch or a click, and takes a moment to stop. tests/phone.py uses the same one in the real page. Run: node tests/sound.js   (part of npm test)
const FAKE = `(()=>{let hand=0;for(const t of ['touchend','click','keydown'])addEventListener(t,()=>{hand=1;setTimeout(()=>hand=0,0)},true);
const node=()=>new Proxy(function(){},{get:(t,k)=>k===Symbol.toPrimitive?()=>0:k in t?t[k]:(t[k]=['gain','frequency','Q','pan','playbackRate','detune','threshold','knee','ratio','attack','release','delayTime','offset'].includes(k)?par():typeof k==='string'?()=>node():undefined),set:(t,k,v)=>{t[k]=v;return true}}),par=()=>({value:0,setValueAtTime(){return this},linearRampToValueAtTime(){return this},exponentialRampToValueAtTime(){return this},setTargetAtTime(){return this},cancelScheduledValues(){return this}});
class A{constructor(){window.CTX=this;this.state='suspended';this.sampleRate=48000;this.destination=node();this.listener=node();this.t0=performance.now();this.woke=0}get currentTime(){return (performance.now()-this.t0)/1000}
to(s,ms){return new Promise(r=>setTimeout(()=>{if(this.state!==s){this.state=s;this.onstatechange&&this.onstatechange()}r()},ms))}resume(){if(!hand&&!this.woke)return new Promise(()=>{});this.woke=1;return this.to('running',5)}suspend(){return this.to('suspended',60)}
createBuffer(c,n,r){return{numberOfChannels:c,length:n,sampleRate:r,duration:n/r,getChannelData:()=>new Float32Array(n),copyToChannel(){}}}}
A.prototype.createPeriodicWave=()=>({});for(const k of ['Gain','BiquadFilter','BufferSource','Oscillator','StereoPanner','Panner','DynamicsCompressor','Convolver','Delay','WaveShaper','ChannelMerger','ChannelSplitter','Analyser','ConstantSource'])A.prototype['create'+k]=()=>node();window.AudioContext=window.webkitAudioContext=A})()`;
const fs = require('fs'), L = {}, wait = ms => new Promise(r => setTimeout(r, ms)); let bad = 0; const ok = (name, v, want) => { if (v !== want) bad++; console.log(`${v === want ? 'ok  ' : 'FAIL'} ${name}: ${v}`); };
globalThis.window = globalThis.self = globalThis; globalThis.document = {}; globalThis.addEventListener = (k, f) => (L[k] = L[k] || []).push(f); const touch = () => (L.touchend || []).slice().forEach(f => f({}));
(0, eval)(FAKE); (0, eval)(fs.readFileSync(__dirname + '/../src/audio.js', 'utf8') + ';globalThis.Sound = Sound');
// ---- contacts, rendered with tests/webaudio.js: heard at once, over the idling engine, harder is louder, never the same twice, no click, never past the limiter, everything ready beforehand
async function contacts() {
  const vm = require('vm'), { Offline } = require('./webaudio.js'), SR = 48000, sb = { performance, console, Math: Object.create(Math), setTimeout, addEventListener() {}, document: {} }; for (const k of Object.getOwnPropertyNames(Math)) sb.Math[k] = Math[k]; let sd = 7; sb.Math.random = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; }; sb.Smoke = { steam: 0, boil: 0 }; /* a radiator that holds: here the hush of the engine is measured, the hiss has a test of its own in crash() */ sb.self = sb.window = sb; vm.createContext(sb); vm.runInContext(fs.readFileSync(__dirname + '/../src/audio.js', 'utf8') + ';globalThis.Sound = Sound', sb);
  const S = sb.Sound, own = /^(knock|body|sheet|crush|wreck|thud|split|flop|plate|plink|glass|pane|post|trunk|twigs|rails|grit|rim|cabin|creak|cool|rasp|shriek|groan|hey)\d?$/, bank = S._bank(); let mb = 0, odd = 0; for (const k in bank) if (own.test(k)) for (const c of bank[k]) { mb += c.length * 4 / 1e6; for (const v of c) if (!(Math.abs(v) < 2)) odd++; } ok('contact sounds without a broken number', odd, 0); ok(`contact sounds under 3.45 MB (${mb.toFixed(2)})`, mb < 3.45, true);
  const T = [[3, .22], [4.2, 1.3], [5.6, 2.6], [7.2, 6], [10.2, 12]], END = 17, ctx = new Offline(2, END * SR, SR), rec = () => ({ t: 0, x: 0, y: 0, z: -2.2, nx: 0, nz: 1, v: 0, dv: 0, slide: 0, dur: 9, press: 0, on: false, what: 'car', who: null, side: 'front', id: 0 });
  const car = { p: [0, 0, 0], yaw: 0, speed: 0, rpm: 780, cog: 1, load: 0, shift: 0, on: 4, o: [0, 0, 0], knock: 0, knocks: Array.from({ length: 8 }, rec) }, eye = { x: 0, y: 1.6, z: 6 }, ahead = { x: 0, y: 0, z: -1 }, cam = { getPosition: () => eye, forward: ahead }; S.start(false, ctx); S._nodes().t.siren = 1e9; let k = 0, nodes = 0, most = 0;
  for (const m of ['createBufferSource', 'createGain', 'createBiquadFilter', 'createStereoPanner', 'createBuffer']) { const f = ctx[m]; ctx[m] = function (...a) { nodes++; return f.apply(this, a); }; }
  const hold = car.knocks[7]; for (let f = 0; f < END * 60; f++) { const t = f / 60; ctx.until(t); let hit = 0; if (k < T.length && t >= T[k][0]) { Object.assign(car.knocks[car.knock % 8], { dv: T[k][1], v: T[k][1], dur: 0, on: false, side: 'front', what: 'wall', id: ++car.knock }); T[k++][2] = ctx.currentTime; hit = 1; } Object.assign(hold, { on: t > 14 && t < 15.5, dur: Math.max(0, t - 14), slide: 8, press: 1.5, side: 'left' }); const n0 = nodes; S.update(1 / 60, { car, input: {}, P: { x: 0, z: 0, yaw: 0, speed: 0 }, state: 'drive', cam }); if (hit) most = Math.max(most, nodes - n0); }
  ctx.until(END); const x = ctx.res[0], y = ctx.res[1], level = (a, b) => { let s = 0; const i = Math.round(a * SR), n = Math.round(b * SR); for (let j = i; j < n; j++) s += x[j] * x[j]; return 10 * Math.log10(s / (n - i)); }, idle = level(2, 2.9), L = T.map(q => level(q[2], q[2] + .06)); let peak = 0; for (let i = 0; i < x.length; i++) peak = Math.max(peak, Math.abs(x[i]), Math.abs(y[i]));
  ok(`a tap at walking pace is well over the idling engine (${(L[0] - idle).toFixed(1)} dB)`, L[0] - idle > 8, true); ok(`harder is louder (${L.map(v => v.toFixed(1)).join(' ')})`, L.every((v, i) => !i || v > L[i - 1] - (i > 3 ? .5 : 0)), true); ok(`never past the limiter (${peak.toFixed(3)})`, peak <= .9701, true);
  let late = 0; for (const q of T) { const i = Math.round(q[2] * SR), before = Math.max(...x.subarray(i - 2400, i).map(Math.abs)); let j = 0; while (j < 4800 && Math.abs(x[i + j]) < before * 1.3) j++; late = Math.max(late, j / SR * 1000); } ok(`heard within ${late.toFixed(1)} ms`, late < 8, true); ok(`nodes made in the frame of a hit (${most})`, most <= 1, true);
  let calm = 0; for (let t = 10.6; t < 11.8; t += .05) calm = Math.min(calm, level(t, t + .1)); const back = level(13.2, 13.9); ok(`after a heavy one it is quiet, then the engine comes back (${(calm - idle).toFixed(1)}, ${(back - idle).toFixed(1)} dB)`, calm < idle - 4 && Math.abs(back - idle) < 2, true);
  const step = (a, b) => { let m = 0; for (let i = Math.round(a * SR); i < b * SR; i++) m = Math.max(m, Math.abs(x[i] - x[i - 1])); return m; }, mid = step(14.3, 15.3), ends = Math.max(step(13.95, 14.08), step(15.45, 15.7)); ok(`scraping begins and ends without a click (${ends.toFixed(3)} against ${mid.toFixed(3)})`, ends <= mid * 1.05 && level(14.4, 15.4) > idle + 10 && Math.abs(level(16.2, 16.9) - idle) < 2, true);
  const seen = []; for (let i = 0; i < 60; i++) seen.push(S._pick('knock')); ok('never the same knock twice in a row, all four used', seen.every((v, i) => !i || v !== seen[i - 1]) && new Set(seen).size, 4);
}
// ---- a crash is a course of events: a fast one goes on for longer, what came off is heard when it lands and not before, a burst radiator hisses. The engine is out, so that nothing hides them
async function crash() {
  const vm = require('vm'), { Offline } = require('./webaudio.js'), SR = 48000, END = 13;
  const sb = { performance, console, Math: Object.create(Math), setTimeout, addEventListener() {}, document: {}, Smoke: { steam: 0, boil: 0 } };
  for (const k of Object.getOwnPropertyNames(Math)) sb.Math[k] = Math[k];
  let seed = 7; sb.Math.random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const part = { on: false, id: 0, part: 0, m: 5, p: [0, 1, -3], v: [0, 0, 0], rest: false }; sb.Damage = { PARTS: ['bumperF'], loose: [part] };
  sb.self = sb.window = sb; vm.createContext(sb); vm.runInContext(fs.readFileSync(__dirname + '/../src/audio.js', 'utf8') + ';globalThis.Sound = Sound', sb);
  const ctx = new Offline(2, END * SR, SR), rec = () => ({ x: 0, y: 0, z: -2.2, nx: 0, nz: 1, v: 0, dv: 0, slide: 0, dur: 9, press: 0, on: false, what: 'wall', who: null, side: 'front', id: 0 });
  const car = { p: [0, 0, 0], yaw: 0, speed: 0, rpm: 0, cog: 1, load: 0, shift: 0, run: 0, out: 30, on: 4, o: [0, 0, 0], knock: 0, knocks: Array.from({ length: 8 }, rec) };
  const cam = { getPosition: () => ({ x: 0, y: 1.6, z: 6 }), forward: { x: 0, y: 0, z: -1 } }, HITS = [[2, 6.7, .16, .1], [5.5, 22, .8, .11]]; let next = 0, landed = 0;
  sb.Sound.start(false, ctx); sb.Sound._nodes().t.siren = 1e9;
  for (let f = 0; f < END * 60; f++) {
    const t = f / 60; ctx.until(t);
    if (next < 2 && t >= HITS[next][0]) { const [, v, give, pulse] = HITS[next]; Object.assign(car.knocks[car.knock % 8], { v, dv: v * 1.05, give, pulse, dur: 0, id: ++car.knock }); HITS[next++][4] = ctx.currentTime; }
    if (t >= 9 && !part.on) { part.on = true; part.id = 1; }
    if (part.on && !part.rest) { part.v[1] -= 9.81 / 60; part.p[1] += part.v[1] / 60; if (part.p[1] < 0) { part.p[1] = 0; if (landed) { part.v[1] = 0; part.rest = true; } else { part.v[1] *= -.2; landed = ctx.currentTime; } } }
    sb.Smoke.boil = t >= 11 ? .8 : 0;
    sb.Sound.update(1 / 60, { car, input: {}, P: { x: 0, z: 0, yaw: 0, speed: 0 }, state: 'drive', cam });
  }
  ctx.until(END); const x = ctx.res[0], level = (a, b) => { let s = 0; const i = Math.round(a * SR), n = Math.round(b * SR); for (let j = i; j < n; j++) s += x[j] * x[j]; return 10 * Math.log10(s / (n - i) + 1e-12); };
  const lasts = t0 => { let top = -99, end = 0; for (let t = 0; t < 2; t += .02) { const l = level(t0 + t, t0 + t + .04); top = Math.max(top, l); if (l > top - 20) end = t; } return end; }, slow = lasts(HITS[0][4]), fast = lasts(HITS[1][4]);
  ok(`50 mph goes on for longer than 15 (${slow.toFixed(2)} and ${fast.toFixed(2)} s until 20 dB down)`, fast > slow * 1.3 && slow > .06 && fast < 1.2, true);
  const before = level(landed - .1, landed - .005), after = level(landed, landed + .07); ok(`what falls is heard when it lands (${(after - before).toFixed(1)} dB over the moment before)`, after - before > 8, true);
  const calm = level(10.4, 10.9), hiss = level(11.2, 11.8); ok(`a burst radiator hisses (${(hiss - calm).toFixed(1)} dB over the quiet street)`, hiss - calm > 6, true);
}
// ---- the city makes room for the engine (audio.js: LEVEL, room): softly, without a jump, and it does not pump when the pedal is tapped. Read from the settings of the three groups as the sound engine follows them
async function room() {
  const vm = require('vm'), { Offline } = require('./webaudio.js'), SR = 48000, END = 38, sb = { performance, console, setTimeout, addEventListener() {}, document: {} }; sb.self = sb.window = sb; vm.createContext(sb); vm.runInContext(fs.readFileSync(__dirname + '/../src/audio.js', 'utf8') + ';globalThis.Sound = Sound', sb);
  const S = sb.Sound, ctx = new Offline(2, (END + 1.5) * SR, SR), car = { p: [0, 0, 0], yaw: 0, speed: 0, rpm: 0, cog: 1, load: 0, shift: 0, on: 4, o: [0, 0, 0], run: 0, out: 9, cranks: 0, fires: 0, stops: 0, crank: 0, lit: 0 }, eye = { x: 0, y: 1.6, z: 6 }, cam = { getPosition: () => eye, forward: { x: 0, y: 0, z: -1 } }; S.start(false, ctx); const n = S._nodes(), at = g => 20 * Math.log10(n[g].gain.v), L = [], D = [[0, 0, 0, 0], [4, 1, 780, .02], [8, 1, 6500, 1], [14, 1, 2000, .07], [22, 1, 2500, 'tap'], [32, 0, 0, 0]]; // from, engine on, revs, load: out, idling, full gas, city pace, tapping the pedal once a second, out
  for (let f = 0; f < END * 60; f++) { const t = f / 60, d = D.filter(d => d[0] <= t).pop(), load = d[3] === 'tap' ? (t % 1 < .5 ? .8 : 0) : d[3]; if (car.run !== d[1]) { car.run = d[1]; car[d[1] ? 'fires' : 'stops']++; car.out = d[1] ? 0 : 0; } if (!car.run) car.out += 1 / 60; car.rpm += (d[2] - car.rpm) * .1; car.load += (load - car.load) * .3; ctx.until(t); S.update(1 / 60, { car, input: {}, P: { x: 0, z: 0, yaw: 0, speed: 0 }, state: 'drive', cam }); L.push([at('bed'), at('traf'), at('world')]); }
  const v = (t, i = 0) => L[Math.round(t * 60)][i], out = v(3.9), idle = v(7.9), full = v(13.9), city = v(21.9), span = i => { const q = L.slice(24 * 60, 32 * 60).map(l => l[i]); return Math.max(...q) - Math.min(...q); }; let step = 0; for (let i = 1; i < L.length; i++) for (const k of [0, 1, 2]) step = Math.max(step, Math.abs(L[i][k] - L[i - 1][k]));
  ok(`the city steps back as the engine works (idling ${(idle - out).toFixed(1)}, full gas ${(full - out).toFixed(1)}, city pace ${(city - out).toFixed(1)} dB)`, idle < out - 1 && full < idle - 3 && city > full + 2, true); ok(`down within a second (${(v(9) - full).toFixed(1)} dB left), back slowly (${(v(15) - v(14)).toFixed(1)} dB in the first second)`, v(9) - full < .7 && v(15) - v(14) < 3 && v(37.9) - out > -.5, true);
  ok(`never a jump (${step.toFixed(2)} dB between two pictures at most)`, step < .4, true); ok(`tapping the pedal does not make it pump (${span(0).toFixed(1)} and ${span(1).toFixed(1)} dB)`, span(0) < 1.6 && span(1) < 1.6, true); ok('horns and bells stay as they are', Math.abs(Math.max(...L.map(l => l[2])) - Math.min(...L.map(l => l[2]))) < .01, true);
  // Same sedan, listener and speed. Read only its existing tyre gain and filter.
  const c = { x: 7.5, y: 0, z: 6, v: 13.4, yaw: 0, type: 'sedan', col: 1 };
  sb.Sim = { cars: [c], peds: [], TYPES: { sedan: 4.6 } };
  let tick = 0;
  function pass(name, field, speed = 13.4) {
    sb.Weather = { name, wet: +(!!field || name === 'rain' || name === 'wetnight') };
    car.w = { wet: field }; c.v = speed;
    ctx.until(END + tick++ / 60);
    S.update(1 / 60, { car, input: {}, P: { x: 0, z: 0, yaw: 0, speed: 0 }, state: 'drive', cam });
    const s = n.slots[0];
    return { gain: s.tg.v, hz: s.tf.v };
  }
  const dry = pass('clear'), fog = pass('fog'), rain = pass('rain'), night = pass('wetnight');
  const stripe = pass('clear', x => x > c.x ? 1 : 0), pool = pass('clear', () => 1), bare = pass('rain', () => 0);
  const db = 20 * Math.log10(rain.gain / dry.gain);
  ok(`traffic spray brightens at speed (${db.toFixed(2)} dB, ${dry.hz.toFixed()} to ${rain.hz.toFixed()} Hz)`, db > .5 && db < 3 && rain.hz > dry.hz * 1.12, true);
  ok('wet nights have the same tyre sound as rain', night.gain === rain.gain && night.hz === rain.hz, true);
  ok('only one rear tyre crosses water', dry.gain < stripe.gain && stripe.gain < pool.gain && pool.gain < 1.5 * dry.gain, true);
  ok('the drying field takes precedence and fog alone adds no spray', bare.gain === dry.gain && bare.hz === dry.hz && fog.gain === dry.gain, true);
  ok('no traffic spray at walking pace', pass('clear', null, 2).gain === pass('rain', null, 2).gain, true);
  for (const x of [15, 20, 25, 30]) sb.Sim.cars.push({ ...c, x, v: 13.4 });
  for (let i = 0; i < 20; i++) pass('clear');
  const passing = { ...c, x: 29 };
  sb.Sim.cars.push(passing);
  for (let i = 0; i < 20; i++) pass('clear');
  ok('a near tie keeps all five traffic sounds steady', n.slots.every(s => s.car && s.car !== passing && !s.t), true);
  const far = n.slots.find(s => s.car.x === 30).tg.v;
  passing.x = 5;
  for (let i = 0; i < 24; i++) pass('clear');
  const gain = n.slots.find(s => s.car === passing)?.tg.v || 0;
  ok(`the closest pass gets a channel in traffic (tyre gain ${gain.toFixed(3)})`, gain > dry.gain && !n.slots.some(s => s.car?.x === 30), true);
  const rise = 20 * Math.log10(gain / far);
  ok(`the same channel follows the distance to the tyres (${rise.toFixed(2)} dB closer)`, Math.abs(rise - 20 * Math.log10(Math.hypot(30, 1.1) / Math.hypot(5, 1.1))) < .1, true);
}
// ---- the weather: comes and goes without a click, drops fall by chance, a deck keeps them off, small birds sleep at night, horns on the bay only in fog, the wiper only when it moves
async function weather() {
  const vm = require('vm'), { Offline } = require('./webaudio.js'), SR = 48000, END = 236, sb = { performance, console, Math: Object.create(Math), setTimeout, addEventListener() {}, document: {} };
  for (const k of Object.getOwnPropertyNames(Math)) sb.Math[k] = Math[k]; let sd = 11; sb.Math.random = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
  sb.Weather = { name: 'clear', wet: 0, night: 0 }; sb.Cabin = {}; sb.City = { surf: () => 0, near() {}, d: { mk: [], play: [300, 900, -400, 400], fwy: [[0, 1600, 0, 50000, -30000, 50000, -29500]], shore: [[75000, -40000, 75000, 40000]] } };
  sb.self = sb.window = sb; vm.createContext(sb); vm.runInContext(fs.readFileSync(__dirname + '/../src/audio.js', 'utf8') + ';globalThis.Sound = Sound', sb);
  const S = sb.Sound, ctx = new Offline(2, END * SR, SR), heard = [], names = Object.entries(S._bank()).map(([k, a]) => [k, a[0].length, Float32Array.from(a[0].subarray(0, 400))]), at = { x: 500, z: 0 }, eye = { x: 500, y: 1.2, z: 0 }, cam = { getPosition: () => eye, forward: { x: 0, y: 0, z: -1 } };
  const make = ctx.createBufferSource; ctx.createBufferSource = function () { const s = make.call(this), go = s.start; s.start = function (t, o) { const n = names.find(q => q[1] === s.buffer.length && q[2].every((v, i) => v === s.buffer.ch[0][i])); heard.push([Math.max(t || 0, ctx.currentTime), n && n[0]]); return go.call(this, t, o); }; return s; };
  const car = { p: [500, 0, 0], yaw: 0, speed: 0, rpm: 0, cog: 1, load: 0, shift: 0, on: 4, o: [0, 0, 0], run: 0, out: 99, cranks: 0, fires: 0, stops: 0, crank: 0, lit: 0 };
  S.start(false, ctx); const n = S._nodes(); n.t.siren = n.t.lion = 1e9;
  const sky = [[0, 'clear'], [10, 'rain'], [70, 'clear'], [80, 'wetnight'], [110, 'fog'], [190, 'night']], deck = [50, 60], out = 64, L = []; // from 50 to 60 s under the ramp, from 64 s on behind the car
  for (let f = 0; f < END * 60; f++) {
    if (f % 20 === 0) await new Promise(setImmediate); /* lets what has ended give its voice back */ const t = f / 60; sb.Weather.name = sky.filter(q => q[0] <= t).pop()[1]; sb.Weather.night = /night/.test(sb.Weather.name) ? 1 : 0; sb.Weather.wet = /rain|wet/.test(sb.Weather.name) ? 1 : 0; car.p[2] = eye.z = t >= deck[0] && t < deck[1] ? -298 : 0; car.p[1] = t < out ? .3 : -1; eye.z += t < out ? 0 : 6; if (t > 30) sb.Cabin.wipes = t < 35 ? 0 : t < 40 ? 1 : t < 100 ? 2 : 3;
    const speed = t < 20 || t >= 45 ? 0 : t < 25 ? -5 : t < 30 ? 5 : t < 35 ? -12 : t < 40 ? 12 : 30;
    ctx.until(t); S.update(1 / 60, { car, input: {}, P: { x: 500, z: car.p[2], yaw: 0, speed }, state: 'drive', cam }); L.push([n.rain.out.gain.value, n.pat.out.gain.value * n.roof.p.value, n.rainIn.g.p.value, n.glass.p.value]);
  }
  ctx.until(END); const x = ctx.res[0], of = (re, a, b) => heard.filter(q => re.test(q[1]) && q[0] >= a && q[0] < b).map(q => q[0]), none = (re, a, b) => of(re, a, b).length === 0;
  ok('no rain, no horn and no wiper under a clear sky', none(/^(rain|patter|drop|foghorn|wipe)/, 0, 9.9) && L[9 * 60].every(v => v === 0), true);
  const glass = [24, 29, 34, 39, 44].map(t => L[t * 60][3] / L[19 * 60][3]);
  ok(`windshield gain relative to parked at -5, 5, -12, 12, 30 m/s: ${glass.map(v => v.toFixed(2)).join(' ')}`,
    glass.every((v, i) => Math.abs(v - [.43, 1.71, 0, 2.88, 4.6][i]) < .03), true);
  ok('roof still audible while backing away from the rain on the windshield', L[34 * 60][1] > .005 && none(/^drop[13]$/, 30, 35), true);
  let jump = 0, most = L.reduce((m, q) => q.map((v, i) => Math.max(v, m[i])), [0, 0, 0]); for (let i = 1; i < L.length; i++) for (const k of [0, 1, 2]) jump = Math.max(jump, Math.abs(L[i][k] - L[i - 1][k]) / most[k]); ok(`rain comes, goes and stops under a deck softly (${(jump * 100).toFixed(0)} % of it between two pictures at most)`, jump > 0 && jump < .2, true);
  const edge = (a, b) => { let m = 0; for (let i = Math.round(a * SR); i < b * SR; i++) m = Math.max(m, Math.abs(x[i] - 2 * x[i - 1] + x[i - 2])); return m; }, still = edge(64.5, 69.9); ok('the change of weather makes no click', edge(69.95, 74) < still * 1.3 && edge(79.95, 80.3) < still * 1.3 && edge(109.95, 114) < still * 1.3, true);
  const D = of(/^drop/, 14, 50).sort((a, b) => a - b), G = D.slice(1).map((t, i) => t - D[i]), m = G.reduce((a, b) => a + b, 0) / G.length, cv = Math.sqrt(G.reduce((a, b) => a + (b - m) ** 2, 0) / G.length) / m; ok(`single drops, at no beat (${D.length} in 36 s, gaps vary by ${(cv * 100).toFixed(0)} %)`, D.length > 15 && D.length < 70 && cv > .6, true);
  ok('dry under the deck', none(/^drop/, 52, 60) && L[56 * 60][1] < most[1] * .01 && L[56 * 60][2] < most[2] * .01 && L[56 * 60][0] > most[0] * .2, true);
  const wipes = of(/^wipe/, 0, END); ok('the wiper is heard up and back for each sweep, from the seat only', wipes.length === 4 && [0, 2].every(i => Math.abs(wipes[i + 1] - wipes[i] - .7) < .02), true);
  const H = of(/^foghorn/, 0, END); ok(`horns in the fog (${H.map(t => t.toFixed(1)).join(' ')} s)`, H.length >= 6 && H.every(t => t > 111 && t < 193), true);
  ok('small birds by day only', of(/^(chirp|finch)/, 110, 190).length > 0 && none(/^(chirp|finch)/, 80.1, 110) && none(/^(chirp|finch)/, 190.1, END), true);
}
// ---- foot off, fuel cut: nothing burns any more, so the hiss of the engine streams instead of coming in puffs, as loud as before, and it comes and goes without a jump. data/out_engine_overrun.md
async function overrun() {
  const vm = require('vm'), { Offline } = require('./webaudio.js'), SR = 48000, sb = { performance, console, Math: Object.create(Math), setTimeout, addEventListener() {}, document: {} };
  for (const k of Object.getOwnPropertyNames(Math)) sb.Math[k] = Math[k]; let sd = 7; sb.Math.random = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
  sb.self = sb.window = sb; vm.createContext(sb); vm.runInContext(fs.readFileSync(__dirname + '/../src/audio.js', 'utf8') + ';globalThis.Sound = Sound', sb);
  const S = sb.Sound, LONG = 1.6, Q = [800, 2500, 4500, 6500].flatMap(r => [1, .1, 0].map(l => [r, l])), END = Q.length * LONG, ctx = new Offline(2, END * SR, SR), car = { p: [0, 0, 0], yaw: 0, speed: 0, rpm: 800, cog: 1, load: 0, shift: 0, on: 4, o: [0, 0, 0] }, eye = { x: 0, y: 1.6, z: 6 }, cam = { getPosition: () => eye, forward: { x: 0, y: 0, z: -1 } };
  S._bank(); S.start(false, ctx); const n = S._nodes(); n.exO.disconnect(); n.master.disconnect(); n.sum.disconnect(); n.exO.connect(ctx.destination);
  for (let f = 0; f < END * 60; f++) { const t = f / 60; [car.rpm, car.load] = Q[Math.min(Q.length - 1, Math.floor(t / LONG))]; ctx.until(t); S.update(1 / 60, { car, input: {}, P: { x: 0, z: 0, yaw: 0, speed: 0 }, state: 'drive', cam }); }
  ctx.until(END); const e = new Float32Array(END * SR), w = 2 * Math.PI * 2500 / SR, al = Math.sin(w) / Math.SQRT2, c = Math.cos(w), a0 = 1 + al; for (const X of ctx.res) { let y = X; for (let k = 0; k < 2; k++) { const o = new Float32Array(y.length); for (let i = 2; i < o.length; i++) o[i] = ((1 + c) * (y[i] / 2 - y[i - 1] + y[i - 2] / 2) + 2 * c * o[i - 1] - (1 - al) * o[i - 2]) / a0; y = o; } for (let i = 0; i < e.length; i++) e[i] += y[i] * y[i]; } // what lies above 2.5 kHz, its power
  const level = (a, b) => { let s = 0; for (let i = Math.round(a * SR); i < Math.round(b * SR); i++) s += e[i]; return 10 * Math.log10(s / (b - a) / SR); };
  const puffs = k => { const [r] = Q[k], W = .2 * SR, M = []; for (let m = 0; m < 5; m++) { const i0 = Math.round((k * LONG + .55 + m * .2) * SR); let s = 0, x = 0, y = 0; for (let i = 0; i < W; i++) { const h = 1 - Math.cos(2 * Math.PI * i / W), v = e[i0 + i] * h, p = 2 * Math.PI * r / 20 * i / SR; s += v; x += v * Math.cos(p); y += v * Math.sin(p); } M.push(2 * Math.hypot(x, y) / s); } return M.reduce((a, b) => a + b) / 5; }; // how deep the hiss swings at the firing note: 0 a stream, 1 and more puffs
  for (const k of [3, 6, 9]) { const [full, light, shut] = [0, 1, 2].map(i => puffs(k + i)), t = (k + 2) * LONG, rest = level(t + .6, t + LONG); let jump = -99; for (let u = .05; u < .6; u += .025) jump = Math.max(jump, level(t + u, t + u + .025) - Math.max(rest, level(t - .5, t)));
    ok(`${Q[k][0]} rpm: the hiss comes in puffs under load (${full.toFixed(2)}, light foot ${light.toFixed(2)}) and streams on the overrun (${shut.toFixed(2)})`, full > .9 && light > .75 && shut < .6 * full && shut < .6 * light, true); ok(`${Q[k][0]} rpm: lifting off makes no burst of hiss (${jump.toFixed(1)} dB over the louder of before and after)`, jump < 2, true); }
  const idle = puffs(2); ok(`idling still breathes in puffs (${idle.toFixed(2)})`, idle > .75, true);
}
(async () => {
  const start = () => Sound.start(false); addEventListener('touchend', start); touch(); await wait(60); L.touchend.splice(L.touchend.indexOf(start), 1); ok('first finger-up', CTX.state, 'running');
  Sound.pause(true); await wait(150); ok('game left', CTX.state, 'suspended'); Sound.pause(false); await wait(100); ok('game back', CTX.state, 'running');
  Sound.pause(true); Sound.pause(false); await wait(250); ok('left and back within a blink', CTX.state, 'running');
  CTX.state = 'interrupted'; CTX.onstatechange(); touch(); await wait(100); ok('touched after a phone call', CTX.state, 'running');
  Sound.mute(true); await wait(450); ok('switched off', CTX.state, 'suspended'); Sound.pause(true); Sound.pause(false); touch(); await wait(200); ok('switched off, left and back', CTX.state, 'suspended');
  Sound.mute(false); await wait(100); ok('switched on', CTX.state, 'running'); Sound.mute(true); await wait(270); Sound.mute(false); await wait(200); ok('off and on again at once', CTX.state, 'running');
  await overrun(); await contacts(); await crash(); await room(); await weather();
  console.log(bad ? bad + ' FAILED' : 'all ok'); process.exit(bad ? 1 : 0);
})();
