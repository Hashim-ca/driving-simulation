"""Pedestrians part 3: hair, lashes, hats, glasses. Hair = scalp painted by pface + a solid shell with real volume that thins to nothing at the
hairline + hanging sheets for long hair + alpha-cut strand cards that break up every edge."""
from people import *
import pface
from pcloth import Mesh,ribbon,blob,turnin,smoothpath,bvh,onsurf
# One picture of strands for everybody. Across it the strands repeat, so the hair on the head can go round as often as it likes (REP times); down it lie three bands: straight hair from
# root to tip, curls, and four single locks for the cards. Greys with a linear mean of GREY where there is hair: the colour comes with the points
SW,SH,REP,GREY,TURN=512,640,8,.42,.085                  # TURN: metres that one picture's width covers on the head
BAND={'hair':(0.,.4),'curl':(.4,.6),'lock':(.6,1.)};TILE={'dense':(0,.25),'wisp':(.25,.5),'curl':(.5,.75),'lash':(.75,1.)}
def strandtex(fn):
    S=3;W=SW*S;r=np.random.default_rng(5)
    def draw(L,A,p,g,wv,x0=0,x1=W,wrap=True):
        q=np.round(p*8).astype(np.int32);n=len(q)
        for d in((-W,0,W) if wrap else (0,)):
            o=q+[d*8,0]
            if o[:,0].max()<0 or o[:,0].min()>L.shape[1]*8:continue
            for i in range(n-1):
                w=max(1,int(round(wv[i])));cv2.line(L,tuple(map(int,o[i])),tuple(map(int,o[i+1])),float(g[i]),w,cv2.LINE_AA,3);cv2.line(A,tuple(map(int,o[i])),tuple(map(int,o[i+1])),1.,w,cv2.LINE_AA,3)
    out=np.zeros((SH*S,W),'f4')+.5;al=np.zeros((SH*S,W),'f4')
    # straight hair: strands lie over each other in locks a few millimetres wide, lighter on their backs, dark between them
    y0,y1=0,int(SH*.4)*S;h=y1-y0;L=np.full((h,W),.42,'f4');A=np.zeros((h,W),'f4');m=74;loc=(np.arange(m)+r.uniform(-.38,.38,m))/m*W;lg=r.normal(0,.032,m);lb=r.normal(0,3.2*S,m);ph=r.uniform(0,6.28,m)
    def lock(k,t):return loc[k]+lb[k]*np.sin(t*2.2+ph[k])
    for ps in range(3):
        for i in range(620):
            k=r.integers(0,m);t=np.linspace(0,1,22);a0=r.uniform(0,.10)**1.0 if ps<2 else r.uniform(0,.7);a1=r.uniform(.84,1.) if ps<2 else min(1,a0+r.uniform(.15,.5));y=(a0+(a1-a0)*t)*h;u=y/h;off=r.normal(0,W/m*.62);x=lock(k,u)+off*(1-.45*np.clip((u-.72)/.28,0,1)**1.5)+r.normal(0,2.2*S)*np.sin(u*r.uniform(2,5)+r.uniform(0,6))
            g=.62+lg[k]+r.normal(0,.05)-.10*min(1,abs(off)/(W/m))+.035*ps;draw(L,A,np.c_[x,y],np.clip(g*(1+.06*np.sin(u*3+ph[k])),.25,1),np.full(22,r.uniform(1.6,3.0)*S)*np.clip(np.minimum(t/.05,(1-t)/.12)+.25,.25,1))
    u=np.arange(h)/h;solid=(np.clip((u-.10)/.04,0,1)*np.clip((.82-u)/.05,0,1))[:,None];A=np.maximum(A,solid);out[y0:y1]=L;al[y0:y1]=A
    # curls: small springs in every direction
    y0,y1=y1,int(SH*.6)*S;h=y1-y0;L=np.full((h,W),.36,'f4');A=np.zeros((h,W),'f4')
    for ps in range(2):
        for i in range(900):
            x,y=r.uniform(0,W),r.uniform(.02,.98)*h;ln=r.uniform(12,26)*S;a=r.uniform(0,6.28);am=r.uniform(1.8,3.6)*S;t=np.linspace(-.5,.5,20);f=ln/(am*4.6);w_=np.sin(t*6.28*f+r.uniform(0,6));b_=r.normal()*5*S*(t*t);d=np.array([math.cos(a),math.sin(a)]);n_=np.array([-d[1],d[0]]);p=np.array([x,y])+d*(t*ln)[:,None]+n_*(w_*am+b_)[:,None];p[:,1]=np.clip(p[:,1],1*S,h-1*S);g=.52+r.normal(0,.05)+.10*ps+.09*w_;draw(L,A,p,np.clip(g,.2,1),np.full(20,r.uniform(1.2,1.9)*S))
    u=np.arange(h)/h;A=np.maximum(A,(np.clip((u-.16)/.05,0,1)*np.clip((.84-u)/.05,0,1))[:,None]);out[y0:y1]=L;al[y0:y1]=A
    # locks for the cards, root at the top
    y0,y1=y1,SH*S;h=y1-y0;tw=W//4
    for k,(n,wd,am,ln) in enumerate(((120,2.2,3,(.62,1.)),(44,2.0,9,(.5,1.)),(70,2.0,13,(.5,.98)),(15,5.5,0,(.55,.98)))):
        L=np.full((h,tw),.5,'f4');A=np.zeros((h,tw),'f4');mid=r.uniform(.25,.75,7)*tw
        for i in range(n):
            t=np.linspace(0,1,26);c=mid[r.integers(0,7)];x0=np.clip(r.normal(c,tw*.15),.08*tw,.92*tw) if k!=3 else (i+.5)/n*tw;ln_=r.uniform(*ln)*h*.985;y_=(r.uniform(0,.14)*h if k<3 else 0);bend=r.normal()*am*S;x=x0+bend*t**2+(c-x0)*(.62 if k<2 else .2)*t**2
            if k==2:x=x+np.sin(t*r.uniform(16,24)+r.uniform(0,6))*tw*.085
            if k==3:x=x0+(x0-tw/2)*.35*t
            g=np.clip(r.normal(.62,.085)-.10*abs(x0-c)/(tw*.2),.3,1.);draw(L,A,np.c_[np.clip(x,3*S,tw-3*S),y_+t*(ln_-y_)],np.full(26,g),np.maximum(1,wd*S*(1-t**3*.75)),wrap=False)
        out[y0:y1,k*tw:(k+1)*tw]=L;al[y0:y1,k*tw:(k+1)*tw]=A
    im=cv2.resize(out,(SW,SH),interpolation=cv2.INTER_AREA);a=np.clip(cv2.resize(al,(SW,SH),interpolation=cv2.INTER_AREA)*1.1,0,1);lin=rgb1(im);lin*=GREY/(lin[a>.6].mean());im=srgb(np.clip(lin,0,1))
    # where there is no hair the grey of the nearest strand, or the edges would pale from afar
    _,ix=__import__('scipy.ndimage',fromlist=['x']).distance_transform_edt(a<.5,return_indices=True);im=np.where(a<.5,im[ix[0],ix[1]],im)
    from PIL import Image
    Image.merge('LA',(Image.fromarray((im*255+.5).astype('u1')),Image.fromarray((a*255+.5).astype('u1')))).save(fn,optimize=True)
def rgb1(x):return np.where(x<=.04045,x/12.92,((x+.055)/1.055)**2.4)
def hue(c,k='hair'):return rgb(c[k])*.84+.0022                 # even black hair throws a little light back
ROUND=6          # times the picture goes round the head
def whorl(P,pole):
    """how far round the head, in metres, for strands that all come from one spot (the crown), from a parting, or run together to where the hair is tied: the only way to lay them on a
    round thing without places where they turn in rings"""
    cen,ax,L=pole;ax=ax/np.linalg.norm(ax);ex=np.array([1.,0,0]);ex=ex-ax*(ex@ax);ex/=np.linalg.norm(ex);ef=np.cross(ex,ax);q=P-cen;x=q@ex;f=q@ef;g=np.clip(f,-L,L);R=.081
    u=np.where(x<0,-1.,1.)*(R*np.arctan2(np.abs(x),f-g)+L-g);return u*ROUND*TURN/(2*(math.pi*R+2*L))+ROUND*TURN/2
