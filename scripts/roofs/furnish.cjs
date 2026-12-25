// Puts on every roof what stands there: plant, skylights, vents, panels, decks, and the marks that years leave.
// From the survey where it says so (features and notes of data/area), else by the age, use and size of the house. GUESS then.
//
// A thing is [kind, along, across, turn, length, width, height, tone]: steps of 5 cm and 5 degrees in the frame of the roof
// (origin roof.x, roof.z, first axis roof.along); its place in KINDS is what src/roofs.js draws. See there for each.
const KINDS = [
  'stair', 'lift', 'unit', 'cooler', 'tower', 'screen', 'duct', 'pipe', 'ridge', 'dome', 'saw', 'monitor', 'vent', 'hood', 'turbine', 'hatch',
  'solar', 'deck', 'table', 'sofa', 'umbrella', 'planter', 'mast', 'dish', 'panels', 'tank', 'gull', 'pergola',
  'patch', 'pond', 'stain', 'seam', 'pad', 'drain',
];
const TONE = { grey: 0, beige: 1, white: 2, dark: 3, wall: 4, rust: 5 };

const AIR = /air handler|cooling|condenser|plant|unit|duct|flue|chimney|hvac|fan/i;

// the same dice for the same roof, whatever happens elsewhere
function dice(x, z) {
  let s = Math.abs(Math.round(x * 131) * 7919 + Math.round(z * 137)) % 2147483646 + 1;
  const roll = () => (s = s * 16807 % 2147483647) / 2147483647;
  roll();
  roll();
  return roll;
}

class Roof {
  constructor(space, roof) {
    Object.assign(this, roof);
    this.space = space;
    this.roll = dice(roof.x, roof.z);
    this.list = [];
    this.area = roof.floor.open / 16;
    const text = roof.rec ? [...roof.rec.features || [], roof.rec.look || ''].join(' ') : '';
    this.note = roof.part && roof.part.note || '';
    this.year = roof.facts.year || 0;
    this.use = roof.facts.use || '-';
    this.old = this.year > 0 && this.year < 1960 || !this.year && /brick|concrete/.test(roof.rec && roof.rec.material || '');
    this.has = word => new RegExp(word, 'i').test(text) || new RegExp(word, 'i').test(this.note);
    this.storeys = roof.above / 3.6;
  }

  // from the frame of the roof to the map
  at(a, d) { return [this.x + this.along[0] * a - this.along[1] * d, this.z + this.along[1] * a + this.along[0] * d]; }

  axis(turn) {
    const c = Math.cos(turn * Math.PI / 180), s = Math.sin(turn * Math.PI / 180), [x, z] = this.along;
    return [x * c - z * s, z * c + x * s];
  }

  put(kind, a, d, o = {}) {
    const { turn = 0, l = 0, w = 0, h = 0, tone = 0 } = o;
    this.list.push([KINDS.indexOf(kind), Math.round(a * 20), Math.round(d * 20), Math.round((turn + 720) % 360 / 5), Math.round(l * 20), Math.round(w * 20), Math.round(h * 20), tone]);
  }

  // stands something on free floor and keeps the place; room = the free space it wants around it
  stand(kind, a, d, o, room = .4) {
    const [x, z] = this.at(a, d), u = this.axis(o.turn || 0), half = (o.l || .4) / 2, across = (o.w || .4) / 2;
    if (!this.floor.fits(x, z, u, half, across, room)) return false;
    this.floor.take(x, z, u, half + room * .5, across + room * .5);
    this.put(kind, a, d, o);
    return true;
  }

  // a flat mark: needs roof under it, but may pass under things
  mark(kind, a, d, o) {
    const [x, z] = this.at(a, d);
    if (this.floor.fits(x, z, this.axis(o.turn || 0), o.l / 2, o.w / 2, 0)) { this.put(kind, a, d, o); return true; }
    return false;
  }

