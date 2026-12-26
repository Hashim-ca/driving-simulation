"""Pedestrians part 4: clothes. Each garment starts as the CC0 'tights' surface, is cut with smooth curves in canonical body space, loosened,
and then draped over the posed body with Blender's cloth solver, so folds come from gravity and the pose and not from noise.
Collars, cuffs, zips, seams, shoes, bags, phone and cup are made here too."""
from people import *
WZ={}                                                    # drape cache on disk, keyed by what matters
CACHE='/tmp/ppl/cache';os.makedirs(CACHE,exist_ok=True)
SHO={s:V0[SK['joints'][f'upperarm01.{s}____head']].mean(0) for s in 'LR'};ELB={s:V0[SK['joints'][f'lowerarm01.{s}____head']].mean(0) for s in 'LR'};WRI={s:V0[SK['joints'][f'wrist.{s}____head']].mean(0) for s in 'LR'}
def along(X):
    """0 shoulder, 1 elbow, 2 wrist, on the canonical body"""
    o=np.full(len(X),-1.)
    for s,sg in(('L',1),('R',-1)):
        a,b,c=SHO[s],ELB[s],WRI[s];m=X[:,0]*sg>0;t1=(X-a)@(b-a)/((b-a)@(b-a));t2=(X-b)@(c-b)/((c-b)@(c-b));o=np.where(m,np.where(t2>0,1+t2,np.minimum(t1,1)),o)
    return o
ARMI=[NI[f'{b}.{s}'] for b in('arm','forearm','hand') for s in 'LR']
class Mesh:
    """faces plus a dict of per-vertex arrays that all get interpolated together"""
    def __init__(s,F,A):s.F=[list(f) for f in F];s.A=A
    n=property(lambda s:len(next(iter(s.A.values()))))
    def compact(s):
        ids,s.F=sub(np.zeros((s.n,1)),s.F);s.A={k:v[ids] for k,v in s.A.items()};return s
    def add(s,pairs,wt=None):
        """append verts = mean of vertex pairs (or weighted)"""
        a=np.array(pairs);w=np.full(len(a),.5) if wt is None else np.array(wt)
        for k,v in s.A.items():
            q=w if v.ndim==1 else w[:,None];s.A[k]=np.concatenate([v,v[a[:,0]]*(1-q)+v[a[:,1]]*q])
    def subdivide(s):
        n=s.n;E={};L=[]
        def mid(a,b):
            k=(a,b) if a<b else (b,a)
            if k not in E:E[k]=n+len(L);L.append(k)
            return E[k]
        nf=[]
        for f in s.F:
            m=[mid(a,b) for a,b in zip(f,f[1:]+f[:1])]
            if len(f)==4:nf.append((f,m))
            else:nf.append((f,m))
        s.add(L);out=[]
        fc=[[m[0],m[2]] for f,m in nf if len(f)==4];c0=s.n
        if fc:s.add(fc)
        i=0
        for f,m in nf:
            if len(f)==4:
                c=c0+i;i+=1
                for j in range(4):out.append([f[j],m[j],c,m[j-1]])
            else:
                out+=[[f[0],m[0],m[2]],[m[0],f[1],m[1]],[m[2],m[1],f[2]],[m[0],m[1],m[2]]]
        s.F=out;return s
    def clip(s,v):
        """keep where v>=0, cutting faces exactly on the zero line"""
        v=np.where(np.abs(v)<1e-4,1e-4,v);E={};L=[];Wt=[];n=s.n;out=[]
        def cut(a,b):
            k=(a,b) if a<b else (b,a)
            if k not in E:E[k]=n+len(L);L.append(k);Wt.append(v[k[0]]/(v[k[0]]-v[k[1]]))
            return E[k]
        for f in s.F:
            g=v[f]>0
            if g.all():out.append(f);continue
            if not g.any():continue
            q=[]
            for a,b in zip(f,f[1:]+f[:1]):
                if v[a]>0:q.append(a)
                if (v[a]>0)!=(v[b]>0):q.append(cut(a,b))
            if len(q)<=4:out.append(q)
            else:out.append(q[:4]);out.append([q[0]]+q[3:])
        if L:s.add(L,Wt)
        s.F=[f for f in out if len(set(f))>2];return s.compact()
    def copy(s):return Mesh([list(f) for f in s.F],{k:v.copy() for k,v in s.A.items()})
def paths(m):
    """boundary paths, as vertex loops"""
    return [L for L in loops(m.F) if len(L)>6]
# ---------- drape
def drape(m,col,w):
    """m.A: P0 (A pose) and P (posed). col: list of (verts per step, faces). w: dict of cloth settings"""
    import hashlib,pickle
    kh=hashlib.md5(pickle.dumps((m.F,m.A['P0'].round(5).tobytes(),m.A['P'].round(5).tobytes(),[c.round(5).tobytes() for c in col[0]],sorted(w.items()),m.A['pin'].round(3).tobytes()))).hexdigest();fn=f'{CACHE}/{kh}.npy'
    if os.path.exists(fn):return np.load(fn)
    sc=bpy.context.scene;KF=[1,6,11,16];end=w.get('end',42)
    def keyed(name,steps,faces):
        o=tomesh(name,steps[0],faces);o.shape_key_add(name='b')
        for i,P in enumerate(steps[1:]):
            k=o.shape_key_add(name=f'k{i}');k.data.foreach_set('co',np.array([B(p) for p in P],'f4').ravel())
            for j,f in enumerate(KF):k.value=1. if j==i+1 else 0.;k.keyframe_insert('value',frame=f)
        an=o.data.shape_keys.animation_data
        try:cur=[c for a in an.action.layers for st in a.strips for cb in st.channelbags for c in cb.fcurves]
        except Exception:cur=list(an.action.fcurves)
        for c in cur:
            for p in c.keyframe_points:p.interpolation='LINEAR'
        return o
    co=keyed('col',col[0],col[1]);c=co.modifiers.new('c','COLLISION');co.collision.thickness_outer=.003;co.collision.thickness_inner=.02;co.collision.cloth_friction=w.get('fric',12.);co.collision.damping=.5
    o=keyed('cloth',m.A['K'],m.F);vg=o.vertex_groups.new(name='pin')
    for i,k in enumerate(m.A['pin']):
        if k>.01:vg.add([i],float(k),'REPLACE')
    cl=o.modifiers.new('cl','CLOTH');s=cl.settings;s.quality=w.get('q',5);s.mass=w.get('mass',.25);s.tension_stiffness=s.compression_stiffness=w.get('ten',14.);s.shear_stiffness=w.get('shear',3.);s.bending_stiffness=w.get('bend',.10)*.6;s.tension_damping=s.compression_damping=8;s.shear_damping=8;s.bending_damping=.3;s.air_damping=2.
    s.shrink_min=w.get('shrink',-.07)*.6;s.vertex_group_mass='pin';s.pin_stiffness=w.get('pin',1.)
    if w.get('press'):s.use_pressure=True;s.uniform_pressure_force=w['press']
    k=cl.collision_settings;k.distance_min=.003;k.collision_quality=2;k.use_self_collision=False;cl.point_cache.frame_start=1;cl.point_cache.frame_end=end
    for f in range(1,end+1):sc.frame_set(f)
    e=o.evaluated_get(bpy.context.evaluated_depsgraph_get());me=e.to_mesh();P=np.zeros(len(me.vertices)*3);me.vertices.foreach_get('co',P);P=P.reshape(-1,3);P=np.c_[P[:,0],P[:,2],-P[:,1]];e.to_mesh_clear();bpy.data.objects.remove(o);bpy.data.objects.remove(co);sc.frame_set(1)
    bad=np.linalg.norm(P-m.A['P'],axis=1)>.3
    if bad.any() or not np.isfinite(P).all():print('  drape: loose verts',bad.sum());P[bad|~np.isfinite(P).all(1)]=m.A['P'][bad|~np.isfinite(P).all(1)]
    np.save(fn,P);return P
def bvh(P,F):return BVHTree.FromPolygons([tuple(p) for p in P],[tuple(map(int,f)) for f in F])
def pushout(P,t,d):
    """keep P at least d outside surface t"""
    Q=P.copy()
    for i,p in enumerate(P):
        l,n,_,_=t.find_nearest(tuple(p))
        if l is None:continue
        h=(Vector(p)-l).dot(n)
        if h<d and (Vector(p)-l).length<.05:Q[i]=np.array(l+n*d) if h>-.05 else p
    return Q
def tuck(P,t,d=.004,reach=.035):
    """move an inner layer behind the outer surface t wherever it is covered by it"""
    Q=P.copy()
    for i,p in enumerate(P):
        l,n,_,_=t.find_nearest(tuple(p),reach)
        if l is None:continue
        v=Vector(p)-l;h=v.dot(n)
        if h>-d and abs(h)>.75*v.length-.0008:Q[i]=np.array(l-n*d)
    return Q
def hide(P,F,outer,reach=.07,rings=2):
    """drop faces of an inner layer that the outer surface covers"""
    N=normals(P,F);hid=np.zeros(len(P),bool)
    for i in range(len(P)):r=np.array([P[i,0],0,P[i,2]])+1e-6;r/=np.linalg.norm(r);hid[i]=outer.ray_cast(tuple(P[i]+N[i]*.0005),tuple(N[i]),reach)[0] is not None or (N[i]@r>.3 and outer.ray_cast(tuple(P[i]+r*.0005),tuple(r),reach)[0] is not None)
    vis=~hid;E=edges(F)
    for _ in range(rings):v2=vis.copy();v2[E[:,0]]|=vis[E[:,1]];v2[E[:,1]]|=vis[E[:,0]];vis=v2
    return [f for f in F if vis[f].any()]
def turnin(m,N,L,t=.006,back=.016,closed=True,pid=2.):
    """cloth thickness at an edge: a strip folded to the inside"""
    P=m.A['P'];n=m.n;nb={}
    s=set(L)
    for f in m.F:
        for i in f:
            if i in s:nb.setdefault(i,[]).extend(j for j in f if j not in s)
    Lk=[i for i in L];ins=np.array([(P[nb[i]].mean(0)-P[i]) if nb.get(i) else [0,.01,0] for i in Lk]);ins=ins-N[Lk]*(ins*N[Lk]).sum(1)[:,None];ins/=np.linalg.norm(ins,axis=1)[:,None]+1e-9
    a=np.array([[i,i] for i in Lk]);m.add(a);k=len(Lk);m.A['P'][n:n+k]=P[Lk]-N[Lk]*t+ins*.002
    if 'pid' in m.A:m.A['pid'][n:]=pid
    if 'inn' in m.A:m.A['inn'][n:n+k]=1.
    r=range(k if closed else k-1)
    for j in r:q=(j+1)%k;m.F.append([Lk[q],Lk[j],n+j,n+q])
def rings(m,L,prof,closed,pid=1.,sm=2):
    """grow a collar from path L. prof: list of functions(angle array 0 front..pi back, base points, outward)->points"""
    P=m.A['P'][L];c=np.array([0,0,P[:,2].mean()-.0]);d=P-c;d[:,1]=0;o=d/np.linalg.norm(d,axis=1)[:,None];ang=np.abs(np.arctan2(d[:,0],d[:,2]));k=len(L);prev=list(L);Q0=P
    for ri,fn in enumerate(prof):
        Q=fn(ang,P,o);n=m.n;m.add([[i,i] for i in L])
        for _ in range(sm):
            R=Q.copy()
            if closed:R=(np.roll(Q,1,0)+np.roll(Q,-1,0))/4+Q/2
            else:R[1:-1]=(Q[:-2]+Q[2:])/4+Q[1:-1]/2
            Q=R
        m.A['P'][n:]=Q;m.A['pid'][n:]=pid;m.A['rib'][n:]=np.arange(k)
        if 'rv' in m.A:m.A['rv'][n:]=ri+1
        for j in range(k if closed else k-1):q=(j+1)%k;m.F.append([prev[q],prev[j],n+j,n+q])
        prev=list(range(n,n+k))
    return prev
def neckpath(m):
    """the neck edge: for a closed garment a loop; for an open one the part of the outline above the lapel ends"""
    X=m.A['X'];Ls=paths(m);best=max(Ls,key=lambda L:X[L][:,1].max())
    if not (m.A.get('open',np.zeros(1)).max()>0):return best,True,None
    on=m.A['nk'][best]>.5;i0=[i for i in range(len(best)) if on[i] and not on[i-1]]
    if not i0:return best,True,None
    runs=[]
    for a in i0:                                          # longest run, small gaps allowed
        k=0;last=0
        while k<len(best) and k-last<4:
            if on[(a+k)%len(best)]:last=k
            k+=1
        runs.append((last,a))
    k,a=max(runs);return [best[(a+j)%len(best)] for j in range(k+1)],False,None
