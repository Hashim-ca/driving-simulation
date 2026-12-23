"""Records the car and the city of each trailer shot from the game's own sound (src/audio.js), without drawing.
The shots run through the filming rig exactly as they are filmed; the sound goes into an OfflineAudioContext in two stereo stems, car and world.
Usage: record.py DIST RIG.js SHOTS.json CACHE     only shots whose description, rig or sound code changed are recorded again
Per shot: CACHE/<id>.npz with car, world (float32, 2 x n, 48 kHz), pre (seconds before the cut), tail, and log (one row per frame)."""
import sys, json, os, re, hashlib, base64, threading, functools, http.server
import numpy as np
from playwright.sync_api import sync_playwright
D, RIGF, SPEC, CACHE = sys.argv[1:5]; SR = 48000; TAIL = .6; os.makedirs(CACHE, exist_ok=True)
rig = open(RIGF).read(); shots = json.load(open(SPEC)); code = b''.join(open(f'{D}/{f}', 'rb').read() for f in ('audio.js', 'car.js'))
key = lambda q: hashlib.sha1(json.dumps(q, sort_keys=True).encode() + rig.encode() + code + open(__file__, 'rb').read()).hexdigest()
def fresh(q):
    try: return str(np.load(f"{CACHE}/{q['id']}.npz")['key']) == key(q)
    except Exception: return False
first = {'id': '_ignition', 'dur': 1.7, 'pre': .04, 'v': 0, 'dr': 'I.gas=0;I.brake=1;I.steer=0', 'car': shots[0].get('car', [668, 52, -.75])} # the engine is heard to start once, when the drive begins
todo = [q for q in shots if not fresh(q)]
if not fresh(first): todo.insert(0, first)
if not todo: print('stems: all up to date'); sys.exit()
# every frame of the rig waits until the sound has been worked out up to that moment
r2 = rig.replace('S.frame(', 'await S.frame(').replace(' set(q){', ' async set(q){').replace(' step(dt){', ' async step(dt){')
assert ' async set(q){' in r2 and ' async step(dt){' in r2, 'the rig has changed: set(q) or step(dt) not found'
JS = """async ({shots, tail}) => {
  const S = SOMA, len = shots.reduce((a, q) => a + (q.pre || 1) + q.dur + tail + 1.2, 2), ctx = new OfflineAudioContext(4, Math.ceil(len * 48000), 48000);
  RIG.cab = true; Sound.start(false, ctx); const N = Sound._nodes(), M = ctx.createChannelMerger(4), a = ctx.createChannelSplitter(2), b = ctx.createChannelSplitter(2);
  N.car.disconnect(); N.wg.disconnect(); N.ui.disconnect(); for (const [n, s, k] of [[N.car, a, 0], [N.wg, b, 2]]) { const g = ctx.createGain(); g.channelCount = 2; g.channelCountMode = 'explicit'; n.connect(g); g.connect(s); s.connect(M, 0, k); s.connect(M, 1, k + 1); }
  ctx.destination.channelInterpretation = 'discrete'; M.connect(ctx.destination);
  let T = 0, t0 = .02, log = []; const frame = S.frame, gate = ctx.suspend(t0), done = ctx.startRendering(); await gate;
  await RIG.init();
  S.frame = async dt => { T += dt; const p = ctx.suspend(t0 + T); ctx.resume(); await p; frame(dt); };
  const orig = RIG.step, row = () => { const c = S.cam.getPosition(), f = S.cam.forward, k = S.car; log.push([T, c.x, c.y, c.z, f.x, f.y, f.z, k.p[0], k.p[1], k.p[2], S.P.speed, k.rpm || 0, k.load || 0, k.skid || 0, k.hit || 0]); };
  const out = []; for (const q of shots) { log = []; const s = T; await RIG.set(q); const cut = T; row(); const n = Math.round((q.dur + tail) * 30); for (let i = 0; i < n; i++) { await RIG.step(1 / 30); row(); } out.push({ id: q.id, start: t0 + s, cut: t0 + cut, end: t0 + T, log }); }
  ctx.resume(); const B = await done; window.OUTB = B; return { out, stats: Sound.stats(), ms: performance.now() };
}"""
GRAB = """([c, i, n]) => { const d = new Uint8Array(OUTB.getChannelData(c).slice(i, i + n).buffer); let s = ''; for (let k = 0; k < d.length; k += 32768) s += String.fromCharCode.apply(null, d.subarray(k, k + 32768)); return btoa(s); }"""
http.server.SimpleHTTPRequestHandler.log_message = lambda *a: None
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(http.server.SimpleHTTPRequestHandler, directory=D)); threading.Thread(target=srv.serve_forever, daemon=True).start()
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'])
    g = b.new_page(viewport={'width': 160, 'height': 90}); g.set_default_timeout(500000); g.on('pageerror', lambda e: print('PE', str(e)[:300], flush=True)); g.on('console', lambda m: 'Sound' in m.text and print('LOG', m.text[:300], flush=True))
    g.goto(f'http://127.0.0.1:{srv.server_port}/test.html?test', wait_until='commit'); g.wait_for_function('window.READY', timeout=500000); print('ready', g.evaluate('String(window.READY).slice(0,300)'), flush=True)
    g.evaluate('s => { (0, eval)(s); }', r2); r = g.evaluate(JS, {'shots': todo, 'tail': TAIL}); print(r['stats'], flush=True)
    for q, o in zip(todo, r['out']):
        i, n = round(o['start'] * SR), round((o['end'] - o['start']) * SR); ch = [np.frombuffer(base64.b64decode(g.evaluate(GRAB, [c, i, n])), np.float32) for c in range(4)]
        np.savez(f"{CACHE}/{q['id']}.npz", car=np.stack(ch[:2]), world=np.stack(ch[2:]), pre=o['cut'] - o['start'], tail=TAIL, log=np.array(o['log']), key=key(q))
        L = np.array(o['log']); print(q['id'], 'pre %.2f' % (o['cut'] - o['start']), 'car rms %.4f' % ch[0].std(), 'world rms %.4f' % ch[2].std(), 'speed %.1f..%.1f' % (L[0, 10], L[-1, 10]), 'rpm %.0f..%.0f' % (L[:, 11].min(), L[:, 11].max()), 'hit %.1f' % L[:, 14].max(), flush=True)
    b.close()
