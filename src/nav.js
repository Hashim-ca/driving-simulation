// Nav: the big map, choosing where to go, and the guidance on the way there. The ways themselves are worked out in route.js, the list of places is in places.js.
//
//   Nav.keep(d)            while loading: takes hold of the few lists of the city map that are drawn here, before City.release lets the rest go
//   Nav.init(o)            once the car stands. o: { car: () => ({ x, z, yaw, speed }), names, MS, Sim, offices, hold, toast, play }
//                          hold(true) stops the game while the big map is open, play(name) makes a sound, toast(a, b) says something
//   Nav.open(), Nav.close()
//   Nav.tick(dt)           ten times a second on the drive: where on the way the car is, what to say
//   Nav.mini(g, M)         draws the way on the small map and on the screen in the cabin. M: { x0, z0, s, w }: map picture units, line width in metres
//   Nav.guide              null, or what is said now: { turn, far, name, text } (the screen in the cabin shows it too)
//
// The game stands still while the big map is open: nobody can read a map and drive with both thumbs, and the graphics chip has nothing to do for the picture behind it, so the map
// runs smoothly on it. Nothing here costs anything before the map is opened for the first time: the page has no extra elements, and lists and lines are made then, in slices.
//
// Two canvases lie on each other. The lower one (land, water, houses) is drawn a little larger than the screen and only moved and scaled by the compositor while fingers are on it;
// it is drawn afresh when they rest, or when they have gone too far. The upper one (names, places, the way, the car) is drawn for every picture and always sharp.
const Nav = { guide: null };
window.Nav = Nav;
{
  const { abs, atan2, cos, exp, hypot, max, min, sin, round, PI } = Math;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const INK = '#101416',
    PAPER = '#f7f7f3',
    HOT = '#ff5a2a';
  const C = {
    road: '#59656c',
    block: '#283034',
    house: '#343f45',
    edge: '#46535a',
    park: '#2f5a41',
    tree: '#3d7354',
    water: '#143f55',
    deck: '#4a5257',
    rail: '#2b3338',
    free: '#77838a',
    name: '#eef2f3',
    halo: '#1a2125',
    beyond: '#12171a',
  };
  const DOT = [1.7, 0.95, 0]; // from which scale on a kind of report is shown (px a metre): small stuff, dumped things, potholes
  const TONE = {
    Sights: '#f7f7f3',
    Coffee: '#dcb68a',
    Food: '#f2b59a',
    Shops: '#bcc8ea',
    Offices: '#a9b9c2',
    Parks: '#97d3ab',
    Trains: '#95cdea',
    Services: '#c4bfb2',
  };
  // our own small signs, drawn on a field of 24
  const SIGN = {
    Sights: 'M12 4.500l2.300 4.900 5.300.6-3.900 3.600 1 5.200L12 16.200l-4.700 2.600 1-5.200L4.400 10l5.300-.6z',
    Coffee: 'M6 9h10v5a4.500 4.500 0 0 1-4.500 4.500h-1A4.500 4.500 0 0 1 6 14zM16 10.500h1.500a2 2 0 0 1 0 4.200H16M9 4.500v2M13 4.500v2',
    Food: 'M8 4.500v15M5.500 4.500v4a2.500 2.500 0 0 0 5 0v-4M16.500 19.500v-15c-2 1-3 3.500-3 7h3',
    Shops: 'M6 8.500h12l1 11H5zM9 11V7.500a3 3 0 0 1 6 0V11',
    Offices: 'M6.500 19.500v-15h11v15M9.500 8h1.500M13 8h1.500M9.500 11.500h1.500M13 11.500h1.500M10.500 19.500v-4h3v4',
    Parks: 'M12 20v-6M12 4.500c-3 0-5 2.200-5 4.800 0 2.700 2 4.700 5 4.700s5-2 5-4.700c0-2.600-2-4.800-5-4.800z',
    Trains: 'M7.500 5h9v11h-9zM7.500 11h9M10 16l-2 3.500M14 16l2 3.500M10.500 13.500h.01M13.500 13.500h.01',
    Services: 'M12 6v12M6 12h12',
  };
  const ARROW = {
    // what to do next, on a field of 40
    L: 'M29 34V20a5 5 0 0 0-5-5H8M15 7l-8 8 8 8',
    R: 'M11 34V20a5 5 0 0 1 5-5h16M25 7l8 8-8 8',
    S: 'M20 34V7M12 15l8-8 8 8',
    U: 'M28 34V15a8 8 0 0 0-16 0v13M5 21l7 8 7-8',
    end: 'M20 34V20M20 20a7 7 0 1 0-.01 0',
  };
  const KEYS = { goals: 'soma-goals' };
  const shelf = {
    get: () => {
      try {
        return JSON.parse(localStorage.getItem(KEYS.goals)) || [];
      } catch {
        return [];
      }
    },
    set: v => {
      try {
        localStorage.setItem(KEYS.goals, JSON.stringify(v));
      } catch {}
    },
  };
  const WALK = 34; // metres from the lane to the door that are worth a word: more than across the pavement
  const still = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
  const el = (tag, cls, html) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html !== undefined) e.innerHTML = html;
    return e;
  };
  const icon = (d, box = 24, w = 1.8) =>
    `<svg viewBox="0 0 ${box} ${box}" aria-hidden="true" style="stroke-width:${w}"><path d="${d}"/></svg>`;
  // The sun stands at 13:20, so the clocks of the town start there and run on while one drives. Another weather has another hour (weather.js): the clock changes with the sky, while the
  // picture is closed for a blink, and the minutes already driven stay in it. Under one sky it only runs forward
  const HOUR = { morning: 510, golden: 960, night: 1050, wetnight: 1050 }; // minutes since midnight
  const clock = Nav.time = (s = 0) => { const m = Math.floor((typeof Weather !== 'undefined' && HOUR[Weather.name] || 800) + (performance.now() / 1000 + s) / 60), h = Math.floor(m / 60) % 12 || 12; return h + ':' + String(m % 60).padStart(2, '0'); };

  let D = null,
    O = null,
    net = null,
    list = null,
    building = null,
    draw = null,
    going = null,
    was = {};

  Nav.keep = d => {
    D = {
      names: d.names,
      kerb: d.kerb,
      islk: d.islk,
      b: d.b.map(b => b[8]),
      water: d.water,
      grass: d.sf.grass,
      bed: d.sf.bed,
      docks: d.docks,
      plat: d.plat,
      rail: d.rail,
      fwy: d.fwy,
      pool: d.pool,
      green: d.park,
      shops: d.shops,
      arr: d.arr,
      signs: d.signs,
      sgn: d.sgn,
      play: d.play,
    };
  };
  Nav.init = o => {
    O = o;
    const m = document.getElementById('map');
    m.addEventListener('pointerdown', e => e.stopPropagation()); // else the finger would turn the camera
    m.addEventListener('click', () => Nav.open());
    m.addEventListener('keydown', e => {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        e.stopPropagation();
        Nav.open();
      }
    });
  };

  // the network and the list of places: made once, in slices that leave room for a picture in between
  function ready() {
    return (building =
      building ||
      (async () => {
        const run = async g => {
          for (let t = performance.now(); ;) {
            const v = g.next();
            if (v.done) return v.value;
            if (performance.now() - t > 4) {
              await new Promise(r => setTimeout(r));
              t = performance.now();
            }
          }
        };
        net = await run(Route.steps({ Sim: O.Sim, d: D, names: O.names, City: window.City || (typeof City === 'object' && City) }));
        list = await run(Places.steps({ shops: D.shops, offices: O.offices || [], names: O.names, play: D.play }));
        D.shops = D.arr = D.signs = null;
      })());
  }
  const way = p => Route.find(net, O.car(), p.goal || (p.goal = Route.goal(net, p)));

  // ================================================================ on the drive
  let plate = null,
    badge = null;
  function signs() {
    // the two signs of the drive, made when they are first needed
    if (plate) return;
    document.head.append(el('style', '', DRIVE));
    plate = el(
      'div',
      '',
      `<div class="now"><span class="arrow"></span><div><b></b><span class="then" hidden></span><i></i></div></div><div class="row" hidden></div>`,
    );
    plate.id = 'turn';
    plate.setAttribute('role', 'status');
    badge = el(
      'div',
      '',
      `<div role="timer"><b></b><i></i></div><button aria-label="End guidance">${icon('M6 6l12 12M18 6L6 18')}</button>`,
    );
    badge.id = 'eta';
    document.getElementById('left').prepend(plate);
    document.getElementById('ui').append(badge);
    badge.querySelector('button').onclick = () => Nav.end();
  }
  // The buttons under the street sign glide to their new place when the taller sign of the guidance takes its turn, and back
  function change(on) {
    const tools = document.getElementById('tools'),
      y = tools.getBoundingClientRect().top;
    document.body.classList.toggle('guide', on);
    if (still()) return;
    const d = y - tools.getBoundingClientRect().top,
      ease = { duration: 280, easing: 'ease-out' };
    if (abs(d) > 1) tools.animate([{ transform: `translateY(${d}px)` }, { transform: 'none' }], ease);
    for (const e of on ? [plate, badge] : [document.getElementById('street')]) e.animate([{ opacity: 0 }, { opacity: 1 }], ease);
  }
  Nav.go = (place, r = way(place)) => {
    if (!r) return false;
    going = { place, r, told: null, since: 0, done: 0 };
    was = {};
    signs();
    const { name, kind, addr, x, z, nx, nz, street, group, spot } = place;
    shelf.set(
      [{ name, kind, addr, x, z, nx, nz, street, group, spot }, ...shelf.get().filter(p => p.name !== name || p.addr !== addr)].slice(0, 6),
    );
    Nav.tick(0);
    change(true);
    return true;
  };
  Nav.end = () => {
    going = null;
    Nav.guide = null;
    if (document.body.classList.contains('guide')) change(false);
    if (draw) draw.card();
  };
  const set = (k, v, f) => {
    if (was[k] !== v) {
      was[k] = v;
      f(v);
    }
  };

  Nav.tick = dt => {
    if (!going) return;
    const G = going,
      P = O.car();
    if (G.done) {
      if ((G.done -= dt) <= 0) Nav.end();
      return;
    }
    let r = Route.follow(G.r, P, dt);
    if (r.off > 0.7) {
      // left the way: a new one from here
      const n = way(G.place);
      if (n) {
        G.r = r = Route.follow(n, P, 0);
        G.told = null;
      } else r.off = 0;
    }
    if ((r.step.turn === 'end' && r.left < (abs(P.speed) < 0.6 ? 30 : 14)) || r.left < 5) {
      // there
      const s = Route.say(r.steps[r.steps.length - 1], G.place.name),
        at = s.indexOf(G.place.name) === 0 ? s.slice(G.place.name.length).replace(/^ is /, '').trim() : '';
      O.toast(G.place.name, at ? at[0].toUpperCase() + at.slice(1) : 'You are there');
      O.play('there');
      G.done = 5;
      Nav.guide = null;
      change(false);
      return;
    }
    const q = r.step,
      m = max(0, q.at - r.at),
      end = q.turn === 'end',
      far = q.first || (!end && m < 9) ? 'Now' : Route.far(m),
      v = max(4, abs(P.speed));
    if (G.told !== q && !q.first && m < max(38, v * 6.5) && r.off === 0) {
      G.told = q;
      if (!end) O.play('soon');
    } // one soft tone, some six seconds before
    const name = end ? G.place.name : q.turn === 'U' ? 'Turn round' : short(q.name),
      after = r.steps[r.steps.indexOf(q) + 1],
      then = after && after.turn !== 'end' && after.at - q.at < 70 && m < 160 ? after.turn : '';
    Nav.guide = { turn: q.turn, far, name, right: q.right };
    set('arrow', q.turn + (end ? q.right : ''), () => (plate.querySelector('.arrow').innerHTML = icon(ARROW[q.turn], 40, 4.6)));
    set('far', far, t => (plate.querySelector('b').textContent = t));
    set('name', name, t => (plate.querySelector('i').textContent = t));
    set('then', then, () => {
      const e = plate.querySelector('.then');
      e.hidden = !then;
      if (then) e.innerHTML = 'then' + icon(ARROW[then], 40, 5);
    });
    set('label', q === was.step ? was.label : q, () =>
      plate.setAttribute(
        'aria-label',
        end ? Route.say(q, name) : q.turn === 'U' ? 'Turn round when it is safe' : `${Route.say(q)} in ${far}`,
      ),
    );
    set(
      'lanes',
      q.lanes && q.lanes.length > 1 && m < 230
        ? q.lanes.map(l => (l.ok ? '+' : '-') + (l.L ? 'L' : '') + (l.S ? 'S' : '') + (l.R ? 'R' : '')).join()
        : '',
      row,
    );
    set('time', clock(r.secs), t => (badge.querySelector('b').textContent = t));
    set('left', Route.far(r.left), t => (badge.querySelector('i').textContent = t));
  };
  const short = s => s.replace(/ Junior St$/, ' St');
  // the lanes side by side, those that are right for the turn in full ink
  function row(v) {
    const e = plate.querySelector('.row');
    e.hidden = !v;
    if (!v) return;
    e.setAttribute(
      'aria-label',
      'Lane: ' +
        v
          .split(',')
          .map((l, i, a) => (l[0] === '+' ? (i === 0 ? 'left' : i === a.length - 1 ? 'right' : 'middle') : ''))
          .filter(Boolean)
          .join(' or '),
    );
    e.innerHTML = v
      .split(',')
      .map(l => {
        const S = l.includes('S'),
          L = l.includes('L'),
          R = l.includes('R');
        return `<span class="${l[0] === '+' ? 'ok' : ''}">${icon((S || (!L && !R) ? 'M12 21V4M8 8l4-4 4 4' : 'M12 21v-6') + (L ? 'M12 15c0-3-2-4-6-4M9 7.500L5.500 11 9 14.500' : '') + (R ? 'M12 15c0-3 2-4 6-4M15 7.500l3.500 3.500-3.500 3.500' : ''), 24, 2.4)}</span>`;
      })
      .join('');
  }

  // the way on a map picture that is already turned and scaled
  Nav.mini = (g, { x0, z0, s, w }) => {
    if (!going || going.done) return;
    const r = going.r,
      P = r.pts,
      X = p => (p[0] - x0) * s,
      Z = p => (p[1] - z0) * s;
    {
      const [a, b] = at(r);
      g.beginPath();
      g.moveTo((a - x0) * s, (b - z0) * s);
      for (let i = r.i; i >= 0 && r.at - r.s[i] < 90; i--) g.lineTo(X(P[i]), Z(P[i]));
      g.lineCap = g.lineJoin = 'round';
      g.strokeStyle = HOT + '40';
      g.lineWidth = w * s;
      g.stroke();
    } // what lies behind fades
    g.beginPath();
    let len = 0;
    const [a, b] = at(r);
    g.moveTo((a - x0) * s, (b - z0) * s);
    for (let i = r.i + 1; i < P.length && len < 420; i++) {
      g.lineTo(X(P[i]), Z(P[i]));
      len = r.s[i] - r.at;
    }
    g.lineCap = g.lineJoin = 'round';
    g.strokeStyle = INK;
    g.lineWidth = (w + 1.6) * s;
    g.stroke();
    g.strokeStyle = HOT;
    g.lineWidth = w * s;
    g.stroke();
    const e = P[P.length - 1];
    g.beginPath();
    g.arc(X(e), Z(e), w * 1.15 * s, 0, 7);
    g.fillStyle = PAPER;
    g.fill();
    g.lineWidth = w * 0.75 * s;
    g.stroke();
  };
  // On the rim of the small map: where the goal lies while it is outside the picture. And the mark that says the map can be opened. n: size, my: height of the car, k: picture points a metre
  Nav.rim = (g, n, my, k) => {
    const u = n / 354,
      c = n / 2;
    g.lineCap = g.lineJoin = 'round';
    if (going && !going.done) {
      const P = O.car(),
        p = going.place,
        dx = (p.x - P.x) * k,
        dz = (p.z - P.z) * k,
        x = c + dx * cos(P.yaw) - dz * sin(P.yaw),
        y = my + dx * sin(P.yaw) + dz * cos(P.yaw),
        q = hypot(x - c, y - c),
        R = c - 15 * u;
      if (q > R) {
        g.beginPath();
        g.arc(c + ((x - c) / q) * R, c + ((y - c) / q) * R, 10 * u, 0, 7);
        g.fillStyle = PAPER;
        g.fill();
        g.strokeStyle = HOT;
        g.lineWidth = 6 * u;
        g.stroke();
      }
    }
    g.strokeStyle = '#ffffffb0';
    g.lineWidth = 4 * u;
    g.beginPath();
    const x = c,
      y = n - 25 * u,
      a = 5 * u,
      b = 13 * u;
    g.moveTo(x + a, y - a);
    g.lineTo(x + b, y - b);
    g.moveTo(x + b - 8 * u, y - b);
    g.lineTo(x + b, y - b);
    g.lineTo(x + b, y - b + 8 * u);
    g.moveTo(x - a, y + a);
    g.lineTo(x - b, y + b);
    g.moveTo(x - b + 8 * u, y + b);
    g.lineTo(x - b, y + b);
    g.lineTo(x - b, y + b - 8 * u);
    g.stroke();
  };
  Nav.sign = (g, x, y, size, ink) => {
    g.save();
    g.translate(x, y);
    g.scale(size / 40, size / 40);
    g.strokeStyle = ink;
    g.lineWidth = 5;
    g.lineCap = g.lineJoin = 'round';
    g.stroke(new Path2D(ARROW[Nav.guide.turn]));
    g.restore();
  };
  const at = r => {
    const i = r.i,
      l = r.s[i + 1] - r.s[i] || 1,
      t = clamp((r.at - r.s[i]) / l, 0, 1),
      p = r.pts[i],
      q = r.pts[i + 1] || p;
    return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
  };

  // ================================================================ the big map
  Nav.open = () => {
    if (Nav.up || !D || !O) return;
    if (!draw) {
      signs();
      document.head.append(el('style', '', LOOK));
      draw = atlas();
    }
    Nav.up = true;
    draw.show();
    ready().then(() => {
      if (Nav.up) draw.lists();
    });
  };
  Nav.close = then => {
    if (Nav.up) draw.hide(then);
  };

  // Lines and areas of the city, once, in metres
  function shapes() {
    const S = {},
      area = (rings, P = new Path2D()) => {
        for (const r of rings) {
          P.moveTo(r[0] / 100, r[1] / 100);
          for (let i = 2; i < r.length; i += 2) P.lineTo(r[i] / 100, r[i + 1] / 100);
          P.closePath();
        }
        return P;
      };
    const net_ = ([V, I], P = new Path2D()) => {
      for (let i = 0; i < I.length; i += 3)
        for (let k = 0; k < 4; k++) {
          const q = I[i + (k % 3)] * 2;
          k ? P.lineTo(V[q] / 100, V[q + 1] / 100) : P.moveTo(V[q] / 100, V[q + 1] / 100);
        }
      return P;
    }; // triangles
    S.block = area([...D.kerb]);
    S.isle = area(D.islk);
    S.water = net_(D.water);
    S.park = net_(D.bed, net_(D.grass));
    area(D.green, S.park);
    S.dock = net_(D.docks);
    S.house = new Path2D();
    for (const e of D.b) {
      let x = NaN,
        z = NaN;
      for (const q of e) {
        if (q[0] !== x || q[1] !== z) S.house.moveTo(q[0] / 100, q[1] / 100);
        S.house.lineTo(q[2] / 100, q[3] / 100);
        x = q[2];
        z = q[3];
      }
      S.house.closePath();
    }
    S.plat = area(D.plat.map(p => p[0]));
    S.pool = area(D.pool);
    const line = (l, from) => {
      const P = new Path2D();
      for (let i = from; i + 1 < l.length; i += 2) i === from ? P.moveTo(l[i] / 100, l[i + 1] / 100) : P.lineTo(l[i] / 100, l[i + 1] / 100);
      return P;
    };
    S.rail = new Path2D();
    for (const l of D.rail) S.rail.addPath(line(l, 1));
    S.free = D.fwy.map(l => [l[1] / 100, line(l, 3)]);
    S.streets = streets();
    D.kerb = D.islk = D.water = D.grass = D.bed = D.docks = D.b = D.plat = D.pool = D.green = D.rail = D.fwy = null; // the lines are all that is needed from here on
    return S;
  }
  // Each street as few long lines, for its name: pieces of one name that meet end to end are joined; of two lines side by side (the lanes of King) one is enough
  function streets() {
    const o = [];
    for (const [name, L] of D.names) {
      let P = L.map(l => {
        const p = [];
        for (let i = 0; i < l.length; i += 2) p.push([l[i] / 100, l[i + 1] / 100]);
        return p;
      });
      for (let again = true; again;) {
        again = false;
        for (let i = 0; i < P.length && !again; i++)
          for (let k = 0; k < P.length; k++) {
            if (i === k) continue;
            const a = P[i],
              b = P[k],
              e = a[a.length - 1];
            for (const q of [b, b.slice().reverse()])
              if (hypot(e[0] - q[0][0], e[1] - q[0][1]) < 1.5 && straight(a, q)) {
                P[i] = a.concat(q.slice(1));
                P.splice(k, 1);
                again = true;
                break;
              }
            if (again) break;
          }
      }
      const len = p => p.reduce((s, q, i) => (i ? s + hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) : 0), 0);
      P = P.map(p => ({ p, len: len(p) })).sort((a, b) => b.len - a.len);
      const kept = [];
      for (const q of P) {
        const m = along(q.p, q.len / 2);
        if (q.len > 24 && !kept.some(k => near(k.p, m[0], m[1]) < 34)) kept.push(q);
      }
      for (const q of kept) {
        o.push({ name: short(name), p: q.p, len: q.len, main: /^(\d|King|The Emb|Bryant|Brannan|Townsend)/.test(name) });
      }
    }
    return o.sort((a, b) => b.main - a.main || b.len - a.len);
  }
  const straight = (a, b) => {
    const n = a.length,
      u = atan2(a[n - 1][1] - a[n - 2][1], a[n - 1][0] - a[n - 2][0]),
      v = atan2(b[1][1] - b[0][1], b[1][0] - b[0][0]);
    return cos(u - v) > 0.5;
  };
  const near = (p, x, z) => {
    let m = 1e9;
    for (let i = 0; i + 1 < p.length; i++) {
      const a = p[i],
        b = p[i + 1],
        ex = b[0] - a[0],
        ez = b[1] - a[1],
        t = clamp(((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez || 1), 0, 1);
      m = min(m, hypot(x - a[0] - ex * t, z - a[1] - ez * t));
    }
    return m;
  };
  function along(p, d) {
    let i = 0;
    for (; i + 2 < p.length; i++) {
      const l = hypot(p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]);
      if (d <= l) break;
      d -= l;
    }
    const a = p[i],
      b = p[i + 1],
      l = hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [a[0] + ((b[0] - a[0]) * d) / l, a[1] + ((b[1] - a[1]) * d) / l, atan2(b[1] - a[1], b[0] - a[0])];
  }

  function atlas() {
    const box = el(
      'section',
      '',
      `<canvas class="land"></canvas><canvas class="top" tabindex="0" role="application" aria-label="Map. Drag to move, pinch to zoom, tap a place or hold a spot to go there"></canvas>
<div class="side"><div class="bar"><label class="find">${icon('M10.500 4.500a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM15 15l4.500 4.500')}<input type="text" inputmode="search" enterkeyhint="search" autocomplete="off" autocorrect="off" spellcheck="false" placeholder="Where to?" aria-label="Search for a place"><button class="wipe" aria-label="Clear" hidden>${icon('M7 7l10 10M17 7L7 17')}</button></label><button class="shut" aria-label="Close the map">${icon('M6 6l12 12M18 6L6 18')}</button></div>
<div class="kinds" role="group" aria-label="Kinds of places"></div><div class="hits" role="listbox" aria-label="Places" hidden></div></div>
<button class="here" aria-label="Back to the car">${icon('M12 4l6 15-6-3.500L6 19z')}</button><div class="card" hidden></div><small class="thanks"><span class="north" role="img" aria-label="The arrow points north">N${icon('M12 21V4M6.500 9.500L12 4l5.500 5.500', 24, 2.6)}</span>© OpenStreetMap contributors</small>`,
    );
    box.id = 'atlas';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-label', 'Map');
    box.hidden = true;
    const veil = el('div');
    veil.id = 'veil';
    veil.hidden = true;
    document.body.append(veil, box);
    const $ = s => box.querySelector(s),
      land = $('.land'),
      top = $('.top'),
      find = $('input'),
      hits = $('.hits'),
      kinds = $('.kinds'),
      card = $('.card'),
      here = $('.here'),
      wipe = $('.wipe');
    const S = shapes(),
      sign = Object.fromEntries(Object.entries(SIGN).map(([k, d]) => [k, new Path2D(d)])),
      L = land.getContext('2d', { alpha: false }),
      T = top.getContext('2d');

    // ---------- what is seen: the point x, z of the map lies at the spot ax, ay of the picture, k pixels a metre, turned by r
    // These blocks are twice as wide as they are high. On an upright screen the map lies on its side (B), the bay at the top, so that all of it fits and fills the screen
    const V = { x: 0, z: 0, ax: 0, ay: 0, k: 1.2, r: 0 },
      play = D.play,
      MARGIN = 0.16;
    let W = 0,
      H = 0,
      B = 0,
      dpr = 1,
      K0 = 0.4,
      K1 = 14,
      drawn = null,
      dirty = true,
      frame = 0,
      last = 0,
      moved = 0,
      moving = false,
      chosen = null,
      group = '',
      shownWay = null,
      fly = null,
      labels = null,
      grow = null;
    const sx = (x, z) => V.ax + ((x - V.x) * cos(V.r) - (z - V.z) * sin(V.r)) * V.k,
      sy = (x, z) => V.ay + ((x - V.x) * sin(V.r) + (z - V.z) * cos(V.r)) * V.k;
    const under = (px, py) => {
      const a = (px - V.ax) / V.k,
        b = (py - V.ay) / V.k;
      return [V.x + a * cos(V.r) + b * sin(V.r), V.z - a * sin(V.r) + b * cos(V.r)];
    };
    const shift = (dx, dy) => {
      V.x -= (dx * cos(V.r) + dy * sin(V.r)) / V.k;
      V.z -= (dy * cos(V.r) - dx * sin(V.r)) / V.k;
    }; // by so many pixels
    const wake = () => {
      dirty = true;
      if (!frame && Nav.up) frame = requestAnimationFrame(paint);
    };
    const touch = () => {
      moved = performance.now();
      moving = true;
      wake();
    };

    function fit() {
      // the size of the picture
      const r = box.getBoundingClientRect();
      W = round(r.width);
      H = round(r.height);
      dpr = min(3, devicePixelRatio || 1);
      const tall = H > W,
        long = play[1] - play[0] + 60,
        wide_ = play[3] - play[2] + 60;
      B = tall ? -PI / 2 : 0; // the streets here run aslant to the compass: north lies between the bay and Market Street
      $('.north svg').style.transform = `rotate(${tall ? -45 : 45}deg)`;

      K0 = min((tall ? H : W) / long, (tall ? W : H) / wide_); // the whole map
      top.width = W * dpr;
      top.height = H * dpr;
      land.width = round(W * (1 + 2 * MARGIN) * dpr);
      land.height = round(H * (1 + 2 * MARGIN) * dpr);
      land.style.width = W * (1 + 2 * MARGIN) + 'px';
      land.style.height = H * (1 + 2 * MARGIN) + 'px';
      V.ax = W / 2;
      V.ay = H / 2;
      drawn = null;
      labels = null;
      room = lids = null;
    }
    // Room that bars and cards leave free, so that a place is never shown underneath them
    const free = () => {
      const a = [0, 0, W, H],
        b = box.getBoundingClientRect();
      for (const e of [$('.side'), card]) {
        if (e.hidden || !e.offsetHeight) continue;
        const r = e.getBoundingClientRect();
        if (r.width > W * 0.7) {
          if (r.top - b.top < H / 2) a[1] = max(a[1], min(r.bottom - b.top, H * 0.4));
          else a[3] = min(a[3], r.top - b.top);
        } else a[0] = max(a[0], r.right - b.left);
      }
      return a;
    };

    // The edge of the map may come as far as SLACK pixels into the free part of the screen, no further
    const SLACK = 110;
    let room = null,
      lids = null;
    const shut = () => {
      // the bars and cards that lie on the map
      if (lids && room) return lids;
      const o = box.getBoundingClientRect();
      lids = [];
      for (const e of [$('.find'), $('.shut'), ...kinds.children, hits, card, here, $('.thanks')]) {
        if (e.hidden || !e.offsetHeight) continue;
        const q = e.getBoundingClientRect();
        lids.push([q.left - o.left, q.top - o.top, q.right - o.left, q.bottom - o.top]);
      }
      room = room || free();
      return lids;
    };
    function clampView() {
      V.k = clamp(V.k, K0 * 0.5, K1);
      if (V.r !== B || fly || grow) return;
      const [a, b, c, d] = (room = room || free()),
        [x, z] = under(W / 2, H / 2),
        u = tx(x, z),
        v = tz(x, z),
        P = [
          [play[0], play[2]],
          [play[1], play[3]],
        ],
        U = P.map(p => tx(...p)),
        Z = P.map(p => tz(...p));
      const keep = (o, lo, hi, from, to_, mid) => {
        const p = lo + (mid - from - SLACK) / V.k,
          q = hi - (to_ - SLACK - mid) / V.k;
        return clamp(o, min(p, q), max(p, q));
      };
      const nu = keep(u, min(...U), max(...U), a, c, W / 2),
        nv = keep(v, min(...Z), max(...Z), b, d, H / 2),
        du = nu - u,
        dv = nv - v;
      V.x += du * cos(B) + dv * sin(B);
      V.z += dv * cos(B) - du * sin(B);
    }

    // ---------- the lower picture
    function drawLand(v = V) {
      const g = L,
        w = land.width,
        h = land.height,
        k = v.k * dpr,
        ox = (v.ax + W * MARGIN) * dpr,
        oy = (v.ay + H * MARGIN) * dpr,
        px = 1 / v.k;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.fillStyle = C.road;
      g.fillRect(0, 0, w, h);
      {
        const c = cos(v.r) * k,
          n = sin(v.r) * k;
        g.setTransform(c, n, -n, c, ox - v.x * c + v.z * n, oy - v.x * n - v.z * c);
      }
      const fill = (p, c, rule = 'nonzero') => {
        g.fillStyle = c;
        g.fill(p, rule);
      };
      const mesh = (p, c) => {
        fill(p, c);
        g.strokeStyle = c;
        g.lineWidth = 0.7 * px;
        g.stroke(p);
      }; // the stroke closes the hair between two triangles
      fill(S.block, C.block);
      fill(S.isle, C.block);
      mesh(S.water, C.water);
      mesh(S.dock, C.deck);
      mesh(S.park, C.park);
      fill(S.plat, C.deck);
      g.lineJoin = 'round';
      g.strokeStyle = C.rail;
      if (v.k > 1.4) {
        g.lineWidth = max(0.16, px * 0.8);
        g.stroke(S.rail);
      }
      fill(S.house, C.house, 'evenodd');
      if (v.k > 1.1) {
        g.lineWidth = px * 0.8;
        g.strokeStyle = C.edge;
        g.stroke(S.house);
      }
      fill(S.pool, C.water);
      g.lineCap = 'butt';
      for (const [m, p] of S.free) {
        g.globalAlpha = 0.34;
        g.strokeStyle = C.free;
        g.lineWidth = m;
        g.stroke(p);
        g.globalAlpha = 1;
      }
      // past the edge the game's world ends: the city sinks into the dark within a hundred metres
      const F = 6000,
        E = 96,
        [x0, x1, z0, z1] = play,
        P = new Path2D();
      P.rect(-F, -F, 2 * F, 2 * F);
      P.rect(x0 - E + 0.5, z0 - E + 0.5, x1 - x0 + 2 * E - 1, z1 - z0 + 2 * E - 1);
      for (const [ax, az, bx, bz, nx, nz] of [
        [x0, z0, x1, z0, 0, -1],
        [x1, z0, x1, z1, 1, 0],
        [x1, z1, x0, z1, 0, 1],
        [x0, z1, x0, z0, -1, 0],
      ]) {
        // one side after the other: a board that grows dark outwards, cut slantwise at the corners
        const q = g.createLinearGradient(ax, az, ax + nx * E, az + nz * E),
          dx = Math.sign(bx - ax) * E,
          dz = Math.sign(bz - az) * E;
        for (let i = 0; i <= 8; i++) {
          const t = i / 8;
          q.addColorStop(
            t,
            C.beyond +
              round(255 * (1 - (1 - t) ** 2.2))
                .toString(16)
                .padStart(2, '0'),
          );
        }
        g.beginPath();
        g.moveTo(ax, az);
        g.lineTo(bx, bz);
        g.lineTo(bx + nx * E + dx, bz + nz * E + dz);
        g.lineTo(ax + nx * E - dx, az + nz * E - dz);
        g.closePath();
        g.fillStyle = q;
        g.fill();
      }
      fill(P, C.beyond, 'evenodd');
      drawn = { ...v };
      land.style.transformOrigin = '0 0';
    }
    function placeLand() {
      // the picture as it was drawn, moved to where it belongs now. Says whether it still covers the screen and is sharp enough
      const f = V.k / drawn.k,
        a = (-W * MARGIN - drawn.ax) / drawn.k,
        b = (-H * MARGIN - drawn.ay) / drawn.k,
        c = cos(drawn.r),
        n = sin(drawn.r),
        qx = drawn.x + a * c + b * n,
        qz = drawn.z - a * n + b * c;
      const l = sx(qx, qz),
        t = sy(qx, qz),
        turn = V.r - drawn.r;
      land.style.transform = `translate(${l}px,${t}px) rotate(${turn}rad) scale(${f})`;
      return (
        abs(turn) > 1e-6 ||
        (l <= 0 && t <= 0 && l + W * (1 + 2 * MARGIN) * f >= W && t + H * (1 + 2 * MARGIN) * f >= H && f < 1.7 && f > 0.72)
      );
    }

    // ---------- names and places: laid out for the whole map at once whenever the scale has changed, so that nothing jumps while one moves about
    const FONT = (w, s) => `${w} ${s}px Barlow,system-ui,sans-serif`,
      wide = new Map(),
      width = (t, w, s) => {
        const key = w + '|' + s + '|' + t;
        let v = wide.get(key);
        if (v === undefined) {
          T.font = FONT(w, s);
          wide.set(key, (v = T.measureText(t).width));
        }
        return v;
      };
    const tx = (x, z) => x * cos(B) - z * sin(B),
      tz = (x, z) => x * sin(B) + z * cos(B); // the map as it lies on the screen
    function layout() {
      const k = V.k,
        taken = [],
        boxes = new Map(),
        cell = 80,
        o = { k, streets: [], pins: [], arrows: [], group, chosen, n: list ? list.length : 0, way: shownWay };
      const line = new Map(); // the way itself: names keep off it
      const hit = b => {
        for (let i = Math.floor(b[0] / cell); i <= b[2] / cell; i++)
          for (let j = Math.floor(b[1] / cell); j <= b[3] / cell; j++)
            for (const q of boxes.get(i + ',' + j) || []) if (q[0] < b[2] && q[2] > b[0] && q[1] < b[3] && q[3] > b[1]) return true;
        return false;
      };
      const take = b => {
        taken.push(b);
        for (let i = Math.floor(b[0] / cell); i <= b[2] / cell; i++)
          for (let j = Math.floor(b[1] / cell); j <= b[3] / cell; j++) {
            const c = i + ',' + j;
            boxes.has(c) ? boxes.get(c).push(b) : boxes.set(c, [b]);
          }
      };
      const right = max(tx(play[0], play[2]), tx(play[1], play[3])) * k - 110;
      const leftmost = min(tx(play[0], play[2]), tx(play[1], play[3])) * k;
      const pin = (p, size, text) => {
        // a place with its name to the right, left, below or above of it; the name is left out where there is no room
        const x = tx(p.x, p.z) * k,
          z = tz(p.x, p.z) * k,
          r = size / 2,
          b = [x - r, z - r, x + r, z + r];
        if (hit(b) || onWay(b)) return false;
        let at = '';
        if (text) {
          const w = width(text, 600, 13) + 4,
            S_ = [
              ['r', [x + r + 3, z - 8, x + r + 3 + w, z + 8]],
              ['l', [x - r - 3 - w, z - 8, x - r - 3, z + 8]],
              ['d', [x - w / 2, z + r + 1, x + w / 2, z + r + 17]],
              ['u', [x - w / 2, z - r - 17, x + w / 2, z - r - 1]],
            ];
          if (x > right) [S_[0], S_[1]] = [S_[1], S_[0]]; // names at the edge of the map run inwards, and none runs far out of it
          for (const [s, q] of S_)
            if (q[2] < right + 165 && q[0] > leftmost - 55 && !hit(q) && !onWay(q)) {
              at = s;
              take(q);
              break;
            }
        }
        take(b);
        o.pins.push({ p, size, text: at ? text : '', at });
        return true;
      };
      const onWay = b => {
        for (let i = Math.floor(b[0] / cell); i <= b[2] / cell; i++)
          for (let j = Math.floor(b[1] / cell); j <= b[3] / cell; j++)
            for (const [x, y] of line.get(i + ',' + j) || []) if (x > b[0] - 5 && x < b[2] + 5 && y > b[1] - 5 && y < b[3] + 5) return true;
        return false;
      };
      const way_ = shownWay || (going && !going.done && going.r),
        aim = chosen || (going && !going.done && going.place),
        car = O.car();
      if (way_)
        for (let s = 0, i = 0; s < way_.len; s += 7 / k) {
          while (i + 2 < way_.pts.length && way_.s[i + 1] < s) i++;
          const p = way_.pts[i],
            q = way_.pts[i + 1],
            t = min(1, (s - way_.s[i]) / (way_.s[i + 1] - way_.s[i] || 1)),
            x = p[0] + (q[0] - p[0]) * t,
            z = p[1] + (q[1] - p[1]) * t,
            X = tx(x, z) * k,
            Y = tz(x, z) * k,
            c = Math.floor(X / cell) + ',' + Math.floor(Y / cell);
          line.has(c) ? line.get(c).push([X, Y]) : line.set(c, [[X, Y]]);
        }
      {
        const X = tx(car.x, car.z) * k,
          Y = tz(car.x, car.z) * k;
        take([X - 17, Y - 17, X + 17, Y + 17]);
      }
      if (aim) {
        const X = tx(aim.x, aim.z) * k,
          Y = tz(aim.x, aim.z) * k,
          w = width(aim.name, 600, 15) / 2 + 5;
        take([X - 13, Y - 13, X + 13, Y + 13]);
        take([X - w, Y - 34, X + w, Y - 13]);
      }
      const shown = list ? list.filter(p => p !== chosen && (!p.house || p.house[0] === p.name) && !(aim && p.key === aim.key)) : [],
        label = p => (p.house && p.house.length > 1 ? `${p.name} +${p.house.length - 1}` : p.name);
      for (const p of shown) if (p.big === 3 && (!group || p.group === group)) pin(p, 22, p.name);
      // names of streets, in the middle of blocks: halves, quarters, eighths of each street as long as there is room between them
      for (const s of S.streets) {
        const size = s.main ? 14 : 12.5,
          w = width(s.name, 600, size),
          L_ = s.len * k;
        if (L_ < w * 1.15 || (!s.main && k < 1.15)) continue;
        const gap = max(w + 150, 280),
          spots = [];
        for (let n = 1; n <= 16 && L_ / n > gap * 0.72; n *= 2) for (let i = 0; i < n; i++) spots.push((i + 0.5) / n);
        const put = [];
        for (const f of spots) {
          const d = f * s.len;
          if (put.some(e => abs(e - d) * k < gap)) continue;
          const m = along(s.p, d),
            a = m[2] + B,
            c = abs(cos(a)),
            hx = (w / 2 + 4) * c + 9 * (1 - c),
            hz = (w / 2 + 4) * (1 - c) + 9 * c,
            mx = tx(m[0], m[1]) * k,
            mz = tz(m[0], m[1]) * k;
          if (m[0] < play[0] || m[0] > play[1] || m[1] < play[2] || m[1] > play[3]) continue;
          for (const off of [0, size + 3, -size - 3]) {
            // on the street, or beside the way that runs along it
            const name = curved(s, d, w, size, off),
              n = name.a,
              X = mx - sin(n + B) * off,
              Y = mz + cos(n + B) * off,
              b = [X - hx, Y - hz, X + hx, Y + hz];
            if (hit(b) || onWay(b)) continue;
            put.push(d);
            take(b);
            o.streets.push(name);
            break;
          }
        }
      }
      if (net && k > 1.5)
        for (const [x, z, yaw] of oneway(k)) {
          const u = tx(x, z) * k,
            v = tz(x, z) * k,
            b = [u - 8, v - 8, u + 8, v + 8];
          if (!hit(b)) {
            take(b);
            o.arrows.push([x, z, yaw]);
          }
        }
      const least = group ? 0 : k > 4.2 ? 0 : k > 2.1 ? 1 : k > 1.05 ? 2 : 3,
        rest = shown
          .filter(p => (p.big !== 3 || (group && p.group !== group)) && (group ? p.group === group : p.big >= least))
          .sort((a, b) => b.big - a.big || (a.group === 'Offices') - (b.group === 'Offices'));
      for (const p of rest) pin(p, p.big > 1 || group || k > 6 ? 20 : 11, label(p));
      return o;
    }
    function curved(s, d, w, size, off = 0) {
      // a name along its street, to be read from the left or upwards: in one piece where that is straight, letter by letter where it bends
      const half = w / 2 / V.k,
        m = along(s.p, d),
        t = m[2] + B,
        back = cos(t) < -0.05 || (cos(t) < 0.05 && sin(t) > 0) ? -1 : 1,
        spot_ = u => along(s.p, clamp(d + u * back, 0, s.len));
      const a = spot_(-half),
        b = spot_(half),
        o = { name: s.name, size, w, off, x: m[0], z: m[1], a: atan2(b[1] - a[1], b[0] - a[0]) };
      if (abs(sin(a[2] - b[2])) < 0.06) return o;
      o.letters = [];
      let u = -half;
      for (const c of s.name) {
        const l = width(c, 600, size) / V.k,
          q = spot_(u + l / 2);
        o.letters.push([c, q[0], q[1], q[2] + (back < 0 ? PI : 0)]);
        u += l;
      }
      return o;
    }
    let single = null;
    const oneway = k => {
      // spots for the arrows on streets that run one way
      if (!single) {
        single = [];
        for (const w of net.ways) {
          if (w.bus) continue;
          w.path.at(w.len / 2, tmp);
          if (w.sides.filter(o => o.right).length !== w.sides.filter(o => !o.right).length && w.sides.length > 1) continue;
          if (w.sides.length === 1 && w.sides[0].right) continue;
          const [x, z, yaw] = tmp;
          if (
            net.ways.some(
              o =>
                o !== w &&
                o.st === w.st &&
                (() => {
                  const [q, u] = o.path.near(x, z);
                  return q < 16 && cos(o.path.at(u, tmp2)[2] - yaw) < -0.5;
                })(),
            )
          )
            continue;
          single.push(w);
        }
      }
      const gap = max(34, 150 / k),
        o = [];
      for (const w of single) {
        const n = max(1, round(w.len / gap));
        for (let i = 0; i < n; i++) {
          w.path.at(((i + 0.5 + (n === 1 ? 0.22 : 0)) / n) * w.len, tmp);
          o.push(tmp.slice());
        }
      }
      return o;
    };
    const tmp = [0, 0, 0],
      tmp2 = [0, 0, 0];

    // ---------- the upper picture
    function drawTop(fade = 1) {
      const g = T;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, W, H);
      g.lineJoin = g.lineCap = 'round';
      const seen = (x, y, m = 90) => x > -m && x < W + m && y > -m && y < H + m,
        car = O.car();
      if (
        !labels ||
        abs(Math.log(V.k / labels.k)) > 0.16 ||
        (!moving && !fly && labels.k !== V.k) ||
        labels.group !== group ||
        labels.chosen !== chosen ||
        labels.way !== shownWay ||
        labels.n !== (list ? list.length : 0)
      )
        if (!grow) labels = layout();
      const r = shownWay || (going && !going.done && going.r);
      if (r) {
        const w = clamp(3.2 * V.k, 4.5, 8),
          stroke = (from, a) => {
            g.beginPath();
            from.forEach((p, i) => (i ? g.lineTo(sx(...p), sy(...p)) : g.moveTo(sx(...p), sy(...p))));
            g.globalAlpha = a;
            g.strokeStyle = INK;
            g.lineWidth = w + 2;
            g.stroke();
            g.strokeStyle = HOT;
            g.lineWidth = w;
            g.stroke();
            g.globalAlpha = 1;
          };
        if (r === shownWay) stroke(r.pts, 1);
        else {
          const h = at(r);
          if (r.i > 0) stroke([...r.pts.slice(0, r.i + 1), h], 0.28);
          stroke([h, ...r.pts.slice(r.i + 1)], 1);
        }
        const e = r.pts[r.pts.length - 1],
          p = chosen || (going && going.place);
        if (p) {
          g.setLineDash([1, 7]);
          g.strokeStyle = PAPER;
          g.lineWidth = 3;
          g.beginPath();
          g.moveTo(sx(...e), sy(...e));
          g.lineTo(sx(p.x, p.z), sy(p.x, p.z));
          if (hypot(e[0] - p.x, e[1] - p.z) * V.k > 14) g.stroke();
          g.setLineDash([]);
        }
      }
      const F = shut(),
        clear = (x, y, hw, hh) => {
          let m = 1;
          for (const q of F) {
            const dx = max(q[0] - x - hw, x - hw - q[2]),
              dy = max(q[1] - y - hh, y - hh - q[3]);
            m = min(m, max(dx, dy) / 14);
          }
          return clamp(m, 0, 1) * fade;
        }; // names fade before they get under a bar or a card
      g.globalAlpha = fade;
      if (labels && fade > 0) {
        for (const [x, z, yaw] of labels.arrows) {
          const X = sx(x, z),
            Y = sy(x, z);
          if (!seen(X, Y, 10)) continue;
          const f = clear(X, Y, 7, 7);
          if (!f) continue;
          g.save();
          g.translate(X, Y);
          g.rotate(V.r - yaw);
          g.strokeStyle = '#d5dde1';
          g.globalAlpha = f * 0.8;
          g.lineWidth = 1.7;
          g.beginPath();
          g.moveTo(0, 6);
          g.lineTo(0, -6);
          g.moveTo(-3.5, -2.5);
          g.lineTo(0, -6);
          g.lineTo(3.5, -2.5);
          g.stroke();
          g.restore();
        }
        g.textAlign = 'center';
        g.textBaseline = 'alphabetic';
        for (const s of labels.streets) {
          const X = sx(s.x, s.z),
            Y = sy(s.x, s.z);
          if (!seen(X, Y, 120)) continue;
          {
            const c = abs(cos(s.a + V.r)),
              l = s.w / 2;
            g.globalAlpha = clear(X, Y, l * c + 8 * (1 - c), l * (1 - c) + 8 * c);
          }
          if (!g.globalAlpha) continue;
          g.font = FONT(600, s.size);
          g.strokeStyle = C.halo;
          g.fillStyle = C.name;
          g.lineWidth = 3.4;
          const dy = s.size * 0.34 + s.off;
          if (!s.letters) {
            g.save();
            g.translate(X, Y);
            g.rotate(s.a + V.r);
            g.strokeText(s.name, 0, dy);
            g.fillText(s.name, 0, dy);
            g.restore();
            continue;
          }
          for (const pass of [0, 1])
            for (const [c, x, z, a] of s.letters) {
              g.save();
              g.translate(sx(x, z), sy(x, z));
              g.rotate(a + V.r);
              pass ? g.fillText(c, 0, dy) : g.strokeText(c, 0, dy);
              g.restore();
            }
        }
        // what was reported to the city (reports.js): potholes at any scale, dumped things and the small stuff as one comes closer
        for (const q of O.reports || []) {
          if (V.k < DOT[q.first]) continue;
          const X = sx(q.x, q.z),
            Y = sy(q.x, q.z);
          if (!seen(X, Y, 6)) continue;
          g.globalAlpha = q.first ? 1 : 0.75;
          g.beginPath();
          g.arc(X, Y, q.first === 2 ? 4.2 : q.first ? 3.4 : 2.4, 0, 7);
          g.fillStyle = q.first === 2 ? '#ffd23f' : q.first ? '#d9a27a' : '#a79a8c';
          g.fill();
          g.strokeStyle = INK;
          g.lineWidth = 1.4;
          g.stroke();
        }
        g.globalAlpha = 1;
        for (const q of labels.pins) {
          if (q.p === chosen) continue;
          const X = sx(q.p.x, q.p.z),
            Y = sy(q.p.x, q.p.z);
          if (!seen(X, Y, 200)) continue;
          const c = TONE[q.p.group] || PAPER,
            R = q.size / 2,
            w_ = q.text ? width(q.text, 600, 13) + 5 : 0;
          g.globalAlpha = clear(
            X + (q.at === 'r' ? w_ / 2 : q.at === 'l' ? -w_ / 2 : 0),
            Y + (q.at === 'd' ? 8 : q.at === 'u' ? -8 : 0),
            q.at === 'd' || q.at === 'u' ? w_ / 2 : R + w_ / 2,
            q.at === 'd' || q.at === 'u' ? R + 8 : R,
          );
          if (!g.globalAlpha) continue;
          g.beginPath();
          g.arc(X, Y, R, 0, 7);
          g.fillStyle = q.size > 12 ? '#1d2529' : c;
          g.fill();
          g.strokeStyle = q.size > 12 ? c : INK;
          g.lineWidth = q.size > 12 ? 1.3 : 2;
          g.stroke();
          if (q.size > 12 && sign[q.p.group]) {
            const f = (q.size / 24) * 0.74;
            g.save();
            g.translate(X - 12 * f, Y - 12 * f);
            g.scale(f, f);
            g.strokeStyle = c;
            g.lineWidth = (1.9 / f) * 0.8;
            g.stroke(sign[q.p.group]);
            g.restore();
          }
          if (q.text) {
            g.font = FONT(600, 13);
            const w =
              q.at === 'r'
                ? [X + R + 5, Y + 4.5, 'left']
                : q.at === 'l'
                  ? [X - R - 5, Y + 4.5, 'right']
                  : q.at === 'd'
                    ? [X, Y + R + 13, 'center']
                    : [X, Y - R - 5, 'center'];
            g.textAlign = w[2];
            g.strokeStyle = C.halo;
            g.lineWidth = 3.4;
            g.strokeText(q.text, w[0], w[1]);
            g.fillStyle = c;
            g.fillText(q.text, w[0], w[1]);
            g.textAlign = 'center';
          }
        }
      }
      g.globalAlpha = 1;
      const goal = chosen || (going && !going.done && going.place);
      if (goal) {
        const X = sx(goal.x, goal.z),
          Y = sy(goal.x, goal.z);
        g.beginPath();
        g.arc(X, Y, 11, 0, 7);
        g.fillStyle = HOT;
        g.fill();
        g.strokeStyle = INK;
        g.lineWidth = 2.5;
        g.stroke();
        g.beginPath();
        g.arc(X, Y, 4.2, 0, 7);
        g.fillStyle = PAPER;
        g.fill();
        const t = goal.name,
          w = width(t, 600, 15) / 2 + 10,
          tx_ = X > -w && X < W + w ? clamp(X, w + (room ? room[0] : 0), max(w, W - w)) : X;
        g.font = FONT(600, 15);
        g.textAlign = 'center';
        g.strokeStyle = C.halo;
        g.lineWidth = 4.5;
        g.strokeText(t, tx_, Y - 18);
        g.fillStyle = PAPER;
        g.fillText(t, tx_, Y - 18);
      }
      {
        const X = sx(car.x, car.z),
          Y = sy(car.x, car.z),
          u = 1.15;
        g.save();
        g.translate(X, Y);
        g.beginPath();
        g.arc(0, 0, 19, 0, 7);
        g.fillStyle = '#f7f7f32e';
        g.fill();
        g.rotate(-car.yaw + V.r);
        g.beginPath();
        g.moveTo(0, -10 * u);
        g.lineTo(7.2 * u, 8 * u);
        g.lineTo(0, 4 * u);
        g.lineTo(-7.2 * u, 8 * u);
        g.closePath();
        g.strokeStyle = INK;
        g.lineWidth = 4;
        g.stroke();
        g.fillStyle = '#fff';
        g.fill();
        g.restore();
      }
    }

    const BIG = Places.known;
    // ---------- one picture
    let glide = null;
    function paint(t) {
      frame = 0;
      if (!Nav.up) return;
      const dt = min(0.05, (t - last) / 1000 || 0.016);
      last = t;
      if (grow) {
        const u = clamp((t - grow.t0) / grow.ms, 0, 1),
          e = grow.out ? 1 - u : u,
          q = 1 - (1 - e) ** 3;
        V.k = exp(Math.log(grow.k0) + Math.log(grow.k1 / grow.k0) * q);
        V.r = B + grow.r0 * (1 - q);
        V.x = grow.x;
        V.z = grow.z;
        V.ax = grow.a0 + (grow.a1 - grow.a0) * q;
        V.ay = grow.b0 + (grow.b1 - grow.b0) * q;
        const c = grow;
        box.style.clipPath = `circle(${c.R0 + (c.R1 - c.R0) * e * e * (3 - 2 * e)}px at ${c.cx}px ${c.cy}px)`;
        box.style.setProperty('--in', clamp(e * 2 - 1, 0, 1));
        placeLand();
        drawTop(clamp(e * 2 - 1, 0, 1));
        if (u >= 1) {
          const f = grow.then;
          grow = null;
          f();
        }
        wake();
        return;
      }
      if (fly) {
        const u = clamp((t - fly.t0) / fly.ms, 0, 1),
          q = u * u * (3 - 2 * u);
        V.k = exp(Math.log(fly.k0) + Math.log(fly.k1 / fly.k0) * q);
        V.x = fly.x0 + (fly.x1 - fly.x0) * q;
        V.z = fly.z0 + (fly.z1 - fly.z0) * q;
        V.ax = fly.a0 + (W / 2 - fly.a0) * q;
        V.ay = fly.b0 + (H / 2 - fly.b0) * q;
        if (u >= 1) fly = null;
        touch();
      }
      if (glide) {
        const f = exp(-dt * 4.2);
        shift(glide.x * dt, glide.y * dt);
        glide.x *= f;
        glide.y *= f;
        if (hypot(glide.x, glide.y) < 14) glide = null;
        touch();
      }
      clampView();
      if (moving && !fingers.size && !fly && !glide && t - moved > 90) moving = false;
      const good = drawn && placeLand();
      if (!good || (!moving && drawn.k !== V.k)) {
        drawLand();
        placeLand();
      }
      drawTop();
      dirty = false;
      if (moving) wake();
    }

    // ---------- fingers
    const fingers = new Map();
    let start = null,
      tapT = 0,
      tapAt = null,
      hold = 0,
      wait = 0,
      vel = { x: 0, y: 0 };
    const spot = e => {
        const r = box.getBoundingClientRect();
        return [e.clientX - r.left, e.clientY - r.top];
      },
      zoomAt = (px, py, k) => {
        const [x, z] = under(px, py);
        V.k = clamp(k, K0, K1);
        V.x = x;
        V.z = z;
        V.ax = px;
        V.ay = py;
        const c = under(W / 2, H / 2);
        V.x = c[0];
        V.z = c[1];
        V.ax = W / 2;
        V.ay = H / 2;
      };
    const to = (x, z, k, ms = 380) => {
      glide = null;
      k = clamp(k, K0 * 0.5, K1);
      const c = under(W / 2, H / 2);
      V.x = c[0];
      V.z = c[1];
      V.ax = W / 2;
      V.ay = H / 2;
      if (still()) {
        V.x = x;
        V.z = z;
        V.k = k;
        touch();
        return;
      }
      fly = { t0: performance.now(), ms, k0: V.k, k1: k, x0: V.x, z0: V.z, x1: x, z1: z, a0: V.ax, b0: V.ay };
      touch();
    };
    top.addEventListener('pointerdown', e => {
      e.preventDefault();
      if (grow) return;
      find.blur();
      try {
        top.setPointerCapture(e.pointerId);
      } catch {}
      const p = spot(e);
      fingers.set(e.pointerId, p);
      fly = glide = null;
      clearTimeout(hold);
      if (fingers.size === 1) {
        start = { p, t: e.timeStamp, far: 0, two: false };
        vel = { x: 0, y: 0, t: e.timeStamp };
        hold = setTimeout(() => {
          if (start && start.far < 9 && fingers.size === 1) {
            start.far = 1e9;
            drop(...under(...p));
          }
        }, 480);
      } else if (start) {
        start.two = true;
        start.at = e.timeStamp;
      }
      touch();
    });
    top.addEventListener('pointermove', e => {
      const was_ = fingers.get(e.pointerId);
      if (!was_ || grow) return;
      const p = spot(e);
      if (fingers.size === 1) {
        const dx = p[0] - was_[0],
          dy = p[1] - was_[1];
        start.far = max(start.far, hypot(p[0] - start.p[0], p[1] - start.p[1]));
        fingers.set(e.pointerId, p);
        if (start.far < 7) return;
        if (fresh) {
          fresh = false;
          if (!chosen) drawCard();
        }
        shift(dx, dy);
        const d = max(1, e.timeStamp - vel.t) / 1000,
          f = min(1, d / 0.04);
        vel.x += (dx / d - vel.x) * f;
        vel.y += (dy / d - vel.y) * f;
        vel.t = e.timeStamp;
      } else if (fingers.size === 2) {
        const o = [...fingers].find(q => q[0] !== e.pointerId)[1],
          d0 = hypot(was_[0] - o[0], was_[1] - o[1]),
          d1 = hypot(p[0] - o[0], p[1] - o[1]);
        if (abs(d1 - d0) > 0.5 || start.far) start.far = 1e9;
        const m0 = [(was_[0] + o[0]) / 2, (was_[1] + o[1]) / 2],
          m1 = [(p[0] + o[0]) / 2, (p[1] + o[1]) / 2];
        shift(m1[0] - m0[0], m1[1] - m0[1]);
        if (d0 > 20) zoomAt(m1[0], m1[1], (V.k * d1) / d0);
        fingers.set(e.pointerId, p);
      }
      touch();
    });
    const up = e => {
      if (!fingers.delete(e.pointerId)) return;
      clearTimeout(hold);
      touch();
      if (fingers.size) {
        vel = { x: 0, y: 0, t: e.timeStamp };
        return;
      }
      const s = start;
      start = null;
      if (!s || e.type === 'pointercancel') return;
      if (s.two) {
        if (s.far < 9 && e.timeStamp - s.at < 300) to(...under(W / 2, H / 2), V.k / 2, 260);
        return;
      } // a tap with two fingers: further away
      if (s.far >= 7) {
        if (s.far < 1e9 && e.timeStamp - vel.t < 60 && hypot(vel.x, vel.y) > 120)
          glide = { x: clamp(vel.x, -2600, 2600), y: clamp(vel.y, -2600, 2600) };
        return;
      }
      if (tapAt && e.timeStamp - tapT < 300 && hypot(tapAt[0] - s.p[0], tapAt[1] - s.p[1]) < 34) {
        clearTimeout(wait);
        tapAt = null;
        const [x, z] = under(...s.p),
          k = min(K1, V.k * 2.1),
          f = V.k / k,
          c = under(W / 2, H / 2);
        to(x + (c[0] - x) * f, z + (c[1] - z) * f, k, 260);
        return;
      }
      tapAt = s.p;
      tapT = e.timeStamp;
      const near_ = pick(...s.p);
      if (near_) {
        tapAt = null;
        choose(near_);
        return;
      }
      const at_ = under(...s.p);
      wait = setTimeout(() => {
        tapAt = null;
        if (!Nav.up) return;
        if (chosen || !hits.hidden) choose(null);
        else drop(...at_);
      }, 300);
    };
    top.addEventListener('pointerup', up);
    top.addEventListener('pointercancel', up);
    box.addEventListener(
      'wheel',
      e => {
        if (e.target !== top) return;
        e.preventDefault();
        fly = glide = null;
        const p = spot(e);
        zoomAt(p[0], p[1], V.k * exp(-clamp(e.deltaY * (e.deltaMode ? 20 : 1), -120, 120) * (e.ctrlKey ? 0.012 : 0.0032)));
        touch();
      },
      { passive: false },
    );
    const pick = (px, py) => {
      let b = 24,
        best = null;
      for (const q of labels ? labels.pins : []) {
        const X = sx(q.p.x, q.p.z),
          Y = sy(q.p.x, q.p.z),
          w = q.text ? width(q.text, 600, 13) : 0;
        let d = hypot(px - X, py - Y);
        if (q.at === 'r' && px > X && px < X + w + 18 && abs(py - Y) < 13) d = 10;
        if (q.at === 'l' && px < X && px > X - w - 18 && abs(py - Y) < 13) d = 10;
        if (d < b) {
          b = d;
          best = q.p;
        }
      }
      // a report counts only where the finger is really on it, the larger dots first
      b = min(b, 15);
      for (const q of O.reports || []) {
        if (V.k < DOT[q.first]) continue;
        const d = hypot(px - sx(q.x, q.z), py - sy(q.x, q.z)) + 3 * (2 - q.first);
        if (d < b) {
          b = d;
          best = told(q);
        }
      }
      return best;
    };
    // one report as a place on the card: what, how often and since when, street and cross street
    const told = q => {
      const w = Reports.where(q.x, q.z, O.names),
        p = { x: q.x, z: q.z, name: Reports.what(q.p), kind: `${Reports.state(q.p)} Last on ${Reports.when(q.p)}`, group: '', addr: `${w.on} ${w.by}`.trim(), spot: true };
      if (net) p.goal = Route.goal(net, p);
      return p;
    };

    // ---------- choosing
    function drop(x, z) {
      // any spot of the map
      if (!net) return;
      if (x < play[0] || x > play[1] || z < play[2] || z > play[3]) return;
      const p = { x, z, name: '', kind: '', group: '', addr: '', spot: true },
        g = Route.goal(net, p);
      if (!g.length) return;
      const n = short(g[0].w.name),
        cross = O.names
          .map(q => {
            const ex = q[3] - q[1],
              ez = q[4] - q[2],
              t = clamp(((x - q[1]) * ex + (z - q[2]) * ez) / (ex * ex + ez * ez || 1), 0, 1);
            return [hypot(q[1] + ex * t - x, q[2] + ez * t - z), short(q[0])];
          })
          .filter(q => q[1] !== n)
          .sort((a, b) => a[0] - b[0])[0];
      p.goal = g;
      p.name = n;
      p.kind = 'Spot on the map';
      p.addr = cross && cross[0] < 130 ? (cross[0] < 24 ? 'at ' : 'near ') + cross[1] : '';
      if (navigator.vibrate) navigator.vibrate(8);
      choose(p, false);
    }
    function choose(p, move = true) {
      chosen = p;
      shownWay = null;
      hits.hidden = true;
      box.classList.remove('list');
      if (p && net) {
        shownWay = way(p);
        if (going && !going.done && going.place.key && going.place.key === p.key) shownWay = null;
      }
      drawCard();
      wake();
      if (p && move) see([[p.x, p.z]], max(V.k, 2));
      if (p && shownWay && move) see([...shownWay.pts, [p.x, p.z]], 3);
    }
    function frameOf(pts, most, below = 0) {
      // the view in which all these points lie in the free part of the screen: [x, z, k]
      const [a, b, c, d_] = free(),
        d = d_ - below,
        m = 46,
        U = pts.map(p => tx(p[0], p[1])),
        Z = pts.map(p => tz(p[0], p[1])),
        u0 = min(...U),
        u1 = max(...U),
        v0 = min(...Z),
        v1 = max(...Z);
      const k = clamp(min((c - a - 2 * m) / (u1 - u0 || 1), (d - b - 2 * m) / (v1 - v0 || 1), most), K0 * 0.5, K1),
        u = (u0 + u1) / 2 + (W / 2 - (a + c) / 2) / k,
        v = (v0 + v1) / 2 + (H / 2 - (b + d) / 2) / k;
      return [u * cos(B) + v * sin(B), -u * sin(B) + v * cos(B), k];
    }
    const see = (pts, most) => {
      const [x, z, k] = frameOf(pts, most);
      to(x, z, k, 460);
    };
    const line2 = p => [p.kind, p.addr].filter(Boolean).join(' · ');
    function drawCard() {
      const G = going && !going.done,
        p = chosen || (G && going.place),
        L_ = !p && list && fresh && hits.hidden ? quick() : [];
      card.hidden = !p && !L_.length;
      card.classList.toggle('few', !p);
      room = lids = null;
      if (!p) {
        card.replaceChildren();
        rows('', L_, card);
        if (L_.length) distances(card);
        return;
      }
      const guided = G && (!chosen || (chosen.key && chosen.key === going.place.key) || chosen === going.place),
        r = guided ? going.r : shownWay;
      card.replaceChildren();
      room = lids = null;
      setTimeout(() => box.style.setProperty('--card', card.offsetHeight + 'px'));
      const text = el('div', 'what', '<h2></h2><p></p>');
      text.querySelector('h2').textContent = p.name;
      text.querySelector('p').textContent = line2(p);
      card.append(text);
      if (p.house && p.house.length > 1) {
        const h = el('p', 'house');
        h.textContent = 'Also here: ' + p.house.filter(n => n !== p.name).join(', ');
        card.append(h);
      }
      if (!net) return;
      if (!r) {
        card.append(el('p', 'none', 'No way there by car from here.'));
        return;
      }
      const secs = guided ? r.secs : r.time,
        left = guided ? r.left : r.len,
        first = r.steps[0],
        last_ = r.steps[r.steps.length - 1],
        facts = el('p', 'facts', '<b></b><span></span>');
      facts.querySelector('b').textContent = Route.mins(secs);
      facts.querySelector('span').textContent = `${Route.far(left)}, there at ${clock(secs)}`;
      const note = el('p', 'note');
      note.textContent =
        !guided && first.first && first.turn === 'U'
          ? 'You face the wrong way: turn round first.'
          : last_.walk > WALK
            ? `The last ${Route.far(last_.walk)} are on foot.`
            : `Stop on the ${last_.right ? 'right' : 'left'} side of ${short(last_.name)}.`;
      const b = el('button', guided ? 'go end' : 'go');
      b.textContent = guided ? 'End' : 'Drive here';
      if (guided) b.setAttribute('aria-label', 'End guidance');
      b.onclick = guided
        ? () => {
            Nav.end();
            chosen = null;
            drawCard();
            wake();
          }
        : () => {
            const w = shownWay;
            chosen = null;
            shownWay = null;
            Nav.go(p, w);
            Nav.close();
          };
      const row_ = el('div', 'do');
      const l = el('div');
      l.append(facts, note);
      row_.append(l, b);
      card.append(row_);
    }

    // ---------- search and groups
    // what most would look for, before anything is typed: the last goals, then the best known places. It goes away as soon as the map is moved
    let fresh = true;
    const quick = () => {
      const c = O.car(),
        away = p => hypot(p.x - c.x, p.z - c.z) > 90,
        L_ = shelf
          .get()
          .map(p => list.find(o => o.name === p.name && o.addr === p.addr) || p)
          .slice(0, 2);
      for (const n of ['Oracle Park', 'Caltrain, 4th & King', 'South Park', "Red's Java House"]) {
        const p = list.find(o => o.name === n);
        if (p && !L_.some(q => q.name === n)) L_.push(p);
      }
      return L_.filter(away).slice(0, 3);
    };
    let ask = 0;
    const rows = (title, L_, into = hits) => {
      if (!L_.length) return;
      if (title) {
        const h = el('h3');
        h.textContent = title;
        into.append(h);
      }
      for (const p of L_) {
        const b = el(
          'button',
          'hit',
          `<span class="dot" style="color:${TONE[p.group] || PAPER}">${icon(SIGN[p.group] || 'M12 4v16M4 12h16')}</span><span class="t"><b></b><i></i></span><span class="d"></span>`,
        );
        if (into === hits) b.setAttribute('role', 'option');
        b.querySelector('b').textContent = p.name;
        b.querySelector('i').textContent = line2(p);
        b.onclick = () => {
          find.value = '';
          wipe.hidden = true;
          find.blur();
          choose(p);
        };
        b.far = [p, b.querySelector('.d')];
        into.append(b);
      }
    };
    async function distances(from = hits) {
      // the way to each one in the list, a few at a time, so that the list is there at once
      const mine = ++ask;
      for (const b of [...from.querySelectorAll('.hit')]) {
        if (mine !== ask || !Nav.up) return;
        const [p, d] = b.far,
          r = way(p);
        d.innerHTML = r ? `${Route.mins(r.time)}<i>${Route.far(r.len)}</i>` : '';
        if (r && r.goal.q > WALK) b.querySelector('.t i').textContent = `${p.addr} · last ${Route.far(r.goal.q)} on foot`; // said before anybody chooses it
        await new Promise(q => setTimeout(q));
      }
    }
    function showList() {
      if (!list) return;
      const q = find.value.trim(),
        c = O.car(),
        by = L_ => L_.slice().sort((a, b) => hypot(a.x - c.x, a.z - c.z) - hypot(b.x - c.x, b.z - c.z));
      wipe.hidden = !q;
      hits.replaceChildren();
      hits.scrollTop = 0;
      if (q) {
        const F = Places.search(list, q, c).slice(0, 24);
        if (F.length) rows('', F);
        else hits.append(el('p', 'none', 'Nothing by that name in these blocks.'));
      } else if (group) rows('', by(list.filter(p => p.group === group && (!p.house || p.house[0] === p.name))).slice(0, 40));
      else {
        rows(
          'Recent',
          shelf.get().map(p => list.find(o => o.name === p.name && o.addr === p.addr) || p),
        );
        rows('Well known', by(list.filter(p => p.big > 1)));
      }
      hits.hidden = false;
      box.classList.add('list');
      card.hidden = true;
      room = lids = null;
      distances();
    }
    for (const g of Places.GROUPS) {
      const b = el('button', '', `<span style="color:${TONE[g]}">${icon(SIGN[g])}</span>${g}`);
      b.setAttribute('aria-pressed', 'false');
      b.onclick = () => {
        group = group === g ? '' : g;
        for (const o of kinds.children) o.setAttribute('aria-pressed', String(o === b && !!group));
        find.value = '';
        chosen = null;
        shownWay = null;
        if (group) {
          showList();
          const L_ = list ? list.filter(p => p.group === g) : [];
          if (L_.length)
            see(
              [...L_].map(p => [p.x, p.z]),
              1.6,
            );
        } else {
          hits.hidden = true;
          box.classList.remove('list');
          drawCard();
        }
        wake();
      };
      kinds.append(b);
    }
    find.addEventListener('focus', () => {
      chosen = null;
      shownWay = null;
      showList();
    });
    find.addEventListener('input', () => {
      if (find.value.trim() && group) {
        // whoever types looks everywhere
        group = '';
        for (const o of kinds.children) o.setAttribute('aria-pressed', 'false');
      }
      showList();
      wake();
    });
    find.addEventListener('blur', () => scrollTo(0, 0));
    wipe.onclick = () => {
      find.value = '';
      find.focus();
      showList();
    };
    here.onclick = () => {
      fresh = true;
      if (!chosen) drawCard();
      const c = O.car();
      to(c.x, c.z, max(V.k, 1.8));
    };
    $('.shut').onclick = () => Nav.close();
    veil.onclick = () => Nav.close();
    // a swipe down from the search bar puts the map away
    {
      let y0 = null;
      const s = $('.side');
      s.addEventListener('pointerdown', e => {
        y0 = e.target.closest('.hits') ? null : [e.clientX, e.clientY];
      });
      addEventListener('pointerup', e => {
        if (y0 && Nav.up && e.clientY - y0[1] > 70 && e.clientY - y0[1] > 1.6 * abs(e.clientX - y0[0])) Nav.close();
        y0 = null;
      });
    }
    box.addEventListener('keydown', e => {
      e.stopPropagation();
      if (e.code === 'Escape') {
        if (!hits.hidden || chosen) {
          find.blur();
          choose(null);
        } else Nav.close();
        return;
      }
      if (e.target === find) {
        if (e.code === 'Enter') {
          const b = hits.querySelector('.hit');
          if (b) b.click();
        }
        if (e.code === 'ArrowDown') {
          const b = hits.querySelector('.hit');
          if (b) {
            e.preventDefault();
            b.focus();
          }
        }
        return;
      }
      if (e.target.classList.contains('hit') && /^Arrow(Up|Down)$/.test(e.code)) {
        e.preventDefault();
        const n = e.code === 'ArrowDown' ? e.target.nextElementSibling : e.target.previousElementSibling;
        (n && n.classList.contains('hit') ? n : find).focus();
        return;
      }
      if (e.code === 'Tab') {
        const F = [...box.querySelectorAll('button,input,canvas.top')].filter(q => q.offsetParent && !q.hidden),
          i = F.indexOf(document.activeElement);
        if (e.shiftKey ? i <= 0 : i === F.length - 1) {
          e.preventDefault();
          F[e.shiftKey ? F.length - 1 : 0].focus();
        }
        return;
      }
      if (e.target !== top) return;
      const go = { ArrowLeft: [90, 0], ArrowRight: [-90, 0], ArrowUp: [0, 90], ArrowDown: [0, -90] }[e.code];
      if (go) {
        shift(...go);
        e.preventDefault();
        touch();
      }
      if (e.key === '+' || e.key === '=') to(...under(W / 2, H / 2), V.k * 1.6, 200);
      if (e.key === '-') to(...under(W / 2, H / 2), V.k / 1.6, 200);
      if (e.code === 'Enter') drop(...under(W / 2, H / 2));
    });
    addEventListener('resize', () => {
      if (!Nav.up) return;
      const c = under(W / 2, H / 2),
        gone = grow && grow.out && grow.then;
      fit();
      V.r = B;
      V.x = c[0];
      V.z = c[1];
      grow = fly = glide = null;
      if (gone) return gone();
      box.style.clipPath = '';
      wake();
    });

    // ---------- opening out of the small map, and back into it
    const small = () => {
      const m = document.getElementById('map').getBoundingClientRect(),
        b = box.getBoundingClientRect();
      return {
        cx: m.left + m.width / 2 - b.left,
        cy: m.top + m.height / 2 - b.top,
        R0: m.width / 2,
        b0: m.top + m.height * 0.62 - b.top,
        k0: (1.42 * O.MS * m.width) / 260,
      };
    };
    const between = (out, then) => {
      const c = O.car(),
        s = small(),
        X = sx(c.x, c.z),
        Y = sy(c.x, c.z);
      return {
        ...s,
        t0: performance.now(),
        ms: out ? 260 : 380,
        out,
        then,
        x: c.x,
        z: c.z,
        a0: s.cx,
        r0: Route.wrap(c.yaw - B),
        k1: V.k,
        a1: X,
        b1: Y,
        R1: hypot(max(s.cx, W - s.cx), max(s.cy, H - s.cy)) + 4,
      };
    };
    return {
      show() {
        const around = () => {
          // the car with what is well known round it
          const c = O.car(),
            L_ = BIG.map(p => [p[3], p[4]])
              .sort((a, b) => hypot(a[0] - c.x, a[1] - c.z) - hypot(b[0] - c.x, b[1] - c.z))
              .slice(0, 4);
          [V.x, V.z, V.k] = frameOf([[c.x, c.z], ...L_], 2.2, B ? 190 : 0); // below: where the card with the first goals will lie
        };
        box.hidden = false;
        veil.hidden = false;
        O.hold(true);
        document.getElementById('ui').inert = true;
        document.body.classList.add('atlas');
        fit();
        const c = O.car();
        chosen = null;
        shownWay = null;
        hits.hidden = true;
        box.classList.remove('list');
        find.value = '';
        group = '';
        for (const o of kinds.children) o.setAttribute('aria-pressed', 'false');
        drawCard();
        V.r = B;
        V.x = c.x;
        V.z = c.z;
        V.k = clamp(min(W, H) / 330, 1.15, 2.4);
        fresh = true;
        around();
        if (going && !going.done) [V.x, V.z, V.k] = frameOf([[c.x, c.z], ...going.r.pts.slice(going.r.i)], 2.4);
        clampView();
        const v = under(W / 2, H / 2);
        V.x = v[0];
        V.z = v[1];
        labels = null;
        drawLand();
        labels = layout();
        const end = { x: V.x, z: V.z };
        if (still()) {
          box.style.clipPath = '';
          box.style.setProperty('--in', 1);
        } else
          grow = between(false, () => {
            V.x = end.x;
            V.z = end.z;
            V.ax = W / 2;
            V.ay = H / 2;
            V.r = B;
            box.style.clipPath = '';
            box.style.setProperty('--in', 1);
            touch();
          });
        top.focus({ preventScroll: true });
        wake();
      },
      hide(then) {
        if (grow && grow.out) return;
        find.blur();
        fly = glide = null;
        const end = () => {
          Nav.up = false;
          box.hidden = true;
          veil.hidden = true;
          box.style.clipPath = '';
          land.width = land.height = top.width = top.height = 1;
          drawn = null;
          document.getElementById('ui').inert = false;
          document.body.classList.remove('atlas');
          document.getElementById('map').focus({ preventScroll: true });
          O.hold(false);
          if (then) then();
        };
        document.body.classList.add('leaving');
        setTimeout(() => document.body.classList.remove('leaving'), 300);
        if (still()) return end();
        const X = sx(O.car().x, O.car().z),
          Y = sy(O.car().x, O.car().z),
          g = between(true, end);
        if (X < -W || X > 2 * W || Y < -H || Y > 2 * H) {
          g.a0 = X;
          g.b0 = Y;
          g.k0 = V.k;
          g.r0 = 0;
        }
        grow = g;
        wake();
      },
      lists() {
        labels = null;
        room = lids = null;
        if (document.activeElement === find || group) showList();
        drawCard();
        wake();
      },
      card() {
        if (Nav.up) {
          drawCard();
          wake();
        }
      },
      view: V,
      choose,
      drop,
      paint: () => paint(performance.now()),
      get labels() {
        return labels;
      },
      see, // for the tests
    };
  }
  Nav.test = {
    get draw() {
      return draw;
    },
    get net() {
      return net;
    },
    get list() {
      return list;
    },
    get going() {
      return going;
    },
    ready,
  };

  // ================================================================ looks
  const DRIVE = `
#turn,#eta{display:none}.guide #turn{display:block}.guide #eta{display:flex}.guide #street{display:none}
#turn{position:relative;max-width:calc(100vw - var(--l) - var(--r) - var(--map) - 14px);background:${PAPER};color:${INK};border-radius:14px;box-shadow:0 1px 9px #0c10122e;padding:9px 15px 9px 9px;pointer-events:none}
#turn svg{fill:none;stroke:currentColor;stroke-linecap:round;stroke-linejoin:round;display:block}#turn .now{display:flex;align-items:center;gap:9px}#turn .now>div{min-width:0}#turn .arrow svg{width:46px;height:46px}#turn b{font-weight:600;font-size:27px;line-height:1;letter-spacing:-.01em;font-variant-numeric:tabular-nums;white-space:nowrap}
#turn i{display:block;font-style:normal;font-weight:600;font-size:17px;line-height:1.2;margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#turn .then{display:inline-flex;align-items:center;gap:2px;margin-left:9px;font-weight:600;font-size:15px;line-height:1;opacity:.6;white-space:nowrap}#turn .then[hidden]{display:none}#turn .then svg{width:19px;height:19px}
/* the lanes have a sign of their own, so that the buttons below the first one never move */
#turn .row{position:absolute;left:0;top:calc(100% + 68px);display:flex;gap:3px;padding:7px 9px;border-radius:13px;background:${PAPER}}#turn .row[hidden]{display:none}#turn .row span{opacity:.22}#turn .row .ok{opacity:1}#turn .row svg{width:27px;height:27px}
#eta{position:absolute;right:var(--r);top:calc(var(--t) + var(--map) + 11px);width:var(--map);height:46px;border-radius:23px;background:var(--glass);align-items:center;padding-left:15px;justify-content:space-between}
#eta b{display:block;font-weight:600;font-size:18px;line-height:1.05;font-variant-numeric:tabular-nums}#eta i{display:block;font-style:normal;font-size:14px;line-height:1.15;color:#dfe5e8;white-space:nowrap;font-variant-numeric:tabular-nums}#eta button{width:46px;height:46px;display:grid;place-items:center;border-radius:23px;flex:none}#eta button:active{background:#fff;color:${INK}}#eta svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-linecap:round}
.guide #toast{top:calc(var(--t) + var(--map) + 72px)}
@media (orientation:portrait){#turn .row{top:calc(100% + 56px)}#eta{width:104px;padding-left:13px}#eta button{width:40px}}/* below the one key */
@media (orientation:portrait) and (max-width:374px){#turn .arrow svg{width:38px;height:38px}#turn b{font-size:23px}#turn i{font-size:15.500px}#turn{padding:8px 11px 9px 7px}#eta{padding-left:12px}}
@media (orientation:landscape){#turn .row{left:calc(100% + 9px);top:0}#eta{top:var(--t);right:calc(var(--r) + var(--map) + 14px);width:122px}.guide #toast{top:calc(var(--t) + 92px)}#left{max-width:calc(50vw - 120px)}}
@media (orientation:landscape) and (min-height:700px){#turn .arrow svg{width:58px;height:58px}#turn b{font-size:34px}#turn i{font-size:21px}#eta{width:138px}}`;

  const LOOK = `
#map:focus-visible{outline:3px solid #fff;outline-offset:3px}.atlas{background:${C.beyond}}
#veil{position:fixed;inset:0;z-index:5;background:#0c1012a8;opacity:0;pointer-events:none}#veil[hidden],#atlas[hidden]{display:none}
#atlas{--in:0;position:fixed;inset:0;z-index:6;overflow:hidden;background:${C.block};color:#fff;contain:strict;-webkit-font-smoothing:antialiased}
#atlas canvas{position:absolute;left:0;top:0;touch-action:none;outline:none}#atlas .land{will-change:transform}#atlas .top{width:100%;height:100%}#atlas .top:focus-visible{box-shadow:inset 0 0 0 3px #fff8}
#atlas svg{fill:none;stroke:currentColor;stroke-linecap:round;stroke-linejoin:round;width:22px;height:22px;display:block;flex:none}
#atlas .side,#atlas .card,#atlas .here,#atlas .thanks{opacity:var(--in)}
#atlas .side{position:absolute;left:var(--l);right:var(--r);top:var(--t);display:flex;flex-direction:column;pointer-events:none}#atlas .side>*{pointer-events:auto}
#atlas .bar,#atlas .kinds{flex:none}#atlas .bar{display:flex;gap:8px}#atlas .find{flex:1;min-width:0;height:48px;display:flex;align-items:center;gap:10px;padding:0 4px 0 15px;border-radius:24px;background:#12171af2;box-shadow:0 2px 14px #0005}
#atlas input{flex:1;min-width:0;height:48px;border:0;padding:0;background:none;color:#fff;font:500 18px/1 Barlow,system-ui,sans-serif;outline:none;-webkit-user-select:text;user-select:text;touch-action:manipulation}#atlas input::placeholder{color:#c3ccd2;opacity:1}#atlas .find:focus-within{box-shadow:0 0 0 2px #fff,0 2px 14px #0005}
#atlas .wipe{width:44px;height:44px;display:grid;place-items:center}#atlas .wipe[hidden]{display:none}#atlas .wipe svg{width:18px;height:18px}
#atlas .shut,#atlas .here{width:48px;height:48px;border-radius:24px;background:#12171af2;display:grid;place-items:center;box-shadow:0 2px 14px #0005;flex:none}#atlas .shut:active,#atlas .here:active{background:#fff;color:${INK}}
#atlas .north{display:inline-flex;align-items:center;gap:2px;margin-right:9px;font-weight:600;font-size:13px;vertical-align:-2px}#atlas .north svg{width:15px;height:15px}
#atlas .kinds{display:flex;gap:7px;overflow-x:auto;margin:0 calc(-1*var(--r)) 0 calc(-1*var(--l));padding:4px var(--r) 4px var(--l);touch-action:pan-x;scrollbar-width:none}#atlas .kinds::-webkit-scrollbar{display:none}
#atlas .kinds button{position:relative;height:44px;padding:0 14px 0 9px;display:flex;align-items:center;gap:6px;font-weight:600;font-size:15px;white-space:nowrap;flex:none;isolation:isolate;touch-action:pan-x}#atlas .kinds button::before{content:"";position:absolute;z-index:-1;inset:4px 0;border-radius:18px;background:#12171af2;box-shadow:0 1px 8px #0004}#atlas .kinds svg{width:20px;height:20px}
#atlas .kinds [aria-pressed=true]{color:${INK}}#atlas .kinds [aria-pressed=true]::before{background:${PAPER}}#atlas .kinds [aria-pressed=true] span{color:${INK}!important}
#atlas .hits{margin-top:4px;border-radius:20px;background:#12171a;box-shadow:0 6px 30px #0007;overflow-y:auto;overscroll-behavior:contain;touch-action:pan-y;padding:7px 0;max-height:min(46vh,430px);-webkit-overflow-scrolling:touch}#atlas .hits[hidden]{display:none}
#atlas h3{margin:9px 17px 4px;font-size:14px;font-weight:600;color:#a9b3b9}#atlas .hit{width:100%;min-height:56px;display:flex;align-items:center;gap:12px;padding:7px 17px 7px 14px;text-align:left;touch-action:pan-y}#atlas .hit:active,#atlas .hit:focus-visible{background:#ffffff1c;outline:none;box-shadow:none}
#atlas .hit .dot{width:34px;height:34px;border-radius:17px;background:#ffffff12;display:grid;place-items:center;flex:none}#atlas .hit .t{flex:1;min-width:0}#atlas .hit b{display:block;font-weight:600;font-size:17px;line-height:1.2;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#atlas .hit i{display:block;font-style:normal;font-size:14.500px;line-height:1.25;color:#b4bec4;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#atlas .hit .d{text-align:right;font-weight:600;font-size:15px;line-height:1.2;min-width:50px;font-variant-numeric:tabular-nums;white-space:nowrap}#atlas .hit .d i{font-weight:500}
#atlas .none{margin:12px 17px;font-size:16px;color:#c3ccd2}
#atlas .card{position:absolute;left:var(--l);right:var(--r);bottom:calc(var(--b) + 6px);border-radius:22px;background:#12171a;box-shadow:0 6px 30px #0007;padding:16px 16px 16px 19px;max-width:520px;margin:0 auto}#atlas .card[hidden]{display:none}
#atlas .card.few{padding:7px 0}#atlas .card .hit{min-height:54px}
#atlas::before{content:"";position:absolute;z-index:1;left:0;right:0;top:0;height:calc(var(--t) + 120px);background:linear-gradient(#12171ad9,#12171a99 55%,#12171a00);opacity:var(--in);pointer-events:none}#atlas .side,#atlas .card,#atlas .here,#atlas .thanks{z-index:2}
#atlas h2{margin:0;font-size:22px;font-weight:600;line-height:1.15;text-wrap:balance}#atlas .what p{margin:3px 0 0;font-size:16px;color:#c3ccd2;line-height:1.3}#atlas .house{margin:6px 0 0;font-size:14.500px;line-height:1.35;color:#a9b3b9;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
#atlas .do{display:flex;align-items:center;justify-content:space-between;gap:14px;margin-top:13px}#atlas .do>div{min-width:0}#atlas .do p{margin:0;font-size:15px;line-height:1.3;color:#c3ccd2;text-wrap:balance}#atlas .facts b{color:#fff;font-size:19px;font-weight:600;margin-right:8px}#atlas .facts b,#atlas .facts span{white-space:nowrap}
#atlas .go{height:50px;padding:0 21px;border-radius:25px;background:${HOT};color:${INK};font-weight:600;font-size:17px;white-space:nowrap;flex:none}#atlas .go:active{background:#fff}#atlas .go.end{background:#ffffff24;color:#fff}
#atlas .here{position:absolute;right:var(--r);bottom:calc(var(--b) + 26px)}#atlas .thanks{position:absolute;left:calc(var(--l) + 4px);bottom:max(5px,calc(env(safe-area-inset-bottom) - 14px));font-size:11px;color:#dfe5e8;pointer-events:none;text-shadow:0 0 3px #000,0 0 3px #000}
#atlas:has(.card:not([hidden])) .here{bottom:calc(var(--b) + var(--card,170px) + 12px)}#atlas.list .here{display:none}
@media (orientation:landscape){#atlas::before{display:none}#atlas .side{right:auto;width:min(340px,46vw);max-height:calc(100% - var(--t) - var(--b))}#atlas .bar .shut{position:fixed;right:var(--r);top:var(--t)}#atlas .kinds{margin-right:0;padding-right:28px;-webkit-mask-image:linear-gradient(90deg,#000 calc(100% - 30px),#0000);mask-image:linear-gradient(90deg,#000 calc(100% - 30px),#0000)}#atlas .hits{max-height:none;flex:0 1 auto;min-height:0}
#atlas .card{right:auto;width:min(340px,46vw);margin:0}#atlas .do{gap:10px}#atlas:has(.card:not([hidden])) .here{bottom:calc(var(--b) + 26px)}#atlas .thanks{left:auto;right:calc(var(--r) + 64px)}}
@media (min-width:900px) and (min-height:640px){#veil{opacity:1;pointer-events:auto}#atlas{inset:34px;border-radius:26px;--t:18px;--b:18px;--l:18px;--r:18px}#atlas .side,#atlas .card{width:380px}}`;
}
