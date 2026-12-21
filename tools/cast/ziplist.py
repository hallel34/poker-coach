import struct,sys,json
b=open(sys.argv[1],'rb').read(); off=280737770-len(b); i=b.rfind(b'PK\5\6'); n,sz,cd=struct.unpack('<HII',b[i+10:i+20]); p=cd-off; assert p>=0,(cd,off); L=[]
for _ in range(n):
    h=struct.unpack('<IHHHHHHIIIHHHHHII',b[p:p+46]); nm=b[p+46:p+46+h[10]].decode(); L.append((nm,h[16],h[8],h[4])); p+=46+h[10]+h[11]+h[12]
json.dump(L,open(sys.argv[2],'w'))
for x in L:
    if x[2]>200000 or any(k in x[0] for k in('mhclo','.obj','LICEN','licen')): print(x[0],round(x[1]/1e6,1),round(x[2]/1e6,2))
