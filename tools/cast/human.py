import gzip,os,glob,numpy as np
ROOT=os.path.dirname(os.path.abspath(__file__))+'/base/mpfb/data/'
def load_obj(path):
    v=[];vt=[];g={};cur='body'
    for l in open(path,errors='replace'):
        p=l.split()
        if not p: continue
        if p[0]=='v': v.append([float(x) for x in p[1:4]])
        elif p[0]=='vt': vt.append([float(x) for x in p[1:3]])
        elif p[0]=='g': cur=p[1] if len(p)>1 else 'x'
        elif p[0]=='f': g.setdefault(cur,[]).append([[int(y) if y else 0 for y in x.split('/')[:2]] for x in p[1:]])
    return np.array(v),np.array(vt),g
BV,BT,BG_=load_obj(ROOT+'3dobjs/base.obj')
IDX={}
for f in glob.glob(ROOT+'targets/**/*.target.gz',recursive=True): IDX.setdefault(os.path.basename(f)[:-10],f)
_c={}
def target(n):
    if n not in _c:
        a=[l.split() for l in gzip.open(IDX[n],'rt') if l.strip() and l[0]!='#']; _c[n]=(np.array([int(x[0]) for x in a],dtype=int),np.array([[float(y) for y in x[1:4]] for x in a]).reshape(-1,3))
    return _c[n]
def human(morph,old=.2,muscle=.6,weight=.5,race=(1,0,0)):
    """verts in MakeHuman space. muscle/weight 0..1 with .5=average"""
    V=BV.copy()
    def ap(n,w):
        if abs(w)>1e-5: i,d=target(n); V[i]+=d*w
    ages={'young':1-old,'old':old}
    mus={'averagemuscle':1-abs(muscle-.5)*2,'maxmuscle':max(0,muscle-.5)*2,'minmuscle':max(0,.5-muscle)*2}
    wei={'averageweight':1-abs(weight-.5)*2,'maxweight':max(0,weight-.5)*2,'minweight':max(0,.5-weight)*2}
    for a,wa in ages.items():
        for r,wr in zip(('caucasian','african','asian'),race): ap(f'{r}-male-{a}',wa*wr)
        for m,wm in mus.items():
            for w,ww in wei.items(): ap(f'universal-male-{a}-{m}-{w}',wa*wm*ww)
    for n,w in morph.items():
        if n.startswith('b:'): 
            for s in 'lr': ap(f'{s}-{n[2:]}',w)
        elif n.startswith('lr:'):
            for s in('left','right'): ap(n[3:].replace('*',s),w)
        else: ap(n,w)
    return V
def verts_of(g): return np.unique([[c[0]-1 for c in f] for f in BG_[g]])
if __name__=='__main__':
    V=human({}); print(len(BV),{k:len(v) for k,v in BG_.items() if 'joint' not in k})
    for g in('helper-l-eye','helper-r-eye','joint-head','joint-neck','joint-l-shoulder'):
        if g in BG_: x=V[verts_of(g)]; print(g,x.mean(0).round(3),(x.max(0)-x.min(0)).round(3))
    b=V[verts_of('body')]; print(b.min(0),b.max(0)); h=b[b[:,1]>b[:,1].max()-2.6]; print('head',h.min(0),h.max(0))
