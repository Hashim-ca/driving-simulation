// What a knock does to whoever watches: the car changes its speed at once, eyes and cameras have weight and go on for a moment, are caught and come back.
// Fed by car.shove (only blows, not leaning on something) and car.scrape. Two of them: the camera behind the car hangs on a long soft spring, the driver's head on neck and belt.
//   const L = new Lurch(o); L.step(dt, car)   once per picture
//   L.ahead, L.right   metres in the car's frame     L.nod   radians, + looks up     L.tilt   radians, + leans to the right     L.fine   radians, the tremble of a scrape
//   L.turn   radians, + to the left: a car struck at a corner spins round under a head that still looks where it looked     L.quake, L.quakeR   radians up and sideways: the shiver after a blow
// o: top    most speed it gets, m/s, reached softly: near = how many m/s of blow fill two thirds of it: 15, 30 and 50 mph must still feel different
//    w, z   spring (rad/s) and damping     nod, nw, nz   the same for the nod: radians per second at most, spring, damping     tilt   radians of lean per metre sideways     fine   radians
//    turn   share of the car's spin that the look keeps back     quake   radians, the strongest shiver
class Lurch {
  constructor(o) { this.o = o; this.was = [0, 0, 0]; this.clear(); }

  clear(car) {
    this.ahead = this.right = this.nod = this.tilt = this.fine = this.turn = this.quake = this.quakeR = 0;
    this.va = this.vr = this.vn = this.vt = 0;
    this.sum = this.t = this.rear = this.shiver = 0;
    this.since = 9;
    if (car) for (let i = 0; i < 3; i++) this.was[i] = car.shove[i];
  }

  // what the car's speed has changed by since the last picture: right, ahead, m/s; turn, rad/s
  blow(right, ahead, turn) {
    const o = this.o, big = Math.hypot(right, ahead);
    if (big > 1e-4) { // a blow spread over several pictures counts like one that comes all at once
      const k = Math.exp(-this.sum / o.near) * (1 - Math.exp(-big / o.near)) / big;
      this.va -= ahead * k * o.top;
      this.vr -= right * k * o.top;
      this.vn += ahead * k * o.nod;
      this.sum += big;
      if (ahead > Math.abs(right)) this.rear = Math.max(this.rear, Math.min(1, this.sum / 3)); // struck from behind: the seat throws the head back, then it comes forward about as far, into the belt
      if (this.shiver < .02 * o.quake) this.since = 0;
      this.shiver = Math.min(o.quake, this.shiver + Math.max(0, this.sum - 1.2) * k * o.quake * 1.6);
    }
    this.vt -= Math.max(-5, Math.min(5, turn)) * o.turn;
  }

  step(dt, car) {
    const o = this.o, S = car.shove, W = this.was;
    this.blow(S[0] - W[0], S[1] - W[1], S[2] - W[2]);
    W[0] = S[0];
    W[1] = S[1];
    W[2] = S[2];
    this.sum *= Math.exp(-dt * 3);
    this.rear *= Math.exp(-dt * 1.5);
    const n = Math.max(1, Math.ceil(dt * 240 - .01)), h = dt / n, kk = o.w * o.w, c = 2 * o.z * o.w, kn = o.nw * o.nw, cn = 2 * o.nz * o.nw;
    for (let i = 0; i < n; i++) {
      const thrown = this.rear > 0 && this.ahead < 0 && this.va > 0 ? c - (c + 1.1 * o.w) * this.rear : c; // the seat gives back what it took
      this.va -= (kk * this.ahead + thrown * this.va) * h;
      this.ahead += this.va * h;
      this.vr -= (kk * this.right + c * this.vr) * h;
      this.right += this.vr * h;
      this.vn -= (kn * this.nod + cn * this.vn) * h;
      this.nod += this.vn * h;
      this.vt -= (100 * this.turn + 17 * this.vt) * h;
      this.turn = Math.max(-.26, Math.min(.26, this.turn + this.vt * h));
    }
    this.tilt = this.right * o.tilt;
    // 12.5 times a second up and down, 9.5 sideways: as slow as such a shiver can be and still be seen as one at 30 pictures a second
    this.since += dt;
    this.shiver *= Math.exp(-dt / .11);
    this.quake = this.shiver * Math.sin(this.since * 78.5);
    this.quakeR = this.shiver * .6 * Math.sin(this.since * 59.7 + .6);
    const v = Math.hypot(car.v[0], car.v[2]);
    this.t += dt * 6.2832 * Math.min(19, 7 + v * .9); // the faster it slides, the quicker and stronger it trembles
    this.fine = car.scrape > .01 ? o.fine * car.scrape * Math.min(1, .25 + v / 12) * (.65 * Math.sin(this.t) + .35 * Math.sin(this.t * .618 + 1)) : 0;
  }
}
// the camera behind the car is not in the crash: no shiver there, and the turn of the car it follows late by itself (Chase.turn)
Lurch.CHASE = { top: 10.5, near: 18, w: 6.4, z: .70, nod: .80, nw: 11, nz: .5, tilt: .05, fine: .0011, turn: 0, quake: 0 };
Lurch.HEAD = { top: 5.6, near: 21, w: 12, z: .50, nod: 4.4, nw: 12, nz: .50, tilt: .75, fine: .0013, turn: .8, quake: .030 };

