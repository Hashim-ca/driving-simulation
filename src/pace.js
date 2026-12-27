// Pace: what this phone can do, and what it gets for it. main.js tells how long every picture took; here it is decided how many points the picture has, how far off vehicles and people
// keep their detail, how far shadows reach. No page, no engine, no clock of its own in here: node tests/pace.js plays it through with made-up phones.
//
//   const p = Pace.make({ dpr, most, small, kept, now })   kept: what p.keep() gave on the last visit, or null
//   p.frame(ms, script, busy)       once a picture: milliseconds since the last one, those the script took, true in a turn, a slide or just after a knock
//   p.ratio, p.work                 points of the screen to one of the page; step of WORK
//   p.pause(s)                      the next seconds do not count (map open, page hidden)
//   p.keep()                        a string for the next visit once something has changed for good, else null
//
// One ladder: every rung costs more than the one below. A visit begins where the last one held, or a little above the middle, and climbs within seconds as long as pictures come at 60.
// Down: four seconds in a row under 54 pictures a second, or a dozen with three late ones or more each, take one rung; two seconds under 27 take two. The three longest pictures of a second do not count, so a hitch changes nothing.
// Every step is a trial. One down that brings nothing is taken back: then the screen itself is held at 30 to save the battery, or the script is the brake and rungs that spare it come first.
// One up that costs pictures is taken back within a second, and that rung waits: one minute, then two, four, up to ten. So a warm phone goes down in steps, comes back when it has cooled, and nothing swings.
// In a turn, a slide or a crash nothing changes, unless it runs under 27 pictures a second.
const Pace = {}; if (typeof window !== 'undefined') window.Pace = Pace;
{
  // reach: how far detail goes, 1 = finest models of cars to about 20 m, the middle ones to 58; shade: metres of shadow; far: the view ends early and fewer people are out; smoke: puffs
  Pace.WORK = [{ reach: .85, shade: 40, far: true, smoke: .45 }, { reach: 1, shade: 40, far: false, smoke: .7 }, { reach: 1.35, shade: 0, far: false, smoke: 1 }, { reach: 1.65, shade: 0, far: false, smoke: 1 }, { reach: 2, shade: 0, far: false, smoke: 1 }];
  const CHIP = [[.75, 0], [1, 0], [1.25, 0], [1.5, 0], [1.5, 1], [1.5, 2], [1.75, 2], [2, 2], [2.25, 2], [2.5, 2], [2.5, 3], [3, 3], [3, 4]]; // the usual ladder: the graphics chip is what has too much to do
  const SCRIPT = [[1, 0], [1.5, 0], [2, 0], [2, 1], [2, 2], [2.5, 2], [2.5, 3], [3, 3], [3, 4]]; // the script is the brake: points cost little
  const GOOD = 17.3, SLOW = 18.6, BAD = 37, AWFUL = 50, DAYS = 2.6e8, LONG = 600;
  const same = (a, b) => Math.abs(a - b) < .01;

  Pace.make = ({ dpr = 1, most = 3, small = true, kept = null, now = 0 }) => {
    const top = Math.min(dpr, most), fits = L => { // a ladder for this screen: no more points than it has
      const o = []; for (const [r, w] of L) { const q = Math.min(r, top), l = o[o.length - 1]; if (!l || !same(l[0], q) || l[1] !== w) o.push([q, w]); } return o;
    };
    const ladders = [fits(CHIP), fits(SCRIPT)];
    let L = ladders[0], i, script = 0, changed = false;
    let sum = 0, n = 0, late = 0, worst = [0, 0, 0], rest = 2, good = 0, slow = 0, bad = 0, held = 0, rough = 0, calm = 0, climbing = true, trial = null, sat = 0;
    const wait = new Map(); // rung (as text) -> [not before this many seconds of driving, how long the next wait is]
    let time = 0;
    const name = k => L[k].join(' ');
    const at = (r, w) => { let b = 0; for (let k = 0; k < L.length; k++) if (L[k][0] <= r + .01 && L[k][1] <= w) b = k; return b; };
    const later = (k, first) => { const w = wait.get(name(k)), s = w ? Math.min(LONG, w[1] * 2) : first; wait.set(name(k), [time + s, s]); };

    const p = { ratio: 1, work: 2, moves: 0, downs: 0 };
    const go = (k, how) => { i = k; p.ratio = L[k][0]; p.work = L[k][1]; p.moves++; good = slow = bad = rough = 0; rest = .7; trial = how; };
    let old = null; try { old = kept && JSON.parse(kept); if (!old || now - old.t > DAYS || !(old.r > 0) || !(old.w >= 0)) old = null; } catch { old = null; }
    if (old && old.s) { script = 1; L = ladders[1]; }
    i = old ? at(old.r, old.w) : at(small ? 2.5 : 1.6, 2); p.ratio = L[i][0]; p.work = L[i][1]; p.known = !!old; p.top = L.length - 1;
    if (!old && small && i) trial = { from: i - 2 < 0 ? 0 : i - 2, was: 0, up: true, n: 0, first: true }; // a first visit begins with a step up on trial

    p.pause = s => { sum = n = late = 0; worst.fill(0); rest = Math.max(rest, s); };
    p.keep = () => { if (!changed) return null; changed = false; return JSON.stringify({ t: Math.round(p.now || now), r: L[i][0], w: L[i][1], s: script }); };
    p.rung = () => i;

    p.frame = (ms, js = 0, busy = false) => {
      if (ms > 1000) { p.pause(1); return; }
      time += ms / 1000; if (rest > 0) { rest -= ms / 1000; return; }
      sum += ms; n++; sat += js; if (ms > 22) late++; if (ms > worst[0]) { worst[2] = worst[1]; worst[1] = worst[0]; worst[0] = ms; } else if (ms > worst[1]) { worst[2] = worst[1]; worst[1] = ms; } else if (ms > worst[2]) worst[2] = ms;
      if (sum < 1000 || n < 5) return;
      const mean = (sum - worst[0] - worst[1] - worst[2]) / (n - 3), work = sat / n, l = late; sum = n = sat = late = 0; worst.fill(0); second(mean, work, busy, l);
    };

    function second(mean, js, busy, late) { // once a second: the average picture, what the script took of it, how many came late
      calm = busy ? 0 : calm + 1;
      if (trial) {
        const t = trial;
        if (t.up) {
          if (busy && mean <= BAD) return; // after the turn
          if (mean > SLOW) { // too much. The first seconds of a drive are no fair trial: that rung may be tried again soon. And if it is no better below, it was not that
            const k = i; go(t.from, { from: k, was: mean }); later(k, t.first ? 20 : 60); p.downs++; changed = true; return;
          }
          if (++t.n > 2) { trial = null; changed = true; if (climbing && mean < GOOD) good = 2; }
          return;
        }
        trial = null;
        if (busy && mean <= BAD) { trial = t; return; }
        if (mean > SLOW && mean > t.was * .9) { // fewer points brought nothing
          if (t.was > BAD || js > 11) { if (!script) { const [r] = L[t.from]; script = 1; L = ladders[1]; go(Math.min(at(Math.max(2, r), 1), L.length - 1), null); changed = true; return; } }
          else { go(t.from, null); held = held ? Math.min(LONG, held * 4) : 60; hold = time + held; return; } // held at 30 by the battery saver: the sharp picture costs no smoothness then
        } else changed = true;
      }
      good = mean < GOOD ? good + 1 : 0; slow = mean > SLOW && mean <= BAD ? slow + 1 : 0; bad = mean > AWFUL ? bad + 2 : mean > BAD ? bad + 1 : 0; rough = late > 2 && mean < BAD ? rough + 1 : Math.max(0, rough - 1); // rough: three or more late pictures a second, again and again
      if (bad > 1 && i > 0) { // hardly playable: at once, two rungs, also in a turn
        const from = i; later(i, 60); climbing = false; p.downs++; go(Math.max(0, i - 2), { from, was: mean }); return;
      }
      if ((slow > 3 || rough > 11) && calm && time > hold && i > 0 && L[i - 1][0] >= 1.5 - .01) {
        const from = i; later(i, 60); climbing = false; p.downs++; go(i - 1, { from, was: mean }); return;
      }
      const next = i + 1 < L.length && (wait.get(name(i + 1)) || [0])[0] <= time, need = climbing ? 3 : 12;
      if (!next || good < need || calm < 2 || js > 11 && good < 60) return;
      go(i + 1, { from: i, was: mean, up: true, n: 0 }); // one rung up
    }
    let hold = 0; // no step down for a phone held at 30 before this
    return p;
  };
}
