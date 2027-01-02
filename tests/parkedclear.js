// Final parked-car layout audit. This catches an offKerb move that leaves a car in a traffic or bicycle lane.
// It is intentionally static: placement is deterministic and no browser or driving simulation is needed.
const assert = require('node:assert/strict');
const { Sim } = require('./town.js')();
const offenders = Sim.standing.filter(s => !s.fix && s.type !== 'moped' && Sim.blocks(s.x, s.z, s.yaw, s.type));
if (offenders.length) {
  const detail = offenders.slice(0, 8).map(s => `${s.type} at ${s.x.toFixed(2)},${s.z.toFixed(2)}`).join('; ');
  throw new Error(`parked cars block a lane after layout: ${detail}`);
}
console.log(`ok   ${Sim.standing.length} parked layouts clear traffic and bike-lane blocks`);
