# Part of the likeness tools: see README.md here.
import sys; sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from lib import *; from scipy.optimize import least_squares, lsq_linear; import subprocess
Q=ROOT+'assets-src/portraits/'
who,mix=sys.argv[1],sys.argv[2]; LAM=float(os.environ.get('LAM','0.10'))
subprocess.run(['node',ROOT+'tools/likeness/base.mjs',D+'b_'+who,mix],check=True,cwd=ROOT)
B=np.fromfile(D+'b_'+who+'.f32','<f4').reshape(-1,3).astype(float); N=len(B); J=json.load(open(D+'names.json')); names=J['names']
UP=np.array([0,6.79,0])-np.fromfile(D+'b_'+who+'.eyes.f32','<f4').reshape(-1,3).mean(0); UP[0]=UP[2]=0; UP*=(abs(UP[1])>0.15); B+=UP # (men are taller: everybody's eyes are brought to one height, and build-cast.mjs puts them back)
T=np.fromfile(D+'targets.f32','<f4').reshape(len(names),-1,3)[:,:N]
use=[i for i,n in enumerate(names) if not n.startswith(('neck/','ears/')) and 'epicanthus' not in n and 'head-angle' not in n and 'head-trans' not in n and 'laugh' not in n and 'dimples' not in n]+[i for i,n in enumerate(names) if n.startswith('neck/') and n[-3:] not in('-in','out')]
T=T[use].astype(float); names=[names[i] for i in use]
C=json.load(open(D+'corr.json')); DIST=16.
def lmk(view): # which skin points and weights make each landmark
    ids=[];tr=[];w=[]
    for i,c in enumerate(C[view]):
        if c is None or c[0]>=len(tri) or i>=468: continue
        ids.append(i); tr.append(tri[c[0]]); w.append(c[1:])
    return np.array(ids),np.array(tr),np.array(w)
views=[('c0','',1.0),('cq','-q',0.7),('cs','-s',0.12)][:2 if who=='man1' else 3] # (his profile came out pouting)
V=[]
for cv,suf,wt in views:
    f=Q+who+suf+'.png.lm.json'
    if not os.path.exists(f) or cv not in C: print('no',suf); continue
    j=json.load(open(f)); ids,tr,w=lmk(cv); L=np.array(j['lm'])[ids]; keep=np.ones(len(ids),bool)
    c0=B.copy(); p=(c0[tr]*w[:,:,None]).sum(1)
    if suf: # only the near half is trustworthy
        keep=p[:,0]>(-0.12 if suf=='-q' else 0.05)
    V.append(dict(suf=suf,ids=ids[keep],tr=tr[keep],w=w[keep],L=L[keep,:2],wt=wt,img=(j['w'],j['h']),yaw={'':0,'-q':-np.pi/4,'-s':-np.pi/2}[suf]))
E0=np.array([0,6.8,0.9])
def cam(c,p):
    y,x,r,s,tx,ty=c; cy,sy,cx,sx,cr,sr=np.cos(y),np.sin(y),np.cos(x),np.sin(x),np.cos(r),np.sin(r)
    R=np.array([[cr,-sr,0],[sr,cr,0],[0,0,1]])@np.array([[1,0,0],[0,cx,-sx],[0,sx,cx]])@np.array([[cy,0,sy],[0,1,0],[-sy,0,cy]]); q=(p-E0)@R.T; k=s*DIST/(DIST-q[:,2]); return np.stack([tx+q[:,0]*k,ty-q[:,1]*k],1),q,k,R
def pts(P,v): return (P[v['tr']]*v['w'][:,:,None]).sum(1)
for v in V: 
    m=v['L'].mean(0); v['c']=np.array([v['yaw'],0,0,(v['L'][:,1].max()-v['L'][:,1].min())/1.9,m[0],m[1]])
