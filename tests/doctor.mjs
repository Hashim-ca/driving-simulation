#!/usr/bin/env node
// The one check for everything: node tests/doctor.mjs <build> [base build] [--quick | --cost] [--no-tests] [--only=start,look] [--fresh]
// A build is a folder made by scripts/build.mjs. With a base every value is held against the base's own, measured the same way; without one only against the fixed limits.
// Quick, about five minutes: bytes, node tests, one start, 8 places. Full: 20 places, streets, the long tests, Safari's engine too.
// Cost, about four minutes and as many for the base the first time: bytes, one start, memory, script, draws, triangles and pixel cost at 5 places. A build whose src/shaders.json
// is old starts slower for that reason alone: it is held against a copy of the base without its file.
// Results are kept by the build's fingerprint in $DOCTOR_HOME (default: a folder doctor in the system's temporary folder), so a base is measured once. Pictures lie beside the numbers. Exit code 1 if anything is BAD.
import { spawnSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.dirname(HERE);
const HOME = process.env.DOCTOR_HOME || path.join(tmpdir(), 'doctor');
const QUEUE = process.env.DOCTOR_QUEUE || ''; // on a shared machine browsers wait their turn: a script that is given the command line and runs it when it may
const args = process.argv.slice(2), options = args.filter(a => a.startsWith('--')), folders = args.filter(a => !a.startsWith('--'));
const cost = options.includes('--cost'), quick = options.includes('--quick') || cost, fresh = options.includes('--fresh');
const only = (options.find(o => o.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean);
const wanted = part => !only.length || only.includes(part);

// Node tests of the sources beside this file. A new check is one line here: name, arguments, long (left out of --quick).
const TESTS = [
  ['map', ['tests/check.js', 'map']],
  ['mirror', ['tests/mirror.js']],
  ['builder', ['tests/builder.js']],
  ['stand', ['tests/stand.js']],
  ['kerb', ['tests/kerb.js']],
  ['folk', ['tests/folk.js']],
  ['clear', ['tests/clear.js', '40']],
  ['flat', ['tests/flat.js']],
  ['sound', ['tests/sound.js']],
  ['traffic', ['tests/traffic.js']],
  ['fans', ['tests/fans.js']],
  ['gears', ['tests/gears.js']],
  ['pedal', ['tests/pedal.js']],
  ['players', ['tests/players.js']],
  ['crash', ['tests/crash.js']],
  ['endure', ['tests/endure.js']],
  ['horn', ['tests/horn.js'], 'long'],
  ['layers', ['tests/layers.js']],
];

const fail = text => { console.error(text); process.exit(2); };
const read = file => JSON.parse(readFileSync(file, 'utf8'));
const files = dir => readdirSync(dir, { recursive: true }).map(String).filter(f => statSync(path.join(dir, f)).isFile()).sort();
const fingerprint = dir => {
  const hash = createHash('sha1');
  for (const f of files(dir)) hash.update(f).update(readFileSync(path.join(dir, f)));
  return hash.digest('hex').slice(0, 10);
};
const median = list => { const s = [...list].sort((a, b) => a - b); return s.length ? (s[s.length - 1 >> 1] + s[s.length >> 1]) / 2 : NaN; };

// What a visitor downloads: everything but the debug engine, the test page and the pictures of the loading screen, of which only one is shown
function weigh(dir) {
  const out = { total: 0, files: {} };
  for (const f of files(dir)) {
    if (/^(pc\.js|test\.html)$|^media\//.test(f)) continue;
    out.total += out.files[f] = gzipSync(readFileSync(path.join(dir, f))).length;
  }
  return out;
}

// All browser parts of one build in one go, so that they wait in the queue only once. The full look takes a place of its own: a job there may last nine minutes
function visit(dir, home, parts) {
  const queued = !!QUEUE && existsSync(QUEUE), file = path.join(HERE, 'doctor/visit.py');
  const r = spawnSync(queued ? 'bash' : 'python3', [...queued ? [QUEUE] : [], file, dir, home, ...parts], { encoding: 'utf8', env: { ...process.env, N: '90' }, maxBuffer: 1e8 });
  console.log((r.stdout || '').trimEnd() + (r.stderr || ''));
}

function examine(dir, how) {
  const mark = fingerprint(dir), home = path.join(HOME, mark), file = path.join(home, 'result.json');
  mkdirSync(home, { recursive: true });
  const known = existsSync(file) && !fresh ? read(file) : { build: path.resolve(dir), mark };
  known.bytes = weigh(dir);
  const PARTS = [ // name for --only, name in the results, part of visit.py, its file
    ['start', 'start', 'start', 'start.json'],
    ['look', 'look quick', 'look-quick', 'look_quick/look.json', quick && !cost && !known['look full']],
    ['look', 'look cost', 'look-cost', 'look_cost/look.json', cost],
    ['webkit', 'webkit', 'webkit', 'webkit.json', !quick],
    ['look', 'look full', 'look', 'look_full/look.json', !quick],
  ];
  const todo = PARTS.filter(([name, key, , , due = true]) => due && wanted(name) && !known[key]);
  const goes = [todo.filter(t => t[2] !== 'look'), todo.filter(t => t[2] === 'look')].filter(g => g.length);
  for (const go of goes) {
    console.log(`\n${how} ${mark}: ${go.map(t => t[1]).join(', ')}`);
    if (fresh) for (const t of go) rmSync(path.join(home, t[3]), { force: true });
    // a slow, shared machine may need several turns: the look goes on where it stopped
    const open = ([, , , out]) => {
      const f = path.join(home, out);
      return !existsSync(f) || out.endsWith('look.json') && (!read(f).seconds || read(f).missing > 0);
    };
    for (let turn = 0; turn < 6 && go.some(open); turn++) visit(dir, home, go.filter(open).map(t => t[2]));
    for (const [, key, , out] of go) if (existsSync(path.join(home, out))) {
      const got = read(path.join(home, out));
      if (key.startsWith('look') && (!got.seconds || got.missing)) console.log(`${key} stopped before its end`); // not kept: the next call tries again
      else known[key] = got;
    }
    writeFileSync(file, JSON.stringify(known, null, 1));
  }
  writeFileSync(file, JSON.stringify(known, null, 1));
}

// One after the other beside the browser: the machine has two processors
async function nodeTests() {
  const out = [];
  for (const [name, rest, long] of TESTS) {
    if (long && quick || !existsSync(path.join(ROOT, rest[0]))) continue;
    const began = Date.now();
    out.push(await new Promise(done => {
      let text = '';
      const child = spawn('nice', ['-n', '5', process.execPath, '--max-old-space-size=3000', ...rest], { cwd: ROOT });
      child.stdout.on('data', d => { text += d; });
      child.stderr.on('data', d => { text += d; });
      child.on('close', code => done({ name, code, seconds: Math.round((Date.now() - began) / 1000), text }));
    }));
  }
  return out;
}

const rows = [];
const show = (v, digits) => typeof v === 'number' ? v.toFixed(digits) : v ?? '-';
// limit: the highest value that is still fine
function row(name, value, base, limit, digits = 1) {
  if (value === undefined || Number.isNaN(value)) return rows.push([name, 'not measured', show(base, digits), show(limit, digits), 'BAD']);
  rows.push([name, show(value, digits), show(base, digits), show(limit, digits), limit === undefined ? '' : value <= limit ? 'ok' : 'BAD']);
}

function judge(now, old) {
  const MB = 1e6, from = (b, f, fixed) => b === undefined || Number.isNaN(b) ? fixed : fixed === undefined ? f(b) : Math.min(f(b), fixed);
  row('download, KB gzip', now.bytes.total / 1e3, old?.bytes.total / 1e3, from(old?.bytes.total / 1e3, b => b + 700), 0);
  for (const kind of ['start', 'webkit']) {
    const a = now[kind], b = old?.[kind];
    if (!a) { if (wanted(kind) && !(quick && kind === 'webkit')) row(`${kind}: page process, s`); continue; }
    const engine = kind === 'start' ? 'start' : 'start, Safari engine';
    row(`${engine}: main thread, processor s`, a.total.own, b?.total.own, from(b?.total.own, v => v * 1.08 + .3), 2);
    row(`${engine}: whole page, processor s`, a.total.page, b?.total.page, from(b?.total.page, v => v * 1.08 + .5), 2);
    if (a.longest.length) row(`${engine}: longest task, ms`, a.longest[0], b?.longest[0], from(b?.longest[0], v => v * 1.3 + 50), 0);
    row(`${engine}: made after the start`, a.late.length, b?.late.length, from(b?.late.length, v => v, undefined), 0);
    row(`${engine}: errors`, a.errors.length, b?.errors.length, 0, 0);
  }
  const look = r => r && (cost ? r['look cost'] : quick ? r['look quick'] || r['look full'] : r['look full']), a = look(now), b = look(old);
  if (a) {
    const m = a.memory, n = b?.memory, both = b ? Object.keys(a.places).filter(k => b.places[k]) : [];
    row('textures, MB', m.textures / MB, n?.textures / MB, from(n?.textures / MB, v => v + 24));
    row('buffers, MB', m.buffers / MB, n?.buffers / MB, from(n?.buffers / MB, v => v * 1.15));
    row('heap of the page, MB', m.heap / MB, n?.heap / MB, from(n?.heap / MB, v => v * 1.1));
    row('script a frame, middle, ms', a.script.middle, b?.script.middle, from(b?.script.middle, v => v * 1.25 + .1), 2);
    row('script a frame, 95 %, ms', a.script.p95, b?.script.p95, from(b?.script.p95, v => v * 1.4 + .5), 2);
    row('script a frame, worst, ms', a.script.worst, b?.script.worst, from(b?.script.worst, v => v * 1.6 + 4), 1);
    row('rubbish a frame, KB', a.script.rubbish / 1e3, b?.script.rubbish / 1e3, from(b?.script.rubbish / 1e3, v => v * 1.25 + 2));
    const worst = (key, r = a) => Math.max(...Object.values(r.places).map(p => p[key]));
    row('draws, most at a place', worst('draws'), b && worst('draws', b), 350, 0);
    row('triangles, most at a place, thousand', worst('triangles') / 1e3, b && worst('triangles', b) / 1e3, 900, 0);
    const grew = key => {
      const list = both.map(k => [(a.places[k][key] / Math.max(1, b.places[k][key]) - 1) * 100, k]).sort((p, q) => q[0] - p[0]);
      return [list[0]?.[0], median(list.map(q => q[0])), list[0]?.[1]];
    };
    if (both.length) {
      for (const [key, limit] of [['draws', 15], ['triangles', 15]]) { const [most, , at] = grew(key); row(`${key}: grew most, % (place ${at})`, most, 0, limit); }
      row('pixel cost, middle of the places, %', grew('pixels')[1], 0, 10);
      row('vertex cost, middle of the places, %', grew('small')[1], 0, 12);
    }
    const blink = Object.entries(a.creep), sum = r => Object.entries(r.creep).filter(([k]) => a.creep[k] !== undefined && (!b || b.creep[k] !== undefined)).reduce((s, q) => s + q[1], 0);
    row('blinking while creeping, all places, of 10000', sum(a), b && sum(b), b && sum(b) * 1.1 + 2);
    for (const [k, v] of blink) if (b?.creep[k] !== undefined && v > b.creep[k] * 1.5 + 3) row(`  blinking at place ${k}`, v, b.creep[k], b.creep[k] * 1.5 + 3);
    row('shaders made while driving', a['late programs'], b?.['late programs'], b ? b['late programs'] : 0, 0);
    row('errors and warnings', a.errors.length, b?.errors.length, b ? b.errors.length : 0, 0);
  } else if (wanted('look')) row('look');
}

if (!folders.length) fail('node tests/doctor.mjs <build> [base build] [--quick] [--no-tests] [--only=start,look,webkit] [--fresh]');
for (const f of folders) if (!existsSync(path.join(f, 'index.html'))) fail(`${f} is not a build`);
const began = Date.now(), testing = options.includes('--no-tests') || cost || only.length ? Promise.resolve([]) : nodeTests();
// spawnSync would hold up the tests beside it, so each build is examined in a process of its own
if (options.includes('--examine')) { examine(folders[0], options.includes('--base') ? 'base' : 'build'); process.exit(0); }
const pass = options.filter(o => /^--(quick|cost|fresh|only)/.test(o));
// the finished shader texts belong to the code they were made from; like is compared with like
const has = dir => existsSync(path.join(dir, 'shaders.json'));
if (cost && folders[1] && !has(folders[0]) && has(folders[1])) {
  const bare = path.join(HOME, 'bare_' + fingerprint(folders[1]));
  if (!existsSync(bare)) {
    cpSync(folders[1], bare, { recursive: true });
    rmSync(path.join(bare, 'shaders.json'));
    for (const page of ['index.html', 'test.html']) writeFileSync(path.join(bare, page), readFileSync(path.join(bare, page), 'utf8').replace(/window\.SHADERS = \d+/, 'window.SHADERS = 0'));
  }
  folders[1] = bare;
  console.log('The build has no finished shader texts: held against the base without them.');
}
const look = (dir, ...more) => new Promise(done => spawn(process.execPath, [fileURLToPath(import.meta.url), dir, '--examine', ...pass, ...more], { stdio: 'inherit' }).on('close', done));
if (folders[1]) await look(folders[1], '--base');
await look(folders[0]);
const saved = dir => dir && read(path.join(HOME, fingerprint(dir), 'result.json')), now = saved(folders[0]), old = saved(folders[1]);
judge(now, old);
const tests = await testing;
for (const t of tests) {
  row(`test ${t.name} (${t.seconds} s)`, t.code, 0, 0, 0);
  if (t.code) console.log(`\n--- ${t.name}\n${t.text.trimEnd().split('\n').slice(-12).join('\n')}`);
}

const head = ['', 'build', 'base', 'limit', ''], wide = head.map((h, i) => Math.max(h.length, ...rows.map(r => r[i].length)));
const line = r => r.map((c, i) => i ? c.padStart(wide[i]) : c.padEnd(wide[i])).join('  ');
console.log('\n' + line(head) + '\n' + rows.map(line).join('\n'));
const bad = rows.filter(r => r[4] === 'BAD');
writeFileSync(path.join(HOME, now.mark, `table_${cost ? 'cost' : quick ? 'quick' : 'full'}.json`), JSON.stringify({ when: new Date().toISOString(), base: old?.mark, rows, tests: tests.map(({ text, ...t }) => t) }, null, 1));
console.log(`\n${bad.length ? 'BAD: ' + bad.map(r => r[0].trim()).join('; ') : 'All well.'}  ${Math.round((Date.now() - began) / 1000)} s, numbers and pictures in ${path.join(HOME, now.mark)}`);
process.exit(bad.length ? 1 : 0);
