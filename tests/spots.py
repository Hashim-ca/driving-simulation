#!/usr/bin/env python3
"""spots.py BUILD OUT [spots.json]: photographs places in the game, sharp and settled, on a computer without a graphics chip.

    npm run build && python3 tests/spots.py dist shots/a            the eight places below, one shots/a_<name>.jpg each
    python3 tests/spots.py dist shots/b my.json                     your own places
my.json is a list of [name, x, y, z, target x, y, z, field of view]: x and z are places on the map (docs/ARCHITECTURE.md, "Frame"), y is metres above the ground there.
["name", "seat" | "chase", x, z, heading] shows the player's car there instead, from the driver's seat or from behind.
Take the same list from the old build and the new one and lay the pictures side by side. SIZE=390x844 for the shape of a phone. CHROME=/path/to/chrome, else Playwright's own.
About a minute to load and a few seconds a picture. Exit code 1 if the page reported an error."""
import json
import os
import sys

from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'doctor'))
import common  # noqa: E402

BUILD, OUT = sys.argv[1:3]
SPOTS = json.load(open(sys.argv[3])) if len(sys.argv) > 3 else [
    ['2nd', 'chase', 278, -20, 0], ['seat', 'seat', 278, 110, 0], ['embarcadero', 'chase', 668, 52, -.85], ['southpark', 70, 1.7, -149, 120, 1.6, -158, 58],
    ['3rd', 9, 1.7, 60, 8, 2.2, 0, 58], ['townsend', 120, 1.7, 136, 20, 3, 134, 58], ['bay', 706, 1.8, 150, 860, 6, 40, 55], ['king', 60, 1.7, 233, -40, 5, 236, 58]]
WIDTH, HEIGHT = map(int, os.environ.get('SIZE', '1170x760').split('x'))

# The page draws only when it is told to: GO(n) runs n sixtieths of a second. Pose and render() belong into ONE evaluate, or the next picture has moved on.
STEPPED = """() => {
  const S = SOMA, A = S.app; A.off('update', S.frame); A.timeScale = 0; A.autoRender = false; A.graphicsDevice.maxPixelRatio = 1; A.resizeCanvas(); S.start();
  window.GO = n => { for (let i = 0; i < n; i++) { A.update(1 / 60); S.frame(1 / 60); A.fire('framerender'); } };
  const s = document.createElement('style'); s.textContent = 'body>*:not(canvas){opacity:0!important}canvas{opacity:1!important}'; document.head.append(s);
}"""
CABIN = "async () => { SOMA.mode = 2; Cabin.load(); for (let i = 0; i < 60; i++) { GO(2); SOMA.app.render(); await new Promise(r => setTimeout(r, 100)); } }"
CAR = "([x, z, yaw, mode]) => { SOMA.shot = null; SOMA.mode = mode; SOMA.tp(x, z, yaw); GO(60); SOMA.app.render(); }"
PLACE = """([x, y, z, a, b, c, f]) => {
  SOMA.shot = null; SOMA.mode = 0; SOMA.tp(x, z, Math.atan2(x - a, z - c)); const car = SOMA.app.root.findByName('player');
  SOMA.shot = eye => { eye.setPosition(x, City.ground(x, z) + y, z); eye.lookAt(a, City.ground(a, c) + b, c); eye.camera.fov = f; if (car) car.enabled = false; };
  GO(30); SOMA.app.render(); if (car) car.enabled = true;
}"""

errors = []
os.makedirs(os.path.dirname(os.path.abspath(OUT)), exist_ok=True)
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get('CHROME') or None, args=common.CHROME_FLAGS)
    page = browser.new_page(viewport={'width': WIDTH, 'height': HEIGHT})
    page.set_default_timeout(400000)
    page.on('console', lambda m: errors.append(m.text[:300]) if m.type == 'error' and '404' not in m.text and 'ERR_' not in m.text else None)
    page.on('pageerror', lambda e: errors.append('PAGE ' + str(e)[:300]))
    # the clock stands from the very moment the game is ready: else traffic, waves and leaves are some pictures further on in one run than in the next
    page.add_init_script("{ let v; Object.defineProperty(window, 'READY', { get: () => v, set: x => { v = x; if (x === 1) SOMA.app.off('update'); } }); }")
    page.goto(common.serve(BUILD) + '/index.html?test&ads=7' + os.environ.get('QUERY', ''), wait_until='commit')
    page.wait_for_function('window.READY', polling=200)
    page.evaluate(STEPPED)
    page.wait_for_timeout(2500)
    if any(s[1] == 'seat' for s in SPOTS):
        page.evaluate(CABIN)
    for name, *at in SPOTS:
        if at[0] in ('seat', 'chase'):
            page.evaluate(CAR, [*at[1:], 2 if at[0] == 'seat' else 0])
        else:
            page.evaluate(PLACE, at)
        page.screenshot(path=f'{OUT}_{name}.jpg', type='jpeg', quality=92)
        print(f'{OUT}_{name}.jpg', flush=True)
    browser.close()
print('errors', len(errors), *errors[:3])
sys.exit(1 if errors else 0)
