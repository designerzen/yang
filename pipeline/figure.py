"""figure.py: her head, hands, hair and shoes, skinned to the skeleton -> public/data/figure.{bin,json}, face.jpg. The clothes are made by cloth.py."""
import json,cv2,numpy as np
from rig import *
import mh
X,G=mh.load();MJ=mh.joints(X,G);W8=json.load(open('mh/default_weights.mhw'))['weights'];E=rest['head'][0];meshes=[]
# ================= fingers: joints from the sculpted hand, straightened so that motion.ts can curl them from flat
HS=1.04;NAME={'th':1,'ix':2,'mi':3,'rg':4,'pk':5};FB=[];HAND={}
def hand(s,g):
    mj=lambda n:MJ[s.lower()+'-'+n];w=mj('hand');y=-U(mj('finger-3-1')-w);x=mj('finger-2-1')-mj('finger-5-1');x=U(x-(x@y)*y);B=np.stack([x,y,np.cross(x,y)],1)      # palm is +z on the left, -z on the right
    lo=lambda p:(p-w)@B*HS;R0,hm=rest['hand'+s];bind={};un={}
    for f,k in NAME.items():
        j=[lo(mj(f'finger-{k}-{i}')) for i in(1,2,3,4)];p=j[0].copy()
        for i in range(3):
            dr=U(j[i+1]-j[i]);ln=np.linalg.norm(j[i+1]-j[i])
            ax=U(np.cross(-dr,V(.35,0,g))) if f=='th' else V(1,0,0);ax=U(ax-(ax@dr)*dr);m0=np.stack([ax,-dr,np.cross(ax,-dr)],1)      # as sculpted
            if f!='th':
                if i==0:sp=V(dr[0]*.75,dr[1],0);sp=U(sp)                                                         # flat: same spread, no curl
                dr=sp;ax=U(V(1,0,0)-dr[0]*dr);m=np.stack([ax,-dr,np.cross(ax,-dr)],1)
            else:m=m0
            n=f'{f}{i}{s}';bind[n]=(j[i],m0);un[n]=(p.copy(),m);rest[n]=(R0+hm@p,hm@m);p=p+dr*ln
            if n not in FB:FB.append(n)
    HAND[s]=(w,B,lo,bind,un)
for s,g in(('L',1),('R',-1)):hand(s,g)
ALL=BONES+FB;BI={b:i for i,b in enumerate(ALL)}
def add(name,mat,v,t,W,lo=None,n=None):
    n=normals(v,t) if n is None else n;idx=np.argsort(-W,1)[:,:4];w=np.take_along_axis(W,idx,1);w=w/w.sum(1,keepdims=True);meshes.append((name,mat,v,n,idx,w,t,np.zeros(len(v)) if lo is None else np.clip(lo,0,1)));print(name,len(v),len(t))
def one(n,b):W=np.zeros((n,len(ALL)));W[:,BI[b]]=1;return W
# ================= hands
for s,g in(('L',1),('R',-1)):
    w,B,lo,bind,un=HAND[s];q=(X-w)@B*HS;body=np.zeros(len(X),bool);body[np.unique(np.array(G['body']))]=1
    keep=body&(X[:,0]*g>.25)&(q[:,1]<.085)&(np.hypot(q[:,0],q[:,2])<.13);u,t=mh.tris(G,keep);v=q[u]
    Wm=np.zeros((len(X),len(ALL)))
    for bn,l in W8.items():
        if not bn.endswith('.'+s):continue
        b=bn[:-2];tgt='hand'+s
        if b.startswith('finger'):k,i=b[6:].split('-');tgt={v_:k_ for k_,v_ in NAME.items()}[int(k)]+str(int(i)-1)+s
        elif b.startswith(('lowerarm','upperarm')):tgt='farm'+s
        for i,x in l:Wm[i,BI[tgt]]+=x
    W=Wm[u]+1e-9*(np.arange(len(ALL))==BI['hand'+s]);W/=W.sum(1,keepdims=True)
    out=v*0;rem=np.ones(len(v))
    for n,(p0,m0) in bind.items():wn=W[:,BI[n]];p1,m1=un[n];out+=wn[:,None]*((v-p0)@m0@m1.T+p1);rem-=wn
    v=out+rem[:,None]*v;nail=np.zeros(len(v));R0,hm=rest['hand'+s];v=R0+v@hm.T
    v,t,W=mh.subdivide(v,t,W);add('hand'+s,'skin',v,t,W)
