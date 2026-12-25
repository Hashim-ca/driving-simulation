"""python3 pslim.py [p0 p3 ...]  packs finished people: positions as 16-bit numbers (0.03 mm steps; the skin's bind matrices scale them back), and the hair strands,
the same picture for everybody, only in p0 (textures.js hands it to the others). mkpeople.py calls it; running it twice changes nothing."""
import io,json,os,struct,sys
import numpy as np
from PIL import Image
KEEP='p0'
def slim(path):
    b=open(path,'rb').read();n=struct.unpack('<I',b[12:16])[0];g=json.loads(b[20:20+n]);bn=b[28+n:];A=g['accessors'];V=[bytes(bn[v.get('byteOffset',0):v.get('byteOffset',0)+v['byteLength']]) for v in g['bufferViews']];size=len(b)
    pos=sorted({p['attributes']['POSITION'] for m in g['meshes'] for p in m['primitives']})
    if A[pos[0]]['componentType']==5126:
        def read(a):
            v=g['bufferViews'][a['bufferView']];return np.frombuffer(V[a['bufferView']],'<f4',a['count']*3,a.get('byteOffset',0)).reshape(-1,3) if v.get('byteStride',12)==12 else None
        P={i:read(A[i]) for i in pos};assert all(p is not None for p in P.values())
        assert len({A[i]['bufferView'] for i in pos})==len(pos)          # a view of its own each
        lo=np.min([p.min(0) for p in P.values()],0);hi=np.max([p.max(0) for p in P.values()],0);c=((lo+hi)/2).astype(float);s=float((hi-lo).max()/2)*1.0001
        for i,p in P.items():
            q=np.round((p-c)/s*32767).astype('<i2');o=np.zeros((len(q),4),'<i2');o[:,:3]=q;a=A[i];V[a['bufferView']]=o.tobytes();g['bufferViews'][a['bufferView']]['byteStride']=8
            a.pop('byteOffset',None);a.update(componentType=5122,normalized=True,min=[int(x) for x in q.min(0)],max=[int(x) for x in q.max(0)])
        M=np.diag([s,s,s,1.]);M[:3,3]=c
        for i in {k['inverseBindMatrices'] for k in g['skins']}:
            a=A[i];o=a.get('byteOffset',0);k=a['count'];I=np.frombuffer(V[a['bufferView']],'<f4',k*16,o).reshape(k,4,4).transpose(0,2,1).astype(float)@M;V[a['bufferView']]=V[a['bufferView']][:o]+I.transpose(0,2,1).astype('<f4').tobytes()+V[a['bufferView']][o+k*64:]
            a.pop('min',None);a.pop('max',None)
        assert 'KHR_mesh_quantization' in g['extensionsRequired']
    if os.path.basename(path)[:-4]!=KEEP:
        for im in g['images']:
            if im.get('name','').startswith('strands') and Image.open(io.BytesIO(V[im['bufferView']])).size[0]>4:
                f=io.BytesIO();Image.new('RGBA',(4,4),(128,128,128,255)).save(f,'PNG');V[im['bufferView']]=f.getvalue();im['mimeType']='image/png'
    for a in g['animations']:
        for s_ in a['samplers']:
            if s_.get('interpolation')=='LINEAR':del s_['interpolation']          # what a reader assumes anyway
    out=bytearray()
    for v,d in zip(g['bufferViews'],V):v['byteOffset']=len(out);v['byteLength']=len(d);out+=d+b'\0'*(-len(d)%4)
    g['buffers']=[{'byteLength':len(out)}];j=json.dumps(g,separators=(',',':')).encode();j+=b' '*(-len(j)%4)
    open(path,'wb').write(struct.pack('<III',0x46546C67,2,28+len(j)+len(out))+struct.pack('<II',len(j),0x4E4F534A)+j+struct.pack('<II',len(out),0x004E4942)+bytes(out));return size,os.path.getsize(path)
if __name__=='__main__':
    d=os.environ.get('OUT',os.path.join(os.path.dirname(os.path.abspath(__file__)),'people'))
    for n in sys.argv[1:] or [f[:-4] for f in sorted(os.listdir(d)) if f.endswith('.glb')]:print(n,*slim(f'{d}/{n}.glb'))
