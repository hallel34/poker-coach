import bpy,sys,os,math,time,json,numpy as np
import cast; from cast import *; import human as H
from mathutils import Matrix,Vector
B=os.path.dirname(os.path.abspath(__file__))+'/'; SYS=B+'base/sys/'
S=.85
def mine(v): return np.stack([v[:,0]*S,-v[:,2]*S+.49,(v[:,1]-8.149)*S+.07],-1)
PIV=np.array([0,.33,-.75])
def ss(x): x=np.clip(x,0,1); return x*x*(3-2*x)
FACE={
 'calm':{'lr:eyebrows-*-down':.55,'lr:eyebrows-*-extern-up':.25,'lr:eye-*-slit':.12,'mouth-compression':.12},
 'smile':{'mouth-corner-puller':.85,'mouth-compression':.35,'mouth-dimples-in':.5,'lr:eye-*-slit':.3,'lr:eyebrows-*-down':.3,'lr:eyebrows-*-extern-up':.4,'asym-mouth-2-l':.5},
 'sour':{'lr:eyebrows-*-down':.95,'lr:eyebrows-*-extern-up':.35,'lr:eye-*-slit':.4,'mouth-compression':.6,'mouth-depression':.45,'lr:nose-*-elevation':.35},
 'defeated':{'lr:eyebrows-*-inner-up':.75,'lr:eye-*-closure':.2,'mouth-depression':.6,'mouth-angles-down':.4},
}
def quads(g): return [[c[0]-1 for c in f] for f in H.BG_[g]],[[c[1]-1 for c in f] for f in H.BG_[g]]
def pymesh(name,v,f,uvi=None,uv=None,m=None):
    me=bpy.data.meshes.new(name); me.from_pydata(np.asarray(v).tolist(),[],f)
    if uvi: l=me.uv_layers.new(name='UV'); l.data.foreach_set('uv',uv[np.concatenate([np.array(x) for x in uvi])].astype(np.float32).ravel())
    if m: me.materials.append(m)
    me.polygons.foreach_set('use_smooth',np.ones(len(f),bool)); o=bpy.data.objects.new(name,me); bpy.context.collection.objects.link(o); return o
def crop(V,F,U,keep):
    k=[i for i,f in enumerate(F) if keep[f].all()]; F=[F[i] for i in k]; U=[U[i] for i in k]; u=np.unique(np.concatenate(F)); m=np.full(len(V),-1); m[u]=np.arange(len(u)); return u,[[int(m[i]) for i in f] for f in F],U
def subdiv(V,F,U,uv,lev):
    o=pymesh('t',V,F,U,uv); s=o.modifiers.new('s','SUBSURF'); s.levels=lev; s.render_levels=lev; dg=bpy.context.evaluated_depsgraph_get(); me=bpy.data.meshes.new_from_object(o.evaluated_get(dg))
    n=len(me.vertices); v=np.empty(n*3,np.float32); me.vertices.foreach_get('co',v); fn=np.empty(len(me.polygons)*4,np.int32); me.loops.foreach_get('vertex_index',fn); u=None
    if U: u=np.empty(len(fn)*2,np.float32); me.uv_layers[0].data.foreach_get('uv',u); u=u.reshape(-1,2)
    bpy.data.objects.remove(o); return v.reshape(-1,3),fn.reshape(-1,4),u
def setmesh(name,v,f,u,m):
    me=bpy.data.meshes.new(name); me.from_pydata(v.tolist(),[],f.tolist())
    if u is not None: l=me.uv_layers.new(name='UV'); l.data.foreach_set('uv',u.ravel())
    me.materials.append(m); me.polygons.foreach_set('use_smooth',np.ones(len(f),bool)); o=bpy.data.objects.new(name,me); bpy.context.collection.objects.link(o); return o