def comb(p,D,e,Np=None,curl=0,ends=None,seed=0,span=.16,pole=None):
    """lays the strands on a piece of hair: u goes round the head and v along the flow D, as evenly as the shape allows (least squares over the edges). e: distance to the hairline in
    decimetres, there the strands begin or end and the skin shows between them. Sets p.luv, for the picture above"""
    from scipy.sparse import coo_matrix;from scipy.sparse.linalg import lsqr
    P,Fq=p.lP,np.asarray(p.lF);n=len(P);FL=[list(f) for f in Fq];N=unit_rows(lap(p.lN,FL,6));D=lap(D,FL,30);D=D-N*(D*N).sum(1)[:,None];D/=np.linalg.norm(D,axis=1)[:,None]+1e-9;S=np.cross(N,D);key=np.unique(np.round(P,6),axis=0,return_inverse=True)[1].ravel();E=np.unique(np.sort(np.concatenate([Fq[:,[0,1]],Fq[:,[1,2]],Fq[:,[2,0]]]),1),axis=0);m=len(E);d=P[E[:,1]]-P[E[:,0]];ag=(D[E[:,0]]*D[E[:,1]]).sum(1);w=np.clip(ag,.02,1)**2/(np.linalg.norm(d,axis=1)+1e-4)
    Q=coo_matrix((np.r_[-w,w,np.full(n,1e-3)],(np.r_[np.arange(m),np.arange(m),m+np.arange(n)],np.r_[E[:,0],E[:,1],np.arange(n)])),shape=(m+n,n)).tocsr();fit=lambda T:lsqr(Q,np.r_[w*(d*(T[E[:,0]]+T[E[:,1]])).sum(1)*.5,np.zeros(n)],iter_lim=400)[0];u,v=fit(S) if pole is None else whorl(P,pole),fit(D)
    b0,b1=BAND['curl' if curl else 'hair'];rg=max(span,np.percentile(v,98)-np.percentile(v,2));vt=.17+.61*np.clip((v-np.percentile(v,2))/rg,0,1);ge=np.zeros(n);cnt=np.zeros(n)
    for a,b,s in((E[:,0],E[:,1],1),(E[:,1],E[:,0],1)):np.add.at(ge,a,(e[b]-e[a])*((P[b]-P[a])*D[a]).sum(1));np.add.at(cnt,a,1)
    end=(ge<0) if ends is None else ends if isinstance(ends,np.ndarray) else np.full(n,ends);k=np.clip(e/((.30 if pole is not None else .16) if not curl else .22),0,1)**.8;k2=np.clip(e/.62,0,1)**.7 if pole is not None else k;vt=np.where(end,np.maximum(vt,1-.24*k2),np.minimum(vt,.015+.17*k if pole is None else np.interp(k,[0,.6,1],[.003,.042,.19]))) if not(np.isscalar(ends) and ends==9) else vt          # at the hairline single hairs, then more of them
    if curl:vt=.2+.6*(np.sin(v/.011*0+0)*0+np.abs(np.mod(v/.034+seed*.37,2)-1));vt=np.where(k<1,np.minimum(vt,.02+.2*k),vt)
    L=np.zeros((len(Fq),3,2));T=TURN*(1.5 if curl else 1)
    for i,t in enumerate(Fq):
        if pole is not None and np.ptp(u[t])>.5*ROUND*TURN:u_=u[t].copy();u_[u_<u_.max()-.5*ROUND*TURN]+=ROUND*TURN;L[i,:,0]=u_;continue
        c=P[t].mean(0);j=np.argmin(((P[t]-c)**2).sum(1));q=u[t];ex=u[t[j]]+((P[t]-P[t[j]])*S[t[j]]).sum(1)
        if np.abs(q-ex).max()>(.045+2.*np.ptp(ex) if pole is None else .06):q=ex          # where two flows meet the picture is cut, not smeared
        L[i,:,0]=q
    T=TURN if pole is not None else T;L[:,:,0]=L[:,:,0]/T;L[:,:,0]-=np.floor(L[:,:,0].min()) if len(L) else 0;mx=L[:,:,0].max()
    if mx>REP:L[:,:,0]-=np.maximum(0,np.floor(L[:,:,0].min(1)-(REP-3)))[:,None]*1.;L[:,:,0]=np.clip(L[:,:,0],0,REP)
    L[:,:,0]/=REP;L[:,:,1]=b0+.004+(b1-b0-.008)*vt[Fq];p.luv=L;p.vt=vt;return p
def strandy(c,p,D,e,pt=0,curl=0,ends=None,span=.16,shade=None,pole=None):
    """turns a painted piece of hair into one that wears the strands"""
    lowpoly(p);q,ix=cKDTree(p.P).query(p.lP,k=3);w=1/(q+1e-4)**2;w/=w.sum(1)[:,None];at=lambda x:(np.asarray(x,float)[ix]*(w if np.ndim(x)==1 else w[:,:,None])).sum(1);e_=at(e);p.lN=unit_rows(p.lN*.25+unit_rows(lap(p.lN,p.lF.tolist(),10))) if curl else p.lN;comb(p,at(D),e_,curl=curl,ends=at(ends)>.5 if isinstance(ends,np.ndarray) else ends,seed=int(c['n'][1:]),span=span,pole=pole);hc=hue(c);m=1+.10*vnoise(p.lP,60)+.10*vnoise(p.lP+3,24)
    C=np.tile(hc,(len(p.lP),1))
    if c.get('hair2'):k=np.clip(c.get('mix2',.5)*(1+.9*vnoise(p.lP*np.array([1,.3,1]),70)),0,1)[:,None];C=C*(1-k)+hue(c,'hair2')*k
    if c.get('roots') and 'rt' in p.A:k=at(p.A['rt'])[:,None];C=C*(1-k)+hue(c,'roots')*k
    s=1-.42*at(np.broadcast_to(pt,(len(p.P),)));s=s*(.80+.20*smooth(0,.5,e_))
    if shade is not None:s=s*at(shade)
    p.lc=np.clip(C*(m*s)[:,None]/GREY,0,1);p.mat=1;return p
class Head:
    def __init__(s,c,VP):
        s.c=c;s.k=c['h']/1.67;fb=[F[i] for i in FACE['body'] if V0[F[i]][:,1].min()>5.6];s.ids,s.F=sub(VP,fb);s.P=VP[s.ids];s.X=V0[s.ids];s.N=normals(s.P,s.F);s.t=bvh(s.P,s.F);s.kd=cKDTree(s.X);top=s.P[s.X[:,1]>7.4];s.cen=np.array([0,s.at((0,7.45,1.4))[1],(top[:,2].max()+top[:,2].min())/2-.004])
    def at(s,x):
        d,i=s.kd.query(np.array(x,float),k=4);w=1/(d+1e-3)**2;return (s.P[i]*w[:,None]).sum(0)/w.sum()
