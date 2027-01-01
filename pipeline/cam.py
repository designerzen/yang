"""Camera motion from the background: per-frame similarity (dx,dy,log-scale), person masked out."""
import cv2,numpy as np
K=np.load('kp.npy');al=np.load('alpha.npy');N=len(K)
c=cv2.VideoCapture('src.mp4');prev=None;out=np.full((N,4),np.nan)
for k in range(9815):
    ok,f=c.read()
    if al[k]<.45: prev=None;continue
    g=cv2.cvtColor(f,cv2.COLOR_BGR2GRAY);g=cv2.createCLAHE(3,(8,8)).apply(g)
    m=np.full(g.shape,255,np.uint8);m[:8]=0;m[-8:]=0;m[:,:8]=0;m[:,-8:]=0;m[360:,:560]=0
    m[120:360,200:660]&=255 if al[k]>.97 else 0
    q=K[k];v=q[:,3]>.2
    if v.sum()>5:
        a=q[v][:,:2];x0,y0=a.min(0)-35;x1,y1=a.max(0)+35;m[max(0,int(y0)):int(max(y1,0)),max(0,int(x0)):int(max(x1,0))]=0
    if k<530: m[:280,640:]=0
    if prev is not None:
        p=cv2.goodFeaturesToTrack(prev,400,.01,8,mask=pm)
        if p is not None and len(p)>12:
            n,st,_=cv2.calcOpticalFlowPyrLK(prev,g,p,None,winSize=(21,21));st=st[:,0]>0
            A,inl=cv2.estimateAffinePartial2D(p[st],n[st],ransacReprojThreshold=1)
            if A is not None and inl.sum()>10:
                s=np.hypot(A[0,0],A[1,0]);ctr=np.array([423,240.]);d=A[:,:2]@ctr+A[:,2]-ctr
                out[k]=[*d,np.log(s),inl.sum()]
    prev,pm=g,m
np.save('cam.npy',out)
v=~np.isnan(out[:,0]);print(v.sum(),'pan px total',np.nansum(out[:,0]),'tilt',np.nansum(out[:,1]),'zoom',np.exp(np.nansum(out[:,2])))
# apparent size over time: upper percentile of projected bone lengths per 600 frames
d=lambda a,b:np.linalg.norm(K[:,a,:2]-K[:,b,:2],axis=1)
for a in range(150,9800,600):
    w=slice(a,a+600);ok=(K[w][:,[5,7,11,13,15],3].min(1)>.3)
    P=lambda x:np.percentile(x[w][ok],95).round(0)
    print(a,'thigh',P(d(11,13)),P(d(12,14)),'shin',P(d(13,15)),P(d(14,16)),'uarm',P(d(5,7)),P(d(6,8)),'farm',P(d(7,9)),P(d(8,10)),'sh',P(d(5,6)),'hip',P(d(11,12)),'torso',P(np.linalg.norm((K[:,5,:2]+K[:,6,:2]-K[:,11,:2]-K[:,12,:2])/2,axis=1)))
i=slice(250,290);r=lambda j:np.median(K[i][:,j],0)
mid=lambda a,b:(r(a)+r(b))/2
print('stand ear',mid(3,4),'sh',mid(5,6),'hip',mid(11,12),'ank',mid(15,16),'heel',mid(19,22),'toe',mid(17,20))
i=slice(9700,9760);print('end ear',mid(3,4),'sh',mid(5,6),'hip',mid(11,12),'ank',mid(15,16))
