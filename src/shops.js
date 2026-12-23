// Shopfronts. Each shop is cut into its wall: frame, bulkhead, glass, recessed door, lit room behind, sign, awning, pavement furniture.
// d.shops entry: [x_cm, z_cm, yaw, width_cm, name, kind, number, signColour, awningColour, status 0 open 1 unsure 2 closed, terrace 0/1, letterColour]
// Fills City.shops, which the rides use. Needs three materials (Shops.materials) and kit.shopMats = true; without them it falls back to plain colours.
const Shops = {}; window.Shops = Shops;
{
  const S = 2048, ROW = 40, TEXT_TOP = 768;           // own atlas: pictures in the top 768 px, lettering rows below
  let cv, g, sheet, rows, rowY, cells, seed, plateX, plateY, lost;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const hash = s => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 1000003; return h; };
  const uvOf = (x, y, w, h) => [(x + 1) / S, 1 - (y + h - 1) / S, (x + w - 1) / S, 1 - (y + 1) / S];

  // ---------- lettering styles: plain type only, never a real logo
  const FONT = {
    sans: '700 27px Overpass,"Helvetica Neue",Arial,sans-serif', heavy: '900 28px Overpass,"Arial Black",Arial,sans-serif', light: '600 26px Overpass,"Helvetica Neue",Arial,sans-serif',
    serif: '700 27px Georgia,"Times New Roman",serif', italic: 'italic 600 28px Georgia,"Times New Roman",serif', narrow: '700 30px "Arial Narrow","Avenir Next Condensed",Overpass,Arial,sans-serif', type: '700 26px "American Typewriter","Courier New",monospace'
  };
  // per kind: [sign, letters, frame, bulkhead, awning, font, capitals]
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
    cell(5, () => { wall('#7f888c', '#4b5256'); R('#aab6bb', 20, 40, 472, 130); R('rgba(255,255,255,.25)', 60, 40, 60, 130); R('rgba(255,255,255,.18)', 300, 40, 100, 130); for (let i = 0; i < 5; i++) { const x = 40 + i * 96; R('#15171a', x, 70, 6, 150); R('#15171a', x + 56, 70, 6, 150); R('#c9cdcf', x - 8, 104, 78, 4); g.fillStyle = '#1b1d20'; for (const o of [-8, 66]) { g.beginPath(); g.ellipse(x + o, 106, 5, 20, 0, 0, 7); g.fill(); } } for (let x = 10; x < 500; x += 26) { g.fillStyle = '#101214'; g.beginPath(); g.arc(x, 226, 8, 0, 7); g.arc(x + 14, 226, 8, 0, 7); g.fill(); } R('#f4f8f8', 0, 6, 512, 5); });
    cell(6, () => { wall('#b9b5aa', '#7f7b72'); for (let x = 150; x < 362; x += 9) { R('#8d6b48', x, 24, 6.4, 150); R('#5e452d', x + 6.4, 24, 2.6, 150); } R('#e9e6de', 170, 168, 172, 46); R('#cfcac0', 170, 164, 172, 6); R('#33393d', 214, 146, 40, 20); R('#5b6c4d', 60, 130, 44, 60); R('#d8d4ca', 68, 190, 28, 30); R('#41484c', 400, 176, 70, 34); R('#565f63', 400, 150, 70, 28); R('#f6f3ea', 0, 0, 512, 8); });
    cell(7, () => { wall('#94694a', '#4a3124'); R('#3a241a', 0, 118, 512, 6); R('#6e2f28', 0, 150, 512, 58); for (let x = 0; x < 512; x += 40) R('rgba(0,0,0,.25)', x, 150, 2, 58); R('#2a1a13', 0, 208, 512, 48); for (let i = 0; i < 4; i++) { const x = 40 + i * 122; R('#1f1a16', x, 40, 66, 56); R(['#a9b4a3', '#c9a36b', '#7f97a3', '#c9c1ae'][i], x + 5, 45, 56, 46); R('#ece6da', x - 6, 172, 60, 5); R('#241812', x + 21, 177, 5, 60); glow(x + 92, 46, 60, 'rgba(255,206,140,.7)'); } });
    // small cells, third row
    const small = (x, w, h, f) => { g.save(); g.beginPath(); g.rect(x, 512, w, h); g.clip(); g.translate(x, 512); f(w, h); g.restore(); return uvOf(x, 512, w, h); };
    const P = {};
    P.paper = small(0, 256, 256, (w, h) => { R('#b89f77', 0, 0, w, h); for (let x = 0; x < w; x += 64) { R('rgba(70,50,25,.28)', x, 0, 2, h); R('rgba(255,240,210,.18)', x + 3, 0, 8, h); } for (let i = 0; i < 26; i++) { g.strokeStyle = `rgba(${rnd() < .5 ? '80,58,30' : '240,222,190'},.20)`; g.beginPath(); const x = rnd() * w, y = rnd() * h; g.moveTo(x, y); g.lineTo(x + (rnd() - .5) * 60, y + (rnd() - .5) * 70); g.stroke(); } for (const x of [30, 160]) R('rgba(225,220,205,.8)', x, 10, 22, 7), R('rgba(225,220,205,.8)', x + 40, h - 18, 22, 7); });
    P.white = small(256, 256, 256, (w, h) => { R('#d9d7cf', 0, 0, w, h); for (let x = 0; x < w; x += 85) { R('rgba(60,60,55,.22)', x, 0, 2, h); } for (let i = 0; i < 22; i++) { g.strokeStyle = 'rgba(110,108,100,.2)'; g.beginPath(); const x = rnd() * w, y = rnd() * h; g.moveTo(x, y); g.lineTo(x + (rnd() - .5) * 70, y + (rnd() - .5) * 60); g.stroke(); } });
    P.roll = small(512, 256, 256, (w, h) => { for (let y = 0; y < h; y += 10) { const z = g.createLinearGradient(0, y, 0, y + 10); z.addColorStop(0, '#c0c4c5'); z.addColorStop(.55, '#93989a'); z.addColorStop(1, '#5d6264'); g.fillStyle = z; g.fillRect(0, y, w, 10); } for (let i = 0; i < 30; i++) R('rgba(70,58,44,.10)', rnd() * w, rnd() * h, 6 + rnd() * 30, 2 + rnd() * 40); R('#4b5052', 0, h - 9, w, 9); });
    const lines = (x, y, w, n, c, s) => { for (let i = 0; i < n; i++) { R(c, x, y + i * s, w * (.45 + rnd() * .3), 2); R(c, x + w - 10, y + i * s, 10, 2); } };
    P.menu = small(768, 128, 180, (w, h) => { R('#2a2521', 0, 0, w, h); R('#f3eee1', 7, 7, w - 14, h - 14); g.fillStyle = '#5a2d22'; g.font = '700 17px Georgia,serif'; g.textAlign = 'center'; g.fillText('MENU', w / 2, 32); lines(18, 44, w - 36, 13, 'rgba(60,50,40,.7)', 9); });
    P.chalk = small(896, 128, 180, (w, h) => { R('#6d5034', 0, 0, w, h); R('#24292a', 8, 8, w - 16, h - 16); g.fillStyle = '#f0ede2'; g.font = 'italic 700 24px Georgia,serif'; g.textAlign = 'center'; g.fillText('today', w / 2, 42); lines(22, 58, w - 44, 8, 'rgba(238,235,224,.75)', 13); });
    P.lease = small(1024, 192, 128, (w, h) => { R('#f6f5f0', 0, 0, w, h); R('#a32a22', 0, 0, w, 30); g.fillStyle = '#f8f4ea'; g.textAlign = 'center'; g.font = '800 22px Overpass,Arial'; g.fillText('RETAIL SPACE', w / 2, 23); g.fillStyle = '#23272a'; g.font = '900 34px Overpass,Arial'; g.fillText('FOR LEASE', w / 2, 74); lines(40, 92, 112, 2, 'rgba(40,40,40,.6)', 12); });
    P.open = small(1216, 192, 96, (w, h) => { R('#121214', 0, 0, w, h); g.textAlign = 'center'; g.font = '700 58px Overpass,Arial'; g.shadowColor = '#ff5a3c'; g.shadowBlur = 16; g.fillStyle = '#ff8a6a'; g.fillText('OPEN', w / 2, 68); g.shadowBlur = 5; g.fillStyle = '#ffd9cc'; g.fillText('OPEN', w / 2, 68); });
    const neon = (i, t, c, hot, it) => { const X = 1830, Y = i * 62; g.save(); g.beginPath(); g.rect(X, 512 + Y, 216, 60); g.clip(); g.translate(X, 512 + Y); R('#131316', 0, 0, 216, 60); g.textAlign = 'center'; let px = 42; do g.font = `${it ? 'italic ' : ''}700 ${px--}px ${it ? 'Georgia,serif' : 'Overpass,Arial'}`; while (g.measureText(t).width > 194); g.shadowColor = c; g.shadowBlur = 13; g.fillStyle = c; g.fillText(t, 108, 43); g.shadowBlur = 4; g.fillStyle = hot; g.fillText(t, 108, 43); g.restore(); return uvOf(X, 512 + Y, 216, 60); };
    P.neon = { bar: neon(0, 'Cocktails', '#ff3f7a', '#ffd3e0', 1), cafe: neon(1, 'COFFEE', '#ffa21f', '#ffeec9'), market: neon(2, 'COLD DRINKS', '#2fa8ff', '#d6f0ff'), restaurant: neon(3, 'Eat here', '#35e08a', '#dcffe9', 1) }; P.neon.club = P.neon.bar;
    P.tile = small(1408, 128, 128, (w, h) => { R('#d8d6ce', 0, 0, w, h); for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const v = 205 + rnd() * 40 | 0; R(`rgb(${v},${v},${v - 4})`, x * 16 + 1, y * 16 + 1, 14, 14); } });
    P.digits = {}; [...'0123456789ABC'].forEach((t, i) => { P.digits[t] = small(1540 + i * 22, 22, 34, (w, h) => { R('#23272a', 0, 0, w, h); g.fillStyle = '#ece8dc'; g.font = '700 29px Overpass,Arial'; g.textAlign = 'center'; g.fillText(t, w / 2, 28); }); });
    R('#ffffff', 1560, 620, 40, 40); P.dot = [1580 / S, 1 - 640 / S, 1580 / S, 1 - 640 / S];
    P.room = i => uvOf((i % 4) * 512, (i >> 2) * 256, 512, 256);
    return P;
  }
  // first lettering row with room for w pixels
  const slot = w => { for (const r of rows) if (r.x + w <= S) { r.x += w; return [r.x - w, r.y]; } if (rowY + ROW > S) return []; rows.push({ x: w, y: rowY }); rowY += ROW; return [0, rowY - ROW]; };
  // a run of lettering: {uv, r: width over height}; null when the atlas is full
  function letters(text, bg, fg, font, caps) {
    const t = caps ? text.toUpperCase() : text, k = 'L' + t + bg + fg + font; if (cells[k]) return cells[k];
    g.font = FONT[font]; let px = parseInt(FONT[font].match(/(\d+)px/)[1]), w = g.measureText(t).width; while (w > 700 && px > 16) { px -= 2; g.font = FONT[font].replace(/\d+px/, px + 'px'); w = g.measureText(t).width; }
    w = Math.ceil(w) + 20; const [cx, cy] = slot(w); if (cy == null) { lost++; return null; }
    g.fillStyle = bg; g.fillRect(cx, cy, w, ROW); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, cx + w / 2, cy + ROW / 2 + 2); g.textBaseline = 'alphabetic';
    return cells[k] = { uv: uvOf(cx + 3, cy + 3, w - 6, ROW - 6), r: (w - 6) / (ROW - 6) };
  }
  // a hanging-sign face, words stacked, two rows tall
  function plate(text, bg, fg, font, caps) {
    const words = (caps ? text.toUpperCase() : text).replace(/ & /g, ' &\u00a0').split(' '), L = []; for (const w of words) { const p = L[L.length - 1]; if (p && (p + ' ' + w).length <= 9) L[L.length - 1] = p + ' ' + w; else L.push(w); } if (L.length > 3) L.length = 3;
    const w = 128, h = ROW * 2;
    if (plateX === null || plateX + w > S) { if (rowY + h > S) { lost++; return null; } plateX = 0; plateY = rowY; rowY += h; }
    const x = plateX, y = plateY; plateX += w; g.fillStyle = bg; g.fillRect(x, y, w, h); g.strokeStyle = fg; g.lineWidth = 2; g.strokeRect(x + 5, y + 5, w - 10, h - 10); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    let px = L.length === 1 ? 27 : L.length === 2 ? 24 : 19; const F = () => g.font = FONT[font].replace(/\d+px/, px + 'px'); F(); while (Math.max(...L.map(t => g.measureText(t).width)) > w - 24 && px > 10) { px--; F(); }
    L.forEach((t, i) => g.fillText(t, x + w / 2, y + h / 2 + 2 + (i - (L.length - 1) / 2) * px * 1.08)); g.textBaseline = 'alphabetic'; return { uv: uvOf(x, y, w, h), r: w / h };
  }
  Shops.materials = function (mats, std) {
    const t = sheet; sheet = null;
    mats.text2 = std(m => { m.diffuseMap = t; m.gloss = .38; });
    const i = mats.text2in = new pc.StandardMaterial(); i.useLighting = false; i.useSkybox = false; i.diffuse = new pc.Color(0, 0, 0); i.emissive = new pc.Color(1, 1, 1); i.emissiveMap = t; i.emissiveVertexColor = true; i.vertexColorGamma = true; i.update(); Tex.slim(t, [mats.text2, i]);
    mats.text2glass = std(m => { m.diffuse = new pc.Color(.05, .06, .065); m.diffuseVertexColor = false; m.metalness = 0; m.gloss = .93; m.useMetalnessSpecularColor = false; m.specularityFactor = 1; m.refractionIndex = 1 / 3.4; m.opacity = .30; m.blendType = pc.BLEND_NORMAL; m.opacityFadesSpecular = false; m.depthWrite = false; });
  };

  // ---------- cutting openings: every flat upright wall panel, found by the line it stands on
  function* wallIndex(d, buf) {
    const seen = new Set(), idx = new Map(), key = (nx, nz, o) => Math.round(Math.atan2(nx, nz) * 60) + '|' + Math.round(o * 4);
    const add = (B, k) => {
      const p = B.p.a, a = k * 3, y0 = p[a + 1], y1 = p[a + 10]; if (Math.abs(p[a + 4] - y0) > .01 || Math.abs(p[a + 7] - y1) > .01 || y1 - y0 < .6) return; if (Math.abs(p[a] - p[a + 9]) + Math.abs(p[a + 2] - p[a + 11]) > .01) return;
      const dx = p[a + 3] - p[a], dz = p[a + 5] - p[a + 2], L = Math.hypot(dx, dz); if (L < .25 || Math.abs(B.n.a[a + 1]) > .01) return; const nx = B.n.a[a], nz = B.n.a[a + 2], o = p[a] * nx + p[a + 2] * nz, q = { B, k, L, y0, y1, x: p[a], z: p[a + 2], tx: dx / L, tz: dz / L, nx, nz, o }, K = key(nx, nz, o); idx.has(K) ? idx.get(K).push(q) : idx.set(K, [q]);
    };
    for (const s of d.shops) for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const m of [...City.used, 'ground', 'groundb']) { const B = buf(m, s[0] / 100 + i * 130, s[1] / 100 + j * 130); if (seen.has(B)) continue; seen.add(B); yield; const I = B.i.a, n = B.i.length; for (let t = 0; t + 5 < n; t += 6) { const k = I[t]; if (I[t + 1] === k + 1 && I[t + 2] === k + 2 && I[t + 3] === k && I[t + 4] === k + 2 && I[t + 5] === k + 3) add(B, k); } }
    const find = (x, z, nx, nz, hw) => { const o = x * nx + z * nz, out = []; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const l = idx.get((Math.round(Math.atan2(nx, nz) * 60) + a) + '|' + (Math.round(o * 4) + b)); if (l) for (const q of l) if (Math.abs(q.o - (q.x + 0) * nx - q.z * nz) < .2 && Math.abs((q.x - x) * nx + (q.z - z) * nz) < .06 && q.nx * nx + q.nz * nz > .999) { const c = (x - q.x) * q.tx + (z - q.z) * q.tz; if (c + hw > .02 && c - hw < q.L - .02) out.push(q); } } return out; };
    const cut = (x, z, nx, nz, hw, ya, yb) => {
      let done = 0;
      for (const q of find(x, z, nx, nz, hw)) {
        if (q.dead || q.y1 <= ya + .01 || q.y0 >= yb - .01) continue; const c = (x - q.x) * q.tx + (z - q.z) * q.tz, s0 = Math.max(0, (c - hw) / q.L), s1 = Math.min(1, (c + hw) / q.L), t0 = Math.max(0, (ya - q.y0) / (q.y1 - q.y0)), t1 = Math.min(1, (yb - q.y0) / (q.y1 - q.y0)); if (s1 - s0 < 1e-3 || t1 - t0 < 1e-3) continue; done += (s1 - s0) * q.L;
        const B = q.B, V = [0, 1, 2, 3].map(i => { const k = q.k + i; return { p: B.p.slice(k * 3, k * 3 + 3), t: B.t.slice(k * 2, k * 2 + 2), c: B.c.slice(k * 4, k * 4 + 3) }; }), mix = (s, t) => { const L = (f, n) => Array.from({ length: n }, (_, i) => (V[0][f][i] * (1 - s) + V[1][f][i] * s) * (1 - t) + (V[3][f][i] * (1 - s) + V[2][f][i] * s) * t); return [L('p', 3), L('t', 2), L('c', 3)]; }, N = B.n.slice(q.k * 3, q.k * 3 + 3);
        for (let i = 0; i < 4; i++) { B.p.a[(q.k + i) * 3] = V[0].p[0]; B.p.a[(q.k + i) * 3 + 1] = V[0].p[1]; B.p.a[(q.k + i) * 3 + 2] = V[0].p[2]; } q.dead = 1; // collapse the old panel
        for (const [a, b, e, f] of [[0, s0, 0, 1], [s1, 1, 0, 1], [s0, s1, t1, 1], [s0, s1, 0, t0]]) { if (b - a < 1e-3 || f - e < 1e-3) continue; const r = [[a, e], [b, e], [b, f], [a, f]].map(m => mix(...m)), k = B.p.length / 3; for (const [p, t, col] of r) B.v(...p, ...N, ...t, col); B.i.push(k, k + 1, k + 2, k, k + 2, k + 3); add(B, k); }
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
    const { buf, cyl, shade, H, hex, addPost, addText } = kit, h = City.h, X = !!kit.shopMats;
    cv = Tex.canvas(S); g = cv.getContext('2d'); rows = []; rowY = TEXT_TOP; lost = 0; cells = {}; seed = 11; plateX = null; g.fillStyle = '#808080'; g.fillRect(0, 0, S, S); const PIC = pictures();
    const t0 = performance.now(); City.shops = []; const FR = Shops.fronts = []; let snapped = 0; const shut = []; const walls = yield* wallIndex(d, buf), rooms = [], TREE = d.trees.map(t => [t[0] / 100, t[1] / 100]), SIGN = (d.signs || []).map(t => [t[0] / 100, t[1] / 100]);
    const nearTree = (x, z, r) => TREE.some(t => Math.abs(t[0] - x) < r && Math.abs(t[1] - z) < r);
    let heroSigns = 0; const SIGNED = /^(Noor$|Hotel Utah|The Utah Inn|Caffe Centro|Copper Chimney|Hakashi|Hotel Madrid|Soma Pizza|South Park Cafe|Marlowe|Olivia Travel|City Dogs|Delancey Street Rest|Blue Bottle|Farmacy|Public Storage|SAJJ|South Park Animal|Underdogs|Neill|Golden Goat|Splunk|GitHub|United SF)/; // names those buildings already show
    const count = () => { let n = 0; for (const b of touched) n += b.i.length; return n / 3; }, touched = new Set(); let base = 0;

    // Shops.fronts: what posters.js needs to dress the glass
    yield; for (const [X0, Z0, yaw, W, name, kind, num, sc, aw, status, terrace, fgc] of d.shops) {
      yield;
      let x = X0 / 100, z = Z0 / 100, nx = Math.sin(yaw), nz = Math.cos(yaw), tx = nz, tz = -nx; const w = W / 100, hw = w / 2, id = hash(name + X0 + kind), pick = n => Math.floor(id / 7) % n, chance = (k, p) => (Math.floor(id / k) % 100) < p * 100;
      const hero = Object.keys(window.Heroes ? Heroes.list : {}).some(k => { const q = (Buildings.byId || {})[k]; return q && x > q.x0 - 1 && x < q.x1 + 1 && z > q.z0 - 1 && z < q.z1 + 1; });
      if (!hero) { // the list is measured on the map outline; where the drawn wall stands in front, behind or at a small angle, the shop moves onto it
        const y0 = h(x + nx * .5, z + nz * .5) + .15, on = walls.find(x, z, nx, nz, hw).some(q => q.y0 < y0 + 1 && q.y1 > y0 + 2.6), q = walls.nearest(x, z, nx, nz, hw, y0);
        if (q && !(on && Math.abs((q.x - x) * q.nx + (q.z - z) * q.nz - .4) > .36)) { const o = (q.x - x) * q.nx + (q.z - z) * q.nz; x += q.nx * o; z += q.nz * o; nx = q.nx; nz = q.nz; tx = nz; tz = -nx; snapped++; }
      }
      const B = m => { const b = buf(m, x, z); if (!touched.has(b)) { touched.add(b); base += b.i.length / 3; } return b; };
      const look = (LOOK[kind] || LOOK.other), K = look[pick(look.length)], room = ROOM[kind] || ROOM.other;
      const bg = sc >= 0 ? '#' + sc.toString(16).padStart(6, '0') : K[0], lum = c => { const v = H(c); return v[0] * .3 + v[1] * .59 + v[2] * .11; }, fg = fgc >= 0 && fgc != null ? '#' + fgc.toString(16).padStart(6, '0') : sc >= 0 ? (lum(bg) > 130 ? '#22252a' : '#f5efe0') : K[1], frame = sc >= 0 && lum(bg) < 130 ? shade(H(bg), .8) : H(K[2]), bulk = H(K[3]);
      // size of the opening
      const small = kind === 'office', portal = kind === 'garage', dw = small ? Math.min(1.5, w - .7) : kind === 'hotel' || kind === 'market' || kind === 'bank' || kind === 'gym' ? 1.9 : w < 3.4 ? 1.1 : chance(3, .5) ? 1.75 : 1.15;
      const side = small || w < 4.4 || kind === 'hotel' ? 0 : [0, -1, 1, 0][pick(4)], da = side * (hw - .34 - dw / 2 - (w > 7 ? 1.6 : .05));
      const at = (a, o) => [x + tx * a + nx * o, z + tz * a + nz * o], gr = (a, o = .5) => h(...at(a, o)) + .15, y = gr(da), low = Math.min(gr(-hw), gr(hw), y) - y - .12;
      const P = (a, u, o) => [x + tx * a + nx * o, y + u, z + tz * a + nz * o];
      if (hero) { // the building draws its own front; add a hanging sign, or a small plate for an office, where that front shows no name
        const p = at(da, 0); City.shops.push({ x: p[0], z: p[1], nx, nz, name, kind, num, status, y, w }); if (!X || !name || kind === 'vacant' || SIGNED.test(name)) continue; const W2 = [255, 255, 255], a = small ? 0 : hw - .35, side_ = (m, a0, a1, u0, u1, o0, o1, c) => { const b = B(m); b.quad(P(a0, u0, o1), P(a1, u0, o1), P(a1, u1, o1), P(a0, u1, o1), c, PIC.dot); b.quad(P(a1, u0, o1), P(a1, u0, o0), P(a1, u1, o0), P(a1, u1, o1), c, PIC.dot); b.quad(P(a0, u0, o0), P(a0, u0, o1), P(a0, u1, o1), P(a0, u1, o0), c, PIC.dot); b.quad(P(a0, u1, o1), P(a1, u1, o1), P(a1, u1, o0), P(a0, u1, o0), c, PIC.dot); b.quad(P(a0, u0, o0), P(a1, u0, o0), P(a1, u0, o1), P(a0, u0, o1), c, PIC.dot); };
        if (small) { const c = letters(name, bg, fg, 'light'); if (c) { const t = Math.min(.2, 1.7 / c.r), l = t * c.r / 2; side_('plain', -l - .03, l + .03, 1.5, 1.56 + t, -.25, .09, shade(H(bg), .8)); B('text2').quad(P(-l, 1.53, .094), P(l, 1.53, .094), P(l, 1.53 + t, .094), P(-l, 1.53 + t, .094), W2, c.uv); } continue; }
        const c = plate(name, bg, fg, K[5], K[6]); if (!c) continue; const t = .62, o0 = .28, o1 = o0 + t * c.r, u0 = 2.75, u1 = u0 + t, e = .035, b = B('text2'); side_('plain', a - e, a + e, u0 - .02, u1 + .02, o0 - .02, o1 + .02, shade(H(bg), .8)); side_('plain', a - .015, a + .015, u1 + .05, u1 + .08, -.3, o1, H('#1c1e20')); for (const o of [o0 + .1, o1 - .1]) side_('plain', a - .01, a + .01, u1, u1 + .06, o - .01, o + .01, H('#1c1e20'));
        const f = e + .003; b.quad(P(a + f, u0, o1), P(a + f, u0, o0), P(a + f, u1, o0), P(a + f, u1, o1), W2, c.uv); b.quad(P(a - f, u0, o0), P(a - f, u0, o1), P(a - f, u1, o1), P(a - f, u1, o0), W2, c.uv); heroSigns++; continue; }
      const panel = walls.find(x, z, nx, nz, hw).filter(q => q.y0 < y + 1 && q.y1 > y + 2.6), top = panel.length ? Math.min(...panel.map(q => q.y1)) - y : 0;
      let Hs = top ? (top < 4.8 ? Math.min(top - .14, 3.95) : 3.75) : 3.45; if (Hs < 2.95) Hs = 3.3; const fh = small ? .34 : Math.min(.8, Math.max(.56, Hs - 2.6)), head = Hs - fh;
      // a front that could not be cut in stands before the wall; it has to clear whatever part of the wall comes forward
      const ahead = () => { let f = 0; for (let k = 0; k <= 9; k++) if (walls.find(x + nx * k * .1, z + nz * k * .1, nx, nz, hw).some(q => !q.dead && q.y0 < y + 3 && q.y1 > y + .8)) f = k * .1; return f; };
      // how deep the room can go before it meets an outside wall or another room
      let D = 3.3; for (const a of [-hw + .3, 0, hw - .3]) for (const o of [.8, 1.6, 2.4, 3.3, 3.8]) { if (o > D + .4) break; const p = at(a, -.3), q = at(a, -o); City.near(p[0], p[1], s => { const r = [q[0] - p[0], q[1] - p[1]], e = [s[2] - s[0], s[3] - s[1]], k = r[0] * e[1] - r[1] * e[0]; if (Math.abs(k) < 1e-6) return; const u = ((s[0] - p[0]) * e[1] - (s[1] - p[1]) * e[0]) / k, v = ((s[0] - p[0]) * r[1] - (s[1] - p[1]) * r[0]) / k; if (u > 0 && u < 1 && v > 0 && v < 1) D = Math.min(D, .3 + u * (o - .3) - .25); }); }
      for (const r of rooms) while (D > .5 && [-hw + .1, -hw / 2, 0, hw / 2, hw - .1].some(a => [.5, D * .5, D].some(o => { const p = at(a, -o), dx = p[0] - r.x, dz = p[1] - r.z, u = dx * r.tx + dz * r.tz, v = -(dx * r.nx + dz * r.nz); return Math.abs(u) < r.hw && v > 0 && v < r.D; }))) D -= .4;
      const open = panel.length && D > .55 && [0, .1, -.1, .2, -.2, .3, -.3, .4, -.4, .5, -.5, .6, -.6, -.7, -.8, -.9, -1, -1.1, -1.2].reduce((a, k) => a + walls.cut(x + nx * k, z + nz * k, nx, nz, hw - .03, y + low - 1, y + Hs - .03), 0) > w * .72, fwd = open ? 0 : ahead(), O = open ? 0 : .42 + fwd; if (!open) D = .34; const R = open ? Math.min(small ? .5 : 1.05, D - .15) : .22; rooms.push({ x, z, nx, nz, tx, tz, hw, D });
      const wallC = panel.length ? (q => [0, 1, 2].map(i => q.B.c.a[q.k * 4 + i]))(panel[0]) : shade(H('#b5afa4'), 1);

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
      // name panel facing the street, centred on a; returns its height
      const sign = (a, u, o, maxW, maxH, back = bg) => { if (!name) return 0; if (!X) { const uv = addText(name, back, fg); if (!uv) return 0; const s = Math.min(maxW, maxH * 8); pic('text', a - s / 2, a + s / 2, u - s / 16, u + s / 16, o, uv); return s / 8; } const c = letters(name, back, fg, K[5], K[6]); if (!c) return 0; const t = Math.min(maxH, maxW / c.r); pic(TX, a - t * c.r / 2, a + t * c.r / 2, u - t / 2, u + t / 2, o, c.uv); return t; };
      const glass = (a0, a1, u0, u1, o) => { if (X) quad('text2glass', P(a0, u0, o + O), P(a1, u0, o + O), P(a1, u1, o + O), P(a0, u1, o + O), WHITE); };

      const vac = kind === 'vacant', dark = status === 2 || vac, lit = dark ? .40 : .88, papered = vac && !chance(11, .3), C = i => shade(H(room[i]), lit), pier = small ? .16 : .3, sill = small ? .1 : { gym: .12, bank: .3, market: .55, gallery: .22, bar: .8, club: 1, shop: .4, salon: .4 }[kind] || .5, door = 2.25, bar = head - (head > 2.85 ? .5 : 0);
      // piers, sign band, cornice
      const pc_ = small ? shade(wallC, .92) : frame;
      for (const s of [-1, 1]) box('plain', s < 0 ? -hw : hw - pier, s < 0 ? -hw + pier : hw, low, head + .02, open ? -.12 : -1.9, .07, pc_, 'flr');
      box('plain', -hw, hw, head, Hs, open ? -.12 : -1.9, .13, vac && !name ? shade(H(K[0]), .95) : H(bg), open ? 'flrb' : 'flrtb'); if (!small) box('plain', -hw - .03, hw + .03, Hs - .02, Hs + .07, -.02, .21, frame, 'flrtb');

      let fr = null;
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
        const L = -hw + pier, Rr = hw - pier, dl = Math.max(L, da - dw / 2), dr = Math.min(Rr, da + dw / 2), g0 = -.055, m = .028, mullion = a => box('plain', a - m, a + m, sill, head, -.1, .03, frame, 'flr');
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
        const od = -R, two = dr - dl > 1.5, leafC = chance(5, .3) && !vac ? shade(H(K[4]), 1.1) : frame; box('plain', dl, dr, door, door + .07, od - .04, od + .05, frame, 'ftb'); glass(dl, dr, door + .07, head - .03, od + .01); if (papered && X) pic(TX, dl, dr, .1, head - .03, od - .03, PIC.paper);
        const leaf = (a0, a1, hinge) => { const st = .085; box('plain', a0, a0 + st, .03, door, od - .02, od + .025, leafC, 'fr'); box('plain', a1 - st, a1, .03, door, od - .02, od + .025, leafC, 'fl'); box('plain', a0 + st, a1 - st, .03, .27, od - .02, od + .025, leafC, 'ft'); box('plain', a0 + st, a1 - st, door - .11, door, od - .02, od + .025, leafC, 'fb'); glass(a0 + st, a1 - st, .27, door - .11, od + .005); const ha = hinge < 0 ? a1 - .06 : a0 + .06; box('plain', ha - .016, ha + .016, .85, 1.3, od + .05, od + .08, H('#c3c5c4'), 'flrt'); };
        if (two) { leaf(dl + .035, (dl + dr) / 2 - .004, -1); leaf((dl + dr) / 2 + .004, dr - .035, 1); } else leaf(dl + .035, dr - .035, side || 1);
        if (X && !dark && (kind === 'cafe' || kind === 'restaurant' || kind === 'bar') && chance(17, .5)) pic(TX, (dl + dr) / 2 + (two ? -.62 : -.17), (dl + dr) / 2 + (two ? -.28 : .17), 1.42, 1.76, od + .03, PIC.menu);
        // number over the door
        if (num && X && /^\d/.test(num) && !vac) { const T = [...num].filter(t => PIC.digits[t]), t = .15, q = t * .647; T.forEach((v, i) => pic(TX, (dl + dr) / 2 + (i - T.length / 2) * q, (dl + dr) / 2 + (i + 1 - T.length / 2) * q, door + .1, door + .1 + t, od + .03, PIC.digits[v])); }

        // ---------- things in the room, only where there is depth to show them
        if (open && !papered && !dark && D > 1.6) {
          const lamp = (a, o, u) => { box(IN, a - .006, a + .006, u + .2, rt, o - .006, o + .006, [40, 34, 28], 'f'); box(IN, a - .13, a + .13, u, u + .2, o - .1, o + .1, [255, 226, 170], 'flrb'); }, seat = (a, o) => { box(IN, a - .36, a + .36, .7, .74, o - .32, o + .32, [146, 104, 66], 'ft'); box(IN, a - .03, a + .03, 0, .7, o - .03, o + .03, [40, 34, 30], 'f'); for (const s of [-.62, .62]) { box(IN, a + s - .18, a + s + .18, .42, .47, o - .18, o + .18, [88, 60, 40], 'ftlr'); box(IN, a + s * 1.28 - .02, a + s * 1.28 + .02, .42, .88, o - .18, o + .18, [78, 52, 34], 'flr'); } };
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
      if (name && !canopy) { const wide = kind === 'market' || kind === 'garage' || kind === 'gym' || kind === 'club'; if (small) sign(0, (head + Hs) / 2, .134, w - .3, .2); else if (chance(23, .3) && !wide && sc < 0) { const c = Math.min(w * .7, 4.6); box('plain', -c / 2, c / 2, head + .06, Hs - .07, .13, .19, shade(H(bg), .7), 'lrtb'); box('plain', -c / 2, c / 2, head + .06, Hs - .07, .18, .19, H(bg), 'f'); sign(0, (head + Hs) / 2, .194, c - .14, fh - .14); for (const s of [-.3, .3]) { const a = c * s; cyl(B('plain'), P(a, Hs + .05, .15 + O), P(a, Hs + .26, .42 + O), .013, .013, 4, H('#1b1d1f'), false); cyl(B('plain'), P(a, Hs + .28, .42 + O), P(a, Hs + .12, .5 + O), .035, .1, 7, H('#1b1d1f'), false); } } else sign(0, (head + Hs) / 2, .134, w * (wide ? .88 : .82), Math.min(fh - .06, wide ? .72 : .62)); }
      if (canopy) { const c = Math.min(w, 4.4) / 2, o1 = reach(1.6) ? 1.5 : .9; box('plain', -c, c, 2.95 > head ? head - .28 : 2.75, 2.95 > head ? head : 3.07, 0, o1, H(bg), 'flrtb'); const u = (2.95 > head ? head - .14 : 2.91); sign(0, u, o1 + .004, c * 1.8, .25); }
      // awning: canvas on a pipe frame with a loose valance
      const wants = !small && !portal && !canopy && !vac && kind !== 'club' && kind !== 'bank' && kind !== 'gym' && kind !== 'gallery' && (aw >= 0 || chance(29, kind === 'cafe' || kind === 'restaurant' ? .55 : kind === 'market' ? .6 : .22)); let hasAwn = 0;
      if (wants && head > 2.72) { const de = reach(1.15) ? 1.1 : reach(.8) ? .75 : 0; if (de) {
        hasAwn = de; const a0 = -hw + .06, a1 = hw - .06, ua = head - .03, uf = Math.max(2.42, ua - .42 - de * .18), v = .2, col = aw >= 0 ? hex(aw) : H(K[4]), stripe = kind === 'cafe' && chance(31, .4) ? H('#e9e2d2') : null, n = stripe ? Math.round((a1 - a0) / .42) | 1 : 1, T = 'two', oo = .1 + O, of = de + O;
        for (let i = 0; i < n; i++) { const p = a0 + (a1 - a0) * i / n, q = a0 + (a1 - a0) * (i + 1) / n, c = stripe && i % 2 ? stripe : col; B(T).quad(P(p, uf, of), P(q, uf, of), P(q, ua, oo), P(p, ua, oo), c); B(T).quad(P(p, uf - v, of + .01), P(q, uf - v, of + .01), P(q, uf, of), P(p, uf, of), shade(c, .9)); }
        for (const [a, s] of [[a0, 1], [a1, -1]]) { B(T).quad(P(a, uf, oo), P(a, uf, of), P(a, uf, of), P(a, ua, oo), shade(col, .8)); B(T).quad(P(a, uf - v, oo), P(a, uf - v, of), P(a, uf, of), P(a, uf, oo), shade(col, .84)); const b = a + s * .05; cyl(B('plain'), P(b, uf - .02, oo - .05), P(b, uf - .02, of - .02), .014, .014, 4, H('#9ea3a5'), false); }
        cyl(B('plain'), P(a0, uf - .02, of - .03), P(a1, uf - .02, of - .03), .014, .014, 4, H('#9ea3a5'), false);
      } }
      // hanging sign on a bracket
      if (name && X && !small && !portal && !canopy && (chance(37, .5) || kind === 'bar') && !/^(market|bank|club|vacant)$/.test(kind)) { const s = side > 0 ? -1 : 1, a = s * (hw - .16), c = plate(name, bg, fg, K[5], K[6]); if (c && walls.find(x, z, nx, nz, hw).some(q => q.y1 > y + Hs + .9) && clear(a, .6, .9) && reach(.9)) { const t = .6, o0 = .22 + O, o1 = o0 + t * c.r, u0 = Math.max(Hs + .16, 2.9), u1 = u0 + t, b = B('text2'), e = .03; b.quad(P(a + e, u0, o1), P(a + e, u0, o0), P(a + e, u1, o0), P(a + e, u1, o1), WHITE, c.uv); b.quad(P(a - e, u0, o0), P(a - e, u0, o1), P(a - e, u1, o1), P(a - e, u1, o0), WHITE, c.uv); box('plain', a - e, a + e, u0, u1, o0 - O, o1 - O, shade(H(bg), .8), 'ftbk'); box('plain', a - .015, a + .015, u1 + .03, u1 + .06, .0, o1 - O, H('#1c1e20'), 'flrtb'); } }
      // tall upright sign for hotels and clubs with wall above
      if ((canopy || kind === 'club') && X && name && walls.find(x, z, nx, nz, .5).some(q => q.y1 > y + 7.6)) { const c = letters(name, bg, fg, K[5], K[6]), a = hw - .3, t = .5; if (c) { const len = Math.min(3.4, t * c.r), t2 = len / c.r, o0 = .3 + O, o1 = o0 + t2, u0 = Hs + .3, u1 = u0 + len, b = B('text2'), e = .06; b.quad(P(a + e, u1, o1), P(a + e, u0, o1), P(a + e, u0, o0), P(a + e, u1, o0), WHITE, c.uv); b.quad(P(a - e, u1, o0), P(a - e, u0, o0), P(a - e, u0, o1), P(a - e, u1, o1), WHITE, c.uv); box('plain', a - e, a + e, u0, u1, o0 - O, o1 - O, shade(H(bg), .8), 'ftbk'); for (const u of [u0 + .3, u1 - .3]) box('plain', a - .02, a + .02, u, u + .04, 0, o0 - O, H('#1c1e20'), 'lrt'); } }

      // ---------- on the pavement, always within 1.3 m of the wall
      const deep = [-hw, 0, hw].every(a => City.surf(...at(a, 2.7)) === 1), put = (a, o, r) => deep && clear(a, o, r + .5) && !SIGN.some(s => { const p = at(a, o); return Math.hypot(s[0] - p[0], s[1] - p[1]) < r + .3; }), solid = (a, o, r) => addPost(...at(a, o), r);
      const G = (a, o) => gr(a, o) - y;
      if (terrace) { const zone = [[-hw + .5, da - dw / 2 - .35], [da + dw / 2 + .35, hw - .5]], steel = H('#3a3d40'), wood = H('#8a6744'); let n = 0; for (const [p, q] of zone) for (let a = p + .85; a + .8 < q && n < 3; a += 2.05) { if (!put(a, .75, .8)) continue; n++; const u = G(a, .75), T = B('plain'), Q = (b, v, o) => P(a + b, u + v, .75 + o + O * .6); cyl(T, Q(0, .71, 0), Q(0, .74, 0), .33, .33, 10, wood); cyl(T, Q(0, .02, 0), Q(0, .71, 0), .025, .025, 5, steel, false); cyl(T, Q(0, 0, 0), Q(0, .025, 0), .21, .2, 8, steel);
          for (const s of [-1, 1]) { const c = s * .68, K2 = (b0, b1, v0, v1, o0, o1, cc, f) => box('plain', a + b0, a + b1, u + v0, u + v1, .75 + o0 - O * .4, .75 + o1 - O * .4, cc, f); K2(c - .19, c + .19, .43, .455, -.19, .19, wood, 'flrtb'); K2(s > 0 ? c + .17 : c - .19, s > 0 ? c + .19 : c - .17, .62, .84, -.19, .19, wood, 'flrtk'); for (const b of [-.17, .17]) for (const o of [-.17, .17]) cyl(T, Q(c + b, 0, o), Q(c + b, b * s > 0 ? .84 : .44, o), .011, .011, 3, steel, false); } solid(a, .75, .4); } }
      if (!dark && status === 0 && (kind === 'cafe' || kind === 'restaurant' || kind === 'salon' || kind === 'shop' || kind === 'bar') && X && chance(41, .34)) { const a = da + (side || 1) * -(dw / 2 + .95), o = 1.15; if (Math.abs(a) < hw - .2 && put(a, o, .4) && !terrace) { const u = G(a, o), t = [.27, .95], B2 = B('text2'), c = -.24, p = (b, v, q) => P(a + b, u + v, o + q); // boards lean together, faces look up and down the street
          for (const s of [1, -1]) { const q = [p(s * .24, 0, s * .27), p(s * .24, 0, -s * .27), p(s * .03, .95, -s * .27), p(s * .03, .95, s * .27)]; B2.quad(...q, WHITE, PIC.chalk); } B('two').quad(p(.24, 0, .27), p(-.24, 0, .27), p(-.03, .95, .27), p(.03, .95, .27), [70, 52, 36]); solid(a, o, .22); } }
      if (!dark && !portal && (kind === 'hotel' || kind === 'bank' || kind === 'restaurant' || kind === 'cafe' || kind === 'salon' || small) && chance(43, small ? .3 : .4) && !terrace) for (const s of [-1, 1]) { const a = da + s * (dw / 2 + .34), o = .32; if (Math.abs(a) > hw + .3 || !put(a, o, .3)) continue; const u = G(a, o), T = B('plain'), Q = v => P(a, u + v, o + O), pot = chance(47, .5) ? H('#4a4d4f') : H('#8d5a41'), gn = shade(H('#5a7443'), .85 + (id % 5) * .07); cyl(T, Q(-.05), Q(.44), .15, .2, 8, pot, false); cyl(T, Q(.4), Q(.41), .18, .18, 8, H('#4a3b2c')); cyl(T, Q(.42), Q(.56), .13, .225, 9, shade(gn, .72), false); cyl(T, Q(.56), Q(.7), .225, .245, 9, shade(gn, .88), false); cyl(T, Q(.7), Q(.85), .245, .19, 9, gn, false); cyl(T, Q(.85), Q(.95), .19, .07, 9, shade(gn, 1.14)); solid(a, o, .2); }

      if (fr) { fr.aw = hasAwn; } if (!open) shut.push((name || num || kind) + ' ' + O.toFixed(1));
      const p = at(da, 0); City.shops.push({ x: p[0], z: p[1], nx, nz, name: kind === 'vacant' ? '' : name, kind, num, status, y, w });
    }
    sheet = Tex.tex(cv, null, { clamp: 1, name: 'signs' }); cv = g = null; // straight to the graphics chip, so that this 17 MB canvas is gone before the plants are painted
    Shops.stats = { tris: count() - base, shops: d.shops.length, atlas: Math.round((rowY - TEXT_TOP) / (S - TEXT_TOP) * 100) + '%', lost, snapped, heroSigns, shut: shut.join('; '), ms: Math.round(performance.now() - t0) };
  };
}
