// PITWALL — trackside detail that reacts to the race.
//  * LED flag panels: modern marshal light boards stand on posts along the barrier,
//    angled at oncoming cars. They light up with the race: yellow for a safety car,
//    flashing yellow for a VSC, flashing double yellows upstream of a crash, red for a
//    red flag, green for a few seconds when racing resumes, and flashing blue just
//    ahead of you when a leader is about to lap you.
//  * Flag marshals: at the orange marshal posts nearest the camera, a marshal in orange
//    overalls stands by the barrier and waves the same flag the panels show (and stands
//    with it furled when the track is green).
//  * Live TV feed: the big screens round the circuit show the race live. A small camera
//    (from the TV helicopter when it's up) follows the leader and is drawn into a texture
//    every third frame, with a LIVE bug and the leader's name over it. High and Ultra only.
//  * Wind: tree canopies sway on their own phase, harder when it rains.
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

  // ================================================================ flag marshals
  const FLAGCOL = { yellow: 0xffd21a, red: 0xe8170f, green: 0x18c048, blue: 0x2a6bff };
  const RIGS = 4;
  TF.buildMarshals = function (scene, race) {
    if (TF.marshals) { TF.marshals.rigs.forEach((r) => r.g.parent && r.g.parent.remove(r.g)); TF.marshals = null; }
    const tr = race && race.track; if (!tr || !V.P || !V.E) return;
    const posts = [];
    for (let s = 200, n = 0; s < tr.L && n < 64; s += 380, n++) posts.push({ s, side: n % 2 ? 1 : -1 }); // the same posts view3d builds
    if (!posts.length) return;
    const M = (c, r = 0.7) => new T.MeshStandardMaterial({ color: c, roughness: r });
    const suit = M(0xff4400, 0.6), stepM = M(0x8a9099, 0.9), dark = M(0x1b1e24), helm = M(0xf2f2f2, 0.35), poleM = M(0x202020, 0.4);
    const G = {
      leg: new T.CylinderGeometry(0.08, 0.08, 0.85, 6), step: new T.BoxGeometry(0.9, 0.55, 0.7), body: new T.BoxGeometry(0.48, 0.66, 0.28), head: new T.SphereGeometry(0.15, 12, 10),
      arm: new T.CylinderGeometry(0.05, 0.05, 0.62, 6).translate(0, 0.31, 0), pole: new T.CylinderGeometry(0.025, 0.025, 1.9, 6).translate(0, 0.95, 0),
    };
    const rigs = [];
    for (let k = 0; k < RIGS; k++) {
      const g = new T.Group(), gi = new T.Group(); g.add(gi);
      const add = (geo, mat, x, y, z, parent = gi) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m; };
      add(G.step, stepM, 0, 0.275, 0); gi.position.y = 0; // stands on a step to see over the barrier
      const up = new T.Group(); up.position.y = 0.55; gi.add(up);
      add(G.leg, dark, -0.13, 0.42, 0, up); add(G.leg, dark, 0.13, 0.42, 0, up);
      add(G.body, suit, 0, 1.15, 0, up); add(G.head, helm, 0, 1.65, 0, up);
      add(G.arm, suit, -0.3, 0.88, 0, up).rotation.z = Math.PI - 0.2; // the other arm, hanging
      const arm = new T.Group(); arm.position.set(0.28, 1.4, 0); up.add(arm);
      add(G.arm, suit, 0, 0, 0, arm); add(G.pole, poleM, 0, 0.55, 0, arm);
      const cloth = new T.PlaneGeometry(1.1, 0.75, 8, 4).translate(0.55, 0, 0);
      const base = Float32Array.from(cloth.attributes.position.array);
      const cm = new T.MeshStandardMaterial({ color: 0xffd21a, roughness: 0.8, side: T.DoubleSide });
      const fl = add(cloth, cm, 0, 2.1, 0, arm); fl.rotation.y = Math.PI / 2;
      g.visible = false; scene.add(g);
      rigs.push({ g, gi, arm, cloth, base, cm, fl, post: -1, t: k * 1.7 });
    }
    TF.marshals = { posts, rigs };
  };

  TF.updateMarshals = function (race, dt) {
    const K = TF.marshals; if (!K) return;
    const cam = V.camPos || (V.camera && V.camera.position); if (!cam) return;
    const L = race.track.L;
    // the posts closest to the camera get a marshal
    const near = K.posts.map((P, i) => { const q = V.P(P.s, P.side * 18.3); P.q = q; return { i, d: Math.hypot(q.x - cam.x, q.z - cam.z) }; })
      .filter((o) => o.d < 260).sort((a, b) => a.d - b.d).slice(0, RIGS).map((o) => o.i);
    K.rigs.forEach((R) => { if (!near.includes(R.post)) R.post = -1; });
    near.forEach((i) => {
      if (K.rigs.some((R) => R.post === i)) return;
      const R = K.rigs.find((x) => x.post < 0); if (!R) return;
      const P = K.posts[i], q = P.q;
      R.post = i; R.g.position.set(q.x, V.E(PW.mod(P.s, L), P.side * 18.3), q.z); R.g.rotation.y = -q.h;
      R.gi.scale.z = P.side; // mirrored so both sides wave over the barrier
    });
    const now = race.t || 0;
    K.rigs.forEach((R) => {
      R.g.visible = R.post >= 0; if (R.post < 0) return;
      const P = K.posts[R.post];
      let c = TF.panelColour(race, P, now);
      if (c === 'off' && race.flag === 'vsc') c = 'yellow'; // flags keep waving between the panel's flashes
      const waving = c !== 'off';
      R.fl.visible = waving;
      if (waving) R.cm.color.setHex(FLAGCOL[c]);
      if (dt > 0) R.t += dt;
      const t = R.t;
      if (!waving) { R.arm.rotation.set(0, 0, 0.15); return; }
      const big = c === 'yellow' || c === 'red';
      R.arm.rotation.x = -0.3 + Math.sin(t * (big ? 4.6 : 3.4)) * (big ? 0.8 : 0.5);
      R.arm.rotation.z = -0.2 + Math.cos(t * (big ? 4.6 : 3.4)) * 0.3;
      const A = R.cloth.attributes.position.array, B = R.base;
      for (let i = 0; i < A.length / 3; i++) {
        const x = B[i * 3], y = B[i * 3 + 1], u = x / 1.1;
        A[i * 3 + 2] = Math.sin(x * 4.6 - t * 12 + y * 1.5) * 0.14 * u + Math.sin(t * 4.6 + 1) * 0.18 * u * u;
        A[i * 3 + 1] = y - u * u * 0.1;
      }
      R.cloth.attributes.position.needsUpdate = true; R.cloth.computeVertexNormals();
    });
  };

  // ================================================================ live TV feed on the big screens
  TF.buildLive = function () {
    if (TF.live) { TF.live.rt.dispose(); TF.live = null; }
    const scr = V.bigScreens; if (!scr || !scr.length || !V.bigScreenMat) return;
    const rt = new T.WebGLRenderTarget(400, 220); rt.texture.encoding = T.sRGBEncoding;
    const cam = new T.PerspectiveCamera(16, 15.6 / 8.6, 1, 1600);
    const mat = new T.MeshBasicMaterial({ map: rt.texture, toneMapped: false });
    // broadcast graphics drawn on top: a LIVE bug and the leader's name
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 282;
    const ovT = new T.CanvasTexture(cv); ovT.encoding = T.sRGBEncoding;
    const ovM = new T.MeshBasicMaterial({ map: ovT, transparent: true, toneMapped: false, depthWrite: false });
    const ovs = scr.map((sc) => { const o = new T.Mesh(sc.geometry, ovM); o.position.copy(sc.position); o.position.z += 0.03; o.visible = false; sc.parent.add(o); return o; });
    TF.live = { rt, cam, mat, ovM, ovT, cv, ovs, old: V.bigScreenMat, n: 0, on: false, text: '' };
  };
  const prevRT = { v: null };
  TF.updateLive = function (race) {
    const L = TF.live; if (!L) return;
    const scr = V.bigScreens || [], r = V.renderer, eye = V.camera && V.camera.position;
    const want = r && eye && (V.quality === 'high' || V.quality === 'ultra') && !(V.Q && V.Q.cheap) && !V.photo &&
      scr.some((sc) => { sc.getWorldPosition(v3); return v3.distanceTo(eye) < 650; });
    if (!want) {
      if (L.on) { scr.forEach((sc) => (sc.material = L.old)); L.ovs.forEach((o) => (o.visible = false)); L.on = false; }
      return;
    }
    if (!L.on) { scr.forEach((sc) => (sc.material = L.mat)); L.ovs.forEach((o) => (o.visible = true)); L.on = true; }
    if (L.n++ % 3) return;
    const order = race.order ? race.order() : race.cars, lead = order.find((c) => c.state === 'run') || order[0];
    const m = lead && V.cars.get(lead.id); if (!m) return;
    // the camera: from the helicopter when it's flying, otherwise high on the outside behind the car
    const H = PW.SkyFx && PW.SkyFx.heli, tgt = m.root.position;
    if (H && H.g && H.g.visible && H.pos) L.cam.position.copy(H.pos).y -= 2;
    else { const q = V.P(PW.mod((lead.dist || 0) - 55, race.track.L), 26); L.cam.position.set(q.x, 16, q.z); }
    L.cam.lookAt(tgt.x, tgt.y + 0.6, tgt.z);
    L.cam.fov = PW.clamp(2 * Math.atan(9 / L.cam.position.distanceTo(tgt)) * 180 / Math.PI, 6, 40); L.cam.updateProjectionMatrix();
    // hide the screens (no picture-in-picture loop) and the helicopter we're filming from
    scr.forEach((sc) => (sc.visible = false)); L.ovs.forEach((o) => (o.visible = false));
    const heliVis = H && H.g ? H.g.visible : false; if (H && H.g) H.g.visible = false;
    const tm = r.toneMapping, ex = r.toneMappingExposure, au = r.shadowMap.autoUpdate;
    prevRT.v = r.getRenderTarget();
    r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = (V.tod && V.tod.exposure) || 1; r.shadowMap.autoUpdate = false;
    try { r.setRenderTarget(L.rt); r.render(V.scene, L.cam); } finally {
      r.setRenderTarget(prevRT.v);
      r.toneMapping = tm; r.toneMappingExposure = ex; r.shadowMap.autoUpdate = au;
      scr.forEach((sc) => (sc.visible = true)); L.ovs.forEach((o) => (o.visible = true)); if (H && H.g) H.g.visible = heliVis;
    }
    // the on-screen graphics
    const lap = Math.min(race.laps, Math.max(1, (race.leaderLap || 0) + 1));
    const text = `${lead.code}|${lead.color}|${lap}/${race.laps}|${race.flag}`;
    if (text !== L.text) {
      L.text = text;
      const g = L.cv.getContext('2d'), w = L.cv.width, h = L.cv.height;
      g.clearRect(0, 0, w, h);
      g.fillStyle = '#e10600'; g.fillRect(18, 16, 74, 30); g.fillStyle = '#fff'; g.font = '900 italic 22px Arial'; g.fillText('LIVE', 28, 39);
      g.fillStyle = 'rgba(10,12,18,0.82)'; g.fillRect(18, h - 58, 300, 40);
      g.fillStyle = lead.color || '#fff'; g.fillRect(18, h - 58, 8, 40);
      g.fillStyle = '#ffd23f'; g.font = '900 22px Arial'; g.fillText('P1', 36, h - 30);
      g.fillStyle = '#fff'; g.fillText(lead.code, 78, h - 30);
      g.fillStyle = '#b8c0cc'; g.font = '700 18px Arial'; g.fillText(race.flag === 'sc' ? 'SAFETY CAR' : race.flag === 'vsc' ? 'VSC' : `LAP ${lap}/${race.laps}`, 160, h - 31);
      L.ovT.needsUpdate = true;
    }
  };

  // ================================================================ wind in the trees (shader in view3d.js)
  TF.updateWind = function (race, dt) {
    const W = V.WIND; if (!W) return;
    const wx = race.wx || {}, want = 0.45 + (wx.rain || 0) * 1.1 + (wx.storm ? 0.5 : 0);
    W.uWind.value += (want - W.uWind.value) * Math.min(1, dt * 0.3);
    W.uWindT.value += dt * (0.8 + W.uWind.value * 0.5);
  };

  // ================================================================ hooks
  const baseBuild = V.build;
  V.build = function (race) {
    V.bigScreens = null; // set again by the build if this circuit has big screens
    const out = baseBuild.apply(this, arguments);
    try { TF.buildLive(); } catch (e) { TF.live = null; }
    try { TF.buildPanels(V.scene, race); } catch (e) { TF.panels = null; }
    try { TF.buildVort(V.scene); } catch (e) { TF.vort = null; }
    try { TF.buildMarshals(V.scene, race); } catch (e) { TF.marshals = null; }
    return out;
  };
  const baseFrame = UI.frame;
  UI.frame = function (dt, ts) {
    baseFrame.call(this, dt, ts);
    if (this.view !== '3d' || !this.race) return;
    const d = this.paused || this.photo ? 0 : Math.min(dt, 0.1);
    try { TF.updatePanels(this.race); TF.updateVort(this.race, d); TF.updateMarshals(this.race, d); TF.updateLive(this.race); TF.updateWind(this.race, d); } catch (e) { /* never break the frame loop */ }
  };
})(window.PW);