# ---------- garments
def hull(T,X,arm,y0):
    """below the waist a top hangs as a tube: move its slices out to their convex outline"""
    T=T.copy();b=(arm<.3);ang=np.linspace(-math.pi,math.pi,73);tb=[];ys=np.arange(-1.2,y0+.21,.2);zc=T[b&(X[:,1]>0)&(X[:,1]<2)][:,2].mean()
    for y in ys:
        q=T[b&(np.abs(X[:,1]-max(y,-.1))<.28)][:,[0,2]]-[0,zc];h=cv2.convexHull(q.astype('f4'))[:,0].astype(float);r=[]
        for t in ang:
            d=np.array([math.sin(t),math.cos(t)]);best=0
            for u,v in zip(h,np.roll(h,-1,0)):
                e=v-u;dt=d[0]*-e[1]+d[1]*e[0]
                if abs(dt)<1e-12:continue
                s=(u[0]*-e[1]+u[1]*e[0])/dt;k=(d[0]*u[1]-d[1]*u[0])/dt
                if s>0 and -1e-6<=(k if 1 else 0)<=1+1e-6:best=max(best,s)
            r.append(best)
        r=np.array(r);g=r>0;r=np.interp(ang,ang[g],r[g]);tb.append(r)
    tb=np.array(tb);ix=np.nonzero(b&(X[:,1]<y0))[0]
    for i in ix:
        y=np.clip((X[i,1]-ys[0])/.2,0,len(ys)-1.001);j=int(y);t=math.atan2(T[i,0],T[i,2]-zc);R=np.interp(t,ang,tb[j]*(1-y+j)+tb[j+1]*(y-j));k=smooth(y0,y0-1.1,X[i,1]);r=math.hypot(T[i,0],T[i,2]-zc)
        # points in the crotch slide out along their own direction
        T[i,0]+=(math.sin(t)*R-T[i,0])*k;T[i,2]+=(zc+math.cos(t)*R-T[i,2])*k
    return T
def base():
    fs=[F[i] for i in FACE['helper-tights']];return sub(V0,fs)
def garment(o,V,VP,col,pose,H0,steps):
    """o: options. returns Mesh with P draped, and attributes X (canonical), al, w ..."""
    ids,f2=base();X=V0[ids];al=along(X);arm=W[ids][:,ARMI].sum(1);T=V[ids];TN=normals(T,f2);kind=o['kind'];ease=np.full(len(ids),o.get('ease',.012))
    a01=np.clip(arm*2,0,1)*(al>-.1)
    if kind=='top':
        ease=ease*(.74 if not o.get('quilt') else .85)*(1-.52*a01)+o.get('waist',.010)*.7*gauss(X[:,1],1.9,1.2)*(1-a01)+.006*gauss(X[:,1],-.2,.9)*(1-a01)
        ease*=1-.55*np.exp(-((al-.02)/.22)**2)*(X[:,1]>4.6)            # flat shoulders
        ease+=o.get('sleeveease',.004)*a01*smooth(.2,1.2,al)
    else:
        leg=smooth(.2,-1.2,X[:,1]);ease=ease*.9*(.45+.55*leg)+o.get('flare',.007 if o.get('type')!='leggings' else 0)*smooth(-3.4,-7.4,X[:,1])+o.get('knee',.0)*gauss(X[:,1],-3.6,1.2)
    if kind=='top':T=hull(T,X,arm,o.get('hully',2.3));TN=normals(T,f2)
    m=Mesh(f2,{'X':X,'P0':T+TN*ease[:,None],'al':al,'arm':arm,'w':W[ids].copy(),'wf':WF[ids].copy(),'ease':ease})
    # soften anatomy under cloth (breasts, buttocks cleft, navel)
    hang=o.get('hang',3)
    if hang:q=lap(m.A['P0'],m.F,hang);m.A['P0']=q+normals(q,m.F)*.0015*hang
    m.subdivide();X=m.A['X'];al=m.A['al'];arm=m.A['arm'];side=np.sign(X[:,0])
    if kind=='top':
        sl=o.get('sleeve',2.)            # 2 wrist, 1 elbow, <0 sleeveless
        m.clip(m.A['X'][:,1]-(o.get('hem',-.3)+o.get('hemcurve',0)*np.cos(np.clip(m.A['X'][:,0]/1.6,-1,1)*math.pi)));
        if sl>0:m.clip(np.where((m.A['al']>-.5)&(m.A['arm']>.2),sl-m.A['al'],1))          # only on the arm: seen along it, the belly lies as far out as the wrist
        else:X=m.A['X'];m.clip(np.where(np.abs(X[:,0])>.6,1.52+.10*np.abs(X[:,1]-5.3)-.0*X[:,1]-np.abs(X[:,0])+.28*gauss(X[:,1],3.9,.55),1))
        X=m.A['X'];nk=o.get('neck',5.62);slope=o.get('nslope',.42);m.A['nk']=np.zeros(m.n);f=nk+(.95-X[:,2])*slope-X[:,1]
        if o.get('vneck'):f=np.minimum(f,np.where(X[:,2]>.3,X[:,1]*0+ (np.abs(X[:,0])*o.get('vw',3.2)+o['vneck'])-X[:,1],9))
        n0=m.n;m.A['nkv']=f;m.clip(f);m.A['nk']=(np.abs(m.A['nkv'])<2e-3).astype(float)
        if o.get('open') is not None:
            g=o['open'];X=m.A['X'];yy=X[:,1];gap=np.interp(yy,g[0],g[1]);fr=X[:,2]>np.interp(yy,[-.2,1.6],[-.45,.35]);m.clip(np.where(fr,np.abs(X[:,0])-gap,1));m.A['open']=np.ones(m.n)
    else:
        m.clip(o.get('top',1.35)-m.A['X'][:,1]);b=o.get('len',-7.55);m.clip(m.A['X'][:,1]-b+.12*(m.A['X'][:,2]-.2)*0)
    if o.get('sub2'):m.subdivide()
    # skirt of a coat: rings below the hem, following front edges and vent
    if o.get('coat'):
        X=m.A['X'];hy=o.get('hem',-.3);Ls=paths(m);L=max(Ls,key=lambda L:(np.abs(X[L][:,1]-hy)<.03).sum());on=[abs(X[i,1]-hy)<.03 for i in L];st=[i for i in range(len(L)) if on[i] and not on[i-1]];closed=not st
        if st:L=L[st[0]:]+L[:st[0]];k=0;
        while st and k<len(L) and abs(X[L[k],1]-hy)<.03:k+=1
        L=L if closed else L[:k];nr=max(2,int(round(o['coat']/.024)));P0=m.A['P0'][L];c=np.array([0,0,P0[:,2].mean()]);dr=P0-c;dr[:,1]=0;dr/=np.linalg.norm(dr,axis=1)[:,None];prev=list(L);base_=m.A['w'][L];xx=P0[:,0]
        for r in range(1,nr+1):
            d=o['coat']*r/nr;n=m.n;m.add([[i,i] for i in L]);m.A['P0'][n:]=P0+dr*(o.get('cflare',.14)*d*(1+.8*(dr[:,2:]<-.3)))-np.array([0,d,0]);m.A['X'][n:,1]=hy-d/.105;hipz=smooth(0,.26,d)*.85;wl=smooth(-.07,.07,xx)
            w=np.zeros((len(L),len(NAMES)));w[:,NI['hips']]=1-hipz;w[:,NI['thigh.L']]=hipz*wl;w[:,NI['thigh.R']]=hipz*(1-wl);k2=smooth(0,.10,d);m.A['w'][n:]=base_*(1-k2)+w*k2
            wf=np.zeros((len(L),len(MB)));wf[:,MI['root']]=1;m.A['wf'][n:]=wf
            for j in range(len(L) if closed else len(L)-1):q=(j+1)%len(L);m.F.append([prev[q],prev[j],n+j,n+q])
            prev=list(range(n,n+len(L)))
        z=(m.A['X'][:,1]<hy+1.6)&(m.A['X'][:,1]>hy-1.2);z&=m.A['arm']<.3;m.A['P0']=lap(m.A['P0'],m.F,8,mask=z*.8);wm=m.A['w'];m.A['w']=lap(wm,m.F,6,mask=((m.A['X'][:,1]<hy+.4)&(m.A['arm']<.3))*1.);m.A['w']/=m.A['w'].sum(1)[:,None]
    n=m.n;m.A['K']=None;K=[lbs(m.A['P0'],m.A['wf'],*pose(k),H0) for k in steps];K[0]=m.A['P0'];del m.A['K'];X=m.A['X'];m.A['P']=K[-1]
    pin=np.zeros(n)
    if kind=='top':pin=np.clip(smooth(4.7,5.5,X[:,1])*(np.abs(X[:,0])<1.3),0,1)*o.get('pinneck',.9)+.0;pin=np.maximum(pin,o.get('pinall',0.))
    else:pin=np.maximum(smooth(.55,1.1,X[:,1]),o.get('pinall',0.))
    if o.get('cuffpin') and kind=='top':pin=np.maximum(pin,smooth(o.get('sleeve',2.)-.16,o.get('sleeve',2.)-.05,m.A['al'])*o['cuffpin'])
    if o.get('hempin'):pin=np.maximum(pin,smooth(o['hem']+.35,o['hem']+.1,X[:,1])*o['hempin']*(m.A['arm']<.4))
    if kind=='bottom' and o.get('hemhold',.25):pin=np.maximum(pin,smooth(b+.5,b+.12,X[:,1])*o.get('hemhold',.25))
    m.A['pin']=np.clip(pin,0,1)
    sd=np.stack([vnoise(X+k*9.1,1.5) for k in range(3)],-1)*.0035*(1-m.A['pin'])[:,None]*o.get('seed',1.);K=[k+sd for k in K]
    if o.get('drape',1):
        mm=Mesh(m.F,dict(m.A,K=K));m.A['P']=drape(mm,col,o.get('cloth',{}))
    sm=o.get('post',1)
    if sm:m.A['P']=lap(m.A['P'],m.F,sm,.4)
    if kind=='top' and o.get('sleeve',2.)>0:
        z=np.exp(-((m.A['al']-.10)/.26)**2)*(m.A['X'][:,1]>4.2);m.A['P']=lap(m.A['P'],m.F,o.get('shsm',14),.5,mask=z)
    m.A['pid']=np.zeros(m.n);m.A['inn']=np.zeros(m.n);m.A['rib']=np.zeros(m.n);m.A['rv']=np.zeros(m.n);m.o=o
    m.A['pinned']=smooth(4.6,5.4,m.A['X'][:,1]) if kind=='top' else np.zeros(m.n)
    for k in('wf','P0','pin','nkv'):m.A.pop(k,None)
    if not o.get('quilt'):m.A['P']=m.A['P']+normals(m.A['P'],m.F)*(folds(m.A['X'],m.A['arm'],o,o.get('seed_',0.))*(1-.7*m.A['pinned']))[:,None]
    if o.get('quilt'):
        q=o['quilt'];X=m.A['X'];u=np.where((m.A['al']>.12)&(m.A['arm']>.5),m.A['al']*2.45/q*10*.105,(X[:,1]-.1)*.105/q*1.);b=np.abs(np.sin(np.pi*u))**.6;m.A['qb']=b;m.A['P']=m.A['P']+normals(m.A['P'],m.F)*((b-.55)*o.get('qh',.011))[:,None]
    return m
