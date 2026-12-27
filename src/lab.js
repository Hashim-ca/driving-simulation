// Lab: what a picture costs on this very phone, part by part. Reached from the gauge (five taps on the street name, then the button); nobody else ever runs it.
//
//   await Lab.run(S, say)   S: window.SOMA; say(html): shows where it stands. Gives the table as html. The drive stands still meanwhile, half a minute
//
// A browser on a phone tells nothing about its graphics chip. But reading one point of a picture back makes the page wait until the chip is done: so the same picture is drawn a few times with
// something left out, and what is missing from the time is what that thing cost. First the beat of the screen with nothing drawn at all: it shows whether the phone itself holds pages at 30.
const Lab = {}; if (typeof window !== 'undefined') window.Lab = Lab;
{
  const middle = a => a.sort((p, q) => p - q)[a.length >> 1];
  const next = () => new Promise(r => requestAnimationFrame(r));
  // what a thing drawn belongs to, by the name of its material and of its node
  const kind = (m, layer) => {
    const a = m.material && m.material.name || '', n = m.node && m.node.name || '';
    if (/sky/i.test(layer)) return 'sky';
    if (/^(person|hair|swag|laptop)/.test(a)) return 'people';
    if (n === 'ground' || a === 'marks' || a === 'rails' || n === 'water' || n === 'shore') return 'ground';
    if (n === 'yes' || n === 'fine' || a === 'bars' || n === 'w' || n === 'fold') return 'houses';
    if (/^(foliage|trees|bark)/.test(a) || /^(plants|leaf|slim)/.test(n)) return 'trees';
    if (/\.(hi|mid|lo|far)$/.test(n) || /^(body|shell|glass|inside|\d[xz])/.test(n)) return 'vehicles';
    return 'street things';
  };

  Lab.run = async (S, say) => {
    const app = S.app, dev = app.graphicsDevice, gl = dev.gl, sun = app.root.findComponents('light').find(l => l.type === 'directional'), dot = new Uint8Array(4), was = { auto: app.autoRender, ratio: S.pace.ratio, mode: sun.light.shadowUpdateMode, own: OwnShade.draw, mirror: Look.mirror, speed: app.timeScale, samples: dev.samples, pace: S.pace.frame, draws: dev._drawCallsPerFrame };
    const rows = [], put = (name, ms, more = '') => { rows.push([name, ms, more]); say(table()); }, table = () => `<i>measuring, please do not touch</i>` + rows.map(([n, ms, more]) => ms === ms ? `<b>${ms.toFixed(more === ' %' ? 0 : 1)}${more}</b><span>${n}</span>` : `<i>${n}</i>`).join('');
    const things = new Map(); for (const l of app.scene.layers.layerList) for (const m of [...l.meshInstances, ...l.shadowCasters]) if (!things.has(m)) things.set(m, kind(m, l.name));
    let out = null; const hidden = [], hide = () => { if (out) for (const [m, k] of things) if (m.visible && out(k)) { m.visible = false; hidden.push(m); } };
    app.autoRender = false; app.timeScale = 0; S.pace.frame = () => { }; Look.mirror = () => { };
    const draw = () => { app.fire('framerender'); hide(); app.render(); for (const m of hidden) m.visible = true; hidden.length = 0; };
    const wait = () => { const had = dev.activeFramebuffer; dev.setFramebuffer(null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, dot); dev.setFramebuffer(had); };
    // The chip runs faster and slower as it warms and cools, by half and more within seconds. So nothing is timed alone: the whole picture and the one without something take turns, four pictures at a time,
    // since the clock of Safari counts whole milliseconds only
    const four = () => { const t = performance.now(); for (let i = 0; i < 4; i++) draw(); wait(); return (performance.now() - t) / 4; };
    const pair = async (set, back, n = 6) => { const a = [], b = []; for (let i = 0; i < n; i++) { a.push(four()); set(); b.push(four()); back(); if (i % 2) await next(); } return [middle(a), middle(b)]; };
    const less = async (name, set, back) => { const [all, rest] = await pair(set, back); put(name, (all - rest) / all * 100, ' %'); };
    const size = async (r, n) => { S.pace.ratio = dev.maxPixelRatio = r; if (dev.samples !== n) { dev.samples = n; dev._defaultFramebufferChanged = true; } app.resizeCanvas(); await next(); draw(); wait(); };
    try {
      { const T = []; let last = 0; for (let i = 0; i < 40; i++) { const t = await next(); if (last) T.push(t - last); last = t; } put('beat of the screen, nothing drawn', middle(T)); }
      const full = Math.min(3, devicePixelRatio || 1), R = Math.min(2, full), N = was.samples; await size(R, N); four(); four();
      const first = middle([four(), four(), four()]); put(`the whole picture at ${R}, ${N} samples`, first); { const t = performance.now(); for (let i = 0; i < 4; i++) draw(); put('  of it the script', (performance.now() - t) / 4); wait(); }
      for (const [r, n] of [[.1, 4], [1, 4], [1.5, 4], [2, 2], [2, 1], [2.5, 4], [2.5, 2], [2.5, 1], [3, 4], [3, 2], [3, 1]]) { // against the same reference before and after
        if (r > full) continue; await size(R, N); const a = middle([four(), four(), four()]); await size(r, Math.min(n, N)); const b = middle([four(), four(), four()]); await size(R, N); const c = middle([four(), four(), four()]); put(`${r < 1 ? 'hardly any points' : 'at ' + r}, ${n} sample${n > 1 ? 's' : ''}`, b / ((a + c) / 2) * 100, ' %');
      }
      await size(R, N); rows.push(['what goes when this is left out:', NaN, '']);
      await less('the sun\'s shadow map', () => { sun.light.shadowUpdateMode = pc.SHADOWUPDATE_NONE; }, () => { sun.light.shadowUpdateMode = was.mode; });
      await less('the car\'s own shadow', () => { OwnShade.draw = () => { }; }, () => { OwnShade.draw = was.own; });
      for (const k of ['ground', 'houses', 'trees', 'vehicles', 'people', 'street things', 'sky']) await less(k, () => { out = q => q === k; }, () => { out = null; });
      await less('everything', () => { out = () => true; }, () => { out = null; });
      put('the whole picture again, at the end', middle([four(), four(), four()]));
      rows.push(['draws, thousand triangles', was.draws || 0, `, ${Math.round([...things.keys()].reduce((n, m) => n + (m.visible ? (m.mesh.primitive[0].count / 3) * (m.instancingCount || 1) : 0), 0) / 1000)}`]);
      say(table().replace(/<i>.*?<\/i>/, `<i>done, take a picture of this<br>${dev.samples} samples of ${dev.maxSamples}, ${dev.width} x ${dev.height}, ${devicePixelRatio}</i>`));
    } finally { out = null; if (dev.samples !== was.samples) { dev.samples = was.samples; dev._defaultFramebufferChanged = true; } sun.light.shadowUpdateMode = was.mode; OwnShade.draw = was.own; S.pace.ratio = dev.maxPixelRatio = was.ratio; app.resizeCanvas(); app.autoRender = was.auto; app.timeScale = was.speed; Look.mirror = was.mirror; S.pace.frame = was.pace; S.pace.pause(2); }
  };
}
