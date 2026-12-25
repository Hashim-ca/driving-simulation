// What stands where, seen from above: a height map of the city and rays through its triangles.
const CELL = 0.25; // metres a square of the height map
const X0 = -420, Z0 = -360, NX = 6400, NZ = 2960;
const HASH = 2; // metres a square of the triangle register

// drawn flat on something else, or never seen
const NOT_SOLID = /^(leaf|wire|paint|sign|wear)$|^text/;

class Space {
  constructor(meshes) {
    this.height = new Float32Array(NX * NZ).fill(-1e9);
    this.register = new Map();
    const solid = meshes.filter(m => !NOT_SOLID.test(m.name));
    this.corners = new Float32Array(solid.reduce((n, m) => n + m.index.length * 3, 0));
    this.twoSided = new Uint8Array(this.corners.length / 9);
    let t = 0;
    for (const m of solid) {
      for (let i = 0; i < m.index.length; i += 3, t++) {
        for (let k = 0; k < 3; k++) for (let a = 0; a < 3; a++) this.corners[t * 9 + k * 3 + a] = m.position[m.index[i + k] * 3 + a];
        this.twoSided[t] = m.name === 'two' || m.name === 'iron' ? 1 : 0;
        this.enter(t);
      }
    }
  }

  enter(t) {
    const c = this.corners.subarray(t * 9, t * 9 + 9);
    const x0 = Math.min(c[0], c[3], c[6]), x1 = Math.max(c[0], c[3], c[6]);
    const z0 = Math.min(c[2], c[5], c[8]), z1 = Math.max(c[2], c[5], c[8]);
    if (x0 < X0 || x1 > X0 + (NX - 1) * CELL || z0 < Z0 || z1 > Z0 + (NZ - 1) * CELL) return;
    for (let i = Math.floor(x0 / HASH); i <= Math.floor(x1 / HASH); i++) {
      for (let j = Math.floor(z0 / HASH); j <= Math.floor(z1 / HASH); j++) {
        const key = i * 4096 + j;
        if (!this.register.has(key)) this.register.set(key, []);
        this.register.get(key).push(t);
      }
    }
    for (let k = 0; k < 3; k++) this.line(c, k * 3, (k * 3 + 3) % 9);
    const turn = (c[3] - c[0]) * (c[8] - c[2]) - (c[6] - c[0]) * (c[5] - c[2]);
    if (Math.abs(turn) > 1e-5) this.fill(c, turn, x0, x1, z0, z1);
  }

  // upright faces have no surface from above, so every edge counts too
  line(c, a, b) {
    const steps = Math.ceil(Math.hypot(c[b] - c[a], c[b + 2] - c[a + 2]) / (CELL * .8)) || 1;
    for (let s = 0; s <= steps; s++) {
      const u = s / steps;
      this.raise(c[a] + (c[b] - c[a]) * u, c[a + 1] + (c[b + 1] - c[a + 1]) * u, c[a + 2] + (c[b + 2] - c[a + 2]) * u);
    }
  }

  fill(c, turn, x0, x1, z0, z1) {
    for (let j = Math.ceil((z0 - Z0) / CELL); j <= (z1 - Z0) / CELL; j++) {
      const z = Z0 + j * CELL;
      for (let i = Math.ceil((x0 - X0) / CELL); i <= (x1 - X0) / CELL; i++) {
        const x = X0 + i * CELL;
        const u = ((x - c[0]) * (c[8] - c[2]) - (c[6] - c[0]) * (z - c[2])) / turn;
        const v = ((c[3] - c[0]) * (z - c[2]) - (x - c[0]) * (c[5] - c[2])) / turn;
        if (u < 0 || v < 0 || u + v > 1) continue;
        const y = c[1] + (c[4] - c[1]) * u + (c[7] - c[1]) * v;
        if (y > this.height[j * NX + i]) this.height[j * NX + i] = y;
      }
    }
  }

  raise(x, y, z) {
    const o = Math.round((z - Z0) / CELL) * NX + Math.round((x - X0) / CELL);
    if (y > this.height[o]) this.height[o] = y;
  }

  // the highest thing at a place, to a quarter of a metre
  top(x, z) {
    const i = Math.round((x - X0) / CELL), j = Math.round((z - Z0) / CELL);
    return i < 0 || j < 0 || i >= NX || j >= NZ ? -1e9 : this.height[j * NX + i];
  }

  // the highest surface at a place, exactly
  exactTop(x, z) {
    let best = -1e9;
    for (const t of this.register.get(Math.floor(x / HASH) * 4096 + Math.floor(z / HASH)) || []) {
      const c = this.corners.subarray(t * 9, t * 9 + 9);
      const turn = (c[3] - c[0]) * (c[8] - c[2]) - (c[6] - c[0]) * (c[5] - c[2]);
      if (Math.abs(turn) < 1e-7) continue;
      const u = ((x - c[0]) * (c[8] - c[2]) - (c[6] - c[0]) * (z - c[2])) / turn;
      const v = ((c[3] - c[0]) * (z - c[2]) - (x - c[0]) * (c[5] - c[2])) / turn;
      if (u < -1e-6 || v < -1e-6 || u + v > 1.000001) continue;
      best = Math.max(best, c[1] + (c[4] - c[1]) * u + (c[7] - c[1]) * v);
    }
    return best;
  }

  // the first face a level ray meets within `reach` metres: { distance, front } or null. front: one sees its painted side
  look(x, y, z, dx, dz, reach) {
    let best = null;
    const seen = new Set();
    for (let s = 0; s <= reach + HASH; s += HASH / 2) {
      const d = Math.min(s, reach);
      for (const t of this.register.get(Math.floor((x + dx * d) / HASH) * 4096 + Math.floor((z + dz * d) / HASH)) || []) {
        if (seen.has(t)) continue;
        seen.add(t);
        const hit = this.meet(t, x, y, z, dx, dz);
        if (hit && hit.distance < reach && (!best || hit.distance < best.distance)) best = hit;
      }
    }
    return best;
  }

  meet(t, x, y, z, dx, dz) {
    const c = this.corners.subarray(t * 9, t * 9 + 9);
    const ax = c[3] - c[0], ay = c[4] - c[1], az = c[5] - c[2];
    const bx = c[6] - c[0], by = c[7] - c[1], bz = c[8] - c[2];
    const px = -dz * by, py = dz * bx - dx * bz, pz = dx * by; // direction x b
    const det = ax * px + ay * py + az * pz;
    if (Math.abs(det) < 1e-9) return null;
    const sx = x - c[0], sy = y - c[1], sz = z - c[2];
    const u = (sx * px + sy * py + sz * pz) / det;
    if (u < 0 || u > 1) return null;
    const qx = sy * az - sz * ay, qy = sz * ax - sx * az, qz = sx * ay - sy * ax;
    const v = (dx * qx + dz * qz) / det;
    if (v < 0 || u + v > 1) return null;
    const distance = (bx * qx + by * qy + bz * qz) / det;
    return distance > 1e-4 ? { distance, front: det > 0 || this.twoSided[t] === 1 } : null;
  }
}

module.exports = { Space, CELL };
