// PITWALL — AI cars defend (Driver mode races).
// The car right in front of you no longer just holds the racing line. Close up behind it
// on the run to a corner and it may make one move to cover the inside: it moves over
// before the braking zone and stays there through the apex. Diving down the inside then
// means a bump, so go round the outside, or hang back and use the better exit: the
// defending car's tighter line costs it speed out of the corner, ready for a switchback.
// One move per corner, never in the braking zone itself, and some drivers defend more
// often than others. Not in time trial, practice or online.
(function (PW) {
  const V = PW.View3D, UI = PW.UI, R = PW.Race && PW.Race.prototype;
  const DF = (PW.Defend = { GAP: 24, NEAR: 45, FAR: 230, INSIDE: 3.6, EXIT_K: 0.06 });
  if (!V || !UI || !R) return;

  DF.on = () => !(PW.Settings && PW.Settings.get('aiDefend') === false);
  DF.active = (race) => {
    const cfg = race.cfg || {}, P = race.player;
    return !!(P && P.manual && P.state === 'run' && DF.on() && UI.cfg && UI.cfg.drive && !cfg.timeTrial && !cfg.mp && !cfg.practiceSession && race.flag === 'green' && !race.formation);
  };
  // the next corner ahead of s and the distance to its apex
  DF.next = (tr, s) => {
    let best = null, bd = Infinity;
    for (const cn of tr.corners) { const d = PW.mod(cn.s - s, tr.L); if (d < bd) { bd = d; best = cn; } }
    return best ? { cn: best, d: bd } : null;
  };
  const hash = (a, b) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };
  // how keen each driver is to defend (0.35 … 0.85), fixed per car
  const keen = (c) => 0.35 + 0.5 * hash(c.id + 1, 7);

  V.latFx = (function (prev) {
    return function (race, c, s, target, m) {
      if (prev) target = prev(race, c, s, target, m);
      if (c.manual || c.remote || c.state !== 'run') return target;
      const d = c.def;
      if (d) { // committed: hold the inside until past the apex
        const past = PW.mod(PW.mod(s, race.track.L) - d.apex, race.track.L);
        if (past > 25 && past < race.track.L / 2) { c.def = null; c.defLast = d.n; return target; }
        return d.lat;
      }
      if (!DF.active(race)) return target;
      const P = race.player, gap = c.dist - P.dist;
      if (gap < 2 || gap > DF.GAP) return target;
      const tr = race.track, nx = DF.next(tr, PW.mod(s, tr.L));
      if (!nx || nx.d < DF.NEAR || nx.d > DF.FAR || c.defLast === nx.cn.n) return target;
      c.defLast = nx.cn.n; // one decision per corner
      if (hash(c.id + 3, nx.cn.n + (race.leaderLap || 0) * 17) > keen(c)) return target;
      c.def = { n: nx.cn.n, apex: nx.cn.s, lat: nx.cn.dir * DF.INSIDE, t: race.t };
      if (!race.defSaid && race.say) { race.defSaid = true; race.say(`${c.code} is covering the inside. Go round the outside, or get a better exit and switch back.`, 'player', P); }
      if (UI.flashDrive) UI.flashDrive(`${c.code} DEFENDS THE INSIDE`, 'info', 1200);
      return c.def.lat;
    };
  })(V.latFx);

  // the tighter, defensive line costs speed on the way out of the corner
  const baseStep = R.step;
  R.step = function (dt) {
    const out = baseStep.apply(this, arguments);
    try {
      const L = this.track.L;
      for (const c of this.cars) {
        if (!c.def || c.state !== 'run') continue;
        const rel = PW.mod(PW.mod(c.dist, L) - c.def.apex + L / 2, L) - L / 2; // −: before the apex, +: after
        if (rel > -30 && rel < 60) c.dist -= (c.speed || 0) * dt * DF.EXIT_K;
      }
    } catch (e) { /* never break the race */ }
    return out;
  };
})(window.PW);
