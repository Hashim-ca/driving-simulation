"""Pedestrians part 2: head, hands, bare legs and eyes, painted in canonical face coordinates (decimetres on the neutral MakeHuman head),
so one set of brush rules fits every face shape."""
from people import *
def line(x,y,pts,w):
    """soft distance falloff to a polyline in 2D; pts [(x,y,width factor)]"""
    d=np.full(len(x),9.);k=np.zeros(len(x))
    for (ax,ay,aw),(bx,by,bw) in zip(pts,pts[1:]):
        ex,ey=bx-ax,by-ay;t=np.clip(((x-ax)*ex+(y-ay)*ey)/(ex*ex+ey*ey+1e-12),0,1);q=np.hypot(x-ax-ex*t,y-ay-ey*t);m=q<d;d=np.where(m,q,d);k=np.where(m,aw+(bw-aw)*t,k)
    return np.exp(-(d/w)**2)*k
def hairline(c):
    """returns (y of the hair edge) as a function of canonical side angle; hair above it"""
    hl=c.get('hairline',7.98);rec=c.get('recede',0.)
    def f(X):
        ax=np.abs(X[:,0]);z=X[:,2]
        front=hl+ -.10*(ax/.35)**2+rec*np.exp(-((ax-.42)/.17)**2)*1.1+rec*.25
        th=np.interp(z,[-.2,.0,.2,.33,.45,.62,.70,.80,.92,1.02,1.15,1.28],[6.62,6.60,6.78,7.02,7.38,7.40,6.98,6.98,7.40,7.56,7.70,8.02])
        side=smooth(.40,.56,ax)*(z<1.32);y=front*(1-side)+th*side
        return np.where(z<.62,np.interp(z,[-.4,.0,.2,.33,.45,.62],[6.60,6.60,6.78,7.02,7.38,7.42]),y)
    return f
def beardmask(X,N,c):
    ax=np.abs(X[:,0]);y=X[:,1];z=X[:,2];n=.03*fbm(X,18,2)
    top=np.interp(z,[.55,.72,.80,.95,1.10,1.25,1.38,1.5],[7.0,7.05,6.98,6.80,6.72,6.68,6.66,6.62])+n
    jaw=smooth(-.05,.06,top-y)*smooth(.60,.72,z)*smooth(-.12,.05,y-np.interp(z,[.6,.8,1.0,1.4],[6.42,6.22,6.05,6.06])+n)
    lipd=lips(X)[2];st=c.get('beard_style','full')
    mu=smooth(6.845,6.785,y+.25*(ax-.05).clip(0)+n)*smooth(6.64,6.69,y+ax*.25)*smooth(.32,.24,ax)*(z>1.25)*np.clip(ax*14+.25,0,1)
    chin=smooth(.32,.17,ax-.25*(6.55-y).clip(0)+n)*(z>1.15)*smooth(6.62,6.53,y+.15*ax+n)*smooth(6.06,6.16,y)
    m={'full':np.maximum(jaw,mu),'goatee':np.maximum(np.maximum(mu,chin),smooth(.075,0,np.abs(ax-.285-.1*(6.6-y).clip(0))+n)*.75*(y<6.8)*(y>6.4)*(z>1.2)),'moustache':mu,'chin':chin}[st]
    m=m*(1-np.clip(lipd*1.3,0,1));gap=np.exp(-((ax-.17)/.05)**2-((y-6.47)/.035)**2)*(z>1.2)
    return np.clip(m*(1-.6*gap),0,1)
def lips(X):
    ax=np.abs(X[:,0]);y=X[:,1];z=X[:,2];fr=z>1.33
    up=np.interp(ax,[0,.03,.055,.09,.14,.2,.255],[6.722,6.738,6.748,6.735,6.700,6.655,6.608]);lo=np.interp(ax,[0,.07,.13,.18,.22,.258],[6.490,6.493,6.512,6.538,6.568,6.606]);mid=6.612-.006*np.cos(ax*14)
    u=smooth(-.006,.012,up-y)*(y>=mid)*fr*(ax<.262);l=smooth(-.008,.014,y-lo)*(y<mid)*fr*(ax<.262);return u,l,np.maximum(u,l),mid
