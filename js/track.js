// PITWALL — track geometry: centripetal Catmull-Rom spline, curvature,
// and a physics speed profile (lateral grip limit + accel/brake passes).
(function (PW) {
  function catmull(p0, p1, p2, p3, t) {
    const d = (p, q) => Math.pow(Math.hypot(q[0] - p[0], q[1] - p[1]), 0.5) || 1e-4;
    const t0 = 0, t1 = t0 + d(p0, p1), t2 = t1 + d(p1, p2), t3 = t2 + d(p2, p3);
    const tt = t1 + (t2 - t1) * t;
    const lerp = (pa, pb, ta, tb) => [
      ((tb - tt) / (tb - ta)) * pa[0] + ((tt - ta) / (tb - ta)) * pb[0],
      ((tb - tt) / (tb - ta)) * pa[1] + ((tt - ta) / (tb - ta)) * pb[1],
    ];
    const A1 = lerp(p0, p1, t0, t1), A2 = lerp(p1, p2, t1, t2), A3 = lerp(p2, p3, t2, t3);
    const B1 = lerp(A1, A2, t0, t2), B2 = lerp(A2, A3, t1, t3);
    return lerp(B1, B2, t1, t2);
  }

  function smoothCircular(arr, win, passes) {
    const K = arr.length, h = (win - 1) >> 1;
    let a = Float64Array.from(arr);
    for (let p = 0; p < passes; p++) {
      const b = new Float64Array(K);
      for (let i = 0; i < K; i++) {
        let s = 0;
        for (let j = -h; j <= h; j++) s += a[(i + j + K) % K];
        b[i] = s / win;
      }
      a = b;
    }
    return a;
  }

  // Find contiguous circular runs where pred(i) holds. Returns [{i0, n}].
  function runs(K, pred) {
    let start = 0;
    while (start < K && pred(start)) start++;
    if (start === K) return [{ i0: 0, n: K }];
    const out = [];
    let cur = null;
    for (let k = 1; k <= K; k++) {
      const i = (start + k) % K;
      if (pred(i)) {
        if (!cur) cur = { i0: i, n: 0 };
        cur.n++;
      } else if (cur) { out.push(cur); cur = null; }
    }
    if (cur) out.push(cur);
    return out;
  }

  PW.buildTrack = function (def) {
    const P = def.points, n = P.length, raw = [];
    for (let i = 0; i < n; i++) {
      const p0 = P[(i - 1 + n) % n], p1 = P[i], p2 = P[(i + 1) % n], p3 = P[(i + 2) % n];
      for (let j = 0; j < 60; j++) raw.push(catmull(p0, p1, p2, p3, j / 60));
    }
    const m = raw.length, cum = [0];
    for (let i = 1; i <= m; i++) {
      const a = raw[i - 1], b = raw[i % m];
      cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
    }
    const L = def.length, scale = L / cum[m];
    const K = Math.round(L / 3), ds = L / K;
    const x = new Float64Array(K), y = new Float64Array(K);
    let j = 0;
    for (let i = 0; i < K; i++) {
      const target = (i * ds) / scale;
      while (cum[j + 1] < target) j++;
      const f = (target - cum[j]) / (cum[j + 1] - cum[j] || 1);
      const a = raw[j], b = raw[(j + 1) % m];
      x[i] = (a[0] + (b[0] - a[0]) * f) * scale;
      y[i] = (a[1] + (b[1] - a[1]) * f) * scale;
    }

    const hd = new Float64Array(K);
    for (let i = 0; i < K; i++) {
      const k2 = (i + 1) % K;
      hd[i] = Math.atan2(y[k2] - y[i], x[k2] - x[i]);
    }
    const kraw = new Float64Array(K);
    for (let i = 0; i < K; i++) {
      let d = hd[(i + 1) % K] - hd[i];
      while (d > Math.PI) d -= 2 * Math.PI;
      while (d < -Math.PI) d += 2 * Math.PI;
      kraw[i] = d / ds;
    }
    const kap = smoothCircular(kraw, 9, 3);

    // Corners: runs of meaningful curvature, numbered from the start line.
    const corners = runs(K, (i) => Math.abs(kap[i]) > 1 / 220)
      .filter((r) => r.n * ds > 25)
      .map((r) => {
        let best = r.i0, bk = 0;
        for (let q = 0; q < r.n; q++) {
          const i = (r.i0 + q) % K;
          if (Math.abs(kap[i]) > bk) { bk = Math.abs(kap[i]); best = i; }
        }
        return { i: best, s: best * ds, dir: Math.sign(kap[best]) };
      })
      .sort((a, b) => a.s - b.s)
      .map((c, idx) => ({ ...c, n: idx + 1 }));

    // Banking (def.banks: [{ corner, deg }]): tan of the bank angle along the lap and which
    // side is the outside (positive curvature turns towards +lat, so its outside is -lat).
    const bankTan = new Float64Array(K), bankSide = new Int8Array(K);
    for (const b of def.banks || []) {
      const c = corners.find((x) => x.n === b.corner); if (!c) continue;
      let i0 = c.i, i1 = c.i; // the whole bend, wherever the curvature stays meaningful
      while (Math.abs(kap[PW.mod(i0 - 1, K)]) > 1 / 450 && (c.i - i0) * ds < 600) i0--;
      while (Math.abs(kap[(i1 + 1) % K]) > 1 / 450 && (i1 - c.i) * ds < 600) i1++;
      const t = Math.tan((b.deg * Math.PI) / 180), ramp = Math.max(1, Math.round(45 / ds));
      for (let q = i0 - ramp; q <= i1 + ramp; q++) {
        const i = PW.mod(q, K), f = q < i0 ? (q - (i0 - ramp)) / ramp : q > i1 ? ((i1 + ramp) - q) / ramp : 1;
        const sm = f * f * (3 - 2 * f);
        if (sm * t > bankTan[i]) { bankTan[i] = sm * t; bankSide[i] = -(c.dir || 1); }
      }
    }

    // Speed profile (banking adds cornering capacity: gravity helps hold the car in)
    const vmax = 92, aLat = def.grip || 36, brake = 42;
    const acc = (v) => 16 * (1 - v / vmax) + 1.0;
    const v = new Float64Array(K);
    for (let i = 0; i < K; i++) v[i] = Math.min(vmax, Math.sqrt((aLat + 9.81 * bankTan[i] * 1.6) / Math.max(1e-6, Math.abs(kap[i]))));
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < K; i++) {
        const k2 = (i + 1) % K;
        v[k2] = Math.min(v[k2], Math.sqrt(v[i] * v[i] + 2 * acc(v[i]) * ds));
      }
      for (let i = K - 1; i >= 0; i--) {
        const k2 = (i + 1) % K;
        v[i] = Math.min(v[i], Math.sqrt(v[k2] * v[k2] + 2 * brake * ds));
      }
    }
    const tcum = new Float64Array(K + 1);
    for (let i = 0; i < K; i++) tcum[i + 1] = tcum[i] + ds / v[i];
    const refLap = tcum[K];

    // Overtaking / DRS zones: the two longest full-throttle stretches.
    let zr = runs(K, (i) => v[i] > 0.9 * vmax).filter((r) => r.n * ds > 300);
    if (zr.length < 2) zr = runs(K, (i) => v[i] > 0.8 * vmax).filter((r) => r.n * ds > 250);
    zr.sort((a, b) => b.n - a.n);
    const zones = zr.slice(0, 2).map((r) => {
      const s0 = r.i0 * ds;
      return { s0, s1: s0 + r.n * ds, len: r.n * ds, drs: true };
    });

    for (const c of corners) c.minV = v[c.i];

    // Signed area → which side is the infield (used for the pit lane).
    let area = 0;
    for (let i = 0; i < K; i++) {
      const k2 = (i + 1) % K;
      area += x[i] * y[k2] - x[k2] * y[i];
    }
    const pitSide = area > 0 ? 1 : -1;

    const T = {
      def, L, K, ds, x, y, hd, kap, v, vmax, refLap, tcum, zones, corners, pitSide,
      sectors: [0, L / 3, (2 * L) / 3],
      speedAt(s) {
        const f = PW.mod(s, L) / ds, i0 = Math.floor(f) % K, i1 = (i0 + 1) % K, t = f - Math.floor(f);
        return v[i0] + (v[i1] - v[i0]) * t;
      },
      posAt(s) {
        const f = PW.mod(s, L) / ds, i0 = Math.floor(f) % K, i1 = (i0 + 1) % K, t = f - Math.floor(f);
        const h = hd[i0];
        return { x: x[i0] + (x[i1] - x[i0]) * t, y: y[i0] + (y[i1] - y[i0]) * t, nx: -Math.sin(h), ny: Math.cos(h), h };
      },
      timeBetween(s0, s1) { // reference time to drive from s0 to s1 (span shorter than a lap)
        const at = (s) => {
          const f = PW.mod(s, L) / ds, i = Math.floor(f) % K;
          return tcum[i] + (f - Math.floor(f)) * (ds / v[i]);
        };
        let t = at(s1) - at(s0);
        if (t < 0) t += refLap;
        return t;
      },
    };

    // Pit lane: from 260 m before the line to 340 m after it.
    T.pitIn = L - 260;
    T.pitLen = 600;
    T.pitBox = T.pitLen * 0.55;
    // each team's box, in metres after pit entry, in front of its garage
    T.boxOffset = (gi) => { const n = PW.TEAMS.length, gW = (T.pitLen * 0.62) / n; return T.pitLen * 0.19 + gi * gW + gW / 2; };
    const tNorm = T.timeBetween(T.pitIn, T.pitIn + T.pitLen);
    T.pitSpeed = T.pitLen / (tNorm + def.pitLoss - 2.4);

    let minx = Infinity, miny = Infinity, maxx = -Infinity, maxy = -Infinity;
    for (let i = 0; i < K; i++) {
      minx = Math.min(minx, x[i]); maxx = Math.max(maxx, x[i]);
      miny = Math.min(miny, y[i]); maxy = Math.max(maxy, y[i]);
    }
    T.bbox = { minx, miny, maxx, maxy };

    // Elevation: flat everywhere except a bridge where a figure-8 crosses itself.
    T.elev = () => 0;
    // Banked height: the road pivots on its inside edge (lat 10.4 in), rises to the outside
    // barrier (lat 17 out), then an embankment runs back down to the ground by lat 52.
    T.bankTan = bankTan; T.banked = bankTan.some((t) => t > 0);
    T.bankAt = (s) => { const f = PW.mod(s, L) / ds, i0 = Math.floor(f) % K, i1 = (i0 + 1) % K, u = f - Math.floor(f); return { t: bankTan[i0] + (bankTan[i1] - bankTan[i0]) * u, side: bankSide[i0] || bankSide[i1] }; };
    T.bankH = (s, lat) => {
      if (!T.banked) return 0;
      const b = T.bankAt(s); if (b.t <= 0) return 0;
      const o = lat * b.side; // + towards the outside of the bend
      if (o <= -10.4) return 0;
      if (o <= 17) return (o + 10.4) * b.t;
      return 27.4 * b.t * Math.max(0, 1 - (o - 17) / 35);
    };
    T.bankRoll = (s) => { const b = T.bankAt(s); return Math.atan(b.t) * (b.side || 0); }; // roll towards +lat
    if (def.bridge) {
      const bx = def.bridge.pt[0] * scale, by = def.bridge.pt[1] * scale, near = [];
      for (let i = 0; i < K; i++) if (Math.hypot(x[i] - bx, y[i] - by) < 30) near.push(i);
      const passes = []; // group consecutive samples into passes
      for (const i of near) { const g = passes[passes.length - 1]; if (g && i - g[g.length - 1] < 20) g.push(i); else passes.push([i]); }
      const pass = passes[Math.min(passes.length - 1, (def.bridge.pass || 2) - 1)];
      let bi = pass[0], bd = Infinity;
      for (const i of pass) { const d = Math.hypot(x[i] - bx, y[i] - by); if (d < bd) { bd = d; bi = i; } }
      const sb = bi * ds, h = def.bridge.h || 7.5, span = def.bridge.span || 300;
      T.bridgeS = sb; T.bridgeSpan = span; T.bridgeH = h;
      T.elev = (s) => {
        let d = Math.abs(PW.mod(s - sb + L / 2, L) - L / 2);
        const t = PW.clamp((d - span * 0.18) / (span * 0.82), 0, 1);
        return h * (1 - t * t * (3 - 2 * t));
      };
    }
    return T;
  };
})(window.PW);
