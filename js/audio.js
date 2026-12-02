// PITWALL — synthesized sound: engine note (RPM-driven, with Doppler on TV
// cameras), wind/tyre rumble, start-light beeps and crowd cheers.
(function (PW) {
  const A = (PW.Audio = { ctx: null, muted: false, vol: { master: 0.8, engine: 0.8, fx: 0.8 }, ok: !!(window.AudioContext || window.webkitAudioContext) });

  A.init = function () {
    if (!A.ok || A.ctx) { if (A.ctx && A.ctx.state === 'suspended') A.ctx.resume(); return; }
    try {
      const ctx = (A.ctx = new (window.AudioContext || window.webkitAudioContext)());
      A.master = ctx.createGain(); A.master.gain.value = A.muted ? 0 : 0.55 * A.vol.master; A.master.connect(ctx.destination);
      const comp = ctx.createDynamicsCompressor(); comp.connect(A.master);
      // engine: three detuned oscillators -> lowpass -> gain
      A.eng = ctx.createGain(); A.eng.gain.value = 0;
      A.filt = ctx.createBiquadFilter(); A.filt.type = 'lowpass'; A.filt.frequency.value = 1200; A.filt.Q.value = 4;
      A.filt.connect(A.eng); A.eng.connect(comp);
      A.oscs = [['sawtooth', 1, 0.5], ['square', 0.5, 0.35], ['sawtooth', 2.01, 0.18]].map(([type, mul, g]) => {
        const o = ctx.createOscillator(), gg = ctx.createGain();
        o.type = type; o.frequency.value = 200; gg.gain.value = g;
        o.connect(gg); gg.connect(A.filt); o.start();
        return { o, mul };
      });
      // noise bed (wind / tyres / crowd)
      const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      A.noiseBuf = buf;
      const n = ctx.createBufferSource(); n.buffer = buf; n.loop = true;
      A.nf = ctx.createBiquadFilter(); A.nf.type = 'bandpass'; A.nf.frequency.value = 500; A.nf.Q.value = 0.6;
      A.ng = ctx.createGain(); A.ng.gain.value = 0;
      n.connect(A.nf); A.nf.connect(A.ng); A.ng.connect(comp); n.start();
      A.comp = comp;
    } catch (e) { A.ok = false; }
  };

  A.setMuted = function (m) {
    A.muted = m;
    if (A.master) A.master.gain.setTargetAtTime(m ? 0 : 0.55 * A.vol.master, A.ctx.currentTime, 0.05);
  };

  // rpm: engine revs; vol: 0..1; doppler: pitch factor; wind: 0..1
  A.update = function (rpm, vol, doppler, wind) {
    if (!A.ctx || A.muted) return;
    const t = A.ctx.currentTime, f = (rpm / 60) * 1.5 * doppler;
    for (const { o, mul } of A.oscs) o.frequency.setTargetAtTime(f * mul, t, 0.04);
    A.filt.frequency.setTargetAtTime(500 + rpm * 0.18, t, 0.05);
    A.eng.gain.setTargetAtTime(vol * 0.22 * A.vol.engine, t, 0.08);
    A.ng.gain.setTargetAtTime(wind * 0.08, t, 0.1);
    A.nf.frequency.setTargetAtTime(300 + wind * 900, t, 0.1);
  };

  A.beep = function (freq = 880, dur = 0.18, gain = 0.25) {
    if (!A.ctx || A.muted) return;
    const o = A.ctx.createOscillator(), g = A.ctx.createGain(), t = A.ctx.currentTime;
    o.type = 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(Math.max(0.0011, gain * A.vol.fx), t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(A.master); o.start(t); o.stop(t + dur + 0.02);
  };

  A.thunder = function () {
    if (!A.ctx || A.muted) return;
    const t = A.ctx.currentTime, s = A.ctx.createBufferSource(), f = A.ctx.createBiquadFilter(), g = A.ctx.createGain();
    s.buffer = A.noiseBuf; s.loop = true; s.playbackRate.value = 0.5;
    f.type = 'lowpass'; f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(90, t + 2.5);
    const k = Math.max(0.01, A.vol.fx); g.gain.setValueAtTime(0.001, t); g.gain.exponentialRampToValueAtTime(0.9 * k, t + 0.08); g.gain.exponentialRampToValueAtTime(0.35 * k, t + 0.6);
    g.gain.exponentialRampToValueAtTime(0.5 * k, t + 0.9); g.gain.exponentialRampToValueAtTime(0.001, t + 3.6);
    s.connect(f); f.connect(g); g.connect(A.master); s.start(t); s.stop(t + 3.7);
  };

  A.cheer = function (dur = 3, gain = 0.35) {
    if (!A.ctx || A.muted) return;
    const s = A.ctx.createBufferSource(), f = A.ctx.createBiquadFilter(), g = A.ctx.createGain(), t = A.ctx.currentTime;
    s.buffer = A.noiseBuf; s.loop = true;
    f.type = 'bandpass'; f.frequency.value = 1400; f.Q.value = 0.5;
    g.gain.setValueAtTime(0.001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0011, gain * A.vol.fx), t + 0.4); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(A.master); s.start(t); s.stop(t + dur + 0.1);
  };
})(window.PW);
