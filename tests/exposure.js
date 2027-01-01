// Does the eye open in the shade and close in the sun? Runs Look.step (src/look.js) against a made-up street. Run: node tests/exposure.js
'use strict';
const fs = require('fs'), text = fs.readFileSync(__dirname + '/../src/look.js', 'utf8');
const body = text.match(/Look\.step = \(dt, eye, f, cut\) => \{[^]*?\n {2}\};/)[0], ahead = text.match(/const SEEN = \[.*?\]\];/)[0];
let lift = 1;
const app = { scene: { exposure: 0 } }, Look = {}, place = { sun: 1, open: 1 };
new Function('app', 'Look', 'Sky', 'Light', `let now = 0, mean = 0, turning = false, span = 0; ${ahead} ${body}`)(app, Look, { sunDir: [-.8, .45, .4], sunny: () => place.sun }, { open: () => place.open, lift: k => { lift = k; } });

let bad = 0;
const ok = (what, good, value) => { if (!good) bad++; console.log(good ? 'ok  ' : 'FAIL', what, value); };
const AWAY = { x: .89, z: -.45 }, INTO = { x: -.89, z: .45 }, eye = { x: 0, z: 0 };
const settled = (sun, open, f) => { Object.assign(place, { sun, open }); Look.step(0, eye, f, true); return +(app.scene.exposure * lift).toFixed(2); };
const half = settled(.5, 1, AWAY), third = settled(.33, .6, AWAY), sun = settled(1, 1, AWAY), into = settled(1, 1, INTO), shade = settled(0, .5, AWAY);
ok('in the sun', Math.abs(sun - 1) < .05, sun);
ok('with half the street in the sun it opens a little', half > 1 && half < 1.5, half);
ok('with a third of it in the sun it opens about two thirds of the way', third > 1.6 && third < 2.4, third);
ok('towards the sun it closes a little', into < sun * .85 && into > sun * .65, into);
ok('in a shaded street the shade gets lighter', shade > 2.1 && shade < 3.2, shade);
ok('but the whole picture opens by less than half a stop, or the sky would bleach', app.scene.exposure < 1.4, +app.scene.exposure.toFixed(2));

// Exercise the real camera handoff. Entering the seat cuts once, then the
// driver should still adapt as the car passes from sun to shade.
const main = fs.readFileSync(__dirname + '/../src/main.js', 'utf8');
const camera = new Function(main.replace(/^\{$/m, '{ return camera;'))();
const switchView = main.match(/const cut = snap[^;]+; camera\(dt\);/)[0];
const noop = () => {}, transform = { set: noop, copy: () => transform, mul: noop, slerp: noop, setFromEulerAngles: noop, transformPoint: noop };
const seat = require('node:vm').runInNewContext(`${camera}\ndt => { ${switchView} return cut; }`, {
  state: 'drive', camMode: 2, snap: true, alpha: 1, reduce: false, R2D: 180 / Math.PI,
  app: { graphicsDevice: { width: 844, height: 390 } }, City: { mats: {} }, wPx: { setValue: noop },
  car: { p: [0, 0, 0], pp: [0, 0, 0], q: [], pq: [] }, cp: transform, qa: transform, qb: transform, EU: transform,
  player: { setPosition: noop, setRotation: noop, getRotation: noop, children: [{ setLocalEulerAngles: noop, getWorldTransform: () => transform }] },
  cam: { camera: { nearClip: .2, fov: 60 }, setPosition: noop, setRotation: noop },
  Cabin: { view: () => ({ p: [0, 1, 0], yaw: 0, pitch: 0, fov: 60 }) }, orb: { y: 0, p: 0 },
  stand: noop, spoiler: noop, ignite: noop, cockpit: noop, roam: noop, seatYaw: noop
});
Object.assign(place, { sun: 1, open: 1 });
Look.step(1 / 60, eye, AWAY, seat(1 / 60));
ok('entering the seat adapts at once', Math.abs(app.scene.exposure * lift - sun) < .01, app.scene.exposure * lift);
Object.assign(place, { sun: 0, open: .5 });
let last = app.scene.exposure * lift, fastest = 0;
for (let i = 0; i < 600; i++) { Look.step(1 / 60, eye, AWAY, seat(1 / 60)); const seen = app.scene.exposure * lift; fastest = Math.max(fastest, Math.log2(seen / last) * 60); last = seen; }
ok('driving into the shade it gets there within ten seconds', last > shade * .9, +last.toFixed(2));
ok('never faster than a stop a second', fastest < 1, fastest.toFixed(2) + ' stops a second');
process.exit(bad ? 1 : 0);
