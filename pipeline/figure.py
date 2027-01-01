"""figure.py: sculpt the mannequin from distance fields, skin it, write ../../public/data/figure.{bin,json}"""
import numpy as np,json
from skimage.measure import marching_cubes
M=json.load(open('../../public/data/motion.json'));L=M['lengths'];BONES=list(M['bones'])
A=L['ankle'];hipY=A+L['shin']+L['thigh'];shY=hipY+L['torso'];earY=shY+L['neck'];hx=L['hip']/2;sx=L['sh']/2
V=lambda *a:np.array(a,float)
U=lambda v:v/np.linalg.norm(v)
rest={} # bone -> (origin, 3x3)
I=np.eye(3)
rest['pelvis']=rest['spine']=(V(0,hipY,0),I);rest['chest']=rest['neck']=(V(0,shY,0),I);rest['head']=(V(0,earY,0),I)
J={};Z=V(0,0,1)
fing=dict(ix=(.027,.080,(.037,.023,.018),.0092),mi=(.008,.083,(.041,.026,.019),.0095),rg=(-.011,.080,(.038,.024,.018),.0090),pk=(-.028,.073,(.030,.018,.016),.0080))
FB=[]
for s,g in(('L',1),('R',-1)):
    a=np.radians(38);d=V(g*np.sin(a),-np.cos(a),0);sh=V(g*sx,shY,0);el=sh+d*L['uarm'];wr=el+d*L['farm'];y=-d
    fz=-Z;fx=np.cross(y,fz);rest['clav'+s]=(V(0,shY,0),I);rest['uarm'+s]=(sh,np.stack([fx,y,fz],1))
    hm=np.stack([Z,y,np.cross(Z,y)],1);rest['farm'+s]=(el,hm);rest['hand'+s]=(wr,hm)
    hp=V(g*hx,hipY,0);kn=V(g*hx,A+L['shin'],0);an=V(g*hx,A,0);rest['thigh'+s]=(hp,I);rest['shin'+s]=(kn,I);rest['foot'+s]=(an,I)
    J[s]=dict(sh=sh,el=el,wr=wr,hp=hp,kn=kn,an=an,hm=hm,d=d)
    for f,(x,o,ln,r) in fing.items():
        p=V(x,-o,0);sp=x*.9
        dirv=U(V(sp*1.2,-1,0));m=np.stack([U(V(1,sp*1.2,0)),-dirv,V(0,0,1)],1)
        for k in range(3):
            n=f'{f}{k}{s}';FB.append(n);rest[n]=(wr+hm@p,hm@m);p=p+dirv*ln[k]
    # thumb: curl axis is its own x
    p=V(.020,-.018,.006*g);dirv=U(V(.62,-.72,.30*g));ax=U(np.cross(-dirv,V(.35,0,g)));m=np.stack([ax,-dirv,np.cross(ax,-dirv)],1)
    for k,l in enumerate((.040,.031,.026)):
        n=f'th{k}{s}';FB.append(n);rest[n]=(wr+hm@p,hm@m);p=p+dirv*l
ALL=BONES+FB;BI={b:i for i,b in enumerate(ALL)}
# ---------- distance fields
def caps(P,a,b,r0,r1=None,sc=None):
    r1=r0 if r1 is None else r1;ba=b-a;pa=P-a
    h=np.clip((pa@ba)/(ba@ba),0,1);q=pa-h[...,None]*ba
    if sc is not None:q=q/sc
    return np.linalg.norm(q,axis=-1)-(r0+(r1-r0)*h)
def ell(P,c,r,R=None):
    q=P-c
    if R is not None:q=q@R
    r=np.array(r);k0=np.linalg.norm(q/r,axis=-1);k1=np.linalg.norm(q/r**2,axis=-1)+1e-9;return k0*(k0-1)/k1
def box(P,c,h,r,R=None):
    q=P-c
    if R is not None:q=q@R
    q=np.abs(q)-(np.array(h)-r);return np.linalg.norm(np.maximum(q,0),axis=-1)+np.minimum(q.max(-1),0)-r
def sm(a,b,k):h=np.clip(.5+.5*(b-a)/k,0,1);return b+(a-b)*h-k*h*(1-h)
smax=lambda a,b,k:-sm(-a,-b,k)
from scipy.interpolate import PchipInterpolator as PC
def union(ds,k):
    d=ds[0]
    for e in ds[1:]:d=sm(d,e,k)
    return d
