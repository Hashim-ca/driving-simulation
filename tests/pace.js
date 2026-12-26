// How sharp the picture gets on phones of different strength, and how often it changes: runs the steps of main.js (pace, recall, tune) against made-up phones.
// Run: node tests/pace.js [-v]
'use strict';
const fs = require('fs'), path = require('path');
const text = fs.readFileSync(process.argv.find(a => a.endsWith('main.js')) || path.join(__dirname, '../src/main.js'), 'utf8');
const part = text.slice(text.indexOf('  const pace = {'), text.indexOf('  let took = 0;')), begin = text.match(/if \(!test\) recall\(\); (pace\.all = [\s\S]*?)app\.resizeCanvas\(\)/)[1];

// cost: milliseconds of the graphics chip for a picture at 1, 2, 3 points of the screen to one of the page, by the clock; vsync at 60 a second, or half of it to save the battery
function drive(phone, seconds, kept = {}) {
  let now = 0;
  const chip = { maxPixelRatio: 1 }, sun = { light: { shadowDistance: 60 } }, store = { get: k => kept[k] ?? null, set: (k, v) => { kept[k] = v; } };
  const run = new Function('app', 'sun', 'store', 'devicePixelRatio', 'document', 'performance', 'Smoke', 'small', 'ratio', 'test', 'Date', part + `;if (!test) recall(); ${begin}; return { pace, tune };`);
  const { tune } = run({ graphicsDevice: chip }, sun, store, 3, { hidden: false }, { now: () => now }, {}, true, 2, false, { now: () => 1.7e12 + now });
  const steps = [[0, chip.maxPixelRatio]], step = phone.saver ? 1000 / 30 : 1000 / 60;
  let slow = 0, seed = 5;
  while (now < seconds * 1000) {
    const dice = (seed = seed * 16807 % 2147483647) / 2147483647, ms = phone.cost(chip.maxPixelRatio, now / 1000) * (.93 + .14 * dice);
    const took = Math.max(1, Math.ceil(ms / step - .02)) * step;
    if (took > step * 1.5) slow++;
    now += took;
    tune();
    if (chip.maxPixelRatio !== steps[steps.length - 1][1]) steps.push([now / 1000, chip.maxPixelRatio]);
  }
  return { steps, slow, last: chip.maxPixelRatio, kept };
}
const PHONES = { // [what it can do, seconds until it must be there, sharpness it must reach, most changes, most slow pictures]
  'strong (all points at 9 ms)': [{ cost: r => 2 + 7 * (r / 3) ** 2 }, 12, 3, 2, 0],
  'middling (3 is too much)': [{ cost: r => 3 + 17 * (r / 3) ** 2 }, 20, 2.5, 3, 80],
  'weak (2 just goes)': [{ cost: r => 4 + 25 * (r / 3) ** 2 }, 20, 2, 3, 140],
  'very weak (2 does not go)': [{ cost: r => 6 + 90 * (r / 3) ** 2 }, 25, 1.5, 5, 9999],
  'saves its battery': [{ saver: true, cost: r => 2 + 7 * (r / 3) ** 2 }, 8, 2.5, 2, 0],
  'strong, grows warm after 60 s': [{ cost: (r, t) => 2 + (t < 60 ? 7 : 20) * (r / 3) ** 2 }, 12, 3, 6, 700],
  'a hitch every four seconds': [{ cost: (r, t) => t % 4 < .02 ? 90 : 3 + 7 * (r / 3) ** 2 }, 14, 3, 2, 60],
};
let bad = 0;
for (const [name, [phone, by, sharp, most, slowest]] of Object.entries(PHONES)) {
  const a = drive(phone, 180), at = t => a.steps.filter(s => s[0] <= t).pop()[1], again = drive(phone, 60, a.kept);
  const ok = at(by) >= sharp - .01 && a.steps.length - 1 <= most && a.slow <= slowest && again.steps[0][1] >= Math.min(a.last, sharp) - .4;
  if (!ok) bad++;
  console.log(`${ok ? 'ok   ' : 'WRONG'}  ${name.padEnd(32)} ${a.steps.map(([t, r]) => `${r.toFixed(2)} at ${t.toFixed(0)} s`).join(', ')}; slow pictures ${a.slow}; next visit ${again.steps.map(s => s[1].toFixed(2)).join(', ')}`);
}
process.exit(bad ? 1 : 0);
