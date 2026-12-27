// How people move when a car comes too close: quick steps out of the way, a jump clear of it, a flinch, a look at it, an arm thrown up. sim.js decides who does what and
// where to; main.js calls Folk.pose for whoever has something to do, after the clip of the moment has been played and before the picture is drawn.
//
// Nothing here is a stored clip. The body is worked out for each picture: every foot that stands stays on its spot in the street, the legs are solved from the feet, the hip flies
// on a true parabola, and trunk and arms go through the few poses in KEYS. So it fits every figure, every distance and every direction, costs nothing to download, and nothing slides.
// The feet come from where the clip had them and end where the clip of standing has them, so it starts and ends without a step in the picture.
//
// Measures (data/out_feel_folk.md): .28 s from the first dip to the last touch of the ground, .30 to .46 s in the air, hip pushed off at up to 14 m/s2, knees giving to some 60 degrees.
//
// Space: metres; of a person: x to their left, y up, z ahead. Angles in degrees where a person writes them.
const Folk = { STEP: 1, JUMP: 2 }; if (typeof window !== 'undefined') window.Folk = Folk;
{
  const { sin, cos, sqrt, abs, min, max, atan2, acos, PI, floor, round } = Math, R = PI / 180, clamp = (v, a, b) => v < a ? a : v > b ? b : v, wrap = a => atan2(sin(a), cos(a)), ss = u => u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u), s5 = u => u <= 0 ? 0 : u >= 1 ? 1 : u * u * u * (10 - 15 * u + 6 * u * u);

  // ---------- the way of the body over the ground, used by sim.js too. D: how far; n: steps, or f: time in the air
  const PUSH = .28, FROM = .05, REST = .34, CAD = .235, SWING = .26, SET = .64;
  Folk.steps = (D, turn) => clamp(round(max(D / .46, abs(turn) / .75)) + 1, 2, 6);
  Folk.air = D => clamp(.27 + D * .065, .32, .46);
  Folk.span = (kind, n) => kind === 2 ? PUSH + n + SET : .06 + (n - 1) * CAD + SWING; // when the last foot stands
  Folk.way = (kind, t, D, n) => { // metres after t seconds
    if (kind === 1) return D * s5((t - .02) / ((n - 1) * CAD + SWING - .02));
    const a = PUSH - FROM, V = D / (.5 * a + n + .5 * REST); let u = t - FROM; if (u <= 0) return 0; if (u < a) { u /= a; return V * a * u * u * u * (1 - u / 2); } let s = V * a * .5; u -= a; if (u < n) return s + V * u; s += V * n; u = min(1, (u - n) / REST); return s + V * REST * (u - u * u * u * (1 - u / 2));
  };
  Folk.when = (kind, x, D, n) => { const T = Folk.span(kind, n); for (let t = .06; t < T; t += .02) if (Folk.way(kind, t, D, n) >= x) return t; return T; }; // how long until x metres are done
  // where somebody who is on the move will be at time t of it: q.ox, q.oz start, q.ux, q.uz direction, q.cx, q.cz the last of the pace they had
  Folk.at = (q, t, o) => { const s = Folk.way(q.act, t, q.far, q.an), c = .13 * (1 - Math.exp(-max(0, t) / .13)); o.x = q.ox + q.ux * s + q.cx * c; o.z = q.oz + q.uz * s + q.cz * c; return o; };

  // ---------- turns as four numbers in one long list, bone by bone
  const NAMES = ['hips', 'spine', 'chest', 'neck', 'head', 'lids', 'shoulder.L', 'arm.L', 'forearm.L', 'hand.L', 'shoulder.R', 'arm.R', 'forearm.R', 'hand.R', 'thigh.L', 'shin.L', 'foot.L', 'toe.L', 'thigh.R', 'shin.R', 'foot.R', 'toe.R'], N = NAMES.length;
  const HIPS = 0, SPINE = 1, CHEST = 2, NECK = 3, HEAD = 4, LIDS = 5, SHO = 6, ARM = 7, FORE = 8, HAND = 9, LEG = 14, SHIN = 15, FOOT = 16, TOE = 17; // of the left side; the right arm is 4 further on, the right leg too
  const Q = new Float64Array((N + 8) * 4), T0 = N, T1 = N + 1, T2 = N + 2, GH = N + 3, GT = N + 4, GS = N + 5, GF = N + 6, T3 = N + 7; // the pose, then places to reckon in
  const mul = (o, a, b) => { o *= 4; a *= 4; b *= 4; const ax = Q[a], ay = Q[a + 1], az = Q[a + 2], aw = Q[a + 3], bx = Q[b], by = Q[b + 1], bz = Q[b + 2], bw = Q[b + 3]; Q[o] = aw * bx + ax * bw + ay * bz - az * by; Q[o + 1] = aw * by - ax * bz + ay * bw + az * bx; Q[o + 2] = aw * bz + ax * by - ay * bx + az * bw; Q[o + 3] = aw * bw - ax * bx - ay * by - az * bz; };
  const inv = (o, a) => { o *= 4; a *= 4; Q[o] = -Q[a]; Q[o + 1] = -Q[a + 1]; Q[o + 2] = -Q[a + 2]; Q[o + 3] = Q[a + 3]; };
  const eul = (o, y, z, x) => { // first about x, then z, then y: bow, lean to the right, turn to the left
    const a = x * R / 2, b = y * R / 2, c = z * R / 2, sx = sin(a), cx = cos(a), sy = sin(b), cy = cos(b), sz = sin(c), cz = cos(c), ex = cz * sx, ey = sz * sx, ez = sz * cx, ew = cz * cx; o *= 4; Q[o] = cy * ex + sy * ez; Q[o + 1] = cy * ey + sy * ew; Q[o + 2] = cy * ez - sy * ex; Q[o + 3] = cy * ew - sy * ey; };
  const mix = (o, a, b, w) => { // from a to b by w
    if (w <= 0) { if (o !== a) for (let i = 0; i < 4; i++) Q[o * 4 + i] = Q[a * 4 + i]; return; } o *= 4; a *= 4; b *= 4; let d = Q[a] * Q[b] + Q[a + 1] * Q[b + 1] + Q[a + 2] * Q[b + 2] + Q[a + 3] * Q[b + 3], s = 1; if (d < 0) { d = -d; s = -1; } let p = 1 - w, q = w; if (d < .9995) { const g = acos(d), k = 1 / sin(g); p = sin(p * g) * k; q = sin(q * g) * k; } q *= s; const x = Q[a] * p + Q[b] * q, y = Q[a + 1] * p + Q[b + 1] * q, z = Q[a + 2] * p + Q[b + 2] * q, v = Q[a + 3] * p + Q[b + 3] * q, l = 1 / sqrt(x * x + y * y + z * z + v * v); Q[o] = x * l; Q[o + 1] = y * l; Q[o + 2] = z * l; Q[o + 3] = v * l; };
  const V = { x: .5, y: .5, z: .5 }, turn = (a, x, y, z) => { a *= 4; const qx = Q[a], qy = Q[a + 1], qz = Q[a + 2], w = Q[a + 3], tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x); V.x = x + w * tx + qy * tz - qz * ty; V.y = y + w * ty + qz * tx - qx * tz; V.z = z + w * tz + qx * ty - qy * tx; };
  // the turn that lays the bone (ax, ay, az), whose joint bends about x, along (dx, dy, dz) with its joint about (hx, hy, hz)
  const lay = (o, ax, ay, az, dx, dy, dz, hx, hy, hz) => {
    let l = 1 / sqrt(ax * ax + ay * ay + az * az); ax *= l; ay *= l; az *= l; l = 1 / sqrt(dx * dx + dy * dy + dz * dz); dx *= l; dy *= l; dz *= l; let bx = 1 - ax * ax, by = -ax * ay, bz = -ax * az; l = 1 / sqrt(bx * bx + by * by + bz * bz); bx *= l; by *= l; bz *= l; const k = hx * dx + hy * dy + hz * dz; hx -= dx * k; hy -= dy * k; hz -= dz * k; l = 1 / sqrt(hx * hx + hy * hy + hz * hz); hx *= l; hy *= l; hz *= l;
    const cx = ay * bz - az * by, cy = az * bx - ax * bz, cz = ax * by - ay * bx, ex = dy * hz - dz * hy, ey = dz * hx - dx * hz, ez = dx * hy - dy * hx; // from axes to axes
    const m00 = dx * ax + hx * bx + ex * cx, m01 = dx * ay + hx * by + ex * cy, m02 = dx * az + hx * bz + ex * cz, m10 = dy * ax + hy * bx + ey * cx, m11 = dy * ay + hy * by + ey * cy, m12 = dy * az + hy * bz + ey * cz, m20 = dz * ax + hz * bx + ez * cx, m21 = dz * ay + hz * by + ez * cy, m22 = dz * az + hz * bz + ez * cz, t = m00 + m11 + m22; let x, y, z, w;
    if (t > 0) { const s = .5 / sqrt(t + 1); w = .25 / s; x = (m21 - m12) * s; y = (m02 - m20) * s; z = (m10 - m01) * s; } else if (m00 > m11 && m00 > m22) { const s = 2 * sqrt(1 + m00 - m11 - m22); w = (m21 - m12) / s; x = .25 * s; y = (m01 + m10) / s; z = (m02 + m20) / s; } else if (m11 > m22) { const s = 2 * sqrt(1 + m11 - m00 - m22); w = (m02 - m20) / s; x = (m01 + m10) / s; y = .25 * s; z = (m12 + m21) / s; } else { const s = 2 * sqrt(1 + m22 - m00 - m11); w = (m10 - m01) / s; x = (m02 + m20) / s; y = (m12 + m21) / s; z = .25 * s; } o *= 4; Q[o] = x; Q[o + 1] = y; Q[o + 2] = z; Q[o + 3] = w; };

  // ---------- the poses of a jump. Time runs 0 to 1 until the feet leave, to 2 in the air, to 3 while the knees give, to 4 until all is quiet
  const key = (K, t) => { let i = 0; while (i < K.length - 4 && t > K[i + 2]) i += 2; const u = (t - K[i]) / (K[i + 2] - K[i]); return K[i + 1] + (K[i + 3] - K[i + 1]) * ss(u); };
  const KEYS = {
    bow: [0, 0, .38, 21, 1, 9, 1.55, 13, 2, 17, 2.40, 30, 3, 13, 3.6, 3, 4, 0], lean: [0, 0, .38, 5, 1, 9, 1.55, -4, 2, -2, 2.45, 13, 3, 5, 3.5, -1, 4, 0], shrug: [0, 0, .25, 13, 1, 9, 2, 6, 3, 3, 4, 0],
    // the arm on the side one jumps to, then the other: how far forward, how far out, the elbow
    f0: [0, 4, .38, -20, 1, 12, 1.7, 42, 2.3, 24, 3, 18, 4, 2], o0: [0, 4, .38, 10, 1, 22, 1.7, 62, 2.3, 34, 2.8, 14, 4, 3], e0: [0, 12, .38, 62, 1, 76, 1.7, 30, 2.3, 52, 3, 38, 4, 11], f1: [0, 4, .38, -27, 1, -6, 1.7, 24, 2.3, 42, 3, 20, 4, 2], o1: [0, 4, .38, 8, 1, 15, 1.7, 42, 2.3, 62, 2.9, 22, 4, 3], e1: [0, 12, .38, 56, 1, 72, 1.7, 60, 2.3, 28, 3, 46, 4, 11] };

  // ---------- a figure
  Folk.rig = e => { const n = NAMES.map(k => e.findByName(k)); if (n.some(b => !b)) return null; const o = new Float64Array(N * 3); n.forEach((b, i) => { const p = b.getLocalPosition(); o[i * 3] = p.x; o[i * 3 + 1] = p.y; o[i * 3 + 2] = p.z; });
    const len = i => sqrt(o[i * 3] ** 2 + o[i * 3 + 1] ** 2 + o[i * 3 + 2] ** 2); return { n, o, eyes: e.findByName('eyes'), l1: len(SHIN), l2: len(FOOT), seen: 0, w: 0, y0: 0, y1: 0, F: new Float64Array(8) /* each foot at the start: x, z, height of the ground, direction */, b: new Float64Array(8) /* where the clip has them: x, y, z, turned out */, up: new Float64Array(2), A: o[1] + o[FOOT * 3 + 1] + o[SHIN * 3 + 1] + o[LEG * 3 + 1] + .024 /* the ankle over the ground */, look: 0, vl: 0, ex: 0, ey: 0, dip: 0, gaze: 0, sit: 0 }; };
  // is there anything to do for this person?
  Folk.busy = (q, r) => q.act > 0 || q.gaze > 0 || q.jolt > 0 || q.sign > 0 || r && (r.w > .002 || r.gaze > .004);

  // Which clip a person plays. sim.js knows what they do this instant; a body needs longer: who stops takes the last short steps out, who stands has stood for a moment before the feet go
  // again, and nobody starts to talk and leaves off in one breath. A leap or a step out of a car's way waits for nothing (Folk.pose bends the figure then, whatever the clip).
  // o: { spin, yaw, round, does, held, due }, kept by the caller; has: the clips of this figure. Returns the clip's name; o.round: the feet tread on the spot
  const FEET = { walk: 1, walkphone: 1 }, LAST = { stop: .08 /* so long the wish to stand must hold */, steps: .7, stand: .7, set: .16 /* off on a walk after that */, chat: 1.4 };
  Folk.does = function (o, q, dt, has) {
    if (dt > 0) o.spin += (abs(wrap(q.yaw - o.yaw)) / dt - o.spin) * min(1, dt * 7); o.yaw = q.yaw;
    const goes = q.st === 'walk' || q.dodge > 0, turns = !goes && !q.act && !q.clip && o.spin > (FEET[o.does] ? .25 : .6); // nobody turns on the spot like a chessman: little steps
    const want = q.act && !q.pram ? q.phone && has.phone ? 'phone' : 'idle' : q.clip && has[q.clip] ? q.clip : goes || turns ? q.phone && has.walkphone ? 'walkphone' : 'walk'
      : q.talk && q.mode === 'loop' && has.talk ? 'talk' : q.phone && has.phone ? 'phone' : q.mode === 'kerb' && has.wait ? 'wait' : 'idle';
    const was = o.does; o.held = (o.held || 0) + dt;
    if (want !== was) {
      const from = FEET[was], to = FEET[want]; if (o.wish !== !!to) { o.wish = !!to; o.due = 0; } o.due += dt;
      const now = !was || q.act || q.dodge > 0 || !FEET[was] && !has[was] || (from && to ? o.held > LAST.steps : from ? o.held > LAST.steps && o.due > LAST.stop : to ? goes ? o.held > (q.haz > 0 || q.rush > 0 || q.v > .5 ? 0 : LAST.set) : o.held > LAST.stand && o.due > .06 : o.held > LAST.chat && o.due > .3);
      if (now) { o.does = want; o.held = 0; o.due = 0; }
    } else o.due = 0;
    o.round = !!FEET[o.does] && !goes; return o.does;
  };

  const O = { x: .5, z: .5 }, E = { x: .5, z: .5 }, F = { x: .5, y: .5, z: .5, up: .5, yaw: .5, bend: .5, on: .5 };
  // where foot s (0 left, 1 right) is at time t, in the street: on the ground, or on its way through the air from one spot to the next
  function step(r, q, s, t, first, ground) {
    const jump = q.act === 2, lead = s === first, nth = jump ? 2 : (q.an + (lead ? 1 : 0)) >> 1, air = PUSH + q.an, b = s * 4; let k = 0, x = r.F[b], z = r.F[b + 1], y = r.F[b + 2] + r.up[s] * (1 - ss(t / .11)), a = r.F[b + 3], up = 0;
    for (; k < nth; k++) {
      let t0, t1, h, on; if (!jump) { const i = k * 2 + (lead ? 0 : 1); t0 = .06 + i * CAD; t1 = t0 + SWING; h = .075; on = 0; } else if (k === 0) { t0 = lead ? PUSH - .085 : PUSH; t1 = lead ? air : air + .085; h = lead ? .13 : .25; on = lead ? .38 : .13; } else { t0 = air + (lead ? .17 : .31); t1 = t0 + .20; h = .055; on = 0; }
      if (jump && k === 0) up = 52 * ss((t - t0 + .15) / .15) * (lead ? .6 : 1); else up = 34 * ss((t - t0 + .10) / .10); if (t <= t0) break; const last = k === nth - 1, u = min(1, (t - t0) / (t1 - t0));
      Folk.at(q, last ? 99 : jump ? air : t1 + CAD * .55, E); if (jump && !last) on = min(on, Folk.way(2, 99, q.far, q.an) - Folk.way(2, air, q.far, q.an) + (lead ? .06 : -.06)); const g = last || jump ? q.to : q.from + wrap(q.to - q.from) * s5((t1 + CAD * .55) / Folk.span(1, q.an)), c = cos(g), d = sin(g), lx = r.b[b], lz = r.b[b + 2], X = E.x - c * lx - d * lz + q.ux * on, Z = E.z + d * lx - c * lz + q.uz * on, Y = ground(X, Z), e = jump && k === 0 ? (lead ? u : u ** 1.25) : ss(u), p = jump && k === 0 ? e * .45 + ss(e) * .55 : e;
      x += (X - x) * p; z += (Z - z) * p; y += (Y - y) * ss(u * 1.15) + h * (jump && k === 0 ? sin(PI * u ** .85) : sin(PI * u) ** 1.5); a += wrap(g + r.b[b + 3] - a) * ss(u); up = up * (1 - ss(u / .55)) + (jump && k === 0 ? 20 * ss((u - .5) / .5) : -7 * ss((u - .45) / .4) * (1 - ss((u - .85) / .15))); if (u < 1) { F.x = x; F.y = y; F.z = z; F.yaw = a; F.up = up; F.bend = 0; F.on = jump && k === 0 ? ss((u - .62) / .38) : max(1 - ss(u / .3), ss((u - .55) / .45)); return; }
      x = X; z = Z; y = Y; a = g + r.b[b + 3]; up = jump && k === 0 ? 20 * (1 - ss((t - t1) / .07)) : 0; }
    F.x = x; F.y = y; F.z = z; F.yaw = a; F.up = up; F.bend = F.on = 1;
  }
  // one leg from hip to toe. The foot stands on its ball when the heel is up
  function limb(r, s, w, hx, hy, hz, yaw, px, py, pz) {
    const B = LEG + s * 4, o = r.o, sg = s ? -1 : 1; turn(GH, o[B * 3], o[B * 3 + 1], o[B * 3 + 2]); const jx = hx + V.x, jy = hy + V.y, jz = hz + V.z, dx = F.x - px, dz = F.z - pz, c = cos(yaw), n = sin(yaw), out = wrap(F.yaw - yaw), so = sin(out), co = cos(out);
    let ax = -dx * c + dz * n, az = -dx * n - dz * c, ay = F.y - py + r.A; const A = r.A, bz = o[(B + 3) * 3 + 2], u = F.up * R; if (F.up > 0) { const cu = cos(u), su = sin(u), ry = -(-A * cu - bz * su) - A, rz = bz - (bz * cu - A * su); ay += ry; ax += so * rz; az += co * rz; } // up on the toes: turned about the ball
    let ex = ax - jx, ey = ay - jy, ez = az - jz, L = sqrt(ex * ex + ey * ey + ez * ez), m = (r.l1 + r.l2) * .9985; if (L > m) { ex *= m / L; ey *= m / L; ez *= m / L; L = m; } const a = (r.l1 * r.l1 - r.l2 * r.l2 + L * L) / (2 * L), h = sqrt(max(0, r.l1 * r.l1 - a * a)), ux = ex / L, uy = ey / L, uz = ez / L; let kx = so, ky = 0, kz = co; const d = kx * ux + kz * uz; kx -= ux * d; ky -= uy * d; kz -= uz * d; const l = 1 / sqrt(kx * kx + ky * ky + kz * kz); kx = ux * a + kx * l * h; ky = uy * a + ky * l * h; kz = uz * a + kz * l * h;
    lay(GT, o[B * 3 + 3], o[B * 3 + 4], o[B * 3 + 5], kx, ky, kz, co, 0, -so); lay(GS, o[B * 3 + 6], o[B * 3 + 7], o[B * 3 + 8], ex - kx, ey - ky, ez - kz, co, 0, -so); eul(GF, out / R, 0, F.up);
    inv(T0, GH); mul(T0, T0, GT); mix(B, B, T0, w); inv(T0, GT); mul(T0, T0, GS); mix(B + 1, B + 1, T0, w); inv(T0, GS); mul(T0, T0, GF); mix(B + 2, B + 2, T0, w); eul(T0, 0, 0, F.bend ? -max(0, F.up) : -max(0, F.up) * .25); mix(B + 3, B + 3, T0, w);
  }
  // one arm. s: 0 left, 1 right; forward, out, elbow, turned in, and the palm turned up
  const arm = (s, f, o, e, w, inn = 0, palm = 0) => { const B = ARM + s * 4, g = s ? -1 : 1; eul(T0, 0, g * o, -f); mix(B, B, T0, w); eul(T0, -g * inn, 0, -e); if (palm) { eul(T1, g * palm * .7, 0, 0); mul(T0, T0, T1); eul(T1, g * palm * .3, 0, 0); mix(B + 2, B + 2, T1, w); } mix(B + 1, B + 1, T0, w); };
  const more = (b, y, z, x) => { eul(T0, y, z, x); mul(b, T0, b); };

  // Who goes slowly takes shorter steps, not the same ones in slow motion. The clip's legs and arms swing k times as far, and the hip rises until the lower foot is where the clip had it. Call right after the clip has been played
  const low = (r, hy) => { let m = 9; for (let s = 0; s < 2; s++) { const B = LEG + s * 4, o = r.o; let y = hy; turn(HIPS, o[B * 3], o[B * 3 + 1], o[B * 3 + 2]); y += V.y; mul(T1, HIPS, B); turn(T1, o[B * 3 + 3], o[B * 3 + 4], o[B * 3 + 5]); y += V.y; mul(T2, T1, B + 1); turn(T2, o[B * 3 + 6], o[B * 3 + 7], o[B * 3 + 8]); y += V.y; mul(T1, T2, B + 2); turn(T1, 0, -r.A, -.05); m = min(m, y + V.y); turn(T1, o[B * 3 + 9], -r.A, o[B * 3 + 11]); m = min(m, y + V.y); } return m; }; // heel and ball of both feet
  Folk.stride = function (r, k, arms) {
    const n = r.n; for (let i = 0; i < N; i++) if (i === HIPS || i >= LEG || arms && (i === ARM || i === ARM + 4)) { const a = n[i].localRotation, b = i * 4; Q[b] = a.x; Q[b + 1] = a.y; Q[b + 2] = a.z; Q[b + 3] = a.w; } const h = n[0].localPosition, y = low(r, h.y); eul(T3, 0, 0, 0);
    for (let i = LEG; i < N; i++) mix(i, T3, i, k); if (arms) for (let s = 0; s < 2; s++) { eul(T0, 0, (s ? 1 : -1) * 4, 0); mix(ARM + s * 4, T0, ARM + s * 4, .35 + .65 * k); }
    n[0].setLocalPosition(h.x * k, h.y + y - low(r, h.y), h.z * k); for (let i = LEG; i < N; i++) n[i].setLocalRotation(Q[i * 4], Q[i * 4 + 1], Q[i * 4 + 2], Q[i * 4 + 3]); if (arms) for (const i of [ARM, ARM + 4]) n[i].setLocalRotation(Q[i * 4], Q[i * 4 + 1], Q[i * 4 + 2], Q[i * 4 + 3]);
  };

  // Nobody carries themselves like the next one. A clip is shared by every copy of a figure and is the same on both sides; this lays the person over it: how they hold back and head, the shoulder
  // with the strap a little higher, one arm that swings less than the other, elbows of different bend, a head that is never quite still. i: which person, t: their own clock in seconds.
  // walk, still: how far they are walking or held still by what they do (a phone, a pram), 0 to 1, moving with the blend of the clips, or arms and head would leap when the clip changes.
  // Call once after the clip has been played, before stride and pose
  const EYES = 6; // degrees to the side: both eyes hang on one bone between them, and further round one would come out of its lids and the other sink in
  const COAT = { 5: 6, 9: 8, 16: 10 }; // degrees
  const LOAD = { 0: 0, 1: 0, 2: 0, 4: 0, 5: 1, 8: 0, 10: -1, 11: -1, 13: -1, 14: 1, 15: -1 }, // the side of the lower shoulder: +1 their left. Two straps: none
    HELD = { 1: 0, 2: 1, 3: 1, 8: 0, 10: 0, 11: 1, 12: 1, 14: 0, 16: 1 }, // the hand that holds something: 0 left, 1 right
    any = (i, k) => { const a = sin(i * 127.1 + k * 311.7) * 43758.5453; return a - floor(a); }, drift = (t, i, k) => sin(t * (.31 + .23 * any(i, k)) + 6.28 * any(i, k + 1)) * .6 + sin(t * (.83 + .4 * any(i, k + 2)) + 6.28 * any(i, k + 3)) * .4;
  Folk.self = function (r, who, i, t, walk, still) {
    const n = r.n, get = b => { const a = n[b].localRotation, k = b * 4; Q[k] = a.x; Q[k + 1] = a.y; Q[k + 2] = a.z; Q[k + 3] = a.w; }, put = b => n[b].setLocalRotation(Q[b * 4], Q[b * 4 + 1], Q[b * 4 + 2], Q[b * 4 + 3]);
    for (const b of [SPINE, CHEST, NECK, HEAD, SHO, SHO + 4]) get(b);
    const load = LOAD[who] || (any(i, 1) - .5) * .9, bow = -1 + 5.5 * any(i, 2), poke = 1 + 6 * any(i, 3), part = (a, b) => a + (b - a) * walk, free = 1 - still, lean = load * 1.5 + drift(t, i, 10) * part(1.6, .5), turn = drift(t, i, 20) * part(4.5, 1.2);
    more(SPINE, turn * .4, lean * .5, bow * .4 + drift(t, i, 30) * .8); more(CHEST, turn * .6, lean * .5, bow * .6);
    more(SHO, 0, 1.5 - 2.4 * load - 3 * any(i, 4), 0); more(SHO + 4, 0, -1.5 - 2.4 * load + 3 * any(i, 5), 0);
    const wide = part(16, 13), look = free * drift(t * .8, i, 40) * wide, down = free * part(3 * drift(t, i, 50), 5 + 5 * drift(t * .7, i, 50));
    more(NECK, look * .35, -lean * .4, poke * .7 + down * .3); more(HEAD, look * .65, -lean * .6 + 3 * (any(i, 6) - .5), down * .7 - (bow + poke) * .55);
    for (const b of [SPINE, CHEST, NECK, HEAD, SHO, SHO + 4]) put(b);
    // The eyes hold a point while the head drifts, and leap to the next one ahead of it: a look every one to three seconds. Who walks blinks too (the clips of standing do it themselves)
    r.ex = 0; r.ey = 11 * still; if (r.eyes && free > 0) {
      const every = 1.1 + 1.6 * any(i, 51), at = t / every, n0 = floor(at), aim = n => [drift((n + .7) * every * .8, i, 40) * wide + (any(i * 31 + n, 52) - .5) * 16, (any(i * 17 + n, 53) - .4) * 9], a = aim(n0 - 1), b = aim(n0), u = ss((at - n0) * every / .05);
      r.ex = clamp((a[0] + (b[0] - a[0]) * u) * free - look, -EYES, EYES); r.ey += (a[1] + (b[1] - a[1]) * u) * free; eul(T0, r.ex, 0, r.ey); r.eyes.setLocalRotation(Q[T0 * 4], Q[T0 * 4 + 1], Q[T0 * 4 + 2], Q[T0 * 4 + 3]);
      const shut = (t + 9 * any(i, 54)) % (2.8 + 2.6 * any(i, 55)) / .17; if (walk > .5 && shut < 1) { get(LIDS); eul(T0, 0, 0, 33 * sin(PI * shut)); mul(LIDS, LIDS, T0); put(LIDS); }
    }
    if (walk < 1 && free > 0 && COAT[who]) for (let s = who === 16 ? 1 : 0; s < 2; s++) { const B = ARM + s * 4; get(B); eul(T0, 0, (s ? -1 : 1) * COAT[who] * (1 - walk) * free, -7 * (1 - walk) * free); mul(B, T0, B); put(B); } // a wide coat: the hands stay outside it
    const much = walk * free; if (much <= 0) return;
    for (let s = 0; s < 2; s++) { if (HELD[who] === s) continue;
      const B = ARM + s * 4, g = s ? -1 : 1, k = 1 + ((any(i, 7) < .5 ? 1 - s : s) ? .25 * any(i, 8) - .18 : .35 * any(i, 9) - .65) * much; get(B); get(B + 1); get(B + 2);
      eul(T0, 0, g * (2 + 3 * any(i, 11 + s)) * (k < 1 ? 1 : much), k < 1 ? 1 : much); if (k < 1) mix(B, T0, B, k); else { inv(T1, T0); mul(T1, T1, B); eul(T2, 0, 0, 0); mix(T1, T2, T1, k); mul(B, T0, T1); }
      eul(T0, -g * 6 * any(i, 13 + s) * much, 0, -10 * any(i, 15 + s) * much); mul(B + 1, B + 1, T0); eul(T0, -g * (4 + 10 * any(i, 17 + s)) * much, 0, -4 * any(i, 19 + s) * much); mul(B + 2, B + 2, T0); put(B); put(B + 1); put(B + 2); }
  };

  // ---------- feet that stay where they stand. The clip knows one pace only and nothing of starting, stopping and turning: then the soles slid along the pavement, up to half a metre a second.
  // Here a foot on the ground keeps its spot (heel first, then the ball) and its direction, the leg is bent to reach it, and the hip comes down where a leg is too short. In the air it finds its way back
  // to the clip. Who has stopped with a foot far from where it would stand sets it right with one small step. weight: 0 leaves the clip as it is. Call last, before pose
  const REACH = .20, hypot2 = (a, b) => sqrt(a * a + b * b), arc = (o, ax, ay, az, bx, by, bz) => { // the shortest turn from a to b
    const l = 1 / sqrt((ax * ax + ay * ay + az * az) * (bx * bx + by * by + bz * bz)), w = 1 + (ax * bx + ay * by + az * bz) * l, x = (ay * bz - az * by) * l, y = (az * bx - ax * bz) * l, z = (ax * by - ay * bx) * l, n = 1 / sqrt(x * x + y * y + z * z + w * w); o *= 4; Q[o] = x * n; Q[o + 1] = y * n; Q[o + 2] = z * n; Q[o + 3] = w * n; };
  const foot = () => ({ ex: 0, ez: 0, a: 0, bx: 0, bz: 0, hx: 0, hz: 0, mz: 0, on: false, ball: true, step: 0, sx: 0, sz: 0, sa: 0, wait: 0, free: 0, ax: 0, ay: 0, az: 0, jx: 0, jz: 0, jy: 0, kx: 0, ky: 0, kz: 0, lift: 0, gx: 0, gy: 0, gz: 0 });
  Folk.plant = function (r, q, dt, weight, still) {
    const n = r.n, o = r.o, P = r.P || (r.P = [foot(), foot()]), c = cos(q.yaw), d = sin(q.yaw), jump = !(r.fresh > 0) || abs(q.x - r.qx) + abs(q.z - r.qz) > .4, turned = jump ? 0 : wrap(q.yaw - r.qy); r.fresh = 1; r.qx = q.x; r.qz = q.z; r.qy = q.yaw;
    for (let i = 0; i < N; i++) if (i === HIPS || i >= LEG) { const a = n[i].localRotation, b = i * 4; Q[b] = a.x; Q[b + 1] = a.y; Q[b + 2] = a.z; Q[b + 3] = a.w; }
    const h = n[0].localPosition; let drop = 0;
    for (let s = 0; s < 2; s++) { const f = P[s], B = LEG + s * 4; turn(HIPS, o[B * 3], o[B * 3 + 1], o[B * 3 + 2]); f.jx = h.x + V.x; f.jy = h.y + V.y; f.jz = h.z + V.z; mul(T1, HIPS, B); turn(T1, o[B * 3 + 3], o[B * 3 + 4], o[B * 3 + 5]); f.kx = f.jx + V.x; f.ky = f.jy + V.y; f.kz = f.jz + V.z; mul(T2, T1, B + 1); turn(T2, o[B * 3 + 6], o[B * 3 + 7], o[B * 3 + 8]); f.ax = f.kx + V.x; f.ay = f.ky + V.y; f.az = f.kz + V.z; mul(T1, T2, B + 2);
      turn(T1, o[B * 3 + 9], -r.A, o[B * 3 + 11]); const bx = f.ax + V.x, by = f.ay + V.y, bz = f.az + V.z; turn(T1, 0, -r.A, -.05); const hx = f.ax + V.x, hy = f.ay + V.y, hz = f.az + V.z, ball = by <= hy + .004, mz = ball ? bz : hz;
      const BX = q.x - c * bx - d * bz, BZ = q.z + d * bx - c * bz, HX = q.x - c * hx - d * hz, HZ = q.z + d * hx - c * hz, back = jump || ball !== f.ball ? f.on ? 0 : 1 : (mz - f.mz) / max(dt, .004); // how fast it goes ahead of the body
      const on = min(by, hy) < (f.on ? .024 : .015) && (still || back < .15) && !(f.step > 0); if (f.step > 0 && !still) { f.step = 0; f.free = .14; } /* off again before the step is done */ f.lift = f.lift < .001 ? 0 : f.lift * Math.exp(-dt * 14); f.free = on ? 0 : f.free + dt;
      if (jump) { f.ex = f.ez = f.a = f.step = f.wait = 0; } else if (f.step > 0) { f.step = max(0, f.step - dt / .36); const u = ss(1 - f.step); f.ex = f.sx * (1 - u); f.ez = f.sz * (1 - u); f.a = f.sa * (1 - u); f.lift = .045 * sin(PI * (1 - f.step)); }
      else if (on && f.on) { f.ex += ball ? f.bx - BX : f.hx - HX; f.ez += ball ? f.bz - BZ : f.hz - HZ; f.a -= turned; const l = hypot2(f.ex, f.ez), k = min(1, REACH / max(l, 1e-6)); f.ex *= k; f.ez *= k; f.a = clamp(wrap(f.a), -.6, .6);
        f.wait = still && (l > .05 || abs(f.a) > .22) ? f.wait + dt : 0; if (f.wait > .22 && !(P[1 - s].step > 0) && P[1 - s].on) { f.step = 1; f.wait = 0; f.sx = f.ex; f.sz = f.ez; f.sa = f.a; } }
      else if (!on) { const k = Math.exp(-dt * 12 * min(1, f.free / .14)); /* not at once, or the knee would jerk */ f.ex *= k; f.ez *= k; f.a *= k; }
      f.on = on; f.ball = ball; f.mz = mz; f.bx = BX; f.bz = BZ; f.hx = HX; f.hz = HZ;
      f.gx = f.ax + (-f.ex * c + f.ez * d) * weight; f.gz = f.az + (-f.ex * d - f.ez * c) * weight; f.gy = f.ay + f.lift * weight; // where the ankle goes
      if (f.a) { const x = ball ? bx - f.ax : hx - f.ax, z = ball ? bz - f.az : hz - f.az, C = cos(f.a * weight), S = sin(f.a * weight); f.gx += x - (x * C + z * S); f.gz += z - (z * C - x * S); } // turned about the point it stands on
      const m = (r.l1 + r.l2) * .9992, ex = f.gx - f.jx, ez = f.gz - f.jz, top = f.gy + sqrt(max(m * m * .6, m * m - ex * ex - ez * ez)); drop = max(drop, f.jy - top); }
    drop = r.sunk = jump ? drop : clamp(drop, (r.sunk || 0) - dt * .22, (r.sunk || 0) + dt * .6); if (drop < 1e-4 || q.pram) drop = 0; /* the pram hangs on those bones */ // down and up no faster than a body goes
    for (let s = 0; s < 2; s++) { const f = P[s], B = LEG + s * 4; if (!drop && !f.lift && !f.a && abs(f.ex) + abs(f.ez) < 1e-4) continue;
      const jx = f.jx, jy = f.jy - drop, jz = f.jz, ex = f.gx - jx, ey = f.gy - jy, ez = f.gz - jz, L = min(sqrt(ex * ex + ey * ey + ez * ez), (r.l1 + r.l2) * .9995), a = (r.l1 * r.l1 - r.l2 * r.l2 + L * L) / (2 * L), high = sqrt(max(0, r.l1 * r.l1 - a * a)), l = 1 / sqrt(ex * ex + ey * ey + ez * ez), ux = ex * l, uy = ey * l, uz = ez * l;
      const cx = f.ax - f.jx, cy = f.ay - f.jy, cz = f.az - f.jz; let kx = f.kx - f.jx, ky = f.ky - f.jy, kz = f.kz - f.jz; const e = (kx * cx + ky * cy + kz * cz) / (cx * cx + cy * cy + cz * cz); kx -= cx * e; ky -= cy * e; kz += .006 - cz * e; /* how far the knee stands off the line from hip to ankle in the clip */ const p = kx * ux + ky * uy + kz * uz; kx -= ux * p; ky -= uy * p; kz -= uz * p; const g = 1 / max(1e-6, sqrt(kx * kx + ky * ky + kz * kz)); kx = ux * a + kx * g * high; ky = uy * a + ky * g * high; kz = uz * a + kz * g * high; // the knee stays in the plane the clip has it in
      mul(GT, HIPS, B); mul(GS, GT, B + 1); mul(GF, GS, B + 2); arc(T0, f.kx - f.jx, f.ky - f.jy, f.kz - f.jz, kx, ky, kz); mul(GT, T0, GT); arc(T0, f.ax - f.kx, f.ay - f.ky, f.az - f.kz, ux * L - kx, uy * L - ky, uz * L - kz); mul(GS, T0, GS); if (f.a) { eul(T0, f.a * weight / R, 0, 0); mul(GF, T0, GF); }
      inv(T0, HIPS); mul(B, T0, GT); inv(T0, GT); mul(B + 1, T0, GS); inv(T0, GS); mul(B + 2, T0, GF); for (let i = B; i < B + 3; i++) n[i].setLocalRotation(Q[i * 4], Q[i * 4 + 1], Q[i * 4 + 2], Q[i * 4 + 3]); }
    if (drop) n[0].setLocalPosition(h.x, h.y - drop, h.z);
  };

  const FREE = { 1: 1, 2: 0, 3: 0, 8: 1, 10: 1, 11: 0, 12: 0, 14: 1, 15: 1, 16: 0 }; // who holds a cup, a phone or a laptop has this hand free (models/cast.py)
  // Bends the figure for this picture. yaw as the game has it, y the height the figure stands at; returns that height, which changes in a jump from a kerb
  Folk.pose = function (r, q, dt, y, ground) {
    const n = r.n, M = q.act || q.jolt > 0 || q.sign > 0 || q.tug > 0 ? N : 6; /* a mere look moves only the trunk and the head */ for (let i = 0; i < M; i++) { const a = n[i].localRotation, k = i * 4; Q[k] = a.x; Q[k + 1] = a.y; Q[k + 2] = a.z; Q[k + 3] = a.w; } const h = n[0].localPosition; let hx = h.x, hy = h.y, hz = h.z; const who = q.who % 18, own = (q.i * 37 % 11) / 10 - .5, held = FREE[who]; let legs = 0;
    // where the clip has the feet
    if (q.act) { const o = r.o; for (let s = 0; s < 2; s++) { const B = LEG + s * 4, b = s * 4; let x = hx, u = hy, z = hz; turn(HIPS, o[B * 3], o[B * 3 + 1], o[B * 3 + 2]); x += V.x; u += V.y; z += V.z; mul(T1, HIPS, B); turn(T1, o[B * 3 + 3], o[B * 3 + 4], o[B * 3 + 5]); x += V.x; u += V.y; z += V.z; mul(T2, T1, B + 1); turn(T2, o[B * 3 + 6], o[B * 3 + 7], o[B * 3 + 8]); x += V.x; u += V.y; z += V.z; mul(T1, T2, B + 2); turn(T1, 0, 0, 1); r.b[b] = x; r.b[b + 1] = u; r.b[b + 2] = z; r.b[b + 3] = atan2(V.x, V.z); }
      if (r.seen !== q.nth) { // it begins: the feet stay where they are now, and one that was in the air comes down there
        r.seen = q.nth; const c = cos(q.yaw), d = sin(q.yaw); for (let s = 0; s < 2; s++) { const b = s * 4, x = r.b[b], z = r.b[b + 2]; r.F[b] = q.x - c * x - d * z; r.F[b + 1] = q.z + d * x - c * z; r.F[b + 2] = ground(r.F[b], r.F[b + 1]); r.F[b + 3] = q.yaw + r.b[b + 3]; r.up[s] = max(0, r.b[b + 1] - r.A); } r.y0 = r.w > .3 ? r.yy : y; Folk.at(q, 99, E); r.y1 = ground(E.x, E.z); const left = -q.ux * c + q.uz * d; r.first = abs(left) > .25 ? (left > 0 ? 0 : 1) : q.i & 1; } }
    if (q.act) {
      const t = q.at, T = Folk.span(q.act, q.an), c = cos(q.yaw), d = sin(q.yaw), left = -q.ux * c + q.uz * d, ahead = -q.ux * d - q.uz * c, first = r.first, jump = q.act === 2; r.w = legs = ss(t / .09); y = r.y0 + (r.y1 - r.y0) * ss(q.far > .05 ? Folk.way(q.act, t, q.far, q.an) / q.far : t / T); r.yy = y;
      if (jump) {
        const f = q.an, a = PUSH + f, p = t < PUSH ? t / PUSH : t < a ? 1 + (t - PUSH) / f : t < a + .36 ? 2 + (t - a) / .36 : 3 + (t - a - .36) / (SET - .36), w = ss(t / .10) * (1 - ss((p - 3.1) / .85)), big = .9 + own * .3, up = (4.905 * f * f - .05) / f, dip = -.13; let v;
        if (t < .10) v = dip * ss(t / .10); else if (t < PUSH) { const m = PUSH - .10, u = (t - .10) / m; v = dip * (1 + u * u * (2 * u - 3)) + .055 * u * u * (3 - 2 * u) + up * m * u * u * (u - 1); } else if (t < a) { const u = t - PUSH; v = .055 + up * u - 4.905 * u * u; } else { const u = t - a, fall = up - 9.81 * f, m = .15; v = u < m ? .005 * (1 - ss(u / m)) - (.17 + .02 * own) * ss(u / m) + fall * m * (u / m) * (1 - u / m) ** 2 : -(.17 + .02 * own) * (1 - ss((u - m) / .42)); }
        hy += v; const bow = key(KEYS.bow, p) * big, lean = key(KEYS.lean, p) * big, back = max(0, -ahead); const B = bow + ahead * lean * 1.1 + back * 5 * w, Z = -left * lean; hz -= w * .06 * back * sin(PI * clamp(p / 2.6, 0, 1)); // backwards the hips go first
        more(HIPS, left * 7 * w, Z * .35, B * .42); eul(T0, 0, Z * .35, B * .30); mul(T1, T0, SPINE); mix(SPINE, SPINE, T1, 1); eul(T0, -left * 5 * w, Z * .45, B * .34); mul(CHEST, T0, CHEST); eul(T0, 0, -Z * .4, -B * .30); mul(NECK, T0, NECK); eul(T0, 0, -Z * .5, -B * .42); mul(HEAD, T0, HEAD); const sh = key(KEYS.shrug, p); more(SHO, 0, sh, 0); more(SHO + 4, 0, -sh, 0);
        for (let s = 0; s < 2; s++) { const e = s === first ? 0 : 1, K = KEYS, full = held === undefined || held === s ? 1 : .55, m = e ? .86 + own * .5 : 1.02 - (q.i * 23 % 13) / 13 * .3, u = max(0, p - (e ? .10 : .02) - (q.i * 17 % 9) / 60); arm(s, key(e ? K.f1 : K.f0, u) * m + back * 30 * sin(PI * clamp((u - .5) / 2.4, 0, 1)) * (e ? 1.2 : .8), key(e ? K.o1 : K.o0, u) * m, key(e ? K.e1 : K.e0, u) + own * 22 * (e ? 1 : -.6), w * full, 8); if (full === 1) { eul(T0, 0, 0, -8 * w); mul(HAND + s * 4, T0, HAND + s * 4); } }
      } else { // quick steps: a little bow and the elbows up, as much as it is urgent
        const w = q.alarm * ss(t / .12) * (1 - ss((t - T + .22) / .3)), lean = w * 7 * sin(PI * clamp(t / T, 0, 1)) * cos(PI * clamp(t / T, 0, 1)) * 1.6; hy -= (q.pram ? 0 : .018 + .022 * q.alarm) * sin(PI * clamp(t / T, 0, 1)); const B = 8 * w + ahead * lean, Z = -left * lean; more(HIPS, 0, Z * .4, B * .3); more(SPINE, 0, Z * .3, B * .3); more(CHEST, 0, Z * .3, B * .4); more(NECK, 0, -Z * .4, -B * .4); more(HEAD, 0, -Z * .4, -B * .4); if (w > .01) for (let s = 0; s < 2; s++) { const full = held === undefined || held === s ? .8 : .35, m = 5 * sin(t * 13 + s * PI); arm(s, 16 + own * 8 + m, 15 + (s === first ? 9 : 0), 66 + own * 24 + m, w * full, 14); }
      }
    } else { r.w = max(0, r.w - dt * 6); r.seen = -1; }

    if (!q.pram) { // whoever pushes a pram keeps still from the hip up: the pushchair hangs on those bones
    // a start: shoulders up, head down between them, hands up in front, a blink; q.jolt runs down from 1 and lasts most of a second
    if (q.jolt > 0) { const t = (1 - q.jolt) * .95, e = ss(t / .085) * (1 - ss((t - .20) / .72)) * q.much, a = q.act ? .35 : 1, c = cos(q.yaw), d = sin(q.yaw), dx = q.gx - q.x, dz = q.gz - q.z, l = sqrt(dx * dx + dz * dz) || 1, lt = (-dx * c + dz * d) / l, ah = (-dx * d - dz * c) / l; more(SPINE, 0, lt * 5 * e * a, (4 - ah * 6) * e * a); more(CHEST, 0, lt * 5 * e * a, (6 - ah * 5) * e * a); more(NECK, 0, 0, 9 * e); more(HEAD, 0, lt * 4 * e, -5 * e); more(SHO, 0, 14 * e, 0); more(SHO + 4, 0, -14 * e, 0);
      if (!q.act) for (let s = 0; s < 2; s++) { const k = (held === undefined || held === s ? .62 : .25) * e; if (k > .01) arm(s, 24 + 10 * (s ? own : -own), 14, 88, k, 26); } eul(T0, 0, 0, 34 * ss(t / .05) * (1 - ss((t - .11) / .10))); mul(LIDS, LIDS, T0); }
    if (q.tug > 0 && (held === undefined || held === q.tugs)) arm(q.tugs, 26, 46, 18, ss((.6 - q.tug) / .13) * ss(q.tug / .24) * .85); // reaches for the one beside them
    // a look at something: chest, neck and head share the turn, the head comes to rest a little later than a machine would
    { const on = q.gaze > 0; let to = 0, near = 9; if (on) { const dx = q.gx - q.x, dz = q.gz - q.z; near = sqrt(dx * dx + dz * dz); to = wrap(atan2(-dx, -dz) - q.yaw); if (abs(to) > 2.5 && r.look * to < 0) to = -to; /* right behind: not from one shoulder to the other */ to = clamp(to, -1.4, 1.4); } r.gaze += ((on ? 1 : 0) - r.gaze) * min(1, dt * (on ? 9 : 3.2)); const k = q.act || q.jolt > 0 ? 170 : 62; r.vl += ((to - r.look) * k - r.vl * 2 * sqrt(k) * .86) * min(dt, .034); r.look += r.vl * min(dt, .034);
      if (r.gaze > .004) { const g = r.gaze, a = r.look / R; more(CHEST, a * .16 * g, 0, 0); mul(T1, HIPS, SPINE); mul(T2, T1, CHEST); inv(T0, T2); eul(T1, clamp(a, -78, 78), 2.5 * own, 1 + (near < 12 ? 7 * (1 - near / 12) : 0)); mul(T3, T0, T1); eul(T0, 0, 0, 0); mix(T0, T0, T3, .42); mix(NECK, NECK, T0, g); inv(T0, NECK); mul(T1, T0, T3); mix(HEAD, HEAD, T1, g); if (r.eyes) { eul(T0, clamp((to - r.look) / R, -EYES, EYES) * g + r.ex * (1 - g), 0, r.ey * (1 - g)); r.eyes.setLocalRotation(Q[T0 * 4], Q[T0 * 4 + 1], Q[T0 * 4 + 2], Q[T0 * 4 + 3]); } } } // the eyes are there first
    // what the hands and the head say about it. q.sign: 1 an arm thrown up, 2 both, 3 a shake of the head, 4 a hand on the chest, 5 the phone held up, 6 a tired wave, 7 an arm that points at the car, 8 an arm thrown high, twice, 9 bends over a bonnet and puts something under the wiper
    if (q.sign > 0) { const t = q.since, k = q.sign, full = q.lasts, e = ss(t / (k === 5 ? .55 : .26)) * (1 - ss((t - full + .5) / .5)), s0 = held === undefined ? (q.i >> 1) & 1 : held, beat = sin(t * 9.5) * Math.exp(-t * 1.1);
      if (k === 1) { arm(s0, 66 + 9 * beat, 34 + own * 12, 50 - 24 * ss(t / .3) + 12 * beat, e, -12, 80); more(HAND + s0 * 4, 0, 0, -28 * e); more(CHEST, (s0 ? 5 : -5) * e, 0, -2 * e); more(HEAD, 0, (s0 ? -1 : 1) * 4 * e, -4 * e); more(SHO + s0 * 4, 0, (s0 ? -1 : 1) * 8 * e, 0); }
      else if (k === 2) { for (let s = 0; s < 2; s++) { const f = held === undefined || held === s ? 1 : .5; arm(s, 20 + 6 * beat, 24, 70 - 8 * beat, e * f, -46, 85); more(SHO + s * 4, 0, (s ? -1 : 1) * 11 * e, 0); } more(HEAD, 0, 6 * own * e, -3 * e); }
      else if (k === 3) { const m = sin(t * 7.4) * ss(t / .2) * (1 - ss((t - full + .7) / .7)); more(NECK, m * 5, 0, 0); more(HEAD, m * 13, 0, 5 * e); more(CHEST, m * 1.5, 0, 0); }
      else if (k === 4) { arm(s0, 24, 5, 116, e, 66); more(HAND + s0 * 4, 0, 0, 12 * e); const br = sin(t * 3.4) * e; more(CHEST, 0, 0, -2.5 * br); more(HEAD, 0, 0, 7 * e * ss(t / 1.2)); }
      else if (k === 5) { more(ARM + 4, 0, -7 * e, -34 * e); mul(T1, FORE + 4, T0); eul(T0, 0, 0, -8 * e); mul(FORE + 4, FORE + 4, T0); eul(T3, 0, 0, 4); mix(NECK, NECK, T3, e * .8); eul(T3, 0, 2, 3); mix(HEAD, HEAD, T3, e * .8); }
      else if (k === 7) { const a0 = clamp(r.look / R, -100, 100), s = held !== undefined ? held : a0 > 0 ? 0 : 1, side = clamp(s ? -a0 : a0, -32, 98) * R, low = 5 * R, f = Math.asin(cos(side) * cos(low)) / R, out = atan2(sin(side) * cos(low), sin(low)) / R, jab = 5 * sin(t * 8.5) * Math.exp(-t * 1.5), w = e * (1 - ss(((s ? a0 : -a0) - 18) / 24)); /* never across the own chest: then the arm sinks */ // along the line from the shoulder to the car, a little below it
        arm(s, f + jab, out, 9 + 26 * (1 - w) - jab, w, 0, 0); more(SHO + s * 4, 0, (s ? -1 : 1) * 6 * e, 0); more(CHEST, clamp(a0, -40, 40) * .12 * e, 0, 0); more(HEAD, 0, (s ? 1 : -1) * 3 * e, 0); }
      else if (k === 9) { const far = e * ss(t / .5), set = 6 * sin(min(1, max(0, t - .75) / .5) * PI); more(HIPS, 0, 0, 13 * far); more(SPINE, 0, 0, 9 * far); more(CHEST, (s0 ? 6 : -6) * far, 0, 9 * far); more(NECK, 0, 0, 6 * far); arm(s0, 98 - set, 9, 9 + set, far, 0, 0); more(HAND + s0 * 4, 0, 0, (14 + set) * far); }
      else if (k === 8) { const up = .5 - .5 * cos(min(t, 1.15) * 11), w = s0; arm(w, 136 + 18 * up, -26 + own * 10, 40 - 26 * up, e, 0, 0); /* above the shoulder the way out has the other sign */ more(SHO + w * 4, 0, (w ? -1 : 1) * 13 * e, 0); more(CHEST, 0, (w ? 1 : -1) * 3 * e, -4 * e); more(HEAD, 0, 0, -5 * e); }
      else { arm(s0, 44, 20, 74 + 16 * sin(t * 8) * (1 - ss((t - .9) / .3)), e, 0); more(HAND + s0 * 4, 0, 0, 22 * sin(t * 8 - .7) * e); } }

    }
    if (legs) { for (let i = 0; i < 4; i++) Q[GH * 4 + i] = Q[i]; const c = cos(q.yaw), d = sin(q.yaw), first = r.first, jump = q.act === 2; // a leg that is too short pulls the hip down rather than leave the ground
      for (let s = 0; s < 2; s++) { step(r, q, s, q.at, first, ground); if (F.on > 0) { const B = LEG + s * 4, dx = F.x - q.x, dz = F.z - q.z, x = -dx * c + dz * d, z = -dx * d - dz * c, u = max(0, F.up) * R, A = r.A, bz = r.o[(B + 3) * 3 + 2]; turn(GH, r.o[B * 3], r.o[B * 3 + 1], r.o[B * 3 + 2]); const ax = x - hx - V.x, az = z + (bz - bz * cos(u) + A * sin(u)) - hz - V.z, m = (r.l1 + r.l2) * .9965, h2 = m * m - ax * ax - az * az, top = F.y - y + A * cos(u) + bz * sin(u) + sqrt(max(m * m * .5, h2)) - V.y; if (hy > top) hy += (top - hy) * legs * F.on * (jump && q.at < PUSH ? 1 - ss((q.at - .15) / .12) : 1); } }
      for (let s = 0; s < 2; s++) { step(r, q, s, q.at, first, ground); limb(r, s, legs, hx, hy, hz, q.yaw, q.x, y, q.z); } }
    for (let i = 0; i < M; i++) { const k = i * 4; n[i].setLocalRotation(Q[k], Q[k + 1], Q[k + 2], Q[k + 3]); } if (legs) n[0].setLocalPosition(hx, hy, hz); return y;
  };
}
if (typeof module !== 'undefined') module.exports = Folk;
