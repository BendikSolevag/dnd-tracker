"""Sculpt a miniature as a signed-distance field, then mesh it.

Metres, Z up, facing -Y; the figure's right is -X. Every call adds to (or cuts from) one
shared volume, so the result is a single solid. `k` is the blend radius in metres: 0 for a
hard seam, .02-.05 for flesh.

A figure script does `from sdf import *`, places shapes, and ends with finish().
Arguments: voxel size (m), output file, simplify tolerance (m), region name.
"""
import sys, numpy as np
from skimage.measure import marching_cubes
H=float(sys.argv[1]); OUT=sys.argv[2]; TOL=float(sys.argv[3]) if len(sys.argv)>3 else 4e-4
MAXTRI=290_000
REGION={'all':((-.64,.74),(-.46,.56),(-.02,1.9)),'head':((-.2,.2),(-.2,.2),(1.45,1.9))}[sys.argv[4] if len(sys.argv)>4 else 'all']
ax=[np.arange(a,b,H,dtype=np.float32) for a,b in REGION]
D=np.full([len(a) for a in ax],.2,np.float32)
A=lambda *v:np.array(v,dtype=np.float32)
norm=lambda v:np.asarray(v,np.float32)/np.linalg.norm(v)
def smin(a,b,k): 
    if k<=0: return np.minimum(a,b)
    h=np.maximum(k-np.abs(a-b),0)/k; return np.minimum(a,b)-h*h*k*.25
smax=lambda a,b,k:-smin(-a,-b,k)
def region(c,r):
    s=[]
    for i in range(3):
        a=np.searchsorted(ax[i],c[i]-r[i]); b=np.searchsorted(ax[i],c[i]+r[i]); s.append(slice(a,b))
    if any(q.stop<=q.start for q in s): return None,None
    return tuple(s),(ax[0][s[0]][:,None,None],ax[1][s[1]][None,:,None],ax[2][s[2]][None,None,:])
def put(f,c,r,k=.004,cut=False):
    if np.isscalar(r): r=(r,)*3
    r=[q+.03+k for q in r]; s,p=region(c,r)
    if s is None: return
    d=np.broadcast_to(f(*p),D[s].shape).astype(np.float32)
    D[s]=smax(D[s],-d,k) if cut else smin(D[s],d,k)
# rotation helpers: rows are local axes
def frame(yaw=0,pitch=0,roll=0):
    y,p,r=np.radians([yaw,pitch,roll]); Rz=np.array([[np.cos(y),-np.sin(y),0],[np.sin(y),np.cos(y),0],[0,0,1]])
    Rx=np.array([[1,0,0],[0,np.cos(p),-np.sin(p)],[0,np.sin(p),np.cos(p)]]); Ry=np.array([[np.cos(r),0,np.sin(r)],[0,1,0],[-np.sin(r),0,np.cos(r)]])
    return (Rz@Rx@Ry).T
I3=np.eye(3)
def loc(c,R):
    return lambda x,y,z:[R[i,0]*(x-c[0])+R[i,1]*(y-c[1])+R[i,2]*(z-c[2]) for i in range(3)]
def ell(x,y,z,r):
    a=np.sqrt((x/r[0])**2+(y/r[1])**2+(z/r[2])**2)+1e-9; b=np.sqrt((x/r[0]**2)**2+(y/r[1]**2)**2+(z/r[2]**2)**2)+1e-9
    return a*(a-1)/b
def ellipsoid(c,r,R=I3,k=.004,cut=False):
    L=loc(c,R); put(lambda *p:ell(*L(*p),r),c,max(r) if R is not I3 else r,k,cut)
def capd(x,y,z,a,b,ra,rb):
    ab=b-a; t=np.clip(((x-a[0])*ab[0]+(y-a[1])*ab[1]+(z-a[2])*ab[2])/ab.dot(ab),0,1)
    return np.sqrt((x-a[0]-t*ab[0])**2+(y-a[1]-t*ab[1])**2+(z-a[2]-t*ab[2])**2)-(ra+(rb-ra)*t)
def cap(a,b,ra,rb=None,k=.004,cut=False):
    a,b=A(*a),A(*b); rb=ra if rb is None else rb; m=max(ra,rb)
    put(lambda x,y,z:capd(x,y,z,a,b,ra,rb),(a+b)/2,np.abs(b-a)/2+m,k,cut)
def path(P,radii,k=.004):
    for i in range(len(P)-1): cap(P[i],P[i+1],radii[i],radii[i+1],k)
def boxd(x,y,z,h,r=0):
    q=[np.abs(v)-(e-r) for v,e in zip((x,y,z),h)]
    return np.sqrt(sum(np.maximum(v,0)**2 for v in q))+np.minimum(np.maximum(np.maximum(q[0],q[1]),q[2]),0)-r
def box(c,h,R=I3,r=.004,k=.003,cut=False):
    L=loc(c,R); put(lambda *p:boxd(*L(*p),h,r),c,float(np.linalg.norm(h)),k,cut)
