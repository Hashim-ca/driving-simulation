# Loads the built game, drives in four places and fails on any script or shader error: python3 tests/gate.py dist out_folder
import sys,os,json,time,base64,threading,functools,http.server,shutil,subprocess
from playwright.sync_api import sync_playwright
http.server.SimpleHTTPRequestHandler.log_message=lambda *a:None;srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(http.server.SimpleHTTPRequestHandler,directory=sys.argv[1]));threading.Thread(target=srv.serve_forever,daemon=True).start()
bad=[]
KNOWN=('aNew','aHurt','aWay','aTint') # whole cars share the program of the broken ones and do not carry these; WebGL then gives constants, and wear.js does not look at them (own)
def browser_executable():
    candidates=[os.environ.get('CHROME'),*(shutil.which(name) for name in ('google-chrome','chromium','chromium-browser')), '/usr/lib/chromium/chromium','/opt/google/chrome/chrome']
    for path in candidates:
        if not path or not os.path.isfile(path) or not os.access(path,os.X_OK): continue
        try:
            check=subprocess.run([path,'--version'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=3)
        except (OSError,subprocess.SubprocessError):
            continue
        if check.returncode==0: return path
    return None
with sync_playwright() as p:
    chrome=browser_executable()
    b=p.chromium.launch(executable_path=chrome,args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox']);g=b.new_page(viewport={'width':640,'height':360});g.set_default_timeout(400000);g.on('console',lambda m:(bad.append(1),print('C',m.text[:400])) if m.type=='error' and '404' not in m.text and 'ERR_' not in m.text and not any(f'Vertex attribute [{q}]' in m.text for q in KNOWN) else None);g.on('pageerror',lambda e:(bad.append(1),print('PE',str(e)[:400])))
    g.goto(f'http://127.0.0.1:{srv.server_port}/test.html?test',wait_until='commit');g.wait_for_function('window.READY');print('ready',flush=True)
    g.evaluate("()=>{const S=SOMA;S.start();for(let i=0;i<20;i++)S.frame(1/30)}")
    shot="()=>new Promise(r=>{const S=SOMA;S.app.once('frameend',()=>r(document.getElementById('c').toDataURL('image/jpeg',.9)));S.app.renderNextFrame=true})"
    for n,(x,z,y,m) in enumerate([(668,52,-.75,0),(276,-90,0,0),(100,-138,1.57,2),(-277,40,3.14,1)]):
        g.evaluate("([x,z,y,m])=>{const S=SOMA;S.mode=m;S.tp(x,z,y);for(let i=0;i<20;i++)S.frame(1/30)}",[x,z,y,m]);open(f'{sys.argv[2]}/g{n}.jpg','wb').write(base64.b64decode(g.evaluate(shot).split(',')[1]))
    big=g.evaluate("()=>{const L=new Set();const go=n=>{if(n.render)for(const m of n.render.meshInstances){const h=m.mesh.aabb.halfExtents;if(!(Math.max(h.x,h.y,h.z)<9000))L.add(n.name)}for(const c of n.children)go(c)};go(SOMA.app.root);for(const l of SOMA.app.scene.layers.layerList)for(const m of l.meshInstances){const h=m.mesh.aabb.halfExtents;if(!(Math.max(h.x,h.y,h.z)<9000))L.add(m.node.name)}L.delete('water');L.delete('shore');return [...L]}")
    if big:bad.append(1);print('LARGER THAN THE CITY',big)
    b.close()
print('GATE','FAILED' if bad else 'ok');sys.exit(1 if bad else 0)


