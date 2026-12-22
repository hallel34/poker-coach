from folk import *
SK={'y1':'young_caucasian_male/young_lightskinned_male_diffuse.png','y2':'young_caucasian_male2/young_lightskinned_male_diffuse2.png','y3':'young_asian_male/young_lightskinned_male_diffuse3.png','m1':'middleage_caucasian_male/middleage_lightskinned_male_diffuse.png','m2':'middleage_asian_male/middleage_lightskinned_male_diffuse2.png','o1':'old_caucasian_male/old_lightskinned_male_diffuse.png','o2':'old_asian_male/old_lightskinned_male_diffuse2.png'}
def sk(k,t=(1,1,1),**a): return (SK[k],dict(tint=t,**a))
P={
'dani':dict(skin=sk('m1',(.80,.74,.70),sat=.85),old=.22,morph={'head-square':.35,'nose-hump-incr':.4,'chin-prominent-incr':.35,'asym-nose-1-l':.4,'asym-eye-2-r':.4,'b:cheek-bones-incr':.5,'forehead-scale-vert-decr':.3},hair='#1d130d',eye='brown',hairdo=swept(),beard=(.010,15000,'full'),stubble=.65,wear=[dict(name='male_elegantsuit01',col='#7d9be0',gamma=1.1,bright=1.5)],yaw=.16,body=.20,tilt=-.02,rim='#a9e8c8',seed=3),
'ron':dict(skin=sk('y1',(.80,.72,.68),sat=.85),old=.08,morph={'head-oval':.4,'nose-point-up':.3,'nose-width3-incr':.4,'asym-mouth-1-l':.5,'chin-width-incr':.4,'b:cheek-volume-decr':.4},hair='#1c1410',eye='grey',hairdo=crew(L=.05,under=.42),beard=(.022,14000,'goatee'),stubble=.7,extra=[on(cap_('#12161d',col2='#12161d'),s=1.0),hood('#26384c')],wear=[dict(name='male_casualsuit04',col='#26384c',texw=0)],yaw=-.18,body=-.22,rim='#a8cdf6',seed=4),
'avi':dict(skin=sk('o1',(.76,.66,.60),sat=.85),old=.7,morph={'head-rectangular':.4,'nose-scale-vert-incr':.3,'nose-curve-convex':.5,'asym-jaw-1-l':.4,'forehead-scale-vert-decr':.4},hair='#6f6d6a',beardcol='#7a7671',browcol='#4a4745',eye='grey',hairdo=swept(L=.36,part=-.2,back=1.2,line=dict(line=.60,temple=.06)),beard=(.032,20000,'full'),stubble=.4,extra=[on(shades('aviator',lens='#050608'),'face')],wear=[dict(name='male_casualsuit05',col='#24262b',leather=True)],yaw=.18,body=.24,rim='#cbbcf5',seed=5),
'yossi':dict(skin=sk('m2',(.62,.53,.47),sat=.85),old=.3,weight=.72,muscle=.85,morph={'head-square':.6,'nose-width2-incr':.5,'nose-scale-horiz-incr':.4,'neck-scale-horiz-incr':.4,'asym-brown-1-l':.4},hair='#0d0907',eye='brown',hairdo=crew(L=.03,line=dict(line=.58)),beard=(.13,34000,'full'),curl=.003,stubble=.8,brow=1.25,extra=[goldchain(drop=.56)],wear=[dict(name='male_casualsuit04',col='#15171b',texw=0)],yaw=-.16,body=-.24,rim='#a5e6df',seed=6),
'sagi':dict(skin=sk('y2',(.90,.82,.78),sat=.9),old=.05,weight=.4,morph={'head-triangular':.0,'head-oval':.6,'nose-scale-horiz-decr':.3,'nose-point-up':.4,'b:cheek-volume-decr':.6,'asym-brown-2-r':.5},hair='#5a1d0a',eye='green',hairdo=swept(L=.34,part=-.3,back=.7,front=.3,off=.07,lift=.6,clump=.55,curl=.004,line=dict(line=.55)),beard=(.03,11000,'full'),stubble=.45,extra=[on(phones('#101114','#c4452c')),hood('#4a1519')],wear=[dict(name='male_casualsuit04',col='#4a1519',texw=0)],yaw=.20,body=.16,roll=-.04,rim='#f7b9a6',seed=7),
'dod':dict(skin=sk('o2',(.74,.70,.68),sat=.75),old=.8,weight=.62,morph={'head-round':.4,'nose-volume-incr':.6,'nose-hump-incr':.5,'b:eye-bag-incr':.5,'asym-nose-2-l':.5},hair='#3d352d',beardcol='#4a423a',eye='brown',hairdo=crew(L=.05,under=.40),beard=(.10,9000,'stache'),stubble=.7,brow=1.2,extra=[on(buckethat('#5a5e36'))],wear=[dict(name='male_casualsuit05',col='#8d9264',gamma=.8,bright=1.3)],yaw=-.18,body=-.22,rim='#dfe2ae',seed=8),
'champ':dict(skin=sk('m1',(.74,.66,.60),sat=.85),old=.35,morph={'head-diamond':.4,'nose-scale-vert-incr':.3,'chin-cleft-incr':.6,'chin-prominent-incr':.5,'b:cheek-bones-incr':.7,'asym-jaw-2-r':.4},hair='#17110d',eye='blue',hairdo=swept(L=.6,part=.05,back=1.6,off=.035,side=.13,lift=.3,line=dict(line=.58,temple=.05)),beard=(.034,20000,'full'),stubble=.85,extra=[on(shades('square',lens='#5a3408',frame='#d9a441',lensalpha=.6),'face')],wear=[dict(name='male_elegantsuit01',col='#5a5c66',gamma=1.3)],yaw=.16,body=.22,tilt=-.02,rim='#ffe0a8',seed=9),
}
BGL={}
def light(name,loc,size,power,col,target=(0,0,-.4)):
    l=bpy.data.lights.new(name,'AREA'); l.size=size; l.energy=power; l.color=tuple(lin(col)); o=bpy.data.objects.new(name,l); bpy.context.collection.objects.link(o); o.location=loc; o.rotation_euler=(Vector(target)-Vector(loc)).to_track_quat('-Z','Y').to_euler()