  // a place somewhere on the roof, larger parts more often
  somewhere() {
    const f = this.floor;
    for (let n = 0; n < 60; n++) {
      const x = f.x0 + this.roll() * f.nx / 4, z = f.z0 + this.roll() * f.nz / 4;
      if (!f.isFree(x, z)) continue;
      const dx = x - this.x, dz = z - this.z;
      return [dx * this.along[0] + dz * this.along[1], -dx * this.along[1] + dz * this.along[0]];
    }
    return null;
  }

  // tries places until the thing fits
  scatter(kind, count, make, room, tries = 14) {
    const placed = [];
    for (let i = 0; i < count; i++) {
      for (let t = 0; t < tries; t++) {
        const p = this.somewhere();
        if (!p) return placed;
        const o = make(i);
        if (this.stand(kind, p[0], p[1], o, room)) { placed.push({ a: p[0], d: p[1], ...o }); break; }
      }
    }
    return placed;
  }

  between(a, b) { return a + this.roll() * (b - a); }
  chance(p) { return this.roll() < p; }
  one(...list) { return list[Math.min(list.length - 1, Math.floor(this.roll() * list.length))]; }
}

// ---------- the covering: [skin, colour]. gravel, sheet (granulated felt in strips), film (white plastic or coating), paver, boards, turf
const GREYS = /^#(c9c7c0|b9b8b2|e4e2dc|dddcdc|b9bbba)$/i; // the survey's words for "some roof", not a colour that was seen
function covering(r) {
  const seen = r.part && /^#[0-9a-f]{6}/i.test(r.part.c || '') && !GREYS.test(r.part.c) ? [1, 3, 5].map(i => parseInt(r.part.c.slice(i, i + 2), 16)) : null;
  const terrace = r.part && r.part.kind === 'terrace' || /terrace|deck|patio/i.test(r.note);
  const bright = seen ? (seen[0] + 2 * seen[1] + seen[2]) / 4 : 0;
  if (/turf|grass|lawn/i.test(r.note)) return ['turf', [104, 128, 74]];
  if (terrace && r.area < 1500) return r.chance(.35) ? ['boards', [150, 118, 88]] : ['paver', seen || [168, 162, 152]];
  if (seen && bright > 196) return ['film', seen.map(v => Math.min(222, v * .92))];
  if (seen && bright > 150 && r.chance(.5)) return ['film', seen.map(v => v * .95)];
  if (seen) return [r.chance(.65) ? 'sheet' : 'gravel', seen.map(v => v * .92)];
  const t = r.roll();
  if (r.year >= 2005) return t < .7 ? ['film', [206, 205, 200]] : ['sheet', [150, 151, 150]];
  if (r.year >= 1980) return t < .5 ? ['gravel', [142, 134, 121]] : t < .8 ? ['film', [190, 189, 183]] : ['sheet', [120, 121, 122]];
  if (t < .3) return ['gravel', r.one([128, 121, 109], [138, 131, 120], [118, 111, 101])];
  if (t < .72) return ['sheet', r.one([112, 114, 116], [92, 95, 98], [134, 135, 134], [128, 118, 106], [116, 94, 84], [106, 116, 106])];
  if (t < .86) return ['film', [198, 197, 190]];
  return ['sheet', [166, 169, 170]]; // aluminium paint
}

