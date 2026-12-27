# The finished city on a bad line: whatever happens to its files, the game must start with a whole city. python3 tests/packed.py dist [damaged|cut|gone|norest ...]   (a minute and a half each)
#   damaged: the first file with some bytes wrong; cut: it breaks off half way, every time; gone: it is not there; norest: the second file never comes, the phone works out what is missing
import sys, json, threading, functools, http.server, time, os
from playwright.sync_api import sync_playwright
D = sys.argv[1] if len(sys.argv) > 1 else 'dist'; HOW = sys.argv[2:] or ['damaged', 'cut', 'gone', 'norest']; how = ''
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        rest = 'city_rest' in self.path; first = 'models/city.' in self.path and not rest
        if rest and how == 'norest' or first and how == 'gone': return self.send_error(404)
        if first and how in ('damaged', 'cut'):
            b = bytearray(open(os.path.join(D, self.path.lstrip('/').split('?')[0]), 'rb').read()); self.send_response(200); self.send_header('Content-Length', str(len(b))); self.end_headers()
            if how == 'cut': b = b[:len(b) // 2]
            else: b[len(b) // 2:len(b) // 2 + 40] = bytes(40)
            try: self.wfile.write(b); self.wfile.flush()
            finally: self.close_connection = True
            return
        super().do_GET()
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(H, directory=D)); srv.daemon_threads = True; threading.Thread(target=srv.serve_forever, daemon=True).start(); bad = 0
with sync_playwright() as p:
    for how in HOW:
        b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox']); g = b.new_page(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True); L = []
        g.on('pageerror', lambda e: L.append(str(e)[:300])); g.goto(f'http://127.0.0.1:{srv.server_port}/index.html?test&later&packed', wait_until='commit'); g.wait_for_function('window.READY', timeout=240000, polling=400); t = time.time()
        while time.time() - t < 90 and g.evaluate("(() => { for (let i = 0; i < 4; i++) SOMA.frame(1 / 30); return Builder.missing > 0; })()"): time.sleep(.2)
        r = g.evaluate("({ ready: String(READY).slice(0, 200), from: Builder.from, why: [Builder.why.slice(0, 90), Load.why.slice(0, 90)], missing: Builder.missing, forced: Builder.forced, meshes: SOMA.app.root.findComponents('render').reduce((n, e) => n + e.meshInstances.length, 0), empty: SOMA.app.root.findComponents('render').reduce((n, e) => n + e.meshInstances.filter(m => m.mesh.empty).length, 0) })")
        ok = r['ready'] == '1' and not r['missing'] and not r['empty'] and not L and r['from'] == ('crate' if how == 'norest' else 'built'); bad += not ok; print('ok   ' if ok else 'WRONG', how, json.dumps(r), L[:3], flush=True); b.close()
sys.exit(1 if bad else 0)
