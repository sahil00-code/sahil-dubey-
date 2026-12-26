"""Placeholder narration, used only for timing. Usage: python voice.py <model dir> <out dir>"""
import sys,json,os,numpy as np,soundfile as sf
from kokoro_onnx import Kokoro
MD,OUT=sys.argv[1:3];SR=24000
v=os.path.join(OUT,"v.npz");np.savez(v,m=np.fromfile(f"{MD}/hm_psi.bin",np.float32).reshape(-1,1,256));k=Kokoro(f"{MD}/model.onnx",v)
L=[("आँख झपको। बस, एफ़ वन कार पच्चीस मीटर निकल गई।",.35),("एक ब्लिंक, मतलब लगभग ज़ीरो पॉइंट तीन सेकंड। अब दोनों कार्स को साथ में देखो।",.35),("सौ की स्पीड पर स्विफ्ट: आठ मीटर।",.7),("तीन सौ की स्पीड पर एफ़ वन कार: पूरे पच्चीस मीटर!",.8),("यानी दो सिटी बस जितनी दूरी। और ड्राइवर ने कुछ देखा ही नहीं।",.4),("अब सोचो, रेस में गलत टाइम पर ब्लिंक हो जाए तो?",.75)]
t=0;segs=[];A=[]
for s,gap in L:
    p=k.tokenizer.phonemize(s,"hi").replace("r.","ɽ" if "ɽ" in k.tokenizer.vocab else "ɾ")
    a,_=k.create(p,voice="m",speed=1.12,lang="hi",is_phonemes=True);a=np.concatenate([a,np.zeros(int(gap*SR))]);segs.append([round(t,3),round(t+len(a)/SR,3)]);t+=len(a)/SR;A.append(a)
sf.write(f"{OUT}/voice.wav",np.concatenate(A),SR);json.dump(segs,open(f"{OUT}/segs.json","w"));print(segs)
