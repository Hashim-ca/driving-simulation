// Wear: what the years on the street have done to each car. One paint, one draw a type, and yet no two cars alike.
//
//   Wear.give(type, seed, rough, how)  the numbers of one car (NUM of them), thrown once: seed 0..1, rough 0..1 how rough its street is, how: 'drives' | 'stands' | 'clean'
//   Wear.of(s)                         the same for a vehicle of sim.js: {type, col, x, z, rough}, v if it drives
//   Wear.fit(material, dev)            teaches an instanced car material to read them (look.js makes the material, main.js hands the numbers over)
//   Wear.format(dev)                   what lies in the buffer for each car: the matrix with the paint in its last row, as ever, and one row more
//   Wear.VS, Wear.FS, Wear.GLASS       shader code for look.js
//
// The four numbers of a car are packed whole numbers, so that one row is enough:
//   0  dirt + 64 fade + 4096 dust, each 0..63      1  a number between 0 and 1 that shifts all patterns
//   2  odd panel + 32 its paint + 256 dents + 1024 rims + 8192 tyres (1 to 4 flat, 5 and 6 a wheel off and a jack, 7 the front smashed) + 65536 rust + 262144 kind of number plate + 2097152 what is written on it      3  PARTS: which optional parts of the model are there + 16384 times three digits of the plate
// A model says in the alpha of its points what they are (models/cars.py): 255 less the number of the panel for paint, 44 to 58 for dull parts, 51 being the plain ones. 3 black glass (hard, nothing behind it), 5 a pane one looks through
const Wear = { NUM: 4, ROW: 20 };
// ROW: numbers a car takes in the fleet's buffers. main.js writes them, sky.js reads them for the shade under the cars
 if (typeof window !== 'undefined') window.Wear = Wear;
{
  const PARTS = Wear.PARTS = {
    bareFL: 1, bareFR: 2, bareRL: 4, bareRR: 8, // wheels without their cover
    boot: 16, bag: 32, rack: 64, load: 128, ticket: 256, hang: 512, stickers: 1024, cover: 2048, leaves: 4096, lost: 8192, // lost: no front bumper
  };
  const PANEL = Wear.PANEL = { bonnet: 1, boot: 2, front: 4, rear: 5, wingL: 6, wingR: 7, doorFL: 8, doorFR: 9, doorRL: 10, doorRR: 11 };

  // ---------- the dice
  // what each kind of car has behind it: [fade from, to, dirt from, to]. Whatever is not named is a working vehicle of middle age
  const LIFE = {
    robotaxi: [0, 0, .05, .16], robovan: [0, 0, .05, .16], shuttle: [0, 0, .05, .16],
    cross: [0, .10, .08, .55], sedan: [0, .12, .08, .55], suv: [0, .16, .10, .60], hatch: [0, .18, .10, .60], boxy: [0, .18, .12, .65], pickup: [0, .20, .15, .75], van: [0, .25, .20, .80],
    oldsuv: [.08, .62, .15, .75], oldsedan: [.18, .95, .18, .85], oldhatch: [.15, .85, .18, .85], oldpickup: [.25, .95, .25, .95], oldvan: [.25, .90, .25, .95], oldestate: [.35, 1, .22, .85],
  };
  const OTHER = [.05, .45, .15, .70];
  const mix = (a, b, t) => a + (b - a) * t, bit = v => v - Math.floor(v), whole = v => Math.max(0, Math.min(63, Math.round(v * 63)));
  Wear.give = (type, seed, rough = .4, how = 'stands', tree = false) => {
    let s = Math.floor(seed * 2147483000) % 2147483646 + 1;
    const dice = () => (s = s * 48271 % 2147483647) / 2147483647; dice(); dice();
    const [f0, f1, d0, d1] = LIFE[type] || OTHER, old = /^old/.test(type), stands = how === 'stands';
    let fade = mix(f0, f1, Math.pow(dice(), 1.9 - rough)), dirt = mix(d0, d1, Math.pow(dice(), 2.0 - rough));
    let dust = stands ? Math.pow(dice(), 2.8 - 1.5 * rough) * mix(.55, 1, rough) : .25 * dice() * dirt;
    let odd = 0, tint = 0, dent = 0, rim = 0, flat = 0, rust = 0, parts = 0; const seldom = p => dice() < p;
    if (how === 'clean') { fade = 0; const fleet = /^(robo|shuttle)/.test(type); dirt = fleet ? .18 + .22 * dice() : .06 + .08 * dice(); dust = fleet ? .04 + .10 * dice() : 0; } // washed at the depot every other night: a film of the road low down, no more
    else {
      const hurt = (old ? .30 : .13) + .22 * rough; if (seldom(hurt)) dent = seldom(.62) ? 1 : seldom(.8) || !old ? 2 : 3;
      if (old) {
        if (seldom(.09 + .10 * rough)) { odd = [1, 2, 4, 6, 7, 8, 9, 10, 11][Math.floor(dice() * 9)]; tint = 1 + Math.floor(dice() * 6); }
        if (fade > .5 && seldom(.28)) rust = 1 + Math.floor(dice() * 2.2 * fade); rim = Math.floor(dice() * 4);
        for (const b of [1, 2, 4, 8]) if (seldom(.10 + .10 * rough)) parts |= b; if (seldom(.05)) parts |= 15;
        if (seldom(.30)) parts |= PARTS.stickers;
      } else rim = seldom(.25) ? 1 : 0;
      const work = /van$|pickup$/.test(type); if (seldom(work ? .38 : old ? .12 : .08)) parts |= PARTS.rack; if (parts & PARTS.rack && seldom(work ? .65 : .45)) parts |= PARTS.load;
      if (stands) {
        seldom(.05); /* it once put a ticket on every twentieth: now they lie where the city writes them, see beats.js */ if (type === 'oldsedan' && rough > .3 && seldom(.03)) parts |= PARTS.cover;
        // forgotten for months: leaves at the wheels, dust thick enough to write in, sometimes a flat tyre, a boot, a bag for a window, a bumper that hangs. None where the street is smart
        if (seldom((old ? .27 : .02) * Math.max(0, rough - .25) * 1.6)) {
          dust = .75 + .25 * dice(); dirt = Math.max(dirt, .6); const w = dice(); if (old) parts |= PARTS.leaves;
          if (w < .28 || !old) flat = 1 + Math.floor(dice() * 4); else if (w < .31) flat = 5 + Math.floor(dice() * 2); else if (w < .521 /* .54 with 980 cars at the kerb; now there are 1067, and no more break-ins for that */) parts |= PARTS.bag; else if (w < .72) parts |= dice() < .7 ? PARTS.hang : PARTS.lost; else if (w < .82) parts |= PARTS.boot | PARTS.ticket; else dent = 3;
        }
        if (/^old(sedan|hatch|suv)$/.test(type) && rough > .7 && seldom(.016)) { flat = 7; dent = 3; dust = Math.max(dust, .6); parts = parts & ~(PARTS.boot | PARTS.bag | PARTS.hang | PARTS.lost | PARTS.cover) | PARTS.leaves | PARTS.ticket; } // hit something, was left here, and has its notice
      }
    }
    // what is painted on it: 1 to 4 a firm's lettering, 5 a van one can live in, 6 and 7 somebody's tag
    const word = /van$/.test(type) && type !== 'stepvan' && type !== 'robovan' ? 1 : /pickup$/.test(type) ? .5 : 0, w8 = dice(), sign = !word ? 0 : type === 'oldvan' && stands && w8 < .20 * rough ? 5 : word === 1 && stands && w8 < (type === 'oldvan' ? .75 : .45) * rough ? 6 + (dice() * 2 | 0) : w8 > 1 - .5 * word ? 1 + (dice() * 4 | 0) : 0;
    const trade = /^(van|stepvan|boxtruck|garbage|coach|foodtruck|pickup|oldpickup|oldvan)$/.test(type), plate = trade && seldom(.8) ? 4 : old ? 1 : seldom(.09) ? 3 : 2;
    let own = dice(); while ((bit(own * 59 + .137 * 59) < .2) !== (tree && dust > .15)) own = dice(); // droppings, for the shader: only under trees
    return Float32Array.of(whole(dirt) + 64 * whole(fade) + 4096 * whole(dust), own, odd + 32 * tint + 256 * dent + 1024 * rim + 8192 * flat + 65536 * rust + 262144 * plate + 2097152 * sign, parts + 16384 * Math.floor(dice() * 999.99));
  };

  // Thrown from where a car stands, or from a count if it drives: the same parked car looks the same whenever one comes back
  const CLEAN = /^(robotaxi|robovan|shuttle|dock|kiosk|ebike|scooter)$/; let born = 0;
  const shaded = s => { const T = typeof Plants !== 'undefined' && Plants.trees; return !!T && T.some(t => t.h > 3 && Math.abs(t.x - s.x) < 4 && Math.abs(t.z - s.z) < 4); };
  Wear.of = s => s.link !== undefined ? Wear.give(s.type, bit(++born * .61803399 + s.col * .137), .35, CLEAN.test(s.type) ? 'clean' : 'drives') : Wear.give(s.type, bit(Math.abs(s.x * 12.9898 + s.z * 78.233) * 43.7585), s.rough, CLEAN.test(s.type) ? 'clean' : 'stands', shaded(s));

  // the row of a broken car: with a body of its own (bodies.js), and, from farther away or when all bodies are taken, the nearest that the shared model can show
  const mine = new Float32Array(4), like = new Float32Array(4); Wear.own = w => { mine.set(w); mine[0] += 262144; const p = mine[3] % 16384; for (const b of [PARTS.hang, PARTS.lost]) if (p & b) mine[3] -= b; /* its bumper is where damage.js has it */ return mine; };
  Wear.bumper = w => { const p = w[3] % 16384; return p & PARTS.lost ? 3 : p & PARTS.hang ? 2 : 0; };
  Wear.hurt = (w, D) => {
    like.set(w); if (D.whole) return like; const bits = (from, n) => Math.floor(like[2] / from) % n, S = D.shape, front = D.depth(0, -S.l, 1.2), deep = Math.max(front, D.depth(0, S.l, 1.2), D.depth(S.w, 0, 1.5), D.depth(-S.w, 0, 1.5)), dent = deep > .10 ? 3 : deep > .03 ? 2 : 0;
    if (dent > bits(256, 4)) like[2] += 256 * (dent - bits(256, 4)); if (!bits(8192, 8)) { let f = front > .25 ? 7 : 0; for (let i = 0; i < 4 && !f; i++) if (D.wheel[i].air < .4) f = i + 1; like[2] += 8192 * f; }
    const b = D.part[0] === 3 ? PARTS.lost : D.part[0] === 2 ? PARTS.hang : 0; if (b && !(like[3] % 16384 & b)) like[3] += b; return like;
  };

  // ---------- the buffer
  const LINES = () => [pc.SEMANTIC_ATTR11, pc.SEMANTIC_ATTR12, pc.SEMANTIC_ATTR14, pc.SEMANTIC_ATTR15, pc.SEMANTIC_ATTR13];
  Wear.format = dev => new pc.VertexFormat(dev, LINES().map(semantic => ({ semantic, components: 4, type: pc.TYPE_FLOAT32 })));

  // ---------- number plates. The model has a white board at a known height; what is stamped on it is this car's own, front and back the same
  Wear.PLATES = { sedan: [.435, .545], cross: [.475, .68], suv: [.545, .80], hatch: [.455, .68], boxy: [.590, .86], pickup: [.625, .605], van: [.485, .74], robotaxi: [.50, .745], robovan: [.47, .737], shuttle: [.64, .64], stepvan: [.575, .695], boxtruck: [.605, .955], garbage: [.62, .61], cart: [9, .535], foodtruck: [.56, .80], coach: [.585, 1.14], bus: [.605, .60],
    oldsedan: [.470, .800], oldhatch: [.450, .790], oldsuv: [.560, .890], oldpickup: [.520, .515], oldvan: [.520, .520], oldestate: [.500, .810] };
  Wear.plate = type => { const h = Wear.PLATES[type]; return h ? [...h, Sim.TYPES[type] / 2 - .42, COWL[type] || 1.1] : [9, 9, 99, 1.1]; };
  const COWL = { sedan: .97, cross: 1.12, suv: 1.17, hatch: 1.05, boxy: 1.25, pickup: 1.31, van: 1.23, oldsedan: .96, oldhatch: 1.02, oldsuv: 1.10, oldpickup: 1.07, oldvan: 1.20, oldestate: .94 }; // where the windscreen begins
  // the flat part of a side where a firm writes its name
  const NOWHERE = [90, 91, 90, 91]; Wear.side = type => ({ van: [-.22, 2.02, 1.31, 2.15] /* above the rail of the sliding door (1.22 to 1.26), which went through the last line */, oldvan: [-.25, 2.10, .93, 1.76], pickup: [-1.12, -.14, .74, 1.08], oldpickup: [-.95, -.02, .70, .985] })[type] || NOWHERE;
  // glass: what the panes behind the middle pillar let through, that pillar, the end of the cabin, the backs of the front seats
  const PANE = { sedan: [.70, .27, 1.70, .36], hatch: [.66, .20, 1.75, .36], cross: [.24, .27, 1.95, .36], suv: [.22, .24, 2.05, .38], boxy: [.20, .22, 2.05, .44], pickup: [.30, -.10, .86, .16], van: [0, -.60, -.62, -.66], oldsedan: [.72, .22, 1.45, .36], oldhatch: [.72, .20, 1.70, .36], oldsuv: [.40, .20, 2.05, .36], oldpickup: [.72, .30, .50, .30], oldvan: [0, -.60, -.55, -.58], oldestate: [.72, .20, 2.05, .36],
      robotaxi: [.40, .18, 1.80, .40], robovan: [.40, 0, 1.90, .50], shuttle: [.62, 0, 1.62, 1.15], bus: [.55, -9, 5.9, 10.8], coach: [.30, -4.95, 5.95, 10.80], stepvan: [0, -1.30, -1.24, -1.52], boxtruck: [0, -2.42, -2.24, -2.46], garbage: [0, -2.72, -2.68, -3.17], foodtruck: [.30, -1.60, 3.40, -1.77], cart: [.70, .45, .74, .30] },
    CAB = { robotaxi: [.71, 1.04, 1.46, -.60], robovan: [.76, 1.0, 1.62, -.8], shuttle: [.80, .92, 1.78, -1.62], bus: [1.2, 1.56, 2.70, -5.9], coach: [1.2, 1.75, 2.97, -5.8], stepvan: [.95, 1.55, 2.43, -3.05], boxtruck: [.93, 1.34, 2.07, -3.82], garbage: [1.06, 1.36, 2.42, -4.55], foodtruck: [.96, 1.52, 2.42, -2.9], cart: [.60, 1.00, 1.56, -1.05] };
  Wear.TWIN = { garbage: 1.10, coach: 1.25, cart: -1.04 }; // lorries with two axles at the back: how far apart. The patrol car's one front wheel: where it stands
  // Whoever pedals: metres they ride while the cranks turn by one radian (75 turns a minute at the pace they keep), and where their joints are in the model, height and place along the bike (minus:
  // ahead): the right hip, the middle of the cranks; the right pedal from there; knee and ankle, right then left. models/street_vehicles.py prints these numbers when it makes the bikes.
  // The last row: the front axle and the rear one, and how often each wheel turns while the cranks turn once: the metres over the wheel's radius, taken to whole spokes, or they would jump once a round
  Wear.STRIDE = { cyclist: .69, ebike_r: .81, cargobike: .59 };
  Wear.LEGS = {
    cyclist: [1.03, .262, .275, .055, .1244, -.1159, 0, 0, .9132, -.1057, .5214, .0333, .6659, .1265, .2726, .2651,
      .34, -.56, .34, .47, 2, 2, 0, 0],
    ebike_r: [.985, .285, .3, .1, .0372, -.1659, 0, 0, .8638, -.1248, .4592, .0283, .651, .0203, .3848, .3601,
      .335, -.58, .335, .53, 2.42857, 2.42857, 0, 0],
    cargobike: [1.035, .495, .28, .28, .0989, -.1383, 0, 0, .9007, .0918, .5009, .2359, .6637, .2857, .3031, .5125,
      .26, -1.17, .33, .75, 2.25, 1.78571, 0, 0] };
  Wear.pane = (type, near) => { const p = PANE[type]; return !p ? [.60, -9, 0, 0] : [p[0], p[1], near ? -20 - p[2] : p[2] + 20, p[3]]; }; // near: the model has a cabin of its own
  Wear.cab = type => CAB[type] || [.71, COWL[type] || 1.1, (COWL[type] || 1.1) + .40, (Wear.axles && Wear.axles[type] ? Wear.axles[type][0] : -1.5) + .95];
  // what a board says, as the shader works it out: kind 1 an older number (4 to 7), 2 a newer one, 3 the pattern that began in 2026, 4 a firm's van or truck
  Wear.ABC = '0123456789ABCDEFGHJKLMNPRSTUVWXYZ';
  Wear.number = w => { // for tests: the same as wrStamp below. Three signs that are digits come from the row PARTS, the other four are thrown from the car's number
    const kind = Math.floor(w[2] / 262144) % 8, n = Math.floor(w[3] / 16384), u = [427, 518, 609, 700].map(k => { const v = Math.fround(w[1]) * k + .137 * k; return v - Math.floor(v); }), A = Wear.ABC, letter = v => A[10 + Math.floor(v * 22.99)], digit = v => A[Math.floor(v * 9.99)], three = String(n).padStart(3, '0');
    return !kind ? '' : kind === 3 ? three + letter(u[0]) + letter(u[1]) + letter(u[2]) + digit(u[3]) : kind === 4 ? digit(u[0]) + letter(u[1]) + digit(u[2]) + digit(u[3]) + three : A[(kind === 1 ? 4 : 8) + Math.floor(u[0] * (kind === 1 ? 3.99 : 1.99))] + letter(u[1]) + letter(u[2]) + letter(u[3]) + three;
  };
  const STAMP = `
    vec3 wrStamp(vec4 w) { // the seven signs, two or three to a number, each 0 to 32
      float kind = wrBits(int(w.z), 18, 7); int three = int(w.w) >> 14; vec4 u = fract(vec4(427.0, 518.0, 609.0, 700.0) * w.y + 0.137 * vec4(427.0, 518.0, 609.0, 700.0)), l = 10.0 + floor(u * 22.99), d = floor(u * 9.99); vec3 t = vec3(three / 100, three / 10 % 10, three % 10);
      if (kind > 2.5 && kind < 3.5) return vec3(t.x + 33.0 * t.y + 1089.0 * t.z, l.x + 33.0 * l.y, l.z + 33.0 * d.w);
      vec4 a = kind > 3.5 ? vec4(d.x, l.y, d.zw) : vec4(kind < 1.5 ? 4.0 + floor(u.x * 3.99) : 8.0 + floor(u.x * 1.99), l.yzw); return vec3(a.x + 33.0 * a.y + 1089.0 * a.z, a.w + 33.0 * t.x, t.y + 33.0 * t.z);
    }`;

  // ---------- where each point stands. As in fade.js the paint's green and blue may carry whole fours: how far the wheels are steered and turned.
  // wr_type: front and rear axle along the car, tyre radius, inner face; the same as fd_wheel, but for all levels of detail
  Wear.VS = `
    attribute vec4 instance_line1; attribute vec4 instance_line2; attribute vec4 instance_line3; attribute vec4 instance_line4; attribute vec4 instance_line5;
    attribute vec3 aNew; attribute vec4 aHurt; attribute vec4 aWay; attribute vec4 aTint; uniform vec4 bk_wheel[4]; varying vec4 vHurt; varying vec4 vWay; varying vec3 vTint; // a car with a body of its own (bodies.js): where each point was when it was new, what has happened to it; its wheels: toe, camber, back, how far that corner has come down
    flat out vec4 vInst; flat out vec4 vRow; flat out vec3 vAxis; varying vec2 vLow; // the same for the whole car: handed on as they lie in the buffer, and only pixels unpack them (wrRead). vLow: height over the road, whether the plates are still there
    uniform vec4 fd_wheel; uniform vec4 wr_type; uniform float wr_twin; // wr_twin: how far behind the rear axle a second one runs, or 0; less than nothing: where a single wheel stands in the middle at the front
    uniform vec4 wr_leg[6]; // Wear.LEGS, or nothing but zeros
    vec2 wrSpin(vec2 v, vec2 r) { return vec2(r.x * v.x + r.y * v.y, r.x * v.y - r.y * v.x); } // height and place along the car, turned as a wheel that rolls ahead turns; r: cosine and sine
    vec4 wrPedal(vec2 p, float side, float a, vec2 r) { // where a point of a rider's leg (alpha a, see CODE in models/riders.py) is when the cranks have gone round by r, and by how much it is turned itself
      vec2 mid = wr_leg[0].zw; if (a > 57.5) return vec4(mid + wrSpin(p - mid, r), r); // the cranks
      vec2 hip = wr_leg[0].xy, foot = wr_leg[1].xy * side, knee = side > 0.0 ? wr_leg[2].xy : wr_leg[3].xy, ankle = side > 0.0 ? wr_leg[2].zw : wr_leg[3].zw, u = knee - hip, v = ankle - knee;
      vec2 step_ = wrSpin(foot, r) - foot, d = ankle + step_ - hip; float uu = dot(u, u), vv = dot(v, v), far = length(d), l = min(far, 0.998 * (sqrt(uu) + sqrt(vv))); d /= far; // the foot goes with its pedal as far as the leg is long
      float x = (uu - vv + l * l) / (2.0 * l); vec2 u1 = d * x + vec2(-d.y, d.x) * sqrt(max(uu - x * x, 0.0)), v1 = d * l - u1; // the knee bends ahead
      vec2 ru = vec2(dot(u, u1), u1.x * u.y - u1.y * u.x) / uu, rv = vec2(dot(v, v1), v1.x * v.y - v1.y * v.x) / vv, k1 = hip + u1;
      float t = 0.25 * (a - 43.0 - step(51.5, a) - step(53.5, a)); vec4 thigh = vec4(hip + wrSpin(p - hip, ru), ru), shin = vec4(k1 + wrSpin(p - knee, rv), rv), sole = vec4(p + k1 + v1 - ankle, 1.0, 0.0);
      vec4 o = t < 1.0 ? mix(vec4(p, 1.0, 0.0), thigh, t) : t < 2.0 ? mix(thigh, shin, t - 1.0) : mix(shin, sole, t - 2.0); o.zw = normalize(o.zw); return o;
    }
    bool wrHas(int v, int from) { return (v >> from & 1) == 1; } // the packed numbers are whole: shifting them out is a third of the work of dividing
    mat4 getModelMatrix() {
      vec2 fk = vec2(instance_line3.w, instance_line4.w), fw = floor((abs(fk) + 1.0) / 4.0);
      vInst = vec4(instance_line2.w, fk - sign(fk) * fw * 4.0, instance_line1.w);
      mat3 fm = mat3(instance_line1.xyz, instance_line2.xyz, instance_line3.xyz); vec4 w = instance_line5; vRow = w; vAxis = instance_line3.xyz; ivec3 n = ivec3(w.xzw); // n: the three packed numbers
      bool own = w.x > 262143.5; vec3 p = vertex_position.xyz; vHurt = vWay = vec4(0.0); vTint = vec3(0.0); vLow = vec2(0.0, 1.0); if (own) { p = aNew; vHurt = aHurt; vWay = aWay; vTint = aTint.rgb; vLow.y = aTint.a > 0.5 ? 1.0 : 0.0; } vObj = p;
      int tyres = n.y >> 13 & 7; bool inWheel = false; vec3 fc = vec3(0.0); mat3 wheel = mat3(1.0); vec3 hub = vec3(0.0); bool turned = false; float low = p.y; // a point of a wheel goes to wheel * p + hub
      #ifdef VERTEX_COLOR
        float a = floor(vertex_color.a * 255.0 + 0.5); bool loose = a > 52.5 && a < 58.5; // a cover and leaves do not turn with the wheels
      #else
        bool loose = false;
      #endif
      bool one = wr_twin < 0.0 && p.z < 0.0 && abs(p.x) < 0.095 && abs(p.x) > 0.004; // its fork stands still, and so does the seam of the floor in the very middle
      if ((one || abs(p.x) > fd_wheel.w) && !loose) {
        bool fr = p.z < 0.0; float two = max(wr_twin, 0.0); fc = one ? vec3(0.0, fd_wheel.z, wr_twin) : vec3(sign(p.x) * (fd_wheel.w + 0.11), fd_wheel.z, fr ? fd_wheel.x : fd_wheel.y + two * step(fd_wheel.y + 0.5 * two, p.z)); vec2 fq = p.yz - fc.yz;
        inWheel = dot(fq, fq) < fd_wheel.z * fd_wheel.z * 1.02;
        if (inWheel && fw.x + fw.y > 0.0) {
          #ifdef SHADOW_PASS
            fw.y = 0.0; // a shadow does not show how far a wheel has rolled, nor how flat its foot is
          #endif
          float a = -fw.y * 0.02454369, b = fr ? (fw.x - 16.0) * 0.035 : 0.0, c = cos(a), s = sin(a), d = cos(b), e = sin(b);
          wheel = mat3(d, 0.0, -e, e * s, c, d * s, e * c, -s, d * c); hub = fc - wheel * fc; low = c * fq.x - s * fq.y + fc.y; turned = true;
        }
      }
      #ifdef VERTEX_COLOR
        if (wr_leg[0].x > 0.0 && a > 43.5 && a < 59.5 && a != 51.0) { // whoever rides turns the pedals, and the wheels their spokes
          float q = fw.y * 0.02454369; vec4 o; if (a > 58.5) { vec2 at = p.z < 0.0 ? wr_leg[4].xy : wr_leg[4].zw; q *= p.z < 0.0 ? wr_leg[5].x : wr_leg[5].y; vec2 r = vec2(cos(q), sin(q)); o = vec4(at + wrSpin(p.yz - at, r), r); } else o = wrPedal(p.yz, sign(p.x), a, vec2(cos(q), sin(q))); a = 0.0; wheel = mat3(1.0, 0.0, 0.0, 0.0, o.z, -o.w, 0.0, o.w, o.z); hub = vec3(0.0, o.xy - (wheel * p).yz); low = o.x; turned = true;
        }
      #endif
      vec3 move = vec3(0.0);
      #ifndef SHADOW_PASS
        if (inWheel && low < 0.014) { move.y = 0.006 - low; move.x = sign(p.x) * 0.006 * (1.0 - low / 0.014); } // the weight of the car: a tyre stands on a flat foot, not on a point
      #endif
      {
        // a flat tyre: that corner comes down, the tyre spreads at the foot
        float flat_ = float(tyres);
        bool gone = false, off = flat_ > 4.5 && flat_ < 6.5;
        if (off) { // that corner stands on a jack
          float e = flat_ < 5.5 ? -1.0 : 1.0; if (inWheel && p.x < 0.0 && p.z * e > 0.0) gone = true; else if (!inWheel) move.y += 0.055 * (clamp(0.5 - p.x * 0.5, 0.0, 1.0) + clamp(0.5 + p.z * e * 0.36, 0.0, 1.0)) * 0.5;
        } else if (flat_ > 6.5) { if (!own) { // the front, more on the left, pushed in and up
          float k = inWheel ? 0.0 : smoothstep(wr_type.x + 0.30, wr_type.x - 0.80, p.z) * mix(0.35, 1.0, smoothstep(0.65, -0.65, p.x));
          move += k * vec3(0.07 * sin(p.y * 11.0 + p.z * 6.0), 0.11 * sin(p.z * 8.0 + p.x * 4.0) * smoothstep(0.45, 0.80, p.y) - 0.04, 0.46 * (0.85 + 0.25 * sin(p.x * 7.0 + p.y * 9.0))); }
        } else if (flat_ > 0.5) {
          vec2 at = vec2(mod(flat_, 2.0) < 0.5 ? 1.0 : -1.0, flat_ < 2.5 ? -1.0 : 1.0), q = clamp(vec2(p.x, p.z / 1.4) * at * 0.5 + 0.5, -0.2, 1.3);
          if (!inWheel) move.y -= 0.065 * (q.x + q.y) * 0.5;
          else if (p.x * at.x > 0.0 && p.z * at.y > 0.0) { move.y = -0.062; float down = low + move.y; if (down < 0.0) move.y = -low; move.x = sign(p.x) * 0.030 * (1.0 - smoothstep(0.0, 0.10, down)) * step(0.70 * fd_wheel.z, length(p.yz - fc.yz)); }
        }
        #ifdef VERTEX_COLOR
          float code = a > 43.5 && a < 58.5 ? a - 44.0 : -1.0, panel = a > 229.5 ? 255.0 - a : 0.0;
          if (code > -0.5 && code < 6.5 || code > 7.5) {
            int k = int(code + 0.5);
            if (k == 0) gone = wrHas(n.z, (p.z < 0.0 ? 0 : 2) + (p.x < 0.0 ? 0 : 1));
            else if (k < 6) gone = !wrHas(n.z, k + 3);
            else if (k == 6) panel = 4.0;
            else if (k < 11) gone = !wrHas(n.z, k + 2);
            else if (k == 11) gone = (n.y >> 21 & 7) != 5;
            else if (k == 12) gone = !off || p.z * (flat_ - 5.5) < 0.0;
            else if (k == 13) gone = flat_ < 6.5 && !wrHas(n.z, 4);
            else gone = !wrHas(n.z, 5);
            if (code > 13.5 || code > 9.5 && code < 10.5 || code > 11.5 && code < 12.5) move = vec3(0.0); // what lies on the road stays there
          }
          if (a > 0.5 && a < 1.5) panel = 4.0; // a lamp or a slot in the front bumper goes with it
          if (flat_ > 6.5 && !own && panel > 0.5 && panel < 1.5) move.y += 0.17 * sin(3.1416 * clamp((p.z - wr_type.x + 0.75) / 1.1, 0.0, 1.0)) * (1.0 - 0.45 * abs(p.x)); // a bonnet folds in the middle
          if (panel > 3.5 && panel < 4.5) {
            if (wrHas(n.z, 9)) { float e = w.y < 0.5 ? 1.0 : -1.0, k = clamp(p.x * e * 0.55 + 0.5, 0.0, 1.0); move.y -= 0.17 * k; move.z -= 0.05 * k; }
            if (wrHas(n.z, 13)) gone = true;
          }
          if (wrHas(n.z, 11) && !(code > 6.5 && code < 7.5) && !(code > 8.5 && code < 10.5) && !inWheel) gone = true;
        #endif
        if (gone) return mat4(0.0);
        if (own) { // the springs and tyres of a broken car
          float along = (p.z - wr_type.x) / (wr_type.y - wr_type.x), across = p.x / 1.6 + 0.5; vec4 a = bk_wheel[0], b = bk_wheel[1], c = bk_wheel[2], d = bk_wheel[3];
          if (inWheel) {
            vec4 k = p.z < 0.0 ? (p.x < 0.0 ? a : b) : (p.x < 0.0 ? c : d); float s = sign(p.x), y = k.x * s, r = k.y * s; mat3 t = mat3(cos(y), 0.0, -sin(y), 0.0, 1.0, 0.0, sin(y), 0.0, cos(y)), l = mat3(cos(r), -sin(r), 0.0, sin(r), cos(r), 0.0, 0.0, 0.0, 1.0);
            mat3 tl = t * l; vec3 q = wheel * p + hub - fc, e = tl * q; e.y -= k.w; e.z += k.z; float down = e.y + fc.y;
            if (k.w > 0.01) e.x += s * 0.028 * (1.0 - smoothstep(0.0, 0.10, down)) * step(0.70 * fc.y, length(q.yz)); if (down < 0.004) e.y = 0.004 - fc.y;
            wheel = tl * wheel; hub = fc + e - wheel * p; turned = true; low = max(down, 0.0); move = vec3(0.0);
          } else if (!loose) move.y -= mix(mix(a.w, b.w, across), mix(c.w, d.w, across), clamp(along, -0.6, 1.6));
          if (!inWheel) low = vertex_position.y; // the engine begins with the bent place
        }
      }
      vLow.x = low + move.y; vec3 at = instance_line4.xyz + fm * (move + hub); if (turned) fm = fm * wheel;
      return mat4(vec4(fm[0], 0.0), vec4(fm[1], 0.0), vec4(fm[2], 0.0), vec4(at, 1.0)); // the fleet's node stands at the middle of the world, unturned: no matrix_model
    }`;

  // ---------- the surface. lk_grime: red large blotches, green dust, blue long runs, alpha sparse spots. Along the car and up on sides, nose and tail, along and across on the roof; the one glides into the other
  // the board itself
  const PLATE = STAMP + `
    vec3 vStamp;
    uniform sampler2D lk_abc; uniform vec4 wr_plate; uniform vec4 wr_side;
    float wrChar(float i) { float v = floor((i < 2.5 ? vStamp.x : i < 4.5 ? vStamp.y : vStamp.z) + 0.5), k = i < 2.5 ? i : i < 4.5 ? i - 3.0 : i - 5.0; return mod(floor(v / (k < 0.5 ? 1.0 : k < 1.5 ? 33.0 : 1089.0)), 33.0); }
    bool wrCloth() { return abs(vVertexColor.a * 255.0 - 53.0) < 0.5; } // the cover over a whole car
    void wrWords() { // lettering of a firm, or a tag, on both sides between the wheels. wr_side: from and to along the car, lower and upper edge
      float what = floor((vWorn.w + 0.5) / 256.0); if (what < 0.5 || abs(what - 5.0) < 0.5 || lkPaint < 0.5 || wrUp > 0.5) return; bool left = vObj.x < 0.0;
      vec2 q = vec2((vObj.z - wr_side.x) / (wr_side.y - wr_side.x), (wr_side.w - vObj.y) / (wr_side.w - wr_side.z)); if (!left) q.x = 1.0 - q.x; vec2 dx = dFdx(q), dy = dFdy(q); if (abs(vObj.x) < 0.70 || q.x < 0.0 || q.x > 1.0 || q.y < 0.0 || q.y > 1.0) return;
      float n = what - 1.0 - step(4.5, what); bool tag = what > 5.5; if (tag && (left ? wrDice(83.0) : wrDice(97.0)) < 0.3) return; vec2 at = vec2(mod(n, 2.0) * 0.5, 0.25 + floor(n * 0.5) * 0.1875), k = vec2(0.5, 0.1875);
      float ink = textureGrad(lk_abc, at + q * k, dx * k, dy * k).r, d = wrDice(43.0); vec3 dark = d < 0.3 ? vec3(0.012, 0.030, 0.110) : d < 0.5 ? vec3(0.010, 0.075, 0.040) : d < 0.7 ? vec3(0.230, 0.016, 0.014) : vec3(0.016), c = dot(dAlbedo, vec3(0.333)) > 0.10 ? dark : vec3(0.60, 0.59, 0.55);
      if (tag) c = d < 0.45 ? vec3(0.010, 0.010, 0.012) : d < 0.65 ? vec3(0.016, 0.045, 0.220) : d < 0.8 ? vec3(0.300, 0.020, 0.030) : vec3(0.42, 0.43, 0.44);
      ink *= tag ? 0.93 : 1.0 - 0.75 * vWear.y * smoothstep(0.45, 0.62, wrFine.r); dAlbedo = mix(dAlbedo, c, ink); // vinyl flakes with the years
    }
    void wrPlate() {
      bool nose = vObj.z < 0.0; vec2 q = vec2(nose ? -vObj.x : vObj.x, vObj.y - (nose ? wr_plate.x : wr_plate.y)) / vec2(0.1525, 0.076); if (abs(vObj.z) < wr_plate.z || abs(q.x) > 1.0 || abs(q.y) > 1.0) return;
      float kind = mod(floor((vWorn.w + 0.5) / 32.0), 8.0); if (kind < 0.5 || wrCloth()) return; vStamp = wrStamp(vRow); vec3 c = vec3(0.70, 0.71, 0.70); float shade = clamp(max(vVertexColor.r, max(vVertexColor.g, vVertexColor.b)) * 1.4, 0.5, 1.0);
      float col = (q.x * 0.5 + 0.5) * 7.6 - 0.3, i = floor(col); vec2 cell = vec2(clamp((fract(col) - 0.5) * 1.06 + 0.5, 0.02, 0.98), clamp((0.42 - q.y) / 1.12, 0.01, 0.99)), dx = dFdx(q), dy = dFdy(q);
      float n = wrChar(clamp(i, 0.0, 6.0)), on = step(0.0, col) * step(col, 7.0) * step(q.y, 0.42) * step(-0.70, q.y); vec2 k = vec2(4.03, -0.893);
      float ink = textureGrad(lk_abc, (vec2(mod(n, 16.0), floor(n / 16.0)) + cell) / vec2(32.0, 16.0), dx * k / vec2(32.0, 16.0), dy * k / vec2(32.0, 16.0)).r * on; ink = clamp((ink - 0.12) * 1.45, 0.0, 1.0); float fine = smoothstep(0.32, 0.75, fwidth(col)); ink = mix(ink, 0.30 * step(abs(q.x), 0.92) * step(abs(q.y + 0.14), 0.56), fine); /* letters smaller than two or three pixels are only their mean */ c = mix(c, vec3(0.008, 0.020, 0.095), ink);
      vec2 w = vec2(q.x / 0.42 * 0.5 + 0.5, (0.94 - q.y) / 0.40); if (w.x > 0.0 && w.x < 1.0 && w.y > 0.0 && w.y < 1.0) c = mix(c, vec3(0.42, 0.020, 0.024), textureGrad(lk_abc, (vec2(4.0 * w.x, 3.0 + w.y)) / vec2(32.0, 16.0), dx * vec2(4.76, 0.0) / vec2(32.0, 16.0), dy * vec2(0.0, -2.5) / vec2(32.0, 16.0)).r);
      vec2 s = vec2(abs(q.x) - 0.80, q.y - 0.72); if (!nose && abs(s.x) < 0.10 && abs(s.y) < 0.17) { float y = wrDice(71.0); c = q.x < 0.0 ? vec3(0.45, 0.42, 0.36) : y < 0.3 ? vec3(0.50, 0.16, 0.03) : y < 0.6 ? vec3(0.05, 0.22, 0.10) : y < 0.8 ? vec3(0.55, 0.42, 0.03) : vec3(0.05, 0.12, 0.35); } // month and year
      dAlbedo = c * shade * (0.93 + 0.10 * wrFine.g); lkRim = 0.0; lkLamp = 0.0;
    }`;
  Wear.DECL = `
    #define WRECK (vWorn.z > 3.5 && vWorn.z < 7.5)
    #define OWN (vWorn.z > 7.5)
    flat in vec4 vRow; flat in vec3 vAxis; varying vec2 vLow; vec4 vWear, vWorn, vAlong; uniform sampler2D lk_grime;
    float wrBits(int v, int from, int mask) { return float(v >> from & mask); }
    void wrRead() { // the packed numbers of this car, see the top of this file
      ivec2 n = ivec2(vRow.xz); int tyres = n.y >> 13 & 7; vAlong = vec4(vAxis, vLow.x); vWear = vec4(vec3(n.xxx >> ivec3(0, 6, 12) & 63) / 63.0, vRow.y);
      vWorn = vec4(ivec4(n.y & 31, n.y >> 5 & 7, (n.y >> 8 & 3) + (tyres == 7 ? 4 : 0) + (vRow.x > 262143.5 ? 8 : 0), (n.y >> 10 & 7) + (n.y >> 13 & 24) + (vLow.y > 0.5 ? n.y >> 13 & 224 : 0) + (n.y >> 13 & 1792)));
    } uniform vec4 wr_type;
    float wrCoat = 1.0, wrBare = 0.0;
    float wrDice(float k) { return fract(vWear.w * k + 0.137 * k); }
    // glass: how much light one pane lets through. wr_pane: that of the panes behind the pillar between the doors, where this pillar is, where the cabin ends (0: a model with a cabin of its own), where the front seats' backs are.
    // Front windows let through at least 70 per cent by law here; behind the pillar a tall car leaves the factory with dark ones; and one in seven has had a film put on
    uniform vec4 wr_pane; uniform vec4 wr_cab;
    float wrLets(vec3 n) { float behind = smoothstep(-0.02, 0.02, vObj.z - wr_pane.y), a = mix(0.60, wr_pane.x * 0.85, behind), side = step(abs(dot(n, normalize(vAlong.xyz))), 0.6); return a * (wrDice(67.0) < 0.14 && abs(wr_pane.z) > 0.01 ? mix(1.0, mix(0.62, 0.38, behind), side) : 1.0); }
    // near by, the cabin is there, but not the pane on its far side: its inner face is never drawn. What stands in the street beyond would shine through one pane instead of two, and somebody on the pavement seemed to sit in the car.
    // So the ray is followed to where it leaves the cabin. Through a window it loses there what that pane keeps, and a van has a wall behind its seats
    float wrBeyond(vec3 v, float lit) {
      if (wr_pane.z > -1.0 || wr_pane.w > 9.0) return 1.0; vec3 az = normalize(vAlong.xyz), ax = normalize(cross(vec3(0.0, 1.0, 0.0), az)), d = -vec3(dot(v, ax), v.y, dot(v, az)); d += step(abs(d), vec3(1e-4)) * 1e-4;
      float tx = max(0.0, ((d.x > 0.0 ? wr_cab.x : -wr_cab.x) - vObj.x) / d.x), tz = max(0.0, ((d.z > 0.0 ? -wr_pane.z - 20.0 : wr_cab.w) - vObj.z) / d.z); vec3 q = vObj + d * min(tx, tz);
      float pane = tx < tz ? mix(0.60, wr_pane.x * 0.8, smoothstep(-0.03, 0.03, q.z - wr_pane.y)) : d.z > 0.0 ? wr_pane.x * 0.8 : 0.60; if (lit > 0.0) pane = mix(pane, 1.0, 0.45); /* lamps on: somebody sits at the wheel: he is on this side of it */ return mix(1.0, pane, smoothstep(wr_cab.y - 0.04, wr_cab.y + 0.04, q.y));
    }
    // what a pane mirrors: its outer face, and its inner one seen through the tint twice. t: what the pane lets through straight on; clear glass lets 0.92 through, the rest goes at its faces
    float wrFaces(float c, float t) { float f = 1.0 - clamp(c, 0.0, 1.0), g = f * f; f = 0.043 + 0.957 * g * g * f; t = min(t / 0.92, 1.0); t *= t; return f + (1.0 - f) * (1.0 - f) * f * t / (1.0 - f * f * t); }
    float wrMirrors(vec3 n, vec3 v) { return wrFaces(dot(n, v), wrLets(n)); }
    vec4 wrBig, wrFine; float wrUp;`;
  const LOOK = Wear.LOOK = `
    void wrLook() { wrUp = smoothstep(0.30, 0.88, normalize(vNormalW).y); vec2 uv = vec2(vObj.z + (1.0 - wrUp) * vObj.x, vObj.y + wrUp * vObj.x) + vWear.w * vec2(37.0, 17.0); wrBig = texture2D(lk_grime, uv * 0.40); wrFine = texture2D(lk_grime, uv.yx * 1.9 + 0.37); }`;
  Wear.FS = LOOK + PLATE + `
    // The simpler models have their glass drawn on. What one would see through it is worked out from the ray: the far window with the street in it, or the seats and the dark in between
    vec3 wrSeen = vec3(0.0);
    void wrPane() { // wr_cab: half the cabin's width, foot and head of the windows, the windscreen. wr_pane.w above 10: a bus, with rows of seats 10 less apart
      float belt = wr_cab.y, px = fwidth(vObj.y) + 0.004; if (abs(wr_pane.z) < 0.01 || wr_pane.z < 0.0 || vVertexColor.a < 0.0137 || vVertexColor.a > 0.0275 || vObj.y < belt - 0.10) return; vec3 n = normalize(vNormalW), v = normalize(view_position - vPositionW);
      vec3 az = normalize(vAlong.xyz), ax = normalize(cross(vec3(0.0, 1.0, 0.0), az)), d = -vec3(dot(v, ax), v.y, dot(v, az)), p = vObj; d += step(abs(d), vec3(1e-4)) * 1e-4; bool rows = wr_pane.w > 9.0;
      vec2 wall = vec2(d.x > 0.0 ? wr_cab.x : -wr_cab.x, d.z > 0.0 ? wr_pane.z - 20.0 : wr_cab.w); float tx = max(0.0, (wall.x - p.x) / d.x), tz = max(0.0, (wall.y - p.z) / d.z), t = min(tx, tz), block = 0.0; vec3 q = p + d * t;
      float through = smoothstep(belt - 0.02 - px, belt + 0.02 + px, q.y) * (1.0 - smoothstep(wr_cab.z - 0.04 - px, wr_cab.z + px, q.y));
      if (tx < tz) through *= (rows ? smoothstep(0.03 - px, 0.05 + px, abs(fract(q.z / 1.565) - 0.5)) : smoothstep(0.03 - px, 0.05 + px, abs(q.z - wr_pane.y))) * (q.z > wr_pane.y ? wr_pane.x : 0.72); else through *= 0.72 * (1.0 - smoothstep(wr_cab.x - 0.09, wr_cab.x - 0.03, abs(q.x))) * step(d.z, 0.0) + step(0.0, d.z) * wr_pane.x * step(wr_pane.x, 5.0);
      if (rows) { for (int i = 0; i < 2; i++) { float a = ((i == 0 ? 0.62 : -0.62) - p.x) / d.x; vec3 s = p + d * a; float u = abs(fract(s.z / (wr_pane.w - 10.0)) - 0.30), one = fract(sin(floor(s.z / (wr_pane.w - 10.0)) * 12.9 + float(i) * 7.7 + vWear.w * 40.0) * 437.5); block = max(block, step(0.0, a) * step(a, t) * max((1.0 - smoothstep(0.13 - px, 0.15 + px, u)) * (1.0 - smoothstep(belt + 0.17 - px, belt + 0.22 + px, s.y)), max(step(one, 0.38) * (1.0 - smoothstep(0.10 - px, 0.13 + px, length(vec2(u * (wr_pane.w - 10.0), (s.y - belt - 0.38) * 0.8)))), step(0.55, one) * step(wr_pane.y, -8.0) * (1.0 - smoothstep(0.016 - px, 0.022 + px, abs(fract(s.z / (wr_pane.w - 10.0)) - 0.74) * (wr_pane.w - 10.0)))))); /* backs of seats, heads, poles (a coach has none) */ } }
      else { float a = (wr_pane.w - p.z) / d.z; vec3 s = p + d * a; block = step(0.0, a) * step(a, t) * max((1.0 - smoothstep(0.12 - px, 0.14 + px, abs(abs(s.x) - 0.38))) * (1.0 - smoothstep(belt + 0.17 - px, belt + 0.21 + px, s.y)), (1.0 - smoothstep(0.23, 0.25, abs(abs(s.x) - 0.38))) * (1.0 - smoothstep(belt - 0.02 - px, belt + 0.04 + px, s.y))); }
      if (!rows && vInst.b > 0.0) { vec3 h = vec3(-0.37, belt + 0.14, 0.02) - p; float k = dot(h, d); vec3 e = d * k - h, b = vec3(e.x, e.y + 0.27, e.z) * vec3(0.55, 1.0, 0.9); block = max(block, step(0.0, k) * step(k, t) * max(1.0 - smoothstep(0.095 - px, 0.115 + px, length(e * vec3(1.15, 0.9, 1.0))), 1.0 - smoothstep(0.13 - px, 0.16 + px, length(b)))); } // whoever drives
      through *= 1.0 - block; vec3 r = -v; if (rows) r -= 2.0 * dot(r, ax) * ax; /* the mirror cube is taken where the player stands: beyond a bus beside him it holds only that bus. The near side of the street stands in for the far one */ vec3 o = lkFrom(); vec3 far = textureLod(mir_map, r * lkGuess(r) + o, 3.6).rgb;
      far = lkPane(lkShown(far, r)); far = far / (1.0 + 1.1 * dot(far, vec3(0.3, 0.55, 0.15))); /* two panes and a dark cabin between: what is bright beyond them comes through softly, never white */
      wrSeen = far * through + (rows ? vec3(0.030, 0.0305, 0.031) : vec3(0.010, 0.0105, 0.011)) * (1.0 - through) * (0.6 + 0.8 * block);
      wrSeen *= wrLets(n) * (1.0 - wrMirrors(n, v)); dAlbedo *= 0.35;
    }
    vec3 wrPaint(vec3 c) { // a panel from another car, or never painted; and no white is the same white
      float panel = vVertexColor.a > 0.9 ? 255.0 - floor(vVertexColor.a * 255.0 + 0.5) : 0.0;
      c *= 0.90 + 0.20 * wrDice(31.0); c.b *= 0.95 + 0.10 * wrDice(53.0);
      if (vVertexColor.a > 0.9 && max(vVertexColor.r, max(vVertexColor.g, vVertexColor.b)) < 0.20) c *= 1.0 + 1.5 * wrFine.g * wrBig.r + 1.2 * vWear.x * wrFine.r; // gaps between panels: here deep and dark, there narrow or full of dust, never a line drawn with a pen
      if (vWorn.x > 0.5 && abs(panel - vWorn.x) < 0.5) {
        float t = vWorn.y;
        if (t < 1.5) { c = vec3(0.115, 0.117, 0.120); wrBare = 1.0; } else if (t < 2.5) c = vec3(0.012); else if (t < 3.5) c = vec3(0.62, 0.62, 0.60);
        else if (t < 4.5) { c = vec3(0.030, 0.031, 0.033); wrBare = 0.8; } else if (t < 5.5) c = vec3(0.30, 0.31, 0.32); else c = mix(c, vec3(dot(c, vec3(0.3333))), 0.45) * 1.35 + 0.012;
      }
      return c;
    }
    // rubber: a ridge that guards the rim, raised letters in two arcs, fine ribs under the shoulder; round the outside grooves and sipes. All of it fades before it could shimmer
    void wrTyre(float q, vec2 at, float dirt) {
      float a = atan(at.y, at.x), px = fwidth(vObj.y) + fwidth(vObj.z) + 0.0004, near = 1.0 - smoothstep(0.004, 0.011, px), t = abs(vObj.x) - wr_type.w, wx = fwidth(vObj.x) + 0.0006, tread = smoothstep(0.955, 0.972, q);
      float cut = min(min(abs(t - 0.055), abs(t - 0.105)), abs(t - 0.155)), groove = (1.0 - smoothstep(0.0045 - wx, 0.0045 + wx, cut)) * min(1.0, 0.007 / wx), s = abs(fract(a * 10.5 + t * 3.0) - 0.5), sipe = (1.0 - smoothstep(0.03, 0.06, s)) * near;
      float n = a * 21.0, word = step(0.25, fract(sin(floor(n) * 12.9898) * 43758.5453)) * step(0.18, fract(n)) * smoothstep(0.35, 0.45, abs(sin(a))) * smoothstep(0.838, 0.844, q) * (1.0 - smoothstep(0.878, 0.884, q));
      float side_ = 1.0 - smoothstep(0.007, 0.017, px), blocks = smoothstep(0.30, 0.42, abs(fract(a * 9.5493) - 0.5)) * smoothstep(0.925, 0.935, q) * (1.0 - smoothstep(0.985, 0.995, q)) * side_; // the shoulder is cut into blocks
      float ridge = smoothstep(0.765, 0.775, q) * (1.0 - smoothstep(0.790, 0.802, q)), ribs = sin(a * 190.0) * smoothstep(0.905, 0.915, q) * (1.0 - smoothstep(0.940, 0.950, q));
      vec3 wall = vec3(0.0235, 0.0230, 0.0225) * (1.0 + near * (0.55 * word + 0.28 * ribs) + 0.55 * ridge * side_ + 0.10 * ridge) * (1.0 - 0.62 * blocks) * (0.92 + 0.16 * wrFine.g), face = vec3(0.0265, 0.0255, 0.0245) * (1.0 - 0.80 * max(max(groove, 0.75 * sipe), 0.7 * blocks));
      float shade = clamp(max(vVertexColor.r, max(vVertexColor.g, vVertexColor.b)) * 72.0, 0.25, 1.0) * mix(0.40, 1.0, smoothstep(0.0, 0.075, vAlong.w));
      dAlbedo = mix(mix(wall, face, tread) * 0.95, vec3(0.050, 0.048, 0.046), clamp((0.02 + 0.20 * dirt * (0.2 + 0.9 * wrBig.g)) * mix(0.8, 1.25, tread), 0.0, 0.24)) * shade; // dust of the road, and dark where the foot meets it
    }
    float inner_ = 0.0;
    void wrAge() {
      float dirt = vWear.x, fade = vWear.y, dust = vWear.z; vec3 p = vObj;
      float open = clamp(max(vVertexColor.r, max(vVertexColor.g, vVertexColor.b)) * mix(1.0, 75.0, lkMatte), 0.0, 1.0); open = mix(0.12, 1.0, open * open); // the baked shade of arches and gaps falls on dirt as well
      float outer = mix(1.0, max(step(0.66, abs(p.x)), max(step(p.z, wr_type.x - 0.30), step(wr_type.y + 0.30, p.z))), lkMatte); // the cabin stays as it is
      vec2 wf = vec2(p.y - wr_type.z, p.z - wr_type.x), wb = vec2(p.y - wr_type.z, p.z - wr_type.y); float rf = length(wf), rb = length(wb), rr = min(rf, rb) / max(wr_type.z, 0.1), rim = step(rr, 1.02) * step(wr_type.w, abs(p.x)) * (1.0 - lkPaint) * (wrCloth() ? 0.0 : 1.0);
      // sun: colour goes, then the lacquer comes off in sheets, first where it lies flat
      float lum = dot(dAlbedo, vec3(0.30, 0.55, 0.15)), chalk = lkPaint * fade * (0.28 + 0.72 * wrUp) * (0.65 + 0.7 * wrBig.r);
      dAlbedo = mix(dAlbedo, mix(vec3(lum), dAlbedo, 0.55) * 0.86 + 0.075, 0.55 * chalk);
      float bare = max(0.0, fade - 0.60) * 2.5, m = 0.72 * wrBig.r + 0.28 * wrFine.r, th = 1.02 - bare * (0.60 * wrUp + 0.16 * smoothstep(0.75, 1.0, p.y / max(p.y, 1.05))), px = fwidth(m) + 0.004, peel = lkPaint * smoothstep(th - px, th + px, m) * step(0.01, bare);
      dAlbedo = mix(dAlbedo, dAlbedo * 0.72 + 0.135 * (0.8 + 0.4 * wrFine.g), 0.85 * peel); dAlbedo += lkPaint * 0.10 * step(0.01, bare) * smoothstep(th - 4.0 * px - 0.015, th, m) * (1.0 - peel) * (1.0 - smoothstep(0.002, 0.012, fwidth(wrUp))); // the lifting edge is white; not along the edges of the body, where it was a row of teeth
      wrCoat = (1.0 - 0.70 * chalk) * (1.0 - peel) * (1.0 - 0.92 * wrBare * lkPaint);
      // rust: from the lip of the arches, the sills, and out of chips
      float ru = mod(floor((vWorn.w + 0.5) / 8.0), 4.0); if (ru > 0.5 && lkPaint > 0.5) { float ring = 1.0 - smoothstep(0.0, 0.02 + 0.03 * ru, abs(min(rf, rb) - wr_type.z * 1.15)), sill = 1.0 - smoothstep(0.0, 0.06 * ru, p.y - wr_type.z * 0.95), k = smoothstep(0.70, 0.86, 0.50 * wrBig.g + 0.40 * wrFine.r + 0.20 * max(ring, sill) + 0.03 * ru); dAlbedo = mix(dAlbedo, mix(vec3(0.135, 0.050, 0.018), vec3(0.050, 0.022, 0.012), wrFine.g), k * 0.92); wrCoat *= 1.0 - k; }
      // knocks at the height of other people's bumpers
      float end = max(smoothstep(wr_type.x - 0.30, wr_type.x - 0.62, p.z), smoothstep(wr_type.y + 0.30, wr_type.y + 0.62, p.z)) * smoothstep(0.25, 0.36, p.y) * (1.0 - smoothstep(0.62, 0.78, p.y)), hurt = clamp(0.25 * min(vWorn.z, 3.0) + 0.55 * fade + 0.25 * dirt, 0.0, 1.0);
      float scrape = lkPaint * end * smoothstep(0.80 - 0.20 * hurt, 0.98 - 0.20 * hurt, 0.88 * wrFine.b + 0.16 * wrBig.r) * smoothstep(0.42, 0.66, wrBig.g) * step(0.12, hurt); /* level streaks, not patches */ dAlbedo = mix(dAlbedo, mix(vec3(0.045), vec3(0.24), step(0.5, wrDice(19.0)) * step(lum, 0.3)), 0.42 * scrape); wrCoat *= 1.0 - scrape;
      if (WRECK && p.z < wr_type.x - 0.25) { float f = min(abs(cos(p.z * 8.0 + p.x * 4.0)), abs(cos(p.x * 7.0 + p.y * 9.0)) + wrUp), k = (1.0 - smoothstep(0.03, 0.11, f + 0.12 * (wrFine.g - 0.5))) * smoothstep(0.36, 0.54, wrFine.r), q = abs(vVertexColor.a * 255.0 - 251.0) < 0.5 ? 0.0 : 1.0; dAlbedo = mix(dAlbedo, mix(vec3(0.014), vec3(0.17, 0.17, 0.175), q), 0.85 * k * lkPaint); wrCoat *= 1.0 - k; if (lkPaint < 0.5 && p.x < 0.25) dAlbedo *= 0.22; } // paint breaks along the folds: metal, or black plastic at the bumper; and lamps that are holes
      // black plastic goes grey
      dAlbedo = mix(dAlbedo, max(dAlbedo, vec3(0.060, 0.061, 0.063) * (0.8 + 0.4 * wrBig.r)), lkMatte * outer * (1.0 - rim) * min(1.0, fade * 1.1));
      // what the road throws up: from below, more behind the wheels; and long runs down the doors
      float side = 1.0 - wrUp, h = p.y + 0.34 * (wrBig.r - 0.5) + 0.10 * (wrFine.g - 0.5), plume = 0.0; if (wr_type.z > 0.1) { float a = p.z - wr_type.x - wr_type.z, b = p.z - wr_type.y - wr_type.z; plume = exp(-max(0.0, a) * 2.6) * step(0.0, a) + exp(-max(0.0, b) * 2.6) * step(0.0, b); }
      float mud = outer * side * dirt * clamp(1.10 * (1.0 - smoothstep(0.14, 0.42 + 0.34 * dirt, h)) + 0.50 * plume * (1.0 - smoothstep(0.35, 0.95, h)) + 0.03, 0.0, 1.0) * (0.70 + 0.55 * wrFine.g);
      { float run = texture2D(lk_grime, vec2((p.z + p.x) * 0.95 + vWear.w * 7.0, p.y * 0.34 + 0.2)).b; dAlbedo *= 1.0 - vec3(0.17, 0.20, 0.25) * lkPaint * side * dirt * smoothstep(0.50, 0.95, run) * smoothstep(0.42, 0.72, wrBig.g) * (0.35 + 0.65 * (1.0 - smoothstep(0.35, 1.05, p.y))); } // fine brown-grey runs, more of them towards the sills
      if (lkMatte > 0.5 && rr < 1.32) { vec3 az = normalize(vAlong.xyz), n = normalize(vNormalW); vec2 c = rf < rb ? wf : wb; float into = -(n.y * c.x + dot(n, az) * c.y) / max(length(c), 0.01); inner_ = max(smoothstep(0.15, 0.6, into), 1.0 - smoothstep(wr_type.w + 0.13, wr_type.w + 0.16, abs(p.x))) * step(wr_type.w - 0.14, abs(p.x)); } // the lining of the arches, which looks at the wheel: hardly any light gets there
      dAlbedo = mix(dAlbedo, vec3(0.092, 0.084, 0.073) * open, clamp(0.80 * mud, 0.0, 0.82) * mix(1.0, 0.50, lkMatte)); wrCoat *= 1.0 - 0.80 * clamp(mud * 1.1, 0.0, 1.0);
      // dust that settles, and what birds and trees let fall
      float film = outer * (1.0 - rim) * dust * (0.045 + 0.955 * wrUp) * (0.45 + 1.0 * wrBig.g * wrBig.g + 0.35 * wrFine.g); dAlbedo = mix(dAlbedo, vec3(0.235, 0.215, 0.185) * open, clamp(0.50 * film, 0.0, 0.60)); wrCoat *= 1.0 - clamp(0.60 * film, 0.0, 0.70); // under dust the lacquer still mirrors
      float drop = lkPaint * smoothstep(0.90, 0.98, wrUp) * step(wrDice(59.0), 0.12) * smoothstep(0.45, 0.80, wrFine.a) * smoothstep(0.70, 0.78, wrBig.r); dAlbedo = mix(dAlbedo, vec3(0.40, 0.40, 0.37) * (0.45 + 0.8 * wrFine.g), 0.75 * drop); wrCoat *= 1.0 - drop;
      dAlbedo *= 1.0 - 0.88 * inner_ * (1.0 - rim);
      // wheels: brake dust on the metal, more in front; the road on the tyre
      if (rim > 0.5) { float bright = smoothstep(0.02, 0.10, lum), kind = mod(vWorn.w + 0.5, 8.0) - 0.5; dAlbedo *= mix(1.0, kind < 0.5 ? 1.0 : kind < 1.5 ? 0.62 : kind < 2.5 ? 0.80 : 0.45, bright * step(rr, 0.78));
        float brake = dirt * (rf < rb ? 1.0 : 0.6); dAlbedo = mix(dAlbedo, vec3(0.060, 0.047, 0.038), bright * step(rr, 0.78) * clamp(brake * (0.35 + 0.65 * wrFine.g + 0.25 * (1.0 - rr)), 0.0, 0.85)); if (lkMatte > 0.5 && rr > 0.60) wrTyre(rr, rf < rb ? wf : wb, dirt); wrCoat *= 1.0 - 0.8 * dirt; lkRim *= 1.0 - 0.75 * dirt; }
    }
    // dents: what a mirror-smooth door does to the picture in it when it is no longer smooth. One or two small ones from parking, a larger one, or a door that was hit
    vec3 wrDent(vec3 n) {
      if (WRECK && vObj.z < wr_type.x + 0.25 && lkMatte < 0.5) { vec3 f = normalize(cross(dFdx(vPositionW), dFdy(vPositionW))); return normalize(mix(n, dot(f, n) < 0.0 ? -f : f, 0.85)); } // crumpled sheet: flat bits with creases between them
      float kind = mod(vWorn.z + 0.5, 4.0) - 0.5; if (kind < 0.5 || lkPaint < 0.5) return n; vec2 g = vec2(0.0); float size = kind > 2.5 ? 0.24 : kind > 1.5 ? 0.13 : 0.060, deep = kind > 2.5 ? 0.075 : kind > 1.5 ? 0.018 : 0.0062;
      for (int i = 0; i < 2; i++) { float k = float(i) * 7.0; if (vObj.x * (wrDice(11.0 + k) - 0.5) < 0.0) continue; vec2 d = vObj.zy - vec2(mix(-1.35, 1.65, wrDice(23.0 + k)), mix(0.50, 0.82, wrDice(41.0 + k))); if (i == 1) d.x *= 0.6; d /= size; g += d * (deep / size) * exp(-0.5 * dot(d, d)); }
      if (kind > 2.5) g *= 1.0 + 0.9 * (wrBig.r - 0.5) + 0.5 * (wrFine.b - 0.5);
      return normalize(n - vAlong.xyz * g.x - vec3(0.0, g.y, 0.0));
    }`;
  // glass: an even film of dust, thicker towards the lower edge, and clean where the wipers have been. wr_plate.w: height of the foot of the windscreen
  Wear.GLASS = LOOK + `
    uniform vec4 wr_plate; uniform vec4 bk_glass;
    float wrFilm() {
      wrLook(); vec3 n = normalize(vNormalW); float d = 0.70 * vWear.z + 0.40 * vWear.x, along = dot(n, vAlong.xyz), back = smoothstep(0.1, 0.4, along), front = smoothstep(0.1, 0.4, -along), h = vObj.y - wr_plate.w;
      d *= 0.12 + 0.50 * wrUp + 0.30 * (1.0 - wrUp) * back; d *= 0.80 + 0.75 * (1.0 - smoothstep(0.0, 0.30, h)); vec2 a = vec2(vObj.x + 0.58, h * 1.75), b = vec2(vObj.x - 0.06, h * 1.75), r = vec2(length(a), length(b));
      float px = fwidth(vObj.x) + fwidth(h) * 1.75 + 0.006; vec2 swept = smoothstep(vec2(0.13), vec2(0.13 + px), r) * (1.0 - smoothstep(vec2(0.60 - px, 0.52 - px), vec2(0.60, 0.52), r)); d *= 1.0 - 0.72 * front * max(swept.x, swept.y) * step(0.0, h);
      if (OWN && front > 0.5 && bk_glass.x > 0.0) { // laminated: rays and rings round the place, long cracks when the frame is bent, white when all of it is broken
        vec2 c = vec2(vObj.x - bk_glass.y, h * 1.75 - bk_glass.z); float l = length(c), a = atan(c.y, c.x), t = a * 2.55 + 0.35 * sin(l * 13.0) + bk_glass.w, far = 0.35 + 1.5 * bk_glass.x, ray = abs(fract(t) - 0.5) * l * 2.4, ring_ = abs(fract(l * 7.0 + 0.5 * fract(sin(floor(t) * 78.2) * 43.7)) - 0.5) * 0.28, w = px * 0.7 + 0.0015, u = a * 5.1 + 0.6 * sin(l * 9.0 + 2.0), ray2 = abs(fract(u) - 0.5) * l * 1.2;
        d += 0.55 * (1.0 - smoothstep(0.5 * w, 1.6 * w, min(min(ray, l > 0.25 * far && bk_glass.x > 0.35 ? ray2 : 9.0), l < 0.45 * far ? ring_ : 9.0))) * (1.0 - smoothstep(0.7 * far, far, l)) + 0.35 * (1.0 - smoothstep(0.02, 0.07, l)) + 0.16 * bk_glass.x * (1.0 - smoothstep(0.2 * far, 0.8 * far, l));
      }
      if (WRECK && front > 0.5) { // struck once from inside
        vec2 c = vec2(vObj.x + 0.34, h * 1.75 - 0.42); float l = length(c), a = atan(c.y, c.x), t = a * 2.55 + 0.35 * sin(l * 13.0), ray = abs(fract(t) - 0.5) * l * 2.4, ring_ = abs(fract(l * 7.0 + 0.5 * fract(sin(floor(t) * 78.2) * 43.7)) - 0.5) * 0.28, w = px * 0.7 + 0.0015;
        d += 0.55 * (1.0 - smoothstep(0.5 * w, 1.6 * w, min(ray, l < 0.42 ? ring_ : 9.0))) * (1.0 - smoothstep(0.45, 0.80, l)) + 0.35 * (1.0 - smoothstep(0.02, 0.07, l));
      }
      return clamp(d * (0.86 + 0.16 * wrBig.g + 0.16 * wrFine.g + 0.10 * wrBig.b * (1.0 - wrUp)), 0.0, 0.50);
    }`;

  Wear.fit = (m, dev) => {
    m.shaderChunks.glsl.set('transformInstancingVS', Wear.VS); LINES().forEach((k, i) => m.setAttribute('instance_line' + (i + 1), k));
    m.setParameter('bk_wheel[0]', new Float32Array(16)); m.setParameter('bk_glass', [0, 0, 0, 0]);
    m.setParameter('fd_wheel', [0, 0, 0, 9]); m.setParameter('wr_type', [0, 0, 0, 9]); m.setParameter('wr_twin', 0); m.setParameter('wr_leg[0]', new Float32Array(16)); m.setParameter('lk_grime', grime(dev)); m.setParameter('lk_abc', letters(dev)); m.setParameter('wr_plate', [9, 9, 99, 1.1]); m.setParameter('wr_side', NOWHERE); m.setParameter('wr_pane', Wear.pane()); m.setParameter('wr_cab', [.7, 9, 9, 0]); m.update(); return m;
  };

  // ---------- the letters of the plates, as strokes on a grid of 4 by 8: thirty-three signs and the word on top
  let abc = null;
  const O = [1, 0, 3, 0, 4, 1, 4, 7, 3, 8, 1, 8, 0, 7, 0, 1, 1, 0], STROKES = {
    0: [O], 1: [[.9, 6.6, 2.2, 8, 2.2, 0], [.9, 0, 3.5, 0]], 2: [[0, 6.8, 0, 7, 1, 8, 3, 8, 4, 7, 4, 5.4, 0, 1.2, 0, 0, 4, 0]], 3: [[0, 7, 1, 8, 3, 8, 4, 7, 4, 5, 3, 4.2, 1.4, 4.2], [3, 4.2, 4, 3.3, 4, 1, 3, 0, 1, 0, 0, 1]], 4: [[3.1, 0, 3.1, 8, 0, 2.6, 0, 2.1, 4.3, 2.1]],
    5: [[3.8, 8, .3, 8, .1, 4.6, 3, 4.9, 4, 3.9, 4, 1, 3, 0, 1, 0, 0, 1]], 6: [[3.8, 7.2, 3, 8, 1, 8, 0, 7, 0, 1, 1, 0, 3, 0, 4, 1, 4, 3.6, 3, 4.6, 0, 4.4]], 7: [[0, 8, 4, 8, 4, 7.2, 1.5, 0]], 8: [[1, 4.3, 0, 5.3, 0, 7, 1, 8, 3, 8, 4, 7, 4, 5.3, 3, 4.3, 1, 4.3, 0, 3.3, 0, 1, 1, 0, 3, 0, 4, 1, 4, 3.3, 3, 4.3]], 9: [[.2, .8, 1, 0, 3, 0, 4, 1, 4, 7, 3, 8, 1, 8, 0, 7, 0, 4.4, 1, 3.4, 4, 3.6]],
    A: [[0, 0, 0, 5.6, 2, 8, 4, 5.6, 4, 0], [0, 3, 4, 3]], B: [[0, 0, 0, 8, 3, 8, 3.8, 7.2, 3.8, 5, 3, 4.2, 0, 4.2], [3, 4.2, 4, 3.4, 4, 1, 3, 0, 0, 0]], C: [[4, 6.8, 3, 8, 1, 8, 0, 7, 0, 1, 1, 0, 3, 0, 4, 1.2]], D: [[0, 0, 0, 8, 2.8, 8, 4, 6.8, 4, 1.2, 2.8, 0, 0, 0]], E: [[3.8, 8, 0, 8, 0, 0, 3.8, 0], [0, 4.2, 3, 4.2]], F: [[3.8, 8, 0, 8, 0, 0], [0, 4.2, 3, 4.2]],
    G: [[4, 6.8, 3, 8, 1, 8, 0, 7, 0, 1, 1, 0, 3, 0, 4, 1, 4, 3.8, 2.4, 3.8]], H: [[0, 0, 0, 8], [4, 0, 4, 8], [0, 4.1, 4, 4.1]], J: [[4, 8, 4, 1, 3, 0, 1, 0, 0, 1, 0, 2]], K: [[0, 0, 0, 8], [4, 8, 0, 3.2], [1.4, 4.8, 4, 0]], L: [[0, 8, 0, 0, 3.8, 0]], M: [[0, 0, 0, 8, 2, 4, 4, 8, 4, 0]], N: [[0, 0, 0, 8, 4, 0, 4, 8]], P: [[0, 0, 0, 8, 3, 8, 4, 7, 4, 4.8, 3, 3.8, 0, 3.8]],
    R: [[0, 0, 0, 8, 3, 8, 4, 7, 4, 4.9, 3, 3.9, 0, 3.9], [2.2, 3.9, 4, 0]], S: [[4, 7, 3, 8, 1, 8, 0, 7, 0, 5.4, 4, 2.8, 4, 1, 3, 0, 1, 0, 0, 1]], T: [[0, 8, 4, 8], [2, 8, 2, 0]], U: [[0, 8, 0, 1, 1, 0, 3, 0, 4, 1, 4, 8]], V: [[0, 8, 2, 0, 4, 8]], W: [[0, 8, .9, 0, 2, 5, 3.1, 0, 4, 8]], X: [[0, 0, 4, 8], [0, 8, 4, 0]], Y: [[0, 8, 2, 4, 4, 8], [2, 4, 2, 0]], Z: [[0, 8, 4, 8, 0, 0, 4, 0]] };
  // Four firms that do not exist (numbers with 555 are never given out) and two tags, each 512 by 192
  function words(g) {
    const S = 'Helvetica, Arial, sans-serif', R = 'Georgia, serif', at = (i, f) => { g.save(); g.translate(i % 2 * 512, 256 + (i >> 1) * 192); g.beginPath(); g.rect(2, 2, 508, 188); g.clip(); f(); g.restore(); };
    const T = (t, y, font, w = 480, x = 256) => { g.font = font; g.fillText(t, x, y, w); }, bar = (x, y, w, h) => g.fillRect(x, y, w, h);
    at(0, () => { T('MARLOWE & DIAZ', 52, '800 62px ' + S); bar(20, 88, 472, 6); T('PLUMBING · DRAINS · HEATING', 116, '700 30px ' + S); T('415 555 0142', 162, '700 40px ' + S); });
    at(1, () => { T('Saltwind', 66, 'italic 700 96px ' + R, 400); T('BAKERY & PROVISIONS', 132, '600 30px ' + S, 420); T('baked before you wake', 168, 'italic 400 28px ' + R); });
    at(2, () => { g.lineWidth = 10; g.beginPath(); g.moveTo(74, 20); g.lineTo(34, 100); g.lineTo(66, 100); g.lineTo(44, 172); g.lineTo(104, 78); g.lineTo(72, 78); g.closePath(); g.fill(); T('TIDELINE', 60, '800 74px ' + S, 370, 312); T('ELECTRIC CO.', 118, '700 44px ' + S, 370, 312); T('LIC 0555 · 628 555 0177', 162, '600 26px ' + S, 370, 312); });
    at(3, () => { g.lineWidth = 7; g.strokeRect(14, 14, 484, 164); T('HOLLIS TILE & STONE', 66, '700 48px ' + R, 440); T('KITCHENS  BATHS  FLOORS', 114, '600 28px ' + S, 440); T('San Francisco  415 555 0119', 152, '500 26px ' + S, 440); });
    // tags: one line, quickly, with the wrist
    g.lineCap = g.lineJoin = 'round'; const line = (w, ...P) => { g.lineWidth = w; g.beginPath(); g.moveTo(P[0], P[1]); for (let i = 2; i + 5 < P.length + 1; i += 6) g.bezierCurveTo(P[i], P[i + 1], P[i + 2], P[i + 3], P[i + 4], P[i + 5]); g.stroke(); };
    const drip = (...P) => { for (let i = 0; i < P.length; i += 3) { g.lineWidth = 3.2; g.beginPath(); g.moveTo(P[i], P[i + 1]); g.lineTo(P[i] + 1, P[i + 1] + P[i + 2]); g.stroke(); } };
    at(4, () => { // slanted, all in one go, underlined twice
      line(12, 58, 128, 70, 70, 96, 30, 128, 22, 120, 60, 92, 118, 84, 146, 104, 120, 130, 84, 158, 62); line(12, 158, 62, 150, 96, 140, 120, 150, 134, 176, 128, 196, 86, 206, 54, 196, 90, 188, 120, 196, 138); line(12, 226, 24, 214, 70, 200, 116, 196, 150, 214, 110, 240, 84, 262, 88, 268, 104, 250, 134, 226, 138);
      line(12, 330, 58, 296, 60, 280, 96, 288, 124, 306, 140, 338, 112, 340, 74, 344, 110, 356, 132, 382, 116); line(12, 412, 26, 398, 80, 388, 120, 384, 150); line(10, 366, 74, 396, 66, 430, 58, 462, 50); line(9, 60, 166, 180, 150, 330, 156, 470, 136); line(6, 130, 180, 230, 168, 340, 172, 440, 158); drip(150, 136, 34, 286, 126, 40, 385, 148, 26);
    });
    at(5, () => { // fat letters drawn as outlines that lean on one another
      [['M', 92, 100, -.10], ['O', 208, 92, .06], ['T', 322, 100, -.05], ['H', 424, 94, .09]].forEach(([t, x, y, a]) => { g.save(); g.translate(x, y); g.rotate(a); g.scale(1.12, 1); g.font = '900 128px "Arial Black", Helvetica, sans-serif'; g.lineWidth = 42; g.strokeStyle = '#fff'; g.strokeText(t, 0, 0); g.lineWidth = 25; g.strokeStyle = g.fillStyle = '#000'; g.strokeText(t, 0, 0); g.fillText(t, 0, 0); g.lineWidth = 4; g.strokeStyle = '#fff'; g.beginPath(); g.moveTo(-34, -38); g.lineTo(-22, -50); g.stroke(); g.restore(); });
      line(7, 40, 182, 180, 174, 330, 186, 484, 176); drip(92, 166, 20, 214, 168, 18, 424, 166, 22);
    });
  }
  const letters = dev => {
    if (abc) return abc; const c = document.createElement('canvas'), W = c.width = 1024, H = c.height = 1024, g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.strokeStyle = g.fillStyle = '#fff'; g.lineWidth = 7.6; g.lineCap = g.lineJoin = 'round';
    [...Wear.ABC].forEach((k, i) => { const x = i % 16 * 32 + 6.5, y = (i >> 4) * 64 + 57; for (const l of STROKES[k]) { g.beginPath(); for (let j = 0; j < l.length; j += 2) g.lineTo(x + l[j] * 4.75, y - l[j + 1] * 6.25); g.stroke(); } });
    g.font = 'italic 700 34px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('California', 64, 224, 120); words(g);
    const p = g.getImageData(0, 0, W, H).data, D = new Uint8Array(W * H); for (let i = 0; i < D.length; i++) D[i] = p[i * 4]; c.width = c.height = 0;
    return abc = Tex.sent(new pc.Texture(dev, { name: 'plate letters', width: W, height: H, format: pc.PIXELFORMAT_R8, mipmaps: true, minFilter: pc.FILTER_LINEAR_MIPMAP_LINEAR, magFilter: pc.FILTER_LINEAR, addressU: pc.ADDRESS_CLAMP_TO_EDGE, addressV: pc.ADDRESS_CLAMP_TO_EDGE, levels: [D] }));
  };

  // ---------- the picture all patterns are read from: noise that repeats without a seam
  let tex = null; const N = 256;
  function* noise(seed) { let s = seed; for (;;) yield (s = s * 48271 % 2147483647) / 2147483647; }
  function layer(out, seed, px, py, k) { // smooth noise with px by py cells
    const T = new Float32Array(px * py), ease = t => t * t * (3 - 2 * t); for (let i = 0, s = seed; i < T.length; i++) T[i] = (s = s * 48271 % 2147483647) / 2147483647;
    const I = new Uint8Array(N), W = new Float32Array(N), row = new Float32Array(px + 1); for (let x = 0; x < N; x++) { const u = x / N * px; I[x] = u; W[x] = ease(u - I[x]); }
    for (let y = 0, o = 0; y < N; y++) { // first one row of cells between the two above and below, then along it
      const v = y / N * py, j = v | 0, f = ease(v - j), a = j * px, b = (j + 1) % py * px; for (let i = 0; i < px; i++) row[i] = (T[a + i] + (T[b + i] - T[a + i]) * f) * k; row[px] = row[0];
      for (let x = 0; x < N; x++) { const i = I[x], p = row[i]; out[o++] += p + (row[i + 1] - p) * W[x]; }
    }
  }
  const spread = f => { let a = 1e9, b = -1e9; for (const v of f) { if (v < a) a = v; if (v > b) b = v; } for (let i = 0; i < f.length; i++) f[i] = (f[i] - a) / (b - a); return f; };
  Wear.pixels = () => {
    const F = () => new Float32Array(N * N), big = F(), dust = F(), runs = F(), spots = F();
    [[4, 1], [8, .6], [16, .38], [32, .22], [64, .12], [128, .06]].forEach(([p, k], i) => layer(big, 11 + i * 7, p, p, k));
    [[12, .7], [32, .6], [64, .6], [128, .7]].forEach(([p, k], i) => layer(dust, 101 + i * 7, p, p, k));
    [[32, 2, 1], [64, 3, .8], [128, 4, .6], [128, 24, .25]].forEach(([p, q, k], i) => layer(runs, 211 + i * 7, p, q, k));
    const R = noise(977), r = () => R.next().value; // splashes: a drop and its spray
    for (let i = 0; i < 46; i++) { const x = r() * N, y = r() * N, w = 1.6 + 4.5 * r() * r(), l = 1 + .9 * r(); for (let j = -12; j < 13; j++) for (let k = -12; k < 13; k++) { const d = Math.hypot(k, j / l) / w, o = (Math.round(y + j) + N) % N * N + (Math.round(x + k) + N) % N, v = Math.max(0, 1.15 - d * d * .55); if (v > spots[o]) spots[o] = Math.min(1, v); } }
    const L = [spread(big), spread(dust), spread(runs), spots], D = new Uint8Array(N * N * 4); for (let c = 0; c < 4; c++) for (let i = 0; i < N * N; i++) D[i * 4 + c] = Math.round(L[c][i] * 255); return D;
  };
  const grime = dev => tex || (tex = Tex.sent(new pc.Texture(dev, { name: 'grime', width: N, height: N, format: pc.PIXELFORMAT_RGBA8, mipmaps: true, minFilter: pc.FILTER_LINEAR_MIPMAP_LINEAR, magFilter: pc.FILTER_LINEAR, addressU: pc.ADDRESS_REPEAT, addressV: pc.ADDRESS_REPEAT, anisotropy: 4, levels: [Wear.pixels()] })));
}