meshes=[]
def build(name,f,lo,hi,h,weight,mat,loose=None):
    lo,hi=np.array(lo),np.array(hi);n=np.ceil((hi-lo)/h).astype(int)+1
    ax=[lo[i]+np.arange(n[i])*h for i in range(3)]
    D=np.empty(n,np.float32)
    for i in range(0,n[0],16):
        P=np.stack(np.meshgrid(ax[0][i:i+16],ax[1],ax[2],indexing='ij'),-1);D[i:i+16]=f(P)
    v,t,_,_=marching_cubes(D,0,spacing=(h,)*3);v=v+lo
    e=1e-3;N=np.stack([f(v+np.eye(3)[i]*e)-f(v-np.eye(3)[i]*e) for i in range(3)],-1);N/=np.linalg.norm(N,axis=-1,keepdims=True)+1e-9
    c=np.cross(v[t[:,1]]-v[t[:,0]],v[t[:,2]]-v[t[:,0]])
    if (c*N[t[:,0]]).sum()<0:t=t[:,::-1]
    W=weight(v);idx=np.argsort(-W,1)[:,:4];w=np.take_along_axis(W,idx,1);w/=w.sum(1,keepdims=True)
    lo_=np.zeros(len(v)) if loose is None else np.clip(loose(v),0,1)
    keep=None
    if name=='trousers':keep=v[t][:,:,1].min(1)<hipY+.0          # hidden by the jacket above this
    if name=='jacket':keep=~((v[t][:,:,1].max(1)<hem+.012)&(N[t][:,:,1].mean(1)<-.75))   # open hem
    if keep is not None:
        if name=='jacket':v[:,1]=np.where((v[:,1]<hem+.011),hem+.004,v[:,1])
        t=t[keep];u,inv=np.unique(t,return_inverse=True);t=inv.reshape(-1,3);v,N,idx,w,lo_=v[u],N[u],idx[u],w[u],lo_[u]
    meshes.append((name,mat,v,N,idx,w,t,lo_));print(name,len(v),len(t))
def soft(segs,tau):
    """segs: {bone: distance fn}; weight falls off with distance to each bone's own volume"""
    def w(v):
        D=np.full((len(v),len(ALL)),9.);
        for b,f in segs.items():D[:,BI[b]]=np.minimum(D[:,BI[b]],f(v))
        D-=D.min(1,keepdims=True);W=np.exp(-D/tau);W[W<.02]=0;return W
    return w
ss=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
# ---------- jacket
hem=hipY-.165
def jacket(P):
    y=P[...,1];yy=np.clip(y,hem-.05,shY+.07);prof=PC([hem-.05,hem,hipY-.06,hipY+.08,hipY+.20,hipY+.34,shY-.06,shY+.0,shY+.07],[.194,.190,.178,.160,.148,.156,.152,.125,.060])(yy)
    dep=PC([hem-.05,hem,hipY-.02,hipY+.2,hipY+.34,shY-.04,shY+.07],[.146,.143,.134,.108,.112,.094,.056])(yy)
    k=np.sqrt((P[...,0]/prof)**2+((P[...,2]-.004)/dep)**2);body=(k-1)*np.minimum(prof,dep)*.95
    body=smax(body,hem-y,.012);body=smax(body,y-(shY+.085),.02)
    ds=[body]
    for s in'LR':
        j=J[s];neckb=V(np.sign(j['sh'][0])*.030,shY+.050,-.012)
        ds.append(caps(P,neckb,j['sh']+V(0,-.012,0),.046,.049))
        arm=sm(caps(P,j['sh']-V(0,.010,0),j['el'],.063,.060),caps(P,j['el'],j['wr']-j['d']*.004,.060,.073),.034)
        arm=smax(arm,(P-j['wr'])@j['d']-.004,.010);ds.append(arm)
    d=union(ds,.045)
    return d
bs={'pelvis':lambda v:np.maximum(box(v,V(0,hipY-.02,0),(.16,.10,.11),.05),0),'spine':lambda v:np.maximum(box(v,V(0,hipY+.17,0),(.14,.07,.10),.05),0),
    'chest':lambda v:np.maximum(box(v,V(0,shY-.10,0),(.14,.12,.10),.05),0)}
def limb(s):
    j=J[s];return {'clav'+s:lambda v:np.maximum(caps(v,V(np.sign(j['sh'][0])*.07,shY+.02,-.01),j['sh'],.045),0),'uarm'+s:lambda v:np.maximum(caps(v,j['sh']+j['d']*.05,j['el'],.05),0),'farm'+s:lambda v:np.maximum(caps(v,j['el'],j['wr'],.05),0)}
