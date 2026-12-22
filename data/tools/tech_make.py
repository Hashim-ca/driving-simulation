"""Turns out_tech.json into src/tech_list.js: buildings with the offices to show. Kept: evidence rated high or medium. Left out: old filings (rated low), ones marked former, and those without a building."""
import json,re,collections,os
D=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
L=json.load(open(D+'/out_tech.json'));C=json.load(open(D+'/../src/city.json'));bid=set(C['bid'])-{None};by=collections.OrderedDict()
BIG={'Glean','Cloudflare','Brex','OpenGov','Recall.ai','Flux','Contentful','SignalFire','Cognition','World Labs','OpenEvidence','Nebius','Runpod','Sixtyfour','SAP','Parallel Web Systems','Profound','Hyperbound','Sony Interactive Entertainment','Vizcom','Splunk','Side','GitHub','Foundation','Valon','Alembic','Braintrust','Pocket','Simple AI','Unify','Svix','HumanSignal','Juicebox','Stuut','Onlook','Robot.com','Haus','Trilobio','Fastino','Andromeda Robotics'}
L.append(dict(name='GitHub',number='88',street='Colin P Kelly',building='B062',inside=True,status='likely',confidence='medium',date='2023-02'))
SKIP={('B141','Cognition'),('B063','AGI Context')}; short={'Parallel Web Systems':'Parallel','Sony Interactive Entertainment':'Sony Interactive','The San Francisco AI Factory':'SF AI Factory','Autonomous Marketing SF':'Autonomous Marketing'}
for x in L:
    if not x['inside'] or x['status']=='former' or x.get('confidence') not in('high','medium') or x['building'] not in bid:continue
    n=re.sub(r'\s*\(.*?\)','',x['name']).strip()
    if (x['building'],n) in SKIP:continue
    if 'cafes' in x.get('evidence',''):continue
    b=by.setdefault(x['building'],dict(st=re.sub(r' (St|Pl|Street)$','',x['street']),no=str(x['number']),n=[])); r=(0 if x.get('confidence')=='high' else 1,0 if n in BIG else 1,-int(x['date'].replace('-','')))
    if n not in [q[1] for q in b['n']]:b['n'].append((r,short.get(n,n),n in BIG or x.get('confidence')=='high'))
out=[]
for k,b in by.items():
    b['n'].sort(); names=[q[1] for q in b['n']]; big=[q[1] for q in b['n'] if q[2]][:3] or names[:1]; out.append([k,b['st'],b['no'],names,len(big)])
open(D+'/../src/tech_list.js','w').write('// written by data/tools/tech_make.py: building, street, number, offices, how many of them go on the projecting sign\nwindow.TECH = '+json.dumps(out,ensure_ascii=False)+';\n');print(len(out),sum(len(o[3]) for o in out));[print(o) for o in out]
