// PITWALL — tyre temperature (Driver mode). Your tyres leave the blankets at about 75°C
// and only grip properly inside their compound's working window. Corner and brake
// loads heat them; going slowly (safety car, a long pit lane, a gentle lap) and a wet
// track cool them. Cold tyres cost up to 8% grip, overheated ones up to 7% and they
// wear faster. The HUD shows the temperature beside TYRES: blue cold, green in the
// window, orange hot. AI cars already lose time on their out-laps in the strategy model.
// Also flat spots: a lock-up (drive.js) flat-spots the fronts, with a HUD tag, engineer
// calls, a juddering camera and extra wear until the next stop.
(function (PW) {
  const UI = PW.UI, D = PW.Drive, $ = (id) => document.getElementById(id);
  const TT = (PW.TyreTemp = {});
  // working windows (°C)
  TT.WIN = { S: [86, 112], M: [92, 116], H: [98, 122], I: [50, 80], W: [38, 62] };
  TT.BLANKET = 75; TT.AMB = 22;
  TT.on = () => !PW.Settings || PW.Settings.get('tyreTemp') !== false;

  // average "work" the reference lap puts through the tyres, per track
  const loadAt = (v, kap, dv) => (Math.hypot(v * v * Math.abs(kap), dv) / 9.81) * (v / 70) + 0.15 * (v / 70);
  TT.ref = function (tr) {
    if (tr.ttRef) return tr.ttRef;
    let sum = 0, n = 0;
    for (let i = 0; i < tr.K; i++) {
      const v = tr.v[i], vn = tr.v[(i + 1) % tr.K], dv = Math.abs(vn - v) / tr.ds * v; // dv/dt = dv/ds · v
      sum += loadAt(v, tr.kap[i], Math.min(dv, 50)) * tr.ds / Math.max(v, 1); n += tr.ds / Math.max(v, 1); // time-weighted
    }
    return (tr.ttRef = Math.max(0.2, 0.9 * sum / n)); // racing cars put about 90% of the ideal profile's load through the tyres
  };

  TT.window = (c) => TT.WIN[c.compound] || TT.WIN.M;
  TT.state = function (c) {
    const T = c.tt; if (T == null) return null;
    const [lo, hi] = TT.window(c);
    return T < lo - 2 ? 'cold' : T > hi + 2 ? 'hot' : 'ok';
  };
  TT.grip = function (c) {
    if (c.tt == null || !TT.on()) return 1;
    const [lo, hi] = TT.window(c);
    if (c.tt < lo) return 1 - Math.min(0.08, (lo - c.tt) * 0.0035);
    if (c.tt > hi) return 1 - Math.min(0.07, (c.tt - hi) * 0.004);
    return 1;
  };
  TT.active = (race) => !!(race && race.player && race.player.manual && race.track && race.track.kap && TT.on() && !(UI.cfg && UI.cfg.attract));

  TT.update = function (race) {
    const c = race.player, tr = race.track, t = race.t || 0;
    let dt = t - (race.ttT == null ? t : race.ttT); race.ttT = t;
    if (c.tt == null) { c.tt = TT.BLANKET; c.ttLoad = TT.ref(tr) * 0.6; c.ttWear = c.wear; c.ttV = c.speed || 0; c.ttCall = {}; }
    if (dt <= 0 || dt > 2) return;
    // fresh set fitted (pit stop or red flag): straight off the blankets
    if (c.wear < (c.ttWear || 0) - 3) { c.tt = TT.BLANKET; c.ttCall = {}; c.ttCold = true; }
    c.ttWear = c.wear;
    if (race.formation || c.state === 'pit' || (c.pit && c.pit.phase === 'stop')) { c.tt += (TT.BLANKET - c.tt) * Math.min(1, dt * 0.05); c.ttV = c.speed || 0; return; }
    const v = Math.max(0, c.speed || 0), i = Math.floor(PW.mod(c.dist || 0, tr.L) / tr.ds) % tr.K;
    const dv = Math.min(50, Math.abs(v - (c.ttV || 0)) / dt); c.ttV = v;
    const load = loadAt(v, tr.kap[i], dv);
    c.ttLoad += (load - c.ttLoad) * Math.min(1, dt / 9); // what the tyres have been doing over the last few seconds
    const w = (race.wx && race.wx.w) || 0;
    const target = TT.AMB + 23 + 65 * (c.ttLoad / TT.ref(tr)) - 50 * w + (PW.TrackTemp ? PW.TrackTemp.tyreFx(race) : 0); // a hot track runs hot tyres
    c.tt += (target - c.tt) * Math.min(1, dt / 16);
    const [, hi] = TT.window(c);
    if (c.tt > hi && c.wear != null) { c.wear = Math.min(100, c.wear + (c.tt - hi) * 0.004 * dt); c.ttWear = c.wear; }
    TT.radio(race, c);
  };

  TT.radio = function (race, c) {
    const st = TT.state(c), K = c.ttCall || (c.ttCall = {});
    if (!race.say || !UI.cfg || !UI.cfg.drive || race.flag === 'chequered' || race.chequered) return;
    if (st === 'cold' && !K.cold && (c.ttCold || race.t < 30)) { K.cold = true; race.say('Tyres are cold. Build the temperature, careful on the brakes for a couple of corners.', 'player', c); }
    if (st === 'ok' && K.cold && !K.warm) { K.warm = true; c.ttCold = false; race.say('Tyres are in the window now. You can push.', 'player', c); }
    if (st === 'hot') { K.hotT = (K.hotT || 0) + 1; if (K.hotT > 240 && !K.hot) { K.hot = true; race.say('Tyres are overheating. Look after them through the fast corners.', 'player', c); } }
    else K.hotT = 0;
  };

  // grip: chain onto the marbles effect
  if (D) {
    const prev = D.gripFx;
    D.gripFx = function (race, c, s, lat) { return (prev ? prev(race, c, s, lat) : 1) * (c.manual ? TT.grip(c) : 1); };
  }

  // HUD
  TT.hud = function (race) {
    let el = $('hudTT');
    if (!el) { const sm = document.querySelector('#hudWear') && document.querySelector('#hudWear').parentNode.querySelector('small'); if (!sm) return; sm.insertAdjacentHTML('beforeend', ' <em class="tt-chip" id="hudTT"></em>'); el = $('hudTT'); }
    const c = race && race.player;
    if (!race || !TT.active(race) || !c || c.tt == null) { el.className = 'tt-chip'; el.textContent = ''; return; }
    const st = TT.state(c);
    el.className = 'tt-chip on ' + st;
    el.textContent = Math.round(c.tt) + '°';
    el.title = st === 'cold' ? 'Tyres cold: less grip' : st === 'hot' ? 'Tyres overheating: less grip, more wear' : 'Tyres in their working window';
  };

  // ---------------------------------------------------------------- flat spots
  // Lock-ups (drive.js) flat-spot the fronts: the car judders, grips a little less and
  // the tyres wear faster until the next pit stop.
  TT.flatUpdate = function (race) {
    const c = race.player, t = race.t || 0;
    let dt = t - (race.flT == null ? t : race.flT); race.flT = t;
    if (c.flatWear != null && c.wear < c.flatWear - 3) { c.flat = 0; c.flatCall = 0; } // new tyres
    if (dt > 0 && dt < 2 && c.flat > 0.02 && c.state === 'run' && c.wear != null) c.wear = Math.min(100, c.wear + c.flat * 0.0008 * (c.speed || 0) * dt);
    c.flatWear = c.wear;
    const f = c.flat || 0, said = c.flatCall || 0;
    if (UI.cfg && UI.cfg.drive && race.say && !race.chequered) {
      if (f > 0.25 && said < 1) { c.flatCall = 1; race.say('Big lock-up. That\'s a flat spot on the fronts; you\'ll feel the vibration.', 'player', c); }
      else if (f > 0.7 && said < 2) { c.flatCall = 2; race.say('That flat spot is getting bad. It\'s eating the tyre: think about boxing.', 'player', c); }
    }
    document.body.classList.toggle('on-flat', f > 0.2 && c.state === 'run');
    const tag = $('flatTag'); if (tag) tag.textContent = f > 0.7 ? 'FLAT SPOT · SEVERE' : 'FLAT SPOT';
  };

  const baseFrame = UI.frame;
  UI.frame = function (dt, ts) {
    baseFrame.call(this, dt, ts);
    const race = this.race;
    try {
      if (TT.active(race) && !this.paused) TT.update(race);
      if (race && race.player && race.player.manual && !this.paused) TT.flatUpdate(race);
      else document.body.classList.remove('on-flat');
      TT.hud(race);
    } catch (e) { /* never break the frame loop */ }
  };
  const baseInit = UI.init;
  UI.init = function () {
    baseInit.call(this);
    const g = document.querySelector('.rt-gaps');
    if (g) g.insertAdjacentHTML('afterend', '<div class="flat-tag" id="flatTag">FLAT SPOT</div>');
  };
})(window.PW);
