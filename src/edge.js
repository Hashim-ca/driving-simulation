// The end of the map: a wall of glowing purple squares along the edge of the playable blocks. It fades in from 40 m, no longer from 125, so that no street view shows it, veils the streets behind it
// and ripples where the car is. The car itself is held by the bounds in car.js.
const Edge = {}; window.Edge = Edge;
{
  const IN = 1.9, TOP = 13, STEP = 9;
  Edge.init = (app, root, play) => {
    const dev = app.graphicsDevice, [x0, x1, z0, z1] = [play[0] + IN, play[1] - IN, play[2] + IN, play[3] - IN], pos = [], nor = [], uv = [], ix = [];
    for (const [ax, az, bx, bz, nx, nz] of [[x0, z0, x1, z0, 0, 1], [x1, z1, x0, z1, 0, -1], [x1, z0, x1, z1, -1, 0], [x0, z1, x0, z0, 1, 0]]) { // strips that follow the hills; n points into the map
      const L = Math.hypot(bx - ax, bz - az), n = Math.ceil(L / STEP); for (let i = 0; i <= n; i++) { const t = i / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t, y = Math.max(City.h(x, z), .3); for (const h of [-1.2, TOP]) { pos.push(x, y + h, z); nor.push(nx, 0, nz); uv.push(L * t, h); } if (i) { const k = pos.length / 3 - 4; ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
    }
    const mesh = new pc.Mesh(dev); mesh.setPositions(pos); mesh.setNormals(nor); mesh.setUvs(0, uv); mesh.setIndices(ix); mesh.update();
    const m = new pc.ShaderMaterial({ uniqueName: 'mapEdge', attributes: { aPosition: pc.SEMANTIC_POSITION, aNormal: pc.SEMANTIC_NORMAL, aUv0: pc.SEMANTIC_TEXCOORD0 },
      vertexGLSL: `attribute vec3 aPosition; attribute vec3 aNormal; attribute vec2 aUv0; uniform mat4 matrix_viewProjection; varying vec3 vP; varying vec3 vN; varying vec2 vU; void main(void) { vP = aPosition; vN = aNormal; vU = aUv0; gl_Position = matrix_viewProjection * vec4(aPosition, 1.0); }`,
      fragmentGLSL: `varying vec3 vP; varying vec3 vN; varying vec2 vU; uniform vec3 view_position; uniform vec4 ed_car; uniform float ed_flash;
      float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      void main(void) {
        vec3 v = vP - view_position; float t = ed_car.w, d = length(v), c = distance(vP, ed_car.xyz), near = 1.0 - smoothstep(12.0, 40.0, d); if (near <= 0.0) discard;
        float behind = dot(-v, vN) < 0.0 ? 0.0 : 1.0;                                            // the camera is outside, looking in: only a hint
        vec2 g = vU / 1.25, cell = floor(g), f = abs(fract(g) - 0.5), w = fwidth(g) * 0.75; vec2 l2 = smoothstep(vec2(0.462) - w, vec2(0.485) + w, f); float line = max(l2.x, l2.y) * mix(1.0, 0.35, clamp(max(w.x, w.y) * 5.0, 0.0, 1.0));
        float r = hash(cell), on = pow(0.5 + 0.5 * sin(t * (0.6 + r * 1.7) + r * 40.0), 6.0), wave = exp(-pow((c - mod(t * 7.0, 26.0)) * 0.55, 2.0)) * (1.0 - smoothstep(8.0, 26.0, c)), touch = (1.0 - smoothstep(1.0, 7.5, c));
        float up = 1.0 - smoothstep(0.12, 1.0, vU.y / ${TOP}.0 + 0.10 * r), foot = exp(-max(vU.y, 0.0) * 1.4);
        float veil = (0.30 + 0.22 * on + 0.30 * near * near) * up, a = clamp(veil + line * (0.55 + 0.45 * touch) * up + wave * 0.35 * up + foot * 0.35 + touch * (0.22 + 0.5 * ed_flash) * up, 0.0, 0.93);
        vec3 col = mix(vec3(0.36, 0.17, 0.74), vec3(0.55, 0.28, 0.98), on * 0.8 + 0.2 * up); col = mix(col, vec3(0.80, 0.62, 1.0), clamp(line * 0.75 + wave * 0.5 + foot * 0.5, 0.0, 1.0)); col = mix(col, vec3(1.0, 0.86, 1.0), touch * clamp(line + ed_flash * 0.6, 0.0, 1.0));
        a *= near * mix(0.10, 1.0, behind); gl_FragColor = vec4(col, a);
      }` });
    m.blendType = pc.BLEND_NORMAL; m.depthWrite = false; m.cull = pc.CULLFACE_NONE; m.update();
    m.setParameter('ed_car', new Float32Array(4)); m.setParameter('ed_flash', 0); const mi = new pc.MeshInstance(mesh, m); mi.cull = false; const e = Edge.e = new pc.Entity('edge'); e.addComponent('render', { meshInstances: [mi], castShadows: false, receiveShadows: false }); root.addChild(e);
    const B = play, CAR = new Float32Array(4); let time = 0, flash = 0, held = 0, said = 0;
    // p: middle of the car, c: camera. Returns true once, when the car runs into the wall
    Edge.step = (dt, p, c, speed) => {
      time += dt; flash = Math.max(0, flash - dt * 1.6); said -= dt; const gap = Math.min(p[0] - B[0], B[1] - p[0], p[2] - B[2], B[3] - p[2]), eye = Math.min(c.x - B[0], B[1] - c.x, c.z - B[2], B[3] - c.z); e.enabled = eye < 42; if (!e.enabled) return false;
      CAR[0] = p[0]; CAR[1] = p[1]; CAR[2] = p[2]; CAR[3] = time; m.setParameter('ed_car', CAR); m.setParameter('ed_flash', flash); const hit = gap < 5.06; if (hit && !held) flash = 1; held = hit; if (hit && said <= 0) { said = 7; return true; } return false;
    };
  };
  // on the small map: everything past the edge in purple squares
  Edge.map = (g, X, Z, W, H, play) => { const [a, b, c, d] = [X(play[0] * 100), X(play[1] * 100), Z(play[2] * 100), Z(play[3] * 100)]; g.save(); g.beginPath(); g.rect(0, 0, W, H); g.rect(a, c, b - a, d - c); g.clip('evenodd'); g.fillStyle = Edge.tint = '#34285a'; g.fillRect(0, 0, W, H); g.strokeStyle = '#5a4795'; g.lineWidth = 1; g.beginPath(); for (let x = 0; x < W; x += 7) { g.moveTo(x, 0); g.lineTo(x, H); } for (let y = 0; y < H; y += 7) { g.moveTo(0, y); g.lineTo(W, y); } g.stroke(); g.restore(); g.strokeStyle = '#9b78f0'; g.lineWidth = 3; g.strokeRect(a, c, b - a, d - c); };
}
