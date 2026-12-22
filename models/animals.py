# Animals for SoMa Drive, all original geometry. python3 animals.py [lab french doodle birds]
# Dogs: signed-distance anatomy -> marching cubes -> decimate -> skin -> procedural gait (sagittal IK).
# Birds and seals: lofted low-poly parts; uv.x = part number / 16, animated on the CPU by animals.js.
# Working frame here is glTF: x left, y up, z forward (metres). B() converts to Blender.
import bpy,sys,math,json,os,numpy as np
from mathutils import Matrix,Vector
from scipy.spatial import cKDTree
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'animals')
B=lambda p:Vector((p[0],-p[2],p[1]))
A=lambda *v:np.array(v,float)
def rgb(h):
    h=h.lstrip('#');return np.array([(lambda x:x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4)(int(h[i:i+2],16)/255) for i in(0,2,4)])
def noise(P,f,seed,n=6):
    r=np.random.default_rng(seed);o=0
    for _ in range(n):
        d=r.normal(size=3);d/=np.linalg.norm(d);o=o+np.sin(P@d*f*r.uniform(.6,1.7)+r.uniform(0,6.3))
    return o/n

# ---------------------------------------------------------------- distance functions
def cone(P,a,b,ra,rb,sx=1.):
    a,b=A(*a),A(*b);S=A(1/sx,1,1) if np.isscalar(sx) else 1/A(*sx);sx=sx if np.isscalar(sx) else min(sx);Q=P*S;a=a*S;b=b*S;ab=b-a;t=np.clip(((Q-a)@ab)/(ab@ab),0,1)
    return (np.sqrt((((Q-a)-t[:,None]*ab)**2).sum(1))-(ra+(rb-ra)*t))*min(1,(1+sx)/2)
def ell(P,c,r,pitch=0):
    Q=P-A(*c)
    if pitch:
        s,k=math.sin(math.radians(pitch)),math.cos(math.radians(pitch));Q=np.c_[Q[:,0],Q[:,1]*k-Q[:,2]*s,Q[:,1]*s+Q[:,2]*k]
    r=A(*r);k0=np.sqrt(((Q/r)**2).sum(1));k1=np.sqrt(((Q/r**2)**2).sum(1))+1e-9
    return k0*(k0-1)/k1
def smin(a,b,k):
    h=np.clip(.5+.5*(b-a)/k,0,1);return b+(a-b)*h-k*h*(1-h)

# ---------------------------------------------------------------- breeds
# J: joints (left side). P: (group, bone, kind, args..., k). Groups: T trunk, E ear, F fore leg, H hind leg.
def lab():
    J=dict(hips=(0,.475,-.17),chest=(0,.47,.03),neck=(0,.478,.195),head=(0,.655,.325),collar=(0,.575,.262),
     scap=(.045,.53,.12),hum=(.080,.385,.222),rad=(.086,.300,.118),mc=(.082,.108,.136),paw=(.083,.034,.156),
     fem=(.060,.445,-.225),tib=(.088,.300,-.140),mt=(.078,.155,-.322),hpaw=(.077,.034,-.298),
     ear=(.052,.722,.345),tail1=(0,.500,-.300),tail2=(0,.435,-.405),tail3=(0,.385,-.505))
    P=[('T','chest','e',(0,.418,.075),(.108,.150,.197),-6,.0),('T','chest','c',(0,.520,.115),(0,.505,-.03),.050,.055,.9,.05),('T','chest','c',(0,.40,.205),(0,.36,.15),.072,.07,.9,.05),
     ('T','hips','e',(0,.452,-.125),(.088,.104,.165),4,.05),('T','hips','e',(0,.450,-.240),(.088,.094,.105),0,.05),
     ('T','neck','c',(0,.465,.175),(0,.640,.305),.098,.066,.88,.045),('T','neck','c',(0,.42,.215),(0,.60,.335),.060,.047,.9,.04),
     ('T','head','e',(0,.692,.360),(.068,.060,.074),8,.03),('T','head','c',(.028,.668,.385),(.020,.655,.425),.041,.034,1,.02),
     ('T','head','c',(.013,.664,.425),(.0125,.657,.503),.039,.0315,1,.018),('T','head','c',(.017,.642,.435),(.015,.640,.497),.029,.0235,1,.010),
     ('T','head','c',(.005,.624,.42),(.005,.626,.486),.024,.017,1.1,.005),('T','head','c',(.026,.712,.402),(.034,.704,.408),.015,.013,1,.014),
     ('T','head','e',(0,.672,.529),(.019,.0155,.012),0,.004),
     ('T','tail1','c',(0,.500,-.300),(0,.435,-.405),.044,.038,1,.045),('T','tail2','c',(0,.435,-.405),(0,.385,-.505),.038,.029,1,.02),('T','tail3','c',(0,.385,-.505),(0,.374,-.585),.028,.011,1,.02),
     ('E','ear','c',(.054,.716,.342),(.083,.694,.358),.020,.024,.55,.022),('E','ear','c',(.084,.694,.358),(.083,.648,.376),.025,.013,.42,.012),
     ('F','scap','c',(.052,.505,.125),(.074,.395,.215),.052,.050,.72,.0),('F','hum','c',(.078,.385,.218),(.084,.305,.120),.052,.040,.8,.03),('F','rad','c',(.086,.300,.118),(.082,.112,.136),.039,.0245,.9,.025),
     ('F','mc','c',(.082,.108,.136),(.083,.036,.156),.0245,.022,1,.012),('F','paw','e',(.083,.023,.178),(.029,.023,.040),6,.012),
     ('F','paw','c',(.072,.018,.200),(.071,.014,.212),.0135,.012,1,.004),('F','paw','c',(.094,.018,.200),(.095,.014,.212),.0135,.012,1,.004),
     ('H','fem','c',(.058,.440,-.225),(.076,.320,-.155),.100,.056,.52,.0),('H','fem','c',(.055,.42,-.29),(.07,.33,-.24),.06,.045,.6,.03),('H','tib','c',(.082,.305,-.150),(.078,.175,-.300),.052,.022,.7,.03),
     ('H','tib','c',(.078,.24,-.255),(.078,.165,-.332),.024,.0155,.8,.02),('H','mt','c',(.078,.155,-.320),(.077,.036,-.298),.0205,.0185,1,.015),('H','hpaw','e',(.077,.022,-.278),(.027,.022,.038),6,.012),
     ('H','hpaw','c',(.067,.017,-.257),(.066,.013,-.246),.0125,.0115,1,.004),('H','hpaw','c',(.087,.017,-.257),(.088,.013,-.246),.0125,.0115,1,.004)]
    def col(P,J,ao,own):
        base=rgb('#d9b27c');C=np.tile(base,(len(P),1));u=np.clip((P[:,1]-.30)/.25,0,1)
        C=C*(1-.0)+0;C=C*(.0+u[:,None])*1+(rgb('#ecd9b4')*(1-u[:,None]))
        back=np.clip((P[:,1]-.49)/.08,0,1)*(P[:,2]<.25);C*=(1-.16*back)[:,None]
        ear=own=='ear';C[ear]=rgb('#b98a52');tl=np.isin(own,['tail1','tail2','tail3']);C[tl]*=.96
        return C
    return dict(name='lab',H=.58,J=J,P=P,col=col,eye=(.0355,.694,.4215),er=.0125,nose=(0,.672,.529),nr=.019,vox=.0052,tris=4200,collar='#b5342c',cr=(.0735,.080),walk=(.80,.62,.075),trot=(1.20,.45,.10),wag=26,iris='#3b2314',ftex=1)
