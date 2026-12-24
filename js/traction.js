// PITWALL — wheelspin (Driver mode).
// Braking has always had a limit (lock-ups); now the throttle does too. The rear tyres can
// only put so much power down on top of the cornering load they already carry. Ask for more
// and they spin up:
//   * assists Off: the rears spin. You lose drive (a spinning tyre pushes less than one at
//     the limit), they squeal and heat up, and a WHEELSPIN tag shows. Feed the throttle in
//     out of slow corners instead of flooring it.
//   * Full and Medium assists act as traction control: the throttle is trimmed to exactly
//     what the tyres can take, so you never spin and lose only a little drive.
// The limit is lower on a wet track, on cold rear tyres and off the line (a launch on
// cold tyres with low downforce), and it rises with speed as downforce builds. Only your
// car: the AI drivers are assumed to be feeding it in perfectly. Options → Gameplay → Wheelspin.
(function (PW) {
  const D = PW.Drive, UI = PW.UI;
  if (!D || !UI) return;
  const TR = (PW.Traction = { REAR: 0.66, MARGIN: 1.05, WET: 0.28, LAUNCH: 0.78, LOSS: 0.45, HEAT: 7, TC: 1.15 });
  TR.on = () => !PW.Settings || PW.Settings.get('wheelspin') !== false;

  // how much the rears can take right now, as a factor on the car's grip (wet, cold, launch)
  TR.limit = function (race, c, grip, v) {
    const w = (race.wx && race.wx.w) || 0, wet = c.compound === 'I' || c.compound === 'W' ? 0.35 : 1; // wet tyres were made for it
    let L = grip * (1 - TR.WET * w * wet);
    if (c.tt != null && PW.TyreTemp && PW.TyreTemp.window) { // cold rears: harder to put the power down than to turn
      const win = PW.TyreTemp.window(c); if (win && c.tt < win[0]) L *= 1 - Math.min(0.15, (win[0] - c.tt) * 0.006);
    }
    if (v < 12) L *= TR.LAUNCH + (1 - TR.LAUNCH) * (v / 12); // off the line
    return L;
  };

  D.tractionFx = function (race, c, thr, dem, aLat, grip, v, dt, off) {
    if (!TR.on() || c !== race.player || race.formation || dem <= 0.01 || off) return thr;
    // friction ellipse: only the rears drive (about two thirds of the grip), all four turn
    const G = TR.limit(race, c, grip, v), Lx = G * TR.REAR, Ly = G * TR.MARGIN, H = D.hud || {};
    const ly = Math.min(1, aLat / Ly), use = Math.hypot(dem / Lx, ly);
    TR.last = { use, dem, Lx, aLat, v };
    if (use <= 1) { c.spin = Math.max(0, (c.spin || 0) - dt * 3); H.spin = c.spin; return thr; }
    if (D.assist !== 'off') { // traction control: steps in just past the limit, so it costs very little
      if (use <= TR.TC) return thr;
      const room = Lx * TR.TC * Math.sqrt(Math.max(0, 1 - ly * ly / (TR.TC * TR.TC)));
      c.spin = 0; H.spin = 0; H.tc = 1;
      return thr * Math.max(0.15, Math.min(1, room / dem));
    }
    const r = Math.min(1, (use - 1) / 0.22);
    c.spin = Math.max(r, (c.spin || 0) - dt * 3); H.spin = c.spin;
    H.slide = Math.max(H.slide || 0, 0.55 * c.spin); // the rears squeal
    if (c.tt != null) c.tt += c.spin * TR.HEAT * dt; // and cook
    TR.spinT = (TR.spinT || 0) + (c.spin > 0.3 ? dt : 0);
    if (TR.spinT > 1.5 && !race.spinSaid) { race.spinSaid = true; race.say('Wheelspin out of the slow corners. Feed the throttle in, don\'t floor it.', 'player', c); }
    return thr * (1 - TR.LOSS * c.spin);
  };

  // wet starts: the AI fight wheelspin off the line too. On a wet grid every AI launch is a
  // little slower and some drivers bog down badly, so a good getaway can gain places
  TR.wetStart = function (race) {
    const w = (race.wx && race.wx.w) || 0;
    race.wetStartDone = true;
    if (!TR.on() || w < 0.15 || race.cfg.mode !== 'drive') return 0;
    const rnd = Math.random; // not the race's own generator, so nothing else in the race shifts
    let bog = 0;
    for (const c of race.cars) {
      if (c === race.player || c.launch == null) continue;
      const k = rnd();
      c.launch *= 1 + w * (0.08 + 0.55 * k * k * k); // most a touch slower, a few much slower
      if (k > 0.8) bog++;
    }
    TR.bogged = bog;
    return bog;
  };

  // WHEELSPIN tag by the gaps (on while the rears are spinning)
  const baseFrame = UI.frame;
  UI.frame = function (dt) {
    const out = baseFrame.apply(this, arguments);
    const race = this.race, H = D.hud || {};
    if (race && !race.wetStartDone && race.t < 1) TR.wetStart(race);
    let el = document.getElementById('hudSpin');
    if (!el) {
      const at = document.getElementById('hudET') || document.getElementById('hudTT');
      if (!at) return out;
      at.insertAdjacentHTML('afterend', ' <em class="tt-chip spin-chip" id="hudSpin">WHEELSPIN</em>'); el = document.getElementById('hudSpin');
    }
    const on = !!(race && race.player && race.cfg.mode === 'drive' && TR.on() && (H.spin || 0) > 0.25);
    if (el.classList.contains('on') !== on) el.classList.toggle('on', on);
    H.tc = 0;
    return out;
  };
})(window.PW);
