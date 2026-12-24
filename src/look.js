// Look: how vehicles are shaded and what they mirror, and the camera's exposure.
//
//   Look.init(app)            before the first vehicle material is made
//   Look.material(kind, o)    'gloss' | 'matte' | 'glass' | 'lamps'; o: {inst, metal, wheel, inside}
//   Look.build(cars, colour)  generator: the simple city that paint and glass mirror; cars = parked ones
//   Look.step(dt, P, eye, f)  exposure: the eye opens in the shade of buildings and closes in the sun
//   Look.mirror(x, y, z, all) called before a picture is drawn: renders one or two sides of the mirror cube
//   Look.lamp(...)            a soft glow round a lit lamp, for this frame
//
// The mirror cube: a small picture of the street in all directions, taken from the player's car. What it shows is not the real city but a model of
// it in one mesh: walls with windows, crowns, parked cars, streets, and the real sky. That is one draw per side and no other program.
const Look = {}; window.Look = Look;
{
  const RANGE = 8, EYE = 1.0; // brightest value the cube can hold (stored as a square root); its height above the road
  const AHEAD = [4, 7, 10, 13, 17]; /* the eye is about 4 m behind the car's middle */ let app, dev, S = null, now = 0, mean = 0, turning = false;

  // ---------- vehicle materials. vObj: the place on the car, in the car's own frame, ground at 0
  const VARY = 'varying vec3 vObj;', OBJ = '\n  vObj = vertex_position.xyz + vec3(0.0, LKY, 0.0);\n';
  const DECL = `
    varying vec3 vObj; uniform samplerCube mir_map; uniform vec4 mir_c[6];
    #ifdef LKTYRE
      varying vec3 vWh;
      uniform vec4 lk_size;
      float lkRub;
    #endif
    float lkPaint, lkMetal, lkMatte, lkLamp, lkAO, lkVar, lkRim; `;
  // what a spot is: the paint, a fixed colour under lacquer, or something dull. Meshes that hold several parts say so in the vertex alpha: 1 paint, .2 matte, .1 lamp, 0 the rest
  const ALBEDO = `
    uniform vec3 material_diffuse;
    void getAlbedo() {
      vec4 c = clamp(vVertexColor, 0.0, 1.0); float hi = max(c.r, max(c.g, c.b)), lo = min(c.r, min(c.g, c.b));
      lkPaint = smoothstep(0.35, 0.9, c.a); lkMetal = 0.0; lkLamp = 0.0; lkMatte = 0.0;
      #if LK == 0
        lkMatte = smoothstep(0.15, 0.17, c.a) * (1.0 - smoothstep(0.23, 0.35, c.a)); lkLamp = smoothstep(0.05, 0.08, c.a) * (1.0 - smoothstep(0.12, 0.15, c.a));
      #elif LK == 1
        lkMatte = 1.0;
      #elif LK == 3
        lkLamp = 1.0;
      #endif
      vec3 p = LKPAINT; lkMetal = lkPaint * LKMETAL;
      lkRim = lkMatte * smoothstep(0.16, 0.34, lo) * (1.0 - smoothstep(0.66, 0.8, lo)) * step(vObj.y, 0.9) * step(0.5, abs(vObj.x) + LKWHEEL); // bright metal among the dull parts: wheels
      dAlbedo = c.rgb * mix(vec3(1.0), p, lkPaint);
      #ifdef LKFLAKE
        { vec3 q = vObj * 620.0, w = fwidth(q); float near = 1.0 - smoothstep(0.35, 1.1, max(w.x, max(w.y, w.z))); if (near > 0.0) { float k = fract(sin(dot(floor(q), vec3(12.9898, 78.233, 37.719))) * 43758.5453); dAlbedo *= 1.0 + near * lkPaint * (6.0 * smoothstep(0.90, 1.0, k) - 0.3); } } // flakes under the lacquer, a millimetre and a half: only from close by
      #endif
      #ifdef LKOWN
        if (lkLamp > 0.5) dAlbedo *= 1.0 - 0.88 * step(0.3, c.r) * step(c.g, 0.4 * c.r); // a red lamp that is off is dark glass: with the low sun on it, it looked lit
      #endif
      dAlbedo *= mix(1.0 - 0.94 * step(0.05, c.r) * step(c.g, 0.4 * c.r), 1.0, LKLINE); // the part of the tail's line that is not lit yet is dark glass
      dAlbedo = mix(dAlbedo, max(dAlbedo, vec3(0.012, 0.0122, 0.0128)), lkMatte); // rubber and plastic are never black
      #ifdef LKTYRE
        lkRim *= step(length(vWh.yz), 0.77 * lk_size.x); wheel(hi);
      #endif
    }`;
  // ---------- the player's wheels. The shape is a smooth tyre; what is finer is drawn here, and thinned out before it could shimmer. vWh: the place on the wheel itself, which
  // turns; vObj: the same place as it stands under the car, so that light and shade do not turn with it. The foot is pressed flat where it meets the road, and the wall bulges above it
  const WHEELVS = `
    varying vec3 vWh; vec3 lkAt;
    uniform vec4 lk_size;
    uniform vec4 lk_spin;
    uniform vec4 lk_up;`,
    PRESS = `
      float r_ = length(localPos.yz) / lk_size.x;
      vec3 at = vec3(localPos.x, lk_spin.y * localPos.y - lk_spin.x * localPos.z, lk_spin.x * localPos.y + lk_spin.y * localPos.z);
      if (r_ > 0.79) { float low = dot(at, lk_up.xyz) + lk_up.w; at.x += sign(at.x) * lk_spin.z * (1.0 - smoothstep(0.0, 0.075, low)) * (1.0 - smoothstep(0.94, 1.0, r_)); at += lk_up.xyz * max(0.0, -low); }
      lkAt = at; localPos = vec3(at.x, lk_spin.y * at.y + lk_spin.x * at.z, lk_spin.y * at.z - lk_spin.x * at.y);
      return localPos;`,
    WHEEL = `
    // lk_size: radius, half width, blur of the turning rim, how warm the tread is
    void wheel(float hi) {
      float r = length(vWh.yz), q = r / lk_size.x, u = abs(vWh.x) / lk_size.y, b = lk_size.z, px = fwidth(vWh.y) + fwidth(vWh.z), wx = 0.75 * fwidth(vWh.x) + 0.0002;
      lkRub = lkMatte * step(0.79, q); float ao = min(1.0, hi / 0.0137), a = atan(vWh.z, vWh.y);
      // tread: two pairs of grooves along it, sipes across it that lean to the shoulder
      float d = min(abs(abs(vWh.x) - 0.23 * lk_size.y), abs(abs(vWh.x) - 0.60 * lk_size.y)), g = (1.0 - smoothstep(0.0048 - wx, 0.0048 + wx, d)) * min(1.0, 0.006 / wx);
      float t = fract(a * 9.5493 + u * u * 1.2 + 0.25 * sign(vWh.x)), wt = px + 0.0002, s = (1.0 - smoothstep(0.0020 - wt, 0.0020 + wt, (0.5 - abs(t - 0.5)) * 0.036)) * min(1.0, 0.0022 / wt) * mix(0.35, 1.0, step(0.62, u)) * (1.0 - b);
      vec3 tread = mix(vec3(0.0300, 0.0288, 0.0272), vec3(0.0225, 0.0220, 0.0216), lk_size.w) * (1.0 - 0.80 * max(g, s * step(u, 0.97)));
      // wall: a serrated band under the shoulder, raised marks in two arcs, a ridge over the rim
      float fine = min(1.0, 0.004 / px), m = a * 27.0, k = fract(sin(floor(m) * 12.9898) * 43758.5453), arc = smoothstep(0.35, 0.45, abs(sin(a)));
      float mark = step(0.3, k) * smoothstep(0.10, 0.10 + 7.0 * px, fract(m)) * (1.0 - smoothstep(1.0 - 7.0 * px, 1.0, fract(m))) * smoothstep(0.856, 0.860, q) * (1.0 - smoothstep(0.894, 0.898, q)) * arc;
      float ribs = sin(a * 240.0) * smoothstep(0.915, 0.920, q) * (1.0 - smoothstep(0.945, 0.950, q)) * (1.0 - smoothstep(0.003, 0.010, px));
      vec3 wall = vec3(0.0245, 0.0240, 0.0235) * (1.0 + (1.0 - b) * (0.75 * mark * fine + 0.30 * ribs) + 0.35 * (1.0 - smoothstep(0.820, 0.828, q))) * mix(vec3(1.0), vec3(1.30, 1.24, 1.14), smoothstep(0.90, 0.97, q));
      dAlbedo = mix(dAlbedo, mix(wall, tread, smoothstep(0.955, 0.970, q)) * ao, lkRub);
      float turn = b * 0.88 * step(q, 0.768); dAlbedo = mix(dAlbedo, material_diffuse * mix(0.70, 0.46, q) + 0.004, turn); lkPaint = mix(lkPaint, 0.55, turn); lkMetal = mix(lkMetal, 0.55, turn); lkMatte = mix(lkMatte, 0.30, turn); lkRim *= 1.0 - turn;
      dAlbedo *= mix(1.0, mix(0.42, 1.0, smoothstep(0.18, 0.66, q)), lkPaint * (1.0 - lkRub)); // deep in the bowl less light gets to the lacquer
    }`;
  const NORMAL = `
    void getNormal() {
      dNormalW = dVertexNormalW; vec3 a = dFdx(vNormalW), b = dFdy(vNormalW); lkVar = min(0.10, 0.45 * (dot(a, a) + dot(b, b))); // a bend smaller than a pixel spreads the highlight, so that thin glints do not crawl
      lkAO = mix(0.34, 1.0, smoothstep(-0.28, 0.55, vObj.y + 0.42 * dNormalW.y));
      #if LK == 1
        lkAO *= mix(1.0, 0.60, LKIN * step(abs(vObj.x), 0.66) * smoothstep(0.30, 0.36, vObj.y) * (1.0 - smoothstep(0.78, 1.25, vObj.y) * 0.55)); // the cabin gets its light through the windows only
      #endif
      #ifdef LKTYRE
        lkAO *= mix(1.0, 0.30, smoothstep(1.35 * lk_size.x, 1.95 * lk_size.x, vObj.y)) * mix(0.45, 1.0, smoothstep(0.0, 0.07, vObj.y)); // up in the arch, and in the fold where it meets the road
      #endif
    }`;
  const GLOSS = `
    float lkSoft(float g) { float r = 1.0 - g; r *= r; return 1.0 - sqrt(sqrt(r * r + lkVar)); }
    void getGlossiness() {
      #if LK == 2
        float g = 0.93;
      #else
        float g = mix(0.60, mix(0.45, 0.64, lkMetal), lkPaint); g = mix(g, mix(0.30, 0.72, lkRim), lkMatte); g = mix(g, 0.86, lkLamp);
        #ifdef LKTYRE
          g = mix(g, 0.27, lkRub);
        #endif
      #endif
      dGlossiness = lkSoft(g);
    }`;
  const METAL = `void getMetalness() { dMetalness = max(lkMetal * 0.55, lkRim * 0.92);
      #if LK == 3
        dMetalness = 0.85 * smoothstep(0.25, 0.5, min(dAlbedo.r, min(dAlbedo.g, dAlbedo.b)));
      #endif
    }`;
  const COAT = `void getClearCoat() { ccSpecularity = 1.0 - lkMatte;
      #ifdef LKTYRE
        ccSpecularity *= 0.55;
      #endif
    }`, COATG = `void getClearCoatGlossiness() {
      #ifdef LKTYRE
        ccGlossiness = lkSoft(0.70); // the rims are satin
      #else
        ccGlossiness = lkSoft(0.92);
      #endif
    }`;
  const COATN = `void getClearCoatNormal() { vec3 q = vObj * 58.0; ccNormalW = normalize(dVertexNormalW + 0.0022 * vec3(sin(q.y + 1.7 * sin(q.z * 0.6)), sin(q.x + 1.3 * sin(q.y * 0.7)), sin(q.z + 1.9 * sin(q.x * 0.5)))); }`; // lacquer is never quite flat
  // light sources burn, reflectors and housings do not
  const EMIT = `
    uniform vec3 material_emissive; uniform float material_emissiveIntensity;
    void getEmission() {
      dEmission = vec3(0.0);
      #if LK == 0 || LK == 3
        vec3 c = clamp(vVertexColor.rgb, 0.0, 1.0); float lo = min(c.g, c.b), white = step(0.93, min(c.r, lo)), red = step(0.6, c.r) * step(c.g, 0.4), dim = step(0.3, c.r) * step(c.r, 0.6) * step(c.g, 0.1);
        float f = saturate(dot(dNormalW, dViewDirW)); f = 0.45 + 1.1 * f * f; // brightest seen straight on
        vec2 q = vObj.xy * 130.0, w = fwidth(q); q = cos(q * 6.2832); f *= 1.0 + 0.28 * q.x * q.y * (1.0 - smoothstep(0.25, 0.6, max(w.x, w.y))); // a row of diodes under the lens
        dEmission = lkLamp * f * (vec3(1.0, 0.98, 0.94) * white * LKFRONT + mix(vec3(1.0, 0.012, 0.010), vec3(1.0, 0.020, 0.010), smoothstep(6.0, 16.0, LKREAR)) * red * (0.4 + 0.6 * step(c.g, 0.12)) * LKREAR * LKLINE + c * dim * 0.25 * LKREAR);
      #endif
    }`;
  const FRESNEL = `
    float pow5(float x) { float x2 = x * x; return x2 * x2 * x; }
    vec3 getFresnel(float cosTheta, float gloss, vec3 specularity) { float f = pow5(1.0 - saturate(cosTheta));
      #if LK == 2
        float once = 0.043 + 0.957 * f; return vec3(2.0 * once / (1.0 + once)); // a pane mirrors twice, at its outer and its inner face
      #endif
      return specularity + (max(vec3(gloss * gloss), specularity) - specularity) * f; }
    float getFresnelCC(float cosTheta) { return 0.052 + 0.948 * pow5(1.0 - saturate(cosTheta)); }`;
  // The cube was taken from one spot, a car is metres long: walk along the mirrored ray to the road or to where the house fronts stand, and look there from
  // the cube's own middle. Other cars have the street of the player's car, seen from their own place in it.
  const REFLECT = `
    uniform float material_reflectivity;
    uniform float lk_dim; // share taken from the mirror image, for the player's paint seen from the seat
    vec3 calcReflection(vec3 r, float gloss) {
      vec3 a = abs(r); int f = a.x > a.y && a.x > a.z ? (r.x > 0.0 ? 0 : 1) : a.y > a.z ? (r.y > 0.0 ? 2 : 3) : (r.z > 0.0 ? 4 : 5);
      vec3 o = vPositionW - mir_c[f].xyz; o.xz *= 1.0 - smoothstep(3.0, 8.0, length(o.xz)); o.y = clamp(vObj.y, 0.0, 3.0) - ${EYE.toFixed(1)};
      float road = max(0.03, vObj.y) / max(-r.y, 0.001), t = min(min(road, 13.0 / max(length(r.xz), 0.05)), 40.0);
      vec3 dx = dFdx(r), dy = dFdy(r); float lod = max(0.5 * log2(max(dot(dx, dx), dot(dy, dy)) + 1e-9) + LKSIZE - 1.0, (1.0 - gloss) * 9.0 - 0.7);
      vec3 c = textureLod(mir_map, r * t + o, clamp(lod, 0.0, LKSIZE - 1.0)).rgb;
      float dark = r.y < 0.0 ? mix(0.34, 1.0, smoothstep(0.0, 1.2, road)) : 1.0; // the car shades the road beside it
      return processEnvironment(c * c * ${RANGE}.0 * dark * mix(lkAO, 1.0, 0.45) * (1.0 - lk_dim));
    }
    void addReflection(vec3 r, float gloss) { dReflection += vec4(calcReflection(r, gloss), material_reflectivity); }`;

  Look.material = (kind, o = {}) => {
    const m = new pc.StandardMaterial(), src = pc.ShaderChunks.get(dev, pc.SHADERLANGUAGE_GLSL), c = m.shaderChunks.glsl, LK = { gloss: 0, matte: 1, glass: 2, lamps: 3 }[kind] ?? 0, F = v => Number(v).toFixed(3);
    const def = `\n#define LK ${LK}\n#define LKSIZE ${F(Math.log2(Look.size))}\n#define LKIN ${F(o.inside ? 1 : 0)}\n#define LKWHEEL ${F(o.wheel ? 1 : 0)}\n` + (o.wheel ? '#define LKTYRE\n' : '') + (o.inst ? '' : '#define LKOWN\n') + (o.flake ? '#define LKFLAKE\n' : '') + (o.inst ? '#define LKPAINT abs(vInst.rgb)\n#define LKMETAL step(vInst.r, -0.00001)\n#define LKFRONT (vInst.b < 0.0 ? 0.0 : 2.6)\n#define LKREAR (vInst.b < 0.0 ? 0.04 : vInst.g < 0.0 ? 5.0 : 0.7)\n' : `#define LKPAINT material_diffuse\n#define LKMETAL ${F(o.metal ? 1 : 0)}\n#define LKFRONT material_emissiveIntensity\n#define LKREAR material_emissiveIntensity\n`);
    // fill: the red line of the player's tail burns only this far from the middle, in metres (main.js: ignite)
    const sweep = o.fill ? '\nuniform float lk_fill;\n#define LKLINE clamp((lk_fill - abs(vObj.x)) * 14.0, 0.0, 1.0)\n' : '\n#define LKLINE 1.0\n';
    if (o.fill) m.setParameter('lk_fill', 0);
    m.useMetalness = true; m.diffuseVertexColor = true; m.metalness = .5; m.gloss = kind === 'matte' ? .3 : .9; m.emissive = new pc.Color(1, 1, 1); m.emissiveIntensity = 1; m.shaderChunksVersion = '2.24';
    c.set('litUserDeclarationPS', def + DECL + sweep); c.set('litUserDeclarationVS', VARY + (o.wheel ? WHEELVS : '')); c.set('litUserMainEndVS', o.wheel ? '\n  vWh = vertex_position.xyz;\n  vObj = lkAt + vec3(0.0, lk_size.x, 0.0);\n' : OBJ.replace('LKY', F(0)));
    if (o.wheel) { const t = src.get('transformCoreVS'), k = t.lastIndexOf('return localPos;'); c.set('transformCoreVS', t.slice(0, k) + PRESS + t.slice(k + 16)); }
    for (const [k, v] of [['diffusePS', o.wheel ? ALBEDO.replace('void getAlbedo', WHEEL + '\n    void getAlbedo') : ALBEDO], ['normalMapPS', NORMAL], ['glossPS', GLOSS], ['metalnessPS', METAL], ['emissivePS', EMIT], ['fresnelSchlickPS', FRESNEL], ['reflectionEnvPS', REFLECT], ['ambientPS', src.get('ambientPS').replace('skyOpen(vPositionW, worldNormal)', 'skyOpen(vPositionW, worldNormal) * lkAO')]]) c.set(k, v);
    if (kind === 'gloss') { m.clearCoat = 1; m.clearCoatGloss = .92; c.set('clearCoatPS', COAT); c.set('clearCoatGlossPS', COATG); c.set('clearCoatNormalPS', COATN); }
    if (kind === 'glass') { m.opacity = o.opacity || .8; m.blendType = pc.BLEND_NORMAL; m.depthWrite = false; m.opacityFadesSpecular = false; c.set('opacityPS', 'uniform float material_opacity;\n void getOpacity() { dAlpha = material_opacity * mix(1.0, 0.12, step(0.9, vVertexColor.a)); }'); /* alpha 1: a clear cover over a lamp */ }
    m.setParameter('lk_dim', 0); /* efficiency round: a material without a value of its own took over whatever the one drawn before it had */ if (o.inst) Fade.inst(m); m.update(); return m;
  };
  // several parts in one mesh, each marked with what it is made of (see ALBEDO)
  Look.join = parts => Fade.join(parts, p => p.name === 'matte' || p.name === 'wheels' ? 51 : p.name === 'lamps' || p.name === 'brake' ? 26 : 0); // efficiency: done while joining

  // ---------- the mirror cube
  const FACES = [[[0, 0, -1], [0, -1, 0], [1, 0, 0]], [[0, 0, 1], [0, -1, 0], [-1, 0, 0]], [[1, 0, 0], [0, 0, 1], [0, 1, 0]], [[1, 0, 0], [0, 0, -1], [0, -1, 0]], [[1, 0, 0], [0, -1, 0], [0, 0, 1]], [[-1, 0, 0], [0, -1, 0], [0, 0, -1]]]; // what goes right, up and into each side of a cube map
  const SKY = 0, GROUND = 1, WALL = 2, CROWN = 3, SHELL = 4;
  const VS = `
    attribute vec3 aPos; attribute vec4 aNor; attribute vec4 aCol; uniform vec3 mir_eye; uniform vec3 mir_s; uniform vec3 mir_t; uniform vec3 mir_r; varying vec3 vP; varying vec3 vN; varying vec4 vC;
    void main(void) { vN = aNor.xyz; vC = aCol; vec3 v = aCol.a < 0.02 ? aPos : aPos - mir_eye; vP = v + mir_eye; float w = dot(v, mir_r); gl_Position = vec4(dot(v, mir_s), dot(v, mir_t), aCol.a < 0.02 ? w * 0.99999 : w * 1.0004 - 0.5, w); }`;
  const FS = () => `
    ${Sky.glsl.HAZEFN} ${Sky.glsl.SKYCOL} ${Sky.glsl.MAP}
    varying vec3 vP; varying vec3 vN; varying vec4 vC; uniform vec3 mir_eye; uniform sampler2D mir_surf; uniform vec4 mir_surfR;
    void main(void) {
      vec3 v = vP - mir_eye, d = normalize(v), n = normalize(vN), al = vC.rgb * vC.rgb, c; float l = length(v), kind = floor(vC.a * 6.375 + 0.5), cl;
      if (kind < 0.5) { c = skyKnee(skyColour(normalize(vec3(d.x, max(d.y, 0.012), d.z)), cl)); float C = max(0.0, dot(d, sky_sun.xyz)); c += sky_sunRGB * (0.5 * pow(C, 400.0) + 0.10 * pow(C, 40.0)); }
      else {
        vec4 city = skyCity(vP, n); vec3 refl = vec3(0.0); float lit = skyFarSun(vP, n);
        if (kind < 1.5) { float s = texture2D(mir_surf, (vP.xz - mir_surfR.xy) * mir_surfR.zw).r; al = mix(vec3(0.125, 0.122, 0.118), vec3(0.30, 0.29, 0.27), smoothstep(0.2, 0.45, s)); al = mix(al, vec3(0.09, 0.12, 0.045), smoothstep(0.6, 0.95, s)); }
        else if (kind < 2.5) { // windows by storey, a glazed ground floor
          float h = vP.y - city.a, shop = 1.0 - smoothstep(3.9, 4.1, h); vec2 g = vec2(dot(vP.xz, vec2(-n.z, n.x)) / mix(3.1, 4.6, shop), h / 3.9), w = fwidth(g) + 1e-4, b = mix(vec2(0.23, 0.20), vec2(0.08, 0.14), shop);
          vec2 k = smoothstep(b - w, b + w, 0.5 - abs(fract(g) - 0.5)); float glass = mix(k.x * k.y, (1.0 - 2.0 * b.x) * (1.0 - 2.0 * b.y), smoothstep(0.4, 1.0, max(w.x, w.y))); vec3 r = reflect(d, n);
          al = mix(al, mix(vec3(0.022, 0.026, 0.03), al, 0.62), glass); /* dark panes in a sunlit brick wall, bent over black paint, looked like a leopard's coat: only a breath darker than the wall */ refl = skyHaze(r) * glass * (0.07 + 0.30 * pow(1.0 - abs(dot(d, n)), 4.0)) * mix(0.35, 1.0, smoothstep(0.02, 0.35, r.y));
        }
        else if (kind < 3.5) { al *= 0.65 + 0.7 * fract(sin(dot(floor(vP * 1.6), vec3(12.99, 78.23, 37.72))) * 43758.5); lit = max(lit, 0.35 * step(city.r, vP.y)); }
        float sun = kind > 2.5 && kind < 3.5 ? 0.35 + 0.45 * max(0.0, dot(n, sky_sun.xyz)) : max(0.0, dot(n, sky_sun.xyz));
        c = al * (sky_sunRGB * sun * lit + sky_amb * skyOpen(vP, n) * (0.72 + 0.28 * n.y)) + refl; c = mix(skyHaze(d), c, exp(-l * sky_sun.w));
      }
      c = mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, 0.66); gl_FragColor = vec4(sqrt(clamp(c / ${RANGE}.0, 0.0, 1.0)), 1.0);
    }`;

  Look.init = (a, small) => {
    app = a; dev = app.graphicsDevice; Look.size = 256; const N = Look.size;
    const cube = new pc.Texture(dev, { name: 'street mirror', cubemap: true, width: N, height: N, format: pc.PIXELFORMAT_RGBA8, mipmaps: true, minFilter: pc.FILTER_LINEAR_MIPMAP_LINEAR, magFilter: pc.FILTER_LINEAR, addressU: pc.ADDRESS_CLAMP_TO_EDGE, addressV: pc.ADDRESS_CLAMP_TO_EDGE }); cube.keep = true;
    dev.scope.resolve('mir_map').setValue(cube); Look.C = new Float32Array(24); dev.scope.resolve('mir_c[0]').setValue(Look.C); Look.cube = cube; glows();
  };

  Look.build = function* (cars, colour) {
    const V = new City.Col(), N = new City.Col(Int8Array), C = new City.Col(Uint8Array), cells = new Map(), CELL = 48, tall = [], q8 = v => Math.max(0, Math.min(255, Math.round(Math.sqrt(v) * 255))); let into; // positions, normals, colours; triangles by city cell
    const at = (x, z) => { const k = Math.floor(x / CELL) * 4096 + Math.floor(z / CELL); into = cells.get(k); if (!into) cells.set(k, into = { x: (Math.floor(x / CELL) + .5) * CELL, z: (Math.floor(z / CELL) + .5) * CELL, i: [] }); return into; };
    const v = (x, y, z, a, b, c, col, kind) => { V.push(x, y, z); N.push(Math.round(a * 127), Math.round(b * 127), Math.round(c * 127)); C.push(q8(col[0]), q8(col[1]), q8(col[2]), kind * 40); return V.length / 3 - 1; }, tri = (...i) => into.i.push(...i), lin = h => [h >> 16 & 255, h >> 8 & 255, h & 255].map(w => Math.pow(w / 255, 2.2));
    // sky box, always drawn last
    { const s = 10; for (let i = 0; i < 8; i++) v(i & 1 ? s : -s, i & 2 ? s : -s, i & 4 ? s : -s, 0, 1, 0, [0, 0, 0], SKY); } const box = [0, 1, 3, 0, 3, 2, 4, 6, 7, 4, 7, 5, 0, 2, 6, 0, 6, 4, 1, 5, 7, 1, 7, 3, 2, 3, 7, 2, 7, 6, 0, 4, 5, 0, 5, 1];
    // ground, following the hills
    const g = City.d.h, G = 24, gx0 = -460, gz0 = -420, gw = 68, gh = 36; for (let j = 0; j <= gh; j++) for (let i = 0; i <= gw; i++) { const x = gx0 + i * G, z = gz0 + j * G; v(x, City.h(x, z), z, 0, 1, 0, [.09, .09, .09], GROUND); }
    for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) { at(gx0 + (i + .5) * G, gz0 + (j + .5) * G); const k = 8 + j * (gw + 1) + i; tri(k, k + 1, k + gw + 2, k, k + gw + 2, k + gw + 1); } yield;
    // walls: the outline of every building
    for (const q of Buildings.list || []) { if (q.drop || q.gone || !q.b[8] || /^(open|park|fuel)$/.test(q.special || '')) continue; const y0 = q.b[2] / 100 - 1, y1 = q.b[3] / 100, col = lin(q.b[7] || 0x9a9488).map(w => Math.max(.05, Math.min(.6, w))); for (const e of q.b[8]) { const x0 = e[0] / 100, z0 = e[1] / 100, x1 = e[2] / 100, z1 = e[3] / 100, L = Math.hypot(x1 - x0, z1 - z0); if (L < 1.2) continue; const nx = (z1 - z0) / L, nz = -(x1 - x0) / L; // the same side as class Face in buildings.js
        const cell = at((x0 + x1) / 2, (z0 + z1) / 2), k = v(x0, y0, z0, nx, 0, nz, col, WALL); v(x1, y0, z1, nx, 0, nz, col, WALL); v(x1, y1, z1, nx, 0, nz, col, WALL); v(x0, y1, z0, nx, 0, nz, col, WALL); if (y1 - y0 > 24) { into = { x: (x0 + x1) / 2, z: (z0 + z1) / 2, i: [] }; tall.push(into); } tri(k, k + 1, k + 2, k, k + 2, k + 3); into = cell; } } yield;
    // crowns
    for (const t of Plants.trees || []) { if (t.h < 2) continue; at(t.x, t.z); const palm = /[DNU]/.test(t.code), r = palm ? 1.9 : Math.min(4.2, Math.max(1, t.h * .30)), y = t.y + t.h * (palm ? .92 : .66), h = palm ? .9 : t.h * .34, col = palm ? [.07, .085, .035] : t.warm > .35 ? [.20, .11, .04] : [.055, .075, .028], k = v(t.x, y + h, t.z, 0, 1, 0, col, CROWN); v(t.x, y - h, t.z, 0, -1, 0, col, CROWN); for (let i = 0; i < 6; i++) { const a = i * 1.0472 + t.yaw, c = Math.cos(a), s = Math.sin(a), w = r * (.86 + .28 * ((i * 7 + t.r * 13) % 1)); v(t.x + c * w, y + h * .12 * (i % 2 ? 1 : -1), t.z + s * w, c * .9, .35, s * .9, col, CROWN); } for (let i = 0; i < 6; i++) tri(k, k + 2 + i, k + 2 + (i + 1) % 6, k + 1, k + 2 + i, k + 2 + (i + 1) % 6); if (!palm && t.h > 4) { const w = .16, b = v(t.x - w, t.y, t.z, 0, 0, 1, [.10, .085, .07], SHELL); v(t.x + w, t.y, t.z, 0, 0, 1, [.10, .085, .07], SHELL); v(t.x, y, t.z, 0, 0, 1, [.10, .085, .07], SHELL); v(t.x, t.y, t.z - w, 1, 0, 0, [.10, .085, .07], SHELL); v(t.x, t.y, t.z + w, 1, 0, 0, [.10, .085, .07], SHELL); tri(b, b + 1, b + 2, b + 3, b + 4, b + 2); } } yield;
    for (const s of cars) { at(s.x, s.z); const k = V.length / 3; shell(s, colour(s), (x, y, z, a, b, c, col) => v(x, y, z, a, b, c, col, SHELL)); for (const i of SHELLI) into.i.push(k + i); } yield;
    const n = V.length / 3, D = new ArrayBuffer(n * 20), f = new Float32Array(D), b = new Int8Array(D), u = new Uint8Array(D); { const P = V.a, Q = N.a, K = C.a; for (let i = 0; i < n; i++) { for (let q = 0; q < 3; q++) { f[i * 5 + q] = P[i * 3 + q]; b[i * 20 + 12 + q] = Q[i * 3 + q]; } for (let q = 0; q < 4; q++) u[i * 20 + 16 + q] = K[i * 4 + q]; } V.free(); N.free(); C.free(); } yield;
    const fmt = new pc.VertexFormat(dev, [{ semantic: pc.SEMANTIC_POSITION, components: 3, type: pc.TYPE_FLOAT32 }, { semantic: pc.SEMANTIC_NORMAL, components: 4, type: pc.TYPE_INT8, normalize: true }, { semantic: pc.SEMANTIC_COLOR, components: 4, type: pc.TYPE_UINT8, normalize: true }]), vb = new pc.VertexBuffer(dev, fmt, n, { data: D }), list = [...cells.values(), ...tall].map(c => ({ x: c.x, z: c.z, r: tall.includes(c) ? 420 : 115, i: Uint32Array.from(c.i) })), CAP = 60000, I = new Uint32Array(CAP);
    // which ground is road, kerbed or grass: one byte per 1.5 m
    const sw = 916, sh = 416, sx = -350, sz = -300, SS = 1.5, surf = new Uint8Array(sw * sh); for (let j = 0; j < sh; j++) { for (let i = 0; i < sw; i++) surf[j * sw + i] = City.surf(sx + (i + .5) * SS, sz + (j + .5) * SS) * 127; if (!(j & 63)) yield; }
    const st = Tex.sent(new pc.Texture(dev, { name: 'mirror ground', width: sw, height: sh, format: pc.PIXELFORMAT_R8, mipmaps: false, minFilter: pc.FILTER_LINEAR, magFilter: pc.FILTER_LINEAR, addressU: pc.ADDRESS_CLAMP_TO_EDGE, addressV: pc.ADDRESS_CLAMP_TO_EDGE, levels: [surf] })); dev.scope.resolve('mir_surf').setValue(st); dev.scope.resolve('mir_surfR').setValue([sx, sz, 1 / (sw * SS), 1 / (sh * SS)]);
    const shader = pc.ShaderUtils.createShader(dev, { uniqueName: 'streetMirror', attributes: { aPos: pc.SEMANTIC_POSITION, aNor: pc.SEMANTIC_NORMAL, aCol: pc.SEMANTIC_COLOR }, vertexGLSL: VS, fragmentGLSL: FS() });
    const DYN = 20, dynD = new ArrayBuffer(DYN * SHELLN * 20), dvb = new pc.VertexBuffer(dev, fmt, DYN * SHELLN, { usage: pc.BUFFER_DYNAMIC, data: dynD }), dyI = new Uint16Array(DYN * SHELLI.length); for (let i = 0; i < DYN; i++) SHELLI.forEach((w, q) => dyI[i * SHELLI.length + q] = i * SHELLN + w);
    const pass = FACES.map((F, i) => { const rt = new pc.RenderTarget({ name: 'mirror' + i, colorBuffer: Look.cube, face: i, depth: true, samples: 1 }), p = new pc.RenderPass(dev); p.init(rt); p.setClearColor(new pc.Color(0, 0, 0, 1)); p.setClearDepth(1); p.name = 'mirror' + i; p.execute = () => draw(i); p.mips = p.colorOps; return p; });
    S = { vb, ib: new pc.IndexBuffer(dev, pc.INDEXFORMAT_UINT32, CAP, pc.BUFFER_DYNAMIC, I.buffer), I, list, box, shader, pass, n: 0, x: 1e9, z: 1e9, face: 0, dvb, dynD, dib: new pc.IndexBuffer(dev, pc.INDEXFORMAT_UINT16, dyI.length, pc.BUFFER_STATIC, dyI), dn: 0, DYN, colour, set: Object.fromEntries(['mir_eye', 'mir_s', 'mir_t', 'mir_r'].map(k => [k, dev.scope.resolve(k)])), prim: { type: pc.PRIMITIVE_TRIANGLES, base: 0, baseVertex: 0, count: 0, indexed: true }, prim2: { type: pc.PRIMITIVE_TRIANGLES, base: 0, baseVertex: 0, count: 0, indexed: true } };
    Look.stats = { verts: n, tris: list.reduce((a, c) => a + c.i.length / 3, 0) };
  };
  // a car in the mirror: a low body and a dark, narrower cabin. 16 points
  const SHELLN = 16, SHELLI = []; for (const o of [0, 8]) for (const [a, b, c, d] of [[0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7], [4, 5, 6, 7]]) SHELLI.push(o + a, o + b, o + c, o + a, o + c, o + d);
  const shell = (s, col, v) => { const l = (Sim.TYPES[s.type] || 4.6) / 2, w = Math.min(1.25, Sim.halfW ? Sim.halfW(s.type) : .9), big = l > 3 || /van|shuttle/.test(s.type), y1 = big ? 1.3 : .86, y2 = big ? 2.4 : 1.44, c = Math.cos(s.yaw), q = Math.sin(s.yaw), dark = [.02, .022, .025];
    const ring = (x, y, z0, z1, k, up) => { for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const X = a * x, Z = b < 0 ? z0 : z1, nx = a * .75, nz = b * .4; v(s.x + X * c + Z * q, s.y + y, s.z - X * q + Z * c, nx * c + nz * q, up, -nx * q + nz * c, k); } };
    ring(w, .22, -l, l, col, -.2); ring(w * .96, y1, -l * .97, l * .97, col, .5); ring(w * .9, y1, big ? -l * .9 : -l * .45, l * .8, dark, .1); ring(w * .74, y2, big ? -l * .86 : -l * .12, l * .5, big ? col : dark.map((d, i) => d + col[i] * .5), .8); };
  function draw(i) {
    const F = FACES[i], q = S.set, g = dev; q.mir_s.setValue(F[0]); q.mir_t.setValue(F[1]); q.mir_r.setValue(F[2]); g.setDrawStates(pc.BlendState.NOBLEND, pc.DepthState.DEFAULT, pc.CULLFACE_NONE);
    if (S.dn) { g.setVertexBuffer(S.dvb); g.setShader(S.shader); g.draw(S.prim2, S.dib); } g.setVertexBuffer(S.vb); g.setShader(S.shader); g.draw(S.prim, S.ib);
  }
  let beat = 0; const eye = new Float32Array(3), near = [];
  Look.sides = 2; // sides a frame. A slow phone gets 1
  Look.mirror = (x, y, z, all) => {
    if (!S) return; y += EYE; if (Math.hypot(x - eye[0], z - eye[2]) > 7) all = true; eye[0] = x; eye[1] = y; eye[2] = z; S.set.mir_eye.setValue(eye);
    if (Math.hypot(x - S.x, z - S.z) > 20) { S.x = x; S.z = z; let n = 0; const put = L => { if (n + L.length <= S.I.length - 36) { S.I.set(L, n); n += L.length; } }; for (const c of S.list) if (Math.hypot(c.x - x, c.z - z) < c.r) put(c.i); S.I.set(S.box, n); n += 36; S.prim.count = n; new Uint32Array(S.ib.lock()).set(S.I.subarray(0, n)); S.ib.unlock(); }
    // the cars that drive nearby
    near.length = 0; for (const s of Sim.cars) if (s.type !== 'lrv' && Math.abs(s.x - x) + Math.abs(s.z - z) < 42 && near.length < S.DYN) near.push(s); { const f = new Float32Array(S.dynD), b = new Int8Array(S.dynD), u = new Uint8Array(S.dynD); let k = 0; for (const s of near) shell(s, S.colour(s), (X, Y, Z, a, c, d, col) => { f[k * 5] = X; f[k * 5 + 1] = Y; f[k * 5 + 2] = Z; b[k * 20 + 12] = a * 127; b[k * 20 + 13] = c * 127; b[k * 20 + 14] = d * 127; for (let q = 0; q < 3; q++) u[k * 20 + 16 + q] = Math.sqrt(col[q]) * 255; u[k * 20 + 19] = SHELL * 40; k++; }); S.dn = near.length; S.prim2.count = S.dn * SHELLI.length; if (S.dn) { new Uint8Array(S.dvb.lock()).set(u); S.dvb.unlock(); } }
    if (all === undefined && Look.sides < 1 && beat++ & 1) return;
    if (all) S.face = 0; for (let k = all ? 6 : Math.max(1, Look.sides); k > 0; k--) { const i = S.face, p = S.pass[i]; S.face = (i + 1) % 6; p.colorOps.genMipmaps = i === 5; Look.C.set([x, y, z, y - EYE], i * 4); p.render(); } // the blurred copies are made once per round
  };

  // ---------- glow round lit lamps, one draw for all
  let glow; const MAXG = 180;
  function glows() {
    const D = new Float32Array(MAXG * 4 * 9), idx = new Uint16Array(MAXG * 6); for (let i = 0; i < MAXG; i++) idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
    const mesh = new pc.Mesh(dev), vb = new pc.VertexBuffer(dev, new pc.VertexFormat(dev, [{ semantic: pc.SEMANTIC_POSITION, components: 3, type: pc.TYPE_FLOAT32 }, { semantic: pc.SEMANTIC_TEXCOORD0, components: 2, type: pc.TYPE_FLOAT32 }, { semantic: pc.SEMANTIC_COLOR, components: 4, type: pc.TYPE_FLOAT32 }]), MAXG * 4, { usage: pc.BUFFER_DYNAMIC, data: D }); mesh.vertexBuffer = vb; mesh.indexBuffer[0] = new pc.IndexBuffer(dev, pc.INDEXFORMAT_UINT16, MAXG * 6, pc.BUFFER_STATIC, idx); mesh.primitive[0] = { type: pc.PRIMITIVE_TRIANGLES, base: 0, baseVertex: 0, count: 0, indexed: true }; mesh.aabb = new pc.BoundingBox(new pc.Vec3(), new pc.Vec3(2000, 200, 2000));
    const m = new pc.ShaderMaterial({ uniqueName: 'lampGlow', attributes: { aPosition: pc.SEMANTIC_POSITION, aUv: pc.SEMANTIC_TEXCOORD0, aCol: pc.SEMANTIC_COLOR }, vertexGLSL: 'attribute vec3 aPosition; attribute vec2 aUv; attribute vec4 aCol; uniform mat4 matrix_viewProjection; varying vec2 vU; varying vec4 vC; void main(void) { vU = aUv; vC = aCol; gl_Position = matrix_viewProjection * vec4(aPosition, 1.0); }', fragmentGLSL: 'varying vec2 vU; varying vec4 vC; void main(void) { float r = dot(vU, vU), k = max(0.0, 1.0 - r); k *= k; gl_FragColor = vec4(vC.rgb * (0.4 * k * k + 0.6 * k * k * k * k), 1.0); }' });
    m.blendType = pc.BLEND_ADDITIVE; m.depthWrite = false; m.cull = pc.CULLFACE_NONE; m.update(); const mi = new pc.MeshInstance(mesh, m); mi.cull = false; mi.drawOrder = 5; const e = new pc.Entity('glow'); e.addComponent('render', { meshInstances: [mi], castShadows: false, receiveShadows: false }); app.root.addChild(e); glow = { D, vb, mesh, e, n: 0 };
  }
  // at x, y, z; w metres across, h high; colour r, g, b; (rx, rz) to the right of the picture, seen from (ex, ey, ez)
  Look.lamp = (x, y, z, w, h, r, g, b, rx, rz, ex, ey, ez) => { if (glow.n >= MAXG) return; const dx = ex - x, dy = ey - y, dz = ez - z, d = Math.hypot(dx, dy, dz), k = Math.min(.35, d * .1) / d, D = glow.D; x += dx * k; y += dy * k; z += dz * k; let o = glow.n++ * 36; for (let i = 0; i < 4; i++, o += 9) { const a = i === 1 || i === 2 ? 1 : -1, c = i > 1 ? 1 : -1; D[o] = x + rx * a * w; D[o + 1] = y + c * h; D[o + 2] = z + rz * a * w; D[o + 3] = a; D[o + 4] = c; D[o + 5] = r; D[o + 6] = g; D[o + 7] = b; D[o + 8] = 1; } };
  // light of lamps on the road, in the same draw: a soft patch w metres to each side and l metres to each end, lying on the ground; (fx, fz) is the way it points
  Look.pool = (x, z, fx, fz, w, l, r, g, b) => { if (glow.n >= MAXG) return; const D = glow.D; let o = glow.n++ * 36; for (let i = 0; i < 4; i++, o += 9) { const a = i === 1 || i === 2 ? 1 : -1, c = i > 1 ? 1 : -1, X = x + fx * c * l - fz * a * w, Z = z + fz * c * l + fx * a * w; D[o] = X; D[o + 1] = City.ground(X, Z) + .035; D[o + 2] = Z; D[o + 3] = a; D[o + 4] = c; { const k = Sky.sunny ? 1 - Sky.sunny(X, Z) : 1; /* nothing of it shows in the sun */ D[o + 5] = r * k; D[o + 6] = g * k; D[o + 7] = b * k; D[o + 8] = 1; } } };
  Look.lamps = () => { const n = glow.n; glow.mesh.primitive[0].count = n * 6; if (n) glow.vb.unlock(0, n * 144); glow.e.enabled = n > 0; glow.n = 0; };
  // where the lamps of a model are: the middle and the width of the lit points, by colour and side
  Look.lampsOf = meshes => { const B = {}; for (const mesh of meshes) { const V = [], C = []; mesh.getPositions(V); mesh.getColors(C); const n = V.length / 3, s = C.length / n, k = C.reduce((a, b) => Math.max(a, b), 0) > 1.01 ? 255 : 1; for (let i = 0; i < n; i++) { const r = C[i * s] / k, g = C[i * s + 1] / k, b = C[i * s + 2] / k, x = V[i * 3], z = V[i * 3 + 2], t = Math.min(r, g, b) > .93 && z < 0 ? 'w' : r > .6 && g < .15 && z > 0 ? 'r' : ''; if (!t || Math.abs(x) < .3 || s > 3 && C[i * s + 3] / k > .5) continue; const q = B[t + (x < 0 ? 0 : 1)] || (B[t + (x < 0 ? 0 : 1)] = { t, a: [1e9, 1e9, 1e9], b: [-1e9, -1e9, -1e9] }); for (let j = 0; j < 3; j++) { q.a[j] = Math.min(q.a[j], V[i * 3 + j]); q.b[j] = Math.max(q.b[j], V[i * 3 + j]); } } } return Object.values(B).map(q => ({ red: q.t === 'r', p: [(q.a[0] + q.b[0]) / 2, (q.a[1] + q.b[1]) / 2, q.t === 'r' ? q.b[2] : q.a[2]], w: (q.b[0] - q.a[0]) / 2, h: (q.b[1] - q.a[1]) / 2 })); };

  // ---------- exposure
  Look.step = (dt, eye, f, cut) => {
    let L = 0; for (let i = 0; i < 5; i++) { const x = eye.x + f.x * AHEAD[i], z = eye.z + f.z * AHEAD[i]; L += (Sky.sunny(x, z) * .68 + Light.open(x, z) * .40) * .2; } // light on the street from the car to 15 m ahead of it, sun and sky together: 1 in the open sun
    const q = Math.log2(Math.min(2.16, Math.max(.94, .94 / Math.sqrt(Math.max(.05, L))))); if (cut) now = mean = q; mean += (q - mean) * (1 - Math.exp(-dt / 2)); // in stops, 1.2 at most, from the light of the last two seconds
    const e = mean - now; if (Math.abs(e) > .45) turning = true; else if (Math.abs(e) < .06 && Math.abs(q - now) < .45) turning = false; now += e * (1 - Math.exp(-dt / (turning ? 1 : 12))); app.scene.exposure = Math.pow(2, now); // as a phone does while it films: a sunny crossing or the shade of one house is let be; once it turns it goes all the way, never faster than half a stop a second
  };
}
