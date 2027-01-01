// Plants, without a browser: node tests/plants.js
//   leaves have the colours measured in photos of these streets, crowns do not cost more pixels than they may, and what is packed into one number comes out again as the shader reads it
const fs = require('fs'), path = require('path'), src = f => fs.readFileSync(path.join(__dirname, '../src', f), 'utf8');
const text = src('plants.js'), city = src('city.js'), from = city.indexOf('  class Col {'), to = city.indexOf('  City.Col = Col;');
let bad = 0; const say = (ok, what) => { if (!ok) bad++; console.log(ok ? 'ok  ' : 'BAD ', what); };

global.window = {}; global.City = { MOVES: false, app: { graphicsDevice: {} }, free() {}, drop() {} };
City.Col = new Function('City', 'const MOVES = false;' + city.slice(from, to) + '; return Col')(City);
global.pc = new Proxy({}, { get: (_, k) => String(k) }); global.Tex = {};
const hook = 'const grow = function* (models)';
if (!text.includes(hook)) throw new Error('plants.js has changed: ' + hook);
(0, eval)(text.replace('const Plants = {};', 'globalThis.Plants = {};').replace(hook, 'Plants.inner = { growTree, SPEC, BARE, CODES, AW, BX }; ' + hook).replace('let plan = null;', 'Plants.pack = { tintOf, warmOf }; let plan = null;'));
const { growTree, SPEC, BARE, CODES, AW, BX } = Plants.inner;

// ----- colours: every row `cols` of the evergreens, as linear light
const lin = v => (v / 255 <= .04045 ? v / 255 / 12.92 : ((v / 255 + .055) / 1.055) ** 2.4);
for (const name of ['FIC', 'BOX', 'PIT', 'MAG']) {
  const cols = JSON.parse(text.match(new RegExp(`const ${name} = .*?cols: (\\[\\[.*?\\]\\])`))[1]).map(c => c.map(lin)), top = cols.map(c => Math.max(...c)), full = cols.map((c, i) => (top[i] - Math.min(...c)) / top[i]);
  say(Math.max(...top) < .21 && Math.min(...top) > .04, `${name}: green ${Math.min(...top).toFixed(3)} to ${Math.max(...top).toFixed(3)}; drawn a third darker on average by how a blade lies (a leaf in life .06 to .12)`);
  say(Math.max(...full) < .92, `${name}: no shouting green (${Math.max(...full).toFixed(2)})`);
}

// ----- pixels: the area of all leaf cards of one near tree, in square metres
const MOST = { F1: 719, F2: 708, B1: 521, B2: 544, V: 568, M1: 456, M2: 482, X: 548, P1: 490, K1: 440 }; // as much as before the leaves were made half as large
const area = o => {
  let sum = 0; for (let k = 0; k < o.i.length; k += 3) {
    const [a, b, c] = [o.i[k], o.i[k + 1], o.i[k + 2]]; if (o.t[a * 2] * AW < BX) continue;
    const u = [0, 1, 2].map(q => o.p[b * 4 + q] - o.p[a * 4 + q]), v = [0, 1, 2].map(q => o.p[c * 4 + q] - o.p[a * 4 + q]);
    sum += Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2;
  } return sum;
};
for (const k in MOST) { const o = growTree(SPEC[k], 100 + CODES.indexOf(k) * 17).hi.plain(), a = area(o); say(a <= MOST[k] && o.tris < 2700, `${k}: ${a.toFixed(0)} m2 of leaves (at most ${MOST[k]}), ${o.tris} triangles`); }

