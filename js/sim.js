// PITWALL — live race engine. Cars move along the track's speed profile scaled
// to their target lap time; traffic, DRS, pit lane, safety cars, weather and
// incidents are resolved every step.
(function (PW) {
  const C = PW.COMPOUNDS;
  const crossed = (s0, s1, x) => (s1 >= s0 ? s0 < x && x <= s1 : x > s0 || x <= s1);
  const MECH = ['Power unit', 'Hydraulics', 'Gearbox', 'Brakes', 'Electronics'];

  PW.Race = class Race {
    constructor(cfg) {
      this.cfg = cfg;
      this.def = PW.CIRCUITS.find((c) => c.id === cfg.circuit) || PW.CIRCUITS[0];
      this.track = PW.buildTrack(this.def);
      this.seed = cfg.seed ?? ((Math.random() * 2 ** 31) | 0);
      this.rnd = PW.rng(this.seed);
      this.laps = cfg.laps;
      const sc = PW.clamp(cfg.laps / 52, 0.35, 1);
      this.R = {
        refLap: this.track.refLap, life: {}, degK: {}, fuelPerLap: 1.7,
        pitLoss: this.def.pitLoss, abrasion: this.def.abrasion, laps: cfg.laps, wetUsed: false,
      };
      for (const k in C) { this.R.life[k] = C[k].life * sc; this.R.degK[k] = C[k].degK / sc; }
      this.M = 50; // timing points per lap
      this.firstCross = [];
      this.t = 0;
      this.flag = 'green'; this.flagLaps = 0; this.sc = null;
      this.radio = []; this.finishOrder = []; this.chequered = false; this.over = false;
      this.leaderLap = 0; this.leadDist = 0; this.fastest = null;
      this.autoEngineer = !!cfg.autoEngineer;
      this.wx = PW.makeWeather(cfg.weather, cfg.laps, this.rnd);
      const ch = cfg.challenge;
      if (ch) { // challenge: scripted weather, and short races can waive the two-compound rule
        if (ch.rain) { this.wx.events = ch.rain.map((e) => ({ start: e.start, end: e.start + e.dur, inten: e.inten, bias: 0, ibias: 0 })); this.wx.fake = null; this.wx.w = ch.wet || 0; }
        if (ch.noStopRule) this.R.noStopRule = true;
      }
      this.fc = PW.forecast(this.wx, 0);
      if (this.wx.w > 0.1) this.R.wetUsed = true;
      this.makeCars(cfg);
      for (const c of this.cars) c.era = cfg.era === '2024' ? '2024' : '2026'; // which car shape the 3D view builds
      if (cfg.mp) { // online: only the human players race; the rest of the field sits out
        this.wx.fake = null; this.wx.events = []; this.fc = [];
        for (const c of this.cars) if (c.absent) Object.assign(c, { state: 'dnf', dnfT: -1e9, dnfReason: 'Not running' });
      }
      if (cfg.timeTrial) { // solo: park the field out of sight, put the player on a flying out-lap
        this.wx.fake = null; this.wx.events = []; this.fc = [];
        for (const c of this.cars) if (!c.isPlayer) Object.assign(c, { state: 'dnf', dnfT: -1e9, dnfReason: 'Not running' });
        const P = this.player;
        Object.assign(P, { dist: -280, speed: 58, dlat: PW.Drive.lineLat(this.track, -280), psi: 0, compound: cfg.tyre && PW.COMPOUNDS[cfg.tyre].slick ? cfg.tyre : 'S', fuel: 6, mode: 'push' });
        P.used = new Set([P.compound]); P.stints = [{ c: P.compound, from: 0, to: null }];
        P.target = this.lapTime(P);
        this.radio.length = 0;
      }
    }

    // ---------------- setup ----------------
    makeCars(cfg) {
      const r = this.rnd;
      this.cars = [];
      let id = 0;
      for (const team of PW.TEAMS) {
        team.drivers.forEach((d, di) => {
          this.cars.push({
            id: id++, team, name: d[0], code: d[1], color: team.color,
            perf: team.perf, skill: d[2], cons: 0.8 + r() * 0.5, aggr: r(),
            isPlayer: team.id === cfg.team && di === (cfg.driver || 0),
          });
        });
      }
      const mp = cfg.mp;
      if (mp) { // online: equal cars; other players are remote cars driven from their live data
        const H = new Map(mp.humans.map((h) => [h.car, h]));
        for (const c of this.cars) {
          const h = H.get(c.id);
          if (!h) { c.absent = true; continue; }
          Object.assign(c, { perf: 0, skill: 0, name: h.name, code: h.code, livery: h.liv || null, num: h.liv && h.liv.num != null ? h.liv.num : undefined });
          if (!c.isPlayer) Object.assign(c, { remote: true, peer: h.peer });
        }
      }
      if (cfg.livery) for (const c of this.cars) if (c.isPlayer) { c.livery = cfg.livery; if (c.num == null && cfg.livery.num != null) c.num = cfg.livery.num; }
      const ca = cfg.career;
      if (ca) for (const c of this.cars) { // career: your driver in seat one, rival and own-team development
        c.perf += (ca.dev && ca.dev[c.team.id]) || 0;
        if (c.team.id === cfg.team && ca.upg) c.perf += ca.upg.perf;
        if (c.isPlayer) Object.assign(c, { name: ca.name, code: ca.code, skill: ca.skill, num: ca.num });
      }
      // AI difficulty (Driver mode): shifts every rival's pace by a share of the lap.
      // Challenges and online races keep their calibrated field.
      const AI_LVL = { rookie: 0.03, easy: 0.015, normal: 0, hard: -0.008, pro: -0.016 };
      const lvl = cfg.drive && !cfg.challenge && !cfg.mp && PW.Settings ? AI_LVL[PW.Settings.get('aiLevel')] || 0 : 0;
      this.aiLevel = lvl;
      if (lvl) for (const c of this.cars) if (!c.isPlayer) c.skill += lvl * this.R.refLap;
      // Qualifying
      const q = this.cars.map((c) => ({ c, t: this.R.refLap + c.perf + c.skill + PW.gauss(r) * 0.22 + (c.absent ? 1000 : 0) }));
      if (cfg.playerQ != null) { const pe = q.find((e) => e.c.isPlayer); if (pe) { pe.t = cfg.playerQ; pe.c.qDriven = true; } } // your own qualifying lap
      q.sort((a, b) => a.t - b.t);
      const ch = cfg.challenge;
      if (ch && ch.grid) { const pi = q.findIndex((e) => e.c.isPlayer); if (pi >= 0) { const [pe] = q.splice(pi, 1); q.splice(Math.min(q.length, ch.grid - 1), 0, pe); } }
      q.forEach((e, i) => { e.c.grid = i + 1; e.c.qTime = e.t; });
      this.poleTime = q[0].t;

      const w0 = this.wx.w;
      for (const c of this.cars) {
        let tyre;
        if (w0 > 0.1) tyre = w0 > 0.75 ? 'W' : 'I';
        else if (c.grid <= 10) tyre = r() < 0.6 ? 'M' : 'S';
        else tyre = ['H', 'H', 'M', 'S'][Math.floor(r() * 4)];
        if (c.isPlayer && cfg.tyre) {
          tyre = cfg.tyre;
          if (w0 > 0.1 && C[tyre].slick) { tyre = w0 > 0.75 ? 'W' : 'I'; this.wetSwap = tyre; }
        }
        Object.assign(c, {
          dist: -((c.grid - 1) * 8 + 4), prevDist: 0, lap: 0, lapStart: 0, lastLap: null, best: null,
          compound: tyre, wear: 0, tyreAge: 0, fuel: this.R.fuelPerLap * this.laps + 0.8, mode: 'std',
          used: new Set([tyre]), stints: [{ c: tyre, from: 0, to: null }], pits: 0,
          state: 'run', pitCall: null, schedule: null, outLap: false,
          cross: [], lastK: -1, speed: 0, launch: 0.85 + r() * 0.3,
          gapHist: [], posHist: [], dirtyT: 0, dirty: false,
          passTarget: -1, passUntil: 0, boostUntil: -1e9, nextTry: 0,
          aheadGap: Infinity, aheadGapT: Infinity, zoneHit: null, chunkHit: false,
        });
        if (ch && !c.isPlayer && ch.fieldTyre && C[tyre].slick) { tyre = ch.fieldTyre; c.compound = tyre; c.used = new Set([tyre]); c.stints = [{ c: tyre, from: 0, to: null }]; }
        if (ch && c.isPlayer && ch.wear) { c.wear = ch.wear; c.tyreAge = Math.round(ch.wear / 4); }
        if (ch && c.isPlayer && ch.fuel) c.fuel = this.R.fuelPerLap * this.laps * ch.fuel; // short-fuelled: must save
        if (ch && c.isPlayer && ch.dmg) c.dmg = { fwL: 0, fwR: 0, rw: 0, floor: 0, susp: 0, suspSide: 1, ...ch.dmg };
        if (!C[tyre].slick) this.R.wetUsed = true;
        if (cfg.career && c.team.id === cfg.team && cfg.career.upg) { c.wearMul = cfg.career.upg.wearMul; c.stopMul = cfg.career.upg.stopMul; }
        const se = cfg.season;
        if (se) { // championship: rival development + your team's R&D upgrades
          c.perf += se.dev[c.team.id] || 0;
          if (c.team.id === cfg.team) { c.perf += se.upgrades.perf; c.wearMul = se.upgrades.wearMul; c.stopMul = se.upgrades.stopMul; }
        }
        c.target = this.lapTime(c) + 2.5;
      }
      this.player = this.cars.find((c) => c.isPlayer) || null;
      if (this.player && cfg.drive && PW.Drive) { this.player.manual = true; PW.Drive.place(this.player); }
      this.say(`Lights out at ${this.def.name}! ${this.laps} laps.`, 'flag');
      if (this.player && this.player.qDriven) this.say(this.player.qTime > 1e3 ? 'No valid qualifying lap, so we start from the back.' : `Qualified P${this.player.grid}. Let's make it count.`, 'player', this.player);
      if (this.wetSwap) this.say(`Engineer: track is soaked, we've fitted ${C[this.wetSwap].name}s instead of slicks.`, 'player', this.player);
    }

    lapTime(c) { return PW.lapTime(c, this.R, this.wx.w, this.rnd) + (c.manual ? 0 : this.dmgLoss(c)); }
    // seconds a damaged AI car loses per lap (the human car feels damage in the driving model instead)
    dmgLoss(c) {
      const d = c.dmg;
      if (!d || (PW.Settings && PW.Settings.get('damage') !== 'full')) return 0;
      const fw = (d.fwL + d.fwR) / 2 + Math.abs(d.fwL - d.fwR) * 0.25;
      return this.R.refLap * (0.035 * fw + 0.02 * d.floor + 0.012 * d.rw + 0.015 * d.susp);
    }
    // damage an AI car: 'nose' (front wing), 'rear' (hit from behind), 'side', 'kerb' (floor and suspension)
    hurt(c, kind, sev, why) {
      if (c.manual || c.remote || c.state !== 'run' || this.cfg.mp || (PW.Settings && PW.Settings.get('damage') === 'off')) return;
      const d = c.dmg || (c.dmg = { fwL: 0, fwR: 0, rw: 0, floor: 0, susp: 0, suspSide: 1 });
      const add = (k, x) => (d[k] = PW.clamp(d[k] + x, 0, 1)), R = this.rnd() < 0.5;
      if (kind === 'nose') { add(R ? 'fwR' : 'fwL', sev); add(R ? 'fwL' : 'fwR', sev * 0.35); }
      else if (kind === 'rear') { add('rw', sev * 0.8); add('floor', sev * 0.4); }
      else if (kind === 'side') { add(R ? 'fwR' : 'fwL', sev * 0.5); add('susp', sev * 0.6); d.suspSide = R ? 1 : -1; }
      else { add('floor', sev * 0.6); add('susp', sev * 0.35); d.suspSide = R ? 1 : -1; }
      c.target = this.lapTime(c); // slower straight away
      const fw = Math.max(d.fwL, d.fwR), part = kind === 'rear' ? 'rear wing' : kind === 'kerb' ? 'floor' : fw > 0.3 ? 'front wing' : 'suspension';
      const pos = this.positionOf(c), near = this.player && Math.abs(pos - this.positionOf(this.player)) <= 2;
      if (pos <= 6 || near || c.team === (this.player && this.player.team)) this.say(`${c.code} has ${part} damage${why ? ' ' + why : ''}.`, 'info', c);
      // a broken nose or rear wing: straight into the pits for a new one
      if ((fw > 0.3 || d.rw > 0.35) && !c.pitCall && !this.chequered && this.laps - c.lap > 1 && (!PW.Settings || PW.Settings.get('damage') === 'full')) {
        c.pitCall = PW.chooseCompound(c, this.R, this.ctxFor(c));
        if (pos <= 6 || near) this.say(`${c.code} is coming in for a new ${fw > 0.3 ? 'front wing' : 'rear wing'}.`, 'pit', c);
      }
    }
    say(text, kind = 'info', car = null) {
      const m = { t: this.t, lap: Math.max(1, this.leaderLap + 1), text, kind, car };
      this.radio.push(m);
      this.onRadio && this.onRadio(m);
    }
    ctxFor(c) {
      return { rem: this.laps - c.lap - 1, w: this.wx.w, wSoon: PW.wetSoon(this.fc, this.leaderLap), sc: this.flag !== 'green' };
    }

    // ---------------- main step ----------------
    step(dt) {
      if (this.over) return;
      if (this.formation) return this.stepFormation(dt);
      if (this.flag === 'red') { // race suspended: nothing moves until the restart
        this.redLeft -= dt;
        if (this.redLeft <= 0) this.restartFromRed();
        return;
      }
      this.t += dt;
      const tr = this.track, L = tr.L;

      // weather
      const rain = PW.rainAt(this.wx, Math.max(0, this.leadDist / L));
      const prevRain = this.wx.rain;
      this.wx.rain = rain;
      this.wx.w = PW.clamp(this.wx.w + (rain - this.wx.w) * dt / (rain > this.wx.w ? 35 : tr.refLap * 2.6), 0, 1);
      if (prevRain < 0.05 && rain >= 0.05) this.say(rain > 0.6 ? 'Heavy rain is falling! Track getting very wet.' : 'Rain reported around the circuit.', 'wx');
      if (prevRain >= 0.05 && rain < 0.05) this.say('Rain has stopped. Track will start to dry.', 'wx');

      if (this.flag === 'sc' && this.sc) this.sc.dist += tr.speedAt(this.sc.dist) * dt / 1.5;

      if (this.pendingFlag && this.t >= this.pendingFlag.t) { const pf = this.pendingFlag; this.pendingFlag = null; this.raceControl(pf.crash); }
      for (const c of this.cars) {
        if (c.state === 'dnf') { // a crashing car slides on, scrubbing speed, then stops at the barrier
          if (c.crashing && this.t - c.crashing.t0 < 3.2) { c.speed *= Math.exp(-1.5 * dt); c.dist += c.speed * dt; }
          continue;
        }
        c.prevDist = c.dist;
        if (c.state === 'pit') { this.stepPit(c, dt); }
        else {
          const s0 = PW.mod(c.dist, L);
          if (c.remote) this.onRemote && this.onRemote(c, dt);
          else if (c.manual && c.state === 'run') PW.Drive.update(this, c, dt);
          else {
          let mult;
          if (c.state === 'fin') mult = 0.55;
          else if (this.flag === 'vsc') mult = 1 / 1.38;
          else if (this.flag === 'sc') mult = c.aheadGap > 45 ? 1 / 1.12 : 1 / 1.42;
          else mult = tr.refLap / c.target;
          if (c.boostUntil > c.dist) mult *= 1.03;
          if (this.t < 8) mult *= Math.min(1, 0.12 + this.t / (4.2 * c.launch));
          const v = tr.speedAt(s0) * mult;
          c.speed = v;
          c.dist += v * dt;
          }
          const s1 = PW.mod(c.dist, L);
          c.zoneHit = null;
          for (const z of tr.zones) if (crossed(s0, s1, z.s0)) c.zoneHit = z;
          c.chunkHit = Math.floor(c.dist / 280) !== Math.floor(c.prevDist / 280);
          if (c.state === 'run' && c.pitCall && c.lap < this.laps - 0 && crossed(s0, s1, tr.pitIn) && !this.chequered) this.enterPit(c);
        }
        if (c.state !== 'fin') this.crossings(c, dt);
        if (c.isPlayer && c.state !== 'dnf') this.telemetry(c);
      }

      let ld = -Infinity;
      for (const c of this.cars) if (c.state === 'run' || c.state === 'pit') ld = Math.max(ld, c.dist);
      if (ld > -Infinity) this.leadDist = ld;

      if (this.flag !== 'green') for (const c of this.cars) c.lapDirty = true;
      for (const c of this.cars) if (c.state === 'pit') c.lapDirty = true;
      this.resolve(dt);
      this.incidents(dt);
      if (this.chequered && this.cars.every((c) => c.state === 'fin' || c.state === 'dnf')) this.finish();
    }

    telemetry(c) {
      const L = this.track.L, bin = Math.floor(PW.mod(c.dist, L) / L * 200);
      if (!c.tel) c.tel = { cur: new Array(200).fill(null), last: null };
      c.tel.cur[bin] = c.speed * 3.6;
    }

    crossings(c, dt) {
      const seg = this.track.L / this.M;
      while (c.dist >= (c.lastK + 1) * seg) {
        const k = ++c.lastK, pos = k * seg;
        const frac = (c.dist - pos) / Math.max(1e-6, c.dist - c.prevDist);
        const tc = this.t - PW.clamp(frac, 0, 1) * dt;
        c.cross[k] = tc;
        if (this.firstCross[k] === undefined) this.firstCross[k] = tc;
        if (k === 0 && this.cfg.timeTrial) c.lapStart = tc; // timing starts at the line, not on the out-lap
        if (k > 0 && k % this.M === 0) this.onLap(c, k / this.M, tc);
        if (c.state === 'fin' || c.state === 'dnf') break;
      }
    }

    onLap(c, n, tc) {
      c.lap = n;
      const lt = tc - c.lapStart;
      c.lapStart = tc; c.lastLap = lt;
      (c.lapLog = c.lapLog || []).push({ t: lt, clean: n > 1 && !c.lapDirty }); c.lapDirty = false;
      if (!c.best || lt < c.best) c.best = lt;
      if (n > 1 && (!this.fastest || lt < this.fastest.t)) {
        this.fastest = { t: lt, car: c, lap: n };
        if (n > 3) this.say(`Fastest lap: ${c.code} ${PW.fmtLap(lt)}`, 'purple', c);
      }
      c.dirty = c.dirtyT > 0.3 * lt; c.dirtyT = 0;
      c.wear += PW.wearRate(c, this.R, this.wx.w) * (0.95 + this.rnd() * 0.1);
      c.fuel -= this.R.fuelPerLap * PW.MODES[c.mode].fuel;
      if (c.isPlayer && this.cfg.challenge && this.cfg.challenge.fuel && c.state === 'run') { // short-fuelled challenge
        const left = c.fuel / this.R.fuelPerLap, need = this.chequered ? 0 : this.laps - n;
        if (c.fuel < -0.05) { this.retire(c, 'Out of fuel'); return; }
        if (need > 0) this.say(`Fuel: ${left.toFixed(1)} laps of fuel for ${need} to go. ${left >= need + 0.05 ? 'We are OK on fuel.' : left >= need * 0.88 ? 'Use Conserve (3) for ' + Math.ceil((need - left) / 0.12) + ' laps.' : 'Not enough even in Conserve. Save everything!'}`, 'player', c);
      }
      c.tyreAge++;
      c.outLap = false;
      const k = n * this.M;
      c.gapHist[n] = tc - this.firstCross[k];
      if (c.tel) { c.tel.last = c.tel.cur; c.tel.cur = new Array(200).fill(null); }
      const isLeader = this.firstCross[k] === tc;

      if (this.chequered || n >= this.laps) {
        if (!this.chequered) { this.chequered = true; this.say(`🏁 Chequered flag! ${c.name} wins the ${this.def.name} Grand Prix!`, 'flag', c); }
        if (!this.cfg.timeTrial && !this.R.wetUsed && PW.needsSecondCompound(c, this.R)) { // dry race: two dry compounds are compulsory
          c.pen = (c.pen || 0) + 30; c.noStop = true;
          if (c.isPlayer) this.say('PENALTY: 30 seconds for not using a second tyre compound.', 'flag', c);
        }
        c.state = 'fin'; c.finishT = tc + (c.pen || 0); // time penalties are added at the flag
        c.stints[c.stints.length - 1].to = n;
        this.finishOrder.push(c);
        this.finishOrder.sort((a, b) => b.lap - a.lap || a.finishT - b.finishT);
        const fp = this.finishOrder.indexOf(c) + 1;
        if (c.isPlayer) this.say(`Finished P${fp}${c.pen ? ` after a ${c.pen} s penalty` : ''}. ${fp <= 3 ? 'Podium! Incredible job, team.' : fp <= 10 ? 'Points on the board.' : 'Tough one. We regroup.'}`, 'player', c);
        return;
      }
      if (isLeader) this.onLeaderLap(n);
      if (c.isPlayer && c.mode === 'save' && c.fuel / this.R.fuelPerLap - (this.laps - n) < 0) this.say('Fuel is critical, keep lifting and coasting.', 'player', c);
      if (c.isPlayer && c.wear > 85 && c.wear - PW.wearRate(c, this.R, this.wx.w) <= 85) this.say('Tyres are really going off now, mate.', 'player', c);
      c.target = this.lapTime(c);
      if (!c.remote) this.decide(c);
      if (c.isPlayer && this.onPlayerLap) this.onPlayerLap(n);
    }

    onLeaderLap(n) {
      this.leaderLap = n;
      if (this.flag !== 'green') {
        this.flagLaps--;
        if (this.flagLaps <= 0) {
          this.say(this.flag === 'sc' ? 'Safety car is in — GREEN FLAG, racing resumes!' : 'VSC ending. Green flag.', 'flag');
          this.flag = 'green'; this.sc = null;
        } else if (this.flagLaps === 1 && this.flag === 'sc') this.say('Safety car in this lap.', 'flag');
      }
      this.fc = PW.forecast(this.wx, n);
      for (const car of this.cars) if (car.state === 'run' || car.state === 'pit') car.posHist[n] = this.positionOf(car);
      this.onLeaderLapCb && this.onLeaderLapCb(n);
    }

    decide(c) {
      const ctx = this.ctxFor(c);
      if (c.isPlayer && !this.autoEngineer) {
        if (c.schedule && c.lap + 1 >= c.schedule.lap) {
          c.pitCall = c.schedule.c === 'auto' ? PW.chooseCompound(c, this.R, ctx) : c.schedule.c;
          c.schedule = null;
          this.say(`Box, box this lap. ${C[c.pitCall].name}s are ready.`, 'player', c);
        }
        // the engineer reminds a human driver about the mandatory stop while there's still time
        const rem = this.laps - c.lap;
        if (!this.cfg.timeTrial && !c.pitCall && !c.schedule && PW.needsSecondCompound(c, this.R) && rem >= 1 && (rem <= Math.max(2, Math.ceil(this.laps * 0.4)) && !c.stopWarn1 || rem === 1 && !c.stopWarn2)) {
          if (rem === 1) c.stopWarn2 = true; else c.stopWarn1 = true;
          this.say(`Engineer: we still need the mandatory stop for a second tyre compound${rem === 1 ? ', last chance' : ''}. Press BOX (B) to pit this lap, or it's a 30 s penalty.`, 'player', c);
        }
        return;
      }
      if (!c.isPlayer) {
        const fuelDelta = c.fuel / this.R.fuelPerLap - (this.laps - c.lap);
        if (fuelDelta < 0.15) c.mode = 'save';
        else if (fuelDelta > 0.6 && (c.aheadGapT < 1.2 || ctx.rem < 5) && c.wear < 85) c.mode = 'push';
        else c.mode = 'std';
      }
      if (!c.pitCall) {
        const call = PW.planPit(c, this.R, ctx);
        if (call) {
          c.pitCall = call;
          if (c.isPlayer) this.say(`Engineer: box this lap for ${C[call].name}s.`, 'player', c);
        }
      }
    }

    // ---------------- pit lane ----------------
    enterPit(c) {
      const tr = this.track;
      const slow = this.rnd() < 0.06;
      c.state = 'pit';
      const stopT = slow ? 4 + this.rnd() * 6 : (2.0 + this.rnd() * 1.1) * (c.stopMul || 1);
      // constant pit-lane speed, so where the box sits doesn't change the time lost
      c.pit = { box: c.dist + tr.boxOffset(PW.TEAMS.indexOf(c.team)), exit: c.dist + tr.pitLen, phase: 'in', stopT, stopT0: stopT, slow, slowCorner: slow ? Math.floor(this.rnd() * 4) : -1, c: c.pitCall, from: c.compound };
      const d = c.dmg; // wing changes at the stop (floor and suspension can't be fixed in a pit stop)
      if (d && (Math.max(d.fwL, d.fwR) > 0.12 || d.rw > 0.2)) {
        const nose = Math.max(d.fwL, d.fwR) > 0.12, rear = d.rw > 0.2, extra = (nose ? 6.5 : 0) + (rear ? 8 : 0) + this.rnd();
        Object.assign(c.pit, { nose, rearWing: rear }); c.pit.stopT += extra; c.pit.stopT0 += extra;
      }
      c.passTarget = -1;
    }

    stepPit(c, dt) {
      const p = c.pit;
      if (p.phase === 'stop') {
        p.stopT -= dt; c.speed = 0;
        if (c.manual && this.pitLaunch && !this.pitLaunch(c, p, dt)) return; // driver launches on the green lollipop
        if (p.stopT <= 0) {
          if (c.dmg && (p.nose || p.rearWing)) {
            if (p.nose) { c.dmg.fwL = 0; c.dmg.fwR = 0; if (c.dmgSaid) c.dmgSaid.fw = false; }
            if (p.rearWing) { c.dmg.rw = 0; if (c.dmgSaid) c.dmgSaid.rw = false; }
            if (c.isPlayer) this.say(`New ${p.nose && p.rearWing ? 'front and rear wings' : p.nose ? 'front wing' : 'rear wing'} fitted.`, 'player', c);
          }
          this.changeTyres(c, p.c); p.phase = 'out';
        }
        return;
      }
      if (p.phase === 'in' && c.manual && this.pitEntry) this.pitEntry(c, p, dt); // the driver works the pit limiter
      c.speed = this.track.pitSpeed;
      let nd = c.dist + c.speed * dt;
      if (p.phase === 'in' && nd >= p.box) { nd = p.box; p.phase = 'stop'; }
      else if (p.phase === 'out' && nd >= p.exit) {
        c.state = 'run'; c.pit = null;
        if (c.manual) { c.dlat = this.track.pitSide * 6; c.psi = 0; }
      }
      c.dist = nd;
    }

    changeTyres(c, comp) {
      const pos = this.positionOf(c);
      c.stints[c.stints.length - 1].to = c.lap;
      c.stints.push({ c: comp, from: c.lap, to: null });
      const old = c.compound;
      c.compound = comp; c.wear = 0; c.tyreAge = 0; c.used.add(comp); c.pits++;
      c.pitCall = null; c.outLap = true;
      if (!C[comp].slick) this.R.wetUsed = true;
      c.target = this.lapTime(c);
      const stopTxt = c.pit ? ` (${c.pit.stopT0.toFixed(1)}s${c.pit.slow ? ' — SLOW STOP!' : ''})` : '';
      if (c.isPlayer) this.say(`Pit stop done${stopTxt}: ${C[old].name} → ${C[comp].name}. Rejoining P${pos}.`, 'player', c);
      else this.say(`${c.code} pits from P${pos}: ${C[old].name} → ${C[comp].name}${stopTxt}`, 'pit', c);
    }

    // ---------------- traffic ----------------
    resolve(dt) {
      const run = this.cars.filter((c) => c.state === 'run').sort((a, b) => b.dist - a.dist);
      const sc = this.flag === 'sc', green = this.flag === 'green';
      const drs = green && this.leaderLap >= 2;

      // completed passes
      for (const c of run) {
        if (c.passTarget >= 0) {
          const a = this.cars[c.passTarget];
          if (a.state !== 'run' || c.dist > a.dist + 3) {
            if (a.state === 'run') {
              c.passes = (c.passes || 0) + 1; a.passed = (a.passed || 0) + 1;
              const pos = this.positionOf(c);
              if (c.isPlayer) this.say(`Great move! Past ${a.code}, up to P${pos}.`, 'player', c);
              else if (a.isPlayer) this.say(`${c.code} got past us. Now P${pos + 1}.`, 'player', a);
              else if (pos <= 3) this.say(`${c.code} passes ${a.code} for P${pos}!`, 'ot', c);
            }
            c.passTarget = -1;
          }
        }
      }

      if (sc && run.length && this.sc) {
        const lead = run[0], lim = this.sc.dist - 35;
        if (lead.dist > lim) lead.dist = lim;
        lead.aheadGap = this.sc.dist - lead.dist;
      }
      for (let i = 0; i < run.length; i++) {
        const b = run[i];
        if (i === 0) { if (!sc) b.aheadGap = Infinity; b.aheadGapT = Infinity; b.aheadId = -1; continue; }
        const a = run[i - 1];
        const gap = a.dist - b.dist, gapT = gap / Math.max(10, b.speed);
        b.aheadGap = gap; b.aheadGapT = gapT; b.aheadId = a.id;
        if (gapT < 1.2) b.dirtyT += dt;
        if (b.manual || b.remote) continue; // humans drive their own line

        if (green && b.passTarget !== a.id && this.t > b.nextTry) {
          const lap1 = b.lap === 0;
          const trig = b.zoneHit || ((lap1 || a.manual) && b.chunkHit && this.t > 6);
          if (trig && gapT < 1.0) {
            // vs a human, judge pace by how fast they are actually going
            const delta = a.manual ? Math.max(a.lastLap || a.target, a.target) - b.target + (a.speed < b.speed * 0.97 ? 0.6 : 0) : a.target - b.target;
            let p = lap1 ? 0.1 + delta * 0.25 + b.aggr * 0.1 : 0.06 + delta * 0.5 + (drs && b.zoneHit ? 0.2 : 0) + b.aggr * 0.08;
            if (a.outLap) p += 0.25;
            p = PW.clamp(p, 0.02, 0.92);
            if (this.rnd() < p) {
              b.passTarget = a.id;
              b.passUntil = b.dist + (b.zoneHit ? b.zoneHit.len + 120 : 240);
              b.boostUntil = b.passUntil;
            } else {
              b.nextTry = this.t + 2;
              // a failed lunge can end in contact: the attacker's nose, the defender's rear
              if (this.rnd() < 0.005 + b.aggr * 0.008) {
                const sev = 0.2 + this.rnd() * 0.6;
                if (sev > 0.7 && this.rnd() < 0.2 && !b.manual && !b.remote && this.flag === 'green') { // the big one
                  this.say(`CONTACT! ${b.code} and ${a.code} collide!`, 'dnf', b);
                  this.retire(b, 'Accident', true);
                  if (!a.manual && !a.remote && this.rnd() < 0.5) this.retire(a, 'Accident', true, true); else if (!a.manual && !a.remote) this.hurt(a, 'rear', 0.6, `after the collision with ${b.code}`);
                  continue;
                }
                this.hurt(b, 'nose', sev, `after contact with ${a.code}`);
                if (this.rnd() < 0.5) (a.manual ? (PW.Drive && PW.Drive.damage(this, a, 'side', 30 + sev * 30, this.rnd() < 0.5 ? 1 : -1)) : this.hurt(a, 'rear', sev * 0.7, `after contact with ${b.code}`));
              }
            }
          }
        }
        const minGap = sc ? 16 : 6.5;
        if (a.manual) { // only blocked if the human is actually on our line
          const bl = PW.Drive.lineLat(this.track, b.dist) + (b.passTarget >= 0 ? 3.2 : 0);
          if (Math.abs((a.dlat || 0) - bl) > 2.3 || Math.abs(a.dlat || 0) > 7.6) continue;
        }
        if (gap < minGap) {
          if (green && b.passTarget === a.id && b.dist < b.passUntil) continue;
          b.dist = a.dist - minGap;
          b.speed = Math.min(b.speed, a.speed);
        }
      }
      if (this.blueBlock) this.blueBlock(dt); // a lapped human on the leader's line holds them up
    }

    // ---------------- incidents & flags ----------------
    incidents(dt) {
      if (this.cfg.mp) return; // online races: no random failures or safety cars
      if (this.t < 5 || this.chequered) return;
      const w = this.wx.w;
      for (const c of this.cars) {
        if (c.state !== 'run') continue;
        const cc = C[c.compound];
        let pl = 0.0014 + w * 0.006;
        if (cc.slick && w > 0.25) pl += (w - 0.25) * 0.12;
        if (!cc.slick && w < 0.1) pl += 0.002;
        if (c.mode === 'push') pl += 0.0008;
        if (c.lap === 0) pl += 0.006;
        if (this.flag !== 'green') pl *= 0.15;
        const per = dt / c.target;
        if (c.wear > 100 && !c.punct && this.rnd() < (c.wear - 100) * 0.02 * per) {
          c.punct = true; c.punctures = (c.punctures || 0) + 1;
          c.target += 25;
          c.pitCall = c.pitCall || PW.chooseCompound(c, this.R, this.ctxFor(c));
          this.say(c.isPlayer ? 'PUNCTURE! Bring it home slowly, box this lap!' : `${c.code} has a puncture!`, c.isPlayer ? 'player' : 'dnf', c);
          continue;
        }
        if (c.manual) continue; // your crashes are your own
        if (!c.remote && this.rnd() < pl * 2.5 * per) this.hurt(c, this.rnd() < 0.55 ? 'kerb' : 'side', 0.15 + this.rnd() * 0.45, c.lap === 0 ? 'in the first-lap scramble' : 'from a trip over the kerbs');
        if (this.rnd() < pl * per) this.retire(c, 'Accident', true);
        else if (this.rnd() < 0.0006 * per) this.retire(c, MECH[Math.floor(this.rnd() * MECH.length)], false);
      }
      for (const c of this.cars) if (c.punct && c.state === 'pit') c.punct = false;
    }

    retire(c, reason, crash, chain) {
      c.state = 'dnf'; c.dnfReason = reason; c.dnfT = this.t;
      c.stints[c.stints.length - 1].to = c.lap;
      if (crash && !c.manual && !c.remote) { // spin off the line into the barrier, wings ripped off
        const side = this.rnd() < 0.5 ? 1 : -1;
        c.crashing = { t0: this.t, side, spin: side * (1.6 + this.rnd() * 2.2) };
        c.speed = Math.max(c.speed || 0, 25);
        c.dmg = { fwL: 1, fwR: 0.6 + this.rnd() * 0.4, rw: 0.4 + this.rnd() * 0.5, floor: 0.7, susp: 1, suspSide: side };
      }
      this.say(c.isPlayer ? `We're out. ${reason}. I'm so sorry, guys.` : `${c.code} is OUT — ${reason}${crash ? ' at turn ' + this.nearestCorner(c.dist) : ''}.`, c.isPlayer ? 'player' : 'dnf', c);
      if (crash && !chain && !c.manual) { // the car right behind can be caught up in it
        for (const o of this.cars) {
          if (o.state !== 'run' || o.aheadId !== c.id || o.aheadGapT > 0.8 || o.manual || o.remote) continue;
          if (this.rnd() < 0.35) {
            if (this.rnd() < 0.45) { this.say(`${o.code} can't avoid the wreckage!`, 'dnf', o); this.retire(o, 'Accident', true, true); }
            else this.hurt(o, 'nose', 0.5 + this.rnd() * 0.4, `avoiding ${c.code}'s crash`);
          }
        }
      }
      if (this.flag !== 'green' || this.leaderLap >= this.laps - 1) return;
      if (crash) { // yellows first; race control decides a few seconds later
        this.say(`Double yellow flags at turn ${this.nearestCorner(c.dist)}.`, 'flag');
        if (!this.pendingFlag) this.pendingFlag = { t: this.t + 3 + this.rnd() * 3, crash: true };
        return;
      }
      this.raceControl(false);
    }

    // Safety car, virtual safety car or just yellows
    raceControl(crash) {
      if (this.flag !== 'green' || this.leaderLap >= this.laps - 1 || this.chequered) return;
      // two or more crashes in quick succession, or a big one in the wet: red flag
      const recent = this.cars.filter((c) => c.dnfReason === 'Accident' && this.t - c.dnfT < 10).length;
      if (crash && (recent >= 2 || (this.wx.w > 0.7 && this.rnd() < 0.3) || this.rnd() < 0.06)) return this.redFlag(recent >= 2 ? 'a multi-car crash' : 'barrier repairs');
      const r = this.rnd();
      if (crash ? r < 0.55 : r < 0.15) this.deploySC();
      else if (crash ? r < 0.85 : r < 0.5) this.deployVSC();
      else if (crash) this.say('Race control: yellow flags only, the car is in a safe place.', 'flag');
    }

    nearestCorner(dist) {
      const s = PW.mod(dist, this.track.L);
      let best = this.track.corners[0], bd = Infinity;
      for (const k of this.track.corners) { const d = Math.abs(k.s - s); if (d < bd) { bd = d; best = k; } }
      return best ? best.n : 1;
    }

    // ---------------- red flag: suspend, free tyre change, restart behind the safety car
    redFlag(why) {
      this.flag = 'red'; this.redLeft = 8; this.sc = null;
      this.say(`🟥 RED FLAG! The race is suspended for ${why}. Cars return to the pit lane.`, 'flag');
      for (const c of this.cars) if (c.state === 'run' || c.state === 'pit') { c.speed = 0; c.passTarget = -1; }
      this.onFlag && this.onFlag(this.flag);
    }
    restartFromRed() {
      // positions stay as they were (moving cars up could hand a lapped car a lap); the safety car closes the field
      const run = this.cars.filter((c) => c.state === 'run' || c.state === 'pit');
      run.forEach((c) => {
        if (c.state === 'pit') { c.state = 'run'; c.pit = null; }
        c.speed = 0; c.punct = false;
        // teams may change tyres under a red flag; it counts as using that compound
        const comp = c.isPlayer && !this.autoEngineer ? (c.compound === 'M' ? 'H' : 'M') : PW.chooseCompound(c, this.R, this.ctxFor(c));
        if (!this.R.wetUsed && C[comp]) { c.compound = comp; c.used.add(comp); }
        c.wear = 0; c.tyreAge = 0; c.pitCall = null; c.lapDirty = true; c.target = this.lapTime(c);
        if (c.dmg) { c.dmg.fwL = 0; c.dmg.fwR = 0; c.dmg.rw = 0; } // wings repaired in the pit lane
        if (c.manual) { c.dlat = PW.Drive.lineLat(this.track, c.dist); c.psi = 0; }
      });
      this.flag = 'green';
      this.say('The race resumes behind the safety car. Everyone fitted fresh tyres and repaired wings.', 'flag');
      this.deploySC(); this.flagLaps = 1;
    }

    // ---------------- formation lap: one slow lap in grid order, then back to the grid for the start
    startFormation() {
      this.formation = { t: 0 };
      this.say('Formation lap. Warm the tyres and brakes, stay in your grid slot.', 'flag');
    }
    stepFormation(dt) {
      const F = this.formation, tr = this.track, L = tr.L;
      F.t += dt;
      const cars = this.cars.filter((c) => c.state === 'run').sort((a, b) => a.grid - b.grid);
      cars.forEach((c, i) => {
        c.prevDist = c.dist;
        if (c.manual) { PW.Drive.update(this, c, dt); const ahead = cars[i - 1]; if (ahead && c.dist > ahead.dist - 9) { c.dist = ahead.dist - 9; c.speed = Math.min(c.speed, ahead.speed); } }
        else {
          const ahead = cars[i - 1], want = Math.min(tr.speedAt(PW.mod(c.dist, L)) * 0.5, 48);
          let v = want * Math.min(1, 0.2 + F.t / 4);
          if (ahead && ahead.dist - c.dist < 12) v = Math.min(v, ahead.speed * 0.9);
          c.speed = v; c.dist += v * dt;
        }
      });
      const lead = cars[0];
      if (lead && lead.dist >= L - 4) this.endFormation();
    }
    endFormation() {
      for (const c of this.cars) {
        if (c.state !== 'run') continue;
        c.dist = -((c.grid - 1) * 8 + 4); c.prevDist = 0; c.speed = 0; c.lastK = -1; c.cross = [];
        if (c.manual) PW.Drive.place(c);
        c.wear = Math.max(0, c.wear); c.tempOK = true;
      }
      this.formation = null; this.t = 0; this.firstCross = []; this.leadDist = 0;
      this.say('Cars are on the grid. Lights sequence next.', 'flag');
      this.onFormationDone && this.onFormationDone();
    }

    deploySC() {
      this.flag = 'sc'; this.flagLaps = 3 + Math.floor(this.rnd() * 2);
      this.sc = { dist: this.leadDist + 220 };
      this.say('⚠ SAFETY CAR DEPLOYED. Cheap pit stop window open!', 'flag');
      this.afterFlag();
    }
    deployVSC() {
      this.flag = 'vsc'; this.flagLaps = 2 + Math.floor(this.rnd() * 2);
      this.say('⚠ VIRTUAL SAFETY CAR. Hold delta.', 'flag');
      this.afterFlag();
    }
    afterFlag() {
      for (const c of this.cars) {
        c.passTarget = -1;
        if (c.state === 'run' && !c.pitCall && (!c.isPlayer || this.autoEngineer)) {
          const call = PW.planPit(c, this.R, this.ctxFor(c));
          if (call) { c.pitCall = call; if (c.isPlayer) this.say(`Engineer: safety car! Box for ${C[call].name}s.`, 'player', c); }
        }
      }
      this.onFlag && this.onFlag(this.flag);
    }

    finish() {
      this.over = true;
      this.flag = 'chequered';
      this.onFinish && this.onFinish();
    }

    // ---------------- timing helpers ----------------
    order() {
      const run = this.cars.filter((c) => c.state === 'run' || c.state === 'pit').sort((a, b) => b.dist - a.dist);
      const dnf = this.cars.filter((c) => c.state === 'dnf').sort((a, b) => b.dist - a.dist);
      return [...this.finishOrder, ...run, ...dnf];
    }
    positionOf(c) { return this.order().indexOf(c) + 1; }

    gapToLeader(c) {
      if (c.state === 'dnf') return { txt: 'DNF', v: Infinity };
      if (c.state === 'fin') {
        const w = this.finishOrder[0];
        if (c === w) return { txt: 'WINNER', v: 0 };
        if (w.lap > c.lap) return { txt: `+${w.lap - c.lap} LAP`, v: Infinity };
        return { txt: '+' + (c.finishT - w.finishT).toFixed(3), v: c.finishT - w.finishT };
      }
      const k = c.lastK;
      if (k < 1) return { txt: '—', v: 0 };
      const lead = this.order()[0];
      const down = Math.floor((lead.lastK - k) / this.M);
      if (lead !== c && down >= 1 && lead.state !== 'fin') return { txt: `+${down} LAP`, v: Infinity };
      const g = c.cross[k] - this.firstCross[k];
      return { txt: g < 0.0005 ? 'LEADER' : '+' + g.toFixed(3), v: g };
    }
    interval(c, ahead) {
      if (!ahead || c.state === 'dnf') return null;
      if (c.state === 'fin' && ahead.state === 'fin') return c.lap < ahead.lap ? null : c.finishT - ahead.finishT;
      const k = c.lastK;
      if (k < 1 || ahead.cross[k] === undefined) return null;
      return c.cross[k] - ahead.cross[k];
    }
  };

  PW.fmtLap = (s) => {
    if (s == null || !isFinite(s)) return '—';
    const m = Math.floor(s / 60), r = s - m * 60;
    return `${m}:${r < 10 ? '0' : ''}${r.toFixed(3)}`;
  };
})(window.PW);
