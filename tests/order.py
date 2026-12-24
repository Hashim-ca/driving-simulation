# tests/order.py [DIST] [--live=DIST] [case...]: the start in forced orders. Whatever comes first or last, the finished world must have the same parts and no error may be shown.
# Cases: plain, slowgarage (each model takes the page long), modelslast (no model before the city stands), citylast, noworker, slowworkers (every message late), slowline, wideplain and wide (640 x 360 with a mouse; wide with a slow garage). Each size is compared with the first start of its own size
# Also: every shader of a vehicle or the player's car must know the baked light (lt_sun). With --live, what each kind of thing hands to its shaders must be the same as in that build, but for the mirror's own.
import sys,os,json,threading,functools,http.server
from collections import Counter
from playwright.sync_api import sync_playwright
LIVE=[a[7:] for a in sys.argv[1:] if a.startswith('--live=')];A=[a for a in sys.argv[1:] if not a.startswith('--live=')];D=A.pop(0) if A and os.path.isdir(A[0]) else os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','dist')
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(s,*a):pass
def serve(D):
    v=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=D));v.daemon_threads=True;threading.Thread(target=v.serve_forever,daemon=True).start();return v
srv=serve(D);old=serve(LIVE[0]) if LIVE else None
# what the shaders of each thing are given: name of the thing (up to the root) -> lists of uniforms
GIVEN="""()=>{const S=SOMA,g=S.app.graphicsDevice.gl,K={},P=new Map(),names=p=>{if(!P.has(p)){const L=[];for(let i=0,n=g.getProgramParameter(p,g.ACTIVE_UNIFORMS);i<n;i++)L.push(g.getActiveUniform(p,i).name.replace('[0]',''));P.set(p,L.filter(x=>!/^mir_/.test(x)).sort().join())}return P.get(p)};
for(const l of S.app.scene.layers.layerList)for(const m of [...l.meshInstances,...l.shadowCasters]){let n=m.node,k=[];while(n&&n!==S.app.root){k.unshift(n.name);n=n.parent}k=k.join('/');const c=m._shaderCache;if(!c)continue;for(const q of c.values()){const s=q&&q.shader,p=s&&s.impl&&s.impl.glProgram;if(p)(K[k]=K[k]||new Set()).add(names(p))}}
const o={};for(const k in K)o[k]=[...K[k]].sort();return o}"""
HOOK="""{const wait=ms=>new Promise(r=>setTimeout(r,ms)),on=(name,f)=>{let v;Object.defineProperty(window,name,{configurable:true,get:()=>v,set:x=>{v=x;Promise.resolve().then(()=>f(x))}})},stood=(async()=>{while(!(window.STAGE&&/people|warming|picture/.test(STAGE.now||'')))await wait(50)})();
const models=go=>on("Load",L=>{const o=L.models;L.models=give=>o(async(n,g)=>{await go(n);return give(n,g)})});const C='CASE';
if(C==='slowgarage'||C==='wide')models(()=>wait(120));if(C==='modelslast')models(()=>stood);if(C==='noworker')window.Worker=function(){throw new Error('none')};
if(C==='citylast')on('Builder',B=>{const o=B.wait;B.wait=function*(){yield wait(25000);return yield*o()}});
if(C==='slowworkers'){const W=window.Worker;window.Worker=class{constructor(u){this.w=new W(u);let last=Promise.resolve();this.w.onmessage=e=>last=last.then(()=>wait(30)).then(()=>this.onmessage&&this.onmessage(e));this.w.onerror=e=>this.onerror&&this.onerror(e)}postMessage(...a){this.w.postMessage(...a)}terminate(){this.w.terminate()}}}}"""
LOOK="""()=>{const S=SOMA,L=[];for(const l of S.app.scene.layers.layerList)for(const m of l.meshInstances)L.push([m.material&&m.material.name||'',m.mesh.vertexBuffer?m.mesh.vertexBuffer.numVertices:0,m.mesh.primitive[0].count,m.castShadow?1:0].join());return {parts:L.sort(),groups:Object.keys(S.groups).sort().map(k=>k+':'+S.groups[k].mis.length),why:document.getElementById('why').textContent}}"""
CASES=A or ['plain','slowgarage','modelslast','citylast','noworker','slowworkers','slowline','wideplain','wide'];first={};bad=0
with sync_playwright() as p:
    for c in (['live'] if old else [])+CASES:
        b=p.chromium.launch(executable_path=os.environ.get('CHROME') or None,args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox']);x=b.new_context(**(dict(viewport={'width':640,'height':360}) if c[:4]=='wide' else dict(viewport={'width':390,'height':844},is_mobile=True,has_touch=True)));g=x.new_page();g.add_init_script(HOOK.replace('CASE',c));E=[]
        g.on('pageerror',lambda e:E.append(str(e)[:200]));g.on('console',lambda m:E.append(m.text[:200]) if m.type=='error' else None)
        if c=='slowline':s=x.new_cdp_session(g);s.send('Network.enable');s.send('Network.emulateNetworkConditions',{'offline':False,'latency':150,'downloadThroughput':4*125000,'uploadThroughput':1e5})
        g.goto(f'http://127.0.0.1:{(old if c=="live" else srv).server_port}/index.html?test',wait_until='commit')
        try:g.wait_for_function('window.READY||null',timeout=200000,polling=300);r=str(g.evaluate('String(READY)'))
        except Exception as e:r='too slow'
        w=g.evaluate(LOOK) if r=='1' else None;n='';u=g.evaluate(GIVEN) if r=='1' else {}
        if c=='live':
            given=u;print('live',len(u),'kinds of things');b.close();continue
        if w:
            cars={k:v for k,v in u.items() if k.split('/')[0] in('fleet','player')};dark=[k for k,v in cars.items() if not any('lt_sun' in x.split(',') for x in v)]
            if not cars or dark:n+=f'without the city light: {dark[:6] if cars else "no vehicle found"} '
            if old and c=='plain':
                away=[(k,[sorted(set(','.join(given.get(k,[])).split(','))^set(','.join(u.get(k,[])).split(',')))][0][:8]) for k in sorted(set(given)|set(u)) if given.get(k)!=u.get(k)]
                if away:n+=f'{len(away)} kinds of things are given something else than in live: {away[:8]} '
        if w:
            size='wide' if c[:4]=='wide' else 'phone'
            if size not in first:first[size]=(c,w)
            else:
                ref=first[size];a=ref[1];d=[k for k in ('groups','parts') if a[k]!=w[k]]
                if d:n+='differs from '+ref[0]+': '+str({k:[list((Counter(a[k])-Counter(w[k])).items())[:4],list((Counter(w[k])-Counter(a[k])).items())[:4]] for k in d})[:500]
        ok=r=='1' and not E and not n and not w['why'];bad+=not ok;print('ok  ' if ok else 'BAD ',c,len(w['parts']) if w else r[:300],n,E[:2],flush=True);b.close()
print('all ok' if not bad else f'{bad} bad');sys.exit(bool(bad))
