"""Turns out_tech.json (who has an office where, with sources) and tech_doors.json (where each front door is, measured by tech_doors.js) into src/tech_list.js.
Kept: evidence rated high or medium. Left out: old filings (rated low), ones marked former, and those without a building in the model.
Order: python3 data/tools/tech_make.py, node data/tools/tech_doors.js, python3 data/tools/tech_make.py"""
import json,re,collections,os
D=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
L=json.load(open(D+'/out_tech.json'));C=json.load(open(D+'/../src/city.json'));bid=set(C['bid'])-{None}
DOORS=json.load(open(D+'/tech_doors.json')) if os.path.exists(D+'/tech_doors.json') else {}
# companies whose business isn't AI: they come after the AI ones wherever there isn't room for all
OTHER=set('OpenGov|Cloudflare|Brex|SignalFire|Contentful|Splunk|GitHub|GoodRx|Doximity|Bright Data|btrax|NewDealDesign|Network Right|Nestment|Side|SAP|Sony Interactive Entertainment|Gigs|Fermat|Arable|CompareNetworks|Appdome|Aarki|Antler|Peak XV Partners|Situational Awareness|Alkeon Capital|Menlo Ventures|DCVC|Sapphire Ventures|Amplify Partners|Bessemer Venture Partners|Aircall|CRV|Lightspeed|Founders Circle Capital|Lowercase Capital|South Park Commons|Index Ventures|Andreessen Horowitz|Counterpart Ventures|Uncountable|Etleap|Svix|Fastly|Woz|Robotics Center|Reservoir Neuroscience|Probably Genetic|Abby Care|Autonomy Bio|DNAForge|Nuna|Alio|Fathom|Bastion|Nash|Levro|TechSoup|Wallarm|Civ Robotics|Toi Labs|Haus'.split('|'))
SHORT={'Parallel Web Systems':'Parallel','Sony Interactive Entertainment':'Sony Interactive','Autonomous Marketing SF':'Autonomous Marketing','Bessemer Venture Partners':'Bessemer','Andreessen Horowitz':'a16z','Founders Circle Capital':'Founders Circle','Reactor Technologies':'Reactor','Reservoir Neuroscience':'Reservoir Neuro'}
KNOWN=set('Cognition|Glean|Brex|Cloudflare|OpenEvidence|World Labs|Factory|Recall.ai|Profound|Pylon|Parallel Web Systems|Sixtyfour|Hyperbound|Flux|Nebius|Vizcom|Runpod|Foundation|Hayden AI|Juicebox|HockeyStack|Harper|HumanSignal|Pocket|Unify|Braintrust|Andromeda Robotics|Alembic|OpenGov|Graphon Labs|Onlook|E2B|Core Automation|Causal Labs|Stuut|Scribe'.split('|'))
SKIP={'AGI Context'} # its filing may be only a mail address
ROWS=14 # a directory longer than this can't be read any more
by=collections.OrderedDict()
def unit(x,no):
    m=re.search(r'\b(Ste|Suite|Fl|Unit|#)\s*([\w-]+)',x['address'].split(',',1)[1] if ',' in x['address'] else '')
    if m:return ('FL ' if m[1]=='Fl' and len(m[2])<3 else '')+m[2].upper()
    return ''
for x in L:
    if not x['inside'] or x['status'] in('former','unclear') or x.get('confidence') not in('high','medium') or x['building'] not in bid:continue
    n=re.sub(r'\s*\(.*?\)','',x['name']).strip()
    if n in SKIP:continue
    st=re.sub(r' (St|Pl|Street|Jr St)$','',x['street'])
    b=by.setdefault((x['building'],st),dict(no=[],n=[]));no=str(x['number'])
    if no not in b['no']:b['no'].append(no)
    if n not in [q['n'] for q in b['n']]:b['n'].append(dict(n=n,no=no,u=unit(x,no),r=(n not in KNOWN,n in OTHER,x['confidence']!='high',-int(x['date'].replace('-','').ljust(6,'0')))))
out=[]
for (k,st),b in by.items():
    b['n'].sort(key=lambda q:q['r']);first=[SHORT.get(q['n'],q['n']) for q in b['n'][:3]];keep=b['n'][:ROWS];nos=sorted(b['no'],key=int);no=nos[0]+(('–' if len(nos)>2 else '/')+nos[-1] if len(nos)>1 else '')
    num=lambda q:int((re.search(r'\d+',q['u']) or [0,0])[0] or 0)*(100 if q['u'].startswith('FL') else 1) or 99999
    keep.sort(key=lambda q:(num(q),q['n'].lower()))
    sign=next(([x['sign']['kind'],SHORT.get(x['name'],x['name']),*x['sign'].get('at',[])] for x in L if x['building']==k and x.get('sign') and x['sign']['kind']!='building'),0)
    out.append([k,st,no,[[q['u'] or (q['no'] if len(nos)>1 else ''),SHORT.get(q['n'],q['n'])] for q in keep],first,sign,DOORS.get(k+'|'+st)])
open(D+'/../src/tech_list.js','w').write('// written by data/tools/tech_make.py: building, street, number, [suite, office] for the plate at the door, the first three (best known AI companies first), outdoor sign if a\n// photo shows one [kind, name, x, z, height], front door [x, z, distance of the door leaf behind the wall, half width of the opening, plate x, plate z, how far the plate stands out, 1 = a wall to hang on]\nwindow.TECH = [\n'+',\n'.join(json.dumps(o,ensure_ascii=False,separators=(',',':')) for o in out)+'\n];\n')
if __name__=='__main__':
    print(len(out),'buildings',sum(len(o[3]) for o in out),'offices,',sum(1 for q in by.values() for r in q['n'] if r['n'] not in OTHER),'AI companies, without a door:',[o[0] for o in out if not o[6]])
