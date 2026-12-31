// OwnShade: the shadow of the player's car, in a small shadow map of its own that travels with the car.
//
//   OwnShade.glsl(sun)      shader code: float ownShade(vec3 place, vec3 normal), 0 in the car's shadow, 1 outside it. Used by the shadow filter in sky.js
//   OwnShade.init(device, sun, car)   car: the MeshInstance that throws the shadow. Its mesh may be changed at any time (wreck.js does when the car is bent)
//   OwnShade.on             false until the shaders are made: until then the car stands in the city's shadow map like everything else
//   OwnShade.draw()         once a picture, when the car stands where it will be drawn
//
// Why. The city's shadow map lies still on the ground, so that the shadows of houses and poles do not crawl when one drives. Its points are 3.4 cm wide. A car that moves over it
// covers other points in every picture: the edge of its shadow jumped to and fro by up to a point, and on the screen, three metres from the eye, by a finger's breadth, sixty times
// a second. Here the map moves and the car lies still in it: the shadow has the same shape in every picture, and its edge is as narrow as the sun makes it.
const OwnShade = { on: false };
if (typeof window !== 'undefined') window.OwnShade = OwnShade;
{
  const SIZE = 512, HALF = 3.2, DEEP = 8; // points; half the width in metres (a point is 1.25 cm); from the middle of the car towards the sun and away from it
  const BIAS = .045; // the mesh that throws the shadow is simpler than the car and lies up to this far outside its skin
  const FAR = 42; // square of the distance beyond which its shadow never reaches

  const axes = sun => { // of the map: x level, y up, z towards the sun
    const flat = Math.hypot(sun[0], sun[2]), x = [sun[2] / flat, 0, -sun[0] / flat];
    return [x, [sun[1] * x[2] - sun[2] * x[1], sun[2] * x[0] - sun[0] * x[2], sun[0] * x[1] - sun[1] * x[0]], sun];
  };

  OwnShade.glsl = () => `
    uniform highp sampler2DShadow os_map;
    uniform vec3 os_c; uniform vec4 os_r; // the middle of the car; the part of the map it covers as it stands now: only there is anything to read
    uniform vec3 os_x; uniform vec3 os_y; uniform vec3 os_z; // the map's axes, updated when the sun moves
    float ownShade(vec3 p, vec3 n) {
      vec3 d = p - os_c;
      if (dot(d, d) > ${FAR}.0) return 1.0;
      d += n * 0.012;
      vec2 at = vec2(dot(d, os_x), dot(d, os_y)) * ${(.5 / HALF).toFixed(7)} + 0.5;
      if (any(lessThan(at, os_r.xy)) || any(greaterThan(at, os_r.zw))) return 1.0;
      float z = 0.5 - (dot(d, os_z) + ${BIAS}) * ${(.5 / DEEP).toFixed(7)};
      vec2 uv = at * ${SIZE}.0, b = floor(uv + 0.5), f = uv + 0.5 - b, lo = 3.0 - 2.0 * f, hi = 1.0 + 2.0 * f; // four reads, weighted as a tent over three points
      vec2 p0 = (b - 0.5 + (2.0 - f) / lo - 1.0) / ${SIZE}.0, p1 = (b - 0.5 + f / hi + 1.0) / ${SIZE}.0;
      return (lo.x * lo.y * texture(os_map, vec3(p0, z)) + hi.x * lo.y * texture(os_map, vec3(p1.x, p0.y, z))
        + lo.x * hi.y * texture(os_map, vec3(p0.x, p1.y, z)) + hi.x * hi.y * texture(os_map, vec3(p1, z))) / 16.0;
    }`;

  let pass = null, car = null, home = null, axis = null, room = null, axU = null;
  const toMap = new Float32Array(16), middle = [0, -9999, 0];
  const AWAY = [0, -9999, 0]; // no car, no shadow
  const part = [.01, .01, .99, .99];

  OwnShade.aim = sun => {
    axis = axes(sun);
    if (axU) for (let k = 0; k < 3; k++) axU[k].setValue(axis[k]);
  };

  OwnShade.init = (dev, sun, instance) => {
    car = instance;
    const map = new pc.Texture(dev, {
      name: 'own shade', width: SIZE, height: SIZE, format: pc.PIXELFORMAT_DEPTH16, mipmaps: false, minFilter: pc.FILTER_LINEAR, magFilter: pc.FILTER_LINEAR,
      addressU: pc.ADDRESS_CLAMP_TO_EDGE, addressV: pc.ADDRESS_CLAMP_TO_EDGE, compareOnRead: true, compareFunc: pc.FUNC_LESSEQUAL,
    });
    const scope = dev.scope, place = scope.resolve('os_place'), view = scope.resolve('os_view');
    axU = ['os_x', 'os_y', 'os_z'].map(n => scope.resolve(n));
    OwnShade.aim(sun);
    home = scope.resolve('os_c');
    room = scope.resolve('os_r');
    room.setValue(part);
    scope.resolve('os_map').setValue(map);
    home.setValue(AWAY);
    const shader = pc.ShaderUtils.createShader(dev, {
      uniqueName: 'ownShade', attributes: { aPosition: pc.SEMANTIC_POSITION },
      vertexGLSL: 'attribute vec3 aPosition; uniform mat4 os_place; uniform mat4 os_view; void main(void) { gl_Position = os_view * (os_place * vec4(aPosition, 1.0)); }',
      fragmentGLSL: 'void main(void) { gl_FragColor = vec4(1.0); }',
    });
    pass = new pc.RenderPass(dev);
    pass.init(new pc.RenderTarget({ name: 'own shade', depthBuffer: map }));
    pass.setClearDepth(1);
    pass.name = 'own shade';
    pass.execute = () => {
      const mesh = car.mesh;
      if (!mesh || !mesh.vertexBuffer) return;
      dev.setDrawStates(pc.BlendState.NOBLEND, pc.DepthState.DEFAULT, pc.CULLFACE_NONE);
      place.setValue(OwnShade.placed);
      view.setValue(toMap);
      dev.setVertexBuffer(mesh.vertexBuffer);
      dev.setShader(shader);
      dev.draw(mesh.primitive[0], mesh.indexBuffer[0]);
    };
  };

  OwnShade.placed = new Float32Array(16);
  OwnShade.draw = (always = false) => {
    if (!pass || !OwnShade.on && !always) return;
    if (OwnShade.on) car.visible = false; // no longer in the city's map
    if (!car.node.enabled || typeof Sky !== 'undefined' && Sky.flat && !always) { home.setValue(AWAY); return; }
    const M = car.node.getWorldTransform().data;
    // The middle goes to 0: numbers of six hundred metres would leave the chip only a twentieth of a millimetre, and the edge would tremble again
    middle[0] = M[12] + M[4] * .6;
    middle[1] = M[13] + M[5] * .6;
    middle[2] = M[14] + M[6] * .6;
    const P = OwnShade.placed;
    P.set(M);
    for (let i = 0; i < 3; i++) P[12 + i] -= middle[i];
    for (let i = 0; i < 3; i++) {
      toMap[i * 4] = axis[0][i] / HALF;
      toMap[i * 4 + 1] = axis[1][i] / HALF;
      toMap[i * 4 + 2] = -axis[2][i] / DEEP;
    }
    toMap[15] = 1;
    // the corners of the box round the car, laid on the map, and three points of room for the filter
    const box = car.mesh.aabb, c = box.center, h = box.halfExtents, spare = 3 / SIZE;
    for (let k = 0; k < 2; k++) {
      const a = axis[k], side = q => a[0] * P[q] + a[1] * P[q + 1] + a[2] * P[q + 2];
      const x = side(0), y = side(4), z = side(8), at = x * c.x + y * c.y + z * c.z + side(12), wide = Math.abs(x) * h.x + Math.abs(y) * h.y + Math.abs(z) * h.z;
      part[k] = Math.max(.01, .5 + (at - wide) * .5 / HALF - spare);
      part[k + 2] = Math.min(.99, .5 + (at + wide) * .5 / HALF + spare);
    }
    room.setValue(part);
    home.setValue(OwnShade.on ? middle : AWAY);
    pass.render();
  };
}
