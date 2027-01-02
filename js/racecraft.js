// PITWALL — racecraft: marbles off the racing line and the pit-stop launch.
//  * Marbles: as the race goes on, worn rubber collects on the outside of the corners,
//    off the racing line. You can see it build up as a band of dark pellets, and in
//    Driver mode running wide over it costs grip. Rain washes it away.
//  * Pit launch: in Driver mode you leave the box yourself. Wait for the lollipop to
//    turn green, then hit the throttle. Your reaction is added to the stop time; going
//    too early makes the crew hold you for longer.
//  * Stewards: in Driver mode, run into the back of another car hard and the incident
//    goes under investigation. A light touch is a racing incident; a big hit, a second
//    offence or putting the other car out costs a time penalty.
(function (PW) {
  const UI = PW.UI, V = PW.View3D, T = window.THREE, $ = (id) => document.getElementById(id);
  const clamp = PW.clamp, sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

  // ================================================================ marbles
  const EDGE = 7.0, BAND = 3.0, GRIP_LOSS = 0.14;
  const MB = (PW.Marbles = { mesh: null, level: 0 });
  // How much of a corner this point is (0 = straight, 1 = a real corner).
  const strAt = (tr, s) => {
    let a = 0;
    for (const o of [-4, 0, 4]) a += tr.kap[Math.floor(PW.mod(s + o, tr.L) / tr.ds) % tr.K];
    a /= 3;
    return { str: clamp((Math.abs(a) * 140 - 0.25) / 0.6, 0, 1), side: -Math.sign(a) || 1 }; // outside of the corner
  };
  MB.on = (race) => !!(race && race.cfg && !race.cfg.timeTrial && !race.cfg.practiceSession);

  MB.build = function (scene, race) {
    MB.mesh = null; MB.level = 0;
    if (!race || !race.track || !V.P || !V.E) return;
    const tr = race.track, step = 2, pos = [], uv = [];
    let prev = null;
    for (let s = 0; s <= tr.L; s += step) {
      const a = strAt(tr, s), cur = a.str > 0.05 ? { s, ...a } : null;
      if (prev && cur && prev.side === cur.side) {
        const ring = (q) => {
          const inner = q.side * (EDGE - BAND * q.str), outer = q.side * EDGE;
          const pi = V.P(q.s, inner), po = V.P(q.s, outer);
          return [[pi.x, V.E(q.s, inner) + 0.05, pi.z, 0, q.s / 8], [po.x, V.E(q.s, outer) + 0.05, po.z, 1, q.s / 8]];
        };
        const [a0, a1] = ring(prev), [b0, b1] = ring(cur);
        for (const v of [a0, a1, b0, a1, b1, b0]) { pos.push(v[0], v[1], v[2]); uv.push(v[3], v[4]); }
      }
      prev = cur;
    }
    if (!pos.length) return;
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    // rubber pellets, denser towards the outer edge, over a faint grey dusting
    const tex = PW.Gfx && PW.Gfx.tex ? PW.Gfx.tex(128, 256, (c, w, h) => {
      const gr = c.createLinearGradient(0, 0, w, 0);
      gr.addColorStop(0, 'rgba(34,30,26,0)'); gr.addColorStop(0.45, 'rgba(34,30,26,0.22)'); gr.addColorStop(0.88, 'rgba(26,23,20,0.5)'); gr.addColorStop(1, 'rgba(26,23,20,0.18)');
      c.fillStyle = gr; c.fillRect(0, 0, w, h);
      let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      for (let i = 0; i < 4200; i++) {
        const u = Math.pow(rnd(), 0.55), x = u * w, y = rnd() * h, r = 0.6 + rnd() * (u > 0.6 ? 1.8 : 1.0);
        c.fillStyle = `rgba(${12 + rnd() * 16 | 0},${11 + rnd() * 12 | 0},${10 + rnd() * 10 | 0},${(0.55 + rnd() * 0.4) * (u < 0.15 ? u / 0.15 : 1)})`;
        c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
      }
    }) : null;
    if (!tex) return;
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    const m = new T.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, depthWrite: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    MB.mesh = new T.Mesh(g, m); MB.mesh.renderOrder = 2; MB.mesh.visible = false; MB.mesh.matrixAutoUpdate = false;
    scene.add(MB.mesh);
  };

  // Rubber builds up over the first ~35% of the race; a wet track washes it off.
  MB.update = function (race, dt) {
    if (!MB.on(race)) { race.marbles = 0; return; }
    const L = race.track.L, done = Math.max(race.leaderLap || 0, (race.leadDist || 0) / L);
    const wet = clamp(((race.wx && race.wx.w) || 0) * 4, 0, 1);
    const target = clamp((done - 0.6) / Math.max(2, race.laps * 0.35), 0, 1) * (1 - wet);
    const cur = race.marbles || 0;
    race.marbles = cur + (target - cur) * Math.min(1, dt * (target < cur ? 0.25 : 0.6));
    const P = race.player;
    if (P && race.cfg.drive && !race.marbleSaid && race.marbles > 0.6 && P.state === 'run') {
      race.marbleSaid = true;
      race.say('Lots of marbles off line now. Stay on the racing line through the corners.', 'player', P);
    }
  };

  // Driver-mode grip: running wide onto the marbles costs up to 14% grip.
  if (PW.Drive) {
    PW.Drive.gripFx = function (race, c, s, lat) {
      const m = race.marbles || 0;
      if (m < 0.03) { PW.Drive.hud.marbles = false; return 1; }
      const a = strAt(race.track, s), out = lat * a.side, inner = EDGE - BAND * a.str;
      const k = a.str * sstep(inner, inner + 1.2, out) * m;
      PW.Drive.hud.marbles = k > 0.25;
      return 1 - GRIP_LOSS * k;
    };
  }

  // ================================================================ pit launch
  let flash = (t, cls, ms) => UI && UI.flashDrive && UI.flashDrive(t, cls, ms);
  const goEl = () => $('pitGo');
  const setGo = (st) => {
    const el = goEl(); if (!el) return;
    el.className = 'pit-go' + (st ? ' on ' + st : '');
    el.querySelector('b').textContent = st === 'go' ? 'GO' : st === 'early' ? 'HOLD' : 'WAIT';
  };
  function pitLaunch(c, p, dt) {
    if (!this.cfg.drive || this.cfg.mp || !c.isPlayer) return true;
    if (PW.Replay && PW.Replay.active) return true; // never stall the race under a replay
    let L = p.lt;
    if (!L) {
      L = p.lt = { armed: false, wait: 0, early: false, green: false };
      const cut = Math.min(0.25, p.stopT * 0.1); // an average launch costs about what this saves
      p.stopT -= cut; p.stopT0 -= cut;
      setGo('wait');
      flash('PIT STOP · launch when the lollipop turns GREEN', 'info', 1800);
    }
    if (p.stopT > 0.1) PW.Drive.autoLatch = false; // auto throttle waits for your launch
    PW.Drive.readInput(dt);
    const thr = PW.Drive.input.thr > 0.5;
    if (PW.Drive.input.thr < 0.2) L.armed = true; // a throttle held all the way down the pit lane doesn't count
    if (p.stopT > 0.1) {
      if (L.armed && thr && p.stopT < 1.0 && !L.early) {
        L.early = true; L.armed = false; p.stopT += 0.6; p.stopT0 += 0.6;
        setGo('early'); flash('TOO EARLY! The crew holds you · +0.6 s', 'bad', 1600);
      }
      return true;
    }
    if (!L.green) { L.green = true; setGo('go'); }
    L.wait += dt;
    if ((L.armed && thr) || L.wait > 1.5) {
      const t = L.wait;
      p.stopT0 += t; p.stopT = 0; setGo(null);
      this.pitLaunches = (this.pitLaunches || []).concat(t);
      flash(t >= 1.5 ? 'SLOW LAUNCH · the crew waved you out' : `LAUNCH ${t.toFixed(2)} s · stop ${p.stopT0.toFixed(1)} s`, t < 0.3 ? 'info' : 'warn', 2400);
      return true;
    }
    p.stopT = 0.1; // the car sits on the green until you go
    return false;
  }
  PW.PitLaunch = { fn: pitLaunch };

  // ================================================================ stewards
  const ST = (PW.Stewards = { LIGHT: 9, HARD: 14 }); // closing speed in m/s (≈32 and 50 km/h)
  if (PW.Drive) {
    PW.Drive.onContact = function (race, c, o, close) {
      if (!c.isPlayer || race.cfg.timeTrial || race.cfg.practiceSession || race.formation || race.chequered) return;
      if (PW.Settings && PW.Settings.get('penalties') === false) return;
      if (close < ST.LIGHT || (c.lastIncT != null && race.t - c.lastIncT < 6)) return; // a touch, or the same incident
      c.lastIncT = race.t;
      (race.stewardQ || (race.stewardQ = [])).push({ due: race.t + 4, id: o.id, code: o.code, close });
      race.say(`Incident involving ${c.code} and ${o.code}: under investigation.`, 'flag', c);
      flash(`INCIDENT WITH ${o.code} · UNDER INVESTIGATION`, 'warn', 2600);
    };
  }
  // verdicts come four seconds later, so a car the hit put out counts against you
  ST.update = function (race) {
    const P = race.player, list = race.stewardQ;
    if (!P || !list || !list.length) return;
    for (const inc of list.slice()) {
      if (race.t < inc.due) continue;
      list.splice(list.indexOf(inc), 1);
      const o = race.cars.find((x) => x.id === inc.id), out = o && o.state === 'dnf';
      const sec = out ? 10 : inc.close >= ST.HARD || P.incWarned ? 5 : 0;
      if (!sec) {
        P.incWarned = true;
        race.say(`No further action on the contact with ${inc.code}, but that's your warning.`, 'flag', P);
        flash('NO FURTHER ACTION · WARNING', 'info', 2400);
      } else {
        P.pen = (P.pen || 0) + sec;
        race.say(`PENALTY: ${sec} seconds for causing a collision with ${inc.code}${out ? ', who is out of the race' : ''}.`, 'flag', P);
        flash(`+${sec} s PENALTY · CAUSING A COLLISION`, 'bad', 3000);
      }
    }
  };

  // ================================================================ hooks
  if (V && V.build) {
    const baseBuild = V.build;
    V.build = function (race) {
      const out = baseBuild.apply(this, arguments);
      try { MB.build(V.scene, race); } catch (e) { MB.mesh = null; }
      return out;
    };
  }
  const baseFrame = UI.frame;
  UI.frame = function (dt, ts) {
    baseFrame.call(this, dt, ts);
    const r = this.race;
    if (!r) return;
    if (!r.pitLaunch) r.pitLaunch = pitLaunch;
    if (!this.paused) ST.update(r);
    if (!this.paused && !PW.Replay.active && !r.over) MB.update(r, dt * (this.cfg && this.cfg.drive ? 1 : (this.speed || 1)));
    if (MB.mesh) {
      const lv = r.marbles || 0;
      MB.mesh.material.opacity = Math.min(1, lv * 1.1);
      MB.mesh.visible = lv > 0.01;
    }
    const P = r.player, live = this.cfg && this.cfg.drive && P && P.state === 'run' && !this.paused && !r.over;
    document.body.classList.toggle('on-marbles', !!(live && PW.Drive.hud.marbles));
    if (P && P.state !== 'pit' && goEl() && goEl().classList.contains('on')) setGo(null);
  };
  const baseInit = UI.init;
  UI.init = function () {
    baseInit.call(this);
    const g = document.querySelector('.rt-gaps');
    if (g) g.insertAdjacentHTML('afterend', '<div class="marble-tag">MARBLES · LOW GRIP</div>');
    const tw = $('trackwrap') || document.body;
    tw.insertAdjacentHTML('beforeend', '<div id="pitGo" class="pit-go"><i></i><b>WAIT</b><small>throttle on green</small></div>');
  };
})(window.PW);
