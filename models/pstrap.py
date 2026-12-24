"""Pedestrians part 7: straps lie on the trunk. The weights that a strap of a rucksack or a bag took from the sleeve next to it are given to the chest, or it would stretch out like a rod
whenever the arm goes up (people do that when they jump out of the way: src/folk.js).

python3 pstrap.py [p0 p5 ...]   corrects people/pN.glb where they lie: a few numbers of the skin change, nothing else. Running it twice changes nothing. mkpeople.py runs it on whoever it builds."""
import os,sys,numpy as np
from pseat import Glb,CT
def fix(path):
    G=Glb.__new__(Glb);import json,struct;b=open(path,'rb').read();l=struct.unpack('<I',b[12:16])[0];G.g=g=json.loads(b[20:20+l]);G.bin=bytearray(b[28+l:]);head=b[:28+l];jn=[g['nodes'][k]['name'] for k in g['skins'][0]['joints']];arms=[jn.index(n+s) for s in 'LR' for n in('arm.','forearm.','hand.')];n=0
    for m in g['meshes']:
        a=m['primitives'][0]['attributes'];V,J,W,I=G.get(a['POSITION']),G.get(a['JOINTS_0']).astype(int),G.get(a['WEIGHTS_0']),G.get(m['primitives'][0]['indices']).ravel().astype(int);w=np.unique(np.round(V*32767).astype(int),axis=0,return_inverse=True)[1].ravel();par=np.arange(w.max()+1)
        def f(x):
            while par[x]!=x:par[x]=par[par[x]];x=par[x]
            return x
        for x,y,z in w[I.reshape(-1,3)]:par[f(y)]=f(x);par[f(z)]=f(x)
        r=np.array([f(k) for k in w]);A=(W*np.isin(J,arms)).sum(1);c=g['accessors'][a['JOINTS_0']];v=g['bufferViews'][c['bufferView']];st=v.get('byteStride',4);o=v.get('byteOffset',0)+c.get('byteOffset',0);assert c['componentType']==5121
        for k in np.unique(r):
            q=np.flatnonzero(r==k);s=(A[q]>.05).mean();size=np.ptp(V[q],axis=0)
            if len(q)<=(200 if len(V)>3000 else 60) and .1<s<.6 and A[q].max()>.4 and size[1]>.4:          # long, thin and only here and there with the arm: a strap
                for i in q:
                    for t in range(4):
                        if J[i,t] in arms and W[i,t]>0:G.bin[o+i*st+t]=jn.index('chest');n+=1
    if n:open(path,'wb').write(head+bytes(G.bin))
    return n
if __name__=='__main__':
    out=os.environ.get('OUT',os.path.join(os.path.dirname(os.path.abspath(__file__)),'people'))
    for n in sys.argv[1:] or [f[:-4] for f in sorted(os.listdir(out)) if f.endswith('.glb')]:
        k=fix(f'{out}/{n}.glb')
        if k:print(n,k,'weights')
