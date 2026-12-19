// PITWALL — race weekend: F1-style car setup in the garage, a two-lap qualifying session
// that sets your grid slot, jump-start detection with reaction times, and the
// penalty display. Loaded after menu.js; it wraps the UI rather than editing it.
(function (PW) {
  const UI = PW.UI, $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
  const QLAPS = 2;

  // ================================================================ car setup (F1-style)
  const SU = (PW.Setup = {});
  const KEY = (id) => 'pitwall.setup.v2.' + id;
  // The same adjustments a real team makes on the car, with the usual ranges.
  SU.GROUPS = [
    { id: 'aero', name: 'Aerodynamics', icon: '🪽', rows: [
      { k: 'fw', name: 'Front wing angle', min: 0, max: 50, step: 1, help: 'More front wing: sharper turn-in, more drag.' },
      { k: 'rw', name: 'Rear wing angle', min: 0, max: 50, step: 1, help: 'More rear wing: a stable rear and grip in fast corners, less top speed.' },
    ] },
    { id: 'trans', name: 'Transmission', icon: '⚙️', rows: [
      { k: 'diffOn', name: 'Differential on throttle', min: 10, max: 100, step: 5, unit: '%', help: 'Locked: better traction out of slow corners but understeer. Open: rotates the car.' },
      { k: 'diffOff', name: 'Differential off throttle', min: 10, max: 100, step: 5, unit: '%', help: 'Locked: stable under braking and lift-off. Open: helps the car turn into corners.' },
    ] },
    { id: 'susp', name: 'Suspension', icon: '🔩', rows: [
      { k: 'suspF', name: 'Front suspension', min: 1, max: 41, step: 1, help: 'Stiffer front: quicker response, harder on the front tyres.' },
      { k: 'suspR', name: 'Rear suspension', min: 1, max: 41, step: 1, help: 'Stiffer rear: sharper, but less traction over bumps and kerbs.' },
      { k: 'arbF', name: 'Front anti-roll bar', min: 1, max: 21, step: 1, help: 'Stiffer: less body roll, more understeer.' },
      { k: 'arbR', name: 'Rear anti-roll bar', min: 1, max: 21, step: 1, help: 'Stiffer: less body roll, more oversteer.' },
      { k: 'rideF', name: 'Front ride height', min: 15, max: 35, step: 1, unit: ' mm', help: 'Lower: more downforce, but too low and the floor bottoms out.' },
      { k: 'rideR', name: 'Rear ride height', min: 40, max: 75, step: 1, unit: ' mm', help: 'Higher than the front gives rake: more rotation, less stability.' },
    ] },
    { id: 'brakes', name: 'Brakes', icon: '🛑', rows: [
      { k: 'bPress', name: 'Brake pressure', min: 80, max: 100, step: 1, unit: '%', help: 'More pressure stops harder, but locks the wheels sooner.' },
      { k: 'bBias', name: 'Front brake bias', min: 50, max: 70, step: 1, unit: '%', help: 'About 56% is balanced. More front is stable; more rear rotates but can spin.' },
    ] },
    { id: 'tyres', name: 'Tyres', icon: '🛞', rows: [
      { k: 'pF', name: 'Front tyre pressure', min: 22.5, max: 29.5, step: 0.1, unit: ' psi', help: 'Lower: more grip, more wear. Higher: less rolling resistance.' },
      { k: 'pR', name: 'Rear tyre pressure', min: 20.5, max: 26.5, step: 0.1, unit: ' psi', help: 'Lower: more traction, the tyres overheat sooner.' },
    ] },
  ];
  SU.ROWS = SU.GROUPS.flatMap((g) => g.rows);
  const R1 = (x, step) => Math.round(x / step) * step;
  // Engineer's pick for a circuit: low wing where it's straight, softer and higher where it's bumpy and abrasive.
  SU.recommended = function (id) {
    const def = PW.CIRCUITS.find((c) => c.id === id) || PW.CIRCUITS[0], tr = UI.getTrack(def.id);
    let straight = 0;
    for (let i = 0; i < tr.K; i++) if (Math.abs(tr.kap[i]) < 1 / 600) straight++;
    const frac = straight / tr.K, ab = def.abrasion - 1;
    const rw = PW.clamp(Math.round(25 + (0.5 - frac) * 90), 2, 50);
    const street = /monaco|singapore|porto|melbourne|montreal/.test(def.id);
    return {
      fw: PW.clamp(rw + 3, 0, 50), rw, diffOn: street ? 50 : 60, diffOff: 55,
      suspF: street ? 12 : 21, suspR: street ? 9 : 17, arbF: street ? 8 : 12, arbR: street ? 6 : 9,
      rideF: street ? 26 : 22, rideR: street ? 60 : 55, bPress: 100, bBias: street ? 57 : 56,
      pF: +PW.clamp(25.5 + ab * 6, 22.5, 29.5).toFixed(1), pR: +PW.clamp(23 + ab * 5, 20.5, 26.5).toFixed(1),
    };
  };
  SU.get = function (id) {
    const rec = SU.recommended(id);
    let v = SU.mem && SU.mem[id];
    if (!v) try { v = JSON.parse(localStorage.getItem(KEY(id)) || 'null'); } catch (e) { /* storage blocked */ }
    return { ...rec, ...(v || {}) };
  };
  SU.set = function (id, v) {
    (SU.mem = SU.mem || {})[id] = v;
    try { localStorage.setItem(KEY(id), JSON.stringify(v)); } catch (e) { /* session only */ }
  };
  SU.custom = (id) => { try { return !!localStorage.getItem(KEY(id)) || !!(SU.mem && SU.mem[id]); } catch (e) { return !!(SU.mem && SU.mem[id]); } };
  SU.reset = function (id) { if (SU.mem) delete SU.mem[id]; try { localStorage.removeItem(KEY(id)); } catch (e) { /* ignore */ } };
  // multipliers the driving model reads (1 = neutral)
  SU.fx = function (v) {
    const n = (x, lo, hi) => ((x - lo) / (hi - lo)) * 2 - 1; // −1 … +1
    const aero = n((v.fw + v.rw) / 2, 0, 50), bal = (v.fw - v.rw) / 50;
    const dOn = n(v.diffOn, 10, 100), dOff = n(v.diffOff, 10, 100);
    const sp = n((v.suspF + v.suspR) / 2, 1, 41), arb = n((v.arbF + v.arbR) / 2, 1, 21), arbBal = (v.arbF - v.arbR) / 20;
    const ride = n((v.rideF - 15) / 20 + (v.rideR - 40) / 35, 0, 2), rake = n(v.rideR - v.rideF, 15, 55);
    const bottom = Math.max(0, -ride - 0.55) / 0.45; // floor scraping when very low
    const tp = (n(v.pF, 22.5, 29.5) + n(v.pR, 20.5, 26.5)) / 2;
    const biasOff = (v.bBias - 56) / 14;
    return {
      grip: (1 + 0.075 * aero) * (1 - 0.03 * ride) * (1 - 0.06 * bottom) * (1 - 0.015 * sp) * (1 - 0.035 * tp),
      vmax: (1 - 0.04 * aero) * (1 - 0.008 * ride) * (1 + 0.006 * tp),
      acc: (1 + 0.05 * dOn) * (1 - 0.02 * Math.max(0, n(v.suspR, 1, 41))),
      steer: (1 + 0.12 * bal) * (1 - 0.05 * dOn) * (1 - 0.03 * dOff) * (1 + 0.06 * sp) * (1 - 0.05 * arbBal) * (1 + 0.04 * rake),
      brake: (v.bPress / 100) * (1 - biasOff * biasOff * 0.35),
      wear: (1 + 0.06 * sp) * (1 + 0.03 * arb) * (1 + 0.03 * dOn) * (1 - 0.09 * tp) * (1 + 0.04 * bottom),
      stab: (1 - 0.1 * bal) * (1 + 0.06 * dOff) * (1 - 0.06 * rake) * (1 + 0.08 * biasOff),
    };
  };

  UI.buildCarSetup = function () {
    const sec = document.createElement('div');
    sec.className = 'setup-sec hidden'; sec.id = 'carSetupSec';
    sec.innerHTML = `<h3>Car setup <span class="muted" id="csCirc"></span></h3>
      <div class="cs-tabs" id="csTabs">${SU.GROUPS.map((g, i) => `<button data-g="${g.id}" class="${i ? '' : 'on'}"><span>${g.icon}</span>${g.name}</button>`).join('')}</div>
      <div class="cs">
        <div class="cs-rows">${SU.GROUPS.map((g, i) => `<div class="cs-group${i ? ' hidden' : ''}" data-g="${g.id}">${g.rows.map((r) => `<div class="cs-row" data-k="${r.k}">
          <div class="cs-h"><b>${r.name}</b><span class="cs-v" id="csv_${r.k}"></span></div>
          <div class="cs-sl"><button class="cs-step" data-k="${r.k}" data-d="-1" aria-label="Less">−</button><input type="range" min="${r.min}" max="${r.max}" step="${r.step}" id="cs_${r.k}" aria-label="${r.name}"><button class="cs-step" data-k="${r.k}" data-d="1" aria-label="More">+</button></div>
          <div class="muted cs-help">${r.help}</div></div>`).join('')}</div>`).join('')}
          <div class="cs-btns"><button class="ghost small" id="csRec">★ Engineer's recommendation</button><span class="muted" id="csNote"></span></div>
        </div>
        <div class="cs-stats" id="csStats"></div>
      </div>`;
    document.querySelector('.setup-row').before(sec);
    const put = (r, val) => {
      const v = SU.get(this.sel.circuit); v[r.k] = +PW.clamp(R1(val, r.step), r.min, r.max).toFixed(r.step < 1 ? 1 : 0); SU.set(this.sel.circuit, v);
      this.renderCarSetup(); PW.Audio.beep(700 + ((v[r.k] - r.min) / (r.max - r.min)) * 900, 0.02, 0.03);
    };
    SU.ROWS.forEach((r) => { $('cs_' + r.k).oninput = (e) => put(r, +e.target.value); });
    sec.querySelectorAll('.cs-step').forEach((b) => (b.onclick = () => { const r = SU.ROWS.find((x) => x.k === b.dataset.k); put(r, SU.get(this.sel.circuit)[r.k] + r.step * +b.dataset.d); }));
    $('csTabs').querySelectorAll('button').forEach((b) => (b.onclick = () => {
      $('csTabs').querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
      sec.querySelectorAll('.cs-group').forEach((g) => g.classList.toggle('hidden', g.dataset.g !== b.dataset.g));
      PW.Audio.beep(1300, 0.04, 0.05);
    }));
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
    $('csCirc').textContent = `· ${def.flag || ''} ${def.name} · ${PW.Era && PW.Era.classic() ? '2024' : '2026'}-spec car`;
    SU.ROWS.forEach((r) => {
      const val = v[r.k], txt = r.step < 1 ? val.toFixed(1) : val;
      $('cs_' + r.k).value = val;
      $('csv_' + r.k).innerHTML = `${txt}<small>${r.unit || ''}</small>${Math.abs(val - rec[r.k]) < r.step / 2 ? ' <em title="Engineer\'s pick">★</em>' : ''}`;
      $('cs_' + r.k).style.setProperty('--p', ((val - r.min) / (r.max - r.min)) * 100 + '%');
    });
    const bar = (name, val, unit, fmt, invert) => {
      const d = val - 1, good = invert ? -d : d, pct = PW.clamp(50 + d * 600, 4, 96);
      return `<div class="cs-st"><span>${name}</span><b>${fmt(val)}${unit}</b><i><u style="width:${pct}%"></u></i><em class="${good > 0.0005 ? 'up' : good < -0.0005 ? 'dn' : ''}">${Math.abs(d) < 0.0005 ? '±0' : (d > 0 ? '+' : '−') + Math.abs(d * 100).toFixed(1) + '%'}</em></div>`;
    };
    const pc = (x) => (x * 100).toFixed(0) + '%', kmh = (x) => Math.round(PW.Settings.speed(92 * x * 3.6 * 1.03));
    $('csStats').innerHTML = `<h4>Car balance</h4>
      ${bar('Top speed', f.vmax, PW.Settings.get('units') === 'mph' ? ' mph' : ' km/h', kmh)}
      ${bar('Cornering grip', f.grip, '', pc)}
      ${bar('Traction', f.acc, '', pc)}
      ${bar('Turn-in', f.steer, '', pc)}
      ${bar('Stability', f.stab, '', pc)}
      ${bar('Braking', f.brake, '', pc)}
      ${bar('Tyre wear', f.wear, '', pc, true)}
      <p class="muted">${def.name}: ${rec.rw <= 15 ? 'long straights, so trim the wings.' : rec.rw >= 35 ? 'twisty, so pile on the downforce.' : 'a mix of fast and slow corners, so a balanced car.'} ★ marks the engineer's pick. ${PW.Era && PW.Era.classic() ? 'DRS opens the rear flap in the DRS zones when you are within a second of the car ahead.' : 'Active aero flattens both wings on the straights whatever you choose.'}</p>`;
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
  const wantsQuali = (cfg) => cfg.mode === 'drive' && !cfg.challenge && !cfg.timeTrial && cfg.event !== 'tt' && !cfg.qualiDone && PW.Settings.get('quali') === 'lap' && !cfg.attract;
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
    PW.Drive.onDamage = (msg) => this.flashDrive('⚠ ' + msg.split(/[.,:]/)[0].toUpperCase(), 'bad', 1800);
    PW.Drive.onOvertake = () => this.flashDrive('OVERTAKE MODE · hold BOOST (Shift)', 'info', 1800);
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
      $('rcBox').classList.toggle('on', !!P.pitCall);
      // damage diagram: green fine → yellow → orange → red, grey = gone
      const dmOn = P.manual && PW.Settings.get('damage') !== 'off' && !this.cfg.timeTrial;
      $('hudDmg').classList.toggle('hidden', !dmOn);
      if (dmOn) {
        const d = P.dmg || { fwL: 0, fwR: 0, rw: 0, floor: 0, susp: 0, suspSide: 1 };
        const col = (x) => (x >= 0.92 ? '#4a4f5a' : x >= 0.7 ? '#ff3341' : x >= 0.35 ? '#ff8a1f' : x > 0.05 ? '#ffd23f' : '#2fd161');
        const fill = (id, x) => { $(id).style.fill = col(x); };
        fill('dmFL', d.fwL); fill('dmFR', d.fwR); fill('dmRW', d.rw); fill('dmFloor', d.floor);
        // wheels: the car's right is +1; on the diagram the right-hand wheels are W1 and W3
        ['dmW0', 'dmW1', 'dmW2', 'dmW3'].forEach((id, i) => fill(id, (i % 2 ? 1 : -1) === (d.suspSide || 1) ? d.susp : 0));
      } $('rcBox').classList.toggle('hidden', !!this.cfg.timeTrial);
    }
  };

  const baseResults = UI.showResults;
  UI.showResults = function () {
    baseResults.call(this);
    const P = this.race && this.race.player, you = document.querySelector('#resultCard .res-you');
    if (P && P.pen && you && !you.querySelector('.res-pen')) you.insertAdjacentHTML('beforeend', `<div class="res-pen">Includes a ${P.pen} s time penalty</div>`);
  };

  // ================================================================ game-style race controls (Driver mode)
  const CAMS = ['helmet', 'chase', 'cockpit', 'onboard', 'tv', 'heli', 'director'];
  const CAMN = { helmet: 'Helmet cam', chase: 'Chase cam', cockpit: 'Cockpit', onboard: 'T-cam', tv: 'TV camera', heli: 'Helicopter', director: 'TV director' };
  UI.cycleCam = function () {
    if (!PW.View3D.ok || !PW.View3D.scene) return;
    const next = CAMS[(CAMS.indexOf(PW.View3D.mode) + 1) % CAMS.length];
    this.setCam(next);
    if (this.cfg && this.cfg.drive) PW.Settings.set('driveCam', next); // the player's choice sticks
    this.flashDrive('🎥 ' + CAMN[next], 'info', 1000);
  };
  UI.bindRaceControls = function () {
    $('rcCam').onclick = () => this.cycleCam();
    $('rcBox').onclick = () => this.toggleBox();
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
