import subprocess,numpy as np,math,json,sys
from geo import *
pip=None
import cv2
def inv(x,z):
    e=-x*ux-z*uy;n=-x*uy+z*ux;return O[0]+n/ky,O[1]+e/kx
X0,X1,Z0,Z1=-440,1240,-456,440
R=6378137.;mx=lambda lo:math.radians(lo)*R;my=lambda la:math.log(math.tan(math.pi/4+math.radians(la)/2))*R
cs=[inv(a,b) for a in(X0,X1) for b in(Z0,Z1)];bx0=min(mx(c[1]) for c in cs)-20;bx1=max(mx(c[1]) for c in cs)+20;by0=min(my(c[0]) for c in cs)-20;by1=max(my(c[0]) for c in cs)+20
def grab(url,out):
    r=subprocess.run(['curl','-s','-m','120','-o',out,'-w','%{http_code} %{size_download} %{content_type}',url],capture_output=True,text=True).stdout;print(out,r);return r.startswith('200')
def mosaic(base,px,name,extra,fmt):
    n=3;W=(bx1-bx0)/n;H=(by1-by0)/n;pw=int(W/px);ph=int(H/px);rows=[]
    for j in range(n):
        row=[]
        for i in range(n):
            b=f"{bx0+i*W},{by1-(j+1)*H},{bx0+(i+1)*W},{by1-j*H}";u=f"{base}/exportImage?bbox={b}&bboxSR=3857&imageSR=3857&size={pw},{ph}&format={fmt}&f=image{extra}"
            f=f'aer/{name}_{j}{i}.'+('tif' if fmt=='tiff' else 'png');ok=grab(u,f);im=cv2.imread(f,cv2.IMREAD_UNCHANGED);row.append(im)
        rows.append(np.hstack(row))
    return np.vstack(rows)
import os;os.makedirs('aer',exist_ok=True)
def warp(im,px,res,interp=cv2.INTER_LINEAR):
    w=int((X1-X0)/res);h=int((Z1-Z0)/res);gx,gz=np.meshgrid(X0+(np.arange(w)+.5)*res,Z0+(np.arange(h)+.5)*res)
    e=-gx*ux-gz*uy;n=-gx*uy+gz*ux;la=O[0]+n/ky;lo=O[1]+e/kx
    X=np.radians(lo)*R;Y=np.log(np.tan(np.pi/4+np.radians(la)/2))*R;spx=(bx1-bx0)/im.shape[1];spy=(by1-by0)/im.shape[0]
    return cv2.remap(im,((X-bx0)/spx-.5).astype('f4'),((by1-Y)/spy-.5).astype('f4'),interp)
a=mosaic('https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer',.38,'naip','','png')
if a.shape[2]==4:a=a[:,:,:3]
cv2.imwrite('aer/naip_local.png',warp(a,.38,.4));print('naip',a.shape)
d=mosaic('https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer',1.2,'dem','&pixelType=F32&interpolation=RSP_BilinearInterpolation','tiff')
D=warp(d.astype('f4'),1.2,1.0);np.save('aer/dem.npy',D);print('dem',D.shape,np.nanmin(D),np.nanmax(D),np.median(D))