# ================= head. The ears sit on the head bone
S=1.08;C0=V(0,.565,.033);loc=lambda p:(p-C0)*S
H=loc(X);body=np.zeros(len(X),bool);body[np.unique(np.array(G['body']))]=1
keep=body&(H[:,1]>-.215)&(np.abs(H[:,0])<.10)&((H[:,1]>-.135)|(np.hypot(H[:,0],H[:,2]+.01)<.09));u,t=mh.tris(G,keep);h,t=mh.subdivide(H[u],t)
# the foot of the neck stays inside the collar
cc=V(0,shY+.098,-.012)-E;rr=np.hypot(h[:,0],h[:,2]-cc[2]);k=ss(.045,.018,h[:,1]-cc[1]+.25*np.minimum(h[:,2]-cc[2],0));m=1-k*(1-np.minimum(1,.052/np.maximum(rr,1e-6)));h[:,0]*=m;h[:,2]=cc[2]+(h[:,2]-cc[2])*m
def hw(v):
    f=ss(-.07,-.12,v[:,1]+.25*np.minimum(v[:,2]-.02,0));c=ss(-.14,-.20,v[:,1])*.85;W=np.zeros((len(v),len(ALL)));W[:,BI['head']]=1-f;W[:,BI['neck']]=f*(1-c);W[:,BI['chest']]=f*c;return W
# ---- hair: the scalp, lifted, drawn back to a tie behind the head
TIE=V(0,.010,-.090)
def line(v):   # height of the hairline around the head
    a=np.degrees(np.arctan2(np.abs(v[:,0]),v[:,2]-.012));return np.interp(a,[0,20,40,55,68,78,86,104,114,128,150,180],[.083,.081,.070,.052,.030,.012,.036,.036,.006,-.018,-.040,-.050])
rise=h[:,1]-line(h);scalp=ss(-.002,.012,rise)
def adj(n,t):
    e=np.unique(np.sort(np.concatenate([t[:,[0,1]],t[:,[1,2]],t[:,[2,0]]]),1),axis=0);return e
def relax(v,t,n,mask=1.):
    e=adj(len(v),t);c=np.bincount(e.ravel(),minlength=len(v))[:,None]
    for _ in range(n):s_=np.zeros_like(v);np.add.at(s_,e[:,0],v[e[:,1]]);np.add.at(s_,e[:,1],v[e[:,0]]);v=v+(s_/c-v)*.5*mask
    return v
hk=(rise>-.006)[t].any(1);hu,ht=np.unique(t[hk],return_inverse=True);ht=ht.reshape(-1,3);hv=relax(h[hu],ht,6);hv,ht=mh.subdivide(hv,ht);r_=hv[:,1]-line(hv);N=normals(hv,ht)
thick=.0015+.0095*ss(0,.022,r_)+.006*ss(-.02,-.07,hv[:,2])*ss(-.05,.0,hv[:,1]);hv=hv+N*(np.where(r_<0,-.004,thick)[:,None]);hv=relax(hv,ht,1)
pull=ss(.055,.012,np.linalg.norm(hv-TIE,axis=1));hv=hv+(TIE-hv)*pull[:,None]*.16
add('hair','hair',hv+E,ht,one(len(hv),'head'))
def tie(P):q=P-E-TIE;r=np.hypot(q[...,0],q[...,1]);return np.hypot(r-.014,q[...,2]+.004)-.0065
v,n,tt=surface(tie,E+TIE-.03,E+TIE+.03,.004);add('tie','trim',v,tt,one(len(v),'head'),n=n)
keep=~(rise>.022)[t].all(1);hu,ft=np.unique(t[keep],return_inverse=True);add('head','face',h[hu]+E,ft.reshape(-1,3),hw(h[hu]),n=normals(h,t)[hu])      # no scalp under the hair
# ---- eyes
for s,g in(('l',1),('r',-1)):
    c=loc(MJ[s+'-eye']);hb=loc(X[np.unique(np.array(G[f'helper-{s}-eye']))]);r=(hb.max(0)-hb.min(0)).mean()/2;a=np.r_[0,np.linspace(.04,.2,3),.205,np.linspace(.27,.44,4),.475,np.linspace(.6,1.7,8)];k=28
    ph=np.arange(k)/k*2*np.pi;ev=np.array([[np.sin(q)*np.cos(f),np.sin(q)*np.sin(f),np.cos(q)] for q in a for f in ph]);el=np.repeat(a,k)
    et=[[i*k+j,i*k+(j+1)%k,(i+1)*k+(j+1)%k] for i in range(len(a)-1) for j in range(k)]+[[i*k+j,(i+1)*k+(j+1)%k,(i+1)*k+j] for i in range(len(a)-1) for j in range(k)];et=np.array(et)
    tilt=.06;ev=ev@np.array([[1,0,0],[0,np.cos(tilt),-np.sin(tilt)],[0,np.sin(tilt),np.cos(tilt)]]);v=c+ev*r*.99;cen=np.cross(v[et[:,1]]-v[et[:,0]],v[et[:,2]]-v[et[:,0]])
    if (cen*ev[et[:,0]]).sum()<0:et=et[:,::-1]
    add('eye'+s.upper(),'eye',v+E,et,one(len(v),'head'),lo=el/1.7,n=ev)
