// Draws the charts of the README from docs/charts/data.json (scripts/charts/measure.cjs) and scripts/charts/recorded.json, each once for light and once for dark pages.
//   node scripts/charts/draw.mjs [name ...]      writes docs/charts/<name>-light.svg and -dark.svg
import { readFileSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = dirname(fileURLToPath(import.meta.url)), OUT = join(HERE, '../../docs/charts'), D = JSON.parse(readFileSync(join(OUT, 'data.json'))), R = JSON.parse(readFileSync(join(HERE, 'recorded.json')));
const only = process.argv.slice(2), W = 560;

// ---------------------------------------------------------------- colours: three series at most, told apart by everybody in both modes; text never wears them
const THEME = {
  light: { page: '#ffffff', ink: '#191919', soft: '#5f5f5f', grid: '#e8e8e8', axis: '#b5b5b5', a: '#257de0', b: '#f47230', c: '#00b894', mute: '#c9c9c9', ramp: ['#ffffff', '#cce3fd', '#84b9f3', '#338ced', '#1757ac', '#0b2c5c'], steps: ['#84b9f3', '#2370cd', '#0e3d7e'], body: '#f1f1f1' },
  dark: { page: '#191919', ink: '#efefef', soft: '#a6a6a6', grid: '#303030', axis: '#5a5a5a', a: '#338ced', b: '#e76624', c: '#00a888', mute: '#565656', ramp: ['#191919', '#0e3d7e', '#1b64be', '#338ced', '#9dc8f7', '#f2f8ff'], steps: ['#1b64be', '#519ced', '#b6d5f8'], body: '#262626' },
};
let T = THEME.light;
const n1 = v => +v.toFixed(1), esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const text = (x, y, s, { at = 'start', size = 14, bold = false, ink = T.ink, more = '' } = {}) => `<text x="${n1(x)}" y="${n1(y)}" text-anchor="${at}" font-size="${size}"${bold ? ' font-weight="650"' : ''} fill="${ink}" ${more}>${esc(s)}</text>`;
const line = (x1, y1, x2, y2, c = T.grid, w = 1, dash = '') => `<line x1="${n1(x1)}" y1="${n1(y1)}" x2="${n1(x2)}" y2="${n1(y2)}" stroke="${c}" stroke-width="${w}"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`;
const path = (P, c, w = 2, { fill = 'none', close = false, more = '' } = {}) => `<path d="M${P.map(p => n1(p[0]) + ' ' + n1(p[1])).join('L')}${close ? 'Z' : ''}" fill="${fill}" stroke="${c}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round" ${more}/>`;
const dot = (x, y, c, r = 5) => `<circle cx="${n1(x)}" cy="${n1(y)}" r="${r}" fill="${c}" stroke="${T.page}" stroke-width="2"/>`;
const across = (x, y, w, h, c) => w > 5 ? `<path d="M${n1(x)} ${n1(y)}h${n1(w - 4)}q4 0 4 4v${h - 8}q0 4 -4 4h${n1(4 - w)}z" fill="${c}"/>` : `<rect x="${n1(x)}" y="${n1(y)}" width="${n1(Math.max(w, 1))}" height="${h}" fill="${c}"/>`;
const upright = (x, y, w, y0, c) => y0 - y > 5 ? `<path d="M${n1(x)} ${n1(y0)}V${n1(y + 4)}q0 -4 4 -4h${n1(w - 8)}q4 0 4 4V${n1(y0)}z" fill="${c}"/>` : `<rect x="${n1(x)}" y="${n1(Math.min(y, y0 - 1))}" width="${n1(w)}" height="${n1(Math.max(1, y0 - y))}" fill="${c}"/>`;
const scale = (a, b, p, q) => v => p + (v - a) / (b - a) * (q - p);
const goal = (x0, x1, y, s, below = false) => line(x0, y, x1, y, T.soft, 1.5, '6 4') + text(x1, y + (below ? 17 : -7), s, { at: 'end', size: 13, ink: T.soft });
/** Axes of one panel: names above the left corner and under the right one, hairline grid across. */
function axes(box, xs, ys, X, Y, { x = '', y = '', xf = String, yf = String } = {}) {
  const [x0, y0, x1, y1] = box; let s = ''; for (const v of ys) s += line(x0, Y(v), x1, Y(v)) + text(x0 - 7, Y(v) + 4.5, yf(v), { at: 'end', size: 13, ink: T.soft });
  for (const v of xs) s += line(X(v), y1, X(v), y1 + 4, T.axis) + text(X(v), y1 + 19, xf(v), { at: 'middle', size: 13, ink: T.soft });
  return s + line(x0, y1, x1, y1, T.axis) + (x ? text(x1, y1 + 37, x, { at: 'end', size: 13, ink: T.soft }) : '') + (y ? text(0, y0 - 11, y, { size: 13, ink: T.soft }) : '');
}
const legend = (y, L, x = 0) => L.map(([name, c, kind]) => { const s = (kind === 'line' ? line(x, y - 4.5, x + 18, y - 4.5, c, 3) : `<rect x="${x + 3}" y="${y - 10}" width="12" height="12" rx="2" fill="${c}"/>`) + text(x + 24, y, name, { size: 13.5 }); x += 24 + name.length * 7.1 + 18; return s; }).join('');
const comma = v => v.toLocaleString('en-US');

// ---------------------------------------------------------------- a small PNG for the spectrogram
const crc = b => { let c = ~0; for (const v of b) { c ^= v; for (let k = 0; k < 8; k++) c = c & 1 ? c >>> 1 ^ 0xEDB88320 : c >>> 1; } return ~c >>> 0; };
const chunk = (t, d) => { const b = Buffer.concat([Buffer.from(t), d]), o = Buffer.alloc(b.length + 8); o.writeUInt32BE(d.length); b.copy(o, 4); o.writeUInt32BE(crc(b), b.length + 4); return o; };
function png(w, h, at, colours) {
  const head = Buffer.alloc(13); head.writeUInt32BE(w); head.writeUInt32BE(h, 4); head.set([8, 3, 0, 0, 0], 8); const raw = Buffer.alloc((w + 1) * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) raw[y * (w + 1) + 1 + x] = at(x, y);
  return 'data:image/png;base64,' + Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('PLTE', Buffer.from(colours.flat())), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]).toString('base64');
}
const hex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), blend = (stops, u) => { const k = Math.min(stops.length - 2, Math.floor(u * (stops.length - 1))), t = u * (stops.length - 1) - k, a = hex(stops[k]), b = hex(stops[k + 1]); return a.map((v, i) => Math.round(v + (b[i] - v) * t)); };

