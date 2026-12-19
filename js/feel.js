// PITWALL — race feel: slipstream feedback, live tyre marks and camera shake.
//  * Slipstream: tucked in behind another car on a straight you gain speed (drive.js);
//    now you can see it: a SLIPSTREAM tag by the gaps and wind streaks round the screen.
//  * Tyre marks: your car leaves black streaks on the tarmac when it slides or spins
//    and brown ruts when it runs onto the grass. They stay for the rest of the race.
//  * Camera shake: in Driver mode the chase, cockpit and onboard cameras judder over
//    kerbs, rattle on the grass, jolt on contact and buzz at top speed. Phones vibrate
//    gently on the kerbs. Options → Video → Camera shake turns it off.
(function (PW) {
  const UI = PW.UI, V = PW.View3D, T = window.THREE, $ = (id) => document.getElementById(id);

  // ================================================================ slipstream
  let towOn = false, towT = 0;
  const setTow = (on) => {
    if (on === towOn) return; towOn = on;
    document.body.classList.toggle('towing', on);
  };

  // ================================================================ tyre marks
  const SEG = 1800, W = 0.3; // quads in the ring buffer, mark width (m)
  const TM = (PW.TyreMarks = { mesh: null, n: 0, last: [null, null], lo: Infinity, hi: -1 });
  const DARK = [0.03, 0.03, 0.035], MUD = [0.24, 0.17, 0.09];
  TM.build = function (scene) {
    const pos = new Float32Array(SEG * 4 * 3), col = new Float32Array(SEG * 4 * 3), idx = new Uint32Array(SEG * 6);
    for (let i = 0; i < SEG; i++) { const v = i * 4, j = i * 6; idx.set([v, v + 1, v + 2, v + 1, v + 3, v + 2], j); }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(pos, 3).setUsage(T.DynamicDrawUsage));
    g.setAttribute('color', new T.BufferAttribute(col, 3).setUsage(T.DynamicDrawUsage));
    g.setIndex(new T.BufferAttribute(idx, 1)); g.setDrawRange(0, 0);
    const m = new T.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.62, depthWrite: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    TM.mesh = new T.Mesh(g, m); TM.mesh.frustumCulled = false; TM.mesh.renderOrder = 2;
    scene.add(TM.mesh);
    TM.n = 0; TM.last = [null, null]; TM.lo = Infinity; TM.hi = -1;
  };
  const v3 = T ? new T.Vector3() : null;
  TM.seg = function (a, b, y, c) {
    const g = TM.mesh.geometry, P = g.attributes.position.array, C = g.attributes.color.array, i = TM.n % SEG;
    const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, nx = (-dz / l) * W * 0.5, nz = (dx / l) * W * 0.5;
    P.set([a.x + nx, y, a.z + nz, a.x - nx, y, a.z - nz, b.x + nx, y, b.z + nz, b.x - nx, y, b.z - nz], i * 12);
    for (let k = 0; k < 4; k++) C.set(c, i * 12 + k * 3);
    TM.n++; TM.lo = Math.min(TM.lo, i); TM.hi = Math.max(TM.hi, i);
    g.setDrawRange(0, Math.min(TM.n, SEG) * 6);
  };
  TM.flush = function () {
    if (TM.hi < 0) return;
    const g = TM.mesh.geometry;
    for (const a of [g.attributes.position, g.attributes.color]) { a.updateRange.offset = TM.lo * 12; a.updateRange.count = (TM.hi - TM.lo + 1) * 12; a.needsUpdate = true; }
    TM.lo = Infinity; TM.hi = -1;
  };
  TM.update = function (race) {
    if (!TM.mesh || !race || !race.player) return;
    const c = race.player, m = V.cars && V.cars.get(c.id);
    if (!m || !c.manual || c.state !== 'run') { TM.last = [null, null]; return; }
    const H = PW.Drive.hud, v = c.speed || 0, slide = Math.abs(c.psi || 0);
    const off = !!H.off, marking = v > 4 && (H.spun || slide > 0.11 || (off && v > 8));
    [0.8, -0.8].forEach((z, w) => {
      if (!marking) { TM.last[w] = null; return; }
      const p = m.root.localToWorld(v3.set(-1.62, 0, z)), cur = { x: p.x, z: p.z };
      const L = TM.last[w];
      if (!L) { TM.last[w] = cur; return; }
      const d = Math.hypot(cur.x - L.x, cur.z - L.z);
      if (d > Math.max(6, v * 0.3)) { TM.last[w] = cur; return; } // a rewind or recovery: don't draw a line across the gap
      if (d < 0.35) return;
      TM.seg(L, cur, m.root.position.y + 0.064, off ? MUD : DARK);
      TM.last[w] = cur;
    });
    TM.flush();
  };

  // ================================================================ camera shake
  let shT = 0, lastVib = 0;
  const canVib = typeof navigator !== 'undefined' && !!navigator.vibrate && ('ontouchstart' in window);
  if (V) V.shake = function (camera, cam, focus, dt) {
    if (PW.Settings && PW.Settings.get('shake') === false) return;
    if (!focus || !focus.manual || focus.state !== 'run' || !(dt > 0)) return;
    const k = cam === 'cockpit' || cam === 'onboard' ? 1 : cam === 'helmet' ? 0.8 : cam === 'chase' ? 0.6 : 0;
    if (!k) return;
    const H = PW.Drive.hud, v = focus.speed || 0, a = Math.abs(focus.dlat || 0);
    const kerb = a > 7.1 && a < 8.9 && v > 8, grass = a >= 8.9 && v > 5;
    const amp = (kerb ? 0.0045 * Math.min(1, v / 40) : 0) + (grass ? 0.006 * Math.min(1, v / 30) : 0)
      + (H.impact || 0) * 0.02 + PW.clamp((v - 75) / 20, 0, 1) * 0.0007 + (H.spun ? 0.003 : 0)
      + (H.flat || 0) * 0.0022 * Math.min(1, v / 45) + (H.lock ? 0.0025 : 0); // a flat-spotted tyre judders every turn
    if (amp < 1e-5) return;
    shT += Math.min(dt, 0.05);
    const f = kerb ? 38 : grass ? 24 : 30, A = amp * k;
    camera.rotateX((Math.sin(shT * f) + 0.6 * Math.sin(shT * f * 1.7 + 1.3)) * A);
    camera.rotateY((Math.sin(shT * f * 0.9 + 2.1) + 0.5 * Math.sin(shT * f * 2.3)) * A * 0.6);
    const now = performance.now();
    if (canVib && kerb && now - lastVib > 140) { lastVib = now; try { navigator.vibrate(10); } catch (e) { /* not allowed */ } }
  };

  // ================================================================ hooks
  if (V && V.build) {
    const baseBuild = V.build;
    V.build = function (race) {
      const out = baseBuild.apply(this, arguments);
      try { TM.build(V.scene); } catch (e) { TM.mesh = null; }
      return out;
    };
  }
  const baseFrame = UI.frame;
  UI.frame = function (dt, ts) {
    baseFrame.call(this, dt, ts);
    const r = this.race, live = r && this.cfg && this.cfg.drive && !this.paused && !this.startSeq && !PW.Replay.active && !this.photo && !r.over;
    // slipstream: hold the effect a moment so it doesn't flicker at the edge of the tow
    if (live && PW.Drive.hud.tow) towT = 0.35; else towT -= dt;
    setTow(!!live && towT > 0);
    if (live && this.view === '3d') TM.update(r);
  };
  const baseInit = UI.init;
  UI.init = function () {
    baseInit.call(this);
    const tw = $('trackwrap');
    if (tw) {
      tw.insertAdjacentHTML('beforeend', '<div class="tow-fx" aria-hidden="true"></div>');
      try { // wind streaks drawn once: thin rays from the edges, fading out towards the middle
        const cv = document.createElement('canvas'), w = (cv.width = 640), h = (cv.height = 360), g = cv.getContext('2d');
        const cx = w / 2, cy = h * 0.46, rx = w * 0.56, ry = h * 0.6;
        for (let i = 0; i < 70; i++) {
          const a = (i / 70) * Math.PI * 2 + Math.sin(i * 7.3) * 0.03, f0 = 0.5 + 0.18 * Math.abs(Math.sin(i * 3.1));
          const x0 = cx + Math.cos(a) * rx * f0, y0 = cy + Math.sin(a) * ry * f0, x1 = cx + Math.cos(a) * rx, y1 = cy + Math.sin(a) * ry;
          const lw = 1.2 + (i % 3) * 0.9;
          const gd = g.createLinearGradient(x0, y0, x1, y1); gd.addColorStop(0, 'rgba(0,18,36,0)'); gd.addColorStop(1, 'rgba(0,18,36,0.45)'); // a dark edge so they read against a bright sky
          g.strokeStyle = gd; g.lineWidth = lw + 2; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
          const gr = g.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, 'rgba(230,245,255,0)'); gr.addColorStop(1, 'rgba(230,245,255,1)');
          g.strokeStyle = gr; g.lineWidth = lw; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
        }
        tw.querySelector('.tow-fx').style.backgroundImage = `url(${cv.toDataURL()})`;
      } catch (e) { /* no canvas: the SLIPSTREAM tag still shows */ }
    }
    const g = document.querySelector('.rt-gaps'); if (g) g.insertAdjacentHTML('afterend', '<div class="tow-tag">SLIPSTREAM</div>');
  };
})(window.PW);
