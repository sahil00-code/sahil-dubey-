// PITWALL — track temperature.
// The asphalt is as warm as the air at night and up to ~20°C hotter in full sun. It follows
// the sun through the race (a twilight race cools as night falls), drops under rain clouds
// and on a wet track. What it changes:
//  * Tyre wear, for everyone: a 50°C desert track wears tyres ~15% faster, a cold night
//    street track ~15% slower. Strategy (and the Strategy Oracle) see the same numbers.
//  * Your tyre temperatures (Driver mode): hot tracks push them towards overheating, cold
//    ones make it hard to get them into the window.
//  * The heat haze over the tarmac shimmers harder the hotter it is.
// The weather panel shows it, and the engineer tells you at the start when it's unusual.
(function (PW) {
  if (!PW.Race) return;
  const TK = (PW.TrackTemp = {});
  // typical air temperature on race day (°C)
  TK.AIR = {
    bahrain: 30, abudhabi: 29, jeddah: 29, lusail: 27, singapore: 30, miami: 29, vegas: 14, mexico: 21, interlagos: 24, cota: 27,
    hungaroring: 29, barcelona: 26, madring: 28, monza: 27, imola: 22, monaco: 22, baku: 24, montreal: 22, silverstone: 19, spa: 17,
    zandvoort: 18, suzuka: 22, shanghai: 21, melbourne: 21, redbull: 22, kalt: 14, porto: 25, sakura: 20,
  };
  TK.air = (race) => TK.AIR[race.def.id] ?? 23;

  // how hard the sun is beating down right now (0 at night … 1 in a clear midday sky)
  const sunNow = (race) => {
    const V = PW.View3D, L = V && V.race === race ? V.tod : null;
    let sun;
    if (L) { // a low evening sun hardly heats the asphalt: scale by how high it stands
      const d = L.sunDir || [0, 1, 0], elev = d[1] / Math.max(1e-3, Math.hypot(d[0], d[1], d[2]));
      sun = L.night > 0.5 ? 0 : PW.clamp(L.sunI / 2.6, 0, 1) * PW.clamp(elev / 0.7, 0, 1) * (1 - L.night);
    }
    else sun = { day: 1, golden: 0.5, dusk: 0.2, night: 0 }[race.cfg.tod] ?? 1;
    const rain = race.wx.rain || 0;
    return sun * (1 - PW.clamp(rain * 3, 0, 0.85));
  };
  TK.target = (race) => TK.air(race) + 21 * sunNow(race) - 11 * (race.wx.w || 0) - 1.5;

  TK.init = (race) => {
    if (race.trackT != null) return;
    race.trackT = TK.target(race);
    race.R.tempMul = TK.wearMul(race.trackT);
  };
  TK.wearMul = (t) => PW.clamp(1 + (t - 35) * 0.01, 0.85, 1.2);
  // Driver mode: how many degrees the track adds to (or takes from) your tyre temperatures
  TK.tyreFx = (race) => (race.trackT == null ? 0 : PW.clamp((race.trackT - 35) * 0.3, -8, 7));
  TK.label = (race) => (race && race.trackT != null ? ` · track ${Math.round(race.trackT)}°C` : '');

  // tyre wear, for every car (sim.js calls PW.wearRate with the race's R)
  const baseWear = PW.wearRate;
  PW.wearRate = function (car, R, w) { return baseWear.apply(this, arguments) * ((R && R.tempMul) || 1); };

  const P = PW.Race.prototype, baseStep = P.step;
  P.step = function (dt) {
    const r = baseStep.apply(this, arguments);
    try {
      TK.init(this);
      // the asphalt has thermal mass: it takes a few minutes to warm up or cool down
      this.trackT += (TK.target(this) - this.trackT) * Math.min(1, dt / 150);
      this.R.tempMul = TK.wearMul(this.trackT);
    } catch (e) { /* keep the race running */ }
    return r;
  };
  const baseOnLap = P.onLap;
  P.onLap = function (c, n, tc) {
    const r = baseOnLap.apply(this, arguments);
    if (c === this.player && n === 1 && !this.ttSaid && this.trackT != null && this.cfg.mode === 'drive' && !this.cfg.timeTrial) {
      this.ttSaid = true;
      const t = Math.round(this.trackT);
      if (t >= 44) this.say(`Track temperature is ${t} degrees. Hot one: look after the tyres, they'll overheat and wear faster.`, 'player', c);
      else if (t <= 22) this.say(`Track's only ${t} degrees. Work the tyres to get some heat in, and careful on the first laps after a stop.`, 'player', c);
    }
    return r;
  };

  // the heat haze follows the asphalt temperature
  const V = PW.View3D;
  if (V && V.build) {
    const baseBuild = V.build;
    V.build = function (race) {
      const out = baseBuild.apply(this, arguments);
      V.heatBase0 = V.heatBase || 0;
      return out;
    };
    const UI = PW.UI;
    if (UI && UI.frame) {
      const baseFrame = UI.frame;
      UI.frame = function (dt, ts) {
        const r = this.race;
        if (r && r.trackT != null && V.heatBase0 != null) V.heatBase = V.heatBase0 * PW.clamp((r.trackT - 24) / 22, 0.25, 1.4);
        baseFrame.call(this, dt, ts);
      };
    }
  }
})(window.PW);