// ---------- what stands on it
function skylights(r) {
  const named = r.has('skylight|roof light'), low = r.storeys < 3.2;
  if (!(named || r.old && low && r.area > 180 && /[IR-]/.test(r.use) && r.chance(.72))) return;
  if (r.area > 700 && r.old && !named && r.chance(.4)) { // raised glass ridges, one per bay
    const l = Math.min(26, Math.sqrt(r.area) * .55), pitch = r.between(8, 10.5);
    if (r.chance(.5)) {
      let any = 0;
      for (let i = -5; i <= 5; i++) if (r.stand('monitor', 0, i * pitch, { l, w: 3, h: 1.5 }, 1.2)) any++;
      if (any) return;
    }
    let any = 0;
    for (let i = -8; i <= 8; i++) if (r.stand('saw', 0, i * 4.2, { l, w: 4, h: 1.9 }, .6)) any++;
    if (any) return;
  }
  const type = r.old ? r.one('ridge', 'ridge', 'dome') : 'dome', size = type === 'ridge' ? { l: r.one(2.4, 3.2, 4.2), w: 1.8, h: .85 } : { l: 1.3, w: 1.3, h: .5 };
  const stepA = Math.max(5.5, size.l + 3.5), stepD = 6.2, most = named ? 24 : 14, reach = Math.ceil(Math.sqrt(r.floor.area) / 5);
  const cells = [];
  for (let i = -reach; i <= reach; i++) for (let j = -reach; j <= reach; j++) cells.push([i * stepA, j * stepD]);
  cells.sort((p, q) => Math.hypot(...p) - Math.hypot(...q));
  let n = 0;
  for (const [a, d] of cells) if (n < most && r.stand(type, a, d, size, 1)) n++;
}

function stairs(r) {
  r.houses = [];
  if (r.storeys < 1.7 || r.area < 90 || r.floor.things > 70) return;
  const wall = r.chance(.55) ? TONE.wall : TONE.grey;
  r.houses.push(...r.scatter('stair', r.area > 1400 ? 2 : 1, () => ({ turn: r.one(0, 90, 180, 270), l: r.between(3.6, 4.8), w: r.between(2.5, 3.1), h: r.between(2.5, 2.9), tone: wall }), .9, 24));
  if (r.storeys > 3.5 && r.area > 260) r.scatter('lift', 1, () => ({ turn: r.one(0, 90), l: r.between(3, 4.4), w: r.between(2.6, 3.4), h: r.between(3.2, 4.4), tone: wall }), .8, 20);
}

function solar(r) {
  const named = r.has('solar');
  if (!named && !(r.year >= 2016 && r.area > 220) && !(r.area > 260 && r.chance(.07))) return;
  const want = named ? Math.min(420, r.area * .4) : Math.min(260, r.area * .28);
  let got = 0;
  for (let t = 0; t < 60 && got < want; t++) {
    const p = r.somewhere();
    if (!p) return;
    const rows = r.one(3, 4, 5, 6), l = r.one(5, 7, 9, 12), o = { turn: r.sunTurn, l, w: rows * 1.55, h: rows / 100 };
    if (r.stand('solar', p[0], p[1], o, .8)) got += l * o.w;
  }
}

