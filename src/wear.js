// Wear: what the years on the street have done to each car. One paint, one draw a type, and yet no two cars alike.
//
//   Wear.give(type, seed, rough, how)  the numbers of one car (NUM of them), thrown once: seed 0..1, rough 0..1 how rough its street is, how: 'drives' | 'stands' | 'clean'
//   Wear.fit(material, dev)            teaches an instanced car material to read them (look.js makes the material, main.js hands the numbers over)
//   Wear.format(dev)                   what lies in the buffer for each car: the matrix with the paint in its last row, as ever, and one row more
//   Wear.VS, Wear.FS, Wear.GLASS       shader code for look.js
//
// The four numbers of a car are packed whole numbers, so that one row is enough:
//   0  dirt + 64 fade + 4096 dust, each 0..63      1  a number between 0 and 1 that shifts all patterns
//   2  odd panel + 32 its paint + 256 dents + 1024 rims + 8192 flat tyre + 65536 rust      3  PARTS: which optional parts of the model are there
// A model says in the alpha of its points what they are (models/cars.py): 255 less the number of the panel for paint, 44 to 58 for dull parts, 51 being the plain ones.
const Wear = { NUM: 4 }; if (typeof window !== 'undefined') window.Wear = Wear;
{
  const PARTS = Wear.PARTS = {
    bareFL: 1, bareFR: 2, bareRL: 4, bareRR: 8, // wheels without their cover
    boot: 16, bag: 32, rack: 64, load: 128, ticket: 256, hang: 512, stickers: 1024, cover: 2048, leaves: 4096, folded: 8192, lost: 16384, // lost: no front bumper
  };
  const PANEL = Wear.PANEL = { bonnet: 1, boot: 2, front: 4, rear: 5, wingL: 6, wingR: 7, doorFL: 8, doorFR: 9, doorRL: 10, doorRR: 11 };

  // ---------- the dice
  // what each kind of car has behind it: [fade from, to, dirt from, to]. Whatever is not named is a working vehicle of middle age
  const LIFE = {
    robotaxi: [0, 0, .05, .16], robovan: [0, 0, .05, .16], shuttle: [0, 0, .05, .16],
    cross: [0, .10, .08, .55], sedan: [0, .12, .08, .55], suv: [0, .16, .10, .60], hatch: [0, .18, .10, .60], boxy: [0, .18, .12, .65], pickup: [0, .20, .15, .75], van: [0, .25, .20, .80],
    oldsuv: [.08, .62, .15, .75], oldsedan: [.18, .95, .18, .85], oldhatch: [.15, .85, .18, .85], oldpickup: [.25, .95, .25, .95], oldvan: [.25, .90, .25, .95], oldestate: [.35, 1, .22, .85],
  };
  const OTHER = [.05, .45, .15, .70];
  const mix = (a, b, t) => a + (b - a) * t, whole = v => Math.max(0, Math.min(63, Math.round(v * 63)));
  Wear.give = (type, seed, rough = .4, how = 'stands') => {
    let s = Math.floor(seed * 2147483000) % 2147483646 + 1;
    const dice = () => (s = s * 48271 % 2147483647) / 2147483647; dice(); dice();
    const [f0, f1, d0, d1] = LIFE[type] || OTHER, old = /^old/.test(type), stands = how === 'stands';
    let fade = mix(f0, f1, Math.pow(dice(), 1.25 - .5 * rough)), dirt = mix(d0, d1, Math.pow(dice(), 1.7 - 1.1 * rough));
    let dust = stands ? Math.pow(dice(), 2.1 - 1.2 * rough) * mix(.55, 1, rough) : .25 * dice() * dirt;
    let odd = 0, tint = 0, dent = 0, rim = 0, flat = 0, rust = 0, parts = 0; const seldom = p => dice() < p;
    if (how === 'clean') { fade = 0; dirt = .06 + .08 * dice(); dust = 0; }
    else {
      const hurt = (old ? .30 : .13) + .22 * rough; if (seldom(hurt)) dent = seldom(.62) ? 1 : seldom(.8) || !old ? 2 : 3;
      if (old) {
        if (seldom(.09 + .10 * rough)) { odd = [1, 2, 4, 6, 7, 8, 9, 10, 11][Math.floor(dice() * 9)]; tint = 1 + Math.floor(dice() * 6); }
        if (seldom(.35)) rust = 1 + Math.floor(dice() * 2.4 * fade); rim = Math.floor(dice() * 4);
        for (const b of [1, 2, 4, 8]) if (seldom(.10 + .10 * rough)) parts |= b; if (seldom(.05)) parts |= 15;
        if (seldom(.30)) parts |= PARTS.stickers;
      } else rim = seldom(.25) ? 1 : 0;
      if (seldom(.22 + .3 * rough)) parts |= PARTS.folded; if (seldom(type === 'oldpickup' ? .45 : .12)) parts |= PARTS.rack; if (parts & PARTS.rack && seldom(type === 'oldpickup' ? .6 : .3)) parts |= PARTS.load;
      if (stands) {
        if (seldom(.05)) parts |= PARTS.ticket;
        // forgotten for months: leaves at the wheels, dust thick enough to write in, sometimes a flat tyre, a boot, a bag for a window, a bumper that hangs. None where the street is smart
        if (seldom((old ? .20 : .02) * Math.max(0, rough - .25) * 1.6)) {
          dust = .75 + .25 * dice(); dirt = Math.max(dirt, .6); parts |= PARTS.leaves; const w = dice();
          if (w < .34) flat = 1 + Math.floor(dice() * 4); else if (w < .54) parts |= PARTS.bag; else if (w < .72) parts |= PARTS.hang; else if (w < .82) parts |= PARTS.boot | PARTS.ticket; else if (w < .91) dent = 3; else if (type === 'oldsedan') parts |= PARTS.cover;
        }
      }
    }
    return Float32Array.of(whole(dirt) + 64 * whole(fade) + 4096 * whole(dust), dice(), odd + 32 * tint + 256 * dent + 1024 * rim + 8192 * flat + 65536 * rust, parts);
  };

  // ---------- the buffer
  const LINES = () => [pc.SEMANTIC_ATTR11, pc.SEMANTIC_ATTR12, pc.SEMANTIC_ATTR14, pc.SEMANTIC_ATTR15, pc.SEMANTIC_ATTR13];
  Wear.format = dev => new pc.VertexFormat(dev, LINES().map(semantic => ({ semantic, components: 4, type: pc.TYPE_FLOAT32 })));

  // ---------- where each point stands. As in fade.js the paint's green and blue may carry whole fours: how far the wheels are steered and turned.
  // wr_type: front and rear axle along the car, tyre radius, inner face; the same as fd_wheel, but for all levels of detail
  Wear.VS = `
    attribute vec4 instance_line1; attribute vec4 instance_line2; attribute vec4 instance_line3; attribute vec4 instance_line4; attribute vec4 instance_line5;
    varying vec4 vInst; varying vec4 vWear; varying vec4 vWorn; varying vec3 vAlong;
    uniform vec4 fd_wheel; uniform vec4 wr_type;
    float wrBits(float v, float from, float n) { return mod(floor(v / from), n); }
    mat4 getModelMatrix() {
      vec2 fk = vec2(instance_line3.w, instance_line4.w), fw = floor((abs(fk) + 1.0) / 4.0);
      vInst = vec4(instance_line2.w, fk - sign(fk) * fw * 4.0, instance_line1.w);
      vAlong = instance_line3.xyz;
      mat4 fm = mat4(vec4(instance_line1.xyz, 0.0), vec4(instance_line2.xyz, 0.0), vec4(instance_line3.xyz, 0.0), vec4(instance_line4.xyz, 1.0));
      vec4 w = instance_line5; vec3 p = vertex_position.xyz;
      vWear = vec4(wrBits(w.x, 1.0, 64.0) / 63.0, wrBits(w.x, 64.0, 64.0) / 63.0, wrBits(w.x, 4096.0, 64.0) / 63.0, w.y);
      vWorn = vec4(wrBits(w.z, 1.0, 32.0), wrBits(w.z, 32.0, 8.0), wrBits(w.z, 256.0, 4.0), wrBits(w.z, 1024.0, 8.0) + 8.0 * wrBits(w.z, 65536.0, 4.0));
      bool inWheel = false; vec3 fc = vec3(0.0);
      if (abs(p.x) > fd_wheel.w) {
        bool fr = p.z < 0.0; fc = vec3(sign(p.x) * (fd_wheel.w + 0.11), fd_wheel.z, fr ? fd_wheel.x : fd_wheel.y); vec2 fq = p.yz - fc.yz;
        inWheel = dot(fq, fq) < fd_wheel.z * fd_wheel.z * 1.02;
        if (inWheel && fw.x + fw.y > 0.0) {
          float a = -fw.y * 0.02454369, b = fr ? (fw.x - 16.0) * 0.035 : 0.0, c = cos(a), s = sin(a), d = cos(b), e = sin(b);
          mat3 fr3 = mat3(d, 0.0, -e, e * s, c, d * s, e * c, -s, d * c); fm = fm * mat4(vec4(fr3[0], 0.0), vec4(fr3[1], 0.0), vec4(fr3[2], 0.0), vec4(fc - fr3 * fc, 1.0));
        }
      }
      if (w.w + w.z > 0.5) {
        vec3 move = vec3(0.0);
        // a flat tyre: that corner comes down, the tyre spreads at the foot
        float flat_ = wrBits(w.z, 8192.0, 8.0);
        if (flat_ > 0.5) {
          vec2 at = vec2(mod(flat_, 2.0) < 0.5 ? 1.0 : -1.0, flat_ < 2.5 ? -1.0 : 1.0), q = clamp(vec2(p.x, p.z / 1.4) * at * 0.5 + 0.5, -0.2, 1.3);
          if (!inWheel) move.y -= 0.065 * (q.x + q.y) * 0.5;
          else if (p.x * at.x > 0.0 && p.z * at.y > 0.0) { move.y = -0.062; float low = p.y + move.y; if (low < 0.0) move.y = -p.y; move.x = sign(p.x) * 0.030 * (1.0 - smoothstep(0.0, 0.10, low)) * step(0.70 * fd_wheel.z, length(p.yz - fc.yz)); }
        }
        #ifdef VERTEX_COLOR
          float a = floor(vertex_color.a * 255.0 + 0.5), code = a > 43.5 && a < 58.5 ? a - 44.0 : -1.0, panel = a > 229.5 ? 255.0 - a : 0.0; bool gone = false;
          if (code > -0.5 && code < 6.5 || code > 7.5) {
            if (code < 0.5) gone = wrBits(w.w, (p.z < 0.0 ? 1.0 : 4.0) * (p.x < 0.0 ? 1.0 : 2.0), 2.0) > 0.5;
            else if (code < 1.5) gone = wrBits(w.w, 16.0, 2.0) < 0.5;
            else if (code < 2.5) gone = wrBits(w.w, 32.0, 2.0) < 0.5;
            else if (code < 3.5) gone = wrBits(w.w, 64.0, 2.0) < 0.5;
            else if (code < 4.5) gone = wrBits(w.w, 128.0, 2.0) < 0.5;
            else if (code < 5.5) gone = wrBits(w.w, 256.0, 2.0) < 0.5;
            else if (code < 6.5) panel = 4.0;
            else if (code < 8.5) gone = wrBits(w.w, 1024.0, 2.0) < 0.5;
            else if (code < 9.5) gone = wrBits(w.w, 2048.0, 2.0) < 0.5;
            else if (code < 10.5) gone = wrBits(w.w, 4096.0, 2.0) < 0.5;
          }
          if (a > 0.5 && a < 1.5) panel = 4.0; // a lamp or a slot in the front bumper goes with it
          if (panel > 3.5 && panel < 4.5) {
            if (wrBits(w.w, 512.0, 2.0) > 0.5) { float e = vWear.w < 0.5 ? 1.0 : -1.0, k = clamp(p.x * e * 0.55 + 0.5, 0.0, 1.0); move.y -= 0.17 * k; move.z -= 0.05 * k; }
            if (wrBits(w.w, 16384.0, 2.0) > 0.5) gone = true;
          }
          if (wrBits(w.w, 2048.0, 2.0) > 0.5 && !(code > 6.5 && code < 7.5) && !(code > 8.5 && code < 10.5) && !inWheel) gone = true;
          if (gone) return mat4(0.0);
        #endif
        fm = fm * mat4(vec4(1.0, 0.0, 0.0, 0.0), vec4(0.0, 1.0, 0.0, 0.0), vec4(0.0, 0.0, 1.0, 0.0), vec4(move, 1.0));
      }
      return matrix_model * fm;
    }`;

  // ---------- the surface. lk_grime: red large blotches, green dust, blue long runs, alpha sparse spots. One slanted projection serves sides, roof and nose, so nothing jumps where they meet
  Wear.DECL = `
    varying vec4 vWear; varying vec4 vWorn; varying vec3 vAlong; uniform sampler2D lk_grime; uniform vec4 wr_type;
    float wrCoat = 1.0, wrBare = 0.0;
    float wrDice(float k) { return fract(vWear.w * k + 0.137 * k); }
    vec4 wrBig, wrFine; float wrUp;`;
  const LOOK = Wear.LOOK = `
    void wrLook() { wrUp = smoothstep(0.30, 0.88, normalize(vNormalW).y); vec2 uv = vec2(vObj.z + 0.45 * vObj.x, vObj.y + 0.80 * vObj.x) + vWear.w * vec2(37.0, 17.0); wrBig = texture2D(lk_grime, uv * 0.40); wrFine = texture2D(lk_grime, uv.yx * 1.9 + 0.37); }`;
  Wear.FS = LOOK + `
    vec3 wrPaint(vec3 c) { // a panel from another car, or never painted; and no white is the same white
      float panel = vVertexColor.a > 0.9 ? 255.0 - floor(vVertexColor.a * 255.0 + 0.5) : 0.0;
      c *= 0.90 + 0.20 * wrDice(31.0); c.b *= 0.95 + 0.10 * wrDice(53.0);
      if (vWorn.x > 0.5 && abs(panel - vWorn.x) < 0.5) {
        float t = vWorn.y;
        if (t < 1.5) { c = vec3(0.115, 0.117, 0.120); wrBare = 1.0; } else if (t < 2.5) c = vec3(0.012); else if (t < 3.5) c = vec3(0.62, 0.62, 0.60);
        else if (t < 4.5) { c = vec3(0.030, 0.031, 0.033); wrBare = 0.8; } else if (t < 5.5) c = vec3(0.30, 0.31, 0.32); else c = mix(c, vec3(dot(c, vec3(0.3333))), 0.45) * 1.35 + 0.012;
      }
      return c;
    }
    void wrAge() {
      float dirt = vWear.x, fade = vWear.y, dust = vWear.z; vec3 p = vObj;
      float outer = mix(1.0, max(step(0.66, abs(p.x)), max(step(p.z, wr_type.x - 0.30), step(wr_type.y + 0.30, p.z))), lkMatte); // the cabin stays as it is
      vec2 wf = vec2(p.y - wr_type.z, p.z - wr_type.x), wb = vec2(p.y - wr_type.z, p.z - wr_type.y); float rf = length(wf), rb = length(wb), rr = min(rf, rb) / max(wr_type.z, 0.1), rim = step(rr, 1.02) * step(wr_type.w, abs(p.x)) * (1.0 - lkPaint);
      // sun: colour goes, then the lacquer comes off in sheets, first where it lies flat
      float lum = dot(dAlbedo, vec3(0.30, 0.55, 0.15)), chalk = lkPaint * fade * (0.28 + 0.72 * wrUp) * (0.65 + 0.7 * wrBig.r);
      dAlbedo = mix(dAlbedo, mix(vec3(lum), dAlbedo, 0.55) * 0.86 + 0.075, 0.55 * chalk);
      float bare = max(0.0, fade - 0.60) * 2.5, m = 0.72 * wrBig.r + 0.28 * wrFine.r, th = 1.02 - bare * (0.60 * wrUp + 0.16 * smoothstep(0.75, 1.0, p.y / max(p.y, 1.05))), px = fwidth(m) + 0.004, peel = lkPaint * smoothstep(th - px, th + px, m) * step(0.01, bare);
      dAlbedo = mix(dAlbedo, dAlbedo * 0.72 + 0.135 * (0.8 + 0.4 * wrFine.g), 0.85 * peel); dAlbedo += lkPaint * 0.10 * step(0.01, bare) * smoothstep(th - 4.0 * px - 0.015, th, m) * (1.0 - peel); // the lifting edge is white
      wrCoat = (1.0 - 0.70 * chalk) * (1.0 - peel) * (1.0 - 0.92 * wrBare * lkPaint);
      // rust: from the lip of the arches, the sills, and out of chips
      float ru = floor(vWorn.w / 8.0); if (ru > 0.5 && lkPaint > 0.5) { float ring = 1.0 - smoothstep(0.02, 0.05 + 0.05 * ru, abs(min(rf, rb) - wr_type.z * 1.19)), sill = 1.0 - smoothstep(0.0, 0.10 * ru, p.y - 0.30), k = smoothstep(0.62, 0.80, 0.55 * wrBig.g + 0.35 * wrFine.r + 0.30 * max(ring, sill)); dAlbedo = mix(dAlbedo, mix(vec3(0.135, 0.050, 0.018), vec3(0.050, 0.022, 0.012), wrFine.g), k * 0.92); wrCoat *= 1.0 - k; }
      // knocks at the height of other people's bumpers
      float end = max(smoothstep(wr_type.x - 0.30, wr_type.x - 0.62, p.z), smoothstep(wr_type.y + 0.30, wr_type.y + 0.62, p.z)) * smoothstep(0.25, 0.36, p.y) * (1.0 - smoothstep(0.62, 0.78, p.y)), hurt = clamp(0.25 * vWorn.z + 0.55 * fade + 0.25 * dirt, 0.0, 1.0);
      float scrape = lkPaint * end * smoothstep(0.80 - 0.22 * hurt, 0.92 - 0.18 * hurt, 0.62 * wrFine.b + 0.45 * wrBig.r) * step(0.12, hurt); dAlbedo = mix(dAlbedo, mix(vec3(0.045), vec3(0.42), step(0.5, wrDice(19.0)) * step(lum, 0.3)), 0.75 * scrape); wrCoat *= 1.0 - scrape;
      // black plastic goes grey
      dAlbedo = mix(dAlbedo, max(dAlbedo, vec3(0.060, 0.061, 0.063) * (0.8 + 0.4 * wrBig.r)), lkMatte * outer * (1.0 - rim) * min(1.0, fade * 1.1));
      // what the road throws up: from below, more behind the wheels; and long runs down the doors
      float side = 1.0 - wrUp, h = p.y + 0.34 * (wrBig.r - 0.5) + 0.10 * (wrFine.g - 0.5), plume = 0.0; if (wr_type.z > 0.1) { float a = p.z - wr_type.x - wr_type.z, b = p.z - wr_type.y - wr_type.z; plume = exp(-max(0.0, a) * 2.6) * step(0.0, a) + exp(-max(0.0, b) * 2.6) * step(0.0, b); }
      float mud = outer * side * dirt * clamp(1.15 * (1.0 - smoothstep(0.16, 0.62 + 0.30 * dirt, h)) + 0.50 * plume * (1.0 - smoothstep(0.35, 0.95, h)) + 0.05, 0.0, 1.0) * (0.70 + 0.55 * wrFine.g);
      dAlbedo *= 1.0 - 0.30 * lkPaint * side * dirt * smoothstep(0.50, 0.85, wrBig.b) * smoothstep(0.42, 0.62, p.y);
      dAlbedo = mix(dAlbedo, vec3(0.118, 0.102, 0.083), clamp(0.80 * mud, 0.0, 0.82)); wrCoat *= 1.0 - 0.85 * clamp(mud * 1.3, 0.0, 1.0);
      // dust that settles, and what birds and trees let fall
      float film = outer * (1.0 - rim) * dust * (0.10 + 0.90 * wrUp) * (0.45 + 1.0 * wrBig.g * wrBig.g + 0.35 * wrFine.g); dAlbedo = mix(dAlbedo, vec3(0.255, 0.228, 0.190), clamp(0.55 * film, 0.0, 0.66)); wrCoat *= 1.0 - clamp(0.95 * film, 0.0, 0.92);
      float drop = lkPaint * wrUp * smoothstep(0.92, 0.99, wrUp) * smoothstep(0.35, 0.5, dust) * smoothstep(0.60, 0.70, wrFine.a) * smoothstep(0.56, 0.60, wrBig.r); dAlbedo = mix(dAlbedo, vec3(0.58, 0.58, 0.54) * (0.55 + 0.6 * wrFine.g), 0.88 * drop); wrCoat *= 1.0 - drop;
      // wheels: brake dust on the metal, more in front; the road on the tyre
      if (rim > 0.5) { float bright = smoothstep(0.02, 0.10, lum), kind = mod(vWorn.w, 8.0); dAlbedo *= mix(1.0, kind < 0.5 ? 1.0 : kind < 1.5 ? 0.62 : kind < 2.5 ? 0.80 : 0.45, bright * step(rr, 0.78));
        float brake = dirt * (rf < rb ? 1.0 : 0.6); dAlbedo = mix(dAlbedo, vec3(0.060, 0.047, 0.038), bright * step(rr, 0.78) * clamp(brake * (0.35 + 0.65 * wrFine.g + 0.25 * (1.0 - rr)), 0.0, 0.85)); dAlbedo = mix(dAlbedo, vec3(0.062, 0.057, 0.050), step(0.74, rr) * (1.0 - bright) * clamp(0.10 + 0.50 * dirt * (0.2 + 0.9 * wrBig.g), 0.0, 0.6)); wrCoat *= 1.0 - 0.8 * dirt; lkRim *= 1.0 - 0.75 * dirt; }
    }
    // dents: what a mirror-smooth door does to the picture in it when it is no longer smooth. One or two small ones from parking, a larger one, or a door that was hit
    vec3 wrDent(vec3 n) {
      if (vWorn.z < 0.5 || lkPaint < 0.5) return n; vec2 g = vec2(0.0); float size = vWorn.z > 2.5 ? 0.24 : vWorn.z > 1.5 ? 0.13 : 0.060, deep = vWorn.z > 2.5 ? 0.075 : vWorn.z > 1.5 ? 0.018 : 0.0062;
      for (int i = 0; i < 2; i++) { float k = float(i) * 7.0; if (vObj.x * (wrDice(11.0 + k) - 0.5) < 0.0) continue; vec2 d = vObj.zy - vec2(mix(-1.35, 1.65, wrDice(23.0 + k)), mix(0.50, 0.82, wrDice(41.0 + k))); if (i == 1) d.x *= 0.6; d /= size; g += d * (deep / size) * exp(-0.5 * dot(d, d)); }
      if (vWorn.z > 2.5) { float e = exp(-6.0 * dot(g, g) - 0.0) ; g *= 1.0 + 0.9 * (wrBig.r - 0.5) + 0.5 * (wrFine.b - 0.5); }
      return normalize(n - vAlong * g.x - vec3(0.0, g.y, 0.0));
    }`;
  // glass: a film of dust, thinner where the wipers go
  Wear.GLASS = LOOK + `
    float wrFilm() { wrLook(); float d = 0.75 * vWear.z + 0.35 * vWear.x; d *= 0.16 + 0.60 * wrUp + 0.28 * (1.0 - wrUp) * smoothstep(0.1, 0.4, dot(normalize(vNormalW), vAlong));
      return clamp(d * (0.25 + 0.85 * wrBig.g + 0.35 * wrBig.b * (1.0 - wrUp)), 0.0, 0.70); }`;

  Wear.fit = (m, dev) => {
    m.shaderChunks.glsl.set('transformInstancingVS', Wear.VS); LINES().forEach((k, i) => m.setAttribute('instance_line' + (i + 1), k));
    m.setParameter('fd_wheel', [0, 0, 0, 9]); m.setParameter('wr_type', [0, 0, 0, 9]); m.setParameter('lk_grime', grime(dev)); m.update(); return m;
  };

  // ---------- the picture all patterns are read from: noise that repeats without a seam
  let tex = null; const N = 256;
  function* noise(seed) { let s = seed; for (;;) yield (s = s * 48271 % 2147483647) / 2147483647; }
  function layer(out, seed, px, py, k) { // smooth noise with px by py cells
    const R = noise(seed), T = Float32Array.from({ length: px * py }, () => R.next().value), ease = t => t * t * (3 - 2 * t);
    for (let y = 0; y < N; y++) {
      const v = y / N * py, j = v | 0, fv = ease(v - j), a = j * px, b = (j + 1) % py * px;
      for (let x = 0; x < N; x++) { const u = x / N * px, i = u | 0, fu = ease(u - i), i1 = (i + 1) % px, p = T[a + i] + (T[a + i1] - T[a + i]) * fu, q = T[b + i] + (T[b + i1] - T[b + i]) * fu; out[y * N + x] += (p + (q - p) * fv) * k; }
    }
  }
  const spread = f => { let a = 1e9, b = -1e9; for (const v of f) { if (v < a) a = v; if (v > b) b = v; } for (let i = 0; i < f.length; i++) f[i] = (f[i] - a) / (b - a); return f; };
  Wear.pixels = () => {
    const F = () => new Float32Array(N * N), big = F(), dust = F(), runs = F(), spots = F();
    [[4, 1], [8, .6], [16, .38], [32, .22], [64, .12], [128, .06]].forEach(([p, k], i) => layer(big, 11 + i * 7, p, p, k));
    [[12, .7], [32, .6], [64, .6], [128, .7]].forEach(([p, k], i) => layer(dust, 101 + i * 7, p, p, k));
    [[32, 2, 1], [64, 3, .8], [128, 4, .6], [128, 24, .25]].forEach(([p, q, k], i) => layer(runs, 211 + i * 7, p, q, k));
    const R = noise(977), r = () => R.next().value; // splashes: a drop and its spray
    for (let i = 0; i < 46; i++) { const x = r() * N, y = r() * N, w = 1.6 + 4.5 * r() * r(), l = 1 + .9 * r(); for (let j = -12; j < 13; j++) for (let k = -12; k < 13; k++) { const d = Math.hypot(k, j / l) / w, o = (Math.round(y + j) + N) % N * N + (Math.round(x + k) + N) % N, v = Math.max(0, 1.15 - d * d * .55); if (v > spots[o]) spots[o] = Math.min(1, v); } }
    const L = [spread(big), spread(dust), spread(runs), spots], D = new Uint8Array(N * N * 4); for (let c = 0; c < 4; c++) for (let i = 0; i < N * N; i++) D[i * 4 + c] = Math.round(L[c][i] * 255); return D;
  };
  const grime = dev => tex || (tex = Tex.sent(new pc.Texture(dev, { name: 'grime', width: N, height: N, format: pc.PIXELFORMAT_RGBA8, mipmaps: true, minFilter: pc.FILTER_LINEAR_MIPMAP_LINEAR, magFilter: pc.FILTER_LINEAR, addressU: pc.ADDRESS_REPEAT, addressV: pc.ADDRESS_REPEAT, anisotropy: 4, levels: [Wear.pixels()] })));
}
