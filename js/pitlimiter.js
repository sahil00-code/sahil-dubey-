// PITWALL — pit lane speed limiter (Driver mode). When your car turns into the pit lane
// you have about 1.8 seconds to switch the limiter on before the speed-limit line:
// press L, hit the brakes, or tap the LIMITER button. Miss it and you are caught
// speeding in the pit lane: a 5-second penalty in a race (a warning when penalties are
// off or in practice). Full assists switch it on for you.
(function (PW) {
  const UI = PW.UI, D = PW.Drive, $ = (id) => document.getElementById(id);
  const PL = (PW.PitLimiter = { WINDOW: 1.8, PEN: 5 });
  const flash = (t, cls, ms) => UI && UI.flashDrive && UI.flashDrive(t, cls, ms);

  PL.show = function (on, frac) {
    const el = $('pitLim'); if (!el) return;
    el.classList.toggle('on', !!on);
    if (on) el.querySelector('u').style.transform = `scaleX(${Math.max(0, Math.min(1, frac))})`;
  };

  function pitEntry(c, p, dt) {
    const cfg = this.cfg || {};
    if (!cfg.drive || cfg.mp || !c.isPlayer || (PW.Replay && PW.Replay.active)) return;
    let L = p.lim;
    if (L && L.done) return;
    if (!L) {
      L = p.lim = { t: 0, done: false, v0: c.speed || 0 };
      if ((D && D.assist) === 'full') { L.done = true; flash('PIT LIMITER ON', 'info', 1200); return; }
      PL.touched = false;
    }
    L.t += dt;
    if (D) D.readInput(dt);
    const brk = D && D.input && D.input.brk > 0.6, key = D && D.keys && D.keys.KeyL;
    const pressed = PL.touched || brk || key;
    if (pressed && L.t <= PL.WINDOW) {
      L.done = true; PL.show(false);
      flash(`PIT LIMITER ON · ${(PL.WINDOW - L.t).toFixed(2)} s before the line`, 'info', 1600);
      this.limiterOk = (this.limiterOk || 0) + 1;
      return;
    }
    if (L.t > PL.WINDOW) {
      L.done = true; PL.show(false);
      const real = !cfg.practiceSession && !cfg.timeTrial && !this.formation && (!PW.Settings || PW.Settings.get('penalties') !== false);
      this.limiterMiss = (this.limiterMiss || 0) + 1;
      if (real) {
        c.pen = (c.pen || 0) + PL.PEN;
        this.say(`PENALTY: ${PL.PEN} seconds for speeding in the pit lane.`, 'flag', c);
        flash(`PIT LANE SPEEDING · +${PL.PEN} s PENALTY`, 'bad', 3000);
      } else {
        this.say('You were speeding in the pit lane. Get the limiter on before the line.', 'player', c);
        flash('PIT LANE SPEEDING · switch the limiter on before the line', 'warn', 2600);
      }
      return;
    }
    PL.show(true, 1 - L.t / PL.WINDOW);
  }
  PL.fn = pitEntry;

  const baseFrame = UI.frame;
  UI.frame = function (dt, ts) {
    baseFrame.call(this, dt, ts);
    const r = this.race;
    if (!r) return;
    if (!r.pitEntry) r.pitEntry = pitEntry;
    const P = r.player, el = $('pitLim');
    if (el && el.classList.contains('on') && (!P || P.state !== 'pit' || !P.pit || !P.pit.lim || P.pit.lim.done)) PL.show(false);
  };
  const baseInit = UI.init;
  UI.init = function () {
    baseInit.call(this);
    const tw = $('trackwrap') || document.body;
    tw.insertAdjacentHTML('beforeend', '<button id="pitLim" class="pit-lim" type="button"><b>PIT LIMITER</b><span>press L, brake or tap</span><i><u></u></i></button>');
    const el = $('pitLim');
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); PL.touched = true; });
  };
})(window.PW);
