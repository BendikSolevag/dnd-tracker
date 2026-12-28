# Bryn Alder, human fighter: sword over the shoulder, crested round shield, spare helmet on the hip.
from sdf import *

# ---------------------------------------------------------------- legs
hip={-1:A(-.105,0,.94),1:A(.105,0,.94)}; knee={-1:A(-.165,-.055,.53),1:A(.2,-.07,.53)}; ank={-1:A(-.215,.02,.11),1:A(.275,-.01,.11)}; toe={-1:norm([-.55,-1,0]),1:norm([.3,-1,0])}
mid=lambda a,b,t:a+(b-a)*t
for s in(-1,1):
    h,n,a,t=hip[s],knee[s],ank[s],toe[s]; yaw=np.degrees(np.arctan2(t[0],-t[1])); R=frame(yaw)
    cap(h,n,.105,.07,.02); cap(n,mid(n,a,.35),.066,.077,.02); cap(mid(n,a,.35),a,.077,.05,.02)
    # greave: outer shell with a front ridge
    c=mid(n,a,.42); L=loc(c,frame(yaw))
    def gre(x,y,z,L=L):
        X,Y,Z=L(x,y,z); w=np.interp(Z,[-.24,-.12,.06,.2],[.060,.064,.087,.079]).astype(np.float32)
        d=np.sqrt(X**2+(Y*.92)**2)-w-np.maximum(0,.014-np.abs(X)*.5)*(Y<0); return np.maximum(d,np.maximum(-.19-Z,Z-.115-.05*(Y<0)))
    put(gre,c,(.12,.12,.2),.004)
    for q,rr in((.80,.063),(.9,.063)): torus(mid(n,a,q),[0,0,1],rr,.014)
    # cuisse plates, stepping down the thigh
    for i,q in enumerate((.46,.62,.78)):
        c=mid(h,n,q)+A(0,-.012,0); plate(c,(.112-.006*i,.112-.006*i,.09),lambda x,y,z:np.maximum(-.028-z,y-.045),frame(yaw,-8),.004,.01)
    # poleyn: pointed knee with a wing
    c=n+A(0,-.012,0)
    plate(c,(.092,.1,.1),lambda x,y,z:np.maximum(np.abs(z+.0)-.085+.55*np.abs(x),y-.03),frame(yaw,-5),.005,.012,extra=lambda x,y,z:np.maximum(0,.02-np.abs(x)*.45))
    cap(c+R.T@A(.078*s,-.01,.0),c+R.T@A(.1*s,.02,.035),.03,.012,.012)
    # boot
    p=lambda f,z:(a[0]+t[0]*f,a[1]+t[1]*f,z)
    cap(p(0,.11),p(-.01,.05),.058,.052,.02); cap(p(0,.075),p(.13,.045),.056,.042,.03); ellipsoid(p(.155,.04),(.052,.062,.04),R,.03); ellipsoid(p(-.035,.04),(.044,.05,.04),R,.02)
    box(p(.07,.007),(.05,.115,.014),R,.012,.006); ellipsoid(p(.15,.006),(.058,.07,.018),R,.004)

# ---------------------------------------------------------------- torso
cap((0,0,.95),(0,0,1.05),.135,.125,.03); ellipsoid((0,0,1.3),(.2,.13,.21),k=.05); cap((-.2,0,1.42),(.2,0,1.42),.075,None,.05)
SK=([.6,.66,.8,.95,1.04],[.27,.262,.225,.178,.16],[.215,.21,.178,.138,.122])
wrap(*SK,lambda x,y,z:np.maximum(.66+.02*np.sin(np.arctan2(x,y)*7)-z,z-1.04),0,tex=scales(54,.03,.007),t=.04)
# tabard: bordered strips ending in a point
tab=lambda w:(lambda x,y,z:np.maximum(np.maximum(np.maximum(np.abs(x)-w,.585+(.115-w)*.9+.42*np.abs(x)-z),z-1.03),y))
wrap(*SK,tab(.115),.010,k=0); 
def strips(x,y,z):
    b=tab(.115)(x,y,z); edge=np.maximum(b,-(b+.022)); return np.minimum(edge,np.maximum(b,np.abs(x)-.013))
