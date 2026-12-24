// What a knock does to whoever watches: the car changes its speed at once, eyes and cameras have weight and go on for a moment, are caught and come back.
// Fed by car.shove (only blows, not leaning on something) and car.scrape. Two of them: the camera behind the car hangs on a long soft spring, the driver's head on neck and belt.
//   const L = new Lurch(o); L.step(dt, car)   once per picture
//   L.ahead, L.right   metres in the car's frame     L.nod   radians, + looks up     L.tilt   radians, + leans to the right     L.fine   radians, the tremble of a scrape
// o: top    most speed it gets, m/s, reached softly: near = how many m/s of blow fill two thirds of it. Small taps count nearly in full, so they can be felt
//    w, z   spring (rad/s) and damping     nod, nw, nz   the same for the nod: radians per second at most, spring, damping     tilt   radians of lean per metre sideways     fine   radians
class Lurch {
  constructor(o) { this.o = o; this.was = [0, 0, 0]; this.clear(); }
  clear(car) { this.ahead = this.right = this.nod = this.tilt = this.fine = this.va = this.vr = this.vn = this.sum = this.t = 0; if (car) for (let i = 0; i < 3; i++) this.was[i] = car.shove[i]; }
  step(dt, car) {
    const o = this.o, S = car.shove, W = this.was, r = S[0] - W[0], a = S[1] - W[1], big = Math.hypot(r, a); W[0] = S[0]; W[1] = S[1]; W[2] = S[2];
    if (big > 1e-4) { const k = Math.exp(-this.sum / o.near) * (1 - Math.exp(-big / o.near)) / big; this.va -= a * k * o.top; this.vr -= r * k * o.top; this.vn += a * k * o.nod; this.sum += big; } // a blow spread over several pictures counts like one that comes all at once
    this.sum *= Math.exp(-dt * 3); const n = Math.max(1, Math.ceil(dt * 240 - .01)), h = dt / n, kk = o.w * o.w, c = 2 * o.z * o.w, kn = o.nw * o.nw, cn = 2 * o.nz * o.nw;
    for (let i = 0; i < n; i++) { this.va -= (kk * this.ahead + c * this.va) * h; this.ahead += this.va * h; this.vr -= (kk * this.right + c * this.vr) * h; this.right += this.vr * h; this.vn -= (kn * this.nod + cn * this.vn) * h; this.nod += this.vn * h; }
    this.tilt = this.right * o.tilt; const v = Math.hypot(car.v[0], car.v[2]); this.t += dt * 6.2832 * Math.min(19, 7 + v * .9); // the faster it slides, the quicker and stronger it trembles
    this.fine = car.scrape > .01 ? o.fine * car.scrape * Math.min(1, .25 + v / 12) * (.65 * Math.sin(this.t) + .35 * Math.sin(this.t * .618 + 1)) : 0;
  }
}
Lurch.CHASE = { top: 5.2, near: 8, w: 6.2, z: .72, nod: .42, nw: 11, nz: .5, tilt: .05, fine: .0011 };
Lurch.HEAD = { top: 1.75, near: 6.5, w: 9.5, z: .55, nod: 1.35, nw: 9.5, nz: .55, tilt: .75, fine: .0013 };
if (typeof module !== 'undefined') module.exports = Lurch;
