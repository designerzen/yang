import cv2,numpy as np,json
c=cv2.VideoCapture('src.mp4');g=[];i=0
# title-card detection: border pixels close to card green
while True:
    ok,f=c.read()
    if not ok:break
    s=cv2.resize(f,(106,60)).astype(float)
    b=np.concatenate([s[:6].reshape(-1,3),s[30:40,:12].reshape(-1,3),s[30:40,-12:].reshape(-1,3)])
    g.append((b.std(0).mean(),*b.mean(0)));i+=1
g=np.array(g);np.save('border.npy',g)
card=(g[:,0]<6)
fps=30000/1001
st=None
for k in range(len(card)+1):
    v=k<len(card) and card[k]
    if v and st is None: st=k
    if not v and st is not None:
        print(f"{st}-{k-1}  {st/fps:.2f}-{(k-1)/fps:.2f}s len {(k-st)/fps:.2f}");st=None
