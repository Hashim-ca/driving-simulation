# The finished city comes in two parts, and the drive begins with the first (scripts/crate.mjs). This keeps the second part back, stands at the start, looks all round and drives the
# first 300 m: which meshes are in sight and not there? Then it lets the rest come, as for everybody, and says how many had to be put where somebody was looking.
#   python3 tests/sight.py dist        (needs a build with the finished city: node scripts/build.mjs --city)
import sys, json, threading, functools, http.server, time
from playwright.sync_api import sync_playwright
D = sys.argv[1] if len(sys.argv) > 1 else 'dist'; gate = threading.Event()
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        if 'city_rest' in self.path: gate.wait(280)
        super().do_GET()
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(H, directory=D)); srv.daemon_threads = True; threading.Thread(target=srv.serve_forever, daemon=True).start()
JS = """async () => { const S = SOMA, app = S.app, P = [S.car.p[0], S.car.p[2], S.car.yaw], all = [], miss = {};
  for (const e of app.root.findComponents('render')) for (const m of e.meshInstances) if (m.mesh.empty) all.push([m, e.entity.name]);
  const at = (x, z, y, n) => { S.tp(x, z, y); for (let i = 0; i < 4; i++) S.frame(1 / 30); app.renderNextFrame = true; app.render(); for (const [m, k] of all) if (m.visibleThisFrame) { const c = m.aabb.center, h = m.aabb.halfExtents; miss[k + ' ' + [c.x, c.z].map(Math.round)] ??= n + ', reaches to ' + Math.round(Math.hypot(Math.max(0, Math.abs(c.x - x) - h.x), Math.max(0, Math.abs(c.z - z) - h.z))) + ' m'; } };
  for (let k = 0; k < 8; k++) at(P[0], P[1], P[2] + k * Math.PI / 4, k ? 'looking round' : 'at the start');
  const o = [0, 0, 0]; let b = null, m = 1e9; for (const l of S.Sim.lanes) { if (l.rail) continue; for (let s = 0; s < l.len; s += 4) { l.at(s, o); const d = Math.hypot(o[0] - P[0], o[1] - P[1]) + Math.abs(Math.sin((o[2] - P[2]) / 2)) * 20; if (d < m) { m = d; b = [l, s]; } } }
  let [l, s] = b; for (let d = 15; d <= 300 && (s += 15) < l.len; d += 15) { l.at(s, o); at(...o, d + ' m on'); } S.tp(...P); return { empty: all.length, miss }; }"""
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox']); g = b.new_page(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True); L = []
    g.on('console', lambda m: L.append(m.text[:200]) if m.type in ('error', 'warning') and 'GL Driver' not in m.text and 'Vertex attribute' not in m.text else None); g.on('pageerror', lambda e: L.append('ERR ' + str(e)[:300]))
    g.goto(f'http://127.0.0.1:{srv.server_port}/index.html?test&later&packed', wait_until='commit'); g.wait_for_function('window.READY', timeout=230000, polling=400); print('from', g.evaluate('Builder.from'), 'ready', g.evaluate('String(READY)')); r = g.evaluate(JS); print(r['empty'], 'meshes not there yet; of these in sight:', len(r['miss']))
    for k, v in r['miss'].items(): print('  ', k, '|', v)
    gate.set(); t = time.time()
    while time.time() - t < 60 and g.evaluate("(() => { for (let i = 0; i < 6; i++) SOMA.frame(1 / 30); return Builder.missing > 0; })()"): time.sleep(.05)
    e = g.evaluate("({ missing: Builder.missing, forced: Builder.forced, empty: SOMA.app.root.findComponents('render').reduce((n, e) => n + e.meshInstances.filter(m => m.mesh.empty).length, 0) })"); print('afterwards', json.dumps(e), L[:6]); b.close()
sys.exit(1 if e['missing'] or e['empty'] or any('ERR' in s for s in L) or any('start' in v for v in r['miss'].values()) else 0)
