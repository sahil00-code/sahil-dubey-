"""Synthesised sound effects mixed under the narration. Usage: python audio.py <dir with segs.json and voice.wav> <out.wav>"""
import sys,json,numpy as np,soundfile as sf
D,OUT=sys.argv[1:3];SR=48000;seg=json.load(open(D+"/segs.json"));DUR=seg[-1][1];n=int(DUR*SR);t=np.arange(n)/SR;rng=np.random.default_rng(3)
v,sr=sf.read(D+"/voice.wav");v=np.interp(t,np.arange(len(v))/sr,v,right=0);v=v/np.abs(v).max()*.8
noise=rng.standard_normal(n)
def lp(x,fc):
    X=np.fft.rfft(x);f=np.fft.rfftfreq(len(x),1/SR);return np.fft.irfft(X/(1+(f/fc)**4),len(x))
rumble=lp(noise,300)*3;hiss=noise-lp(noise,1800)
def engine(f):
    p=2*np.pi*np.cumsum(f)/SR;return np.tanh(1.4*sum(np.sin(p*h+h*h)*a for h,a in((.5,.5),(1,1),(1.5,.45),(2,.7),(3,.5),(4,.35),(6,.2))))
def env(a,b,fi=.05,fo=.1): return np.clip((t-a)/fi,0,1)*np.clip((b-t)/fo,0,1)
fx=np.zeros(n)
# 1: the car passes the camera, with a real Doppler shift
T0=seg[0][0]+.72;x=(t-T0)*83.33;d=np.sqrt(x*x+2.7**2);vr=83.33*x/d
fx+=engine(430/(1+vr/343))*np.minimum(1,5/d)*.55*env(0,seg[0][0]+2.6,.02,1.0);fx+=hiss*np.exp(-np.abs(t-T0)*7)*.22
def boom(at,g=.6): 
    u=np.clip(t-at,0,None);return (t>=at)*np.sin(2*np.pi*(48*u+22*(1-np.exp(-u*18))/18*6))*np.exp(-u*5)*g
def tick(at,f=1900,g=.14): 
    u=np.clip(t-at,0,None);return (t>=at)*np.sin(2*np.pi*f*u)*np.exp(-u*90)*g
fx+=boom(T0+.1)
# 2: frozen moment
a,b=seg[1];fx+=np.sin(2*np.pi*55*t)*.10*env(a,b,.4,.4)+boom(a+.5,.45)
for k in np.arange(a+.2,b-.2,.5): fx+=tick(k,1500 if int((k-a)*2)%2 else 1900,.10)
# 3 and 4: slow motion, engine pitched down, one tick per metre
ez=lambda q:np.clip(q,0,1)**2*(3-2*np.clip(q,0,1))
for i,vel,hold,f0,g in((2,100/3.6,.55,52,.16),(3,300/3.6,.9,95,.26)):
    a,b=seg[i];e=b-hold;k=ez((t-a)/(e-a));fx+=lp(engine(f0+f0*.35*k),1400)*g*env(a,b,.15,.25)+rumble*.12*env(a,b,.2,.3)
    m=np.floor(k*.3*vel+1e-3);at=t[1:][(np.diff(m)>0)&(t[1:]>a)&(t[1:]<=e+.02)]
    for q in at: fx+=tick(q,2100,.09)
    fx+=boom(e,.7)
# 5: buses arrive
a,b=seg[4];fx+=np.sin(2*np.pi*55*t)*.08*env(a,b,.3,.4)
for w in(.7,1.05): fx+=lp(noise,900)*2*np.exp(-((t-a-w-.2)/.12)**2)*.16
fx+=boom(a+1.5,.6)
# 6: on board, then silence as the eyes shut
a,b=seg[5];fx+=engine(330+70*np.clip((t-a)/(b-a),0,1))*.24*env(a,b-.33,.05,.05)+rumble*.12*env(a,b-.33,.05,.05)+boom(b-.33,.6)
duck=1-.45*np.clip(lp(np.abs(v),6)*9,0,1)
mix=v+fx*duck*.8;mix=np.tanh(mix*1.05);sf.write(OUT,mix,SR);sf.write(OUT.replace(".wav","-fx.wav"),np.tanh(fx*.8),SR)
