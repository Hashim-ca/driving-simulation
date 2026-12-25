// Runs in the page once the game stands: stops its clock and gives the doctor hands. Time passes only through GO.
async () => {
  const game = SOMA, app = game.app, device = app.graphicsDevice, gl = device.gl, { sin, cos, hypot, abs } = Math;
  app.off('update', game.frame);
  app.timeScale = 0;
  app.autoRender = false;
  device.maxPixelRatio = 1;
  app.resizeCanvas();
  game.start();
  game.input.read = () => { };
  if (!Cabin.ready) await Cabin.load();
  const style = document.createElement('style');
  style.textContent = 'body>*:not(canvas){opacity:0!important}canvas{opacity:1!important}';
  document.head.append(style);

  window.GO = (n, dt = 1 / 60) => { for (let i = 0; i < n; i++) { app.update(dt); game.frame(dt); app.fire('framerender'); } };
  // reading one pixel back makes the chip finish, so its processor time belongs to these pictures
  const pixel = new Uint8Array(4), FRAMEBUFFER = 0x8D40, RGBA = 0x1908, UNSIGNED_BYTE = 0x1401;
  window.DRAW = (n = 1) => {
    for (let i = 0; i < n; i++) {
      app.render();
      gl.bindFramebuffer(FRAMEBUFFER, null);
      device.activeFramebuffer = null;
      gl.readPixels(0, 0, 1, 1, RGBA, UNSIGNED_BYTE, pixel);
    }
  };
  window.PICTURE = (quality = .95) => { app.render(); return document.getElementById('c').toDataURL('image/jpeg', quality).split(',')[1]; };
  window.SHARP = ratio => { device.maxPixelRatio = ratio; app.resizeCanvas(); };

  // the same places in every build: points on the lanes, well apart
  const o = [0, 0, 0], lanes = Sim.lanes.filter(l => !l.rail), inside = () => o[0] > -260 && o[0] < 870 && abs(o[1]) < 240, places = [];
  for (const l of lanes) {
    if (l.len < 70) continue;
    for (const f of [.1, .22, .35, .5, .65, .78, .9]) {
      l.at(l.len * f, o);
      if (inside() && places.every(q => hypot(q[0] - o[0], q[1] - o[1]) > 78)) places.push([o[0], o[1], o[2]]);
    }
  }
  window.PLACES = places.slice(0, 20);
  window.AT = (i, view, frames = 24) => {
    const p = PLACES[i], input = game.input;
    SEED();
    game.mode = view;
    game.shot = null;
    game.tp(p[0], p[1], p[2]);
    input.gas = input.steer = 0;
    input.brake = 1;
    GO(frames);
  };
  // a camera at the driver's height that creeps forward by a hair while the world stands still: what blinks now is a fault of drawing
  window.CREEP = (i, side) => {
    const p = PLACES[i], yaw = p[2] + side, fx = -sin(yaw), fz = -cos(yaw), y = City.ground(p[0], p[1]) + 1.5;
    let way = 0;
    game.shot = cam => {
      cam.setPosition(p[0] + fx * way, y, p[1] + fz * way);
      cam.lookAt(p[0] + fx * (way + 10), y - .55, p[1] + fz * (way + 10));
      cam.camera.fov = 62;
    };
    GO(4);
    window.HAIR = step => { way += step; GO(1, 1e-6); return PICTURE(.97); };
  };
  // along a street at a steady speed, with nothing in the way
  const others = game.car.w.others, streets = [];
  for (const l of lanes) {
    if (l.len < 110) continue;
    l.at(l.len / 2, o);
    if (inside() && streets.every(s => hypot(s.x - o[0], s.z - o[1]) > 120)) streets.push({ l, x: o[0], z: o[1] });
  }
  window.STREETS = streets.length;
  window.STREET = (i, view, speed = 12) => {
    const l = streets[i].l, car = game.car;
    let way = 8;
    SEED();
    game.mode = view;
    game.shot = null;
    car.w.others = () => { };
    l.at(way, o);
    game.tp(o[0], o[1], o[2]);
    window.ALONG = (n, dt) => {
      for (let k = 0; k < n; k++) {
        way = Math.min(l.len - 1, way + speed * dt);
        l.at(way, o);
        car.reset(o[0], o[1], o[2]);
        car.v[0] = -sin(o[2]) * speed;
        car.v[2] = -cos(o[2]) * speed;
        for (const w of car.wheels) w.spin = speed / w.r;
        GO(1, dt);
      }
      return [o[0], o[1], o[2]].map(v => +v.toFixed(2));
    };
    window.PARK = () => { car.w.others = others; };
    ALONG(20, 1 / 30);
  };
  // script time and rubbish of a frame, without drawing
  window.TIMES = n => {
    const ms = [];
    let rubbish = 0, heap = performance.memory ? performance.memory.usedJSHeapSize : 0;
    for (let k = 0; k < n; k++) {
      const t = performance.now();
      GO(1);
      ms.push(performance.now() - t);
      if (performance.memory) { const now = performance.memory.usedJSHeapSize; rubbish += Math.max(0, now - heap); heap = now; }
    }
    return { ms, rubbish: rubbish / n };
  };
}
