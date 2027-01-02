// The sampler against a controlled game clock. No browser performance claims.
'use strict';
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../src/diagnostics.js'), 'utf8');

function page(search = '?diagnostics=1') {
  const document = new EventTarget(), canvas = new EventTarget(), window = new EventTarget(), timers = new Map(), events = new Map();
  let now = 4000, raf, id = 0;
  document.body = { classList: { contains: name => name === 'drive' } };
  document.getElementById = name => name === 'c' && canvas;
  const draw = function () { this.shaderValid = true; };
  const dev = { width: 780, height: 1500, samples: 4, _vram: { tex: 10, vb: 3, ib: 5, ub: 2, sb: 0 }, draw };
  const app = { graphicsDevice: dev, autoRender: true, on: (k, f) => events.set(k, f), off(k, f) { assert.equal(events.get(k), f); events.delete(k); } };
  const S = { app, input: {}, P: { speed: 0 }, reach: 1, tp() { this.P.speed = 0; },
    pace: { ratio: 2, work: 1, rung: () => 3, beat: () => 60, spent: () => 0 } };
  const performance = { now: () => now, getEntriesByType: () => [{ name: 'private', transferSize: 900 }] };
  Object.assign(window, { READY: 1, SOMA: S, Shaders: { made: 12, taken: 28 }, Cabin: { ready: true },
    STAGE: { log: [['private', 45], ['first picture', 3800]] }, Builder: { why: 'private' } });
  vm.runInNewContext(source, { window, document, location: { search }, performance, URLSearchParams, Shaders: window.Shaders,
    setTimeout(f) { timers.set(++id, f); return id; }, clearTimeout: i => timers.delete(i),
    requestAnimationFrame(f) { raf = f; return 1; }, cancelAnimationFrame() { raf = null; } });
  function frame(ms) {
    now += ms - 4;
    events.get('frameupdate')();
    now += 4;
    dev.draw({ type: 4, count: 30 }, null, 3);
    dev.draw({ type: 4 }, null, 1, { count: 2, impl: { glCounts: [30, 60], glInstanceCounts: [1, 2] } });
    events.get('frameend')();
  }
  function clean() {
    assert.equal(dev.draw, draw);
    assert.equal(events.size + timers.size, 0);
    assert.ok(!raf && !S.input.tg && !S.input.tb);
  }
  return { run: window.DriveDiagnostics.run, window, document, canvas, S, dev, timers, frame, clean };
}

(async () => {
  for (const search of ['', '?diagnostics=1&test']) {
    const p = page(search);
    assert.equal((await p.run()).failure, 'invalid-session');
    p.clean();
  }
  const p = page(), messages = [], result = p.run({ onProgress: s => messages.push(s) });
  assert.equal((await p.run()).failure, 'invalid-session');
  for (let i = 0; i < 4; i++) {
    assert.equal(p.S.input.tb, 0, "settle without engaging reverse");
    p.frame(1200);
    assert.equal(!!p.S.input.tg, i !== 2);
    p.dev.extMultiDraw = i > 0;
    p.S.P.speed = i === 2 ? 0 : 10;
    p.window.Shaders.made++;
    p.frame(300);
    for (let j = 0; j < 235; j++) p.frame(20);
  }
  const report = await result;
  assert.equal(report.status, 'complete');
  assert.equal(report.scenes.length, 4);
  assert.equal(messages.length, 5);
  assert.equal(report.load.transferBytes, 900);
  assert.equal(report.latePrograms, 4);
  assert.equal(report.memory.graphicsBytes, 20);
  assert.equal(report.memory.heapBytes, null);
  assert.equal(report.scenes[0].maxDraws, 3);
  assert.equal(report.scenes[1].maxDraws, 2);
  for (const row of report.scenes) {
    assert.equal(row.frames, 236);
    assert.equal(row.fps, 47.2);
    assert.equal(row.gapMs.p99, 20);
    assert.equal(row.gapMs.max, 300);
    assert.equal(row.workMs.p50, 4);
    assert.equal(row.over50 + row.over100 + row.over250, 3);
    assert.equal(row.maxTriangles, 80);
    assert.equal(row.latePrograms, 1);
  }
  assert.ok(!JSON.stringify(report).includes('private'));
  p.clean();
  for (const failure of ['cancelled', 'context-lost', 'hidden', 'load-timeout', 'frame-timeout', 'paused', 'runtime-error']) {
    const q = page(), controller = new AbortController();
    if (failure === 'load-timeout') q.window.READY = 0;
    const pending = q.run({ signal: controller.signal });
    if (failure === 'cancelled') controller.abort();
    if (failure === 'context-lost') q.canvas.dispatchEvent(new Event('webglcontextlost'));
    if (failure === 'hidden') { q.document.hidden = true; q.document.dispatchEvent(new Event('visibilitychange')); }
    if (failure.endsWith('timeout')) q.timers.values().next().value();
    if (failure === 'runtime-error') q.window.dispatchEvent(new Event('error'));
    if (failure === 'paused') { q.S.app.autoRender = false; q.frame(16); }
    assert.equal((await pending).failure, failure);
    q.clean();
  }
  console.log('ok   diagnostics timing, render counts, privacy, cancellation and cleanup');
})();
