// PITWALL — single-seater model in two eras. 2026 rules: shorter 3.4 m wheelbase,
// 1.9 m width, narrower tyres, active-aero front and rear wing flaps, no beam
// wing and no front wheel covers. 2024 ("Back to 2024"): 3.6 m wheelbase, 2 m
// width, wider tyres, front wheel covers, curved endplates, spoon rear wing with
// a DRS flap and a beam wing. Lofted fuselage and sidepods with painted
// liveries, thin multi-element aerofoil wings, lathe tyres with printed
// sidewalls, spoked rims with glowing brake discs, halo, driver, mirrors,
// suspension, T-cam, and a cockpit steering wheel.
(function (PW) {
  const T = window.THREE, Gx = PW.Gfx;
  const C3 = (PW.Car3D = {});
  if (!T) return;
  const GEO = {}; let SHARED = null;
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

  // ---------- lofted bodywork ----------
  // Stations are cross-sections along the car (x: tail → nose). Each is a
  // superellipse (half-width w, top, bot, exponent n, centre z). The loft is a
  // smooth skin through them; u runs tail→nose, v runs round the section
  // (0 bottom, .25 left side, .5 top, .75 right side) so a canvas livery maps on.
  function catmull(a, b, c, d, t) { const t2 = t * t, t3 = t2 * t; return 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3); }
  function loft(st, samples = 72, around = 40, caps = true) {
    const keys = ['w', 'top', 'bot', 'n', 'cz'];
    const at = (x) => {
      let k = 0; while (k < st.length - 2 && x > st[k + 1].x) k++;
      const a = st[Math.max(0, k - 1)], b = st[k], c = st[k + 1], d = st[Math.min(st.length - 1, k + 2)];
      const t = PW.clamp((x - b.x) / (c.x - b.x), 0, 1), o = {};
      for (const key of keys) o[key] = catmull(a[key] ?? 0, b[key] ?? 0, c[key] ?? 0, d[key] ?? 0, t);
      o.w = Math.max(0.004, o.w); o.n = Math.max(1.6, o.n);
      return o;
    };
    const x0 = st[0].x, x1 = st[st.length - 1].x, pos = [], uv = [], idx = [];
    for (let i = 0; i <= samples; i++) {
      const u = i / samples, x = x0 + (x1 - x0) * u, o = at(x), cy = (o.top + o.bot) / 2, h = (o.top - o.bot) / 2, e = 2 / o.n;
      for (let j = 0; j <= around; j++) {
        const th = (j / around) * Math.PI * 2, sn = Math.sin(th), cs = Math.cos(th);
        pos.push(x, cy - h * Math.sign(cs) * Math.abs(cs) ** e, o.cz + o.w * Math.sign(sn) * Math.abs(sn) ** e);
        uv.push(u, j / around);
      }
    }
    const row = around + 1;
    for (let i = 0; i < samples; i++) for (let j = 0; j < around; j++) {
      const a = i * row + j, b = a + row;
      idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
    if (caps) for (const [i, flip] of [[0, true], [samples, false]]) { // close the ends with a fan
      const c = pos.length / 3, base = i * row;
      let sx = 0, sy = 0, sz = 0;
      for (let j = 0; j < around; j++) { sx += pos[(base + j) * 3]; sy += pos[(base + j) * 3 + 1]; sz += pos[(base + j) * 3 + 2]; }
      pos.push(sx / around, sy / around, sz / around); uv.push(i / samples, 0.5);
      for (let j = 0; j < around; j++) flip ? idx.push(c, base + j + 1, base + j) : idx.push(c, base + j, base + j + 1);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    return g;
  }
  // thin aerofoil element across the car, swept back and curled up at the tips
  function wingEl(chord, th, camber, span, aoa, up = 0, sweep = 0, droop = 0) {
    const g = new T.ExtrudeGeometry(airfoil(chord, th, camber, 10), { depth: span, steps: 28, bevelEnabled: false, curveSegments: 6 });
    g.translate(0, 0, -span / 2); g.rotateZ(-aoa);
    return warp(g, (v) => {
      const a = Math.abs(v.z) / (span / 2), tip = PW.clamp((a - 0.55) / 0.45, 0, 1);
      v.y += up * tip * tip - droop * Math.max(0, (a - 0.82) / 0.18) ** 2; v.x -= sweep * a * a;
    });
  }
  function plate(pts, t) { const g = extrude(shape(pts), t, 0.004, 1); return g; } // thin curved plate (endplates)

  function geoms(era) {
    if (GEO[era]) return GEO[era];
    const C = era === '2024'; // classic shape
    // fuselage: needle nose → cockpit → roll-hoop airbox → tapering engine cover → gearbox
    const fus = loft([
      { x: -2.5, w: 0.07, top: 0.42, bot: 0.26, n: 2.4 },
      { x: -2.2, w: 0.1, top: 0.5, bot: 0.2, n: 2.6 },
      { x: -1.8, w: 0.15, top: 0.62, bot: 0.15, n: 2.8 },
      { x: -1.3, w: 0.21, top: 0.8, bot: 0.13, n: 3.0 },
      { x: -0.8, w: 0.26, top: 0.97, bot: 0.12, n: 3.0 },
      { x: -0.42, w: 0.28, top: 1.06, bot: 0.11, n: 2.8 },
      { x: -0.15, w: 0.33, top: 0.86, bot: 0.11, n: 3.0 },
      { x: 0.25, w: 0.37, top: 0.7, bot: 0.11, n: 3.2 },
      { x: 0.65, w: 0.35, top: 0.7, bot: 0.12, n: 3.2 },
      { x: 1.05, w: 0.29, top: 0.63, bot: 0.14, n: 3.0 },
      { x: 1.5, w: 0.22, top: 0.54, bot: 0.16, n: 2.8 },
      { x: C ? 2.1 : 2.0, w: 0.16, top: 0.43, bot: 0.17, n: 2.6 },
      { x: C ? 2.7 : 2.55, w: 0.11, top: 0.33, bot: 0.17, n: 2.4 },
      { x: C ? 3.12 : 2.96, w: 0.06, top: 0.25, bot: 0.17, n: 2.2 },
    ], 84, 44);
    // sidepods: high inlet with an undercut beneath, squeezing in (coke bottle) and down (downwash) to the rear
    const pod = (side) => loft([
      { x: -1.9, w: 0.05, top: 0.27, bot: 0.18, n: 2.6, cz: side * 0.27 },
      { x: -1.65, w: 0.11, top: 0.32, bot: 0.17, n: 2.8, cz: side * 0.35 },
      { x: -1.2, w: 0.2, top: 0.41, bot: 0.17, n: 3.0, cz: side * 0.47 },
      { x: -0.7, w: 0.26, top: 0.51, bot: 0.18, n: 3.2, cz: side * 0.57 },
      { x: -0.2, w: 0.29, top: 0.58, bot: 0.21, n: 3.4, cz: side * 0.61 },
      { x: 0.25, w: 0.28, top: 0.62, bot: 0.27, n: 3.6, cz: side * 0.61 },
      { x: 0.5, w: 0.24, top: 0.6, bot: 0.33, n: 3.6, cz: side * 0.6 },
    ], 48, 32, false);
    const inlet = (side) => { // dark recessed mouth at the front of the pod
      const sh = new T.Shape(), w = 0.215, h = 0.12, n = 3.6;
      for (let j = 0; j <= 32; j++) { const th = (j / 32) * Math.PI * 2, c = Math.cos(th), s = Math.sin(th); const zz = w * Math.sign(s) * Math.abs(s) ** (2 / n), yy = h * Math.sign(c) * Math.abs(c) ** (2 / n); j ? sh.lineTo(zz, yy) : sh.moveTo(zz, yy); }
      const g = new T.ShapeGeometry(sh, 4); g.rotateY(Math.PI / 2); g.translate(0.49, 0.465, side * 0.6); return g;
    };
    const floor = C ? extrude(shape([[1.3, 0.36], [0.6, 0.98], [-1.55, 1.0], [-2.3, 0.64], [-2.3, -0.64], [-1.55, -1.0], [0.6, -0.98], [1.3, -0.36]]), 0.025, 0.004)
      : extrude(shape([[1.2, 0.36], [0.6, 0.93], [-1.55, 0.95], [-2.25, 0.62], [-2.25, -0.62], [-1.55, -0.95], [0.6, -0.93], [1.2, -0.36]]), 0.025, 0.004);
    floor.rotateX(Math.PI / 2); floor.translate(0, 0.1, 0);
    const edge = (side) => { const g = plate([[0.4, 0.0], [0.4, 0.05], [-1.5, 0.075], [-1.5, 0.0]], 0.01); g.translate(0, 0.085, side * (C ? 1.0 : 0.95)); return g; };
    const strake = plate([[0, 0], [-0.6, 0.0], [-0.6, 0.2], [0, 0.04]], 0.012);
    const halo = new T.TubeGeometry(new T.CatmullRomCurve3([
      new T.Vector3(-0.08, 0.7, 0.33), new T.Vector3(0.2, 0.9, 0.32), new T.Vector3(0.5, 0.95, 0.18), new T.Vector3(0.62, 0.955, 0),
      new T.Vector3(0.5, 0.95, -0.18), new T.Vector3(0.2, 0.9, -0.32), new T.Vector3(-0.08, 0.7, -0.33)]), 44, 0.032, 10);
    const pillar = new T.TubeGeometry(new T.CatmullRomCurve3([new T.Vector3(0.6, 0.955, 0), new T.Vector3(0.78, 0.85, 0), new T.Vector3(0.9, 0.7, 0)]), 12, 0.026, 8);
    const tyre = (w) => {
      const r0 = 0.235, r1 = 0.36, pts = [];
      pts.push(new T.Vector2(r0, -w / 2));
      for (let i = 0; i <= 5; i++) { const a = (i / 5) * Math.PI / 2; pts.push(new T.Vector2(r1 - 0.06 + Math.sin(a) * 0.06, -w / 2 + 0.06 - Math.cos(a) * 0.06)); }
      for (let i = 0; i <= 5; i++) { const a = (i / 5) * Math.PI / 2; pts.push(new T.Vector2(r1 - 0.06 + Math.cos(a) * 0.06, w / 2 - 0.06 + Math.sin(a) * 0.06)); }
      pts.push(new T.Vector2(r0, w / 2));
      const g = new T.LatheGeometry(pts, 40); // 80 tyres on the grid: about 1,100 triangles each
      g.rotateX(Math.PI / 2);
      return g;
    };
    // 2026: simpler, squarer endplates and no beam wing; 2024: curved endplates and a spoon rear wing
    const epF = C ? plate([[0.05, 0.02], [0.05, 0.2], [-0.12, 0.29], [-0.45, 0.31], [-0.62, 0.22], [-0.66, 0.02]], 0.012) : plate([[0.04, 0.02], [0.04, 0.26], [-0.6, 0.3], [-0.64, 0.02]], 0.012);
    const epR = C ? plate([[0.12, 0.36], [0.1, 0.98], [0.02, 1.1], [-0.55, 1.12], [-0.7, 1.0], [-0.72, 0.6], [-0.5, 0.36]], 0.014) : plate([[0.1, 0.4], [0.1, 1.06], [-0.66, 1.1], [-0.7, 0.62], [-0.46, 0.4]], 0.014);
    // in-wash boards ahead of the sidepods (replace the 2022 wheel covers)
    const board = plate([[0, 0.08], [0.32, 0.12], [0.36, 0.36], [0.02, 0.4]], 0.01);
    GEO[era] = {
      fus, podL: pod(1), podR: pod(-1), inletL: inlet(1), inletR: inlet(-1), floor, edgeL: edge(1), edgeR: edge(-1), strake, halo, pillar,
      tyreF: tyre(C ? 0.35 : 0.31), tyreR: tyre(C ? 0.42 : 0.38), board,
      rim: new T.CylinderGeometry(0.236, 0.236, 0.3, 28, 1, true).rotateX(Math.PI / 2),
      rimFace: new T.CircleGeometry(0.237, 32), disc: new T.CircleGeometry(0.17, 20),
      deflector: new T.TorusGeometry(0.43, 0.012, 4, 20, 1.1),
      ...(C ? {
        fw1: wingEl(0.44, 0.06, 0.06, 1.96, 0.03, 0.05, 0.05), fw2: wingEl(0.3, 0.07, 0.08, 1.94, 0.28, 0.09, 0.08),
        fw3: wingEl(0.24, 0.07, 0.08, 1.9, 0.5, 0.13, 0.1), fw4: wingEl(0.2, 0.07, 0.08, 1.86, 0.72, 0.17, 0.12),
        rw1: wingEl(0.36, 0.08, 0.06, 1.0, 0.12, 0, 0, 0.12), rw2: wingEl(0.27, 0.07, 0.07, 0.98, 0.0, 0, 0, 0.1),
        beam1: wingEl(0.2, 0.08, 0.05, 0.86, 0.12), beam2: wingEl(0.16, 0.08, 0.05, 0.84, 0.45),
      } : {
        fw1: wingEl(0.42, 0.06, 0.06, 1.84, 0.03, 0.04, 0.03), fw2: wingEl(0.28, 0.07, 0.08, 1.82, 0.26, 0.06, 0.04),
        fw3: wingEl(0.24, 0.07, 0.08, 1.8, 0.48, 0.06, 0.03), fw4: wingEl(0.2, 0.07, 0.08, 1.78, 0.7, 0.07, 0.03),
        rw1: wingEl(0.38, 0.08, 0.06, 1.02, 0.1, 0, 0, 0.03), rw2: wingEl(0.3, 0.07, 0.07, 1.0, 0.0, 0, 0, 0.02),
      }),
      epF, epR,
      airInlet: (() => { const sh = new T.Shape(); sh.moveTo(0, 0.07); sh.lineTo(0.09, -0.06); sh.lineTo(-0.09, -0.06); sh.closePath(); const g = new T.ShapeGeometry(sh); g.rotateY(Math.PI / 2); return g; })(),
      cockpit: (() => { const g = new T.CircleGeometry(1, 28); g.rotateX(-Math.PI / 2); g.scale(0.36, 1, 0.24); return g; })(),
      pad: new T.BoxGeometry(0.22, 0.09, 0.07),
      helmet: new T.SphereGeometry(0.155, 24, 18),
      ring: new T.RingGeometry(0.234, 0.357, 48, 1),
      visor: new T.SphereGeometry(0.158, 22, 6, Math.PI - 0.85, 1.7, 1.12, 0.42),
      unit: new T.CylinderGeometry(0.014, 0.014, 1, 6),
      mirror: new T.SphereGeometry(1, 14, 10).scale(0.06, 0.04, 0.11), stalk: new T.CylinderGeometry(0.01, 0.012, 0.16, 6),
      tcam: new T.BoxGeometry(0.15, 0.05, 0.08), pitot: new T.CylinderGeometry(0.006, 0.006, 0.28, 6).rotateZ(Math.PI / 2),
      light: new T.BoxGeometry(0.04, 0.08, 0.17), diffuser: new T.BoxGeometry(0.62, 0.02, 1.2),
      plane: new T.PlaneGeometry(1, 1), pylon: new T.BoxGeometry(0.12, 0.45, 0.03), swan: new T.BoxGeometry(0.06, 0.5, 0.03),
    };
    return GEO[era];
  }

  // printed sidewall: a ring decal (planar UVs), compound colour band + lettering
  function sidewall(colour, blur) {
    return Gx.tex(256, 256, (g) => {
      g.clearRect(0, 0, 256, 256);
      g.translate(128, 128);
      g.fillStyle = '#0c0c0c'; g.beginPath(); g.arc(0, 0, 127, 0, 7); g.arc(0, 0, 82, 0, 7, true); g.fill();
      g.strokeStyle = colour; g.lineWidth = 7; g.beginPath(); g.arc(0, 0, 112, 0, 7); g.stroke();
      if (blur) { // spinning: the lettering smears into a faint grey band, the coloured stripe stays sharp
        g.strokeStyle = 'rgba(233,233,233,0.16)'; g.lineWidth = 10; g.beginPath(); g.arc(0, 0, 96, 0, 7); g.stroke();
        return;
      }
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
    const cf = Gx.carbon(); cf.repeat.set(7, 7); cf.anisotropy = 8;
    const rimTex = Gx.tex(128, 128, (g) => {
      g.clearRect(0, 0, 128, 128);
      g.translate(64, 64);
      g.fillStyle = '#3a3e45'; g.beginPath(); g.arc(0, 0, 62, 0, 7); g.arc(0, 0, 50, 0, 7, true); g.fill();
      for (let i = 0; i < 10; i++) { g.rotate(Math.PI / 5); g.fillStyle = '#2b2f35'; g.fillRect(-4, 8, 8, 46); }
      g.fillStyle = '#4a4f57'; g.beginPath(); g.arc(0, 0, 13, 0, 7); g.fill();
      g.fillStyle = '#d8b04a'; g.beginPath(); g.arc(0, 0, 6, 0, 7); g.fill();
    }, { repeat: false });
    SHARED = {
      carbon: new T.MeshPhysicalMaterial({ color: 0x9aa0a8, map: cf, metalness: 0.35, roughness: 0.38, clearcoat: 0.8, clearcoatRoughness: 0.08, envMapIntensity: 0.95 }), // lacquered carbon weave
      black: new T.MeshStandardMaterial({ color: 0x0c0d10, roughness: 0.6 }),
      rim: new T.MeshStandardMaterial({ color: 0x30343a, metalness: 0.85, roughness: 0.3 }),
      rimFace: new T.MeshStandardMaterial({ map: rimTex, metalness: 0.8, roughness: 0.35, alphaTest: 0.5, side: T.DoubleSide }),
      visor: new T.MeshStandardMaterial({ color: 0x0a0c12, metalness: 0.9, roughness: 0.05 }),
      mirror: new T.MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: 0.02 }),
      rubber: new T.MeshStandardMaterial({ color: 0x111112, roughness: 0.82, envMapIntensity: 0.45 }), // a faint sheen on the slicks
      tyre: {},
    };
    // at speed the spokes and sidewall lettering would strobe at the frame rate (the
    // wagon-wheel effect); TV pictures show them as a smooth blur, so swap to these
    const rimBlurTex = Gx.tex(128, 128, (g) => {
      g.clearRect(0, 0, 128, 128); g.translate(64, 64);
      g.fillStyle = '#4a4f57'; g.beginPath(); g.arc(0, 0, 62, 0, 7); g.arc(0, 0, 50, 0, 7, true); g.fill();
      const rg = g.createRadialGradient(0, 0, 12, 0, 0, 50);
      rg.addColorStop(0, 'rgba(120,126,136,0.9)'); rg.addColorStop(0.55, 'rgba(92,98,108,0.6)'); rg.addColorStop(1, 'rgba(80,86,96,0.45)');
      g.fillStyle = rg; g.beginPath(); g.arc(0, 0, 50, 0, 7); g.fill();
      g.strokeStyle = 'rgba(190,196,206,0.35)'; g.lineWidth = 2; for (const r of [20, 30, 41]) { g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); } // machining glints
      g.fillStyle = '#4a4f57'; g.beginPath(); g.arc(0, 0, 13, 0, 7); g.fill();
      g.fillStyle = '#d8b04a'; g.beginPath(); g.arc(0, 0, 6, 0, 7); g.fill();
    }, { repeat: false });
    SHARED.rimBlur = new T.MeshStandardMaterial({ map: rimBlurTex, metalness: 0.75, roughness: 0.45, transparent: true, alphaTest: 0.05, side: T.DoubleSide });
    SHARED.tyreBlur = {};
    for (const k in PW.COMPOUNDS) SHARED.tyreBlur[k] = new T.MeshStandardMaterial({ map: sidewall(PW.COMPOUNDS[k].color, true), roughness: 0.88, envMapIntensity: 0.25, transparent: true, alphaTest: 0.5, side: T.DoubleSide });
    for (const k in PW.COMPOUNDS) SHARED.tyre[k] = new T.MeshStandardMaterial({ map: sidewall(PW.COMPOUNDS[k].color), roughness: 0.88, envMapIntensity: 0.25, transparent: true, alphaTest: 0.5, side: T.DoubleSide });
    return SHARED;
  }

  // Liveries are painted onto the lofted body. Fuselage u: tail(0)→nose(1),
  // v: bottom(0) → left side(.25) → top(.5) → right side(.75) → bottom(1).
  function paintLivery(g, W, H, team, num, kind) {
    const vy = (v) => (1 - v) * H, ux = (u) => u * W, acc = team.accent || '#111', base = team.color;
    g.fillStyle = base; g.fillRect(0, 0, W, H);
    // exposed carbon underneath
    const cf = g.createLinearGradient(0, 0, 0, H);
    g.fillStyle = '#15171b'; g.fillRect(0, vy(0.13), W, H - vy(0.13)); g.fillRect(0, 0, W, vy(0.87));
    for (let x = 0; x < W; x += 6) for (const [a, b] of [[0, 0.13], [0.87, 1]]) { g.fillStyle = (x / 6) % 2 ? '#1c1f24' : '#121418'; g.fillRect(x, vy(b), 3, vy(a) - vy(b)); }
    void cf;
    if (team.livery) drawPattern(g, W, H, team.livery, kind, ux, vy);
    const text = (str, u, v, size, color, flip, stretch = 0.7) => {
      // left side (v<.5) runs tail→nose to the viewer's left, so mirror it; the right side runs upside-down in v
      g.save(); g.translate(ux(u), vy(v)); if (flip) g.scale(1, -1); else g.scale(-1, 1); g.scale(1, stretch);
      g.font = `900 italic ${size}px Titillium Web, Arial Black, Arial`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineWidth = size * 0.12; g.strokeStyle = 'rgba(0,0,0,0.35)'; g.strokeText(str, 0, 0); g.fillStyle = color; g.fillText(str, 0, 0); g.restore();
    };
    const sponsor = team.livery ? team.livery.name : team.name.split(' ')[0].toUpperCase();
    if (kind === 'fus') {
      // spine stripe, side flashes, nose tip
      g.fillStyle = acc; g.fillRect(ux(0.04), vy(0.565), ux(0.94), vy(0.435) - vy(0.565));
      g.fillStyle = '#ffffff'; g.globalAlpha = 0.85; g.fillRect(ux(0.04), vy(0.51), ux(0.94), vy(0.49) - vy(0.51)); g.globalAlpha = 1;
      for (const [lo, hi] of [[0.16, 0.34], [0.66, 0.84]]) {
        g.fillStyle = acc; g.beginPath();
        g.moveTo(ux(0.32), vy(lo)); g.lineTo(ux(0.62), vy(lo)); g.lineTo(ux(0.74), vy(hi)); g.lineTo(ux(0.5), vy(hi)); g.closePath(); g.fill();
      }
      g.fillStyle = acc; g.fillRect(ux(0.95), 0, W - ux(0.95), H);
      // numbers on the nose, sponsor on the engine cover (each side reads correctly)
      text(String(num), 0.82, 0.29, 78, '#fff', false, 0.9); text(String(num), 0.82, 0.71, 78, '#fff', true, 0.9);
      if (sponsor) { text(sponsor, 0.2, 0.33, 46, '#fff', false); text(sponsor, 0.2, 0.67, 46, '#fff', true); }
      // cockpit surround in accent
      g.fillStyle = acc; g.fillRect(ux(0.48), vy(0.53), ux(0.07), vy(0.47) - vy(0.53));
    } else { // sidepods: u tail→front, outer face is v .25 (left pod) / .75 (right pod)
      for (const [lo, hi, flip] of [[0.18, 0.36, false], [0.64, 0.82, true]]) {
        g.fillStyle = acc; g.beginPath();
        g.moveTo(ux(0.05), vy(flip ? hi : lo)); g.lineTo(ux(0.95), vy(flip ? lo + 0.04 : hi - 0.04)); g.lineTo(ux(0.95), vy(flip ? lo + 0.11 : hi - 0.11)); g.lineTo(ux(0.05), vy(flip ? hi - 0.06 : lo + 0.06)); g.closePath(); g.fill();
        if (sponsor) text(sponsor, 0.55, flip ? 0.73 : 0.27, 40, '#fff', flip, 0.5);
      }
      g.fillStyle = acc; g.fillRect(ux(0.97), 0, W, H);
    }
  }
  // paint finish: gloss (default), matte or metallic
  // Livery textures are painted in pure sRGB colours; real paint never reflects all the
  // light, and pure white blows out under the sun with no room left for the clearcoat
  // highlights. A slight tint keeps whites at a believable ~88%.
  const PAINT_TINT = 0xe2e2e2;
  const FINISH = { gloss: { metalness: 0.08, roughness: 0.32, clearcoat: 0.9 }, matte: { metalness: 0.02, roughness: 0.8, clearcoat: 0 }, metallic: { metalness: 0.65, roughness: 0.22, clearcoat: 1 } };
  const finishOf = (team) => FINISH[(team.livery && team.livery.finish) || 'gloss'] || FINISH.gloss;
  function teamMaterials(team) {
    if (teamMats.has(team.id)) return teamMats.get(team.id);
    const F = finishOf(team);
    const phys = (map, color) => Gx.grime(new T.MeshPhysicalMaterial({ map, color: color || PAINT_TINT, metalness: F.metalness, roughness: F.roughness, clearcoat: F.clearcoat, clearcoatRoughness: 0.06, envMapIntensity: 1.0 }));
    const m = {
      paint: phys(null, team.color), accent: phys(null, team.accent || '#111'),
      pods: phys(Gx.tex(512, 256, (g, w, h) => paintLivery(g, w, h, team, 0, 'pod'), { repeat: false })),
    };
    if (!team.livery) teamMats.set(team.id, m); // custom liveries change while editing: not cached
    return m;
  }
  function liveryMat(team, num) {
    const t = Gx.tex(1024, 256, (g, w, h) => paintLivery(g, w, h, team, num, 'fus'), { repeat: false });
    t.anisotropy = 8;
    const F = finishOf(team);
    return Gx.grime(new T.MeshPhysicalMaterial({ map: t, color: PAINT_TINT, metalness: F.metalness, roughness: F.roughness, clearcoat: F.clearcoat, clearcoatRoughness: 0.06, envMapIntensity: 1.0 }));
  }
  // A player's own livery as a team-like object the painter understands.
  function customTeam(team, L) { return { id: 'liv', name: team.name, color: L.base, accent: L.accent, livery: L }; }
  // Pattern layer in the third colour. Canvas: u runs tail→nose, v round the
  // section (0 bottom, .25 left side, .5 top, .75 right side); pods use the outer faces.
  function drawPattern(g, W, H, L, kind, ux, vy) {
    const c = L.stripe, sideBands = kind === 'fus' ? [[0.14, 0.4], [0.6, 0.86]] : [[0.1, 0.42], [0.58, 0.9]];
    g.save(); g.fillStyle = c; g.strokeStyle = c;
    if (L.pattern === 'stripes') { // twin racing stripes over the top, nose to tail
      for (const [a, b] of [[0.455, 0.485], [0.515, 0.545]]) g.fillRect(0, vy(b), W, vy(a) - vy(b));
      if (kind === 'pod') for (const [a, b] of [[0.3, 0.34], [0.66, 0.7]]) g.fillRect(0, vy(b), W, vy(a) - vy(b));
    } else if (L.pattern === 'split') { // two-tone: lower flanks in the third colour
      for (const [a, b] of sideBands) { const lo = a < 0.5 ? a : (a + b) / 2, hi = a < 0.5 ? (a + b) / 2 : b; g.fillRect(0, vy(hi), W, vy(lo) - vy(hi)); }
    } else if (L.pattern === 'fade') { // colour fade from the tail forward
      const gr = g.createLinearGradient(0, 0, W, 0); gr.addColorStop(0, c); gr.addColorStop(0.55, c + '00');
      g.fillStyle = gr; g.fillRect(0, vy(0.87), W, vy(0.13) - vy(0.87));
    } else if (L.pattern === 'chevron') { // arrows along the flanks, pointing forward
      for (const [a, b] of sideBands) for (let u = 0.08; u < 0.92; u += 0.11) {
        const m = (a + b) / 2, h = (b - a) * 0.42; g.beginPath();
        g.moveTo(ux(u), vy(m + h)); g.lineTo(ux(u + 0.05), vy(m)); g.lineTo(ux(u), vy(m - h)); g.lineTo(ux(u - 0.025), vy(m - h)); g.lineTo(ux(u + 0.025), vy(m)); g.lineTo(ux(u - 0.025), vy(m + h)); g.closePath(); g.fill();
      }
    } else if (L.pattern === 'halftone') { // dots that grow towards the tail
      for (let u = 0.02; u < 0.98; u += 0.022) for (let v = 0.15; v < 0.86; v += 0.05) {
        const r = Math.max(0, (1 - u) * 7 - 1); if (r < 0.5) continue; g.beginPath(); g.arc(ux(u), vy(v), r, 0, 7); g.fill();
      }
    } else if (L.pattern === 'waves') { // flowing bands down the sides
      g.lineWidth = H * 0.05;
      for (const [a, b] of sideBands) for (const off of [0.3, 0.7]) {
        g.beginPath();
        for (let u = 0; u <= 1.001; u += 0.01) { const v = a + (b - a) * (off + 0.18 * Math.sin(u * 18)); u ? g.lineTo(ux(u), vy(v)) : g.moveTo(ux(u), vy(v)); }
        g.stroke();
      }
    }
    g.restore();
  }

  function helmetMat(team, isFirst) {
    const t = Gx.tex(256, 128, (g, w, h) => {
      g.fillStyle = team.livery ? team.livery.helmet : isFirst ? '#f4f4f4' : team.color; g.fillRect(0, 0, w, h);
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
  // Merge every mesh under `grp` that shares a material role into one mesh (cached per
  // group kind + role: every car is built the same way, so the geometry is identical).
  function mergeInto(grp, kind, roleOf, skip) {
    const byRole = {};
    grp.traverse((o) => {
      if (!o.isMesh || skip.has(o) || o.parent === null) return;
      let p = o.parent; while (p && p !== grp) { if (skip.has(p)) return; p = p.parent; }
      const role = roleOf(o.material);
      if (!role) return;
      (byRole[role] = byRole[role] || []).push(o);
    });
    for (const role in byRole) {
      const list = byRole[role], key = kind + role;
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
  // body (without the detail group), detail, and each wing on its own so damage can move it
  function consolidate(root, body, detail, roleOf, skip, wings, era) {
    root.updateMatrixWorld(true);
    mergeInto(body, 'b' + era, roleOf, new Set([...skip, ...wings, detail]));
    mergeInto(detail, 'd' + era, roleOf, new Set([...skip, ...wings]));
    wings.forEach((w, i) => mergeInto(w, 'w' + i + era, roleOf, skip));
  }


  // build one car; returns handles the view animates
  C3.make = function (car, idx) {
    const team = car.livery ? customTeam(car.team, car.livery) : car.team;
    const era = car.era || (PW.Era ? PW.Era.get() : '2026'), C = era === '2024';
    const G = geoms(era), S = shared(), M = teamMats.has(team.id) && !team.livery ? teamMats.get(team.id) : teamMaterials(team);
    const root = new T.Group(), body = new T.Group(), detail = new T.Group();
    root.add(body); body.add(detail);
    const add = (geo, mat, x, y, z, parent = body, shadow = true) => {
      const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = shadow; m.receiveShadow = false; parent.add(m); return m;
    };
    const num = car.num != null ? car.num : PW.NUMBERS[idx % PW.NUMBERS.length];
    add(G.fus, liveryMat(team, num), 0, 0, 0);
    add(G.podL, M.pods, 0, 0, 0); add(G.podR, M.pods, 0, 0, 0);
    add(G.inletL, S.black, 0, 0, 0, body, false); add(G.inletR, S.black, 0, 0, 0, body, false);
    add(G.floor, S.carbon, 0, 0, 0);
    add(G.edgeL, S.carbon, 0, 0, 0, detail, false); add(G.edgeR, S.carbon, 0, 0, 0, detail, false);
    add(G.diffuser, S.carbon, C ? -2.2 : -2.18, C ? 0.19 : 0.17, 0, detail, false).rotation.z = C ? 0.22 : 0.15;
    [-0.42, 0, 0.42].forEach((z) => add(G.strake, S.carbon, -1.95, 0.1, z, detail, false));
    add(G.airInlet, S.black, -0.43, 0.98, 0, detail, false);
    add(G.cockpit, S.black, 0.42, 0.705, 0, body, false);
    add(G.halo, S.carbon, 0, 0, 0);
    add(G.pillar, S.carbon, 0, 0, 0, detail, false);
    add(G.pitot, S.carbon, C ? 3.22 : 3.06, 0.22, 0, detail, false);
    if (!C) [1, -1].forEach((sd) => add(G.board, S.carbon, 0.9, 0, sd * 0.78, detail, false));
    [0.21, -0.21].forEach((z) => add(G.pad, M.accent, 0.02, 0.76, z, detail, false));
    // front wing: four thin elements sweeping up to the endplates
    const fw = new T.Group(); fw.position.set(C ? 3.38 : 3.22, 0, 0); body.add(fw);
    add(G.fw1, S.carbon, 0, 0.075, 0, fw); add(G.fw2, M.paint, C ? -0.3 : -0.28, 0.12, 0, fw, false);
    // 2026 active aero: the two upper elements pivot flat on the straights ("straight mode"); fixed in 2024
    const fflap = new T.Group(); fflap.position.set(C ? -0.48 : -0.44, C ? 0.18 : 0.17, 0); fw.add(fflap);
    add(G.fw3, M.accent, 0, 0.0, 0, fflap, false); add(G.fw4, M.paint, -0.16, C ? 0.065 : 0.06, 0, fflap, false);
    add(G.epF, S.carbon, -0.02, 0, C ? 0.99 : 0.93, fw, false); add(G.epF, S.carbon, -0.02, 0, C ? -0.99 : -0.93, fw, false);
    add(G.pylon, S.carbon, -0.52, 0.27, 0.08, fw, false); add(G.pylon, S.carbon, -0.52, 0.27, -0.08, fw, false);
    // rear wing: flat main plane, active-aero flap, swan neck (no beam wing in 2026)
    const rw = new T.Group(); rw.position.set(-2.06, 0, 0); body.add(rw);
    add(G.rw1, M.paint, 0, 0.88, 0, rw);
    const flap = new T.Group(); flap.position.set(-0.28, 1.0, 0); rw.add(flap);
    add(G.rw2, M.accent, 0, 0, 0, flap, false);
    if (C) { add(G.beam1, S.carbon, -0.1, 0.44, 0, rw, false); add(G.beam2, S.carbon, -0.28, 0.5, 0, rw, false); } // 2024 beam wing
    add(G.epR, M.paint, 0, 0, 0.51, rw); add(G.epR, M.paint, 0, 0, -0.51, rw);
    add(G.swan, S.carbon, -0.12, 0.66, 0.05, rw, false); add(G.swan, S.carbon, -0.12, 0.66, -0.05, rw, false);
    const lightM = new T.MeshBasicMaterial({ color: 0x220000 });
    add(G.light, lightM, -2.56, 0.36, 0, body, false);
    // driver, mirrors, T-cam
    const helm = add(G.helmet, helmetMat(team, car.id % 2 === 0), 0.22, 0.8, 0, body, true);
    helm.rotation.y = Math.PI;
    add(G.visor, S.visor, 0.22, 0.8, 0, detail, false);
    [1, -1].forEach((sd) => {
      add(G.stalk, S.carbon, 0.6, 0.74, sd * 0.42, detail, false).rotation.x = sd * 0.9;
      add(G.mirror, M.paint, 0.6, 0.8, sd * 0.5, detail, false);
      const mg = add(G.plane, S.mirror, 0.538, 0.8, sd * 0.5, detail, false); mg.scale.set(0.15, 0.06, 1); mg.rotation.y = -Math.PI / 2;
    });
    add(G.tcam, new T.MeshStandardMaterial({ color: car.id % 2 === 0 ? 0xffd23f : 0x111111, roughness: 0.4 }), -0.5, 1.1, 0, detail, false);
    // wheels
    const wheels = [], discs = [];
    (C ? [[1.85, 0.84, 0], [1.85, -0.84, 0], [-1.62, 0.8, 1], [-1.62, -0.8, 1]] : [[1.78, 0.79, 0], [1.78, -0.79, 0], [-1.62, 0.76, 1], [-1.62, -0.76, 1]]).forEach(([x, z, rear]) => {
      const pivot = new T.Group(); pivot.position.set(x, 0.36, z); root.add(pivot);
      const w = new T.Group(); pivot.add(w);
      const fine = new T.Group(); w.add(fine);
      const tyre = new T.Mesh(rear ? G.tyreR : G.tyreF, S.rubber); tyre.castShadow = true; w.add(tyre);
      const hw = (C ? (rear ? 0.42 : 0.35) : (rear ? 0.38 : 0.31)) / 2 + 0.002, rings = [];
      [1, -1].forEach((sd) => { const rg = new T.Mesh(G.ring, S.tyre.M); rg.position.z = sd * hw; if (sd < 0) rg.rotation.y = Math.PI; fine.add(rg); rings.push(rg); });
      const rim = new T.Mesh(G.rim, S.rim); rim.scale.z = C ? (rear ? 1.3 : 1.1) : (rear ? 1.18 : 0.98); fine.add(rim);
      const face = new T.Mesh(G.rimFace, S.rimFace); face.position.z = Math.sign(z) * (C ? (rear ? 0.19 : 0.16) : (rear ? 0.17 : 0.14)); if (z < 0) face.rotation.y = Math.PI; fine.add(face);
      const dm = new T.MeshStandardMaterial({ color: 0x2a2a2a, emissive: 0xff4a10, emissiveIntensity: 0, metalness: 0.7, roughness: 0.4 });
      const disc = new T.Mesh(G.disc, dm); disc.position.z = Math.sign(z) * (rear ? 0.12 : 0.1); if (z < 0) disc.rotation.y = Math.PI; fine.add(disc);
      discs.push(dm);
      if (C && !rear) { // 2024 wheel-wake deflector over the front tyre (turns with the wheel, doesn't spin)
        const d = new T.Mesh(G.deflector, S.carbon); d.rotation.z = Math.PI / 2 - 0.55; d.position.z = Math.sign(z) * 0.05; pivot.add(d);
      }
      wheels.push({ pivot, w, tyre, rings, fine, front: !rear });
      // wishbones and push/pull rods
      const hub = new T.Vector3(x, 0.36, z);
      [[x + 0.28, 0.46], [x - 0.3, 0.3], [x + (rear ? 0.2 : -0.25), 0.62]].forEach(([ix, iy]) => {
        const inner = new T.Vector3(ix, iy, Math.sign(z) * 0.28);
        const dir = hub.clone().sub(inner), len = dir.length();
        const a = new T.Mesh(G.unit, S.carbon); a.scale.set(1.6, len, 0.6);
        a.position.copy(inner).addScaledVector(dir, 0.5);
        a.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir.normalize());
        detail.add(a);
      });
    });
    const visorMesh = detail.children.find((o) => o.material === S.visor);
    const roles = new Map([[M.paint, 'paint'], [M.accent, 'accent'], [S.carbon, 'carbon'], [S.black, 'black'], [S.mirror, 'mirror']]);
    consolidate(root, body, detail, (mat) => roles.get(mat), new Set([flap, fflap]), [fw, rw], era); // wings stay their own groups so damage can bend them
    return { root, body, detail, flap, fflap: C ? null : fflap, era, fw, rw, aero: 0, wheels, discs, lightM, tyreKey: 'M', helm, visor: visorMesh, setCompound(c) { if (this.tyreKey !== c) { this.tyreKey = c; for (const wh of wheels) wh.rings.forEach((r) => (r.material = S.tyre[c])); } } };
  };

  // shared with carmodel.js, which builds cars from the real 3D model
  C3.parts = { shared: () => shared(), teamMaterials: (t) => teamMaterials(t), liveryMat: (t, n) => liveryMat(t, n), helmetMat: (t, f) => helmetMat(t, f), customTeam: (t, L) => customTeam(t, L), geoms: (e) => geoms(e), finishOf: (t) => finishOf(t) };

  // cockpit steering wheel with a live display
  C3.makeWheel = function () {
    const G = geoms('2026'), S = shared();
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
        c.textAlign = 'right'; c.fillStyle = extra.drs ? '#2fd161' : '#445'; c.fillText(PW.Era && PW.Era.classic() ? 'DRS' : 'AERO', 246, 40);
        c.fillStyle = '#9aa4b5'; c.font = '600 20px JetBrains Mono, monospace'; c.textAlign = 'left'; c.fillText(extra.pos, 10, 116);
        c.textAlign = 'right'; c.fillText(extra.lap, 246, 116);
        dt.needsUpdate = true;
      },
    };
  };
})(window.PW);
