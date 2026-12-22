import json,matplotlib;matplotlib.use('Agg');import matplotlib.pyplot as plt,numpy as np
from matplotlib.collections import PolyCollection,LineCollection
c=json.load(open('../../src/city.json'));f,a=plt.subplots(figsize=(19,16));a.set_facecolor('#444')
def tr(t,col,z):
    v=np.array(t[0]).reshape(-1,2)/100;i=np.array(t[1],int).reshape(-1,3)
    if len(i):a.add_collection(PolyCollection(v[i],facecolors=col,edgecolors='none',zorder=z))
tr(c['side'],'#c8c4b8',1);tr(c['isl'],'#aaa38f',2);tr(c['sf']['grass'],'#6a4',3);tr(c['sf']['path'],'#ddd',4);tr(c['sf']['play'],'#c84',5)
C=['#fff','#fc0','#4b6','#c43'];m=np.array(c['mk']).reshape(-1,9)
for k in range(4):q=m[m[:,0]==k][:,1:].reshape(-1,4,2)/100;a.add_collection(PolyCollection(q,facecolors=C[k],zorder=2+(k<2)))
for b in c['b']:
    for e in b[8]:a.plot([e[0]/100,e[2]/100],[e[1]/100,e[3]/100],c={0:'#888',1:'#36c',2:'#d22'}[e[4]],lw=1.1,zorder=6)
for t in c['trees']:a.plot(t[0]/100,t[1]/100,'o',c='#174',ms=2.5,zorder=5)
p=np.array(c['parked'])/100;a.plot(p[:,0],p[:,1],'s',c='#09f',ms=2.5,zorder=5)
for s in c['shops']:a.text(s[0]/100,s[1]/100,s[4] or s[5],fontsize=5,zorder=9,color='#006')
for l in c['lanes']:v=np.array(l[2:]).reshape(-1,2)/100;a.plot(v[:,0],v[:,1],c='m',lw=.6,zorder=7)
for l in c['rail']:v=np.array(l[1:]).reshape(-1,2)/100;a.plot(v[:,0],v[:,1],c='c',lw=.8,zorder=7)
for l in c['loops']:v=np.array(l).reshape(-1,2)/100;a.plot(v[:,0],v[:,1],c='#a60',lw=.4,zorder=7)
tr(c['water'],'#48a',0.5);tr(c['docks'],'#a86',1);[a.plot(np.array(l)[::2]/100,np.array(l)[1::2]/100,c='k',lw=1.5,zorder=8) for l in c['shore']];a.set_xlim(260,1060);a.set_ylim(330,-330);a.set_aspect('equal');plt.tight_layout();plt.savefig('/tmp/map.png',dpi=88)
