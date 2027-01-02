"""Run the phone report on a local build and intercept sharing without sending anything."""
import json
import sys

from playwright.sync_api import Route, sync_playwright

from doctor.common import CHROME, CHROME_FLAGS, serve

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=CHROME, args=CHROME_FLAGS)
    page = browser.new_page(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True)
    page.set_default_timeout(240000)
    page.add_init_script("""Object.defineProperty(navigator, 'share', {value: async data => { window.shared = data.text; }});
        Object.defineProperty(navigator, 'clipboard', {value: undefined});""")
    address = serve(sys.argv[1] if len(sys.argv) > 1 and not sys.argv[1].startswith('--') else 'dist') + '/?wet=1'
    sent = []
    consent = '--send' in sys.argv
    def intercept(route: Route) -> None:
        sent.append(route.request)
        route.fulfill(status=201, json={'received': True})

    page.route('**/api/drive-reports', intercept)
    page.goto(address, wait_until='commit')
    page.wait_for_function("window.READY === 1 && document.body.classList.contains('drive')")
    assert not page.evaluate('!!window.DriveDiagnostics')
    page.evaluate("document.getElementById('options').click()")
    assert page.locator('#apply').is_visible()
    assert page.locator('#setupTitle').inner_text() == 'Driving settings'
    assert not page.locator('#sendCheck').is_checked()
    page.locator('#sendCheck').check()
    page.evaluate("() => { window.closedSetup = new Promise(resolve => document.getElementById('setup').addEventListener('close', () => resolve(true), {once: true})); }")
    page.locator('#discard').tap()
    page.evaluate("window.closedSetup")
    page.locator('#report').tap()
    assert page.locator('#setupTitle').inner_text() == 'Performance report'
    assert page.locator('#apply').is_hidden()
    assert page.locator('#runCheck').evaluate("el => el.getBoundingClientRect().bottom <= innerHeight")
    assert not page.locator('#sendCheck').is_checked()
    if consent:
        page.locator('#sendCheck').check()
    page.locator('#runCheck').tap()
    page.wait_for_url('**/*diagnostics=1*', wait_until='commit')
    if consent:
        page.get_by_text('Report sent privately.', exact=False).wait_for()
    page.locator('#shareCheck').tap()
    report = json.loads(page.evaluate('window.shared'))
    assert len(sent) == int(consent)
    if consent:
        assert sent[0].post_data_json == report
        assert sent[0].headers['origin'] == address.split('/?')[0]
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