# the outline of her face from the side
side=next((v for v in V if v['suf']=='-s'),None); OUT=None
if side:
    im=np.asarray(Image.open(Q+who+'-s.png').convert('RGB')).astype(float); bg=im[60:200,30:200].reshape(-1,3).mean(0); d=np.abs(im-bg).max(2)
    from scipy.ndimage import gaussian_filter, median_filter
    d=gaussian_filter(d,2); on=d>17; OUT=np.full(im.shape[0],np.nan)
    for y in range(im.shape[0]):
        r=np.nonzero(on[y])[0]
        if len(r): # the first run that goes on for a while
            for x in r[:400]:
                if on[y,x:x+25].all(): OUT[y]=x; break
    OUT=median_filter(OUT,9)
# where the background ends in each picture
from scipy.ndimage import gaussian_filter as GF, binary_opening, binary_fill_holes, label
for v in V:
    im=np.asarray(Image.open(Q+who+v['suf']+'.png').convert('RGB')).astype(float); g=np.concatenate([im[40:260,20:120].reshape(-1,3),im[40:260,-120:-20].reshape(-1,3)]); dd=GF(np.abs(im-GF(im,1)*0-np.median(g,0)).max(2),2.5); on=binary_fill_holes(binary_opening(dd>18,iterations=3)); lb,nn=label(on); v['on']=lb==np.bincount(lb[lb>0]).argmax()
n0=normals(B[:13380]); HD=np.nonzero(B[:13380,1]>5.0)[0]
def outline(P):
    '''Points of the skin that make its outline in each picture, and how far (in decimetres, along which way) the picture's outline is from them.'''
    out=[]
    for v in V:
        x,q,k,R=cam(v['c'],P[HD]); s=v['c'][3]; on=v['on']; H,W_=on.shape; Y=P[HD,1]
        # the neck, row by row
        band=(np.abs(P[HD,0])<0.75)&(Y<5.75)&(Y>5.0)
        for y0 in np.arange(5.15,5.66,0.05) if v['suf']!='-q' else []:
            b=np.nonzero(band&(np.abs(Y-y0)<0.05))[0]
            if len(b)<4: continue
            for sg in(-1,1):
                j=b[np.argmax(sg*x[b,0])]; px,py=x[j]; py=int(np.clip(py,0,H-1)); c=int(np.clip(np.median(x[b,0]),0,W_-1))
                if not on[py,c]: continue
                row=on[py,c:] if sg>0 else on[py,:c+1][::-1]; e=np.argmin(row) if not row.all() else None
                if e is None or e<20: continue
                r=sg*((c+sg*e)-px)/k[j]*1.0
                if v['suf']=='-s' and sg>0 and y0>5.45: continue
                if v['suf']=='-s' and sg<0 and y0>5.5: continue
                if abs(r)<0.45: out.append((v,HD[j],0,sg*r,0.8))
        # the skull lies a finger's breadth inside the hair
        c3=np.array([[0,6.95,0.2]]); (cx,cy),=cam(v['c'],c3)[0]; up=np.nonzero(Y>6.95)[0]; an=np.arctan2(-(x[up,1]-cy),x[up,0]-cx); rad=np.hypot(x[up,0]-cx,x[up,1]-cy)
        for th in np.radians(np.arange(15,166,10)):
            if v['suf']=='' or v['suf']=='-q' and 60<np.degrees(th)<120 or v['suf']=='-s' and np.degrees(th)<115:
                b=np.nonzero(np.abs(an-th)<0.09)[0]
                if not len(b): continue
                j=up[b[np.argmax(rad[b])]]; t=np.arange(20,900,2); xx=(cx+np.cos(th)*t).astype(int); yy=(cy-np.sin(th)*t).astype(int); g=(xx>=0)&(xx<W_)&(yy>=0)&(yy<H); hit=np.nonzero(~on[yy[g],xx[g]])[0]
                if not len(hit): continue
                r=t[hit[0]]/k[j]-0.10-np.hypot(x[j,0]-cx,x[j,1]-cy)/k[j]
                if abs(r)<0.6: out.append((v,HD[j],0,r*np.cos(th),0.5)); out.append((v,HD[j],1,r*np.sin(th),0.5))
    return out