def eyebrow(X,N,c):
    b=c.get('brow',{});ax=np.abs(X[:,0]);sg=np.sign(X[:,0]);y=X[:,1]-.012*sg*c.get('asy',.5)
    th=b.get('w',.034)*1.12;ar=b.get('arch',.045);h=b.get('y',7.475);x0=b.get('in',.125);x1=b.get('out',.535)
    t=(ax-x0)/(x1-x0);yc=h+ar*np.sin(np.clip(t,0,1)**.85*math.pi*.86)-.018*(1-t)-.045*np.clip(t-.72,0,1)/.28
    w=th*np.interp(t,[-.06,.05,.3,.62,1.0],[.55,1.0,1.0,.75,.22]);e=(y-yc)/w
    m=np.exp(-np.abs(e)**3.2)*smooth(-.05,.12,t)*smooth(1.04,.86,t)*(X[:,2]>1.0)
    ang=np.interp(t,[0,.25,.6,1],[1.15,.55,.12,-.45]);D=np.c_[sg*np.cos(ang),np.sin(ang),np.zeros(len(t))]
    s=strands(X,D,95,.07,7);return np.clip(m*(b.get('den',.95)*1.10+.42*s),0,1)*min(1.,b.get('den',.95)*1.03)
def skinbase(X,c,r):
    s=rgb(c['skin']);L=s.mean();n1=fbm(X,5,3);n2=fbm(X+3,40,2)
    n3=vnoise(X+8,14);C=s*(1+.10*n1[:,None]*np.array([.5,1.1,1.2])+.06*n2[:,None]+.065*n3[:,None]*np.array([.25,1.,1.]));return C,L
