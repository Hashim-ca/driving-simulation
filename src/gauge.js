// Gauge: how fast the game started and how smoothly it runs on this very phone. Hidden: five quick taps on the street name (or the key G) show it, a tap on it takes it away.
// One picture of it is meant to tell all: where the page runs, on what, how long each step of the start took, what came over the line and what the browser still had, how many
// programs were made, how the first ten seconds of the drive went and how it goes now.
// Its button measures what each part of a picture costs on this phone (lab.js).
//
//   Gauge.init(name, tell)   name: the element to tap; tell(): what only main.js knows, { engine, ratio, full, steps, start, visit }
//   Gauge.note(what, ms)     a part of the start that somebody waited for
//   Gauge.off()              the drive begins: notes how the start went
//   Gauge.frame(script)      once a picture, with the milliseconds the script took. After the first ten seconds it costs nothing while the gauge is hidden
//
// It exists because the machine the game is made on has no graphics chip: a picture of this panel from a real phone says more than any estimate.
const Gauge = {}; if (typeof window !== 'undefined') window.Gauge = Gauge;
{
  const TAPS = 5, WITHIN = 2500; // milliseconds for the five taps
  const KEEP = 600; // pictures looked back on: ten seconds at 60
  const times = new Float32Array(KEEP), scripts = new Float32Array(KEEP);
  let panel = null, tell = null, taps = [], at = 0, filled = 0, last = 0, shown = 0, hitches = 0;

  const line = (name, value) => `<b>${value}</b><span>${name}</span>`;
  const sorted = list => Float32Array.from(list.subarray(0, filled)).sort();

  // ---------- the start, noted once
  const STEPS = [['starting graphics', 'page and scripts'], ['building the city', 'map'], ['sky and water', 'city'], ['people and cars', 'sky'], ['warming up', 'people, cars'], ['first picture', 'warm-up']]; // [the step that ends it, its name]
  const FIRST = 10000; // milliseconds of the drive that are watched in any case
  const notes = [], lates = []; Gauge.note = (what, ms) => { notes.push(`${what} ${(ms / 1000).toFixed(1)}`); };
  let begun = null, off = 0, before = 0, worst = 0, slow = 0, made = 0;

  function lines() { // bytes over the line and bytes the browser had kept
    const seen = new Set(); // each address once: the workers read the scripts a second time, and then the browser has them
    const all = [...performance.getEntriesByType('navigation'), ...performance.getEntriesByType('resource')].filter(e => !/^(blob|data):/.test(e.name) && !seen.has(e.name) && seen.add(e.name));
    let net = 0, kept = 0, came = 0, last = 0;
    for (const e of all) {
      const size = e.encodedBodySize || 0;
      if (e.transferSize > size * .5) { net += e.transferSize; came++; last = Math.max(last, /\.webp$/.test(e.name) ? 0 : e.responseEnd); } else kept += size;
    }
    const told = all.some(e => e.encodedBodySize > 0);
    return { told, net, kept, came, files: all.length, last };
  }
  function where() {
    let up = ''; try { up = [...location.ancestorOrigins || []].join(' '); } catch { }
    const at = `${location.hostname} ${document.referrer} ${up}`;
    const frame = window.top !== window.self ? ', in a frame' : '';
    return (/claude\.(ai|com)|claudeusercontent|anthropic/.test(at) ? 'inside claude.ai' : location.hostname.replace(/^www\./, '') || 'a file') + frame;
  }
  function phone() {
    const u = navigator.userAgent, os = /(?:iPhone )?OS (\d+[_.]\d+)/.exec(u) || /(Android \d+)/.exec(u), v = /Version\/([\d.]+)/.exec(u);
    const app = /CriOS/.test(u) ? 'Chrome' : /FxiOS/.test(u) ? 'Firefox' : v ? `Safari ${v[1]}` : /AppleWebKit/.test(u) && /iPhone|iPad/.test(u) ? 'inside an app' : /Chrome\/(\d+)/.test(u) ? 'Chrome ' + RegExp.$1 : 'browser';
    return `${/iPhone/.test(u) ? 'iPhone ' : ''}${os ? os[1].replace('_', '.') : navigator.platform}, ${app}, ${navigator.hardwareConcurrency || '?'} cores`;
  }

  Gauge.off = () => {
    const now = performance.now(), log = window.STAGE && STAGE.log || [], at = n => (log.find(q => q[0] === n) || [])[1];
    const steps = []; let from = 0;
    for (const [end, name] of STEPS) { const t = at(end); if (t === undefined) continue; steps.push([name, t - from]); from = t; }
    steps.push(['first pictures', now - from]);
    begun = { all: now, steps, ...lines(), city: !window.Builder ? '' : Builder.why ? 'on the page!' : Builder.kept ? 'none, kept' : (Builder.from === 'crate' ? 'packed' : Builder.two ? '2 workers' : '1 worker') + (window.Load && Load.guess ? ` (reckoned: building ${(Load.guess.build / 1000).toFixed(1)}, packed ${(Load.guess.pack / 1000).toFixed(1)} s, ${Math.round(Load.speed)} Mbit/s)` : '') };
    off = before = now;
    made = programs();
  };
  const programs = () => window.Shaders ? Shaders.made + Shaders.taken : 0;

  const sec = ms => (ms / 1000).toFixed(1), mb = n => (n / 1e6).toFixed(1);
  function show() {
    const t = sorted(times), s = sorted(scripts), n = t.length;
    if (!n) return;
    const { engine, ratio, full, steps, visit, rung, reach, chip, path } = tell(), b = begun;
    const canvas = engine.canvas, share = Math.round(ratio / full * 100), late = programs() - made;
    panel.innerHTML = `<i>${where()}<br>${phone()}<br>version ${(window.CODEMARK || '?').slice(0, 7)}, visit ${visit}</i>` + [
      ...b ? [
        line('seconds to start', sec(b.all)),
        `<i>${b.steps.map(([k, v]) => `${k} ${sec(v)}`).join(' &middot; ')}</i>`,
        line('MB from the net', b.told ? `${mb(b.net)} in ${sec(b.last)} s` : 'not told'),
        line('MB kept by the browser', b.told ? mb(b.kept) : 'not told'),
        line('city built by', b.city),
        notes.length ? `<i>warm-up: ${notes.join(' &middot; ')}</i>` : '',
        line('programs, made while driving', `${made}, ${late}`),
        line('first 10 s: worst ms, over 50', `${worst.toFixed(0)}, ${slow}`),
        lates.length ? `<i>second, ms (script): ${lates.slice().sort((a, b) => b[1] - a[1]).slice(0, 7).sort((a, b) => a[0] - b[0]).map(([t, ms, s]) => `${t.toFixed(1)}, ${ms.toFixed(0)} (${s.toFixed(0)})`).join(' &middot; ')}</i>` : '',
      ] : [],
      line('pictures a second now', (1000 / t[n >> 1]).toFixed(0)),
      line('slowest 1 in 100, worst', `${(1000 / t[Math.floor(n * .99)]).toFixed(0)}, ${(1000 / t[n - 1]).toFixed(0)}`),
      line('hitches over 50 ms', hitches),
      line('script a picture, ms', s[Math.floor(n * .5)].toFixed(1)),
      line(share < 99 ? `pixels, ${share} % of full` : 'pixels, all of them', `${canvas.width} x ${canvas.height}, x${ratio.toFixed(2)}`),
      line('the chip for a picture, ms', chip),
      line('steps down in quality', steps),
      path ? `<i>changes: ${path}</i>` : '',
      line('rung, reach of detail', `${rung}, ${reach.toFixed(2)}`),
      line('draws a picture', engine._drawCallsPerFrame),
      '<button>Measure this phone, 30 seconds</button>',
    ].join('');
  }

  function open() {
    panel = document.createElement('div');
    panel.id = 'gauge';
    panel.addEventListener('pointerdown', e => { e.stopPropagation(); if (busy) return; if (e.target.closest && e.target.closest('button')) measure(); else close(); });
    document.body.append(panel);
    filled = at = hitches = 0;
    last = shown = 0;
  }
  let busy = false; // the lab has the panel
  async function measure() { // what a picture costs here, part by part: lab.js
    if (!window.Lab || !window.SOMA) return;
    busy = true;
    try { await Lab.run(SOMA, html => { if (panel) panel.innerHTML = html; }); } catch (e) { if (panel) panel.innerHTML = `<i>${String(e && e.message || e).slice(0, 300)}</i>`; }
    setTimeout(() => { busy = false; held = true; }, 400);
  }
  let held = false; // its table stays until the panel is closed
  function close() {
    held = false;
    panel.remove();
    panel = null;
  }
  const toggle = () => panel ? close() : open();

  Gauge.init = (name, from) => {
    tell = from;
    // the name lets touches through to the steering, so the page is asked and the place compared
    addEventListener('pointerdown', e => {
      const r = name.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return;
      const now = performance.now();
      taps = [...taps.filter(t => now - t < WITHIN), now];
      if (taps.length >= TAPS) { taps = []; toggle(); }
    }, true);
    addEventListener('keydown', e => { if (e.code === 'KeyG' && !e.repeat) toggle(); });
  };

  Gauge.frame = script => {
    if (off) {
      const now = performance.now(), ms = now - before;
      before = now;
      if (ms < 5000) { worst = Math.max(worst, ms); if (ms > 50) { slow++; lates.push([(now - begun.all) / 1000, ms, script]); } }
      if (now - begun.all > FIRST) off = 0;
    }
    if (!panel || busy || held) return;
    const now = performance.now(), ms = now - last;
    const first = !last || ms > 5000; // just opened, or the page was away
    last = now;
    if (first) return;
    times[at] = ms;
    scripts[at] = script;
    at = (at + 1) % KEEP;
    filled = Math.min(KEEP, filled + 1);
    if (ms > 50) hitches++;
    if (now - shown > 500) { shown = now; show(); }
  };
}
