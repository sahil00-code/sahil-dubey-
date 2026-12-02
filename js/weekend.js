// PITWALL — race weekend: car setup in the garage, a two-lap qualifying session
// that sets your grid slot, jump-start detection with reaction times, and the
// penalty display. Loaded after menu.js; it wraps the UI rather than editing it.
(function (PW) {
  const UI = PW.UI, $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
  const QLAPS = 2;

  // ================================================================ car setup
  const SU = (PW.Setup = {});
  const KEY = (id) => 'pitwall.setup.v1.' + id;
  SU.ROWS = [
    { k: 'wing', name: 'Wings', lo: 'Low drag', hi: 'High downforce', help: 'More wing = more grip in corners, less top speed.' },
    { k: 'gear', name: 'Gearing', lo: 'Short', hi: 'Long', help: 'Short gears accelerate harder; long gears reach a higher top speed.' },
    { k: 'susp', name: 'Suspension', lo: 'Soft', hi: 'Stiff', help: 'Stiff turns in sharper but uses the tyres more; soft is grippy and kind to tyres.' },
  ];
  // What suits a circuit: lots of straights → less wing and longer gears, abrasive tarmac → softer.
  SU.recommended = function (id) {
    const def = PW.CIRCUITS.find((c) => c.id === id) || PW.CIRCUITS[0], tr = UI.getTrack(def.id);
    let straight = 0;
    for (let i = 0; i < tr.K; i++) if (Math.abs(tr.kap[i]) < 1 / 600) straight++;
    const frac = straight / tr.K, avg = tr.L / tr.refLap;
    const r = (x) => Math.round(PW.clamp(x, 1, 11));
    return { wing: r(6 + (0.5 - frac) * 22), gear: r(6 + (avg - 58) / 3.5), susp: r(6 - (def.abrasion - 1) * 12) };
  };
  SU.get = function (id) {
    try { const v = JSON.parse(localStorage.getItem(KEY(id)) || 'null'); if (v && v.wing) return v; } catch (e) { /* storage blocked */ }
    return SU.mem && SU.mem[id] ? SU.mem[id] : SU.recommended(id);
  };
  SU.set = function (id, v) {
    (SU.mem = SU.mem || {})[id] = v;
    try { localStorage.setItem(KEY(id), JSON.stringify(v)); } catch (e) { /* session only */ }
  };
  SU.custom = (id) => { try { return !!localStorage.getItem(KEY(id)) || !!(SU.mem && SU.mem[id]); } catch (e) { return !!(SU.mem && SU.mem[id]); } };
  SU.reset = function (id) { if (SU.mem) delete SU.mem[id]; try { localStorage.removeItem(KEY(id)); } catch (e) { /* ignore */ } };
  // multipliers the driving model reads
  SU.fx = function (v) {
    const w = (v.wing - 6) / 5, g = (v.gear - 6) / 5, s = (v.susp - 6) / 5;
    return { grip: (1 + 0.07 * w) * (1 - 0.015 * s), vmax: (1 - 0.035 * w) * (1 + 0.025 * g), acc: 1 - 0.1 * g, steer: 1 + 0.1 * s, wear: 1 + 0.1 * s };
  };

  UI.buildCarSetup = function () {
    const sec = document.createElement('div');
    sec.className = 'setup-sec hidden'; sec.id = 'carSetupSec';
    sec.innerHTML = `<h3>Car setup <span class="muted" id="csCirc"></span></h3>
      <div class="cs">
        <div class="cs-rows">${SU.ROWS.map((r) => `<div class="cs-row" data-k="${r.k}">
          <div class="cs-h"><b>${r.name}</b><span class="cs-v" id="csv_${r.k}"></span></div>
          <div class="cs-sl"><small>${r.lo}</small><input type="range" min="1" max="11" step="1" id="cs_${r.k}" aria-label="${r.name}"><small>${r.hi}</small></div>
          <div class="muted cs-help">${r.help}</div></div>`).join('')}
          <div class="cs-btns"><button class="ghost small" id="csRec">★ Engineer's recommendation</button><span class="muted" id="csNote"></span></div>
        </div>
        <div class="cs-stats" id="csStats"></div>
      </div>`;
    document.querySelector('.setup-row').before(sec);
    SU.ROWS.forEach((r) => {
      $('cs_' + r.k).oninput = (e) => {
        const v = SU.get(this.sel.circuit); v[r.k] = +e.target.value; SU.set(this.sel.circuit, v);
        this.renderCarSetup(); PW.Audio.beep(900 + v[r.k] * 60, 0.02, 0.03);
      };
    });
    $('csRec').onclick = () => { SU.reset(this.sel.circuit); this.renderCarSetup(); PW.Audio.beep(1200, 0.05, 0.05); };
    // qualifying choice on the settings step
    const q = document.createElement('div');
    q.className = 'setup-sec'; q.id = 'qualiSec';
    q.innerHTML = '<h3>Qualifying</h3><div class="seg" id="qualiPick"><button data-v="lap">⏱ Two hot laps</button><button data-v="skip">Skip · simulated grid</button></div>';
    $('assistSec').after(q);
    $('qualiPick').querySelectorAll('button').forEach((b) => (b.onclick = () => { PW.Settings.set('quali', b.dataset.v); this.wizApply(); }));
  };

  UI.renderCarSetup = function () {
    const id = this.sel.circuit, v = SU.get(id), f = SU.fx(v), rec = SU.recommended(id), def = PW.CIRCUITS.find((c) => c.id === id);
    $('csCirc').textContent = `· ${def.flag || ''} ${def.name}`;
    SU.ROWS.forEach((r) => {
      $('cs_' + r.k).value = v[r.k];
      $('csv_' + r.k).innerHTML = `${v[r.k]}<small>/11</small>${v[r.k] === rec[r.k] ? ' <em>★</em>' : ''}`;
      $('cs_' + r.k).style.setProperty('--p', ((v[r.k] - 1) / 10) * 100 + '%');
    });
    const bar = (name, val, base, unit, fmt) => {
      const d = val - base, pct = PW.clamp(50 + (d / base) * 600, 4, 96);
      return `<div class="cs-st"><span>${name}</span><b>${fmt(val)}${unit}</b><i><u style="width:${pct}%"></u></i><em class="${d > 0.0005 ? 'up' : d < -0.0005 ? 'dn' : ''}">${Math.abs(d / base) < 0.0005 ? '±0' : (d > 0 ? '+' : '−') + Math.abs((d / base) * 100).toFixed(1) + '%'}</em></div>`;
    };
    const kmh = (x) => Math.round(PW.Settings.speed(92 * x * 3.6));
    $('csStats').innerHTML = `<h4>Car balance</h4>
      ${bar('Top speed', f.vmax, 1, PW.Settings.get('units') === 'mph' ? ' mph' : ' km/h', kmh)}
      ${bar('Cornering grip', f.grip, 1, '', (x) => (x * 100).toFixed(0) + '%')}
      ${bar('Acceleration', f.acc, 1, '', (x) => (x * 100).toFixed(0) + '%')}
      ${bar('Turn-in', f.steer, 1, '', (x) => (x * 100).toFixed(0) + '%')}
      ${bar('Tyre wear', f.wear, 1, '', (x) => (x * 100).toFixed(0) + '%')}
      <p class="muted">${def.name}: ${rec.wing <= 4 ? 'long straights, so trim the wings.' : rec.wing >= 8 ? 'twisty, so pile on the downforce.' : 'a mix of fast and slow, so a balanced car.'} The ★ marks the engineer's pick.</p>`;
    $('csNote').textContent = SU.custom(id) ? 'Your setup is saved for this circuit.' : 'Using the recommended setup.';
  };

  const baseSteps = UI.wizSteps;
  UI.wizSteps = function () {
    const s = baseSteps.call(this);
    if (this.sel.mode === 'drive' && this.sel.event !== 'championship') s.splice(s.indexOf('options'), 0, 'setup');
    return s;
  };
  const baseApply = UI.wizApply;
  UI.wizApply = function () {
    baseApply.call(this);
    const cur = this.wizSteps()[this.wzStep];
    $('carSetupSec').classList.toggle('hidden', cur !== 'setup');
    if (cur === 'setup') this.renderCarSetup();
    $('qualiSec').classList.toggle('hidden', !(this.sel.mode === 'drive' && this.sel.event !== 'tt'));
    $('qualiPick').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === PW.Settings.get('quali')));
  };

  // ================================================================ race start: setup, qualifying, lights
  const wantsQuali = (cfg) => cfg.mode === 'drive' && !cfg.timeTrial && cfg.event !== 'tt' && !cfg.qualiDone && PW.Settings.get('quali') === 'lap' && !cfg.attract;
  const baseStart = UI.start;
  UI.start = function (cfg) {
    if (cfg.qualiOf) cfg = cfg.qualiOf; // "Restart" during qualifying restarts the session
    $('qualiModal').classList.add('hidden'); $('qualiBar').classList.add('hidden');
    this.quali = null; document.body.classList.remove('quali');
    if (wantsQuali(cfg)) {
      const qcfg = { ...cfg, seed: cfg.seed ?? ((Math.random() * 2 ** 31) | 0) };
      baseStart.call(this, { ...qcfg, event: 'tt', qualiSession: true });
      this.cfg.qualiOf = qcfg;
      this.beginQuali(qcfg);
    } else {
      baseStart.call(this, cfg);
      if (cfg.qualiDone) this.cfg = { ...this.cfg, qualiDone: false, playerQ: undefined, seed: undefined }; // "Race again" re-runs qualifying
    }
    const P = this.race && this.race.player;
    const fx = cfg.mode === 'drive' || cfg.event === 'tt' ? SU.fx(SU.get(this.race.def.id)) : null;
    PW.Drive.setupFx = fx;
    if (fx && P) P.wearMul = (P.wearMul || 1) * fx.wear;
    if (this.cfg && this.cfg.drive && PW.View3D.ok && PW.View3D.scene) this.setCam(PW.Settings.get('driveCam') || 'chase');
    PW.Drive.onPenalty = (txt, warn) => this.flashDrive(txt, warn ? 'warn' : 'bad', 2600);
    this.react = null; this.lastPen = 0;
  };

  const baseLeave = UI.leaveRace;
  UI.leaveRace = function () {
    baseLeave.call(this);
    this.quali = null; document.body.classList.remove('quali');
    $('qualiBar').classList.add('hidden'); $('qualiModal').classList.add('hidden');
  };

  // ---------------------------------------------------------------- qualifying
  UI.beginQuali = function (qcfg) {
    const race = this.race, P = race.player;
    // the rest of the field's times come from a dry run of the real race (same seed → same grid)
    const ghost = new PW.Race({ ...qcfg, qualiDone: true, playerQ: 1e4 });
    const field = ghost.cars.filter((c) => !c.isPlayer).map((c) => ({ id: c.id, name: c.name, code: c.code, team: c.team, t: c.qTime }));
    // translate your lap onto the same scale: the gold-medal target lap ≈ a perfect lap for your car
    const base = race.R.refLap + P.perf + P.skill;
    this.quali = { cfg: qcfg, field, laps: [], best: null, off: PW.TimeTrial.target - base, done: false };
    document.body.classList.add('quali');
    $('qualiBar').classList.remove('hidden');
    $('qbEnd').onclick = () => this.endQuali();
    const baseLap = PW.TimeTrial.onLap;
    PW.TimeTrial.onLap = (lap) => { baseLap && baseLap(lap); this.qualiLap(lap); };
    $('hdrCircuit').textContent = `Qualifying · ${race.def.name}`;
    this.renderQualiBar();
    this.flashDrive(`QUALIFYING · ${QLAPS} flying laps · timing starts at the line`, 'info', 3500);
  };
  UI.qualiTime = function (lap) { return lap.t - this.quali.off; };
  UI.qualiPos = function (t) { return this.quali.field.filter((f) => f.t < t).length + 1; };
  UI.qualiLap = function (lap) {
    const Q = this.quali; if (!Q || Q.done) return;
    Q.laps.push(lap);
    if (lap.valid && (!Q.best || lap.t < Q.best.t)) Q.best = lap;
    const pos = lap.valid ? this.qualiPos(this.qualiTime(lap)) : null;
    this.flashDrive(lap.valid ? `${PW.fmtLap(lap.t)} · provisional P${this.qualiPos(this.qualiTime(Q.best))}${Q.best === lap ? '' : ` (this lap P${pos})`}` : `LAP DELETED · ${lap.why || 'track limits'}`, lap.valid ? 'info' : 'bad', 3200);
    this.renderQualiBar();
    if (Q.laps.length >= QLAPS) setTimeout(() => this.endQuali(), 1600);
  };
  UI.renderQualiBar = function () {
    const Q = this.quali; if (!Q) return;
    const n = Math.min(QLAPS, Q.laps.length + 1);
    $('qbLap').textContent = Q.laps.length >= QLAPS ? 'Session over' : `Flying lap ${n}/${QLAPS}`;
    $('qbBest').innerHTML = Q.best ? `Best <b>${PW.fmtLap(Q.best.t)}</b> · <b class="qb-pos">P${this.qualiPos(this.qualiTime(Q.best))}</b>` : 'No time set';
    const pole = Math.min(...Q.field.map((f) => f.t));
    $('qbPole').innerHTML = `Pole target <b>${PW.fmtLap(pole + Q.off)}</b>`;
  };
  UI.endQuali = function () {
    const Q = this.quali; if (!Q || Q.done) return;
    Q.done = true;
    this.paused = true; this.syncSpeed();
    const myT = Q.best ? this.qualiTime(Q.best) : 1e4;
    const P = this.race.player;
    const rows = [...Q.field, { id: P.id, name: P.name, code: P.code, team: P.team, t: myT, me: true }].sort((a, b) => a.t - b.t);
    const pole = rows[0].t;
    const myPos = rows.findIndex((r) => r.me) + 1;
    $('qualiCard').innerHTML = `<div class="q-head"><small>QUALIFYING CLASSIFICATION</small><h2>${esc(this.race.def.flag || '')} ${esc(this.race.def.name)}</h2>
        <div class="q-you">${Q.best ? `You qualified <b>P${myPos}</b> with <b>${PW.fmtLap(Q.best.t)}</b>` : 'No valid lap: you start from the back of the grid.'}</div></div>
      <div class="q-grid">${rows.map((r, i) => `<div class="q-row${r.me ? ' me' : ''}${i === 0 ? ' pole' : ''}"><span class="q-p">${i + 1}</span><span class="q-c" style="--c:${r.team.color}"></span><span class="q-n">${esc(r.name)}<small>${esc(r.team.name)}</small></span><span class="q-t">${r.t > 1e3 ? 'NO TIME' : i === 0 ? PW.fmtLap(r.t + Q.off) : '+' + (r.t - pole).toFixed(3)}</span></div>`).join('')}</div>
      <div class="q-foot"><button class="ghost" id="qRetry">⟲ Redo qualifying</button><button class="primary" id="qGo">Go to the grid ▸</button></div>`;
    $('qualiModal').classList.remove('hidden');
    PW.Audio.beep(myPos <= 3 ? 1320 : 880, 0.2, 0.1);
    $('qGo').onclick = () => { $('qualiModal').classList.add('hidden'); this.loadAndStart({ ...Q.cfg, qualiDone: true, playerQ: myT }); };
    $('qRetry').onclick = () => { $('qualiModal').classList.add('hidden'); this.loadAndStart({ ...Q.cfg }); };
  };

  // ---------------------------------------------------------------- start lights: jump starts and reaction time
  const baseLights = UI.stepLights;
  UI.stepLights = function (dt) {
    const q = this.startSeq, drive = this.cfg && this.cfg.drive && !this.cfg.timeTrial;
    if (drive) {
      PW.Drive.readInput(dt);
      const thr = PW.Drive.input.thr > 0.5;
      if (q.lit >= 5 && thr && !q.jump) q.jump = true;
    }
    baseLights.call(this, dt);
    if (drive && q.lit >= 5 && this.startSeq) $('lightsTxt').textContent = q.jump ? 'JUMP START!' : 'HOLD… wait for lights out';
    if (drive && !this.startSeq) { // lights just went out
      const P = this.race.player;
      if (PW.View3D.ok && PW.View3D.scene) this.setCam(PW.Settings.get('driveCam') || 'chase');
      this.react = { t: 0, done: false };
      if (q.jump && PW.Settings.get('penalties') !== false) {
        P.pen = (P.pen || 0) + 5;
        this.race.say('JUMP START! The stewards give us a 5-second time penalty.', 'flag', P);
        this.flashDrive('JUMP START · +5 s PENALTY', 'bad', 2800);
        this.react.done = true;
      }
    }
  };

  const baseFrame = UI.frame;
  UI.frame = function (dt, ts) {
    baseFrame.call(this, dt, ts);
    const race = this.race; if (!race || !race.player) return;
    const P = race.player, R = this.react;
    if (R && !R.done && !this.paused) {
      R.t += dt;
      if (PW.Drive.input.thr > 0.5) {
        R.done = true;
        const t = R.t, word = t < 0.22 ? 'LIGHTNING' : t < 0.32 ? 'GREAT' : t < 0.5 ? 'GOOD' : 'SLOW';
        this.flashDrive(`${word} START · reaction ${t.toFixed(3)} s`, t < 0.5 ? 'info' : 'warn', 2200);
      } else if (R.t > 3) R.done = true;
    }
    if (ts - (this.lastPen || 0) > 200) {
      this.lastPen = ts;
      const el = $('rtPen'), tl = (P.tl || 0) % 4;
      el.innerHTML = P.pen ? `<b>+${P.pen} s</b> PENALTY` : tl && !this.cfg.timeTrial ? `TRACK LIMITS <b>${tl}/3</b>` : '';
      el.className = 'rt-pen' + (P.pen ? ' pen' : tl ? ' warn' : '');
    }
  };

  const baseResults = UI.showResults;
  UI.showResults = function () {
    baseResults.call(this);
    const P = this.race && this.race.player, you = document.querySelector('#resultCard .res-you');
    if (P && P.pen && you && !you.querySelector('.res-pen')) you.insertAdjacentHTML('beforeend', `<div class="res-pen">Includes a ${P.pen} s time penalty</div>`);
  };

  // ================================================================ game-style race controls (Driver mode)
  const CAMS = ['chase', 'cockpit', 'onboard', 'tv', 'heli', 'director'];
  const CAMN = { chase: 'Chase cam', cockpit: 'Cockpit', onboard: 'T-cam', tv: 'TV camera', heli: 'Helicopter', director: 'TV director' };
  UI.cycleCam = function () {
    if (!PW.View3D.ok || !PW.View3D.scene) return;
    const next = CAMS[(CAMS.indexOf(PW.View3D.mode) + 1) % CAMS.length];
    this.setCam(next);
    if (this.cfg && this.cfg.drive) PW.Settings.set('driveCam', next); // the player's choice sticks
    this.flashDrive('🎥 ' + CAMN[next], 'info', 1000);
  };
  UI.bindRaceControls = function () {
    $('rcCam').onclick = () => this.cycleCam();
    $('rcPause').onclick = () => this.openPause();
    $('rcStrat').onclick = () => this.toggleDrawer();
    $('msHelp2').onclick = () => this.menuPanel('howtoPanel');
    const close = (f) => () => { this.closePause(); f(); };
    $('pCam').onclick = close(() => this.cycleCam());
    $('pPhoto').onclick = close(() => $('photoBtn').click());
    $('pStrat').onclick = close(() => this.toggleDrawer(true));
  };

  const baseInit = UI.init;
  UI.init = function () { baseInit.call(this); this.buildCarSetup(); this.bindRaceControls(); };
})(window.PW);
