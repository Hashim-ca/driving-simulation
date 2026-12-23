"""Pedestrians part 6: clips for people who are doing something: sit, sitlap (typing at a table), lean (back to a wall), kneel (at a bike or a lock)
and reach (both hands on something upright: a poster, a counter, a van's shelf).

python3 pseat.py [p0 p3 ...]   adds them to people/pN.glb (OUT=folder for another place). mkpeople.py runs it on every person it builds, so a rebuilt
person comes out the same. It only appends: meshes, pictures and the other clips keep their bytes. Running it twice changes nothing.

Space: metres, x = the person's left, y up, z forward, origin on the ground. What the game has to know (src/life.js, src/sim.js):
  sit, sitlap   the seat is .46 high and its middle is .40 behind the origin; the table top is .74 high and its near edge .14 behind the origin
  lean          the wall is .27 behind the origin
  kneel         the hands work .52 in front, .5 high
  reach         the thing stands .50 in front
Where a body touches is measured on the skinned mesh of each person, clothes and backpack included, not guessed."""
import json,math,os,struct,sys,numpy as np
SEAT,WALL=.46,-.27
CLIPS=('sit','sitlap','lean','kneel','reach');T=6.;N=12
ex=lambda *a:np.array(a,float)
def rot(ax,deg):
    a=ex(*ax);a/=np.linalg.norm(a);t=math.radians(deg);c,s=math.cos(t),math.sin(t);x,y,z=a
    return np.array([[c+x*x*(1-c),x*y*(1-c)-z*s,x*z*(1-c)+y*s],[y*x*(1-c)+z*s,c+y*y*(1-c),y*z*(1-c)-x*s],[z*x*(1-c)-y*s,z*y*(1-c)+x*s,c+z*z*(1-c)]])
Rx=lambda a:rot((1,0,0),a);Ry=lambda a:rot((0,1,0),a);Rz=lambda a:rot((0,0,1),a)
unit=lambda v:v/max(np.linalg.norm(v),1e-9)
def frame(d,h):d=unit(d);h=unit(h-d*(h@d));return np.array([d,h,np.cross(d,h)]).T
def between(a,b):
    a,b=unit(a),unit(b);v=np.cross(a,b);c=a@b
    if c<-.9999:return rot((1,0,0),180)
    K=np.array([[0,-v[2],v[1]],[v[2],0,-v[0]],[-v[1],v[0],0]]);return np.eye(3)+K+K@K/(1+c)
def ik(a,b,l1,l2,hint):
    """middle joint between a and b with lengths l1,l2 bending towards hint"""
    d=b-a;L=min(np.linalg.norm(d),(l1+l2)*.9995);u=unit(d);x=(l1*l1-l2*l2+L*L)/(2*L);h=math.sqrt(max(l1*l1-x*x,0));return a+u*x+unit(hint-u*(hint@u))*h
def quat(m):
    t=np.trace(m)
    if t>0:s=math.sqrt(t+1)*2;q=[(m[2,1]-m[1,2])/s,(m[0,2]-m[2,0])/s,(m[1,0]-m[0,1])/s,s/4]
    else:
        i=int(np.argmax(np.diag(m)));j,k=(i+1)%3,(i+2)%3;s=math.sqrt(max(1+m[i,i]-m[j,j]-m[k,k],1e-12))*2;q=[0]*4;q[i]=s/4;q[j]=(m[j,i]+m[i,j])/s;q[k]=(m[k,i]+m[i,k])/s;q[3]=(m[k,j]-m[j,k])/s
    q=np.array(q);return q/np.linalg.norm(q)
