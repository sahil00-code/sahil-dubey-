// PITWALL — trackside detail that reacts to the race.
//  * LED flag panels: modern marshal light boards stand on posts along the barrier,
//    angled at oncoming cars. They light up with the race: yellow for a safety car,
//    flashing yellow for a VSC, flashing double yellows upstream of a crash, red for a
//    red flag, green for a few seconds when racing resumes, and flashing blue just
//    ahead of you when a leader is about to lap you.
//  * Wingtip vortices: in damp air (rain, a wet track, the evening) the low pressure off
//    the rear wing tips condenses into thin white trails behind fast cars, strongest
//    through high-speed corners.
(function (PW) {
  const UI = PW.UI, V = PW.View3D, T = window.THREE, Gx = PW.Gfx, $ = (id) => document.getElementById(id);
  const TF = (PW.TrackFx = { panels: null, vort: null });
  if (!T || !V) return;
  const m4 = new T.Matrix4(), q4 = new T.Quaternion(), v3 = new T.Vector3(), s3 = new T.Vector3(1, 1, 1), e3 = new T.Euler(), col = new T.Color();

  // ================================================================ LED flag panels
  const COL = {
    off: [0.035, 0.035, 0.04], yellow: [5, 3.6, 0.2], red: [5.2, 0.25, 0.15],
    green: [0.35, 4.6, 0.7], blue: [0.4, 1.3, 5.4],
  };
  TF.buildPanels = function (scene, race) {
    if (TF.panels) { TF.panels.group.parent && TF.panels.group.parent.remove(TF.panels.group); TF.panels = null; }
    const tr = race && race.track; if (!tr || !V.P || !V.E) return;
    const L = tr.L, side = -(tr.pitSide || 1), LAT = side * 16.5, list = [];
    for (let s = 60; s < L - 40; s += 175) {
      if (V.E(s, 0) > 0.4) continue; // on the bridge the wall is the deck edge
      const p = V.P(s, LAT), a = V.P(s - 2, 0), b = V.P(s + 2, 0);
      const tx = b.x - a.x, tz = b.z - a.z, tl = Math.hypot(tx, tz) || 1;
      const ix = -side * p.nx, iz = -side * p.nz; // towards the track
      const fx = -tx / tl * 0.55 + ix * 0.85, fz = -tz / tl * 0.55 + iz * 0.85; // facing the cars coming towards it
      list.push({ s, x: p.x, z: p.z, y: V.E(s, LAT), ry: Math.atan2(fx, fz) });
    }
    if (!list.length) return;
    const n = list.length, group = new T.Group();
    const led = Gx.tex(64, 40, (g, w, h) => {
      g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff';
      for (let y = 3; y < h; y += 5) for (let x = 3; x < w; x += 5) { g.beginPath(); g.arc(x, y, 2.1, 0, Math.PI * 2); g.fill(); }
    }, { repeat: false });
    const face = new T.InstancedMesh(new T.PlaneGeometry(1.8, 1.1), new T.MeshBasicMaterial({ map: led, color: 0xffffff, toneMapped: false }), n);
    const frame = new T.InstancedMesh(new T.BoxGeometry(1.95, 1.25, 0.12), new T.MeshStandardMaterial({ color: 0x1a1c20, roughness: 0.6, metalness: 0.4 }), n);
    const pole = new T.InstancedMesh(new T.CylinderGeometry(0.05, 0.05, 1.5, 6), new T.MeshStandardMaterial({ color: 0x6d7278, roughness: 0.5, metalness: 0.7 }), n * 2);
    list.forEach((P, i) => {
      e3.set(0, P.ry, 0); q4.setFromEuler(e3);
      const fx = Math.sin(P.ry), fz = Math.cos(P.ry);
      v3.set(P.x, P.y + 2.1, P.z); m4.compose(v3, q4, s3); frame.setMatrixAt(i, m4);
      v3.set(P.x + fx * 0.065, P.y + 2.1, P.z + fz * 0.065); m4.compose(v3, q4, s3); face.setMatrixAt(i, m4);
      face.setColorAt(i, col.setRGB(...COL.off));
      [-0.7, 0.7].forEach((o, k) => { v3.set(P.x + fz * o - fx * 0.1, P.y + 0.75, P.z - fx * o - fz * 0.1); m4.compose(v3, q4, s3); pole.setMatrixAt(i * 2 + k, m4); });
    });
    frame.castShadow = true;
    face.frustumCulled = frame.frustumCulled = pole.frustumCulled = false; // instances span the whole lap; the default cull uses one box at the origin
    group.add(face, frame, pole); scene.add(group);
    TF.panels = { group, face, list, state: [] };
  };

  // what each panel should show right now
  TF.panelColour = function (race, P, now) {
    const f = race.flag, blink = (hz) => Math.floor(now * hz * 2) % 2 === 0;
    if (race.formation || race.chequered || f === 'chequered' || race.over) return 'off';
    if (f === 'red') return 'red';
    if (f === 'sc') return 'yellow';
    if (f === 'vsc') return blink(1.2) ? 'yellow' : 'off';
    const L = race.track.L;
    // double yellows upstream of a fresh crash
    for (const c of race.cars) {
      if (c.state !== 'dnf' || c.dnfT == null || race.t - c.dnfT > 22) continue;
      const d = PW.mod(PW.mod(c.dist || 0, L) - P.s, L);
      if (d < 380 || d > L - 30) return blink(2) ? 'yellow' : 'off';
    }
    if (race.greenT != null && race.t - race.greenT < 8) return 'green';
    const me = race.player;
    if (me && TF.blueOn && me.state === 'run') {
      const d = PW.mod(P.s - PW.mod(me.dist || 0, L), L);
      if (d < 260) return blink(1.6) ? 'blue' : 'off';
    }
    return 'off';
  };

  TF.updatePanels = function (race) {
    const K = TF.panels; if (!K) return;
    // remember when racing resumed after a neutralisation
    if (race.tfFlag && race.tfFlag !== 'green' && race.flag === 'green' && !race.chequered) race.greenT = race.t;
    race.tfFlag = race.flag;
    const bf = $('blueFlag'); TF.blueOn = !!(bf && !bf.classList.contains('hidden'));
    const now = (race.t || 0);
    let dirty = false;
    K.list.forEach((P, i) => {
      const c = TF.panelColour(race, P, now);
      if (K.state[i] === c) return;
      K.state[i] = c; dirty = true;
      K.face.setColorAt(i, col.setRGB(...COL[c]));
    });
    if (dirty) K.face.instanceColor.needsUpdate = true;
  };

  // ================================================================ wingtip vortices
  TF.buildVort = function (scene) {
    if (TF.vort) { TF.vort.ps.points.parent && TF.vort.ps.points.parent.remove(TF.vort.ps.points); TF.vort = null; }
    const ps = new Gx.Particles(5000, false, Gx.soft());
    // thin wisps: fade out as they pass close to the camera instead of filling the lens
    ps.mat.vertexShader = ps.mat.vertexShader.replace('vA = alpha;', 'vA = alpha * smoothstep(1.2, 5.0, -mv.z);').replace('900.0', '14.0');
    scene.add(ps.points);
    TF.vort = { ps, prev: new Map() };
  };
  TF.humidity = function (race) {
    const wx = race.wx || {}, tod = V.tod || {};
    const evening = tod.night ? 0.3 : V.todName === 'dusk' || V.todName === 'twilight' ? 0.2 : 0;
    return PW.clamp((wx.rain || 0) * 1.3 + (wx.w || 0) * 0.5 + evening, 0, 1);
  };
  const tip = new T.Vector3(), tipL = [new T.Vector3(-2.42, 1.03, 0.52), new T.Vector3(-2.42, 1.03, -0.52)];
  TF.updateVort = function (race, dt) {
    const K = TF.vort; if (!K) return;
    const hum = TF.humidity(race), cam = V.camPos || (V.camera && V.camera.position);
    if (V.smoke && V.smoke.mat) K.ps.mat.uniforms.scale.value = V.smoke.mat.uniforms.scale.value; // same point scale as the rest of the particles
    if (dt > 0 && hum > 0.15 && cam && race.track) {
      const L = race.track.L, tr = race.track;
      for (const c of race.cars) {
        const m = V.cars.get(c.id);
        const v = c.speed || 0;
        if (!m || !m.root || !m.root.visible || c.state !== 'run' || v < 42) { K.prev.delete(c.id); continue; }
        const rp = m.root.position;
        if (Math.hypot(rp.x - cam.x, rp.z - cam.z) > 110) { K.prev.delete(c.id); continue; }
        const i = Math.floor(PW.mod(c.dist || 0, L) / tr.ds) % tr.K;
        const load = PW.clamp((v - 42) / 30, 0, 1) * (0.5 + 0.5 * PW.clamp(v * v * Math.abs(tr.kap[i]) / 30, 0, 1));
        const a = 0.55 * hum * load;
        m.root.updateMatrixWorld();
        const pv = K.prev.get(c.id) || [], now = [];
        tipL.forEach((tl, k) => {
          tip.copy(tl); m.root.localToWorld(tip);
          now.push([tip.x, tip.y, tip.z]);
          const p = pv[k]; if (!p || a < 0.01) return;
          const dx = tip.x - p[0], dy = tip.y - p[1], dz = tip.z - p[2], d = Math.hypot(dx, dy, dz);
          if (d > 8) return; // teleported (rewind, replay jump)
          const n = Math.min(24, Math.ceil(d / 0.12));
          for (let j = 0; j < n; j++) {
            const f = j / n;
            K.ps.emit(p[0] + dx * f, p[1] + dy * f, p[2] + dz * f, (Math.random() - 0.5) * 0.15, 0.03, (Math.random() - 0.5) * 0.15, 0.35 + Math.random() * 0.2, 0.07, 0.14, a, 0.88, 0.9, 0.94, 0.9, 0);
          }
        });
        K.prev.set(c.id, now);
      }
    } else K.prev.clear();
    K.ps.update(dt);
  };

  // ================================================================ hooks
  const baseBuild = V.build;
  V.build = function (race) {
    const out = baseBuild.apply(this, arguments);
    try { TF.buildPanels(V.scene, race); } catch (e) { TF.panels = null; }
    try { TF.buildVort(V.scene); } catch (e) { TF.vort = null; }
    return out;
  };
  const baseFrame = UI.frame;
  UI.frame = function (dt, ts) {
    baseFrame.call(this, dt, ts);
    if (this.view !== '3d' || !this.race) return;
    const d = this.paused || this.photo ? 0 : Math.min(dt, 0.1);
    try { TF.updatePanels(this.race); TF.updateVort(this.race, d); } catch (e) { /* never break the frame loop */ }
  };
})(window.PW);
