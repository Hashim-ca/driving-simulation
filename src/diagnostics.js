// One drive per disposable diagnostics page. The caller owns navigation and progress UI.
window.DriveDiagnostics = (() => {
  const route = [
    ['street', 'Driving down 2nd Street', 279, 70, 0],
    ['park', 'Passing South Park', 150, -141, -Math.PI / 2],
    ['water', 'Looking across the waterfront', 668, 52, -.85],
    ['seat', 'Driving from the seat', 279, 70, 0]
  ];
  const round = n => Math.round(n * 10) / 10;
  function distribution(values) {
    values.sort();
    const at = p => round(values[Math.ceil(p * values.length) - 1]);
    return { p50: at(.5), p95: at(.95), p99: at(.99), max: at(1) };
  }

  function loading() {
    const marks = {}, log = window.STAGE?.log || [];
    for (const name of ['starting graphics', 'downloading', 'building the city', 'sky and water', 'people and cars', 'warming up', 'first picture']) {
      const step = log.find(q => q[0] === name);
      if (step) marks[name] = round(step[1]);
    }
    const resources = performance.getEntriesByType('resource'), b = window.Builder;
    return { marksMs: marks, resources: resources.length, transferBytes: resources.reduce((n, r) => n + (r.transferSize || 0), 0) || null,
      city: !b ? null : b.why ? 'page' : b.kept ? 'kept' : b.from === 'crate' ? 'packed' : b.two ? 'two workers' : 'one worker' };
  }

  function memory(dev) {
    const v = dev._vram;
    return { heapBytes: performance.memory?.usedJSHeapSize ?? null, graphicsBytes: v ? v.tex + v.vb + v.ib + v.ub + v.sb : null };
  }
  function quality(S) {
    const d = S.app.graphicsDevice, p = S.pace;
    return { width: d.width, height: d.height, samples: d.samples, ratio: p.ratio, work: p.work, reach: round(S.reach),
      rung: p.rung(), targetHz: p.beat(), fenceMs: p.spent() ? round(p.spent()) : null };
  }

  let used = false;
  function run({ onProgress, signal } = {}) {
    const report = { version: 1, status: 'failed', failure: null, load: null, scenes: [] };
    const q = new URLSearchParams(location.search);
    if (used || q.get('diagnostics') !== '1' || q.has('test')) return Promise.resolve({ ...report, failure: 'invalid-session' });
    used = true;
    return new Promise(resolve => {
      const canvas = document.getElementById('c'), gaps = new Float32Array(1200), work = new Float32Array(gaps.length);
      let S, app, dev, draw, raf, timeout, done = false, index = -1, warm, last, began, n, elapsed, draws, triangles;
      let scene, made, over50, over100, over250, maxDraws, maxTriangles, maxSpeed, changes, rung;

      function finish(failure) {
        if (done) return;
        done = true;
        clearTimeout(timeout);
        cancelAnimationFrame(raf);
        document.removeEventListener('visibilitychange', visibility);
        window.removeEventListener('pagehide', hidden);
        window.removeEventListener('error', error);
        window.removeEventListener('unhandledrejection', error);
        canvas.removeEventListener('webglcontextlost', lost);
        signal?.removeEventListener('abort', abort);
        if (app) {
          app.off('frameupdate', begin);
          app.off('frameend', end);
          dev.draw = draw;
          S.input.tg = S.input.tb = 0;
          report.memory = memory(dev);
          report.latePrograms = Shaders.made - made;
        }
        report.load ||= loading();
        report.status = !failure ? 'complete' : failure === 'cancelled' ? 'aborted' : 'failed';
        report.failure = failure;
        resolve(report);
      }
      const abort = () => finish('cancelled'), hidden = () => finish('hidden'), lost = () => finish('context-lost');
      const error = () => finish('runtime-error');
      const visibility = () => { if (document.hidden) hidden(); };
      function progress(message) {
        try { onProgress?.(message); } catch { finish('progress-error'); }
      }

      // PlayCanvas 2.24.2 submits a whole list at once with WEBGL_multi_draw, otherwise one call per entry.
      function count(primitive, buffer, instances, commands, first, final, offset) {
        draw.call(this, primitive, buffer, instances, commands, first, final, offset);
        if (!this.shaderValid) return;
        draws += commands && !this.extMultiDraw ? commands.count : 1;
        if (primitive.type !== 4) return;
        if (!commands) triangles += primitive.count / 3 * (instances || 1);
        else {
          const impl = commands.impl;
          for (let i = 0; i < commands.count; i++) triangles += impl.glCounts[i] / 3 * (instances ? impl.glInstanceCounts[i] : 1);
        }
      }

      function next() {
        if (++index === route.length) return finish(null);
        const [name, message, x, z, yaw] = route[index];
        if (name === 'seat' && !window.Cabin?.ready) {
          report.scenes.push({ name, skipped: 'cabin-unavailable' });
          return finish(null);
        }
        progress(message);
        if (done) return;
        S.input.tg = 0;
        S.input.tb = 0;
        S.mode = name === 'seat' ? 2 : 0;
        S.tp(x, z, yaw);
        warm = performance.now() + 1200;
        scene = null;
        clearTimeout(timeout);
        timeout = setTimeout(() => finish('frame-timeout'), 20000);
      }

      function begin() {
        began = performance.now();
        draws = triangles = 0;
      }
      function end() {
        const now = performance.now();
        if (!app.autoRender) return finish('paused');
        if (now < warm) return;
        if (!scene) {
          scene = { name: route[index][0], start: quality(S), programs: Shaders.made };
          rung = scene.start.rung;
          n = elapsed = over50 = over100 = over250 = maxDraws = maxTriangles = maxSpeed = changes = 0;
          last = now;
          S.input.tb = 0;
          if (scene.name !== 'water') S.input.tg = .55;
          return;
        }
        const gap = now - last;
        last = now;
        elapsed += gap;
        gaps[n] = gap;
        work[n++] = now - began;
        if (gap >= 50) over50++;
        if (gap >= 100) over100++;
        if (gap >= 250) over250++;
        maxDraws = Math.max(maxDraws, draws);
        maxTriangles = Math.max(maxTriangles, triangles);
        maxSpeed = Math.max(maxSpeed, S.P.speed);
        if (S.P.speed >= 9) S.input.tg = 0;
        if (rung !== S.pace.rung()) { changes++; rung = S.pace.rung(); }
        if (elapsed < 5000 && n < gaps.length) return;
        if (!maxDraws) return finish('no-draws');
        report.scenes.push({ name: scene.name, frames: n, durationMs: round(elapsed), fps: round(1000 * n / elapsed),
          gapMs: distribution(gaps.subarray(0, n)), workMs: distribution(work.subarray(0, n)), over50, over100, over250,
          maxDraws, maxTriangles: Math.round(maxTriangles), maxSpeedMps: round(maxSpeed), start: scene.start, end: quality(S),
          changes, latePrograms: Shaders.made - scene.programs, memory: memory(dev) });
        next();
      }

      function ready() {
        if (!window.READY || !window.SOMA || !document.body.classList.contains('drive')) { raf = requestAnimationFrame(ready); return; }
        S = window.SOMA;
        app = S.app;
        dev = app.graphicsDevice;
        draw = dev.draw;
        made = Shaders.made;
        report.load = { ...loading(), driveMs: round(performance.now()), made, taken: Shaders.taken, memory: memory(dev) };
        dev.draw = count;
        app.on('frameupdate', begin);
        app.on('frameend', end);
        next();
      }
      if (signal?.aborted) return abort();
      if (document.hidden) return hidden();
      signal?.addEventListener('abort', abort);
      document.addEventListener('visibilitychange', visibility);
      window.addEventListener('pagehide', hidden);
      window.addEventListener('error', error);
      window.addEventListener('unhandledrejection', error);
      canvas.addEventListener('webglcontextlost', lost);
      timeout = setTimeout(() => finish('load-timeout'), 120000);
      progress('Loading the drive');
      if (!done) ready();
    });
  }
  return { run };
})();