def french():
    J=dict(hips=(0,.250,-.115),chest=(0,.235,.0),neck=(0,.245,.092),head=(0,.318,.150),collar=(0,.285,.120),
     scap=(.050,.272,.055),hum=(.076,.190,.112),rad=(.093,.140,.055),mc=(.086,.052,.066),paw=(.088,.020,.076),
     fem=(.048,.232,-.140),tib=(.070,.150,-.092),mt=(.060,.074,-.182),hpaw=(.060,.019,-.168),
     ear=(.040,.398,.168),tail1=(0,.252,-.178),tail2=(0,.240,-.192),tail3=(0,.230,-.202))
    P=[('T','chest','e',(0,.206,.030),(.092,.094,.112),-4,0),('T','chest','c',(0,.262,.06),(0,.255,-.05),.036,.036,1.2,.04),('T','chest','c',(0,.185,.098),(0,.16,.07),.056,.05,1.15,.035),
     ('T','hips','e',(0,.220,-.060),(.064,.066,.095),6,.04),('T','hips','e',(0,.222,-.130),(.062,.060,.062),0,.035),
     ('T','neck','c',(0,.235,.070),(0,.325,.150),.076,.066,1.0,.035),
     ('T','head','e',(0,.360,.180),(.068,.050,.060),0,.02),('T','head','c',(.036,.330,.190),(.030,.320,.215),.040,.034,1,.02),
     ('T','head','e',(.024,.322,.240),(.030,.026,.026),0,.010),('T','head','c',(.016,.299,.222),(.012,.298,.243),.022,.018,1.2,.005),('T','head','c',(0,.340,.232),(0,.344,.248),.017,.013,1.3,.008),
     ('T','head','c',(.030,.375,.222),(.041,.371,.217),.0125,.012,1,.010),('T','head','e',(0,.3465,.2605),(.0145,.0105,.0085),0,.003),
     ('T','tail1','c',(0,.250,-.176),(0,.236,-.196),.020,.012,1,.02),
     ('E','ear','c',(.040,.398,.172),(.051,.430,.170),.026,.0235,(1,1,.42),.012),('E','ear','c',(.051,.430,.170),(.056,.456,.167),.0235,.016,(1,1,.36),.006),
     ('F','scap','c',(.050,.262,.055),(.070,.200,.105),.044,.042,.8,0),('F','hum','c',(.074,.192,.108),(.090,.145,.060),.041,.033,.85,.025),('F','rad','c',(.093,.140,.057),(.086,.056,.066),.031,.0215,1,.02),
     ('F','mc','c',(.086,.052,.066),(.088,.022,.076),.021,.019,1,.012),('F','paw','e',(.089,.0165,.090),(.0235,.0165,.027),4,.01),('F','paw','c',(.080,.012,.106),(.079,.010,.112),.0095,.009,1,.003),('F','paw','c',(.097,.012,.106),(.099,.010,.112),.0095,.009,1,.003),
     ('H','fem','c',(.046,.226,-.138),(.062,.160,-.100),.064,.040,.62,0),('H','tib','c',(.066,.152,-.098),(.060,.082,-.172),.036,.018,.8,.022),('H','tib','c',(.062,.115,-.145),(.060,.080,-.184),.018,.013,.8,.014),
     ('H','mt','c',(.060,.074,-.181),(.060,.021,-.168),.0165,.0155,1,.012),('H','hpaw','e',(.061,.015,-.155),(.0205,.015,.025),4,.01),('H','hpaw','c',(.053,.011,-.142),(.052,.009,-.135),.009,.008,1,.003),('H','hpaw','c',(.069,.011,-.142),(.070,.009,-.135),.009,.008,1,.003)]
    def col(P,J,ao,own):
        base=rgb('#b98d5f');C=np.tile(base,(len(P),1));d=lambda c,r:np.exp(-(((P-A(*c))/r)**2).sum(1))
        w=np.clip(d((0,.15,.15),(.05,.075,.05))*1.7,0,1)[:,None];C=C*(1-w)+rgb('#eee4d2')*w
        toes=np.clip((.026-P[:,1])/.012,0,1)[:,None]*.6;C=C*(1-toes)+rgb('#e8dcc6')*toes
        m=np.clip((d((0,.318,.255),(.055,.038,.036)))*2.2-.25,0,1)[:,None];C=C*(1-m)+rgb('#231a16')*m
        for s in(-1,1):
            e=np.clip(d((s*.041,.352,.232),(.018,.016,.02))*1.2,0,.75)[:,None];C=C*(1-e)+rgb('#2b1f19')*e
        ear=(own=='ear')&(P[:,2]>.172)&(np.abs(np.abs(P[:,0])-.036-(P[:,1]-.39)*.30)<.0165);C[ear]=rgb('#a06f62');b=np.clip((P[:,1]-.245)/.03,0,1)*(P[:,2]<.1);C*=(1-.22*b)[:,None]
        return C
    return dict(name='french',H=.29,J=J,P=P,col=col,eye=(.0385,.3535,.2325),er=.0128,nose=(0,.3465,.2605),nr=.0145,vox=.0036,tris=3800,collar='#1f5f8f',cr=(.079,.082),walk=(.40,.62,.035),trot=(.56,.45,.045),wag=14,iris='#24140d',ftex=.6)
def doodle():
    J=dict(hips=(0,.300,-.115),chest=(0,.298,.015),neck=(0,.315,.118),head=(0,.436,.190),collar=(0,.385,.160),
     scap=(.030,.342,.068),hum=(.050,.245,.135),rad=(.054,.190,.068),mc=(.053,.070,.080),paw=(.053,.024,.092),
     fem=(.040,.282,-.145),tib=(.054,.192,-.088),mt=(.049,.100,-.206),hpaw=(.049,.023,-.190),
     ear=(.052,.496,.205),tail1=(0,.335,-.185),tail2=(0,.400,-.225),tail3=(0,.458,-.215))
    P=[('T','chest','e',(0,.278,.045),(.080,.098,.125),-5,0),('T','chest','c',(0,.330,.06),(0,.325,-.05),.045,.045,1,.04),('T','hips','e',(0,.290,-.080),(.070,.078,.110),4,.04),('T','hips','e',(0,.292,-.150),(.066,.068,.070),0,.04),
     ('T','neck','c',(0,.305,.105),(0,.430,.185),.068,.056,.95,.04),
     ('T','head','e',(0,.478,.205),(.064,.060,.062),0,.02),('T','head','e',(0,.515,.205),(.050,.036,.048),0,.02),('T','head','c',(.013,.448,.245),(.012,.444,.288),.031,.027,1,.02),('T','head','c',(.008,.424,.24),(.006,.418,.283),.023,.019,1.1,.010),('T','head','e',(0,.4625,.309),(.0125,.0105,.0085),0,.003),
     ('T','tail1','c',(0,.330,-.180),(0,.395,-.222),.020,.027,1,.03),('T','tail2','c',(0,.400,-.225),(0,.455,-.216),.032,.040,1,.02),('T','tail3','c',(0,.458,-.215),(0,.480,-.195),.042,.036,1,.02),
     ('E','ear','c',(.058,.496,.205),(.079,.452,.212),.022,.027,.7,.014),('E','ear','c',(.079,.452,.212),(.080,.400,.220),.028,.025,.6,.014),
     ('F','scap','c',(.036,.325,.070),(.048,.250,.128),.044,.043,.8,0),('F','hum','c',(.048,.245,.130),(.054,.195,.072),.042,.036,.9,.03),('F','rad','c',(.054,.190,.070),(.053,.075,.080),.034,.029,1,.02),
     ('F','mc','c',(.053,.070,.080),(.053,.026,.092),.0295,.029,1,.015),('F','paw','e',(.053,.020,.107),(.026,.020,.032),4,.012),
     ('H','fem','c',(.038,.275,-.145),(.050,.200,-.100),.058,.042,.72,0),('H','tib','c',(.051,.192,-.096),(.049,.110,-.196),.039,.028,.85,.025),('H','mt','c',(.049,.100,-.205),(.049,.025,-.190),.0275,.027,1,.018),('H','hpaw','e',(.049,.019,-.174),(.0245,.019,.031),4,.012)]
    def col(P,J,ao,own):
        base=rgb('#dcaa70');C=np.tile(base,(len(P),1));C[own=='ear']=rgb('#bd8045')
        f=np.clip((P[:,2]-.235)/.05,0,1)[:,None]*(P[:,1]>.38)[:,None]*.45;C=C*(1-f)+rgb('#eccda4')*f
        l=np.clip((.12-P[:,1])/.10,0,1)[:,None]*.35;return C*(1-l)+rgb('#ecd0a4')*l
    return dict(name='doodle',H=.37,J=J,P=P,col=col,eye=(.0265,.4765,.2585),er=.0082,nose=(0,.4625,.309),nr=.0125,vox=.0042,tris=4600,collar='#2f7d57',cr=(.064,.066),walk=(.50,.62,.045),trot=(.70,.45,.055),wag=24,iris='#20120b',curl=(.0075,.027),ftex=1)

SIDE=['scap','hum','rad','mc','paw','fem','tib','mt','hpaw','ear']
TREE=[('hips',None),('chest','hips'),('neck','chest'),('head','neck'),('collar','neck'),('tail1','hips'),('tail2','tail1'),('tail3','tail2')]
for s in 'LR':TREE+=[('ear.'+s,'head'),('scap.'+s,'chest'),('hum.'+s,'scap.'+s),('rad.'+s,'hum.'+s),('mc.'+s,'rad.'+s),('paw.'+s,'mc.'+s),('fem.'+s,'hips'),('tib.'+s,'fem.'+s),('mt.'+s,'tib.'+s),('hpaw.'+s,'mt.'+s)]
NAMES=[t[0] for t in TREE];PAR=dict(TREE)

def prim(P,p):return cone(P,*p[3:8]) if p[2]=='c' else ell(P,*p[3:6])
def field(P,b):
    """distance for points with x>=0 (left half)"""
    g={}
    for p in b['P']:
        d=prim(P,p);k=p[-1];G=p[0];g[G]=d if G not in g else (smin(g[G],d,k) if k else np.minimum(g[G],d))
    H=b['H'];f=smin(g['T'],g['E'],.004)
    a=smin(g['T'],g['F'],.032*H/.45);h=smin(g['T'],g['H'],.034*H/.45)
    return np.minimum(f,np.minimum(a,h))