def vnormals(v,f):
    a=v[f]; n=np.cross(a[:,2]-a[:,0],a[:,3]-a[:,1]); N=np.zeros_like(v); 
    for i in range(4): np.add.at(N,f[:,i],n)
    return N/(np.linalg.norm(N,axis=1)[:,None]+1e-9)
def tex(n,path,cs='sRGB'):
    t=n.nodes.new('ShaderNodeTexImage'); t.image=bpy.data.images.load(path,check_existing=True); t.image.colorspace_settings.name=cs; return t
def node(n,t,**k):
    x=n.nodes.new(t)
    for a,b in k.items(): setattr(x,a,b)
    return x
def skinmat(path,tint=(1,1,1),gamma=1,sat=1,rough=.47,pore=.35,attr=True,sss=.18):
    m=bpy.data.materials.new('skin'); m.use_nodes=True; n=m.node_tree; b=n.nodes['Principled BSDF']; L=n.links.new; t=tex(n,path)
    g=node(n,'ShaderNodeGamma'); g.inputs[1].default_value=gamma; L(t.outputs[0],g.inputs[0]); h=node(n,'ShaderNodeHueSaturation'); h.inputs['Saturation'].default_value=sat; L(g.outputs[0],h.inputs['Color'])
    mu=node(n,'ShaderNodeMix',data_type='RGBA',blend_type='MULTIPLY'); mu.inputs[0].default_value=1; mu.inputs[7].default_value=(*tint,1); L(h.outputs[0],mu.inputs[6]); out=mu.outputs[2]
    # blotches: blood under the skin is never even
    co=node(n,'ShaderNodeTexCoord'); no=node(n,'ShaderNodeTexNoise'); no.inputs['Scale'].default_value=7; no.inputs['Detail'].default_value=5; L(co.outputs['Object'],no.inputs['Vector'])
    m2=node(n,'ShaderNodeMix',data_type='RGBA',blend_type='MULTIPLY'); r=node(n,'ShaderNodeValToRGB'); r.color_ramp.elements[0].position=.35; r.color_ramp.elements[0].color=(.86,.66,.60,1); r.color_ramp.elements[1].position=.62; r.color_ramp.elements[1].color=(1,1,1,1); L(no.outputs[0],r.inputs[0]); m2.inputs[0].default_value=.55; L(out,m2.inputs[6]); L(r.outputs[0],m2.inputs[7]); out=m2.outputs[2]
    if attr: # painted shade: rgb multiplier (stubble, scalp, lips, tired eyes)
        a=node(n,'ShaderNodeAttribute',attribute_name='Col'); m3=node(n,'ShaderNodeMix',data_type='RGBA',blend_type='MULTIPLY'); m3.inputs[0].default_value=1; L(out,m3.inputs[6]); L(a.outputs['Color'],m3.inputs[7]); out=m3.outputs[2]
    I=b.inputs; L(out,I['Base Color']); I['Subsurface Weight'].default_value=sss; I['Subsurface Radius'].default_value=(1,.28,.14); I['Subsurface Scale'].default_value=.06; I['Specular IOR Level'].default_value=.45
    rr=node(n,'ShaderNodeMapRange'); rr.inputs[3].default_value=rough-.10; rr.inputs[4].default_value=rough+.14; n2=node(n,'ShaderNodeTexNoise'); n2.inputs['Scale'].default_value=30; n2.inputs['Detail'].default_value=4; L(co.outputs['Object'],n2.inputs['Vector']); L(n2.outputs[0],rr.inputs[0]); L(rr.outputs[0],I['Roughness'])
    v=node(n,'ShaderNodeTexVoronoi'); v.inputs['Scale'].default_value=62; L(co.outputs['Object'],v.inputs['Vector']); vr=node(n,'ShaderNodeMapRange'); vr.inputs[1].default_value=0; vr.inputs[2].default_value=.45; L(v.outputs[0],vr.inputs[0])
    b1=node(n,'ShaderNodeBump'); b1.inputs['Strength'].default_value=pore; b1.inputs['Distance'].default_value=.006; L(vr.outputs[0],b1.inputs['Height'])
    n3=node(n,'ShaderNodeTexNoise'); n3.inputs['Scale'].default_value=26; n3.inputs['Detail'].default_value=7; L(co.outputs['Object'],n3.inputs['Vector']); b2=node(n,'ShaderNodeBump'); b2.inputs['Strength'].default_value=.35; b2.inputs['Distance'].default_value=.02; L(n3.outputs[0],b2.inputs['Height']); L(b1.outputs[0],b2.inputs['Normal'])
    b3=node(n,'ShaderNodeBump'); b3.inputs['Strength'].default_value=.5; b3.inputs['Distance'].default_value=.03; L(t.outputs[0],b3.inputs['Height']); L(b2.outputs[0],b3.inputs['Normal']); L(b3.outputs[0],I['Normal']); return m
