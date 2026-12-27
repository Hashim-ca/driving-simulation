// Hurt: says what is broken on the player's car, and what that does to the drive. Hurt.read is a pure sum (tests/hurt.js); Hurt.Card shows it beside the Repair button.
//
//   Hurt.read(D, car)   D: the wreck (damage.js)   car: { askew, top } of car.js, what it does to the drive
//                       -> { lines: [{ key, text, bad }], at most three, the worst for the driving first; looks only when nothing worse is there; empty for a scratch
//                            wheel: [FL, FR, RL, RR], glass: [front, rear], engine, water: [left, right], wing: 0 whole, 1 hurt, 2 broken }
//   new Hurt.Card(box)  .step(dt, car) every picture: comes when the blow is over, stays OPEN seconds, then only the little car stays; a tap opens it again. .clear() after mending
//   Hurt.outline(D, level)   the outline of the body from above as it is now, as an SVG path: level 0 all of it, 1 where it is bent, 2 where it is deep in
//
// A line stands here only if its cause is there: every number below is one that car.js or damage.js reckons with.
const Hurt = {};
{
  const { abs, max, min, hypot, round } = Math, SIDE = ['Front left', 'Front right', 'Rear left', 'Rear right'], OPEN = 5, CALM = .7;
  const PARTS = { bumperF: 0, bumperR: 1, bonnet: 2, lid: 3, doorL: 4, doorR: 5, wingFL: 6, wingFR: 7, wingRL: 8, wingRR: 9, mirrorL: 10, mirrorR: 11, lampFL: 12, lampFR: 13, lampRL: 14, lampRR: 15, spoiler: 18, exhaust: 19 };
  const PULL = .006; // rad at the front wheels that the driver holds against: from here on one feels it. car.askew is to the left when the car pulls to the right
  const BENT = .02, DEEP = .15; // metres: from where on the outline counts as bent, and as deep in
  const depth = (D, i) => hypot(D.ux[i], D.uz[i]);

  Hurt.read = (D, car = {}) => {
    const out = { lines: [], wheel: [0, 0, 0, 0], glass: [0, 0], engine: 0, water: [0, 0], wing: 0 }; if (!D || D.whole) return out;
    const L = [], say = (weight, key, text, bad = true) => L.push({ weight, key, text, bad }), E = D.engine, leak = D.leak, part = n => D.part[PARTS[n]], W = D.wheel;
    const askew = car.askew || 0, pull = abs(askew) < PULL ? '' : askew < 0 ? 'left' : 'right'; let told = false; // the pull is said once, with what causes it

    // tires. A front one without air drags its own side back
    const flat = [0, 1, 2, 3].filter(i => W[i].air < .3 || W[i].shred > .5), losing = [0, 1, 2, 3].filter(i => !flat.includes(i) && W[i].air < .97 && leak.air[i] > 0), front = flat.filter(i => i < 2).length;
    if (flat.length === 1) {
      const i = flat[0], drag = i < 2 && pull === (i ? 'right' : 'left'), bare = W[i].shred > .5; told = drag;
      say(i < 2 ? 82 : 78, 'flat' + i + bare, `${SIDE[i]} tire ${bare ? 'gone' : 'flat'}, ${drag ? 'pulls ' + pull : 'less grip'}`);
    } else if (flat.length) say(86, 'flats' + flat.join(''), `${flat.length === 4 ? 'All four' : flat.length === 3 ? 'Three' : front === 2 ? 'Both front' : !front ? 'Both rear' : (flat[0] ^ flat[1]) === 2 ? flat[0] ? 'Both right' : 'Both left' : 'Two'} tires flat, little grip`);
    for (const i of losing) say(50 - i, 'air' + i, `${SIDE[i]} tire losing air`, false);

    // the engine in the tail, its radiators in the front corners
    if (E.dead) say(100, 'dead', 'Engine dead, no power');
    else {
      if (E.heat > .95) say(74, 'boils', 'Engine boiling, much less power'); else if (E.heat > .55) say(72, 'hot', 'Engine overheating, less power');
      else if (leak.water > 0) say(60, 'water', E.water > .02 ? 'Radiator leaking, engine will overheat' : 'Radiator empty, engine heating up', E.water < .5);
      if (E.knock > .25) say(76, 'knock', E.oil < .3 ? 'Engine out of oil, about to fail' : 'Engine about to fail'); else if (leak.oil > 0) say(64, 'oil', E.oil > .02 ? 'Oil leaking, engine will fail' : 'Oil gone, engine will fail');
      if (E.heat <= .55 && E.knock <= .25) { if (E.miss > .06) say(66, 'miss', 'Engine misfiring, less power'); else if (E.power < .9) say(58, 'weak', 'Engine damaged, less power'); }
    }

    // the frame, the wheels, what the air needs
    const top = car.top < 90 ? round(car.top * 2.237) : 0; if (top) say(top < 32 ? 90 : 62, 'limp', top < 32 ? `Limping, ${top} mph at most` : `Front end bent, ${top} mph at most`);
    const bent = i => abs(W[i].toe) > .02 || abs(W[i].camber) > .03 || W[i].rim > .3;
    if (!told && pull) { const f = D.skew || bent(0) || bent(1), r = bent(2) || bent(3); if (f || r) { say(56, 'bent', `${f ? 'Steering' : 'Rear axle'} bent, pulls ${pull}`); told = true; } }
    for (let i = 0; i < 4; i++) {
      if (flat.includes(i)) continue;
      if (abs(W[i].back) > .1) say(46, 'rubs' + i, `${SIDE[i]} wheel pushed back, drags`); else if (W[i].rim > .3) say(36, 'rim' + i, `${SIDE[i]} wheel bent, shakes`, false);
    }
    if (part('spoiler') === 3) say(34, 'wing', 'Rear wing gone, less grip'); else if (part('spoiler') === 2) say(28, 'wing2', 'Rear wing hanging, less grip', false);
    if (part('bumperF') === 3) say(26, 'lip', 'Front bumper gone, less grip', false);

    // only looks: when nothing worse is there
    if (!L.length) {
      const G = D.glass, is = (n, name) => { const p = part(n); if (p > 1) say(p * 2 + 6, n, `${name} ${p === 3 ? 'gone' : 'hanging'}`, false); }, lamp = (n, name) => { if (part(n) > 1) say(7, n, `${name} broken`, false); };
      if (G[0] > .08) say(16, 'pane0', 'Windshield cracked', false); if (G[1] >= 1) say(15, 'pane1', 'Rear window smashed', false); if (G[2] >= 1) say(14, 'pane2', 'Left window smashed', false); if (G[3] >= 1) say(14, 'pane3', 'Right window smashed', false);
      is('bumperF', 'Front bumper'); is('bumperR', 'Rear bumper'); is('doorL', 'Left door'); is('doorR', 'Right door'); is('mirrorL', 'Left mirror'); is('mirrorR', 'Right mirror'); is('exhaust', 'Exhaust');
      lamp('lampFL', 'Left headlight'); lamp('lampFR', 'Right headlight'); lamp('lampRL', 'Left taillight'); lamp('lampRR', 'Right taillight');
      if (!L.length) { let m = 0; for (let i = 0; i < D.ux.length; i++) m = max(m, depth(D, i)); if (m > .04) say(1, 'dent', 'Only dented, drives fine', false); }
    }
    L.sort((a, b) => b.weight - a.weight); out.lines = L.slice(0, 3).map(({ key, text, bad }) => ({ key, text, bad }));

    for (let i = 0; i < 4; i++) out.wheel[i] = flat.includes(i) || abs(W[i].back) > .1 ? 2 : losing.includes(i) || bent(i) ? 1 : 0;
    out.glass[0] = D.glass[0] > .08 ? 1 : 0; out.glass[1] = D.glass[1] >= 1 ? 2 : 0;
    out.engine = E.dead || E.heat > .55 || E.knock > .25 ? 2 : leak.oil > 0 || E.miss > .06 || E.power < .9 ? 1 : 0;
    if (leak.water > 0) { const k = E.water < .5 ? 2 : 1; if (leak.x <= 0) out.water[0] = k; if (leak.x >= 0) out.water[1] = k; }
    out.wing = max(0, part('spoiler') - 1); return out;
  };

  // The body is drawn with its nose up, 40 units to the metre
  const at = (D, i) => { const s = D.shape.at, n = D.ux.length, o = (i + n) % n; return `${round((s[o * 7] + D.ux[o]) * 40)} ${round((s[o * 7 + 1] + D.uz[o]) * 40)}`; };
  Hurt.outline = (D, level = 0) => {
    const n = D.ux.length; let p = ''; if (!level) { for (let i = 0; i < n; i++) p += (i ? 'L' : 'M') + at(D, i); return p + 'Z'; }
    const from = level > 1 ? DEEP : BENT, till = level > 1 ? 1e9 : DEEP, on = i => { const d = depth(D, (i + n) % n); return d > from && d <= till; };
    for (let i = 0; i < n; i++) if (on(i)) p += (on(i - 1) && i ? 'L' + at(D, i) : `M${at(D, i - 1)}L${at(D, i)}`) + (on(i + 1) && i < n - 1 ? '' : 'L' + at(D, i + 1)); return p;
  };

  const TONE = ['', 'light', 'bad'], svg = `<svg viewBox="-54 -108 108 216" aria-hidden="true">${[[-44, -64], [30, -64], [-46, 32], [30, 32]].map(([x, y], i) => `<rect class="w" x="${x}" y="${y}" width="${i > 1 ? 16 : 14}" height="30" rx="5"/>`).join('')}<path class="body"/><path class="edge light"/><path class="edge bad"/>`
    + '<path class="p" d="M-27-24Q0-38 27-24L22-4Q0-11-22-4Z"/><path class="p" d="M-20 30Q0 35 20 30L25 47Q0 55-25 47Z"/><rect class="e" x="-17" y="56" width="34" height="17" rx="5"/><circle class="r" cx="-23" cy="-74" r="8"/><circle class="r" cx="23" cy="-74" r="8"/><path class="s" d="M-34 82H34"/></svg>';
  Hurt.Card = class {
    constructor(box) {
      this.box = box; box.innerHTML = `<button aria-label="What is broken" aria-expanded="false">${svg}</button><p role="status"></p>`; this.key = box.firstChild; this.text = box.lastChild; const q = s => [...box.querySelectorAll(s)];
      this.w = q('.w'); this.p = q('.p'); this.e = q('.e'); this.r = q('.r'); this.s = q('.s'); this.body = q('.body,.edge'); box.onclick = () => { if (this.said) this.open(this.left <= 0); }; this.clear();
    }
    clear() { this.said = ''; this.keys = new Set(); this.seen = -1; this.left = this.calm = this.tick = 0; this.shape = null; this.show(false); this.open(false); this.text.textContent = ''; }
    show(on) { if (this.on !== on) { this.on = on; this.box.classList.toggle('on', on); } }
    open(on) { this.left = on ? OPEN : 0; if (this.wide === on) return; this.wide = on; this.box.classList.toggle('open', on); this.key.setAttribute('aria-expanded', on); }
    step(dt, car) {
      const D = car.D; if (!D || D.whole) { if (this.said) this.clear(); return; }
      if (this.left > 0 && (this.left -= dt) <= 0) this.open(false); if (D.n !== this.seen) { this.seen = D.n; this.calm = CALM; } if ((this.calm -= dt) > 0) return; // the blow first, then the words
      if ((this.tick -= dt) > 0) return; this.tick = .25; const h = Hurt.read(D, car), said = h.lines.map(l => l.text).join('. '); if (!said) return; // a scratch
      if (this.shape !== D.n) { this.shape = D.n; this.body.forEach((e, i) => e.setAttribute('d', Hurt.outline(D, i))); }
      const tint = (L, V) => L.forEach((e, i) => { const c = TONE[V[i]]; if (e.dataset.t !== c) { e.dataset.t = c; e.classList.remove('light', 'bad'); if (c) e.classList.add(c); } }); tint(this.w, h.wheel); tint(this.p, h.glass); tint(this.e, [h.engine]); tint(this.r, h.water); tint(this.s, [h.wing]);
      if (said === this.said) return; const news = h.lines.some(l => !this.keys.has(l.key)); this.said = said; for (const l of h.lines) this.keys.add(l.key); // by itself it opens only for something new, not because a number changed or something was mended by a worse one
      this.show(true); this.text.replaceChildren(...h.lines.map(l => { const b = document.createElement('span'); b.className = l.bad ? 'bad' : 'light'; b.textContent = l.text; return b; })); if (news) this.open(true);
    }
  };
}
if (typeof module !== 'undefined' && module.exports) module.exports = Hurt;
