# pull single members out of the CC0 pack by byte range (data only, nothing is executed)
import json,os,sys,struct,zlib,subprocess
from concurrent.futures import ThreadPoolExecutor
B=os.path.dirname(os.path.abspath(__file__))+'/base/'; U='https://files2.makehumancommunity.org/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip'
L=json.load(open(B+'list.json')); S=[B+'sys.zip']; n0=os.path.getsize(S[0])
def get(e):
    nm,off,cs,me=e; out=B+'sys/'+nm
    assert '..' not in nm and nm[0]!='/'
    if os.path.exists(out): return
    if off+cs+400<n0:
        f=open(S[0],'rb'); f.seek(off); b=f.read(cs+400)
    else: b=subprocess.run(['curl','-sL','-m','280','-r',f'{off}-{min(off+cs+400,280737769)}',U],capture_output=True).stdout
    a,c=struct.unpack('<HH',b[26:30]); d=b[30+a+c:30+a+c+cs]
    if len(d)<cs: print('short',nm); return
    d=zlib.decompress(d,-15) if me==8 else d; os.makedirs(os.path.dirname(out),exist_ok=True); open(out,'wb').write(d); print('ok',nm,len(d))
P=sys.argv[1:]; E=[e for e in L if any(p in e[0] for p in P) and e[2] and 'female' not in e[0]]
with ThreadPoolExecutor(4) as x: list(x.map(get,E))
