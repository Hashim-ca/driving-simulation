// Lab: what a picture costs on this very phone, part by part. Reached from the gauge (five taps on the street name, then the button); nobody else ever runs it.
//
//   await Lab.run(S, say)   S: window.SOMA; say(html): shows where it stands. Gives the table as html. The drive stands still meanwhile, some fifteen seconds
//
// A browser on a phone tells nothing about its graphics chip. But reading one point of a picture back makes the page wait until the chip is done: so the same picture is drawn a few times with
// something left out, and what is missing from the time is what that thing cost. First the beat of the screen with nothing drawn at all: it shows whether the phone itself holds pages at 30.
const Lab = {}; if (typeof window !== 'undefined') window.Lab = Lab;
{
  const WARM = 2, TIMES = 7, middle = a => a.sort((p, q) => p - q)[a.length >> 1];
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
    const app = S.app, dev = app.graphicsDevice, gl = dev.gl, cam = S.cam.camera, sun = app.root.findComponents('light').find(l => l.type === 'directional'), dot = new Uint8Array(4), was = { auto: app.autoRender, ratio: dev.maxPixelRatio, mode: sun.light.shadowUpdateMode, own: OwnShade.draw, mirror: Look.mirror, speed: app.timeScale };
    const rows = [], put = (name, ms, more = '') => { rows.push([name, ms, more]); say(table()); }, table = () => `<i>measuring, please do not touch</i>` + rows.map(([n, ms, more]) => `<b>${ms.toFixed(1)}${more}</b><span>${n}</span>`).join('');
    const things = new Map(); for (const l of app.scene.layers.layerList) for (const m of [...l.meshInstances, ...l.shadowCasters]) if (!things.has(m)) things.set(m, kind(m, l.name));
    let out = null; const hidden = [], hide = () => { if (out) for (const [m, k] of things) if (m.visible && out(k)) { m.visible = false; hidden.push(m); } };
    app.autoRender = false; app.timeScale = 0; S.pace.pause(90); Look.mirror = () => { };
    const draw = () => { app.fire('framerender'); hide(); app.render(); for (const m of hidden) m.visible = true; hidden.length = 0; };
    let own = null; const wait = () => { const had = dev.activeFramebuffer; dev.setFramebuffer(own ? own.impl._glResolveFrameBuffer || own.impl._glFrameBuffer : null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, dot); dev.setFramebuffer(had); };
    let script = 0; const time = async () => { // milliseconds from the first command until the chip is through
      for (let i = 0; i < WARM; i++) draw(); wait(); const a = [], b = []; for (let i = 0; i < TIMES; i++) { const t = performance.now(); draw(); b.push(performance.now() - t); wait(); a.push(performance.now() - t); if (i === 3) await next(); } script = middle(b); return middle(a);
    };
    const at = async r => { dev.maxPixelRatio = r; app.resizeCanvas(); await next(); };
    try {
      { const T = []; let last = 0; for (let i = 0; i < 50; i++) { const t = await next(); if (last) T.push(t - last); last = t; } put('beat of the screen, nothing drawn', middle(T)); }
      const full = Math.min(3, devicePixelRatio || 1), R = Math.min(2, full);
      for (const r of [.1, 1, 2, 3]) if (r <= full) { await at(r); put(r < 1 ? 'the picture with hardly any points' : `the picture, ${r} points to one`, await time()); }
      await at(R); const all = await time(); put('same again, now without', all, `, script ${script.toFixed(1)}`);
      const less = async (name, set, back) => { set(); const t = await time(); back(); put(name, all - t); };
      await less('the sun\'s shadow map', () => { sun.light.shadowUpdateMode = pc.SHADOWUPDATE_NONE; }, () => { sun.light.shadowUpdateMode = was.mode; });
      await less('the car\'s own shadow', () => { OwnShade.draw = () => { }; }, () => { OwnShade.draw = was.own; });
      for (const k of ['ground', 'houses', 'trees', 'vehicles', 'people', 'street things', 'sky']) await less(k, () => { out = q => q === k; }, () => { out = null; });
      out = () => true; put('nothing left but the empty picture', await time()); out = null;
      // the same picture into a store of its own, with four samples a point and with one
      for (const n of [4, 1]) { const rt = new pc.RenderTarget({ name: 'lab', samples: n, depth: true, colorBuffer: new pc.Texture(dev, { name: 'lab', width: dev.width, height: dev.height, format: pc.PIXELFORMAT_RGBA8, mipmaps: false }) }); cam.renderTarget = own = rt; put(`own store, ${n} sample${n > 1 ? 's' : ''} a point`, await time()); cam.renderTarget = own = null; rt.colorBuffer.destroy(); rt.destroy(); }
      { const e = S.cam.getPosition(), a = []; for (let i = 0; i < 9; i++) { wait(); const t = performance.now(); was.mirror(e.x, e.y, e.z); wait(); a.push(performance.now() - t); } put('the street mirror, a side or two', middle(a)); }
      { const T = []; let last = 0; await at(1.5); for (let i = 0; i < 60; i++) { const t = await next(); if (last) T.push(t - last); last = t; draw(); } put('beat of the screen at 1.5', middle(T)); }
      { document.body.classList.add('bare'); const T = []; let last = 0; for (let i = 0; i < 60; i++) { const t = await next(); if (last) T.push(t - last); last = t; draw(); } document.body.classList.remove('bare'); put('the same with no buttons over it', middle(T)); }
      rows.push(['draws, thousand triangles', dev._drawCallsPerFrame || 0, `, ${Math.round([...things.keys()].reduce((n, m) => n + (m.visible ? (m.mesh.primitive[0].count / 3) * (m.instancingCount || 1) : 0), 0) / 1000)}`]);
      say(table().replace(/<i>.*?<\/i>/, `<i>done, take a picture of this<br>${gl.getParameter(gl.SAMPLES)} samples, ${dev.width} x ${dev.height}, ${devicePixelRatio}</i>`));
    } finally { out = own = null; cam.renderTarget = null; sun.light.shadowUpdateMode = was.mode; OwnShade.draw = was.own; dev.maxPixelRatio = was.ratio; app.resizeCanvas(); app.autoRender = was.auto; app.timeScale = was.speed; Look.mirror = was.mirror; S.pace.pause(2); }
  };
}
