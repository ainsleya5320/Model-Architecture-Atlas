# Part of the likeness tools: see README.md here.
# Lays the photographs of a face on the skin's picture. Out: the head part of the picture, Z times the old size.
import sys; sys.path.insert(0,__import__('os').path.dirname(__import__('os').path.abspath(__file__)))
from lib import *; from scipy.ndimage import gaussian_filter as GF, binary_opening, binary_fill_holes, label, binary_erosion, binary_dilation, zoom
Q=ROOT+'assets-src/portraits/'; TX=ROOT+'assets-src/npm/ara/x/package/assets/textures/'
who,base=sys.argv[1],sys.argv[2]; MAN='_male' in base; Z=1.5; L0,T0,LW,LH=1290,340,758,1430; w,h=int(LW*Z),int(LH*Z)
P=np.fromfile(D+'p_'+who+'.f32','<f4').reshape(-1,3).astype(float); J=json.load(open(D+'p_'+who+'.json')); E0=np.array(J['E0']); DIST=J['DIST']
def cam(c,p):
    y,x,r,s,tx,ty=c; cy,sy,cx,sx,cr,sr=np.cos(y),np.sin(y),np.cos(x),np.sin(x),np.cos(r),np.sin(r)
    R=np.array([[cr,-sr,0],[sr,cr,0],[0,0,1]])@np.array([[1,0,0],[0,cx,-sx],[0,sx,cx]])@np.array([[cy,0,sy],[0,1,0],[-sy,0,cy]]); q=(p-E0)@R.T; k=s*DIST/(DIST-q[:,2]); return np.stack([tx+q[:,0]*k,ty-q[:,1]*k,-q[:,2]],1),R
# the skin's picture, point by point: where each lies on her
uvp=np.stack([(uvs[:,0]*2048-L0)*Z,((1-uvs[:,1])*2048-T0)*Z,np.zeros(len(uvs))],1)
inside=((uvp[tuv][:,:,0]>-40)&(uvp[tuv][:,:,0]<w+40)&(uvp[tuv][:,:,1]>-40)&(uvp[tuv][:,:,1]<h+40)).all(1); ti=np.nonzero(inside)[0]
f=D+'uvmap.npz'
if not os.path.exists(f): idx,bc,_=raster(uvp,tuv[ti],w,h); np.savez(f,idx=idx,bc=bc)
z=np.load(f); idx,bc=z['idx'],z['bc']; M=idx>=0; t=ti[idx[M]]; b=bc[M]
def at(A): return (A[tri[t]]*b[:,:,None]).sum(1)
N=normals(P[:13380]); pos=at(P); nor=at(N); nor/=np.linalg.norm(nor,axis=1,keepdims=True)
bt=np.asarray(Image.open(TX+f'skin_{base}.jpg').convert('RGB').crop((L0,T0,L0+LW,T0+LH)).resize((w,h),3)).astype(np.float32)
acc=[]; 
for suf,flip,lo,hi in(('',1,0.30,0.62),('-q',1,0.25,0.6),('-q',-1,0.25,0.6),('-s',1,0.25,0.6),('-s',-1,0.25,0.6)):
    if suf not in J['cams']: acc.append([np.zeros(len(pos)),1e-3,np.zeros((len(pos),3))]); continue
    im=np.asarray(Image.open(Q+who+suf+'.png').convert('RGB')).astype(np.float32); c=np.array(J['cams'][suf]); F=np.array([flip,1,1])
    g=np.concatenate([im[40:260,20:120].reshape(-1,3),im[40:260,-120:-20].reshape(-1,3)]); on=binary_fill_holes(binary_opening(GF(np.abs(im-np.median(g,0)).max(2),2)>18,iterations=3)); 
    mx,mn=im.max(2),im.min(2); cloth=binary_dilation(binary_opening((mn>150)&((mx-mn)<30),iterations=3),iterations=14); cloth[:int(J['cams'][suf][5]+J['cams'][suf][3]*0.9)]=False
    good=GF((binary_erosion(on,iterations=6)&~cloth).astype(np.float32),3)
    s,R=cam(c,P*F); f2=0.5; S=np.stack([s[:,0]*f2,s[:,1]*f2,s[:,2]],1); hd=(P[tri][:,:,1]>4.4).all(1); _,_,zb=raster(S[:13380],tri[hd],int(im.shape[1]*f2),int(im.shape[0]*f2))
    x,_=cam(c,pos*F); n=(nor*F)@R.T; e=np.array([[0,0,DIST]])-np.stack([(pos*F-E0)@R.T],0)[0]; e/=np.linalg.norm(e,axis=1,keepdims=True); face=(n*e).sum(1)
    zi=zb[np.clip((x[:,1]*f2).astype(int),0,zb.shape[0]-1),np.clip((x[:,0]*f2).astype(int),0,zb.shape[1]-1)]
    vis=(x[:,2]<zi+0.045)&(x[:,0]>2)&(x[:,0]<im.shape[1]-3)&(x[:,1]>2)&(x[:,1]<im.shape[0]-3)
    wt=np.clip((face-lo)/(hi-lo),0,1)**1.5*vis*np.clip(sample(good[...,None],x[:,0],x[:,1])[:,0]*2-1,0,1)
    if suf and flip>0: wt*=np.clip(pos[:,0]/0.15+0.3,0,1)
    if suf and flip<0: wt*=np.clip(-pos[:,0]/0.15+0.3,0,1)
    pref={'':3.0,'-q':1.0,'-s':0.55}[suf]; col=sample(im,x[:,0],x[:,1]); acc.append([wt,pref,col])