wrap(*SK,strips,.018,k=0)
wrap(*SK,lambda x,y,z:np.maximum(np.maximum(np.abs(x)-.09,.70+.4*np.abs(x)-z),np.maximum(-y,z-1.03)),.012,k=0)
# belly: scale mail with vertical straps
BL=([1.0,1.1,1.22,1.3],[.16,.168,.188,.2],[.122,.126,.135,.14])
wrap(*BL,lambda x,y,z:np.abs(z-1.15)-.15,.002,tex=scales(48,.028,.006))
for X in(-.125,-.045,.045,.125): wrap(*BL,lambda x,y,z,X=X:np.maximum(np.maximum(np.abs(x-X)-.014,np.abs(z-1.15)-.15),y),.011,k=.001)
# breastplate, pointed below, with a keel
plate((0,-.002,1.335),(.222,.162,.215),lambda x,y,z:np.maximum(np.maximum(-.13+.42*np.abs(x)-z,z-.135-.12*np.abs(x)),-.2-y),I3,.007,.016,.003,lambda x,y,z:np.maximum(0,.018-np.abs(x)*.16)*(y<0),.03)
ellipsoid((0,.005,1.45),(.165,.11,.075),k=.02)
torus((0,.012,1.515),(0,-.22,1),.083,.017,.008,(1,.92)); torus((0,.010,1.543),(0,-.2,1),.072,.013,.006,(1,.95))
cap((0,.022,1.48),(0,.012,1.64),.06,.054,.008)
# belt, buckle, pouch
wrap([1.0,1.06],[.172,.168],[.134,.13],lambda x,y,z:np.abs(z-1.03)-.021,.014,k=.001)
ellipsoid((0,-.15,1.03),(.044,.02,.036)); torus((0,-.165,1.03),(0,1,0),.026,.006,.002,(1.15,.9)); ellipsoid((0,-.167,1.03),(.012,.01,.012))
# hip plates
for s in(-1,1):
    for i in range(3): plate((s*(.13+.014*i),-.01,.985-.055*i),(.088,.128,.075),lambda x,y,z,s=s:np.maximum(np.maximum(-.035-z,-s*x-.02),z-.06),frame(0,0,s*-10),.004,.011)
# back: cloth seam and belts across the plate
wrap([1.2,1.3,1.42],[.2,.212,.2],[.14,.155,.14],lambda x,y,z:np.maximum(np.abs(np.abs(x)-.09)-.014,np.maximum(np.abs(z-1.31)-.11,-y)),.012,k=.001)

# ---------------------------------------------------------------- helmet on his right hip
c=A(-.262,-.055,.93); R=frame(-35,8,14); L=loc(c,R); W=lambda *v:c+R.T@A(*v)
ellipsoid(c,(.078,.1,.095),R,.002)
curve([W(0,-.1,.02),W(0,-.07,.072),W(0,0,.1),W(0,.07,.075),W(0,.102,.01)],[.006,.009,.010,.009,.006],8,.006)
plate(c+R.T@A(0,-.004,-.012),(.087,.118,.1),lambda x,y,z:np.maximum(np.abs(z+.018)-.05+.12*np.abs(x),y-.03),R,.004,.009,.002,lambda x,y,z:np.maximum(0,.02-np.abs(x)*.4)*(y<0))
plate(c+R.T@A(0,.02,-.045),(.088,.125,.09),lambda x,y,z:np.maximum(np.abs(z+.02)-.032,-y),R,.004,.009)
box(W(0,-.12,.004),(.055,.045,.005),R,.002,.001,True)
for q in(-.03,-.015,.015,.03): cap(W(q,-.135,-.028),W(q,-.09,-.028),.0035,None,.001,True)
for q in(-1,1): ellipsoid(W(q*.084,.01,-.005),(.012,.012,.012),k=.003)
cap(W(.05,.03,.05),(-.15,-.02,1.03),.014,.012,.008)

