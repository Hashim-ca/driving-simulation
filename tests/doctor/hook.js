// Put into the page before anything else: the same dice every time, and a tally of what goes to WebGL.
(() => {
  let dice = 11;
  window.SEED = () => { dice = 11; };
  Math.random = () => (dice = dice * 16807 % 2147483647) / 2147483647;

  const gl = WebGL2RenderingContext.prototype;
  const tally = window.TALLY = { draws: 0, triangles: 0, programs: 0, textures: new Map(), buffers: new Map(), targets: new Map() };
  // bytes a pixel by internal format; anything unknown counts as four
  const BYTES = {
    0x8051: 3, 0x8C41: 3, 0x881A: 8, 0x881B: 6, 0x8814: 16, 0x8815: 12, 0x8229: 1, 0x822B: 2, 0x822D: 2, 0x8230: 8, 0x81A5: 2, 0x8CAD: 8,
    0x1907: 3, 0x1909: 1, 0x1906: 1, 0x8D62: 2, 0x8056: 2, 0x8057: 2, 0x8D70: 16, 0x8D76: 8,
  };
  const size = f => BYTES[f] || 4;
  const before = (name, note) => {
    const real = gl[name];
    gl[name] = function (...args) { note(args); return real.apply(this, args); };
  };

  let unit = 0, target = null;
  const bound = {}, buffers = {};
  const CUBE = 0x8513, plain = t => t >= 0x8515 && t <= 0x851A ? CUBE : t;
  const put = (kind, part, bytes, what) => {
    const texture = bound[unit + '_' + plain(kind)];
    if (!texture) return;
    if (!tally.textures.has(texture)) tally.textures.set(texture, new Map());
    tally.textures.get(texture).set(part, [bytes, what]);
  };
  const levels = (n, f, w, h, layers) => {
    let sum = 0;
    for (let i = 0; i < n; i++) sum += Math.max(1, w >> i) * Math.max(1, h >> i) * layers * size(f);
    return sum;
  };
  before('activeTexture', a => { unit = a[0]; });
  before('bindTexture', a => { bound[unit + '_' + a[0]] = a[1]; });
  before('texStorage2D', a => put(a[0], 'all', levels(a[1], a[2], a[3], a[4], a[0] === CUBE ? 6 : 1), `${a[2].toString(16)} ${a[3]}x${a[4]}`));
  before('texStorage3D', a => put(a[0], 'all', levels(a[1], a[2], a[3], a[4], a[5]), `${a[2].toString(16)} ${a[3]}x${a[4]}x${a[5]}`));
  before('texImage2D', a => {
    const source = a[5], w = a.length > 6 ? a[3] : source ? source.videoWidth || source.width : 0, h = a.length > 6 ? a[4] : source ? source.videoHeight || source.height : 0;
    put(a[0], a[0] + '_' + a[1], w * h * size(a[2]), `${a[2].toString(16)} ${w}x${h}`);
  });
  before('generateMipmap', a => {
    const parts = tally.textures.get(bound[unit + '_' + a[0]]);
    if (!parts || parts.has('all') || parts.has(a[0] + '_1')) return;
    let sum = 0;
    for (const [bytes] of parts.values()) sum += bytes;
    parts.set('smaller ones', [sum / 3, '']);
  });
  before('deleteTexture', a => tally.textures.delete(a[0]));
  before('bindBuffer', a => { buffers[a[0]] = a[1]; });
  before('bufferData', a => { if (buffers[a[0]]) tally.buffers.set(buffers[a[0]], typeof a[1] === 'number' ? a[1] : a[1] ? a[1].byteLength : 0); });
  before('deleteBuffer', a => tally.buffers.delete(a[0]));
  before('bindRenderbuffer', a => { target = a[1]; });
  before('renderbufferStorage', a => tally.targets.set(target, a[2] * a[3] * size(a[1])));
  before('renderbufferStorageMultisample', a => tally.targets.set(target, a[1] * a[3] * a[4] * size(a[2])));
  before('deleteRenderbuffer', a => tally.targets.delete(a[0]));
  before('linkProgram', () => { tally.programs++; });

  const TRIANGLES = 4, STRIP = 5, FAN = 6;
  const draw = (mode, count, copies) => {
    tally.draws++;
    tally.triangles += (mode === TRIANGLES ? count / 3 : mode === STRIP || mode === FAN ? count - 2 : 0) * copies;
  };
  before('drawElements', a => draw(a[0], a[1], 1));
  before('drawArrays', a => draw(a[0], a[2], 1));
  before('drawElementsInstanced', a => draw(a[0], a[1], a[4]));
  before('drawArraysInstanced', a => draw(a[0], a[2], a[3]));

  tally.memory = () => {
    const add = m => { let s = 0; for (const v of m.values()) s += v; return s; };
    const list = [];
    for (const parts of tally.textures.values()) {
      let sum = 0, what = '';
      for (const [bytes, name] of parts.values()) { sum += bytes; what = what || name; }
      list.push([sum, what]);
    }
    list.sort((a, b) => b[0] - a[0]);
    return {
      textures: list.reduce((s, t) => s + t[0], 0), buffers: add(tally.buffers), targets: add(tally.targets),
      count: [list.length, tally.buffers.size, tally.programs], biggest: list.slice(0, 40),
    };
  };
})();
