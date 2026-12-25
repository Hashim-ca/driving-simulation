"""Step 1 of the light bake: play the built game in a headless browser and write down every still triangle with its average colour.
   python3 scripts/light/export.py out_dir      (&page: the page builds the city itself, in a worker its triangles would not be seen; after npm run build; CHROME=/path/to/chrome as in tests/shot.py)
Writes out_dir/tris.f32 (13 floats a triangle: 3 corners, linear rgb, how solid it is) and out_dir/scene.json (ground heights, trees, edges, sun)."""
import sys, os, json, threading, functools, http.server, time
from playwright.sync_api import sync_playwright
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'); OUT = os.path.abspath(sys.argv[1]); os.makedirs(OUT, exist_ok=True)

class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_POST(self):
        n = int(self.headers['Content-Length']); name = os.path.basename(self.path)
        with open(os.path.join(OUT, name), 'ab') as f:
            while n > 0: b = self.rfile.read(min(n, 1 << 20)); f.write(b); n -= len(b)
        self.send_response(204); self.end_headers()

HOOK = r"""
;{ const R = City.raw, X = window.__X = []; window.__AV = {};
  City.raw = function (key, desc, data, n, P, I, keep) {
    const W = data.byteLength / n, o = { bare: 16, buf: 24, ground: 12 }[key], u = new Uint8Array(data), c = new Uint8Array(n * 4); if (o !== undefined) for (let i = 0; i < n; i++) for (let q = 0; q < 4; q++) c[i * 4 + q] = u[i * W + o + q];
    const p = Float32Array.from(P.subarray ? P.subarray(0, n * 3) : P), ix = Uint32Array.from(I.view || I), m = R.apply(this, arguments); if (o !== undefined) X.push({ m, key, p, i: ix, c }); return m; };
  Tex.log = (name, d, W, H) => { let s = [0, 0, 0], n = 0; for (let i = 0; i < d.length; i += 4 * 37) { for (let q = 0; q < 3; q++) s[q] += Math.pow(d[i + q] / 255, 2.2); n++; } __AV[name] = s.map(v => v / n); };
}
"""
RUN = r"""async () => {
  const S = SOMA, names = new Map(); for (const [k, v] of Object.entries(City.mats)) names.set(v, k); for (const [k, v] of Object.entries(Ground.mats)) names.set(v, 'g_' + k);
  const of = new Map(); for (const e of S.app.root.findComponents('render')) for (const mi of e.meshInstances) if (mi.mesh) of.set(mi.mesh.id, [names.get(mi.material) || mi.material.name || mi.material.uniqueName || '?', mi.material.diffuseMap && mi.material.diffuseMap.name]);
  const log = {}; let buf = new Float32Array(13 * 60000), n = 0; const send = async () => { if (n) await fetch('/tris.f32', { method: 'POST', body: new Blob([buf.subarray(0, n * 13)]) }), await fetch('/mats.u8', { method: 'POST', body: new Blob([ids.subarray(0, n)]) }); n = 0; }, ids = new Uint8Array(60000), all = [];
  for (const x of __X) { const [mat, map] = of.get(x.m.id) || ['none', '']; const L = log[mat] || (log[mat] = { t: 0, map, key: x.key }); L.t += x.i.length / 3; if (/wear|leaf|^none$|text|skyC/.test(mat)) continue;
    const base = (map || '').replace(/-light$/, ''), av = /^g_/.test(mat) ? [1, 1, 1] : __AV[base] || [1, 1, 1], solid = /iron|sign/.test(mat) ? .45 : 1; L.av = av;
    if (!all.includes(mat)) all.push(mat); const id = all.indexOf(mat), lin = v => Math.pow(v / 255, 2.2);
    for (let t = 0; t < x.i.length; t += 3) { let o = n * 13, r = 0, g = 0, b = 0; for (let k = 0; k < 3; k++) { const v = x.i[t + k]; buf[o + k * 3] = x.p[v * 3]; buf[o + k * 3 + 1] = x.p[v * 3 + 1]; buf[o + k * 3 + 2] = x.p[v * 3 + 2]; r += lin(x.c[v * 4]); g += lin(x.c[v * 4 + 1]); b += lin(x.c[v * 4 + 2]); } buf[o + 9] = Math.min(.9, r / 3 * av[0]); buf[o + 10] = Math.min(.9, g / 3 * av[1]); buf[o + 11] = Math.min(.9, b / 3 * av[2]); buf[o + 12] = solid; ids[n] = id; if (++n === 60000) await send(); } }
  await send();
  return { log, mats: all, h: { x0: -400, z0: -350, s: 2, n: 741, m: 366, d: Array.from({ length: 741 * 366 }, (_, k) => Math.round(City.h(-400 + k % 741 * 2, -350 + Math.floor(k / 741) * 2) * 100)) }, /* the height the game stands on, with every later correction */ play: City.d.play, shore: City.d.shore, water: window.Water ? Water.level : -.4, sun: Sky.sunDir, sunRGB: Sky.sunColor, sky: Sky.skyLight, dome: Array.from({ length: 16 * 64 }, (_, q) => { const a = ((q & 63) + .5) / 64 * 2 * Math.PI, e = (((q >> 6) + .5) / 16) ** 2 * Math.PI / 2, o = Sky.radiance(Math.cos(e) * Math.cos(a), Math.sin(e), Math.cos(e) * Math.sin(a)); return .2126 * o[0] + .7152 * o[1] + .0722 * o[2]; }),
    trees: Plants.trees.map(t => [t.x, t.y, t.z, t.h, t.code, t.r, t.warm]) };
}"""
if __name__ == '__main__':
    dist = os.environ.get('DIST', os.path.join(ROOT, 'dist')); p = os.path.join(OUT, 'tris.f32'); [os.remove(q) for q in (p, os.path.join(OUT, 'mats.u8')) if os.path.exists(q)]
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(H, directory=dist)); threading.Thread(target=srv.serve_forever, daemon=True).start()
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=os.environ.get('CHROME') or None, args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox']); pg = b.new_page(viewport={'width': 200, 'height': 200})
        pg.on('pageerror', lambda e: print('PE', str(e)[:600])); pg.route('**/fonts.g*/**', lambda r: r.abort()); src = open(os.path.join(dist, 'city.js')).read(); pg.route('**/city.js', lambda r: r.fulfill(body=src + HOOK, content_type='text/javascript'))
        t = time.time(); pg.goto(f'http://127.0.0.1:{srv.server_port}/test.html?test&page', wait_until='commit'); pg.wait_for_function('window.READY', timeout=900000); r = pg.evaluate(RUN); b.close()
    log = r.pop('log'); json.dump(r, open(os.path.join(OUT, 'scene.json'), 'w')); print(json.dumps(log, indent=0)[:6000]); print(os.path.getsize(p) // 52, 'triangles', len(r['trees']), 'trees', round(time.time() - t), 's')
