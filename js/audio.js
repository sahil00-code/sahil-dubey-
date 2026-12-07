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
      // engine: a V6 at its firing frequency. Detuned saws + a sub-octave square + harmonics, through a
      // saturating waveshaper (the rasp) and a throttle-driven low-pass (bright on power, muffled on overrun)
      A.eng = ctx.createGain(); A.eng.gain.value = 0;
      A.filt = ctx.createBiquadFilter(); A.filt.type = 'lowpass'; A.filt.frequency.value = 1200; A.filt.Q.value = 2.5;
      A.shape = ctx.createWaveShaper();
      const curve = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = (i / 1023) * 2 - 1; curve[i] = Math.tanh(x * 2.6) * 0.9; }
      A.shape.curve = curve; A.shape.oversample = '2x';
      A.pre = ctx.createGain(); A.pre.gain.value = 0.7;
      A.pre.connect(A.shape); A.shape.connect(A.filt); A.filt.connect(A.eng); A.eng.connect(comp);
      A.oscs = [['sawtooth', 1, 0.42], ['sawtooth', 1.006, 0.34], ['square', 0.5, 0.3], ['sine', 2, 0.22], ['triangle', 3.01, 0.08]].map(([type, mul, g]) => {
        const o = ctx.createOscillator(), gg = ctx.createGain();
        o.type = type; o.frequency.value = 200; gg.gain.value = g;
        o.connect(gg); gg.connect(A.pre); o.start();
        return { o, mul };
      });
      // turbo and electric-motor whine: thin, high and rising with the revs
      A.whine = ctx.createOscillator(); A.whine.type = 'sine'; A.wg = ctx.createGain(); A.wg.gain.value = 0;
      A.whine.connect(A.wg); A.wg.connect(comp); A.whine.start();
      // noise bed (wind / tyres / crowd)
      const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      A.noiseBuf = buf;
      const n = ctx.createBufferSource(); n.buffer = buf; n.loop = true;
      A.nf = ctx.createBiquadFilter(); A.nf.type = 'bandpass'; A.nf.frequency.value = 500; A.nf.Q.value = 0.6;
      A.ng = ctx.createGain(); A.ng.gain.value = 0;
      n.connect(A.nf); A.nf.connect(A.ng); A.ng.connect(comp); n.start();
      // tyre squeal (a narrow band of noise, wobbling) and kerb rumble (a low square buzz)
      const n2 = ctx.createBufferSource(); n2.buffer = buf; n2.loop = true;
      A.sq = ctx.createBiquadFilter(); A.sq.type = 'bandpass'; A.sq.frequency.value = 2100; A.sq.Q.value = 9;
      A.sqg = ctx.createGain(); A.sqg.gain.value = 0; n2.connect(A.sq); A.sq.connect(A.sqg); A.sqg.connect(comp); n2.start();
      A.rum = ctx.createOscillator(); A.rum.type = 'square'; A.rum.frequency.value = 34;
      const rf = ctx.createBiquadFilter(); rf.type = 'lowpass'; rf.frequency.value = 180;
      A.rumg = ctx.createGain(); A.rumg.gain.value = 0; A.rum.connect(rf); rf.connect(A.rumg); A.rumg.connect(comp); A.rum.start();
      A.comp = comp;
    } catch (e) { A.ok = false; }
  };

  A.setMuted = function (m) {
    A.muted = m;
    if (A.master) A.master.gain.setTargetAtTime(m ? 0 : 0.55 * A.vol.master, A.ctx.currentTime, 0.05);
  };

  // rpm: engine revs; vol: 0..1; doppler: pitch factor; wind: 0..1
  A.thr = 1; A.lastRpm = 0;
  A.update = function (rpm, vol, doppler, wind) {
    if (!A.ctx || A.muted) return;
    const t = A.ctx.currentTime, f = (rpm / 60) * 3 * doppler; // V6: three firing pulses per revolution
    // gearshift: the revs fall sharply, so a 60 ms ignition cut and a pop
    if (A.lastRpm - rpm > 1400 && vol > 0.05) { A.eng.gain.cancelScheduledValues(t); A.eng.gain.setValueAtTime(vol * 0.05 * A.vol.engine, t); A.pop(0.5); }
    A.lastRpm = rpm;
    for (const { o, mul } of A.oscs) o.frequency.setTargetAtTime(f * mul, t, 0.035);
    const on = A.thr;
    A.filt.frequency.setTargetAtTime(380 + rpm * (0.09 + 0.16 * on), t, 0.05);
    A.pre.gain.setTargetAtTime(0.45 + 0.55 * on, t, 0.06);
    A.eng.gain.setTargetAtTime(vol * (0.13 + 0.12 * on) * A.vol.engine, t, 0.06);
    A.whine.frequency.setTargetAtTime(1600 + rpm * 0.32 * doppler, t, 0.05);
    A.wg.gain.setTargetAtTime(vol * 0.012 * (0.4 + on) * A.vol.engine * (rpm > 7000 ? 1 : 0.4), t, 0.08);
    // lifting at high revs: crackles from the exhaust
    if (on < 0.2 && rpm > 8500 && vol > 0.1 && Math.random() < 0.18) A.pop(0.25 + Math.random() * 0.3);
    A.ng.gain.setTargetAtTime(wind * 0.08, t, 0.1);
    A.nf.frequency.setTargetAtTime(300 + wind * 900, t, 0.1);
  };

  // extra driving sounds: throttle (0..1), tyre slide (0..1), kerb (0/1)
  A.extra = function (thr, slide, kerb, vol) {
    if (!A.ctx || A.muted || !A.sqg) return;
    const t = A.ctx.currentTime; A.thr = thr;
    A.sqg.gain.setTargetAtTime(slide * slide * 0.12 * vol * A.vol.fx, t, 0.05);
    A.sq.frequency.setTargetAtTime(1900 + Math.sin(t * 23) * 250, t, 0.02);
    A.rumg.gain.setTargetAtTime(kerb * 0.16 * vol * A.vol.fx, t, 0.03);
  };
  // a short exhaust pop / crackle
  A.pop = function (gain = 0.4) {
    if (!A.ctx || A.muted) return;
    const t = A.ctx.currentTime, s = A.ctx.createBufferSource(), f = A.ctx.createBiquadFilter(), g = A.ctx.createGain();
    s.buffer = A.noiseBuf; s.playbackRate.value = 0.6 + Math.random() * 0.5;
    f.type = 'bandpass'; f.frequency.value = 500 + Math.random() * 700; f.Q.value = 1.2;
    g.gain.setValueAtTime(Math.max(0.0011, gain * 0.35 * A.vol.engine), t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.06 + Math.random() * 0.05);
    s.connect(f); f.connect(g); g.connect(A.master); s.start(t, Math.random() * 1.5); s.stop(t + 0.14);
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