def finish(m):
    """edges, collars"""
    o=m.o
    if o['kind']=='top':
        L,closed,rest=neckpath(m);cs=o.get('collar','crew');up=np.array([0,1.,0]);fr=lambda a:(1+np.cos(a))/2      # 1 front, 0 back
        h=lambda f:f[:,None] if np.ndim(f) else f
        if cs=='crew':pr=[lambda a,P,O:P+up*.007-O*.005,lambda a,P,O:P+up*.013-O*.013,lambda a,P,O:P+up*.004-O*.017]
        elif cs=='none':pr=[]
        elif cs=='turtle':pr=[lambda a,P,O:P+up*.02-O*.012,lambda a,P,O:P+up*.050-O*.016,lambda a,P,O:P+up*.068-O*.012,lambda a,P,O:P+up*.066-O*.004,lambda a,P,O:P+up*.040+O*.001,lambda a,P,O:P+up*.022-O*.001]
        elif cs=='stand':t=o.get('ch',.045);pr=[lambda a,P,O:P+up*t*.45+O*.001,lambda a,P,O:P+up*t*.95+O*.003,lambda a,P,O:P+up*t*1.03-O*.004,lambda a,P,O:P+up*t*.4-O*.012,lambda a,P,O:P-up*.01-O*.010]
        elif cs in('shirt','lapel'):
            t=o.get('ch',.030);w_=o.get('cw',.045);pr=[lambda a,P,O:P+up*t*.6-O*.004,lambda a,P,O:P+up*h(t*(1.05-.15*fr(a)))-O*.004,lambda a,P,O:P+up*h(t*(1.0-.15*fr(a)))+O*.004,lambda a,P,O:P+up*h(t*.35)+O*h(.012+.004*fr(a)),lambda a,P,O:P+up*h(t-w_*(1+.45*fr(a)**6))+O*h(.017+.006*fr(a)),lambda a,P,O:P+up*h(t-w_*(1+.45*fr(a)**6)+.004)+O*h(.013+.006*fr(a))]
        elif cs=='hood':
            bk=lambda a:h(smooth(.5,2.2,a));dn=lambda a:h(fr(a)**5);pr=[lambda a,P,O:P+up*.020-O*.004+up*.016*bk(a)-up*.012*dn(a),lambda a,P,O:P+up*.034-O*.002+(up*.020+O*.014)*bk(a)-up*.024*dn(a),lambda a,P,O:P+up*.030+O*.008+(up*.016+O*.034)*bk(a)-up*.028*dn(a),lambda a,P,O:P+up*.010+O*.013+(-up*.006+O*.046)*bk(a)-up*.022*dn(a),lambda a,P,O:P-up*.010+O*.012+(-up*.046+O*.040)*bk(a)-up*.014*dn(a),lambda a,P,O:P-up*.018+O*.004+(-up*.080+O*.018)*bk(a)-up*.012*dn(a)]
        nf=len(m.F)
        if pr:rings(m,L,pr,closed)
        if cs in('hood','shirt','lapel'):m.F[nf:]=[f[::-1] for f in m.F[nf:]]          # these fold outwards: the reverse side is what shows
    N=normals(m.A['P'],m.F);done=set()
    X=m.A['X']
    for L in paths(m):
        if m.A['pid'][L].mean()>.5:continue
        L2=[i for i in L if m.A['pid'][i]<.5]
        if len(L2)<len(L):  # open front: walk the free edge from collar end to collar end
            k=[j for j in range(len(L)) if m.A['pid'][L[j]]<.5 and m.A['pid'][L[j-1]]>.5]
            if not k:continue
            q=L[k[0]:]+L[:k[0]];L2=[]
            for i in q:
                if m.A['pid'][i]>.5:break
                L2.append(i)
            turnin(m,N,L2,closed=False)
        else:turnin(m,N,L)
    m.A['P']=np.asarray(m.A['P']);return m
# ---------- folds. The solver finds how cloth hangs, but not the small creases that stay where it has been bent all day: inside the elbow, above the cuff, behind the knee, over the shoe, across
# the lap, above a tight hem. They are written down here, in canonical body space, as a height in metres: the fine mesh is pushed out by it and the picture is shaded by its slope
HIP={s:V0[SK['joints'][f'upperleg01.{s}____head']].mean(0) for s in 'LR'};KNE={s:V0[SK['joints'][f'lowerleg01.{s}____head']].mean(0) for s in 'LR'};ANK={s:V0[SK['joints'][f'foot.{s}____head']].mean(0) for s in 'LR'}
# how a cloth creases: height, how close the creases lie, how sharp they are, how much the long soft ones show
CREASE={'denim':(2.1,1.0,.75,.8),'cotton':(2.0,1.05,.6,1.1),'check':(2.0,1.05,.6,1.),'plaid':(1.8,1.05,.55,1.1),'nylon':(1.5,1.35,.85,.9),'wool':(1.4,.72,.25,1.2),'fleece':(1.3,.70,.15,1.2),'heather':(2.0,.88,.35,1.2),'knit':(1.2,.85,.2,1.1)}
def limb(X,ja,jb,jc):
    """along a limb from joint a over b to c (0, 1, 2) and round it: cos = its front, sin = its outer side"""
    t=np.full(len(X),-1.);co=np.zeros(len(X));si=np.zeros(len(X))
    for s,sg in(('L',1),('R',-1)):
        m=X[:,0]*sg>=0;a,b,c=ja[s],jb[s],jc[s]
        for p,q,k in((a,b,0),(b,c,1)):
            d=q-p;L=d@d;u=(X-p)@d/L;ax=d/math.sqrt(L);fr=unit(np.array([0,0,1.])-ax*ax[2]);ou=np.cross(ax,fr)*-sg;w=m&((u>0) if k else np.ones(len(X),bool));r=X-p-np.clip(u,-.3,1.3)[:,None]*d;f=r@fr;o=r@ou;n=np.hypot(f,o)+1e-6
            t=np.where(w,k+(u if k else np.minimum(u,1)),t);co=np.where(w,f/n,co);si=np.where(w,o/n,si)
    return t,co,si
def folds(X,arm,o,seed=0.,du=0.):
    """height of the creases at canonical points X. du: the same a little (dm) farther down the limb"""
    look=o.get('cloth_look','cotton');A,F,SH,BIG=CREASE.get(look,CREASE['cotton']);A*=o.get('folds',1.);sd=np.sign(X[:,0])*3.7+seed*1.37;h=np.zeros(len(X))
    def crease(u,co,si,f,g,k,q):
        """creases across a limb: u along it (dm), f how many to the dm, g how short they are round it, k how steeply they climb"""
        n=vnoise(np.c_[(u+k*si*.55+.25*k*co)*f+q,co*g+sd,si*g-q],1.);n2=vnoise(np.c_[(u-k*si*.45)*f*1.9-q,co*g*1.6-sd,si*g*1.6+q],1.);r=1-np.abs(n)/.42;return np.clip(n*1.5,-1,1)*(1-SH)+np.clip(r,-.55,1)*SH*.9+.30*np.clip(1-np.abs(n2)/.4,-.4,1)
    if o['kind']=='top':
        on=np.clip((arm-.25)/.4,0,1);t,co,si=limb(X,SHO,ELB,WRI);u=t*2.45+du;t=u/2.45;sl=o.get('sleeve',2.)
        if sl>0:
            inner=.35+.65*smooth(-.5,.6,co);z=.0050*np.exp(-((t-1.02)/.24)**2)*inner+.0036*smooth(sl-.62,sl-.22,t)*(1-.75*smooth(sl-.10,sl-.02,t))+.0022*np.exp(-((t-.42)/.3)**2)*(.4+.6*smooth(.4,-.6,si))
            h=h+on*A*z*crease(u,co,si,3.1*F,.9,.55,1.);h=h+on*A*BIG*.0030*smooth(.15,.5,t)*crease(u,co,si,1.25*F,.8,1.1,7.)
        y=X[:,1]-du;x=X[:,0];ax=np.abs(x);th=np.arctan2(x,X[:,2]-.25);c_,s_=np.cos(th),np.sin(th);off=1-on;hem=o.get('hem',-.3);tight=o.get('hempin',0)
        # the cloth sags over the hem or the belt; from the armpit to the breast it is drawn tight; an open front and a loose shirt hang in long soft pipes
        h=h+off*A*(.0046 if tight else .0028)*np.exp(-((y-hem-.75)/.75)**2)*crease(-y,c_,s_,2.0*F,1.5,.35,11.)
        h=h+off*A*.0028*np.exp(-((ax-1.0)/.42)**2-((y-3.7-.5*(ax-1.0))/.75)**2)*crease(-(y-1.1*ax),c_,s_,2.6*F,.7,0.,17.)
        n=vnoise(np.c_[th*2.6+.25*vnoise(np.c_[th,y*.5,y*0],1.)+seed,y*.16,np.full(len(y),2.2+seed)],1.);h=h+off*A*BIG*.0052*smooth(4.4,2.6,y)*np.clip(n*1.5,-1,1)*(.5 if tight else 1.)
    else:
        if o.get('type')=='leggings':
            t,co,si=limb(X,HIP,KNE,ANK);u=t*4+du;return .0010*np.exp(-((t-1.02)/.10)**2)*smooth(.3,-.5,co)*crease(u,co,si,3.4,.8,.2,3.)
        t,co,si=limb(X,HIP,KNE,ANK);l1=np.linalg.norm(KNE['L']-HIP['L']);u=t*l1+du;t=u/l1;y=X[:,1]-du;leg=smooth(.15,.45,t);ln=o.get('len',-7.55)
        # behind the knee and slanting to its sides; over the shoe; under the seat; across the lap from the fork outwards
        h=h+leg*A*.0056*np.exp(-((t-1.03)/.17)**2)*(.35+.65*smooth(.55,-.5,co))*crease(u,co,si,2.3*F,.8,.7,3.)
        h=h+leg*A*(.0068 if o.get('hemhold',.25) else .0056)*np.exp(-((y-ln-1.0)/.62)**2)*smooth(.05,.45,y-ln)*crease(u,co,si,2.1*F,.9,.45,5.)
        h=h+leg*A*.0030*crease(u,co,si,.85*F,.7,1.3,9.)*BIG
        fork=np.hypot(X[:,0],(y+.55)*1.0);an=np.arctan2(y+.55,np.abs(X[:,0])+.15);fr=X[:,2]>.15
        h=h+A*.0044*np.exp(-((fork-.95)/.55)**2)*np.where(fr,1.,.75)*np.clip(vnoise(np.c_[an*3.6*F+sd,fork*.35,fr*4.],1.)*1.7,-1,1)*smooth(-2.6,-1.2,y)
        th=np.arctan2(si,co);h=h+leg*A*BIG*.0036*smooth(.25,.7,t)*np.clip(vnoise(np.c_[co*1.9+sd,si*1.9,u*.13],1.)*1.6,-1,1)          # long pipes down the leg
    return h