# ---------- MakeHuman clothes files ----------
def fit(folder,name,V):
    p=f'{SYS}{folder}/{name}/{name}'; sc=[1,1,1]; rows=[]; on=False; dele=[]; dl=False
    for l in open(p+'.mhclo',errors='replace'):
        w=l.split()
        if not w or w[0]=='#': continue
        if w[0] in('x_scale','y_scale','z_scale'): i='xyz'.index(w[0][0]); sc[i]=abs(V[int(w[1])][i]-V[int(w[2])][i])/float(w[3]); continue
        if w[0]=='verts': on=True; continue
        if w[0]=='delete_verts': on=False; dl=True; continue
        if on:
            try: x=[float(a) for a in w]
            except ValueError: on=False; continue
            rows.append(x if len(x)>1 else [x[0],0,0,1,0,0,0,0,0])
        elif dl:
            k=0
            while k<len(w):
                if k+2<len(w) and w[k+1]=='-': dele+=range(int(w[k]),int(w[k+2])+1); k+=3
                else: dele.append(int(w[k])); k+=1
    R=np.array([r+[0]*(9-len(r)) for r in rows]); i=R[:,:3].astype(int); v=(V[i]*R[:,3:6,None]).sum(1)+R[:,6:9]*np.array(sc)
    ov,ot,og=H.load_obj(p+'.obj'); F=[f for g in og.values() for f in g]; return v,[[c[0]-1 for c in f] for f in F],[[c[1]-1 for c in f] for f in F],ot,dele
# ---------- a person ----------
EYE=np.array([0,-.575,.07])
def align(V): e=(V[H.verts_of('helper-l-eye')].mean(0)+V[H.verts_of('helper-r-eye')].mean(0))/2; return EYE-e*np.array([0,1,1])
_can=None
def headw(v): return ss((v[:,2]+1.30-.35*(v[:,1]+.3))/.38)
def rotm(tilt,roll,yaw): return np.array(Matrix.Rotation(yaw,3,'Z')@Matrix.Rotation(roll,3,'Y')@Matrix.Rotation(tilt,3,'X'))
def pose(v,R,w): return v+w[:,None]*((v-PIV)@R.T+PIV-v)
def scalpmask(c,line=.56,temple=0,bald=0,side=1):
    q=sym(c); q[:,0]*=1.06; y=c[:,1]; x=q[:,0]
    front=line+.05*np.cos(np.clip(x*7,0,3.14))-1.9*np.clip(x-.44+temple,0,1)+temple*.3
    lim=np.where(y<-.30,front,np.where(y<.14,np.minimum(front,front-.62*np.clip((y+.30)/.16,0,1)),-.06-.42*np.clip((y-.14)/.2,0,1)))
    lim=np.where(y<.14,np.maximum(lim,-.07),lim)
    ear=np.linalg.norm((q-V(.74,.03,-.05))/V(.2,.17,.25),axis=1)>1
    return np.clip((c[:,2]-lim)/.07,0,1)**1.3*ear
