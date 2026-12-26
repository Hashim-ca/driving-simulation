"""Pedestrians part 5: skeleton and clips. Feet follow planted paths and the legs are solved from them, so nothing slides."""
from people import *
FPS=24
C3=np.array([[1,0,0],[0,0,-1],[0,1,0]],float)            # our space -> Blender
Rx=lambda a:rot((1,0,0),a)                                # + tips forward/down (y towards z)
Ry=lambda a:rot((0,1,0),a)                                # + turns to the person's left
Rz=lambda a:rot((0,0,1),a)                                # + leans to the person's right
def frame(d,h):d=unit(d);h=unit(h-d*(h@d));return np.array([d,h,np.cross(d,h)]).T
def ik(a,b,l1,l2,hint):
    """middle joint between a and b with lengths l1,l2 bending towards hint"""
    d=b-a;L=min(np.linalg.norm(d),(l1+l2)*.9995);u=unit(d);x=(l1*l1-l2*l2+L*L)/(2*L);h=math.sqrt(max(l1*l1-x*x,0));k=unit(hint-u*(hint@u));return a+u*x+k*h
def cyc(t,pts):
    """periodic smooth curve through (phase,value)"""
    from scipy.interpolate import CubicSpline
    p=sorted(pts);x=[q[0] for q in p]+[p[0][0]+1];y=[q[1] for q in p]+[p[0][1]];return float(CubicSpline(x,y,bc_type='periodic')((t-x[0])%1+x[0]))
# ---------- how people walk, over one stride from heel strike (0) to the next (1), at 1.4 m/s. After the gait laboratories (Winter; Perry), degrees:
# thigh against the plumb line (+ ahead), knee bend, sole against the ground (+ toes down)
def per(p):
    from scipy.interpolate import CubicSpline
    return CubicSpline([q[0] for q in p]+[1+p[0][0]],[q[1] for q in p]+[p[0][1]],bc_type='periodic')
THIGH=[(0,24),(.05,23),(.10,20),(.20,12),(.30,3),(.40,-6),(.50,-13),(.55,-13),(.60,-8),(.70,8),(.80,21),(.87,26),(.94,26)]
KNEE=[(0,5),(.05,11),(.10,17),(.15,19),(.20,17),(.30,10),(.40,6),(.45,7),(.50,12),(.55,22),(.60,37),(.65,53),(.72,63),(.80,51),(.87,29),(.93,10),(.97,4)]
SOLE=[(0,-21),(.04,-11),(.09,0),(.20,0),(.30,1),(.40,5),(.45,11),(.50,21),(.55,37),(.60,55),(.66,67),(.72,59),(.76,47),(.80,31),(.87,2),(.93,-15),(.97,-20)]
def gait(L1,L2,ah,bz,hz,v,st,side):
    """The feet are locked to the street, so the joints cannot simply be told what to do. This finds the footfall and the path of the hip with which the solved legs come closest to the curves
    above, for these legs and this stride. ah: ankle over the ground, bz, hz: ball and heel ahead of the ankle; side(t): where the pelvis carries the
    joint of the left hip besides, (out from over the foot, up, ahead). returns the numbers, the curves and how far off it is at most"""
    from scipy.optimize import least_squares
    k=v/(L1+L2)/1.565;TH,KN,SO=per([(u,6+(a-6)*k) for u,a in THIGH]),per([(u,8+(a-8)*(.35+.65*k)) for u,a in KNEE]),per([(u,a*(.3+.7*k)) for u,a in SOLE]);tip=lambda p:np.array([[math.cos(p),-math.sin(p)],[math.sin(p),math.cos(p)]])
    def sole_(P,u):return -P[4]*(1-smooth(0,P[5],u)) if u<P[5] else 0. if u<P[1] else P[3]*((min(u,st)-P[1])/(st-P[1]))**P[2]
    def ankle(P,u):p=sole_(P,u);pv=np.array([-ah,hz if u<P[5] else bz]);o=pv-tip(math.radians(p))@pv;return np.array([ah+o[0],o[1]+v*(P[0]-u)]),p
    def hip(P,t):return np.array([P[10]+P[6]*math.cos(4*math.pi*(t-P[7])),P[8]*math.sin(4*math.pi*(t-P[9]))])
    def joint(P,t):q=side(t);return hip(P,t)+np.array([q[1],q[2]]),q[0]
    def leg(h,f,out=0):
        d=h-f;D=math.hypot(*d,out);L=min(D,(L1+L2)*.9995);b=math.degrees(math.atan2(f[1]-h[1],h[0]-f[0]));return b+math.degrees(math.acos(max(-1,min(1,(L1*L1+L*L-L2*L2)/(2*L1*L))))),180-math.degrees(math.acos(max(-1,min(1,(L1*L1+L2*L2-L*L)/(2*L1*L2))))),D
    def res(P):
        o=[]
        for u in np.arange(0,st-.01,.02):f,p=ankle(P,u);h,q=joint(P,u);a,b,D=leg(h,f,q);o+=[(a-TH(u))*.7,b-KN(u),(p-SO(u))*.35,max(0,D-(L1+L2)*.997)*4000]
        return np.array(o)
    q=(L1+L2)/.88;x=[.24,.33,1.8,62*k,21*k,.08,.018,.27,.008,-.03,.93*q];lo=[.15,.27,1.1,40*k,12*k,.05,.010,.15,-.018,-.13,.75*q];hi=[.33,.46,3.2,72*k,26*k,.12,.028,.38,.018,.13,1.08*q];S=least_squares(res,x,bounds=(lo,hi)).x
    off=max(abs(leg(joint(S,u)[0],ankle(S,u)[0],joint(S,u)[1])[1]-KN(u)) for u in np.arange(0,st-.02,.02));return S,ankle,hip,joint,leg,TH,KN,SO,off
