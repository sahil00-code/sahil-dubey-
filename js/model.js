// PITWALL — performance model shared by the live race and the Monte Carlo oracle.
//  R = race parameters { refLap, life{}, degK{}, fuelPerLap, pitLoss, abrasion, laps, wetUsed }
//  car = { compound, wear, fuel, mode, perf, skill, cons, aggr, outLap, used:Set, tyreAge, dirty }
(function (PW) {
  const C = PW.COMPOUNDS;

  // Time penalty from track wetness w (0 dry … 1 flooded) for a given compound.
  // Crossovers: slick→inter at w≈0.15, inter→wet at w≈0.75.
  PW.compoundPenalty = function (c, w) {
    const base = 9 * w;
    if (c === 'I') return base + 16 * (w - 0.45) ** 2;
    if (c === 'W') return base + 9 * (w - 0.9) ** 2 + 0.6;
    return base + 14 * w + C[c].offset * (1 - Math.min(1, w * 3));
  };

  PW.wearRate = function (car, R, w) {
    let r = (100 / R.life[car.compound]) * PW.MODES[car.mode].wear * R.abrasion * (car.wearMul || 1);
    if (!C[car.compound].slick && w < 0.35) r *= 1 + (0.35 - w) * 7; // wet tyres overheat on a drying track
    if (C[car.compound].slick && w > 0.2) r *= 0.7;
    if (car.dirty) r *= 1.06;
    return r;
  };

  PW.degPenalty = function (car, R) {
    const life = R.life[car.compound];
    let p = R.degK[car.compound] * ((car.wear / 100) * life);
    if (car.wear > 100) p += (car.wear - 100) * 0.22; // the cliff
    return p;
  };

  PW.lapTime = function (car, R, w, rnd) {
    let t = R.refLap + car.perf + car.skill
      + PW.compoundPenalty(car.compound, w)
      + PW.degPenalty(car, R)
      + Math.max(0, car.fuel) * 0.033
      + PW.MODES[car.mode].dt;
    if (car.fuel <= 0) t += 2.5; // forced lift-and-coast
    if (car.outLap) t += 1.1;     // cold tyres
    t += PW.gauss(rnd) * 0.18 * car.cons;
    return t;
  };

  PW.usedDry = (car) => { const o = []; for (const c of car.used) if (C[c].slick) o.push(c); return o; };
  PW.needsSecondCompound = (car, R) => {
    if (R.wetUsed || R.noStopRule) return false;
    let n = 0;
    for (const c of car.used) if (C[c].slick) n++;
    return n < 2;
  };

  // Cheapest dry compound to cover `rem` laps (with extra stops if needed).
  PW.bestDry = function (car, R, rem) {
    const needTwo = PW.needsSecondCompound(car, R), used = needTwo ? PW.usedDry(car) : [];
    let best = 'M', bc = Infinity;
    for (const c of ['S', 'M', 'H']) {
      const life = R.life[c] * 0.95 / R.abrasion;
      const nSt = Math.max(1, Math.ceil(rem / life)), st = rem / nSt;
      let cost = C[c].offset * rem + (R.degK[c] * st * st / 2) * nSt + (nSt - 1) * R.pitLoss;
      if (needTwo && nSt === 1 && used.length && used.every((u) => u === c)) cost += 500;
      if (cost < bc) { bc = cost; best = c; }
    }
    return best;
  };

  PW.chooseCompound = function (car, R, ctx) {
    const w = Math.max(ctx.w, ctx.wSoon || 0);
    if (w > 0.72) return 'W';
    if (w > 0.2) return 'I';
    return PW.bestDry(car, R, Math.max(1, ctx.rem));
  };

  // Strategy brain. Decides at the start of a lap whether to pit at the end of it.
  // ctx = { rem: laps remaining after this one, w, wSoon, sc }
  PW.planPit = function (car, R, ctx) {
    // Each driver/team reads the weather a little differently: aggressive ones gamble longer.
    const cc = C[car.compound], g = car.aggr - 0.5;
    const wEff = Math.max(ctx.w, car.aggr < 0.65 ? ctx.wSoon || 0 : 0);
    if (cc.slick && wEff > 0.24 + g * 0.12) return wEff > 0.72 ? 'W' : 'I';
    if (car.compound === 'I' && ctx.w > 0.82 + g * 0.08) return 'W';
    if (car.compound === 'W' && ctx.w < 0.58 - g * 0.08) return 'I';
    if (!cc.slick) {
      if (ctx.w < 0.12 + g * 0.08 && (ctx.wSoon || 0) < 0.2 && ctx.rem > 0) return PW.bestDry(car, R, ctx.rem);
      return null;
    }
    if (ctx.rem <= 0) return null;
    const wr = PW.wearRate(car, R, ctx.w);
    const needTwo = PW.needsSecondCompound(car, R);
    const endWear = car.wear + wr * (ctx.rem + 1);
    if (!needTwo && endWear <= 103 + car.aggr * 5) return null;
    if (ctx.sc && car.wear > 35 && car.tyreAge > 3 && ctx.rem > 4) return PW.bestDry(car, R, ctx.rem);
    const thr = 90 + car.aggr * 10;
    if (car.wear + wr > thr) return PW.bestDry(car, R, ctx.rem);
    if (needTwo) {
      const alt = PW.bestDry(car, R, ctx.rem);
      if (ctx.rem <= (R.life[alt] / R.abrasion) * 0.8 || ctx.rem <= 2) return alt;
    }
    return null;
  };

  // ---------------- Weather ----------------
  PW.makeWeather = function (mode, laps, r) {
    const wx = { events: [], fake: null, w: 0, rain: 0 };
    const ev = (start, dur, inten) => ({
      start, end: start + dur, inten,
      bias: (r() - 0.5) * 4, ibias: (r() - 0.5) * 0.3,
    });
    if (mode === 'wet') {
      wx.events.push(ev(-2, laps * (0.25 + r() * 0.3), 0.7 + r() * 0.25));
      wx.w = 0.8;
      if (r() < 0.5) wx.events.push(ev(laps * (0.65 + r() * 0.15), 2 + r() * 5, 0.3 + r() * 0.4));
    } else if (mode === 'mixed') {
      if (r() < 0.8) wx.events.push(ev(Math.round(laps * (0.2 + r() * 0.45)), 3 + r() * Math.max(3, laps * 0.3), 0.3 + r() * 0.65));
      else wx.fake = ev(Math.round(laps * (0.3 + r() * 0.4)), 4 + r() * 5, 0.4 + r() * 0.4);
    } else if (r() < 0.25) {
      wx.fake = ev(Math.round(laps * (0.3 + r() * 0.4)), 3 + r() * 4, 0.3 + r() * 0.3);
    }
    return wx;
  };

  PW.rainAt = function (wx, lapF) {
    let r = 0;
    for (const e of wx.events) {
      if (lapF >= e.start && lapF <= e.end) {
        r = Math.max(r, e.inten * Math.min(1, (lapF - e.start) / 0.6, (e.end - lapF) / 0.6));
      }
    }
    return r;
  };

  // What the team's meteorologist tells you. Gets sharper as rain approaches;
  // false alarms fade away.
  PW.forecast = function (wx, cur) {
    const out = [];
    for (const e of wx.events) {
      if (e.end < cur) continue;
      if (e.start <= cur) {
        out.push({ start: e.start, end: e.end, inten: e.inten, conf: 0.97, sigma: 0.8, now: true });
      } else {
        const d = e.start - cur, fade = Math.min(1, d / 8);
        out.push({
          start: e.start + e.bias * fade, end: e.end + e.bias * fade * 1.3,
          inten: PW.clamp(e.inten + e.ibias * fade, 0.1, 1),
          conf: PW.clamp(0.95 - d * 0.035, 0.5, 0.93), sigma: Math.max(0.4, d * 0.22),
        });
      }
    }
    const f = wx.fake;
    if (f && f.start - cur > 1) {
      const d = f.start - cur;
      out.push({ start: f.start + f.bias, end: f.end + f.bias, inten: f.inten, conf: PW.clamp(0.12 + d * 0.04, 0.12, 0.55), sigma: Math.max(0.5, d * 0.25) });
    }
    return out;
  };

  // Expected wetness pressure in the next lap from the forecast (for AI anticipation).
  PW.wetSoon = function (fc, cur) {
    let w = 0;
    for (const f of fc) {
      if (f.conf > 0.6 && f.start <= cur + 1.2 && f.end > cur + 0.5) w = Math.max(w, f.inten * 0.85);
    }
    return w;
  };
})(window.PW);
