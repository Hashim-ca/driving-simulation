# tests/order.py [DIST] [case...]: the start in forced orders. Whatever comes first or last, the finished world must have the same parts and no error may be shown.
# Cases: plain, slowgarage (each model takes the page long), modelslast (no model before the city stands), citylast, noworker, slowworkers (every message late), slowline, wideplain and wide (640 x 360 with a mouse; wide with a slow garage). Each size is compared with the first start of its own size
import sys,os,json,threading,functools,http.server
from collections import Counter
from playwright.sync_api import sync_playwright
A=sys.argv[1:];D=A.pop(0) if A and os.path.isdir(A[0]) else os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','dist')
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(s,*a):pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=D));srv.daemon_threads=True;threading.Thread(target=srv.serve_forever,daemon=True).start()
HOOK="""{const wait=ms=>new Promise(r=>setTimeout(r,ms)),on=(name,f)=>{let v;Object.defineProperty(window,name,{configurable:true,get:()=>v,set:x=>{v=x;Promise.resolve().then(()=>f(x))}})},stood=(async()=>{while(!(window.STAGE&&/people|warming|picture/.test(STAGE.now||'')))await wait(50)})();
const models=go=>on("Load",L=>{const o=L.models;L.models=give=>o(async(n,g)=>{await go(n);return give(n,g)})});const C='CASE';
if(C==='slowgarage'||C==='wide')models(()=>wait(120));if(C==='modelslast')models(()=>stood);if(C==='noworker')window.Worker=function(){throw new Error('none')};
if(C==='citylast')on('Builder',B=>{const o=B.wait;B.wait=function*(){yield wait(25000);return yield*o()}});
if(C==='slowworkers'){const W=window.Worker;window.Worker=class{constructor(u){this.w=new W(u);let last=Promise.resolve();this.w.onmessage=e=>last=last.then(()=>wait(30)).then(()=>this.onmessage&&this.onmessage(e));this.w.onerror=e=>this.onerror&&this.onerror(e)}postMessage(...a){this.w.postMessage(...a)}terminate(){this.w.terminate()}}}}"""
LOOK="""()=>{const S=SOMA,L=[];for(const l of S.app.scene.layers.layerList)for(const m of l.meshInstances)L.push([m.material&&m.material.name||'',m.mesh.vertexBuffer?m.mesh.vertexBuffer.numVertices:0,m.mesh.primitive[0].count,m.castShadow?1:0].join());return {parts:L.sort(),groups:Object.keys(S.groups).sort().map(k=>k+':'+S.groups[k].mis.length),why:document.getElementById('why').textContent}}"""
CASES=A or ['plain','slowgarage','modelslast','citylast','noworker','slowworkers','slowline','wideplain','wide'];first={};bad=0
with sync_playwright() as p:
    for c in CASES:
        b=p.chromium.launch(executable_path=os.environ.get('CHROME') or None,args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox']);x=b.new_context(**(dict(viewport={'width':640,'height':360}) if c[:4]=='wide' else dict(viewport={'width':390,'height':844},is_mobile=True,has_touch=True)));g=x.new_page();g.add_init_script(HOOK.replace('CASE',c));E=[]
        g.on('pageerror',lambda e:E.append(str(e)[:200]));g.on('console',lambda m:E.append(m.text[:200]) if m.type=='error' else None)
        if c=='slowline':s=x.new_cdp_session(g);s.send('Network.enable');s.send('Network.emulateNetworkConditions',{'offline':False,'latency':150,'downloadThroughput':4*125000,'uploadThroughput':1e5})
        g.goto(f'http://127.0.0.1:{srv.server_port}/index.html?test',wait_until='commit')
        try:g.wait_for_function('window.READY||null',timeout=200000,polling=300);r=str(g.evaluate('String(READY)'))
        except Exception as e:r='too slow'
        w=g.evaluate(LOOK) if r=='1' else None;n=''
        if w:
            size='wide' if c[:4]=='wide' else 'phone'
            if size not in first:first[size]=(c,w)
            else:
                ref=first[size];a=ref[1];d=[k for k in ('groups','parts') if a[k]!=w[k]]
                if d:n='differs from '+ref[0]+': '+str({k:[list((Counter(a[k])-Counter(w[k])).items())[:4],list((Counter(w[k])-Counter(a[k])).items())[:4]] for k in d})[:500]
        ok=r=='1' and not E and not n and not w['why'];bad+=not ok;print('ok  ' if ok else 'BAD ',c,len(w['parts']) if w else r[:300],n,E[:2],flush=True);b.close()
print('all ok' if not bad else f'{bad} bad');sys.exit(bool(bad))