function plant(r) {
  const packed = r.has('roof_plant|cooling plant'), high = r.storeys > 6.5 && r.area > 350;
  const metal = () => r.one(TONE.grey, TONE.grey, TONE.beige, TONE.white);
  if (high && !r.has('hip')) {
    const l = Math.min(14, Math.sqrt(r.area) * .42), w = l * .62;
    const [s] = r.scatter('screen', 1, () => ({ turn: r.one(0, 90), l, w, h: 2.8, tone: r.one(TONE.grey, TONE.beige) }), .8, 30);
    if (s) {
      for (const k of [-1, 1]) {
        const c = Math.cos(s.turn * Math.PI / 180), n = Math.sin(s.turn * Math.PI / 180);
        r.put(k < 0 ? 'tower' : 'unit', s.a + c * k * l * .24, s.d + n * k * l * .24, { turn: s.turn, l: Math.min(3.4, l * .34), w: Math.min(3, w * .6), h: k < 0 ? 2.9 : 1.9, tone: TONE.grey });
      }
    }
  }
  const per = { O: 230, R: 170, H: 260, I: 420, '-': 380, M: 1e9, S: 700 }[r.use] || 380;
  const units = r.area < 70 ? 0 : packed ? Math.min(16, Math.round(r.area / 60)) : Math.min(10, Math.round(r.area / per * r.between(.7, 1.3)));
  const tone = metal();
  const big = r.area > 900;
  const placed = r.scatter('unit', units, () => ({ turn: r.one(0, 0, 90, 180), l: r.between(big ? 2.4 : 1.7, big ? 4.6 : 2.6), w: r.between(1.4, big ? 2.2 : 1.7), h: r.between(1.1, big ? 1.9 : 1.4), tone }), 1);
  for (const u of placed) {
    const c = Math.cos(u.turn * Math.PI / 180), s = Math.sin(u.turn * Math.PI / 180), side = r.one(-1, 1);
    if (r.chance(.6)) { // a duct from its end along the roof
      const l = r.between(2.2, big ? 9 : 4.5), from = (u.l + l) / 2 + .35;
      r.stand('duct', u.a + c * from * side, u.d + s * from * side, { turn: u.turn + (side < 0 ? 180 : 0), l, w: .7, h: .55, tone: TONE.grey }, .15);
    }
    if (r.chance(.8)) { // gas and power lines on wooden blocks
      const l = r.between(4, 14), off = u.w / 2 + .5 + r.roll();
      r.mark('pipe', u.a - s * off * side + c * l * .3, u.d + c * off * side + s * l * .3, { turn: u.turn, l, w: .3 });
    }
    r.mark('stain', u.a + r.between(-1, 1), u.d + r.between(-1, 1), { turn: r.between(0, 360), l: 3.4, w: 3.4 });
  }
  if (/[MSH]/.test(r.use) && r.area > 80) { // flats: a small condenser each, in rows
    let left = Math.min(28, Math.round(r.area / 45));
    for (let t = 0; t < 30 && left > 1; t++) {
      const p = r.somewhere(), n = Math.min(left, r.one(2, 3, 4, 5, 6));
      if (!p) break;
      const turn = r.one(0, 90), c = Math.cos(turn * Math.PI / 180), s = Math.sin(turn * Math.PI / 180), [x, z] = r.at(...p);
      if (!r.floor.fits(x, z, r.axis(turn), n * .65, .5, .6)) continue;
      for (let i = 0; i < n; i++) r.put('cooler', p[0] + c * (i - (n - 1) / 2) * 1.3, p[1] + s * (i - (n - 1) / 2) * 1.3, { turn, l: .9, w: .9, h: .85, tone: TONE.beige });
      r.floor.take(x, z, r.axis(turn), n * .65 + .3, .8);
      left -= n;
    }
  }
}

function deck(r) {
  if (!(r.has('roof_deck|roof_terrace') && r.part && r.part.kind !== 'terrace') && !r.facts.feat?.includes('k')) return;
  const [p] = r.scatter('deck', 1, () => ({ turn: r.one(0, 90), l: Math.min(13, Math.sqrt(r.area) * .5) * r.between(.75, 1), w: Math.min(8, Math.sqrt(r.area) * .34) * r.between(.75, 1), h: .14, tone: r.one(TONE.rust, TONE.grey) }), .7, 70);
  if (p) seats(r, p.a, p.d, p.turn, p.l, p.w, .14);
}

// tables, sofas, umbrellas and plants on a rectangle
function seats(r, a, d, turn, l, w, up) {
  const c = Math.cos(turn * Math.PI / 180), s = Math.sin(turn * Math.PI / 180), at = (p, q) => [a + c * p - s * q, d + s * p + c * q];
  const n = Math.max(1, Math.floor(l / 3.2)), m = Math.max(1, Math.floor(w / 3.2));
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < m; j++) {
      const t = r.roll(), p = at((i + .5) * l / n - l / 2, (j + .5) * w / m - w / 2), o = { turn: turn + r.one(0, 90), h: up };
      if (t < .4) r.put('table', ...p, o);
      else if (t < .7) r.put('sofa', ...p, o);
      if (t < .3) r.put('umbrella', ...p, { ...o, tone: r.one(1, 2, 3) });
    }
  }
  for (let i = 0; i < Math.floor(l / 2.4); i++) r.put('planter', ...at((i + .5) * 2.4 - l / 2, -w / 2 + .35), { turn, l: 1.9, w: .5, h: up });
}

