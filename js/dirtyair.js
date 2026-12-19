// PITWALL — dirty air (Driver mode).
// The slipstream helps you on the straights; the turbulent wake hurts you in the corners.
// Close behind another car through a medium or fast corner, your front wing loses
// downforce: the car grips up to 7% less and the tyres run hotter. Drop back a little or
// move off the car's line to get clean air back. A DIRTY AIR tag shows by the gaps and
// the engineer calls it the first time it costs you.
(function (PW) {
  const UI = PW.UI, D = PW.Drive, $ = (id) => document.getElementById(id);
  const DA = (PW.DirtyAir = { LOSS: 0.07, RANGE: 34, HEAT: 0.6 });
  if (!UI || !D) return;

  DA.active = function (race) {
    return !!(race && UI.cfg && UI.cfg.drive && !race.cfg.timeTrial && PW.Settings && PW.Settings.get('dirtyAir') !== false);
  };

  // how much dirty air the car is in right now (0..1), before smoothing
  DA.target = function (race, c) {
    if (race.flag !== 'green' || race.formation || c.state !== 'run') return 0;
    const tr = race.track, L = tr.L, s = PW.mod(c.dist, L), v = c.speed || 0;
    const k = Math.abs(tr.kap[Math.floor(s / tr.ds) % tr.K]);
    // only corners: none on the straights, most in fast sweepers, less in hairpins
    const corner = PW.clamp((k * 600 - 1) / 2, 0, 1), fast = PW.clamp((v - 28) / 30, 0, 1);
    if (corner * fast <= 0) return 0;
    let best = 0;
    for (const o of race.cars) {
      if (o === c || o.state !== 'run') continue;
      const gap = PW.mod(o.dist - c.dist, L);
      if (gap < 4 || gap > DA.RANGE) continue;
      const near = PW.clamp((DA.RANGE - gap) / (DA.RANGE - 10), 0, 1); // full effect inside 10 m
      const inLine = PW.clamp(1 - (Math.abs((o.dlat || 0) - (c.dlat || 0)) - 1.2) / 2.6, 0, 1); // the wake is about a car wide
      best = Math.max(best, near * inLine);
    }
    return best * corner * fast;
  };

  DA.update = function (race, dt) {
    const c = race.player; if (!c || !c.manual) return;
    if (!DA.active(race)) { c.dirty = 0; return; }
    const want = DA.target(race, c);
    c.dirty = (c.dirty || 0) + (want - (c.dirty || 0)) * Math.min(1, dt * (want > (c.dirty || 0) ? 6 : 3));
    if (c.dirty < 0.002) c.dirty = 0;
    // the front tyres slide and heat up (tyretemp.js eases the temperature back down)
    if (c.tt != null && c.dirty > 0.05) c.tt += c.dirty * DA.HEAT * dt; // about +10°C if you sit in the wake for good
    c.dirtyCost = (c.dirtyCost || 0) + c.dirty * dt;
    if (!c.dirtyCall && c.dirtyCost > 2.5 && race.say && !race.chequered) {
      c.dirtyCall = true;
      race.say('You\'re losing the front in the dirty air. Back off a touch through the fast corners, or get out of their wake.', 'player', c);
    }
  };

  // grip: chain onto marbles and tyre temperature
  const prev = D.gripFx;
  D.gripFx = function (race, c, s, lat) { return (prev ? prev(race, c, s, lat) : 1) * (c.manual ? 1 - DA.LOSS * (c.dirty || 0) : 1); };

  let shown = false, holdT = 0;
  const show = (on) => { if (on === shown) return; shown = on; document.body.classList.toggle('dirty-air', on); };

  const baseFrame = UI.frame;
  UI.frame = function (dt, ts) {
    baseFrame.call(this, dt, ts);
    const r = this.race;
    const live = r && this.cfg && this.cfg.drive && !this.paused && !this.startSeq && !(PW.Replay && PW.Replay.active) && !this.photo && !r.over;
    if (live) { try { DA.update(r, Math.min(dt, 0.1)); } catch (e) { /* never break the frame loop */ } }
    const d = live && r.player ? r.player.dirty || 0 : 0;
    if (d > 0.18) holdT = 0.4; else holdT -= dt;
    show(!!live && holdT > 0);
  };
  const baseInit = UI.init;
  UI.init = function () {
    baseInit.call(this);
    const g = document.querySelector('.tow-tag') || document.querySelector('.rt-gaps');
    if (g) g.insertAdjacentHTML('afterend', '<div class="dirty-tag">DIRTY AIR</div>');
  };
})(window.PW);
