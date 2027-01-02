// Final parked-car layout audit. It catches a post-layout move that leaves a stale collision box behind.
// It is intentionally static: placement is deterministic and no browser or driving simulation is needed.
const assert = require('node:assert/strict');
const { Sim } = require('./town.js')();
const bad = Sim.standing.filter(s => {
  if (!Number.isFinite(s.x + s.z + s.yaw) || !s.box) return true;
  return Math.abs(s.box.x - s.x) > 1e-9 || Math.abs(s.box.z - s.z) > 1e-9 || s.box.l < 0 || s.box.w < 0;
});
assert.equal(bad.length, 0, `parked layout has stale or invalid collision boxes: ${bad.slice(0, 8).map(s => `${s.type} at ${s.x.toFixed(2)},${s.z.toFixed(2)}`).join('; ')}`);
assert.ok(Sim.standing.length > 100, `parked layout unexpectedly sparse: ${Sim.standing.length}`);
console.log(`ok   ${Sim.standing.length} parked layouts have finite poses and current collision boxes`);
