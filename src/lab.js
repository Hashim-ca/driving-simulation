// Lab: what a picture costs on this very phone, part by part. Reached from the gauge (five taps on the street name, then the button); nobody else ever runs it.
//
//   await Lab.run(S, say)   S: window.SOMA; say(html): shows where it stands, the table as html. Nobody can steer meanwhile, half a minute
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
    for (let e = m.node; e; e = e.parent) if (e.name === 'cabin') return 'cabin';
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
    const size = async (r, n) => { S.pace.ratio = dev.maxPixelRatio = r; if (dev.samples !== n) { dev.samples = n; dev._defaultFramebufferChanged = true; } app.resizeCanvas(); await next(); draw(); wait(); };
    // the running game: its script, its lists and small pictures sent to the chip, and the picture itself
    const live = () => { S.frame(1 / 60); draw(); }, run = () => { const t = performance.now(); for (let i = 0; i < 4; i++) live(); wait(); return (performance.now() - t) / 4; };
    const both = async (name, set, back) => { const a = [], b = []; for (let i = 0; i < 6; i++) { a.push(run()); set(); b.push(run()); back(); if (i % 2) await next(); } const m = middle(a); put(name, (m - middle(b)) / m * 100, ' %'); };
    const swap = (o, k, f = () => { }) => { const had = o[k]; return [() => { o[k] = f; }, () => { o[k] = had; }]; };
    const beat = async n => { const T = [], C = []; let last = 0; for (let i = 0; i < n; i++) { const t = await next(); if (last && i > 9) T.push(t - last); last = t; const u = performance.now(); live(); if (i > 9 && i % 6 === 0) { wait(); C.push(performance.now() - u); } } return [middle(T), middle(C)]; };
    try {
      { const T = []; let last = 0; for (let i = 0; i < 40; i++) { const t = await next(); if (last) T.push(t - last); last = t; } put('beat of the screen, nothing drawn', middle(T)); }
      const R = Math.min(2, devicePixelRatio || 1), N = was.samples, seat = m => { S.mode = m; for (let i = 0; i < 30; i++) S.frame(1 / 30); };
      for (const m of window.Cabin && Cabin.ready ? [0, 2] : [0]) {
        seat(m); await size(R, N); four(); run(); rows.push([m ? 'FROM THE SEAT' : 'FROM BEHIND', NaN, '']);
        const still = middle([four(), four(), four(), four(), four()]), goes = middle([run(), run(), run(), run(), run()]); put('ms, only drawn', still); put('ms, the game goes on', goes);
        { const t = performance.now(); for (let i = 0; i < 8; i++) S.frame(1 / 60); put('ms of it, script', (performance.now() - t) / 8); wait(); }
        Look.mirror = was.mirror; const [a, c] = await beat(70); Look.mirror = () => { }; put('ms a picture at the beat of the screen', a); put('ms of it until the chip is through', c);
        Look.mirror = was.mirror; rows.push(['left out, saves:', NaN, '']);
        await both('street mirror', ...swap(Look, 'mirror')); await both('lists of cars, people, trees', ...swap(pc.VertexBuffer.prototype, 'unlock', (send => function (...a) { if (!this.impl.initialized) send.apply(this, a); })(pc.VertexBuffer.prototype.unlock))); await both('small pictures (screens, bones)', ...swap(pc.Texture.prototype, 'upload'));
        await both('sun\'s shadow map', () => { sun.light.shadowUpdateMode = pc.SHADOWUPDATE_NONE; }, () => { sun.light.shadowUpdateMode = was.mode; });
        if (m) { await both('inside mirror', ...swap(Look, 'behind')); await both('cabin', () => { out = q => q === 'cabin'; }, () => { out = null; }); }
        await both('one sample', () => { dev.samples = 1; dev._defaultFramebufferChanged = true; }, () => { dev.samples = N; dev._defaultFramebufferChanged = true; });
        Look.mirror = () => { };
      }
      put('ms, only drawn, at the end', middle([four(), four(), four()]));
      say(table().replace(/<i>.*?<\/i>/, `<i>done, take a picture of this<br>${dev.width} x ${dev.height}, ${was.draws || 0} draws</i>`));
    } finally { out = null; if (dev.samples !== was.samples) { dev.samples = was.samples; dev._defaultFramebufferChanged = true; } sun.light.shadowUpdateMode = was.mode; OwnShade.draw = was.own; S.pace.ratio = dev.maxPixelRatio = was.ratio; app.resizeCanvas(); app.autoRender = was.auto; app.timeScale = was.speed; Look.mirror = was.mirror; S.pace.frame = was.pace; S.pace.pause(2); }
  };
}