def headpaint(S,c):
    X=S['X'];N=S['N'];x,y,z=X.T;ax=np.abs(x);sx=np.sign(x);C,L=skinbase(X,c,0);male=c['sex']=='male';age=c.get('years',30);old=np.clip((age-32)/38,0,1);dark=np.clip((.32-L)/.25,0,1)
    fr=z>.95
    def mul(m,col):
        nonlocal C;C=C*(1+m[:,None]*(np.array(col)-1))
    def mix(m,col):
        nonlocal C;C=C*(1-m[:,None])+np.array(col)*m[:,None]
    red=np.array([1.06,.80,.82])*(1-dark)+np.array([1.05,.88,.86])*dark;bl=.22+c.get('blush',.5)*.8
    mul(gauss(ax,.40,.17)*gauss(y,6.98,.16)*fr*bl,red)                                     # cheeks
    mul(gauss(ax,0,.13)*gauss(y,6.93,.11)*(z>1.42)*(.55+.55*bl),red);mul(gauss(ax,0,.2)*gauss(y,6.28,.09)*fr*.3,red)
    mul((ax>.70)*(y>6.8)*(y<7.45)*(z<.7)*(z>.25)*.12,red)                                    # ears
    mul(gauss(y,7.75,.25)*gauss(ax,0,.4)*fr*.35,(1.05,1.05,1.0));mul(gauss(ax,.33,.13)*gauss(y,7.12,.05)*fr*.25,(1.06,1.05,1.03)) # light forehead, under-eye triangle
    if male:mul(beardmask(X,N,dict(c,beard_style='full'))*(.55 if not c.get('shaved') else .35)*(1-.5*dark),(.76,.81,.88)) # shaved-skin tone
    # no face is one colour: yellowish on the brow, red in the middle, greyer round mouth and jaw; and it turns away to the temples and under the cheekbones
    mul(smooth(7.45,7.70,y)*fr*.8,(1.03,1.02,.93));mul(gauss(y,6.98,.24)*smooth(.62,.30,ax)*fr*(.45+.4*bl),(1.03,.90,.89))
    mul(smooth(6.80,6.40,y)*fr*(.8 if male else .45),(.93,.965,1.0));mul(smooth(.46,.74,ax)*(z>.6)*(y>6.2)*.55,(.86,.81,.80))
    mul(line(ax,y,[(.68,6.98,.8),(.52,6.82,1),(.38,6.62,.7)],.085)*(.34 if not male else .42),(.80,.74,.74))
    mul(gauss(ax,.30,.21)*gauss(y,7.30,.135)*fr*.40,(.78,.70,.72))
    # --- eye sockets
    ex,ey=ax-.31,y-7.285
    mul(gauss(ex,-.02,.17)*gauss(ey,.095,.060)*fr*.55,(.70,.64,.65))                          # upper lid / socket
    mul(gauss(ex,-.13,.055)*gauss(ey,.03,.10)*fr*.45,(.65,.58,.60))                            # inner corner
    bag=line(ax,y,[(.19,7.215,.7),(.24,7.175,1),(.32,7.155,1),(.41,7.18,.6)],.028)*fr;mul(bag*(.28+.42*old+c.get('tired',0)),(.80,.70,.74))
    cr=c.get('crease',1.);mul(line(ax,y,[(.20,7.325,.4),(.25,7.366,1),(.32,7.382,1),(.40,7.366,1),(.465,7.32,.7)],.010)*fr*cr*.75,(.56,.47,.45))   # lid crease
    liner=c.get('liner',.0)
    up=[(.200,7.268,.5),(.225,7.300,.8),(.27,7.328,1),(.32,7.334,1),(.375,7.324,1),(.425,7.300,1),(.452,7.283,1)];hair=rgb(c['hair']);lash=np.minimum(hair*.35,.02)
    mix(np.clip(line(ax,y,up,.0085+.006*liner)*fr*((.52 if male else .64)+.36*liner)*1.1,0,.95),lash+np.array([.012,.007,.006]))
    if liner:mix(line(ax,y,[(.44,7.285,1),(.485,7.303,.5)],.010)*fr*liner,lash)
    low=[(.205,7.262,.4),(.25,7.240,.8),(.32,7.234,.9),(.39,7.246,1),(.445,7.272,1)];mix(line(ax,y,low,.009)*fr*(.24+.3*liner),lash+np.array([.05,.025,.02]))
    mix(gauss(ax,.200,.014)*gauss(y,7.262,.012)*fr*.7,rgb('#b06a5e')*(1-.6*dark))            # caruncle
    if c.get('shadow'):mix(gauss(ex,.02,.12)*gauss(ey,.075,.032)*fr*.45,rgb(c['shadow']))
    # --- nose
    mul(gauss(ax,.088,.045)*gauss(y,6.855,.028)*(N[:,1]<.1)*(z>1.3)*1.0,(.30,.20,.20))       # nostrils
    mul(line(ax,y,[(.175,6.985,.5),(.205,6.92,1),(.19,6.85,1),(.15,6.825,.5)],.016)*fr*.65,(.62,.52,.50)) # wing crease
    mul(gauss(ax,.105,.038)*gauss(y,7.10,.15)*(z>1.25)*.50,(.80,.74,.74));mul(gauss(ax,0,.032)*smooth(6.95,7.1,y)*smooth(7.5,7.3,y)*(z>1.3)*.28,(1.12,1.10,1.08))
    mul(gauss(ax,0,.022)*gauss(y,6.785,.035)*(z>1.3)*.25,(.82,.76,.76))                      # philtrum
    # --- mouth
    u,l,lp,mid=lips(X);lc=rgb(c['lip'])*.62+rgb(c['skin'])*np.array([.84,.56,.56])*.38 if c.get('lip') else rgb(c['skin'])*(np.array([.82,.60,.58]) if male else np.array([.86,.54,.54]))*(1-.0*dark)+np.array([.015,.0,.004])
    cre=vnoise(np.c_[x*1.,y*.12,z*0],70);k=(.72 if male else .88) if not c.get('lip') else .95;edge_=k*(.80+.2*c.get('lipdef',.5))
    mix(l*edge_,lc*1.10);C=C*(1+(l*cre*.10)[:,None]);mix(u*edge_,lc*.82);C=C*(1+(u*cre*.08)[:,None])
    mul(gauss(ax,.0,.10)*gauss(y,6.545,.018)*(z>1.4)*.5,(1.18,1.18,1.16))                   # light on lower lip
    ml=np.exp(-((y-mid)/.0085)**2)*smooth(.275,.25,ax)*(z>1.33);mix(ml*.92,rgb(c['skin'])*np.array([.16,.07,.07])+.004)
    mul(gauss(ax,.262,.018)*gauss(y,6.607,.018)*(z>1.3)*.7,(.50,.40,.40));mul(gauss(ax,0,.11)*gauss(y,6.455,.022)*(z>1.3)*.45,(.70,.64,.64)) # corners, under lip
    # --- age and character lines
    wr=lambda pts,w,k:mul(line(ax,y,pts,w)*fr*k,(.62,.50,.48))
    nl=c.get('naso',.18+.75*old);wr([(.215,6.95,.6),(.27,6.86,1),(.315,6.74,1),(.335,6.62,.5)],.016,nl);wr([(.295,6.60,.6),(.315,6.50,1),(.31,6.40,.4)],.014,.55*old)
    if old>.05:
        for q,yy in enumerate((7.66,7.76,7.865)):mul(np.exp(-((y-yy-.018*np.sin(x*9+q)-.03*ax)/.0095)**2)*smooth(.42,.2,ax)*(z>1.1)*old*(.75+.4*vnoise(X,9)),(.66,.54,.52))
        for a in(-.32,-.05,.22,.5):wr([(.485,7.27+a*.05,1),(.56,7.27+a*.16,.8),(.62,7.262+a*.26,.1)],.008,.75*old)
        wr([(.045,7.42,.7),(.055,7.52,1),(.05,7.58,.2)],.010,.7*old);wr([(.20,7.19,.6),(.27,7.115,1),(.36,7.10,1),(.44,7.15,.3)],.012,.75*old)
        for yy in(6.02,5.86,5.7):mul(np.exp(-((y-yy-.10*(z-.6)+.02*np.sin(ax*8))/.013)**2)*(z>.2)*old*.6,(.66,.55,.52))
        mix((vnoise(X+9,13)>.72)*smooth(6.9,7.6,y)*.18*old*(1-dark),rgb(c['skin'])*np.array([.6,.48,.42]))
    if c.get('freckles'):fk=smooth(.52,.72,vnoise(X+2,38))*gauss(y,7.05,.17)*fr*smooth(.62,.35,ax);mix(fk*.55*c['freckles'],rgb(c['skin'])*np.array([.62,.42,.34]))
    r=np.random.default_rng(int(c['n'][1:])+40)
    for _ in range(3):
        mx,my=r.uniform(-.55,.55),r.uniform(6.3,7.1);mix(np.exp(-((x-mx)**2+(y-my)**2)/.011**2)*fr*.7,rgb(c['skin'])*.3)
    # --- hair on skin
    hc=hair
    b=eyebrow(X,N,c);bc=rgb(c['browc'])*.8 if c.get('browc') else hc*.60+.003;mix(b*.96,bc)
    if c.get('beard'):
        m=beardmask(X,N,c);D=np.c_[sx*.12,-np.ones(len(x)),np.zeros(len(x))];D/=np.linalg.norm(D,axis=1)[:,None];s=strands(X,D,60,.10,7);bd=c['beard']
        bcol=rgb(c.get('beardc',c['hair']));gp=np.clip(.62+.55*strands(X+3,D,85,.09,5),0,1)*c.get('greybeard',0);cc=bcol*(1+.45*s[:,None]);cc=cc*(1-gp[:,None])+rgb('#96928b')*(1+.3*s[:,None])*gp[:,None]
        if bd<.5:mix(np.clip(m*bd*(1.+.8*vnoise(X,75)),0,.75),bcol*.9+.01)                        # stubble: dots
        else:mix(np.clip(m*(bd+.4)*(1+.5*s*(1-m*.6)),0,.98),cc)
    st=c['style']
    if st!='bald' or c.get('fringe'):
        e=y-hairline(c)(X);D=np.c_[x*.6,np.where(z<.6,-1,.6),-np.ones(len(x))*.6];D/=np.linalg.norm(D,axis=1)[:,None];s=strands(X,D,46,.16,7)
        fade=c.get('fade',0);dens=smooth(-.10,.17,e+.05*s+.045*fbm(X,9,2));ear=(ax>.695)*(y<7.36)*(y>6.8)*(z>.25)*(z<.72)
        if fade:dens=dens*(.35+.65*smooth(7.1,7.1+fade,y+.0*z))*smooth(-.06,.14,e+.02*s)
        dens=dens*(1-ear)
        if c.get('fringe'):dens=dens*smooth(7.72,7.56,y+.10*s+.16*(z>.9))*(1-.5*c.get('thin',0))
        mix(np.clip(dens*(.93+.12*s),0,.97),hc*(.62+.25*s[:,None]))
    if 'up' in S:          # shade that the features throw on each other
        u_=1-S['up'];k_=1-S['cav'];C=C*(1.05+.16*dark)*np.clip(1-.56*u_-.48*np.clip(k_-.10,0,1),.24,1)[:,None]**np.array([.86,1.04,1.08])
    # --- occlusion the geometry is too coarse for
    mul(smooth(6.30,6.00,y+.12*(ax-.3).clip(0)-.10*(1.0-z).clip(0))*smooth(.05,.40,z)*(z<1.45)*(1-.35*smooth(5.75,5.45,y))*.45,(.50,.44,.44));mul(gauss(y,6.16,.07)*gauss(ax,.30,.30)*(z>.6)*.35,(.75,.70,.70));mul(gauss(ax,0,.13)*gauss(y,6.80,.035)*(z>1.3)*.45,(.62,.56,.57))
    return C
