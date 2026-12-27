"""python3 mkpeople.py [p0 p3 ...]  builds people/pN.glb and people/meta.json (OUT=folder to build elsewhere)"""
import sys,time,struct,re,io;import os;from PIL import Image;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from people import *;import pface,pmove,pcloth,phair,pseat,pslim,pstrap,punder
from scipy.ndimage import distance_transform_edt,gaussian_filter
WQ=80          # the pictures travel as WebP: at the same size half as many points again as JPEG gave
def joinparts(name,parts,uvs=True):
    o=0;P=[];Fc=[];U=[];Wt=[];N=[];M=[];Cc=[]
    for p in parts:P.append(p.lP);Fc.append(p.lF+o);U.append(p.luv);Wt.append(p.lw);N.append(p.lN);M.append(np.full(len(p.lF),p.mat));Cc.append(np.c_[p.lc if getattr(p,'lc',None) is not None else np.ones((len(p.lP),3)),np.full(len(p.lP),getattr(p,'sheen',getattr(p,'tint',1.)))]);o+=len(p.lP)
    P,Fc,U,Wt,N,M,Cc=[np.concatenate(x) for x in(P,Fc,U,Wt,N,M,Cc)];me=bpy.data.meshes.new(name);me.from_pydata([B(p) for p in P],[],[tuple(map(int,f)) for f in Fc])
    l=me.uv_layers.new(name='UV');uv=U.reshape(-1,2).copy();mm=np.repeat(M,3)==0;uv[mm]/=(TW,TH);uv[:,1]=1-uv[:,1];l.data.foreach_set('uv',uv.astype('f4').ravel())
    ca=me.color_attributes.new('Color','FLOAT_COLOR','POINT');ca.data.foreach_set('color',np.clip(Cc,0,1).astype('f4').ravel());me.color_attributes.active_color=ca
    me.polygons.foreach_set('material_index',M.astype(int));me.polygons.foreach_set('use_smooth',np.ones(len(Fc),bool));me.update()
    me.normals_split_custom_set_from_vertices([B(n) for n in N]);ob=bpy.data.objects.new(name,me);bpy.context.scene.collection.objects.link(ob)
    # at most 4 influences
    w=Wt.copy();k=np.sort(w,axis=1)[:,-4][:,None];w[w<k]=0;w[w<.02]=0;w/=w.sum(1)[:,None]
    for j,nm in enumerate(NAMES):
        ix=np.nonzero(w[:,j])[0]
        if len(ix):
            vg=ob.vertex_groups.new(name=nm)
            for i in ix:vg.add([int(i)],float(w[i,j]),'REPLACE')
    return ob
def mat(name,img,alpha=False):
    m=bpy.data.materials.new(name);m.use_nodes=True;nt=m.node_tree;b=nt.nodes['Principled BSDF'];b.inputs['Roughness'].default_value=.92;b.inputs['Metallic'].default_value=0
    t=nt.nodes.new('ShaderNodeTexImage');t.image=img;v=nt.nodes.new('ShaderNodeVertexColor');v.layer_name='Color';x=nt.nodes.new('ShaderNodeMix');x.data_type='RGBA';x.blend_type='MULTIPLY';x.inputs[0].default_value=1
    nt.links.new(t.outputs[0],x.inputs[6]);nt.links.new(v.outputs[0],x.inputs[7]);nt.links.new(x.outputs[2],b.inputs['Base Color'])
    if alpha:
        u=nt.nodes.new('ShaderNodeUVMap');mp=nt.nodes.new('ShaderNodeMapping');mp.inputs['Scale'].default_value=(8,1,1);nt.links.new(u.outputs[0],mp.inputs[0]);nt.links.new(mp.outputs[0],t.inputs[0])          # the strands go round eight times: phair.REP
        g=nt.nodes.new('ShaderNodeMath');g.operation='GREATER_THAN';g.inputs[1].default_value=.42;nt.links.new(t.outputs[1],g.inputs[0]);nt.links.new(g.outputs[0],b.inputs['Alpha'])
    m.use_backface_culling=False;nt.nodes.active=t;return m
def bakeao(ob,dist=.35,spp=24):
    sc=bpy.context.scene;sc.render.engine='CYCLES';sc.cycles.samples=spp;sc.cycles.use_denoising=False
    if not sc.world:sc.world=bpy.data.worlds.new('w')
    sc.world.light_settings.distance=dist;im=bpy.data.images.new('ao',TW,TH,float_buffer=True);im.colorspace_settings.name='Non-Color';m=bpy.data.materials.new('aom');m.use_nodes=True;t=m.node_tree.nodes.new('ShaderNodeTexImage');t.image=im;m.node_tree.nodes.active=t;old=list(ob.data.materials);ob.data.materials.clear();ob.data.materials.append(m)
    bpy.ops.object.select_all(action='DESELECT');ob.select_set(True);bpy.context.view_layer.objects.active=ob;bpy.ops.object.bake(type='AO',margin=2,use_clear=True)
    a=np.zeros(TW*TH*4,'f4');im.pixels.foreach_get(a);a=a.reshape(TH,TW,4)[::-1,:,0].copy();ob.data.materials.clear();return a
def maskof(grp):
    m=np.zeros(TH*TW,bool)
    for p in grp:
        if len(p._px):m[p._px]=True
    return m.reshape(TH,TW)
