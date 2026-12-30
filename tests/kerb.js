// The cars at the kerb and what the years have done to them. No two alike side by side, old ones where they belong, broken ones few. Run: node tests/kerb.js   (part of npm test)
const fs = require('fs'), path = require('path'), SRC = process.env.SRC || path.join(__dirname, '../src'), { Sim, parked } = require('./town.js')(SRC, 34, 0);
const Wear = new Function('pc', 'window', 'Sim', fs.readFileSync(path.join(SRC, 'wear.js'), 'utf8') + '\nreturn Wear;')({}, undefined, Sim), main = fs.readFileSync(path.join(SRC, 'main.js'), 'utf8');
let bad = 0; const ok = (what, v, good) => { if (!good) bad++; console.log(good ? 'ok  ' : 'FAIL', what + ':', v); };
const cars = parked.filter(s => !/moped|cart|truck|stepvan/.test(s.type)).map(s => ({ ...s, wear: Wear.of(s) })), old = s => /^old/.test(s.type), apart = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const share = (L, f) => L.length ? L.filter(f).length / L.length * 100 : 0, per = v => v.toFixed(1) + ' %', has = (s, k) => (s.wear[3] & Wear.PARTS[k]) > 0, packed = (s, from, n) => Math.floor(s.wear[2] / from) % n;

let twins = 0; cars.forEach((a, i) => { for (let k = 0; k < i; k++) { const b = cars[k]; if (!a.fix && !b.fix && a.type === b.type && a.col === b.col && apart(a, b) < 40) twins++; } });
ok('pairs of the same shape and colour within 40 m', twins, twins === 0);
const plates = new Map(); let same = 0; for (const s of cars) { const t = Wear.number(s.wear); if (t.length !== 7 || plates.has(t)) same++; plates.set(t, s); } ok('number plates that two cars share, or that are not whole', same, same === 0);

const staked = parked.filter(Sim.staked); ok('cars with a tree or a post standing in them', staked.map(s => s.type + ' ' + s.x.toFixed(0) + ',' + s.z.toFixed(0)).join(' ') || 0, !staked.length);
// on a one-way street the left kerb faces the same way as the right one, delivery trucks too
const against = parked.filter(s => { if (!s.kerb || s.type === 'moped') return false; let b = 6.5, h = null; for (const L of Sim.lanes) { if (L.rail || L.far(s.x, s.z, b)) continue; const [q, a] = L.near(s.x, s.z, 0, L.len, b); if (q < b) { b = q; h = L.at(a, [0, 0, 0])[2]; } } return h !== null && Math.cos(h - s.yaw) < -.8; });
ok('vehicles at the kerb that face against their side of the street', against.map(s => s.type + ' ' + s.x.toFixed(0) + ',' + s.z.toFixed(0)).join(' ') || 0, !against.length);
const mouths = parked.filter(s => !s.fix && Sim.across(s)); ok('cars across the mouth of an alley', mouths.map(s => s.type + ' ' + s.x.toFixed(0) + ',' + s.z.toFixed(0)).join(' ') || 0, !mouths.length);
const rough = cars.filter(s => s.rough > .7), smart = cars.filter(s => s.rough < .2), broken = s => packed(s, 8192, 8) || packed(s, 256, 4) > 2 || ['boot', 'bag', 'hang', 'cover'].some(k => has(s, k));
ok('older shapes, all streets', per(share(cars, old)), share(cars, old) > 30 && share(cars, old) < 50); ok('... in the alleys and on Bryant', per(share(rough, old)), share(rough, old) > share(smart, old) + 12); ok('... by the ballpark and the water', per(share(smart, old)), share(smart, old) < 40);
ok('broken ones', per(share(cars, broken)), share(cars, broken) > 1.5 && share(cars, broken) < 8); ok('... by the ballpark and the water', share(smart, broken).toFixed(1), share(smart, broken) < 1.5); ok('windows with plastic', cars.filter(s => has(s, 'bag')).length, cars.filter(s => has(s, 'bag')).length <= 12);
const wheel = (a, b) => cars.filter(s => { const v = packed(s, 8192, 8); return v >= a && v <= b; }).length; ok('smashed fronts', wheel(7, 7), wheel(7, 7) > 0 && wheel(7, 7) < 5); ok('wheels off, on a jack', wheel(5, 6), wheel(5, 6) > 0 && wheel(5, 6) < 6);
const dirty = s => (s.wear[0] % 64) / 63 > .5 || Math.floor(s.wear[0] / 4096) / 63 > .45; ok('clearly dirty', per(share(cars, dirty)), share(cars, dirty) > 22 && share(cars, dirty) < 50);

// every shape has its colours, wheels, seat, length and board for the plate, and as many colours as shares
const list = n => new Function('return ' + main.match(new RegExp('const ' + n + ' = (\\{[\\s\\S]*?\\})[;,]'))[1].replace(/SHARE|SCOOT/g, '[1, 2]'))(), PAINT = list('PAINT'), WHEEL = list('WHEEL'), miss = [];
for (const t of new Set(cars.map(s => s.type))) { if (!PAINT[t] || !WHEEL[t] || !Sim.TYPES[t] || !Wear.PLATES[t] || !fs.existsSync(path.join(__dirname, '../models/cars', t + '.glb'))) miss.push(t); for (let u = 0; u < 1; u += .01) if (!PAINT[t][Sim.hue(t, u)]) { miss.push(t + ' colour ' + Sim.hue(t, u)); break; } }
const sky = fs.readFileSync(path.join(SRC, 'sky.js'), 'utf8'); ok('the shade under the cars steps through the fleet row by row', 'Wear.ROW ' + Wear.ROW, Wear.ROW === 16 + Wear.NUM && /ROW = Wear\.ROW/.test(main) && /instancingCount \* Wear\.ROW; for \(let m = 0; m < k; m \+= Wear\.ROW\)/.test(sky));
ok('shapes without all they need', miss.join(' ') || 'none', !miss.length); process.exit(bad ? 1 : 0);
