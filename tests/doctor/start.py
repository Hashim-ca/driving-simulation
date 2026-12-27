#!/usr/bin/env python3
"""start.py BUILD OUT.json [--webkit]: one cold start of the real page at iPhone size, until the car can be driven, then ten seconds more.
Notes processor seconds (not wall time: the machine may be shared) in all and for each stage of loading, the longest tasks, what arrives late, errors."""
import json
import os
import sys
import threading
import time

WEBKIT = '--webkit' in sys.argv
if WEBKIT:
    if os.environ.get('WEBKIT_AT'):  # where WebKit lies, if not where Playwright puts it
        os.environ['PLAYWRIGHT_BROWSERS_PATH'] = os.environ['WEBKIT_AT']

from playwright.sync_api import sync_playwright  # noqa: E402  (reads the path above)

import common  # noqa: E402

BUILD, OUT = sys.argv[1:3]
HOOK = """(() => {
  const log = window.DOCTOR = { stages: [], tasks: [], late: [], files: 0, drive: 0 };
  window.STAGE = name => log.stages.push([name, Date.now()]);
  try {
    new PerformanceObserver(list => { for (const e of list.getEntries()) log.tasks.push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ entryTypes: ['longtask'] });
  } catch (e) { }
  const gl = WebGL2RenderingContext.prototype;
  for (const name of ['linkProgram', 'texStorage2D', 'texStorage3D']) {
    const real = gl[name];
    gl[name] = function (...args) { if (log.drive) log.late.push([name, Date.now() - log.drive]); return real.apply(this, args); };
  }
  document.addEventListener('DOMContentLoaded', () => new MutationObserver(() => {
    if (!log.drive && document.body.classList.contains('drive')) log.drive = Date.now();
  }).observe(document.body, { attributes: true }));
})()"""

result = {'errors': []}
samples = []
done = threading.Event()


def watch():
    pids, n = [], 0
    while not done.is_set():
        if n % 8 == 0:
            pids = common.family()
        n += 1
        samples.append((time.time() * 1000, common.processor(pids)))
        time.sleep(.05)


def at(moment):
    """Processor seconds at a moment, from the samples around it."""
    for when, used in samples:
        if when >= moment:
            return used
    return samples[-1][1]


with sync_playwright() as p:
    browser = common.launch(p, WEBKIT)
    page = browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True).new_page()
    page.set_default_timeout(300000)
    page.add_init_script(HOOK)
    page.on('pageerror', lambda e: result['errors'].append('PAGE ' + str(e)[:300]))
    page.on('console', lambda m: result['errors'].append(m.text[:300]) if m.type == 'error' and 'ERR_' not in m.text and '404' not in m.text else None)
    sizes = []
    page.on('response', lambda r: sizes.append(r.url.rsplit('/', 1)[-1].split('?')[0]))
    watcher = threading.Thread(target=watch)
    began = time.time() * 1000
    watcher.start()
    try:
        page.goto(common.serve(BUILD) + '/index.html', wait_until='commit')
        page.wait_for_function('window.DOCTOR && DOCTOR.drive', polling=100)
        time.sleep(10)
        log = page.evaluate('DOCTOR')
        page.screenshot(path=OUT.replace('.json', '.png'))
    finally:
        done.set()
        watcher.join()
    browser.close()

end = at(log['drive'])
result['wall'] = round((log['drive'] - began) / 1000, 1)
result['total'] = {k: round(v, 2) for k, v in end.items()}
marks = [['page opens', began]] + [s for s in log['stages'] if s[1] <= log['drive']] + [['drive', log['drive']]]
result['stages'] = []
for (name, start), (_, stop) in zip(marks, marks[1:]):
    a, b = at(start), at(stop)
    result['stages'].append([name, round((stop - start) / 1000, 2)] + [round(b[k] - a[k], 2) for k in ('own', 'page', 'chip')])
result['longest'] = sorted((t[1] for t in log['tasks']), reverse=True)[:6]
result['late'] = log['late'][:40]
result['files'] = sizes
json.dump(result, open(OUT, 'w'), indent=1)
print('start', 'webkit' if WEBKIT else 'chrome', json.dumps({k: result[k] for k in ('wall', 'total', 'longest', 'errors')}), 'late', len(result['late']))
for row in result['stages']:
    print('  %-28s wall %6.2f  own %6.2f  page %6.2f  chip %6.2f' % tuple(row))
