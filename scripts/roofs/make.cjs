// Writes src/roofs.json, what src/roofs.js builds the roofs from when the drone first takes off. Run after every change of the houses: npm run roofs
const fs = require('fs');
const path = require('path');
const furnish = require('./furnish.cjs');

const SKINS = ['gravel', 'sheet', 'film', 'paver', 'boards', 'turf'];
const cm = v => Math.round(v * 100);

// corner points of a roof once each, relative to its middle, and its triangles, wound to face up
function mesh(r) {
  const at = new Map(), points = [], index = [];
  const corner = p => {
    const k = cm(p[0] - r.x) + ',' + cm(p[2] - r.z);
    if (!at.has(k)) { at.set(k, points.length / 2); points.push(cm(p[0] - r.x), cm(p[2] - r.z)); }
    return at.get(k);
  };
  for (const { c } of r.triangles) {
    const [a, b, d] = c.map(corner);
    const turn = (c[1][0] - c[0][0]) * (c[2][2] - c[0][2]) - (c[2][0] - c[0][0]) * (c[1][2] - c[0][2]);
    if (a === b || b === d || a === d) continue;
    index.push(a, ...(turn < 0 ? [b, d] : [d, b]));
  }
  return { points, index };
}

// walls round the roof: [x1, z1, x2 - x1, z2 - z1, height, how]: how 0 = its back is missing, 1 = there is a back, 2 = the roof ends in the air
function rim(r) {
  const out = [];
  for (const { edge, from, to, look } of r.runs) {
    if (!look.open && !look.bare && look.wall - r.y < .25) continue; // nothing to add
    const inward = look.open ? 0 : -look.at + .004, at = u => [edge.a[0] + edge.t[0] * u - edge.out[0] * inward - r.x, edge.a[1] + edge.t[1] * u - edge.out[1] * inward - r.z];
    let p = at(from), q = at(to);
    if (edge.t[0] * edge.out[1] - edge.t[1] * edge.out[0] > 0) [p, q] = [q, p]; // seen from the roof, the wall runs from left to right
    out.push(cm(p[0]), cm(p[1]), cm(q[0]) - cm(p[0]), cm(q[1]) - cm(p[1]), look.open ? 0 : Math.round(Math.min(look.wall - r.y, 60) * 20) * 5, look.open ? 2 : look.bare ? 0 : 1);
  }
  return out;
}

const hex = c => c.reduce((n, v) => n * 256 + Math.max(0, Math.min(255, Math.round(v))), 0);

function make() {
  const city = require('./city.cjs')();
  const { space, roofs } = require('./survey.cjs')(city);
  const done = furnish(space, roofs);
  return {
    kinds: furnish.KINDS, skins: SKINS,
    roofs: done.map(r => {
      const { points, index } = mesh(r);
      const wall = r.rec && /^#[0-9a-f]{6}/i.test(r.rec.wall || '') ? parseInt(r.rec.wall.slice(1, 7), 16) : r.house ? r.house.b[7] : 0xb4b0a8;
      return {
        at: [cm(r.x), cm(r.y), cm(r.z), Math.round(Math.atan2(r.along[1], r.along[0]) * 1000)],
        skin: SKINS.indexOf(r.skin), tint: hex(r.tint), wall, p: points, i: index, rim: rim(r), things: r.list.flat(),
      };
    }),
  };
}

module.exports = make;
if (require.main === module) {
  const file = path.join(__dirname, '../../src/roofs.json'), data = make(), text = JSON.stringify(data);
  fs.writeFileSync(file, text);
  const count = {};
  for (const r of data.roofs) for (let i = 0; i < r.things.length; i += 8) { const k = data.kinds[r.things[i]]; count[k] = (count[k] || 0) + 1; }
  console.log(`${data.roofs.length} roofs, ${(text.length / 1e3).toFixed(0)} kB, ${(require('zlib').gzipSync(text).length / 1e3).toFixed(0)} kB on the line`);
  console.log(Object.entries(count).sort((a, b) => b[1] - a[1]).map(e => e.join(' ')).join(', '));
}
