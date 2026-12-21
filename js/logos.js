// PITWALL — painted logos on the run-off.
// Real circuits paint big sponsor names on the grass and run-off where the TV cameras
// look: on the outside of the corners and along the main straight. Here each one is a
// strip of paint laid on the ground that bends with the track, slightly faded and
// scuffed, in white or a sponsor colour, and it takes shadows like the grass under it.
// All the names are the game's own invented sponsors.
(function (PW) {
  const V = PW.View3D, T = window.THREE, Gx = PW.Gfx;
  if (!V || !V.build || !T || !Gx) return;
  const LG = (PW.Logos = { count: 0 });

  const BRANDS = [['PITWALL', '#ffffff'], ['VELOCE OIL', '#ffd23f'], ['NOVA TELECOM', '#ffffff'], ['APEX TYRES', '#ffd23f'], ['KESTREL', '#ffffff'], ['ORBIT WATCH', '#ffffff']];
  let TEX = null;
  const atlas = () => TEX || (TEX = (() => { // one row per brand, white or coloured letters on transparent, with scuffs
    const W = 1024, RH = 128, cv = document.createElement('canvas'); cv.width = W; cv.height = RH * BRANDS.length;
    const g = cv.getContext('2d');
    BRANDS.forEach(([txt, col], i) => {
      const y = i * RH; g.save();
      g.font = '900 italic 104px Titillium Web, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle';
      const w = g.measureText(txt).width, sx = Math.min(1, (W - 40) / w);
      g.translate(W / 2, y + RH / 2 + 4); g.scale(sx, 1); g.fillStyle = col; g.fillText(txt, 0, 0); g.restore();
      // worn paint: specks rubbed off
      g.save(); g.globalCompositeOperation = 'destination-out';
      for (let k = 0; k < 900; k++) { g.fillStyle = `rgba(0,0,0,${0.3 + Math.random() * 0.5})`; g.fillRect(Math.random() * W, y + Math.random() * RH, 1 + Math.random() * 3, 1 + Math.random() * 2); }
      g.restore();
    });
    const t = new T.CanvasTexture(cv); t.encoding = T.sRGBEncoding; t.anisotropy = 8; return t;
  })());

  // a ground strip from s0 to s0+len between lat a and b, following the track
  const strip = (s0, len, a, b, row, flip) => {
    const P = V.P, E = V.E || (() => 0), n = Math.max(2, Math.ceil(len / 2)), pos = [], uv = [], idx = [];
    const v0 = 1 - (row + 1) / BRANDS.length, v1 = 1 - row / BRANDS.length;
    for (let i = 0; i <= n; i++) {
      const s = s0 + (len * i) / n, u = flip ? 1 - i / n : i / n;
      for (const [lat, v] of [[a, v0], [b, v1]]) { const q = P(s, lat); pos.push(q.x, E(s, lat) + 0.06, q.z); uv.push(u, v); }
      if (i < n) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    return g;
  };

  LG.build = function (scene, race) {
    LG.count = 0;
    const tr = race.track, L = tr.L, ps = tr.pitSide || 1;
    const mat = new T.MeshStandardMaterial({ map: atlas(), transparent: true, opacity: 0.94, depthWrite: false, roughness: 0.9, envMapIntensity: 0.3, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 });
    const spots = [];
    // the grass verges along the straights (the corners have gravel traps and painted run-off):
    // every ~240 m, alternating sides, wherever the next 38 m are nearly straight
    const straight = (s, len) => { for (let x = 0; x <= len; x += 4) if (Math.abs(tr.kap[Math.floor(PW.mod(s + x, L) / tr.ds) % tr.K]) > 1 / 700) return false; return true; };
    let side = -ps, row = 0;
    for (let s = 60; s < L - 40;) {
      if (straight(s, 38)) { spots.push({ s, len: 38, a: side * 10.9, b: side * 15.7, row: row++ % BRANDS.length }); side = -side; s += 240; } else s += 20;
    }
    // keep clear of the pit entry/exit and the bridge
    const inPit = (s) => PW.mod(s - tr.pitIn + 80, L) < tr.pitLen + 200;
    const nearBridge = (s) => tr.bridgeS != null && Math.abs(PW.mod(s - tr.bridgeS + L / 2, L) - L / 2) < (tr.bridgeSpan || 40) + 40;
    const used = [];
    for (const sp of spots) {
      const s0 = PW.mod(sp.s, L), mid = PW.mod(s0 + sp.len / 2, L);
      if ((Math.sign(sp.a) === ps && inPit(mid)) || nearBridge(mid)) continue;
      if (used.some((u) => u.side === Math.sign(sp.a) && Math.abs(PW.mod(u.s - mid + L / 2, L) - L / 2) < 50)) continue;
      used.push({ s: mid, side: Math.sign(sp.a) });
      // a sharp corner squeezes the outside edge: skip strips that would fold over themselves
            const m = new T.Mesh(strip(s0, sp.len, sp.a, sp.b, sp.row, sp.a > 0), mat);
      m.receiveShadow = true; m.renderOrder = 2; scene.add(m); LG.count++;
    }
  };

  const baseBuild = V.build;
  V.build = function (race) {
    const out = baseBuild.apply(this, arguments);
    try { if (V.scene && race && race.track) LG.build(V.scene, race); } catch (e) { console.warn('logos', e); }
    return out;
  };
})(window.PW);
