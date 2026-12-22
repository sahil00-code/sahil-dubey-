// PITWALL — tyre graining (Driver mode).
// Slide a slick tyre while it is still below its working window (early in a stint, after
// the safety car, on a cool track) and the rubber tears into little rolls on the surface
// instead of gripping. The car understeers and loses up to 6% grip. It does not last: keep
// the tyre in its window and drive smoothly and the grained layer wears away in a lap or two.
// A soft tyre grains more easily than a hard one; the wet and intermediate tyres don't.
// A GRAIN chip shows on the dash and the engineer tells you when it starts and when it clears.
(function (PW) {
  const UI = PW.UI, D = PW.Drive, $ = (id) => document.getElementById(id);
  const GR = (PW.Graining = { MAXLOSS: 0.06, BUILD: 0.16, CLEAN: 0.0075, SOFT: { S: 1.25, M: 1, H: 0.7 } });
  if (!UI || !D) return;

  GR.on = () => !(PW.Settings && PW.Settings.get('graining') === false) && !(PW.Settings && PW.Settings.get('tyreTemp') === false);
  GR.active = (race) => !!(race && UI.cfg && UI.cfg.drive && !UI.cfg.attract && GR.on() && PW.TyreTemp);

  GR.grip = (c) => 1 - GR.MAXLOSS * (c.gr || 0);
  const prev = D.gripFx;
  D.gripFx = function (race, c, s, lat) { return (prev ? prev(race, c, s, lat) : 1) * (c.manual && GR.active(race) ? GR.grip(c) : 1); };

  GR.step = function (race, c, dt, slide) {
    if (c.grWear == null) c.grWear = c.wear || 0;
    if ((c.wear || 0) < c.grWear - 3) { c.gr = 0; c.grCall = false; } // a fresh set
    c.grWear = c.wear || 0;
    const soft = GR.SOFT[c.compound];
    if (!soft || c.tt == null) { c.gr = Math.max(0, (c.gr || 0) - dt * 0.05); return; } // wets and inters: no graining
    const [lo, hi] = PW.TyreTemp.window(c);
    const cold = PW.clamp((lo + 6 - c.tt) / 14, 0, 1); // the colder the rubber, the more it tears
    const dry = 1 - PW.clamp(((race.wx && race.wx.w) || 0) * 3, 0, 1);
    let g = c.gr || 0;
    if (slide > 0.15 && cold > 0) g += GR.BUILD * soft * cold * dry * (slide - 0.1) * dt * (1 - g * 0.6);
    // the grained layer wears off once the tyre is working: quicker in the window, quickest when hot
    const warm = c.tt >= lo - 2 ? (c.tt > hi ? 1.6 : 1) : 0.25;
    g -= GR.CLEAN * warm * (slide > 0.35 ? 0.3 : 1) * dt;
    c.gr = PW.clamp(g, 0, 1);
    c.grMax = Math.max(c.grMax || 0, c.gr);
    if (!race.say || race.chequered) return;
    if (!c.grCall && c.gr > 0.35) {
      c.grCall = true;
      race.say('We\'ve got graining on the fronts. Easy on the steering, get some heat in them and it will clean up in a lap or two.', 'player', c);
    } else if (c.grCall && c.gr < 0.06) {
      c.grCall = false;
      race.say('Graining has cleared. Tyres are good again.', 'player', c);
    }
  };

  GR.hud = function (race) {
    let el = $('hudGR');
    if (!el) { const tt = $('hudTT'); if (!tt) return; tt.insertAdjacentHTML('afterend', ' <em class="tt-chip gr-chip" id="hudGR"></em>'); el = $('hudGR'); }
    const c = race && race.player;
    if (!race || !GR.active(race) || !c || (c.gr || 0) < 0.12) { if (el.className !== 'tt-chip gr-chip') el.className = 'tt-chip gr-chip'; return; }
    el.className = 'tt-chip gr-chip on' + (c.gr > 0.5 ? ' bad' : '');
    el.textContent = 'GRAIN ' + Math.round(c.gr * 100) + '%';
    el.title = 'Front tyres grained: about ' + (GR.MAXLOSS * c.gr * 100).toFixed(1) + '% less grip until it wears off';
  };

  let lastT = null;
  const baseFrame = UI.frame;
  UI.frame = function (dt, ts) {
    baseFrame.call(this, dt, ts);
    const r = this.race;
    if (!r || !GR.active(r)) { lastT = null; return; }
    try {
      const c = r.player, t = r.t || 0, d = lastT == null ? 0 : t - lastT; lastT = t;
      if (c && c.manual && d > 0 && d < 0.5) {
        const still = r.formation || c.state === 'pit' || (c.pit && c.pit.phase === 'stop');
        GR.step(r, c, d, still ? 0 : (D.hud && D.hud.slide) || 0);
      }
      GR.hud(r);
    } catch (e) { /* never break the frame loop */ }
  };
})(window.PW);
