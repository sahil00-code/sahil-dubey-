// PITWALL — garage showroom for the main menu: your car on a turntable with
// two rivals, neon light tubes, LED wall and a mirror-polished floor.
(function (PW) {
  const T = window.THREE, Gx = PW.Gfx;
  const SR = (PW.Showroom = { ok: !!T, render() {}, setTeam() {} });
  if (!T) return;

  function mkCar(team, idx, mirror, livery) {
    const car = { team, id: idx * 2, color: team.color, livery: livery || null, num: livery && livery.num != null ? livery.num : undefined };
    const m = PW.Car3D.make(car, idx);
    m.wheels.forEach((w, i) => { if (w.front) w.pivot.rotation.y = 0.32; });
    if (mirror) m.root.scale.y = -1;
    return m;
  }

  SR.build = function () {
    const V = PW.View3D;
    if (!V.renderer) V.init(document.getElementById('view3d'), document.getElementById('lens'));
    const scene = (SR.scene = new T.Scene());
    scene.background = new T.Color(0x020306);
    scene.fog = new T.FogExp2(0x05060c, 0.032); // smoky hall
    SR.camera = new T.PerspectiveCamera(34, 1, 0.1, 200);
    const hdr = V.post ? 7 : 1.4;

    // environment for reflections on the paint: a dark room with glowing strips
    const env = new T.Scene();
    env.add(new T.Mesh(new T.SphereGeometry(30, 16, 8), new T.MeshBasicMaterial({ color: 0x0b0d14, side: T.BackSide })));
    [[0xff2a1f, -1], [0x3b6bff, 1], [0xffffff, 0]].forEach(([c, x], i) => {
      const s = new T.Mesh(new T.BoxGeometry(x ? 1 : 26, x ? 16 : 1, x ? 26 : 1), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(i === 2 ? 3 : 2.2) }));
      s.position.set(x * 12, i === 2 ? 14 : 4, i === 2 ? 0 : -4); env.add(s);
    });
    const tm = V.renderer.toneMapping, oe = V.renderer.outputEncoding;
    V.renderer.toneMapping = T.NoToneMapping; V.renderer.outputEncoding = T.LinearEncoding;
    SR.envRT = V.pmrem.fromScene(env, 0.04);
    V.renderer.toneMapping = tm; V.renderer.outputEncoding = oe;
    scene.environment = SR.envRT.texture;

    scene.add(new T.HemisphereLight(0x5a66c8, 0x030303, 0.22));
    const key = new T.SpotLight(0xffffff, 3.2, 40, 0.55, 0.6, 1.2); key.position.set(0, 14, 3); key.target.position.set(0, 0, 0); scene.add(key, key.target);
    const k2 = new T.SpotLight(0xfff0e0, 1.6, 40, 0.5, 0.7, 1.2); k2.position.set(-7, 12, 2); k2.target.position.set(-5.2, 0, -2.4); scene.add(k2, k2.target);
    const k3 = new T.SpotLight(0xe0ecff, 1.6, 40, 0.5, 0.7, 1.2); k3.position.set(7, 12, 2); k3.target.position.set(5.2, 0, -2.4); scene.add(k3, k3.target);
    SR.rimA = new T.PointLight(0xff2a1f, 2.2, 22); SR.rimA.position.set(-8, 2.5, -6); scene.add(SR.rimA);
    SR.rimB = new T.PointLight(0x3b6bff, 2.2, 22); SR.rimB.position.set(8, 2.5, -6); scene.add(SR.rimB);

    // world above the floor; a mirrored copy below it shows through the glossy floor
    const world = new T.Group(), mirror = new T.Group();
    mirror.scale.y = -1; scene.add(world, mirror);
    const both = (o) => { world.add(o); const c = o.clone(); mirror.add(c); return c; };

    // neon tubes in an arc behind the cars
    SR.tubeMats = [];
    for (let i = 0; i < 18; i++) {
      const a = -1.25 + (i / 17) * 2.5, r = 15 + (i % 2) * 1.5;
      const col = i % 3 === 0 ? 0xff2a1f : i % 3 === 1 ? 0x3b6bff : 0xffffff;
      const m = new T.MeshBasicMaterial({ color: new T.Color(col).multiplyScalar(i % 3 === 2 ? hdr * 0.6 : hdr), fog: false });
      SR.tubeMats.push({ m, base: m.color.clone(), ph: i * 0.7 });
      const t = new T.Mesh(new T.CylinderGeometry(0.07, 0.07, 7 + (i % 4), 8), m);
      t.position.set(Math.sin(a) * r, 3.5 + (i % 4) / 2, -Math.cos(a) * r);
      both(t);
    }
    // LED wall with horizontal light lines
    const wallT = Gx.tex(1024, 256, (g, w, h) => {
      g.fillStyle = '#07080d'; g.fillRect(0, 0, w, h);
      for (let y = 18; y < h; y += 26) { g.fillStyle = y % 52 ? '#1d2130' : '#2a1012'; g.fillRect(0, y, w, 3); }
      g.font = '900 italic 120px Titillium Web, Arial Black, Arial'; g.textAlign = 'center'; g.fillStyle = 'rgba(225,6,0,0.18)'; g.fillText('PITWALL', w / 2, 170);
    });
    const wall = new T.Mesh(new T.CylinderGeometry(19, 19, 12, 64, 1, true, Math.PI * 0.62, Math.PI * 0.76),
      new T.MeshStandardMaterial({ map: wallT, emissive: 0xffffff, emissiveMap: wallT, emissiveIntensity: V.post ? 1.6 : 0.8, side: T.BackSide, roughness: 0.9 }));
    wall.position.y = 6; wall.rotation.y = Math.PI; both(wall);
    // ceiling light rings
    for (const [r, y] of [[5.5, 9], [3.6, 9.4]]) {
      const ring = new T.Mesh(new T.TorusGeometry(r, 0.06, 6, 64), new T.MeshBasicMaterial({ color: new T.Color(0xffffff).multiplyScalar(hdr * 0.5), fog: false }));
      ring.rotation.x = Math.PI / 2; ring.position.y = y; world.add(ring);
    }

    // floor: glossy and partly transparent so the mirrored world reads as a reflection
    const floor = new T.Mesh(new T.CircleGeometry(40, 64), new T.MeshStandardMaterial({ color: 0x0a1c4a, roughness: 0.18, metalness: 0.4, transparent: true, opacity: 0.78 }));
    floor.rotation.x = -Math.PI / 2; scene.add(floor);
    const gridT = Gx.tex(512, 512, (g) => { g.strokeStyle = 'rgba(90,150,255,0.16)'; g.lineWidth = 2; for (let i = 0; i <= 512; i += 64) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 512); g.moveTo(0, i); g.lineTo(512, i); g.stroke(); } });
    gridT.repeat.set(10, 10);
    const grid = new T.Mesh(new T.CircleGeometry(40, 64), new T.MeshBasicMaterial({ map: gridT, transparent: true, depthWrite: false }));
    grid.rotation.x = -Math.PI / 2; grid.position.y = 0.004; scene.add(grid);
    SR.glowM = new T.MeshBasicMaterial({ map: Gx.soft('rgba(255,255,255,0.85)', 'rgba(255,255,255,0)'), transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: 0.55 });
    const glow = new T.Mesh(new T.PlaneGeometry(12, 12), SR.glowM); glow.rotation.x = -Math.PI / 2; glow.position.y = 0.01; scene.add(glow);
    // the blue light pool the whole line-up stands in
    const pool = new T.Mesh(new T.PlaneGeometry(34, 16), new T.MeshBasicMaterial({ map: Gx.soft('rgba(60,120,255,0.9)', 'rgba(20,60,255,0)'), transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: 0.55, color: new T.Color(1, 1, 1).multiplyScalar(V.post ? 1.4 : 0.8) }));
    pool.rotation.x = -Math.PI / 2; pool.position.set(0, 0.008, -1); scene.add(pool);
    const blueFill = new T.PointLight(0x3b6bff, 1.6, 30); blueFill.position.set(0, 1.2, 6); scene.add(blueFill);
    // turntable
    SR.ringM = new T.MeshBasicMaterial({ color: new T.Color(0xff2a1f).multiplyScalar(hdr * 0.6) });
    const ring = new T.Mesh(new T.TorusGeometry(3.4, 0.035, 6, 96), SR.ringM); ring.rotation.x = Math.PI / 2; ring.position.y = 0.03; scene.add(ring);
    const plate = new T.Mesh(new T.CylinderGeometry(3.35, 3.35, 0.05, 64), new T.MeshStandardMaterial({ color: 0x0d0f16, roughness: 0.3, metalness: 0.6 }));
    plate.position.y = 0.02; scene.add(plate);
    const shadowM = new T.MeshBasicMaterial({ map: Gx.soft('rgba(0,0,0,0.85)', 'rgba(0,0,0,0)'), transparent: true, depthWrite: false });
    SR.shadow = (x, z, r) => { const s = new T.Mesh(new T.PlaneGeometry(7, 3), shadowM); s.rotation.x = -Math.PI / 2; s.rotation.z = r; s.position.set(x, 0.06, z); scene.add(s); };
    SR.shadow(-5.9, -1.4, -0.6); SR.shadow(5.9, -1.4, 0.6);

    // aluminium truss towers with neon tubes clipped on, like a launch-event stage
    const trussM = new T.MeshStandardMaterial({ color: 0x8a8f99, metalness: 0.8, roughness: 0.35 });
    const tube = (h) => new T.CylinderGeometry(0.035, 0.035, h, 6);
    [[-9.5, -7], [-4, -10.5], [4, -10.5], [9.5, -7]].forEach(([x, z], ti) => {
      const g = new T.Group(); g.position.set(x, 0, z);
      for (const [a, b] of [[-0.25, -0.25], [0.25, -0.25], [-0.25, 0.25], [0.25, 0.25]]) { const m = new T.Mesh(tube(9), trussM); m.position.set(a, 4.5, b); g.add(m); }
      for (let y = 0.3; y < 9; y += 0.6) for (const [dx, dz, ry] of [[0, -0.25, 0], [0, 0.25, 0], [-0.25, 0, Math.PI / 2], [0.25, 0, Math.PI / 2]]) {
        const d = new T.Mesh(tube(0.75), trussM); d.position.set(dx, y + 0.3, dz); d.rotation.set(0, ry, ((y * 10) | 0) % 2 ? 0.86 : -0.86); g.add(d);
      }
      const col = ti % 2 ? 0x3b6bff : 0xff2a1f, nm = new T.MeshBasicMaterial({ color: new T.Color(col).multiplyScalar(hdr), fog: false });
      const neon = new T.Mesh(new T.CylinderGeometry(0.06, 0.06, 4.5, 8), nm); neon.position.set(0.38, 4.2, 0.3); g.add(neon);
      SR.tubeMats.push({ m: nm, base: nm.color.clone(), ph: ti * 1.7 });
      both(g);
    });
    // drifting haze, lit pink and blue by the neon
    SR.haze = [];
    const hazeT = Gx.soft('rgba(255,255,255,0.55)', 'rgba(255,255,255,0)');
    for (let i = 0; i < 14; i++) {
      const hm = new T.MeshBasicMaterial({ map: hazeT, transparent: true, depthWrite: false, opacity: 0.09 + Math.random() * 0.06, color: i % 3 ? 0x9a5a8a : 0x4a62c8, fog: false });
      const h = new T.Mesh(new T.PlaneGeometry(9, 5), hm);
      h.position.set((Math.random() - 0.5) * 22, 1.2 + Math.random() * 3.5, -3 - Math.random() * 9);
      scene.add(h); SR.haze.push({ h, sp: 0.15 + Math.random() * 0.25, ph: Math.random() * 6 });
    }

    // side cars (fixed), centre car set per team
    SR.world = world; SR.mirrorG = mirror;
    SR.side = [];
    SR.centre = null; SR.team = null; SR.t = 0; SR.spin = -0.6;
    SR.built = true;
  };

  SR.setTeam = function (teamId) {
    if (!SR.built) SR.build();
    if (SR.team === teamId) return;
    SR.team = teamId;
    const team = PW.TEAMS.find((t) => t.id === teamId) || PW.TEAMS[0], idx = PW.TEAMS.indexOf(team);
    // remove old cars
    for (const m of [SR.centre, SR.centreM, ...SR.side]) if (m) m.root.parent.remove(m.root);
    SR.buildCentre(team, idx);
    const rivals = [PW.TEAMS[(idx + 1) % PW.TEAMS.length], PW.TEAMS[(idx + 2) % PW.TEAMS.length]];
    SR.side = [];
    rivals.forEach((t, k) => {
      const x = k ? 5.9 : -5.9, yaw = k ? 2.55 : 0.6;
      for (const mir of [false, true]) {
        const m = mkCar(t, PW.TEAMS.indexOf(t), mir);
        m.root.position.set(x, 0, -1.4); m.root.rotation.y = yaw; SR.scene.add(m.root); SR.side.push(m);
      }
    });
    const c = new T.Color(team.color);
    SR.glowM.color.copy(c);
    SR.rimA.color.copy(c);
    SR.ringM.color.copy(c).multiplyScalar(PW.View3D.post ? 4 : 1.2);
  };

  // your car on the turntable, in your own livery when it's switched on
  SR.buildCentre = function (team, idx) {
    for (const m of [SR.centre, SR.centreM]) if (m && m.root.parent) m.root.parent.remove(m.root);
    const liv = PW.Livery && PW.Livery.active();
    SR.centre = mkCar(team, idx, false, liv); SR.centreM = mkCar(team, idx, true, liv);
    SR.scene.add(SR.centre.root); SR.scene.add(SR.centreM.root);
    for (const m of [SR.centre, SR.centreM]) m.root.rotation.y = SR.spin;
  };
  SR.refreshCentre = function () {
    if (!SR.built || !SR.team) return;
    const team = PW.TEAMS.find((t) => t.id === SR.team) || PW.TEAMS[0];
    SR.buildCentre(team, PW.TEAMS.indexOf(team));
  };

  SR.render = function (dt) {
    const V = PW.View3D;
    if (!SR.built) return;
    const cv = V.canvas;
    if (!V.renderer || !cv.clientWidth) return;
    if (SR.w !== cv.clientWidth || SR.h !== cv.clientHeight) { SR.w = cv.clientWidth; SR.h = cv.clientHeight; V.resize(); }
    SR.t += dt;
    SR.spin += dt * 0.22;
    for (const m of [SR.centre, SR.centreM]) if (m) m.root.rotation.y = SR.spin;
    for (const tb of SR.tubeMats) tb.m.color.copy(tb.base).multiplyScalar(0.75 + 0.25 * Math.sin(SR.t * 1.4 + tb.ph));
    if (SR.haze) for (const z of SR.haze) { z.h.position.x += Math.sin(SR.t * 0.1 + z.ph) * z.sp * dt; z.h.position.y += Math.cos(SR.t * 0.13 + z.ph) * 0.05 * dt; z.h.quaternion.copy(SR.camera.quaternion); }
    const narrow = SR.w / SR.h < 0.9;
    const a = Math.sin(SR.t * 0.12) * 0.16, r = narrow ? 17 : 14.5;
    const cam = SR.camera;
    cam.aspect = SR.w / SR.h; cam.fov = narrow ? 46 : 34;
    cam.position.set(Math.sin(a) * r, (narrow ? 3.6 : 2.6) + Math.sin(SR.t * 0.2) * 0.2, Math.cos(a) * r);
    cam.lookAt(0, narrow ? -2.4 : 1.0, -0.8); // on tall screens aim low so the car sits above the menu
    cam.updateProjectionMatrix();
    if (V.post) {
      V.post.render(SR.scene, cam, { exposure: 1.0, bloom: 1.05, threshold: 0.95, vignette: 0.85, grain: 0.025, blur: 0, sat: 1.15, contrast: 1.12, tint: new T.Color(1, 1, 1), grade: PW.Settings.get('cinematic') !== false ? 1 : 0, sharp: 0.35 });
    } else {
      V.renderer.setRenderTarget(null); V.renderer.toneMappingExposure = 1.1; V.renderer.render(SR.scene, cam);
    }
  };
})(window.PW);
