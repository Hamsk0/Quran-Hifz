"""Construit data/hafs-hudhaify.json : le moment où Al-Huthayfi prononce chaque mot.
1. pour chaque verset de https://everyayah.com/data/Hudhaify_128kbps/000_versebyverse.zip, logp_souffles() donne la sortie du
   modèle mrmuminov/quran-fastconformer-ctc-ar (une trame = 40 ms) ;
2. align() pose le texte connu dessus (Viterbi) et accepte que le récitateur reprenne quelques mots ;
3. codes() écrit le format compact : écarts en centièmes de seconde entre débuts de mots ;
   un nombre négatif signifie que le récitateur revient en arrière d'autant de mots.
Usage : python build_times.py recitation.zip model_int8.onnx sortie.json   (environ 2 h ; numpy, av, onnxruntime)"""
import sys, zipfile
import json,re,io,av,numpy as np,onnxruntime as ort
V=json.load(open('../data/vocab.json',encoding='utf8')); ID={c:i for i,c in enumerate(V)}; BL=62
fb=np.fromfile('../data/mel.bin','float32').reshape(80,257)
Q=json.load(open('../data/quran-hafs.json',encoding='utf8'))['suras']
def words(a):
    """mots affiches : un signe isole est rattache au mot precedent (ou au suivant en debut de verset)"""
    out=[];pre=''
    for t in a.split(' '):
        if re.search('[ء-ي]',t): out.append(pre+t);pre=''
        elif out: out[-1]+=' '+t
        else: pre+=t+' '
    return out
def sess(n=8):
    o=ort.SessionOptions();o.intra_op_num_threads=n;return ort.InferenceSession(sys.argv[2],o)
def decode(b):
    c=av.open(io.BytesIO(b));r=av.AudioResampler('flt','mono',16000)
    P=[f.to_ndarray()[0] for p in c.decode(audio=0) for f in r.resample(p)]+[f.to_ndarray()[0] for f in r.resample(None)]
    return np.concatenate(P)
def feats(x):
    x=np.append(x[0],x[1:]-.97*x[:-1]);n=len(x)//160+1;p=np.pad(x,256)
    w=np.zeros(512,'float32');w[56:456]=np.hanning(400)
    fr=np.lib.stride_tricks.sliding_window_view(p,512)[::160][:n]*w
    m=np.log(fb@(np.abs(np.fft.rfft(fr,axis=1))**2).T.astype('float32')+2**-24)[:,:len(x)//160]
    return ((m-m.mean(1,keepdims=True))/(m.std(1,ddof=1,keepdims=True)+1e-5)).astype('float32')
W,M=1600,400 # fenetres de 16 s + 4 s de marge de chaque cote (en pas de 10 ms)
def logp(s,x):
    m=feats(x);T=m.shape[1];out=[]
    if T<=2400: return s.run(None,{"features":m[None],"lengths":np.array([T])})[0][0]
    for a in range(0,T,W):
        lo=max(0,a-M);hi=min(T,a+W+M);f=m[:,lo:hi]
        if hi-lo<40: break
        l=s.run(None,{'features':f[None],'lengths':np.array([hi-lo])})[0][0]
        out.append(l[(a-lo)//4:(a-lo)//4+W//4] if a+W<T else l[(a-lo)//4:])
    return np.concatenate(out)
def greedy(l):
    i=l.argmax(1);return ''.join(V[k] for j,k in enumerate(i) if k!=BL and (j==0 or k!=i[j-1]))
BACK=-12. # cout d'un retour en arriere (le recitateur reprend quelques mots)
def align(l,ws):
    """Viterbi CTC ; renvoie [(mot, trame)] et le score moyen"""
    tok=[];wd=[]
    for i,w in enumerate(ws):
        if i: tok.append(ID[' ']);wd.append(-1)
        for c in w:
            if c in ID and c!=' ': tok.append(ID[c]);wd.append(i)
    n=len(tok);S=2*n+1;tok=np.array(tok);wd=np.array(wd)
    lab=np.full(S,BL);lab[1::2]=tok
    first=np.array([np.where(wd==i)[0][0] for i in range(len(ws))])*2+1; last=np.array([np.where(wd==i)[0][-1] for i in range(len(ws))])*2+1
    skip=np.zeros(S,bool);skip[3::2]=tok[1:]!=tok[:-1]
    d=np.full(S,-1e9);d[0]=l[0,BL];d[1]=l[0,tok[0]];bp=np.zeros((len(l),S),'int32');idx=np.arange(S)
    e=last+1 # blanc apres la fin du mot
    for t in range(1,len(l)):
        a=d.copy();b=idx.copy()
        x=np.r_[-1e9,d[:-1]];k=x>a;a[k]=x[k];b[k]=idx[k]-1
        x=np.r_[-1e9,-1e9,d[:-2]];x[~skip]=-1e9;k=x>a;a[k]=x[k];b[k]=idx[k]-2
        # reprise : du silence apres le mot j au debut du mot i<=j
        v=d[e];su=np.maximum.accumulate(v[::-1])[::-1]; x=su+BACK;k=x>a[first]
        if k.any():
            for i in np.where(k)[0]: a[first[i]]=x[i];b[first[i]]=e[i+int(v[i:].argmax())]
        d=a+l[t,lab];bp[t]=b
    s=S-1 if d[-1]>d[-2] else S-2;sc=d[s]/len(l);P=[s]
    for t in range(len(l)-1,0,-1): s=bp[t,s];P.append(s)
    P=P[::-1];ev=[];prev=None;of={f:i for i,f in enumerate(first)}
    for t,s in enumerate(P):
        if s in of and s!=prev: ev.append((of[s],t))
        prev=s
    return ev,sc
def cuts(x):
    """milieu de chaque silence d'au moins 0,3 s (respiration), en multiples de 40 ms"""
    f=x[:len(x)//160*160].reshape(-1,160);e=20*np.log10(np.sqrt((f**2).mean(1))+1e-6);q=np.r_[False,e<np.percentile(e,90)-30,False]
    d=np.flatnonzero(np.diff(q.astype(int)));out=[]
    for i,j in zip(d[::2],d[1::2]):
        if j-i>=30 and i>50 and j<len(e)-50: out.append((i+j)//2//4*4)
    return out
def logp_souffles(s,x):
    """un passage du modele par souffle : dans un seul passage, il ecrit une seule fois ce que le recitateur dit deux fois"""
    c=[0]+[k*160 for k in cuts(x)]+[len(x)];out=[]
    for k,(a,b) in enumerate(zip(c,c[1:])):
        l=logp(s,x[a:b]); n=(b-a)//640
        if k<len(c)-2: l=l[:n] if len(l)>=n else np.pad(l,((0,n-len(l)),(0,0)),mode='edge')
        out.append(l)
    return np.concatenate(out)
def codes(ev):
    c=[];p=-1;t0=0
    for i,t in ev:
        t=max(t0,t*4-15) # 150 ms : retard médian mesuré sur deux récitateurs au minutage publié (cpfair/quran-align)
        if i!=p+1: c.append(i-p-1)
        c.append(t-t0);t0=t;p=i
    return c
if __name__=='__main__':
    z=zipfile.ZipFile(sys.argv[1]);s=sess()
    T=[[codes(align(logp_souffles(s,decode(z.read(f'{n:03}{k:03}.mp3'))),words(a))[0]) for k,a in enumerate(S['ayat'],1)] for n,S in enumerate(Q,1)]
    json.dump(T,open(sys.argv[3],'w'),separators=(',',':'))
