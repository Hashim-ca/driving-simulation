// Steering and pedals under two thumbs. Only sums: main.js brings the touches in and shows the result, tests/thumb.js drives real routes with it.
//
// Steering: the thumb goes down anywhere on the left, that spot is the middle, and TRAVEL of the screen's short side to either side is full lock.
// From thumb to car: a dead zone, a curve that is soft in the middle, less at speed, a filter against tremor, a limit on how fast it may change.
// The help: while the thumb rests near the middle and the car runs nearly along a lane, a small push turns it parallel to that lane.
const Touch = {};
{
  const { min, max, abs, sign, sin, cos, atan2, hypot } = Math, clamp = (v, a, b) => v < a ? a : v > b ? b : v, wrap = a => atan2(sin(a), cos(a));
  const K = Touch.K = { TRAVEL: .20, DEAD: .02, SOFT: 0, SOFTER: .45, SLOW: 5, FAST: 16, LEAST: 1, TAU: .01, OUT: 8, CALM: 3, BACK: 8, HELP: .3, NEAR: .2, FIRM: 1.5, CRUISE: 13.4, OVER: .40, WELL: .85, CORNER: 7.2, BRUSH: .62 };
  Touch.travel = (w, h) => clamp(min(w, h) * K.TRAVEL, 64, 96); // in CSS pixels, each way
  const fast = v => clamp((abs(v) - K.SLOW) / (K.FAST - K.SLOW), 0, 1); // 0 in a junction, 1 on an open road (m/s)
  // share of the travel (-1..1) to share of the lock: a straight line, mixed with a cube the faster the car goes
  Touch.curve = (r, v = 0) => { const S = K.SOFT + (K.SOFTER - K.SOFT) * fast(v), a = clamp((abs(r) - K.DEAD) / (1 - K.DEAD), 0, 1); return sign(r) * a * (1 - S + S * a * a); };
  Touch.most = v => 1 - (1 - K.LEAST) * fast(v); // full lock in a junction, less of it at speed

  Touch.Steer = class {
    constructor(links) { this.links = links; this.on = false; this.raw = this.rest = 0; this.slow = 0; this.wish = 0; this.aid = 0; this.w = 0; this.link = null; this.t = 0; this.o = [0, 0, 0]; }
    down(x, travel) { this.on = true; this.rest = 0; this.x0 = x; this.R = travel; this.L = clamp(x - 8, travel * .55, travel); this.raw = 0; } // near the edge of the screen the way to the left is shorter, so that full lock stays in reach
    move(x) { if (this.on) { const d = x - this.x0; this.raw = clamp(d / (d < 0 ? this.L : this.R), -1, 1); } }
    up() { this.on = false; this.raw = 0; }
    read(dt, car) { // the wish, + to the right
      const v = car ? car.speed : 0; this.slow += (this.raw - this.slow) * (1 - Math.exp(-dt / K.TAU));
      const goal = Touch.curve(this.slow, v) * Touch.most(v), out = abs(goal) > abs(this.wish) && goal * this.wish >= 0, r = (out ? K.OUT + (K.CALM - K.OUT) * fast(v) : K.BACK) * dt; this.wish += clamp(goal - this.wish, -r, r);
      return clamp(this.wish + (car && this.links ? this.help(dt, car, v) : 0), -1, 1);
    }
    // The feet. With the thumb well over, the holding gas and no gas at all let the speed come down to what a corner takes, by lifting and brushing the brakes; full gas stays full gas
    feet(dt, car, gas, brake, full, turn = abs(this.raw)) {
      const v = car.speed, over = clamp((turn - K.OVER) / (K.WELL - K.OVER), 0, 1), goal = K.CRUISE + 3 + (K.CORNER - K.CRUISE - 3) * over * (2 - over), fast = v - goal;
      const want = over > 0 && !full && !brake ? clamp(fast * .3, 0, K.BRUSH) : 0, F = this.foot || (this.foot = { gas: 0, brake: 0, ease: 0 }); F.ease += clamp(want - F.ease, -4 * dt, 5 * dt);
      F.gas = full || brake ? gas : over > 0 ? min(gas, clamp(.14 + (goal - v) * .3, 0, .75)) : gas; if (F.ease > .02) F.gas = 0; F.brake = max(brake, v > 3 && !full ? F.ease : 0); return F;
    }
    help(dt, car, v) {
      this.rest += (this.raw - this.rest) * min(1, dt * 3); let e = null; // rest: where the thumb has been lying. Trembling around it is not a wish to turn
      if (v > 3 && abs(this.raw) < K.DEAD + K.NEAR && !(car.skid > .25)) e = this.lane(dt, car, v);
      const calm = e === null ? 0 : (1 - clamp((abs(this.raw) - K.DEAD) / K.NEAR, 0, 1)) * (1 - clamp((abs(this.raw - this.rest) - .035) / .06, 0, 1)) * clamp((v - 3) / 3, 0, 1);
      this.w += clamp(calm - this.w, -9 * dt, 1.8 * dt); if (e !== null) this.want = clamp(-(e * 1.5 - car.o[1] * .22) * K.FIRM / 1.5, -K.HELP, K.HELP); // e: how far left the car has to turn; o[1]: how fast it does
      this.aid += ((e === null ? 0 : this.want) - this.aid) * min(1, dt * 12); return this.aid * this.w;
    }
    lane(dt, car, v) { // angle from the car to the lane it is in, or null: in a junction, off the road, across the lane
      const x = car.p[0], z = car.p[2], yaw = car.yaw; if ((this.t -= dt) <= 0 || !this.link) { this.t = .3; let b = 1.9; this.link = null; for (const k of this.links) { if (k.rail || k.bike) continue; const q = k.L.near(x, z, k.a, k.b); if (q[0] < b && abs(wrap(k.L.at(q[1], this.o)[2] - yaw)) < .5) { b = q[0]; this.link = k; } } }
      const k = this.link; if (!k) return null; const [d, s] = k.L.near(x, z, k.a, k.b); if (d > 1.9 || s < k.a + 3 || s > k.b - 2) { this.link = null; return null; }
      const e = wrap(k.L.at(min(k.b, s + v * .35 + 1), this.o)[2] - yaw); return abs(e) < .21 ? e : null;
    }
  };

  // The gas pedal by height of the thumb: the lower part holds a city pace, the upper part is all there is.
  Touch.gas = (up, v) => up ? 1 : clamp(.14 + (K.CRUISE - v) * .3, 0, .75);
}
if (typeof module !== 'undefined' && module.exports) module.exports = Touch;
