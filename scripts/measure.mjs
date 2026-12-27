// How wide a word is, without a browser: reads the game's own typefaces (media/fonts/*.woff2). Enough for what the city's builders ask while they letter signs: widths with
// kerning and letter spacing, and the height of a capital. scripts/crate.mjs works the city out with it. Safari and Chrome come to the same widths but for their own rounding.
//
//   const context = measurer(folder)    context() is a 2D context that can do nothing but measureText (font, letterSpacing, save and restore are heeded)
import { brotliDecompressSync } from 'node:zlib';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const TAGS = 'cmap head hhea hmtx maxp name OS/2 post cvt  fpgm glyf loca prep CFF  VORG EBDT EBLC gasp hdmx kern LTSH PCLT VDMX vhea vmtx BASE GDEF GPOS GSUB EBSC JSTF MATH CBDT CBLC COLR CPAL SVG  sbix acnt avar bdat bloc bsln cvar fdsc feat fmtx fvar gvar hsty just lcar mort morx opbd prop trak Zapf Silf Glat Gloc Feat Sill'.match(/.{4} ?/g).map(t => t.slice(0, 4));

// the tables of a woff2 file. glyf, loca and hmtx may be transformed; only hmtx is needed of those
function tables(b) {
  const count = b.readUInt16BE(12), out = {}; let p = 48;
  const base128 = () => { let v = 0; for (let i = 0; i < 5; i++) { const c = b[p++]; v = v * 128 + (c & 127); if (!(c & 128)) return v; } throw new Error('not a woff2 number'); };
  const L = [];
  for (let i = 0; i < count; i++) {
    const flags = b[p++], tag = (flags & 63) === 63 ? b.toString('latin1', p, p += 4) : TAGS[flags & 63], way = flags >> 6, size = base128();
    const moved = /glyf|loca/.test(tag) ? way !== 3 : way !== 0;
    L.push({ tag, moved, size: moved ? base128() : size });
  }
  const all = brotliDecompressSync(b.subarray(p, p + b.readUInt32BE(20))); let at = 0;
  for (const t of L) { out[t.tag] = { data: all.subarray(at, at + t.size), moved: t.moved }; at += t.size; }
  return out;
}

function face(file) {
  const T = tables(readFileSync(file)), em = T.head.data.readUInt16BE(18), glyphs = T.maxp.data.readUInt16BE(4), long = T.hhea.data.readUInt16BE(34), wide = new Uint16Array(glyphs);
  { const { data, moved } = T.hmtx; for (let i = 0; i < glyphs; i++) { const k = Math.min(i, long - 1); wide[i] = moved ? data.readUInt16BE(1 + k * 2) : data.readUInt16BE(k * 4); } }
  // letter -> glyph: the table for Unicode, format 4 or 12
  const map = new Map(), c = T.cmap.data; let sub = -1;
  for (let i = 0; i < c.readUInt16BE(2); i++) { const o = c.readUInt32BE(8 + i * 8); if (c.readUInt16BE(o) === 12 || c.readUInt16BE(o) === 4 && sub < 0) sub = o; }
  if (c.readUInt16BE(sub) === 12) for (let i = 0; i < c.readUInt32BE(sub + 12); i++) { const o = sub + 16 + i * 12, a = c.readUInt32BE(o); for (let k = a; k <= c.readUInt32BE(o + 4); k++) map.set(k, c.readUInt32BE(o + 8) + k - a); }
  else { const n = c.readUInt16BE(sub + 6) / 2; for (let i = 0; i < n; i++) { const o = sub + 14 + i * 2, last = c.readUInt16BE(o), a = c.readUInt16BE(o + n * 2 + 2), d = c.readInt16BE(o + n * 4 + 2), r = o + n * 6 + 2, ro = c.readUInt16BE(r); for (let k = a; k <= last && k < 65535; k++) { let g = ro ? c.readUInt16BE(r + ro + (k - a) * 2) : k; if (g || !ro) g = g + d & 65535; if (g) map.set(k, g); } } }
  return { em, wide, cap: top(T.glyf.data, map.get(72)) / em, map, kern: kerning(T.GPOS && T.GPOS.data) };
}

