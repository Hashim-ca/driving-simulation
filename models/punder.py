"""python3 punder.py people/p0.glb ...  The far model of finished figures: what lies under the outer garment is moved 16 mm under it, so that the coarse triangles cannot cross. mkpeople.py calls it"""
import json,struct,sys,numpy as np
from scipy.spatial import cKDTree
T={5120:'i1',5121:'u1',5122:'<i2',5123:'<u2',5126:'<f4'};K={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}
def run(f,deep=.016):
    b=bytearray(open(f,'rb').read());n=struct.unpack('<I',b[12:16])[0];g=json.loads(b[20:20+n]);J=[g['nodes'][j]['name'] for j in g['skins'][0]['joints']]
    def view(i):
        a=g['accessors'][i];v=g['bufferViews'][a['bufferView']];t=T[a['componentType']];k=K[a['type']];z=np.dtype(t).itemsize;return np.ndarray((a['count'],k),t,b,28+n+v.get('byteOffset',0)+a.get('byteOffset',0),(v.get('byteStride',k*z),z))
    nd=g['skins'][0]['inverseBindMatrices'];a=g['accessors'][nd];ib=np.frombuffer(bytes(b),'<f4',16,28+n+g['bufferViews'][a['bufferView']].get('byteOffset',0)+a.get('byteOffset',0)).reshape(4,4);s=np.linalg.norm(ib[0,:3])/32767
    q=next(m for m in g['meshes'] if m['name'].startswith('lod'))['primitives'][0];A=q['attributes'];raw=view(A['POSITION']);P=raw[:,:3].astype(float)*s;C=view(A['COLOR_0'])[:,3].astype(int);W=view(A['WEIGHTS_0']).astype(float)/255;j=view(A['JOINTS_0']);F=view(q['indices']).ravel().astype(int).reshape(-1,3);N=view(A['NORMAL'])[:,:3]/127.
    arm=(W*np.isin(j,[i for i,x in enumerate(J) if x[:3] in('arm','for','han')])).sum(1);leg=(W*np.isin(j,[i for i,x in enumerate(J) if x[:4] in('shin','foot','toe.')])).sum(1);trunk=(W*np.isin(j,[i for i,x in enumerate(J) if x in('hips','spine','chest') or x[:3] in('thi','sho')])).sum(1)
    out=np.abs(C-168)<8;of=F[out[F].all(1)&(arm[F].max(1)<.5)]
    if not len(of):print(f,'no outer garment');return
    r=np.random.default_rng(1);A3=P[of];ar=np.linalg.norm(np.cross(A3[:,1]-A3[:,0],A3[:,2]-A3[:,0]),axis=1)/2;fn=np.cross(A3[:,1]-A3[:,0],A3[:,2]-A3[:,0]);fn/=np.linalg.norm(fn,axis=1)[:,None]+1e-12;fn*=np.sign((fn*N[of].mean(1)).sum(1))[:,None];k=r.choice(len(of),40000,p=ar/ar.sum());u=r.random((40000,2));u=np.where(u.sum(1)[:,None]>1,1-u,u);S=A3[k,0]+(A3[k,1]-A3[k,0])*u[:,:1]+(A3[k,2]-A3[k,0])*u[:,1:];tr=cKDTree(S);SN=fn[k]
    x=np.nonzero((~out)&(trunk>.55)&((np.abs(C-84)<8)|(C>250)))[0]
    # straps, bags and badges lie on top: only what is mostly under it already
    uv=view(A['TEXCOORD_0']);_,isl=np.unique(np.round(P/1e-4).astype(int),axis=0,return_inverse=True)
    par=np.arange(isl.max()+1)
    def fd(a):
        while par[a]!=a:par[a]=par[par[a]];a=par[a]
        return a
    for t in isl.ravel()[F]:
        a0=fd(t[0]);par[fd(t[1])]=a0;par[fd(t[2])]=a0
    comp=np.array([fd(i) for i in isl.ravel()]);d,i=tr.query(P);h=((P-S[i])*SN[i]).sum(1);lat=np.sqrt(np.maximum(d*d-h*h,0));moved=0;mv=np.zeros_like(P)
    for c in np.unique(comp[x]):
        y=x[comp[x]==c];ne=y[(lat[y]<.012)&(d[y]<.05)]
        if len(ne)<3 or np.median(h[ne])>-.0005 and (np.abs(C[ne]-84)>8).all():continue          # on top of it
        z=ne[h[ne]>-deep];mv[z]=SN[i[z]]*(-deep-h[z])[:,None];moved+=len(z)
    raw[:,:3]=np.round((P+mv)/s);open(f,'wb').write(b);print(f[-7:],'moved',moved,'of',len(x),'most mm',round(float(np.linalg.norm(mv,axis=1).max()*1000)))
if __name__=='__main__':
    for f in sys.argv[1:]:run(f)