MZ=-.505; MW=.215
def beardmask2(c,kind='full'):
    q=sym(c); q[:,0]*=1.08; x=q[:,0]; y=c[:,1]; z=c[:,2]
    top=-.30-.30*np.clip((.60-x)/.5,0,1)**.8          # cheek line falls towards the mouth
    m=np.clip((top-z+.05)/.10,0,1)*np.clip((z+1.03+.10*(y>-.45))/.12,0,1)*np.clip((.06-y)/.08,0,1)
    side=np.clip((x-.55)/.06,0,1)*np.clip((.10-z)/.1,0,1)*np.clip((z+.6)/.1,0,1)*np.clip((-.10-y)/.06,0,1)*np.clip((y+.42)/.1,0,1)
    mus=np.clip(1-np.abs(z-(MZ+.125-.25*x**1.5))/.07,0,1)**.5*np.clip((MW+.09-x)/.06,0,1)*(y<-.5)
    ch=np.clip(1-np.linalg.norm(np.c_[x/.30,(z+.80)/.26],axis=1),0,1)**.4*(y<-.45)
    if kind=='full': r=np.maximum(np.maximum(m,side),mus)
    elif kind=='goatee': r=np.maximum(np.maximum(ch,mus),.0*m)
    elif kind=='stache': r=mus
    e=np.sqrt((x/(MW+.035))**2+((z-MZ+.005)/.085)**2); return r*np.clip((e-.95)/.12,0,1)
def browmask(c,t=1):
    x=np.abs(c[:,0]); u=np.clip((x-.075)/.37,0,1); z=.150+.075*np.sin(u*1.95)-.040*u**4; w=(.027-.015*u**1.5)*t
    return np.clip(1.25-np.abs(c[:,2]-z)/w,0,1)*np.clip((x-.06)/.03,0,1)*np.clip((.46-x)/.05,0,1)*(c[:,1]<-.3)
def froots(v,c,f,dens,n,rs):
    a=v[f]; ar=np.linalg.norm(np.cross(a[:,2]-a[:,0],a[:,3]-a[:,1]),axis=1); w=ar*dens(c[f].mean(1)); i=rs.choice(len(f),n,p=w/w.sum()); s,t=rs.rand(2,n,1); 
    mix=lambda a:(1-s)*(1-t)*a[i,0]+s*(1-t)*a[i,1]+s*t*a[i,2]+(1-s)*t*a[i,3]; return mix(a),mix(c[f])
def clothmat(path,name,col=None,texw=1,bright=1,rough=.8,sheen=.06,leather=False,normal=1,gamma=1,weave=True):
    m=bpy.data.materials.new('cl'); m.use_nodes=True; n=m.node_tree; b=n.nodes['Principled BSDF']; L=n.links.new; I=b.inputs; p=f'{SYS}clothes/{name}/{name}'
    if texw: 
        t=tex(n,p+'_diffuse.png'); out=t.outputs[0]
        if col is not None:
            h=node(n,'ShaderNodeHueSaturation'); h.inputs['Saturation'].default_value=0; h.inputs['Value'].default_value=bright; L(out,h.inputs['Color']); g=node(n,'ShaderNodeGamma'); g.inputs[1].default_value=gamma; L(h.outputs[0],g.inputs[0]); mu=node(n,'ShaderNodeMix',data_type='RGBA',blend_type='MULTIPLY'); mu.inputs[0].default_value=1; mu.inputs[7].default_value=(*lin(col),1); L(g.outputs[0],mu.inputs[6]); out=mu.outputs[2]
        L(out,I['Base Color'])
    else: I['Base Color'].default_value=(*lin(col),1)
    I['Roughness'].default_value=.36 if leather else rough
    if leather: I['Coat Weight'].default_value=.25; I['Coat Roughness'].default_value=.3
    else: I['Sheen Weight'].default_value=sheen; I['Sheen Roughness'].default_value=.5
    last=None
    if normal and os.path.exists(p+'_normal.png'): t=tex(n,p+'_normal.png','Non-Color'); nm=node(n,'ShaderNodeNormalMap'); nm.inputs[0].default_value=normal; L(t.outputs[0],nm.inputs[1]); last=nm.outputs[0]
    co=node(n,'ShaderNodeTexCoord'); no=node(n,'ShaderNodeTexNoise' if not leather else 'ShaderNodeTexVoronoi'); no.inputs['Scale'].default_value=150 if not leather else 60; L(co.outputs['Object'],no.inputs['Vector']); bp=node(n,'ShaderNodeBump'); bp.inputs['Strength'].default_value=.3; bp.inputs['Distance'].default_value=.012; L(no.outputs[0],bp.inputs['Height'])
    if last: L(last,bp.inputs['Normal'])
    L(bp.outputs[0],I['Normal']); return m