def sheen(X):
    """where a face shines a little: forehead, bridge and tip of the nose, cheekbones, lower lip. 0 to 1"""
    ax=np.abs(X[:,0]);y=X[:,1];fr=X[:,2]>.95;return np.clip(gauss(y,7.74,.20)*gauss(ax,0,.42)*.85+gauss(ax,0,.10)*smooth(6.80,6.90,y)*smooth(7.55,7.35,y)+gauss(ax,.40,.12)*gauss(y,7.08,.07)*.5+gauss(ax,0,.16)*gauss(y,6.55,.035)*.9,0,1)*fr
def sculpt(X,c):
    """The planes of a skull that the smooth base lacks, as a height in metres on canonical points: brow ridge, root of the nose, the hollow above the lid, cheekbone and what lies under it,
    temples, wings of the nose, the furrow under the lip, chin, angle of the jaw, tendons and larynx of the neck. After the usual anthropometry: glabella 4 to 6 mm before the root of the nose, the nose's tip 20 mm"""
    ax=np.abs(X[:,0]);y,z=X[:,1],X[:,2];fr=smooth(.85,1.05,z);m=1. if c['sex']=='male' else .22;old=np.clip((c.get('years',30)-32)/38,0,1);G=gauss;f=c.get('face',{});full=f.get('cheek/*-cheek-volume-incr',0)+.6*f.get('neck/neck-double-incr',0)
    h=.0024*m*G(y,7.475,.060)*smooth(.06,.17,ax)*smooth(.60,.42,ax)+.0010*m*G(y,7.53,.07)*G(ax,0,.12)-.0019*G(y,7.345,.075)*G(ax,0,.075)
    h+=-.0017*G(y,7.405,.030)*G(ax,.30,.14)-.0014*G(ax,.165,.035)*G(y,7.31,.07)-.0010*(1+old)*line(ax,y,[(.19,7.205,.8),(.27,7.135,1),(.38,7.105,.5)],.024)
    h+=.0019*G(ax,.47,.13)*G(y,7.10,.07)-.0024*(.55+.45*m)*max(0,1-full)*G(ax,.52,.11)*G(y,6.79,.13)-.0016*G(ax,.60,.08)*G(y,7.60,.13)
    h+=-.0011*(.45+old)*line(ax,y,[(.215,6.95,.7),(.275,6.85,1),(.32,6.72,.8),(.335,6.62,.3)],.018)-.0013*line(ax,y,[(.178,6.985,.5),(.205,6.92,1),(.19,6.85,.8)],.013)+.0011*G(ax,.135,.035)*G(y,6.90,.040)
    h+=-.0008*G(ax,0,.020)*G(y,6.79,.035)+.0004*G(ax,.042,.014)*G(y,6.79,.035)-.0015*G(ax,0,.14)*G(y,6.445,.028)+.0007*G(ax,.02,.13)*G(y,6.56,.03)+.0006*np.exp(-((y-6.608)/.014)**2)*smooth(.27,.22,ax)*(z>1.33)
    h+=(.0005+.0013*m)*G(ax,.05,.10)*G(y,6.23,.08);h=h*fr
    h+=.0020*m*G(ax,.62,.09)*G(y,6.58,.11)*G(z,.62,.22)-.0010*m*G(y,6.33,.05)*smooth(.2,.4,ax)*smooth(.4,.6,z)
    nk=smooth(6.25,6.05,y)*(z>.2);h+=nk*(.0020*(.6+.4*m)*line(ax,y,[(.52,6.35,.6),(.36,6.0,1),(.17,5.62,1)],.055)+.0030*(m>.5)*G(ax,0,.07)*G(y,5.86,.075)*(z>.7))
    return h
