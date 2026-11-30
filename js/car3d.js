// PITWALL — detailed single-seater model: sculpted extruded bodywork, aerofoil
// wings, lathe tyres with printed sidewalls, spoked rims with glowing brake
// discs, livery decals, halo, driver, mirrors, T-cam, and a cockpit wheel.
(function (PW) {
  const T = window.THREE, Gx = PW.Gfx;
  const C3 = (PW.Car3D = {});
  if (!T) return;
  let GEO = null, SHARED = null;
  const teamMats = new Map();

  function shape(pts) {
    const s = new T.Shape();
    s.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) { const p = pts[i]; p.length === 4 ? s.quadraticCurveTo(p[0], p[1], p[2], p[3]) : s.lineTo(p[0], p[1]); }
    s.closePath();
    return s;
  }
  function extrude(sh, depth, bevel = 0.02, seg = 3) {
    const g = new T.ExtrudeGeometry(sh, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: seg, curveSegments: 10 });
    g.translate(0, 0, -depth / 2);
    return g;
  }
  function warp(g, fn) {
    const p = g.attributes.position, v = new T.Vector3();
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); fn(v); p.setXYZ(i, v.x, v.y, v.z); }
    g.computeVertexNormals();
    return g;
  }
  const lerpc = (a, b, t) => a + (b - a) * PW.clamp(t, 0, 1);
  function airfoil(chord, th, camber, n = 12) {
    const up = [], lo = [];
    for (let i = 0; i <= n; i++) {
      const t = (i / n) ** 1.6;
      const yt = 5 * th * (0.2969 * Math.sqrt(t) - 0.126 * t - 0.3516 * t * t + 0.2843 * t ** 3 - 0.1015 * t ** 4) * chord;
      const yc = -camber * chord * 4 * t * (1 - t);
      up.push([-t * chord, yc + yt]); lo.push([-t * chord, yc - yt]);
    }
    return shape([...up, ...lo.reverse().slice(1)]);
  }
  function wing(chord, th, camber, span, aoa) {
    const g = extrude(airfoil(chord, th, camber), span, 0);
    g.rotateZ(-aoa);
    return g;
  }

  function geoms() {
    if (GEO) return GEO;
    const nose = warp(extrude(shape([[1.0, 0.26], [1.0, 0.62], [2.2, 0.56, 3.02, 0.34], [3.04, 0.27], [2.4, 0.19, 1.0, 0.26]]), 0.38, 0.03),
      (v) => { v.z *= lerpc(1, 0.42, (v.x - 1.0) / 2.0); });
    const tub = warp(extrude(shape([[-0.75, 0.13], [1.25, 0.2], [1.25, 0.62], [0.8, 0.67], [0.45, 0.6, 0.15, 0.62], [-0.75, 0.66]]), 0.74, 0.05),
      (v) => { v.z *= lerpc(1, 0.62, (v.x + 0.75) / 2.0); });
    const cover = warp(extrude(shape([[-0.25, 0.32], [-0.25, 0.97], [-0.3, 1.07, -0.48, 1.06], [-1.45, 0.92, -2.4, 0.46], [-2.4, 0.3]]), 0.62, 0.05),
      (v) => { v.z *= lerpc(1, 0.32, (-0.25 - v.x) / 2.15); });
    const fin = extrude(shape([[-0.6, 1.0], [-1.6, 1.03, -2.32, 1.0], [-2.32, 0.62], [-0.95, 0.82]]), 0.014, 0);
    const pod = (side) => warp(extrude(shape([[0.38, 0.24], [0.38, 0.63], [-0.45, 0.66, -1.75, 0.36], [-1.75, 0.2], [-0.5, 0.1, 0.38, 0.24]]), 0.42, 0.08, 4),
      (v) => { const t = PW.clamp((0.38 - v.x) / 2.1, 0, 1); v.z = v.z * lerpc(1, 0.55, t) - side * 0.2 * t * t; });
    const floor = extrude(shape([[1.35, 0.38], [0.55, 0.96], [-1.6, 0.99], [-2.3, 0.62], [-2.3, -0.62], [-1.6, -0.99], [0.55, -0.96], [1.35, -0.38]]), 0.035, 0.006);
    floor.rotateX(Math.PI / 2); floor.translate(0, 0.12, 0);
    const halo = new T.TubeGeometry(new T.CatmullRomCurve3([
      new T.Vector3(-0.02, 0.66, 0.33), new T.Vector3(0.22, 0.87, 0.32), new T.Vector3(0.52, 0.93, 0.18), new T.Vector3(0.63, 0.935, 0),
      new T.Vector3(0.52, 0.93, -0.18), new T.Vector3(0.22, 0.87, -0.32), new T.Vector3(-0.02, 0.66, -0.33)]), 40, 0.034, 8);
    const pillar = new T.TubeGeometry(new T.CatmullRomCurve3([new T.Vector3(0.62, 0.935, 0), new T.Vector3(0.8, 0.82, 0), new T.Vector3(0.94, 0.62, 0)]), 10, 0.03, 8);
    const tyre = (w) => {
      const r0 = 0.235, r1 = 0.365, pts = [];
      pts.push(new T.Vector2(r0, -w / 2));
      for (let i = 0; i <= 6; i++) { const a = (i / 6) * Math.PI / 2; pts.push(new T.Vector2(r1 - 0.05 + Math.sin(a) * 0.05, -w / 2 + 0.05 - Math.cos(a) * 0.05)); }
      for (let i = 0; i <= 6; i++) { const a = (i / 6) * Math.PI / 2; pts.push(new T.Vector2(r1 - 0.05 + Math.cos(a) * 0.05, w / 2 - 0.05 + Math.sin(a) * 0.05)); }
      pts.push(new T.Vector2(r0, w / 2));
      const g = new T.LatheGeometry(pts, 40);
      g.rotateX(Math.PI / 2);
      return g;
    };
    const epF = extrude(shape([[0.06, 0.03], [0.06, 0.25], [-0.2, 0.33], [-0.58, 0.33], [-0.64, 0.18], [-0.64, 0.03]]), 0.02, 0.006, 2);
    const epR = extrude(shape([[0.12, 0.3], [0.12, 1.12], [-0.72, 1.14], [-0.78, 0.74], [-0.55, 0.3]]), 0.024, 0.006, 2);
    GEO = {
      nose, tub, cover, fin, podL: pod(1), podR: pod(-1), floor, halo, pillar,
      tyreF: tyre(0.36), tyreR: tyre(0.44),
      rim: new T.CylinderGeometry(0.235, 0.235, 0.3, 24, 1, true).rotateX(Math.PI / 2),
      rimFace: new T.CircleGeometry(0.236, 28), disc: new T.CircleGeometry(0.17, 20),
      fw1: wing(0.46, 0.09, 0.07, 1.92, 0.03), fw2: wing(0.3, 0.09, 0.08, 1.86, 0.32), fw3: wing(0.22, 0.09, 0.08, 1.8, 0.55),
      rw1: wing(0.44, 0.11, 0.06, 1.0, 0.12), rw2: wing(0.3, 0.09, 0.07, 0.98, 0.0), beam: wing(0.22, 0.1, 0.05, 0.9, 0.1),
      epF, epR, inlet: new T.PlaneGeometry(0.36, 0.3).rotateY(Math.PI / 2),
      airInlet: new T.CircleGeometry(0.12, 16).rotateY(Math.PI / 2),
      helmet: new T.SphereGeometry(0.155, 22, 16),
      ring: new T.RingGeometry(0.234, 0.362, 40, 1),
      visor: new T.SphereGeometry(0.158, 20, 6, Math.PI - 0.85, 1.7, 1.12, 0.42),
      unit: new T.CylinderGeometry(0.016, 0.016, 1, 6),
      mirror: new T.BoxGeometry(0.1, 0.055, 0.14), tcam: new T.BoxGeometry(0.16, 0.06, 0.09),
      light: new T.BoxGeometry(0.04, 0.07, 0.16), diffuser: new T.BoxGeometry(0.5, 0.03, 1.1),
      plane: new T.PlaneGeometry(1, 1), pylon: new T.BoxGeometry(0.16, 0.36, 0.05),
    };
    return GEO;
  }

  // printed sidewall: a ring decal (planar UVs), compound colour band + lettering
  function sidewall(colour) {
    return Gx.tex(256, 256, (g) => {
      g.clearRect(0, 0, 256, 256);
      g.translate(128, 128);
      g.fillStyle = '#141414'; g.beginPath(); g.arc(0, 0, 127, 0, 7); g.arc(0, 0, 82, 0, 7, true); g.fill();
      g.strokeStyle = colour; g.lineWidth = 7; g.beginPath(); g.arc(0, 0, 112, 0, 7); g.stroke();
      g.fillStyle = '#e9e9e9'; g.font = '700 13px Arial'; g.textAlign = 'center';
      for (let k = 0; k < 2; k++) {
        const word = 'APEX RACING';
        for (let i = 0; i < word.length; i++) {
          g.save(); g.rotate(k * Math.PI + (i - word.length / 2) * 0.085); g.fillText(word[i], 0, -92); g.restore();
        }
      }
    }, { repeat: false });
  }

  function shared() {
    if (SHARED) return SHARED;
    const cf = Gx.carbon(); cf.repeat.set(4, 4);
    const rimTex = Gx.tex(128, 128, (g) => {
      g.clearRect(0, 0, 128, 128);
      g.translate(64, 64);
      g.fillStyle = '#3a3e45'; g.beginPath(); g.arc(0, 0, 62, 0, 7); g.arc(0, 0, 50, 0, 7, true); g.fill();
      for (let i = 0; i < 10; i++) { g.rotate(Math.PI / 5); g.fillStyle = '#2b2f35'; g.fillRect(-4, 8, 8, 46); }
      g.fillStyle = '#4a4f57'; g.beginPath(); g.arc(0, 0, 13, 0, 7); g.fill();
      g.fillStyle = '#d8b04a'; g.beginPath(); g.arc(0, 0, 6, 0, 7); g.fill();
    }, { repeat: false });
    SHARED = {
      carbon: new T.MeshStandardMaterial({ color: 0x8a9098, map: cf, metalness: 0.3, roughness: 0.42, envMapIntensity: 0.7 }),
      black: new T.MeshStandardMaterial({ color: 0x0c0d10, roughness: 0.6 }),
      rim: new T.MeshStandardMaterial({ color: 0x30343a, metalness: 0.85, roughness: 0.3 }),
      rimFace: new T.MeshStandardMaterial({ map: rimTex, metalness: 0.8, roughness: 0.35, alphaTest: 0.5, side: T.DoubleSide }),
      visor: new T.MeshStandardMaterial({ color: 0x0a0c12, metalness: 0.9, roughness: 0.05 }),
      mirror: new T.MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: 0.02 }),
      rubber: new T.MeshStandardMaterial({ color: 0x0b0b0c, roughness: 0.95, envMapIntensity: 0.25 }),
      tyre: {},
    };
    for (const k in PW.COMPOUNDS) SHARED.tyre[k] = new T.MeshStandardMaterial({ map: sidewall(PW.COMPOUNDS[k].color), roughness: 0.75, transparent: true, alphaTest: 0.5, side: T.DoubleSide });
    return SHARED;
  }

  function teamMaterials(team) {
    if (teamMats.has(team.id)) return teamMats.get(team.id);
    const paint = new T.MeshPhysicalMaterial({ color: team.color, metalness: 0.08, roughness: 0.42, clearcoat: 0.9, clearcoatRoughness: 0.08, envMapIntensity: 0.8 });
    const accent = new T.MeshPhysicalMaterial({ color: team.accent || '#111', metalness: 0.08, roughness: 0.45, clearcoat: 0.8, clearcoatRoughness: 0.1, envMapIntensity: 0.8 });
    const sponsor = team.name.split(' ')[0].toUpperCase();
    const side = Gx.tex(512, 128, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      g.fillStyle = team.accent || '#111';
      g.beginPath(); g.moveTo(0, 70); g.lineTo(w, 30); g.lineTo(w, 58); g.lineTo(0, 98); g.fill();
      g.font = '900 italic 54px Titillium Web, Arial Black, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineWidth = 6; g.strokeStyle = 'rgba(0,0,0,0.35)'; g.strokeText(sponsor, w / 2, 40);
      g.fillStyle = '#ffffff'; g.fillText(sponsor, w / 2, 40);
    }, { repeat: false });
    const m = {
      paint, accent,
      side: new T.MeshStandardMaterial({ map: side, transparent: true, roughness: 0.35, metalness: 0.3, polygonOffset: true, polygonOffsetFactor: -4, depthWrite: false }),
    };
    teamMats.set(team.id, m);
    return m;
  }

  function numberMat(num, team) {
    const t = Gx.tex(128, 128, (g) => {
      g.clearRect(0, 0, 128, 128);
      g.font = '900 italic 84px Titillium Web, Arial Black, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineWidth = 10; g.strokeStyle = team.accent || '#000'; g.strokeText(String(num), 64, 68);
      g.fillStyle = '#fff'; g.fillText(String(num), 64, 68);
    }, { repeat: false });
    return new T.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -4, depthWrite: false });
  }

  function helmetMat(team, isFirst) {
    const t = Gx.tex(256, 128, (g, w, h) => {
      g.fillStyle = isFirst ? '#f4f4f4' : team.color; g.fillRect(0, 0, w, h);
      g.fillStyle = team.color; g.fillRect(0, 40, w, 22);
      g.fillStyle = team.accent || '#111'; g.fillRect(0, 62, w, 10);
      g.fillStyle = '#ffd23f'; for (let i = 0; i < 6; i++) g.fillRect(i * 44, 18, 16, 8);
    });
    return new T.MeshPhysicalMaterial({ map: t, roughness: 0.18, metalness: 0.1, clearcoat: 1 });
  }

  // Merge every static part that shares a material role into one geometry
  // (in body space). Geometry is identical for all cars, so it's cached.
  const MERGED = {};
  function mergeParts(list) {
    const pos = [], nor = [], uv = [];
    for (const m of list) {
      m.updateMatrixWorld(true);
      let g = m.geometry.clone().applyMatrix4(m.matrixWorld);
      if (g.index) g = g.toNonIndexed();
      const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv;
      for (let i = 0; i < P.count; i++) {
        pos.push(P.getX(i), P.getY(i), P.getZ(i));
        nor.push(N ? N.getX(i) : 0, N ? N.getY(i) : 1, N ? N.getZ(i) : 0);
        uv.push(U ? U.getX(i) : 0, U ? U.getY(i) : 0);
      }
      g.dispose();
    }
    const out = new T.BufferGeometry();
    out.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    out.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
    out.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    out.computeBoundingSphere();
    return out;
  }
  function consolidate(root, body, detail, roleOf, skip) {
    root.updateMatrixWorld(true);
    for (const [layer, grp] of [['b', body], ['d', detail]]) {
      const byRole = {};
      grp.traverse((o) => {
        if (!o.isMesh || skip.has(o) || o.parent === null) return;
        let p = o.parent; while (p && p !== grp) { if (skip.has(p)) return; if (p === detail && grp === body) return; p = p.parent; }
        const role = roleOf(o.material);
        if (!role) return;
        (byRole[role] = byRole[role] || []).push(o);
      });
      for (const role in byRole) {
        const list = byRole[role], key = layer + role;
        if (!MERGED[key]) {
          const inv = new T.Matrix4().copy(grp.matrixWorld).invert();
          // geometry relative to the group: temporarily express world matrices in group space
          const saved = list.map((m) => m.matrixWorld.clone());
          list.forEach((m) => m.matrixWorld.premultiply(inv));
          MERGED[key] = mergeParts(list.map((m) => ({ ...m, updateMatrixWorld() {}, geometry: m.geometry, matrixWorld: m.matrixWorld })));
          list.forEach((m, i) => m.matrixWorld.copy(saved[i]));
        }
        const mat = list[0].material, shadow = list.some((m) => m.castShadow);
        list.forEach((m) => m.parent.remove(m));
        const merged = new T.Mesh(MERGED[key], mat); merged.castShadow = shadow; merged.userData.shared = true;
        grp.add(merged);
      }
    }
  }

  // build one car; returns handles the view animates
  C3.make = function (car, idx) {
    const G = geoms(), S = shared(), M = teamMats.has(car.team.id) ? teamMats.get(car.team.id) : teamMaterials(car.team);
    const root = new T.Group(), body = new T.Group(), detail = new T.Group();
    root.add(body); body.add(detail);
    const add = (geo, mat, x, y, z, parent = body, shadow = true) => {
      const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = shadow; m.receiveShadow = false; parent.add(m); return m;
    };
    add(G.floor, S.carbon, 0, 0, 0);
    add(G.tub, M.paint, 0, 0, 0);
    add(G.nose, M.paint, 0, 0, 0);
    add(G.cover, M.paint, 0, 0, 0);
    add(G.fin, M.accent, 0, 0, 0, detail, false);
    add(G.podL, M.paint, 0, 0, 0.6); add(G.podR, M.paint, 0, 0, -0.6);
    add(G.inlet, S.black, 0.39, 0.43, 0.6, detail, false); add(G.inlet, S.black, 0.39, 0.43, -0.6, detail, false);
    add(G.airInlet, S.black, -0.24, 0.96, 0, detail, false);
    add(G.diffuser, S.carbon, -2.25, 0.2, 0, detail, false).rotation.z = 0.25;
    add(G.halo, S.carbon, 0, 0, 0);
    add(G.pillar, S.carbon, 0, 0, 0, detail, false);
    // front wing
    const fw = new T.Group(); fw.position.set(3.18, 0, 0); body.add(fw);
    add(G.fw1, M.accent, 0, 0.1, 0, fw); add(G.fw2, M.paint, -0.3, 0.15, 0, fw, false); add(G.fw3, M.paint, -0.44, 0.22, 0, fw, false);
    add(G.epF, M.accent, 0, 0, 0.97, fw, false); add(G.epF, M.accent, 0, 0, -0.97, fw, false);
    add(G.pylon, S.carbon, -0.3, 0.33, 0.1, fw, false); add(G.pylon, S.carbon, -0.3, 0.33, -0.1, fw, false);
    // rear wing
    const rw = new T.Group(); rw.position.set(-2.12, 0, 0); body.add(rw);
    add(G.rw1, M.paint, 0, 0.88, 0, rw); add(G.beam, S.carbon, -0.05, 0.52, 0, rw, false);
    const flap = new T.Group(); flap.position.set(-0.3, 1.03, 0); rw.add(flap);
    add(G.rw2, M.accent, 0, 0, 0, flap, false);
    add(G.epR, M.accent, 0, 0, 0.51, rw); add(G.epR, M.accent, 0, 0, -0.51, rw);
    add(G.pylon, S.carbon, -0.1, 0.62, 0, rw, false);
    const lightM = new T.MeshBasicMaterial({ color: 0x220000 });
    add(G.light, lightM, -2.6, 0.48, 0, body, false);
    // driver, mirrors, T-cam
    const helm = add(G.helmet, helmetMat(car.team, car.id % 2 === 0), 0.22, 0.79, 0, body, true);
    helm.rotation.y = Math.PI; // helmet design faces forward
    add(G.visor, S.visor, 0.22, 0.79, 0, detail, false);
    [0.46, -0.46].forEach((z) => {
      add(G.mirror, M.paint, 0.62, 0.7, z, detail, false);
      const mg = add(G.plane, S.mirror, 0.567, 0.7, z, detail, false); mg.scale.set(0.12, 0.045, 1); mg.rotation.y = -Math.PI / 2;
    });
    add(G.tcam, new T.MeshStandardMaterial({ color: car.id % 2 === 0 ? 0xffd23f : 0x111111, roughness: 0.4 }), -0.42, 1.1, 0, detail, false);
    // livery decals
    const num = PW.NUMBERS[idx % PW.NUMBERS.length], nm = numberMat(num, car.team);
    const nose = add(G.plane, nm, 2.15, 0.545, 0, detail, false); nose.scale.set(0.24, 0.24, 1); nose.rotation.set(-Math.PI / 2, 0, -Math.PI / 2);
    const eng = add(G.plane, nm, -1.2, 0.62, 0.268, detail, false); eng.scale.set(0.3, 0.3, 1);
    const eng2 = add(G.plane, nm, -1.2, 0.62, -0.268, detail, false); eng2.scale.set(0.3, 0.3, 1); eng2.rotation.y = Math.PI;
    [1, -1].forEach((side) => {
      const sd = add(G.plane, M.side, -0.25, 0.42, side * 0.832, body, false); sd.scale.set(1.2, 0.3, 1);
      sd.rotation.y = side > 0 ? 0 : Math.PI;
    });
    // wheels
    const wheels = [], discs = [];
    [[1.82, 0.84, 0], [1.82, -0.84, 0], [-1.6, 0.81, 1], [-1.6, -0.81, 1]].forEach(([x, z, rear]) => {
      const pivot = new T.Group(); pivot.position.set(x, 0.365, z); root.add(pivot);
      const w = new T.Group(); pivot.add(w);
      const fine = new T.Group(); w.add(fine);
      const tyre = new T.Mesh(rear ? G.tyreR : G.tyreF, S.rubber); tyre.castShadow = true; w.add(tyre);
      const hw = (rear ? 0.44 : 0.36) / 2 + 0.002, rings = [];
      [1, -1].forEach((sd) => { const rg = new T.Mesh(G.ring, S.tyre.M); rg.position.z = sd * hw; if (sd < 0) rg.rotation.y = Math.PI; fine.add(rg); rings.push(rg); });
      const rim = new T.Mesh(G.rim, S.rim); rim.scale.z = rear ? 1.3 : 1.1; fine.add(rim);
      const face = new T.Mesh(G.rimFace, S.rimFace); face.position.z = Math.sign(z) * (rear ? 0.19 : 0.16); if (z < 0) face.rotation.y = Math.PI; fine.add(face);
      const dm = new T.MeshStandardMaterial({ color: 0x2a2a2a, emissive: 0xff4a10, emissiveIntensity: 0, metalness: 0.7, roughness: 0.4 });
      const disc = new T.Mesh(G.disc, dm); disc.position.z = Math.sign(z) * (rear ? 0.12 : 0.1); if (z < 0) disc.rotation.y = Math.PI; fine.add(disc);
      discs.push(dm);
      wheels.push({ pivot, w, tyre, rings, fine, front: !rear });
      // wishbones
      const hub = new T.Vector3(x, 0.365, z);
      [[x + 0.25, 0.5], [x - 0.3, 0.3]].forEach(([ix, iy]) => {
        const inner = new T.Vector3(ix, iy, Math.sign(z) * 0.3);
        const dir = hub.clone().sub(inner), len = dir.length();
        const a = new T.Mesh(G.unit, S.carbon); a.scale.y = len;
        a.position.copy(inner).addScaledVector(dir, 0.5);
        a.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir.normalize());
        detail.add(a);
      });
    });
    const visorMesh = detail.children.find((o) => o.material === S.visor);
    const roles = new Map([[M.paint, 'paint'], [M.accent, 'accent'], [S.carbon, 'carbon'], [S.black, 'black'], [S.mirror, 'mirror']]);
    consolidate(root, body, detail, (mat) => roles.get(mat), new Set([flap, fw, rw].filter(Boolean).length ? [flap] : []));
    return { root, body, detail, flap, wheels, discs, lightM, tyreKey: 'M', helm, visor: visorMesh, setCompound(c) { if (this.tyreKey !== c) { this.tyreKey = c; for (const wh of wheels) wh.rings.forEach((r) => (r.material = S.tyre[c])); } } };
  };

  // cockpit steering wheel with a live display
  C3.makeWheel = function () {
    const G = geoms(), S = shared();
    const g = new T.Group();
    const frame = new T.Shape();
    frame.moveTo(-0.15, -0.07); frame.lineTo(0.15, -0.07); frame.quadraticCurveTo(0.17, 0.0, 0.14, 0.08); frame.lineTo(-0.14, 0.08); frame.quadraticCurveTo(-0.17, 0.0, -0.15, -0.07);
    const body = new T.Mesh(new T.ExtrudeGeometry(frame, { depth: 0.03, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2 }), S.carbon);
    g.add(body);
    const grip = new T.MeshStandardMaterial({ color: 0x1b1d22, roughness: 0.9 });
    [-1, 1].forEach((s) => { const h = new T.Mesh(new T.CylinderGeometry(0.03, 0.03, 0.14, 10), grip); h.position.set(s * 0.15, -0.005, 0.015); g.add(h); });
    const dc = document.createElement('canvas'); dc.width = 256; dc.height = 128;
    const dt = new T.CanvasTexture(dc); dt.encoding = T.sRGBEncoding;
    const disp = new T.Mesh(new T.PlaneGeometry(0.13, 0.065), new T.MeshBasicMaterial({ map: dt, toneMapped: false }));
    disp.position.set(0, 0.005, 0.042); g.add(disp);
    const leds = [];
    for (let i = 0; i < 10; i++) {
      const m = new T.MeshBasicMaterial({ color: 0x111111, toneMapped: false });
      const l = new T.Mesh(new T.CircleGeometry(0.006, 8), m); l.position.set(-0.063 + i * 0.014, 0.058, 0.042); g.add(l); leds.push(m);
    }
    const ledCol = [0x2fd161, 0x2fd161, 0x2fd161, 0xff2a1f, 0xff2a1f, 0xff2a1f, 0xff2a1f, 0x3b8bff, 0x3b8bff, 0x3b8bff];
    let last = 0;
    return {
      g,
      update(tel, extra, now) {
        const lit = Math.round(PW.clamp((tel.rpm - 6500) / 5500, 0, 1) * 10);
        leds.forEach((m, i) => m.color.setHex(i < lit ? ledCol[i] : 0x111111));
        if (now - last < 100) return;
        last = now;
        const c = dc.getContext('2d');
        c.fillStyle = '#05070a'; c.fillRect(0, 0, 256, 128);
        c.fillStyle = '#ffd23f'; c.font = '700 70px JetBrains Mono, monospace'; c.textAlign = 'center'; c.fillText(String(tel.gear), 128, 82);
        c.font = '600 26px JetBrains Mono, monospace'; c.fillStyle = '#fff'; c.textAlign = 'left'; c.fillText(Math.round(tel.kmh), 10, 40);
        c.textAlign = 'right'; c.fillStyle = extra.drs ? '#2fd161' : '#445'; c.fillText('DRS', 246, 40);
        c.fillStyle = '#9aa4b5'; c.font = '600 20px JetBrains Mono, monospace'; c.textAlign = 'left'; c.fillText(extra.pos, 10, 116);
        c.textAlign = 'right'; c.fillText(extra.lap, 246, 116);
        dt.needsUpdate = true;
      },
    };
  };
})(window.PW);
