#!/usr/bin/env python3
"""Is the city from the shelf (src/keep.js) the very same as the one worked out? python3 tests/shelf.py BUILD [chromium|webkit]
One browser comes back three times. What the workers send at the second visit (worked out, and kept) and at the third (taken from the shelf) must be the same to the last byte,
and the third visit must be the quicker one. Also: a release that changes neither the city nor its map keeps the shelf, another map empties it, and a page without storage starts as ever."""
import os, sys, time, functools, threading, http.server
ENGINE = sys.argv[2] if len(sys.argv) > 2 else 'chromium'
if ENGINE == 'webkit' and os.environ.get('WEBKIT_AT'): os.environ['PLAYWRIGHT_BROWSERS_PATH'] = os.environ['WEBKIT_AT']
from playwright.sync_api import sync_playwright

HOOK = """(() => {
  // a running sum over everything in a message: numbers, words, and the bytes of its pictures and meshes
  const Real = Worker, mix = (h, v) => Math.imul(h ^ v, 16777619) >>> 0, SUMS = window.SUMS = [];
  const word = (h, s) => { for (let i = 0; i < s.length; i++) h = mix(h, s.charCodeAt(i)); return h; };
  const bytes = (h, b) => { const w = new Uint32Array(b.buffer, b.byteOffset - b.byteOffset % 4, b.byteLength >> 2); for (let i = 0; i < w.length; i++) h = mix(h, w[i]); return mix(h, b.byteLength); };
  const seen = new Set();
  const sum = (h, v) => {
    if (v === null || typeof v !== 'object') return word(h, String(v));
    if (v instanceof ArrayBuffer) return bytes(h, new Uint8Array(v));
    if (ArrayBuffer.isView(v)) return bytes(h, new Uint8Array(v.buffer, v.byteOffset, v.byteLength));
    if (seen.has(v)) return mix(h, 7);
    seen.add(v);
    if (v instanceof Map) { for (const [a, b] of v) h = sum(sum(h, a), b); return h; }
    for (const k in v) h = sum(word(h, k), v[k]);
    return h;
  };
  let n = 0;
  window.Worker = class extends Real {
    constructor(...a) {
      super(...a); const id = n++;
      this.addEventListener('message', e => { const m = e.data; if (!m || m.alive || m.share !== undefined || !(m.ship || m.name && m.v || m.done || m.late || m.o && m.k)) return; seen.clear(); const { ms, ...rest } = m; (SUMS[id] = SUMS[id] || []).push(sum(2166136261, rest)); }, true);
    }
  };
})()"""

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass

def visit(context, port, hook=True, before=None):
    page = context.new_page(); errors = []
    page.on('pageerror', lambda e: errors.append(str(e)[:200]))
    if hook: page.add_init_script(HOOK)
    if before: page.add_init_script(before)
    page.add_init_script("Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 6 })")  # two workers, as on a phone
    start = time.time(); page.goto(f'http://127.0.0.1:{port}/index.html')
    for _ in range(900):
        time.sleep(.1)
        if page.evaluate('!!window.READY && document.body.classList.contains("drive")'): break
    out = page.evaluate('({ sums: window.SUMS || [], why: Builder.why, waited: Builder.waited })'); out['s'] = time.time() - start; out['errors'] = errors
    time.sleep(3); page.close(); return out

server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=sys.argv[1]))
threading.Thread(target=server.serve_forever, daemon=True).start(); port = server.server_port; bad = []
def check(name, ok, note=''):
    print(('ok   ' if ok else 'BAD  ') + name, note)
    if not ok: bad.append(name)
with sync_playwright() as p:
    args = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
    browser = p.webkit.launch() if ENGINE == 'webkit' else p.chromium.launch(executable_path=os.environ.get('CHROME') or ('/usr/bin/google-chrome' if os.path.exists('/usr/bin/google-chrome') else None), args=args)
    context = browser.new_context(viewport={'width': 200, 'height': 430}, has_touch=True, is_mobile=True)
    first, second, third = [visit(context, port) for _ in range(3)]
    count = sum(len(s or []) for s in second['sums'])
    check('nothing goes wrong', not (first['errors'] or second['errors'] or third['errors'] or third['why']), str(third['errors'][:2]) + third['why'])
    check('the same to the last byte', second['sums'] == third['sums'] and count > 150, f'{count} messages')
    check('the third visit is quicker', third['waited'] < second['waited'] * .6, f"waits for the city {third['waited']} ms, before {second['waited']}")
    other = visit(context, port, False, "Object.defineProperty(window, 'CODEMARK', { get: () => 'another build', set() { } })")
    check('a release that leaves the city as it is keeps the shelf', not other['errors'] and other['waited'] < second['waited'] * .6, f"{other['waited']} ms")
    moved = visit(context, port, False, "{ let v; Object.defineProperty(window, 'MAP', { get: () => v, set(m) { v = [m[0] + '?2', m[1]]; } }); }")
    check('another map does not take it', not moved['errors'] and moved['waited'] > third['waited'] * 1.5, f"{moved['waited']} ms")
    without = visit(context, port, False, "Object.defineProperty(window, 'indexedDB', { get() { throw new Error('no storage here'); } }); Object.defineProperty(window, 'localStorage', { get() { throw new Error('no storage here'); } })")
    check('without storage it starts as ever', not without['errors'] and not without['why'], str(without['errors'][:2]) + without['why'])
    browser.close()
sys.exit(1 if bad else 0)