def surface(b):
    from skimage.measure import marching_cubes
    v=b['vox'];pts=np.array([q for p in b['P'] for q in ([p[3],p[4]] if p[2]=='c' else [p[3]])]);m=.17*b['H']/.45+.03
    lo=pts.min(0)-m;hi=pts.max(0)+m;lo[1]=-.02;nx=int(hi[0]/v)+2;ys=np.arange(lo[1],hi[1],v);zs=np.arange(lo[2],hi[2],v);xs=np.arange(nx)*v
    f=np.empty((nx,len(ys),len(zs)),'f4');Y,Zz=np.meshgrid(ys,zs,indexing='ij')
    for i,x in enumerate(xs):f[i]=field(np.c_[np.full(Y.size,x),Y.ravel(),Zz.ravel()],b).reshape(Y.shape)
    F=np.concatenate([f[:0:-1],f],0);V,T,_,_=marching_cubes(F,0,spacing=(v,v,v));V+=A(-(nx-1)*v,lo[1],lo[2])
    return V,T
def vnorm(V,F):
    F=np.asarray(F);n=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]]);N=np.zeros_like(V)
    for i in range(3):np.add.at(N,F[:,i],n)
    return N/(np.linalg.norm(N,axis=1)[:,None]+1e-12)
def sym(P):Q=P.copy();Q[:,0]=np.abs(Q[:,0]);return Q
def owners(P,b,soft):
    """soft weights over bones from the nearest anatomy parts"""
    Q=sym(P);D=np.array([prim(Q,p) for p in b['P']]).T;W=np.zeros((len(P),len(NAMES)));left=P[:,0]>=0
    sf=np.array([soft*(2.4 if p[1]=='fem' else 1) for p in b['P']]);w=np.exp(-(np.maximum(D-D.min(1)[:,None],0))/sf)
    for j,p in enumerate(b['P']):
        if p[1] in SIDE:
            W[left,NAMES.index(p[1]+'.L')]+=w[left,j];W[~left,NAMES.index(p[1]+'.R')]+=w[~left,j]
        else:W[:,NAMES.index(p[1])]+=w[:,j]
    # trunk: smooth ramp between pelvis and chest
    h,c=NAMES.index('hips'),NAMES.index('chest');t=W[:,h]+W[:,c];J=b['J'];z0,z1=J['hips'][2],J['chest'][2]+.02;u=np.clip((P[:,2]-z0)/(z1-z0),0,1);u=u*u*(3-2*u);W[:,h]=t*(1-u);W[:,c]=t*u
    W/=W.sum(1)[:,None];own=np.array([b['P'][i][1] for i in D.argmin(1)]);return W,own
def smooth_w(W,F,it=3):
    n=len(W);E=np.concatenate([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]);E=np.unique(np.sort(E,1),axis=0)
    for _ in range(it):
        S=np.zeros_like(W);c=np.zeros(n)
        for a,b in((0,1),(1,0)):np.add.at(S,E[:,a],W[E[:,b]]);np.add.at(c,E[:,a],1)
        W=.5*W+.5*S/np.maximum(c,1)[:,None]
    ix=np.argsort(-W,1)[:,4:];np.put_along_axis(W,ix,0,1);W[W<.02]=0;return W/W.sum(1)[:,None]

def bmesh_obj(name,V,F,C,W=None,uv=None):
    me=bpy.data.meshes.new(name);me.from_pydata([tuple(B(p)) for p in V],[],[tuple(int(i) for i in f) for f in F]);me.update()
    ca=me.color_attributes.new('Color','FLOAT_COLOR','POINT');ca.data.foreach_set('color',np.c_[np.clip(C,0,1),np.ones(len(V))].astype('f4').ravel())
    if uv is not None:
        ul=me.uv_layers.new(name='UVMap')
        for p in me.polygons:
            for li,vi in zip(p.loop_indices,p.vertices):ul.data[li].uv=uv(vi,p)
    o=bpy.data.objects.new(name,me);bpy.context.scene.collection.objects.link(o)
    if W is not None:
        for j,nm in enumerate(NAMES):
            for i in np.nonzero(W[:,j])[0]:
                g=o.vertex_groups.get(nm) or o.vertex_groups.new(name=nm);g.add([int(i)],float(W[i,j]),'REPLACE')
    for p in me.polygons:p.use_smooth=True
    return o
def decimate(V,F,tris,imp=None):
    me=bpy.data.meshes.new('d');me.from_pydata(V.tolist(),[],np.asarray(F).tolist());o=bpy.data.objects.new('d',me);bpy.context.scene.collection.objects.link(o)
    m=o.modifiers.new('d','DECIMATE');m.ratio=tris/len(F);m.use_collapse_triangulate=True
    if imp is not None:
        g=o.vertex_groups.new(name='imp')
        for i,w in enumerate(imp):g.add([i],float(w),'REPLACE')
        m.vertex_group='imp';m.vertex_group_factor=1.;m.invert_vertex_group=True
    dg=bpy.context.evaluated_depsgraph_get();e=o.evaluated_get(dg).to_mesh();V2=np.array([v.co[:] for v in e.vertices]);F2=np.array([[*p.vertices] for p in e.polygons if len(p.vertices)==3]);bpy.data.objects.remove(o);return V2,F2

def lathe(path,n):
    """tube through (centre, rx, ry) rings, last/first closed"""
    P=[];F=[]
    for c,rx,ry in path:
        for i in range(n):a=2*math.pi*i/n;P.append(A(*c)+A(math.cos(a)*rx,math.sin(a)*ry,0))
    for r in range(len(path)-1):
        for i in range(n):a,b=r*n+i,r*n+(i+1)%n;F+=[[a,b,b+n],[a,b+n,a+n]]
    return np.array(P),np.array(F)
def sphere(c,r,seg=10,rings=7):
    P=[A(*c)+A(0,r,0)];F=[]
    for j in range(1,rings):
        for i in range(seg):t=math.pi*j/rings;a=2*math.pi*i/seg;P.append(A(*c)+r*A(math.sin(t)*math.cos(a),math.cos(t),math.sin(t)*math.sin(a)))
    P.append(A(*c)-A(0,r,0));k=len(P)-1
    for i in range(seg):F.append([0,1+(i+1)%seg,1+i]);F.append([k,k-seg+i,k-seg+(i+1)%seg])
    for j in range(rings-2):
        for i in range(seg):a=1+j*seg+i;b=1+j*seg+(i+1)%seg;F+=[[a,b,b+seg],[a,b+seg,a+seg]]
    return np.array(P),np.array(F)