def leg(s,r=.07):
    j=J[s];return {'thigh'+s:lambda v:np.maximum(caps(v,j['hp']-V(0,.08,0),j['kn'],r),0),'shin'+s:lambda v:np.maximum(caps(v,j['kn'],j['an'],r),0)}
jw0=soft({**bs,**limb('L'),**limb('R')},.022)
def jw(v):
    W=jw0(v);W/=W.sum(1,keepdims=True)
    # the skirt of the jacket follows the thighs
    # Spread the pull across the front panel. Leave the back free to hang
    # when one thigh rises above the hips.
    front=ss(-.09,.11,v[:,2])
    f=ss(hipY+.10,hem-.04,v[:,1])*(np.abs(v[:,0])<.25)*(.39+.50*front)
    r=ss(-.115,.115,v[:,0])
    arm=W[:,[BI[b+s] for b in('uarm','farm') for s in'LR']].sum(1);f=f*(arm<.3)
    W*=(1-f)[:,None];W[:,BI['thighL']]+=f*r;W[:,BI['thighR']]+=f*(1-r);return W
def jl(v):
    o=np.zeros(len(v))
    for s in'LR':
        j=J[s];h=np.clip(((v-j['sh'])@j['d'])/(L['uarm']+L['farm']),0,1);near=caps(v,j['sh'],j['wr'],.0)<.10;o=np.maximum(o,near*ss(.25,.95,h))
    return np.maximum(o,.35*ss(hipY,hem,v[:,1])*(np.abs(v[:,0])<.22))
build('jacket',jacket,(-.66,hem-.03,-.2),(.66,shY+.10,.2),.0085,jw,'silk',jl)
# sleeve openings are capped dark by the cuff; collar and fastenings
def collar(P):
    c=V(0,shY+.098,-.014);q=P-c;q=q@np.array([[1,0,0],[0,np.cos(.18),-np.sin(.18)],[0,np.sin(.18),np.cos(.18)]])
    r=np.sqrt(q[...,0]**2+(q[...,2]/1.05)**2);return np.maximum(np.abs(r-.0620)-.0035,np.abs(q[...,1])-.021)-.003
neckw=lambda v:np.stack([np.where(np.full(len(v),BI[b] in(BI['chest'],BI['neck'])),.7 if b=='chest' else .3 if b=='neck' else 0,0) for b in ALL],1)
build('collar',collar,(-.09,shY+.03,-.1),(.09,shY+.16,.09),.0035,neckw,'trim')
def front(y):
    z=np.linspace(.03,.2,400);P=np.stack([0*z,0*z+y,z],-1);return z[np.argmin(np.abs(jacket(P)))]
ys=np.linspace(shY+.03,hem+.10,7);pts=[V(0,y,front(y)) for y in ys]
def frogs(P):
    d=np.full(P.shape[:-1],9.)
    for p in pts:d=np.minimum(d,np.minimum(caps(P,p+V(-.03,0,-.002),p+V(.03,0,-.002),.0032),ell(P,p+V(0,0,.002),(.0065,.0065,.0055))))
    return d
build('frogs',frogs,(-.045,hem+.07,.05),(.045,shY+.06,.18),.0026,jw,'trim')
# ---------- trousers
def trousers(P):
    ds=[ell(P,V(0,hipY-.03,-.004),(.140,.13,.100))]
    for s in'LR':
        j=J[s];ds.append(sm(caps(P,j['hp']-V(0,.03,0),j['kn'],.085,.077),caps(P,j['kn'],j['an']+V(0,.0,-.004),.077,.073),.045))
    # Cloth gathers at the ankle and forms sloping folds behind the knee.
    x,y,z=np.moveaxis(P,-1,0)
    gather=.0035*np.sin(89*y+26*z+22*abs(x)+1.3*np.sin(48*x))*np.exp(-((y-.135)/.086)**2)
    knee=.002*np.sin(72*y-23*z+28*x)*np.exp(-((y-A-L['shin'])/.105)**2)
    return smax(union(ds,.03)+gather+knee+.026*ss(hem-.055,hem+.08,P[...,1]),.058-P[...,1],.012)      # slimmer where the jacket covers it
