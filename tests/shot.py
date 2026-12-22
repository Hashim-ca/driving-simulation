import sys,time,json,os
from playwright.sync_api import sync_playwright
import http.server,threading,functools
H=functools.partial(http.server.SimpleHTTPRequestHandler,directory=os.environ.get('DIST',os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','dist')));http.server.SimpleHTTPRequestHandler.log_message=lambda *a:None
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),H);threading.Thread(target=srv.serve_forever,daemon=True).start();port=srv.server_port
def run(shots,w=int(os.environ.get('W',412)),h=int(os.environ.get('HH',860)),out=os.environ.get('OUT',os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','shots','shot'))):
    with sync_playwright() as p:
        b=p.chromium.launch(executable_path=os.environ.get('CHROME') or None,args=['--js-flags=--expose-gc','--enable-precise-memory-info','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox'])
        pg=b.new_page(viewport={'width':w,'height':h});log=[];pg.on('console',lambda m:log.append(m.text[:600]) if m.type in('error','warning') else None);pg.on('pageerror',lambda e:log.append('PE '+str(e)[:900]))
        pg.route('**/fonts.g*/**',lambda r:r.abort());t=time.time();pg.set_default_navigation_timeout(240000);pg.goto(f'http://127.0.0.1:{port}/test.html?test',wait_until='commit')
        pg.wait_for_function('window.READY',timeout=240000);print('ready',pg.evaluate('String(window.READY)'),round(time.time()-t,1),pg.evaluate('window.City&&City.stats'))
        for i,(js) in enumerate(shots):
            r=pg.evaluate("async js=>{const S=window.SOMA;const r=await (new Function('S','return (async()=>{'+js+'})()'))(S);S.app.renderNextFrame=true;await new Promise(r=>setTimeout(r,60));await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));return r===undefined?null:r}",js);
            pg.screenshot(path=f'{out}{i}.png',timeout=120000);print(i,json.dumps(r)[:900] if r is not None else '')
        for l in dict.fromkeys(log):print('LOG',l)
        b.close()
os.makedirs(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','shots'),exist_ok=True)
if __name__=='__main__':run([open(a).read() if a.endswith('.jsx') else a for a in sys.argv[1:]] or [''])
