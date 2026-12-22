// PITWALL — engine (coolant) temperature (Driver mode).
// The radiators need clean air. Running in clean air the water sits around 90–100°C,
// a little hotter at a hot circuit. Sitting close behind another car for lap after lap
// feeds the radiators hot, turbulent air and the temperature climbs. Past 118°C the
// engine protects itself and loses power (up to 3.5% top speed at 130°C) until you pull
// out of the tow, drop back a few metres or find clean air on the straight to cool it.
// The engineer warns you once when it is getting hot and again if it starts to derate.
(function (PW) {
  const UI = PW.UI, D = PW.Drive, $ = (id) => document.getElementById(id);
  const ET = (PW.EngineTemp = { BASE: 90, RANGE: 34, HOT: 112, DERATE: 118, MAXLOSS: 0.035, TAU_UP: 22, TAU_DN: 9 });
  if (!UI || !D) return;

  ET.on = () => !(PW.Settings && PW.Settings.get('engineTemp') === false);
  ET.active = (race) => !!(race && UI.cfg && UI.cfg.drive && ET.on());

  const air = (race) => (PW.TrackTemp && race.def ? PW.TrackTemp.air(race) : 23);

  // how much of the car ahead's hot air the radiators are breathing: 1 = right on its gearbox
  ET.follow = function (race, c) {
    const L = race.track.L;
    let best = 0;
    for (const o of race.cars) {
      if (o === c || o.state !== 'run') continue;
      const gap = PW.mod(o.dist - c.dist, L);
      if (gap < 3 || gap > ET.RANGE) continue;
      const near = PW.clamp((ET.RANGE - gap) / (ET.RANGE - 8), 0, 1); // full effect inside 8 m
      const inLine = PW.clamp(1 - (Math.abs((o.dlat || 0) - (c.dlat || 0)) - 1.0) / 2.4, 0, 1);
      best = Math.max(best, near * inLine);
    }
    return best;
  };

  // the temperature the water is heading for right now
  ET.target = function (race, c, fol) {
    const v = c.speed || 0, thr = c.thrEff == null ? 0.8 : c.thrEff;
    const slow = PW.clamp(1 - v / 30, 0, 1); // crawling (pit lane, behind the safety car) = little airflow
    const wet = race.wx ? race.wx.w || 0 : 0;
    return ET.BASE + (air(race) - 23) * 0.55 + 5 * thr + 34 * fol + 9 * slow - 6 * wet;
  };

  ET.loss = (c) => (c.et == null || c.et <= ET.DERATE ? 0 : Math.min(ET.MAXLOSS, (c.et - ET.DERATE) * (ET.MAXLOSS / 12)));
  const prev = D.vmaxFx;
  D.vmaxFx = function (race, c, s) { return (prev ? prev(race, c, s) : 1) * (c.manual && ET.active(race) ? 1 - ET.loss(c) : 1); };

  ET.step = function (race, c, dt) {
    if (c.et == null) c.et = ET.BASE + (air(race) - 23) * 0.55;
    const still = race.formation || (c.pit && c.pit.phase === 'stop');
    c.etFol = (c.etFol || 0) + ((still ? 0 : ET.follow(race, c)) - (c.etFol || 0)) * Math.min(1, dt * 2.5);
    const tgt = ET.target(race, c, c.etFol);
    c.et += (tgt - c.et) * Math.min(1, dt / (tgt > c.et ? ET.TAU_UP : ET.TAU_DN));
    c.etMax = Math.max(c.etMax || 0, c.et);
    if (race.chequered || !race.say) return;
    if (!c.etCall1 && c.et > ET.HOT + 1) {
      c.etCall1 = true;
      race.say('Engine temps are climbing. Pull out of the tow on the straight and give it some clean air.', 'player', c);
    } else if (!c.etCall2 && ET.loss(c) > 0.008) {
      c.etCall2 = true;
      race.say('Engine is too hot, it\'s cutting power! Drop back a few car lengths until it cools.', 'player', c);
    }
    if (c.etCall1 && c.et < ET.HOT - 8) c.etCall1 = c.etCall2 = false; // re-arm once it has properly cooled
  };

  ET.hud = function (race) {
    let el = $('hudET');
    if (!el) {
      const at = $('hudBK') || $('hudTT'); if (!at) return;
      at.insertAdjacentHTML('afterend', ' <em class="tt-chip et-chip" id="hudET"></em>'); el = $('hudET');
    }
    const c = race && race.player;
    if (!race || !ET.active(race) || !c || c.et == null || c.et < ET.HOT - 4) { if (el.className !== 'tt-chip et-chip') el.className = 'tt-chip et-chip'; return; }
    const derate = ET.loss(c) > 0.002;
    el.className = 'tt-chip et-chip on ' + (derate ? 'derate' : 'hot');
    el.textContent = 'ENGINE ' + Math.round(c.et) + '°';
    el.title = derate ? 'Engine overheating: it is cutting power until it cools. Find clean air.' : 'Engine running hot: get out of the car ahead\'s wake';
  };

  let lastT = null;
  const baseFrame = UI.frame;
  UI.frame = function (dt, ts) {
    baseFrame.call(this, dt, ts);
    const r = this.race;
    if (!r || !ET.active(r)) { lastT = null; return; }
    try {
      const c = r.player, t = r.t || 0, d = lastT == null ? 0 : t - lastT; lastT = t;
      if (c && c.manual && d > 0 && d < 0.5) ET.step(r, c, d);
      ET.hud(r);
    } catch (e) { /* never break the frame loop */ }
  };
})(window.PW);
