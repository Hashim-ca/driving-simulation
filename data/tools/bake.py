import json,re,math,collections,hashlib,xml.etree.ElementTree as ET,numpy as np
from geo import *
from shapely.geometry import box as sbox,MultiLineString
from shapely.ops import polygonize,unary_union,snap
from shapely.strtree import STRtree
from shapely.prepared import prep
from scipy.interpolate import griddata
from scipy.ndimage import gaussian_filter
import mapbox_earcut as ec
J=lambda f:json.load(open(f+'.json'))
hsh=lambda s:int(hashlib.md5(str(s).encode()).hexdigest()[:8],16)
rnd=lambda s:(hsh(s)%10000)/10000
OUT={}
R=ET.parse('merged.osm').getroot();OSH=(1.3,1.4) # OpenStreetMap and the aerial sit about 1.9 m off the city's survey (datum shift)
ND={n.get('id'):(lambda q:(q[0]+OSH[0],q[1]+OSH[1]))(loc(float(n.get('lat')),float(n.get('lon')))) for n in R.iter('node')}
T=lambda e:{t.get('k'):t.get('v') for t in e.findall('tag')}
NT=[(ND[n.get('id')],T(n)) for n in R.iter('node') if n.find('tag') is not None]
WY=[([ND[x.get('ref')] for x in w.findall('nd')],T(w),w.get('id'),[x.get('ref') for x in w.findall('nd')]) for w in R.iter('way')]
X0,X1,Z0,Z1=-440,1240,-456,440;REG=sbox(X0,Z0,X1,Z1);PLAY=(-345,1012,-292,312)
# ---------- elevation
pts=[];val=[]
for c in []:
    g=lshape(shape(c['the_geom']))
    for l in(g.geoms if hasattr(g,'geoms') else [g]):
        for d in np.arange(0,l.length,6):p=l.interpolate(d);pts.append((p.x,p.y));val.append(float(c['elevation'])*.3048)
S=8;gx=np.arange(X0,X1+1,S);gz=np.arange(Z0,Z1+1,S);GX,GZ=np.meshgrid(gx,gz)
DEM=np.load('aer/dem.npy').astype(float)-3.45  # USGS 3DEP bare-earth lidar, NAVD88 shifted so the promenade is about 0
Dm=gaussian_filter(DEM,1.6)
def dem(x,z):
    i=min(max(x+440-.5,0),Dm.shape[1]-1.01);j=min(max(z+456-.5,0),Dm.shape[0]-1.01);a=int(i);b=int(j);u=i-a;v=j-b
    return (Dm[b,a]*(1-u)+Dm[b,a+1]*u)*(1-v)+(Dm[b+1,a]*(1-u)+Dm[b+1,a+1]*u)*v
import os
if os.path.exists('aer/H.npy'):H=np.load('aer/H.npy')
else:
    H=np.array([[dem(x,z) for x in gx] for z in gz]);H=np.maximum(H,-.35)
    # streets are level across their width: nodes near a centre line take the (smoothed) centre-line height
    RD=[LineString(p) for p,t,_,_ in WY if t.get('highway') in('primary','secondary','tertiary','residential','unclassified') and len(p)>1 and int(re.sub('[^0-9-]','',t.get('layer','0')) or 0)==0 and t.get('bridge')!='yes' and t.get('tunnel')!='yes']
    RT=STRtree(RD)
    def along(l,d):
        w=0;s_=0
        for o in(-14,-10,-6,-3,0,3,6,10,14):
            q=l.interpolate(min(max(d+o,0),l.length));k=math.exp(-(o/8)**2);s_+=k*dem(q.x,q.y);w+=k
        return s_/w
    for j,z in enumerate(gz):
        for i,x in enumerate(gx):
            p=Point(x,z);k=[RD[q] for q in RT.query(p.buffer(20))];k=[(l.distance(p),l) for l in k];k=[q for q in k if q[0]<20]
            if not k:continue
            W=0;V=0;m=min(q[0] for q in k)
            for d,l in k:
                c=math.exp(-((d-m)/4)**2);W+=c;V+=c*along(l,l.project(p))
            t=1 if m<11 else max(0,(19-m)/8);H[j,i]=max(-.35,H[j,i]*(1-t)+V/W*t)
    np.save('aer/H.npy',H)
# away from the streets the lidar still holds building stubs and holes: smooth them out, more the farther from a road
_R=unary_union([LineString(p) for p,t,_,_ in WY if t.get('highway') in('primary','secondary','tertiary','residential','unclassified') and len(p)>1 and t.get('bridge')!='yes' and t.get('tunnel')!='yes'])
_w=np.array([[min(max((_R.distance(Point(x,z))-9)/10,0),1) for x in gx] for z in gz])
for _ in range(3):H=H*(1-_w)+gaussian_filter(H,1.6)*_w
print('elev',H.min(),H.max())
def h(x,z):
    fx=min(max((x-X0)/S,0),len(gx)-1.001);fz=min(max((z-Z0)/S,0),len(gz)-1.001);i=int(fx);j=int(fz);a=fx-i;b=fz-j
    return (H[j,i]*(1-a)+H[j,i+1]*a)*(1-b)+(H[j+1,i]*(1-a)+H[j+1,i+1]*a)*b
