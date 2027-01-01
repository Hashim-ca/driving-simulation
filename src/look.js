// Look: how vehicles are shaded and what they mirror, and the camera's exposure.
//
//   Look.init(app)            before the first vehicle material is made
//   Look.material(kind, o)    'gloss' | 'matte' | 'glass' | 'lamps'; o: {inst, metal, wheel, inside}
//   Look.build(cars, colour, soil)  generator: the simple city that paint and glass mirror; cars = parked ones, soil = the surveyed surfaces (d.site.ground)
//   Look.step(dt, P, eye, f)  exposure: the eye opens in the shade of buildings and closes in the sun
//   Look.behind(m)            the picture for the inside mirror, straight back from the car with the matrix m; only while one sits inside
//   Look.mirror(x, y, z, all) called before a picture is drawn, with the place on the road under the car: renders some sides of the mirror cube
//   Look.lamp(...)            a soft glow round a lit lamp, for this frame
//
// The mirror cube: a small picture of the street in all directions, taken from the player's car. What it shows is not the real city but a model of
// it in one mesh: walls with windows, crowns, parked cars, streets, and the real sky. That is one draw per side and no other program.
// It must glide like the car itself. So all six sides are taken from one spot and shown together once the last is done (two cubes take turns), the spot is where the car will be in the
// middle of the time they are shown, and each point also keeps how far away the thing in it is (alpha): the paint looks it up from where the car is now, see REFLECT.
const Look = {}; window.Look = Look;
{
  const RANGE = 8, EYE = 1.0, NEAR = 2.5; // brightest value the cube can hold (stored as a square root); its height above the road; the nearest distance it can tell
  const SEEN = [[5, 0, .20], [8, 0, .17], [12, -3, .10], [12, 3, .10], [18, 0, .12], [24, -6, .07], [24, 6, .07], [34, 0, .07], [46, -9, .05], [46, 9, .05]]; // metres ahead and to the side, and what share of the picture's ground each stands for
  let app, dev, cubes, set, S = null, now = 0, mean = 0, turning = false;

  // ---------- vehicle materials. vObj: the place on the car, in the car's own frame, ground at 0
  const VARY = 'varying vec3 vObj;', OBJ = '\n  vObj = vertex_position.xyz + vec3(0.0, LKY, 0.0);\n';
  const DECL = `
    varying vec3 vObj; uniform samplerCube mir_map; uniform vec3 mir_now; uniform vec3 mir_off; // the mirror's eye as it is now, and how far that is from where the cube was taken
    #ifdef LKTYRE
      varying vec3 vWh;
      uniform vec4 lk_size;
      float lkRub;
    #endif
    // alpha 3 and 5 of the models: black glass, and panes that are drawn on
    #define LKHARD (vVertexColor.a > 0.0098 && vVertexColor.a < 0.0275)
    float lkPaint, lkMetal, lkMatte, lkLamp, lkAO, lkVar, lkRim, lkDust, lkSeam; vec3 lkFrom(); float lkGuess(vec3 r); vec3 lkShown(vec3 c, vec3 r); vec3 lkPane(vec3 c, float a); vec3 lkPane(vec3 c); float lkBuilt(float a); `;
  // what a spot is: the paint, a fixed colour under lacquer, or something dull. Meshes that hold several parts say so in the vertex alpha: 1 paint, .2 matte, .1 lamp, 0 the rest
  const ALBEDO = `
    uniform vec3 material_diffuse;
    void getAlbedo() {
      vec4 c = clamp(vVertexColor, 0.0, 1.0); float hi = max(c.r, max(c.g, c.b)), lo = min(c.r, min(c.g, c.b));
      lkPaint = smoothstep(0.35, 0.9, c.a); lkMetal = 0.0; lkLamp = 0.0; lkMatte = 0.0; lkDust = 0.0; lkSeam = 0.0;
      #if LK == 0
        lkMatte = smoothstep(0.15, 0.17, c.a) * (1.0 - smoothstep(0.23, 0.35, c.a)); lkLamp = smoothstep(0.05, 0.08, c.a) * (1.0 - smoothstep(0.12, 0.15, c.a));
      #elif LK == 1
        lkLamp = LKLAMP ? 1.0 : 0.0; lkMatte = 1.0 - lkLamp;
      #endif
      vec3 p = LKPAINT; lkMetal = lkPaint * LKMETAL;
      #ifdef LKWEAR
        { float thin = 1.0 - clamp(0.0055 / (1.5 * max(length(fwidth(vObj)), 1e-5)), 0.0, 1.0); if (c.a > 0.9 && hi < 0.20) c.rgb = mix(c.rgb, vec3(mix(0.80, 0.25, smoothstep(0.10, 0.40, 1.5 - 1.5 * thin))), thin); } // a joint between panels, half a centimetre of dark: where that is less than a pixel it gives way to the paint beside it, hardly at four tenths of a pixel and nearly all of it at a tenth, or it breaks up into dots that crawl
        #if LK != 2
          wrLook();
        #endif
        p = wrPaint(p);
      #endif
      lkRim = lkMatte * smoothstep(0.16, 0.34, lo) * (1.0 - smoothstep(0.66, 0.8, lo)) * step(vObj.y, 0.9) * step(0.5, abs(vObj.x) + LKWHEEL); // bright metal among the dull parts: wheels
      if (LKFLAKE) {
        // Black lacquer with fine metal in it: nearly all one sees is the street in the clear coat. The flakes below, a tenth of a millimetre and never seen singly, add a dull broad sheen:
        // 8 times the game's paint colour, nearly without a tint. With 22 times the flank was grey metal in the sun, with none the roof and lid were a black hole
        p = mix(vec3(dot(p, vec3(0.2126, 0.7152, 0.0722))), p, 0.42) * 8.0;
      }
      dAlbedo = c.rgb * mix(vec3(1.0), p, lkPaint);
      if (LKFLAKE)
        { // road dust: a dulling a hand's breadth or two up from the sill, more behind the wheels, uneven. Nobody sees dirt, only that the lacquer is not wet there
          vec3 q = vObj; if (q.y < 0.68) { float n = 0.5 + 0.25 * sin(q.z * 5.1 + 2.0 * sin(q.y * 9.0 + q.z * 2.3)) + 0.25 * sin(q.z * 13.7 + q.y * 21.0 + 1.7 * sin(q.z * 7.0));
          float arch = max(1.0 - smoothstep(0.0, 0.55, abs(q.z + 0.72)), 1.0 - smoothstep(0.0, 0.60, abs(q.z - 1.80)));
          lkDust = lkPaint * (1.0 - smoothstep(0.16, 0.42 + 0.16 * arch + 0.10 * n, q.y)) * (0.55 + 0.45 * n) * (0.6 + 0.4 * arch) * 0.26; } // none comes higher than 0.42 + 0.16 + 0.10
        }
      #ifdef LKOWN
        if (lkLamp > 0.5) dAlbedo *= 1.0 - 0.88 * step(0.3, c.r) * step(c.g, 0.4 * c.r); // a red lamp that is off is dark glass: with the low sun on it, it looked lit
      #endif
      if (LKFLAKE) dAlbedo = mix(dAlbedo, vec3(0.17, 0.158, 0.14), lkDust);
      #if LK == 1
        if (!LKLAMP) {
        if (abs(c.a - 0.314) < 0.02 && LKIN > 0.5) { // a shut line, four or five millimetres of black (models/seams.js): where that is less than a pixel and a half it mirrors the street like the paint beside it, by as much as it is too thin. It broke up into dots that crawled
          vec3 k = fwidth(vObj); lkSeam = 1.0 - clamp(0.0045 / (1.5 * max(length(k), 1e-5)), 0.0, 1.0); lkMatte *= 1.0 - lkSeam;
        }
        dAlbedo *= 1.0 - 0.85 * LKIN * step(0.66, abs(vObj.x)) * step(vObj.y, 0.62) * step(0.2, c.r) * step(c.b, 0.3 * c.r); // the brake's clamp: deep in the wheel, and brown with dust from the pads
        dAlbedo *= 1.0 - 0.40 * step(1.95, vObj.z) * step(abs(vObj.x), 0.17) * step(abs(vObj.y - 0.45), 0.10) * step(0.4, lo); // the plate is old sheet metal, not paper: it was the brightest thing in the shade
        }
      #endif
      dAlbedo *= mix(1.0 - 0.94 * step(0.05, c.r) * step(c.g, 0.4 * c.r), 1.0, LKLINE); // the part of the tail's line that is not lit yet is dark glass
      dAlbedo = mix(dAlbedo, max(dAlbedo, vec3(0.012, 0.0122, 0.0128)), lkMatte); // rubber and plastic are never black
      #ifdef LKWEAR
        #if LK == 2
          dAlbedo = mix(dAlbedo, vec3(0.25, 0.225, 0.19), smoothstep(0.0, 0.5, wrGlass));
        #else
          wrWords(); wrPlate(); wrAge(); wrPane();
        #endif
      #endif
      #ifdef LKCRACK
        dAlbedo = mix(dAlbedo, vec3(0.62, 0.66, 0.65) * (0.35 + 0.65 * huCrack.x), max(huCrack.x, huCrack.y));
      #endif
      #ifdef LKHURT
        #ifdef LKWEAR
        if (OWN) // only a car with a body of its own (bodies.js)
        #endif
        huPaint(dAlbedo);
      #endif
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
    uniform vec4 lk_up;
    uniform vec4 lk_hurt; // how much of the rubber has been torn off, how far the rim is bent, how flat the tyre is
    `,
    PRESS = `
      float r_ = length(localPos.yz) / lk_size.x;
      vec3 at = vec3(localPos.x, lk_spin.y * localPos.y - lk_spin.x * localPos.z, lk_spin.x * localPos.y + lk_spin.y * localPos.z);
      if (r_ > 0.79) { float low = dot(at, lk_up.xyz) + lk_up.w; at.x += sign(at.x) * lk_spin.z * (1.0 - smoothstep(0.0, 0.075 + 0.045 * lk_hurt.z, low)) * (1.0 - smoothstep(0.94, 1.0, r_)) * (1.0 + 0.35 * lk_hurt.z * sin(at.z * 38.0)); /* without air the wall folds, not quite evenly */ at += lk_up.xyz * max(0.0, -low); }
      if (lk_hurt.x + lk_hurt.y > 0.0) {
        float a_ = atan(localPos.z, localPos.y), rag = 0.5 + 0.5 * sin(a_ * 7.0 + 1.3) * sin(a_ * 17.0), off = smoothstep(rag * 0.7, rag * 0.7 + 0.3, lk_hurt.x); if (r_ > 0.79) at.yz *= mix(1.0, 0.785 / r_, off);
        float dent = smoothstep(0.86, 0.99, cos(a_ - 0.6)) * lk_hurt.y * smoothstep(0.62, 0.77, r_) * (1.0 - smoothstep(0.80, 0.86, r_)); at.yz *= 1.0 - 0.075 * dent; at.x -= sign(at.x) * 0.012 * dent; // the lip is beaten flat where the kerb struck
      }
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
      vec3 wall = vec3(0.0205, 0.0202, 0.0198) * (1.0 + (1.0 - b) * (0.34 * mark * fine + 0.30 * ribs) + 0.35 * (1.0 - smoothstep(0.820, 0.828, q))) * mix(vec3(1.0), vec3(1.16, 1.12, 1.05), smoothstep(0.90, 0.97, q));
      dAlbedo = mix(dAlbedo, mix(wall, tread, smoothstep(0.955, 0.970, q)) * ao, lkRub);
      float turn = b * 0.88 * step(q, 0.768); dAlbedo = mix(dAlbedo, material_diffuse * mix(0.70, 0.46, q) + 0.004, turn); lkPaint = mix(lkPaint, 0.55, turn); lkMetal = mix(lkMetal, 0.55, turn); lkMatte = mix(lkMatte, 0.30, turn); lkRim *= 1.0 - turn;
      dAlbedo *= mix(1.0, mix(0.42, 1.0, smoothstep(0.18, 0.66, q)), lkPaint * (1.0 - lkRub)); // deep in the bowl less light gets to the lacquer
      { // the brake disc, turned on a lathe: rings too fine to count, so the light lies on it as two opposite fans, up to the sky and down to the road; a dull band inside where no pad runs
        vec2 e = vObj.yz - vec2(lk_size.x, 0.0); float f = abs(e.x) / max(length(e), 1e-3), disc = lkMatte * (1.0 - lkRub) * step(q, 0.66) * step(0.2, q), swept = smoothstep(0.335, 0.350, q);
        float ring = 1.0 + 0.16 * sin(r * 2600.0) * (1.0 - smoothstep(0.0006, 0.0020, px)) + 0.10 * sin(r * 310.0 + 2.0 * sin(r * 97.0));
        dAlbedo *= mix(1.0, mix(0.45, (0.42 + 0.80 * f * f * f * f * f * f) * ring, swept), disc);
      }
    }`;
  const NORMAL = `
    void getNormal() {
      dNormalW = dVertexNormalW;
      #ifdef LKWEAR
        dNormalW = wrDent(dNormalW);
      #endif
      #ifdef LKHURT
        dNormalW = normalize(dNormalW - huTurn);
      #endif
      vec3 a = dFdx(vNormalW), b = dFdy(vNormalW); lkVar = min(0.10, 0.45 * (dot(a, a) + dot(b, b))); // a bend smaller than a pixel spreads the highlight, so that thin glints do not crawl
      lkAO = mix(0.34, 1.0, smoothstep(-0.28, 0.55, vObj.y + 0.42 * dNormalW.y));
      #if LK < 2
        lkAO *= mix(1.0, 0.60, LKIN * lkMatte * step(abs(vObj.x), 0.66) * smoothstep(0.30, 0.36, vObj.y) * (1.0 - smoothstep(0.78, 1.25, vObj.y) * 0.55)); // the cabin gets its light through the windows only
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
        float g = mix(0.60, mix(0.45, LKBASE, lkMetal), lkPaint); g = mix(g, mix(0.30, 0.72, lkRim), lkMatte); g = mix(g, 0.86, lkLamp); g = mix(g, 0.92, lkSeam);
        #ifdef LKWEAR
          g = mix(min(g, 0.30), g, wrCoat);
          if (LKHARD) g = 0.93; // a pane drawn on a simple model: hard and smooth. As plastic it spread the sun all over a rear window, and the shade of every palm leaf jumped about in it
        #endif
        #ifdef LKHURT
          g = mix(mix(g, 0.46, huHaze * 0.8), mix(0.30, 0.66, huMetal), max(huOff, huStick));
        #endif
        #ifdef LKTYRE
          g = mix(g, 0.27, lkRub);
        #endif
      #endif
      dGlossiness = lkSoft(g);
    }`;
  const METAL = `void getMetalness() { dMetalness = max(lkMetal * 0.55, lkRim * 0.92);
      if (LKFLAKE) {
        dMetalness = lkMetal * 0.95 * (1.0 - lkDust);
        #ifdef LKHURT
          dMetalness *= 1.0 - 0.95 * max(huOff, huStick);
        #endif
      }
      #ifdef LKWEAR
        dMetalness = max(lkMetal * 0.55 * wrCoat, lkRim * 0.92);
      #endif
      #ifdef LKHURT
        dMetalness = max(dMetalness, huMetal * (1.0 - huStick) * 0.9);
      #endif
      #if LK == 1
        if (LKLAMP) dMetalness = 0.85 * smoothstep(0.25, 0.5, min(dAlbedo.r, min(dAlbedo.g, dAlbedo.b)));
      #endif
    }`;
  const COAT = `void getClearCoat() { ccSpecularity = 1.0 - lkMatte;
      if (LKFLAKE) ccSpecularity *= 1.0 - 0.8 * lkDust;
      #ifdef LKWEAR
        ccSpecularity *= wrCoat;
      #endif
      #ifdef LKHURT
        ccSpecularity *= (1.0 - 0.72 * huHaze) * (1.0 - 0.30 * clamp(vWay.w, 0.0, 1.0)) * (1.0 - max(huOff, huStick));
      #endif
      #ifdef LKTYRE
        ccSpecularity *= 0.55;
      #endif
    }`, COATG = `void getClearCoatGlossiness() {
      #ifdef LKTYRE
        ccGlossiness = lkSoft(0.70); // the rims are satin
      #else
        #ifdef LKHURT
          ccGlossiness = lkSoft(0.92 - 0.52 * clamp(vWay.w, 0.0, 1.0)); // crumpled lacquer mirrors the street less sharply
        #else
          ccGlossiness = lkSoft(0.92);
        #endif
        #ifdef LKWEAR
          if (LKHARD) ccGlossiness = min(ccGlossiness, 0.90); // a pane is bent a little everywhere
        #endif
      #endif
    }`;
  const COATN = `void getClearCoatNormal() { vec3 q = vObj * 58.0; ccNormalW = normalize(LKSKIN + 0.0022 * min(1.0, 2.2 / distance(vPositionW, view_position)) * vec3(sin(q.y + 1.7 * sin(q.z * 0.6)), sin(q.x + 1.3 * sin(q.y * 0.7)), sin(q.z + 1.9 * sin(q.x * 0.5)))); }`; // lacquer is never quite flat. On a flat door ten metres away the same wave moves the picture by centimetres, so it dies down with the distance: edges in it had teeth
  // light sources burn, reflectors and housings do not
  const EMIT = `
    uniform vec3 material_emissive; uniform float material_emissiveIntensity;
    void getEmission() {
      dEmission = vec3(0.0);
      #if defined(LKWEAR) && LK != 2
        dEmission = wrSeen;
      #endif
      #if LK == 0 || LK == 1 && defined(LKOWN)
        #if LK == 1
          if (!LKLAMP) return;
        #endif
        vec3 c = clamp(vVertexColor.rgb, 0.0, 1.0); float lo = min(c.g, c.b), white = step(0.93, min(c.r, lo)), red = step(0.6, c.r) * step(c.g, 0.4), dim = step(0.3, c.r) * step(c.r, 0.6) * step(c.g, 0.1);
        float f = saturate(dot(dNormalW, dViewDirW)); f = 0.45 + 1.1 * f * f; // brightest seen straight on
        vec2 q = vObj.xy * 130.0, w = fwidth(q); q = cos(q * 6.2832); f *= 1.0 + 0.28 * q.x * q.y * (1.0 - smoothstep(0.25, 0.6, max(w.x, w.y))); // a row of diodes under the lens
        #ifdef LKOWN
          if (vObj.z > 1.0) { // the tail: cells of three centimetres behind the glass with darker webs between, weaker where the line runs out round the haunches
            float u = vObj.x * 31.0, wide = fwidth(u), cell = smoothstep(0.02, 0.24, 0.5 - abs(fract(u) - 0.5));
            f *= mix(mix(0.30, 1.12, cell), 0.90, smoothstep(0.25, 0.8, wide)) * (1.0 - 0.62 * smoothstep(0.60, 0.92, abs(vObj.x)));
          }
        #endif
        dEmission += lkLamp * f * (vec3(1.0, 0.98, 0.94) * white * LKFRONT + mix(vec3(1.0, 0.012, 0.010), vec3(1.0, 0.020, 0.010), smoothstep(6.0, 16.0, LKREAR)) * red * (0.4 + 0.6 * step(c.g, 0.12)) * LKREAR * LKLINE + c * dim * 0.25 * LKREAR);
      #endif
    }`;
  const FRESNEL = `
    float pow5(float x) { float x2 = x * x; return x2 * x2 * x; }
    vec3 getFresnel(float cosTheta, float gloss, vec3 specularity) { float f = pow5(1.0 - saturate(cosTheta));
      #if LK == 2 && defined(LKWEAR)
        return vec3(wrFaces(cosTheta, wrLets(dNormalW)));
      #elif LK == 2
        float once = 0.043 + 0.957 * f; return vec3(2.0 * once / (1.0 + once)); // a pane mirrors twice, at its outer and its inner face
      #endif
      vec3 all_ = specularity + (max(vec3(gloss * gloss), specularity) - specularity) * f;
      #if LK == 0 && defined(LKWEAR)
        // Under lacquer no light arrives flatter than 42 degrees from straight on (Snell, n = 1.5), so what lies there never gains at a flat angle, and plain colour in resin has no face of its own: only its metal shines. With both, a pale blur lay over every upper door
        all_ = mix(all_, specularity * lkMetal, lkPaint * wrCoat);
        if (LKHARD) { float one = 0.052 + 0.948 * f; all_ = vec3((wrFaces(cosTheta, vVertexColor.a < 0.0137 ? 0.0 : wrLets(dNormalW)) - one) / max(1.0 - one, 0.001)); all_ = max(all_, vec3(0.0)); } // the lacquer's face is the outer one of the pane, this the inner one. Black glass has none
      #endif
      #if LK < 2 && defined(LKOWN)
        all_ *= 1.0 - 0.65 * lkMatte * (1.0 - lkRim); // rubber and grained plastic are full of pores: with the sun behind the eye they mirrored as much as they are light, and looked brown
      #endif
      return all_; }
    float getFresnelCC(float cosTheta) { return 0.052 + 0.948 * pow5(1.0 - saturate(cosTheta)); }`;
  // The cube was taken from one spot, a car is metres long: walk along the mirrored ray to the road or to where the house fronts stand, and look there from
  // the cube's own middle. What is seen there says how far away it really is (alpha, NEAR / depth, exact on flat walls), and the second look goes to that point. So a picture that is a
  // few frames old, or sides taken from elsewhere, still show everything where it is. Paint needs no extra read: the blurred look for the colour under the lacquer comes first and
  // brings the distance for the sharp one. Other cars have the street of the player's car, seen from their own place in it.
  const REFLECT = `
    uniform float material_reflectivity;
    uniform float lk_dim; // share taken from the mirror image, for the player's paint seen from the seat
    float lkRoad(vec3 r) { return max(0.03, vObj.y) / max(-r.y, 0.001); }
    vec3 lkFrom() { vec3 o = vPositionW - mir_now; o.xz *= 1.0 - smoothstep(3.0, 8.0, length(o.xz)); o.y = clamp(vObj.y, 0.0, 3.0) - ${EYE.toFixed(1)}; return o + mir_off; }
    float lkGuess(vec3 r) { return min(min(lkRoad(r), 13.0 / max(length(r.xz), 0.05)), 40.0); }
    float lkFar(vec3 w, float t, float a) { vec3 m = abs(w); return t * ${NEAR.toFixed(1)} / (max(a, 0.002) * max(m.x, max(m.y, m.z))); }
    float lkLod(vec3 r, float gloss) { vec3 dx = dFdx(r), dy = dFdy(r); return clamp(max(0.5 * log2(max(dot(dx, dx), dot(dy, dy)) + 1e-9) + LKSIZE - 1.0, (1.0 - gloss) * 9.0 - 0.7), 1.0, LKSIZE - 1.0); } // never the first copy: it is drawn without smooth edges, and a flat door enlarges its steps. The second one is the mean of four
    // 0 where the ray reached the sky (alpha 0), 1 on what stands within some 50 m. Glass and clear coat mirror every colour of light alike: the blue of the sky stays blue in them
    float lkBuilt(float a) { return smoothstep(0.0, 0.05, a); }
    // What a pane mirrors. How much of it is Fresnel's business (wrFaces in wear.js), so nothing is dimmed here: squeezed and halved at flat angles, roofs, walls and sky were one grey. Only some colour goes out of houses: one brick house, taken whole, turned the windows of every car in the street red
    vec3 lkPane(vec3 c, float a) { float l = dot(c, vec3(0.3, 0.55, 0.15)); return mix(vec3(l), c, mix(1.0, 0.45, lkBuilt(a))); }
    vec3 lkPane(vec3 c) { float l = dot(c, vec3(0.3, 0.55, 0.15)); float g = mix(0.50, 1.0, smoothstep(0.06, 0.45, abs(dot(dNormalW, dViewDirW)))); return mix(vec3(l), c, 0.22) * 0.80 * g / (1.0 + 0.55 * l); } // for what is seen through a cabin (wear.js): dimmer and with little colour
    vec3 lkShown(vec3 c, vec3 r) {
      float dark = r.y < 0.0 ? mix(0.34, 1.0, smoothstep(0.0, 1.2, lkRoad(r))) : 1.0; // the car shades the road beside it
      return processEnvironment(c * c * ${RANGE}.0 * dark * mix(lkAO, 1.0, 0.45) * (1.0 - lk_dim));
    }
    #if LK == 0
      vec3 lkUnder;
      vec3 calcReflection(vec3 r, float gloss) { // the lacquer, asked for first
        vec3 o = lkFrom(), q = dReflDirW, w; float soft = 0.0;
        #ifdef LKWEAR
          { float up = smoothstep(0.55, 0.95, dNormalW.y); q = normalize(q + vec3(0.0, 0.55 * up, 0.0)); r = normalize(r + vec3(0.0, 0.55 * up, 0.0)); soft = 1.4 + 0.6 * (1.0 - smoothstep(0.02, 0.24, abs(r.y))); if (LKHARD) soft = wr_pane.w > 9.0 ? 1.7 : 2.0; /* lacquer and glass are mirrors: 1.4 degrees a point here. With 2.8 and 3.0 the houses over the way ran into one tone */ } // a roof mirrors the sky, not the houses beside it; and where street and houses meet there is no ruled line: every panel is bent a little
        #endif
        float t = lkGuess(q); w = q * t + o; vec4 u = textureLod(mir_map, w, lkLod(q, litArgs_gloss)); lkUnder = lkShown(u.rgb, q);
        vec4 s = textureLod(mir_map, r * min(lkRoad(r), lkFar(w, t, u.a)) + o, max(lkLod(r, gloss), soft)); vec3 sharp = lkShown(s.rgb, r);
        #ifdef LKWEAR
          if (LKHARD) { float two = wr_pane.w > 9.0 ? 1.45 : 1.0; /* a bus has double panes: four faces mirror */ sharp = lkPane(sharp, s.a) * two; lkUnder = lkPane(lkUnder, u.a) * two; } else { float k = mix(0.36, 0.30, smoothstep(0.55, 0.95, dNormalW.y)); sharp = mix(vec3(dot(sharp, vec3(0.3, 0.55, 0.15))), sharp, mix(1.0, k, lkBuilt(s.a))); lkUnder = mix(vec3(dot(lkUnder, vec3(0.3, 0.55, 0.15))), lkUnder, mix(1.0, k, lkBuilt(u.a))); } // houses give a car little colour, the sky all of its own
        #endif
        return sharp;
      }
      void addReflection(vec3 r, float gloss) { dReflection += vec4(lkUnder, material_reflectivity); }
    #else
      vec3 calcReflection(vec3 r, float gloss) {
        vec3 o = lkFrom(); float t = lkGuess(r), lod = lkLod(r, gloss);
        #if LK == 2
          vec3 w = r * t + o; t = min(lkRoad(r), lkFar(w, t, textureLod(mir_map, w, max(lod, 2.5)).a));
        #endif
        vec4 s = textureLod(mir_map, r * t + o, lod); vec3 seen = lkShown(s.rgb, r);
        #if LK == 2 && defined(LKWEAR)
          seen = lkPane(seen, s.a) / max(dAlpha, 0.08); // what a pane mirrors lies over what one sees through it, however clear it is
        #endif
        return seen;
      }
      void addReflection(vec3 r, float gloss) { dReflection += vec4(calcReflection(r, gloss), material_reflectivity); }
    #endif`;

  // ---------- broken paint. What a point has been through comes with it (dented.js): vNew, its place when the car was new; vHurt: how deep it is scraped (.2 clear coat, .5 colour,
  // .75 primer, 1 metal), how much of the other thing's colour stuck, how far the paint is cracked, 1 on plastic; vWay: which way it was scraped, and in w how far the sheet is crumpled; vTint: that colour. The points are
  // centimetres apart; what is finer comes from one small picture that repeats: r streaks, g flakes, b blotches, a how the streaks slope. Clear coat goes dull and pale, then the
  // colour is off and the primer shows, then the metal; plastic is black all through and turns pale where it is bent
  const HURTVS = `
    attribute vec3 aNew; attribute vec4 aHurt; attribute vec4 aWay; attribute vec4 aTint; varying vec3 vNew; varying vec4 vHurt; varying vec4 vWay; varying vec3 vTint;`,
    HURTEND = '\n  vNew = aNew; vHurt = aHurt; vWay = aWay; vTint = aTint.rgb;\n';
  const HURT = `
    varying vec3 vNew; varying vec4 vHurt; varying vec4 vWay; varying vec3 vTint; uniform sampler2D hu_tile;
    float huHaze = 0.0, huOff = 0.0, huMetal = 0.0, huStick = 0.0, huPale = 0.0; vec3 huTurn = vec3(0.0);
    void huLook() {
      vec3 dx = dFdx(vNew), dy = dFdy(vNew), g = abs(cross(dx, dy)); bool top = g.y > max(g.x, g.z) * 1.2; float along = dot(vNew, normalize(vWay.xyz + vec3(1e-4))), side = top ? (abs(vWay.x) > abs(vWay.z) ? vNew.z : vNew.x) : vNew.y;
      vec2 u = vec2(side * 7.3 + along * 0.05, along * 1.15), f = top ? vNew.xz : g.x > g.z ? vNew.zy : vNew.xy; float far = clamp(fwidth(u.x) * 14.0, 0.0, 1.0); // how much finer the streaks are than a pixel
      vec4 a = texture2D(hu_tile, u), b = texture2D(hu_tile, u * vec2(2.7, 2.1) + 0.37), k = texture2D(hu_tile, f * 7.0), k2 = texture2D(hu_tile, f * 2.6 + 0.21); float slid = min(1.0, 2.0 * length(vWay.xyz)), s = mix(texture2D(hu_tile, mat2(0.8, 0.6, -0.6, 0.8) * f * 13.0).b * 0.55 + texture2D(hu_tile, mat2(0.5, -0.87, 0.87, 0.5) * f * 29.0).b * 0.45, a.r * 0.62 + b.r * 0.38, slid); // struck without sliding: a dull patch with pits, no lines
      float bite = vHurt.r * (0.30 + 1.35 * s * s + 0.25 * s) * (0.65 + 0.75 * k2.b), aa = 0.035 + 0.30 * far + 0.10 * (1.0 - slid);
      huHaze = smoothstep(0.10 - aa, 0.17 + aa, bite) * step(0.004, vHurt.r); huOff = smoothstep(0.50 - aa, 0.50 + aa, bite); huMetal = smoothstep(0.82 - aa, 0.82 + aa, bite);
      huStick = smoothstep(1.0 - 0.8 * vHurt.g, 1.45 - 0.7 * vHurt.g, mix(k.b, b.r, slid) * 0.55 + k2.b * 0.55) * step(0.004, vHurt.g) * (1.0 - 0.75 * huMetal);
      vec4 q = texture2D(hu_tile, f * 17.0); float fine = clamp(fwidth(f.x + f.y) * 17.0 * 17.0 * 0.5, 0.0, 1.0), g_ = mix(q.g, 0.5, fine * 0.6) * 0.7 + k.b * 0.3, c = vHurt.b, e = 1.0 - 0.62 * smoothstep(0.30, 1.0, c), chip = smoothstep(e, e + 0.03 + 0.25 * fine, g_) * step(0.30, c) * (1.0 - 0.45 * fine); // flakes of three or four millimetres; where they are smaller than a pixel only their mean is left, or they would be a row of teeth
      huOff = max(huOff, chip); huMetal = max(huMetal, smoothstep(e + 0.12, e + 0.16 + 0.25 * fine, g_) * step(0.30, c) * (1.0 - 0.6 * fine)); // paint springs off along a sharp fold in flakes, a pale rim of primer round the metal
      huPale = smoothstep(0.10, 0.75, c) * vHurt.a * (0.5 + 0.5 * k.b); huMetal *= 1.0 - vHurt.a;
      float w = (a.a - 0.5) * 0.6 + (b.a - 0.5) * 0.6; vec3 px = dFdx(vPositionW), py = dFdy(vPositionW), T = px * dFdx(side) + py * dFdy(side); huTurn = (T * inversesqrt(max(dot(T, T), 1e-12)) * w * min(1.0, vHurt.r * 1.5) * (1.0 - far) * 0.9);
    }
    void huPaint(inout vec3 al) { // over whatever colour the spot had
      huLook(); al = mix(al, al * 0.75 + vec3(0.075, 0.076, 0.078), huHaze * 0.75); al = mix(al, mix(vec3(0.19, 0.195, 0.19), vec3(0.020, 0.0205, 0.021), vHurt.a), huOff);
      al = mix(al, vec3(0.46, 0.465, 0.47), huMetal); al = mix(al, vTint * vTint, huStick * 0.85); al += vec3(0.10, 0.10, 0.105) * huPale * (0.4 + 0.6 * huOff);
      float bare = max(max(huOff, huStick), huHaze * 0.35); lkPaint *= 1.0 - bare; lkMetal *= 1.0 - bare;
    }`;
  // the cracked windscreen (dented.js: cracks). Which pieces of a crack shine goes by the eye, so they come and go as one moves past
  Look.CRACK = `
    uniform sampler2D hu_crack; uniform float hu_much;
    vec2 huPane(vec3 p, vec3 eye) { // r: crack, g: crushed white. The picture has its first row at the top of the pane
      if (hu_much <= 0.0 || p.z > -0.05 || abs(p.x) > 0.75) return vec2(0.0); vec4 t = texture2D(hu_crack, vec2(p.x / 1.5 + 0.5, -(p.z + 0.05) / 1.05));
      return vec2(t.r * (0.45 + 0.55 * abs(sin(t.r * 61.0 + dot(eye, vec3(5.1, 3.7, 4.3))))), t.g); }`;
  const CRACK = Look.CRACK + '\n    vec2 huCrack = vec2(0.0);\n    vec2 huGlass() { return huPane(vObj, vPositionW - view_position); }\n';
  let crackTex = null; Look.crackPicture = d => {
    const { W, H } = Dented.PANE, old = crackTex; if (!d && old) return old;
    crackTex = new pc.Texture(dev, { name: 'cracks', width: d ? W : 1, height: d ? H : 1, format: pc.PIXELFORMAT_RG8, mipmaps: true, minFilter: pc.FILTER_LINEAR_MIPMAP_LINEAR, magFilter: pc.FILTER_LINEAR, addressU: pc.ADDRESS_CLAMP_TO_EDGE, addressV: pc.ADDRESS_CLAMP_TO_EDGE, anisotropy: 4, levels: [d || new Uint8Array(2)] });
    dev.scope.resolve('hu_crack').setValue(crackTex); if (old) old.destroy(); return crackTex;
  };
  // the picture for it, 256 x 256: once, when the first car is hurt or in a quiet moment before
  Look.hurtPicture = () => {
    const N = 256, D = new Uint8Array(N * N * 4), M = N - 1; let seed = 7; const rnd = () => (seed = seed * 48271 % 2147483647) / 2147483647, rows = (px, py) => { const T = new Float32Array(px * py).map(rnd); return (x, y) => { const u = x / N * px, v = y / N * py, i = u | 0, j = v | 0, e = t => t * t * (3 - 2 * t), a = e(u - i), b = e(v - j), p = (j % py) * px, q = ((j + 1) % py) * px, l = (i + 1) % px; return (T[p + i] * (1 - a) + T[p + l] * a) * (1 - b) + (T[q + i] * (1 - a) + T[q + l] * a) * b; }; };
    const even = F => { const o = Uint32Array.from(F, (_, i) => i).sort((a, b) => F[a] - F[b]), R = new Float32Array(F.length); o.forEach((i, k) => R[i] = k / F.length); return R; }; // every grey as often as every other: a threshold then is a share of the surface
    const s1 = rows(128, 1), s2 = rows(64, 1), s3 = rows(24, 2), s4 = rows(128, 4), b1 = rows(8, 8), b2 = rows(20, 20), b3 = rows(64, 64), F = new Float32Array(N * N), B = new Float32Array(N * N), G = new Float32Array(N * N), wave = rows(3, 5);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x, X = (x + wave(0, y) * 9 + N) % N; F[i] = s1(X, y) * .55 + s2(X, y) * .35 + s3(X, y) * .42 + s4(X, y) * .22; B[i] = b1(x, y) + b2(x, y) * .5 + b3(x, y) * .3; }
    const n = 17, P = new Float32Array(n * n * 3).map(rnd); // flakes: cells with corners, each with a grey of its own, small ones round big ones
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x / N * n, v = y / N * n, i = u | 0, j = v | 0; let d1 = 9, d2 = 9, h = 0; for (let q = -1; q < 2; q++) for (let p = -1; p < 2; p++) { const k = ((j + q + n) % n * n + (i + p + n) % n) * 3, dx = i + p + P[k] - u, dy = j + q + P[k + 1] - v, d = Math.abs(dx) + Math.abs(dy) + .5 * Math.abs(dx + dy); if (d < d1) { d2 = d1; d1 = d; h = P[k + 2]; } else if (d < d2) d2 = d; } G[y * N + x] = h * .8 + B[y * N + x] * .30 + Math.min(.12, (d2 - d1) * .5); }
    const R = even(F), Q = even(G), H = even(B); for (let i = 0; i < N * N; i++) { const y = i >> 8, x = i & M; D[i * 4] = R[i] * 255; D[i * 4 + 1] = Q[i] * 255; D[i * 4 + 2] = H[i] * 255; D[i * 4 + 3] = Math.max(0, Math.min(255, 128 + (R[y * N + (x + 1 & M)] - R[y * N + (x - 1 & M)]) * 190)); }
    return D;
  };
  let hurtTile = null; Look.hurtTile = full => { // a grey point until it is needed
    if (!hurtTile || full && hurtTile.width < 9) { const old = hurtTile, N = full ? 256 : 1; hurtTile = new pc.Texture(dev, { name: 'scratches', width: N, height: N, format: pc.PIXELFORMAT_RGBA8, mipmaps: true, minFilter: pc.FILTER_LINEAR_MIPMAP_LINEAR, magFilter: pc.FILTER_LINEAR, addressU: pc.ADDRESS_REPEAT, addressV: pc.ADDRESS_REPEAT, anisotropy: 4, levels: [full ? Look.hurtPicture() : new Uint8Array([128, 0, 128, 128])] }); dev.scope.resolve('hu_tile').setValue(hurtTile); if (old) old.destroy(); }
    return hurtTile;
  };

  const shade = t => { const s = t.replace('skyOpen(vPositionW, worldNormal)', 'skyOpen(vPositionW, worldNormal) * lkAO'); if (s === t) throw new Error('look.js: a paint was made before Sky.texts'); return s; }; // without the sky's own text the car would stand in the engine's plain light
  Look.material = (kind, o = {}) => {
    const m = new pc.StandardMaterial(), src = pc.ShaderChunks.get(dev, pc.SHADERLANGUAGE_GLSL), c = m.shaderChunks.glsl, LK = { gloss: 0, matte: 1, glass: 2, lamps: 1 }[kind] ?? 0, F = v => Number(v).toFixed(3);
    if (o.crack) { m.setParameter('hu_much', 0); Look.crackPicture(null); }
    const def = `\n#define LK ${LK}\n#define LKSIZE ${F(Math.log2(Look.size))}\n#define LKIN ${LK === 1 ? '1.0' : F(o.inside ? 1 : 0)}\n#define LKWHEEL ${F(o.wheel ? 1 : 0)}\n` + (o.wheel ? '#define LKTYRE\n' : '') + (o.inst ? '' : '#define LKOWN\n') + (o.inst || o.wheel ? '#define LKFLAKE false\n#define LKLAMP false\n#define LKBASE 0.64\n' : 'uniform vec2 lk_own;\n#define LKFLAKE (lk_own.x > 0.5)\n#define LKLAMP (lk_own.y > 0.5)\n#define LKBASE (LKFLAKE ? 0.60 : 0.64)\n') + (o.hurt ? '#define LKHURT\n' : '') + (o.crack ? '#define LKCRACK\n' : '') + (o.inst ? '#define LKWEAR\n#define LKSKIN dNormalW\n' : o.hurt ? '#define LKSKIN dNormalW\n' : '#define LKSKIN dVertexNormalW\n') + (o.inst ? '#define LKPAINT abs(vInst.rgb)\n#define LKMETAL step(vInst.r, -0.00001)\n#define LKFRONT (vInst.b < 0.0 ? 0.0 : 2.6)\n#define LKREAR (vInst.b < 0.0 ? 0.04 : vInst.g < 0.0 ? 5.0 : 0.7)\n' : `#define LKPAINT material_diffuse\n#define LKMETAL ${F(o.metal ? 1 : 0)}\n#define LKFRONT material_emissiveIntensity\n#define LKREAR material_emissiveIntensity\n`);
    // fill: the red line of the player's tail burns only this far from the middle, in metres (main.js: ignite)
    const sweep = !o.inst && LK === 1 ? '\nuniform float lk_fill;\n#define LKLINE clamp((lk_fill - abs(vObj.x)) * 14.0, 0.0, 1.0)\n' : '\n#define LKLINE 1.0\n';
    if (!o.inst && LK === 1) m.setParameter('lk_fill', o.fill ? 0 : 1e3); if (!o.inst && !o.wheel) m.setParameter('lk_own', [o.flake ? 1 : 0, kind === 'lamps' ? 1 : 0]);
    m.useMetalness = true; m.diffuseVertexColor = true; m.metalness = .5; m.gloss = kind === 'matte' ? .3 : .9; m.emissive = new pc.Color(1, 1, 1); m.emissiveIntensity = 1; m.shaderChunksVersion = '2.24';
    c.set('litUserDeclarationPS', def + DECL + sweep + (o.hurt ? o.inst ? HURT.replace('varying vec3 vNew;', '\n    #define vNew vObj\n   ') : HURT : '') + (o.crack ? CRACK : '') + (o.inst ? Wear.DECL + (LK === 2 ? '\n    float wrGlass = 0.0;' : '') : '')); c.set('litUserDeclarationVS', VARY + (o.wheel ? WHEELVS : '') + (o.hurt && !o.inst ? HURTVS : '')); c.set('litUserMainEndVS', o.wheel ? '\n  vWh = vertex_position.xyz;\n  vObj = lkAt + vec3(0.0, lk_size.x, 0.0);\n' : o.inst ? '' : OBJ.replace('LKY', F(0)) + (o.hurt ? HURTEND : ''));
    if (o.hurt || o.inst) { m.setAttribute('aNew', pc.SEMANTIC_ATTR7); m.setAttribute('aHurt', pc.SEMANTIC_ATTR8); m.setAttribute('aWay', pc.SEMANTIC_ATTR9); m.setAttribute('aTint', pc.SEMANTIC_ATTR10); Look.hurtTile(); }
    if (o.wheel) { const t = src.get('transformCoreVS'), k = t.lastIndexOf('return localPos;'); c.set('transformCoreVS', t.slice(0, k) + PRESS + t.slice(k + 16)); }
    for (const [k, v] of [['diffusePS', o.inst ? (LK === 2 ? Wear.FS.replace(Wear.LOOK, '') : Wear.FS) + ALBEDO : o.wheel ? ALBEDO.replace('void getAlbedo', WHEEL + '\n    void getAlbedo') : ALBEDO], ['normalMapPS', NORMAL], ['glossPS', GLOSS], ['metalnessPS', METAL], ['emissivePS', EMIT], ['fresnelSchlickPS', FRESNEL], ['reflectionEnvPS', REFLECT], ['ambientPS', shade(src.get('ambientPS'))]]) c.set(k, v);
    { // The sun is half a degree wide. The common highlight (sky.js) spreads it over eight, which suits asphalt; in lacquer and glass it was a white cloud a metre across. Here it is a small hard light
      const t = src.get('lightSpecularBlinnPS'), wide = 'float p = exp2(gloss * 11.0)', u = t.replace(wide, 'float p = exp2(gloss * 11.0 + 4.0 * smoothstep(0.80, 0.92, gloss))').replace('return pow(nh, p)', 'return min(60.0, pow(nh, p)').replace(', 0.01);\n', ', 0.01));\n');
      if (u === t || !t.includes(wide)) throw new Error('look.js: the highlight of sky.js reads otherwise'); c.set('lightSpecularBlinnPS', o.inst ? u.replace('gloss))', 'gloss) + (LKHARD ? 1.5 : 0.0))') : u); }
    if (o.inst) { // The glint of the sun in a pane is so bright that a twentieth of it is still white: read at one place under a tree it was there, gone for one picture and there again, as single leaves
      // passed over it. The light is therefore the mean of a patch half a metre wide, read a hand's breadth nearer to the sun, so that the car's own roof does not count twice. Then it wanders and fades
      const t = src.get('shadowPCF5PS'), one = 'float s = cityShade(SHADOWMAP_PASS(shadowMap), sc, shadowParams);', u = t.replace(one, one + `
      if (LKHARD) { vec2 r = vec2(7.5, 3.1) / shadowParams.x; float z = sc.z - 0.002; vec2 e = abs(sc.xy - 0.5); if (max(e.x, e.y) < 0.48) s = 0.2 * (s + textureShadow(shadowMap, vec3(sc.xy + r, z)) + textureShadow(shadowMap, vec3(sc.xy - r, z)) + textureShadow(shadowMap, vec3(sc.xy + vec2(-r.y, r.x), z)) + textureShadow(shadowMap, vec3(sc.xy + vec2(r.y, -r.x), z))); }`);
      if (u === t) throw new Error('look.js: the shade of sky.js reads otherwise'); c.set('shadowPCF5PS', u); }
    if (kind === 'gloss') { m.clearCoat = 1; m.clearCoatGloss = .92; c.set('clearCoatPS', COAT); c.set('clearCoatGlossPS', COATG); c.set('clearCoatNormalPS', COATN); }
    if (kind === 'glass') { m.opacity = o.opacity || .8; m.blendType = pc.BLEND_NORMAL; m.depthWrite = false; m.opacityFadesSpecular = false; c.set('opacityPS', (o.inst ? Wear.GLASS : '') + '\nuniform float material_opacity;\n void getOpacity() { dAlpha = material_opacity * mix(1.0, 0.12, step(0.9, vVertexColor.a));' + (o.inst ? ' { vec3 n = normalize(vNormalW), v = normalize(view_position - vPositionW); dAlpha = 1.0 - (vVertexColor.a > 0.9 ? 0.9 : wrLets(n) * wrBeyond(v, vInst.b)) * (1.0 - wrMirrors(n, v)); } wrGlass = wrFilm(); dAlpha = mix(dAlpha, 0.96, wrGlass);' : '') + (o.crack ? ' huCrack = huGlass(); dAlpha = mix(dAlpha, 0.94, max(huCrack.x * 0.85, huCrack.y)); ' : '') + ' }'); /* alpha 1: a clear cover over a lamp */ }
    m.setParameter('lk_dim', 0); /* efficiency round: a material without a value of its own took over whatever the one drawn before it had */ if (o.inst) { Wear.fit(m, dev); Fade.car(m, o.whole); c.set('litUserMainStartPS', c.get('litUserMainStartPS') + '\n#ifdef FORWARD_PASS\n  wrRead();\n#endif\n'); } else m.setDefine('LT_FREE', ''); m.update(); return m;
  };
  // several parts in one mesh, each marked with what it is made of (see ALBEDO)
  Look.join = parts => parts.length === 1 ? parts[0].mesh : Fade.join(parts, p => p.name === 'matte' || p.name === 'wheels' ? 51 : p.name === 'lamps' || p.name === 'brake' ? 26 : 0); // efficiency: done while joining

  // ---------- the mirror cube
  const FACES = [[[0, 0, -1], [0, -1, 0], [1, 0, 0]], [[0, 0, 1], [0, -1, 0], [-1, 0, 0]], [[1, 0, 0], [0, 0, 1], [0, 1, 0]], [[1, 0, 0], [0, 0, -1], [0, -1, 0]], [[1, 0, 0], [0, -1, 0], [0, 0, 1]], [[-1, 0, 0], [0, -1, 0], [0, 0, -1]]]; // what goes right, up and into each side of a cube map
  const REACH = 125, REACH2 = 420, STEP = 12, BACKWARD = 400; // metres: the simple city reaches this far, high houses farther; its lists are made anew after so many. The inside mirror looks one way only and is looked at straight: there low houses, trees and cars stand as far as BACKWARD, or King Street would end in an empty sky
  const SKY = 0, GROUND = 1, WALL = 2, CROWN = 3, SHELL = 4;
  // The same for a wet road: what stands along the ray that p throws back. The farther from where the picture was taken, the less it knows; there the sky picture takes over (dry).
  // The picture is asked at the height above the horizon at which p itself mirrors, not as seen from the car: far off a wet street throws back the low sky at its end and shines
  // All of it is taken to stand as far off as the house fronts: with the depths the picture keeps (above) the likeness of a car ahead flashed from one place to another, and nobody misses them in a wet road
  Look.WET = `
    uniform samplerCube mir_map; uniform vec3 mir_now; uniform vec3 mir_off;
    vec3 wetStreet(vec3 p, vec3 r, float gloss, vec3 dry) {
      vec3 o = p - mir_now; float near = 1.0 - smoothstep(70.0, 160.0, length(o.xz)); if (near <= 0.0) return dry;
      o += mir_off; r.y = max(r.y, 0.01); float flat_ = max(length(r.xz), 0.05), t = min(13.0 / flat_, 60.0); vec2 h = r.xz * t + o.xz;
      vec3 c = textureLod(mir_map, vec3(h.x, length(h) * r.y / flat_, h.y), clamp((1.0 - gloss) * 9.0 + 1.5, 3.5, 5.0)).rgb; return mix(dry, processEnvironment(c * c * ${RANGE}.0), near);
    }`;
  const VS = `
    attribute vec3 aPos; attribute vec4 aNor; attribute vec4 aCol; uniform vec3 mir_eye; uniform vec3 mir_s; uniform vec3 mir_t; uniform vec3 mir_r; uniform float mir_rear; varying vec3 vP; varying vec4 vN; varying vec4 vC;
    void main(void) { float reach = mir_rear > 0.5 ? ${BACKWARD}.0 : ${REACH}.0; vN = vec4(aNor.xyz, 1.0 + min(aNor.w, 0.0)); vC = aCol; vec3 v = aCol.a < 0.02 ? aPos : aPos - mir_eye; float far = length(v.xz); v.y -= aNor.w > 0.5 ? 260.0 * smoothstep(${REACH2 - 40}.0, ${REACH2}.0, far) : 60.0 * smoothstep(reach - 20.0, reach, far); /* what comes into reach rises out of the ground far off, it does not pop up */ vP = v + mir_eye; float w = dot(v, mir_r); gl_Position = vec4(dot(v, mir_s), dot(v, mir_t), aCol.a < 0.02 ? w * 0.99999 : w * 1.0004 - 0.5, w); }`;
  const FS = () => `
    ${Sky.glsl.HAZEFN} ${Sky.glsl.SKYCOL} ${Sky.glsl.MAP}
    varying vec3 vP; varying vec4 vN; varying vec4 vC; uniform vec3 mir_eye; uniform sampler2D mir_surf; uniform vec4 mir_surfR;
    uniform float mir_rear; // 1 or more (how far the shade is lifted) for the picture in the car's own mirrors, which is looked at straight; 0 for what bends over its paint
    float mirHash(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
    float mirNoise(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); vec2 e = vec2(0.0, 1.0);
      return mix(mix(mix(mirHash(i), mirHash(i + e.yxx), f.x), mix(mirHash(i + e.xyx), mirHash(i + e.yyx), f.x), f.y), mix(mix(mirHash(i + e.xxy), mirHash(i + e.yxy), f.x), mix(mirHash(i + e.xyy), mirHash(i + e.yyy), f.x), f.y), f.z); }
    void main(void) {
      vec3 v = vP - mir_eye, d = normalize(v), n = normalize(vN.xyz), al = vC.rgb * vC.rgb, c; float l = length(v), kind = floor(vC.a * 6.375 + 0.3), cl;
      if (kind < 0.5) { c = skyKnee(skyColour(normalize(vec3(d.x, max(d.y, 0.012), d.z)), cl)); float C = max(0.0, dot(d, sky_sun.xyz)); c += sky_sunRGB * (0.5 * pow(C, 400.0) + 0.10 * pow(C, 40.0)); }
      else {
        vec4 city = skyCity(vP, n); vec3 refl = vec3(0.0); float lit = skySunAt(city, vP.y), h = vP.y - city.a, lamp = 0.0, shop = 0.0;
        if (kind < 1.5) { float s = texture2D(mir_surf, (vP.xz - mir_surfR.xy) * mir_surfR.zw).r; al = mix(vec3(0.125, 0.122, 0.118), vec3(0.30, 0.29, 0.27), smoothstep(0.2, 0.45, s)); al = mix(al, vec3(0.215, 0.153, 0.093), smoothstep(0.56, 0.70, s)); al = mix(al, vec3(0.09, 0.12, 0.045), smoothstep(0.80, 0.97, s)); if (mir_rear > 0.5) al *= 0.94 + 0.12 * mirNoise(vec3(vP.xz * 0.7, 3.0)); }
        else if (kind < 2.5) { // windows by storey, a glazed ground floor
          shop = 1.0 - smoothstep(3.9, 4.1, h); float along = dot(vP.xz, vec2(-n.z, n.x)); vec2 g = vec2(along / mix(3.1, 4.6, shop), h / 3.9), w = vec2(fwidth(along) / 3.8, fwidth(h) / 3.9) + 1e-4, b = mix(vec2(0.23, 0.20), vec2(0.08, 0.14), shop);
          vec2 k = smoothstep(b - w, b + w, 0.5 - abs(fract(g) - 0.5)); float glass = mix(k.x * k.y, (1.0 - 2.0 * b.x) * (1.0 - 2.0 * b.y), smoothstep(0.4, 1.0, max(w.x, w.y))); vec3 r = reflect(d, n);
          if (lt_night > 0.5) lamp = glass * mix(step(0.60, mirHash(vec3(floor(g), floor(n.x * 3.0 + n.z * 7.0)))), 0.40, smoothstep(0.25, 0.7, max(w.x, w.y))) * mix(0.42, 0.75, shop) * (mir_rear > 0.5 ? 0.25 + 0.35 * fract(g.y) : 1.0); // rooms with a light on, four in ten. Too small to tell apart they are their mean. In the car's own mirrors one sees them straight: dimmer, and lit from the ceiling
          ltPane = glass; al = mix(al, mix(vec3(0.022, 0.026, 0.03), al, 0.62), glass); /* dark panes in a sunlit brick wall, bent over black paint, looked like a leopard's coat: only a breath darker than the wall */
          if (mir_rear > 0.5) { vec2 id = floor(g); float q = mirHash(vec3(id, floor(vP.x * 0.02 + vP.z * 0.03))); al = mix(al, mix(vec3(0.012, 0.015, 0.018), vec3(0.30, 0.29, 0.26), step(0.80, q) * 0.7), glass * 0.85); al *= 1.0 - 0.45 * k.x * smoothstep(0.03, 0.0, abs(fract(g.y) - 1.0 + b.y)) * step(4.4, h); al *= 0.90 + 0.20 * mirNoise(vP * vec3(0.5, 0.12, 0.5)); }
           refl = skyHaze(r) * glass * (0.07 + 0.30 * pow(1.0 - abs(dot(d, n)), 4.0)) * mix(0.35, 1.0, smoothstep(0.02, 0.35, r.y)); if (mir_rear > 0.5) refl *= 0.25 + 0.75 * smoothstep(0.25, 0.65, r.y); // low down a pane shows the houses over the way, not the sky
        }
        else if (kind < 3.5 && mir_rear > 0.5) { // a crown: clumps of leaves with sky between them at its edge, light above and nearly black within
          float palm = step(0.17, vC.a * 6.375 - 3.0), near_ = 1.0 - smoothstep(45.0, 130.0, l), big = mirNoise(vP * mix(vec3(1.3), vec3(3.0, 0.7, 3.0), palm)), fine = mix(0.5, 0.6 * mirNoise(vP * mix(vec3(5.3), vec3(8.0, 1.2, 8.0), palm)) + 0.4 * mirNoise(vP * 11.0), near_), edge = abs(dot(d, n)); // a palm's fronds hang down in strips
          if (edge * 1.25 + (big - 0.5) * 1.9 + (fine - 0.5) * 1.7 < 0.50 + 0.12 * palm) discard;
          al *= 0.25 + 2.1 * smoothstep(0.30, 0.78, 0.45 * big + 0.55 * fine); n = normalize(n + (vec3(big, fine, 1.0 - big) - 0.5) * 0.9); lit = max(lit, 0.35 * step(city.r, vP.y));
        }
        else if (kind < 3.5) { al *= 0.65 + 0.7 * fract(sin(dot(floor(vP * 1.6), vec3(12.99, 78.23, 37.72))) * 43758.5); lit = max(lit, 0.35 * step(city.r, vP.y)); }
        float sun = kind > 2.5 && kind < 3.5 ? 0.35 + 0.45 * max(0.0, dot(n, sky_sun.xyz)) : max(0.0, dot(n, sky_sun.xyz));
        if (kind > 3.5 && mir_rear > 0.5) { al *= smoothstep(0.10, 0.34, h); vec3 r = reflect(d, n); refl = skyHaze(vec3(r.x, abs(r.y), r.z)) * (0.02 + 0.12 * pow(1.0 - abs(dot(d, n)), 5.0)); } // cars: dark below the sills, a breath of sky on the sides
        vec2 e = ltAt(vP, n, h - 0.15); float open = min(1.25, (e.x + 0.8 * e.y) * mix(1.9, 1.05, max(0.0, n.y))); // skyOpen() of light.js, without reading the city map once more
        ltC = city; // let the same lamps fall on the road behind and on the streets reflected in the paint
        c = al * (sky_sunRGB * sun * lit + sky_amb * max(mir_rear, 1.0) * open * (0.72 + 0.28 * n.y) + ltStreet(vP, n)) + refl + lamp * vec3(1.0, 0.74, 0.44); c = mix(skyHaze(d), c, exp(-l * sky_sun.w));
      }
      c = mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, mix(0.66, 1.0, min(mir_rear, 1.0))); vec3 m = abs(v); gl_FragColor = vec4(sqrt(clamp(c / ${RANGE}.0, 0.0, 1.0)), kind < 0.5 ? 0.0 : min(1.0, ${NEAR.toFixed(1)} / max(m.x, max(m.y, m.z))) * vN.w);
    }`;

  Look.init = (a, small) => {
    app = a; dev = app.graphicsDevice; Look.size = 256; const N = Look.size;
    cubes = [0, 1].map(() => { const cube = new pc.Texture(dev, { name: 'street mirror', cubemap: true, width: N, height: N, format: pc.PIXELFORMAT_RGBA8, mipmaps: true, minFilter: pc.FILTER_LINEAR_MIPMAP_LINEAR, magFilter: pc.FILTER_LINEAR, addressU: pc.ADDRESS_CLAMP_TO_EDGE, addressV: pc.ADDRESS_CLAMP_TO_EDGE }); cube.keep = true; return cube; });
    Look.rear = new pc.Texture(dev, { name: 'inside mirror', width: 768, height: 256, format: pc.PIXELFORMAT_RGBA8, mipmaps: true, minFilter: pc.FILTER_LINEAR_MIPMAP_LINEAR, magFilter: pc.FILTER_LINEAR, addressU: pc.ADDRESS_CLAMP_TO_EDGE, addressV: pc.ADDRESS_CLAMP_TO_EDGE }); Look.rear.keep = true; dev.scope.resolve('cb_back').setValue(Look.rear);
    set = Object.fromEntries(['mir_map', 'mir_now', 'mir_off', 'mir_eye', 'mir_s', 'mir_t', 'mir_r', 'mir_rear'].map(k => [k, dev.scope.resolve(k)])); set.mir_map.setValue(cubes[1]); dev.scope.resolve('hu_much').setValue(0); set.mir_now.setValue(now3); set.mir_off.setValue(off); set.mir_rear.setValue(0);
  };

  Look.build = function* (cars, colour, soil = {}) {
    const V = new City.Col(), N = new City.Col(Int8Array), C = new City.Col(Uint8Array), cells = new Map(), CELL = 48, tall = [], q8 = v => Math.max(0, Math.min(255, Math.round(Math.sqrt(v) * 255))); let into; // positions, normals, colours; triangles by city cell
    const at = (x, z) => { const k = Math.floor(x / CELL) * 4096 + Math.floor(z / CELL); into = cells.get(k); if (!into) cells.set(k, into = { i: [] }); return into; };
    let high = 0; const v = (x, y, z, a, b, c, col, kind) => { V.push(x, y, z); N.push(Math.round(a * 127), Math.round(b * 127), Math.round(c * 127), high); C.push(q8(col[0]), q8(col[1]), q8(col[2]), kind * 40); return V.length / 3 - 1; }, tri = (...i) => into.i.push(...i), lin = h => [h >> 16 & 255, h >> 8 & 255, h & 255].map(w => Math.pow(w / 255, 2.2));
    // sky box, always drawn last
    { const s = 10; for (let i = 0; i < 8; i++) v(i & 1 ? s : -s, i & 2 ? s : -s, i & 4 ? s : -s, 0, 1, 0, [0, 0, 0], SKY); } const box = [0, 1, 3, 0, 3, 2, 4, 6, 7, 4, 7, 5, 0, 2, 6, 0, 6, 4, 1, 5, 7, 1, 7, 3, 2, 3, 7, 2, 7, 6, 0, 4, 5, 0, 5, 1];
    // ground, following the hills
    const G = 8, gx0 = -460, gz0 = -420, gw = 204, gh = 108; /* fine enough for a street that is cut into a slope: at 24 m its banks closed over it */ for (let j = 0; j <= gh; j++) for (let i = 0; i <= gw; i++) { const x = gx0 + i * G, z = gz0 + j * G; v(x, City.h(x, z), z, 0, 1, 0, [.09, .09, .09], GROUND); }
    for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) { at(gx0 + (i + .5) * G, gz0 + (j + .5) * G); const k = 8 + j * (gw + 1) + i; tri(k, k + 1, k + gw + 2, k, k + gw + 2, k + gw + 1); } yield;
    // walls: the outline of every building
    for (const q of Buildings.list || []) { const ballpark = q.special === 'park' && q.b[8].length > 40; if (q.drop || q.gone || !q.b[8] || !ballpark && /^(open|park|fuel)$/.test(q.special || '')) continue; const y0 = q.b[2] / 100 - 1, y1 = ballpark ? y0 + 19 /* its brick front on King Street, not the stands behind */ : q.b[3] / 100, col = lin(q.b[7] || 0x9a9488).map(w => Math.max(.05, Math.min(.6, w))); if (ballpark) col.splice(0, 3, .23, .10, .07); for (const e of q.b[8]) { const x0 = e[0] / 100, z0 = e[1] / 100, x1 = e[2] / 100, z1 = e[3] / 100, L = Math.hypot(x1 - x0, z1 - z0); if (L < 1.2) continue; const nx = (z1 - z0) / L, nz = -(x1 - x0) / L; // the same side as class Face in buildings.js
        const cell = at((x0 + x1) / 2, (z0 + z1) / 2); high = y1 - y0 > 24 ? 127 : 0; const k = v(x0, y0, z0, nx, 0, nz, col, WALL); v(x1, y0, z1, nx, 0, nz, col, WALL); v(x1, y1, z1, nx, 0, nz, col, WALL); v(x0, y1, z0, nx, 0, nz, col, WALL); if (high) tall.push(into = { i: [], high }); high = 0; tri(k, k + 1, k + 2, k, k + 2, k + 3); into = cell; } } yield;
    // crowns
    for (const t of Plants.trees || []) { if (t.h < 2) continue; at(t.x, t.z); const palm = /[DNU]/.test(t.code), r = palm ? 1.9 : Math.min(4.2, Math.max(1, t.h * .30)), y = t.y + t.h * (palm ? .92 : .66), h = palm ? .9 : t.h * .34, col = palm ? [.07, .085, .035] : /[PQEKR]/.test(t.code) || t.warm > .35 ? [.145, .088, .036] : t.code === 'C' ? [.062, .088, .026] : [.042, .062, .024], KIND = palm ? CROWN + .25 : CROWN, k = v(t.x, y + h * 1.05, t.z, 0, 1, 0, col, KIND); v(t.x, palm ? y - .9 : y - h * .90, t.z, 0, -1, 0, col, KIND);
      for (let j = 0; j < 2; j++) for (let i = 0; i < 6; i++) { // two rings make it round enough; a palm's lower one hangs far down round the trunk
        const a = (i + j * .5) * 1.0472 + t.yaw, c = Math.cos(a), s = Math.sin(a), w = r * (j ? .92 : 1) * (.86 + .28 * ((i * 7 + j * 5 + t.r * 13) % 1));
        v(t.x + c * w, y + (palm ? (j ? -1.5 : .25) : h * (j ? -.42 : .42)) + h * .10 * (i % 2 ? 1 : -1), t.z + s * w, c * .85, j ? -.35 : .5, s * .85, col, KIND);
      }
      for (let i = 0; i < 6; i++) { const u = k + 2 + i, u1 = k + 2 + (i + 1) % 6, l = u + 6, l1 = u1 + 6; tri(k, u, u1, u, l, l1, u, l1, u1, k + 1, l, l1); }
      { /* the small ones too: young street trees of three metres hung in the mirror without one */ const w = palm ? .26 : Math.max(.09, t.h * .019), T = [.10, .085, .07]; for (const [X, Z] of [[w, 0], [0, w]]) { const b = v(t.x - X, t.y, t.z - Z, Z ? 1 : 0, 0, X ? 1 : 0, T, SHELL); v(t.x + X, t.y, t.z + Z, Z ? 1 : 0, 0, X ? 1 : 0, T, SHELL); v(t.x + X * .72, y, t.z + Z * .72, Z ? 1 : 0, 0, X ? 1 : 0, T, SHELL); v(t.x - X * .72, y, t.z - Z * .72, Z ? 1 : 0, 0, X ? 1 : 0, T, SHELL); tri(b, b + 1, b + 2, b, b + 2, b + 3); } } } /* two boards crosswise up into the crown: drawn to a point they ended in the air below it */ yield;
    for (const s of cars) { at(s.x, s.z); const k = V.length / 3; shell(s.x, s.y, s.z, s, colour(s), 1, v); for (const i of SHELLI) into.i.push(k + i); s.lk = { k, into }; } yield;
    const n = V.length / 3, D = new ArrayBuffer(n * 20), f = new Float32Array(D), b = new Int8Array(D), u = new Uint8Array(D); { const P = V.a, Q = N.a, K = C.a; for (let i = 0; i < n; i++) { for (let q = 0; q < 3; q++) f[i * 5 + q] = P[i * 3 + q]; for (let q = 0; q < 4; q++) { b[i * 20 + 12 + q] = Q[i * 4 + q]; u[i * 20 + 16 + q] = K[i * 4 + q]; } } V.free(); N.free(); C.free(); } yield; // a box round every cell, to pick what a side can see
    const list = [...cells.values(), ...tall].map(c => { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const i of c.i) for (let q = 0; q < 3; q++) { const w = f[i * 5 + q]; if (w < lo[q]) lo[q] = w; if (w > hi[q]) hi[q] = w; } return { x: (lo[0] + hi[0]) / 2, y: (lo[1] + hi[1]) / 2, z: (lo[2] + hi[2]) / 2, a: (hi[0] - lo[0]) / 2, b: (hi[1] - lo[1]) / 2, c: (hi[2] - lo[2]) / 2, r: c.high ? REACH2 : REACH, d: 0, i: Uint32Array.from(c.i) }; }); for (const s of cars) if (s.lk && s.lk.into) { const o = s.lk.into; if (!o.at) { o.at = list.find((q, i) => i < cells.size && q.i.length === o.i.length && q.i[q.i.length - 1] === o.i[o.i.length - 1]); } s.lk.at = o.at; s.lk.into = null; } yield;
    const fmt = new pc.VertexFormat(dev, [{ semantic: pc.SEMANTIC_POSITION, components: 3, type: pc.TYPE_FLOAT32 }, { semantic: pc.SEMANTIC_NORMAL, components: 4, type: pc.TYPE_INT8, normalize: true }, { semantic: pc.SEMANTIC_COLOR, components: 4, type: pc.TYPE_UINT8, normalize: true }]), vb = new pc.VertexBuffer(dev, fmt, n, { data: D }), CAP = 90000, I = new Uint32Array(CAP);
    // which ground is road, kerbed or grass: one byte per 1.5 m
    const sw = 916, sh = 416, sx = -350, sz = -300, SS = 1.5, surf = new Uint8Array(sw * sh); for (let j = 0; j < sh; j++) { for (let i = 0; i < sw; i++) surf[j * sw + i] = City.surf(sx + (i + .5) * SS, sz + (j + .5) * SS) * 127; if (!(j & 63)) yield; }
    // bare soil lies between pavement and grass on the scale: the hill under the bridge was one pale pavement in the mirror. Every triangle of it, square by square
    for (const t of ['dirt', 'gravel', 'planting']) if (soil[t]) { const [Q, J] = soil[t]; for (let k = 0; k < J.length; k += 3) { const [a, b, c, e, f, g] = [0, 1, 2].flatMap(q => [(Q[J[k + q] * 2] / 100 - sx) / SS - .5, (Q[J[k + q] * 2 + 1] / 100 - sz) / SS - .5]), D = (c - a) * (g - b) - (f - a) * (e - b); if (Math.abs(D) < .02) continue;
      for (let j = Math.max(0, Math.ceil(Math.min(b, e, g))), jn = Math.min(sh - 1, Math.max(b, e, g)); j <= jn; j++) for (let i = Math.max(0, Math.ceil(Math.min(a, c, f))), n = Math.min(sw - 1, Math.max(a, c, f)); i <= n; i++) { const u = ((i - a) * (g - b) - (f - a) * (j - b)) / D, w = ((c - a) * (j - b) - (i - a) * (e - b)) / D; if (u >= 0 && w >= 0 && u + w <= 1 && surf[j * sw + i] === 127) surf[j * sw + i] = 190; } } } yield;
    const st = Tex.sent(new pc.Texture(dev, { name: 'mirror ground', width: sw, height: sh, format: pc.PIXELFORMAT_R8, mipmaps: false, minFilter: pc.FILTER_LINEAR, magFilter: pc.FILTER_LINEAR, addressU: pc.ADDRESS_CLAMP_TO_EDGE, addressV: pc.ADDRESS_CLAMP_TO_EDGE, levels: [surf] })); dev.scope.resolve('mir_surf').setValue(st); dev.scope.resolve('mir_surfR').setValue([sx, sz, 1 / (sw * SS), 1 / (sh * SS)]);
    const shader = pc.ShaderUtils.createShader(dev, { uniqueName: 'streetMirror', attributes: { aPos: pc.SEMANTIC_POSITION, aNor: pc.SEMANTIC_NORMAL, aCol: pc.SEMANTIC_COLOR }, vertexGLSL: VS, fragmentGLSL: FS() });
    const dynD = new ArrayBuffer(DYN * SHELLN * 20), dvb = new pc.VertexBuffer(dev, fmt, DYN * SHELLN, { usage: pc.BUFFER_DYNAMIC, data: dynD }), dyI = new Uint16Array(DYN * SHELLI.length); for (let i = 0; i < DYN; i++) SHELLI.forEach((w, q) => dyI[i * SHELLI.length + q] = i * SHELLN + w);
    const depth = new pc.Texture(dev, { name: 'mirror depth', width: Look.size, height: Look.size, format: pc.PIXELFORMAT_DEPTH, mipmaps: false, minFilter: pc.FILTER_NEAREST, magFilter: pc.FILTER_NEAREST, addressU: pc.ADDRESS_CLAMP_TO_EDGE, addressV: pc.ADDRESS_CLAMP_TO_EDGE }); // one for all sides, no picture needs that of the one before
    const pass = cubes.map(cube => FACES.map((F, i) => { const rt = new pc.RenderTarget({ name: 'mirror' + i, colorBuffer: cube, face: i, depthBuffer: depth, samples: 1 }), p = new pc.RenderPass(dev); p.init(rt); p.setClearColor(new pc.Color(0, 0, 0, 0)); p.setClearDepth(1); p.name = 'mirror' + i; p.execute = () => draw(i); p.colorOps.genMipmaps = i === 5; return p; })); // the blurred copies are made once all sides are there
    const prim = (n = 0) => ({ type: pc.PRIMITIVE_TRIANGLES, base: 0, baseVertex: 0, count: n, indexed: true });
    S = { vb, ib: new pc.IndexBuffer(dev, pc.INDEXFORMAT_UINT32, CAP, pc.BUFFER_DYNAMIC, I.buffer), I, list, box, shader, pass, x: 1e9, z: 1e9, dvb, f: new Float32Array(dynD), b: new Int8Array(dynD), u: new Uint8Array(dynD), dib: new pc.IndexBuffer(dev, pc.INDEXFORMAT_UINT16, dyI.length, pc.BUFFER_STATIC, dyI), colour, parked: cars, prim: FACES.map(() => prim()), prim2: prim() };
    mirrorBehind();
    Look.stats = { verts: n, tris: list.reduce((a, c) => a + c.i.length / 3, 0) };
  };
  // a car in the mirror: a low body and a dark, narrower cabin. 16 points
  const SHELLN = 16, SHELLI = []; for (const o of [0, 8]) for (const [a, b, c, d] of [[0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7], [4, 5, 6, 7]]) SHELLI.push(o + a, o + b, o + c, o + a, o + c, o + d);
  const DARK = [.02, .022, .025], CABIN = [0, 0, 0]; let C0 = 1, S0 = 0;
  function ring(X, Y, Z, x, y, z0, z1, col, up, v) { for (let i = 0; i < 4; i++) { const a = i === 1 || i === 2 ? 1 : -1, b = i > 1 ? 1 : -1, w = a * x, l = b < 0 ? z0 : z1, nx = a * .75, nz = b * .4; v(X + w * C0 + l * S0, Y + y, Z - w * S0 + l * C0, nx * C0 + nz * S0, up, -nx * S0 + nz * C0, col, SHELL); } }
  function shell(X, Y, Z, s, col, k, v) { // k: how much of its height it has
    const l = (Sim.TYPES[s.type] || 4.6) / 2, w = Math.min(1.25, Sim.halfW ? Sim.halfW(s.type) : .9), big = l > 3 || /van|shuttle/.test(s.type), y1 = (big ? 1.3 : .86) * k, y2 = (big ? 2.4 : 1.44) * k; C0 = Math.cos(s.yaw); S0 = Math.sin(s.yaw); for (let i = 0; i < 3; i++) CABIN[i] = DARK[i] + col[i] * .5;
    ring(X, Y, Z, w, .22 * k, -l, l, col, -.2, v); ring(X, Y, Z, w * .96, y1, -l * .97, l * .97, col, .5, v); ring(X, Y, Z, w * .9, y1, big ? -l * .9 : -l * .45, l * .8, DARK, .1, v); ring(X, Y, Z, w * .74, y2, big ? -l * .86 : -l * .12, l * .5, big ? col : CABIN, .8, v);
  }
  // The nearest ones as the inside mirror shows them, when one stands right behind: a bonnet, sloping glass, lamps, a grille, a plate, wheels. The same points and the same program, only more of them.
  // height of the whole, of the nose, of the foot of the windscreen; length of the bonnet and of the windscreen; how far before the end the roof stops
  const FORM = { car: [1.43, .70, .95, 1.22, .82, .95], tall: [1.67, .90, 1.10, 1.02, .72, .25], short: [1.48, .74, 1.01, 1.02, .80, .40], truck: [1.78, .96, 1.18, 1.25, .66, 2.3], van: [2.35, .98, 1.20, .62, .85, .08], big: [3.05, 1.00, 1.24, .10, .30, .05] };
  const FORMS = { sedan: 'car', oldsedan: 'car', cross: 'tall', suv: 'tall', boxy: 'tall', oldsuv: 'tall', robotaxi: 'tall', robovan: 'tall', shuttle: 'tall', hatch: 'short', oldhatch: 'short', oldestate: 'short', pickup: 'truck', oldpickup: 'truck', van: 'van', oldvan: 'van' };
  const SKYLIT = [.085, .105, .130], COATS = [[.035, .045, .060], [.075, .072, .068], [.070, .030, .026]], FACE = [.150, .098, .072], SEAT = [.050, .050, .052], GLASS = [.030, .036, .042], RUBBER = [.012, .012, .013], GRILLE = [.018, .019, .020], CHROME = [.42, .43, .44], LAMP = [[1, .98, .94], [.40, .42, .44]], BOARD = [.62, .63, .62], SHADE = [.016, .016, .017], TAIL = [.34, .012, .014], FINE = 4, STAND = 14; // so many of those that drive, and of those that are parked
  const formOf = s => FORMS[s.type] || (Sim.TYPES[s.type] > 6 ? 'big' : ''); // no form: a bicycle or a moped stays as it was
  let FINEN = 0; // points of one such car, four to a face
  function body(s, col, sx, sz, v, empty) { // empty: a parked one, nobody in it and no lamp lit
    const [H, nose, foot, bonnet, screen, tail] = FORM[formOf(s)], l = Sim.TYPES[s.type] / 2, w = Math.min(1.25, Sim.halfW(s.type)) * .97, C = Math.cos(s.yaw), S = Math.sin(s.yaw), X = s.x + sx, Z = s.z + sz, old = /^old/.test(s.type), lit = !empty && (s.flash > 0 || !old || s.col % 5 < 2), WHO = empty ? GLASS : FACE;
    const p = (x, y, z, n, c) => v(X + x * C + z * S, s.y + y, Z - x * S + z * C, n[0] * C + n[2] * S, n[1], -n[0] * S + n[2] * C, c), quad = (a, b, c, d, n, k) => { for (const q of [a, b, c, d]) p(q[0], q[1], q[2], n, k); };
    const F = [0, 0, -1], UP = [0, 1, 0], slope = [0, .72, -.69], tip = [0, .97, -.24], z1 = -l + bonnet, z2 = z1 + screen, z3 = l - tail, r = w * .76, front = (x0, x1, y0, y1, out, c) => quad([x0, y0, -l - out], [x1, y0, -l - out], [x1, y1, -l - out + .03], [x0, y1, -l - out + .03], F, c);
    quad([-w * .98, .03, -l + .1], [w * .98, .03, -l + .1], [w * .98, .03, l - .1], [-w * .98, .03, l - .1], UP, SHADE);
    front(-w * .93, w * .93, .26, nose, 0, col); quad([-w * .93, nose, -l + .03], [w * .93, nose, -l + .03], [w * .97, foot, z1], [-w * .97, foot, z1], tip, col); quad([-w * .93, foot, z1], [w * .93, foot, z1], [r, H - .05, z2], [-r, H - .05, z2], slope, col);
    // the windscreen, a breath of sky in its upper half, and whoever sits behind it
    const lean = screen / (H - .05 - foot), pane = (x, y, out, c) => p(x, y, z1 + (y - foot) * lean - out, slope, c), wide = y => w * .86 + (r * .90 - w * .86) * (y - foot) / (H - foot), big = H > 2.9, y0 = foot + .03, y1 = big ? H - .55 : H - .11, on = (x, a, y, b, c) => { pane(x - a, y - b, .035, c); pane(x + a, y - b, .035, c); pane(x + a, y + b, .035, c); pane(x - a, y + b, .035, c); };
    pane(-wide(y0), y0, .02, GLASS); pane(wide(y0), y0, .02, GLASS); pane(wide(y1), y1, .02, SKYLIT); pane(-wide(y1), y1, .02, SKYLIT); { const m = foot + (H - foot) * .42; const at = big ? -.72 : -.36, one = (y, a) => pane(at + Math.cos(a) * .082, y + Math.sin(a) * .115, .040, WHO), sit = (x, y, w0, w1, h, c) => { pane(x - w0, y, .035, c); pane(x + w0, y, .035, c); pane(x + w1, y + h, .035, c); pane(x - w1, y + h, .035, c); };
      sit(at, m - .24, .23, .13, .21, empty ? SEAT : COATS[s.col % 3]); for (const [a, b, c, d] of [[0, 1, 2, 3], [0, 3, 4, 7], [4, 5, 6, 7]]) for (const k of [a, b, c, d]) one(m + .08, (k + .5) * Math.PI / 4); sit(-at, m - .14, .14, .10, .27, SEAT); // shoulders, a head, an empty seat
      sit(0, big ? y0 : foot - .5, .03, .03, big ? y1 - y0 : .01, RUBBER); sit(0, big ? H - .47 : foot - .5, w * .62, w * .60, big ? .30 : .01, GRILLE); sit(-.05, big ? H - .40 : foot - .5, w * .42, w * .42, big ? .15 : .01, [.55, .27, .03]); } // a bus: the post in the middle of its windscreen, and the route above it (on a car these lie hidden in the bonnet)
    quad([-r, H - .05, z2], [r, H - .05, z2], [r, H, (z2 + z3) / 2], [-r, H, (z2 + z3) / 2], [0, .99, -.1], col); quad([-r, H, (z2 + z3) / 2], [r, H, (z2 + z3) / 2], [r, H - .05, z3], [-r, H - .05, z3], [0, .99, .1], col);
    quad([-r, H - .05, z3], [r, H - .05, z3], [w * .93, foot + .04, l - .04], [-w * .93, foot + .04, l - .04], [0, .7, .7], GLASS); quad([-w * .93, foot + .04, l - .04], [w * .93, foot + .04, l - .04], [w * .93, .30, l], [-w * .93, .30, l], [0, 0, 1], col);
    for (const e of [-1, 1]) {
      const N = [e, .05, 0], G = [e * .94, .34, 0], W = e * w; quad([W * .93, .26, -l], [W, .26, -l + .5], [W, foot * .5 + nose * .5, -l + .5], [W * .93, nose, -l + .03], [e * .8, 0, -.6], col); quad([W, .26, -l + .5], [W, .26, l - .1], [W * .98, foot + .04, l - .1], [W * .98, foot, z1], N, col); quad([W, .26, -l + .5], [W * .98, foot, z1], [W * .98, foot, z1], [W, foot * .5 + nose * .5, -l + .5], N, col);
      quad([W * .97, foot, z1], [W * .97, foot + .04, l - .15], [e * r, H - .05, z3], [e * r, H - .05, z2], G, GLASS); for (const z of [-l + .84, l - .92]) { const R = Math.min(.48, .30 + H * .02), o = i => { const a = (i + .5) * Math.PI / 4; return [W * 1.006, .01 + R + R * Math.sin(a), z + R * Math.cos(a)]; }; quad(o(0), o(1), o(2), o(3), N, RUBBER); quad(o(0), o(3), o(4), o(7), N, RUBBER); quad(o(4), o(5), o(6), o(7), N, RUBBER); }
      quad([W * .62, .01, -l + .62], [W * .95, .01, -l + .62], [W * .95, .34, -l + .62], [W * .62, .34, -l + .62], F, RUBBER); front(W * .58, W * .90, nose - .19, nose - .06, .012, LAMP[lit ? 0 : 1]); quad([W * 1.0, foot + .02, z1 + .26], [W * 1.20, foot + .04, z1 + .26], [W * 1.20, foot + .17, z1 + .28], [W * 1.0, foot + .16, z1 + .28], F, old ? RUBBER : col);
    }
    const rear_ = (x0, x1, y0, y1, c) => quad([x0, y0, l + .012], [x1, y0, l + .012], [x1, y1, l - .01], [x0, y1, l - .01], [0, 0, 1], c), tl = H > 2 ? .95 : foot * .80; rear_(-w * .92, -w * .62, tl - .08, tl + .06, TAIL); rear_(w * .62, w * .92, tl - .08, tl + .06, TAIL); rear_(-.153, .153, tl - .10, tl + .052, BOARD); rear_(-w * .90, w * .90, .30, .42, GRILLE);
    front(-w * .53, w * .53, nose - .20, nose - .07, .010, GRILLE); front(-w * .55, w * .55, nose - .225, nose - .205, .012, old ? CHROME : GRILLE); front(-w * .62, w * .62, .29, .41, .010, GRILLE); front(-.153, .153, .44, .592, .020, BOARD);
  }
  // A parked car that was pushed away: out of the still picture (the player's car may stand where it stood: inside its shell the paint went black) and in with those that move. Back in its place, the other way round
  Look.gone = s => { const L = s.lk, c = L && L.at; if (!S || !c) return; if (!c.all) c.all = c.i; (c.out || (c.out = new Set()))[s.gone || s.place ? 'add' : 'delete'](L.k); const O = [...c.out]; c.i = O.length ? c.all.filter(i => !O.some(k => i >= k && i < k + SHELLN)) : c.all; S.x = 1e9; if (rear) rear.x = 1e9; };
  const DYN = 20, near = []; let at = 0, still = 0; const lay = (x, y, z, a, b, c, col) => { const f = at * 5, k = at * 20; S.f[f] = x; S.f[f + 1] = y; S.f[f + 2] = z; S.b[k + 12] = a * 127; S.b[k + 13] = b * 127; S.b[k + 14] = c * 127; S.b[k + 15] = still; for (let q = 0; q < 3; q++) S.u[k + 16 + q] = Math.sqrt(col[q]) * 255; S.u[k + 19] = SHELL * 40; at++; };
  // the cars that drive nearby, where they will be `ahead` seconds from now; (vx, vz): how fast the player drives, metres a second. The paint moves what it sees in the cube against the
  // player's own motion, which is wrong for a car that keeps pace: it would shiver. So such a car is marked as if it stood far away, and one that stands still as what it is
  const best = [], used = Array(FINE).fill(false); // the few that get a finer body
  function traffic(x, z, vx, vz, ahead, back) { // back: which way the inside mirror looks, if the picture is for it
    near.length = 0; for (const s of Sim.cars) if (s.type !== 'lrv' && near.length < DYN && Math.abs(s.x - x) + Math.abs(s.z - z) < 44) near.push(s); for (const s of Sim.gone || []) if (near.length < DYN && Math.abs(s.x - x) + Math.abs(s.z - z) < 44) near.push(s);
    best.length = 0; if (back) for (const s of near) { const dx = s.x - x, dz = s.z - z; if (!formOf(s) || dx * back[0] + dz * back[2] < 0) continue; s.lkD = dx * dx + dz * dz; let i = best.length; while (i > 0 && best[i - 1].lkD > s.lkD) i--; best.splice(i, 0, s); if (best.length > FINE) best.length = FINE; }
    at = back ? FINE * FINEN : 0; let n = 0; for (const s of near) { if (!s.lkC || s.lkT !== s.type || s.lkN !== s.col) { s.lkC = S.colour(s); s.lkT = s.type; s.lkN = s.col; } const v = s.v || 0, sx = -Math.sin(s.yaw), sz = -Math.cos(s.yaw), go = v * ahead; still = -127 * Math.max(0, Math.min(1, v * (sx * vx + sz * vz) / Math.max(4, vx * vx + vz * vz))); const i = best.indexOf(s); if (i >= 0) { const was = at; at = i * FINEN; body(s, s.lkC, 0, 0, lay); at = was; continue; } n++; shell(s.x + sx * go, s.y, s.z + sz * go, s, s.lkC, Math.min(1, (44 - Math.abs(s.x - x) - Math.abs(s.z - z)) / 6), lay); }
    if (back) for (let i = 0; i < FINE; i++) { if (i >= best.length && used[i]) S.f.fill(0, i * FINEN * 5, (i + 1) * FINEN * 5); used[i] = i < best.length; } // nobody there: all its points in one place
    S.prim2.count = n * SHELLI.length + (back ? FINE * FINEN * 1.5 : 0); if (near.length || back) S.dvb.unlock();
  }
  // what each side can see from anywhere within STEP metres of here, six lists one after the other
  const sees = (F, c, x, y, z) => { for (let k = 0; k < 4; k++) { const e = F[k >> 1], g = k & 1 ? -1 : 1, X = F[2][0] + g * e[0], Y = F[2][1] + g * e[1], Z = F[2][2] + g * e[2]; if (X * (c.x - x) + Y * (c.y - y) + Z * (c.z - z) + Math.abs(X) * c.a + Math.abs(Y) * (c.b + 3) + Math.abs(Z) * c.c + (STEP + 2) * Math.hypot(X, Z) < 0) return false; } return true; };
  function lists(x, y, z) {
    S.x = x; S.z = z; const I = S.I, cap = I.length - 36; let n = 0; near.length = 0;
    for (const c of S.list) { const dx = Math.max(0, Math.abs(c.x - x) - c.a), dz = Math.max(0, Math.abs(c.z - z) - c.c); c.d = Math.hypot(dx, dz); if (c.d < c.r + STEP + 2) near.push(c); } near.sort((a, b) => a.d - b.d); // what is near comes first and hides the rest
    for (let i = 0; i < 6; i++) { const from = n; for (const c of near) if (n + c.i.length <= cap - (5 - i) * 36 && sees(FACES[i], c, x, y, z)) { I.set(c.i, n); n += c.i.length; } else if (n + c.i.length > cap - (5 - i) * 36) Look.stats.lost = (Look.stats.lost || 0) + 1; I.set(S.box, n); n += 36; S.prim[i].base = from; S.prim[i].count = n - from; }
    near.length = 0; S.ib.unlock(0, n * 4);
  }
  function draw(i) {
    const F = FACES[i], g = dev; set.mir_s.setValue(F[0]); set.mir_t.setValue(F[1]); set.mir_r.setValue(F[2]); g.setDrawStates(pc.BlendState.NOBLEND, pc.DepthState.DEFAULT, pc.CULLFACE_NONE);
    if (S.prim2.count) { g.setVertexBuffer(S.dvb); g.setShader(S.shader); g.draw(S.prim2, S.dib); } g.setVertexBuffer(S.vb); g.setShader(S.shader); g.draw(S.prim[i], S.ib);
  }
  // now3: the mirror's eye in this picture; eye: where the cube in the making is taken from; seen: where the one on show was taken; off: how far that is away
  const now3 = new Float32Array(3), eye = new Float32Array(3), seen = new Float32Array(3), off = new Float32Array(3); let side = 0, back = 0, span = 1 / 60;
  Look.sides = 2; // sides a frame: 1, 2, 3 or 6
  Look.mirror = (x, y, z, all) => {
    if (!S) return; y += EYE; const vx = x - now3[0], vz = z - now3[2]; if (Math.hypot(vx, vz) > 7) all = true; now3[0] = x; now3[1] = y; now3[2] = z; if (all) side = 0;
    if (!side) { // a new round. It is on show from its last frame until the next one is done: take it from the middle of that time
      const ahead = all ? 0 : 1.5 * (6 / Look.sides - 1); eye[0] = x + vx * ahead; eye[1] = y; eye[2] = z + vz * ahead; if (Math.hypot(x - S.x, z - S.z) > STEP) lists(x, y, z); traffic(eye[0], eye[2], all ? 0 : vx / span, all ? 0 : vz / span, ahead * span);
    }
    set.mir_eye.setValue(eye); for (let k = all ? 6 : Look.sides; k > 0 && side < 6; k--) S.pass[back][side++].render();
    if (side > 5) { side = 0; set.mir_map.setValue(Look.cube = cubes[back]); back = 1 - back; seen.set(eye); } for (let q = 0; q < 3; q++) off[q] = now3[q] - seen[q]; set.mir_now.setValue(now3); set.mir_off.setValue(off); // set anew each time: the engine hands on what it is told, not what changes inside an array. Until December 2026 it was not told, and paint looked from where the car had stood at the start
  };

  // ---------- the inside mirror: the same simple city, but a picture of its own, narrow and four times as sharp as the side of the cube that lies there. It sees cars where they are now
  const BACK = Look.BACK = { x: .70, y: .30 }; // half its width and height, one metre behind the glass
  let rear = null;
  function mirrorBehind() { // made while loading
    body({ type: 'sedan', x: 0, y: 0, z: 0, yaw: 0, col: 0 }, GLASS, 0, 0, () => { FINEN++; });
    const map = Look.rear, pass = new pc.RenderPass(dev), many = FINE * FINEN + DYN * SHELLN, data = new ArrayBuffer(many * 20);
    const I = new Uint16Array(FINE * FINEN * 1.5 + DYN * SHELLI.length); for (let i = 0; i < FINE * FINEN / 4; i++) [0, 1, 2, 0, 2, 3].forEach((k, q) => { I[i * 6 + q] = i * 4 + k; }); for (let i = 0; i < DYN; i++) SHELLI.forEach((k, q) => { I[FINE * FINEN * 1.5 + i * SHELLI.length + q] = FINE * FINEN + i * SHELLN + k; });
    const cars = { f: new Float32Array(data), b: new Int8Array(data), u: new Uint8Array(data), dvb: new pc.VertexBuffer(dev, S.dvb.format, many, { usage: pc.BUFFER_DYNAMIC, data }), dib: new pc.IndexBuffer(dev, pc.INDEXFORMAT_UINT16, I.length, pc.BUFFER_STATIC, I), prim2: { ...S.prim2, count: 0 } };
    const pd = new ArrayBuffer(STAND * FINEN * 20), PI_ = new Uint16Array(STAND * FINEN * 1.5); for (let i = 0; i < STAND * FINEN / 4; i++) [0, 1, 2, 0, 2, 3].forEach((k, q) => { PI_[i * 6 + q] = i * 4 + k; });
    const park = { f: new Float32Array(pd), b: new Int8Array(pd), u: new Uint8Array(pd), dvb: new pc.VertexBuffer(dev, S.dvb.format, STAND * FINEN, { usage: pc.BUFFER_DYNAMIC, data: pd }), dib: new pc.IndexBuffer(dev, pc.INDEXFORMAT_UINT16, PI_.length, pc.BUFFER_STATIC, PI_), prim2: { ...S.prim2, count: 0 } };
    const J = new Uint32Array(BACKCAP);
    rear = { done: 0, pass, cars, park, eye: new Float32Array(3), s: new Float32Array(3), t: new Float32Array(3), r: new Float32Array(3), x: 1e9, z: 0, fx: 0, fz: 0, I: J, ib: new pc.IndexBuffer(dev, pc.INDEXFORMAT_UINT32, BACKCAP, pc.BUFFER_DYNAMIC, J.buffer), prim: { ...S.prim2, count: 0 } };
    pass.init(new pc.RenderTarget({ name: 'inside mirror', colorBuffer: map, depth: true, samples: 4 })); pass.setClearColor(new pc.Color(0, 0, 0, 0)); pass.setClearDepth(1); pass.name = 'inside mirror'; pass.colorOps.genMipmaps = true;
    pass.execute = () => {
      set.mir_s.setValue(rear.s); set.mir_t.setValue(rear.t); set.mir_r.setValue(rear.r); set.mir_eye.setValue(rear.eye); set.mir_rear.setValue(Math.max(1, Look.lift || 1)); /* the shade in the mirrors is lifted as much as the shade outside */ dev.setDrawStates(pc.BlendState.NOBLEND, pc.DepthState.DEFAULT, pc.CULLFACE_NONE);
      if (cars.prim2.count) { dev.setVertexBuffer(cars.dvb); dev.setShader(S.shader); dev.draw(cars.prim2, cars.dib); }
      if (park.prim2.count) { dev.setVertexBuffer(park.dvb); dev.setShader(S.shader); dev.draw(park.prim2, park.dib); }
      dev.setVertexBuffer(S.vb); dev.setShader(S.shader); dev.draw(rear.prim, rear.ib); set.mir_rear.setValue(0);
    };
  }
  // everything that stands behind, in a wedge a little wider than the glass shows, nearest first: it hides the rest. Made anew after STEP metres or a turn of six degrees
  const BACKCAP = 150000, behind = [], stood = [];
  function wedge(e, m) {
    const fx = m[8], fz = m[10], sx = m[0], sz = m[2], W = BACK.x + .22; if (Math.hypot(e[0] - rear.x, e[2] - rear.z) < STEP && fx * rear.fx + fz * rear.fz > .9945) return; rear.x = e[0]; rear.z = e[2]; rear.fx = fx; rear.fz = fz; behind.length = 0;
    for (const c of S.list) { const dx = c.x - e[0], dz = c.z - e[2], far = Math.hypot(Math.max(0, Math.abs(dx) - c.a), Math.max(0, Math.abs(dz) - c.c)); if (far > Math.max(c.r, BACKWARD) + STEP) continue; let out = false; for (let k = -1; k < 2; k += 2) { const X = fx * W + sx * k, Z = fz * W + sz * k; if (X * dx + Z * dz + Math.abs(X) * c.a + Math.abs(Z) * c.c + (STEP + 2) * Math.hypot(X, Z) < 0) out = true; } if (!out) { c.d = far; behind.push(c); } }
    // the nearest parked cars get the finer body too; their shells are left out of the list. Nobody else asks for them until the next list
    stood.length = 0; for (const s of S.parked) { if (!formOf(s) || s.gone || s.place || !s.lk || !s.lk.at || s.lk.at.out && s.lk.at.out.has(s.lk.k)) continue; const dx = s.x - e[0], dz = s.z - e[2], q = dx * dx + dz * dz; if (q > 6400 || dx * fx + dz * fz < -3) continue; s.lkP = q; let i = stood.length; while (i > 0 && stood[i - 1].lkP > q) i--; if (i >= STAND) continue; stood.splice(i, 0, s); if (stood.length > STAND) stood.length = STAND; }
    { const P = rear.park, kept = { f: S.f, b: S.b, u: S.u }; S.f = P.f; S.b = P.b; S.u = P.u; at = still = 0; for (const s of stood) body(s, S.colour(s), 0, 0, lay, 1); Object.assign(S, kept); P.prim2.count = stood.length * FINEN * 1.5; if (stood.length) P.dvb.unlock(); }
    behind.sort((a, b) => a.d - b.d); const I = rear.I; let n = 0; for (const c of behind) if (n + c.i.length <= BACKCAP - 36) { const mine = stood.filter(s => s.lk.at === c); if (mine.length) { for (const i of c.i) if (!mine.some(s => i >= s.lk.k && i < s.lk.k + SHELLN)) I[n++] = i; } else { I.set(c.i, n); n += c.i.length; } } else Look.stats.lostBehind = (Look.stats.lostBehind || 0) + 1;
    I.set(S.box, n); n += 36; rear.prim.count = n; rear.ib.unlock(0, n * 4); Look.stats.behind = n / 3; behind.length = 0;
  }
  Look.behind = (m, seen) => { // seen: whether a mirror is in the picture at all. The first ones are drawn all the same, so that nothing is new to the chip on the road
    if (!rear || !seen && rear.done > 2) return; rear.done++;
    const { eye: e, s, t, r, cars } = rear; for (let k = 0; k < 3; k++) { s[k] = m[k] / BACK.x; t[k] = m[4 + k] / BACK.y; r[k] = m[8 + k]; e[k] = m[12 + k] + m[4 + k] * 1.05 + r[k] * .9; }
    wedge(e, m);
    const kept = { f: S.f, b: S.b, u: S.u, dvb: S.dvb, dib: S.dib, prim2: S.prim2 }; Object.assign(S, cars); traffic(e[0], e[2], 0, 0, 0, r); Object.assign(S, kept);
    rear.pass.render();
  };

  // ---------- glow round lit lamps, one draw for all
  let glow; const MAXG = 360;
  // the see-through things of one place are drawn in the order they were made: this comes after the shade under the cars (Sky.build), or that would dim the lamps
  // One program for the glow (alpha 1 at the corners) and the drops of rain (alpha 0, weather.js)
  Look.glowing = () => new pc.ShaderMaterial({
    uniqueName: 'lampGlow', attributes: { aPosition: pc.SEMANTIC_POSITION, aUv: pc.SEMANTIC_TEXCOORD0, aCol: pc.SEMANTIC_COLOR },
    vertexGLSL: `
      attribute vec3 aPosition; attribute vec2 aUv; attribute vec4 aCol; uniform mat4 matrix_viewProjection; varying vec2 vU; varying vec4 vC;
      ${Weather.DROP}
      void main(void) {
        vU = aUv; vC = aCol; vec3 p = aPosition;
        if (aCol.a < 0.5) { float fade; p = dropAt(aPosition, aUv, fade); vC = vec4(wx_light, -fade); }
        gl_Position = matrix_viewProjection * vec4(p, 1.0);
      }`,
    fragmentGLSL: `
      varying vec2 vU; varying vec4 vC;
      void main(void) {
        if (vC.a < 0.5) { gl_FragColor = vec4(vC.rgb, -vC.a * (1.0 - vU.x * vU.x)); return; }
        float r = dot(vU, vU), k = max(0.0, 1.0 - r); k *= k; gl_FragColor = vec4(vC.rgb * (0.4 * k * k + 0.6 * k * k * k * k), 1.0);
      }`,
  });
  Look.glows = function () {
    const D = new Float32Array(MAXG * 4 * 9), idx = new Uint16Array(MAXG * 6); for (let i = 0; i < MAXG; i++) idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
    const mesh = new pc.Mesh(dev), vb = new pc.VertexBuffer(dev, new pc.VertexFormat(dev, [{ semantic: pc.SEMANTIC_POSITION, components: 3, type: pc.TYPE_FLOAT32 }, { semantic: pc.SEMANTIC_TEXCOORD0, components: 2, type: pc.TYPE_FLOAT32 }, { semantic: pc.SEMANTIC_COLOR, components: 4, type: pc.TYPE_FLOAT32 }]), MAXG * 4, { usage: pc.BUFFER_DYNAMIC, data: D }); mesh.vertexBuffer = vb; mesh.indexBuffer[0] = new pc.IndexBuffer(dev, pc.INDEXFORMAT_UINT16, MAXG * 6, pc.BUFFER_STATIC, idx); mesh.primitive[0] = { type: pc.PRIMITIVE_TRIANGLES, base: 0, baseVertex: 0, count: 0, indexed: true }; mesh.aabb = new pc.BoundingBox(new pc.Vec3(), new pc.Vec3(2000, 200, 2000));
    const m = Look.glowing();
    m.blendType = pc.BLEND_ADDITIVE; m.depthWrite = false; m.cull = pc.CULLFACE_NONE; m.update(); const mi = new pc.MeshInstance(mesh, m); mi.cull = false; mi.drawOrder = 5; const e = new pc.Entity('glow'); e.addComponent('render', { meshInstances: [mi], castShadows: false, receiveShadows: false }); app.root.addChild(e); glow = { D, vb, mesh, e, n: 0 };
  };
  // A lamp in a wet road. It begins where the ray from the eye is thrown back and is drawn out from there towards the lamp: the flatter one looks, the more a rough road mirrors, so a head lamp's streak
  // hangs at its bumper and a street lamp's reaches half way to the post. If the list fills up, the lamps beyond 60 m go without first
  const inRoad = (x, y, z, w, r, g, b, ex, ey, ez) => {
    const dx = ex - x, dz = ez - z, q = dx * dx + dz * dz;
    if (q < 1 || q > 14400 || glow.n > MAXG - (q > 3600 ? 100 : 60)) return;
    // Mirror the eye across the road grade between lamp and camera. Uphill on
    // Second the road under a lamp can already be above the driver's eye.
    const foot = City.h(x, z), floor = City.h(ex, ez), rise = floor - foot, high = y - foot, eye = ey - floor;
    if (high < .1 || eye < .3) return;
    const t = high / (high + eye) * (1 + 2 * eye * rise / (q + rise * rise));
    if (t <= 0 || t >= 1) return;
    const l = Math.sqrt(q), away = l * (1 - t), long = Math.min(24, 1.4 * away, 2 * (l - away)), near = Math.max(t - .5 * long / l, .45 * long / l); // only the middle third is seen, the ends are thin
    const px = x + dx * near, pz = z + dz * near;
    const film = window.SOMA_WET ? Ground.wet(px, pz) : Weather.wet;
    if (!film) return;
    const steep = eye / Math.sqrt(away * away + eye * eye), k = (.10 + 1.9 * (1 - steep) ** 5) * film * Math.min(1, (120 - l) / 30); // ASSUMED two and a half times what water mirrors: a lamp is far brighter than its halo here. Looked down upon water throws back a twentieth, along it most; far off it fades
    Look.pool(px, pz, dx / l, dz / l, w * .62, long, r * k, g * k, b * k, 2);
  };
  Look.mirrored = inRoad; // the streak alone, of a lamp that is out of the picture itself
  // at x, y, z; w metres across, h high; colour r, g, b; (rx, rz) to the right of the picture, seen from (ex, ey, ez); streak: how much of the colour goes to its streak on a wet road, 0 for none
  Look.lamp = (x, y, z, w, h, r, g, b, rx, rz, ex, ey, ez, streak = 1) => { if (glow.n >= MAXG) return; if (streak && window.Weather && Weather.wet) { const k = Weather.night ? streak : streak * .25; /* by day the road mirrors a bright sky as well, and a streak is never brighter than its lamp */ inRoad(x, y, z, w, r * k, g * k, b * k, ex, ey, ez); } const dx = ex - x, dy = ey - y, dz = ez - z, d = Math.hypot(dx, dy, dz), k = Math.min(.35, d * .1) / d, D = glow.D; x += dx * k; y += dy * k; z += dz * k; let o = glow.n++ * 36; for (let i = 0; i < 4; i++, o += 9) { const a = i === 1 || i === 2 ? 1 : -1, c = i > 1 ? 1 : -1; D[o] = x + rx * a * w; D[o + 1] = y + c * h; D[o + 2] = z + rz * a * w; D[o + 3] = a; D[o + 4] = c; D[o + 5] = r; D[o + 6] = g; D[o + 7] = b; D[o + 8] = 1; } };
  // light of lamps on the road, in the same draw: a soft patch w metres to each side and l metres to each end, lying on the ground; (fx, fz) is the way it points
  Look.pool = (x, z, fx, fz, w, l, r, g, b, track = 0) => {
    if (glow.n >= MAXG) return;
    // A narrow beam can straddle the edge of a raised bike lane. Sampling the
    // gutter at one corner would bury its centre. Keep the road grade underneath.
    let up = 0, lean = 0;
    if (track > 1) {
      // A streak many metres long lies over road and pavement alike, never on the kerb's own height, or it would jump there. Only its middle half is seen: that half follows the road's grade,
      // flat from side to side, and lies a pavement's height above the highest spot under it. Bent over the corners it sank into rolling pavements with a zigzag edge.
      // Over a sharp dip it would float: there it fades
      const A = City.h(x - fx * l * .5, z - fz * l * .5), B = City.h(x + fx * l * .5, z + fz * l * .5); lean = B - A; up = (A + B) * .5;
      let over = 0, dip = 0;
      for (let i = -3; i < 4; i++) { const q = i / 8, e = City.h(x + fx * l * q, z + fz * l * q) - up - lean * q; over = Math.max(over, e); dip = Math.min(dip, e); }
      const seen = Math.min(1, (.40 + dip - over) / .20);
      if (seen <= 0) return;
      up += over + .23; r *= seen; g *= seen; b *= seen;
    }
    const D = glow.D, start = glow.n++ * 36; let o = start;
    for (let i = 0; i < 4; i++, o += 9) {
      const a = i === 1 || i === 2 ? 1 : -1, c = i > 1 ? 1 : -1;
      const X = x + fx * c * l - fz * a * w, Z = z + fz * c * l + fx * a * w;
      D[o] = X; D[o + 1] = track > 1 ? up + lean * c : track ? City.h(X, Z) : City.ground(X, Z) + .035; D[o + 2] = Z;
      D[o + 3] = a; D[o + 4] = c;
      const k = Sky.sunny ? 1 - Sky.sunny(X, Z) : 1;
      D[o + 5] = r * k; D[o + 6] = g * k; D[o + 7] = b * k; D[o + 8] = 1;
    }
    if (track === 1) {
      // The two triangles share the 0-2 diagonal. Pin its midpoint to the
      // higher surface where paint spans a kerb cut.
      const floor = Math.max(City.ground(x, z), Sim.riderHeight(x, z));
      const lift = floor + .045 - (D[start + 1] + D[start + 19]) * .5;
      for (let i = start + 1; i < o; i += 9) D[i] += lift;
    }
  };
  Look.lamps = () => { const n = glow.n; glow.mesh.primitive[0].count = n * 6; if (n) glow.vb.unlock(0, n * 144); glow.e.enabled = n > 0; glow.n = 0; };
  // where the lamps of a model are: the middle and the width of the lit points, by colour and side
  Look.lampsOf = meshes => { const B = {}; for (const mesh of meshes) { const { n, cs: s, vp: V, vc: C, big } = Fade.read(mesh), k = big > 1 ? 255 : 1; for (let i = 0; i < n; i++) { const r = C[i * s] / k, g = C[i * s + 1] / k, b = C[i * s + 2] / k, x = V[i * 3], z = V[i * 3 + 2], t = Math.min(r, g, b) > .93 && z < 0 ? 'w' : r > .6 && g < .15 && z > 0 ? 'r' : ''; if (!t || Math.abs(x) < .3 || s > 3 && C[i * s + 3] / k > .5) continue; const q = B[t + (x < 0 ? 0 : 1)] || (B[t + (x < 0 ? 0 : 1)] = { t, a: [1e9, 1e9, 1e9], b: [-1e9, -1e9, -1e9] }); for (let j = 0; j < 3; j++) { q.a[j] = Math.min(q.a[j], V[i * 3 + j]); q.b[j] = Math.max(q.b[j], V[i * 3 + j]); } } } return Object.values(B).map(q => ({ red: q.t === 'r', p: [(q.a[0] + q.b[0]) / 2, (q.a[1] + q.b[1]) / 2, q.t === 'r' ? q.b[2] : q.a[2]], w: (q.b[0] - q.a[0]) / 2, h: (q.b[1] - q.a[1]) / 2 })); };

  // ---------- exposure
  Look.step = (dt, eye, f, cut) => {
    span = dt;
    // What fills the picture: the ground from 4 to 40 m ahead, straight on and to both sides. How much of it lies in the sun, and how open the rest is to the sky
    const D = Sky.sunDir, l = Math.hypot(f.x, f.z) || 1, X = f.x / l, Z = f.z / l;
    let lit = 0, open = 0;
    for (const [ahead, side, weight] of SEEN) {
      const x = eye.x + X * ahead - Z * side, z = eye.z + Z * ahead + X * side;
      lit += Sky.sunny(x, z) * weight;
      open += Math.min(1, Light.open(x, z)) * weight;
    }
    // In stops. A street wholly in the shade gets lighter by up to 1.75 stops, the more the narrower it is; one two thirds in the shade by about two thirds of that; with most of the ground in the
    // sun nothing opens, and the shade is as dark as it is. The glare of the low sun before the lens closes the eye by up to four tenths
    const dim = Math.min(1, Math.max(0, (.70 - lit) / .62)), dark = Math.min(1.45, Math.max(0, -.54 * Math.log2(.30 * Math.max(.1, open) + .02)));
    Look.lit = lit;
    const into = Math.max(0, (X * D[0] + Z * D[2]) / Math.hypot(D[0], D[2])) ** 6, shut = !!Sky.flat, night = typeof Weather !== 'undefined' && Weather.night > 0, q = night ? .8 + .58 * dark : shut ? .45 * dark : dim * dim * (3 - 2 * dim) * dark - .4 * into * Sky.sunny(eye.x, eye.z); // under a closed sky (weather.js) nothing lies in the sun; at night adapt to how much sky the surrounding street admits
    if (cut || shut !== !!Look.shut || night !== !!Look.night) now = mean = q;
    Look.shut = shut; Look.night = night;
    mean += (q - mean) * (1 - Math.exp(-dt / 2)); // the light of the last two seconds
    // As a phone does while it films: a sunny crossing or the shade of one house is let be; once it turns it goes all the way, never faster than half a stop a second
    const e = mean - now;
    if (Math.abs(e) > .45) turning = true; else if (Math.abs(e) < .06 && Math.abs(q - now) < .45) turning = false;
    now += e * (1 - Math.exp(-dt / (turning ? 1 : 12)));
    // a fifth of it by opening for the whole picture, the rest by lifting only what lies in the shade: so the sky stays blue and the sunlit end of the street keeps its colours
    const whole = now > 0 ? now * (shut ? .4 : .2) : now;
    // The low sun gives some six tenths of the light the picture is set for, and a phone opens for it [ASSUMED]. At once, together with the sky: eased in it would be a flash on the way back
    app.scene.exposure = Math.pow(2, whole + (typeof Weather !== 'undefined' && Weather.name === 'golden' ? .7 : 0));
    Light.lift(Look.lift = Math.pow(2, now - whole));
  };
}
