"""Pedestrians for SoMa Drive, part 1: body mesh, rig pose, mesh tools, UV packing, texel baking.
Body mesh, targets and skeleton are the CC0 MakeHuman assets in ../mh. Everything else is made here.
Space: metres, x = the person's left, y up, z forward (same as glTF). Blender gets (x,-z,y).
Other parts: pface.py (skin and eyes), phair.py, pcloth.py, pmove.py (clips), mkpeople.py (build + glb)."""
import bpy,bmesh,json,sys,math,os,numpy as np,cv2
from mathutils import Matrix,Vector,Quaternion
from mathutils.bvhtree import BVHTree
from scipy.spatial import cKDTree
MH=__import__('os').environ.get('MH',__import__('os').path.join(__import__('os').path.dirname(__import__('os').path.abspath(__file__)),'mh',''))
Z=np.load(MH+'targets.npz')
V0=[];F=[];FT=[];G=[];VT=[];g=None
for l in open(MH+'base.obj'):
    if l[:2]=='g ':g=l[2:].strip()
    elif l[:2]=='v ':V0.append([float(x) for x in l.split()[1:4]])
    elif l[:3]=='vt ':VT.append([float(x) for x in l.split()[1:3]])
    elif l[:2]=='f ':
        q=[x.split('/') for x in l.split()[1:]];F.append([int(a[0])-1 for a in q]);FT.append([int(a[1])-1 for a in q]);G.append(g)
V0=np.array(V0);VT=np.array(VT);NB=13380                     # V0 = canonical coordinates (decimetres), used for all painting
FACE={k:[i for i,q in enumerate(G) if q==k] for k in set(G)}
SK=json.load(open(MH+'default.mhskel'));WT=json.load(open(MH+'default_weights.mhw'))['weights']
MB=[];_b=dict(SK['bones'])                                    # MakeHuman bones, parents first
while _b:
    for k in list(_b):
        if _b[k]['parent'] is None or _b[k]['parent'] in MB:MB.append(k);_b.pop(k)
MI={k:i for i,k in enumerate(MB)}
WF=np.zeros((len(V0),len(MB)))
for b,l in WT.items():
    for v,w in l:WF[v,MI[b]]+=w
s=WF.sum(1);WF[s>0]/=s[s>0][:,None]
# game skeleton: name, source bone, parent
RB=[('hips','root',None),('spine','spine04','hips'),('chest','spine02','spine'),('neck','neck01','chest'),('head','head','neck'),('lids','orbicularis03.L','head'),('eyes','eye.L','head')]
for s in 'LR':
    RB+=[(f'shoulder.{s}',f'clavicle.{s}','chest'),(f'arm.{s}',f'upperarm01.{s}',f'shoulder.{s}'),(f'forearm.{s}',f'lowerarm01.{s}',f'arm.{s}'),(f'hand.{s}',f'wrist.{s}',f'forearm.{s}'),
         (f'thigh.{s}',f'upperleg01.{s}','hips'),(f'shin.{s}',f'lowerleg01.{s}',f'thigh.{s}'),(f'foot.{s}',f'foot.{s}',f'shin.{s}'),(f'toe.{s}',f'toe2-1.{s}',f'foot.{s}')]
NAMES=[r[0] for r in RB];NI={n:i for i,n in enumerate(NAMES)};PAR={r[0]:r[2] for r in RB};SRC={r[1]:r[0] for r in RB}
SRC['orbicularis03.R']='lids';SRC['eye.R']='eyes'
for s in 'LR':
    for t in '1345':SRC[f'toe{t}-1.{s}']=f'toe.{s}'
# what somebody holds has a bone of its own on that hand: a clip in which both hands are busy can put the thing away (pseat.py)
RB.append(('prop','wrist.R','hand.R'));NAMES.append('prop');NI['prop']=len(NAMES)-1;PAR['prop']='hand.R'
def propside(s):RB[-1]=('prop',f'wrist.{s}',f'hand.{s}');PAR['prop']=f'hand.{s}'
def red(b):
    while b not in SRC:b=SK['bones'][b]['parent']
    return SRC[b]
RED=np.zeros((len(MB),len(NAMES)))
for b in MB:RED[MI[b],NI[red(b)]]=1
W=WF@RED

def tgt(n,w,V):
    n='targets/'+n
    if n+'.vector' in Z:V[Z[n+'.index']]+=Z[n+'.vector']*1e-3*w
    else:print('missing',n)
def rgb(h):
    if not isinstance(h,str):return np.array(h,float)
    h=h.lstrip('#');c=[int(h[i:i+2],16)/255 for i in(0,2,4)]
    return np.array([x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4 for x in c])
def srgb(c):c=np.clip(c,0,1);return np.where(c<=.0031308,c*12.92,1.055*c**(1/2.4)-.055)
def lab(c):
    q=np.asarray(c,float)@np.array([[.4124,.2126,.0193],[.3576,.7152,.1192],[.1805,.0722,.9505]])/np.array([.9505,1.,1.089]);f=np.where(q>.008856,np.cbrt(q),7.787*q+16/116);return np.array([116*f[1]-16,500*(f[0]-f[1]),200*(f[1]-f[2])])
