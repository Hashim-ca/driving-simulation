// Shade: how a thing that stands on the ground hides the sky from the ground round its foot. It is what makes things stand and not float, above all where no sun reaches them.
//
//   Shade.stands           set by detail.js: what stands where, with its kind and its heading (City.stands)
//   Shade.build(boxes)     generator, called by life.js once everything stands. boxes: [x, z, yaw, half width, half depth, clear height below it (0: it stands on the ground), height]
//   Shade.look(x)          once a picture: only the strips of the city within sight of x are drawn
//   Shade.material()       the one material for these and for what moves (sky.js, contacts)
//
// Worked out, not painted. Of an evenly bright sky a level spot loses, beside
//   a pole of radius r and height H, at distance d from its axis   asin(r / d) / pi x (1 - e / sqrt(e^2 + H^2)), e = distance to its surface
//   a box standing on the ground, half as wide as w                the same with atan(w / e) instead of asin
//   a slab with clear height h below it                            the share of the sky the slab covers, a product of two edges' terms
// So the shade is tight and deep at the foot, takes the shape of the thing, and is wider and weaker the higher the thing is above the ground. Where the sun shines, the sky gives only
// a third of the light; the shade is made weaker there, but not by as much, as grit and damp darken every foot. All of it goes by the root, since the picture is laid over with shade after the camera curve.
const Shade = { stands: null };
if (typeof window !== 'undefined') window.Shade = Shade;
{
  const POLE = 1, BOX = 2, SLAB = 3, NEAR = 84, STRIP = 48;
  const ROUGHLY = .6; // of these only the room they take up is known, not their true foot: a soft shade and no dark line, or it would show as a black plate beside a chair's five thin feet
  Shade.POLE = POLE; Shade.BOX = BOX; Shade.SLAB = SLAB;

  // What the kinds of street things look like from below: [shape, along, out, half width or radius, half depth, height (of a slab: the clear height)], in metres
  const legs = (a, o, r, h) => [-1, 1].flatMap(s => [-1, 1].map(t => [POLE, s * a, t * o, r, r, h]));
  const BENCH = [[SLAB, 0, 0, .885, .21, .40], [SLAB, 0, -.31, .885, .05, .58], ...legs(.72, .2, .035, .41)];
  const KINDS = {
    bench: BENCH, benchPark: BENCH,
    bigbelly: [[BOX, 0, 0, .32, .33, 1.2]],
    binPark: [[BOX, 0, 0, .28, .28, .95]],
    bin: [[POLE, 0, 0, .27, .27, 1.05]],
    mailbox: [[SLAB, 0, 0, .26, .25, .15], ...legs(.2, .2, .025, .16)],
    newsrack: [[SLAB, 0, 0, .75, .23, .40], [BOX, -.55, 0, .05, .05, .4], [BOX, .55, 0, .05, .05, .4]],
    paystation: [[BOX, 0, 0, .13, .11, 1.6]],
    // posts: as thick as they are drawn at the ground (street.js). The posts of City.addPost are wider, to keep people and cars off, and all of that would be black
    signal: [[POLE, 0, 0, .072, .072, 3]],
    signalWide: [[POLE, 0, 0, .128, .128, 3]],
    mast: [[POLE, 0, 0, .142, .142, 3]],
    lamp: [[POLE, 0, 0, .112, .112, 3]],
    lampS: [[POLE, 0, 0, .112, .112, 3]],
    ocs: [[POLE, 0, 0, .140, .140, 3]],
    trolleypole: [[POLE, 0, 0, .135, .135, 3]],
    utility: [[POLE, 0, 0, .182, .182, 3]],
    parklamp: [[POLE, 0, 0, .095, .095, 3]],
    hydrant: [[POLE, 0, 0, .145, .145, .8]],
    hydrantHP: [[POLE, 0, 0, .187, .187, 1]],
    sign: [[POLE, 0, 0, .045, .045, 1.2]],
    namepost: [[POLE, 0, 0, .048, .048, 1.2]],
    stop: [[POLE, 0, 0, .050, .050, 1.2]],
    meter: [[POLE, 0, 0, .042, .042, 1.2]],
  };
  // how far the shade of a shape reaches beyond its edge
  const reach = (shape, r, h) => shape === POLE ? Math.min(.7, .10 + 5 * r) : shape === BOX ? Math.min(.8, .12 + .7 * h) : Math.min(.9, .10 + 1.5 * h);
  Shade.reach = reach;

  // aBox: place in the shape's own frame, half sizes; aSun: height, strength, 10 x shape + how much of the sun is there. Shape 0 is a car body, shape 4 a tyre: sky.js
  const VERTEX = `
    attribute vec3 aPosition;
    attribute vec4 aBox;
    attribute vec3 aSun;
    uniform mat4 matrix_viewProjection;
    uniform vec3 view_position;
    varying vec4 vB;
    varying vec3 vS;
    varying float vD;
    void main(void) {
      vB = aBox;
      vS = aSun;
      vD = distance(aPosition, view_position);
      gl_Position = matrix_viewProjection * vec4(aPosition, 1.0);
    }`;
  const FRAGMENT = `
    varying vec4 vB;
    varying vec3 vS;
    varying float vD;
    float off(vec2 p, vec2 h) { vec2 q = abs(p) - h + 0.42; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.42; }
    vec2 edge(vec2 u) { return u / sqrt(1.0 + u * u); }
    void main(void) {
      vec2 p = vB.xy, h = vB.zw;
      float kind = floor(vS.z * 0.1 + 0.02), lit = clamp(vS.z - 10.0 * kind, 0.0, 1.0), sky = mix(1.0, 0.60, lit), a;
      if (kind < 0.5) { // a car: how much of the sky a spot on the road still sees, and none of the sun beneath the body or in the car's own shadow
        float d = off(p, h), o = d > 0.0 ? 0.5 + 0.5 * d / sqrt(d * d + 0.42) : 0.5 + 0.5 * d / sqrt(d * d + 0.018);
        float in_ = min(min(off(p + vS.xy * 0.15, h), off(p + vS.xy * 0.42, h)), min(off(p + vS.xy * 0.70, h), off(p + vS.xy * 0.98, h - 0.12)));
        a = 0.985 * (1.0 - o) * (1.0 - smoothstep(0.25, 0.80, d)) * mix(1.0, 0.30, lit * smoothstep(-0.10, 0.16, in_));
        a = (1.0 - pow(1.0 - a, 0.55)) * (1.0 - smoothstep(70.0, 110.0, vD));
      } else if (kind > 3.5) {
        vec2 k = max(abs(p) - h, 0.0) / vec2(0.09, 0.12);
        a = 1.0 - smoothstep(0.0, 1.0, length(k));
        a *= a * 0.85;
      } else {
        if (kind < 2.5) {
          vec2 q = max(abs(p) - h, 0.0);
          float e = kind < 1.5 ? max(length(p) - h.x, 0.0) : length(q), wide = kind < 1.5 ? asin(min(1.0, h.x / max(length(p), 0.001))) : atan(min(h.x, h.y) * 1.3, e);
          a = 0.3183 * wide * (1.0 - e / sqrt(e * e + vS.x * vS.x)) * 1.5 + 0.45 * exp(-e * 30.0) * step(0.9, vS.y); // and the dark line where two things meet: dirt, and no light from below either
        } else {
          vec2 t = (edge((p + h) / vS.x) - edge((p - h) / vS.x)) * 0.5;
          a = t.x * t.y * 1.25;
        }
        a = (1.0 - sqrt(1.0 - min(a * vS.y * sky, 0.96))) * (1.0 - smoothstep(48.0, 76.0, vD));
        a = max(0.0, a - 0.012); // the quad ends here
      }
      gl_FragColor = vec4(0.0, 0.0, 0.0, a);
    }`;

  let material = null;
  Shade.material = () => {
    if (material) return material;
    const m = material = new pc.ShaderMaterial({ uniqueName: 'skyContact', attributes: { aPosition: pc.SEMANTIC_POSITION, aBox: pc.SEMANTIC_TEXCOORD0, aSun: pc.SEMANTIC_TEXCOORD1 }, vertexGLSL: VERTEX, fragmentGLSL: FRAGMENT });
    m.blendType = pc.BLEND_NORMAL;
    m.depthWrite = false;
    m.cull = pc.CULLFACE_NONE;
    m.depthBias = -3;
    m.slopeDepthBias = -3;
    m.update();
    return m;
  };
  Shade.format = dev => new pc.VertexFormat(dev, [
    { semantic: pc.SEMANTIC_POSITION, components: 3, type: pc.TYPE_FLOAT32 },
    { semantic: pc.SEMANTIC_TEXCOORD0, components: 4, type: pc.TYPE_FLOAT32 },
    { semantic: pc.SEMANTIC_TEXCOORD1, components: 3, type: pc.TYPE_FLOAT32 },
  ]);

  const gather = boxes => {
    const all = [], taken = new Map(), key = (x, z) => Math.floor(x / 2) * 4096 + Math.floor(z / 2);
    const take = (x, z, r) => { const k = key(x, z); if (!taken.has(k)) taken.set(k, []); taken.get(k).push([x, z, r]); };
    const free = (x, z) => {
      for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const t of taken.get(key(x + 2 * i, z + 2 * j)) || []) if (Math.hypot(t[0] - x, t[1] - z) < t[2]) return false;
      return true;
    };
    const put = (shape, x, z, yaw, hx, hz, h, strong = 1) => all.push({ shape, x, z, yaw, hx, hz, h, strong });
    for (const s of Shade.stands || []) {
      const K = KINDS[s[0]];
      if (!K) continue;
      const [, x, , z, yaw] = s, c = Math.cos(yaw), n = Math.sin(yaw);
      for (const [shape, a, o, hx, hz, h] of K) put(shape, x + a * c + o * n, z - a * n + o * c, yaw, hx, hz, h);
      take(x, z, .45);
    }
    for (const [x, z, yaw, hx, hz, clear = 0, high = .7] of boxes) {
      if (clear) put(SLAB, x, z, yaw, hx, hz, clear); else put(BOX, x, z, yaw, hx, hz, high, ROUGHLY);
      take(x, z, Math.max(.3, Math.min(hx, hz)));
    }
    // poles and trunks. A post of a third of a metre or more is no pole but the room something else takes up; its shape is not known here
    City.everyPost(([x, z, r, what]) => {
      if (what === 3) put(POLE, x, z, 0, r * .85, r * .85, 3); else if (r < .37 && free(x, z)) put(POLE, x, z, 0, r, r, r < .12 ? 1.2 : 3, ROUGHLY);
    });
    return all;
  };

  let mesh = null, strips = null, x0 = 0;
  Shade.build = function* (boxes) {
    const all = gather(boxes).slice(0, 16000);
    Shade.stands = null;
    all.sort((a, b) => a.x - b.x);
    yield;
    const n = all.length, D = new Float32Array(n * 40), I = new Uint16Array(n * 6), S = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (let i = 0; i < n; i++) {
      const { shape, x, z, yaw, hx, hz, h, strong } = all[i], g = reach(shape, hx, h), c = Math.cos(yaw), s = Math.sin(yaw), y = City.ground(x, z), lit = Sky.sunny ? Math.min(1, Sky.sunny(x, z)) : 1;
      for (let k = 0; k < 4; k++) {
        const a = S[k][0] * (hx + g), b = S[k][1] * (hz + g), X = x + a * c + b * s, Z = z - a * s + b * c, Y = City.ground(X, Z), o = (i * 4 + k) * 10;
        D[o] = X;
        D[o + 1] = (Math.abs(Y - y) > .09 ? y : Y) + .012; // beyond a kerb it goes on at the height of the pavement
        D[o + 2] = Z;
        D.set([a, b, hx, hz, h, strong, 10 * shape + lit * .99], o + 3);
      }
      I.set([0, 1, 2, 0, 2, 3].map(k => i * 4 + k), i * 6);
      if ((i & 511) === 511) yield;
    }
    if (!n) return;
    const dev = City.app.graphicsDevice;
    mesh = new pc.Mesh(dev);
    mesh.vertexBuffer = new pc.VertexBuffer(dev, Shade.format(dev), n * 4, { data: D });
    mesh.indexBuffer[0] = new pc.IndexBuffer(dev, pc.INDEXFORMAT_UINT16, n * 6, pc.BUFFER_STATIC, I);
    mesh.primitive[0] = { type: pc.PRIMITIVE_TRIANGLES, base: 0, baseVertex: 0, count: n * 6, indexed: true };
    mesh.aabb = new pc.BoundingBox(new pc.Vec3(), new pc.Vec3(2000, 200, 2000));
    x0 = all[0].x;
    strips = [];
    for (let i = 0; i < n; i++) for (const k = Math.floor((all[i].x - x0) / STRIP); strips.length <= k;) strips.push(i);
    strips.push(n);
    const mi = new pc.MeshInstance(mesh, Shade.material()), e = new pc.Entity('still shade');
    mi.cull = false;
    e.addComponent('render', { meshInstances: [mi], castShadows: false, receiveShadows: false });
    City.app.root.addChild(e);
    Shade.count = n;
  };
  Shade.look = x => {
    if (!mesh) return;
    const last = strips.length - 1, at = v => Math.max(0, Math.min(last, v)), a = strips[at(Math.floor((x - NEAR - x0) / STRIP))], b = strips[at(Math.floor((x + NEAR - x0) / STRIP) + 1)], p = mesh.primitive[0];
    p.base = a * 6;
    p.count = (b - a) * 6;
  };
}
