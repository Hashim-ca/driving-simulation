// Street life: what stands on the pavements because people use them, and the places where people are doing something together.
//
// Life.build(d, kit, T) is called by posters.js, which shares its tools (T). Things go into the city's own plain buffers, so they cost no draw of their own, apart
// from one for the soft shade under them. It also fills Life.scenes, places with parts for people: { x, z, need, first, parts: [{ x, z, yaw, clip, who }] }, and
// Life.lines, people who wait at a counter: { path from the counter outwards, gap from the first to the second, pick: where to wait for the order, out: the way
// out, from(x, z): who may join from where they are, door: where others come out to join, room(x, z): where the walls do not count }. sim.js casts both from the pedestrians who are free and out of sight. The clips are made by models/pseat.py,
// whose measures are repeated here: a seat is .46 high and .40 behind the person's origin, a wall to lean on .27 behind it, a table top .74 high.
//
// What is known about these blocks, with sources, and what is only plausible: data/out_culture.md.
const Life = { scenes: [], lines: [] }; window.Life = Life;
{
  const { sin, cos, hypot, min, max, PI } = Math; let seed = 41; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const SHADE = []; // soft shade on the ground: [x, z, direction, half width, half depth]
  // a local frame on the ground: a to the right, u up, o the way it faces (fx, fz)
  const frame = (x, z, fx, fz) => { const y = City.ground(x, z), F = (a, u, o) => [x + a * fz + o * fx, y + u, z - a * fx + o * fz]; F.x = x; F.z = z; F.y = y; F.fx = fx; F.fz = fz; F.yaw = Math.atan2(fx, fz); return F; };
  // somebody at (a, o) who looks towards (da, dout); on a seat whose middle is (a, o)
  const part = (F, a, o, da, dout, clip, who) => { const p = F(a, 0, o), l = hypot(da, dout), X = (da * F.fz + dout * F.fx) / l, Z = (-da * F.fx + dout * F.fz) / l; return { x: p[0], z: p[2], yaw: Math.atan2(-X, -Z), clip, who }; };
  const seat = (F, a, o, da, dout, clip, who) => { const l = hypot(da, dout); return part(F, a + da / l * .40, o + dout / l * .40, da, dout, clip, who); };
  const scene = (F, need, parts, first) => { parts = parts.filter(Boolean); if (parts.length < need) return false; Life.scenes.push({ x: F.x, z: F.z, need, parts, first }); return true; };

  Life.build = function* (d, kit, T) {
    const { shade, addPost } = kit, plain = (x, z) => kit.buf('plain', x, z), two = (x, z) => kit.buf('two', x, z);
    const bx = (F, a, u, o, w, h, t, c, top, turn = 0) => { const p = F(a, u, o); kit.box(plain(F.x, F.z), p[0], p[1], p[2], w, h, t, F.yaw + turn, c, top || shade(c, 1.1)); }, rod = (F, p, q, r, c, n = 5, r1 = r, cap = false) => kit.cyl(plain(F.x, F.z), F(...p), F(...q), r, r1, n, c, cap);
    const shadow = (F, a, o, w, t, turn = 0) => { const p = F(a, 0, o); SHADE.push([p[0], p[2], F.yaw + turn, w / 2, t / 2]); }, post = (F, a, o, r) => { const p = F(a, 0, o); addPost(p[0], p[2], r); T.put(p[0], p[2], r + .1); };
    const cup = (F, a, u, o) => { rod(F, [a, u, o], [a, u + .1, o], .03, [236, 232, 222], 7, .04); rod(F, [a, u + .1, o], [a, u + .115, o], .042, [40, 38, 36], 7, .038, true); };
    const ring = (F, a, u, o, r, w, n, c) => { const B = two(F.x, F.z), q = (g, k) => F(a + cos(g) * k, u + sin(g) * k, o); for (let i = 0; i < n; i++) { const g = i / n * 2 * PI, e = (i + 1) / n * 2 * PI; B.quad(q(g, r - w), q(g, r), q(e, r), q(e, r - w), c); } };
    const bike = (F, a, o, c, tilt = .06) => { // stands along a, leaning over towards +o
      const t = [28, 28, 30], s = [150, 153, 156], z = u => o + u * tilt, p = (x, u) => [a + x, u, z(u)]; for (const x of [-.52, .50]) { ring(F, a + x, .34, z(.34), .34, .035, 20, t); ring(F, a + x, .34, z(.34), .305, .012, 16, s); for (let i = 0; i < 5; i++) rod(F, p(x + cos(i * .628) * .3, .34 + sin(i * .628) * .3), p(x - cos(i * .628) * .3, .34 - sin(i * .628) * .3), .003, s, 3); }
      for (const [q, r, w] of [[[-.52, .34], [-.10, .30], .012], [[-.52, .34], [-.17, .82], .010], [[-.10, .30], [-.17, .86], .017], [[-.16, .80], [.36, .84], .017], [[-.10, .30], [.38, .74], .020], [[.34, .90], [.40, .70], .018], [[.40, .70], [.50, .34], .014]]) rod(F, p(...q), p(...r), w, c, 5);
      rod(F, p(-.17, .84), p(-.185, .96), .012, s, 4); bx(F, a - .19, .955, z(.96), .25, .045, .13, t); rod(F, p(.34, .90), p(.36, 1.02), .013, s, 4); rod(F, [a + .37, 1.02, z(1.02) - .27], [a + .37, 1.02, z(1.02) + .27], .012, t, 4); ring(F, a - .10, .30, z(.30) + .03, .09, .02, 9, s); shadow(F, a, o, 1.5, .16); };

    // ---------- Golden Goat Coffee, Varney Place: there is always a line. SOURCED: that there is one, the open door, the bench and the counter inside (heroes_third.js, goat()).
    // It comes out of the door, passes the bench and goes round the corner on to 3rd Street. The pavement of Varney Place is 2.1 m wide: some of it stays free
    if ((City.shops || []).some(s => /Golden Goat/.test(s.name))) {
      const F = frame(17.2, -99.12, 0, -1), I = x => 17.2 - x; // I(x): how far right of the middle of the front
      Life.lines.push({ x: 13, z: -99.5, want: 13, gap: 3.0, face: PI, path: [[17.3, -97.86], [18.0, -98.55], [18.0, -99.85], [17.3, -100.3], [16.6, -100.37], [14.5, -100.37], [13.6, -99.95], [12.5, -99.86], [11.85, -99.5], [11.66, -98.7], [11.66, -87.5]],
        who: [4, 14, 10, 0, 7, 3, 15, 9, 1, 6, 2, 11, 5, 16, 8], pick: [{ x: 18.75, z: -97.9, yaw: PI - .2 }, { x: 16.35, z: -98.1, yaw: PI + .5 }], out: [[18.05, -98.65], [18.15, -99.75], [19.4, -100.3]], from: x => x < 12.6, door: [12.75, -87.05, PI / 2], room: (x, z) => z > -99.6 && z < -97.45 && x > 15.2 && x < 19.7 });
      scene(F, 1, [part(F, I(17.3), -2.95, 0, 1, 'talk', [12]), part(F, I(18.95), -2.98, 0, 1, 'reach', [8, 9, 11]), seat(F, I(16.0), .33, .25, 1, 'sit', [11, 2, 0, 1]), seat(F, I(15.15), .33, -.3, 1, 'sit', [2, 3, 9, 8]), part(F, I(9.75), 1.05, 1, .3, 'talk', [13, 10, 0, 15])], 1);
      cup(F, I(16.42), .48, .30); { const K = frame(9.40, -97.9, -1, 0); bike(K, 0, .02, [52, 96, 104], .07); post(K, -.5, 0, .16); post(K, .5, 0, .16); }
      { const c = [58, 74, 70], P = (a, u, o) => F(I(18.95) + a, u, -2.98 + o), B = two(F.x, F.z); B.quad(P(-.13, .95, .20), P(.13, .95, .20), P(.105, 1.34, .175), P(-.105, 1.34, .175), c); } // the bib of an apron
    }
    yield;
  };

  // called by sim.js once the kerb is laid out: what needs the parked vehicles, and the shade
  Life.late = () => { if (SHADE.length) shades(); };

  // soft shade where these things keep the sky off the ground, like the shade under cars (sky.js); one still mesh, thinned out with distance
  function shades() {
    const dev = City.app.graphicsDevice, n = SHADE.length, D = new Float32Array(n * 28), I = new Uint16Array(n * 6), S = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    SHADE.forEach(([x, z, yaw, hx, hz], i) => { const g = min(.3, max(.1, min(hx, hz))), c = cos(yaw), s = sin(yaw); S.forEach(([p, q], k) => { const a = p * (hx + g), b = q * (hz + g), X = x + a * c + b * s, Z = z - a * s + b * c, o = (i * 4 + k) * 7; D[o] = X; D[o + 1] = City.ground(X, Z) + .012; D[o + 2] = Z; D[o + 3] = a; D[o + 4] = b; D[o + 5] = hx; D[o + 6] = hz; }); I.set([0, 1, 2, 0, 2, 3].map(k => i * 4 + k), i * 6); });
    const mesh = new pc.Mesh(dev); mesh.vertexBuffer = new pc.VertexBuffer(dev, new pc.VertexFormat(dev, [{ semantic: pc.SEMANTIC_POSITION, components: 3, type: pc.TYPE_FLOAT32 }, { semantic: pc.SEMANTIC_TEXCOORD0, components: 4, type: pc.TYPE_FLOAT32 }]), n * 4, { data: D }); mesh.indexBuffer[0] = new pc.IndexBuffer(dev, pc.INDEXFORMAT_UINT16, n * 6, pc.BUFFER_STATIC, I); mesh.primitive[0] = { type: pc.PRIMITIVE_TRIANGLES, base: 0, baseVertex: 0, count: n * 6, indexed: true }; mesh.aabb = new pc.BoundingBox(new pc.Vec3(), new pc.Vec3(2000, 200, 2000));
    const m = new pc.ShaderMaterial({ uniqueName: 'lifeShade', attributes: { aPosition: pc.SEMANTIC_POSITION, aBox: pc.SEMANTIC_TEXCOORD0 }, vertexGLSL: 'attribute vec3 aPosition; attribute vec4 aBox; uniform mat4 matrix_viewProjection; uniform vec3 view_position; varying vec4 vB; varying float vD; void main(void) { vB = aBox; vD = distance(aPosition, view_position); gl_Position = matrix_viewProjection * vec4(aPosition, 1.0); }',
      fragmentGLSL: 'varying vec4 vB; varying float vD; void main(void) { vec2 h = vB.zw; float s = min(0.28, max(0.09, min(h.x, h.y))); vec2 e = 1.0 - smoothstep(vec2(-s), vec2(s), abs(vB.xy) - h); gl_FragColor = vec4(0.0, 0.0, 0.0, 0.55 * e.x * e.y * smoothstep(75.0, 45.0, vD)); }' });
    m.blendType = pc.BLEND_NORMAL; m.depthWrite = false; m.cull = pc.CULLFACE_NONE; m.depthBias = -3; m.slopeDepthBias = -3; m.update(); const mi = new pc.MeshInstance(mesh, m); mi.cull = false; const e = new pc.Entity('lifeshade'); e.addComponent('render', { meshInstances: [mi], castShadows: false, receiveShadows: false }); City.app.root.addChild(e); SHADE.length = 0;
  }
}