def alphamat(path,rough=.5,col=None,ior=None):
    m=bpy.data.materials.new('a'); m.use_nodes=True; n=m.node_tree; b=n.nodes['Principled BSDF']; t=tex(n,path); n.links.new(t.outputs[1],b.inputs['Alpha']); b.inputs['Roughness'].default_value=rough
    if col is None: n.links.new(t.outputs[0],b.inputs['Base Color'])
    else: b.inputs['Base Color'].default_value=(*lin(col),1)
    return m
def person(c,face):
    G=c.get; rs=np.random.RandomState(G('seed',1)); bpy.ops.wm.read_factory_settings(use_empty=True)
    m=dict(G('morph',{})); amp=G('amp',1)
    for k,v in FACE[face].items(): m[k]=m.get(k,0)+v*amp
    Vh=H.human(m,old=G('old',.2),muscle=G('muscle',.65),weight=G('weight',.5),race=G('race',(1,0,0))); V=mine(Vh); d0=align(V); V=V+d0
    C=mine(H.human({},old=0)); C=C+align(C)
    F,U=quads('body'); hide=set(); 
    garments=[]
    for g in G('wear',[]):
        gv,gf,gu,gt,dl=fit('clothes',g['name'],Vh); garments.append((mine(gv)+d0,gf,gu,gt,g)); hide|=set(x for x in dl if x<13380)
    keep=(V[:,2]>-3.0); keep[list(hide)]=False; u_,Fk,Uk=crop(V,F,U,keep)
    v,f,uv=subdiv(V[u_],Fk,Uk,H.BT,2); cn,_,_=subdiv(C[u_],Fk,None,None,2)
    R=rotm(G('tilt',0)+(.11 if face=='defeated' else -.03 if face=='smile' else .02 if face=='sour' else 0),G('roll',0)+(.04 if face=='smile' else 0),G('yaw',0)); w=headw(v)
    root=bpy.data.objects.new('root',None); bpy.context.collection.objects.link(root); root.rotation_euler=(0,0,G('body',0))
    HD=bpy.data.objects.new('head',None); bpy.context.collection.objects.link(HD); HD.parent=root; HD.matrix_local=Matrix.Translation(PIV)@Matrix(R.tolist()).to_4x4()@Matrix.Translation(-PIV); cast.HEAD=HD
    # painted shades
    hc=lin(G('hair','#222222')); col=np.ones((len(v),3)); 
    def mix(t,w): 
        nonlocal col; col=col*(1-w[:,None])+col*np.asarray(t)*w[:,None]
    bk=G('beard',(0,0,'full')); 
    if G('stubble'): mix(np.clip(hc*2.2+.22,0,.8),beardmask2(cn,bk[2] if bk[2]!='stache' else 'full')*G('stubble')*(.8+.4*rs.rand(len(v))))
    if G('scalp',1): mix(np.clip(hc*2+.15,0,.7),scalpmask(cn,**G('line',{}))*G('scalp',1)*(.35+.65*np.clip((cn[:,2]+.05)/.5,0,1)))
    e=np.sqrt((cn[:,0]/(MW+.0))**2+((cn[:,2]-MZ+.01)/.07)**2); mix(G('lips',(.86,.74,.74)),np.clip((1.0-e)/.2,0,1)*(cn[:,1]<-.6))
    q=sym(cn); mix((.80,.66,.66),np.clip(1-np.linalg.norm((q-V_(.25,-.68,.0))/V_(.2,.3,.13),axis=1),0,1)*G('tired',.8))
    mix((1.05,.80,.76),np.clip(1-np.linalg.norm((q-V_(.0,-.98,-.22))/V_(.17,.25,.14),axis=1),0,1)*.6); mix((1.05,.84,.80),np.clip(1-np.linalg.norm((q-V_(.42,-.6,-.18))/V_(.25,.3,.2),axis=1),0,1)*.5)
    sk=G('skin'); o=setmesh('body',pose(v,R,w),f,uv,skinmat(SYS+'skins/'+sk[0],**sk[1])); o.parent=root
    a=o.data.color_attributes.new('Col','FLOAT_COLOR','POINT'); a.data.foreach_set('color',np.c_[col,np.ones(len(col))].astype(np.float32).ravel())
    # eyes, lashes, teeth
    ev,ef,eu,et,_=fit('eyes','high-poly',Vh); ev=mine(ev)+d0
    look=G('look',(-(G('yaw',0)+G('body',0))*.85,-.02)) if face!='defeated' else (-(G('yaw',0)+G('body',0))*.45,-.20)
    for sg in(-1,1):
        k=np.sign(ev[:,0])==sg; ce=(ev[k].max(0)+ev[k].min(0))/2; Rm=np.array(Matrix.Rotation(look[0],3,'Z')@Matrix.Rotation(-look[1],3,'X')); ev[k]=(ev[k]-ce)@Rm.T+ce
    em=alphamat(SYS+f"eyes/materials/{G('eye','brown')}_eye.png",.04); pymesh('eye',ev,ef,eu,et,em).parent=HD
    lv,lf,lu,lt,_=fit('eyelashes','eyelashes02',Vh); pymesh('lash',mine(lv)+d0,lf,lu,lt,alphamat(SYS+'eyelashes/eyelashes02/eyelashes02.png',.6,'#0d0a08')).parent=HD
    if face=='smile' and G('teeth'): tv,tf,tu,tt,_=fit('teeth','teeth_base',Vh); pymesh('teeth',mine(tv)+d0,tf,tu,tt,alphamat(SYS+'teeth/teeth_base/teeth.png',.2)).parent=HD
    # distance field of the head for hair and hats
    hsel=v[:,2]>-1.7; vn=vnormals(v,f); tr=cKDTree(v[hsel]); hv,hn=v[hsel],vn[hsel]; g=Grid((-1.15,-1.45,-1.75),(1.15,1.25,1.35),.035); p=g.p.reshape(-1,3); dd,ii=tr.query(p,workers=2); sd=np.sign(((p-hv[ii])*hn[ii]).sum(1))*dd; d=sd.reshape(g.p.shape[:3]).astype(np.float32)
    X=dict(g=g,d=d,v=v,c=cn,f=f,rs=rs,ch=c,face=face,HD=HD,root=root)
    bc=G('beardcol',G('hair','#222222')); nb=G('nbrow',650); P0,_=froots(v,cn,f,lambda q:browmask(q,G('brow',1)),nb,rs)
    strands('brow',grow(g,d,P0,lambda q,t:np.c_[np.sign(q[:,0]),0*q[:,0]-.1,.55-1.1*np.clip((np.abs(q[:,0])-.1)/.25,0,1)],lambda q:np.full(len(q),.07),k=6,lift=.25,off=.006,clump=0,jit=.16,rs=rs),.0027,hairmat(G('browcol',bc),.5))
    if bk[1]:
        L,n,kind=bk; P0,c0=froots(v,cn,f,lambda q:beardmask2(q,kind)**1.5+1e-12,n,rs); ln=np.where((c0[:,2]>MZ+.04)&(np.abs(c0[:,0])<.33),.75,.35+.65*np.clip((-.35-c0[:,2])/.4,0,1))*L
        strands('beard',grow(g,d,P0,lambda q,t:np.c_[np.where(q[:,2]>-.47,np.clip(q[:,0]*4,-1,1)*.8,q[:,0]*.35),-.3+0*q[:,0],-1+0*q[:,0]],lambda q:ln,k=7,lift=.42,off=min(.04,L*.45)+L*.12,clump=.25 if L>.07 else 0,nguide=1400,jit=.14,rs=rs,curl=G('curl',0)),.0029,hairmat(bc,.5))
    if G('hairdo'): G('hairdo')(X)
    for gv,gf,gu,gt,gg in garments:
        kp=np.ones(len(gv),bool); u2,gf,gu=crop(gv,gf,gu,gv[:,2]>-3.2); vv,ff,uu=subdiv(gv[u2],gf,gu,gt,1); vv=pose(vv,R,headw(vv)*.0); setmesh('cloth',vv,ff,uu,clothmat(None,gg['name'],**{k:x for k,x in gg.items() if k!='name'})).parent=root
    X['T']=v; 
    top=v[v[:,2]>.35]; ax=np.abs(top[:,0]).max()/.72; y0,y1=top[:,1].min(),top[:,1].max(); sy=(y1-y0)/1.72; sz=(v[:,2].max()-.07)/.92
    X['fit']=((ax,sy,sz),(0,y0+.74*sy,.07-.07*sz)); br=v[(np.abs(v[:,0])<.04)&(np.abs(v[:,2]-.10)<.05)][:,1].min(); X['bridge']=br; X['ears']=np.abs(v[(np.abs(v[:,2]-.02)<.12)]).max(0)[0]
    for x in G('extra',[]): x(X)
    cast.HEAD=HD
