// PITWALL — recorded sound, made with ElevenLabs: menu and podium music, crowd and
// rain ambience, crashes, gravel, wheel guns, and the race engineer's voice over
// team radio. The engine stays synthesized (audio.js) because it follows the revs.
(function (PW) {
  const A = PW.Audio, UI = PW.UI;
  const SN = (PW.Snd = { buf: {}, ready: false, bus: false, loops: {}, queue: [], said: {}, speaking: false });
  const NAMES = ['crowd_loop', 'rain_loop', 'cheer', 'crash', 'bump', 'gravel', 'wheelgun', 'radio', 'menu_music', 'podium_music',
    'menu_music_2', 'menu_music_3', 'menu_music_4',
    'cm_start1', 'cm_start2', 'cm_formation', 'cm_ot1', 'cm_ot2', 'cm_ot3', 'cm_lead', 'cm_crash1', 'cm_crash2', 'cm_contact', 'cm_sc', 'cm_vsc', 'cm_red', 'cm_restart', 'cm_rain', 'cm_drying', 'cm_pit1', 'cm_pit2', 'cm_slowstop', 'cm_fastest', 'cm_lastlap', 'cm_puncture', 'cm_penalty', 'cm_win1', 'cm_win2', 'cm_fill1', 'cm_fill2', 'cm_fill3', 'cm_fill4', 'cm_fill5', 'cm_fill6',
    'eng_low', 'eng_mid', 'flyby', 'flyby2', 'overtake', 'downshift', 'launch', 'limiter', 'screech',
    'vo_box', 'vo_sc', 'vo_red', 'vo_yellow', 'vo_green', 'vo_last', 'vo_fastest', 'vo_win', 'vo_podium', 'vo_finish', 'vo_rain', 'vo_penalty', 'vo_blue', 'vo_damage',
    'vo_box2', 'vo_sc2', 'vo_win2', 'vo_podium2', 'vo_finish2', 'vo_points', 'vo_overtake', 'vo_overtake2', 'vo_lost', 'vo_pitdone', 'vo_tyres', 'vo_fuel', 'vo_puncture',
    'vo_out', 'vo_lights', 'vo_formation', 'vo_vsc', 'vo_scin', 'vo_limits', 'vo_pole', 'vo_quali', 'vo_dry', 'vo_mandatory', 'vo_wall', 'vo_fastest2', 'vo_last2'];

  // the player's driver answering the engineer
  const DR = { box: ['box', 'box2'], sc: ['sc'], red: ['red'], yellow: ['yellow'], vsc: ['vsc'], rain: ['rain'], blue: ['blue'], penalty: ['penalty', 'penalty2'], fastest: ['fastest'],
    overtake: ['overtake', 'overtake2'], lost: ['lost', 'lost2'], pitdone: ['pitdone'], tyres: ['tyres', 'tyres2'], fuel: ['fuel'], limits: ['limits'], wall: ['wall'], damage: ['damage'],
    puncture: ['puncture'], out: ['out'], win: ['win', 'win2'], podium: ['podium'], points: ['points'], finish: ['finish'], pole: ['pole'], quali: ['quali'], last: ['last'], mandatory: ['mandatory'], formation: ['formation'] };
  const DR_ALWAYS = { win: 1, podium: 1, pole: 1, out: 1, puncture: 1, penalty: 1, overtake: 1, damage: 1 };
  NAMES.push(...[...new Set([].concat(...Object.values(DR)))].map((k) => 'dr_' + k));
  // Every seat on the grid has its own driver voice (in career mode you inherit the voice of the
  // seat you take). Voices listed in RECORDED have their own clips (dr_<voice>_<key>, the 22 CORE
  // replies); the rest use the base driver recording with their own pitch and radio sound.
  // There are 13 voices for 20 seats, so seats 13-19 share a voice with a driver from another
  // team, pitched apart.
  const RECORDED = [];
  const CORE = ['box', 'sc', 'rain', 'penalty', 'fastest', 'overtake', 'lost', 'pitdone', 'tyres', 'fuel', 'limits', 'wall', 'damage', 'puncture', 'out', 'win', 'podium', 'points', 'finish', 'pole', 'quali', 'last'];
  const SEAT_VOICE = ['will', 'roger', 'george', 'callum', 'brian', 'chris', 'eric', 'harry', 'adam', 'bill', 'antoni', 'arnold', 'river', 'will', 'roger', 'george', 'callum', 'brian', 'chris', 'eric'];
  const SEAT_RATE = [1.0, 0.9, 1.08, 0.94, 1.12, 0.97, 0.88, 1.05, 1.1, 0.92, 1.03, 0.86, 0.95, 1.13, 0.89, 1.06, 0.99, 1.11, 0.91, 1.04];
  NAMES.push(...[].concat(...RECORDED.map((v) => CORE.map((k) => 'dr_' + v + '_' + k))));
  SN.driverVoice = function (seat) { // what a seat sounds like: which clips, how fast, what radio
    const i = ((seat | 0) % 20 + 20) % 20, v = SEAT_VOICE[i], own = v !== 'will' && RECORDED.includes(v);
    const rate = own ? (i >= 13 ? (i % 2 ? 0.95 : 1.05) : 1) : SEAT_RATE[i];
    return { voice: own ? v : 'will', rate, hp: 300 + ((i * 7) % 20) * 12, lp: 2800 + ((i * 11) % 20) * 50, grit: 1.4 + ((i * 3) % 10) * 0.1 };
  };

  const CODES = [].concat(...(PW.TEAMS || []).map((t) => t.drivers.map((d) => d[1])));
  const TAILS = ['lead', 'through', 'out', 'wins', 'pits', 'fastest', 'puncture', 'penalty', 'crash'];
  NAMES.push(...CODES.map((c) => 'cn_' + c), ...CODES.map((c) => 'cw_' + c), ...CODES.map((c) => 'cl_' + c), ...TAILS.map((k) => 'ct_' + k));

  // ---------------------------------------------------------------- loading
  // .mp3 files where the host serves them; otherwise one script holding them all as base64
  const b64 = (s) => { const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u.buffer; };
  // where the speech starts and ends in a clip, so a name and its ending join without a gap
  SN.edge = {};
  const edges = (b) => {
    const d = b.getChannelData(0), th = 0.025, sr = b.sampleRate; let a = 0, z = d.length - 1;
    while (a < z && Math.abs(d[a]) < th) a++;
    while (z > a && Math.abs(d[z]) < th) z--;
    return { s: Math.max(0, a / sr - 0.02), e: Math.min(b.duration, z / sr + 0.06) };
  };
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
    // one clip at a time, with a short pause between, so decoding never freezes the game; on a phone the
    // three extra menu tracks are skipped (decoded music is large: about 8 MB of memory each)
    const phone = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 820;
    const order = NAMES.filter((n) => !(phone && /^menu_music_\d/.test(n))).sort((a, b) => (/music/.test(a) ? 1 : 0) - (/music/.test(b) ? 1 : 0));
    const queue = order.reduce((pr, n) => pr.then(() => one(n)).then(() => new Promise((r) => setTimeout(r, phone ? 30 : 4))), Promise.resolve());
    SN.loading = queue.then(() => { for (const n in SN.buf) if (/^c[ntwl]_/.test(n)) SN.edge[n] = edges(SN.buf[n]); }).then(() => { SN.ready = true; SN.syncMusic(); });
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
    SN.rHP = hp; SN.rLP = lp; SN.rSH = sh; SN.rCurves = {};
    SN.cmBus = c.createGain(); SN.cmBus.connect(A.master); // the TV commentator: clean, not through the radio
    SN.duck = 1;
    SN.bus = true; SN.vols(); SN.load();
  };
  SN.vols = function () {
    if (!SN.bus) return;
    const v = A.vol, t = A.ctx.currentTime;
    SN.fx.gain.setTargetAtTime(v.fx, t, 0.05);
    SN.mus.gain.setTargetAtTime((v.music != null ? v.music : 0.6) * 0.55, t, 0.05);
    SN.vo.gain.setTargetAtTime((v.voice != null ? v.voice : 0.9) * 0.9, t, 0.05);
    SN.cmBus.gain.setTargetAtTime((v.comm != null ? v.comm : 0.85) * 0.9, t, 0.05);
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
  const reply = (key) => { // the player's driver answers, if they have a line for it and feel like talking
    if (PW.Settings && PW.Settings.get('driverRadio') === false) return null;
    const P = UI.race && UI.race.player, dv = SN.driverVoice(P ? P.id : 0);
    const v = dv.voice === 'will' ? (DR[key] || []).filter((k) => SN.buf['dr_' + k]).map((k) => 'dr_' + k)
      : CORE.includes(key) && SN.buf['dr_' + dv.voice + '_' + key] ? ['dr_' + dv.voice + '_' + key] : [];
    if (!v.length || (!DR_ALWAYS[key] && Math.random() > 0.6)) return null;
    return { dr: v[Math.floor(Math.random() * v.length)], ...dv };
  };
  SN.radioTone = function (d) { // each driver's radio sounds a little different; the engineer's is the reference
    if (!SN.rHP) return;
    const hp = d ? d.hp : 380, lp = d ? d.lp : 3400, g = d ? d.grit : 1.8, t = A.ctx.currentTime;
    SN.rHP.frequency.setValueAtTime(hp, t); SN.rLP.frequency.setValueAtTime(lp, t);
    const key = g.toFixed(1);
    if (!SN.rCurves[key]) { const cv = new Float32Array(512); for (let i = 0; i < 512; i++) { const x = (i / 511) * 2 - 1; cv[i] = Math.tanh(x * g); } SN.rCurves[key] = cv; }
    SN.rSH.curve = SN.rCurves[key];
  };
  SN.next = function () {
    if (SN.speaking || !SN.queue.length) return;
    const item = SN.queue.shift(), drv = typeof item === 'object' ? item : null;
    const v = drv ? null : pick(item), name = drv ? drv.dr : v && 'vo_' + v, b = name && SN.buf[name];
    if (!b) return SN.next();
    const ans = drv ? null : reply(item);
    if (ans) SN.queue.unshift(ans); // answers come straight after, before anything else queued
    SN.speaking = true; SN.duck = 0.45;
    SN.play('radio', drv ? 0.45 : 0.35, { to: SN.radioIn, rate: drv ? 1.12 : 1 });
    SN.radioTone(drv);
    const s = SN.play(name, drv ? 1.35 : 1.5, { to: SN.radioIn, delay: 0.12, rate: drv ? drv.rate : 1 });
    const done = () => { SN.play('radio', 0.25, { to: SN.radioIn }); SN.speaking = false; SN.duck = 1; setTimeout(() => SN.next(), ans ? 450 : 350); };
    if (s) s.onended = done; else setTimeout(done, ((b && b.duration) || 2) / (drv ? drv.rate : 1) * 1000 + 150);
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
    if (/^Lights out at/.test(text)) SN.play('launch', 0.7);
    if (kind === 'ot' && car) SN.play('overtake', 0.5 * near(race, car));
    else if (mine && (m = text.match(/^Finished P(\d+)/))) { const p = +m[1]; SN.say(p === 1 ? 'win' : p <= 3 ? 'podium' : p <= 10 ? 'points' : 'finish'); }
    else if (mine && (m = text.match(/^Qualified P(\d+)/))) SN.say(+m[1] === 1 ? 'pole' : 'quali');
    else if (mine && /^PUNCTURE/.test(text)) SN.say('puncture');
    else if (mine && /^We're out/.test(text)) SN.say('out');
    else if (mine && /^Great move!/.test(text)) { SN.say('overtake'); SN.play('overtake', 0.55); }
    else if (/got past us/.test(text) && kind === 'player') { SN.say('lost'); SN.play('overtake', 0.5, { rate: 0.95 }); }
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

  // ---------------------------------------------------------------- TV commentator
  // A second voice for the broadcast. The engineer always comes first: the commentator waits
  // until the radio is quiet, says one thing at a time, and drops lines that have gone stale.
  const CM = {
    start: ['start1', 'start2'], formation: ['formation'], ot: ['ot1', 'ot2', 'ot3'], lead: ['lead'], crash: ['crash1', 'crash2'], contact: ['contact'],
    out: ['crash2'], sc: ['sc'], vsc: ['vsc'], red: ['red'], restart: ['restart'], rain: ['rain'], drying: ['drying'], pit: ['pit1', 'pit2'], slowstop: ['slowstop'],
    fastest: ['fastest'], lastlap: ['lastlap'], puncture: ['puncture'], penalty: ['penalty'], win: ['win1', 'win2'], fill: ['fill1', 'fill2', 'fill3', 'fill4', 'fill5', 'fill6'],
  };
  const CM_COOL = { ot: 14, pit: 25, penalty: 20, contact: 15, crash: 10, fill: 40, fastest: 30 }, CM_PRI = { start: 3, win: 3, red: 3, crash: 2, sc: 2, lead: 2, lastlap: 2, restart: 2 };
  SN.cmSaid = {};
  // which named line fits each call: a full sentence where we recorded one, else the name plus an ending
  const NAMED = { lead: ['cl_', 'lead'], ot: [null, 'through'], crash: [null, 'crash'], win: ['cw_', 'wins'], pit: [null, 'pits'], fastest: [null, 'fastest'], puncture: [null, 'puncture'], penalty: [null, 'penalty'], out: [null, 'out'] };
  const named = (key, car) => {
    const N = NAMED[key], code = car && car.code; if (!N || !code) return null;
    if (N[0] && SN.buf[N[0] + code]) return [N[0] + code];
    if (SN.buf['cn_' + code] && SN.buf['ct_' + N[1]]) return ['cn_' + code, 'ct_' + N[1]];
    return null;
  };
  SN.comment = function (key, force, car) {
    if (!SN.bus || (PW.Settings && PW.Settings.get('commentary') === false)) return;
    const nm = named(key, car), useName = nm && (Math.random() < 0.75 || !CM[key]);
    const opts = useName ? [nm] : (CM[key] || []).filter((k) => SN.buf['cm_' + k]).map((k) => ['cm_' + k]); if (!opts.length) return;
    const now = A.ctx.currentTime;
    if (!force && SN.cmSaid[key] && now - SN.cmSaid[key] < (CM_COOL[key] || 12)) return;
    const pri = CM_PRI[key] || 1;
    if (SN.cmNext && SN.cmNext.pri > pri) return; // keep the more important line that's waiting
    SN.cmSaid[key] = now;
    SN.cmNext = { parts: opts[Math.floor(Math.random() * opts.length)], pri, t: now };
    SN.cmTick();
  };
  SN.cmTick = function () {
    if (!SN.cmNext || SN.cmTalking || SN.speaking) return;
    const n = SN.cmNext, now = A.ctx.currentTime; SN.cmNext = null;
    if (now - n.t > 6) return; // too late to be news
    const cam = SN.cam || 'chase', g = cam === 'tv' || cam === 'heli' || cam === 'grid' || cam === 'pitcam' ? 1.25 : cam === 'chase' ? 0.95 : 0.7;
    // play the parts back to back, each trimmed to its speech
    const c = A.ctx, gn = c.createGain(); gn.gain.value = g; gn.connect(SN.cmBus);
    let at = now + 0.02, last = null;
    for (const part of n.parts) {
      const b = SN.buf[part]; if (!b) continue;
      const E = SN.edge[part] || { s: 0, e: b.duration }, src = c.createBufferSource();
      src.buffer = b; src.connect(gn); src.start(at, E.s, E.e - E.s); at += E.e - E.s + 0.03; last = src;
    }
    if (!last) return;
    SN.cmTalking = true; SN.lastTalk = now; SN.duck = Math.min(SN.duck, 0.7);
    last.onended = () => { SN.cmTalking = false; SN.lastTalk = A.ctx.currentTime; if (!SN.speaking) SN.duck = 1; };
  };
  SN.onComment = function (race, text, kind, car) {
    let m;
    if (/^Lights out at/.test(text)) SN.comment('start');
    else if (/^Formation lap/.test(text)) SN.comment('formation');
    else if (/SAFETY CAR DEPLOYED/.test(text)) SN.comment('sc');
    else if (/VIRTUAL SAFETY CAR/.test(text)) SN.comment('vsc');
    else if (/RED FLAG/.test(text)) SN.comment('red');
    else if (/GREEN FLAG/.test(text)) SN.comment('restart');
    else if (/Rain reported|Heavy rain is falling/.test(text)) SN.comment('rain');
    else if (/^Rain has stopped/.test(text)) SN.comment('drying');
    else if (/Chequered flag!/.test(text)) SN.comment('win', true, car);
    else if (/CONTACT!/.test(text)) SN.comment('contact');
    else if (/can't avoid|is OUT — .*(Accident|Crash|Collision)/.test(text)) SN.comment('crash', false, car);
    else if (/is OUT — /.test(text)) SN.comment('out', false, car);
    else if (/has a puncture|^PUNCTURE/.test(text)) SN.comment('puncture', false, car);
    else if (/^PENALTY/.test(text)) SN.comment('penalty', false, car);
    else if (/^Fastest lap:/.test(text)) SN.comment('fastest', false, car);
    else if (kind === 'ot' && / for P1!/.test(text)) SN.comment('lead', false, car);
    else if ((m = text.match(/passes \w+ for P(\d)/)) || (/^Great move!/.test(text))) SN.comment(m && +m[1] === 1 ? 'lead' : 'ot', false, car);
    else if (/SLOW STOP/.test(text)) SN.comment('slowstop');
    else if (kind === 'pit' && /pits from P(\d+)/.test(text) && +text.match(/pits from P(\d+)/)[1] <= 5) SN.comment('pit', false, car);
  };
  if (PW.Race) {
    const baseSay = PW.Race.prototype.say;
    PW.Race.prototype.say = function (text, kind, car) { const r = baseSay.apply(this, arguments); try { SN.onSay(this, String(text), kind, car); if (live(this)) SN.onComment(this, String(text), kind, car); } catch (e) {} return r; };
  }


  // ---------------------------------------------------------------- recorded engine
  // Two steady recorded loops (fundamentals measured at 197 Hz and 244 Hz) are pitch-shifted to
  // follow the revs, always either in unison with the synth note or exactly an octave below it,
  // so the layers never clash. Three layers cover the range: low loop in unison up to ~6000 rpm,
  // the low loop an octave down to ~9000, then the higher loop an octave down to the limiter.
  const BASE = { eng_low: 197, eng_mid: 244 };
  const LAYERS = [['eng_low', 1], ['eng_low', 2], ['eng_mid', 2]];
  const smooth = (a, b, x) => { const t = PW.clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  SN.engine = function (rpm, vol, dop) {
    if (!SN.bus || !SN.buf.eng_low || !SN.buf.eng_mid) return false;
    const c = A.ctx, t = c.currentTime;
    if (!SN.eng) {
      const bus = c.createGain(), lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 4000; lp.Q.value = 0.7;
      bus.gain.value = 0; bus.connect(lp); lp.connect(A.comp || A.master);
      SN.eng = { bus, lp, layers: LAYERS.map(([n, oct]) => { const s = c.createBufferSource(), g = c.createGain(), b = SN.buf[n]; s.buffer = b; s.loop = true; s.loopStart = 0.05; s.loopEnd = b.duration - 0.05; g.gain.value = 0; s.connect(g); g.connect(bus); s.start(t, Math.random() * 2); return { s, g, n, oct }; }) };
    }
    const E = SN.eng, f = (rpm / 60) * 3 * (dop || 1), thr = A.thr != null ? A.thr : 1;
    const w3 = smooth(8500, 9500, rpm), w1 = 1 - smooth(5500, 6500, rpm), w2 = Math.max(0, 1 - w1 - w3), w = [w1, w2, w3];
    E.layers.forEach((L, i) => {
      L.s.playbackRate.setTargetAtTime(PW.clamp(f / L.oct / BASE[L.n], 0.5, 2.2), t, 0.035);
      L.g.gain.setTargetAtTime(Math.sqrt(w[i]), t, 0.05);
    });
    // gearshift: the same ignition-cut dip the synth gets
    if ((E.prev || 0) - rpm > 1400 && vol > 0.05) { E.bus.gain.cancelScheduledValues(t); E.bus.gain.setValueAtTime(vol * 0.03 * A.vol.engine, t); }
    E.prev = rpm;
    E.bus.gain.setTargetAtTime(vol * 0.34 * A.vol.engine * (0.5 + 0.5 * thr), t, 0.06);
    E.lp.frequency.setTargetAtTime(900 + 5200 * thr + rpm * 0.15, t, 0.06);
    return true;
  };
  const baseUpdate = A.update;
  A.update = function (rpm, vol, doppler, wind) {
    baseUpdate.apply(this, arguments);
    if (!A.ctx || A.muted) return;
    SN.vol = vol;
    // with the recordings playing, the synth stays underneath for exact pitch and bite
    if (SN.engine(rpm, vol, doppler) && A.eng) A.eng.gain.setTargetAtTime(vol * (0.13 + 0.12 * A.thr) * A.vol.engine * 0.45, A.ctx.currentTime, 0.06);
  };
  // a recorded tyre screech layered on the synth squeal
  const baseExtra = A.extra;
  A.extra = function (thr, slide, kerb, vol) { baseExtra.apply(this, arguments); if (SN.bus && SN.buf.screech) SN.level('screech', SN.fx, PW.clamp(slide * slide * 0.7 * vol, 0, 0.6), 0.06); };

  // the synth cheer becomes a real crowd when it's loaded
  const baseCheer = A.cheer;
  A.cheer = function (dur = 3, gain = 0.35) { if (SN.buf.cheer && SN.bus) SN.play('cheer', PW.clamp(gain * 2.4, 0.2, 1)); else baseCheer.call(this, dur, gain); };

  // ---------------------------------------------------------------- per frame
  SN.frame = function () {
    if (!SN.bus) return;
    SN.syncMusic();
    const race = UI.race, on = live(race) && !UI.paused && !UI.photo && !(race && race.over && race.chequered && UI.resultsShown);
    const cam = SN.cam || 'chase', inside = cam === 'cockpit' || cam === 'onboard' || cam === 'helmet';
    const rain = on && race.wx ? race.wx.rain : 0;
    SN.level('crowd_loop', SN.amb, on ? (inside ? 0.25 : 0.55) * SN.duck : 0, 0.6);
    SN.level('rain_loop', SN.amb, on ? PW.clamp(rain * 1.4, 0, 1) * (inside ? 0.6 : 1) : 0, 0.8);
    if (!on) { SN.level('limiter', SN.fx, 0, 0.1); SN.level('screech', SN.fx, 0, 0.1); }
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
    // pass-bys: the car on screen sweeping past a trackside camera
    if (SN.res && (SN.cam === 'tv' || SN.cam === 'grid' || SN.cam === 'pitcam')) {
      const d = SN.res.camDist, sp = SN.res.focus ? SN.res.focus.speed || 0 : 0;
      if (SN.lastD != null && d > SN.lastD && SN.lastD < 32 && sp > 35 && !SN.passed) { SN.passed = true; SN.play(Math.random() < 0.5 ? 'flyby' : 'flyby2', PW.clamp(sp / 80, 0.4, 1) * (SN.lastD < 15 ? 1 : 0.7)); }
      if (d > 60) SN.passed = false;
      SN.lastD = d;
    } else SN.lastD = null;
    // big braking from speed: downshifts with pops
    if (P.manual && PW.Drive && PW.Drive.input && PW.Drive.input.brk > 0.7 && (P.speed || 0) > 50 && (!SN.dsT || A.ctx.currentTime - SN.dsT > 3)) { SN.dsT = A.ctx.currentTime; SN.play('downshift', inside ? 0.75 : 0.55); }
    // pit lane speed limiter
    const fl = (PW.View3D && race.cars.find((c) => c.id === PW.View3D.focusId)) || P;
    SN.level('limiter', SN.fx, fl && fl.state === 'pit' && fl.pit && fl.pit.phase !== 'stop' && (fl.speed || 0) > 2 ? 0.45 * (SN.vol != null ? SN.vol : 0.8) : 0, 0.15);
    // wheel guns when the car on screen stops in its box
    const f = (PW.View3D && race.cars.find((c) => c.id === PW.View3D.focusId)) || P;
    const stopping = f && f.state === 'pit' && f.pit && f.pit.phase === 'stop';
    if (stopping && SN.gunFor !== f.pit) { SN.gunFor = f.pit; SN.play('wheelgun', inside ? 0.6 : 0.9); setTimeout(() => SN.play('wheelgun', 0.5, { rate: 1.06 }), 700); }
    // commentary: deliver waiting lines, call the last lap, and fill quiet spells
    SN.cmTick();
    if (race.leaderLap != null && race.laps > 1 && race.leaderLap + 1 === race.laps && SN.cmLastFor !== race && !race.cfg.timeTrial) { SN.cmLastFor = race; SN.comment('lastlap'); }
    const nowT = A.ctx.currentTime;
    if (SN.lastTalk == null || SN.cmRace !== race) { SN.lastTalk = nowT; SN.cmRace = race; }
    if (race.flag === 'green' && !race.chequered && !race.cfg.timeTrial && nowT - SN.lastTalk > 28 && Math.random() < 0.01) SN.comment('fill');
    // last lap call
    if (P.state === 'run' && !race.cfg.timeTrial && race.laps > 1 && P.lap + 1 === race.laps && SN.lastFor !== race) { SN.lastFor = race; SN.say('last'); }
  };
  if (PW.View3D && PW.View3D.render) { const baseRender = PW.View3D.render; PW.View3D.render = function () { const r = baseRender.apply(this, arguments); if (r && r.cam) { SN.cam = r.cam; SN.res = r; } return r; }; }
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
