// Steering and pedals under two thumbs. Only sums: main.js brings the touches in and shows the result, tests/thumb.js drives real routes with it.
//
// Steering: the thumb goes down anywhere on the left, that spot is the middle, and TRAVEL of the screen's short side to either side is full lock.
// From thumb to car: a dead zone, a curve that is soft in the middle, less at speed, a filter against tremor, a limit on how fast it may change.
// Nothing else turns the wheel: no pull towards a lane, no line through a corner. The car goes where the thumb points.
const Touch = {};
{
  const { min, max, abs, sign, hypot } = Math, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const K = Touch.K = { TRAVEL: .20, DEAD: .012, SOFT: 0, SOFTER: .35, SLOW: 5, FAST: 16, LEAST: 1, TAU: .006, OUT: 22, CALM: 14, BACK: 18, CRUISE: 13.4, OVER: .40, WELL: .85, CORNER: 7.2, BRUSH: .6 };
  Touch.travel = (w, h) => clamp(min(w, h) * K.TRAVEL, 64, 96); // in CSS pixels, each way
  const fast = v => clamp((abs(v) - K.SLOW) / (K.FAST - K.SLOW), 0, 1); // 0 in a junction, 1 on an open road (m/s)
  // share of the travel (-1..1) to share of the lock: a straight line, mixed with a cube the faster the car goes
  Touch.curve = (r, v = 0) => { const S = K.SOFT + (K.SOFTER - K.SOFT) * fast(v), a = clamp((abs(r) - K.DEAD) / (1 - K.DEAD), 0, 1); return sign(r) * a * (1 - S + S * a * a); };
  Touch.most = v => 1 - (1 - K.LEAST) * fast(v); // full lock in a junction, less of it at speed

  Touch.Steer = class {
    constructor() { this.on = false; this.raw = this.slow = this.wish = this.full = 0; }
    down(x, travel) { this.on = true; this.x0 = x; this.R = travel; this.L = clamp(x - 8, travel * .55, travel); this.raw = 0; } // near the edge of the screen the way to the left is shorter, so that full lock stays in reach
    move(x) { if (this.on) { const d = x - this.x0; this.raw = clamp(d / (d < 0 ? this.L : this.R), -1, 1); } }
    up() { this.on = false; this.raw = 0; }
    key(k) { if (abs(k) > .02) { this.on = this.keyed = true; this.raw = k; } else if (this.keyed) { this.keyed = false; this.up(); } } // an arrow key is a thumb that goes right over and comes back by itself
    read(dt, car) { // the wish, + to the right
      const v = car ? car.speed : 0; this.slow += (this.raw - this.slow) * (1 - Math.exp(-dt / K.TAU));
      const goal = Touch.curve(this.slow, v) * Touch.most(v), out = abs(goal) > abs(this.wish) && goal * this.wish >= 0, r = (out ? K.OUT + (K.CALM - K.OUT) * fast(v) : K.BACK) * dt; return this.wish = clamp(this.wish + clamp(goal - this.wish, -r, r), -1, 1);
    }
    // The feet. With the thumb well over, the holding gas and no gas at all let the speed come down to what a corner takes, by lifting and braking, the more the faster it comes in; full gas stays full gas
    feet(dt, car, gas, brake, full, turn = abs(this.raw), far = 0) { // far 0..1: how far the pedal is into the range of plain power
      const v = car.speed, over = clamp((turn - K.OVER) / (K.WELL - K.OVER), 0, 1) * (1 - far), goal = K.CRUISE + 3 + (K.CORNER - 2.4 * clamp((this.full - .7) * 2, 0, 1) - K.CRUISE - 3) * over * (2 - over), fast = v - goal; this.full = turn > .85 ? this.full + dt : 0; // held right over for more than a corner takes: turning round, so slower and tighter
      const want = over > 0 && !full && !brake && !(car.play > .1) ? clamp(fast * .15, 0, K.BRUSH) : 0, F = this.foot || (this.foot = { gas: 0, brake: 0, ease: 0 }); F.ease += clamp(want - F.ease, -4 * dt, 5 * dt);
      F.gas = full || brake || car.play > .1 ? gas : over > 0 ? min(gas, clamp(.10 + (goal - v) * .14, 0, .75)) : gas; if (F.ease > .02) F.gas = 0; F.brake = brake; F.drag = v > 3 && !full && !brake ? F.ease : 0; F.round = full ? 0 : clamp((this.full - .6) * 2, 0, 1); F.grip = full ? 0 : min(1, F.ease * 2 + over); return F;
    }
  };

  // The steering thumb steers sideways only, so up and down are free: a short flick up is one gear up, down one gear down. A flick is quick, clearly more up than across, and not the way back from the
  // last one; whoever steers wildly or lets the thumb creep shifts nothing. Pixels, milliseconds
  Touch.Flick = class {
    constructor() { this.L = []; this.no = 0; this.t0 = 0; this.home = 0; this.far = [0, 0]; }
    down(x, y, t) { this.L.length = 0; this.L.push([x, y, t]); this.t0 = t; this.home = y; this.far[0] = this.far[1] = -1e9; }
    move(x, y, t) { // 1 up, -1 down, 0 nothing
      const L = this.L, last = L[L.length - 1]; this.home += (y - this.home) * (1 - Math.exp(-max(0, t - last[2]) / 900)); /* where the thumb rests: it follows slowly */ const off = this.home - y; if (off > 18) this.far[0] = t; else if (off < -18) this.far[1] = t; /* when it was last well above and well below */ while (L.length > 1 && t - L[0][2] > 130) L.shift();
      let f = 0; if (t - this.t0 > 45 && t > this.no) for (const q of L) { const dy = q[1] - y, a = abs(dy), dt = max(8, t - q[2]); if (a >= 24 && a > 1.8 * abs(x - q[0]) && a / dt > .27 && abs(y - this.home) > abs(q[1] - this.home) + 12 && t - this.far[dy > 0 ? 1 : 0] > 350) { f = sign(dy); break; } } // away from there, never back to it, nor through it in one go
      L.push([x, y, t]); if (f) { this.no = t + 200; L.splice(0, L.length - 1); } return f;
    }
  };

  // ---------- the pedals. One rule for both: up is more. The thumb comes down anywhere on Gas and that spot means "go on as you are": from a stand it pulls away gently to PACE, at speed it holds
  // what the car does. From there it slides up for more and down for less; WAY of the short side of the screen is the whole range. Held still, the speed settles by itself.
  // 0 to CITY of the range are speeds (0 to TOP), beyond that it turns into plain power, and the last twentieth is the floor: everything there is, with kickdown.
  const F = Touch.P = { WAY: .34, PACE: 11.6, CITY: .88, TOP: 29, BEND: 1.3, FLOOR: .95, PLAY: 1.3, SLACK: 10, STAB: 900, FIRST: 24, REST: 3, TOUCH: .20, PRESS: .44, SQUEEZE: .55, DEEP: 62, GRIP: 14 };
  Touch.reach = (w, h) => clamp(min(w, h) * F.WAY, 112, 150); // in CSS pixels, from nothing to everything
  Touch.pace = p => p < .04 ? 0 : p <= F.CITY ? F.TOP * (p / F.CITY) ** F.BEND : F.TOP + (p - F.CITY) / (F.FLOOR - F.CITY) * 55; // the speed a place of the pedal stands for, m/s
  const place = Touch.place = v => v <= F.TOP ? F.CITY * max(0, v / F.TOP) ** (1 / F.BEND) : F.CITY + min(1, (v - F.TOP) / 55) * (F.FLOOR - F.CITY - .01); // and back
  // place of the pedal and speed of the car to throttle: enough to hold the pace, more the further the car is behind it, and never more than the place allows, so that a little pedal is a little push
  Touch.gas = (p, v) => p >= F.FLOOR ? 1 : p < .04 ? 0 : clamp(.10 + (Touch.pace(p) - v) * .14, 0, p < F.CITY ? .27 + .47 * p / F.CITY : .74 + .22 * (p - F.CITY) / (F.FLOOR - F.CITY));
  Touch.back = (p, v) => clamp((1.2 + 6 * p - abs(v)) * .8, 0, .35 + .65 * p); // reversing: a touch creeps, a slide up is quicker
  // A key is only up or down, a pedal is not: held, it goes down by itself, the first bit at once and all of it within a third of a second; let go, it comes back, fast at first. So a tap is a little gas.
  // other: the key of the other pedal is down, and one foot cannot be on both for long
  Touch.key = (v, on, dt, other) => on ? min(1, max(.3, v + dt * 2.4)) : max(0, v - dt * (other ? 10 : 1 + 3 * v));
  Touch.Foot = class {
    constructor() { this.tapT = this.tapY = this.tapX = -1e9; this.two = -1e9; this.on = ''; this.p = this.b = 0; this.y = this.x = this.t = this.vy = this.vx = 0; this.G = null; this.up_ = this.dn = 1; this.first = 0; this.held = 0; this.own = this.flat = false; this.out = { gas: 0, brake: 0, drift: 0 }; }
    // G: { mid: line between Gas and the two others, top: line between Drift and Brake, way: the whole range, foot: the lower edge of the screen }. v: speed of the car
    // Two quick taps on Gas ask for the lively twenty seconds (car.enliven): both short, at the same spot, close together. For a good second after that further taps are only taps
    down(x, y, t, G, v) { this.t0 = t; if (x >= G.mid && t - this.tapT < 280 && hypot(x - this.tapX, y - this.tapY) < 44 && t - this.two > 1400) { this.two = t; this.twice = true; } this.tapT = -1e9; this.G = G; this.x = this.x0 = x; this.y = this.y0 = y; this.t = t; this.vx = this.vy = 0; this.edge = G.mid; this.enter(x < G.mid ? y < G.top ? 'drift' : 'brake' : 'gas', v, false); }
    enter(k, v, slid) { // slid: came over from the other pedal without leaving the glass
      const was = this.on; this.on = k; this.held = 0; this.own = this.flat = false; this.y0 = this.y; this.x0 = this.x; this.slid = slid;
      if (k === 'gas') { this.p = was === 'drift' ? 1 : place(max(v, F.PACE)); const room = max(24, min(this.p * this.G.way, this.G.foot - this.y - 16)); this.dn = this.p / room; this.up_ = 1 / this.G.way; this.p0 = this.p; this.first = 0; }
      else if (k === 'brake') { this.b = this.b0 = F.TOUCH; this.own = slid; if (slid) this.rush(); }
      this.edge = this.G.mid + (k === 'gas' ? -8 : 8); if (!slid) this.edge = k === 'gas' ? min(this.edge, this.x - F.GRIP) : max(this.edge, this.x + F.GRIP); // whoever lands near the line does not change over by rolling the thumb
    }
    rush() { this.b = this.b0 = max(this.b, F.TOUCH + (1 - F.TOUCH) * clamp((hypot(this.vx, this.vy) - 260) / 520, 0, 1)); this.x0 = this.x; this.y0 = this.y; } // as brake assist does: a foot that changes over in a hurry means it
    move(x, y, t, v) {
      if (!this.on) return; const dt = clamp(t - this.t, 1, 60) / 1000, k = 1 - Math.exp(-dt / .012); this.vx += ((x - this.x) / dt - this.vx) * k; this.vy += ((y - this.y) / dt - this.vy) * k; this.x = x; this.y = y; this.t = t;
      const left = x < this.edge; if (this.on === 'gas' && left) return this.enter(y < this.G.top && !(this.vy > 120 && this.vy > -this.vx * .35) ? 'drift' : 'brake', v, true); // over to the left: high up it is Drift, but a thumb on its way down is looking for the brake
      if (this.on !== 'gas' && !left) return this.enter('gas', v, true); if (this.on === 'drift' && y > this.G.top + 7) return this.enter('brake', v, true);
      if (this.on === 'gas') {
        const up = this.first ? (1 - this.first) / (this.G.way - F.FIRST) : this.up_, at = () => { const d = this.y0 - y; return d <= 0 ? this.p0 + d * this.dn : this.first ? d < F.FIRST ? d / F.FIRST * this.first : this.first + (d - F.FIRST) * up : this.p0 + d * up; }; let r = at();
        if (this.vy < -F.STAB && this.y0 - y > 30 && r < 1) { this.p0 = r = 1; this.y0 = y; this.dn = this.up_; this.first = 0; } // a flick upwards is the floor at once
        if (r > 1 + F.SLACK * up) this.y0 -= (r - 1) / up - F.SLACK; // past either end the pedal comes along with the thumb, so the way back begins soon after it turns round
        else if (r <= 0) { this.y0 = this.p0 ? y : max(this.y0, y - F.REST); this.p0 = 0; this.dn = this.up_; this.first = max(F.FIRST * this.up_, min(.9, place(v) + F.PLAY * this.up_)); } // foot off, wherever that is, down to the edge of the glass: the first bit of the way up again takes the pedal to where it holds the speed the car has by then, as a new touch does; the rest of the way is as long as ever, so all of it is never a surprise
        r = at();
        const e = F.PLAY / this.G.way; this.p = clamp(clamp(this.p, r - e, r + e), 0, 1); // a hair of play, as a cable has: trembling moves nothing, and a real movement is there at once
      } else if (this.on === 'brake') { if (this.slid && this.held < .13) return this.rush(); const d = this.y0 - y + (this.slid ? (this.x0 - x) * .8 : 0); if (!this.own && abs(d) > 5) { this.own = true; this.b0 = this.b - d / F.DEEP; } if (this.own) { const r = this.b0 + d / F.DEEP, e = F.PLAY / F.DEEP; this.b = clamp(clamp(this.b, r - e, r + e), 0, 1); if (r > 1 + F.SLACK / F.DEEP) this.b0 -= r - 1 - F.SLACK / F.DEEP; if (r < .06 - F.SLACK / F.DEEP) this.b0 += .06 - F.SLACK / F.DEEP - r; this.b = max(this.b, .06); } }
    }
    up(t = 0) { if (this.on === 'gas' && !this.slid && t - this.t0 < 200 && abs(this.p - this.p0) < .06) { this.tapT = t; this.tapX = this.x; this.tapY = this.y; } this.on = ''; this.p = this.b = 0; }
    read(dt, car) { // what the pedals ask for now
      const o = this.out, v = car.speed; o.gas = o.brake = o.drift = 0; this.held += dt; if (this.on === 'gas') { this.flat = this.p >= (this.flat ? .90 : F.FLOOR); o.gas = this.flat ? 1 : Touch.gas(min(this.p, F.FLOOR - .001), v); } else if (this.on === 'drift') o.drift = 1;
      else if (this.on === 'brake') { if (!this.own) this.b = max(this.b, F.TOUCH + (F.PRESS - F.TOUCH) * clamp(this.held / F.SQUEEZE, 0, 1)); /* a thumb that only presses squeezes the brake in: a dab is light, holding it stops the car well */ o.brake = car.gear < 0 && v < .5 ? Touch.back(this.b, v) : this.b; }
      return o;
    }
  };
}
if (typeof module !== 'undefined' && module.exports) module.exports = Touch;
