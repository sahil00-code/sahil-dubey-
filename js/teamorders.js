// PITWALL — team orders (Driver mode races).
// Your teammate isn't just another car. When the two of you run nose to tail and one is
// clearly quicker (fresher tyres or faster laps), the pit wall steps in:
//  - if your teammate is faster and stuck behind you, the engineer asks you to let them
//    through. Lift on a straight or move off the line and let them by within a minute:
//    the team thanks you. Ignore it and it's noted, and in career mode it costs you
//    reputation (obeying earns a little);
//  - if you're the faster one stuck behind, the team tells your teammate to let you
//    through: they back off for up to half a minute so you can pass.
// At most two orders a race, never on the first two laps or the last one, and not in
// practice, time trial or online. A TEAM ORDER banner shows on screen while one is live.
(function (PW) {
  const UI = PW.UI, R = PW.Race && PW.Race.prototype;
  const TO = (PW.TeamOrders = { MAX: 2, OBEY_T: 60, YIELD_T: 30, YIELD_K: 0.12 });
  if (!UI || !R) return;
  const flash = (t, cls, ms) => UI.flashDrive && UI.flashDrive(t, cls, ms);

  TO.on = () => !(PW.Settings && PW.Settings.get('teamOrders') === false);
  TO.eligible = function (race) {
    const cfg = race.cfg || {}, P = race.player;
    return !!(P && P.manual && TO.on() && UI.cfg && UI.cfg.drive && !cfg.timeTrial && !cfg.mp && !cfg.practiceSession && !race.formation && !race.chequered);
  };
  TO.mate = (race) => { const P = race.player; return P && race.cars.find((c) => c !== P && c.team === P.team); };
  // seconds the car behind is from the car ahead (positive), by track distance
  const gapT = (race, ahead, behind) => (ahead.dist - behind.dist) / Math.max(10, behind.speed || 40);
  const quicker = (a, b) => { // is a clearly quicker than b right now?
    const la = a.lastLap, lb = b.lastLap, fresh = (b.wear || 0) - (a.wear || 0);
    return (la && lb && la < lb - 0.35) || fresh > 22;
  };

  const baseOnLap = R.onLap;
  R.onLap = function (c, n, tc) {
    const out = baseOnLap.apply(this, arguments);
    try {
      const P = this.player;
      if (c !== P || !TO.eligible(this) || this.flag !== 'green' || P.state !== 'run') return out;
      const st = this.tOrd || (this.tOrd = { n: 0, close: 0, who: null, active: null });
      const M = TO.mate(this);
      if (!M || M.state !== 'run' || st.active || st.n >= TO.MAX || n < 2 || n >= this.laps - 1) { st.close = 0; return out; }
      const behind = M.dist < P.dist && M.dist > P.dist - this.track.L * 0.5 && gapT(this, P, M) < 1.0;
      const ahead = M.dist > P.dist && M.dist < P.dist + this.track.L * 0.5 && gapT(this, M, P) < 1.0;
      const who = behind && quicker(M, P) ? 'mate' : ahead && quicker(P, M) ? 'you' : null;
      if (!who || st.who !== who) { st.close = who ? 1 : 0; st.who = who; return out; } // a new pairing: this lap is the first of two
      st.who = who; st.close++;
      if (st.close < 2) return out; // two laps in a row before the team steps in
      st.close = 0; st.n++;
      st.active = { kind: who, mate: M, t0: this.t };
      const why = (a, b) => ((b.wear || 0) - (a.wear || 0) > 22 ? 'on fresher tyres' : 'quicker right now');
      if (who === 'mate') {
        this.say(`Team order: let ${M.code} through, they're ${why(M, P)}. Lift on the next straight or move off the line.`, 'player', P);
        flash(`TEAM ORDER · LET ${M.code} THROUGH`, 'warn', 3200);
      } else {
        this.say(`We've told ${M.code} to let you through. They'll back off, so go for it.`, 'player', P);
        flash(`TEAM ORDER · ${M.code} WILL LET YOU BY`, 'info', 3200);
      }
    } catch (e) { /* never break the race */ }
    return out;
  };

  const baseStep = R.step;
  R.step = function (dt) {
    const out = baseStep.apply(this, arguments);
    const st = this.tOrd, a = st && st.active;
    if (!a) return out;
    try {
      const P = this.player, M = a.mate, el = this.t - a.t0;
      const end = (note) => { st.active = null; if (note) this.say(note, 'player', P); };
      if (!P || P.state !== 'run' || M.state !== 'run' || this.flag !== 'green' && el > 5 || this.chequered) { end(null); return out; }
      if (a.kind === 'mate') {
        if (M.dist > P.dist + 8) { this.teamPlay = (this.teamPlay || 0) + 1; end('Thanks, that\'s the right call for the team.'); flash('TEAM ORDER · DONE', 'info', 1800); }
        else if (el > TO.OBEY_T) { this.teamPlay = (this.teamPlay || 0) - 1; end(`You didn't let ${M.code} through. That's noted, we'll talk about it after the race.`); flash('TEAM ORDER IGNORED', 'bad', 2200); }
      } else {
        if (P.dist > M.dist + 8) { end(`Good, you're through. Now get after the car ahead.`); flash('TEAM ORDER · DONE', 'info', 1800); }
        else if (el > TO.YIELD_T) end(`${M.code} has been released, you couldn't make it stick.`);
        else if (M.dist > P.dist && M.dist - P.dist < 120) { // the teammate backs off and gives you room
          M.dist -= (M.speed || 0) * dt * TO.YIELD_K;
          M.yieldTo = P.id;
        }
      }
    } catch (e) { st.active = null; }
    return out;
  };

  // career: a team player earns a little reputation, ignoring orders costs some
  const CA = PW.Career;
  if (CA && CA.record) {
    const baseRec = CA.record;
    CA.record = function (race) {
      const res = baseRec.apply(this, arguments);
      try {
        const k = race && race.teamPlay;
        if (res !== null && k && CA.data && CA.data.driver) {
          const d = k > 0 ? Math.min(2, k) : Math.max(-6, k * 3);
          CA.data.driver.rep = PW.clamp(CA.data.driver.rep + d, 0, 100);
          if (CA.data.last) CA.data.last.dRep = (CA.data.last.dRep || 0) + d;
          if (CA.save) CA.save();
        }
      } catch (e) { /* ignore */ }
      return res;
    };
  }
})(window.PW);