// ---------------------------------------------------------------- the charts: each returns { title, sub, h, body, source }, its body drawn from y = 0 down
const CHARTS = {
  'engine-spectrogram'() {
    const S = D.spectrogram, x0 = 46, x1 = W, y0 = 26, y1 = 330, X = scale(S.from, S.to, x0, x1), Y = scale(0, S.top, y1, y0), raw = Buffer.from(S.data, 'base64');
    const image = png(S.w, S.h, (x, y) => raw[x * S.h + (S.h - 1 - y)], Array.from({ length: S.levels }, (_, i) => blend(T.ramp, i / (S.levels - 1))));
    let s = `<image x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}" preserveAspectRatio="none" href="${image}"/>`; const L = S.log.filter(q => q[4] && q[1] > 0);
    s += axes([x0, y0, x1, y1], [2, 4, 6, 8, 10, 12, 14, 16], [], X, Y, { x: 'seconds', y: 'hertz' }); for (const v of [0, 500, 1000, 1500]) s += text(x0 - 7, Y(v) + 4.5, comma(v), { at: 'end', size: 13, ink: T.soft });
    s += path(L.filter((q, i) => i % 3 === 0).map(q => [X(q[0]), Y(q[1] / 20)]), T.b, 2, { more: 'stroke-dasharray="3 5"' });
    let was = 0, from = 0; const mark = (c, a, b) => { if (b - a > .7 && c) s += text(X((a + b) / 2), y0 - 7, c, { at: 'middle', size: 14, bold: true }); }; for (const q of S.log) { if (q[0] < 2.6 || q[0] > 12) continue; if (q[2] !== was) { mark(was, from, q[0]); was = q[2]; from = q[0]; } } mark(was, from, 12);
    s += text(X(2.5) - 6, y0 - 7, 'gear', { at: 'end', size: 13, ink: T.soft }) + text(X(13.1), y0 - 7, 'foot off, then brakes', { size: 13, ink: T.soft });
    s += line(0, y1 + 54, 20, y1 + 54, T.b, 2.4, '3 5') + text(27, y1 + 58.5, 'the tone six cylinders must make: revs / 60 x 3', { size: 13.5 });
    return { title: 'The engine, pulled through its gears', sub: 'Each line is a tone of the exhaust. It climbs with the revs and drops at each shift.', h: y1 + 66, body: s, source: 'src/audio.js rendered without a browser, 6 m behind the car' };
  },
  'engine-orders'() {
    const O = D.orders, x0 = 44, y0 = 26, y1 = 230, X = scale(.25, 12.25, x0, W), Y = v => scale(-60, 0, y1, y0)(Math.max(-60, v)), w = 8.6; let s = axes([x0, y0, W, y1], [1.5, 3, 4.5, 6, 7.5, 9, 12], [-60, -40, -20, 0], X, Y, { x: 'times per turn of the crankshaft', y: 'decibels under the strongest note' });
    for (const [o, v] of O.full) s += upright(X(o) - w - 1, Y(v), w, y1, T.a); for (const [o, v] of O.off) s += upright(X(o) + 1, Y(v), w, y1, T.b);
    return { title: 'Why it sounds like a flat six', sub: `Six cylinders fire three times per turn, so 3, 6 and 9 lead. Pipes of unequal length add the growl in between. ${comma(O.rpm)} rpm.`, h: y1 + 66, body: s + legend(y1 + 62, [['full gas', T.a], ['foot off', T.b]]), source: 'tests/engine.js, engine alone' };
  },
  'tyre-grip'() {
    const x0 = 34, y0 = 26, y1 = 250, X = scale(0, 24, x0, W - 58), top = 8.8, Y = scale(0, top, y1, y0); let s = axes([x0, y0, W - 58, y1], [0, 5, 10, 15, 20], [0, 2, 4, 6, 8], X, Y, { x: 'slip angle, degrees', y: 'side force, kilonewtons' });
    D.tyre.loads.forEach((q, i) => { const P = q.points.map(([a, f]) => [X(a), Y(f)]), best = q.points.reduce((a, b) => b[1] > a[1] ? b : a), end = P[P.length - 1]; s += path(P, T.steps[i], 2.5) + dot(X(best[0]), Y(best[1]), T.steps[i]) + text(end[0] + 8, end[1] + 4.5, `${q.kN} kN`, { size: 13.5, bold: true }); });
    const m = D.tyre.loads[2].points.reduce((a, b) => b[1] > a[1] ? b : a); s += text(X(m[0]), Y(m[1]) - 13, 'best grip', { at: 'middle', size: 13, ink: T.soft }) + text(X(17), y1 - 14, 'sliding: a little less grip', { at: 'middle', size: 13, ink: T.soft });
    return { title: 'What one rear tire can hold', sub: 'Grip grows with the angle, peaks and falls off slowly. Three times the load gives less than three times the grip.', h: y1 + 42, body: s, source: 'the curve and load rule of src/car.js (Pacejka form)' };
  },
  'friction-circle'() {
    const h = 380, cx = W / 2, cy = 196, k = 128; let s = ''; for (const g of [.5, 1]) s += `<circle cx="${cx}" cy="${cy}" r="${g * k}" fill="none" stroke="${T.axis}" stroke-width="1"/>`; s += line(cx - 1.4 * k, cy, cx + 1.4 * k, cy, T.axis) + line(cx, cy - 1.4 * k, cx, cy + 1.4 * k, T.axis);
    s += D.gg.map(([a, b]) => `<circle cx="${n1(cx - a * k)}" cy="${n1(cy - b * k)}" r="1.9" fill="${T.a}" fill-opacity=".5"/>`).join(''); for (const g of [.5, 1]) s += text(cx + 5, cy - g * k - 4, `${g} g`, { size: 13, bold: true, more: `stroke="${T.page}" stroke-width="4" paint-order="stroke"` });
    const o = { size: 13.5, bold: true }; s += text(cx, cy - 1.4 * k - 6, 'speeding up', { ...o, at: 'middle' }) + text(cx, cy + 1.4 * k + 17, 'braking', { ...o, at: 'middle' }) + text(cx - 1.4 * k - 8, cy + 5, 'turning left', { ...o, at: 'end' }) + text(cx + 1.4 * k + 8, cy + 5, 'turning right', o);
    return { title: 'The friction circle', sub: `${comma(D.gg.length)} moments of hard random driving. Braking takes grip away from turning, so the dots stay inside a circle.`, h, body: s, source: 'src/car.js on an empty plain, every tenth of a second above 11 mph' };
  },
  'engine-power'() {
    const x0 = 44, y0 = 26, y1 = 226, X = scale(500, 7500, x0, W), Y = scale(0, 600, y1, y0), E = D.engine; let s = axes([x0, y0, W, y1], [1000, 2000, 3000, 4000, 5000, 6000, 7000], [0, 200, 400, 600], X, Y, { x: 'revolutions a minute', y: 'newton meters, or horsepower', xf: comma });
    const hp = E.map(([n, a]) => [n, a * n / 9549 * 1.341]); s += path(E.map(q => [X(q[0]), Y(q[1])]), T.a, 2.5) + path(E.map(q => [X(q[0]), Y(q[2])]), T.c, 2.5) + path(hp.map(q => [X(q[0]), Y(q[1])]), T.b, 2.5);
    const best = hp.reduce((a, b) => b[1] > a[1] ? b : a); s += dot(X(best[0]), Y(best[1]), T.b) + text(X(best[0]), Y(best[1]) + 22, `${Math.round(best[1])} hp`, { at: 'middle', size: 13.5, bold: true }) + text(X(3000), Y(570) - 9, '570 Nm', { at: 'middle', size: 13.5, bold: true });
    return { title: 'A turbo six and an electric motor', sub: 'The motor in the gearbox pushes hardest at low revs, before the turbo wakes up.', h: y1 + 66, body: s + legend(y1 + 62, [['engine torque', T.a, 'line'], ['engine power', T.b, 'line'], ['motor torque', T.c, 'line']]), source: 'src/car.js; data/out_sportscar.md' };
  },
  'gear-sawtooth'() {
    const x0 = 48, y0 = 30, y1 = 240, X = scale(0, 160, x0, W), Y = scale(0, 8400, y1, y0), P = D.pull.filter(q => q[1] <= 160); let s = axes([x0, y0, W, y1], [0, 30, 60, 90, 120, 150], [0, 2000, 4000, 6000], X, Y, { x: 'mph', y: 'revolutions a minute', yf: comma });
    s += line(x0, Y(7500), W, Y(7500), T.soft, 1.5, '6 4') + text(x0 + 6, Y(7500) - 7, 'red line 7,500', { size: 13, ink: T.soft }) + path(P.map(q => [X(q[1]), Y(q[2])]), T.a, 2.5);
    const by = {}; for (const q of P) (by[q[3]] ||= []).push(q); for (const g in by) { const L = by[g], q = L[Math.floor(L.length * .55)]; if (L.length > 6 && X(L[L.length - 1][1]) - X(L[0][1]) > 24) s += text(X(q[1]) + 9, Y(q[2]) + 17, g, { size: 15, bold: true }); }
    return { title: 'Flat out through the gears', sub: 'Each tooth is a gear. The gearbox has eight.', h: y1 + 42, body: s, source: 'src/car.js, full gas from a standstill' };
  },
  'road-tests'() {
    const L = [['0-60 mph', 's', 2.5, 2.8], ['0-100 km/h', 's', 2.83, 3.0], ['0-200 km/h', 's', 9.7, 10.5], ['quarter mile', 's', 10.6, 11.0], ['60-0 mph', 'm', 28.3, 31.4], ['skidpad', 'g', 1.07, 1.23]], x0 = 118, x1 = W - 92, X = scale(-15, 15, x0, x1), y1 = 30 + L.length * 36; let s = '';
    for (const v of [-10, 0, 10]) s += line(X(v), 22, X(v), y1, v ? T.grid : T.axis) + text(X(v), y1 + 18, v ? (v > 0 ? '+' : '−') + Math.abs(v) + ' %' : 'middle', { at: 'middle', size: 13, ink: T.soft });
    s += text(W, 12, 'game', { at: 'end', size: 13, ink: T.soft }); L.forEach(([n, u, a, b], i) => { const y = 42 + i * 36, m = (a + b) / 2, p = v => X((v / m - 1) * 100), g = D.road[n]; s += text(0, y + 5, n) + `<rect x="${n1(p(a))}" y="${y - 6}" width="${n1(p(b) - p(a))}" height="12" rx="4" fill="${T.mute}"/>` + dot(p(g), y, T.a, 6.5) + text(W, y + 5, `${g.toFixed(u === 's' || u === 'g' ? 2 : 1)} ${u}`, { at: 'end', bold: true }); });
    return { title: 'Against published road tests', sub: 'Gray is the range of published tests and claims for real cars of this kind. Blue is the game, measured the same way.', h: y1 + 62, body: s + legend(y1 + 54, [['published, lowest to highest', T.mute], ['the game', T.a]]), source: 'tests/dynamics.js; the road: data/out_sportscar.md, data/out_drive.md' };
  },
  'crash-pulse'() {
    const x0 = 34, y0 = 26, y1 = 226, X = scale(-20, 160, x0, W), Y = scale(0, 50, y1, y0), P = D.wall.filter(q => q[0] >= -9 && q[0] <= 160), A = R.crash; let s = axes([x0, y0, W, y1], [0, 40, 80, 120, 160], [0, 10, 20, 30, 40, 50], X, Y, { x: 'milliseconds after the touch', y: 'g, and mph' });
    s += `<rect x="${n1(X(A.at[0]))}" y="${n1(Y(A.g[1]))}" width="${n1(X(A.at[1]) - X(A.at[0]))}" height="${n1(Y(A.g[0]) - Y(A.g[1]))}" rx="3" fill="${T.mute}"/><rect x="${n1(X(A.ms[0]))}" y="${n1(y1 - 9)}" width="${n1(X(A.ms[1]) - X(A.ms[0]))}" height="9" rx="3" fill="${T.mute}"/>`;
    s += text(X(A.at[1]) + 12, Y((A.g[0] + A.g[1]) / 2) + 4.5, `highest force in ${A.cars} real cars, on average`, { size: 13, ink: T.soft }) + text(X(A.ms[1]) + 10, y1 - 12, 'where it ends in them', { size: 13, ink: T.soft });
    s += path(P.map(q => [X(q[0]), Y(Math.max(0, q[1]))]), T.b, 2.5) + path(P.map(q => [X(q[0]), Y(Math.max(0, q[2]))]), T.a, 2.5);
    s += legend(y1 + 60, [['force on the car, g', T.a, 'line'], ['speed, mph', T.b, 'line']]);
    const y = y1 + 104, Xc = scale(40, 65, 20, W - 20), L = A.crush, a = L[0], b = L[L.length - 1]; s += text(0, y, 'How much shorter the nose is afterwards', { bold: true, size: 14.5 }); const yy = y + 48; s += line(Xc(40), yy, Xc(65), yy, T.axis); for (const v of [40, 45, 50, 55, 60, 65]) s += line(Xc(v), yy, Xc(v), yy + 4, T.axis) + text(Xc(v), yy + 20, `${v} cm`, { at: 'middle', size: 13, ink: T.soft });
    for (const [, v] of L) s += dot(Xc(v), yy, T.mute, 7); for (const [n, v] of [a, b]) s += text(Xc(v), yy - 14, n, { at: 'middle', size: 13, ink: T.soft }); s += dot(Xc(A.ours), yy, T.a, 8) + text(Xc(A.ours) + 4, yy - 14, 'game', { at: 'start', size: 13.5, bold: true });
    return { title: 'Into a wall at 35 mph', sub: 'Gray is measured: average crash tests of small, midsize and large cars, and the noses of eight single ones.', h: yy + 26, body: s, source: 'tests/plain.js; docs/damage.md (Locey 2012; eight NHTSA reports)' };
  },
  'crash-shapes'() {
    const K = 84, y1 = 300; let s = ''; const O = D.crush.ring, start = O.reduce((m, p, i) => p[1] < O[m][1] ? i : m, 0), half = Math.floor(O.length / 2); // the ring opened at the tail, so that only the front half is drawn
    [['wall', 'a flat wall'], ['pole', 'a pole']].forEach(([kind, name], j) => {
      const ox = 138 + j * 284, oy = 262, at = L => L.map((p, i) => [p, O[i]]).slice().map((_, k) => { const i = (start + half + k) % O.length; return [L[i], O[i]]; }).filter(q => q[1][1] < -.35).map(q => [ox + q[0][0] * K, oy + q[0][1] * K]);
      s += text(ox, 14, name, { at: 'middle', bold: true, size: 15 }) + path(at(O), T.axis, 1.5, { fill: T.body }); [15, 30, 45].forEach((m, i) => s += path(at(D.crush[kind][m]), T.steps[i], 2.5));
    });
    return { title: 'How the nose folds', sub: 'Seen from above. A pole puts the same energy into a narrow strip and digs much deeper.', h: y1, body: s + legend(y1 - 6, [['whole', T.axis, 'line'], ['15 mph', T.steps[0], 'line'], ['30 mph', T.steps[1], 'line'], ['45 mph', T.steps[2], 'line']]), source: 'src/damage.js' };
  },
  'sound-laws'() {
    const S = R.sound; let s = ''; const w = 246, y0 = 46, y1 = 226;
    { const X = scale(8, 42, 34, w), Y = scale(-16, 8, y1, y0); s += text(0, 14, 'Louder with speed', { bold: true, size: 14.5 }) + axes([34, y0, w, y1], [10, 20, 30, 40], [-15, -10, -5, 0, 5], X, Y, { x: 'mph', y: 'dB(A), against the mean' }); const m = a => a.reduce((p, q) => p + q, 0) / a.length, a = m(S.speed.want), b = m(S.speed.got); s += path(S.speed.x.map((x, i) => [X(x), Y(S.speed.want[i] - a)]), T.soft, 1.8, { more: 'stroke-dasharray="6 4"' }) + S.speed.x.map((x, i) => dot(X(x), Y(S.speed.got[i] - b), T.a)).join(''); }
    { const o = 300, X = v => scale(Math.log(7.5), Math.log(60), o + 38, W - 8)(Math.log(v)), Y = scale(-25, 0, y1, y0); s += text(o, 14, 'Softer with distance', { bold: true, size: 14.5 }) + axes([o + 38, y0, W, y1], [7.5, 15, 30, 60], [-20, -10, 0], X, Y, { x: 'meters' }) + text(o, y0 - 11, `dB, ${S.far.hz} Hz`, { size: 13, ink: T.soft }); s += path(S.far.x.map((x, i) => [X(x), Y(S.far.want[i])]), T.soft, 1.8, { more: 'stroke-dasharray="6 4"' }) + S.far.x.map((x, i) => dot(X(x), Y(S.far.got[i]), T.a)).join(''); }
    s += `<circle cx="9" cy="${y1 + 57.5}" r="5" fill="${T.a}"/>` + text(24, y1 + 62, 'the game', { size: 13.5 }) + line(104, y1 + 57.5, 126, y1 + 57.5, T.soft, 1.8, '6 4') + text(133, y1 + 62, 'the published law', { size: 13.5 });
    return { title: `Sound held against physics: ${S.kept} of ${S.laws} laws kept`, sub: 'Two of them: how a passing car gets louder with speed and softer with distance.', h: y1 + 68, body: s, source: 'tests/acoustics.py; FHWA Traffic Noise Model, ISO 9613-1; docs/sound.md' };
  },
  'frame-cost'() {
    const F = R.frame, x0 = 132; let s = '', y = 14; const part = (name, k, limit, f, unit) => { const X = scale(0, limit * 1.02, x0, W); s += text(0, y, name, { bold: true, size: 14.5 }); y += 12; const top = y; for (const p of F.places) { s += text(0, y + 13, p.name, { size: 13.5 }) + across(x0, y, X(p[k]) - x0, 16, T.a) + text(X(p[k]) + 7, y + 13, f(p[k]), { size: 13.5, bold: true }); y += 23; } s += line(X(limit), top - 4, X(limit), y, T.soft, 1.5, '6 4') + text(X(limit), top - 10, `limit ${f(limit)}${unit}`, { at: 'end', size: 13, ink: T.soft }); y += 30; };
    part('Draw calls', 'draws', 350, String, ''); part('Triangles', 'triangles', 900000, v => v >= 1e5 ? Math.round(v / 1000) + 'k' : comma(v), '');
    return { title: 'What one frame costs', sub: 'Buildings, traffic, people and trees at six places, against the limits I set for phones.', h: y - 30, body: s, source: F.how };
  },
  'download-size'() {
    const L = R.download.versions, x0 = 132, X = scale(0, 20, x0, W - 44); let s = '', y = 4; for (const v of L) { s += text(0, y + 13, v.name, { size: 13.5 }) + across(x0, y, X(v.mb) - x0, 18, v.mark ? T.a : T.mute) + text(X(v.mb) + 7, y + 14, `${v.mb.toFixed(1)} MB`, { size: 13.5, bold: true }); y += 27; }
    return { title: 'A city in ten megabytes', sub: 'What a first visit downloads. The city kept growing, and tighter packing paid for it.', h: y, body: s, source: R.download.how };
  },
};

