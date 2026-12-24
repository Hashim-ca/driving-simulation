# The driving display without the 3D picture: over still pictures of the game (arguments: pictures) or plain colours, in portrait, landscape and desktop sizes.
# Prints the contrast of every word against what lies behind it: the darkest and lightest 2% of the pixels. CHROME=... python3 tests/hud.py out_prefix [picture ...]
import sys,os,re,json,io,threading,http.server,functools
from playwright.sync_api import sync_playwright
from PIL import Image
R=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..');H=functools.partial(http.server.SimpleHTTPRequestHandler,directory=R);http.server.SimpleHTTPRequestHandler.log_message=lambda *a:None
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),H);threading.Thread(target=srv.serve_forever,daemon=True).start();U=f'http://127.0.0.1:{srv.server_port}/'
page=re.sub(r'<script.*?</script>','',open(R+'/src/index.html').read(),flags=re.S).replace('<head>',f'<head><base href="{U}">');main=open(R+'/src/main.js').read();a=main.index('  let mapImg');b=main.index('  // ---------- controls');MAP=main[a:b]
EXTRA=open(R+'/src/edge.js').read()
JS="""async([map,edge])=>{const d=await (await fetch('src/city.json')).json();const $=id=>document.getElementById(id);document.body.className='drive';let names=[];for(const [n,L] of d.names)for(const l of L)for(let i=0;i+3<l.length;i+=2)names.push([n,l[i]/100,l[i+1]/100,l[i+2]/100,l[i+3]/100]);
const P={x:276,z:-20,yaw:.12},ride={target:{tx:300,tz:-150}},Sim={cars:[{x:273,z:-60},{x:280,z:10},{x:240,z:-62},{x:300,z:-66}]};const Edge={};Edge.map=new Function('Edge','return '+edge.match(/Edge\\.map = (.*);/)[1])(Edge);
const api=new Function('$','P','ride','Sim','Edge','names',map+';return{makeMap,drawMap}')($,P,ride,Sim,Edge,names);api.makeMap(d);window.go=(o)=>{Object.assign(P,o.P||{});Object.assign(ride.target,o.T||{});api.drawMap();for(const k in o.text)$(k).textContent=o.text[k];document.body.className='drive '+(o.cls||'');$('toast').classList.toggle('on',!!o.toast);$('revs').style.transform='scaleX('+(o.rev||.4)+')';for(const id of ['gas','brake']){const v=o.on===id?(o.fill??1):0,b=$(id);b.classList.toggle('on',v>0);b.querySelector('i').style.transform='translateY('+(100-v*100)+'%)';b.querySelector('b').style.transform='translateY('+(v*100-100)+'%)'}$('arrow').style.transform='rotate('+(o.arrow||0)+'deg)';$('knob').style.transform='translateX('+(o.wheel||0)+'%)';document.body.style.background=o.bg};await document.fonts.ready;await Promise.all([document.fonts.load('500 20px Barlow'),document.fonts.load('600 20px Barlow')])}"""
lum=lambda c:sum(w*(v/12.92 if v<=.03928 else ((v+.055)/1.055)**2.4) for w,v in zip((.2126,.7152,.0722),[x/255 for x in c[:3]]))
S=[dict(text=dict(job='Pick up at',dest='Nirvana Soul',addr='100 Brannan St',dist='240 ft',clock='',cash='$128',mph='27',gear='3',street='2nd St & Brannan St'),arrow=24,rev=.55,cls='moving',P=dict(x=276,z=-20,yaw=.12),T=dict(tx=268,tz=-118)),
 dict(text=dict(job='Drop off at',dest='Hakashi Sushi Bar & Grill',addr='520 3rd St',dist='0.4 mi',clock='48 s',cash='$1204',mph='8',gear='2',street='The Embarcadero',tA='Passenger in',tB='Watch the bumps. They cost you the tip.'),arrow=-70,rev=.3,toast=1,on='brake',wheel=-40,P=dict(x=668,z=52,yaw=-.85),T=dict(tx=20,tz=-140)),
 dict(text=dict(job='Pick up at',dest='Delancey Street Restaurant',addr='600 The Embarcadero',dist='960 ft',clock='',cash='$0',mph='34',gear='4',street='King St'),arrow=130,rev=.93,on='gas',fill=.52,cls='moving',wheel=20,P=dict(x=60,z=254,yaw=-1.57),T=dict(tx=140,tz=250)),
 dict(text=dict(job='Drop off at',dest='SAJJ Mediterranean',addr='270 Brannan St',dist='90 ft',clock='Late',cash='$36',mph='0',gear='N',street='South Park',tA='+$14.20',tB='Smooth and on time'),arrow=0,toast=1,rev=.12,P=dict(x=150,z=-141,yaw=-1.57),T=dict(tx=170,tz=-160))]