# ---------------------------------------------------------------- emblem (2D): two crested birds, wings raised
EM=[]
for s in(-1,1):
    e=lambda x0,y0,x1,y1,a,b:EM.append((s*x0,y0,s*x1,y1,a,b))
    for i,(ang,l) in enumerate(((86,.74),(74,.86),(61,.92),(47,.9),(32,.82),(16,.7),(0,.56),(-17,.42))):
        g=np.radians(ang); bx=.3+.03*i; by=.12-.052*i; mx=bx+np.cos(g)*l*.55; my=by+np.sin(g)*l*.55; g2=g+.30
        e(bx,by,mx,my,.045,.05); e(mx,my,mx+np.cos(g2)*l*.45,my+np.sin(g2)*l*.45,.05,.010)
    e(.03,-.3,.12,-.02,.13,.12); e(.12,-.02,.09,.2,.11,.07); e(.09,.2,.12,.33,.07,.078); e(.15,.35,.29,.30,.05,.012); e(.11,.37,.07,.5,.03,.008); e(.15,.38,.15,.49,.022,.008)
    e(.13,-.05,.36,.06,.07,.05); e(.08,-.42,.2,-.62,.05,.035); e(.2,-.62,.4,-.6,.035,.03); e(.4,-.6,.5,-.7,.03,.012); e(.4,-.6,.52,-.52,.028,.012); e(.05,-.42,.1,-.8,.045,.022); e(.1,-.8,.22,-.86,.022,.01)
def emblem(u,v):
    d=np.full(np.broadcast(u,v).shape,9.,np.float32)
    for x0,y0,x1,y1,a,b in EM:
        dx,dy=x1-x0,y1-y0; t=np.clip(((u-x0)*dx+(v-y0)*dy)/(dx*dx+dy*dy),0,1); d=np.minimum(d,np.hypot(u-x0-t*dx,v-y0-t*dy)-(a+(b-a)*t))
    return d
def crest(x,y,z):    # on the breastplate, following its surface
    X,Y,Z=x,y+.002,z-1.335; e=ell(X,Y,Z,(.222,.162,.215))-np.maximum(0,.018-np.abs(X)*.16)
    m=emblem(X/.09,(Z-.018)/.09)*.09; return np.maximum(np.maximum(e-np.clip(-m*1.6,0,.009),-e-.01),np.maximum(m,Y))   # bevelled: height grows inwards
put(crest,(0,-.15,1.355),(.1,.06,.1),.001)

# ---------------------------------------------------------------- shoulders and arms
def pauldron(s,big,tilt):
    c=A(s*.235,.0,1.44)
    for i in range(4):
        o=i*.03*big; plate(c+A(s*o*.55,0,-o*1.12),((.102-.007*i)*big,(.118-.006*i)*big,.088*big),lambda x,y,z:np.maximum(-.014*big-z,-s*x-.06),frame(0,0,s*tilt),.006,.013,.002)
    plate(c+A(-s*.035,0,.012),(.092*big,.118*big,.082*big),lambda x,y,z:np.maximum(np.abs(x)-.03,-.0-z),frame(0,0,s*tilt*.4),.006,.01)
sR,eR,hR=A(-.245,0,1.43),A(-.405,-.055,1.2),A(-.385,-.172,1.475)
sL,eL,hL=A(.25,0,1.43),A(.425,.03,1.19),A(.40,-.15,1.0)
cap(sR,eR,.068,.056,.02); cap(eR,hR,.058,.036,.015); cap(sL,eL,.068,.056,.02); cap(eL,hL,.056,.042,.015)
pauldron(-1,.93,18); pauldron(1,1.13,24)
for a,b,qs in((sR,eR,(.62,.74,.86)),(sL,eL,(.72,.84))):
    for q in qs: torus(mid(a,b,q),b-a,.056,.012,.004)
