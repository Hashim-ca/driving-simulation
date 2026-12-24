#!/usr/bin/env python3
"""Is src/shaders.json up to date? Loads a built game once as a phone and once as a big screen; every program must come from the file, none may be made anew.
    python3 tests/shaders.py [DIST] [--webkit]      --webkit: in Safari's engine, as an iPhone. If it fails: npm run shaders"""
import sys, os, threading, functools, http.server
from playwright.sync_api import sync_playwright
A = [a for a in sys.argv[1:] if a[:2] != '--']; WK = '--webkit' in sys.argv; D = A[0] if A else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'dist')
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=D)); threading.Thread(target=srv.serve_forever, daemon=True).start(); bad = 0
with sync_playwright() as p:
    for name, w, h, touch in (('phone', 390, 844, True), ('big', 1280, 720, False))[:1 if WK else 2]:
        b = p.webkit.launch() if WK else p.chromium.launch(executable_path=os.environ.get('CHROME') or None, args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'])
        g = b.new_context(**(p.devices['iPhone 14'] if WK else dict(viewport={'width': w, 'height': h}, is_mobile=touch, has_touch=touch))).new_page(); said = []; g.on('console', lambda m: said.append(m.text) if 'INVALID' in m.text or 'GL_' in m.text and 'ReadPixels' not in m.text or m.type == 'error' and 'Failed to load resource' not in m.text else None)
        g.goto(f'http://127.0.0.1:{srv.server_port}/index.html', wait_until='commit'); g.wait_for_function('window.READY', timeout=250000, polling=200); ready = g.evaluate('window.READY')
        if ready != 1: print('BAD', name, 'the game did not load:', str(ready)[:600]); bad += 1; b.close(); continue
        g.wait_for_timeout(4000)
        s = g.evaluate('({made: Shaders.made, taken: Shaders.taken, shared: Shaders.shared, drawn: Shaders.drawn, odd: Shaders.odd || 0, left: Shaders.left || 0})'); ok = not s['made'] and not s['odd'] and s['taken'] > 90 and not said
        print('ok ' if ok else 'BAD', name, 'WebKit' if WK else 'Chrome', s, said[:3], g.evaluate('({caps: [...pc.Application.getApplication().graphicsDevice.capsDefines.keys()].join(), samples: pc.Application.getApplication().graphicsDevice.samples, ready: Math.round(performance.now())})')); bad += not ok; b.close()
sys.exit(bad)
