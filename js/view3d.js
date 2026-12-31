// PITWALL — cinematic 3D view (Three.js r128).
// HDR sky + image-based lighting, post-processing, detailed cars, per-circuit
// scenery, particles, lens rain, TV director and cockpit/onboard/heli cameras.
(function (PW) {
  const T = window.THREE, Gx = PW.Gfx;
  const V = (PW.View3D = {
    ok: !!T, mode: 'director', focusId: null, quality: 'high',
    event() {}, resize() {}, setStartLights() {}, setQuality() {},
  });
  if (!T) return;

  const TOD = {
    day:    { top: 0x1c5ccc, hor: 0xaccdee, ground: 0x46523f, sun: 0xfff1dc, sunI: 2.6, hemi: 0.55, sunDir: [0.45, 0.72, 0.3], fog: 0xb3cde8, exposure: 0.82, tint: [1, 1, 1], night: 0, sunSize: 0.0005, cloud: 0xffffff },
    golden: { top: 0x27386e, hor: 0xffa35a, ground: 0x45362c, sun: 0xffa45c, sunI: 2.5, hemi: 0.72, sunDir: [-0.85, 0.17, 0.35], fog: 0xd8935f, exposure: 1.0, tint: [1.05, 0.98, 0.9], night: 0, sunSize: 0.0012, cloud: 0xffc8a0 },
    dusk: null, // twilight: built from golden + night and blended through the race (see atmos.js)
    night:  { top: 0x010206, hor: 0x060a16, ground: 0x05070a, sun: 0xc9d6ff, sunI: 0.55, hemi: 0.5, sunDir: [0.25, 0.85, -0.35], fog: 0x070b16, exposure: 1.1, tint: [0.96, 0.99, 1.06], night: 1, sunSize: 0.0003, cloud: 0x151b2a },
  };
  TOD.dusk = TOD.golden;
  const THEME = {
    porto:  { grass: ['#5f8f3c', '#3e6b28'], trees: 'round', leaf: [0x3f7a33, 0x5a8f3a, 0x2f6a2a], sea: true, city: true, hills: 0x6f8aa3, snow: false },
    kalt:   { grass: ['#557f3b', '#34592a'], trees: 'pine', leaf: [0x23472a, 0x2e5a33, 0x1c3d24], sea: false, city: false, hills: 0x7d8ea3, snow: true },
    monza: { grass: ['#5b8a3a', '#3d6a29'], trees: 'round', leaf: [0x2f5d2a, 0x3c6e31, 0x24502a], sea: false, city: false, hills: 0x8aa0b4, snow: false },
    spa: { grass: ['#4f7d36', '#34592a'], trees: 'pine', leaf: [0x1f4226, 0x2a5530, 0x18381f], sea: false, city: false, hills: 0x5d7258, snow: false },
    silverstone: { grass: ['#679845', '#477a30'], trees: 'round', leaf: [0x3f7a33, 0x4d8a3a], sea: false, city: false, hills: 0x93a6b6, snow: false },
    monaco: { grass: ['#5f8f3c', '#3e6b28'], trees: 'round', leaf: [0x3d7a3a, 0x5a8f3a, 0x2f6a2a], sea: true, city: true, hills: 0x9a8f7c, snow: false },
    interlagos: { grass: ['#6c9b47', '#4a7b33'], trees: 'round', leaf: [0x3f7a33, 0x2f6a2a, 0x5a8f3a], sea: false, city: true, hills: 0x7f907a, snow: false },
    suzuka: { grass: ['#5f9440', '#40702c'], trees: 'round', leaf: [0x2f6a2a, 0x3f7a33, 0x4d7f2f], sea: false, city: false, hills: 0x6f8a78, snow: false },
    singapore: { grass: ['#5f8f3c', '#3e6b28'], trees: 'round', leaf: [0x2f6a2a, 0x3d7a3a], sea: true, city: true, hills: 0x5d6b7a, snow: false },
    abudhabi: { grass: ['#c9b27c', '#b39a63'], trees: 'round', leaf: [0x4f7a3a, 0x6b8f3f], sea: true, city: true, hills: 0xc2a97a, snow: false },
    bahrain: { grass: ['#cdb47e', '#b89c66'], trees: 'round', leaf: [0x5a7a3a, 0x6b8f3f], sea: false, city: false, hills: 0xc9ad7c, snow: false },
    melbourne: { grass: ['#5f9440', '#40702c'], trees: 'round', leaf: [0x3f7a33, 0x2f6a2a, 0x5a8f3a], sea: true, city: true, hills: 0x7f907a, snow: false },
    barcelona: { grass: ['#7a9a48', '#5c7d34'], trees: 'round', leaf: [0x4d7a33, 0x5f8a3a, 0x3f6a2a], sea: false, city: false, hills: 0x9a8f78, snow: false },
    montreal: { grass: ['#5f9440', '#40702c'], trees: 'round', leaf: [0x2f6a2a, 0x3f7a33, 0xa8662a], sea: true, city: true, hills: 0x7a8a9a, snow: false },
    redbull: { grass: ['#5c8f3a', '#3b6a28'], trees: 'pine', leaf: [0x23472a, 0x2e5a33], sea: false, city: false, hills: 0x5f7a5a, snow: true },
    cota: { grass: ['#7f9a4a', '#617d36'], trees: 'round', leaf: [0x4d7a33, 0x6b8a3f], sea: false, city: false, hills: 0xa39a7c, snow: false },
    jeddah: { grass: ['#c9b27c', '#b39a63'], trees: 'round', leaf: [0x4f7a3a, 0x6b8f3f], sea: true, city: true, hills: 0xc2a97a, snow: false },
    shanghai: { grass: ['#6c9b47', '#4a7b33'], trees: 'round', leaf: [0x2f6a2a, 0x3f7a33], sea: false, city: true, hills: 0x8a96a0, snow: false },
    miami: { grass: ['#6aa04a', '#4c8035'], trees: 'round', leaf: [0x3f8a3a, 0x5a9f3f], sea: true, city: true, hills: 0x8fb0c4, snow: false },
    imola: { grass: ['#5f9440', '#40702c'], trees: 'round', leaf: [0x2f6a2a, 0x3f7a33, 0x4d7f2f], sea: false, city: false, hills: 0x6f8a68, snow: false },
    hungaroring: { grass: ['#7f9a4a', '#617d36'], trees: 'round', leaf: [0x4d7a33, 0x5f8a3a], sea: false, city: false, hills: 0x9a9a7c, snow: false },
    zandvoort: { grass: ['#a9a26a', '#8c8650'], trees: 'pine', leaf: [0x3f5f3a, 0x4d6a3f], sea: true, city: false, hills: 0xd8c89a, snow: false },
    baku: { grass: ['#a8a07a', '#8c8462'], trees: 'round', leaf: [0x4f7a3a, 0x6b8f3f], sea: true, city: true, hills: 0xa89a80, snow: false },
    mexico: { grass: ['#6c9b47', '#4a7b33'], trees: 'round', leaf: [0x3f7a33, 0x2f6a2a], sea: false, city: true, hills: 0x8a8a9a, snow: false },
    vegas: { grass: ['#b8a47a', '#9c8a62'], trees: 'round', leaf: [0x4f7a3a, 0x6b8f3f], sea: false, city: true, hills: 0xa8907a, snow: false },
    lusail: { grass: ['#cdb47e', '#b89c66'], trees: 'round', leaf: [0x5a7a3a, 0x6b8f3f], sea: false, city: true, hills: 0xc9ad7c, snow: false },
    madring: { grass: ['#8a9a58', '#6c7d40'], trees: 'round', leaf: [0x4d7a33, 0x6b8a3f], sea: false, city: true, hills: 0xa8a090, snow: false },
    sakura: { grass: ['#6c9b47', '#4a7b33'], trees: 'cherry', leaf: [0xf2a7c3, 0xf7c4d6, 0xe98fb3, 0x4f8a3a], sea: false, city: false, hills: 0x6e8a78, snow: false, torii: true },
  };
  const QUALITY = {
    low:   { post: false, pr: 1, shadows: false, msaa: 0, detail: 35, particles: 0.4, clouds: false, maxPx: 1.0e6 }, // Smooth: at most ~1 million pixels a frame (1333x750)
    // laptops / integrated graphics: post-processing kept, but no MSAA, no mirror, small hard-edged shadows
    medium: { post: true, pr: 1, shadows: 1024, msaa: 0, detail: 55, particles: 0.7, clouds: true, cheap: true },
    high:  { post: true, pr: 1.25, shadows: 2048, msaa: 4, detail: 90, particles: 1, clouds: true },
    ultra: { post: true, pr: 2, shadows: 4096, msaa: 4, detail: 160, particles: 1, clouds: true },
  };
  const rnd = PW.rng(1234);

  // ================= renderer =================
  V.init = function (canvas, lensCanvas) {
    if (V.renderer) return;
    let q = 'high';
    try { q = localStorage.getItem('pitwall.quality') || V.defaultQuality(); } catch (e) { q = V.defaultQuality(); }
    if (!QUALITY[q]) q = 'high';
    // with post-processing on, the scene is drawn (and antialiased) off-screen, so the screen buffer
    // itself needs no MSAA: on a laptop GPU that's a full-size 4x buffer saved every frame
    const r = (V.renderer = new T.WebGLRenderer({ canvas, antialias: !QUALITY[q].post && q !== 'low', powerPreference: 'high-performance' })); // Smooth: no 4x multisampling, the costliest thing it had on a laptop chip
    r.shadowMap.type = T.PCFSoftShadowMap;
    V.camera = new T.PerspectiveCamera(55, 1, 0.08, 12000);
    V.canvas = canvas;
    V.lens = lensCanvas ? new Gx.Lens(lensCanvas) : null;
    V.pmrem = new T.PMREMGenerator(r);
    V.applyQuality(q, true);
  };

  // first-run default: phones get Low; laptops with integrated graphics (Intel UHD/Iris, AMD APUs) or a
  // software renderer get Medium; everything else High
  V.defaultQuality = function () {
    if (/Mobi|Android/i.test(navigator.userAgent)) return 'low';
    let gpu = '';
    try {
      const gl = document.createElement('canvas').getContext('webgl');
      const ext = gl && gl.getExtension('WEBGL_debug_renderer_info');
      gpu = (gl && (ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER))) || '';
      const lose = gl && gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext();
    } catch (e) { /* no WebGL info */ }
    V.gpuName = gpu;
    if (/SwiftShader|llvmpipe|Software|Microsoft Basic/i.test(gpu)) return 'low';
    if (/Intel|UHD|Iris|HD Graphics|Mali|Adreno|PowerVR|Radeon(\(TM\))? (Graphics|Vega \d)|Radeon 6\d0M|Vega \d+ Graphics/i.test(gpu) && !/Arc/i.test(gpu)) return 'medium';
    return 'high';
  };

  // pixel ratio for the current quality: the screen's own, capped by the quality's pr and, on Smooth, by a
  // pixel budget, so a big laptop screen doesn't cost more than about 1333x750 (the browser scales it up)
  V.basePr = function () {
    const Q = V.Q || QUALITY.high, c = V.canvas, dpr = window.devicePixelRatio || 1;
    let pr = Math.min(Q.pr, dpr);
    if (Q.maxPx && c && c.clientWidth && c.clientHeight) pr = Math.min(pr, Math.sqrt(Q.maxPx / (c.clientWidth * c.clientHeight)));
    return Math.max(0.5, pr);
  };
  // lowest dynamic resolution: phones are held back by the processor, not by pixels, so going below 75% only
  // made the picture blocky there without making it faster
  V.resFloor = () => (matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 820 ? 0.75 : 0.5);
  V.applyQuality = function (q) {
    const Q = QUALITY[q] || QUALITY.high, r = V.renderer;
    V.quality = QUALITY[q] ? q : 'high'; V.Q = Q;
    try { localStorage.setItem('pitwall.quality', V.quality); } catch (e) { /* storage blocked */ }
    V.resScale = 1; V.slowT = V.fastT = V.lowT = 0; V.resDowns = 0;
    r.setPixelRatio(V.basePr());
    if (V.post) { V.post.dispose(); V.post = null; }
    if (Q.post) {
      try { V.post = new Gx.Post(r, Q.msaa); } catch (e) { V.post = null; }
    }
    r.toneMapping = V.post ? T.NoToneMapping : T.ACESFilmicToneMapping;
    r.outputEncoding = V.post ? T.LinearEncoding : T.sRGBEncoding;
    r.shadowMap.enabled = !!Q.shadows;
    const st = Q.cheap ? T.PCFShadowMap : T.PCFSoftShadowMap;
    if (r.shadowMap.type !== st) { r.shadowMap.type = st; r.shadowMap.needsUpdate = true; }
    if (V.sun) {
      V.sun.castShadow = !!Q.shadows;
      if (Q.shadows) { V.sun.shadow.mapSize.set(Q.shadows, Q.shadows); if (V.sun.shadow.map) { V.sun.shadow.map.dispose(); V.sun.shadow.map = null; } }
    }
    if (V.scene) {
      V.scene.traverse((o) => { if (o.material) [].concat(o.material).forEach((m) => (m.needsUpdate = true)); });
      if (V.clouds) V.clouds.visible = Q.clouds;
      if (V.skyMat) V.skyMat.uniforms.cloudAmt.value = Q.clouds ? V.cloudBase || 0.4 : 0;
    }
    V.resize();
  };
  V.setQuality = V.applyQuality;

  // Upload every texture and compile every shader once, before the lights go out.
  // Otherwise each one is sent to the GPU the first time it comes into view,
  // which shows up as stutters through the first lap (worst on phones).
  V.warm = function () {
    const r = V.renderer; if (!r || !V.scene) return;
    const seen = new Set();
    V.scene.traverse((o) => {
      const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
      ms.forEach((m) => { for (const k in m) { const t = m[k]; if (t && t.isTexture && !t.isRenderTargetTexture && !seen.has(t)) { seen.add(t); try { r.initTexture(t); } catch (e) {} } } });
    });
    try { if (V.camera) r.compile(V.scene, V.camera); } catch (e) {}
  };
  V.resize = function () {
    if (!V.renderer) return;
    const c = V.canvas, w = c.clientWidth, h = c.clientHeight;
    if (!w || !h) return;
    if (V.Q && V.Q.maxPx) { const pr = V.basePr() * (V.resScale || 1); if (Math.abs(pr - V.renderer.getPixelRatio()) > 0.01) V.renderer.setPixelRatio(pr); } // the budget follows the window size
    V.renderer.setSize(w, h, false);
    V.camera.aspect = w / h; V.camera.updateProjectionMatrix();
    const pr = V.renderer.getPixelRatio();
    if (V.post) V.post.setSize(Math.round(w * pr), Math.round(h * pr));
    if (V.smoke) { V.smoke.mat.uniforms.scale.value = h * pr * 0.9; V.sparks.mat.uniforms.scale.value = h * pr * 0.9; }
  };

  function disposeScene(s) {
    if (!s) return;
    s.traverse((o) => { if ((o.isMesh || o.isPoints || o.isLine) && o.geometry && !o.userData.shared) o.geometry.dispose(); });
  }

  // ================= build =================
  V.build = function (race, tod = 'day') {
    disposeScene(V.scene);
    const L = TOD[tod] || TOD.day, TH = THEME[race.def.id] || THEME.porto;
    V.race = race; V.tod = L; V.todName = tod; V.theme = TH; V.debris = [];
    const tr = race.track, scene = (V.scene = new T.Scene());
    const b = tr.bbox, cx = (b.minx + b.maxx) / 2, cy = (b.miny + b.maxy) / 2;
    const P = (V.P = (s, lat) => { const p = tr.posAt(s); return { x: p.x - cx + p.nx * lat, z: p.y - cy + p.ny * lat, h: p.h, nx: p.nx, nz: p.ny }; });
    const night = L.night > 0, lit = night || tod === 'dusk'; // lit: floodlights / signage built switched on

    // ---- sky + image based lighting ----
    // cloud cover: fair-weather cumulus, sparser over the desert venues
    const desertSky = new T.Color(TH.grass[0]).r > new T.Color(TH.grass[0]).g * 0.98;
    V.heatBase = (desertSky ? 1 : TH.snow ? 0.2 : 0.55) * (tod === 'day' ? 1 : tod === 'golden' ? 0.6 : 0); // heat haze strength (post-processing)
    V.cloudBase = desertSky ? 0.26 + rnd() * 0.1 : 0.44 + rnd() * 0.16;
    V.skyMat = Gx.skyMaterial({ top: L.top, hor: L.hor, ground: L.ground, sunDir: L.sunDir, sunCol: L.sun, sunSize: L.sunSize, night: L.night, cloudAmt: V.Q.clouds ? V.cloudBase : 0, cloudCol: L.cloud });
    V.sky = new T.Mesh(new T.SphereGeometry(100, 48, 24), V.skyMat);
    V.sky.renderOrder = -10; V.sky.frustumCulled = false;
    scene.add(V.sky);
    V.envScene = new T.Scene();
    V.envSky = new T.Mesh(new T.SphereGeometry(50, 48, 24), V.skyMat);
    V.envScene.add(V.envSky);
    { // what the paint reflects: a treeline / grandstand silhouette and the dark ground
      // under it. The crisp light-over-dark horizon on the clearcoat is most of what
      // makes a car read as glossy, and it costs nothing per frame (baked once).
      const N = 96, pos = [], col = [], c0 = new T.Color(L.ground), c1 = new T.Color(TH.leaf[0]).lerp(new T.Color(L.hor), 0.35).multiplyScalar(night ? 0.15 : 0.55);
      let h = 1.6;
      for (let i = 0; i <= N; i++) {
        const a = (i / N) * Math.PI * 2, x = Math.cos(a) * 46, z = Math.sin(a) * 46;
        h = i === N ? pos[4] : PW.clamp(h + (rnd() - 0.5) * 1.6, 0.6, 3.6); // ragged top
        pos.push(x, -1.2, z, x, h, z); c0.toArray(col, col.length); c1.toArray(col, col.length);
      }
      const idx = []; for (let i = 0; i < N; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setIndex(idx);
      V.envScene.add(new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, fog: false })));
      const gd = new T.Mesh(new T.CircleGeometry(47, 48), new T.MeshBasicMaterial({ color: c0, side: T.DoubleSide, fog: false }));
      gd.rotation.x = -Math.PI / 2; gd.position.y = -1.2; V.envScene.add(gd);
    }
    V.overcastEnv = -1;
    V.refreshEnv(0);
    scene.fog = new T.Fog(L.fog, 600, 4200);
    V.baseFog = new T.Color(L.fog);

    // ---- lights ----
    V.hemi = new T.HemisphereLight(L.hor, 0x3a4a2a, L.hemi); scene.add(V.hemi);
    const sun = (V.sun = new T.DirectionalLight(L.sun, L.sunI));
    sun.castShadow = !!V.Q.shadows;
    if (V.Q.shadows) sun.shadow.mapSize.set(V.Q.shadows, V.Q.shadows);
    const scam = sun.shadow.camera; scam.left = scam.bottom = -60; scam.right = scam.top = 60; scam.near = 1; scam.far = 500;
    sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.02;
    V.sunDir = new T.Vector3(...L.sunDir).normalize();
    scene.add(sun); scene.add(sun.target);

    // ---- ground ----
    const gw = b.maxx - b.minx + 3400, gh = b.maxy - b.miny + 3400;
    const gr = Gx.grass(TH.grass[0], TH.grass[1], false); // no mowing stripes across the whole countryside
    gr.map.repeat.set(gw / 50, gh / 50); gr.normal.repeat.set(gw / 50, gh / 50);
    const ground = new T.Mesh(new T.PlaneGeometry(gw, gh, Math.ceil(gw / 60), Math.ceil(gh / 60)), // tiled: one giant quad clipped at the near plane can let the ground poke through the road
      new T.MeshStandardMaterial({ map: gr.map, normalMap: gr.normal, normalScale: new T.Vector2(0.6, 0.6), roughness: 0.95, envMapIntensity: 0.5, color: night ? 0x8a9a88 : 0xffffff }));
    ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
    // far ground out to the hills and beyond, so the sky never shows through below the horizon
    const farG = new T.Mesh(new T.RingGeometry(Math.min(gw, gh) * 0.42, 30000, 96, 8), new T.MeshStandardMaterial({ color: new T.Color(TH.grass[1]).convertSRGBToLinear().multiplyScalar(night ? 0.25 : 0.8), roughness: 1, envMapIntensity: 0.3 }));
    farG.rotation.x = -Math.PI / 2; farG.position.y = -0.4; scene.add(farG); // a ring that never passes under the camera
    // break up the tiling with a big, soft patchwork of lighter and darker turf
    const macro = Gx.tex(256, 256, (g, w, h) => {
      const n = Gx.noise(256, 4, 4, 71), img = g.createImageData(w, h);
      for (let i = 0; i < n.length; i++) { const v = 150 + (n[i] - 0.5) * 150; img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = Math.max(0, Math.min(255, v)); img.data[i * 4 + 3] = 255; }
      g.putImageData(img, 0, 0);
    }, { srgb: false });
    // farmland: a patchwork of crop fields with hedgerows, kept well clear of the circuit grounds
    const g0c = new T.Color(TH.grass[0]), arid = g0c.r > g0c.g * 0.98;
    const fieldT = Gx.tex(1024, 1024, (g, w, h) => {
      if (arid) return;
      const px = (x) => (x / gw + 0.5) * w, pz = (z) => (z / gh + 0.5) * h;
      const crops = TH.snow ? ['#6f8f45', '#5f7f3c', '#7f9a50', '#8a9a5a', '#56763a'] : ['#c8b46a', '#d6c27a', '#7a5e44', '#6f8f45', '#4f7a35', '#a89a5a', '#8c7a52', '#6a8a3e', '#d8c43a'];
      const ang = rnd() * Math.PI, ca = Math.cos(ang), sa = Math.sin(ang), span = Math.hypot(gw, gh) / 2;
      g.save(); g.translate(w / 2, h / 2); g.rotate(ang); g.scale(w / gw, h / gh);
      for (let u = -span; u < span;) { const fw = 90 + rnd() * 220;
        for (let v = -span; v < span;) { const fh = 70 + rnd() * 260;
          g.fillStyle = crops[(rnd() * crops.length) | 0]; g.globalAlpha = 0.75 + rnd() * 0.25; g.fillRect(u, v, fw - 3, fh - 3);
          if (rnd() < 0.5) { g.globalAlpha = 0.12; g.fillStyle = '#000'; for (let r = 0; r < fw; r += 9) g.fillRect(u + r, v, 2, fh - 3); } // tramlines / furrows
          v += fh; }
        u += fw; }
      g.restore(); g.globalAlpha = 1; void ca; void sa;
      // the circuit's own grounds stay grass: cut the fields away around the track, with a soft edge
      g.globalCompositeOperation = 'destination-out'; g.lineCap = g.lineJoin = 'round';
      for (const [wd, a] of [[560, 0.25], [470, 0.5], [400, 1]]) {
        g.globalAlpha = a; g.lineWidth = wd * w / gw; g.beginPath();
        for (let k = 0; k < tr.K; k += 6) { const x = px(tr.x[k] - cx), z = pz(tr.y[k] - cy); k ? g.lineTo(x, z) : g.moveTo(x, z); }
        g.closePath(); g.stroke();
      }
      g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    }, { srgb: false, repeat: false });
    // turf detail shared by the lawns and verges: clumps at two scales so the grass never reads as one flat
    // sheet, a slightly cooler, deeper green, and (around the circuit) broad mowing stripes
    const GRASS_DETAIL = `
  vec2 gw2 = gWorld;
  float gc = texture2D(macroMap, gw2 / 11.0).r * 0.6 + texture2D(macroMap, gw2 / 3.1 + 0.37).r * 0.4;
  diffuseColor.rgb *= 0.74 + 0.5 * gc;
  float gmw = gMow * (step(0.5, fract(dot(gw2, mowDir) / 22.0)) * 2.0 - 1.0);
  diffuseColor.rgb *= 1.0 + 0.15 * gmw;
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.06, 1.04, 0.92), max(0.0, gmw) * 0.6);
  diffuseColor.rgb *= ${arid ? 'vec3(0.82, 0.92, 0.86)' : 'vec3(0.78, 0.95, 0.74)'};`; // desert sand keeps its own colour
    // the circuit's mown lawns: a soft mask round the track, where the grass carries broad mowing stripes
    const nearT = Gx.tex(512, 512, (g, w, h) => {
      const px = (x) => (x / gw + 0.5) * w, pz = (z) => (z / gh + 0.5) * h;
      g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.strokeStyle = '#fff'; g.lineCap = g.lineJoin = 'round';
      for (const [wd, a] of [[300, 0.3], [220, 0.45], [150, 1]]) {
        g.globalAlpha = a; g.lineWidth = wd * w / gw; g.beginPath();
        for (let k = 0; k < tr.K; k += 6) { const x = px(tr.x[k] - cx), z = pz(tr.y[k] - cy); k ? g.lineTo(x, z) : g.moveTo(x, z); }
        g.closePath(); g.stroke();
      }
      g.globalAlpha = 1;
    }, { srgb: false, repeat: false });
    const mowAng = rnd() * Math.PI;
    ground.material.onBeforeCompile = (sh) => {
      sh.uniforms.macroMap = { value: macro }; sh.uniforms.fieldMap = { value: fieldT }; sh.uniforms.macroK = { value: new T.Vector2(gw / 600, gh / 600) };
      sh.uniforms.nearMap = { value: nearT }; sh.uniforms.mowDir = { value: new T.Vector2(Math.cos(mowAng), Math.sin(mowAng)) };
      sh.fragmentShader = sh.fragmentShader.replace('#include <map_pars_fragment>', '#include <map_pars_fragment>\nuniform sampler2D macroMap; uniform sampler2D fieldMap; uniform vec2 macroK; uniform sampler2D nearMap; uniform vec2 mowDir;')
        .replace('#include <map_fragment>', '#include <map_fragment>\n  vec2 gWorld = vUv * 50.0; vec2 gUv0 = vUv / vec2(' + (gw / 50).toFixed(3) + ',' + (gh / 50).toFixed(3) + '); float gMow = texture2D(nearMap, gUv0).r * (1.0 - texture2D(fieldMap, gUv0).a);\n  diffuseColor.rgb *= 0.55 + 0.75 * texture2D(macroMap, vUv / vec2(' + (gw / 50).toFixed(3) + ',' + (gh / 50).toFixed(3) + ') * macroK).r;\n  vec4 fld = texture2D(fieldMap, vUv / vec2(' + (gw / 50).toFixed(3) + ',' + (gh / 50).toFixed(3) + '));\n  diffuseColor.rgb = mix(diffuseColor.rgb, pow(fld.rgb, vec3(2.2)) * (0.7 + 0.6 * texelColor.g / max(0.04, texelColor.g + texelColor.r * 0.2)), fld.a);\n  diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114))), diffuseColor.rgb, 0.66) * 0.84;\n' + GRASS_DETAIL);
    };
    V.groundMat = ground.material;

    // ---- geometry helpers ----
    const E = (s, lat) => tr.elev(s) + (tr.banked && lat != null ? tr.bankH(s, lat) : tr.banked ? tr.bankH(s, 0) : 0); // height incl. banking
    V.E = E;
    const ribbon = (s0, s1, step, la, lb, ya, yb, mat, uLen = 20, opts = {}) => {
      // keep winding front-facing from above (left edge must be the smaller offset),
      // otherwise double-sided materials flip the normal and the surface renders black
      const at = (f, x) => (typeof f === 'function' ? f(x) : f);
      if (at(la, s0) > at(lb, s0)) { [la, lb] = [lb, la]; [ya, yb] = [yb, ya]; }
      const pos = [], uv = [], nor = [], idx = [];
      let n = 0;
      for (let s = s0; ; s += step) {
        const ss = Math.min(s, s1);
        const lA = typeof la === 'function' ? la(ss) : la, lB = typeof lb === 'function' ? lb(ss) : lb;
        const A = P(ss, lA), B = P(ss, lB);
        pos.push(A.x, ya + E(ss, lA), A.z, B.x, yb + E(ss, lB), B.z); uv.push(ss / uLen, 0, ss / uLen, 1); nor.push(0, 1, 0, 0, 1, 0);
        if (n > 0) { const i = 2 * n; idx.push(i - 2, i - 1, i, i - 1, i + 1, i); }
        n++;
        if (ss >= s1) break;
      }
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      geo.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
      geo.setIndex(idx);
      const m = new T.Mesh(geo, mat); m.receiveShadow = opts.receive !== false; if (opts.order) m.renderOrder = opts.order; scene.add(m);
      return m;
    };
    const wall = (s0, s1, step, lat, y0, h, mat, uLen) => {
      const pos = [], uv = [], idx = [];
      let n = 0;
      for (let s = s0; ; s += step) {
        const ss = Math.min(s, s1), lw = typeof lat === 'function' ? lat(ss) : lat, A = P(ss, lw);
        const e = E(ss, lw);
        pos.push(A.x, y0 + e, A.z, A.x, y0 + h + e, A.z); uv.push(ss / uLen, 0, ss / uLen, 1);
        if (n > 0) { const i = 2 * n; idx.push(i - 2, i, i - 1, i - 1, i, i + 1); }
        n++;
        if (ss >= s1) break;
      }
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      geo.setIndex(idx); geo.computeVertexNormals();
      const m = new T.Mesh(geo, mat); m.receiveShadow = true; scene.add(m);
      return m;
    };
    const Lm = tr.L, ps = tr.pitSide, pIn = tr.pitIn, pLen = tr.pitLen;
    const m4 = new T.Matrix4(), qn = new T.Quaternion(), v3 = new T.Vector3(), s3 = new T.Vector3(), col = new T.Color();
    const yawQ = (h) => qn.setFromAxisAngle(new T.Vector3(0, 1, 0), -h);
    const lineLat = PW.Drive ? PW.Drive.lineLat : () => 0;

    // ---- run-off: paved strip everywhere, gravel / painted areas at corners ----
    const asph = Gx.asphalt();
    const paveM = new T.MeshStandardMaterial({ map: asph.map, normalMap: asph.normal, roughnessMap: asph.rough, color: 0x87868a, roughness: 1, envMapIntensity: 0.35, side: T.DoubleSide });
    // the sky dome's light is deep blue: in shade, and seen at a low angle, dark asphalt turned navy. Keep only a hint of the blue.
    V.neutralShade = (sh) => sh.fragmentShader.replace('#include <aomap_fragment>', '{ float tL = dot(reflectedLight.indirectDiffuse, vec3(0.3, 0.59, 0.11)); reflectedLight.indirectDiffuse = mix(vec3(tL) * vec3(1.03, 1.0, 0.95), reflectedLight.indirectDiffuse, 0.3);\n  float tS = dot(reflectedLight.indirectSpecular, vec3(0.3, 0.59, 0.11)); reflectedLight.indirectSpecular = mix(vec3(tS), reflectedLight.indirectSpecular, 0.5); }\n#include <aomap_fragment>');
    paveM.onBeforeCompile = (sh) => { sh.fragmentShader = V.neutralShade(sh); };
    ribbon(0, Lm, 6, 8.6, 10.4, 0.03, 0.03, paveM, 14); ribbon(0, Lm, 6, -10.4, -8.6, 0.03, 0.03, paveM, 14);
    const gravelM = new T.MeshStandardMaterial({ map: Gx.gravel(), roughness: 1, side: T.DoubleSide, envMapIntensity: 0.4 });
    const stripeT = Gx.tex(256, 256, (g, w, h) => { // painted run-off, weathered, dusty and streaked with rubber from cars running wide
      const c = ['#2a5594', '#7f8894', '#a51f2b', '#7f8894']; for (let i = 0; i < 4; i++) { g.fillStyle = c[i]; g.fillRect(i * 64, 0, 64, h); }
      for (let i = 0; i < 5000; i++) { g.fillStyle = Gx.rnd() < 0.6 ? `rgba(40,36,32,${Gx.rnd() * 0.25})` : `rgba(220,214,200,${Gx.rnd() * 0.12})`; g.fillRect(Gx.rnd() * w, Gx.rnd() * h, 1 + Gx.rnd() * 3, 1 + Gx.rnd() * 3); }
      for (let i = 0; i < 6; i++) { const x = Gx.rnd() * w; g.strokeStyle = `rgba(10,10,10,${0.12 + Gx.rnd() * 0.2})`; g.lineWidth = 3 + Gx.rnd() * 4; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + 30, h * 0.3, x - 30, h * 0.7, x + (Gx.rnd() - 0.5) * 60, h); g.stroke(); }
    });
    const paintM = new T.MeshStandardMaterial({ map: stripeT, roughness: 0.7, side: T.DoubleSide });
    const turfT = Gx.tex(256, 256, (g, w, h) => { // synthetic turf: tufted fibre rows, sun-faded patches and rubber from cars running wide
      g.fillStyle = '#2d7040'; g.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 4) { g.fillStyle = `rgba(${y % 8 ? '20,60,32' : '70,130,80'},0.18)`; g.fillRect(0, y, w, 2); }
      for (let i = 0; i < 7000; i++) { const l = Gx.rnd(); g.fillStyle = l < 0.45 ? `rgba(18,54,28,${0.25 + Gx.rnd() * 0.3})` : l < 0.9 ? `rgba(86,150,96,${0.2 + Gx.rnd() * 0.3})` : `rgba(160,200,150,${0.15 + Gx.rnd() * 0.2})`; g.fillRect(Gx.rnd() * w, Gx.rnd() * h, 1, 1 + Gx.rnd() * 2); }
      for (let i = 0; i < 5; i++) { const x = Gx.rnd() * w, y = Gx.rnd() * h, r = 20 + Gx.rnd() * 40, gr2 = g.createRadialGradient(x, y, 0, x, y, r); gr2.addColorStop(0, 'rgba(150,170,110,0.16)'); gr2.addColorStop(1, 'rgba(150,170,110,0)'); g.fillStyle = gr2; g.fillRect(x - r, y - r, r * 2, r * 2); }
      for (let i = 0; i < 3; i++) { const x = Gx.rnd() * w; g.strokeStyle = `rgba(14,16,12,${0.1 + Gx.rnd() * 0.15})`; g.lineWidth = 3 + Gx.rnd() * 3; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + 24, h * 0.3, x - 24, h * 0.7, x + (Gx.rnd() - 0.5) * 50, h); g.stroke(); }
    });
    const turfM = new T.MeshStandardMaterial({ map: turfT, normalMap: gr.normal, roughness: 0.9, envMapIntensity: 0.4, side: T.DoubleSide }); // astroturf, a deeper green than the grass
    // mown verges: bands across the track direction, like a freshly cut circuit
    const mowT = Gx.tex(128, 64, (g, w, h) => {
      const a = new T.Color(TH.grass[0]), b = new T.Color(TH.grass[1]);
      [[0, a.clone().multiplyScalar(1.03)], [w / 2, a.clone().lerp(b, 0.55)]].forEach(([x, c]) => { g.fillStyle = '#' + c.getHexString(); g.fillRect(x, 0, w / 2, h); });
      for (let i = 0; i < 2600; i++) { g.fillStyle = Gx.rnd() < 0.5 ? 'rgba(0,0,0,0.10)' : 'rgba(255,255,255,0.07)'; g.fillRect(Gx.rnd() * w, Gx.rnd() * h, 1, 2); }
    });
    const mowM = new T.MeshStandardMaterial({ map: mowT, normalMap: gr.normal, normalScale: new T.Vector2(0.5, 0.5), roughness: 0.95, envMapIntensity: 0.5, side: T.DoubleSide, color: night ? 0x8a9a88 : 0xffffff });
    // verges: mottled, with sun-dried patches, instead of one flat strip of colour
    mowM.onBeforeCompile = (sh) => {
      sh.uniforms.macroMap = { value: macro };
      sh.fragmentShader = sh.fragmentShader.replace('#include <map_pars_fragment>', '#include <map_pars_fragment>\nuniform sampler2D macroMap;')
        .replace('#include <map_fragment>', `#include <map_fragment>
  vec2 vp = vec2(vUv.x * 16.0, vUv.y * 6.8);
  float vm = texture2D(macroMap, vp / vec2(70.0, 30.0)).r, vd = smoothstep(0.6, 0.75, texture2D(macroMap, vp / vec2(23.0, 11.0) + 0.43).r);
  diffuseColor.rgb *= 0.8 + 0.32 * vm;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.4))) * vec3(1.35, 1.2, 0.7), vd * 0.55);
  diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114))), diffuseColor.rgb, 0.66) * 0.84;
  vec2 gWorld = vp; float gMow = 0.0; vec2 mowDir = vec2(1.0, 0.0);` + GRASS_DETAIL);
    };
    ribbon(0, Lm, 4, 10.4, 17.2, 0.02, 0.02, mowM, 16); ribbon(0, Lm, 4, -17.2, -10.4, 0.02, 0.02, mowM, 16); // inside the barriers only, so they never reach a neighbouring stretch of track
    tr.corners.forEach((cn, i) => {
      const out = -Math.sign(cn.dir || 1), slow = cn.minV < 0.55 * tr.vmax, y = 0.036 + (i % 5) * 0.002;
      ribbon(cn.s - 120, cn.s + 80, 4, out > 0 ? 10.2 : -16.2, out > 0 ? 16.2 : -10.2, y, y, slow ? gravelM : paintM, slow ? 12 : 28);
      ribbon(cn.s - 70, cn.s + 40, 4, out > 0 ? -12 : 8.8, out > 0 ? -8.8 : 12, y, y, turfM, 10);
      cn.slow = slow; cn.out = out;
    });

    // ---- racing surface ----
    V.trackMat = new T.MeshStandardMaterial({ map: asph.map, normalMap: asph.normal, roughnessMap: asph.rough, normalScale: new T.Vector2(0.55, 0.55), roughness: 1, side: T.DoubleSide });
    V.trackBase = tod === 'golden' || tod === 'dusk' ? 1.45 : tod === 'night' ? 1 : 1.02; // clean charcoal by day; lifted under a low sun so shaded road isn't black
    V.trackTint = tod === 'day' ? [1.08, 1.0, 0.84] : [1, 1, 1]; // the blue skylight and the grade's saturation turned dark tarmac navy: warm it back to grey
    // Real tarmac is never one flat grey. The shader works in metres along and across the road (the
    // ribbon's uv): broad lighter and darker stretches, the odd strip of fresh black repair, tar-sealed
    // cracks, and dusty, slightly paler edges where the cars don't run.
    V.trackMat.onBeforeCompile = (sh) => {
      sh.uniforms.trkMacro = { value: macro };
      sh.fragmentShader = sh.fragmentShader.replace('#include <map_pars_fragment>', `#include <map_pars_fragment>
uniform sampler2D trkMacro;
float trkH(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
float trkBox(float x, float a, float b) { return smoothstep(a - 0.06, a + 0.06, x) * (1.0 - smoothstep(b - 0.06, b + 0.06, x)); }`)
        .replace('#include <map_fragment>', `#include <map_fragment>
  vec2 tp = vec2(vUv.x * 14.0, vUv.y * 14.4 - 7.2);
  float tMac = texture2D(trkMacro, tp / vec2(240.0, 120.0)).r, tMac2 = texture2D(trkMacro, tp / vec2(37.0, 19.0) + 0.37).r;
  float cell = floor(tp.x / 43.0), cx = tp.x - cell * 43.0, h1 = trkH(cell), h2 = trkH(cell + 7.1), h3 = trkH(cell + 3.3);
  float tPatch = h1 > 0.55 ? trkBox(cx, 3.0 + h2 * 10.0, 14.0 + h2 * 10.0 + h3 * 16.0) * trkBox(tp.y, -7.3 + h3 * 7.0, -7.3 + h3 * 7.0 + 2.6 + h2 * 5.0) : 0.0;
  float tCrack = 1.0 - smoothstep(0.0, 0.006, abs(texture2D(trkMacro, tp / vec2(11.0, 8.0) + 0.61).r - 0.55));
  tCrack *= step(0.66, texture2D(trkMacro, tp / vec2(90.0, 37.0) + 0.21).r) * (1.0 - tPatch);
  float tEdge = smoothstep(4.6, 7.0, abs(tp.y));
  diffuseColor.rgb *= (0.8 + 0.34 * tMac + 0.14 * (tMac2 - 0.5)) * mix(1.0, 0.78, tPatch) * mix(1.0, 0.62, tCrack);
  diffuseColor.rgb *= mix(vec3(1.02, 1.0, 0.96), vec3(1.2, 1.15, 1.05), tEdge * 0.75);`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor *= mix(1.0, 0.8, max(tPatch, tCrack));');
      sh.fragmentShader = V.neutralShade(sh);
    };
    ribbon(0, Lm, 3, -7.2, 7.2, 0.05, 0.05, V.trackMat, 14);
    // banked bends: an embankment from the outside barrier back down to the ground
    if (tr.banked) {
      let i = 0;
      while (i < tr.K) {
        if (tr.bankTan[i] <= 0) { i++; continue; }
        const i0 = i; while (i < tr.K && tr.bankTan[i] > 0) i++;
        const s0 = i0 * tr.ds, s1 = i * tr.ds, side = tr.bankAt((s0 + s1) / 2).side || 1;
        ribbon(s0, s1, 3, side * 16.2, side * 52, 0.02, 0.02, turfM, 10);
        ribbon(s0, s1, 3, side * 10.2, side * 16.2, 0.03, 0.03, paveM, 14);
      }
    }
    const rubM = new T.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.2, depthWrite: false, side: T.DoubleSide });
    ribbon(0, Lm, 4, (s) => lineLat(tr, s) - 1.3, (s) => lineLat(tr, s) + 1.3, 0.056, 0.056, rubM, 20, { receive: false, order: 1 });
    // skid marks: rubber laid in streaks with feathered edges, not solid black strips
    const skidA = Gx.tex(256, 32, (g, w, h) => {
      g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 900; i++) { const y = 4 + Gx.rnd() * (h - 8), e = 1 - Math.abs(y / h - 0.5) * 2, v = (60 + Gx.rnd() * 195) * e | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(Gx.rnd() * w, y, 6 + Gx.rnd() * 60, 1 + Gx.rnd()); }
    }, { srgb: false });
    const skidM = new T.MeshBasicMaterial({ color: 0x000000, alphaMap: skidA, transparent: true, opacity: 0.55, depthWrite: false, side: T.DoubleSide });
    for (let i = 0; i < tr.K; i += 12) {
      if (tr.v[(i + 10) % tr.K] < tr.v[i] - 1.5) {
        for (let k = 0; k < 3; k++) {
          const s = i * tr.ds + rnd() * 20, off = (rnd() - 0.5) * 2.2, len = 15 + rnd() * 35;
          [-0.8, 0.8].forEach((wd) => ribbon(s, s + len, 3, (x) => lineLat(tr, x) + off + wd - 0.11, (x) => lineLat(tr, x) + off + wd + 0.11, 0.057, 0.057, skidM, 20, { receive: false, order: 2 }));
        }
      }
    }
    const lineM = new T.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.6, side: T.DoubleSide });
    ribbon(0, Lm, 6, 6.95, 7.2, 0.058, 0.058, lineM); ribbon(0, Lm, 6, -7.2, -6.95, 0.058, 0.058, lineM);
    // kerbs: painted blocks, scuffed and smeared with rubber where the cars ride them, with the ribs moulded in
    const kerbT = Gx.tex(256, 64, (g, w, h) => {
      g.fillStyle = '#c8141a'; g.fillRect(0, 0, w / 2, h); g.fillStyle = '#ecebe6'; g.fillRect(w / 2, 0, w / 2, h);
      const cleanK = !PW.Settings || PW.Settings.get('cleanLook') !== false; // clean look: bright paint, light scuffs only
      if (cleanK) { g.fillStyle = '#e0141c'; g.fillRect(0, 0, w / 2, h); g.fillStyle = '#f7f7f4'; g.fillRect(w / 2, 0, w / 2, h); }
      for (let i = 0; i < (cleanK ? 260 : 1400); i++) { const a = Gx.rnd() * (cleanK ? 0.1 : 0.22); g.fillStyle = `rgba(30,26,22,${a})`; g.fillRect(Gx.rnd() * w, Gx.rnd() * h, 1 + Gx.rnd() * 3, 1 + Gx.rnd() * 2); }
      for (let i = 0; i < (cleanK ? 5 : 26); i++) { const y = Gx.rnd() * h; g.strokeStyle = `rgba(12,12,12,${0.15 + Gx.rnd() * 0.3})`; g.lineWidth = 2 + Gx.rnd() * 5; g.beginPath(); g.moveTo(Gx.rnd() * w, y); g.lineTo(Gx.rnd() * w, y + (Gx.rnd() - 0.5) * 14); g.stroke(); }
      const e = g.createLinearGradient(0, 0, 0, h); e.addColorStop(0, 'rgba(40,36,30,0.35)'); e.addColorStop(0.15, 'rgba(0,0,0,0)'); e.addColorStop(0.85, 'rgba(0,0,0,0)'); e.addColorStop(1, 'rgba(40,36,30,0.35)'); g.fillStyle = e; g.fillRect(0, 0, w, h);
    });
    const kerbN = Gx.tex(64, 8, (g, w, h) => { for (let x = 0; x < w; x++) { const d = Math.sin((x / w) * Math.PI * 8); g.fillStyle = `rgb(${128 + d * 90 | 0},128,255)`; g.fillRect(x, 0, 1, h); } }, { srgb: false });
    const kerbM = new T.MeshStandardMaterial({ map: kerbT, normalMap: kerbN, normalScale: new T.Vector2(0.6, 0.6), roughness: 0.6, envMapIntensity: 0.6, side: T.DoubleSide });
    let i0 = -1;
    for (let i = 0; i <= tr.K; i++) {
      const on = i < tr.K && Math.abs(tr.kap[i]) > 1 / 150;
      if (on && i0 < 0) i0 = i;
      if (!on && i0 >= 0) {
        const s0 = i0 * tr.ds - 15, s1 = i * tr.ds + 15;
        ribbon(s0, s1, 1.5, 7.2, 8.8, 0.06, 0.14, kerbM, 3); ribbon(s0, s1, 1.5, -8.8, -7.2, 0.14, 0.06, kerbM, 3);
        i0 = -1;
      }
    }

    // ---- driver aids (driver mode) ----
    if (race.cfg.drive) {
      if (race.cfg.assist !== 'off' && (!PW.Settings || PW.Settings.get('racingLine'))) {
        // a dashed braking guide on the racing line: green where you're on the power, yellow as the
        // braking point comes up, red while you should be braking. Bright enough to read at night.
        const pos = [], cols = [], idx = [];
        const lin = (h) => new T.Color(h).convertSRGBToLinear(); // the output pass re-encodes to sRGB
        const cB = lin(0xff2a1f), cY = lin(0xffc81f), cG = lin(0x22e05a);
        const L = tr.L, DASH = 3.4, GAP = 3.6, HW = 0.42;
        const dvAt = (s) => { const k = Math.floor(PW.mod(s, L) / tr.ds) % tr.K; return tr.v[(k + 12) % tr.K] - tr.v[k]; };
        let n = 0;
        for (let s = 0; s < L - DASH; s += DASH + GAP) {
          const dv = dvAt(s + DASH / 2), c = (dv < -1.5 ? cB : dv < -0.3 ? cY : cG), k = 1; // full-strength colour (over 1 would clip to a pale tint)
          for (const q of [s, s + DASH / 2, s + DASH]) {
            const ll = lineLat(tr, q), A = P(q, ll - HW), B = P(q, ll + HW), y = E(q, ll) + 0.07;
            pos.push(A.x, y, A.z, B.x, y, B.z); cols.push(c.r * k, c.g * k, c.b * k, c.r * k, c.g * k, c.b * k);
          }
          const j = n * 6; idx.push(j, j + 1, j + 2, j + 1, j + 3, j + 2, j + 2, j + 3, j + 4, j + 3, j + 5, j + 4);
          n++;
        }
        const g2 = new T.BufferGeometry();
        g2.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g2.setAttribute('color', new T.Float32BufferAttribute(cols, 3)); g2.setIndex(idx);
        const lm = new T.Mesh(g2, new T.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.92, side: T.DoubleSide, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
        lm.renderOrder = 3; lm.frustumCulled = false; scene.add(lm);
      }
      // braking marker boards for every race are built in trackfx.js
    }

    // ---- start line, grid, gantry with working lights ----
    const chk = Gx.tex(64, 16, (g) => { for (let x = 0; x < 16; x++) for (let y = 0; y < 4; y++) { g.fillStyle = (x + y) % 2 ? '#111' : '#f4f4f4'; g.fillRect(x * 4, y * 4, 4, 4); } }, { repeat: false });
    const st = new T.Mesh(new T.PlaneGeometry(1.6, 14.4), new T.MeshStandardMaterial({ map: chk, roughness: 0.7 }));
    const p0 = P(0, 0); st.position.set(p0.x, 0.062, p0.z); st.rotation.set(-Math.PI / 2, 0, -p0.h); scene.add(st);
    for (let gi = 0; gi < race.cars.length; gi++) {
      const q = P(-(gi * 8 + 4) - 2.6, gi % 2 ? 2.6 : -2.6);
      const m = new T.Mesh(new T.PlaneGeometry(0.25, 2.4), lineM); m.position.set(q.x, 0.062, q.z); m.rotation.set(-Math.PI / 2, 0, -q.h); scene.add(m);
    }
    const steel = new T.MeshStandardMaterial({ color: 0x3a3f47, metalness: 0.7, roughness: 0.35 });
    const gant = new T.Group(); const gq = P(18, 0); gant.position.set(gq.x, 0, gq.z); gant.rotation.y = -gq.h; scene.add(gant);
    [-10, 10].forEach((z) => { const pl = new T.Mesh(new T.BoxGeometry(0.6, 8, 0.6), steel); pl.position.set(0, 4, z); pl.castShadow = true; gant.add(pl); });
    const beam = new T.Mesh(new T.BoxGeometry(1.2, 1.4, 20.6), steel); beam.position.set(0, 7.6, 0); beam.castShadow = true; gant.add(beam);
    const sponsor = Gx.tex(512, 64, (g) => { g.fillStyle = '#e10600'; g.fillRect(0, 0, 512, 64); g.fillStyle = '#fff'; g.font = '900 italic 44px Titillium Web, Arial'; g.textAlign = 'center'; g.fillText('PITWALL  GRAND PRIX', 256, 48); }, { repeat: false });
    const sp = new T.Mesh(new T.PlaneGeometry(20, 1.3), new T.MeshStandardMaterial({ map: sponsor, roughness: 0.5 }));
    sp.position.set(-0.61, 7.6, 0); sp.rotation.y = -Math.PI / 2; gant.add(sp);
    V.startLights = [];
    for (let k = 0; k < 5; k++) {
      const pod = new T.Mesh(new T.BoxGeometry(0.5, 1.5, 0.75), new T.MeshStandardMaterial({ color: 0x0a0b0d, roughness: 0.5 }));
      pod.position.set(-0.65, 6.2, (k - 2) * 1.0); gant.add(pod);
      const lm = new T.MeshBasicMaterial({ color: 0x1a0202 });
      [0.3, -0.3].forEach((y) => { const l = new T.Mesh(new T.CircleGeometry(0.2, 16), lm); l.position.set(-0.91, 6.2 + y, (k - 2) * 1.0); l.rotation.y = -Math.PI / 2; gant.add(l); });
      V.startLights.push(lm);
    }

    // ---- pit lane, pit building ----
    const ramp = (s) => { const into = s - (pIn - 60); return Math.min(1, into / 60, (pLen + 120 - into) / 60); };
    V.pitLat = 22;
    ribbon(pIn - 60, pIn + pLen + 60, 3, (s) => ps * (22 * ramp(s) - 4), (s) => ps * (22 * ramp(s) + 4), 0.045, 0.045, new T.MeshStandardMaterial({ map: asph.map, normalMap: asph.normal, color: 0xb0b4ba, roughness: 0.9, side: T.DoubleSide }), 14);
    ribbon(pIn - 20, pIn + pLen + 20, 4, ps * 25.8, ps * 26.1, 0.05, 0.05, lineM);
    const concrete = new T.MeshStandardMaterial({ color: 0xc4c8ce, roughness: 0.85, side: T.DoubleSide });
    wall(pIn + 10, pIn + pLen - 10, 4, ps * 14.5, 0, 1.1, concrete, 10);
    const nG = PW.TEAMS.length, gW = (pLen * 0.62) / nG;
    const glass = new T.MeshStandardMaterial({ color: 0x1a2a3a, metalness: 0.95, roughness: 0.05 });
    const facade = new T.MeshStandardMaterial({ color: 0xdfe3e8, roughness: 0.5 });
    const pitT = Gx.tex(256, 256, (g, w, h) => {
      g.fillStyle = '#d9dde2'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#1c2430'; for (let y of [28, 98]) g.fillRect(0, y, w, 46); // two floors of tinted glass
      g.fillStyle = 'rgba(120,170,210,0.35)'; for (let y of [28, 98]) g.fillRect(0, y, w, 8);
      g.strokeStyle = '#9aa1aa'; g.lineWidth = 3; for (let x = 0; x <= w; x += 32) { g.beginPath(); g.moveTo(x, 20); g.lineTo(x, 152); g.stroke(); }
      g.fillStyle = '#b8bec6'; g.fillRect(0, 150, w, 6); g.fillRect(0, 0, w, 6);
      g.fillStyle = '#2a2f36'; g.fillRect(0, 170, w, h - 170); // garage level: shutters
      g.strokeStyle = '#3a4048'; g.lineWidth = 2; for (let y = 174; y < h; y += 7) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    });
    pitT.repeat.set(Math.max(1, Math.round(pLen * 0.72 / Math.max(4, Math.ceil(pLen * 0.72 / 9)) / 9)), 1);
    const pitFacade = new T.MeshStandardMaterial({ map: pitT, roughness: 0.55, emissive: lit ? 0xffe6c0 : 0x000000, emissiveMap: pitT, emissiveIntensity: lit ? 0.25 : 0 });
    // Pit building in short sections that follow the pit straight's curve (one long
    // box would swing its ends into the track on a curved straight). Sections that
    // would sit near any other part of the circuit are left out.
    const clearOf = (x, z, need) => {
      for (let k = 0; k < tr.K; k += 3) { const dx = tr.x[k] - cx - x, dz = tr.y[k] - cy - z; if (dx * dx + dz * dz < need * need) return false; }
      return true;
    };
    const bLen = pLen * 0.72, nSeg = Math.max(4, Math.ceil(bLen / 9)), segL = bLen / nSeg, s0b = pIn + pLen * 0.14;
    const segGeo = [new T.BoxGeometry(segL * 1.12, 9, 16), new T.BoxGeometry(segL * 1.12, 4.5, 15), new T.BoxGeometry(segL * 1.16, 0.5, 18)];
    const built = new Set();
    // the building's sections are instanced: three draw calls however long the pit straight is
    const pitSeg = [[segGeo[0], [pitFacade, pitFacade, facade, facade, pitFacade, pitFacade]], [segGeo[1], glass], [segGeo[2], facade]].map(([g, m], j) => { const im = new T.InstancedMesh(g, m, nSeg); im.count = 0; im.castShadow = j < 2; im.receiveShadow = j === 0; return im; });
    const pitIM = (geo, mat) => { const im = new T.InstancedMesh(geo, mat, nSeg * 3); im.count = 0; return im; };
    const pitX = {
      canopy: pitIM(new T.BoxGeometry(1, 1, 1), new T.MeshStandardMaterial({ color: 0xdfe3e8, roughness: 0.4, metalness: 0.3 })),
      strut: pitIM(new T.BoxGeometry(1, 1, 1), steel),
      rail: pitIM(new T.BoxGeometry(1, 1, 1), new T.MeshStandardMaterial({ color: 0xa9cfe0, transparent: true, opacity: 0.3, roughness: 0.05, metalness: 0.3, depthWrite: false })),
      fin: pitIM(new T.BoxGeometry(1, 1, 1), new T.MeshStandardMaterial({ color: 0xf2f4f6, roughness: 0.5 })),
      plant: pitIM(new T.BoxGeometry(1, 1, 1), new T.MeshStandardMaterial({ color: 0x8e949b, roughness: 0.7, metalness: 0.4 })),
    };
    pitX.all = Object.values(pitX);
    for (let i = 0; i < nSeg; i++) {
      const pb = P(s0b + (i + 0.5) * segL, ps * 40);
      if (!clearOf(pb.x, pb.z, 31)) continue;
      built.add(i);
      [4.5, 11.2, 13.7].forEach((y, j) => { m4.compose(v3.set(pb.x, y, pb.z), yawQ(pb.h), s3.set(1, 1, 1)); pitSeg[j].setMatrixAt(pitSeg[j].count++, m4); });
      // canopy over the garage fronts, a glass balustrade on the terrace, fins on the glazed floor, roof plant
      const sc = s0b + (i + 0.5) * segL, put = (im, lat, y, sx, sy, sz, dx = 0) => { const q = P(sc + dx, ps * lat); m4.compose(v3.set(q.x, y, q.z), yawQ(q.h), s3.set(sx, sy, sz)); im.setMatrixAt(im.count++, m4); };
      put(pitX.canopy, 30.4, 7.6, segL * 1.12, 0.35, 3.4);
      put(pitX.strut, 29.0, 7.0, segL * 1.12, 0.12, 0.12);
      put(pitX.rail, 32.15, 9.55, segL * 1.12, 1.1, 0.06);
      for (const dx of [-segL / 3, 0, segL / 3]) put(pitX.fin, 32.4, 11.2, 0.25, 4.5, 0.6, dx);
      if (i % 2 === 0) put(pitX.plant, 44 + (i % 3) * 2, 14.6, 3 + (i % 4), 1.4, 2.6, (i % 5 - 2) * 1.2);
    }
    pitSeg.forEach((im) => { im.instanceMatrix.needsUpdate = true; scene.add(im); });
    pitX.all.forEach((im) => { im.instanceMatrix.needsUpdate = true; im.castShadow = true; scene.add(im); });
    for (let gi = 0; gi < nG; gi++) {
      const s = pIn + tr.boxOffset(gi), q = P(s, ps * 31.9);
      const tm = PW.TEAMS[gi], seg = Math.floor((s - s0b) / segL);
      const onBuilding = seg >= 0 && seg < nSeg && built.has(seg); // only where that stretch of pit building was built
      // open garage: back wall in team colours, strip lights, tyre racks and a car-shaped silhouette
      const inT = Gx.tex(256, 128, (g, w, h) => {
        g.fillStyle = '#16191e'; g.fillRect(0, 0, w, h);
        g.fillStyle = tm.color; g.globalAlpha = 0.55; g.fillRect(0, 34, w, 40); g.globalAlpha = 1;
        g.fillStyle = '#0d0f12'; g.fillRect(0, 74, w, h - 74);
        g.fillStyle = '#fff8ea'; for (let x = 18; x < w; x += 56) g.fillRect(x, 8, 34, 4);
        g.fillStyle = '#050607'; for (const x of [10, w - 44]) for (let y = 78; y < 122; y += 11) g.fillRect(x, y, 34, 9);
        g.fillStyle = '#2a2e34'; g.beginPath(); g.moveTo(w * 0.28, 118); g.lineTo(w * 0.32, 104); g.lineTo(w * 0.62, 100); g.lineTo(w * 0.74, 110); g.lineTo(w * 0.74, 118); g.fill();
        g.fillStyle = '#ffffff'; g.globalAlpha = 0.85; g.font = '900 italic 22px Titillium Web, Arial'; g.textAlign = 'center'; g.fillText(tm.name.toUpperCase(), w / 2, 62); g.globalAlpha = 1;
      }, { repeat: false });
      const door = new T.Mesh(new T.PlaneGeometry(gW - 1.2, 5.2), new T.MeshStandardMaterial({ map: inT, emissive: 0xffffff, emissiveMap: inT, emissiveIntensity: lit ? 0.55 : 0.18, roughness: 0.9, envMapIntensity: 0.05, side: T.DoubleSide }));
      door.position.set(q.x, 2.7, q.z); door.rotation.y = -q.h; if (onBuilding) scene.add(door); // flat on the facade, facing the pit lane
      const signT = Gx.tex(256, 32, (g, w, h) => { g.fillStyle = tm.color; g.fillRect(0, 0, w, h); g.fillStyle = (tm.accent && tm.accent !== tm.color) ? tm.accent : '#111'; g.fillRect(0, h - 5, w, 5); g.font = '900 italic 22px Titillium Web, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = new T.Color(tm.color).getHSL({}).l > 0.6 ? '#111' : '#fff'; g.fillText(tm.name.toUpperCase(), w / 2, h / 2 - 2); }, { repeat: false });
      const band = new T.Mesh(new T.PlaneGeometry(gW - 0.4, 1.1), new T.MeshStandardMaterial({ map: signT, emissive: 0xffffff, emissiveMap: signT, emissiveIntensity: lit ? 0.6 : 0.08, roughness: 0.5, envMapIntensity: 0.4, side: T.DoubleSide }));
      band.position.set(q.x, 6.4, q.z); band.rotation.y = door.rotation.y; if (onBuilding) scene.add(band);
      const bx = P(s, ps * 24);
      const box = new T.Mesh(new T.PlaneGeometry(gW * 0.6, 4), new T.MeshStandardMaterial({ color: PW.TEAMS[gi].color, roughness: 0.6, transparent: true, opacity: 0.35 }));
      box.position.set(bx.x, 0.06, bx.z); box.rotation.set(-Math.PI / 2, 0, -bx.h); scene.add(box);
    }

    // ---- barriers with ads + catch fences, tyre walls ----
    const adT = Gx.tex(1024, 64, (g, w, h) => {
      const ads = [['PITWALL', '#e10600', '#fff'], ['VELOCE OIL', '#0b1b3a', '#ffd23f'], ['NOVA TELECOM', '#ffffff', '#3b6bff'], ['APEX TYRES', '#ffd23f', '#111'], ['KESTREL AIR', '#123b2a', '#fff'], ['ORBIT WATCHES', '#111', '#f2f2f2']];
      const sw = w / ads.length;
      ads.forEach(([t, bg, fg], i) => { g.fillStyle = bg; g.fillRect(i * sw, 0, sw, h); g.fillStyle = fg; g.font = '900 italic 34px Titillium Web, Arial'; g.textAlign = 'center'; g.fillText(t, i * sw + sw / 2, 45); });
    });
    const adR = adT.clone(); adR.needsUpdate = true; adR.repeat.x = -1; // seen from the back face, so mirror it back
    const adMat = (side) => { const t = side === T.BackSide ? adR : adT; return new T.MeshStandardMaterial({ map: t, roughness: 0.55, side, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: lit ? 0.45 : 0.04 }); };
    const backF = new T.MeshStandardMaterial({ color: 0xa6abb2, roughness: 0.9 });
    const backB = new T.MeshStandardMaterial({ color: 0xa6abb2, roughness: 0.9, side: T.BackSide });
    const fenceT = Gx.tex(64, 64, (g) => {
      g.clearRect(0, 0, 64, 64); g.strokeStyle = 'rgba(200,205,210,0.95)'; g.lineWidth = !PW.Settings || PW.Settings.get('cleanLook') !== false ? 1.1 : 2; // clean look: a fine mesh that fades out at range instead of a grey wall
      g.beginPath(); g.moveTo(0, 0); g.lineTo(64, 64); g.moveTo(64, 0); g.lineTo(0, 64); g.stroke();
    });
    const fenceM = new T.MeshStandardMaterial({ map: fenceT, transparent: true, alphaTest: 0.35, side: T.DoubleSide, metalness: 0.6, roughness: 0.4 });
    const barrier = (s0, s1, lat0) => {
      const lat = (q) => (E(q) > 0.4 ? Math.sign(lat0) * 9.6 : lat0); // on the bridge the wall is the deck edge
      // ads face the racing surface; the far side of the wall is plain concrete
      const faceIsBack = lat0 > 0;
      wall(s0, s1, 5, lat, 0, 1.2, adMat(faceIsBack ? T.BackSide : T.FrontSide), 120);
      wall(s0, s1, 5, lat, 0, 1.2, faceIsBack ? backF : backB, 120);
      const fence = wall(s0, s1, 5, (q) => lat(q) + Math.sign(lat0) * 0.3, 1.2, 3.2, fenceM, 1.6);
      const fu = fence.geometry.attributes.uv; for (let i = 0; i < fu.count; i++) fu.setY(i, fu.getY(i) * 2); fu.needsUpdate = true;
    };
    if (tr.bridgeS != null) { // concrete deck, sides and pillars under the elevated section
      const sb = tr.bridgeS, sp = tr.bridgeSpan * 0.75, deckM = new T.MeshStandardMaterial({ color: 0x9da3ab, roughness: 0.85, side: T.DoubleSide });
      ribbon(sb - sp, sb + sp, 3, -9.8, 9.8, -1.0, -1.0, deckM, 10);
      wall(sb - sp, sb + sp, 3, 9.8, -1.0, 1.0, deckM, 10); wall(sb - sp, sb + sp, 3, -9.8, -1.0, 1.0, deckM, 10);
      const bannerT = Gx.tex(512, 64, (g) => { g.fillStyle = '#e10600'; g.fillRect(0, 0, 512, 64); g.fillStyle = '#fff'; g.font = '900 italic 40px Titillium Web, Arial'; g.textAlign = 'center'; g.fillText('PITWALL  ·  CROSSOVER', 256, 46); }, { repeat: false });
      [-1, 1].forEach((side) => { const q = P(sb, side * 9.9), bm = new T.Mesh(new T.PlaneGeometry(26, 1.6), new T.MeshStandardMaterial({ map: bannerT, side: T.DoubleSide })); bm.position.set(q.x, E(sb) - 1.6, q.z); bm.rotation.y = -q.h; scene.add(bm); });
      for (const off of [-26, 26, -60, 60]) for (const lat of [-6, 6]) {
        const s = sb + off, hgt = E(s) - 1.0; if (hgt < 1) continue;
        const q = P(s, lat), pil = new T.Mesh(new T.BoxGeometry(1.4, hgt, 1.4), deckM); pil.position.set(q.x, hgt / 2, q.z); pil.castShadow = true; scene.add(pil);
      }
    }
    barrier(0, Lm, -ps * 17);
    barrier(pIn + pLen + 70, Lm + pIn - 70, ps * 17);
    const postN = Math.floor(Lm / 8);
    const posts = new T.InstancedMesh(new T.CylinderGeometry(0.06, 0.06, 4.4, 5), steel, postN * 2);
    let pn = 0;
    for (let i = 0; i < postN; i++) {
      const s = i * 8;
      [-ps * 17.3, ps * 17.3].forEach((lat) => {
        if (lat === ps * 17.3 && PW.mod(s - (pIn - 70), Lm) < pLen + 140) return;
        if (E(s) > 0.4) return;
        const q = P(s, lat); m4.compose(v3.set(q.x, 2.2, q.z), qn.identity(), s3.set(1, 1, 1)); posts.setMatrixAt(pn++, m4);
      });
    }
    posts.count = pn; scene.add(posts);
    const tw = new T.InstancedMesh(new T.CylinderGeometry(0.33, 0.33, 0.26, 8), // thousands of tyres in the walls: 8 sides is plenty
      new T.MeshStandardMaterial({ roughness: 0.85 }), 6000);
    let tn = 0;
    for (const cn of tr.corners) {
      if (!cn.slow) continue;
      for (let s = cn.s - 70; s < cn.s + 60 && tn < 5990; s += 0.66) {
        for (let row = 0; row < 3; row++) {
          const q = P(s, cn.out * 16.4); m4.compose(v3.set(q.x, 0.13 + row * 0.27, q.z), qn.identity(), s3.set(1, 1, 1));
          tw.setMatrixAt(tn, m4); tw.setColorAt(tn, col.set(row === 1 ? (Math.floor(s / 2) % 2 ? 0xd8141a : 0xf0f0f0) : 0x141414)); tn++;
        }
      }
    }
    tw.count = tn; scene.add(tw); // knee-high: not worth a second pass for shadows

    // ---- grandstands ----
    const CLEAN_S = !PW.Settings || PW.Settings.get('cleanLook') !== false; // clean look: bright seat blocks, pale concrete, no grime
    const crowdT = Gx.tex(512, 256, (g, w, h) => {
      g.fillStyle = '#20242c'; g.fillRect(0, 0, w, h);
      const cs = ['#e10600', '#ffd23f', '#f2f2f2', '#19d3c5', '#ff7a1a', '#3b6bff', '#b06bff', '#2ecc71'];
      for (let y = 4; y < h; y += 9) for (let x = 2; x < w; x += 6) {
        if (rnd() < 0.88) { g.fillStyle = cs[(rnd() * cs.length) | 0]; g.fillRect(x, y, 4, 5); g.fillStyle = rnd() < 0.5 ? '#f4c7a1' : '#8a5a3c'; g.fillRect(x + 0.5, y - 3, 3, 3); }
      }
    });
    crowdT.repeat.set(4, 1);
    // Grandstands: a raked bowl of seats filled with fans, concrete side walls following the rake, a back
    // wall, an advertising wall at the front with a railing, and a cantilevered roof hung from tall back
    // columns by tie rods, with a sponsor fascia along its front edge.
    const seatT = Gx.tex(1024, 512, (g, w, h) => {
      const rows = 16, rh = h / rows, plain = ['#1d1f24', '#2b3140', '#cfcfca', '#3c4658', '#4a5260', '#242a36', '#5e6878', '#6b3530', '#2d4466', '#3a3f47', '#1d1f24', '#454b55'], teamC = PW.TEAMS.map((t) => t.color);
      const skin = ['#f1c9a5', '#e0ac85', '#b9805a', '#8a5a3c', '#5e3c28'], seats = CLEAN_S ? ['#2f74e0', '#2f74e0', '#f1f2f4', '#e23a3a'] : ['#2a5594', '#2a5594', '#2f4a78', '#2a5594'];
      const blockFan = Array.from({ length: w / 128 + 1 }, () => (rnd() < 0.5 ? teamC[(rnd() * teamC.length) | 0] : null)); // fans of a team sit together
      for (let r = 0; r < rows; r++) {
        const y0 = r * rh, block = seats[r % 4 === 3 ? 2 : (r / 4 | 0) % 2 ? 0 : 3];
        g.fillStyle = CLEAN_S ? '#9a9ea6' : '#5d6168'; g.fillRect(0, y0, w, rh); // concrete tread
        g.fillStyle = block; g.fillRect(0, y0 + rh * 0.35, w, rh * 0.45); // seat backs
        g.fillStyle = CLEAN_S ? 'rgba(0,0,0,0.18)' : 'rgba(0,0,0,0.35)'; g.fillRect(0, y0 + rh * 0.8, w, rh * 0.2); // shadow of the row in front
        for (let x = 2; x < w; x += 9) {
          if (x % 128 < 14) continue; // aisle
          if (rnd() > 0.86) continue; // an empty seat
          const fan = blockFan[(x / 128) | 0], sc = fan && rnd() < 0.72 ? fan : plain[(rnd() * plain.length) | 0], up = rnd() < 0.05;
          g.fillStyle = sc; g.fillRect(x, y0 + rh * 0.3, 7, rh * 0.5);
          if (up) { g.fillRect(x - 1, y0 + rh * 0.02, 2, rh * 0.35); g.fillRect(x + 6, y0 + rh * 0.02, 2, rh * 0.35); }
          g.fillStyle = skin[(rnd() * skin.length) | 0]; g.beginPath(); g.arc(x + 3.5, y0 + rh * 0.2, 3.2, 0, 7); g.fill();
          if (rnd() < 0.25) { g.fillStyle = rnd() < 0.5 ? '#111' : sc; g.fillRect(x + 0.5, y0 + rh * 0.08, 6, 2.5); } // caps
        }
      }
      for (let x = 0; x < w; x += 128) { g.fillStyle = '#8d9198'; g.fillRect(x, 0, 14, h); g.fillStyle = 'rgba(0,0,0,0.25)'; for (let y = 0; y < h; y += rh / 2) g.fillRect(x, y, 14, 2); g.fillStyle = '#c9ccd1'; g.fillRect(x, 0, 2, h); g.fillRect(x + 12, 0, 2, h); }
    });
    { const g = seatT.canvas.getContext('2d'), sh = g.createLinearGradient(0, 0, 0, 512); sh.addColorStop(0, CLEAN_S ? 'rgba(0,0,0,0.22)' : 'rgba(0,0,0,0.5)'); sh.addColorStop(0.55, CLEAN_S ? 'rgba(0,0,0,0.04)' : 'rgba(0,0,0,0.12)'); sh.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = sh; g.fillRect(0, 0, 1024, 512); seatT.needsUpdate = true; } // the back rows sit in the roof's shade
    seatT.anisotropy = 8;
    const seatM = new T.MeshStandardMaterial({ map: seatT, roughness: 0.9, envMapIntensity: 0.4, side: T.DoubleSide });
    const panelT = Gx.tex(256, 256, (g, w, h) => { // precast concrete panels with joints and rain streaks
      g.fillStyle = '#b9bcc0'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 3000; i++) { const v = 150 + rnd() * 60 | 0; g.fillStyle = `rgba(${v},${v},${v - 4},0.25)`; g.fillRect(rnd() * w, rnd() * h, 2, 2); }
      if (CLEAN_S) { g.fillStyle = '#d4d7db'; g.fillRect(0, 0, w, h); }
      for (let i = 0; i < (CLEAN_S ? 0 : 40); i++) { const x = rnd() * w; g.fillStyle = 'rgba(70,72,74,0.12)'; g.fillRect(x, 0, 2 + rnd() * 4, 40 + rnd() * 160); }
      g.fillStyle = '#8b8f94'; g.fillRect(0, 0, w, 3); g.fillRect(0, h / 2, w, 3); g.fillRect(0, 0, 3, h); g.fillRect(w / 2, 0, 3, h);
    });
    const panelM = new T.MeshStandardMaterial({ map: panelT, roughness: 0.9, envMapIntensity: 0.4, side: T.DoubleSide });
    const roofM = new T.MeshStandardMaterial({ color: 0xe8ebef, roughness: 0.5, metalness: 0.2, side: T.DoubleSide });
    const fasciaT = Gx.tex(1024, 64, (g, w, h) => { g.fillStyle = '#16181c'; g.fillRect(0, 0, w, h); g.font = '900 italic 40px Titillium Web, Arial'; g.textBaseline = 'middle'; g.textAlign = 'center'; [['PITWALL', '#e10600'], ['GRAND PRIX', '#ffffff'], ['VELOCE OIL', '#ffd23f'], ['NOVA TELECOM', '#3b6bff']].forEach(([t, c], i) => { g.fillStyle = c; g.fillText(t, w * (i + 0.5) / 4, h / 2 + 2); }); });
    const fasciaM = new T.MeshStandardMaterial({ map: fasciaT, roughness: 0.5, emissive: 0xffffff, emissiveMap: fasciaT, emissiveIntensity: lit ? 0.5 : 0.05 });
    const railM = new T.MeshStandardMaterial({ color: 0x9aa4b0, metalness: 0.8, roughness: 0.3 });
    const glassRail = new T.MeshStandardMaterial({ color: 0x9fc3d6, transparent: true, opacity: 0.25, roughness: 0.05, metalness: 0.3, side: T.DoubleSide, depthWrite: false });
    const mergeG = (parts) => { // [geometry, matrix] pairs → one geometry (keeps uvs when every part has them)
      const gs = parts.map(([g, mx]) => { const n = g.index ? g.toNonIndexed() : g.clone(); n.applyMatrix4(mx); return n; }), withUv = gs.every((g) => g.attributes.uv);
      const cnt = gs.reduce((a, g) => a + g.attributes.position.count, 0), out = new T.BufferGeometry(), P3 = new Float32Array(cnt * 3), N3 = new Float32Array(cnt * 3), U2 = withUv ? new Float32Array(cnt * 2) : null;
      let o = 0; for (const g of gs) { P3.set(g.attributes.position.array, o * 3); N3.set(g.attributes.normal.array, o * 3); if (U2) U2.set(g.attributes.uv.array, o * 2); o += g.attributes.position.count; }
      out.setAttribute('position', new T.BufferAttribute(P3, 3)); out.setAttribute('normal', new T.BufferAttribute(N3, 3)); if (U2) out.setAttribute('uv', new T.BufferAttribute(U2, 2)); return out;
    };
    const RAKE_D = 16, RAKE_Y0 = 1.8, RAKE_Y1 = 10.6;
    const rakeGeo = (len) => { // the seating surface as one sloped quad, uv in metres-ish (≈50 m of seats per texture)
      const g = new T.BufferGeometry(), x = len / 2;
      g.setAttribute('position', new T.Float32BufferAttribute([-x, RAKE_Y0, 0, x, RAKE_Y0, 0, -x, RAKE_Y1, RAKE_D, x, RAKE_Y1, RAKE_D], 3));
      g.setAttribute('uv', new T.Float32BufferAttribute([0, 0, len / 50, 0, 0, 1, len / 50, 1], 2));
      g.setIndex([0, 2, 1, 1, 2, 3]); g.computeVertexNormals(); return g;
    };
    const sideShape = new T.Shape([new T.Vector2(-0.4, 0), new T.Vector2(-0.4, RAKE_Y0 + 1.1), new T.Vector2(RAKE_D, RAKE_Y1 + 1.1), new T.Vector2(RAKE_D + 0.5, RAKE_Y1 + 1.1), new T.Vector2(RAKE_D + 0.5, 0)]);
    const sideGeo = new T.ExtrudeGeometry(sideShape, { depth: 0.35, bevelEnabled: false }).rotateY(-Math.PI / 2); // shape x → +z (away), y up
    { const uv = sideGeo.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) / 8, uv.getY(k) / 8); }
    const stands = [pIn + 60, pIn + 180, pIn + 300, pIn + 420].map((s) => [s, -ps * 33]);
    tr.zones.forEach((z) => stands.push([z.s0 + 120, ps * 33]));
    tr.corners.filter((c) => c.slow).slice(0, 3).forEach((c) => stands.push([c.s, c.out * 35]));
    const upY = new T.Vector3(0, 1, 0), tmpS = new T.Vector3();
    V.standList = []; V.RAKE = { d: RAKE_D, y0: RAKE_Y0, y1: RAKE_Y1 }; // for the crowd effects (racefx)
    stands.forEach(([s, lat]) => {
      const q = P(s, lat), away = Math.sign(lat);
      // longest stand (110 → 40 m) whose whole footprint stays 20 m clear of the circuit
      const fits = (L) => { for (let x = -L / 2; x <= L / 2 + 0.1; x += L / 6) for (const z of [0, 8, 16]) { tmpS.set(x, 0, away * z).applyAxisAngle(upY, -q.h); if (!clearOf(q.x + tmpS.x, q.z + tmpS.z, 20)) return false; } return true; };
      const len = [110, 80, 60, 40].find(fits);
      if (!len) return;
      const g = new T.Group(); g.position.set(q.x, 0, q.z); g.rotation.y = -q.h; scene.add(g);
      const gi = new T.Group(); gi.scale.z = away; g.add(gi); // built with +z pointing away from the track
      V.standList.push({ gi, len, s });
      const add = (geo, mat, x, y, z, shadow = true) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = shadow; m.receiveShadow = true; gi.add(m); return m; };
      add(rakeGeo(len), seatM, 0, 0, 0, false).castShadow = true;
      // front wall with the ads, a handrail and glass in front of the first row
      const fw = add(new T.BoxGeometry(len, RAKE_Y0, 0.4), new T.MeshStandardMaterial({ map: (() => { const t = adT.clone(); t.needsUpdate = true; t.repeat.set(len / 60, 1); return t; })(), roughness: 0.6 }), 0, RAKE_Y0 / 2, -0.2);
      void fw;
      add(new T.BoxGeometry(len, 1.0, 0.02), glassRail, 0, RAKE_Y0 + 0.5, -0.05, false);
      add(new T.BoxGeometry(len, 0.06, 0.06), railM, 0, RAKE_Y0 + 1.02, -0.05, false);
      // side walls stepping up with the rake, and the back wall
      const sides = mergeG([-1, 1].map((sd) => [sideGeo, new T.Matrix4().makeTranslation(sd * (len / 2 + 0.175) + 0.175, 0, 0)]));
      add(sides, panelM, 0, 0, 0);
      const back = add(new T.BoxGeometry(len + 0.7, RAKE_Y1 + 1.1, 0.4), panelM, 0, (RAKE_Y1 + 1.1) / 2, RAKE_D + 0.3);
      back.geometry.attributes.uv.array.forEach((v, k, a) => { a[k] = v * (k % 2 ? 2 : len / 8); });
      // cantilevered roof: columns behind the stand, tie rods to the front edge, a sponsor fascia
      const roofY = RAKE_Y1 + 5.2, roofD = RAKE_D + 4;
      const roof = add(new T.BoxGeometry(len + 3, 0.35, roofD), roofM, 0, roofY, RAKE_D - roofD / 2 + 1.2);
      roof.rotation.x = 0.06; // rises towards the track
      add(new T.BoxGeometry(len + 3, 1.3, 0.25), fasciaM, 0, roofY + (roofD / 2) * 0.06 - 0.2, RAKE_D - roofD + 1.2, false);
      const nCol = Math.max(2, Math.round(len / 18)), colH = roofY + 4, steelParts = [];
      for (let k = 0; k < nCol; k++) {
        const x = (k / (nCol - 1) - 0.5) * (len - 4);
        steelParts.push([new T.BoxGeometry(0.7, colH, 0.7), new T.Matrix4().makeTranslation(x, colH / 2, RAKE_D + 1.2)]);
        const a = new T.Vector3(x, colH - 0.3, RAKE_D + 1.2), b = new T.Vector3(x, roofY + (roofD / 2) * 0.06 + 0.1, RAKE_D - roofD + 1.6), d = b.clone().sub(a);
        steelParts.push([new T.CylinderGeometry(0.07, 0.07, d.length(), 6), new T.Matrix4().compose(a.clone().addScaledVector(d, 0.5), new T.Quaternion().setFromUnitVectors(upY, d.clone().normalize()), new T.Vector3(1, 1, 1))]);
      }
      add(mergeG(steelParts), steel, 0, 0, 0); // every column and tie rod in one draw call
    });

    // ---- bridge over the main straight ----
    if (tr.zones[0]) {
      const q = P(tr.zones[0].s0 + tr.zones[0].len * 0.55, 0);
      const br = new T.Group(); br.position.set(q.x, 0, q.z); br.rotation.y = -q.h; scene.add(br);
      const deck = new T.Mesh(new T.BoxGeometry(3, 1.6, 40), facade); deck.position.y = 8; deck.castShadow = true; br.add(deck);
      const brT = Gx.tex(512, 64, (g) => { g.fillStyle = '#0b1b3a'; g.fillRect(0, 0, 512, 64); g.fillStyle = '#ffd23f'; g.font = '900 italic 42px Titillium Web, Arial'; g.textAlign = 'center'; g.fillText('VELOCE OIL', 256, 47); }, { repeat: false });
      [-1, 1].forEach((sd) => {
        const pnl = new T.Mesh(new T.PlaneGeometry(36, 1.5), new T.MeshStandardMaterial({ map: brT, emissive: 0xffffff, emissiveMap: brT, emissiveIntensity: lit ? 0.5 : 0.03 }));
        pnl.position.set(sd * 1.52, 8, 0); pnl.rotation.y = (sd * Math.PI) / 2; br.add(pnl);
      });
      [-19, 19].forEach((z) => { const t = new T.Mesh(new T.BoxGeometry(3, 8, 3), facade); t.position.set(0, 4, z); t.castShadow = true; br.add(t); });
    }

    // ---- floodlight towers, marshal posts ----
    const poleN = Math.floor(Lm / 110);
    const poleI = new T.InstancedMesh(new T.CylinderGeometry(0.3, 0.4, 24, 6), steel, poleN);
    const headI = new T.InstancedMesh(new T.BoxGeometry(3.2, 1.2, 1.4), new T.MeshBasicMaterial({ color: lit ? new T.Color(14, 13, 11) : new T.Color(0x50555e) }), poleN);
    for (let i = 0; i < poleN; i++) {
      const q = P(i * 110, (i % 2 ? 1 : -1) * 22);
      m4.compose(v3.set(q.x, 12, q.z), qn.identity(), s3.set(1, 1, 1)); poleI.setMatrixAt(i, m4);
      m4.compose(v3.set(q.x, 24, q.z), yawQ(q.h), s3.set(1, 1, 1)); headI.setMatrixAt(i, m4);
    }
    scene.add(poleI); scene.add(headI);
    V.flood = lit ? Array.from({ length: poleN }, (_, i) => ({ s: i * 110, side: i % 2 ? 1 : -1 })) : [];
    // wet-road reflections: glowing streaks lying on the tarmac, stretched from each light towards the camera
    const glintT = Gx.soft('rgba(255,255,255,1)', 'rgba(255,255,255,0)');
    V.glints = [];
    for (let i = 0; i < 44; i++) {
      const gm = new T.Mesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: glintT, transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false }));
      gm.visible = false; gm.renderOrder = 3; scene.add(gm); V.glints.push(gm);
    }
    const mpI = new T.InstancedMesh(new T.BoxGeometry(2, 2.4, 2), new T.MeshStandardMaterial({ color: 0xff7a1a, roughness: 0.6 }), 64);
    let mn = 0;
    for (let s = 200; s < Lm && mn < 64; s += 380) { const q = P(s, (mn % 2 ? 1 : -1) * 19.5); m4.compose(v3.set(q.x, 1.2, q.z), yawQ(q.h), s3.set(1, 1, 1)); mpI.setMatrixAt(mn++, m4); }
    mpI.count = mn; scene.add(mpI);

    // ---- scenery (kept off the circuit with an occupancy grid) ----
    const occ = new Set(), cell = 30;
    for (let i = 0; i < tr.K; i += 4) {
      const q = P(i * tr.ds, 0), gx = Math.floor(q.x / cell), gz = Math.floor(q.z / cell);
      for (let a = -3; a <= 3; a++) for (let c = -3; c <= 3; c++) occ.add((gx + a) + ',' + (gz + c));
    }
    const free = (x, z) => !occ.has(Math.floor(x / cell) + ',' + Math.floor(z / cell));
    const near = new Set(); // cells within ~20 m of the racing line, never to be built on
    for (let i = 0; i < tr.K; i += 2) { const q = P(i * tr.ds, 0); for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) near.add((Math.floor(q.x / 12) + a) + ',' + (Math.floor(q.z / 12) + c)); }
    const clearOfFast = (x, z) => !near.has(Math.floor(x / 12) + ',' + Math.floor(z / 12));
    const seaZ = b.maxy - cy + 260;

    const treeN = 1400, pine = TH.trees === 'pine';
    const foliage = (c) => c.lerp(c.clone().convertSRGBToLinear(), 0.7); // hex colours are linear here: pull them most of the way to their real tone
    const lumpy = (g, amt) => { // push each vertex in or out by smooth noise: a natural, irregular canopy
      const p = g.attributes.position, v = new T.Vector3();
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = 1 + amt * (Math.sin(v.x * 1.7) * Math.cos(v.y * 1.3) + Math.sin(v.z * 2.1 + v.y) * 0.6); v.multiplyScalar(k); p.setXYZ(i, v.x, v.y, v.z); }
      if (g.index) g.computeVertexNormals();
      else { const nn = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); nn[i * 3] = v.x; nn[i * 3 + 1] = v.y; nn[i * 3 + 2] = v.z; } g.setAttribute('normal', new T.BufferAttribute(nn, 3)); } // smooth, like a sphere
      return g;
    };
    // clean look: crisp, faceted crowns (a few low-poly balls bunched together, or stacked cones) with flat
    // shading, so each facet catches the sun as one clean tone, in place of a smooth blob covered in noise
    const CLEAN = V.cleanShapes = !PW.Settings || PW.Settings.get('cleanLook') !== false;
    const bunch = (parts) => { // merge non-indexed pieces into one geometry
      const gs = parts.map((g) => (g.index ? g.toNonIndexed() : g)), n = gs.reduce((a, g) => a + g.attributes.position.count, 0), P = new Float32Array(n * 3);
      let o = 0; for (const g of gs) { P.set(g.attributes.position.array, o); o += g.attributes.position.array.length; }
      const out = new T.BufferGeometry(); out.setAttribute('position', new T.BufferAttribute(P, 3)); out.computeVertexNormals(); return out;
    };
    const crown = (det, r) => bunch([
      new T.IcosahedronGeometry(r, det).scale(1, 0.9, 1),
      new T.IcosahedronGeometry(r * 0.72, det).translate(r * 0.62, -r * 0.28, r * 0.2),
      new T.IcosahedronGeometry(r * 0.66, det).translate(-r * 0.5, -r * 0.34, -r * 0.35),
      new T.IcosahedronGeometry(r * 0.58, det).translate(r * 0.05, r * 0.55, -r * 0.1),
    ]);
    const tiers = (r, h, seg) => bunch([ // a pine as three stacked cones, each overlapping the one below
      new T.ConeGeometry(r, h * 0.55, seg).translate(0, -h * 0.22, 0),
      new T.ConeGeometry(r * 0.78, h * 0.45, seg).translate(0, h * 0.08, 0),
      new T.ConeGeometry(r * 0.52, h * 0.38, seg).translate(0, h * 0.33, 0),
    ]);
    const leafG = CLEAN ? (pine ? tiers(3.8, 12, 7) : crown(V.quality === 'low' || V.Q.cheap ? 0 : 1, 3.5)) // Low and Medium: 80 faces a crown in place of 320 (1,400 trees)
      : pine ? lumpy(new T.ConeGeometry(3.6, 12, 12, 3), 0.08) : lumpy(new T.IcosahedronGeometry(4.2, 2), 0.16); // trees stand ≥ 90 m off the track: 180 faces is plenty
    const leafM = new T.MeshStandardMaterial({ roughness: 0.9, flatShading: CLEAN, envMapIntensity: 0.5 });
    // canopies: clumps of leaves instead of a smooth blob. Noise on the crown's own position darkens the
    // gaps between clumps and bends the normals so each clump catches the sun; the underside sits in
    // shade.
    V.WIND = V.WIND || { uWindT: { value: 0 }, uWind: { value: 0.5 } };
    const leafShade = (freq) => (sh) => {
      // wind: canopies sway, more at the top, each tree on its own phase (uniforms driven by trackfx.js)
      sh.uniforms.uWindT = V.WIND.uWindT; sh.uniforms.uWind = V.WIND.uWind;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLeafP;\nuniform float uWindT; uniform float uWind;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
  vLeafP = position;
  #ifdef USE_INSTANCING
  vec2 wIp = vec2(instanceMatrix[3][0], instanceMatrix[3][2]);
  #else
  vec2 wIp = vec2(0.0);
  #endif
  float wPh = uWindT * 1.3 + wIp.x * 0.05 + wIp.y * 0.043;
  float wAmt = uWind * max(0.0, position.y + 2.0) * 0.045;
  transformed.x += sin(wPh) * wAmt + sin(wPh * 2.7 + position.x) * wAmt * 0.3;
  transformed.z += cos(wPh * 0.8 + 1.1) * wAmt * 0.6;`);
      if (CLEAN) { // a simple light-to-dark fall from crown to underside, nothing else
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLeafP;')
          .replace('#include <color_fragment>', `#include <color_fragment>
  float under = smoothstep(-1.0, 0.9, normalize(vLeafP).y);
  diffuseColor.rgb *= 0.62 + 0.5 * under;`);
        return;
      }
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vLeafP;
float lfH(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float lfN(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(lfH(i), lfH(i + vec3(1,0,0)), f.x), mix(lfH(i + vec3(0,1,0)), lfH(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(lfH(i + vec3(0,0,1)), lfH(i + vec3(1,0,1)), f.x), mix(lfH(i + vec3(0,1,1)), lfH(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
  vec3 lp = vLeafP * ${freq.toFixed(2)};
  #ifdef LEAF_FULL
  float clump = lfN(lp) * 0.65 + lfN(lp * 2.7 + 7.1) * 0.35, fine = lfN(lp * 9.0);
  #else
  float clump = lfN(lp), fine = 0.5;
  #endif
  float lfShade = smoothstep(0.22, 0.75, clump);
  float under = smoothstep(-0.9, 0.7, normalize(vLeafP).y);
  diffuseColor.rgb *= (0.42 + 0.7 * lfShade) * (0.55 + 0.45 * under) * (0.88 + 0.24 * fine);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.9, 1.0, 0.82), 1.0 - lfShade);`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  #ifdef LEAF_FULL
  vec3 lq = vLeafP * ${(freq * 1.35).toFixed(2)};
  vec3 lbend = vec3(lfN(lq) - 0.5, lfN(lq + 3.3) - 0.5, lfN(lq + 6.6) - 0.5);
  normal = normalize(normal + lbend * 1.1);
  #endif`);
      if (V.Q && !V.Q.cheap && V.quality !== 'low') sh.fragmentShader = '#define LEAF_FULL\n' + sh.fragmentShader;
    };
    leafM.onBeforeCompile = leafShade(0.95); leafM.customProgramCacheKey = () => 'leaf0.95' + V.quality + CLEAN;
    const tl = new T.InstancedMesh(leafG, leafM, treeN), tk = new T.InstancedMesh(new T.CylinderGeometry(0.35, 0.55, 4, 5, 1, true), new T.MeshStandardMaterial({ color: 0x4a3426, roughness: 1 }), treeN);
    const tl2 = pine ? new T.InstancedMesh(CLEAN ? new T.ConeGeometry(2.2, 6, 7).translate(0, 1.5, 0) : new T.ConeGeometry(2.8, 8, 8), leafM, treeN) : null;
    tl.castShadow = false; // far from the track, so their shadows never reach it: skip the shadow pass
    let n = 0, tries = 0;
    while (n < treeN && tries < 40000) {
      tries++;
      const x = (rnd() - 0.5) * (gw - 600), z = (rnd() - 0.5) * (gh - 600);
      if (!free(x, z) || (TH.sea && z > seaZ - 40)) continue;
      const k = 0.7 + rnd() * 1.0, hs = k * (0.85 + rnd() * 0.4), c = TH.leaf[(rnd() * TH.leaf.length) | 0];
      if (pine) {
        m4.compose(v3.set(x, 6 * hs + 3, z), qn.identity(), s3.set(k, hs, k)); tl.setMatrixAt(n, m4);
        m4.compose(v3.set(x, 12 * hs + 3, z), qn.identity(), s3.set(k, hs, k)); tl2.setMatrixAt(n, m4); tl2.setColorAt(n, foliage(col.set(c).offsetHSL(0, 0, 0.03)));
      } else {
        m4.compose(v3.set(x, 5.5 * hs + 2, z), qn.setFromEuler(new T.Euler(rnd(), rnd() * 6, 0)), s3.set(k * 1.1, hs * 0.95, k)); tl.setMatrixAt(n, m4);
      }
      tl.setColorAt(n, foliage(col.set(c).offsetHSL((rnd() - 0.5) * 0.03, 0, (rnd() - 0.5) * 0.08)));
      m4.compose(v3.set(x, 2 * hs, z), qn.identity(), s3.set(k, hs, k)); tk.setMatrixAt(n, m4);
      n++;
    }
    tl.count = tk.count = n;
    if (tl2) { tl2.count = n; scene.add(tl2); }
    scene.add(tl); scene.add(tk);

    const hillM = new T.MeshStandardMaterial({ color: night ? 0x0c1322 : TH.hills, roughness: 1, flatShading: true, envMapIntensity: 0.35 });
    const snowM = new T.MeshStandardMaterial({ color: night ? 0x5a6478 : 0xf4f7fb, roughness: 0.7, flatShading: true });
    // hills in two ranges round the venue. The near range rolls, with darker forest on its lower slopes and
    // rock or meadow higher up; behind it a taller, paler range fades into the haze, which gives the
    // horizon depth. Snow on the high tops in mountain venues; both dip to nothing towards the sea.
    {
      void snowM;
      const forestT = Gx.noiseTex(256, 6, 5, 4127);
      const ridgeRange = (R0, depth, peak, seed, far) => {
        const AS = far ? 320 : 384, RS = far ? 6 : 10, r = PW.rng(seed), ph = Array.from({ length: 7 }, () => r() * 6.283);
        const ridge = (a) => {
          let h = 0.55 + 0.25 * Math.sin(a * 3 + ph[0]) + 0.14 * Math.sin(a * 7 + ph[1]) + 0.07 * Math.sin(a * 17 + ph[2]) + 0.04 * Math.sin(a * 41 + ph[3])
            + 0.03 * Math.sin(a * 89 + ph[4]) + 0.015 * Math.sin(a * 173 + ph[5]);
          if (far) h = h * 0.75 + 0.25 * Math.abs(Math.sin(a * 5 + ph[6])); // sharper peaks on the far range
          if (TH.sea) h *= PW.clamp((0.25 - Math.sin(a)) / 0.5, 0, 1);
          return Math.max(0, h);
        };
        const pos = [], colA = [], idx = [];
        const base = new T.Color(night ? 0x0c1322 : TH.hills).convertSRGBToLinear();
        const top = base.clone().lerp(new T.Color(night ? 0x1a2236 : 0x7f93a8).convertSRGBToLinear(), 0.3);
        const hazeC = new T.Color(night ? 0x0e1832 : L.hor).convertSRGBToLinear().lerp(new T.Color(TH.hills).convertSRGBToLinear(), 0.35).multiplyScalar(0.8), snowC = new T.Color(night ? 0x5a6478 : 0xf4f7fb).convertSRGBToLinear(), cc = new T.Color();
        for (let i = 0; i <= AS; i++) {
          const a = (i / AS) * Math.PI * 2, rh = ridge(a);
          for (let j = 0; j <= RS; j++) {
            const f = j / RS, rr = R0 + f * depth, prof = Math.sin(Math.PI * Math.min(1, f * 1.15)) ** 0.8; // rises from the plain to a crest, then away
            const gully = Math.sin(a * 61 + f * 7 + ph[4]) * Math.sin(a * 23 - f * 5) * 0.06; // valleys running down the slopes
            const y = peak * rh * prof * (1 + gully) - 12 + Math.sin(a * 23 + f * 9) * 18 * prof;
            pos.push(Math.cos(a) * rr, y, Math.sin(a) * rr);
            const hn = PW.clamp(y / (peak * 0.9), 0, 1);
            cc.copy(base).lerp(top, hn * 0.8).multiplyScalar(night ? 1 : 0.6);
            if (TH.snow && hn > (far ? 0.5 : 0.62)) cc.lerp(snowC, PW.clamp((hn - (far ? 0.5 : 0.62)) / 0.12, 0, 1));
            if (far && !night) cc.lerp(hazeC, 0.32 + 0.18 * (1 - hn)); // aerial perspective: distant, paler and bluer
            colA.push(cc.r, cc.g, cc.b);
            if (i < AS && j < RS) { const q = i * (RS + 1) + j, w = q + RS + 1; idx.push(q, q + 1, w, q + 1, w + 1, w); }
          }
        }
        const hg = new T.BufferGeometry();
        hg.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); hg.setAttribute('color', new T.Float32BufferAttribute(colA, 3));
        hg.setIndex(idx); hg.computeVertexNormals();
        const m = far ? new T.MeshStandardMaterial({ roughness: 1, envMapIntensity: 0.35 }) : hillM;
        m.vertexColors = true; m.flatShading = false; m.color.set(0xffffff); m.side = T.DoubleSide;
        m.onBeforeCompile = (sh) => {
          sh.uniforms.forestMap = { value: forestT }; sh.uniforms.hPeak = { value: peak }; sh.uniforms.hFar = { value: far ? 1 : 0 };
          sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vHillP;')
            .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vHillP = position;')
            .replace('#include <fog_vertex>', '#include <fog_vertex>\n#ifdef USE_FOG\n  fogDepth *= ' + (far ? '0.42' : '0.34') + ';\n#endif'); // distant, but still visible through the haze
          sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vHillP; uniform sampler2D forestMap; uniform float hPeak, hFar;')
            .replace('#include <color_fragment>', `#include <color_fragment>
  float hh = clamp(vHillP.y / (hPeak * 0.9), 0.0, 1.0);
  float fo = texture2D(forestMap, vHillP.xz / 1400.0).r * 0.7 + texture2D(forestMap, vHillP.xz / 330.0 + 0.4).r * 0.3;
  float forest = smoothstep(0.42, 0.56, fo) * (1.0 - smoothstep(0.45, 0.75, hh)) * (1.0 - hFar * 0.6);
  diffuseColor.rgb *= mix(1.0, ${night ? '0.8' : '0.55'}, forest);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.8, 0.95, 0.75), forest * 0.6);
  float rock = smoothstep(0.55, 0.85, hh) * smoothstep(0.5, 0.65, texture2D(forestMap, vHillP.xz / 260.0 + 0.7).r) * (1.0 - hFar * 0.5);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.33))) * 1.15, rock * 0.5);`);
        };
        m.customProgramCacheKey = () => 'hill' + (far ? 'far' : 'near') + (night ? 'n' : 'd'); // same code, different numbers
        const mesh = new T.Mesh(hg, m); mesh.renderOrder = far ? -2 : -1; scene.add(mesh);
      };
      const R0 = Math.max(gw, gh) * 0.55, peak = TH.snow ? 900 : 300;
      ridgeRange(R0 + 1300, 2600, peak * (TH.snow ? 1.55 : 1.35), 9001, true);
      ridgeRange(R0, 1500, peak, 4242, false);
    }

    V.water = null;
    if (TH.sea) {
      const wn = Gx.noise(256, 8, 4, 77);
      const wNorm = Gx.tex(256, 256, (g) => {
        const img = g.createImageData(256, 256), d = img.data;
        for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
          const i = y * 256 + x, l = wn[y * 256 + ((x + 255) % 256)], r = wn[y * 256 + ((x + 1) % 256)], u = wn[((y + 255) % 256) * 256 + x], dd = wn[((y + 1) % 256) * 256 + x];
          const nx = (l - r) * 3, ny = (u - dd) * 3, len = Math.hypot(nx, ny, 1);
          d[i * 4] = ((nx / len) * 0.5 + 0.5) * 255; d[i * 4 + 1] = ((ny / len) * 0.5 + 0.5) * 255; d[i * 4 + 2] = ((1 / len) * 0.5 + 0.5) * 255; d[i * 4 + 3] = 255;
        }
        g.putImageData(img, 0, 0);
      }, { srgb: false });
      wNorm.repeat.set(60, 30);
      const water = new T.Mesh(new T.PlaneGeometry(gw * 2, 6000), new T.MeshStandardMaterial({ color: night ? 0x031524 : 0x0e4f73, roughness: 0.08, metalness: 0.2, normalMap: wNorm, normalScale: new T.Vector2(0.35, 0.35) }));
      water.rotation.x = -Math.PI / 2; water.position.set(0, 0.08, seaZ + 3000); scene.add(water);
      V.water = wNorm;
      const sand = new T.Mesh(new T.PlaneGeometry(gw * 2, 60), new T.MeshStandardMaterial({ color: 0xd9c89a, roughness: 1 }));
      sand.rotation.x = -Math.PI / 2; sand.position.set(0, 0.07, seaZ - 20); scene.add(sand);
    }
    if (TH.city) {
      // City skyline: three kinds of facade (glass curtain wall, concrete offices, flats with balconies),
      // mapped in world metres so every building has real-sized floors and windows. Some have a narrower
      // setback storey on top and plant on the roof. At night a random share of windows is lit.
      const facade = (draw) => {
        const mk = (lit2) => Gx.tex(256, 256, (g, w, h) => draw(g, w, h, lit2), { srgb: true });
        return [mk(false), mk(true)];
      };
      const winLit = (g, x, y, ww, hh, lit2) => { if (!lit2) { g.fillStyle = '#000'; g.fillRect(x, y, ww, hh); return; } const on = rnd() < 0.45; g.fillStyle = on ? (rnd() < 0.7 ? '#ffd9a0' : '#cfe4ff') : '#000'; g.fillRect(x, y, ww, hh); };
      const styles = [
        facade((g, w, h, L) => { // glass curtain wall: 4 floors x 4 bays per tile, spandrel bands, mullions, sky reflections
          if (L) { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); for (let f = 0; f < 4; f++) for (let b = 0; b < 8; b++) winLit(g, b * 32 + 2, f * 64 + 10, 28, 50, true); return; }
          for (let f = 0; f < 4; f++) { const gr = g.createLinearGradient(0, f * 64, 0, f * 64 + 64); gr.addColorStop(0, '#7f97ad'); gr.addColorStop(0.6, '#3d5266'); gr.addColorStop(1, '#2c3a49'); g.fillStyle = gr; g.fillRect(0, f * 64, w, 64); g.fillStyle = '#5b6672'; g.fillRect(0, f * 64, w, 9); }
          g.fillStyle = '#9aa4ae'; for (let x = 0; x < w; x += 32) g.fillRect(x, 0, 2, h);
        }),
        facade((g, w, h, L) => { // concrete offices: punched windows with sills
          g.fillStyle = L ? '#000' : '#c9c6bf'; g.fillRect(0, 0, w, h);
          if (!L) for (let i = 0; i < 1500; i++) { g.fillStyle = `rgba(90,88,84,${rnd() * 0.15})`; g.fillRect(rnd() * w, rnd() * h, 2, 2); }
          for (let f = 0; f < 4; f++) for (let b = 0; b < 4; b++) { const x = b * 64 + 12, y = f * 64 + 14; if (L) winLit(g, x, y, 40, 34, true); else { g.fillStyle = '#26303a'; g.fillRect(x, y, 40, 34); g.fillStyle = 'rgba(160,190,215,0.35)'; g.fillRect(x, y, 40, 8); g.fillStyle = '#e4e1da'; g.fillRect(x - 3, y + 34, 46, 4); } }
        }),
        facade((g, w, h, L) => { // flats: warm render, balcony slabs and railings, French windows
          g.fillStyle = L ? '#000' : ['#d8c3a5', '#e6d8c2', '#c99a7a'][(rnd() * 3) | 0]; g.fillRect(0, 0, w, h);
          for (let f = 0; f < 4; f++) for (let b = 0; b < 4; b++) {
            const x = b * 64 + 14, y = f * 64 + 12;
            if (L) { winLit(g, x, y, 36, 42, true); continue; }
            g.fillStyle = '#2b3036'; g.fillRect(x, y, 36, 42); g.fillStyle = '#efefec'; g.fillRect(x - 6, y + 42, 48, 5);
            g.strokeStyle = '#555b62'; g.lineWidth = 1.5; for (let k = 0; k <= 8; k++) { g.beginPath(); g.moveTo(x - 6 + k * 6, y + 30); g.lineTo(x - 6 + k * 6, y + 42); g.stroke(); }
            g.fillStyle = '#555b62'; g.fillRect(x - 6, y + 29, 48, 2);
          }
        }),
      ];
      const bShader = (sh) => {
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBw; varying vec3 vBn;')
          .replace('#include <begin_vertex>', `#include <begin_vertex>
#ifdef USE_INSTANCING
  vBw = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
#else
  vBw = (modelMatrix * vec4(transformed, 1.0)).xyz;
#endif
  vBn = normal;`);
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vBw; varying vec3 vBn;')
          .replace('#include <map_fragment>', `vec2 buv = (abs(vBn.x) > 0.5 ? vec2(vBw.z, vBw.y) : vec2(vBw.x, vBw.y)) / vec2(14.0, 14.0);
  vec4 texelColor = mapTexelToLinear(texture2D(map, buv));
  float roofTop = step(0.5, vBn.y);
  diffuseColor.rgb *= mix(texelColor.rgb, vec3(0.3, 0.31, 0.33), roofTop);`)
          .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= emissiveMapTexelToLinear(texture2D(emissiveMap, buv)).rgb * (1.0 - roofTop);');
      };
      const R0c = Math.max(gw, gh) * 0.55;
      const city = styles.map(([day, night2]) => {
        const m = new T.MeshStandardMaterial({ map: day, emissive: 0xffffff, emissiveMap: night2, emissiveIntensity: lit ? 1.3 : 0, roughness: 0.45, metalness: 0.15, envMapIntensity: 0.6 });
        m.onBeforeCompile = bShader;
        const im = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), m, 200); im.count = 0; return im;
      });
      if (V.cleanShapes) { // clean look: matt, pale facades rather than dark mirrors
        city.forEach((im) => { im.material.envMapIntensity = 0.35; im.material.metalness = 0.05; im.material.color.setScalar(1.15); });
        city[0].material.roughness = 0.35;
      } else { city[0].material.metalness = 0.5; city[0].material.roughness = 0.15; } // the glass towers mirror the sky
      const plant = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), new T.MeshStandardMaterial({ color: 0x7d838a, roughness: 0.7, metalness: 0.3 }), 300); plant.count = 0;
      const putB = (im, x, y, z, sx, sy, sz, c) => { m4.compose(v3.set(x, y, z), qn.identity(), s3.set(sx, sy, sz)); im.setMatrixAt(im.count, m4); im.setColorAt(im.count, c); im.count++; };
      let made = 0;
      for (let i = 0; i < 2000 && made < 200; i++) {
        const x = (rnd() - 0.5) * gw * 0.9, z = -(R0c * 0.55 + rnd() * 900);
        if (!free(x, z)) continue;
        const tall = rnd() ** 2, st = tall > 0.35 ? 0 : (rnd() < 0.5 ? 1 : 2), im = city[st];
        if (im.count >= 198) continue;
        const h = st === 0 ? 50 + tall * 150 : st === 1 ? 20 + rnd() * 45 : 14 + rnd() * 28, w = 18 + rnd() * 30, d = w * (0.7 + rnd() * 0.6);
        const c = col.setHSL(0.08 + rnd() * 0.5, 0.06, 0.82 + rnd() * 0.18).clone();
        putB(im, x, h / 2, z, w, h, d, c);
        if (st === 0 && rnd() < 0.6) { const h2 = 8 + rnd() * 24; putB(im, x, h + h2 / 2, z, w * 0.65, h2, d * 0.65, c); } // setback crown
        const pc = 1 + (rnd() * 3 | 0);
        for (let k = 0; k < pc && plant.count < 300; k++) { m4.compose(v3.set(x + (rnd() - 0.5) * w * 0.5, h + 1.2, z + (rnd() - 0.5) * d * 0.5), qn.identity(), s3.set(3 + rnd() * 4, 2.4, 3 + rnd() * 4)); plant.setMatrixAt(plant.count++, m4); }
        made++;
      }
      city.forEach((im) => { im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; scene.add(im); });
      scene.add(plant);
    }
    if (TH.torii) {
      const red = new T.MeshStandardMaterial({ color: 0xd0261b, roughness: 0.5 });
      const q = P(Lm * 0.5, -ps * 60), g = new T.Group(); g.position.set(q.x, 0, q.z); g.rotation.y = -q.h; scene.add(g);
      [-6, 6].forEach((z) => { const pl = new T.Mesh(new T.CylinderGeometry(0.6, 0.7, 14, 12), red); pl.position.set(0, 7, z); pl.castShadow = true; g.add(pl); });
      const top = new T.Mesh(new T.BoxGeometry(1.6, 1.2, 19), new T.MeshStandardMaterial({ color: 0x1a1a1a })); top.position.y = 14.4; g.add(top);
      const top2 = new T.Mesh(new T.BoxGeometry(1.2, 0.8, 15), red); top2.position.y = 12; g.add(top2);
    }

    // ---- more of a race weekend round the circuit: paddock, spectator banks, big screens, tents, farmland ----
    {
      const spots = (n, gen, need, tries = 400) => { const out = []; for (let t = 0; t < tries && out.length < n; t++) { const c = gen(); if (c && clearOf(c.x, c.z, need)) out.push(c); } return out; };
      const yawM = (x, y, z, h, sx, sy, sz) => m4.compose(v3.set(x, y, z), yawQ(h), s3.set(sx, sy, sz));
      // paddock: rows of team motorhomes behind the pit building, in team colours
      // two-storey hospitality units: tinted glazing, a glass door, chrome trim and roof line (tinted per team)
      const homeT = Gx.tex(256, 128, (g, w, h) => {
        g.fillStyle = '#f4f4f4'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#1a222c'; g.fillRect(6, 14, w - 12, 40); g.fillRect(6, 70, w - 12, 34);
        g.fillStyle = 'rgba(150,190,220,0.35)'; g.fillRect(6, 14, w - 12, 6); g.fillRect(6, 70, w - 12, 5);
        g.fillStyle = '#c9ced5'; for (let x = 6; x < w; x += 31) { g.fillRect(x, 14, 3, 40); g.fillRect(x, 70, 3, 34); }
        g.fillStyle = '#0e1318'; g.fillRect(w * 0.44, 70, w * 0.12, 58); // door
        g.fillStyle = '#9aa1aa'; g.fillRect(0, 60, w, 4); g.fillRect(0, 0, w, 6); g.fillRect(0, h - 6, w, 6);
      });
      const homes = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), new T.MeshStandardMaterial({ map: homeT, roughness: 0.4, metalness: 0.15 }), 60);
      const awn = new T.InstancedMesh(new T.BoxGeometry(1, 0.15, 1), new T.MeshStandardMaterial({ color: 0xf2f2f2, roughness: 0.6 }), 60);
      let hn = 0;
      for (let i = 0; i < 30 && hn < 60; i++) for (const row of [66, 86]) {
        const sq = pIn + pLen * 0.12 + i * 16; if (sq > pIn + pLen * 0.9) break;
        const q = P(sq, ps * row); if (!clearOf(q.x, q.z, 28)) continue;
        yawM(q.x, 3, q.z, q.h, 13, 6, 6.5); homes.setMatrixAt(hn, m4); homes.setColorAt(hn, col.set(PW.TEAMS[i % PW.TEAMS.length].color).lerp(new T.Color(0x1a1d22), (i >> 3) % 2 ? 0.55 : 0.1));
        const qa = P(sq, ps * (row - 5)); yawM(qa.x, 3.6, qa.z, qa.h, 12, 1, 4); awn.setMatrixAt(hn, m4); hn++;
      }
      homes.count = awn.count = hn; homes.castShadow = true; scene.add(homes, awn);

      // spectator banks: grass slopes covered in fans, with umbrellas, along the straights and at corners
      const bankG = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2 + 0.36);
      const fanT = crowdT.clone(); fanT.needsUpdate = true; fanT.repeat.set(10, 2);
      const fansM = new T.MeshStandardMaterial({ map: fanT, roughness: 0.95, color: 0xdddddd });
      const umbI = new T.InstancedMesh(new T.ConeGeometry(1.3, 0.7, 8), new T.MeshStandardMaterial({ roughness: 0.7, side: T.DoubleSide }), 700);
      let un = 0;
      const ucols = [0xe10600, 0xffd23f, 0xf2f2f2, 0x19a3e5, 0xff7a1a, 0x2ecc71];
      const banks = spots(14, () => { const s = rnd() * Lm, side = rnd() < 0.5 ? -1 : 1, q = P(s, side * 34); q.side = side; q.s = s; return q; }, 24);
      for (const q of banks) {
        const len = 50 + rnd() * 40, g = new T.Group(); g.position.set(q.x, 0, q.z); g.rotation.y = -q.h + (q.side > 0 ? Math.PI : 0); scene.add(g);
        const m = new T.Mesh(bankG, fansM); m.scale.set(len, 1, 14); m.position.set(0, 2.4, -7); m.receiveShadow = true; g.add(m);
        for (let k = 0; k < len / 5 && un < 700; k++) {
          const lx = (rnd() - 0.5) * len, d = rnd() * 12, wp = new T.Vector3(lx, 0.4 + d * 0.375 + 1.6, -1 - d).applyAxisAngle(upY, g.rotation.y).add(g.position);
          m4.compose(wp, qn.identity(), s3.set(1, 1, 1)); umbI.setMatrixAt(un, m4); umbI.setColorAt(un, col.set(ucols[(rnd() * ucols.length) | 0])); un++;
        }
      }
      umbI.count = un; scene.add(umbI);

      // big screens facing the slowest corners
      const scrT = Gx.tex(512, 256, (g, w, h) => {
        const gr2 = g.createLinearGradient(0, 0, w, h); gr2.addColorStop(0, '#0b1b3a'); gr2.addColorStop(1, '#30061a'); g.fillStyle = gr2; g.fillRect(0, 0, w, h);
        g.fillStyle = '#e10600'; g.fillRect(0, 0, w, 44); g.fillStyle = '#fff'; g.font = '900 italic 32px Titillium Web, Arial'; g.fillText('PITWALL GRAND PRIX · LIVE', 16, 32);
        for (let i = 0; i < 5; i++) { g.fillStyle = i % 2 ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.14)'; g.fillRect(16, 60 + i * 38, w - 32, 32); g.fillStyle = '#ffd23f'; g.font = '700 24px Arial'; g.fillText(String(i + 1), 28, 84 + i * 38); g.fillStyle = '#fff'; g.fillText(PW.TEAMS[i % PW.TEAMS.length].name.toUpperCase(), 64, 84 + i * 38); }
      }, { repeat: false });
      const scrM = new T.MeshStandardMaterial({ map: scrT, emissive: 0xffffff, emissiveMap: scrT, emissiveIntensity: lit ? 1.2 : 1.6, roughness: 0.4, toneMapped: true });
      const frameM = new T.MeshStandardMaterial({ color: new T.Color(0x22262c).convertSRGBToLinear(), roughness: 0.8 });
      V.bigScreens = []; V.bigScreenMat = scrM; // trackfx.js puts the live TV feed on them
      tr.corners.filter((c) => c.slow).slice(0, 4).forEach((cn) => {
        const q = P(cn.s + 40, cn.out * 46); if (!clearOf(q.x, q.z, 26)) return;
        const g = new T.Group(); g.position.set(q.x, 0, q.z); scene.add(g);
        const tgt = P(cn.s - 60, 0); g.rotation.y = Math.atan2(tgt.x - q.x, tgt.z - q.z);
        const fr = new T.Mesh(new T.BoxGeometry(16.6, 9.6, 0.8), frameM); fr.position.y = 11; fr.castShadow = true; fr.receiveShadow = false; g.add(fr);
        const sc = new T.Mesh(new T.PlaneGeometry(15.6, 8.6), scrM); sc.position.set(0, 11, 0.42); g.add(sc);
        V.bigScreens.push(sc);
        [-5, 5].forEach((x) => { const l = new T.Mesh(new T.BoxGeometry(0.6, 7, 0.6), steel); l.position.set(x, 3.5, -0.2); g.add(l); });
      });

      // hospitality tents: white peaked marquees in small clusters
      const tentB = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), new T.MeshStandardMaterial({ color: 0xf4f5f7, roughness: 0.7 }), 80);
      const tentR = new T.InstancedMesh(new T.ConeGeometry(0.72, 1, 4).rotateY(Math.PI / 4), new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 }), 80);
      let tn2 = 0;
      for (const c0 of spots(7, () => { const s = rnd() * Lm, q = P(s, (rnd() < 0.5 ? -1 : 1) * (55 + rnd() * 30)); return q; }, 32)) {
        for (let k = 0; k < 6 && tn2 < 80; k++) {
          const x = c0.x + (k % 3) * 11 - 11, z = c0.z + Math.floor(k / 3) * 11 - 5; if (!clearOf(x, z, 24)) continue;
          yawM(x, 1.6, z, c0.h, 9, 3.2, 9); tentB.setMatrixAt(tn2, m4); yawM(x, 4.4, z, c0.h, 9, 2.6, 9); tentR.setMatrixAt(tn2, m4); tn2++;
        }
      }
      tentB.count = tentR.count = tn2; tentB.castShadow = tentR.castShadow = true; scene.add(tentB, tentR);

      // countryside: farmhouses and barns with pitched roofs scattered beyond the circuit
      if (!TH.city || rnd() < 0.5) {
        const N = 160, walls = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), new T.MeshStandardMaterial({ roughness: 0.9 }), N);
        const roofG = new T.CylinderGeometry(0.0001, 0.62, 1, 4, 1).rotateY(Math.PI / 4); // a hip roof
        const roofs = new T.InstancedMesh(roofG, new T.MeshStandardMaterial({ roughness: 0.8 }), N);
        const wallC = [0xefe6d6, 0xe8dcc4, 0xdad4cc, 0xc9b79a, TH.city ? 0xd0d4da : 0xb4523a], roofC = [0x8c3b2a, 0x6b2f24, 0x4a4f57, 0x7a5a3a];
        let fn = 0;
        for (let t = 0; t < 6000 && fn < N; t++) {
          const x0 = (rnd() - 0.5) * (gw - 900), z0 = (rnd() - 0.5) * (gh - 900);
          if (!free(x0, z0) || (TH.sea && z0 > seaZ - 60)) continue;
          const n = 1 + ((rnd() * 4) | 0), h0 = rnd() * 6;
          for (let k = 0; k < n && fn < N; k++) {
            const x = x0 + (rnd() - 0.5) * 50, z = z0 + (rnd() - 0.5) * 50; if (!free(x, z)) continue;
            const w = 8 + rnd() * 10, d = 7 + rnd() * 6, hh = 4 + rnd() * 4, h = h0 + rnd() * 0.4;
            yawM(x, hh / 2, z, h, w, hh, d); walls.setMatrixAt(fn, m4); walls.setColorAt(fn, col.set(wallC[(rnd() * wallC.length) | 0]));
            yawM(x, hh + 1.6, z, h, w * 1.15, 3.2, d * 1.15); roofs.setMatrixAt(fn, m4); roofs.setColorAt(fn, col.set(roofC[(rnd() * roofC.length) | 0])); fn++;
          }
        }
        walls.count = roofs.count = fn; scene.add(walls, roofs);
      }
    }

    // ---- landscape: forests, undergrowth, palms, a treeline on the horizon, wind farms, camera towers ----
    {
      const g0 = new T.Color(TH.grass[0]), desert = g0.r > g0.g * 0.98, coastal = TH.sea && !pine;
      const merge = (parts) => { // [geometry, matrix] pairs -> one non-indexed geometry (one draw call)
        const pos = [], nor = [];
        for (const [g0, m] of parts) { const g = (g0.index ? g0.toNonIndexed() : g0.clone()).applyMatrix4(m); pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); }
        const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); return g;
      };
      const at = (x, y, z, ry = 0, rz = 0) => new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(0, ry, rz)), new T.Vector3(1, 1, 1));
      const hazeFog = (m, k) => { m.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\n#ifdef USE_FOG\n  fogDepth *= ' + k.toFixed(2) + ';\n#endif'); }; };
      // forests: dense, irregular woods of mixed sizes instead of single trees dotted about
      if (!desert) {
        const lowQ = V.quality === 'low', FN = lowQ ? 1100 : V.Q.cheap ? 1800 : 2600; // forest canopies are lighter meshes than the hero trees
        const fG = pine ? leafG : CLEAN ? crown(0, 3.6) : lumpy(new T.IcosahedronGeometry(4.2, 1), 0.16); // distant forest: 80 faces a crown
        const fl = new T.InstancedMesh(fG, leafM, FN), ft = new T.InstancedMesh(tk.geometry, tk.material, FN);
        const fl2 = pine ? new T.InstancedMesh(tl2.geometry, leafM, FN) : null;
        let fn = 0;
        for (let c = 0; c < 60 && fn < FN; c++) {
          let cx0 = 0, cz0 = 0, ok = false;
          for (let t = 0; t < 60 && !ok; t++) { cx0 = (rnd() - 0.5) * (gw - 700); cz0 = (rnd() - 0.5) * (gh - 700); ok = free(cx0, cz0) && !(TH.sea && cz0 > seaZ - 80); }
          if (!ok) continue;
          const R = 40 + rnd() * 110, cnt = 25 + ((rnd() * 45) | 0), ang = rnd() * 6, elong = 1 + rnd() * 1.6;
          for (let k = 0; k < cnt && fn < FN; k++) {
            const r = R * Math.sqrt(rnd()), a = rnd() * Math.PI * 2, lx = Math.cos(a) * r * elong, lz = Math.sin(a) * r;
            const x = cx0 + lx * Math.cos(ang) - lz * Math.sin(ang), z = cz0 + lx * Math.sin(ang) + lz * Math.cos(ang);
            if (!free(x, z) || (TH.sea && z > seaZ - 40)) continue;
            const edge = r / R, k0 = (0.75 + rnd() * 0.9) * (1.15 - edge * 0.35), hs = k0 * (0.9 + rnd() * 0.5), cc = TH.leaf[(rnd() * TH.leaf.length) | 0];
            if (pine) {
              m4.compose(v3.set(x, 6 * hs + 3, z), qn.identity(), s3.set(k0, hs, k0)); fl.setMatrixAt(fn, m4);
              m4.compose(v3.set(x, 12 * hs + 3, z), qn.identity(), s3.set(k0, hs, k0)); fl2.setMatrixAt(fn, m4); fl2.setColorAt(fn, foliage(col.set(cc).offsetHSL(0, -0.05, 0.02)));
            } else {
              m4.compose(v3.set(x, 5.5 * hs + 2, z), qn.setFromEuler(new T.Euler(rnd(), rnd() * 6, 0)), s3.set(k0 * 1.15, hs, k0 * 1.05)); fl.setMatrixAt(fn, m4);
            }
            fl.setColorAt(fn, foliage(col.set(cc).offsetHSL((rnd() - 0.5) * 0.04, -0.08, (rnd() - 0.5) * 0.1 - edge * 0.03)));
            m4.compose(v3.set(x, 2 * hs, z), qn.identity(), s3.set(k0, hs, k0)); ft.setMatrixAt(fn, m4); fn++;
          }
        }
        fl.count = ft.count = fn; scene.add(fl, ft); if (fl2) { fl2.count = fn; scene.add(fl2); }
        // clean look: a soft shadow on the grass under every tree, pushed away from the sun, so the trees
        // stand on the ground instead of floating over it (their real shadows are skipped for speed)
        if (CLEAN && !night) {
          const sd = V.sunDir || new T.Vector3(0.45, 0.72, 0.3), sl = Math.max(0.25, sd.y), ox = -sd.x / sl, oz = -sd.z / sl, ol = Math.min(1.6, Math.hypot(ox, oz));
          const ux = ol > 0 ? ox / Math.hypot(ox, oz) * ol : 0, uz = ol > 0 ? oz / Math.hypot(ox, oz) * ol : 0;
          const srcs = [[tl, n, 4.6], [fl, fn, 4.4]], N = n + fn;
          const shM = new T.MeshBasicMaterial({ map: Gx.soft('rgba(10,30,5,0.58)', 'rgba(10,30,5,0)'), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -40, fog: true }); // lifted 0.4 m: far out, the depth buffer can't tell a few cm from the grass
          const shI = new T.InstancedMesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), shM, Math.max(1, N)); let si = 0;
          const pv = new T.Vector3(), sq = new T.Quaternion(), ss = new T.Vector3();
          for (const [im, cnt, r] of srcs) for (let i = 0; i < cnt; i++) {
            im.getMatrixAt(i, m4); m4.decompose(pv, sq, ss);
            const R = r * ss.x * 2, lift = pv.y * 0.35; // taller trees throw their shadow further
            m4.compose(v3.set(pv.x + ux * lift, 0.4, pv.z + uz * lift), qn.identity(), s3.set(R * (1 + ol * 0.25), 1, R)); shI.setMatrixAt(si++, m4);
          }
          shI.count = si; shI.renderOrder = -1; shI.frustumCulled = false; scene.add(shI);
        }
        // poplars and cypresses: tall, narrow trees in rows along field edges and in the woods
        if (!pine) {
          const PN = lowQ ? 200 : 500, pg = (CLEAN ? new T.IcosahedronGeometry(1, 1) : lumpy(new T.IcosahedronGeometry(1, 1), 0.12)).scale(2.1, 9, 2.1);
          const pop = new T.InstancedMesh(pg, leafM, PN); let pn = 0;
          for (let r0 = 0; r0 < 40 && pn < PN; r0++) {
            let x0 = (rnd() - 0.5) * (gw - 800), z0 = (rnd() - 0.5) * (gh - 800); const h0 = rnd() * Math.PI, n0 = 8 + ((rnd() * 14) | 0);
            for (let k = 0; k < n0 && pn < PN; k++) {
              const x = x0 + Math.cos(h0) * k * 9, z = z0 + Math.sin(h0) * k * 9; if (!free(x, z) || (TH.sea && z > seaZ - 40)) continue;
              const hs = 0.85 + rnd() * 0.4; m4.compose(v3.set(x, 9 * hs + 1, z), qn.identity(), s3.set(hs, hs, hs)); pop.setMatrixAt(pn, m4);
              pop.setColorAt(pn, foliage(col.set(TH.leaf[0]).offsetHSL(0, -0.06, -0.04 + rnd() * 0.05))); pn++;
            }
          }
          pop.count = pn; scene.add(pop);
        }
      }
      // undergrowth: low bushes and scrub just beyond the fences, so the trackside isn't a bare lawn
      {
        const BN = V.quality === 'low' ? 400 : V.Q.cheap ? 650 : 900, bg = (CLEAN ? bunch([new T.IcosahedronGeometry(1, 0), new T.IcosahedronGeometry(0.7, 0).translate(0.8, -0.2, 0.3)]) : lumpy(new T.IcosahedronGeometry(1, 1), 0.2)).scale(1.6, 0.9, 1.6);
        const bm = new T.MeshStandardMaterial({ roughness: 0.95, envMapIntensity: 0.4, flatShading: CLEAN });
        bm.onBeforeCompile = leafShade(2.2); bm.customProgramCacheKey = () => 'leaf2.2' + V.quality + CLEAN; // same shader text, different scale: keep the programs apart
        const bush = new T.InstancedMesh(bg, bm, BN); let bn = 0;
        const bc = desert ? [0x7a7a4a, 0x8a8455, 0x6a6a42] : TH.leaf;
        for (let t = 0; t < 6000 && bn < BN; t++) {
          const sq = rnd() * Lm, side = rnd() < 0.5 ? -1 : 1, q = P(sq, side * (27 + rnd() * 60));
          if (!clearOfFast(q.x, q.z) || (side === ps && sq > pIn - 60 && sq < pIn + pLen + 60)) continue;
          const n0 = 2 + ((rnd() * 5) | 0);
          for (let k = 0; k < n0 && bn < BN; k++) {
            const x = q.x + (rnd() - 0.5) * 9, z = q.z + (rnd() - 0.5) * 9, sc = 0.7 + rnd() * 1.4;
            m4.compose(v3.set(x, sc * 0.45, z), qn.setFromEuler(new T.Euler(0, rnd() * 6, 0)), s3.set(sc, sc * (0.7 + rnd() * 0.6), sc)); bush.setMatrixAt(bn, m4);
            bush.setColorAt(bn, foliage(col.set(bc[(rnd() * bc.length) | 0]).offsetHSL(0, CLEAN ? 0 : -0.1, -0.06 + rnd() * 0.06)).multiplyScalar(CLEAN ? 0.72 : 1)); bn++;
          }
        }
        bush.count = bn; scene.add(bush);
      }
      // palms: at desert venues and along tropical and Mediterranean shores
      if ((desert && !pine) || (coastal && /miami|singapore|abudhabi|jeddah|monaco|baku|porto/.test(race.def.id || ''))) {
        const QN = 420, trunkG = new T.CylinderGeometry(0.22, 0.38, 1, 6, 4); { const p = trunkG.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i) + 0.5; p.setX(i, p.getX(i) + Math.sin(y * 1.6) * 0.5); } trunkG.computeVertexNormals(); }
        const frondG = new T.BufferGeometry(), fp = [];
        for (let f = 0; f < 9; f++) { const a = (f / 9) * Math.PI * 2 + (f % 2) * 0.2, ca = Math.cos(a), sa = Math.sin(a), L2 = 4.2;
          for (let j = 0; j < 4; j++) { const t0 = j / 4, t1 = (j + 1) / 4, y0 = Math.sin(t0 * 2.4) * 1.1 - t0 * t0 * 1.8, y1 = Math.sin(t1 * 2.4) * 1.1 - t1 * t1 * 1.8, w0 = 0.6 * Math.sin(Math.PI * (0.15 + t0 * 0.85)), w1 = 0.6 * Math.sin(Math.PI * (0.15 + t1 * 0.85));
            const P0 = [ca * t0 * L2 - sa * w0, y0, sa * t0 * L2 + ca * w0], P1 = [ca * t0 * L2 + sa * w0, y0, sa * t0 * L2 - ca * w0], P2 = [ca * t1 * L2 - sa * w1, y1, sa * t1 * L2 + ca * w1], P3 = [ca * t1 * L2 + sa * w1, y1, sa * t1 * L2 - ca * w1];
            fp.push(...P0, ...P1, ...P2, ...P1, ...P3, ...P2); } }
        frondG.setAttribute('position', new T.Float32BufferAttribute(fp, 3)); frondG.computeVertexNormals();
        const trunks = new T.InstancedMesh(trunkG, new T.MeshStandardMaterial({ color: 0x7a6650, roughness: 1 }), QN);
        const fronds = new T.InstancedMesh(frondG, new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, side: T.DoubleSide }), QN);
        trunks.castShadow = fronds.castShadow = true; let qn2 = 0;
        for (let t = 0; t < 5000 && qn2 < QN; t++) {
          const q = (t & 1) ? P(rnd() * Lm, (rnd() < 0.5 ? -1 : 1) * (30 + rnd() * 120)) : { x: (rnd() - 0.5) * (gw - 900), z: (rnd() - 0.5) * (gh - 900) };
          if (!clearOfFast(q.x, q.z) || !clearOf(q.x, q.z, 26)) continue; if (TH.sea && q.z > seaZ - 15) continue;
          const H = 7 + rnd() * 8, yaw = rnd() * 6;
          m4.compose(v3.set(q.x, H / 2, q.z), qn.setFromEuler(new T.Euler(0, yaw, 0)), s3.set(1, H, 1)); trunks.setMatrixAt(qn2, m4);
          m4.compose(v3.set(q.x + Math.sin(0.5 * 1.6) * 0.5 * Math.cos(yaw), H, q.z - Math.sin(0.8) * 0.5 * Math.sin(yaw)), qn.setFromEuler(new T.Euler(0, rnd() * 6, 0)), s3.setScalar(0.9 + rnd() * 0.4)); fronds.setMatrixAt(qn2, m4);
          fronds.setColorAt(qn2, foliage(col.setHSL(0.24 + rnd() * 0.05, 0.42, 0.22 + rnd() * 0.08))); qn2++;
        }
        trunks.count = fronds.count = qn2; scene.add(trunks, fronds);
      }
      // a treeline (or low scrub in the desert) along the horizon in front of the hills, hazed by distance
      {
        const R1 = Math.max(gw, gh) * 0.5, AS = 720, pos = [], cA = [], idx = [], c0 = new T.Color(desert ? 0x9a8a62 : TH.leaf[0]).offsetHSL(0, -0.12, -0.04).convertSRGBToLinear(), cc = new T.Color();
        for (let i = 0; i <= AS; i++) {
          const a = (i / AS) * Math.PI * 2; let h = desert ? 4 + 3 * Math.sin(a * 13) : 13 + 6 * Math.sin(a * 37 + 1) + 4 * Math.sin(a * 151) + 3 * Math.sin(a * 413);
          if (TH.sea) h *= PW.clamp((0.1 - Math.sin(a)) / 0.3, 0, 1);
          if (!desert && Math.sin(a * 9 + 2) > 0.75) h *= 0.25; // gaps: fields reaching the horizon
          const x = Math.cos(a) * R1, z = Math.sin(a) * R1;
          pos.push(x, -2, z, x, Math.max(0, h), z);
          cc.copy(c0).multiplyScalar(0.7); cA.push(cc.r, cc.g, cc.b); cc.copy(c0); cA.push(cc.r, cc.g, cc.b);
          if (i < AS) { const q = i * 2; idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); }
        }
        const tg = new T.BufferGeometry(); tg.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); tg.setAttribute('color', new T.Float32BufferAttribute(cA, 3)); tg.setIndex(idx); tg.computeVertexNormals();
        const tm = new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: T.DoubleSide, color: night ? 0x334033 : 0xffffff }); hazeFog(tm, 0.62);
        scene.add(new T.Mesh(tg, tm));
      }
      // wind farm on the far side in open countryside
      V.rotors = [];
      if (!TH.city && !desert && !TH.snow) {
        const wm = new T.MeshStandardMaterial({ color: 0xe9ecef, roughness: 0.5 }); hazeFog(wm, 0.62);
        const a0 = rnd() * Math.PI * 2, R2 = Math.max(gw, gh) * 0.5 + 120;
        for (let k = 0; k < 9; k++) {
          const a = a0 + k * 0.045 + rnd() * 0.02, rr = R2 + rnd() * 250; if (TH.sea && Math.sin(a) > 0) continue;
          const g = new T.Group(); g.position.set(Math.cos(a) * rr, 0, Math.sin(a) * rr); g.rotation.y = -a + Math.PI / 2; scene.add(g);
          g.add(new T.Mesh(merge([[new T.CylinderGeometry(1.4, 2.6, 90, 10), at(0, 45, 0)], [new T.BoxGeometry(3, 3, 8), at(0, 91, 1)]]), wm));
          const bladeG = new T.BoxGeometry(2.2, 46, 0.6).translate(0, 23, 0);
          const rot = new T.Mesh(merge([0, 1, 2].map((b2) => [bladeG, at(0, 0, 0, 0, (b2 / 3) * Math.PI * 2)])), wm); rot.position.set(0, 91, 5.2); g.add(rot);
          rot.rotation.z = rnd() * 6; V.rotors.push({ m: rot, w: 0.9 + rnd() * 0.3 });
        }
      }
      // TV camera towers: scaffold platforms with a camera operator and a sunshade at the fast corners
      {
        const sc = new T.MeshStandardMaterial({ color: 0x9aa1a8, metalness: 0.6, roughness: 0.45 }), dk = new T.MeshStandardMaterial({ color: 0x15171a, roughness: 0.6 }), um = new T.MeshStandardMaterial({ color: 0x1f4fa0, roughness: 0.7, side: T.DoubleSide });
        tr.corners.filter((c) => !c.slow).slice(0, 6).concat(tr.corners.filter((c) => c.slow).slice(0, 2)).forEach((cn) => {
          const q = P(cn.s - 30, cn.out * -30); if (!clearOf(q.x, q.z, 22)) return;
          const g = new T.Group(); g.position.set(q.x, 0, q.z); g.rotation.y = -q.h; scene.add(g);
          const sp = [[-1.4, -1.4], [1.4, -1.4], [-1.4, 1.4], [1.4, 1.4]].map(([x, z]) => [new T.CylinderGeometry(0.08, 0.08, 9, 5), at(x, 4.5, z)]);
          for (let y = 1.5; y < 9; y += 2.5) for (const [x, z, r] of [[0, -1.4, 0], [0, 1.4, 0], [-1.4, 0, Math.PI / 2], [1.4, 0, Math.PI / 2]]) sp.push([new T.BoxGeometry(3, 0.08, 0.08), at(x, y, z, r)]);
          sp.push([new T.BoxGeometry(3.4, 0.2, 3.4), at(0, 9, 0)]);
          g.add(new T.Mesh(merge(sp), sc)); // the whole scaffold in one draw call
          const cam = new T.Mesh(new T.BoxGeometry(0.5, 0.5, 1.1), dk); cam.position.set(0, 10.3, 0); cam.rotation.y = cn.out > 0 ? -1.2 : 1.2; g.add(cam);
          const op = new T.Mesh(new T.CylinderGeometry(0.25, 0.3, 1.6, 8), new T.MeshStandardMaterial({ color: 0xff7a1a, roughness: 0.8 })); op.position.set(0.6, 9.9, 0.4); g.add(op);
          const shade = new T.Mesh(new T.ConeGeometry(1.8, 0.5, 8, 1, true), um); shade.position.y = 11.8; g.add(shade);
          g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
        });
      }
    }

    V.clouds = new T.Group(); // the clouds themselves are drawn by the sky shader (Gx.skyMaterial)
    V.clouds.visible = V.Q.clouds;
    scene.add(V.clouds);

    // ---- cars ----
    V.cars = new Map();
    const blobM = new T.MeshBasicMaterial({ map: Gx.soft('rgba(0,0,0,0.65)', 'rgba(0,0,0,0)'), transparent: true, depthWrite: false });
    const blobG = new T.PlaneGeometry(6.6, 2.6).rotateX(-Math.PI / 2);
    race.cars.forEach((c, idx) => {
      const m = PW.Car3D.make(c, idx);
      const blob = new T.Mesh(blobG, blobM); blob.position.y = 0.07; blob.renderOrder = 4; blob.userData.shared = true; m.root.add(blob);
      m.root.traverse((o) => { if (o !== blob && o.isMesh) o.userData.shared = true; });
      scene.add(m.root);
      V.cars.set(c.id, { ...m, lat: c.grid % 2 ? 2.6 : -2.6, yaw: 0, spin: 0, v: 0, acc: 0, heat: 0, steer: 0, passSide: 3 });
    });
    if (PW.Crew.ok) PW.Crew.build(scene, race, P);
    V.wheel = V.wheel || PW.Car3D.makeWheel();
    V.wheel.g.visible = false;
    V.wheel.g.traverse((o) => { if (o.isMesh) o.userData.shared = true; });
    V.sc = makeSC(); V.sc.visible = false; scene.add(V.sc);
    // time-trial ghost: a translucent copy of the player's car
    V.ghost = null;
    if (race.cfg.timeTrial && race.player) {
      const gm = PW.Car3D.make(race.player, race.player.id);
      const ghostM = new T.MeshStandardMaterial({ color: 0x8fe9ff, emissive: 0x2aa8ff, emissiveIntensity: 0.55, transparent: true, opacity: 0.33, depthWrite: false, roughness: 0.4 });
      gm.root.traverse((o) => { if (o.isMesh) { o.material = ghostM; o.castShadow = false; o.userData.shared = true; } });
      gm.ghostM = ghostM; gm.root.visible = false; scene.add(gm.root);
      V.ghost = gm;
    }

    // ---- particles, rain ----
    V.smoke = new Gx.Particles(Math.max(300, Math.round(1600 * V.Q.particles)), false, Gx.soft('rgba(255,255,255,0.9)', 'rgba(255,255,255,0)'));
    V.sparks = new Gx.Particles(500, true, Gx.soft('rgba(255,255,255,1)', 'rgba(255,200,120,0)'));
    V.streaks = new Gx.Streaks(Math.round(900 * Math.max(0.5, V.Q.particles)), !!V.post); scene.add(V.streaks.lines);
    V.sparkLight = new T.PointLight(0xff8a2a, 0, 14, 2); scene.add(V.sparkLight); // the glow of a spark shower on the car and track
    // a shower of sparks from the titanium skid blocks under the floor
    V.sparkBurst = (x, y, z, fx, fz, speed, n, spread = 1) => {
      const rnd = Math.random;
      for (let i = 0; i < n; i++) {
        const f = speed * (0.5 + rnd() * 0.3), side = (rnd() - 0.5) * 3.2 * spread; // slower than the car, so they stream out behind it
        V.streaks.emit(x + (rnd() - 0.5) * 0.5, y, z + (rnd() - 0.5) * 0.5, fx * f - fz * side, 0.3 + rnd() * 2, fz * f + fx * side, 0.35 + rnd() * 0.5);
      }
      if (V.camPos.distanceToSquared(V.sparkLight.position.set(x, y + 0.4, z)) < 3600) V.sparkLight.intensity = Math.max(V.sparkLight.intensity, (V.post ? 5 : 2) * Math.min(1, n / 25));
    };
    scene.add(V.smoke.points); scene.add(V.sparks.points);
    const RN = 2600, rp = new Float32Array(RN * 6);
    V.rainGeo = new T.BufferGeometry(); V.rainGeo.setAttribute('position', new T.BufferAttribute(rp, 3));
    V.rainM = new T.LineBasicMaterial({ color: 0xaecbff, transparent: true, opacity: 0 });
    V.rain = new T.LineSegments(V.rainGeo, V.rainM); V.rain.frustumCulled = false; scene.add(V.rain);
    V.rainSeed = [];
    for (let i = 0; i < RN; i++) V.rainSeed.push([(rnd() - 0.5) * 160, rnd() * 60, (rnd() - 0.5) * 160]);

    // ---- TV camera positions ----
    V.spots = [];
    for (let s = 0, i = 0; s < Lm; s += 200, i++) {
      const k = tr.kap[Math.floor(s / tr.ds) % tr.K];
      const side = Math.abs(k) > 1 / 400 ? -Math.sign(k) : (i % 2 ? 1 : -1);
      // floodlight towers stand every 220 m on each side at 22 m out: sit midway between two of them so
      // a tower never fills the frame right in front of the lens
      const off = side < 0 ? 0 : 110; let sc = PW.mod(Math.round((s - off - 110) / 220) * 220 + off + 110, Lm);
      // and never right behind an orange marshal post (every 380 m from 200 m, alternating sides): it would fill half the shot
      for (let k = 0, sm = 200; sm < Lm && k < 64; sm += 380, k++) if ((k % 2 ? 1 : -1) === side && Math.abs(PW.mod(sc - sm + Lm / 2, Lm) - Lm / 2) < 32) { sc = PW.mod(sc + 48, Lm); break; }
      const q = P(sc, side * (19.5 + rnd() * 5)); // between the catch fence and the grandstands (which start ~32 m out)
      V.spots.push({ s: sc, x: q.x, y: 5.5 + rnd() * 8 + E(sc), z: q.z });
    }
    V.spot = null;
    V.focusId = race.player ? race.player.id : 0;
    V.dir = { t: 0, next: 4, mode: 'tv' };
    V.camPos = new T.Vector3(0, 200, 0); V.camLook = new T.Vector3();
    V.heliA = 0; V.gridT = 0;
    V.shot = 'grid';
    PW.Atmos.build(V, scene, race, P, TOD, tod);
    V.setStartLights(0);
    V.resize();
  };

  V.refreshEnv = function (overcast) {
    if (Math.abs(overcast - V.overcastEnv) < 0.12) return;
    V.overcastEnv = overcast;
    V.skyMat.uniforms.overcast.value = overcast;
    const r = V.renderer, tm = r.toneMapping, oe = r.outputEncoding;
    r.toneMapping = T.NoToneMapping; r.outputEncoding = T.LinearEncoding;
    V.skyMat.uniforms.disc.value = 0; // the sun itself comes from the directional light
    const rt = V.pmrem.fromScene(V.envScene, 0.02);
    V.skyMat.uniforms.disc.value = 1;
    r.toneMapping = tm; r.outputEncoding = oe;
    if (V.envRT) V.envRT.dispose();
    V.envRT = rt;
    V.scene.environment = rt.texture;
  };

  V.setStartLights = function (n) {
    if (!V.startLights) return;
    const k = V.post ? 30 : 1;
    V.startLights.forEach((m, i) => (i < n ? m.color.setRGB(k, k * 0.02, k * 0.01) : m.color.setHex(0x1a0202)));
  };

  function makeSC() {
    const g = new T.Group();
    const paint = new T.MeshPhysicalMaterial({ color: 0xb8bec8, metalness: 0.7, roughness: 0.25, clearcoat: 1 });
    const glass = new T.MeshStandardMaterial({ color: 0x0c1118, metalness: 0.8, roughness: 0.05 });
    const b = new T.Mesh(new T.BoxGeometry(4.5, 0.6, 1.9), paint); b.position.y = 0.55; b.castShadow = true; g.add(b);
    const c = new T.Mesh(new T.BoxGeometry(2.2, 0.5, 1.6), glass); c.position.set(-0.3, 1.05, 0); g.add(c);
    const la = new T.MeshBasicMaterial({ color: 0xff8800 }), lb = new T.MeshBasicMaterial({ color: 0x00a2ff });
    const l1 = new T.Mesh(new T.BoxGeometry(0.25, 0.14, 0.6), la); l1.position.set(-0.3, 1.38, 0.35); g.add(l1);
    const l2 = new T.Mesh(new T.BoxGeometry(0.25, 0.14, 0.6), lb); l2.position.set(-0.3, 1.38, -0.35); g.add(l2);
    g.userData = { la, lb };
    return g;
  }

  // ================= per frame =================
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

  const tmpV = new T.Vector3(), tmpV2 = new T.Vector3(), tmpC = new T.Color(), tmpC2 = new T.Color();
  const tmpV3 = new T.Vector3(), tmpC4 = new T.Color(), sunUv = new T.Vector2();
  // rp (optional) = a replay frame from PW.Replay.update(): cars are drawn from it instead of the live sim
  // carbon shards and bodywork scattered where a car hit the barrier; marshals clear them once it's green again
  V.spawnDebris = function (pos, yaw, color) {
    const g = new T.Group(), rnd = Math.random;
    const mats = [new T.MeshStandardMaterial({ color: 0x15171b, roughness: 0.5 }), new T.MeshStandardMaterial({ color, roughness: 0.45 })];
    for (let i = 0; i < 16; i++) {
      const piece = new T.Mesh(new T.BoxGeometry(0.15 + rnd() * 0.6, 0.03, 0.1 + rnd() * 0.35), mats[i % 3 === 0 ? 1 : 0]);
      const fwd = (rnd() - 0.3) * 22, side = (rnd() - 0.5) * 9;
      piece.position.set(pos.x + Math.cos(yaw) * fwd - Math.sin(yaw) * side, pos.y + 0.03, pos.z + Math.sin(yaw) * fwd + Math.cos(yaw) * side);
      piece.rotation.set(0, rnd() * 6.3, (rnd() - 0.5) * 0.3); piece.castShadow = true;
      g.add(piece);
    }
    V.scene.add(g);
    (V.debris = V.debris || []).push({ g, t0: V.race ? V.race.t : 0 });
  };

  // rear-view mirror: a narrow backwards camera drawn into a strip at the top of the screen
  const mirSize = new T.Vector2(), mirA = new T.Vector3(), mirB = new T.Vector3();
  V.renderMirror = function (focus) {
    const m = V.cars.get(focus.id), r = V.renderer;
    if (!m) return;
    r.getSize(mirSize);
    const w = Math.round(Math.min(380, mirSize.x * 0.3)), h = Math.round(w * 0.24), top = document.body.classList.contains('quali') || document.body.classList.contains('tt') ? 132 : 10;
    const x = Math.round((mirSize.x - w) / 2), y = mirSize.y - h - top;
    if (y < 0 || w < 120) return;
    const cam = (V.mirCam = V.mirCam || new T.PerspectiveCamera(24, 4, 0.5, 900));
    cam.aspect = w / h; cam.updateProjectionMatrix();
    m.root.updateMatrixWorld(true);
    cam.position.copy(m.root.localToWorld(mirA.set(-2.9, 1.25, 0)));
    cam.lookAt(m.root.localToWorld(mirB.set(-60, 0.2, 0)));
    const tm = r.toneMapping, oe = r.outputEncoding, ex = r.toneMappingExposure, au = r.shadowMap.autoUpdate;
    r.toneMapping = T.ACESFilmicToneMapping; r.outputEncoding = T.sRGBEncoding; r.toneMappingExposure = V.tod.exposure; r.shadowMap.autoUpdate = false;
    r.setRenderTarget(null); r.setScissorTest(true); r.setScissor(x, y, w, h); r.setViewport(x, y, w, h);
    r.render(V.scene, cam);
    r.setScissorTest(false); r.setViewport(0, 0, mirSize.x, mirSize.y);
    r.toneMapping = tm; r.outputEncoding = oe; r.toneMappingExposure = ex; r.shadowMap.autoUpdate = au;
    if (!V.mirEl) { V.mirEl = document.createElement('div'); V.mirEl.className = 'mirror-frame'; V.canvas.parentNode.appendChild(V.mirEl); }
    Object.assign(V.mirEl.style, { display: 'block', left: x + 'px', top: top + 'px', width: w + 'px', height: h + 'px' });
    document.body.style.setProperty('--mir-bottom', top + h + 10 + 'px'); document.body.classList.add('mirror-on');
  };

  // reflections of the cars' rear lights (and the floodlights at night) on a wet road
  const gTmp = new T.Vector3();
  V.updateGlints = function (race, w, rp) {
    const G = V.glints; if (!G) return;
    let n = 0;
    const cam = V.camera.position, hdr = V.post ? 1 : 0.5;
    const put = (x, y, z, len, wid, r, g, b, a) => {
      if (n >= G.length) return;
      const m = G[n++], dx = cam.x - x, dz = cam.z - z, d = Math.hypot(dx, dz) || 1;
      m.visible = true; m.rotation.y = Math.atan2(dx, dz);
      m.position.set(x + (dx / d) * len * 0.5, y + 0.07, z + (dz / d) * len * 0.5);
      m.scale.set(wid, 1, len); m.material.color.setRGB(r * a * hdr, g * a * hdr, b * a * hdr);
    };
    if (w > 0.08) {
      const k = PW.clamp((w - 0.08) / 0.5, 0, 1);
      // cars: the rear rain light (and brake glow) reflected behind each car near the camera
      for (const c of race.cars) {
        const m = V.cars.get(c.id); if (!m || !m.root.visible || c.state === 'dnf') continue;
        const p = m.root.position; if (gTmp.copy(p).sub(cam).lengthSq() > 160 * 160) continue;
        const cy = Math.cos(m.yaw), sy = Math.sin(m.yaw), x = p.x - cy * 2.6, z = p.z - sy * 2.6;
        put(x, p.y, z, 5 + 9 * k, 0.9, 1, 0.08, 0.04, (0.5 + (m.brk || 0) * 0.8) * k * 1.4);
      }
      // floodlights at night: long cool-white streaks on the road below each tower
      if (V.flood && V.flood.length) for (const f of V.flood) {
        const q = V.P(f.s, f.side * 5.5); if ((q.x - cam.x) ** 2 + (q.z - cam.z) ** 2 > 260 * 260) continue;
        put(q.x, V.E(f.s, f.side * 5.5), q.z, 14 + 18 * k, 2.6, 1, 0.95, 0.85, 0.5 * k);
      }
    }
    for (let i = n; i < G.length; i++) G[i].visible = false;
  };

  V.render = function (dtReal, simDt, ts, paused, rp) {
    const race = V.race;
    if (race && V.debris && V.debris.length) V.debris = V.debris.filter((d) => { // marshals sweep once it's green again
      if (race.flag === 'green' && race.t - d.t0 > 25) { V.scene.remove(d.g); d.g.traverse((o) => o.geometry && o.geometry.dispose()); return false; }
      return true;
    });
    if (!race || !V.scene) return null;
    // dynamic resolution: when frames run slow for a while, render fewer pixels (down to 50%) so the
    // motion stays smooth; step back up once there is headroom again. Pauses and hitches are ignored.
    // If even half resolution can't hold 40 fps for several seconds, drop one quality level for good.
    if (!paused && dtReal > 0 && dtReal < 0.25) {
      V.ftAvg = (V.ftAvg || 1 / 60) * 0.92 + dtReal * 0.08;
      if (V.ftAvg > 1 / 48) { V.slowT += dtReal; V.fastT = 0; } else if (V.ftAvg < 1 / 57) { V.fastT += dtReal; V.slowT = 0; } else V.slowT = V.fastT = 0;
      // each step resizes the drawing surface (a small hitch), so after every step down it waits longer
      // before trying to step back up: 6 s, 12, 18, then 24. That stops a laptop hovering near 50 fps from
      // bouncing up and down and hitching every few seconds
      const upWait = 6 * (1 + Math.min(3, V.resDowns || 0));
      const want = V.slowT > 0.8 ? Math.max(V.resFloor(), +(V.resScale - (V.ftAvg > 1 / 30 ? 0.2 : 0.1)).toFixed(2)) : V.fastT > upWait ? Math.min(1, +(V.resScale + 0.1).toFixed(2)) : V.resScale;
      if (want < V.resScale) V.resDowns = (V.resDowns || 0) + 1;
      if (want !== V.resScale) {
        V.resScale = want; V.slowT = V.fastT = 0; V.ftAvg = 1 / 52;
        V.renderer.setPixelRatio(V.basePr() * want); V.resize();
      }
      V.lowT = V.resScale <= V.resFloor() && V.ftAvg > 1 / 40 ? (V.lowT || 0) + dtReal : 0;
      if (V.lowT > 6 && V.quality !== 'low') {
        const down = { ultra: 'high', high: 'medium', medium: 'low' }[V.quality] || 'low';
        V.applyQuality(down); V.ftAvg = 1 / 52;
        if (PW.Settings && PW.Settings.data) PW.Settings.data.quality = down;
        PW.UI && PW.UI.syncQuality && PW.UI.syncQuality();
        PW.UI && PW.UI.flashDrive && PW.UI.flashDrive('Graphics set to ' + down.toUpperCase() + ' to keep it smooth', 'info', 2200);
      }
    }
    const tr = race.track, L = tr.L, w = race.wx.w, rain = race.wx.rain;
    const green = race.flag === 'green', drsOn = green;
    const hdr = V.post ? 1 : 0, camP = V.camera.position, detailD = V.Q.detail, pDt = paused ? 0 : dtReal;

    const shown = [];
    for (const c0 of race.cars) {
      const R = rp && rp.cars[c0.id];
      const c = R ? Object.assign(Object.create(c0), { dist: R.dist, speed: R.speed, state: R.state, compound: R.compound, manual: false, passTarget: -1, dnfT: R.hidden ? -1e9 : race.t, pit: R.pit }) : c0;
      if (rp) shown.push(c);
      const m = V.cars.get(c.id);
      if (c.state === 'dnf' && race.t - c.dnfT > 150) { m.root.visible = false; continue; }
      m.root.visible = true;
      const s = c.dist;
      let target = 0;
      if (c.state === 'pit') {
        const into = PW.mod(PW.mod(s, L) - (tr.pitIn - 60), L);
        target = tr.pitSide * V.pitLat * Math.max(0, Math.min(1, into / 60, (tr.pitLen + 120 - into) / 60));
      } else if (c.state === 'dnf') target = c.crashing ? c.crashing.side * 14.6 : -tr.pitSide * 12; // crashed cars end up against the barrier
      else {
        target = PW.Drive ? PW.Drive.lineLat(tr, s) : 0;
        if (c.passTarget >= 0) target = m.passSide = target > 0.5 ? -3.2 : 3.2;
        if (V.latFx && !R) target = V.latFx(race, c, s, target, m); // defend.js: a car covering the inside
        if (c.lap === 0 && race.t < 14) target = (c.grid % 2 ? 2.6 : -2.6) * Math.max(0, 1 - race.t / 9) + target * Math.min(1, race.t / 9);
      }
      const manual = (c.manual || c.remote) && c.state === 'run';
      if (R) m.lat = R.lat; else if (manual) m.lat = c.dlat; else m.lat += (target - m.lat) * (c.state === 'pit' ? 1 : Math.min(1, simDt * 1.6));
      const q = V.P(s, m.lat);
      const pv = PW.Crew.carVisual(c);
      m.root.position.set(q.x, (pv ? pv.lift : 0) + V.E(s, m.lat), q.z);
      if (tr.banked) { m.root.rotation.order = 'YXZ'; m.root.rotation.x = tr.bankH(s, m.lat) > 0 && Math.abs(m.lat) < 17 ? tr.bankRoll(s) : 0; } // lean with the camber
      if (pv || m.wasOff) { m.wasOff = !!pv; m.wheels.forEach((wh, i) => (wh.w.visible = !(pv && pv.off[i]))); }
      const yaw = R ? R.yaw : q.h + (manual ? c.psi : 0) + (c.state === 'dnf' ? (c.crashing ? c.crashing.spin * (1 - Math.exp(-(race.t - c.crashing.t0) * 1.3)) : 0.9) : 0);
      m.yaw = yaw; m.root.rotation.y = -yaw;
      if (!R && c.crashing && !c.crashing.debris && race.t - c.crashing.t0 > 0.9) { c.crashing.debris = true; V.spawnDebris(m.root.position, yaw, c.team.color); }
      const v = c.speed || 0, acc = simDt > 0 ? (v - m.v) / simDt : 0;
      m.acc += (acc - m.acc) * Math.min(1, dtReal * 8); m.v = v;
      const k = tr.kap[Math.floor(PW.mod(s, L) / tr.ds) % tr.K];
      m.body.rotation.x = PW.clamp(k * v * v * 0.0008, -0.035, 0.035);
      m.body.rotation.z = PW.clamp(-m.acc * 0.0011, -0.025, 0.025);
      m.thr = m.acc > -3 ? Math.min(1, 0.55 + m.acc / 20) : 0;
      m.brk = m.acc < -6 ? Math.min(1, -m.acc / 40) : 0;
      m.spin += (v * simDt) / 0.365;
      const steer = R ? R.steer : c.remote ? c.rsteer || 0 : manual ? (PW.Drive.input.steer * 0.3) / (1 + v / 28) : Math.atan(3.6 * k);
      m.steer += (steer - m.steer) * Math.min(1, dtReal * 10);
      for (const wh of m.wheels) {
        wh.w.rotation.z = -m.spin; if (wh.front) wh.pivot.rotation.y = -m.steer;
        if (m.fw) wh.pivot.rotation.x = c.dmg && !R && Math.sign(wh.pivot.position.z) === (c.dmg.suspSide || 1) ? c.dmg.susp * 0.22 * (c.dmg.suspSide || 1) : 0;
      }
      if (m.sw) m.sw.rotation.x = m.steer * 4; // the driver's steering wheel
      m.setCompound(pv ? pv.compound : c.compound);
      { // spinning wheels: blurred rims and sidewalls above ~50 km/h (see car3d.js)
        const blur = v > 14, key = (blur ? 'b' : 's') + m.tyreKey;
        if (m.blurKey !== key && m.near) {
          m.blurKey = key; const S = PW.Car3D.parts.shared(), tm = (blur ? S.tyreBlur : S.tyre)[m.tyreKey];
          for (const wh of m.wheels) {
            if (wh.face === undefined) wh.face = wh.fine.children.find((o) => o.material === S.rimFace) || null;
            if (wh.face) wh.face.material = blur ? S.rimBlur : S.rimFace;
            if (tm) wh.rings.forEach((r) => (r.material = tm));
          }
        }
      }
      const ss = PW.mod(s, L), inZone = tr.zones.some((z) => ss > z.s0 && ss < z.s1);
      // 2026 active aero: every car's wings go flat in the straight-mode zones
      m.drs = R ? R.drs : c.remote ? !!c.raero : manual ? PW.Drive.hud.drs : drsOn && inZone && c.state === 'run' && (race.cfg.era !== '2024' || (race.leaderLap >= 2 && c.aheadGapT < 1.0));
      m.aero += ((m.drs ? 1 : 0) - m.aero) * Math.min(1, dtReal * 7);
      m.flap.rotation.z = m.aero * 0.62; if (m.fflap) m.fflap.rotation.z = m.aero * 0.32;
      // damage: a drooping or missing front wing, a bent rear wing, a wheel knocked out of line
      const dm = !R && c.dmg && PW.Settings.get('damage') !== 'off' ? c.dmg : null;
      if (m.fw) {
        const fwMax = dm ? Math.max(dm.fwL, dm.fwR) : 0;
        m.fw.visible = fwMax < 0.92;
        m.fw.rotation.x = dm ? (dm.fwL - dm.fwR) * 0.35 : 0; m.fw.position.y = -fwMax * 0.07;
        m.rw.rotation.x = dm ? dm.rw * 0.16 : 0; m.rw.rotation.z = dm ? -dm.rw * 0.1 : 0;
      }
      m.heat = c.manual && c.bt != null ? PW.clamp((c.bt - 450) / 600, 0, 1) // your discs glow with their real temperature (brakes.js)
        : PW.clamp(m.heat + (m.brk > 0.5 && v > 30 ? dtReal * 2.2 : -dtReal * 0.6), 0, 1);
      for (const d of m.discs) d.emissiveIntensity = m.heat * (hdr ? 4 : 1);
      if (m.tyreWear) m.tyreWear.value = PW.clamp((c.wear || 0) / 85, 0, 1); // carmodel.js: grained, matt, rubber pick-up
      const blink = (w > 0.25 || c.state === 'pit' || race.flag !== 'green') && Math.floor(ts / 160) % 2;
      m.lightM.color.setRGB(blink ? (hdr ? 20 : 1) : 0.15, blink ? (hdr ? 0.4 : 0.05) : 0, 0);
      const dCam = camP.distanceTo(m.root.position);
      const near = dCam < detailD;
      if (m.near !== near) { m.near = near; m.detail.visible = near; if (m.drv) m.drv.visible = near; for (const wh of m.wheels) wh.fine.visible = near; }
      const far = V.quality === 'low' && !near && m.real && dCam > 35; // Smooth: one still mesh for a far car's tyres and halo
      if (m.far !== far && PW.CarModel && PW.CarModel.farKit) { m.far = far; PW.CarModel.farKit(m, far); }
      const inside = V.activeCam === 'cockpit' && c.id === V.focusId;
      m.helm.visible = !inside; if (m.visor) m.visor.visible = !inside;

      // particles near the camera
      if (dCam < 220 && pDt > 0 && c.state !== 'fin') {
        const cy = Math.cos(yaw), sy = Math.sin(yaw);
        const toW = (lx, lz) => [q.x + lx * cy - lz * sy, q.z + lx * sy + lz * cy], ey = m.root.position.y;
        if (w > 0.12 && v > 15) { // rooster-tail spray
          const nE = Math.min(4, (v / 25) * w * 3 * V.Q.particles * pDt * 30);
          for (let i = 0; i < nE; i++) {
            const [x, z] = toW(-1.8, rnd() < 0.5 ? 0.8 : -0.8);
            V.smoke.emit(x, ey + 0.5, z, -cy * v * 0.25 + (rnd() - 0.5) * 3, 1.5 + rnd() * 2, -sy * v * 0.25 + (rnd() - 0.5) * 3, 0.9 + rnd() * 0.6, 1.2, 4.5, 0.18 * w + 0.05, 0.75, 0.78, 0.82, 0.94, 0);
          }
        }
        if ((m.brk > 0.9 && v > 45 && rnd() < 0.25 * (c.wear > 70 ? 2 : 1)) || (c.manual && manual && PW.Drive.hud.lock && rnd() < 0.85)) { // lock-up smoke
          const [x, z] = toW(1.8, rnd() < 0.5 ? 0.84 : -0.84);
          V.smoke.emit(x, ey + 0.3, z, -cy * 6, 0.8, -sy * 6, 1.2, 0.6, 3.5, 0.45, 0.9, 0.9, 0.92, 0.96, -0.4);
        }
        if (c.manual && manual && (c.spin || 0) > 0.2 && rnd() < 0.35 + 0.6 * c.spin) { // wheelspin (traction.js): smoke off both rear tyres
          const w2 = (race.wx && race.wx.w) || 0, k = c.spin * (1 - 0.6 * w2); // in the wet it's spray, not smoke
          for (const side of [0.82, -0.82]) {
            const [x, z] = toW(-1.75, side);
            V.smoke.emit(x, ey + 0.35, z, -cy * (3 + v * 0.15) + (rnd() - 0.5) * 2, 0.6 + rnd() * 0.8, -sy * (3 + v * 0.15) + (rnd() - 0.5) * 2, 1.0 + rnd() * 0.5, 0.9, 3.8, 0.25 + 0.3 * k, 0.9, 0.9, 0.92, 0.96, -0.3);
          }
        }
        if ((manual && PW.Drive.hud.off) || (c.state === 'dnf' && race.t - c.dnfT < 3)) { // dust
          for (let i = 0; i < 2; i++) { const [x, z] = toW(-1.6, (rnd() - 0.5) * 1.6); V.smoke.emit(x, ey + 0.3, z, (rnd() - 0.5) * 4, 1 + rnd() * 2, (rnd() - 0.5) * 4, 1.5, 1, 3, 0.4, 0.62, 0.52, 0.38, 0.95, 0); }
        }
        if (dm) { // a broken wing scraping the track, smoke from a battered car
          const fwMax = Math.max(dm.fwL, dm.fwR);
          if (fwMax > 0.55 && v > 18 && rnd() < 0.5 * fwMax) {
            const [x, z] = toW(2.9, (dm.fwR > dm.fwL ? 1 : -1) * 0.6);
            V.sparkBurst(x, ey + 0.04, z, cy, sy, v, 4, 0.6);
          }
          if ((dm.floor > 0.55 || dm.susp > 0.7) && rnd() < 0.18) { const [x, z] = toW(-1.4, (rnd() - 0.5) * 0.8); V.smoke.emit(x, ey + 0.5, z, -cy * v * 0.15, 1.2, -sy * v * 0.15, 1.4, 0.8, 3, 0.25, 0.35, 0.35, 0.37, 0.93, -0.3); }
        }
        if (c.crashing && race.t - c.crashing.t0 < 3) { // the crash: tyre smoke, sparks off the barrier
          const u = race.t - c.crashing.t0;
          for (let i = 0; i < 2; i++) { const [x, z] = toW((rnd() - 0.5) * 3, (rnd() - 0.5) * 1.6); V.smoke.emit(x, ey + 0.3, z, (rnd() - 0.5) * 3, 0.8 + rnd(), (rnd() - 0.5) * 3, 1.6 + rnd(), 1.2, 4, 0.5 * (1 - u / 3), 0.88, 0.88, 0.9, 0.9, -0.3); }
          if (u > 0.8 && u < 2) { const [x, z] = toW(1.5, c.crashing.side * 0.9); for (let i = 0; i < 4; i++) V.sparks.emit(x, ey + 0.2, z, (rnd() - 0.5) * 14, 1 + rnd() * 4, (rnd() - 0.5) * 14, 0.3 + rnd() * 0.4, 0.05, 0, 1, 1, 0.7, 0.3, 0.9, 9); }
        }
        // skid-block sparks: flat out on the straights (the car squats onto its plank), over the
        // kerbs, and as the nose dips under heavy braking; much rarer in the wet
        const dryK = w < 0.15 ? 1 : w < 0.45 ? 0.35 : 0, sp = pDt * dryK * (PW.Settings && PW.Settings.get('sparks') === false ? 0 : 1);
        const latNow = m.lat || 0, onKerb = Math.abs(latNow) > 6.9 && Math.abs(latNow) < 9.5;
        if (sp && v > 62 && Math.abs(k) < 1 / 450 && rnd() < sp * (0.4 + (v - 62) * 0.03)) { const [x, z] = toW(-0.6 - rnd() * 1.2, (rnd() - 0.5) * 0.7); V.sparkBurst(x, ey + 0.04, z, cy, sy, v, 10 + (rnd() * 16) | 0); }
        if (sp && onKerb && v > 28 && rnd() < sp * 3) { const [x, z] = toW(-0.4 - rnd(), Math.sign(latNow) * 0.4); V.sparkBurst(x, ey + 0.05, z, cy, sy, v, 10 + (rnd() * 14) | 0, 1.4); }
        if (sp && m.brk > 0.85 && v > 55 && rnd() < sp * 1.6) { const [x, z] = toW(0.4 + rnd() * 0.8, (rnd() - 0.5) * 0.6); V.sparkBurst(x, ey + 0.04, z, cy, sy, v, 8 + (rnd() * 10) | 0, 0.8); }
        if (false) { // old point sparks (kept for reference)
          const [x, z] = toW(-1.2 + rnd() * 1.6, (rnd() - 0.5) * 1.2);
          for (let i = 0; i < 6; i++) V.sparks.emit(x, ey + 0.05, z, -cy * (8 + rnd() * 12) + (rnd() - 0.5) * 6, 1 + rnd() * 3, -sy * (8 + rnd() * 12) + (rnd() - 0.5) * 6, 0.25 + rnd() * 0.35, 0.09, 0, 1, hdr ? 9 : 1, hdr ? 3.5 : 0.7, hdr ? 0.8 : 0.2, 0.97, 9.8);
        }
      }
    }
    V.smoke.update(pDt); V.sparks.update(pDt); V.streaks.update(pDt, V.camera.position);
    V.sparkLight.intensity *= Math.exp(-pDt * 14); // flicker out between bursts
    if (V.ghost) {
      const g = !rp && PW.TimeTrial.ghostState();
      V.ghost.root.visible = !!g;
      if (g) {
        const q = V.P(g.dist, g.lat), pm = V.cars.get(race.player.id);
        V.ghost.root.position.set(q.x, V.E(g.dist), q.z); V.ghost.root.rotation.y = -(q.h + g.psi);
        V.ghost.spin = (V.ghost.spin || 0) + (g.speed * simDt) / 0.36;
        for (const wh of V.ghost.wheels) wh.w.rotation.z = -V.ghost.spin;
        const near = pm.root.position.distanceTo(V.ghost.root.position);
        V.ghost.ghostM.opacity = 0.33 * PW.clamp((near - 2) / 8, 0.25, 1); // fade when overlapping you
        V.ghost.detail.visible = near < V.Q.detail;
      }
    }
    // crews move on race time, so they keep pace at 4x and slow down in slow-mo replays
    if (PW.Crew.ok) PW.Crew.update(race, paused ? 0 : Math.min(simDt, 0.6), hdr, rp ? shown : null);

    const scDist = rp ? (rp.sc >= 0 ? rp.sc : null) : race.flag === 'sc' && race.sc ? race.sc.dist : null;
    if (scDist !== null) {
      const q = V.P(scDist, 0);
      V.sc.visible = true; V.sc.position.set(q.x, V.E(scDist), q.z); V.sc.rotation.y = -q.h;
      const on = Math.floor(ts / 180) % 2, k = hdr ? 12 : 1;
      V.sc.userData.la.color.setRGB(on ? k : 0.1, on ? k * 0.5 : 0.05, 0); V.sc.userData.lb.color.setRGB(0, on ? 0.05 : k * 0.6, on ? 0.1 : k);
    } else V.sc.visible = false;

    // weather look
    V.refreshEnv(PW.clamp(rain * 1.2, 0, 1));
    const grey = tmpC.set(V.todName === 'night' ? 0x0a0e16 : 0x8a929c);
    V.scene.fog.color.copy(V.baseFog).lerp(grey, rain * 0.8);
    V.scene.fog.near = 600 - rain * 520; V.scene.fog.far = 4200 - rain * 3200;
    V.sun.intensity = V.tod.sunI * (1 - rain * 0.7);
    V.hemi.intensity = V.tod.hemi * (1 + rain * 0.3);
    // wet tarmac: darker and glassy, mirroring the sky and lights (puddles fill the texture)
    V.trackMat.roughness = 1 - w * 0.62; // a film of water, not a mirror: under a grey sky a glassy road read as white concrete
    V.trackMat.metalness = w * 0.12;
    { const k = (V.trackBase || 1) * (1 - w * 0.62), tt = V.trackTint || [1, 1, 1], d = 1 - w; V.trackMat.color.setRGB(k * (1 + (tt[0] - 1) * d), k * (1 + (tt[1] - 1) * d), k * (1 + (tt[2] - 1) * d)); } // water darkens tarmac a lot; dry, it is warm grey
    V.trackMat.envMapIntensity = (V.todName === 'golden' || V.todName === 'dusk' ? 0.4 : V.todName === 'night' ? 0.75 : 0.32) + w * 0.4; // dry tarmac barely mirrors the (blue) sky; with a low sun the shaded road would turn navy
    V.trackMat.normalScale.setScalar(0.55 * (1 - w * 0.8));
    V.updateGlints(race, w, rp);
    if (V.water) { V.water.offset.x += pDt * 0.004; V.water.offset.y += pDt * 0.002; }
    if (V.rotors) for (const r of V.rotors) r.m.rotation.z += pDt * r.w;
    if (V.clouds && V.clouds.visible) for (const c of V.clouds.children) c.material.color.set(V.tod.cloud).lerp(grey, rain * 0.8);
    PW.Atmos.update(V, race, dtReal, paused);

    // director & cameras
    let focus = race.cars[V.focusId] || race.player, cam = 'grid';
    if (rp) {
      // replay shots: low tracking camera alongside, low chase, trackside zoom at the pass point
      cam = rp.cam.mode; focus = race.cars[rp.cam.focus];
      const m = V.cars.get(focus.id), p = m.root.position, fw = tmpV.set(Math.cos(m.yaw), 0, Math.sin(m.yaw));
      const snap = rp.cut, ease = (a) => (snap ? 1 : Math.min(1, dtReal * a));
      const pitBox = rp.cam.box != null ? PW.Crew.teams[rp.cam.box].car : null, psd = tr.pitSide;
      const atBox = (lx, lz) => [pitBox.x + lx * Math.cos(pitBox.h) - lz * Math.sin(pitBox.h), pitBox.z + lx * Math.sin(pitBox.h) + lz * Math.cos(pitBox.h)];
      if (cam === 'rpitin') { // up the lane from the box: the car drives past us into its box
        const [x, z] = atBox(-15, -psd * 5.5), [lx, lz] = atBox(1.5, psd * 1.5);
        V.camera.fov = 40;
        V.camPos.lerp(tmpV2.set(x, 2.6, z), ease(4));
        V.camLook.lerp(tmpV2.set(lx, 0.6, lz).lerp(tmpV.set(p.x, 0.6, p.z), 0.35), ease(5));
      } else if (cam === 'rpitwide') { // front corner of the box, following the car out
        const [x, z] = atBox(10.5, -psd * 7.5);
        V.camera.fov = 38;
        V.camPos.lerp(tmpV2.set(x, 3.8, z), ease(4));
        V.camLook.lerp(tmpV2.copy(p).setY(p.y + 0.5), ease(6));
      } else if (cam === 'rpitover') { // overhead, looking down on the crew
        const drift = Math.sin(ts / 2600) * 0.6, [x, z] = atBox(1.2 + drift, -psd * 2.2), [lx, lz] = atBox(0.1, psd * 0.3);
        V.camera.fov = 52;
        V.camPos.lerp(tmpV2.set(x, 10.5, z), ease(3));
        V.camLook.lerp(tmpV2.set(lx, 0.2, lz), ease(6));
      } else if (cam === 'rpitside') { // low, from the fast lane, across the car to the garage
        // between the pit wall (7.5 m away) and the car, just above wall height
        const [x, z] = atBox(-1.8, -psd * 5.5), [lx, lz] = atBox(0.3, psd * 0.6);
        V.camera.fov = 46;
        V.camPos.lerp(tmpV2.set(x, 1.7, z), ease(3));
        V.camLook.lerp(tmpV2.set(lx, 0.55, lz), ease(6));
      } else if (cam === 'rside') {
        const side = m.lat > 0 ? 1 : -1; // on the overtaking car's side
        V.camera.fov = 38;
        V.camPos.lerp(tmpV2.set(p.x - fw.z * 8.5 * side + fw.x * 2, 1.0, p.z + fw.x * 8.5 * side + fw.z * 2), ease(6));
        V.camLook.lerp(tmpV2.copy(p).addScaledVector(fw, -1.5).setY(p.y + 0.55), ease(10));
      } else if (cam === 'rchase') {
        V.camera.fov = 48;
        V.camPos.lerp(tmpV2.copy(p).addScaledVector(fw, -9.5).setY(p.y + 1.5), ease(7));
        V.camLook.lerp(tmpV2.copy(p).addScaledVector(fw, 14).setY(p.y + 0.8), ease(10));
      } else {
        if (snap || !V.rtvPos) {
          const k = tr.kap[Math.floor(PW.mod(rp.cam.s, L) / tr.ds) % tr.K], q = V.P(rp.cam.s, (Math.abs(k) > 1 / 500 ? -Math.sign(k) : 1) * 12.5);
          V.rtvPos = new T.Vector3(q.x, 1.4, q.z);
        }
        V.camPos.copy(V.rtvPos);
        V.camLook.lerp(tmpV2.copy(p).setY(p.y + 0.7), ease(12));
        V.camera.fov = PW.clamp((2 * Math.atan(5.5 / V.camPos.distanceTo(p)) * 180) / Math.PI, 6, 60);
      }
      V.wheel.g.visible = false;
    } else if (V.shot === 'grid') {
      const q = V.P(34, 0), bq = V.P(-90, 0), sweep = Math.min(1, (V.gridT += dtReal) / 9);
      V.camera.fov = 36;
      V.camPos.set(q.x + q.nx * (10 - sweep * 6), 2 + sweep * 3.5, q.z + q.nz * (10 - sweep * 6));
      V.camLook.set(bq.x, 0.6, bq.z);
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
          V.dir.mode = mr < 0.42 ? 'tv' : mr < 0.6 ? 'chase' : mr < 0.72 ? 'cockpit' : mr < 0.84 ? 'onboard' : 'heli';
          V.spot = null;
        }
        focus = race.cars[V.focusId];
      }
      cam = V.mode === 'director' ? V.dir.mode : V.mode;
      const pl = race.player, pp = pl && pl.state === 'pit' && pl.pit;
      if (V.mode === 'director' && pp && (pp.phase === 'stop' || (pp.phase === 'in' && pp.box - pl.dist < 120) || (pp.phase === 'out' && pl.dist - pp.box < 25))) { cam = 'pitcam'; focus = pl; }
      const m = V.cars.get(focus.id), p = m.root.position;
      m.root.updateMatrixWorld(true);
      const fw = tmpV.set(Math.cos(m.yaw), 0, Math.sin(m.yaw));
      const kmh = (focus.speed || 0) * 3.6, ease = (a) => Math.min(1, dtReal * a);
      if (cam === 'chase') {
        const drv = focus.manual, H = PW.Drive ? PW.Drive.hud : {};
        // a camera on a spring: it trails the car's heading (swinging wide through corners), drops back under
        // acceleration and closes in under braking, sinks and widens with speed, and leans into the turn
        const cs = (V.chase = V.chase || { yaw: m.yaw, acc: 0, roll: 0, t: 0 });
        let dy = m.yaw - cs.yaw; while (dy > Math.PI) dy -= 2 * Math.PI; while (dy < -Math.PI) dy += 2 * Math.PI;
        cs.yaw += dy * ease(drv ? 5.5 : 4); cs.acc += ((m.acc || 0) - cs.acc) * ease(3); cs.t += dtReal;
        const cfw = tmpV3.set(Math.cos(cs.yaw), 0, Math.sin(cs.yaw)), sp = Math.min(1, kmh / 330);
        const back = (drv ? 7.6 : 9.5) + sp * 1.4 + PW.clamp(cs.acc * 0.035, -0.9, 0.7), up = (drv ? 2.55 : 3.1) - sp * 0.55;
        V.camera.fov += ((PW.Settings ? PW.Settings.get('fov') : 56) + kmh * 0.06 + (H.boost ? 4 : 0) - V.camera.fov) * ease(3);
        V.camPos.lerp(p.clone().addScaledVector(cfw, -back).setY(p.y + up), ease(drv ? 11 : 6));
        V.camLook.lerp(p.clone().addScaledVector(fw, 9 + sp * 6).setY(p.y + 0.9), ease(drv ? 14 : 8));
        cs.roll += (PW.clamp(-dy * 1.6, -0.06, 0.06) - cs.roll) * ease(4); V.camRoll = cs.roll;
        // road texture through the chassis: fine vibration with speed, a thump over the kerbs
        const kerb = Math.abs(m.lat || 0) > 6.9 && Math.abs(m.lat || 0) < 9.5 && kmh > 40 ? 1 : 0;
        const vib = sp * 0.012 + kerb * 0.05;
        if (vib) V.camPos.y += (Math.sin(cs.t * 61) * 0.6 + Math.sin(cs.t * 97) * 0.4) * vib;
        const sh = drv && PW.Drive ? PW.Drive.hud.impact * 0.5 + (PW.Drive.hud.off ? 0.06 : 0) : 0;
        if (sh) V.camPos.add(tmpV2.set((Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh));
      } else if (cam === 'cockpit') {
        V.camera.fov = 76 + Math.min(1, kmh / 330) * 6;
        const g = (focus.speed || 0) * (m.steer || 0) * 0.02, vib = Math.min(1, kmh / 300) * 0.004;
        // the driver's head is pushed by g-forces: sideways in corners, forward under braking, back on throttle
        const surge = PW.clamp(-(m.acc || 0) * 0.0018, -0.035, 0.05);
        const K = V.cockpitCam || { x: 0.12, y: 0.99 }; // eyes level with the cockpit rim: lower, its white sides filled half the screen
        V.camPos.copy(m.root.localToWorld(tmpV2.set(K.x + surge, K.y - Math.abs(surge) * 0.4, PW.clamp(-g * 1.4, -0.09, 0.09))));
        V.camRoll = PW.clamp(-g * 0.35, -0.05, 0.05);
        V.camLook.copy(m.root.localToWorld(tmpV2.set(10, 0.45 + (Math.random() - 0.5) * vib * 20, 0)));
      } else if (cam === 'helmet') {
        // just behind the driver's head: the helmet low in the frame under the halo, both front tyres and the road ahead
        const H = V.helmetCam || { x: -0.4, y: 1.21, lx: 8, ly: 0.55, fov: 76, cut: 0.4 };
        V.camera.fov = H.fov + Math.min(1, kmh / 330) * 5;
        const g = (focus.speed || 0) * (m.steer || 0) * 0.02, vib = Math.min(1, kmh / 300) * 0.003;
        const surge = PW.clamp(-(m.acc || 0) * 0.0012, -0.03, 0.04);
        V.camPos.copy(m.root.localToWorld(tmpV2.set(H.x + surge, H.y + (Math.random() - 0.5) * vib, PW.clamp(-g * 0.8, -0.05, 0.05))));
        V.camRoll = PW.clamp(-g * 0.25, -0.04, 0.04);
        V.camLook.copy(m.root.localToWorld(tmpV2.set(H.lx, H.ly + (Math.random() - 0.5) * vib * 10, 0)));
      } else if (cam === 'onboard') {
        V.camera.fov = 72;
        const sh = Math.min(1, kmh / 300) * 0.02;
        V.camPos.copy(p).addScaledVector(fw, -0.42).setY(p.y + 1.3 + (Math.random() - 0.5) * sh);
        V.camLook.copy(p).addScaledVector(fw, 30).setY(p.y + 0.9 + (Math.random() - 0.5) * sh * 4);
      } else if (cam === 'heli') {
        V.heliA += dtReal * 0.12;
        if (PW.TvCams && PW.TvCams.heliFix) PW.TvCams.heliFix(p, dtReal); // swings round or climbs when a tower or a roof is in the way
        V.camera.fov += (34 - V.camera.fov) * ease(2);
        V.camPos.lerp(tmpV2.set(p.x + Math.cos(V.heliA) * 85, p.y + (V.heliH || 60), p.z + Math.sin(V.heliA) * 85), ease(2.5));
        V.camLook.lerp(p.clone().setY(p.y + 1), ease(6));
      } else if (cam === 'pitcam') {
        // fixed broadcast camera at the front corner of the team's box
        const tmB = PW.Crew.teams[PW.TEAMS.indexOf(focus.team)], q = tmB.car, ps = tr.pitSide, ch = Math.cos(q.h), sh = Math.sin(q.h);
        const at = (lx, lz) => [q.x + lx * ch - lz * sh, q.z + lx * sh + lz * ch];
        const [cx2, cz2] = at(10.5, -ps * 7.5), [lx2, lz2] = at(-0.4, ps * 0.6);
        V.camera.fov = 38;
        V.camPos.lerp(tmpV2.set(cx2, 3.8, cz2), ease(4));
        V.camLook.lerp(tmpV2.set(lx2, 0.45, lz2), ease(6));
      } else {
        const s = PW.mod(focus.dist, L), ahead = (sp) => PW.mod(sp.s - s, L);
        const d0 = V.spot ? Math.hypot(V.spot.x - p.x, V.spot.z - p.z) : Infinity;
        if (!V.spot || (ahead(V.spot) > L - 90 && d0 > 60) || d0 > 330) {
          let best = V.spots[0], bd = Infinity;
          for (const sp of V.spots) { const a = ahead(sp); if (a > 30 && a < bd) { bd = a; best = sp; } }
          V.spot = best; V.camLook.copy(p);
        }
        V.camPos.set(V.spot.x, V.spot.y, V.spot.z);
        V.camLook.lerp(tmpV2.copy(p).setY(p.y + 0.8), ease(10));
        V.camera.fov = PW.clamp((2 * Math.atan(7.5 / V.camPos.distanceTo(p)) * 180) / Math.PI, 3.5, 50);
      }
      if (cam === 'cockpit') {
        if (V.wheel.g.parent !== m.root) { m.root.add(V.wheel.g); V.wheel.g.position.set(0.64, 0.71, 0); V.wheel.g.rotation.set(0, -Math.PI / 2, 0); V.wheel.g.scale.setScalar(0.72); }
        V.wheel.g.visible = true;
        V.wheel.g.rotation.z = -(focus.manual ? PW.Drive.input.steer : m.steer / 0.3) * 1.4;
      } else V.wheel.g.visible = false;
    }
    if (V.photo) { // free orbit camera around the chosen car
      const P = V.photo, fc = race.cars[P.focus] || focus, m = V.cars.get(fc.id);
      focus = fc; cam = 'photo';
      const t = tmpV.copy(m.root.position).add(P.pan).setY(m.root.position.y + P.height);
      const cp = Math.cos(P.pitch);
      V.camPos.set(t.x + Math.cos(P.yaw) * cp * P.dist, Math.max(0.15, t.y + Math.sin(P.pitch) * P.dist), t.z + Math.sin(P.yaw) * cp * P.dist);
      V.camLook.copy(t);
      V.camera.fov = P.fov;
      V.wheel.g.visible = false;
    }
    V.activeCam = cam;
    V.camera.position.copy(V.camPos);
    V.camera.lookAt(V.camLook);
    if (V.camRoll && (cam === 'chase' || cam === 'cockpit' || cam === 'helmet')) V.camera.rotateZ(V.camRoll); // lean with the car
    V.camRoll = 0;
    if (V.shake && !V.photo && !paused && !rp) V.shake(V.camera, cam, focus, dtReal); // kerbs, grass, contact (feel.js)
    if (V.photo) V.camera.rotateZ(V.photo.roll);
    V.camera.updateProjectionMatrix();
    V.sky.position.copy(V.camera.position);
    V.skyMat.uniforms.cloudT.value += pDt; // the clouds drift
    PW.Atmos.flareDraw(V, rain, V.photo && V.photo.noFlare);

    // helmet cam: cut away the bodywork right round the camera (the roll hoop behind the driver's head)
    if (PW.CarModel && PW.CarModel.nearCut) PW.CarModel.nearCut.value = cam === 'helmet' && !V.photo ? ((V.helmetCam && V.helmetCam.cut) || 0.4) : 0;
    const tight = cam === 'chase' || cam === 'cockpit' || cam === 'onboard' || cam === 'helmet' || cam === 'grid';
    const scam = V.sun.shadow.camera, ext = tight ? 40 : 70;
    if (scam.right !== ext) { scam.left = scam.bottom = -ext; scam.right = scam.top = ext; scam.updateProjectionMatrix(); }
    V.sun.position.copy(V.camLook).addScaledVector(V.sunDir, 200);
    V.sun.target.position.copy(V.camLook);

    V.rainM.opacity = rain > 0.03 ? 0.18 + rain * 0.4 : 0;
    if (rain > 0.03) {
      const arr = V.rainGeo.attributes.position.array, cp = V.camera.position, fall = paused ? 0 : dtReal * 45;
      const n = Math.floor(V.rainSeed.length * Math.min(1, rain * 1.3));
      for (let i = 0; i < V.rainSeed.length; i++) {
        const d = V.rainSeed[i];
        d[1] -= fall; if (d[1] < 0) d[1] += 60;
        const x = cp.x + d[0] * 0.5, y = cp.y - 20 + d[1], z = cp.z + d[2] * 0.5, j = i * 6;
        if (i < n) { arr[j] = x; arr[j + 1] = y; arr[j + 2] = z; arr[j + 3] = x + 0.15; arr[j + 4] = y + 1.4; arr[j + 5] = z; }
        else { arr[j] = arr[j + 3] = 0; arr[j + 1] = arr[j + 4] = -50; arr[j + 2] = arr[j + 5] = 0; }
      }
      V.rainGeo.attributes.position.needsUpdate = true;
    }
    if (V.lens) V.lens.update(pDt, rain, focus ? focus.speed || 0 : 0, (!PW.Settings || PW.Settings.get('lensRain')) && (cam === 'cockpit' || cam === 'onboard' || cam === 'helmet' || cam === 'chase'));

    if (PW.CarModel && PW.CarModel.zoomLods) PW.CarModel.zoomLods(V.camera, V.scene); // long lenses keep the detailed car models
    const kmhF = focus ? (focus.speed || 0) * 3.6 : 0;
    if (V.post && V.photo) {
      const P = V.photo;
      V.post.render(V.scene, V.camera, {
        exposure: V.tod.exposure * P.exposure, bloom: (V.todName === 'night' ? 0.9 : 0.3) * P.bloom, threshold: V.todName === 'night' ? 0.9 : 2.3,
        vignette: P.vignette, grain: P.grain, blur: 0, sat: P.sat, contrast: P.contrast, tint: tmpC.setRGB(...V.tod.tint).multiply(tmpC2.setRGB(...P.tint)),
        dof: P.dof, focus: V.camPos.distanceTo(V.camLook), aperture: P.aperture, hide: [V.sky, V.clouds, V.rain, V.smoke.points, V.sparks.points, V.streaks.lines],
      });
    } else if (V.post && rp) {
      V.post.render(V.scene, V.camera, {
        exposure: V.tod.exposure * 0.95 * (1 - rain * 0.15), bloom: V.todName === 'night' ? 0.85 : 0.28, threshold: V.todName === 'night' ? 0.95 : 2.3,
        vignette: 0.6, grain: 0.035, blur: 0, sat: 0.92 - rain * 0.2, contrast: 1.12, tint: tmpC.setRGB(...V.tod.tint),
        grade: PW.Settings.get('cinematic') !== false ? 1 : 0, warm: V.todName === 'golden' || V.todName === 'dusk' ? 1 : 0,
      });
    } else if (V.post) {
      // sun shafts, sharpening and speed fringing
      const SG = PW.Settings ? PW.Settings.get : () => true;
      let rays = 0;
      if (SG('sunRays') !== false && !V.Q.cheap && V.todName !== 'night') {
        const sp = tmpV3.copy(V.camera.position).addScaledVector(V.sunDir, 1000).project(V.camera);
        const edge = 1 - PW.clamp((Math.max(Math.abs(sp.x), Math.abs(sp.y)) - 0.9) / 0.7, 0, 1);
        if (sp.z < 1 && edge > 0) {
          rays = edge * (1 - (PW.Atmos.nf || 0)) * (1 - PW.clamp(rain * 3, 0, 1)) * (V.todName === 'golden' ? 0.9 : V.todName === 'dusk' ? 0.7 : 0.45);
          sunUv.set(sp.x * 0.5 + 0.5, sp.y * 0.5 + 0.5);
        }
      }
      const fast = cam === 'chase' || cam === 'cockpit' || cam === 'onboard' || cam === 'helmet' ? PW.clamp((kmhF - 220) / 120, 0, 1) : 0;
      V.postFx = { grade: SG('cinematic') !== false ? 1 : 0, warm: V.todName === 'golden' || V.todName === 'dusk' ? 1 : 0, sun: sunUv, rays, rayCol: tmpC2.set(V.sun.color).lerp(tmpC4.setRGB(1, 1, 1), 0.25), sharp: SG('sharpen') !== false ? (V.quality === 'ultra' ? 0.55 : 0.4) : 0, ca: 0.0012 + fast * 0.006 };
      // heat haze over the far tarmac: on dry, sunny days, mostly at the desert venues
      V.postFx.heat = 0;
      if (V.heatBase > 0 && rain < 0.02 && w < 0.15) {
        V.camera.getWorldDirection(tmpV3); tmpV3.y = 0;
        if (tmpV3.lengthSq() > 1e-4) {
          const hp = tmpV3.normalize().multiplyScalar(3000).add(V.camera.position).setY(V.camera.position.y).project(V.camera);
          if (hp.z < 1 && Math.abs(hp.y) < 1.2) { V.postFx.heat = V.heatBase * (V.quality === 'ultra' ? 1.15 : 1); V.postFx.heatY = hp.y * 0.5 + 0.5; }
        }
      }
      const blur = cam === 'chase' || cam === 'cockpit' || cam === 'onboard' || cam === 'helmet' ? PW.clamp((kmhF - 190) / 140, 0, 1) * (V.quality === 'ultra' ? 0.55 : 0.3) * (!PW.Settings || PW.Settings.get('motionBlur') ? 1 : 0) : 0;
      V.post.render(V.scene, V.camera, {
        exposure: V.tod.exposure * (1 - rain * 0.15), bloom: V.todName === 'night' ? 0.9 : V.todName === 'golden' ? 0.28 : 0.3, threshold: V.todName === 'night' ? 0.9 : V.todName === 'golden' ? 2.4 : 2.3,
        vignette: cam === 'cockpit' ? 0.55 : 0.32, grain: V.quality === 'ultra' ? 0.03 : 0.015, blur,
        sat: 1.18 - rain * 0.28, contrast: 1.1, tint: tmpC.setRGB(...V.tod.tint), ...V.postFx,
      });
    } else {
      V.renderer.setRenderTarget(null);
      V.renderer.toneMappingExposure = V.tod.exposure;
      V.renderer.render(V.scene, V.camera);
    }
    if (!rp && !V.photo && focus && focus.manual && (cam === 'chase' || cam === 'cockpit' || cam === 'onboard' || cam === 'helmet') && !V.Q.cheap && V.quality !== 'low' && PW.Settings && PW.Settings.get('mirror') !== false) V.renderMirror(focus);
    else if (V.mirEl && V.mirEl.style.display !== 'none') { V.mirEl.style.display = 'none'; document.body.classList.remove('mirror-on'); }
    const fm = focus ? V.cars.get(focus.id) : null;
    if (fm && cam === 'cockpit') V.wheel.update(V.telemetry(focus, fm), { drs: fm.drs, pos: 'P' + race.positionOf(focus), lap: `L${Math.min(race.laps, focus.lap + 1)}/${race.laps}` }, ts);
    const fSrc = rp && focus ? { speed: rp.cars[focus.id].speed, state: rp.cars[focus.id].state } : focus;
    return { focus, cam, drs: fm ? fm.drs : false, tel: focus ? V.telemetry(fSrc, fm) : null, camDist: fm ? V.camPos.distanceTo(fm.root.position) : 50 };
  };
})(window.PW);