function terrace(r) {
  if (!/paver|boards|turf/.test(r.skin) || r.area < 14) return;
  const count = Math.min(14, Math.round(r.area / 16));
  for (let i = 0; i < count; i++) {
    const kind = r.one('table', 'sofa', 'table', 'planter', 'planter'), size = kind === 'planter' ? { l: r.between(1.4, 2.6), w: .55 } : { l: 1.9, w: 1.9 };
    for (let t = 0; t < 12; t++) {
      const p = r.somewhere(), o = { turn: r.one(0, 90), ...size };
      if (!p || !r.stand(kind, ...p, o, .25)) continue;
      if (kind === 'table' && r.chance(.5)) r.put('umbrella', ...p, { ...o, tone: r.one(1, 2, 3) });
      break;
    }
  }
  if (r.area > 70 && r.chance(.3)) r.scatter('pergola', 1, () => ({ turn: r.one(0, 90), l: 4.2, w: 3, h: 2.5, tone: r.one(2, 3, 5) }), .3);
}

function small(r) {
  const flats = /[MSH]/.test(r.use), n = Math.min(26, Math.round(r.area / (flats ? 22 : 55)));
  for (let i = 0; i < n; i++) {
    const kind = r.one('vent', 'vent', 'vent', 'hood', 'turbine', 'hood');
    r.scatter(kind, 1, () => kind === 'vent' ? { h: r.between(.35, .9), tone: r.one(0, 3) } : { l: .5, w: .5, h: r.between(.5, .85), tone: r.one(0, 0, 2) }, .35);
  }
  if (r.area > 60 && r.chance(.5)) r.scatter('hatch', 1, () => ({ turn: r.one(0, 90), l: 1.2, w: .9, h: .35 }), .4);
  if (r.storeys > 4 && r.chance(.45)) r.scatter('mast', 1, () => ({ l: .5, w: .5, h: r.between(3.5, 7) }), .8);
  if (flats && r.chance(.5)) r.scatter('dish', r.one(1, 2, 3), () => ({ turn: r.sunTurn + r.between(-14, 14), l: .7, w: .7, h: 1 }), .3);
  if (r.storeys > 4.5 && r.area > 250 && r.chance(.28)) r.scatter('panels', r.one(2, 3), () => ({ turn: r.one(0, 90, 180, 270), l: 2.4, w: 1.2, h: 2.4 }), .6);
  if (r.old && r.storeys > 3.4 && r.area > 300 && r.chance(.1)) r.scatter('tank', 1, () => ({ l: 3.2, w: 3.2, h: 6.4 }), .8);
}

// ---------- marks of water, tar and years
function marks(r) {
  const felt = /sheet|gravel|film/.test(r.skin);
  if (!felt) return;
  const drains = Math.max(1, Math.min(9, Math.round(r.area / 260)));
  for (let i = 0; i < drains && r.area > 30; i++) {
    for (let t = 0; t < 20; t++) {
      const p = r.somewhere();
      if (!p || !r.stand('drain', ...p, { l: .6, w: .6 }, 1)) continue;
      const size = r.between(3.5, 8);
      if (!r.mark('pond', p[0] + r.between(-.8, .8), p[1] + r.between(-.8, .8), { turn: r.between(0, 360), l: size, w: size * r.between(.6, .95) })) {
        r.mark('pond', ...p, { turn: r.one(0, 90), l: size * .5, w: size * .4 });
      }
      break;
    }
  }
  const spots = (kind, count, make) => {
    for (let i = 0; i < count; i++) {
      for (let t = 0; t < 8; t++) {
        const p = r.somewhere();
        if (p && r.mark(kind, ...p, make())) break;
      }
    }
  };
  spots('pond', Math.min(8, r.area / 180), () => { const l = r.between(2.5, 9); return { turn: r.between(0, 360), l, w: l * r.between(.5, .9) }; });
  spots('patch', Math.min(14, r.area / (r.old ? 75 : 260)), () => ({ turn: r.one(0, 90, 0), l: r.between(1, 5), w: r.between(.8, 2.2), tone: r.one(0, 1, 2, 3) }));
  spots('stain', Math.min(14, r.area / 90), () => { const l = r.between(1.5, 6); return { turn: r.between(0, 360), l, w: l * r.between(.4, 1) }; });
  if (r.skin !== 'film') spots('seam', Math.min(9, r.area / 130), () => ({ turn: r.one(0, 90), l: r.between(4, 16), w: .32 }));
}

