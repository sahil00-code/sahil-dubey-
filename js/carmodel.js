// PITWALL — cars built from a real 3D model: "2027 Formula 1 Car" by Abu Saif
// (https://sketchfab.com/3d-models/2027-formula-1-car-900b2d93db1b4fd7bfce436067e25287),
// licensed CC-BY-4.0, rescaled and simplified for the game (see models/convert.mjs).
// The model is loaded once; every 2026-era car is then assembled from it with the
// team's livery painted on, four spinning/steering wheels, wings that damage can
// bend or break off, and three levels of detail. Until it loads (or if it can't), the
// game keeps using the built-in procedural cars.
(function (PW) {
  const T = window.THREE, C3 = PW.Car3D;
  const M = (PW.CarModel = { ready: false, failed: false, credit: '"2027 Formula 1 Car" by Abu Saif (Sketchfab), CC BY 4.0' });
  if (!T || !C3 || !C3.make) return;
  // metres from the camera where a car switches to the lighter models: full detail (about 140k
  // triangles), the distant model (31k) and the far model (under 5k). Twenty full cars were most of
  // a laptop's frame, so the lower quality settings switch sooner
  // a zoomed-in TV camera shows a far car large: switch distances grow with the zoom (camera.fov),
  // so a car filling the screen through a long lens keeps its full detail
  const LODS = new Set(); let lodK = 1;
  M.retune = function () { // a new quality setting: new switch distances for every car on track
    const d = lodDist();
    for (const l of LODS) l.userData.base = l.levels.map((lv, i) => d[i] != null ? d[i] : lv.distance);
    lodK = -1; // forces zoomLods to rewrite them on the next frame
  };
  M.zoomLods = function (cam, scene) {
    const k = Math.max(1, Math.min(12, Math.tan((28 * Math.PI) / 180) / Math.tan(((cam.fov || 56) * Math.PI) / 360)));
    if (lodK > 0 && Math.abs(k - lodK) < 0.02 * lodK) return;
    lodK = k;
    for (const l of LODS) {
      let top = l; while (top.parent) top = top.parent;
      if (top !== scene) { if (!l.parent || !top.isScene) LODS.delete(l); continue; } // car gone with an old race
      l.levels.forEach((lv, i) => { lv.distance = l.userData.base[i] * k; });
    }
  };
  const lodDist = () => { const V = PW.View3D || {}, q = V.quality; return q === 'low' ? [0, 14, 34] : V.Q && V.Q.cheap ? [0, 20, 50] : q === 'ultra' ? [0, 40, 120] : [0, 30, 80]; };

  M.wanted = () => !PW.Settings || PW.Settings.get('carModel') !== 'simple';
  M.load = function () {
    if (M.loading || M.ready) return M.loading;
    if (!T.GLTFLoader) { M.failed = true; return Promise.resolve(false); }
    M.loading = new Promise((res) => {
      const done = (gltf) => {
        const g = (M.groups = {});
        for (const o of gltf.scene.children) { const m = (o.name || '').match(/^(.*)_lod([012])$/); if (m) (g[m[1]] = g[m[1]] || [])[+m[2]] = o; }
        // the painter puts the mirrored side at v .25, which on this model is the other flank: swap the flanks
        gltf.scene.traverse((o) => { if (o.isMesh && o.material && o.material.name === 'paint' && o.geometry.attributes.uv && !o.geometry.userData.flanked) { const a = o.geometry.attributes.uv; for (let i = 0; i < a.count; i++) a.setY(i, 1 - a.getY(i)); a.needsUpdate = true; o.geometry.userData.flanked = true; } });
        M.hubs = (gltf.asset && gltf.asset.extras && gltf.asset.extras.hubs) || null;
        M.ready = !!(g.body && M.hubs);
        M.failed = !M.ready;
        res(M.ready);
        M.onReady && M.onReady();
      };
      const fail = () => { M.failed = true; res(false); };
      // the plain .glb where the host serves it; otherwise the same file packed into a script
      const fromScript = () => {
        const sc = document.createElement('script'); sc.src = 'models/f1car.glb.js';
        sc.onload = () => {
          // the browser's own decoder turns the base64 into bytes (much faster than a loop, on a phone especially)
          const b64 = window.PW_CARMODEL_B64 || ''; window.PW_CARMODEL_B64 = null;
          fetch('data:application/octet-stream;base64,' + b64).then((r) => r.arrayBuffer()).catch(() => {
            const bin = atob(b64), buf = new Uint8Array(bin.length);
            for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
            return buf.buffer;
          }).then((ab) => { try { new T.GLTFLoader().parse(ab, '', done, fail); } catch (e) { fail(); } }, fail);
        };
        sc.onerror = fail; document.head.appendChild(sc);
      };
      new T.GLTFLoader().load('models/f1car.glb', done, undefined, fromScript);
    });
    return M.loading;
  };

  // Carbon fibre: the model's carbon parts have no UVs, so the 2x2 twill weave is generated in the
  // shader and projected from three sides (triplanar). It shows in both colour and gloss, and fades
  // out with distance so it never shimmers.
  // Helmet-cam cutaway: bodywork within NEAR_CUT metres of the camera is not drawn, so a camera
  // sitting just behind the driver's head sees past the roll hoop to the helmet and the halo.
  // 0 (off) for every other camera.
  const NEAR_CUT = (M.nearCut = { value: 0 });
  const nearCut = (sh) => {
    sh.uniforms.uNearCut = NEAR_CUT;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vNcW;')
      .replace('#include <project_vertex>', '#include <project_vertex>\n  vNcW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vNcW; uniform float uNearCut;')
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n  if (uNearCut > 0.0 && distance(vNcW, cameraPosition) < uNearCut) discard;');
  };
  M.withNearCut = (m) => { const prev = m.onBeforeCompile; m.onBeforeCompile = function (sh, r) { if (prev) prev.call(this, sh, r); nearCut(sh); }; return m; };
  // Tyre wear you can see: a fresh set has a slight sheen; as it wears the tread goes grey and
  // matt, grains into fine ridges across the tread, and picks up dark lumps of rubber. One
  // material per car, so each car shows its own tyres' wear (uWear, 0 new … 1 worn out).
  M.wearTyre = (m) => {
    const uWear = { value: 0 };
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uWear = uWear;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTyP; varying vec3 vTyN;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vTyP = position; vTyN = normal;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vTyP; varying vec3 vTyN; uniform float uWear;
float tyH(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
  float tread = 1.0 - smoothstep(0.35, 0.75, abs(vTyN.z));
  float ang = atan(vTyP.y, vTyP.x);
  // graining: short ridges across the tread, staggered row by row and of uneven strength
  float row = floor(vTyP.z * 55.0), ga = ang * 300.0 + tyH(vec2(row, 3.0)) * 17.0;
  float gh = tyH(vec2(floor(ga), row));
  float grain = smoothstep(0.62, 0.95, gh) * (0.4 + 0.6 * tyH(vec2(row, floor(ga * 0.25)))) * smoothstep(0.15, 0.6, uWear);
  // pick-up: irregular lumps of rubber, two sizes blended so they don't sit on a grid
  float l1 = tyH(floor(vec2(ang * 34.0 + 0.5 * sin(vTyP.z * 40.0), vTyP.z * 15.0)) + 7.0);
  float l2 = tyH(floor(vec2(ang * 71.0, vTyP.z * 29.0 + 0.5 * sin(ang * 9.0))) + 3.0);
  float lump = max(step(0.9, l1), step(0.94, l2) * 0.8) * smoothstep(0.35, 0.9, uWear);
  vec3 tc = diffuseColor.rgb + vec3(0.022) * uWear + vec3(0.02) * grain;
  diffuseColor.rgb = mix(diffuseColor.rgb, mix(tc, vec3(0.01), lump * 0.9), tread);
  roughnessFactor = mix(roughnessFactor - 0.22 * (1.0 - smoothstep(0.0, 0.12, uWear)), 1.0, tread * min(1.0, uWear * 1.3));`);
    };
    m.customProgramCacheKey = () => 'pw-tyre-wear';
    m.userData.uWear = uWear;
    return m;
  };
  const weave = (m) => {
    M.withNearCut(m);
    const cutOnly = m.onBeforeCompile;
    m.onBeforeCompile = (sh, r) => {
      cutOnly(sh, r);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCfPos; varying vec3 vCfNrm;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vCfPos = position; vCfNrm = normal;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vCfPos; varying vec3 vCfNrm;
float cfTwill(vec2 p) { vec2 c = floor(p), f = fract(p); bool warp = mod(c.x + c.y, 4.0) < 2.0; float t = warp ? f.y : f.x; return 0.3 + 0.7 * sin(3.14159 * t); }
float cfWeave() { vec3 n = abs(normalize(vCfNrm)); n /= (n.x + n.y + n.z); vec3 p = vCfPos * 110.0; return cfTwill(p.yz) * n.x + cfTwill(p.xz) * n.y + cfTwill(p.xy) * n.z; }`)
        .replace('#include <map_fragment>', '#include <map_fragment>\n  float cfW = cfWeave(), cfA = clamp(1.0 - length(vViewPosition) / 10.0, 0.0, 1.0);\n  diffuseColor.rgb *= mix(1.0, 0.8 + 0.4 * cfW, cfA);')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor *= mix(1.0, 0.85 + 0.3 * (1.0 - cfW), cfA);');
    };
    return m;
  };

  // richer paint: the livery colours were coming out pale and chalky under the sun, so push
  // their saturation up a little before lighting (whites and blacks are left alone)
  const vivid = (m, k = 1.28) => {
    const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey ? m.customProgramCacheKey.bind(m) : () => '';
    m.onBeforeCompile = function (sh, r) {
      if (prev) prev.call(this, sh, r);
      sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n  { float pwL = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722)); diffuseColor.rgb = max(mix(vec3(pwL), diffuseColor.rgb, ' + k.toFixed(2) + '), 0.0); }');
    };
    m.customProgramCacheKey = () => prevKey() + '|pw-vivid' + k;
    return m;
  };
  // per-role materials (paint comes from the livery painter)
  let MAT = null;
  const mats = () => MAT || (MAT = {
    // lacquered carbon fibre. The colour is given in sRGB and converted: as a raw linear value the
    // near-black came out mid-grey, so the halo, floor and bargeboards looked like pale plastic
    carbon: weave(new T.MeshPhysicalMaterial({ color: new T.Color(0x16181c).convertSRGBToLinear(), metalness: 0, roughness: 0.42, clearcoat: 0.55, clearcoatRoughness: 0.09, envMapIntensity: 0.4 })),
    metal: new T.MeshStandardMaterial({ color: 0x9aa0a8, metalness: 0.85, roughness: 0.25 }),
    glass: new T.MeshPhysicalMaterial({ color: 0x2a4f66, metalness: 0.1, roughness: 0.05, clearcoat: 1, transparent: true, opacity: 0.7 }),
    lamp: new T.MeshBasicMaterial({ color: 0xffffff }),
    tyre: new T.MeshStandardMaterial({ color: new T.Color(0x2a2a2d).convertSRGBToLinear(), map: tyreTex(), roughness: 0.8, envMapIntensity: 0.3 }), // black rubber hardly reflects the sky (sRGB colour, converted like the carbon)
    rim: new T.MeshStandardMaterial({ color: 0x0a0b0e, metalness: 0.2, roughness: 0.32, envMapIntensity: 0.6 }), // carbon wheel covers
    side: Object.fromEntries(Object.entries(PW.COMPOUNDS).map(([k, c]) => [k, new T.MeshStandardMaterial({ color: c.color, roughness: 0.6 })])),
  });

  // a LOD object for one group, every primitive given its game material
  const lodOf = (name, matFor, shadow) => {
    const src = M.groups[name]; if (!src) return null;
    const lod = new T.LOD();
    src.forEach((node, level) => {
      if (!node) return;
      const copy = node.clone(true);
      copy.position.set(0, 0, 0); // the group's origin is placed by the caller
      copy.traverse((o) => { if (o.isMesh) { o.material = matFor(o.material.name) || o.material; o.castShadow = !!shadow && level === 0; o.receiveShadow = false; } });
      lod.addLevel(copy, lodDist()[level]);
    });
    lod.userData.base = lod.levels.map((l) => l.distance); LODS.add(lod);
    return lod;
  };

  // origin of a wing group, so damage rotates it about its own mounting point
  const FW_AT = new T.Vector3(3.0, 0.12, 0), RW_AT = new T.Vector3(-2.35, 0.82, 0);

  // ---------- extra detail on top of the scanned model ----------
  // merge simple geometries (each already placed) into one, so a part costs a single draw call
  const merge = (list) => {
    const parts = list.map(([g, mtx]) => { const n = g.index ? g.toNonIndexed() : g.clone(); if (mtx) n.applyMatrix4(mtx); return n; });
    const count = parts.reduce((s, g) => s + g.attributes.position.count, 0), pos = new Float32Array(count * 3), nor = new Float32Array(count * 3);
    let o = 0; for (const g of parts) { pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); o += g.attributes.position.count; g.dispose(); }
    const out = new T.BufferGeometry(); out.setAttribute('position', new T.BufferAttribute(pos, 3)); out.setAttribute('normal', new T.BufferAttribute(nor, 3)); return out;
  };
  const at = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), new T.Vector3(sx, sy, sz));
  const limb = (a, b, r) => { // a cylinder from point a to point b
    const A = new T.Vector3(...a), B = new T.Vector3(...b), d = B.clone().sub(A), len = d.length();
    const m = new T.Matrix4().compose(A.clone().add(B).multiplyScalar(0.5), new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()), new T.Vector3(1, 1, 1));
    return [new T.CylinderGeometry(r, r * 0.92, len, 10), m];
  };

  // the driver in the cockpit (body coordinates): shoulders and arms in the team's race suit,
  // HANS collar, gloves, and a steering wheel with a lit display that turns with the steering
  let DRV = null;
  const driverGeo = () => DRV || (DRV = {
    suit: merge([
      [new T.SphereGeometry(1, 16, 10), at(0.16, 0.6, 0, 0, 0, 0, 0.13, 0.085, 0.215)], // shoulders
      [new T.CylinderGeometry(0.15, 0.16, 0.42, 14), at(0.34, 0.44, 0, 0, 0, Math.PI / 2 - 0.6)], // torso, lying back
      ...[1, -1].flatMap((s) => [limb([0.17, 0.6, s * 0.19], [0.38, 0.58, s * 0.22], 0.042), limb([0.38, 0.58, s * 0.22], [0.53, 0.66, s * 0.135], 0.036)]),
    ]),
    black: merge([
      [new T.TorusGeometry(0.12, 0.028, 6, 18, Math.PI * 1.25), at(0.08, 0.66, 0, Math.PI / 2, 0, Math.PI * 0.375)], // HANS collar
      [new T.BoxGeometry(0.1, 0.05, 0.2), at(0.06, 0.645, 0)],
      ...[1, -1].map((s) => [new T.SphereGeometry(0.04, 10, 8), at(0.55, 0.665, s * 0.13, 0, 0, 0, 1.1, 1, 0.9)]), // gloves
    ]),
    wheel: merge([ // steering wheel around its own centre (the column runs along x)
      [new T.BoxGeometry(0.03, 0.1, 0.2), null],
      ...[1, -1].map((s) => [new T.CylinderGeometry(0.022, 0.024, 0.12, 8), at(0, -0.005, s * 0.125)]),
    ]),
    screen: new T.PlaneGeometry(0.075, 0.042).rotateY(-Math.PI / 2),
    nut: merge([[new T.CylinderGeometry(0.045, 0.05, 0.05, 6).rotateX(Math.PI / 2), null], [new T.CylinderGeometry(0.018, 0.018, 0.08, 8).rotateX(Math.PI / 2), null]]),
  });
  const suitMats = new Map();
  const suitMat = (team) => { const k = team.id === 'liv' ? null : team.id; if (k && suitMats.has(k)) return suitMats.get(k); const m = new T.MeshStandardMaterial({ color: new T.Color(team.color).convertSRGBToLinear(), roughness: 0.85, envMapIntensity: 0.3 }); if (k) suitMats.set(k, m); return m; };
  let XM = null;
  const xmats = () => XM || (XM = {
    black: new T.MeshStandardMaterial({ color: 0x0a0a0b, roughness: 0.7, envMapIntensity: 0.2 }),
    screen: new T.MeshBasicMaterial({ map: Gx.tex(128, 64, (g, w, h) => { g.fillStyle = '#05070a'; g.fillRect(0, 0, w, h); g.fillStyle = '#2fd161'; g.fillRect(6, 6, w * 0.35, 8); g.fillStyle = '#ff3b3b'; g.fillRect(w * 0.6, 6, w * 0.34, 8); g.fillStyle = '#ffd23f'; g.font = '700 36px monospace'; g.textAlign = 'center'; g.fillText('7', w / 2, 52); }, { repeat: false }) }),
    nut: new T.MeshStandardMaterial({ color: 0xb8bcc4, metalness: 0.9, roughness: 0.3 }),
  });
  const Gx = PW.Gfx;

  // Decals: copy the model's own triangles inside a box and give them projected UVs, so a
  // sponsor or number sits exactly on the curved wing surface. The texture has a transparent
  // border and clamps, so triangles that poke past the box show nothing.
  const decalCache = {};
  const decalGeo = (key, group, sel, uvOf) => {
    if (decalCache[key]) return decalCache[key];
    const pos = [], uv = [], nor = [], a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), n = new T.Vector3(), e1 = new T.Vector3(), e2 = new T.Vector3();
    M.groups[group][0].updateMatrixWorld(true);
    M.groups[group][0].traverse((o) => {
      if (!o.isMesh || (o.material.name !== 'carbon' && o.material.name !== 'metal')) return;
      const P = o.geometry.attributes.position, I = o.geometry.index, cnt = I ? I.count : P.count;
      for (let t = 0; t < cnt; t += 3) {
        const ia = I ? I.getX(t) : t, ib = I ? I.getX(t + 1) : t + 1, ic = I ? I.getX(t + 2) : t + 2;
        a.fromBufferAttribute(P, ia).applyMatrix4(o.matrixWorld); b.fromBufferAttribute(P, ib).applyMatrix4(o.matrixWorld); c.fromBufferAttribute(P, ic).applyMatrix4(o.matrixWorld);
        n.crossVectors(e1.subVectors(b, a), e2.subVectors(c, a)).normalize();
        const cx = (a.x + b.x + c.x) / 3, cy = (a.y + b.y + c.y) / 3, cz = (a.z + b.z + c.z) / 3;
        if (!sel(cx, cy, cz, n)) continue;
        for (const v of [a, b, c]) { pos.push(v.x, v.y, v.z); nor.push(n.x, n.y, n.z); uv.push(...uvOf(v)); }
      }
    });
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    return (decalCache[key] = g);
  };
  const lerp01 = (v, lo, hi) => (v - lo) / (hi - lo);
  const DECALS = {
    // rear wing, top surface, read from behind: team name across the span
    rwTop: () => decalGeo('rwTop', 'rwing', (x, y, z, n) => n.y > 0.35 && x > -2.4 && x < -1.95 && y > 0.82 && Math.abs(z) < 0.47, (v) => [lerp01(v.z, -0.46, 0.46), lerp01(v.x, -2.38, -1.98)]),
    // rear wing endplates, outer faces: the car number (each side reads front-to-back correctly)
    epR: () => decalGeo('epR', 'rwing', (x, y, z, n) => n.z > 0.6 && z > 0.5 && x > -2.42 && x < -1.86 && y > 0.5 && y < 1.02, (v) => [lerp01(v.x, -2.42, -1.86), lerp01(v.y, 0.5, 1.02)]),
    epL: () => decalGeo('epL', 'rwing', (x, y, z, n) => n.z < -0.6 && z < -0.5 && x > -2.42 && x < -1.86 && y > 0.5 && y < 1.02, (v) => [lerp01(v.x, -1.86, -2.42), lerp01(v.y, 0.5, 1.02)]),
    // front wing, top of the main plane, read from behind: sponsor on each side
    fwTop: () => decalGeo('fwTop', 'fwing', (x, y, z, n) => n.y > 0.45 && x > 2.5 && x < 2.98 && y < 0.24 && Math.abs(z) > 0.3 && Math.abs(z) < 0.88, (v) => { const s = Math.sign(v.z) || 1; return [lerp01(s * v.z, 0.32, 0.86) * 0.5 + (s > 0 ? 0.5 : 0), lerp01(v.x, 2.52, 2.96)]; }),
  };
  // the three rear-wing decals in one geometry, uvs moved into their atlas regions: one draw call
  DECALS.rear = () => decalCache.rear || (decalCache.rear = (() => {
    const parts = [[DECALS.rwTop(), (u, v) => [u, 0.75 + v * 0.25]], [DECALS.epR(), (u, v) => [u * 0.5, v * 0.5]], [DECALS.epL(), (u, v) => [u * 0.5, v * 0.5]]];
    const pos = [], nor = [], uv = [];
    for (const [g, f] of parts) { pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); const a = g.attributes.uv.array; for (let k = 0; k < a.length; k += 2) uv.push(...f(a[k], a[k + 1])); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); return g;
  })());
  const decalTex = (w, h, draw) => { const t = Gx.tex(w, h, (g) => { g.clearRect(0, 0, w, h); draw(g); }, { repeat: false }); t.wrapS = t.wrapT = T.ClampToEdgeWrapping; t.anisotropy = 4; return t; };
  const decalMat = (map) => new T.MeshStandardMaterial({ map, transparent: true, depthWrite: false, roughness: 0.4, envMapIntensity: 0.4, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  const word = (g, str, x, y, size, fill, maxW, stretch = 1) => {
    g.save(); g.translate(x, y); g.font = `900 italic ${size}px Titillium Web, Arial Black, Arial`; g.textAlign = 'center'; g.textBaseline = 'middle';
    const w = g.measureText(str).width, s = Math.min(1, maxW / w); g.scale(s * stretch, 1); g.fillStyle = fill; g.fillText(str, 0, 0); g.restore();
  };
  const teamDecals = new Map();
  const wingDecals = (team, num) => {
    const key = team.id === 'liv' ? null : team.id + '/' + num;
    if (key && teamDecals.has(key)) return teamDecals.get(key);
    const col = team.color, sponsor = team.livery ? team.livery.name : team.name.split(' ')[0].toUpperCase();
    const light = (c) => { const k = new T.Color(c); return k.r * 0.3 + k.g * 0.59 + k.b * 0.11 > 0.55; };
    const txt = light(col) ? '#0b0d12' : '#ffffff';
    const out = {
      // one atlas for the whole rear wing: team name across the top (canvas top quarter), endplate number bottom-left
      rear: decalMat(decalTex(512, 512, (g) => {
        g.fillStyle = col; g.fillRect(14, 30, 484, 68); word(g, team.name.toUpperCase(), 256, 64, 54, txt, 440);
        g.translate(0, 256); g.fillStyle = col; g.fillRect(34, 120, 188, 100); word(g, String(num), 128, 170, 96, txt, 170); word(g, sponsor, 128, 70, 40, '#ffffff', 190, 0.8);
      })),
      fwTop: decalMat(decalTex(512, 128, (g) => { for (const cx of [128, 384]) { g.fillStyle = col; g.fillRect(cx - 104, 40, 208, 50); word(g, sponsor, cx, 65, 40, txt, 190, 0.85); } })),
    };
    if (key) teamDecals.set(key, out);
    return out;
  };

  // tyre surface: graining streaks and rubber pick-up round the tread, a darker shoulder
  let TYRE_TEX = null;
  const tyreTex = () => TYRE_TEX || (TYRE_TEX = (() => {
    const t = Gx.tex(1024, 64, (g, w, h) => {
      g.fillStyle = '#d8d8d8'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 2600; i++) { const y = h * (0.3 + Math.random() * 0.4), l = 4 + Math.random() * 40, v = 150 + Math.random() * 105 | 0; g.fillStyle = `rgba(${v},${v},${v},0.5)`; g.fillRect(Math.random() * w, y, l, 1); }
      for (let i = 0; i < 160; i++) { g.fillStyle = 'rgba(40,40,40,0.55)'; g.beginPath(); g.arc(Math.random() * w, h * (0.32 + Math.random() * 0.36), 1 + Math.random() * 2.5, 0, 7); g.fill(); }
      const sh = g.createLinearGradient(0, 0, 0, h); sh.addColorStop(0, 'rgba(0,0,0,0.35)'); sh.addColorStop(0.28, 'rgba(0,0,0,0)'); sh.addColorStop(0.72, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,0.35)');
      g.fillStyle = sh; g.fillRect(0, 0, w, h);
    });
    t.wrapS = T.RepeatWrapping; t.wrapT = T.ClampToEdgeWrapping; t.anisotropy = 4; return t;
  })());

  let HALO_G = null;
  const haloGeo = () => HALO_G || (HALO_G = (() => {
    const V3 = (x, y, z) => new T.Vector3(x, y, z);
    const hoop = new T.TubeGeometry(new T.CatmullRomCurve3([
      V3(-0.16, 0.87, 0.3), V3(-0.02, 0.98, 0.33), V3(0.2, 1.03, 0.31), V3(0.42, 1.05, 0.2), V3(0.55, 1.055, 0),
      V3(0.42, 1.05, -0.2), V3(0.2, 1.03, -0.31), V3(-0.02, 0.98, -0.33), V3(-0.16, 0.87, -0.3)]), 64, 0.03, 10);
    const pillar = new T.TubeGeometry(new T.CatmullRomCurve3([V3(0.53, 1.055, 0), V3(0.66, 1.0, 0), V3(0.76, 0.92, 0), V3(0.8, 0.86, 0)]), 16, 0.028, 8);
    const g = new T.BufferGeometry(), parts = [hoop, pillar];
    const pos = [], nrm = [], idx = []; let off = 0;
    for (const q of parts) { const qi = q.index.array; pos.push(...q.attributes.position.array); nrm.push(...q.attributes.normal.array); for (let i = 0; i < qi.length; i++) idx.push(qi[i] + off); off += q.attributes.position.count; }
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nrm, 3)); g.setIndex(idx);
    g.computeVertexNormals(); g.userData.shared = true;
    return g;
  })());

  const baseMake = C3.make;
  C3.make = function (car, idx) {
    const era = car.era || (PW.Era ? PW.Era.get() : '2026');
    if (!M.ready || !M.wanted() || era === '2024') return baseMake(car, idx);
    const P = C3.parts, S = P.shared(), X = mats();
    const team = car.livery ? P.customTeam(car.team, car.livery) : car.team;
    const num = car.num != null ? car.num : PW.NUMBERS[idx % PW.NUMBERS.length];
    const paint = M.withNearCut(PW.Gfx.grime(P.liveryMat(team, num).clone())); // clone() drops the shader patch, so add it again
    // real paint: a deep, glossy clear coat that mirrors the sky; whites kept below blow-out
    // clean look: bolder, purer colours and whites that stay white rather than glaring
    const clean = !PW.Settings || PW.Settings.get('cleanLook') !== false;
    paint.color.setScalar(clean ? 0.78 : 0.84); vivid(paint, clean ? 1.42 : 1.28); paint.clearcoatRoughness = 0.03; paint.envMapIntensity = paint.clearcoat > 0 ? (clean ? 0.55 : 0.85) : 0.35; if (paint.clearcoat > 0) paint.clearcoat = 1;
    const lightM = new T.MeshBasicMaterial({ color: 0x220000 });
    const role = (r) => (r === 'paint' ? paint : r === 'light' ? lightM : r === 'metal' ? X.carbon : X[r] || X.carbon); // suspension arms are carbon too, not polished steel
    const wingRole = (r) => (r === 'metal' ? X.carbon : role(r)); // the wing elements are bare carbon, not steel

    const root = new T.Group(), body = new T.Group(), detail = new T.Group();
    root.add(body); body.add(detail);
    body.add(lodOf('body', role, true));
    // wings in their own groups, pivoting about where they mount
    const fw = new T.Group(); fw.position.copy(FW_AT); body.add(fw);
    const fwl = lodOf('fwing', wingRole, true); fwl.position.copy(FW_AT).negate(); fw.add(fwl);
    const rw = new T.Group(); rw.position.copy(RW_AT); body.add(rw);
    const rwl = lodOf('rwing', wingRole, true); rwl.position.copy(RW_AT).negate(); rw.add(rwl);
    const flap = new T.Group(); rw.add(flap); // the model's flap is part of the wing: kept for the aero/DRS animation hooks
    // driver's helmet in the cockpit
    const helm = new T.Mesh(P.geoms('2026').helmet, P.helmetMat(team, car.id % 2 === 0)); helm.position.set(0.12, 0.8, 0); helm.rotation.y = Math.PI; helm.castShadow = true; body.add(helm);
    // the halo: this model has none over the driver's head, so a carbon hoop and centre pillar are added,
    // sized so the hoop clears the helmet and the mounts land on the cockpit sides behind the driver
    const halo = new T.Mesh(haloGeo(), X.carbon); halo.castShadow = true; body.add(halo);
    const visor = new T.Mesh(P.geoms('2026').visor, S.visor); visor.position.copy(helm.position); detail.add(visor);
    // the driver's body and steering wheel ride on the helmet, so they hide with it in the onboard view
    const D = driverGeo(), XX = xmats(), drv = new T.Group(); drv.rotation.y = Math.PI; drv.position.set(0.12, -0.8, 0); helm.add(drv);
    drv.add(new T.Mesh(D.suit, suitMat(team)), new T.Mesh(D.black, XX.black));
    const tilt = new T.Group(); tilt.position.set(0.575, 0.675, 0); tilt.rotation.z = 0.3; drv.add(tilt); const sw = new T.Group(); tilt.add(sw);
    const scr = new T.Mesh(D.screen, XX.screen); scr.position.set(-0.017, 0.012, 0); sw.add(new T.Mesh(D.wheel, XX.black), scr);
    // sponsor and number decals on the wings, moving with them when they're damaged
    const WD = wingDecals(team, num), deco = (lod, list) => { const l0 = lod && lod.levels[0] && lod.levels[0].object; if (l0) for (const [g, m] of list) { const d = new T.Mesh(g, m); d.renderOrder = 1; l0.add(d); } };
    deco(rwl, [[DECALS.rear(), WD.rear]]); deco(fwl, [[DECALS.fwTop(), WD.fwTop]]);

    // perfectly round procedural wheels at the model's hubs (the scanned tyres were faceted)
    const G = P.geoms('2024'), wheels = [], discs = [];
    const tyreM = M.wearTyre(X.tyre.clone()); // this car's own tyres, so they show its own wear
    for (const key of ['wheel_FL', 'wheel_FR', 'wheel_RL', 'wheel_RR']) {
      const h = M.hubs[key]; if (!h) continue;
      const rear = key[6] === 'R', z = h.z;
      const pivot = new T.Group(); pivot.position.set(h.x, h.y, z); root.add(pivot);
      const w = new T.Group(); pivot.add(w);
      const fine = new T.Group(); w.add(fine);
      const tyre = new T.Mesh(rear ? G.tyreR : G.tyreF, tyreM); tyre.castShadow = true; w.add(tyre);
      const hw = (rear ? 0.42 : 0.35) / 2 + 0.002, rings = [];
      [1, -1].forEach((sd) => { const rg = new T.Mesh(G.ring, S.tyre.M); rg.position.z = sd * hw; if (sd < 0) rg.rotation.y = Math.PI; fine.add(rg); rings.push(rg); });
      const rim = new T.Mesh(G.rim, X.rim); rim.scale.z = rear ? 1.3 : 1.1; fine.add(rim);
      const face = new T.Mesh(G.rimFace, S.rimFace); face.position.z = Math.sign(z) * (rear ? 0.19 : 0.16); if (z < 0) face.rotation.y = Math.PI; fine.add(face);
      const dm = new T.MeshStandardMaterial({ color: 0x2a2a2a, emissive: 0xff4a10, emissiveIntensity: 0, metalness: 0.7, roughness: 0.4 });
      const disc = new T.Mesh(G.disc, dm); disc.position.z = Math.sign(z) * (rear ? 0.12 : 0.1); if (z < 0) disc.rotation.y = Math.PI; fine.add(disc); discs.push(dm);
      const nut = new T.Mesh(D.nut, XX.nut); // centre-lock wheel nut
      nut.position.z = Math.sign(z) * (rear ? 0.205 : 0.175); fine.add(nut);
      wheels.push({ pivot, w, tyre, rings, fine, front: !rear });
    }
    return {
      root, body, detail, flap, fflap: null, era: '2026', fw, rw, aero: 0, wheels, discs, lightM, tyreKey: 'M', helm, visor, sw, drv, halo, real: true, tyreWear: tyreM.userData.uWear,
      setCompound(c) { if (this.tyreKey !== c && S.tyre[c]) { this.tyreKey = c; for (const wh of wheels) wh.rings.forEach((r) => (r.material = S.tyre[c])); } },
    };
  };

  // credit the model's author (CC BY 4.0) on the How to play panel
  const credit = () => {
    const panel = document.getElementById('howtoPanel'); if (!panel || panel.querySelector('.credit')) return;
    const p = document.createElement('p'); p.className = 'muted credit';
    p.innerHTML = 'Car model: <a href="https://sketchfab.com/3d-models/2027-formula-1-car-900b2d93db1b4fd7bfce436067e25287" target="_blank" rel="noopener">"2027 Formula 1 Car"</a> by <a href="https://sketchfab.com/abuhossain844" target="_blank" rel="noopener">Abu Saif</a>, licensed <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a> (rescaled, simplified and repainted for PITWALL). Key art made with Google Flow. Music, sound effects and the race engineer\'s voice made with ElevenLabs.';
    panel.querySelector('.mp-back').before(p);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', credit); else credit();

  // start loading straight away; rebuild the garage cars once it's in
  M.load();
  // Smooth: a far car's four tyres and halo as one still mesh (one draw command in place of five). They're
  // shared by every car: the hubs are the same on all of them, and spinning can't be seen at that distance
  let KIT = null;
  const kit = () => KIT || (KIT = (() => {
    const G = C3.parts.geoms('2024'), list = [];
    for (const key of ['wheel_FL', 'wheel_FR', 'wheel_RL', 'wheel_RR']) { const h = M.hubs[key]; if (h) list.push([key[6] === 'R' ? G.tyreR : G.tyreF, new T.Matrix4().makeTranslation(h.x, h.y, h.z)]); }
    list.push([haloGeo(), null]);
    return { geo: merge(list), mat: new T.MeshLambertMaterial({ color: new T.Color(0x1b1c1f).convertSRGBToLinear() }) };
  })());
  M.farKit = function (m, on) {
    if (!m || !m.real || !m.wheels) return;
    if (on && !m.kit) { const k = kit(); m.kit = new T.Mesh(k.geo, k.mat); m.kit.visible = false; m.root.add(m.kit); }
    if (m.kit) m.kit.visible = on;
    for (const wh of m.wheels) wh.w.visible = !on;
    if (m.halo) m.halo.visible = !on;
  };
  M.onReady = () => {
    const SR = PW.Showroom;
    if (SR && SR.built && SR.team) { const t = SR.team; SR.team = null; try { SR.setTeam(t); } catch (e) { console.error(e); } }
  };
})(window.PW);