def assemble(c,parts,work):
    m0=[p for p in parts if not p.mat];hair=[p for p in parts if p.mat]
    for p in m0:
        lowpoly(p);p.buv=p.luv.copy()
        if p.name=='head':p.sheen=.845+.088*pface.sheen(p.A['X'][cKDTree(p.P).query(p.lP)[1]])
    # a strap is a chain of flat pieces over a rounded back: every joint and every middle clear of the simplified coat
    ot=[p for p in m0 if p.name.startswith('top')]
    if ot and c.get('bag'):
        t=pcloth.bvh(ot[-1].lP,ot[-1].lF)
        for p in m0:
            if p.name not in('strap','lan','scarf2'):continue
            E=edges(p.lF.tolist())
            for _ in range(4):
                add=np.zeros_like(p.lP);top=np.zeros(len(p.lP));Q=np.r_[p.lP,p.lP[E].mean(1)];own=[(i,) for i in range(len(p.lP))]+[tuple(e) for e in E]
                for q,o in zip(Q,own):
                    l,n,_,d=t.find_nearest(tuple(q),.03)
                    if l is None:continue
                    h=(Vector(q)-l).dot(n)
                    if h<.004:
                        for i in o:
                            if .0045-h>top[i]:top[i]=.0045-h;add[i]=np.array(n)*(.0045-h)
                p.lP=p.lP+add
            p.lN=normals(p.lP,p.lF.tolist())
    sh={p.name:p for p in m0};twin=[]
    if 'shoeL' in sh and len(sh['shoeL'].lP)==len(sh['shoeR'].lP):
        a,b=sh['shoeL'],sh['shoeR'];nA=a.nA;M=np.arange(len(a.lP));M=(M//nA)*nA+(nA-M%nA)%nA;b.lF=M[a.lF][:,[0,2,1]];b.flat=a.flat.copy();b.lN=normals(b.lP,b.lF.tolist());twin=[b]
    sc=pack([p for p in m0 if p not in twin])
    for b in twin:b.luv=sh['shoeL'].luv[:,[0,2,1]].copy();b.buv=b.luv.copy()
    img=np.zeros((TH*TW,3));cov=np.zeros(TH*TW,bool);aw=np.ones(TH*TW);af=np.full(TH*TW,.3);sk=np.zeros(TH*TW,bool)
    for p in m0:
        if p in twin:p._px=np.zeros(0,int);continue
        S=texels(p);C=np.clip(p.paint(S),0,1);d=getattr(p,'fold',0)
        if d:n=S['N'];l=S['lN'];q=((n-l)@np.array([.10,.62,.42]))*d;C=C*np.clip(1+q,.55,1.4)[:,None]
        big=S['px'];k_=(big//(TW*SS)//SS)*TW+big%(TW*SS)//SS;g_=np.where(p._in,1.,.02);k,iv=np.unique(k_,return_inverse=True);iv=iv.ravel();g=np.bincount(iv,g_);C=np.stack([np.bincount(iv,g_*C[:,j]) for j in range(3)],-1)/g[:,None]
        p._px=k;img[k]=C;cov[k]=True;aw[k]=getattr(p,'ao',.35 if p.name[:4]=='hand' else .45 if p.name=='head' else 1.);af[k]=getattr(p,'aof',.3 if p.name[:4]!='hand' else .62);sk[k]=p.name[:4] in('head','hand','legs')
        if p.flat.any():
            q=(np.arange(8)[:,None]*TW+np.arange(8)[None]+p.patch).ravel();o=getattr(p,'o',{});img[q]=rgb(o.get('c','#333333'))*.55;cov[q]=True;aw[q]=0
    # hands and what they hold move a lot, so they must not leave a baked shadow on the clothes, nor the clothes on them
    loose=[p for p in m0 if p.name[:4]=='hand' or p.name in('phone','cup','laptop')];a=np.ones((TH,TW),'f4')
    for grp in([p for p in m0 if p not in loose],loose):
        ob=joinparts('body',grp);ob.data.materials.append(None);q=np.clip(bakeao(ob),0,1).astype('f4');a=np.minimum(a,cv2.medianBlur(np.where(maskof(grp),q,1).astype('f4'),3));bpy.data.objects.remove(ob)
    a=gaussian_filter(np.where(cov.reshape(TH,TW),a,0),.7)/np.maximum(gaussian_filter(cov.reshape(TH,TW).astype(float),.7),.2);a=np.clip(a.ravel(),0,1)
    a=np.maximum(1-(1-np.clip(a*1.12,0,1))*aw*.80,af);e=np.where(sk[:,None],np.array([.93,1.02,1.04]),1.);img=img*a[:,None]**e
    im=img.reshape(TH,TW,3);_,ix=distance_transform_edt(~cov.reshape(TH,TW),return_indices=True);im=im[ix[0],ix[1]];cv2.imwrite(work+'/%s_atlas.png'%c['n'],(srgb(im)[:,:,::-1]*255+.5).astype('u1'))
    return m0,hair,im,sc
HAIRT=dict(hair=190,sheet=130,bun=40,tail=44)          # triangles of the hair from afar
LODT=dict(bud=4,head=430,eye=18,hand=96,hair=230,sheet=170,hat=250,brim=26,helmet=120,pants=330,shoe=66,pack=70,pack2=34,bag=44,cup=44,phone=14,tail=60,bun=70,lining=70,strap=44,scarf=90,scarf2=20,glasses=96,lan=8,badge=6,band=36,tote=70,laptop=12,apron=80,stroller=420,hijab=260)
def within(P,Fq,P0,F0,gap,far=.03):
    """the simple figure throws the fine one's shadow, so it must lie inside it everywhere, not only at its points: middles of faces and edges too. Where it stands out it draws patches and
    specks on the sunny side"""
    t=pcloth.bvh(P0,[list(map(int,f)) for f in F0]);P=P.copy();Fq=np.asarray(Fq);W=np.array([[1,0,0],[0,1,0],[0,0,1],[.5,.5,0],[0,.5,.5],[.5,0,.5],[1/3,1/3,1/3]])
    for _ in range(5):
        add=np.zeros_like(P);top=np.zeros(len(P))
        for f in Fq:
            for w in W:
                l,n,_,d=t.find_nearest(tuple(w@P[f]),far)
                if l is None:continue
                h=(Vector(w@P[f])-l).dot(n)
                if h>-gap*.8 and abs(h)>.5*d-1e-4:
                    for i,q in zip(f,w):
                        if q>0 and h+gap>top[i]:top[i]=h+gap;add[i]=-np.array(n)*(h+gap)
        if top.max()<=0:break
        P+=add*.8
    return P
def lodmesh(m0,im,hair=(),total=1800):
    """the mid-distance mesh: every part simplified on its own (so nothing tears), then the same picture put back on it. Each triangle takes the uv island under its
    middle; where that would run over an island edge the triangle gets plain vertex colours instead"""
    bl=np.stack([gaussian_filter(im[:,:,i],1.2) for i in range(3)],-1);smp=lambda uv:bl[np.clip(uv[...,1].astype(int),0,TH-1),np.clip(uv[...,0].astype(int),0,TW-1)]
    outer=[p.name for p in m0 if p.name.startswith('top')];want={}
    for i,p in enumerate(m0):
        k=re.sub(r'(L|R|-?1)$','',p.name) if p.name[:4] in('hand','shoe','eye1','eye-') else p.name;want[i]=min(LODT.get(k,(620 if p.name==outer[-1] else 200) if p.name in outer else 60),len(p.lF))
    for i,p in enumerate(m0):          # sleeves that show under a waistcoat are half of the figure
        if p.name in outer[:-1] and getattr(p,'o',{}).get('collar')=='hood':want[i]=300
        if p.name in outer[:-1] and getattr(m0[[q.name for q in m0].index(outer[-1])],'o',{}).get('sleeve',2.)<0:want[i]=330
    crown=[(p,HAIRT[p.name]) for p in hair if p.name in HAIRT];total-=sum(n for _,n in crown)
    f=min(1.,(total-430-36)/max(1,sum(v for i,v in want.items() if not m0[i].name.startswith(('head','eye')))));out=[]
    jobs=[]
    for i,p in enumerate(m0):
        n=want[i] if p.name.startswith(('head','eye')) else max(6,int(want[i]*f));al_=np.arange(len(p.lF))
        if p.name.startswith('top'):          # sleeves apart from the body, with a little overlap: neither can pull the other along
            aw=p.lw[:,pcloth.ARMI].sum(1)[p.lF];sx_=p.lP[p.lF][:,:,0].mean(1)>0;arm_=aw.max(1)>.35;to=aw.min(1)<.65;L=[(al_[arm_&sx_],.24),(al_[arm_&~sx_],.24),(al_[to],.52)];bare=want[i]==330
            if p.name in outer[:-1] and not bare:L=[(al_[aw.max(1)<.3],1.)]          # nobody sees sleeves inside sleeves
            if bare:L=[(L[0][0],.33),(L[1][0],.33),(L[2][0],.34)]
            jobs+=[(i,p,a,max(6,int(n*k))) for a,k in L if len(a)>3]
        else:jobs.append((i,p,al_,n))
    for i,p,sub_,n in jobs:
        us,Fs=np.unique(p.lF[sub_],return_inverse=True);o=tomesh('d',p.lP[us],Fs.reshape(-1,3).tolist())
        if len(sub_)>n:
            m=o.modifiers.new('d','DECIMATE');m.ratio=n/len(sub_);m.use_collapse_triangulate=True
            if p.name=='head' and p.keep is not None:
                kp=p.keep[cKDTree(p.P).query(p.lP)[1]];vg=o.vertex_groups.new(name='k');[vg.add([a],float(k),'REPLACE') for a,k in enumerate(kp)];m.vertex_group='k';m.vertex_group_factor=.6;m.invert_vertex_group=True
        o.modifiers.new('t','TRIANGULATE');applymod(o);P,Fq=frommesh(o);bpy.data.objects.remove(o);Fq=np.array([t for t in Fq if len(set(t))==3])
        A=P[Fq];ar=np.linalg.norm(np.cross(A[:,1]-A[:,0],A[:,2]-A[:,0]),axis=1);Fq=Fq[ar>1e-9]
        use=~p.flat;isl=np.full(len(p.lF),-1);IS=[p_[:] for p_ in islands(p.lF[use],p.luv[use])] if use.any() else [];ui=np.nonzero(use)[0]
        for k,q in enumerate(IS):isl[ui[q]]=k
        T_=BVHTree.FromPolygons([tuple(a) for a in p.lP],[tuple(map(int,a)) for a in p.lF[sub_]]);TI={}
        class T:
            find_nearest=staticmethod(lambda q,t_=T_:(lambda h:(h[0],h[1],int(sub_[h[2]]),h[3]))(t_.find_nearest(q)));ray_cast=staticmethod(lambda a,b,d,t_=T_:(lambda h:(h[0],h[1],int(sub_[h[2]]) if h[2] is not None else None,h[3]))(t_.ray_cast(a,b,d)))
        def uvat(q,k):
            if k not in TI:ids=ui[IS[k]];TI[k]=(BVHTree.FromPolygons([tuple(a) for a in p.lP],[tuple(map(int,a)) for a in p.lF[ids]]),ids)
            t,ids=TI[k];l,_,h,d=t.find_nearest(tuple(q));j=ids[h];return bary(np.array(l),p.lP[p.lF[j]])@p.luv[j]
        near_=[T.find_nearest(tuple(q)) for q in P];P=np.array([np.array(h[0]) if h[3]>.007 else q for q,h in zip(P,near_)])          # the simplifier sometimes throws a corner clear of the surface
        hj=np.array([h[2] for h in near_]);bc=np.array([bary(np.array(h[0]),p.lP[p.lF[h[2]]]) for h in near_])
        N=(p.lN[p.lF[hj]]*bc[:,:,None]).sum(1);N/=np.linalg.norm(N,axis=1)[:,None]+1e-9;w=(p.lw[p.lF[hj]]*bc[:,:,None]).sum(1)
        # normals must agree with the faces around them (a thin edge may have found the reverse side)
        fn=normals(P,Fq.tolist());bad=(N*fn).sum(1)<.2;N[bad]=fn[bad];vc=smp((p.luv[hj]*bc[:,:,None]).sum(1));L=[];C=[];nb=0
        for t in Fq:
            q=P[t];ce=q.mean(0);n_=np.cross(q[1]-q[0],q[2]-q[0]);n_/=np.linalg.norm(n_)+1e-12;h=T.find_nearest(tuple(ce));j=h[2]
            if Vector(n_).dot(h[1])<0:
                r=T.ray_cast(tuple(ce+n_*.03),tuple(-n_),.06)
                if r[0] is not None:j=r[2]
            if p.flat[j]:L.append(np.repeat(p.luv[j][:1],3,0));C.append(None);continue
            k=isl[j];uv=np.array([uvat(a,k) for a in q]);S=[(1/3,1/3,1/3),(.6,.2,.2),(.2,.6,.2),(.2,.2,.6),(.5,.5,0),(0,.5,.5),(.5,0,.5)];ok=True;er=0
            for b in S:
                g=smp(np.array(b)@uv);hh=T.find_nearest(tuple(np.array(b)@q));r=smp(bary(np.array(hh[0]),p.lP[p.lF[hh[2]]])@p.luv[hh[2]]);er+=np.abs(srgb(g)-srgb(r)).mean()
            if er/len(S)>(.10 if p.name!='head' else .13):L.append(np.full((3,2),4.));C.append(vc[t]);nb+=1
            else:L.append(uv);C.append(None)
        if not(p.name in('badge','lan','strap','phone','glasses','lash','laptop','brim','chin','band','scarf2') or p.name[:3]=='eye'):P=within(P,Fq,p.lP,p.lF,.006 if p.name in('pants',) or p.name.startswith('top') else .0035)
        # corners with plain colours need their own vertices
        P2=P[Fq].reshape(-1,3);q=Part(p.name,P2,[[3*a,3*a+1,3*a+2] for a in range(len(Fq))],None);q.lP=P2;q.lF=np.arange(len(P2)).reshape(-1,3);q.luv=np.array(L);q.lN=N[Fq].reshape(-1,3);q.lw=w[Fq].reshape(-1,w.shape[1]);q.lc=np.concatenate([np.ones((3,3)) if c is None else c for c in C]);q.tint=getattr(p,'tint',1.);q.plain=nb
        if p.name in('hair','sheet'):q.lP=q.lP+q.lN*.0035
        if p.name in outer[:-1] and want[i]<330:q.lP=q.lP-q.lN*.007*smooth(p.neck_+.01,p.neck_-.06,q.lP[:,1])[:,None]          # an inner layer keeps clear of the coarse outer one, except at its collar
        if p.name=='pants':q.lP=q.lP-q.lN*(.006*smooth(p.waist-.02,p.waist+.05,q.lP[:,1]))[:,None]
        if p.name=='pants' or p.name.startswith('top'):q.lP=q.lP-q.lN*.003          # the simple figure throws the shadow of the fine one: where it stood out a little it speckled its sunny side
        else:q.lP=q.lP-q.lN*(.0030 if p.name=='laptop' else .0015 if p.name in('badge','lan','strap','phone','glasses','lash') or p.name[:3]=='eye' else .0025)
        if p.name=='head':q.lP=q.lP-q.lN*(.007*smooth(p.neck,p.neck-.03,q.lP[:,1]))[:,None]
        out.append(q)
    # the hair from afar: the same shape in a plain colour, no strands to look through. Without it everybody beyond 16 m was bald
    for p,n in crown:
        o=tomesh('d',p.lP,[list(map(int,t)) for t in p.lF])
        if len(p.lF)>n:m=o.modifiers.new('d','DECIMATE');m.ratio=n/len(p.lF)
        o.modifiers.new('t','TRIANGULATE');applymod(o);P,Fq=frommesh(o);bpy.data.objects.remove(o);Fq=np.array([t for t in Fq if len(set(t))==3]);i=cKDTree(p.lP).query(P)[1];q=Part(p.name,P,Fq.tolist(),None);q.lP=within(P-p.lN[i]*.002,Fq,p.lP,p.lF,.004);q.lF=Fq;q.luv=np.full((len(Fq),3,2),4.);q.lN=p.lN[i];q.lw=p.lw[i];q.lc=p.lc[i]*phair.GREY*(.86+.22*vnoise(P,55))[:,None];q.tint=1.;q.plain=len(Fq);out.append(q)
    print('  lod',[(q.name,len(q.lF),q.plain) for q in out]);ob=joinparts('lod',out);return ob
def nohole(F,kept):
    """what a collar covers may go, but not a lone patch of a neck that shows as a black spot from the side"""
    k=set(map(tuple,kept));gone=[f for f in F if tuple(f) not in k];by={}
    for i,f in enumerate(gone):
        for v in f:by.setdefault(v,[]).append(i)
    seen=set()
    for i in range(len(gone)):
        if i in seen:continue
        st=[i];seen.add(i);c=[]
        while st:
            a=st.pop();c.append(a)
            for v in gone[a]:
                for b in by[v]:
                    if b not in seen:seen.add(b);st.append(b)
        if len(c)<60:k.update(tuple(gone[a]) for a in c)
    return [f for f in F if tuple(f) in k]
def bary(l,t):
    a,b,c=t;v0,v1,v2=b-a,c-a,l-a;d00=v0@v0;d01=v0@v1;d11=v1@v1;d20=v2@v0;d21=v2@v1;dn=d00*d11-d01*d01
    if abs(dn)<1e-18:return np.array([1.,0,0])
    v=(d11*d20-d01*d21)/dn;w=(d00*d21-d01*d20)/dn;x=np.clip([1-v-w,v,w],0,1);return x/x.sum()
# ---------- glb: export with Blender, then pack the vertex data tighter (KHR_mesh_quantization)
CT={5120:('i1',127),5121:('u1',255),5122:('<i2',32767),5123:('<u2',65535),5125:('<u4',None),5126:('<f4',None)};NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
def squeeze(path):
    b=open(path,'rb').read();n=struct.unpack('<I',b[12:16])[0];g=json.loads(b[20:20+n]);bn=b[28+n:];bv=g['bufferViews'];out=bytearray();views=[];acc=[]
    def get(i):
        a=g['accessors'][i];v=bv[a['bufferView']];t,_=CT[a['componentType']];k=NC[a['type']];o=v.get('byteOffset',0)+a.get('byteOffset',0);st=v.get('byteStride')
        if st and st!=k*np.dtype(t).itemsize:x=np.lib.stride_tricks.as_strided(np.frombuffer(bn,'u1',offset=o),(a['count'],k*np.dtype(t).itemsize),(st,1)).copy().view(t)
        else:x=np.frombuffer(bn,t,a['count']*k,o)
        x=x.reshape(-1,k)
        if a.get('normalized'):x=np.maximum(x/CT[a['componentType']][1],-1)
        return x,a
    def put(x,ct,ty,norm=False,target=None,mm=False,stride=None):
        while len(out)%4:out.append(0)
        t=CT[ct][0]
        if norm:x=np.round(x*CT[ct][1])
        x=x.astype(t);d=x
        if stride and stride!=x.shape[1]*x.itemsize:d=np.zeros((len(x),stride//x.itemsize),t);d[:,:x.shape[1]]=x
        v={'buffer':0,'byteOffset':len(out),'byteLength':d.nbytes}
        if target:v['target']=target
        if stride:v['byteStride']=stride
        out.extend(d.tobytes());views.append(v);a={'bufferView':len(views)-1,'componentType':ct,'count':len(x),'type':ty}
        if norm:a['normalized']=True
        if mm:a['min']=x.min(0).tolist();a['max']=x.max(0).tolist()
        acc.append(a);return len(acc)-1
    seen={}
    for me in g['meshes']:
        for p in me['primitives']:
            A=p['attributes'];R={k:get(A[k])[0] for k in('POSITION','NORMAL','TEXCOORD_0','COLOR_0','JOINTS_0','WEIGHTS_0')};x,_=get(p['indices']);x=x.astype(int).ravel()
            if 'body' in me['name']:print('  colour',R['COLOR_0'].shape,np.unique(R['COLOR_0'][:,-1].round(2))[:6])
            R['TEXCOORD_0']=np.clip(R['TEXCOORD_0'],0,1);R['COLOR_0']=np.clip(np.c_[R['COLOR_0'][:,:3],np.ones(len(R['COLOR_0'])) if R['COLOR_0'].shape[1]<4 else R['COLOR_0'][:,3]],0,1)
            # equal vertices become one
            key=np.c_[np.round(R['POSITION']*2e4),np.round(R['NORMAL']*24),np.round(R['TEXCOORD_0']*8192),np.round(R['COLOR_0']*100)].astype('i4');_,f1,iv=np.unique(key,axis=0,return_index=True,return_inverse=True);x=iv.ravel()[x];o_=np.full(len(f1),-1);u_,fi=np.unique(x,return_index=True);ord_=u_[np.argsort(fi)];o_[ord_]=np.arange(len(ord_));x=o_[x];R={k:v[f1[ord_]] for k,v in R.items()};nv=len(ord_)
            t_=x.reshape(-1,3);t_=t_[(t_[:,0]!=t_[:,1])&(t_[:,1]!=t_[:,2])&(t_[:,0]!=t_[:,2])];x=t_.reshape(-1,1)
            at={'POSITION':put(R['POSITION'],5126,'VEC3',target=34962,mm=True,stride=12),'NORMAL':put(R['NORMAL'],5120,'VEC3',True,34962,stride=4),'TEXCOORD_0':put(R['TEXCOORD_0'],5123,'VEC2',True,34962,stride=4),'COLOR_0':put(R['COLOR_0'],5121,'VEC4',True,34962,stride=4),'JOINTS_0':put(R['JOINTS_0'],5121,'VEC4',False,34962,stride=4)}
            w=R['WEIGHTS_0'];w=w/w.sum(1)[:,None];q=np.floor(w*255+1e-4);q[np.arange(nv),q.argmax(1)]+=255-q.sum(1);at['WEIGHTS_0']=put(q/255,5121,'VEC4',True,34962,stride=4);p['attributes']=at;p['indices']=put(x,5123,'SCALAR',target=34963)
    for a in g.get('animations',[]):
        keep=[];sm=[]
        for ch in a['channels']:
            s=a['samplers'][ch['sampler']];x,_=get(s['output']);pth=ch['target']['path'];nd=g['nodes'][ch['target']['node']]
            if pth=='scale':continue
            if pth=='translation' and np.ptp(x,axis=0).max()<1e-5:continue
            t,_=get(s['input']);k=tuple(t.ravel().round(5))
            if len(x)>2 and np.ptp(x,axis=0).max()<1e-5:x=x[[0,-1]];t=t[[0,-1]];k=tuple(t.ravel().round(5))
            if k not in seen:seen[k]=put(t,5126,'SCALAR',mm=True)
            o=put(x,5122,'VEC4',True) if pth=='rotation' else put(x,5126,'VEC3');sm.append({'input':seen[k],'output':o,'interpolation':'LINEAR'});keep.append({'sampler':len(sm)-1,'target':ch['target']})
        a['channels']=keep;a['samplers']=sm
    for s in g['skins']:x,_=get(s['inverseBindMatrices']);s['inverseBindMatrices']=put(x,5126,'MAT4')
    for im in g.get('images',[]):
        v=bv[im['bufferView']]
        while len(out)%4:out.append(0)
        d=bn[v.get('byteOffset',0):v.get('byteOffset',0)+v['byteLength']];f=io.BytesIO();pic=Image.open(io.BytesIO(d));st='strands' in im.get('name','');pic.convert('RGBA' if st else 'RGB').save(f,'WEBP',quality=55 if st else WQ,alpha_quality=40,method=6);d=f.getvalue();im['mimeType']='image/webp';views.append({'buffer':0,'byteOffset':len(out),'byteLength':len(d)});out.extend(d);im['bufferView']=len(views)-1
    for t in g['textures']:t['extensions']={'EXT_texture_webp':{'source':t.pop('source')}}
    g['extensionsUsed']=g.get('extensionsUsed',[])+['EXT_texture_webp']
    for m in g['materials']:
        if 'hair' in m['name']:m['alphaMode']='MASK';m['alphaCutoff']=.42;m['doubleSided']=True
    g['accessors']=acc;g['bufferViews']=views;g['buffers']=[{'byteLength':len(out)}];g['extensionsUsed']=sorted(set([e for e in g.get('extensionsUsed',[]) if 'materials' not in e]+['KHR_mesh_quantization']));g['extensionsRequired']=['KHR_mesh_quantization']
    for m in g['materials']:m.pop('extensions',None)
    while len(out)%4:out.append(0)
    j=json.dumps(g,separators=(',',':')).encode();j+=b' '*(-len(j)%4);open(path,'wb').write(struct.pack('<III',0x46546C67,2,28+len(j)+len(out))+struct.pack('<II',len(j),0x4E4F534A)+j+struct.pack('<II',len(out),0x004E4942)+bytes(out))
def settle(c,parts,J,CL):
    """push an outer layer out wherever a layer under it comes through in some frame of some clip"""
    fr=[]
    for k,l in CL.items():
        for f in(range(0,len(l)-1,3 if len(l)<30 else 4) if k=='walk' else [0,len(l)//4,len(l)//2,3*len(l)//4] if k!='walkphone' else [0,len(l)//2]):fr.append(l[f][1:])
    def world(D,root):
        P={}
        for n,_,p in RB:P[n]=root if p is None else P[p]+D[p]@(J[n]-J[p])
        return P
    fr=[(D,world(D,r)) for D,r in fr];by={}
    for p in parts:by.setdefault(p.name,[]).append(p)
    # an inner top keeps clear of the one over it by more than the simplified meshes can err
    ot=[p for k,v in by.items() for p in v if k.startswith('top')]
    if len(ot)>1:
        a,b=ot[-2:]
        if ot[0].name>ot[-1].name:a,b=b,a
        for cl in(False,True):
            F_=[f for f in b.F if (b.A['arm'][f]>.25).all()==cl and b.A['pid'][f].max()<.5];v=np.nonzero((a.A['arm']>.25)==cl)[0]
            v=v[a.A['pid'][v]<.5]
            if F_ and len(v):
                t=pcloth.bvh(b.P,F_);dl=np.zeros_like(a.P);dl[v]=pcloth.tuck(a.P[v],t,.012 if cl else .013,.05)-a.P[v];E=edges(a.F);d_=np.maximum(np.bincount(E.ravel(),minlength=len(a.P)),1)
                for _ in range(4):Z_=np.zeros_like(dl);np.add.at(Z_,E[:,0],dl[E[:,1]]);np.add.at(Z_,E[:,1],dl[E[:,0]]);dl=np.where((a.A['pid']>.5)[:,None]&(a.A['pid']<1.5)[:,None],0,dl*.4+Z_/d_[:,None]*.6)
                a.P=a.P+dl
    def skin(p,D,W_):
        o=np.zeros_like(p.P);R=np.zeros((len(p.P),3,3))
        for j,n in enumerate(NAMES):
            w=p.w[:,j];ix=np.nonzero(w>1e-3)[0]
            if len(ix):o[ix]+=w[ix,None]*((p.P[ix]-J[n])@D[n].T+W_[n]);R[ix]+=w[ix,None,None]*D[n]
        return o/np.maximum(p.w.sum(1),1e-6)[:,None],R
    tops=sorted(k for k in by if k.startswith('top'));order=[('pants',['shoeL','shoeR','legs'],.003,.03)]+[(t,(['pants'] if 1 else [])+tops[:i]+(['head'] if i==0 else []),.0045,.06 if c['layers'][i].get('coat') else .035) for i,t in enumerate(tops)]
    order+=[(k,[tops[-1]],.007 if k=='strap' and c.get('bag') else .003 if k!='strap' else .002,.03) for k in('strap','scarf2','lan') if k in by]+([('hijab',[tops[-1],'strap'],.003,.03)] if 'hijab' in by else [])
    log={}
    for name,inn,gap,lim in order:
        ins=[q for k in inn for q in by.get(k,[])]
        if not ins:continue
        for p in by[name]:
            n0=len(p.P);tot=np.zeros(n0)
            for it in range(2 if name=='pants' else 3):
                push=np.zeros((n0,3));mag=np.zeros(n0);LM=np.full(n0,lim)
                if 'arm' in p.A:LM=np.where(p.A['arm']>.25,.014,np.where((lim>.05)&(p.A['X'][:,1]>.2),.03,lim))
                for D,W_ in fr:
                    Q,R=skin(p,D,W_)
                    oa=p.A['arm']>.25 if 'arm' in p.A else np.zeros(n0,bool)
                    for q in ins:
                        QI,_=skin(q,D,W_);ia=q.A['arm']>.25 if 'arm' in q.A else np.zeros(len(QI),bool)
                        for cls in(False,True):          # sleeves answer to sleeves, the body of a garment to bodies
                            F_=[f for f in q.F if ia[f].all()==cls and ('pid' not in q.A or q.A['pid'][f].max()<1.5)]
                            if not F_ or (cls and not oa.any()):continue
                            z=QI[np.unique(np.concatenate(F_))];ix=np.nonzero(((Q>z.min(0)-.05)&(Q<z.max(0)+.05)).all(1)&(oa==cls))[0]
                            if not len(ix):continue
                            t=BVHTree.FromPolygons([tuple(a) for a in QI],F_)
                            for i in ix:
                                l,n,_,d=t.find_nearest(tuple(Q[i]),LM[i]+.01)
                                if l is None:continue
                                h=(Vector(Q[i])-l).dot(n)
                                if (h<gap and abs(h)>.6*d-1e-4) or (h<gap and d<gap):
                                    k=min(gap-h,LM[i])
                                    if k>mag[i]:mag[i]=k;push[i]=R[i].T@np.array(n)*k
                if mag.max()<=0:break
                log[name]=round(max(log.get(name,0),float(mag.max())),4)
                E=edges(p.F);d_=np.bincount(E.ravel(),minlength=n0).astype(float);d_[d_==0]=1;s_=push.copy()
                for _ in range(5 if name!='pants' else 8):
                    Z_=np.zeros_like(s_);np.add.at(Z_,E[:,0],s_[E[:,1]]);np.add.at(Z_,E[:,1],s_[E[:,0]]);s_=s_*.5+Z_/d_[:,None]*.5;m_=np.linalg.norm(s_,axis=1)<mag*(.92 if name!='pants' else .72);s_[m_]=push[m_]
                if 'pid' in p.A:
                    lip=np.nonzero(p.A['pid']>1.5)[0];ed_=np.nonzero(p.A['pid']<1.5)[0]
                    if len(lip):s_[lip]=s_[ed_[cKDTree(p.P[ed_]).query(p.P[lip])[1]]]
                p.P=p.P+s_
    # what a top always covers sits a little deeper than it was draped, so the simplified meshes cannot cross
    for p in by.get('pants',[])+by.get('head',[]):
        k=smooth(p.waist-.075,p.waist+.02,p.P[:,1])*.027 if p.name=='pants' else smooth(p.neck-.005,p.neck-.045,p.P[:,1])*.010;p.P=p.P-normals(p.P,p.F)*k[:,None]
    for t in tops[:-1]:          # and a shirt keeps well behind the vest or jacket over it
        for p in by[t]:
            if 'arm' in p.A:k=smooth(p.neck_-.05,p.neck_-.16,p.P[:,1])*smooth(.35,.15,p.A['arm'])*.009;p.P=p.P-normals(p.P,p.F)*k[:,None]
    ct=c['layers'][-1].get('coat',0)
    if tops and ct<.1:          # what comes out from under a hem is no wider than the hem: hips stood out below it like ears
        o_=by[tops[-1]][0];hy=np.percentile(o_.P[o_.A['arm']<.3][:,1],4) if 'arm' in o_.A else o_.P[:,1].min()
        for p in by.get('pants',[]):k=smooth(hy-.20,hy+.01,p.P[:,1])*.011*smooth(.05,.12,np.abs(p.P[:,0]));p.P=p.P-normals(p.P,p.F)*k[:,None]
    if ct>.1:          # a long coat or apron: the legs swing under it, so the trousers are narrower there
        hy=by[tops[-1]][0].P[:,1].min()
        for p in by.get('pants',[]):k=smooth(hy-.03,hy+.06,p.P[:,1])*.014;p.P=p.P-normals(p.P,p.F)*k[:,None]
    print('  settle',log)
def oneview(path):
    """all animation tracks in one buffer view, and no field that only repeats a default: some 15 KB less text in each file"""
    b=open(path,'rb').read();n=struct.unpack('<I',b[12:16])[0];g=json.loads(b[20:20+n]);bn=b[28+n:];A=g['accessors'];V=g['bufferViews'];an={s[k] for a in g['animations'] for s in a['samplers'] for k in('input','output')};out=bytearray();nv=[];mp={};pool=bytearray();seen={}
    for i,a in enumerate(A):
        v=V[a['bufferView']];d=bn[v['byteOffset']+a.get('byteOffset',0):][:v['byteLength']]
        if i in an:
            if d not in seen:
                seen[d]=len(pool);pool+=d+b'\0'*(-len(d)%4)
            a['bufferView']=-1;a['byteOffset']=seen[d]
        else:
            if a['bufferView'] not in mp:mp[a['bufferView']]=len(nv);nv.append(dict(v,byteOffset=len(out)));out+=d+b'\0'*(-len(d)%4)
            a['bufferView']=mp[a['bufferView']]
    for im in g.get('images',[]):
        v=V[im['bufferView']];d=bn[v['byteOffset']:][:v['byteLength']];im['bufferView']=len(nv);nv.append(dict(v,byteOffset=len(out)));out+=d+b'\0'*(-len(d)%4)
    for a in A:
        if a['bufferView']<0:a['bufferView']=len(nv)
    nv.append({'buffer':0,'byteOffset':len(out),'byteLength':len(pool)});out+=pool
    # equal accessors once
    key={};new=[];ix=[]
    for a in A:
        k=json.dumps(a,sort_keys=True)
        if k not in key:key[k]=len(new);new.append(a)
        ix.append(key[k])
    for a in g['animations']:
        q={};S=[]
        for ch in a['channels']:
            s=a['samplers'][ch['sampler']];k=(ix[s['input']],ix[s['output']])
            if k not in q:q[k]=len(S);S.append({'input':k[0],'output':k[1]})
            ch['sampler']=q[k]
        a['samplers']=S
    for m in g['meshes']:
        for p in m['primitives']:p['attributes']={k:ix[i] for k,i in p['attributes'].items()};p['indices']=ix[p['indices']]
    for s in g['skins']:s['inverseBindMatrices']=ix[s['inverseBindMatrices']]
    g['accessors']=new;g['bufferViews']=nv;g['buffers']=[{'byteLength':len(out)}];j=json.dumps(g,separators=(',',':')).encode();j+=b' '*(-len(j)%4);open(path,'wb').write(struct.pack('<III',0x46546C67,2,28+len(j)+len(out))+struct.pack('<II',len(j),0x4E4F534A)+j+struct.pack('<II',len(out),0x004E4942)+bytes(out))
def tints(c):
    """other colours for the outer garment and the trousers, as factors on the painted ones; they travel in the material name"""
    f=lambda a,b:','.join('%.2f'%min(q,9) for q in (dull(a)+.004)/(dull(b)+.004));return ''.join('|%s;%s'%(f(a,c['layers'][-1]['c']),f(b,c['bottom']['c'])) for a,b in c.get('alt',[]))
def json_verts(p):
    b=open(p,'rb').read();g=json.loads(b[20:20+struct.unpack('<I',b[12:16])[0]]);return [g['accessors'][q['attributes']['POSITION']]['count'] for m in g['meshes'] for q in m['primitives']]
def build(c,outdir,work):
    c=dict(c,skin=skintone(c['skin']));bpy.ops.wm.read_factory_settings(use_empty=True);propside(next((s for s,k in c.get('grip',{}).items() if k in('phone','cup','ice','laptop')),'R'));V=shape(c);pose,H0=stand(c,V);R,H=pose(1.);VP=lbs(V,WF,R,H,H0);J={n:H[s] for n,s,_ in RB};J['lids']=np.array([0,J['lids'][1],(H['eye.L'][2]+H['eye.R'][2])/2]);J['eyes']=J['lids'].copy()
    parts=[];hold={};sole=.022
    if 'layers' in c:
        import pcloth,phair
        if not os.path.exists(work+'/strands.png'):phair.strandtex(work+'/strands.png')
        parts,hold,sole=pcloth.dress(c,V,VP,J,R,H,H0,pose);parts=phair.hairparts(c,VP,parts)+parts
    skin=[pface.headpart(c,VP,W)]+pface.handparts(c,V,VP,W,R,c.get('sleeve',1.))
    if '_all' in c:
        for m in c['_all']:
            if m.name!='pants' and m.F:
                t=pcloth.bvh(m.A['P'],m.F)
                for p in skin:p.sub(nohole(p.F,pcloth.hide(p.P,p.F,t,.055 if p.name=='head' else .09,7 if p.name=='head' else 1)))
    hd=skin[0];X=hd.A['X'];e=X[:,1]-pface.hairline(c)(X)
    if any(q.name=='hair' for q in parts) and c['style'] not in('coils','buzz','bald'):hd.sub([f for f in hd.F if e[f].min()<.22])
    parts=skin+pface.eyeparts(c,VP)+parts
    hold.setdefault('eye',(H['eye.L']+H['eye.R'])/2)
    for h in hold.values():
        if isinstance(h,dict):h['eye']=hold['eye']
    CL,sp,_=pmove.clips(c,J,sole,{k:v for k,v in hold.items() if k in 'LR'})
    parts[0].neck=J['neck'][1]+.01
    for q in parts:q.neck_=J['neck'][1]
    for q in parts:q.waist=(J['thigh.L'][1]+J['thigh.R'][1])/2-.01
    for q in parts:
        if q.name=='pants' and c['bottom'].get('cut'):q.sub([f for f in q.F if q.A['X'][f][:,1].max()<c['bottom']['cut']])          # what a close shirt hides: the waistband showed through it
    settle(c,parts,J,CL)
    hd=skin[0];hd.fold=.9;cover=[pcloth.bvh(q.P if q.mat==0 else q.lP,[list(map(int,f)) for f in(q.F if q.mat==0 else q.lF)]) for q in parts if q.name in('head','hat','brim','hair','sheet','hijab') or q.name[:3]=='eye'];hd.A['up'],hd.A['cav']=pface.occluded(hd.P,hd.F,cover)
    for q in skin[1:]:
        if q.name[:4]=='hand':q.A['cav']=pface.occluded(q.P,q.F,[pcloth.bvh(q.P,q.F)],False)[1]
    al=c.get('alt',[]);tn=max([q.name for q in parts if q.name.startswith('top')],default='')
    for q in parts:
        if q.name[:4] in('hand','legs'):q.tint=.86          # .84 to .935 is skin, from dry to where it shines a little
        if q.name=='head':q.tint=.89
        if q.name[:3]=='eye':q.tint=.96
        if q.name[:4]=='shoe' and rgb(c['shoe']['c']).mean()>.12:q.tint=.15          # light shoes get one of six colours in the game (main.js)
        if al and q.name==tn:q.tint=.66
        if al and q.name=='pants':q.tint=.33
    m0,hair,im,sc=assemble(c,parts,work);im[:9,:9]=1;cv2.imwrite(work+'/%s_atlas.png'%c['n'],(srgb(im)[:,:,::-1]*255+.5).astype('u1'))
    ao=pmove.rig(c,J,CL);bo=joinparts('body',m0+hair);A=mat('person'+('#pram' if c.get('stroller') else '')+tints(c),bpy.data.images.load(work+'/%s_atlas.png'%c['n']));bo.data.materials.append(A)
    if hair:bo.data.materials.append(mat('hair',bpy.data.images.load(work+'/strands.png'),True));bo.data.polygons.foreach_set('material_index',np.concatenate([np.full(len(p.lF),p.mat) for p in m0+hair]).astype(int))
    lo=lodmesh(m0,im,hair);lo.data.materials.clear();lo.data.materials.append(A)
    for o in(bo,lo):o.parent=ao;m=o.modifiers.new('arm','ARMATURE');m.object=ao
    p=f'{outdir}/{c["n"]}.glb';bpy.ops.export_scene.gltf(filepath=p,export_format='GLB',export_yup=True,export_animations=True,export_animation_mode='NLA_TRACKS',export_vertex_color='ACTIVE',export_normals=True,export_texcoords=True,export_skins=True,export_influence_nb=4,export_optimize_animation_size=False,export_image_format='AUTO')
    raw=os.path.getsize(p);squeeze(p);oneview(p);tris={}
    if not c.get('stroller'):pseat.add(p)          # sit, lean, kneel and reach
    pstrap.fix(p)          # straps stay on the trunk when an arm goes up
    pslim.slim(p);punder.run(p)
    for q in m0+hair:k=q.name;tris[k]=tris.get(k,0)+len(q.lF)
    for q in('_all','_outer'):c.pop(q,None)
    return sp,dict(tris=sum(tris.values()),lod=len(lo.data.polygons),verts=sum(json_verts(p)),raw=raw//1024,kb=os.path.getsize(p)//1024,atlas=0,pxm=round(sc),parts=tris)
if __name__=='__main__':
    from cast import CAST
    sel=sys.argv[1:];out=os.environ.get('OUT',os.path.join(os.path.dirname(os.path.abspath(__file__)),'people'));work='/tmp/ppl/work';os.makedirs(work,exist_ok=True);os.makedirs(out,exist_ok=True);mp=out+'/meta.json';meta=json.load(open(mp)) if os.path.exists(mp) else {}
    for c in CAST:
        if sel and c['n'] not in sel:continue
        t=time.time();sp,i=build(c,out,work);meta[c['n']]=round(sp,3);print(c['n'],'speed',round(sp,3),i,round(time.time()-t),'s',flush=True)
        json.dump({k:meta[k] for k in sorted(meta,key=lambda k:int(k[1:]))},open(mp,'w'))