// the highest point of one glyph, from the outlines as woff2 stores them: every glyph before it must be walked over
function top(b, want) {
  const size = i => b.readUInt32BE(8 + i * 4), at = [36]; for (let i = 0; i < 6; i++) at.push(at[i] + size(i));
  let [contours, points, flags, glyph, parts] = at; const short = () => { const c = b[glyph++]; if (c === 253) return b.readUInt16BE((glyph += 2) - 2); return c === 255 ? b[glyph++] + 253 : c === 254 ? b[glyph++] + 506 : c; }, count = () => { const c = b[points++]; if (c === 253) return b.readUInt16BE((points += 2) - 2); return c === 255 ? b[points++] + 253 : c === 254 ? b[points++] + 506 : c; };
  for (let i = 0; i <= want; i++) {
    const n = b.readInt16BE(contours); contours += 2; let y = 0, high = -Infinity; if (!n) continue;
    if (n < 0) { let more = true, code = false; while (more) { const f = b.readUInt16BE(parts); parts += 4 + (f & 1 ? 4 : 2) + (f & 8 ? 2 : f & 64 ? 4 : f & 128 ? 8 : 0); more = !!(f & 32); code = code || !!(f & 256); } if (code) short(); continue; }
    let all = 0; for (let k = 0; k < n; k++) all += count();
    for (let k = 0; k < all; k++) {
      const f = b[flags++] & 127, sign = (g, v) => g & 1 ? v : -v, q = glyph;
      if (f < 84) { glyph++; y += f < 10 ? sign(f, ((f & 14) << 7) + b[q]) : f < 20 ? 0 : sign(f >> 1, 1 + ((f - 20 & 12) << 2) + (b[q] & 15)); }
      else if (f < 120) { glyph += 2; y += sign(f >> 1, 1 + ((f - 84) % 12 >> 2 << 8) + b[q + 1]); }
      else if (f < 124) { glyph += 3; y += sign(f >> 1, ((b[q + 1] & 15) << 8) + b[q + 2]); }
      else { glyph += 4; y += sign(f >> 1, (b[q + 2] << 8) + b[q + 3]); }
      high = Math.max(high, y);
    }
    if (i === want) return high; short();
  }
  throw new Error('measure.mjs: no outline for the capital');
}

// pairs of glyphs that stand closer or further apart: lookups of the feature 'kern', in their order; in each the first table that knows the pair counts
function kerning(g) {
  if (!g) return () => 0;
  const u = o => g.readUInt16BE(o), feats = u(6), looks = u(8), wanted = new Set();
  for (let i = 0; i < u(feats); i++) { const r = feats + 2 + i * 6; if (g.toString('latin1', r, r + 4) !== 'kern') continue; const f = feats + u(r + 4); for (let k = 0; k < u(f + 2); k++) wanted.add(u(f + 4 + k * 2)); }
  const cover = o => { const m = new Map(); if (u(o) === 1) for (let i = 0; i < u(o + 2); i++) m.set(u(o + 4 + i * 2), i); else for (let i = 0; i < u(o + 2); i++) { const r = o + 4 + i * 6; for (let k = u(r); k <= u(r + 2); k++) m.set(k, u(r + 4) + k - u(r)); } return m; };
  const classes = o => { const m = new Map(); if (u(o) === 1) for (let i = 0; i < u(o + 4); i++) m.set(u(o + 2) + i, u(o + 6 + i * 2)); else for (let i = 0; i < u(o + 2); i++) { const r = o + 4 + i * 6; for (let k = u(r); k <= u(r + 2); k++) m.set(k, u(r + 4)); } return m; };
  const bits = v => { let n = 0; for (; v; v &= v - 1) n++; return n; }, step = v => v & 4 ? bits(v & 3) : -1; // where the change of the advance stands among the numbers of a pair
  const list = [...wanted].sort((a, b) => a - b).map(k => {
    const l = looks + u(looks + 2 + k * 2), S = [];
    for (let i = 0; i < u(l + 4); i++) {
      let o = l + u(l + 6 + i * 2), kind = u(l); if (kind === 9) { kind = u(o + 2); o += g.readUInt32BE(o + 4); } if (kind !== 2) continue;
      const C = cover(o + u(o + 2)), f1 = u(o + 4), f2 = u(o + 6), size = (bits(f1) + bits(f2)) * 2, at = step(f1);
      if (u(o) === 1) { const M = new Map(); for (const [a, i] of C) { const s = o + u(o + 10 + i * 2); for (let k = 0; k < u(s); k++) { const r = s + 2 + k * (2 + size); M.set(a * 65536 + u(r), at < 0 ? 0 : g.readInt16BE(r + 2 + at * 2)); } } S.push((a, b) => M.get(a * 65536 + b)); }
      else { const A = classes(o + u(o + 8)), B = classes(o + u(o + 10)), n2 = u(o + 14); S.push((a, b) => C.has(a) ? at < 0 ? 0 : g.readInt16BE(o + 16 + ((A.get(a) || 0) * n2 + (B.get(b) || 0)) * size + at * 2) : undefined); }
    }
    return S;
  });
  return (a, b) => { let v = 0; for (const S of list) for (const f of S) { const w = f(a, b); if (w !== undefined) { v += w; break; } } return v; };
}

