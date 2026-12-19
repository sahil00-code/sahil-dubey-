// PITWALL — track evolution: the racing line rubbers in.
// A street circuit starts green and dusty: grip is down about 4% on the first laps and builds
// as the field lays rubber on the line, lap after lap. Permanent circuits start part rubbered
// and lose less (about 1.5%). Heavy rain washes the rubber away and the track goes green again
// once it dries. It slows the AI just as it costs you grip, so the whole field's lap times
// drop together through the race. The weather panel shows how rubbered-in the line is, and
// the engineer calls it on the radio.
(function (PW) {
  if (!PW.Race) return;
  const TE = (PW.TrackEvo = { STREET_LOSS: 0.04, PERM_LOSS: 0.015, STREET_LAPS: 14, PERM_LAPS: 22, AI_K: 0.45 });
  const street = (race) => (PW.StreetCity ? PW.StreetCity.isStreet(race.def) : /street/i.test(race.def.place || ''));
  TE.active = (race) => !race.cfg.timeTrial && !race.cfg.mp && !(PW.Settings && PW.Settings.get('trackEvo') === false);
  TE.init = (race) => {
    if (race.evo != null) return;
    const st = street(race);
    race.evoStreet = st;
    race.evo = TE.active(race) ? (st ? 0 : 0.35) : 1;
    race.evoSaid = {};
  };
  // grip lost to a green track right now (0 … STREET_LOSS), less on a wet track where rubber doesn't matter
  TE.loss = (race) => {
    TE.init(race);
    if (race.evo >= 1) return 0;
    return (race.evoStreet ? TE.STREET_LOSS : TE.PERM_LOSS) * (1 - race.evo) * (1 - PW.clamp(race.wx.w * 1.5, 0, 1));
  };
  TE.label = (race) => { if (!race || !TE.active(race)) return ''; TE.init(race); return ` · line ${Math.round(race.evo * 100)}% rubbered`; };

  const P = PW.Race.prototype;
  const baseLap = P.lapTime;
  P.lapTime = function (c) {
    const t = baseLap.apply(this, arguments);
    return c.manual ? t : t + this.R.refLap * TE.loss(this) * TE.AI_K;
  };
  const baseOnLap = P.onLap;
  P.onLap = function (c, n, tc) {
    const r = baseOnLap.apply(this, arguments);
    TE.init(this);
    if (!TE.active(this) || c.state === 'dnf') return r;
    if (this.wx.w < 0.3) {
      const was = this.evo, runners = Math.max(1, this.cars.filter((x) => x.state !== 'dnf').length);
      this.evo = Math.min(1, this.evo + 1 / (runners * (this.evoStreet ? TE.STREET_LAPS : TE.PERM_LAPS)));
      const S = this.evoSaid, me = this.player;
      if (me && !this.chequered) {
        if (was < 0.5 && this.evo >= 0.5 && !S.half) { S.half = true; this.say('Track\'s rubbering in. Grip is coming up, lap times will keep dropping.', 'player', me); }
        else if (was < 0.9 && this.evo >= 0.9 && !S.full) { S.full = true; this.say('The racing line is fully rubbered in now. Stay on it: off-line is still dusty.', 'player', me); }
      }
    }
    if (c === this.player && n === 1 && this.evo < 0.2 && !this.evoSaid.green) { this.evoSaid.green = true; this.say('Green track today: the street circuit is dusty, so grip will build every lap.', 'player', c); }
    return r;
  };
  const baseStep = P.step;
  P.step = function (dt) {
    const r = baseStep.apply(this, arguments);
    if (this.evo != null && this.evo > 0 && this.wx.rain > 0.25 && TE.active(this)) { // heavy rain washes the line clean in a few minutes
      const was = this.evo;
      this.evo = Math.max(0, this.evo - dt * this.wx.rain * 0.006);
      if (was >= 0.3 && this.evo < 0.3 && this.player && !this.evoSaid.wash) { this.evoSaid.wash = true; this.say('This rain is washing the rubber off the line. It\'ll be green again when it dries.', 'player', this.player); }
    }
    return r;
  };

  // Driver mode: the same loss on your grip
  const D = PW.Drive;
  if (D) {
    const prev = D.gripFx;
    D.gripFx = function (race, c, s, lat) { return (prev ? prev(race, c, s, lat) : 1) * (c.manual ? 1 - TE.loss(race) : 1); };
  }
})(window.PW);