def clips(c,J,sole,hold):
    """J: joint positions in the bind pose, sole: thickness under the bare foot. returns {clip:[(D,root)...]}, speed"""
    m=dict(stride=.765,sway=.020,lean=2.,arm=20,yaw=5.5,list=3.2,look=0,wide=.045,run=0);m.update(c.get('move',{}));run=m['run'];T=17/24 if run else 1.
    v=m['stride']*c['h'];st=.37 if run else .615;fem=c['sex']=='female'
    LB={};ah={}
    for s in 'LR':LB[s]=(np.linalg.norm(J[f'shin.{s}']-J[f'thigh.{s}']),np.linalg.norm(J[f'foot.{s}']-J[f'shin.{s}']))
    an={s:np.array([0,J[f'foot.{s}'][1]+sole,0]) for s in 'LR'}                       # ankle over ground
    ball={s:J[f'toe.{s}']-J[f'foot.{s}'] for s in 'LR'};heel=np.array([0,0,-.055])*c['h']/1.72
    def stance(s,u):
        """ankle offset (y,z) from the flat-foot ankle point and foot pitch (deg, + = toes down), toe bend"""
        A=an[s][1];hp=np.array([0,-A,heel[2]]);bp=np.array([0,-A,ball[s][2]+.01])
        if u<.09:p=-(8 if run else 21)*(1-smooth(0,.09,u));pv=hp;tb=0
        elif u<(.13 if run else .30):return np.zeros(3),0.,0.
        else:a=.13 if run else .30;q=(u-a)/(st-a);p=(62 if run else 60)*q**1.4;pv=bp;tb=-p*.72
        return pv-Rx(p)@pv,p,tb
    hipm=(J['thigh.L']+J['thigh.R'])/2;mid=.150
    if not run:
        A_=an['L'][1]
        def carried(t):
            RP=Ry(-m['yaw']*math.cos(2*math.pi*t))@Rz(m['list']*math.cos(2*math.pi*(t-.17)));q=RP@(J['thigh.L']-hipm);return q[0]+m['sway']*math.cos(2*math.pi*(t-.25))-m['wide'],q[1],q[2]
        G,ankle_,hip_,joint_,leg_,TH_,KN_,SO_,off=gait(*LB['L'],A_,ball['L'][2]+.01,heel[2],v,st,carried);mid=G[0];print(c['n'],'walk: knee at most %.0f degrees from the curve'%off)
        # the leg that swings follows the curves, led in and out by the angles the standing leg has when it leaves the ground and when it lands
        def solved(u):h,q=joint_(G,u);return np.array(leg_(h,ankle_(G,u)[0],q)[:2])
        aim=lambda u:np.array([float(TH_(u%1)),float(KN_(u%1))]);e_=1e-3;d_=1-st;herm=lambda k:(2*k**3-3*k*k+1,k**3-2*k*k+k,-2*k**3+3*k*k,k**3-k*k)
        off0=solved(st-1e-6)-aim(st);off1=solved(0.)-aim(1.);rate0=((solved(st-1e-6)-solved(st-e_))-(aim(st)-aim(st-e_)))/e_*d_
        def swing(u):
            H=herm((u-st)/d_);h=joint_(G,u%1)[0];q=aim(u)+off0*H[0]+rate0*.8*H[1]+off1*H[2];a=math.radians(q[0]);b=a-math.radians(max(q[1],1.5));l1,l2=LB['L'];return np.array([h[0]-l1*math.cos(a)-l2*math.cos(b),h[1]+l1*math.sin(a)+l2*math.sin(b)])
        p0_=ankle_(G,st)[1];p1_=ankle_(G,0)[1];gap=(ankle_(G,st)[0]-swing(st),ankle_(G,0)[0]-swing(1.))
        def walkfoot(s,u):
            u%=1;x=(1 if s=='L' else -1)*m['wide']
            if u<st:o,p=ankle_(G,u);return np.array([x,o[0],o[1]]),p,-(p*.72 if p>0 else 0)
            k=(u-st)/d_;H=herm(k);o=swing(u)+gap[0]*H[0]+gap[1]*H[2];w0=1-smooth(0,.35,k);w1=smooth(.6,1,k);p=(SO_(u)+(p0_-SO_(st))*w0+(p1_-SO_(1-1e-9))*w1);x*=1-.22*math.sin(math.pi*k);tb=-p0_*.72*(1-smooth(0,.30,k))
            low=o[0]+(Rx(p)@np.array([0,-A_,ball[s][2]+.055]))[1];o[0]+=max(0,.014*math.sin(math.pi*k)-low);return np.array([x,o[0],o[1]]),p,tb
    def foot(s,u):
        if not run:return walkfoot(s,u)
        u%=1;x=(1 if s=='L' else -1)*(m['wide']*(.4 if run else 1))
        if u<st:o,p,tb=stance(s,u);return np.array([x,an[s][1]+o[1],o[2]+v*(mid-u)]),p,tb
        e=1e-4;q0,p0,t0=foot(s,st-1e-6);qa,_,_=foot(s,st-e);q1,p1,_=foot(s,0);qb,_,_=foot(s,e);d=1-st;k=(u-st)/d;d0=(q0-qa)/e*d;d1=(qb-q1)/e*d
        h=lambda a,b,ma,mb:a*(2*k**3-3*k*k+1)+ma*(k**3-2*k*k+k)+b*(-2*k**3+3*k*k)+mb*(k**3-k*k)
        z=h(q0[2],q1[2],d0[2]*.55,d1[2]*.45);y=h(q0[1],q1[1],d0[1]*.5,0)+(.17 if run else .022)*math.sin(math.pi*k)**2;p=p0*(1-smooth(0,.62 if not run else .8,k))+ (28*math.sin(math.pi*min(k*1.6,1)) if run else 0)+p1*smooth(.45,1,k)
        o=np.array([x*(1-.25*math.sin(math.pi*k)),y,z])
        # keep the toe clear of the ground
        tp=o+Rx(p)@np.array([0,-an[s][1],ball[s][2]+.06]);o[1]+=max(0,.012*math.sin(math.pi*k)-tp[1]);return o,p,t0*(1-smooth(0,.25,k))
    def pelvis(t):
        w=2*math.pi;yaw=m['yaw']*math.cos(w*t);ph=2*math.pi*(t-(mid if run else .25));side=math.cos(ph)
        drop=m['list']*math.cos(w*(t-(mid if run else .17)));return Ry(-yaw)@Rz(drop),np.array([m['sway']*side,0,0 if run else hip_(G,t)[1]]),side,yaw # the hip of the leg that swings hangs a little lower
    ts=np.arange(200)/200;env=[]
    for t in ts:
        RP,o,_,_=pelvis(t);b=9
        for s,q in(('L',0),('R',.5)):
            u=(t+q)%1
            if u<st*.985:f,_,_=foot(s,u);hj=RP@(J[f'thigh.{s}']-hipm)+o;l=sum(LB[s])*(.996 if run else .997);b=min(b,f[1]+math.sqrt(max(l*l-(f[0]-hj[0])**2-(f[2]-hj[2])**2,.01))-hj[1])
        env.append(b)
    env=np.array(env);best=None
    for A in([G[6]] if not run else [.024]):
        cs=(-1.1 if run else 1)*A*np.cos(4*math.pi*(ts-(mid if run else G[7])));b=(env-cs)[env<8].min();best=max(best,(b,A)) if best else(b,A)
    base,A=best;base=base if run else min(base,G[10])
    def hipy(t):return base+(-1.1 if run else 1)*A*math.cos(4*math.pi*(t-(mid if run else G[7])))
    sh=lambda s:J[f'shoulder.{s}'];UA={s:(np.linalg.norm(J[f'forearm.{s}']-J[f'arm.{s}']),np.linalg.norm(J[f'hand.{s}']-J[f'forearm.{s}'])) for s in 'LR'}
    def body(kind,t):
        w=2*math.pi;D={};tov={};walk=kind.startswith('walk');call=kind=='walkcall';ph='phone' in kind or call;lf={};I=np.eye(3)
        if walk:
            RP,o,side,yaw=pelvis(t);drop_=m['list']*math.cos(w*(t-.17));root=np.array([o[0],hipy(t),o[2]]);D['hips']=RP@Rx(1 if not run else 6)
            bob=math.cos(4*math.pi*(t-mid));D['spine']=Ry(-yaw*.25)@Rz(m['list']*.15*side if run else drop_*.30)@Rx(m['lean']*.6+(5 if run else 0));D['chest']=Ry(yaw*(.85 if not run else 1.6))@Rz(-1.2*side if run else -.35*drop_)@Rx(m['lean']+(5 if run else 0)+.6*bob)
            D['neck']=Ry(yaw*.3)@Rx(m['lean']*.8+m.get('slouch',0));D['head']=Ry(yaw*.12+m['look'])@Rz(.6*side+m.get('tilt',0))@Rx(1.2+.8*bob)
            for s,q in(('L',0),('R',.5)):lf[s]=foot(s,t+q)
        else:
            sw=math.sin(w*t);br=math.sin(w*t*(2 if not ph else 2)+.6);k=m.get('hip',1)*1.25;sx=(.036+.007*sw)*k;root=np.array([sx,0,.004*math.sin(w*t+1.1)]);RP=Rz(-4.6*k)@Ry(6*k+1.5*sw);D['hips']=RP
            D['spine']=Rz(1.6*k)@Ry(2*k)@Rx(-2.5);D['chest']=Rz(2.6*k)@Ry(-1-2*k+.8*sw)@Rx(4.5+m.get('slouch',0)*.8+.55*br);D['neck']=Rx(7+m.get('slouch',0));D['head']=I
            look=cyc(t,[(0,-4),(.14,-5),(.26,17),(.44,19),(.56,3),(.70,-19),(.86,-16)]);D['head']=Ry(look)@Rz(m.get('tilt',1.5))@Rx(4+1.2*math.sin(w*t+2))
            if kind=='wait':          # at the kerb: a long look up the street, then down it, weight going from foot to foot
                look=cyc(t,[(0,-4),(.09,-46),(.27,-52),(.38,-8),(.50,44),(.70,50),(.82,6),(.91,2)]);D['neck']=Ry(look*.22)@Rx(7+m.get('slouch',0));D['head']=Ry(look)@Rz(m.get('tilt',1.5)-.05*look)@Rx(2.5+1.2*math.sin(w*t+2));D['chest']=Ry(look*.10)@D['chest']
            if kind=='talk':          # to somebody in front: nods, small turns, hands that speak
                nod=cyc(t,[(0,0),(.05,5),(.09,0),(.14,4),(.19,0),(.46,1),(.51,6),(.56,0),(.80,2)]);look=cyc(t,[(0,-3),(.2,2),(.36,-14),(.46,3),(.62,1),(.76,12),(.86,0)]);D['head']=Ry(look)@Rz(2.5*math.sin(w*t+1))@Rx(1+nod);D['chest']=Ry(2.2*math.sin(w*t+.8))@D['chest']
            for s,sg in(('L',1),('R',-1)):
                free=(s=='R')==(k>0);wd=.078*c['h']/1.72;
                if not free:lf[s]=(np.array([sg*wd*.72,an[s][1],-.045]),0.,0.);tov[s]=m.get('toeout',5)
                elif m.get('stance')=='back':          # the other foot rests a little behind
                        lf[s]=(np.array([sg*(wd+.040),an[s][1],-.080]),0.,0.);tov[s]=16
                elif m.get('stance')=='wide':lf[s]=(np.array([sg*(wd+.062),an[s][1],-.010]),0.,0.);tov[s]=17
                else:lf[s]=(np.array([sg*(wd+.030),an[s][1],.085+.02*(abs(k)-1)]),0.,0.);tov[s]=24
            y=9
            for s in 'LR':
                hj=RP@(J[f'thigh.{s}']-hipm)+root;f=lf[s][0];l=sum(LB[s])*(.9993);y=min(y,f[1]+math.sqrt(l*l-(f[0]-hj[0])**2-(f[2]-hj[2])**2)-hj[1])
            root[1]=y
        if ph:
            if call:D['neck']=D['chest']@Rx(4);D['head']=Ry(-5+3*math.sin(w*t+.6))@Rx(3+2.2*math.sin(w*2*t+1))@Rz(3)
            look=2*math.sin(w*t*(1 if not walk else 1));
            if not call:D['neck']=D['chest']@Rx(12);D['head']=Ry(-3+.4*look)@Rx(26+(.8*math.cos(4*math.pi*(t-mid)) if walk else .8*look))@Rz(1.5)
        D['shoulder.L']=D['shoulder.R']=D['chest']
        P={'hips':root+D['hips']@(J['hips']-hipm)}
        for n in('spine','chest','neck','head','shoulder.L','shoulder.R'):P[n]=P[PAR[n]]+D[PAR[n]]@(J[n]-J[PAR[n]])
        if not walk:
            for s,sg in(('L',1),('R',-1)):D[f'shoulder.{s}']=D['chest']@Rz(sg*.5*br)
        # eyes and lids: soft lids, a blink in the standing clips, looking down at a phone
        lid=m.get('lid',0.);ed=0.
        if ph and not call:lid=15;ed=11
        if not walk:
            tt=t*96
            for f0 in((32,84) if not ph else (52,)):lid=max(lid,33*max(0,1-abs(tt-f0)/3.4))
        D['lids']=D['head']@Rx(lid);D['eyes']=D['head']@Rx(ed)
        # legs
        for s,sg in(('L',1),('R',-1)):
            f,p,tb=lf[s];hj=root+D['hips']@(J[f'thigh.{s}']-hipm);to=sg*tov.get(s,m.get('toeout',4));kn=ik(hj,f,*LB[s],Ry(to)@np.array([0,0,1.]))
            hx=np.array([1.,0,0]);h2=Ry(to)@hx
            for n,a,b,ja,jb in((f'thigh.{s}',hj,kn,f'thigh.{s}',f'shin.{s}'),(f'shin.{s}',kn,f,f'shin.{s}',f'foot.{s}')):D[n]=frame(b-a,h2)@frame(J[jb]-J[ja],hx).T
            D[f'foot.{s}']=Ry(to*(.5 if walk else .9))@Rx(p);D[f'toe.{s}']=D[f'foot.{s}']@Rx(tb)
        # arms
        for s,sg in(('L',1),('R',-1)):
            Sj=P[f'shoulder.{s}']+D[f'shoulder.{s}']@(J[f'arm.{s}']-J[f'shoulder.{s}']);h=hold.get(s)
            pk=c.get('_pocket',{}).get(s) if kind in('idle','wait') and not h else None
            if pk:          # the wrist lies in the mouth of the pocket, the hand is inside the cloth
                W_=P[pk['b']]+D[pk['b']]@(pk['p']-J[pk['b']]);L=sum(UA[s])*.985;d=W_-Sj
                if np.linalg.norm(d)>L:W_=Sj+unit(d)*L
                E=ik(Sj,W_,*UA[s],np.array([sg*.55,-.35,-1.]));D[f'arm.{s}']=between(J[f'forearm.{s}']-J[f'arm.{s}'],E-Sj);B_=between(D[f'arm.{s}']@(J[f'hand.{s}']-J[f'forearm.{s}']),W_-E)@D[f'arm.{s}']
                R=frame(D[pk['b']]@pk['u'],D[pk['b']]@pk['n'])@frame(J[f'hand.{s}']-J[f'forearm.{s}'],np.array([-sg*1.,0,0])).T;D[f'forearm.{s}']=B_;D[f'hand.{s}']=R;continue
            if h and (h['kind']=='cup' or (h['kind']=='phone' and ph)):
                # put the held thing where it is used, then solve the arm to the hand
                if h['kind']=='phone':
                    ey=P['head']+D['head']@(h['eye']-J['head']);tgt_=P['chest']+D['chest']@(np.array([-.035,.0,.0]))+np.array([0,(ey[1]-P['chest'][1])-.33*c['h']/1.72,(ey[2]-P['chest'][2])+.235*c['h']/1.72])
                    if call:tgt_=P['chest']+D['chest']@np.array([-.09,0,0])+np.array([0,(ey[1]-P['chest'][1])-.13*c['h']/1.72,(ey[2]-P['chest'][2])+.33*c['h']/1.72])
                    if walk:tgt_[1]+=.004*math.cos(4*math.pi*(t-mid)-.7)
                    nn=unit(ey-tgt_);up=unit(np.array([.10,1,0])-nn*(np.array([.10,1,0])@nn))
                elif 'bar' in h:tgt_,up=h['bar'][0],unit(h['bar'][1]);nn=unit(np.array([0,-.75,.66]));nn=unit(nn-up*(nn@up))
                elif 'p' in h:tgt_=P['chest']+D['chest']@(h['p']-J['chest']);up=unit(D['chest']@h['d']);nn=unit(D['chest']@np.array([-sg*.55,-.1,-.83]));nn=unit(nn-up*(nn@up))
                else:
                    tgt_=P['chest']+D['chest']@np.array([sg*.13,-.10*c['h']/1.72,.29]);up=unit(D['chest']@np.array([0,1,.04]));nn=unit(np.array([-sg*.9,0,-.45]));nn=unit(nn-up*(nn@up))
                R=np.array([up,nn,np.cross(up,nn)]).T@np.array([h['u'],h['n'],np.cross(h['u'],h['n'])]);W_=tgt_-R@(h['c']-J[f'hand.{s}'])
                L=sum(UA[s])*.985;d=W_-Sj
                if np.linalg.norm(d)>L:W_=Sj+unit(d)*L
                E=ik(Sj,W_,*UA[s],np.array([sg*.35,-1,-.45]));D[f'arm.{s}']=between(J[f'forearm.{s}']-J[f'arm.{s}'],E-Sj)
                B_=between(D[f'arm.{s}']@(J[f'hand.{s}']-J[f'forearm.{s}']),W_-E)@D[f'arm.{s}'];ax=unit(W_-E);Q=Matrix((R@B_.T).tolist()).to_quaternion();tw=2*math.degrees(math.atan2(Vector(Q[1:])@Vector(ax),Q[0]));tw=(tw+180)%360-180
                D[f'forearm.{s}']=rot(ax,tw*.72)@B_;D[f'hand.{s}']=R
                D[f'arm.{s}']=rot(E-Sj,tw*.12)@D[f'arm.{s}']
            else:
                if walk:
                    a=(t+(.5 if s=='L' else 0));sw=math.cos(w*(a-.02));el=math.cos(w*(a-.07));am=m['arm']*(.38 if h and h['kind']=='side' else 1)
                    if run:fl=-8+30*sw;eb=78+10*el;inn=sg*-22*(.5+.5*sw);ab=sg*7
                    else:fl=1+am*sw*(1. if sw<0 else 1.05);eb=6+11*(1+el)*am/19;inn=-sg*5*(.5+.5*sw);ab=sg*(-.6+.8*abs(sw)+.6*m.get('ab',0)+(4 if h and h['kind']=='side' else 0)+(5 if h and h.get('lap') else 0));eb+=14 if h and h.get('lap') else 0
                    D[f'arm.{s}']=D[f'shoulder.{s}']@Ry(sg*0)@Rz(ab)@Rx(-fl);D[f'forearm.{s}']=D[f'arm.{s}']@Ry(inn)@Rx(-eb);D[f'hand.{s}']=D[f'forearm.{s}']@Rx(-3-5*math.cos(w*(a-.16)))
                else:
                    q=m.get('pose','down');lag=.6*math.sin(w*t-.5+sg)
                    out=(s=='L')==(k>0);fl,eb,inn,ab=((5 if out else 1)+lag,(9 if out else 4)+lag,-sg*4,sg*((3.2 if out else -.8)+.5*m.get('ab',0)))          # over the hip that carries the weight the arm hangs clear of it
                    if kind=='talk' and not(h and h['kind']=='side') and not(c.get('tote') and h):
                        e=cyc(t,[(0,0),(.06,.7),(.12,1),(.18,.72),(.24,1.),(.31,.55),(.38,.08),(.50,.0),(.60,.25),(.68,.75),(.74,.5),(.80,.7),(.88,.1)] if s=='R' else [(0,.1),(.10,.35),(.2,.42),(.32,.1),(.5,.0),(.62,.8),(.70,1.),(.76,.75),(.82,.95),(.90,.3)]);e=max(e,0)*(.8 if h else 1);fl,eb,inn,ab=fl+14*e,eb+70*e,-sg*(4+16*e+8*math.sin(6*math.pi*t)*e),sg*(2.5+m.get('ab',0)+7*e)
                    if h and h['kind']=='phone' and kind!='talk':fl+=5;eb+=15;ab+=sg*2.5          # the phone in front of the thigh, not in it
                    if h and h['kind']=='side':ab+=sg*3.5;fl,eb,ab=(fl+4,eb+15,ab+sg*5) if h.get('lap') else (fl,eb,ab)
                    if q=='hip' and s=='R':fl,eb,inn,ab=(-6,10,-sg*2,sg*2)
                    D[f'arm.{s}']=D[f'shoulder.{s}']@Rz(ab-1.0*sg*0)@Rx(-fl);D[f'forearm.{s}']=D[f'arm.{s}']@Ry(inn)@Rx(-eb);D[f'hand.{s}']=D[f'forearm.{s}']@Rx(-4)
        return D,P['hips'],P
    kinds=['walk','idle']+([] if run or c.get('stroller') else ['talk'])+['wait']+(['phone','walkphone','walkcall'] if hold.get('R',{}).get('kind')=='phone' else []);out={}
    for k in kinds:
        if k.startswith('walk'):n=17 if run else 24;st_=1
        else:n=96;st_=4
        out[k]=[(f,)+body(k,(f/n)%1)[:2] for f in range(0,n+1,st_)]
        for _,D,_r in out[k]:D['prop']=D[PAR['prop']]
    return out,v/T,foot