tw=soft({'pelvis':lambda v:np.maximum(box(v,V(0,hipY,0),(.14,.07,.10),.05),0),**leg('L'),**leg('R')},.018)
build('trousers',trousers,(-.24,.01,-.16),(.24,hipY+.11,.16),.0085,tw,'silk2',lambda v:.35*ss(hipY-.25,.1,v[:,1]))
# ---------- shoes
def shoe(P):
    d=np.full(P.shape[:-1],9.)
    for s in'LR':
        a=J[s]['an'];x=a[0];g=np.sign(x)
        q=sm(ell(P,V(x,.036,-.030),(.034,.040,.045)),ell(P,V(x+g*.004,.030,.095),(.042,.034,.082)),.03);q=sm(q,caps(P,V(x,.075,-.012),V(x,.035,.03),.034,.032),.03)
        d=np.minimum(d,np.maximum(q,-(P[...,1]-.0)))
    return d
both=lambda b:(lambda v:np.stack([np.where(v[:,0]>0,1. if q==b+'L' else 0,1. if q==b+'R' else 0) for q in ALL],1))
build('shoes',shoe,(-.2,-.01,-.1),(.2,.13,.2),.0045,both('foot'),'shoe')
def soles(P):
    d=np.full(P.shape[:-1],9.)
    for s in'LR':
        x=J[s]['an'][0];g=np.sign(x);e=np.minimum(ell(P,V(x,.0,-.030),(.036,.2,.047)),ell(P,V(x+g*.004,.0,.095),(.044,.2,.084)));e=np.minimum(e,box(P,V(x,0,.03),(.033,.2,.06),.01))
        d=np.minimum(d,np.maximum(e,np.abs(P[...,1]-.006)-.006))
    return d
build('soles',soles,(-.2,-.01,-.1),(.2,.02,.2),.003,both('foot'),'trim')
# ---------- head
E=V(0,earY,0)
def head(P0):
    P=P0-E;P=np.concatenate([np.abs(P[...,:1]),P[...,1:]],-1)
    sk=ell(P,V(0,.032,-.012),(.073,.086,.090));face=ell(P,V(0,-.030,.026),(.056,.078,.060));jaw=ell(P,V(0,-.078,.040),(.030,.024,.034))
    d=sm(sm(sk,face,.035),jaw,.03)
    d=sm(d,ell(P,V(.020,.014,.070),(.030,.012,.012)),.022)
    d=-sm(-d,ell(P,V(.031,-.010,.094),(.022,.014,.016)),.022)
    d=sm(d,caps(P,V(0,.008,.082),V(0,-.026,.0955),.0055,.0080),.016)
    d=sm(d,ell(P,V(0,-.058,.074),(.020,.010,.010)),.016)
    d=sm(d,ell(P,V(.040,-.030,.050),(.016,.021,.021)),.03)
    d=sm(d,ell(P,V(.0715,-.006,-.006),(.0065,.024,.014)),.007)
    d=sm(d,caps(P,V(0,-.06,-.016),V(0,-.20,-.018),.045,.045),.034)
    return d
def hw(v):
    f=ss(-.075,-.115,v[:,1]-earY);c=ss(-.15,-.21,v[:,1]-earY)*.8;W=np.zeros((len(v),len(ALL)));W[:,BI['head']]=1-f;W[:,BI['neck']]=f*(1-c);W[:,BI['chest']]=f*c;return W
build('head',head,(-.1,earY-.19,-.12),(.1,earY+.13,.12),.0036,hw,'skin')
def hair(P0):
    P=P0-E;a=np.abs(P[...,0]);Q=np.concatenate([a[...,None],P[...,1:]],-1)
    sk=ell(Q,V(0,.034,-.014),(.0785,.091,.0945))
    line=P[...,2]*.80-P[...,1]*.62-.022+.9*np.maximum(0,.03-a)*.35                 # hairline plane
    low=-.045-P[...,1]-.25*np.minimum(0,P[...,2])*0
    d=np.maximum(np.maximum(sk,line),low);d=smax(d,-ell(Q,V(.078,-.006,.002),(.020,.032,.022)),.006)
    return sm(d,ell(P,V(0,.016,-.102),(.030,.031,.030)),.012)
def hdw(v):W=np.zeros((len(v),len(ALL)));W[:,BI['head']]=1;return W
# Fine, recessed lines following the face surface, with a relaxed gaze.
def features(P0):
    x,y,z=np.moveaxis(P0-E,-1,0);a=np.abs(x)
    lid=np.hypot((a-.028)/.013,(y+.009-.002*np.cos((a-.028)*112))/.0022)
    brow=np.hypot((a-.030)/.018,(y-.010+.003*((a-.029)/.018)**2)/.0028)
    mouth=np.hypot(x/.016,(y+.058-.0018*(x/.016)**2)/.0018)
    return np.maximum((np.minimum(np.minimum(lid,brow),mouth)-1)*.003,np.abs(head(P0)-.0006)-.0011)
