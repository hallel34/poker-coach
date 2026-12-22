import bpy, sys, time, math, numpy as np
from skimage.measure import marching_cubes
from scipy.ndimage import map_coordinates
from scipy.spatial import cKDTree
V=lambda *a: np.array(a,dtype=np.float32)
# ---------- sdf ----------
def smin(a,b,k): h=np.clip(.5+.5*(b-a)/k,0,1); return b*(1-h)+a*h-k*h*(1-h)
def smax(a,b,k): return -smin(-a,-b,k)
def ell(p,c,r): r=V(*r); q=(p-V(*c)); k0=np.linalg.norm(q/r,axis=-1); k1=np.linalg.norm(q/(r*r),axis=-1); return k0*(k0-1)/np.maximum(k1,1e-6)
def sph(p,c,r): return np.linalg.norm(p-V(*c),axis=-1)-r
def cap(p,a,b,ra,rb=None):
    rb=ra if rb is None else rb; a=V(*a); b=V(*b); ba=b-a; h=np.clip(((p-a)@ba)/(ba@ba),0,1); return np.linalg.norm(p-a-h[...,None]*ba,axis=-1)-(ra+(rb-ra)*h)
def poly(p,pts,rs):
    d=None
    for i in range(len(pts)-1):
        e=cap(p,pts[i],pts[i+1],rs[i],rs[i+1]); d=e if d is None else np.minimum(d,e)
    return d
def box(p,c,b,r): q=np.abs(p-V(*c))-V(*b)+r; return np.linalg.norm(np.maximum(q,0),axis=-1)+np.minimum(q.max(-1),0)-r
def tor(p,c,R,r,sx=1,sy=1): q=p-V(*c); return np.hypot(np.hypot(q[...,0]/sx,q[...,1]/sy)-R,q[...,2])-r
def rotx(p,c,a): q=p-V(*c); ca,sa=math.cos(a),math.sin(a); return np.stack([q[...,0],ca*q[...,1]+sa*q[...,2],-sa*q[...,1]+ca*q[...,2]],-1)
def sym(p): q=p.copy(); q[...,0]=np.abs(q[...,0]); return q
def noise(p,f,seed=0):
    r=np.random.RandomState(seed); o=0
    for i in range(6): d=r.normal(size=3); d/=np.linalg.norm(d); o=o+np.sin(p@(d*f*(1+i*.25)).astype(np.float32)+r.uniform(0,6.3))
    return o/6
STEP=.02
class Grid:
    def __init__(s,lo,hi,step=None): 
        step=step or STEP; s.lo=V(*lo); s.st=step; ax=[np.arange(l,h,step,dtype=np.float32) for l,h in zip(lo,hi)]; s.p=np.stack(np.meshgrid(*ax,indexing='ij'),-1)
def interp(g,f,pts): return map_coordinates(f,((pts-g.lo)/g.st).T,order=1,mode='nearest')
def grad(g,f,pts,e=.02): return np.stack([interp(g,f,pts+V(*(e if i==j else 0 for j in range(3))))-interp(g,f,pts-V(*(e if i==j else 0 for j in range(3)))) for i in range(3)],-1)/(2*e)
# ---------- blender ----------
def lin(h): h=h.lstrip('#'); c=np.array([int(h[i:i+2],16)/255 for i in (0,2,4)]); return np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4)
def mat(name,col=(.5,.5,.5),rough=.5,metal=0,sss=0,vcol=False,sheen=0,coat=0,bump=None,ior=None,spec=None,emit=0,alpha=1):
    if isinstance(col,str): col=lin(col)
    m=bpy.data.materials.new(name); m.use_nodes=True; n=m.node_tree; b=n.nodes.get('Principled BSDF')
    if b is None: 
        n.nodes.clear(); b=n.nodes.new('ShaderNodeBsdfPrincipled'); o=n.nodes.new('ShaderNodeOutputMaterial'); n.links.new(b.outputs[0],o.inputs[0])
    I=b.inputs; I['Base Color'].default_value=(*col,1); I['Roughness'].default_value=rough; I['Metallic'].default_value=metal
    if sss: I['Subsurface Weight'].default_value=sss; I['Subsurface Radius'].default_value=(1,.3,.16); I['Subsurface Scale'].default_value=.09
    if sheen: I['Sheen Weight'].default_value=sheen; I['Sheen Roughness'].default_value=.4
    if coat: I['Coat Weight'].default_value=coat; I['Coat Roughness'].default_value=.08
    if spec is not None: I['Specular IOR Level'].default_value=spec
    if emit: I['Emission Color'].default_value=(*col,1); I['Emission Strength'].default_value=emit
    if alpha<1: I['Alpha'].default_value=alpha
    if vcol: a=n.nodes.new('ShaderNodeAttribute'); a.attribute_name='Col'; n.links.new(a.outputs['Color'],I['Base Color'])
    if bump:
        kind,scale,st=bump; t=n.nodes.new('ShaderNodeTexNoise' if kind!='wave' else 'ShaderNodeTexWave'); t.inputs['Scale'].default_value=scale
        if kind=='noise': t.inputs['Detail'].default_value=6
        c=n.nodes.new('ShaderNodeTexCoord'); n.links.new(c.outputs['Object'],t.inputs['Vector']); bp=n.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value=st; bp.inputs['Distance'].default_value=.02
        n.links.new(t.outputs[0] if kind=='wave' else t.outputs[0],bp.inputs['Height']); n.links.new(bp.outputs[0],I['Normal'])
    return m
HEAD=None
def mesh(name,v,f,m,col=None,parent=True):
    me=bpy.data.meshes.new(name); me.from_pydata(v.tolist(),[],f.tolist()); me.materials.append(m)
    me.polygons.foreach_set('use_smooth',np.ones(len(f),bool))
    if col is not None:
        a=me.color_attributes.new('Col','FLOAT_COLOR','POINT'); a.data.foreach_set('color',np.c_[col,np.ones(len(col))].astype(np.float32).ravel())
    o=bpy.data.objects.new(name,me); bpy.context.collection.objects.link(o)
    if parent: o.parent=HEAD
    return o
