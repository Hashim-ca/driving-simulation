// Hurt: shows what is broken on the player's car, and says on a tap what that does to the drive. Hurt.read is a pure sum (tests/hurt.js); Hurt.Card shows it beside the Repair button.
//
//   Hurt.read(D, car)   D: the wreck (damage.js)   car: { askew, top } of car.js, what it does to the drive
//                       -> { lines: [{ key, text, bad }], at most three, the worst for the driving first; looks only when nothing worse is there; empty for a scratch
//                            wheel: [FL, FR, RL, RR], glass: [front, rear], engine, water: [left, right], wing: 0 whole, 1 hurt, 2 broken }
//   new Hurt.Card(box)  .step(dt, car) every picture: the car from above, as bent as it is, beside Repair; a tap brings the lines for OPEN seconds, another one sends them away. .clear() after mending
//   Hurt.draw(canvas, pic, h, D)   the picture: pic of Dented.above, h of Hurt.read
//
// A line stands here only if its cause is there: every number below is one that car.js or damage.js reckons with.
const Hurt = {};
{
  const { abs, max, min, hypot, round, PI } = Math, SIDE = ['Front left', 'Front right', 'Rear left', 'Rear right'], OPEN = 6;
  const PARTS = { bumperF: 0, bumperR: 1, bonnet: 2, lid: 3, doorL: 4, doorR: 5, wingFL: 6, wingFR: 7, wingRL: 8, wingRR: 9, mirrorL: 10, mirrorR: 11, lampFL: 12, lampFR: 13, lampRL: 14, lampRR: 15, spoiler: 18, exhaust: 19 };
  const PULL = .006; // rad at the front wheels that the driver holds against: from here on one feels it. car.askew is to the left when the car pulls to the right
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

  // The card: the car from above, nose up, drawn from the bent metal itself (Dented.above, by way of Wreck.top). It stands in one place, comes in the moment of the blow and says nothing by itself;
  // a tap brings the words. Over the metal go the things one cannot see from above: tires, engine, radiators, and the wing, which is no part of the body
  const TONE = ['#dfe4e7', '#ffb020', '#ff5a2a'], WHEELS = [[-.80, -1.26], [.80, -1.26], [-.80, 1.19], [.80, 1.19]], PAUSE = .12;
  Hurt.draw = (canvas, pic, h, D) => {
    const g = canvas.getContext('2d'), k = pic.w / 2 / 1.10; if (canvas.width !== pic.w) { canvas.width = pic.w; canvas.height = pic.h; }
    g.setTransform(1, 0, 0, 1, 0, 0); g.putImageData(new ImageData(pic.data, pic.w, pic.h), 0, 0); g.setTransform(k, 0, 0, k, pic.w / 2, pic.h / 2); g.lineWidth = .035; g.strokeStyle = '#101416';
    const box = (x, y, w, l, turn, tone, a = 1) => { g.save(); g.translate(x, y); g.rotate(turn); g.globalAlpha = a; g.fillStyle = TONE[tone]; g.beginPath(); const r = min(w, l) * .3, X = w / 2, Y = l / 2; g.moveTo(r - X, -Y); g.arcTo(X, -Y, X, Y, r); g.arcTo(X, Y, -X, Y, r); g.arcTo(-X, Y, -X, -Y, r); g.arcTo(-X, -Y, X, -Y, r); g.closePath(); g.fill(); if (a === 1) g.stroke(); g.restore(); };
    WHEELS.forEach(([x, z], i) => { if (h.wheel[i]) { const w = D.wheel[i]; box(x, z + w.back, .30, .68, max(-.5, min(.5, -w.toe)), h.wheel[i]); } });
    if (h.engine) box(0, 1.62, .62, .46, 0, h.engine); h.water.forEach((t, i) => { if (!t) return; const x = i ? .60 : -.60, y = -1.74, r = .17; g.fillStyle = TONE[t]; g.beginPath(); g.moveTo(x, y - r * 2.1); g.quadraticCurveTo(x + r, y - r * .9, x + r, y); g.arc(x, y, r, 0, PI); g.quadraticCurveTo(x - r, y - r * .9, x, y - r * 2.1); g.fill(); g.stroke(); }); // a drop where water runs out
    if (h.wing < 2) box(0, WING.z, WING.w, WING.l, h.wing ? .12 : 0, h.wing); else box(0, WING.z, WING.w, WING.l, 0, 2, .42);
  };
  const WING = Hurt.WING = { z: 2.02, w: 1.76, l: .26 };
  Hurt.Card = class {
    constructor(box) {
      this.box = box; box.innerHTML = '<button aria-label="What is broken" aria-expanded="false"><canvas width="146" height="320"></canvas></button><p role="status"></p>'; this.key = box.firstChild; this.pic = this.key.firstChild; this.text = box.lastChild;
      box.onclick = () => { if (this.said) this.open(!this.wide); }; this.clear();
    }
    clear() { this.said = this.look = ''; this.keys = new Set(); this.seen = -1; this.left = this.tick = 0; this.drawn = null; this.show(false); this.open(false); this.text.textContent = ''; }
    show(on) { if (this.on !== on) { this.on = on; this.box.classList.toggle('on', on); } }
    open(on) { this.left = on ? OPEN : 0; if (this.wide === on) return; this.wide = on; this.box.classList.toggle('open', on); if (this.box.parentNode) this.box.parentNode.classList.toggle('open', on); /* upright, Repair comes with the words */ this.key.setAttribute('aria-expanded', on); }
    step(dt, car) {
      const D = car.D; if (!D || D.whole) { if (this.said) this.clear(); return; }
      if (this.left > 0 && (this.left -= dt) <= 0) this.open(false); this.tick -= dt; const pic = Wreck.top || Wreck.whole; if (!pic || this.tick > (D.n !== this.seen || pic !== this.drawn ? .25 - PAUSE : 0)) return; // at once after a blow, else four times a second
      this.tick = .25; this.seen = D.n; const h = Hurt.read(D, car); if (!h.lines.length) return; // a scratch
      const look = `${h.wheel}${h.engine}${h.water}${h.wing}`; if (pic !== this.drawn || look !== this.look) { this.drawn = pic; this.look = look; Hurt.draw(this.pic, pic, h, D); }
      const said = h.lines.map(l => l.text).join('. '), news = h.lines.some(l => l.bad && !this.keys.has(l.key)); this.show(true); if (said === this.said) return; this.said = said; for (const l of h.lines) this.keys.add(l.key);
      this.text.replaceChildren(...h.lines.map(l => { const b = document.createElement('span'); b.className = l.bad ? 'bad' : 'light'; b.textContent = l.text; return b; }));
      if (news && this.key.animate && !matchMedia('(prefers-reduced-motion:reduce)').matches) this.key.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.14)', offset: .3 }, { transform: 'scale(1)' }], { duration: 420, easing: 'ease-out' }); // something new that one feels in the drive
    }
  };
}
if (typeof module !== 'undefined' && module.exports) module.exports = Hurt;
