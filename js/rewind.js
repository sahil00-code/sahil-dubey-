// PITWALL — rewind. Made a mistake in Driver mode? Press ⟲ (or Backspace / Z) to wind
// the whole race back three seconds and try the corner again. Press again quickly to
// go further, up to about twelve seconds. Off in challenges, online races and timed
// laps, where it would be cheating, and counted on the results screen.
(function (PW) {
  const UI = PW.UI, $ = (id) => document.getElementById(id);
  const EVERY = 0.5, KEEP = 12, STEP = 3;
  const RW = (PW.Rewind = { snaps: [], used: 0, lastPress: 0, back: 0 });

  // copy a plain data object one level deep: arrays, sets and small plain objects are
  // cloned, everything else (other cars, the team, the track) is kept by reference
  const PLAIN = Object.prototype;
  const clone = (v) => {
    if (v instanceof Set) return new Set(v);
    if (Array.isArray(v)) return v.slice();
    if (v && typeof v === 'object' && Object.getPrototypeOf(v) === PLAIN) return { ...v };
    return v;
  };
  const SKIP_RACE = new Set(['cars', 'track', 'def', 'cfg', 'radio', 'player', 'R', 'rnd']);
  const take = (o, skip) => { const s = {}; for (const k of Object.keys(o)) if (!(skip && skip.has(k)) && typeof o[k] !== 'function') s[k] = clone(o[k]); return s; };
  const put = (o, s, skip) => {
    for (const k of Object.keys(o)) if (!(k in s) && !(skip && skip.has(k)) && typeof o[k] !== 'function') delete o[k];
    for (const k of Object.keys(s)) o[k] = clone(s[k]);
  };

  RW.allowed = function () {
    const u = UI, cfg = u.cfg, r = u.race;
    return !!(r && cfg && cfg.drive && !cfg.challenge && !cfg.mp && !cfg.timeTrial && !cfg.practiceSession && !r.formation && !r.over && r.player && r.player.state !== 'fin' && r.player.state !== 'dnf');
  };

  RW.reset = function () { RW.snaps = []; RW.used = 0; RW.back = 0; RW.vis = null; RW.sync(); };

  RW.capture = function (r) {
    const last = RW.snaps[RW.snaps.length - 1];
    if (last && r.t - last.t < EVERY) return;
    RW.snaps.push({ t: r.t, race: take(r, SKIP_RACE), cars: r.cars.map((c) => take(c)) });
    while (RW.snaps.length && r.t - RW.snaps[0].t > KEEP) RW.snaps.shift();
  };

  RW.rewind = function () {
    const r = UI.race;
    if (!RW.allowed() || UI.paused || UI.photo || UI.startSeq) return;
    if (PW.Replay.active) { PW.Replay.stop(); UI.endReplay(); } // rewinding out of a crash replay
    const now = performance.now();
    RW.back = now - RW.lastPress < 1500 ? RW.back + STEP : STEP; // quick presses add up
    RW.lastPress = now;
    const goal = r.t - STEP;
    let i = RW.snaps.length - 1;
    while (i > 0 && RW.snaps[i].t > goal) i--;
    const s = RW.snaps[i];
    if (!s || s.t >= r.t - 0.25) { UI.flashDrive('Nothing further to rewind', 'warn', 1200); return; }
    put(r, s.race, SKIP_RACE);
    r.cars.forEach((c, k) => put(c, s.cars[k]));
    RW.snaps.length = i + 1; // keep this point so another press can go further back
    RW.used++;
    // the replay buffer and highlight detector forget what never happened
    const RP = PW.Replay;
    if (RP.race === r) {
      RP.frames = RP.frames.filter((f) => f.t <= r.t); RP.lastT = r.t;
      RP.events = RP.events.filter((e) => e.t0 <= r.t); if (RP.pending) RP.pending = RP.pending.filter((e) => !e.t0 || e.t0 <= r.t);
    }
    const D = PW.Drive; D.input.steer = 0; D.input.thr = 0; D.input.brk = 0; D.hud.spun = false; D.hud.impact = 0;
    const tw = $('trackwrap'); if (tw) { tw.classList.remove('rewinding'); void tw.offsetWidth; tw.classList.add('rewinding'); }
    UI.flashDrive(`⟲ REWIND  −${RW.back.toFixed(0)} s`, 'info', 1100);
    RW.sync();
  };

  RW.sync = function () {
    const on = RW.allowed(); if (on === RW.vis) return;
    RW.vis = on; const b = $('rewindBtn'); if (b) b.classList.toggle('hidden', !on);
  };

  // ---- hooks
  const baseFrame = UI.frame;
  UI.frame = function (dt, ts) {
    baseFrame.call(this, dt, ts);
    const r = this.race;
    if (r && !this.paused && !this.startSeq && !this.photo && !PW.Replay.active && RW.allowed()) RW.capture(r);
    RW.sync();
  };
  const baseStart = UI.start;
  UI.start = function (cfg) {
    const out = baseStart.apply(this, arguments);
    RW.reset();
    return out;
  };
  const baseInit = UI.init;
  UI.init = function () {
    baseInit.call(this);
    const tp = $('touchpad');
    if (tp) {
      tp.insertAdjacentHTML('beforeend', '<button class="rewind-btn hidden" id="rewindBtn" aria-label="Rewind three seconds">⟲<small>REWIND</small></button>');
      $('rewindBtn').addEventListener('pointerdown', (e) => { e.preventDefault(); RW.rewind(); });
    }
    window.addEventListener('keydown', (e) => {
      if (!UI.race || e.target.tagName === 'INPUT' || e.repeat) return;
      if (e.code === 'Backspace' || e.code === 'KeyZ') { if (RW.allowed()) { e.preventDefault(); RW.rewind(); } }
    });
  };
  const baseResults = UI.showResults;
  UI.showResults = function () {
    const out = baseResults.apply(this, arguments);
    const you = document.querySelector('#resultCard .res-you');
    if (you && RW.used && !you.querySelector('.rw-note')) you.insertAdjacentHTML('beforeend', `<div class="rw-note">⟲ ${RW.used} rewind${RW.used === 1 ? '' : 's'} used</div>`);
    RW.sync();
    return out;
  };
})(window.PW);
