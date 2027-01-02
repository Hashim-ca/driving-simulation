"""Run the phone report on a local build and intercept sharing without sending anything."""
import json
import sys

from playwright.sync_api import sync_playwright

from doctor.common import CHROME, CHROME_FLAGS, serve

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=CHROME, args=CHROME_FLAGS)
    page = browser.new_page(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
    page.set_default_timeout(240000)
    page.add_init_script("""Object.defineProperty(navigator, 'share', {value: async data => { window.shared = data.text; }});
        Object.defineProperty(navigator, 'clipboard', {value: undefined});""")
    address = serve(sys.argv[1] if len(sys.argv) > 1 else 'dist') + '/?wet=1'
    page.goto(address, wait_until='commit')
    page.wait_for_function("window.READY === 1 && document.body.classList.contains('drive')")
    assert not page.evaluate('!!window.DriveDiagnostics')
    page.evaluate("document.getElementById('options').click()")
    page.locator('#runCheck').tap()
    page.wait_for_url('**/*diagnostics=1*', wait_until='commit')
    page.locator('#shareCheck').tap()
    report = json.loads(page.evaluate('window.shared'))
    assert report['build'] == page.evaluate('window.CODEMARK')
    assert report['result']['status'] == 'complete', report
    assert len(report['result']['scenes']) >= 3
    page.locator('#copyCheck').tap()
    assert page.locator('#checkText').is_visible()
    assert page.locator('#checkText').input_value() == page.evaluate('window.shared')
    assert page.evaluate("!!sessionStorage.getItem('soma.place')")
    page.locator('#exitCheck').tap()
    page.wait_for_url(address, wait_until='commit')
    print('ok   phone test, share, manual copy and return', report['build'])
    browser.close()
