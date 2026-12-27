#!/usr/bin/env python3
"""timeline.py OUT.json BUILD[,BUILD...] [--runs=3] [--visits=1] [--line=12,60] [--webkit]: from the first byte of the page to the first picture one can drive in.

For each build and each run a browser with empty storage opens the page --visits times (3: the third takes the city from the shelf, src/keep.js). It notes
  wall clock and processor seconds by thread (page, its workers, the chip's process) for every stage of loading,
  when each file was asked for and when it had come, how many bytes, how far the bar was and when,
  what the page itself asked of the chip: programs, their texts, textures, buffers, and how long those calls held it.
--cores=6: the page is told it has so many processors (from four on two workers share the city). --line=megabits,milliseconds: a slow line. Files travel gzipped and may be kept for good, as on the site. Alone on the machine the wall clock means something; the processor seconds always do."""
import gzip
import http.server
import json
import mimetypes
import os
import shutil
import sys
import tempfile
import threading
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE + '/doctor')
F = dict((a[2:].split('=') + [''])[:2] for a in sys.argv[1:] if a.startswith('--'))
OUT, BUILDS = [a for a in sys.argv[1:] if not a.startswith('--')][:2]
WEBKIT = 'webkit' in F
if WEBKIT:
    if os.environ.get('WEBKIT_AT'):  # where WebKit lies, if not where Playwright puts it
        os.environ['PLAYWRIGHT_BROWSERS_PATH'] = os.environ['WEBKIT_AT']
from playwright.sync_api import sync_playwright  # noqa: E402

import common  # noqa: E402

HOOK = """(() => {
  const now = () => performance.now(), log = window.LINE = { stages: [['page', 0]], bar: [], drive: 0, first: 0, calls: {}, tasks: [], programs: [] };
  let stage; Object.defineProperty(window, 'STAGE', { configurable: true, get: () => stage, set: v => { stage = n => { log.stages.push([n, now()]); return v(n); }; } });
  let bar; Object.defineProperty(window, 'PROGRESS', { configurable: true, get: () => bar, set: v => { bar = (a, b) => { log.bar.push([Math.round(a * 1000) / 1000, Math.round(now())]); return v(a, b); }; bar.at = () => v.at(); } });
  try { new PerformanceObserver(l => { for (const e of l.getEntries()) log.tasks.push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ entryTypes: ['longtask'] }); } catch { }
  const P = WebGL2RenderingContext.prototype, texts = new WeakMap(), parts = new WeakMap();
  for (const n of ['compileShader', 'linkProgram', 'getProgramParameter', 'getActiveUniform', 'getUniformLocation', 'getShaderParameter', 'texImage2D', 'texImage3D', 'texStorage2D', 'texSubImage2D', 'texSubImage3D', 'generateMipmap', 'bufferData', 'bufferSubData', 'readPixels', 'drawArrays', 'drawElements', 'drawElementsInstanced', 'drawArraysInstanced', 'clientWaitSync', 'getError']) {
    const real = P[n]; if (!real) continue;
    P[n] = function (...a) { const t = now(), v = real.apply(this, a), c = log.calls[n] || (log.calls[n] = [0, 0]); if (!log.drive) { c[0]++; c[1] += now() - t; } return v; };
  }
  const source = P.shaderSource; P.shaderSource = function (s, t) { texts.set(s, t.length); return source.call(this, s, t); };
  const attach = P.attachShader; P.attachShader = function (p, s) { parts.set(p, (parts.get(p) || 0) + (texts.get(s) || 0)); return attach.call(this, p, s); };
  const link = P.linkProgram; P.linkProgram = function (p) { log.programs.push([Math.round(now()), parts.get(p) || 0]); return link.call(this, p); };
  document.addEventListener('DOMContentLoaded', () => { log.dom = now(); new MutationObserver(() => {
    if (!log.drive && document.body.classList.contains('drive')) log.drive = now();
    if (!log.menu && document.body.classList.contains('menu')) log.menu = now();
  }).observe(document.body, { attributes: true, attributeFilter: ['class'] }); });
})()"""