# ---------- fabric paint. S: X canonical, al along arm, arm, pid, P posed
def fabric(S,o,c):
    X=S['X'];P=S['P'];al=S['al'];n=len(P);col=dull(o['c']);k=o.get('cloth_look','cotton');C=np.tile(col,(n,1));onarm=(S['arm']>.5)&(al>.1);x,y,z=X.T;ax=np.abs(x);front=S['N'][:,2]>-.1;seam=np.zeros(n);lum=np.ones(n)
    big=fbm(P,9,3);fine=vnoise(P,520);lum+=.03*big+.04*fine
    if not o.get('quilt'):          # the light of the sky on the creases: their upper side is light, below them it is dark, on their backs the cloth is worn
        q=o.get('seed_',0.);fh=folds(X,S['arm'],o,q);sl_=(folds(X,S['arm'],o,q,.055)-folds(X,S['arm'],o,q,-.055))/.011;lum*=(1+np.clip(.80*sl_,-.46,.26))*(1+np.clip(fh/.010,-1,1)*(.06 if k!='denim' else .10))
    u=np.where(onarm,al*2.45,y)                       # length coordinate in decimetres
    if k=='denim':tw=vnoise(np.c_[P[:,0]*1.,P[:,1]*.18,P[:,2]],900);lum+=.13*tw+.05*fine
    elif k=='knit':lum+=.06*np.sin(P[:,1]*2*math.pi/.0085)+.06*vnoise(P,300)
    elif k=='fleece':lum+=.08*vnoise(P,210)+.07*vnoise(P,480)
    elif k=='wool':lum+=.05*vnoise(P,330)+.05*big;C=C*(1-.08*(vnoise(P+5,430)>.5)[:,None])
    elif k=='heather':lum+=.13*vnoise(P*np.array([1,.35,1]),420)
    elif k=='nylon':lum+=.02*big
    elif k=='leather':lum+=.05*vnoise(P,240)+.06*big
    if k=='check':q=(np.sign(np.sin(P[:,1]*2*math.pi/.022))*np.sign(np.sin(np.arctan2(P[:,0]-np.sign(x)*.09,P[:,2])*.09*2*math.pi/.022)));C[q>0]=rgb(o['c2'])
    if k=='plaid':
        th=np.arctan2(P[:,0],P[:,2])*.16;v=np.where(onarm,al*.245*1.0,P[:,1]);uu=np.where(onarm,np.arctan2(P[:,0]-np.sign(x)*.22,P[:,2])*.05,th);p2=rgb(o['c2']);p3=rgb(o.get('c3','#e8e2d4'))
        s1=(np.mod(uu,.075)<.034).astype(float);s2=(np.mod(v,.075)<.034).astype(float);mx=(s1+s2)/2;C=C*(1-mx[:,None])+p2*mx[:,None];ln=((np.abs(np.mod(uu,.075)-.055)<.0028)|(np.abs(np.mod(v,.075)-.055)<.0028));C[ln]=C[ln]*.45+p3*.55
    if o.get('stripe'):m=np.mod(P[:,1]+0*al,.034)<.012;C[m&~onarm]=rgb(o['stripe']);m2=np.mod(al*.245,.034)<.012;C[m2&onarm]=rgb(o['stripe'])
    if o['kind']=='top':
        hem=o.get('hem',-.3)-(o.get('coat',0)/.105);sl=o.get('sleeve',2.)
        dh=(y-hem)*.105;dc=np.where(al>-.5,(sl-al)*.245,9) if sl>0 else np.full(n,9.);rb=o.get('ribs',0)
        if rb:
            z_=((dh<rb)&~onarm)|((dc<rb)&(al>.3)&(S['arm']>.4));t=np.where(onarm,np.arctan2(P[:,2]-np.median(P[onarm,2]) if onarm.any() else P[:,2],P[:,0]-np.sign(x)*.25)*.05,np.arctan2(P[:,0],P[:,2])*.16);lum=np.where(z_,.90*(1+.14*np.sin(t*2*math.pi/.0075)),lum);seam=np.maximum(seam,np.exp(-((np.minimum(np.where(onarm,9,dh),dc)-rb)/.0022)**2)*.45)
        else:seam=np.maximum(seam,np.exp(-((np.where(onarm,9,dh)-.022)/.0016)**2)*.35);seam=np.maximum(seam,np.exp(-((np.where(al>.3,dc,9)-.022)/.0016)**2)*.35)
        if sl>0:seam=np.maximum(seam,np.exp(-((al-.02-.06*np.sign(5.2-y)*(np.abs(y-5.2)/1.5)**2)/.010)**2)*(S['arm']>.15)*.40)                   # armhole
        seam=np.maximum(seam,np.exp(-((z-.25)/.022)**2)*(ax>1.0)*(y<3.6)*(~onarm)*.30)      # side seam
        if o.get('zip'):
            zc=rgb(o['zip']);up_=y>o.get('zipto',-9);m=front&(ax<.055)&(S['pid']<.5)&up_;C[m]=col*.55;m2=front&(ax<.020)&up_;C[m2]=zc*(.75+.5*(np.mod(P[m2,1],.006)<.003))[:,None]
        if o.get('placket'):
            seam=np.maximum(seam,np.exp(-((ax-.16)/.012)**2)*front*(S['pid']<.5)*.35);yb=np.mod(y-.35,.85)-.42;m=front&((x**2+yb**2)<.05**2)&(S['pid']<.5);C[m]=rgb(o['placket'])
        if o.get('apron'):
            m=(y<1.95+.05*np.cos(P[:,0]*9))&~onarm;ap=rgb(o['apron']);C[m]=ap*(1+.05*big[m]+.05*fine[m])[:,None];lum[m]=1;seam=np.where(m,0,seam);seam=np.maximum(seam,np.exp(-((y-1.95)/.03)**2)*(~onarm)*.6);m2=(np.abs(y-1.80)<.07)&~onarm;C[m2]=ap*1.5+.01
            seam=np.maximum(seam,np.exp(-(line2(ax,y,(.15,.2),(.75,.2))/.03)**2)*front*.5*(y<1))
        if o.get('dbl'):yb=np.mod(y-.2,.78)-.39;m=front&(((ax-.40)**2+yb**2)<.085**2)&(y<5.0)&(y>2.0)&(S['pid']<.5);C[m]=rgb(o['dbl']);seam=np.maximum(seam,np.exp(-((x-.62-.06*(y-3))/.02)**2)*front*(y>1.95)*.5)
        if o.get('jean'):   # trucker jacket: placket, yoke, two flap pockets, slanted seams to the waistband
            seam=np.maximum(seam,np.exp(-((y-4.25)/.02)**2)*(~onarm)*.7)
            for a_,b_ in(((.42,3.7),(.30,.9)),((1.0,3.7),(.72,.9))):seam=np.maximum(seam,np.exp(-(line2(ax,y,a_,b_)/.02)**2)*(~onarm)*(S['N'][:,2]>-2)*.6)
            q=np.maximum(np.abs(ax-.74)-.36,np.abs(y-4.05)-.17);seam=np.maximum(seam,np.exp(-(q/.02)**2)*front*.8);m=front&(((ax-.74)**2+(y-3.97)**2)<.07**2);C[m]=rgb('#b9a27a');seam=np.maximum(seam,np.exp(-((dh-.045)/.002)**2)*(~onarm)*.7);seam=np.maximum(seam,np.exp(-((np.where(al>.3,dc,9)-.045)/.002)**2)*.7)
            C=C*(1+.55*np.clip(gauss(y,4.8,.8)*.5+.5*np.exp(-((al-1.0)/.12)**2)*(S['arm']>.5),0,1)*(1+.4*vnoise(P*np.array([.5,3,.5]),28)))[:,None]
        if o.get('buttons'):yb=np.mod(y-.2,1.25)-.62;xb=x-o.get('bx',.32);m=front&((xb**2+yb**2)<.095**2)&(y<4.2)&(y>-.9)&(S['pid']<.5);C[m]=rgb(o['buttons'])*(1+.5*(yb[m]>.02))[:,None]
        if o.get('pockets')=='slant':
            d=line2(ax,y,(1.15,1.35),(.88,.25));seam=np.maximum(seam,np.exp(-(d/.022)**2)*front*.75)
        if o.get('pockets')=='kanga':
            d=np.minimum(line2(ax,y,(.62,1.6),(1.05,.75)),np.minimum(line2(ax,y,(0,1.6),(.62,1.6)),line2(ax,y,(1.05,.75),(1.05,.2))));seam=np.maximum(seam,np.exp(-(d/.02)**2)*front*.6)
        if o.get('pockets')=='patch':
            for(cx,cy,wx,wy) in((.78,3.55,.36,.42),(.86,.75,.46,.55)):
                q=np.maximum(np.abs(ax-cx)-wx,np.abs(y-cy)-wy);seam=np.maximum(seam,np.exp(-(q/.018)**2)*front*.65);seam=np.maximum(seam,np.exp(-((y-cy-wy+.16)/.016)**2)*(q<0)*front*.4)
        if o.get('pockets')=='flap':
            for(cx,cy,wx,wy) in((.92,.55,.42,.12),):q=np.maximum(np.abs(ax-cx)-wx,np.abs(y-cy)-wy);seam=np.maximum(seam,np.exp(-(q/.018)**2)*front*.7)
        if o.get('pockets')=='chest':          # overshirt: two pockets with flaps on the chest, a button on each
            q=np.maximum(np.abs(ax-.80)-.36,np.abs(y-3.55)-.44);seam=np.maximum(seam,np.exp(-(q/.018)**2)*front*.65);q=np.maximum(np.abs(ax-.80)-.39,np.abs(y-3.92)-.13);seam=np.maximum(seam,np.exp(-(q/.018)**2)*front*.75);m=front&(((ax-.80)**2+(y-3.85)**2)<.055**2);C[m]=rgb(o.get('buttons','#2a2622'))
        if o.get('fpocket'):          # one pocket of another cloth on a fleece
            q=np.maximum(np.abs(x-.80)-.34,np.abs(y-3.75)-.36);m=front&(q<0)&(S['pid']<.5);C[m]=rgb(o['fpocket'])*(1+.04*vnoise(P[m],420))[:,None];seam=np.maximum(seam,np.exp(-(q/.018)**2)*front*.6);seam=np.maximum(seam,np.exp(-((y-3.92)/.018)**2)*(q<0)*front*.8)
        if o.get('print'):C=printed(C,x,y,front&(S['pid']<.5)&~onarm&(S['inn']<.3),o['print'],col)
        if o.get('yoke'):seam=np.maximum(seam,np.exp(-((y-4.35)/.018)**2)*(~onarm)*.45)
        if o.get('quilt') and 'qb' in S:lum*=.70+.36*smooth(.05,.75,S['qb'])
        if o.get('block'):m=(y>o['block'][0])&~onarm|(onarm&(al<o['block'][2]));C[m]=rgb(o['block'][1])*(1 if 1 else 0)
        if o.get('hivis'):
            sv=rgb('#b9bdbd');ye=rgb('#a9c22f');b=np.zeros(n,bool);e=np.zeros(n,bool)
            for yc in(2.35,.75):b|=np.abs(y-yc)<.25;e|=np.abs(y-yc)<.40
            b|=(np.abs(ax-.82)<.24)&(y>2.35);e|=(np.abs(ax-.82)<.38)&(y>2.35);C[e]=ye;C[b]=sv*(.92+.10*vnoise(P[b],700))[:,None]
        if o.get('collar')=='hood' and not o.get('nostring'):
            m=front&(np.abs(ax-.30-.03*np.sin(y*3))<.030)&(y<5.3)&(y>3.95+.25*np.sign(x))&(S['pid']<.5);C[m]=col*.6+.13
        if o.get('logo'):q=np.maximum(np.abs(x-.62)-.13,np.abs(y-4.0)-.08);C[(q<0)&front&(S['pid']<.5)]=rgb(o['logo'])
        if o.get('inside'):
            m=S['inn']>.35;C[m]=rgb(o['inside'])
        if o.get('collarc'):m=S['pid']>.5;m&=S['pid']<1.5;C[m]=rgb(o['collarc'])
        m=(S['pid']>.5)&(S['pid']<1.5)
        if o.get('collar') in('crew','turtle') and m.any():t=np.arctan2(P[m,0],P[m,2]-np.median(P[m,2]))*.075;lum[m]=.93*(1+.13*np.sin(t*2*math.pi/.0075))
    else:
        dn=k=='denim';sd=np.sign(x)
        seam=np.maximum(seam,np.exp(-((z-.22)/.022)**2)*(ax>1.35)*.35)
        if o.get('type')!='leggings':
            seam=np.maximum(seam,np.exp(-(line2(ax,y,(1.05,1.0),(1.62,.35))/.022)**2)*front*.8);seam=np.maximum(seam,np.exp(-((y-1.0)/.018)**2)*.5)
            m=front&(y>-.05)&(y<1.);seam=np.maximum(seam,np.exp(-((x-.17*smooth(.0,.25,y))/.016)**2)*m*.6)
            for(cx,cy,wx,wy) in((.78,.05,.36,.44),):q=np.maximum(np.abs(ax-cx)-wx,np.abs(y-cy)-wy);seam=np.maximum(seam,np.exp(-(q/.020)**2)*(~front)*(S['N'][:,2]<-.3)*(.75 if dn else .3))
        if dn:
            fd=o.get('fade',.35)*(np.exp(-((ax-1.15)/.55)**2)*front*(.75*gauss(y,-1.6,1.5)+.8*gauss(y,-3.75,.7))+.4*gauss(y,-.2,.6)*(S['N'][:,2]<-.4));C=C*(1+fd*1.5*(1+.35*vnoise(P*np.array([.5,3,.5]),28)))[:,None]+fd[:,None]*.03;hc=(y-o.get('len',-7.55))*.105;C=C*(1+.35*np.exp(-(hc/.012)**2))[:,None]
        if o.get('crease'):lum+=.10*np.exp(-((ax-1.45-.10*(y+3)/4)/.05)**2)*front*(y<-.5)
        if o.get('dirt'):C=C*(1-.3*o['dirt']*smooth(-.1,.6,fbm(P,14,3))[:,None])+rgb('#8f8674')*(.25*o['dirt']*smooth(.1,.7,fbm(P+4,11,3)))[:,None]
        if o.get('stripe2'):m=np.abs(z-.25)<.07;C[m&(ax>1.2)]=rgb(o['stripe2'])
        if o.get('ribs'):m=(y-o.get('len',-7.55))*.105<o['ribs'];lum[m]*=.88
    st=rgb(o['stitch']) if o.get('stitch') else None
    C=C*np.clip(lum,.4,1.8)[:,None]*(1-.62*np.clip(seam,0,1))[:,None]
    if st is not None:
        q=np.clip(np.exp(-((seam-.33)/.10)**2),0,1)*(np.mod(P.sum(1),.006)<.0036)*.4*(y>-.4);C=C*(1-q[:,None])+st*q[:,None]
    C[S['inn']>.6]*=.45;return C
