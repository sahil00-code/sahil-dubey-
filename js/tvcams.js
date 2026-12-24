// PITWALL — clear TV camera spots.
// The broadcast cameras were placed before the woods, flags, camera scaffolds and other
// roadside dressing went in, so some ended up filming a tree trunk or a scaffold with the
// car a speck behind it. Once the whole circuit is built, every camera looks down the stretch
// of track it covers (from where the car appears to where the shot cuts away) and checks what
// is in the way. A camera with a poor view moves to the clearest nearby spot: a little along
// the track, further back, higher up on a cherry picker, or across to the other side.
(function (PW) {
  const V = PW.View3D, T = window.THREE;
  if (!T || !V || !V.build) return;
  const TV = (PW.TvCams = { CELL: 40 });

  // tall, solid things only: see-through fences, the ground, the sky and the terrain don't block a shot
  TV.collect = function () {
    const boxes = [], spheres = [], fence = [], cars = new Set();
    if (V.cars) for (const m of V.cars.values()) if (m.root) cars.add(m.root);
    const under = (o) => { for (let q = o; q; q = q.parent) if (cars.has(q)) return true; return false; };
    const bb = new T.Box3(), sz = new T.Vector3(), mtx = new T.Matrix4(), c = new T.Vector3(), sc = new T.Vector3(), qq = new T.Quaternion();
    V.scene.updateMatrixWorld(true);
    V.scene.traverse((o) => {
      if (!o.isMesh || !o.visible || !o.geometry || !o.geometry.attributes.position) return;
      const m = [].concat(o.material)[0];
      if (m && m.transparent && m.alphaTest > 0 && !o.isInstancedMesh && !under(o)) { // a see-through catch fence: right in front of the lens it fills the shot
        if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
        bb.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld); bb.getSize(sz);
        if (sz.y > 1 && sz.y < 6) { const pa = o.geometry.attributes.position; for (let i = 0; i < pa.count; i++) { c.fromBufferAttribute(pa, i).applyMatrix4(o.matrixWorld); fence.push({ x: c.x, y: c.y, z: c.z }); } }
        return;
      }
      if (!m || m.transparent || m.isShaderMaterial || m.isPointsMaterial || under(o)) return;
      const g = o.geometry;
      if (!g.boundingBox) g.computeBoundingBox();
      if (!g.boundingSphere) g.computeBoundingSphere();
      if (o.isInstancedMesh && g.type === 'BoxGeometry') { // city towers and other blocks: each instance as its own box
        for (let i = 0; i < o.count; i++) {
          o.getMatrixAt(i, mtx); mtx.premultiply(o.matrixWorld);
          bb.copy(g.boundingBox).applyMatrix4(mtx); bb.getSize(sz);
          if (sz.y < 1.4 || bb.max.y < 1.6 || sz.x > 150 || sz.z > 150) continue;
          boxes.push({ a: bb.min.clone(), b: bb.max.clone() });
        }
        return;
      }
      if (o.isInstancedMesh) {
        const bs = g.boundingSphere;
        for (let i = 0; i < o.count; i++) {
          o.getMatrixAt(i, mtx); mtx.premultiply(o.matrixWorld); mtx.decompose(c, qq, sc);
          const r = bs.radius * Math.max(sc.x, sc.y, sc.z) * 0.8; // canopies are not solid balls
          c.copy(bs.center).applyMatrix4(mtx);
          if (r < 0.6 || c.y + r < 1.5 || r > 40) continue;
          spheres.push({ x: c.x, y: c.y, z: c.z, r });
        }
        return;
      }
      bb.copy(g.boundingBox).applyMatrix4(o.matrixWorld); bb.getSize(sz);
      if (sz.y < 1.4 || bb.max.y < 1.6 || sz.x > 150 || sz.z > 150) return;
      boxes.push({ a: bb.min.clone(), b: bb.max.clone() });
    });
    // spatial hash on the ground plane
    const grid = new Map(), C = TV.CELL, put = (k, it) => { let l = grid.get(k); if (!l) grid.set(k, (l = [])); l.push(it); };
    const key = (i, j) => i * 73856093 ^ j * 19349663;
    for (const b of boxes) for (let i = Math.floor(b.a.x / C); i <= Math.floor(b.b.x / C); i++) for (let j = Math.floor(b.a.z / C); j <= Math.floor(b.b.z / C); j++) put(key(i, j), b);
    for (const s of spheres) for (let i = Math.floor((s.x - s.r) / C); i <= Math.floor((s.x + s.r) / C); i++) for (let j = Math.floor((s.z - s.r) / C); j <= Math.floor((s.z + s.r) / C); j++) put(key(i, j), s);
    const fg = new Map(); // fence points, 10 m cells; keep the highest point per cell spot
    for (const f of fence) { const k = key(Math.floor(f.x / 10), Math.floor(f.z / 10)); let l = fg.get(k); if (!l) fg.set(k, (l = [])); l.push(f); }
    TV.fence = fg; TV.nFence = fence.length;
    TV.grid = grid; TV.key = key; TV.nBoxes = boxes.length; TV.nSpheres = spheres.length;
  };

  let stamp = 0;
    // is the segment from A to B blocked? (the last few metres at the car end are ignored: kerbs, barriers)
  TV.blocked = function (ax, ay, az, bx, by, bz) {
    const dx = bx - ax, dy = by - ay, dz = bz - az, len = Math.hypot(dx, dy, dz), C = TV.CELL, t1 = 1 - Math.min(0.5, 6 / len);
    const n = Math.ceil(len / (C * 0.5)); stamp++;
    for (let k = 0; k <= n; k++) {
      const f = k / n, l = TV.grid.get(TV.key(Math.floor((ax + dx * f) / C), Math.floor((az + dz * f) / C)));
      if (!l) continue;
      for (const o of l) {
        if (o.st === stamp) continue; o.st = stamp;
        if (o.r) { // segment vs sphere
          const fx = ax - o.x, fy = ay - o.y, fz = az - o.z, A = dx * dx + dy * dy + dz * dz, Bq = 2 * (fx * dx + fy * dy + fz * dz), Cq = fx * fx + fy * fy + fz * fz - o.r * o.r;
          const disc = Bq * Bq - 4 * A * Cq; if (disc < 0) continue;
          const sq = Math.sqrt(disc), u0 = (-Bq - sq) / (2 * A), u1 = (-Bq + sq) / (2 * A);
          if (u1 > 0.01 && u0 < t1) return true;
        } else { // segment vs box (slabs)
          let u0 = 0.01, u1 = t1, ok = true;
          for (const [p, d, lo, hi] of [[ax, dx, o.a.x, o.b.x], [ay, dy, o.a.y, o.b.y], [az, dz, o.a.z, o.b.z]]) {
            if (Math.abs(d) < 1e-9) { if (p < lo || p > hi) { ok = false; break; } continue; }
            let ta = (lo - p) / d, tb = (hi - p) / d; if (ta > tb) { const t = ta; ta = tb; tb = t; }
            u0 = Math.max(u0, ta); u1 = Math.min(u1, tb); if (u0 > u1) { ok = false; break; }
          }
          if (ok) return true;
        }
      }
    }
    return false;
  };

  // share of the covered stretch the camera can see, weighted towards where the car fills the frame
  const SAMPLES = [[-170, 0.5], [-120, 0.7], [-80, 1], [-45, 1.2], [-15, 1.2], [15, 1.2], [45, 1.1], [90, 0.9], [140, 0.6], [200, 0.4]];
  TV.score = function (x, y, z, s) {
    const tr = V.race.track, L = tr.L; let sum = 0, tot = 0;
    for (const [d, w] of SAMPLES) {
      const ss = PW.mod(s + d, L);
      for (const lat of [-3, 3]) {
        const q = V.P(ss, lat), h = V.E(ss, lat) + 0.7;
        tot += w; if (!TV.blocked(x, y, z, q.x, h, q.z)) sum += w;
      }
    }
    return sum / tot;
  };

  TV.place = function (race) {
    if (!V.spots || !V.spots.length || !V.P || !V.E) return;
    TV.collect();
    const tr = race.track, L = tr.L, before = [], after = [];
    for (const sp of V.spots) {
      const s0 = sp.s, h0 = sp.y - V.E(s0), q0 = V.P(s0, 0);
      const side0 = Math.sign((sp.x - q0.x) * q0.nx + (sp.z - q0.z) * q0.nz) || 1;
      const sc0 = TV.score(sp.x, sp.y, sp.z, sp.s) - (TV.nearFence(sp.x, sp.y, sp.z) ? 0.5 : 0); before.push(sc0);
      if (sc0 >= 0.9) { after.push(sc0); continue; }
      let best = { sc: sc0 + 0.06, x: sp.x, y: sp.y, z: sp.z, s: sp.s }; // a move has to be clearly better
      for (const ds of [0, -25, 25, -50, 50, -80]) for (const side of [side0, -side0]) for (const lat of [20, 24, 29]) for (const hh of [h0, 9, 13, 17]) {
        const s = PW.mod(s0 + ds, L), q = V.P(s, side * lat), y = V.E(s, side * lat) + hh;
        if (TV.inside(q.x, y, q.z) || TV.nearFence(q.x, y, q.z)) continue;
        const pen = (ds ? 0.015 : 0) + (side !== side0 ? 0.03 : 0) + (hh > 14 ? 0.02 : 0); // stay close to the original if it's nearly as good
        const sc = TV.score(q.x, y, q.z, s) - pen;
        if (sc > best.sc) best = { sc, x: q.x, y, z: q.z, s };
        if (best.sc > 0.97) break;
      }
      Object.assign(sp, { x: best.x, y: best.y, z: best.z, s: best.s });
      after.push(TV.score(sp.x, sp.y, sp.z, sp.s) - (TV.nearFence(sp.x, sp.y, sp.z) ? 0.5 : 0));
    }
    const avg = (a) => a.reduce((p, v) => p + v, 0) / Math.max(1, a.length);
    TV.stats = { before: avg(before), after: avg(after), worstBefore: Math.min(...before), worstAfter: Math.min(...after), n: V.spots.length };
  };

  // a camera close behind a catch fence films through the mesh, unless it's well above it
  TV.nearFence = function (x, y, z) {
    if (!TV.fence) return false;
    const i0 = Math.floor(x / 10), j0 = Math.floor(z / 10);
    for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) {
      const l = TV.fence.get(TV.key(i, j)); if (!l) continue;
      for (const f of l) if (Math.hypot(f.x - x, f.z - z) < 7 && y < f.y + 1.5) return true;
    }
    return false;
  };

  TV.inside = function (x, y, z) {
    const l = TV.grid.get(TV.key(Math.floor(x / TV.CELL), Math.floor(z / TV.CELL))); if (!l) return false;
    for (const o of l) {
      if (o.r) { if (Math.hypot(x - o.x, y - o.y, z - o.z) < o.r + 1) return true; }
      else if (x > o.a.x - 1 && x < o.b.x + 1 && y > o.a.y - 1 && y < o.b.y + 1 && z > o.a.z - 1 && z < o.b.z + 1) return true;
    }
    return false;
  };

  // the helicopter circles the car 85 m out at 60 m. When a tower, a grandstand roof or a tree is between
  // it and the car, it swings round to the nearest clear angle, climbing if it has to; once the way is
  // clear at the normal height again it drops back down
  let heliT = 0;
  TV.heliFix = function (p, dt) {
    if (!TV.grid) return;
    if (V.heliH == null) V.heliH = 60;
    const tgt = V.heliTgt;
    if (tgt) {
      const d = Math.atan2(Math.sin(tgt.a - V.heliA), Math.cos(tgt.a - V.heliA)), st = Math.sign(d) * Math.min(Math.abs(d), dt * 0.6);
      V.heliA += st; V.heliH += (tgt.h - V.heliH) * Math.min(1, dt * 0.9);
      if (Math.abs(d) < 0.01 && Math.abs(tgt.h - V.heliH) < 0.5) V.heliTgt = null;
    }
    if ((heliT -= dt) > 0) return; heliT = 0.2;
    const clear = (a, h) => { // the car and the ground just ahead of and behind it
      const cx = p.x + Math.cos(a) * 85, cy = p.y + h, cz = p.z + Math.sin(a) * 85;
      return !TV.blocked(cx, cy, cz, p.x, p.y + 0.5, p.z) && !TV.blocked(cx, cy, cz, p.x - Math.sin(a) * 14, p.y + 0.5, p.z + Math.cos(a) * 14)
        && !TV.blocked(cx, cy, cz, p.x + Math.sin(a) * 14, p.y + 0.5, p.z - Math.cos(a) * 14)
        && nearOk(cx, cy, cz, p.x + Math.cos(a) * 40, p.y + 0.5, p.z + Math.sin(a) * 40); // the lower part of the frame, between car and helicopter
    };
    const covered = (x, z) => { // under a roof or inside a building footprint
      const l = TV.grid.get(TV.key(Math.floor(x / TV.CELL), Math.floor(z / TV.CELL))); if (!l) return false;
      for (const o of l) if (!o.r && x > o.a.x && x < o.b.x && z > o.a.z && z < o.b.z) return true;
      return false;
    };
    const nearOk = (cx, cy, cz, gx, gy, gz) => covered(gx, gz) || !TV.blocked(cx, cy, cz, gx, gy, gz); // ground under a stand can't be seen from anywhere
    const a0 = tgt ? tgt.a : V.heliA, h0 = tgt ? tgt.h : V.heliH;
    if (clear(a0, h0)) { if (!tgt && h0 > 60.5 && clear(a0, 60)) V.heliTgt = { a: a0, h: 60 }; return; }
    // look ahead too: aim for an angle that stays clear for a while, not one about to close up
    for (const h of [60, 90, 125]) for (let k = 1; k <= 10; k++) for (const sg of [1, -1]) {
      const a = a0 + sg * k * 0.18;
      if (clear(a, h)) { V.heliTgt = { a, h }; return; }
    }
    const carOnly = (a, h) => !TV.blocked(p.x + Math.cos(a) * 85, p.y + h, p.z + Math.sin(a) * 85, p.x, p.y + 0.5, p.z);
    if (carOnly(a0, h0)) return; // the full check is fussy among palms and lamp posts: the car in view will do
    for (const h of [60, 90, 125]) for (let k = 1; k <= 10; k++) for (const sg of [1, -1]) {
      const a = a0 + sg * k * 0.18;
      if (carOnly(a, h)) { V.heliTgt = { a, h }; return; }
    }
    V.heliTgt = { a: a0, h: 160 }; // nothing clear nearby: straight up over the rooftops
  };

  const baseBuild = V.build;
  V.build = function (race) {
    const out = baseBuild.apply(this, arguments);
    try { const t0 = performance.now(); TV.place(race); if (TV.stats) TV.stats.ms = Math.round(performance.now() - t0); } catch (e) { TV.err = String(e); }
    return out;
  };
})(window.PW);
