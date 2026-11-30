// PITWALL — cinematic 3D broadcast view (Three.js r128).
// Builds the circuit from the same spline the sim uses, renders the 20 cars,
// and runs a TV director with trackside, chase, onboard and helicopter cameras.
(function (PW) {
  const T = window.THREE;
  const V = (PW.View3D = { ok: !!T, mode: 'director', focusId: null, event() {}, resize() {} });
  if (!T) return;

  const TOD = {
    day:    { sky: [0x5aa0e6, 0xcfe3f2], fog: 0xc4d6e4, sun: 0xfff4e0, sunI: 2.4, hemi: 0.75, sunDir: [0.45, 0.8, 0.3], exp: 1.0, poles: false },
    golden: { sky: [0x3b4f86, 0xffb56b], fog: 0xe0a476, sun: 0xffb36b, sunI: 2.6, hemi: 0.55, sunDir: [-0.8, 0.28, 0.35], exp: 1.05, poles: false },
    night:  { sky: [0x03060f, 0x101a33], fog: 0x0a1020, sun: 0xdfe8ff, sunI: 1.5, hemi: 0.55, sunDir: [0.2, 0.9, 0.25], exp: 1.15, poles: true },
  };

  // ---------- canvas textures ----------
  function canvasTex(w, h, draw, repeat) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new T.CanvasTexture(c);
    t.encoding = T.sRGBEncoding;
    if (repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; }
    t.anisotropy = 8;
    return t;
  }
  const rnd = PW.rng(1234);
  const asphaltTex = () => canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#3a3d42'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) { const v = 40 + rnd() * 50 | 0; g.fillStyle = `rgb(${v},${v},${v + 4})`; g.fillRect(rnd() * w, rnd() * h, 1.5, 1.5); }
    g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(0, h * 0.3, w, h * 0.12); g.fillRect(0, h * 0.58, w, h * 0.12); // rubbered-in racing line
  }, true);
  const grassTex = () => canvasTex(512, 512, (g, w, h) => {
    for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#3f7a2e' : '#4a8a35'; g.fillRect(0, (i * h) / 8, w, h / 8); }
    for (let i = 0; i < 12000; i++) { g.fillStyle = `rgba(${20 + rnd() * 40},${60 + rnd() * 70},${20 + rnd() * 30},0.5)`; g.fillRect(rnd() * w, rnd() * h, 2, 2); }
  }, true);
  const kerbTex = () => canvasTex(64, 16, (g) => { g.fillStyle = '#d8141a'; g.fillRect(0, 0, 32, 16); g.fillStyle = '#f4f4f4'; g.fillRect(32, 0, 32, 16); }, true);
  const crowdTex = () => canvasTex(512, 128, (g, w, h) => {
    g.fillStyle = '#1b1f27'; g.fillRect(0, 0, w, h);
    const cols = ['#e10600', '#ffd23f', '#ffffff', '#19d3c5', '#ff7a1a', '#3b6bff', '#b06bff', '#2ecc71'];
    for (let y = 2; y < h; y += 5) for (let x = 1; x < w; x += 4) { if (rnd() < 0.85) { g.fillStyle = cols[(rnd() * cols.length) | 0]; g.fillRect(x, y, 3, 3); } }
  }, true);
  const adTex = () => canvasTex(1024, 64, (g, w, h) => {
    const ads = [['PITWALL', '#e10600', '#fff'], ['VELOCE OIL', '#0b1b3a', '#ffd23f'], ['NOVA TELECOM', '#ffffff', '#3b6bff'], ['APEX TYRES', '#ffd23f', '#111'], ['KESTREL AIR', '#123b2a', '#fff'], ['ORBIT WATCHES', '#111', '#f2f2f2']];
    const sw = w / ads.length;
    ads.forEach(([t, bg, fg], i) => { g.fillStyle = bg; g.fillRect(i * sw, 0, sw, h); g.fillStyle = fg; g.font = '900 34px Titillium Web, Arial'; g.textAlign = 'center'; g.fillText(t, i * sw + sw / 2, 45); });
  }, true);
  const checkerTex = () => canvasTex(64, 16, (g) => { for (let x = 0; x < 16; x++) for (let y = 0; y < 4; y++) { g.fillStyle = (x + y) % 2 ? '#111' : '#f4f4f4'; g.fillRect(x * 4, y * 4, 4, 4); } });

  // ---------- shared car geometry ----------
  let CG = null;
  function carGeoms() {
    if (CG) return CG;
    const nose = new T.CylinderGeometry(0.1, 0.3, 1.5, 4, 1); nose.rotateY(Math.PI / 4); nose.rotateZ(Math.PI / 2); nose.scale(1, 0.75, 1);
    const wheel = new T.CylinderGeometry(0.36, 0.36, 0.38, 22); wheel.rotateX(Math.PI / 2);
    const wheelR = new T.CylinderGeometry(0.37, 0.37, 0.44, 22); wheelR.rotateX(Math.PI / 2);
    const rim = new T.CylinderGeometry(0.22, 0.22, 0.41, 12); rim.rotateX(Math.PI / 2);
    const rimR = new T.CylinderGeometry(0.22, 0.22, 0.47, 12); rimR.rotateX(Math.PI / 2);
    const halo = new T.TorusGeometry(0.34, 0.035, 6, 18, Math.PI); halo.rotateX(Math.PI / 2); halo.rotateZ(-Math.PI / 2);
    const spray = new T.ConeGeometry(1.4, 7, 10, 1, true); spray.rotateZ(-Math.PI / 2); spray.translate(-3.5, 0, 0);
    CG = {
      floor: new T.BoxGeometry(4.6, 0.06, 1.45), tub: new T.BoxGeometry(2.3, 0.42, 0.64), nose,
      pod: new T.BoxGeometry(1.7, 0.42, 1.4), cover: new T.BoxGeometry(1.9, 0.46, 0.5), airbox: new T.BoxGeometry(0.42, 0.34, 0.3),
      helmet: new T.SphereGeometry(0.17, 12, 10), halo,
      fwing: new T.BoxGeometry(0.55, 0.04, 1.95), fplate: new T.BoxGeometry(0.55, 0.24, 0.03), fflap: new T.BoxGeometry(0.26, 0.03, 1.85),
      rwing: new T.BoxGeometry(0.45, 0.05, 1.05), rflap: new T.BoxGeometry(0.3, 0.04, 1.02), rplate: new T.BoxGeometry(0.62, 0.52, 0.03), pylon: new T.BoxGeometry(0.12, 0.5, 0.06),
      light: new T.BoxGeometry(0.05, 0.09, 0.14), arm: new T.BoxGeometry(0.05, 0.03, 0.75),
      wheel, wheelR, rim, rimR, ring: new T.TorusGeometry(0.29, 0.026, 6, 28), spray,
    };
    return CG;
  }

  function makeCar(color, helmetColor) {
    const G = carGeoms(), g = new T.Group(), body = new T.Group();
    g.add(body);
    const paint = new T.MeshStandardMaterial({ color, metalness: 0.5, roughness: 0.3 });
    const carbon = new T.MeshStandardMaterial({ color: 0x17191e, metalness: 0.35, roughness: 0.5 });
    const rubber = new T.MeshStandardMaterial({ color: 0x141414, roughness: 0.85 });
    const rimM = new T.MeshStandardMaterial({ color: 0x2c2f35, metalness: 0.8, roughness: 0.35 });
    const ringM = new T.MeshBasicMaterial({ color: 0xffd23f });
    const lightM = new T.MeshBasicMaterial({ color: 0x330000 });
    const helm = new T.MeshStandardMaterial({ color: helmetColor, metalness: 0.2, roughness: 0.25 });
    const add = (geo, mat, x, y, z, parent = body, rz = 0) => {
      const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.z = rz; m.castShadow = true; parent.add(m); return m;
    };
    add(G.floor, carbon, -0.15, 0.1, 0);
    add(G.tub, paint, 0.55, 0.4, 0);
    add(G.nose, paint, 2.3, 0.32, 0);
    add(G.pod, paint, -0.35, 0.36, 0);
    add(G.cover, paint, -1.35, 0.58, 0, body, -0.12);
    add(G.airbox, carbon, -0.3, 0.92, 0);
    add(G.helmet, helm, 0.25, 0.8, 0);
    add(G.halo, carbon, 0.38, 0.88, 0);
    add(G.fwing, carbon, 2.85, 0.1, 0);
    add(G.fflap, paint, 2.75, 0.19, 0, body, 0.25);
    add(G.fplate, paint, 2.85, 0.18, 0.97); add(G.fplate, paint, 2.85, 0.18, -0.97);
    add(G.rwing, paint, -2.4, 0.95, 0);
    const flap = add(G.rflap, carbon, -2.28, 1.07, 0);
    add(G.rplate, carbon, -2.38, 0.85, 0.53); add(G.rplate, carbon, -2.38, 0.85, -0.53);
    add(G.pylon, carbon, -2.2, 0.62, 0);
    add(G.light, lightM, -2.5, 0.52, 0);
    const wheels = [];
    [[1.78, 0.82, false], [1.78, -0.82, false], [-1.55, 0.8, true], [-1.55, -0.8, true]].forEach(([x, z, rear]) => {
      const w = new T.Group(); w.position.set(x, 0.36, z); g.add(w);
      const t = new T.Mesh(rear ? G.wheelR : G.wheel, rubber); t.castShadow = true; w.add(t);
      w.add(new T.Mesh(rear ? G.rimR : G.rim, rimM));
      const ring = new T.Mesh(G.ring, ringM); ring.position.z = Math.sign(z) * (rear ? 0.225 : 0.195); w.add(ring);
      wheels.push(w);
      const arm = add(G.arm, carbon, x * 0.85, 0.36, z * 0.55, g); arm.castShadow = false;
    });
    const sprayM = new T.MeshBasicMaterial({ color: 0xdfe6ee, transparent: true, opacity: 0, depthWrite: false });
    const spray = new T.Mesh(G.spray, sprayM); spray.position.y = 0.45; g.add(spray);
    return { g, body, wheels, ringM, lightM, flap, spray, sprayM };
  }

  function makeSC() {
    const g = new T.Group();
    const paint = new T.MeshStandardMaterial({ color: 0xb8bec8, metalness: 0.8, roughness: 0.25 });
    const glass = new T.MeshStandardMaterial({ color: 0x0c1118, metalness: 0.6, roughness: 0.1 });
    const b = new T.Mesh(new T.BoxGeometry(4.5, 0.6, 1.9), paint); b.position.y = 0.55; b.castShadow = true; g.add(b);
    const c = new T.Mesh(new T.BoxGeometry(2.2, 0.5, 1.6), glass); c.position.set(-0.3, 1.05, 0); g.add(c);
    const la = new T.MeshBasicMaterial({ color: 0xff8800 }), lb = new T.MeshBasicMaterial({ color: 0x00a2ff });
    const l1 = new T.Mesh(new T.BoxGeometry(0.25, 0.14, 0.6), la); l1.position.set(-0.3, 1.38, 0.35); g.add(l1);
    const l2 = new T.Mesh(new T.BoxGeometry(0.25, 0.14, 0.6), lb); l2.position.set(-0.3, 1.38, -0.35); g.add(l2);
    g.userData = { la, lb };
    return g;
  }

  // ============ build ============
  V.init = function (canvas) {
    if (V.renderer) return;
    const r = (V.renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }));
    r.setPixelRatio(Math.min(1.5, window.devicePixelRatio || 1));
    r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap;
    r.outputEncoding = T.sRGBEncoding; r.toneMapping = T.ACESFilmicToneMapping;
    V.camera = new T.PerspectiveCamera(55, 1, 0.1, 9000);
    V.canvas = canvas;
  };

  function disposeScene(s) {
    if (!s) return;
    s.traverse((o) => {
      if (o.geometry && !Object.values(CG || {}).includes(o.geometry)) o.geometry.dispose();
      if (o.material) [].concat(o.material).forEach((m) => { if (m.map) m.map.dispose(); m.dispose(); });
    });
  }

  V.build = function (race, tod = 'day') {
    disposeScene(V.scene);
    const L = TOD[tod] || TOD.day;
    V.race = race; V.tod = L; V.todName = tod;
    const tr = race.track, scene = (V.scene = new T.Scene());
    const b = tr.bbox, cx = (b.minx + b.maxx) / 2, cy = (b.miny + b.maxy) / 2;
    V.cx = cx; V.cy = cy;
    const P = (V.P = (s, lat) => { const p = tr.posAt(s); return { x: p.x - cx + p.nx * lat, z: p.y - cy + p.ny * lat, h: p.h, nx: p.nx, nz: p.ny }; });
    V.renderer.toneMappingExposure = L.exp;

    // sky dome + fog
    const skyG = new T.SphereGeometry(5000, 24, 12);
    const cols = [], top = new T.Color(L.sky[0]), hor = new T.Color(L.sky[1]);
    const pa = skyG.attributes.position;
    for (let i = 0; i < pa.count; i++) { const t = PW.clamp(pa.getY(i) / 5000, 0, 1) ** 0.6; const c = hor.clone().lerp(top, t); cols.push(c.r, c.g, c.b); }
    skyG.setAttribute('color', new T.Float32BufferAttribute(cols, 3));
    V.skyMat = new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide, fog: false });
    scene.add(new T.Mesh(skyG, V.skyMat));
    scene.fog = new T.Fog(L.fog, 400, 3200);
    V.baseFog = new T.Color(L.fog);

    // lights
    V.hemi = new T.HemisphereLight(L.sky[1], 0x3a5a2a, L.hemi); scene.add(V.hemi);
    const sun = (V.sun = new T.DirectionalLight(L.sun, L.sunI));
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera; sc.left = sc.bottom = -70; sc.right = sc.top = 70; sc.near = 1; sc.far = 600;
    sun.shadow.bias = -0.0004;
    V.sunDir = new T.Vector3(...L.sunDir).normalize();
    scene.add(sun); scene.add(sun.target);

    // ground
    const gw = b.maxx - b.minx + 2600, gh = b.maxy - b.miny + 2600;
    const gt = grassTex(); gt.repeat.set(gw / 60, gh / 60);
    const ground = new T.Mesh(new T.PlaneGeometry(gw, gh), new T.MeshStandardMaterial({ map: gt, roughness: 1, color: tod === 'night' ? 0x6f8a6a : 0xffffff }));
    ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);

    // ribbons
    const ribbon = (s0, s1, step, la, lb, y, mat, uLen = 20, vRep = 1) => {
      const pos = [], uv = [], nor = [], idx = [];
      let n = 0;
      for (let s = s0; ; s += step) {
        const ss = Math.min(s, s1);
        const A = P(ss, typeof la === 'function' ? la(ss) : la), B = P(ss, typeof lb === 'function' ? lb(ss) : lb);
        pos.push(A.x, y, A.z, B.x, y, B.z); uv.push(ss / uLen, 0, ss / uLen, vRep); nor.push(0, 1, 0, 0, 1, 0);
        if (n > 0) { const i = 2 * n; idx.push(i - 2, i - 1, i, i - 1, i + 1, i); }
        n++;
        if (ss >= s1) break;
      }
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      geo.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
      geo.setIndex(idx);
      const m = new T.Mesh(geo, mat); m.receiveShadow = true; scene.add(m);
      return m;
    };
    const wall = (s0, s1, step, lat, h, mat, uLen) => {
      const pos = [], uv = [], idx = [];
      let n = 0;
      for (let s = s0; ; s += step) {
        const ss = Math.min(s, s1), A = P(ss, typeof lat === 'function' ? lat(ss) : lat);
        pos.push(A.x, 0, A.z, A.x, h, A.z); uv.push(ss / uLen, 0, ss / uLen, 1);
        if (n > 0) { const i = 2 * n; idx.push(i - 2, i, i - 1, i - 1, i, i + 1); }
        n++;
        if (ss >= s1) break;
      }
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      geo.setIndex(idx); geo.computeVertexNormals();
      const m = new T.Mesh(geo, mat); m.castShadow = false; m.receiveShadow = true; scene.add(m);
      return m;
    };
    const Lm = tr.L;
    ribbon(0, Lm, 6, -15, 15, 0.02, new T.MeshStandardMaterial({ color: 0x8c8574, roughness: 1, side: T.DoubleSide }), 20);
    const at = asphaltTex();
    V.trackMat = new T.MeshStandardMaterial({ map: at, roughness: 0.9, metalness: 0.0, side: T.DoubleSide });
    ribbon(0, Lm, 4, -7, 7, 0.05, V.trackMat, 18);
    const lineM = new T.MeshStandardMaterial({ color: 0xf4f4f4, roughness: 0.7, side: T.DoubleSide });
    ribbon(0, Lm, 6, 6.6, 6.85, 0.07, lineM); ribbon(0, Lm, 6, -6.85, -6.6, 0.07, lineM);

    // kerbs on both sides of corners
    const kt = kerbTex(), kerbM = new T.MeshStandardMaterial({ map: kt, roughness: 0.6, side: T.DoubleSide });
    let i0 = -1;
    for (let i = 0; i <= tr.K; i++) {
      const on = i < tr.K && Math.abs(tr.kap[i]) > 1 / 150;
      if (on && i0 < 0) i0 = i;
      if (!on && i0 >= 0) {
        const s0 = i0 * tr.ds - 15, s1 = i * tr.ds + 15;
        ribbon(s0, s1, 2, 7, 8.7, 0.08, kerbM, 3); ribbon(s0, s1, 2, -8.7, -7, 0.08, kerbM, 3);
        i0 = -1;
      }
    }
    // driver aids: racing line (green → red where you brake) and distance boards
    if (race.cfg.drive) {
      if (race.cfg.assist !== 'off') {
        const pos = [], col = [], idx = [];
        const cBrake = new T.Color(0xff2a1f), cLift = new T.Color(0xffd23f), cGo = new T.Color(0x2fd161);
        let n = 0;
        for (let i = 0; i <= tr.K; i += 2) {
          const k = i % tr.K, s = k * tr.ds, ll = PW.Drive.lineLat(tr, s);
          const A = P(s, ll - 0.45), B = P(s, ll + 0.45);
          const dv = tr.v[(k + 12) % tr.K] - tr.v[k];
          const c = dv < -1.5 ? cBrake : dv < -0.3 ? cLift : cGo;
          pos.push(A.x, 0.075, A.z, B.x, 0.075, B.z); col.push(c.r, c.g, c.b, c.r, c.g, c.b);
          if (n > 0) { const j = 2 * n; idx.push(j - 2, j - 1, j, j - 1, j + 1, j); }
          n++;
        }
        const g2 = new T.BufferGeometry();
        g2.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
        g2.setAttribute('color', new T.Float32BufferAttribute(col, 3));
        g2.setIndex(idx);
        scene.add(new T.Mesh(g2, new T.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.55, side: T.DoubleSide, depthWrite: false })));
      }
      const boardTex = {};
      const bt = (n) => boardTex[n] || (boardTex[n] = canvasTex(64, 96, (g) => {
        g.fillStyle = '#f4f4f4'; g.fillRect(0, 0, 64, 96); g.fillStyle = '#111'; g.fillRect(4, 4, 56, 88);
        g.fillStyle = '#fff'; g.font = '900 30px Arial'; g.textAlign = 'center'; g.fillText(String(n), 32, 60);
      }));
      for (const cn of tr.corners) {
        if (cn.minV > 0.8 * tr.vmax) continue;
        let i = cn.i, guard = 0;
        while (tr.v[(i - 1 + tr.K) % tr.K] > tr.v[i] + 0.01 && guard++ < 400) i = (i - 1 + tr.K) % tr.K;
        const bp = i * tr.ds;
        [[150, -100], [100, -50], [50, 0]].forEach(([n, off]) => {
          const q = P(bp + off, -Math.sign(cn.dir || 1) * 10.5);
          const bm = new T.Mesh(new T.PlaneGeometry(1.1, 1.6), new T.MeshBasicMaterial({ map: bt(n), side: T.DoubleSide }));
          bm.position.set(q.x, 1.2, q.z); bm.rotation.y = -q.h - Math.PI / 2; scene.add(bm);
        });
      }
    }

    // start line + grid boxes
    const st = new T.Mesh(new T.PlaneGeometry(1.6, 14), new T.MeshBasicMaterial({ map: checkerTex() }));
    const p0 = P(0, 0); st.position.set(p0.x, 0.09, p0.z); st.rotation.set(-Math.PI / 2, 0, -p0.h); scene.add(st);
    for (let gidx = 0; gidx < race.cars.length; gidx++) {
      const s = -((gidx) * 8 + 4) - 2.6, lat = gidx % 2 ? 2.6 : -2.6, q = P(s, lat);
      const m = new T.Mesh(new T.PlaneGeometry(0.25, 2.4), lineM); m.position.set(q.x, 0.085, q.z); m.rotation.set(-Math.PI / 2, 0, -q.h); scene.add(m);
    }

    // pit lane, pit wall, garages
    const ps = tr.pitSide, pIn = tr.pitIn, pLen = tr.pitLen;
    const ramp = (s) => { const into = s - (pIn - 60); return Math.min(1, into / 60, (pLen + 120 - into) / 60); };
    V.pitLat = 22;
    ribbon(pIn - 60, pIn + pLen + 60, 3, (s) => ps * (22 * ramp(s) - 4), (s) => ps * (22 * ramp(s) + 4), 0.045, new T.MeshStandardMaterial({ map: at, color: 0x9aa0a8, roughness: 0.9, side: T.DoubleSide }), 18);
    const concrete = new T.MeshStandardMaterial({ color: 0xbfc3c9, roughness: 0.9, side: T.DoubleSide });
    wall(pIn + 10, pIn + pLen - 10, 4, ps * 14.5, 1.1, concrete, 10);
    const garM = new T.MeshStandardMaterial({ color: 0xd9dde3, roughness: 0.6 });
    const nG = PW.TEAMS.length;
    for (let gi = 0; gi < nG; gi++) {
      const s = pIn + pLen * 0.25 + (gi * pLen * 0.5) / nG, q = P(s, ps * 34);
      const box = new T.Mesh(new T.BoxGeometry(pLen * 0.5 / nG - 2, 7, 14), garM);
      box.position.set(q.x, 3.5, q.z); box.rotation.y = -q.h; box.castShadow = true; box.receiveShadow = true; scene.add(box);
      const stripe = new T.Mesh(new T.BoxGeometry(pLen * 0.5 / nG - 2.2, 1.2, 14.2), new T.MeshStandardMaterial({ color: PW.TEAMS[gi].color, emissive: PW.TEAMS[gi].color, emissiveIntensity: 0.25 }));
      stripe.position.set(q.x, 6.2, q.z); stripe.rotation.y = -q.h; scene.add(stripe);
    }

    // barriers with advertising, skipped where the pit lane runs
    const adMap = adTex();
    const adM = new T.MeshStandardMaterial({ map: adMap, roughness: 0.6, side: T.FrontSide, emissive: 0xffffff, emissiveMap: adMap, emissiveIntensity: tod === 'night' ? 0.35 : 0.0 });
    const adMb = new T.MeshStandardMaterial({ map: adMap, roughness: 0.6, side: T.BackSide, emissive: 0xffffff, emissiveMap: adMap, emissiveIntensity: tod === 'night' ? 0.35 : 0.0 });
    const backM = new T.MeshStandardMaterial({ color: 0x2a2f38, roughness: 0.9 });
    const backMb = new T.MeshStandardMaterial({ color: 0x2a2f38, roughness: 0.9, side: T.BackSide });
    // ads face the racing surface; the far side of each barrier is plain
    const sideOut = -ps; // which normal side the outer barrier is on
    wall(0, Lm, 5, sideOut * 17, 1.2, sideOut > 0 ? adMb : adM, 120); wall(0, Lm, 5, sideOut * 17, 1.2, sideOut > 0 ? backM : backMb, 120);
    wall(pIn + pLen + 70, Lm + pIn - 70, 5, ps * 17, 1.2, ps > 0 ? adMb : adM, 120); wall(pIn + pLen + 70, Lm + pIn - 70, 5, ps * 17, 1.2, ps > 0 ? backM : backMb, 120);

    // grandstands opposite the pit
    const cT = crowdTex(), standM = new T.MeshStandardMaterial({ map: cT, roughness: 0.9 }), roofM = new T.MeshStandardMaterial({ color: 0xe8ebef, roughness: 0.5 });
    const standAt = [pIn + 80, pIn + 200, pIn + 320, pIn + 440, tr.zones[0] ? tr.zones[0].s0 + 120 : Lm * 0.3, tr.zones[1] ? tr.zones[1].s0 + 120 : Lm * 0.6];
    standAt.forEach((s) => {
      const q = P(s, -ps * 34), len = 100;
      const g = new T.Group(); g.position.set(q.x, 0, q.z); g.rotation.y = -q.h; scene.add(g);
      for (let row = 0; row < 6; row++) {
        const step = new T.Mesh(new T.BoxGeometry(len, 1.4 + row * 1.4, 2.4), standM);
        step.position.set(0, (1.4 + row * 1.4) / 2, -ps * (row * 2.4));
        step.castShadow = true; step.receiveShadow = true; g.add(step);
      }
      const roof = new T.Mesh(new T.BoxGeometry(len + 4, 0.4, 18), roofM); roof.position.set(0, 13, -ps * 6); roof.castShadow = true; g.add(roof);
    });

    // trees, light poles and distant hills
    const occ = new Set(), cell = 30;
    for (let i = 0; i < tr.K; i += 4) {
      const q = P(i * tr.ds, 0), gx = Math.floor(q.x / cell), gz = Math.floor(q.z / cell);
      for (let a = -3; a <= 3; a++) for (let c = -3; c <= 3; c++) occ.add((gx + a) + ',' + (gz + c));
    }
    const treeN = 900, cone = new T.ConeGeometry(4, 12, 7), trunk = new T.CylinderGeometry(0.5, 0.7, 3, 5);
    const leaf = new T.MeshStandardMaterial({ color: tod === 'golden' ? 0x3f6b33 : 0x2f5d2a, roughness: 0.9, flatShading: true });
    const bark = new T.MeshStandardMaterial({ color: 0x4a3426, roughness: 1 });
    const tl = new T.InstancedMesh(cone, leaf, treeN), tk = new T.InstancedMesh(trunk, bark, treeN);
    tl.castShadow = true;
    const m4 = new T.Matrix4(), qn = new T.Quaternion(), sv = new T.Vector3();
    let n = 0, tries = 0;
    while (n < treeN && tries < 20000) {
      tries++;
      const x = (rnd() - 0.5) * (gw - 400), z = (rnd() - 0.5) * (gh - 400);
      if (occ.has(Math.floor(x / cell) + ',' + Math.floor(z / cell))) continue;
      const k = 0.7 + rnd() * 1.1;
      sv.set(k, k * (0.8 + rnd() * 0.5), k);
      m4.compose(new T.Vector3(x, 6 * sv.y + 2.5, z), qn, sv); tl.setMatrixAt(n, m4);
      m4.compose(new T.Vector3(x, 1.5, z), qn, new T.Vector3(k, k, k)); tk.setMatrixAt(n, m4);
      n++;
    }
    tl.count = tk.count = n;
    scene.add(tl); scene.add(tk);

    const poleN = Math.floor(Lm / 90), pole = new T.CylinderGeometry(0.25, 0.3, 18, 6), head = new T.BoxGeometry(2.4, 0.6, 1.2);
    const poleI = new T.InstancedMesh(pole, new T.MeshStandardMaterial({ color: 0x9098a3, metalness: 0.6, roughness: 0.4 }), poleN);
    const headI = new T.InstancedMesh(head, new T.MeshBasicMaterial({ color: L.poles ? 0xfff6dd : 0x50555e }), poleN);
    for (let i = 0; i < poleN; i++) {
      const q = P(i * 90, (i % 2 ? 1 : -1) * 21);
      m4.compose(new T.Vector3(q.x, 9, q.z), qn, new T.Vector3(1, 1, 1)); poleI.setMatrixAt(i, m4);
      m4.compose(new T.Vector3(q.x, 18, q.z), qn, new T.Vector3(1, 1, 1)); headI.setMatrixAt(i, m4);
    }
    scene.add(poleI); scene.add(headI);

    const hillM = new T.MeshStandardMaterial({ color: tod === 'night' ? 0x0c1424 : tod === 'golden' ? 0x6b5a6e : 0x6f8aa3, roughness: 1, flatShading: true });
    for (let i = 0; i < 34; i++) {
      const a = (i / 34) * Math.PI * 2 + rnd() * 0.1, rr = Math.max(gw, gh) * 0.55 + rnd() * 600;
      const hgt = 150 + rnd() * 380;
      const hill = new T.Mesh(new T.ConeGeometry(250 + rnd() * 350, hgt, 6), hillM);
      hill.position.set(Math.cos(a) * rr, hgt / 2 - 10, Math.sin(a) * rr); scene.add(hill);
    }

    // cars
    V.cars = new Map();
    for (const c of race.cars) {
      const m = makeCar(new T.Color(c.color), c.isPlayer ? 0xffffff : new T.Color(c.color).offsetHSL(0.08, 0, 0.15));
      scene.add(m.g);
      V.cars.set(c.id, { ...m, lat: c.grid % 2 ? 2.6 : -2.6, yaw: 0, spin: 0, comp: null, v: 0, acc: 0, passSide: 3 });
    }
    V.sc = makeSC(); V.sc.visible = false; scene.add(V.sc);

    // rain
    const RN = 2200, rp = new Float32Array(RN * 6);
    V.rainGeo = new T.BufferGeometry(); V.rainGeo.setAttribute('position', new T.BufferAttribute(rp, 3));
    V.rainM = new T.LineBasicMaterial({ color: 0xaecbff, transparent: true, opacity: 0 });
    V.rain = new T.LineSegments(V.rainGeo, V.rainM); V.rain.frustumCulled = false; scene.add(V.rain);
    V.rainSeed = [];
    for (let i = 0; i < RN; i++) V.rainSeed.push([(rnd() - 0.5) * 160, rnd() * 60, (rnd() - 0.5) * 160]);

    // tv camera spots
    V.spots = [];
    for (let s = 0, i = 0; s < Lm; s += 210, i++) {
      const k = tr.kap[Math.floor(s / tr.ds) % tr.K];
      const side = Math.abs(k) > 1 / 400 ? -Math.sign(k) : (i % 2 ? 1 : -1);
      const q = P(s, side * (26 + rnd() * 22));
      V.spots.push({ s, x: q.x, y: 6 + rnd() * 10, z: q.z });
    }
    V.spot = null;
    V.focusId = race.player ? race.player.id : 0;
    V.dir = { t: 0, next: 4, mode: 'tv' };
    V.camPos = new T.Vector3(0, 200, 0); V.camLook = new T.Vector3();
    V.heliA = 0;
    V.shot = 'grid';
    V.resize();
  };

  V.resize = function () {
    if (!V.renderer) return;
    const c = V.canvas, w = c.clientWidth, h = c.clientHeight;
    if (!w || !h) return;
    V.renderer.setSize(w, h, false);
    V.camera.aspect = w / h; V.camera.updateProjectionMatrix();
  };

  // ============ per-frame ============
  const GEARS = [0, 90, 125, 160, 195, 230, 262, 295];
  V.telemetry = function (c, d) {
    const kmh = (c.speed || 0) * 3.6;
    let gear = 1;
    for (let i = 1; i < GEARS.length; i++) if (kmh > GEARS[i]) gear = i + 1;
    const lo = GEARS[gear - 1], hi = gear < 8 ? GEARS[gear] : 350;
    const rpm = c.state === 'pit' && c.pit && c.pit.phase === 'stop' ? 4000 : 6500 + 5500 * PW.clamp((kmh - lo) / (hi - lo), 0, 1);
    return { kmh, gear: kmh < 3 ? 'N' : gear, rpm, thr: d ? d.thr : 1, brk: d ? d.brk : 0 };
  };

  function battle(race) {
    const run = race.cars.filter((c) => c.state === 'run').sort((a, b) => b.dist - a.dist);
    let best = null, bs = Infinity;
    run.forEach((c, i) => { if (i > 0 && c.aheadGapT < 0.8) { const sc = i + c.aheadGapT * 4; if (sc < bs) { bs = sc; best = c; } } });
    return best;
  }

  V.event = function (type, car) {
    if (V.mode !== 'director' || !car || V.shot === 'grid') return;
    if (type === 'ot' || type === 'dnf') { V.focusId = car.id; V.dir.mode = 'tv'; V.spot = null; V.dir.t = 0; V.dir.next = 6; }
  };

  V.render = function (dtReal, simDt, ts, paused) {
    const race = V.race;
    if (!race || !V.scene) return null;
    const tr = race.track, L = tr.L, w = race.wx.w, rain = race.wx.rain;
    const green = race.flag === 'green', drsOn = green && race.leaderLap >= 2;

    // ---- cars ----
    for (const c of race.cars) {
      const m = V.cars.get(c.id);
      if (c.state === 'dnf' && race.t - c.dnfT > 150) { m.g.visible = false; continue; }
      m.g.visible = true;
      const s = c.dist;
      let target = 0;
      if (c.state === 'pit') {
        const into = PW.mod(PW.mod(s, L) - (tr.pitIn - 60), L);
        target = tr.pitSide * V.pitLat * Math.max(0, Math.min(1, into / 60, (tr.pitLen + 120 - into) / 60));
      } else if (c.state === 'dnf') {
        target = -tr.pitSide * 12;
      } else {
        const k = tr.kap[Math.floor(PW.mod(s + 10, L) / tr.ds) % tr.K];
        target = Math.sign(k) * Math.min(1, Math.abs(k) * 140) * 4;
        if (c.passTarget >= 0) target = m.passSide = target > 0.5 ? -3.2 : 3.2;
        if (c.lap === 0 && race.t < 14) target = (c.grid % 2 ? 2.6 : -2.6) * Math.max(0, 1 - race.t / 9) + target * Math.min(1, race.t / 9);
      }
      const manual = c.manual && c.state === 'run';
      const k1 = c.state === 'pit' ? 1 : Math.min(1, simDt * 1.6);
      if (manual) m.lat = c.dlat; else m.lat += (target - m.lat) * k1;
      const q = V.P(s, m.lat);
      m.g.position.set(q.x, 0, q.z);
      let yaw = q.h + (manual ? c.psi : 0);
      if (c.state === 'dnf') yaw += 0.9;
      m.yaw = yaw;
      m.g.rotation.y = -yaw;
      // dynamics feel
      const v = c.speed || 0;
      const acc = simDt > 0 ? (v - m.v) / simDt : 0;
      m.acc += (acc - m.acc) * Math.min(1, dtReal * 8);
      m.v = v;
      const k = tr.kap[Math.floor(PW.mod(s, L) / tr.ds) % tr.K];
      m.body.rotation.x = PW.clamp(k * v * v * 0.0009, -0.04, 0.04);
      m.body.rotation.z = PW.clamp(-m.acc * 0.0012, -0.03, 0.03);
      m.thr = m.acc > -3 ? Math.min(1, 0.55 + m.acc / 20) : 0;
      m.brk = m.acc < -6 ? Math.min(1, -m.acc / 40) : 0;
      m.spin += (v * simDt) / 0.36;
      for (const wh of m.wheels) wh.rotation.z = -m.spin;
      if (m.comp !== c.compound) { m.ringM.color.set(PW.COMPOUNDS[c.compound].color); m.comp = c.compound; }
      const inZone = tr.zones.some((z) => { const ss = PW.mod(s, L); return ss > z.s0 && ss < z.s1; });
      m.drs = drsOn && inZone && c.state === 'run' && c.aheadGapT < 1.0;
      m.flap.rotation.z = m.drs ? 0.55 : 0;
      const blink = w > 0.25 || c.state === 'pit' ? (Math.floor(ts / 160) % 2 ? 0xff1a1a : 0x330000) : 0x330000;
      m.lightM.color.setHex(blink);
      m.sprayM.opacity = w > 0.15 ? PW.clamp((v / 80) * w * 0.35, 0, 0.32) : 0;
      m.spray.scale.set(PW.clamp(v / 70, 0.2, 1.3), 1, 1);
    }

    // ---- safety car ----
    if (race.flag === 'sc' && race.sc) {
      const q = V.P(race.sc.dist, 0);
      V.sc.visible = true; V.sc.position.set(q.x, 0, q.z); V.sc.rotation.y = -q.h;
      const on = Math.floor(ts / 180) % 2;
      V.sc.userData.la.color.setHex(on ? 0xff8800 : 0x221100); V.sc.userData.lb.color.setHex(on ? 0x001122 : 0x00a2ff);
    } else V.sc.visible = false;

    // ---- weather look ----
    const grey = new T.Color(0x7d858f);
    V.scene.fog.color.copy(V.baseFog).lerp(grey, rain * 0.75);
    V.scene.fog.near = 400 - rain * 330; V.scene.fog.far = 3200 - rain * 2300;
    V.sun.intensity = V.tod.sunI * (1 - rain * 0.65);
    V.trackMat.roughness = 0.9 - w * 0.62;
    V.trackMat.metalness = w * 0.25;
    V.trackMat.color.setScalar(1 - w * 0.35);

    // ---- director & cameras ----
    let focus = race.cars[V.focusId] || race.player;
    if (V.shot === 'grid') {
      const q = V.P(30, 0), b = V.P(-90, 0);
      const sweep = Math.min(1, (V.gridT = (V.gridT || 0) + dtReal) / 9);
      V.camera.fov = 38;
      V.camPos.set(q.x + q.nx * (10 - sweep * 6), 2.2 + sweep * 3, q.z + q.nz * (10 - sweep * 6));
      V.camLook.set(b.x, 0.5, b.z);
    } else {
      if (V.mode === 'director') {
        V.dir.t += dtReal;
        if (V.dir.t > V.dir.next) {
          V.dir.t = 0; V.dir.next = 5 + Math.random() * 4;
          const bt = battle(race), r = Math.random();
          const pl = race.player && (race.player.state === 'run' || race.player.state === 'pit') ? race.player : null;
          const f = race.chequered && race.finishOrder[0] ? race.finishOrder[0] : r < 0.5 && pl ? pl : r < 0.85 && bt ? bt : race.order()[0];
          V.focusId = f.id;
          const mr = Math.random();
          V.dir.mode = mr < 0.45 ? 'tv' : mr < 0.65 ? 'chase' : mr < 0.82 ? 'onboard' : 'heli';
          V.spot = null;
        }
        focus = race.cars[V.focusId];
      }
      const cam = V.mode === 'director' ? V.dir.mode : V.mode;
      V.activeCam = cam;
      const m = V.cars.get(focus.id), p = m.g.position;
      const fw = new T.Vector3(Math.cos(m.yaw), 0, Math.sin(m.yaw));
      const kmh = (focus.speed || 0) * 3.6;
      const ease = (a) => Math.min(1, dtReal * a);
      if (cam === 'chase') {
        V.camera.fov += (58 + kmh * 0.04 - V.camera.fov) * ease(3);
        const drv = focus.manual;
        const want = p.clone().addScaledVector(fw, drv ? -8.5 : -10.5).setY(drv ? 2.9 : 3.4);
        V.camPos.lerp(want, ease(drv ? 9 : 5));
        V.camLook.lerp(p.clone().addScaledVector(fw, 8).setY(1.0), ease(drv ? 14 : 8));
        const sh = drv && PW.Drive ? PW.Drive.hud.impact * 0.5 + (PW.Drive.hud.off ? 0.06 : 0) : 0;
        if (sh) V.camPos.add(new T.Vector3((Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh));
      } else if (cam === 'onboard') {
        V.camera.fov = 74;
        const sh = Math.min(1, kmh / 300) * 0.02;
        V.camPos.copy(p).addScaledVector(fw, -0.45).setY(1.32 + (Math.random() - 0.5) * sh);
        V.camLook.copy(p).addScaledVector(fw, 30).setY(0.9 + (Math.random() - 0.5) * sh * 4);
      } else if (cam === 'heli') {
        V.heliA += dtReal * 0.12;
        V.camera.fov += (34 - V.camera.fov) * ease(2);
        V.camPos.lerp(new T.Vector3(p.x + Math.cos(V.heliA) * 85, 60, p.z + Math.sin(V.heliA) * 85), ease(2.5));
        V.camLook.lerp(p.clone().setY(1), ease(6));
      } else { // tv trackside
        const s = PW.mod(focus.dist, L);
        const ahead = (sp) => PW.mod(sp.s - s, L);
        const d0 = V.spot ? Math.hypot(V.spot.x - p.x, V.spot.z - p.z) : Infinity;
        if (!V.spot || (ahead(V.spot) > L - 90 && d0 > 60) || d0 > 330) {
          let best = V.spots[0], bd = Infinity;
          for (const sp of V.spots) { const a = ahead(sp); if (a > 30 && a < bd) { bd = a; best = sp; } }
          V.spot = best; V.camLook.copy(p);
        }
        V.camPos.set(V.spot.x, V.spot.y, V.spot.z);
        V.camLook.lerp(p.clone().setY(0.8), ease(10));
        const dist = V.camPos.distanceTo(p);
        V.camera.fov = PW.clamp((2 * Math.atan(8 / dist) * 180) / Math.PI, 4, 50);
      }
    }
    V.camera.position.copy(V.camPos);
    V.camera.lookAt(V.camLook);
    V.camera.updateProjectionMatrix();

    // sun + shadow follow the camera target
    V.sun.position.copy(V.camLook).addScaledVector(V.sunDir, 250);
    V.sun.target.position.copy(V.camLook);

    // rain streaks around the camera
    V.rainM.opacity = rain > 0.03 ? 0.25 + rain * 0.45 : 0;
    if (rain > 0.03) {
      const arr = V.rainGeo.attributes.position.array, cp = V.camera.position, fall = paused ? 0 : dtReal * 45;
      const n = Math.floor(V.rainSeed.length * Math.min(1, rain * 1.3));
      for (let i = 0; i < V.rainSeed.length; i++) {
        const d = V.rainSeed[i];
        d[1] -= fall; if (d[1] < 0) d[1] += 60;
        const x = cp.x + d[0] * 0.5, y = cp.y - 20 + d[1], z = cp.z + d[2] * 0.5;
        const j = i * 6;
        if (i < n) { arr[j] = x; arr[j + 1] = y; arr[j + 2] = z; arr[j + 3] = x + 0.15; arr[j + 4] = y + 1.4; arr[j + 5] = z; }
        else { arr[j] = arr[j + 3] = 0; arr[j + 1] = arr[j + 4] = -50; arr[j + 2] = arr[j + 5] = 0; }
      }
      V.rainGeo.attributes.position.needsUpdate = true;
    }

    V.renderer.render(V.scene, V.camera);
    const fm = focus ? V.cars.get(focus.id) : null;
    return { focus, cam: V.activeCam || 'grid', drs: fm ? fm.drs : false, tel: focus ? V.telemetry(focus, fm) : null, camDist: fm ? V.camPos.distanceTo(fm.g.position) : 50 };
  };
})(window.PW);
