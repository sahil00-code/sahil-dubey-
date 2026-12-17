// PITWALL — a living crowd. Fans in the grandstands wave flags in team colours, and
// camera flashes sparkle along the stands: a few at a time in daylight, lots at dusk
// and night, and a burst of them whenever cars go past and after the chequered flag.
// When the leader takes the flag, a marshal on the pit wall at the line waves the
// chequered flag until the race is over.
(function (PW) {
  const UI = PW.UI, V = PW.View3D, T = window.THREE, Gx = PW.Gfx;
  const CW = (PW.Crowd = { flags: null, flash: null, list: [], stands: [] });
  if (!T || !V || !Gx) return;
  const m4 = new T.Matrix4(), qa = new T.Quaternion(), e3 = new T.Euler(), v3 = new T.Vector3(), one = new T.Vector3(1, 1, 1), col = new T.Color();
  const FLAG_C = ['#e10600', '#ffd23f', '#f2f2f2', '#19d3c5', '#ff7a1a', '#3b6bff', '#2ecc71', '#b06bff'];

  CW.build = function (scene) {
    CW.flags = CW.poles = CW.flash = null; CW.list = []; CW.stands = [];
    const stands = V.standList || [], RK = V.RAKE;
    if (!stands.length || !RK) return;
    const teamC = PW.TEAMS.map((t) => t.color), rnd = Math.random;
    for (const st of stands) {
      st.gi.updateWorldMatrix(true, false);
      const c = st.gi.localToWorld(v3.set(0, (RK.y0 + RK.y1) / 2, RK.d / 2)).clone();
      const pts = []; // seat positions for flashes
      for (let k = 0; k < 24; k++) { const f = rnd(); pts.push(st.gi.localToWorld(new T.Vector3((rnd() - 0.5) * st.len * 0.94, RK.y0 + f * (RK.y1 - RK.y0) + 1.2, f * RK.d))); }
      const yaw = st.gi.parent ? st.gi.parent.rotation.y : 0;
      CW.stands.push({ s: st.s, c, pts, yaw });
      const n = Math.round(st.len / 6.5);
      for (let k = 0; k < n; k++) {
        const f = 0.15 + rnd() * 0.75, p = st.gi.localToWorld(new T.Vector3((rnd() - 0.5) * st.len * 0.9, RK.y0 + f * (RK.y1 - RK.y0) + 1.0, f * RK.d)); // the fan's hands
        CW.list.push({ p, yaw: yaw + (rnd() - 0.5) * 0.6, ph: rnd() * 6.3, sp: 2.2 + rnd() * 1.6, c: rnd() < 0.6 ? teamC[(rnd() * teamC.length) | 0] : FLAG_C[(rnd() * FLAG_C.length) | 0] });
      }
    }
    if (CW.list.length) {
      // a flag on a pole held by a fan: the pole pivots at their hands, the cloth hangs off the top
      const cloth = new T.PlaneGeometry(1.6, 1.0, 4, 1).translate(0.8, 1.75, 0);
      const mat = new T.MeshStandardMaterial({ roughness: 0.85, side: T.DoubleSide });
      const fl = new T.InstancedMesh(cloth, mat, CW.list.length);
      fl.instanceMatrix.setUsage(T.DynamicDrawUsage);
      CW.list.forEach((f, i) => fl.setColorAt(i, col.set(f.c)));
      fl.castShadow = false; fl.receiveShadow = false; fl.frustumCulled = false;
      const poles = new T.InstancedMesh(new T.CylinderGeometry(0.025, 0.03, 2.3, 4).translate(0, 1.15, 0), new T.MeshStandardMaterial({ color: 0x2a2a2a, roughness: 0.6 }), CW.list.length);
      poles.instanceMatrix.setUsage(T.DynamicDrawUsage); poles.frustumCulled = false;
      scene.add(poles); CW.poles = poles;
      scene.add(fl); CW.flags = fl;
    }
    CW.flash = new Gx.Particles(500, true, Gx.soft('rgba(255,255,255,1)', 'rgba(210,225,255,0)'));
    scene.add(CW.flash.points);
    CW.t = 0;
  };

  CW.update = function (race, dt) {
    if (!CW.flash) return;
    CW.t += dt;
    const t = CW.t, cam = V.camPos;
    // flags: each one sways on its pole and the cloth twists with it
    if (CW.flags && dt > 0) {
      CW.list.forEach((f, i) => {
        const w = Math.sin(t * f.sp + f.ph);
        e3.set(Math.sin(t * f.sp * 0.5 + f.ph) * 0.1, f.yaw + w * 0.5, w * 0.45);
        qa.setFromEuler(e3);
        m4.compose(v3.set(f.p.x, f.p.y + Math.abs(w) * 0.15, f.p.z), qa, one);
        CW.flags.setMatrixAt(i, m4); CW.poles.setMatrixAt(i, m4);
      });
      CW.flags.instanceMatrix.needsUpdate = true; CW.poles.instanceMatrix.needsUpdate = true;
    }
    // flashes
    if (V.smoke) CW.flash.mat.uniforms.scale.value = V.smoke.mat.uniforms.scale.value;
    const night = V.tod && V.tod.night > 0, dusk = V.todName === 'dusk' || V.todName === 'golden';
    const base = night ? 5 : dusk ? 3 : 0.8, bright = night ? 1 : dusk ? 0.8 : 0.55;
    const L = race && race.track ? race.track.L : 0;
    if (dt > 0 && cam && L) {
      for (const st of CW.stands) {
        if (cam.distanceToSquared(st.c) > 600 * 600) continue;
        let near = false;
        for (const c of race.cars) { if (c.state === 'run' && Math.abs(PW.mod(c.dist - st.s + L / 2, L) - L / 2) < 90) { near = true; break; } }
        const rate = base * (near ? 6 : 1) * (race.chequered ? 3 : 1);
        let n = rate * dt; n = Math.floor(n) + (Math.random() < n % 1 ? 1 : 0);
        for (let k = 0; k < n; k++) {
          const p = st.pts[(Math.random() * st.pts.length) | 0], j = 2.5;
          CW.flash.emit(p.x + (Math.random() - 0.5) * j, p.y + (Math.random() - 0.5) * 1.5, p.z + (Math.random() - 0.5) * j, 0, 0, 0, 0.06 + Math.random() * 0.05, 0.45 + Math.random() * 0.35, 0, bright, 1, 1, 1, 1, 0);
        }
      }
    }
    CW.flash.update(dt);
  };

  // ---------------------------------------------------------------- chequered flag
  const FW = 16, FH = 10; // cloth segments
  CW.buildFlag = function (scene, race) {
    CW.chq = null;
    const tr = race && race.track; if (!tr || !V.P || !V.E) return;
    const side = tr.pitSide || 1, lat = side * 12.4, q = V.P(0, lat);
    const g = new T.Group(); g.position.set(q.x, V.E(0, lat), q.z); g.rotation.y = -q.h;
    const gi = new T.Group(); gi.scale.z = side; g.add(gi); // +z points away from the track
    const M = (c, r = 0.7) => new T.MeshStandardMaterial({ color: c, roughness: r });
    const add = (geo, mat, x, y, z, parent = gi) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m; };
    add(new T.BoxGeometry(1.6, 1.3, 1.4), M(0x3a3f47, 0.85), 0, 0.65, 0.3); // the platform on the wall
    add(new T.CylinderGeometry(0.08, 0.08, 0.85, 6), M(0x1b1e24), -0.13, 1.72, 0.3); add(new T.CylinderGeometry(0.08, 0.08, 0.85, 6), M(0x1b1e24), 0.13, 1.72, 0.3);
    add(new T.BoxGeometry(0.48, 0.66, 0.28), M(0xff6a00, 0.6), 0, 2.45, 0.3); // marshal's overalls
    add(new T.SphereGeometry(0.15, 12, 10), M(0xf2f2f2, 0.35), 0, 2.95, 0.3); // helmet
    add(new T.CylinderGeometry(0.05, 0.05, 0.6, 6), M(0xff6a00, 0.6), -0.32, 2.45, 0.3).rotation.z = 0.25; // the other arm
    // the waving arm: a pivot at the shoulder carrying the arm, the pole and the cloth
    const arm = new T.Group(); arm.position.set(0.28, 2.7, 0.3); gi.add(arm);
    add(new T.CylinderGeometry(0.05, 0.05, 0.62, 6).translate(0, 0.31, 0), M(0xff6a00, 0.6), 0, 0, 0, arm);
    add(new T.CylinderGeometry(0.025, 0.025, 2.4, 6).translate(0, 1.2, 0), M(0x202020, 0.4), 0, 0.55, 0, arm);
    const chT = Gx.tex(128, 80, (c, w, h) => { const n = 8, sq = w / n; for (let y = 0; y < h / sq; y++) for (let x = 0; x < n; x++) { c.fillStyle = (x + y) % 2 ? '#111' : '#f4f4f4'; c.fillRect(x * sq, y * sq, sq, sq); } }, { repeat: false });
    const cloth = new T.PlaneGeometry(1.5, 1.0, FW, FH).translate(0.75, 0, 0);
    const base = Float32Array.from(cloth.attributes.position.array);
    const fl = add(cloth, new T.MeshStandardMaterial({ map: chT, roughness: 0.8, side: T.DoubleSide }), 0, 2.45, 0, arm);
    fl.rotation.y = Math.PI / 2; // the cloth swings out across the track
    g.visible = false; scene.add(g);
    CW.chq = { g, arm, cloth, base, t: 0 };
  };
  CW.updateFlag = function (race, dt) {
    const F = CW.chq; if (!F) return;
    const on = !!(race && race.chequered);
    F.g.visible = on; if (!on || !(dt > 0)) return;
    F.t += dt; const t = F.t;
    // a big figure-of-eight wave from the shoulder
    F.arm.rotation.x = -0.35 + Math.sin(t * 4.2) * 0.75;
    F.arm.rotation.z = Math.cos(t * 4.2) * 0.35;
    const P = F.cloth.attributes.position, A = P.array, B = F.base;
    for (let i = 0; i < P.count; i++) {
      const x = B[i * 3], y = B[i * 3 + 1], u = x / 1.5;
      A[i * 3 + 2] = Math.sin(x * 4.2 - t * 13 + y * 1.5) * 0.17 * u + Math.sin(t * 4.2 + 1) * 0.22 * u * u;
      A[i * 3 + 1] = y - u * u * 0.12;
    }
    P.needsUpdate = true; F.cloth.computeVertexNormals();
  };

  // ---------------------------------------------------------------- hooks
  const baseBuild = V.build;
  V.build = function (race) {
    const out = baseBuild.apply(this, arguments);
    try { CW.build(V.scene); } catch (e) { CW.flash = CW.flags = null; }
    try { CW.buildFlag(V.scene, race); } catch (e) { CW.chq = null; }
    return out;
  };
  const baseFrame = UI.frame;
  UI.frame = function (dt, ts) {
    baseFrame.call(this, dt, ts);
    if (this.view !== '3d' || !this.race) return;
    const still = this.paused || this.photo;
    try { CW.update(this.race, still ? 0 : Math.min(dt, 0.1)); CW.updateFlag(this.race, still ? 0 : Math.min(dt, 0.1)); } catch (e) { /* never break the frame loop */ }
  };
})(window.PW);