W0=np.zeros((5,h,w),np.float32); C0=np.zeros((5,h,w,3),np.float32)
for k,(wt,pref,col) in enumerate(acc): W0[k][M]=wt; C0[k][M]=col
# the pictures brought to the front one's colour, by large soft patches
fr=W0[0]>0.5
for k in range(1,5):
    both=((W0[0]>0.25)&(W0[k]>0.25)).astype(np.float32); 
    if both.sum()<500: continue
    lum=C0[0].mean(2)>70; both*=lum&(C0[k].mean(2)>70)
    glob=np.array([(C0[0][...,q]*both).sum()/(C0[k][...,q]*both).sum() for q in range(3)]); sg=40*Z/1.5; den=GF(both,sg)+0.02
    gain=np.stack([(GF(C0[0][...,q]*both,sg)+0.02*glob[q]*100)/(GF(C0[k][...,q]*both,sg)+0.02*100) for q in range(3)],2); C0[k]*=np.clip(gain,0.6,1.6)
pf=np.array([a[1] for a in acc])[:,None,None]
def soft(sg): 
    A=np.stack([np.minimum(GF(W0[k],sg),W0[k]) for k in range(5)])*pf; return A
fine=(W0*pf)**3; coarse=soft(8)
def norm(A): return A/np.maximum(A.sum(0),1e-6)
lo=np.stack([GF(C0[k]*(W0[k]>0.02)[...,None],(5,5,0))/np.maximum(GF((W0[k]>0.02).astype(np.float32),5),1e-3)[...,None] for k in range(5)])
out=(norm(coarse+1e-5*W0)[...,None]*lo).sum(0)+(norm(fine)[...,None]*(C0-lo)*(W0>0.02)[...,None]).sum(0)
have=np.clip((W0*pf).sum(0)*2.2,0,1); 
# the rest of her skin is the plain one, in her own colour: matched on cheeks and throat
sk=(have>0.9)&(out.mean(2)>75); y=np.zeros((h,w)); y[M]=pos[:,1]; x3=np.zeros((h,w)); x3[M]=np.abs(pos[:,0]); zz=np.zeros((h,w)); zz[M]=pos[:,2]
ref=sk&(((y>6.0)&(y<6.5)&(x3>0.3)&(x3<0.6))|((y<5.6)&(y>5.2)))
mu,mb=np.median(out[ref],0),np.median(bt[ref],0); keep_=((zz>-0.1)|(y<5.0))[...,None]; bl=GF(bt,(25,25,0)); plain=np.clip(np.where(keep_,mu+(bt-mb)*0.85,mu+(bt-bl)*0.5),0,255); print(who,'skin',mu.round(),'plain was',mb.round(),'covered',round(float(have[M].mean()),2))
# her hair's own colour on the scalp where no picture reaches
hc=np.median(out[(have>0.9)&(y>7.3)],0); scalp=np.clip((y-6.6)/0.25,0,1)*np.clip((0.55-zz)/0.3,0,1); scalp=np.maximum(scalp,np.clip((y-5.95)/0.25,0,1)*np.clip((-0.15-zz)/0.2,0,1)); scalp=np.maximum(scalp,np.clip((y-7.15)/0.15,0,1)); scalp*=M
plain=plain*(1-scalp[...,None])+hc*(0.8+0.2*bt.mean(2,keepdims=True)/255)*scalp[...,None]
soft_=np.where(have>0,GF(have,9),0); H=(np.minimum(have,soft_**1.5))[...,None]; res=out*H+plain*(1-H)
# the shade beneath her chin was the photographer's, and the game has its own: her neck is evened out
ck=sk&(y>6.0)&(y<6.5)&(x3>0.3)&(x3<0.6); want=np.median(res[ck],0)*0.97; m1=(M&(y<6.1)).astype(np.float32); sg=26*Z/1.5; low=np.stack([GF(res[...,q]*m1,sg)/np.maximum(GF(m1,sg),1e-3) for q in range(3)],2); nk=np.clip((5.82-y)/0.22,0,1)*M*0.9
res=res*(1-nk[...,None]+nk[...,None]*np.clip(want/np.maximum(low,20),0.8,2.2))
# and the shade down the sides of her cheeks, by half
sd=M&(y>5.6)&(y<6.75)&(zz>0.25)&(res.mean(2)>95); m2=sd.astype(np.float32); low=np.stack([GF(res[...,q]*m2,sg)/np.maximum(GF(m2,sg),1e-3) for q in range(3)],2); ch=GF(m2*np.clip((x3-0.35)/0.2,0,1),6*Z/1.5)*m2*0.6; res=res*(1-ch[...,None]+ch[...,None]*np.clip(want/np.maximum(low,20),0.95,1.5))
# where her hair starts, every ten degrees round from her brow: metres above her eyes, as the game measures them
hd=pos[:,1]>E0[1]; back=pos[hd][:,2].min(); cz=(back+E0[2]+0.12)/2; az=np.degrees(np.arctan2(x3[M],zz[M]-cz)); hy=(y[M]-E0[1])*0.104; cm=GF(res,(1.5,1.5,0))[M]; isH=np.linalg.norm(cm-hc,axis=1)<np.linalg.norm(cm-mu,axis=1)*1.0; line=[]
for a in range(0,101,10):
    k=np.abs(az-a)<5; best=None
    for t0 in np.arange(-0.03 if a>50 else 0.03,0.10,0.001):
        b=k&(hy>t0)&(hy<t0+0.010)
        if b.sum()>20 and isH[b].mean()>0.62: best=t0+0.003; break
    line.append(best)