def build_dog(b):
    bpy.ops.wm.read_factory_settings(use_empty=True);J=b['J'];H=b['H'];V,F=surface(b);N=vnorm(V,F)
    ez=np.arange(b['eye'][2]+.05,b['eye'][2]-.08,-.0005);el=np.c_[np.full(len(ez),b['eye'][0]),np.full(len(ez),b['eye'][1]),ez];iz=int(np.argmax(field(el,b)<=0));hp=el[iz];hn=np.array([(field((hp+d)[None],b)-field((hp-d)[None],b))[0] for d in np.eye(3)*.002]);hn/=np.linalg.norm(hn)
    b['eye']=tuple(hp-hn*b['er']*(.30 if 'curl' not in b else .12))
    if 'curl' in b: # curls: raised rounded bumps, none on the nose, eyes or paw soles
        amp,cell=b['curl'];rng=np.random.default_rng(4);S=V[rng.permutation(len(V))[:int(len(V))]];keep=[];t=cKDTree(S);dead=np.zeros(len(S),bool)
        for i in range(len(S)):
            if not dead[i]:keep.append(i);dead[t.query_ball_point(S[i],cell*.8)]=True
        d,_=cKDTree(S[keep]).query(V);k=np.exp(-(d/(cell*.46))**2);e=A(*b['eye']);Q=sym(V);m=np.clip((np.linalg.norm(Q-e,axis=1)-.014)/.014,0,1)*np.clip((np.linalg.norm(V-A(*b['nose']),axis=1)-.018)/.02,0,1)*np.clip(V[:,1]/.03,0,1)
        V=V+N*(amp*(k-.35)*m)[:,None]
    if b.get('eye'): # shallow sockets
        e=A(*b['eye']);Q=sym(V);d=np.linalg.norm(Q-e,axis=1);V=V-N*(b['er']*.5*np.exp(-(d/(b['er']*1.0))**4))[:,None]
    hd=np.linalg.norm(V-A(*J['head'])-A(0,0,.05*H/.45),axis=1);imp=np.clip(1-(hd-.09*H/.4)/(.10*H/.4),0,1)*.65
    objs=[]
    for tris,name in((b['tris'],'body'),(900,'lod')):
        P,T=decimate(V,F,tris,imp if name=='body' else imp*.5);n=vnorm(P,T);P[:,1]=np.maximum(P[:,1],0)
        W,own=owners(P,b,.011*H/.45);W=smooth_w(W,T,7 if name=='body' else 1)
        # ambient occlusion from the distance field a little way out along the normal
        q=sym(P+n*.05*H/.5);ao=np.clip(field(q,b)/(.05*H/.5),0,1);C=b['col'](P,J,ao,own)
        flow=1+.10*noise(P*A(1,1,.35),150/H*.5,3)+.07*noise(P*A(1,.6,.3),420,5)
        if 'curl' in b:d,_=cKDTree(S[keep]).query(P);flow*=.60+.55*np.exp(-(d/(cell*.46))**2)
        C=C*(flow*(.42+.58*ao)*(.80+.20*np.clip(n[:,1]+.6,0,1)))[:,None]
        nd=np.linalg.norm((P-A(*b['nose']))/A(1.25,1.15,1),axis=1);C[nd<b['nr']*1.02]=rgb('#120e0d')
        e=A(*b['eye']);d=np.linalg.norm(sym(P)-e,axis=1);k=np.exp(-(d/(b['er']*1.15))**4)[:,None]*.9;C=C*(1-k)+rgb('#1b120e')*k
        if b['name']!='doodle': # claws and lip line
            tz=J['paw'][2]
            for zz in(b['P'][-1][4][2],):pass
            cl=(P[:,1]<.012)&(n[:,2]>.55);C[cl]*=.35
        lip=np.zeros(len(P))
        for p in b['P']:
            if p[1]=='head' and p[2]=='c' and p[-1]==.005:
                a=(A(*p[3])+A(*p[4]))/2;yl=a[1]+p[5]*.72;lip=np.exp(-((P[:,1]-yl)/.0055)**2)*(P[:,2]>p[3][2]-.01)*(P[:,2]<p[4][2]+.012)
        C=C*(1-.72*lip[:,None])
        ts=9.*b['ftex']
        def uv(vi,p,P=P,n=n,own=own):
            q=P[vi];pn=p.normal;ax=(abs(pn.x),abs(pn.z),abs(pn.y));leg=own[p.vertices[0]] in('rad','mc','tib','mt','ear','hum')
            along,acr=(q[1],q[2] if ax[0]>=ax[2] else q[0]) if leg or (ax[2]>ax[0] and ax[2]>ax[1]) else (q[2],q[1] if ax[0]>ax[1] else q[0])
            return (acr*ts/.9,along*ts/.9)
        parts=[(P,T,C,W)]
        one=lambda P,bn:(lambda w:(w.__setitem__((slice(None),NAMES.index(bn)),1),w)[1])(np.zeros((len(P),len(NAMES))))
        for sx in(1,-1): # eyes with a painted catchlight facing up and forward
            c=A(e[0]*sx,e[1],e[2]);sg,rg=(10,7) if name=='body' else (6,4);E,EF=sphere(c,b['er'],sg,rg);ec=np.tile(rgb(b['iris']),(len(E),1));dv=(E-c)/b['er'];fw=A(sx*.45,.08,.88);fw/=np.linalg.norm(fw);a=dv@fw;ec[a>.62]=rgb('#050303');hl=dv@(A(sx*.25,.62,.72)/np.linalg.norm(A(.25,.62,.72)));ec[hl>.95]=rgb('#a3a8b4');parts.append((E,EF,ec,one(E,'head')))
        # collar band sized to the neck
        a=A(*J['neck']);d=A(*J['head'])-a;d/=np.linalg.norm(d);c0=A(*J['collar']);sg=16 if name=='body' else 8
        up=np.cross(d,A(1,0,0));R=[];TF=[]
        up=up if up[1]>0 else -up
        hw=.0108*(H/.45)**.5;pad=.0035+(b['curl'][0]*.8 if 'curl' in b else 0);E2=[]
        for off in(-hw,hw):
            rr=[]
            for i in range(sg): # walk outward until clear of the skin
                t=2*math.pi*i/sg;dr=A(math.cos(t),0,0)+up*math.sin(t);q=.025
                while q<.16 and field(sym((c0+d*off+dr*q)[None]),b)[0]<pad:q+=.001
                rr.append(q)
            E2.append(rr)
        rr=E2[1]
        for off,e,ex in((-hw,0,-.003),(-hw,0,.0025),(hw,1,.0025),(hw,1,-.003)):
            for i in range(sg):t=2*math.pi*i/sg;dr=A(math.cos(t),0,0)+up*math.sin(t);R.append(c0+dr*(E2[e][i]+ex)+d*off)
        for k in range(3):
            for i in range(sg):q0,q1=k*sg+i,k*sg+(i+1)%sg;TF+=[[q0,q1,q1+sg],[q0,q1+sg,q0+sg]]
        R=np.array(R);WR=one(R,'neck');parts.append((R,np.array(TF),np.tile(rgb(b['collar']),(len(R),1)),WR))
        top=int(np.argmax([math.sin(2*math.pi*i/sg) for i in range(sg)]));b['ring']=tuple(c0+up*(rr[top]+.006)) if name=='body' else b['ring']
        VV=[];FF=[];CC=[];WW=[];k=0
        for p,f,c,w in parts:VV.append(p);FF.append(np.asarray(f)+k);CC.append(c);WW.append(w);k+=len(p)
        VV=np.concatenate(VV);n0=len(P);ow=list(own)+['x']*(len(VV)-n0)
        def uv2(vi,p):return uv(vi,p) if vi<n0 else (0,0)
        o=bmesh_obj(name,VV,np.concatenate(FF),np.concatenate(CC),np.concatenate(WW),uv2);objs.append(o)
    J=dict(J);J['collar']=b['ring'];return rig(b,J,objs)

