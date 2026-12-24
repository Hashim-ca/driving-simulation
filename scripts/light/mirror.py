"""The finished mirror picture of the sky, for shiny things: python3 scripts/light/mirror.py      (after npm run build; CHROME=/path/to/chrome as in tests/shot.py)
Lets the built game work it out on the graphics chip (it does so when mirror.json does not load), reads it back and writes src/mirror.json: {k: mark of the sky it was
made from, d: six sizes from 128 down to 4, each with red, green, blue, factor; six sides one under the other, packed like light.json}. npm test says when it is out of date."""
import sys, os, re, json, base64, threading, functools, http.server, subprocess, tempfile, ctypes
import numpy as np
from playwright.sync_api import sync_playwright
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(HERE, '..', '..'); DIST = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'dist')
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(H, directory=DIST)); threading.Thread(target=srv.serve_forever, daemon=True).start()
READ = """() => { const dev = SOMA.app.graphicsDevice, gl = dev.gl, c = dev.scope.resolve('sky_env').value, o = []; for (let l = 0; l < 6; l++) for (let f = 0; f < 6; f++) { const n = 128 >> l, u = new Uint8Array(n * n * 4), b = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, b); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + f, c.impl._glTexture, l); gl.readPixels(0, 0, n, n, gl.RGBA, gl.UNSIGNED_BYTE, u); gl.deleteFramebuffer(b); let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); o.push(btoa(s)); } return o; }"""
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get('CHROME') or None, args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox']); g = b.new_context(viewport={'width': 390, 'height': 844}).new_page()
    g.route('**/mirror.json', lambda r: r.abort()); g.goto(f'http://127.0.0.1:{srv.server_port}/index.html?test', wait_until='commit'); g.wait_for_function('window.READY', timeout=500000, polling=300); raw = [np.frombuffer(base64.b64decode(x), 'u1') for x in g.evaluate(READ)]; b.close()
with tempfile.TemporaryDirectory() as D: # the packer of the light bake
    open(D + '/pack.c', 'w').write(re.search(r'PACKC = r"""(.*?)"""', open(HERE + '/bake.py').read(), re.S).group(1)); subprocess.run(['cc', '-O2', '-shared', '-fPIC', '-o', D + '/pack.so', D + '/pack.c'], check=True); L = ctypes.CDLL(D + '/pack.so'); L.pack.restype = ctypes.c_long
    def pack(a): a = np.ascontiguousarray(a); o = np.zeros(a.size * 2 + 64, 'u1'); n = L.pack(a.ctypes.data_as(ctypes.c_void_p), a.shape[1], a.shape[0], o.ctypes.data_as(ctypes.c_void_p)); return base64.b64encode(o[:n].tobytes()).decode()
    d = [[pack(np.concatenate(raw[l * 6:l * 6 + 6]).reshape(-1, 128 >> l, 4)[:, :, c]) for c in range(4)] for l in range(6)]
k = subprocess.run(['node', os.path.join(ROOT, 'tests', 'mirror.js'), '--mark'], capture_output=True, text=True, check=True).stdout.strip(); out = os.path.join(ROOT, 'src', 'mirror.json'); json.dump(dict(k=k, d=d), open(out, 'w'), separators=(',', ':')); print('written', os.path.getsize(out) // 1000, 'kB, mark', k)
