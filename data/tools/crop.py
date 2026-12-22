"""python3 crop.py x0 x1 z0 z1 out.png [plan]   aerial photo (USGS NAIP, public domain) in game metres with a labelled grid.
With 'plan' the current game plan is drawn over it: buildings red, sidewalks/kerbs yellow, grass green, trees dots, shops blue."""
import os,sys,cv2,numpy as np,json
from PIL import Image,ImageDraw,ImageFont
D=os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),'raw','');x0,x1,z0,z1=map(float,sys.argv[1:5]);out=sys.argv[5];a=cv2.imread(D+'aer/naip_local.png')
c=a[int((z0+456)/.4):int((z1+456)/.4),int((x0+440)/.4):int((x1+440)/.4)];k=min(1500/c.shape[1],1500/c.shape[0]);c=cv2.resize(c,None,fx=k,fy=k,interpolation=cv2.INTER_CUBIC)
lo,hi=np.percentile(c,(1,99));c=np.clip((c.astype('f4')-lo)*255/(hi-lo),0,255).astype('u1');s=k/.4
im=Image.fromarray(c[:,:,::-1]);d=ImageDraw.Draw(im,'RGBA');P=lambda x,z:((x-x0)*s,(z-z0)*s)
if len(sys.argv)>6:
    C=json.load(open(os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))),'src','city.json')));pts=lambda L:[P(L[i]/100,L[i+1]/100) for i in range(0,len(L),2)]
    for L in C['kerb']:d.line(pts(L),fill=(255,220,0,255),width=2)
    for t in():
        V,I=C['sf'][t]
        for i in range(0,len(I),3):d.polygon([P(V[I[i+q]*2]/100,V[I[i+q]*2+1]/100) for q in range(3)],fill=(0,200,60,70))
    KC=dict(lawn=(60,200,60),planting=(120,70,40),hedge=(20,110,30),brick=(230,90,120),concrete=(230,230,230),asphalt=(60,60,80),parking=(70,70,150),deck=(200,140,70),pool=(0,200,255),dirt=(180,140,90),gravel=(220,200,150),driveway=(120,120,120),track=(0,160,60),stone=(200,200,255),play=(255,120,0))
    for t,(V,I) in C.get('site',{}).get('ground',{}).items():
        for i in range(0,len(I),3):d.polygon([P(V[I[i+q]*2]/100,V[I[i+q]*2+1]/100) for q in range(3)],fill=KC.get(t,(255,0,255))+(150,))
    for i,b in enumerate(C['b']):
        for e in b[8]:d.line([P(e[0]/100,e[1]/100),P(e[2]/100,e[3]/100)],fill=(255,40,40,255),width=2)
        X=[e[0]/100 for e in b[8]];Z=[e[1]/100 for e in b[8]];d.text(P(sum(X)/len(X),sum(Z)/len(Z)),str(C['bid'][i] or f'#{i}'),fill=(255,255,255,255))
    for t in C['trees']:x,y=P(t[0]/100,t[1]/100);d.ellipse((x-3,y-3,x+3,y+3),fill=(0,120,255,255))
    for q in C['shops']:x,y=P(q[0]/100,q[1]/100);d.rectangle((x-3,y-3,x+3,y+3),fill=(80,120,255,255))
st=next(g for g in(5,10,20,50,100) if (x1-x0)/g<=22);g=np.ceil(x0/st)*st
while g<x1:
    x=P(g,0)[0];d.line((x,0,x,im.height),fill=(255,255,255,60));d.text((x+2,2),str(int(g)),fill=(255,255,0,255));g+=st
g=np.ceil(z0/st)*st
while g<z1:
    y=P(0,g)[1];d.line((0,y,im.width,y),fill=(255,255,255,60));d.text((2,y+2),str(int(g)),fill=(255,255,0,255));g+=st
im.save(out)