if __name__=='__main__':
    out=sys.argv[1];pics=sys.argv[2:];SIZES=[('p',390,844),('f',390,660),('l',844,390),('d',1440,900),('s',360,640),('m',320,568),('n',568,320)]
    with sync_playwright() as p:
        b=p.chromium.launch(executable_path=os.environ.get('CHROME') or None,args=['--no-sandbox','--disable-gpu'])
        for tag,w,h in SIZES:
            g=b.new_page(viewport={'width':w,'height':h},device_scale_factor=2 if tag!='d' else 1);g.on('pageerror',lambda e:print('PE',e));g.route(U+'x',lambda r:r.fulfill(body=page,content_type='text/html'));g.goto(U+'x');g.evaluate(JS,[MAP,EXTRA]);low={}
            import base64
            for i,s in enumerate(S if tag=='p' else S[1:3]):
                f=pics[i%len(pics)] if pics else None;bg='url(data:image/png;base64,'+base64.b64encode(open(f,'rb').read()).decode()+') center/cover' if f else '#fff'
                g.evaluate('o=>go(o)',{**s,'bg':bg});g.wait_for_timeout(700);g.screenshot(path=f'{out}{tag}{i}.png')
            for name,bg in [('white','#fff'),('concrete','#c9c2b4'),('asphalt','#35383b'),('sky','#8db9e0')]:
                g.evaluate('o=>go(o)',{**S[1],'bg':bg,'on':'','cls':'moving'});g.wait_for_timeout(600);g.add_style_tag(content='.hidetext *{color:transparent!important;text-shadow:none!important}')
                g.evaluate("document.body.classList.add('hidetext')");g.wait_for_timeout(700);im=Image.open(io.BytesIO(g.screenshot())).convert('RGB');k=im.width/w
                for id in ['job','dest','addr','dist','clock','cash','mph','street','tA','tB','brake','gas']:
                    r=g.evaluate("id=>{const e=document.getElementById(id),c=document.createRange();c.selectNodeContents(e.querySelector('i')?e.firstChild:e);const r=c.getBoundingClientRect();return [r.x,r.y,r.right,r.bottom]}",id);px=sorted(lum(q) for q in im.crop([int(v*k) for v in r]).get_flattened_data()) if r[2]-r[0]>1 else [0];hi=px[int(len(px)*.98)-1];lo=px[int(len(px)*.02)];c=dict(clock='#ffb199',street='#101416',job='#dfe5e8',addr='#dfe5e8',tB='#dfe5e8').get(id,'#ffffff');t=lum([int(c[i:i+2],16) for i in (1,3,5)]);low.setdefault(name,{})[id]=round((lo+.05)/(t+.05) if id=='street' else (t+.05)/(hi+.05),1)
                g.evaluate("document.body.classList.remove('hidetext')")
            for n,v in low.items():print(tag,n,json.dumps(v))
            print(tag,'boxes',g.evaluate("""()=>{const q=['card','map','pay','tools','slide','brake','slip','gas','dash','street','toast'].map(id=>[id,document.getElementById(id).getBoundingClientRect()]);const o=[];for(let i=0;i<q.length;i++)for(let j=i+1;j<q.length;j++){const[a,r]=q[i],[b,s]=q[j];if(a+b!=='mappay'&&Math.min(r.right,s.right)-Math.max(r.x,s.x)>1&&Math.min(r.bottom,s.bottom)-Math.max(r.y,s.y)>1)o.push(a+'/'+b)}return 'overlaps: '+o.join(' ')+' out: '+q.filter(([a,r])=>r.x<0||r.y<0||r.right>innerWidth||r.bottom>innerHeight).map(q=>q[0])}"""))
            g.close()
        b.close()
