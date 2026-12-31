#!/usr/bin/env python3
"""site.py FOLDER PATH: opens what scripts/site.mjs wrote, as the website serves it (below PATH, e.g. /soma-drive), drives off, and lists what was asked for and not there,
what did not come from a folder a browser may keep for good, and errors. Then a second visit: how much comes over the line again."""
import functools
import http.server
import os
import sys
import threading

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'doctor'))
from playwright.sync_api import sync_playwright  # noqa: E402

import common  # noqa: E402

FOLDER, PATH = sys.argv[1], sys.argv[2].rstrip('/')
asked, bad, before = [], [], set()


class Site(http.server.SimpleHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'

    def translate_path(self, path):
        path = path.split('?')[0]
        return FOLDER + ('/index.html' if path in (PATH, PATH + '/') else path[len(PATH):] if path.startswith(PATH + '/') else '/not here')

    def log_message(self, *a):
        pass

    def send_response(self, code, message=None):
        asked.append((self.path, code))
        super().send_response(code, message)

    def end_headers(self):
        self.send_header('Cache-Control', 'public, max-age=31536000, immutable' if self.path.startswith(PATH + '/v-') else 'public, max-age=0, must-revalidate')
        super().end_headers()


server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Site, directory=FOLDER))
server.daemon_threads = True
threading.Thread(target=server.serve_forever, daemon=True).start()
with sync_playwright() as p:
    # Use a fresh ordinary profile. Chromium private windows can refuse an 8 MiB object
    # even with immutable caching. Check every versioned asset across both visits.
    context = p.chromium.launch_persistent_context(
        '', executable_path=common.CHROME, args=common.CHROME_FLAGS,
        viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
    for visit in (1, 2):
        asked.clear()
        page = context.new_page()
        page.set_default_timeout(300000)
        page.on('pageerror', lambda e: bad.append('error: ' + str(e)[:200]))
        # A shared link on a cold phone, then the ordinary address in the same browser.
        query = '?wet&real' if visit == 1 else ''
        page.goto(f'http://127.0.0.1:{server.server_port}{PATH}{query}', wait_until='commit')
        page.wait_for_function("window.READY && document.body.classList.contains('drive')", polling=200)
        page.touchscreen.tap(200, 400)
        page.wait_for_timeout(4000)
        why = page.evaluate('[Builder.why, String(READY)]')
        road = page.evaluate('[SOMA_WET, !!Touch.real, !!Weather.wet]')
        if road != [visit == 1] * 3:
            bad.append(f'wrong road or physics on visit {visit}: {road}')
        programs = page.evaluate('({made: Shaders.made, taken: Shaders.taken, odd: Shaders.odd || 0, left: Shaders.left || 0})')
        print(f'  wet road, plain physics and weather flag: {road}, shader programs: {programs}')
        if programs['made'] or programs['odd'] or not 90 < programs['taken'] < 96:
            bad.append(f'unexpected program compilation on visit {visit}: {programs}')
        lost = [a for a in asked if a[1] >= 400 and 'favicon' not in a[0]]
        loose = [a[0] for a in asked if a[1] < 400 and not a[0].startswith(PATH + '/v-')]
        print(f'visit {visit}: {len(asked)} files asked for, not there: {lost}, not for good: {loose}, worker: {why}')
        bad += [f'not there: {a}' for a in lost]
        again = [a[0] for a in asked if a[0] in before and a[0].startswith(PATH + '/v-')]  # a poster that did not come up last time may be new
        print('  asked for once more:', again, ' new:', [a[0].rsplit('/', 1)[-1] for a in asked if a[0] not in before][:12] if visit == 2 else '')
        bad += [f'asked for once more: {a}' for a in again]
        before |= {a[0] for a in asked}
        page.close()
    context.close()
print('SITE', 'BAD ' + '; '.join(bad) if bad else 'ok')
sys.exit(1 if bad else 0)
