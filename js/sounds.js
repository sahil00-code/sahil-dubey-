// PITWALL — recorded sound, made with ElevenLabs: menu and podium music, crowd and
// rain ambience, crashes, gravel, wheel guns, and the race engineer's voice over
// team radio. The engine stays synthesized (audio.js) because it follows the revs.
(function (PW) {
  const A = PW.Audio, UI = PW.UI;
  const SN = (PW.Snd = { buf: {}, ready: false, bus: false, loops: {}, queue: [], said: {}, speaking: false });
  const NAMES = ['crowd_loop', 'rain_loop', 'cheer', 'crash', 'bump', 'gravel', 'wheelgun', 'radio', 'menu_music', 'podium_music',
    'menu_music_2', 'menu_music_3', 'menu_music_4',
    'vo_box', 'vo_sc', 'vo_red', 'vo_yellow', 'vo_green', 'vo_last', 'vo_fastest', 'vo_win', 'vo_podium', 'vo_finish', 'vo_rain', 'vo_penalty', 'vo_blue', 'vo_damage',
    'vo_box2', 'vo_sc2', 'vo_win2', 'vo_podium2', 'vo_finish2', 'vo_points', 'vo_overtake', 'vo_overtake2', 'vo_lost', 'vo_pitdone', 'vo_tyres', 'vo_fuel', 'vo_puncture',
    'vo_out', 'vo_lights', 'vo_formation', 'vo_vsc', 'vo_scin', 'vo_limits', 'vo_pole', 'vo_quali', 'vo_dry', 'vo_mandatory', 'vo_wall', 'vo_fastest2', 'vo_last2'];

  // ---------------------------------------------------------------- loading
  // .mp3 files where the host serves them; otherwise one script holding them all as base64
  const b64 = (s) => { const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u.buffer; };
  const decode = (ab) => new Promise((res, rej) => A.ctx.decodeAudioData(ab, res, rej));
  const fromPack = () => SN.packP || (SN.packP = new Promise((res) => {
    if (window.PW_SOUNDS) return res(window.PW_SOUNDS);
    const s = document.createElement('script'); s.src = 'sounds/pack.js'; s.async = true;
    s.onload = () => res(window.PW_SOUNDS || null); s.onerror = () => res(null); document.head.appendChild(s);
  }));
  SN.load = function () {
    if (SN.loading) return SN.loading;
    const one = (n) => fetch('sounds/' + n + '.mp3').then((r) => (r.ok && /audio|mpeg|octet/.test(r.headers.get('content-type') || 'audio') ? r.arrayBuffer() : Promise.reject(0)))
      .then(decode).catch(() => fromPack().then((p) => (p && p[n] ? decode(b64(p[n])) : null))).then((b) => { if (b) SN.buf[n] = b; }).catch(() => {});
    SN.loading = Promise.all(NAMES.map(one)).then(() => { SN.ready = true; SN.syncMusic(); });
    return SN.loading;
  };

  // ---------------------------------------------------------------- mixer
  SN.setup = function () {
    if (SN.bus || !A.ctx) return;
    const c = A.ctx;
    SN.fx = c.createGain(); SN.fx.connect(A.master);
    SN.amb = c.createGain(); SN.amb.connect(SN.fx);
    SN.mus = c.createGain(); SN.mus.connect(A.master);
    // team radio: a narrow, slightly crunchy band
    SN.vo = c.createGain(); SN.vo.connect(A.master);
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 380;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3400;
    const sh = c.createWaveShaper(), cv = new Float32Array(512); for (let i = 0; i < 512; i++) { const x = (i / 511) * 2 - 1; cv[i] = Math.tanh(x * 1.8); } sh.curve = cv;
    SN.radioIn = c.createGain(); SN.radioIn.gain.value = 1.6; SN.radioIn.connect(hp); hp.connect(sh); sh.connect(lp); lp.connect(SN.vo);
    SN.duck = 1;
    SN.bus = true; SN.vols(); SN.load();
  };
  SN.vols = function () {
    if (!SN.bus) return;
    const v = A.vol, t = A.ctx.currentTime;
    SN.fx.gain.setTargetAtTime(v.fx, t, 0.05);
    SN.mus.gain.setTargetAtTime((v.music != null ? v.music : 0.6) * 0.55, t, 0.05);
    SN.vo.gain.setTargetAtTime((v.voice != null ? v.voice : 0.9) * 0.9, t, 0.05);
  };
  const baseInit = A.init;
  A.init = function () { baseInit.apply(this, arguments); SN.setup(); };

  SN.play = function (name, gain = 1, opt = {}) {
    if (!SN.bus || !SN.buf[name] || A.muted) return null;
    const c = A.ctx, s = c.createBufferSource(), g = c.createGain();
    s.buffer = SN.buf[name]; s.playbackRate.value = opt.rate || 1;
    g.gain.value = gain; s.connect(g); g.connect(opt.to || SN.fx); s.start(c.currentTime + (opt.delay || 0));
    return s;
  };
  // looping beds whose level is steered every frame
  SN.loop = function (name, to) {
    if (SN.loops[name] || !SN.buf[name]) return SN.loops[name];
    const c = A.ctx, s = c.createBufferSource(), g = c.createGain(), b = SN.buf[name];
    s.buffer = b; s.loop = true; s.loopStart = 0.03; s.loopEnd = b.duration - 0.05; // skip the mp3 encoder padding
    g.gain.value = 0; s.connect(g); g.connect(to); s.start();
    return (SN.loops[name] = { s, g, v: 0 });
  };
  SN.level = function (name, to, v, tc = 0.4) {
    const L = v > 0.001 ? SN.loop(name, to) : SN.loops[name];
    if (!L || Math.abs(L.v - v) < 0.003) return;
    L.v = v; L.g.gain.setTargetAtTime(v, A.ctx.currentTime, tc);
  };

  // ---------------------------------------------------------------- music
  // the menu plays a playlist of clips, each crossfading into the next (gains even out their loudness)
  const TRACKS = [['menu_music', 1], ['menu_music_2', 0.68], ['menu_music_3', 0.7], ['menu_music_4', 0.88]], XF = 3;
  const fadeOut = (t, tc = 0.8) => { if (!t) return; const now = A.ctx.currentTime; t.g.gain.cancelScheduledValues(now); t.g.gain.setTargetAtTime(0, now, tc); try { t.src.stop(now + tc * 5); } catch (e) {} };
  SN.nextTrack = function () {
    const have = TRACKS.filter(([n]) => SN.buf[n]); if (!have.length) return;
    let i = SN.mt ? (SN.mt.i + 1) % have.length : Math.floor(Math.random() * have.length);
    const [n, gain] = have[i], c = A.ctx, now = c.currentTime, src = c.createBufferSource(), g = c.createGain();
    src.buffer = SN.buf[n]; g.gain.setValueAtTime(0.0001, now); g.gain.linearRampToValueAtTime(gain, now + (SN.mt ? XF : 1.5));
    src.connect(g); g.connect(SN.mus); src.start(now);
    fadeOut(SN.mt, XF / 3);
    SN.mt = { src, g, i, end: now + SN.buf[n].duration - 0.1 };
  };
  SN.stopMusic = function () { fadeOut(SN.mt, 0.35); SN.mt = null; };
  SN.syncMusic = function () {
    if (!SN.bus || !SN.ready) return;
    const menu = !!(UI.inMenu || (UI.cfg && UI.cfg.attract));
    if (menu && !A.muted) { if (!SN.mt || A.ctx.currentTime > SN.mt.end - XF) SN.nextTrack(); }
    else if (SN.mt) SN.stopMusic();
  };
  SN.podium = function () {
    SN.stopMusic();
    if (SN.podiumSrc) try { SN.podiumSrc.stop(); } catch (e) {}
    SN.podiumSrc = SN.play('podium_music', 1, { to: SN.mus });
  };

  // ---------------------------------------------------------------- race engineer
  const COOL = { box: 20, sc: 30, red: 30, yellow: 25, green: 20, rain: 60, penalty: 10, blue: 25, damage: 15, fastest: 30, overtake: 10, lost: 12, limits: 25, wall: 12, tyres: 60, fuel: 60, mandatory: 60, vsc: 30, scin: 30, dry: 60 };
  const VARIANTS = { box: ['box', 'box2'], sc: ['sc', 'sc2'], win: ['win', 'win2'], podium: ['podium', 'podium2'], finish: ['finish', 'finish2'], overtake: ['overtake', 'overtake2'], fastest: ['fastest', 'fastest2'], last: ['last', 'last2'] };
  const pick = (key) => { const v = (VARIANTS[key] || [key]).filter((k) => SN.buf['vo_' + k]); return v.length ? v[Math.floor(Math.random() * v.length)] : null; };
  SN.say = function (key) {
    if (!SN.bus || !pick(key) || (PW.Settings && PW.Settings.get('engineerVoice') === false)) return;
    const now = A.ctx.currentTime;
    if (SN.said[key] && now - SN.said[key] < (COOL[key] || 8)) return;
    SN.said[key] = now;
    if (SN.queue.length < 2) SN.queue.push(key);
    SN.next();
  };
  SN.next = function () {
    if (SN.speaking || !SN.queue.length) return;
    const key = pick(SN.queue.shift()), b = key && SN.buf['vo_' + key];
    if (!key) return SN.next();
    SN.speaking = true; SN.duck = 0.45;
    SN.play('radio', 0.35, { to: SN.radioIn });
    const s = SN.play('vo_' + key, 1.5, { to: SN.radioIn, delay: 0.12 });
    const done = () => { SN.play('radio', 0.25, { to: SN.radioIn }); SN.speaking = false; SN.duck = 1; setTimeout(() => SN.next(), 350); };
    if (s) s.onended = done; else setTimeout(done, ((b && b.duration) || 2) * 1000 + 150);
  };

  // what race control and the pit wall say decides what you hear
  const live = (race) => race && race === UI.race && !UI.inMenu && !(race.cfg && race.cfg.attract);
  const near = (race, car) => { // 0..1 by how close a car is to the one on screen
    const f = (PW.View3D && PW.View3D.focusId != null && race.cars.find((c) => c.id === PW.View3D.focusId)) || race.player;
    if (!f || !car) return 0.5;
    const d = Math.abs(PW.mod(car.dist - f.dist + race.track.L / 2, race.track.L) - race.track.L / 2);
    return PW.clamp(1 - d / 400, 0.08, 1);
  };
  SN.onSay = function (race, text, kind, car) {
    if (!live(race)) return;
    const mine = !!(car && race.player && car === race.player);
    let m;
    if (/SAFETY CAR DEPLOYED/.test(text)) SN.say('sc');
    else if (/RED FLAG/.test(text)) SN.say('red');
    else if (/Double yellow/.test(text)) SN.say('yellow');
    else if (/GREEN FLAG|Green flag/.test(text)) SN.say('green');
    else if (/Rain reported|Heavy rain is falling/.test(text)) SN.say('rain');
    else if (/^Blue flags/.test(text)) SN.say('blue');
    else if (mine && /^PENALTY/.test(text)) SN.say('penalty');
    else if (mine && /Fastest lap:/.test(text)) SN.say('fastest');
    else if (/VIRTUAL SAFETY CAR/.test(text)) SN.say('vsc');
    else if (/^Safety car in this lap/.test(text)) SN.say('scin');
    else if (/^Rain has stopped/.test(text)) SN.say('dry');
    else if (/^Formation lap/.test(text) && race.cfg.drive) SN.say('formation');
    else if (/^Lights out at/.test(text) && race.cfg.drive) SN.say('lights');
    else if (mine && (m = text.match(/^Finished P(\d+)/))) { const p = +m[1]; SN.say(p === 1 ? 'win' : p <= 3 ? 'podium' : p <= 10 ? 'points' : 'finish'); }
    else if (mine && (m = text.match(/^Qualified P(\d+)/))) SN.say(+m[1] === 1 ? 'pole' : 'quali');
    else if (mine && /^PUNCTURE/.test(text)) SN.say('puncture');
    else if (mine && /^We're out/.test(text)) SN.say('out');
    else if (mine && /^Great move!/.test(text)) SN.say('overtake');
    else if (/got past us/.test(text) && kind === 'player') SN.say('lost');
    else if (mine && /^Pit stop done/.test(text)) SN.say('pitdone');
    else if (mine && /^Tyres are really going off/.test(text)) SN.say('tyres');
    else if (mine && /^Fuel is critical/.test(text)) SN.say('fuel');
    else if (mine && /^Track limits warning/.test(text)) SN.say('limits');
    else if (mine && /^Touched the wall/.test(text)) SN.say('wall');
    else if (mine && /mandatory stop/.test(text)) SN.say('mandatory');
    else if (mine && /damage|Big hit/.test(text)) SN.say('damage');
    else if (kind === 'player' && /box,? box|box this lap/i.test(text) && !/safety car/i.test(text)) SN.say('box');
    // crashes elsewhere on track, as loud as they are close
    if (/CONTACT!|can't avoid|is OUT — (Accident|Crash|Collision)/.test(text) && !mine) SN.play('crash', 0.9 * near(race, car) ** 1.5);
  };
  if (PW.Race) {
    const baseSay = PW.Race.prototype.say;
    PW.Race.prototype.say = function (text, kind, car) { const r = baseSay.apply(this, arguments); try { SN.onSay(this, String(text), kind, car); } catch (e) {} return r; };
  }

  // the synth cheer becomes a real crowd when it's loaded
  const baseCheer = A.cheer;
  A.cheer = function (dur = 3, gain = 0.35) { if (SN.buf.cheer && SN.bus) SN.play('cheer', PW.clamp(gain * 2.4, 0.2, 1)); else baseCheer.call(this, dur, gain); };

  // ---------------------------------------------------------------- per frame
  SN.frame = function () {
    if (!SN.bus) return;
    SN.syncMusic();
    const race = UI.race, on = live(race) && !UI.paused && !UI.photo && !(race && race.over && race.chequered && UI.resultsShown);
    const cam = SN.cam || 'chase', inside = cam === 'cockpit' || cam === 'onboard';
    const rain = on && race.wx ? race.wx.rain : 0;
    SN.level('crowd_loop', SN.amb, on ? (inside ? 0.25 : 0.55) * SN.duck : 0, 0.6);
    SN.level('rain_loop', SN.amb, on ? PW.clamp(rain * 1.4, 0, 1) * (inside ? 0.6 : 1) : 0, 0.8);
    if (!on || !race.player) return;
    const P = race.player, H = PW.Drive && PW.Drive.hud;
    // your own hits: a crunch for a touch, a full crash for a big one
    if (H && P.manual) {
      const imp = H.impact || 0;
      if (imp > (SN.lastImp || 0) + 0.15 && (!SN.hitT || A.ctx.currentTime - SN.hitT > 0.5)) { SN.hitT = A.ctx.currentTime; SN.play(imp > 0.55 ? 'crash' : 'bump', PW.clamp(0.4 + imp, 0.4, 1)); }
      SN.lastImp = imp;
      const v = P.speed || 0, lat = Math.abs(P.dlat || 0);
      if (lat > 10.4 && v > 14 && (!SN.gravT || A.ctx.currentTime - SN.gravT > 1.6)) { SN.gravT = A.ctx.currentTime; SN.play('gravel', PW.clamp(v / 50, 0.3, 0.9), { rate: 0.9 + Math.random() * 0.2 }); }
    }
    // wheel guns when the car on screen stops in its box
    const f = (PW.View3D && race.cars.find((c) => c.id === PW.View3D.focusId)) || P;
    const stopping = f && f.state === 'pit' && f.pit && f.pit.phase === 'stop';
    if (stopping && SN.gunFor !== f.pit) { SN.gunFor = f.pit; SN.play('wheelgun', inside ? 0.6 : 0.9); setTimeout(() => SN.play('wheelgun', 0.5, { rate: 1.06 }), 700); }
    // last lap call
    if (P.state === 'run' && !race.cfg.timeTrial && race.laps > 1 && P.lap + 1 === race.laps && SN.lastFor !== race) { SN.lastFor = race; SN.say('last'); }
  };
  if (PW.View3D && PW.View3D.render) { const baseRender = PW.View3D.render; PW.View3D.render = function () { const r = baseRender.apply(this, arguments); if (r && r.cam) SN.cam = r.cam; return r; }; }
  const baseFrame = UI.frame;
  UI.frame = function (dt, ts) { baseFrame.call(this, dt, ts); try { SN.frame(); } catch (e) {} };

  // results screen: podium music
  const baseResults = UI.showResults;
  UI.showResults = function () { const r = baseResults.apply(this, arguments); this.resultsShown = true; try { if (A.ctx) SN.podium(); } catch (e) {} return r; };
  const baseLeave = UI.leaveRace;
  UI.leaveRace = function () {
    baseLeave.apply(this, arguments); this.resultsShown = false;
    if (SN.podiumSrc) { try { SN.podiumSrc.stop(A.ctx.currentTime + 0.4); } catch (e) {} SN.podiumSrc = null; }
    SN.queue.length = 0;
  };
})(window.PW);