def vamb(a,b,r0,r1,l0,l1):
    n=norm(b-a); Ln=np.linalg.norm(b-a)
    def f(x,y,z):
        t=(x-a[0])*n[0]+(y-a[1])*n[1]+(z-a[2])*n[2]; q=t/Ln; d=np.sqrt(np.maximum((x-a[0])**2+(y-a[1])**2+(z-a[2])**2-t*t,0))
        e=d-(r0+(r1-r0)*q); m=np.maximum(l0*Ln-t,t-l1*Ln); return np.minimum(np.maximum(e,m),np.maximum(e-.006,np.abs(m+.007)-.007))
    put(f,(a+b)/2,np.abs(b-a)/2+r0+.01,.002)
vamb(eR,hR,.078,.046,.06,.8); vamb(eL,hL,.07,.05,.1,.8)
for e,s in((eR,-1),(eL,1)): ellipsoid(e+A(s*.012,.012,-.01),(.068,.068,.062),k=.008); plate(e+A(s*.02,.012,-.008),(.078,.078,.072),lambda x,y,z,s=s:np.abs(z)-.04+.35*np.maximum(0,-s*x-y),k=.002)

# ---------------------------------------------------------------- sword over the shoulder
gd=norm([1,.86,.2]); hand=hR+A(.0,-.012,.03); S=lambda t:hand+gd*t
side=norm(np.cross(gd,[0,0,1])); up=np.cross(side,gd); RS=np.array([gd,side,up])
cap(S(-.15),S(.09),.0165,.0165,.002)
for t in np.arange(-.135,.09,.018): torus(S(t),gd+up*.35,.0165,.0042,.002)
ellipsoid(S(-.17),(.03,.022,.03),RS,.006)
for s in(-1,1): path([S(-.17)+up*.02*s,S(-.195)+up*.045*s,S(-.225)+up*.05*s],[.014,.012,.004],.006)
for s in(-1,1): path([S(.1),S(.105)+up*.06*s,S(.125)+up*.115*s],[.019,.015,.013],.006); ellipsoid(S(.13)+up*.122*s,(.018,.014,.012),RS,.005)
L=loc(S(.1),RS)
def blade(x,y,z):
    t,a,b=L(x,y,z); w=np.minimum(.034-.010*t/.86,np.maximum(.86-t,0)*.36); th=.0135*(1-np.abs(b)/np.maximum(w,.004)*.62)
    return np.maximum(np.maximum(np.abs(a)-th,np.abs(b)-w),np.maximum(-t,t-.86))*.8
put(blade,S(.53),np.abs(gd)*.43+.05,.002)
cap(S(.12)+side*.0165,S(.55)+side*.0145,.0045,.003,.002,True); cap(S(.12)-side*.0165,S(.55)-side*.0145,.0045,.003,.002,True)
# gloved fist
w=norm(eR-hR); f0=norm(np.cross(gd,w)); 
if f0[1]>0: f0=-f0
ellipsoid(hR+w*.0+f0*.0,(.046,.04,.046),k=.02)
for i in range(4):
    c=S(-.036+.0235*i); torus(c,gd,.0285,.0135-.0008*abs(i-1),.004); cap(c+f0*.032+up*.012,c+f0*.034-up*.012,.0135,.012,.005)
path([hR+gd*.045-f0*.01,S(.052)-f0*.012+up*.03,S(.03)+f0*.022+up*.034],[.018,.015,.012],.006)
torus(mid(eR,hR,.82),hR-eR,.041,.011,.004)

# ---------------------------------------------------------------- shield
RAD=.285; c=A(.395,-.255,.90); R=frame(20,-7,0); L=loc(c,R); Wd=lambda x,z:.045*(1-(x*x+z*z)/RAD**2)   # local -y is outwards
def shield(*p):
    x,y,z=L(*p); q=np.sqrt(x*x+z*z); s=-y-Wd(x,z); relief=np.clip((q-RAD+.044)*1.5,0,.011)+np.clip((.011-np.abs(q-RAD*.77))*1.2,0,.007)
    d=np.maximum(np.maximum((s-relief)*.93,-s-.02),q-RAD); m=emblem(x/.19,(z-.015)/.19)*.19; em=np.maximum(np.maximum(s-np.clip(-m*1.5,0,.015),-s-.005),m)
    return np.minimum(d,em)
