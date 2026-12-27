#!/usr/bin/env python3
"""Where the time of a start goes: python3 tests/prof.py BUILD [out.json] [chars]. Build with PLAIN=1 for readable names:
  PLAIN=1 node -e "import('./scripts/build.mjs').then(m=>m.build({quiet:true,out:'/tmp/x'}))"
A cold real start until the car can be driven, with the browser's own sampling profiler on every thread (page, workers). Prints self and total time by function and by file for each thread."""
import sys,os,json,time,threading,http.server,functools,collections,tempfile
from playwright.sync_api import sync_playwright
D=sys.argv[1];OUT=sys.argv[2] if len(sys.argv)>2 else '';Q=type('H',(http.server.SimpleHTTPRequestHandler,),{'log_message':lambda *a:None})
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Q,directory=D));threading.Thread(target=srv.serve_forever,daemon=True).start()
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get('CHROME') or ('/usr/bin/google-chrome' if os.path.exists('/usr/bin/google-chrome') else None),args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox'])
    g=b.new_context(viewport={'width':390,'height':844},device_scale_factor=1,has_touch=True,is_mobile=True).new_page();f=tempfile.mktemp('.json')
    b.start_tracing(page=g,path=f,categories=['disabled-by-default-v8.cpu_profiler','v8','devtools.timeline','blink.user_timing'])
    t=time.time();g.goto(f'http://127.0.0.1:{srv.server_port}/index.html')
    for i in range(400):
        time.sleep(.25)
        if g.evaluate("!!window.READY"):break
    ms=g.evaluate("performance.now()");b.stop_tracing();print('ready after %.1f s wall'%(ms/1000));b.close()
T=json.load(open(f))['traceEvents'];os.remove(f);names={}
for e in T:
    if e['name']=='thread_name':names[(e['pid'],e['tid'])]=e['args']['name']
P=collections.defaultdict(lambda:{'nodes':{},'samples':[],'dt':[],'thr':''})
for e in T:
    if e['name']=='Profile':P[(e['pid'],e['id'])]['tid']=e['tid'];P[(e['pid'],e['id'])]['pid']=e['pid']
    if e['name']=='ProfileChunk':
        q=P[(e['pid'],e['id'])];d=e['args']['data'];c=d.get('cpuProfile',{})
        for n in c.get('nodes',[]):q['nodes'][n['id']]=n
        q['samples']+=c.get('samples',[]);q['dt']+=d.get('timeDeltas',[])
res=[]
for k,q in P.items():
    if not q['samples']:continue
    selfT=collections.Counter()
    for s,d in zip(q['samples'],q['dt']):selfT[s]+=max(0,d)/1000
    par={i:n.get('parent') for i,n in q['nodes'].items()};F=collections.Counter();TT=collections.Counter();FI=collections.Counter()
    def nm(i):
        c=q['nodes'][i]['callFrame'];u=c.get('url','').split('/')[-1].split('?')[0];return (c.get('functionName') or '(anon)')+' '+u+(':%d'%(c.get('lineNumber',-1)+1) if u else ''),u or c.get('functionName')
    for i,ms_ in selfT.items():
        a,u=nm(i);F[a]+=ms_;FI[u]+=ms_;seen=set();j=i
        while j is not None and j in q['nodes']:
            x=nm(j)[0]
            if x not in seen:seen.add(x);TT[x]+=ms_
            j=par[j]
    idle=F.pop('(idle)',0)+F.pop('(idle) ',0);idle=sum(v for a,v in list(F.items()) if a.startswith('(idle)'))+idle
    busy=sum(v for a,v in F.items() if not a.startswith('(idle)') and not a.startswith('(program)'))
    if busy<150:continue
    thr=names.get((q.get('pid'),q.get('tid')),'?');res.append((busy,thr,F,TT,FI))
res.sort(key=lambda r:-r[0])
for busy,thr,F,TT,FI in res:
    print('\n== %s  script %.0f ms, (program) %.0f, GC %.0f'%(thr,busy,sum(v for a,v in F.items() if a.startswith('(program)')),sum(v for a,v in F.items() if a.startswith('(garbage'))))
    print(' files:',', '.join('%s %.0f'%(a,v) for a,v in FI.most_common(16) if not a.startswith('(idle')))
    print(' self:');[print('   %6.0f  %s'%(v,a[:90])) for a,v in F.most_common(28) if not a.startswith('(idle)')]
    print(' with what they call:');[print('   %6.0f  %s'%(v,a[:90])) for a,v in TT.most_common(46) if not a.startswith(('(root)','(idle)'))]
if OUT:json.dump([[t,b_,dict(F.most_common(200)),dict(TT.most_common(300)),dict(FI)] for b_,t,F,TT,FI in res],open(OUT,'w'))