def rig(b,J0,objs):
    J={}
    for n in NAMES:
        k=n.split('.')[0];p=A(*J0[k]);J[n]=p*A(-1,1,1) if n.endswith('.R') else p
    arm=bpy.data.armatures.new('rig');ao=bpy.data.objects.new('rig',arm);bpy.context.scene.collection.objects.link(ao);bpy.context.view_layer.objects.active=ao
    bpy.ops.object.mode_set(mode='EDIT');eb={}
    for n,pa in TREE:
        e=arm.edit_bones.new(n);e.head=B(J[n]);e.tail=e.head+Vector((0,0,.05));e.roll=0
        if pa:e.parent=eb[pa]
        eb[n]=e
    bpy.ops.object.mode_set(mode='OBJECT');rest={x.name:x.matrix_local.copy() for x in arm.bones}
    mat=bpy.data.materials.new('fur');mat.use_nodes=True;nt=mat.node_tree;bs=nt.nodes.get('Principled BSDF');bs.inputs['Roughness'].default_value=.8;vc=nt.nodes.new('ShaderNodeVertexColor');vc.layer_name='Color';nt.links.new(vc.outputs[0],bs.inputs['Base Color'])
    for o in objs:o.data.materials.append(mat);o.parent=ao;m=o.modifiers.new('arm','ARMATURE');m.object=ao
    # ---- motion. 2D sagittal vectors are (z,y); positive angle turns forward -> up, so a hanging limb swings forward
    H=b['H'];v2=lambda p:A(p[2],p[1]);R2=lambda a:np.array([[math.cos(a),-math.sin(a)],[math.sin(a),math.cos(a)]]);ang=lambda v:math.atan2(v[1],v[0]);wrap=lambda a:math.atan2(math.sin(a),math.cos(a));rad=math.radians
    seg=lambda a,c:v2(J0[c])-v2(J0[a])
    rx=lambda a:Matrix.Rotation(-a,3,'X');ry=lambda a:Matrix.Rotation(a,3,'Z');rz=lambda a:Matrix.Rotation(-a,3,'Y')
    def ik(S,E,a,c,side): # two rest segments a, c from S to E; side=+1 knee ahead, -1 elbow behind
        l1,l2=np.linalg.norm(a),np.linalg.norm(c);d=E-S;D=np.linalg.norm(d);err=max(0,D-(l1+l2)*.998);D=min(max(D,abs(l1-l2)*1.02),(l1+l2)*.998);t=ang(d);q=math.acos(np.clip((l1*l1+D*D-l2*l2)/(2*l1*D),-1,1))
        K=S+l1*A(math.cos(t+side*q),math.sin(t+side*q));e=S+D*A(math.cos(t),math.sin(t));return wrap(ang(K-S)-ang(a)),wrap(ang(e-K)-ang(c)),err
    sm=lambda x:x*x*(3-2*x)
    toe=lambda p:b['H']*.10
    def leg(kind,u,A_,duty,lift):
        """paw joint offset (z,y), pastern angle, paw angle for phase u (0 = touch-down)"""
        hind=kind=='h'
        if u<duty:
            s=u/duty;z=A_*(1-2*s);late=max(0,(s-.72)/.28);pw=-rad(42)*late**1.6;land=max(0,1-s/.12);pw+=rad(8)*land
            return z,toe(0)*math.sin(max(0,-pw))*.9,rad(16)*(1-2*s)*(1.1 if hind else .9)-rad(26 if hind else 34)*late**1.6,pw
        s=(u-duty)/(1-duty);z=-A_+2*A_*(s-.10*math.sin(2*math.pi*s));y=lift*math.sin(math.pi*s**.85)+toe(0)*math.sin(rad(42))*.9*(1-sm(min(1,s*1.6)))
        f=math.sin(math.pi*min(1,s*1.02))**1.0;e=sm(s);back=-(16+(26 if hind else 34))*(1-e)+16*e*.95
        return z,y,rad(back-(34 if hind else 62)*f),rad(-42*(1-e)+8*e-(30 if hind else 60)*f)
    ph={'walk':{'h.L':0,'f.L':.22,'h.R':.5,'f.R':.72},'trot':{'h.L':0,'f.R':.0,'h.R':.5,'f.L':.5}}
    maxerr=[0]
    hv=v2(J0['head'])-v2(J0['neck']);nv=A(b['nose'][2],b['nose'][1])-v2(J0['head'])
    ribs=objs[0];hidx=NAMES.index('hips')
    # lowest hind-quarter points, for sitting on the ground
    hq=np.array([[v.co.z,-v.co.y] for v in ribs.data.vertices if any(ribs.vertex_groups[g.group].name =="hips" and g.weight>.15 for g in v.groups)]);hq=np.c_[hq[:,1],hq[:,0]]
    def pose(kind,t):
        tau=2*math.pi;D={};root=np.zeros(2);yaw=roll=pit=0;I=Matrix.Identity(3);gait=kind in ph;L={}
        hz=0;chestp=0;tail=0;tailup=0;ear=0;nk=hdp=0;hyaw=0;hroll=0
        if gait:
            stride,duty,lift=b[kind];A_=stride*duty/2;bob=(.010 if kind=='walk' else .022)*H
            root=A(0,-.012*H-(.034*H if kind=='trot' else .016*H)+bob*math.cos(2*tau*(t-(.12 if kind=='walk' else .47))));yaw=rad(3.2 if kind=='walk' else 1.6)*math.cos(tau*t);roll=rad(1.6)*math.sin(tau*t);pit=rad(.8)*math.sin(2*tau*t)
            nk=rad(-7 if kind=='walk' else -3)+rad(3.0 if kind=='walk' else 1.2)*math.cos(2*tau*(t-.05));hdp=rad(3)*math.sin(2*tau*t);ear=rad(5 if kind=='walk' else 13)*math.sin(2*tau*t-1);tail=rad(9 if kind=='walk' else 7)*math.sin(tau*t);tailup=rad(26 if b['name']=='lab' else 4)
            for q,p in ph[kind].items():L[q]=leg(q[0],(t-p)%1,A_,duty,lift)
        else:
            br=math.sin(tau*t*2);wag=math.sin(tau*t*6)
            for q in('f.L','f.R','h.L','h.R'):L[q]=(0,0,0,0)
            root=A(0,-.012*H);tail=rad(b['wag'])*wag*(.5 if kind=='sniff' else 1);tailup=rad(22 if b['name']=='lab' else 3)
            if kind=='stand':L['h.L']=(-.07*H,0,rad(-6),0);nk=rad(-4)+rad(1.2)*br;hyaw=rad(20)*math.sin(tau*t+.6);hdp=rad(2)*br
            if kind=='sniff':nk=None;hyaw=rad(9)*math.sin(tau*t);L['f.L']=(.10*H,0,rad(4),0);L['f.R']=(-.06*H,0,rad(-5),0)
        if kind=='sit':
            # pitch the trunk about the point of the shoulder until the rump rests on the ground
            lo,hi=rad(12),rad(70);sh=v2(J0['hum'])+A(-.03*H,-.02*H);hp=v2(J0['hips'])
            for _ in range(30):
                m=(lo+hi)/2;r=sh-R2(m)@(v2(J0['hum'])-hp);y=(r+(hq-hp)@R2(m).T)[:,1].min()
                if y>.004:lo=m
                else:hi=m
            pit=m;root=r-hp;b['sit']=round(math.degrees(m),1);nk=-m*.62+rad(1.2)*math.sin(2*tau*t);hdp=rad(1.5)*math.sin(2*tau*t);hyaw=rad(26)*math.sin(tau*t);hroll=rad(5)*math.sin(tau*t+2);tail=rad(b['wag']*.8)*math.sin(tau*t*5);tailup=(m*.6-rad(24)) if b['name']=='lab' else rad(8)
        T=ry(yaw)@rz(roll)@rx(pit);D['hips']=T;cp=pit*(.9 if kind=='sit' else 1);D['chest']=ry(-yaw)@rz(-roll*.5)@rx(cp)
        hips=v2(J0['hips'])+root;chest=hips+R2(pit)@seg('hips','chest');at=lambda n:chest+R2(cp)@seg('chest',n)
        if kind=='sniff':
            for drop in np.arange(0,.42,.02): # bow until the nose reaches the ground
                p2=-drop*.62;c2=hips+R2(p2)@seg('hips','chest');nb=c2+R2(p2)@seg('chest','neck');tg=A(J0['paw'][2]+(.36*H if b['name']!='french' else .42*H),b['nr']+.012+.010*math.sin(tau*t*4)*H/.5);a1,a2,er=ik(nb,tg,hv,nv,1)
                if er<=0:break
            pit=cp=p2;chest=c2;D['hips']=rx(pit);D['chest']=rx(cp);D['neck']=ry(hyaw*.5)@rx(a1);D['head']=ry(hyaw)@rx(a2)
        else:D['neck']=ry(hyaw*.4)@rx(cp*.4+nk if kind!='sit' else cp+nk);D['head']=ry(hyaw)@rz(hroll)@rx((cp+nk*1.25 if kind=='sit' else 0)+hdp)
        D['collar']=D['neck']
        for i,n in enumerate(('tail1','tail2','tail3')):D[n]=ry(tail*(.5+.45*i))@rx(pit*(1 if kind!='sit' else .6)-tailup*(1+.25*i)*(1 if b['name']=='lab' else -.2))
        for s in 'LR':
            sg=1 if s=='L' else -1;D['ear.'+s]=D['head']@rz(sg*ear*.8)@rx(ear*.4) if b['name']!='french' else D['head']@rx(ear*.15)
            z,y,mca,pw=L['f.'+s]
            sr=cp*.75+(z/(.62*H))*.42 if kind!='sit' else cp;SP=at('scap');S=SP+R2(sr)@seg('scap','hum');P=v2(J0['paw'])+A(z,y)
            if kind=='sit':P=v2(J0['paw'])+A(-.02*H,0)
            C=P-R2(mca)@seg('mc','paw');a1,a2,er=ik(S,C,seg('hum','rad'),seg('rad','mc'),-1);maxerr[0]=max(maxerr[0],er)
            D['scap.'+s]=rx(sr);D['hum.'+s]=rx(a1);D['rad.'+s]=rx(a2);D['mc.'+s]=rx(mca);D['paw.'+s]=rx(pw)
            z,y,mta,pw=L['h.'+s];S=hips+R2(pit)@seg('hips','fem');spl=I
            if kind=='sit':
                l1=np.linalg.norm(seg('fem','tib'));l2=np.linalg.norm(seg('tib','mt'));hy=.034*H/.5+.012;K=S+l1*A(math.cos(rad(38)),math.sin(rad(38)));hk=A(K[0]-math.sqrt(max(1e-6,l2*l2-(K[1]-hy)**2)),hy);mta=wrap(rad(2)-ang(seg('mt','hpaw')));pw=0;spl=rz(-sg*rad(13));C=hk
            else:P=v2(J0['hpaw'])+A(z,y);C=P-R2(mta)@seg('mt','hpaw')
            a1,a2,er=ik(S,C,seg('fem','tib'),seg('tib','mt'),1);maxerr[0]=max(maxerr[0],er)
            D['fem.'+s]=spl@rx(a1);D['tib.'+s]=rx(a2);D['mt.'+s]=rx(mta);D['hpaw.'+s]=rx(pw)
        return D,Vector((0,-root[0],root[1]))
    ao.animation_data_create();sc=bpy.context.scene;sc.render.fps=24
    for kind,N,step in(('walk',24,1),('trot',24,1),('stand',96,4),('sit',120,4),('sniff',72,3)):
        act=bpy.data.actions.new(kind);ao.animation_data.action=act
        for f in range(0,N+1,step):
            D,root=pose(kind,(f/N)%1)
            for n,pa in TREE:
                pb=ao.pose.bones[n];pb.rotation_mode='QUATERNION';R=rest[n].to_3x3();g=D[n]@R;pg=(D[pa]@rest[pa].to_3x3()) if pa else None;rl=(rest[pa].to_3x3().inverted()@R) if pa else R
                q=(rl.inverted()@((pg.inverted()@g) if pa else g)).to_quaternion()
                if f and pb.rotation_quaternion.dot(q)<0:q=-q
                pb.rotation_quaternion=q
                if n!='collar':pb.keyframe_insert('rotation_quaternion',frame=f)
                if not pa:pb.location=R.inverted()@root;pb.keyframe_insert('location',frame=f)
        for cb in act.layers[0].strips[0].channelbags:
            for fc in cb.fcurves:
                for kp in fc.keyframe_points:kp.interpolation='LINEAR'
        tr=ao.animation_data.nla_tracks.new();tr.name=kind;tr.strips.new(kind,0,act);ao.animation_data.action=None
        for pb in ao.pose.bones:pb.rotation_quaternion=(1,0,0,0);pb.location=(0,0,0)
    print(b['name'],'sit',b.get('sit'),'ik miss mm',round(maxerr[0]*1000,1),'tris',[len(o.data.polygons) for o in objs],'verts',[len(o.data.vertices) for o in objs]);return ao