# ================= face colour, painted on a cylinder round the head
RES=1024;TH=np.radians(105);YL,YH=-.20,.14
uv=lambda v:np.stack([np.arctan2(v[:,0],v[:,2]-.012)/(2*TH)+.5,(v[:,1]-YL)/(YH-YL)],1)
pos=np.zeros((RES,RES,3),np.float32);far=np.zeros((RES,RES),np.float32)
T_=uv(h)*RES;rad=np.hypot(h[:,0],h[:,2]-.012)
for f in t:
    p=T_[f]
    if p[:,0].min()<-5 or p[:,0].max()>RES+5 or np.ptp(p[:,0])>200:continue
    x0,y0=np.maximum(np.floor(p.min(0)).astype(int),0);x1,y1=np.minimum(np.ceil(p.max(0)).astype(int)+1,RES);
    if x1<=x0 or y1<=y0:continue
    gx,gy=np.meshgrid(np.arange(x0,x1)+.5,np.arange(y0,y1)+.5);d=(p[1,0]-p[0,0])*(p[2,1]-p[0,1])-(p[2,0]-p[0,0])*(p[1,1]-p[0,1])
    if abs(d)<1e-9:continue
    b=((gx-p[0,0])*(p[2,1]-p[0,1])-(p[2,0]-p[0,0])*(gy-p[0,1]))/d;c=((p[1,0]-p[0,0])*(gy-p[0,1])-(gx-p[0,0])*(p[1,1]-p[0,1]))/d;a=1-b-c;m=(a>-.02)&(b>-.02)&(c>-.02);r=a*rad[f[0]]+b*rad[f[1]]+c*rad[f[2]];m&=r>far[y0:y1,x0:x1]
    far[y0:y1,x0:x1][m]=r[m];pos[y0:y1,x0:x1][m]=(a[...,None]*h[f[0]]+b[...,None]*h[f[1]]+c[...,None]*h[f[2]])[m]
x,y,z=pos[...,0],pos[...,1],pos[...,2];ax=np.abs(x);eye=loc(MJ['l-eye']);ey=eye[1];mm=S*.001
col=np.ones((RES,RES,3))*V(226,178,150)
def mix(m,c,a=1.):global col;m=np.clip(m,0,1)[...,None]*a;col=col*(1-m)+V(*c)*m
blob=lambda cx,cy,rx,ry:np.exp(-(((ax-cx)/rx)**2+((y-cy)/ry)**2))
fr=z>.02
mix(blob(.040,ey-.036,.022,.017)*fr,(222,132,118),.42);mix(blob(0,ey-.043,.013,.012)*fr,(222,140,122),.28);mix(blob(eye[0],ey+.006,.021,.010)*fr,(176,116,98),.34);mix(blob(0,ey+.055,.05,.025)*fr,(240,200,172),.35)
mix(ss(-.075,-.12,y),(206,156,130),.4)
# lips
ml=ey-62*mm;w_=23*mm;q=np.clip(ax/w_,0,1);top=ml+(9.0*np.sqrt(1-q**2)**.9+1.4*np.exp(-((ax/mm-6)/4)**2)-1.0*np.exp(-(ax/mm/2.2)**2))*mm*.95;bot=ml-13.0*mm*(1-q**2)**.62
ed=.9*mm;lips=ss(-ed,ed,top-y)*ss(-ed,ed,y-bot)*ss(w_+ed,w_-ed,ax)*(z>.06);mix(lips,(188,108,102),.62);mix(np.exp(-((y-ml-.2*mm)/(1.0*mm))**2)*ss(w_+mm,w_-2*mm,ax)*(z>.06),(112,58,54),.7)
# brows, with a few hairs' worth of texture
rng=np.random.default_rng(4);bx=(ax-12*mm)/(33*mm);by=ey+(15.5+5.0*np.sin(np.clip(bx,0,1)*2.3)-2.0*bx)*mm;bw=(2.9-1.9*np.clip(bx,0,1)**1.5)*mm;st=.75+.25*np.sin(ax/mm*5.5+(y/mm)*3.2)
mix(ss(1.25,.45,np.abs(y-by)/bw)*ss(-.03,.10,bx)*ss(1.02,.85,bx)*(z>.04)*st,(46,30,28),.86)
# lash line: where the lid meets the eyeball
c=eye;rb=(loc(X[np.unique(np.array(G['helper-l-eye']))]).max(0)-loc(X[np.unique(np.array(G['helper-l-eye']))]).min(0)).mean()/2
dd=np.sqrt((ax-c[0])**2+(y-c[1])**2+(z-c[2])**2)-rb;mix(ss(.0022,.0007,dd)*(y>ey-.0015)*(z>.05),(28,18,18),.95);mix(ss(.0016,.0004,dd)*(y<=ey-.0015)*(z>.05),(110,66,58),.6)
# under the hair
hl=ss(-.004,.006,y-np.interp(np.degrees(np.arctan2(ax,z-.012)),[0,20,40,55,68,78,86,104,114,128,150,180],[.083,.081,.070,.052,.030,.012,.036,.036,.006,-.018,-.040,-.050]));mix(hl*(far>0),(40,30,30),.85)
n=cv2.GaussianBlur(rng.normal(0,1,(RES,RES)).astype(np.float32),(0,0),1.2)*3+cv2.GaussianBlur(rng.normal(0,1,(RES,RES)).astype(np.float32),(0,0),14)*26;col+=n[...,None]*V(1,.8,.75)
col[far==0]=V(226,178,150);cv2.imwrite(D+'face.jpg',np.clip(col,0,255).astype(np.uint8)[::-1,:,::-1],[cv2.IMWRITE_JPEG_QUALITY,88])
# ================= collar and shoes
def collar(P):
    c=V(0,shY+.098,-.012);q=P-c;q=q@np.array([[1,0,0],[0,np.cos(.20),-np.sin(.20)],[0,np.sin(.20),np.cos(.20)]]);r=np.sqrt(q[...,0]**2+(q[...,2]/1.08)**2);gap=ss(.008,.004,np.abs(q[...,0]))*(q[...,2]>0)
    return np.maximum(np.abs(r-.0610)-.0020,np.abs(q[...,1])-.021)-.0018+gap*.004
