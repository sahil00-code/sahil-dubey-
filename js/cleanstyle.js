// PITWALL — the clean, bright look.
// One consistent style over the whole picture, in place of a pile of separate realism effects:
//   * light: a strong, slightly warm sun and a bright, neutral fill, so shade is a soft grey
//     instead of the deep blue the sky dome used to pour into every shadow;
//   * surfaces: scenery reflects much less of the sky and its bump maps are toned down, so
//     grass, run-off, walls and stands read as clean, solid colours;
//   * picture: no film grain, chromatic fringing or teal "cinematic" grade, a light vignette,
//     a touch more colour and a gentle contrast.
// The cars keep their glossy paint and reflections. Night races keep their mood (only the
// picture clean-up applies). Options → Video → Clean bright look switches back to the old look.
(function (PW) {
  const V = PW.View3D, Gx = PW.Gfx, T = window.THREE;
  if (!T || !V || !V.build || !Gx || !Gx.Post) return;
  const CL = (PW.CleanStyle = {
    cfg: {
      sun: 1.12, hemi: 1.25, goldenHemi: 1.0, hemiCol: 0xe6ecef, hemiGround: 0x6f7a55, env: 0.45, nrm: 0.55,
      sat: 1.14, contrast: 1.1, vig: 0.16, exp: 0.98, goldenGrade: 0.35, rays: 0.6, tarmac: 0.85, goldenFill: 0xb4c6e0, goldenTint: 0.5,
    },
  });
  CL.on = () => !(PW.Settings && PW.Settings.get('cleanLook') === false);

  // ---- the picture ----
  const baseRender = Gx.Post.prototype.render, WHITE = new T.Color(1, 1, 1);
  Gx.Post.prototype.render = function (scene, camera, p) {
    if (p && CL.on()) {
      const c = CL.cfg, gold = V.todName === 'golden' || V.todName === 'dusk';
      p = Object.assign({}, p, {
        grain: 0, ca: 0, rays: (p.rays || 0) * c.rays, // less milky glare when driving into a low sun
        grade: gold ? (p.grade || 0) * c.goldenGrade : 0, // sunsets keep a little warmth
        vignette: Math.min(p.vignette == null ? 0.3 : p.vignette, c.vig),
        sat: (p.sat == null ? 1 : p.sat) * c.sat,
        contrast: c.contrast,
        exposure: (p.exposure == null ? 1 : p.exposure) * (V.todName === 'night' ? 1 : c.exp),
        tint: gold && p.tint ? p.tint.clone().lerp(WHITE, c.goldenTint) : p.tint, // half the amber wash: the low sun is warm enough
      });
    }
    return baseRender.call(this, scene, camera, p);
  };

  // ---- light and surfaces, once the circuit is built ----
  CL.apply = function () {
    const c = CL.cfg, tn = V.todName, lit = tn === 'day' || tn === 'golden';
    if (lit && V.tod) {
      V.tod = Object.assign({}, V.tod, { sunI: V.tod.sunI * (tn === 'golden' ? 1 : c.sun), hemi: V.tod.hemi * (tn === 'golden' ? c.goldenHemi : c.hemi) }); // a low sun already floods the scene: no extra fill
      if (V.hemi) { V.hemi.color.set(tn === 'golden' ? c.goldenFill : c.hemiCol); V.hemi.groundColor.set(c.hemiGround); } // golden hour: warm sun, cool blue shade, so the grass stays green
      if (tn === 'day' && V.trackBase) V.trackBase *= c.tarmac; // darker asphalt against the bright grass
    }
    const cars = new Set(); if (V.cars) for (const m of V.cars.values()) if (m.root) cars.add(m.root);
    const under = (o) => { for (let q = o; q; q = q.parent) if (cars.has(q)) return true; return false; };
    let n = 0;
    V.scene.traverse((o) => {
      if (!o.isMesh || !o.material || under(o)) return;
      for (const m of [].concat(o.material)) {
        if (!m || !m.isMeshStandardMaterial || m.userData.pwClean || m === V.trackMat) continue;
        m.userData.pwClean = true; n++;
        if (lit) m.envMapIntensity = (m.envMapIntensity == null ? 1 : m.envMapIntensity) * c.env; // the blue sky stops tinting every wall and lawn
        if (m.normalMap && m.normalScale) m.normalScale.multiplyScalar(c.nrm);
      }
    });
    CL.count = n;
  };

  const baseBuild = V.build;
  V.build = function (race) {
    const out = baseBuild.apply(this, arguments);
    try { if (CL.on()) CL.apply(); } catch (e) { CL.err = String(e); }
    return out;
  };
})(window.PW);
