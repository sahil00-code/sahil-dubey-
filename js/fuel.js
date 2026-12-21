// PITWALL — fuel follows your right foot (Driver mode races).
// Fuel use used to be a fixed amount per lap. Now it follows how you drive: the share of
// each lap you spend on the throttle sets how much you burn, so flat-out laps use a bit
// more and lifting early into the big braking zones ("lift and coast") saves some.
// A FUEL chip on the dash shows how many laps over or short you are once it's tight, the
// engineer tells you when you're short, and while you're short a LIFT cue lights up on
// the run to each big braking zone, the moment to come off the throttle and coast.
// Running dry still slows the car to a crawl. Off in time trial and online.
(function (PW) {
  const UI = PW.UI, D = PW.Drive, R = PW.Race && PW.Race.prototype, $ = (id) => document.getElementById(id);
  const FU = (PW.Fuel = { REF: 0.85, LO: 0.86, HI: 1.08, K: 0.5 });
  if (!UI || !D || !R) return;

  FU.on = () => !(PW.Settings && PW.Settings.get('fuelUse') === false);
  FU.active = (race) => { const cfg = race.cfg || {}; return !!(FU.on() && UI.cfg && UI.cfg.drive && !cfg.timeTrial && !cfg.mp && !cfg.practiceSession); };
  // burn factor for a lap from the share of it driven on the throttle
  FU.factor = (frac) => PW.clamp(1 + FU.K * (frac - FU.REF) / FU.REF, FU.LO, FU.HI);
  FU.delta = (race, c) => c.fuel / race.R.fuelPerLap - (race.laps - (c.lap || 0)); // laps of fuel over (+) or short (−)

  const baseOnLap = R.onLap;
  R.onLap = function (c, n, tc) {
    const out = baseOnLap.apply(this, arguments);
    try {
      if (c !== this.player || !c.manual || !FU.active(this) || c.state === 'dnf') return out;
      const fr = c.fuDist > 200 ? c.fuThr / c.fuDist : FU.REF;
      c.fuThr = 0; c.fuDist = 0;
      const base = this.R.fuelPerLap * PW.MODES[c.mode].fuel, f = FU.factor(fr);
      c.fuel -= base * (f - 1); // the base lap already took `base`
      c.fuLast = { frac: fr, f };
      const dl = FU.delta(this, c);
      if (dl < -0.08 && !c.fuShortSaid && n >= 1 && !this.chequered) {
        c.fuShortSaid = true;
        this.say(`We're ${(-dl).toFixed(1)} laps short on fuel. Lift and coast: come off the throttle before the big braking zones.`, 'player', c);
      } else if (dl > 0.15 && c.fuShortSaid && !c.fuOkSaid) { c.fuOkSaid = true; this.say('Fuel is OK now, you can push again.', 'player', c); }
    } catch (e) { /* never break the race */ }
    return out;
  };

  // is the car on the run to a big braking zone? (the reference speed drops hard ahead)
  FU.liftZone = function (race, c) {
    const tr = race.track, s = PW.mod(c.dist, tr.L), v = c.speed || 0;
    if (v < 45) return false;
    const vNear = tr.speedAt(s + Math.max(30, v * 0.9)), vFar = tr.speedAt(s + v * 2.6);
    return vFar < v * 0.62 && vNear > v * 0.9; // a big stop is coming, but not braking yet
  };

  FU.hud = function (race) {
    let el = $('hudFU');
    if (!el) { const a = $('hudWD') || $('hudBK') || $('hudTT'); if (!a) return; a.insertAdjacentHTML('afterend', ' <em class="tt-chip fu-chip" id="hudFU"></em>'); el = $('hudFU'); }
    const c = race && race.player;
    if (!race || !c || !FU.active(race) || c.state !== 'run' || race.formation) { if (el.className !== 'tt-chip fu-chip') el.className = 'tt-chip fu-chip'; return; }
    const dl = FU.delta(race, c), lift = dl < 0 && race.flag === 'green' && FU.liftZone(race, c);
    let cls = 'tt-chip fu-chip', txt = '';
    if (lift) { cls += ' on lift'; txt = 'LIFT'; }
    else if (dl < 0.25) { cls += ' on ' + (dl < 0 ? 'short' : 'tight'); txt = `FUEL ${dl >= 0 ? '+' : ''}${dl.toFixed(1)}`; }
    if (el.className !== cls) el.className = cls;
    if (el.textContent !== txt) el.textContent = txt;
    el.title = lift ? 'Lift and coast: come off the throttle now and coast to the braking point' : 'Laps of fuel over (+) or short (−) at this rate';
  };

  let lastT = null;
  const baseFrame = UI.frame;
  UI.frame = function (dt, ts) {
    baseFrame.call(this, dt, ts);
    const r = this.race;
    if (!r || !FU.active(r)) { lastT = null; if (r) FU.hud(null); return; }
    try {
      const c = r.player, t = r.t || 0, d = lastT == null ? 0 : t - lastT; lastT = t;
      if (c && c.manual && c.state === 'run' && d > 0 && d < 0.5 && !r.formation) {
        const ds = (c.speed || 0) * d;
        c.fuThr = (c.fuThr || 0) + (c.thrEff || 0) * ds; c.fuDist = (c.fuDist || 0) + ds;
      }
      FU.hud(r);
    } catch (e) { /* never break the frame loop */ }
  };
})(window.PW);
