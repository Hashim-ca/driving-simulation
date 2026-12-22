# local frame: metres, right-handed. x = toward 2nd St (NE), z = toward King St (SE). origin at 3rd & Brannan-ish centre
import math,json
from shapely.geometry import shape,Polygon,Point,LineString,MultiPolygon
from shapely.ops import unary_union
A={('2','Bry'):(37.7830916,-122.39362),('4','Bry'):(37.7795294,-122.3981438),('2','Kin'):(37.7799124,-122.3892955),('4','Kin'):(37.7763672,-122.3941896)}
O=(37.7797,-122.3938)
ky=110990.;kx=111320*math.cos(math.radians(O[0]))
def en(lat,lon):return((lon-O[1])*kx,(lat-O[0])*ky)
a=en(*A['2','Bry']);b=en(*A['4','Bry']);L=math.hypot(b[0]-a[0],b[1]-a[1]);ux=(b[0]-a[0])/L;uy=(b[1]-a[1])/L
# z axis: right-hand set so x × y(up) ; z = SE = rotate
def loc(lat,lon):
    e,n=en(lat,lon);return(-(e*ux+n*uy), e*(-uy)+n*ux)   # rotate +90 of u -> SW rotated CCW = SE
def lshape(g):
    from shapely.ops import transform
    import numpy as np
    def f(x,y,z=None):
        x=np.asarray(x);y=np.asarray(y);e=(x-O[1])*kx;n=(y-O[0])*ky
        return -(e*ux+n*uy), -e*uy+n*ux
    return transform(f,g)
