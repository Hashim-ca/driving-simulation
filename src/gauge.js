// Gauge: how smoothly the game runs on this very phone. Hidden: five quick taps on the street name (or the key G) show it, a tap on it takes it away.
//
//   Gauge.init(name, tell)   name: the element to tap; tell(): what only main.js knows, { engine, ratio, full, steps, start, visit }
//   Gauge.frame(script)      once a picture, with the milliseconds the script took. Costs nothing while the gauge is hidden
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

  function show() {
    const t = sorted(times), s = sorted(scripts), n = t.length;
    if (!n) return;
    const { engine, ratio, full, steps, start, visit } = tell();
    const mean = t.reduce((a, b) => a + b, 0) / n;
    const canvas = engine.canvas, share = Math.round(ratio / full * 100);
    panel.innerHTML = [
      line('pictures a second', (1000 / mean).toFixed(0)),
      line('slowest 1 in 100, ms', t[Math.floor(n * .99)].toFixed(0)),
      line('hitches over 50 ms', hitches),
      line('script a picture, ms', s[Math.floor(n * .5)].toFixed(1)),
      line(share < 99 ? `pixels, ${share} % of full` : 'pixels, all of them', `${canvas.width} x ${canvas.height}`),
      line('steps down in quality', steps),
      line('draws a picture', engine._drawCallsPerFrame),
      line(`seconds to start, visit ${visit}`, start.toFixed(1)),
    ].join('');
  }

  function open() {
    panel = document.createElement('div');
    panel.id = 'gauge';
    panel.addEventListener('pointerdown', e => { e.stopPropagation(); close(); });
    document.body.append(panel);
    filled = at = hitches = 0;
    last = shown = 0;
  }
  function close() {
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
    if (!panel) return;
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
