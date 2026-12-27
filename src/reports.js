// Reports: what people here told the city: potholes, dumped things, overflowing cans, tagged poles and walls, each where it was reported.
// Data: "311 Cases" of San Francisco, data.sf.gov vw6y-z8j6, public domain (PDDL), renewed every night. What is shown, how it is placed and how many: data/out_311.md.
//
//   Reports.early()        page, as the downloads start: asks the city for what is newer than the list that comes with the game (reports_list.js). One request, a few kilobytes, at most once a day
//   await Reports.ready()  the list for this visit, at once: nobody waits for the city. If its answer is not here when the map has been read, or is empty or broken, and in tests, it is the list that comes with
//                          the game. An answer that comes later is for the next visit
//   Reports.known()        the list that comes with the game, for tests and for a page without the net
//   Reports.shown(list, k) those of kind k that are to be seen: open, or not older than 90 days; potholes a year
//   Reports.dots(R, holes), Reports.step(...)   the dots on the opened map (nav.js) and the line when a wheel drops into a pothole (main.js)
//   Reports.ask(from, to)  the question as an address, Reports.read(rows) its answer as places, Reports.merge(list, places, day): used by scripts/reports.mjs too
//
// A place is { k: kind, x, z, day, n: how often reported in the last year, open: how many of them are open, id }. Places are rounded to 4 m, so that they name a stretch of street and not a door.
//
// What never enters: the question names the kinds it wants, one by one, and five columns: kind, detail, place, day, state. Nothing about people, police, health or needles, no offensive graffiti,
// no names, no words anybody wrote, no numbers of cases, no addresses. tests/reports.js holds that.
const Reports = {}; if (typeof window !== 'undefined') window.Reports = Reports;
{
  const { round, abs, hypot, cos, PI } = Math, DATA = 'https://data.sf.gov/resource/vw6y-z8j6.json', DAY = 864e5, STEP = 4, SHELF = 'soma-311';
  // kind here: [service_subtype, service_details] there
  const KINDS = Reports.KINDS = {
    pothole: ['pavement_defect', null], couch: ['garbage_and_debris', 'furniture'], mattress: ['garbage_and_debris', 'mattress'], fridge: ['garbage_and_debris', 'refrigerator_appliance'], tv: ['garbage_and_debris', 'electronics'],
    cart: ['garbage_and_debris', 'shopping_cart'], glass: ['garbage_and_debris', 'glass'], can: ['garbage_and_debris', 'city_garbage_can_overflowing'], loose: ['garbage_and_debris', 'other_loose_garbage_debris_yard_waste'], bags: ['garbage_and_debris', 'other_bagged_boxed_contained_garbage'],
    tagPole: ['not_offensive', 'pole'], tagBox: ['not_offensive', 'signal_box'], tagWall: ['not_offensive', 'building_commercial'], tagMail: ['not_offensive', 'mail_box'], tagHydrant: ['not_offensive', 'fire_hydrant'], tagShelter: ['not_offensive', 'transit_shelter_platform'],
    tagBin: ['not_offensive', 'city_receptacle'], tagMeter: ['not_offensive', 'parking_meter'],
  };
  const NAMES = Object.keys(KINDS), OF = new Map(NAMES.map(k => [KINDS[k].join(), k]));
  const day = Reports.day = t => Math.floor(Date.parse(String(t).slice(0, 10) + 'T00:00:00Z') / DAY), date = Reports.date = n => new Date(n * DAY).toISOString().slice(0, 10);

  // ---------- the game's own frame from latitude and longitude: metres, x towards the bay, z towards King Street. The two corners of Bryant with 2nd and with 4th give its direction
  const O = [37.7797, -122.3938], KY = 110990, KX = 111320 * cos(O[0] * PI / 180), en = (la, lo) => [(lo - O[1]) * KX, (la - O[0]) * KY], A = en(37.7830916, -122.39362), B = en(37.7795294, -122.3981438), L = hypot(B[0] - A[0], B[1] - A[1]), U = [(B[0] - A[0]) / L, (B[1] - A[1]) / L];
  Reports.place = (la, lo) => { const [e, n] = en(la, lo); return [-(e * U[0] + n * U[1]), -e * U[1] + n * U[0]]; };
  const back = (x, z) => { const e = -x * U[0] - z * U[1], n = -x * U[1] + z * U[0]; return [O[0] + n / KY, O[1] + e / KX]; };
  const AREA = [[-345, -310], [960, -310], [960, 290], [-345, 290], [-345, -310]].map(p => back(...p)).map(([la, lo]) => lo.toFixed(5) + ' ' + la.toFixed(5)).join(', ');

  // from, to: days. Without `to` everything reported since `from`; with it also what was reported since `to` and closed after `from`
  Reports.ask = (from, to) => {
    const groups = new Map(); for (const k of NAMES) { const [s, v] = KINDS[k]; groups.set(s, [...groups.get(s) || [], v]); }
    const kinds = [...groups].map(([s, v]) => s === 'pavement_defect' ? `(service_name='Street Defect' AND service_subtype='${s}')` : `(service_subtype='${s}' AND service_details in(${v.map(q => `'${q}'`).join(',')}))`).join(' OR ');
    const when = to === undefined ? `requested_datetime>='${date(from)}'` : `(requested_datetime>='${date(from)}' OR (closed_date>='${date(from)}' AND requested_datetime>='${date(to)}'))`;
    const q = { select: 'service_subtype AS s,service_details AS d,lat AS a,long AS o,date_trunc_ymd(requested_datetime) AS t,status_description AS p', where: `${when} AND within_polygon(point,'MULTIPOLYGON(((${AREA})))') AND (${kinds})`, limit: 20000 };
    return DATA + '?' + Object.entries(q).map(([k, v]) => '$' + k + '=' + encodeURIComponent(v)).join('&');
  };
  // Rows into { k, x, z, day, open }. Whatever is not exactly one of our kinds, at a place, with a day, is thrown away
  Reports.read = rows => {
    const out = []; if (!Array.isArray(rows)) return out;
    for (const r of rows) {
      const k = r && (OF.get([r.s, r.d || null].join()) || r.s === 'pavement_defect' && 'pothole'), la = +(r && r.a), lo = +(r && r.o), n = day(r && r.t); if (!k || !(abs(la - O[0]) < .02) || !(abs(lo - O[1]) < .02) || !(n > 2e4)) continue;
      const [x, z] = Reports.place(la, lo); out.push({ k, x: round(x / STEP) * STEP, z: round(z / STEP) * STEP, day: n, open: r.p === 'Open' ? 1 : 0 });
    }
    return out;
  };
  // Single reports into the places of a list. since: up to this day the list knows of them already, and they are here because they were closed
  const key = r => r.k + ',' + r.x + ',' + r.z;
  Reports.merge = (list, singles, since = 0) => {
    const M = new Map(list.map(p => [key(p), { ...p }])); for (const r of singles) {
      const p = M.get(key(r)); if (r.day < since) { if (p && p.open && !r.open) p.open--; continue; }
      if (p) { p.n++; p.open += r.open; p.day = Math.max(p.day, r.day); } else M.set(key(r), { k: r.k, x: r.x, z: r.z, day: r.day, n: 1, open: r.open });
    }
    return [...M.values()].sort((a, b) => a.k < b.k ? -1 : a.k > b.k ? 1 : a.x - b.x || a.z - b.z);
  };
  const seen = (p, now) => p.open > 0 || now - p.day <= (p.k === 'pothole' ? 365 : 90);
  Reports.keep = (list, now) => list.filter(p => seen(p, now)).map((p, id) => ({ ...p, id }));
  Reports.shown = (R, ...kinds) => (R && R.list || []).filter(p => kinds.includes(p.k));

  // the list that comes with the game, as scripts/reports.mjs writes it: { to: the day after the last one it knows, rows: [kind, x, z, days before `to`, times, open, ...] }
  Reports.known = () => {
    const D = typeof REPORTS === 'undefined' ? null : REPORTS; if (!D) return { day: 0, list: [], fresh: false }; const to = day(D.to), out = [];
    for (let i = 0; i + 5 < D.rows.length; i += 6) out.push({ k: D.kinds[D.rows[i]], x: D.rows[i + 1] * STEP, z: D.rows[i + 2] * STEP, day: to - D.rows[i + 3], n: D.rows[i + 4], open: D.rows[i + 5] });
    return { day: to, list: Reports.keep(out, to), fresh: false };
  };
  Reports.pack = (list, to) => ({ to: date(to), step: STEP, kinds: NAMES, rows: list.flatMap(p => [NAMES.indexOf(p.k), p.x / STEP, p.z / STEP, to - p.day, p.n, p.open]) });

  // ---------- on the page
  let asked = null;
  Reports.early = () => {
    if (asked || typeof fetch !== 'function' || /[?&]test\b/.test(location.search)) return; const K = Reports.known(), today = Math.floor(Date.now() / DAY); if (!K.day || today < K.day) return;
    const fresh = (rows, day) => ({ day, list: Reports.keep(Reports.merge(K.list, Reports.read(rows), K.day), day), fresh: true });
    const get = () => fetch(Reports.ask(K.day, today - 366), { credentials: 'omit', referrerPolicy: 'no-referrer' }).then(r => r.ok ? r.json() : Promise.reject(new Error(r.status))).then(rows => {
      if (!Array.isArray(rows) || !Reports.read(rows).length) throw new Error('nothing in it');
      const slim = rows.map(({ s, d, a, o, t, p }) => ({ s, d, a: (+a).toFixed(4), o: (+o).toFixed(4), t: String(t).slice(0, 10), p })); try { localStorage.setItem(SHELF, JSON.stringify([today, K.day, slim])); } catch { } return fresh(slim, today);
    });
    // the answer of an earlier visit serves at once; if it is not today's, a new one is fetched for the next visit
    try { const [t, to, rows] = JSON.parse(localStorage.getItem(SHELF)); if (to === K.day && today - t < 30) { asked = Promise.resolve(fresh(rows, t)); if (t !== today) setTimeout(() => get().catch(() => { }), 15000); return; } } catch { }
    asked = get();
    asked.catch(() => { });
  };
  Reports.ready = async () => Reports.now = await answer(); // now: the list this visit goes by
  const answer = async () => {
    if (!asked) return Reports.known(); let T; try { return await Promise.race([asked, new Promise((_, no) => { T = setTimeout(no, 0, new Error('late')); })]); } catch { return Reports.known(); } finally { clearTimeout(T); }
  };
  // ---------- in words, and few of them. Street and cross street, never a number
  const WORDS = { pothole: 'Pothole', couch: 'Dumped furniture', mattress: 'Dumped mattress', fridge: 'Dumped appliance', tv: 'Dumped electronics', cart: 'Shopping cart', glass: 'Broken glass', can: 'Overflowing trash can', loose: 'Loose trash', bags: 'Bags of trash' }, MONTH = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
  const street = n => n.replace(/ Street$/, ' St').replace(/^The /, 'the '), times = n => n === 1 ? 'once' : n === 2 ? 'twice' : n + ' times';
  // names: [name, x, z, x, z] of every stretch of street. Gives the street at a place and the next other one
  Reports.where = (x, z, names) => {
    const M = new Map(); for (const [n, a, b, c, e] of names) { const u = c - a, v = e - b, t = Math.max(0, Math.min(1, ((x - a) * u + (z - b) * v) / (u * u + v * v || 1))), q = hypot(a + u * t - x, b + v * t - z), k = street(n); if (!(M.get(k) <= q)) M.set(k, q); }
    const [a, b] = [...M].sort((p, q) => p[1] - q[1]); return { on: a ? a[0] : '', by: b && b[1] < 130 ? (b[1] < 24 ? 'at ' : 'near ') + b[0] : '' };
  };
  Reports.what = p => WORDS[p.k] || 'Graffiti';
  Reports.when = p => { const d = new Date(p.day * DAY); return MONTH[d.getUTCMonth()] + ' ' + d.getUTCDate(); };
  Reports.state = p => `Reported ${times(p.n)}. ${p.open ? 'Still open.' : 'The city says fixed.'}`;
  // for the map: every place with its words, moved from the house into the street, at most 7 m from its middle. holes: where the potholes came to lie (Ground.holes)
  Reports.dots = (R, holes = [], names = []) => { const H = new Map(holes.map(h => [h[3], h])), road = p => { let b = null, m = 60; for (const [, a, c, e, f] of names) { const u = e - a, v = f - c, t = Math.max(0, Math.min(1, ((p.x - a) * u + (p.z - c) * v) / (u * u + v * v || 1))), q = hypot(a + u * t - p.x, c + v * t - p.z); if (q < m) { m = q; b = [a + u * t, c + v * t]; } } const k = Math.min(1, 7 / (m || 1)); return b ? [b[0] + (p.x - b[0]) * k, b[1] + (p.z - b[1]) * k] : [p.x, p.z]; }; return (R ? R.list : []).map(p => { const h = H.get(p.id) || road(p); return { p, x: h[0], z: h[1], first: p.k === 'pothole' ? 2 : /^(loose|tag|glass)/.test(p.k) ? 0 : 1 }; }).sort((a, b) => a.first - b.first); };
  // on the drive: a wheel in a pothole says where and how often it was reported. Each one once, and no more than one a minute
  let rest = 0; const told = new Set(); Reports.step = (dt, car, R, holes, names, say) => {
    if ((rest -= dt) > 0 || !car.wheels || abs(car.speed) < 1.5) return; let hit = false; for (let i = 0; i < 4; i++) if (car.wheels[i].srf === 6) hit = true; if (!hit) return;
    let b = null, m = 16; for (let i = 0; i < holes.length; i++) { const h = holes[i], q = (h[0] - car.p[0]) ** 2 + (h[1] - car.p[2]) ** 2; if (q < m) { m = q; b = h; } } const p = b && R.list.find(p => p.id === b[3]); if (!p || told.has(p.id)) return;
    if (say('Pothole on ' + Reports.where(b[0], b[1], names).on, Reports.state(p))) { rest = 60; told.add(p.id); }
  };
  Reports.mark = R => R && R.list.map(p => [p.k, p.x, p.z, p.n, p.open > 0 ? 1 : 0].join()).join(';'); // what the city that is kept on the shelf depends on
}
if (typeof module !== 'undefined' && module.exports) module.exports = Reports;
