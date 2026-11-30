// PITWALL — replay system. Records every car's visual state each sim step into
// a 60 s ring buffer, detects overtakes from changes in on-track order, and
// plays them back in slow motion with broadcast camera cuts.
(function (PW) {
  const STRIDE = 9; // dist, lat, yaw, speed, steer, state, drs, compound, brake
  const COMP = ['S', 'M', 'H', 'I', 'W'];
  const STATE = { run: 0, pit: 1, dnf: 2, fin: 3 };
  const KEEP = 60, HZ = 20;

  const R = (PW.Replay = {
    frames: [], events: [], pending: [], active: null, auto: true, lastAuto: -1e9, prevRank: null,
    lat: null, onEvent: null,
  });

  R.reset = function (race) {
    R.race = race; R.frames = []; R.events = []; R.pending = []; R.active = null; R.lastAuto = -1e9;
    R.prevRank = null; R.lat = new Float32Array(race.cars.length); R.lastT = -1;
    race.cars.forEach((c) => (R.lat[c.id] = c.grid % 2 ? 2.6 : -2.6));
  };

  // Same lateral placement rules the 3D view uses, smoothed deterministically.
  function latTarget(race, c) {
    const tr = race.track, L = tr.L, s = c.dist;
    if (c.manual && c.state === 'run') return c.dlat;
    if (c.state === 'pit') {
      const into = PW.mod(PW.mod(s, L) - (tr.pitIn - 60), L);
      return tr.pitSide * 22 * Math.max(0, Math.min(1, into / 60, (tr.pitLen + 120 - into) / 60));
    }
    if (c.state === 'dnf') return -tr.pitSide * 12;
    let t = PW.Drive ? PW.Drive.lineLat(tr, s) : 0;
    if (c.passTarget >= 0) t = t > 0.5 ? -3.2 : 3.2;
    if (c.lap === 0 && race.t < 14) t = (c.grid % 2 ? 2.6 : -2.6) * Math.max(0, 1 - race.t / 9) + t * Math.min(1, race.t / 9);
    return t;
  }

  R.record = function (race) {
    if (R.race !== race || R.active) return;
    const dt = race.t - R.lastT;
    if (dt < 1 / HZ) return;
    R.lastT = race.t;
    const tr = race.track, L = tr.L, n = race.cars.length;
    const data = new Float32Array(n * STRIDE);
    const drsOn = race.flag === 'green' && race.leaderLap >= 2;
    for (const c of race.cars) {
      const tgt = latTarget(race, c);
      R.lat[c.id] = c.manual && c.state === 'run' || c.state === 'pit' ? tgt : R.lat[c.id] + (tgt - R.lat[c.id]) * Math.min(1, dt * 1.6);
      const k = tr.kap[Math.floor(PW.mod(c.dist, L) / tr.ds) % tr.K];
      const ss = PW.mod(c.dist, L), inZone = tr.zones.some((z) => ss > z.s0 && ss < z.s1);
      const o = c.id * STRIDE;
      data[o] = c.dist; data[o + 1] = R.lat[c.id];
      data[o + 2] = tr.posAt(c.dist).h + (c.manual && c.state === 'run' ? c.psi : 0) + (c.state === 'dnf' ? 0.9 : 0);
      data[o + 3] = c.speed || 0;
      data[o + 4] = c.manual && c.state === 'run' && PW.Drive ? (PW.Drive.input.steer * 0.3) / (1 + (c.speed || 0) / 28) : Math.atan(3.6 * k);
      data[o + 5] = c.state === 'dnf' && race.t - c.dnfT > 150 ? 4 : STATE[c.state];
      data[o + 6] = c.manual ? (PW.Drive.hud.drs ? 1 : 0) : drsOn && inZone && c.state === 'run' && c.aheadGapT < 1 ? 1 : 0;
      data[o + 7] = COMP.indexOf(c.compound);
      data[o + 8] = 0;
    }
    R.frames.push({ t: race.t, data, sc: race.flag === 'sc' && race.sc ? race.sc.dist : -1 });
    while (R.frames.length && race.t - R.frames[0].t > KEEP) R.frames.shift();
    R.events = R.events.filter((e) => e.t0 > R.frames[0].t);
    detect(race);
  };

  // An overtake = car X moves ahead of car Y on track, both running, close
  // together, and X stays ahead for a second.
  function detect(race) {
    const run = race.cars.filter((c) => c.state === 'run').sort((a, b) => b.dist - a.dist);
    const rank = new Map(run.map((c, i) => [c.id, i]));
    if (R.prevRank) {
      for (const x of run) {
        const before = R.prevRank.get(x.id), now = rank.get(x.id);
        if (before == null || now >= before) continue;
        for (const y of run) {
          const yb = R.prevRank.get(y.id), yn = rank.get(y.id);
          if (yb == null || !(yb < before && yn > now)) continue;
          if (Math.abs(x.dist - y.dist) > 40) continue;
          if (R.pending.some((p) => p.x === x.id && p.y === y.id) || R.events.some((e) => e.x === x.id && e.y === y.id && race.t - e.t < 15)) continue;
          R.pending.push({ x: x.id, y: y.id, t: race.t });
        }
      }
    }
    R.prevRank = rank;
    R.pending = R.pending.filter((p) => {
      const X = race.cars[p.x], Y = race.cars[p.y];
      if (X.state !== 'run' || Y.state !== 'run' || Y.dist > X.dist) return false; // undone or pitted
      if (race.t - p.t < 1.0) return true;
      const pos = race.positionOf(X);
      const ev = { x: p.x, y: p.y, t: p.t, t0: p.t - 4.6, t1: p.t + 1.8, pos, lap: X.lap + 1, s: X.dist,
        score: (X.isPlayer || Y.isPlayer ? 3 : 0) + (pos <= 3 ? 2 : pos <= 10 ? 1 : 0), id: R.events.length + '-' + p.t.toFixed(1) };
      R.events.push(ev);
      R.onEvent && R.onEvent(ev);
      return false;
    });
  }

  // Auto replays: worth showing, not too often, after enough has been recorded.
  R.maybeAuto = function (race) {
    if (!R.auto || R.active || race.over || race.flag !== 'green') return null;
    const ev = R.events.slice().reverse().find((e) => !e.shown && race.t >= e.t1 + 0.1 && race.t - e.t < 12 && e.score >= 2);
    if (!ev || race.t - R.lastAuto < 35) return null;
    R.lastAuto = race.t;
    return ev;
  };

  R.start = function (ev) {
    if (!ev || !R.frames.length || ev.t0 < R.frames[0].t) return false;
    ev.shown = true;
    const t1 = Math.min(ev.t1, R.frames[R.frames.length - 1].t);
    R.active = { ev, t: ev.t0, t1, real: 0, shot: -1, phase: 'in' };
    return true;
  };
  R.stop = function () { R.active = null; };

  function frameAt(t) {
    const F = R.frames;
    let lo = 0, hi = F.length - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (F[mid].t <= t) lo = mid; else hi = mid; }
    const a = F[lo], b = F[hi], u = b.t > a.t ? PW.clamp((t - a.t) / (b.t - a.t), 0, 1) : 0;
    return { a, b, u };
  }

  // Advance playback; returns what the 3D view needs, or null when finished.
  R.update = function (dtReal) {
    const A = R.active;
    if (!A) return null;
    A.real += dtReal;
    // speed ramp: full speed on the approach, ~0.3x through the move
    const d = (A.t - A.ev.t) / 1.6;
    const speed = 1 - 0.72 * Math.exp(-d * d);
    const simDt = dtReal * speed;
    A.t += simDt;
    if (A.t >= A.t1) { R.active = null; return null; }
    const { a, b, u } = frameAt(A.t);
    const n = R.race.cars.length, cars = new Array(n);
    for (let i = 0; i < n; i++) {
      const o = i * STRIDE, pa = a.data, pb = b.data;
      let dy = pb[o + 2] - pa[o + 2];
      while (dy > Math.PI) dy -= 2 * Math.PI;
      while (dy < -Math.PI) dy += 2 * Math.PI;
      const st = pa[o + 5];
      cars[i] = {
        dist: pa[o] + (pb[o] - pa[o]) * u, lat: pa[o + 1] + (pb[o + 1] - pa[o + 1]) * u, yaw: pa[o + 2] + dy * u,
        speed: pa[o + 3] + (pb[o + 3] - pa[o + 3]) * u, steer: pa[o + 4] + (pb[o + 4] - pa[o + 4]) * u,
        state: ['run', 'pit', 'dnf', 'fin', 'dnf'][st], hidden: st === 4, drs: pa[o + 6] > 0.5, compound: COMP[pa[o + 7]] || 'M',
      };
    }
    // camera script: tracking shot alongside → chase → trackside at the pass point
    const p = (A.t - A.ev.t0) / (A.t1 - A.ev.t0);
    const shot = p < 0.34 ? 0 : p < 0.62 ? 1 : 2;
    const cam = shot === 0 ? { mode: 'rside', focus: A.ev.x } : shot === 1 ? { mode: 'rchase', focus: A.ev.x } : { mode: 'rtv', focus: A.ev.x, s: A.ev.s + 35 };
    const cut = shot !== A.shot; A.shot = shot;
    return { cars, sc: a.sc, cam, cut, speed, simDt, progress: p };
  };
})(window.PW);