def rig(c,J,CL):
    arm=bpy.data.armatures.new('rig');ao=bpy.data.objects.new('rig',arm);bpy.context.scene.collection.objects.link(ao);bpy.context.view_layer.objects.active=ao;bpy.ops.object.select_all(action='DESELECT');ao.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT');eb={}
    for n,_,p in RB:
        e=arm.edit_bones.new(n);e.head=Vector(B(J[n]));e.tail=e.head+Vector((0,0,.1));e.roll=0
        if p:e.parent=eb[p]
        eb[n]=e
    bpy.ops.object.mode_set(mode='OBJECT');rest={b.name:np.array(b.matrix_local.to_3x3()) for b in arm.bones};ao.animation_data_create();sc=bpy.context.scene;sc.render.fps=FPS;hb=np.array(B(J['hips']))
    for k,fr in CL.items():
        a=bpy.data.actions.new(k);ao.animation_data.action=a
        for f,D,root in fr:
            if c.get('stroller'):D=dict(D,eyes=np.eye(3))
            D0=D;D={n:C3@d@C3.T for n,d in D.items()}
            for n,_,p in RB:
                pb=ao.pose.bones[n];pb.rotation_mode='QUATERNION';R=rest[n];g=D[n]@R
                if p:rl=rest[p].T@R;pg=D[p]@rest[p];b=rl.T@pg.T@g
                else:b=R.T@g
                q=Matrix(b.tolist()).to_quaternion()
                if f and pb.rotation_quaternion.dot(q)<0:q=-q
                pb.rotation_quaternion=q;pb.keyframe_insert('rotation_quaternion',frame=f)
                if n=='eyes' and c.get('stroller'):          # nobody sees these eyes: the bone carries the pushchair, level on the ground
                    P_={}
                    for n_,_,p_ in RB:P_[n_]=root if p_ is None else P_[p_]+D0[p_]@(J[n_]-J[p_])
                    pb.location=Vector(R.T@C3@(D0[p].T@(J[n]-P_[n])));pb.keyframe_insert('location',frame=f)
                if not p:pb.location=Vector(R.T@(np.array(B(root))-hb));pb.keyframe_insert('location',frame=f)
        t=ao.animation_data.nla_tracks.new();t.name=k;t.strips.new(k,0,a);ao.animation_data.action=None
        for pb in ao.pose.bones:pb.rotation_quaternion=(1,0,0,0);pb.location=(0,0,0)
    return ao