def save(name,anim=True):
    f=f'{OUT}/{name}.glb';bpy.ops.export_scene.gltf(filepath=f,export_format='GLB',export_yup=True,export_animations=anim,**(dict(export_animation_mode='NLA_TRACKS',export_force_sampling=False) if anim else {}),export_vertex_color='ACTIVE',export_normals=True,export_texcoords=True,export_skins=anim,export_influence_nb=4,export_optimize_animation_size=True)
    print(name,os.path.getsize(f)//1024,'KB',flush=True)

# ---------------------------------------------------------------- birds, seals
# parts: 0 body 1 head 2 inner wing L 3 outer wing L 4 inner wing R 5 outer wing R 6 leg L 7 leg R
from scipy.interpolate import PchipInterpolator
class Mesh:
    def __init__(s):s.P=[];s.F=[];s.C=[];s.K=[]
    def add(s,P,F,C,K):
        k=len(s.P);s.P+=[A(*p) for p in P];s.F+=[[int(i)+k for i in f] for f in F];s.C+=[A(*c) for c in C];s.K+=list(K)
    def tube(s,keys,m,n,col,part,base=None,cap=True):
        """loft through (z,y,rx,ry) keys; base = part number for the first ring (hides the joint)"""
        K=np.array(keys,float);d=np.r_[0,np.cumsum(np.hypot(*(K[1:,:2]-K[:-1,:2]).T))];d/=d[-1];f=PchipInterpolator(d,K);t=np.linspace(0,1,m) if m!=len(K) else d;Q=f(t);T=f.derivative()(t)[:,:2];T/=np.linalg.norm(T,axis=1)[:,None]+1e-9
        P=[];C=[];F=[];pk=[]
        for i in range(m):
            z,y,rx,ry=Q[i]
            for j in range(n):
                a=2*math.pi*j/n+math.pi/2;c,q=math.cos(a),math.sin(a);p=A(c*rx,y+q*ry*T[i,0],z-q*ry*T[i,1]);P.append(p);C.append(col(t[i],q,c,p));pk.append(base if (i==0 and base is not None) else part)
        for i in range(m-1):
            for j in range(n):a,b=i*n+j,i*n+(j+1)%n;F+=[[a,b,b+n],[a,b+n,a+n]]
        if cap:
            for i in(0,m-1):
                if i==0 and base is not None:continue
                F+=[[i*n,i*n+j,i*n+j+1] if i else [0,j+1,j] for j in range(1,n-1)]
        s.add(P,F,C,pk)
    def wing(s,st,col,pw,sg,thick=.10,fine=False):
        """st rows: (x, leading-edge z, chord, y, part). Points round each section: LE, upper, TE, lower"""
        S=[(0,0),(.28,1),(.68,.62)]+([(.90,.28),(.94,.2)] if fine else [])+[(1,.12),(.68,-.05),(.28,-.15)];up=len(S)-2;P=[];C=[];K=[];F=[];n=len(S);m=len(st)
        for i,(x,le,ch,y,k) in enumerate(st):
            for j,(c,h) in enumerate(S):
                P.append((sg*x,y+h*thick*ch,le-c*ch));C.append(col(i,c,j<up,x));K.append(k if k==0 else k+(0 if sg>0 else 2))
        for i in range(m-1):
            for j in range(n):a,b=i*n+j,i*n+(j+1)%n;F+=[[a,b,b+n],[a,b+n,a+n]]
        F+=[[(m-1)*n,(m-1)*n+j,(m-1)*n+j+1] for j in range(1,n-1)];s.add(P,F,C,K)
    def folded(s,body,z0,z1,col,m,n,out=.006,drop=.25,sg=1,tipy=None):
        """closed wing lying on the body: strips from shoulder (z0) to primary tips (z1)"""
        K=np.array(body,float);o=np.argsort(K[:,0]);K=K[o];f=PchipInterpolator(K[:,0],K[:,1:],extrapolate=False);P=[];C=[];F=[]
        for i in range(m):
            u=i/(m-1);z=z0+(z1-z0)*u;zz=min(max(z,K[0,0]),K[-1,0]);y,rx,ry=f(zz)
            if z<K[0,0]:q=(K[0,0]-z);y=y+(0 if tipy is None else (tipy-y)*q/(K[0,0]-z1+1e-6));
            w=min(1,.45+3.2*u) if u<.2 else (1 if u<.62 else 1-(u-.62)/.38*.93);mid=math.radians(34 if u<.6 else 34+30*(u-.6)/.4);half=math.radians(52)*w
            rx=max(rx,.012+.02*abs(z1)*(1-u));ry=max(ry,.012)
            for j in range(n):
                v=j/(n-1);a=mid+half*(1-2*v);e=out*(1-(2*v-1)**2*.75)*(1.25 if u<.7 else 1);P.append((sg*(math.cos(a)*(rx+e)),y+math.sin(a)*(ry+e)-(drop*.0*u),z-(.0 if v<.5 else 0)));C.append(col(u,v))
        for i in range(m-1):
            for j in range(n-1):a=i*n+j;F+=[[a,a+1,a+n+1],[a,a+n+1,a+n]]
        s.add(P,F,C,[0]*len(P))
    def leg(s,x,y0,z0,zf,r,foot,c,part,web,lo):
        P=[];F=[];q=3 if lo else 4
        for y,z,rr in((y0,z0,r*1.5),(.012,zf,r)):
            for j in range(q):a=2*math.pi*j/q;P.append((x+math.cos(a)*rr,y,z+math.sin(a)*rr))
        for j in range(q):F+=[[j,(j+1)%q,(j+1)%q+q],[j,(j+1)%q+q,j+q]]
        k=len(P);P.append((x,.012,zf-.004));t=[(-.42,.86),(0,1),(.42,.86),(0,-.4)]
        for a,b in t:P.append((x+a*foot,.003,zf+b*foot))
        if web:F+=[[k,k+1,k+2],[k,k+2,k+3]]
        else:
            for i in range(4):P.append((x+t[i][0]*foot*.2+(.18*foot if i!=1 else .16*foot),.006,zf+t[i][1]*foot*.2));F.append([k,k+1+i,k+5+i])
        s.add(P,F,[c]*len(P),[part]*len(P))
    def eye(s,x,y,z,r,c,part,seg=6):
        for sg in(1,-1):
            P=[(sg*(x+r*.45),y,z)]+[(sg*x,y+math.sin(2*math.pi*i/seg)*r,z+math.cos(2*math.pi*i/seg)*r) for i in range(seg)];s.add(P,[[0,1+i,1+(i+1)%seg] for i in range(seg)],[c]*len(P),[part]*len(P))
    def tail(s,z0,z1,y0,y1,w0,w1,col,n=5,arc=.12):
        P=[];C=[];F=[]
        for i in range(3):
            for j in range(n):v=2*j/(n-1)-1;u=i/2;w=w0+(w1-w0)*u;P.append((v*w,y0+(y1-y0)*u-abs(v)*w*.25,z0+(z1-z0)*u*(1-arc*v*v*u)));C.append(col(u,v))
        for i in range(2):
            for j in range(n-1):a=i*n+j;F+=[[a,a+1,a+n+1],[a,a+n+1,a+n]]
        s.add(P,F,C,[0]*len(P))
    def out(s,name):
        P=np.array(s.P)
        if name.split('_lo')[0] in('pigeon_stand','gull_stand'):q=np.array(s.K);dy=.034 if name[0]=='p' else .030;P[(q<2),1]-=dy;P[(q>=6)&(P[:,1]>.05),1]-=dy
        F=np.array(s.F);uv=np.array(s.K);o=bmesh_obj(name,P,F,np.array(s.C),None,lambda vi,p:((uv[vi]+.5)/16,.5));bpy.context.view_layer.objects.active=o
        return len(F),len(P)
mix=lambda a,b,t:a*(1-t)+b*t
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(min(1,max(0,(x-a)/(b-a))))

def pigeon(fly,lo):
    M=Mesh();g=rgb('#8d95a0');pale=rgb('#a4abb3');dk=rgb('#2b2d33');hd=rgb('#4d5560');grn=rgb('#3f6b5a');pur=rgb('#6d4a6b');wh=rgb('#dfe2e4');n=6 if lo else 10
    bc=lambda t,u,c,p:mix(mix(g,rgb('#7c8490'),ss(.2,-.6,u)),wh,ss(.32,.10,t)*ss(.0,.5,u)*.8)
    nc=lambda t,u,c,p:mix(mix(grn,pur,ss(.12,.30,t)),hd,ss(.40,.55,t))
    beak=lambda t,u,c,p:mix(rgb('#cfcac4'),rgb('#37383b'),ss(.0,.35,t));tc=lambda u,v:mix(g,dk,ss(.45,.8,u)) if u<.95 else rgb('#6d747e')
    if fly:
        body=[(-.10,0,.020,.014),(-.05,0,.040,.036),(0,0,.048,.046),(.05,.005,.043,.041),(.088,.012,.027,.027)];M.tube(body,4 if lo else 6,n,bc,0)
        M.tube([(.065,.010,.032,.031),(.100,.022,.021,.021),(.122,.031,.0175,.018),(.140,.033,.014,.014),(.151,.031,.006,.006)],3 if lo else 6,n if lo else 8,nc,1,0);M.tube([(.147,.032,.006,.0055),(.160,.030,.004,.004),(.170,.026,.0012,.0012)],2 if lo else 3,4,beak,1)
        M.tail(-.085,-.165,.004,-.002,.020,.052,tc,3 if lo else 5)
        def wc(i,c,up,x):
            if not up:return rgb('#b9c0c6') if x<.26 else rgb('#8f969e')
            k=mix(pale,rgb('#5c636d'),ss(.17,.30,x));return mix(k,dk,.75) if .55<c<.8 and .05<x<.2 else (mix(k,rgb('#4a5058'),.6) if c>.9 else k)
        st=[(.030,.055,.125,.010,0),(.085,.066,.130,.012,2),(.150,.078,.125,.012,3),(.215,.055,.105,.010,3),(.280,.012,.070,.006,3),(.330,-.040,.024,.0,3)]
        st=[st[i] for i in(0,2,3,5)] if lo else st
        for sg in(1,-1):M.wing(st,wc,2,sg)
        if not lo:M.eye(.0168,.036,.128,.0032,rgb('#c5521f'),1)
    else:
        body=[(-.105,.108,.016,.014),(-.06,.126,.036,.036),(0,.148,.049,.054),(.045,.172,.050,.057),(.084,.200,.032,.038)];M.tube(body,4 if lo else 7,n,bc,0)
        M.tube([(.050,.190,.040,.040),(.074,.232,.025,.028),(.084,.258,.0185,.021),(.092,.278,.0178,.019),(.107,.284,.0145,.0145),(.119,.282,.006,.006)],4 if lo else 7,n if lo else 8,nc,1,0);M.tube([(.116,.283,.006,.0055),(.128,.281,.004,.004),(.138,.277,.0012,.0012)],2 if lo else 3,4,beak,1)
        M.tail(-.085,-.185,.112,.076,.020,.028,tc,3)
        def fc(u,v):
            k=mix(pale,g,ss(.0,.5,v));bar=1. if (.50<u<.60 or .68<u<.78) and v>.18 else 0;k=mix(k,dk,bar);return mix(k,rgb('#3d4149'),ss(.82,.95,u))
        for sg in(1,-1):M.folded(body,.055,-.158,fc,5 if lo else 15,3 if lo else 5,.007,sg=sg,tipy=.098)
        for x,k in((.022,6),(-.022,7)):M.leg(x,.105,-.004,.006,.0028,.034,rgb('#b5443f'),k,0,lo)
        if not lo:M.eye(.0168,.284,.099,.0034,rgb('#c5521f'),1)
    return M
def gull(fly,lo):
    M=Mesh();w=rgb('#f2f2ee');sh=rgb('#dcdedd');m=rgb('#5b626a');bk=rgb('#17181a');y=rgb('#e6b422');red=rgb('#c8351f');n=6 if lo else 10
    bill=lambda t,u,c,p:red if .5<t<.8 and u<-.3 else y
    bc=lambda t,u,c,p:mix(w,sh,ss(.2,-.8,u))
    def bf(t,u,c,p):return mix(bc(t,u,c,p),m,ss(.35,.7,u)*ss(.22,.4,t)*ss(.95,.8,t))
    if fly:
        body=[(-.20,0,.030,.022),(-.12,0,.054,.048),(0,0,.068,.066),(.09,.006,.060,.058),(.15,.012,.044,.044)];M.tube(body,5 if lo else 7,n,bf,0)
        M.tube([(.12,.010,.050,.050),(.165,.018,.040,.041),(.20,.024,.035,.036),(.228,.022,.025,.026),(.240,.019,.012,.013)],3 if lo else 6,n if lo else 9,lambda t,u,c,p:w,1,0)
        M.tube([(.234,.019,.0085,.010),(.262,.016,.0065,.0085),(.280,.011,.006,.0085),(.293,.005,.0015,.002)],3 if lo else 5,4 if lo else 6,bill,1);M.tail(-.17,-.325,.004,-.004,.032,.070,lambda u,v:w,3 if lo else 5)
        def wc(i,c,up,x):
            if x>.665:return w
            if not up:return mix(mix(w,rgb('#9aa0a5'),ss(.12,.30,x)*(c>.5)),bk,ss(.50,.58,x)) if c<.95 else w
            if c>.92 and x<.52:return w
            return mix(m,bk,ss(.42,.54,x))
        st=[(.045,.085,.175,.014,0),(.16,.115,.165,.020,2),(.27,.145,.150,.022,3),(.37,.115,.130,.018,3),(.47,.055,.105,.012,3),(.56,-.015,.075,.006,3),(.63,-.085,.045,.002,3),(.672,-.135,.014,0,3)];st=[st[i] for i in(0,2,4,5,7)] if lo else st
        for sg in(1,-1):M.wing(st,wc,2,sg,.10,not lo)
        if not lo:M.eye(.0335,.032,.212,.0045,rgb('#1c1a14'),1)
    else:
        body=[(-.19,.212,.026,.022),(-.10,.222,.055,.050),(0,.238,.072,.074),(.08,.256,.066,.071),(.135,.278,.040,.046)];M.tube(body,5 if lo else 8,n,bc,0)
        M.tube([(.085,.265,.056,.058),(.130,.310,.038,.043),(.145,.345,.033,.037),(.160,.372,.0335,.0345),(.186,.378,.0255,.0265),(.200,.375,.013,.014)],4 if lo else 7,n if lo else 9,lambda t,u,c,p:w,1,0)
        M.tube([(.195,.376,.0085,.010),(.223,.374,.0065,.0085),(.241,.369,.006,.0085),(.254,.363,.0015,.002)],3 if lo else 5,4 if lo else 6,bill,1);M.tail(-.16,-.295,.215,.196,.026,.034,lambda u,v:w,3)
        def fc(u,v):
            if u>.985:return w
            if u>.70:return w if (.80<u<.84 or .90<u<.94) and v<.6 else bk
            return w if .60<u<.70 and v>.3 else (mix(m,w,.9) if v>.93 and u>.15 else m)
        for sg in(1,-1):M.folded(body,.105,-.345,fc,6 if lo else 15,3 if lo else 6,.010,sg=sg,tipy=.214)
        for x,k in((.030,6),(-.030,7)):M.leg(x,.185,-.004,.006,.0058,.055,rgb('#d99a94'),k,1,lo)
        if not lo:M.eye(.0325,.383,.170,.0046,rgb('#1c1a14'),1)
    return M
def pelican(lo):
    M=Mesh();b=rgb('#6f675c');sil=rgb('#9b9890');dk=rgb('#231f1b');wh=rgb('#efe9d8');yl=rgb('#e2c36b');n=7 if lo else 11
    M.tube([(-.42,0,.05,.035),(-.28,0,.10,.085),(-.05,0,.138,.128),(.14,.005,.12,.115),(.24,.01,.085,.085)],5 if lo else 7,n,lambda t,u,c,p:mix(b,dk,ss(.1,-.5,u)*.7),0)
    M.tube([(.16,.0,.10,.10),(.295,-.025,.072,.078),(.355,.045,.055,.062),(.330,.115,.045,.050),(.345,.165,.043,.046),(.405,.170,.040,.040),(.445,.160,.024,.026)],6 if lo else 11,n if lo else 9,lambda t,u,c,p:mix(mix(b,wh,ss(.1,.25,t)),yl,ss(.62,.8,t)),1,0)
    M.tube([(.425,.158,.026,.024),(.52,.118,.024,.038),(.62,.082,.020,.032),(.72,.050,.016,.014),(.775,.030,.006,.006)],4 if lo else 6,5 if lo else 7,lambda t,u,c,p:mix(rgb('#8b8378'),rgb('#5b4a3a'),ss(0,-.6,u)) if t<.9 else rgb('#c98a4a'),1)
    M.tail(-.38,-.52,.0,-.01,.05,.09,lambda u,v:mix(b,dk,.4),3)
    def wc(i,c,up,x):
        k=mix(sil,b,ss(.4,.75,c)) if up else mix(rgb('#8d8576'),dk,ss(.3,.8,c)*.8);return mix(mix(k,dk,ss(.62,.8,x)),dk,.75 if c>.6 and x>.12 else 0)
    st=[(.08,.17,.30,.03,0),(.27,.215,.295,.038,2),(.46,.26,.275,.04,3),(.62,.20,.25,.034,3),(.78,.115,.215,.026,3),(.88,.055,.165,.02,3)];st=[st[i] for i in(0,2,4,5)] if lo else st
    for sg in(1,-1):
        M.wing(st,wc,2,sg,.085)
        for k in range(4 if lo else 6): # separated primaries
            u=k/(3 if lo else 5);z=.048-u*.150;x0=.86;l=.205-.05*u-.03*(k==0);dz=-(.075+.075*u);w=.024;P=[(sg*x0,.022,z+w*.7),(sg*x0,.022,z-w*.9),(sg*(x0+l),.012-.006*k,z+dz),(sg*(x0+l*.7),.018,z+dz*.55+w*.75)];M.add(P,[[0,1,2],[0,2,3]],[dk]*4,[3 if sg>0 else 5]*4)
    if not lo:M.eye(.0415,.178,.392,.0062,rgb('#e9dfc2'),1)
    return M
def cormorant(dry,lo):
    M=Mesh();b=rgb('#1b1c1c');g=rgb('#2c2f2b');n=6 if lo else 10
    body=[(-.115,.085,.030,.028),(-.08,.17,.062,.056),(-.02,.28,.084,.080),(.025,.375,.074,.074),(.055,.45,.044,.046)];M.tube(body,5 if lo else 8,n,lambda t,u,c,p:mix(b,g,ss(-.2,.8,u)),0)
    M.tube([(.035,.41,.052,.052),(.062,.49,.033,.036),(.055,.555,.026,.029),(.045,.605,.025,.028),(.062,.640,.026,.027),(.095,.650,.020,.021),(.112,.649,.011,.012)],5 if lo else 9,n if lo else 8,lambda t,u,c,p:mix(b,rgb('#d9822b'),ss(.84,.93,t)*ss(.2,-.3,u)),1,0)
    M.tube([(.108,.650,.010,.0095),(.145,.650,.006,.006),(.166,.648,.0055,.006),(.174,.638,.0015,.0015)],3 if lo else 4,4 if lo else 6,lambda t,u,c,p:rgb('#8f8264') if t<.8 else rgb('#4d463a'),1);M.tail(-.105,-.215,.10,-.035,.028,.045,lambda u,v:b,3)
    if dry:
        for sg in(1,-1): # wings held half open to dry, feathers hanging
            P=[];C=[];F=[];q=5 if lo else 9;R=((.0,.06,.415,.20),(.13,.05,.47,.27),(.26,.035,.50,.28),(.38,.0,.455,.27),(.47,-.03,.40,.20),(.52,-.05,.35,.10));m=len(R)
            for x,z,y,ch in R:
                for j in range(4):v=j/3;P.append((sg*(x+.03+v*v*.03*(x>.2)),y-ch*v,z-.05*math.sin(v*2.2)-.03*v));C.append(mix(rgb('#2a2824'),b,v))
            for i in range(m-1):
                for j in range(3):a=i*4+j;F+=[[a,a+1,a+5],[a,a+5,a+4]]
            M.add(P,F,C,[2 if sg>0 else 4]*len(P))
    else:
        # folded wings follow the steep back
        for sg in(1,-1):
            P=[];C=[];F=[];m,q=(5,3) if lo else (9,5);f=PchipInterpolator([k[1] for k in body],[(k[0],k[2],k[3]) for k in body])
            for i in range(m):
                u=i/(m-1);y=.425-.36*u;z,rx,ry=f(max(y,.085));w=(.5+2*u if u<.25 else 1 if u<.55 else 1-(u-.55)/.45*.9)
                for j in range(q):v=j/(q-1);a=math.radians(38+48*w*(1-2*v));P.append((sg*math.cos(a)*(rx+.009),y+math.sin(a)*.02,z-math.sin(a)*(ry+.009)-max(0,.085-y)*.35));C.append(mix(rgb('#2b2823'),b,.3+.5*((i+j)%2)))
            for i in range(m-1):
                for j in range(q-1):a=i*q+j;F+=[[a,a+1,a+q+1],[a,a+q+1,a+q]]
            M.add(P,F,C,[0]*len(P))
    for x,k in((.038,6),(-.038,7)):M.leg(x,.12,-.055,-.01,.009,.075,rgb('#161616'),k,1,lo)
    if not lo:M.eye(.0245,.645,.075,.0042,rgb('#2f8a7a'),1)
    return M
def seal(lion,lo):
    M=Mesh();n=9 if lo else 14;r=np.random.default_rng(2);base=rgb('#3a2a1f') if lion else rgb('#77777a');lt=rgb('#4e3a2b') if lion else rgb('#a3a19a');sp=rgb('#2e2e31')
    def col(t,u,c,p):
        k=mix(base,lt,ss(.2,-.7,u))
        if not lion:
            h=float(noise(p[None],34,11,5)[0]);k=mix(k,sp,ss(.10,.26,h)*(.75 if u>-.4 else .35));k=mix(k,rgb('#bdbab2'),ss(.18,.34,-h)*.4)
        return k*(.85 if lion else .5)
    L=1.25 if lion else 1.
    M.tube([(-1.30*L,-.03,.05,.035),(-1.0*L,0,.13,.12),(-.6*L,0,.205,.195),(-.25*L,0,.185,.18),(0,0,.120,.118),(.03,.0,.08,.08)],5 if lo else 12,n,col,0)
    H=[(-.05,0,.122,.118),(.07,.012,.092,.092),(.18,.034,.086,.086),(.26,.032,.070,.068),(.33,.016,.046,.043),(.365,.010,.034,.030)] if lion else [(-.05,0,.120,.116),(.05,.010,.108,.108),(.14,.022,.104,.104),(.21,.012,.082,.078),(.255,-.004,.056,.050),(.275,-.010,.038,.032)]
    M.tube(H,5 if lo else 10,n if lo else 12,col,1,0)
    nz,ny,nr=(.368,.014,.016) if lion else (.277,-.002,.017)
    P,F=sphere((0,ny,nz),nr,6,4);M.add(P,F,[rgb('#0d0c0c')]*len(P),[1]*len(P))
    e=(.066,.062,.225,.0135) if lion else (.072,.058,.196,.0165)
    for sg in(1,-1):
        P,F=sphere((sg*e[0],e[1],e[2]),e[3],6 if lo else 8,4 if lo else 6);M.add(P,F,[rgb('#5a5e66') if (q-A(sg*e[0],e[1],e[2]))@A(sg*.3,.7,.6)>.95*e[3]*.97 else rgb('#070606') for q in P],[1]*len(P))
        if lion:P=[(sg*.082,.055,.135),(sg*.080,.040,.150),(sg*.098,.030,.105)];M.add(P,[[0,1,2]],[base*.6]*3,[1]*3)
        fl=[(sg*.15,-.08,-.22),(sg*.15,-.10,-.34),(sg*(.36 if lion else .25),-.20,-.42),(sg*(.33 if lion else .23),-.17,-.33)];M.add(fl,[[0,1,2],[0,2,3]],[base*.7]*4,[0]*4)
    return M
def birds():
    bpy.ops.wm.read_factory_settings(use_empty=True);T={}
    for lo in(0,1):
        x='_lo' if lo else ''
        for n,m in(('pigeon_stand',pigeon(0,lo)),('pigeon_fly',pigeon(1,lo)),('gull_stand',gull(0,lo)),('gull_fly',gull(1,lo)),('pelican_fly',pelican(lo)),('cormorant_stand',cormorant(0,lo)),('cormorant_dry',cormorant(1,lo)),('seal',seal(0,lo)),('sealion',seal(1,lo))):T[n+x]=m.out(n+x)
    print('birds (tris, verts)',T);mat=bpy.data.materials.new('feather');mat.use_nodes=True;nt=mat.node_tree;bs=nt.nodes.get('Principled BSDF');vc=nt.nodes.new('ShaderNodeVertexColor');vc.layer_name='Color';nt.links.new(vc.outputs[0],bs.inputs['Base Color'])
    for o in bpy.data.objects:o.data.materials.append(mat)
    save('birds',False)

if __name__=='__main__':
    want=sys.argv[1:] or ['lab','french','doodle','birds']
    for n in want:
        if n=='birds':birds();continue
        b=globals()[n]();build_dog(b);save('dog_'+n)
