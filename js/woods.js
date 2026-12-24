// PITWALL — woods by the track.
// Real circuits are framed by trees: woods that come right up behind the fences, broken
// tree lines and copses, not a few trees dotted over open fields. On every green circuit
// (not the desert ones, not the street circuits) clusters of trees now stand 55–95 m from
// the track, placed by a noise field so they gather into woods with clearings between.
// They keep clear of the grandstands, buildings and every other part of the circuit. Each
// tree has a canopy that is darker underneath, its own size and tint, and a soft patch of
// shade on the grass below it.
(function (PW) {
  const V = PW.View3D, T = window.THREE;
  if (!T || !V || !V.build) return;
  const W = (PW.Woods = { count: 0 });
  const m4 = new T.Matrix4(), qn = new T.Quaternion(), v3 = new T.Vector3(), s3 = new T.Vector3(), up = new T.Vector3(0, 1, 0), col = new T.Color();

  // ---- value noise for clustering ----
  const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
  const vnoise = (x, y) => {
    const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
    const a = hash(ix, iy), b = hash(ix + 1, iy), c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1);
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  };
  const fbm = (x, y) => 0.6 * vnoise(x, y) + 0.3 * vnoise(x * 2.1 + 5, y * 2.1 + 3) + 0.1 * vnoise(x * 4.3 + 9, y * 4.3 + 1);

  // ---- tree geometry, vertex-coloured: trunk brown, canopy shaded darker underneath ----
  const paint = (g, fn) => {
    const p = g.attributes.position, c = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { const k = fn(p.getX(i), p.getY(i), p.getZ(i)); c[i * 3] = k[0]; c[i * 3 + 1] = k[1]; c[i * 3 + 2] = k[2]; }
    g.setAttribute('color', new T.BufferAttribute(c, 3)); return g;
  };
  const merge = (gs) => {
    const parts = gs.map((g) => (g.index ? g.toNonIndexed() : g));
    const n = parts.reduce((a, g) => a + g.attributes.position.count, 0), P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 3);
    let o = 0; for (const g of parts) { P.set(g.attributes.position.array, o * 3); N.set(g.attributes.normal.array, o * 3); C.set(g.attributes.color.array, o * 3); o += g.attributes.position.count; }
    const out = new T.BufferGeometry(); out.setAttribute('position', new T.BufferAttribute(P, 3)); out.setAttribute('normal', new T.BufferAttribute(N, 3)); out.setAttribute('color', new T.BufferAttribute(C, 3));
    return out;
  };
  const trunkC = [0.42, 0.3, 0.22];
  let geoRound = null, geoPine = null;
  const roundTree = () => {
    const can = new T.IcosahedronGeometry(1, 1), p = can.attributes.position, v = new T.Vector3();
    for (let i = 0; i < p.count; i++) { // lumpy, a little wider than tall
      v.fromBufferAttribute(p, i); const k = 1 + 0.16 * Math.sin(v.x * 3.1 + v.y * 1.7) * Math.cos(v.z * 2.6 - v.y);
      p.setXYZ(i, v.x * 3.6 * k, 4.6 + v.y * 3.1 * k, v.z * 3.6 * k);
    }
    can.computeVertexNormals();
    paint(can, (x, y) => { const t = Math.min(1, Math.max(0, (y - 1.8) / 5.6)); const k = 0.5 + 0.62 * t; return [k, k, k]; });
    const tr = paint(new T.CylinderGeometry(0.22, 0.34, 3, 5, 1, true).translate(0, 1.5, 0), () => trunkC);
    return merge([can, tr]);
  };
  const pineTree = () => {
    const parts = [];
    [[0, 3.1, 7, 2.2], [1, 2.3, 5.5, 5.6], [2, 1.5, 4, 8.6]].forEach(([, r, h, y]) => {
      const c = new T.ConeGeometry(r, h, 7, 1, true).translate(0, y + h / 2, 0);
      parts.push(paint(c, (x, yy) => { const t = (yy - y) / h; const k = 0.45 + 0.7 * t; return [k, k, k]; }));
    });
    parts.push(paint(new T.CylinderGeometry(0.18, 0.28, 3, 5, 1, true).translate(0, 1.5, 0), () => trunkC));
    return merge(parts);
  };

  W.build = function (scene, race) {
    W.count = 0;
    const TH = V.theme || {}, tr = race.track, L = tr.L, P = V.P;
    if (!P || !TH.leaf) return;
    const g0 = new T.Color(TH.grass && TH.grass[0] ? TH.grass[0] : '#5f8f3c');
    if (g0.r > g0.g * 0.98) return; // desert circuits keep their open sand
    if (PW.StreetCity && PW.StreetCity.isStreet(race.def)) return; // street circuits have their towers
    const pine = TH.trees === 'pine', Q = V.Q || {}, cheap = Q.cheap;
    const MAX = cheap ? 1100 : Math.round(3000 * PW.clamp((Q.detail || 90) / 90, 0.4, 1));
    let seed = 99 + race.def.id.length * 977; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

    // where the circuit runs (for clearance), 6 m samples in 20 m cells
    const grid = new Map(), C = 20;
    for (let s = 0; s < L; s += 6) { const q = P(s, 0), k = Math.floor(q.x / C) + ',' + Math.floor(q.z / C); let a = grid.get(k); if (!a) grid.set(k, (a = [])); a.push(q.x, q.z); }
    const nearTrack = (x, z, r) => {
      const gx = Math.floor(x / C), gz = Math.floor(z / C), n = Math.ceil(r / C), r2 = r * r;
      for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) { const p = grid.get((gx + a) + ',' + (gz + b)); if (!p) continue; for (let i = 0; i < p.length; i += 2) { const dx = p[i] - x, dz = p[i + 1] - z; if (dx * dx + dz * dz < r2) return true; } }
      return false;
    };
    // everything already built near the track (grandstands, pit building, screens, towers…): keep out
    const objs = new Map(), OC = 40, sph = new T.Sphere();
    scene.updateMatrixWorld(true);
    scene.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh || !o.geometry || !o.visible) return;
      const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); if (!g.boundingSphere) return;
      sph.copy(g.boundingSphere).applyMatrix4(o.matrixWorld);
      if (sph.radius > 120 || !isFinite(sph.radius)) return; // the ground, ribbons, hills
      const k = Math.floor(sph.center.x / OC) + ',' + Math.floor(sph.center.z / OC); let a = objs.get(k); if (!a) objs.set(k, (a = [])); a.push(sph.center.x, sph.center.z, sph.radius + 5);
    });
    const blocked = (x, z) => {
      const gx = Math.floor(x / OC), gz = Math.floor(z / OC);
      for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) { const p = objs.get((gx + a) + ',' + (gz + b)); if (!p) continue; for (let i = 0; i < p.length; i += 3) { const dx = p[i] - x, dz = p[i + 1] - z; if (dx * dx + dz * dz < p[i + 2] * p[i + 2]) return true; } }
      return false;
    };
    const ps = tr.pitSide, inPit = (s, side) => side === ps && PW.mod(s - (tr.pitIn - 150), L) < tr.pitLen + 300; // paddock and motorhomes
    const taken = new Set(), cell = (x, z) => Math.floor(x / 5) + ',' + Math.floor(z / 5);

    let pts = [];
    for (let s = 0; s < L; s += 5) for (const side of [-1, 1]) for (let k = 0; k < 2; k++) {
      if (inPit(s, side)) continue;
      const lat = side * (55 + rnd() * 40), q = P(s + rnd() * 5, lat);
      const n = fbm(q.x / 150, q.z / 150), edge = Math.abs(lat) < 66 ? 0.05 : 0; // tree lines along the fences
      if (n < 0.5 - edge) continue;
      const ck = cell(q.x, q.z); if (taken.has(ck)) continue;
      if (nearTrack(q.x, q.z, 52) || blocked(q.x, q.z)) continue;
      taken.add(ck); pts.push([q.x, q.z, n]);
    }

    if (pts.length > MAX) { const keep = MAX / pts.length; pts = pts.filter(() => rnd() < keep); } // thin evenly round the lap
    geoRound = geoRound || roundTree(); geoPine = geoPine || pineTree();
    const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, envMapIntensity: 0.35, flatShading: !!V.cleanShapes }); // clean look: faceted crowns
    const trees = new T.InstancedMesh(pine ? geoPine : geoRound, mat, pts.length || 1);
    const shade = new T.InstancedMesh(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      new T.MeshBasicMaterial({ map: PW.Gfx.soft(V.cleanShapes ? 'rgba(10,30,5,0.58)' : 'rgba(0,0,0,0.42)', 'rgba(0,0,0,0)'), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -40 }), pts.length || 1); // 0.4 m up: lower, the mown verges and lawn layers hid it
    const leaf = TH.leaf.filter((c) => { col.set(c); return col.g >= col.r * 0.9 || TH.trees === 'cherry'; });
    pts.forEach(([x, z, n], i) => {
      const sc = (0.75 + rnd() * 0.55) * (0.9 + (n - 0.5) * 0.8), hs = sc * (0.85 + rnd() * 0.35);
      m4.compose(v3.set(x, 0, z), qn.setFromAxisAngle(up, rnd() * 6.283), s3.set(sc, hs, sc)); trees.setMatrixAt(i, m4);
      const c = col.set(leaf[(rnd() * leaf.length) | 0] || 0x3f7a33); c.lerp(c.clone().convertSRGBToLinear(), 0.7).offsetHSL((rnd() - 0.5) * 0.03, 0, (rnd() - 0.5) * 0.06);
      trees.setColorAt(i, c);
      const r = (pine ? 7.5 : 9.5) * sc; m4.compose(v3.set(x + 0.8, 0.4, z + 0.6), qn.identity(), s3.set(r, 1, r)); shade.setMatrixAt(i, m4);
    });
    trees.count = shade.count = pts.length;
    trees.instanceMatrix.needsUpdate = true; if (trees.instanceColor) trees.instanceColor.needsUpdate = true; shade.instanceMatrix.needsUpdate = true;
    trees.castShadow = false; trees.receiveShadow = false; trees.frustumCulled = false; shade.frustumCulled = false; shade.renderOrder = 1;
    scene.add(shade); scene.add(trees);
    W.count = pts.length; W.mesh = trees;
  };

  const baseBuild = V.build;
  V.build = function (race) {
    const out = baseBuild.apply(this, arguments);
    try { W.build(V.scene, race); } catch (e) { W.count = 0; }
    return out;
  };
})(window.PW);
