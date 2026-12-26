#!/usr/bin/env python3
"""The hidden gauge (src/gauge.js): five taps on the street name open it, a tap closes it, and it says something sensible. python3 tests/gauge.py BUILD [picture.png]"""
import sys, re, threading, functools, http.server
from playwright.sync_api import sync_playwright

build, picture = sys.argv[1], (sys.argv[2:] or [None])[0]


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=build))
threading.Thread(target=server.serve_forever, daemon=True).start()
with sync_playwright() as p:
    browser = p.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    page = browser.new_page(viewport={'width': 393, 'height': 852}, has_touch=True, is_mobile=True, device_scale_factor=1)
    page.goto(f'http://127.0.0.1:{server.server_port}/index.html', timeout=240000)
    page.wait_for_function("document.body.classList.contains('drive')", timeout=240000)
    box = page.evaluate("()=>{const r=document.getElementById('street').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]}")
    tap = """([x,y])=>document.elementFromPoint(x,y).dispatchEvent(
        new PointerEvent('pointerdown',{bubbles:true,clientX:x,clientY:y,pointerId:9,pointerType:'touch'}))"""
    page.evaluate(f'at=>{{for(let i=0;i<5;i++)({tap})(at)}}', box)
    page.wait_for_function("document.querySelector('#gauge b')", timeout=60000)
    page.wait_for_timeout(9000)
    text = page.inner_text('#gauge')
    print(text)
    if picture:
        page.screenshot(path=picture, timeout=120000)
        page.set_viewport_size({'width': 844, 'height': 390})
        page.wait_for_timeout(6000)
        page.screenshot(path=picture.replace('.png', '_across.png'), timeout=120000)
    out = page.evaluate("()=>{const r=document.getElementById('gauge').getBoundingClientRect();return r.left<0||r.top<0||r.right>innerWidth||r.bottom>innerHeight}")
    place = page.evaluate("()=>{const r=document.getElementById('gauge').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]}")
    page.evaluate(tap, place)
    closed = page.evaluate("!document.getElementById('gauge')")
    browser.close()
ok = closed and not out and 'NaN' not in text and 'undefined' not in text and len(re.findall(r'\d', text)) > 8
print('gauge ok' if ok else 'GAUGE FAILED', '| closed by a tap:', closed, '| off the screen:', out)
sys.exit(not ok)