build('features',features,(-.054,earY-.065,.051),(.054,earY+.018,.104),.001,hdw,'detail')
build('hair',hair,(-.1,earY-.07,-.15),(.1,earY+.14,.1),.0036,hdw,'hair')
# Hair tied at the nape. Blend down the back so a head turn moves the tie
# without swinging the full length through the shoulders.
def tail(P):
    x,y,z=np.moveaxis(P-E,-1,0)
    t=np.clip((.016-y)/.49,0,1)
    width=.021+.012*np.sin(np.pi*t)-.015*ss(.78,1,t)
    back=.112+.050*ss(0,.56,t)
    radial=np.hypot(x-.008*np.sin(5*t),1.36*(z+back))
    return np.maximum(radial-width+.0014*np.cos(470*x+6*t),np.maximum(y-.018,-.474-y))
def tailw(v):
    w=hdw(v);f=ss(earY-.01,shY-.035,v[:,1])
    w[:,BI['head']]=1-f;w[:,BI['chest']]=f
    return w
build('tail',tail,(-.055,earY-.49,-.21),(.055,earY+.03,-.08),.004,tailw,'hair')
def pin(P0):P=P0-E;return caps(P,V(-.032,.021,-.124),V(.032,.009,-.124),.003,.0036)
build('pin',pin,(-.08,earY-.01,-.14),(.08,earY+.11,-.08),.0026,hdw,'trim')
# ---------- hands
for s,g in(('L',1),('R',-1)):
    wr=J[s]['wr'];hm=J[s]['hm'];seg=[]
    for f,(x,o,ln,r) in fing.items():
        for k in range(3):
            a=rest[f'{f}{k}{s}'];seg.append((f'{f}{k}{s}',a[0],a[0]-a[1][:,1]*ln[k],r*(1-.07*k),r*(1-.07*(k+1))))
    for k,l in enumerate((.040,.031,.026)):
        a=rest[f'th{k}{s}'];seg.append((f'th{k}{s}',a[0],a[0]-a[1][:,1]*l,[.0135,.0105,.0095][k],[.0108,.0095,.0080][k]))
    W2=lambda p:wr+hm@V(*p)
    def palm(P):
        d=box(P,W2((-.001,-.050,0)),(.036,.040,.0125),.012,hm);d=sm(d,caps(P,W2((0,.03,0)),W2((0,-.025,0)),.024,.022),.02)
        return sm(d,ell(P,W2((.017,-.036,.008*g)),(.017,.028,.012),hm),.012)
    def hand(P):
        d=palm(P);fs=[]
        for f in('ix','mi','rg','pk','th'):
            q=union([caps(P,a,b,r0,r1) for n,a,b,r0,r1 in seg if n[:2]==f],.003);fs.append(q)
        for q in fs[:4]:d=sm(d,q,.007)
        return sm(d,fs[4],.012)
    wf=soft({'hand'+s:lambda v:np.maximum(palm(v),0)+0,**{n:(lambda v,a=a,b=b,r0=r0,r1=r1:np.maximum(caps(v,a,b,r0,r1),0)) for n,a,b,r0,r1 in seg}},.0022)
    c=W2((0,-.08,0));build('hand'+s,hand,c-.14,c+.14,.0029,wf,'skin')
# ---------- write
bufs=[];off=0;info=[]
def put(a):
    global off
    b=a.tobytes();b+=b'\0'*(-len(b)%4);o=off;bufs.append(b);off+=len(b);return o
for n,mat,v,N,idx,w,t,lo in meshes:
    wi=np.round(w*255).astype(int);wi[:,0]+=255-wi.sum(1)
    info.append(dict(name=n,mat=mat,verts=len(v),tris=len(t),pos=put(np.round(v*15000).astype('<i2')),nrm=put(np.round(N*127).astype('i1')),idx=put(idx.astype('u1')),wgt=put(wi.astype('u1')),loose=put(np.round(lo*255).astype('u1')),tri=put(t.astype('<u4' if len(v)>65535 else '<u2')),wide=len(v)>65535))
open('../../public/data/figure.bin','wb').write(b''.join(bufs))
json.dump(dict(bones=ALL,rest=[[round(float(x),6) for x in np.concatenate([rest[b][1].T.ravel(),rest[b][0]])] for b in ALL],meshes=info,posScale=15000),open('../../public/data/figure.json','w'))
print('total verts',sum(m['verts'] for m in info),'bytes',off)

