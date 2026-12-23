# The page as a phone has it, in Safari's engine: python3 tests/phone.py dist out_folder   (PLAYWRIGHT_BROWSERS_PATH where WebKit lies)
# Turns the phone while driving and holds the display against the edges, checks that nothing scrolls or zooms, that Safari's own gestures stay out of the thumbs' way,
# and that the sound starts at the first finger-up, comes back after the game was left, also when that takes no longer than a blink, and stays off when it was switched off.
import sys,os,time,base64,threading,functools,http.server
from playwright.sync_api import sync_playwright
http.server.SimpleHTTPRequestHandler.log_message=lambda *a:None;srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(http.server.SimpleHTTPRequestHandler,directory=sys.argv[1]));threading.Thread(target=srv.serve_forever,daemon=True).start()
O=sys.argv[2];bad=[]
def state(g,want): # a busy machine takes its time
    for i in range(40):
        s=g.evaluate('()=>window.CTX&&CTX.state')
        if s==want:break
        time.sleep(.25)
    return s
def ok(name,v,want=True):
    good=v==want;print('ok  ' if good else 'FAIL',name,'' if good else f': {v}',flush=True);good or bad.append(name)
FAKE=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'sound.js')).read().split('`')[1] # a sound engine that behaves like Safari's
BOX="""()=>{const v=[innerWidth,innerHeight],c=document.getElementById('c').getBoundingClientRect(),ids=['card','map','tools','slide','brake','slip','gas','dash','street'],out=[],hit=[],R=ids.map(i=>[i,document.getElementById(i).getBoundingClientRect()]).filter(q=>q[1].width);for(const[i,r]of R)if(r.x<0||r.y<0||r.right>v[0]+.5||r.bottom>v[1]+.5)out.push(i);for(let i=0;i<R.length;i++)for(let j=i+1;j<R.length;j++){const a=R[i][1],b=R[j][1];if(Math.min(a.right,b.right)-Math.max(a.x,b.x)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.y,b.y)>1)hit.push(R[i][0]+'/'+R[j][0])}
const g=SOMA.app.graphicsDevice;return{out,hit,fills:c.x<=0&&c.y<=0&&c.right>=v[0]&&c.bottom>=v[1],shape:+Math.abs(g.width/g.height-c.width/c.height).toFixed(2)<.02,still:scrollX===0&&scrollY===0}}"""
with sync_playwright() as p:
    b=p.webkit.launch();ctx=b.new_context(**p.devices['iPhone 14']);g=ctx.new_page();g.set_default_timeout(500000);g.on('pageerror',lambda e:(bad.append('script'),print('PE',str(e)[:300])));g.on('console',lambda m:(bad.append('console'),print('C',m.text[:300])) if m.type=='error' and '404' not in m.text and 'Failed to load' not in m.text else None);g.on('crash',lambda *a:(bad.append('crash'),print('CRASH')))
    g.add_init_script(FAKE);t=time.time();g.goto(f'http://127.0.0.1:{srv.server_port}/test.html?test',wait_until='commit');g.wait_for_function('window.READY');print('ready after',round(time.time()-t),'s',flush=True);ok('the game is ready',g.evaluate('READY'),1)
    g.evaluate("()=>{const S=SOMA;S.start();S.app.off('update',S.frame);for(let i=0;i<10;i++)S.frame(1/30)}")
    seen=g.evaluate("""()=>new Promise(r=>{const S=SOMA;S.app.once('frameend',()=>{const c=document.createElement('canvas');c.width=c.height=24;const x=c.getContext('2d');x.drawImage(document.getElementById('c'),0,0,24,24);const d=x.getImageData(0,0,24,24).data,n=new Set();for(let i=0;i<d.length;i+=4)n.add((d[i]>>4)+','+(d[i+1]>>4)+','+(d[i+2]>>4));r([n.size,document.getElementById('c').toDataURL('image/jpeg',.9)])});S.app.renderNextFrame=true})""")
    open(O+'/phone.jpg','wb').write(base64.b64decode(seen[1].split(',')[1]));ok('the city is drawn, not one flat colour',seen[0]>20)
    for n,w,h in [('upright',390,664),('upright, bars closed',390,844),('across',750,342),('across, bars closed',844,390),('small',360,560),('large',430,932)]:
        g.set_viewport_size({'width':w,'height':h});time.sleep(.6);g.evaluate("()=>{SOMA.app.resizeCanvas();SOMA.app.updateCanvasSize();for(let i=0;i<4;i++)SOMA.frame(1/30)}");r=g.evaluate(BOX)
        ok(n+': all within the screen',r['out'],[]);ok(n+': nothing on top of another',r['hit'],[]);ok(n+': the picture fills the screen',r['fills']);ok(n+': the picture is not stretched',r['shape']);ok(n+': the page has not moved',r['still'])
    ok('a touch on the steering side is taken from Safari',g.evaluate("()=>['steer','ped'].every(i=>!document.getElementById(i).dispatchEvent(new Event('touchstart',{bubbles:true,cancelable:true})))"))
    ok('no text can be selected, no menu on a long press',g.evaluate("()=>{const s=getComputedStyle(document.getElementById('dest'));return (s.webkitUserSelect||s.userSelect)==='none'&&getComputedStyle(document.body).touchAction==='none'&&!document.body.dispatchEvent(new Event('contextmenu',{bubbles:true,cancelable:true}))}"))
    ok('no sound engine before the first touch',g.evaluate("()=>!window.CTX"));g.touchscreen.tap(200,330);time.sleep(1);ok('sound runs after the first finger-up',state(g,'running'),'running')
    hide="v=>{Object.defineProperty(document,'hidden',{get:()=>v,configurable:true});document.dispatchEvent(new Event('visibilitychange'))}"
    g.evaluate(hide,True);time.sleep(.5);ok('sound stops when the game is left',state(g,'suspended'),'suspended');g.evaluate(hide,False);time.sleep(.5);ok('and comes back',state(g,'running'),'running')
    g.evaluate("h=>{const f=eval(h);f(true);f(false)}",hide);time.sleep(.6);ok('also when that took no longer than a blink',state(g,'running'),'running')
    g.evaluate("()=>{CTX.state='interrupted';CTX.onstatechange&&CTX.onstatechange()}");g.touchscreen.tap(200,330);time.sleep(.5);ok('a touch wakes it after a phone call',state(g,'running'),'running')
    g.evaluate("()=>document.getElementById('mute').click()");time.sleep(.8);ok('switched off: silent',state(g,'suspended'),'suspended');g.evaluate(hide,True);time.sleep(.2);g.evaluate(hide,False);g.touchscreen.tap(200,330);time.sleep(.5);ok('and silent after coming back',state(g,'suspended'),'suspended');ok('and on the next visit',g.evaluate("localStorage.getItem('soma-mute')"),'1')
    g.set_viewport_size({'width':390,'height':844});g.evaluate("()=>{SOMA.app.resizeCanvas();for(let i=0;i<4;i++)SOMA.frame(1/30);SOMA.app.renderNextFrame=true}");time.sleep(4);g.screenshot(path=O+'/phone.png',timeout=120000);b.close()
print('PHONE','FAILED: '+', '.join(dict.fromkeys(bad)) if bad else 'ok');sys.exit(1 if bad else 0)