export function measurer(folder) {
  const FILES = readdirSync(folder).filter(f => f.endsWith('.woff2')), faces = new Map(), missing = new Set();
  // the file for a family as src/type.js names it: "Libre Caslon Text" is libre-caslon, "Overpass" at 800 is overpass-800
  const find = (family, weight) => { const k = family + weight; if (!faces.has(k)) { const name = family.toLowerCase().replace(/ text$/, '').replace(/ /g, '-'), f = FILES.find(f => f === `${name}-${weight}.woff2`) || FILES.find(f => f === name + '.woff2') || FILES.filter(f => f.startsWith(name + '-')).sort((a, b) => Math.abs(parseInt(a.slice(name.length + 1)) - weight) - Math.abs(parseInt(b.slice(name.length + 1)) - weight))[0]; faces.set(k, f ? face(join(folder, f)) : null); } return faces.get(k); };
  const measure = (font, spacing, text) => {
    const m = /^(?:(normal|bold|\d+) )?([\d.]+)px (.+)$/.exec(font); if (!m) throw new Error('measure.mjs: a font it cannot read: ' + font);
    const weight = m[1] === 'bold' ? 700 : +m[1] || 400, px = +m[2], F = m[3].split(',').map(f => find(f.trim().replace(/^"|"$/g, ''), weight)).filter(Boolean); if (!F.length) { missing.add(font); return { width: String(text).length * px * .55, actualBoundingBoxAscent: px * .7 }; }
    let w = 0, last = -1, lastF = null, n = 0; for (const ch of String(text)) { const k = ch.codePointAt(0), f = F.find(f => f.map.has(k)); n++; if (!f) { missing.add(ch); w += px * .55; last = -1; continue; } const g = f.map.get(k); w += (f.wide[g] + (f === lastF && last >= 0 ? f.kern(last, g) : 0)) / f.em * px; last = g; lastF = f; }
    return { width: w + n * (parseFloat(spacing) || 0), actualBoundingBoxAscent: F[0].cap * px };
  };
  const context = () => { const stack = [], g = { font: '10px sans-serif', letterSpacing: '0px', globalAlpha: 1, lineWidth: 1, wordSpacing: '0px', save() { stack.push([g.font, g.letterSpacing, g.globalAlpha, g.lineWidth]); }, restore() { if (stack.length) [g.font, g.letterSpacing, g.globalAlpha, g.lineWidth] = stack.pop(); }, measureText: t => measure(g.font, g.letterSpacing, t) }; return g; };
  return Object.assign(context, { measure, missing });
}
