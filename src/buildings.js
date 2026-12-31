// Buildings and landmarks.
// d.b entries: [roof verts cm, roof indices, base cm, top cm, storeys, material, window type, wall colour, edges, mural]
// edges: [x1,z1,x2,z2 (cm), kind 0 party wall / 1 open side / 2 street front, neighbour height cm]; d.bid and d.trim run in the same order.
// `used` collects facade material names f_<pattern>_<window>, painted by textures.js.
//
// How a front is built: the facade picture is used twice. The wall layer has real holes where the picture has openings, and
// the same picture sits a hand's breadth behind, so glass, sashes and doors are truly recessed. OPENINGS and MODULES below
// repeat the measurements textures.js paints to; if those change there, change them here.
//
// SOURCED = from the research files (city assessor, LiDAR, OSM, photos read for data/out_looks.json). GUESS = plausible, not confirmed.
const Buildings = {}; window.Buildings = Buildings;
{
  // ---------- facts per building: id, x, z (a point inside), year built, use (I industrial, O office, R retail, M flats, S condos, H hotel),
  // features (e fire escape, c cornice, r roll-up door, b balconies, k roof deck, g ghost sign, s solar, l billboard, a awning, m mural), trim colour.
  // Generated from dossier.json, dossier_w.json, out_*.json and out_looks.json. SOURCED.
  const META = `
B000,-255,-157,2006,S,b,b1543b;B001,-138,-220,1912,O,l;B002,-317,-170,1919,O;B003,-343,-231,1986,I;B004,-222,-218,1926,I;B005,-252,-206,1924,I,s;B006,-247,-305,1924,I;B007,-177,-218,1923,I,k;
B008,-24,-282,2000,S,,7c2f2a;B009,-108,-231,1918,O,,a8643f;B010,-146,-292,1920,O;B011,-213,-304,1924,I;B012,-56,-304,1928,I;B013,-302,-205,1930,I;B014,-254,-87,1965,R,,6e5a45;B015,-306,-225,1925,R;
B016,-163,-279,1921,I;B017,-122,-283,1906,I;B018,-221,-275,1923,I;B019,-357,-277,1956,I;B020,-189,-279,1905,I;B021,-24,-308,1907,R,c,2a2624;B022,-88,-278,1923,I;B023,-134,-307,1907,M;B024,-210,-226,1926,I;
B025,-85,-216,0,-;B026,-111,-206,1918,O;B027,-93,-231,1907,M;B028,-204,-224,0,-;B029,-197,-304,1933,I;B030,-245,-280,1964,-;B031,-114,-308,2005,S;B032,-108,-282,1924,I;B033,-100,-278,1991,I;B034,-236,-225,0,I;
B035,-93,-304,1991,I;B036,-250,-237,1958,R;B037,-135,-280,1948,O;B038,-65,-278,1919,-;B039,-227,-305,1934,I;B040,-111,-199,1991,S;B041,-194,-199,0,-;B042,-233,-286,1964,-;B043,-82,-310,1928,I;
B044,-302,-151,1920,I;B045,-205,-279,1906,I;B046,-187,-304,1980,O;B047,-73,-278,1924,O;B048,-192,-225,1900,R;B049,-103,-305,1992,S;B050,-207,-206,1929,-;B051,-55,-279,1928,I;B052,-302,-138,1936,R;
B053,-73,-310,1923,I;B054,-302,-238,1908,H,ac;B055,-126,-303,1925,I;B056,-176,-279,1924,I;B057,-236,-206,1925,I;B058,-192,-214,0,-;B059,301,-302,1907,S,,c3c8cc;B060,325,-222,1985,O,ck,3f5357;
B061,354,-99,1923,I;B062,348,-29,1906,O;B063,304,-90,1923,R,,4b4a48;B064,256,-126,2007,R,ck,d9d3c2;B065,92,-280,1907,O;B066,245,-282,1924,I,c,50545a;B067,114,-291,1907,O;B068,150,-280,1923,O;
B069,134,-291,1924,I;B070,63,-304,1944,I;B071,245,-311,1922,I;B072,249,-181,1923,I,,3f5563;B073,249,-204,1923,I,,3d3f42;B074,322,-164,2020,O;B075,209,-279,1922,O;B076,356,-147,1955,O;
B077,304,-139,1924,I,c,a8492f;B078,221,-231,2002,S;B079,213,-197,1915,H;B080,301,-164,0,I,,2f3a3a;B081,338,-171,2020,O;B082,175,-303,1924,O;B083,301,-176,1906,S,c,5a4030;B084,251,-237,1919,I,c,4a4a4c;
B085,201,-230,1923,S;B086,300,-149,1914,M,c,3b3b3b;B087,209,-230,1923,O;B088,68,-281,1944,I;B089,161,-279,1923,I;B090,169,-197,1906,M;B091,232,-225,1929,I;B092,194,-280,1923,I;B093,194,-230,1946,I;
B094,162,-196,1907,S;B095,226,-208,1993,S;B096,204,-197,1907,O;B097,179,-231,1907,M;B098,223,-304,1906,M;B099,223,-279,1907,M;B100,183,-283,1921,I;B101,250,-224,1909,I,cg,d6cdb8;B102,151,-231,1948,I;
B103,212,-309,1998,S;B104,125,-228,1923,I;B105,197,-303,1936,O;B106,193,-191,2008,M;B107,186,-231,1923,I;B108,227,-182,1993,S;B109,184,-197,2009,R;B110,170,-279,1908,O;B111,176,-201,0,M;B112,171,-227,1923,I;
B113,162,-231,1923,I;B114,115,-230,1909,O;B115,151,-194,1996,S;B116,187,-307,1914,M;B117,-358,-101,0,S,,4d5f78;B118,-309,-1,1907,R;B119,-311,-36,1978,R,,3a3a3a;B120,-326,-151,1998,S;B121,-355,-171,1997,S;
B122,-329,-84,1925,I,r,8a8076;B123,-302,-106,1946,I;B124,-318,-84,1909,M,,2a2a2e;B125,-341,-146,1907,M;B126,-299,-79,0,-;B127,-330,-102,1988,I;B128,-302,-119,1908,M;B129,-318,-112,1908,M;B130,-348,-146,1929,R;
B131,-302,-95,0,-;B132,-341,-85,1948,I,,2b2c2e;B133,-357,-141,1909,S;B134,-296,-18,1907,R;B135,-25,184,2004,S,b,4a4442;B136,-253,184,2004,S,b,4a4442;B137,-160,-6,1908,O,c,5f8794;B138,305,186,2000,-,br,7f9bb0;
B139,-28,299,2003,R;B140,-308,304,2006,M;B141,181,-20,2015,O,,7d8184;B142,-233,-7,1916,S,c,4a5a52;B143,328,18,1905,O,e,5a5c5c;B144,-161,302,2003,M;B145,116,200,2002,O;B146,-37,-213,1927,I,ce,5b5d5e;
B147,310,78,2004,R,b,2f4a4c;B148,-113,-22,1910,I,,6e5a44;B149,-37,56,1902,O,ce,3b3330;B150,128,80,1922,I;B151,209,184,1903,O,eg,2f3e48;B152,37,59,1916,O;B153,84,94,2012,M;B154,-37,5,1924,O,,5b6470;
B155,-37,-116,1907,M,cel,c9b795;B156,-301,85,2003,R;B157,75,-31,1979,I;B158,-204,77,1947,R;B159,239,72,0,O,c,efe9da;B160,309,-31,1909,I,ae,7a2f2c;B161,-306,193,0,-,,e0b020;B162,149,-13,2016,O,,7d8184;
B163,90,170,2007,R;B164,-251,69,1947,I;B165,240,-2,1927,O,,ddd6c4;B166,178,198,1913,R;B167,106,-29,1928,I;B168,349,61,0,-;B169,105,80,1997,S;B170,130,-27,1928,I;B171,150,96,1922,O;B172,-25,100,2003,R,bc,c3c8cc;
B173,239,-36,1909,O,c,d5cfc2;B174,239,105,1900,-;B175,245,-93,1912,I,c,45494b;B176,-233,288,2003,M;B177,203,-122,1919,I;B178,38,209,2006,S;B179,250,162,1913,I;B180,156,162,1909,O,,2c3138;
B181,26,18,1909,O,,7a3d2a;B182,-38,-153,1921,O,k,b8b2a4;B183,-85,98,1935,-;B184,183,162,1911,O,er,3a3c3e;B185,75,213,2007,R;B186,169,98,1902,I;B187,192,98,1900,O;B188,-341,97,2006,S;B189,-221,109,1947,R;
B190,67,7,1997,S;B191,240,41,1996,S,e,4a6272;B192,-85,-31,1924,I,c,a9a79f;B193,-165,63,1986,O;B194,30,-87,2001,S,,6b7379;B195,-162,94,1986,O;B196,-118,107,1909,R;B197,159,-87,1911,O;B198,243,205,1940,R;
B199,50,107,1903,O;B200,-108,-88,1929,O,,dfe3e6;B201,21,-29,1920,R,c,5a5f66;B202,176,-123,1920,I;B203,240,21,1925,O,,3a3d40;B204,148,199,2017,H,r,7f9482;B205,348,110,0,-;B206,348,94,0,-;B207,351,310,1900,R;
B208,-118,89,1922,I;B209,-144,-148,1910,I;B210,26,107,1917,R,r,6a4552;B211,245,194,2013,R;B212,24,-183,2002,S;B213,24,-230,1920,I,c,d8d2c4;B214,-110,-168,1997,S;B215,228,162,1911,I;B216,-56,107,1918,R;
B217,121,-87,1929,I;B218,39,-127,2002,-;B219,-136,-98,1907,I,,4b5663;B220,-152,-111,1927,I;B221,-181,-87,1963,R,mr,2b4f94;B222,-339,64,0,O;B223,-126,61,1917,R;B224,-85,51,1919,O;B225,93,-81,1925,I;
B226,-84,-190,1998,S;B227,-21,-86,1905,I,a,2b2b2d;B228,59,-87,1908,I;B229,184,-82,1929,I;B230,17,209,1900,R;B231,-325,56,2006,S;B232,-195,45,1996,S;B233,102,-122,1925,I;B234,212,-87,1962,O;B235,46,-194,1907,I;
B236,-166,-87,1923,I,,6b5648;B237,26,88,1906,I;B238,-86,-167,2014,R;B239,125,-117,1947,R;B240,-163,39,1995,S;B241,-149,-86,1924,I,,2c2a28;B242,89,-229,1922,I;B243,-85,-4,1906,R;B244,-82,-231,1967,O;
B245,-24,-35,1905,R;B246,-85,29,1994,S;B247,-53,-38,1923,I,,cf6f3a;B248,-114,-189,1998,S;B249,101,-234,1908,M;B250,49,-140,1908,S;B251,-192,-118,1917,I,m;B252,-24,-46,1906,R,a,4a4b4d;B253,106,-87,1910,I;
B254,161,-123,1911,S;B255,41,188,2006,S;B256,-93,-88,1926,H,a,2f2622;B257,-86,-154,1915,M;B258,72,-188,1959,O;B259,-344,250,0,-;B260,-349,151,0,-;B261,54,-129,1908,M;B262,72,-87,1908,R;B263,21,-128,1900,-;
B264,-41,-35,1938,R,,8c4a36;B265,39,-189,1912,M;B266,-192,-89,1987,-,m,e6e4dc;B267,120,-194,1907,H,c,8fa39c;B268,79,-194,1907,O;B269,106,-203,1925,I;B270,25,-304,1927,I;B271,-41,-85,1924,O,ar,2b2b2d;
B272,24,-313,1907,M;B273,42,-281,1923,I,,b0342c;B274,-124,305,2002,M;B275,50,-281,2015,O;B276,-108,70,0,-;B277,-50,-85,1924,O,,8a6a4a;B278,99,-197,1907,O;B279,107,-234,1912,I;B280,-58,-85,1924,O,b,3a3d44;
B281,79,-87,1937,I;B282,-298,22,1907,R;B283,-81,-147,1915,M;B284,314,313,1900,R;B285,151,-107,1909,M,c;B286,52,-231,2000,S;B287,198,-82,1959,R;B288,123,30,1997,S;B289,26,-109,1900,-;B290,147,-206,1996,S;
B291,-306,148,0,-;B292,-216,38,1996,S;B293,24,-289,1907,M,c,6e5638;B294,48,294,0,R;B295,109,-117,1987,I;B296,43,-304,1908,M;B297,78,-230,1906,I;B298,116,-124,1907,S;B299,42,-231,1922,I;B300,224,-125,1934,O;
B301,-42,-279,1934,I;B302,22,-205,1914,-,ace,c8a878;B303,349,36,1908,R;B304,147,-125,1909,M,c;B305,-88,69,1955,I;B306,61,-198,1924,I;B307,60,-119,1907,I;B308,70,-225,1968,I;B309,-85,-199,1996,S;
B310,128,-197,1912,H,a,2f6b4f;B311,19,153,2019,H,,5b5f62;B312,-26,-137,1941,I,r,1d1f20;B313,24,-281,1907,M,c,3f4a52;B314,75,-119,2015,S;B315,66,30,1996,R;B316,23,-296,1907,H,ce,3a3a3c;B317,54,-196,1924,S;
B318,113,-190,1914,R,,2f5a45;B319,67,-113,1925,M;B320,-300,226,0,-;B321,197,-93,1959,R;B322,-130,42,1995,S;B323,94,-206,1913,M;B324,93,-187,1913,M;B325,87,-207,1911,-;W000,626,306,1900,I,r;W001,447,187,0,M;
W002,394,92,1989,M;W003,418,155,0,M;W004,395,195,0,M;W005,435,109,1989,M;W006,385,352,0,-;W007,510,241,0,I;W008,529,236,1900,I;W009,956,-290,1937,O;W010,692,230,1900,I,r;W011,529,-115,2004,R;
W012,650,7,0,-,ab,e9dfcb;W013,437,-113,1907,O;W014,499,8,1996,S;W015,736,-116,1989,M,b,efeeea;W016,687,-107,0,-,b,efeeea;W017,750,-206,1989,M,b,efeeea;W018,575,-106,0,-,b,efeeea;W019,432,-227,1920,O;
W020,608,-169,1990,M,b,efeeea;W021,808,-216,2006,S;W022,673,-211,1990,M,b,efeeea;W023,531,87,1989,M;W024,501,-168,2003,S;W025,389,-227,1917,S;W026,631,-40,1989,R,ab,e9dfcb;W027,596,-219,1990,M,b,efeeea;
W028,424,-292,1932,O;W029,577,12,1989,R,ab,e9dfcb;W030,490,-40,2000,R;W031,910,-288,0,-;W032,393,-103,2017,O;W033,393,-170,1912,O;W034,429,40,1989,M;W035,394,-144,2017,O;W036,399,5,2000,R;W037,492,74,1989,M;
W038,402,31,1989,M;W039,433,1,2000,R;W040,401,-34,2000,R;W041,617,-126,0,-,b,efeeea;W042,710,-191,1989,M,b,efeeea;W043,603,-3,1989,R,ab,e9dfcb;W044,525,-206,1890,S;W045,427,-171,1923,I;W046,525,-232,1998,S;
W047,468,-224,1916,O;W048,453,-168,2006,R;W049,488,-240,1916,O;W050,611,7,1989,R,ab,e9dfcb;W051,860,-283,0,I;W052,475,-235,1916,O;W000,626,306,1900,I,r;W001,447,187,0,M;W002,394,92,1989,M;W003,418,155,0,M;
W004,395,195,0,M;W005,435,109,1989,M;W006,385,352,0,-;W007,510,241,0,I;W008,529,236,1900,I;W009,956,-290,1937,O;W010,692,230,1900,I,r;W011,529,-115,2004,R;W012,650,7,0,-,ab,e9dfcb;W013,437,-113,1907,O;
W014,499,8,1996,S;W015,736,-116,1989,M,b,efeeea;W016,687,-107,0,-,b,efeeea;W017,750,-206,1989,M,b,efeeea;W018,575,-106,0,-,b,efeeea;W019,432,-227,1920,O;W020,608,-169,1990,M,b,efeeea;W021,808,-216,2006,S;
W022,673,-211,1990,M,b,efeeea;W023,531,87,1989,M;W024,501,-168,2003,S;W025,389,-227,1917,S;W026,631,-40,1989,R,ab,e9dfcb;W027,596,-219,1990,M,b,efeeea;W028,424,-292,1932,O;W029,577,12,1989,R,ab,e9dfcb;
W030,490,-40,2000,R;W031,910,-288,0,-;W032,393,-103,2017,O;W033,393,-170,1912,O;W034,429,40,1989,M;W035,394,-144,2017,O;W036,399,5,2000,R;W037,492,74,1989,M;W038,402,31,1989,M;W039,433,1,2000,R;
W040,401,-34,2000,R;W041,617,-126,0,-,b,efeeea;W042,710,-191,1989,M,b,efeeea;W043,603,-3,1989,R,ab,e9dfcb;W044,525,-206,1890,S;W045,427,-171,1923,I;W046,525,-232,1998,S;W047,468,-224,1916,O;W048,453,-168,2006,R;
W049,488,-240,1916,O;W050,611,7,1989,R,ab,e9dfcb;W051,860,-283,0,I;W052,475,-235,1916,O;`;
  const facts = {};
  for (const l of META.split(';')) { const f = l.trim().split(','); if (f.length > 2) facts[f[0]] = { id: f[0], x: +f[1], z: +f[2], year: +f[3] || 0, use: f[4] || '-', feat: f[5] || '', trim: f[6] ? parseInt(f[6], 16) : -1 }; }

  Buildings.facts = facts;
  // ---------- measurements shared with textures.js, in metres
  const STOREY = 3.6, BAYS = { punched: 3, grid: 4.4, ribbon: 6, curtain: 3.4, arched: 3.4, blank: 5 };
  // openings per bay: [x, width, y from the top of the storey, height]; four entries where the four bays of the picture differ
  const OPENINGS = {
    brick_punched: [[.88, 1.24, .78, 2.02]], brick_grid: [[.44, 3.52, .62, 2.3]], pbrick_grid: [[.44, 3.52, .62, 2.3]], conc_grid: [[.44, 3.52, .62, 2.3]], brick_arched: [[.95, 1.5, .82, 2.12]],
    conc_punched: [[.68, 1.64, .74, 1.86]], flat_ribbon: [[0, 6, .75, 1.7]], siding_punched: [[.92, 1.16, .72, 1.9]], panel_punched: [[.55, 1.9, .76, 1.98], [.3, 2.4, .76, 1.98]],
    flat_punched: [[.6, 1.8, .74, 1.72], [.95, 1.1, .74, 1.72], [.6, 1.8, .62, 2.62], [.45, 2.1, .74, 1.72]],
  };
  // street level picture: 16 m x 4.2 m, sidewalk 3.75 m from the top. Holes: [x, width, y from the top, height; 0 = down to the ground, how deep if not as the others]
  const GROUND_W = 16, GROUND_H = 4.2, GROUND_F = 3.75;
  const MODULES = {
    entry: { x: 0, w: 4, deep: .75, holes: [[.55, 2.5, .72, 0]] }, sash: { x: 4, w: 4, deep: .24, holes: [[4.45, 3.1, .8, 2.1]] },
    roll: { x: 8, w: 4, deep: .38, holes: [[8.42, 3.16, .62, 0]] }, util: { x: 12, w: 4, deep: .16, holes: [[12.4, 1.35, 1.0, 1.35], [14.3, 1.0, 1.5, 0, .3]] },
    door: { x: 14.12, w: 1.36, deep: .32, holes: [[14.3, 1.0, 1.5, 0]] },
  };

  // ---------- own picture for ironwork, clay tile, clock faces and lettering (material "iron", cut-out, two-sided)
  // rows tile along u: [top px, bottom px, metres per repeat]; cells: [x, y, w, h]
  const AT = 1024, ROW = { rail: [4, 100, 4], grate: [108, 172, 2], lattice: [180, 276, 4], tile: [284, 412, 4], solar: [420, 516, 4], slat: [524, 588, 4], louvre: [596, 660, 4], mesh: [668, 732, 4] };
  const CELL = { clock: [8, 744, 168, 168], clock2: [184, 744, 168, 168], fan: [360, 744, 168, 84], p38: [540, 744, 236, 60], p26: [540, 812, 236, 60], p28: [784, 744, 236, 60], reds: [784, 812, 236, 60], haslett: [540, 880, 480, 60], gran: [360, 836, 168, 34], bldg: [8, 920, 520, 44], station: [8, 972, 520, 44], park: [540, 948, 480, 68] };
  const SLAT = 1 - ROW.slat[1] / AT; // where the strip of slats begins
  const rowUv = (r, m0, m1) => { const [a, b, m] = ROW[r]; return [m0 / m, 1 - b / AT, m1 / m, 1 - a / AT]; };
  Buildings.rowUv = rowUv; // for roofs.js
  const cellUv = k => { const [x, y, w, h] = CELL[k]; return [x / AT, 1 - (y + h) / AT, (x + w) / AT, 1 - y / AT]; };
  function ironTex() {
    const c = Tex.canvas(AT), k = Tex.canvas(AT), g = c.getContext('2d', { willReadFrequently: true }), m = k.getContext('2d', { willReadFrequently: true }); let s = 11; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    g.fillStyle = '#fff'; g.fillRect(0, 0, AT, AT); m.fillStyle = '#000'; m.fillRect(0, 0, AT, AT);
    const bar = (x, y, w, h) => { m.fillStyle = '#fff'; m.fillRect(x, y, w, h); }, solid = (a, b) => bar(0, a - 3, AT, b - a + 6), px = AT / 4;
    // guard rail 1.07 m high: top and bottom rails, posts at 1.33 m, pickets at 111 mm
    { const [a, b] = ROW.rail; bar(0, a, AT, 8); bar(0, b - 12, AT, 6); for (let i = 0; i < 36; i++) bar(i * AT / 36, a, i % 12 ? 6 : 12, b - a); g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, a + 6, AT, 3); }
    { const [a, b] = ROW.grate; for (let i = 0; i < 64; i++) bar(i * 16, a, 7, b - a); for (let y = a; y < b; y += 21) bar(0, y, AT, 7); }
    { const [a, b] = ROW.lattice; bar(0, a, AT, 11); bar(0, b - 11, AT, 11); m.strokeStyle = '#fff'; m.lineWidth = 9; for (let i = 0; i < 8; i++) { const x = i * 128; bar(x, a, 9, b - a); m.beginPath(); m.moveTo(x, i % 2 ? a : b); m.lineTo(x + 128, i % 2 ? b : a); m.stroke(); } }
    // clay barrel tiles: 12 rows seen face on, rounded pans with shaded joints
    { const [a, b] = ROW.tile; solid(a, b); const rh = (b - a) / 8; for (let r = 0; r < 8; r++) for (let i = 0; i < 20; i++) { const x = i * AT / 20, y = a + r * rh, v = 200 + rnd() * 55, q = g.createLinearGradient(x, 0, x + AT / 20, 0); q.addColorStop(0, `rgb(${v * .42},${v * .4},${v * .4})`); q.addColorStop(.45, `rgb(${v},${v * .96},${v * .92})`); q.addColorStop(1, `rgb(${v * .5},${v * .46},${v * .44})`); g.fillStyle = q; g.fillRect(x, y, AT / 20 + 1, rh); g.fillStyle = 'rgba(0,0,0,.42)'; g.fillRect(x, y + rh - 2.5, AT / 20 + 1, 2.5); } }
    { const [a, b] = ROW.solar; solid(a, b); g.fillStyle = '#1a2436'; g.fillRect(0, a - 3, AT, b - a + 6); g.strokeStyle = 'rgba(120,140,170,.55)'; g.lineWidth = 1; for (let x = 0; x < AT; x += 16) { g.beginPath(); g.moveTo(x, a); g.lineTo(x, b); g.stroke(); } for (let y = a; y < b; y += 16) { g.beginPath(); g.moveTo(0, y); g.lineTo(AT, y); g.stroke(); } g.fillStyle = '#c9cdd0'; for (let x = 0; x < AT; x += AT / 4) g.fillRect(x, a, 5, b - a); g.fillRect(0, a - 3, AT, 6); g.fillRect(0, b - 3, AT, 6); }
    for (const [n, st] of [['slat', 8], ['louvre', 16]]) { const [a, b] = ROW[n]; solid(a, b); for (let y = a - 3; y < b + 3; y += st) { const q = g.createLinearGradient(0, y, 0, y + st); q.addColorStop(0, '#f2f3f3'); q.addColorStop(.7, '#c2c5c6'); q.addColorStop(1, '#5d6061'); g.fillStyle = q; g.fillRect(0, y, AT, st); } }
    { const [a, b] = ROW.mesh; bar(0, a, AT, 7); m.strokeStyle = '#fff'; m.lineWidth = 3; for (let x = -64; x < AT; x += 16) { m.beginPath(); m.moveTo(x, a); m.lineTo(x + 64, b); m.moveTo(x + 64, a); m.lineTo(x, b); m.stroke(); } for (let i = 0; i < 4; i++) bar(i * px, a, 12, b - a); }
    const cell = (k, bg) => { const [x, y, w, h] = CELL[k]; if (bg) { m.fillStyle = '#fff'; m.fillRect(x - 3, y - 3, w + 6, h + 6); g.fillStyle = bg; g.fillRect(x - 3, y - 3, w + 6, h + 6); } return [x + w / 2, y + h / 2, w, h]; };
    const clock = (key, face, ink) => { const [x, y, w] = cell(key), r = w / 2; m.fillStyle = '#fff'; m.beginPath(); m.arc(x, y, r, 0, 7); m.fill(); g.fillStyle = ink; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.fillStyle = face; g.beginPath(); g.arc(x, y, r * .92, 0, 7); g.fill(); g.strokeStyle = ink; for (let i = 0; i < 60; i++) { const a = i * Math.PI / 30, big = i % 5 === 0; g.lineWidth = big ? 5 : 1.5; g.beginPath(); g.moveTo(x + Math.sin(a) * r * (big ? .72 : .82), y - Math.cos(a) * r * (big ? .72 : .82)); g.lineTo(x + Math.sin(a) * r * .87, y - Math.cos(a) * r * .87); g.stroke(); } for (const [a, l, t] of [[.733, .5, 8], [2.513, .74, 5]] /* 1:24, a few minutes into the drive (Nav.time) */) { g.lineWidth = t; g.lineCap = 'round'; g.beginPath(); g.moveTo(x - Math.sin(a) * r * .12, y + Math.cos(a) * r * .12); g.lineTo(x + Math.sin(a) * r * l, y - Math.cos(a) * r * l); g.stroke(); } };
    clock('clock', '#f2eee2', '#22262a'); clock('clock2', '#1d1f22', '#d9d4c4');
    { const [x, y, w, h] = cell('fan'), b = y + h / 2; m.fillStyle = '#fff'; m.beginPath(); m.ellipse(x, b, w / 2, h, 0, Math.PI, 0); m.fill(); g.fillStyle = '#3d4d55'; g.fillRect(x - w / 2, y - h / 2, w, h); g.strokeStyle = '#d8d6ce'; g.lineWidth = 6; g.beginPath(); g.ellipse(x, b, w / 2 - 3, h - 3, 0, Math.PI, 0); g.stroke(); for (let i = 1; i < 6; i++) { const a = Math.PI * i / 6; g.beginPath(); g.moveTo(x, b); g.lineTo(x + Math.cos(a) * w / 2, b - Math.sin(a) * h); g.stroke(); } g.beginPath(); g.ellipse(x, b, w / 4, h / 2, 0, Math.PI, 0); g.stroke(); }
    const word = (key, t, bg, fg, font, cut) => { const [x, y, w, h] = cell(key, cut ? null : bg); for (const q of cut ? [g, m] : [g]) { q.fillStyle = q === m ? '#fff' : fg; const c = h * .58; Type.line(q, font, c, t, x, y + c / 2, { w: w * .95, min: .75, tr: font === 'lg' || font === 'ci' ? .05 : .01 }); } if (cut) { g.globalCompositeOperation = 'destination-over'; g.fillStyle = fg; g.fillRect(x - w / 2, y - h / 2, w, h); g.globalCompositeOperation = 'source-over'; } };
    const F = 'lg'; word('p38', 'PIER 38', 0, '#2e3336', F, 1); word('p26', 'PIER 26', 0, '#2e3336', F, 1); word('p28', 'PIER 28', 0, '#2e3336', F, 1); word('park', 'ORACLE PARK', 0, '#c8462a', 'ro', 1);
    word('reds', "RED'S JAVA HOUSE", '#f3f1ea', '#a8281f', 'ro'); word('haslett', 'HASLETT WAREHOUSE', '#d9d2c2', '#3a3029', F); word('gran', 'GRAN ORIENTE FILIPINO', '#3c4642', '#d9cfae', 'ci'); word('bldg', 'Townsend Bldg.', '#1e1f21', '#eceae4', 'jo'); word('station', 'SAN FRANCISCO @ 4TH & KING ST', 0, '#b8322a', 'hg', 1);
    // lettering cells were cut out of a white sheet, so give the sheet behind the letters their own colour to keep edges clean
    for (const [k2, col] of [['p38', '#2e3336'], ['p26', '#2e3336'], ['p28', '#2e3336'], ['park', '#c8462a'], ['station', '#b8322a']]) { const [x, y, w, h] = CELL[k2]; g.fillStyle = col; g.fillRect(x - 3, y - 3, w + 6, h + 6); }
    return Tex.tex(c, k, { name: 'iron' });
  }
  // called once the engine materials exist; safe to call twice
  Buildings.materials = mats => {
    if (mats.iron) return; if (window.Heroes && !mats.hero) { Heroes.materials(mats); Tex.slim(mats.hero.diffuseMap, [mats.hero], 'glass'); } const t = ironTex(), m = mats.iron = new pc.StandardMaterial(); m.useMetalness = true; m.metalness = 0; m.gloss = .35; m.diffuseVertexColor = true; m.vertexColorGamma = true; m.diffuseMap = t; m.opacityMap = t; m.opacityMapChannel = 'a'; m.alphaTest = .4; m.cull = pc.CULLFACE_NONE; m.twoSidedLighting = true; m.update(); Tex.slim(t, [m], 'cut'); Tex.cut(m, .4, true);
  };

  let K, d0, USED, H, shade; // kit, data, set of facade materials
  const buf = (mat, x, z) => { if (mat.startsWith('f_')) USED.add(mat); const B = K.buf(mat, x, z); if (!touched.has(B)) touched.set(B, [B.i.length, mat]); return B; };
  const touched = new Map(), tally = name => { const by = {}; let n = 0; for (const [B, [k, mat]] of touched) { const t = (B.i.length - k) / 3; n += t; by[mat] = (by[mat] || 0) + t; } touched.clear(); Buildings.stats[name] = { tris: n, by }; }; Buildings.stats = {};
  const tint = (pat, c) => Tex.tint ? Tex.tint(pat, c) : c;
  const WHITE = [250, 250, 248];
  // a repeatable random stream per building, so a change in one does not reshuffle the city
  const stream = s => { s = (Math.abs(s * 7919 | 0) % 2147483646) + 1; const f = () => (s = (s * 16807) % 2147483647) / 2147483647; f(); f(); return f; };
  const pick = (r, a) => a[Math.min(a.length - 1, a.length * r() | 0)];
  const mix = (a, b, t) => [0, 1, 2].map(i => a[i] + (b[i] - a[i]) * t);
  const near = (x, z) => x > -385 && x < 1130 && z > -335 && z < 345; // streets the player can drive, and what is seen from them

  // fronts on the streets people drive get the full treatment; lanes and backs get less
  const prime = F => { const { mx: x, mz: z, nx, nz } = F; if (x > 480) return true; if (x > 30 && x < 245 && z > -200 && z < -108) return true; for (const v of [276, -1, -277]) if (Math.abs(x - v) < 30 && (v - x) * nx > 0) return true; for (const v of [-256, -63, 129, 250]) if (Math.abs(z - v) < 34 && (v - z) * nz > 0) return true; return false; };

  // ---------- one wall seen from outside: u runs left to right in metres, y is height, o is distance out from the wall line
  const lift = o => o > .001 && o < .3 ? .016 + o * .947 : o;
  const lip = o => o > .001 ? o + (o < .3 ? .02 : 0) : o > -.018 ? .003 : o + .019;
  // no two surfaces of a house in one plane, or they flicker: where a new one covers part of an earlier one less than 13 mm away it goes 18 mm in front of it (or behind, if that is where it was). Remembers the last few houses only
  let flats = new Map(), many = 0;
  // the earliest surface of one plane that this one covers: r holds six numbers each (the last is where it was meant to lie), bins which of them lie in every two metres along the wall
  const BIN = 2, clash = (r, i, d, a0, a1, y0, y1) => { const e = d - r[i]; return e < .013 && e > -.013 && (a1 < r[i + 2] ? a1 : r[i + 2]) - (a0 > r[i + 1] ? a0 : r[i + 1]) > .012 && (y1 < r[i + 4] ? y1 : r[i + 4]) - (y0 > r[i + 3] ? y0 : r[i + 3]) > .012; };
  const under = ({ r, bins }, d, a0, a1, y0, y1) => { let best = -1; const b0 = Math.floor(a0 / BIN), b1 = Math.floor(a1 / BIN); if (b1 - b0 > 5) { for (let i = 0; i < r.length; i += 6) if (clash(r, i, d, a0, a1, y0, y1)) return i; return -1; } for (let b = b0; b <= b1; b++) { const l = bins.get(b); if (l) for (let k = 0; k < l.length; k++) { const i = l[k]; if (best >= 0 && i >= best) break; if (clash(r, i, d, a0, a1, y0, y1)) { best = i; break; } } } return best; };
  const settle = (o, nx, nz, base, a0, w, y0, y1, written) => {
    const g = Math.round((nz > 0 ? nx : 2.5 - nx) * 300), a1 = a0 + w, want = base + o; let d = want; if (many > 24000) { flats = new Map(); many = 0; }
    for (let t = 0; t < 3; t++) { let hit = 0; const k = Math.floor(d * 50); for (let q = k - 1; q <= k + 1; q++) { const L = flats.get(q * 4096 + g); if (!L) continue; const i = under(L, d, a0, a1, y0, y1); if (i >= 0) { d = L.r[i] + (d - L.r[i] > -.0005 ? .018 : -.018); hit = 1; break; } } if (!hit) break; }
    // a board that had moved forward itself (a bar of the window lay in its way) left its lettering behind it, and hung blank in the window: what was meant to lie before a surface goes before it. The same where the lettering was given a hair less than the board it is painted on: a name plate at 32 mm with its name at 22 showed no name
    if (written) for (let k = Math.floor(d * 50), q = k; q < k + 4; q++) { const L = flats.get(q * 4096 + g); if (L) for (let i = 0, r = L.r; i < r.length; i += 6) if (r[i] > d - .013 && r[i] < d + .06 && r[i + 5] < want + .013 && Math.min(a1, r[i + 2]) - Math.max(a0, r[i + 1]) > .012 && Math.min(y1, r[i + 4]) - Math.max(y0, r[i + 3]) > .012) d = r[i] + .018; }
    const k = Math.floor(d * 50) * 4096 + g; let L = flats.get(k); if (!L) flats.set(k, L = { r: [], bins: new Map() }); const at = L.r.length; L.r.push(d, a0, a1, y0, y1, want); for (let b = Math.floor(a0 / BIN), e = Math.floor(a1 / BIN); b <= e; b++) { const l = L.bins.get(b); l ? l.push(at) : L.bins.set(b, [at]); } many++; return d - base;
  };
  // dirt gathers under whatever sheds rain: the alpha of a wall's colour says how far down it is from the parapet, or from the window sill right above (255 = 25 m or more). light.js draws the runs
  // ---------- glass of the hand-made buildings. light.js works out what one sees in it, and needs to know the window for that: the colours of the four corners tell. Red and green: where in the
  // window (0 to 1), blue: what hangs behind it (3 bits), how light the bars are (2), a number that keeps the window's own dice from lying on an edge (3); alpha: lights across and up, 8 by 6, and two bits for the size, below 200
  const HANG = { dark: 0, curtain: 1, shade: 2, slats: 3, drawn: 4, lit: 5, home: 6, store: 7 };
  Buildings.HANG = HANG; Buildings.use = 0; // what a room is for where nothing hangs in the window: HANG.dark (an office), home or store. Set for each building
  // which pane of the picture in heroes.js was meant, by its place there: eight across, two rows, [0..3] % 4 = curtain, shade, slats, curtain. Of the shades often only the dark part or the cloth
  const hangs = (uv, c) => {
    const x = Math.floor((uv[0] + uv[2]) * 4), row = uv[3] > .797 ? 0 : 1, i = row * 8 + x, from = ((1 - uv[3]) * 1024 - row * 208) / 208, to = ((1 - uv[1]) * 1024 - row * 208) / 208;
    if (i % 4 === 1) return from > .5 ? HANG.dark : to < .3 ? c[0] + c[1] + c[2] < 480 ? HANG.dark : HANG.drawn : HANG.shade;
    return i % 5 === 2 ? HANG.lit : i % 4 === 2 ? HANG.slats : HANG.curtain;
  };
  // the paint of sashes and bars: never quite white, never two the same, uprights a little darker than what lies level and catches the sky
  const worn = (c, upright, dice) => { const s = Math.sin(dice * 12.9898) * 43758.5453, k = (upright ? .84 : .90) + .09 * (s - Math.floor(s)), hi = Math.max(c[0], c[1], c[2]); return c.map((v, i) => i < 3 ? v * k * (hi > 200 ? 1 - (hi - 200) / 460 - i * .012 : 1) : v); };
  // Which shop a pane belongs to: the one whose front it stands in, or, round the corner of a house, the nearest within 8 m. 0 = nobody knows
  const KIND = { bar: 1, restaurant: 1, club: 1, cafe: 2, shop: 3, market: 4, gym: 5, office: 6, salon: 6, bank: 6, hotel: 6, gallery: 6, other: 6, garage: 7, vacant: 7 };
  Buildings.fronts = [];
  // A hand-made house that knows what is behind its glass says so before it lays the panes, Buildings.room('market'), and the list isn't asked; true: shut, no lamp on; nothing: the list again. Every house begins without
  let here = 0; Buildings.room = (kind, shut) => { here = kind ? KIND[kind] + (shut && KIND[kind] < 7 ? 8 : 0) : 0; };
  // Asked for each of 18 000 panes: so the fronts lie in squares of 8 m, each in all that it can reach, in their order (of two that are equally near the first one counts)
  let laid = null, count = 0, cells = null; const REACH = 8;
  const kindAt = ([x, , z], nx, nz) => {
    const L = Buildings.fronts;
    if (L !== laid || L.length !== count) {
      laid = L; count = L.length; cells = new Map();
      for (const f of L) { const r = Math.max(8, Math.hypot(3.5, (f[4] || 0) / 2 + 1.2)) + .01; for (let i = Math.floor((f[0] - r) / REACH); i <= (f[0] + r) / REACH; i++) for (let j = Math.floor((f[1] - r) / REACH); j <= (f[1] + r) / REACH; j++) { const k = i * 4096 + j, l = cells.get(k); l ? l.push(f) : cells.set(k, [f]); } }
    }
    const near = cells.get(Math.floor(x / REACH) * 4096 + Math.floor(z / REACH)); if (!near) return 0;
    let best = 8, kind = 0;
    for (let i = 0; i < near.length; i++) {
      const f = near[i], sin = f[2], cos = f[3], dx = x - f[0], dz = z - f[1], facing = nx * sin + nz * cos, along = Math.abs(dx * cos - dz * sin);
      const far = facing > .8 && Math.abs(dx * sin + dz * cos) < 3.5 && along < f[4] / 2 + 1.2 ? along * .2 : Math.hypot(dx, dz);
      if (far < best) { best = far; kind = (KIND[f[5]] || 6) + (f[6] && f[5] !== 'vacant' && f[5] !== 'garage' ? 8 : 0); /* 8 more: shut at this hour, no lamp on */ }
    }
    return kind;
  };
  // What a window's corners say is worked out once it has all its panes and bars, not again with each of them: when the next one begins, and at the end of each builder (city.js)
  let late = null; const NOTHING = [0, 0, 0, 1]; Buildings.settled = () => { if (late) { const [F, w] = late; late = null; F.tell(w); } };
  // Bars of windows, sashes, posts, fillets: whatever lies flat on a wall and is narrower than 16 cm. From across the street that is a pixel or less, and the four looks the chip takes at a pixel
  // make steps and dashes of it that jump while one drives. So each is drawn a pixel wider on both sides, and what it covers of a pixel is worked out: thinner than a pixel it is spread
  // over two and as much paler. From close by its edges are as sharp as any other. Alpha of a corner: 128 = right or upper edge, 64 = upright, and the width in steps of 2.5 mm
  Buildings.bars = std => std(m => {
    const c = m.shaderChunks.glsl; m.name = 'bars'; m.gloss = .38; m.opacity = .99; m.blendType = pc.BLEND_NORMAL; m.depthWrite = false;
    c.set('litUserDeclarationVS', 'uniform float w_px; varying vec2 vBar;');
    c.set('litUserMainEndVS', `
      { float k = floor(vertex_color.a * 255.0 + 0.5), side = step(127.5, k), up = step(63.5, k - 128.0 * side), wide = (k - 128.0 * side - 64.0 * up) * 0.0025, under = step(0.5, -vertex_normal.y); side = side * 2.0 - 1.0;
        vec3 u = normalize(vec3(vertex_normal.z, 0.0, -vertex_normal.x)), a = under > 0.5 ? vec3(-u.z, 0.0, u.x) : mix(vec3(0.0, 1.0, 0.0), u, up), l = mix(u, vec3(0.0, 1.0, 0.0), up); // across the bar and along it
        vBar = vec2(side * 0.5 * wide, 0.5 * wide); mat4 M = matrix_viewProjection; vec4 P = M * vec4(vPositionW, 1.0);
        if (P.w > 1.0) { // what is nearer, beside the eye or behind it stays as it is
          vec4 A = M * vec4(a, 0.0), L = M * vec4(l, 0.0); vec2 q = w_px * vec2(length(vec3(M[0][0], M[1][0], M[2][0])), length(vec3(M[0][1], M[1][1], M[2][1]))), s = (A.xy - P.xy / P.w * A.w) / (q * P.w), t = (L.xy - P.xy / P.w * L.w) / (q * P.w); // q: a pixel, s and t: pixels a metre
          vec2 e = vec2(-t.y, t.x) / max(length(t), 0.001); float n = dot(e, s), more = min(1.25 / max(abs(n), 0.001), 0.2) * step(1.0, length(t)); // more: a good pixel in metres, never more than 20 cm
          vBar.x += side * more; if (under < 0.5) { vPositionW += a * side * more; gl_Position = M * vec4(vPositionW, 1.0); }
          else gl_Position.xy += e * sign(n) * side * more * abs(n) * q * P.w; // the underside of a ledge: half of what it is widened by would lie in the wall, so it is moved on the picture instead, by 1.25 pixels at most
        } }`);
    c.set('litUserDeclarationPS', 'varying vec2 vBar;'); // metres from the middle of the bar, half its width
    c.set('opacityPS', 'void getOpacity() { float px = max(length(vec2(dFdx(vBar.x), dFdy(vBar.x))), 0.00001), x = vBar.x / px, r = vBar.y / px, k = mix(1.05, 0.75, smoothstep(0.4, 1.2, r)); dAlpha = smoothstep(-k, k, x + r) - smoothstep(-k, k, x - r); }');
    m.shaderChunksVersion = '2.24';
  });
  // The underside of a ledge or a coping, seen from the street a dark line of a centimetre or two. A, B: its edge at the wall, left and right; C, D: the outer edge, right and left; n: out of the wall
  Buildings.under = (A, B, C, D, nx, nz, c) => { const w = Math.hypot(D[0] - A[0], D[2] - A[2]), Q = buf('bars', (A[0] + B[0]) / 2, (A[2] + B[2]) / 2), at = Q.c.length, k = Math.max(1, Math.min(63, Math.round(w / .0025))); Q.quad(A, B, C, D, c, undefined, c, [nx * .1, -.995, nz * .1]); for (let i = 0; i < 4; i++) Q.c.a[at + i * 4 + 3] = k + (i > 1 ? 128 : 0); };
  // Signs on hand-made houses. Those houses are drawn last, long after the shops and the offices, so whoever wants to know what its sign would hang behind leaves it here: some places [x, z], and what to do with the triangles round each
  let waiting = []; Buildings.late = (places, hang) => { waiting.push([places, hang]); };
  Buildings.hung = function* (kit) { const L = waiting; waiting = []; const T = yield* Buildings.around(kit, L.flatMap(l => l[0])); let n = 0; for (const [p, hang] of L) { hang(...T.slice(n, n + p.length)); n += p.length; } };
  // What stands round each of some places [x, z], up to 2.6 m off, for whoever hangs a sign there and wants it seen. For each place a list of triangles: nine numbers and what it is, 0 anything, 1 a wall, 2 glass
  Buildings.around = function* (kit, places) {
    // small triangles are found by their first corner, in squares of 4 m; for what is longer the few places are asked that lie in the squares of 16 m it crosses
    const { min, max, floor } = Math, out = places.map(() => []), S = 4, G = 16, X0 = -480, Z0 = -480, W = 440, H = 260, M = 110, cells = new Map(), wide = new Map(), full = new Uint8Array(W * H), seen = new Set(), add = (m, k, n) => { const l = m.get(k); l ? l.push(n) : m.set(k, [n]); };
    places.forEach(([x, z], n) => { const c = floor((x - X0) / S), r = floor((z - Z0) / S); for (let i = max(0, c - 2); i <= min(W - 1, c + 2); i++) for (let j = max(0, r - 2); j <= min(H - 1, r + 2); j++) { full[j * W + i] = 1; add(cells, j * W + i, n); } add(wide, floor((z - Z0) / G) * M + floor((x - X0) / G), n); });
    const put = (l, P, C, m, a, b, c, x0, x1, z0, z1) => { for (const n of l) { const p = places[n]; if (p[0] > x0 && p[0] < x1 && p[1] > z0 && p[1] < z1) out[n].push(P[a], P[a + 1], P[a + 2], P[b], P[b + 1], P[b + 2], P[c], P[c + 1], P[c + 2], m === 'plain' ? C[a / 3 * 4 + 3] < 200 ? 2 : 0 : /^(f_|ground)/.test(m) ? 1 : 0); } };
    for (const [x, z] of places) for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const m of [...USED, 'ground', 'groundb', 'plain', 'hero', 'two', 'iron']) {
      const B = kit.buf(m, x + i * 130, z + j * 130); if (seen.has(B)) continue; seen.add(B); if (!B.i.length) continue; yield; const P = B.p.a, I = B.i.a, C = B.c.a;
      for (let t = 0, n = B.i.length; t < n; t += 3) {
        const a = I[t] * 3, c = I[t + 2] * 3, ax = P[a], az = P[a + 2], dx = P[c] - ax, dz = P[c + 2] - az, far = dx > S || dx < -S || dz > S || dz < -S, k = ((az - Z0) / S | 0) * W + ((ax - X0) / S | 0); if (!far && !full[k]) continue;
        const b = I[t + 1] * 3, x0 = min(ax, P[b], P[c]) - 2.6, x1 = max(ax, P[b], P[c]) + 2.6, z0 = min(az, P[b + 2], P[c + 2]) - 2.6, z1 = max(az, P[b + 2], P[c + 2]) + 2.6; if (!far) { put(cells.get(k), P, C, m, a, b, c, x0, x1, z0, z1); continue; }
        for (let r = floor((z0 - Z0) / G), e = floor((z1 - Z0) / G); r <= e; r++) for (let q = floor((x0 - X0) / G), f = floor((x1 - X0) / G); q <= f; q++) { const l = wide.get(r * M + q); if (l) put(l, P, C, m, a, b, c, x0, x1, z0, z1); }
      }
    }
    return out;
  };
  // Of those the outermost that faces the street before a piece of wall: u0 to u1 along it from x, z (to the right for who looks at it), y0 to y1 high, between `from` and `to` out of it. [how far out, what it is in the middle, whether it is one flat piece] or null
  Buildings.ahead = (T, x, z, nx, nz, u0, u1, y0, y1, from, to) => {
    let far = -1e9, mid = -1e9, what = 0; const each = new Float64Array(15).fill(-1e9);
    for (let t = 0; t < T.length; t += 10) {
      const p = [0, 3, 6].map(k => { const dx = T[t + k] - x, dz = T[t + k + 2] - z; return [dx * nz - dz * nx, T[t + k + 1], dx * nx + dz * nz]; }), [a, b, c] = p, d = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      if (d < 1e-6) continue; // its back, or edge on
      for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) { const u = u0 + (u1 - u0) * i / 4 - a[0], y = y0 + (y1 - y0) * j / 2 - a[1], v = (u * (c[1] - a[1]) - y * (c[0] - a[0])) / d, w = ((b[0] - a[0]) * y - (b[1] - a[1]) * u) / d; if (v < 0 || w < 0 || v + w > 1) continue;
        const o = a[2] + (b[2] - a[2]) * v + (c[2] - a[2]) * w; if (o < from || o > to) continue; if (o > far) far = o; if (o > each[i * 3 + j]) each[i * 3 + j] = o; if (i === 2 && j === 1 && o > mid) { mid = o; what = T[t + 9]; } }
    }
    return far > -1e8 ? [far, what, far - Math.min(...each) < .03] : null;
  };
  // whether a box in the same measures, o0 to o1 out of the wall, is free
  Buildings.free = (T, x, z, nx, nz, u0, u1, y0, y1, o0, o1) => { for (let t = 0; t < T.length; t += 10) { let a = 1e9, b = -1e9, c = 1e9, d = -1e9, e = 1e9, f = -1e9; for (let k = 0; k < 9; k += 3) { const dx = T[t + k] - x, dz = T[t + k + 2] - z, u = dx * nz - dz * nx, o = dx * nx + dz * nz, y = T[t + k + 1]; a = Math.min(a, u); b = Math.max(b, u); c = Math.min(c, y); d = Math.max(d, y); e = Math.min(e, o); f = Math.max(f, o); } if (a < u1 && b > u0 && c < y1 && d > y0 && e < o1 && f > o0) return false; } return true; };
  let TOP = 1e9; Buildings.sill = 0; const damp = (c, y, top) => [c[0], c[1], c[2], Math.max(0, Math.min(255, (top - y) * 10))];
  class Face {
    constructor(x1, z1, x2, z2) { this.L = Math.hypot(x2 - x1, z2 - z1) || .001; this.x = x2; this.z = z2; this.tx = (x1 - x2) / this.L; this.tz = (z1 - z2) / this.L; this.nx = -this.tz; this.nz = this.tx; this.mx = (x1 + x2) / 2; this.mz = (z1 + z2) / 2; }
    // things laid flat on a wall (lift) stand off it by 17 mm at least: a phone cannot tell 4 mm from nothing across the street, and the two would flicker. Keeps the order and leaves 0 and 30 cm where they are
    at(u, y, o) { return this.put(u, y, lift(o)); }
    put(u, y, o) { return [this.x + this.tx * u + this.nx * o, y, this.z + this.tz * u + this.nz * o]; }
    ground(u, o = .6) { return City.h(this.x + this.tx * u + this.nx * o, this.z + this.tz * u + this.nz * o) + .15; }
    b(mat) { return buf(mat, this.mx, this.mz); }
    rect(mat, u0, u1, y0, y1, o, c, uv, c2) {
      if (u1 - u0 < .004 || y1 - y0 < .004) return;
      // a plain board of the size of a door that starts at the pavement: walls.js looks whether it is one
      if (mat === 'plain' && !c2 && !uv && Buildings.leaves && !Buildings.blind && o < .07 && o > -1.8 && c[3] === undefined && u1 - u0 > .8 && u1 - u0 < 3.3 && y1 - y0 > 1.95 && y1 - y0 < 3.8) { const g = this.ground((u0 + u1) / 2); if (y0 < g + .12 && y0 > g - (o < -.05 ? .75 : .08) && y1 > g + 1.98 && y1 < g + 3.35) leaf(this, 'maybe', u0, u1, Math.max(y0, g), y1, o, c); }
      if (mat === 'plain' && c2 && c2[2] > c2[0] + 8 && c2[1] > c[1] * 1.5) return this.glass(u0, u1, y0, y1, o, HANG.dark); // dark below, sky-coloured above: how the hand-made buildings paint a pane
      if (mat === 'hero' && uv && uv[1] < .01 && uv[2] < .13) leaf(this, 'panel', u0, u1, y0, y1, o, c); // the painted door of heroes.js
      if (mat === 'iron' && uv && u1 - u0 > 1 && y1 - y0 > .9 && Math.abs(uv[1] - SLAT) < 1e-5) leaf(this, 'slat', u0, u1, y0, y1, o, c);
      if (mat === 'hero' && uv && uv[1] > .593) return this.glass(u0, u1, y0, y1, o, hangs(uv, c)); // or they take one of the panes of the picture in heroes.js
      if (mat === 'hero' && uv && uv[0] > .499 && uv[1] > .34 && uv[3] < .594) return this.glass(u0, u1, y0, y1, o, HANG.dark, 0, KIND.bar); // or the strip with the bottles: hung in three windows it was three times the same bar, also in a grocery. Now one room behind them all; where nobody knows the place it is a bar
      if (this.pane && mat === 'plain' && this.bar(u0, u1, y0, y1, o, c)) c = worn(c, y1 - y0 > u1 - u0, u0 + u1 + y0);
      // a plain piece as large as a wall is a wall: plaster, with all that belongs to it
      if (mat === 'plain' && !uv && !c2 && o < .35 && u1 - u0 > 1.5 && y1 - y0 > 1.5 && (u1 - u0) * (y1 - y0) > 14) { mat = 'f_flat_blank'; uv = [u0 / 20, y0 / 14.4, u1 / 20, y1 / 14.4]; c = tint('flat', c); }
      if (TOP < 1e8 && (mat[0] === 'f' && mat[1] === '_' || mat === 'ground' || mat === 'groundb')) { const t = Buildings.sill && Math.abs(Buildings.sill - y1) < .02 ? y1 : Math.max(TOP, y1); if (t - y1 < 25.4) { c2 = damp(c2 || c, y1, t); c = damp(c, y0, t); } } o = settle(lift(o), this.nx, this.nz, this.x * this.nx + this.z * this.nz, this.x * this.tx + this.z * this.tz + u0, u1 - u0, y0, y1, mat === 'text');
      if (mat === 'plain' && !uv && !c2 && c[3] === undefined) { const w = u1 - u0, h = y1 - y0, upright = w < h; if (Math.min(w, h) < .158 && Math.max(w, h) > .35 && Math.max(w, h) > 3 * Math.min(w, h)) { // see bars
        const B = this.b('bars'), at = B.c.length, k = (upright ? 64 : 0) + Math.max(1, Math.min(63, Math.round(Math.min(w, h) / .0025))); B.wall(this.x + this.tx * u0 + this.nx * o, this.z + this.tz * u0 + this.nz * o, this.x + this.tx * u1 + this.nx * o, this.z + this.tz * u1 + this.nz * o, y0, y1, this.nx, 0, this.nz, c); for (let i = 0; i < 4; i++) B.c.a[at + i * 4 + 3] = k + (i > 1 - upright && i < 4 - upright ? 128 : 0); return; } }
      this.b(mat).wall(this.x + this.tx * u0 + this.nx * o, this.z + this.tz * u0 + this.nz * o, this.x + this.tx * u1 + this.nx * o, this.z + this.tz * u1 + this.nz * o, y0, y1, this.nx, 0, this.nz, c, uv, c2 || c); }
    // What kind of place lies behind a pane at the street: Buildings.kinds, from the list of shops. The corner colours are full, so light.js reads it from the upright part of the normal: n / 127, half a degree a step
    // One pane. Panes side by side in one plane, with no more than a post between them, are one window: the same room lies behind them
    // grid: [lights across, up] where the one who draws it knows them; otherwise they are counted by the bars that follow. kind: what the place is if the list of shops doesn't know
    glass(u0, u1, y0, y1, o, hang, grid, kind = 0) {
      const q = settle(lift(o), this.nx, this.nz, this.x * this.nx + this.z * this.nz, this.x * this.tx + this.z * this.tz + u0, u1 - u0, y0, y1), B = this.b('plain'), at = B.c.length;
      B.wall(this.x + this.tx * u0 + this.nx * q, this.z + this.tz * u0 + this.nz * q, this.x + this.tx * u1 + this.nx * q, this.z + this.tz * u1 + this.nz * q, y0, y1, this.nx, (here || kindAt(this.at((u0 + u1) / 2, y0, 0), this.nx, this.nz) || kind) / 127, this.nz, NOTHING);
      let w = this.pane; if (!hang) hang = Buildings.use; const one = { B, at, u0, u1, y0, y1, hang };
      if (!grid && w && !w.grid && Math.abs(w.o - o) < .002 && Math.abs(w.y0 - y0) < .02 && Math.abs(w.y1 - y1) < .02 && Math.abs(w.u1 - u0) < .16 && u1 - w.u0 < 9) { w.all.push(one); w.across.push((w.u1 + u0) / 2); w.u1 = u1; }
      else w = this.pane = { o, u0, u1, y0, y1, all: [one], across: [], up: [], tone: 1, grid };
      if (late && late[1] !== w) Buildings.settled(); late = [this, w];
    }
    // A bar, a post or a rail in front of the glass that was laid last
    bar(u0, u1, y0, y1, o, c) {
      const w = this.pane, W = w.u1 - w.u0, H = w.y1 - w.y0; if (o - w.o > .13 || o <= w.o) return 0; const high = y1 - y0 > H * .45 && u1 - u0 < .16, wide = u1 - u0 > (w.all[0].u1 - w.all[0].u0) * .6 && y1 - y0 < .16; if (high === wide) return 0;
      const m = high ? (u0 + u1) / 2 : (y0 + y1) / 2, a = high ? w.u0 : w.y0, L = high ? w.across : w.up; if (m < a + .11 || m > (high ? w.u1 : w.y1) - .11 || (high ? y0 > w.y1 || y1 < w.y0 : u0 > w.u1 || u1 < w.u0)) return high || wide;
      if (!L.some(v => Math.abs(v - m) < .06)) L.push(m); w.tone = (c[0] + c[1] + c[2]) / 3; w.tone = w.tone < 55 ? 0 : w.tone < 115 ? 1 : w.tone < 185 ? 2 : 3; late = late && late[1] === w ? late : (Buildings.settled(), [this, w]); return 1;
    }
    tell(w) {
      const W = w.u1 - w.u0, H = w.y1 - w.y0, m = (w.u0 + w.u1) / 2, x = this.x + this.tx * m, z = this.z + this.tz * m, bx = Math.round(this.nx * 127), bz = Math.round(this.nz * 127), bl = Math.hypot(bx, bz) /* normals reach the chip in bytes */, off = v => Math.abs(v - Math.floor(v) - .5);
      // evenly spaced bars only. More lights than fit in the number: two or three go together
      const lights = (L, a, l, most, told) => { const n = told || L.length + 1; if (!told && [...L].sort((p, q) => p - q).some((v, i) => Math.abs((v - a) / l * n - i - 1) > .16)) return 1; for (let k = 1; k <= n; k++) if (n % k === 0 && n / k <= most) return n / k; };
      const scale = l => { const v = Math.log2(l) * 9; return off(v + .5) < .25 ? 0 : 1; }; // 0: near a whole step, 1: near a half
      const code = 1 + 4 * ((lights(w.across, w.u0, W, 8, w.grid && w.grid[0]) - 1) * 6 + lights(w.up, w.y0, H, 6, w.grid && w.grid[1]) - 1) + scale(W) * 2 + scale(H);
      let dice = 0, best = 9; for (let i = 0; i < 8; i++) { const e = Math.max(off((x * bz - z * bx) / bl / 1.7 + i / 8), off((w.y0 + w.y1) / 2 / 1.3 + i / 8)); if (e < best) { best = e; dice = i; } }
      const byte = v => Math.round(255 * (v <= .0031308 ? Math.max(0, v) * 12.92 : 1.055 * Math.min(1, v) ** (1 / 2.4) - .055)); // the engine takes colours for sRGB
      for (const { B, at, u0, u1, hang } of w.all) { const a = B.c.a, r0 = byte((u0 - w.u0) / W), r1 = byte((u1 - w.u0) / W); for (let i = 0; i < 4; i++) { const k = at + i * 4; a[k] = i === 1 || i === 2 ? r1 : r0; a[k + 1] = i > 1 ? 255 : 0; a[k + 2] = hang * 32 + w.tone * 8 + dice; a[k + 3] = code; } }
    }
    // The dark in a joint: where one surface meets another, less of the sky gets in. The baked light knows nothing finer than 2 m, so the corner that lies deeper gets it here, in the colour
    // of its two points: k0 at the wall, nothing k1 metres out. Not on what shines by itself (rooms behind shop glass) and not on glass
    joint(mat, k, inner, d) { if (/^text/.test(mat) || mat === 'shop' || d < .015) return; const B = this.b(mat), a = B.c.a, n = B.p.length / 3 - 4; for (const i of inner) for (let q = (n + i) * 4, e = q + 3; q < e; q++) a[q] *= k; }
    // Reveals (from the wall into an opening) run on 4 cm behind the pane and 2 cm before the wall: settle() may move either, and the sky would show in the crack
    up(mat, u0, u1, y, o0, o1, c, uv) { if (o0 < -.03 && o1 > -.12 && mat !== 'iron') { o0 -= .04; o1 = lip(o1); } if (/^f_.*_blank$/.test(mat)) uv = [u0 / 20, .01, u1 / 20, .01 + (o1 - o0) / 14.4]; this.b(mat).quad(this.at(u0, y, o1), this.at(u1, y, o1), this.at(u1, y, o0), this.at(u0, y, o0), c, uv, c, [0, 1, 0]); this.joint(mat, o1 - o0 > .5 ? .82 : .78, [2, 3], o1 - o0); }
    down(mat, u0, u1, y, o0, o1, c, uv) { if (mat === 'plain' && !uv && c[3] === undefined && o0 > -.03 && o1 - o0 > .015 && o1 - o0 < .14 && u1 - u0 > .3) { Buildings.under(this.at(u0, y, o0), this.at(u1, y, o0), this.at(u1, y, o1), this.at(u0, y, o1), this.nx, this.nz, shade(c, .84)); return; } if (o0 < -.03 && o1 > -.12 && mat !== 'iron') { o0 -= .04; o1 = lip(o1); } if (/^f_.*_blank$/.test(mat)) uv = [u0 / 20, .01, u1 / 20, .01 + (o1 - o0) / 14.4]; this.b(mat).quad(this.at(u0, y, o0), this.at(u1, y, o0), this.at(u1, y, o1), this.at(u0, y, o1), c, uv, c, [0, -1, 0]); this.joint(mat, o1 - o0 > .5 ? .8 : .7, [0, 1], o1 - o0); }
    side(mat, u, y0, y1, o0, o1, dir, c, uv) { if (o0 < -.03 && o1 > -.12 && mat !== 'iron') { o0 -= .04; o1 = lip(o1); } if (/^f_.*_blank$/.test(mat)) { const a = uv ? uv[0] : .013; uv = [a, uv ? uv[1] : y0 / 14.4, a + (o1 - o0) / 20, uv ? uv[3] : y1 / 14.4]; } /* bricks and boards keep their size round the corner: the picture of a blank wall is 20 by 14.4 m */ const a = dir > 0 ? o1 : o0, b = dir > 0 ? o0 : o1; if (o1 > o0 && y1 > y0) u += dir * settle(0, this.tx * dir, this.tz * dir, (this.x * this.tx + this.z * this.tz + u) * dir, dir > 0 ? -(this.x * this.nx + this.z * this.nz + o1) : this.x * this.nx + this.z * this.nz + o0, o1 - o0, y0, y1); this.b(mat).quad(this.at(u, y0, a), this.at(u, y0, b), this.at(u, y1, b), this.at(u, y1, a), c, uv, c, [this.tx * dir, 0, this.tz * dir]); this.joint(mat, o1 - o0 > .5 ? .78 : .62, dir > 0 ? [1, 2] : [0, 3], o1 - o0); return u; }
    // block standing off the wall. skip: letters of faces not needed (t top, b bottom, l left, r right, f front). What juts out over the pavement gets its underside all the same:
    // left out, one looked up into it, and through the house
    block(mat, u0, u1, y0, y1, o0, o1, c, skip = '') {
      // where a cheek had to give way to another surface (settle), the rest of the block goes with it, or a slit stands open along the edge
      if (!skip.includes('l')) u0 = this.side(mat, u0, y0, y1, o0, o1, -1, shade(c, .9)); if (!skip.includes('r')) u1 = this.side(mat, u1, y0, y1, o0, o1, 1, shade(c, .9));
      if (!skip.includes('f')) this.rect(mat, u0, u1, y0, y1, o1, c); if (!skip.includes('t')) this.up(mat, u0, u1, y1, o0, o1, shade(c, 1.06)); if (!skip.includes('b') || o1 > .2 && o1 - o0 > .15 && y0 - this.ground((u0 + u1) / 2) > 2) this.down(mat, u0, u1, y0, o0, o1, shade(c, .62));
    }
    // moulding: prof is a list of [o, y] from the bottom outside, over the top, to the inside; e0 and e1 are mitre factors at u = 0 and u = L, null = square end with a cap
    mould(prof, y, c, e0, e1, mat = 'plain') {
      const B = this.b(mat), n = prof.length, L = this.L, q = i => { const [o, h] = prof[i]; return [this.at(e0 === null ? 0 : -o * e0, y + h, o), this.at(e1 === null ? L : L + o * e1, y + h, o)]; };
      for (let i = 0; i < n - 1; i++) { const a = q(i), b = q(i + 1), dy = prof[i + 1][1] - prof[i][1], dx = prof[i + 1][0] - prof[i][0]; if (mat === 'plain' && dx > .02 && dx < .15 && Math.abs(dy) < .002) { Buildings.under(a[0], a[1], b[1], b[0], this.nx, this.nz, shade(c, .66)); continue; } B.quad(a[0], a[1], b[1], b[0], dx > .02 && dy < dx ? shade(c, .66) : dx < -.02 && Math.abs(dy) < .1 ? shade(c, 1.05) : c); }
      if (L > 1.2) for (const [e, u, dir] of [[e0, 0, -1], [e1, L, 1]]) if (e === null) { const N = [this.tx * dir, 0, this.tz * dir], s = prof.map(([o, h]) => B.v(...this.at(u, y + h, o), ...N, 0, 0, shade(c, .92))); for (let i = 1; i < n - 1; i++) dir > 0 ? B.i.push(s[0], s[i + 1], s[i]) : B.i.push(s[0], s[i], s[i + 1]); }
    }
  }
  Buildings.Face = Face;
  const between = (A, B) => new Face(B[0], B[2], A[0], A[2]); // the wall from A (left) to B (right)
  // Two houses that stand wall to wall have a hand's breadth to a pace between them on the map, and the sky shines through from top to bottom. In truth a joint of sheet metal covers it, set back a little
  function closeSlits() {
    const ends = new Map(), key = (x, z) => Math.floor(x) * 4096 + Math.floor(z), DEEP = .12;
    for (const q of Buildings.list) {
      if (q.drop || q.gone || /^(tent|open|fuel|cal|park)$/.test(q.special || '')) continue;
      for (const e of q.b[8]) {
        const F = new Face(e[0] / 100, e[1] / 100, e[2] / 100, e[3] / 100); if (!e[4] || F.L < .4) continue;
        for (const [x, z, s] of [[e[0] / 100, e[1] / 100, 1], [e[2] / 100, e[3] / 100, -1]]) { // s: the way out of the wall at this end, along it
          const P = { q, x, z, F, s }, k = key(x, z); ends.has(k) ? ends.get(k).push(P) : ends.set(k, [P]);
        }
      }
    }
    for (const L of ends.values()) for (const A of L) for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const B of ends.get(key(A.x + i, A.z + j)) || []) {
      if (A.s < 0 || B.s > 0 || A.q === B.q) continue; // each pair once: one wall ends here, the other begins
      const dx = B.x - A.x, dz = B.z - A.z, off = Math.abs(dx * A.F.nx + dz * A.F.nz), out = dx * A.F.tx + dz * A.F.tz, back = dx * B.F.tx + dz * B.F.tz, dist = Math.hypot(dx, dz), face = A.F.nx * B.F.nx + A.F.nz * B.F.nz;
      // no gap along the street, but one front stands a little behind the other, or they meet at a corner that does not quite close: a strip from end to end
      if (dist > .04 && dist < .8 && (face >= .8 ? Math.abs(out) < .04 : face > -.3)) {
        const top = Math.min(A.q.b[3], B.q.b[3]) / 100 - .1, g = City.h(A.x, A.z), k = .05 * (face < .8 ? 0 : dx * A.F.nx + dz * A.F.nz < 0 ? -1 : 1), mx = k * A.F.tx, mz = k * A.F.tz, ex = dx / dist, ez = dz / dist; if (top - g < 2) continue;
        const G = new Face(B.x + mx + ex * .08, B.z + mz + ez * .08, A.x + mx - ex * .02, A.z + mz - ez * .02); G.rect('two', 0, G.L, g - .4, top, 0, [104, 102, 97]); continue;
      }
      if (face < .8) continue; if (out < .04 || back < .04 || off > .8 || out > 1) continue;
      const nx = (A.F.nx + B.F.nx) * DEEP / 2, nz = (A.F.nz + B.F.nz) * DEEP / 2, G = new Face(B.x - nx, B.z - nz, A.x - nx, A.z - nz), g = City.h(A.x, A.z), top = Math.min(A.q.b[3], B.q.b[3]) / 100 - .1; if (G.nx * nx + G.nz * nz < 0 || top - g < 2) continue;
      G.rect('two', -.06, G.L + .06, g - .4, top, 0, [104, 102, 97]);
    }
  }

  // ---------- a run of windows with real reveals. key = pattern_window; rows storeys of height fh from y0; returns the bay layout
  function relief(F, key, u0, u1, y0, rows, fh, wall, o = {}) {
    const mat = 'f_' + key, [pat, win] = key.split('_'), W = BAYS[win], n = o.n && (u1 - u0) / o.n > W * .45 && (u1 - u0) / o.n < W * 1.9 ? o.n : Math.max(1, Math.round((u1 - u0) / W)), bw = (u1 - u0) / n, i0 = o.i0 || 0, j0 = o.j0 || 0, D = o.deep === undefined ? .22 : o.deep, base = o.out || 0;
    const front = tint(pat, wall), span = o.span ? tint(pat, o.span) : shade(front, .97), Y1 = y0 + rows * fh, U = u => ((u - u0) / bw + i0) / 4, V = y => ((y - y0) / fh + j0) / 4, uv = (a, b, c, d) => [U(a), V(c), U(b), V(d)], O = OPENINGS[key];
    const lay = { n, bw, u: i => u0 + (i + .5) * bw, col: i => (i + i0) % 4, y: j => y0 + j * fh };
    if (!O) { F.rect(mat, u0, u1, y0, Y1, base, front, uv(u0, u1, y0, Y1)); // glass wall: flush, with fins or sunshades in front
      if (win === 'curtain' && o.fins) { const m = o.finCol || [150, 155, 158], k = Math.round((u1 - u0) / (bw / 2)); if (o.fins === 1) for (let i = 0; i <= k; i++) { const u = u0 + (u1 - u0) * i / k; F.block('plain', u - .03, u + .03, y0, Y1, base, base + .16, m, 'tb'); } else for (let j = 1; j <= rows; j++) F.block('plain', u0, u1, y0 + j * fh - .12, y0 + j * fh - .04, base, base + .5, m, 'lr'); }
      return lay; }
    const R = Math.min(rows, o.full === undefined ? 6 : o.full), YR = y0 + R * fh; // storeys with depth; above that the flat picture is enough
    const op = i => { const [x, w, y, h] = O[(i + i0) % 4 % O.length], k = bw / W; return [u0 + i * bw + x * k, u0 + i * bw + (x + w) * k, fh * (1 - (y + h) / STOREY), fh * (1 - y / STOREY)]; }; // left, right, sill, head
    if (R < rows) F.rect(mat, u0, u1, YR, Y1, base, front, uv(u0, u1, YR, Y1));
    if (!R) return lay; F.rect(mat, u0, u1, y0, YR, base - D, WHITE, uv(u0, u1, y0, YR));
    const g0y = City.h(F.mx, F.mz), jamb = shade(front, .8), tight = win === 'ribbon', arc = win === 'arched' ? .3 / STOREY * fh : 0;
    // piers, full height
    for (let i = 0; i <= n; i++) {
      let a = i ? op(i - 1)[1] : u0, b = i < n ? op(i)[0] : u1; if (tight) { if (i && i < n) continue; if (!i) b = a + .4; else a = b - .4; }
      F.rect(mat, a, b, y0, YR, base, front, uv(a, b, y0, YR)); if (i) F.side(mat, a, y0, YR, base - D, base, -1, jamb, uv(a, a + .1, y0, YR)); if (i < n) F.side(mat, b, y0, YR, base - D, base, 1, jamb, uv(b - .1, b, y0, YR));
      if (!i && o.end0) F.side(mat, a, y0, YR, base - D, base, -1, jamb, uv(a, a + .1, y0, YR)); if (i === n && o.end1) F.side(mat, b, y0, YR, base - D, base, 1, jamb, uv(b - .1, b, y0, YR)); // the ends of the wall: a strip of it, not all its windows squeezed into 20 cm
    }
    // bands between the storeys, set a little behind the piers
    const same = O.length === 1 || O.every(q => q[2] === O[0][2] && q[3] === O[0][3]), so = base - (o.set || .03);
    for (const g of same ? [[tight ? u0 + .4 : op(0)[0], tight ? u1 - .4 : op(n - 1)[1], 0]] : Array.from({ length: n }, (_, i) => [op(i)[0], op(i)[1], i])) {
      const [, , s, t] = op(g[2]); for (let j = 0; j <= R; j++) {
        const lo = j ? y0 + (j - 1) * fh + t + arc : y0, hi = j < R ? y0 + j * fh + s : YR; Buildings.sill = !tight && j < R ? hi : 0; F.rect(mat, g[0], g[1], lo, hi, so, span, uv(g[0], g[1], lo, hi)); Buildings.sill = 0;
        if (!j || (j === 1 && j < R && y0 < g0y + 1)) F.up(mat, g[0], g[1], hi, base - D, so, shade(span, 1.04), uv(g[0], g[1], hi - .1, hi)); // sills above eye level are never seen if (j && !arc) F.down(mat, g[0], g[1], lo, base - D, so, shade(span, .55), uv(g[0], g[1], lo, lo + .1));
      }
    }
    F.down(mat, u0, u1, YR, base - D, base, shade(front, .6), uv(u0, u1, YR - .1, YR)); // what stands above is flush with the piers: without this the sky shows through over the bands
    // brick arches: the wall between the curve and the spring line
    if (arc) { const B = F.b(mat); for (let j = 0; j < R; j++) for (let i = 0; i < n; i++) { const [a, b, , t] = op(i), Y = y0 + j * fh + t, N = 6, cv = q => { const x = q / N * 2 - 1; return Y + arc * (1 - x * x); }; for (let q = 0; q < N; q++) { const p = a + (b - a) * q / N, r = a + (b - a) * (q + 1) / N, A = [p, cv(q)], E = [r, cv(q + 1)], T = Y + arc, k = B.p.length / 3; for (const [u, y] of [A, E, [r, T], [p, T]]) B.v(...F.at(u, y, so), F.nx, 0, F.nz, U(u), V(y), span); B.i.push(k, k + 1, k + 2, k, k + 2, k + 3); B.quad(F.at(...A, base - D), F.at(...E, base - D), F.at(...E, so), F.at(...A, so), shade(span, .5), uv(p, r, Y, Y + .1)); } } }
    return lay;
  }
  // plain wall with the blank picture at a constant scale, so brick courses stay the right size
  const BLANK = { brick: 'brick_blank', pbrick: 'flat_blank', conc: 'conc_blank', flat: 'flat_blank', panel: 'flat_blank', siding: 'flat_blank', corr: 'corr_blank', glass: 'flat_blank' };
  function plainWall(F, pat, u0, u1, y0, y1, o, wall, dirt = 1, sh = 0) { const key = BLANK[pat] || 'flat_blank', p = key.split('_')[0], c = tint(p, wall); F.rect('f_' + key, u0, u1, y0, y1, o, dirt === 1 ? c : shade(c, dirt), [(u0 + sh) / 20, y0 / 14.4, (u1 + sh) / 20, y1 / 14.4], c);  fixtures(F, u0, u1, y0, y1, o, wall); }
  // a piece of wall and nothing else, in the material it is made of: for the houses made by hand. Slips and strips stay plain
  Buildings.coat = (F, pat, u0, u1, y0, y1, o, wall) => {
    if (u1 - u0 < .01 || y1 - y0 < .01) return;
    if (pat === 'flat' && (u1 - u0 < .3 || y1 - y0 < .3)) { F.rect('plain', u0, u1, y0, y1, o, wall); return; }
    const c = tint(pat, wall); F.rect('f_' + pat + '_blank', u0, u1, y0, y1, o, c, [u0 / 20, y0 / 14.4, u1 / 20, y1 / 14.4], c);
  };
  // the foot of an opening, d deep. Before a door that is a step of stone, down to the pavement, never a strip of painted wall
  Buildings.foot = (F, a, b, y, d, o, c) => {
    const low = Math.min(F.ground(a), F.ground(b)); if (y > Math.max(F.ground(a), F.ground(b)) + .3 || y < low - .1) { F.up('plain', a, b, y, -d, o, c); return; }
    F.up('plain', a, b, y, -d, o + .02, [124, 120, 112]); if (y > low + .01) F.rect('plain', a, b, low - .1, y, o + .02, [116, 112, 104]);
  };
  // a rolling shutter: slats of 7.5 cm, eight to a strip of the picture; the last strip is cut, not squeezed
  Buildings.shutter = (F, a, b, y0, y1, o, c, up = 0) => { // up: how far it is rolled up, 0 to 1
    leaf(F, 'slat', a, b, y0, y1, o, c, up);
    const [u0, v0, u1, v1] = rowUv('slat', 0, b - a);
    for (let y = y1; y > y0 + .01; y -= .6) { const low = Math.max(y0, y - .6); F.rect('iron', a, b, low, y, o, c, [u0, v1 - (v1 - v0) * (y - low) / .6, u1, v1]); }
  };
  // what hangs on a big bare wall: a downpipe, a meter box with its conduit, a lamp, a camera, a louvre. Kept to the ends and off the shopfronts. GUESS, all of it
  function fixtures(F, u0, u1, y0, y1, o, wall, force) {
    const w = u1 - u0; if (!force && (w < 5 || o > .1 || !prime(F))) return; const m = (u0 + u1) / 2, g = F.ground(m); if (y0 > g + .6 || y1 - g < 4.6) return; const r = stream(F.mx * 3.1 + F.mz * 7.7 + u0 * 11), B = F.b('plain'), s = force || r() < .5 ? 1 : -1, end = s > 0 ? u0 : u1, U = d => end + s * d, top = Math.min(y1 - .15, g + 14), pc = r() < .6 ? shade(wall, .86) : [128, 130, 130], line = (a, b, rr, c, n = 5) => K.cyl(B, F.at(a[0], a[1], o + a[2]), F.at(b[0], b[1], o + b[2]), rr, rr, n, c, false);
    const free = u => { const p = F.at(u, 0, 0); return !(d0.shops || []).some(q => Math.hypot(q[0] / 100 - p[0], q[1] / 100 - p[2]) < q[3] / 200 + .7); }; if (!free(U(.5)) || !free(U(1.7))) return;
    line([U(.42), g + .12, .07], [U(.42), top, .07], .052, pc, 6); F.block('plain', U(.42) - .14, U(.42) + .14, top - .02, top + .2, o, o + .2, pc); for (let y = g + 1.6; y < top; y += 3) F.block('plain', U(.42) - .08, U(.42) + .08, y, y + .04, o, o + .125, shade(pc, .8), 'lr'); // downpipe with its hopper
    const by = g + 1.15 + r() * .3, bx = U(1.05), grey = [146, 149, 148]; F.block('plain', bx - .2, bx + .2, by, by + .62, o, o + .17, grey, 'b'); F.rect('plain', bx - .13, bx + .13, by + .3, by + .52, o + .173, [70, 74, 76]); if (r() < .6) F.block('plain', U(1.5) - .12, U(1.5) + .12, by + .1, by + .46, o, o + .11, shade(grey, .9), 'b');
    const ly = Math.min(y1 - .6, g + 4.1 + r() * .5); line([bx, by + .6, .04], [bx, ly, .04], .016, shade(grey, .92), 4); const lx = Math.min(u1 - .6, Math.max(u0 + .6, U(1.05 + Math.min(w * .4, 3.4)))); if (free(lx)) { line([bx, ly, .04], [lx, ly, .04], .016, shade(grey, .92), 4); F.block('plain', lx - .15, lx + .15, ly - .1, ly + .1, o, o + .16, [52, 54, 56], 'b'); F.down('plain', lx - .13, lx + .13, ly - .1, o + .02, o + .15, [226, 226, 214]); }
    if (r() < .55) { const cx = U(.85), cy = g + 3.55; F.block('plain', cx - .05, cx + .05, cy, cy + .1, o, o + .22, [222, 224, 224], 'b'); K.cyl(B, F.at(cx, cy, o + .22), F.at(cx, cy - .11, o + .22), .075, .045, 6, [38, 40, 42]); } // camera under its bracket
    if (w > 8 && r() < .7) { const vx = U(w * (.55 + r() * .25)), vy = g + 3.0 + r() * 1.2; if (free(vx)) { F.block('plain', vx - .5, vx + .5, vy, vy + .7, o, o + .05, shade(wall, .72), 'f'); F.rect('iron', vx - .46, vx + .46, vy + .04, vy + .66, o + .052, shade(wall, .8), rowUv('louvre', 0, .92)); } }
  }

  // ---------- street level: bays of doors, sash, roll-ups between the shopfronts that shops.js draws
  // where people and cars come out: for lived.js and clutter.js. The middle of each door of the street level, on the line of the wall
  // Every door leaf and every shutter, wherever it is drawn: walls.js gives those that can be seen from a street their relief. [the wall as a line, kind, left, right, foot, head, how far out, colour]
  function leaf(F, kind, a, b, y0, y1, o, c, up = 0) { if (Buildings.leaves) Buildings.leaves.push({ x: F.x, z: F.z, tx: F.tx, tz: F.tz, nx: F.nx, nz: F.nz, kind, a, b, y0, y1, o, c, up }); }
  Buildings.leaf = leaf;
  const DOOR = { roll: [8.42, 3.16], entry: [.55, 2.5], door: [14.3, 1.0], util: [14.3, 1.0] };
  function door(F, name, a, b, g, top, s, open) { // s: how much taller than drawn, open: one looks in
    if (!DOOR[name]) return;
    const M = MODULES[name], [x, w] = DOOR[name], k = (b - a) / M.w, p = F.put(a + (x + w / 2 - M.x) * k, g, 0);
    Buildings.doors.push({ kind: name, x: p[0], z: p[2], nx: F.nx, nz: F.nz, w: w * k, y: g, h: Math.min(3.1, top - g), s, open });
  }
  function module(F, name, a, b, top, g, wall, mat, flat) {

    const M = MODULES[name], k = (b - a) / M.w, s = Math.min(1.08, (top - g) / GROUND_F), U = x => a + (x - M.x) * k, Y = y => g + (GROUND_F - y) * s, y0 = g - (GROUND_H - GROUND_F) * s, y1 = Y(0), c = tint(mat === 'groundb' ? 'brick' : 'flat', wall), lo = shade(c, .9);
    const uv = (x0, x1, t0, t1) => [x0 / GROUND_W, 1 - t0 / GROUND_H, x1 / GROUND_W, 1 - t1 / GROUND_H], R = (x0, x1, t0, t1, o, q, q2) => F.rect(mat, U(x0), U(x1), Y(t0), Y(t1), o, q, uv(x0, x1, t0, t1), q2);
    const dice = Math.sin(F.at((a + b) / 2, 0, 0)[0] * 12.9898 + F.at((a + b) / 2, 0, 0)[2] * 78.233) * 43758.5453, room = name === 'roll' && dice - Math.floor(dice) < OPEN_DOORS ? roomFor(F, U(M.holes[0][0]), U(M.holes[0][0] + M.holes[0][1]), g) : 0; door(F, name, a, b, g, top, s, room > 0);
    if (flat && name === 'sash') { R(M.x, M.x + M.w, GROUND_H, 0, 0, lo, c); return top - y1 > .02 ? y1 : top; }
    let x = M.x; for (const [hx, hw, hy, hh, hd] of M.holes) {
      const e = hh ? hy + hh : GROUND_H, r = hx + hw, D = hd || M.deep; R(x, hx, GROUND_H, 0, 0, lo, c); R(hx, r, hy, 0, 0, c); if (hh) R(hx, r, GROUND_H, e, 0, lo, c); x = r;
      if (room) { garage(F, (U(hx) + U(r)) / 2, U(r) - U(hx), g, Y(hy), { d: D - .1, up: .45 + (dice * 7 - Math.floor(dice * 7)) * .5, c: [146, 148, 148], fr: [92, 95, 96], rv: shade(wall, .95), room }); F.rect('plain', U(hx), U(r), y0, g - .02, .02, [116, 112, 104]); continue; }
      R(hx, r, e, hy, -D, WHITE);
      F.side(mat, U(hx), Y(e), Y(hy), -D, 0, 1, shade(c, .74), uv(M.x + .02, M.x + .3, e, hy)); F.side(mat, U(r), Y(e), Y(hy), -D, 0, -1, shade(c, .74), uv(M.x + .02, M.x + .3, e, hy)); F.down('plain', U(hx), U(r), Y(hy), -D, 0, shade(wall, .4)); if (hh) { F.up('plain', U(hx), U(r), Y(e), -D, .05, shade(wall, .95)); continue; }
      Buildings.foot(F, U(hx), U(r), g + .02, D, 0, [120, 118, 112]); leaf(F, name === 'roll' ? 'slat' : name === 'entry' ? 'entry' : 'leaf', U(hx), U(r), g + .02, Y(hy), -D, name === 'roll' ? [150, 152, 152] : name === 'entry' ? null : [104, 110, 110]);
    }
    R(x, M.x + M.w, GROUND_H, 0, 0, lo, c); if (top - y1 > .02) return y1; return top;
  }
  // One rolling door in seven stands open, if there is room for a room behind it: how deep it may be before it meets the other side of the house
  const OPEN_DOORS = .15; let own = null;
  function roomFor(F, a, b, g) {
    if (!own) return 0; const inside = (x, z) => { let c = false; for (const e of own) { const ax = e[0] / 100, az = e[1] / 100, bx = e[2] / 100, bz = e[3] / 100; if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) c = !c; } return c; };
    for (const D of [7, 5.6, 4.4]) if ([a - .2, (a + b) / 2, b + .2].every(u => [D * .3, D * .6, D + 1].every(o => { const p = F.put(u, g, -o); return inside(p[0], p[2]); }))) return D - .5; return 0;
  }
  // A garage: steel frame set back in the opening, box and rails of the rolling door, the door itself, and behind it, as far as it stands open (share `up`), the room: floor, walls, beams, lamps, a way on at the back
  function garage(F, u, w, y, top, { d = .5, up = .5, c = [122, 126, 128], fr = [70, 74, 76], rv = fr, room = 7 } = {}) {
    const P = 'plain', a = u - w / 2, b = u + w / 2, A = a + .14, Z = b - .14, t = top - .42, foot = y + (t - y) * up, D = -d - room, g = [66, 66, 64], dk = f => shade(g, f); F.side(P, a, y - .4, top, -d, 0, 1, shade(rv, .85)); F.side(P, b, y - .4, top, -d, 0, -1, shade(rv, .85)); F.down(P, a, b, top, -d, 0, shade(rv, .55)); F.up(P, a, b, y - .02, D, .02, [104, 102, 97]);
    F.block(P, a, A, y - .3, t, -d - .16, -d + .06, fr, 'tbl'); F.block(P, Z, b, y - .3, t, -d - .16, -d + .06, fr, 'tbr'); F.block(P, a, b, t, top, -d - .2, -d + .12, shade(fr, 1.12), 'tlr');
    Buildings.shutter(F, A, Z, foot, t, -d - .06, c, up < .05 ? 0 : up); F.block(P, A, Z, foot - .1, foot, -d - .08, -d - .01, shade(fr, .8), 'tlr'); if (up < .05) return; { const p = F.put(u, y, -d - .17); if (Buildings.rooms) Buildings.rooms.push({ x: p[0], z: p[2], tx: F.tx, tz: F.tz, nx: F.nx, nz: F.nz, w: w / 2 + .05, d: room }); }
    F.side(P, a, y - .3, t, D, -d - .16, 1, dk(1.1)); F.side(P, b, y - .3, t, D, -d - .16, -1, dk(1)); F.down(P, a, b, t, D, -d - .16, dk(.75)); F.rect(P, a, b, y - .3, t, D, dk(.9)); F.rect(P, a, b, y, y + 1.1, D + .03, dk(.7)); F.rect(P, u - w * .1, u + w * .3, y, y + 2.2, D + .06, [22, 23, 25]); F.rect(P, u - w * .1, u + w * .3, y + 2.2, y + 2.32, D + .07, [150, 128, 52]);
    for (const k of [.3, .62, .9]) { const o = -d - room * k; F.block(P, a + .02, b - .02, t - .3, t - .02, o - .12, o + .12, dk(.85), 'tlr'); F.block(P, u - .7, u + .7, t - .37, t - .31, o - .06, o + .06, [226, 228, 214], 'tlr'); } for (const s of [a + .02, b - .3]) F.block(P, s, s + .28, y, t - .3, -d - room * .62 - .14, -d - room * .62 + .14, [120, 112, 70], 'tb');
  }
  Buildings.garage = garage;
  function streetLevel(F, S, yb, zones, r) {
    const mat = S.gmat || 'ground', L = F.L, wall = S.base, blank = (a, b) => { if (b - a < .02) return; const g = Math.min(F.ground(a), F.ground(b)); plainWall(F, S.gmat ? 'brick' : S.pat === 'brick' ? 'conc' : S.pat, a, b, g - .5, yb, 0, wall, .86); };
    let u = 0, first = true, prev = ''; const runs = []; for (const [a, b] of zones) { if (a > u) runs.push([u, a]); blank(Math.max(u, a), Math.min(L, b)); u = Math.max(u, b); } if (u < L) runs.push([u, L]);
    const long = runs.slice().sort((p, q) => q[1] - q[0] - p[1] + p[0])[0];
    for (const [a, b] of runs) {
      const w = b - a; if (w < 1.7) { blank(a, b); continue; } if (w < 3.1) { const m = (a + b) / 2, g = F.ground(m), t = module(F, 'door', m - .68, m + .68, yb, g, wall, mat); blank(a, m - .68); blank(m + .68, b); if (yb - t > .02) plainWall(F, S.pat, m - .68, m + .68, t, yb, 0, wall); continue; }
      const n = Math.max(1, Math.round(w / 4.1)), bw = w / n, door = long && long[0] === a ? (S.entry === undefined ? Math.floor(n * (.25 + r() * .5)) : S.entry) : -1;
      for (let i = 0; i < n; i++) {
        const p = a + i * bw, q = p + bw, g = F.ground(p + bw / 2); let name = (S.entryU !== undefined ? S.entryU >= p && S.entryU < q : i === door) ? 'entry' : S.mods[(r() * S.mods.length) | 0]; if (name === 'roll' && prev === 'roll' && r() < .5) name = 'sash'; prev = name;
        const t = module(F, name, p, q, yb, g, wall, mat, S.lane); if (yb - t > .02) plainWall(F, S.pat === 'brick' && !S.gmat ? 'conc' : S.pat, p, q, t, yb, 0, wall);
        if (name === 'entry' && S.canopy && first) { first = false; canopy(F, p + .2, q - 1, g + 3.12, S.canopy, S.metal, r); }
      }
    }
  }
  function canopy(F, a, b, y, kind, col, r) {
    if (kind === 1) { F.block('plain', a, b, y, y + .14, 0, 1.35, col); for (const u of [a + .25, b - .25]) K.cyl(F.b('plain'), F.at(u, y + 1.3, .02), F.at(u, y + .14, 1.2), .018, .018, 4, shade(col, .8), false); } // steel plate hung on rods
    else { const m = (a + b) / 2, w = (b - a) / 2, B = F.b('two'), n = 16, P = (i, o) => { const t = Math.PI * i / n; return F.at(m - Math.cos(t) * w, y + Math.sin(t) * .55 * (o ? .5 : 1), o); }; for (let i = 0; i < n; i++) B.quad(P(i, 1.1), P(i + 1, 1.1), P(i + 1, .02), P(i, .02), col); } // fabric hood
  }
  // ================= surveyed buildings: d.site.buildings =================
  // record: { id, wall, trim, material, floors, floor_h, roof: [{ p, top, kind, c, parapet }], front: [{ edge, windows, bays, balconies, entrance, ground, awning }], features }, metres, top above ground
  const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const areaOf = P => { let a = 0; P.forEach((p, i) => { const q = P[(i + 1) % P.length]; a += p[0] * q[1] - q[0] * p[1]; }); return a / 2; };
  const clean = P => { const O = []; for (const p of P) { const l = O[O.length - 1]; if (!l || Math.hypot(l[0] - p[0], l[1] - p[1]) > .05) O.push([+p[0], +p[1]]); } while (O.length > 3 && Math.hypot(O[0][0] - O[O.length - 1][0], O[0][1] - O[O.length - 1][1]) < .05) O.pop(); return areaOf(O) < 0 ? O.reverse() : O; }; // same winding as d.b outlines
  // ear clipping; triangles wound to face up, as in d.b
  function ears(P) { const I = P.map((_, i) => i), T = []; let guard = 0; while (I.length > 3 && guard++ < 900) { let hit = false; for (let i = 0; i < I.length; i++) { const a = I[(i + I.length - 1) % I.length], b = I[i], c = I[(i + 1) % I.length]; if (cross(P[a], P[b], P[c]) <= 1e-6) continue; if (I.some(k => k !== a && k !== b && k !== c && cross(P[a], P[b], P[k]) >= 0 && cross(P[b], P[c], P[k]) >= 0 && cross(P[c], P[a], P[k]) >= 0)) continue; T.push(a, c, b); I.splice(i, 1); hit = true; break; } if (!hit) break; } if (I.length === 3) T.push(I[0], I[2], I[1]); return T; }
  const holds = (P, x, z) => { let c = false; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
  // smallest rectangle round a polygon: centre, half length, half width, unit vector along the length
  function boxOf(P) { let best; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < .3) continue; const u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; let s0 = 1e9, s1 = -1e9, t0 = 1e9, t1 = -1e9; for (const p of P) { const s = p[0] * u[0] + p[1] * u[1], t = -p[0] * u[1] + p[1] * u[0]; s0 = Math.min(s0, s); s1 = Math.max(s1, s); t0 = Math.min(t0, t); t1 = Math.max(t1, t); } const A = (s1 - s0) * (t1 - t0); if (!best || A < best.A) { const s = (s0 + s1) / 2, t = (t0 + t1) / 2, c = [s * u[0] - t * u[1], s * u[1] + t * u[0]]; best = s1 - s0 >= t1 - t0 ? { A, c, l: (s1 - s0) / 2, w: (t1 - t0) / 2, u } : { A, c, l: (t1 - t0) / 2, w: (s1 - s0) / 2, u: [-u[1], u[0]] }; } } return best; }
  // pitched roof over a rectangle. kind hip or gable; tile picture for clay and slate alike, tinted
  function pitched(R, y, kind, c, rise, eave = .55) {
    const { c: m, u } = R, l = R.l + eave, w = R.w + eave, v = [-u[1], u[0]], q = (a, b, h) => [m[0] + u[0] * a + v[0] * b, y + h, m[1] + u[1] * a + v[1] * b], B = buf('iron', ...m), D = buf('plain', ...m), h = rise || w * .42, r = kind === 'gable' ? l : Math.max(0, l - w), uv = (a, s) => [0, 1 - ROW.tile[1] / AT, a / 2, 1 - ROW.tile[1] / AT + .125 * Math.min(1, s / 2.6)], s = Math.hypot(w, h);
    B.quad(q(l, -w, 0), q(-l, -w, 0), q(-r, 0, h), q(r, 0, h), c, uv(l, s)); B.quad(q(-l, w, 0), q(l, w, 0), q(r, 0, h), q(-r, 0, h), c, uv(l, s));
    if (kind === 'gable') for (const e of [-1, 1]) { const a = q(e * (l - eave), -w + eave, 0), b = q(e * (l - eave), w - eave, 0), t = q(e * (l - eave), 0, h * (1 - eave / w)); buf('two', ...m).quad(a, b, t, t, [206, 200, 188]); } else { B.quad(q(-l, -w, 0), q(-l, w, 0), q(-r, 0, h), q(-r, 0, h), c, uv(w, s)); B.quad(q(l, w, 0), q(l, -w, 0), q(r, 0, h), q(r, 0, h), c, uv(w, s)); }
    const E = [q(-l, -w, 0), q(-l, w, 0), q(l, w, 0), q(l, -w, 0)], dn = p => [p[0], p[1] - .22, p[2]], f = shade(c, .55); for (let i = 0; i < 4; i++) D.quad(dn(E[i]), dn(E[(i + 1) % 4]), E[(i + 1) % 4], E[i], f); D.quad(dn(E[3]), dn(E[2]), dn(E[1]), dn(E[0]), shade(f, .8));
  }
  const pitch = w => Math.min(4.6, w * .42); // rise of a hip or gable w metres from eave to ridge
  function roofForm(kind, P, y, c, high, rise) {
    const R = boxOf(P); if (!R) return; const { c: m, l, w, u } = R, v = [-u[1], u[0]], q = (a, b, h) => [m[0] + u[0] * a + v[0] * b, y + h, m[1] + u[1] * a + v[1] * b], X = buf('two', ...m);
    if (areaOf(P) < l * w * 4 * .7) { const T = ears(P), B = buf('iron', ...m), o = B.p.length / 3; for (const p of P) B.v(p[0], y + .5, p[1], 0, 1, 0, p[0] / 4, 1 - (ROW.tile[0] + 40) / AT, c); for (const i of T) B.i.push(o + i); ring(P).forEach(F => F.rect('plain', 0, F.L, y - .1, y + .5, .02, shade(c, .8))); return; } // odd outlines: a plain slab in the roof colour
    if (kind === 'hip' || kind === 'gable') return pitched(R, y, kind, c, rise || pitch(w));
    if (kind === 'shed') { X.quad(q(-l, w, 0), q(l, w, 0), q(l, -w, w * .35), q(-l, -w, w * .35), c); X.quad(q(l, -w, 0), q(-l, -w, 0), q(-l, -w, w * .35), q(l, -w, w * .35), shade(c, .8)); for (const e of [-1, 1]) X.quad(q(e * l, w, 0), q(e * l, -w, 0), q(e * l, -w, w * .35), q(e * l, -w, w * .35), shade(c, .85)); }
    if (kind === 'barrel') { const N = 10; for (let i = 0; i < N; i++) { const p = Math.PI * i / N, r = Math.PI * (i + 1) / N, h = high || w * .5; X.quad(q(-l, Math.cos(p) * w, Math.sin(p) * h), q(l, Math.cos(p) * w, Math.sin(p) * h), q(l, Math.cos(r) * w, Math.sin(r) * h), q(-l, Math.cos(r) * w, Math.sin(r) * h), c); for (const e of [-1, 1]) X.quad(q(e * l, Math.cos(p) * w, 0), q(e * l, Math.cos(r) * w, 0), q(e * l, Math.cos(r) * w, Math.sin(r) * h), q(e * l, Math.cos(p) * w, Math.sin(p) * h), shade(c, .8)); } }
    if (kind === 'sawtooth') { const n = Math.max(2, Math.round(l * 2 / 5.5)), d = l * 2 / n, h = Math.min(2.6, d * .45); for (let i = 0; i < n; i++) { const a = -l + i * d; X.quad(q(a, -w, 0), q(a, w, 0), q(a, w, h), q(a, -w, h), [104, 122, 128]); X.quad(q(a, -w, h), q(a, w, h), q(a + d, w, 0), q(a + d, -w, 0), c); for (const e of [-1, 1]) X.quad(q(a, e * w, 0), q(a + d, e * w, 0), q(a, e * w, h), q(a, e * w, h), shade(c, .8)); } }
  }
  // A hall of white membrane over arches of aluminium. ASSUMED, as such halls are sold: an arch every 4.5 m shows as a ridge, a weld between two of them, a grey rail of ballast along the foot, and at each end two posts, a steel double door under a hood and a louvre
  function hall(P, y, h) {
    const c = [236, 239, 242], R = boxOf(P); roofForm('barrel', P, y, c, h); if (!R || areaOf(P) < R.l * R.w * 4 * .7) return; const { c: m, l, w, u } = R, v = [-u[1], u[0]], q = (a, b, t) => [m[0] + u[0] * a + v[0] * b, y + t, m[1] + u[1] * a + v[1] * b], X = buf('two', ...m), N = 10, n = Math.max(2, Math.round(l * 2 / 4.5));
    const band = (a, wide, out, col) => { for (let i = 0; i < N; i++) { const p = Math.PI * i / N, r = Math.PI * (i + 1) / N, W = w + out, H = h + out; X.quad(q(a - wide, Math.cos(p) * W, Math.sin(p) * H), q(a + wide, Math.cos(p) * W, Math.sin(p) * H), q(a + wide, Math.cos(r) * W, Math.sin(r) * H), q(a - wide, Math.cos(r) * W, Math.sin(r) * H), col); } };
    for (let i = 0; i <= n; i++) { const a = -l + 2 * l * i / n; band(Math.min(l - .1, Math.max(.1 - l, a)), .09, .05, shade(c, .84)); if (i < n) band(a + l / n, .02, .03, shade(c, .90)); }
    for (const e of [-1, 1]) X.quad(q(-l, e * (w + .16), -.3), q(l, e * (w + .16), -.3), q(l, e * (w + .16), .34), q(-l, e * (w + .16), .34), [138, 141, 143]), X.quad(q(-l, e * (w + .16), .34), q(l, e * (w + .16), .34), q(l, e * (w - .2), .34), q(-l, e * (w - .2), .34), [160, 163, 165]);
    for (const e of [-1, 1]) { const at = (b0, b1, t0, t1, o, col) => X.quad(q(e * (l + o), b0, t0), q(e * (l + o), b1, t0), q(e * (l + o), b1, t1), q(e * (l + o), b0, t1), col), top = b => h * Math.sqrt(Math.max(0, 1 - (b / w) ** 2)) - .05;
      at(-w + .1, w - .1, -.3, .3, .05, [138, 141, 143]); for (const b of [-w * .5, w * .5]) at(b - .07, b + .07, .3, top(b), .04, shade(c, .72)); at(-1.12, 1.12, -.1, 2.42, .05, [120, 124, 127]); for (const s of [-1, 1]) at(s * .53 - .49, s * .53 + .49, -.05, 2.3, .075, [92, 97, 101]); at(-.03, .03, .95, 1.15, .095, [190, 192, 193]);
      X.quad(q(e * l, -1.4, 2.62), q(e * l, 1.4, 2.62), q(e * (l + 1.05), 1.4, 2.5), q(e * (l + 1.05), -1.4, 2.5), [172, 176, 179]); if (h > 4.4) { const t = h - 1.5; at(-.55, .55, t - .5, t + .5, .05, [150, 154, 157]); for (let k = 0; k < 5; k++) at(-.48, .48, t - .42 + k * .18, t - .33 + k * .18, .07, [104, 108, 111]); } }
  }
  // read what a surveyor wrote about one front into numbers the builder understands
  const DIR = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0], ne: [.7, -.7], nw: [-.7, -.7], se: [.7, .7], sw: [-.7, .7] };
  const blind = t => !t || /not visible|not seen|not separately|^rhythm repeats/i.test(t), hexOk = t => /^#[0-9a-f]{6}/i.test(t || ''), vague = r => !hexOk(r.wall) || /aerial only|not visible|not seen/i.test(r.material || '');
  // two surveyors may have covered one building: take facade facts from the one who saw it, the roof with more parts, and all fronts
  const mergeRec = (a, b) => { if (!a) return b; const hi = vague(a) && !vague(b) ? b : a, lo = hi === a ? b : a, o = { ...lo, ...hi }; for (const k of ['wall', 'trim']) if (!hexOk(hi[k])) o[k] = lo[k]; o.roof = (b.roof || []).length > (a.roof || []).length ? b.roof : a.roof; o.front = [...(hi.front || []), ...(lo.front || [])]; o.look = (hi.look || '') + ' ' + (lo.look || ''); return o; };
  function frontOf(rec, F) {
    let best = null, d = .72; for (const f of rec.front || []) { const v = DIR[String(f.edge || '').toLowerCase()], k = v ? v[0] * F.nx + v[1] * F.nz : 0, sc = k + (blind(f.windows) ? 0 : .5); if (k > .72 && sc > d) { best = f; d = sc; } } if (!best) return null;
    const t = String(best.windows || '').toLowerCase(), b = String(best.balconies || '').toLowerCase(), g = String(best.ground || '').toLowerCase(), o = { n: +best.bays > 1 && +best.bays < 40 ? +best.bays : 0, entrance: Array.isArray(best.entrance) ? best.entrance : null };
    o.win = /^(none|blank|no windows)/.test(t) ? 'blank' : /curtain|glass wall|all glass|fully glazed|storefront glazing/.test(t) ? 'curtain' : /ribbon|continuous|strip window|window band/.test(t) ? 'ribbon' : /arch/.test(t) ? 'arched' : /multi-pane|industrial|steel sash|steel-sash|grid/.test(t) ? 'grid' : t && !/not visible/.test(t) ? 'punched' : ''; o.bay = /bay window|projecting bay|angled bay|bay stack|oriel|glass bays|three-sided|glazed bays/.test(t); if (/^rhythm repeats/.test(t)) { o.win = ''; o.n = 0; o.bay = false; }
    o.balc = /project/.test(b) ? 'out' : /recess|inset/.test(b) ? 'in' : /juliet|french/.test(b) ? 'thin' : /none|not visible|^$/.test(b) ? '' : 'out'; o.awn = best.awning && !/none|not visible/i.test(best.awning); o.mods = /garage|roll-up|roll up|loading|door/.test(g) && /garage|roll|loading/.test(g) ? ['roll', 'roll', 'sash'] : /shop|retail|storefront|glaz|lobby|glass/.test(g) ? ['sash', 'sash', 'sash', 'sash', 'util'] : /blank|solid|wall/.test(g) ? ['util', 'util', 'sash'] : null; return o;
  }

  // ---------- read off the aerial photo by hand (USGS, corrected for lean). SOURCED positions; heights above the roof line GUESS
  // Bayside Village: grey-green hipped towers [x, z, side]; Delancey Street: terracotta hips [x, z, side]; 2 Townsend: pale metal pyramids
  const HAND = {
    W018: { c: [134, 156, 156], up: 1.3, t: [[571.5, -82.6, 10.5], [633.4, -82.9, 9.5], [571.5, -131.8, 9.5]] }, W041: { c: [134, 156, 156], up: 1.3, t: [[635, -131.5, 7.5], [597, -120.6, 7.5]] },
    W016: { c: [134, 156, 156], up: 1.3, t: [[692, -82, 10.5], [651.3, -134, 7.5], [724.6, -84.4, 5.2], [720, -90, 4]] }, W020: { c: [134, 156, 156], up: 1.3, t: [[631, -170.6, 8.2], [631.3, -155.4, 7.2], [640, -163.6, 8.6]] },
    W022: { c: [134, 156, 156], up: 1.3, t: [[658, -197.5, 7.6], [670.4, -196.4, 7.8], [663.4, -188.4, 8.6]] }, W042: { c: [134, 156, 156], up: 1.3, t: [[702.9, -173.8, 7.8], [714.6, -212.6, 7.4]] },
    W017: { c: [134, 156, 156], up: 1.3, t: [[707.4, -238, 8.8], [752.6, -237.4, 9.2], [751.4, -176.6, 9.2]] }, W015: { c: [134, 156, 156], up: 1.3, t: [[700.8, -156.8, 8.2], [752.6, -117.3, 10.5], [751.4, -85, 4.8], [755, -81.4, 4.8]] },
    W027: { c: [128, 150, 150], up: 2.6, t: [[616.6, -211.4, 16.5]] },
    W026: { c: [206, 146, 118], up: .35, rise: 2.3, t: [595, 603.8, 611.6, 619.9, 627.2, 636, 643.5, 652, 659.6, 666.4].map(x => [x, -47.2, 7.1]).concat([[596, -34.8, 7.4], [611.2, -31.4, 7.1], [621, -31.4, 7.1], [628.3, -31.4, 7.1], [636.6, -31.4, 7.1], [643.6, -31.4, 7.1], [652.6, -31.4, 7.1], [659.2, -35, 7.2]]) },
    W029: { c: [206, 146, 118], up: .35, rise: 2.3, t: [-21, -13, -5.8, 3, 10, 18.6, 27.2].map(z => [569.2, z, 7.1]).concat([[580, -21, 7.2], [578.6, 40.8, 7], [571, 40.8, 7]], [-5.4, 4.4, 11.8, 19.2, 28.4].map(z => [581.8, z, 7.1])) },
    W012: { c: [184, 132, 108], up: .35, rise: 2.4, yaw: .7, t: [[686, -16.4, 8], [677.4, -8.9, 8], [672.8, -4.4, 8], [665.3, 3.2, 8], [659.2, 7.9, 8], [653, 14.4, 8], [661, -16.9, 7.4], [656.4, -10.8, 7.4], [649.5, -4.2, 7.4], [635.5, 28.4, 8], [629.4, 32, 8], [624.4, 38, 8], [618.2, 43, 8], [612.6, 48.8, 8], [624.4, 16, 7.4], [620.4, 20.8, 7.4], [614.2, 25.6, 7.4], [608.2, 30.4, 7.4], [602, 37.6, 7.4]] },
    W023: { c: [232, 234, 236], up: 1, rise: 2, t: [[488.5, 114.2, 7.2], [503, 114.2, 7.2], [517.3, 114.2, 7.2], [537, 77, 7.2], [537, 95, 7.2]] }, W005: { c: [232, 234, 236], up: 1, rise: 2, t: [[425.3, 113.6, 7.2], [440, 113.6, 7.2]] },
    W002: { c: [226, 229, 232], up: 2.6, rise: 3.4, t: [[399, 86.6, 10.5]] }, W037: { c: [226, 229, 232], up: 2.6, rise: 3.4, t: [[484.4, 73.4, 10]] },
  };
  function handRoof(id, T, wall, inside) { const h = HAND[id]; if (!h) return; for (const [x, z, s] of h.t) { if (!inside(x, z)) continue; const a = h.yaw || 0, u = [Math.cos(a), -Math.sin(a)], R = { c: [x, z], l: s / 2 - .4, w: s / 2 - .4, u }; K.box(buf('plain', x, z), x, T - .1, z, s - .8, h.up + .1, s - .8, a, shade(wall, .97)); pitched(R, T + h.up, 'hip', h.c, h.rise || s * .24, h.rise ? .75 : .5); } }

  // turn a surveyed roof into blocks that go through the ordinary builder, each with its own height. Where one part covers the whole
  // outline the outline is kept (it is the more exact line) and only the parts above it are added
  function splitBySurvey(q, rec) {
    const parts = (rec.roof || []).filter(p => p.p && p.p.length > 2 && +p.top > 1).map(p => ({ ...p, P: clean(p.p) })).filter(p => areaOf(p.P) > 6); if (!parts.length) return null;
    const g = Number.isFinite(rec.base) ? rec.base : City.h(...q.c), form = p => /hip|gable|barrel|sawtooth|shed/.test(p.kind || ''), wallTop = p => g + (form(p) ? (+p.eave > 1 ? +p.eave : +p.top - pitch((boxOf(p.P) || { w: 4 }).w)) : +p.top), mid = P => { const T = ears(P); let b = 0, r = P[0]; for (let i = 0; i < T.length; i += 3) { const [a, c, d] = [P[T[i]], P[T[i + 1]], P[T[i + 2]]], s = Math.abs(cross(a, c, d)); if (s > b) { b = s; r = [(a[0] + c[0] + d[0]) / 3, (a[1] + c[1] + d[1]) / 3]; } } return r; }, E = q.b[8].map(e => [new Face(e[0] / 100, e[1] / 100, e[2] / 100, e[3] / 100), e[4]]), out = [];
    for (const p of parts) p.m = mid(p.P); let main = parts.filter(p => areaOf(p.P) > q.area * .72).sort((a, b) => a.top - b.top)[0]; const cover = parts.reduce((s, p) => s + areaOf(p.P), 0) / q.area; if (main && parts.some(p => p !== main && +p.top < main.top - 1.5 && areaOf(p.P) > q.area * .03 && !holds(main.P, ...p.m))) main = null; // lower wings beside it: build from the parts
    const whole = !main && cover > .8; let T0 = q.top; if (main) { T0 = wallTop(main); if (form(main)) out.push({ form: main, y: T0, P: main.P }); } else if (!whole) T0 = q.top;
    for (const p of parts) {
      if (p === main) continue; const top = wallTop(p); let on = whole ? undefined : T0; for (const o of parts) if (o !== p && !form(o) && wallTop(o) < (form(p) ? g + +p.top : top + .01) && areaOf(o.P) > areaOf(p.P) * 1.02 && holds(o.P, ...p.m)) on = Math.max(on === undefined ? -99 : on, wallTop(o));
      if (whole && on !== undefined && top < on + .7) { if (form(p)) out.push({ form: p, y: on, P: p.P }); else if (hexOk(p.c)) out.push({ patch: p.P, y: Math.max(on + .03, top), base: on, c: p.c }); continue; } if (!whole && top < T0 + .7) { if (form(p) && +p.top + g > T0) out.push({ form: p, y: T0, P: p.P }); else if (!form(p) && top > T0 - .3 && hexOk(p.c)) out.push({ patch: p.P, y: Math.max(T0 + .03, top), c: p.c }); continue; }
      // pull corners that lie on the known outline exactly onto it, so shopfronts and sidewalks still meet the wall
      const P = clean(p.P.map(v => { let best = 1.7, r = v; for (const [F] of E) { const u = Math.max(0, Math.min(F.L, (v[0] - F.x) * F.tx + (v[1] - F.z) * F.tz)), c = u < 1.4 ? 0 : F.L - u < 1.4 ? F.L : u, a = F.at(c, 0, 0), d = Math.hypot(a[0] - v[0], a[2] - v[1]); if (d < best) { best = d; r = [a[0], a[2]]; } } return r; })); if (P.length < 3 || areaOf(P) < 4) continue;
      const ed = P.map((a, k) => { const b = P[(k + 1) % P.length], F = new Face(a[0], a[1], b[0], b[1]); let kind = 1, best = 6; for (const [G, gk] of E) { if (G.nx * F.nx + G.nz * F.nz < .6) continue; const u = Math.max(0, Math.min(G.L, (F.mx - G.x) * G.tx + (F.mz - G.z) * G.tz)), d = Math.hypot(F.mx - G.x - G.tx * u, F.mz - G.z - G.tz * u) + (gk ? 0 : .3); if (d < best) { best = d; kind = gk; } } return [a[0] * 100, a[1] * 100, b[0] * 100, b[1] * 100, kind, 0]; });
      const st = Math.max(1, Math.round((top - g) / (+rec.floor_h || 3.6))), T = ears(P); if (!T.length) continue;
      out.push({ b: [P.flatMap(a => [a[0] * 100, a[1] * 100]), T, q.b[2], top * 100, st, q.b[5], q.b[6], q.b[7], ed, q.b[9]], top, form: form(p) ? p : null, y: top, P, c: p.c, terrace: p.kind === 'terrace', on });
    }
    return { whole, out, T0, c: main && main.c, pitched: !!main && form(main) };
  }
  // surveyed structures that the footprint data lacks. Tents are white membrane vaults standing on the ground
  const OPEN = /no walls|barrel-roofed shelters|free-standing flat canopy|twin of the townsend canopy|^flat pale-blue metal platform canopy/i;
  // roof on posts: flat plate or a sea-green glass vault on curved ribs
  function openRoof(P, y, top, kind, c, post = [78, 112, 126]) {
    const R = boxOf(P); if (!R) return; const { c: m, l, w, u } = R, v = [-u[1], u[0]], at = (a, b, h) => [m[0] + u[0] * a + v[0] * b, y + h, m[1] + u[1] * a + v[1] * b], B = buf('plain', ...m), n = Math.max(1, Math.round(l * 2 / 6)), rows = w > 2 && kind !== 'platform' ? [-w + .5, w - .5] : [0];
    if (kind === 'barrel') { roofForm('barrel', P, y + top - 1, c, 1); for (let i = 0; i <= n; i++) for (const s of [-1, 1]) K.cyl(B, at(-l + .2 + (l * 2 - .4) * i / n, s * (w - .25), -.2), at(-l + .2 + (l * 2 - .4) * i / n, s * (w - .1), top - .9), .06, .06, 5, post, false); return; }
    const T = ears(P); for (const [h, k] of [[top, 1], [top - .28, -1]]) { const X = buf(k > 0 ? 'roof' : 'plain', ...m), o = X.p.length / 3; for (const p of P) X.v(p[0], y + h, p[1], 0, k, 0, p[0] / 6, p[1] / 6, k > 0 ? c : shade(c, .75)); for (let i = 0; i < T.length; i += 3) k > 0 ? X.i.push(o + T[i], o + T[i + 1], o + T[i + 2]) : X.i.push(o + T[i], o + T[i + 2], o + T[i + 1]); }
    ring(P).forEach(F => F.rect('plain', 0, F.L, y + top - .28, y + top, 0, post)); for (let i = 0; i < n; i++) for (const b of rows) { const a = -l + (i + .5) * l * 2 / n; K.cyl(B, at(a, b, -.2), at(a, b, top - .28), .11, .11, 6, post, false); for (const s of [-1, 1]) K.cyl(B, at(a, b, top - 1.1), at(a + s * 1.3, b, top - .3), .06, .06, 4, post, false); K.addPost(at(a, b, 0)[0], at(a, b, 0)[2], .15); }
  }
  function newFromSurvey(rec, i0) {
    const out = []; for (const p of rec.roof || []) { if (!p.p || p.p.length < 3) continue; const P = clean(p.p), a = areaOf(P); if (a < 4) continue; const c = [P.reduce((s, v) => s + v[0], 0) / P.length, P.reduce((s, v) => s + v[1], 0) / P.length], g = Number.isFinite(rec.base) ? rec.base : City.h(...c);
      if (/tent|membrane/i.test(rec.id + rec.look) && p.kind === 'barrel') { out.push({ tent: P, y: g + .1, h: +p.top }); continue; }
      if (OPEN.test(rec.look || '')) { out.push({ open: P, y: g, top: +p.top, kind: /platform/i.test(rec.id) ? 'platform' : p.kind, c: hexOk(p.c) ? hexc(p.c) : [190, 208, 214] }); continue; }
      const f = /hip|gable|barrel|sawtooth|shed/.test(p.kind || ''), top = g + Math.max(2.2, +p.top - (f ? pitch(boxOf(P).w) : 0)), T = ears(P); if (!T.length) continue; const ed = P.map((v, k) => { const w = P[(k + 1) % P.length]; return [v[0] * 100, v[1] * 100, w[0] * 100, w[1] * 100, 1, 0]; }), xs = P.map(v => v[0]), zs = P.map(v => v[1]);
      out.push({ b: [P.flatMap(v => [v[0] * 100, v[1] * 100]), T, g * 100, top * 100, Math.max(1, Math.round(+rec.floors || +p.top / 3.6)), 3, 7, parseInt((/^#[0-9a-f]{6}/i.test(rec.wall || '') ? rec.wall : '#c9c2b4').slice(1, 7), 16), ed, 0], i: i0 + out.length, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs), area: a, top, id: null, sid: rec.id, trim: -1, rec, c, group: 0, roofC: p.c, forms: f ? [{ form: p, y: top, P }] : null, pitched: f, split: 1 }); }
    return out;
  }
  // main window type of a surveyed building: the first front someone could actually see
  const mainWindow = rec => { for (const f of rec.front || []) { const o = frontOf({ front: [f] }, { nx: DIR[String(f.edge).toLowerCase()] ? DIR[String(f.edge).toLowerCase()][0] : 0, nz: DIR[String(f.edge).toLowerCase()] ? DIR[String(f.edge).toLowerCase()][1] : 0 }); if (o && o.win && o.win !== 'blank') return o.win; } return ''; };
  // ---------- parts hung on a front
  // balcony: slab, guard rail on three sides (or a solid parapet)
  function balcony(F, u, w, y, dep, slab, rail, solid, far) {
    if (far) { F.rect('plain', u - w / 2, u + w / 2, y - .2, y, dep, slab); F.down('plain', u - w / 2, u + w / 2, y - .2, 0, dep, shade(slab, .6)); F.rect('iron', u - w / 2, u + w / 2, y, y + 1.07, dep - .04, rail, rowUv('rail', 0, w)); return; }
    F.block('plain', u - w / 2, u + w / 2, y - .2, y, 0, dep, slab, 'lrt'); if (solid) { const c = solid; F.block('plain', u - w / 2, u + w / 2, y, y + 1.0, dep - .1, dep, c, 'b'); F.block('plain', u - w / 2, u - w / 2 + .1, y, y + 1.0, 0, dep - .1, c, 'fb'); F.block('plain', u + w / 2 - .1, u + w / 2, y, y + 1.0, 0, dep - .1, c, 'fb'); return; }
    F.rect('iron', u - w / 2, u + w / 2, y, y + 1.07, dep - .04, rail, rowUv('rail', 0, w)); for (const s of [-1, 1]) F.side('iron', u + s * w / 2, y, y + 1.07, 0, dep - .04, s, rail, rowUv('rail', 0, dep));
  }
  // steel fire escape: grated landings, guard rails, a stair to the next landing, a drop ladder. Only where the features list says so. SOURCED
  function fireEscape(F, u, y0, rows, fh, col = [46, 45, 46]) {
    const w = 3.2, d = 1.1, B = F.b('iron'), dk = shade(col, .8); for (let j = 0; j < rows; j++) {
      const y = y0 + j * fh + .55; F.up('iron', u - w / 2, u + w / 2, y, .02, d, col, rowUv('grate', 0, w)); F.rect('plain', u - w / 2, u + w / 2, y - .1, y + .02, d, dk); F.rect('iron', u - w / 2, u + w / 2, y, y + 1.0, d, col, rowUv('rail', 0, w)); for (const s of [-1, 1]) { F.side('iron', u + s * w / 2, y, y + 1.0, 0, d, s, col, rowUv('rail', 0, d)); F.side('plain', u + s * (w / 2 - .1), y - .6, y, 0, .06, s, dk); }
      if (j < rows - 1) { const s = j % 2 ? -1 : 1, a = u - s * 1.25, b = u + s * 1.0, Y = y + fh; B.quad(F.at(a, y + .05, d - .12), F.at(b, Y, d - .12), F.at(b, Y, d - .62), F.at(a, y + .05, d - .62), col, rowUv('grate', 0, 4)); for (const o of [d - .1, d - .64]) { F.b('two').quad(F.at(a, y - .06, o), F.at(b, Y - .1, o), F.at(b, Y + .1, o), F.at(a, y + .14, o), dk); } B.quad(F.at(a, y + .15, d - .1), F.at(b, Y + .1, d - .1), F.at(b, Y + 1.0, d - .1), F.at(a, y + 1.05, d - .1), col, rowUv('rail', 0, 4)); }
    }
    const y = y0 + .55; F.rect('iron', u + .9, u + 1.35, y - 2.0, y + .9, d + .06, col, [0, 1 - 172 / AT, .16, 1 - 108 / AT]);
  }
  // projecting three-sided bay running up several storeys
  function bayStack(F, u, w, dep, y0, rows, fh, wall, trim, kind, skirt, thin) {
    const s = Math.min(.6, w * .24), P = [[u - w / 2, 0], [u - w / 2 + s, dep], [u + w / 2 - s, dep], [u + w / 2, 0]].map(([a, o]) => F.at(a, 0, o)), top = y0 + rows * fh, wood = kind === 'siding', key = wood ? 'siding_punched' : 'flat_punched', c = tint(wood ? 'siding' : 'flat', wall);
    for (let i = 0; i < 3; i++) { const G = between(P[i], P[i + 1]); G.mx = F.mx; G.mz = F.mz; const m = i === 1; if (skirt) G.rect('plain', 0, G.L, y0 - .9, y0 + .75, .06, skirt); const uv = wood ? (m ? [.18, 2.82] : [.7, 2.3]) : m ? [.4, 2.6] : [3.8, 5.2]; G.rect('f_' + key, 0, G.L, y0, top, 0, c, [uv[0] / 12, 0, uv[1] / 12, rows / 4]); for (let j = 0; j <= rows; j++) { if (j && j < rows && (thin || !m && j > 2 || j > 6)) continue; const y = y0 + j * fh, h = j && j < rows ? .16 : .3; G.rect('plain', -.03, G.L + .03, y - h * (j === rows ? 1 : .5), y + h * (j ? .5 : 1), .05, trim); } }
    const cap = (y, up) => { const B = F.b('plain'), k = P.map(p => B.v(p[0], y, p[2], 0, up ? 1 : -1, 0, 0, 0, up ? shade(trim, .95) : shade(wall, .5))); up ? B.i.push(k[0], k[1], k[2], k[0], k[2], k[3]) : B.i.push(k[0], k[2], k[1], k[0], k[3], k[2]); }; cap(y0 - .02, 0); cap(top + .14, 1);
  }
  function brackets(F, y, h, dep, step, col) { const n = Math.max(2, Math.round(F.L / step)); for (let i = 0; i < n; i++) { const u = (i + .5) * F.L / n; F.block('plain', u - .08, u + .08, y, y + h, .02, dep, col, 't'); } }
  // clay tile eave: boarded soffit, tile slope running back over the roof. e0, e1 mitres
  function tileEave(F, y, out, back, rise, col, e0, e1) {
    const E = o => [e0 === null ? 0 : -o * e0, e1 === null ? F.L : F.L + o * e1], a = E(out), b = E(-back), B = F.b('iron'), h = Math.hypot(out + back, rise), k = (ROW.tile[1] - ROW.tile[0]) / AT, t = 1 - ROW.tile[1] / AT; if (b[1] - b[0] < .1) { b[0] = b[1] = (b[0] + b[1]) / 2; }
    B.quad(F.at(a[0], y, out), F.at(a[1], y, out), F.at(b[1], y + rise, -back), F.at(b[0], y + rise, -back), col, [a[0] / 4, t, a[1] / 4, t + k * Math.min(1, h / 2.6)]); F.b('plain').quad(F.at(0, y - .04, 0), F.at(F.L, y - .04, 0), F.at(a[1], y - .04, out), F.at(a[0], y - .04, out), [92, 74, 60]); F.b('plain').quad(F.at(a[0], y - .16, out), F.at(a[1], y - .16, out), F.at(a[1], y + .03, out), F.at(a[0], y + .03, out), [96, 70, 54]);
  }

  // ---------- parapet and cornice sections: [out from the wall, height above the roof line]
  const PROFILE = {
    lip: p => [[0, p - .18], [.07, p - .18], [.07, p], [-.27, p]],
    cap: p => [[0, p - .1], [.05, p - .1], [-.27, p]],
    coping: p => [[.0, p - .16], [.07, p - .16], [.07, p], [-.27, p], [-.27, -.05]],
    band: p => [[0, p - .55], [.12, p - .55], [.12, p - .3], [.2, p - .3], [.2, p], [-.27, p], [-.27, -.05]],
    corbel: p => [[0, p - 1.05], [.09, p - 1.05], [.09, p - .78], [.22, p - .62], [.22, p - .36], [.36, p - .24], [.36, p], [-.3, p], [-.3, -.05]],
    classic: p => [[0, p - .95], [.1, p - .95], [.1, p - .66], [.24, p - .5], [.7, p - .42], [.7, p - .2], [.82, p - .04], [.82, p + .02], [-.3, p + .1], [-.3, -.05]],
    eyebrow: p => [[0, p - .42], [.95, p - .3], [.95, p - .1], [-.27, p - .1], [-.27, -.05]],
  };
  const PAT = ['brick', 'pbrick', 'conc', 'flat', 'panel', 'glass', 'siding', 'corr', 'flat'], WIN = ['punched', 'grid', 'ribbon', 'curtain', 'bay', 'garage', 'arched', 'few'];

  // ---------- corrections by building, from photos and reports. SOURCED unless marked
  const hexc = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16));
  const SPEC = {
    B059: { win: 'grid', pil: 1, base: '#cfd3d6', pilCol: '#c3c8cc', cor: 'band' }, B267: { cor: 'classic', brk: .9, base: '#5c6a64', win: 'punched' }, B304: { cor: 'classic', brk: .8, bays: 1 }, B054: { cor: 'classic', brk: .7, bays: 1 }, B285: { cor: 'band' },
    B137: { pil: 1, pilCol: '#bb8c4c', setback: '#8a3f30' }, B200: { pil: 1, finials: 1 }, B201: { pil: 1 }, B154: { pil: 1, finials: 1 }, B149: { cor: 'corbel', castle: 1 }, B181: { pil: 1, finials: 1 }, B213: { pil: 1 }, B073: { pil: 1 }, B063: { pil: 1, finials: 1 }, B060: { pil: 1 }, B066: { pil: 1, pilCol: '#b8875f' },
    B146: { pil: 1, base: '#4a4c4e', cor: 'band' }, B175: { cor: 'eyebrow', base: '#4f5356' }, B173: { cor: 'classic', beltAll: '#d5cfc2', beltCol: '#d5cfc2' }, B165: { beltAll: '#ddd6c4', base: '#d8d0bc' }, B302: { cor: 'classic', brk: .9 }, B293: { cor: 'classic', brk: .8, bays: 1 }, B313: { cor: 'classic', bays: 1 }, B316: { cor: 'classic', bays: 1 }, B086: { cor: 'classic', brk: .7, bays: 1 }, B101: { cor: 'classic', bays: 1 }, B021: { cor: 'classic', bays: 1 }, B083: { cor: 'classic', brk: .6 }, B077: { cor: 'classic', brk: .8 },
    B294: { pat: 'brick', wall: '#8b4a3a', win: 'arched', cor: 'band', trim: '#e4ddcf' }, B159: { pat: 'brick', win: 'grid', zigzag: 1, cor: 'band' }, B160: { cor: 'corbel', base: '#5a2f2b' }, B143: { cor: 'corbel', base: '#4b4c4d' }, B147: { pil: 1 }, B151: { cor: 'corbel', gable: 1 }, B180: { cor: 'corbel' }, B203: { cor: 'band' }, B191: { pil: 1 }, B155: { base: '#c9b795', cor: 'band' }, B247: { base: '#cf6f3a' }, B221: { base: '#2b4f94' }, B219: { base: '#5a6d80' }, B252: { base: '#4a4b4d' }, B227: { base: '#2f2f31' }, B271: { base: '#2f2f31' }, B280: { base: '#33363b' }, B084: { cor: 'band' },
    B000: { modern: 1, balc: 1, accent: '#b1543b', base: '#b1543b', trellis: 1 }, B135: { modern: 1, balc: 1, eave: '#8a3a2c', base: '#8c4334' }, B136: { modern: 1, balc: 1, eave: '#8a3a2c', base: '#8c4334' }, B172: { bays: 1, bayCol: '#2f3032', cor: 'eyebrow', base: '#c3c4c2' }, B311: { cor: 'eyebrow' }, B204: { modern: 1, cor: 'eyebrow' }, B138: { modern: 1, balc: 1, bays: 1, bayCol: '#c9d2d8' }, B141: { cor: 'coping', shade: 1 }, B162: { shade: 1 }, B009: { pil: 1, pilCol: '#a8643f' },
    B174: { tile: '#6f8f80', cor: 0 }, B303: { win: 'arched', cor: 'corbel' }, B142: { cor: 'band' }, B064: { cor: 'band', beltAll: '#d9d3c2' },
    W014: { pat: 'brick', win: 'arched', cor: 'coping', wall: '#8f4e3c' }, W013: { cor: 'corbel', pil: 1 }, W025: { cor: 'corbel' }, W021: { modern: 1, win: 'curtain' }, W046: { bays: 1 }, B151: { cor: 'corbel', gable: 1 }, // the Oriental Warehouse is brick (landmark listing); shade GUESS
  };
  for (const i of [15, 16, 17, 18, 20, 22, 27, 41, 42]) SPEC['W0' + i] = { bayside: 1, modern: 1, cor: 'coping', wall: '#d5ccbc', trim: '#eeece6' };
  for (const i of ['12', '26', '29', '43', '50']) SPEC['W0' + i] = { tile: '#ce9276', cor: 0, modern: 1, base: '#d9c8ae', delancey: 1, wall: '#b8624a', trim: '#e9dfcb', win: 'punched', pat: 'flat' };
  for (const i of ['30', '39', '40']) SPEC['W0' + i] = { tower: 1, modern: 1, balc: 1, bays: 1, bayCol: '#9db8b4', cor: 'band', wall: '#e2dccd', trim: '#f0ece0', pat: 'flat', win: 'punched' }; // three matching cream towers with teal glass bays and corner balconies, SOURCED from street photos
  for (const i of ['02', '37', '23', '05', '34', '38', '36']) SPEC['W0' + i] = { modern: 1, balc: 1, base: '#84503f' }; // 2 Townsend, 1989: pinkish cream over a red-brown grooved base, SOURCED
  for (const i of ['01', '03', '04']) SPEC['W0' + i] = { modern: 1, balc: 1, bays: 1 }; // Steamboat Point
  SPEC.W031 = { modern: 1, balc: 1, white: 1 }; // Portside

  // what a building looks like, from age, material and use; everything here not set by SPEC or facts is a GUESS picked by building
  function styleOf(b, f, area, r) {
    const [, , base, top, , mat, win] = b, s = SPEC[f.id] || {}, H0 = (top - base) / 100, res = 'MSH'.includes(f.use), old = f.year ? f.year < 1945 : mat < 2, late = f.year >= 1978 || !!s.modern, S = { res, old, late, spec: s, feat: f.feat };
    const rec = f.rec || {}, mm = String(rec.material || '').toLowerCase(), MP = [[/painted.?(brick|masonry)/, 'pbrick'], [/terracotta/, 'panel'], [/brick/, 'brick'], [/stucco|plaster/, 'flat'], [/concrete|precast|stone/, 'conc'], [/fibre-cement/, 'panel'], [/glass|curtain/, 'glass'], [/corrugated/, 'corr'], [/metal|panel/, 'panel'], [/wood|siding|clapboard/, 'siding']].map(q => [mm.search(q[0]), q[1]]).filter(q => q[0] >= 0).sort((a, b) => a[0] - b[0])[0]; // the first material named is the main one
    S.wall = /^#[0-9a-f]{6}/i.test(rec.wall || '') ? hexc(rec.wall) : s.wall ? hexc(s.wall) : K.hex(b[7]); if (/^#[0-9a-f]{6}/i.test(rec.trim || '')) f.trim = parseInt(rec.trim.slice(1, 7), 16); let pat = s.pat || (MP ? MP[1] : PAT[mat]), w = s.win || (f.rec && mainWindow(f.rec)) || WIN[win];
    const src = s.trim || f.trim >= 0; S.trim = s.trim && !rec.trim ? hexc(s.trim) : src ? K.hex(f.trim) : pat === 'brick' ? pick(r, [[196, 186, 166], [150, 140, 124], S.wall, [92, 74, 64]]) : mix(S.wall, pick(r, [[245, 243, 236], [70, 72, 74], [120, 112, 100]]), .55);
    S.few = w === 'few'; S.garage = w === 'garage'; S.bays = w === 'bay' || s.bays;
    if (pat === 'glass') w = 'curtain'; else if (w === 'curtain') pat = 'glass'; else if (pat === 'corr') w = 'blank'; else if (w === 'few' || w === 'bay') w = 'punched'; else if (w === 'garage') w = 'grid';
    if (w === 'ribbon') pat = 'flat'; if (w === 'grid') pat = pat === 'brick' ? 'brick' : pat === 'pbrick' ? 'pbrick' : 'conc'; if (w === 'arched') { w = pat === 'brick' ? 'arched' : 'grid'; pat = pat === 'brick' ? 'brick' : 'conc'; } if (w === 'punched' && (pat === 'pbrick' || (pat === 'flat' && !late && !res))) pat = 'conc';
    S.pat = pat; S.win = w; S.key = pat + '_' + w; S.i0 = r() * 4 | 0; S.j0 = r() * 4 | 0;
    S.deep = pat === 'brick' || pat === 'pbrick' ? .26 + r() * .1 : late ? .14 + r() * .08 : .2 + r() * .1;
    S.pil = s.pil || (w === 'grid' && r() < .5 && !late); S.pilW = .55 + r() * .3; S.pilO = .1 + r() * .12; S.pilCol = s.pilCol ? hexc(s.pilCol) : r() < .7 ? S.wall : shade(S.wall, .88);
    if (w === 'grid' && !S.pil && r() < .4) S.span = shade(S.wall, .84); if (w === 'grid' && late && r() < .4) S.span = mix(S.wall, [96, 100, 104], .6);
    S.cor = s.cor !== undefined ? s.cor : f.feat.includes('c') ? (res ? 'classic' : pick(r, ['classic', 'band', 'corbel'])) : late ? pick(r, ['coping', 'coping', 'coping', 'band']) : pat === 'brick' ? pick(r, ['corbel', 'band', 'coping']) : pick(r, ['coping', 'band', 'coping']);
    S.par = H0 < 5 ? .5 + r() * .5 : late ? .45 + r() * .5 : .7 + r() * .5; if (S.cor === 'corbel' || S.cor === 'classic') S.par = Math.max(S.par, .9);
    if (!s.trim && Math.max(...S.trim) - Math.min(...S.trim) > 45 && !s.beltAll) S.trim = mix(S.wall, [240, 236, 226], .4); S.brk = s.brk || 0; S.belt = H0 > 7 ? .12 + r() * .1 : 0; S.beltCol = s.beltCol ? hexc(s.beltCol) : S.trim;
    // street level: brick lofts keep their brick or have a painted base; colour GUESS unless SPEC says
    S.base = s.base ? hexc(s.base) : r() < .6 ? shade(S.wall, .93) : pick(r, [[66, 68, 70], [92, 96, 96], [196, 186, 168], [112, 100, 88], shade(S.wall, .75)]); if (pat === 'brick' && !s.base && r() < .7) { S.gmat = 'groundb'; S.base = S.wall; }
    S.metal = pick(r, [[52, 55, 58], [108, 112, 114], [70, 44, 36], [44, 60, 58]]); S.canopy = r() < (late ? .6 : .25) ? 1 : 0;
    S.mods = f.use === 'I' || S.garage || f.feat.includes('r') ? ['roll', 'sash', 'sash', 'util', 'roll'] : res ? ['sash', 'util', 'sash', 'roll', 'sash'] : ['sash', 'sash', 'sash', 'util', late ? 'sash' : 'roll'];
    S.balc = s.balc || f.feat.includes('b') || (res && late && r() < .5); S.rail = pick(r, [[48, 50, 52], [48, 50, 52], [150, 154, 156], [226, 226, 222]]); if (s.bayside || s.delancey) S.rail = [58, 54, 50]; if (f.id === 'B138' || s.white) S.rail = [236, 236, 232]; S.fins = w === 'curtain' ? pick(r, [0, 1, 1, 2]) : 0; S.finCol = pick(r, [[150, 155, 158], [92, 98, 102], [196, 198, 198]]);
    S.pipe = old && r() < .7 || r() < .2; S.accent = s.accent ? hexc(s.accent) : 0; return S;
  }

  // ---------- Bayside Village. SOURCED (survey and courtyard photos): about every 7.5 m a stack of white three-sided bays, a plain strip with one small slider and a
  // recessed balcony, dark grey-green inside with dark rails; score lines at the floors, a darker grey-green base course, a parapet that steps up over some bays
  const BASE = [146, 148, 141], INSIDE = [104, 109, 104];
  function baysideWall(F, S, y0, rows, fh, T, r, quiet) {
    const L = F.L, wall = S.wall, c0 = tint('flat', wall), W = [238, 236, 230], pw = (a, b, y1 = T) => plainWall(F, 'flat', a, b, y0, y1, 0, wall), slider = (a, b) => { const m = (a + b) / 2, w = Math.min(1.25, b - a - .3); if (w < .7) return; for (let j = 0; j < Math.min(rows, 6); j++) { const y = y0 + j * fh + fh * .36; if (!quiet) { F.rect('plain', m - w / 2 - .07, m + w / 2 + .07, y - .07, y + 1.27, .03, W); } F.rect('f_flat_punched', m - w / 2, m + w / 2, y, y + 1.2, .045, WHITE, [.7 / 12, 1 - 2.42 / 14.4, 2.3 / 12, 1 - .78 / 14.4]); } };
    if (!quiet) for (let j = 1; j < rows; j++) F.rect('plain', 0, L, y0 + j * fh - .03, y0 + j * fh + .02, .012, shade(wall, .72)); F.rect('plain', 0, L, y0 - .8, y0 + .75, .05, BASE);
    if (L < 4.6) { pw(0, L); if (L > 1.5) F.rect('f_flat_punched', L * .08, L * .92, y0, T, .02, c0, [.35 / 12, 0, 2.65 / 12, rows / 4]); return; }
    const n = Math.max(1, Math.round(L / 7.5)), U = L / n;
    for (let i = 0; i < n; i++) {
      const flip = i % 2, R = (a, b) => flip ? [(i + 1 - b) * U, (i + 1 - a) * U] : [(i + a) * U, (i + b) * U], short = U < 6, [a, b] = R(.03, short ? .55 : .41); pw(...R(0, short ? 1 : .64)); if (quiet && i % 2) { F.rect('f_flat_punched', a, b, y0 + .75, T, .03, tint('flat', W), [.4 / 12, 0, 2.6 / 12, rows / 4]); } else bayStack(F, (a + b) / 2, b - a, .8, y0 + .02, rows, fh * .985, W, W, 'flat', BASE, quiet); slider(...R(short ? .57 : .42, short ? 1 : .63)); if (short) continue;
      if (!quiet && i % 3 === 1) { const [p, q] = R(0, .62); F.block('plain', p, q, T, T + S.par + .55, -.3, .04, wall, 'b'); F.block('plain', p - .05, q + .05, T + S.par + .55, T + S.par + .68, -.34, .1, W, 'b'); }
      const [p, q] = R(.64, .97), D = 1.45, m = (p + q) / 2; pw(...R(.97, 1)); F.rect('plain', p, q, y0, T, -D, INSIDE); for (let j = 0; j < rows; j++) F.rect('f_flat_punched', m - .95, m + .95, y0 + j * fh, y0 + j * fh + fh * .8, -D + .03, WHITE, [6.62 / 12, 1 - 3.22 / 14.4, 8.38 / 12, 1 - .64 / 14.4]); F.side('plain', p, y0, T, -D, 0, 1, INSIDE); F.side('plain', q, y0, T, -D, 0, -1, INSIDE);
      for (let j = 0; j <= rows; j++) { const y = y0 + j * fh, h = j === rows ? .5 : .26; if (j) F.down('plain', p, q, y - h, -D, 0, shade(INSIDE, 1.2)); F.rect('plain', p, q, y - h, y, 0, j === rows ? wall : shade(wall, .95)); if (j < rows) { F.up('plain', p, q, y, -D, 0, [150, 146, 138]); if (j) F.rect('iron', p, q, y, y + 1.07, -.05, S.rail, rowUv('rail', 0, q - p)); } }
    }
  }
  function baysideRoof(F, S, T) { // boxy chimneys in pairs. Form SOURCED from a photo, places GUESS
    const n = Math.max(1, Math.round(F.L / 24)), U = F.L / n; for (let i = 0; i < n; i++) for (const q of [0, 2.2]) { const u = (i + .4) * U + q; F.block('plain', u, u + .95, T - .1, T + 2.3, -3.6, -2.7, S.wall, 'b'); F.block('plain', u - .12, u + 1.07, T + 2.3, T + 2.5, -3.72, -2.58, [112, 110, 106]); F.block('plain', u + .2, u + .75, T + 2.5, T + 2.85, -3.4, -2.9, [84, 82, 80], 'b'); }
  }

  // ---------- Delancey Street. SOURCED (street photo, aerial): house-wide strips in turn coral and ochre cream, two tall windows a floor on small sills with cream surrounds,
  // white multi-pane bays on end houses, carved brackets under deep tile eaves, segmental arches with white French doors at the street. GUESS: which house has which colour
  const CORAL = [191, 95, 72], OCHRE = [211, 178, 131], CRM = [236, 224, 200];
  function delanceyWall(F, y0, g, T, rows, fh, zones, quiet) {
    const L = F.L, n = Math.max(1, Math.round(L / 7.4)), U = L / n, id = Math.round((F.mx + F.mz) / 7.4), pw = (a, b, p, q, col) => plainWall(F, 'flat', a, b, p, q, 0, col, p === y0 ? .92 : 1), free = (a, b) => !zones.some(z => a < z[1] && b > z[0]), gf = Math.min(4.05, T - g);
    for (let i = 0; i < n; i++) {
      const a = i * U, b = a + U, col = (id + i) % 3 === 1 ? OCHRE : CORAL, end = (i === 0 || i === n - 1) && n > 1 && !quiet;
      if (L < 3.4) { pw(a, b, y0, T, col); continue; } pw(a, b, g + gf, T, col);
      if (!quiet && free(a, b)) arcade(F, a, b, U > 5 ? 2 : 1, Math.min(2.3, U * .36), y0, g + gf, g + .02, g + 2.55, .45, 'flat', col, (G, p, q, u, v, o) => { G.rect('f_flat_punched', p, q, u, v, o, [255, 252, 244], [6.62 / 12, 1 - 3.22 / 14.4, 8.38 / 12, 1 - .64 / 14.4]); G.rect('plain', p, q, u, u + .35, o + .02, CRM); }, .4); else pw(a, b, y0, g + gf, col);
      if (end && rows > 2) bayStack(F, (a + b) / 2, 3.2, .75, g + gf + fh, rows - 1, fh, CRM, [244, 238, 222], 'flat');
      for (let j = 0; j < rows; j++) { if (end && rows > 2 && j) continue; const y = g + gf + j * fh + fh * .2; for (const t of U > 4.6 ? [.29, .71] : [.5]) { const m = a + U * t, w = .56, h = fh * .64; F.rect('plain', m - w - .13, m + w + .13, y - .1, y + h + .13, .03, CRM); F.rect('f_flat_punched', m - w, m + w, y, y + h, .05, WHITE, [3.95 / 12, 1 - 2.46 / 14.4, 5.05 / 12, 1 - .74 / 14.4]); if (!quiet) F.block('plain', m - w - .22, m + w + .22, y - .2, y - .1, 0, .24, CRM, 'lr'); } }
      if (!quiet) for (const t of [.12, .5, .88]) F.block('plain', a + U * t - .08, a + U * t + .08, T - .42, T - .02, 0, .5, [120, 84, 62], 't');
    }
  }
  // the restaurant corner: three tall floors, plate glass below, paired square windows, an open loggia behind paired white posts under a red tile band
  function delanceyCorner(F, y0, g, T, zones) {
    const L = F.L, f1 = g + 4.05, f2 = f1 + (T - f1) * .5, n = Math.max(1, Math.round(L / 3.4)), U = L / n; plainWall(F, 'flat', 0, L, y0, f1, 0, CORAL, .92); plainWall(F, 'flat', 0, L, f1, f2 + 1.05, 0, CORAL); plainWall(F, 'flat', 0, L, T - .55, T, 0, CORAL); F.block('plain', 0, L, f1 - .12, f1 + .14, 0, .14, CRM, 'lr'); if (L < 1.2) { plainWall(F, 'flat', 0, L, f2, T, 0, CORAL); return; }
    F.rect('plain', 0, L, f2 + 1.05, T - .5, -1.6, [96, 66, 56]); F.up('plain', 0, L, f2 + 1.05, -1.6, .05, CRM); F.down('plain', 0, L, T - .55, -1.6, 0, [90, 62, 52]); for (const [u, d] of [[0, 1], [L, -1]]) F.side('plain', u, f2 + 1.05, T - .5, -1.6, 0, d, shade(CORAL, .7));
    for (let i = 0; i < n; i++) { const m = (i + .5) * U; if (!zones.some(z => m + 1.3 > z[0] && m - 1.3 < z[1])) { F.rect('plain', m - 1.35, m + 1.35, g + .5, g + 3.3, .02, CRM); F.rect('f_glass_curtain', m - 1.25, m + 1.25, g + .6, g + 3.2, .04, WHITE, [.01, .07, .24, .245]); } for (const t of [-.62, .62]) { F.rect('plain', m + t - .56, m + t + .56, f1 + .75, f1 + 2.5, .03, CRM); F.rect('f_flat_punched', m + t - .47, m + t + .47, f1 + .84, f1 + 2.41, .05, WHITE, [3.95 / 12, 1 - 2.46 / 14.4, 5.05 / 12, 1 - .74 / 14.4]); } for (const t of [-.18, .18]) F.block('plain', i * U + t + (i ? 0 : .3) - .07, i * U + t + (i ? 0 : .3) + .07, f2 + 1.05, T - .5, -.2, -.06, [242, 238, 228], 'tb'); }
  }

  // ---------- one ordinary building
  function building(b, f, ctx) {
    const [rv, ri, baseC, topC, st, , , , ed, mural] = b, T = topC / 100, B0 = baseC / 100, r = stream(ed[0][0] * 31 + ed[0][1] * 17 + ed.length), { addSeg } = K;
    let area = 0, cx = 0, cz = 0; for (let i = 0; i < ri.length; i += 3) { const [p, q, s] = [ri[i] * 2, ri[i + 1] * 2, ri[i + 2] * 2]; area += Math.abs((rv[q] - rv[p]) * (rv[s + 1] - rv[p + 1]) - (rv[s] - rv[p]) * (rv[q + 1] - rv[p + 1])) / 2e4; }
    for (let i = 0; i < rv.length; i += 2) { cx += rv[i] / 100; cz += rv[i + 1] / 100; } cx /= rv.length / 2; cz /= rv.length / 2;
    let S = styleOf(b, f, area, r); const rec = f.rec, s = S.spec, close = near(cx, cz), E = ed.map(([a, c, e, g, k]) => ({ F: new Face(a / 100, c / 100, e / 100, g / 100), k })), n = E.length, par = ctx.form ? 0 : close ? S.par : .4, TW = T + par; TOP = TW;
    { const RB = buf('roof', cx, cz), o = RB.p.length / 3, rc = /^#[0-9a-f]{6}/i.test(ctx.roofC || '') ? shade(hexc(ctx.roofC), 1.25) : shade(S.late ? [196, 194, 188] : [150, 147, 142], .8 + r() * .3); for (let i = 0; i < rv.length; i += 2) RB.v(rv[i] / 100, T - .05, rv[i + 1] / 100, 0, 1, 0, rv[i] / 600, rv[i + 1] / 600, rc); for (const i of ri) RB.i.push(o + i); }
    // one belt height for the whole building, so corners meet, measured from the highest sidewalk
    let gmax = -99; for (const e of E) { const { F } = e; e.g0 = Math.min(City.h(F.x, F.z), City.h(F.x + F.tx * F.L, F.z + F.tz * F.L)); if (e.k === 2) for (const u of [0, F.L / 2, F.L]) gmax = Math.max(gmax, F.ground(u)); } if (gmax < -90) gmax = B0;
    let yb = gmax + 4.1; const single = T - yb < 2.4; if (single) yb = T; const fh0 = Math.min(4.7, Math.max(2.95, (T - B0) / st)), rows = single ? 0 : Math.max(1, Math.round((T - yb) / fh0)), fh = single ? 0 : (T - yb) / rows;
    // which walls show, and how neighbouring walls meet
    for (const e of E) { const F = e.F; e.y0 = e.g0 - .35; if (!e.k || ctx.parts) { const q = ctx.topAt(F.mx + F.nx, F.mz + F.nz, b), nb = q ? q.top : -99; if (!e.k && !q) e.k = prime(F) ? 2 : 1; else if (!e.k || nb > e.y0 + 1) { if (q && ctx.group && q.group === ctx.group) { e.k = Math.max(1, e.k); e.set = nb; } else e.k = 0; e.y0 = Math.max(e.y0, nb - .3); e.hid = e.y0 > TW - .25; } } if (ctx.on !== undefined && !e.hid) { e.k = Math.max(1, e.k); e.set = Math.max(e.set || -99, ctx.on); e.y0 = e.set - .3; } }
    // The neighbour was looked for behind the middle of a wall. Where he covers only part of its length the rest stands open to a yard or a gap, and one looked through it into the hollow house:
    // that part gets a plain wall down to the ground, or to whatever is lower there
    for (const e of E) { const F = e.F, y1 = e.hid ? TW - .1 : e.y0; if (F.L < .9 || y1 < e.g0 + .5) continue; const m = Math.ceil(F.L / .7), low = i => Math.max(e.g0 - .35, ...[1, .25, -.5].map(o => { const p = F.put((i + .5) * F.L / m, 0, o), q = ctx.topAt(p[0], p[2], b); return q ? q.top - .3 : -99; })); /* also right behind: where parts of one house overlap, the other's own front hangs here */ for (let i = 0, j; i < m; i = j) { const y = low(i); j = i + 1; while (j < m && Math.abs(low(j) - y) < .5) j++; if (y < y1 - .4) plainWall(F, S.pat, i * F.L / m, j * F.L / m, y, y1 + .02, 0, mix(S.wall, [150, 142, 130], .25), .9); } }
    for (const e of E) if (!e.k || e.y0 > e.g0 + 1) (Buildings.raised = Buildings.raised || []).push([e.F.x, e.F.z, e.F.tx, e.F.tz, e.F.nx, e.F.nz, e.F.L, e.k && !e.hid ? e.y0 : T]); // walls that start above the ground, for main.js: what may hide things behind it
    const mit = (a, c) => { const A = a.F, D = c.F, t = Math.atan2(-(A.tx * D.tz - A.tz * D.tx), A.tx * D.tx + A.tz * D.tz); return Math.abs(t) > 2.5 || a.hid || c.hid ? null : -Math.tan(t / 2); };
    for (let i = 0; i < n; i++) { const e = E[i], a = E[(i + 1) % n], b = E[(i + n - 1) % n]; e.kp = e.k === 2 || (e.k && e.F.L < 1.8 && (a.k === 2 || b.k === 2)) ? 2 : e.k; } // small returns on a street front carry its cornice round
    for (let i = 0; i < n; i++) { const e = E[i], a = E[(i + 1) % n], b = E[(i + n - 1) % n]; e.e0 = a.kp === e.kp ? mit(e, a) : null; e.e1 = b.kp === e.kp ? mit(b, e) : null; }
    if (rec) for (const e of E) if (e.k && e.F.L > 2.5) e.site = frontOf(rec, e.F);
    const longest = E.filter(e => e.k === 2).sort((a, c) => c.F.L - a.F.L)[0]; let escaped = 0;
    for (const e of E) {
      const { F, k } = e, L = F.L; if (e.hid) continue;
      const vary = shade(S.wall, .97 + r() * .05), pr = k === 2 && prime(F), prof = e.kp === 2 ? (S.cor === 'coping' && !prime(F) ? 'lip' : S.cor) : S.cor === 0 ? 0 : L > 7 && k ? 'lip' : 'cap';
      if (S.cor === 0 && k || ctx.form) { } else if (close && L > .3) { const pf = PROFILE[prof || 'lip'](par); if (T - e.g0 > 9 && pf.length > 3) pf.pop(); F.mould(pf, T, e.kp === 2 && prof !== 'coping' && prof !== 'lip' ? S.trim : shade(S.trim, .95), e.e0 === null && prof === 'lip' ? 0 : e.e0, e.e1 === null && prof === 'lip' ? 0 : e.e1); if (prof === 'classic' && S.brk) brackets(F, T + par - .92, .44, .6, S.brk, shade(S.trim, .95)); }
      else if (L > 1.5) F.rect('plain', 0, L, TW - .3, TW, .08, S.trim);
      // party wall above the neighbour, plain flanks, and everything far from the streets
      if (!k || !close || L < 1.2 || (!s.bayside && (L < 1.6 || (k === 1 && L < 2.6)))) {
        if (!close && k && L > 3 && S.win !== 'blank') { const R = Math.max(1, Math.round((T - e.y0) / fh0)), high = T - B0 > 90, key = high ? 'glass_curtain' : S.key, m = Math.max(1, Math.round(L / BAYS[high ? 'curtain' : S.win])); F.rect('f_' + key, 0, L, e.y0, T, 0, tint(S.pat, vary), [S.i0 / 4, 0, S.i0 / 4 + m / 4, R / 4]); F.rect('plain', 0, L, T, TW - .2, 0, S.wall); }
        else if (k && close && L > 1.25 && S.win !== 'blank' && !S.few && S.key in OPENINGS && T - e.y0 > 5) { // narrow faces, such as the sides of bays that the outline already draws: one column of windows
          const y = e.set !== undefined ? e.set : Math.max(yb, e.y0 + 3.9), R = Math.max(1, Math.round((T - y) / fh0)), w = Math.min(1, L / BAYS[S.win] * 1.05), m = L < 1.9 ? .62 : 1, i = S.key === 'flat_punched' ? 1 : S.i0; plainWall(F, S.pat, 0, L, e.y0, y, 0, k === 2 ? S.base : vary, .9); F.rect('f_' + S.key, 0, L, y, T, 0, tint(S.pat, vary), [(i + .5 - m / 2) / 4, 0, (i + .5 + m / 2) / 4, R / 4]); plainWall(F, S.pat, 0, L, T, TW - .1, 0, vary); }
        else { plainWall(F, S.pat, 0, L, e.y0, TW - .1, 0, k ? vary : mix(vary, [150, 142, 130], .25), .9, r() * 20 | 0);
          // roof line of a pulled-down neighbour left in patched wall. GUESS, on old buildings only
          if (!k && close && S.old && L > 7 && TW - e.y0 > 3 && r() < .5) { const h = Math.min(TW - e.y0 - .8, 1.6 + r() * 2.4), u0 = L * (.08 + r() * .15), u1 = L * (.6 + r() * .3), g = mix(vary, r() < .5 ? [205, 198, 186] : [70, 60, 54], .28), B = F.b('plain'), p = r() < .5 ? [[u0, 0], [u1, 0], [u1, h * .55], [(u0 + u1) / 2, h], [u0, h * .55]] : [[u0, 0], [u1, 0], [u1, h * .7], [u0, h]], v = p.map(([u, y]) => B.v(...F.at(u, e.y0 + y, .015), F.nx, 0, F.nz, 0, 0, g)); for (let i = 1; i < v.length - 1; i++) B.i.push(v[0], v[i], v[i + 1]); } }
        if (S.feat.includes('g') && !k && L > 9 && TW - e.y0 > 3) { const m = L / 2; F.rect('iron', m - 4.5, m + 4.5, TW - 2.4, TW - 1.5, .03, WHITE, cellUv(f.id === 'B151' ? 'bldg' : 'haslett')); }
        continue;
      }
      if (mural && f.id !== 'B221') { plainWall(F, 'flat', 0, L, e.y0, TW - .1, 0, [92, 100, 102], .95); continue; } // bare plaster: art.js paints on it (466 Brannan, 41 Freelon). The post office next door (B221) is plain blue and buff
      if (s.bare && s.bare(F, S, e.y0, T, TW - .1)) continue; // a side that is blank in reality
      const zones = []; for (const q of ctx.shops) { const dx = q[0] / 100 - F.x, dz = q[1] / 100 - F.z, u = dx * F.tx + dz * F.tz, o = dx * F.nx + dz * F.nz; if (Math.abs(o) < .6 && u > -1 && u < L + 1) zones.push([Math.max(0, u - q[3] / 200 - .1), Math.min(L, u + q[3] / 200 + .1)]); } zones.sort((p, q) => p[0] - q[0]);
      if (s.bayside && e.set !== undefined) { const R = Math.round((T - e.set) / 3); if (R < 1 || ctx.form) plainWall(F, 'flat', 0, L, e.set - .3, Math.max(T, TW - .1), 0, vary); else { baysideWall(F, S, e.set, R, (T - e.set) / R, T, r, k === 1); plainWall(F, 'flat', 0, L, T, TW - .1, 0, vary); } continue; }
      if (s.bayside && zones.length && k === 2) { // shops at street level: bays start above them there and run to the ground elsewhere
        const g = Math.max(F.ground(0), F.ground(L)) + .1, cut = [0, ...zones.flat(), L]; for (let i = 0; i < cut.length - 1; i++) { const a = cut[i], b = Math.max(a, cut[i + 1]); if (b - a < .05) continue; const G = between(F.at(a, 0, 0), F.at(b, 0, 0)), y = i % 2 ? yb : g, R = Math.max(1, Math.round((T - y) / 3)); if (i % 2) plainWall(G, 'flat', 0, G.L, e.y0, yb, 0, BASE); else plainWall(G, 'flat', 0, G.L, e.y0, g, 0, vary, .85); baysideWall(G, S, y, R, (T - y) / R, T, r, 0); }
        plainWall(F, 'flat', 0, L, T, TW - .1, 0, vary); if (L > 24) baysideRoof(F, S, T); continue; }
      if (s.bayside && !zones.length) { const g = (k === 2 ? Math.max(F.ground(0), F.ground(L)) : e.g0) + .1, R = Math.max(1, Math.round((T - g) / 3)), h2 = (T - g) / R; plainWall(F, 'flat', 0, L, e.y0, g, 0, vary, .85); baysideWall(F, S, g, R, h2, T, r, k === 1); for (const w of rec ? rec.front || [] : []) if (w.entrance && L > 2) { const q = w.entrance, u = (q[0] - F.x) * F.tx + (q[1] - F.z) * F.tz, o = Math.abs((q[0] - F.x) * F.nx + (q[1] - F.z) * F.nz); if (u > -3 && u < L + 3 && o < 5) { F.block('plain', 0, L, e.y0, g + 3.3, 0, 1.0, BASE); for (let y = g + .4; y < g + 3.2; y += .45) F.rect('plain', 0, L, y, y + .05, 1.01, shade(BASE, .6)); const a = Math.max(.2, L * .12), b = L - a; F.rect('f_glass_curtain', a, b, g + .02, g + 2.7, 1.03, WHITE, [0, .02, .25, .24]); F.block('plain', a - .2, b + .2, g + 2.75, g + 2.95, 1, 2.6, [70, 74, 74]); break; } } plainWall(F, 'flat', 0, L, T, TW - .1, 0, vary); if (L > 24) baysideRoof(F, S, T); continue; }
      if (s.delancey && ctx.form) { plainWall(F, 'flat', 0, L, e.y0, T, 0, [191, 120, 92]); continue; }
      if (s.delancey) { const g = k === 2 ? Math.max(F.ground(0), F.ground(L)) : e.set !== undefined ? e.set : e.g0 + .1, single1 = T - g < 6.5, corner = F.mx > 676 && F.mz < -20 && F.nx * .7 + Math.abs(F.nz) * .3 > -.3; if (corner && T - g > 9) delanceyCorner(F, e.y0, g, T, zones); else if (single1) { plainWall(F, 'flat', 0, L, e.y0, T, 0, [196, 120, 92]); if (L > 4) for (let u = 1.6; u < L - 1; u += 3) F.rect('f_flat_punched', u - .8, u + .8, g + .7, g + 2.9, .02, WHITE, [.02, .8, .23, .95]); } else { const R = Math.max(1, Math.round((T - g - 4.05) / 3)); delanceyWall(F, e.y0, g, T, R, (T - g - 4.05) / R, zones, k === 1); } continue; }
      // wall rising behind a setback or a lower wing of the same building
      if (e.set !== undefined) { const y = e.set, R = Math.max(1, Math.round((T - y) / fh0)), h2 = (T - y) / R, pr2 = prime(F); if (T - y < 2.2 || S.win === 'blank' || ctx.form) plainWall(F, S.pat, 0, L, y - .3, Math.max(T, TW - .1), 0, vary); else { plainWall(F, S.pat, 0, L, y - .6, y + .02, 0, vary); /* down to the lower roof */ const lay = relief(F, S.key, 0, L, y, R, h2, vary, { deep: S.deep, i0: S.i0, j0: S.j0, full: pr2 ? 2 : 0, end0: 1, end1: 1, fins: S.fins, finCol: S.finCol, n: e.site && e.site.n }); dress(F, lay, e.site ? { ...S, balc: e.site.balc !== '', bays: e.site.bay } : S, y, R, h2, Math.min(R, 18), r, !pr2); plainWall(F, S.pat, 0, L, T, TW - .1, 0, vary); } continue; }
      // open side: yards, lanes, courtyards
      if (k === 1) {
        const R = Math.max(1, Math.round((T - e.g0) / fh0)), h2 = (T - e.g0) / R; if (S.win === 'blank' || S.few || (r() < .3 && !S.late && !e.site) || (e.site && e.site.win === 'blank')) plainWall(F, S.pat, 0, L, e.y0, TW - .1, 0, vary, .9);
        else { plainWall(F, S.pat, 0, L, e.y0, e.g0 + .02, 0, vary, .8); let lay = 0; if (L > 5) lay = relief(F, S.key, 0, L, e.g0, R, h2, vary, { deep: S.deep, i0: S.i0, j0: S.j0, full: F.mx > 480 && S.res ? 2 : 0, end0: 1, end1: 1 }); else F.rect('f_' + S.key, 0, L, e.g0, T, 0, tint(S.pat, vary), [S.i0 / 4, 0, S.i0 / 4 + Math.max(1, Math.round(L / BAYS[S.win])) / 4, R / 4]); plainWall(F, S.pat, 0, L, T, TW - .1, 0, vary);
          if (lay && (S.balc || S.bays)) dress(F, lay, S, e.g0, R, h2, Math.min(R, 6), r, 1); }
        if (S.feat.includes('e') && !escaped && L > 6 && R > 2 && !longest) { escaped = 1; fireEscape(F, L * .5, e.g0 + h2, R - 1, h2); }
        continue;
      }
      // street front; a surveyed front overrides windows, bays, balconies, entrance and street level
      const w = e.site, S0 = S; if (w) { S = { ...S0 }; if (w.win && w.win !== S0.win) { S.win = w.win; let p = S0.pat; if (w.win === 'curtain') p = 'glass'; else if (p === 'glass') p = 'panel'; if (w.win === 'ribbon') p = 'flat'; if (w.win === 'grid' && !/brick/.test(p)) p = 'conc'; if (w.win === 'grid' && p === 'pbrick') p = 'pbrick'; if (w.win === 'arched') { if (p === 'brick') S.win = 'arched'; else { S.win = 'grid'; p = 'conc'; } } if (w.win === 'punched' && p === 'pbrick') p = 'conc'; if (p === 'siding') S.win = 'punched'; if (p === 'panel') S.win = 'punched'; if (p === 'corr') S.win = 'blank'; S.pat = p; S.key = p + '_' + S.win; S.few = false; } S.n = w.n; S.bays = w.bay || S0.bays; S.balc = w.balc !== ''; if (w.mods) S.mods = w.mods; S.canopy = w.awn ? 2 : S0.canopy; if (w.entrance) { const u = (w.entrance[0] - F.x) * F.tx + (w.entrance[1] - F.z) * F.tz, o = (w.entrance[0] - F.x) * F.nx + (w.entrance[1] - F.z) * F.nz; if (u > 0 && u < L && Math.abs(o) < 4) S.entryU = u; } }
      if (s.front) { s.front(F, S, e.y0, yb, T, TW); if (S.cor !== 0) plainWall(F, S.pat, 0, L, T, TW - .1, 0, vary); S = S0; continue; }
      let y1 = yb, rows1 = rows; if (rows) { let t = -99; for (let u = 0; u <= L; u += Math.max(1, L / 6)) t = Math.max(t, F.ground(u)); const x = Math.floor((yb - t - 3.0) / fh); if (x > 0) { rows1 += x; y1 -= x * fh; } } // downhill fronts get the storeys the slope uncovers
      streetLevel(F, { ...S, lane: !pr, entry: e === longest || L > 14 ? undefined : -1 }, y1, zones, r);
      if (rows1) {
        if (S.win === 'blank' || (S.few && rows1 < 2 && r() < .5)) plainWall(F, S.pat, 0, L, y1, T, 0, vary);
        else if (s.bayside) baysideWall(F, S, y1, rows1, fh, T, r, 0);
        else {
          const lay = relief(F, S.key, 0, L, y1, rows1, fh, vary, { deep: S.deep, i0: S.i0, j0: S.j0, span: S.span, full: pr ? (S.key === 'flat_punched' ? 2 : 3) : 0, end0: 1, end1: 1, fins: S.fins, finCol: S.finCol, n: S.n });
          if (S.pil && L > 5 && pr) { const c = tint(S.pat, S.pilCol), w = S.pilW / 2, o = S.pilO, ty = S.cor === 'classic' || S.cor === 'corbel' ? T + par - .95 : T; for (let i = 0; i <= lay.n; i++) { const u = i * lay.bw, a = i ? u - w : 0, d = i < lay.n ? u + w : L; F.rect('f_' + BLANK[S.pat], a, d, y1 + .1, ty, o, c, [a / 20, .02, d / 20, .02 + (ty - y1) / 14.4]); F.side('plain', a, y1 + .1, ty, 0, o, -1, shade(S.pilCol, .85)); F.side('plain', d, y1 + .1, ty, 0, o, 1, shade(S.pilCol, .85)); if (s.finials) F.block('plain', Math.max(0, u - w - .05), Math.min(L, u + w + .05), TW - .1, TW + .75, -.35, o + .06, S.pilCol, 'b'); } }
          dress(F, lay, S, y1, rows1, fh, Math.min(rows1, s.tower || s.modern ? 18 : 8), r, 0);
          if (s.beltAll || s.delancey) for (let j = 1; j < rows1; j++) { const y = y1 + j * fh; F.block('plain', 0, L, y - .12, y + .12, 0, .1, s.beltAll ? hexc(s.beltAll) : S.trim, 'lr'); }
          if (S.feat.includes('e') && !escaped && L > 6 && rows1 > 1) { escaped = 1; fireEscape(F, lay.u(lay.n >> 1), y1, rows1, fh, f.id === 'B146' ? [96, 98, 96] : undefined); }
        }
        if (S.belt && pr) { const o = S.belt; F.mould([[0, y1 - .16], [o, y1 - .16], [o, y1 + .14], [0, y1 + .2]], 0, S.beltCol, e.e0, e.e1); }
      }
      if (S.cor !== 0) plainWall(F, S.pat, 0, L, T, TW - .1, 0, vary);
      if (s.eave) F.mould([[0, 0], [1.1, .1], [1.1, .22], [0, .22]], T - .1, hexc(s.eave), e.e0, e.e1);
      if ((s.gable || s.zigzag || s.castle) && L > 6) parapetShape(F, S, TW, L);
      if (S.pipe && L > 5) { const u = r() < .5 ? .18 : L - .18, g = F.ground(u); if (!zones.some(z => u > z[0] - .1 && u < z[1] + .1)) { F.block('plain', u - .05, u + .05, g - .2, T, .03, .14, shade(S.wall, .72), 'tb'); F.block('plain', u - .13, u + .13, T - .3, T, .02, .24, shade(S.wall, .72)); } }
      S = S0;
    }
    if (S.cor === 0) for (const e of E) if (e.k && !e.hid && !(s.delancey && !(T - e.g0 > 9 && e.F.mx > 676 && e.F.mz < -20 && e.F.nx * .7 + Math.abs(e.F.nz) * .3 > -.3))) tileEave(e.F, T, s.delancey ? 1.0 : .6, 3.2, s.delancey ? 1.5 : 1.2, hexc(s.tile), e.e0, e.e1);
    if (ctx.terrace) for (const e of E) if (e.k && !e.hid && e.F.L > 2.5) e.F.rect('iron', .2, e.F.L - .2, T, T + 1.15, -.45, [70, 74, 76], rowUv('rail', 0, e.F.L));
    if (close && !ctx.form && area > 60 && (!ctx.surveyed || /[slk]/.test(f.feat) || s.trellis || s.setback)) roofPlant(b, f, S, E, T, area, cx, cz, r);
  }
  // battlements, curved gable or zigzag over a front
  function parapetShape(F, S, y, L) {
    const s = S.spec, c = S.wall, B = F.b('two'), P = [];
    if (s.castle) { const n = Math.round(L / 2.2); for (let i = 0; i < n; i++) F.block('plain', (i + .2) * L / n, (i + .8) * L / n, y - .05, y + .7, -.27, .05, shade(c, .95), 'b'); return; }
    if (s.zigzag) { const n = Math.round(L / 3); for (let i = 0; i < n; i++) { const a = i * L / n, w = L / n, t = F.at(a + w * .5, y + .9, .05), v = F.at(a + w * .5, y + .9, -.25); B.quad(F.at(a, y, .05), F.at(a + w, y, .05), t, t, c); B.quad(F.at(a, y, .05), t, v, F.at(a, y, -.25), S.trim); B.quad(t, F.at(a + w, y, .05), F.at(a + w, y, -.25), v, S.trim); } return; }
    const w = Math.min(16, L * .6), m = L / 2; for (let i = 0; i <= 10; i++) { const t = i / 10 * 2 - 1; P.push([m + t * w / 2, y + 2.3 * Math.pow(1 - t * t, .6)]); }
    for (let i = 0; i < P.length - 1; i++) { const [a, p] = P[i], [d, q] = P[i + 1]; for (const o of [.0, -.28]) B.quad(F.at(a, y - .1, o), F.at(d, y - .1, o), F.at(d, q, o), F.at(a, p, o), c); B.quad(F.at(a, p, .06), F.at(d, q, .06), F.at(d, q, -.3), F.at(a, p, -.3), S.trim); }
  }
  // balconies, bay stacks, sunshades and panels on a window layout
  function dress(F, lay, S, y0, rows, fh, top, r, quiet) {
    const s = S.spec, wood = S.pat === 'siding';
    if (S.bays && lay.n > 1) { const col = s.bayCol ? hexc(s.bayCol) : wood ? S.wall : mix(S.wall, S.trim, .35), step = quiet ? 4 : 2; for (let i = lay.n > 2 ? 1 : 0; i < lay.n; i += step) bayStack(F, lay.u(i), Math.min(lay.bw * .92, 3.1), .85, y0 + .04, rows, fh * .992, col, wood ? mix(S.trim, [240, 238, 230], .4) : S.trim, wood ? 'siding' : 'flat'); }
    if (S.balc) { const solid = s.white ? [240, 240, 236] : 0; for (let i = 0; i < lay.n; i++) { const hit = S.key === 'flat_punched' ? lay.col(i) === 2 && (!quiet || i % 8 < 4) : i % 4 === (S.i0 + 1) % 4; if (!hit || (S.bays && i % 2)) continue; for (let j = quiet ? 1 : 0; j < top; j++) balcony(F, lay.u(i), Math.min(lay.bw * .94, 2.9), lay.y(j) + .12, 1.25, shade(S.wall, .9), S.rail, solid && j % 2 ? solid : 0, j > 5 || quiet); } }
    if (S.accent && !quiet) for (let i = 0; i <= lay.n; i += 4) { const u = Math.min(F.L - .45, Math.max(.45, i * lay.bw)); F.block('plain', u - .4, u + .4, y0, y0 + rows * fh, 0, .12, S.accent, 'tb'); }
    if (s.shade && !quiet) for (let j = 0; j < Math.min(rows, 5); j++) for (let i = 0; i < lay.n; i++) { const u = lay.u(i), y = lay.y(j) + fh * .8; F.block('plain', u - .8, u + .8, y, y + .05, 0, .55, [125, 129, 132], 'lr'); }
  }

  // ---------- what stands on the roof. GUESS by age and use, except solar, roof decks and billboards from the features list
  function roofPlant(b, f, S, E, T, area, cx, cz, r) {
    const { box, cyl } = K, [rv, ri] = b, st = b[4], B = buf('plain', cx, cz), I = buf('iron', cx, cz), main = E.filter(e => e.k === 2).sort((p, q) => q.F.L - p.F.L)[0] || E[0], yaw = Math.atan2(-main.F.tz, main.F.tx), H = T - .05, used = [];
    const clear = (x, z) => { let m = 1e9; for (const { F } of E) { const u = Math.max(0, Math.min(F.L, (x - F.x) * F.tx + (z - F.z) * F.tz)); m = Math.min(m, Math.hypot(x - F.x - F.tx * u, z - F.z - F.tz * u)); } return m; };
    const spot = rad => { for (let k = 0; k < 26; k++) { const i = 3 * (r() * ri.length / 3 | 0), p = ri[i] * 2, q = ri[i + 1] * 2, t = ri[i + 2] * 2; let a = r(), c = r(); if (a + c > 1) { a = 1 - a; c = 1 - c; } const x = (rv[p] + (rv[q] - rv[p]) * a + (rv[t] - rv[p]) * c) / 100, z = (rv[p + 1] + (rv[q + 1] - rv[p + 1]) * a + (rv[t + 1] - rv[p + 1]) * c) / 100; if (clear(x, z) > rad + (S.cor === 0 ? 3.2 : 0) && used.every(u => Math.hypot(u[0] - x, u[1] - z) > u[2] + rad)) { used.push([x, z, rad]); return [x, z]; } } return null; };
    const grey = shade([158, 162, 163], .85 + r() * .25), c = Math.cos(yaw), s = Math.sin(yaw), at = (p, a, d) => [p[0] + a * c + d * s, p[1] - a * s + d * c]; let p;
    if (f.feat.includes('s') && (p = spot(6))) for (let i = -2; i <= 2; i++) { const a = at(p, -6, i * 2.2), q = at(p, 6, i * 2.2), a2 = at(p, -6, i * 2.2 - 1.6), q2 = at(p, 6, i * 2.2 - 1.6); I.quad([a[0], H + .25, a[1]], [q[0], H + .25, q[1]], [q2[0], H + .8, q2[1]], [a2[0], H + .8, a2[1]], [255, 255, 255], rowUv('solar', 0, 12)); }
    if (f.feat.includes('l')) { const q0 = main.F.at(main.F.L * .5, 0, -2), q = [q0[0], q0[2]], w = 6.5; box(B, q[0], H + 1.9, q[1], w, 3.3, .25, yaw, [62, 64, 66]); box(B, q[0] + s * .16, H + 2.05, q[1] + c * .16, w - .3, 3.0, .06, yaw, pick(r, [[206, 196, 172], [120, 150, 164], [198, 140, 88]])); for (const a of [-2.4, 0, 2.4]) { const v = at(q, a, 0), v2 = at(q, a, -1.6); cyl(B, [v[0], H, v[1]], [v[0], H + 2, v[1]], .09, .09, 4, [70, 72, 74], false); cyl(B, [v2[0], H, v2[1]], [v[0], H + 3.6, v[1]], .06, .06, 4, [70, 72, 74], false); } } // blank panels, no adverts
    if (S.old && st === 1 && area > 450 && S.pat !== 'glass' && r() < .55 && (p = spot(7))) { const n = area > 1100 ? 4 : 2, w = 10, X = buf('two', cx, cz), V = (a, y) => [a[0], y, a[1]]; for (let i = 0; i < n; i++) { const z0 = (i - n / 2) * 3.4, A = at(p, -w / 2, z0), D = at(p, w / 2, z0), A2 = at(p, -w / 2, z0 + 3.4), D2 = at(p, w / 2, z0 + 3.4), h = 1.7; X.quad(V(D, H), V(A, H), V(A, H + h), V(D, H + h), [96, 116, 124]); X.quad(V(A2, H), V(D2, H), V(D, H + h), V(A, H + h), grey); for (const [u, v] of [[A, A2], [D, D2]]) X.quad(V(u, H), V(v, H), V(u, H + h), V(u, H + h), grey); } } // sawtooth monitors
    else if (S.old && area > 260 && st < 5 && r() < .75) for (let k = 0; k < (area > 800 ? 3 : 1); k++) if (p = spot(2.4)) { const w = 1.3, l = 1.9, h = 1.0, q = [[-l, w], [l, w], [l, -w], [-l, -w]].map(([a, d]) => at(p, a, d)), R1 = at(p, -l, 0), R2 = at(p, l, 0), Y = H + .45, g = [128, 146, 152], X = buf('two', cx, cz), V = (a, y) => [a[0], y, a[1]]; box(B, p[0], H, p[1], l * 2, .45, w * 2, yaw, grey); X.quad(V(q[0], Y), V(q[1], Y), V(R2, Y + h), V(R1, Y + h), g); X.quad(V(q[2], Y), V(q[3], Y), V(R1, Y + h), V(R2, Y + h), g); X.quad(V(q[1], Y), V(q[2], Y), V(R2, Y + h), V(R2, Y + h), grey); X.quad(V(q[3], Y), V(q[0], Y), V(R1, Y + h), V(R1, Y + h), grey); }
    if (st >= 2 && st < 8 && area > 110 && !S.spec.bayside && (p = spot(2.6))) { const w = 3 + r(), d = 3.6 + r(), h = 2.5 + r() * .5, wc = r() < .5 ? S.wall : grey, q = at(p, 0, d / 2 + .02); box(B, p[0], H, p[1], w, h, d, yaw, shade(wc, .92)); box(B, p[0], H + h, p[1], w + .3, .14, d + .3, yaw, shade(wc, .7)); }
    if (S.old && st >= 4 && S.pat === 'brick' && r() < .4 && (p = spot(3))) { const wd = [116, 92, 70], y = H + 3; for (const [a, d] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const q = at(p, a * 1.1, d * 1.1); cyl(B, [q[0], H, q[1]], [q[0], y, q[1]], .09, .09, 4, [84, 80, 76], false); } box(B, p[0], y - .15, p[1], 2.9, .15, 2.9, yaw, [84, 80, 76]); cyl(B, [p[0], y, p[1]], [p[0], y + 3, p[1]], 1.5, 1.42, 12, wd, false); cyl(B, [p[0], y + 3, p[1]], [p[0], y + 3.9, p[1]], 1.6, .05, 12, shade(wd, .8), false); for (const v of [.5, 1.5, 2.5]) cyl(B, [p[0], y + v, p[1]], [p[0], y + v + .06, p[1]], 1.52, 1.52, 12, [60, 56, 52], false); }
    const high = T - b[2] / 100 > 21, k = high ? 0 : Math.min(2, area / 500 | 0); for (let i = 0; i < k; i++) if (p = spot(1.7)) { const w = 1.4 + r() * 1.3, h = .9 + r() * .8, d = 1.2 + r() * .8; box(B, p[0], H + .1, p[1], w, h, d, yaw, grey); const v = (a, y) => { const q = at(p, a, d / 2 + .015); return [q[0], y, q[1]]; }; I.quad(v(-w / 2, H + .25), v(w / 2, H + .25), v(w / 2, H + h), v(-w / 2, H + h), shade(grey, .75), rowUv('louvre', 0, w)); if (r() < .5) cyl(B, [p[0], H + h, p[1]], [p[0], H + h + .35, p[1]], .36, .36, 8, shade(grey, .7)); }
    if (area < 500 && !high && (p = spot(.6))) cyl(B, [p[0], H, p[1]], [p[0], H + .5 + r() * .7, p[1]], .07 + r() * .08, .09, 5, [140, 142, 142]);
    if (st > 6 && area > 500 && (p = spot(5))) { const w = 8 + r() * 4, d = 6 + r() * 3, h = 3.2; box(B, p[0], H, p[1], w, h, d, yaw, shade(S.wall, .85), [110, 110, 108]); for (const q of [-1, 1]) { const a = at(p, -w / 2, q * (d / 2 + .02)), e = at(p, w / 2, q * (d / 2 + .02)); I.quad([a[0], H + .4, a[1]], [e[0], H + .4, e[1]], [e[0], H + h - .2, e[1]], [a[0], H + h - .2, a[1]], [170, 174, 176], [0, rowUv('louvre', 0, 1)[1], w / 4, rowUv('louvre', 0, 1)[3]]); } }
    if (st > 7 && (p = spot(1))) { cyl(B, [p[0], H, p[1]], [p[0], H + 5 + r() * 3, p[1]], .05, .02, 4, [150, 152, 152], false); for (const y of [3, 3.8, 4.4]) { const a = at(p, -.5, 0), q = at(p, .5, 0); cyl(B, [a[0], H + y, a[1]], [q[0], H + y, q[1]], .02, .02, 3, [150, 152, 152], false); } }
    if (f.feat.includes('k') && area > 180) for (const e of E) if (e.k === 2 && e.F.L > 5) { const F = e.F; F.rect('iron', 1.5, F.L - 1.5, H, H + 1.15, -1.3, S.rail, rowUv('rail', 0, F.L - 3)); }
    if (S.spec.trellis) for (const e of E) if (e.k === 2 && e.F.L > 12) { const F = e.F; for (let u = 1; u < F.L - 1; u += 4) { F.block('plain', u, u + .16, T, T + 3.2, -.5, -.34, [236, 236, 232], 'tb'); F.block('plain', u, u + .16, T + 3.2, T + 3.45, -3, .5, [236, 236, 232]); } F.block('plain', .8, F.L - .8, T + 3.45, T + 3.6, -.4, -.2, [236, 236, 232]); F.block('plain', .8, F.L - .8, T + 3.45, T + 3.6, -2.4, -2.2, [236, 236, 232]); }
    if (S.spec.setback) { const w = Math.sqrt(area) * .6; box(B, cx, H, cz, w * 1.2, 3.4, w * .8, yaw, hexc(S.spec.setback)); box(B, cx, H + 1, cz, w * 1.202, 1.5, w * .802, yaw, [90, 104, 110]); box(B, cx, H + 3.4, cz, w * 1.24, .2, w * .84, yaw, [220, 218, 212]); }
  }

  // ---------- the city
  const hook = () => {
    if (!Buildings.hook || Plants.materials !== Buildings.hook) { const pm = Plants.materials; Buildings.hook = Plants.materials = m => { if (pm) pm.call(Plants, m); Buildings.materials(m); }; } // until city.js calls Buildings.materials itself
  };
  // handing over from the other processor, see City.save. Of each house only what the game asks for later; lists that are the map's own are not sent, but looked up again
  // Parts of the map behind the last street that are 50 m high and more: seen from far below only, so far.js draws them with the other towers
  Buildings.beyond = q => q.b[3] - q.b[2] > 5000 && Math.max(...q.b[8].map(e => e[1])) + Math.min(...q.b[8].map(e => e[1])) < -74000;
  Buildings.save = () => ({ raised: Buildings.raised, bents: Buildings.bents, stats: Buildings.stats, list: Buildings.list.map(({ i, id, drop, gone, special, hide, solid, c, b }) => { const o = City.d.b[i], same = o && b === o; return { i, id, drop, gone, special, hide, solid, c, b: same ? null : b.map((v, k) => o && v && typeof v === 'object' && v === o[k] ? null : v) }; }) });
  Buildings.load = (o, kit) => { K = kit; H = kit.H; shade = kit.shade; Object.assign(Buildings, o); for (const q of o.list) { const m = City.d.b[q.i]; q.b = q.b ? q.b.map((v, k) => v === null && m ? m[k] : v) : m; } hook(); };
  Buildings.build = function* (d, kit, used) {
    waiting = []; const pumps = d.bid ? d.b.filter((b, i) => SPECIAL[d.bid[i]] === 'fuel').map(b => b[8].reduce((s, e) => [s[0] + e[0] / b[8].length, s[1] + e[1] / b[8].length], [0, 0])) : []; Buildings.pumps = (x, z) => pumps.some(p => Math.hypot(p[0] - x, p[1] - z) < 3000); // in centimetres, as the list has them
    Buildings.fronts = (d.shops || []).map(([x, z, yaw, w, , kind, , , , status]) => [x / 100, z / 100, Math.sin(yaw), Math.cos(yaw), w / 100, kind === 'garage' && Buildings.pumps(x, z) ? 'market' : kind, status === 3]); // beside pumps a garage is the small shop where one pays
    Buildings.doors = []; Buildings.leaves = []; Buildings.rooms = [];
    const survey = {}; for (const r of d.site && d.site.buildings || []) if (r.id) for (const k of String(r.id).split('/')) survey[k.trim()] = mergeRec(survey[k.trim()], r);
    K = kit; d0 = d; USED = used; H = kit.H; shade = kit.shade; for (const k in window.Heroes ? Heroes.list : {}) SPECIAL[k] = 'hero';  const list = [], byId = Buildings.byId = {};
    hook();
    d.b.forEach((b, i) => { const ed = b[8]; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, a = 0; for (const e of ed) { x0 = Math.min(x0, e[0]); x1 = Math.max(x1, e[0]); z0 = Math.min(z0, e[1]); z1 = Math.max(z1, e[1]); a += (e[0] * e[3] - e[2] * e[1]) / 2e4; } list.push({ b, i, x0: x0 / 100, x1: x1 / 100, z0: z0 / 100, z1: z1 / 100, area: Math.abs(a), top: b[3] / 100, id: d.bid && d.bid[i] || null, trim: d.trim ? d.trim[i] : -1 }); });
    const inside = (q, x, z) => { if (x < q.x0 || x > q.x1 || z < q.z0 || z > q.z1) return false; let c = false; for (const e of q.b[8]) { const ax = e[0] / 100, az = e[1] / 100, bx = e[2] / 100, bz = e[3] / 100; if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) c = !c; } return c; };
    const heart = q => { const [rv, ri] = q.b; let best = -1, p = [0, 0]; for (let i = 0; i < ri.length; i += 3) { const a = ri[i] * 2, b = ri[i + 1] * 2, c = ri[i + 2] * 2, s = Math.abs((rv[b] - rv[a]) * (rv[c + 1] - rv[a + 1]) - (rv[c] - rv[a]) * (rv[b + 1] - rv[a + 1])); if (s > best) { best = s; p = [(rv[a] + rv[b] + rv[c]) / 300, (rv[a + 1] + rv[b + 1] + rv[c + 1]) / 300]; } } return p; };
    yield; for (const q of list) q.c = heart(q); for (const q of list) if (q.id) byId[q.id] = q;
    yield; for (const k in facts) if (!byId[k]) { const f = facts[k], hit = list.filter(q => !q.id && inside(q, f.x, f.z)).sort((p, q) => q.area - p.area)[0]; if (hit) { hit.id = k; byId[k] = hit; } } // d.bid has gaps; find the rest by position
    if (byId.B294) byId.B294.drop = byId.B294.gone = 1; // a 2010 roof strip across Willie Mays Plaza that the 2023 lidar no longer shows; it would block the gate
    const recOf = q => { const k = d.bsite ? d.bsite[q.i] : -1; if (k >= 0) return d.site.buildings[k]; const r = survey[q.id] || survey['#' + q.i]; return r && (survey[q.id] || (r.roof || []).some(p => (p.p || []).some(([x, z]) => x > q.x0 - 3 && x < q.x1 + 3 && z > q.z0 - 3 && z < q.z1 + 3))) ? r : undefined; /* the numbers are those of an older list: a record that lies elsewhere belongs to another house */ };
    yield; for (const q of list) { const rec = recOf(q); if (rec && (rec.roof || []).length > 1) for (const p of list) if (p !== q && p.area < q.area * .98 && inside(q, ...p.c) && !recOf(p) && !SITES.some(s => p.area < s[3] && inside(p, s[0], s[1]))) p.drop = 1; } // a survey replaces the map's own part outlines
    // some outlines are drawn twice: a whole complex and the parts it is made of (OSM building:part). Keep the parts where they cover it, else what stands higher
    yield; for (const q of list) { const parts = list.filter(p => p !== q && !p.drop && p.area < q.area * 1.2 && !(p.area > q.area * .9 && p.i < q.i) && inside(q, ...p.c)); if (!parts.length) continue; const cover = parts.reduce((s, p) => s + p.area, 0) / q.area; if (cover > .8) { q.drop = 1; for (const p of parts) p.parent = q, p.group = q.i + 1; } else for (const p of parts) if (p.top <= q.top + .5) p.drop = 1; else p.parent = q, p.group = q.i + 1; }
    // surveyed roofs: replace an outline by its real blocks, or add what stands on it
    yield; for (const q of list.slice()) { const rec = q.drop ? null : recOf(q); if (!rec) continue; q.rec = rec; q.group = q.i + 1; if (rec.floors && +rec.floors > 0 && +rec.floors < 70) { q.b = q.b.slice(); q.b[4] = Math.round(+rec.floors); } if (SPECIAL[q.id] || SITES.some(s => q.area < s[3] && inside(q, s[0], s[1])) || /oracle park/i.test(rec.id) || /membrane hall/i.test(rec.look || '') || OPEN.test(rec.look || '')) continue; const s = splitBySurvey(q, rec); if (!s) continue; if (!s.whole) { q.b = q.b.slice(); q.b[3] = s.T0 * 100; q.top = s.T0; q.roofC = s.c; q.pitched = s.pitched; } for (const p of s.out) { if (p.patch) { const T = ears(p.patch), B = buf('plain', ...p.patch[0]), o = B.p.length / 3; for (const v of p.patch) B.v(v[0], p.y, v[1], 0, 1, 0, 0, 0, hexc(p.c)); for (const i of T) B.i.push(o + i); const y0 = p.base === undefined ? s.T0 : p.base; if (p.y > y0 + .15) ring(p.patch).forEach(F => F.rect('plain', 0, F.L, y0 - (p.base === undefined ? 5 : 0), p.y, 0, [150, 152, 154])); continue; } if (!p.b) { (q.forms = q.forms || []).push(p); continue; } let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const a of p.P) { x0 = Math.min(x0, a[0]); x1 = Math.max(x1, a[0]); z0 = Math.min(z0, a[1]); z1 = Math.max(z1, a[1]); } const n = { b: p.b, i: list.length, x0, x1, z0, z1, area: areaOf(p.P), top: p.top, id: null, sid: q.id, trim: q.trim, rec, forms: p.form ? [p] : null, pitched: !!p.form, terrace: p.terrace, split: 1, group: q.group, roofC: p.c, on: p.on }; n.c = heart(n); list.push(n); } if (s.whole) q.drop = 1; }
    // every edge of every outline collides, also where a party wall is only partly shared
    yield; for (const q of list) if (q.i < d.b.length && !q.gone && !(SPECIAL[q.id] === 'fuel') && !['B291', 'B320'].includes(q.id) && !(recOf(q) && OPEN.test(recOf(q).look || ''))) for (const e of q.b[8]) kit.addSeg(e[0] / 100, e[1] / 100, e[2] / 100, e[3] / 100);
    const placed = new Set((d.bsite || []).filter(k => k >= 0).map(k => d.site.buildings[k])); // new structures that city.json already carries as outlines
    yield; for (const k in survey) if (!placed.has(survey[k]) && (survey[k].new || /^(new|canopy)/i.test(k)) && !/oracle park/i.test(k)) for (const n of newFromSurvey(survey[k], list.length)) if (n.open && /Muni shelter/.test(k)) continue; /* street.js builds the canopies of the stops */ else if (n.open) openRoof(n.open, n.y, n.top, n.kind, n.c); else if (n.tent) { hall(n.tent, n.y, n.h); ring(n.tent).forEach(solid); } else { list.push(n); ring(n.b[8].map(e => [e[0] / 100, e[1] / 100])).forEach(solid); }
    if (list.some(q => q.id === 'B007' && !q.drop && q.top - q.b[2] / 100 > 30)) for (const q of list) if (q.id !== 'B007' && q.c[0] > -231 && q.c[0] < -171 && q.c[1] > -242.5 && q.c[1] < -194) q.drop = 1;
    const live = list.filter(q => !q.drop), cells = new Map(); for (const q of live) { q.special = SPECIAL[q.id] || (SITES.find(s => q.area < s[3] && inside(q, s[0], s[1])) || [])[2]; const look = q.rec ? q.rec.id + ' ' + (q.rec.look || '') : ''; if (/oracle park/i.test(q.rec ? q.rec.id : '')) q.special = 'park'; else if (/membrane hall/i.test(look)) q.special = 'tent'; else if (!q.special && OPEN.test((q.rec || {}).look || '')) q.special = 'open'; if (q.special === 'quincy' && q.top - q.b[2] / 100 < 30) q.special = 0; for (let i = Math.floor(q.x0 / 40); i <= Math.floor(q.x1 / 40); i++) for (let j = Math.floor(q.z0 / 40); j <= Math.floor(q.z1 / 40); j++) { const k = i + ',' + j; cells.has(k) ? cells.get(k).push(q) : cells.set(k, [q]); } }
    const topAt = (x, z, b) => { let t = null; for (const q of cells.get(Math.floor(x / 40) + ',' + Math.floor(z / 40)) || []) if (q.b !== (b.src || b) && !q.special && (!t || q.top > t.top) && inside(q, x, z)) t = q; return t; };
    Buildings.list = list; Buildings.sill = 0; const none = { id: '', year: 0, use: '-', feat: '', trim: -1 };
    yield; for (const q of live) {
      yield;
      if (q.special || Buildings.beyond(q)) continue; const w = q.parent, f = { ...none, ...(facts[w && w.id || q.id || q.sid] || {}), rec: q.rec }; if (q.trim >= 0) f.trim = q.trim; let b = q.b; own = b[8];
      if (w) { b = b.slice(); b.src = q.b; b[5] = w.b[5]; b[6] = w.b[6]; b[7] = w.b[7]; } // parts take the material and colour of their complex
      building(b, f, { topAt, shops: d.shops, parts: !!w || q.split, form: q.pitched, group: q.group || w && w.i + 1, roofC: q.roofC, terrace: q.terrace, on: q.on, surveyed: !!q.rec });
      for (const p of q.forms || []) if (!(q.id === 'W012' && p.form.kind === 'shed')) roofForm(p.form.kind, p.P, p.y + .02, /^#/.test(p.form.c || '') ? hexc(p.form.c) : [150, 148, 142]);
      if (HAND[q.id] && !(q.rec && (q.rec.roof || []).some(p => p.kind === 'hip'))) handRoof(q.id, q.top, SPEC[q.id] && SPEC[q.id].wall ? hexc(SPEC[q.id].wall) : K.hex(b[7]), (x, z) => inside(q, x, z));
    } TOP = 1e9;
    tally('build');
  };

  // ================= landmarks =================
  const STEEL = [150, 154, 156], CONC = [176, 171, 160], CREAM = [228, 221, 207], DARK = [46, 49, 52];
  const line = (B, a, b, r, c, n = 5) => K.cyl(B, a, b, r, r, n, c, false);
  // corner points in order -> walls facing outward
  const ring = P => { let a = 0; P.forEach((p, i) => { const q = P[(i + 1) % P.length]; a += p[0] * q[1] - q[0] * p[1]; }); const R = a > 0 ? P : P.slice().reverse(); return R.map((p, i) => { const q = R[(i + 1) % R.length]; return new Face(p[0], p[1], q[0], q[1]); }); };
  const solid = F => K.addSeg(F.x, F.z, F.x + F.tx * F.L, F.z + F.tz * F.L);
  const lid = (mat, P, y, c, up = 1) => { let a = 0; P.forEach((p, i) => { const q = P[(i + 1) % P.length]; a += p[0] * q[1] - q[0] * p[1]; }); const B = buf(mat, P[0][0], P[0][1]), k = P.map(p => B.v(p[0], y, p[1], 0, up, 0, p[0] / 6, p[1] / 6, c)); for (let i = 1; i < P.length - 1; i++) (a > 0) === (up > 0) ? B.i.push(k[0], k[i + 1], k[i]) : B.i.push(k[0], k[i], k[i + 1]); };
  const lidOf = (mat, b, y, c, up = 1) => { const [rv, ri] = b, B = buf(mat, rv[0] / 100, rv[1] / 100), o = B.p.length / 3; for (let i = 0; i < rv.length; i += 2) B.v(rv[i] / 100, y, rv[i + 1] / 100, 0, up, 0, rv[i] / 600, rv[i + 1] / 600, c); for (let i = 0; i < ri.length; i += 3) up > 0 ? B.i.push(o + ri[i], o + ri[i + 1], o + ri[i + 2]) : B.i.push(o + ri[i], o + ri[i + 2], o + ri[i + 1]); };
  const facesOf = b => b[8].map(e => new Face(e[0] / 100, e[1] / 100, e[2] / 100, e[3] / 100));
  // a row of round-headed openings: n from u0 to u1, each w wide, spring line at ys, wall from y0 to y1. sill = height of the opening's foot. back(F, a, b, y0, ytop, o) fills it
  function arcade(F, u0, u1, n, w, y0, y1, sill, ys, deep, pat, wall, back, rise = w / 2) {
    const c = tint(BLANK[pat].split('_')[0], wall), mat = 'f_' + BLANK[pat], uv = (a, b, p, q) => [a / 20, p / 14.4, b / 20, q / 14.4], bw = (u1 - u0) / n, N = w > 3 ? 10 : 6, B = F.b(mat); let x = u0;
    for (let i = 0; i < n; i++) {
      const m = u0 + (i + .5) * bw, a = m - w / 2, b = m + w / 2, cv = q => ys + rise * Math.sin(Math.PI * q / N), cu = q => m - Math.cos(Math.PI * q / N) * w / 2; F.rect(mat, x, a, y0, y1, 0, c, uv(x, a, y0, y1)); if (sill > y0) { const door = sill < F.ground(m) + .3; if (door) F.rect('plain', a, b, y0, sill, 0, [118, 114, 106]); else F.rect(mat, a, b, y0, sill, 0, c, uv(a, b, y0, sill)); F.up('plain', a, b, sill, -deep, door ? .02 : .06, door ? [124, 120, 112] : shade(wall, 1.05)); } // before a door lies a threshold of stone, not a strip of painted wall
      F.side('plain', a, sill, ys, -deep, 0, 1, shade(wall, .7)); F.side('plain', b, sill, ys, -deep, 0, -1, shade(wall, .7));
      for (let q = 0; q < N; q++) { const p = cu(q), r = cu(q + 1), k = B.p.length / 3; for (const [u, y] of [[p, cv(q)], [r, cv(q + 1)], [r, y1], [p, y1]]) B.v(...F.at(u, y, 0), F.nx, 0, F.nz, u / 20, y / 14.4, c); B.i.push(k, k + 1, k + 2, k, k + 2, k + 3); F.b('plain').quad(F.at(p, cv(q), -deep), F.at(r, cv(q + 1), -deep), F.at(r, cv(q + 1), 0), F.at(p, cv(q), 0), shade(wall, .55)); }
      back(F, a, b, sill, ys + rise, -deep, i); x = b;
    }
    F.rect(mat, x, u1, y0, y1, 0, c, uv(x, u1, y0, y1));
  }
  const sashBack = (col = WHITE) => (F, a, b, y0, y1, o) => F.rect('f_conc_grid', a, b, y0, y1, o, col, [.44 / 17.6, 1 - 2.92 / 14.4, 3.96 / 17.6, 1 - .62 / 14.4]);
  const rollBack = (col, h) => (F, a, b, y0, y1, o) => { F.rect('iron', a, b, y0, y0 + h, o, col, [0, 1 - ROW.slat[1] / AT, (b - a) / 4, 1 - ROW.slat[0] / AT]); F.rect('plain', a, b, y0 + h, y0 + h + .35, o + .02, shade(col, .6)); F.rect('f_conc_grid', a, b, y0 + h + .35, y1, o, WHITE, [.44 / 17.6, 1 - 2.92 / 14.4, 3.96 / 17.6, 1 - .62 / 14.4]); };

  // ---------- Oracle Park. SOURCED (2016 street photos, aerial, 2023 lidar): dark orange-red brick with cream bands, brick front 21.3 m high for x 88-205 and 13.7 m for x 206-262,
  // pairs of dark-green gridded windows between flat piers, two 14 x 13 m clock towers with eaves at 30 m, green pyramids to 36 m and flagpoles to 44 m, open dark-green steel behind,
  // roof ring at 36.7 m, light towers to 56 m, club building 14.3 m. GUESS: bay widths, stand rows
  function ballpark(d) {
    const brick = [150, 72, 52], cream = [222, 212, 190], green = [54, 84, 78], steel = [62, 80, 82], bt = tint('brick', brick), rec = (d.site && d.site.buildings || []).find(r => /oracle park/i.test(r.id || '')), y = Math.min(City.h(100, 270), City.h(250, 270)) + .15, base = y - .5, grey = [168, 166, 158];
    // plinth, tall green street openings, then rows of paired gridded windows between flat piers
    const front = (F, H1, street = 1) => {
      solid(F); const n = Math.max(1, Math.round(F.L / 6.6)), bw = F.L / n, g0 = 6.6, rows = Math.max(1, Math.round((H1 - g0 - 1.2) / 4.5)), fh = (H1 - g0 - 1.2) / rows; plainWall(F, 'conc', 0, F.L, base, y + .7, .06, cream);
      if (street) { for (let i = 0; i < n; i++) { const a = i * bw, p = a + bw * .16, q = a + bw * .84; plainWall(F, 'brick', a, p, y + .7, y + g0, 0, brick); plainWall(F, 'brick', q, a + bw, y + .7, y + g0, 0, brick); plainWall(F, 'brick', p, q, y + 5.7, y + g0, 0, brick); F.rect('f_conc_grid', p, q, y + .7, y + 5.7, -.7, [196, 226, 214], [.44 / 17.6, 1 - 2.92 / 14.4, 3.96 / 17.6, 1 - .62 / 14.4]); F.side('plain', p, y + .7, y + 5.7, -.7, 0, 1, shade(brick, .7)); F.side('plain', q, y + .7, y + 5.7, -.7, 0, -1, shade(brick, .7)); F.down('plain', p, q, y + 5.7, -.7, 0, shade(brick, .5)); F.up('plain', p, q, y + .7, -.7, .06, cream); F.block('plain', p - .1, q + .1, y + 5.6, y + 5.95, 0, .16, cream, 'lr'); F.block('plain', (p + q) / 2 - .16, (p + q) / 2 + .16, y + .7, y + 5.7, -.7, -.45, green, 'tb'); } }
      else plainWall(F, 'brick', 0, F.L, y + .7, y + g0, 0, brick);
      relief(F, 'brick_grid', 0, F.L, y + g0, rows, fh, brick, { deep: .4, n, end0: 1, end1: 1 }); plainWall(F, 'brick', 0, F.L, y + H1 - 1.2, y + H1, 0, brick);
      for (let i = 0; i <= n; i++) { const u = Math.min(F.L - .55, Math.max(.55, i * bw)); F.rect('f_brick_blank', u - .55, u + .55, y + .7, y + H1 - .9, .28, bt, [0, 0, .055, H1 / 14.4]); for (const s of [-1, 1]) F.side('plain', u + s * .55, y + .7, y + H1 - .9, 0, .28, s, shade(brick, .8)); }
      for (const [u, o] of H1 > 15 ? [[g0 - .5, .4], [11, .4], [H1 - .9, .5]] : [[g0 - .5, .4], [H1 - .9, .5]]) F.mould([[0, u - .1], [o, u + .1], [o, u + .5], [0, u + .65]], y, cream, null, null); F.mould([[0, H1 - .15], [.2, H1 - .05], [.2, H1 + .3], [-.5, H1 + .3], [-.5, H1 - 1.5]], y, cream, null, null);
    };
    front(new Face(88, 278, 205.6, 278), 21.3); front(new Face(205.6, 278, 262.3, 278), 13.7); { const F = new Face(262.3, 278, 268.7, 278.6); solid(F); for (const [a, b] of [[0, .8], [F.L - .8, F.L]]) plainWall(F, 'brick', a, b, base, y + 7.5, 0, brick); F.rect('iron', .8, F.L - .8, y, y + 3.4, -.3, green, [0, rowUv('rail', 0, 1)[1], 1, rowUv('rail', 0, 1)[3]]); F.block('plain', 0, F.L, y + 5.4, y + 6.9, -.2, .3, green); F.rect('plain', 0, F.L, y, y + 7.4, -2, [40, 44, 44]); }
    { const F = new Face(205.6, 278, 205.6, 290); plainWall(F, 'brick', 0, F.L, y + 13, y + 21.3, 0, brick); }
    lid('roof', [[88, 278], [205.6, 278], [205.6, 286], [130, 286.5], [105, 296], [89, 299.5]], y + 21.1, grey); lid('roof', [[205.6, 278], [262.3, 278], [262.3, 292], [240, 288], [205.6, 285]], y + 13.4, [226, 214, 200]); { const F = new Face(205.6, 278.6, 262.3, 278.6); F.rect('iron', 0, F.L, y + 13.9, y + 15, 0, green, rowUv('rail', 0, F.L)); }
    { const F = new Face(88, 278, 205.6, 278), m = F.L - 66; F.rect('iron', m - 9, m + 9, y + 22, y + 24.5, .1, WHITE, cellUv('park')); for (const u of [-8, 0, 8]) line(F.b('plain'), F.at(m + u, y + 21.3, -.1), F.at(m + u, y + 24.2, -.1), .06, DARK, 4); } // plain lettering, no club marks
    // clock towers
    for (const [x0, x1, z0, z1] of [[74, 88, 278.4, 291.5], [268.7, 281.6, 278.4, 291]]) {
      const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, P = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
      for (const F of ring(P)) { solid(F); const m = F.L / 2, st = 1.5; plainWall(F, 'conc', 0, F.L, base, y + .7, .06, cream); plainWall(F, 'brick', 0, m - st, y + .7, y + 27, 0, brick); plainWall(F, 'brick', m + st, F.L, y + .7, y + 27, 0, brick); plainWall(F, 'brick', m - st, m + st, y + 17.6, y + 27, 0, brick); F.rect('f_glass_curtain', m - st, m + st, y + .7, y + 17.6, -.45, WHITE, [0, 0, .24, 1]); for (const s of [-1, 1]) F.block('plain', m + s * st - .25, m + s * st + .25, y + .7, y + 17.9, -.45, .2, cream, 'b'); F.block('plain', m - st - .4, m + st + .4, y + 17.5, y + 18.1, -.45, .3, cream);
        for (const u of [.75, F.L - .75]) F.block('f_brick_blank', u - .75, u + .75, y + .7, y + 26.4, 0, .25, bt, 'tb'); F.rect('iron', m - 2.6, m + 2.6, y + 19.4, y + 24.6, .1, WHITE, cellUv('clock')); for (const [u, o] of [[6.2, .35], [18.6, .3]]) F.mould([[0, u - .1], [o, u + .1], [o, u + .45], [0, u + .6]], y, cream, 1, 1); F.mould([[0, 26.4], [.45, 27], [.45, 27.8], [.2, 28], [.2, 29.2], [.9, 29.7], [.9, 30.1], [0, 30.2]], y, cream, 1, 1); }
      const s = .9, c = [[x0 - s, z1 + s], [x1 + s, z1 + s], [x1 + s, z0 - s], [x0 - s, z0 - s]].map(p => [p[0], y + 30.1, p[1]]), A = [cx, y + 36, cz], X = buf('plain', cx, cz); for (let i = 0; i < 4; i++) X.quad(c[i], c[(i + 1) % 4], A, A, [84, 128, 118]); line(X, A, [cx, y + 44, cz], .09, [214, 214, 208], 5);
    }
    // Willie Mays Gate: 21 m brick portal with an open court behind and a glass canopy in front; east block; club building on 3rd St
    { const F = new Face(47, 303, 69, 299.5), g = City.h(58, 298) + .15, sg = F.L / 2; solid(F); for (const [a, b] of [[0, 2.6], [F.L - 2.6, F.L]]) { plainWall(F, 'brick', a, b, g - .5, g + 21, 0, brick); F.block('f_brick_blank', a + .3, b - .3, g, g + 20, 0, .3, bt, 'tb'); } plainWall(F, 'brick', 2.6, F.L - 2.6, g + 13.5, g + 21, 0, brick); F.rect('plain', 2.6, F.L - 2.6, g, g + 13.5, -6, [58, 62, 60]); for (const [u, d] of [[2.6, 1], [F.L - 2.6, -1]]) F.side('plain', u, g, g + 13.5, -6, 0, d, shade(brick, .7)); F.down('plain', 2.6, F.L - 2.6, g + 13.5, -6, 0, shade(brick, .5)); for (let i = 0; i <= 5; i++) { const u = 2.6 + (F.L - 5.2) * i / 5; F.block('plain', u - .15, u + .15, g, g + 13.5, -.6, -.3, green, 'tb'); } F.rect('iron', 2.6, F.L - 2.6, g, g + 3, -.45, green, [0, rowUv('rail', 0, 1)[1], 4, rowUv('rail', 0, 1)[3]]); F.rect('iron', sg - 7.5, sg + 7.5, g + 15.2, g + 17.4, .12, WHITE, cellUv('park')); for (const u of [13.2, 20.2]) F.mould([[0, u], [.35, u + .15], [.35, u + .6], [0, u + .75]], g, cream, null, null);
      F.b('two').quad(F.at(.5, g + 8.2, 4.8), F.at(F.L - .5, g + 8.2, 4.8), F.at(F.L - .5, g + 8.7, 0), F.at(.5, g + 8.7, 0), [150, 176, 180]); for (let i = 0; i <= 6; i++) line(F.b('plain'), F.at(.6 + (F.L - 1.2) * i / 6, g + 8.1, 4.8), F.at(.6 + (F.L - 1.2) * i / 6, g + 10.6, 0), .07, green, 4); for (const G of [new Face(69, 299.5, 74, 291.5), new Face(45.3, 307.7, 47, 303)]) { solid(G); plainWall(G, 'brick', 0, G.L, g - .5, g + 21, 0, brick); } lid('roof', [[47, 303], [69, 299.5], [69, 309.5], [48.5, 313]], g + 21, [122, 63, 51]); }
    { const F = new Face(288, 288.5, 288, 331); front(F, 20.6, 0); const G = new Face(281.6, 288.5, 288, 288.5); solid(G); plainWall(G, 'brick', 0, G.L, base, y + 20.6, 0, brick); const E = new Face(288, 331, 276.6, 331); solid(E); plainWall(E, 'brick', 0, E.L, base, y + 20.6, 0, brick); lid('roof', [[276.6, 288.5], [288, 288.5], [288, 331], [276.6, 331]], y + 20.6, grey);
      // From South Beach Park the name stands over the east wall. Estimate 26 m of lettering, capitals 3 m tall (data/out_ballpark.md).
      const m = F.L / 2, B = F.b('plain');
      F.rect('iron', m - 13.7, m + 13.7, y + 21.2, y + 26.4, -.25, WHITE, cellUv('park'));
      for (const u of [-12, -6, 0, 6, 12]) line(B, F.at(m + u, y + 20.5, -.52), F.at(m + u, y + 25.1, -.52), .09, steel, 4);
      for (const h of [22.5, 25]) line(B, F.at(m - 13.2, y + h, -.37), F.at(m + 13.2, y + h, -.37), .09, steel, 4);
    }
    { const P = [[16.5, 311], [45.3, 307.7], [52.3, 353.8], [16.5, 360]], g = City.h(20, 335) + .15, H1 = 14.3; for (const F of ring(P)) { solid(F); const west = F.nx < -.9; plainWall(F, 'brick', 0, F.L, g - .5, g + 1, 0, brick); if (west) { streetLevel(F, { pat: 'brick', gmat: 'groundb', base: brick, mods: ['sash', 'sash', 'sash', 'entry'], canopy: 0 }, g + 4.4, [], stream(77)); relief(F, 'conc_grid', 0, F.L, g + 4.4, 2, 4.4, green, { deep: .35, n: Math.round(F.L / 6.2), end0: 1, end1: 1 }); F.block('plain', 1, F.L - 1, g + 3.9, g + 4.15, 0, 2.6, green); } else plainWall(F, 'brick', 0, F.L, g + 1, g + H1 - 1.1, 0, brick); plainWall(F, 'brick', 0, F.L, g + 13.2, g + H1, 0, brick); if (west) { const n = Math.round(F.L / 6.2); for (let i = 0; i <= n; i++) { const u = Math.min(F.L - .6, Math.max(.6, i * F.L / n)); F.block('f_brick_blank', u - .6, u + .6, g, g + 13.3, 0, .3, bt, 'tb'); } } F.mould([[0, H1 - 1.2], [.25, H1 - 1.1], [.25, H1 - .7], [0, H1 - .6]], g, cream, null, null); F.mould([[0, H1 - .1], [1.3, H1 + .05], [1.3, H1 + .2], [-.3, H1 + .25]], g, green, 1, 1); } lid('roof', P, g + H1 + .1, [228, 226, 220]); }
    // the lower, plainer pieces round the back come straight from the survey
    for (const p of rec ? rec.roof : []) { if (!p.p || p.p.length < 3 || +p.top > 24 || +p.top < 5 || p.p.some(v => v[1] < 330) && !(+p.top > 9 && p.p.every(v => v[1] > 350))) continue; const P = clean(p.p); for (const F of ring(P)) { solid(F); plainWall(F, +p.top > 12 ? 'brick' : 'conc', 0, F.L, y - 1.2, y + +p.top, 0, +p.top > 12 ? brick : [150, 146, 138]); F.rect('iron', 0, F.L, y + +p.top, y + +p.top + 1.1, -.2, green, rowUv('rail', 0, F.L)); } const T = ears(P), B = buf('roof', ...P[0]), o = B.p.length / 3; for (const v of P) B.v(v[0], y + +p.top, v[1], 0, 1, 0, v[0] / 6, v[1] / 6, hexOk(p.c) ? hexc(p.c) : grey); for (const i of T) B.i.push(o + i); }
    // stands: open green steelwork, the grey underside of the upper deck, seats falling to the field, the roof ring on top
    const O = [[83, 424], [76.6, 390], [71, 355], [72, 335], [76, 318], [84, 304], [95, 294], [113, 285.5], [130, 282], [150, 280.6], [180, 280.6], [206, 282.5], [240, 287.5], [262, 293], [272, 312], [276, 336]], N = [[103.5, 427.9], [98, 390], [92.7, 351.8], [94, 335], [99, 323], [105.5, 314], [113, 308], [122, 303.8], [134, 301.5], [149.1, 300.4], [180, 300.1], [203, 301.5], [238, 307], [252, 310], [257.5, 320], [257, 338.7]], seat = [48, 78, 66], under = [128, 130, 128], X = buf('two', 150, 290), p3 = (p, h) => [p[0], y + h, p[1]], f = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    for (let i = 0; i < O.length - 1; i++) { const a = O[i], b = O[i + 1], c = N[i], e = N[i + 1], F = new Face(a[0], a[1], b[0], b[1]), L = F.L;
      X.quad(p3(a, 33), p3(b, 33), p3(e, 19.5), p3(c, 19.5), seat); X.quad(p3(f(a, c, .1), 13), p3(f(b, e, .1), 13), p3(f(b, e, 1.5), 2), p3(f(a, c, 1.5), 2), seat); X.quad(p3(c, 19), p3(e, 19), p3(b, 29.5), p3(a, 29.5), under); X.quad(p3(e, 19.5), p3(c, 19.5), p3(c, 18), p3(e, 18), steel);
      const i2 = f(a, c, .36), j2 = f(b, e, .36); X.quad(p3(a, 36.7), p3(b, 36.7), p3(j2, 36.2), p3(i2, 36.2), [72, 104, 122]); F.rect('plain', 0, L, y + 35.8, y + 36.75, .02, [66, 98, 114]); F.rect('iron', 0, L, y + 29.5, y + 33.2, 0, steel, rowUv('lattice', 0, L * 1.1)); F.rect('two', 0, L, y + 21, y + 22.2, -.05, steel); F.rect('iron', 0, L, y + 22.2, y + 23.4, -.05, steel, rowUv('rail', 0, L));
      const m = Math.max(1, Math.round(L / 9)); for (let j = 0; j <= m; j++) { const q = f(a, b, j / m), r = f(c, e, j / m), t = f(q, r, .75), B = buf('plain', ...q); line(B, p3(q, 9), p3(q, 36.4), .3, steel, 5); line(B, p3(q, 21.5), p3(t, 21.8), .26, steel, 4); line(B, p3(q, 29), p3(t, 21.6), .2, steel, 4); line(B, p3(q, 33.4), p3(f(q, r, .34), 36.2), .16, steel, 4); } }
    for (const [A, B2, face] of [[[146, 280], [180.7, 280], 1], [[206, 282], [240, 288], 1], [[74.3, 365.5], [82, 412], -1]]) { const F = new Face(A[0], A[1], B2[0], B2[1]), P = F.b('plain'), L = F.L; for (const u of [1.5, L / 2, L - 1.5]) for (const o of [-1.4, 1.4]) line(P, F.at(u, y + 30, o), F.at(u, y + 55.4, o), .24, steel, 5); for (const o of [-1.4, 1.4]) { F.rect('iron', 1.5, L - 1.5, y + 38, y + 47, o, steel, rowUv('lattice', 0, L * .45)); } for (let r = 0; r < 5; r++) { F.block('plain', .4, L - .4, y + 47.6 + r * 1.55, y + 48.7 + r * 1.55, -1.9, -1.5, [70, 78, 78]); F.b('plain').quad(F.at(L - .6, y + 47.7 + r * 1.55, -1.93), F.at(.6, y + 47.7 + r * 1.55, -1.93), F.at(.6, y + 48.6 + r * 1.55, -1.93), F.at(L - .6, y + 48.6 + r * 1.55, -1.93), [232, 234, 228]); } }
    // Willie Mays statue, 2.7 m of bronze on a plinth. SOURCED position and height, simplified figure
    { const x = 20.8, z = 281, y0 = City.h(x, z) + .15, B = buf('plain', x, z), br = [92, 74, 52], cyl = K.cyl; K.box(B, x, y0, z, 2.6, 1.2, 2.6, 0, [143, 138, 128]); cyl(B, [x, y0 + 1.2, z], [x + .1, y0 + 2.5, z], .26, .3, 8, br); cyl(B, [x + .1, y0 + 2.5, z], [x + .15, y0 + 3.3, z], .33, .2, 8, br); cyl(B, [x + .15, y0 + 3.35, z], [x + .15, y0 + 3.75, z], .17, .15, 8, br); cyl(B, [x, y0 + 3.0, z], [x + 1.0, y0 + 3.6, z + .3], .09, .07, 6, br); cyl(B, [x + 1, y0 + 3.6, z + .3], [x + 1.7, y0 + 4.0, z - .3], .05, .07, 6, br); K.addPost(x, z, 1.6, 3); }
  }

  // ---------- Caltrain, 4th and King. SOURCED (survey, station pages): low 1970s hall 4.8 m high with a deep pale concrete fascia, coffered soffit and square columns, brown brick set back
  // behind them on 4th St; a 6.5 m glazed concourse with yellow frames along the tracks; separate flat canopies on dark-green steel, red letters on the Townsend one; pale-blue platform canopies
  function caltrain(d) {
    const blue = [143, 180, 200], yel = [206, 170, 70], conc = [196, 190, 178], brn = [124, 92, 74], grn = [63, 92, 80], q = Buildings.byId.B161; if (q) {
      const g = City.h(-300, 175) + .1, T = g + 4.8, x0 = -314, x1 = -290.2, z0 = 153.3, z1 = 197.4, hall = ring([[x0, z0], [x1, z0], [x1, z1], [x0, z1]]), shops = d.shops.map(s => [s[0] / 100, s[1] / 100, s[3] / 200]);
      for (const F of hall) { F.mould([[0, 3.75], [.02, 3.75], [.02, 4.8], [-.4, 4.85]], g, conc, 1, 1); if (F.nx < -.5) continue; const back = F.nx > .5 ? 4 : 2.6, n = Math.round(F.L / 5.4); F.down('plain', 0, F.L, g + 3.75, -back, 0, shade(conc, .62)); for (let u = 1.35; u < F.L; u += 2.7) F.block('plain', u - .12, u + .12, g + 3.45, g + 3.75, -back, -.1, shade(conc, .8), 'tlr'); for (let i = 0; i <= n; i++) { const u = Math.min(F.L - .35, Math.max(.35, i * F.L / n)), p = F.at(u, 0, -.35); F.block('plain', u - .33, u + .33, g - .4, g + 3.75, -.68, -.02, conc, 'tb'); K.addPost(p[0], p[2], .45); } plainWall(F, 'brick', 0, F.L, g - .4, g + 3.75, -back, brn); F.rect('f_conc_grid', 2, F.L - 2, g + 2.7, g + 3.5, -back + .03, WHITE, [.03, .88, .9, .94]);
        for (const [sx, sz, w] of shops) { const u = (sx - F.x) * F.tx + (sz - F.z) * F.tz, o = (sx - F.x) * F.nx + (sz - F.z) * F.nz; if (Math.abs(o) < 1.2 && u > 0 && u < F.L) { F.rect('f_brick_blank', u - w - .4, u + w + .4, g - .4, g + 3.75, o - .02, tint('brick', brn), [0, 0, .4, .3]); for (const s of [-1, 1]) F.side('plain', u + s * (w + .4), g - .4, g + 3.75, -back, o, s, shade(brn, .85)); } } }
      lid('roof', [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], T, [143, 141, 136]); for (const [a, b, c, e, h] of [[-308, -305.2, 168, 171.5, .7], [-303.7, -298.7, 168, 171.5, .7], [-308, -305.2, 173.5, 177.3, .7], [-303.7, -298.7, 173.5, 177.3, .8]]) K.box(buf('plain', a, c), (a + b) / 2, T, (c + e) / 2, b - a, h, e - c, 0, [201, 199, 192]);
      for (const F of ring([[-322.6, 154.3], [x0, 154.3], [x0, 225.2], [-322.6, 225.2]])) { const H1 = g + 6.5, inner = F.nx > .5, y0 = inner ? T : g - .3; F.rect('f_glass_curtain', 0, F.L, Math.max(y0, g + .3), H1 - .7, 0, WHITE, [0, .02, F.L / 13.6, .245]); if (!inner) F.block('plain', 0, F.L, g - .4, g + .3, 0, .06, shade(conc, .8), 'lrb'); const n = Math.max(1, Math.round(F.L / 2.1)); for (let i = 0; i <= n; i++) { const u = i * F.L / n; F.block('plain', u - .05, u + .05, Math.max(y0, g + .3), H1 - .7, 0, .1, yel, 'tb'); } if (!inner) F.block('plain', 0, F.L, g + 2.5, g + 2.62, 0, .09, yel, 'lr'); F.mould([[0, 5.8], [.35, 5.85], [.35, 6.5], [-.3, 6.55]], g, conc, 1, 1); } lid('roof', [[-322.6, 154.3], [x0, 154.3], [x0, 225.2], [-322.6, 225.2]], g + 6.5, [201, 199, 194]);
    }
    for (const [x0, x1, z0, z1, h] of [[-322.5, -291.3, 146.3, 151.2, 4.1], [-310, -291.3, 223, 227.5, 4.2]]) { const g = City.h((x0 + x1) / 2, (z0 + z1) / 2) + .15; openRoof([[x0, z0], [x1, z0], [x1, z1], [x0, z1]], g, h, 'platform', [223, 228, 226], grn); if (z0 < 200) { const F = new Face(x0, z0, x1, z0); F.rect('iron', F.L / 2 - 9, F.L / 2 + 9, g + h + .05, g + h + 1.05, 0, WHITE, cellUv('station')); } }
    { const c = Buildings.byId.B260; if (c) { const T = City.h(-349, 151) + 4.1; for (const F of facesOf(c.b)) { const g = F.ground(F.L / 2) - .3; F.rect('f_glass_curtain', 0, F.L, g + .5, T - .3, 0, WHITE, [.25, .06, .25 + F.L / 13.6, .245]); F.rect('plain', 0, F.L, g, g + .5, .02, [120, 122, 122]); F.mould([[0, T - .3], [.5, T - .25], [.5, T], [0, T + .04]], 0, [214, 216, 214], 1, 1); } lidOf('roof', c.b, T, [226, 226, 222]); } }
    [[160.7, 165.4], [172.1, 176.9], [183.7, 188.6], [195.4, 200], [206.9, 211.6], [218.5, 223.1]].forEach(([z0, z1], i) => { // flat canopies on one centre row of steel posts, then lampposts
      const z = (z0 + z1) / 2, g = City.h(-335, z) + .25, B = buf('plain', -340, z); if (!Buildings.list.some(q => q.special === 'open' && /platform/i.test(q.rec.id))) for (const [a, b] of i ? [[-359.7, -323]] : [[-420, -395], [-389.5, -323]]) openRoof([[a, z0 + .2], [b, z0 + .2], [b, z1 - .2], [a, z1 - .2]], g, 3.95, 'platform', [206, 220, 228], blue);
      for (let x = i ? -375.2 : -435; x > -440; x -= 30.1) { line(B, [x, g - .2, z], [x, g + 5.6, z], .07, [92, 98, 104], 5); K.box(B, x, g + 5.5, z, 1.7, .12, .3, 0, [92, 98, 104]); K.box(B, x, g + 3.0, z, .06, .35, 1.2, 0, [44, 70, 110]); }
      for (const zz of [z0 - 1.35, z1 + 1.9]) { K.box(B, -329.5, City.h(-329.5, zz) + .1, zz, .5, .9, 2.2, 0, [172, 48, 40]); for (const s of [-.75, .75]) K.box(B, -330.2, City.h(-329.5, zz) + .1, zz + s, 1.4, .35, .18, 0, [96, 40, 36]); } }); // red buffer stops, one on each track
    { const x = -391.2, g = City.h(x, 192), B = buf('plain', x, 192), c = [120, 126, 128]; for (const z of [158, 226]) line(B, [x, g, z], [x, g + 8.4, z], .2, c, 6); buf('iron', x, 192).quad([x, g + 7.4, 226], [x, g + 7.4, 158], [x, g + 8.4, 158], [x, g + 8.4, 226], c, rowUv('lattice', 0, 60)); const e = -326; for (const z of [160, 226]) line(B, [e, g, z], [e, g + 7.8, z], .16, c, 6); K.box(B, e, g + 7.4, 193, .25, .35, 66, 0, c); }
  }

  // ---------- fuel station canopies at 598 Bryant and 551 3rd. SOURCED as mapped canopies; plain colours, no brand
  const fuel = q => { const b = q.b, T = Math.min(b[3] / 100, b[2] / 100 + 5.2), cx = (q.x0 + q.x1) / 2, cz = (q.z0 + q.z1) / 2, B = buf('plain', cx, cz); for (const F of facesOf(b)) { F.rect('plain', 0, F.L, T - .9, T, 0, [240, 238, 230]); F.rect('plain', 0, F.L, T - .55, T - .3, .02, [214, 170, 60]); } lidOf('roof', b, T, [190, 190, 186]); lidOf('plain', b, T - .88, [226, 226, 220], -1); for (const [dx, dz] of [[-.25, -.22], [.25, -.22], [.25, .22], [-.25, .22]]) { const x = cx + dx * (q.x1 - q.x0), z = cz + dz * (q.z1 - q.z0), g = City.h(x, z); K.box(B, x, g, z, .4, T - .9 - g, .4, 0, [206, 206, 200]); K.box(B, x + 1.1, g + .15, z, 1.0, 1.75, .6, 0, [232, 232, 226]); K.box(B, x + 1.1, g + 1.2, z, 1.02, .4, .62, 0, [40, 44, 48]); K.box(B, x + .5, g, z, 3.4, .16, 1.2, 0, [170, 168, 160]); K.addPost(x, z, .4); K.addPost(x + 1.1, z, .7); } };

  // ---------- Clocktower Lofts. SOURCED: white panels between pale blue-grey piers, 55 m tower with black dials and a pale gold pyramid. Tower outline from OSM. GUESS: stage heights
  const clockTower = q => {
    const g = City.h(291, -331), top = g + 55, P = facesOf(q.b), cx = (q.x0 + q.x1) / 2, cz = (q.z0 + q.z1) / 2, white = [227, 229, 230], pier = [195, 200, 204], a = g + 41.5;
    for (const F of P) { if (F.L < 3) continue; solid(F); plainWall(F, 'flat', 0, F.L, g - .4, a, 0, white); for (const u of [.55, F.L - .55]) F.block('plain', u - .55, u + .55, g - .4, a, 0, .3, pier, 'tb'); for (let y = g + 24; y < a - 3; y += 4.4) F.rect('f_conc_grid', F.L / 2 - 1.5, F.L / 2 + 1.5, y, y + 3, .02, WHITE, [.03, .8, .22, .955]); F.mould([[0, 0], [.55, .3], [.55, .8], [-.4, .8]], a, pier, 1, 1); plainWall(F, 'flat', .35, F.L - .35, a + .8, a + 7.4, -.35, white); F.rect('iron', F.L / 2 - 2.4, F.L / 2 + 2.4, a + 1.6, a + 6.4, -.28, WHITE, cellUv('clock2')); F.mould([[-.35, 7.2], [.35, 7.6], [.35, 8.1], [-.6, 8.2]], a, pier, 1, 1); }
    const w = 3.9, c = [[-w, w], [w, w], [w, -w], [-w, -w]].map(p => [cx + p[0], a + 8.1, cz + p[1]]), A = [cx, top, cz], B = buf('plain', cx, cz); for (let i = 0; i < 4; i++) B.quad(c[i], c[(i + 1) % 4], A, A, [206, 186, 134]); line(B, A, [cx, top + 3, cz], .06, STEEL, 4);
  };

  // ---------- Embarcadero pier fronts. SOURCED from the Port's register nomination: 38 = central gabled pavilion with one arch, roll-up door, steel sash above, tile, flagpole, two-storey wings;
  // 26 = tall central arch with two pairs of smaller arches, curved Mission parapet, tile pents; 28 = central arch with one smaller arch each side. Stucco shade, sizes in metres GUESS.
  function missionFront(P, wings, y, o) {
    const st = [238, 235, 228], tile = [176, 104, 84], H1 = o.h, wing = o.wing, A = between(P.at(0, 0, .9), P.at(P.L, 0, .9)); solid(P);
    arcade(A, 0, A.L, 1, o.arch, y - 1, y + H1, y + .02, y + o.spring, 1.1, 'flat', st, rollBack([150, 156, 156], o.spring * .86)); for (const [u, s] of [[0, -1], [A.L, 1]]) A.side('plain', u, y - 1, y + H1, -.9, 0, s, shade(st, .9)); for (const u of [.45, A.L - .45]) A.block('plain', u - .45, u + .45, y - 1, y + H1, 0, .18, shade(st, 1.03), 'b');
    const B = A.b('two'), G = []; if (o.gable) G.push([-.7, -.3], [A.L / 2, o.gable], [A.L + .7, -.3]); else for (let i = 0; i <= 14; i++) { const t = i / 14, s = Math.abs(t * 2 - 1); G.push([t * A.L, s > .82 ? .9 : s > .56 ? 1.0 + (.82 - s) * 5 : 2.3 + Math.sqrt(Math.max(0, 1 - (s / .56) ** 2)) * 1.5]); } // timber-eaved gable or curved parapet
    for (let i = 0; i < G.length - 1; i++) { const [a, p] = G[i], [b, q] = G[i + 1]; B.quad(A.at(Math.max(0, a), y + H1 - .01, 0), A.at(Math.min(A.L, b), y + H1 - .01, 0), A.at(Math.min(A.L, b), y + H1 + Math.max(0, q), 0), A.at(Math.max(0, a), y + H1 + Math.max(0, p), 0), st); const out = o.gable ? .7 : .15, bk = o.gable ? -14 : -.5;
      if (o.gable) { A.b('iron').quad(A.at(a, y + H1 + p, out), A.at(b, y + H1 + q, out), A.at(b, y + H1 + q, bk), A.at(a, y + H1 + p, bk), tile, [0, 1 - ROW.tile[1] / AT, 2.4, 1 - ROW.tile[0] / AT]); B.quad(A.at(a, y + H1 + p - .35, out), A.at(b, y + H1 + q - .35, out), A.at(b, y + H1 + q + .02, out), A.at(a, y + H1 + p + .02, out), [84, 62, 48]); }
      else { B.quad(A.at(a, y + H1 + p, out), A.at(b, y + H1 + q, out), A.at(b, y + H1 + q, bk), A.at(a, y + H1 + p, bk), shade(st, 1.04)); B.quad(A.at(b, y + H1, -.5), A.at(a, y + H1, -.5), A.at(a, y + H1 + p, -.5), A.at(b, y + H1 + q, -.5), shade(st, .9)); } }
    A.rect('iron', A.L / 2 - o.sign, A.L / 2 + o.sign, y + H1 - o.sign * .5 - .25, y + H1 - .25, .06, WHITE, cellUv(o.name)); line(A.b('plain'), A.at(A.L / 2, y + H1 + (o.gable || 3.8) - .3, -.3), A.at(A.L / 2, y + H1 + (o.gable || 3.8) + 7, -.3), .06, [226, 226, 222], 5);
    // wings: smaller arches, or tall two-storey openings between white piers; a white parapet with the tile strip behind it
    for (const W of wings) { solid(W); const top = y + wing + 1; if (o.small && W.L > 6) { const n = Math.min(o.small, Math.max(1, Math.round(W.L / (o.sw + 1.2)))); arcade(W, 0, W.L, n, Math.min(o.sw, W.L / n - 1.2), y - 1, top, y + .02, y + o.ss, .9, 'flat', st, rollBack([134, 142, 142], o.ss * .9)); tileEave(W, y + wing - .6, .8, 0, .7, tile, null, null); }
      else { plainWall(W, 'flat', 0, W.L, y - 1, y + .3, 0, st, .8); const lay = relief(W, 'conc_grid', 0, W.L, y + .3, 2, (wing - .3) / 2, st, { deep: .35, span: [96, 102, 104], set: .2, full: 2, end0: 1, end1: 1 }); plainWall(W, 'flat', 0, W.L, y + wing, top, 0, st); for (let i = 0; i <= lay.n; i++) { const u = Math.min(W.L - .35, Math.max(.35, i * lay.bw)); W.block('plain', u - .35, u + .35, y - 1, top + (i % 2 ? .35 : 0), -.2, .16, shade(st, 1.02), 'b'); } }
      W.mould([[0, top - .4], [.16, top - .35], [.16, top], [-.3, top]], 0, st, null, null); W.b('iron').quad(W.at(0, top - .35, -.3), W.at(W.L, top - .35, -.3), W.at(W.L, top - 1.5, -3.6), W.at(0, top - 1.5, -3.6), tile, [0, 1 - ROW.tile[1] / AT, W.L / 4, 1 - ROW.tile[0] / AT]); W.side('plain', 0, y - 1, top, -4, 0, -1, shade(st, .92)); W.side('plain', W.L, y - 1, top, -4, 0, 1, shade(st, .92)); }
  }
  const DECK = 1.0; // pier decks stand about level with the promenade
  function shed(q, wall, open, y, H1, monitor, door = [146, 152, 152]) { // concrete shed with roll-up doors between piers, and a raised glazed monitor
    const faces = facesOf(q.b); for (const F of faces) { if (open(F)) continue; solid(F); if (F.L < 12) { plainWall(F, 'conc', 0, F.L, y - 1.2, y + H1, 0, wall); continue; } const n = Math.round(F.L / 9), bw = F.L / n; plainWall(F, 'conc', 0, F.L, y - 1.2, y + H1, 0, wall); for (let i = 0; i < n; i++) { const u = (i + .5) * bw; if (i % 2 === 0) { F.rect('iron', u - 2.3, u + 2.3, y, y + 4.4, .04, door, [0, 1 - ROW.slat[1] / AT, 1, 1 - ROW.slat[0] / AT]); F.block('plain', u - 2.5, u + 2.5, y + 4.4, y + 4.7, 0, .2, shade(wall, .8), 'b'); } F.rect('f_conc_grid', u - 2.2, u + 2.2, y + 5.1, y + H1 - .8, .03, WHITE, [.03, .82, .22, .95]); F.block('plain', i * bw, i * bw + .5, y - 1.2, y + H1, 0, .28, shade(wall, .96), 'b'); } F.mould([[0, H1 - .35], [.25, H1 - .3], [.25, H1 + .1], [-.3, H1 + .1]], y, shade(wall, 1.05), null, null); }
    lidOf('roof', q.b, y + H1, [172, 170, 164]);
    // raised strips along the shed, each with its own roof colour, from the survey; one plain strip if there is none
    const P0 = monitor && (() => { const [A, C, w] = monitor, L = Math.hypot(C[0] - A[0], C[1] - A[1]), nx = -(C[1] - A[1]) / L * w, nz = (C[0] - A[0]) / L * w; return [[A[0] - nx, A[1] - nz], [C[0] - nx, C[1] - nz], [C[0] + nx, C[1] + nz], [A[0] + nx, A[1] + nz]]; })();
    const S = (q.rec && q.rec.roof || []).filter(p => p.kind === 'gable' && p.p.length === 4 && +p.top > H1 + .8 && areaOf(clean(p.p)) < q.area * .8 && areaOf(clean(p.p)) > 250).map(p => [clean(p.p), y + +p.top, hexOk(p.c) ? hexc(p.c) : [176, 180, 182]]);
    for (const [P, top, col] of S.length ? S : P0 ? [[P0, y + H1 + 3, [176, 180, 182]]] : []) { const eave = top - 1; for (const F of ring(P)) if (eave > y + H1 + .2) F.rect('f_flat_ribbon', 0, F.L, y + H1, eave, 0, tint('flat', wall), [0, .02, F.L / 24, .24]); roofForm('gable', P, eave, col, 0, 1); }
  }
  function piers() {
    const g = (x, z) => Math.max(DECK, City.h(x, z) + .15), conc = [201, 196, 184], id = Buildings.byId, at = (x, z) => Buildings.list.find(q => !q.drop && x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1 && q.special && q.area > 3000);
    { const q = id.W010; if (q) { const y = g(570, 145); shed(q, [226, 224, 216], F => F.nx < -.6 && F.nz < -.5, y, 7.6, [[600, 160], [796, 326], 5.5], [92, 118, 88]); /* white walls, green roll-up doors: street view, May 2025 */ missionFront(new Face(581.4, 143.4, 592.5, 133.5), [new Face(539.1, 192.0, 574.7, 150.8), new Face(574.7, 150.8, 581.6, 143.8), new Face(592.6, 134.2, 605.8, 123.0)], y, { name: 'p38', pav: 14.8, h: 10.4, arch: 7, spring: 4.6, gable: 3.1, sign: 3.4, wing: 8.6 }); } }
    { const q = id.W000; if (q) shed(q, [190, 184, 170], () => false, g(580, 262), 7.4, [[584, 270], [668, 341], 5]); } // SOURCED: shed only, the street building is gone
    { const q = at(1126, -202); if (q) { const y = g(1036, -262); shed(q, conc, F => F.nx < -.7 && F.nz < -.4, y, 7.6, [[1056, -250], [1196, -159], 5]); missionFront(new Face(1036.9, -251.9, 1044.9, -264), [new Face(1030.8, -242.6, 1036.9, -251.9), new Face(1044.9, -264, 1051, -273.3)], y, { name: 'p28', pav: 14.5, h: 11.2, arch: 8.6, spring: 4.8, small: 1, sw: 6, ss: 3.6, sign: 3.4, wing: 8 }); } }
    { const q = at(1203, -299); if (q) { const y = g(1092, -350); shed(q, conc, F => F.nx < -.7 && F.nz < -.4, y, 8.4, [[1118, -340], [1290, -250], 6]); missionFront(new Face(1097, -344.4, 1106, -358.9), [new Face(1088.6, -330.7, 1097, -344.4), new Face(1106, -358.9, 1114.4, -372.5)], y, { name: 'p26', pav: 17, h: 12.4, arch: 10, spring: 5.2, small: 2, sw: 5.2, ss: 3.7, sign: 3.8, wing: 8.6 }); } }
    // Red's Java House: dark flat-roofed shack about 14 x 6 m, tan annex behind, on the corner of Pier 30. SOURCED outline and roofs; white walls and red letters GUESS
    { const y = City.ground(985, -192) /* the ground of the pier is lower than its deck was taken for: house and tables hung half a metre in the air */, white = [240, 238, 230], shack = (P, h, wall, roof, sign) => { ring(P).forEach(F => { solid(F); const T = y + h; F.rect('f_siding_punched', 0, F.L, y - .4, T, 0, tint('siding', wall), [0, .01, Math.max(1, Math.round(F.L / 2.6)) / 4, .25]); F.rect('plain', 0, F.L, y - .4, y + .35, .03, [150, 46, 40]); F.mould([[0, T - .2], [.5, T - .15], [.5, T + .08], [-.2, T + .1]], 0, [70, 76, 82], 1, 1); if (sign && F.L > 10) { F.rect('iron', F.L * .5 - 3, F.L * .5 + 3, T - .3, T + .95, .55, WHITE, cellUv('reds')); F.block('plain', F.L * .7, F.L * .7 + 1, y - .1, y + 2.1, 0, .06, [150, 46, 40]); F.b('two').quad(F.at(F.L * .12, y + 2.2, 1.2), F.at(F.L * .6, y + 2.2, 1.2), F.at(F.L * .6, y + 2.6, 0), F.at(F.L * .12, y + 2.6, 0), [168, 40, 31]); } }); lid('roof', P, y + h + .06, roof); };
      shack([[982.3, -196.6], [986.8, -200.6], [997.8, -190.6], [991.8, -184.1]], 3.4, white, [88, 100, 118], 1); shack([[994.3, -185.6], [998.3, -188.6], [1001.3, -184.6], [997.3, -180.1]], 3.0, [214, 186, 156], [226, 189, 156]); const B = buf('plain', 990, -192); line(B, [989, y + 3.3, -193], [989, y + 4.8, -193], .16, [150, 152, 152], 7);
      for (const [x, z] of [[985, -186], [988.6, -182.6], [992.6, -179.4]]) { const y = City.ground(x, z); K.box(B, x, y + .72, z, 1.8, .06, .75, .8, [120, 92, 66]); for (const s of [-1, 1]) K.box(B, x + .52 * s, y + .42, z + .5 * s, 1.8, .05, .28, .8, [120, 92, 66]); K.box(B, x, y, z, .1, .72, .9, .8, [80, 66, 52]); K.addPost(x, z, .9); } }
    // the lunch room by Pier 40: flat roof, grooved wood siding. SOURCED form; colour GUESS
    { const q = id.W007; if (q) { const c = [196, 202, 198]; for (const F of facesOf(q.b)) { const y = F.ground(F.L / 2) - .1, T = y + 3.3; solid(F); F.rect('f_siding_punched', 0, F.L, y - .4, T, 0, tint('siding', c), [0, .01, Math.max(1, Math.round(F.L / 2.6)) / 4, .25]); F.mould([[0, T - .25], [.45, T - .2], [.45, T], [-.2, T + .02]], 0, [92, 100, 104], 1, 1); } lidOf('roof', q.b, City.h(509, 241) + 3.4, [168, 168, 164]); } }
    // bar on piles between Red's and Pier 28. SOURCED outline and roofs, wall colour GUESS
    for (const [P, h, roof] of [[[[1013.3, -231.6], [1021.3, -240.1], [1025.8, -233.6], [1017.3, -225.6]], 4.1, [91, 100, 114]], [[[1007.3, -226.6], [1011.3, -230.6], [1018.8, -224.1], [1013.3, -219.6]], 3.7, [238, 243, 242]]]) { const y = City.ground(1012, -230); for (const F of ring(P)) { solid(F); F.rect('f_siding_punched', 0, F.L, y - .4, y + h, 0, tint('siding', [120, 146, 156]), [0, .01, Math.max(1, Math.round(F.L / 3)) / 4, .25]); F.mould([[0, h - .4], [.3, h - .3], [.3, h + .1], [-.2, h + .1]], y, [226, 222, 212], 1, 1); } lid('roof', P, y + h, roof); }
  }

  // ---------- fronts drawn by hand for single buildings
  // 164 South Park. SOURCED: large red panels in stretcher bond, a ribbon window bending with the oval and dropping to a glazed entry recess, slender canopy
  // 1 Clarence Place behind the filling station on 3rd: from the street one sees only bare plaster, two rosy bays with round tops, straw-coloured walls between and beside them, two small windows high up. SOURCED (Panoramax 3fef4413, July 2026)
  SPEC.B218 = { ...SPEC.B218, bare(F, S, y0, T, y1) { if (F.nx > -.9 || F.L < 6) return false; const rose = hexc('#c9b096'), straw = hexc('#c6b685'), z = u => F.at(u, 0, 0)[2], c = [0, F.L]; for (const v of [-134.7, -126.7, -114.8]) { const u = v - F.z > 0 === F.tz > 0 ? Math.abs(v - F.z) : -1; if (u > .3 && u < F.L - .3) c.push(u); } c.sort((a, b) => a - b);
    for (let i = 0; i < c.length - 1; i++) { const m = z((c[i] + c[i + 1]) / 2); plainWall(F, 'flat', c[i], c[i + 1], y0, y1, 0, m < -134.7 || m > -126.7 && m < -114.8 ? rose : straw); } if (z(F.L / 2) > -114.8) for (const u of [F.L * .5, F.L * .5 + 1]) { F.rect('plain', u, u + .8, T - 2.2, T - 1.3, .02, [226, 226, 222]); F.rect('plain', u + .07, u + .73, T - 2.13, T - 1.37, .03, [30, 36, 42], undefined, [120, 150, 176]); } return true; } };
  SPEC.B235 = { cor: 'coping', front(F, S, y0, yb, T) { const L = F.L, g = F.ground(L / 2), a = Math.min(T - 1.6, g + 3.1), b = Math.min(T - .5, a + 1.5), red = [168, 56, 46]; if (L > 9) { plainWall(F, 'conc', 0, L, y0, T, 0, [150, 146, 140]); return; } const door = Math.abs(L - 6.8) < .6; F.rect('plain', 0, L, y0, T, -.06, [70, 28, 24]); F.rect('f_glass_curtain', 0, L, a, b, -.03, WHITE, [0, .06, L / 13.6, .16]); if (door) { F.rect('f_glass_curtain', L * .3, L * .75, g, a, -.02, WHITE, [0, .02, .25, .16]); F.block('plain', L * .24, L * .82, a - .18, a - .08, 0, 1.1, [60, 62, 64]); } let r = 0; for (let y = y0; y < T - .02; y += .62, r++) { const y1 = Math.min(T, y + .6); if (y1 > a + .05 && y < b - .05) continue; for (let u = -(r % 2) * .8; u < L; u += 1.6) { const p = Math.max(0, u), q = Math.min(L, u + 1.58); if (q - p < .05 || (door && y < a && q > L * .3 && p < L * .75)) continue; F.rect('plain', p, q, y, y1, 0, shade(red, .94 + ((r * 7 + Math.round(u * 5)) % 5) * .03)); } } } };
  // 95 Jack London Alley, 1951. SOURCED: two storeys of textured stucco, pointed-arch entry between two pillars, name above the door. Emblems left out
  SPEC.B285 = { cor: 'band', front(F, S, y0, yb, T) { const L = F.L, g = F.ground(L / 2), m = L / 2, w = [221, 214, 198]; plainWall(F, 'flat', 0, L, y0, T, 0, w); const X = F.b('two'), N = 8, pt = q => { const t = q / N; return [m - 1.0 + t * 1.0, g + 2.1 + 1.3 * Math.sin(t * Math.PI / 2)]; }; F.rect('plain', m - 1, m + 1, g, g + 2.1, .02, [66, 44, 34]); for (let q = 0; q < N; q++) { const [a, p] = pt(q), [b, r] = pt(q + 1); X.quad(F.at(a, g + 2.1, .02), F.at(b, g + 2.1, .02), F.at(b, r, .02), F.at(a, p, .02), [74, 50, 40]); X.quad(F.at(2 * m - b, g + 2.1, .02), F.at(2 * m - a, g + 2.1, .02), F.at(2 * m - a, p, .02), F.at(2 * m - b, r, .02), [74, 50, 40]); } for (const s of [-1, 1]) { F.block('plain', m + s * 1.5 - .28, m + s * 1.5 + .28, g - .3, g + 4.3, 0, .5, shade(w, 1.05)); F.rect('f_conc_punched', m + s * 3 - .7, m + s * 3 + .7, g + 4.4, g + 6.3, .02, WHITE, [.68 / 12, 1 - 2.6 / 14.4, 2.32 / 12, 1 - .74 / 14.4]); } F.rect('iron', m - 1.6, m + 1.6, g + 3.75, g + 4.2, .06, WHITE, cellUv('gran')); } };
  // The Quincy, 555 Bryant. SOURCED (street photos, survey): 48.8 m, 16 storeys straight up from the street, H plan with two courtyards on the second level, both long fronts folded into
  // five tiers of light grey-white angled panels, each with one narrow strip of blue glass, tiers shifted sideways; blank off-white ends; a two-storey dark base behind square piers.
  // GUESS: depth of the folds, exact tier heights
  const quincy = () => {
    const X0 = -231.8, X1 = -170, y = City.h(-200, -244) + .15, T = y + 48.8, pale = [217, 216, 214], base = [74, 70, 67], y2 = y + 8.6, c = tint('flat', pale), bars = [[-243.3, -224.5], [-212, -193.4]];
    const folded = F => {
      solid(F); const n = 22, bw = F.L / n, tiers = 5, th = (T - y2) / tiers, B = F.b('f_flat_blank'), G = F.b('f_glass_curtain'), tp = F.b('two'); F.rect('plain', 0, F.L, y2, T, -.02, shade(pale, .8));
      for (let t = 0; t < tiers; t++) { const a = y2 + t * th, b = a + th, m = t % 2, sh = m ? bw * .5 : 0; for (let k = m ? 0 : 0; k < n - m; k++) { const u0 = k * bw + sh, u1 = u0 + bw, um = m ? u0 + bw * .26 : u1 - bw * .26, L0 = F.at(u0, 0, 0), M = F.at(um, 0, .95), R0 = F.at(u1, 0, 0), W1 = between(L0, M), W2 = between(M, R0); for (const W of [W1, W2]) { W.mx = F.mx; W.mz = F.mz; } const P = m ? W2 : W1, S = m ? W1 : W2; P.rect('f_flat_blank', 0, P.L, a, b, 0, shade(c, .97 + ((k * 5 + t * 3) % 4) * .015), [P.L * .02, a / 14.4, P.L * .12, b / 14.4]); S.rect('f_glass_curtain', 0, S.L, a, b, 0, WHITE, [.02, 0, .115, th / 13]); const tri = (yy, up, col) => up ? tp.quad([L0[0], yy, L0[2]], [M[0], yy, M[2]], [R0[0], yy, R0[2]], [R0[0], yy, R0[2]], col) : tp.quad([R0[0], yy, R0[2]], [M[0], yy, M[2]], [L0[0], yy, L0[2]], [L0[0], yy, L0[2]], col); tri(a, 0, shade(pale, .55)); tri(b, 1, pale); } }
      for (const u of [bw * 7, bw * 15]) F.block('f_glass_curtain', u - .7, u + .7, y2, T, 0, 1.0, WHITE, 'tb');
      const north = F.nz < 0; F.rect('plain', 0, F.L, y - .5, y2, -1.6, [52, 50, 48]); F.down('plain', 0, F.L, y2, -1.6, .2, [150, 120, 90]); for (let k = 0; k <= 11; k++) { const u = Math.min(F.L - .45, Math.max(.45, k * F.L / 11)); F.block('plain', u - .45, u + .45, y - .5, y2, -1.6, 0, base, 'tb'); } for (let k = 0; k < 11; k++) { const u = (k + .5) * F.L / 11, w = F.L / 22 - .5; if (north) F.rect(k === 9 ? 'iron' : 'f_glass_curtain', u - w, u + w, y, k === 9 ? y + 4 : y2 - .3, -1.5, k === 9 ? [120, 118, 114] : WHITE, k === 9 ? [0, 1 - ROW.slat[1] / AT, 1, 1 - ROW.slat[0] / AT] : [0, 0, .24, .6]); else { F.rect('f_flat_punched', u - w, u + w, y + .6, y2 - .3, -1.5, WHITE, [0, 0, .25, .5]); F.block('plain', u - 1, u + .6, y - .3, y + .6, -1.5, .9, [150, 146, 138], 'b'); } }
      if (north) F.block('plain', F.L * .22, F.L * .5, y + 4.6, y + 4.75, 0, 2.2, [232, 230, 226]); F.mould(PROFILE.coping(1.0), T, [150, 152, 152], 1, 1); plainWall(F, 'flat', 0, F.L, T, T + .9, 0, pale);
    };
    bars.forEach(([a, b], i) => { folded(i ? new Face(X1, b, X0, b) : new Face(X0, a, X1, a)); const I = i ? new Face(X0, a, X1, a) : new Face(X1, b, X0, b); F_in(I);
      for (const F of [new Face(X1, a, X1, b), new Face(X0, b, X0, a)]) { solid(F); plainWall(F, 'flat', 0, F.L, y - .5, T + .9, .02, pale); const s = (F.nx > 0) === (i === 0) ? 0 : 1, u0 = s ? F.L * .62 : 0, u1 = s ? F.L : F.L * .38, rows = 14, fh = (T - y2) / rows; F.rect('f_flat_punched', u0, u1, y2, T, .06, shade(c, .93), [0, 0, .5, rows / 4]); for (let j = 0; j < rows; j++) for (let k = 0; k < 2; k++) if ((j * 7 + k * 5 + i) % 5 < 2) F.rect('plain', u0 + k * (u1 - u0) / 2, u0 + (k + .18) * (u1 - u0) / 2, y2 + j * fh, y2 + (j + 1) * fh, .09, [[70, 68, 66], [176, 158, 132], [150, 150, 148]][(j + k) % 3]); } 
      lid('roof', [[X0, a], [X1, a], [X1, b], [X0, b]], T, [163, 159, 148]); });
    function F_in(F) { const rows = 14, fh = (T - y - 4.5) / rows; F.rect('f_flat_punched', 0, F.L, y + 4.5, T, 0, c, [0, 0, 5, rows / 4]); F.mould(PROFILE.cap(1.0), T, [150, 152, 152], 1, 1); }
    for (const F of [new Face(-190, -224.5, -190, -212), new Face(-212, -212, -212, -224.5)]) F.rect('f_flat_punched', 0, F.L, y + 4.5, T, 0, c, [0, 0, 1, 3.5]); lid('roof', [[-212, -224.5], [-190, -224.5], [-190, -212], [-212, -212]], T, [163, 159, 148]);
    for (const [a, b] of [[X0, -212], [-190, X1]]) { lid('roof', [[a, -224.5], [b, -224.5], [b, -212], [a, -212]], y + 4.5, [141, 138, 114]); const F = a < -200 ? new Face(a, -212, a, -224.5) : new Face(b, -224.5, b, -212); solid(F); plainWall(F, 'flat', 0, F.L, y - .5, y + 5.6, 0, pale); }
    for (const F of ring([[-210.8, -222], [-191.2, -222], [-191.2, -214], [-210.8, -214]])) { F.rect('f_glass_curtain', 0, F.L, T, T + 3.4, 0, WHITE, [0, 0, F.L / 13.6, .25]); F.mould([[0, 3.3], [.6, 3.35], [.6, 3.7], [-.2, 3.75]], T, [214, 216, 216], 1, 1); } lid('roof', [[-210.8, -222], [-191.2, -222], [-191.2, -214], [-210.8, -214]], T + 3.7, [201, 203, 203]);
  };
  const SPECIAL = { W010: 'pier', W000: 'pier', W007: 'pier', B161: 'cal', B260: 'cal', B291: 'cal', B320: 'cal', B030: 'fuel', B263: 'fuel', B007: 'quincy' };
  const SITES = [[1126, -202, 'pier', 9e3], [1203, -299, 'pier', 2e4], [291, -331.5, 'clock', 90], [32, 332, 'park', 3e3], [991, -192, 'pier', 400], [1018, -233, 'pier', 400], [1051, -262, 'pier', 2500]]; // x, z, kind, largest outline in m2

  // ---------- Interstate 80. Centre lines, widths and which pieces are bridges: OSM, SOURCED. Heights: joined to Water.deckY at x 699, a storey-high clearance over 2nd to 4th Streets,
  // at grade through Rincon Hill; the profile between is a GUESS. Concrete box girders on two-column bents, upper roadway from about x 175 eastward.
  function freeway(d) {
    const table = pts => x => { if (x <= pts[0][0]) return pts[0][1]; for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) { const [a, p] = pts[i - 1], [b, q] = pts[i], t = (x - a) / (b - a); return p + (q - p) * t * t * (3 - 2 * t) * .5 + (q - p) * t * .5; } return pts[pts.length - 1][1]; };
    const J = window.Water && Water.deckY ? Water.deckY(699) : { upper: 40.8, lower: 32.2 }, low = table([[-300, 10.2], [0, 12.6], [150, 19.4], [290, 23.2], [350, 24.2], [450, 26.8], [560, 30.2], [699, J.lower]]), up = table([[-300, 10.2], [0, 12.6], [140, 19.0], [290, 30.6], [420, 34.6], [560, 37.8], [699, J.upper]]);
    const segs = d.fwy.map(F => { const P = []; for (let i = 3; i < F.length; i += 2) { const p = [F[i] / 100, F[i + 1] / 100], n = P.length; if (n > 1 && i < F.length - 2) { const a = P[n - 2], b = P[n - 1], q = [F[i + 2] / 100, F[i + 3] / 100], t = Math.abs(Math.atan2((b[0] - a[0]) * (q[1] - b[1]) - (b[1] - a[1]) * (q[0] - b[0]), (b[0] - a[0]) * (q[0] - b[0]) + (b[1] - a[1]) * (q[1] - b[1]))); if (t < .06 && Math.hypot(p[0] - b[0], p[1] - b[1]) < 20) continue; } P.push(p); } const len = [0]; for (let i = 1; i < P.length; i++) len.push(len[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); const zm = P[P.length >> 1][1]; return { P, len, L: len[len.length - 1], br: F[0], w: F[1] / 100, hi: F[2] === 13, main: F[1] >= 1320 && zm < -314 && zm > -400 }; });
    // ramps: heights at their ends come from the roadway they join, or the street; ends shared by two ramps settle in between
    const node = new Map(), key = p => Math.round(p[0]) + ',' + Math.round(p[1]), lift = (s, x) => (s.hi ? up : low)(x); for (const s of segs) for (const e of [0, s.P.length - 1]) { const p = s.P[e], k = key(p), n = node.get(k) || { p, y: null, fix: false, deg: 0, links: [] }; n.deg++; if (s.main) { n.y = lift(s, p[0]); n.fix = true; } node.set(k, n); }
    for (const s of segs) if (!s.main) { const a = node.get(key(s.P[0])), b = node.get(key(s.P[s.P.length - 1])); a.links.push([b, s.L, s.br]); b.links.push([a, s.L, s.br]); for (const [n, p] of [[a, s.P[0]], [b, s.P[s.P.length - 1]]]) if (!n.fix) { const g = City.h(...p) + .2; if (n.deg === 1 && !s.br) { n.y = g; n.fix = true; } else if (n.deg === 1) { n.y = low(p[0]); n.fix = true; } else n.y = Math.max(g, low(p[0]) * .6); } }
    const settle = () => { for (let k = 0; k < 60; k++) for (const n of node.values()) if (!n.fix && n.links.length) { let a = 0, w = 0; for (const [m, l] of n.links) { a += m.y / l; w += 1 / l; } n.y = Math.max(City.h(...n.p) + .2, a / w); } }; settle();
    // where the map says a bridge ends and the ramp goes on as a road (the exit to Harrison Street by Bryant and Beale), the bridge has come down to the ground, unless that were steeper than 7 %
    for (const n of node.values()) if (!n.fix && n.links.some(q => q[2]) && n.links.some(q => !q[2])) { const g = City.h(...n.p) + .1; if (n.y > g + .3 && n.links.every(([m, l]) => Math.abs(m.y - g) < .07 * l)) { n.y = g; n.fix = n.land = true; } } settle();
    const barrier = [184, 180, 170], gird = [164, 160, 150], road = [112, 113, 114]; let bents = 0;
    for (const s of segs) {
      const { P, len, w } = s, n = P.length, hw = w / 2, y0 = node.get(key(P[0])).y, y1 = node.get(key(P[n - 1])).y; if (s.L < .5) continue;
      const road0 = !s.br && !s.main && (node.get(key(P[0])).land || node.get(key(P[n - 1])).land) && [[P[0], y0], [P[n - 1], y1]].every(([p, y]) => y < City.h(...p) + .5); // from where a bridge has landed the ramp lies on the ground, whatever that does
      const Y = P.map((p, i) => Math.max(City.h(...p) + .12, s.main ? lift(s, p[0]) : road0 ? 0 : y0 + (y1 - y0) * len[i] / s.L)), D = P.map((p, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; }), at = (i, o, y) => [P[i][0] + D[i][0] * o, y, P[i][1] + D[i][1] * o];
      let since = 9, drawn = false;
      for (let i = 0; i < n - 1; i++) {
        let a = Y[i]; const b = Y[i + 1], g = (City.h(...P[i]) + City.h(...P[i + 1])) / 2, air = (a + b) / 2 - g; if (Math.hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]) < .2) continue; if (!s.br && air < .5 && P[i][1] > -300) continue; // here it is an ordinary street
        const shut = (i, a) => { for (const o of [-1, 1]) { const y = City.h(...P[i]); buf('two', ...P[i]).quad(at(i, o * hw, y - .3), at(i, o * (hw - .4), y - .3), at(i, o * (hw - .4), a + .86), at(i, o * hw, a + .86), barrier); } };
        if (!drawn && !s.br && (i || node.get(key(P[0])).deg < 2)) shut(i, a = City.h(...P[i]) + .03); drawn = true; // a ramp begins level with the street, its side walls closed at the end; one that goes on from another keeps its height
        if (s.br && i === n - 2 && node.get(key(P[n - 1])).land) shut(n - 1, b);
        const B = buf('plain', ...P[i]), deck = buf('two', ...P[i]); deck.quad(at(i, hw, a), at(i + 1, hw, b), at(i + 1, -hw, b), at(i, -hw, a), road);
        const wall = (o, t, b0, h) => { const e = o * hw, f = o * (hw - .4); const q = (p0, p1, q0, q1, c) => o > 0 ? B.quad(at(i, p0, a + p1), at(i + 1, p0, b + p1), at(i + 1, q0, b + q1), at(i, q0, a + q1), c) : B.quad(at(i + 1, p0, b + p1), at(i, p0, a + p1), at(i, q0, a + q1), at(i + 1, q0, b + q1), c); q(e, b0, e, h, t); q(e, h, f, 0, shade(barrier, 1.0)); };
        if (air < 2.4) { const drop = -(air + 1.2); for (const o of [-1, 1]) { wall(o, gird, drop, .86); if (s.br && P[i][1] > -345) K.addSeg(at(i, o * hw, 0)[0], at(i, o * hw, 0)[2], at(i + 1, o * hw, 0)[0], at(i + 1, o * hw, 0)[2]); } continue; } // on fill, held by walls
        for (const o of [-1, 1]) wall(o, barrier, -.35, .86); // edge beam and barrier, then the box below
        const k = hw - Math.min(1.7, hw * .35), t = Math.max(1, k - .8), dp = w > 12 ? 1.9 : 1.5, Q = (o0, h0, o1, h1, c) => B.quad(at(i, o0, a + h0), at(i + 1, o0, b + h0), at(i + 1, o1, b + h1), at(i, o1, a + h1), c); Q(-hw, -.35, -t, -dp, shade(gird, .74)); Q(-t, -dp, t, -dp, shade(gird, .55)); Q(t, -dp, hw, -.35, shade(gird, .74));
        // bents about every 24 m, kept out of 2nd, 3rd and 4th Streets
        since++; const [x, z] = P[i], clear = ![[-298, -264], [-16, 16], [258, 294]].some(q => x > q[0] && x < q[1]); if (since >= 1 && clear && air > 3.2) {
          since = 0; bents++; const cap = a - dp, c0 = s.hi && x > 330 ? hw + .9 : Math.max(1.2, t - .6), r = w > 12 ? .95 : .75, dir = Math.atan2(D[i][0], D[i][1]); K.box(B, x, cap - 1.5, z, 1.9, 1.5, c0 * 2 + 2.2, dir, shade(gird, .92));
          for (const o of w < 7.5 ? [0] : [-1, 1]) { const p = at(i, o * c0, 0), h = City.h(p[0], p[2]); if (cap - 1.5 - h < .3) continue; K.cyl(B, [p[0], h - .4, p[2]], [p[0], cap - 1.5, p[2]], r, r, 7, gird, false); K.addPost(p[0], p[2], r + .1); }
        }
        if (s.main && i % 3 === 1) { const p = at(i, hw - .2, a + .8), q = at(i, hw - 2.6, a + 10.4); line(B, p, [p[0], a + 10, p[2]], .09, [140, 144, 146], 5); line(B, [p[0], a + 10, p[2]], q, .06, [140, 144, 146], 4); K.box(B, q[0], q[1] - .08, q[2], .7, .14, .35, 0, [120, 124, 126]); }
      }
    }
    return bents;
  }

  Buildings.landmarks = function* (d, kit) {
    const { cyl, box } = kit, C = v => v / 100, h = City.h, cc = H('#c3beb3');
    // South Park's climbing frame, and seat walls where the survey lines (drawn by ground.js) are missing
    const surveyedWalls = (d.site && d.site.lines || []).some(l => l.t === 'wall' && l.p[0][0] > 60 && l.p[0][0] < 210 && l.p[0][1] > -170 && l.p[0][1] < -150); if (!surveyedWalls) for (const L of d.pwall) { for (let i = 0; i + 3 < L.length; i += 2) { const a = [C(L[i]), C(L[i + 1])], b = [C(L[i + 2]), C(L[i + 3])], y1 = h(...a) + .1, y2 = h(...b) + .1; buf('two', ...a).quad([a[0], y1, a[1]], [b[0], y2, b[1]], [b[0], y2 + .5, b[1]], [a[0], y1 + .5, a[1]], cc); kit.addSeg(...a, ...b); }
      let cx = 0, cz = 0, n = 0; for (let i = 0; i < L.length; i += 2) { cx += C(L[i]); cz += C(L[i + 1]); n++; } // top strip between opposite points
      const m = L.length / 2 - 1; for (let i = 0; i < m / 2; i++) { const g = k => { k = ((k % m) + m) % m; const x = C(L[k * 2]), z = C(L[k * 2 + 1]); return [x, h(x, z) + .6, z]; }; buf('two', cx / n, cz / n).quad(g(i), g(i + 1), g(m - i - 1), g(m - i), cc, [0, 0, 1, 1], cc, [0, 1, 0]); } }
    { // climbing frame: two linked wavy hoops of thick silver tube, rope net in the crescent between them, twin slide poles, round net swing. SOURCED: spans, tube and height from the survey and Landezine photos 19 and 22; our own curve, GUESS: where exactly it rises and dips
      const TAU = Math.PI * 2, x0 = 101, z0 = -160.3, y = h(x0, z0) + .15, S = H('#c3cacf'), R = H('#dcdedb'), B = buf('plain', x0, z0), T = buf('two', x0, z0);
      const on = (x, u, z) => [x, h(x, z) + .15 + u, z], outer = a => on(100.8 + Math.cos(a) * 6.1, 1.98 - 1.34 * Math.cos(3 * a), -160.3 + Math.sin(a) * 5.6), inner = a => on(102.85 + Math.cos(a) * 4.1, 1.45 - .85 * Math.cos(2 * a), -161.5 + Math.sin(a) * 4);
      const tube = (f, n, r, sides, c, closed) => { const V = []; for (let i = 0; i <= n; i++) { const p = f(i / n), a = f((closed ? i - 1 + n : Math.max(0, i - 1)) / n % (closed ? 1 : 2)), b = f(closed ? (i + 1) / n % 1 : Math.min(1, (i + 1) / n)), t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...t) || 1; for (let k = 0; k < 3; k++) t[k] /= l; const u0 = Math.hypot(t[0], t[2]) || 1, s = [t[2] / u0, 0, -t[0] / u0], u = [t[1] * s[2], t[2] * s[0] - t[0] * s[2], -t[1] * s[0]]; V.push(Array.from({ length: sides }, (_, k) => { const g = k / sides * TAU, e = Math.cos(g), q = Math.sin(g), N = [0, 1, 2].map(m => s[m] * e + u[m] * q); return B.v(p[0] + N[0] * r, p[1] + N[1] * r, p[2] + N[2] * r, ...N, 0, 0, c); })); } for (let i = 0; i < n; i++) for (let k = 0; k < sides; k++) { const m = (k + 1) % sides, [a, b, c2, e] = [V[i][k], V[i][m], V[i + 1][m], V[i + 1][k]]; B.i.push(a, c2, b, a, e, c2); } };
      tube(t => outer(t * TAU), 60, .11, 8, S, 1); tube(t => inner(t * TAU), 48, .1, 8, S, 1);
      const a0 = 1.0, a1 = 4.15, nr = 24, nc = 6, net = (i, k) => { const a = a0 + (a1 - a0) * i / nr, o = outer(a), p = inner(a), t = k / nc, w = .32 * Math.sin(Math.PI * t); return [o[0] + (p[0] - o[0]) * t, o[1] + (p[1] - o[1]) * t - w, o[2] + (p[2] - o[2]) * t]; };
      const rope = (a, b) => cyl(B, a, b, .014, .014, 3, R, false); for (let i = 0; i <= nr; i++) for (let k = 0; k < nc; k++) { rope(net(i, k), net(i, k + 1)); if (k && i < nr) rope(net(i, k), net(i + 1, k)); }
      for (const [i, k] of [[7, 2], [12, 3]]) for (const m of [0, 1]) T.quad(net(i + m, k), net(i + m + 1, k), net(i + m + 1, k + 2), net(i + m, k + 2), H('#2b2d2e')); // rubber mats
      for (const a of [4.42, 4.56]) { const p = inner(a); tube(t => [p[0] - t * .5, y + .06 + (p[1] - y - .06) * Math.pow(1 - t, 1.7), p[2] + t * 3.6], 10, .035, 6, S, 0); }
      { const p = outer(5.236), q = i => [p[0] + Math.cos(i / 12 * TAU) * .55, y + .5, p[2] + .25 + Math.sin(i / 12 * TAU) * .55]; for (let i = 0; i < 12; i++) { cyl(B, q(i), q(i + 1), .05, .05, 5, H('#222425'), false); if (i < 6) cyl(B, q(i), q(i + 6), .015, .015, 3, H('#222425'), false); } for (const i of [1, 4, 7, 10]) cyl(B, q(i), [p[0], p[1] - .08, p[2]], .012, .012, 3, H('#55595b'), false); }
    }
    // Microcosmic, the kinetic sculpture on the 4th and Brannan platform: 40 ft pole, moving part about 14 x 17 ft. SOURCED size, simplified form
    { const x = -279, z = -99, y = h(x, z) + .86, B = buf('plain', x, z), s = H('#c4c9cc'); cyl(B, [x, y, z], [x, y + 11.2, z], .16, .08, 8, s, false); for (let i = 0; i < 9; i++) { const a = i * .7, r = 1.2 + (i % 3) * .5, yy = y + 10.4 + Math.sin(i * 1.9) * 1.6; cyl(B, [x, y + 11, z], [x + Math.cos(a) * r, yy, z + Math.sin(a) * r], .03, .03, 4, s, false); for (let k = 0; k < 10; k++) { const p = v => [x + Math.cos(a) * r + Math.cos(v) * .5 * Math.cos(a), yy + Math.sin(v) * .5, z + Math.sin(a) * r + Math.cos(v) * .5 * Math.sin(a)]; cyl(B, p(k * .628), p(k * .628 + .628), .035, .035, 4, s, false); } } }
    yield; ballpark(d); yield; caltrain(d); yield; piers(); for (const q of Buildings.list) { if (q.drop) continue; if (q.special) yield; Buildings.room(); { const u = (facts[q.id] || {}).use; Buildings.use = /[MSH]/.test(u) ? HANG.home : u === 'I' ? HANG.store : HANG.dark; } if (q.special === 'clock') clockTower(q); if (q.special === 'fuel') fuel(q); if (q.special === 'quincy') quincy(q); if (q.special === 'hero') { TOP = q.b[3] / 100; Heroes.draw(q, { Face, buf, K, rowUv, lidOf, lid, ring, plainWall, fixtures, tint, PROFILE }); TOP = 1e9; } if (q.special === 'tent') { const p = (q.rec.roof || [])[0]; if (p) { const P = clean(p.p), g = City.h(...q.c); hall(P, g + .1, +p.top); } } if (q.special === 'open') { const r = q.rec, p = (r.roof || [])[0], P = p && p.p ? clean(p.p) : clean(q.b[8].map(v => [v[0] / 100, v[1] / 100])); openRoof(P, City.h(...q.c) + .15, p ? +p.top : 3.8, /platform/i.test(r.id) && p.kind !== 'barrel' ? 'platform' : p ? p.kind : 'flat', p && hexOk(p.c) ? hexc(p.c) : [176, 208, 204]); } }
    closeSlits();
    tally('landmarks'); Buildings.bents = freeway(d); tally('freeway');
  };
}