def occluded(P,Fq,trees,up=True):
    """for each point of a fine mesh: how much of the light from above reaches it past brow, nose, lip, chin, hair and hat, and how open its nearest neighbourhood is (4 cm)"""
    N=normals(P,Fq);r=np.random.default_rng(4);D=[]
    for el in(22,42,62,82):
        n=max(3,int(12*math.cos(math.radians(el))))
        for j in range(n):a=2*math.pi*(j+.5*(el==42))/n;D.append([math.cos(math.radians(el))*math.sin(a),math.sin(math.radians(el)),math.cos(math.radians(el))*math.cos(a)])
    D=np.array(D);s=r.normal(size=(34,3));s/=np.linalg.norm(s,axis=1)[:,None];U=np.ones(len(P));C=np.ones(len(P));O=P+N*.0012
    def see(L,o,far):
        k=0
        for w,d in L:
            for t in trees:
                if t.ray_cast(o,d,far)[0] is not None:break
            else:k+=w
        return k
    for i in range(len(P)):
        o=tuple(O[i]);d=s*np.sign(s@N[i])[:,None];w=d@N[i];C[i]=see(list(zip(w,map(tuple,d))),o,.040)/w.sum()
        if up:w=D@N[i];g=w>.05;U[i]=see(list(zip(w[g],map(tuple,D[g]))),o,.30)/max(w[g].sum(),1e-6) if g.any() else .55
    return lap(U[:,None],Fq,1)[:,0],lap(C[:,None],Fq,1)[:,0]
