// PITWALL — replay system. Records every car's visual state (and pit-stop
// state) each sim step into a 60 s ring buffer, detects overtakes and pit
// stops, and plays them back in slow motion with broadcast camera cuts.
(function (PW) {
  // dist, lat, yaw, speed, steer, state, drs, compound,
  // pitPhase, stopT, stopT0, slowCorner, pitFrom, pitTo, box
  const STRIDE = 15;
  const COMP = ['S', 'M', 'H', 'I', 'W'];
  const STATE = { run: 0, pit: 1, dnf: 2, fin: 3 };
  const PHASE = { in: 1, stop: 2, out: 3 };
  const PHASES = [null, 'in', 'stop', 'out'];
  const KEEP = 60, HZ = 20;

  const R = (PW.Replay = {
    frames: [], events: [], pending: [], active: null, auto: true, lastAuto: -1e9, prevRank: null,
    lat: null, onEvent: null,
  });

  R.reset = function (race) {
    R.race = race; R.frames = []; R.events = []; R.pending = []; R.active = null; R.lastAuto = -1e9;
    R.prevRank = null; R.lat = new Float32Array(race.cars.length); R.lastT = -1;
    R.pitPrev = new Array(race.cars.length).fill(0); R.pitStart = new Array(race.cars.length).fill(0); R.pitPos = new Array(race.cars.length).fill(20);
    race.cars.forEach((c) => (R.lat[c.id] = c.grid % 2 ? 2.6 : -2.6));
    R.special = { start: false, finish: false, crash: new Set() };
  };

  // Lights out, crashes and the chequered flag are highlights too.
  function detectSpecial(race) {
    const S = R.special, push = (ev) => { R.events.push(ev); R.onEvent && R.onEvent(ev); };
    if (!S.start && race.t > 9.2) {
      S.start = true;
      const pole = race.cars.find((c) => c.grid === 1);
      push({ type: 'start', x: pole.id, t: 1.2, t0: 0, t1: 9, s: 0, lap: 1, pos: 1, score: 5, id: 'start' });
    }
    for (const c of race.cars) {
      if (c.state === 'dnf' && c.dnfReason === 'Accident' && !S.crash.has(c.id)) {
        S.crash.add(c.id);
        push({ type: 'crash', x: c.id, t: c.dnfT, t0: c.dnfT - 4.5, t1: c.dnfT + 2.6, s: c.dist, lap: c.lap + 1, pos: c.grid, score: c.isPlayer ? 5 : 3, id: 'crash-' + c.id });
      }
    }
    const w = race.finishOrder[0];
    if (!S.finish && w) {
      S.finish = true;
      push({ type: 'finish', x: w.id, t: w.finishT, t0: w.finishT - 5, t1: w.finishT + 2.4, s: Math.round(w.dist / race.track.L) * race.track.L, lap: race.laps, pos: 1, score: 6, id: 'finish' });
    }
  }

  // Once a moment's window is fully recorded, keep its frames as a clip so it
  // outlives the 60 s buffer (frames are immutable, so this is just references).
  function captureClips(race, final) {
    for (const e of R.events) {
      if (e.clip || (!final && race.t < e.t1 + 0.05)) continue;
      const clip = R.frames.filter((f) => f.t >= e.t0 - 0.1 && f.t <= e.t1 + 0.1);
      if (clip.length > 8) { e.clip = clip; e.t1 = Math.min(e.t1, clip[clip.length - 1].t); }
    }
    const clipped = R.events.filter((e) => e.clip && e.type !== 'start' && e.type !== 'finish');
    if (clipped.length > 30) {
      const drop = clipped.sort((a, b) => a.score - b.score || a.t - b.t).slice(0, clipped.length - 30);
      R.events = R.events.filter((e) => !drop.includes(e));
    }
  }
  R.finalize = function (race) { if (R.race === race) { detectSpecial(race); captureClips(race, true); } };

  // The reel: lights out, the best moments in race order, the chequered flag.
  R.highlights = function () {
    const evs = R.events.filter((e) => e.clip);
    const start = evs.find((e) => e.type === 'start'), fin = evs.find((e) => e.type === 'finish');
    // best first, but keep a mix: no more than 3 passes, 2 pit stops, 2 crashes
    const cap = { ot: 3, pit: 2, crash: 2 }, used = { ot: 0, pit: 0, crash: 0 }, mid = [];
    for (const e of evs.filter((x) => x !== start && x !== fin).sort((a, b) => b.score - a.score || b.t - a.t)) {
      if (mid.length >= 6 || used[e.type] >= cap[e.type]) continue;
      used[e.type]++; mid.push(e);
    }
    mid.sort((a, b) => a.t - b.t);
    return [start, ...mid, fin].filter(Boolean);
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
    const drsOn = race.flag === 'green';
    for (const c of race.cars) {
      const tgt = latTarget(race, c);
      R.lat[c.id] = (c.manual && c.state === 'run') || c.state === 'pit' ? tgt : R.lat[c.id] + (tgt - R.lat[c.id]) * Math.min(1, dt * 1.6);
      const k = tr.kap[Math.floor(PW.mod(c.dist, L) / tr.ds) % tr.K];
      const ss = PW.mod(c.dist, L), inZone = tr.zones.some((z) => ss > z.s0 && ss < z.s1);
      const o = c.id * STRIDE;
      data[o] = c.dist; data[o + 1] = R.lat[c.id];
      data[o + 2] = tr.posAt(c.dist).h + (c.manual && c.state === 'run' ? c.psi : 0) + (c.state === 'dnf' ? 0.9 : 0);
      data[o + 3] = c.speed || 0;
      data[o + 4] = c.manual && c.state === 'run' && PW.Drive ? (PW.Drive.input.steer * 0.3) / (1 + (c.speed || 0) / 28) : Math.atan(3.6 * k);
      data[o + 5] = c.state === 'dnf' && race.t - c.dnfT > 150 ? 4 : STATE[c.state];
      data[o + 6] = c.manual ? (PW.Drive.hud.drs ? 1 : 0) : drsOn && inZone && c.state === 'run' && (race.cfg.era !== '2024' || (race.leaderLap >= 2 && c.aheadGapT < 1)) ? 1 : 0;
      data[o + 7] = COMP.indexOf(c.compound);
      const p = c.state === 'pit' && c.pit;
      if (p) {
        data[o + 8] = PHASE[p.phase]; data[o + 9] = p.stopT; data[o + 10] = p.stopT0; data[o + 11] = p.slowCorner;
        data[o + 12] = COMP.indexOf(p.from); data[o + 13] = COMP.indexOf(p.c); data[o + 14] = p.box;
      }
      trackPit(race, c, p ? PHASE[p.phase] : 0, p);
    }
    R.frames.push({ t: race.t, data, sc: race.flag === 'sc' && race.sc ? race.sc.dist : -1 });
    while (R.frames.length && race.t - R.frames[0].t > KEEP) R.frames.shift();
    detect(race);
    detectSpecial(race);
    captureClips(race, false);
    R.events = R.events.filter((e) => e.clip || e.t0 > R.frames[0].t);
  };

  // Pit stop event: when a car goes from stationary to released.
  function trackPit(race, c, ph, p) {
    const prev = R.pitPrev[c.id];
    if (ph === 1 && prev === 0) R.pitPos[c.id] = race.positionOf(c); // position before the stop shuffles it
    if (ph === 2 && prev !== 2) R.pitStart[c.id] = race.t - (p.stopT0 - p.stopT);
    if (prev === 2 && ph !== 2 && R.pitStart[c.id] > 0 && p) {
      const tStop = R.pitStart[c.id], pos = R.pitPos[c.id];
      const ev = {
        type: 'pit', x: c.id, t: tStop, t0: tStop - 3.4, t1: race.t + 2.2, tRel: race.t, pos, lap: c.lap + (PW.mod(c.dist, race.track.L) > race.track.pitIn - 1 ? 1 : 0),
        stopT: p.stopT0, from: p.from, to: p.c, slow: p.slow,
        score: (c.isPlayer ? 1 : 0) + (pos <= 3 ? 2 : pos <= 8 ? 1 : 0) + (p.slow ? 2 : 0),
        id: 'pit-' + c.id + '-' + tStop.toFixed(1),
      };
      R.events.push(ev);
      R.onEvent && R.onEvent(ev);
    }
    R.pitPrev[c.id] = ph;
  }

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
          if (R.pending.some((p) => p.x === x.id && p.y === y.id) || R.events.some((e) => e.type === 'ot' && e.x === x.id && e.y === y.id && race.t - e.t < 15)) continue;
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
      const ev = { type: 'ot', x: p.x, y: p.y, t: p.t, t0: p.t - 4.6, t1: p.t + 1.8, pos, lap: X.lap + 1, s: X.dist,
        score: (X.isPlayer || Y.isPlayer ? 3 : 0) + (pos <= 3 ? 2 : pos <= 10 ? 1 : 0), id: 'ot-' + p.x + '-' + p.y + '-' + p.t.toFixed(1) };
      R.events.push(ev);
      R.onEvent && R.onEvent(ev);
      return false;
    });
  }

  // Auto replays: worth showing, not too often, after enough has been recorded.
  R.maybeAuto = function (race) {
    if (!R.auto || R.active || race.over || race.flag !== 'green') return null;
    const ev = R.events.slice().reverse().find((e) => !e.shown && race.t >= e.t1 + 0.1 && race.t - e.t1 < 10 && e.score >= 2 && e.type !== 'start' && e.type !== 'finish');
    if (!ev || race.t - R.lastAuto < 35) return null;
    R.lastAuto = race.t;
    return ev;
  };

  R.start = function (ev) {
    const F = ev && (ev.clip || R.frames);
    if (!F || F.length < 2) return false;
    const first = F[0].t, last = F[F.length - 1].t;
    if (ev.t1 - 1 < first) return false;
    ev.shown = true;
    R.active = { ev, frames: F, t: Math.max(ev.t0, first), t1: Math.min(ev.t1, last), real: 0, shot: -1 };
    return true;
  };
  R.stop = function () { R.active = null; };

  function frameAt(t, F) {
    let lo = 0, hi = F.length - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (F[mid].t <= t) lo = mid; else hi = mid; }
    const a = F[lo], b = F[hi], u = b.t > a.t ? PW.clamp((t - a.t) / (b.t - a.t), 0, 1) : 0;
    return { a, b, u };
  }

  // playback speed through the event
  function speedAt(A) {
    const ev = A.ev;
    if (ev.type === 'pit') {
      // real speed down the pit lane, slow-mo while the crew works (long slow stops a bit quicker)
      const slow = ev.stopT > 5 ? 0.75 : 0.45;
      const inStop = PW.clamp(Math.min((A.t - ev.t + 0.6) / 0.6, (ev.tRel + 0.5 - A.t) / 0.5), 0, 1);
      return 1 - (1 - slow) * inStop;
    }
    if (ev.type === 'start') { const d = (A.t - ev.t) / 1.4; return 1 - 0.45 * Math.exp(-d * d); }
    const d = (A.t - ev.t) / (ev.type === 'crash' ? 1.2 : 1.6);
    return 1 - (ev.type === 'crash' ? 0.78 : 0.72) * Math.exp(-d * d); // speed ramp to ~0.3x through the moment
  }

  function camFor(A) {
    const ev = A.ev, p = (A.t - A.ev.t0) / (A.t1 - A.ev.t0);
    if (ev.type === 'pit') {
      const box = PW.TEAMS.indexOf(R.race.cars[ev.x].team);
      if (A.t < ev.t + 0.15) return { mode: 'rpitin', focus: ev.x, box, shot: 0 };
      const mid = ev.t + (ev.tRel - ev.t) * 0.5;
      if (A.t < mid) return { mode: 'rpitover', focus: ev.x, box, shot: 1 };
      if (A.t < ev.tRel + 0.3) return { mode: 'rpitside', focus: ev.x, box, shot: 2 };
      return { mode: 'rpitwide', focus: ev.x, box, shot: 3 };
    }
    if (ev.type === 'start') return p < 0.5 ? { mode: 'rtv', focus: ev.x, s: 85, shot: 0 } : { mode: 'rchase', focus: ev.x, shot: 1 };
    if (ev.type === 'crash') return A.t < ev.t - 0.4 ? { mode: 'rchase', focus: ev.x, shot: 0 } : { mode: 'rtv', focus: ev.x, s: ev.s + 25, shot: 1 };
    if (ev.type === 'finish') return A.t < ev.t - 1.2 ? { mode: 'rside', focus: ev.x, shot: 0 } : { mode: 'rtv', focus: ev.x, s: ev.s + 30, shot: 1 };
    const shot = p < 0.34 ? 0 : p < 0.62 ? 1 : 2;
    return shot === 0 ? { mode: 'rside', focus: ev.x, shot } : shot === 1 ? { mode: 'rchase', focus: ev.x, shot } : { mode: 'rtv', focus: ev.x, s: ev.s + 35, shot };
  }

  // Advance playback; returns what the 3D view needs, or null when finished.
  R.update = function (dtReal) {
    const A = R.active;
    if (!A) return null;
    A.real += dtReal;
    const speed = speedAt(A), simDt = dtReal * speed;
    A.t += simDt;
    if (A.t >= A.t1) { R.active = null; return null; }
    const { a, b, u } = frameAt(A.t, A.frames);
    const n = R.race.cars.length, cars = new Array(n);
    for (let i = 0; i < n; i++) {
      const o = i * STRIDE, pa = a.data, pb = b.data;
      let dy = pb[o + 2] - pa[o + 2];
      while (dy > Math.PI) dy -= 2 * Math.PI;
      while (dy < -Math.PI) dy += 2 * Math.PI;
      const st = pa[o + 5], ph = pa[o + 8];
      cars[i] = {
        dist: pa[o] + (pb[o] - pa[o]) * u, lat: pa[o + 1] + (pb[o + 1] - pa[o + 1]) * u, yaw: pa[o + 2] + dy * u,
        speed: pa[o + 3] + (pb[o + 3] - pa[o + 3]) * u, steer: pa[o + 4] + (pb[o + 4] - pa[o + 4]) * u,
        state: ['run', 'pit', 'dnf', 'fin', 'dnf'][st], hidden: st === 4, drs: pa[o + 6] > 0.5, compound: COMP[pa[o + 7]] || 'M',
        pit: ph ? {
          phase: PHASES[ph], stopT: pb[o + 8] === ph ? pa[o + 9] + (pb[o + 9] - pa[o + 9]) * u : pa[o + 9], stopT0: pa[o + 10],
          slowCorner: pa[o + 11], from: COMP[pa[o + 12]] || 'M', c: COMP[pa[o + 13]] || 'M', box: pa[o + 14], slow: pa[o + 10] > 3.9,
        } : null,
      };
    }
    const cam = camFor(A);
    const cut = cam.shot !== A.shot; A.shot = cam.shot;
    const ec = cars[A.ev.x];
    const pitE = A.ev.type === 'pit' && ec.pit ? (ec.pit.phase === 'stop' ? ec.pit.stopT0 - ec.pit.stopT : ec.pit.phase === 'out' ? A.ev.stopT : 0) : null;
    return { cars, sc: a.sc, cam, cut, speed, simDt, progress: (A.t - A.ev.t0) / (A.t1 - A.ev.t0), pitE, ev: A.ev };
  };
})(window.PW);
