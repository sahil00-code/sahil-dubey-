"""Renders the Short. Usage: python make.py <dir with model.onnx and am_michael.bin> <out.mp4>
Every position is computed from real distances at a single scale (KMPX km per pixel)."""
import sys, math, random, subprocess, tempfile, os
import numpy as np, soundfile as sf
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from kokoro_onnx import Kokoro
MD, OUT = sys.argv[1:3]
W, H, FPS, SR = 1080, 1920, 30, 24000
# --- facts (km) ---
MOON, EARTH_D, MOON_D = 384_400, 12_742, 3_475
AU, SUN_D, C = 149_597_871, 1_392_700, 299_792.458
PROXIMA = 4.246 * 9.4607e12
PHONE_M = 0.15                       # height of a typical phone screen, metres
X, EY, MY = 250, 1480, 280           # Earth and Moon on screen
KMPX = MOON / (EY - MY)
SUN_SCREENS = AU / KMPX / H
STACK_KM = PROXIMA / KMPX / H * PHONE_M / 1000
T_MOON = MOON / C
print(f"{KMPX=:.1f} {SUN_SCREENS=:.1f} {STACK_KM=:.0f} {T_MOON=:.2f} sun light min={AU/C/60:.2f}")
LINES = [
 ("moon", "This is how far away the Moon really is.", "This is how far away\nthe Moon really is."),
 ("moon", "The sizes, and the gap, are both to scale.", "Sizes and gap:\nboth to scale."),
 ("light", "And this is light making the trip, in real time.", "This is light making\nthe trip. In real time."),
 ("light", "One point three seconds.", "1.3 seconds."),
 ("scroll", "So where's the Sun? Keep scrolling up. At this scale, it's two hundred and forty three phone screens away.", "So where's the Sun?\nKeep scrolling up."),
 ("sun", "And it's four phones wide. Light needs more than eight minutes to get here.", "It's four phones wide.\nLight takes 8+ minutes."),
 ("star", "The next nearest star? You'd need a stack of phones almost ten thousand kilometers tall.", "The next nearest star?"),
 ("star", "That's three quarters of the way through the Earth.", "A stack of phones\n3/4 as tall as Earth."),
 ("star", "And we've only reached the star next door.", "And that's just\nthe star next door."),
]
v = os.path.join(MD, "voices.npz")
np.savez(v, am_michael=np.fromfile(os.path.join(MD, "am_michael.bin"), np.float32).reshape(-1, 1, 256))
tts = Kokoro(os.path.join(MD, "model.onnx"), v)
audio, segs, t = [np.zeros(int(.15*SR))], [], .15
for i, (scene, say, cap) in enumerate(LINES):
    a, _ = tts.create(say, voice="am_michael", speed=1.05, lang="en-us")
    gap = 1.5 if i == 3 else .9 if i in (5, 8) else .35
    a = np.concatenate([a, np.zeros(int(gap*SR))])
    segs.append((scene, t, t+len(a)/SR, cap)); audio.append(a); t += len(a)/SR
voice = np.concatenate(audio); DUR = len(voice)/SR
# soft synthesised pad, so there is no third-party music
n = np.arange(len(voice))/SR
pad = sum(np.sin(2*np.pi*f*n + k)*(.6+.4*np.sin(2*np.pi*n/(7+k))) for k, f in enumerate([55, 82.4, 110, 164.8, 220.5]))
pad *= .018*np.minimum(1, n/1.5)*np.minimum(1, (DUR-n)/1.5)
mix = voice/np.abs(voice).max()*.85 + pad
start = {}; end = {}
for s, a, b, _ in segs: start.setdefault(s, a); end[s] = b
F = lambda z, b="Bold": ImageFont.truetype(f"/usr/share/fonts/opentype/inter/InterDisplay-{b}.otf", z)
BIG, MID, SM, NUM = F(68), F(44), F(34, "Medium"), F(150)
INK, DIM, BG = (240, 243, 250), (140, 152, 178), (7, 9, 18)
random.seed(4)
stars = [(random.randrange(W), random.randrange(H), random.choice([1, 1, 2]), random.randint(50, 150)) for _ in range(170)]
def ball(im, x, y, r, col, glow):
    p = int(r*3+20); g = Image.new("RGB", (2*p, 2*p))
    ImageDraw.Draw(g).ellipse([p-r*1.4, p-r*1.4, p+r*1.4, p+r*1.4], fill=glow)
    g = g.filter(ImageFilter.GaussianBlur(r*.6+3)); box = (int(x-p), int(y-p))
    base = im.crop((*box, box[0]+2*p, box[1]+2*p)); im.paste(Image.fromarray(np.maximum(np.array(base), np.array(g))), box)
    s = 4; q = int(r+2); m = Image.new("L", (2*q*s, 2*q*s)); ImageDraw.Draw(m).ellipse([(q-r)*s, (q-r)*s, (q+r)*s, (q+r)*s], fill=255)
    im.paste(col, (int(x-q), int(y-q)), m.resize((2*q, 2*q), Image.LANCZOS))
