// PITWALL — Strategy Oracle.
// Snapshots the live race and plays out hundreds of possible futures per
// candidate strategy (lap-level model: tyre deg, fuel, traffic, safety cars,
// and weather sampled from the *forecast*, not the truth). Common random
// numbers are used across candidates so comparisons are fair.
(function (PW) {
  const C = PW.COMPOUNDS;

  function snapshot(race) {
    const order = race.order().filter((c) => c.state === 'run' || c.state === 'pit');
    const P = race.player;
    if (!order.length || !P || !(P.state === 'run' || P.state === 'pit')) return null;
    const lead = order[0];
    const lapsLeft = race.laps - lead.lap;
    if (lapsLeft < 1) return null;
    const tr = race.track;
    const cars = order.map((c) => {
      const k = c.lastK;
      let gap = k >= 1 ? c.cross[k] - race.firstCross[k] : 0;
      let compound = c.compound, wear = c.wear, tyreAge = c.tyreAge, used = new Set(c.used), outLap = c.outLap;
      if (c.state === 'pit' && c.pit.phase !== 'out') {
        gap += race.R.pitLoss * (c.pit.phase === 'in' ? 0.6 : 0.3);
        compound = c.pit.c; wear = 0; tyreAge = 0; used.add(compound); outLap = true;
      }
      return {
        id: c.id, isPlayer: c.isPlayer, perf: c.perf, wearMul: c.wearMul || 1, skill: c.skill, cons: c.cons, aggr: c.aggr,
        compound, wear, tyreAge, used, outLap, fuel: c.fuel, mode: c.mode, dirty: false,
        pitCall: c.isPlayer ? null : (c.state === 'pit' ? null : c.pitCall), gap,
      };
    });
    const ps = PW.mod(P.dist, tr.L);
    return {
      cars, lapsLeft, leaderLap: lead.lap, w: race.wx.w, fc: race.fc.map((f) => ({ ...f })),
      R: { ...race.R }, flag: race.flag, flagLaps: race.flagLaps,
      pastPit: P.state === 'pit' || ps > tr.pitIn - 5, playerHasCall: !!P.pitCall, playerLap: P.lap,
      playerCompound: P.compound,
    };
  }

  function candidates(snap) {
    const P = snap.cars.find((c) => c.isPlayer);
    const first = snap.pastPit ? 1 : 0;
    const when = first ? 'next lap' : 'now';
    const list = [{ id: 'stay', label: snap.playerHasCall ? 'Stay out (cancel call)' : 'Stay out', at: -1 }];
    const showWet = snap.w > 0.08 || snap.fc.some((f) => f.conf > 0.4 && f.start < snap.leaderLap + 8);
    const showFull = snap.w > 0.4 || snap.fc.some((f) => f.conf > 0.4 && f.inten > 0.6 && f.start < snap.leaderLap + 8);
    if (snap.lapsLeft > first + 1) {
      for (const c of ['S', 'M', 'H']) list.push({ id: 'box' + c, label: `Box ${when} → ${C[c].name}`, at: first, c });
      if (showWet) list.push({ id: 'boxI', label: `Box ${when} → Inter`, at: first, c: 'I' });
      if (showFull) list.push({ id: 'boxW', label: `Box ${when} → Full Wet`, at: first, c: 'W' });
    }
    if (snap.lapsLeft > first + 4) list.push({ id: 'in3', label: 'Box in 3 laps', at: first + 3, c: 'auto' });
    if (snap.lapsLeft > first + 8) list.push({ id: 'in6', label: 'Box in 6 laps', at: first + 6, c: 'auto' });
    return list.filter((c) => !(c.c && c.c === P.compound && P.wear < 15 && c.at === first));
  }

  function policyFor(cand, R) {
    return (i, car, ctx) => {
      if (cand.at === -1) return i === 0 ? null : PW.planPit(car, R, ctx);
      if (i < cand.at) return null;
      if (i === cand.at) return cand.c === 'auto' ? PW.chooseCompound(car, R, ctx) : cand.c;
      return PW.planPit(car, R, ctx);
    };
  }

  function runOnce(snap, policy, seed) {
    const rw = PW.rng(seed * 7919 + 17), rl = PW.rng(seed * 104729 + 3);
    const R = { ...snap.R };
    const cars = snap.cars.map((c) => ({ ...c, used: new Set(c.used), cum: c.gap, lt: 0 }));
    // weather scenario sampled from the forecast
    const events = [];
    for (const f of snap.fc) {
      if (!(f.now || rw() < f.conf)) continue;
      const shift = f.now ? 0 : PW.gauss(rw) * f.sigma;
      events.push({ start: f.start + shift, end: f.end + shift + PW.gauss(rw) * 1.2, inten: PW.clamp(f.inten + PW.gauss(rw) * 0.12, 0.1, 1) });
    }
    const scU = [];
    for (let i = 0; i < snap.lapsLeft; i++) scU.push(rw());
    let w = snap.w, scLeft = snap.flag !== 'green' ? Math.max(1, snap.flagLaps) : 0;

    for (let i = 0; i < snap.lapsLeft; i++) {
      const lapMid = snap.leaderLap + i + 0.5;
      const rain = PW.rainAt({ events }, lapMid);
      w = PW.clamp(w + (rain - w) * (rain > w ? 0.85 : 0.33), 0, 1);
      if (!scLeft && scU[i] < 0.016 + w * 0.03) scLeft = 3 + Math.floor(scU[i] * 100) % 2;
      const sc = scLeft > 0;
      const rem = snap.lapsLeft - i - 1;
      let wSoon = 0;
      for (const e of events) if (e.start <= lapMid + 1.2 && e.end > lapMid + 0.5) wSoon = Math.max(wSoon, e.inten * 0.85);
      const ctx = { rem, w, wSoon, sc };
      const prev = cars.slice().sort((a, b) => a.cum - b.cum);

      for (const c of cars) {
        let call;
        if (c.isPlayer) call = policy(i, c, ctx);
        else if (i === 0 && c.pitCall) call = c.pitCall;
        else call = PW.planPit(c, R, ctx);
        let lt = PW.lapTime(c, R, w, rl);
        if (sc) lt = Math.max(lt, R.refLap * 1.4);
        c.outLap = false;
        c.wear += PW.wearRate(c, R, w);
        c.fuel -= R.fuelPerLap * PW.MODES[c.mode].fuel;
        c.tyreAge++;
        c.pitted = false;
        if (call && rem >= 0) {
          lt += (sc ? R.pitLoss * 0.5 : R.pitLoss) + (rl() < 0.06 ? 3 + rl() * 5 : rl() * 1.1);
          c.compound = call; c.wear = 0; c.tyreAge = 0; c.used.add(call); c.outLap = true; c.pitted = true;
          if (!C[call].slick) R.wetUsed = true;
        }
        c.lt = lt; c.cum += lt;
      }

      if (sc) {
        const s = cars.slice().sort((a, b) => a.cum - b.cum);
        for (let j = 1; j < s.length; j++) s[j].cum = Math.min(s[j].cum, s[j - 1].cum + 0.9);
        scLeft--;
      } else {
        // traffic: can the faster car actually get by?
        for (let j = 1; j < prev.length; j++) {
          const a = prev[j - 1], b = prev[j];
          if (a.pitted || b.pitted) continue;
          if (b.cum < a.cum + 0.3) {
            const p = PW.clamp(0.15 + (a.lt - b.lt) * 0.3 + b.aggr * 0.08, 0.04, 0.9);
            if (rl() >= p) b.cum = a.cum + 0.3 + rl() * 0.4;
          }
        }
      }
    }
    const fin = cars.slice().sort((a, b) => a.cum - b.cum);
    return fin.findIndex((c) => c.isPlayer) + 1;
  }

  function evaluate(snap, cand, N, base) {
    const pol = policyFor(cand, snap.R);
    const nCars = snap.cars.length;
    const dist = new Array(nCars + 1).fill(0);
    let pts = 0, sumPos = 0;
    for (let r = 0; r < N; r++) {
      const pos = runOnce(snap, pol, base + r);
      dist[pos]++; sumPos += pos; pts += PW.POINTS[pos - 1] || 0;
    }
    return {
      ...cand, dist: dist.slice(1).map((d) => d / N), ePos: sumPos / N, ePts: pts / N,
      pWin: dist[1] / N, pPod: (dist[1] + dist[2] + dist[3]) / N,
      pPts: dist.slice(1, 11).reduce((a, b) => a + b, 0) / N,
    };
  }

  function finalize(snap, race, res, N, ms) {
    res.sort((a, b) => b.ePts - a.ePts || a.ePos - b.ePos);
    return { cands: res, best: res[0], N, ms, lap: snap.leaderLap + 1, playerLap: snap.playerLap, firstAt: snap.pastPit ? 1 : 0 };
  }

  PW.Oracle = {
    // Synchronous (used by tests / headless).
    run(race, N = 160) {
      const snap = snapshot(race);
      if (!snap) return null;
      const t0 = performance.now(), base = (race.t * 1000) | 0;
      const res = candidates(snap).map((c) => evaluate(snap, c, N, base));
      return finalize(snap, race, res, N, performance.now() - t0);
    },
    // Chunked: one candidate per macrotask so the animation never stalls.
    runAsync(race, N, onDone) {
      const snap = snapshot(race);
      if (!snap) { onDone(null); return; }
      const t0 = performance.now(), base = (race.t * 1000) | 0;
      const cands = candidates(snap), res = [];
      let i = 0;
      const next = () => {
        if (race.over && i === 0) { onDone(null); return; }
        if (i < cands.length) { res.push(evaluate(snap, cands[i++], N, base)); setTimeout(next, 0); }
        else onDone(finalize(snap, race, res, N, performance.now() - t0));
      };
      setTimeout(next, 0);
    },
    _snapshot: snapshot,
  };
})(window.PW);
