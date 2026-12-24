# Part of the likeness tools: see README.md here.
# Photographs the plain female head in software, finds the landmarks on it, and notes where on the skin each one lies.
import sys; sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from lib import *; import subprocess
P=np.fromfile(D+'f0.f32','<f4').reshape(-1,3); E=np.fromfile(D+'f0.eyes.f32','<f4').reshape(-1,3); et=np.fromfile(D+'f0.eyetri.u32','<u4').reshape(-1,3).astype(int)
tex=np.asarray(Image.open(ROOT+'assets-src/npm/ara/x/package/assets/textures/skin_young_caucasian_female.jpg').convert('RGB')).astype(np.float32)
c=E.mean(0); print('eyes at',c, 'top',P[:,1].max()); n=normals(P); 
out={}
def shot(yaw,name,S=900/ (3.0)):
    w=h=1000; R=np.array([[np.cos(yaw),0,np.sin(yaw)],[0,1,0],[-np.sin(yaw),0,np.cos(yaw)]]); al=np.concatenate([P,E]); T=np.concatenate([tri,et+len(P)]); Q=(al-c)@R.T; near=(Q[T][:,:,1]>-3).all(1); T2=T[near]; ids=np.nonzero(near)[0]
    d=16.; k=S*d/(d-Q[:,2]); X=np.stack([w/2+Q[:,0]*k,h*0.5-Q[:,1]*k,-Q[:,2]],1); idx,bc,z=raster(X,T2,w,h); img=np.full((h,w,3),128,np.float32); m=idx>=0; t=ids[idx[m]]; b=bc[m]; sk=t<len(tri); 
    N=np.concatenate([n,normals(E,et)])@R.T; nn=(N[T[t]]*b[:,:,None]).sum(1); sh=(0.55+0.45*np.clip(nn[:,2]*0.9+nn[:,1]*0.3,0,1))[:,None]
    col=np.zeros((len(t),3),np.float32); u=(uvs[tuv[t[sk]]]*b[sk][:,:,None]).sum(1); col[sk]=sample(tex,u[:,0]*2048,(1-u[:,1])*2048)
    p=(np.concatenate([P,E])[T[t]]*b[:,:,None]).sum(1); ey=~sk; ec=[E[E[:,0]>0].mean(0),E[E[:,0]<0].mean(0)]
    for e in ec: r=np.hypot(p[:,0]-e[0],p[:,1]-e[1]); s=ey&(np.abs(p[:,0]-e[0])<0.2); col[s]=235; col[s&(r<0.062)]=[70,90,100]; col[s&(r<0.026)]=10
    img[m]=col*sh; Image.fromarray(img.clip(0,255).astype(np.uint8)).save(D+name+'.png'); return X,T2,ids,idx,bc
V={'c0':0,'cq':-np.pi/4,'cs':-np.pi*0.42}
R={k:shot(v,k) for k,v in V.items()}
subprocess.run([sys.executable,ROOT+'tools/likeness/landmarks.py']+[D+k+'.png' for k in V],stderr=subprocess.DEVNULL)
al=np.concatenate([P,E])
for k in V:
    if not os.path.exists(D+k+'.png.lm.json'): print(k,'no face'); continue
    L=np.array(json.load(open(D+k+'.png.lm.json'))['lm']); X,T2,ids,idx,bc=R[k]; o=[]
    for x,y,_ in L:
        i,j=int(np.clip(x,0,999)),int(np.clip(y,0,999)); t=idx[j,i]
        if len(o)<468 and (t<0 or ids[t]>=len(tri)):  # off the skin: the nearest skin to it
            a,b2=max(0,j-14),max(0,i-14); W2=idx[a:j+15,b2:i+15]; s2=(W2>=0)&(ids[W2]<len(tri)); 
            if not s2.any(): o.append(None); continue
            yy,xx=np.nonzero(s2); q=np.argmin((yy+a-j)**2+(xx+b2-i)**2); j,i=yy[q]+a,xx[q]+b2; t=idx[j,i]
        if t<0: o.append(None); continue
        o.append([int(ids[t]),*[float(v) for v in bc[j,i]]])
    out[k]=o; print(k,sum(a is None for a in o),'off the face',sum(a is not None and a[0]>=len(tri) for a in o),'on eyes')
json.dump(out,open(D+'corr.json','w'))