const MARGIN = 20;
for (const [name, draw] of Object.entries(CHARTS)) {
  if (only.length && !only.includes(name)) continue;
  for (const mode in THEME) {
    T = THEME[mode]; const c = draw(), rows = []; for (const word of c.sub.split(' ')) { if (!rows.length || (rows[rows.length - 1] + ' ' + word).length > 76) rows.push(word); else rows[rows.length - 1] += ' ' + word; }
    const top = 34 + rows.length * 20 + 22, H = MARGIN * 2 + top + c.h + 34, w = W + MARGIN * 2;
    writeFileSync(join(OUT, `${name}-${mode}.svg`), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${Math.ceil(H)}" width="${w}" height="${Math.ceil(H)}" font-family="system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif" role="img" aria-labelledby="t d"><title id="t">${esc(c.title)}</title><desc id="d">${esc(c.sub)}</desc><rect width="${w}" height="${Math.ceil(H)}" rx="10" fill="${T.page}"/><g transform="translate(${MARGIN} ${MARGIN})">${text(0, 18, c.title, { size: 20, bold: true })}${rows.map((r, i) => text(0, 42 + i * 20, r, { size: 14.5, ink: T.soft })).join('')}<g transform="translate(0 ${top})">${c.body}</g>${text(0, top + c.h + 30, 'Source: ' + c.source, { size: 12, ink: T.soft })}</g></svg>\n`);
  }
  console.log(name);
}