TOP=np.array([0.45 if 'scale-depth' in n and not n.startswith('nose') or 'trans-forward' in n and not n.startswith('neck') else 0.8 for n in names]); STIFF=np.array([2.2 if 'depth' in n or 'forward' in n or 'backward' in n or 'prognath' in n else 1 for n in names])
from scipy.spatial import cKDTree
MI=cKDTree(B).query(B*[-1,1,1])[1]
P=B.copy(); a=np.zeros(len(names))
mid=np.nonzero((np.abs(B[:13380,0])<0.02)&(B[:13380,2]>0.9)&(B[:13380,1]>5.75)&(B[:13380,1]<7.5))[0]
nrm=normals(B[:13380]); mid=mid[nrm[mid,2]>0.15]
for it in range(12):
    for v in V:
        p=pts(P,v); W8=np.ones(len(p)); f=lambda c:((cam(c,p)[0]-v['L'])/v['c'][3]*W8[:,None]).ravel()
        v['c']=least_squares(f,v['c'],loss='soft_l1',f_scale=0.03).x
    rows=[];rhs=[]
    for v in V:
        x,q,k,R=cam(v['c'],pts(P,v)); s=v['c'][3]; r=(v['L']-x)/s; wt=v['wt']/(1+(np.linalg.norm(r,axis=1)/0.12)**2)
        dT=(T[:,v['tr']]*v['w'][None,:,:,None]).sum(2)@R.T; kk=(k/s)[None,:]
        cur=np.tensordot(a,dT,1)
        for ax,sg in((0,1),(1,-1)): rows.append((dT[:,:,ax]*kk*wt).T); rhs.append((sg*r[:,ax]+cur[:,ax]*kk[0])*wt)
    if OUT is not None and it>2:
        x,q,k,R=cam(side['c'],P[mid]); s=side['c'][3]; ox=OUT[np.clip(x[:,1].astype(int),0,len(OUT)-1)]; r=(ox-x[:,0])/s; g=np.isfinite(r)&(np.abs(r)<0.35); dT=T[:,mid]@R.T; cur=np.tensordot(a,dT,1)[:,0]
        rows.append((dT[:,g,0]*(k[g]/s)*1.6).T); rhs.append((r[g]+cur[g]*(k[g]/s))*1.6)
    if it>1:
        for v,i,ax,r,wt in outline(P): R=cam(v['c'],P[i:i+1])[3]; dT=T[:,i]@R.T; rows.append((dT[:,ax]*wt)[None]); rhs.append(np.array([(r+a@dT[:,ax])*wt]))
    A=np.concatenate(rows); b=np.concatenate(rhs); reg=np.diag(STIFF)*LAM*np.sqrt(len(b)/468)
    sol=lsq_linear(np.concatenate([A,reg]),np.concatenate([b,np.zeros(len(a))]),bounds=(0,TOP)); a=sol.x
    P=B+np.tensordot(a,T,1)
