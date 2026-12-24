# How strong each engine order is, how loud and how bright, at fixed revs and loads: node tests/engine.js /tmp/x steady && python3 tests/orders.py /tmp/x
# phoneA: loudness (A-weighted) through a small speaker that plays little below 400 Hz
import numpy as np,json,sys
SR=48000
def load(p):
    a=np.fromfile(p+'.f32',dtype='<f4').reshape(-1,2).astype(float);return a,json.load(open(p+'.json'))
def A(f):
    f2=f*f;r=12194**2*f2*f2/((f2+20.6**2)*np.sqrt((f2+107.7**2)*(f2+737.9**2))*(f2+12194**2)+1e-30);return 20*np.log10(r+1e-12)+2
def spec(x,n=None):
    w=np.hanning(len(x));X=np.abs(np.fft.rfft(x*w))/ (w.sum()/2);return np.fft.rfftfreq(len(x),1/SR),X
def orders(x,rpm,O=np.arange(.5,24.5,.5)):
    f,X=spec(x);fr=rpm/60;out=[]
    for o in O:
        b=max(1.2,fr*o*.012);m=(f>fr*o-b)&(f<fr*o+b);out.append(np.sqrt((X[m]**2).sum()/1.5))
    return O,np.array(out)
def phone(x): # small speaker: 2nd order highpass about 450 Hz with a hump near 900, and 2-4 kHz up a little
    f=np.fft.rfftfreq(len(x),1/SR);s=1j*f/420;H=s*s/(s*s+s/1.0+1);H=H*(1+.35*np.exp(-(np.log2(np.maximum(f,1)/3000))**2/.6))/(1+(f/14000)**4);return np.fft.irfft(np.fft.rfft(x)*H,len(x))
def rms(x):return 10*np.log10((x**2).mean()+1e-20)
def loud(x):
    f=np.fft.rfftfreq(len(x),1/SR);return rms(np.fft.irfft(np.fft.rfft(x)*10**(A(f)/20),len(x)))
p=sys.argv[1];a,j=load(p);P=j['P'];np.set_printoptions(linewidth=250,suppress=True)
print('rpm load | rms dBA phoneA crest | centroid | dB of order rel. to order 3: .5 1 1.5 2 2.5 3 3.5 4 4.5 5 5.5 6 6.5 7 7.5 9 10.5 12 15 18 | share of 3 6 9, of 1.5 4.5 7.5, of the rest, of noise, dB | L/R corr | share of 2-4.5 and 4.5-12 kHz, dB')
for i,(n,l) in enumerate(P):
    s=a[int((3+3*i+.6)*SR):int((3+3*i+2.9)*SR)];m=s.mean(1);n0=n
    best=max(np.linspace(n*.985,n*1.015,121),key=lambda r:orders(m,r,np.arange(3,16,3))[1].sum());O,L=orders(m,best);d=20*np.log10(L/L[5]+1e-9)
    f,X=spec(m);X2=X**2;k=(f>60)&(f<12000);cen=(f*X2)[k].sum()/X2[k].sum();b=lambda lo,hi:10*np.log10(X2[(f>lo)&(f<hi)].sum()/X2[k].sum())
    pk=np.abs(m).max();sel=[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,17,20,23,29,35];
    tot=sum(L**2);main=sum((L**2)[5::6]);bank=sum((L**2)[2::6]);oth=tot-main-bank;fl=X2[k].sum()/1.5
    print(f'{n:5d} {l:.1f} | {rms(m):6.1f} {loud(m):6.1f} {loud(phone(m)):6.1f} {20*np.log10(pk)-rms(m):5.1f} | {cen:5.0f} | '+' '.join(f'{d[q]:4.0f}' for q in sel)+f' | 3n {10*np.log10(main/fl):4.0f} 1.5n {10*np.log10(bank/fl):4.0f} rest {10*np.log10(oth/fl):4.0f} noise {10*np.log10(max(1e-9,1-tot/fl)):4.0f} | {np.corrcoef(s[:,0],s[:,1])[0,1]:.2f} | {b(2000,4500):4.0f} {b(4500,12000):4.0f}')
