// PITWALL — Smooth graphics: cheaper lighting for the scenery.
// On the Smooth setting (quality "low") every scenery material swaps the full physically based
// lighting, worked out for every pixel, for simple lighting worked out at the corners of each
// triangle (MeshLambertMaterial). Colours, textures, painted patterns and transparency carry over.
// Grass, track and the trees keep their own painted shading, which runs on top of either model.
// The cars keep their full paint. On a laptop chip this is the biggest saving left: the grass and
// track cover most of the screen, and each of their pixels now costs a fraction of what it did.
(function (PW) {
  const V = PW.View3D, T = window.THREE;
  if (!V || !V.build || !T) return;
  const SM = (PW.SmoothMode = { swapped: 0 });
  SM.on = () => V.quality === 'low';
  const COPY = ['name', 'color', 'map', 'emissive', 'emissiveMap', 'emissiveIntensity', 'alphaMap', 'aoMap', 'aoMapIntensity', 'lightMap', 'lightMapIntensity',
    'transparent', 'opacity', 'alphaTest', 'side', 'depthWrite', 'depthTest', 'blending', 'polygonOffset', 'polygonOffsetFactor', 'polygonOffsetUnits',
    'vertexColors', 'fog', 'visible', 'colorWrite', 'toneMapped', 'userData', 'onBeforeCompile', 'customProgramCacheKey'];
  const cache = new Map(), BASE_OBC = T.Material.prototype.onBeforeCompile, NEEDS_PBR = /geometryNormal|vNormal\b|metalnessFactor/;
  const lite = (m) => {
    if (!m || !(m.isMeshStandardMaterial) || m.userData.keepPbr) return m;
    // a custom shader that reads the full model's normals or metalness keeps the full model
    if (m.onBeforeCompile !== BASE_OBC && NEEDS_PBR.test(String(m.onBeforeCompile))) return m;
    let l = cache.get(m);
    if (!l) {
      l = new T.MeshLambertMaterial();
      for (const k of COPY) if (m[k] !== undefined && m[k] !== null) l[k] = m[k]; // colours shared, not copied: the wet track darkens V.trackMat.color every frame
      l.userData = Object.assign({}, m.userData, { pbr: m });
      // shaders written for the full model reach for "roughnessFactor" and the like after their own hooks:
      // the hooks don't exist here, so those lines are never inserted. Keep the cache keys apart all the same
      const key = m.customProgramCacheKey; l.customProgramCacheKey = () => 'lite|' + (key ? key.call(m) : '');
      // and hand those shaders the view position the full model has (the city towers fade with distance)
      const obc = m.onBeforeCompile;
      l.onBeforeCompile = function (sh, r) {
        if (obc !== BASE_OBC) obc.call(this, sh, r);
        if (/vViewPosition/.test(sh.fragmentShader) && !/varying vec3 vViewPosition/.test(sh.fragmentShader)) {
          sh.vertexShader = 'varying vec3 vViewPosition;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  vViewPosition = - mvPosition.xyz;');
          sh.fragmentShader = 'varying vec3 vViewPosition;\n' + sh.fragmentShader;
        }
      };
      cache.set(m, l); SM.swapped++;
    }
    return l;
  };
  SM.apply = function () {
    if (!SM.on() || !V.scene) return;
    const cars = new Set();
    if (V.cars) for (const m of V.cars.values()) if (m.root) m.root.traverse((o) => cars.add(o));
    V.scene.traverse((o) => {
      if (!o.isMesh || !o.material || cars.has(o) || o === V.trackMesh) return;
      o.material = Array.isArray(o.material) ? o.material.map(lite) : lite(o.material);
    });
  };
  const baseBuild = V.build;
  V.build = function () {
    const r = baseBuild.apply(this, arguments);
    cache.clear(); SM.swapped = 0;
    try { SM.apply(); } catch (e) { SM.err = String(e); }
    return r;
  };
})(window.PW);