class Site(http.server.BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'
    folder = ''
    ready = {}

    def log_message(self, *a):
        pass

    def do_GET(self):
        path = self.path.split('?')[0].lstrip('/') or 'index.html'
        key = self.folder + '/' + path
        if key not in self.ready:
            if not os.path.isfile(key):
                self.send_response(404)
                self.send_header('Content-Length', '0')
                return self.end_headers()
            data = open(key, 'rb').read()
            small = path.rsplit('.', 1)[-1] in ('js', 'json', 'html', 'css')
            self.ready[key] = (gzip.compress(data, 6) if small else data, small, mimetypes.guess_type(path)[0] or 'application/octet-stream')
        data, small, kind = self.ready[key]
        self.send_response(200)
        self.send_header('Content-Type', kind)
        self.send_header('Content-Length', str(len(data)))
        self.send_header('Cache-Control', 'no-cache' if path == 'index.html' else 'public, max-age=31536000, immutable')
        if small:
            self.send_header('Content-Encoding', 'gzip')
        self.end_headers()
        try:
            self.wfile.write(data)
        except OSError:
            pass


def threads(pids):
    """Processor seconds so far, by the kind of thread."""
    out = {}
    for pid in pids:
        try:
            line = open(f'/proc/{pid}/cmdline').read()
            kind = 'page' if '--type=renderer' in line or 'WebProcess' in line else 'chip' if 'gpu-process' in line or 'GPUProcess' in line else None
            if not kind:
                continue
            for t in os.listdir(f'/proc/{pid}/task'):
                stat = open(f'/proc/{pid}/task/{t}/stat').read()
                name = stat[stat.index('(') + 1:stat.rindex(')')]
                used = sum(map(int, stat.rsplit(')', 1)[1].split()[11:13])) / common.TICKS
                if kind == 'page':
                    name = 'main' if t == str(pid) else 'workers' if 'Worker' in name and 'Dedicated' in name else 'helpers'
                else:
                    name = 'chip main' if t == str(pid) or 'GpuMain' in name else 'chip threads'
                out[name] = out.get(name, 0) + used
        except (OSError, ValueError):
            pass
    return out


def peak(pids):
    """The most memory the page's process ever held, MB. A phone closes a page that asks for too much."""
    most = 0
    for pid in pids:
        try:
            if '--type=renderer' in open(f'/proc/{pid}/cmdline').read():
                most = max(most, int(open(f'/proc/{pid}/status').read().split('VmHWM:')[1].split()[0]) / 1024)
        except (OSError, IndexError):
            pass
    return round(most)


def visit(browser_context, address, line):
    page = browser_context.new_page()
    page.set_default_timeout(300000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)[:200]))
    page.add_init_script(HOOK)
    if F.get('cores'):
        page.add_init_script("Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => %d })" % int(F['cores']))
    if line and not WEBKIT:
        c = browser_context.new_cdp_session(page)
        c.send('Network.enable')
        c.send('Network.emulateNetworkConditions', dict(offline=False, latency=line[1], downloadThroughput=line[0] * 1e6 / 8, uploadThroughput=2e6 / 8))
    samples, done = [], threading.Event()

    def watch():
        n, pids = 0, []
        while not done.is_set():
            if n % 10 == 0:
                pids = common.family()
            n += 1
            samples.append((time.time() * 1000, threads(pids)))
            time.sleep(.05)
    w = threading.Thread(target=watch)
    w.start()
    try:
        page.goto(address, wait_until='commit')
        page.wait_for_function('window.LINE && LINE.drive', polling=100)
        time.sleep(1)
        log = page.evaluate("""() => ({ ...LINE, origin: performance.timeOrigin, keep: window.Keep && Keep.visit, builder: window.Builder && { ms: Builder.ms, waited: Builder.waited, why: Builder.why }, shaders: window.Shaders && { made: Shaders.made, taken: Shaders.taken, shared: Shaders.shared, drawn: Shaders.drawn, left: Shaders.left },
          files: performance.getEntriesByType('resource').map(e => [e.name.split('/').slice(3).join('/'), Math.round(e.startTime), Math.round(e.responseEnd), e.transferSize, e.encodedBodySize]) })""")
        log['peak'] = peak(common.family())
    finally:
        done.set()
        w.join()
    # what is kept is written after the start
    if int(F.get('visits') or 1) > 1:
        time.sleep(6)
        log['kept'] = page.evaluate('navigator.storage && navigator.storage.estimate ? navigator.storage.estimate().then(e => Math.round(e.usage / 1e6)) : 0')
    page.close()

    def at(ms):
        t = log['origin'] + ms
        return next((s for when, s in samples if when >= t), samples[-1][1])
    marks = [s for s in log['stages'] if s[1] <= log['drive']] + [['drive', log['drive']]]
    log['by'] = [[a[0], round(a[1]), round(b[1] - a[1]), {k: round(at(b[1]).get(k, 0) - at(a[1]).get(k, 0), 2) for k in at(b[1])}] for a, b in zip(marks, marks[1:])]
    zero = at(0)
    log['cpu'] = {k: round(v - zero.get(k, 0), 2) for k, v in at(log['drive']).items()}
    log['errors'] = errors
    return log


def main():
    line = [float(x) for x in F['line'].split(',')] if F.get('line') else None
    result = {}
    with sync_playwright() as p:
        for run in range(int(F.get('runs') or 3)):
            for build in BUILDS.split(','):
                name = os.path.basename(build)
                handler = type('S', (Site,), dict(folder=build))
                server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), handler)
                server.daemon_threads = True
                threading.Thread(target=server.serve_forever, daemon=True).start()
                home = tempfile.mkdtemp()
                look = dict(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
                if WEBKIT:
                    b = p.webkit.launch_persistent_context(home, **look)
                else:
                    b = p.chromium.launch_persistent_context(home, executable_path=common.CHROME, args=common.CHROME_FLAGS, **look)
                for n in range(int(F.get('visits') or 1)):
                    log = visit(b, f'http://127.0.0.1:{server.server_port}/', line)
                    result.setdefault(name, []).append(log)
                    log['visit'] = n + 1
                    print(name, 'run', run + 1, 'visit', n + 1, 'drive %.1f s' % (log['drive'] / 1000), 'menu %.1f' % (log.get('menu', 0) / 1000), 'peak MB', log['peak'], 'kept MB', log.get('kept', '-'), 'cpu', log['cpu'], 'files', len(log['files']), 'MB over the line %.2f' % (sum(f[3] for f in log['files']) / 1e6),
                          'programs', len(log['programs']), 'letters', sum(q[1] for q in log['programs']), log['shaders'], log['builder'], log['errors'], flush=True)
                    json.dump(result, open(OUT, 'w'))
                b.close()
                shutil.rmtree(home, ignore_errors=True)
                server.shutdown()
    for name, logs in result.items():
        print('==', name)
        for q in logs[-1]['by']:
            print('  %-24s from %6d  %6d ms ' % tuple(q[:3]), ' '.join(f'{k} {v:.2f}' for k, v in sorted(q[3].items())))


main()
