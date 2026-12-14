// PITWALL — more of what a full mobile racing game has: tilt steering, a free
// practice session, the formation lap, blue flags for lapped cars, red-flag
// display, and housekeeping for the rear-view mirror.
(function (PW) {
  const UI = PW.UI, $ = (id) => document.getElementById(id);

  // ================================================================ tilt steering
  const TL = (PW.Tilt = { on: false, raw: null, zero: 0, ok: false, asked: false });
  const angleOf = (e) => { // steering angle whichever way the phone is held
    const o = (screen.orientation && screen.orientation.angle) || window.orientation || 0;
    if (o === 90) return e.beta;
    if (o === -90 || o === 270) return -e.beta;
    return e.gamma;
  };
  window.addEventListener('deviceorientation', (e) => { if (e.beta == null || e.gamma == null) return; TL.raw = angleOf(e); TL.ok = true; });
  TL.enable = function () { // must run inside a tap on iOS
    TL.asked = true;
    try {
      if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
        DeviceOrientationEvent.requestPermission().then((r) => { TL.on = r === 'granted'; }).catch(() => { TL.on = false; });
      } else TL.on = true;
    } catch (e) { TL.on = false; }
  };
  TL.center = function () { if (TL.raw != null) TL.zero = TL.raw; };
  TL.value = function () {
    if (!TL.on || !TL.ok || TL.raw == null || PW.Settings.get('control') !== 'tilt') return null;
    return PW.clamp((TL.raw - TL.zero) / (PW.Settings.get('tiltSens') || 22), -1, 1);
  };
  // picking Tilt in Options is a tap, so ask for motion access right there
  document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('[data-k="control"][data-v="tilt"]'); if (b) TL.enable(); }, true);
  const baseRead = PW.Drive.readInput;
  PW.Drive.readInput = function (dt) {
    baseRead.call(this, dt);
    const t = TL.value(), I = PW.Drive.input, k = PW.Drive.keys;
    if (t == null || k.ArrowLeft || k.ArrowRight || k.KeyA || k.KeyD) return;
    I.steer += (t - I.steer) * Math.min(1, dt * 12); // analog, lightly smoothed
    I.hasSteer = Math.abs(t) > 0.06;
  };
  const baseCtl = UI.applyControlMode;
  UI.applyControlMode = function () {
    baseCtl.call(this);
    const tilt = !!(this.cfg && this.cfg.drive && PW.Settings.get('control') === 'tilt');
    if (tilt) { $('touchpad').classList.remove('hidden'); document.body.classList.add('touch-drive'); if (!TL.asked) TL.enable(); }
    document.body.classList.toggle('tilt-drive', tilt);
  };

  // ================================================================ free practice
  const wantsPractice = (cfg) => cfg.mode === 'drive' && !cfg.challenge && PW.Settings.get('practice') && !cfg.timeTrial && cfg.event !== 'tt' && !cfg.practiceDone && !cfg.qualiDone && !cfg.mp && !cfg.attract && !cfg.practiceSession;
  const baseStart = UI.start;
  UI.start = function (cfg) {
    if (cfg.practiceOf) cfg = cfg.practiceOf; // "Restart" during practice restarts practice
    this.practice = null; document.body.classList.remove('practice'); $('fpBar').classList.add('hidden');
    if (wantsPractice(cfg)) {
      baseStart.call(this, { ...cfg, event: 'tt', practiceSession: true, livery: cfg.livery });
      this.cfg.practiceOf = cfg;
      this.practice = { cfg, laps: 0, best: null };
      document.body.classList.add('practice'); $('fpBar').classList.remove('hidden');
      $('qualiBar').classList.add('hidden'); document.body.classList.remove('quali');
      PW.TimeTrial.onLap = ((base) => (lap) => { base && base(lap); this.practiceLap(lap); })(PW.TimeTrial.onLap);
      this.renderPractice();
      this.flashDrive('FREE PRACTICE · learn the track, try setups, then press END SESSION', 'info', 3800);
      return;
    }
    baseStart.call(this, cfg);
    if (cfg.formation !== false && !cfg.challenge && PW.Settings.get('formation') && cfg.mode === 'drive' && !cfg.timeTrial && !cfg.mp && this.race && this.startSeq) this.beginFormation();
  };
  UI.practiceLap = function (lap) {
    const P = this.practice; if (!P) return;
    P.laps++; if (lap.valid && (!P.best || lap.t < P.best)) P.best = lap.t;
    this.renderPractice();
  };
  UI.renderPractice = function () {
    const P = this.practice; if (!P) return;
    $('fpLaps').textContent = `${P.laps} lap${P.laps === 1 ? '' : 's'}`;
    $('fpBest').innerHTML = P.best ? `Best <b>${PW.fmtLap(P.best)}</b>` : 'No time yet';
  };
  UI.endPractice = function () {
    const P = this.practice; if (!P) return;
    this.practice = null;
    this.loadAndStart({ ...P.cfg, practiceDone: true });
  };
  // car setup in the garage during practice: the changes apply as soon as you're back on track
  UI.practiceSetup = function () {
    if (!this.practice) return;
    this.paused = true; this.syncSpeed();
    Object.assign(this.sel, { event: 'practiceSetup', circuit: this.race.def.id });
    $('setupModal').classList.remove('hidden');
    this.wzStep = 0; this.refreshSetup(); this.wizShow();
  };
  const baseSteps = UI.wizSteps;
  UI.wizSteps = function () { return this.sel.event === 'practiceSetup' ? ['setup'] : baseSteps.call(this); };
  const baseApply = UI.wizApply;
  UI.wizApply = function () {
    baseApply.call(this);
    $('wizMenu').classList.toggle('hidden', this.sel.event === 'practiceSetup'); // ✕ would quit the session
    if (this.sel.event !== 'practiceSetup') return;
    $('wizTitle').textContent = 'Practice · car setup';
    $('startBtn').textContent = 'Back on track ▸';
    $('wizBack').textContent = '◀ Back';
  };
  const baseGo = UI.wizGo;
  UI.wizGo = function (d) {
    if (this.sel.event === 'practiceSetup' && this.wzStep + d < 0) return this.closePracticeSetup();
    return baseGo.call(this, d);
  };
  UI.closePracticeSetup = function () {
    $('setupModal').classList.add('hidden');
    this.sel.event = 'single';
    if (this.race) {
      const fx = PW.Setup.fx(PW.Setup.get(this.race.def.id)), P = this.race.player;
      PW.Drive.setupFx = fx; if (P) P.wearMul = fx.wear;
    }
    this.paused = false; this.syncSpeed();
    this.flashDrive('Setup changed: new balance on the car', 'info', 2000);
  };

  // ================================================================ formation lap
  UI.beginFormation = function () {
    const race = this.race;
    this.startSeq = null; $('lights').classList.add('hidden');
    race.startFormation();
    if (PW.View3D.ok && PW.View3D.scene) { PW.View3D.shot = 'live'; PW.View3D.focusId = race.player.id; this.setCam(PW.Settings.get('driveCam') || 'chase'); }
    race.onFormationDone = () => {
      PW.Replay.reset(race);
      this.startSeq = { t: 0, lit: 0, out: 5.2 + Math.random() * 1.8 };
      $('lights').classList.remove('hidden');
      $('lights').querySelectorAll('.pod').forEach((p) => p.classList.remove('on'));
      $('lightsTxt').textContent = 'ON THE GRID';
    };
    this.flashDrive('FORMATION LAP · warm the tyres, keep your place', 'info', 3500);
  };

  // ================================================================ blue flags, red flag
  const baseFrame = UI.frame;
  UI.frame = function (dt, ts) {
    baseFrame.call(this, dt, ts);
    const race = this.race; if (!race || !race.player) return;
    if (ts - (this.lastExtra || 0) < 250) return;
    this.lastExtra = ts;
    const P = race.player, L = race.track.L;
    // blue flag: a car a lap ahead is right behind you on track
    let blue = null;
    if (P.manual && P.state === 'run' && race.flag === 'green' && !race.cfg.timeTrial) {
      for (const o of race.cars) {
        if (o === P || o.state !== 'run' || o.dist - P.dist < L * 0.5) continue;
        const behind = PW.mod(P.dist - o.dist, L);
        if (behind < Math.max(30, (o.speed || 50) * 1.2)) { blue = o; break; }
      }
    }
    $('blueFlag').classList.toggle('hidden', !blue);
    if (blue) {
      $('blueFlag').querySelector('b').textContent = blue.code;
      if (P.blueFor !== blue.id) { P.blueFor = blue.id; race.say(`Blue flags: ${blue.code} is lapping you. Let them through.`, 'player', P); }
    }
    document.body.classList.toggle('red-flag', race.flag === 'red');
    $('redFlag').classList.toggle('hidden', race.flag !== 'red');
    if (race.flag === 'red') $('redFlag').querySelector('small').textContent = `Restart in ${Math.max(0, Math.ceil(race.redLeft || 0))} s · teams are changing tyres`;
  };

  const baseLeave = UI.leaveRace;
  UI.leaveRace = function () {
    baseLeave.call(this);
    this.practice = null; document.body.classList.remove('practice', 'red-flag', 'tilt-drive');
    ['fpBar', 'blueFlag', 'redFlag'].forEach((id) => $(id) && $(id).classList.add('hidden'));
    if (PW.View3D.mirEl) PW.View3D.mirEl.style.display = 'none';
    document.body.classList.remove('mirror-on');
  };

  const baseInit = UI.init;
  UI.init = function () {
    baseInit.call(this);
    const tw = $('trackwrap');
    tw.insertAdjacentHTML('beforeend', `
      <div class="quali-bar fp-bar hidden" id="fpBar"><span class="qb-tag">FREE PRACTICE</span><span id="fpLaps"></span><span id="fpBest"></span><button class="qb-end" id="fpSetup">🔧 Setup</button><button class="qb-end" id="fpEnd">End session ▸</button></div>
      <div class="flag-board blue hidden" id="blueFlag"><i></i><span>BLUE FLAG · <b></b> is lapping you</span></div>
      <div class="flag-board red hidden" id="redFlag"><i></i><span>RED FLAG<small></small></span></div>`);
    $('fpEnd').onclick = () => this.endPractice();
    $('fpSetup').onclick = () => this.practiceSetup();
    const tp = $('touchpad').querySelector('.tp-l');
    tp.insertAdjacentHTML('beforeend', '<button class="tilt-center" id="tiltCenter" aria-label="Centre tilt steering">⟲<small>CENTRE</small></button>');
    $('tiltCenter').onclick = () => { TL.center(); this.flashDrive('Tilt centred', 'info', 900); };
    const realStart = $('startBtn').onclick;
    $('startBtn').onclick = () => (this.sel.event === 'practiceSetup' ? this.closePracticeSetup() : realStart());
  };
})(window.PW);
