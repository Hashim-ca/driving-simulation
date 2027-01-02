// Steering and pedals under two thumbs. Only sums: main.js brings the touches in and shows the result, tests/thumb.js drives real routes with it.
//
// Steering: the thumb goes down anywhere on the left, that spot is the middle, and TRAVEL of the screen's short side to either side is full lock.
// From thumb to car: a hair of a dead zone, a nearly straight line, so that twice the way is twice the turn, a little less lock at speed, where the tires could not follow anyway, and a limit on how fast it may change.
// A softer middle and a filter against tremor were tried and made a clumsy thumb worse, not calmer: it cannot tell how far it has to go, and sees the car late (data/out_drive.md).
// Nothing else turns the wheel: no pull towards a lane, no line through a corner. The car goes where the thumb points.
const Touch = {};
{
  const { min, max, abs, sign, hypot } = Math, clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const K = Touch.K = { TRAVEL: .23, DEAD: .012, SOFT: 0, SOFTER: .1, SLOW: 5, FAST: 16, LEAST: .85, TAU: .006, OUT: 22, CALM: 14, BACK: 18, OVER: .40, WELL: .85, SIDE: .75, BRUSH: .4 };
  Touch.travel = (w, h) => clamp(min(w, h) * K.TRAVEL, 64, 96); // in CSS pixels, each way
  const fast = v => clamp((abs(v) - K.SLOW) / (K.FAST - K.SLOW), 0, 1); // 0 in a junction, 1 on an open road (m/s)
  // share of the travel (-1..1) to share of the lock: a straight line, mixed with a cube the faster the car goes
  Touch.curve = (r, v = 0) => { const S = K.SOFT + (K.SOFTER - K.SOFT) * fast(v), a = clamp((abs(r) - K.DEAD) / (1 - K.DEAD), 0, 1); return sign(r) * a * (1 - S + S * a * a); };
  Touch.most = v => 1 - (1 - K.LEAST) * fast(v); // full lock in a junction, less of it at speed

  Touch.Steer = class {
    constructor() { this.on = false; this.raw = this.seen = this.slow = this.wish = this.full = this.peak = this.last = this.gone = this.then = 0; this.R = this.L = 78; this.p0 = -1; }
    down(x, travel) { this.on = true; this.x0 = x; this.R = travel; this.L = clamp(x - 8, travel * .55, travel); this.raw = this.peak = this.gone = 0; } // near the edge of the screen the way to the left is shorter, so that full lock stays in reach
    move(x) { if (this.on) { let d = x - this.x0; const e = d < 0 ? this.L : this.R; if (d * this.peak <= 0) this.peak = 0; if (abs(d) > max(e, abs(this.peak))) this.peak = d; /* gone past full lock: the way back counts from the farthest place, so the wheel turns back with the thumb and not only once it is in reach again. The middle stays where it is, and past it all is as before */ if (this.peak) d *= e / abs(this.peak); const u = d / this.R, l = d < 0 ? this.L / this.R : 1; this.raw = clamp(u + (1 - l) * (abs(u) / l) ** 3 * sign(u), -1, 1); } } // and where it is shorter, only its outer part is steeper: around the middle left and right feel the same
    up() { if (this.on && Touch.clock) { this.last = this.raw; this.gone = Touch.clock(); } this.on = false; this.raw = 0; }
    key(k) { if (abs(k) > .02) { this.on = this.keyed = true; this.raw = k; } else if (this.keyed) { this.keyed = false; this.up(); } } // an arrow key is a thumb that goes right over and comes back by itself
    read(dt, car) { // the wish, + to the right. In small steps along the way the thumb has come since the last picture, so 30, 60 and 120 pictures a second steer alike
      if (car && car.real !== Touch.real) car.real = Touch.real; const v = car ? car.speed : 0, f = fast(v), n = max(1, Math.ceil(dt * 240 - .01)), h = dt / n, from = this.seen, most = Touch.most(v);
      for (let i = 1; i <= n; i++) {
        this.slow += (from + (this.raw - from) * i / n - this.slow) * (1 - Math.exp(-h / K.TAU));
        const goal = Touch.curve(this.slow, v) * most, out = abs(goal) > abs(this.wish) && goal * this.wish >= 0, r = (out ? K.OUT + (K.CALM - K.OUT) * f : K.BACK) * h; this.wish = clamp(this.wish + clamp(goal - this.wish, -r, r), -1, 1);
      }
      // A lift comes at a moment, not with a picture. Everywhere else the car has the thumb's newest place for the whole picture, half a picture early on average; a thumb that left late in the picture is owed what is missing to that
      if (Touch.clock) { const now = Touch.clock(); if (this.gone) { const owed = Touch.curve(this.last, v) * most * (clamp((this.gone - this.then) / (now - this.then), 0, 1) - .5); if (owed * this.last > 0 && abs(owed) > abs(this.wish)) this.wish = owed; this.gone = 0; } this.then = now; }
      this.seen = this.raw; return this.wish;
    }
    // The feet. What a driver lifts for anyway: when the wheel asks for more side force than SIDE of what the tires have (g), the holding gas goes down, and if that is not enough the brakes help a little, more
    // the further the wheel is over the limit, never harder than BRUSH, and never quickly. Below that nothing happens at all. Full gas stays full gas; the brake, or a thumb that slides up on Gas, ends it at once
    feet(dt, car, gas, brake, full, turn = abs(this.raw), far = 0, place = -1) { // far 0..1: how far the pedal is into the range of plain power; place: where the thumb has the pedal, -1 if there is none
      const v = car.speed, F = this.foot || (this.foot = { gas: 0, brake: 0, ease: 0, lift: 0, drag: 0, round: 0, grip: 0 }), lock = car.constructor.lock ? car.constructor.lock(v) : .3;
      // Simulation leaves the pedals and grip to the car. Its own stability control and braking for people still work.
      if (this.direct) { this.full = F.ease = F.lift = F.drag = F.round = F.grip = 0; this.p0 = -1; F.gas = gas; F.brake = brake; return F; }
      this.full = turn > .85 ? this.full + dt : 0; // held right over for more than a corner takes: turning round, so slower and tighter
      const side = v * v * Math.tan(abs(this.wish) * min(1, turn / max(.01, abs(this.raw))) * lock) / (2.45 * 9.81), most = K.SIDE - .3 * clamp((this.full - .7) * 2, 0, 1), over = v > 3 ? clamp((side - most) / .25, 0, 1) : 0;
      if (!over || place < 0) this.p0 = place; else if (this.p0 < 0 || place < this.p0) this.p0 = place; const mine = full || brake || car.play > .1 || place > this.p0 + .05, k = over * (1 - far), want = mine || side <= most ? 0 : clamp((v - v * Math.sqrt(most / side)) * .11, 0, K.BRUSH * clamp((side - most) / .7, 0, 1)) * (1 - far);
      if (mine) F.ease = F.lift = 0; else { F.ease += clamp(want - F.ease, -4 * dt, 1.6 * dt); F.lift += clamp(k - F.lift, -3 * dt, 4 * dt); }
      F.gas = gas * (1 - F.lift); F.brake = brake; F.drag = v > 3 ? F.ease : 0; F.round = full ? 0 : clamp((this.full - .6) * 2, 0, 1);
      F.grip = full ? 0 : min(1, F.ease * 2 + clamp((turn - K.OVER) / (K.WELL - K.OVER), 0, 1) * (1 - far)); return F;
    }
  };

  // The same stalk feeds the lamps, the dash and the driver in the next lane. A tap can come long before the wheel moves,
  // even at a red light. Only time spent rolling counts towards a forgotten signal. 1 right, 2 left, 3 both.
  Touch.Stalk = class {
    constructor() { this.reset(); }
    reset() { this.panic = false; this.clear(); }
    clear() { this.side = this.time = this.up = this.straight = this.rolling = 0; this.manual = this.turned = this.cancelled = false; }
    tap(side) {
      if (this.side === 3) return;
      this.cancelled = this.side === side;
      this.side = this.cancelled ? 0 : side;
      this.manual = !this.cancelled; this.turned = false;
      this.time = this.up = this.straight = this.rolling = 0;
    }
    step(dt, car, input, direct) {
      const v = abs(car.speed), lock = abs(car.sn), way = car.sn > 0 ? 2 : 1;
      if (v > 14 && car.braking && car.accel < -8.5) this.panic = true;
      else if (this.panic && (input.gas > .1 && v < 14 || !car.braking && v > 6)) this.panic = false;
      if (this.panic && v < 1.2) {
        if (this.side !== 3) { this.clear(); this.side = 3; }
      } else if (this.side === 3 || car.reversing) this.reset();
      else if (this.manual) {
        if (v > .4) {
          this.rolling += dt;
          if (way === this.side && lock > .18) this.turned = true;
        }
        if (this.rolling > 10 && lock < .14) this.clear();
      } else {
        if (lock < .14) this.cancelled = false;
        // The original automatic signals are still there in assisted driving.
        if (direct || this.cancelled || input.gas > .97 || car.play > .1 || input.drift || v <= .4 || v >= 17) this.side = this.up = 0;
        else {
          this.up = lock > .26 ? this.up + dt : 0;
          if (this.up > .16 && this.side !== way) { this.side = way; this.time = this.straight = 0; }
        }
      }
      if (this.side) {
        this.time += dt;
        this.straight = lock < .14 && (!this.manual || this.turned && v > .4) ? this.straight + dt : 0;
        if (this.side !== 3 && this.straight > .45 && this.time > 2.05) this.clear();
      }
      return this.side;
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
      if (k === 'gas') { this.p = was === 'drift' ? 1 : this.direct ? F.TOUCH : place(max(v, F.PACE)); const room = max(24, min(this.p * this.G.way, this.G.foot - this.y - 16)); this.dn = this.p / room; this.up_ = 1 / this.G.way; this.p0 = this.p; this.first = 0; }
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
        if (!this.direct && this.vy < -F.STAB && this.y0 - y > 30 && r < 1) { this.p0 = r = 1; this.y0 = y; this.dn = this.up_; this.first = 0; } // a flick upwards is the floor at once
        if (r > 1 + F.SLACK * up) this.y0 -= (r - 1) / up - F.SLACK; // past either end the pedal comes along with the thumb, so the way back begins soon after it turns round
        else if (r <= 0) { this.y0 = this.p0 ? y : max(this.y0, y - F.REST); this.p0 = 0; this.dn = this.up_; this.first = this.direct ? 0 : max(F.FIRST * this.up_, min(.9, place(v) + F.PLAY * this.up_)); } // foot off, wherever that is, down to the edge of the glass: the first bit of the way up again takes the pedal to where it holds the speed the car has by then, as a new touch does; the rest of the way is as long as ever, so all of it is never a surprise
        r = at();
        const e = F.PLAY / this.G.way; this.p = clamp(clamp(this.p, r - e, r + e), 0, 1); // a hair of play, as a cable has: trembling moves nothing, and a real movement is there at once
        if (this.direct && (r <= 0 || r >= 1)) this.p = clamp(r, 0, 1); // at either stop, no play and no residual throttle
      } else if (this.on === 'brake') { if (this.slid && this.held < .13) return this.rush(); const d = this.y0 - y + (this.slid ? (this.x0 - x) * .8 : 0); if (!this.own && abs(d) > 5) { this.own = true; this.b0 = this.b - sign(d) * 5 / F.DEEP; } if (this.own) { const r = this.b0 + d / F.DEEP, e = F.PLAY / F.DEEP; this.b = clamp(clamp(this.b, r - e, r + e), 0, 1); if (r > 1 + F.SLACK / F.DEEP) this.b0 -= r - 1 - F.SLACK / F.DEEP; if (r < .06 - F.SLACK / F.DEEP) this.b0 += .06 - F.SLACK / F.DEEP - r; this.b = max(this.b, .06); } }
    }
    up(t = 0) { if (this.on === 'gas' && !this.slid && t - this.t0 < 200 && abs(this.p - this.p0) < .06) { this.tapT = t; this.tapX = this.x; this.tapY = this.y; } this.on = ''; this.p = this.b = 0; }
    read(dt, car) { // what the pedals ask for now
      const o = this.out, v = car.speed; o.gas = o.brake = o.drift = 0; this.held += dt; if (this.on === 'gas') { this.flat = this.p >= (this.flat ? .90 : F.FLOOR); o.gas = this.direct ? this.p : this.flat ? 1 : Touch.gas(min(this.p, F.FLOOR - .001), v); } else if (this.on === 'drift') o.drift = 1;
      else if (this.on === 'brake') { if (!this.own) this.b = max(this.b, F.TOUCH + (F.PRESS - F.TOUCH) * clamp(this.held / F.SQUEEZE, 0, 1)); /* a thumb that only presses squeezes the brake in: a dab is light, holding it stops the car well */ o.brake = car.gear < 0 && v < .5 ? Touch.back(this.b, v) : this.b; }
      return o;
    }
  };
}
// Plain physics (car.real, see car.js) is off until somebody asks for it: key T, or the reset button held down for most of a second. Remembered for the next visit; ?real in the address turns it on once
Touch.real = 0;
if (typeof document !== 'undefined') Touch.clock = () => performance.now(); // ms. Without a page there is none, and a lift counts from the last picture: tests run faster than the clock
if (typeof document !== 'undefined' && typeof addEventListener === 'function' && document.getElementById('reset')) {
  const KEY = 'soma-real', $ = id => document.getElementById(id), HOLD = 700; let hide = 0, wait = 0, eaten = false;
  try { Touch.real = /[?&]real\b/.test(location.search) || localStorage.getItem(KEY) === '1' ? 1 : 0; } catch { }
  const swap = () => {
    if (!document.body.classList.contains('drive') || $('setup')?.open) return; Touch.real ^= 1; try { localStorage.setItem(KEY, String(Touch.real)); } catch { }
    $('tA').textContent = Touch.real ? 'Plain physics' : 'Easy handling'; $('tB').textContent = Touch.real ? 'Only what the real car has. Drift switches its stability control off.' : 'A little help in corners and slides.'; $('toast').classList.add('on'); clearTimeout(hide); hide = setTimeout(() => $('toast').classList.remove('on'), 3600);
  };
  addEventListener('keydown', e => { if (e.code === 'KeyT' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) swap(); });
  const b = $('reset'), stop = () => clearTimeout(wait); b.addEventListener('pointerdown', () => { eaten = false; stop(); wait = setTimeout(() => { eaten = true; swap(); }, HOLD); }); for (const t of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(t, stop);
  addEventListener('blur', stop); addEventListener('pagehide', stop);
  addEventListener('click', e => { if (eaten && b.contains(e.target)) { eaten = false; e.stopPropagation(); e.preventDefault(); } }, true); // a long press does not also put the car back
}
if (typeof module !== 'undefined' && module.exports) module.exports = Touch;
