// PITWALL — static batching for Smooth.
// The scenery is built from hundreds of small separate pieces (grandstand sections, boards, posts,
// buildings), and every piece costs the processor a draw command each frame. That's the main load on
// a phone. On Smooth, pieces that share a material and sit in the same 250 m patch are merged into one
// mesh, so the patch costs one draw command.
//
// Safety: the originals stay in the scene, just hidden from the camera (moved to layer 31). Every frame
// a guard checks each merged piece; if the game moves one, hides it (or a parent), or gives it another
// material, its patch is split back into the originals at once. So nothing can freeze in place.
(function (PW) {
  const V = PW.View3D, T = window.THREE;
  if (!V || !V.build || !V.render || !T) return;
  const B = (PW.Batch = { groups: [], merged: 0, pieces: 0 });
  const CELL = 250, MAX_VERTS = 6000, HIDE = 31;
  B.on = () => V.quality === 'low' && (!PW.Settings || PW.Settings.get('batching') !== false);
  const BASE_OBR = T.Object3D.prototype.onBeforeRender;

  // materials that look the same are interchangeable: many pieces get their own copy of an identical material
  const look = (m) => m.pwLook || (m.pwLook = [m.type, m.color ? m.color.getHex() : '', m.emissive ? m.emissive.getHex() : '', m.map ? m.map.uuid : '', m.alphaMap ? m.alphaMap.uuid : '',
    m.transparent ? 't' + m.opacity : '', m.alphaTest, m.side, m.depthWrite ? 1 : 0, m.depthTest ? 1 : 0, m.blending, m.polygonOffset ? m.polygonOffsetFactor + '/' + m.polygonOffsetUnits : '', m.vertexColors ? 1 : 0,
    m.fog ? 1 : 0, m.toneMapped ? 1 : 0, m.onBeforeCompile === T.Material.prototype.onBeforeCompile ? '' : m.uuid].join(':'));
  const state = (m) => (m.color ? m.color.getHex() : 0) + '/' + (m.emissive ? m.emissive.getHex() : 0) + '/' + m.opacity + '/' + (m.map ? m.map.uuid : '') + '/' + m.visible;
  const sig = (g) => ['position', 'normal', 'uv', 'color'].map((k) => (g.attributes[k] ? k + g.attributes[k].itemSize : '')).join(',');
  const shown = (o) => { for (let x = o; x; x = x.parent) if (!x.visible) return false; return true; };

  const mergeInto = (members) => {
    // world-space, non-indexed copies, concatenated
    const parts = members.map((o) => { o.updateWorldMatrix(true, false); const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()); g.applyMatrix4(o.matrixWorld); return g; });
    const out = new T.BufferGeometry();
    for (const k of ['position', 'normal', 'uv', 'color']) {
      if (!parts[0].attributes[k]) continue;
      const n = parts[0].attributes[k].itemSize, total = parts.reduce((s, g) => s + g.attributes[k].count, 0), arr = new Float32Array(total * n);
      let off = 0; for (const g of parts) { const a = g.attributes[k]; const get = [a.getX, a.getY, a.getZ, a.getW]; for (let i = 0; i < a.count; i++) for (let j = 0; j < n; j++) arr[off++] = get[j].call(a, i); }
      out.setAttribute(k, new T.BufferAttribute(arr, n));
    }
    parts.forEach((g) => g.dispose());
    out.computeBoundingSphere(); out.computeBoundingBox();
    return out;
  };

  B.build = function () {
    B.groups = []; B.merged = 0; B.pieces = 0;
    if (!B.on() || !V.scene) return;
    const skip = new Set();
    if (V.cars) for (const m of V.cars.values()) if (m.root) m.root.traverse((o) => skip.add(o));
    const buckets = new Map();
    V.scene.updateMatrixWorld(true);
    V.scene.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || skip.has(o) || !o.geometry || !o.geometry.attributes.position) return;
      const m = o.material;
      if (!m || Array.isArray(m) || m.isShaderMaterial || o.onBeforeRender !== BASE_OBR || o.geometry.morphAttributes.position) return;
      if (o.geometry.attributes.position.count > MAX_VERTS || !o.layers.test(V.camera.layers) || !shown(o)) return;
      const p = new T.Vector3().setFromMatrixPosition(o.matrixWorld);
      const key = [look(m), Math.floor(p.x / CELL), Math.floor(p.z / CELL), sig(o.geometry), o.castShadow ? 1 : 0, o.receiveShadow ? 1 : 0, o.frustumCulled ? 1 : 0, o.renderOrder].join('|'); // a single material draws a box's face groups in one go anyway
      (buckets.get(key) || buckets.set(key, []).get(key)).push(o);
    });
    for (const members of buckets.values()) {
      if (members.length < 2) continue;
      const m0 = members[0], mesh = new T.Mesh(mergeInto(members), m0.material);
      mesh.castShadow = m0.castShadow; mesh.receiveShadow = m0.receiveShadow; mesh.frustumCulled = m0.frustumCulled;
      mesh.matrixAutoUpdate = false; mesh.name = 'pw-batch'; mesh.renderOrder = m0.renderOrder;
      V.scene.add(mesh);
      const snap = members.map((o) => ({ o, mask: o.layers.mask, mat: o.material, st: state(o.material), e: o.matrixWorld.elements.slice(12, 15).concat(o.matrixWorld.elements[0], o.matrixWorld.elements[10]) }));
      for (const o of members) o.layers.set(HIDE);
      B.groups.push({ mesh, snap }); B.merged++; B.pieces += members.length;
    }
  };

  // split a patch back into its originals
  const undo = (g) => {
    for (const s of g.snap) s.o.layers.mask = s.mask;
    if (g.mesh.parent) g.mesh.parent.remove(g.mesh);
    g.mesh.geometry.dispose(); g.dead = true; B.undone = (B.undone || 0) + 1;
  };
  B.guard = function () {
    if (!B.groups.length) return;
    let any = false;
    for (const g of B.groups) {
      if (g.dead) continue;
      for (const s of g.snap) {
        const o = s.o, e = o.matrixWorld.elements;
        if (o.material !== s.mat || state(o.material) !== s.st || !shown(o) || !o.parent || Math.abs(e[12] - s.e[0]) > 1e-3 || Math.abs(e[13] - s.e[1]) > 1e-3 || Math.abs(e[14] - s.e[2]) > 1e-3 || Math.abs(e[0] - s.e[3]) > 1e-4 || Math.abs(e[10] - s.e[4]) > 1e-4) { undo(g); any = true; break; }
      }
    }
    if (any) B.groups = B.groups.filter((g) => !g.dead);
  };
  B.off = function () { for (const g of B.groups) if (!g.dead) undo(g); B.groups = []; };

  const baseBuild = V.build;
  V.build = function () {
    const r = baseBuild.apply(this, arguments);
    try { B.build(); } catch (e) { B.err = String(e); B.off(); }
    return r;
  };
  const baseRender = V.render;
  V.render = function () {
    if (B.groups.length) { try { if (!B.on()) B.off(); else B.guard(); } catch (e) { B.err = String(e); B.off(); } }
    return baseRender.apply(this, arguments);
  };
})(window.PW);
