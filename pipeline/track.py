"""Track every frame of the source with RTMW3D; undo title-card crossfades first."""
import cv2,numpy as np,onnxruntime as ort,time
W,H=288,384
MEAN=np.array([123.675,116.28,103.53],np.float32);STD=np.array([58.395,57.12,57.375],np.float32)
g=np.load('border.npy');N=len(g)
card=g[:,0]<6
# alpha of footage under the card, from border contrast relative to the nearest clean frames
segs=[];st=None
for k in range(N+1):
    v=k<N and card[k]
    if v and st is None: st=k
    if not v and st is not None: segs.append((st,k-1)); st=None
alpha=np.ones(N)
C=np.median(g[[ (a+b)//2 for a,b in segs if b-a>40 and a<9500]][:,1:],0)
for a,b in segs:
    if a>9500 or b-a<40: continue
    alpha[a:b+1]=0
    for side in(-1,1):
        e=a if side<0 else b
        ref=np.median(g[np.clip([e+side*i for i in range(38,50)],0,N-1),0])
        for i in range(0,36):
            k=e+side*i
            if 0<=k<N: alpha[k]=min(1,g[k,0]/ref)
            if 0<=k<N and alpha[k]>.96: break
np.save('alpha.npy',alpha)
s=ort.InferenceSession('models/rtmw3d-x.onnx',providers=['DmlExecutionProvider','CPUExecutionProvider'])
cap=cv2.VideoCapture('src.mp4')
K=np.zeros((N,133,4),np.float32);box=None;t=time.time()
for k in range(N):
    ok,f=cap.read()
    if not ok or k>9810: break
    al=alpha[k]
    if al<.12: continue
    if al<.96: f=np.clip((f.astype(np.float32)-(1-al)*C)/al,0,255).astype(np.uint8)
    for it in range(2 if box is None else 1):
        if box is None:
            b_,g_,r_=[x.astype(int) for x in cv2.split(f)]
            m=((r_-g_>35)&(b_-g_>5)).astype(np.uint8);m=cv2.morphologyEx(m,cv2.MORPH_OPEN,np.ones((5,5)))
            ys,xs=np.nonzero(m)
            if len(xs)<500: break
            bx=[xs.min(),ys.min()-60,xs.max(),ys.max()+15]
        else: bx=box
        cx,cy=(bx[0]+bx[2])/2,(bx[1]+bx[3])/2;w,h=(bx[2]-bx[0])*1.25,(bx[3]-bx[1])*1.25
        h=max(h,w*H/W);sc=H/h
        M=np.array([[sc,0,W/2-cx*sc],[0,sc,H/2-cy*sc]],np.float32)
        im=cv2.warpAffine(f,M,(W,H),flags=cv2.INTER_LINEAR)[...,::-1].astype(np.float32)
        x,y,z=s.run(None,{'input':((im-MEAN)/STD).transpose(2,0,1)[None]})
        x,y,z=x[0],y[0],z[0]
        sx,sy=x.max(1),y.max(1)
        px=(x.argmax(1)/2-M[0,2])/sc;py=(y.argmax(1)/2-M[1,2])/sc
        pz=(z.argmax(1)/2/(W/2)-1)*2.1744869
        K[k]=np.stack([px,py,pz,np.minimum(sx,sy)],1)
        good=K[k,:,3]>.3
        if good[:17].sum()>=9:
            q=K[k][good][:,:2];box=[*q.min(0),*q.max(0)]
        else: box=None;break
    if k%1500==0: print(k,f"{time.time()-t:.0f}s",K[k,:17,3].mean(),flush=True)
np.save('kp.npy',K);v=K[:,0,3]!=0
print('frames',v.sum(),'body',K[v][:,:17,3].mean(),'feet',K[v][:,17:23,3].mean(),'hands',K[v][:,91:,3].mean())