def ease(u): u = min(1, max(0, u)); return u**3*(u*(6*u-15)+10)
SUN_R = SUN_D/2/KMPX
CAM_END = AU/KMPX - SUN_R - 1000      # stop with the Sun's edge in the upper half
def frame(t):
    sc, a, b, cap = next((s for s in segs if s[1] <= t < s[2]), segs[0] if t < 1 else segs[-1])
    im = Image.new("RGB", (W, H), BG); d = ImageDraw.Draw(im)
    cam, vel = 0, 0
    if sc == "scroll":
        f = lambda q: CAM_END*ease((q-a-.9)/(b-a-1.1)); cam = f(t); vel = f(t)-f(t-1/FPS)
    if sc == "sun": cam = CAM_END
    if sc != "star":
        ln = min(500, vel*.25)
        for x, y, r, l in stars:
            yy = (y+cam*.35) % (H+500) - 250
            d.line([x, yy-ln/2, x, yy+ln/2+r], fill=(l, l, int(l*1.15)), width=r)
        if EY+cam < H+300:
            d.line([X, MY+14+cam, X, EY-30+cam], fill=(48, 56, 82), width=2)
            ball(im, X, EY+cam, EARTH_D/2/KMPX, (86, 156, 255), (30, 80, 190)); ball(im, X, MY+cam, MOON_D/2/KMPX, (225, 225, 220), (80, 80, 85))
            d = ImageDraw.Draw(im)
            d.text((X+46, EY+cam), "Earth", font=MID, fill=INK, anchor="lm"); d.text((X+46, MY+cam), "Moon", font=MID, fill=INK, anchor="lm")
            if sc == "moon": d.text((X+46, 1180), "384,400 km", font=MID, fill=DIM, anchor="lm")
    if sc == "light":
        u = ((t-start["light"]) % 2.1)/T_MOON; k = min(u, 1); y = EY-(EY-MY)*k
        if u <= 1.0:
            for j in range(60):
                yy = y+j*4
                if yy < EY-20: c = 1-j/60; d.line([X, yy, X, yy+4], fill=(int(255*c), int(225*c), int(130*c)), width=6)
            ball(im, X, y, 9, (255, 246, 205), (255, 190, 60)); d = ImageDraw.Draw(im)
        d.text((X+46, 1180), f"{k*T_MOON:.2f} s", font=BIG, fill=(255, 220, 130), anchor="lm")
    if sc in ("scroll", "sun"):
        cy = EY+cam-AU/KMPX
        if cy+SUN_R > -50:
            m = Image.new("L", (W, H)); ImageDraw.Draw(m).ellipse([W/2-SUN_R, cy-SUN_R, W/2+SUN_R, cy+SUN_R], fill=255)
            im = Image.fromarray(np.maximum(np.array(im), (np.array(m.resize((W//8, H//8)).filter(ImageFilter.GaussianBlur(9)).resize((W, H)))[..., None]*np.array([.9, .42, .08])).astype(np.uint8)))
            im.paste((255, 196, 72), (0, 0), m); d = ImageDraw.Draw(im)
        if sc == "scroll" and cam > 0:
            d.text((420, 1010), f"{cam/CAM_END*SUN_SCREENS:.0f}", font=NUM, fill=(255, 205, 100), anchor="ls")
            d.text((424, 1060), "phone screens up", font=SM, fill=DIM, anchor="ls")
        if sc == "sun": d.text((90, 330), "Sun", font=BIG, fill=(90, 48, 0), anchor="lm")
    if sc == "star":
        for x, y, r, l in stars: d.ellipse([x, y, x+r, y+r], fill=(l, l, l))
        R = 340; ey = 1130; ball(im, 620, ey, R, (52, 112, 205), (14, 38, 100)); d = ImageDraw.Draw(im)
        full = 2*R*STACK_KM/EARTH_D; h = full*ease((t-start["star"]-1)/4.2); base = ey+R
        y = base
        while y > base-h: d.rectangle([150, min(y-2, max(y-15, base-h)), 176, y-2], fill=(255, 205, 100)); y -= 15
        d.text((620, ey-22), "Earth", font=BIG, fill=INK, anchor="mm"); d.text((620, ey+42), "12,742 km wide", font=SM, fill=(205, 222, 250), anchor="mm")
        d.text((110, base+58), f"{h/full*STACK_KM:,.0f} km of phones", font=MID, fill=(255, 205, 100), anchor="lm")
        d.text((110, base+108), "if each phone is 15 cm tall", font=SM, fill=DIM, anchor="lm")
    q = min(1, (t-a)/.18+.25); col = tuple(int(BG[i]+(INK[i]-BG[i])*q) for i in range(3))
    pos = (110, 400) if sc == "star" else (150, 1130) if sc == "sun" else (380, 640)
    font = BIG
    while max(d.textlength(s, font=font) for s in cap.split("\n")) > W-60-pos[0]: font = F(font.size-2)
    d.multiline_text(pos, cap, font=font, fill=col, spacing=16)
    return im
if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as td:
        wav = os.path.join(td, "a.wav"); sf.write(wav, mix, SR)
        p = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-", "-i", wav,
            "-c:v", "libx264", "-crf", "17", "-preset", "medium", "-pix_fmt", "yuv420p", "-af", "loudnorm=I=-14:TP=-1.5", "-ar", "48000", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", OUT], stdin=subprocess.PIPE)
        for i in range(int(DUR*FPS)): p.stdin.write(frame(i/FPS).tobytes())
        p.stdin.close(); assert p.wait() == 0
    print("duration", round(DUR, 1), [(s, round(a, 1), round(b, 1)) for s, a, b, _ in segs])
