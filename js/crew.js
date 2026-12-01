// PITWALL — pit crews. 17 people per team wait at their garage, run out when
// their car comes down the pit lane, and perform the stop on a timeline:
// jacks up → wheels off → new wheels on → jacks down → lollipop release.
// Every body part, tyre and tool is an InstancedMesh, so ~170 people ≈ 10 draws.
(function (PW) {
  const T = window.THREE;
  const Crew = (PW.Crew = { ok: !!T, build() {}, update() {}, carVisual() { return null; } });
  if (!T) return;

  const N = 17;
  const WHEELS = [[1.82, 0.84], [1.82, -0.84], [-1.6, 0.81], [-1.6, -0.81]]; // FL FR RL RR (car local x, z)
  const sstep = (a, b, x) => { const t = PW.clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

  // Stop timeline from elapsed stationary time e and total stop time T0.
  Crew.timeline = function (pit) {
    const T0 = pit.stopT0, e = pit.phase === 'stop' ? T0 - pit.stopT : pit.phase === 'out' ? T0 + 1 : -1;
    const fit = [0, 1, 2, 3].map((i) => {
      if (i === pit.slowCorner) { const f1 = T0 - 0.6; return [f1 - 0.6, f1]; }
      return [0.78, 1.38];
    });
    const lastFit = Math.max(...fit.map((f) => f[1]));
    const down = Math.min(lastFit + 0.25, T0 - 0.15);
    return { e, T0, rem: [0.3, 0.65], fit, up: sstep(0.12, 0.32, e) * (1 - sstep(down, down + 0.15, e)), released: pit.phase === 'out' };
  };

  // What the car itself should look like during the stop (lift, missing wheels, new compound).
  Crew.carVisual = function (c) {
    if (c.state !== 'pit' || !c.pit || c.pit.phase === 'in') return null;
    const tl = Crew.timeline(c.pit);
    const off = tl.fit.map((f) => tl.e > 0.45 && tl.e < f[1] - 0.08);
    return { lift: tl.up * 0.11, off, compound: tl.e > 0.8 ? c.pit.c : c.pit.from };
  };

  Crew.build = function (scene, race, P) {
    const tr = race.track, ps = tr.pitSide, nT = PW.TEAMS.length, total = nT * N;
    const flat = (c) => new T.MeshStandardMaterial({ color: c, roughness: 0.75 });
    const geo = {
      torso: new T.CylinderGeometry(0.2, 0.16, 0.6, 10).scale(0.72, 1, 1.15),
      head: new T.SphereGeometry(0.145, 14, 10),
      visor: new T.SphereGeometry(0.148, 12, 4, Math.PI - 0.8, 1.6, 1.25, 0.5),
      leg: new T.CylinderGeometry(0.085, 0.07, 0.86, 8).translate(0, -0.43, 0),
      arm: new T.CylinderGeometry(0.06, 0.05, 0.62, 7).translate(0, -0.31, 0),
      tyre: new T.CylinderGeometry(0.36, 0.36, 0.38, 16).rotateZ(Math.PI / 2),
      band: new T.TorusGeometry(0.3, 0.03, 6, 20).rotateY(Math.PI / 2),
      gun: new T.BoxGeometry(0.34, 0.12, 0.12),
      bar: new T.BoxGeometry(1, 0.08, 0.1),
      pole: new T.CylinderGeometry(0.025, 0.025, 2.0, 6),
      sign: new T.CylinderGeometry(0.26, 0.26, 0.03, 18).rotateZ(Math.PI / 2),
    };
    const I = (g, m, n) => { const im = new T.InstancedMesh(g, m, n); im.castShadow = true; im.frustumCulled = false; scene.add(im); return im; };
    const C = (Crew.inst = {
      torso: I(geo.torso, flat(0xffffff), total), head: I(geo.head, new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, metalness: 0 }), total),
      visor: I(geo.visor, new T.MeshStandardMaterial({ color: 0x07090c, roughness: 0.15, metalness: 0.6 }), total),
      leg: I(geo.leg, flat(0xffffff), total * 2), arm: I(geo.arm, flat(0xffffff), total * 2),
      tyre: I(geo.tyre, new T.MeshStandardMaterial({ color: 0x111111, roughness: 0.9 }), nT * 8), band: I(geo.band, new T.MeshBasicMaterial({ color: 0xffffff }), nT * 8),
      gun: I(geo.gun, new T.MeshStandardMaterial({ color: 0x24272d, metalness: 0.6, roughness: 0.4 }), nT * 4),
      bar: I(geo.bar, new T.MeshStandardMaterial({ color: 0x9aa0a8, metalness: 0.7, roughness: 0.35 }), nT * 2),
      pole: I(geo.pole, flat(0x222222), nT), sign: I(geo.sign, new T.MeshBasicMaterial({ color: 0xffffff }), nT),
    });
    const col = new T.Color();
    Crew.teams = PW.TEAMS.map((team, gi) => {
      const sb = tr.pitIn + tr.boxOffset(gi), car = P(sb, ps * 22);
      const people = [];
      for (let k = 0; k < N; k++) {
        const hp = P(sb + (k - 8) * 0.85, ps * 28.6);
        people.push({ x: hp.x, z: hp.z, home: { x: hp.x, z: hp.z, fx: -ps * hp.nx, fz: -ps * hp.nz }, fx: -ps * hp.nx, fz: -ps * hp.nz, walk: Math.random() * 6, crouch: 0, arms: 0.15 });
        const i = gi * N + k;
        C.torso.setColorAt(i, col.set(team.color));
        C.head.setColorAt(i, col.set(team.accent || '#222'));
        C.leg.setColorAt(i * 2, col.set(team.color).multiplyScalar(0.35)); C.leg.setColorAt(i * 2 + 1, col);
        C.arm.setColorAt(i * 2, col.set(team.color)); C.arm.setColorAt(i * 2 + 1, col);
      }
      return { team, gi, sb, car, people, lastComp: 'M', release: 0 };
    });
    for (const k in C) if (C[k].instanceColor) C[k].instanceColor.needsUpdate = true;

    // reusable rig: root → legs, hip → torso/head/arms, plus hand-held items
    const R = (Crew.rig = {});
    R.root = new T.Object3D();
    R.legL = new T.Object3D(); R.legR = new T.Object3D(); R.hip = new T.Object3D();
    R.torso = new T.Object3D(); R.head = new T.Object3D(); R.armL = new T.Object3D(); R.armR = new T.Object3D();
    R.held = new T.Object3D(); R.gun = new T.Object3D(); R.pole = new T.Object3D(); R.sign = new T.Object3D();
    R.root.add(R.legL, R.legR, R.hip); R.hip.add(R.torso, R.head, R.armL, R.armR, R.held, R.gun, R.pole, R.sign);
    R.legL.position.z = 0.11; R.legR.position.z = -0.11;
    R.torso.position.y = 0.3; R.head.position.y = 0.74;
    R.armL.position.set(0, 0.55, 0.27); R.armR.position.set(0, 0.55, -0.27);
    R.held.position.set(0.45, 0.2, 0); R.gun.position.set(0.5, 0.22, 0);
    R.pole.position.set(0.32, 0.6, 0); R.sign.position.set(0.32, 1.62, 0);
    Crew.hidden = new T.Matrix4().makeScale(0, 0, 0);
  };

  // Station for person k: where to stand (car-local), pose, and whether holding a tyre.
  function station(k, tl, ps) {
    const e = tl.e;
    if (k < 4) { // wheel gun
      const [wx, wz] = WHEELS[k], s = Math.sign(wz);
      return { x: wx, z: wz + s * 0.95, fx: 0, fz: -s, crouch: 1, arms: 1.15, gun: true, spin: e > tl.rem[0] && e < tl.fit[k][1] + 0.15 };
    }
    if (k < 8) { // takes the old wheel off
      const i = k - 4, [wx, wz] = WHEELS[i], s = Math.sign(wz), t = sstep(tl.rem[0], tl.rem[1], e);
      return { x: wx - 0.5 - t * 0.5, z: wz + s * (1.05 + t * 1.5), fx: 0, fz: -s, crouch: 0.6 - t * 0.4, arms: 1.25, tyre: e > 0.45 ? 'old' : null, wheel: i };
    }
    if (k < 12) { // fits the new wheel
      const i = k - 8, [wx, wz] = WHEELS[i], s = Math.sign(wz), [f0, f1] = tl.fit[i];
      const tin = sstep(f0, f1 - 0.15, e), tout = sstep(f1 + 0.05, f1 + 0.5, e);
      return { x: wx + 0.6 - tin * 0.3 + tout * 0.4, z: wz + s * (1.7 - tin * 0.65 + tout * 0.6), fx: 0, fz: -s, crouch: 0.3 + tin * 0.4 - tout * 0.6, arms: 1.25, tyre: e < f1 - 0.08 ? 'new' : null, wheel: i };
    }
    if (k === 12) return { x: 4.05, z: 0, fx: -1, fz: 0, crouch: 0.35 + 0.25 * tl.up, arms: 0.95, jack: 'front' };
    if (k === 13) return { x: -3.7, z: 0, fx: 1, fz: 0, crouch: 0.35 + 0.25 * tl.up, arms: 0.95, jack: 'rear' };
    if (k === 14) return { x: 4.9, z: -ps * 1.3, fx: -1, fz: ps * 0.4, crouch: 0, arms: 1.4, lollipop: true };
    const s = k === 15 ? 1 : -1; // side stabilisers
    return { x: 0.1, z: s * 1.45, fx: 0, fz: -s, crouch: 0.85, arms: 1.0 };
  }

  Crew.update = function (race, dt, hdr, carsOverride) {
    if (!Crew.teams) return;
    const C = Crew.inst, R = Crew.rig, ps = race.track.pitSide, L = race.track.L;
    let ti = 0, gi = 0, bi = 0;
    for (const tm of Crew.teams) {
      // the team car that's coming in, stopped, or just leaving
      let car = null, best = Infinity;
      for (const c of carsOverride || race.cars) {
        if (c.team !== tm.team || c.state !== 'pit' || !c.pit) continue;
        const toBox = c.pit.box - c.dist;
        const active = (c.pit.phase === 'in' && toBox < 110) || c.pit.phase === 'stop' || (c.pit.phase === 'out' && -toBox < 10);
        if (active && Math.abs(toBox) < best) { best = Math.abs(toBox); car = c; }
      }
      const tl = car ? Crew.timeline(car.pit) : null;
      if (car && tl.released) tm.release = 1.2;
      tm.release = Math.max(0, tm.release - dt);
      const q = tm.car, ch = Math.cos(q.h), sh = Math.sin(q.h);
      const toW = (lx, lz) => [q.x + lx * ch - lz * sh, q.z + lx * sh + lz * ch];
      const dirW = (fx, fz) => [fx * ch - fz * sh, fx * sh + fz * ch];
      const oldC = car ? PW.COMPOUNDS[car.pit.from].color : '#fff', newC = car ? PW.COMPOUNDS[car.pit.c].color : '#fff';

      tm.people.forEach((p, k) => {
        let tx = p.home.x, tz = p.home.z, fx = p.home.fx, fz = p.home.fz, crouch = 0, arms = 0.15, st = null;
        if (car && !(tl.released && tm.release <= 0)) {
          st = station(k, tl.e < 0 ? { ...tl, e: 0 } : tl, ps);
          [tx, tz] = toW(st.x, st.z); [fx, fz] = dirW(st.fx, st.fz);
          crouch = car.pit.phase === 'in' ? 0.2 : st.crouch; arms = st.arms;
        }
        // run to the target (pit crews sprint)
        const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz), sp = Math.min(d, dt * 6.5);
        const moving = d > 0.08;
        if (moving) { p.x += (dx / d) * sp; p.z += (dz / d) * sp; p.walk += dt * 13; }
        const face = moving && d > 0.6 ? [dx / d, dz / d] : [fx, fz];
        p.fx += (face[0] - p.fx) * Math.min(1, dt * 10); p.fz += (face[1] - p.fz) * Math.min(1, dt * 10);
        p.crouch += ((moving && d > 0.6 ? 0 : crouch) - p.crouch) * Math.min(1, dt * 8);
        p.arms += ((moving && d > 0.6 ? 0.3 : arms) - p.arms) * Math.min(1, dt * 8);

        // pose the rig
        const swing = moving ? Math.sin(p.walk) * 0.7 : 0;
        R.root.position.set(p.x, 0, p.z);
        R.root.rotation.set(0, -Math.atan2(p.fz, p.fx), 0);
        const hipY = 0.9 - p.crouch * 0.42;
        R.hip.position.set(0, hipY, 0); R.hip.rotation.set(0, 0, -p.crouch * 0.5);
        R.legL.position.y = R.legR.position.y = hipY;
        R.legL.rotation.z = swing + p.crouch * 1.25; R.legR.rotation.z = -swing + p.crouch * 0.35;
        R.armL.rotation.z = p.arms - swing * 0.6; R.armR.rotation.z = p.arms + swing * 0.6;
        R.root.updateMatrixWorld(true);
        const i = tm.gi * N + k;
        C.torso.setMatrixAt(i, R.torso.matrixWorld); C.head.setMatrixAt(i, R.head.matrixWorld); C.visor.setMatrixAt(i, R.head.matrixWorld);
        C.leg.setMatrixAt(i * 2, R.legL.matrixWorld); C.leg.setMatrixAt(i * 2 + 1, R.legR.matrixWorld);
        C.arm.setMatrixAt(i * 2, R.armL.matrixWorld); C.arm.setMatrixAt(i * 2 + 1, R.armR.matrixWorld);

        // carried tyres
        if (k >= 4 && k < 12) {
          const holding = st && st.tyre && car.pit.phase !== 'in' ? st.tyre : st && k >= 8 && car.pit.phase === 'in' ? 'new' : null;
          const keepOld = !st && p.lastTyre === 'old' && Math.hypot(p.x - p.home.x, p.z - p.home.z) > 1;
          const what = holding || (keepOld ? 'old' : null);
          if (what) p.lastTyre = what; else if (!keepOld) p.lastTyre = null;
          if (what) {
            C.tyre.setMatrixAt(ti, R.held.matrixWorld); C.band.setMatrixAt(ti, R.held.matrixWorld);
            C.band.setColorAt(ti, new T.Color(what === 'old' ? (p.oldCol || oldC) : newC).multiplyScalar(hdr ? 1.4 : 1));
            if (what === 'old' && car) p.oldCol = oldC;
          } else { C.tyre.setMatrixAt(ti, Crew.hidden); C.band.setMatrixAt(ti, Crew.hidden); }
          ti++;
        }
        if (k < 4) {
          if (st && st.gun) { R.gun.rotation.x = st.spin ? performance.now() * 0.05 : 0; R.gun.updateMatrixWorld(true); C.gun.setMatrixAt(gi, R.gun.matrixWorld); }
          else C.gun.setMatrixAt(gi, Crew.hidden);
          gi++;
        }
        if (k === 14) {
          if (st && st.lollipop) {
            C.pole.setMatrixAt(tm.gi, R.pole.matrixWorld); C.sign.setMatrixAt(tm.gi, R.sign.matrixWorld);
            const go = tl.released || (tl.e > tl.T0 - 0.12);
            C.sign.setColorAt(tm.gi, new T.Color(go ? 0x10e060 : 0xff1a10).multiplyScalar(hdr ? 3 : 1));
          } else { C.pole.setMatrixAt(tm.gi, Crew.hidden); C.sign.setMatrixAt(tm.gi, Crew.hidden); }
        }
      });

      // jack bars from the jack men's hands to the nose / rear crash structure
      [[12, 3.2, 'front'], [13, -2.75, 'rear']].forEach(([k, carX]) => {
        const p = tm.people[k], on = car && !tl.released && Math.hypot(...[p.x - toW(k === 12 ? 4.05 : -3.7, 0)[0], p.z - toW(k === 12 ? 4.05 : -3.7, 0)[1]]) < 0.6;
        if (!on) { C.bar.setMatrixAt(bi++, Crew.hidden); return; }
        const [ax, az] = toW(carX, 0), hx = p.x + p.fx * 0.45, hz = p.z + p.fz * 0.45;
        const ay = 0.12 + tl.up * 0.11, hy = 0.75 - p.crouch * 0.3;
        const len = Math.hypot(ax - hx, az - hz, ay - hy);
        const m = new T.Matrix4().compose(new T.Vector3((ax + hx) / 2, (ay + hy) / 2, (az + hz) / 2),
          new T.Quaternion().setFromUnitVectors(new T.Vector3(1, 0, 0), new T.Vector3(ax - hx, ay - hy, az - hz).normalize()), new T.Vector3(len, 1, 1));
        C.bar.setMatrixAt(bi++, m);
      });
    }
    for (const k in C) { C[k].instanceMatrix.needsUpdate = true; if (C[k].instanceColor) C[k].instanceColor.needsUpdate = true; }
    void L;
  };
})(window.PW);