def err(P): return ' '.join(f"{v['suf'] or 'front'} {np.linalg.norm(cam(v['c'],pts(P,v))[0]-v['L'],axis=1).mean()/v['c'][3]*100:.1f}mm" for v in V)
print(who,'sliders:',err(P))
# what the sliders cannot reach, spread smoothly
from scipy.spatial.distance import cdist
for it in range(4):
    acc={}
    for v in V[:2]:
        x,q,k,R=cam(v['c'],pts(P,v)); r=(v['L']-x)/k[:,None]; 
        for i,(rx,ry),p in zip(v['ids'],r,pts(P,v)): acc.setdefault(int(i),[]).append((R,rx,-ry,p,v['wt']))
    cp=[];cd=[]
    for i,l in acc.items():
        A=np.concatenate([w*np.stack([R[0],R[1]]) for R,rx,ry,p,w in l]+[0.35*np.eye(3)]); b=np.concatenate([w*np.array([rx,ry]) for R,rx,ry,p,w in l]+[np.zeros(3)]); d=np.linalg.lstsq(A,b,rcond=None)[0]; n=np.linalg.norm(d); d*=min(1,0.16/max(n,1e-9)); 
        cp.append(l[0][3]); cd.append(d)
        if len(l)>1 and l[0][3][0]>0.15: cp.append(l[0][3]*[-1,1,1]); cd.append(d*[-1,1,1]*[0,0,1.0]) # how deep her far side is, by the near one
    if OUT is not None:
        x,q,k,R=cam(side['c'],P[mid]); ox=OUT[np.clip(x[:,1].astype(int),0,len(OUT)-1)]; r=(ox-x[:,0])/k
        for i,rr in zip(mid,r):
            if np.isfinite(rr) and abs(rr)<0.2: cp.append(P[i]); cd.append(np.array([0,0,-rr*1.0])) # she looks to the left
    for v,i,ax,r,wt in outline(P):
        if P[i,1]>6.9: continue # (the skull is under the hair: the sliders will do)
        R=cam(v['c'],P[i:i+1])[3]; cp.append(P[i]); cd.append(R[ax]*np.clip(r,-0.12,0.12)*(1.6 if v['suf']=='' else 1.2))
    cp=np.array(cp);cd=np.array(cd); SG=0.16; K=np.exp(-cdist(cp,cp)**2/(2*SG**2)); w=np.linalg.solve(K+0.6*np.eye(len(cp)),cd)
    head=np.nonzero(P[:,1]>5.2)[0]; M=np.exp(-cdist(P[head],cp)**2/(2*SG**2))@w
    # the eyeballs go as they are
    ball=(head>=13380)
    for sgn in(1,-1):
        g=ball&(np.abs(P[head,0]*sgn-0.31)<0.22)&(np.abs(P[head,1]-P[head][ball][:,1].mean())<9); 
        if g.any(): pass
    F=np.zeros_like(P); F[head]=M; F=0.6*F+0.4*F[MI]*[-1,1,1] if it<3 else 0.75*F+0.25*F[MI]*[-1,1,1]
    if it==0: F=0.5*F+0.5*F[MI]*[-1,1,1]
    f=np.clip((P[:,1]-4.95)/0.35,0,1)[:,None]; P+=F*f
r_=outline(P); print('  outline off by', round(float(np.mean([abs(t[3]) for t in r_]))*100,1),'mm over',len(r_)); print(who,'with the rest:',err(P)); print('  ',', '.join(f'{n.split("/")[1]} {x:.2f}' for n,x in sorted(zip(names,a),key=lambda t:-t[1])[:14]))
P.astype('<f4').tofile(D+'p_'+who+'.f32'); json.dump({'cams':{v['suf']:list(v['c']) for v in V},'up':float(UP[1]),'E0':list(E0),'DIST':DIST},open(D+'p_'+who+'.json','w'))
# show it over the picture
o=[]
for v in V:
    im=Image.open(Q+who+v['suf']+'.png').convert('RGB'); x,q,k,R=cam(v['c'],P); f=2.5; w,h=int(im.width/f),int(im.height/f); X=np.stack([x[:,0]/f,x[:,1]/f,-q[:,2]],1); hd=(P[tri][:,:,1]>4.6).all(1); idx,bc,z=raster(X,tri[hd],w,h); n=normals(P)@R.T; m=idx>=0; nn=(n[tri[hd][idx[m]]]*bc[m][:,:,None]).sum(1); a_=np.asarray(im.resize((w,h))).astype(float); g=a_.copy(); g[m]=(np.clip(nn[:,2]*0.8+nn[:,1]*0.3-nn[:,0]*0.2,0,1)[:,None]*200+30); mixd=a_.copy(); mixd[m]=0.5*a_[m]+0.5*g[m]; o+= [a_,g,mixd]
Image.fromarray(np.concatenate(o,1)[int(100/2.5):int(1900/2.5)].astype(np.uint8)).save(D+'see_'+who+'.png')