def headpart(c,V,Wr):
    fb=[i for i in FACE['body'] if min(V0[v][1] for v in F[i])>4.75 and max(abs(V0[v][0]) for v in F[i])<1.75 and not(max(V0[v][1] for v in F[i])<5.5 and max(abs(V0[v][0]) for v in F[i])>1.5)]
    # nothing of the mouth cavity: drop faces that sit behind the lips
    def inside(i):
        q=V0[F[i]].mean(0);return abs(q[0])<.30 and 6.2<q[1]<7.05 and q[2]<np.interp(abs(q[0]),[0,.1,.2,.3],[1.44,1.42,1.36,1.28]) and q[2]>.3 and q[1]>6.45 and q[2]>.3
    fb=[i for i in fb if not inside(i) and not(VT[FT[i]][:,0].min()>.75 and VT[FT[i]][:,1].max()<.145)]
    if c.get('hijab'):fb=[i for i in fb if not(abs(V0[F[i]][:,0]).min()>.69 and 6.75<V0[F[i]][:,1].mean()<7.5 and V0[F[i]][:,2].mean()<.80)]          # the ears lie flat under the scarf
    fs=[F[i] for i in fb];ids,f2=sub(V,fs);X=V0[ids];P=V[ids];uv=[VT[FT[i]] for i in fb]
    # more texels for the face: pull uv outwards around the nose bridge
    cen=np.array([.840,1-.516])
    def warp(u):d=u-cen;r=np.linalg.norm(d,axis=1)[:,None]/.33;return cen+d*(2.3/(1+1.3*np.clip(r,0,1.6)))
    hd=np.array([u[:,0].min()>.62 and 1-u[:,1].max()<.86 and 1-u[:,1].min()>.15 for u in uv]);uv=[warp(u) if h else u for u,h in zip(uv,hd)]
    P=P+normals(P,f2)*(sculpt(X,c)*c['h']/1.72)[:,None]
    if c.get('beard',0)>.55:
        m=beardmask(X,None,c);Q=normals(P,f2);P=P+Q*(m*c.get('beardlen',.006)*(1+.35*vnoise(X,14)))[:,None]
    ax=np.abs(X[:,0]);keep=.25+.75*np.maximum.reduce([gauss(ax,.32,.20)*gauss(X[:,1],7.29,.12)*(X[:,2]>1.05),gauss(ax,0,.24)*gauss(X[:,1],6.90,.14)*(X[:,2]>1.2),gauss(ax,0,.32)*gauss(X[:,1],6.61,.13)*(X[:,2]>1.2)]);keep[(ax>.68)&(X[:,1]>6.8)&(X[:,1]<7.4)&(X[:,2]<.75)]=.62;keep[X[:,1]<6.1]=.1
    p=Part('head',P,f2,Wr[ids],lambda S:headpaint(S,c),{'X':X},uv,c.get('headtris',2620),2.6,keep=np.clip(keep,.02,1));p.idens=lambda ix:1. if np.ptp(p.lP[p.lF[ix].ravel()][:,1])>.19*c['h']/1.72 and p.lP[p.lF[ix].ravel()][:,1].max()>c['h']*.96 else .5;return p
