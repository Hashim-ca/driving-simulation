// Resolve: works out the #include and #if lines of a shader before the engine does.
//
//   Resolve.attach(device)          once, before the first shader is made
//   Resolve.text(source, includes)  the text without them, or null if it holds something this file does not know
//
// The engine does the same, but copies the whole text after every such line: for the game's hundred shaders 640 MB of strings within a few seconds, at the very moment when a
// phone is shortest of memory. Here the text is read once from top to bottom. The engine still goes over the result (names for array sizes, attributes, empty lines) and finds
// nothing left to copy. If a text is not understood it is left as it was, and the engine does the work.
const Resolve = {}; if (typeof window !== 'undefined') window.Resolve = Resolve;
{
  const bare = s => s.replace(/\/\*[\s\S]*?\*\/|([^\\:]|^)\/\/.*$/gm, '$1'), LINE = /^[ \t]*#(ifn?def|if|endif|else|elif|define|undef|extension|include)\b[ \t]*(.*?)[ \t]*$/, give = m => { throw new Error(m); };
  // conditions as the engine reads them: numbers and names are compared as text, and a name alone asks whether it is defined at all, whatever its value
  function atom(e, D) {
    e = e.trim(); if (e === 'true' || e === 'false') return e === 'true'; if (/^\d+(\.\d+)?$/.test(e)) return parseFloat(e) !== 0; const m = /^([a-z_]\w*)\s*(==|!=|<=|>=|<|>)\s*(\w+)$/i.exec(e); if (!m) return /^\w+$/.test(e) ? D.has(e) : give('condition ' + e);
    const a = D.get(m[1]) ?? m[1], b = D.get(m[3]) ?? m[3]; return m[2] === '==' ? a === b : m[2] === '!=' ? a !== b : m[2] === '<' ? a < b : m[2] === '<=' ? a <= b : m[2] === '>' ? a > b : a >= b;
  }
  const plain = (e, D) => e.split('||').some(p => p.split('&&').every(q => atom(q, D)));
  function holds(e, D) { if (/[+\-]/.test(e)) give('condition ' + e); e = e.replace(/(!?)defined\(([\w]+)\)/g, (_, no, n) => D.has(n) !== !!no ? 'true' : 'false'); for (let m; (m = /\(([^()]*)\)/.exec(e));) e = e.slice(0, m.index) + (plain(m[1], D) ? 'true' : 'false') + e.slice(m.index + m[0].length); return plain(e, D); }
  Resolve.text = (source, includes) => {
    const out = [], D = new Map(), put = new Map(), open = []; let on = true; // open: the #if lines we are inside of; on: whether all of them hold
    const read = text => { for (const line of text.split(/\r?\n/)) {
      const m = line.includes('#') && LINE.exec(line); if (!m) { if (on) out.push(line); continue; } const [, word, rest] = m;
      if (word === 'if' || word === 'ifdef' || word === 'ifndef') { const now = on && holds(rest, D) !== (word === 'ifndef'); open.push({ was: on, any: now }); on = now; continue; }
      if (word === 'endif' || word === 'else' || word === 'elif') { const o = open[open.length - 1] || give('no #if'); if (word === 'endif') { on = open.pop().was; continue; } on = o.was && !o.any && (word === 'else' || holds(rest, D)); o.any = o.any || on; continue; }
      if (!on) continue;
      if (word === 'include') { const i = /^"([\w-]+)(?:\s*,\s*([\w-]+))?"$/.exec(rest) || give('include ' + rest); let t = includes && includes.get(i[1]); if (t === undefined) give('no ' + i[1]); t = bare(t); if (i[2]) { const n = parseFloat(D.get(i[2])); if (!Number.isInteger(n)) give('count ' + i[2]); let s = ''; for (let k = 0; k < n; k++) s += t.replace(/\{i\}/g, k); t = s; } read(t); continue; }
      if (word === 'define') { const n = (/^\{?[\w-]+\}?/.exec(rest) || give('define ' + rest))[0], v = rest.slice(n.length).trim() || 'true'; if (n[0] === '{') { put.set(n, v); continue; } D.set(n, v); } else if (word === 'undef') D.delete(rest); else if (word === 'extension') D.set(/^[\w-]+/.exec(rest)[0], 'true');
      out.push(line);
    } };
    try { read(bare(source)); if (open.length) give('open #if'); } catch (e) { return null; }
    if (!put.size) return out.join('\n'); return out.map(l => { if (!l.includes('{') || l.includes('#')) return l; for (const [k, v] of put) if (l.includes(k)) l = l.split(k).join(v); return l; }).join('\n');
  };
  // The colour of a corner is read inside the triangle, never beside it: at the rim of a triangle the chip takes it at the middle of the pixel, which for a strip thinner than a pixel lies far outside,
  // and a colour that falls off towards one side is carried on below zero there: black dashes along pipes and corners that jump from picture to picture, white ones on the other side
  // Not where a shader brings its own (vSafe, light.js): a pane of 'plain' measures by how its corner colours change from pixel to pixel, and that must run on evenly past the rim
  const inside = i => { if (!i || (i.get('litUserDeclarationPS') || '').includes('vSafe')) return; for (const k of ['varyingsVS', 'varyingsPS']) { const t = i.get(k); if (t) i.set(k, t.replace(/^varying vec4 vVertexColor;/m, 'centroid varying vec4 vVertexColor;')); } };
  Resolve.attach = dev => { const seen = new WeakSet(); dev.on('shader:generate', ({ definition: d }) => { if (seen.has(d) || d.shaderLanguage === 'wgsl') return; seen.add(d); inside(d.vincludes); inside(d.fincludes); for (const [s, i] of [['vshader', 'vincludes'], ['fshader', 'fincludes']]) { const t = d[s] && Resolve.text(d[s], d[i]); if (t) d[s] = t; else Resolve.left = (Resolve.left || 0) + 1; } }); };
}