def cards(H,recs,col,name,wt,rng,var=.10):
    """recs: (points (k,3), normals (k,3), width, tile). flat ribbons with strand alpha"""
    P=[];Fc=[];U=[];N=[];C=[]
    for pts,ns,wd,tile in recs:
        pts=np.asarray(pts);ns=np.asarray(ns);k=len(pts);T=np.gradient(pts,axis=0);T/=np.linalg.norm(T,axis=1)[:,None]+1e-9;S=np.cross(ns,T);S/=np.linalg.norm(S,axis=1)[:,None]+1e-9;n=len(P);u0,u1=TILE[tile];u0=(u0+.004)/REP;u1=(u1-.004)/REP
        if rng.random()<.5:u0,u1=u1,u0
        wv=np.broadcast_to(wd,(k,));g=1+rng.normal()*var
        for i in range(k):
            for q,u in((-.5,u0),(.5,u1)):P.append(pts[i]+S[i]*q*wv[i]);U.append((u,.605+.39*i/(k-1)));N.append(ns[i]);C.append(col*g*(.92+.16*i/(k-1))/GREY)
        for i in range(k-1):a=n+2*i;Fc+=[(a,a+3,a+1),(a,a+2,a+3)]
    p=Part(name,P,[list(f) for f in Fc],None,mat=1);p.lP=np.array(P);p.lF=np.array(Fc);p.luv=np.array(U)[p.lF];N=np.array(N);p.lN=N/(np.linalg.norm(N,axis=1)[:,None]+1e-9);p.lc=np.clip(np.array(C),0,1);p.lw=wt(p.lP);p.w=p.lw;return p
def lashes(c,H):
    """upper lashes: a thin alpha strip that follows the lid edge"""
    R=[];st=c.get('lash',.6 if c['sex']=='female' else .3)
    for sg in(1,-1):
        rt=np.array([H.at((sg*x,y,1.45)) for x,y in((.215,7.285),(.26,7.325),(.32,7.335),(.38,7.325),(.43,7.300),(.455,7.285))]);rt=smoothpath(rt,1);L=.0016+.0040*st;P=[];
        out=np.array([[sg*(-.25+.9*t),.75+.25*t,1.] for t in np.linspace(0,1,6)]);out/=np.linalg.norm(out,axis=1)[:,None];R.append((rt-out*.0006,rt+out*(L*np.array([.5,.8,1,1.05,1.1,.9]))[:,None]))
    P=[];Fc=[];U=[];N=[]
    for a,b in R:
        n=len(P)
        for i in range(6):P+=[a[i],b[i]];U+=[((.755+.24*i/5)/REP,.61),((.755+.24*i/5)/REP,.92)];N+=[[0,.5,.8]]*2
        for i in range(5):q=n+2*i;Fc+=[(q,q+2,q+3),(q,q+3,q+1)]
    p=Part('lash',P,[list(f) for f in Fc],None,mat=1);p.lP=np.array(P);p.lF=np.array(Fc);p.luv=np.array(U)[p.lF];p.lN=np.array(N,float);p.lc=np.tile(np.minimum(rgb(c['hair'])*.4,.03)+.008,(len(P),1));p.lw=one(len(P),('head',.35),('lids',.65));p.w=p.lw;return p
def flow(st,H,P,X,N):
    """combing direction on the head"""
    n=len(P);D=np.zeros((n,3));x=X[:,0];top=smooth(7.75,8.15,X[:,1]);sd=np.sign(x+1e-6);down=np.array([0,-1.,0])
    if st=='side':px=.30;s=np.where(x>px,1.,-1.);D=np.c_[s*1.,np.zeros(n),np.full(n,.35)]*top[:,None]+np.c_[sd*.1,np.full(n,-1.),np.full(n,-.45)]*(1-top)[:,None]
    elif st=='fwd':D=np.c_[-x*.3,np.zeros(n),np.ones(n)]*top[:,None]+np.c_[0*x,np.full(n,-1.),np.where(X[:,2]>.6,.25,-.2)]*(1-top)[:,None]
    elif st=='back':D=np.c_[x*.25,np.full(n,.0),-np.ones(n)]*top[:,None]+np.c_[0*x,np.full(n,-.55),-np.ones(n)]*(1-top)[:,None]
    elif st=='part':D=np.c_[np.where(x>H.part,1.,-1.),np.full(n,-.25),np.full(n,-.10)]*top[:,None]+np.c_[0*x,np.full(n,-1.),np.full(n,-.25)]*(1-top)[:,None]
    elif st=='tie':D=H.tie-P
    elif st=='out':D=N+np.c_[np.sin(P[:,1]*300),np.cos(P[:,0]*300),np.sin(P[:,2]*300)]*.6;return D/np.linalg.norm(D,axis=1)[:,None]
    D=D-N*(D*N).sum(1)[:,None];return D/(np.linalg.norm(D,axis=1)[:,None]+1e-9)
STY={ # comb, volume in mm: top, front, side, back; edge = distance over which it thins out (dm); curl
 'short':dict(comb='side',top=17,front=25,side=5,back=8,edge=.55,card='dense',n=62,len=.034),
 'crop':dict(comb='fwd',top=14,front=15,side=3.5,back=6,edge=.5,card='wisp',n=56,len=.026),
 'slick':dict(comb='back',top=14,front=17,side=5,back=9,edge=.5,card='dense',n=70,len=.045),
 'thin':dict(comb='back',top=5,front=4,side=6,back=8,edge=.6,card='wisp',n=60,len=.028),
 'coils':dict(comb='out',top=17,front=12,side=2.5,back=5,edge=.5,card='curl',n=70,len=.013,curl=1),
 'pixie':dict(comb='side',top=20,front=24,side=10,back=13,edge=.5,card='dense',n=78,len=.050),
 'mid':dict(comb='part',top=20,front=19,side=15,back=21,edge=.45,card='dense',n=84,len=.062),          # to the ears, parted near the middle
 'fringe':dict(comb='fwd',top=20,front=26,side=6,back=9,edge=.40,card='dense',n=84,len=.052),          # combed forward over the forehead
 'mop':dict(comb='out',top=30,front=26,side=6,back=10,edge=.45,card='curl',n=96,len=.024,curl=1),          # curls on top, short at the sides
 'buzz':None,'bald':None,
 'long':dict(comb='part',top=12,front=8,side=11,back=14,edge=.45,card='dense',n=44,len=.06,sheet=dict(len=.30,phi=66,clear=.013,th=.013,tuck=.10)),
 'wavy':dict(comb='part',top=15,front=11,side=15,back=17,edge=.45,card='wisp',n=44,len=.06,sheet=dict(len=.20,phi=66,clear=.018,th=.016,tuck=.12,wave=.006)),
 'curly':dict(comb='part',top=22,front=17,side=22,back=24,edge=.5,card='wisp',n=60,len=.06,sheet=dict(len=.19,phi=62,clear=.026,th=.020,tuck=.10,wave=.013)),
 'bob':dict(comb='part',top=15,front=12,side=15,back=18,edge=.45,card='dense',n=44,len=.06,sheet=dict(len=.115,phi=60,clear=.014,th=.013,tuck=.32)),
 'pony':dict(comb='tie',top=7,front=5,side=5,back=7,edge=.5,card='dense',n=26,len=.045),
 'bun':dict(comb='tie',top=8,front=6,side=6,back=8,edge=.5,card='wisp',n=44,len=.04)}
def hairpaint(S,c,curl=0,H=None):
    P=S['P'];D=S['D'];D=D/(np.linalg.norm(D,axis=1)[:,None]+1e-9);hc=rgb(c['hair']);k=c.get('hairvar',1.)
    if curl:
        a=vnoise(P+.004*np.stack([vnoise(P+i*3.,160) for i in range(3)],-1),230);b=vnoise(P+1.7,520);s=1.1*a+.5*b;m=1.15+.95*s
    else:
        a=strands(P,D,300,.035,9);b=strands(P+1.3,D,120,.055,9);e=strands(P+2.9,D,520,.025,7);m=1+k*(.42*a+.34*b+.26*e)
    hl=np.exp(-((S['N'][:,1]-.62)/.22)**2)*.28*(1-.7*min(curl,1));C=hc*np.clip(m+hl,.25,2.4)[:,None]
    if c.get('hair2'):q=smooth(.05,.6,strands(P+5,D,300,.05,9))*c.get('mix2',.5);C=C*(1-q[:,None])+rgb(c['hair2'])*np.clip(m,.4,1.8)[:,None]*q[:,None]
    if c.get('roots'):q=S['rt'];C=C*(1-q[:,None])+rgb(c['roots'])*np.clip(m,.4,1.8)[:,None]*q[:,None]
    pt=S.get('pt')
    if pt is not None:C=C*(1-.55*pt[:,None])
    return C*(.62+.38*smooth(0,.35,S['e']))[:,None]