// rubber mats from the stair to the units, an L of single plates
function walkway(r) {
  const [h] = r.houses, units = r.list.filter(t => KINDS[t[0]] === 'unit').slice(0, 3);
  if (!h || !units.length) return;
  const step = 1.02;
  // as many plates as fit from a place on, one after the other
  const row = (a, d, turn, l) => {
    const u = r.axis(turn), [x, z] = r.at(a, d);
    let first = -1;
    for (let i = 0; i <= Math.ceil(l / step); i++) {
      const p = [x + u[0] * i * step, z + u[1] * i * step], good = i * step < l && r.floor.fits(...p, u, .46, .46);
      if (good && first < 0) first = i;
      if (good || first < 0) continue;
      const c = Math.cos(turn * Math.PI / 180), s = Math.sin(turn * Math.PI / 180);
      r.put('pad', a + c * first * step, d + s * first * step, { turn, l: (i - first) * step });
      first = -1;
    }
    r.floor.sweep(x + u[0] * l / 2, z + u[1] * l / 2, u, l / 2, .2, (px, pz) => { if (r.floor.isFree(px, pz)) r.floor.take(px, pz, u, 0, 0); });
  };
  for (const u of units) {
    const a1 = u[1] / 20, d1 = u[2] / 20;
    row(h.a, h.d, a1 > h.a ? 0 : 180, Math.abs(a1 - h.a) + .5);
    row(a1, h.d, d1 > h.d ? 90 : 270, Math.abs(d1 - h.d));
  }
}

module.exports = function furnish(space, roofs) {
  const out = [];
  let gulls = 0;
  for (const data of roofs) {
    const r = new Roof(space, data);
    [r.skin, r.tint] = covering(r);
    // panels look south; +z is south-east on this map, so turn the rows to whichever side of the house comes closest
    r.sunTurn = [0, 90, 180, 270].reduce((best, t) => { const u = r.axis(t), v = r.axis(best); return u[0] * .7 - u[1] * -.7 > v[0] * .7 - v[1] * -.7 ? t : best; }, 0);
    r.houses = [];
    const machine = AIR.test(r.note) && r.area < 90; // this surface is the lid of a machine or a shaft, not a roof
    const free = !machine && !/pitched|court|well/i.test(r.note);
    if (machine) r.scatter('hood', r.area > 6 ? 2 : 1, () => ({ l: .8, w: .8, h: .4 }), .1);
    if (free) {
      if (/paver|boards|turf/.test(r.skin)) terrace(r);
      else {
        stairs(r);
        deck(r);
        solar(r);
        skylights(r);
        plant(r);
        walkway(r);
        small(r);
      }
      marks(r);
      if (r.area > 150 && gulls < 70 && r.chance(.12)) {
        gulls += r.scatter('gull', r.one(1, 2, 3, 5), () => ({ turn: r.between(0, 360), l: .4, w: .4 }), .3).length;
      }
    }
    out.push(r);
  }
  return out;
};
module.exports.KINDS = KINDS;