def unlab(L):
    y=(L[0]+16)/116;f=np.array([y+L[1]/500,y,y-L[2]/200]);q=np.where(f>.2069,f**3,(f-16/116)/7.787)*np.array([.9505,1.,1.089]);return np.clip(q@np.array([[3.2406,-.9689,.0557],[-1.5372,1.8758,-.2040],[-.4986,.0415,1.0570]]),.004,1)
def skintone(h):
    """the colour of real skin (linear) at the lightness of h. Measured faces lie at Lab hue 45 to 57 degrees with chroma 14 (very dark) to 22; painted ones are always too yellow and
    too strong, and the camera's curve adds a fifth in the shade"""
    L,a,b=lab(rgb(h));t=np.clip(math.degrees(math.atan2(b,a)),45,72);t=math.radians(49+(t-45)*.33);C=min(math.hypot(a,b),np.interp(L,[25,38,52,66,80],[12.6,15.8,18.2,18.2,16.]));L=min(L,52+(L-52)*.42);return unlab(np.array([L,C*math.cos(t),C*math.sin(t)]))          # sunlit faces are never as light as paper: L 64 is a pale one
def dull(h,k=.66):
    """the colour of cloth that has been washed and worn: less pure than the word for it, never white as paper"""
    c=rgb(h);y=float(c@np.array([.2126,.7152,.0722]));c=y+(c-y)*k;return c*(1-.42*smooth(.30,.80,y))*(1-.22*smooth(.12,.35,y))*(1-.24*smooth(.02,.10,y))
def smooth(a,b,x):t=np.clip((x-a)/(b-a),0,1);return t*t*(3-2*t)
def gauss(x,m,s):return np.exp(-((x-m)/s)**2)
def shape(c):
    V=V0.copy();sx=c['sex']
    for e,w in c['eth'].items():
        for a,wa in c['age'].items():tgt(f'macrodetails/{e}-{sx}-{a}',w*wa,V)
    for a,wa in c['age'].items():
        m,wt=c.get('mus','averagemuscle'),c.get('wt',{'averageweight':1})
        for k,q in wt.items():tgt(f'macrodetails/universal-{sx}-{a}-{m}-{k}',wa*q,V)
        tgt(f'macrodetails/proportions/{sx}-{a}-averagemuscle-averageweight-idealproportions',wa*c.get('ideal',.35),V)
    # MakeHuman's necks are longer and thinner, its skulls a little larger than those one meets
    fc=dict(c.get('face',{}));add=lambda n,w:fc.__setitem__(n,fc.get(n,0)+w);fc.pop('neck/neck-scale-vert-incr',0);add('neck/neck-scale-vert-decr',.45);add('neck/neck-scale-horiz-incr',.40 if sx=='male' else .15);add('neck/neck-scale-depth-incr',.30 if sx=='male' else .10);add('head/head-scale-vert-decr',.22);add('head/head-scale-horiz-decr',.12);add('eyes/*-eye-scale-decr',.12)
    for n,w in fc.items():
        # 'x/l-foo' keys starting with * apply to both sides
        if '*' in n:
            for q in 'lr':tgt(n.replace('*',q),w,V)
        else:tgt(n,w,V)
    for n,w in c.get('expr',{}).items():
        e=max(c['eth'],key=c['eth'].get)
        for q in(('left','right') if '*' in n else ('',)):tgt(f'expression/units/{e}/'+n.replace('*',q),w,V)
    V=V/10;body=V[:NB];V[:,1]-=body[:,1].min();V*=c['h']/V[:NB,1].max();return V