def printed(C,x,y,ok,q,col):
    """small pictures of our own on a chest: (kind, colour, middle x, middle y, size in decimetres)"""
    kd,cc,cx,cy,s=q;u=(x-cx)/s*-1;v=(y-cy)/s;d=np.full(len(x),9.)          # u to the reader's right
    if kd=='prompt':d=np.minimum(np.minimum(line2(u,v,(-.55,.42),(-.10,0)),line2(u,v,(-.55,-.42),(-.10,0))),line2(u,v,(.10,-.45),(.62,-.45)))-.10
    elif kd=='waves':d=np.min([np.where(np.abs(u)<.8,np.abs(v-a-.13*np.sin(u*5.2)),9) for a in(-.42,-.06,.30)],0)-.075
    elif kd=='sun':d=np.minimum(np.hypot(u,v)-.36,np.where((np.hypot(u,v)>.5)&(np.hypot(u,v)<.8),np.abs(np.mod(np.arctan2(v,u)/math.pi*5,1)-.5)-.2,9))
    elif kd=='blocks':d=np.where((np.abs(u)<.75)&(np.abs(v)<.75)&(np.mod(np.floor(u*2)+np.floor(v*2),2)<1),-1,9)
    elif kd=='lines':d=np.min([np.where((u>-.85)&(u<e),np.abs(v-a),9) for a,e in((.45,.8),(.15,.35),(-.15,.62),(-.45,-.1))],0)-.075
    m=ok&(d<0);C[m]=rgb(cc)*(.92+.08*np.sin(x[m]*60))[:,None];return C
def line2(x,y,a,b):
    e=np.array(b)-np.array(a);t=np.clip(((x-a[0])*e[0]+(y-a[1])*e[1])/(e@e),0,1);return np.hypot(x-a[0]-e[0]*t,y-a[1]-e[1]*t)
def clothpart(name,m,c,tris,dens=1.,fold=1.1):
    A={k:m.A[k] for k in('X','al','arm','pid','inn','rib','rv')}
    if 'qb' in m.A:A['qb']=m.A['qb']
    p=Part(name,m.A['P'],m.F,m.A['w'],lambda S:fabric(S,m.o,c),A,None,tris,dens);p.fold=fold;p.ao=1.;p.aof=.5;p.ang=88
    p.o=dict(m.o,c=m.o['apron'],inside=None) if m.o.get('apron') else m.o;return p