// ----- planes late in December (data/out_winter_canopy.md): nearly bare; the few leaves are olive to brown, never orange, and hold on in patches
{
  const cols = JSON.parse(text.match(/S\('twPlaneLf', .*?cols: (\[\[.*?\]\])/)[1]), gr = cols.map(c => c[1] / c[0]), br = cols.map(c => c[2] / c[0]);
  say(Math.min(...gr) > .8 && Math.max(...gr) < 1 && Math.max(...br) < .65, `plane leaves: green to red ${Math.min(...gr).toFixed(2)} to ${Math.max(...gr).toFixed(2)} (photos of 8 to 26 December .69 to 1.12)`);
  for (const [k, most] of [['P1', 0], ['P2', .15], ['P3', .40], ['Q', .25]]) {
    const o = growTree(SPEC[k], 100 + CODES.indexOf(k) * 17).lo.plain(), at = [], on = [];
    for (let i = 0; i < o.i.length; i += 6) { const q = o.i[i], u = o.t[q * 2] * AW - BX, v = o.t[q * 2 + 1]; if (u < 0) continue; at.push([0, 1, 2].map(c => o.p[q * 4 + c])); on.push(u > 256 && u < 512 && v < .25); }
    const share = on.filter(Boolean).length / on.length; let same = 0;
    on.forEach((leafed, i) => { if (!leafed) return; let best = 1e9, who = 0; at.forEach((p, j) => { const d = Math.hypot(p[0] - at[i][0], p[1] - at[i][1], p[2] - at[i][2]); if (d > 1e-3 && d < best) { best = d; who = j; } }); if (on[who]) same++; });
    say(share <= most && (!most || share > .04 && same / on.filter(Boolean).length > share * 1.5), `${k}: ${(share * 100).toFixed(0)} % of the sprays still have leaves${most ? `, beside another such spray ${(same / on.filter(Boolean).length * 100).toFixed(0)} times in 100` : ''}`);
  }
}

say(/plThin = T \/ max\(R \+ T, 0\.001\)/.test(text), 'a twig turned from the sun does not divide nothing by nothing');

// ----- trunks: no foot wider than three times its trunk, and only crowns give way to walls and traffic (a trunk by the kerb was once drawn up into a curtain)
for (const k of CODES.filter(k => SPEC[k])) {
  const o = growTree(SPEC[k], 100 + CODES.indexOf(k) * 17).hi.plain(); let wide = 0;
  for (let i = 0; i < o.p.length / 4; i++) if (o.t[i * 2] * AW < BX && o.p[i * 4 + 1] < 1.6) wide = Math.max(wide, Math.hypot(o.p[i * 4], o.p[i * 4 + 2]));
  if (wide > SPEC[k].rt * 3 + .1) say(false, `${k}: the trunk is ${wide.toFixed(2)} m wide near the ground`);
}
say(/float give = |, give = max\(leaf, smoothstep/.test(text) && /- 0\.45, 0\.0\) \* give/.test(text) && /k \* give \*/.test(text), 'trunks stand still where crowns give way');

// ----- two numbers in one, read back as the shader does it, in the precision of the chip
const { tintOf, warmOf } = Plants.pack, f32 = Math.fround;
let worst = 0; for (let i = 0; i < 4000; i++) {
  const t = { tint: .4 + i % 97 / 97, warm: (i % 61 / 61 - .5) * .9, bare: i % 32 / 32, dust: i % 16 / 16 }, z = f32(tintOf(t)), w = f32(warmOf(t)), bare = Math.floor(z / 8);
  worst = Math.max(worst, Math.abs(z - 8 * bare - t.tint), Math.abs((w + 1) % 2 - 1 - t.warm), Math.abs(bare / 32 - t.bare), Math.abs(Math.floor((w + 1) / 2) / 16 - t.dust));
}
say(worst < .07, `brightness, warmth, gaps and dust survive the packing (off by ${worst.toFixed(3)} at most)`);
say(Object.values(BARE).every(([a, b]) => a >= 0 && b < .75 && a < b), 'no tree loses more than three quarters of its sprays');

// ----- the engine puts litUserDeclarationVS before the instancing: what both use stands in WIND, once
const chunk = n => { const i = text.indexOf(`const ${n} = \``); return text.slice(i, text.indexOf('`;', i)); };
say(/uniform vec4 pl_wind/.test(chunk('WIND')) && ['SWAPS', 'TREE_INST', 'FAR_INST', 'GRASS_INST'].every(n => !/uniform vec4 pl_wind/.test(chunk(n))), 'the wind is declared once, where the engine reads it first');
// ----- far trees: 2,000 of them stand in the map, so their picture is a small net, and only those in view are sent to the chip
say(+text.match(/GX = (\d+);/)[1] <= 3 && /see\(t\.x, t\.z, .*\) S\.outs\.push\(t\)/.test(text) && /if \(t\.far\) pushFar\(t\)/.test(text), 'a far tree has at most 18 triangles, and only those in view that no house hides are drawn');
say(CODES.length <= 25, `the sheet of far pictures has room for 25 trees (${CODES.length} in use)`);
if (bad) process.exit(1);
