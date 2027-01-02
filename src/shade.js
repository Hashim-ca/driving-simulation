// Shade: how a thing that stands on the ground hides the sky from the ground round its foot. It is what makes things stand and not float, above all where no sun reaches them.
//
//   Shade.stands           set by detail.js: what stands where, with its kind and its heading (City.stands)
//   Shade.build(boxes)     generator, called by life.js once everything stands. boxes: [x, z, yaw, half width, half depth, clear height below it (0: it stands on the ground), height]
//   Shade.look(x)          once a picture: only the strips of the city within sight of x are drawn. If the weather has changed the sun, all of it is told once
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
  Shade.POLE = POLE; Shade.BOX = BOX; Shade.SLAB = SLAB;

  // What the kinds of street things look like from below: [shape, along, out, half width or radius, half depth, height (of a slab: the clear height), strength if not 1], in metres
  const legs = (a, o, r, h) => [-1, 1].flatMap(s => [-1, 1].map(t => [POLE, s * a, t * o, r, r, h]));
  const BENCH = [[SLAB, 0, 0, .885, .21, .40], [SLAB, 0, -.31, .885, .05, .58], ...legs(.72, .2, .035, .41)];
  const ROUGHLY = .6; // of these only the room they take up is known, not their true foot: a soft shade and no dark line, or it would show as a black plate beside a chair's five thin feet
  const KINDS = {
    // what stands about in yards and at back doors (clutter.js): the feet measured on the models, heaps and other uneven things roughly
    cart: [[SLAB, 0, 0, .24, .27, .12], [BOX, -.265, -.275, .03, .10, .2], [BOX, .265, -.275, .03, .10, .2]],
    cartFull: [[SLAB, 0, 0, .24, .27, .12], [BOX, -.265, -.275, .03, .10, .2], [BOX, .265, -.275, .03, .10, .2], [BOX, .39, .30, .08, .08, .2, ROUGHLY]],
    dumpster: [[SLAB, 0, .56, .95, .48, .14], [BOX, -.72, .21, .05, .05, .14], [BOX, .72, .21, .05, .05, .14], [BOX, -.75, .89, .05, .05, .14], [BOX, .75, .89, .05, .05, .14]],
    pallets: [[SLAB, 0, .61, .60, .50, .12], [BOX, -.50, .61, .10, .50, .5], [BOX, 0, .61, .22, .50, .5, ROUGHLY], [BOX, .55, .61, .05, .50, .5]],
    palletLean: [[BOX, 0, .15, .50, .05, 1]],
    crates: [[BOX, .02, .23, .38, .19, .6]],
    cardboard: [[BOX, .2, .42, .62, .20, .2, ROUGHLY]],
    cartons: [[BOX, .02, .29, .64, .21, .4]],
    sacks: [[BOX, .1, .48, .66, .42, .5, ROUGHLY]],
    sacksFew: [[BOX, 0, .30, .40, .25, .3, ROUGHLY]],
    bags: [[BOX, 0, .05, .55, .18, .4, ROUGHLY]],
    seat: [[BOX, .1, .08, .24, .22, .45]],
    mattress: [[BOX, 0, .36, .68, .09, 1.6]],
    sofa: [[SLAB, 0, .5, .88, .42, .17], ...[-.74, .74].flatMap(a => [.12, .82].map(o => [BOX, a, o, .02, .03, .17]))],
    officechair: [[SLAB, 0, .38, .22, .22, .45], [POLE, 0, .38, .04, .04, .4, ROUGHLY]],
    mopbucket: [[POLE, .47, .30, .12, .12, .35], [POLE, .59, .55, .12, .12, .35], [SLAB, -.1, .38, .25, .15, .10]],
    oiltank: [[SLAB, 0, .40, .50, .32, .12], ...[-.42, .42].flatMap(a => [.12, .62].map(o => [POLE, a, o, .04, .04, .12]))],
    ewaste: [[BOX, .05, .40, .46, .24, .3, ROUGHLY]],
    shelf: [[SLAB, 0, .17, .50, .14, .09], [BOX, -.5, .17, .015, .14, 1.1], [BOX, .5, .17, .015, .14, 1.1]],
    lampset: [[BOX, .07, .38, .30, .22, .4, ROUGHLY]],
    planter: [[BOX, -.2, .41, .28, .24, .3, ROUGHLY]],
    pail: [[POLE, 0, 0, .12, .12, .35]],
    squeegee: [[POLE, 0, 0, .13, .13, .4]],
    cone: [[BOX, 0, 0, .18, .18, .04], [POLE, 0, 0, .13, .13, .6]],
    barricade: [[SLAB, 0, 0, .55, .05, .25], [BOX, -.5, 0, .02, .26, .3], [BOX, .5, 0, .02, .26, .3]],
    scaffold: [[POLE, -1.05, .17, .04, .04, 3], [POLE, -1.05, 1.23, .04, .04, 3], [POLE, 1.05, .17, .04, .04, 3], [POLE, 1.05, 1.23, .04, .04, 3]],
    bicycle: [[SLAB, 0, 0, .75, .05, .30], [BOX, -.5, 0, .10, .02, .3], [BOX, .5, 0, .10, .02, .3]],
    bikewreck: [[BOX, -.5, .28, .18, .06, .2, ROUGHLY], [SLAB, 0, .29, .60, .15, .15]],
    umbrella: [[POLE, 0, 0, .26, .26, .1]],
    bollardPost: [[POLE, 0, 0, .06, .06, .9], [POLE, 0, 0, .12, .12, .03]],
    bollardConc: [[POLE, 0, 0, .20, .20, .9]],
    cabinet: [[BOX, 0, 0, .59, .39, 1.7]],
    utilbox: [[BOX, 0, 0, .61, .36, 1.05]],
    litter: [], paintjob: [], rack: [[POLE, -.38, 0, .03, .03, .8], [POLE, .38, 0, .03, .03, .8]],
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
    uniform float gd_near;
    uniform vec4 sky_sun;
    uniform float lt_night;
    varying vec4 vB;
    varying vec3 vS;
    varying float vD;
    varying float vV;
    void main(void) {
      vB = aBox;
      vS = aSun;
      vD = distance(aPosition, view_position);
      // Shade darkens the road, never the haze in front of it: the share of what one sees there that comes from the road itself.
      // Haze is as bright as the horizon, asphalt in the light of the same sky some six times darker; at night lamps make them alike [both assumed]
      float clear = exp(-vD * sky_sun.w);
      vV = clear / (clear + mix(6.0, 1.0, lt_night) * (1.0 - clear));
      gl_Position = matrix_viewProjection * vec4(aPosition, 1.0);
      gl_Position.z -= 0.0167 * gd_near; // as LIFT in ground.js, twice as much as paint has: else lines and arrows lie bright on the shade under a car
    }`;
  const FRAGMENT = `
    varying vec4 vB;
    varying vec3 vS;
    varying float vD;
    varying float vV;
    float off(vec2 p, vec2 h) { vec2 q = abs(p) - h + 0.42; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.42; }
    vec2 edge(vec2 u) { return u / sqrt(1.0 + u * u); }
    void main(void) {
      vec2 p = vB.xy, h = vB.zw;
      float kind = floor(vS.z * 0.1 + 0.02), lit = clamp(vS.z - 10.0 * kind, 0.0, 1.0), sky = mix(1.0, 0.60, lit), a;
      if (kind < 0.5) { // a car: how much of the sky a spot on the road still sees, and none of the sun beneath the body or in the car's own shadow
        float d = off(p, h);
        a = 0.0;
        if (d < 0.80) { // beyond that there is none
          float o = d > 0.0 ? 0.5 + 0.5 * d / sqrt(d * d + 0.42) : 0.5 + 0.5 * d / sqrt(d * d + 0.018), sun = 1.0;
          if (lit > 0.0) { // in the shade of a house it does not matter where the car's own shadow lies
            float in_ = min(min(off(p + vS.xy * 0.15, h), off(p + vS.xy * 0.42, h)), min(off(p + vS.xy * 0.70, h), off(p + vS.xy * 0.98, h - 0.12)));
            sun = mix(1.0, 0.30, lit * smoothstep(-0.10, 0.16, in_));
          }
          a = 0.985 * (1.0 - o) * (1.0 - smoothstep(0.25, 0.80, d)) * sun;
          a = (1.0 - pow(1.0 - a * vV, 0.55)) * (1.0 - smoothstep(70.0, 110.0, vD));
        }
      } else if (kind > 3.5) {
        vec2 k = max(abs(p) - h, 0.0) / vec2(0.09, 0.12);
        a = 1.0 - smoothstep(0.0, 1.0, length(k));
        a *= a * 0.85 * vV;
      } else {
        if (kind < 2.5) {
          vec2 q = max(abs(p) - h, 0.0);
          float e = kind < 1.5 ? max(length(p) - h.x, 0.0) : length(q), wide = kind < 1.5 ? asin(min(1.0, h.x / max(length(p), 0.001))) : atan(min(h.x, h.y) * 1.3, e);
          a = 0.3183 * wide * (1.0 - e / sqrt(e * e + vS.x * vS.x)) * 0.8 + 0.52 * exp(-e * 30.0) * step(0.9, vS.y); // and the dark line where two things meet: dirt, and no light from below either
        } else {
          vec2 t = (edge((p + h) / vS.x) - edge((p - h) / vS.x)) * 0.5;
          a = t.x * t.y * 1.25;
        }
        a = (1.0 - sqrt(1.0 - min(a * vS.y, 0.91) * sky * vV)) * (1.0 - smoothstep(48.0, 76.0, vD));
        a = max(0.0, a - 0.012); // the quad ends here
      }
      gl_FragColor = vec4(0.0, 0.0, 0.0, a);
    }`;

  let material = null;
  let close = .45;
  Shade.near = n => { // the camera's near plane has moved
    close = n;
    if (material) material.setParameter('gd_near', n);
  };
  Shade.material = () => {
    if (material) return material;
    const m = material = new pc.ShaderMaterial({ uniqueName: 'skyContact', attributes: { aPosition: pc.SEMANTIC_POSITION, aBox: pc.SEMANTIC_TEXCOORD0, aSun: pc.SEMANTIC_TEXCOORD1 }, vertexGLSL: VERTEX, fragmentGLSL: FRAGMENT });
    m.blendType = pc.BLEND_NORMAL;
    m.depthWrite = false;
    m.cull = pc.CULLFACE_NONE;
    m.depthBias = -3;
    m.slopeDepthBias = -3;
    m.setParameter('gd_near', close);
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
      const [, x, , z, yaw, , , wide = 1] = s, c = Math.cos(yaw), n = Math.sin(yaw);
      for (const [shape, a, o, hx, hz, h, strong] of K) {
        const X = x + a * wide * c + o * n, Z = z - a * wide * n + o * c;
        put(shape, X, Z, yaw, shape === POLE ? hx : hx * wide, hz, h, strong);
        take(X, Z, Math.max(.3, hx, hz) + .1);
      }
      take(x, z, .45);
    }
    const rest = boxes.filter(b => free(b[0], b[1])); // of the others the feet are known already
    for (const [x, z, yaw, hx, hz, clear = 0, high = .7] of rest) {
      if (clear) put(SLAB, x, z, yaw, hx, hz, clear); else put(BOX, x, z, yaw, hx, hz, high, ROUGHLY);
      take(x, z, Math.max(.3, Math.min(hx, hz)));
    }
    // poles and trunks. A post of a third of a metre or more is no pole but the room something else takes up; its shape is not known here; nor is a small one marked 0 (clutter.js, whose things give their own footprints)
    City.everyPost(([x, z, r, what]) => {
      if (what === 3) put(POLE, x, z, 0, r * .85, r * .85, 3); else if ((what || r >= .35) && r < .37 && free(x, z)) put(POLE, x, z, 0, r, r, r < .12 ? 1.2 : 3, ROUGHLY);
    });
    return all;
  };

  let mesh = null, strips = null, x0 = 0, corners = null, feet = null, sunny = null; // corners: kept here, since City.release drops the buffer's own copy
  const sunAt = (x, z) => sunny ? Math.min(1, sunny(x, z)) * .99 : .99;
  const relight = () => {
    sunny = Sky.sunny;
    let changed = false;
    for (let i = 0; i < feet.length; i += 2) {
      const o = i * 20 + 9, was = corners[o], packed = Math.fround(Math.floor(was / 10) * 10 + sunAt(feet[i], feet[i + 1]));
      if (packed === was) continue;
      corners[o] = corners[o + 10] = corners[o + 20] = corners[o + 30] = packed;
      changed = true;
    }
    if (changed) mesh.vertexBuffer.setData(corners);
  };
  Shade.build = function* (boxes) {
    const all = gather(boxes).slice(0, 16000);
    Shade.stands = null;
    all.sort((a, b) => a.x - b.x);
    yield;
    sunny = Sky.sunny;
    const n = all.length, D = new Float32Array(n * 40), I = new Uint16Array(n * 6), S = [[-1, -1], [1, -1], [1, 1], [-1, 1]], at = new Float64Array(n * 2);
    for (let i = 0; i < n; i++) {
      const { shape, x, z, yaw, hx, hz, h, strong } = all[i], g = reach(shape, hx, h), c = Math.cos(yaw), s = Math.sin(yaw), y = City.ground(x, z), lit = sunAt(x, z);
      at[i * 2] = x;
      at[i * 2 + 1] = z;
      for (let k = 0; k < 4; k++) {
        const a = S[k][0] * (hx + g), b = S[k][1] * (hz + g), X = x + a * c + b * s, Z = z - a * s + b * c, Y = City.ground(X, Z), o = (i * 4 + k) * 10;
        D[o] = X;
        D[o + 1] = (Math.abs(Y - y) > .09 ? y : Y) + .012; // beyond a kerb it goes on at the height of the pavement
        D[o + 2] = Z;
        D.set([a, b, hx, hz, h, strong, 10 * shape + lit], o + 3);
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
    corners = D;
    feet = at;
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
    if (sunny !== Sky.sunny) relight();
    const last = strips.length - 1, at = v => Math.max(0, Math.min(last, v)), a = strips[at(Math.floor((x - NEAR - x0) / STRIP))], b = strips[at(Math.floor((x + NEAR - x0) / STRIP) + 1)], p = mesh.primitive[0];
    p.base = a * 6;
    p.count = (b - a) * 6;
  };
}
