// PITWALL — time trial: solo hot laps against a ghost of your best lap (or a
// target lap at predicted pole pace), live delta, F1-style sector colours,
// track limits and medals. Records and ghosts are saved per circuit.
(function (PW) {
  const TT = (PW.TimeTrial = { active: false });
  const HZ = 20;
  const key = (race) => 'pitwall.tt.v1.' + race.def.id;

  TT.load = function (race) { try { return JSON.parse(localStorage.getItem(key(race)) || 'null'); } catch (e) { return null; } };
  TT.save = function (race, rec) { try { localStorage.setItem(key(race), JSON.stringify(rec)); } catch (e) { /* storage blocked: session only */ } };
  TT.clearRecord = function () { if (!TT.race) return; try { localStorage.removeItem(key(TT.race)); } catch (e) { /* ignore */ } TT.record = null; TT.pickGhost(); };

  // Predicted pole lap for this car: qualifying fuel, fresh softs, push mode, a perfect line.
  function targetLap(race, c) {
    const R = race.R, probe = { ...c, compound: 'S', wear: 0, fuel: 6, mode: 'push', outLap: false, cons: 0 };
    return PW.lapTime(probe, R, 0, () => 0.5);
  }
  function synthGhost(race, lapT) {
    const tr = race.track, L = tr.L, kf = tr.refLap / lapT, s = [];
    let t = 0;
    for (let d = 0; d <= L; d += 3) {
      const v = tr.speedAt(d) * kf;
      if (Math.round(d / 3) % 3 === 0) s.push([d, t, PW.Drive.lineLat(tr, d), 0, v]);
      t += 3 / v;
    }
    return { t, s };
  }

  TT.init = function (race) {
    const c = race.player;
    TT.active = true; TT.race = race;
    TT.record = TT.load(race);
    TT.target = targetLap(race, c);
    TT.medals = [['🥇', TT.target], ['🥈', TT.target * 1.01], ['🥉', TT.target * 1.025]];
    TT.targetGhost = synthGhost(race, TT.target);
    TT.laps = []; TT.sessionBest = null; TT.sessionSec = [null, null, null];
    TT.cur = null; TT.lastLap = 0; TT.mode = TT.mode || 'auto';
    TT.pickGhost();
  };
  TT.stop = function () { TT.active = false; TT.race = null; };

  TT.pickGhost = function () {
    if (TT.mode === 'off') TT.ghost = null;
    else if (TT.mode === 'target' || !TT.record) TT.ghost = { ...TT.targetGhost, label: 'Target lap', kind: 'target' };
    else TT.ghost = { t: TT.record.t, s: TT.record.s, label: 'Your best', kind: 'pb' };
  };
  TT.setMode = function (m) { TT.mode = m; TT.pickGhost(); };
  TT.invalidate = function (why) { if (TT.cur && !TT.cur.invalid) { TT.cur.invalid = why || 'Track limits'; } };

  // called every frame after the sim steps
  TT.update = function (race) {
    if (!TT.active || race !== TT.race) return;
    const c = race.player, L = race.track.L;
    if (c.lap > TT.lastLap) { // a lap just finished
      if (TT.cur && TT.cur.started) finishLap(race, c);
      TT.lastLap = c.lap;
      TT.cur = { started: true, s: [], sec: [], invalid: null, lastT: -1 };
      c.wear = 0; c.tyreAge = 0; c.fuel = 6; c.target = PW.lapTime(c, race.R, 0, race.rnd);
    }
    if (!TT.cur) { // out lap: timing begins at the line
      if (c.dist >= 0) TT.cur = { started: true, s: [], sec: [], invalid: null, lastT: -1 };
      return;
    }
    const d = c.dist - c.lap * L, t = race.t - c.lapStart;
    if (t - TT.cur.lastT >= 1 / HZ) {
      TT.cur.lastT = t;
      TT.cur.s.push([+d.toFixed(2), +t.toFixed(3), +(c.dlat || 0).toFixed(3), +(c.psi || 0).toFixed(4), +(c.speed || 0).toFixed(2)]);
    }
    for (let k = 0; k < 2; k++) if (TT.cur.sec[k] == null && d >= ((k + 1) * L) / 3) TT.cur.sec[k] = t - (k ? TT.cur.sec[0] : 0);
    if (Math.abs(c.dlat || 0) > 8.6) TT.invalidate('Track limits');
  };

  function finishLap(race, c) {
    const cur = TT.cur, lt = c.lastLap;
    cur.sec[2] = lt - (cur.sec[0] || 0) - (cur.sec[1] || 0);
    const valid = !cur.invalid && cur.sec[0] != null && cur.sec[1] != null;
    const lap = { n: TT.laps.length + 1, t: lt, sec: cur.sec.slice(), valid, why: cur.invalid };
    lap.pb = valid && (!TT.record || lt < TT.record.t);
    lap.sessionBest = valid && (!TT.sessionBest || lt < TT.sessionBest);
    if (valid) {
      if (lap.sessionBest) TT.sessionBest = lt;
      lap.sec.forEach((v, i) => { if (TT.sessionSec[i] == null || v < TT.sessionSec[i]) TT.sessionSec[i] = v; });
      if (lap.pb) {
        TT.record = { t: lt, sec: lap.sec, s: cur.s, team: c.team.id, date: Date.now(), assist: race.cfg.assist };
        TT.save(race, TT.record);
        if (TT.mode !== 'target') TT.pickGhost();
      }
    }
    lap.medal = valid ? (TT.medals.find(([, t]) => lt <= t) || [null])[0] : null;
    TT.laps.unshift(lap);
    TT.onLap && TT.onLap(lap);
  }

  function interp(samples, field, value) { // samples sorted by `field` (0: distance, 1: time)
    let lo = 0, hi = samples.length - 1;
    if (hi < 1 || value <= samples[0][field]) return samples[0];
    if (value >= samples[hi][field]) return samples[hi];
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (samples[m][field] <= value) lo = m; else hi = m; }
    const a = samples[lo], b = samples[hi], u = (value - a[field]) / (b[field] - a[field] || 1);
    return a.map((v, i) => v + (b[i] - v) * u);
  }

  // live gap to the ghost at the same point of the lap (negative = ahead)
  TT.delta = function () {
    if (!TT.active || !TT.ghost || !TT.cur || TT.cur.s.length < 2) return null;
    const c = TT.race.player, d = c.dist - c.lap * TT.race.track.L, t = TT.race.t - c.lapStart;
    if (d < 5) return null;
    return t - interp(TT.ghost.s, 0, d)[1];
  };

  // where the ghost is right now (same time into the lap)
  TT.ghostState = function () {
    if (!TT.active || !TT.ghost || !TT.cur) return null;
    const race = TT.race, c = race.player, t = race.t - c.lapStart;
    if (t > TT.ghost.t + 0.5) return null;
    const g = interp(TT.ghost.s, 1, t);
    return { dist: c.lap * race.track.L + g[0], lat: g[2], psi: g[3], speed: g[4] };
  };

  TT.sectorClass = function (i, v) {
    if (v == null) return '';
    if (TT.record && TT.record.sec && v <= TT.record.sec[i] + 1e-6) return 'purple';
    if (TT.sessionSec[i] == null || v <= TT.sessionSec[i] + 1e-6) return 'green';
    return 'yellow';
  };
})(window.PW);