def eyepaint(S,c):
    u,v=S['E'][:,0],S['E'][:,1];r=np.hypot(u,v);a=np.arctan2(v,u);iris=rgb(c['iris']);iris=(iris*.72+iris.mean()*.28)*(1-.38*smooth(.06,.16,iris.mean()));ri=.50;d=np.clip((.32-rgb(c['skin']).mean())/.25,0,1)
    C=np.tile(np.array([.47,.42,.395])*(1-.12*d),(len(u),1));C*=(1-.30*smooth(.55,1.0,np.abs(u))[:,None]*np.array([.4,1,1]));C*=1-.03*smooth(.4,.8,vnoise(np.c_[a*3,r*2,r*0],3))[:,None]*np.array([0,1,1])
    f=vnoise(np.c_[np.cos(a)*6,np.sin(a)*6,r*1.2],3.2);rr=r/ri;I=iris*(.80+.34*f[:,None]+.75*np.exp(-((rr-.55)/.2)**2)[:,None]);I*=(1-.72*smooth(.76,1.0,rr))[:,None]
    m=smooth(ri+.03,ri-.03,r)[:,None];C=C*(1-m)+I*m;p=smooth(.215,.165,r)[:,None];C=C*(1-p)+.004*p
    C*=(1-.34*smooth(.02,.45,v))[:,None]                                              # lid shadow on the upper half
    C+=(np.exp(-((u+.13)**2+(v-.13)**2)/.075**2)*.85+np.exp(-((u-.12)**2+(v+.16)**2)/.09**2)*.03)[:,None]   # window glint
    return C
def eyeparts(c,V):
    o=[];look=c.get('gaze',(0,-3))
    for k,b,sg in(('helper-l-eye','eye.L',1),('helper-r-eye','eye.R',-1)):
        fs=[F[i] for i in FACE[k]];ids,f2=sub(V,fs);P=V[ids];cc=(P.max(0)+P.min(0))/2;d=P-cc;R=np.median(np.linalg.norm(d,axis=1))
        n=10;rings=[0,.24,.55,.85,1.12];Q=[[0,0,R*1.02]];E=[[0,0]];FF=[]
        for t in rings[1:]:
            for j in range(n):a=2*math.pi*j/n;Q.append([math.sin(t)*math.cos(a)*R,math.sin(t)*math.sin(a)*R,math.cos(t)*R*(1.02 if t<.5 else 1)]);E.append([t*math.cos(a),t*math.sin(a)])
        for j in range(n):FF.append([0,1+j,1+(j+1)%n])
        for q in range(len(rings)-2):
            for j in range(n):a,b2=1+q*n+j,1+q*n+(j+1)%n;FF.append([a,a+n,b2+n,b2])
        g=rot((0,1,0),look[0]-sg*1.2)@rot((1,0,0),-look[1]);Q=np.array(Q)@g.T+cc;E=np.array(E);uv=[E[f]*.013 for f in FF];p=Part('eye'+str(sg),Q,FF,one(len(Q),'head' if c.get('stroller') else 'eyes'),lambda S:eyepaint(S,c),{'E':E},uv,None,1.9,snap=False);p.ao=.30;p.aof=.62;p.R=R;p.c=cc;o.append(p)
    return o
