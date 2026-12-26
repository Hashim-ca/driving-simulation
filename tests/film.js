// In the page, after doctor/page.js: slow drives for tests/film.py, and what stands before the eye at each pixel.
() => {
  const game = SOMA, app = game.app, device = app.graphicsDevice, gl = device.gl, { sin, cos, hypot, min } = Math;
  const lanes = Sim.lanes.filter(l => !l.rail && l.len > 90), o = [0, 0, 0], others = game.car.w.others, steps = Sim.step;

  // The lane that passes nearest to a point; the drive starts there
  window.LANE = (x, z) => {
    let best = null;
    for (const l of lanes) {
      for (let s = 8; s < l.len - 30; s += 4) {
        l.at(s, o);
        const d = hypot(o[0] - x, o[1] - z);
        if (!best || d < best.d) best = { d, l, s };
      }
    }
    return best;
  };
  // Along that lane, `more` metres on. FILMED(step, dt) moves by one picture and gives it back
  window.FILM = (x, z, more, view) => {
    const { l, s } = LANE(x, z), car = game.car;
    let way = min(s + more, l.len - 12);
    const put = speed => {
      l.at(way, o);
      car.reset(o[0], o[1], o[2]);
      car.v[0] = -sin(o[2]) * speed;
      car.v[2] = -cos(o[2]) * speed;
      for (const w of car.wheels) w.spin = speed / w.r;
    };
    SEED();
    Sim.step = steps;
    game.shot = null;
    game.mode = view;
    game.input.gas = game.input.steer = game.input.brake = 0;
    car.w.others = () => { };
    l.at(way, o);
    game.tp(o[0], o[1], o[2]);
    window.FILMED = (step, dt) => {
      way = min(l.len - 2, way + step);
      put(step / dt);
      GO(1, dt);
      return [PICTURE(.97), o[0], o[1]];
    };
    for (let i = 0; i < 70; i++) { way += .04 / 70; put(2.4); GO(1); }
    if (!window.TRAFFIC) Sim.step = () => { }; // other cars stand still: one that drives past close by would hide all the rest
  };
  // The same for a camera of one's own: from a place towards a target, in the form of spots.json
  window.CREEPING = (x, y, z, a, b, c, fov) => {
    const player = app.root.findByName('player');
    let way = 0;
    SEED();
    game.shot = null;
    game.tp(x, z, Math.atan2(x - a, z - c));
    const from = [x, City.ground(x, z) + y, z], to = [a, City.ground(a, c) + b, c], far = hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
    const at = d => from.map((v, i) => v + (to[i] - v) * d / far);
    game.shot = cam => {
      cam.setPosition(...at(way));
      cam.lookAt(...at(way + 10));
      cam.camera.fov = fov;
      if (player) player.enabled = false;
    };
    GO(40);
    window.FILMED = (step, dt) => { way += step; GO(1, dt); return [PICTURE(.97), ...at(way).filter((_, i) => i !== 1)]; };
  };
  window.PARKED = () => { Sim.step = steps; game.car.w.others = others; game.shot = null; const player = app.root.findByName('player'); if (player) player.enabled = true; };

  // Who is in front at a few points of the picture: every drawn thing has a number; for each of its bits one picture without the things that have it and one without the others
  let bytes = null, W = 0, H = 0;
  const shot = () => {
    app.render();
    gl.bindFramebuffer(0x8D40, null);
    device.activeFramebuffer = null;
    W = device.width;
    H = device.height;
    if (!bytes || bytes.length !== W * H * 4) bytes = new Uint8Array(W * H * 4);
    gl.readPixels(0, 0, W, H, 0x1908, 0x1401, bytes);
  };
  const surface = material => {
    if (!material) return '?';
    const own = Object.keys(City.mats).find(k => City.mats[k] === material); // the city's materials are known by their keys
    return own || (material.name !== 'Untitled' && material.name) || '?';
  };
  const named = m => {
    const path = [];
    for (let e = m.node; e && path.length < 2; e = e.parent) if (e.name && !/^(Untitled|root)/i.test(e.name)) path.push(e.name);
    return `${surface(m.material)} @ ${path.join(' < ')}`;
  };
  window.WHO = points => { // points: shares of the width and height from the top left; 5 x 5 pixels around each are asked
    const list = new Set();
    for (const l of app.scene.layers.layerList) for (const m of l.meshInstances) if (m.visible) list.add(m);
    const things = [...list], names = [...new Set(things.map(named))], code = things.map(m => names.indexOf(named(m)));
    GO(1, 1e-6);
    const suns = app.root.findComponents('light').filter(l => l.castShadows), before = suns.map(l => l.shadowUpdateMode);
    app.render();
    for (const l of suns) l.shadowUpdateMode = 0; // what is hidden here still throws its shadow
    const read = () => {
      shot();
      return points.flatMap(([x, y]) => {
        const out = [], cx = Math.round(x * W), cy = Math.round((1 - y) * H);
        for (let j = -2; j < 3; j++) for (let i = -2; i < 3; i++) { const k = (Math.max(0, min(H - 1, cy + j)) * W + Math.max(0, min(W - 1, cx + i))) * 4; out.push([bytes[k], bytes[k + 1], bytes[k + 2]]); }
        return out;
      });
    };
    const whole = read(), id = whole.map(() => 0), sure = whole.map(() => true), differs = (p, q) => Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2]) > 4;
    for (let bit = 0; 1 << bit < names.length + 1; bit++) {
      const without = side => {
        things.forEach((m, i) => { m.shownBefore = m.visible; if ((code[i] >> bit & 1) === side) m.visible = false; });
        const got = read();
        things.forEach(m => { m.visible = m.shownBefore; });
        return got;
      };
      const ones = without(1), zeros = without(0);
      whole.forEach((p, i) => {
        const a = differs(p, ones[i]), b = differs(p, zeros[i]);
        if (a === b) sure[i] = false;
        else if (a) id[i] |= 1 << bit;
      });
    }
    suns.forEach((l, i) => { l.shadowUpdateMode = before[i]; });
    return points.map((_, p) => {
      const votes = {};
      for (let k = p * 25; k < p * 25 + 25; k++) if (sure[k] && names[id[k]]) votes[names[id[k]]] = (votes[names[id[k]]] || 0) + 1;
      return Object.entries(votes).sort((a, b) => b[1] - a[1]).slice(0, 2).map(v => v[0]).join(' / ') || 'not known';
    });
  };
}
