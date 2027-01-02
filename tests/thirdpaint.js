// Third at King, from the built paint mesh. Run: node tests/thirdpaint.js
'use strict';
const assert = require('node:assert/strict');
const { meshes } = require('./world.js')(process.argv[2]);
const bars = new Map();
for (const { name, P, C } of meshes) if (name === 'marks') for (let i = 0; i < C.length; i++) {
  const x = P[3 * i], z = P[3 * i + 2], ink = C[i] >>> 24 & 7;
  if (x < 5.5 || x > 9 || z < 231.3 || z > 271.7 || ink !== 3) continue;
  const start = z < 252 ? 232 : 263, row = start + Math.round((z - start) / 1.524) * 1.524, ends = bars.get(row) || [Infinity, -Infinity];
  assert.ok(Math.abs(z - row) < .34, 'paint outside crossing bar at z ' + z);
  bars.set(row, [Math.min(ends[0], x), Math.max(ends[1], x)]);
}
assert.equal(bars.size, 15);
assert.equal([...bars.keys()].filter(z => z < 245).length, 9);
assert.equal([...bars.keys()].filter(z => z > 262).length, 6);
for (const [z, [left, right]] of bars) assert.ok(left < 6 && right > 8.4, 'both bike lanes at z ' + z);
console.log('ok   Third across King: nine green bars north of the tracks, six south');