def hairparts(c,VP,parts):
    H=Head(c,VP);out=[];st=c['style'];Y=STY[st];rng=np.random.default_rng(int(c['n'][1:])*7+1);k=H.k;hat=c.get('hat');Y=dict(Y,**c.get('hairset',{})) if Y else None;H.part=c.get('part',.02);curl=Y.get('curl',0) if Y else 0
    H.tie=H.cen+np.array([0,.050 if st=='bun' else -.012 if hat else .035,-.098 if st=='bun' else -.100])*k if st in('pony','bun') else None;hwt=lambda P:one(len(P),'head');recs=[];hatY=None
    if hat:hatY={'cap':7.60,'beanie':7.62,'helmet':7.66,'bike':7.72,'skull':7.66}[hat['kind']]
    hl=pface.hairline(c)
    if Y:
        m=Mesh([list(f) for f in H.F],{'X':H.X.copy(),'P':H.P.copy()});m.clip(m.A['X'][:,1]-7.0+.75*(m.A['X'][:,2]<.35));m.subdivide();X=m.A['X'];ear=(np.abs(X[:,0])>.70)&(X[:,1]<7.36)&(X[:,2]>.25)&(X[:,2]<.72);e=X[:,1]-hl(X);e=np.minimum(e,(np.sqrt(((X[:,1]-7.08)/.27)**2+((X[:,2]-.49)/.225)**2)-1)*.25+1.4*smooth(.715,.665,np.abs(X[:,0])));m.A['e']=e;m.clip(e-.0+.02*vnoise(X,8))
        fs=[f for f in m.F if (m.A['P'][f].mean(0)-H.cen)@np.cross(m.A['P'][f[1]]-m.A['P'][f[0]],m.A['P'][f[2]]-m.A['P'][f[0]])>0];m.F=fs;m.compact();X=m.A['X'];P=m.A['P'];N=normals(P,m.F);N=lap(N,m.F,3);N/=np.linalg.norm(N,axis=1)[:,None];e=np.clip(m.A['e'],0,9)
        z=X[:,2];tp=smooth(7.75,8.12,X[:,1]);fr=smooth(.75,1.25,z)*tp;bk=smooth(.35,-.1,z)*(1-tp);v=Y['side']*(1-tp)*(1-bk)+Y['back']*bk+Y['top']*tp*(1-fr)+Y['front']*fr;v=v*(.55+.45*smooth(.0,1.,e)) if 0 else v
        fade=smooth(0,Y['edge'],e)**.75;D=flow(Y['comb'],H,P,X,N);cl=strands(P,D,95,.05,7) if not curl else 1.2*vnoise(P,75)+.7*vnoise(P,170);disp=(v*fade*(1+(.20 if not curl else .24)*cl)*c.get('vol',.82 if not curl else 1.)+.8*np.minimum(1,e*12)-.6)*1e-3
        pt=np.zeros(len(P))
        if Y['comb']=='part':pt=np.exp(-((X[:,0]-H.part)/.028)**2)*smooth(7.9,8.05,X[:,1])*smooth(-.1,.3,z);disp-=pt*.006
        if Y['comb']=='side' and st=='short':pt=np.exp(-((X[:,0]-.30)/.022)**2)*smooth(7.95,8.1,X[:,1])*smooth(.4,.7,z)*.8;disp-=pt*.005
        if hatY:disp=np.where(X[:,1]>hatY-.10,np.minimum(disp,.002),disp*(1-.5*smooth(hatY-.5,hatY,X[:,1])))
        Q=P+N*disp[:,None];sheet=Y.get('sheet');
        if hatY:keep=[f for f in m.F if X[f][:,1].min()<hatY+.12];m.F=keep
        A={'X':X,'D':D,'e':e,'pt':pt,'rt':smooth(.9,.1,e)*0+pt}
        p=Part('hair',Q,m.F,one(len(Q),'head'),None,A,None,(760 if not sheet else 560),1.5)
        pole=(H.cen,H.tie-H.cen,0.) if H.tie is not None else (H.cen,np.array([0,-.4,-1.]),0.) if Y['comb']=='back' else (H.cen+np.array([H.at((H.part if Y['comb']=='part' else .12,8.2,.7))[0],0,0]),np.array([0,1.,-.22]),.040*k if Y['comb']=='part' else .012*k)
        if m.F:out.append(strandy(c,p,D,e,pt,curl,pole=None if curl else pole))
        SN=normals(Q,m.F)
        # cards on the shell and at the hairline
        cand=np.nonzero((e>.03)&((X[:,1]<hatY-.12) if hatY else True))[0];n=0 if curl and Y['top']>30 else int(Y['n']*(0.8 if hatY else 1.5 if not sheet else 1.0)*(1.4 if curl else 1));front=cand[(e[cand]<.45)&(z[cand]>.55)]
        pick=[]
        if len(cand):
            pick=list(rng.choice(cand,min(n,len(cand)),replace=False))
            if len(front) and not hatY:pick+=list(rng.choice(front,min(int(n*.40),len(front)),replace=False))
        T=bvh(Q,m.F) if m.F else None
        for i in pick:
            L=Y['len']*rng.uniform(.7,1.25)*k*(.55 if (1-tp[i])>.5 and st in('short','crop','coils','slick') else 1);d=D[i]+rng.normal(size=3)*(.11 if not curl else .7);p0=Q[i]-SN[i]*.0020;pts=[p0];nn=[SN[i]];lift=rng.uniform(.0003,.0012)+(.004 if curl else 0)-(.0004 if Y['comb']=='tie' else 0)
            for j in range(3):
                d=d/np.linalg.norm(d);q=pts[-1]+d*L/3;l,nr,_,_=T.find_nearest(tuple(q));l=np.array(l);nr=np.array(nr);h=lift*(1.,1.35,.75)[j];q2=l+nr*max(h,min((q-l)@nr,h+.004)) if np.linalg.norm(q-l)<.03 and not(curl and st=='coils') else q
                if e[i]<.45 and z[i]>.8 and Y['comb'] in('side','fwd') :q2=q2+nr*.0007*(j+1)
                pts.append(q2);nn.append(unit(nr+SN[i]*.3));d=pts[-1]-pts[-2]+D[i]*.0
            recs.append((np.array(pts),np.array(nn),(.0105 if not curl else .017)*k*rng.uniform(.75,1.3)*np.array([.8,1,.8,.35]),Y['card'] if rng.random()<.75 else('wisp' if not curl else 'curl')))
        if sheet:out+=sheetparts(c,H,Q,m.F,sheet,parts,recs,rng,curl)
    if st in('pony','bun'):
        t=H.tie
        if st=='bun':
            P,FF,U=blob(t+np.array([0,.008,-.012]),np.array([.074,.070,.062])*k*c.get('bunk',1.),np.eye(3),14,9,1.);P=P+unit_rows(P-t)*(.004*np.sin(np.arctan2(P[:,1]-t[1],P[:,0])*3+U[:,2]*5))[:,None];d=P-t;D=np.cross(d,[0,.3,1.])+d*.2
            p=Part('bun',P,FF,one(len(P),'head'),None,{},None,None,.8);out.append(strandy(c,p,D,np.full(len(P),.6),0,curl,9,.2,.72+.28*smooth(-1,1,P@np.array([0,30.,-10.])-(t@np.array([0,30.,-10.])))))
            for _ in range(12):a=rng.uniform(0,6.28);d0=np.array([math.cos(a),math.sin(a),rng.uniform(-.9,.1)]);d0/=np.linalg.norm(d0);q=t+d0*.034*k;s=np.cross(d0,[0,0,1.]);s/=np.linalg.norm(s);recs.append((np.array([q,q+s*.016+d0*.004,q+s*.030+d0*.002]),np.array([d0]*3),.014,'wisp'))
        else:
            n=9;L=c.get('tail',.25)*k;ctr=[];
            for i in range(n):u=i/(n-1);ctr.append(t+np.array([.006*math.sin(u*5),.012*math.sin(min(u*3,1)*math.pi)-L*u**1.25*.92,-.030*math.sin(min(u*1.7,1)*math.pi*.5)-.022*u+.012*u*u]))
            ctr=np.array(ctr);rad=np.array([.011,.020,.026,.027,.026,.023,.019,.013,.004])*k;P=[];U=[];nu=9
            for i in range(n):
                for j in range(nu):a=2*math.pi*j/nu;P.append(ctr[i]+np.array([math.cos(a)*rad[i]*1.15,0,math.sin(a)*rad[i]*.85])*(1+.10*math.sin(3*a+i)));U.append([j/nu,i/(n-1)])
            P=np.array(P);FF=[[i*nu+j,(i+1)*nu+j,(i+1)*nu+(j+1)%nu,i*nu+(j+1)%nu] for i in range(n-1) for j in range(nu)];FF=fixout(P,FF,ctr.mean(0));T_=np.gradient(ctr,axis=0);D=np.repeat(T_,nu,0);uy=np.array(U)[:,1];w=one(len(P),'head')*(1-.45*uy)[:,None]+one(len(P),'neck')*(.45*uy)[:,None]
            out.append(strandy(c,Part('tail',P,FF,w,None,{},None,None,.8),D,np.minimum((1-uy)*L*10,.6),0,curl,True,.2,None,(ctr.mean(0),np.array([0,1.,-.12]),0.)))
            for _ in range(26):
                i=rng.integers(1,6);a=rng.uniform(0,6.28);d0=np.array([math.cos(a),0,math.sin(a)]);pts=[ctr[min(i+j,n-1)]+d0*(rad[min(i+j,n-1)]*1.05+.002)+np.array([0,-.018 if i+j>=n-1 else 0,0]) for j in range(4)];recs.append((np.array(pts),np.array([d0]*4),.020*k,'dense' if rng.random()<.6 else 'wisp'))
            P,FF,U=blob(t+np.array([0,.004,-.008]),(.030,.026,.024),np.eye(3),8,5,1.);out.append(Part('tie',P,FF,one(len(P),'head'),lambda S:np.tile(rgb(c.get('tiec','#202024')),(len(S['P']),1)),{'U':U},None,None,.5))
    if c.get('hijab'):out+=hijab(c,H,parts)
    out.append(lashes(c,H))
    cap=c.get('maxcards',124 if Y and Y.get('sheet') else 92)
    if len(recs)>cap:recs=[recs[i] for i in sorted(rng.choice(len(recs),cap,replace=False))]
    if recs:
        nk=H.at((0,6.3,-.1))[1]
        def wt(P):y=smooth(nk-.07,nk+.045,P[:,1]);return one(len(P),'head')*y[:,None]+one(len(P),'chest')*(1-y)[:,None]
        hc=hue(c);mx=c.get('mix2',.5) if c.get('hair2') else 0;hc=hc*(1-mx)+(hue(c,'hair2')*mx if mx else 0);p=cards(H,recs,hc,'cards',wt,rng,.07)
        if c.get('hair2'):q=rng.random(len(recs))<.35;off=np.concatenate([[bool(a)]*(2*len(r[0])) for a,r in zip(q,recs)]);p.lc[off]*=(hue(c,'hair2')*.5+hc*.5)/hc;p.lc=np.clip(p.lc,0,1)
        out.append(p)
    if hat:out+=hats(c,H,hat)
    if c.get('glasses'):out+=glasses(c,H)
    if c.get('phones'):out+=headphones(c,H)
    if c.get('buds'):out+=earbuds(c,H)
    return out