V_=lambda *a: np.array(a,dtype=np.float32)
# ---------- haircuts ----------
def swept(n=45000,L=.55,line={},part=.5,back=.9,side=.09,off=.05,lift=.5,rad=.0031,clump=.38,front=.0,curl=0,ng=700,rough=.42):
    def fn(X):
        P0,c0=froots(X['v'],X['c'],X['f'],lambda q:scalpmask(q,**{**X['ch'].get('line',{}),**line})**1.6+1e-12,n,X['rs']); top=np.clip((c0[:,2]-.42)/.3,0,1); ln=L*(side*np.clip((c0[:,2]+.25)/.6,.25,1)+(1-side)*top)
        dr=lambda q,t:np.c_[part*top+0*q[:,0],(back+.6*(1-top))*np.clip(1.25-np.clip(q[:,1],0,2)*1.3,.05,1),front*(1-t)*top-1.0*(1-top)-1.6*np.clip(q[:,1]-.25,0,1)]
        strands('hair',grow(X['g'],X['d'],P0,dr,lambda q:ln,k=11,lift=lift,off=off,clump=clump,nguide=ng,jit=.07,rs=X['rs'],curl=curl),rad,hairmat(X['ch']['hair'],rough))
    return fn
def crew(n=42000,L=.06,line={},under=9,topL=1.0,lift=.75,rad=.0035,curl=0):
    def fn(X):
        P0,c0=froots(X['v'],X['c'],X['f'],lambda q:scalpmask(q,**{**X['ch'].get('line',{}),**line})**1.4*(q[:,2]<under)+1e-12,n,X['rs']); top=np.clip((c0[:,2]-.3)/.4,0,1); ln=L*(.45*np.clip((c0[:,2]+.25)/.6,.2,1)+(topL-.45)*top)
        strands('hair',grow(X['g'],X['d'],P0,lambda q,t:np.c_[q[:,0]*.4,-.35*top+.25*(1-top),-.2-.9*(1-top)],lambda q:ln,k=6,lift=lift,off=.02+L*.3,clump=0,jit=.14,rs=X['rs'],curl=curl),rad,hairmat(X['ch']['hair'],.5))
    return fn

