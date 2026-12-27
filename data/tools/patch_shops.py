# replaces only `shops` in src/city.json from data/out_shops.json, the same way as bake.py
import json,re,os,sys
D=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
f=D+'/src/city.json';C=json.load(open(f));cm=lambda v:round(v*100);hc=lambda c:int(c[1:],16) if (c or '').startswith('#') else -1;S=[]
for q in json.load(open(D+'/data/out_shops.json')):
    pl=q.get('place')
    if not pl:continue
    vac=q['status']=='closed' or q['kind']=='vacant';nm='' if vac and not q.get('ghost') else re.sub(r'\s*\(.*?\)','',q['name']).strip()[:28]
    S.append([cm(pl['x']),cm(pl['z']),round(pl['yaw'],4),cm(pl['w']),nm,'vacant' if vac else q['kind'],str(q.get('number') or '')[:9],hc(q.get('sign')),hc(q.get('awning')),3 if q.get('shut') else {'open':0,'unsure':1}.get(q['status'],2),1 if q.get('terrace') and not q.get('shut') else 0,hc(q.get('signtext'))])
o=os.path.getsize(f);C['shops']=S;json.dump(C,open(f,'w'),separators=(',',':'),ensure_ascii=False);print(len(S),'shops, city.json',o,'->',os.path.getsize(f))
