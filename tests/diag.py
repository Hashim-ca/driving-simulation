import sys,time,json,os
D=sys.argv[1] if len(sys.argv)>1 else os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','dist')
from playwright.sync_api import sync_playwright
import http.server,threading,functools,subprocess
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(s,*a):pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=D));threading.Thread(target=srv.serve_forever,daemon=True).start()
HOOK='''(()=>{const P=WebGL2RenderingContext.prototype,lp=P.linkProgram;window.PR=[];P.linkProgram=function(p){PR.push(p);window.GLX=this;return lp.call(this,p)};
window.TX=new Map();let cur={};const bt=P.bindTexture;P.bindTexture=function(t,x){cur[t]=x;return bt.call(this,t,x)};
window.ALLOC={rb:0};const rs=P.renderbufferStorageMultisample;P.renderbufferStorageMultisample=function(t,s,f,w,h){(ALLOC.list=ALLOC.list||[]).push(['rb',s,w,h]);return rs.apply(this,arguments)};
const ts=P.texStorage2D;P.texStorage2D=function(t,l,f,w,h){(ALLOC.tx=ALLOC.tx||[]).push([w,h,l,f]);return ts.apply(this,arguments)};
const ti=P.texImage2D;P.texImage2D=function(...a){if(a[1]===0&&a.length>=9)(ALLOC.ti=ALLOC.ti||[]).push([a[3],a[4],a[2]]);return ti.apply(this,a)}})()'''
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get('CHROME') or None,args=['--enable-precise-memory-info','--js-flags=--expose-gc','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox'])
    pg=b.new_page(viewport={'width':390,'height':844},device_scale_factor=3,is_mobile=True,has_touch=True);pg.add_init_script(HOOK);pg.route('**/fonts.g*/**',lambda r:r.abort())
    pg.on('console',lambda m:print('LOG',m.text[:200]) if m.type=='error' else None)
    t=time.time();pg.goto(f'http://127.0.0.1:{srv.server_port}/index.html?test{os.environ.get("QUERY","")}',wait_until='commit',timeout=200000);peak=0;tr=[]
    while time.time()-t<200:
        try:h,r,m=pg.evaluate("[performance.memory.usedJSHeapSize/1e6|0,window.READY,document.getElementById('msg')?.textContent]")
        except Exception:continue
        o=[int(l.split()[1]) for l in subprocess.run("ps -eo args,rss --sort=-rss | grep 'type=renderer' | grep -v grep | awk '{print \"x\",$NF}'",shell=True,capture_output=True,text=True).stdout.splitlines()]
        tr.append((round(time.time()-t,1),h,max(o or [0])//1000));
        if r:break
        time.sleep(.15)
    print('trace t,heap,rss',tr[::max(1,len(tr)//25)],'PEAK',max(x[1] for x in tr),max(x[2] for x in tr))
    print(pg.evaluate("""async()=>{const S=SOMA;S.start();for(const [x,z,y] of [[150,-141,0],[668,52,0],[60,254,1.5],[-277,60,0]]){S.tp(x,z,y);for(let i=0;i<4;i++)S.frame(1/30);S.app.renderNextFrame=true;await new Promise(r=>setTimeout(r,1500))}
    const g=GLX,o=[];for(const p of PR){if(!g.isProgram(p)||!g.getProgramParameter(p,g.LINK_STATUS))continue;const n=g.getProgramParameter(p,g.ACTIVE_UNIFORMS);let s=0,nm=[];for(let i=0;i<n;i++){const u=g.getActiveUniform(p,i);if([35678,35680,35682,36289,35679,36306,36298].includes(u.type)){s+=u.size;nm.push(u.name)}}const vs=g.getAttachedShaders(p)||[];o.push([s,nm.join()])}o.sort((a,b)=>b[0]-a[0]);
    const T=[...S.app.graphicsDevice.textures].map(t=>[Math.round(t.gpuSize/1e5)/10,t.name,t.width,t.height,t.format]).sort((a,b)=>b[0]-a[0]).slice(0,30);
    return JSON.stringify({programs:PR.length,samplers:o.slice(0,6),hist:o.map(x=>x[0]),T,rb:ALLOC.list,canvas:[document.getElementById('c').width,document.getElementById('c').height],vram:S.app.graphicsDevice._vram})}"""))
    b.close()