def torus(c,n,R0,r,k=.004,sq=(1,1)):
    n=norm(n); u=norm(np.cross(n,[0,0,1] if abs(n[2])<.9 else [1,0,0])); v=np.cross(n,u); L=loc(c,np.array([u,v,n]))
    def f(*p):
        x,y,z=L(*p); return np.sqrt((np.sqrt((x/sq[0])**2+(y/sq[1])**2)-R0)**2+z**2)-r
    put(f,c,R0*max(sq)+r,k)
def plate(c,r,cut,R=I3,rim=.005,band=.012,k=.002,extra=None,t=.012):
    """Ellipsoid shell trimmed by cut(x,y,z)<0 (local), with a raised rolled edge."""
    L=loc(c,R)
    def f(*p):
        x,y,z=L(*p); e=ell(x,y,z,r); q=cut(x,y,z)
        if extra: e=e-extra(x,y,z)
        body=np.maximum(np.maximum(e,-e-t),q); edge=np.sqrt(e**2+(q+band/2)**2)-band/2-rim*.2   # rolled, so it survives coarse grids
        return np.minimum(body,edge)
    put(f,c,max(r)+.02,k)
# cone-like elliptical wrap: radii interpolated over z; outward offset o, limited by mask
def wrap(zs,rx,ry,mask,o,cy=0,k=.002,tex=None,t=.02):
    z0,z1=min(zs),max(zs)
    def f(x,y,z):
        a=np.interp(z,zs,rx).astype(np.float32); b=np.interp(z,zs,ry).astype(np.float32); yy=y-cy
        rr=np.sqrt((x/a)**2+(yy/b)**2)+1e-6; e=(rr-1)*np.minimum(a,b)*.95-o
        if tex is not None: e=e-tex(x,yy,z,np.arctan2(x/a,-yy/b))
        return np.maximum(np.maximum(e,-e-t),mask(x,y,z))
    put(f,(0,cy,(z0+z1)/2),(max(rx)+o,max(ry)+o,(z1-z0)/2),k)
def scales(n,h,amp):
    def g(x,y,z,th):
        v=z/h; row=np.floor(v); fz=v-row; u=th*n/(2*np.pi)+.5*(row%2); fu=(u-np.floor(u)-.5)*2
        edge=.25+.6*fu**2                       # each scale hangs as a point
        return amp*(np.clip((fz-edge)*6,-1,1)*.5+.5)*(1-fz*.55)
    return g

def curve(ctrl,radii,n=10,k=.003):
    """Smooth tapered strand through control points (Catmull-Rom). Few straight capsules look like finger joints."""
    P=[np.asarray(p,float) for p in ctrl]; P=[2*P[0]-P[1]]+P+[2*P[-1]-P[-2]]; out=[]
    for i in range(1,len(P)-2):
        for t in np.linspace(0,1,n,endpoint=False):
            a,b,c,d=P[i-1:i+3]; out.append(.5*(2*b+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t**3))
    out.append(P[-2]); path(out,np.interp(np.linspace(0,1,len(out)),np.linspace(0,1,len(radii)),radii),k)

def finish(warp=None):
    """Mesh the volume, drop crumbs, simplify, and check that it is one watertight solid."""
    import manifold3d as M, struct
    global D
    np.maximum(D,-ax[2][None,None,:],out=D)                 # flat underside at z = 0
    v,f,_,_=marching_cubes(np.pad(D,1,constant_values=.1),0.0,spacing=(H,)*3); v+=np.array([a[0]-H for a in ax])
    if warp is not None: v=warp(v)
    make=lambda f:M.Manifold(M.Mesh(vert_properties=v.astype(np.float32),tri_verts=f.astype(np.uint32)))
    m=make(f)
    if m.volume()<0: m=make(f[:,::-1])
    assert m.status()==M.Error.NoError,m.status()
    parts=sorted(m.decompose(),key=lambda p:-p.volume()); m=parts[0]
    for p in parts[1:]:
        b=p.bounding_box(); size=max(b[i+3]-b[i] for i in range(3))
        if p.volume()>0 and size>.01: print('LOOSE PIECE DROPPED at',[round((b[i]+b[i+3])/2,2) for i in range(3)],'size',round(size,3))
    n0=m.num_tri(); m=m.simplify(TOL); tol=TOL
    while m.num_tri()>MAXTRI: tol*=1.2; m=m.simplify(tol)   # the wiki auto-loads files up to 15 MB
    out=m.to_mesh(); V=out.vert_properties[:,:3]; T=V[out.tri_verts]
    rec=np.zeros(len(T),dtype=[('n','<f4',3),('v','<f4',(3,3)),('a','<u2')]); rec['v']=T
    open(OUT,'wb').write(bytes(80)+struct.pack('<I',len(T))+rec.tobytes())
    b=m.bounding_box(); print('triangles',n0,'->',len(T),f'({(84+50*len(T))/1e6:.1f} MB) one watertight solid; min',[round(q,3) for q in b[:3]],'max',[round(q,3) for q in b[3:]])