# ---------- posing the body for the bind pose (arms at the sides, relaxed fingers), full MakeHuman skeleton
def rot(ax,deg):return np.array(Matrix.Rotation(math.radians(deg),3,Vector(ax)))
def between(a,b):return np.array(Vector(a).rotation_difference(Vector(b)).to_matrix())
def unit(v):v=np.asarray(v,float);return v/np.linalg.norm(v)
def stand(c,V):
    """returns function k->(global rotations R, joint positions H) for blend k in 0..1 from the A pose, and hand frames"""
    H0={b:V[SK['joints'][SK['bones'][b]['head']]].mean(0) for b in MB};T0={b:V[SK['joints'][SK['bones'][b]['tail']]].mean(0) for b in MB}
    def pose(k):
        R={};ax=np.eye(3)
        def par(b):p=SK['bones'][b]['parent'];return R[p] if p else ax
        tw={};add={}
        for s,sg in(('L',1),('R',-1)):
            d0=H0[f'lowerarm01.{s}']-H0[f'upperarm01.{s}'];d1=unit(d0);t1=unit((sg*c.get('armout',.095),-1,-.03));u=unit(d1*(1-k)+t1*k);A=between(d1,u)
            e0=H0[f'wrist.{s}']-H0[f'lowerarm01.{s}'];e1=unit(A@e0);t2=unit((sg*.05,-1,.24));v=unit(e1*(1-k)+t2*k);B=between(e1,v)@A
            f=unit(H0[f'finger3-1.{s}']-H0[f'wrist.{s}']);th=H0[f'finger2-1.{s}']-H0[f'finger5-1.{s}'];n=unit(np.cross(f,th))*sg;f1=B@f;n1=B@n
            want=unit((-sg*.84,0,-.54));n2=unit(n1-v*(n1@v));w2=unit(want-v*(want@v));ang=math.degrees(math.atan2(np.cross(n2,w2)@v,n2@w2))*k
            add[f'shoulder01.{s}']=rot((0,0,1),-sg*4.5*k)
            R[f'upperarm01.{s}']=A;R[f'upperarm02.{s}']=rot(u,ang*.12)@A
            R[f'lowerarm01.{s}']=rot(v,ang*.35)@B;R[f'lowerarm02.{s}']=rot(v,ang*.8)@B
            Hd=rot(v,ang)@B;f2=Hd@f;Hd=between(f2,unit(f2*.6+v*.4*(np.linalg.norm(f2))))@Hd;R[f'wrist.{s}']=Hd
            grip=c.get('grip',{}).get(s);grip={'ice':'cup'}.get(grip,grip);m=unit(f)
            for i in range(1,6):
                ch=[f'finger{i}-{j}.{s}' for j in(1,2,3)]
                fd=unit(H0[ch[1]]-H0[ch[0]]);par_=Hd
                if i>1:
                    fl=fd-n*(fd@n);want_=unit(unit(fl)*(.13 if grip is None else .25)+unit(m-n*(m@n))*(.87 if grip is None else .75)) if grip not in('cup','strap','bar') else unit(unit(fl)*.4+unit(m-n*(m@n))*.6);S=between(unit(fl),want_);axc=np.cross(want_,n)
                    cur={None:[(17,26,14),(24,32,18),(29,37,20),(34,40,22)],'phone':[(20,34,26),(24,40,30),(24,44,32),(26,46,34)],'cup':[(24,46,30),(26,50,32),(28,50,32),(32,48,30)],'strap':[(34,60,40),(38,64,42),(40,66,42),(42,64,40)],'bar':[(50,76,43),(52,76,43),(53,76,43),(54,75,42)],'laptop':[(12,30,46),(14,32,48),(14,32,48),(14,30,44)]}[grip][i-2];a=0
                    for j,b in enumerate(ch):a+=cur[j]*k;R[b]=Hd@rot(axc,a)@(S if k>0 else ax)
                else:
                    a={None:(6,10,14),'phone':(4,18,22),'cup':(-6,16,24),'strap':(0,22,30),'bar':(-4,22,30),'laptop':(2,8,10)}[grip];q=0
                    S_=ax
                    if grip in(None,'phone'):fdn=unit(m*.90+unit(th)*.34+n*.30) if grip is None else unit(m*.80+n*.52+unit(th)*.12);S_=between(fd,unit(fd*(1-k)+fdn*k));fd=S_@fd
                    axc=np.cross(fd,unit(n*.55+(m)*.45*(1 if grip is None else .2)));axc=unit(axc)
                    for j,b in enumerate(ch):q+=a[j]*k;R[b]=Hd@rot(axc,q)@S_
        for b in MB:
            if b in R:continue
            R[b]=add.get(b,ax)@par(b)
        H={}
        for b in MB:
            p=SK['bones'][b]['parent'];H[b]=H0[b] if not p else H[p]+R[p]@(H0[b]-H0[p])
        return R,H
    return pose,H0
def lbs(P,Wm,R,H,H0):
    o=np.zeros_like(P)
    for b,i in MI.items():
        w=Wm[:,i];ix=np.nonzero(w>1e-5)[0]
        if len(ix):o[ix]+=w[ix,None]*((P[ix]-H0[b])@R[b].T+H[b])
    return o

# ---------- small mesh tools (numpy polygon soup: P, list of faces)
def sub(V,faces):
    ids=sorted({i for f in faces for i in f});m={v:k for k,v in enumerate(ids)}
    return np.array(ids),[[m[i] for i in f] for f in faces]
def normals(P,F):
    N=np.zeros_like(P)
    for n in(3,4):
        q=np.array([f for f in F if len(f)==n])
        if len(q):
            p=P[q];k=np.cross(p[:,2 if n==4 else 1]-p[:,0],p[:,3 if n==4 else 2]-p[:,1 if n==4 else 0])
            for j in range(n):np.add.at(N,q[:,j],k)
    l=np.linalg.norm(N,axis=1);l[l==0]=1;return N/l[:,None]
def edges(F):return np.unique(np.sort(np.array([(a,b) for f in F for a,b in zip(f,f[1:]+f[:1])]),axis=1),axis=0)
def lap(P,F,it,k=.5,mask=None):
    E=edges(F);d=np.bincount(E.ravel(),minlength=len(P)).astype(float);d[d==0]=1
    for _ in range(it):
        Q=np.zeros_like(P);np.add.at(Q,E[:,0],P[E[:,1]]);np.add.at(Q,E[:,1],P[E[:,0]]);D=(Q/d[:,None]-P)*k
        if mask is not None:D=D*mask[:,None]
        P=P+D
    return P
def loops(FZ):
    e={(a,b) for f in FZ for a,b in zip(f,f[1:]+f[:1])};nx={a:b for a,b in e if (b,a) not in e};out=[]
    while nx:
        a=next(iter(nx));L=[a]
        while L[-1] in nx:
            b=nx.pop(L[-1])
            if b==L[0]:break
            L.append(b)
        out.append(L)
    return out
def tri(F):
    o=[]
    for f in F:
        for i in range(1,len(f)-1):o.append((f[0],f[i],f[i+1]))
    return np.array(o)
