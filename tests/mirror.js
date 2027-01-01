// Is src/mirror.json, the finished mirror picture of the sky, made from the sky as it is now? Run: node tests/mirror.js   (part of npm test). --mark prints the mark of today's sky
const fs = require('fs'), vm = require('vm'), dir = __dirname + '/../src/', view = new DataView(new ArrayBuffer(4));
const half = v => { view.setFloat32(0, v); const b = view.getUint32(0), e = (b >>> 23 & 255) - 112, m = b & 0x7fffff; return e <= 0 ? 0 : e << 10 | m >> 13; }, W = { Light: { DECL: '' }, OwnShade: { glsl: () => '' }, pc: { FloatPacking: { float2Half: half } }, performance, console }; W.window = W; vm.createContext(W);
const Sky = vm.runInContext(fs.readFileSync(dir + 'sky.js', 'utf8') + '\n;Sky', W), g = Sky.faces(); let r; do r = g.next(); while (!r.done); const seen = fs.readFileSync(dir + 'sky.js', 'utf8').match(/function mirrors\(dev, atlas\) \{[^]*?\n  \}/)[0];
let h = 2166136261; for (const a of r.value) for (const v of a) h = Math.imul(h ^ v >> 3, 16777619); for (const c of seen) h = Math.imul(h ^ c.charCodeAt(0), 16777619); const mark = (h >>> 0).toString(16); // the last three bits of a number may differ from one JavaScript engine to the next
if (process.argv.includes('--mark')) { console.log(mark); process.exit(); } const ok = fs.existsSync(dir + 'mirror.json') && JSON.parse(fs.readFileSync(dir + 'mirror.json')).k === mark; console.log(ok ? 'ok  ' : 'FAIL', 'mirror.json fits the sky' + (ok ? '' : ': run npm run build, then python3 scripts/light/mirror.py'));
// Do the panes and the paint of other cars keep the blue of the sky, and only take the colour out of houses? Works out lkBuilt and lkPane from the text of src/look.js
const look = fs.readFileSync(dir + 'look.js', 'utf8'), clamp = x => Math.max(0, Math.min(1, x)), mix = (x, y, k) => x + (y - x) * k, smoothstep = (x, y, v) => { const k = clamp((v - x) / (y - x)); return k * k * (3 - 2 * k); };
const body = name => look.match(new RegExp(`(?:float|vec3) ${name}\\((?:vec3 c, )?float a\\) \\{ (.*?) \\}`))[1].replace(/float /g, 'let ');
const lkBuilt = new Function('a', 'smoothstep', body('lkBuilt'));
const pane = new Function('c', 'a', 'L', 'mix', 'smoothstep', 'lkBuilt', body('lkPane').replace(/dot\(c, vec3\([^)]*\)\)/, 'L').replace('abs(dot(dNormalW, dViewDirW))', '1.0').replace('vec3(l)', 'l'));
const shown = (c, a) => c.map(v => pane(v, a, .3 * c[0] + .55 * c[1] + .15 * c[2], mix, smoothstep, v => lkBuilt(v, smoothstep))), ratio = c => c[2] / c[0];
const sky = [.25, .48, .92], brick = [.50, .16, .10], near = +look.match(/NEAR = ([\d.]+)/)[1]; // made up: a blue and a red
let bad = ok ? 0 : 1; const say = (what, good, value) => { if (!good) bad++; console.log(good ? 'ok  ' : 'FAIL', what, +value.toFixed(3)); };
say('a pane mirrors the sky in its own colour, blue over red against the sky\'s', Math.abs(ratio(shown(sky, 0)) / ratio(sky) - 1) < .01, ratio(shown(sky, 0)) / ratio(sky));
say('a brick house over the way still turns no window red, red over blue', 1 / ratio(shown(brick, near / 13)) < 2, 1 / ratio(shown(brick, near / 13)));
let jump = 0; for (let a = 1; a < 52; a++) jump = Math.max(jump, lkBuilt(a / 255, smoothstep) - lkBuilt((a - 1) / 255, smoothstep)); // alpha comes in 255 steps
say('between roof and sky the colour changes without a step', jump < .15, jump);
say('the mirror cube marks the sky with 0', look.includes('kind < 0.5 ? 0.0 : min(1.0,'), 0);
// Does a pane mirror as much as glass does, at each angle? Against Fresnel's own equations for two faces (n = 1.515), the inner one seen through the tint twice. wrFaces comes from the text of src/wear.js
const wear = fs.readFileSync(dir + 'wear.js', 'utf8'), faces = new Function('c', 't', 'clamp', 'min', wear.match(/float wrFaces\(float c, float t\) \{ (.*?) \}/)[1].replace(/float /g, 'let '));
const exact = (deg, t) => { const c = Math.cos(deg * Math.PI / 180), n = 1.515, s = Math.sqrt(1 - (1 - c * c) / n / n), f = (((c - n * s) / (c + n * s)) ** 2 + ((n * c - s) / (n * c + s)) ** 2) / 2, q = t * t / .8464; return f + (1 - f) ** 2 * f * q / (1 - f * f * q); };
let off = 0; for (const t of [.2, .6, .92]) for (let deg = 0; deg < 86; deg += 5) off = Math.max(off, Math.abs(faces(Math.cos(deg * Math.PI / 180), t, clamp, Math.min) - exact(deg, t)));
say('a pane mirrors what Fresnel says, to within 0.05 of the light, clear and dark, 0 to 85 degrees', off < .05, off);
const dark = shown([.1, .1, .1], near / 20)[0], light = shown([1, 1, 1], near / 20)[0];
say('light and dark over the way keep their distance in a pane, 10 : 1', Math.abs(light / dark - 10) < .01, light / dark);
say('paint under lacquer mirrors with its metal only, and no more at a flat angle', look.includes('all_ = mix(all_, specularity * lkMetal, lkPaint * wrCoat);'), 1);
process.exit(bad ? 1 : 0);