def shoot(idn,face,out,px,spp):
    t=time.time(); c=P[idn]; person(c,face); s=bpy.context.scene; sd=-1 if c['yaw']>0 else 1
    light('key',(sd*-3.6,-5.2,2.6),2.0,430,'#ffe9d2'); light('fill',(sd*4,-5,-.2),4,95,'#cfdcff'); light('rimL',(-3.4,2.8,1.6),1.6,95,c['rim']); light('rimR',(3.4,2.8,1.9),1.6,120,c['rim']); light('top',(0,-.4,4.6),1.8,90,'#fff1dc')
    w=bpy.data.worlds.new('w'); s.world=w; w.use_nodes=True; b=w.node_tree.nodes.get('Background')
    if b: b.inputs[0].default_value=(.05,.055,.065,1)
    cam=bpy.data.cameras.new('c'); o=bpy.data.objects.new('c',cam); bpy.context.collection.objects.link(o); o.location=(0,-9.6,-.30); o.rotation_euler=(math.pi/2-.008,0,0); s.camera=o; cam.sensor_width=36; cam.lens=101
    s.render.engine='CYCLES'; s.cycles.samples=spp; s.cycles.use_denoising=True; s.cycles.max_bounces=6; s.render.film_transparent=True; s.render.resolution_x=s.render.resolution_y=px; s.view_settings.view_transform='AgX'; s.view_settings.exposure=.45
    try: s.view_settings.look='AgX - Medium High Contrast'
    except Exception as e: print(e)
    s.render.threads_mode='FIXED'; s.render.threads=int(os.environ.get('TH','4'))
    s.render.image_settings.file_format='PNG'; s.render.image_settings.color_mode='RGBA'; s.render.filepath=out; t1=time.time(); bpy.ops.render.render(write_still=True); print('DONE',idn,face,round(t1-t,1),round(time.time()-t1,1))
if __name__=='__main__':
    px,spp=int(sys.argv[1]),int(sys.argv[2])
    for a in sys.argv[3:]: i,f=a.split(':'); shoot(i,f,os.environ.get('OUT',B+'out2')+f'/{i}-{f}.png',px,spp)