print(who,'line',[None if v is None else round(float(v),3) for v in line])
# the down on her nape is combed up with the rest: skin below the line where the game's hair begins
nl=np.interp(np.arange(0,181,1),[0,86,92,100,112,122,136,160,180],[-9,-9,0.004,0.004,-0.004,-0.020,-0.047,-0.064,-0.068]); az2=np.zeros((h,w)); az2[M]=az; hy2=np.zeros((h,w)); hy2[M]=hy; nape=np.clip((np.interp(az2,np.arange(181),nl)-hy2)/0.004,0,1)*M*(az2>90); near_=GF(res,(2,2,0)); nape=np.maximum(nape,(M&(az2>70)&(hy2<-0.012)&(np.linalg.norm(near_-hc,axis=2)<np.linalg.norm(near_-mu,axis=2)*1.4)).astype(float)); nape=np.maximum(nape,np.clip((az2-62)/12,0,1)*np.clip((-0.052-hy2)/0.006,0,1)*M); nape=GF(nape*(not MAN),1.5)*M
if MAN: # a man's is cropped, and fades out into his neck
    low=np.interp(az2,[0,74,82,96,112,136,180],[-9,-9,-0.030,-0.012,-0.022,-0.034,-0.040]); u=np.clip((low-hy2)/0.020,0,1); nape=GF(u*u*(3-2*u)*M,3)*M
if True: res=res*(1-nape[...,None])+np.clip(mu*0.96+(bt-bl)*0.4,0,255)*nape[...,None]
# spread the edges outward so that no seam shows
full=M.copy(); 
from scipy.ndimage import distance_transform_edt as edt
_,(iy,ix)=edt(~full,return_indices=True); res=res[iy,ix]
# a plain patch in the corner, for her arms and shins
r=np.random.default_rng(3); px=np.s_[0:int(96*Z),int(672*Z):w]; n1=GF(r.normal(size=(int(96*Z),w-int(672*Z))),6)*14+GF(r.normal(size=(int(96*Z),w-int(672*Z))),1.2)*5; res[px]=mu+n1[...,None]*[1,1.05,1.1]
Image.fromarray(res.clip(0,255).astype(np.uint8)).save(D+'t_'+who+'.png'); json.dump({'skin':mu.tolist(),'plain':mb.tolist(),'hair':hc.tolist(),'line':[None if v is None else round(float(v),4) for v in line]},open(D+'t_'+who+'.json','w'))
if len(sys.argv)>3: Image.fromarray(np.concatenate([bt,out*have[...,None],res],1).clip(0,255).astype(np.uint8)).resize((w*3//2,h//2)).save(D+'tt_'+who+'.png')
