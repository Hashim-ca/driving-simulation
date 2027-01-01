// Shopfronts. Each shop is cut into its wall: frame, bulkhead, glass, recessed door, lit room behind, sign, awning, pavement furniture.
// d.shops entry: [x_cm, z_cm, yaw, width_cm, name, kind, number, signColour, awningColour, status 0 open 1 unsure 2 closed for good 3 shut at this hour (Tuesday 13:20): the name stays, the light is off, terrace 0/1, letterColour]
// Fills City.shops, which the rides use. Needs three materials (Shops.materials) and kit.shopMats = true; without them it falls back to plain colours.
const Shops = {}; window.Shops = Shops;
{
  const S = 2048, TEXT_TOP = 768;           // own atlas: pictures in the top 768 px, lettering below. A second canvas of half the size, white where there are letters, becomes its alpha: signs are cut out along it
  let cv, g, mk, m2, sheet, rows, rowY, cells, seed, lost, used;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const hash = s => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 1000003; return h; };
  const uvOf = (x, y, w, h) => [(x + 1) / S, 1 - (y + h - 1) / S, (x + w - 1) / S, 1 - (y + 1) / S];

  // per kind: [-, -, frame, bulkhead, awning]. The lettering and the colour of the sign come from type.js
  const LOOK = {
    cafe: [['#26352f', '#f2ead6', '#26352f', '#3c4a42', '#33493f', 'italic'], ['#efe7d8', '#3a2a20', '#3b2f27', '#5b4636', '#8a4b2f', 'serif'], ['#2b2725', '#f0dcb4', '#2b2725', '#6b4a33', '#b08a4a', 'type'], ['#dfe4e2', '#24424c', '#e6e5df', '#5f7b80', '#3b6270', 'light'], ['#d9a441', '#2a2118', '#2a2522', '#4b3c2c', '#2a2522', 'narrow', 1], ['#1f4e5a', '#f6efdc', '#e9e4d6', '#2c5b66', '#1f4e5a', 'serif']],
    restaurant: [['#1d1f22', '#efe3cc', '#1d1f22', '#2a2c2f', '#23272b', 'serif', 1], ['#6b2420', '#f7ead2', '#3a1f1a', '#4e2a22', '#7a2b24', 'sans'], ['#e9e2d4', '#22282b', '#4a3a2c', '#6a5440', '#3a4a42', 'narrow', 1], ['#22394a', '#f2ecdc', '#22394a', '#2f4656', '#27455a', 'sans'], ['#c98a2e', '#241a12', '#2d2620', '#3d332a', '#b5762a', 'heavy', 1], ['#1f5b4a', '#f7eed6', '#20342d', '#2b463c', '#1f5b4a', 'serif'], ['#b5432b', '#fff3dd', '#2b2320', '#41332c', '#b5432b', 'narrow', 1]],
    bar: [['#141518', '#f0c886', '#141518', '#24201d', '#1c1d20', 'serif', 1], ['#2a1a16', '#ead8b8', '#2a1a16', '#3c2620', '#3a2019', 'type', 1], ['#16262a', '#e8efe9', '#16262a', '#213539', '#1b3136', 'narrow', 1]],
    club: [['#17151d', '#f1eef8', '#17151d', '#221f2b', '#1d1a26', 'heavy', 1]],
    shop: [['#f0eee8', '#1d1f21', '#c9c8c2', '#b9b6ae', '#5b6468', 'sans'], ['#2d3a44', '#f3f3ef', '#2d3a44', '#3a4852', '#3b4c58', 'light'], ['#e7dfcf', '#5a2d22', '#544538', '#6a5746', '#7c4030', 'serif'], ['#35403a', '#f1eee2', '#d9d8d2', '#8d9188', '#4c5d52', 'narrow', 1], ['#2f5d9b', '#ffffff', '#d5d8da', '#8b9196', '#2f5d9b', 'sans'], ['#f3c94b', '#26221c', '#2f2d2a', '#55504a', '#26221c', 'heavy']],
    gallery: [['#f6f6f3', '#151515', '#1c1d1f', '#e3e2de', '#333333', 'light']],
    market: [['#8c241d', '#fff4dc', '#a9aaa6', '#7b7f7e', '#8c241d', 'heavy', 1], ['#22523a', '#fbf6dd', '#a9aaa6', '#6d7571', '#22523a', 'heavy', 1], ['#e3b93f', '#31240f', '#8f918e', '#7a5a34', '#c9992a', 'narrow', 1]],
    gym: [['#17191c', '#f2f3f1', '#17191c', '#26292c', '#17191c', 'heavy', 1], ['#e8e9e7', '#17324a', '#2b3338', '#3b4449', '#17324a', 'narrow', 1]],
    salon: [['#efe6e0', '#3c2b2b', '#efe9e4', '#cbbfb7', '#7d5f60', 'italic'], ['#2c2a2e', '#eadfd6', '#2c2a2e', '#403c42', '#4d4450', 'light'], ['#d9e2de', '#26443d', '#e8ebe8', '#a9b8b2', '#4c7369', 'serif'], ['#8d3f57', '#fbeef0', '#efe9e4', '#b9a5a8', '#8d3f57', 'italic']],
    bank: [['#e9eaea', '#24303a', '#7d858a', '#8d9092', '#35424c', 'sans'], ['#283846', '#f1f2f2', '#8b9296', '#7e8486', '#283846', 'sans']],
    office: [['#2c3135', '#eceeee', '#2c3135', '#3a4045', '#2c3135', 'light'], ['#e9e9e5', '#22272b', '#5c6468', '#777d80', '#444b50', 'light']],
    hotel: [['#1e2328', '#ead9b0', '#1e2328', '#33302b', '#2a2320', 'serif', 1]],
    garage: [['#27497a', '#ffffff', '#6d7376', '#6d7376', '#27497a', 'narrow', 1], ['#d8d6cc', '#8a1f1a', '#6d7376', '#6d7376', '#8a1f1a', 'heavy', 1]],
    vacant: [['#8f8d86', '#6f6d67', '#55585a', '#6b6a66', '#777777', 'sans'], ['#a39c8e', '#7e7869', '#4a4641', '#5f594f', '#777777', 'sans'], ['#7d8283', '#686d6e', '#6e7375', '#5b5f60', '#777777', 'sans']],
    other: [['#3b454d', '#f2f3f2', '#4a5359', '#5b6368', '#3b454d', 'sans'], ['#e6e2d8', '#2c3339', '#5e5a52', '#77736a', '#5b6468', 'serif']]
  };
  // room behind the glass per kind: [wall low, wall high, floor, picture, lamps]
  const ROOM = { cafe: ['#6b5440', '#b18d63', '#4a3a2c', 0, 1], restaurant: ['#50382b', '#94694a', '#3a2a20', 7, 1], bar: ['#2a1d17', '#5a3a26', '#1f1713', 1, 1], club: ['#1d1722', '#3d2c4a', '#151217', 1, 0], shop: ['#8f8a80', '#c9c2b4', '#6d675d', 3, 0], gallery: ['#b9b7b1', '#dedcd6', '#8a857b', 4, 0], market: ['#7f7f78', '#bdbdb2', '#6e6e68', 2, 0], gym: ['#4f565b', '#8c9498', '#2b2d2f', 5, 0], salon: ['#8e7f78', '#cbbcb2', '#6b5f57', 6, 0], bank: ['#7b8287', '#b7bdc0', '#6a6e70', 6, 0], office: ['#6c6f70', '#a9acab', '#55585a', 6, 0], hotel: ['#5a4634', '#a8845a', '#4a4038', 6, 1], garage: ['#242628', '#3a3d3f', '#2c2e30', -1, 0], vacant: ['#55534e', '#74716a', '#4c4a45', -1, 0], other: ['#77736b', '#aea89c', '#5e5a53', 6, 0] };

  // ---------- atlas
  function pictures() {
    const cell = (i, f) => { const X = (i % 4) * 512, Y = (i >> 2) * 256; g.save(); g.beginPath(); g.rect(X, Y, 512, 256); g.clip(); g.translate(X, Y); f(); g.restore(); };
    const wall = (a, b) => { const z = g.createLinearGradient(0, 0, 0, 256); z.addColorStop(0, a); z.addColorStop(1, b); g.fillStyle = z; g.fillRect(0, 0, 512, 256); };
    const R = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
    const glow = (x, y, r, c) => { const z = g.createRadialGradient(x, y, 0, x, y, r); z.addColorStop(0, c); z.addColorStop(1, 'rgba(255,210,140,0)'); g.fillStyle = z; g.fillRect(x - r, y - r, 2 * r, 2 * r); };
    const PACK = ['#d9d2c0', '#c7b48f', '#8d4a34', '#3f5a52', '#2f4256', '#b98a4a', '#e6e2d6', '#6b6257', '#a3a89c', '#74312c', '#4a4038', '#c9cbc6'];
    // things on a shelf come in runs of the same item, with shade under the shelf above
    const goods = (x, y, w, h, lo, hi) => { const z = g.createLinearGradient(0, y, 0, y + h); z.addColorStop(0, 'rgba(25,18,12,.55)'); z.addColorStop(1, 'rgba(25,18,12,.12)'); g.fillStyle = z; g.fillRect(x, y, w, h); for (let a = x; a < x + w - 8;) { const c = PACK[rnd() * 12 | 0], b = 4 + rnd() * 7, k = h * (lo + rnd() * (hi - lo)), n = 2 + rnd() * 5 | 0, t = rnd(); if (t < .22) { for (let i = 0; i < 5; i++) { R(PACK[rnd() * 12 | 0], a + rnd() * 1.5, y + h - 4 - i * 4.2, 20, 3.6); R('rgba(0,0,0,.22)', a, y + h - .6 - i * 4.2, 21, .8); } a += 25; continue; } if (t < .4) { for (let i = 0; i < n && a < x + w - 8; i++, a += 9) { g.fillStyle = c; g.beginPath(); g.ellipse(a + 4, y + h - 7, 4, 7, 0, 0, 7); g.fill(); R(c, a + 2.6, y + h - 17, 2.8, 6); R('rgba(255,255,255,.35)', a + 1.6, y + h - 11, 1.2, 6); } continue; } for (let i = 0; i < n && a < x + w - b; i++, a += b + .8) { R(c, a, y + h - k, b, k); R('rgba(255,255,255,.35)', a + 1, y + h - k * .62, b - 2, k * .22); R('rgba(0,0,0,.25)', a + b - 1, y + h - k, 1, k); } a += rnd() * 7; } };
    cell(0, () => { wall('#b9946a', '#6d5440'); for (let x = 0; x < 512; x += 16) R('rgba(0,0,0,.05)', x, 0, 1, 256); for (let i = 0; i < 3; i++) { R('#1f201f', 60 + i * 134, 34, 118, 66); for (let k = 0; k < 6; k++) R('rgba(240,235,220,.75)', 70 + i * 134, 44 + k * 9, 30 + rnd() * 44, 2.4), R('rgba(240,235,220,.75)', 160 + i * 134, 44 + k * 9, 10, 2.4); } R('#3b2b20', 40, 124, 432, 5); goods(44, 104, 424, 20, .4, .7); R('#3a2a1f', 40, 158, 432, 5); goods(44, 134, 424, 24, .4, .9); R('#c9ccca', 196, 172, 92, 36); R('#777b7a', 204, 180, 76, 10); R('#33241a', 0, 208, 512, 48); for (let i = 0; i < 4; i++) glow(70 + i * 124, 24, 90, 'rgba(255,214,150,.45)'); });
    cell(1, () => { wall('#5b3a26', '#1d1410'); R('#4a5558', 120, 26, 272, 130); for (let r = 0; r < 3; r++) { const y = 66 + r * 44; for (let x = 60; x < 452; x += 8.4) { const h = 16 + rnd() * 9, c = ['#5a3516', '#8a5a22', '#2c3a24', '#b98a3e', '#3a2414', '#a9b0aa', '#6e2a1c', '#d0b27a'][rnd() * 8 | 0]; R(c, x, y - h, 6, h); R(c, x + 2, y - h - 7, 2, 7); R('rgba(240,232,210,.6)', x + .5, y - h * .7, 5, h * .35); R('rgba(255,240,210,.35)', x + 1, y - h, 1, h); } R('#d9a45c', 56, y, 400, 2); R('#23150e', 56, y + 2, 400, 5); } R('#2b1a12', 0, 190, 512, 66); R('#7a4d2c', 0, 186, 512, 6); for (let i = 0; i < 5; i++) glow(50 + i * 104, 20, 96, 'rgba(255,190,110,.5)'); });
    cell(2, () => { wall('#d2d2c6', '#8f8f86'); for (let r = 0; r < 5; r++) { goods(6, 20 + r * 44, 500, 38, .4, .85); R('#e7e6df', 0, 58 + r * 44, 512, 6); R('#b8332a', 0, 60 + r * 44, 512, 1.6); } for (let i = 0; i < 6; i++) R('rgba(60,62,60,.6)', i * 100, 14, 4, 242); R('#fbfbf0', 0, 0, 512, 9); });
    cell(3, () => { wall('#d8d1c4', '#9a9284'); for (let i = 0; i < 4; i++) { const x = 24 + i * 122; R('#efe9dd', x, 40, 98, 150); for (let r = 0; r < 3; r++) { goods(x + 6, 48 + r * 46, 88, 34, .25, .8); R('#a48d6c', x, 82 + r * 46, 98, 5); } } R('#6d5c48', 0, 214, 512, 42); R('#f7f2e4', 0, 0, 512, 7); for (let i = 0; i < 4; i++) glow(74 + i * 122, 22, 70, 'rgba(255,240,205,.5)'); });
    cell(4, () => { wall('#eceae4', '#c9c6be'); const C = ['#28475e', '#b4532f', '#d8b04a', '#5c7a5a', '#8b2f3a', '#e4dccb', '#20242a']; for (let i = 0; i < 3; i++) { const x = 40 + i * 160, w = 96 + (i % 2) * 22; R('#26221e', x - 4, 56, w + 8, 112); R('#f4f1e9', x, 60, w, 104); for (let k = 0; k < 8; k++) { g.globalAlpha = .82; R(C[rnd() * 7 | 0], x + rnd() * w * .7, 60 + rnd() * 74, 8 + rnd() * w * .3, 6 + rnd() * 30); } g.globalAlpha = 1; } glow(90, 30, 110, 'rgba(255,255,240,.4)'); glow(250, 30, 110, 'rgba(255,255,240,.4)'); glow(410, 30, 110, 'rgba(255,255,240,.4)'); R('#a39c90', 0, 232, 512, 24); });
    cell(5, () => { wall('#7f888c', '#4b5256'); R('#aab6bb', 20, 40, 472, 130); R('rgba(255,255,255,.25)', 60, 40, 60, 130); R('rgba(255,255,255,.18)', 300, 40, 100, 130); for (const [x, bar] of [[44, 104], [150, 132], [286, 98], [420, 0]]) { // racks; a bar with its plates is seen from the side, so they are narrow
      for (const u of [0, 58]) { R('#1b1e21', x + u, 66, 3, 154); R('rgba(255,255,255,.10)', x + u, 66, 1, 154); } R('#1b1e21', x, 66, 61, 3); if (!bar) continue;
      R('#aeb3b5', x - 14, bar, 89, 1.6); for (const [u, h, c] of [[-9, 34, '#1a1c1f'], [-6, 34, '#24272a'], [-3, 22, '#5a2a28'], [62, 34, '#24272a'], [65, 34, '#1a1c1f'], [68, 14, '#1a1c1f']]) R(c, x + u, bar + .8 - h / 2, 2.4, h);
    } R('#23262a', 8, 206, 300, 3); for (let x = 12; x < 300; x += 15) { R('#141618', x, 199, 4, 8); R('#6d7275', x + 4, 202, 3, 2); R('#141618', x + 7, 199, 4, 8); } R('#f4f8f8', 0, 6, 512, 5); });
    cell(6, () => { wall('#b9b5aa', '#7f7b72'); for (let x = 150; x < 362; x += 9) { R('#8d6b48', x, 24, 6.4, 150); R('#5e452d', x + 6.4, 24, 2.6, 150); } R('#e9e6de', 170, 168, 172, 46); R('#cfcac0', 170, 164, 172, 6); R('#33393d', 214, 146, 40, 20); R('#5b6c4d', 60, 130, 44, 60); R('#d8d4ca', 68, 190, 28, 30); R('#41484c', 400, 176, 70, 34); R('#565f63', 400, 150, 70, 28); R('#f6f3ea', 0, 0, 512, 8); });
    cell(7, () => { wall('#94694a', '#4a3124'); R('#3a241a', 0, 118, 512, 6); R('#6e2f28', 0, 150, 512, 58); for (let x = 0; x < 512; x += 40) R('rgba(0,0,0,.25)', x, 150, 2, 58); R('#2a1a13', 0, 208, 512, 48); for (let i = 0; i < 4; i++) { const x = 40 + i * 122; R('#1f1a16', x, 40, 66, 56); R(['#a9b4a3', '#c9a36b', '#7f97a3', '#c9c1ae'][i], x + 5, 45, 56, 46); R('#ece6da', x - 6, 172, 60, 5); R('#241812', x + 21, 177, 5, 60); glow(x + 92, 46, 60, 'rgba(255,206,140,.7)'); } });
    // small cells, third row
    const small = (x, w, h, f) => { g.save(); g.beginPath(); g.rect(x, 512, w, h); g.clip(); g.translate(x, 512); f(w, h); g.restore(); return uvOf(x, 512, w, h); }, small2 = (x, y, w, h, f) => { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); f(w, h); g.restore(); return uvOf(x, y, w, h); };
    const P = {};
    P.paper = small(0, 256, 256, (w, h) => { R('#b89f77', 0, 0, w, h); for (let x = 0; x < w; x += 64) { R('rgba(70,50,25,.28)', x, 0, 2, h); R('rgba(255,240,210,.18)', x + 3, 0, 8, h); } for (let i = 0; i < 26; i++) { g.strokeStyle = `rgba(${rnd() < .5 ? '80,58,30' : '240,222,190'},.20)`; g.beginPath(); const x = rnd() * w, y = rnd() * h; g.moveTo(x, y); g.lineTo(x + (rnd() - .5) * 60, y + (rnd() - .5) * 70); g.stroke(); } for (const x of [30, 160]) R('rgba(225,220,205,.8)', x, 10, 22, 7), R('rgba(225,220,205,.8)', x + 40, h - 18, 22, 7); });
    P.white = small(256, 256, 256, (w, h) => { R('#d9d7cf', 0, 0, w, h); for (let x = 0; x < w; x += 85) { R('rgba(60,60,55,.22)', x, 0, 2, h); } for (let i = 0; i < 22; i++) { g.strokeStyle = 'rgba(110,108,100,.2)'; g.beginPath(); const x = rnd() * w, y = rnd() * h; g.moveTo(x, y); g.lineTo(x + (rnd() - .5) * 70, y + (rnd() - .5) * 60); g.stroke(); } });
    P.roll = small(512, 256, 256, (w, h) => { for (let y = 0; y < h; y += 10) { const z = g.createLinearGradient(0, y, 0, y + 10); z.addColorStop(0, '#c0c4c5'); z.addColorStop(.55, '#93989a'); z.addColorStop(1, '#5d6264'); g.fillStyle = z; g.fillRect(0, y, w, 10); } for (let i = 0; i < 30; i++) R('rgba(70,58,44,.10)', rnd() * w, rnd() * h, 6 + rnd() * 30, 2 + rnd() * 40); R('#4b5052', 0, h - 9, w, 9); });
    const lines = (x, y, w, n, c, s) => { for (let i = 0; i < n; i++) { R(c, x, y + i * s, w * (.45 + rnd() * .3), 2); R(c, x + w - 10, y + i * s, 10, 2); } };
    P.menu = small(768, 128, 180, (w, h) => { R('#2a2521', 0, 0, w, h); R('#f3eee1', 7, 7, w - 14, h - 14); g.fillStyle = '#5a2d22'; Type.line(g, 'ca', 10, 'MENU', w / 2, 30, { tr: .14 }); lines(18, 44, w - 36, 13, 'rgba(60,50,40,.7)', 9); });
    P.chalk = small(896, 128, 180, (w, h) => { R('#6d5034', 0, 0, w, h); R('#24292a', 8, 8, w - 16, h - 16); g.fillStyle = '#f0ede2'; Type.line(g, 'cb', 21, 'TODAY', w / 2, 42, { tr: .03 }); lines(22, 58, w - 44, 8, 'rgba(238,235,224,.75)', 13); });
    P.lease = small(1024, 192, 128, (w, h) => { R('#f6f5f0', 0, 0, w, h); R('#a32a22', 0, 0, w, 30); g.fillStyle = '#f8f4ea'; Type.line(g, 'an', 14, 'RETAIL SPACE', w / 2, 22, { tr: .06, w: w - 24 }); g.fillStyle = '#23272a'; Type.line(g, 'ab', 24, 'FOR LEASE', w / 2, 72, { w: w - 22 }); lines(40, 92, 112, 2, 'rgba(40,40,40,.6)', 12); });
    // glass tubes: halo, coloured glass, hot core
    const tube = (t, x, y, c, f, col, hot, w, tr) => { g.save(); for (const [b, a] of [[c * .9, .8], [c * .35, .9]]) { g.shadowColor = col; g.shadowBlur = b; g.globalAlpha = a; g.fillStyle = col; Type.line(g, f, c, t, x, y, { w, tr }); } g.shadowBlur = 0; g.globalAlpha = 1; g.fillStyle = hot; Type.line(g, f, c, t, x, y, { w, tr }); g.strokeStyle = col; g.lineWidth = c * .05; Type.line(g, f, c, t, x, y, { w, tr, how: 'stroke' }); g.restore(); };
    P.open = small(1216, 192, 96, (w, h) => { R('#0f0f11', 0, 0, w, h); g.strokeStyle = '#3f8cff'; g.lineWidth = 5; g.shadowColor = '#3f8cff'; g.shadowBlur = 12; g.beginPath(); g.roundRect ? g.roundRect(11, 11, w - 22, h - 22, 20) : g.rect(11, 11, w - 22, h - 22); g.stroke(); g.strokeStyle = '#d5e6ff'; g.lineWidth = 1.6; g.shadowBlur = 0; g.stroke(); tube('OPEN', w / 2, 65, 34, 'tn', '#ff4a3a', '#ffd8cf', w - 50, .04); });
    const neon = (i, t, c, hot, it) => { const X = 1830, Y = i * 62; g.save(); g.beginPath(); g.rect(X, 512 + Y, 216, 60); g.clip(); g.translate(X, 512 + Y); R('#101113', 0, 0, 216, 60); tube(t, 108, it ? 40 : 42, it ? 27 : 24, it ? 'ye' : 'tn', c, hot, 186, it ? 0 : .05); g.restore(); return uvOf(X, 512 + Y, 216, 60); };
    P.neon = { bar: neon(0, 'Cocktails', '#ff3f7a', '#ffd3e0', 1), cafe: neon(1, 'espresso', '#ffa21f', '#ffeec9', 1), market: neon(2, 'COLD BEER', '#2fa8ff', '#d6f0ff'), restaurant: neon(3, 'eat here', '#ff6a3a', '#ffe0cf', 1) }; P.neon.club = P.neon.bar;
    P.tile = small(1408, 128, 128, (w, h) => { R('#d8d6ce', 0, 0, w, h); for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const v = 205 + rnd() * 40 | 0; R(`rgb(${v},${v},${v - 4})`, x * 16 + 1, y * 16 + 1, 14, 14); } });
    P.digits = {}; [...'0123456789ABC'].forEach((t, i) => { P.digits[t] = small(1540 + i * 22, 22, 34, (w, h) => { R('#eceae2', 0, 0, w, h); }); m2.fillStyle = '#fff'; Type.line(m2, 'hg', 24, t, 1551 + i * 22, 512 + 29); }); // white film digits, cut out
    // timber battens for sign boards, tinted by the vertex colour
    P.wood = small2(1024, 642, 384, 124, (w, h) => { for (let i = 0; i < 6; i++) { const y = i * h / 6, v = 200 + rnd() * 50; const z = g.createLinearGradient(0, y, 0, y + h / 6); z.addColorStop(0, `rgb(${v},${v},${v})`); z.addColorStop(.86, `rgb(${v - 22},${v - 22},${v - 22})`); z.addColorStop(.9, 'rgb(30,30,30)'); z.addColorStop(1, 'rgb(40,40,40)'); g.fillStyle = z; g.fillRect(0, y, w, h / 6); for (let k = 0; k < 26; k++) R(`rgba(${rnd() < .6 ? '40,26,14' : '255,240,215'},${rnd() * .13})`, rnd() * w - 60, y + rnd() * h / 6 * .8, 60 + rnd() * 240, .6 + rnd() * 1.4); } });
    R('#ffffff', 1560, 620, 40, 40); P.dot = [1580 / S, 1 - 640 / S, 1580 / S, 1 - 640 / S];
    P.room = i => uvOf((i % 4) * 512, (i >> 2) * 256, 512, 256);
    return P;
  }
  // a free place of w x h pixels on a shelf. Shelves come in a few heights, so that they fill up; near the end anything tall enough will do. null when the sheet is full
  const slot = (w, h) => { w = Math.ceil(w); h = Math.ceil(h); const T = [22, 26, 31, 37, 44, 53, 64, 77, 92, 110].find(t => t >= h) || Math.ceil(h / 16) * 16; let b = rows.find(r => r.h === T && r.x + w <= S); if (!b && rowY + T <= S) { rows.push(b = { x: 0, y: rowY, h: T }); rowY += T; } if (!b) for (const r of rows) if (r.x + w <= S && r.h >= h && (!b || r.h < b.h)) b = r; if (!b) return null; b.x += w; used += w * h; return [b.x - w, b.y, w, h]; };
  // The sign of one shop: {uv, w, h: size in metres, k: metres to a pixel, up: middle of the capitals above the middle of the cell}. H0: height of the board where the board itself is painted (board, box, gold, plates)
  function art(st, maxW, maxH, H0) { return cells[st.words.join('|') + st.f + st.make + st.bg] || art1(st, maxW, maxH, H0, 1) || art1(st, maxW, maxH, H0, .72) || art1(st, maxW, maxH, H0, .5); } // smaller if the sheet is nearly full
  function art1(st, maxW, maxH, H0, fine) {
    const key = st.words.join('|') + st.f + st.make + st.bg; const whole = /board|box|gold|brass|steel/.test(st.make), plate = /brass|steel/.test(st.make); let C = (plate ? 15 : 26) * fine, q = Type.set(g, st, C); const W0 = (plate ? 170 : 290) * fine; if (q.w > W0) { C = Math.max((plate ? 11 : 14) * fine, C * W0 / q.w); q = Type.set(g, st, C); }
    const px = whole ? C * (plate ? .9 : .8) : C * (st.make === 'neon' ? .5 : .22), py = whole ? 0 : px; let cm = st.capM; const hm = () => q.h * cm / C + (whole ? cm * (plate ? 1.3 : .5) : 0); if (hm() > maxH) cm *= maxH / hm(); if ((q.w + 2 * px) * cm / C > maxW) cm *= maxW / ((q.w + 2 * px) * cm / C);
    const k = cm / C, w = q.w + px * 2, h = whole ? Math.max(q.h * 1.12, (H0 || hm()) / k) : q.h + py * 2, s0 = slot(w + 4, h + 4); if (!s0) return null; const c = [s0[0] + 2, s0[1] + 2, Math.ceil(w), Math.ceil(h)], sy = c[1] + (h - q.h) / 2; Type.paint(g, m2, st, q, ...s0, c[0] + px, sy); // two pixels of board all round, so that nothing of the neighbour shows at the edge
    return cells[key] = { uv: uvOf(...c), w: (c[2] - 2) * k, h: (c[3] - 2) * k, k, cm, whole, words: [uvOf(c[0] + px - 3, sy - 2, q.w + 6, q.h + 4), (q.w + 4) * k, (q.h + 2) * k] };
  }
  // simple pictures for round hanging signs, drawn in a square of size 2 around the origin
  const ICON = {
    cafe: q => { q.beginPath(); q.moveTo(-.55, -.25); q.lineTo(.4, -.25); q.lineTo(.3, .4); q.quadraticCurveTo(.25, .55, .1, .55); q.lineTo(-.25, .55); q.quadraticCurveTo(-.4, .55, -.45, .4); q.closePath(); q.fill(); q.beginPath(); q.arc(.45, .02, .2, -1.3, 1.6); q.stroke(); for (const x of [-.3, -.05, .2]) { q.beginPath(); q.moveTo(x, -.42); q.quadraticCurveTo(x - .12, -.56, x, -.68); q.quadraticCurveTo(x + .1, -.78, x, -.9); q.stroke(); } },
    restaurant: q => { q.beginPath(); q.moveTo(-.28, -.1); q.lineTo(-.28, .8); q.stroke(); for (const x of [-.44, -.28, -.12]) { q.beginPath(); q.moveTo(x, -.8); q.lineTo(x, -.35); q.stroke(); } q.beginPath(); q.arc(-.28, -.35, .16, 0, Math.PI); q.stroke(); q.beginPath(); q.moveTo(.3, .8); q.lineTo(.3, -.8); q.quadraticCurveTo(.62, -.45, .5, .1); q.lineTo(.3, .1); q.fill(); q.stroke(); },
    bar: q => { q.beginPath(); q.moveTo(-.6, -.65); q.lineTo(.6, -.65); q.lineTo(0, .05); q.closePath(); q.stroke(); q.beginPath(); q.moveTo(0, .05); q.lineTo(0, .7); q.moveTo(-.35, .7); q.lineTo(.35, .7); q.stroke(); q.beginPath(); q.arc(.18, -.42, .13, 0, 7); q.fill(); },
    salon: q => { for (const s of [-1, 1]) { q.beginPath(); q.arc(s * .34, .5, .22, 0, 7); q.stroke(); q.beginPath(); q.moveTo(s * .22, .3); q.lineTo(-s * .38, -.85); q.stroke(); } },
    gym: q => { q.fillRect(-.6, -.07, 1.2, .14); for (const s of [-1, 1]) { q.fillRect(s * .42 - .09, -.42, .18, .84); q.fillRect(s * .66 - .07, -.28, .14, .56); } },
    shop: q => { q.beginPath(); q.moveTo(-.5, -.3); q.lineTo(.5, -.3); q.lineTo(.6, .7); q.lineTo(-.6, .7); q.closePath(); q.stroke(); q.beginPath(); q.arc(0, -.3, .26, Math.PI, 0); q.stroke(); }
  };
  // a hanging sign: [shape, width, height] in metres and its picture. round with a small picture, tall with the name running down, or a board with stacked words
  function plate(st, kind, id) {
    const key = 'P' + st.words[0] + st.bg + st.f; if (key in cells) return cells[key]; const a = st.words[0], D = 100, script = st.f === 'ye', n = Math.floor(id / 23) % 10, shape = ICON[kind] && n < 4 && a.length < 15 ? 'round' : (n < 7 && a.length < 13 && !script && /bar|club|restaurant|gym|garage/.test(kind)) || kind === 'hotel' ? 'tall' : 'rect'; let W, H0; const L = []; g.save();
    if (shape === 'rect') { for (const w of a.replace(/ & /g, ' &\u00a0').split(' ')) { const p = L[L.length - 1]; if (p && (p + ' ' + w).length <= 9) L[L.length - 1] = p + ' ' + w; else L.push(w); } if (L.length > 3) L.splice(2, 9, L.slice(2).join(' ')); W = .86; H0 = [.44, .56, .68][L.length - 1]; } else if (shape === 'round') W = H0 = .74; else { const l = Type.width(g, st.f, .24, a, .05); W = .40; H0 = Math.min(1.9, Math.max(1, l + .3)); }
    const c = slot(W * D, H0 * D); if (!c) { lost++; g.restore(); return cells[key] = null; } const [x, y, w, h] = c, R2 = w / 2; g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = st.bg; g.fillRect(x, y, w, h); m2.fillStyle = '#fff'; g.lineJoin = g.lineCap = 'round'; const line = Type.mix(st.edge, st.bg, .2), up = (t, cy, c0, mw) => { const put = (dx, dy) => Type.line(g, st.f, c0, t, x + w / 2 + dx, cy + dy, { w: mw, tr: Math.min(.06, st.tr), min: .72 }); if (st.make !== 'neon') { g.fillStyle = 'rgba(0,0,0,.24)'; put(.9, 1.8); put(.5, .9); g.fillStyle = st.fg; /* never asked for: the worker's canvas only takes notes */ } put(0, 0); };
    if (shape === 'round') { m2.beginPath(); m2.arc(x + R2, y + R2, R2 - 2, 0, 7); m2.fill(); g.strokeStyle = line; g.lineWidth = 2.2; g.beginPath(); g.arc(x + R2, y + R2, R2 - 7, 0, 7); g.stroke(); g.fillStyle = g.strokeStyle = st.fg; const word = a.length < 9; g.save(); g.translate(x + R2, y + R2 * (word ? .74 : 1)); const z = R2 * (word ? .42 : .6); g.scale(z, z); g.lineWidth = .11; ICON[kind](g); g.restore(); if (word) up(a, y + R2 * 1.52, R2 * .24, w * .66); }
    else { m2.fillRect(x, y, w, h); g.strokeStyle = line; g.lineWidth = 2; g.strokeRect(x + 5, y + 5, w - 10, h - 10); g.fillStyle = st.fg; if (st.make === 'neon') { g.shadowColor = st.fg; g.shadowBlur = 9; g.fillStyle = Type.mix(st.fg, '#ffffff', .45); }
      if (shape === 'tall') { g.translate(x + w / 2, y + h / 2); g.rotate(Math.PI / 2); Type.line(g, st.f, w * .42, a, 0, w * .21, { w: h - 30, tr: .05 }); } else { const s = h / (L.length + .55), c0 = s * (script ? .62 : .56); L.forEach((t, i) => up(t, y + h / 2 + (i - (L.length - 1) / 2) * s + c0 * .5, c0, w - 26)); } }
    g.restore(); return cells[key] = { uv: uvOf(x + 1, y + 1, w - 2, h - 2), w: W, h: H0, shape };
  }
  // text2 shows the sheet lit, text2in unlit. The alpha of the vertex colour says how: 1 solid, 0 cut out along the letters, 1/2 cut out and filled with the vertex colour alone (film, returns, gold)
  // From where a pixel holds more than a point of the sheet the share of it that is painted counts itself (as in Tex.cut): with a sharp limit thin strokes came and went with every step of the eye
  const CUT = `
void getOpacity() {
    float cutA = texture2DBias({STD_OPACITY_TEXTURE_NAME}, {STD_OPACITY_TEXTURE_UV}, {STD_TEXTURE_BIAS}).{STD_OPACITY_TEXTURE_CHANNEL}; vec2 cutAt = {STD_OPACITY_TEXTURE_UV} * vec2(textureSize({STD_OPACITY_TEXTURE_NAME}, 0));
    float edge = clamp((cutA - (vVertexColor.a > 0.25 ? 0.24 : 0.5)) / max(fwidth(cutA), 0.02) + 0.5, 0.0, 1.0), holds = max(length(dFdx(cutAt)), length(dFdy(cutAt)));
    dAlpha = vVertexColor.a > 0.75 ? 1.0 : mix(edge, min(1.0, cutA * 1.15), smoothstep(0.6, 1.5, holds));
}
`;
  // By day a room has far less light than the street: what does not shine by itself (lamps, tubes) goes down to an eighth: 500 lux from the lamps and as much from the window, against 9000 on the street.
  // At night the eye is open and the same lamps fill the room, a little warm beside the blue sky; rooms of closed shops are painted dark and stay so [assumed, by eye]
  const DIM = '    float shine = max(dEmission.r, max(dEmission.g, dEmission.b)); shine = smoothstep(0.70, 1.0, shine); dEmission *= mix(0.125, 1.0, shine);\n    if (lt_night > 0.5) dEmission *= mix(10.0, 2.5, shine) * vec3(1.0, 0.90, 0.74);\n}\n';
  // Print and paint that have hung in the sun and the rain: the colours a little paler, in one place more than in another, and dust that has run down
  const AGED = `
    { vec3 n = normalize(vNormalW); float u = dot(vPositionW.xz, vec2(n.z, -n.x)), sun = max(0.0, dot(n, sky_L)), grey = dot(dAlbedo, vec3(0.30, 0.55, 0.15));
      vec3 w = texture2D(gd_noise, vec2(u * 0.23, vPositionW.y * 0.31)).rgb, d = texture2D(gd_noise, vec2(u * 1.1, vPositionW.y * 0.05 + 0.3)).rgb;
      dAlbedo = mix(dAlbedo, vec3(grey * 0.90 + 0.035), clamp(0.06 + 0.12 * w.r + 0.26 * sun * (0.6 + 0.8 * w.g), 0.0, 0.5));
      dAlbedo *= 0.84 + 0.16 * w.g; dAlbedo = mix(dAlbedo, min(vec3(0.095, 0.088, 0.076), dAlbedo * 1.3 + 0.008), 0.22 * smoothstep(0.50, 0.80, d.b * 0.8 + d.r * 0.2)); }
}
`;
  // for whatever carries lettering out of doors: also the house signs of city.js
  Shops.aged = m => { const c = m.shaderChunks.glsl, s = c.get('diffusePS') || pc.ShaderChunks.get(City.app.graphicsDevice, pc.SHADERLANGUAGE_GLSL).get('diffusePS'); c.set('diffusePS', '\n#ifndef LT_NOISE\n#define LT_NOISE\nuniform sampler2D gd_noise;\n#endif\n' + Light.MAP + '\n' + s.slice(0, s.lastIndexOf('}')) + AGED); m.shaderChunksVersion = '2.24'; m.update(); };
  // Lettering straight on cloth (alpha 0 in the colours of its corners): the pale letters of a cell are kept, the ground they were painted on goes. For house signs, after Tex.slim
  Shops.onCloth = m => { m.opacityMap = m.diffuseMap; m.opacityMapChannel = 'r'; m.alphaTest = .3; m.alphaToCoverage = true; m.shaderChunks.glsl.set('opacityPS', '\nvoid getOpacity() {\n    dAlpha = 1.0;\n    if (vVertexColor.a < 0.5) { float l = texture2DBias({STD_OPACITY_TEXTURE_NAME}, {STD_OPACITY_TEXTURE_UV}, {STD_TEXTURE_BIAS}).r; dAlpha = clamp((l - 0.55) / max(fwidth(l), 0.02) + 0.5, 0.0, 1.0); }\n}\n'); m.update(); };
  // handing over from the other processor, see City.save. The signs come as the strokes they are painted with
  Shops.save = () => ({ sheet, stats: Shops.stats, film: window.Heroes && Heroes.film }); Shops.load = function* (o) { Shops.stats = o.stats; if (window.Heroes) Heroes.film = o.film; const c = Tex.canvas(S), m = Tex.canvas(S / 2); yield* Builder.play(o.sheet[0], c); yield* Builder.play(o.sheet[1], m); yield; sheet = Tex.tex(c, m, { clamp: 1, name: 'signs' }); };
  Shops.materials = function (mats, std) {
    const t = sheet; sheet = null;
    mats.text2 = std(m => { m.diffuseMap = t; m.gloss = .38; });
    const i = mats.text2in = new pc.StandardMaterial(); i.useLighting = false; i.useSkybox = false; i.diffuse = new pc.Color(0, 0, 0); i.emissive = new pc.Color(1, 1, 1); i.emissiveMap = t; i.emissiveVertexColor = true; i.vertexColorGamma = true; i.update(); Tex.slim(t, [mats.text2, i], 'cut');
    { const at = (n, q) => City.app.graphicsDevice.scope.resolve(n).setValue(q), hue = mats.text2.getParameter('yc_hue'); at('lt_shelf', mats.text2.diffuseMap); at('lt_shelfH', hue && hue.data); } // the painted rooms also hang at the back of what light.js shows behind the glass of the hand-made houses
   
    for (const [m, chunk, out] of [[mats.text2, 'diffusePS', 'dAlbedo'], [i, 'emissivePS', 'dEmission']]) { const c = m.shaderChunks.glsl, s = c.get(chunk), o = s.replace(/(\w+) \*= (saturate\(vVertexColor\.[^;]+);/, '$1 = vVertexColor.a > 0.25 && vVertexColor.a < 0.75 ? $2 : $1 * $2;'); if (o === s) console.error('signs: engine chunk has changed', chunk); c.set(chunk, out === 'dEmission' ? Light.MAP + Light.DECL + '\n' + o.slice(0, o.lastIndexOf('}')) + DIM : o); c.set('opacityPS', CUT); m.alphaTest = .3; m.alphaToCoverage = true; m.update(); } Shops.aged(mats.text2);
    mats.text2glass = std(m => { m.diffuse = new pc.Color(.05, .06, .065); m.diffuseVertexColor = false; m.metalness = 0; m.gloss = .93; m.useMetalnessSpecularColor = false; m.specularityFactor = 1; m.refractionIndex = 1 / 3.4; m.opacity = .30; m.blendType = pc.BLEND_NORMAL; m.opacityFadesSpecular = false; m.depthWrite = false; });
  };

  // ---------- cutting openings: every flat upright wall panel, found by the line it stands on
  function* wallIndex(d, buf) {
    const seen = new Set(), idx = new Map(), key = (nx, nz, o) => Math.round(Math.atan2(nx, nz) * 60) + '|' + Math.round(o * 4);
    const add = (B, k, m) => {
      const p = B.p.a, a = k * 3, y0 = p[a + 1], y1 = p[a + 10]; if (Math.abs(p[a + 4] - y0) > .01 || Math.abs(p[a + 7] - y1) > .01 || y1 - y0 < .6) return; if (Math.abs(p[a] - p[a + 9]) + Math.abs(p[a + 2] - p[a + 11]) > .01) return;
      const dx = p[a + 3] - p[a], dz = p[a + 5] - p[a + 2], L = Math.hypot(dx, dz); if (L < .25 || Math.abs(B.n.a[a + 1]) > .01) return; const nx = B.n.a[a], nz = B.n.a[a + 2], o = p[a] * nx + p[a + 2] * nz, q = { B, k, m, L, y0, y1, x: p[a], z: p[a + 2], tx: dx / L, tz: dz / L, nx, nz, o }, K = key(nx, nz, o); idx.has(K) ? idx.get(K).push(q) : idx.set(K, [q]);
    };
    for (const s of d.shops) for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const m of [...City.used, 'ground', 'groundb']) { const B = buf(m, s[0] / 100 + i * 130, s[1] / 100 + j * 130); if (seen.has(B)) continue; seen.add(B); yield; const I = B.i.a, n = B.i.length; for (let t = 0; t + 5 < n; t += 6) { const k = I[t]; if (I[t + 1] === k + 1 && I[t + 2] === k + 2 && I[t + 3] === k && I[t + 4] === k + 2 && I[t + 5] === k + 3) add(B, k, m); } }
    const find = (x, z, nx, nz, hw) => { const o = x * nx + z * nz, out = []; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const l = idx.get((Math.round(Math.atan2(nx, nz) * 60) + a) + '|' + (Math.round(o * 4) + b)); if (l) for (const q of l) if (Math.abs(q.o - (q.x + 0) * nx - q.z * nz) < .2 && Math.abs((q.x - x) * nx + (q.z - z) * nz) < .06 && q.nx * nx + q.nz * nz > .999) { const c = (x - q.x) * q.tx + (z - q.z) * q.tz; if (c + hw > .02 && c - hw < q.L - .02) out.push(q); } } return out; };
    const cut = (x, z, nx, nz, hw, ya, yb) => {
      let done = 0;
      for (const q of find(x, z, nx, nz, hw)) {
        if (q.dead || q.y1 <= ya + .01 || q.y0 >= yb - .01) continue; const c = (x - q.x) * q.tx + (z - q.z) * q.tz, s0 = Math.max(0, (c - hw) / q.L), s1 = Math.min(1, (c + hw) / q.L), t0 = Math.max(0, (ya - q.y0) / (q.y1 - q.y0)), t1 = Math.min(1, (yb - q.y0) / (q.y1 - q.y0)); if (s1 - s0 < 1e-3 || t1 - t0 < 1e-3) continue; done += (s1 - s0) * q.L;
        const B = q.B, V = [0, 1, 2, 3].map(i => { const k = q.k + i; return { p: B.p.slice(k * 3, k * 3 + 3), t: B.t.slice(k * 2, k * 2 + 2), c: B.c.slice(k * 4, k * 4 + 3) }; }), mix = (s, t) => { const L = (f, n) => Array.from({ length: n }, (_, i) => (V[0][f][i] * (1 - s) + V[1][f][i] * s) * (1 - t) + (V[3][f][i] * (1 - s) + V[2][f][i] * s) * t); return [L('p', 3), L('t', 2), L('c', 3)]; }, N = B.n.slice(q.k * 3, q.k * 3 + 3);
        for (let i = 0; i < 4; i++) { B.p.a[(q.k + i) * 3] = V[0].p[0]; B.p.a[(q.k + i) * 3 + 1] = V[0].p[1]; B.p.a[(q.k + i) * 3 + 2] = V[0].p[2]; } q.dead = 1; // collapse the old panel
        for (const [a, b, e, f] of [[0, s0, 0, 1], [s1, 1, 0, 1], [s0, s1, t1, 1], [s0, s1, 0, t0]]) { if (b - a < 1e-3 || f - e < 1e-3) continue; const r = [[a, e], [b, e], [b, f], [a, f]].map(m => mix(...m)), k = B.p.length / 3; for (const [p, t, col] of r) B.v(...p, ...N, ...t, col); B.i.push(k, k + 1, k + 2, k, k + 2, k + 3); add(B, k, q.m); }
      }
      return done;
    };
    // the wall in front of which a misplaced shop belongs: panels turned less than 10 degrees away, up to 3.9 m off, those in one plane counted together
    const nearest = (x, z, nx, nz, hw, y) => {
      const G = new Map(); for (const l of idx.values()) for (const q of l) { if (q.dead || q.y0 > y + 1 || q.y1 < y + 2.6 || q.nx * nx + q.nz * nz < .985) continue; const o = (q.x - x) * q.nx + (q.z - z) * q.nz; if (Math.abs(o) > 3.9) continue; const c = (x - q.x) * q.tx + (z - q.z) * q.tz, w = Math.min(q.L, c + hw) - Math.max(0, c - hw); if (w < .3) continue; const k = Math.round(o * 5), e = G.get(k); if (!e) G.set(k, { q, w, m: w, o }); else { e.w += w; if (w > e.m) { e.m = w; e.q = q; } } }
      let b = null; for (const e of G.values()) if (!b || e.w + e.o * .8 > b.w + b.o * .8) b = e; if (!b || b.w < hw * .3) return null; for (const e of G.values()) if (e.o > b.o && e.o < b.o + .75 && e.w > Math.max(.6, hw * .2)) b = e; return b.q; // the piers in front of recessed windows count as the wall
    };
    return { find, cut, nearest };
  }

  Shops.build = function* (d, kit) {
    const { buf, cyl, shade, H, hex, addPost } = kit, h = City.h, X = !!kit.shopMats;
    cv = Tex.canvas(S); g = cv.getContext('2d', { willReadFrequently: true }); rows = []; rowY = TEXT_TOP; lost = used = 0; cells = {}; seed = 11; g.fillStyle = '#808080'; g.fillRect(0, 0, S, S); mk = Tex.canvas(S / 2); m2 = mk.getContext('2d', { willReadFrequently: true }); m2.scale(.5, .5); const PIC = pictures();
    const t0 = performance.now(); City.shops = []; const FR = Shops.fronts = []; let snapped = 0; const shut = []; const walls = yield* wallIndex(d, buf), rooms = [], TREE = d.trees.map(t => [t[0] / 100, t[1] / 100]), SIGN = (d.signs || []).map(t => [t[0] / 100, t[1] / 100]);
    const nearTree = (x, z, r) => TREE.some(t => Math.abs(t[0] - x) < r && Math.abs(t[1] - z) < r);
    let heroSigns = 0; const SIGNED = /^(Noor$|Thriller|The Grand|Taksim|Quê Việt|Latte Express|Fanta|The UPS|Walgreens|United Barbell|Coffee Wafflee|STIIIZY|US Post|Safeway|Flour & Branch|State Farm|Jack's Market|Garaje|Cafe Buenos Aires|Kinoko|Local Tap|Game Post|3rd & Townsend|Hyatt Place|Kaiyō|The Port of Peri|Candlestick Park|CardVault|Buhler|Epic Church|Brickhouse|Saam$|Fremont Bank|Mestiza|Bar Malone|INSEAD|Hotel Utah|The Utah Inn|Caffe Centro|Copper Chimney|Hakashi|Hotel Madrid|Soma Pizza|South Park Cafe|Marlowe|Olivia Travel|City Dogs|Delancey Street Rest|Blue Bottle|Farmacy|Public Storage|SAJJ|South Park Animal|Underdogs|Neill|Golden Goat|Splunk|GitHub|United SF|Standard Metal|Pacific Auto Works|Pro Speed)/; // names those buildings already show
    const count = () => { let n = 0; for (const b of touched) n += b.i.length; return n / 3; }, touched = new Set(); let base = 0;

    // a sign on a bracket, read from both ways along the pavement; bx draws boxes, O is where the wall face stands
    const hang = (B, P, a, O, u0, st, kind, id, bx) => {
      const c = plate(st, kind, id); if (!c) return; const W2 = [255, 255, 255], CUT = [255, 255, 255, 0], round = c.shape === 'round', tall = c.shape === 'tall', o0 = (tall ? .12 : .16) + O, o1 = o0 + c.w, u1 = u0 + c.h, e = round ? .025 : tall ? .06 : .03, b = B('text2'), iron = H('#191b1d'), f = e + .003, col = round ? CUT : W2;
      b.quad(P(a + f, u0, o1), P(a + f, u0, o0), P(a + f, u1, o0), P(a + f, u1, o1), col, c.uv); b.quad(P(a - f, u0, o0), P(a - f, u0, o1), P(a - f, u1, o1), P(a - f, u1, o0), col, c.uv);
      const rim = shade(H(st.bg), .55); if (round) for (let k = -2; k < 3; k++) { const q = a + k * e / 2.2, r = [...rim, 128]; b.quad(P(q, u0, o1), P(q, u0, o0), P(q, u1, o0), P(q, u1, o1), r, c.uv); b.quad(P(q, u0, o0), P(q, u0, o1), P(q, u1, o1), P(q, u1, o0), r, c.uv); } else bx('plain', a - e, a + e, u0, u1, o0, o1, rim);
      if (tall) for (const u of [u0 + .2, u1 - .2]) bx('plain', a - .018, a + .018, u - .018, u + .018, O - .02, o0, iron); else { bx('plain', a - .013, a + .013, u1 + .07, u1 + .096, O - .02, o1 + .03, iron); bx('plain', a - .035, a + .035, u1 - .02, u1 + .2, O - .01, O + .012, iron); for (const o of round ? [(o0 + o1) / 2] : [o0 + .09, o1 - .09]) bx('plain', a - .006, a + .006, u1 - .01, u1 + .08, o - .006, o + .006, iron); }
      return c;
    }, SUN = window.Sky && Sky.sunDir || [-.92, .35, .17];

    // Shops.fronts: what posters.js needs to dress the glass. word: [a0, a1, u0, u1] is taken by the shop's own lettering on the glass
    yield; for (const [X0, Z0, yaw, W, name0, type, num, sc, aw, status, terrace, fgc] of d.shops) { const name = Type.full(name0);
      yield;
      let x = X0 / 100, z = Z0 / 100, nx = Math.sin(yaw), nz = Math.cos(yaw), tx = nz, tz = -nx; const red = name0 === "Red's Java House"; if (red) { x -= tx * .56; z -= tz * .56; } /* its end wall is 6 m long: the front stuck out beyond the corner, one post of it alone in the open */ const w = red ? 5.8 : W / 100, hw = w / 2, id = hash(name0 + X0 + type), pick = n => Math.floor(id / 7) % n, chance = (k, p) => (Math.floor(id / k) % 100) < p * 100;
      const hero = Object.keys(window.Heroes ? Heroes.list : {}).some(k => { const q = (Buildings.byId || {})[k]; return q && x > q.x0 - 1 && x < q.x1 + 1 && z > q.z0 - 1 && z < q.z1 + 1; });
      const kind = type === 'garage' && !hero && Buildings.pumps(X0, Z0) ? 'market' : type; // where one pays for petrol: a small shop, no door for cars
      if (!hero) { // the list is measured on the map outline; where the drawn wall stands in front, behind or at a small angle, the shop moves onto it
        const y0 = h(x + nx * .5, z + nz * .5) + .15, on = walls.find(x, z, nx, nz, hw).some(q => q.y0 < y0 + 1 && q.y1 > y0 + 2.6), q = walls.nearest(x, z, nx, nz, hw, y0);
        if (q && !(on && Math.abs((q.x - x) * q.nx + (q.z - z) * q.nz - .4) > .36)) { const o = (q.x - x) * q.nx + (q.z - z) * q.nz; x += q.nx * o; z += q.nz * o; nx = q.nx; nz = q.nz; tx = nz; tz = -nx; snapped++; }
      }
      const B = m => { const b = buf(m, x, z); if (!touched.has(b)) { touched.add(b); base += b.i.length / 3; } return b; };
      const look = (LOOK[kind] || LOOK.other), K = look[pick(look.length)], room = ROOM[kind] || ROOM.other;
      const st = Type.style(name, kind, id, sc, fgc), { bg, fg } = st, frame = sc >= 0 && st.dark ? shade(H(bg), .8) : st.dark ? H(['#1b1d1f', '#2a2c2e', Type.mix(bg, '#16181a', .45)][Math.floor(id / 71) % 3]) : H(['#23262a', '#b9bcbb', '#ece9e1', '#3a332c'][Math.floor(id / 71) % 4]), bulk = st.dark ? shade(frame, 1.25) : H(K[3]), awnC = st.dark && sc < 0 && !/neon|gold/.test(st.make) ? bg : K[4];
      // size of the opening
      const small = kind === 'office', portal = kind === 'garage', dw = small ? Math.min(1.5, w - .7) : kind === 'hotel' || kind === 'market' || kind === 'bank' || kind === 'gym' ? 1.9 : w < 3.4 ? 1.1 : chance(3, .5) ? 1.75 : 1.15;
      const side = small || w < 4.4 || kind === 'hotel' ? 0 : [0, -1, 1, 0][pick(4)], da = side * (hw - .34 - dw / 2 - (w > 7 ? 1.6 : .05));
      const at = (a, o) => [x + tx * a + nx * o, z + tz * a + nz * o], gr = (a, o = .5) => h(...at(a, o)) + .15, y = gr(da), low = Math.min(gr(-hw), gr(hw), y) - y - .12;
      const P = (a, u, o) => [x + tx * a + nx * o, y + u, z + tz * a + nz * o];
      if (hero) { // the building draws its own front; add a hanging sign, or a small plate for an office, where that front shows no name
        const p = at(da, 0); City.shops.push({ x: p[0], z: p[1], nx, nz, name, kind, num, status, y, w }); if (X && st.small && /^Golden Goat/.test(name)) { const c = art(st, 9, 9); Heroes.film = c && c.words; } // goat() in heroes_third.js runs later and puts this on the glass
        if (!X || !name || kind === 'vacant' || SIGNED.test(name)) continue; const W2 = [255, 255, 255], a = small ? 0 : hw - .35, side_ = (m, a0, a1, u0, u1, o0, o1, c) => { const b = B(m); b.quad(P(a0, u0, o1), P(a1, u0, o1), P(a1, u1, o1), P(a0, u1, o1), c, PIC.dot); b.quad(P(a1, u0, o1), P(a1, u0, o0), P(a1, u1, o0), P(a1, u1, o1), c, PIC.dot); b.quad(P(a0, u0, o0), P(a0, u0, o1), P(a0, u1, o1), P(a0, u1, o0), c, PIC.dot); b.quad(P(a0, u1, o1), P(a1, u1, o1), P(a1, u1, o0), P(a0, u1, o0), c, PIC.dot); b.quad(P(a0, u0, o0), P(a1, u0, o0), P(a1, u0, o1), P(a0, u0, o1), c, PIC.dot); };
        if (small) { const c = art(st, 1.1, .34); if (c) Buildings.late([[x, z]], there => { const q = Buildings.ahead(there, x, z, nx, nz, -c.w / 2, c.w / 2, y + 1.5, y + 1.508 + c.h, 0, .4), o = .034 + (q ? Math.max(0, q[0] - .015) : 0); /* a pier may stand before the wall there */ side_('plain', -c.w / 2 - .004, c.w / 2 + .004, 1.5, 1.508 + c.h, -.25, o - .004, shade(H(bg), .7)); B('text2').quad(P(-c.w / 2, 1.504, o), P(c.w / 2, 1.504, o), P(c.w / 2, 1.504 + c.h, o), P(-c.w / 2, 1.504 + c.h, o), W2, c.uv); }); continue; }
        if (!st.small) { const c = plate(st, kind, id); if (c) Buildings.late([at(a, 0), at(-a, 0), at(0, 0)], (...there) => { const spots = [2.75, 3.3, 3.6, 3.85, 4.1, 4.4].flatMap(u => [[a, u, 0], [-a, u, 1]]).concat([3.3, 3.6, 3.85, 4.1, 4.4].map(u => [0, u, 2])), spot = spots.find(([a, u, n]) => Buildings.free(there[n], x, z, nx, nz, a - .1, a + .1, y + u - .02, y + u + c.h + .1, .21, .2 + c.w)) || spots[0]; /* an awning may hang there: the other end of the front, or higher, or in the middle */ hang(B, P, spot[0], 0, spot[1], st, kind, id, side_); }); heroSigns++; } continue; } // small: the name is on the glass, that is all
      const panel = walls.find(x, z, nx, nz, hw).filter(q => q.y0 < y + 1 && q.y1 > y + 2.6), top = panel.length ? Math.min(...panel.map(q => q.y1)) - y : 0;
      let Hs = top ? (top < 4.8 ? Math.min(top - .14, 3.95) : 3.75) : 3.45; if (Hs < 2.95) Hs = 3.3; const fh = small ? .34 : Math.min(.8, Math.max(.56, Hs - 2.6)), head = Hs - fh;
      // a front that could not be cut in stands before the wall; it has to clear whatever part of the wall comes forward
      const ahead = () => { let f = 0; for (let k = 0; k <= 9; k++) if (walls.find(x + nx * k * .1, z + nz * k * .1, nx, nz, hw).some(q => !q.dead && q.y0 < y + 3 && q.y1 > y + .8)) f = k * .1; return f; };
      // how deep the room can go before it meets an outside wall or another room
      let D = 3.3; for (const a of [-hw + .3, 0, hw - .3]) for (const o of [.8, 1.6, 2.4, 3.3, 3.8]) { if (o > D + .4) break; const p = at(a, -.3), q = at(a, -o); City.near(p[0], p[1], s => { const r = [q[0] - p[0], q[1] - p[1]], e = [s[2] - s[0], s[3] - s[1]], k = r[0] * e[1] - r[1] * e[0]; if (Math.abs(k) < 1e-6) return; const u = ((s[0] - p[0]) * e[1] - (s[1] - p[1]) * e[0]) / k, v = ((s[0] - p[0]) * r[1] - (s[1] - p[1]) * r[0]) / k; if (u > 0 && u < 1 && v > 0 && v < 1) D = Math.min(D, .3 + u * (o - .3) - .25); }); }
      for (const r of rooms) while (D > .5 && [-hw + .1, -hw / 2, 0, hw / 2, hw - .1].some(a => [.5, D * .5, D].some(o => { const p = at(a, -o), dx = p[0] - r.x, dz = p[1] - r.z, u = dx * r.tx + dz * r.tz, v = -(dx * r.nx + dz * r.nz); return Math.abs(u) < r.hw && v > 0 && v < r.D; }))) D -= .4;
      const open = panel.length && D > .55 && [0, .1, -.1, .2, -.2, .3, -.3, .4, -.4, .5, -.5, .6, -.6, -.7, -.8, -.9, -1, -1.1, -1.2].reduce((a, k) => a + walls.cut(x + nx * k, z + nz * k, nx, nz, hw - .03, y + low - 1, y + Hs - .03), 0) > w * .72, fwd = open ? 0 : ahead(), O = open ? 0 : .42 + fwd; if (!open) D = .34; const R = open ? Math.min(small ? .5 : 1.05, D - .15) : .22; rooms.push({ x, z, nx, nz, tx, tz, hw, D });
      // the corner colour of a wall is only a factor for the picture on it: near white on brick. What stands beside it in plain paint takes the two multiplied, as walls.js does
      const wallC = panel.length ? (q => { const p = q.m.startsWith('f_') ? q.m.split('_')[1] : q.m === 'groundb' ? 'brick' : 'flat', r = Tex.ref && Tex.ref(p), c = [0, 1, 2].map(i => Math.min(255, q.B.c.a[q.k * 4 + i] * (Array.isArray(r) ? r[i] : 1))), l = c[0] * .3 + c[1] * .59 + c[2] * .11; return p === 'brick' ? c.map(v => (v * .7 + l * .3) * .93) /* with their joints and burnt ones bricks are greyer than a clean one */ : c; })(panel[0]) : shade(H('#b5afa4'), 1);

      // ---------- drawing helpers in shop space: a along the wall, u up, o out of the wall
      const quad = (m, a, b, c, e, col, uv, col2) => B(m).quad(a, b, c, e, col, uv || PIC.dot, col2 || col);
      const box = (m, a0, a1, u0, u1, o0, o1, col, faces = 'flrtb', uv) => {
        o0 += O; o1 += O; if (faces.includes('f')) quad(m, P(a0, u0, o1), P(a1, u0, o1), P(a1, u1, o1), P(a0, u1, o1), col, uv);
        if (faces.includes('r')) quad(m, P(a1, u0, o1), P(a1, u0, o0), P(a1, u1, o0), P(a1, u1, o1), col); if (faces.includes('l')) quad(m, P(a0, u0, o0), P(a0, u0, o1), P(a0, u1, o1), P(a0, u1, o0), col);
        if (faces.includes('t')) quad(m, P(a0, u1, o1), P(a1, u1, o1), P(a1, u1, o0), P(a0, u1, o0), col); if (faces.includes('b')) quad(m, P(a0, u0, o0), P(a1, u0, o0), P(a1, u0, o1), P(a0, u0, o1), shade(col, .8));
        if (faces.includes('k')) quad(m, P(a1, u0, o0), P(a0, u0, o0), P(a0, u1, o0), P(a1, u1, o0), col);
      };
      const IN = X ? 'text2in' : 'plain', TX = X ? 'text2' : null, WHITE = [255, 255, 255];
      const pic = (m, a0, a1, u0, u1, o, uv, col = WHITE) => quad(m, P(a0, u0, o + O), P(a1, u0, o + O), P(a1, u1, o + O), P(a0, u1, o + O), col, uv);
      // A name facing the street, its middle at a, u. Raised letters are the same picture cut out in several layers: the returns, then the face; the shadow lies where the sun throws it. Returns [width, height, art]
      const sn = nx * SUN[0] + nz * SUN[2], sa = (tx * SUN[0] + tz * SUN[2]) / Math.max(sn, .2), su = SUN[1] / Math.max(sn, .2);
      const sign = (a, u, o, maxW, maxH, H0) => {
        if (!name || !X) return; const c = art(st, maxW, maxH, H0); if (!c) { lost++; return; } const w2 = c.w / 2, h2 = c.h / 2, put = (m, da, du, oo, col, col2) => quad(m, P(a - w2 + da, u - h2 + du, oo + O), P(a + w2 + da, u - h2 + du, oo + O), P(a + w2 + da, u + h2 + du, oo + O), P(a - w2 + da, u + h2 + du, oo + O), col, c.uv, col2);
        put('text2', 0, 0, o, WHITE); if (st.make === 'neon') { put(IN, 0, 0, o + .035, [255, 255, 255, 0]); return c; } if (!/channel|flat/.test(st.make)) return c;
        const deep = (st.make === 'channel' ? .28 : .11) * c.cm + .01, n = st.make === 'channel' ? 6 : 3, r = H(st.edge); if (sn > .12) { const l = c.cm * .4, q = Math.min(1, l / (deep * Math.hypot(sa, su))); put('text2', -sa * deep * q, -su * deep * q, o + .004, [...shade(H(bg), .52), 128]); }
        for (let i = 0; i < n; i++) put('text2', 0, 0, o + .006 + (deep - .006) * i / n, [...shade(r, .62 + .3 * i / n), 128]); put('text2', 0, 0, o + deep, [255, 255, 255, 0]); return c;
      };
      // the name in film or gold leaf: cut out along the letters and filled with one colour
      const film = (a, u, o, cm, maxW, c1, c2 = c1, back) => { if (!name || !X || kind === 'vacant') return; const c = art(st, 9, 9); if (!c) return; let k = cm / c.cm; const [uv, w, t] = c.words; if (w * k > maxW) k = maxW / w; const w2 = w * k / 2, h2 = t * k / 2; for (const [q, da, oo] of back ? [[1, .006 * cm / .1, -.002], [0, 0, 0]] : [[0, 0, 0]]) quad(TX, P(a - w2 + da, u - h2 - da, o + oo + O), P(a + w2 + da, u - h2 - da, o + oo + O), P(a + w2 + da, u + h2 - da, o + oo + O), P(a - w2 + da, u + h2 - da, o + oo + O), q ? [...back, 128] : [...c1, 128], uv, q ? [...back, 128] : [...c2, 128]); return [w2 * 2, h2 * 2]; };
      const glass = (a0, a1, u0, u1, o) => { if (X) quad('text2glass', P(a0, u0, o + O), P(a1, u0, o + O), P(a1, u1, o + O), P(a0, u1, o + O), WHITE); };

      const vac = kind === 'vacant', dark = status > 1 || vac, lit = dark ? .40 : .88, papered = vac && !chance(11, .3), C = i => shade(H(room[i]), lit), pier = small ? .16 : .3, sill = small ? .1 : { gym: .12, bank: .3, market: .55, gallery: .22, bar: .8, club: 1, shop: .4, salon: .4 }[kind] || .5, door = 2.25, bar = head - (head > 2.85 ? .5 : 0);
      // piers, sign band, cornice
      const pc_ = small ? shade(wallC, .92) : frame;
      for (const s of [-1, 1]) box('plain', s < 0 ? -hw : hw - pier, s < 0 ? -hw + pier : hw, low, head + .02, open ? -.12 : -1.9, .07, pc_, 'flr');
      box('plain', -hw, hw, head, Hs, open ? -.12 : -1.9, .13, vac && !name ? shade(H(K[0]), .95) : /board|box|gold/.test(st.make) && !small ? shade(frame, 1.08) : small ? shade(frame, 1.1) : H(bg), open ? 'flrb' : 'flrtb'); if (!small) box('plain', -hw - .03, hw + .03, Hs - .02, Hs + .07, -.02, .21, frame, 'flrtb');

      let fr = null; const g0_ = -.055; // the plane of the glass
      // ---------- the room
      const A0 = -hw + .08, A1 = hw - .08, rt = head - .003;
      { const f = C(2), lo = C(0), hi = C(1), o0 = -D, I = (p, q, r, s, c, uv, c2) => quad(IN, p, q, r, s, c, uv, c2); const o1 = -.09 + O, ob = o0 + O;
        if (!papered || true) { I(P(A0, .01, o1), P(A1, .01, o1), P(A1, .01, ob), P(A0, .01, ob), shade(f, 1.15), null, shade(f, .7)); I(P(A0, rt, ob), P(A1, rt, ob), P(A1, rt, o1), P(A0, rt, o1), shade(hi, .9), null, shade(hi, .6)); I(P(A0, .01, o1), P(A0, .01, ob), P(A0, rt, ob), P(A0, rt, o1), shade(lo, .8), null, shade(hi, .8)); I(P(A1, .01, ob), P(A1, .01, o1), P(A1, rt, o1), P(A1, rt, ob), shade(lo, .8), null, shade(hi, .8)); }
        let pi = room[3]; if (kind === 'restaurant' && chance(53, .3) && !/subway|bell|java|pizza|sandwich|skillet|plates|sarap/i.test(name)) pi = 1; if (kind === 'office' && chance(53, .35)) pi = 4; if (X && pi >= 0 && !dark && !portal) { const v = open ? 1 : .92, T = [[214, 212, 210], [188, 208, 192], [196, 204, 220], [224, 204, 176], [204, 190, 184]][Math.floor(id / 59) % 5].map(c => c * v), q = PIC.room(pi); pic(IN, A0, A1, .01, rt, -D, chance(61, .5) ? [q[2], q[1], q[0], q[3]] : q, T); } else pic(IN, A0, A1, .01, rt, -D, PIC.dot, shade(lo, .9)); }

      if (portal) {
        // ---------- vehicle doors: a dark ramp mouth for car parks, slatted shutters for workshops
        const lot = /park/i.test(name), n = lot ? 1 : Math.max(1, Math.round((w - .6) / 3.6)), bw = (w - pier * 2) / n; for (let i = 0; i < n; i++) {
          const a0 = -hw + pier + i * bw, a1 = a0 + bw; if (i) box('plain', a0 - .12, a0 + .12, low, head, -.12, .07, pc_, 'flr'); const s0 = a0 + (i ? .12 : 0), s1 = a1 - (i < n - 1 ? .12 : 0);
          if (lot) { box('plain', s0, s1, 2.3, 2.42, .02, .12, H('#e0b02c'), 'fltrb'); for (const s of [s0 + .5, s1 - .5]) box('plain', s - .015, s + .015, 2.42, head, .05, .08, H('#33373a'), 'flr'); }
          else if (X) { const up = i === 0 && n > 1 && status < 2 ? 1.9 : 0; pic(TX, s0, s1, up, head, -.1, PIC.roll); if (up) box('plain', s0, s1, up, up + .1, -.12, -.06, H('#4b5052'), 'fb'); } else box('plain', s0, s1, 0, head, -.14, -.1, H('#8f9496'), 'f');
        }
      } else {
        // ---------- glazed bays and the recessed door
        FR.push(fr = { x, z, tx, tz, nx, nz, y, name, kind, status, vac, papered, dark, id, O, hw, sill, bar, head, Hs, w, small, da, dw, R, open, bays: [] });
        const L = -hw + pier, Rr = hw - pier, dl = Math.max(L, da - dw / 2), dr = Math.min(Rr, da + dw / 2), g0 = g0_, m = .028, mullion = a => box('plain', a - m, a + m, sill, head, -.1, .03, frame, 'flr');
        const bay = (a0, a1) => {
          const l = a1 - a0; if (l < .12) { box('plain', a0, a1, low, head, -.1, .03, frame, 'f'); return; }
          box('plain', a0, a1, low, sill, -.1, .02, bulk, 'f'); if (l > .8 && sill > .35) box('plain', a0 + .1, a1 - .1, .12, sill - .08, .02, .035, shade(bulk, .86), 'ft');
          box('plain', a0, a1, sill, sill + .055, -.12, .065, frame, 'ftb'); box('plain', a0, a1, head - .06, head, -.1, .03, frame, 'fb'); if (bar < head - .2) box('plain', a0, a1, bar - .03, bar + .03, -.1, .03, frame, 'ftb');
          const n = Math.max(1, Math.round(l / (kind === 'bar' || kind === 'cafe' ? 1.25 : 1.75))); for (let i = 1; i < n; i++) mullion(a0 + l * i / n);
          if (papered && X) { const uv = PIC[chance(13, .5) ? 'paper' : 'white']; pic(TX, a0, a1, sill + .05, head - .05, -.09, uv); } glass(a0, a1, sill + .05, head - .05, g0); fr.bays.push([a0, a1, n]);
          if (vac && X && l > 1.6 && a0 < 0) pic(TX, a0 + l / n / 2 - .42, a0 + l / n / 2 + .42, 1.35, 1.91, -.075, PIC.lease);
          return l;
        };
        const lb = dl - L, rb = Rr - dr; bay(L, dl); bay(dr, Rr);
        // alcove: tiled floor, soffit, glazed returns
        const FL = X ? 'text2' : 'plain'; quad(FL, P(dl, .02, .02 + O), P(dr, .02, .02 + O), P(dr, .02, -R + O), P(dl, .02, -R + O), shade(H('#a7a399'), 1), X ? PIC.tile : null); quad('plain', P(dl, head - .012, -R + O), P(dr, head - .012, -R + O), P(dr, head - .012, O + .02), P(dl, head - .012, O + .02), shade(frame, 1.1));
        for (const [a, s] of [[dl, 1], [dr, -1]]) { box('plain', a - .035, a + .035, low, head, -.1, .035, frame, 'flr'); const w0 = s > 0 ? 'r' : 'l', solid = (s > 0 ? lb : rb) < .3; box('plain', a - .02, a + .02, low, solid ? head : sill, -R, -.05, solid ? frame : bulk, w0); if (!solid) { const p = [P(a + s * .01, sill, O), P(a + s * .01, sill, O - R)]; box('plain', a - .02, a + .02, sill, sill + .05, -R, -.05, frame, w0 + 't'); if (papered && X) { const q = [P(a, sill, O - .05), P(a, sill, O - R), P(a, head, O - R), P(a, head, O - .05)]; s > 0 ? quad(TX, ...q, WHITE, PIC.paper) : quad(TX, q[1], q[0], q[3], q[2], WHITE, PIC.paper); } if (X) { const q = [P(a, sill, O - .05), P(a, sill, O - R), P(a, head, O - R), P(a, head, O - .05)]; s > 0 ? quad('text2glass', ...q, WHITE) : quad('text2glass', q[1], q[0], q[3], q[2], WHITE); } } }
        // door
        const od = -R, two = dr - dl > 1.5, leafC = chance(5, .3) && !vac ? shade(H(awnC), 1.1) : frame; box('plain', dl, dr, door, door + .07, od - .04, od + .05, frame, 'ftb'); glass(dl, dr, door + .07, head - .03, od + .01); if (papered && X) pic(TX, dl, dr, .1, head - .03, od - .03, PIC.paper);
        const leaf = (a0, a1, hinge) => { const st = .085; box('plain', a0, a0 + st, .03, door, od - .02, od + .025, leafC, 'fr'); box('plain', a1 - st, a1, .03, door, od - .02, od + .025, leafC, 'fl'); box('plain', a0 + st, a1 - st, .03, .27, od - .02, od + .025, leafC, 'ft'); box('plain', a0 + st, a1 - st, door - .11, door, od - .02, od + .025, leafC, 'fb'); glass(a0 + st, a1 - st, .27, door - .11, od + .005); const ha = hinge < 0 ? a1 - .06 : a0 + .06; box('plain', ha - .016, ha + .016, .85, 1.3, od + .05, od + .08, H('#c3c5c4'), 'flrt'); };
        if (two) { leaf(dl + .035, (dl + dr) / 2 - .004, -1); leaf((dl + dr) / 2 + .004, dr - .035, 1); } else leaf(dl + .035, dr - .035, side || 1);
        if (X && !dark && (kind === 'cafe' || kind === 'restaurant' || kind === 'bar') && chance(17, .5)) pic(TX, (dl + dr) / 2 + (two ? -.62 : -.17), (dl + dr) / 2 + (two ? -.28 : .17), 1.42, 1.76, od + .03, PIC.menu);
        // number over the door
        if (num && X && /^\d/.test(num) && !vac) { const T = [...num].filter(t => PIC.digits[t]), t = .15, q = t * .647; T.forEach((v, i) => pic(TX, (dl + dr) / 2 + (i - T.length / 2) * q, (dl + dr) / 2 + (i + 1 - T.length / 2) * q, door + .1, door + .1 + t, od + .03, PIC.digits[v], [255, 255, 255, 0])); }

        // ---------- things in the room, only where there is depth to show them
        if (open && !papered && !dark && D > 1.6) {
          const lamp = (a, o, u) => { // a shade that narrows upwards, lit from below: bright at the rim, amber at the wire
            box(IN, a - .006, a + .006, u + .16, rt, o - .006, o + .006, [40, 34, 28], 'f');
            const at = [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([x, z]) => [P(a + x * .10, u, o + O + z * .10), P(a + x * .045, u + .17, o + O + z * .045)]);
            for (const i of [0, 1, 3]) quad(IN, at[i][0], at[(i + 1) % 4][0], at[(i + 1) % 4][1], at[i][1], [255, 226, 166], null, [150, 92, 44]);
            quad(IN, at[3][0], at[2][0], at[1][0], at[0][0], [255, 244, 214]);
          }, seat = (a, o) => { box(IN, a - .36, a + .36, .7, .74, o - .32, o + .32, [146, 104, 66], 'ft'); box(IN, a - .03, a + .03, 0, .7, o - .03, o + .03, [40, 34, 30], 'f'); for (const s of [-.62, .62]) { box(IN, a + s - .18, a + s + .18, .42, .47, o - .18, o + .18, [88, 60, 40], 'ftlr'); box(IN, a + s * 1.28 - .02, a + s * 1.28 + .02, .42, .88, o - .18, o + .18, [78, 52, 34], 'flr'); } };
          const spots = [lb > 1.4 ? L + lb / 2 : null, rb > 1.4 ? dr + rb / 2 : null].filter(v => v != null);
          if (room[4]) for (const a of spots) { lamp(a, -1.0, 2.05); if (w > 5.5) lamp(a, -2.1, 2.05); }
          if (kind === 'cafe' || kind === 'restaurant') spots.forEach((a, i) => { if (i || kind === 'restaurant' || spots.length < 2) seat(a, -.85); else { box(IN, a - .9, a + .9, 0, 1.02, -2.2, -1.6, [104, 72, 46], 'flr'); box(IN, a - .95, a + .95, 1.02, 1.08, -2.25, -1.55, [214, 206, 190], 'ft'); box(IN, a - .5, a + .1, 1.08, 1.42, -2.1, -1.7, [186, 190, 190], 'flrt'); } });
          else if (kind === 'bar') { box(IN, A0 + .2, A1 - .9, 0, 1.08, -2.3, -1.8, [74, 44, 28], 'fr'); box(IN, A0 + .15, A1 - .85, 1.08, 1.14, -2.35, -1.7, [150, 98, 58], 'ft'); for (const a of spots) for (const s of [-.45, .3]) { box(IN, a + s - .16, a + s + .16, .74, .79, -1.45, -1.15, [110, 40, 32], 'ft'); box(IN, a + s - .02, a + s + .02, 0, .74, -1.32, -1.28, [30, 26, 24], 'f'); } }
          else if (kind === 'shop' || kind === 'market' || kind === 'gallery') for (const a of spots) { const n = kind === 'gallery' ? 1 : 3; if (kind !== 'gallery') box(IN, a - Math.min(1.1, lb > 1.4 ? lb / 2 : 1) + .1, a + .9, 0, sill, -.7, -.2, shade(C(2), 1.3), 't'); for (let i = 0; i < n; i++) { const c = [[186, 120, 70], [70, 104, 118], [206, 196, 170], [120, 60, 56], [96, 122, 84]][(id + i) % 5], q = a + (i - (n - 1) / 2) * .62, t = .22 + ((id >> i) % 5) * .07; if (n === 1) { box(IN, q - .25, q + .25, 0, 1, -1.5, -1, [214, 212, 206], 'flrt'); box(IN, q - .13, q + .13, 1, 1.5, -1.38, -1.12, c, 'flrt'); } else if (X && i === 1) pic(IN, q - .3, q + .3, sill, sill + .78, -.5, [(24 + 122 * (id % 4)) / S + 1536 / S, 1 - 190 / S, (122 + 122 * (id % 4)) / S + 1536 / S, 1 - 40 / S]); else box(IN, q - .13, q + .13, sill, sill + t, -.62, -.4, c.map(v => 60 + v * .5), 'flrt'); } }
          else if (kind === 'gym') for (const a of spots) { box(IN, a - .5, a + .5, .12, .2, -1.8, -.8, [28, 30, 32], 'ftlr'); for (const s of [-.45, .45]) box(IN, a + s - .03, a + s + .03, .2, 1.3, -.95, -.88, [48, 52, 55], 'flr'); box(IN, a - .48, a + .48, 1.24, 1.32, -1, -.9, [24, 26, 28], 'ft'); }
          else if (!small) for (const a of spots.slice(0, 1)) { box(IN, a - .5, a + .5, .36, .46, -1.5, -.9, [92, 104, 108], 'flrt'); box(IN, a - .5, a + .5, .46, .85, -1.55, -1.45, [82, 94, 98], 'fl'); }
          if (X && (kind === 'bar' || kind === 'market' || kind === 'salon' || kind === 'cafe') && status === 0 && spots.length && chance(19, .55)) { const a = spots[spots.length - 1]; pic(IN, a - .3, a + .3, bar - .42, bar - .12, -.12, PIC.open); }
          if (X && status === 0 && PIC.neon[kind] && !/vine|cellar|wine/i.test(name) && spots.length && chance(67, .62)) { const a = spots[0], t = spots.length > 1 ? 0 : -.5; pic(IN, a - .5, a + .5, bar - .46 + t, bar - .18 + t, -.115, PIC.neon[kind]); }
        }
        if (X && kind === 'restaurant' && !dark) pic(TX, hw - pier + .03, hw - .03, 1.25, 1.25 + (pier - .06) * 1.4, .076, PIC.menu);
      }

      // ---------- signs
      const canopy = kind === 'hotel', reach = v => [-hw, 0, hw].every(a => City.surf(...at(a, v + .35)) === 1), clear = (a, o, r) => !nearTree(...at(a, o), r);
      let hasSign = 0; if (name && !canopy) { const mid = (head + Hs) / 2, whole = /board|box|gold/.test(st.make), lamps = c => { for (const s of c > 3 ? [-.36, 0, .36] : [-.3, .3]) { const a = c * s; cyl(B('plain'), P(a, Hs + .05, .15 + O), P(a, Hs + .28, .30 + O), .011, .011, 4, H('#1b1d1f'), false); cyl(B('plain'), P(a, Hs + .28, .30 + O), P(a, Hs + .26, .46 + O), .011, .011, 4, H('#1b1d1f'), false); cyl(B('plain'), P(a, Hs + .29, .45 + O), P(a, Hs + .15, .52 + O), .03, .105, 8, H('#1b1d1f'), false); } };
        if (small) hasSign = sign(0, mid, .134, w - .4, .2);
        else if (whole) { const t = fh - (st.make === 'box' ? .02 : .1), lift = st.make === 'box' ? .13 : .035, c = sign(0, mid, .134 + lift + .003, w * .94, t, t); if (c) { hasSign = c; const q = .03, m = H(st.make === 'box' ? '#a9adae' : st.edge); if (st.make === 'box') { box('plain', -c.w / 2 - q, c.w / 2 + q, mid - c.h / 2 - q, mid + c.h / 2 + q, .13, .13 + lift, m, 'flrtb'); for (const [a0, a1, u0, u1] of [[-1, 1, 1, 1], [-1, 1, -1, -1], [-1, -1, -1, 1], [1, 1, -1, 1]]) box('plain', a0 * c.w / 2 - (a0 === a1 ? q : q), a1 * c.w / 2 + q, mid + u0 * c.h / 2 - q, mid + u1 * c.h / 2 + q, .13 + lift, .13 + lift + .012, m, 'flrtb'); } else box('plain', -c.w / 2 - .012, c.w / 2 + .012, mid - c.h / 2 - .012, mid + c.h / 2 + .012, .13, .13 + lift, shade(H(bg), .8), 'flrtb'); if (st.make !== 'box' && chance(23, .6)) lamps(c.w); } }
        else hasSign = sign(chance(73, .2) && w > 5 ? -w * .14 : 0, mid, .134, w * .84, fh - .06);
        if (!whole && !small && st.make === 'flat' && chance(23, .3)) lamps(Math.min(w * .7, 4.6)); }
      if (canopy) { const c = Math.min(w, 4.4) / 2, o1 = reach(1.6) ? 1.5 : .9; box('plain', -c, c, 2.95 > head ? head - .28 : 2.75, 2.95 > head ? head : 3.07, 0, o1, H(bg), 'flrtb'); const u = (2.95 > head ? head - .14 : 2.91); sign(0, u, o1 + .004, c * 1.8, .27); }
      // awning: canvas on a pipe frame with a loose valance
      const wants = !small && !portal && !(st.make === 'wall') && !canopy && !vac && kind !== 'club' && kind !== 'bank' && kind !== 'gym' && kind !== 'gallery' && (aw >= 0 || chance(29, kind === 'cafe' || kind === 'restaurant' ? .55 : kind === 'market' ? .6 : .22)); let hasAwn = 0;
      if (wants && head > 2.72) { const de = reach(1.15) ? 1.1 : reach(.8) ? .75 : 0; if (de) {
        hasAwn = de; const a0 = -hw + .06, a1 = hw - .06, ua = head - .03, uf = Math.max(2.42, ua - .42 - de * .18), v = .2, col = aw >= 0 ? hex(aw) : H(awnC), stripe = kind === 'cafe' && chance(31, .4) ? H('#e9e2d2') : null, T = 'two', oo = .1 + O, of = de + O;
        Heroes.drape(B(T), P, a0, a1, ua, oo, uf, of, v, stripe ? [col, stripe] : [col], id);
        for (const [a, s] of [[a0, 1], [a1, -1]]) { B(T).quad(P(a, uf, oo), P(a, uf, of), P(a, uf, of), P(a, ua, oo), shade(col, .8)); B(T).quad(P(a, uf - v, oo), P(a, uf - v, of), P(a, uf, of), P(a, uf, oo), shade(col, .84)); const b = a + s * .05; cyl(B('plain'), P(b, uf - .02, oo - .05), P(b, uf - .02, of - .02), .014, .014, 4, H('#9ea3a5'), false); }
        cyl(B('plain'), P(a0, uf - .02, of - .03), P(a1, uf - .02, of - .03), .014, .014, 4, H('#9ea3a5'), false);
      } }
      // hanging sign on a bracket
      if (name && X && !small && !st.small && !portal && (chance(37, .5) || kind === 'bar' || canopy || kind === 'club') && !/^(market|bank|vacant)$/.test(kind)) { const s = side > 0 ? -1 : 1, a = s * (hw - .16); if (walls.find(x, z, nx, nz, hw).some(q => q.y1 > y + Hs + (canopy ? 2.4 : 1.1)) && clear(a, .6, .9) && reach(.9)) hang(B, P, a, O, Math.max(Hs + .16, 2.9), st, kind, id, (m, a0, a1, u0, u1, o0, o1, c) => box(m, a0, a1, u0, u1, o0 - O, o1 - O, c, 'flrtbk')); }
      // the name again on the valance and on the glass, as film or gold leaf
      if (name && X && !dark && !small && fr) {
        if (hasAwn && chance(83, .6)) { const o = hasAwn + .016, u = Math.max(2.42, head - .03 - .42 - hasAwn * .18) - .1, bright = c => c[0] * .3 + c[1] * .59 + c[2] * .11 > 120; if (!(kind === 'cafe' && chance(31, .4))) film(0, u, o, .085, w * .7, bright(aw >= 0 ? hex(aw) : H(awnC)) ? [38, 36, 34] : [244, 238, 224]); }
        const b = fr.bays.filter(b => (b[1] - b[0]) / b[2] > .75).sort((p, q) => (q[1] - q[0]) / q[2] - (p[1] - p[0]) / p[2])[0]; if (b && chance(89, .55) && !/market|gym/.test(kind)) { const l = (b[1] - b[0]) / b[2], a = b[0] + l * (Math.floor(id / 97) % b[2] + .5), u = Math.max(sill + .3, 1.42), gold = st.make === 'gold' || chance(101, .3), r = gold ? film(a, u, g0_ + .012, .15, l - .24, [196, 146, 62], [246, 216, 142], [20, 18, 14]) : film(a, u, g0_ + .012, .13, l - .24, [240, 240, 236]); if (r) fr.word = [a - r[0] / 2, a + r[0] / 2, u - r[1] / 2, u + r[1] / 2]; }
      }

      // ---------- on the pavement, always within 1.3 m of the wall
      const deep = [-hw, 0, hw].every(a => City.surf(...at(a, 2.7)) === 1), put = (a, o, r) => deep && clear(a, o, r + .5) && !SIGN.some(s => { const p = at(a, o); return Math.hypot(s[0] - p[0], s[1] - p[1]) < r + .3; }), solid = (a, o, r) => addPost(...at(a, o), r);
      const G = (a, o) => gr(a, o) - y;
      if (terrace) { const zone = [[-hw + .5, da - dw / 2 - .35], [da + dw / 2 + .35, hw - .5]], steel = H('#3a3d40'), wood = H('#8a6744'); let n = 0; for (const [p, q] of zone) for (let a = p + .85; a + .8 < q && n < 3; a += 2.05) { if (!put(a, .75, .8)) continue; n++; const u = G(a, .75), T = B('plain'), Q = (b, v, o) => P(a + b, u + v, .75 + o + O * .6); cyl(T, Q(0, .71, 0), Q(0, .74, 0), .33, .33, 10, wood); cyl(T, Q(0, .02, 0), Q(0, .71, 0), .025, .025, 5, steel, false); cyl(T, Q(0, 0, 0), Q(0, .025, 0), .21, .2, 8, steel);
          for (const s of [-1, 1]) { const c = s * .68, K2 = (b0, b1, v0, v1, o0, o1, cc, f) => box('plain', a + b0, a + b1, u + v0, u + v1, .75 + o0 - O * .4, .75 + o1 - O * .4, cc, f); K2(c - .19, c + .19, .43, .455, -.19, .19, wood, 'flrtb'); K2(s > 0 ? c + .17 : c - .19, s > 0 ? c + .19 : c - .17, .62, .84, -.19, .19, wood, 'flrtk'); for (const b of [-.17, .17]) for (const o of [-.17, .17]) cyl(T, Q(c + b, 0, o), Q(c + b, b * s > 0 ? .84 : .44, o), .011, .011, 3, steel, false); } solid(a, .75, .4); } }
      if (!dark && status === 0 && (kind === 'cafe' || kind === 'restaurant' || kind === 'salon' || kind === 'shop' || kind === 'bar') && X && chance(41, .34)) { const a = da + (side || 1) * -(dw / 2 + .95), o = 1.15; if (Math.abs(a) < hw - .2 && put(a, o, .4) && !terrace) { const u = G(a, o), t = [.27, .95], B2 = B('text2'), c = -.24, p = (b, v, q) => P(a + b, u + v, o + q); // boards lean together, faces look up and down the street
          for (const s of [1, -1]) { const q = [p(s * .24, 0, s * .27), p(s * .24, 0, -s * .27), p(s * .03, .95, -s * .27), p(s * .03, .95, s * .27)]; B2.quad(...q, WHITE, PIC.chalk); } B('two').quad(p(.24, 0, .27), p(-.24, 0, .27), p(-.03, .95, .27), p(.03, .95, .27), [70, 52, 36]); solid(a, o, .22); } }
      if (!dark && !portal && (kind === 'hotel' || kind === 'bank' || kind === 'restaurant' || kind === 'cafe' || kind === 'salon' || small) && chance(43, small ? .3 : .4) && !terrace) for (const s of [-1, 1]) { const a = da + s * (dw / 2 + .34), o = .32; if (Math.abs(a) > hw + .3 || !put(a, o, .3)) continue; const u = G(a, o), T = B('plain'), Q = v => P(a, u + v, o + O), pot = chance(47, .5) ? H('#4a4d4f') : H('#8d5a41'), gn = shade(H('#5a7443'), .85 + (id % 5) * .07); cyl(T, Q(-.05), Q(.44), .15, .2, 8, pot, false); cyl(T, Q(.4), Q(.41), .18, .18, 8, H('#4a3b2c')); cyl(T, Q(.42), Q(.56), .13, .225, 9, shade(gn, .72), false); cyl(T, Q(.56), Q(.7), .225, .245, 9, shade(gn, .88), false); cyl(T, Q(.7), Q(.85), .245, .19, 9, gn, false); cyl(T, Q(.85), Q(.95), .19, .07, 9, shade(gn, 1.14)); solid(a, o, .2); }

      if (fr) { fr.aw = hasAwn; } if (!open) shut.push((name || num || kind) + ' ' + O.toFixed(1));
      const p = at(da, 0); City.shops.push({ x: p[0], z: p[1], nx, nz, name: kind === 'vacant' ? '' : name, kind: type, num, status, y, w });
    }
    if (City.app) sheet = Tex.tex(cv, mk, { clamp: 1, name: 'signs' }); else sheet = [cv, mk]; cv = g = mk = m2 = null; // straight to the graphics chip, so that this 17 MB canvas is gone before the plants are painted
    Shops.stats = { tris: count() - base, shops: d.shops.length, atlas: Math.round((rowY - TEXT_TOP) / (S - TEXT_TOP) * 100) + '%, ' + Math.round(used / S / (S - TEXT_TOP) * 100) + '% inked', lost, snapped, heroSigns, shut: shut.join('; '), ms: Math.round(performance.now() - t0) };
  };
}
