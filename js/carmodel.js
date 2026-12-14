// PITWALL — cars built from a real 3D model: "2027 Formula 1 Car" by Abu Saif
// (https://sketchfab.com/3d-models/2027-formula-1-car-900b2d93db1b4fd7bfce436067e25287),
// licensed CC-BY-4.0, rescaled and simplified for the game (see models/convert.mjs).
// The model is loaded once; every 2026-era car is then assembled from it with the
// team's livery painted on, four spinning/steering wheels, wings that damage can
// bend or break off, and two levels of detail. Until it loads (or if it can't), the
// game keeps using the built-in procedural cars.
(function (PW) {
  const T = window.THREE, C3 = PW.Car3D;
  const M = (PW.CarModel = { ready: false, failed: false, credit: '"2027 Formula 1 Car" by Abu Saif (Sketchfab), CC BY 4.0' });
  if (!T || !C3 || !C3.make) return;
  const LOD_FAR = 32; // metres: beyond this distant cars use the lighter model

  M.wanted = () => !PW.Settings || PW.Settings.get('carModel') !== 'simple';
  M.load = function () {
    if (M.loading || M.ready) return M.loading;
    if (!T.GLTFLoader) { M.failed = true; return Promise.resolve(false); }
    M.loading = new Promise((res) => {
      const done = (gltf) => {
        const g = (M.groups = {});
        for (const o of gltf.scene.children) { const m = (o.name || '').match(/^(.*)_lod([01])$/); if (m) (g[m[1]] = g[m[1]] || [])[+m[2]] = o; }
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
          try {
            const bin = atob(window.PW_CARMODEL_B64 || ''), buf = new Uint8Array(bin.length);
            for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
            window.PW_CARMODEL_B64 = null;
            new T.GLTFLoader().parse(buf.buffer, '', done, fail);
          } catch (e) { fail(); }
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
  const weave = (m) => {
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCfPos; varying vec3 vCfNrm;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vCfPos = position; vCfNrm = normal;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vCfPos; varying vec3 vCfNrm;
float cfTwill(vec2 p) { vec2 c = floor(p), f = fract(p); bool warp = mod(c.x + c.y, 4.0) < 2.0; float t = warp ? f.y : f.x; return 0.3 + 0.7 * sin(3.14159 * t); }
float cfWeave() { vec3 n = abs(normalize(vCfNrm)); n /= (n.x + n.y + n.z); vec3 p = vCfPos * 60.0; return cfTwill(p.yz) * n.x + cfTwill(p.xz) * n.y + cfTwill(p.xy) * n.z; }`)
        .replace('#include <map_fragment>', '#include <map_fragment>\n  float cfW = cfWeave(), cfA = clamp(1.0 - length(vViewPosition) / 16.0, 0.0, 1.0);\n  diffuseColor.rgb *= mix(1.0, 0.55 + 1.1 * cfW, cfA);')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  roughnessFactor *= mix(1.0, 0.7 + 0.6 * (1.0 - cfW), cfA);');
    };
    return m;
  };

  // per-role materials (paint comes from the livery painter)
  let MAT = null;
  const mats = () => MAT || (MAT = {
    carbon: weave(new T.MeshPhysicalMaterial({ color: 0x0c0d10, metalness: 0, roughness: 0.55, clearcoat: 0.3, clearcoatRoughness: 0.12, envMapIntensity: 0.22 })), // lacquered carbon fibre
    metal: new T.MeshStandardMaterial({ color: 0x9aa0a8, metalness: 0.85, roughness: 0.25 }),
    glass: new T.MeshPhysicalMaterial({ color: 0x2a4f66, metalness: 0.1, roughness: 0.05, clearcoat: 1, transparent: true, opacity: 0.7 }),
    lamp: new T.MeshBasicMaterial({ color: 0xffffff }),
    tyre: new T.MeshStandardMaterial({ color: 0x0b0b0c, roughness: 0.93, envMapIntensity: 0.15 }), // black rubber hardly reflects the sky
    rim: new T.MeshStandardMaterial({ color: 0x08090b, metalness: 0.1, roughness: 0.55, envMapIntensity: 0.2 }), // carbon wheel covers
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
      lod.addLevel(copy, level ? LOD_FAR : 0);
    });
    return lod;
  };

  // origin of a wing group, so damage rotates it about its own mounting point
  const FW_AT = new T.Vector3(3.0, 0.12, 0), RW_AT = new T.Vector3(-2.35, 0.82, 0);

  const baseMake = C3.make;
  C3.make = function (car, idx) {
    const era = car.era || (PW.Era ? PW.Era.get() : '2026');
    if (!M.ready || !M.wanted() || era === '2024') return baseMake(car, idx);
    const P = C3.parts, S = P.shared(), X = mats();
    const team = car.livery ? P.customTeam(car.team, car.livery) : car.team;
    const num = car.num != null ? car.num : PW.NUMBERS[idx % PW.NUMBERS.length];
    const paint = P.liveryMat(team, num).clone();
    // real paint: a deep, glossy clear coat that mirrors the sky; whites kept below blow-out
    paint.color.setScalar(0.72); paint.clearcoatRoughness = 0.035; paint.envMapIntensity = paint.clearcoat > 0 ? 0.85 : 0.35; if (paint.clearcoat > 0) paint.clearcoat = 1;
    const lightM = new T.MeshBasicMaterial({ color: 0x220000 });
    const role = (r) => (r === 'paint' ? paint : r === 'light' ? lightM : X[r] || X.carbon);

    const root = new T.Group(), body = new T.Group(), detail = new T.Group();
    root.add(body); body.add(detail);
    body.add(lodOf('body', role, true));
    // wings in their own groups, pivoting about where they mount
    const fw = new T.Group(); fw.position.copy(FW_AT); body.add(fw);
    const fwl = lodOf('fwing', role, true); fwl.position.copy(FW_AT).negate(); fw.add(fwl);
    const rw = new T.Group(); rw.position.copy(RW_AT); body.add(rw);
    const rwl = lodOf('rwing', role, true); rwl.position.copy(RW_AT).negate(); rw.add(rwl);
    const flap = new T.Group(); rw.add(flap); // the model's flap is part of the wing: kept for the aero/DRS animation hooks
    // driver's helmet in the cockpit
    const helm = new T.Mesh(P.geoms('2026').helmet, P.helmetMat(team, car.id % 2 === 0)); helm.position.set(0.12, 0.8, 0); helm.rotation.y = Math.PI; helm.castShadow = true; body.add(helm);
    const visor = new T.Mesh(P.geoms('2026').visor, S.visor); visor.position.copy(helm.position); detail.add(visor);

    // perfectly round procedural wheels at the model's hubs (the scanned tyres were faceted)
    const G = P.geoms('2024'), wheels = [], discs = [];
    for (const key of ['wheel_FL', 'wheel_FR', 'wheel_RL', 'wheel_RR']) {
      const h = M.hubs[key]; if (!h) continue;
      const rear = key[6] === 'R', z = h.z;
      const pivot = new T.Group(); pivot.position.set(h.x, h.y, z); root.add(pivot);
      const w = new T.Group(); pivot.add(w);
      const fine = new T.Group(); w.add(fine);
      const tyre = new T.Mesh(rear ? G.tyreR : G.tyreF, X.tyre); tyre.castShadow = true; w.add(tyre);
      const hw = (rear ? 0.42 : 0.35) / 2 + 0.002, rings = [];
      [1, -1].forEach((sd) => { const rg = new T.Mesh(G.ring, S.tyre.M); rg.position.z = sd * hw; if (sd < 0) rg.rotation.y = Math.PI; fine.add(rg); rings.push(rg); });
      const rim = new T.Mesh(G.rim, X.rim); rim.scale.z = rear ? 1.3 : 1.1; fine.add(rim);
      const face = new T.Mesh(G.rimFace, S.rimFace); face.position.z = Math.sign(z) * (rear ? 0.19 : 0.16); if (z < 0) face.rotation.y = Math.PI; fine.add(face);
      const dm = new T.MeshStandardMaterial({ color: 0x2a2a2a, emissive: 0xff4a10, emissiveIntensity: 0, metalness: 0.7, roughness: 0.4 });
      const disc = new T.Mesh(G.disc, dm); disc.position.z = Math.sign(z) * (rear ? 0.12 : 0.1); if (z < 0) disc.rotation.y = Math.PI; fine.add(disc); discs.push(dm);
      wheels.push({ pivot, w, tyre, rings, fine, front: !rear });
    }
    return {
      root, body, detail, flap, fflap: null, era: '2026', fw, rw, aero: 0, wheels, discs, lightM, tyreKey: 'M', helm, visor, real: true,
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
  M.onReady = () => {
    const SR = PW.Showroom;
    if (SR && SR.built && SR.team) { const t = SR.team; SR.team = null; try { SR.setTeam(t); } catch (e) { console.error(e); } }
  };
})(window.PW);