# ---------- gear ----------
def on(gear,kind='skull',s=1,dz=0,dy=0):
    """run one of cast.py's props inside an empty that is scaled to this head"""
    def fn(X):
        e=bpy.data.objects.new('fit',None); bpy.context.collection.objects.link(e); e.parent=X['HD']
        if kind=='skull': sc,lo=X['fit']; e.scale=[a*s for a in sc]; e.location=(lo[0],lo[1]+dy,lo[2]+dz)
        else: e.scale=(.93,.93,1.0); e.location=(0,X['bridge']-.035+.84*.93+dy,dz)
        cast.HEAD=e; gear(X); cast.HEAD=X['HD']
    return fn
def bodysdf(X,step=.03,lo=(-1.2,-1.2,-2.7),hi=(1.2,1.1,-.8)):
    v=X['v']; n=vnormals(v,X['f']); t=cKDTree(v); g=Grid(lo,hi,step); p=g.p.reshape(-1,3); dd,i=t.query(p,workers=1); return g,(np.sign(((p-v[i])*n[i]).sum(1))*dd).reshape(g.p.shape[:3]).astype(np.float32)
def goldchain(r=.026,drop=.42,col='#e0ac45'):
    def fn(X):
        g,d=bodysdf(X); m=mat('gold',col,.2,metal=1); T=np.linspace(-1.5,1.5,70); P=[]
        for a in T:
            x=.52*math.sin(a); z=-1.22-drop*max(math.cos(a),0)**1.3; q=np.array([[x,-1.1,z]],np.float32)
            for _ in range(40): q[:,1]+=np.clip(interp(g,d,q)-.11-.09*max(math.cos(a),0)**3,-.1,.1)*.8
            P.append(q[0])
        for i,q in enumerate(P):
            o=ball((0,0,0),r,m,scale=(1.25,.55,.8) if i%2 else (.8,.9,1.2),seg=16); o.parent=X['root']; o.location=q.tolist()
    return fn
