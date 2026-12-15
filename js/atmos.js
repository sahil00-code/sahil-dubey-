// PITWALL — atmosphere: twilight races (sunset → night as the race runs),
// floodlight pools, sun lens flare, storm clouds, lightning + thunder,
// a drying racing line and reflective puddles.
(function (PW) {
  const T = window.THREE, Gx = PW.Gfx;
  const A = (PW.Atmos = { build() {}, update() {}, flare() {} });
  if (!T) return;
  const rnd = PW.rng(777);
  const COLOR_KEYS = ['top', 'hor', 'ground', 'sun', 'fog', 'cloud'];
  const sstep = (a, b, x) => { const t = PW.clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

  function blend(a, b, s) {
    const o = {};
    for (const k of COLOR_KEYS) o[k] = new T.Color(a[k]).lerp(new T.Color(b[k]), s).getHex();
    for (const k of ['sunI', 'hemi', 'exposure', 'night', 'sunSize']) o[k] = a[k] + (b[k] - a[k]) * s;
    o.tint = a.tint.map((v, i) => v + (b.tint[i] - v) * s);
    const d = new T.Vector3(...a.sunDir).lerp(new T.Vector3(...b.sunDir), s).normalize();
    o.sunDir = [d.x, d.y, d.z];
    return o;
  }

  A.build = function (V, scene, race, P, TOD, todName) {
    const tr = race.track, L = tr.L;
    A.V = V; A.race = race; A.TOD = TOD;
    A.dusk = todName === 'dusk';
    A.nf = todName === 'night' ? 1 : 0; A.s = -1;
    A.flash = 0; A.nextBolt = 4; A.thunder = [];

    // lit materials (garage doors, ad boards, city windows) fade in with the night
    A.lit = [];
    scene.traverse((o) => {
      const ms = o.material ? [].concat(o.material) : [];
      for (const m of ms) if (m.emissiveIntensity > 0.2 && !A.lit.some((x) => x.m === m)) A.lit.push({ m, base: m.emissiveIntensity });
      if (o.isInstancedMesh && o.material.isMeshBasicMaterial && o.material.color.r > 2) A.heads = o.material; // floodlight heads
    });

    // floodlight pools on the tarmac under each tower
    const poolT = Gx.soft('rgba(255,246,225,1)', 'rgba(255,246,225,0)');
    A.poolM = new T.MeshBasicMaterial({ map: poolT, transparent: true, blending: T.AdditiveBlending, depthWrite: false, opacity: 0, color: 0xfff1d8 });
    const poolG = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    const n = Math.floor(L / 110), pools = new T.InstancedMesh(poolG, A.poolM, n * 2);
    const m4 = new T.Matrix4(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0);
    let k = 0;
    for (let i = 0; i < n; i++) {
      const side = i % 2 ? 1 : -1;
      for (const [off, len, wid] of [[0, 90, 46], [55, 60, 32]]) {
        const p = P(i * 110 + off, side * 6);
        m4.compose(new T.Vector3(p.x, 0.07, p.z), q.setFromAxisAngle(up, -p.h), new T.Vector3(len, 1, wid));
        pools.setMatrixAt(k++, m4);
      }
    }
    pools.count = k; pools.renderOrder = 5; pools.frustumCulled = false;
    scene.add(pools);

    // storm deck: low, dark clouds that roll in with the rain
    A.storm = new T.Group();
    const cT = Gx.cloud();
    for (let i = 0; i < 30; i++) {
      const s = new T.Sprite(new T.SpriteMaterial({ map: cT, color: 0x5d6570, transparent: true, depthWrite: false, fog: false, opacity: 0 }));
      const a = rnd() * Math.PI * 2, r = 600 + rnd() * 2200;
      s.position.set(Math.cos(a) * r, 260 + rnd() * 220, Math.sin(a) * r); s.scale.set(1600 + rnd() * 1400, 520 + rnd() * 260, 1);
      A.storm.add(s);
    }
    scene.add(A.storm);

    // drying line: the racing line dries first after rain
    const lineLat = PW.Drive ? PW.Drive.lineLat : () => 0;
    const asph = Gx.asphalt();
    A.dryM = new T.MeshStandardMaterial({ map: asph.map, roughness: 0.95, transparent: true, opacity: 0, depthWrite: false, side: T.DoubleSide, color: 0xdde0e4 });
    const pos = [], uv = [], idx = [];
    let j = 0;
    for (let s = 0; s <= L; s += 4) {
      const ll = lineLat(tr, s), a = P(s, ll - 1.15), b = P(s, ll + 1.15);
      const e = tr.elev(s);
      pos.push(a.x, 0.0575 + e, a.z, b.x, 0.0575 + e, b.z); uv.push(s / 14, 0, s / 14, 1);
      if (j > 0) { const i2 = 2 * j; idx.push(i2 - 2, i2 - 1, i2, i2 - 1, i2 + 1, i2); }
      j++;
    }
    const dg = new T.BufferGeometry();
    dg.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); dg.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    dg.setAttribute('normal', new T.Float32BufferAttribute(new Array(pos.length).fill(0).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    dg.setIndex(idx);
    const dry = new T.Mesh(dg, A.dryM); dry.renderOrder = 2; dry.receiveShadow = true; scene.add(dry);

    // puddles: glossy pools off the racing line that mirror the sky
    const blobT = Gx.tex(128, 128, (g) => {
      for (let i = 0; i < 6; i++) {
        const x = 40 + rnd() * 48, y = 40 + rnd() * 48, r = 18 + rnd() * 26, gr = g.createRadialGradient(x, y, 0, x, y, r);
        gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.7, 'rgba(255,255,255,0.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
      }
    }, { repeat: false });
    A.puddleM = new T.MeshStandardMaterial({ color: 0x0b0e12, roughness: 0.02, metalness: 0.85, envMapIntensity: 1.6, alphaMap: blobT, transparent: true, opacity: 0, depthWrite: false });
    const pud = new T.InstancedMesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), A.puddleM, 90);
    for (let i = 0; i < 90; i++) {
      const s = rnd() * L, side = rnd() < 0.5 ? -1 : 1, p = P(s, side * (3.4 + rnd() * 3.2));
      if (tr.elev(s) > 0.2) { m4.makeScale(0, 0, 0); pud.setMatrixAt(i, m4); continue; }
      m4.compose(new T.Vector3(p.x, 0.059, p.z), q.setFromAxisAngle(up, rnd() * 6), new T.Vector3(2.5 + rnd() * 5, 1, 1.6 + rnd() * 3));
      pud.setMatrixAt(i, m4);
    }
    pud.renderOrder = 3; pud.frustumCulled = false; scene.add(pud);

    // lens flare overlay
    A.flareCv = document.getElementById('flare');
  };

  // per frame: time of day, lights, storm, lightning, drying, puddles
  A.update = function (V, race, dt, paused) {
    const rain = race.wx.rain, w = race.wx.w;
    // twilight: golden → night over the race
    if (A.dusk) {
      const prog = race.over ? 1 : PW.clamp(race.leadDist / race.track.L / race.laps, 0, 1);
      const s = sstep(0.12, 0.88, prog);
      if (Math.abs(s - A.s) > 0.004) {
        A.s = s;
        const L = blend(A.TOD.golden, A.TOD.night, s);
        V.tod = L; V.todName = s > 0.55 ? 'night' : 'golden';
        const U = V.skyMat.uniforms;
        U.top.value.set(L.top); U.hor.value.set(L.hor); U.ground.value.set(L.ground); U.sunCol.value.set(L.sun);
        U.sunDir.value.set(...L.sunDir); U.night.value = L.night; U.sunSize.value = L.sunSize; if (L.cloud != null) U.cloudCol.value.set(L.cloud);
        V.sun.color.set(L.sun); V.sunDir.set(...L.sunDir); V.hemi.color.set(L.hor); V.baseFog.set(L.fog);
        A.nf = sstep(0.25, 0.75, s);
        if (V.groundMat) V.groundMat.color.setRGB(1 - 0.6 * s, 1 - 0.55 * s, 1 - 0.5 * s);
        if (Math.abs(s - (A.envS || 0)) > 0.05) { A.envS = s; V.overcastEnv = -1; }
      }
    }
    // floodlights and lit signage
    const nf = A.nf;
    if (A.dusk) for (const x of A.lit) x.m.emissiveIntensity = x.base * (0.08 + 0.92 * nf);
    if (A.heads) A.heads.color.setRGB(0.3 + 13.7 * nf, 0.32 + 12.7 * nf, 0.35 + 10.6 * nf);
    A.poolM.opacity = nf * (V.post ? 0.26 : 0.2) * (1 - rain * 0.3);

    // storm deck rolls in with the rain
    const storm = sstep(0.15, 0.7, rain);
    for (const c of A.storm.children) { c.material.opacity = storm * 0.95; c.material.color.setRGB(0.36 - nf * 0.3, 0.39 - nf * 0.32, 0.44 - nf * 0.34); }

    // lightning in heavy rain
    A.flash = Math.max(0, A.flash - dt * 4);
    if (!paused && rain > 0.6) {
      A.nextBolt -= dt;
      if (A.nextBolt <= 0) {
        A.flash = 1; A.nextBolt = 5 + Math.random() * 12;
        A.thunder.push(0.4 + Math.random() * 2.2);
        if (Math.random() < 0.4) setTimeout(() => (A.flash = 0.8), 140);
      }
    }
    if (!paused) A.thunder = A.thunder.map((t) => t - dt).filter((t) => { if (t <= 0) { if (PW.Audio.thunder) PW.Audio.thunder(); return false; } return true; });
    V.hemi.intensity += A.flash * 3.5;
    V.skyMat.uniforms.overcast.value = Math.max(0, PW.clamp(rain * 1.2, 0, 1) - A.flash * 0.7);

    // drying line appears once the rain stops and the track starts to dry
    const drying = rain < w * 0.5 ? sstep(0.06, 0.25, w) * (1 - sstep(0.45, 0.8, w)) : 0;
    A.dry = (A.dry || 0) + (drying - (A.dry || 0)) * Math.min(1, dt * 0.5);
    A.dryM.opacity = A.dry;
    A.puddleM.opacity = sstep(0.4, 0.85, w) * 0.85;
  };

  // sun flare drawn over the 3D view (day and golden hour only)
  A.flareDraw = function (V, rain, hide) {
    const cv = A.flareCv;
    if (!cv) return;
    const g = cv.getContext('2d'), wv = cv.clientWidth, hv = cv.clientHeight, d = Math.min(2, window.devicePixelRatio || 1);
    if (cv.width !== Math.round(wv * d)) { cv.width = Math.round(wv * d); cv.height = Math.round(hv * d); }
    g.setTransform(d, 0, 0, d, 0, 0);
    g.clearRect(0, 0, wv, hv);
    const strength = (1 - A.nf) * (1 - sstep(0.05, 0.4, rain)) * (V.post ? 1 : 0.6);
    if (hide || strength < 0.02) return;
    const p = V.camera.position.clone().add(V.sunDir.clone().multiplyScalar(1000)).project(V.camera);
    if (p.z > 1 || Math.abs(p.x) > 1.3 || Math.abs(p.y) > 1.3) return;
    const sx = (p.x * 0.5 + 0.5) * wv, sy = (-p.y * 0.5 + 0.5) * hv, cx = wv / 2, cy = hv / 2;
    const edge = 1 - sstep(0.85, 1.3, Math.max(Math.abs(p.x), Math.abs(p.y)));
    const a = strength * edge, warm = V.todName === 'golden';
    const glow = g.createRadialGradient(sx, sy, 0, sx, sy, hv * 0.55);
    glow.addColorStop(0, `rgba(255,${warm ? 210 : 245},${warm ? 150 : 225},${0.55 * a})`); glow.addColorStop(1, 'rgba(255,220,180,0)');
    g.globalCompositeOperation = 'lighter';
    g.fillStyle = glow; g.fillRect(0, 0, wv, hv);
    // streak and ghosts along the line through the centre
    g.fillStyle = `rgba(255,240,220,${0.18 * a})`; g.fillRect(sx - wv * 0.35, sy - 1, wv * 0.7, 2);
    [[0.35, 26, '255,190,120'], [0.65, 14, '160,210,255'], [1.15, 40, '255,150,110'], [1.45, 10, '190,255,200'], [1.8, 60, '150,170,255']].forEach(([t, r, c]) => {
      const x = sx + (cx - sx) * t, y = sy + (cy - sy) * t, gr = g.createRadialGradient(x, y, r * 0.2, x, y, r);
      gr.addColorStop(0, `rgba(${c},${0.16 * a})`); gr.addColorStop(0.75, `rgba(${c},${0.08 * a})`); gr.addColorStop(1, `rgba(${c},0)`);
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    });
    g.globalCompositeOperation = 'source-over';
  };
})(window.PW);