OUT['h']=dict(x0=X0,z0=Z0,s=S,n=len(gx),m=len(gz),d=[int(round(v*100)) for v in H.ravel()])
cm=lambda v:int(round(v*100))
def tri(poly):
    """triangulated polygon clipped to the height grid -> flat list of x,z (cm) and indices"""
    V=[];I=[];ix={}
    def vid(p):
        k=(cm(p[0]),cm(p[1]))
        if k not in ix:ix[k]=len(V)//2;V.extend(k)
        return ix[k]
    for g in(poly.geoms if hasattr(poly,'geoms') else [poly]):
        if g.geom_type!='Polygon' or g.area<.02:continue
        a,b,c,d=g.bounds;st=16;pg=prep(g)
        for i in range(int((a-X0)//st),int((c-X0)//st)+1):
            for j in range(int((b-Z0)//st),int((d-Z0)//st)+1):
                cb=sbox(X0+i*st,Z0+j*st,X0+i*st+st,Z0+j*st+st)
                if not pg.intersects(cb):continue
                q=cb if pg.contains(cb) else g.intersection(cb)
                for u in(q.geoms if hasattr(q,'geoms') else [q]):
                    if u.geom_type!='Polygon' or u.area<.02:continue
                    rings=[list(u.exterior.coords)[:-1]]+[list(r.coords)[:-1] for r in u.interiors];fl=[p for r in rings for p in r];ends=np.cumsum([len(r) for r in rings]).astype(np.uint32)
                    t=ec.triangulate_float64(np.array(fl,dtype=np.float64),ends)
                    for k in range(0,len(t),3):
                        A,B,C=[fl[t[k+q]] for q in range(3)]
                        # up-facing (y up, right handed): cross z,x  -> need (B-A)x(C-A) . y>0
                        cr=(B[1]-A[1])*(C[0]-A[0])-(B[0]-A[0])*(C[1]-A[1])
                        o=(A,B,C) if cr>0 else (A,C,B);I.extend(vid(p) for p in o)
    return [V,I]
# ---------- shoreline
from shapely.ops import linemerge
cl=[LineString(p) for p,t,_,_ in WY if t.get('natural')=='coastline' and len(p)>1]
parts=list(polygonize(unary_union([l for l in cl]+[REG.boundary])));LAND=[p for p in parts if p.contains(Point(100,0))][0]
pier=unary_union([Polygon(p).buffer(0) for p,t,_,_ in WY if t.get('man_made')=='pier' and len(p)>3 and p[0]==p[-1]]+[Polygon(p).buffer(0) for p,t,_,_ in WY if t.get('name')=='Brannan Street Wharf' and len(p)>3])
docks=unary_union([LineString(p).buffer(1.1 if len(p)>2 or 'name' in t else .55,cap_style=2) for p,t,_,_ in WY if t.get('man_made')=='pier' and not(len(p)>3 and p[0]==p[-1]) and len(p)>1])
PIER=pier.intersection(REG).difference(LAND);LP=unary_union([LAND.buffer(.05),PIER]).intersection(REG)
WATER=REG.difference(LP);print('land',round(LAND.area),'pier',round(PIER.area),'water',round(WATER.area),WATER.geom_type)
OUT['landcell']=[];
def tri_(p):return tri(p)
import glob
DATUM=3.45;SITES=[]
for f in sorted(glob.glob('site_*.json')):
    try:SITES.append((f,json.load(open(f))))
    except Exception as e:print('site skipped',f,e)
def spoly(p):
    try:
        g=Polygon([(float(a),float(b)) for a,b in p]).buffer(0);return g if g.area>.3 else None
    except Exception:return None
SROAD=unary_union([LineString(p).buffer(3.1) for p,t,_,_ in WY if t.get('highway') in('primary','secondary','tertiary','residential','unclassified') and len(p)>1])
# ---------- kerbs / sidewalks
L=[lshape(shape(x['the_geom'])) for x in J('curbs')]
closed=[Polygon(l).buffer(0) for l in L if l.is_closed and len(l.coords)>3]
opn=[l for l in L if not l.is_closed]
def rl(l,n=2):return LineString([(round(x,1),round(y,1)) for x,y in l.coords])
op2=[rl(l) for l in opn if len(set((round(x,1),round(y,1)) for x,y in l.coords))>1]
pg=list(polygonize(unary_union(op2)))
isl=[lshape(shape(x['the_geom'])) for x in J('curbs') if x['layer']=='ISLANDS'];isl=[Polygon(l).buffer(0) for l in isl if len(l.coords)>3]
blocks=[p for p in closed+pg if p.area>30]
BL=unary_union(blocks).intersection(REG)
# missing pieces: fall back to building/parcel hull where buildings sit outside any block
bl=[]
for x in J('bldg'):
    g=lshape(shape(x['shape']))
    for q in(g.geoms if hasattr(g,'geoms') else [g]):
        if q.area>20:bl.append((q.buffer(0).simplify(.25),x))
miss=[q for q,x in bl if q.representative_point().within(REG) and q.intersection(BL).area<.5*q.area]
print('blocks',len(blocks),'buildings outside kerb blocks',len(miss),[(round(q.centroid.x),round(q.centroid.y),round(q.area)) for q in miss][:30])
OUT['_dbg']=0
def merge_missing(BL):
    ad=unary_union([q.buffer(9,join_style=2) for q in miss]).buffer(-5.5,join_style=2) if miss else None
    if ad is None:return BL
    roads=unary_union([LineString(p).buffer(4.5) for p,t,_,_ in WY if t.get('highway') in('primary','secondary','tertiary','residential','unclassified') and len(p)>1])
    return unary_union([BL,ad.difference(roads)])
BL=merge_missing(BL)
# promenade and park along the bay: everything on land between the Embarcadero kerb and the shore is walkway
ROADW=unary_union([LineString(p).buffer(max(3.4,int((t.get('lanes') or '2').split(';')[0])*1.75+(2.2 if 'Embarcadero' in t.get('name','') or 'King' in t.get('name','') else 1.2)),cap_style=2) for p,t,_,_ in WY if t.get('highway') in('primary','secondary','tertiary','residential','unclassified') and len(p)>1 and max(a[0] for a in p)>300])
RAILW=unary_union([LineString(p).buffer(2.0) for p,t,_,_ in WY if t.get('railway')=='light_rail' and int(t.get('layer','0'))>=0 and len(p)>1])
shore=LAND.boundary.intersection(REG.buffer(-1)).buffer(60).union(sbox(290,240,480,330));prom=LAND.intersection(shore).intersection(sbox(290,-456,1240,330)).difference(ROADW).difference(RAILW).difference(BL.buffer(.3)).buffer(-1.2).buffer(1.2)
prom=unary_union([g for g in(prom.geoms if hasattr(prom,'geoms') else [prom]) if g.area>120]);print('promenade',round(prom.area))
EMB=unary_union([LineString(p).buffer(int((t.get('lanes') or '2').split(';')[0])*1.625+.9,cap_style=2,join_style=1) for p,t,_,_ in WY if t.get('highway')=='primary' and len(p)>1 and min(a[0] for a in p)>262])
BL=unary_union([BL,prom,PIER.buffer(.1)]).intersection(LP).difference(EMB);PROM=prom
BV=[Polygon(p).buffer(0) for p,t,_,_ in WY if t.get('name')=='Bayside Village' and len(p)>3][0]
bvr=unary_union([LineString(p).buffer(3.3) for p,t,_,_ in WY if t.get('name')=='Bayside Village Place' and len(p)>1])
BL=unary_union([BL,BV.difference(bvr)]);print('Bayside Village grounds',round(BV.area))
for j in range(len(gz)-1):
    for i in range(len(gx)-1):
        c=sbox(gx[i],gz[j],gx[i]+S,gz[j]+S);OUT['landcell'].append(1 if LAND.contains(c) else (2 if LAND.intersects(c) else 0))
edge=[sbox(gx[i],gz[j],gx[i]+S,gz[j]+S).intersection(LAND) for j in range(len(gz)-1) for i in range(len(gx)-1) if OUT['landcell'][j*(len(gx)-1)+i]==2]
OUT['shoretri']=tri(unary_union(edge))
OUT['water']=tri(WATER);OUT['shore']=[[cm(v) for p in l.coords for v in p] for l in(lambda m:m.geoms if hasattr(m,'geoms') else [m])(linemerge(LP.boundary.intersection(REG.buffer(-1)))) if l.length>4]
OUT['docks']=tri(docks.intersection(REG).difference(LP));OUT['pierw']=[[cm(v) for p in g.exterior.coords for v in p] for g in(PIER.geoms if hasattr(PIER,'geoms') else [PIER]) if g.area>60]
# surveyed kerb lines: move the kerb out to where it really is
for f,q in SITES:
    for k in q.get('kerbs') or []:
        l=LineString(k['p']);w=l.buffer(7,cap_style=2)
        from shapely.ops import split
        try:pc=[g for g in split(w,LineString([l.interpolate(-.01).coords[0]]) if False else l).geoms]
        except Exception:pc=[]
        if len(pc)>=2:
            side=max(pc,key=lambda g:g.intersection(BL).area)
            if side.intersection(BL).area>.4*side.area:
                side=side.difference(SROAD).difference(unary_union([sbox(-900,v-9.6,900,v+9.6) for v in(-256,-63,129)]) if l.bounds[3]-l.bounds[1]>l.bounds[2]-l.bounds[0] else unary_union([sbox(v-8.2,-900,v+8.2,900) for v in(276,-1,-277)]))
                BL=unary_union([BL]+[g for g in(side.geoms if hasattr(side,'geoms') else [side]) if g.area>4 and g.intersection(BL).area>.3*g.area])
    # surveyed pavements, beds and lawns outside the old kerb polygons are kerbed ground too
    add=[spoly(g['p']) for g in q.get('ground') or [] if g['t'] in('concrete','planting','lawn','hedge','brick','stone','deck','dirt','gravel','play')]
    add=[g for g in add if g is not None and g.intersection(BL).area<.9*g.area]
    if add:BL=unary_union([BL]+[g.buffer(.05).difference(SROAD) for g in add]).intersection(LP)
for f,q in SITES:
    bed=[spoly(g['p']) for g in q.get('ground') or [] if g['t']=='track'];bed=[b for b in bed if b is not None and b.area>400]
    keep=[spoly(g['p']) for g in q.get('ground') or [] if g['t']=='concrete' and 'platform' in (g.get('note') or '').lower()]
    if bed:BL=unary_union([BL.difference(unary_union(bed))]+[k for k in keep if k is not None])
# South Park: the survey gives the oval's true kerb, so the ring road up to it is road; without this the kerb stood up to 6 m out in the south carriageway
_q=J('site_southpark');OVAL=Polygon(_q['kerbs'][0]['p']).buffer(0);BL=BL.difference(unary_union([Polygon(_q['ground'][0]['p']).buffer(0).difference(OVAL).intersection(OVAL.buffer(6.8))]+[Polygon(g['p']).buffer(.05).difference(OVAL) for g in _q['ground'] if 'ateway paving' in (g.get('note') or '')])) # the pale gateway paving at both mouths is driven over, flush with the road
CW=unary_union([sbox(-345,v-8.6,1012 if v!=250 else 262,v+8.6) if v in(-256,) else sbox(-345,v-8.4,262,v+8.4) for v in(-256,-63,129)]+[sbox(268.2,-292,283.0,262),sbox(-9.2,-292,8.0,312)])
JN=unary_union([sbox(a-10,b-9,a+10,b+9) for a in(276,-1,-277) for b in(-256,-63,129)])
BL=BL.difference(JN)
BL=BL.buffer(.15,join_style=2).buffer(-.15,join_style=2)
BL=BL.difference(RAILW).buffer(-.12).buffer(.12).simplify(.04).buffer(0)  # rails run in the street, not on the kerb; drop slivers and needless points
OUT['side']=tri(BL)
OUT['kerb']=[[cm(v) for p in r.coords for v in p] for g in(BL.geoms if hasattr(BL,'geoms') else [BL]) for r in [g.exterior,*g.interiors] if r.length>4]
# ---------- buildings
DS=J('dossier');bypar=collections.defaultdict(list)
for d in DS:bypar[(d['x'],d['z'])].append(d)
AG={}
import os
for f in['southpark','n_2nd3rd','n_3rd4th','s_2nd3rd','s_3rd4th','water']:
    for a in J('out_'+f):AG[a['id']]=a
if os.path.exists('out_looks.json'):
    n=0
    for a in J('out_looks'):
        t=AG.setdefault(a['id'],{'id':a['id']});n+=1
        for k in('wall','trim','material','windows'):
            if a.get(k):t[k]=a[k]
        t['features']=sorted(set((t.get('features') or [])+(a.get('features') or [])));t['seen']=a.get('seen')
    print('looks merged',n)
print('override fields',collections.Counter(k for a in AG.values() for k in a if k not in('id','shops','conf','src','landmark')))
for a in AG.values():
    if any(k in a for k in('stories_now','height_now_m','demolished','stories')):print(a['id'],{k:a[k] for k in a if k in('stories_now','height_now_m','demolished','stories','height_m')})
AG.setdefault('B162',{}).setdefault('stories_now',5)
for i in('B204','B311'):AG.setdefault(i,{}).setdefault('stories_now',12)
for i in('B074','B081'):AG.setdefault(i,{}).setdefault('stories_now',5)
B=[];USED=set()
for q,x in bl:
    c=q.representative_point()
    if not c.within(REG) or q.area<25:continue
    qb=q.buffer(.6);ds=[d for d in bypar.get((round(c.x),round(c.y)),[])] or sorted([d for d in DS if abs(d['x']-c.x)<90 and abs(d['z']-c.y)<90 and d['id'] not in USED and qb.contains(Point(d['x'],d['z']))],key=lambda d:abs(d['area']-q.area))
    d=ds[0] if ds else None
    if d:USED.add(d['id'])
    a=AG.get(d['id'],{}) if d else {}
    if a.get('demolished'):continue
    ht=float(x.get('hgt_median_m',0) or 0);hm=float(x.get('hgt_maxcm',0) or 0)/100
    st=None
    try:st=int(float((d or {}).get('stories') or 0)) or None
    except:pass
    lv=[int(float(o['building:levels'])) for o in(d or {}).get('osm',[]) if o.get('building:levels','').replace('.','').isdigit()]
    if lv:st=lv[0]
    if ht<3:ht=max(ht,min(hm,(st or 1)*3.8),3.4)
    if a.get('stories_now'):st=a['stories_now'];ht=a.get('height_now_m',max(ht,st*3.4))
    if a.get('height_now_m'):ht=a['height_now_m']
    B.append(dict(id=(d or {}).get('id'),g=q,h=ht,st=st,a=a,d=d or {},x=x))
# Quincy footprint = union of replaced lots
Q=[q for q,x in bl for d in bypar.get((round(q.representative_point().x),round(q.representative_point().y)),[]) if d['id'] in('B007','B004','B024','B028','B041','B048','B050','B058')]
for b in B:
    if b['id']=='B007' and Q:
        u=unary_union(Q).buffer(3,join_style=2).buffer(-3,join_style=2);u=max(u.geoms,key=lambda g:g.area) if hasattr(u,'geoms') else u;b['g']=u.simplify(.6);print('Quincy',round(u.area),b['h'],b['st'])
for p,t,_,_ in WY:
    if 'building:part' in t and len(p)>3 and (t.get('height') or t.get('building:levels')):
        g=Polygon(p).buffer(0)
        try:ht=float(re.sub('[^0-9.]','',t.get('height') or '')or 0) or float(t['building:levels'])*3.3
        except:continue
        if g.area>25 and g.within(REG) and not(60<g.centroid.x<330 and g.centroid.y>270):B.append(dict(id=None,g=g,h=ht,st=int(ht/3.3),a={},d={'part':1,'year':'2004','use':'Residential'},x={}))
# newer buildings mapped in OpenStreetMap that the city's height survey missed
have=unary_union([b['g'] for b in B]);nadd=[]
for p,t,_,_ in WY:
    if 'building' in t and len(p)>3 and p[0]==p[-1] and t['building'] not in('roof','no','construction'):
        g=Polygon(p).buffer(0)
        if g.geom_type!='Polygon' or g.area<90 or not g.within(sbox(-420,-420,1020,330)) or g.intersection(have).area>.15*g.area:continue
        try:ht=float(re.sub('[^0-9.]','',t.get('height') or '') or 0) or float(t.get('building:levels') or 0)*3.8
        except:ht=0
        if not ht:continue
        num=t.get('addr:housenumber','')+' '+t.get('addr:street','');c=g.representative_point();k={'505 Brannan Street':dict(material='glass',windows='curtain',wall='#5b6063')}.get(num,{})
        B.append(dict(id=None,g=g,h=ht,st=int(float(t.get('building:levels') or round(ht/3.8))),a=k,d={'year':(t.get('start_date') or '2015')[:4],'use':t['building']},x={}));nadd.append((num,round(c.x),round(c.y),ht));have=have.union(g)
print('added from OSM',nadd)
# stadium handled by the game itself
B=[b for b in B if not(b['g'].area>15000 and b['g'].centroid.y>300)]
SB=[];gone=set()
for f,q in SITES:
    ids=[]
    for sb in q.get('buildings') or []:
        v=sb.get('replaces') or [];ids+=[str(i) for i in (v if isinstance(v,list) else [v]) if str(i)!=str(sb.get('id'))]
    B=[b for b in B if not(b['id'] and b['id'] in ids)]
for f,q in SITES:
    for sb in q.get('buildings') or []:
        rp=[(spoly(t['p']),t) for t in sb.get('roof') or []];rp=[(g,t) for g,t in rp if g is not None]
        if not rp:continue
        U=unary_union([g for g,_ in rp]);main=max(rp,key=lambda a:a[0].area)[1];ge=sb.get('ground_elev');ge=(float(ge)-DATUM) if ge is not None else None
        hit=[(b['g'].intersection(U).area,i) for i,b in enumerate(B) if b['g'].intersects(U)];hit=[(a,i) for a,i in hit if a>.45*B[i]['g'].area and i not in gone]
        top=float(main.get('top') or 8);new=str(sb.get('id','')).upper().startswith('NEW') or not hit
        if new and U.area<20:continue
        U=max(U.buffer(.3).buffer(-.3).geoms,key=lambda g:g.area) if hasattr(U.buffer(.3).buffer(-.3),'geoms') else U.buffer(.3).buffer(-.3)
        rec=dict(sb);rec['base']=ge;rec['new']=bool(new)
        look={k:sb[k] for k in('wall','trim','material') if sb.get(k)}
        if new:
            if hit and max(a for a,_ in hit)>.6*U.area:pass
            B.append(dict(id=None,g=U.simplify(.15),h=top,st=int(sb.get('floors') or max(1,round(top/3.6))),a=look,d={'year':'2015'},x={},site=len(SB)))
        else:
            k=max(hit)[1];b=B[k]
            if b['g'].centroid.x>290 or U.intersection(b['g']).area>.8*b['g'].area:b['h']=top if top>2.5 else b['h']
            b['a']={**b['a'],**look};b['site']=len(SB)
            if sb.get('floors'):b['st']=int(sb['floors'])
        SB.append(rec)
print('surveyed buildings',len(SB),'new',sum(1 for x in SB if x['new']))
TR=STRtree([b['g'] for b in B])
ROADS={'2nd':('x',276),'3rd':('x',-1),'4th':('x',-277),'bryant':('z',-256),'brannan':('z',-63),'townsend':('z',129),'king':('z',250)}
def sid(s):
    s=(s or '').lower()
    for k in ROADS:
        if k in s:return k
    for k in('south park','taber','varney','jack london','ritch','zoe','welsh','freelon','clyde','lusk','stanford','clarence','de boom','federal','stillman','bluxome'):
        if k in s:return k
PAL=dict(brick=['#8a4b3a','#7c4436','#94573f','#6f3d33','#a0644a'],painted_brick=['#c9c2b4','#8f8a80','#b8b0a0','#5f6468'],concrete=['#a9a59b','#b9b4a8','#97948c','#8b8a86','#c2bcae'],stucco=['#d3c9b4','#c7bda7','#bfae93','#ddd6c6','#a8a295','#c9b9a6'],metal=['#8b9095','#6d7378','#a3a8ab'],glass=['#8fa3ad','#7f949f','#9fb0b7'],wood=['#cfc7b8','#8fa39a','#b7a98f','#dcd6c9'],corrugated=['#9aa0a2','#8c9290'],stone=['#b9b2a2'])
def look(b):
    a=b['a'];d=b['d'];k=b['id'] or b['x'].get('sf16_bldgid','')+str(round(b['g'].area));r=rnd(k)
    try:y=int(d.get('year') or 0)
    except:y=0
    use=(d.get('use') or '').lower();res=any(q in use for q in('resid','apart','dwell','live','condo')) ;hh=b['h']
    mt=(a.get('material') or '').lower();mat=next((m for m in('painted_brick','corrugated','brick','stucco','concrete','metal','glass','wood','stone') if m in mt.replace('painted brick','painted_brick')),None) if mt and not mt.startswith('not') else None
    if mat and 'not visible' in mt:mat=mat
    src=bool(mat)
    if not mat:
        if hh>35:mat='glass' if r<.55 else 'concrete'
        elif y and y<1945:mat='brick' if r<.42 else ('painted_brick' if r<.62 else 'concrete')
        elif y>=1990:mat='stucco' if res and r<.65 else ('glass' if r<.5 else ('metal' if r<.7 else 'stucco'))
        else:mat='concrete' if r<.45 else ('stucco' if r<.85 else 'corrugated')
    win=a.get('windows');win=win if win in('punched','industrial_grid','ribbon','curtain','bay','garage','arched','few') else None
    if not win:
        if hh>35:win='curtain' if mat=='glass' else 'punched'
        elif mat=='glass':win='curtain'
        elif res or y>=1990:win='punched' if r<.75 else 'ribbon'
        elif hh<6:win='few' if r<.5 else 'industrial_grid'
        elif mat in('brick','painted_brick','concrete') :win='industrial_grid' if r<.7 else 'punched'
        else:win='punched'
    col=(a['wall'] if (a.get('wall') or '').startswith('#') else None) or PAL[mat][hsh(str(k)+'c')%len(PAL[mat])]
    return mat,win,col,src
hx=lambda c:int(c.lstrip('#')[:6],16)
WINS=['punched','industrial_grid','ribbon','curtain','bay','garage','arched','few']
MATS=['brick','painted_brick','concrete','stucco','metal','glass','wood','corrugated','stone']
def outward(P):
    P=P if P.exterior.is_ccw else Polygon(list(P.exterior.coords)[::-1],[list(r.coords) for r in P.interiors]);return P
SHOPS=None
if os.path.exists('out_shops.json'):
    SHOPS=collections.defaultdict(list)
    for q in J('out_shops'):SHOPS[q['building']].append(q)
    print('shops from verified list',sum(map(len,SHOPS.values())))
sideP=prep(BL);BOUT=[];SHOP=[];COL=[];stat=collections.Counter()
poi=[(p,t) for p,t in NT if t.get('name')]+[((Polygon(p).centroid.x,Polygon(p).centroid.y),t) for p,t,_,_ in WY if t.get('name') and len(p)>3 and ('shop' in t or 'amenity' in t)]
blg_union=unary_union([b['g'].buffer(.05) for b in B]);allb=prep(blg_union)
for i,b in enumerate(B):
    g=outward(b['g']);co=list(g.exterior.coords);mat,win,col,src=look(b);E_=[]
    stat[('material sourced' if src else 'material inferred')]+=1 if b['id'] else 0
    base=min(h(x,z) for x,z in co);top=max(h(x,z) for x,z in co)+b['h'];edges=[]
    for p,q in zip(co,co[1:]):
        ln=math.hypot(q[0]-p[0],q[1]-p[1])
        if ln<.05:continue
        # ccw in (x,z) plane: outward normal = (dz,-dx)
        nx,nz=(q[1]-p[1])/ln,-(q[0]-p[0])/ln;m=((p[0]+q[0])/2,(p[1]+q[1])/2)
        nb=[j for j in TR.query(Point(m[0]+nx*1.0,m[1]+nz*1.0)) if j!=i and B[j]['g'].contains(Point(m[0]+nx*1.0,m[1]+nz*1.0))]
        party=max([B[j]['h'] for j in nb],default=0)
        street=0
        if not nb and ln>2.5:
            for dd in(2.5,4,6,8,10,12):
                pt=Point(m[0]+nx*dd,m[1]+nz*dd)
                if allb.contains(pt):break
                if not sideP.contains(pt):street=1;break
        k=2 if street else (0 if nb else 1) # 2 street front, 1 open side, 0 party wall
        edges.append([p,q,k,(nx,nz),ln,party])
    V,I=[],[];
    # roof
    rg=[co[:-1]]+[list(r.coords)[:-1] for r in g.interiors];fl=[p for r in rg for p in r];t=ec.triangulate_float64(np.array(fl,dtype=np.float64),np.cumsum([len(r) for r in rg]).astype(np.uint32))
    I=[]
    for k in range(0,len(t),3):
        A_,B_,C_=[fl[t[k+q]] for q in range(3)];cr=(B_[1]-A_[1])*(C_[0]-A_[0])-(B_[0]-A_[0])*(C_[1]-A_[1]);I+= [int(t[k]),int(t[k+1]),int(t[k+2])] if cr>0 else [int(t[k]),int(t[k+2]),int(t[k+1])]
    st=b['st'] or max(1,round(b['h']/3.9));fh=b['h']/st
    if fh<2.8 or fh>6:st=max(1,round(b['h']/3.8))
    ft=b['a'].get('features') or [];fe=1 if 'fire_escape' in ft else 0;mu=1 if 'mural' in ft else 0
    BOUT.append([[cm(v) for p in fl for v in p],I,cm(base),cm(top),st,MATS.index(mat) if mat in MATS else 3,WINS.index(win) if win in WINS else 0,hx(col),[[cm(e[0][0]),cm(e[0][1]),cm(e[1][0]),cm(e[1][1]),e[2],cm(e[5])] for e in edges],mu])
    if b['g'].centroid.x>PLAY[0]-60 and b['g'].centroid.x<PLAY[1]+60:COL.append(i)
    # shops
    sh=(SHOPS.get(b['id'],[]) if SHOPS is not None else b['a'].get('shops')) or []
    fr=[e for e in edges if e[2]==2 and e[4]>4]
    if not fr:continue
    by=collections.defaultdict(list)
    for s in sh:
        k=sid(s.get('street'));best=None
        for n_,e in enumerate(fr):
            sc=e[4]*.05
            m=((e[0][0]+e[1][0])/2,(e[0][1]+e[1][1])/2)
            if k in ROADS:
                ax,v=ROADS[k];comp=(v-m[0])*e[3][0] if ax=='x' else (v-m[1])*e[3][1];ds_=abs((v-m[0]) if ax=='x' else (v-m[1]));sc+= (6 if comp>0 and abs(e[3][0] if ax=='x' else e[3][1])>.7 else 0)+ (5 if ds_<28 else 0)
            for p,t_ in poi:
                if t_['name'].lower()==s['name'].lower():
                    sc-=.2*LineString(e[:2]).distance(Point(p))
            if best is None or sc>best[0]:best=(sc,n_)
        by[best[1]].append(s)
    for n_,L_ in by.items():
        e=fr[n_];num=lambda s:int((re.findall(r'\d+',str(s.get('number') or '0')) or ['0'])[0])
        horiz=abs(e[1][0]-e[0][0])>abs(e[1][1]-e[0][1]);inc=(e[1][0]-e[0][0]<0) if horiz else (e[1][1]-e[0][1]>0)
        L_=sorted(L_,key=num,reverse=not inc)[:max(1,int(e[4]/4.2))];w=min(9.5,e[4]/len(L_)-.4)
        for q_,s in enumerate(L_):
            t_=(q_+.5)/len(L_);
            for p,tt in poi:
                if tt['name'].lower()==s['name'].lower() and len(L_)<2:
                    t_=min(max(LineString(e[:2]).project(Point(p))/e[4],w/2/e[4]),1-w/2/e[4])
            x=e[0][0]+(e[1][0]-e[0][0])*t_;z=e[0][1]+(e[1][1]-e[0][1])*t_
            vac=s.get('status')=='closed' or s.get('kind')=='vacant'
            nm=re.sub(r'\s*\(.*?\)','',s['name']).strip();nm='' if vac else nm[:26]
            SHOP.append([cm(x),cm(z),round(math.atan2(e[3][0],e[3][1]),4),cm(w),nm,('vacant' if vac else s.get('kind') or 'other'),str(s.get('number') or '')[:9],hx(s['sign']) if s.get('sign') and s['sign'].startswith('#') else -1,hx(s['awning']) if (s.get('awning') or '').startswith('#') else -1,{'open':0,'unsure':1}.get(s.get('status'),2),1 if s.get('terrace') else 0])
if SHOPS is not None:
    SHOP=[]
    for q in J('out_shops'):
        pl=q.get('place')
        if not pl:continue
        vac=q['status']=='closed' or q['kind']=='vacant';nm='' if vac and not q.get('ghost') else re.sub(r'\s*\(.*?\)','',q['name']).strip()[:28];hc=lambda c:hx(c) if (c or '').startswith('#') else -1
        SHOP.append([cm(pl['x']),cm(pl['z']),round(pl['yaw'],4),cm(pl['w']),nm,'vacant' if vac else q['kind'],str(q.get('number') or '')[:9],hc(q.get('sign')),hc(q.get('awning')),3 if q.get('shut') else {'open':0,'unsure':1}.get(q['status'],2),1 if q.get('terrace') and not q.get('shut') else 0,hc(q.get('signtext'))])
OUT['b']=BOUT;OUT['shops']=SHOP;OUT['bid']=[b['id'] for b in B];OUT['bsite']=[b.get('site',-1) for b in B];OUT['trim']=[hx(b['a']['trim']) if (b['a'].get('trim') or '').startswith('#') else -1 for b in B]
print('buildings',len(BOUT),dict(stat),'shops',len(SHOP),collections.Counter(s[5] for s in SHOP),collections.Counter(s[9] for s in SHOP))
# ---------- streets: marks
MK=[] # colour index, x,z*4  ; colours 0 white 1 yellow 2 green 3 red 4 median concrete(raised) 5 red kerb 
def quad(c,a,b,w):
    dx,dz=b[0]-a[0],b[1]-a[1];l=math.hypot(dx,dz)
    if l<.05:return
    n=max(1,math.ceil(l/8));nx,nz=-dz/l*w/2,dx/l*w/2
    for i in range(n):
        p=(a[0]+dx*i/n,a[1]+dz*i/n);q=(a[0]+dx*(i+1)/n,a[1]+dz*(i+1)/n)
        MK.append([c]+[cm(v) for v in(p[0]+nx,p[1]+nz,q[0]+nx,q[1]+nz,q[0]-nx,q[1]-nz,p[0]-nx,p[1]-nz)])
ST=J('out_streets');XS=[];ISL=[]
XWAY=[(p,t) for p,t,_,_ in WY if t.get('footway')=='crossing' and all(PLAY[0]-40<x<PLAY[1]+40 and PLAY[2]-40<z<PLAY[3]+40 for x,z in p)]
XZ=unary_union([LineString(p).buffer(2.3,cap_style=2) for p,t in XWAY])
MAJ=[276,-1,-277];MZ=[-256,-63,129,250]
def cut(seg):
    g=seg.difference(XZ.buffer(.4));return [list(q.coords) for q in(g.geoms if hasattr(g,'geoms') else [g]) if q.length>.6]
PARK=[];LANE=collections.defaultdict(list);ARR=[]
KNOWN={'x':[276,-1,-277],'z':MZ}
for r in ST:
    ax=r['axis'];sp=r.get('span_m');kp=r.get('kerb_pos_m')
    if not sp or not kp or None in kp:continue
    s0,s1=min(sp),max(sp);k0=min(kp);w=0;pos=[]
    tot=sum(l['width_m'] for l in r['lanes']);k0+= (abs(kp[1]-kp[0])-tot)/2
    P=(lambda s,o:(s,o)) if ax=='x' else (lambda s,o:(o,s))
    ends=[]
    # trim at cross streets
    cr=KNOWN['x'] if ax=='x' else MZ;hw={276:9,-1:10.5,-277:10.5,-256:11,-63:10.5,129:10.5,250:21}
    a0,a1=s0,s1
    for c in cr:
        if abs(s0-c)<hw[c]:a0=c+hw[c]
        if abs(s1-c)<hw[c]:a1=c-hw[c]
    if a1-a0<2:continue
    major=any(k in r['street'] for k in('2nd','3rd','4th','Bryant','Brannan','Townsend','King'))
    LL=r['lanes']
    for n_,l in enumerate(LL):
        o0=k0+w;o1=o0+l['width_m'];w+=l['width_m'];mid=(o0+o1)/2;pos.append((o0,o1,l))
        if l['type']=='parking':PARK.append((ax,a0,a1,mid,l['width_m'],l.get('dir') or r['oneway'],r['street']))
        if l['type'] in('general','bus') and major:LANE[r['street'].split()[0],l['dir'] or r['oneway']].append((s0,s1,mid,l['type'],n_))
        if l['type']=='bus':
            for c_ in cut(LineString([P(a0,mid),P(a1,mid)])):quad(3,c_[0],c_[-1],l['width_m']-.25)
        if l['type']=='bike' and '2nd' in r['street']:
            for c_ in cut(LineString([P(a0,mid),P(a1,mid)])):quad(2,c_[0],c_[-1],l['width_m']-.1)
        if l['type']=='median' and l['width_m']>=1.5 and a1-a0>6 and '2nd' not in r['street']:
            ISL.append(sbox(*(P(a0+1.5,o0+.15)+P(a1-1.5,o1-.15))) if ax=='x' else sbox(o0+.15,a0+1.5,o1-.15,a1-1.5))
        if l['type']=='turn' and l.get('dir') not in(None,'both'):
            nt=(l.get('note') or '').lower();lefty='left' in nt if ('left' in nt or 'right' in nt) else n_<len(LL)/2
            sg=1 if l['dir'][0]=='+' else -1;end=a1 if sg>0 else a0
            for dd in(9,24):
                if a1-a0>dd+4:x,z=P(end-sg*dd,mid);ARR.append([0 if lefty else 1,cm(x),cm(z),round(math.atan2(-sg if ax=='x' else 0,-sg if ax=='z' else 0),3)])
    if not major:continue
    for (a_,b_,l),(c_,d_,m) in zip(pos,pos[1:]):
        t1,t2=l['type'],m['type'];d1,d2=l.get('dir'),m.get('dir');dr=('general','bus','turn')
        segs=cut(LineString([P(a0,b_),P(a1,b_)]))
        for s_ in segs:
            A_,B_=s_[0],s_[-1];L_=math.hypot(B_[0]-A_[0],B_[1]-A_[1])
            off=lambda o:[(A_[0]+(0 if ax=='x' else o),A_[1]+(o if ax=='x' else 0)),(B_[0]+(0 if ax=='x' else o),B_[1]+(o if ax=='x' else 0))]
            if 'rail' in(t1,t2):
                if 'median' not in(t1,t2) and t1!=t2:quad(0,*off(0),.12)
            elif t1 in dr and t2 in dr:
                if d1==d2 and 'bus' not in(t1,t2):
                    if 'turn' in(t1,t2):quad(0,*off(0),.12)
                    else:
                        n=int(L_/9);
                        for i in range(n):
                            u=(i+.2)*9/L_;v=u+2.7/L_;quad(0,(A_[0]+(B_[0]-A_[0])*u,A_[1]+(B_[1]-A_[1])*u),(A_[0]+(B_[0]-A_[0])*v,A_[1]+(B_[1]-A_[1])*v),.11)
                elif d1==d2:quad(0,*off(0),.14)
                elif 'both' in(d1,d2):
                    inner=-.12 if d1=='both' else .12;quad(1,*off(-inner),.10);n=int(L_/6)
                    for i in range(n):
                        u=(i+.2)*6/L_;v=u+2.4/L_;q=off(inner);quad(1,(q[0][0]+(q[1][0]-q[0][0])*u,q[0][1]+(q[1][1]-q[0][1])*u),(q[0][0]+(q[1][0]-q[0][0])*v,q[0][1]+(q[1][1]-q[0][1])*v),.10)
                else:quad(1,*off(-.12),.10);quad(1,*off(.12),.10)
            elif 'bike' in(t1,t2) and 'median' not in(t1,t2):quad(0,*off(0),.13)
            elif 'median' in(t1,t2) and max(l['width_m'] if t1=='median' else 0,m['width_m'] if t2=='median' else 0)<1.5:quad(0,*off(0),.12)
# streets off the grid (east of 2nd): lines from OSM centre lines and lane counts
def offs(l,o):
    try:q=l.parallel_offset(abs(o),'left' if o>0 else 'right',join_style=2) if abs(o)>.01 else l
    except Exception:return []
    return [g for g in(q.geoms if hasattr(q,'geoms') else [q]) if g.length>1]
JX=unary_union([Point(a).buffer(11) for a in[(552,-63),(757,-41),(507,175),(953,-210),(770,-256),(876,-256),(552,-240),(457,-253),(372,-255),(372,-64),(373,129),(745,-50),(720,6),(276,-63),(276,129),(276,250),(276,-256)]])
def line(col,l,o,w,dash=None):
    for g in offs(l,o):
        g=g.difference(JX).difference(XZ.buffer(.4))
        for q in(g.geoms if hasattr(g,'geoms') else [g]):
            if q.length<1.5:continue
            if dash:
                d=1.
                while d+dash[0]<q.length:quad(col,q.interpolate(d).coords[0],q.interpolate(d+dash[0]).coords[0],w);d+=dash[1]
            else:
                q=q.segmentize(7);c=list(q.coords)
                for a,b in zip(c,c[1:]):quad(col,a,b,w)
for p,t,_,_ in WY:
    nm=t.get('name','');hwy=t.get('highway')
    if hwy not in('primary','secondary','tertiary','residential') or len(p)<2 or min(a[0] for a in p)<290 or not LineString(p).intersects(sbox(290,-292,1012,312)):continue
    l=LineString(p);n=int((t.get('lanes') or '0').split(';')[0]);one=t.get('oneway')=='yes'
    if 'Embarcadero' in nm or 'King' in nm:
        w=3.25;half=n*w/2
        for i in range(1,n):line(0,l,-half+i*w,.11,(2.7,9))
        line(0,l,half,.13);line(0,l,half+1.7,.13);line(0,l,-half,.12)
    elif one and n>1:
        for i in range(1,n):line(0,l,(i-n/2)*3.3,.11,(2.7,9))
    elif not one and n>=2 or nm in('Beale Street','Delancey Street'):
        line(1,l,-.12,.10);line(1,l,.12,.10)
# crosswalks
for p,t in XWAY:
    mk=t.get('crossing:markings') or ('zebra' if t.get('crossing') in('traffic_signals','marked','uncontrolled') else 'no')
    if mk=='no' or t.get('crossing')=='unmarked':continue
    l=LineString(p).difference(BL.buffer(.2))
    for q in(l.geoms if hasattr(l,'geoms') else [l]):
        if q.length<2:continue
        c=list(q.coords);a,b=c[0],c[-1];L_=math.hypot(b[0]-a[0],b[1]-a[1])
        if L_<2:continue
        ux_,uz=(b[0]-a[0])/L_,(b[1]-a[1])/L_;px,pz=-uz,ux_
        if mk in('lines',):
            for o in(-1.6,1.6):quad(0,(a[0]+px*o,a[1]+pz*o),(b[0]+px*o,b[1]+pz*o),.3)
        else:
            n=int(L_/1.2)
            for i in range(n):
                s=(i+.5)*L_/n;x,z=a[0]+ux_*s,a[1]+uz*s;quad(0,(x-px*1.55,z-pz*1.55),(x+px*1.55,z+pz*1.55),.6)
            if mk=='ladder':
                for o in(-1.65,1.65):quad(0,(a[0]+px*o,a[1]+pz*o),(b[0]+px*o,b[1]+pz*o),.2)
MZN=None
mk=[(f,m) for f,q in SITES for m in q.get('marks') or []]
if mk:
    MZN=unary_union([LineString([(506,176),(944,-212)]).buffer(33,cap_style=2)])
    MK[:]=[m for m in MK if m[0]>1 or not MZN.contains(Point(m[1]/100,m[2]/100)) or math.hypot(m[1]-m[3],m[2]-m[4])<700 and abs(math.hypot(m[1]-m[7],m[2]-m[8])-60)<4]
    for f,m in mk:
        p=[(float(a),float(b)) for a,b in m['p']];t=m['t']
        if t in('bike_lane_green','bike_box') and len(p)==4:
            a,b,c,d_=p;n=max(1,math.ceil(math.hypot(b[0]-a[0],b[1]-a[1])/8));L=lambda u,v,k:(u[0]+(v[0]-u[0])*k,u[1]+(v[1]-u[1])*k)
            for i in range(n):q4=[L(a,b,i/n),L(a,b,(i+1)/n),L(d_,c,(i+1)/n),L(d_,c,i/n)];MK.append([2]+[cm(v) for w in q4 for v in w])
        elif t=='line':
            for a,b in zip(p,p[1:]):quad(0,a,b,.13)
        elif t=='stop_line':
            for a,b in zip(p,p[1:]):quad(0,a,b,.45)
        elif t=='dash':
            l=LineString(p);k=1.
            while k+3<l.length:quad(0,l.interpolate(k).coords[0],l.interpolate(k+3).coords[0],.11);k+=12
        elif t.startswith('arrow') and len(p)==1:
            sg=(.7482,-.6635) if p[0][0]*.6635+p[0][1]*.7482>516*.6635+166*.7482+6 else (-.7482,.6635);ARR.append([0 if 'left' in t else 1,cm(p[0][0]),cm(p[0][1]),round(math.atan2(-sg[0],-sg[1]),3)])
    print('surveyed paint',len(mk))
# every paint quad must face up
for m in MK:
    x1,z1,x2,z2,x3,z3=m[1:7]
    if (z2-z1)*(x3-x1)-(x2-x1)*(z3-z1)<0:m[1:]=m[7:9]+m[5:7]+m[3:5]+m[1:3]
OUT['arr']=ARR
isl_=[i for i in isl if i.area>3 and PLAY[0]-60<i.centroid.x<PLAY[1]+60]
IS=unary_union([q.difference(XZ) for q in ISL]).difference(BL)
# remove medians on top of crossing streets
for v in KNOWN['x']:IS=IS.difference(unary_union([sbox(v-9.5,c-hw[c],v+9.5,c+hw[c]) for c in MZ]))
OUT['isl']=tri(IS);OUT['islk']=[[cm(v) for p in g.exterior.coords for v in p] for g in(IS.geoms if hasattr(IS,'geoms') else [IS]) if g.area>.5]
# ---------- surfaces: park etc.
def polys(f):return [Polygon(p).buffer(0) for p,t,_,_ in WY if len(p)>3 and p[0]==p[-1] and f(t)]
park=polys(lambda t:t.get('leisure')=='park' and t.get('name')=='South Park')[0]
paths=[Polygon(p).buffer(0) for p,t,_,_ in WY if len(p)>3 and p[0]==p[-1] and t.get('highway') in('footway','pedestrian') and Polygon(p).buffer(0).intersects(park)]
grass=polys(lambda t:t.get('landuse')=='grass' or t.get('leisure')=='garden' or t.get('natural')=='grassland');grass=[g for g in grass if g.within(sbox(-400,-430,1230,420))]
play=[g for g in polys(lambda t:t.get('leisure')=='playground') if g.intersects(park)]
print('park',park.area,'paths',len(paths),'grass',len(grass),'play',len(play))
wl=[(p,t) for p,t,_,_ in WY if t.get('barrier') in('wall','retaining_wall') or t.get('amenity')=='bench']
wl=[(p,t) for p,t in wl if Point(p[0]).distance(park)<5]
walls=[Polygon(p).buffer(0) if p[0]==p[-1] and len(p)>3 else LineString(p).buffer(.22) for p,t in wl]
gin=[g for g in grass if g.intersects(park)];gout=[g.difference(blg_union) for g in grass if not g.intersects(park)]
gard=[g for g in polys(lambda t:t.get('leisure')=='garden') if g.intersects(park)];lawn=unary_union([g for g in polys(lambda t:t.get('landuse')=='grass' and t.get('leisure')!='playground') if g.intersects(park)])
pl=unary_union(play);bed=unary_union(gard).difference(pl);pv=park.difference(unary_union([lawn,bed,pl]))
print('lawn',lawn.area,'beds',bed.area,'play',pl.area,'paving',pv.area)
bvl=BV.buffer(-3).difference(bvr.buffer(2)).difference(unary_union([b['g'] for b in B]).buffer(1.6)).buffer(-1).buffer(1);gout.append(bvl);pools=[g for g in polys(lambda t:t.get('leisure')=='swimming_pool') if PLAY[0]<g.centroid.x<PLAY[1]+100];OUT['pool']=[[cm(v) for p in g.exterior.coords for v in p] for g in pools if g.geom_type=='Polygon'];gout=[g.difference(unary_union(pools).buffer(1.5)) for g in gout]
OUT['sf']=dict(grass=tri(unary_union([lawn.difference(pl)]+gout)),bed=tri(bed),path=tri(pv),play=tri(pl))
OUT['park']=[[cm(v) for p in park.exterior.coords for v in p]]
# ---------- surveyed sites: what is really on the ground, traced from aerial and street photos
import glob
SITE=dict(ground={},parking=[],lines=[],objects=[],buildings=[]);LAY=[];TADD=[];TREM=[]
for f,q in SITES:
    n=0
    for g in q.get('ground') or []:
        try:
            p=Polygon([(float(a),float(b)) for a,b in g['p']]).buffer(0)
            if g.get('y') is not None and p.area>.3:SITE.setdefault('raised',[]).append(dict(t=g['t'],p=g['p'],y=round(float(g['y'])-DATUM,2),c=g.get('c')));n+=1
            elif p.area>.3:LAY.append((g['t'],p));n+=1
        except Exception:pass
    for k in('parking','lines','objects'):SITE[k]+=q.get(k) or []
    TADD+=q.get('trees_add') or [];TREM+=q.get('trees_remove') or [];print('site',f,n,'surfaces',len(q.get('buildings') or []),'buildings',len(q.get('trees_add') or []),'trees')
GT={}
for t,p in LAY:
    for k in list(GT):
        if k!=t and GT[k].intersects(p):GT[k]=GT[k].difference(p)
    GT[t]=GT[t].union(p) if t in GT else p
nb=unary_union([b['g'] for b in B]);RDX=unary_union([LineString(p).buffer(3.2) for p,t,_,_ in WY if t.get('highway') in('primary','secondary','tertiary','residential') and len(p)>1])
for t,g in GT.items():
    g=g.difference(nb).intersection(LP).difference(RDX if t not in('track','asphalt') else Polygon())
    if not g.is_empty:SITE['ground'][t]=tri(g)
if LAY:
    AL=unary_union([p for _,p in LAY]);OUT['sf']['grass']=tri(unary_union([lawn.difference(pl)]+[g for g in gout if not g.is_empty]).difference(AL))
# South Park was surveyed as a whole: the older OpenStreetMap beds, paths and playground must not lie on top of it
    clean=lambda g:g.difference(AL).buffer(-.06).buffer(.06);OUT['sf'].update(bed=tri(clean(bed)),path=tri(clean(pv)),play=tri(clean(pl)))
SITE['buildings']=SB;OUT['site']=SITE
# South Park's cast planks: strips across the path, 0.92 m apart, whose ends stop at different lengths and run out into the grass. [x0, x1, z0, z1] in cm, four numbers each
_sp=J('site_southpark');_n=lambda o:o.get('note') or '';_P=unary_union([Polygon(g['p']).buffer(0) for g in _sp['ground'] if _n(g).startswith('Tablet') or 'nose plaza' in _n(g)]);_W=unary_union([Polygon(l['p']).buffer(0) for l in _sp['lines'] if 'seat wall' in _n(l)]);_K=Polygon(_sp['kerbs'][0]['p']).buffer(-.35);PLK=[]
_F=_P.difference(_W.buffer(.04))
for i in range(int(160/.92)):
    x=57+i*.92;g=lambda o:list(o.geoms) if hasattr(o,'geoms') else [o]
    S=sorted([q.bounds[1],q.bounds[3]] for q in g(LineString([(x+.4,-175),(x+.4,-144)]).intersection(_P)) if q.length>.5);H=[(q.bounds[1]-.03,q.bounds[3]+.03) for q in g(sbox(x,-175,x+.8,-144).intersection(_W)) if q.area>1e-4]
    M=[]
    for a,e in S: # join pieces of one path, then stop square of every wall
        if M and a-M[-1][1]<.8:M[-1][1]=max(M[-1][1],e)
        else:M.append([a,e])
    for h0,h1 in H:M=[p for a,e in M for p in([[a,e]] if h1<=a or h0>=e else [[a,h0],[h1,e]])]
    for j,(a,e) in enumerate(M):
        for s in(0,1): # run out into the grass as far as the walls and the kerb allow
            for q in(.12+.5*rnd((i,j,s)),.2,.1,0,-.15,-.3,-.45,-.6,-.9,-1.2,-1.6):
                a2,e2=(a-q,e) if s==0 else (a,e+q);r=(sbox(x,a2,x+.8,a+.02) if s==0 else sbox(x,e-.02,x+.8,e2)) if q>0 else sbox(x,a2,x+.8,a2+.05) if s==0 else sbox(x,e2-.05,x+.8,e2) # only the end is tested
                if e2-a2>.8 and not r.intersects(_W) and _K.contains(r):a,e=a2,e2;break
        if e-a>.8 and _K.buffer(.36).contains(sbox(x,a,x+.8,e)):PLK+=[cm(x),cm(x+.8),cm(a),cm(e)]
OUT['planks']=PLK;print('planks',len(PLK)//4)
OUT['pwall']=[[cm(v) for p in q.exterior.coords for v in p]+[] for w_ in walls for q in(w_.geoms if hasattr(w_,'geoms') else [w_])]
plat=[(Polygon(p).buffer(0),t) for p,t,_,_ in WY if t.get('railway')=='platform' and len(p)>3 and p[0]==p[-1]]
OUT['plat']=[[[cm(v) for p in g.exterior.coords for v in p],tri(g),86 if 'Caltrain' not in str(t) else 25] for g,t in plat if g.intersects(REG)]
OUT['rail']=[[1 if t['railway']=='rail' else 0]+[cm(v) for p in LineString(l).segmentize(8).coords for v in p] for l,t,_,_ in WY if t.get('railway') in('light_rail','rail') and int(t.get('layer','0'))>=0 and len(l)>1 and LineString(l).intersects(sbox(-440,-300,1240,330))]
# ---------- freeway
FW=[]
lk=[(p,t,n) for p,t,_,n in WY if t.get('highway') in('motorway','motorway_link')]
for p,t,n in lk:
    p=[(a,b) for a,b in p if a<=699]
    if len(p)<2 or not LineString(p).intersects(sbox(-440,-456,1240,-200)):continue
    br=t.get('bridge')=='yes';l=LineString(p).segmentize(12);w=int(t.get('lanes','2'))*3.6+2.4
    FW.append([1 if br else 0,cm(w),13 if t.get('layer')=='2' else 10]+[cm(v) for q in l.coords for v in q])
OUT['fwy']=FW
# ---------- trees
SP=[('palm','phoenix|washington|palm'),('plane','platanus|sycamore|elm|ulmus'),('ficus','ficus|laurus|pittosporum|ligustrum|arbutus|olea|metrosideros|maytenus'),('magnolia','magnolia|lophostemon|tristaniopsis|eucalyptus|corymbia'),('ginkgo','ginkgo|zelkova|koelreuteria|acer|pistacia|tilia|fraxinus|quercus|robinia'),('blossom','prunus|pyrus|malus|crataegus'),('poplar','populus|cupressus|calocedrus|sequoia')]
TRS=[];seen=[]
def addtree(x,z,sp,dbh,key):
    if not(-400<x<1230 and -430<z<420) or allb.contains(Point(x,z)):return
    if any(abs(x-a)<1.8 and abs(z-b)<1.8 for a,b in seen):return
    seen.append((x,z));s=sp.lower();k=next((i for i,(n,r) in enumerate(SP) if re.search(r,s)),2 if s else 1)
    if not OVAL.contains(Point(x,z)) and OVAL.distance(Point(x,z))<1.6 and 56<x<218:q=OVAL.buffer(-.7).exterior;q=q.interpolate(q.project(Point(x,z)));x,z=q.x,q.y # the park's trees stand inside its kerb
    r=rnd(key);dbh=min(max(dbh or 7,3),32);hh={0:9+4*r,6:7+dbh*.35}.get(k,3.6+dbh*.36+1.6*r)
    TRS.append([cm(x),cm(z),k,round(hh,1),round(r,2)])
for t in J('trees'):
    if 'removed' in t.get('legalstatus','').lower():continue
    try:x,z=loc(float(t['latitude']),float(t['longitude']));addtree(x,z,t['species'],float(t.get('mapdbh') or 0),t['treeid'])
    except Exception:pass
for (x,z),t in NT:
    if t.get('natural')=='tree':
        pl='washingtonia' if (8<x<75 and 269<z<310) else (t.get('species') or t.get('genus') or t.get('taxon') or ('platanus' if park.buffer(4).contains(Point(x,z)) else ''))
        addtree(x,z,pl,22 if park.buffer(4).contains(Point(x,z)) else 9,x*z)
if TREM:
    n=len(TRS);TRS=[t for t in TRS if all(math.hypot(t[0]/100-r[0],t[1]/100-r[1])>2.2 for r in TREM)];seen=[(t[0]/100,t[1]/100) for t in TRS];print('trees removed',n-len(TRS))
for r in TADD:
    try:
        n=len(TRS);addtree(float(r[0]),float(r[1]),str(r[2] or ''),12,(r[0],r[1]))
        if len(TRS)>n and len(r)>3 and r[3]:TRS[-1][3]=round(min(max(float(r[3]),2),26),1)
    except Exception:pass
OUT['trees']=TRS;print('trees',len(TRS),collections.Counter(SP[t[2]][0] for t in TRS))
# ---------- props
PR=collections.defaultdict(list)
inp=lambda x,z:PLAY[0]<x<PLAY[1] and PLAY[2]<z<PLAY[3]
def kerbyaw(x,z):
    p=Point(x,z);b=BL.boundary;q=b.interpolate(b.project(p));e=.5;d=b.project(p);r=b.interpolate(d+e);tx,tz=r.x-q.x,r.y-q.y;l=math.hypot(tx,tz) or 1;nx,nz=-tz/l,tx/l
    if BL.contains(Point(q.x+nx*.4,q.y+nz*.4)):nx,nz=-nx,-nz
    return math.atan2(nx,nz)  # facing the roadway
for (x,z),t in NT:
    if not inp(x,z):continue
    for k,q in(('highway','street_lamp'),('emergency','fire_hydrant'),('amenity','waste_basket'),('amenity','bench'),('amenity','post_box'),('power','pole'),('amenity','table'),('amenity','bicycle_rental')):
        if t.get(k)==q:PR[q].append([cm(x),cm(z),round(kerbyaw(x,z),2)])
for m in J('meters'):
    if m.get('active_meter_flag') in('M','T','P','L') or True:
        try:x,z=loc(m['shape']['coordinates'][1],m['shape']['coordinates'][0])
        except Exception:continue
        if inp(x,z) and m.get('on_offstreet_type')=='ON' and m.get('active_meter_flag')!='U':PR['meter'].append([cm(x),cm(z),{'Grey':0,'Yellow':1,'Green':2,'Red':3,'Blue':4,'Black':5}.get(m.get('cap_color'),0),round(kerbyaw(x,z),2)])
for m in J('racks'):
    try:x,z=loc(float(m['lat']),float(m['lon']))
    except Exception:continue
    if inp(x,z):PR['rack'].append([cm(x),cm(z),round(kerbyaw(x,z),2)])
for m in J('muni'):
    x,z=loc(float(m['latitude']),float(m['longitude']))
    if inp(x,z):PR['stop'].append([cm(x),cm(z),round(kerbyaw(x,z),2),int(m.get('shelter')=='1' or False)])
# lamps: OSM has 96; fill the gaps every ~32 m along kerbs of main streets (assumed)
lp=[(a[0]/100,a[1]/100) for a in PR['street_lamp']];nl=len(lp)
kb=BL.buffer(-.7).boundary
for g in(kb.geoms if hasattr(kb,'geoms') else [kb]):
    d=6
    while d<g.length:
        p=g.interpolate(d);d+=4
        if inp(p.x,p.y) and all(math.hypot(p.x-a,p.y-b)>31 for a,b in lp) and not XZ.contains(p) and (any(abs(p.x-v)<14 for v in MAJ) or any(abs(p.y-v)<14 for v in MZ[:3]) or abs(p.y-250)<25 or p.x>300):
            lp.append((p.x,p.y));PR['street_lamp'].append([cm(p.x),cm(p.y),round(kerbyaw(p.x,p.y),2)])
print('lamps real',nl,'filled',len(lp)-nl)
OUT['pr']=PR
# ---------- signs
# Outward normals in the SoMa grid, opposite the named traffic direction (data/out_speedfaces.md).
speed_faces = {'EASTBOUND TRAFFIC': -math.pi/2, 'WESTBOUND TRAFFIC': math.pi/2, 'NORTHBOUND TRAFFIC': 0, 'SOUTHBOUND TRAFFIC': math.pi}
SG=[('stop',r'^STOP$'),('oneway_r',r'ONE WAY \(RA\)'),('oneway_l',r'ONE WAY \(LA\)'),('dne','DO NOT ENTER'),('speed25','SPEED LIMIT 25'),('speed15','SPEED LIMIT 15|15 MPH'),('speed30','SPEED LIMIT 30'),('speed20','SPEED LIMIT 20'),('noleft','NO LEFT TURN'),('noright',r'NO RIGHT TURN \(SYM\)$|NO RIGHT TURN$'),('nor_red','NO RIGHT TURN.*ON RED|NO TURN ON RED'),('nouturn','NO U TURN'),('ped','PEDESTRIAN \(SYM\)'),('muni',r'MUNI.*(FLAG|LOCAL|RAPID)'),('bikeway','BIKE WAYFINDING|BIKE ROUTE'),('tow',r'^(TAN|TA\b|TANS|TANP)'),('nopark',r'^(NPRK|NP\b|NO PARK|NS\b)'),('p2hr',r'^(1|2|3|4) ?HR'),('load',r'LOAD|PLO|PASSENGER'),('hist','SOUTH END HISTORIC'),('rtl','RIGHT LANE MUST'),('ltl','LEFT LANE MUST'),('hump','SPEED (BUMP|HUMP)'),('hc',r'H/C')]
SI=[];cnt=collections.Counter();post=collections.defaultdict(list)
for s in J('signs'):
    if s.get('retirement_date') or s.get('status_code')!='IS':continue
    lg=(s.get('legend') or '').upper();k=next((i for i,(n,r) in enumerate(SG) if re.search(r,lg)),None)
    if k is None:continue
    try:x,z=loc(s['shape']['coordinates'][1],s['shape']['coordinates'][0])
    except Exception:continue
    if not inp(x,z):continue
    post[(round(x,0),round(z,0))].append((k,x,z,s,lg))
for ky,L_ in post.items():
    seenk=set();lv=0
    for k,x,z,s,lg in sorted(L_,key=lambda q:q[0]):
        if k in seenk or lv>2:continue
        seenk.add(k)
        if not BL.contains(Point(x,z)) and not IS.contains(Point(x,z)):
            q=BL.boundary.interpolate(BL.boundary.project(Point(x,z)))
            if q.distance(Point(x,z))<5:
                ya=kerbyaw(q.x,q.y);x,z=q.x-math.sin(ya)*.5,q.y-math.cos(ya)*.5
        ya=kerbyaw(x,z)
        if SG[k][0] in('stop','dne','speed25','speed15','speed30','speed20','noleft','noright','nor_red','nouturn','ped','rtl','ltl','muni','bikeway','hump'):
            sn=(s.get('streetname') or '');axis='z' if re.search(r'2ND|3RD|4TH|ZOE|RITCH|LONDON|STANFORD|CLARENCE|LUSK|CLYDE',sn) else 'x'
            cx=min(MAJ,key=lambda v:abs(v-x));cz=min(MZ,key=lambda v:abs(v-z))
            ya=(0 if z>cz else math.pi) if axis=='z' else (math.pi/2 if x>cx else -math.pi/2)
            if SG[k][0] in('dne','oneway_r'):pass
            if SG[k][0].startswith('speed') and sn in {'BRYANT ST','BRANNAN ST','TOWNSEND ST','02ND ST','03RD ST','04TH ST','WELSH ST','FREELON ST','TABER PL','ZOE ST'}:
                ya = speed_faces.get((s.get('corner_side_facing') or '').split(', ')[-1], ya)
        SI.append([k,cm(x),cm(z),round(ya,2),lv]);cnt[SG[k][0]]+=1;lv+=1
OUT['signs']=SI;OUT['sgn']=[n for n,_ in SG];print('signs',len(SI),cnt)
# ---------- signals
SIGI=[];
for a in MAJ:
    for b in MZ:SIGI.append([a,b,0])
SIGI+=[[276,-161,1],[-136,250,2],[148,250,2],[-137,129,1],[372,-255,3],[770,-256,3],[876,-256,3],[953,-210,3],[757,-41,3],[507,175,3],[650,38,2]]
OUT['sig']=SIGI
# ---------- parked cars
PK=[];EX=[LineString(p).buffer(3.4) for p,t in XWAY];EXU=prep(unary_union(EX))
KR=unary_union([LineString(p).buffer(3.2) for p,t,_,_ in WY if t.get('highway')=='service' and t.get('service') in('driveway','alley',None) and len(p)>1]);KP=prep(KR)
for ax,a0,a1,mid,w,dr,nm in PARK:
    perp=w>4;step=2.75 if perp else 6.1;s=a0+4
    while s<a1-4:
        x,z=(s,mid) if ax=='x' else (mid,s);k=rnd((nm,round(s),round(mid)))
        if k<.80 and inp(x,z) and not EXU.contains(Point(x,z)) and not KP.contains(Point(x,z)) and not BL.buffer(-.6).contains(Point(x,z)):
            sg=1 if (dr or '+')[0]=='+' else (-1 if (dr or '+')[0]=='-' else 1);ya=math.atan2(-sg if ax=='x' else 0,-sg if ax=='z' else 0)
            if perp:ya+=math.pi/2
            PK.append([cm(x),cm(z),round(ya+(k-.4)*.03,3),hsh((nm,s))%100])
        s+=step
# kerbside parking east of 2nd, from active street meters
mt=[]
for m in J('meters'):
    try:x,z=loc(m['shape']['coordinates'][1],m['shape']['coordinates'][0])
    except Exception:continue
    if x>305 and inp(x,z) and m.get('on_offstreet_type')=='ON' and m.get('active_meter_flag')!='U' and m.get('cap_color')!='Black':mt.append((x,z))
bb=BL.boundary;pp=[]
for x,z in mt:
    p=Point(x,z);q=bb.interpolate(bb.project(p))
    if q.distance(p)>3:continue
    ya=kerbyaw(x,z);nx,nz=math.sin(ya),math.cos(ya);a,b=q.x+nx*1.15,q.y+nz*1.15;yw=ya+math.pi/2 # traffic keeps right: kerb is on the right-hand side
    if rnd((round(a),round(b)))<.8 and all(math.hypot(a-u,b-v)>5.9 for u,v in pp) and not EXU.contains(Point(a,b)) and not BL.contains(Point(a,b)):pp.append((a,b));PK.append([cm(a),cm(b),round(yw,3),hsh((round(a),round(b)))%100])
print('parked east',len(pp))
for k in SITE['parking']:
    for row in k.get('rows') or []:
        try:
            x1,z1,x2,z2,n=map(float,row[:5]);n=int(n);ya=math.radians(float(k.get('stall_yaw_deg') or 0))
            if n<1:continue
            for i in range(n):
                a=x1+(x2-x1)*(i+.5)/n;b=z1+(z2-z1)*(i+.5)/n
                if rnd((round(a,1),round(b,1)))<.62 and inp(a,b):PK.append([cm(a),cm(b),round(ya,3),hsh((round(a),round(b)))%100])
        except Exception:pass
OUT['parked']=PK
# ---------- traffic lanes
LN=[]
for (st,dr),rows in LANE.items():
    ax='x' if st in('Bryant','Brannan','Townsend','King') else 'z';sg=1 if dr[0]=='+' else -1
    if dr not in('+x','-x','+z','-z'):continue
    spans=sorted({(a,b) for a,b,_,_,_ in rows});per=[sorted(m for a,b,m,_,_ in rows if (a,b)==s) for s in spans];n=min(len(p) for p in per)
    # keep lanes nearest the right-hand kerb for the direction
    hi=(ax=='x' and sg>0) or (ax=='z' and sg<0)
    for i in range(n):
        path=[]
        for s,p in zip(spans,per):
            m=(p[-1-i] if hi else p[i]);a,b=s;L_=b-a;path+= [(a+min(6,L_*.3),m),(b-min(6,L_*.3),m)]
        e0,e1=(PLAY[0]-60,PLAY[1]+60) if ax=='x' else (PLAY[2]-60,262 if st=='2nd' else PLAY[3]+40)
        path=[(e0,path[0][1])]+path+[(e1,path[-1][1])]
        path=[p for p in path];path=path if sg>0 else path[::-1]
        LN.append([st,dr]+[cm(v) for s,o in path for v in((s,o) if ax=='x' else (o,s))])
def way(names,f=lambda p,t:True):
    L=[LineString(p) for p,t,_,_ in WY if t.get('name') in names and t.get('highway') in('primary','secondary','tertiary','residential') and len(p)>1 and f(p,t)]
    m=linemerge(unary_union(L));m=max(m.geoms,key=lambda g:g.length) if hasattr(m,'geoms') else m;return m
def flow(names,side):  # one carriageway of King / Embarcadero, in driving direction
    seg={};
    for p,t,_,r in WY:
        if t.get('name') in names and t.get('oneway')=='yes' and t.get('highway')=='primary' and len(p)>1 and ((p[-1][0]>p[0][0])==(side>0)):seg[r[0]]=(r[-1],p)
    st=[k for k in seg if k not in {v[0] for v in seg.values()}];best=[]
    for k in st:
        o=[];
        while k in seg:e,p=seg.pop(k);o+=p if not o else p[1:];k=e
        if LineString(o).length>LineString(best).length if len(best)>1 and len(o)>1 else len(o)>len(best):best=o
    return best
def pathoff(P,o):
    g=offs(LineString(P).simplify(.05),o);g=max(g,key=lambda q:q.length) if g else LineString(P);c=list(g.coords)
    if math.hypot(c[0][0]-P[0][0],c[0][1]-P[0][1])>math.hypot(c[-1][0]-P[0][0],c[-1][1]-P[0][1]):c=c[::-1]
    return c
east={s:flow(('King Street','The Embarcadero'),s) for s in(1,-1)};print('king/embarcadero flows',{k:(round(LineString(v).length),[round(q) for q in v[0]+v[-1]]) for k,v in east.items() if len(v)>1})
def clipx(P,x0,x1):return [p for p in P if x0<=p[0]<=x1]
N2=[]
for l in LN:
    st,dr=l[0],l[1];pt=[(l[i]/100,l[i+1]/100) for i in range(2,len(l),2)]
    if st in('King','Brannan','Townsend','Bryant'):
        sg=1 if dr[0]=='+' else -1;w=[p for p in(pt if sg>0 else pt[::-1]) if p[0]<262]
        k=sum(1 for q in N2 if q[0]==st and q[1]==dr)
        if st=='King':E=clipx(pathoff(east[sg],(-1.65 if k==0 else 1.65)),300,1110);E=E if sg>0 else E[::-1]
        elif st=='Bryant':
            c=way(('Bryant Street',),lambda p,t:min(a[0] for a in p)>270);c=list(c.coords);c=c if c[0][0]<c[-1][0] else c[::-1]
            if k>0:E=[(330,w[-1][1]),(372,w[-1][1])]
            else:E=clipx(pathoff(c,1.7),322,936)
        else:
            c=way((st+' Street',),lambda p,t:min(a[0] for a in p)>270);c=list(c.coords);c=c if c[0][0]<c[-1][0] else c[::-1]
            E=clipx(pathoff(c,1.8*sg),300,745 if st=='Brannan' else 506)
        pt=w+E;pt=pt if sg>0 else pt[::-1];l=[st,dr]+[cm(v) for p in pt for v in p]
    N2.append(l)
c=way(('Bryant Street',),lambda p,t:min(a[0] for a in p)>370);c=list(c.coords);c=c if c[0][0]<c[-1][0] else c[::-1];N2.append(['Bryant','-x']+[cm(v) for p in clipx(pathoff(c,-1.7),392,930)[::-1] for v in p])
LN=N2
RL=[]
for p,t,_,_ in WY:
    if t.get('railway')=='light_rail' and len(p)>50 and t.get('name')=='Muni Metro':
        q=LineString(p).intersection(sbox(-440,-300,1110,440));q=max(q.geoms,key=lambda g:g.length) if hasattr(q,'geoms') else q;RL.append(list(q.coords))
OUT['railN']=[[cm(v) for a in q for v in a] for q in RL];print('N rails',[(len(q),[round(v) for v in q[0]+q[-1]]) for q in RL])
NMS={}
for p,t,_,_ in WY:
    if t.get('name') and t.get('highway') in('primary','secondary','tertiary','residential','unclassified','living_street','service') and len(p)>1 and LineString(p).intersects(sbox(PLAY[0],PLAY[2],PLAY[1],PLAY[3])):NMS.setdefault(re.sub(' Street$',' St',re.sub(' Place$',' Pl',t['name'])),[]).append([cm(v) for a in p for v in a])
OUT['names']=[[k,v] for k,v in NMS.items()]
OUT['lanes']=LN;print('lanes',[(l[0],l[1],len(l)//2-1) for l in LN],'parked',len(PK),'marks',len(MK))
OUT['mk']=[v for m in MK for v in m]
# ---------- pedestrian loops
PL=[]
for g in(BL.geoms if hasattr(BL,'geoms') else [BL]):
    if g.area<400:continue
    q=g.buffer(-1.7)
    for u in(q.geoms if hasattr(q,'geoms') else [q]):
        r=u.exterior.simplify(.35)
        if r.length>90 and r.intersects(sbox(PLAY[0],PLAY[2],PLAY[1],PLAY[3])):PL.append([cm(v) for p in r.coords for v in p])
# park path centre line
for p,t,_,_ in WY:
    if t.get('highway')=='footway' and t.get('footway') is None and len(p)>4 and p[0]!=p[-1] and LineString(p).within(park.buffer(6)) and LineString(p).length>40:PL.append([cm(v) for q in p+p[::-1][1:] for v in q])
_w=_sp.get('walk') or [] # the walkers' line in South Park follows the surveyed planks, not the older map
if _w:PL=[l for l in PL if not all(5600<x<22000 and -17000<z<-14700 for x,z in zip(l[::2],l[1::2]))]+[[cm(v) for q in _w+_w[::-1][1:] for v in q]]
OUT['loops']=PL;OUT['prom']=[[cm(v) for p in g.exterior.coords for v in p] for g in(PROM.geoms if hasattr(PROM,'geoms') else [PROM])];OUT['x']=[[cm(v) for q in(p[0],p[-1]) for v in q] for p,t in XWAY if LineString(p).length>5 and t.get('crossing')!='unmarked'];print('loops',len(PL))
BR=[];pb=sbox(PLAY[0]+2,PLAY[2]+2,PLAY[1]-2,PLAY[3]-2).exterior;sn=[]
for p,t,_,_ in WY:
    if t.get('highway') in('primary','secondary','tertiary','residential','unclassified','busway') and len(p)>1:
        q=LineString(p).intersection(pb)
        for u in(q.geoms if hasattr(q,'geoms') else [q]):
            if u.is_empty or u.geom_type!='Point' or not LAND.contains(u):continue
            if any(math.hypot(u.x-a,u.y-b)<5 for a,b in sn):continue
            sn.append((u.x,u.y));l=LineString(p);d=l.project(u);a=l.interpolate(max(0,d-2));b=l.interpolate(d+2);yw=math.atan2(b.x-a.x,b.y-a.y);w=max(8,int((t.get('lanes') or '2').split(';')[0])*3.6+3);BR.append([cm(u.x),cm(u.y),round(yw,2),cm(w)])
OUT['barr']=BR;print('barricades',[(b[0]//100,b[1]//100) for b in BR])
OUT['play']=PLAY
del OUT['_dbg'];json.dump(OUT,open('../../src/city.json','w'),separators=(',',':'));import os
print({k:len(json.dumps(v,separators=(',',':')))//1024 for k,v in OUT.items()},os.path.getsize('../../src/city.json')//1024,'KB')
import pickle;pickle.dump(dict(BL=BL,B=[(b['id'],b['g'],b['h']) for b in B],IS=IS),open('dbg.pkl','wb'))