def surf(g,d):
    v,f,_,_=marching_cubes(d,0,spacing=(g.st,)*3); return (v+g.lo).astype(np.float32),f[:,::-1]
def add(name,g,d,m,colf=None,parent=True):
    v,f=surf(g,d); return mesh(name,v,f,m,colf(v) if colf else None,parent)
def ball(c,r,m,scale=(1,1,1),name='ball',seg=48):
    u=np.linspace(0,np.pi,seg//2+1); w=np.linspace(0,2*np.pi,seg,endpoint=False); U,W=np.meshgrid(u,w,indexing='ij')
    v=np.stack([np.sin(U)*np.cos(W)*scale[0],np.sin(U)*np.sin(W)*scale[1],np.cos(U)*scale[2]],-1).reshape(-1,3)*r+V(*c)
    n=seg; f=[[i*n+j,i*n+(j+1)%n,(i+1)*n+(j+1)%n,(i+1)*n+j] for i in range(seg//2) for j in range(n)]
    return mesh(name,v,np.array(f)[:,::-1],m)
def hairmat(col,rough=.32,rand=.25):
    c=lin(col) if isinstance(col,str) else col
    m=bpy.data.materials.new('hair'); m.use_nodes=True; n=m.node_tree; n.nodes.clear(); h=n.nodes.new('ShaderNodeBsdfHairPrincipled'); o=n.nodes.new('ShaderNodeOutputMaterial'); n.links.new(h.outputs[0],o.inputs[0])
    try: h.model='CHIANG'
    except Exception: pass
    h.parametrization='COLOR'; h.inputs['Color'].default_value=(*c,1); h.inputs['Roughness'].default_value=rough; h.inputs['Radial Roughness'].default_value=.45; h.inputs['Random Roughness'].default_value=.2
    a=n.nodes.new('ShaderNodeHairInfo'); mx=n.nodes.new('ShaderNodeMix'); mx.data_type='RGBA'; mx.inputs[6].default_value=(*np.clip(c*(1-rand),0,1),1); mx.inputs[7].default_value=(*np.clip(c*(1+rand),0,1),1); n.links.new(a.outputs['Random'],mx.inputs[0]); n.links.new(mx.outputs[2],h.inputs['Color'])
    return m
def strands(name,P,rad,m):  # P: (n,k,3)
    n,k,_=P.shape; h=bpy.data.hair_curves.new(name); h.add_curves([k]*n); h.attributes['position'].data.foreach_set('vector',P.astype(np.float32).ravel())
    r=h.attributes.get('radius') or h.attributes.new('radius','FLOAT','POINT'); t=np.linspace(0,1,k); r.data.foreach_set('value',np.tile(rad*(1-.75*t**2),n).astype(np.float32))
    h.materials.append(m); o=bpy.data.objects.new(name,h); bpy.context.collection.objects.link(o); o.parent=HEAD; return o
def roots(v,f,dens,n,rs):
    a=v[f]; ar=np.linalg.norm(np.cross(a[:,1]-a[:,0],a[:,2]-a[:,0]),axis=1); w=ar*dens(a.mean(1)); i=rs.choice(len(f),n,p=w/w.sum()); u=rs.rand(n,2); s=u.sum(1)>1; u[s]=1-u[s]
    return a[i,0]+u[:,:1]*(a[i,1]-a[i,0])+u[:,1:]*(a[i,2]-a[i,0])
def grow(g,d,P0,dirf,lenf,k=10,lift=.5,off=.04,clump=.5,nguide=350,jit=.12,rs=None,grav=0,curl=0):
    n=len(P0); N=grad(g,d,P0); N/=np.linalg.norm(N,axis=1)[:,None]+1e-6; L=lenf(P0)*(1+rs.normal(0,.12,n)); P=[P0-N*.01]; p=P0.copy(); r=rs.normal(0,jit,(n,3)); ph=rs.rand(n)*6.3; layer=rs.rand(n)**1.5
    for i in range(1,k):
        t=i/(k-1); D=dirf(p,t)+r; D=D/(np.linalg.norm(D,axis=1)[:,None]+1e-6); l=lift*(1-t)**1.5; q=N*l+D*(1-l); q[:,2]-=grav*t
        q/=np.linalg.norm(q,axis=1)[:,None]+1e-6; p=p+q*(L/(k-1))[:,None]
        if curl: p=p+curl*np.stack([np.cos(ph+t*14),np.sin(ph+t*14),np.sin(ph+t*11)],-1)*t
        s=interp(g,d,p); want=off*(.25+layer)*min(1,t*2.5); G=grad(g,d,p); G/=np.linalg.norm(G,axis=1)[:,None]+1e-6; p=p+G*np.maximum(want-s,0)[:,None]; P.append(p.copy())
    P=np.stack(P,1)
    if clump:
        gi=rs.choice(n,min(nguide,n),replace=False); _,j=cKDTree(P0[gi]).query(P0); w=(np.linspace(0,1,k)**1.6*clump)[None,:,None]; tgt=P[gi][j]-P[gi][j][:,:1]+P[:,:1]*.35+P[gi][j][:,:1]*.65; P=P*(1-w)+tgt*w
    return P
# ---------- a character ----------
EXPR={'calm':dict(curve=-.012,open=0,brow=-.012,lid=0,wide=0),'smile':dict(curve=.055,open=.028,brow=.004,lid=-.006,wide=.035),'sour':dict(curve=-.04,open=0,brow=-.04,lid=-.018,wide=-.01),'defeated':dict(curve=-.055,open=0,brow=.012,lid=-.04,wide=-.02)}
def build(c,face):
    global HEAD
    E=EXPR[face]; rs=np.random.RandomState(c.get('seed',1)); G=c.get
    bpy.ops.wm.read_factory_settings(use_empty=True)
    HEAD=bpy.data.objects.new('head',None); bpy.context.collection.objects.link(HEAD)
    g=Grid((-1.15,-1.3,-1.75),(1.15,1.2,1.25)); p=g.p; s=sym(p)
    fat=G('fat',0); jw=G('jaw',.6); chin=G('chin',.2)
    lg=G('long',0); d=ell(p,(0,.12,.27),(.72,.86,.72))
    d=smin(d,ell(p,(0,-.10,-.36),(jw*.92+fat*.12,.63,.66+lg)),.2)
    d=smin(d,ell(s,(jw*.74+fat*.06,.0,-.60-lg*.5),(.17+fat*.1,.3,.2)),.13)        # jaw corners
    d=smin(d,cap(s,(jw*.74,-.02,-.66-lg*.5),(.12,-.5,-.95-lg),.13+fat*.05,.13),.12)     # jaw line
    d=smin(d,smin(sph(s,(.06,-.575,-.93-lg),chin*.62),ell(p,(0,-.56,-.93-lg),(chin,.15,.13)),.05),.09)
    d=smin(d,ell(s,(.43,-.47,-.10),(.17+fat*.05,.17,.115+fat*.1)),.13)           # cheekbones
    d=smax(d,-ell(s,(.60-fat*.02,-.66,-.44),(.15,.24,.21)),.2) if fat<.3 else smin(d,ell(s,(.36,-.42,-.42),(.24,.22,.26)),.16)
    d=smin(d,cap(s,(.07,-.74,.205),(.43,-.60,.235),.082+G('ridge',0),.06),.10)
    d=smax(d,-ell(s,(.27,-.89,.07),(.175,.2,.105)),.10)
    nz=G('nose',1)
    hump=G('hump',.02); nose=poly(p,[(0,-.69,.16),(0,-.80-hump,.03),(0,-.90-.04*nz,-.19)],[.05,.056,.068*nz]); nose=smin(nose,sph(p,(0,-.90-.045*nz,-.225),.085*nz),.05); nose=smin(nose,ell(s,(.095*nz,-.81,-.25),(.052*nz,.085,.056)),.04)
    d=smin(d,nose,.055); d=smax(d,-ell(s,(.05*nz,-.87,-.305),(.03,.05,.028)),.03)
    d=smin(d,smax(ell(rotx(s,(.765,.13,.0),-.2),(0,0,0),(.07,.15,.215)),-ell(rotx(s,(.835,.09,.01),-.2),(0,0,0),(.045,.09,.14)),.05),.06)
    # eyelids round the eyeball
    ex,ey,ez,er=.265,-.575,.07,.128
    e0=sph(s,(ex,ey,ez),er+.03); lo=G('lid',.0)+E['lid']
    arc=np.clip(1-((s[...,0]-ex)/.132)**2,0,1); tl=(s[...,0]-ex)*G('slant',.10); up=ez-.012+tl+(.044+lo)*arc**.6; dn=ez-.012+tl-(.034-E['curve']*.2)*arc**.8
    lid=smax(e0,-smax(p[...,2]-up,dn-p[...,2],.01)*1.0,.012); lid=np.maximum(lid,-(sph(s,(ex,ey,ez),er+.002)))
    d=smax(d,-(sph(s,(ex,ey,ez),er+.004)),.01) ; d=smin(d,np.maximum(lid,p[...,1]+.45),.03); d=np.maximum(d,-np.maximum(sph(s,(ex,ey,ez),er+.05),np.maximum(p[...,2]-up,dn-p[...,2])))
    # mouth
    mz=-.515-G('long',0)*.4; mw=.205+E['wide']+G('mouth',0); sk=G('smirk',0) if face in('calm','smile') else 0
    mx=np.clip(p[...,0],-mw,mw); line=mz+E['curve']*((mx/mw)**2)*1.0-E['curve']*.35+sk*(mx/mw)*.5
    front=lambda x: -.735-.0*x+ .5*x*x
    my=front(mx)-fat*.02
    def tube(dz,dy,r,ry=1): return np.sqrt((p[...,0]-mx)**2+((p[...,1]-my-dy)/ry)**2+(p[...,2]-line-dz)**2)-r*np.sqrt(np.clip(1.08-(mx/mw)**2,0.02,1))
    d=smin(d,ell(p,(0,-.50,mz),(.27,.2,.18)),.12)
    op=E['open']+(G('grin',0) if face=='calm' else 0)
    lipU=tube(.017+op*.25,.040,.024); lipL=tube(-.027-op*.75,.034,.034)
    d=smin(d,smin(lipU,lipL,.015),.05)
    if op>0:
        hole=np.sqrt(((p[...,0]-mx)*1.0)**2+((p[...,2]-line+op*.28)/(1))**2)-(op*.62)*np.sqrt(np.clip(1.02-(mx/mw)**2,0,1)); d=smax(d,-np.maximum(hole,p[...,1]+.42),.02)
    else: d=smax(d,-tube(-.003,-.02,.011,3.5),.022)
    if True:
        w=G('wrinkle',.5); d=d+.012*np.exp(-(cap(s,(.045,-.80,.20),(.06,-.74,.32),0)/.016)**2)
        for z0 in(.46,.56): d=d+max(w-.3,.12)*.014*np.exp(-((p[...,2]-z0-.03*np.cos(p[...,0]*5))/.014)**2)*(p[...,1]<-.3)*(np.abs(p[...,0])<.4)
        d=d+w*.022*np.exp(-(cap(s,(.17,-.78,-.26),(.32,-.62,-.56),0)/.022)**2)+w*.012*np.exp(-(cap(s,(.17,-.72,-.05),(.36,-.64,-.07),0)/.014)**2)
    neck=cap(p,(0,.12,-.6),(0,.2,-1.75),.50+fat*.08+G('neck',0)); head=d.copy(); d=smin(d,neck,.10); d=smin(d,cap(s,(.52,.25,-.5),(.1,-.24,-1.55),.075),.12)
    skin=lin(c['skin']); lip=lin(G('lip','#a8564b')); st=G('stubble',0); hc=lin(G('hair','#222222'))
    def skincol(v):
        q=sym(v); C=np.tile(skin,(len(v),1)); 
        def mixin(C,col,w): return C*(1-w[:,None])+col*w[:,None]
        C=mixin(C,skin*V(1.12,.62,.55),np.clip(1-np.linalg.norm((q-V(.4,-.6,-.2))/V(.28,.4,.22),axis=1),0,1)*.22)
        C=mixin(C,skin*V(1.1,.6,.52),np.clip(1-np.linalg.norm((v-V(0,-.95,-.22))/V(.17,.2,.15),axis=1),0,1)*.28)
        C=mixin(C,skin*V(1.1,.62,.55),np.clip((q[:,0]-.78)/.06,0,1)*.5)
        lx=np.clip(v[:,0],-mw,mw); lz=mz+E['curve']*(lx/mw)**2-E['curve']*.35+sk*(lx/mw)*.5; hh=np.sqrt(np.clip(1.02-(lx/mw)**2,0.0,1)); top=lz+(.026+op*.25)+.026*hh; bot=lz-(.036+op*.75)-.036*hh
        inside=np.clip((top-v[:,2])/.012,0,1)*np.clip((v[:,2]-bot)/.012,0,1)*np.clip((mw+.0-np.abs(v[:,0]))/.02,0,1)*(v[:,1]<-.55); C=mixin(C,skin*V(.62,.40,.38),inside*.6)
        if op>0: C=mixin(C,V(.07,.012,.012),((v[:,1]>-.69+.5*lx*lx)&(v[:,1]<-.35)&(np.abs(v[:,2]-lz+op*.28)<op*.75)&(np.abs(v[:,0])<mw)).astype(float))
        C=mixin(C,skin*V(.75,.5,.48),np.clip(1-np.linalg.norm((q-V(ex,-.72,ez-.02))/V(.22,.2,.15),axis=1),0,1)*G('tired',.75)) 
        if st: C=mixin(C,skin*.45+hc*.35,beardmask(v,1)*st)
        if G('scalp'): q2=q; ln_=np.where(v[:,1]<-.25,.54-1.1*np.clip(q[:,0]-.4,0,1),np.where(v[:,1]<.12,.54-1.1*np.clip(q[:,0]-.4,0,1)-.75*(np.clip(v[:,1]+.25,0,1)/.37),-.45)); C=mixin(C,skin*.3+hc*.6,np.clip((v[:,2]-ln_)/.07,0,1)*G('scalp')*(np.linalg.norm((q-V(.84,.1,0))/V(.17,.2,.24),axis=1)>1))
        return C
    def beardmask(v,soft=0):
        q=sym(v); m=np.clip((-.26-.32*np.clip(.62-q[:,0],0,.62)/.62*1.05-v[:,2]+.04)/.08,0,1)*np.clip((v[:,2]+1.14)/.12,0,1)*np.clip((.16-v[:,1])/.1,0,1)
        side=np.clip((q[:,0]-.52)/.07,0,1)*np.clip((.1-v[:,2])/.1,0,1)*np.clip((v[:,2]+.6)/.1,0,1)*np.clip((.02-v[:,1])/.06,0,1)*np.clip((v[:,1]+.36)/.08,0,1)
        mus=np.clip(1-np.abs(v[:,2]-(mz+.135-.22*q[:,0]**1.5+op*.2))/.075,0,1)**.5*np.clip((mw+.08-q[:,0])/.06,0,1)*(v[:,1]<-.4)
        lipz=np.clip(1-np.linalg.norm((v[:,[0,2]]-V(0,mz-.01-op*.25))/V(mw+.03,.115+op*.7),axis=1),0,1); m=np.maximum(np.maximum(m,side),mus); return np.where(lipz>.02,0,m)
    skinm=mat('skin',vcol=True,rough=.56,sss=.26,spec=.38,bump=('noise',55,.22)); hv,hf=surf(g,d); mesh('headm',hv,hf,skinm,skincol(hv))
    # eyes
    white=mat('white','#ece6e0',.12,coat=1,sss=.0); iris=mat('iris',G('eye','#4a2f1c'),.6,spec=.1); pup=mat('pup','#020202',.7,spec=.02); spark=mat('spark','#ffffff',.5,emit=2.2)
    lx,lz=G('look',(0,0)) if face!='defeated' else (0,-.25)
    for sg in(-1,1):
        o=V(sg*ex,ey,ez); ball(o,er,white); D=V(lx*.5-sg*.05,-1,lz*.5); D/=np.linalg.norm(D)
        for R,mm,h in((.066,mat('ring','#120c08',.6,spec=.05),.0015),(.06,iris,.003),(.028,pup,.0045)):  # spherical caps
            n=40; a=np.linspace(0,2*np.pi,n,endpoint=False); up_=V(0,0,1); X=np.cross(D,up_); X/=np.linalg.norm(X); Y=np.cross(X,D); vs=[D*(er+h)]
            for k in range(1,7):
                ang=(R/er)*k/6
                vs+= [ (D*math.cos(ang)+(X*math.cos(t)+Y*math.sin(t))*math.sin(ang))*(er+h) for t in a]
            f=[[0,1+(j+1)%n,1+j] for j in range(n)]+[t for k in range(5) for j in range(n) for t in([1+k*n+j,1+k*n+(j+1)%n,1+(k+1)*n+j],[1+k*n+(j+1)%n,1+(k+1)*n+(j+1)%n,1+(k+1)*n+j])]
            mesh('iris',np.array(vs)+o,np.array(f),mm)
        K=D+V(-.16,0,.14); K/=np.linalg.norm(K); ball(o+K*(er+.004),.012,spark,seg=12)
    if op>0:
        gt=Grid((-.4,-.85,-.75),(.4,-.35,-.25),.012); q=gt.p; 
        x=np.clip(q[...,0],-mw,mw); ln=mz+E['curve']*(x/mw)**2-E['curve']*.35+sk*(x/mw)*.5
        th=np.maximum(np.maximum(np.abs(q[...,1]-(-.675+.55*q[...,0]**2))-.03,np.abs(q[...,2]-ln-.012)-(.05+op*.25)),np.abs(q[...,0])-mw*.93)+.004*np.exp(-((np.abs((q[...,0]*13+.5)%1-.5))/.09)**2)
        add('teeth',gt,th-.006,mat('teeth','#f2ece0',.18,coat=.6,sss=.2))
    hm=hairmat(G('hair','#222222'),G('hrough',.3)); bm=hairmat(G('beardcol',G('hair','#222222')),.38)
    # brows and lashes: real hairs
    nb=900; u=rs.rand(nb); sg=np.where(rs.rand(nb)<.5,-1,1); bz=.222+E['brow']+G('browz',0); inner=(-.055 if face=='sour' else .05 if face=='defeated' else G('browin',-.02))
    x=.085+.34*u; z=bz+.035*np.sin(u*2.4)-.05*u**3+inner*(1-u)+rs.normal(0,.016*G('brow',1),nb)*(1.15-u*.6); P0=np.c_[sg*x,np.full(nb,-.95),z]
    for _ in range(14): P0[:,1]+=np.clip(interp(g,head,P0),-.2,.2)
    P=grow(g,head,P0,lambda q,t:np.c_[np.sign(q[:,0])*1.0,np.zeros(len(q)),.25-.5*(np.abs(q[:,0])>.33)],lambda q:np.full(len(q),.085),k=6,lift=.35,off=.02,clump=.2,nguide=60,jit=.15,rs=rs); strands('brow',P,.0065*G('brow',1)**.3,hairmat(G('browcol',G('beardcol',G('hair','#222222'))),.4))
    n=0; a=rs.rand(n)*2.3+.42; sg=np.where(rs.rand(n)<.5,-1,1); L0=np.c_[sg*(ex+np.cos(a)*(er)*.93),np.full(n,ey-er*.93+.09*np.cos(a)**2),np.full(n,ez+.055+lo)]; 
    xs=np.linspace(-.115,.115,26); ar=np.clip(1-(xs/.132)**2,0,1); zs=ez-.012+xs*G('slant',.10)+(.044+lo)*ar**.6
    ys=ey-np.sqrt(np.clip((er+.024)**2-xs**2-(zs-ez)**2,0,1)); L=np.stack([np.stack([sg*(ex+xs),ys,zs],-1) for sg in(-1,1)]); strands('lash',L,.006,hairmat('#0c0a09',.5))
    # hair, beard
    hd=G('hairdo')
    if hd:
        def sc(v,line=.52,back=-.45):
            q=sym(v); lim=np.where(v[:,1]<-.25,line+G('peak',0)*np.cos(np.clip(q[:,0]*5,0,3.1))-1.1*np.clip(q[:,0]-.4,0,1),np.where(v[:,1]<.12,line-1.1*np.clip(q[:,0]-.4,0,1)-.75*(np.clip(v[:,1]+.25,0,1)/.37),back)); return (np.clip((v[:,2]-lim)/.03,0,1)*(np.linalg.norm((q-V(.84,.1,0))/V(.17,.2,.24),axis=1)>1))+1e-9
        hd(dict(g=g,d=head,v=hv,f=hf,rs=rs,hm=hm,sc=sc,roots=roots,grow=grow,strands=strands))
    if G('beard'):
        L,n,cur=G('beard'); P0=roots(hv,hf,lambda v:beardmask(v)*(v[:,2]>-1.22)+1e-9,n,rs)
        dd=lambda q,t:np.c_[q[:,0]*.35,-.35+0*q[:,0],-1+0*q[:,0]]
        def ln(q): return L*(.35+.65*np.clip((-.35-q[:,2])/.4,0,1))*(np.where(q[:,2]>mz+.05,.7,1))
        strands('beard',grow(g,head,P0,dd,ln,k=8,lift=.55,off=min(.06,L*.6)+L*.25,clump=.45 if L>.04 else .1,nguide=500,jit=.2,rs=rs,curl=cur),.0048,bm)
    if G('mustache'):
        n=G('mustache'); u=rs.rand(n)*2-1; P0=np.c_[u*(mw+.03),np.full(n,-1.05),mz+.145+op*.25-.07*np.abs(u)**1.6+rs.normal(0,.022,n)]
        for _ in range(14): P0[:,1]+=np.clip(interp(g,head,P0),-.2,.2)
        strands('mus',grow(g,head,P0,lambda q,t:np.c_[np.sign(q[:,0])*np.clip(np.abs(q[:,0])*5,.1,1.1),-.15+0*q[:,0],-.8+.5*t+0*q[:,0]],lambda q:np.full(len(q),.17),k=8,lift=.45,off=.06,clump=.45,nguide=120,jit=.12,rs=rs),.0055,bm)
    for x in G('extra',[]): x(dict(g=g,d=head,rs=rs,c=c,face=face))
    before=set(bpy.data.objects); c['outfit'](c)
    if G('badge',1):
        g2=Grid((.2,-1.1,-2.4),(.95,.1,-1.75),.012); q=g2.p; o_=G('boff',.13); sh=np.abs(torso(q,1.04,o_))-.018; X=np.abs(q[...,0]-.56); Z=q[...,2]+2.0; sp=np.minimum(np.hypot(X-.045,Z+.022)-.052,np.maximum(X*.8+Z*.52-.066,-Z-.015)); sp=np.minimum(sp,np.maximum(X-.014-np.clip(-Z-.06,0,1)*.5,np.abs(Z+.08)-.036)); add('badge',g2,np.maximum(sh,sp),mat('badge','#f0bd55',.18,metal=1),parent=False)
    for o in set(bpy.data.objects)-before: o.location.z+=.27
    HEAD.scale=(.9,.9,.93); HEAD.rotation_euler=(G('tilt',0)+(.10 if face=='defeated' else 0),G('roll',0)+(.05 if face=='smile' else 0),G('yaw',0))
# ---------- gear ----------
def shades(shape='aviator',lens='#0a0c10',frame='#c9a24a',metal=1,lensalpha=1,y=-.84,z=.045,drop=0,lcoat=1,mirror=None):
    def f(k):
        gr=Grid((-.75,-1.15,-.3),(.75,-.6,.4),.0125); p=sym(gr.p); cx=.27; X=p[...,0]-cx; Z=p[...,2]-z; bend=y+.38*p[...,0]**2; Y=p[...,1]-bend
        if shape=='aviator': r=np.sqrt((X/(1+.12*np.clip(-Z/.2,-1,1)*-1)-.02*(Z<0))**2+((Z-.0)/(1+.0))**2); a2=np.where(Z>0,(np.abs(X)/.25)**2.6+(np.abs(Z)/.15)**2.6,(np.abs(X+.03*Z*4*0)/.25)**2.2+(np.abs(Z)/.21)**2.2); sd=(a2**(1/2.4)-1)*.19
        elif shape=='round': sd=np.hypot(X,Z)-.205
        elif shape=='sport': a2=(np.abs(X-.02)/.29)**3+(np.abs(Z+.02*X)/.125)**3; sd=(a2**(1/3)-1)*.13
        else: a2=(np.abs(X)/.25)**4+(np.abs(Z)/.165)**4; sd=(a2**.25-1)*.17
        ln=np.maximum(sd,np.abs(Y)-.008); w=.014 if metal else .026
        fr=np.hypot(sd,Y)-w; br=cap(p,(0,y-.0,z+.055),(.1,y+.0,z+.05),w*.95); fr=np.minimum(fr,br)
        if shape=='aviator': fr=np.minimum(fr,cap(p,(0,y,z+.125),(.16,y+.01,z+.135),w*.8))
        add('frame',gr,fr,mat('frame',frame,.18 if metal else .3,metal=metal,coat=.5)); L=mat('lens',mirror or lens,.13 if not mirror else .08,metal=0 if not mirror else 1,coat=0,alpha=lensalpha,spec=.9); add('lens',gr,ln,L)
        ga=Grid((-1,-.85,-.2),(1,.3,.3),.0175); q=sym(ga.p); add('arms',ga,poly(q,[(.53,y+.12,z+.06),(.78,-.35,z+.07),(.845,.08,z+.08),(.84,.2,z-.02)],[w,.018,.018,.018]),mat('arm',frame,.2 if metal else .3,metal=metal))
    return f
def cap_(col,logo='#e9c15a',back=False,col2=None):
    def f(k):
        g=Grid((-1.05,-1.65,.0),(1.05,1.15,1.35),.02); p=g.p; q=p.copy(); 
        if back: q[...,1]=-q[...,1]+.18
        dome=ell(q,(0,.12,.36),(.87,.97,.83)); dome=np.maximum(dome,-(ell(q,(0,.12,.32),(.82,.92,.8)))); dome=np.maximum(dome,.4+(0 if not back else .0)-q[...,2]+.05*q[...,1])
        a=np.arctan2(q[...,0],-(q[...,1]-.12)); seam=np.exp(-(np.abs(((a/(math.pi/3))%1)-.5+0)/.018)**2); dome=dome-0.006*seam
        br=np.maximum(np.abs(q[...,2]-(.44-.42*q[...,0]**2+.10*(q[...,1]+.8)))-.022,np.maximum(ell(q,(0,-.72,.44),(.74,.72,9)),-ell(q,(0,.12,.44),(.8,.88,9)))); br=np.maximum(br,q[...,1]+.35)
        m=mat('cap',col,.8,sheen=.5,bump=('noise',160,.25)); add('dome',g,dome,m); add('brim',g,smax(br,br-.01,.01)-.008,mat('brim',col2 or col,.75,sheen=.4,bump=('noise',160,.25))); ball((0,.12,1.19),.05,m,scale=(1,1,.5)) 
        if logo and not back:
            g2=Grid((-.3,-1.1,.5),(.3,-.55,.98),.0125); r=g2.p; sh=np.abs(ell(r,(0,.12,.36),(.885,.985,.845)))-.014; X=np.abs(r[...,0]); Z=(r[...,2]-.74)*1.0; sp=np.minimum(np.hypot(X-.052,Z+.028)-.062,np.maximum(X*.78+Z*.55-.075,-Z-.02)); sp=np.minimum(sp,np.maximum(X-.018-np.clip(-Z-.08,0,1)*.45,np.abs(Z+.095)-.045)); add('logo',g2,np.maximum(sh,sp),mat('logo',logo,.35,metal=.8))
    return f
def phones(col='#15171b',acc='#d9ad55',neck=False):
    def f(k):
        g=Grid((-1.25,-.6,-.6),(1.25,.8,1.4),.02); p=g.p; s=sym(p); band=np.maximum(np.abs(np.hypot(p[...,0]/.98,(p[...,2]-.1)/1.13)-1)-.035,np.abs(p[...,1]-.1)-.085); band=np.maximum(band,.1-p[...,2]); add('band',g,smax(band,band-.02,.02),mat('band',col,.45,coat=.3))
        q=rotx(s,(.95,.08,.0),0); cup=smax(np.hypot(q[...,1],q[...,2])-.27,np.abs(q[...,0])-.1,.06); add('cups',g,cup,mat('cup',col,.35,coat=.6)); pad=np.hypot(np.hypot(q[...,1],q[...,2])-.21,q[...,0]+.1)-.065; add('pads',g,pad,mat('pad','#0b0b0c',.6)); ring=np.hypot(np.hypot(q[...,1],q[...,2])-.2,q[...,0]-.1)-.014; add('ring',g,ring,mat('ring',acc,.2,metal=1))
    return f
def buckethat(col):
    def f(k):
        g=Grid((-1.35,-1.4,-.15),(1.35,1.5,1.35),.02); p=g.p; r=np.hypot(p[...,0]/.95,(p[...,1]-.1)/1.05); z=p[...,2]; a=np.arctan2(p[...,0],p[...,1]); rad=.84-.13*np.clip((z-.45)/.6,0,1)**1.5
        side=np.maximum(np.abs(r-rad)-.03,np.maximum(.36-z,z-1.0)); top=np.maximum(r-rad+.0,np.abs(z-1.03+.05*r)-.04); dr=r-.83; br=np.maximum(np.abs(z-(.40-.55*dr-.35*dr*np.cos(2*a)*-1-.05*np.sin(3*a+1)*dr*3+.0*dr))-.02,np.maximum(r-1.17,.8-r))
        d=smin(smin(side,top,.16),br,.05)+.012*noise(p,9,3); A,B,C_,D_=[lin(x) for x in(col,'#3f4a26','#8d8558','#4a3a24')]
        def camo(v): 
            n1,n2,n3=noise(v,5.5,11),noise(v,6.5,23),noise(v,8,37); c=np.tile(A,(len(v),1)); c[n1>.16]=B; c[n2>.24]=C_; c[n3>.3]=D_; return c
        add('hat',g,d,mat('hat',col,.9,vcol=True,sheen=.35,bump=('noise',140,.35)),camo); bd=np.maximum(np.abs(r-(rad+.04))-.014,np.abs(z-.50)-.045); add('hb',g,bd,mat('hb','#23260f',.9)); 
    return f
def chain(col='#e3b04b',r=.028,z=-1.42,drop=.35,pend=None):
    def f(k): pass
    return f
# ---------- clothes ----------
def torso(p,w=1.0,o=0):
    s=sym(p); d=cap(s,(.0,.22,-1.98),(1.22*w,.24,-2.14),.42,.42); d=smin(d,ell(p,(0,.1,-2.6),(1.12*w,.62,.75)),.3); d=smin(d,cap(s,(.2,.24,-1.45),(.95*w,.26,-1.92),.27,.22),.25); return d-o
BG=lambda st=.024: Grid((-2.0,-1.05,-2.85),(2.0,1.15,-.85),st)
def folds(p,a=.018): return a*noise(p*V(1.4,1,.8),7,5)+a*.5*noise(p,15,8)
def links(pts,r,m):
    for i in range(0,len(pts)): 
        ball(pts[i],r,m,seg=16).parent=None
def neckchain(col='#e6b54e',r=.034,drop=.55,off=.05,front=-.62):
    m=mat('gold',col,.16,metal=1); g=BG(.03); d=torso(g.p); out=[]
    for t in np.linspace(-1,1,46):
        a=t*1.35; x=.52*math.sin(a); z=-1.40-drop*(math.cos(a)**1.5 if math.cos(a)>0 else 0); P=np.array([[x,-1.0,z]],np.float32)
        for _ in range(20): P[:,1]+=np.clip(np.minimum(interp(g,d,P),cap(P,(0,.12,-.6),(0,.2,-1.75),.46)),-.2,.2)
        out.append(P[0]-V(0,off*.6,0))
    links(out,r,m); return out
def hoodie(col,strings='#e8e2d4',inner=None):
    def f(c):
        g=BG(); p=g.p; d=torso(p,1.02,.05)+folds(p,.02); d=np.maximum(d,-cap(p,(0,.05,-.9),(0,.16,-1.72),.5)); q=rotx(p,(0,.2,-1.38),.42); hood=np.hypot(np.hypot(q[...,0]/1.0,q[...,1]/.92)-.62,q[...,2]*.62)-.155; hood=hood+.02*noise(p,8,2); hood=smax(hood,-cap(p,(0,-1.2,-1.5),(0,-.45,-1.75),.07),.08); d=smin(d,hood,.06)
        add('hoodie',g,d,mat('cloth',col,.85,sheen=.5,bump=('noise',120,.3)),parent=False); gs=Grid((-.5,-1.1,-2.7),(.5,-.2,-1.5),.014)
        for sg in(-1,1):
            pts=[(sg*.13,-.56,-1.72),(sg*.17,-.66,-1.9),(sg*.2,-.66,-2.2),(sg*.18,-.62,-2.5)]; add('s',gs,poly(gs.p,pts,[.022]*4),mat('str',strings,.8),parent=False)
    return f
def tee(col,neckline=.0,gold=False,rough=.8):
    def f(c):
        g=BG(); p=g.p; d=torso(p,1.0,.035)+folds(p,.014); hole=ell(p,(0,.0,-1.38),(.52,.62,.33+neckline)); d=smax(d,-hole,.02); rib=np.hypot(hole,torso(p,1,.045))-.035; add('tee',g,np.minimum(d,rib),mat('cloth',col,rough,sheen=.35,bump=('noise',150,.2)),parent=False)
        add('chest',g,np.maximum(torso(p,1,.0),p[...,2]+1.2-.0),mat('skinb',lin(c['skin']),.45,sss=.5),parent=False)
        if gold: neckchain(drop=.42 if gold is True else gold)
    return f
def suit(col,shirt='#f1ede4',lapel=None,tie=None,openc=True,v=.34,pin=None,pattern=None):
    def f(c):
        g=BG(.02); p=g.p; s=sym(p); T=torso(p,1.0); add('chest',g,torso(p,1,-.02),mat('skinb',lin(c['skin']),.45,sss=.5),parent=False)
        vo=.17 if openc else .0; sh=torso(p,1,.03)+folds(p,.006); cut=(s[...,0]-np.clip((p[...,2]+2.05)*.42,0,9)*1.0) if openc else None
        if openc: sh=np.maximum(sh,-np.maximum(np.maximum(cut,-2.05-p[...,2]),p[...,1]))
        sh=np.maximum(sh,-ell(p,(0,.05,-1.25),(.5,.6,.32))); sm=mat('shirt',shirt,.7,sheen=.3); add('shirt',g,sh,sm,parent=False)
        # collar: a band round the neck and two points
        q=rotx(p,(0,.16,-1.4),.32); R=np.hypot(q[...,0]/1.0,q[...,1]/1.02); band=np.maximum(np.abs(R-.515-.18*np.clip(-q[...,2],0,.3))-.022,np.abs(q[...,2]+.03)-.15); gap=.14 if openc else .03; band=np.maximum(band,-np.maximum(s[...,0]-gap,q[...,1])); add('collar',g,band-.006,sm,parent=False)
        jk=torso(p,1.04,.085)+folds(p,.012); edge=s[...,0]-v*np.clip((p[...,2]+2.75)/1.15,0,1.2)-.03; jk=smax(jk,-np.maximum(edge,p[...,1]-.1),.015); jk=np.maximum(jk,-ell(p,(0,.05,-1.2),(.62,.62,.32))); jm=mat('suit',col,.72,sheen=.35,bump=('noise',170,.22)); add('jacket',g,jk,jm,parent=False)
        lw=.27+.0*p[...,2]; notch=np.maximum(np.abs(p[...,2]+1.98+ (s[...,0]-.5)*.6)-.018,.5-s[...,0]); lap=np.maximum(np.maximum(np.abs(torso(p,1.04,.115))-.018,-edge),edge-lw*np.clip((p[...,2]+2.95)/1.0,0,1)); lap=np.maximum(np.maximum(lap,p[...,1]-.12),-notch); add('lapel',g,lap-.006,mat('lap',lapel or col,.38 if lapel else .7,sheen=.2,coat=.15 if lapel else 0),parent=False)
        if tie:
            t=ell(p,(0,-.0,-1.62),(.0,.0,.0)+()) if False else None
            sb=np.maximum(np.maximum(np.abs(torso(p,1,.07))-.03,s[...,0]-(.06+.05*np.clip(-1.75-p[...,2],0,1))),np.maximum(p[...,1],p[...,2]+1.68)); kn=ell(p,(0,-.46,-1.66),(.1,.09,.09)); add('tie',g,smin(sb,kn,.03)-.004,mat('tie',tie,.35,sheen=.5),parent=False)
        if pin: ball((.55,-.62,-2.12),.05,mat('pin',pin,.15,metal=1)).parent=None
    return f
def bomber(col,inner='#111214',ribs='#1a1a1d',zipc='#c9a24a',leather=True):
    def f(c):
        g=BG(.02); p=g.p; s=sym(p); add('chest',g,torso(p,1,-.02),mat('skinb',lin(c['skin']),.45,sss=.5),parent=False); t=np.maximum(torso(p,1,.03)+folds(p,.01),-ell(p,(0,.02,-1.33),(.5,.58,.3))); add('inner',g,np.minimum(t,np.maximum(np.hypot(ell(p,(0,.02,-1.33),(.5,.58,.3)),torso(p,1,.04))-.03,-9)),mat('inner',inner,.85,sheen=.3),parent=False)
        jk=torso(p,1.05,.1)+folds(p,.016); edge=s[...,0]-.16-.22*np.clip((p[...,2]+2.7)/1.1,0,1.2); jk=smax(jk,-np.maximum(edge,p[...,1]-.1),.02); jk=np.maximum(jk,-ell(p,(0,.05,-1.2),(.6,.62,.3))); add('jacket',g,jk,mat('leather',col,.5 if leather else .8,coat=.08 if leather else 0,bump=('noise',90,.12)),parent=False)
        q=rotx(p,(0,.16,-1.42),.3); R=np.hypot(q[...,0],q[...,1]/1.0); band=np.maximum(np.abs(R-.6)-.045,np.abs(q[...,2])-.14); band=np.maximum(band,-np.maximum(s[...,0]-.3,q[...,1])); add('coll',g,smax(band,band-.02,.03)+.006*np.sin(np.arctan2(q[...,0],q[...,1])*70),mat('rib',ribs,.85,sheen=.4),parent=False)
        z=np.maximum(np.hypot(edge,torso(p,1.05,.115))-.02,p[...,1]); add('zip',g,z,mat('zip',zipc,.25,metal=1),parent=False)
    return f
# ---------- hairdos ----------
def do_swept(n=26000,L=.75,line=.5,side=.4,off=.13,part=.35,rad=.0052,back=.4,lift=.75):
    def f(k):
        P0=k['roots'](k['v'],k['f'],lambda v:k['sc'](v,line),n,k['rs']); top=lambda q:np.clip((q[:,2]-.5)/.3,0,1)
        d=lambda q,t:np.c_[np.where(q[:,2]>.55,part,0)+0*q[:,0],back+.6*(1-top(q)),.55*top(q)*(1-t)*(q[:,1]<-.2)-1.0*(1-top(q))]; k['strands']('hair',k['grow'](k['g'],k['d'],P0,d,lambda q:L*(side+(1-side)*top(q)),k=12,lift=lift,off=off,clump=.55,nguide=260,jit=.09,rs=k['rs']),rad,k['hm'])
    return f
def do_short(n=22000,L=.10,line=.5,off=.03,under=9):
    def f(k): P0=k['roots'](k['v'],k['f'],lambda v:k['sc'](v,line)*(v[:,2]<under)+1e-9,n,k['rs']); k['strands']('hair',k['grow'](k['g'],k['d'],P0,lambda q,t:np.c_[q[:,0]*.3,-.5+0*q[:,0],-(.2 if under>5 else 1.2)+0*q[:,0]],lambda q:np.full(len(q),L),k=5,lift=.7,off=off,clump=.15,jit=.2,rs=k['rs']),.0055,k['hm'])
    return f
def do_wild(n=30000,L=.40):
    def f(k):
        P0=k['roots'](k['v'],k['f'],lambda v:k['sc'](v,.5,-.55),n,k['rs']); N=lambda q:q/np.linalg.norm(q,axis=1)[:,None]
        k['strands']('hair',k['grow'](k['g'],k['d'],P0,lambda q,t:N(q-V(0,.1,-.1))*1.0+V(.25,-.25,.35)-V(0,0,.9)*t,lambda q:L*np.clip((q[:,2]-.12)/.6,.1,1),k=12,lift=.9,off=.06,clump=.7,nguide=260,jit=.12,rs=k['rs'],curl=.012),.0056,k['hm'])
    return f
