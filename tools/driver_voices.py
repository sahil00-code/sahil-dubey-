# Records the driver radio voices (22 replies per voice) with ElevenLabs into sounds/.
# Usage: ELEVENLABS_API_KEY=sk_... python3 tools/driver_voices.py sounds
# Then add each finished voice to RECORDED in js/sounds.js and rebuild sounds/pack.js.
# About 650 credits per voice. A voice is only kept if all its clips were recorded.
import json, sys, os, glob, urllib.request
OUT = sys.argv[1] if len(sys.argv) > 1 else 'sounds'
H = {'xi-api-key': os.environ.get('ELEVENLABS_API_KEY', 'proxy-injected'), 'Content-Type': 'application/json'}
def post(url, body, path):
    if os.path.exists(path) and os.path.getsize(path) > 1000: return 'cached'
    req = urllib.request.Request(url, data=json.dumps(body).encode(), headers=H, method='POST')
    try:
        with urllib.request.urlopen(req, timeout=240) as r: data = r.read()
    except urllib.error.HTTPError as e: return f'ERR {e.code} {e.read()[:300]}'
    open(path, 'wb').write(data); return f'{len(data)} bytes'
VOICES = [('roger','CwhRBWXzGAHq8TQ4Fs17'),('george','JBFqnCBsd6RMkjVDRZzb'),('callum','N2lVS1w4EtoT3dr4eOWO'),('brian','nPczCjzI2devNBz1zQrb'),
          ('chris','iP95p4xoKVk53GoZ742B'),('eric','cjVigY5qzO86Huf0OWal'),('harry','SOYHLrjzK2X1ezoPC6cr'),('adam','pNInz6obpgDQGcFmaJgB'),
          ('bill','pqHfZKP75CvOlQylNhV4'),('antoni','ErXwobaYiN019PkySvjV'),('arnold','VR6AewLTigWG4xSOukaG'),('river','SAz9YHcvj6GT2YYXdXww')]
L = {
 'box': "Copy, boxing this lap.", 'sc': "Copy, safety car.", 'rain': "It's getting slippery out here!",
 'penalty': "What?! That's ridiculous!", 'fastest': "Yeah! The car feels mega!",
 'overtake': "Yes! Got him!", 'lost': "Sorry guys, he got a better exit.", 'pitdone': "Good stop, guys!",
 'tyres': "Yeah, the rears are gone.", 'fuel': "Copy, lifting and coasting.", 'limits': "Copy, I'll tidy it up.",
 'wall': "Sorry, I clipped the wall.", 'damage': "Something's broken, the car feels weird!",
 'puncture': "Puncture! I've got a puncture!", 'out': "No, no, no! I'm so sorry, guys.",
 'win': "Yes! Get in there! Thank you guys!", 'podium': "Podium! Great job, everyone!",
 'points': "Good points today. Thanks, guys.", 'finish': "Tough one. We'll come back stronger.",
 'pole': "Pole position! The car was on rails!", 'quali': "Okay. We'll work with that.", 'last': "Copy. Let's bring it home.",
}
os.makedirs(OUT, exist_ok=True); done = []
for vn, vid in VOICES:
    for k, t in L.items():
        r = post(f'https://api.elevenlabs.io/v1/text-to-speech/{vid}?output_format=mp3_22050_32', {'text': t, 'model_id': 'eleven_multilingual_v2', 'voice_settings': {'stability': 0.3, 'similarity_boost': 0.8, 'style': 0.7}}, f'{OUT}/dr_{vn}_{k}.mp3')
        if r.startswith('ERR'):
            print(vn, k, r)
            for f in glob.glob(f'{OUT}/dr_{vn}_*.mp3'): os.remove(f)  # never ship half a voice
            print('complete voices:', done); sys.exit(1)
    done.append(vn); print(vn, 'done', flush=True)
print('complete voices:', done, sum(len(t) for t in L.values()), 'chars per voice')