def hood(col,strings='#d8d0bf'):
    def fn(X):
        g=Grid((-1.15,-1.3,-2.3),(1.15,1.3,-.55),.026); p=g.p; A=np.linspace(-3.0,3.0,37); d=None; pts=[]; rr=[]
        for a in A:
            b=(1+math.cos(a))/2   # 1 at the nape, 0 at the throat
            pts.append((.66*math.sin(a)*(1-.10*(1-b)),.13+.50*math.cos(a)-.10*(1-b),-1.50+.52*b**.8)); rr.append(.10+.10*b)
        d=poly(p,pts,rr)+.022*noise(p,7,4)+.012*noise(p,14,9); 
        pts2=[(x*1.16,y*1.12+.05,z-.13) for x,y,z in pts]; d=smin(d,poly(p,pts2,[r*.95 for r in rr])+.02*noise(p,6,12),.045)
        o=add('hood',g,d,mat('cloth',col,.85,sheen=.08,bump=('noise',150,.3)),parent=False); o.parent=X['root']; ms=mat('str',strings,.8); gg,dd=bodysdf(X)
        for sg in(-1,1):
            q=[]; 
            for z,x in((-1.60,.10),(-1.75,.14),(-1.95,.17),(-2.15,.16),(-2.4,.18)):
                w=np.array([[sg*x,-1.15,z]],np.float32)
                for _ in range(40): w[:,1]+=np.clip(interp(gg,dd,w)-.13,-.1,.1)*.8
                q.append(tuple(w[0]))
            h=Grid((-.6,-1.3,-2.6),(.6,-.1,-1.4),.014); o=add('s',h,poly(h.p,q,[.019]*5),ms,parent=False); o.parent=X['root']
    return fn
