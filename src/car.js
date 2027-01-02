// Player car: a rear-engined, rear-wheel-drive hybrid coupe as a rigid body on four sprung wheels, stepped at 120 Hz.
// Forward is -z, y is up, +steer turns left. Units are metres, seconds, kilograms, radians.
// The numbers follow published and road-test data of rear-engined road and track cars; every figure and its source is in data/out_widebody.md (chassis, tyres, air)
// and data/out_sportscar.md (engine, gearbox), and data/out_drive.md (how it feels, with a table of the road, before and now). Published: 3.6 l and 570 Nm from the engine, 40 kW and 150 Nm from the motor in the gearbox, 610 Nm and 398 kW
// together, eight ratios, drag. Measured by road testers: split of the weight, times, braking, grip. Assumed: height of the centre of mass, inertia, springs, dampers,
// the size of the wing's push, rear steering angles, shift times. tests/dynamics.js prints what comes out.
// A real model with a thin layer on top: the thumb's share of the lock, a little counter-steer, stability control, slides on request (play), more grip in town (help).
//
// The body frame's origin is the centre of mass, which sits car.aft = .2585 m behind the middle of the body.
// Placing the model: the model's ground plane sits at local y = -car.ride. Each entry of car.wheels has
//   x, z   wheel position in the body frame        cy  height at which to draw the wheel centre in the body frame (hub: where it is)
//   r      tyre radius      spin  roll angle       front  true if it steers (by car.steer)
//   y      cy + .05, kept for the older placement code
//   st     angle this wheel is turned to: the inner front one more than the outer one
// For sound: car.rpm, car.cog (1..8), car.load (0..1), car.boost (0..1), car.shift (counts shifts), car.hyb (-1..1, the electric motor pushing or charging).
// car.rear is the angle of the rear wheels, which steer a little too: against the front ones below 50 km/h, with them above 80.
// For sound and lights: car.accel (m/s², + is speeding up), car.braking, car.reversing, car.skid (0..1), car.hit (m/s).
// For sound, smoke and camera: car.gLat (g to the left, from the tyres), car.slipF and car.slipR (slip angle of the axle's worst wheel over the one with the best grip: 1 is the limit, a slide 1.5 to 3), car.wheelspin (0..1), car.play (0..1: a slide is on).
// The rear wheels have a speed of their own: car.over is how much faster than the road their tread runs (m/s). More drive than the tyres can pass on spins them up against
// the inertia of wheels and gears; traction control keeps that to about a tenth of the road speed, lets go in a slide that was asked for, and cuts in when the car
// pushes against something and does not move. Gas and brake together hold the front and spin the rear. Under ABS every wheel runs up to a tenth slower than the road (w.sv).
// For smoke and rubber on the road, each wheel: sv = how much faster its tread runs than the road (m/s), tx, tz = how fast its rubber slides over the road (m/s, world), work = the power lost in that (W), grass = it stands on grass.
// Signals (new, December 2026). Everything here is a number that is always there; counters only ever grow, so compare with the last one you saw.
//   car.wheels, order front left, front right, rear left, rear right:
//     load  N on the road          q     slip against the best slip, both ways together: 1 = the most the tyre can do, 1.5 to 4 = sliding
//     T     tread, degrees C       comp  travel of the strut, m, + = pressed in, 0 = standing still      vy  its speed, m/s
//     srf   what it stands on: 0 asphalt, 1 pavement, 2 grass, 3 concrete slab, 4 stone setts, 5 steel (rail, cover, plate), 6 a pothole
//     jolt  0..1, jumps up when the wheel strikes an edge (kerb, rail, cover, joint, rim of a pothole) and is gone after a tenth of a second
//   engine: rpm, load, boost, hyb as before; car.redline = 7500 (red line); car.clutch 0 open .. 1 closed; car.way +1 up, -1 down: the last shift;
//     car.kick 0..1, jumps up at a shift under power and fades within a quarter of a second; car.limit true on the limiter;
//     car.lag 0..1, how much boost is still missing while the foot is down; car.overrun 0..1, foot off at high revs; car.pop counts bangs in the exhaust on the overrun
//     car.launch 0..1, revs held against the brake at a stand
//     car.run 1 the engine runs, 0 it is out (standing for a while; before the first gas); counters cranks (the motor begins to spin it up), fires (it runs), stops; car.out seconds since it went out; car.cold 1..0 over the first half minute
//   control systems: car.abs, car.tc 0..1, how hard they work at this moment
//   for whoever watches: car.heave m/s², how the body is thrown up and down; car.tremor rad, the fine nod that the road gives a picture (lurch.js)
//   body: car.gLat (left), car.gLong (forward), in g, from the tyres; car.roll, car.pitch: how it stands on its springs, degrees (right side down is minus, nose up is plus)
//     car.surge 0..1: the push out of a slide; car.trail 0..1: braking into a bend
// Contacts (December 2026). Sources and the table of standard crashes: data/out_feel_crash.md, node tests/crash.js
//   car.knocks: ring of 8 records, used again and again; car.knock counts them (the newest is car.knocks[(car.knock - 1) % 8]). Written in the step of the touch, refreshed while it lasts:
//     t     seconds of car time (car.time)       x, y, z  place in the world, follows a scrape      nx, nz  unit normal, from the thing to the car
//     v     closing speed along the normal just before, m/s      dv  how much the car's speed changes by it, m/s, known at once     slide  speed along the surface, m/s
//     dur   how long it has lasted, s (0 = just now)     press  how hard the car leans on it now, m/s² (a scrape)       on  true while it lasts
//     what  'wall' 'glass' 'pole' 'tree' 'rail' 'car' 'van' 'truck' 'train' 'kerb' 'edge' (end of the map)      who  the car that was struck, or null     side  'front' 'rear' 'left' 'right'      id  one number per contact
//     A new knock against the same thing (the tail swings in after the nose) is a record of its own. A kerb is one for each wheel that climbs it; v is the speed at right angles to the edge
//   car.shove: [right, ahead, turn]: all changes of speed by blows so far (not by leaning on something), m/s and rad/s, in the car's frame. Only ever adds up: compare with what you saw last (lurch.js: camera, driver's head)
//   car.scrape 0..1: the body slides along something at this moment     car.jar 0..1: the drive is cut after a knock, back within half a second     car.tug: turn of the front wheels by a knock, rad
//   car.care 0..1, written by others: an emergency brake to save a person. It brakes and takes the gas away; below 1 m/s only the way the car was last going, so that the other way out is always free. Never drives, never steers
// Plain physics, off by default: car.real = 1 takes away every help that no real car has: more grip in town, tyres that let go or hold on request, a tail pushed round or held back by hand, a push out of slides,
//   counter-steer that aims for an angle, softer brakes in a bend. Stability control, traction control and ABS stay, as in the real one; the Drift button only switches the first two off. node tests/real.js
// Damage (src/damage.js): car.D = Damage.make('coupe') lets the car break; without it, and as long as it is whole, not one number here changes.
//   car.askew   rad, how far the driver holds the wheel off centre so that a bent car runs straight (it is in car.steer)     car.shake 0..1, how much bent and flat wheels shake the car now
//   car.misfires counts missed beats; car.dead: the engine has died, the electric motor alone brings the car home     car.wheels[i].sag   m, how much lower a wheel stands that has lost its air
//   world.shoved(who, dvx, dvz, dw): the push itself, step by step while the metal folds (m/s, and rad/s to the left): exactly what the player's car loses, by the masses. struck() then comes with a last argument true: it only tells, and moves nothing
//     on the record too: give  metres still to fold, both sides together     pulse  seconds until the stop is over     energy  J that go into metal, both sides
//   world.struck(who, dv, nx, nz, x, z): once for each new knock against a vehicle: it is pushed by dv m/s towards -nx, -nz (its own mass is reckoned in)
// Only the name Car leaves this file: the scripts of the page share one room for their names, and MAP, for one, is taken.
var Car = (() => {
// Scratch space for one step, so that 120 steps a second leave no garbage behind.
// How the force of a blow comes and goes: three swells, one over the other: bumper and crash boxes, the frame and what lies behind it, and the metal that springs back. Each is a haversine: [share, length], [share, begin, length], begin of the
// last, in parts of the whole time. The first line is fitted to frontal tests at 35 mph (docs/damage.md, "The blow"), the second to a car into a post, whose force comes later because only a narrow strip holds at first
const PULSE = [[.20, .38, .66, .22, .55, .68], [.10, .40, .76, .20, .64, .72]], swell = x => x <= 0 ? 0 : x >= 1 ? 1 : x - Math.sin(6.283185307 * x) / 6.283185307, spent = (S, x) => S[0] * swell(x / S[1]) + S[2] * swell((x - S[3]) / S[4]) + (1 - S[0] - S[2]) * swell((x - S[5]) / (1 - S[5])); // spent: which share of the push is over
// REACH: how far the two come together until they stand still, in parts of speed times time, for a bounce of 0, .1 .. .4: this is what ties the time of a blow to the way its metal gives
const REACH = PULSE.map(S => Array.from({ length: 5 }, (_, i) => { let a = 0; for (let k = 0; k < 80; k++) a += Math.max(0, 1 - (1 + i * .1) * spent(S, (k + .5) / 80)) / 80; return a; })), reach = (n, e) => { const q = Math.max(0, Math.min(3.999, e * 10)), i = q | 0, R = REACH[n]; return R[i] + (R[i + 1] - R[i]) * (q - i); };
const nears = g => g.vin * (1 - (1 + g.e) * spent(PULSE[g.form], g.t / g.T)); // how fast the two still come together, m/s; below 0 they part
const bounce = (v, car) => v * ((car ? .08 : .14) + .22 * Math.exp(-v / 3.5)), springs = v => Math.min(.08, .05 + .016 * v); // what comes back of the speed, m/s; how much of the way springs back, m
// What turns must be spun up too, and that takes push from the wheels: as if the car were heavier by SPUN[0] of its weight for the wheels, discs and shafts, and by SPUN[1] times the whole gear ratio squared for crank, clutches and motor
// (the form 1.04 + .0025 r2 of the textbooks, data/out_drive.md; ours lighter: 54 kg from four wheels of 1.3 and 2 kg m2, .11 kg m2 at the crank, both assumed)
const DROP = [.16, .12], BITE = 500; // a kickdown: seconds, and more for each gear it goes down; revs above idle at which the clutch bites in a car that rolls already. Both judged by rolling starts (data/out_drive.md)
const SPUN = [.033, .0005], COAST = 1.6;
const RECESS = [0, 0], TA = [0, 0, 0, 0], TB = [0, 0, 0, 0], MIR = [0, 0, 0, 0], HF = [0, 0, 0], RU = [0, 0, 0], RC = [0, 0, 0], RD = [0, 0, 0], RB = [0, 0, 0], RS = [0, 0, 0], BELLY = [-2.38, -.77, .57, 1.88], AFT = .2585, FULL = .08, ROOM = .03, FZ = -1.519, RZ = .931, WB = 2.45, ROLL = .359, AID = .18, LOOSE = .50, KICK = 5, LONG = 1.16, HIGH = .46, LEAN = .72, NOD = .62 /* the same for braking and speeding up: the arms of such an axle hold the nose up and the tail down. No figure is published, testers only say that it hardly nods */, TRACK = 1.606, DRAG = .528, DOWN = .95, AHEAD = .43, LOCK = .30, GRASS = .62, HOLD = [1, 5, .8], TURN = 5.5, THRIFT = 1, DAB = 8, KEEN = .03, PLOW = [.70, .22, 10.5, 5, .62], TAIL = [.30, .17], SUS = [41000, 66000, 2000, 3100, 3300, 5200, 16500, 6200], GEARS = [4.89, 3.17, 2.15, 1.56, 1.18, .94, .76, .61], FINAL = 3.02,
  TQ = [[600, 220], [1000, 285], [1500, 350], [2000, 570], [5500, 570], [6500, 525], [7500, 440], [7600, 0]], readoff = (T, n) => { let i = 1; while (i < T.length - 1 && T[i][0] < n) i++; const a = T[i - 1], b = T[i]; return a[1] + (b[1] - a[1]) * Math.max(0, Math.min(1, (n - a[0]) / (b[0] - a[0]))); }, torque = n => readoff(TQ, n),
  emotor = n => Math.min(150, 40000 * 9.549 / Math.max(n, 1)), BREATH = .52, /* what the engine gives without boost */ MAP = 1.65, UP = [[0, 1950], [.25, 2150], [.5, 3400], [.7, 4900], [.85, 6200], [.96, 7000], [1, 7300]], LOW = [[0, 1120], [.2, 1180], [.35, 1420], [.5, 1800], [.7, 2600], [.85, 3700], [1, 4700]], G = { dx: .5, dz: .5, dt: .008, fx: .5, fz: .5, R: .5, hx: .5, hz: .5, X: .5, Z: .5, ax: .5, az: .5, ar: .5, n: 0, best: [9.5, 9.5, 9.5, 9.5], late: [], nl: 0, C: [], who: null, what: 0 };
const WHAT = ['wall', 'glass', 'pole', 'tree', 'rail', 'car', 'van', 'truck', 'train', 'kerb', 'edge'], SIDE = ['front', 'rear', 'left', 'right'], VAN = /^(van|robovan|shuttle|cart)$/, TRUCK = /^(bus|coach|boxtruck|garbage|stepvan|foodtruck)$/, SMALL = /^(moped|cyclist|ebike|scooter|cargobike)/, MASS = [0, 0, 0, 0, 0, 1850, 2400, 9000, 0], RUB = [.34, .22, .55, .60, .30, .26, .26, .28, .28, .3, .1]; // mass of what is struck (0 = does not move); friction of paint and plastic on it (a pole or a trunk bites into the bumper)
// The tyre: Pacejka's curve, scaled so that its top lies at slip 1 and height 1. Beyond it the side force falls slowly: 6 % at twice, 14 % at four times the best angle.
const MC = 1.45, ME = -.2, MB = 1.747, curve = q => { const x = MB * q; return Math.sin(MC * Math.atan(x - ME * (x - Math.atan(x)))); };
const side = (p, q, r, t, u, w) => (r - p) * (w - q) - (t - q) * (u - p);
class Car {
  constructor(world) {
    this.w = world; this.g = 9.81; this.m = 1640; this.ride = .46; this.aft = AFT;
    this.I = [2250, 2400, 580];               // pitch, yaw, roll inertia
    this.wb = WB; this.R = ROLL;
    this.half = [.95, 2.28]; this.round = .42; // body outline seen from above, with rounded corners
    this.wheels = [[-.815, FZ], [.815, FZ], [-.791, RZ], [.791, RZ]].map(([x, z]) => ({ x, z, r: z < 0 ? .341 : .362, front: z < 0, cy: -.12, hub: -.12, y: -.07, vy: 0, spin: 0, on: false, slip: 0, a: 0, l: 0, n: 0, load: 0, st: 0, sag: 0, hold: 1, limp: 1, lag: 0, aim: 0, tilt: 0, out: 0, hole: 0, tx: 0, tz: 0, work: 0, grass: false, T: 70, cap: 0, geo: 0, Y: 0, X: 0, sv: 0, q: 0, comp: 0, srf: 0, jolt: 0, bumped: 0 }));
    // suspension and tyre numbers for one corner: stiffer at the back, where the engine is; more anti-roll at the front, so the nose runs wide first
    this.S = { mw: 42, kt: 240000, ct: 700, stop: 170000, travel: .080, droop: -.09 };
    for (const w of this.wheels) { const f = w.front, load = this.m * this.g / 2 * (f ? RZ : -FZ) / WB; w.k = SUS[f ? 0 : 1]; w.bump = SUS[f ? 2 : 3]; w.reb = SUS[f ? 4 : 5]; w.arb = SUS[f ? 6 : 7]; w.mu = f ? 1.235 : 1.207; w.n0 = f ? 4300 : 6000; w.best = f ? .112 : .104; w.len = f ? .32 : .36; w.rest = w.r - this.ride; w.pre = load / w.k; w.flat = load / this.S.kt; }
    this.real = 0; this.time = 0; this.man = this.ask = 0; this.pulled = false; this.vivid = this.vividly = 0; this.psm = 1; /* 0: stability control does not brake a nose that runs wide, for tests on the skidpad */ this.care = 0; this.knock = 0; this.knocks = Array.from({ length: 8 }, () => ({ t: 0, x: 0, y: 0, z: 0, nx: 0, nz: 1, v: 0, dv: 0, slide: 0, dur: 9, press: 0, give: 0, pulse: 0, energy: 0, on: false, what: 'wall', who: null, side: 'front', id: 0 })); this.bodies = Array.from({ length: 4 }, () => ({ who: null, t: -9, x: 0, z: 0, iW: 0, iI: 0, w: 0, dx: 0, dz: 0, dw: 0 })); this.shove = [0, 0, 0];
    this.D = null; this.mir = this.lip = this.daze = 0; this.sick = false; this.crab = this.askew = this.shake = this.tick = this.beats = this.misfires = 0; this.top = 99; this.vim = 1; this.dead = false; this.wind = 1; this.press_ = 1; this.how = { speed: 0, load: 0, hop: 0 }; this.C = { a: null, b: null, A: { x: 0, y: 0, z: 0, yaw: 0, vx: 0, vz: 0, w: 0, tint: null }, B: { x: 0, y: 0, z: 0, yaw: 0, vx: 0, vz: 0, w: 0, tint: null }, x: 0, z: 0, nx: 0, nz: 1, v: 0, energy: 0, sx: 0, sz: 0, what: '', lo: -9, hi: 9 };
    this.meet = Array.from({ length: 6 }, () => ({ on: false, who: null, what: 0, nx: 0, nz: 0, vin: .1, deep: .1, back: .1, phase: 0, turn: 0, seen: .1, age: .1, form: 0, reach: .1, max: .1, rx: .1, rz: .1, nw: .1, nu: .1, vx: .1, vz: .1, ran: .1, give: 0, trav: 0, T: 0, t: 0, e: 0, hold: 0, dep: 0, was: 0, way: 0, gone: 0, qx: 0, qz: 0, ax: 0, az: 0, hx: 0, hz: 0, held: false, hu: 0, hw: 0, au: 0, aw: 0, px: 0, pz: 0, b: null, sum: .1, rec: null })); // things the car is in touch with
    this.released = false; this.reset(0, 0, 0);
  }
  // The steering wheel seen from either camera. The 9:1 ratio is an animation choice. Kerb tugs and the optional rim vibration are immediate.
  handwheel(calm) { return (this.column + this.tug) * 9 + (calm ? 0 : this.rim); }
  reset(x, z, yaw) {
    this.column = 0;
    const s = Math.sin(yaw), c = Math.cos(yaw), h = (a, b) => this.gh(x + a * c + b * s, z - a * s + b * c); // lay the car on the ground under its wheels
    const fl = h(-.8, FZ), fr = h(.8, FZ), bl = h(-.8, RZ), br = h(.8, RZ), p = Math.atan2(fl + fr - bl - br, 2 * 2.45), r = Math.atan2(fr + br - fl - bl, 2 * 1.6);
    const cy = Math.cos(yaw / 2), sy = Math.sin(yaw / 2), cp = Math.cos(p / 2), sp = Math.sin(p / 2), cr = Math.cos(r / 2), sr = Math.sin(r / 2);
    this.q = [cy * sp * cr + sy * cp * sr, sy * cp * cr - cy * sp * sr, cy * cp * sr - sy * sp * cr, cy * cp * cr + sy * sp * sr];
    this.p = [x, ((fl + fr) * RZ - (bl + br) * FZ) / (2 * WB) + this.ride, z]; this.v = [0, 0, 0]; this.o = [0, 0, 0];
    this.steer = 0; this.rear = 0; this.sn = 0; this.th = 0; this.br = 0; this.brakeT = 30; this.gear = 1; this.coast = 0; this.hit = 0; this.flip = 0; this.skid = 0; this.accel = 0; this.braking = false; this.reversing = false; this.still = 0; this.plow = 0; this.smash = -9; this.rpm = 800; this.cog = 1; this.load = 0; this.boost = 0; this.hyb = 0; this.shift = 0; this.cut = 0; this.hold = 0; this.pull = 0; this.help = 0; this.tight = 0; this.play = 0; this.loose = 0; this.tap = 0; this.stamp = false; this.aim = .3; this.link = 0; this.angle = 0; this.gLat = 0; this.slipF = 0; this.slipR = 0; this.wheelspin = 0; this.over = 0; this.stall = 0; this.want = 0; this.beat = 0; this.redline = 7500; this.clutch = 1; this.way = 1; this.kick = 0; this.limit = false; this.lag = 0; this.overrun = 0; this.pop = this.pop || 0; this.pops = 0; this.launch = 0; this.drop = 0; this.old = 1; this.off_ = true; this.abs = 0; this.tc = 0; this.gLong = 0; this.held = 0; this.keen = 0; this.wish = 0; this.hard = 0; this.ice = 0; this.torque = 0; this.keep = 0; this.heat = 0; this.off = 1; if (this.run === undefined) { this.run = 0; this.cold = 1; this.cranks = this.fires = this.stops = 0; this.out = 99; } this.crank = this.flare = this.rest = this.went = this.quick = this.lit = 0; this.rpm = this.run ? 780 : 0; this.roll = 0; this.pitch = 0; this.slid = 0; this.swing = 0; this.scrab = 0; this.surge = 0; this.most = 0; this.flick = 0; this.mild = false; this.sideT = 0; this.sideS = 0; this.trail = 0; this.deep = 0; this.scrape = 0; this.jar = this.daze = 0; this.tug = 0; this.tugV = 0; this.blow = 0; this.against = 0; this.bump = -9; this.pent = 0; this.slim = 0; this.going = 1; this.heave = this.tremor = this.shook = this.edge = this.rock = this.grab = this.flow = this.nigh = this.rim = this.rimV = 0; this.soon = false; for (const g of this.meet) { g.on = false; g.rec = null; } for (const k of this.knocks) k.on = false;
    for (const w of this.wheels) { w.T = 70; w.loss = w.poor = w.wet = 0; w.geo = w.X = w.Y = w.cap = 0; w.hub = w.rest; w.cy = w.hub - .003; w.y = w.hub + .05; w.vy = w.a = w.l = w.st = 0; w.slip = w.work = w.tx = w.tz = w.sv = w.q = w.comp = w.jolt = 0; } this.save();
  }
  save() { const { p, q, pp, pq } = this; for (const w of this.wheels) { w.spin0 = w.spin; w.cy0 = w.cy; } if (!pp) { this.pp = p.slice(); this.pq = q.slice(); return; } pp[0] = p[0]; pp[1] = p[1]; pp[2] = p[2]; pq[0] = q[0]; pq[1] = q[1]; pq[2] = q[2]; pq[3] = q[3]; }
  rot(v) { const [x, y, z, w] = this.q, [a, b, c] = v, tx = 2 * (y * c - z * b), ty = 2 * (z * a - x * c), tz = 2 * (x * b - y * a); return [a + w * tx + y * tz - z * ty, b + w * ty + z * tx - x * tz, c + w * tz + x * ty - y * tx]; }
  turn(a, b, c, O) { const q = this.q, x = q[0], y = q[1], z = q[2], w = q[3], tx = 2 * (y * c - z * b), ty = 2 * (z * a - x * c), tz = 2 * (x * b - y * a); O[0] = a + w * tx + y * tz - z * ty; O[1] = b + w * ty + z * tx - x * tz; O[2] = c + w * tz + x * ty - y * tx; return O; } // rot, written into O
  head(O) { return this.turn(0, 0, -1, O); }
  get fwd() { return this.rot([0, 0, -1]); }
  get speed() { const f = this.head(RS); return this.v[0] * f[0] + this.v[1] * f[1] + this.v[2] * f[2]; }
  get yaw() { const f = this.head(RS); return Math.atan2(-f[0], -f[2]); }
  // ground height, blended over half a metre so that a kerb is a short steep ramp, which is how a tyre rolls over one
  gh(x, z) { const a = Math.floor(x * 2) / 2, b = Math.floor(z * 2) / 2, u = (x - a) * 2, t = (z - b) * 2, G = this.w.ground; return (G(a, b) * (1 - u) + G(a + .5, b) * u) * (1 - t) + (G(a, b + .5) * (1 - u) + G(a + .5, b + .5) * u) * t; }
  imp(jx, jy, jz, rx, ry, rz) { // impulse j at offset r from the centre of mass
    this.v[0] += jx / this.m; this.v[1] += jy / this.m; this.v[2] += jz / this.m; this.spinBy(ry * jz - rz * jy, rz * jx - rx * jz, rx * jy - ry * jx);
  }
  spinBy(a, b, c) { // angular impulse: into the body frame, divide by inertia, back out
    const Q = this.q, x = Q[0], y = Q[1], z = Q[2], w = Q[3]; let tx = 2 * (z * b - y * c), ty = 2 * (x * c - z * a), tz = 2 * (y * a - x * b);
    const u = (a + w * tx - y * tz + z * ty) / this.I[0], v = (b + w * ty - z * tx + x * tz) / this.I[1], n = (c + w * tz - x * ty + y * tx) / this.I[2];
    tx = 2 * (y * n - z * v); ty = 2 * (z * u - x * n); tz = 2 * (x * v - y * u); this.o[0] += u + w * tx + y * tz - z * ty; this.o[1] += v + w * ty + z * tx - x * tz; this.o[2] += n + w * tz + x * ty - y * tx;
  }

  step(inp, dt) {
    const mock = this.real ? 0 : 1; /* see car.real above */ const { v, o, m, S } = this, up = this.turn(0, 1, 0, RU), f = this.head(HF), sp = this.speed, as = Math.abs(sp), v0 = sp, vy0 = v[1]; this.time += dt; if (this.D) this.ail(as, dt); if (this.vivid > 0) this.vivid = Math.max(0, this.vivid - dt); this.vividly += ((this.vivid > 0 ? 1 : 0) - this.vividly) * Math.min(1, dt * 5); if (this.vividly < .002) this.vividly = 0;
    // Stability control, the other half: the wheel is turned well past what the front tyres can follow and the car runs wide. As in the real one the engine is throttled and the brakes come on by themselves, most on the
    // inner rear wheel, which pulls the nose in; no grip is added, so whoever comes far too fast still runs wide. It only helps a nose that runs wide: once the tail comes round it lets go. The Drift button, a slide that was asked for and the handbrake switch it off. PLOW: from which share of the lock, over how much of it, from which speed (m/s), over how much, how hard
    { const d = !this.psm || inp.drift || inp.hand || this.gear < 0 ? 0 : 1, a = d * Math.max(0, Math.min(1, (Math.abs(this.sn) - PLOW[0]) / PLOW[1])) * Math.max(0, Math.min(1, (sp - PLOW[2]) / PLOW[3])) * Math.max(0, 1 - 1.6 * this.play) * Math.max(0, Math.min(1, (.24 - this.slid * Math.sign(this.sn)) / .16)); this.plow += (a - this.plow) * Math.min(1, dt * (a > this.plow ? 6 : 3)); if (this.plow < .002) this.plow = 0; }
    this.pedals(inp, sp, as, dt);
    // steering: the thumb asks for a share of the tightest line the tyres can hold at this speed, so the same movement
    // gives a similar feel at any speed. A little counter-steer is added when the tail steps out.
    const slide = (as > 3 ? Math.atan2(v[0] * -f[2] + v[2] * f[0] + o[1] * RZ, as) : 0) + this.crab; // slip of the rear axle, + to the right
    this.tight += ((inp.round || 0) * Math.max(0, Math.min(1, (10 - as) / 4)) - this.tight) * Math.min(1, dt * 5); const lock = Car.lock(sp) + .06 * mock * this.tight; // turning round in a street (touch.js): both axles turn a little further than the real car's, so that it fits between the kerbs
    const PEAK = this.wheels[0].best, want = Math.max(-1, Math.min(1, inp.steer || 0)), ds = want - this.sn, rate = (Math.abs(want) < Math.abs(this.sn) || want * this.sn < 0 ? 16 : 14) * dt;
    { const d = Math.max(-rate, Math.min(rate, ds * Math.min(1, dt * 45))); this.sn += d; this.keen += (d / dt - this.keen) * Math.min(1, dt * 22); } // keen: a light nose. The front wheels run a little ahead of the thumb while it moves, so the car turns in at once
    // In grip the front tyres are never turned past the angle where they hold best, against the way they really move: more would only push the nose wide.
    // In a slide the wheels follow the road by themselves, as the castor of a real front axle makes them do once the hands let the rim run; the thumb only says how hard they then pull.
    // In a slide that was asked for they pull just as much as keeps the tail where the thumb wants it (aim, below), quicker than a hand but no quicker than a good one (TURN).
    let st = (this.sn + KEEN * mock * this.keen * (this.keen * this.sn < 0 ? .3 : 1) * Math.max(0, Math.min(1, (as - 6) / 8))) * lock; const ds_ = (slide - this.slid) / dt; this.slid = slide; this.swing += (ds_ - this.swing) * Math.min(1, dt * 30);
    if (sp > 2.5) { const go = Math.atan2(v[0] * f[2] - v[2] * f[0] - o[1] * FZ, as), most = PEAK * 1.08 + Math.max(0, 5 - sp) * .2; st = Math.max(Math.min(go, 0) - most, Math.min(Math.max(go, 0) + most, st));
      const k0 = Math.max(0, Math.min(1, (Math.abs(slide) - .075) / .13)) * Math.min(1, (sp - 2.5) / 3), k = k0 * k0 * (3 - 2 * k0), side_ = Math.sign(this.sn || slide), mine = Math.max(-1.05, Math.min(1.05, HOLD[0] + HOLD[2] * (Math.max(-1.4, Math.min(1.8, HOLD[1] * (this.aim - slide * side_))) - this.swing * side_))) * side_, pull = this.sn + (mine - this.sn) * mock * Math.min(1, this.play * 1.4); st += (go + PEAK * pull - st) * k; }
    st = Math.max(-.60, Math.min(.60, st + this.tug)); { const m = TURN * dt; st = this.steer + Math.max(-m, Math.min(m, st + this.askew - this.steer)); }
    this.steer = st; const tn = Math.tan(this.steer); // the inner front wheel turns further than the outer one, as each rolls on its own circle
    for (const w of this.wheels) w.st = w.front ? Math.atan2(tn, 1 + w.x * tn / WB) : 0;
    { const k = Math.max(0, Math.min(1, (as - 13.9) / 8.3)), goal = Math.max(-.049, Math.min(.026, this.sn * lock * (-.09 + .25 * k))) - .06 * mock * this.sn * this.tight; this.rear += (goal - this.rear) * Math.min(1, dt * 12); }

    this.help += ((inp.grip || 0) - this.help) * Math.min(1, dt * 8); const help = 1 + AID * mock * this.help * Math.max(0, Math.min(1, (20 - as) / 6)); // a helping hand in town: a little more grip while the car eases itself round a corner (touch.js), none at speed or on full gas
    // A slide to play with. Full gas with the thumb well over, or a tap on the brake in a turn, loosens the rear tyres until the tail is out by an angle that the thumb sets; then they hold again.
    // Gas and thumb keep it there, steering back or lifting ends it. The front wheels follow the way the car really moves (above), so it catches itself.
    { const hold = Math.abs(this.sn), over = Math.max(0, Math.min(1, (hold - .42) / .28)), gas = inp.gas || 0, drift = inp.drift || 0, stamp = (inp.brake || 0) > .3, out = slide * Math.sign(this.sn); if (stamp && !this.stamp && hold > .4 && sp > 6) this.tap = .5; this.stamp = stamp; this.tap -= dt;
      // a flick: the thumb thrown right over from one side to the other within half a second. The car swings back like a pendulum and the tail steps out, on the gas or off it
      this.sideT -= dt; this.flick -= dt; if (hold > .7) { const e = Math.sign(this.sn); if (e !== this.sideS) { if (this.sideT > 0 && sp > 11) { this.flick = .55; this.mild = gas < .9; } this.sideS = e; } this.sideT = .45; } if (gas > .9 || this.play < .1 && this.flick < 0) this.mild = false; // off the gas it is a wag of the tail that ends by itself
      // braking into a bend: the nose is pressed down and bites, the tail goes light and comes round a little, just enough to point the car at the way out
      { const e = (inp.brake || 0) > .05 ? mock * Math.min(1, inp.brake * 2.4) * Math.max(0, Math.min(1, (hold - .3) / .4)) * Math.max(0, Math.min(1, (sp - 6) / 5)) * Math.max(.3, Math.min(1, 1.55 - sp / 36)) : 0; this.trail += (e - this.trail) * Math.min(1, dt * (e > this.trail ? 6 : 3)); }
      // out of a slide on the gas: grip comes back all at once, and what the battery had left goes into the push. The deeper the slide was, the longer it lasts
      if (this.play > .4) this.most = Math.max(this.most, Math.min(1, Math.abs(slide) / .4)); else if (this.play < .3 && this.most > .3 && Math.abs(slide) < .2) { if (gas > .5) this.surge = this.most * mock; this.most = 0; } this.surge *= 1 - Math.min(1, dt * (gas > .5 ? 1.1 : 6));
      if (this.play > .3 && Math.abs(slide) > .14 && gas > .5) this.link = 1.1; else this.link -= dt; // for a moment after a slide the thumb can throw the car straight into the next one, to the other side
      const ask = !mock ? (sp > 2 && !inp.hand ? drift : 0) : sp > (drift ? 2 : 3.5) && !inp.hand ? Math.max(drift * Math.max(0, Math.min(1, (hold - .06) / .14)), this.link > 0 && gas > .5 && !stamp ? Math.max(0, Math.min(1, (hold - .2) / .2)) * .9 : 0, gas > .97 ? over * (this.psm ? Math.max(0, Math.min(1, (15.5 - sp) / 3 + 1.4 * this.play)) : 1) : 0, this.tap > 0 && hold > .3 ? .35 : 0, this.flick > 0 && hold > .5 && !stamp ? .8 : 0, this.play > .3 && out > .1 && gas > .1 && !(this.mild && this.flick < 0) && !stamp && hold > .25 ? .8 : 0) : 0; this.play += (ask - this.play) * Math.min(1, dt * (ask > this.play ? 7 + 6 * drift : 5.6));
      this.deep = (this.deep || 0) + (drift - (this.deep || 0)) * Math.min(1, dt * 4); this.aim = (.17 + .265 * hold + this.deep * (.05 + .135 * hold)) * (this.mild ? .5 : 1) * Math.min(1, 18 / Math.max(as, 1)); /* the Drift button goes deeper */ this.loose = mock * this.play * LOOSE * Math.max(0, Math.min(1, (1 - out / this.aim) * 2.5)) + this.trail * (1 - this.play) * TAIL[0] * Math.max(0, Math.min(1, (1 - out / (TAIL[1] * hold + .001)) * 2.5)); const far = this.play * Math.max(0, out - this.aim); o[1] *= 1 - mock * Math.min(.5, far * 14 * dt); if (mock && this.deep > .05 && this.play > .1 && as > 2.5) o[1] += Math.sign(this.sn) * Math.min(KICK, Math.max(0, this.aim - out) * 26) * this.deep * this.play * Math.min(1, as / 7) * dt; /* a kick of the clutch: the Drift button brings the tail round at once, in town too */ }
    // Stability control, as every new car has it: a tail that comes round unasked is caught by the brake of the outer front wheel. A slide that was asked for (play) is left alone.
    const esc = sp > 4 && !inp.hand ? Math.min(7000, Math.max(0, Math.abs(slide) - .125 - .07 * this.trail) * 70000) * Math.max(0, 1 - 1.6 * this.play) * (1 - this.daze) : 0; this.esc = esc; const soft = 1 - .9 * Math.max(0, Math.min(1, (Math.abs(slide) - .125 - .07 * this.trail) / .12)) * (sp > 4 && !inp.hand ? 1 : 0); // and the rear brakes let go, for a tyre that brakes cannot hold the side
    let on = 0, skid = 0, sideF = 0, qF = 0, qR = 0, much = 0, sideX = 0, lock_ = 0; const J = this.J || (this.J = []); J.length = 0;
    // what the links of the suspension carry past the springs: it does not lean the body, but it loads the tyres all the same
    const W = this.wheels; { const h = HIGH * (1 - LEAN), x = (W[0].X + W[1].X + W[2].X + W[3].X) * HIGH * (1 - NOD) / (2 * WB), f = (W[0].Y + W[1].Y) * h / TRACK, r = (W[2].Y + W[3].Y) * h / TRACK, k = Math.min(1, dt * 60); for (let i = 0; i < 4; i++) { const w = W[i]; w.geo += ((w.front ? -x : x) + (w.x > 0 ? 1 : -1) * (w.front ? f : r) - w.geo) * k; } }
    // Split-grip ABS. Compare the previous step on both sides before either wheel gets a new contact.
    // Limit pressure on the grippier side, especially at the rear. Never add force to the slippery side.
    // The rear axle heeds steel, paint and slabs as well as water, on a dry road too: it is what keeps the car straight (data/out_splitbrake.md).
    // A road map already includes the water film. Keep the uniform weather model only for worlds without it.
    const patches = typeof this.w.wet === 'function', wet_ = patches || mock || this.care > 0 ? 0 : Math.max(0, Math.min(1, this.w.wet ?? (typeof Weather !== 'undefined' ? (Weather.wet || (Weather.name === 'fog' ? .22 : 0)) : 0)));
    const balance = this.br > .05 && sp > 2 && !this.care && !inp.hand;
    const splitF = balance ? W[1].loss - W[0].loss : 0, splitR = balance ? W[3].poor - W[2].poor : 0;
    const roll0 = (W[0].hub - W[1].hub) * W[0].arb * 2, roll1 = (W[2].hub - W[3].hub) * W[2].arb * 2;
    for (let i = 0; i < 4; i++) {
      const w = W[i], c = this.turn(w.x, w.hub, w.z, RC), px = this.p[0] + c[0], py = this.p[1] + c[1], pz = this.p[2] + c[2];
      const e = .2, h = this.gh(px, pz), nx0 = (this.gh(px - e, pz) - this.gh(px + e, pz)) / (2 * e), nz0 = (this.gh(px, pz - e) - this.gh(px, pz + e)) / (2 * e), nl = 1 / Math.hypot(nx0, 1, nz0), nx = nx0 * nl, ny = nl, nz = nz0 * nl;
      const road = this.w.road, bump = road ? (road.p[0] = px, road.p[1] = pz, road.p[2] = Math.max(.1, as * dt), road.feel(), road.y[0]) : 0, on_ = road ? road.on : 0, paint_ = road ? road.paint || 0 : 0, run = w.out ? bump + w.out * Math.sin(w.spin) * Math.min(1, as) : bump, pen = w.r - w.sag + w.flat - (py - h - run) * ny, un = Math.max(.2, up[0] * nx + up[1] * ny + up[2] * nz), good = up[1] > .3;
      // velocity of the body at the wheel, then the wheel's own travel along the strut, solved implicitly so it cannot ring
      const bx = v[0] + o[1] * c[2] - o[2] * c[1], by = v[1] + o[2] * c[0] - o[0] * c[2], bz = v[2] + o[0] * c[1] - o[1] * c[0], bu = bx * up[0] + by * up[1] + bz * up[2], bn = bx * nx + by * ny + bz * nz;
      const x = w.hub - w.rest, sq = Math.max(0, x + w.pre), over = Math.max(0, x - S.travel), ks = w.k + (over > 0 ? S.stop : 0), fs = w.k * sq + S.stop * over + (w.x < 0 ? 1 : -1) * (w.front ? roll0 : roll1) + (pen > 0 ? w.geo : 0), u0 = w.vy, cs = u0 > 0 ? w.bump : w.reb, hit = pen > 0 && good, kt = hit ? S.kt : 0, ct = hit ? S.ct : 0;
      const A = S.mw + dt * (cs + ct * un * un) + dt * dt * (ks + kt * un * un), B = S.mw * (u0 + bu) + dt * (-fs + cs * bu + ks * dt * bu + (hit ? un * (kt * (pen - dt * bn + dt * un * bu) - ct * (bn - un * bu)) : 0));
      let wu = B / A, u = Math.max(-6, Math.min(6, wu - bu)), cy = w.hub + u * dt; const lo = w.rest + S.droop, hi = w.rest + S.travel + .05; if (cy < lo) { cy = lo; u = 0; } if (cy > hi) { cy = hi; u = 0; }
      const N = hit ? Math.max(0, Math.min(24000, kt * (pen - dt * (bn + un * u)) - ct * (bn + un * u))) : 0, F = Math.max(-500, Math.min(26000, fs + (cs + ks * dt) * u));
      w.vy = u; w.hub = cy; w.comp = cy - w.rest; w.cy = cy - run - w.flat + (hit ? N / S.kt - .002 - .004 * Math.min(1, N / 9000) : 0); /* where it is drawn: always on the road and 2 to 6 mm in it by its load, for the flat foot that a round model does not have */ w.y = w.cy + .05; w.load = N; w.on = N > 0; J.push(F * up[0] * dt, F * up[1] * dt, F * up[2] * dt, c[0], c[1], c[2]);
      w.jolt *= 1 - Math.min(1, dt * 14); if (on_ === 6) { w.srf = 6; w.hole = Math.max(w.hole, -bump); } else if (w.hole) { if (this.D && w.hole > .03) this.D.kerb(i, as * Math.min(1, w.hole / .15) * .6); w.hole = 0; } /* known even while the wheel hangs in the air over it */ if (!w.on) { w.loss = w.poor = w.wet = 0; w.q = 0; w.a *= .9; w.l = 0; w.slip = w.work = w.tx = w.tz = w.sv = 0; w.spin += (sp + (inp.gas ? 6 : 0)) / w.r * dt; continue; }
      on++;
      // contact patch, with the wheel's heading laid on the ground
      const rx = c[0] - nx * w.r, ry = c[1] - ny * w.r, rz = c[2] - nz * w.r, st = (w.front ? w.st : this.rear) + w.aim, d = this.turn(-Math.sin(st), 0, -Math.cos(st), RD), dn = d[0] * nx + d[1] * ny + d[2] * nz; let fx = d[0] - nx * dn, fy = d[1] - ny * dn, fz = d[2] - nz * dn; const fl = 1 / Math.hypot(fx, fy, fz); fx *= fl; fy *= fl; fz *= fl;
      const sx = ny * fz - nz * fy, sy = nz * fx - nx * fz, sz = nx * fy - ny * fx; // to the left of the wheel
      const wx = v[0] + o[1] * rz - o[2] * ry, wy = v[1] + o[2] * rx - o[0] * rz, wz = v[2] + o[0] * ry - o[1] * rx, vf = wx * fx + wy * fy + wz * fz, vs = wx * sx + wy * sy + wz * sz, avf = Math.abs(vf);
      const srf = this.w.surf ? this.w.surf(px, pz) : 0, lies = srf || !road ? srf : on_, was = w.srf; if (lies !== was) { w.srf = lies; const up = lies === 1 || lies === 2; if ((was === 1 || was === 2) !== up) { w.jolt = Math.max(w.jolt, Math.min(1, avf / 11)); this.kerb(w, up, px, h, pz, nx0, nz0, wx, wz, rx, ry, rz); } } { const d = Math.abs(bump - w.bumped); w.bumped = bump; if (d > .0018) w.jolt = Math.max(w.jolt, Math.min(1, d * 110) * Math.min(1, .25 + avf / 16)); }
      // The tread has less time to displace water at speed. The player's safety stop keeps its full dry braking margin.
      // Fit full-film asphalt to a measured wet 80–5 km/h stop. Material penalties are estimates (data/out_rain.md).
      w.wet = patches && !srf ? this.w.wet(px, pz) : 0;
      const film = this.care > 0 ? 0 : w.wet, thin = lies === 5 ? .37 : lies === 4 ? .29 : .25, loss = film ? thin + .22 * Math.min(1, avf / 24) : 0;
      w.loss = loss * film;
      // A thin film makes the rubber slide sooner but no softer: the limit comes at a smaller angle. Only what grows with speed, water wedged under the tread, costs stiffness too (data/out_wet_grip.md).
      const early = film ? 1 - thin * film : srf === 2 ? 1 : 1 - .18 * wet_;
      const over_ = N / w.n0 - 1, sf_ = mock ? (lies === 5 ? .80 : lies === 4 ? .94 : 1) : (lies === 5 ? .62 * (1 - .32 * wet_) : lies === 6 ? .82 : lies === 4 ? .90 * (1 - .18 * wet_) : lies === 3 ? .95 : 1) * (1 - .18 * wet_) * (paint_ && lies !== 5 ? .82 * (1 - .22 * wet_) : 1), M = N * (1 - w.loss) * (srf === 2 ? GRASS : sf_ * w.mu * (1 - .11 * over_) * (1 - 1.2e-5 * (w.T - 80) * (w.T - 80)) * (mock || this.care ? 1 : 1 - .0035 * Math.max(0, w.T - 105))) * (inp.hand && !w.front ? .55 : 1) * help * (1 + mock * .10 * this.deep * this.play) * (w.front ? 1 : 1 - this.loose) * w.hold;
      w.poor = w.loss + (1 - w.loss) * (1 - sf_); // share of dry asphalt's grip that is missing here; without steel or paint exactly the loss to water
      // sideways: slip builds up over a third of a metre of rolling, so a standing tyre acts as a spring and does not creep
      const len = w.len, lim = avf < 2 ? .30 : 1.3; w.a = (w.a + dt * vs / len) / (1 + dt * avf / len); w.a = Math.max(-lim, Math.min(lim, w.a));
      const sl = Math.abs(w.a), q = sl / (w.best * early * (1 + .20 * over_) * w.limp), grip = curve(q); let Y = -Math.sign(w.a) * grip * M - vs * 12500 * Math.max(0, 1 - avf / 5) + w.tilt * N;
      if (!mock && !w.front && this.play > 0 && this.over > 0 && q > 0) { const k = this.play * this.over / Math.max(avf, 3) / .10, c = Math.sqrt(q * q + k * k); Y *= curve(c) * q / (c * grip); } // both slips together, each over its best (.10 along the tyre, E): a wheel that spins has little left for the side
      // along the wheel: motor force, then brakes as dry friction that can hold a slope
      let X = 0; if (!w.front) { const o_ = W[5 - i].cap, h = Math.abs(this.motor) * .5, s_ = Math.sign(this.motor); X = s_ * (o_ < h ? h + Math.min(h - o_, h * 2 * LOCK) : h); } { const t = LONG * Math.sqrt(Math.max(M * M * .92 - Y * Y, M * M * ((this.sick ? .35 : .05) + (mock ? .30 * this.play * (1 - THRIFT * this.deep * Math.abs(this.sn)) : .85 * this.play)))); if (!w.front && X > t) much = Math.max(much, Math.min(1, (X - t) / (M * .4))); w.cap = t; if (!inp.hand) X = Math.max(-t, Math.min(t, X)); } // traction control: the tyres hold the line first
      const hold = this.brakeF * (w.front ? .305 : .195 * soft) + (this.plow && w.x * this.sn < 0 ? this.plow * (w.front ? 700 : 2600) * soft : 0) + (w.front ? (esc && w.x * slide > 0 ? esc : 0) : this.dragF * .5 * soft) + (inp.hand && !w.front ? 9000 : 0) + (mock ? 45 : N * .0105 * (1 + avf * avf / 2025)) + (srf === 2 ? 230 : 0) + w.lag * N, kl = 110000, cl = 5200;
      w.l += vf * dt; let G = -(kl * w.l + cl * vf); if (Math.abs(G) > hold) { G = Math.sign(G) * hold; w.l = -(G + cl * vf) / kl; const cap = hold / kl; w.l = Math.max(-cap, Math.min(cap, w.l)); } X += G;
      const diff = (i & 1 ? -1 : 1) * (w.front ? splitF : splitR);
      const cap = diff > 0 ? 1 - (w.front ? .60 : .90) * Math.min(.59, diff / (1 - (w.front ? w.loss : w.poor))) : 1;
      const kx = X > 0 && !w.front ? LONG : 1, tc = M * (X < 0 ? .955 * cap : .97) * kx; /* the ABS finds nine tenths of what is there */ X = Math.max(-tc, Math.min(tc, X)); const t = Math.hypot(X / kx, Y); if (t > M) { X *= M / t; Y *= M / t; } w.X = X; w.Y = Y; w.q = Math.max(q, Math.abs(X) / (tc || 1) * .97); sideX += X; if (Math.abs(G) > .9 * M && as > 1.2) lock_++;
      { const k = Math.max(0, Math.min(1, (q - .72) / 1.5)); w.slip = k * (2 - k) * Math.min(1, Math.hypot(vf, vs) / 4); } if (Math.abs(G) > .9 * M && as > 6) w.slip = Math.max(w.slip, .35); skid = Math.max(skid, w.slip); sideF += Y; { const k = q * Math.min(1, avf / 3); if (w.front) qF = Math.max(qF, k); else qR = Math.max(qR, k); } { const bite = Math.abs(G) > .9 * M && as > 1.2; w.sv = inp.hand && !w.front && bite ? -vf : bite ? -vf * (.055 + .035 * Math.sin(this.beat + i * 1.7)) : w.front ? 0 : this.over * Math.max(.6, Math.min(1.5, 1 + .55 * (W[5 - i].load - N) / (W[5 - i].load + N + 1))); // the wheel with less weight on it spins faster, as far as the limited slip lets it; locked by the handbrake; ABS lets go and bites again some ten times a second
        const k = Math.max(0, Math.min(1, Math.max((q - .95) / .7, (Math.abs(w.sv) - 1.5) / 3))), F = this.held > .05 && !w.front ? M * .85 : Math.min(M, Math.hypot(X, Y)); w.tx = -w.sv * fx + vs * sx * k; w.tz = -w.sv * fz + vs * sz * k; w.work = F * Math.hypot(w.sv, vs * k); w.grass = srf === 2; // a tyre that spins has no side left to hold with: it slides both ways at once
        w.T += dt * ((w.work * .30 + Math.abs(vf) * N * .004) / 900 - (.0055 + .0011 * avf) * (w.T - 30)); if (w.T > 170) w.T = 170; w.spin += (vf + w.sv) / (w.r - w.sag) * dt; }
      // the part of the ground force that the strut does not carry, and the tyre forces, act on the body. The suspension's
        const X_ = X * dt, Y_ = Y * dt; J.push(X_ * fx + Y_ * sx + (nx * N - up[0] * N * un) * dt, X_ * fy + Y_ * sy + (ny * N - up[1] * N * un) * dt, X_ * fz + Y_ * sz + (nz * N - up[2] * N * un) * dt, rx, ry, rz);
    }
    v[1] -= this.g * dt; // gravity joins in here with the other forces, so that a parked car on a slope stays put
    for (let i = 0; i < J.length; i += 6) this.imp(J[i], J[i + 1], J[i + 2], J[i + 3], J[i + 4], J[i + 5]);
    const k18 = Math.min(1, dt * 18); { const k = k18; this.gLong += (sideX / m / this.g - this.gLong) * k; this.abs += (lock_ / 4 - this.abs) * k; this.tc += (much * (1 - this.play) - this.tc) * k; this.gLat += (sideF / m / this.g - this.gLat) * k; this.slipF += (qF - this.slipF) * k; this.slipR += (qR - this.slipR) * k; }
    { // the rear axle's own speed
      const gas = inp.gas || 0, brake = inp.brake || 0; this.beat = (this.beat + dt * 70) % 6.2831853; this.held = gas > .5 && brake > .5 && as < 1.5 && this.gear > 0 ? Math.min(1, (this.held || 0) + dt * 4) : Math.max(0, (this.held || 0) - dt * 8);
      this.stall = this.motor > 0 && gas > .3 && brake < .5 && as < .6 ? this.stall + dt : as > 1.5 || gas < .1 ? 0 : this.stall; const free = this.play * this.th, goal = this.held > .05 ? 12 * this.held * this.th : this.motor > 0 ? much * ((1 - this.play) * (1 + .07 * as + 5 * this.scrab) + free * (3.6 + .28 * as)) * Math.max(0, Math.min(1, 1.7 - this.stall * 2.5)) * (1 - this.against) * (1 - this.jar) : 0;
      this.over += Math.max(-70 * dt, Math.min(34 * dt, goal - this.over)); this.wheelspin += (Math.min(1, Math.max(0, this.over - 1.2) / 7) - this.wheelspin) * k18; }
    this.angle = sp > 3 ? Math.atan2(v[0] * -f[2] + v[2] * f[0], sp) * 57.3 : 0; // how far the car points away from the way it goes, degrees
    { const k = Math.min(1, dt * 40), a = Math.atan((W[1].comp + W[3].comp - W[0].comp - W[2].comp) / (2 * TRACK)) * -57.3, b = Math.atan((W[2].comp + W[3].comp - W[0].comp - W[1].comp) / (2 * WB)) * 57.3; this.roll += (a - this.roll) * k; this.pitch += (b - this.pitch) * k; } // how the body stands on its springs: degrees, right side down is minus, nose up is plus
    this.on = on; this.skid += (skid - this.skid) * Math.min(1, dt * 18);
    { // air: drag, and a wing and a splitter that press the axles down. All three grow with the square of the speed
      const a = Math.hypot(v[0], v[1], v[2]), k = DRAG * this.wind * a * dt, d = -DOWN * this.press_ * sp * as * dt * (up[1] > .3 ? 1 : 0), F = sp > 0 ? AHEAD : .5, A = this.turn(0, .10, FZ, RC), ax = A[0], ay = A[1], az = A[2], B = this.turn(0, .10, RZ, RD); const e = Math.abs(d); this.imp(-v[0] * k, 0, -v[2] * k, 0, .10, 0); this.imp(-up[0] * e * F, -up[1] * e * F, -up[2] * e * F, ax, ay, az); this.imp(-up[0] * e * (1 - F), -up[1] * e * (1 - F), -up[2] * e * (1 - F), B[0], B[1], B[2]); }
    const yd = on > 1 ? 1 - (.12 + .8 * Math.max(0, 1 - as / 6) + (1 - .7 * this.daze) * mock * (1.1 * Math.min(1, Math.abs(slide) * 3)) + (1 - .7 * this.daze) * mock * 6 * Math.max(0, 1 - 1.5 * this.play) * Math.max(0, Math.min(1, (Math.abs(slide) - .13 - .07 * this.trail) * 6))) * dt : 1 - .2 * dt; o[1] *= yd; o[0] *= 1 - .35 * dt; o[2] *= 1 - .35 * dt;
    const om = Math.hypot(o[0], o[1], o[2]); if (om > 7) for (let i = 0; i < 3; i++) o[i] *= 7 / om;
    const ox = this.p[0], oz = this.p[2]; for (let i = 0; i < 3; i++) this.p[i] += v[i] * dt;
    { const Q = this.q, x = Q[0], y = Q[1], z = Q[2], w = Q[3], h = dt / 2, a = x + h * (o[0] * w + o[1] * z - o[2] * y), b = y + h * (o[1] * w + o[2] * x - o[0] * z), c = z + h * (o[2] * w + o[0] * y - o[1] * x), d = w - h * (o[0] * x + o[1] * y + o[2] * z), l = 1 / Math.hypot(a, b, c, d); this.q[0] = a * l; this.q[1] = b * l; this.q[2] = c * l; this.q[3] = d * l; }
    this.belly(dt); if (this.D && as > .9 && this.time > this.lip) this.chin(); this.flip = up[1] < .35 ? this.flip + dt : 0;
    this.walls(ox, oz, dt);
    { // what the road does to whoever watches: heave, m/s2 up, without the buzz; tremor, rad: what the front wheels run over, and an edge as one short nod
      const W = this.wheels, hit = Math.max(W[0].jolt, W[1].jolt), rough = on > 1 ? Math.max(-.3, Math.min(.3, (W[0].vy + W[1].vy) * .5)) * .0045 : 0, sk = this.kick > (this.kicked || 0) + .25 ? -this.kick * .045 * this.way : 0; this.kicked = this.kick;
      this.heave += ((v[1] - vy0) / dt - this.heave) * Math.min(1, dt * 45);
      this.shook += ((rough - this.tremor) * 1900 - this.shook * 38) * dt + (hit > this.edge + .15 ? hit * .157 : 0) + sk;
      this.tremor = Math.max(-.008, Math.min(.008, this.tremor + this.shook * dt)); this.edge = hit;
      // Ease the hands on the same clock as the tyres. At 120 Hz this gives the old 60 fps delay of about 39 ms. Visual only.
      this.column += (this.steer - this.tug - this.column) * Math.min(1, dt * 21);
      const kickR = on > 1 && as > 2 ? (W[0].jolt - W[1].jolt) * Math.min(1, as / 12) : 0;
      this.rimV += (-this.rim * 900 - this.rimV * 28) * dt + (Math.abs(kickR) > .22 ? kickR * 1.4 : 0);
      this.rim = Math.max(-.18, Math.min(.18, this.rim + this.rimV * dt)); // visual-only steering-wheel rim kick in cabin view; never alters car.steer
    }
    const acc = (this.speed - v0) / dt; this.accel += (Math.max(-30, Math.min(30, acc)) - this.accel) * Math.min(1, dt * 14);
  }

  // Twenty seconds of everything, as the real car has it on a button: down to the gear in which the engine turns between 3,000 and 6,000, no early shift up, the turbo kept awake, a sharper pedal, no stopping at a
  // light. No more power than before. Asked for again it ends (data/out_drive.md)
  enliven() { this.vivid = this.vivid > 0 ? 0 : 20; if (this.vivid) this.hold = Math.min(this.hold, 0); }

  // A pull at a paddle: d = 1 up, -1 down. The gearbox obeys at once if the engine can bear it, and says so (true). For 6 s after that the gears are the driver's: no shift of its own but at the red line or when the
  // engine would be strangled, and no kickdown. The time does not run while the car coasts on its engine, stands or leans into a bend. Then it takes over again (data/out_drive.md)
  paddle(d) { if (this.gear < 0 || !this.run) return false; const n = this.cog + this.ask + d, r = n < 1 || n > 8 ? 0 : (Math.abs(this.speed) + this.over * this.play) * GEARS[n - 1] * FINAL * 9.549 / ROLL; if (n < 1 || n > 8 || d < 0 && r > 7250 || d > 0 && r < 950) return false; this.ask += d; this.man = 6; return true; }

  // What damage does to the drive (docs/damage.md). Every wheel gets: sag (lower without air), hold (share of its grip), limp (the slip at which it holds best grows), lag (drag, share of its load),
  // aim (bent toe, + to the left), tilt (side force of a bent camber, share of the load, + to the left), out (runout of a bent rim, m). The car always limps on: grip never under a third, drag never over a tenth of a g
  ail(as, dt) {
    const D = this.D, W = this.wheels; if (this.tick = this.tick + 1 & 3) { if (!this.sick) return; } else { const H = this.how, A = D.at; H.speed = as; H.load = this.load; H.hop = 0; for (const w of W) H.hop = Math.max(H.hop, w.jolt); if (!D.whole) this.stand(A); D.step(dt * 4, H); }
    if (D.whole) { if (this.sick) { this.sick = this.dead = false; for (const w of W) { w.sag = w.lag = w.aim = w.tilt = w.out = 0; w.hold = w.limp = 1; } this.crab = this.askew = this.shake = 0; this.vim = this.wind = this.press_ = 1; this.top = 99; } return; }
    this.sick = true; let front = 0, rear = 0, cf = 0, cr = 0, turn = 0, shake = 0, all = 0, pull = 0;
    for (let i = 0; i < 2; i++) pull -= .016 * (1 - D.wheel[i].air) * (W[i].x > 0 ? 1 : -1); // a front tyre without air drags its side back and takes the steering along
    for (let i = 0; i < 4; i++) {
      const w = W[i], b = D.wheel[i], a = b.air, gone = 1 - a, s = w.x > 0 ? 1 : -1, high = w.front ? .058 : .066;
      const sag = Math.min(high, 3800 / 240000 * (1 / (.06 + .94 * a) - 1)) + .025 * b.shred; w.sag += (sag - w.sag) * Math.min(1, dt * 6);
      w.hold = 1 - .42 * gone * Math.sqrt(gone) - .18 * b.shred - .06 * b.rim; w.limp = 1 + 1.1 * gone * gone; w.lag = .10 * gone * gone + .015 * b.rim + .9 * Math.max(0, Math.abs(b.back) - .08) + .08 * b.shred; all += w.lag * w.load;
      w.aim += ((w.front ? pull + D.skew : 0) + b.toe * s * (w.front ? 1 : .7) - w.aim) * .56; w.tilt += (-.7 * b.camber * s - w.tilt) * .56; /* they bend while the metal folds, some 40 ms */ w.out = Math.min(.0034, .0026 * b.rim + .0016 * gone);
      if (w.front) w.lag += .02 * D.limp; /* the wing rubs on it */
      const c = 27 * Math.max(500, w.load) * w.hold / w.limp; if (w.front) { front += c * w.aim + w.tilt * w.load; cf += c; } else { rear += c * w.aim + w.tilt * w.load; cr += c; } turn += w.x * w.lag * w.load; shake += .5 * b.rim + .6 * gone;
    }
    { const k = Math.min(1, 1400 / Math.max(all, 1)) * (1 + as * as / 200); for (const w of W) w.lag = Math.min(.45, w.lag * k); }
    // bent out of line the car runs to one side, dragged by a flat tyre too. The driver holds against it with the wheel askew: four fifths of it, a moment after it began; the rest is felt
    { const need = Math.max(-.11, Math.min(.11, rear / cr - front / cf + turn / WB * (1 / cf + 1 / cr))); this.askew += ((as > 1 ? .8 : .5) * need - this.askew) * Math.min(1, dt * 2.5); this.crab += (rear / cr - this.crab) * Math.min(1, dt * 5); } // crab: the angle at which it runs straight, seen from the rear axle; that is no slide
    this.shake = Math.min(1, shake) * Math.min(1, as / 14);
    const E = D.engine; this.dead = E.dead; this.beats -= dt; if (this.beats <= 0) { this.beats = .06 + .05 * ((D.time * 7.3) % 1); const r = Math.abs(Math.sin(D.time * 91.7 + 3)) * 1.4; this.miss = this.run && r < E.miss * .55; if (this.miss && this.load > .1) this.misfires++; }
    this.top = D.limp > 0 ? 24 - 12.8 * Math.min(1, D.limp * 4) - 4.5 * D.limp : 99; // with a nose that is gone it only limps: 25 mph, less the deeper it is
    this.vim = E.dead ? 0 : Math.max(.35, E.power) * (this.miss ? .4 : 1);
    { const P = D.part, o = D.strain; this.wind = 1 + .10 * o[0] + .05 * o[1] + .08 * o[2]; this.press_ = 1 - .25 * (P[0] === 3 ? 1 : .5 * o[0]) - .35 * (P[18] === 3 ? 1 : .5 * o[18]); } // front bumper with its lip, tail bumper, front lid; the wing
  }
  stand(A) { const f = this.head(RS), l = Math.hypot(f[0], f[2]) || 1; A.x = this.p[0] + f[0] / l * AFT; A.z = this.p[2] + f[2] / l * AFT; A.y = this.p[1] - this.ride; A.yaw = Math.atan2(-f[0], -f[2]); A.vx = this.v[0] + this.o[1] * (A.z - this.p[2]); A.vz = this.v[2] - this.o[1] * (A.x - this.p[0]); A.w = this.o[1]; A.set = true; } // where the middle of the body is and how it moves

  // What this meeting is for the damage: who, where, which way, how fast one slides along the other. False if nothing here can break
  meet_(g, wx, wz) {
    const M = typeof Damage === 'undefined' ? null : Damage, C = this.C, q = g.who, t = q ? q.type : ''; if (!M || !this.D) return false; this.stand(C.A); C.a = this.D; C.b = null; C.A.tint = this.tint || null; C.tint = null; C.x = wx; C.z = wz; C.nx = g.nx; C.nz = g.nz; C.lo = -9; C.hi = 9; C.what = WHAT[g.what];
    if (q && t !== 'lrv' && !SMALL.test(t)) { const B = C.B; C.b = M.of(q); B.x = q.x; B.y = q.y || 0; B.z = q.z; B.yaw = q.yaw; B.vx = q.vx === undefined ? -Math.sin(q.yaw) * (q.v || 0) : q.vx; B.vz = q.vz === undefined ? -Math.cos(q.yaw) * (q.v || 0) : q.vz; B.w = 0; B.tint = q.tint || null; }
    else if (q) { if (t !== 'lrv') { C.what = 'pole'; C.lo = -.2; C.hi = .2; } }
    else if (g.what < 2 || g.what === 4) { // how far the wall reaches to both sides: a corner of a house is no wall
      let lo = 1, hi = -1; for (let i = -12; i < 13; i++) { const u = i * .1, ax = wx - g.nz * u + g.nx * .5, az = wz + g.nx * u + g.nz * .5, bx = ax - g.nx * .72, bz = az - g.nz * .72; for (const s of this.close.seg) if (side(s[0], s[1], s[2], s[3], ax, az) * side(s[0], s[1], s[2], s[3], bx, bz) <= 0 && side(ax, az, bx, bz, s[0], s[1]) * side(ax, az, bx, bz, s[2], s[3]) <= 0) { if (u < lo) lo = u; if (u > hi) hi = u; break; } }
      if (hi < lo) { C.lo = -.15; C.hi = .15; } else { C.lo = lo < -1.15 ? -9 : lo - .05; C.hi = hi > 1.15 ? 9 : hi + .05; }
    }
    const vx = g.vx - (this.v[0] + this.o[1] * g.rz), vz = g.vz - (this.v[2] - this.o[1] * g.rx), vn = vx * g.nx + vz * g.nz; C.sx = vx - vn * g.nx; C.sz = vz - vn * g.nz; return M;
  }

  room(D, X, wx, wz, nx, nz) { const c = Math.cos(X.yaw), n = Math.sin(X.yaw), x = wx - X.x, z = wz - X.z; return D.left(x * c - z * n, x * n + z * c, nx * c - nz * n, nx * n + nz * c); } // how far it still has to fold there

  // Pedals to motor force and brake force. Lifting off slows the car on the motor (about 0.17 g) down to a held stop.
  pedals(inp, sp, as, dt) {
    const gas = (inp.gas || 0) * (1 - this.plow), brake = inp.brake || 0; if (!brake) this.released = as < 1.5; /* a brake that brought the car to a stop holds it there, as at a light; reverse is the brake pressed anew at a stand */
    this.still = as < .25 ? this.still + dt : 0;
    if (this.still > .6 && this.time - this.smash < 3.5) this.released = true; // after a real hit with the nose the foot may stay on the brake: half a second at rest and it backs the car out
    if (gas > 0) this.gear = 1; else if (brake > 0 && this.released && (this.gear < 0 || this.still > (this.time - this.bump < 3 ? .08 : .12))) this.gear = -1;
    const back = this.gear < 0, go = back ? brake : gas, over = Math.max(0, Math.min(1, (Math.abs(this.sn) - .25) / .5)) * Math.max(0, Math.min(1, (sp - 5) / 4)), stop = back ? 0 : Math.max(brake * (1 - (this.real ? 0 : .40) * over), inp.drag || 0, PLOW[4] * this.plow); // drag: the car easing itself for a corner
    // The pedal itself is quick; what follows it is a car: the push builds within a tenth of a second or two, a little softer through the point where the drive takes up its slack
    if (!back && go > .97 && as < 1.5) this.scrab = 1; else this.scrab *= 1 - Math.min(1, dt * (go < .9 ? 8 : 1.9));
    { const d = go - this.th, m = d > 0 ? (go > .97 && !back ? inp.drift ? 4 : 9 /* the Drift button: the tail first, then the push */ : back ? 2.6 : this.th < .12 ? 2.4 : 3.6) : 6.5; this.th += Math.max(-m * dt, Math.min(m * dt, go > .97 || back ? d : d * Math.min(1, dt / .035))); } this.br += Math.max(-9 * dt, Math.min(5.5 * dt, (stop - this.br) * (stop > this.br ? Math.min(1, dt / (.004 + .11 * Math.max(0, .8 - stop))) : 1))); /* a light foot presses the brake in, a hard one stamps on it */
    const m = this.m, t = this.th, push = Math.pow(t, 1.5); let F = 0, B = 0; this.wake(as, go, dt); this.engine(sp, back ? 0 : t, dt, back ? 0 : go);
    if (back) { if (sp > .5) B = 9000 * t; else F = -push * m * 2.6 * Math.max(0, Math.min(1, (6.5 + sp) / 1.5)); }
    else if (sp < -.5 && go > 0) B = 9000; else F = Math.min(m * 13, this.spinUp(this.torque * this.gearing() * FINAL * .91 / ROLL, as)) * (this.cut > 0 ? 1 - (this.way > 0 ? .58 : .30) * this.hard : 1 + .34 * this.kick * (this.drop > 0 ? 0 : 1)) * (1 + .16 * this.surge) * (1 - .5 * Math.max(0, Math.min(1, this.stall * 2 - 1.4))); /* pushing against something: the control takes the drive back */
    // Shafts, mounts and tyres give a little: under a light foot no pulling away and no gear change begins at a corner. Not while cruising: there it would lag behind the thumb, which then holds a speed worse (tests/pedal.js)
    const gives = go < .9 && !back && this.play < .1 && F > 0 && (as < 3 || this.cut > -.15);
    if (gives) F = this.flow += (F - this.flow) * Math.min(1, dt / .055); else this.flow = F;
    const lift = Math.max(0, 1 - t / .12); let regen = 0; this.dragF = 0;
    if (lift > 0) { regen = lift * m * (.55 + .16 * GEARS[this.cog - 1] * Math.min(1, this.rpm / 3000)) * Math.max(.45, Math.min(1, as / 2.2)); this.dragF = regen; /* the engine brakes the rear wheels only: that is what brings the tail round */ } // engine braking
    // The last metre: a good driver eases the pedal as the car comes to rest, so that it settles instead of being nailed to the road. Pressed right down it stops as hard as it can, and the nose bobs
    { const e = Math.min(1, as / 2.2), hard = Math.max(0, Math.min(1, this.br * 1.5 - .5)), least = .16 + .56 * hard; B += this.br * m * 14.0 * (sp > 0 && !back ? least + (1 - least) * e * (2 - e) : 1) * (this.real && !this.care ? 1 - .42 * Math.max(0, Math.min(1, (this.brakeT - 420) / 300)) : 1); }
    if (this.real) this.brakeT = Math.max(30, Math.min(780, this.brakeT + dt * (B * as / 14700 - (.008 + .0016 * as) * (this.brakeT - 30)))); // rotor heat and fade above 420 C, plain physics only
    // Standing, the brakes close by themselves and hold the car, also on a hill. They come in over a quarter of a second at a crawl, so that the very last bit of a gentle stop is no jerk
    // On a hill they let go only as the drive takes over the weight: until then they carry what is missing, with a tenth to spare (data/out_hill_start.md)
    { const slope = as < .3 ? this.climb() * (back ? -1 : 1) : 0, short = Math.max(0, 1.1 * m * this.g * slope - Math.abs(F)), still = as < (this.grab > 0 ? .3 : .12) && (lift > 0 || short > 0 || this.br > .05 && !back); this.grab = still ? Math.min(1, this.grab + dt * 4) : 0; const held = 13000 * this.grab * this.grab * (this.br > .05 && !back ? 1 : lift); B += held + Math.max(0, this.grab * this.grab * short - held); }
    B += (this.deep > .1 && !back && !this.real ? DAB * m * this.deep * Math.abs(this.sn) * Math.max(0, Math.min(1, (this.aim - Math.abs(this.slid)) / .25)) * Math.max(0, Math.min(1, (sp - 9) / 5)) : 0); /* at speed the Drift button starts with a dab of the brake, so that the slide fits into a crossing */ F *= (1 - .9 * this.jar) * (1 - .5 * this.against) * (back && this.time - this.bump < 4 ? 1.4 : 1); /* backing off after a knock: a little more push, one wants to get away */ { const c = this.care; if (as > .15) this.going = Math.sign(sp); if (c > 0 && (as > 1 || F * this.going > 0)) { F *= 1 - c; B = Math.max(B, c * m * 14); } } if (this.sick && F > 0) F *= Math.max(0, Math.min(1, (this.top - sp) / 1.5)); this.motor = F; this.brakeF = B; this.reversing = back && (sp < -.05 || t > .1);
    this.braking = this.br > .05 || as > 1 && this.care > .05 || (back && B > 4000) || (sp < -.5 && go > 0) || (as < .22 && lift > .5);
  }

  // How steeply the ground rises ahead, as a sine: from the ground under both axles, for the body also nods on its springs
  climb() { const f = this.head(RS), [x, , z] = this.p, h = this.gh(x - f[0] * FZ, z - f[2] * FZ) - this.gh(x - f[0] * RZ, z - f[2] * RZ); return h / Math.hypot(h, WB); }

  // A kickdown: for DROP seconds the clutch of the old gear carries on, while the engine takes a part of its own push to run up to the revs of the new one; then the new gear takes hold
  gearing() { const g = GEARS[this.cog - 1]; if (this.drop <= 0) return g; const k = Math.min(1, this.drop / .07); return g + (this.old * (1 - .25 * this.hard) - g) * k; }

  // The push that reaches the road while the car gathers speed; at a steady speed, where the push only makes up for air and tyres, nothing is lost. The engine counts as far as the clutch is closed
  spinUp(F, as) { const e = GEARS[this.cog - 1] * FINAL, k = SPUN[0] + SPUN[1] * e * e * this.clutch * this.clutch, D = Math.min(F, DRAG * as * as + 180); return (F + k * D) / (1 + k); }

  // Braked to a stop, or standing still for a moment, the engine goes out, as in the real one, and the first touch of a pedal starts it: the motor in the gearbox spins it up in a sixth of a second (cold: a third) and
  // pushes the car at once, so nobody waits for it. Who only moves a few metres, as in parking, keeps it running longer. Before the first touch of a drive it has not run yet.
  //   run 1 the engine runs, 0 it is out     cranks, fires, stops: counters     cold 1 just started the first time .. 0 warm, half a minute later     out seconds since it went out
  wake(as, go, dt) {
    if (this.dead) { if (this.run) { this.run = 0; this.stops++; this.out = 0; } this.out += dt; this.crank = go > 0 && this.out < 1.6 ? this.crank + dt : 0; return; } // it turns over a few times more and is never heard again
    const f = this.head(HF); if (this.run) {
      this.cold = Math.max(0, this.cold - dt / 32); this.went += as * dt; this.rest = go > 0 || as > .12 || this.held > 0 || this.gear < 0 || this.vivid > 0 ? 0 : this.rest + dt; if (as > .12 && as < 1.8 && this.br > .2 && go === 0 && this.gear > 0 && !(this.vivid > 0) && this.went > 9) this.rest = this.roll_ = (this.roll_ || 0) + dt * 8; else if (as > .12) this.roll_ = 0; /* braked down to walking pace it goes out while the car still rolls, a third of a second after 4 mph */ this.lit += dt; if (this.lit < .12) { const j = this.I[2] * (1.6 + 1.6 * this.quick) * Math.cos(this.lit * 26.18) * dt; this.spinBy(f[0] * j, f[1] * j, f[2] * j); /* the body nods to one side as it fires, and back */ } if (as < 4) { // idling it rocks a little: each cylinder fires a little differently, so the body shivers in step with half the crank's turns. A fiftieth of a degree
        this.rock = (this.rock + dt * this.rpm * .10472 * .5) % 75.3982; const r = this.rock, j = this.I[2] * (1 - as / 4) * (1 - this.load) * Math.min(1, this.lit * 2) * (.42 * Math.sin(r) + .30 * Math.sin(r * 2 + 1) * Math.sin(r / 12) + .22 * Math.sin(r * 5 / 6 + 2)) * dt; this.spinBy(f[0] * j, f[1] * j, f[2] * j);
      }
      if (this.lit > .10) this.flare *= 1 - Math.min(1, dt * 3.6);
      if (this.rest > (this.went < 9 ? 6 : 2.4)) { this.run = 0; this.stops++; this.out = 0; this.crank = 0; }
      return;
    }
    this.out += dt; if (this.crank > 0 || go > 0 || as > 1.5) { if (!this.crank) { this.cranks++; this.quick = 0; } this.crank += dt; this.quick = Math.max(this.quick, go);
      if (this.crank > (this.cold > .5 ? .30 : .16) || as > 4) { this.run = 1; this.crank = 0; this.fires++; this.rest = this.went = 0; this.lit = 0; this.flare = 1050 + 1150 * Math.min(1, this.quick * 1.15) + 350 * this.cold; } } // it fires
    else if (this.out < .5) { const j = this.I[2] * 4.5 * (1 - this.out * 2) * Math.sin(this.out * (62 - 42 * this.out)) * dt; this.spinBy(f[0] * j, f[1] * j, f[2] * j); } // the last turns shake it a little
  }

  // The pedal asks for a push at the wheels, not for a throttle angle, as in every new car: so and so much of what the car could give at this speed. That share grows evenly under the thumb and does not
  // change when the gear does. Engine and motor then share the work: the engine breathes in within some hundredths of a second, the boost comes up where its own breath is not enough, and the electric
  // motor fills whatever is missing at once (data/out_feel_engine.md).
  // Eight gears and two clutches. The gearbox looks at a pedal of its own (wish), which rises at once and sinks slowly. Light: early, quiet shifts at 2,000 and never below 1,100. Deep: every gear is held longer, up to
  // 7,300 on a full pedal. UP and LOW lie so far apart that a trembling thumb changes nothing. Off the gas slowly it goes up one at a time, off it quickly the gear stays in; on the brakes it goes down
  // early and keeps the engine awake for the way out. A pedal on the floor drops to the lowest gear that fits, in one shift or two.
  engine(sp, t, dt, go) { // t: the push asked for just now; go: where the thumb is. The gearbox looks ahead to that
    const as = Math.abs(sp), tread = as + this.over * this.play, K = FINAL * 9.549 / ROLL, at = n => tread * GEARS[n - 1] * K; /* in a slide the gear is chosen for the wheels, which run faster than the road */ this.cut -= dt; this.hold -= dt; if (this.drop > 0) this.drop -= dt; this.keep = this.br > .4 ? 1.2 : Math.max(0, (this.keep || 0) - dt); let n = this.cog;
    this.wish += (go - this.wish) * Math.min(1, dt * (go > this.wish ? 30 : go > .05 ? 1.1 : .8)); const w = Math.max(this.wish, go), floor = go > .97, alert = this.keep > 0 && t < .5, soft = this.br > .05, slides = this.play > .1 || this.deep > .05; // a slide lives in second gear; first is for the way out of it
    if (t > .35) this.pull = Math.min(1, this.pull + dt * 2); else if (t < .12 && this.pull > 0) { if (this.pull > .3) { this.hold = Math.max(this.hold, 1.3); this.coast = COAST; } this.pull = 0; } else this.pull = Math.max(0, this.pull - dt * 2); /* a foot taken back slowly means no corner */ if (t > .6) this.hold = Math.min(this.hold, .28);
    // A foot lifted quickly or a touch of the brake: a corner or a light is near. No shift up until the car has been driven again for COAST seconds (data/out_cityshifts.md)
    if (t > .6 || as < 1.5) this.coast = 0; else if (soft) this.coast = COAST; else if (t > .05 && this.accel > -.1) this.coast = Math.max(0, this.coast - dt);
    const said = this.soon, turn = this.shift; this.soon = false; const R = this.vivid > 0, up = Math.max(alert ? 5200 : readoff(UP, w), R ? 4900 + 1600 * Math.max(0, Math.min(1, (w - .3) / .35)) : 0) /* lively: at a light foot the tallest gear that keeps 3,000, at a deeper one every gear is pulled out */, low = Math.max(soft ? 1450 + 1850 * Math.max(0, Math.min(1, (this.br - .08) / .42)) * (Math.abs(this.gLat) > .85 ? .4 : 1) /* the harder it brakes, the earlier it goes down, one gear after the other, each with its burst of gas; not in the middle of a fast bend, where it would loosen the tail */ : readoff(LOW, Math.min(go, w)), R ? 3000 : 0);
    if (this.man > 0) { if (!(t < .05 && as > 2 || as < 1 || Math.abs(this.gLat) > .5)) this.man = Math.max(0, this.man - dt); this.pulled = false; if (this.on && this.cut <= 0) { if (this.ask) { n += Math.sign(this.ask); this.ask -= Math.sign(this.ask); this.pulled = true; } else if (n < 8 && at(n) > 7350 || n > 1 && at(n) < 930 && as > .3) n += at(n) > 7000 ? 1 : -1; } if (as < .3) n = this.cog; if (n !== this.cog) this.change(n, go, floor, at); this.hold = Math.max(this.hold, 0); }
    if (this.br > .25) this.hold = Math.min(this.hold, .16); /* on the brakes it does not wait */
    if (this.on && this.hold <= 0 && !(this.man > 0)) {
      if (n < 8 && !(soft && go < .05 && at(n) < 6800) /* and never goes up */ && (at(n) > (this.coast > 0 || Math.abs(this.gLat) > .5 ? Math.max(up, 6700) : up) /* no shift up in the middle of a fast bend, nor on the way to one */ || n === 1 && this.deep > .3 && at(2) > 2000) && at(n + 1) > 1150) n++;
      else if (n > 1 && floor) { let k = n; while (k > 1 && at(k - 1) < (k === 2 ? this.play < .35 && this.deep < .1 && (this.most > .3 || this.surge > .4) ? 5900 : slides ? 0 : 4400 : 5600)) k--; n = n - k > 3 ? k + 1 : k; }
      else if (n > 1 && at(n) < (n === 2 && !R ? this.br > .4 ? 2100 : Math.max(800, Math.min(low, 1450) - 350) : low) * (this.way < 0 && this.hold > -1.5 ? .85 : 1) && at(n - 1) < Math.min(n === 2 ? 4400 : 6300, up * .97)) { n--; if (go > .5) while (n > 1 && at(n) < low && at(n - 1) < Math.min(n === 2 ? 4400 : 6300, up * .97)) n--; }
      if (n !== this.cog) this.change(n, go, floor, at);
    }
    if (as < .3) this.cog = 1; if (as < 1.5) this.off_ = true; else if (this.cog > 1 || at(1) > .8 * (780 + 2500 * Math.pow(t, 1.2))) this.off_ = false; // from a stand the clutch lets the engine up to 3,300 and more; in a car that rolls already it bites at low revs
    { // The next gear is near: the driver's hand is on its way. Said about half a second before, and not taken back for a mere tremble of the pedal
      const climb = Math.max(0, this.accel) * GEARS[this.cog - 1] * K, left = up - at(this.cog), near = t > .1 && this.cog < 8 && this.coast <= 0 && this.hold < .3 && this.accel > .4 && left < climb * .5;
      this.nigh = near ? this.nigh + dt : 0;
      this.soon = turn === this.shift && this.cog < 8 && (said ? t > .05 && this.accel > .1 && left < climb * 1.5 + 300 : this.nigh > .08);
    }
    const g = GEARS[this.cog - 1], jar = this.jar || 0, wheel = at(this.cog) + this.over * (1 - this.play) * g * K, idle = 780 + 150 * this.vividly + 430 * this.cold * this.cold + this.flare, slip = Math.max(idle, this.cog === 1 ? 780 + (this.off_ ? 2500 : BITE) * Math.pow(t, 1.2) + 1000 * this.scrab * t : 0), want = Math.max(slip, wheel); // the clutch slips on the way off the line
    if (!this.run) this.rpm = this.crank ? this.rpm + (1000 - this.rpm) * Math.min(1, dt * (this.cold > .5 ? 9 : 17)) : Math.max(0, this.rpm - dt * (1500 + 700 * Math.sin(this.out * 40))); else this.rpm += (Math.min(7500, want) - this.rpm) * Math.min(1, dt * (this.way > 0 ? 14 + 12 * this.hard : 15)); // a light shift slides from one clutch to the other, a hard one snaps
    { // what is asked for at the crank, and who gives it
      const lead = FINAL * g * .91 / ROLL, ask = floor && t > .9 ? 1e4 : Math.min(this.m * 13, 340000 / Math.max(as, 1)) * Math.pow(t, MAP - .3 * this.vividly) / lead, rev = this.run ? this.rpm : Math.max(this.rpm, Math.min(3000, slip), this.dead ? wheel : 0) /* until it fires the motor does it alone */, all = this.vim === 1 ? torque(rev) : Math.max(1, torque(Math.min(rev, 7400)) * this.vim), own = all * BREATH, el = emotor(rev);
      const goal = Math.max(.34 * this.vividly * Math.max(0, Math.min(1, (rev - 1600) / 1400)), Math.max(0, Math.min(1, (Math.min(ask, all) - own * .9) / (all - own * .9))) * Math.max(0, Math.min(1, (rev - 700) / 900))); this.boost += (goal - this.boost) * Math.min(1, dt * (goal > this.boost ? 3.4 + 3.6 * this.vividly : 7)); this.lag = Math.max(0, goal - this.boost); // a motor on the turbo's shaft: full boost in about 0.8 s from any revs
      const can = Math.min(ask, own + (all - own) * this.boost); this.ice += (can - this.ice) * Math.min(1, dt * (floor ? 40 : 14)); const e = Math.max(0, Math.min(el, Math.min(ask, 610) - this.ice)); this.torque = t > 0 ? Math.min(610, this.ice + e) : 0;
      this.load += ((this.run ? Math.min(1, this.ice / 570 * (1 - jar)) : 0) - this.load) * Math.min(1, dt * 20);
      const v = Math.min(1, as / 9), s = this.crank ? 1 : t > .08 ? e / 150 : -v * (.25 + .75 * this.br); this.hyb += (s - this.hyb) * Math.min(1, dt * 14); // pushes, or charges the battery
    }
    if (this.cut <= 0 && this.drop <= 0) this.kick *= 1 - Math.min(1, dt * 11); this.limit = want > 7450 && t > .5; this.clutch = this.cut > 0 ? 0 : (this.cog === 1 ? Math.max(0, Math.min(1, wheel / slip)) : 1) * (1 - jar); this.launch = this.held || 0;
    { const o = t < .05 && this.br < .9 ? Math.max(0, Math.min(1, (this.rpm - 2600) / 2600)) : 0; this.overrun += (o - this.overrun) * Math.min(1, dt * 10); this.pops = o > .15 ? this.pops + dt * (2 + 9 * o) * (1 + .5 * this.vividly) * (.35 + .65 * Math.abs(Math.sin(this.rpm * .031 + this.pop * 2.4))) : 0; if (this.pops > 1) { this.pops = 0; this.pop++; }
      const h = this.load * Math.min(1, this.rpm / 4000), was = this.off; this.heat += (h - this.heat) * Math.min(1, dt * (h > this.heat ? 1.2 : .5)); this.off = t < .05 ? was + dt : 0; if (was < .24 && this.off >= .24 && this.heat > .30 && this.rpm > 2200 && o <= .15) this.pop++; } // in town: after a real pull one soft bubble, no more
  }

  change(n, go, floor, at) { const d = Math.abs(n - this.cog); this.old = GEARS[this.cog - 1]; this.drop = n < this.cog && go > .3 && this.play < .1 && this.deep < .05 ? this.pulled ? .1 : (DROP[0] + DROP[1] * d) * Math.min(1, .4 + go * .62) : 0; this.shift++; this.way = n > this.cog ? 1 : -1; this.hard = Math.max(this.pulled ? .6 : .5 * this.vividly, Math.min(1, (go - .2) / .6)); this.kick = Math.max(0, Math.min(1, (go - .3) / .6)) * Math.min(1, Math.max(this.rpm, at(n)) / 5500); this.cut = this.way > 0 ? .045 : .08 + .02 * d; this.hold = this.way > 0 ? (go > .9 ? .28 : .8) : floor ? .14 : go > .3 ? .5 : .22; this.cog = n; this.pulled = false; }

  // underside, bumpers and roof against the ground
  belly() {
    const o = this.o, v = this.v;
    for (let i = 0; i < 12; i++) {
      const low = i < 8, r = low ? this.turn(i & 1 ? .78 : -.78, -.275, BELLY[i >> 1], RB) : this.turn(i & 1 ? .55 : -.55, .80, i & 2 ? .70 : -.4, RB), y = this.p[1] + r[1];
      const pen = this.gh(this.p[0] + r[0], this.p[2] + r[2]) - y; if (pen <= 0) continue;
      const vx = v[0] + o[1] * r[2] - o[2] * r[1], vy = v[1] + o[2] * r[0] - o[0] * r[2], vz = v[2] + o[0] * r[1] - o[1] * r[0], me = this.m * .22, goal = Math.min(.8, pen * 8); if (vy < goal) { const j = Math.min(me * 1.2, (goal - vy) * me), vh = Math.hypot(vx, vz), k = vh > .05 ? Math.min(.35 * j, vh * me) / vh : 0; this.imp(-vx * k, j, -vz * k, r[0], r[1], r[2]); }
      this.p[1] += Math.max(0, pen - .06) * .25;
    }
  }

  // The nose hangs twelve centimetres over the road, a kerb is fifteen high: it is struck before the wheel is
  chin() {
    const D = this.D, { p, v } = this; let on = 0, x = 0, best = 0; if (D.part[0] === 3 || this.speed < .9) return;
    for (const s of [-.55, .55]) {
      const r = this.turn(s, .12 - this.ride, -2.46, RB), a = p[0] + r[0], b = p[2] + r[2]; if (this.gh(a, b) - p[1] - r[1] < .01) continue;
      const gx = this.gh(a + .3, b) - this.gh(a - .3, b), gz = this.gh(a, b + .3) - this.gh(a, b - .3), l = Math.hypot(gx, gz); if (l < .07) continue; // a ramp is no edge
      on++; x += s; best = Math.max(best, Math.abs(v[0] * gx + v[2] * gz) / l);
    }
    if (on) { this.lip = this.time + .5; D.chin(x, best); }
  }

  // contacts of the body outline, in its own frame: u to the right, w ahead
  touch(u, w, nu, nw, dep, vx, vz, who, what) {
    const { fx, fz, R } = G, v = this.v, o = this.o, nx = -fz * nu + fx * nw, nz = fx * nu + fz * nw, pu = u - nu * R, pw = w - nw * R + AFT, rx = -fz * pu + fx * pw, rz = fx * pu + fz * pw, vn = (v[0] + o[1] * rz - vx) * nx + (v[2] - o[1] * rx - vz) * nz; this.hit = Math.max(this.hit, -vn);
    const c = G.C[G.n] || (G.C[G.n] = this.blank()); G.n++; c.rx = rx; c.rz = rz; c.nx = nx; c.nz = nz; c.nu = nu; c.nw = nw; c.dep = dep; c.vx = vx; c.vz = vz; c.vn = vn; c.go = 0; c.j = 0; c.k = 0; c.who = who; c.what = what; c.g = null; c.hull = c.full = false; c.px = G.px; c.pz = G.pz;
  }
  // A bent body against a straight face: whichever of its places reaches in deepest, one on each side of the middle of the touch
  dented(u1, w1, eu, ew, ee, pr, vx, vz) {
    const D = this.D, { at } = D.shape, n = at.length / 7, l = Math.sqrt(ee); let nu = -ew / l, nw = eu / l, off = -(u1 * nu + w1 * nw); if (off < 0) { nu = -nu; nw = -nw; off = -off; } // the normal looks at the car's middle
    const other = G.who && G.who.dmg && G.who.dmg.bent; let a = -1, b = -1, da = 1e-5, db = 1e-5; const s_ = D.shape, tip = i => { const z = i < 2 ? -s_.l : s_.l; return D.along(i & 1 ? .7 : -.7, z, D.ex, D.ez, RECESS)[1]; }, F0 = tip(0), F1 = tip(1), B0 = tip(2), B1 = tip(3); // how far each corner has gone in
    for (let i = 0; i < n; i++) {
      const u = at[i * 7] + D.ex[i], w = -at[i * 7 + 1] - D.ez[i], t = ((u - u1) * eu + (w - w1) * ew) / ee; if (t < 0 || t > 1) continue; if (Math.abs(at[i * 7 + 2]) > .9 && (w > s_.l - (u < 0 ? F0 : F1) || -w > s_.l + (u < 0 ? B0 : B1))) continue; // what is left of a side ahead of a nose that is gone is crumpled sheet, no edge
      let d = pr - (u * nu + w * nw + off); if (d < -.7) continue; if (other) { const O = this.theirs(G.who, u, w); d -= -(O[0] * nu + O[1] * nw); } const s = -u * nw + w * nu; if (s < 0 ? d > da : d > db) { if (s < 0) { a = i; da = d; } else { b = i; db = d; } }
    }
    for (const [i, d] of [[a, da], [b, db]]) if (i >= 0) { const { R } = G, u = at[i * 7] + D.ex[i], w = -at[i * 7 + 1] - D.ez[i]; this.touch(u + nu * R, w + nw * R, nu, nw, d, vx, vz, G.who, G.what); }
  }
  blank() { return { rx: .5, rz: .5, nx: .5, nz: .5, nu: .5, nw: .5, dep: .5, vx: .5, vz: .5, vn: .5, go: .5, j: .5, k: .5, who: null, what: 0, g: null, px: undefined, pz: undefined, hull: false, full: false }; }
  point(px, pz, pr, vx, vz, soft) { // a round thing against the box
    const { fx, fz, R, hx, hz, X, Z } = G, dx = px - X, dz = pz - Z; let u = -fz * dx + fx * dz, w = fx * dx + fz * dz; if (Math.abs(u) > hx + R + pr || Math.abs(w) > hz + R + pr) return;
    if (G.px !== undefined) for (const g of this.meet) if (g.on && g.held && g.px === px && g.pz === pz) { // it stands in the groove it has dug: out only the way it came in
      if (g.T) return; const a = u - g.hu, b = w - g.hw, in_ = a * g.au + b * g.aw - g.give; if (Math.abs(a * g.aw - b * g.au) < .35 && in_ > -.3) { if (in_ > 0) this.touch(u + g.au * (pr + R), w + g.aw * (pr + R), g.au, g.aw, in_, vx, vz, G.who, G.what); return; } g.held = false;
    }
    if (this.D && this.D.bent) { const O = this.D.recess(u, -w, RECESS); u -= O[0]; w += O[1]; }
    if (G.who && G.who.dmg && G.who.dmg.bent) { const a = Math.max(-hx, Math.min(hx, u)) - u, b = Math.max(-hz, Math.min(hz, w)) - w, l = Math.hypot(a, b) || 1, O = this.theirs(G.who, u + a / l * pr, w + b / l * pr); u += O[0]; w += O[1]; }
    const cu = Math.max(-hx, Math.min(hx, u)), cw = Math.max(-hz, Math.min(hz, w)), du = cu - u, dw = cw - w, d = Math.hypot(du, dw); if (d >= R + pr) return;
    if (d < 1e-4) { const a = hx - Math.abs(u), b = hz - Math.abs(w); if (a < b && !(pr < .5 && Math.abs(w) > hz - 1)) /* a post deep in nose or tail leaves by the end */ this.touch(u, w, -Math.sign(u || 1), 0, Math.min(.3, a + R + pr), vx, vz, G.who, G.what); else this.touch(u, w, 0, -Math.sign(w || 1), Math.min(.3, b + R + pr), vx, vz, G.who, G.what); return; }
    const c = Math.abs(u) > hx && Math.abs(w) > hz ? (u > 0 ? 1 : 0) + (w > 0 ? 2 : 0) : -1; if (!soft || c < 0) return this.touch(cu, cw, du / d, dw / d, R + pr - d, vx, vz, G.who, G.what);
    const l = G.late[G.nl] || (G.late[G.nl] = { c: 0, d: .5, u: .5, w: .5, nu: .5, nw: .5, dep: .5, vx: .5, vz: .5, who: null, what: 0 }); G.nl++; l.c = c; l.d = d; l.u = cu; l.w = cw; l.nu = du / d; l.nw = dw / d; l.dep = R + pr - d; l.vx = vx; l.vz = vz; l.who = G.who; l.what = G.what;
  }
  line(a, b, c, d, pr, vx, vz, ends) { // the box's corners against a line, then the line's ends against the box
    const { fx, fz, R, hx, hz, X, Z, best } = G, x1 = a - X, z1 = b - Z, x2 = c - X, z2 = d - Z; if (Math.min(x1, x2) > 3.4 + pr || Math.max(x1, x2) < -3.4 - pr || Math.min(z1, z2) > 3.4 + pr || Math.max(z1, z2) < -3.4 - pr) return;
    const u1 = -fz * x1 + fx * z1, w1 = fx * x1 + fz * z1, eu = -fz * (x2 - x1) + fx * (z2 - z1), ew = fx * (x2 - x1) + fz * (z2 - z1), ee = eu * eu + ew * ew; if (ee < 1e-6) return;
    if (this.D && this.D.bent) { this.dented(u1, w1, eu, ew, ee, pr, vx, vz); if (ends) { this.point(a, b, pr, vx, vz, true); this.point(c, d, pr, vx, vz, true); } return; }
    const mine = false, other = G.who && G.who.dmg && G.who.dmg.bent;
    for (let i = 0; i < 4; i++) { let u = i & 1 ? hx : -hx, w = i & 2 ? hz : -hz; if (mine) { const O = this.D.recess(u + Math.sign(u) * R * .7, -w - Math.sign(w) * R * .7, RECESS); u += O[0]; w -= O[1]; }
      const t = ((u - u1) * eu + (w - w1) * ew) / ee; if (t < 0 || t > 1) continue; let du = u - u1 - eu * t, dw = w - w1 - ew * t; if (other) { const l = Math.hypot(du, dw) || 1, O = this.theirs(G.who, u1 + eu * t + du / l * pr, w1 + ew * t + dw / l * pr); du -= O[0]; dw -= O[1]; } const q = Math.hypot(du, dw); if (q < best[i]) best[i] = q; if (q < R + pr && q > 1e-5) this.touch(u, w, du / q, dw / q, R + pr - q, vx, vz, G.who, G.what); }
    if (ends) { this.point(a, b, pr, vx, vz, true); this.point(c, d, pr, vx, vz, true); }
  }

  // one of our mirrors meets something; if it is a car, its own mirror may be there too, and else its side gets a mark
  mirror(k, who, what) {
    const v = this.v, w = who && who.vx !== undefined ? Math.hypot(v[0] - who.vx, v[2] - who.vz) : Math.hypot(v[0], v[2]); if (w < .5 || who && SMALL.test(who.type)) return; this.mir = this.time + .3; this.D.mirror(k, w, what); if (!who || who.type === 'lrv' || typeof Damage === 'undefined') return;
    const o = Damage.of(who), c = Math.cos(who.yaw), n = Math.sin(who.yaw), dx = MIR[k * 2] - who.x, dz = MIR[k * 2 + 1] - who.z, x = dx * c - dz * n, z = dx * n + dz * c, s = o.shape; if (Math.abs(z + s.l * .3) < .45) o.mirror(x > 0 ? 1 : 0, w); else if (s.roof > 1.1) { o.whole = false; o.scratch(x > 0 ? s.w : -s.w, .98, z, x > 0 ? s.w : -s.w, .98, Math.max(-s.l, Math.min(s.l, z + (Math.cos(this.yaw - who.yaw) > 0 ? -1 : 1) * Math.min(1.5, w * .12))), .05, .45, this.tint); o.n++; }
  }
  // how far the other one is pushed in where it faces the place u, w of ours; in our frame
  theirs(s, u, w) {
    const { fx, fz, X, Z } = G, x = X - fz * u + fx * w - s.x, z = Z + fx * u + fz * w - s.z, c = Math.cos(s.yaw), n = Math.sin(s.yaw), O = s.dmg.recess(x * c - z * n, x * n + z * c, RECESS), a = O[0] * c + O[1] * n, b = -O[0] * n + O[1] * c; O[0] = -fz * a + fx * b; O[1] = fx * a + fz * b; return O;
  }

  // Two vehicles of which at least one is bent meet with their true outlines, station by station as they are drawn. hull(who, now): both in one frame, now or as they will be when this blow has folded them
  hull(who, x, z, vx, vz, end) {
    const { fx, fz } = G, H = this.H || (this.H = { a: null, b: null, na: 0, nb: 0, A: new Float32Array(33), B: new Float32Array(33), P: [], v: null, who: null, x: .5, z: .5, vx: .5, vz: .5, u: [0, 0], n: [0, 0], lo: .5, hi: .5 }), D = this.D, a = D.shape.at, na = a.length / 7, S = who.dmg ? who.dmg.shape : Damage.shape(who.type), b = S.at, nb = b.length / 7, c = Math.cos(who.yaw), n = Math.sin(who.yaw);
    if (!H.a || H.a.length < na * 2) H.a = new Float32Array(na * 2); if (!H.b || H.b.length < nb * 2) H.b = new Float32Array(nb * 2); H.na = na; H.nb = nb; H.who = who; H.x = x; H.z = z; H.vx = vx; H.vz = vz; const E = end ? D.ux : D.ex, F = end ? D.uz : D.ez, d = who.dmg, K = d ? end ? d.ux : d.ex : null, L = d ? end ? d.uz : d.ez : null;
    const ta = this.tips(this.D, E, F, TA), tb = K ? this.tips(d, K, L, TB) : null, at = (S, T, x, z, q) => T && Math.abs(q) > .9 ? Math.max(-S.l + T[x < 0 ? 0 : 1], Math.min(S.l + T[x < 0 ? 2 : 3], z)) : z; // a side that stands ahead of a nose that is gone is crumpled sheet, no edge
    for (let i = 0; i < na; i++) { const u = a[i * 7] + E[i], w = -at(D.shape, ta, a[i * 7], a[i * 7 + 1] + F[i], a[i * 7 + 2]); H.a[i * 2] = -fz * u + fx * w; H.a[i * 2 + 1] = fx * u + fz * w; }
    for (let i = 0; i < nb; i++) { const u = b[i * 7] + (K ? K[i] : 0), w = at(S, tb, b[i * 7], b[i * 7 + 1] + (L ? L[i] : 0), b[i * 7 + 2]); H.b[i * 2] = x - G.X + u * c + w * n; H.b[i * 2 + 1] = z - G.Z - u * n + w * c; } return H;
  }
  tips(D, E, F, T) { const s = D.shape; for (let i = 0; i < 4; i++) T[i] = D.along((i & 1 ? .74 : -.74) * s.w, i < 2 ? -s.l : s.l, E, F, RECESS)[1]; return T; } // how far each corner has gone in
  // how far ours has to go along n to stand clear of the other (below 0: that far apart; -9: they pass each other). Both faces are read at 33 places across what they share, and at every station
  clear(H, nx, nz) {
    const tx = -nz, tz = nx, { a, b, na, nb, A, B } = H; let a0 = 9e9, a1 = -9e9, b0 = 9e9, b1 = -9e9; for (let i = 0; i < na; i++) { const s = a[i * 2] * tx + a[i * 2 + 1] * tz; if (s < a0) a0 = s; if (s > a1) a1 = s; } for (let i = 0; i < nb; i++) { const s = b[i * 2] * tx + b[i * 2 + 1] * tz; if (s < b0) b0 = s; if (s > b1) b1 = s; }
    const lo = H.lo = Math.max(a0, b0), hi = H.hi = Math.min(a1, b1); if (hi - lo < .004) return -9; const q = (hi - lo) / 32; A.fill(9e9); B.fill(-9e9);
    for (let k = 0; k < 2; k++) { const p = k ? b : a, m = k ? nb : na, F = k ? B : A; let s0 = p[m * 2 - 2] * tx + p[m * 2 - 1] * tz, d0 = p[m * 2 - 2] * nx + p[m * 2 - 1] * nz; for (let i = 0; i < m; i++) { const s = p[i * 2] * tx + p[i * 2 + 1] * tz, d = p[i * 2] * nx + p[i * 2 + 1] * nz, l = Math.min(s, s0), h = Math.max(s, s0); if (h >= lo && l <= hi) for (let j = Math.max(0, Math.ceil((l - lo) / q - 1e-4)), e = Math.min(32, Math.floor((h - lo) / q + 1e-4)); j <= e; j++) { const y = h - l < 1e-6 ? d : d0 + (d - d0) * Math.max(0, Math.min(1, (lo + j * q - s0) / (s - s0))); if (k ? y > F[j] : y < F[j]) F[j] = y; } s0 = s; d0 = d; } }
    let best = -9; for (let j = 0; j < 33; j++) if (B[j] > -1e9 && A[j] < 1e9 && B[j] - A[j] > best) best = B[j] - A[j]; return best;
  }
  // the way out: along one of the sides of either body, the shortest; the one of the step before stays as long as it is not much longer, and a blow keeps its own
  apart(who, x, z, vx, vz) {
    { const S = Damage.shape(who.type), O = this.D.shape, dx = x - G.X, dz = z - G.Z, gx = -Math.sin(who.yaw), gz = -Math.cos(who.yaw), c = Math.abs(gx * G.fx + gz * G.fz), n = Math.abs(gx * G.fz - gz * G.fx), l = O.l + .02, w = O.w + .02; if (Math.abs(dx * G.fx + dz * G.fz) > l + S.l * c + S.w * n || Math.abs(dz * G.fx - dx * G.fz) > w + S.l * n + S.w * c || Math.abs(dx * gx + dz * gz) > S.l + l * c + w * n || Math.abs(dz * gx - dx * gz) > S.w + l * n + w * c) return; } // the two boxes do not even touch
    const H = this.hull(who, x, z, vx, vz, false), { fx, fz } = G, gx = -Math.sin(who.yaw), gz = -Math.cos(who.yaw), was = who === H.last && this.time - H.t < .1; let best = 9, bx = 0, bz = 0, blow = null; for (const g of this.meet) if (g.on && g.T && g.who === who) blow = g;
    for (let i = 0; i < 9; i++) { const k = i >> 1, f = i & 1 ? -1 : 1; let nx = f * (k === 0 ? fx : k === 1 ? -fz : k === 2 ? gx : -gz), nz = f * (k === 0 ? fz : k === 1 ? fx : k === 2 ? gz : gx); if (i === 8) { if (!blow) break; nx = blow.nx; nz = blow.nz; } let d = this.clear(H, nx, nz); if (d <= 0) return; if (i === 8 || was && nx * H.n[0] + nz * H.n[1] > .96) d -= .08; if (d < best) { best = d; bx = nx; bz = nz; } }
    H.last = who; H.t = this.time; H.n[0] = bx; H.n[1] = bz; best = this.clear(H, bx, bz) - .07 * this.slim; if (best <= 0) return; const { A, B, lo, hi } = H, q = (hi - lo) / 32; let j0 = 33, j1 = -1; for (let j = 0; j < 33; j++) if (B[j] - A[j] > 0) { j0 = Math.min(j0, j); j1 = Math.max(j1, j); }
    const half = (j0 + j1) / 2; for (let k = 0; k < 2; k++) { let i = -1, d = 0; for (let j = k ? Math.floor(half) + 1 : j0; j <= (k ? j1 : half); j++) if (B[j] - A[j] > d) { d = B[j] - A[j]; i = j; } if (i < 0) continue; d -= .07 * this.slim; if (d <= 0) continue; const s = lo + i * q, e = (A[i] + B[i]) / 2, px = -bz * s + bx * e, pz = bx * s + bz * e, nu = -fz * bx + fx * bz, nw = fx * bx + fz * bz; this.touch(-fz * px + fx * pz + nu * G.R, fx * px + fz * pz + nw * G.R, nu, nw, d, vx, vz, who, G.what); G.C[G.n - 1].hull = true; }
  }

  // a wheel goes over a kerb: a small push back at that corner, and the rim is tugged round with it
  kerb(w, up, x, y, z, nx, nz, vx, vz, rx, ry, rz) {
    const l = Math.hypot(nx, nz); if (l < .02 || this.time - (w.kerbed || -9) < .2) return; nx /= l; nz /= l; const vn = Math.abs(vx * nx + vz * nz), v = up ? vn : vn * .4; if (v < .5) return; w.kerbed = this.time;
    const dv = up ? Math.min(.35, .03 * vn) : 0; if (up) { const j = this.m * dv; this.imp(nx * j, 0, nz * j, rx, ry, rz); if (w.front) this.pull_(-Math.sign(w.x), vn / 12); }
    if (this.D) { const high = Math.abs(this.gh(x + nx * .55, z + nz * .55) - this.gh(x - nx * .55, z - nz * .55)), k = Math.max(0, Math.min(1, (high - .02) / .10)), s = Math.abs(vz * nx - vx * nz); this.D.kerb(this.wheels.indexOf(w), (up ? v + .15 * s : v) * k * (w.front === this.speed > 0 ? 1 : .75) /* the second pair comes to it unloaded */, k > .8 && s > 4 && vn < .35 * s ? s : 0); } // a dropped kerb is no blow
    this.note(WHAT[9], null, x, y, z, nx, nz, v, dv, Math.abs(vz * nx - vx * nz), w.x < 0 ? 'left' : 'right').on = false;
  }

  pull_(side, k) { this.tugV += Math.max(-1, Math.min(1, side)) * Math.min(1, k) * 1.2; this.tugV = Math.max(-1.2, Math.min(1.2, this.tugV)); } // the rim is tugged round, 12 degrees at most: + to the left

  // One line in the book of knocks. v: closing speed, dv: what it does to the car
  note(what, who, x, y, z, nx, nz, v, dv, slide, side) {
    const k = this.knocks[this.knock % 8]; k.t = this.time; k.x = x; k.y = y; k.z = z; k.nx = nx; k.nz = nz; k.v = v; k.dv = dv; k.slide = slide; k.dur = 0; k.press = k.give = k.pulse = k.energy = 0; k.on = true; k.what = what; k.who = who; k.side = side; k.id = ++this.knock; return k;
  }

  // The contacts of this step, sorted by what is touched: each such meeting has a history, so that a touch is one knock and not sixty.
  // A blow (g.T > 0) is settled at the first touch: its direction, its levers on both bodies, how much speed it takes and how long. From then on it is carried out as one pulse of force (PULSE), in every step the
  // same push on both, with friction along the surface; what the outlines do meanwhile does not matter, no second meeting with the same thing begins, and nothing is pushed out by hand.
  // Bumper and wall give a few centimetres, the metal up to half a metre and more: over that way the car is stopped (a tenth of a second, at a parking tap as at 35 mph), then it comes back
  // with a part of its speed: three tenths at walking pace, a seventh from 30 mph on, as measured (docs/damage.md, data/out_feel_crash.md). After that it lies still against the thing or slides along it.
  meetings(NC, dt) {
    const { fx, fz } = G, C = G.C, m = this.m, I = this.I[1], M = this.meet; for (const g of M) if (g.on) { g.age += dt; g.max = 0; g.sum = 0; }
    for (let q = 0; q < NC; q++) {
      const c = C[q], wx = this.p[0] + c.rx, wz = this.p[2] + c.rz; let g = null, free = null; for (const h of M) if (h.on && h.T && h.who === c.who && (c.who || Math.hypot(wx - h.hx, wz - h.hz) < 1.3)) g = h; if (g) { g.seen = 0; c.g = g; continue; } // still the same blow
      for (const h of M) { if (h.on) { if (h.who === c.who && h.nx * c.nx + h.nz * c.nz > .7) { g = h; break; } } else if (!free) free = h; }
      if (!g) { g = free; if (!g) { g = M[0]; for (const h of M) if (!h.T && (g.T || h.seen > g.seen)) g = h; } g.on = true; g.T = 0; g.who = c.who; g.what = c.what; g.age = 0; g.phase = g.turn = 0; g.give = 0; g.vin = 0; g.back = 0; g.max = 0; g.sum = 0; g.rec = g.b = null; g.deep = .03; g.nx = c.nx; g.nz = c.nz; }
      g.seen = 0; c.g = g; if (-c.vn >= g.max) { g.max = -c.vn; g.rx = c.rx; g.rz = c.rz; g.nx = c.nx; g.nz = c.nz; g.nu = c.nu; g.nw = c.nw; g.vx = c.vx; g.vz = c.vz; g.what = c.what; g.px = c.px; g.pz = c.pz; g.dep = c.dep; }
    }
    for (const g of M) {
      if (!g.on) continue; if (g.T) { g.seen = 1e-9; continue; } if (g.seen > .15) { g.on = false; if (g.rec) g.rec.on = false; g.rec = g.who = null; continue; } if (g.seen > 0) { g.seen += dt; continue; } g.seen = 1e-9;
      const fresh = g.age === 0, again = !fresh && g.max > .35 && (g.max > g.back + .3);
      if (!fresh && !again) continue; let v = g.max; g.vin = Math.max(v, .05); g.phase = 2; g.give = g.way = g.gone = g.lap = 0; g.held = false; g.b = null; g.deep = springs(v); g.back = v < .15 ? 0 : bounce(v, g.who);
      if (v < .12) continue; // too light to tell of
      // where the blow goes through: a face that lies flat against another is stopped in the middle of what they share, not at the corner that touched a moment earlier
      const wx = this.p[0] + g.rx, wz = this.p[2] + g.rz, L = this.D ? this.meet_(g, wx, wz) : null; if (L && this.C.b) { // the direction of the push, and how fast they close along it
        const C = this.C, ux = this.v[0] + this.o[1] * g.rz - g.vx, uz = this.v[2] - this.o[1] * g.rx - g.vz; L.facing(C); const s = -(ux * C.nx + uz * C.nz); if (s > .12) { v = s; g.nx = C.nx; g.nz = C.nz; g.nu = -fz * g.nx + fx * g.nz; g.nw = fx * g.nx + fz * g.nz; g.vin = v; g.deep = springs(v); g.back = bounce(v, g.who); C.sx = -ux - v * g.nx; C.sz = -uz - v * g.nz; } else { C.nx = g.nx; C.nz = g.nz; }
      }
      const mid = L ? L.centre(this.C) : 0, qx = g.rx - g.nz * mid, qz = g.rz + g.nx * mid;
      const rn = qz * g.nx - qx * g.nz, own = 1 / (1 / m + rn * rn / I), small = g.who && SMALL.test(g.who.type) && g.who.type !== 'moped' /* nobody sits on that one: it is knocked away by its weight */, W = small || !g.who ? 0 : this.w.mass && this.w.mass(g.who.type) || MASS[g.what], e = g.back / v, long = W ? (g.who.len || (this.w.long && this.w.long(g.who.type)) || 4.7) ** 2 * .083 + .3 : 1, arm = W ? (this.p[2] + qz - g.who.z) * g.nx - (this.p[0] + qx - g.who.x) * g.nz : 0, T = W ? 1 / (1 / W + arm * arm / (W * long)) : 0 /* struck at a corner it turns away, and so weighs less */, me = W ? own * T / (own + T) : own, dv = (1 + e) * v * me / m, sx = this.v[0] + this.o[1] * g.rz, sz = this.v[2] - this.o[1] * g.rx;
      if (g.rec) g.rec.on = false; g.age = 0; g.ran = 0; if (g.what === 0 && this.w.glass && this.w.glass(wx, wz)) g.what = 1;
      g.rec = this.note(WHAT[g.what], g.who, wx, this.p[1] - this.ride + .5, wz, g.nx, g.nz, v, dv, Math.abs(sz * g.nx - sx * g.nz), Math.abs(g.nw) > Math.abs(g.nu) ? g.nw < 0 ? 'front' : 'rear' : g.nu > 0 ? 'left' : 'right');
      if (L) { const C = this.C, s = small ? (this.w.mass && this.w.mass(g.who.type) || 100) : 0; { C.v = v; g.rec.energy = C.energy = .5 * me * v * v * (1 - e * e) * (small ? s / (s + own) : 1); L.clash(C); const x = this.p[0] + qx, z = this.p[2] + qz; g.rec.give = g.give = Math.min(2, this.room(C.a, C.A, x, z, g.nx, g.nz) + (C.b ? this.room(C.b, C.B, x, z, -g.nx, -g.nz) : 0)); if (C.b && W) { const q = g.who, on = this.bodies.find(b => b.who === q), x_ = on ? on.x : q.x, z_ = on ? on.z : q.z, was = this.clear(this.hull(q, x_, z_, 0, 0, false), g.nx, g.nz), d = this.clear(this.hull(q, x_, z_, 0, 0, true), g.nx, g.nz); if (was > -8.9) g.dep = Math.max(0, was); /* so far they stand in one another when the touch is noticed: the car is set back by that, below */ if (d > -8.9) g.rec.give = g.give = Math.max(0, Math.min(2, Math.min(g.dep, v * dt) - d)); } } } // before the speeds change
      const C_ = W && this.D && this.C.b; g.hold = .03 + .37 * Math.max(0, Math.min(1, (Math.hypot(this.C.sx, this.C.sz) - 1) / 4)); /* a flank that runs past takes the nose along; two noses that only turn slip off each other */ g.e = e; g.form = g.what === 2 || g.what === 3 ? 1 : 0; g.reach = reach(g.form, e); g.T = Math.max(g.give > .03 ? .05 : .016, Math.min(C_ && this.H.hi - this.H.lo < 1 ? .09 /* two corners slip past each other before all their metal is used up */ : .18, ((C_ ? ROOM /* two that fold into each other: a hand's thickness */ : g.deep) + g.give) / (g.reach * v))); /* over the way the metal gives and springs back */ g.t = this.D ? -.5 * dt : 0; /* the speed of a step is that of its middle: so the way comes out right. A car that cannot fold has none to give */ g.phase = 0; g.qx = qx; g.qz = qz; g.hx = this.p[0] + qx; g.hz = this.p[2] + qz; g.rec.pulse = g.T; if (W && this.w.shoved && !g.who.bike) { g.b = this.body(g.who, W, long); g.ax = g.hx - g.who.x; g.az = g.hz - g.who.z; }
      { const k = Math.min(g.dep, v * dt); this.p[0] += g.nx * k; this.p[2] += g.nz * k; } // it touched some moment within this step: back to there, or it would begin its fold a hand's breadth inside the wall
      if (g.give > .03 && !g.who && (g.what === 2 || g.what === 3) && g.px !== undefined) { const x = g.px - G.X, z = g.pz - G.Z; g.held = true; g.hu = -fz * x + fx * z; g.hw = fx * x + fz * z; g.au = g.nu; g.aw = g.nw; } // a post digs its groove straight in and is held by it: it does not slip round the corner of the bumper
      this.jar = Math.max(this.jar, Math.min(1, (dv - .3) / 2.5)); this.daze = Math.max(this.daze, Math.min(1, (dv - 1.5) / 5)); /* for the better part of a second after a hard blow nobody and nothing catches the turn it gave */ if (g.nw < -.3) this.pull_(-(g.rz * -fx - g.rx * -fz) / .9, dv / 4); if (g.nw * this.gear < -.3) this.bump = this.time; if (g.nw < -.3 && this.gear > 0 && dv > 1) this.smash = this.time;
      if (g.who && this.w.struck) { const q = g.who, ax = q.vx, az = q.vz; this.w.struck(q, W ? (1 + e) * v * me / W : 0, g.nx, g.nz, wx, wz, !!g.b); void ax; void az; }
    }
    for (const g of M) if (g.on && !g.b && g.who) for (const b of this.bodies) if (b.who === g.who && this.time - b.t < 1) g.b = b; // struck a moment ago, now touched elsewhere
    // what the outlines say counts for all but the blows, and each blow is one contact of its own
    let n = 0; for (let q = 0; q < NC; q++) { const c = C[q]; if (c.g.T) { const g = c.g; if (!c.hull || c.dep < .02 || g.t < 0) continue; const u = Math.max(0, nears(g)), d = c.dep - (g.gone >= 1 ? 0 : u * dt) /* the metal of this step has not folded yet */, over = d - g.gone * ROOM; c.full = true; if (over > 0) g.lap = Math.max(g.lap, over); c.go = -Math.max(0, FULL - d) / .02 - (g.gone >= 1 ? 0 : 1) * u * Math.max(0, 1 - Math.max(0, over) / .04); /* as fast as the metal folds, and what is left of the room */ } else c.go = 0; C[q] = C[n]; C[n++] = c; }
    for (const g of M) {
      if (!g.on || !g.T) continue; const q = g.who; if (q && q.vx !== undefined) { g.vx = q.vx; g.vz = q.vz; }
      const c = C[n] || (C[n] = this.blank()); n++; c.rx = g.qx; c.rz = g.qz; c.nx = g.nx; c.nz = g.nz; c.nu = g.nu; c.nw = g.nw; c.dep = 0; c.vx = g.vx; c.vz = g.vz; c.vn = 0; c.j = c.k = 0; c.who = q; c.what = g.what; c.g = g; c.hull = c.full = false;
      g.t += dt; c.go = -nears(g);
    }
    return n;
  }

  folds(g, f) {
    if (this.D) { if (this.D.wait.length) this.stand(this.D.at); this.D.give(f); }
    const q = g.who, D = q && q.dmg; if (!D) return; if (D.wait.length) { const A = D.at, b = g.b; A.x = q.x; A.z = q.z; A.yaw = q.yaw; if (q.vx !== undefined) { A.vx = q.vx + (b ? b.dx : 0); A.vz = q.vz + (b ? b.dz : 0); } } D.give(f);
  }
  // The other one in a blow, as a body with a mass of its own: what our car loses it gets, in the same step
  body(who, W, long) {
    let b = null; for (const q of this.bodies) if (q.who === who) b = q; if (!b) { b = this.bodies[0]; for (const q of this.bodies) if (q.t < b.t) b = q; b.who = who; b.t = -9; } if (this.time - b.t > .3) { b.w = 0; b.yaw = who.yaw; b.seen = this.time; b.old = false; }
    b.t = this.time; b.iW = 1 / W; b.iI = 1 / (W * long); return b;
  }

  // The body outline (a box with rounded corners) against walls, posts and other vehicles.
  walls(ox, oz, dt = 1 / 120) {
    this.head(HF); const f = HF, l = Math.hypot(f[0], f[2]) || 1, fx = f[0] / l, fz = f[2] / l, X = this.p[0] + fx * AFT, Z = this.p[2] + fz * AFT, v = this.v, o = this.o, W = this.w;
    G.fx = fx; G.fz = fz; G.R = this.round; 
    // Wedged in and trying to get out, foot down, wheels over, for the better part of a second: then the car makes itself a hand's breadth smaller, does not rub, and shuffles round the way the wheels point
    { let on = false; for (const g of this.meet) if (g.on) on = true; const as = Math.hypot(v[0], v[2]), way = this.gear * this.sn; this.pent = on && as < .35 && Math.abs(this.motor) > 1200 ? Math.min(1.8, this.pent + dt) : Math.max(0, this.pent - dt * .7); const k = Math.max(0, Math.min(1, (this.pent - .7) / .6)) * Math.max(0, Math.min(1, (Math.abs(this.sn) - .2) / .3)); this.slim += (k - this.slim) * Math.min(1, dt * 5); if (k > 0 && as < 1) o[1] += (way * .45 - o[1]) * Math.min(1, dt * 25) * k; }
    G.hx = this.half[0] - G.R - .07 * this.slim; G.hz = this.half[1] - G.R - .07 * this.slim; G.X = X; G.Z = Z; G.best.fill(9); G.nl = 0; G.n = 0; this.hit *= .9;
    // walls and posts do not move, so the ones close by are only looked up again after the car has moved a metre
    let N = this.close; if (!N || Math.hypot(X - N.x, Z - N.z) > 1) { const S = new Set(), T = new Set(), q = 4.6; if (W.near) W.near(X, Z, s => { if (Math.min(s[0], s[2]) < X + q && Math.max(s[0], s[2]) > X - q && Math.min(s[1], s[3]) < Z + q && Math.max(s[1], s[3]) > Z - q) S.add(s); }); if (W.nearPosts) W.nearPosts(X, Z, s => { if (Math.abs(s[0] - X) < q + s[2] && Math.abs(s[1] - Z) < q + s[2]) T.add(s); }); N = this.close = { x: X, z: Z, seg: [...S], post: [...T] }; }
    const my = this.D && Math.hypot(v[0], v[2]) > .5 && this.time > this.mir ? this.D : null; if (my) for (let k = 0; k < 2; k++) { const u = k ? 1.02 : -1.02, w = .68; MIR[k * 2] = X - fz * u + fx * w; MIR[k * 2 + 1] = Z + fx * u + fz * w; } // where the mirrors stand out
    G.who = null; for (const s of N.seg) { G.what = s[4] || 0; if (my) for (let k = 0; k < 2; k++) { const u = k ? .9 : -.9, ax = X - fz * u + fx * .68, az = Z + fx * u + fz * .68, mx = MIR[k * 2], mz = MIR[k * 2 + 1]; if (side(s[0], s[1], s[2], s[3], ax, az) * side(s[0], s[1], s[2], s[3], mx, mz) < 0 && side(ax, az, mx, mz, s[0], s[1]) * side(ax, az, mx, mz, s[2], s[3]) < 0) this.mirror(k, null, 'wall'); } this.line(s[0], s[1], s[2], s[3], 0, 0, 0, true); }
    for (const s of N.post) { G.px = s[0]; G.pz = s[1]; G.what = s[3] === undefined ? 2 : s[3]; if (my) for (let k = 0; k < 2; k++) if (Math.hypot(s[0] - MIR[k * 2], s[1] - MIR[k * 2 + 1]) < s[2] + .05) this.mirror(k, null, WHAT[G.what]); this.point(s[0], s[1], s[2], 0, 0, false); }
    G.px = G.pz = undefined;
    // other vehicles come as rows of circles: neighbours in a row are joined, so the side is flat to slide along
    if (W.others) { G.ar = -1; G.dt = dt; W.others(X, Z, this.circle || (this.circle = (x, z, r, vx = 0, vz = 0, who = null) => { if (who !== G.who || G.ar < 0) { G.who = who; G.dx = G.dz = 0; if (who && who.x !== undefined) { if (who.x !== who.wasX || who.z !== who.wasZ) { who.wasX = who.x; who.wasZ = who.z; who.lag = 0; } if (who.lagT !== this.time) { who.lagT = this.time; who.lag = Math.min(4, who.lag + 1); } G.dx = vx * who.lag * G.dt; G.dz = vz * who.lag * G.dt; for (const b of this.bodies) if (b.who === who) { b.x = who.x + G.dx; b.z = who.z + G.dz; if (b.old) { b.yaw = who.yaw; b.seen = this.time; b.old = false; } else if (who.yaw !== b.yaw) { b.w = Math.max(-6, Math.min(6, (who.yaw - b.yaw) / Math.max(G.dt, this.time - b.seen))); b.yaw = who.yaw; b.seen = this.time; } else if (this.time - b.seen > .05) b.w = 0; /* how fast it really turns: it may be held */ } G.poly = this.D && who.type !== 'lrv' && !SMALL.test(who.type) && who.yaw !== undefined ? 1 : 0; } else G.poly = 0; const t = who ? who.type : ''; G.what = t === 'lrv' ? 8 : TRUCK.test(t) ? 7 : VAN.test(t) ? 6 : SMALL.test(t) ? 2 : 5; } x += G.dx; z += G.dz; /* the traffic moves once a picture, the car many times: here it stands where it is by now */ if (this.D && this.time > this.mir) for (let k = 0; k < 2; k++) if (who && Math.hypot(x - MIR[k * 2], z - MIR[k * 2 + 1]) < r + .03) this.mirror(k, who, WHAT[G.what]); if (G.poly) { if (G.poly === 1) { G.poly = 2; this.apart(who, who.x + G.dx, who.z + G.dz, vx, vz); } G.ar = r; return; } this.point(x, z, r, vx, vz, false); if (G.ar === r && Math.hypot(x - G.ax, z - G.az) < 2 * r + .3) this.line(G.ax, G.az, x, z, r, vx, vz, false); G.ax = x; G.az = z; G.ar = r; })); }
    for (let i = 0; i < G.nl; i++) { const q = G.late[i]; if (G.best[q.c] > q.d + .02) this.touch(q.u, q.w, q.nu, q.nw, q.dep, q.vx, q.vz, q.who, q.what); } // skip joints of a wall that the corner is already sliding along
    const C = G.C, NC = this.meetings(G.n, dt); let rub = 0, ram = false; const ease = (1 - this.slim) * (1 - .75 * Math.max(0, 1 - Math.hypot(v[0], v[2]) / 3) * Math.min(1, Math.abs(this.motor) / 2500)); /* getting away again: whoever is on the gas at a crawl does not stay stuck to a wall by friction */
    if (NC) {
      const m = this.m, I = this.I[1], v0 = v[0], v1 = v[2], o1 = o[1], quick = v0 * v0 + v1 * v1 > 2; let px = 0, pz = 0; // quick: after a blow the two go on rubbing and pushing each other, by the same law; at a crawl leant() sees to it
      for (let n = 0; n < 8; n++) for (let q = 0; q < NC; q++) {
        const c = C[q], T = c.g.T && !c.full, b = c.g.T || quick && c.g.b && c.g.b.who === c.who ? c.g.b : null, tx = -c.nz, tz = c.nx, ax = T || !b ? c.g.ax : this.p[0] + c.rx - b.x, az = T || !b ? c.g.az : this.p[2] + c.rz - b.z, w = b ? b.w + b.dw : 0, ux = v[0] + o[1] * c.rz - c.vx - (b ? b.dx + w * az : 0), uz = v[2] - o[1] * c.rx - c.vz - (b ? b.dz - w * ax : 0);
        const rn = c.rz * c.nx - c.rx * c.nz, rt = c.rz * tx - c.rx * tz, an = az * c.nx - ax * c.nz, at = az * tx - ax * tz, kn = 1 / (1 / m + rn * rn / I + (b ? b.iW + an * an * b.iI : 0)), kt = 1 / (1 / m + rt * rt / I + (b ? b.iW + at * at * b.iI : 0));
        let j = (c.go - ux * c.nx - uz * c.nz) * kn; j = Math.max(c.j + j, 0) - c.j; c.j += j; let k = -(ux * tx + uz * tz) * kt; const lim = (c.g.held && T ? 1 : c.g.b ? c.g.T ? c.g.hold : .3 : RUB[c.what] * ease) * c.j; k = Math.max(-lim, Math.min(lim, c.k + k)) - c.k; c.k += k;
        const jx = c.nx * j + tx * k, jz = c.nz * j + tz * k; v[0] += jx / m; v[2] += jz / m; o[1] += (c.rz * jx - c.rx * jz) / I; if (b) { b.dx -= jx * b.iW; b.dz -= jz * b.iW; b.dw -= (az * jx - ax * jz) * b.iI; }
        if (n < 4 && !T) { const g = c.g, s = c.full ? c.dep - .05 - px * c.nx - pz * c.nz : c.dep - Math.max(.004, Math.min(c.hull ? .05 : g.deep + .01, c.dep - .004)) - px * c.nx - pz * c.nz; if (s > 0) { px += c.nx * s * .8; pz += c.nz * s * .8; } } // in the first moment the bumper gives; what is left of it afterwards goes at half a metre per second
      }
      let blow = false, full = false; for (let q = 0; q < NC; q++) { if (C[q].g.T) blow = true; if (C[q].full) full = true; }
      const pl = Math.hypot(px, pz), most = blow ? full ? .02 : .01 : .04, pk = pl > most ? most / pl : 1; /* never a leap */ this.p[0] += px * pk; this.p[2] += pz * pk;
      for (let q = 0; q < NC; q++) { const c = C[q], g = c.g; g.sum += c.j / m / dt; if (c.nw * this.gear < -.93 && c.j > 0 && Math.abs(this.sn) < .5 && !(c.who && this.w.leant && c.who.type !== 'lrv')) ram = true; }
      for (const g of this.meet) if (g.on && g.T) { // how far the metal has folded by now: as far as the two have come closer
        const u = nears(g), end = g.t >= g.T; if (u > 0) g.way += u * dt; const done = end ? 1 : Math.min(1, Math.max(g.way / (g.vin * g.T * g.reach), g.gone + g.lap / (g.give + ROOM))) /* a corner that swings in folds what it meets */, f = g.gone < 1 ? (done - g.gone) / (1 - g.gone) : 0; if (f > 0) { this.folds(g, f); g.gone = done; }
        g.lap = 0; if (end) { g.T = 0; g.phase = 2; g.seen = 2e-9; }
      }
      for (const b of this.bodies) if (b.who && (b.dx || b.dz)) { b.t = this.time; b.w = (b.w + b.dw) * (1 - dt * 2); this.w.shoved(b.who, b.dx, b.dz, b.dw); b.dx = b.dz = b.dw = 0; }
      const dx = v[0] - v0, dz = v[2] - v1, ahead = dx * fx + dz * fz, right = -dx * fz + dz * fx; if (blow) { this.shove[0] += right; this.shove[1] += ahead; this.shove[2] += o[1] - o1; }
      // The blow comes low, the weight wants to go on: the nose dips when it is stopped, the roof leans towards what the side runs into. After that it swings out on its own springs.
      // The first metre per second counts most: a parking tap nods by half a degree, 30 mph by four
      const big = Math.hypot(dx, dz), soft = Math.exp(-this.blow / 4.5) * (big > .01 ? 4.5 * (1 - Math.exp(-big / 4.5)) / big : 1), hard = Math.max(0, Math.min(1, this.blow / 2 - 1.5)), P = ahead * .22 * (soft + .30 * hard), Q = right * .75 * (soft + .10 * hard); /* and a hard one lifts the tail */ o[0] += -fz * P - fx * Q; o[2] += fx * P - fz * Q; this.blow += big;
    }
    for (const g of this.meet) { const k = g.rec; if (!g.on) continue; if (g.seen > 1e-6) { if (k) k.press = 0; continue; } g.seen = 1e-6; const wx = this.p[0] + g.rx, wz = this.p[2] + g.rz, sx = v[0] + o[1] * g.rz, sz = v[2] - o[1] * g.rx, sl = Math.abs(sz * g.nx - sx * g.nz); if (k) { k.dur = this.time - k.t; k.x = wx; k.z = wz; k.y = this.p[1] - this.ride + .5; k.nx = g.nx; k.nz = g.nz; k.slide = sl; k.press += (g.sum - k.press) * Math.min(1, dt * 40); } if (g.who && g.phase === 2 && g.sum > 1 && this.w.leant && !(g.b && g.b.who === g.who && v[0] * v[0] + v[2] * v[2] > 2)) { const W = this.w.mass && this.w.mass(g.who.type) || MASS[g.what] || 1900; this.w.leant(g.who, Math.min(14000, g.sum * this.m) / W, g.nx, g.nz, wx, wz, dt); } if (!k && sl > .5 && g.sum > .1) { g.rec = this.note(WHAT[g.what], g.who, wx, this.p[1] - this.ride + .5, wz, g.nx, g.nz, g.max, 0, sl, Math.abs(g.nw) > Math.abs(g.nu) ? g.nw < 0 ? 'front' : 'rear' : g.nu > 0 ? 'left' : 'right'); } rub = Math.max(rub, Math.min(1, sl / 6) * Math.min(1, g.sum / 2 + .25)); if (this.D && sl > .4 && g.sum > .2) { g.ran += sl * dt; if (g.ran > .05 + sl * .04) { const L = this.meet_(g, wx, wz); if (L) L.graze(this.C, g.ran, Math.min(20, g.sum)); g.ran = 0; } } }
    this.blow *= 1 - Math.min(1, dt * 6); this.jar = Math.max(0, this.jar - dt * 2.4); this.daze = Math.max(0, this.daze - dt * 1.4); this.tugV += (-900 * this.tug - 21 * this.tugV) * dt; this.tug += this.tugV * dt; this.against += ((ram && Math.hypot(v[0], v[2]) < 1 ? 1 : 0) - this.against) * Math.min(1, dt * 9);
    this.scrape += (rub - this.scrape) * Math.min(1, dt * (rub > this.scrape ? 40 : 14));
    if (ox !== undefined && N.seg.length) { // last resort: the middle of the car may never cross a wall
      const x = this.p[0], z = this.p[2]; let cross = false; for (const q of N.seg) { const a = q[0], b = q[1], c = q[2], d = q[3], k = side(a, b, c, d, ox, oz), n = side(a, b, c, d, x, z), g = side(ox, oz, x, z, a, b), h = side(ox, oz, x, z, c, d); if (k * n < 0 && g * h < 0) cross = true; }
      if (cross) { this.p[0] = ox; this.p[2] = oz; v[0] *= -.1; v[2] *= -.1; }
    }
    const B = W.bounds; if (B) for (let i = 0; i < 3; i += 2) for (const e of [-1, 1]) { const at = e < 0 ? B[i] + 5 : B[i + 1] - 5; if ((this.p[i] - at) * e <= 0) continue; this.p[i] = at; const u = v[i] * e; if (u > 0) { if (u > .4) this.note('edge', null, this.p[0], this.p[1], this.p[2], i ? 0 : -e, i ? -e : 0, u, u, Math.abs(v[2 - i]), 'front').on = false; this.shove[1] -= i ? e * fz * u : e * fx * u; v[i] = 0; } }
  }
}
Car.HOLD = HOLD; Car.PLOW = PLOW;  Car.SUS = SUS; Car.TAIL = TAIL; Car.lock = v => Math.min(.51, Math.atan(WB * 13.6 / Math.max(v * v, 1)) + .045 * Math.min(1, Math.abs(v) / 12)); // angle of the front wheels with the thumb right over: the tightest line the tyres can hold at this speed
return Car; })();
if (typeof module !== 'undefined') module.exports = Car;