_vals=np.random.default_rng(11).random(65536)
def vnoise(P,f):
    """value noise -1..1, 3D"""
    p=np.asarray(P)*f;i=np.floor(p).astype(np.int64);t=p-i;t=t*t*(3-2*t);o=0
    for dx in(0,1):
        for dy in(0,1):
            for dz in(0,1):
                h=((i[:,0]+dx)*73856093^(i[:,1]+dy)*19349663^(i[:,2]+dz)*83492791)&65535
                w=(t[:,0] if dx else 1-t[:,0])*(t[:,1] if dy else 1-t[:,1])*(t[:,2] if dz else 1-t[:,2]);o=o+w*_vals[h]
    return o*2-1
def fbm(P,f,n=3):return sum(vnoise(P+7.3*k,f*2**k)*.55**k for k in range(n))/sum(.55**k for k in range(n))
def strands(P,D,f,L,n=9):
    """hair-like streaks: noise smeared along direction D (line integral convolution). f = strands per unit, L = length"""
    return sum(vnoise(P+D*(L*(j/(n-1)-.5)),f) for j in range(n))/n*2.6

# ---------- parts
class Part:
    """one piece of a person: hi mesh with attributes for painting, low mesh with uv, weights, paint function"""
    def __init__(s,name,P,F,w,paint=None,A=None,uv=None,tris=None,dens=1.,mat=0,keep=None,col=None,fn=None,snap=True):
        s.name=name;s.P=np.asarray(P,float);s.F=[list(map(int,f)) for f in F];s.w=w;s.paint=paint;s.A=A or {};s.uv=uv;s.tris=tris;s.dens=dens;s.mat=mat;s.keep=keep;s.col=col;s.fn=fn;s.snap=snap
    def sub(s,F2):
        """keep only these faces (uv follows by face identity)"""
        k={tuple(f) for f in F2};ix=[i for i,f in enumerate(s.F) if tuple(f) in k];Fk=[s.F[i] for i in ix];ids,F_=sub(s.P,Fk);s.P=s.P[ids];s.F=F_;s.w=s.w[ids];s.A={a:b[ids] for a,b in s.A.items()}
        if s.uv is not None:s.uv=[s.uv[i] for i in ix]
        if s.keep is not None:s.keep=s.keep[ids]
def B(p):return(p[0],-p[2],p[1])
def one(n,*bs):
    w=np.zeros((n,len(NAMES)))
    for b,k in(bs if isinstance(bs[0],tuple) else ((bs[0],1),)):w[:,NI[b]]=k
    return w
def tomesh(name,P,F,uv=None,attrs=None):
    me=bpy.data.meshes.new(name);me.from_pydata([B(p) for p in P],[],[tuple(f) for f in F]);me.update()
    if uv is not None:
        l=me.uv_layers.new(name='UV');l.data.foreach_set('uv',np.concatenate([np.asarray(u) for u in uv]).astype('f4').ravel())
    o=bpy.data.objects.new(name,me);bpy.context.scene.collection.objects.link(o);return o
def ctx(o,f,**k):
    bpy.context.view_layer.objects.active=o
    with bpy.context.temp_override(object=o,active_object=o,selected_objects=[o],selected_editable_objects=[o],edit_object=None):return f(**k)
def applymod(o):
    for m in list(o.modifiers):ctx(o,bpy.ops.object.modifier_apply,modifier=m.name)
def frommesh(o):
    me=o.data;n=len(me.vertices);P=np.zeros(n*3);me.vertices.foreach_get('co',P);P=P.reshape(-1,3);P=np.c_[P[:,0],P[:,2],-P[:,1]];return P,[list(p.vertices) for p in me.polygons]
def charts(p,o):
    """cut a garment like a tailor: front, back, and an outer and inner half for each sleeve or leg; marks the seams on mesh o"""
    P,Fq=frommesh(o);ix=cKDTree(p.P).query(P)[1];X=p.A['X'][ix];arm=p.A['arm'][ix]>.45;pid=np.round(p.A['pid'][ix]).astype(int);N=normals(P,Fq);N=lap(N,Fq,5);ids=np.zeros(len(Fq),int)
    for i,f in enumerate(Fq):
        n=N[f].mean(0);x=X[f][:,0].mean();s=x>0
        if arm[f].mean()>.5:k=10+2*s+(n[0]*(1 if s else -1)+.25*n[2]>0)
        elif p.name=='pants' and X[f][:,1].mean()<-.7:k=20+2*s+(n[2]>0)
        else:k=30+(n[2]>0)
        ids[i]=k+(100 if (pid[f]==1).mean()>.5 else 0)
    e={}
    for i,f in enumerate(Fq):
        for a,b in zip(f,f[1:]+f[:1]):e.setdefault((min(a,b),max(a,b)),[]).append(i)
    nb=[[] for _ in Fq]
    for l in e.values():
        for i in l:nb[i]+=[j for j in l if j!=i]
    for _ in range(4):          # ragged borders and lone faces join what is round them
        q=ids.copy()
        for i,l in enumerate(nb):
            if len(l)>1:
                v,c=np.unique(ids[l],return_counts=True)
                if c.max()*2>len(l):q[i]=v[c.argmax()]
        ids=q
    seen=np.full(len(Fq),-1);comp=[]
    for i in range(len(Fq)):
        if seen[i]>=0:continue
        st=[i];seen[i]=len(comp);c=[]
        while st:
            a=st.pop();c.append(a)
            for b in nb[a]:
                if seen[b]<0 and ids[b]==ids[a]:seen[b]=seen[i];st.append(b)
        comp.append(c)
    for c in sorted(comp,key=len):
        if len(c)<14:
            l=[ids[b] for a in c for b in nb[a] if ids[b]!=ids[a]]
            if l:v,n_=np.unique(l,return_counts=True);ids[c]=v[n_.argmax()]
    for ed in o.data.edges:l=e.get((min(ed.vertices),max(ed.vertices)),[]);ed.use_seam=bool(len(l)!=2 or ids[l[0]]!=ids[l[1]])
    return ids