# ---------- shoes
def shoes(c,VP,J,sole):
    o=c['shoe'];out=[];t_=[0,.04,.13,.34,.55,.72,.86,.95,1.];lat=[0,.024,.036,.037,.044,.050,.044,.026,0];med=[0,.024,.033,.027,.034,.046,.043,.025,0];boot=o.get('kind')=='boot';hi=o.get('high',.075 if not boot else .135);pt=o.get('point',0)
    for s,sg in(('L',1),('R',-1)):
        fw=W[:NB,[NI[f'foot.{s}'],NI[f'toe.{s}']]].sum(1);P=VP[:NB][(fw>.6)&(VP[:NB,1]<J[f'foot.{s}'][1])];an=J[f'foot.{s}'];ax=J[f'toe.{s}']-an;ax[1]=0;ax=unit(ax);ax=unit(ax*.8+np.array([0,0,1.])*.2);rt=np.array([ax[2],0,-ax[0]])*1.  # points to +x
        q=(P-an)@ax;r=(P-an)@rt;Lh,Lt=q.min()-.007,q.max()+.009+pt*.012;L=Lt-Lh;wd=(r.max()-r.min()+.005)/.095;rc=(r.max()+r.min())/2
        nA=16;ts=np.r_[np.linspace(0,1,nA//2+1)**1.0,np.linspace(1,0,nA//2+1)[1:-1]];ts=.5-.5*np.cos(np.pi*ts);ts=ts*.55+.45*np.r_[np.linspace(0,1,nA//2+1),np.linspace(1,0,nA//2+1)[1:-1]];sd=np.r_[np.ones(nA//2+1),-np.ones(nA//2-1)]
        wdt=lambda t,side:np.where(side*sg>0,np.interp(t,t_,lat),np.interp(t,t_,med))*wd
        # smooth outline
        tt=np.linspace(0,1,60);ol=np.array([[Lh+L*t,rc+sd_*float(wdt(np.array(t),np.array(sd_)))] for t,sd_ in zip(ts,sd)])
        for _ in range(2):ol=(np.roll(ol,1,0)+np.roll(ol,-1,0))*.2+ol*.6
        ce=ol.mean(0);opc=np.array([Lh+L*(.245 if not boot else .235),rc*.7]);rx,ry=L*(.20 if not boot else .160),.036*wd*(1 if not boot else .98)
        a=np.arctan2((ol[:,1]-opc[1])/.045,(ol[:,0]-opc[0])/(L*.42));op=np.c_[opc[0]+np.cos(a)*rx*(1.18 if not boot else 1.)*np.where(np.cos(a)>0,1.1,.9),opc[1]+np.sin(a)*ry]
        lay=[(ol*1.0*.96+ce*.04,-sole),(ol*1.006-ce*.006,-sole+.005),(ol*1.006-ce*.006,-sole+.014),(ol*.995+ce*.005,-sole+.020),(ol*.975+ce*.025,-sole+.0235)]
        if o.get('heel'):lay[0]=(ol*.96+ce*.04,-sole)
        for g,k in((.03,.17),(.10,.36),(.24,.53),(.46,.72),(.75,.89),(1.,1.)):
            h0=-sole+.0235;top=hi+.012*np.cos(a)*(0 if boot else .7);lay.append((ol*(1-g)+op*g,h0+(top-h0)*k*(1-.0*g)))
        if boot:lay.append((op,np.full(nA,hi+.03)))
        lay.append((op*.90+opc*.10,lay[-1][1]+.001));lay.append((op*.8+opc*.2,np.asarray(lay[-1][1])-.03))
        PP=[];At=[]
        for i,(xz,y) in enumerate(lay):
            y=np.broadcast_to(y,(nA,)).astype(float).copy()
            if i<2:y=y+.012*smooth(.84,1.0,ts)*(1-i*.4)+.004*smooth(.08,0,ts)       # toe spring
            for j in range(nA):PP.append(an*np.array([1,0,1])+ax*xz[j,0]+rt*xz[j,1]+np.array([0,y[j],0]));At.append([(xz[j,0]-Lh)/L,(xz[j,1]-rc)/wd*sg,i])
        n=len(lay);FF=[[i*nA+j,i*nA+(j+1)%nA,(i+1)*nA+(j+1)%nA,(i+1)*nA+j] for i in range(n-1) for j in range(nA)];FF.append(list(range(nA))[::-1])
        PP=np.array(PP);At=np.array(At)
        q4=np.array(FF[:6*nA]);nn_=np.cross(PP[q4[:,1]]-PP[q4[:,0]],PP[q4[:,3]]-PP[q4[:,0]]);cc_=PP[:6*nA].mean(0)          # outwards, judged by all the lower rings together
        if ((PP[q4].mean(1)-cc_)*nn_).sum()<0:FF=[f[::-1] for f in FF]
        tw=smooth(.66,.76,At[:,0])*(At[:,2]<10);w=one(len(PP),f'foot.{s}')*(1-tw)[:,None]+one(len(PP),f'toe.{s}')*tw[:,None]
        def paint(S,sg=sg):
            t,r,i=S['at'].T;C=np.tile(dull(o['c'])*.86,(len(t),1))*(1+.07*fbm(S['P'],60,2))[:,None];so=i<3.55;up=~so
            if o.get('c2'):m=up&((t>.86)|((t<.16)&(i<9))|(i<4.6));C[m]=dull(o['c2'])*.9
            if o.get('swoop'):m=up&(np.abs(i-6.1-2.0*(t-.45))<.42)&(t>.18)&(t<.74);C[m]=rgb(o['swoop'])
            if boot and o.get('elastic'):m=up&(np.abs(t-.26)<.09)&(i>6);C[m]=C[m]*.45*(1+.25*np.sin(S['P'][m,0]*3000))[:,None]
            lz=o.get('laces')
            if lz:
                m=up&(np.abs(r)<.021)&(t>.44)&(t<.74)&(i<11.2);C[m]*=.72;q=np.mod(t,.052)<.021;C[m&q&(np.abs(r)<.019)]=dull(lz)*.9
            C[up]*=(1-.62*np.exp(-((i[up]-3.95)/.40)**2))[:,None]
            if not boot:C[up]*=(1-.3*np.exp(-((t[up]-.80)/.008)**2)*(np.abs(r[up])<.05))[:,None]
            C[up]*=(1-(.10+.20*smooth(-.1,.5,fbm(S['P'][up],45,2)))*smooth(7.5,3.6,i[up]))[:,None]*np.array([1.,.985,.95]);C[so]=dull(o.get('sole','#e6e3da'))*.80*(1-.30*smooth(-.1,.7,fbm(S['P'][so],55,2)))[:,None]*np.array([1.,.97,.91])
            m=so&(i<1.1);C[m]=rgb(o.get('tread','#4a4744'));m=so&(i>1.8)&(i<2.2)&bool(o.get('line'));C[m]=rgb(o.get('line','#000000'))
            C[i>n-1.9]=rgb('#1a1a1c');return C
        p=Part('shoe'+s,PP,FF,w,paint,{'at':At},None,None,1.15);p.ao=.6;p.nA=nA;out.append(p)
    return out
# ---------- soft boxes, straps and carried things
def blob(c0,sz,R,nu=10,nv=8,e=.35):
    """rounded box (superellipsoid); returns points, faces, unit coords"""
    P=[];U=[];sg=lambda v,p:np.sign(v)*abs(v)**p
    for i in range(nv+1):
        ph=-math.pi/2+math.pi*i/nv
        for j in range(nu):th=2*math.pi*(j+.5)/nu;u=np.array([sg(math.cos(ph),e)*sg(math.cos(th),e),sg(math.sin(ph),e),sg(math.cos(ph),e)*sg(math.sin(th),e)]);U.append(u);P.append(R@(u*np.array(sz)/2)+c0)
    F_=[[i*nu+j,(i+1)*nu+j,(i+1)*nu+(j+1)%nu,i*nu+(j+1)%nu] for i in range(nv) for j in range(nu)];return np.array(P),F_,np.array(U)
def ribbon(path,N,wd,th=.006,cl=False):
    """flat strap along a path lying on a surface with normals N"""
    path=np.asarray(path);k=len(path);T=np.gradient(path,axis=0) if not cl else np.roll(path,-1,0)-np.roll(path,1,0);T/=np.linalg.norm(T,axis=1)[:,None];Sd=np.cross(N,T);Sd/=np.linalg.norm(Sd,axis=1)[:,None];wd=np.broadcast_to(wd,(k,))[:,None]
    P=np.concatenate([path+Sd*wd/2-N*.002,path+Sd*wd/2+N*th*.8,path-Sd*wd/2+N*th*.8,path-Sd*wd/2-N*.002]);U=np.concatenate([np.c_[np.arange(k)/k,np.full(k,q)] for q in(1.,.8,-.8,-1.)]);F_=[]
    for i in range(k if cl else k-1):
        j=(i+1)%k
        for a in range(3):F_.append([a*k+i,a*k+j,(a+1)*k+j,(a+1)*k+i])
    f=F_[len(F_)//2//3*3+1];n=np.cross(P[f[1]]-P[f[0]],P[f[3]]-P[f[0]])
    if n@N[(len(F_)//2//3)%k]<0:F_=[g[::-1] for g in F_]
    return P,F_,U
def onsurf(tree,o,d,lift=.002):
    """outermost surface point on a ray from far outside at o+d towards o"""
    h=tree.ray_cast(tuple(o+d*.6),tuple(-d),1.2)
    return (np.array(h[0])+d*lift,np.array(h[1])*(1 if np.array(h[1])@d>0 else -1)) if h[0] is not None else (None,None)
def smoothpath(P,it=2,cl=False):
    P=np.array(P)
    for _ in range(it):
        Q=(np.roll(P,1,0)+np.roll(P,-1,0))/4+P/2
        if not cl:Q[0]=P[0];Q[-1]=P[-1]
        P=Q
    return P
def near(P,m):_,ix=cKDTree(m.A['P']).query(P,k=4);w=m.A['w'][ix].mean(1);return w/w.sum(1)[:,None]
def torso(c):
    """what straps and bags rest on: every top, without the sleeves"""
    P=[];Fc=[];n=0
    for m in c['_all']:
        if m.name=='pants' and len(c['_all'])>1 and 0:continue
        a=m.A['arm'];P.append(m.A['P']);Fc+=[[i+n for i in f] for f in m.F if a[f].max()<.45];n+=m.n
    return bvh(np.concatenate(P),Fc)
def backpack(c,m,J,H):
    o=c['pack'];s=c['h']/1.75;tree=torso(c);yT=J['arm.L'][1]+.045*s;ht=o.get('h',.44)*s;yc=yT-ht/2+.01;bz=[]
    for x in(-.08,0,.08):
        for y in np.linspace(yT-.05,yT-ht*.8,6):p,_=onsurf(tree,np.array([x,y,0]),np.array([0,0,-1.]));bz.append(p[2] if p is not None else 0)
    zb=np.min(bz)+.012;dp=o.get('d',.15)*s;R=rot((1,0,0),4);out=[]
    def pt(kind):
        def f(S):
            u=S['U'];C=np.tile(rgb(o['c']),(len(u),1))*(1+.07*vnoise(S['P'],420)+.05*fbm(S['P'],12,2))[:,None];d=np.zeros(len(u))
            if kind==0:
                bk=u[:,2]<.3;d=np.exp(-((u[:,2]+.10)/.035)**2)*(u[:,1]>-.7);C=C*(1-.8*d[:,None]);C[(np.abs(u[:,2]+.10)<.018)&(u[:,1]>-.7)]=rgb(o.get('zip','#8c8f94'))*.35+.004;C[(np.abs(u[:,2]-.55)<.05)]*=.7
                if o.get('base'):C[u[:,1]<-.62]=rgb(o['base'])
                m_=(np.abs(u[:,0])<.09)&(u[:,1]>.80);C[m_]*=.5
            else:
                d=np.exp(-((u[:,1]-.62)/.05)**2);C=C*(1-.75*d[:,None]);C[np.abs(u[:,1]-.62)<.03]=rgb(o.get('zip','#8c8f94'))*.35+.004
                q=np.maximum(np.abs(u[:,0])-.16,np.abs(u[:,1]-.05)-.13);C[(q<0)&(u[:,2]<-.4)]=rgb(o.get('tag',o['c']))
            return C
        return f
    P,FF,U=blob(np.array([0,yc,zb-dp/2]),(o.get('w',.29)*s,ht,dp),R,12,7,.42);P[:,0]*=1-.10*np.clip(U[:,1],0,1)*(U[:,2]<0);w=one(len(P),('chest',.8),('spine',.2));p=Part('pack',P,FF,w,pt(0),{'U':U},None,None,.8);out.append(p)
    print('swag',c['n'],[round(float(v),4) for v in(yc-ht*.17,zb-dp*.97-.0325,o.get('w',.29)*s*.80,ht*.50)],flush=True)          # where src/swag.js hangs the name: height, depth, width and height of the front pocket
    P,FF,U=blob(np.array([0,yc-ht*.17,zb-dp*.97]),(o.get('w',.29)*s*.80,ht*.50,.065),R,10,6,.4);keep=[f for f in FF if U[f][:,2].min()<.4];out.append(Part('pack2',P,keep,one(len(P),('chest',.8),('spine',.2)),pt(1),{'U':U},None,None,.8))
    for sg in(-1,1):
        pts=[];Ns=[];x0=.090*s;yS=J['arm.L'][1];cy=yS-.10*s;ta=np.linspace(0,1,17)
        for t in ta:
            if t<.62:    # over the shoulder in the sagittal plane
                a=math.radians(152-152*(t/.62)-18*(t/.62)**2);d=np.array([0,math.sin(a),math.cos(a)]);o_=np.array([sg*(x0+.010*s*min(t/.3,1)+.010*s*max(0,t-.4)),cy,-.005]);q,n=onsurf(tree,o_,d)
            else:        # down the chest side, round to the back
                k=(t-.62)/.38;a=math.radians(38+105*k**1.1);d=np.array([sg*math.sin(a),0,math.cos(a)]);q,n=onsurf(tree,np.array([0,cy-.07*s-.20*s*k,-.01]),d)
            if q is not None:pts.append(q);Ns.append(n)
        pts=np.array(pts);pts=smoothpath(pts,2);end=np.array([sg*o.get('w',.29)*s*.42,yc-ht*.40,zb-.02]);st=np.array([sg*x0,yT-.02*s,zb-.004]);pts=np.r_[[st],pts,[end]];Ns=np.r_[[[0,.6,-.8]],Ns,[[sg*.7,0,-.7]]]
        Ns=np.array(Ns);Ns=smoothpath(Ns,2);Ns/=np.linalg.norm(Ns,axis=1)[:,None];pts=pts+Ns*.004;wd=np.interp(np.linspace(0,1,len(pts)),[0,.1,.58,.66,1],[.052,.056,.052,.024,.022])*s
        P,FF,U=ribbon(pts,Ns,wd,.010);w=near(P,m)
        def ps(S):
            u=S['U'];C=np.tile(rgb(o['c'])*.8,(len(u),1))*(1+.09*vnoise(S['P'],500))[:,None];C[(np.abs(np.abs(u[:,1])-.72)<.07)]*=.6;m_=(np.abs(u[:,0]-.60)<.022);C[m_]=rgb('#141416');return C
        out.append(Part('strap',P,FF,w,ps,{'U':U},None,None,.8))
    return out
def beltline(m,cen,nrm,k=30,lift=.004,start=None):
    """closed strap path where a plane cuts the draped torso, pulled tight like a string"""
    tree=m.torso;n=unit(nrm);a=unit(np.cross(n,[0,0,1.]));b=np.cross(n,a);Q=[];Ns=[]
    for i in range(k):
        t=2*math.pi*i/k;d=a*math.cos(t)+b*math.sin(t);p,q=onsurf(tree,cen,d,lift);Q.append(p if p is not None else cen+d*.16);Ns.append(d)
    Q=np.array(Q);r=np.array([[(p-cen)@a,(p-cen)@b] for p in Q]);h=cv2.convexHull(r.astype('f4'))[:,0].astype(float)
    for i in range(k):
        t=2*math.pi*i/k;d=np.array([math.cos(t),math.sin(t)]);best=0
        for u,v in zip(h,np.roll(h,-1,0)):
            M=np.array([d,-(v-u)]).T
            if abs(np.linalg.det(M))<1e-12:continue
            x=np.linalg.solve(M,u)
            if x[0]>0 and -1e-6<=x[1]<=1+1e-6:best=max(best,x[0])
        if best>0:Q[i]=cen+a*d[0]*best+b*d[1]*best
    return Q,np.array(Ns)
def crossbody(c,m,J):
    o=c['bag'];s=c['h']/1.7;sg=o.get('side',-1);sh=J['arm.L'][1];cen=np.array([0,(sh+J['hips'][1])/2+.03,.0]);top=np.array([-sg*.085*s,sh+.07,0]);bot=np.array([sg*.19*s,J['hips'][1]+.06*s,.02]);al=unit(top-bot);Q,N=beltline(m,(top+bot)/2,unit(np.cross(al,[0,0,1.])));out=[]
    P,FF,U=ribbon(Q,N,o.get('sw',.030),.005,True);
    out.append(Part('strap',P,FF[::1],near(P,m),lambda S:np.tile(rgb(o['c'])*.8,(len(S['P']),1))*(1-.35*(np.abs(np.abs(S['U'][:,1])-.6)<.1))[:,None],{'U':U},None,None,.8))
    tree=m.torso;y=bot[1]-.055*s;d=unit(np.array([sg*.78,0,-.62]));p,_=onsurf(tree,np.array([0,y,0]),d);p=p if p is not None else np.array([sg*.19,y,.05]);R=np.array([np.cross([0,1.,0],d),[0,1.,0],d]).T;sz=o.get('size',(.25,.19,.085));P,FF,U=blob(p+d*sz[2]*.45,np.array(sz)*s,R,12,7,.38)
    def pb(S):
        u=S['U'];C=np.tile(rgb(o['c']),(len(u),1))*(1+.06*fbm(S['P'],40,2))[:,None];f=(u[:,2]>.2)&(u[:,1]>-.15);e=np.exp(-((u[:,1]+.15)/.05)**2)*(u[:,2]>.1);C=C*(1-.6*e[:,None]);C[(np.abs(u[:,0])<.09)&(np.abs(u[:,1]+.12)<.10)&(u[:,2]>.3)]=rgb('#b59a5a');return C
    w=one(len(P),('hips',.8),('spine',.2));out.append(Part('bag',P,FF,w,pb,{'U':U},None,None,.9));return out
def held(c,V,VP,R,H,J):
    """phone or cup in the hand, in the bind pose. The hold record tells the clips how the thing sits in the hand"""
    out=[];hold={};s_=c['h']/1.72
    for s,k in c.get('grip',{}).items():
        k={'ice':'cup'}.get(k,k)
        sg=1 if s=='L' else -1;h=lambda b,e='head':H[b+'.'+s]
        w_=H[f'wrist.{s}'];mc=(H[f'finger3-1.{s}']+H[f'finger4-1.{s}'])/2;f=unit(mc-w_);t=H[f'finger2-1.{s}']-H[f'finger5-1.{s}'];t=unit(t-f*(t@f));n=unit(np.cross(f,t))*sg      # f fingers, t thumb side, n out of the palm
        tip=np.mean([H[f'finger{i}-3.{s}'] for i in(3,4)],0)
        if k=='laptop':          # under the arm and not quite shut, so that what runs on it keeps running: the hinge lies in the fingers, the lid stands off towards the body
            hg=w_+f*.118*s_+n*.036+t*.010;cr=np.cross(f,t);cr=cr*np.sign(cr@n);P=[];FF=[];U=[];sc=0
            for q,(an_,th) in enumerate(((3.,.013),(-c.get('ajar',17.),.007))):          # the base along the forearm, then the lid
                a_=math.radians(an_);d_=unit(-f*math.cos(a_)-cr*math.sin(a_));nn_=unit(np.cross(d_,t));R_=np.array([d_,t,nn_]).T;P_,F_,U_=blob(hg+d_*.112+cr*(.0 if q==0 else .006),(.224,.312,th),R_,12,4,.18);FF+=[[i+len(P)*1 for i in g_] for g_ in F_];P=P+list(P_);U+=[(a[0],a[1],a[2]*np.sign(nn_@n)+(4 if q else 0)) for a in U_]
            P=np.array(P)
            def pl(S):          # x: from the hinge, y: across, z: which side (+ = towards the body)
                x_,y_,z_=S['U'].T;lid=z_>2;zz=np.where(lid,z_-4,z_);C=np.tile(rgb(c.get('lapc','#75787d')),(len(x_),1));q=lid&(zz<-.2)&(np.abs(y_)<.95)&(np.abs(x_)<.93);C[q]=rgb('#1a222c');ln=q&(np.mod(x_*9,1)<.42)&(y_>-.8)&(y_<-.8+1.4*(.35+.6*np.mod(np.floor(x_*9)*.37,1)));C[ln]=rgb('#8fd0b4');b=(~lid)&(zz>.2)&(np.abs(y_)<.86)&(x_<.35)&(x_>-.75);C[b]=rgb('#22252a');C[b&(np.mod(y_*13,1)<.2)|b&(np.mod(x_*7,1)<.2)]*=2.2
                for (sx,sy,sr,sc_) in c.get('stick',()):m_=lid&(zz>.2)&((x_-sx)**2*.52+(y_-sy)**2<sr**2);C[m_]=rgb(sc_);m_&=((x_-sx)**2*.52+(y_-sy)**2>(sr*.72)**2);C[m_]=C[m_]*.4+.35
                return C
            p=Part('laptop',P,FF,one(len(P),'prop'),pl,{'U':np.array(U,float)},None,None,.55);p.ao=.5;out.append(p);hold[s]={'kind':'side','lap':1};continue
        if k=='strap':
            hold[s]={'kind':'cup','u':t,'n':n,'c':mc+n*.018+f*.012*s_,'p':c['_strap'][0],'d':c['_strap'][1]};continue
        if k=='bar':
            hold[s]={'kind':'cup','u':t,'n':n,'c':mc+n*.020+f*.012*s_,'bar':c['_bar'][s]};continue
        if k=='phone':
            u=unit(f*.62+t*.78);sd=unit(np.cross(n,u));c0=mc+n*.026+f*.022*s_+t*.022*s_+u*.012;sz=(.0715,.147,.0085);R_=np.array([sd,u,np.cross(sd,u)]).T;P,FF,U=blob(c0,sz,R_,12,5,.22);nn=n
            sgn=np.sign((R_@np.array([0,0,1.]))@n)
            def pp(S,sgn=sgn):
                u_=S['U'];z=u_[:,2]*sgn;C=np.tile(rgb(c.get('case','#1c2430')),(len(z),1));fr=(z>.75);C[fr]=.006;q=fr&(np.abs(u_[:,0])<.90)&(np.abs(u_[:,1])<.95)
                y=u_[q,1];x=u_[q,0];C2=np.tile(rgb('#dfe6ee')*.9,(q.sum(),1));C2[y>.72]=rgb('#5a86c4');b=(np.mod(y*5.2,1)<.62)&(y<.66);C2[b&(np.mod(np.floor(y*5.2),2)<1)&(x>-.7)&(x<.35)]=rgb('#ffffff');C2[b&(np.mod(np.floor(y*5.2),2)>=1)&(x>-.25)&(x<.75)]=rgb('#4f8fe0');C[q]=C2;return C
            p=Part('phone',P,FF,one(len(P),'prop'),pp,{'U':U},None,None,1.5);p.ao=.5;out.append(p);hold[s]={'kind':'phone','u':u,'n':n,'c':c0}
        else:
            ax=t;c0=mc+n*.040+f*.026*s_+t*.012;r0,r1,hh=.030,.040,.118;rg=[(0,-.5),(r0*.98,-.5),(r0,-.49),(.0335,-.15),(.037,.22),(r1,.44),(r1+.003,.455),(r1+.003,.485),(r1-.002,.50),(r1-.004,.53),(.0,.53)];e1=n;e2=np.cross(ax,e1);P=[];U=[];nu=14
            for i,(r,y) in enumerate(rg):
                for j in range(nu):a=2*math.pi*j/nu;P.append(c0+ax*y*hh+(e1*math.cos(a)+e2*math.sin(a))*r);U.append([j/nu,y,i])
            P=np.array(P);FF=[[i*nu+j,i*nu+(j+1)%nu,(i+1)*nu+(j+1)%nu,(i+1)*nu+j] for i in range(len(rg)-1) for j in range(nu)];g_=FF[4*nu]
            if np.cross(P[g_[1]]-P[g_[0]],P[g_[3]]-P[g_[0]])@(P[g_[0]]-c0-ax*((P[g_[0]]-c0)@ax))<0:FF=[g[::-1] for g in FF]
            def pc(S):
                y=S['U'][:,1]
                if c.get('drink'):          # iced, in a clear cup: milk below, the drink above, ice, a flat lid and a straw
                    a_,b_=(rgb(v) for v in c['drink']);kz=smooth(-.35,.15,y+.16*fbm(S['P'],55,2))[:,None];C=a_*(1-kz)+b_*kz;ic=vnoise(S['P'],62)>.25;C[ic&(y>-.25)&(y<.40)]=C[ic&(y>-.25)&(y<.40)]*.62+.27;C[y>.36]=rgb('#cfd3d0')*.85;C[y>.44]=rgb('#e3e6e4');C[y>.56]=rgb('#2c3a34');return C
                C=np.tile(rgb('#efe9dd'),(len(y),1));m=(y>-.26)&(y<.20);C[m]=rgb('#8a6a48')*(1+.08*np.sin(S['P'][m]@ax*2600))[:,None];C[y>.45]=rgb('#26231f');return C
            if c.get('drink'):
                Q=[c0+ax*(y*hh)+(e1*(.010+.05*(y-.5))+(e1*math.cos(a)+e2*math.sin(a))*.0038) for y in(.5,1.0) for a in(0,2.1,4.2)];n0=len(P);P=np.r_[P,np.array(Q)];U+=[[0,.75,20]]*6;FF=FF+[[n0+i,n0+(i+1)%3,n0+3+(i+1)%3,n0+3+i] for i in range(3)]
            p=Part('cup',P,FF,one(len(P),'prop'),pc,{'U':np.array(U,float)},None,None,.9);p.ao=.6;out.append(p);hold[s]={'kind':'cup','u':ax,'n':n,'c':c0}
    return out,hold
def tote(c,m,J):
    """canvas bag on the shoulder: two long handles over the shoulder, the bag flat against the side behind the arm"""
    o=c['tote'];s=c['h']/1.7;sg=o.get('side',1);A=J[f'arm.{"L" if sg>0 else "R"}'];sh=A[1];out=[];tree=m.torso;top=np.array([sg*.128*s,sh+.02,-.005]);yt=J['hips'][1]+.15*s;sz=np.array([.35,.37,.062])*s;d=unit(np.array([sg*1.,0,-.12]));q,_=onsurf(tree,np.array([0,yt-.06,-.02]),d);xo=abs(q[0]) if q is not None else .17*s;R=np.array([np.cross([0,1.,0],d),[0,1.,0],d]).T;cb=np.array([sg*(xo+sz[2]*.42),yt-sz[1]/2,-.035*s]);w=lambda P:one(len(P),('hips',.55),('spine',.45))
    P,FF,U=blob(cb,sz,R,12,7,.30);k=np.clip(U[:,1],0,1)[:,None];P=P*(1-0*k);P[:,0]-=sg*k[:,0]*.5*(P[:,0]*sg-(xo+.008)).clip(0);P[:,2]=cb[2]+(P[:,2]-cb[2])*(1+.04*U[:,1])
    def pb(S):
        u=S['U'];C=np.tile(rgb(o['c']),(len(u),1))*(1+.05*fbm(S['P'],30,2)+.07*vnoise(S['P'],420))[:,None];e=np.exp(-((u[:,1]-.80)/.03)**2);C=C*(1-.45*e[:,None])
        if o.get('c2') and not o.get('print'):q=u[:,1]<-.35;C[q]=rgb(o['c2'])*(1+.05*vnoise(S['P'][q],420))[:,None]
        if o.get('print'):C=printed(C,u[:,0]*sg,u[:,1],(u[:,2]>.2),(o['print'],o['c2'],0.,-.12,.46),None)
        return C
    out.append(Part('bag',P,FF,w(P),pb,{'U':U},None,None,.8));grip=None
    for z0,k_ in((.055,0),(-.055,1)):
        top_=top+np.array([0,0,z0*.35]);hh=tree.ray_cast((top_[0],top_[1]+.3,top_[2]),(0,-1,0),.6);tp=np.array(hh[0]) if hh[0] is not None else top_;pts=[];Ns=[]
        for sd in(1,-1):          # down the front, then down the back
            col=[]
            for t in np.linspace(0,1,7):
                y=tp[1]+(yt-.02-tp[1])*t;z=tp[2]+(sd*(.10*s*math.sin(min(t*3.0,1)*math.pi/2))*(1-t*.35)+0) if 1 else 0;x_=tp[0]+sg*(xo+.03-abs(tp[0]))*t**1.3;p=np.array([x_,y,z]);a,n=onsurf(tree,np.array([sg*.03,y,z*.3]),unit(np.array([p[0]-sg*.03,0,z*.7+1e-4])));
                if t>0 and a is not None and np.hypot(a[0],a[2])>np.hypot(p[0],p[2]):p=np.array([a[0],y,a[2]])
                col.append(p)
            pts=col[::-1]+pts if sd>0 else pts+col[1:]
        pts=smoothpath(np.array(pts),2);c0=np.array([0,tp[1]-.14,0]);Ns=np.array([unit(np.array([p[0]-sg*.05,max(0,(p[1]-tp[1]+.08)*6),p[2]])) for p in pts]);P,FF,U=ribbon(pts+Ns*.004,Ns,.024,.004);out.append(Part('strap',P,FF,near(P,m)*.85+w(P)*.15,lambda S:np.tile(rgb(o.get('strapc',o['c']))*.85,(len(S['P']),1))*(1+.08*vnoise(S['P'],500))[:,None],{'U':U},None,None,.6))
        if k_==0:grip=pts[4];gd=unit(pts[5]-pts[3])
    c['_strap']=(grip,gd,sg);return out
def tube(a,b,r,nu=6,r2=None):
    a,b=np.array(a,float),np.array(b,float);d=unit(b-a);u=unit(np.cross(d,[0,1.,0]) if abs(d[1])<.9 else np.cross(d,[1.,0,0]));v=np.cross(d,u);P=[];U=[]
    for q,(p,rr) in enumerate(((a,r),(b,r2 or r))):
        for j in range(nu):t=2*math.pi*j/nu;P.append(p+(u*math.cos(t)+v*math.sin(t))*rr);U.append([j/nu,q,0])
    return np.array(P),[[j,(j+1)%nu,nu+(j+1)%nu,nu+j] for j in range(nu)]+[list(range(nu))[::-1],list(range(nu,2*nu))],np.array(U)
def stroller(c,J,s):
    """pushchair: aluminium frame, four wheels, seat with a sleeping bag, hood, basket. Rides on the spare bone"""
    o=c['stroller'];out=[];L=[];z0=.40;yh=1.02*s;h=lambda *a:np.array(a,float)
    bars=[((sx*.235,yh-.02,z0+.02),(sx*.25,.17,1.16),.011) for sx in(1,-1)]+[((sx*.25,.13,.72),(sx*.245,.62,.80),.010) for sx in(1,-1)]+[((-.25,.13,.72),(.25,.13,.72),.008),((-.25,.62,.80),(.25,.62,.80),.008)]
    def add(P,F_,U,k):
        n=sum(len(q[0]) for q in L);L.append((P,[[i+n for i in f] for f in F_],np.c_[U[:,:2],np.full(len(P),float(k))]))
    for a,b,r in bars:add(*tube(a,b,r),1)
    add(*tube((-.235,yh,z0),(.235,yh,z0),.016,8),2)
    for x,z,R in((.285,.72,.125),(-.285,.72,.125),(.235,1.17,.088),(-.235,1.17,.088)):
        n=14;P=[];U=[]
        for q,(dx,rr) in enumerate(((-.017,.35),(-.017,1.),(.017,1.),(.017,.35))):
            for j in range(n):t=2*math.pi*j/n;P.append([x+dx,R+math.sin(t)*R*rr,z+math.cos(t)*R*rr]);U.append([j/n,q,0])
        add(np.array(P),[[q*n+j,q*n+(j+1)%n,(q+1)*n+(j+1)%n,(q+1)*n+j] for q in range(3) for j in range(n)]+[[j for j in range(n)],[3*n+j for j in range(n)][::-1]],np.array(U),3)
    P=np.concatenate([q[0] for q in L]);Fc=[f for q in L for f in q[1]];U=np.concatenate([q[2] for q in L]);wt=lambda P:one(len(P),'eyes')
    def pf(S):
        k=S['U'][:,2];v=S['U'][:,1];C=np.tile(rgb('#8f949a'),(len(k),1));C[k>1.5]=rgb('#1d1d1f');w_=k>2.5;C[w_]=rgb('#1b1b1c');m=w_&((v<.75)|(v>2.25));C[m]=rgb('#6d7176');return C
    p=Part('stroller',P,Fc,wt(P),pf,{'U':U},None,None,.45);out.append(p)
    def soft(P,F_,U,col,nm,d=.6,f=None):
        def pt(S):
            u=S['U'];C=np.tile(rgb(col),(len(u),1))*(1+.05*fbm(S['P'],16,2)+.05*vnoise(S['P'],380))[:,None]
            if f:f(C,u)
            return C
        out.append(Part(nm,P,F_,wt(P),pt,{'U':U},None,None,d))
    R=rot((1,0,0),-62);P,F_,U=blob(h(0,.60,.90),(.36,.62,.10),R,12,6,.5);soft(P,F_,U,o['c'],'seat')
    P,F_,U=blob(h(0,.60,.985),(.32,.52,.20),R,12,7,.75);soft(P,F_,U,o['bag'],'cosy',.6,lambda C,u:C.__setitem__(np.abs(u[:,0])<.05,rgb('#d8d4c8')*.6))
    n=9;P=[];U=[]
    for i,a in enumerate(np.linspace(math.radians(188),math.radians(62),6)):      # hood: ribs round a hinge at the seat back
        for j in range(n):
            t=math.pi*j/(n-1);r=.27;P.append([math.cos(t)*.205,.80+math.sin(a)*r*math.sin(t)**.6*1.0+.02,.80+.0+math.cos(a)*r*math.sin(t)**.6*1.05]);U.append([j/(n-1),i/5,0])
    F_=[[i*n+j,i*n+j+1,(i+1)*n+j+1,(i+1)*n+j] for i in range(5) for j in range(n-1)];P=np.array(P);f=F_[len(F_)//2];
    if np.cross(P[f[1]]-P[f[0]],P[f[3]]-P[f[0]])@(P[f[0]]-h(0,.8,.8))<0:F_=[g[::-1] for g in F_]
    soft(P,F_,np.array(U),o['c'],'hood',.6,lambda C,u:C.__imul__((1-.35*np.exp(-((np.mod(u[:,1]*5+.5,1)-.5)/.05)**2))[:,None]))
    P,F_,U=blob(h(0,.27,.93),(.40,.14,.34),np.eye(3),10,5,.4);soft(P,F_,U,'#2a2c30','basket',.4)
    P,F_,U=blob(h(0,.775,.86),(.15,.17,.15),np.eye(3),10,7,1.);soft(P,F_,U,o.get('hat','#d9c7a8'),'babyhat',1.2,lambda C,u:(C.__setitem__((u[:,2]>.25)&(u[:,1]<.35)&(np.abs(u[:,0])<.75),rgb(o.get('skin',c['skin']))),C.__setitem__((u[:,2]>.5)&(np.abs(u[:,1]+.05)<.05)&(np.abs(np.abs(u[:,0])-.34)<.13),rgb(o.get('skin',c['skin']))*.3),C.__setitem__((u[:,2]>.4)&(np.abs(u[:,1]+.50)<.04)&(np.abs(u[:,0])<.14),rgb(o.get('skin',c['skin']))*np.array([.6,.35,.35]))))
    c['_bar']={'L':(h(.13,yh,z0),h(-1,0,0)),'R':(h(-.13,yh,z0),h(1,0,0))};return out
def scarf(c,m,J):
    o=c['scarf'];nk=J['neck'];out=[];k=22;P=[];U=[];nu=10
    for i in range(k):
        a=2*math.pi*i/k;fr=(1+math.cos(a))/2;ctr=nk+np.array([math.sin(a)*.082,.030-.055*fr+.012*math.sin(3*a+.7),.012+math.cos(a)*.085+.018*fr]);d=np.array([math.sin(a),0,math.cos(a)]);r=.034+.005*math.sin(5*a)
        for j in range(nu):b=2*math.pi*j/nu;P.append(ctr+d*math.cos(b)*r*.85+np.array([0,1.,0])*math.sin(b)*r*1.25);U.append([i/k,j/nu,0])
    FF=[[i*nu+j,((i+1)%k)*nu+j,((i+1)%k)*nu+(j+1)%nu,i*nu+(j+1)%nu] for i in range(k) for j in range(nu)]
    tree=bvh(m.A['P'],m.F)
    def pt(S):
        u=S['U'];C=np.tile(rgb(o['c']),(len(u),1));v=np.mod(u[:,1]*3 if 0 else u[:,1],1);C*=(1+.12*vnoise(S['P'],260)+.10*np.sin(u[:,1]*2*math.pi*7+2*np.sin(u[:,0]*25)))[:,None]
        if o.get('c2'):q=np.mod(u[:,0]*12+u[:,2]*0,1)<.3;C[q]=rgb(o['c2'])
        return C
    p=Part('scarf',np.array(P),FF,near(np.array(P),m)*.4+one(len(P),('chest',.6),('neck',.4))*.6,pt,{'U':np.array(U)},None,None,.8);p.F=ccw(p.P,p.F,nk+np.array([0,.0,.012]),True);out.append(p)
    pts=[];Ns=[]
    for i in range(9):y=nk[1]-.045-.030*i;q,n=onsurf(tree,np.array([.045+.004*i,y,0]),np.array([0,0,1.]),.016);pts.append(q);Ns.append(n)
    P,FF,U=ribbon(smoothpath(pts),np.array(Ns)*0+np.array([0,.1,1.]),.085,.014);out.append(Part('scarf2',P,FF,near(P,m),pt,{'U':np.c_[U[:,0]*.7,U[:,1]*.3,U[:,0]*0]},None,None,.8));return out
def pockets(c,m,J):
    """move=J(pocket='LR' or 'L' or 'R', kanga=1): where the wrists lie when the hands are in the pockets, measured on the finished clothes"""
    v=c.get('move',{});o={};k=c['h']/1.72;kg=v.get('kanga')
    for s in v.get('pocket',''):
        sg=1 if s=='L' else -1;y=J['hips'][1]+(.135 if kg else .055)*k;a=math.radians(34 if kg else 62);d=np.array([sg*math.sin(a),0,math.cos(a)]);p,_=onsurf(m.torso,np.array([0,y,0]),d)
        if p is None:continue
        o[s]=dict(b='spine' if kg else 'hips',p=p-d*(.022 if kg else .030)+np.array([0,.012,0]),u=unit((np.array([-sg*.9,-.42,.05]) if kg else np.array([-sg*.18,-1,.20]))-d*.22),n=-d)
    return o
def ccw(P,FF,c0,torus=False):
    """orient faces outwards: from a point, or from the ring centre line for a torus round the neck"""
    f=FF[len(FF)//2];n=np.cross(P[f[1]]-P[f[0]],P[f[2]]-P[f[0]]);q=P[f].mean(0)
    if torus:
        ks=len(FF);tot=0
        for f in FF:
            n=np.cross(P[f[1]]-P[f[0]],P[f[2]]-P[f[0]]);q=P[f].mean(0);d=q-c0;h=np.hypot(d[0],d[2]);tot+=np.sign(n@(np.array([d[0]/h,0,d[2]/h]))*(h-.085))
        return [f[::-1] for f in FF] if tot<0 else FF
    return [f[::-1] for f in FF] if n@(q-c0)<0 else FF
def dress(c,V,VP,J,R,H,H0,pose):
    steps=[0,.34,.67,1.];bf=[F[i] for i in FACE['body'] if V0[F[i]][:,1].max()<7.1];ids,cf=sub(V,bf);cx=V0[ids];off=np.full(len(ids),.001);bn=normals(V[ids],cf);sole=c['shoe'].get('soleh',.024);parts=[];ms=[]
    # hands stay out of the collider so sleeves are not caught
    al=along(cx);hand=W[ids][:,[NI['hand.L'],NI['hand.R']]].sum(1)>.6
    cf0=cf;cf=[f for f in cf if not hand[f].all()]
    cfh=cf0
    def collider(hands=False):P0=V[ids]+bn*(off+(hand*.012 if hands else 0))[:,None];return [lbs(P0,WF[ids],*pose(k),H0) for k in steps],(cfh if hands else cf)
    sd_=float(int(c['n'][1:]))*2.3;b=dict(c['bottom'],kind='bottom',seed_=sd_);mb=garment(b,V,VP,collider(),pose,H0,steps);mb.name='pants';off=off+np.where(cx[:,1]<b.get('top',1.35)+.1,b.get('ease',.012)*.55+.003,0);ms.append(mb)
    for i,o in enumerate(c['layers']):
        o=dict(o,kind='top',seed_=sd_+.7*i)
        if o.get('hem',-.3)<.25:o['coat']=o.get('coat',0)+(.25-o.get('hem',-.3))*.105;o['hem']=.25;o.setdefault('cflare',.04)     # below the hip a top is a tube of its own, not the seat of the tights
        m=garment(o,V,VP,collider(),pose,H0,steps);m.name=f'top{i}';ms.append(m);cov=(cx[:,1]>o.get('hem',-.3))&(cx[:,1]<5.6)&((al<o.get('sleeve',2.)) if o.get('sleeve',2.)>0 else (np.abs(cx[:,0])<1.5));off=off+np.where(cov,o.get('ease',.012)*.6+.004,0)
    outer=ms[-1];fin=[]
    for i in range(len(ms)-2,-1,-1):
        for q in ms[i+1:]:
            if not(ms[i].name=='pants' and q.o.get('hem',-.3)>1.3):ms[i].A['P']=tuck(ms[i].A['P'],bvh(q.A['P'],q.F),.0075)
    for i,m in enumerate(ms):
        raw=[(q.A['P'].copy(),q.F,q) for q in ms[i+1:] if not(m.name=='pants' and q.o.get('hem',-.3)>1.3)]
        finish(m)
        for P,Fo,q in raw:
            coat=q.o.get('coat',0)>.08;op=q.o.get('open') is not None or q.o.get('vneck');X=m.A['X'];t=bvh(P,Fo);al_=m.A['al'];sl_=q.o.get('sleeve',2.)
            k=set(map(tuple,hide(m.A['P'],m.F,t,.07,4 if op else 3)))
            # what an open or swinging garment may uncover stays: the front between the edges, the legs under a skirt, the last bit of sleeve
            m.F=[f for f in m.F if tuple(f) in k or (coat and m.name=='pants' and X[f][:,1].mean()<.3) or (op and m.name!='pants' and X[f][:,2].max()>.1 and np.abs(X[f][:,0]).min()<1.0 and m.A['arm'][f].max()<.3) or (m.name!='pants' and m.o.get('hem',-.3)<q.o.get('hem',-.3)+.12 and X[f][:,1].min()<m.o.get('hem',-.3)+.5 and m.A['arm'][f].max()<.3) or (m.name!='pants' and al_[f].max()>1.8 and m.A['arm'][f].min()>.5)]
        m.compact();fin.append(m)
    tb=c.get('budget',{})
    for m in fin:
        if not m.F:continue
        inner=m.name.startswith('top') and m is not fin[-1];bare=inner and fin[-1].o.get('sleeve',2.)<0;m.o['_inner']=inner and not bare;n=tb.get(m.name,{'pants':1080}.get(m.name,950 if bare else 760 if inner else 1850));parts.append(clothpart(m.name,m,c,n,1. if m.name!='pants' else .85,m.o.get('fold',1.1)))
    c['_outer']=fin[-1];c['_all']=fin
    parts+=shoes(c,VP,J,sole)
    fin[-1].torso=torso(c)
    if c.get('pack'):parts+=backpack(c,fin[-1],J,H)
    if c.get('bag'):parts+=crossbody(c,fin[-1],J)
    if c.get('stroller'):parts+=stroller(c,J,c['h']/1.75)
    if c.get('tote'):parts+=tote(c,fin[-1],J)
    if c.get('scarf'):parts+=scarf(c,fin[-1],J)
    if c.get('lanyard'):
        lm=fin[-2] if fin[-1].o.get('open') is not None else fin[-1];tr=bvh(lm.A['P'],lm.F);nk=J['neck'];pts=[];Ns=[]
        for sg in(-1,1):
            q=[];nn=[]
            for i in range(7):
                y=nk[1]-.03-.052*i;p,n=onsurf(tr,np.array([sg*(.055-.0085*i),y,0]),np.array([0,0,1.]),.007)
                if p is not None:q.append(p);nn.append(n)
            P,FF,U=ribbon(smoothpath(q),np.array(nn),.011,.002);parts.append(Part('lan',P,FF,near(P,fin[-1]),lambda S:np.tile(rgb(c['lanyard']),(len(S['P']),1)),{'U':U},None,None,.7));e=q[-1]
        P,FF,U=blob(e*np.array([0,1,1])+np.array([0,-.050,.011]),(.056,.088,.004),np.eye(3),8,4,.2)
        def pl(S):
            u=S['U'];C=np.tile(rgb('#eceef0'),(len(u),1));C[u[:,1]>.45]=rgb(c['lanyard']);C[(np.abs(u[:,0]+.35)<.38)&(np.abs(u[:,1]+.05)<.32)]=rgb('#8d7a6c');C[(u[:,1]<-.5)&(u[:,1]>-.62)&(np.abs(u[:,0])<.6)]=.42;return C
        parts.append(Part('badge',P,FF,one(len(P),'chest'),pl,{'U':U},None,None,1.2))
    c['_pocket']=pockets(c,fin[-1],J);hp,hold=held(c,V,VP,R,H,J);parts+=hp
    if c.get('barelegs'):
        import pface;lg=pface.legpart(c,VP,W,-7.75,c['bottom'].get('len',-7.5)+.7);parts.append(lg)
    return parts,hold,sole
