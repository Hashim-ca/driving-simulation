// What the page says after an error (src/index.html): nothing while the game goes on, a plain word when it stands still, and the word goes when it moves again. Run: node tests/trouble.js
'use strict';
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '../src/index.html'), 'utf8'), from = html.indexOf("  let trouble = '',"), code = html.slice(from, html.indexOf("  addEventListener('error'", from));
let bad = 0;
const say = (good, text) => { console.log(good ? 'ok   ' : 'WRONG', text); if (!good) bad++; };
// beat(second): the state of the game; gives in which seconds the box stands
function play(beat, errors, seconds) {
  const later = [], why = { hidden: true, textContent: '' }, window = {}, seen = [];
  const WHY = t => { why.textContent = t; why.hidden = !t; }, PROGRESS = { at: () => 0 };
  window.PROGRESS = PROGRESS;
  let now = 0;
  const run = new Function('window', 'PROGRESS', 'document', 'why', 'WHY', 'setTimeout', 'console', code + ';return bad;');
  const tell = run(window, PROGRESS, { hidden: false }, why, WHY, (f, ms) => later.push([now + ms / 1000, f]), { warn() { } });
  for (; now <= seconds; now += .5) {
    beat(now, window, PROGRESS);
    if (errors.includes(now)) tell('test');
    for (const q of later.filter(q => q[0] <= now)) { later.splice(later.indexOf(q), 1); q[1](); }
    if (!why.hidden) seen.push(now);
  }
  return { seen, waiting: later.length };
}
const drives = (t, w) => { w.BEAT = t + 1; };
let r = play(drives, [2], 20);
say(!r.seen.length && !r.waiting, 'one stray error while driving: no box, and the watch ends');
r = play(drives, [2, 3, 4, 9], 30);
say(!r.seen.length, 'several of them: no box');
r = play((t, w) => { w.BEAT = Math.min(t, 5) + 1; }, [5], 20);
say(r.seen[0] > 7 && r.seen[0] < 10 && r.seen.at(-1) === 20, `the game stops for good: told after ${r.seen[0] - 5} s`);
r = play((t, w) => { w.BEAT = (t < 5 ? t : t < 12 ? 5 : t) + 1; }, [5], 24);
say(r.seen.length && r.seen.at(-1) < 14, `it moves again: the box goes (${r.seen[0]} to ${r.seen.at(-1)} s)`);
r = play((t, w, P) => { P.at = () => t / 40; }, [3], 30);
say(!r.seen.length, 'an error while loading goes on: no box');
r = play((t, w, P) => { P.at = () => .3; }, [3], 30);
say(r.seen[0] > 12 && r.seen[0] < 18, `loading stands still after an error: told after ${r.seen[0] - 3} s`);
process.exit(bad ? 1 : 0);
