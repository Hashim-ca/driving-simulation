#!/usr/bin/env python3
"""Writes src/shaders.json: every shader program the game makes while it loads, as finished text, with what src/shaders.js needs to make it ahead.

    npm run shaders                       builds, runs this, builds again
    python3 scripts/shaders.py [DIST]     this step alone, two loads; DIST: a build of the code as it is now (default dist/)

Needed after any change to the game's code (scripts/mark.mjs says so): the file carries the fingerprint of the code it was made for, and the build leaves it out if that no longer
fits. The game compares every text letter by letter as well: what is not in the file is made the old way, only later. tests/shaders.py counts that.
"""
import sys, os, re, subprocess, json, threading, functools, http.server
from playwright.sync_api import sync_playwright
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
KINDS = {'phone': (IPHONE, 390, 844, 3, True), 'big': (None, 1280, 720, 1, False)}  # their texts are the same but for what the device can do; a big screen draws five things more
JS = r"""
window.NOSHADERS = 1; if (/iPhone/.test(navigator.userAgent)) { const e = WebGL2RenderingContext.prototype.getExtension; WebGL2RenderingContext.prototype.getExtension = function (n) { return /texture_float_linear|blend_func_extended/.test(n) ? null : e.call(this, n); }; } // the game must not use the old file while the new one is made
window.REC = { progs: [], pipes: [], seen: new Set() };
{
  const G = WebGL2RenderingContext.prototype, R = REC, info = new WeakMap(), fmt = new WeakMap(), fbs = new WeakMap(); let cur = null, fb = null;
  const wrap = (k, f) => { const o = G[k]; G[k] = function (...a) { const r = o.apply(this, a); f.call(this, a, r); return r; }; };
  wrap('shaderSource', ([s, t]) => info.set(s, t));
  wrap('attachShader', ([p, s]) => { const q = info.get(p) || info.set(p, { sh: [], a: {}, i: -1 }).get(p); q.sh.push(s); });
  wrap('bindAttribLocation', ([p, l, n]) => { info.get(p).a[n] = l; });
  wrap('transformFeedbackVaryings', ([p]) => { info.get(p).xfb = 1; });
  wrap('linkProgram', ([p]) => { const q = info.get(p); if (q.xfb) return; q.i = R.progs.length; R.progs.push({ v: info.get(q.sh[0]), f: info.get(q.sh[1]), a: q.a, p }); });
  wrap('useProgram', ([p]) => { cur = p; });
  wrap('bindFramebuffer', ([t, f]) => { if (t !== 0x8CA8) fb = f; });
  let tex = {}, unit = 0, rb = null; wrap('activeTexture', ([u]) => { unit = u; }); wrap('bindTexture', ([t, x]) => { tex[unit + ':' + t] = x; }); wrap('bindRenderbuffer', ([, r]) => { rb = r; });
  const at = t => tex[unit + ':' + (t >= 0x8515 && t <= 0x851A ? 0x8513 : t)];
  wrap('texImage2D', a => { const x = at(a[0]); if (x) fmt.set(x, [a[2], 1]); }); wrap('texImage3D', a => { const x = at(a[0]); if (x) fmt.set(x, [a[2], 1]); }); wrap('texStorage2D', a => { const x = at(a[0]); if (x) fmt.set(x, [a[2], 1]); }); wrap('texStorage3D', a => { const x = at(a[0]); if (x) fmt.set(x, [a[2], 1]); });
  wrap('renderbufferStorage', a => fmt.set(rb, [a[1], 1])); wrap('renderbufferStorageMultisample', a => fmt.set(rb, [a[2], a[1] || 1]));
  const join = (a, x) => { if (!fb) return; const q = fbs.get(fb) || fbs.set(fb, {}).get(fb); if (x) q[a] = x; else delete q[a]; };
  wrap('framebufferTexture2D', a => join(a[1], a[3])); wrap('framebufferTextureLayer', a => join(a[1], a[2])); wrap('framebufferRenderbuffer', a => join(a[1], a[3]));
  function drawn(gl, mode, inst) {
    const q = cur && info.get(cur); if (!q || q.i < 0) return; const dev = pc.Application.getApplication()?.graphicsDevice; if (!dev) return;
    let target = 0; if (fb) { const m = fbs.get(fb) || {}, one = k => m[k] ? fmt.get(m[k]) || [-1, 1] : [0, 0]; const c = []; for (let i = 0; i < 4; i++) if (m[0x8CE0 + i]) c[i] = one(0x8CE0 + i)[0]; const d = one(m[0x821A] ? 0x821A : 0x8D00); target = { c, d: d[0], ds: m[0x821A] ? 1 : 0, s: Math.max(d[1], ...c.map((_, i) => one(0x8CE0 + i)[1])) }; }
    const A = [], bufs = []; for (const n in q.a) { const l = q.a[n]; if (!gl.getVertexAttrib(l, gl.VERTEX_ATTRIB_ARRAY_ENABLED)) continue; const g = k => gl.getVertexAttrib(l, k), b = g(gl.VERTEX_ATTRIB_ARRAY_BUFFER_BINDING); let k = bufs.indexOf(b); if (k < 0) { k = bufs.length; bufs.push(b); } let o = gl.getVertexAttribOffset(l, gl.VERTEX_ATTRIB_ARRAY_POINTER); if (o >= 1024) o = 512 + (o & 15); A.push([l, g(gl.VERTEX_ATTRIB_ARRAY_SIZE), g(gl.VERTEX_ATTRIB_ARRAY_TYPE), +g(gl.VERTEX_ATTRIB_ARRAY_NORMALIZED), g(gl.VERTEX_ATTRIB_ARRAY_STRIDE), o, g(gl.VERTEX_ATTRIB_ARRAY_DIVISOR), k, +g(gl.VERTEX_ATTRIB_ARRAY_INTEGER)]); }
    A.sort((a, b) => a[0] - b[0]); const p = [q.i, dev.blendState.attachment0, dev.alphaToCoverage ? 1 : 0, target, mode, inst ? 1 : 0, A], k = JSON.stringify(p); if (R.seen.has(k)) return; R.seen.add(k); R.pipes.push(p);
  }
  for (const k of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced']) wrap(k, function (a) { drawn(this, a[0], /Inst/.test(k)); });
  const ext = G.getExtension; G.getExtension = function (n) { const e = ext.call(this, n), gl = this; if (n === 'WEBGL_multi_draw' && e && !e.recorded) { e.recorded = 1; for (const k of ['multiDrawArraysWEBGL', 'multiDrawElementsWEBGL', 'multiDrawArraysInstancedWEBGL', 'multiDrawElementsInstancedWEBGL']) { const o = e[k]; e[k] = function (...a) { drawn(gl, a[0], /Inst/.test(k)); return o.apply(e, a); }; } } return e; };
}"""
END = r"""() => { const gl = pc.Application.getApplication().graphicsDevice.gl; return { pipes: REC.pipes, progs: REC.progs.map(q => { const p = q.p, n = gl.getProgramParameter(p, gl.LINK_STATUS); return { v: q.v, f: q.f, a: q.a, u: n ? Array.from({ length: gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) }, (_, i) => { const u = gl.getActiveUniform(p, i); return [u.name, u.type, u.size, gl.getUniformLocation(p, u.name) ? 1 : 0]; }) : null, l: n ? Array.from({ length: gl.getProgramParameter(p, gl.ACTIVE_ATTRIBUTES) }, (_, i) => gl.getActiveAttrib(p, i).name) : null, b: n ? gl.getProgramParameter(p, gl.ACTIVE_UNIFORM_BLOCKS) : 0 }; }) }; }"""

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass

def record(dist, kinds=KINDS):
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=dist)); threading.Thread(target=srv.serve_forever, daemon=True).start(); got = {}
    with sync_playwright() as p:
        for name in kinds:
            ua, w, h, dpr, touch = KINDS[name]
            b = p.chromium.launch(executable_path=os.environ.get('CHROME') or None, args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'])
            c = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=dpr, is_mobile=touch, has_touch=touch, **({'user_agent': ua} if ua else {})); g = c.new_page(); g.add_init_script(JS)
            g.route('**/fonts.g*/**', lambda r: r.abort()); g.goto(f'http://127.0.0.1:{srv.server_port}/index.html', wait_until='commit'); g.wait_for_function('window.READY', timeout=500000, polling=200); ok = g.evaluate('window.READY')
            if ok != 1: sys.exit(f'{name}: the game did not load: {str(ok)[:900]}')
            g.wait_for_timeout(3000); got.setdefault('mark', g.evaluate('window.SHADERMARK'))
            got[name] = g.evaluate(END); b.close(); print(name, len(got[name]['progs']), 'programs', len(got[name]['pipes']), 'pipelines', flush=True)
    srv.shutdown(); return got

def pack(got):
    line, lines, text, texts, progs, prog, pipes, pipe = {}, [], {}, [], [], {}, [], {}
    def put(t):
        t = re.sub(r'(#define (CAPS|PLATFORM)_\w+ ?\n)+', '@caps\n', t).replace('#extension GL_ANGLE_multi_draw : enable\n', '@multi\n'); t = re.sub(r'(layout\(location = 0\) out highp outType_0 pcFragColor0;\n)(layout\(location = [1-7]\) out highp outType_[1-7] pcFragColor[1-7];\n)*', r'\1@colours\n', t) # what the device can do: src/shaders.js puts its own words there
        if t in text: return text[t]
        runs = []
        for l in t.split('\n'):
            if l not in line: line[l] = len(lines); lines.append(l)
            k = line[l]
            if runs and runs[-2] + runs[-1] == k: runs[-1] += 1
            else: runs += [k, 1]
        text[t] = len(texts); texts.append(runs); return text[t]
    for bit, name in enumerate(KINDS):
        if name not in got: continue
        G = got[name]; at = {}
        for i, q in enumerate(G['progs']):
            if q['u'] is None: continue
            v, f = put(q['v']), put(q['f']); k = json.dumps([v, f, q['a']], sort_keys=True)
            if k not in prog: prog[k] = len(progs); progs.append([0, v, f, q['a'], [x for u in q['u'] if u[3] for x in u[:3]], len(q['u']), q['l'], q['b']])
            progs[prog[k]][0] |= 1 << bit; at[i] = prog[k]
        for q in G['pipes']:
            if q[0] not in at: continue
            # The chip's code depends on the kind of each attribute that is really read and on its step, not on where in the buffer it begins (as long as that is a multiple of four)
            g = progs[at[q[0]]]; read = {g[3][n] for n in g[6] if n in g[3]}; A = [[*a[:5], a[5] % 4 + 8, *a[6:]] for a in q[6] if a[0] in read]
            e = [at[q[0]], *q[1:6], [x for a in A for x in a]]; k = json.dumps(e)
            if k not in pipe: pipe[k] = len(pipes); pipes.append([0, *e])
            pipes[pipe[k]][0] |= 1 << bit
    # Order: first what paints pictures while the city is built, then the short ones, the long ones last. Safari 17 and later keep the chip's code for 64 to 96 programs and forget the
    # ones not used for longest: with this order that hits pictures already painted and programs that are quickly made again
    size = [sum(n for _, n in zip(texts[g[1]][::2], texts[g[1]][1::2])) + sum(n for _, n in zip(texts[g[2]][::2], texts[g[2]][1::2])) for g in progs]
    paint = {q[1] for q in pipes if q[4] and not q[4]['d']}; order = sorted(range(len(progs)), key=lambda i: (0, i) if i in paint else (1, size[i])); new = {i: k for k, i in enumerate(order)}
    return {'lines': lines, 'texts': texts, 'progs': [progs[i] for i in order], 'pipes': [[q[0], new[q[1]], *q[2:]] for q in pipes]}

if __name__ == '__main__':
    G = record(sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'dist'))
    now = subprocess.run(['node', '-e', "import('./scripts/mark.mjs').then(m => console.log(m.mark()))"], cwd=ROOT, capture_output=True, text=True).stdout.strip()
    if G['mark'] != now: sys.exit('This build was made from other code: build again first')
    d = {'mark': now, **pack(G)}
    if os.environ.get('RAW'): json.dump(G, open(os.environ['RAW'], 'w'))
    s = json.dumps(d, separators=(',', ':'), ensure_ascii=True); open(os.path.join(ROOT, 'src/shaders.json'), 'w').write(s)
    import gzip; print('src/shaders.json', len(s), 'bytes,', len(gzip.compress(s.encode(), 9)), 'gzip;', len(d['progs']), 'programs,', len(d['pipes']), 'pipelines,', len(d['texts']), 'texts')