def unit_rows(v):return v/(np.linalg.norm(v,axis=1)[:,None]+1e-9)
def fixout(P,FF,cen):
    t=0
    for f in FF:q=P[f].mean(0)-cen;q[1]=0;t+=np.sign(np.cross(P[f[1]]-P[f[0]],P[f[2]]-P[f[0]])@q)
    return [f[::-1] for f in FF] if t<0 else FF
def sheetparts(c,H,SP,SF,o,parts,recs,rng,curl):
    """hanging hair: a thick curtain round the sides and back that rests on head, collar and shoulders"""
    k=H.k;P=[H.P,SP];Fc=[H.F,[[i+len(H.P) for i in f] for f in SF]];n=len(H.P)+len(SP)
    for p in parts:
        if p.name.startswith(('top','scarf','strap')):P.append(p.P);Fc.append([[i+n for i in f] for f in p.F]);n+=len(p.P)
    P=np.concatenate(P);Fc=[f for q in Fc for f in q];t=bvh(P,Fc);y0=H.at((.72,7.70,.45))[1];yb=H.at((0,6.95,1.4))[1]-o['len']*k+c.get('hairlen',0);ph=math.radians(o['phi']);nc,nr=25,9;grid=np.zeros((nr,nc,3));ND=np.zeros((nc,3));cz=H.cen[2]
    for j in range(nc):
        a=-1+2*j/(nc-1);an=math.pi+a*(math.pi-ph);d=np.array([math.sin(an),0,math.cos(an)]);ND[j]=d;fr=smooth(.55,1.,abs(a));r=None;yb_=yb+.02*fr+.012*math.sin(j*2.1)+.020*math.sin(j*5.3+1.)*math.sin(j*1.7);y1=y0+.0*fr
        for i in range(nr):
            y=y1+(yb_-y1)*i/(nr-1);h=t.ray_cast(tuple(np.array([0,y,cz])+d*.5),tuple(-d),.5);rs=(np.array(h[0])-np.array([0,y,cz]))@d if h[0] is not None else .05
            nx=rs+.0010+o['clear']*k*smooth(0,.42,i/(nr-1))          # grows out of the hair of the head, without a step
            if i and h[0] is not None and rs>.155:nx=min(nx,(r or rs)+.012)
            dy=(y1-yb_)/(nr-1);r=nx if r is None else max(nx,r-dy*(o['tuck'] if i<nr-3 else o['tuck']*2.2)) ;r=min(r,.135*k+.02) if i>2 else r
            grid[i,j]=np.array([0,y,cz])+d*r
    wv=o.get('wave',0)
    if wv:
        for i in range(1,nr):
            for j in range(nc):grid[i,j]+=ND[j]*wv*math.sin(i*1.5+j*1.1+math.sin(j))*(i/nr)
    for _ in range(2):g=grid.copy();g[:,1:-1]=(grid[:,:-2]+grid[:,2:])/4+grid[:,1:-1]/2;g[1:-1]=(g[:-2]+g[2:])/4+g[1:-1]/2;g[0]=grid[0];grid=g
    inn=grid-ND[None]*(o['th']*k);PP=np.concatenate([grid.reshape(-1,3),inn.reshape(-1,3)]);m=nr*nc;FF=[]
    for i in range(nr-1):
        for j in range(nc-1):a,b,c2,d2=i*nc+j,i*nc+j+1,(i+1)*nc+j+1,(i+1)*nc+j;FF.append([a,b,c2,d2]);FF.append([m+d2,m+c2,m+b,m+a])
        for j,s in((0,1),(nc-1,-1)):a,b=i*nc+j,(i+1)*nc+j;f=[a,b,m+b,m+a];FF.append(f if s>0 else f[::-1])
    for j in range(nc-1):a,b=(nr-1)*nc+j,(nr-1)*nc+j+1;FF.append([a,b,m+b,m+a])
    q=FF[len(FF)//2-len(FF)//2%2];ctr=np.array([0,0,cz]);f0=FF[0];nn=np.cross(PP[f0[1]]-PP[f0[0]],PP[f0[2]]-PP[f0[0]])
    if nn@ND[0]<0:FF=[f[::-1] for f in FF]
    D=np.zeros_like(PP);D[:,1]=-1;D+=np.tile(ND,(2*nr,1))*.02;nk=H.at((0,6.3,-.1))[1];y=smooth(nk-.07,nk+.045,PP[:,1]);w=one(len(PP),'head')*y[:,None]+one(len(PP),'chest')*(1-y)[:,None];e=np.full(len(PP),.3);e[m:]=.02
    p=Part('sheet',PP,FF,w,None,{},None,400,1.2);yy=PP[:,1];lo_=np.tile(grid[-1,:,1],2*nr);tip=(yy-lo_)*10;top_=(np.tile(grid[0,:,1],2*nr)-yy)*24+.05;p=strandy(c,p,D,np.clip(np.minimum(tip,top_*.9),0,.6),0,curl,(tip<top_).astype(float),.2,np.r_[np.full(m,1.),np.full(m,.45)],(H.cen,np.array([0,1.,0]),.02));out=[p]
    N=normals(PP,FF);tile='curl' if curl else('wisp' if wv else 'dense')
    for q in range(c.get('sheetcards',118)):
        j=int(rng.integers(0,nc)) if q>44 else int(rng.choice([0,0,1,2,nc-3,nc-2,nc-1,nc-1]));i0=int(rng.integers(0,4)) if q%2 else nr-4;drop=rng.uniform(.002,.018);nm=N[i0*nc+j];off=rng.uniform(.0015,.005);sh=rng.uniform(-.008,.008) if q>44 else rng.uniform(.0,.014)*(1 if j>nc/2 else -1);tn=np.array([ND[j][2],0,-ND[j][0]]);pts=[grid[min(i0+s,nr-1),j]+nm*off+tn*sh-np.array([0,max(0,i0+s-nr+1)*.028+ (drop if i0==nr-4 and s==3 else 0),0])+nm*(-.006 if s==0 else .0035 if s==3 and i0==nr-4 else 0) for s in range(4)]          # the tips lie on the jacket, not in it;recs.append((np.array(pts),np.array([nm]*4),rng.uniform(.012,.022)*k*np.array([.8,1,.9,.5]),tile))
    return out
def hijab(c,H,parts):
    """soft scarf: a surface wrapped round the head that leaves the face free, falls on neck and shoulders, with folds that run round"""
    o=c['hijab'];k=H.k;P=[H.P];Fc=[H.F];n=len(H.P)
    for p in parts:
        if p.name.startswith('top'):P.append(p.P);Fc.append([[i+n for i in f] for f in p.F]);n+=len(p.P)
    t=bvh(np.concatenate(P),[f for q in Fc for f in q]);top=H.P[:,1].max()+.012*k;yb=H.at((0,7.90,1.3))[1];ch=H.at((0,6.02,1.2));cz=H.cen[2]-.004;nr,nc=22,34;ys=np.r_[top-.0,top-.0035,top-.0125,np.linspace(top-.030,ch[1]+.004,10),np.linspace(ch[1]-.014,ch[1]-.150*k,nr-13)];fw=.076*k;ym=(yb+ch[1])/2;hh=(yb-ch[1])/2;G=np.zeros((nr,nc,3));Rr=np.zeros((nr,nc))
    zf=H.at((0,7.0,1.45))[2]
    for i,y in enumerate(ys):
        e=np.clip(1-((y-ym)/hh)**2,0,1)**.42;x0=fw*e                        # half width of the opening at this height
        for j in range(nc):
            u=-1+2*j/(nc-1);
            if e>0:
                zc=np.interp(e,[0,1],[.085,.030])*k;a0=math.atan2(x0,zc)          # angle of the face edge from the front
            else:a0=-.12*math.copysign(1,u) if 0 else 0.
            an=math.pi+u*(math.pi-a0);d=np.array([math.sin(an),0,math.cos(an)]);h=t.ray_cast(tuple(np.array([0,y,cz])+d*.5),tuple(-d),.5);r=(np.array(h[0])-np.array([0,y,cz]))@d if h[0] is not None else 0.
            Rr[i,j]=max(r,.012)+(.0105+.006*smooth(ch[1]+.02,ch[1]-.05,y)+(.004 if i<3 else 0))*k
    for i in range(12,nr):
        lim=Rr[i-1]-(ys[i-1]-ys[i])*(1.5 if i<16 else .3);Rr[i]=np.maximum(Rr[i],lim);Rr[i]=np.minimum(Rr[i],.150*k)
    Rr[0]=.002;Rr[1]=.030*k;Rr[2]=.053*k;Rr[3]=np.minimum(Rr[3],.080*k)
    for i,y in enumerate(ys):          # the hair is tied up under it
        for j in range(nc):u=-1+2*j/(nc-1);Rr[i,j]+=.016*k*gauss(y,H.at((0,7.45,.5))[1],.035*k)*max(0,1-abs(u)/.45)
    for _ in range(3):q=Rr.copy();q[:,1:-1]=(Rr[:,:-2]+Rr[:,2:])/4+Rr[:,1:-1]/2;q[4:-1]=(q[3:-2]+q[5:])/4+q[4:-1]/2;Rr=np.where(np.arange(nr)[:,None]<3,Rr,np.maximum(q,Rr-.004))
    for i,y in enumerate(ys):
        e=np.clip(1-((y-ym)/hh)**2,0,1)**.42;x0=fw*e
        for j in range(nc):
            u=-1+2*j/(nc-1);a0=math.atan2(x0,np.interp(e,[0,1],[.085,.030])*k) if e>0 else 0.;an=math.pi+u*(math.pi-a0);d=np.array([math.sin(an),0,math.cos(an)]);below=smooth(ch[1]+.03,ch[1]-.03,y)
            f=.0045*math.sin((y-ch[1])*190+2.6*abs(u)+1.6*math.sin(an*1.0+.7))*below*(1-.0)+.0016*math.sin(y*260+3*an)*(1-below);G[i,j]=np.array([0,y-((.050*max(0,math.cos(an))**2+.012*math.sin(an*3+1))*smooth(ch[1]-.05,ch[1]-.15,y)+.012*max(0,math.cos(an))*below),cz])+d*(Rr[i,j]+f*k)
    PP=G.reshape(-1,3);FF=[[i*nc+j,(i+1)*nc+j,(i+1)*nc+j+1,i*nc+j+1] for i in range(nr-1) for j in range(nc-1)];f=FF[(nr//2)*(nc-1)+nc//2]
    if np.cross(PP[f[1]]-PP[f[0]],PP[f[2]]-PP[f[0]])@np.array([0,0,-1.])<0:FF=[g[::-1] for g in FF]
    m=Mesh(FF,{'P':PP,'u':np.array([[-1+2*j/(nc-1),y,0] for y in ys for j in range(nc)]),'inn':np.zeros(len(PP)),'pid':np.zeros(len(PP))})
    turnin(m,normals(PP,FF),[i*nc for i in range(nr)][::-1],.007,closed=False,pid=0.);turnin(m,normals(m.A['P'],m.F),[i*nc+nc-1 for i in range(nr)],.007,closed=False,pid=0.);PP=m.A['P'];y=PP[:,1];hw=smooth(ch[1]-.055,ch[1]+.01,y);w=one(len(PP),'head')*hw[:,None]+(one(len(PP),'chest')*.75+one(len(PP),'neck')*.25)*(1-hw)[:,None]
    def pt(S):P=S['P'];return np.tile(rgb(o['c']),(len(P),1))*(1+.05*vnoise(P,420)+.07*fbm(P*np.array([1,3,1]),24,2)-.45*S['inn'])[:,None]
    p=Part('hijab',PP,m.F,w,pt,{'inn':m.A['inn']},None,None,.8);p.fold=1.;return [p]
def hats(c,H,o):
    kd=o['kind'];k=H.k;out=[];col=rgb(o['c']);yb={'cap':7.64,'beanie':7.60,'helmet':7.61,'bike':7.63,'skull':7.66}[kd];m=Mesh([list(f) for f in H.F],{'X':H.X.copy(),'P':H.P.copy()});X=m.A['X'];ln=yb+({'cap':.10,'beanie':.10,'helmet':.05,'bike':.11,'skull':.12}[kd])*(X[:,2]-.5);m.clip(X[:,1]-ln)
    fs=[f for f in m.F if (m.A['P'][f].mean(0)-H.cen)@np.cross(m.A['P'][f[1]]-m.A['P'][f[0]],m.A['P'][f[2]]-m.A['P'][f[0]])>0];m.F=fs;m.compact();m.subdivide();X=m.A['X'];P=lap(m.A['P'],m.F,6);N=normals(P,m.F);e=X[:,1]-(yb+.05);cen=H.cen
    if kd=='bike':
        d=P-cen;d=d/np.linalg.norm(d,axis=1)[:,None];rx,ry,rz=.100*k,.120*k,.136*k;Q=cen+np.array([0,.006,-.002])+d/np.sqrt((d/np.array([rx,ry,rz]))**2@np.ones(3))[:,None];Q=Q+N*0
        rib=np.cos((Q[:,0]/k)*2*math.pi/.050);up=smooth(.10,.45,d[:,1]);Q=Q+d*((.005*rib)*up)[:,None];m.A['rb']=rib*up+(1-up)
    elif kd=='helmet':
        d=P-cen;d=d/np.linalg.norm(d,axis=1)[:,None];yl=P[:,1].min();rx,ry,rz=.108*k,.118*k,.133*k;Q=cen+np.array([0,.012,-.002])+d*np.array([rx,ry,rz])/np.linalg.norm(d,axis=1)[:,None];rdg=np.exp(-(X[:,0]/.10)**2)*.006+np.exp(-((np.abs(X[:,0])-.33)/.05)**2)*.003;Q=Q+unit_rows(Q-cen)*(rdg*smooth(8.0,8.3,X[:,1]))[:,None]
    else:
        th=.0105 if kd=='cap' else .009 if kd=='skull' else .012;Q=P+N*th;
        if kd=='beanie':Q[:,1]+=smooth(7.9,8.5,X[:,1])*.022;Q[:,2]-=smooth(7.9,8.5,X[:,1])*.010
        elif kd=='cap':Q[:,1]+=smooth(7.7,8.0,X[:,1])*.010
        else:Q[:,1]+=smooth(7.75,8.1,X[:,1])*.012
        Q=lap(Q,m.F,4)
    m.A['P']=Q;m.A['pid']=np.zeros(m.n);m.A['inn']=np.zeros(m.n);NN=normals(Q,m.F)
    for L in loops(m.F):
        if len(L)>10:
            if kd=='beanie':       # folded cuff
                n=m.n;kk=len(L)
                for dx,dy,pi_ in((.0018,.0,3),(.0036,.022,3),(.0030,.043,3),(-.002,.047,3)):m.add([[i,i] for i in L]);m.A['P'][-kk:]=Q[L]+unit_rows((Q[L]-cen)*[1,0,1])*dx+np.array([0,dy,0])+unit_rows((Q[L]-cen)*[1,0,1])*(-.0 if dy<.03 else -.0);m.A['pid'][-kk:]=pi_
                pv=list(L)
                for r in range(4):
                    cr=list(range(n+r*kk,n+(r+1)*kk))
                    for j in range(kk):q=(j+1)%kk;m.F.append([pv[j],pv[q],cr[q],cr[j]])
                    pv=cr
            turnin(m,normals(m.A['P'],m.F),L,.012 if kd=='bike' else .004,.012)
            if 'rb' in m.A:m.A['rb'][-len(L):]=1.
    def paint(S):
        X=S['X'];C=np.tile(col,(len(X),1));P=S['P'];ang=np.arctan2(P[:,0],P[:,2]-cen[2])
        if kd=='bike':
            z=(P[:,2]-cen[2])/k;h=(P[:,1]-cen[1])/k;w=np.abs(np.mod(z+.018,.082)-.041);v=(smooth(.02,-.55,S['rb'])*smooth(-.118,-.100,z)*smooth(.122,.104,z)*smooth(.036,.031,w)*smooth(.040,.055,h))[:,None];C=C*(1-v*.86);C*=(1-.18*smooth(-.55,.0,S['rb'])*smooth(.35,.0,S['rb']))[:,None];rim=smooth(.020,.012,h-np.interp(z,[-.13,.13],[np.percentile(h[z<-.05],2) if (z<-.05).any() else 0,np.percentile(h[z>.05],2) if (z>.05).any() else 0]))[:,None];C=C*(1-rim)+rgb(o.get('c2','#202226'))*rim
        elif kd=='skull':C*=(1+.05*vnoise(P,420))[:,None]
        elif kd=='beanie':C*=(1+.20*np.sin(ang*64)+.10*vnoise(P,420))[:,None]
        elif kd=='cap':
            C*=(1+.07*vnoise(P,520))[:,None];sm=np.min([np.abs(np.mod(ang-i*math.pi/3+math.pi/6,2*math.pi)-0) for i in range(6)],0);C*=(1-.45*np.exp(-(sm*np.hypot(P[:,0],P[:,2]-cen[2])/.0016)**2))[:,None]
            if o.get('mesh'):m_=X[:,2]<.75;C[m_]=rgb(o['mesh'])*(1+.3*np.sign(np.sin(P[m_,1]*1800)))[:,None]
            q=np.maximum(np.abs(X[:,0])-.24,np.abs(X[:,1]-8.02)-.13);
            if o.get('patch'):C[(q<0)&(X[:,2]>.8)]=rgb(o['patch'])
        else:
            C*=(1-.25*smooth(.2,.8,vnoise(P,45)))[:,None];q=np.maximum(np.abs(X[:,0])-.20,np.abs(X[:,1]-8.12)-.13);C[(q<0)&(X[:,2]>.7)]=rgb(o.get('patch','#2d6fb0'));C*=(1-.4*np.exp(-((np.abs(X[:,0])-.20)/.02)**2)*(X[:,1]>8.2))[:,None]
        C[S['inn']>.4]*=.35;return C
    out.append(Part('hat',m.A['P'],m.F,one(m.n,'head'),paint,{k_:m.A[k_] for k_ in('X','pid','inn','rb') if k_ in m.A},None,{'cap':300,'beanie':600,'helmet':460,'bike':560,'skull':260}[kd],.9))
    out[-1].hem={'helmet':.026,'bike':.009}.get(kd,.007)          # the lining closes the gap to the head: one looks up under a helmet
    if kd=='bike':                  # straps to the chin
        for sg in(1,-1):
            for z in(1.02,.42):
                pts=np.array([H.at(p) for p in((sg*.69,7.72,z),(sg*.70,7.3,z*.5+.36),(sg*.655,6.72,.80),(sg*.36,6.14,1.02),(sg*.0,5.99,1.10))]);pts=pts+unit_rows(pts-H.at((0,7.0,.6)))*.003;PP=[];
                for a,b in zip(pts,pts[1:]):PP+=[a,(a+b)/2]
                PP=smoothpath(np.array(PP+[pts[-1]]),2);Ns=unit_rows(PP-H.at((0,7.0,.6)));P_,F_,U_=ribbon(PP,Ns,.013,.0025);out.append(Part('chin',P_,F_,one(len(P_),'head'),lambda S:np.tile(rgb('#1d1e21'),(len(S['P']),1)),{'U':U_},None,None,.4))
    if kd in('cap','helmet'):       # brim: curved plate with thickness
        base=np.array([p for p in m.A['P'][m.A['inn']<.2]]);P=[];U=[];n=13;A=1.22 if kd=='cap' else 1.12;yr=H.at((0,yb+.10*.9 if kd=='cap' else yb,1.4))[1]+(.005 if kd=='cap' else 0)
        if kd=='helmet':yr=base[base[:,2]>cen[2]+.05][:,1].min()
        zf=base[:,2].max();xw=np.abs(base[:,0]).max()
        for t,rk in((0,0),(.5,.5),(1,1)):
            for j in range(n):a=(j/(n-1)*2-1)*A;L=(.068 if kd=='cap' else .040)*k*math.cos(a/A*math.pi/2)**.6;r=np.array([math.sin(a)*(xw-.004),0,math.cos(a)*(zf-cen[2]-.004)]);d=unit(np.array([math.sin(a)*.45,0,1.]));P.append(np.array([0,yr+.004,cen[2]])+r+d*L*t-np.array([0,(.010+.016*(a/A)**2)*t+.012*(a/A)**2*(1 if kd=='cap' else .3),0]));U.append([j/(n-1),t,0])
        P=np.array(P);m1=len(P);P=np.concatenate([P,P-np.array([0,.0035,0])]);U=np.array(U+[[a,b,1] for a,b,_ in U]);FF=[]
        for i in range(2):
            for j in range(n-1):a,b,c2,d2=i*n+j,i*n+j+1,(i+1)*n+j+1,(i+1)*n+j;FF+=[[d2,c2,b,a],[m1+a,m1+b,m1+c2,m1+d2]]
        for j in range(n-1):a,b=2*n+j,2*n+j+1;FF.append([m1+a,m1+b,b,a])
        if np.cross(P[FF[0][1]]-P[FF[0][0]],P[FF[0][2]]-P[FF[0][0]])[1]<0:FF=[f[::-1] for f in FF]
        bc=rgb(o.get('brim',o['c']))
        out.append(Part('brim',P,FF,one(len(P),'head'),lambda S:np.tile(bc,(len(S['P']),1))*np.where(S['U'][:,2]>.5,.6,1-.25*np.exp(-((np.mod(S['U'][:,1]*5,1)-.5)/.10)**2)*(kd=='cap'))[:,None],{'U':U},None,None,.8))
    return out
def glasses(c,H):
    o=c['glasses'];k=H.k;out=[];sun=o.get('sun');P=[];Fc=[];U=[];L=[H.at((s*.31,7.285,1.45)) for s in(1,-1)];zf=max(H.at((s*.31,7.47,1.45))[2] for s in(1,-1))+.004;n=16;w,h=o.get('w',.0255)*k,o.get('hh',.0185)*k;sq=o.get('sq',.62);t=o.get('t',.0022)
    for s,e in zip((1,-1),L):
        cx,cy=e[0]+s*.0015,e[1]-.004;pr=[]
        for j in range(n):a=2*math.pi*j/n;pr.append([np.sign(math.cos(a))*abs(math.cos(a))**sq*w,np.sign(math.sin(a))*abs(math.sin(a))**sq*h*(1.0 if math.sin(a)>0 else 1.03)])
        pr=np.array(pr);b=len(P)
        for q,(f,dz) in enumerate(((1.,.0),(1+t/w*1.1,.0),(1+t/w*1.1,-.0032),(1.,-.0032))):
            for j in range(n):x=pr[j]*f;P.append([cx+x[0],cy+x[1],zf-.0045*((abs(cx+x[0])-.02)/.04).clip(0) if 0 else zf-.10*max(0,abs(cx+x[0])-.03)+dz]);U.append([0,0,q])
        for q in range(4):
            for j in range(n):f=[b+q*n+j,b+((q+1)%4)*n+j,b+((q+1)%4)*n+(j+1)%n,b+q*n+(j+1)%n];Fc.append(f)
        if sun:b2=len(P);P+=[[cx+x[0],cy+x[1],zf-.10*max(0,abs(cx+x[0])-.03)-.0012] for x in pr];U+=[[x[0]/w,x[1]/h,9] for x in pr];Fc.append(list(range(b2,b2+n)))
    def bar(a,b,r1,r2):
        a,b=np.array(a),np.array(b);d=unit(b-a);u=unit(np.cross(d,[0,1.,0]) if abs(d[1])<.9 else [1,0,0]);v=np.cross(u,d);s=len(P)
        for p in(a,b):
            for x,y in((1,1),(-1,1),(-1,-1),(1,-1)):P.append(p+u*x*r1+v*y*r2);U.append([0,0,0])
        for j in range(4):Fc.append([s+j,s+(j+1)%4,s+4+(j+1)%4,s+4+j])
    a,b=L[0],L[1];bar([a[0]-w*.93,a[1]+h*.35,zf-.001],[b[0]+w*.93,b[1]+h*.35,zf-.001],.0014,.0016)
    for s,e in zip((1,-1),L):er=H.at((s*.735,7.33,.50));xs=e[0]+s*(w+.002);bar([xs,e[1]+h*.45,zf-.10*max(0,abs(xs)-.03)-.002],[er[0]+s*.004,er[1]+.004,er[2]+.006],.0013,.0024)
    P=np.array(P)
    Fc2=[]
    for f in Fc:Fc2.append(f)
    def paint(S):
        u=S['U'];C=np.tile(rgb(o['c']),(len(u),1));m=u[:,2]>8.5;C[m]=(np.array([.012,.013,.016])+np.clip(u[m,1:2]*.5+.35,0,1)**2*np.array([.05,.06,.08]));q=m&(np.abs(u[:,0]*.8-u[:,1]*.6+.25)<.10);C[q]+=.07;return C
    cen=P.mean(0);p=Part('glasses',P,Fc2,one(len(P),'head'),paint,{'U':np.array(U,float)},None,None,.8);p.two=1;p.ao=.4
    # both windings for the thin frames is wasteful: orient every ring quad away from its tube centre
    return [orient(p,L,n,sun)]
def orient(p,L,n,sun):
    P=p.P;F2=[]
    for f in p.F:
        q=P[f].mean(0);nn=np.cross(P[f[1]]-P[f[0]],P[f[2]]-P[f[0]])
        if len(f)>4:F2.append(f if nn[2]>0 else f[::-1]);continue
        near_=[P[i] for i in range(len(P)) if np.linalg.norm(P[i]-q)<.012];c0=np.mean(near_,0) if near_ else q;F2.append(f if nn@(q-c0)>0 else f[::-1])
    p.F=F2;return p
def earbuds(c,H):
    out=[]
    for s in(1,-1):
        e=H.at((s*.735,7.135,.56));P=[];FF=[]
        for sz,o_ in(((.011,.011,.012),(.001,.0,.002)),((.0055,.022,.0055),(.002,-.012,.006))):
            q,f,_=blob(e+np.array([s*o_[0],o_[1],o_[2]]),sz,np.eye(3),6,4,.8);FF+=[[i+len(P) for i in g] for g in f];P+=list(q)
        out.append(Part('bud',np.array(P),FF,one(len(P),'head'),lambda S:np.tile(rgb(c['buds']),(len(S['P']),1)),{'U':np.zeros((len(P),3))},None,None,.7))
    return out
def headphones(c,H):
    o=c['phones'];k=H.k;out=[];eL=H.at((.76,7.12,.50));r=abs(eL[0])+.012;top=H.P[:,1].max()+.010+o.get('lift',.002);cy=eL[1];z=eL[2]+.004;pts=[];Ns=[]
    for i in range(15):a=math.pi*i/14;pts.append([math.cos(a)*(r+.004),cy+.02+(top-cy-.02)*math.sin(a)**.8,z-.004]);Ns.append([math.cos(a),math.sin(a),0])
    P,FF,U=ribbon(np.array(pts),np.array(Ns),.022,.009);pt=lambda S:np.tile(rgb(o['c']),(len(S['P']),1))*(1+.04*vnoise(S['P'],300))[:,None];out.append(Part('band',P,FF,one(len(P),'head'),pt,{'U':U},None,None,.7))
    for s in(1,-1):
        P,FF,U=blob(np.array([s*(r+.004),cy,z]),(.034,.074,.062),np.eye(3),12,7,.75);out.append(Part('cup',P,FF,one(len(P),'head'),lambda S,s=s:np.tile(rgb(o['c']),(len(S['P']),1))*np.where(S['U'][:,0]*s<-.1,.35,np.where(np.abs(S['U'][:,0]*s-.35)<.06,.5,1.))[:,None],{'U':U},None,None,.8))
    return out