def mat(q):x,y,z,w=q;return np.array([[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]])
CT={5120:'i1',5121:'u1',5122:'<i2',5123:'<u2',5125:'<u4',5126:'<f4'};CN={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
class Glb:
    def __init__(s,path):
        b=open(path,'rb').read();l=struct.unpack('<I',b[12:16])[0];s.g=json.loads(b[20:20+l]);n=struct.unpack('<I',b[20+l:24+l])[0];s.bin=bytearray(b[28+l:28+l+n]);g=s.g
        own=[a for a in g['animations'] if a['name'] in CLIPS]
        if own:                       # made before: take that off again
            i=min(q[k] for a in own for q in a['samplers'] for k in('input','output'));v=g['accessors'][i]['bufferView'];del s.bin[g['bufferViews'][v]['byteOffset']:];del g['accessors'][i:];del g['bufferViews'][v:];g['animations']=[a for a in g['animations'] if a not in own]
        g['buffers'][0]['byteLength']=len(s.bin)
    def get(s,i):
        a=s.g['accessors'][i];v=s.g['bufferViews'][a['bufferView']];d=np.dtype(CT[a['componentType']]);c=CN[a['type']];o=v.get('byteOffset',0)+a.get('byteOffset',0);st=v.get('byteStride',d.itemsize*c)
        x=np.stack([np.frombuffer(s.bin,d,c,o+k*st) for k in range(a['count'])]) if st!=d.itemsize*c else np.frombuffer(s.bin,d,c*a['count'],o).reshape(-1,c)
        return x/(127 if d=='i1' else 255 if d=='u1' else 32767 if d.kind=='i' else 65535) if a.get('normalized') else np.array(x)
    def save(s,path):
        while len(s.bin)%4:s.bin.append(0)
        s.g['buffers'][0]['byteLength']=len(s.bin);j=json.dumps(s.g,separators=(',',':')).encode();j+=b' '*(-len(j)%4);open(path,'wb').write(struct.pack('<III',0x46546C67,2,28+len(j)+len(s.bin))+struct.pack('<II',len(j),0x4E4F534A)+j+struct.pack('<II',len(s.bin),0x004E4942)+bytes(s.bin))
def add(path):
    G=Glb(path);g=G.g;nd=g['nodes'];idx={n['name']:i for i,n in enumerate(nd)};par={nd[c]['name']:n['name'] for n in nd for c in n.get('children',[]) if 'mesh' not in nd[c]};par.pop('hips',None)
    order=['hips']
    for n in order:order+=[nd[c]['name'] for c in nd[idx[n]].get('children',[])]
    J={}
    for n in order:J[n]=(J[par[n]] if n in par else 0)+ex(*nd[idx[n]]['translation'])
    hm=(J['thigh.L']+J['thigh.R'])/2;H=J['head'][1]/1.55;who=int(''.join(q for q in os.path.basename(path) if q.isdigit()));k_=1 if who%2 else -1
    old={a['name']:a for a in g['animations']};first=lambda name:{(nd[c['target']['node']]['name'],c['target']['path']):G.get(old[name]['samplers'][c['sampler']]['output'])[0] for c in old[name]['channels']}
    idle=first('idle');phone=first('phone') if 'phone' in old else None
    def place(D,root):
        P={}
        for n in order:P[n]=P[par[n]]+D[par[n]]@(J[n]-J[par[n]]) if n in par else root+D['hips']@(J['hips']-hm)
        return P
    # the ankle's height over the ground comes from the standing foot of the idle clip (it holds the sole)
    D={}
    for n in order:l=mat(idle[(n,'rotation')]) if (n,'rotation') in idle else np.eye(3);D[n]=D[par[n]]@l if n in par else l
    P=place(D,ex(*idle[('hips','translation')])-D['hips']@(J['hips']-hm));A=min(P['foot.L'][1],P['foot.R'][1])
    LB={s:(np.linalg.norm(J['shin.'+s]-J['thigh.'+s]),np.linalg.norm(J['foot.'+s]-J['shin.'+s])) for s in 'LR'};UA={s:(np.linalg.norm(J['forearm.'+s]-J['arm.'+s]),np.linalg.norm(J['hand.'+s]-J['forearm.'+s])) for s in 'LR'}
    # the near mesh, to measure where the body touches
    jn=[nd[i]['name'] for i in g['skins'][0]['joints']];a=g['meshes'][0]['primitives'][0]['attributes'];V,JJ,WW=G.get(a['POSITION']),G.get(a['JOINTS_0']),G.get(a['WEIGHTS_0'])
    def weight(*names):return (WW*np.isin(JJ,[jn.index(n) for n in names])).sum(1)
    def skin(D,root,sel):
        P=place(D,root);o=np.zeros((sel.sum(),3))
        for k in range(4):
            j=JJ[sel][:,k];w=WW[sel][:,k:k+1]
            for q in np.unique(j):m=j==q;n=jn[q];o[m]+=w[m]*((V[sel][m]-J[n])@D[n].T+P[n])
        return o
    # which hand holds something: the phone (R) has a clip of its own to take the arm from; a cup is p1's left (see cast.py)
    lift=[.05]                    # the foot that stands on its toes: how much higher its ankle is
    def pose(kind,t):
        w=2*math.pi;s1=math.sin(w*t);br=math.sin(w*2*t+.6);D={};look=20*math.sin(w*t+who)*(.6 if kind=='sit' else .15)+k_*6*(kind in('sit','lean'));ph=phone is not None and kind in('sit','lean')
        if kind=='sit':hips=Rx(-14);sp,ch,ne,he=9,-1+.6*br,3,3+1.5*s1;root=ex(.004*s1,0,-.40)
        elif kind=='sitlap':hips=Rx(-4);sp,ch,ne,he=3,12+.5*br,14,13+1.2*s1;root=ex(0,0,-.36)
        elif kind=='lean':hips=Ry(4*k_)@Rx(-3);sp,ch,ne,he=-5,-1+.6*br,6,2+1.5*s1;root=ex(.012*k_,0,-.10)
        elif kind=='kneel':hips=Rx(7);sp,ch,ne,he=8,13+br,4,14+2*s1;root=ex(0,0,0)
        else:hips=Rx(1);sp,ch,ne,he=0,2+.5*br,-2,-5+3*s1;root=ex(.02*k_,0,-.02)
        D['hips']=hips;D['spine']=hips@Rx(sp);D['chest']=D['spine']@Ry(1.5*s1)@Rx(ch);D['neck']=D['chest']@Ry(look*.25)@Rx(ne);D['head']=D['neck']@Ry(look*.6)@Rz(2*math.sin(w*t+1+who))@Rx(he)
        if ph:D['neck']=D['chest']@Rx(14);D['head']=D['neck']@Rx(18+1.2*s1)
        down=kind=='sitlap' or ph;D['lids']=D['head']@Rx(15 if down else 3);D['eyes']=D['head']@Rx(9 if down else 0);D['shoulder.L']=D['shoulder.R']=D['chest']
        F={}                          # feet: ankle, pitch, toe bend, way the toes point
        for s,sg in(('L',1),('R',-1)):
            f=1 if sg==k_ else 0
            if kind=='sit':F[s]=(ex(sg*(.10+.015*f),A,.02+.10*f),0,0,sg*8)
            elif kind=='sitlap':F[s]=(ex(sg*.095,A+(0 if f else lift[0]),.05 if f else -.16),0 if f else 32,0 if f else -32,sg*6)
            elif kind=='lean':F[s]=(ex(sg*.085,A,.085+.06*f),0,0,sg*(7+4*f))
            elif kind=='kneel':F[s]=(ex(sg*.13,A,.40),0,0,sg*4) if s=='L' else (ex(sg*.11,A+lift[0],-.43),62,-58,sg*2)
            else:F[s]=(ex(sg*.10,A,.03 if f else -.10),0,0,sg*7)
        if kind in('lean','reach'):
            y=9
            for s in 'LR':h=root+D['hips']@(J['thigh.'+s]-hm);l=sum(LB[s])*.994;f=F[s][0];y=min(y,f[1]+math.sqrt(l*l-(f[0]-h[0])**2-(f[2]-h[2])**2)-h[1])
            root=root+ex(0,y,0)
        return D,root,F
    def limbs(kind,t,D,root,F):
        w=2*math.pi;s1=math.sin(w*t);KN={}
        for s,sg in(('L',1),('R',-1)):
            f,p,tb,to=F[s];hj=root+D['hips']@(J['thigh.'+s]-hm);kn=KN[s]=ik(hj,f,*LB[s],Ry(to)@ex(0,.25 if kind in('sit','sitlap') else 0,1))
            for n,a,b,ja,jb in(('thigh.',hj,kn,'thigh.','shin.'),('shin.',kn,f,'shin.','foot.')):D[n+s]=frame(b-a,Ry(to)@ex(1,0,0))@frame(J[jb+s]-J[ja+s],ex(1,0,0)).T
            D['foot.'+s]=Ry(to)@Rx(p);D['toe.'+s]=D['foot.'+s]@Rx(tb)
        P=place({**{n:np.eye(3) for n in order},**D},root)
        for s,sg in(('L',1),('R',-1)):
            S=P['arm.'+s];rest=unit(J['hand.'+s]-J['forearm.'+s]);hint=ex(sg*.45,-1,-.45);src=phone if phone is not None and s=='R' and kind in('sit','lean') else idle if who==1 and s=='L' and kind in('sit','lean') else None
            if src is not None:
                for n in('arm.','forearm.','hand.'):D[n+s]=D[par[n+s]]@mat(src[(n+s,'rotation')])
                continue
            if kind=='sit':tg=KN[s]*.62+P['thigh.'+s]*.38+ex(-sg*.015,.115,-.01);u=unit(ex(-sg*.35,-.30,1));palm=ex(0,-1,-.2)
            elif kind=='sitlap':q=math.sin(w*t*(5 if s=='L' else 4)+sg);tg=ex(sg*.085,.805+.006*q,-.05+.004*q);u=unit(ex(-sg*.18,-.12,1));palm=ex(0,-1,-.1)
            elif kind=='lean':tg=root+ex(sg*.205,.015+.004*s1,.10);u=unit(ex(-sg*.55,-1,.12));palm=ex(-sg*.6,0,-1);hint=ex(sg,-.2,-.9)
            elif kind=='kneel':q=math.sin(w*t*2+(1.5 if s=='L' else 0));tg=ex(sg*.07,.50+.025*q,.47+.015*math.sin(w*t*3+sg));u=unit(ex(-sg*.35,-.25,1));palm=ex(-sg*.75,-.6,0)
            else:q=math.sin(w*t+(0 if s=='L' else 2.2));tg=ex(sg*(.17+.05*q),(1.30+.10*math.sin(w*t*2+sg*.8))*H,.34);u=unit(ex(-sg*.15,.95,.32));palm=ex(0,-.3,1)
            d=tg-S;L=sum(UA[s])*.985
            if np.linalg.norm(d)>L:tg=S+unit(d)*L
            E=ik(S,tg,*UA[s],hint);D['arm.'+s]=between(J['forearm.'+s]-J['arm.'+s],E-S);B=between(D['arm.'+s]@(J['hand.'+s]-J['forearm.'+s]),tg-E)@D['arm.'+s]
            R=frame(u,palm)@frame(rest,ex(-sg,0,0)).T;ax=unit(tg-E);M=quat(R@B.T);tw=(2*math.degrees(math.atan2(M[:3]@ax,M[3]))+180)%360-180
            D['forearm.'+s]=rot(ax,tw*.7)@B;D['hand.'+s]=R;D['arm.'+s]=rot(E-S,tw*.1)@D['arm.'+s]
        return D
    while len(G.bin)%4:G.bin.append(0)
    view=len(g['bufferViews']);g['bufferViews'].append({'buffer':0,'byteOffset':len(G.bin),'byteLength':0});start=len(G.bin);memo={}
    def put(x,ct,ty,**k):
        x=np.asarray(x);b=(np.round(x*32767).astype('<i2') if ct==5122 else x.astype('<f4')).tobytes();key=(b,ty,ct)
        if key in memo:return memo[key]
        while len(G.bin)%4:G.bin.append(0)
        a={'bufferView':view,'componentType':ct,'count':len(x),'type':ty,'byteOffset':len(G.bin)-start,**k}
        if ct==5122:a['normalized']=True
        G.bin.extend(b);g['accessors'].append(a);memo[key]=len(g['accessors'])-1;return memo[key]
    pel=weight('hips','thigh.L','thigh.R')>.9;tor=weight('chest','spine','hips','neck','head','shoulder.L','shoulder.R')>.97;knee=weight('thigh.R','shin.R')>.9;info={}
    for kind in CLIPS:
        dy=dz=0.;move=lambda F:{s:(f[0]+ex(0,0,dz),)+f[1:] for s,f in F.items()}
        def at(t):D,r,F=pose(kind,t);r=r+ex(0,dy,dz);return limbs(kind,t,D,r,move(F) if kind=='lean' else F),r
        if kind=='sitlap':toes=weight('foot.R' if k_>0 else 'foot.L','toe.R' if k_>0 else 'toe.L')>.9
        elif kind=='kneel':toes=weight('foot.R','toe.R')>.9
        for _ in range(6):            # a few rounds: moving the hips changes the legs a little
            if kind in('sit','sitlap'):
                dy=dy or SEAT+.10;D,r=at(0);X=skin(D,r,pel);m=(X[:,2]<r[2]+.10)&(X[:,2]>r[2]-.16);dy=min(dy+SEAT-.012-np.percentile(X[m][:,1],4),SEAT+.122)          # never higher: under a long coat it is the skirt that was measured
            elif kind=='kneel':dy=dy or .47;D,r=at(0);dy-=(skin(D,r,knee)[:,1].min()-.004)*.7
            if kind in('sitlap','kneel'):lift[0]-=skin(D,r,toes)[:,1].min()-.001
            if kind=='lean':D,r=at(0);dz+=WALL-.006-np.percentile(skin(D,r,tor)[:,2],.3)
        fr=[at((i/N)%1) for i in range(N+1)];X=skin(*fr[0],np.ones(len(V),bool));info[kind]=dict(low=round(float(X[:,1].min()),3),back=round(float(X[:,2].min()),3),hip=round(float(dy),3))
        times=np.arange(N+1)*T/N;S=[];C=[]
        def ch(n,path,x,tm=times):
            if np.ptp(x,axis=0).max()<2e-4:x=x[[0,-1]];tm=tm[[0,-1]]
            S.append({'input':put(tm.reshape(-1,1),5126,'SCALAR',min=[float(tm[0])],max=[float(tm[-1])]),'output':put(x,5126 if path=='translation' else 5122,'VEC3' if path=='translation' else 'VEC4'),'interpolation':'LINEAR'});C.append({'sampler':len(S)-1,'target':{'node':idx[n],'path':path}})
        ch('hips','translation',np.array([r+D['hips']@(J['hips']-hm) for D,r in fr]))
        for n in order:
            q=[];tm=times
            for D,_ in fr:
                l=quat(D[par[n]].T@D[n] if n in par else D[n]);q.append(-l if q and q[-1]@l<0 else l)
            q=np.array(q)
            if n=='lids':l0=q[0];l1=quat(Rx(34));tm=ex(0,1.9,1.98,2.02,2.12,4.7,4.78,4.82,4.92,T);q=np.array([l0,l0,l1,l1,l0,l0,l1,l1,l0,l0])          # two blinks
            ch(n,'rotation',q,tm)
        g['animations'].append({'channels':C,'name':kind,'samplers':S})
    g['bufferViews'][view]['byteLength']=len(G.bin)-start;n0=os.path.getsize(path);G.save(path);return n0,os.path.getsize(path),info
if __name__=='__main__':
    out=os.environ.get('OUT',os.path.join(os.path.dirname(os.path.abspath(__file__)),'people'));sel=sys.argv[1:] or [f[:-4] for f in sorted(os.listdir(out)) if f.endswith('.glb')]
    for n in sel:
        if n!='p17':print(n,*add(f'{out}/{n}.glb'))          # not the one behind a pushchair
