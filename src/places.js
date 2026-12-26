// Places: where one can go. Everything in the list stands in the game: shops with their signs and offices with their plates from the city map, sights and parks by hand.
//
//   Places.build({ shops, offices, names, play })   the list, worked out when the map is first opened
//   Places.search(list, text)                        the ones that fit what somebody types, best first
//
// A place: { name, kind, group, x, z, nx, nz, street, addr, big, also }. nx, nz: the way its front looks; big: 0 to 3, how early its name shows on the map;
// also: further words it is found by
const Places = {};
if (typeof window !== 'undefined') window.Places = Places;
{
  const { abs, hypot, max, min, sin, cos } = Math;
  Places.GROUPS = ['Sights', 'Coffee', 'Food', 'Shops', 'Offices', 'Parks', 'Trains', 'Services'];

  // what the city map calls a shop: [group, kind]
  const KINDS = {
    cafe: ['Coffee', 'Coffee'],
    restaurant: ['Food', 'Restaurant'],
    bar: ['Food', 'Bar'],
    club: ['Food', 'Bar'],
    market: ['Shops', 'Market'],
    shop: ['Shops', 'Shop'],
    gallery: ['Shops', 'Gallery'],
    office: ['Offices', 'Office'],
    salon: ['Services', 'Salon'],
    gym: ['Services', 'Gym'],
    bank: ['Services', 'Bank'],
    garage: ['Services', 'Car service'],
    hotel: ['Services', 'Hotel'],
    other: ['Services', 'Service'],
  };
  // The map's names end after 28 letters; and some places are better known by another kind than the map gives
  const FULL = {
    'San Francisco Fire Departmen': 'San Francisco Fire Department',
    'Buhler Commercial Constructi': 'Buhler Commercial Construction',
    'Flagship Athletic Performanc': 'Flagship Athletic Performance',
    'Robotics Center of Silicon V': 'Robotics Center of Silicon Valley',
  };
  const BETTER = [
    [/Fire Department/, 'Services', 'Fire station'],
    [/Dental/, 'Services', 'Dentist'],
    [/Urgent Care/, 'Services', 'Clinic'],
    [/State Farm/, 'Services', 'Insurance'],
    [/Olivia Travel/, 'Services', 'Travel'],
    [/Parking/, 'Services', 'Parking'],
    [/Shell/, 'Services', 'Gas station'],
    [/Bike Station/, 'Services', 'Bike parking'],
    [/Animal Hospital/, 'Services', 'Vet'],
    [/Post Office/, 'Services', 'Post office'],
    [/Church/, 'Services', 'Church'],
    [/Preschool|Daycare/, 'Services', 'Preschool'],
    [/Public Storage/, 'Services', 'Storage'],
    [/Lamplighters/, 'Sights', 'Theatre'],
    [/Willie Mays Experience/, 'Shops', 'Shop'],
    [/Sailing/, 'Sights', 'Sailing'],
    [/Kayak/, 'Sights', 'Kayaks'],
    [/Lucky Strike/, 'Food', 'Bowling'],
    [/Sheet Metal|Metal Products/, 'Services', 'Workshop'],
    [/Acupuncture|Massage|Spa$/, 'Services', 'Health'],
  ];
  const ALSO = {
    Coffee: 'coffee cafe espresso',
    Restaurant: 'food eat lunch dinner',
    Bar: 'bar drinks beer',
    Market: 'groceries food store',
    'Gas station': 'gas petrol fuel',
    Parking: 'garage car park',
    Hotel: 'hotel sleep',
  };

  // [name, kind, group, x, z, nx, nz, street, address or corner, big, also]. nx, nz: 0, 0 if it is open on all sides
  const BY_HAND = [
    [
      'Oracle Park',
      'Ballpark',
      'Sights',
      60,
      278,
      0,
      -1,
      'King St',
      '24 Willie Mays Plaza, King & 3rd',
      3,
      'giants baseball stadium ballpark',
    ],
    ['Oracle Park, 2nd St gate', 'Ballpark', 'Sights', 262, 276, 0, -1, 'King St', 'King & 2nd', 0, 'giants baseball stadium'],
    ['Willie Mays statue', 'Statue', 'Sights', 21, 281, 0, -1, 'King St', 'King & 3rd', 0, 'giants baseball'],
    [
      'South Beach Harbor',
      'Marina',
      'Sights',
      440,
      300,
      0,
      0,
      'King St',
      'The Embarcadero at Pier 40',
      3,
      'marina boats yacht sailing harbour',
    ],
    ['Pier 40', 'Pier', 'Sights', 577, 264, 0, 0, 'The Embarcadero', 'The Embarcadero', 1, 'kayak sailing'],
    ['Pier 38', 'Pier', 'Sights', 570, 156, 0, 0, 'The Embarcadero', 'The Embarcadero', 1, ''],
    ['Pier 30', 'Pier', 'Sights', 930, -130, 0, 0, 'The Embarcadero', 'The Embarcadero & Bryant', 1, 'bay view parking pier 32'],
    ['Sea Change', 'Sculpture', 'Sights', 458, 260, 0, 0, 'King St', 'South Beach Park', 0, 'red sculpture di suvero'],
    ['Tidal columns', 'Sculpture', 'Sights', 780, -13, 0, 0, 'The Embarcadero', 'Brannan Street Wharf', 0, 'sculpture tide'],
    ['Sea lion mural', 'Mural', 'Sights', 16.7, -213, 0, -1, 'Taber Pl', 'Taber Pl & 3rd', 0, 'painting wall art'],
    ['Pelican mural', 'Mural', 'Sights', -200, -74, 0, 1, 'Brannan St', '466 Brannan St', 0, 'painting wall art'],
    ['Octopus mural', 'Mural', 'Sights', -89.5, -78, 0, 1, 'Brannan St', '426 Brannan St', 0, 'painting wall art'],
    [
      'Sterling St bridge ramp',
      'Bay Bridge',
      'Sights',
      376,
      -262,
      0,
      1,
      'Bryant St',
      'Bryant & Sterling',
      0,
      'bay bridge freeway i-80 oakland',
    ],
    ['South Park', 'Park', 'Parks', 162, -158, 0, 0, 'South Park', 'Between 2nd & 3rd', 3, 'garden playground oval'],
    ['South Beach Park', 'Park', 'Parks', 430, 262, 0, 0, 'King St', 'King St at the marina', 2, 'lawn'],
    ['Brannan Street Wharf', 'Waterfront park', 'Parks', 716, 40, 0, 0, 'The Embarcadero', 'The Embarcadero & Brannan', 2, 'bay lawn pier'],
    ['Caltrain, 4th & King', 'Train station', 'Trains', -291, 190, 1, 0, '4th St', '700 4th St', 3, 'caltrain station railway san jose'],
    ['2nd & King', 'Muni stop', 'Trains', 195, 250, 0, 0, 'King St', 'N Judah', 1, 'muni metro light rail tram ballpark'],
    ['4th & King', 'Muni stop', 'Trains', -314, 250, 0, 0, 'King St', 'N Judah', 1, 'muni metro light rail tram caltrain'],
    ['4th & Brannan', 'Muni stop', 'Trains', -277, -115, 0, 0, '4th St', 'T Third', 1, 'muni metro light rail tram'],
    ['Brannan', 'Muni stop', 'Trains', 695, 14, 0, 0, 'The Embarcadero', 'N Judah', 1, 'muni metro light rail tram embarcadero'],
  ];
  Places.known = BY_HAND.filter(p => p[9] > 1); // before the list is made
  // houses at a corner whose address is not in the street their front looks at (data/out_shops.json)
  const ADDRESS = {
    'Blue Bottle Coffee': 'South Park',
    Farmacy: 'South Park',
    'South Park Animal Hospital': 'South Park',
    'Kleiner Perkins': 'South Park',
    'State Farm': 'South Park',
    'Golden Goat Coffee': '3rd St',
    Noor: 'Brannan St',
    'South Beach Cafe': 'The Embarcadero',
    'House of Hunan': 'Townsend St',
    "Town's End Brunch": 'Townsend St',
    'Bateau Hair Salon': 'Townsend St',
  };
  const WELL = {
    "Red's Java House": 3,
    'Hotel Utah Saloon': 2,
    "MoMo's": 2,
    'Blue Bottle Coffee': 2,
    'Caffe Centro': 2,
    'Delancey Street Restaurant': 2,
    'Chronicle Books': 1,
    Safeway: 2,
    Walgreens: 1,
    'Hotel VIA': 1,
    'Hyatt Place': 1,
    Farmacy: 1,
    '25 Lusk': 1,
    'The Grand': 1,
    Marlowe: 1,
    Saison: 1,
  };

  const short = s => s.replace(/ Junior St$/, ' St');
  const pier_ = (num, x) => /^Pier 40/.test(num) && x > 55000; // out on the pier, far from any road
  // the street a front looks at
  function faced(names, x, z, nx, nz) {
    let best = 1e9,
      name = '';
    for (const [n, a, b, c, e] of names) {
      const ex = c - a,
        ez = e - b,
        l = hypot(ex, ez);
      if (l < 1) continue;
      if (abs(ex * nx + ez * nz) / l > 0.6) continue; // it has to run along the front
      const t = max(0, min(1, ((x - a) * ex + (z - b) * ez) / (l * l))),
        dx = a + ex * t - x,
        dz = b + ez * t - z,
        q = hypot(dx, dz);
      if (q < best && dx * nx + dz * nz > q * 0.7) {
        best = q;
        name = n;
      }
    }
    return best < 60 ? name : '';
  }
  Places.build = o => {
    const g = Places.steps(o);
    for (;;) {
      const v = g.next();
      if (v.done) return v.value;
    }
  };
  Places.steps = function* ({ shops, offices, names, play }) {
    // the same in small steps
    const L = [],
      inside = (x, z) => x > play[0] && x < play[1] && z > play[2] && z < play[3];
    const add = p => {
      if (!inside(p.x, p.z)) return;
      p.key = p.name + '|' + Math.round(p.x) + '|' + Math.round(p.z);
      p.words = fold(`${p.name} ${p.kind} ${p.group} ${p.addr} ${p.street} ${p.also || ''}`);
      p.first = fold(p.name);
      L.push(p);
    };
    for (const [name, kind, group, x, z, nx, nz, street, addr, big, also] of BY_HAND)
      add({ name, kind, group, x, z, nx, nz, street, addr, big, also });

    for (const s of shops) {
      yield;
      const [x, z, yaw, , raw, type, num] = s;
      if (!raw || type === 'vacant' || !KINDS[type]) continue;
      const name = FULL[raw] || raw,
        better = BETTER.find(b => b[0].test(name)),
        [group, kind] = better ? better.slice(1) : KINDS[type];
      if (pier_(num, x)) continue;
      const nx = sin(yaw),
        nz = cos(yaw),
        pier = /^Pier/.test(num),
        street = pier ? 'The Embarcadero' : faced(names, x / 100, z / 100, nx, nz);
      const addr = pier ? num + ', The Embarcadero' : num ? num + ' ' + short(ADDRESS[name] || street) : short(street);
      add({
        name,
        kind,
        group,
        x: x / 100,
        z: z / 100,
        nx: pier ? 0 : nx,
        nz: pier ? 0 : nz,
        street,
        addr,
        big: WELL[name] || 0,
        also: ALSO[kind],
      });
    }

    // offices: each company by itself for the search, one house for the map
    for (const [, st, num, list, , , door] of offices) {
      if (!door) continue;
      yield;
      const [x, z] = door,
        full = names.find(n => n[0].replace(/\./g, '').startsWith(st.replace(/\./g, '')))?.[0] || st,
        all = [...new Set(list.map(q => q[1]))];
      const at = nearest(names, x, z, full),
        nx = at ? at[0] : 0,
        nz = at ? at[1] : 0;
      for (const [suite, name] of list) {
        if (L.some(p => p.name === name && hypot(p.x - x, p.z - z) < 60)) continue;
        const room = !suite ? '' : /^FL /.test(suite) ? ', floor ' + suite.slice(3) : ', suite ' + suite;
        add({
          name,
          kind: 'Office',
          group: 'Offices',
          x,
          z,
          nx,
          nz,
          street: full,
          addr: num + ' ' + short(full) + room,
          big: 0,
          house: all,
          also: 'company startup',
        });
      }
    }
    return L;
  };
  // from a door towards its street
  function nearest(names, x, z, street) {
    let best = 1e9,
      o = null;
    for (const [n, a, b, c, e] of names) {
      if (n !== street) continue;
      const ex = c - a,
        ez = e - b,
        t = max(0, min(1, ((x - a) * ex + (z - b) * ez) / (ex * ex + ez * ez || 1))),
        dx = a + ex * t - x,
        dz = b + ez * t - z,
        q = hypot(dx, dz);
      if (q < best) {
        best = q;
        o = [dx / (q || 1), dz / (q || 1)];
      }
    }
    return o;
  }

  // ---------- search
  const fold = s =>
    s
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/['’.]/g, '')
      .replace(/[^a-z0-9&]+/g, ' ')
      .trim();
  Places.fold = fold;
  // at most `far` letters wrong, left out or swapped: "calltrain" finds Caltrain
  function close(a, b, far) {
    if (abs(a.length - b.length) > far) return false;
    let row = Array.from({ length: b.length + 1 }, (_, i) => i),
      old = row;
    for (let i = 1; i <= a.length; i++) {
      const next = [i];
      let low = i;
      for (let k = 1; k <= b.length; k++) {
        let v = min(row[k] + 1, next[k - 1] + 1, row[k - 1] + (a[i - 1] === b[k - 1] ? 0 : 1));
        if (i > 1 && k > 1 && a[i - 1] === b[k - 2] && a[i - 2] === b[k - 1]) v = min(v, old[k - 2] + 1);
        next.push(v);
        low = min(low, v);
      }
      if (low > far) return false;
      old = row;
      row = next;
    }
    return row[b.length] <= far;
  }
  Places.search = (list, text, from) => {
    const q = fold(text)
      .replace(/\b(street)\b/g, 'st')
      .replace(/\b(place)\b/g, 'pl')
      .replace(/\band\b/g, '&');
    if (!q) return [];
    const parts = q.split(' ').filter(w => w !== '&'),
      hits = [];
    for (const p of list) {
      const words = p.words.split(' ');
      let score = p.first === q ? 90 : p.first.startsWith(q) ? 60 : p.first.includes(' ' + q) ? 45 : 0,
        all = true;
      for (const w of parts) {
        if (words.includes(w)) {
          score += p.first.split(' ').includes(w) ? 16 : 10;
          continue;
        }
        if (words.some(v => v.startsWith(w))) {
          score += p.first.split(' ').some(v => v.startsWith(w)) ? 12 : 6;
          continue;
        }
        if (
          w.length > 3 &&
          words.some(v => close(w, v.slice(0, w.length + 1), w.length > 6 ? 2 : 1) || close(w, v, w.length > 6 ? 2 : 1))
        ) {
          score += 3;
          continue;
        }
        all = false;
        break;
      }
      if (!all) continue;
      hits.push([score + p.big * 3 - (from ? min(12, hypot(p.x - from.x, p.z - from.z) / 90) : 0), p]);
    }
    return hits.sort((a, b) => b[0] - a[0]).map(h => h[1]);
  };
}
if (typeof module === 'object' && module && module.exports) module.exports = Places;
