// PITWALL — brake temperature (Driver mode).
// Every stop heats the carbon discs and the airflow cools them again on the straights. A
// hard stop takes them to about 800–950°C, which is fine. Stop after stop with no straight
// in between, riding the brakes, or braking in another car's wake (less cooling air) pushes
// them past 1000°C, and then they fade: the car stops up to 22% less hard until they cool.
// The discs glow with their real temperature, a BRAKES chip shows on the dash when they get
// hot, and the engineer warns you the first time they fade.
(function (PW) {
  const UI = PW.UI, D = PW.Drive, $ = (id) => document.getElementById(id);
  const BK = (PW.Brakes = { AMB: 260, HEAT: 0.24, COOL0: 0.05, COOLV: 0.0016, FADE_T: 1000, FADE_MAX: 0.22, FADE_K: 0.0011 });
  if (!UI || !D) return;

  BK.on = () => !(PW.Settings && PW.Settings.get('brakeTemp') === false);
  BK.active = (race) => !!(race && UI.cfg && UI.cfg.drive && BK.on());

  // fraction of braking force left (1 = cool brakes)
  BK.fade = (c) => (c.bt == null || c.bt <= BK.FADE_T ? 1 : 1 - Math.min(BK.FADE_MAX, (c.bt - BK.FADE_T) * BK.FADE_K));
  const prev = D.brakeFx;
  D.brakeFx = function (race, c) { return (prev ? prev(race, c) : 1) * (c.manual && BK.active(race) ? BK.fade(c) : 1); };

  BK.step = function (race, c, dt) {
    if (c.bt == null) c.bt = 420;
    const v = c.speed || 0, still = race.formation || c.state === 'pit' || (c.pit && c.pit.phase === 'stop');
    const heat = still ? 0 : BK.HEAT * Math.max(0, c.brkF || 0) * v * (1 + 0.25 * (c.wake || 0)); // the ducts breathe the hot wake of the car ahead
    const cool = (BK.COOL0 + BK.COOLV * v * (1 - 0.6 * (c.wake || 0))) * (c.bt - BK.AMB); // turbulent air behind a car cools less
    c.bt = Math.max(BK.AMB, Math.min(1400, c.bt + (heat - cool) * dt));
    c.btMax = Math.max(c.btMax || 0, c.bt);
    if (BK.fade(c) < 0.95) {
      c.fadeT = (c.fadeT || 0) + dt;
      if (!c.fadeCall && c.fadeT > 0.6 && race.say && !race.chequered) {
        c.fadeCall = true;
        race.say('Brakes are overheating and fading! Brake a little earlier and lighter, and give them clean air to cool.', 'player', c);
      }
    }
  };

  BK.hud = function (race) {
    let el = $('hudBK');
    if (!el) { const tt = $('hudTT'); if (!tt) return; tt.insertAdjacentHTML('afterend', ' <em class="tt-chip bk-chip" id="hudBK"></em>'); el = $('hudBK'); }
    const c = race && race.player;
    if (!race || !BK.active(race) || !c || c.bt == null || c.bt < 900) { if (el.className !== 'tt-chip bk-chip') el.className = 'tt-chip bk-chip'; return; }
    const fading = BK.fade(c) < 0.97;
    el.className = 'tt-chip bk-chip on ' + (fading ? 'fade' : 'hot');
    el.textContent = 'BRAKES ' + Math.round(c.bt) + '°';
    el.title = fading ? 'Brakes fading: you stop less hard until they cool' : 'Brakes hot';
  };

  let lastT = null;
  const baseFrame = UI.frame;
  UI.frame = function (dt, ts) {
    baseFrame.call(this, dt, ts);
    const r = this.race;
    if (!r || !BK.active(r)) { lastT = null; return; }
    try {
      const c = r.player, t = r.t || 0, d = lastT == null ? 0 : t - lastT; lastT = t;
      if (c && c.manual && d > 0 && d < 0.5) BK.step(r, c, d);
      BK.hud(r);
    } catch (e) { /* never break the frame loop */ }
  };
})(window.PW);
