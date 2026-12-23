import sys,time,os
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from playwright.sync_api import sync_playwright
import http.server,threading,functools
D=sys.argv[1] if len(sys.argv)>1 else os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','dist')
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(s,*a):pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=D));threading.Thread(target=srv.serve_forever,daemon=True).start()
with sync_playwright() as p:
    b=p.webkit.launch();ctx=b.new_context(**p.devices['iPhone 14']);pg=ctx.new_page()
    pg.on('console',lambda m:print('LOG',m.type,m.text[:900]));pg.on('pageerror',lambda e:print('ERR',str(e)[:900]));pg.on('crash',lambda *a:print('CRASH'))
    pg.on('requestfailed',lambda r:print('RF',r.url[:120],r.failure))
    js=open(D+'/pc.js').read()
    pg.route('**/playcanvas*',lambda r:r.fulfill(body=js,content_type='text/javascript'))
    t=time.time();pg.goto(f'http://127.0.0.1:{srv.server_port}/index.html',wait_until='commit',timeout=200000)
    while time.time()-t<200:
        time.sleep(4)
        try:s=pg.evaluate("[window.READY,document.body.className,document.getElementById('msg')?.textContent]")
        except Exception as e:print('EV',str(e)[:200]);break
        if s[0]:break
    print(round(time.time()-t),s)
    try:print(pg.evaluate("(()=>{const g=document.createElement('canvas').getContext('webgl2');return g?['MAX_TEXTURE_IMAGE_UNITS','MAX_VARYING_VECTORS','MAX_VERTEX_UNIFORM_VECTORS','MAX_FRAGMENT_UNIFORM_VECTORS','MAX_TEXTURE_SIZE'].map(k=>k+' '+g.getParameter(g[k])):'no webgl2'})()"))
    except Exception as e:print(e)
    pg.wait_for_selector('body.drive',timeout=150000,state='attached');time.sleep(3);pg.touchscreen.tap(195,300)
    pg.evaluate("SOMA.input.tg=1");time.sleep(25)
    print(pg.evaluate("[document.body.className,SOMA.P.speed,SOMA.P.x|0,SOMA.P.z|0,document.getElementById('mph').textContent,document.getElementById('street').textContent,document.getElementById('why').textContent,localStorage.getItem('soma.stage')]"))
    pg.screenshot(path=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','webkit.png'),timeout=90000)