def evenhems(p):
    """The solver leaves a hem with ripples finer than cloth can have, and the simplifier made them into torn paper. The turned-in strips come off (lowpoly puts them back), the line of each hem
    is smoothed along itself, and the cloth beside it goes along. Returns the points the strips hung on"""
    if 'pid' not in p.A:return None
    pid=np.abs(np.asarray(p.A['pid'])-2)<.4;st=[f for f in p.F if pid[f].any()]
    Q=np.zeros((0,3))
    if st:on=np.unique([i for f in st for i in f if not pid[i]]);Q=p.P[on].copy();p.sub([f for f in p.F if not pid[f].any()])
    D=np.zeros_like(p.P);B_=np.zeros(len(p.P))
    for L in loops(p.F):
        L=np.array(L)
        if len(L)<13:continue
        q=p.P[L].copy();nxt=np.roll(L,-1);gap=np.linalg.norm(p.P[L]-p.P[nxt],axis=1);ds=np.median(gap);k=int(np.clip((.030/ds)**2,4,60))
        m_=int(np.clip(.06/ds,3,len(L)//6));e2=np.roll(q,-m_,0)-q;e3=q-np.roll(q,m_,0);far=(e2*e3).sum(1)/(np.linalg.norm(e2,axis=1)*np.linalg.norm(e3,axis=1)+1e-9);soft=smooth(.1,.5,far)          # the corners of an open front stay corners
        for _ in range(k):q=q+(np.roll(q,1,0)+np.roll(q,-1,0)-2*q)*.25*soft[:,None]
        D[L]=q-p.P[L];B_[L]=1
    E=edges(p.F);d=np.maximum(np.bincount(E.ravel(),minlength=len(p.P)),1)
    for _ in range(10):
        Z=np.zeros_like(D);np.add.at(Z,E[:,0],D[E[:,1]]);np.add.at(Z,E[:,1],D[E[:,0]]);D=np.where(B_[:,None]>0,D,Z/d[:,None]*.9)
    p.P=p.P+D;return Q
def turnhems(p,Q,t=.007):
    """the thickness of the cloth, along every edge of the simplified mesh that had it"""
    kd=cKDTree(Q);nb={}
    F_=p.lF.tolist();N=p.lN;P2=[];Fn=[];W2=[];N2=[];n0=len(p.lP)
    for f in F_:
        for i in f:nb.setdefault(i,set()).update(f)
    for L in loops(F_):
        if len(L)<5 or np.median(kd.query(p.lP[L])[0])>.02:continue
        if p.name=='pants' and p.lP[L][:,1].mean()>getattr(p,'waist',9):continue          # the waistband lies under a shirt; its dark lining came through as a bar
        if getattr(p,'o',{}).get('_inner') and np.linalg.norm(p.lP[L]-p.lP[L[1:]+L[:1]],axis=1).sum()<.45:continue          # a gap in a shirt, cut where the coat covers it, is no hem: it showed as a black bar
        S=set(L);k=len(L);n=n0+len(P2)
        for i in L:
            j=[x for x in nb[i] if x not in S];v=p.lP[j].mean(0)-p.lP[i] if j else np.array([0,.01,0]);v=v-N[i]*(v@N[i]);v/=np.linalg.norm(v)+1e-9;P2.append(p.lP[i]-N[i]*t+v*.002);W2.append(p.lw[i]);N2.append(unit(N[i]*.25-v))
        for j in range(k):q=(j+1)%k;Fn+=[[L[q],L[j],n+j],[L[q],n+j,n+q]]
    p.lN=N
    if not P2:return
    p.lP=np.r_[p.lP,P2];p.lw=np.r_[p.lw,W2];p.lN=np.r_[N,N2];p.lF=np.r_[p.lF,np.array(Fn)];p.luv=np.r_[p.luv,np.zeros((len(Fn),3,2))];p.flat=np.r_[p.flat,np.ones(len(Fn),bool)]
def lowpoly(p,unwrap=True):
    """decimate the hi mesh to p.tris; weights come along by nearest point. Sets p.lP,p.lF (tris),p.luv (n,3,2),p.lw"""
    Q=evenhems(p) if not p.name.startswith('shoe') else None
    if Q is None or not len(Q):return _lowpoly(p)
    want=p.tris
    if want:p.tris=int(want*.90)
    _lowpoly(p)
    if want:
        e=sum(len(L) for L in loops(p.lF.tolist()) if np.median(cKDTree(Q).query(p.lP[L])[0])<.02)
        if len(p.lF)+2*e>want or len(p.lF)+2*e<want*.93:p.tris=max(60,want-2*e);p.uv=None;_lowpoly(p)
        p.tris=want
    turnhems(p,Q,getattr(p,'hem',.007));return p
def finenormals(p):
    """the shading of the fine mesh on the simple one, a little softened: cheeks, jaws, fingers and sleeves are round although their triangles are not"""
    k={'head':3,'hand':2,'tops':5,'pant':4}.get(p.name[:4] if not p.name.startswith('top') else 'tops')
    if not k:return
    N=lap(normals(p.P,p.F),p.F,k,.5,None if p.keep is None else 1-np.clip((p.keep-.45)/.4,0,1)*.7);T=tri(p.F);t=BVHTree.FromPolygons([tuple(a) for a in p.P],[tuple(map(int,a)) for a in T]);Q=np.zeros_like(p.lP)
    for i,q in enumerate(p.lP):
        l,_,j,_=t.find_nearest(tuple(q));v=T[j];w=1/(np.linalg.norm(p.P[v]-np.array(l),axis=1)+1e-5);Q[i]=(N[v]*w[:,None]).sum(0)
    Q/=np.linalg.norm(Q,axis=1)[:,None]+1e-9;Q+=p.lN*.2;Q/=np.linalg.norm(Q,axis=1)[:,None]+1e-9;bad=(Q*p.lN).sum(1)<.25;Q[bad]=p.lN[bad];p.lN=Q
def _lowpoly(p):
    o=tomesh(p.name,p.P,p.F,p.uv);me=o.data;nt=sum(len(f)-2 for f in p.F)
    if p.tris and nt>p.tris:
        gw=[(j,o.vertex_groups.new(name='w%d'%j)) for j in range(len(NAMES)) if p.w[:,j].max()>1e-3]      # weights travel with the surface: a sleeve beside a coat must not borrow the coat's
        for j,g_ in gw:
            for i in np.nonzero(p.w[:,j]>1e-3)[0]:g_.add([int(i)],float(p.w[i,j]),'REPLACE')
        m=o.modifiers.new('d','DECIMATE');m.ratio=p.tris/nt;m.use_collapse_triangulate=True
        if p.keep is not None:
            vg=o.vertex_groups.new(name='k')
            for i,k in enumerate(p.keep):vg.add([i],float(k),'REPLACE')
            m.vertex_group='k';m.vertex_group_factor=1.;m.invert_vertex_group=True
        applymod(o)
    m=o.modifiers.new('t','TRIANGULATE');applymod(o);me=o.data
    if p.uv is None:
        for q in me.polygons:q.use_smooth=True
        bpy.context.view_layer.objects.active=o;bpy.ops.object.select_all(action='DESELECT');o.select_set(True)
        if not me.uv_layers:me.uv_layers.new(name='UV')
        cut=charts(p,o) if p.name.startswith(('top','pants')) and not getattr(p,'o',{}).get('smart') else None
        bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT')
        if cut is not None:bpy.ops.uv.unwrap(method='ANGLE_BASED',fill_holes=True,margin=0.001)
        else:bpy.ops.uv.smart_project(angle_limit=math.radians(getattr(p,'ang',75)),island_margin=0.,area_weight=.3,correct_aspect=False,scale_to_bounds=False)
        bpy.ops.object.mode_set(mode='OBJECT');me=o.data
    uv=np.zeros(len(me.loops)*2,'f4');me.uv_layers[0].data.foreach_get('uv',uv)
    p.lP,p.lF=frommesh(o);p.lF=np.array(p.lF);p.luv=uv.reshape(-1,3,2).astype(float)
    if len(p.lP)==len(p.P) and np.allclose(p.lP,p.P,atol=1e-6):p.lw=p.w
    else:
        nw=[int(g_.name[1:]) if g_.name[0]=='w' else -1 for g_ in o.vertex_groups];p.lw=np.zeros((len(p.lP),len(NAMES)))
        for v in me.vertices:
            for g_ in v.groups:
                if nw[g_.group]>=0:p.lw[v.index,nw[g_.group]]=g_.weight
        z=p.lw.sum(1)<.2
        if z.any():p.lw[z]=p.w[cKDTree(p.P).query(p.lP[z])[1]]
        p.lw/=p.lw.sum(1)[:,None]
    p.flat=np.zeros(len(p.lF),bool)
    if 'pid' in p.A:q=np.asarray(p.A['pid'])[cKDTree(p.P).query(p.lP)[1]];p.flat=(np.abs(q[p.lF]-2)<.01).sum(1)>=2      # turned-in edges: one plain colour, no texels
    p.lN=normals(p.lP,[list(f) for f in p.lF]);bpy.data.objects.remove(o);finenormals(p);return p

# ---------- uv islands packed by pixel mask into a W x H atlas
TW,TH=640,560;SS=2          # the atlas, and how many samples across a texel it is painted with: a zip, a stripe or a check has clean edges only so
def islands(F,uv):
    par=list(range(len(F)))
    def fd(a):
        while par[a]!=a:par[a]=par[par[a]];a=par[a]
        return a
    e={}
    for i,f in enumerate(F):
        for j in range(3):
            a,b=int(f[j]),int(f[(j+1)%3]);ua,ub=tuple(np.round(uv[i,j],6)),tuple(np.round(uv[i,(j+1)%3],6));k=((a,ua),(b,ub));r=((b,ub),(a,ua))
            if r in e:par[fd(i)]=fd(e[r])
            e[k]=i
    g={}
    for i in range(len(F)):g.setdefault(fd(i),[]).append(i)
    return [np.array(x) for x in g.values()]
def squashed(p,ix,a3,a2):
    """the part of an island whose triangles the unwrapping left without room in the picture: they showed as grey splinters on a shoulder"""
    A=p.lP[p.lF[ix]];u=p.luv[ix];t3=np.linalg.norm(np.cross(A[:,1]-A[:,0],A[:,2]-A[:,0]),axis=1)/2;e1=u[:,1]-u[:,0];e2=u[:,2]-u[:,0];t2=np.abs(e1[:,0]*e2[:,1]-e1[:,1]*e2[:,0])/2*a3/a2;return t3[t2<.03*t3].sum()/a3
def pack(parts):
    isl=[];nf=0
    for p in parts:
        if p.mat:continue
        use=np.nonzero(~p.flat)[0]
        if p.flat.any():nf+=1;p.patch=8*nf;p.luv[p.flat]=(p.patch+4.,4.)
        for ix in islands(p.lF[use],p.luv[use]):
            ix=use[ix]
            u=p.luv[ix];a3=np.linalg.norm(np.cross(p.lP[p.lF[ix,1]]-p.lP[p.lF[ix,0]],p.lP[p.lF[ix,2]]-p.lP[p.lF[ix,0]]),axis=1).sum()/2
            e1=u[:,1]-u[:,0];e2=u[:,2]-u[:,0];a2=np.abs(e1[:,0]*e2[:,1]-e1[:,1]*e2[:,0]).sum()/2
            if p.name.startswith(('top','pants','hijab','scarf')) and a3>=1.6e-4 and (a2<1e-12 or squashed(p,ix,a3,a2)>.05 or np.ptp(u.reshape(-1,2),0).max()*math.sqrt(a3/a2)>(.9 if a3<.02 else 1.5)):          # the unwrapping tore it: laid flat on its own plane instead
                A=p.lP[p.lF[ix]];n_=np.cross(A[:,1]-A[:,0],A[:,2]-A[:,0]).sum(0);n_=n_/(np.linalg.norm(n_)+1e-12);x_=np.cross(n_,[0,1.,0] if abs(n_[1])<.8 else [1.,0,0]);x_/=np.linalg.norm(x_);u=np.stack([A@x_,A@np.cross(n_,x_)],-1);e1=u[:,1]-u[:,0];e2=u[:,2]-u[:,0];a2=np.abs(e1[:,0]*e2[:,1]-e1[:,1]*e2[:,0]).sum()/2
            if a2<1e-12 or (a3<1.6e-4 and p.name.startswith(('top','pants','hair','sheet','hijab'))):p.luv[ix]=0;continue
            u=u*math.sqrt(a3/a2)*p.dens*(p.idens(ix) if getattr(p,'idens',None) else 1)          # metres x density
            r=cv2.minAreaRect(u.reshape(-1,2).astype('f4'));an=math.radians(r[2]);R=np.array([[math.cos(an),-math.sin(an)],[math.sin(an),math.cos(an)]]);u=u@R
            q=u.reshape(-1,2);lo=q.min(0);sz=q.max(0)-lo;u=u-lo
            if sz[1]>sz[0]:u=np.stack([u[...,1],sz[0]-u[...,0]],-1);sz=sz[::-1]
            isl.append([p,ix,u,sz])
    for t in isl:
        if max(t[3])>1.5:print('  loose island',t[0].name,len(t[1]),t[3])
    isl.sort(key=lambda t:-(t[3][0]*t[3][1]));area=sum(t[3][0]*t[3][1] for t in isl)
    gs=2;GW,GH=TW//gs,TH//gs
    def attempt(sc):
        occ=np.zeros((GH,GW),np.uint8);occ[:8//gs+1,:8//gs*(nf+1)+1]=1;out=[]
        for p,ix,u,sz in isl:
            best=None
            for ro in(0,1):
                v=u*sc if ro==0 else np.stack([u[...,1],sz[0]-u[...,0]],-1)*sc
                s2=v.reshape(-1,2).max(0);w,h=int(s2[0]/gs)+4,int(s2[1]/gs)+4
                if w>GW or h>GH:continue
                m=np.zeros((h,w),np.uint8)
                for t in v:cv2.fillConvexPoly(m,np.round((t+gs*1.5)/gs*16-8).astype(np.int32),1,shift=4)
                m=cv2.dilate(m,np.array([[0,1,0],[1,1,1],[0,1,0]],np.uint8))
                c=cv2.matchTemplate(occ.astype('f4'),m.astype('f4'),cv2.TM_CCORR) ;ok=np.argwhere(c<.5)
                if not len(ok):continue
                y,x=ok[np.argmin(ok[:,0]*GW*.0+ok[:,1]+ok[:,0]*.35)];k=(x+w)*1.+(y+h)*.35
                if best is None or k<best[0]:best=(k,x,y,v,m)
            if best is None:return None
            _,x,y,v,m=best;occ[y:y+m.shape[0],x:x+m.shape[1]]|=m;out.append((p,ix,v+np.array([x*gs+gs*1.5,y*gs+gs*1.5])))
        return out
    lo,hi=.35*math.sqrt(TW*TH/area),1.25*math.sqrt(TW*TH/area);best=None
    for _ in range(9):
        m=(lo+hi)/2;r=attempt(m)
        if r:best=r;lo=m;sc=m
        else:hi=m
    for p,ix,v in best:p.luv[ix]=v   # pixel coordinates, v down
    for p in parts:
        z=np.nonzero(~p.flat&(np.abs(p.luv).sum((1,2))==0))[0];g=np.nonzero(~p.flat&(np.abs(p.luv).sum((1,2))>0))[0]
        if len(z) and len(g):q=p.lP[p.lF].mean(1);p.luv[z]=p.luv[g[cKDTree(q[g]).query(q[z])[1]]].mean(1)[:,None]
    return sc
def raster(p):
    """texels covered by a low mesh (padded by one pixel): pixel ids, triangle index, barycentrics"""
    pid,ti,bc=[],[],[]
    W_,H_=TW*SS,TH*SS
    for i,t in enumerate(p.luv*SS):
        if p.flat[i]:continue
        x0,y0=np.floor(t.min(0)-1.2*SS).astype(int);x1,y1=np.ceil(t.max(0)+1.2*SS).astype(int)
        X,Y=np.meshgrid(np.arange(max(x0,0),min(x1,W_)),np.arange(max(y0,0),min(y1,H_)));X=X.ravel();Y=Y.ravel()
        a,b,c=t;d=(b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1])
        if abs(d)<1e-9 or not len(X):continue
        px,py=X+.5-a[0],Y+.5-a[1];v=(px*(c[1]-a[1])-(c[0]-a[0])*py)/d;w=((b[0]-a[0])*py-px*(b[1]-a[1]))/d;u=1-v-w
        E=[np.linalg.norm(c-b),np.linalg.norm(a-c),np.linalg.norm(b-a)];pad=1.3*SS*np.array(E)/abs(d)
        m=(u>-pad[0])&(v>-pad[1])&(w>-pad[2]);out=np.minimum(np.minimum(u,v),w)[m]
        q=np.clip(np.c_[u,v,w][m],0,1);q/=q.sum(1)[:,None];pid.append(np.c_[Y[m]*W_+X[m],out]);ti.append(np.full(m.sum(),i));bc.append(q)
    pid=np.concatenate(pid);ti=np.concatenate(ti);bc=np.concatenate(bc);o=np.lexsort((-pid[:,1],pid[:,0]));u,f=np.unique(pid[o,0],return_index=True);o=o[f];p._in=pid[o,1]>=-1e-6;return pid[o,0].astype(int),ti[o],bc[o]
def texels(p):
    """texel samples of a part: dict with P,N (low surface), hN (hi normal), px, and every attribute of p.A"""
    px,ti,bc=raster(p);f=p.lF[ti];S={'px':px,'P':(p.lP[f]*bc[:,:,None]).sum(1),'lN':(p.lN[f]*bc[:,:,None]).sum(1)}
    hF=tri(p.F);hN=normals(p.P,p.F)
    if p.uv is not None:         # base uv known: look the hi surface up in uv space
        uvh=np.concatenate([[(u[0],u[i],u[i+1]) for i in range(1,len(u)-1)] for u in p.uv]);k=1.
        t=BVHTree.FromPolygons([(a[0]*k,a[1]*k,0.) for a in uvh.reshape(-1,2)],[(3*i,3*i+1,3*i+2) for i in range(len(uvh))]);q=(p.buv[ti]*bc[:,:,None]).sum(1);Q=np.c_[q,np.zeros(len(q))];HP=np.c_[uvh.reshape(-1,2),np.zeros(len(uvh)*3)];HT=np.arange(len(uvh)*3).reshape(-1,3)
    else:t=BVHTree.FromPolygons([tuple(a) for a in p.P],[tuple(map(int,a)) for a in hF]);Q=S['P'];HP=p.P;HT=hF
    hit=[t.find_nearest(tuple(a)) for a in Q];hi=np.array([h[2] if h[2] is not None else 0 for h in hit]);loc=np.array([tuple(h[0]) if h[0] is not None else (0,0,0) for h in hit])
    a,b,c=HP[HT[hi,0]],HP[HT[hi,1]],HP[HT[hi,2]];v0,v1,v2=b-a,c-a,loc-a;d00=(v0*v0).sum(1);d01=(v0*v1).sum(1);d11=(v1*v1).sum(1);d20=(v2*v0).sum(1);d21=(v2*v1).sum(1);dn=d00*d11-d01*d01;dn[dn==0]=1e-20
    v=(d11*d20-d01*d21)/dn;w=(d00*d21-d01*d20)/dn;bb=np.clip(np.c_[1-v-w,v,w],0,1);bb/=bb.sum(1)[:,None];hf=hF[hi]
    att=lambda x:(x[hf]*(bb if x.ndim==1 else bb[:,:,None])).sum(1)
    S['N']=att(hN);S['N']/=np.linalg.norm(S['N'],axis=1)[:,None]+1e-9;S['hP']=att(p.P)
    for k,x in p.A.items():S[k]=att(x)
    return S