{ // names of this block stay in it: all scripts of the page share one room
  // A spring that never swings past its goal, solved exactly: the same path at 30, 60 and uneven frames. S = [place, speed], w in rad/s; it follows a steady movement 2 / w seconds late
  const settle = (S, goal, w, dt) => {
    const e = S[0] - goal, b = S[1] + w * e, k = Math.exp(-w * dt);
    S[0] = goal + (e + b * dt) * k;
    S[1] = (S[1] - w * b * dt) * k;
    return S[0];
  };
  const within = (v, a, b) => v < a ? a : v > b ? b : v;

  // The camera behind the car: as if filmed from a second car that follows, by a head that is held steady. So the car bobs, dives and leans in the picture, and the street stands still.
  //   const C = new Chase(); C.step(dt, car, y, snap)   once per picture; y: height at which the car's middle is drawn
  //   C.y     height it goes by, m        C.gap   how much farther behind it hangs, m      C.side  how far it swings to the outside of a bend, in g
  //   C.look  -1..1, looks into the bend      C.lens  degrees wider than at a stand
  //   C.turn(dt, goal, snap)   the way it looks, rad
  class Chase {
    constructor() { this.height = [0, 0]; this.hang = [0, 0]; this.swing = [0, 0]; this.eye = [0, 0]; this.zoom = [0, 0]; this.way = [0, 0]; this.climb = 0; }
    clear(y) { for (const S of [this.hang, this.swing, this.eye, this.zoom]) S[0] = S[1] = 0; this.height[0] = y; this.height[1] = this.climb = 0; }
    step(dt, car, y, snap) {
      if (snap || Math.abs(y - this.height[0]) > .7) this.clear(y);
      const sp = Math.hypot(car.v[0], car.v[2]), play = car.play || 0;
      // It goes by the street under the four wheels, not by the body on its springs; the slope tells it early that a hill begins, so that it does not lag behind
      const W = car.wheels, street = y + (W[0].comp + W[1].comp + W[2].comp + W[3].comp) / 4, slope = Math.asin(within(car.fwd[1], -1, 1)) - (car.pitch || 0) / 57.3;
      this.climb += (sp * Math.sign(car.speed || 0) * slope - this.climb) * (1 - Math.exp(-dt / .1));
      settle(this.height, street + this.climb * .333, 6, dt);
      settle(this.hang, within(car.accel * .05, -.40, .50), 4.5, dt); // the follower brakes and pulls away a moment later
      settle(this.swing, within(car.gLat, -1.2, 1.2), 5, dt);
      settle(this.eye, within(car.o[1] * .9, -1, 1) * (1 - play) * Math.min(1, sp / 7), 8, dt);
      settle(this.zoom, 11 * (1 - Math.exp(-sp / 21)) + within(car.accel / 9.81, -1, 1) * 1.2 + play * Math.min(1, Math.abs(car.angle) / 24) * 3, 3.5, dt);
    }
    turn(dt, goal, snap) {
      const W = this.way, d = Math.atan2(Math.sin(goal - W[0]), Math.cos(goal - W[0]));
      if (snap) { W[0] = goal; W[1] = 0; return goal; }
      return settle(W, W[0] + d, 8.4, dt);
    }
    get y() { return this.height[0]; }
    get gap() { return this.hang[0]; }
    get side() { return this.swing[0]; }
    get look() { return this.eye[0]; }
    get lens() { return this.zoom[0]; }
  }

  // The driver's head on its neck: thrown forward by the brakes, back by the gas, out of a bend, centimetres. The eyes hold on to the street meanwhile, as everybody's do: when the car dives, leans or
  // shivers, the cabin moves round a picture of the street that hardly does.
  //   N.step(dt, car, nose, right)   nose, right: how much the drawn body's nose and right side point up (y of the unit vectors)
  //   N.x, N.y, N.z   metres in the car's frame      N.pitch, N.roll   radians against the car
  class Neck {
    constructor() { this.x = this.y = this.z = this.vx = this.vy = this.vz = this.pitch = this.roll = 0; this.hill = this.cant = 0; this.fresh = true; }
    step(dt, car, nose, right, hold = Neck.HOLD) {
      const lat = within(car.o[1] * (car.speed || 0), -9, 9), lon = within(car.accel || 0, -10, 10), heave = within(car.heave || 0, -14, 14);
      const n = Math.max(1, Math.ceil(dt * 120 - .01)), h = dt / n, limit = v => within(v, -.035, .035);
      for (let i = 0; i < n; i++) {
        this.vx += ((lat * .0036 - this.x) * 90 - this.vx * 15) * h;
        this.vz += ((lon * .0042 - this.z) * 90 - this.vz * 15) * h;
        this.vy += ((-heave * .0022 - this.y) * 90 - this.vy * 15) * h;
        this.x = limit(this.x + this.vx * h);
        this.z = limit(this.z + this.vz * h);
        this.y = limit(this.y + this.vy * h);
      }
      const hill = nose - (car.pitch || 0) / 57.3, cant = right - (car.roll || 0) / 57.3, k = this.fresh ? 1 : 1 - Math.exp(-dt / .5); // how the street itself lies: that is followed
      this.fresh = false;
      this.hill += (hill - this.hill) * k;
      this.cant += (cant - this.cant) * k;
      this.pitch = within(-hold * (nose - this.hill), -.06, .06);
      this.roll = within(-hold * (right - this.cant) + lat * .0009, -.06, .06); // and the head leans a little into the bend
    }
  }
  Neck.HOLD = .65; // share of the car's nodding that the eyes take out
  Neck.STILL = .9; // with less movement asked for
  Lurch.Chase = Chase;
  Lurch.Neck = Neck;
}
if (typeof module !== 'undefined') module.exports = Lurch;