v,n,tt=surface(collar,(-.09,shY+.03,-.1),(.09,shY+.16,.09),.0045);W=np.zeros((len(v),len(ALL)));W[:,BI['chest']]=.7;W[:,BI['neck']]=.3;add('collar','silk',v,tt,W,n=n)
def shoe(P):
    d=np.full(P.shape[:-1],9.)
    for s in'LR':
        x=J[s]['an'][0];g=np.sign(x);q=sm(ell(P,V(x,.034,-.030),(.032,.038,.043)),ell(P,V(x+g*.004,.026,.090),(.040,.031,.080)),.035);q=sm(q,caps(P,V(x,.075,-.012),V(x,.035,.02),.031,.031),.03);d=np.minimum(d,np.maximum(q,-P[...,1]))
    return d
def soles(P):
    d=np.full(P.shape[:-1],9.)
    for s in'LR':
        x=J[s]['an'][0];g=np.sign(x);e=union([ell(P,V(x,.0,-.030),(.034,.2,.045)),ell(P,V(x+g*.004,.0,.090),(.042,.2,.082)),box(P,V(x,0,.03),(.031,.2,.06),.01)],.02);d=np.minimum(d,np.maximum(e,np.abs(P[...,1]-.006)-.006))
    return d
both=lambda v:np.stack([np.where(v[:,0]>0,1. if q=='footL' else 0,1. if q=='footR' else 0) for q in ALL],1)
v,n,tt=surface(shoe,(-.2,-.01,-.1),(.2,.13,.2),.0085);add('shoes','shoe',v,tt,both(v),n=n);v,n,tt=surface(soles,(-.2,-.01,-.1),(.2,.02,.2),.006);add('soles','sole',v,tt,both(v),n=n)
# ================= write
bufs=[];off=0;info=[]
def put(a):
    global off
    b=a.tobytes();b+=b'\0'*(-len(b)%4);o=off;bufs.append(b);off+=len(b);return o
for n,mat,v,N,idx,w,tt,lo in meshes:
    wi=np.round(w*255).astype(int);wi[:,0]+=255-wi.sum(1);m=dict(name=n,mat=mat,verts=len(v),tris=len(tt),pos=put(np.round(v*15000).astype('<i2')),nrm=put(np.round(N*127).astype('i1')),idx=put(idx.astype('u1')),wgt=put(wi.astype('u1')),loose=put(np.round(lo*255).astype('u1')),tri=put(tt.astype('<u4' if len(v)>65535 else '<u2')),wide=len(v)>65535)
    if n=='head':m['uv']=put(uv(v-E).astype('<f4'))
    info.append(m)
open(D+'figure.bin','wb').write(b''.join(bufs))
json.dump(dict(bones=ALL,rest=[[round(float(x),6) for x in np.concatenate([rest[b][1].T.ravel(),rest[b][0]])] for b in ALL],meshes=info,posScale=15000,tie=(E+TIE).round(4).tolist()),open(D+'figure.json','w'))
print('total verts',sum(m['verts'] for m in info),'bytes',off)