def bodyskin(S,c):
    X=S['X'];C,L=skinbase(X,c,1);kn=S.get('kn')
    if kn is not None:
        C=C*(1+kn[:,None]*np.array([.0,-.22,-.24]));n=S['nail'];C=C*(1-n[:,None]*.65)+(rgb(c['nails']) if c.get('nails') else rgb(c['skin'])*np.array([1.14,.92,.90])+.06)*n[:,None]*.65
        dk=np.clip((.32-L)/.25,0,1);pl=np.clip(S['palm'],0,1)[:,None];C=C*(1-pl*.7)+(rgb(c['skin'])*(1+.9*dk)+np.array([.05,.01,.01])*(1-.5*dk))*pl*.7
        if 'cav' in S:C=C*(1.03+.16*np.clip((.32-L)/.25,0,1))*np.clip(1-.85*np.clip(.92-S['cav'],0,1),.25,1)[:,None]**np.array([.80,1.05,1.08])
    return C
def handparts(c,V,VP,Wr,Rh,sleeve=1.):
    o=[]
    for s,sg in(('L',1),('R',-1)):
        el=V0[SK['joints'][f'lowerarm01.{s}____head']].mean(0);wr=V0[SK['joints'][f'wrist.{s}____head']].mean(0);sh=V0[SK['joints'][f'upperarm01.{s}____head']].mean(0)
        u=unit(wr-el);u2=unit(el-sh);cut=-.42 if sleeve>.9 else -9
        def ok(i):
            p=V0[F[i]].mean(0)
            if p[0]*sg<1.7 or p[1]<.2:return False
            t=(p-wr)@u
            if sleeve>.9:return t>cut
            return (p-sh)@u2>np.linalg.norm(el-sh)*(sleeve*2-.12) if sleeve<.5 else t>-np.linalg.norm(wr-el)*(1-(sleeve-.5)*2+.05)
        fb=[i for i in FACE['body'] if ok(i)];ids,f2=sub(V,[F[i] for i in fb]);X=V0[ids];kn=np.zeros(len(ids));nail=np.zeros(len(ids));m=lambda b,e:V0[SK['joints'][f'{b}.{s}____{e}']].mean(0)
        f_=unit(m('finger3-1','head')-wr);n=unit(np.cross(f_,m('finger2-1','head')-m('finger5-1','head')))*sg;BN=normals(V0[ids],f2);dor=-(BN@n)
        for i in range(1,6):
            a,b=m(f'finger{i}-3','head'),m(f'finger{i}-3','tail');L=np.linalg.norm(b-a);w=(b-a)/L;t=(X-a)@w/L;d=np.linalg.norm(X-a-np.clip(t,0,1)[:,None]*(b-a),axis=1);dd=dor if i>1 else -(BN@unit(np.cross(w,np.cross(n+f_*0,w))*.6+unit(m('finger2-1','head')-m('finger1-1','head'))*-.0));nail=np.maximum(nail,smooth(.42,.55,t)*smooth(1.15,1.02,t)*smooth(.55,.8,dd)*(d<.12))
            for j in(1,2,3):k=m(f'finger{i}-{j}','head');kn=np.maximum(kn,np.exp(-(np.linalg.norm(X-k,axis=1)/.11)**2)*np.clip(dor+.3,0,1))
        HP=VP[ids];HP=HP+normals(HP,f2)*(kn*.0010-nail*.0003)[:,None];o.append(Part('hand'+s,HP,f2,Wr[ids],lambda S:bodyskin(S,c),{'X':X,'kn':kn,'nail':nail,'palm':smooth(.2,.7,-dor)},[VT[FT[i]] for i in fb],480 if sleeve>.9 else 620,1.8));o[-1].fold=.9
    return o
def legpart(c,VP,Wr,lo,hi):
    fb=[i for i in FACE['body'] if lo<V0[F[i]][:,1].mean()<hi and abs(V0[F[i]][:,0].mean())<2.4];ids,f2=sub(VP,[F[i] for i in fb]);A={'X':V0[ids]}
    def pt(S):
        b=c['bottom']
        if b.get('tights'):C=np.tile(rgb(b['tights']),(len(S['P']),1))*(1+.08*vnoise(S['P'],900))[:,None]
        else:C=bodyskin(S,c)
        if b.get('sock'):m=S['X'][:,1]<b['sock'];C[m]=rgb(b.get('sockc','#e8e6e0'))*(1+.12*np.sin(S['P'][m,1]*2500))[:,None]
        return C
    return Part('legs',VP[ids],f2,Wr[ids],pt,A,[VT[FT[i]] for i in fb],520,.6)
