// PITWALL — cars that run onto the grass tear it up.
// Put two wheels on the grass (or a whole car, AI included) and the tyres throw clods of
// turf and soil up behind them with a puff of dust. When the car comes back onto the
// track it drags dirt with it: brown smears are left on the tarmac where it rejoined, and
// they wear away over the next minute or two of racing (faster in the rain). On desert
// circuits it's sand. Street circuits have walls instead of grass, so nothing there.
(function (PW) {
  const V = PW.View3D, UI = PW.UI, T = window.THREE, Gx = PW.Gfx;
  if (!V || !UI || !T || !Gx || !V.build) return;
  const GF = (PW.GrassFx = { GRASS: 10.2, BACK: 7.6, MAXD: 48, LIFE: 90, FADE: 30 });

  let clodTex = null, dirtTex = null;
  const clodMap = () => clodTex || (clodTex = (() => { // a ragged lump, solid in the middle
    const cv = document.createElement('canvas'); cv.width = cv.height = 32; const g = cv.getContext('2d');
    g.fillStyle = '#fff'; g.beginPath();
    for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2, r = 9 + Math.random() * 6; g.lineTo(16 + Math.cos(a) * r, 16 + Math.sin(a) * r); }
    g.closePath(); g.fill();
    return new T.CanvasTexture(cv);
  })());
  const dirtMap = () => dirtTex || (dirtTex = Gx.tex(128, 64, (g, w, h) => { // a smear of soil, streaked along the direction of travel
    g.clearRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) {
      const x = Math.random() * w, y = h / 2 + (Math.random() - 0.5) * h * 0.7, l = 4 + Math.random() * 26, a = 0.12 + Math.random() * 0.3;
      const fade = Math.min(1, Math.min(x, w - x) / 30, Math.min(y, h - y) / 14);
      g.fillStyle = `rgba(${90 + Math.random() * 30 | 0},${66 + Math.random() * 20 | 0},${42 + Math.random() * 14 | 0},${a * fade})`;
      g.fillRect(x, y, l, 1 + Math.random() * 3);
    }
  }, { repeat: false }));

  GF.build = function (scene, race) {
    GF.on = false;
    if (PW.StreetCity && PW.StreetCity.isStreet(race.def)) return;
    const TH = V.theme || {}, g0 = new T.Color((TH.grass && TH.grass[0]) || '#5f8f3c');
    GF.sand = g0.r > g0.g * 0.98;
    GF.turf = g0.clone().multiplyScalar(0.55); GF.soil = new T.Color(0.33, 0.23, 0.14); if (GF.sand) GF.soil = g0.clone().multiplyScalar(0.8);
    GF.clods = new Gx.Particles(Math.max(200, Math.round(700 * ((V.Q && V.Q.particles) || 1))), false, clodMap());
    scene.add(GF.clods.points);
    const geo = new T.PlaneGeometry(3.2, 1.6).rotateX(-Math.PI / 2);
    const mat = new T.MeshBasicMaterial({ map: dirtMap(), transparent: true, depthWrite: false, opacity: 0.85, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    if (GF.sand) mat.color.set(0xd8c49a);
    GF.dirt = new T.InstancedMesh(geo, mat, GF.MAXD); GF.dirt.count = 0; GF.dirt.frustumCulled = false; GF.dirt.renderOrder = 1;
    scene.add(GF.dirt);
    GF.patches = []; GF.next = 0; GF.on = true;
  };

  const m4 = new T.Matrix4(), q4 = new T.Quaternion(), v3 = new T.Vector3(), s3 = new T.Vector3(), up = new T.Vector3(0, 1, 0);
  const place = (i, p, k) => { // write patch i with scale factor k (0 hides it)
    const q = V.P(p.s, p.lat);
    q4.setFromAxisAngle(up, -q.h + p.rot);
    m4.compose(v3.set(q.x, V.E(p.s, p.lat) + 0.035, q.z), q4, s3.set(p.sc * Math.max(0.001, k), 1, p.sc * Math.max(0.001, k)));
    GF.dirt.setMatrixAt(i, m4);
  };
  GF.drop = function (race, s, lat) { // a trail of smears from where the car rejoined, forwards along its path
    for (let j = 0; j < 4; j++) {
      const i = GF.next; GF.next = (GF.next + 1) % GF.MAXD;
      const p = { s: s + j * 6.5, lat: lat * (1 - j * 0.12), t: race.t || 0, sc: 1.15 - j * 0.18 + Math.random() * 0.2, rot: (Math.random() - 0.5) * 0.25 };
      GF.patches[i] = p; place(i, p, 1);
    }
    GF.dirt.count = Math.max(GF.dirt.count, Math.min(GF.MAXD, GF.patches.length));
    GF.dirt.instanceMatrix.needsUpdate = true;
  };

  GF.update = function (race, dt) {
    if (!GF.on || !race || !V.cars) return;
    const L = race.track.L, cam = V.camera && V.camera.position, w = (race.wx && race.wx.w) || 0;
    const P = GF.clods; if (V.smoke) P.mat.uniforms.scale.value = V.smoke.mat.uniforms.scale.value;
    for (const c of race.cars) {
      const m = V.cars.get(c.id); if (!m || !m.root.visible) continue;
      const lat = Math.abs(m.lat || 0), v = c.speed || 0, onGrass = lat > GF.GRASS && v > 6 && c.state === 'run';
      if (onGrass) m.gfT = race.t;
      // back on the tarmac after a trip across the grass: leave dirt behind
      if (lat < GF.BACK && m.gfT != null && race.t - m.gfT < 4 && c.state === 'run') { m.gfT = null; GF.drop(race, PW.mod(c.dist, L), m.lat); }
      if (!onGrass || dt <= 0 || !cam) continue;
      const pos = m.root.position; if (pos.distanceToSquared(cam) > 200 * 200) continue;
      const cy = Math.cos(m.yaw), sy = Math.sin(m.yaw), ey = pos.y;
      const toW = (lx, lz) => [pos.x + lx * cy - lz * sy, pos.z + lx * sy + lz * cy];
      const n = Math.min(12, (v / 18) * dt * 90 * ((V.Q && V.Q.particles) || 1));
      for (let i = 0; i < n + (Math.random() < n % 1 ? 1 : 0); i++) {
        const side = Math.random() < 0.5 ? 0.8 : -0.8, [x, z] = toW(-1.75, side), turf = Math.random() < 0.45;
        const col = turf ? GF.turf : GF.soil, k = 0.8 + Math.random() * 0.4;
        P.emit(x, ey + 0.25, z, -cy * v * (0.12 + Math.random() * 0.12) + (Math.random() - 0.5) * 3, 2 + Math.random() * 4.5, -sy * v * (0.12 + Math.random() * 0.12) + (Math.random() - 0.5) * 3,
          0.7 + Math.random() * 0.6, 0.2 + Math.random() * 0.22, 0, 1, col.r * k, col.g * k, col.b * k, 0.985, 9.8);
      }
      if (V.smoke && Math.random() < dt * 30) { const [x, z] = toW(-2, 0); const d = GF.sand ? [0.8, 0.7, 0.5] : [0.55, 0.5, 0.36]; V.smoke.emit(x, ey + 0.4, z, -cy * v * 0.08, 0.8 + Math.random(), -sy * v * 0.08, 1.4, 1.1, 3.2, GF.sand ? 0.4 : 0.3, d[0], d[1], d[2], 0.94, 0); }
    }
    P.update(dt);
    // the smears wear away, faster when the track is wet
    if (GF.patches.length) {
      let ch = false;
      for (let i = 0; i < GF.patches.length; i++) {
        const p = GF.patches[i]; if (!p || p.gone) continue;
        const age = (race.t - p.t) * (1 + w * 4);
        if (age > GF.LIFE) { const k = 1 - (age - GF.LIFE) / GF.FADE; place(i, p, Math.max(0, k)); ch = true; if (k <= 0) p.gone = true; }
        else if (age < 0) { p.gone = true; place(i, p, 0); ch = true; } // a rewind went back before it was laid
      }
      if (ch) GF.dirt.instanceMatrix.needsUpdate = true;
    }
  };

  const baseBuild = V.build;
  V.build = function (race) {
    const out = baseBuild.apply(this, arguments);
    try { if (V.scene && race && race.track) GF.build(V.scene, race); } catch (e) { GF.on = false; console.warn('grassfx', e); }
    return out;
  };
  let lastT = null;
  const baseFrame = UI.frame;
  UI.frame = function (dt, ts) {
    baseFrame.call(this, dt, ts);
    const r = this.race; if (!r) { lastT = null; return; }
    try { const t = r.t || 0, d = lastT == null ? 0 : Math.max(0, Math.min(0.1, t - lastT)); lastT = t; GF.update(r, d); } catch (e) { /* never break the frame loop */ }
  };
})(window.PW);