put(shield,c,RAD+.03,.001)
for i in range(16):
    g=i*np.pi/8; ellipsoid(c+R.T@A(np.cos(g)*(RAD-.02),-.017,np.sin(g)*(RAD-.02)),(.0085,)*3,k=.002)
ellipsoid(hL,(.045,.045,.05),k=.01); cap(hL,c+R.T@A(0,-.01,.05),.03,.035,.01); cap(eL,c+R.T@A(.05,0,.17),.03,.03,.01)

# ---------------------------------------------------------------- head
rng=np.random.default_rng(11); c=A(0,-.012,1.69); s=1.12; R=frame(20,-6,-5); P=lambda x,y,z:tuple(c+R.T@(A(x,y,z)*s))
E=lambda p,r,k,cut=False:ellipsoid(P(*p),tuple(q*s for q in r),R,k*s,cut); C=lambda a,b,ra,rb,k,cut=False:cap(P(*a),P(*b),ra*s,rb*s,k*s,cut)
E((0,.012,.03),(.075,.093,.085),.01); E((0,-.018,-.035),(.06,.07,.084),.03); E((0,-.071,-.098),(.025,.019,.018),.022); C((-.034,-.034,-.082),(.034,-.034,-.082),.022,.022,.016)
for q in(-1,1):
    E((q*.047,-.012,-.062),(.014,.03,.022),.016); E((q*.044,-.057,-.018),(.018,.016,.012),.026)
    C((q*.012,-.0885,.0215),(q*.05,-.071,.026),.010,.008,.012)
for q in(-1,1): E((q*.031,-.098,.002),(.020,.017,.0125),.010,True)
for q in(-1,1):
    E((q*.031,-.0745,.001),(.0145,.0125,.0125),.002)
    path([P(q*.014,-.0835,.000),P(q*.025,-.0895,.0078),P(q*.038,-.0865,.0075),P(q*.05,-.074,.000)],[.0028*s,.0036*s,.0036*s,.0028*s],.002)
    path([P(q*.017,-.084,-.004),P(q*.031,-.0865,-.0085),P(q*.046,-.077,-.003)],[.002*s,.0024*s,.002*s],.002)
    E((q*.029,-.0885,.001),(.0042,.004,.0046),.001,True)                          # pupil
    path([P(q*.012,-.0975,.0205),P(q*.03,-.0945,.0285),P(q*.053,-.074,.024)],[.0030*s,.0036*s,.0018*s],.007)   # brow, drawn down
C((0,-.090,.016),(0,-.1085,-.026),.0078,.0092,.010); E((0,-.110,-.030),(.0100,.0092,.0085),.007)
for q in(-1,1): E((q*.0125,-.099,-.0325),(.0065,.0085,.0060),.006); E((q*.006,-.1075,-.0405),(.0035,.004,.003),.003,True)
E((0,-.083,-.06),(.03,.014,.02),.014); E((0,-.0955,-.0565),(.0215,.0070,.0045),.005); E((0,-.0955,-.0685),(.0175,.0078,.0058),.005)
C((-.022,-.0925,-.0632),(0,-.1055,-.0618),.0018,.0024,.002,True); C((0,-.1055,-.0618),(.022,-.0925,-.0632),.0024,.0018,.002,True)
for q in(-1,1): E((q*.078,.012,-.006),(.011,.021,.031),.006); E((q*.088,.006,-.002),(.006,.011,.018),.004,True)
# beard: a thin raised layer over jaw, chin and lip, combed downwards
def beard(*p):
    x,y,z=[q/s for q in loc(c,R)(*p)]; e=ell(x,y+.022,z+.045,(.0625,.0725,.0785)); th=np.arctan2(x,-y)
    comb=.0016*np.sin(th*46+9*np.sin(z*70))*np.sin(z*260+th*9)
    zone=np.maximum(np.maximum(z+.052-.034*np.minimum(np.abs(th),1.3),y-.012),.0-np.hypot(x/1.25,(z+.0625))+.0215)
    return np.maximum(np.maximum(e-.0015-comb,-e-.012),zone)*s
