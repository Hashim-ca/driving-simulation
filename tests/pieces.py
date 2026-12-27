#!/usr/bin/env python3
"""pieces.py BUILD REFERENCE [out.json]: does the one draw as much of the standing city as the other? Ten fixed places, four ways to look from each. For every group of the city (walls, panes, ground,
signs, posters, furniture...) it counts the squares and triangles sent to the chip in the picture itself, and once more with nothing left out. FAILS where the first build draws less. Changes of
the city itself show here too: then the reference has to be a build with the same city."""
import json
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'doctor'))
import common  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
COUNT = """() => {
  const app = SOMA.app, dev = app.graphicsDevice, NAMES = ['yes', 'no', 'ground', 'ads', 'ads-real', 'posters', 'tech', 'lots', 'fine', 'marks', 'bay'], of = new Map(); let sum = null;
  for (const n of NAMES) { const e = app.root.findByName(n); if (e) for (const c of e.findComponents('render')) c.meshInstances.forEach(m => { for (const p of m.mesh.primitive) if (p) of.set(p, n + '|' + (m.material.name || '')); }); }
  const draw = dev.draw; dev.draw = function (p, ib, many = 1, cmd, ...rest) {
    const n = sum && of.get(p); if (n) { const q = sum[n] = sum[n] || [0, 0, 0]; let k = p.count, parts = 1; if (cmd && cmd.impl && cmd.impl.glCounts) { parts = cmd.count ?? cmd._count; k = 0; for (let i = 0; i < parts; i++) k += cmd.impl.glCounts[i]; } q[0]++; q[1] += parts; q[2] += k / 3 * many; }
    return draw.call(this, p, ib, many, cmd, ...rest);
  };
  window.PIECES = (i, turn) => { AT(i, 0, 6); const p = PLACES[i], yaw = p[2] + turn, y = City.ground(p[0], p[1]) + 1.5; SOMA.shot = c => { c.setPosition(p[0], y, p[1]); c.lookAt(p[0] - Math.sin(yaw) * 10, y, p[1] - Math.cos(yaw) * 10); c.camera.fov = 62; }; GO(3); sum = {}; DRAW(); const r = sum; sum = null; return r; };
}"""


def main():
    builds, out = sys.argv[1:3], {}
    for build in builds:
        with sync_playwright() as p:
            browser = common.launch(p)
            page = browser.new_context(viewport={'width': 390, 'height': 844}).new_page()
            page.set_default_timeout(400000)
            page.add_init_script(open(HERE + '/doctor/hook.js').read())
            page.goto(common.serve(build) + '/index.html?test&ads=7', wait_until='commit')
            page.wait_for_function('window.READY', polling=200, timeout=240000)
            page.evaluate(open(HERE + '/doctor/page.js').read())
            page.evaluate(COUNT)
            page.evaluate('SHARP(.25)')
            out[build] = {f'{i} {k * 90}': page.evaluate('([i, t]) => PIECES(i, t)', [i, k * 1.5708]) for i in range(0, 20, 2) for k in range(4)}
            browser.close()
    if len(sys.argv) > 3:
        json.dump(out, open(sys.argv[3], 'w'))
    mine, theirs = (out[b] for b in builds)
    bad = more = looks = 0
    for place in theirs:
        for group in sorted(set(theirs[place]) | set(mine[place])):
            a, b = mine[place].get(group, [0, 0, 0]), theirs[place].get(group, [0, 0, 0])
            looks += 1
            if a[2] < b[2] - .5:
                bad += 1
                if bad < 15:
                    print(f'FAIL {place}: {group} draws {a[2]:.0f} triangles in {a[1]} pieces, the reference {b[2]:.0f} in {b[1]}')
            more += a[2] > b[2] + .5
    total = [sum(q[2] for s in o.values() for q in s.values()) for o in (mine, theirs)]
    print(f"{'FAIL' if bad or not looks else 'ok  '} {looks} groups looked at from 40 views: less in {bad}, more in {more}; triangles {total[0]:.0f} against {total[1]:.0f}")
    sys.exit(1 if bad or not looks else 0)


main()
