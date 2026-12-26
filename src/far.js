// Everything that stands beyond the streets one can drive: the towers of Rincon Hill, downtown and Mission Rock, the hills behind the city, and the few low clouds.
//
//   Far.towers(app)      the mesh of the towers and hills, for the one material 'farTower'
//   Far.clouds(app)      the low clouds: one mesh of upright pictures; Far.pictures(app, set) loads what they and the high cloud show
//   Far.VS, Far.FS       the towers' shader; Far.fronts(app) makes the picture of the fronts it reads
//
// A tower 300 m to 2 km away is 10 to 300 pixels high. What makes it real there is not more edges but: floors and bays of the right size, fading into their mean before they can shimmer
// (a picture with mip levels), glass that shows the sky it faces and lower down the dark town, one side in the sun and the shade of its neighbours on it, plant and setbacks at the top,
// and the air in between. Axes and units: docs/ARCHITECTURE.md.
const Far = {}; if (typeof window !== 'undefined') window.Far = Far;
{
  // Footprints and heights: OpenStreetMap (ODbL), "height, x, z, x, z ..." in metres
  const OUTLINES = [
    '27,-19,-571,-19,-524,-24,-524,-24,-466,-77,-467,-77,-572;24,-266,-629,-189,-629,-189,-590,-266,-590;',
    '106,263,-772,222,-772,222,-795,216,-795,216,-822,263,-822;70,47,-677,49,-677,49,-701,125,-701,125,-662,49,-662;',
    '93,222,-795,222,-772,203,-772,202,-822,216,-822,216,-795;46,70,-822,70,-778,12,-778,12,-822;',
    '96,34,-885,53,-885,53,-850,43,-849,42,-846,23,-845,24,-864,33,-864;',
    '57,169,-772,169,-767,205,-767,205,-760,212,-760,212,-738,144,-738,144,-767,147,-767,147,-772;',
    '24,165,-462,165,-480,171,-480,171,-490,165,-490,165,-502,262,-501,262,-463;48,262,-555,222,-555,222,-612,262,-612;',
    '52,256,-598,256,-590,246,-590,246,-598;52,253,-564,253,-557,246,-557,247,-564;48,262,-612,262,-555,222,-555,222,-612;',
    '48,147,-626,184,-626,183,-559,146,-560;82,191,-591,198,-591,198,-603,200,-603,203,-625,215,-625,218,-575,206,-575,206,-578,191,-578;',
    '29,215,-612,222,-612,222,-545,192,-546,191,-625,215,-625;',
    '30,351,-511,351,-498,323,-463,296,-463,288,-471,291,-495,315,-519,308,-526,329,-547,336,-540,343,-546,364,-525;',
    '34,351,-511,351,-498,323,-463,296,-463,288,-471,291,-495,315,-519,308,-526,329,-547,358,-518;39,358,-518,343,-504,336,-511,329,-504,308,-526,329,-547;',
    '30,336,-553,277,-612,319,-654,378,-595;37,291,-598,287,-622,295,-630,316,-630,323,-623,330,-630,357,-602,358,-588,336,-567,316,-587,308,-580;',
    '44,357,-602,358,-588,336,-567,294,-609,298,-612,292,-621,299,-625,305,-619,309,-623,323,-609,337,-623;23,322,-566,315,-573,322,-580,329,-574;',
    '50,335,-701,336,-686,309,-686,309,-669,334,-669,334,-657,287,-658,290,-690,287,-690,287,-701;32,234,-655,234,-680,263,-680,263,-654;',
    '73,235,-717,261,-718,263,-716,263,-686,261,-684,233,-684,233,-715;31,218,-654,179,-654,179,-692,218,-692;39,179,-700,179,-654,145,-654,145,-700;',
    '99,211,-738,211,-700,156,-700,156,-705,160,-705,160,-738;42,178,-543,178,-515,144,-515,144,-544;',
    '24,-262,-545,-262,-548,-266,-548,-267,-577,-258,-577,-258,-580,-242,-578,-241,-545;19,174,-504,165,-504,165,-462,144,-462,144,-515,174,-515;',
    '27,-367,-580,-387,-579,-387,-628,-367,-629;21,71,-535,75,-510,75,-492,63,-492,63,-495,57,-495,55,-511,52,-514,50,-538;',
    '25,84,-591,90,-559,91,-541,72,-542,68,-575,66,-575,66,-593;25,-83,-513,-83,-492,-89,-492,-89,-473,-84,-473,-84,-463,-113,-462,-114,-513;',
    '26,-173,-494,-177,-494,-177,-474,-174,-474,-174,-462,-187,-462,-188,-509,-174,-510;15,-512,81,-487,80,-487,117,-512,117;',
    '20,-466,79,-487,79,-486,64,-467,64,-470,58,-486,58,-486,44,-466,44;18,-568,41,-568,81,-598,80,-599,42;131,500,-462,470,-462,470,-507,500,-507;',
    '20,-458,-481,-459,-461,-479,-461,-479,-482;24,456,-576,445,-573,435,-561,431,-566,440,-586,443,-586,443,-590,451,-597,456,-593;',
    '25,126,-528,124,-528,123,-513,121,-513,121,-504,103,-502,105,-535,108,-535,109,-544,126,-546;23,75,-465,75,-484,93,-484,93,-482,108,-480,108,-462;',
    '93,203,-772,181,-772,181,-822,202,-822;93,181,-789,165,-789,165,-822,181,-822;93,165,-786,174,-786,174,-772,144,-772,144,-822,165,-822;',
    '26,501,-518,456,-518,456,-550,442,-550,445,-557,455,-565,477,-566,477,-555,472,-555,472,-539,501,-539;',
    '22,539,-541,539,-518,501,-518,501,-530,504,-530,504,-541;51,-498,298,-515,298,-515,277,-497,277;',
    '24,-497,277,-425,277,-425,327,-445,327,-445,297,-498,298;57,-515,298,-541,298,-541,277,-515,277;',
    '24,-425,327,-445,327,-445,297,-541,298,-541,277,-425,277;15,-542,315,-538,315,-540,313,-456,314,-456,325,-541,325;',
    '40,-35,-607,-70,-604,-104,-606,-103,-629,-93,-626,-17,-628,-15,-623,-15,-578,-36,-578,-38,-594;',
    '40,-37,-577,-83,-577,-84,-586,-46,-587,-46,-584,-42,-584,-42,-581,-37,-581;',
    '27,-342,-522,-354,-521,-354,-523,-359,-524,-359,-538,-356,-539,-356,-545,-359,-546,-359,-564,-355,-564,-356,-568,-343,-568;',
    '27,-397,-564,-398,-547,-400,-545,-400,-539,-397,-538,-397,-524,-402,-523,-402,-521,-414,-521,-415,-566,-401,-568;',
    '25,-257,-461,-263,-463,-265,-469,-264,-473,-265,-539,-241,-539,-241,-510,-206,-510,-207,-462;',
    '58,-93,524,-92,540,-87,544,-106,566,-121,553,-115,545,-126,545,-126,524;',
    '20,-201,591,-246,554,-241,548,-259,542,-252,524,-236,530,-236,524,-166,524,-166,546,-220,546,-187,575;31,-126,524,-126,545,-154,545,-154,524;',
    '31,-126,591,-142,578,-121,553,-106,566;20,-70,591,-259,592,-259,524,-70,524;21,-130,-541,-196,-541,-202,-550,-196,-562,-131,-562;',
    '41,539,-463,500,-462,500,-507,538,-507;73,-19,710,-42,690,-18,662,5,681;31,-96,685,-137,651,-93,596,-52,632;64,11,585,48,629,17,666,-26,630;',
    '73,-43,566,-46,569,-43,571,-48,580,-46,582,-51,587,-49,589,-59,603,-82,583,-57,554;',
    '138,825,-960,810,-971,805,-984,804,-1008,822,-1008,835,-997,841,-985,841,-960;',
    '197,703,-1015,705,-983,703,-982,703,-968,672,-968,672,-1006,675,-1006,675,-1016;',
    '34,1050,-725,1050,-709,1056,-709,1056,-706,1059,-707,1060,-692,1056,-692,1056,-688,1050,-688,1050,-676,1005,-675,1005,-724;',
    '44,1056,-706,1056,-692,1041,-692,1041,-706;48,1054,-704,1054,-694,1044,-694,1043,-704;34,999,-733,1004,-737,1083,-737,1084,-660,999,-664;',
    '50,641,-894,641,-849,589,-849,589,-894;55,586,-739,586,-774,564,-774,564,-799,587,-799,588,-822,648,-822,648,-739;',
    '85,932,-824,932,-774,890,-774,890,-824;57,932,-889,932,-849,892,-849,891,-889;44,974,-849,939,-849,939,-896,974,-896;',
    '34,975,-546,975,-463,936,-463,936,-546;43,782,-463,782,-534,865,-534,865,-463;',
    '115,758,-851,747,-849,747,-847,725,-849,723,-851,722,-879,718,-879,717,-903,756,-904;51,648,-561,618,-560,617,-629,648,-629;',
    '44,525,-799,539,-799,539,-773,470,-773,470,-809,472,-809,472,-822,525,-822;134,681,-497,702,-497,701,-468,693,-464,674,-464,674,-488;',
    '28,716,-567,716,-547,674,-547,674,-580,696,-580,696,-567,699,-567,699,-573,710,-573,710,-567;29,419,-629,463,-630,464,-611,419,-610;',
    '54,564,-511,606,-511,606,-502,612,-502,612,-484,607,-484,606,-469,597,-469,597,-472,583,-470,564,-474;20,539,-541,504,-541,504,-566,539,-566;',
    '83,930,-894,891,-896,894,-930,925,-932,934,-916;81,1002,-824,1031,-823,1030,-784,1002,-785;',
    '58,1029,-785,1031,-781,1028,-775,1005,-777,1004,-775,1002,-776,1003,-784;',
    '75,756,-464,738,-464,723,-479,724,-500,719,-504,728,-507,718,-513,719,-547,756,-547;',
    '76,972,-721,934,-721,934,-712,907,-713,904,-759,929,-759,929,-765,971,-765,976,-759;134,620,-512,627,-522,629,-533,647,-534,647,-499,621,-499;',
    '31,628,-555,647,-555,647,-534,629,-533;24,647,-492,621,-492,621,-499,647,-499;',
    '35,892,-556,892,-589,905,-589,905,-587,914,-585,914,-577,933,-577,934,-553,895,-553,895,-556;',
    '132,947,-553,940,-559,942,-570,940,-581,946,-587,957,-586,968,-588,974,-582,973,-557,966,-553,958,-555;',
    '117,897,-596,891,-602,893,-613,890,-624,897,-630,908,-629,918,-631,925,-625,924,-600,916,-596,908,-598;134,492,-660,492,-687,528,-687,528,-659;',
    '116,476,-738,398,-738,398,-763,475,-763;244,713,-879,699,-879,700,-868,673,-868,673,-904,713,-904;34,892,-463,892,-546,936,-546,936,-463;',
    '183,815,-890,815,-848,795,-848,795,-890;92,795,-848,782,-848,781,-890,795,-890;188,599,-696,600,-663,566,-663,565,-702;',
    '129,934,-656,936,-704,974,-704,974,-656;34,934,-656,891,-656,891,-703,936,-704;34,974,-656,891,-656,891,-703,974,-704;',
    '97,749,-822,756,-816,756,-785,727,-785,718,-793,718,-821;58,864,-657,829,-658,830,-680,843,-680,843,-692,830,-692,831,-699,865,-698;',
    '31,820,-692,811,-692,810,-681,820,-681,820,-657,786,-658,786,-699,820,-699;24,-528,402,-527,346,-456,346,-457,401;',
    '56,1079,-508,1079,-463,1004,-463,1004,-506,1031,-507,1030,-520,1046,-520,1046,-507;51,1028,-630,1028,-601,999,-602,999,-631;',
    '24,1024,-580,1024,-552,1004,-552,1004,-581',
  ].join('');
  // Downtown north and west of that extract, from memory and approximate: x, z, height, w x d along the streets, r = turned by 45 degrees (north of Market Street the blocks lie so),
  // o = round, step = [share of the height, plan above it]. GUESS: sizes and shades
  const DOWNTOWN = [
    { x: 597, z: -995, h: 326, plan: 'sail' },
    { x: 651, z: -1779, h: 260, plan: 'pyramid' },
    { x: 330, z: -1582, h: 237, w: 58, d: 42, r: 1, look: 'granite', step: [[.86, .93], [.95, .8]] },
    { x: 611, z: -1427, h: 212, w: 34, d: 34, r: 1, look: 'pale' },
    { x: 601, z: -1092, h: 183, w: 44, d: 40, look: 'steel' },
    { x: 758, z: -1312, h: 183, w: 44, d: 44, r: 1, o: 1, look: 'clear' },
    { x: 278, z: -1304, h: 172, w: 44, d: 34, r: 1, look: 'silver' },
    { x: 400, z: -1277, h: 168, w: 40, d: 40, look: 'stone' },
    { x: 601, z: -1217, h: 160, w: 60, d: 36, r: 1, look: 'pale' },
    { x: 342, z: -1193, h: 168, w: 40, d: 36, r: 1, look: 'bronze' },
    { x: 497, z: -1212, h: 161, w: 50, d: 36, r: 1, look: 'stone' },
    { x: 1058, z: -1390, h: 174, w: 62, d: 22, r: 1, look: 'stone', step: [[.8, .82]] },
    { x: 797, z: -1539, h: 173, w: 62, d: 22, r: 1, look: 'stone', step: [[.86, .82]] },
    { x: 275, z: -1463, h: 151, w: 38, d: 34, r: 1, look: 'rose' },
    { x: 150, z: -1010, h: 155, w: 34, d: 30, look: 'clear' },
    { x: 330, z: -905, h: 133, w: 46, d: 30, look: 'terra', step: [[.72, .84], [.88, .62]] },
    { x: 470, z: -1020, h: 147, w: 48, d: 34, look: 'clear' },
    { x: 90, z: -850, h: 97, w: 34, d: 34, look: 'granite' },
    { x: 45, z: -1000, h: 147, w: 40, d: 30, look: 'pale', step: [[.7, .86]] },
    { x: -253, z: -1081, h: 133, w: 62, d: 28, look: 'steel', step: [[.7, .84], [.8, .68], [.9, .46]] },
    { x: -524, z: -833, h: 104, w: 52, d: 26, look: 'clear' },
    { x: -164, z: -1196, h: 121, w: 34, d: 34, look: 'stone' },
    { x: -570, z: -1536, h: 150, w: 44, d: 30, look: 'pale' },
  ];
  // Hills behind the city: x, z, height, half width
  const HILLS = [[-9768, 4690, 400, 2300], [-6932, -425, 283, 900], [-5650, -2265, 277, 800], [-5555, -1137, 281, 700], [-5200, 400, 190, 1300], [-4128, 1609, 132, 520], [-1998, 1363, 95, 650]];

  // ---------- fronts. One picture, four kinds of front in its four channels: 0 = wall, .6 to 1 = glass, unequal from pane to pane; so its small copies hold the share of glass by themselves.
  // It spans 8 bays by 16 floors
  const KINDS = { holes: [1, 0, 0, 0], bands: [0, 1, 0, 0], sheet: [0, 0, 1, 0], piers: [0, 0, 0, 1], none: [0, 0, 0, 0] };
  Far.fronts = function* (app) {
    const W = 256;
    const H = 512;
    const CELL = 32;
    const D = new Uint8Array(W * H * 4);
    let seed = 41;
    const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    const fill = (ch, x0, x1, y0, y1, v) => {
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) D[(y * W + x) * 4 + ch] = v * 255;
    };
    // a pane from the sill up; behind some a blind hangs down and lies pale behind the glass
    const pane = (ch, x0, x1, y0, y1, blinds) => {
      const v = .80 + (rnd() - .5) * .30 - (rnd() < .10 ? .20 : 0);
      fill(ch, x0, x1, y0, y1, v);
      if (rnd() < blinds) fill(ch, x0, x1, Math.round(y1 - (y1 - y0) * (.2 + .8 * rnd() ** 1.5)), y1, .50 + .12 * rnd());
    };
    for (let j = 0; j < 16; j++) {
      const y = j * CELL;
      yield;
      for (let i = 0; i < 8; i++) {
        const x = i * CELL;
        pane(0, x + 6, x + 15, y + 9, y + 26, .45);
        pane(0, x + 17, x + 26, y + 9, y + 26, .45);
        for (let k = 0; k < 2; k++) {
          const a = x + k * 16 + 1;
          pane(1, a, a + 15, y + 11, y + 29, .35);
          fill(2, a, a + 15, y, y + 6, .56 + .06 * rnd()); // the strip before the floor: glass too, but nothing behind it
          pane(2, a, a + 15, y + 7, y + 32, .22);
        }
        fill(3, x + 10, x + 32, y, y + 7, .44); // between the piers even the parapets are dark, so the eye sees upright strips
        pane(3, x + 10, x + 21, y + 7, y + 31, .30);
        pane(3, x + 22, x + 32, y + 7, y + 31, .30);
      }
    }
    return Tex.sent(new pc.Texture(app.graphicsDevice, {
      name: 'fronts', width: W, height: H, format: pc.PIXELFORMAT_RGBA8, mipmaps: true, anisotropy: 4,
      addressU: pc.ADDRESS_REPEAT, addressV: pc.ADDRESS_REPEAT, minFilter: pc.FILTER_LINEAR_MIPMAP_LINEAR, magFilter: pc.FILTER_LINEAR, levels: [D],
    }));
  };

  // What a front is made of: kind, size of a bay and of a floor in metres, wall (share of light thrown back), glass seen through, how much of the sky the glass mirrors square on
  const LOOKS = {
    pale: ['holes', 3.4, 3.9, [.37, .355, .325], [.10, .13, .15], .10],
    stone: ['piers', 3.2, 3.9, [.33, .305, .265], [.09, .11, .12], .10],
    granite: ['piers', 3.6, 3.9, [.15, .115, .10], [.05, .05, .05], .12],
    rose: ['holes', 3.2, 3.8, [.25, .205, .185], [.09, .10, .11], .10],
    terra: ['piers', 3.0, 3.7, [.45, .42, .36], [.09, .10, .10], .08],
    brick: ['holes', 3.4, 3.7, [.17, .115, .092], [.08, .10, .11], .08],
    grey: ['bands', 5.2, 3.8, [.29, .29, .28], [.08, .11, .13], .12],
    cream: ['bands', 4.6, 3.2, [.37, .35, .31], [.10, .13, .14], .12],
    homes: ['bands', 4.0, 3.1, [.42, .42, .41], [.09, .13, .15], .15],
    steel: ['sheet', 3.0, 4.0, [.27, .29, .30], [.08, .11, .14], .18],
    clear: ['sheet', 3.0, 3.9, [.24, .26, .27], [.07, .13, .16], .22],
    azure: ['sheet', 3.0, 3.6, [.10, .15, .20], [.04, .11, .20], .32],
    silver: ['sheet', 3.2, 4.0, [.28, .30, .30], [.06, .09, .10], .20],
    bronze: ['sheet', 3.2, 3.9, [.22, .18, .14], [.09, .07, .05], .18],
    rincon: ['piers', 4.6, 3.1, [.37, .37, .355], [.06, .11, .13], .17],
    sail: ['piers', 2.7, 4.5, [.40, .41, .41], [.07, .09, .11], .20],
    plant: ['none', 8, 8, [.21, .21, .205], [0, 0, 0], 0],
    crown: ['none', 8, 8, [.42, .43, .43], [0, 0, 0], 0],
    white: ['none', 8, 8, [.45, .45, .43], [0, 0, 0], 0],
    quartz: ['bands', 4.2, 3.9, [.56, .55, .52], [.10, .12, .13], .08],
    canyon: ['bands', 5.0, 3.6, [.27, .15, .115], [.08, .10, .11], .12],
    sand: ['holes', 3.6, 3.9, [.40, .33, .25], [.08, .10, .11], .10],
    verde: ['bands', 4.0, 3.6, [.24, .31, .255], [.08, .12, .12], .14],
  };
  const LOW = ['pale', 'brick', 'grey', 'cream', 'stone', 'pale', 'grey', 'rose'];
  const TALL = ['clear', 'homes', 'steel', 'cream', 'clear', 'silver', 'stone', 'homes'];

  // Shade that the towers throw on each other: how high the shadow reaches at a place. The sun does not move, so once is enough
  function shadows(blocks) {
    const S = Sky.sunDir;
    const flat = Math.hypot(S[0], S[2]);
    const hx = S[0] / flat;
    const hz = S[2] / flat;
    const fall = S[1] / flat;
    return (x, z, own) => {
      let top = -50;
      for (const block of blocks) {
        if (block === own) continue;
        const { R, h, cx, cz, r } = block;
        const along = (cx - x) * hx + (cz - z) * hz;
        if (along < -r || h - Math.max(0, along - r) * fall < top || Math.abs((cx - x) * hz - (cz - z) * hx) > r) continue;
        for (let i = 0, n = R.length; i < n; i += 2) {
          const x0 = R[i] - x;
          const z0 = R[i + 1] - z;
          const x1 = R[(i + 2) % n] - x;
          const z1 = R[(i + 3) % n] - z;
          const s0 = x0 * hz - z0 * hx;
          const s1 = x1 * hz - z1 * hx;
          if (s0 > 0 === s1 > 0) continue;
          const t = s0 / (s0 - s1);
          const d = (x0 + (x1 - x0) * t) * hx + (z0 + (z1 - z0) * t) * hz;
          if (d > 1.5) top = Math.max(top, h - d * fall);
        }
      }
      return top;
    };
  }

  // Plans: corner points x, z, x, z ... round a centre
  const slab = (x, z, w, d, turn = 0) => {
    const c = Math.cos(turn);
    const s = Math.sin(turn);
    return [[-1, -1], [1, -1], [1, 1], [-1, 1]].flatMap(([a, b]) => [x + (a * w * c - b * d * s) / 2, z + (a * w * s + b * d * c) / 2]);
  };
  const oval = (x, z, w, d, power, n, turn = 0) => Array.from({ length: n }, (_, i) => {
    const a = (i + .5) / n * 2 * Math.PI;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const m = 1 / (Math.abs(c) ** power + Math.abs(s) ** power) ** (1 / power);
    const u = c * m * w / 2;
    const v = s * m * d / 2;
    return [x + u * Math.cos(turn) - v * Math.sin(turn), z + u * Math.sin(turn) + v * Math.cos(turn)];
  }).flat();
  const middle = R => {
    let x = 0;
    let z = 0;
    for (let i = 0; i < R.length; i += 2) {
      x += R[i];
      z += R[i + 1];
    }
    return [x * 2 / R.length, z * 2 / R.length];
  };
  const scaled = (R, k, dx = 0, dz = 0) => {
    const [cx, cz] = middle(R);
    return R.map((v, i) => i & 1 ? cz + dz + (v - cz) * k : cx + dx + (v - cx) * k);
  };

  Far.towers = function* (app) {
    const P = [];
    const N = [];
    const C = [];
    const U = [];
    const K = [];
    const G = [];
    const I = [];
    let seed = 7;
    const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    const byte = v => Math.max(0, Math.min(255, Math.round(v * 255)));
    const blocks = []; // what throws shade
    const parts = [];
    let shade = () => -50;
    let own = null; // the block that is being built

    const vertex = (x, y, z, nx, ny, nz, wall, gloss, u, v, dark, kind, glass) => {
      P.push(x, y, z);
      N.push(nx, ny, nz);
      C.push(byte(Math.sqrt(wall[0])), byte(Math.sqrt(wall[1])), byte(Math.sqrt(wall[2])), byte(gloss));
      U.push(u, v, dark);
      K.push(...kind.map(byte));
      G.push(...glass.map(q => byte(Math.sqrt(q))), 255);
      return P.length / 3 - 1;
    };
    // one storey-high or tower-high piece: walls from y0 to y1, drawn in to k of its plan at the top, and a flat roof
    const put = ({ R, y0, y1, k = 1, look, tone = 1, round = false, base = y0, roof = true, at }) => {
      const [name, bay, floor, wall0, glass, gloss] = LOOKS[look];
      const kind = KINDS[name];
      const wall = wall0.map(v => v * tone);
      const n = R.length / 2;
      const [cx, cz] = at || middle(R);
      const slip = Math.floor(rnd() * 8) / 8;
      const lift = Math.floor(rnd() * 16) / 16;
      let area = 0;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        area += R[i * 2] * R[j * 2 + 1] - R[j * 2] * R[i * 2 + 1];
      }
      const s = area > 0 ? 1 : -1;
      const top = i => [cx + (R[i * 2] - cx) * k, cz + (R[i * 2 + 1] - cz) * k];
      const side = i => {
        const a = (i + n) % n;
        const b = (a + 1) % n;
        const dx = R[b * 2] - R[a * 2];
        const dz = R[b * 2 + 1] - R[a * 2 + 1];
        const l = Math.hypot(dx, dz) || 1;
        return [dz / l * s, -dx / l * s, l];
      };
      const blend = (a, b) => {
        const x = a[0] + b[0];
        const z = a[1] + b[1];
        const l = Math.hypot(x, z) || 1;
        return [x / l, z / l];
      };
      let run = 0;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        const f = side(i);
        const l = f[2];
        if (l < .3) continue;
        const na = round ? blend(side(i - 1), f) : f;
        const nb = round ? blend(f, side(i + 1)) : f;
        const [ax, az] = top(i);
        const [bx, bz] = top(j);
        const bays = round ? l / bay : Math.max(1, Math.round(l / bay)); // whole bays from corner to corner
        const pieces = name !== 'none' && l > 24 && !round ? 3 : 1; // the edge of a shadow falls across a wide front, not along it
        const on = t => [R[i * 2] + (R[j * 2] - R[i * 2]) * t, R[i * 2 + 1] + (R[j * 2 + 1] - R[i * 2 + 1]) * t];
        const darks = Array.from({ length: pieces + 1 }, (_, q) => {
          const [x, z] = on(q / pieces);
          return shade(cx + (x - cx) * .97 + f[0], cz + (z - cz) * .97 + f[1], own);
        });
        for (let q = 0; q < pieces; q++) {
          const corner = (t, up, dark) => {
            const [x0, z0] = on(t);
            const x = up ? ax + (bx - ax) * t : x0;
            const z = up ? az + (bz - az) * t : z0;
            const nx = na[0] + (nb[0] - na[0]) * t;
            const nz = na[1] + (nb[1] - na[1]) * t;
            const y = up ? y1 : y0;
            return vertex(x, y, z, nx, 0, nz, wall, gloss, slip + (run + bays * t) / 8, lift + (y - base) / floor / 16, dark, kind, glass);
          };
          const t0 = q / pieces;
          const t1 = (q + 1) / pieces;
          const v = [corner(t0, false, darks[q]), corner(t1, false, darks[q + 1]), corner(t1, true, darks[q + 1]), corner(t0, true, darks[q])];
          if (s > 0) I.push(v[0], v[2], v[1], v[0], v[3], v[2]);
          else I.push(v[0], v[1], v[2], v[0], v[2], v[3]);
        }
        run += bays;
      }
      if (!roof || k < .1) return;
      const lid = [];
      const grey = [.27, .265, .25].map(v => v * (.8 + rnd() * .4));
      for (let i = 0; i < n; i++) {
        const [x, z] = top(i);
        lid.push(vertex(x, y1, z, 0, 1, 0, grey, 0, 0, 0, -50, KINDS.none, [0, 0, 0]));
      }
      for (let i = 1; i < n - 1; i++) {
        if (s > 0) I.push(lid[0], lid[i + 1], lid[i]);
        else I.push(lid[0], lid[i], lid[i + 1]);
      }
    };
    // cooling towers, lift houses and screens: one or two dull boxes on every roof, set in from the edge
    const plant = (R, y, big) => {
      const [cx, cz] = middle(R);
      const w = Math.max(...R.filter((_, i) => !(i & 1)).map(v => Math.abs(v - cx)));
      const d = Math.max(...R.filter((_, i) => i & 1).map(v => Math.abs(v - cz)));
      const up = big ? 4.5 + rnd() * 3 : 2.6 + rnd() * 1.8;
      const tone = .8 + rnd() * .7;
      put({ R: scaled(R, .40 + rnd() * .28, (rnd() - .5) * w * .4, (rnd() - .5) * d * .4), y0: y - .1, y1: y + up, look: 'plant', tone });
      if (rnd() < .6) {
        const x = cx + (rnd() - .5) * w * .9;
        const z = cz + (rnd() - .5) * d * .9;
        put({ R: slab(x, z, 4 + rnd() * 4, 3 + rnd() * 3), y0: y - .1, y1: y + 2 + rnd() * 2.4, look: 'plant', tone: 1.5 - tone * .4 });
      }
    };
    // a straight white member on a front, from a to b, w wide, lying half a metre before the wall
    const brace = (a, b, w, cx, cz) => {
      const m = [(a[0] + b[0]) / 2 - cx, (a[2] + b[2]) / 2 - cz];
      const l = Math.hypot(...m) || 1;
      const out = Math.abs(m[0]) > Math.abs(m[1]) ? [Math.sign(m[0]), 0, 0] : [0, 0, Math.sign(m[1])];
      const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const s = [d[1] * out[2] - d[2] * out[1], d[2] * out[0] - d[0] * out[2], d[0] * out[1] - d[1] * out[0]];
      const n = Math.hypot(...s) || l;
      const dark = shade(a[0] + out[0] * 2, a[2] + out[2] * 2, own);
      const v = [[a, -1], [a, 1], [b, 1], [b, -1]].map(([p, g]) => vertex(p[0] + s[0] / n * g * w / 2 + out[0] * .6, p[1] + s[1] / n * g * w / 2, p[2] + s[2] / n * g * w / 2 + out[2] * .6,
        out[0], 0, out[2], LOOKS.white[3], 0, 0, 0, dark, KINDS.none, [0, 0, 0]));
      I.push(v[0], v[1], v[2], v[0], v[2], v[3], v[0], v[2], v[1], v[0], v[3], v[2]); // seen from both sides
    };
    const sail3 = (T, cx, cz) => { // a triangle of glass that stands up at a corner
      const [name, , , wall, glass, gloss] = LOOKS.silver;
      const m = [T[0][0] + T[1][0] - 2 * cx, T[0][2] + T[1][2] - 2 * cz];
      const n = Math.abs(m[0]) > Math.abs(m[1]) ? [Math.sign(m[0]), 0] : [0, Math.sign(m[1])];
      const v = T.map((p, i) => vertex(...p, n[0], 0, n[1], wall, gloss, i / 4, p[1] / 62, -50, KINDS[name], glass));
      I.push(...v, v[0], v[2], v[1]);
    };
    const tower = (R, y0, h, look, { step = [], round = false, tone = 1 } = {}) => {
      let k = 1;
      let y = y0;
      for (const [at, next] of [...step, [1, 1]]) {
        const y1 = y0 + (h - y0) * at;
        const Q = scaled(R, k);
        put({ R: Q, y0: y, y1, look, round, tone, base: y0 });
        if (at === 1) plant(Q, y1, h > 60);
        y = y1;
        k = next;
      }
    };
    const add = (R, h, build) => {
      const [cx, cz] = middle(R);
      let r = 0;
      for (let i = 0; i < R.length; i += 2) r = Math.max(r, Math.hypot(R[i] - cx, R[i + 1] - cz));
      const block = { R, h, cx, cz, r };
      blocks.push(block);
      parts.push({ d: Math.hypot(cx - 330, cz + 60), block, build });
    };

    // ---------- the outlines of the map; some are known by their first corner
    const KNOWN = {
      '703,-1015': (R, h) => tower(R, 0, h, 'steel', { step: [[.93, .86]] }),
      '713,-879': (_, h) => { // drawn in towards the top; white braces cross each front from edge to edge and meet in the corners, which stand up higher than what lies between
        const R = slab(693, -886, 40, 36);
        const k = .86;
        const y1 = h * .95;
        put({ R, y0: 0, y1, k, look: 'silver' });
        const [cx, cz] = middle(R);
        const Q = [[0, 1], [2, 3], [4, 5], [6, 7]].map(([a, b]) => [R[a], R[b]]);
        const at = (i, y) => {
          const m = 1 - (1 - k) * y / y1;
          return [cx + (Q[i % 4][0] - cx) * m, y, cz + (Q[i % 4][1] - cz) * m];
        };
        for (let i = 0; i < 4; i++) {
          const mid = y => [0, 1, 2].map(c => (at(i, y)[c] + at(i + 1, y)[c]) / 2);
          brace(at(i, 14), mid(y1 * .55), 1.5, cx, cz);
          brace(mid(y1 * .55), at(i, y1), 1.5, cx, cz);
          brace(at(i + 1, 14), mid(y1 * .55), 1.5, cx, cz);
          brace(mid(y1 * .55), at(i + 1, y1), 1.5, cx, cz);
          sail3([at(i, y1), mid(y1), [at(i, h)[0], h, at(i, h)[2]]], cx, cz);
          sail3([mid(y1), at(i + 1, y1), [at(i + 1, h)[0], h, at(i + 1, h)[2]]], cx, cz);
        }
      },
      '815,-890': (R, h) => tower(R, 0, h, 'clear', { step: [[.62, .9], [.84, .78]] }),
      '599,-696': (R, h) => { // blue glass that stands up as a screen round the plant. SOURCED: the January photo
        put({ R, y0: 0, y1: h - 9, look: 'azure', roof: false });
        put({ R: scaled(R, 1.01), y0: h - 9, y1: h, look: 'azure', tone: .7 });
      },
      '492,-660': (R, h) => tower(R, 0, h, 'clear', { step: [[.95, .84]] }),
      '947,-553': (R, h) => tower(R, 0, h, 'homes', { round: true }),
      '897,-596': (R, h) => tower(R, 0, h, 'homes', { round: true }),
      '681,-497': (R, h) => tower(R, 0, h, 'clear', { step: [[.94, .86]] }),
      '620,-512': (R, h) => tower(R, 0, h, 'clear', { step: [[.94, .86]] }),
      // Mission Rock, across the bridge at the south end of 3rd Street: red-brown and stepped (73 m), sand-coloured bays of unequal height (64 m), bands of green glazed tile (73 m).
      // Heights and colours: sfyimby.com (September 2022, 2024), Wikipedia; how the masses are cut: GUESS
      '-43,566': (R, h) => {
        put({ R, y0: 0, y1: 21, look: 'canyon' });
        put({ R: scaled(R, .92), y0: 21, y1: 46, look: 'canyon', base: 0 });
        put({ R: scaled(R, .80, -2, 2), y0: 46, y1: h, look: 'canyon', base: 0 });
        plant(scaled(R, .8, -2, 2), h, true);
      },
      '11,585': (R, h) => {
        const at = (u, v) => [0, 1].map(k => (R[k] * (1 - u) + R[2 + k] * u) * (1 - v) + (R[6 + k] * (1 - u) + R[4 + k] * u) * v);
        for (const [a, b, e, f, y] of [[0, .48, 0, .52, 58], [.48, 1, 0, .46, h], [0, .54, .52, 1, h - 2], [.54, 1, .46, 1, 51]]) {
          put({ R: [...at(a, e), ...at(b, e), ...at(b, f), ...at(a, f)], y0: 0, y1: y, look: 'sand' });
        }
      },
      '-19,710': (R, h) => {
        put({ R, y0: 0, y1: 19, look: 'verde' });
        put({ R: scaled(R, .86), y0: 19, y1: h, look: 'verde', base: 0 });
        plant(scaled(R, .86), h, true);
      },
    };
    for (const line of OUTLINES.split(';')) {
      const [h, ...R] = line.split(',').map(Number);
      const own = KNOWN[R[0] + ',' + R[1]];
      const look = (h > 85 ? TALL : LOW)[Math.floor(rnd() * 8)];
      const tone = .85 + rnd() * .28;
      const step = !own && R.length === 8 && h > 40 && h < 125 && rnd() < .4 ? [[.8 + rnd() * .1, .78 + rnd() * .1]] : [];
      add(R, h, () => own ? own(R, h) : tower(R, 0, h, look, { step, tone }));
    }

    // ---------- Rincon Hill, from the city map. Two slender white towers with round corners: narrow piers from top to bottom, a heavier line every dozen floors, a plain white band
    // of 14 m at the top, a lower shoulder along one side. Beside them one of glass and slabs with balconies. SOURCED: a photo from 4th and Townsend in January; GUESS: floors, the slabs
    for (const q of window.Buildings && Buildings.list || []) {
      if (q.drop || !Buildings.beyond(q)) continue;
      const X = q.b[8].map(e => e[0] / 100);
      const Z = q.b[8].map(e => e[1] / 100);
      const x0 = Math.min(...X);
      const z0 = Math.min(...Z);
      const w = Math.max(...X) - x0;
      const d = Math.max(...Z) - z0;
      const x = x0 + w / 2;
      const z = z0 + d / 2;
      const h = q.b[3] / 100;
      const y0 = q.b[2] / 100 - 14;
      if (h > 170) {
        const R = oval(x, z, w, d, 7, 24);
        add(R, h, () => {
          put({ R, y0, y1: h - 14, look: 'rincon', round: true, roof: false });
          put({ R: scaled(R, 1.012), y0: h - 14, y1: h, look: 'white', round: true });
          for (const t of [.25, .5, .75]) put({ R: scaled(R, 1.012), y0: y0 + (h - y0) * t, y1: y0 + (h - y0) * t + 1.4, look: 'white', round: true, roof: false });
          put({ R: slab(x + w * .30, z - d * .06, w * .62, d * .62), y0, y1: y0 + (h - y0) * .80, look: 'rincon', base: y0 });
          put({ R: slab(x, z, w * .4, d * .4), y0: h - .1, y1: h + 2.6, look: 'plant' });
        });
      } else {
        const round = h > 120;
        const R = round ? oval(x, z, w * 1.02, d * 1.02, 6, 20) : slab(x, z, w, d);
        add(R, h, () => tower(R, y0, h, round ? 'clear' : h > 80 ? 'cream' : 'homes', { round }));
      }
    }

    // ---------- downtown
    const sail = ({ x, z, h }) => { // a square with round corners that draws in towards an open crown
      const W = [[0, 25], [.30, 25], [.45, 24.6], [.58, 23.7], [.70, 22.3], [.80, 20.6], [.88, 18.7], [.94, 16.8], [1, 14.6]];
      for (let q = 0; q < W.length - 1; q++) {
        const [a, r0] = W[q];
        const [b, r1] = W[q + 1];
        const open = q > 5; // the crown is a lattice with nothing behind it
        put({ R: oval(x, z, r0 * 2, r0 * 2, 4, 24), y0: h * a, y1: h * b, k: r1 / r0, look: 'sail', round: true, base: 0, at: [x, z], roof: q === 7, tone: open ? 1.25 : 1 });
      }
    };
    const pyramid = ({ x, z, h }) => { // white, with the two lift shafts as fins on its upper half and a plain metal tip
      const turn = Math.PI / 4;
      const half = 23;
      const at = y => 1 - y / 268;
      for (const [a, b, look] of [[0, 205, 'quartz'], [205, h, 'crown']]) {
        put({ R: slab(x, z, half * 2 * at(a), half * 2 * at(a), turn), y0: a, y1: b, k: at(b) / at(a), look, at: [x, z], base: 0 });
      }
      for (const g of [-10.2, 10.2]) put({ R: slab(x + Math.cos(turn) * g, z + Math.sin(turn) * g, 7.5, 6, turn), y0: 112, y1: 178, k: .8, look: 'crown', tone: 1.3 });
    };
    for (const t of DOWNTOWN) {
      const turn = t.r ? Math.PI / 4 : 0;
      if (t.plan) add(slab(t.x, t.z, 46, 46, turn), t.h * .8, () => t.plan === 'sail' ? sail(t) : pyramid(t));
      else {
        const R = t.o ? oval(t.x, t.z, t.w, t.d, 2, 12, turn) : slab(t.x, t.z, t.w, t.d, turn);
        add(R, t.h, () => tower(R, 0, t.h, t.look, { step: t.step, round: !!t.o }));
      }
    }
    shade = shadows(blocks);
    parts.sort((a, b) => a.d - b.d); // the near ones first: what they hide need not be painted
    for (const p of parts) {
      own = p.block;
      p.build();
      yield;
    }

    // ---------- hills: houses in rows up to the green tops, wet and green after the first winter rain
    const ROWS = [-.1, .12, .3, .5, .7, .86, 1];
    for (const [x, z, h, w] of HILLS) {
      const d = Math.hypot(x, z);
      const tx = -z / d;
      const tz = x / d;
      const n = 54;
      const k = P.length / 3;
      const bare = d > 9000 || h > 270;
      for (let i = 0; i <= n; i++) {
        const u = (i / n * 2 - 1) * 2.1;
        const top = h * Math.exp(-u * u) * (1 + .05 * Math.sin(i * 1.3 + x) + .035 * Math.sin(i * 2.9 + z)) - h * .012;
        for (const r of ROWS) {
          const speck = .5 + .5 * Math.sin(i * 7.3 + r * 41 + x) * Math.cos(i * 3.1 - r * 23);
          const green = bare ? Math.min(1, Math.max(0, (r * top - 110) / 90)) : r > .9 ? .7 : .25 * speck;
          const house = .15 + .10 * speck;
          const c = [[1, .075], [.98, .088], [.92, .045]].map(([a, b]) => house * a * (1 - green) + b * green);
          const back = (1 - r) * w * .5; // the slope: its foot lies nearer
          vertex(x + tx * u * w - x / d * back, r < 0 ? -30 : top * r, z + tz * u * w - z / d * back, -x / d * .75, .66, -z / d * .75, c, 0, 0, 0, -50, KINDS.none, [0, 0, 0]);
        }
      }
      const m = ROWS.length;
      for (let i = 0; i < n; i++) {
        for (let r = 0; r < m - 1; r++) {
          const q = k + i * m + r;
          I.push(q, q + m, q + 1, q + 1, q + m, q + m + 1);
        }
      }
    }
    // the mast on the hill: three legs that draw together, with cross pieces
    {
      const x = -5599;
      const z = -1729;
      const y = 254;
      for (const o of [-14, 0, 14]) put({ R: slab(x, z + o, 6, 6), y0: y, y1: y + 298, k: .5, look: 'rose', roof: false });
      for (const u of [110, 180, 226]) put({ R: slab(x, z, 8, 36), y0: y + u, y1: y + u + 7, look: 'rose' });
    }

    const mesh = new pc.Mesh(app.graphicsDevice);
    const n = P.length / 3;
    mesh.setPositions(P);
    mesh.setNormals(N);
    mesh.setColors32(new Uint8Array(C));
    mesh.setVertexStream(pc.SEMANTIC_TEXCOORD0, U, 3);
    mesh.setVertexStream(pc.SEMANTIC_TEXCOORD1, new Uint8Array(K), 4, n, pc.TYPE_UINT8, true);
    mesh.setVertexStream(pc.SEMANTIC_TEXCOORD2, new Uint8Array(G), 4, n, pc.TYPE_UINT8, true);
    mesh.setIndices(n > 65535 ? new Uint32Array(I) : new Uint16Array(I));
    mesh.update();
    Far.stats = { triangles: I.length / 3, corners: n };
    return mesh;
  };

  // ---------- the low clouds: small fair-weather cumulus with their bases at 900 m, in loose groups, most of them where the land beyond the bay warms. Each is one picture (media/clouds.jpg, made by
  // scripts/sky/clouds.py) that stands at its true place and drifts with the wind, so near ones move faster than far ones. x, z, width, height, how ragged. GUESS: all of it
  const PLACES = [[20500, -11800, 1900, 420, 0.65], [20200, -4800, 2600, 560, 0.55], [26500, -4100, 2100, 420, 0.85], [27800, -900, 2800, 640, 0.55],
    [16900, 5500, 1700, 370, 0.75], [22200, 10900, 2400, 550, 0.65], [20100, 8200, 2900, 680, 0.55], [22600, 15900, 2000, 420, 0.85],
    [12100, 21200, 2200, 480, 0.65], [1600, 22000, 1900, 420, 0.75], [12200, -23400, 2400, 520, 0.65], [5700, -27600, 2700, 560, 0.65],
    [-6700, -18500, 1500, 300, 0.95], [15500, -3000, 1100, 240, 1], [16200, -7200, 1000, 210, 1], [-14000, 12000, 2100, 360, 0.95]];
  Far.clouds = app => {
    const P = [];
    const U = [];
    const I = [];
    PLACES.map((p, i) => [i, ...p]).sort((a, b) => Math.hypot(b[1], b[2]) - Math.hypot(a[1], a[2])).forEach(([i, x, z, w], k) => {
      for (const [a, b] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) {
        P.push(x, z, w * 1.12);
        U.push(a, b, i % 4, Math.floor(i / 4));
      }
      I.push(k * 4, k * 4 + 1, k * 4 + 2, k * 4, k * 4 + 2, k * 4 + 3);
    });
    const mesh = new pc.Mesh(app.graphicsDevice);
    mesh.setPositions(P);
    mesh.setVertexStream(pc.SEMANTIC_TEXCOORD0, U, 4);
    mesh.setIndices(new Uint16Array(I));
    mesh.update();
    return mesh;
  };
  // The two pictures of cloud come by themselves; until then, and if they do not come at all, the sky is clear
  Far.pictures = (app, set) => {
    const load = async (url, uniform, format, address) => {
      const im = new Image();
      im.src = url;
      await im.decode();
      const t = new pc.Texture(app.graphicsDevice, {
        name: uniform, width: im.width, height: im.height, format, mipmaps: true, anisotropy: address === pc.ADDRESS_REPEAT ? 4 : 1,
        addressU: address, addressV: address, minFilter: pc.FILTER_LINEAR_MIPMAP_LINEAR, magFilter: pc.FILTER_LINEAR,
      });
      t.setSource(im);
      set(uniform, t);
    };
    const none = new pc.Texture(app.graphicsDevice, { name: 'no cloud', width: 1, height: 1, format: pc.PIXELFORMAT_RGBA8, mipmaps: false, levels: [new Uint8Array([0, 0, 0, 255])] });
    set('sky_cloud', none);
    set('far_clouds', none);
    Far.here = Promise.all([
      load('media/cirrus.jpg', 'sky_cloud', pc.PIXELFORMAT_R8, pc.ADDRESS_REPEAT),
      load('media/clouds.jpg', 'far_clouds', pc.PIXELFORMAT_RGBA8, pc.ADDRESS_CLAMP_TO_EDGE),
    ]).catch(e => console.warn('no clouds', e && e.message || ''));
  };
  Far.CLOUDVS = `
    attribute vec3 aPlace; attribute vec4 aCorner; uniform mat4 matrix_viewProjection; uniform vec3 view_position; uniform vec2 far_drift;
    varying vec2 vUv; varying vec3 vD; varying float vA;
    void main(void) {
      vec2 p = mod(aPlace.xy + far_drift + 38000.0, 76000.0) - 38000.0 - view_position.xz; float l = length(p), w = aPlace.z; vec2 d = p / l;
      vD = vec3(p.x - d.y * aCorner.x * w * 0.5, 900.0 - w * 0.035 + aCorner.y * w * 0.5 - view_position.y, p.y + d.x * aCorner.x * w * 0.5);
      vA = smoothstep(5000.0, 8000.0, l) * (1.0 - smoothstep(30000.0, 37000.0, l));
      vUv = (aCorner.zw + vec2(aCorner.x * 0.5 + 0.5, 1.0 - aCorner.y)) / 4.0;
      gl_Position = matrix_viewProjection * vec4(vD + view_position, 1.0); gl_Position.z = gl_Position.w * 0.999998;
    }`;
  Far.CLOUDFS = (haze, grain) => `
    #include "gammaPS"
    #include "tonemappingPS"
    ${haze}
    ${grain}
    varying vec2 vUv; varying vec3 vD; varying float vA; uniform vec3 sky_sunRGB; uniform vec3 sky_amb; uniform sampler2D far_clouds;
    void main(void) {
      vec3 t = texture2D(far_clouds, vUv).rgb; float a = smoothstep(0.03, 0.98, t.b) * vA; if (a < 0.004) discard;
      vec3 c = sky_sunRGB * t.r * t.r * t.r * 1.32 + sky_amb * t.g * t.g * 0.62;
      c = mix(skyHaze(vD), c, exp(-length(vD) * sky_sun.w * 0.15)); // most of the haze lies lower than the clouds
      gl_FragColor = vec4(gammaCorrectOutput(toneMap(skyKnee(c))) + grain(), a);
    }`;

  // Depth: real up to 60 % of the far plane, then squeezed as in water.js, so towers, bridge and shore hide each other rightly
  Far.VS = `
    attribute vec3 aPosition; attribute vec3 aNormal; attribute vec4 aColor; attribute vec3 aFront; attribute vec4 aKind; attribute vec4 aGlass;
    uniform mat4 matrix_viewProjection; uniform vec4 camera_params;
    varying vec3 vP; varying vec3 vN; varying vec4 vC; varying vec3 vF; varying vec4 vK; varying vec3 vG;
    void main(void) {
      vP = aPosition; vN = aNormal; vC = vec4(aColor.rgb * aColor.rgb, aColor.a); vF = aFront; vK = aKind; vG = aGlass.rgb * aGlass.rgb;
      vec4 c = matrix_viewProjection * vec4(aPosition, 1.0); float f = camera_params.y, n = camera_params.z, s = f * 0.6;
      if (c.w > s) { float iw = 1.0 / s - (1.0 / s - 1.0 / (0.985 * f)) * (1.0 - s / c.w); c.z = c.w * ((f + n) / (f - n) - 2.0 * f * n / (f - n) * iw); }
      gl_Position = c;
    }`;
  // haze, grain: the texts of sky.js
  Far.FS = (haze, grain) => `
    #include "gammaPS"
    #include "tonemappingPS"
    ${haze}
    ${grain}
    varying vec3 vP; varying vec3 vN; varying vec4 vC; varying vec3 vF; varying vec4 vK; varying vec3 vG;
    uniform vec3 view_position; uniform vec3 sky_sunRGB; uniform vec3 sky_amb; uniform vec3 far_high; uniform sampler2D far_fronts;
    void main(void) {
      vec3 v = vP - view_position, n = normalize(vN); float l = length(v); vec3 d = v / l;
      float sunny = max(0.0, dot(n, sky_sun.xyz)) * smoothstep(-1.5, 1.5, vP.y - vF.z);
      float glass = min(1.0, dot(texture2D(far_fronts, vF.xy, 0.4), vK) * 1.2);
      float some = texture2D(far_fronts, vF.xy * vec2(0.37, 0.093) + 0.3, 1.0).g; // whole groups of floors have their blinds down or stand dark: no two parts of a front are quite alike
      float open = mix(0.58, 1.0, smoothstep(0.0, 70.0, vP.y)); // between houses less of the sky is left
      vec3 light = sky_sunRGB * sunny + sky_amb * open * (0.74 + 0.26 * n.y), c = vC.rgb * light * (1.0 - glass);
      if (vC.a > 0.01) {
        vec3 r = reflect(d, n);
        // what the glass faces: the sky, paler low down; and where the look goes down or nearly level, the town over the way, with a ragged edge
        float town = smoothstep(-14.0, 14.0, vP.y + 170.0 * r.y - 44.0 - 20.0 * sin(vP.x * 0.071 + vP.z * 0.093) * sin(vP.x * 0.023 - vP.z * 0.031));
        vec3 air = mix(skyHaze(r), far_high, smoothstep(0.0, 0.36, r.y)); air = mix(vec3(0.17, 0.165, 0.16) * (sky_sunRGB * 0.30 + sky_amb * 0.6), air, town);
        float edge = 1.0 - abs(dot(d, n)); edge *= edge; float f = vC.a + (1.0 - vC.a) * edge * edge * (1.0 - vC.a * 0.6);
        float hit = max(0.0, dot(r, sky_sun.xyz)); hit *= hit; hit *= hit; hit *= hit; hit *= hit; hit *= hit; hit *= hit; hit *= hit; // the sun in panes that do not all stand quite true: a lobe some five degrees wide
        c += glass * (0.66 + 0.75 * some) * (vG * (light * 0.26 + sky_amb * 0.25) + air * f + sky_sunRGB * hit * f * 9.0 * step(vF.z, vP.y));
      }
      // the air between: it takes contrast away, blue first, and puts its own light in
      vec3 clear = exp(-l * sky_sun.w * 0.55 * vec3(0.80, 1.0, 1.32));
      gl_FragColor = vec4(gammaCorrectOutput(toneMap(mix(skyHaze(v), c, clear))) + grain(), 1.0);
    }`;
}