put(beard,P(0,-.02,-.06),.1,.004)
for q in(-1,1): curve([P(q*.003,-.1035,-.0465),P(q*.014,-.100,-.0485),P(q*.026,-.0885,-.060),P(q*.029,-.083,-.074)],[.0016*s,.0024*s,.0022*s,.0012*s],6,.005)
# hair: a cap, then tousled locks swept across from a parting on his left
def haircap(*p):
    x,y,z=[q/s for q in loc(c,R)(*p)]; e=ell(x,y-.018,z-.036,(.0815,.095,.090)); return np.maximum(e,np.maximum(-.05-z,-(y+.03)-.62*(z-.055)))*s
put(haircap,P(0,.02,.03),.13,.006)
part=A(.030,.012,.121); ellipsoid(P(.024,-.002,.098),(.05*s,.055*s,.034*s),k=.012)
def onhead(a,z,o): rr=np.sqrt(max(0,1-((z-.036)/.0935)**2)); return A(np.sin(a)*.0855*rr*o,.018-np.cos(a)*.0985*rr*o,z)
for i in range(260):                                   # sides and back
    th=rng.uniform(-np.pi,np.pi); f=np.cos(th)
    if f>.62: continue
    ze=rng.uniform(-.020,.022) if f>-.25 else rng.uniform(-.078,-.02)
    sw=rng.uniform(-.25,.55)*(1 if th<0 else -.6); lift=rng.uniform(.0,.09); w=rng.uniform(.7,1.2); flick=rng.uniform(.0,.09); pts=[]
    for q in(0,.3,.6,.85,1):
        z=.118*(1-q**1.4)+ze*q**1.4; pts.append(P(*(onhead(th+sw*q,z,1.0+lift*np.sin(np.pi*min(1,q*1.15))+(flick if q==1 else 0))+(part-A(0,.018,.118))*(1-q)**2)))
    curve(pts,[v*s*w for v in(.004,.0078,.0085,.0070,.0014)],5,.002)
for i in range(46):                                    # fringe, swept to his right in uneven clumps
    x1=rng.uniform(-.074,.072); clump=.012*np.sin(x1*170); z1=.047+clump+rng.uniform(-.008,.014)+.25*max(0,x1-.03); o=rng.uniform(1.03,1.10); w=rng.uniform(.7,1.15)
    a1=np.arcsin(np.clip(x1/.082,-.95,.95)); a0=a1*.6+rng.uniform(.15,.45); e=onhead(a1,z1,1.045+rng.uniform(0,.05)); m=onhead((a0+a1)/2,.090+rng.uniform(-.006,.006),o); m0=onhead(a0,.114,o)
    curve([P(*(part+A(rng.uniform(-.012,.012),rng.uniform(-.01,.015),-.002))),P(*m0),P(*m),P(*e)],[v*s*w for v in(.005,.0088,.0088,.0013)],7,.002)

# ---------------------------------------------------------------- stance
def stance(v):
    """Weight on his right leg: hips out, chest turned and tipped the other way."""
    v=v.copy(); x,y,z=v.T; up=np.clip((z-1.0)/.45,0,1); up=up*up*(3-2*up)
    x=x-.03*np.exp(-((z-.98)/.33)**2); tw=np.radians(-7)*up; x,y=x*np.cos(tw)-y*np.sin(tw),x*np.sin(tw)+y*np.cos(tw)
    z=z+up*np.sin(np.radians(2.5))*x*np.clip((1.62-z)/.12,0,1); return np.stack([x,y,z],1)
finish(stance)
