// PITWALL — street circuits that feel like a city.
//  * Towers by the track: on street circuits a row of glass towers stands just beyond the
//    grandstands and catch fences, close enough to fill the view from the cockpit. Their
//    facades are drawn in the shader in real metres (3.2 m bays, 3.8 m floors), so every
//    tower has believable windows at any size. At dusk and at night a share of the windows
//    is lit (whole office floors, scattered flats), lobbies glow, and the tallest towers
//    wear a light band on the crown.
//  * Street lights: tall lamp posts line both sides of the track every 36 m, each with an
//    arm reaching over the barrier and a lamp that glows at night.
(function (PW) {
  const V = PW.View3D, T = window.THREE;
  if (!T || !V) return;
  const SC = (PW.StreetCity = { towers: 0, lamps: 0 });
  const STREET = { singapore: 1, monaco: 1, jeddah: 1, baku: 1, vegas: 1, miami: 1, porto: 1, madring: 1 };
  SC.isStreet = (def) => !!(def && (STREET[def.id] || /street/i.test(def.place || '')));

  const m4 = new T.Matrix4(), qn = new T.Quaternion(), v3 = new T.Vector3(), s3 = new T.Vector3(), up = new T.Vector3(0, 1, 0);
  const yawQ = (h) => qn.setFromAxisAngle(up, -h);

  // facade shader: windows in metres, lit at night
  const towerShader = (uLit) => (sh) => {
    sh.uniforms.uLit = uLit;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTl; varying vec3 vTn; varying vec3 vTs; varying float vSeed;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
#ifdef USE_INSTANCING
  vTs = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
  vSeed = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233))) * 43758.5453);
#else
  vTs = vec3(1.0); vSeed = 0.5;
#endif
  vTl = transformed * vTs; vTn = normal;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vTl; varying vec3 vTn; varying vec3 vTs; varying float vSeed; uniform float uLit;
float scH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }`)
      .replace('#include <map_fragment>', `float roof = step(0.5, abs(vTn.y));
  float fu = abs(vTn.x) > 0.5 ? vTl.z : vTl.x;
  float fv = vTl.y + vTs.y * 0.5;              // metres above the ground
  vec2 cel = vec2(fu / 3.2, fv / 3.8), wid = floor(cel), wf = fract(cel);
  float win = step(0.06, wf.x) * step(wf.x, 0.94) * step(0.14, wf.y) * step(wf.y, 0.92);
  float style = floor(vSeed * 3.0);            // 0 blue glass, 1 silver glass, 2 dark glass
  vec3 glassC = style < 0.5 ? vec3(0.16, 0.27, 0.4) : style < 1.5 ? vec3(0.42, 0.47, 0.52) : vec3(0.1, 0.12, 0.15);
  vec3 bandC = vec3(0.55, 0.57, 0.6);
  vec3 dayC = mix(bandC, glassC * (0.85 + 0.3 * scH(wid + vSeed)), win);
  diffuseColor.rgb *= mix(mix(dayC, glassC * 0.9 + bandC * 0.1, smoothstep(140.0, 420.0, length(vViewPosition))), vec3(0.2, 0.21, 0.23), roof);
  // night: whole office floors on or off, plus scattered windows
  float floorOn = step(0.58, scH(vec2(wid.y, vSeed * 91.0)));
  float one = scH(wid * 1.37 + vSeed * 17.0);
  float on = win * (1.0 - roof) * max(floorOn * step(0.12, one), step(0.86, one));
  vec3 lc = style < 0.5 ? vec3(0.5, 0.72, 1.0) : style < 1.5 ? vec3(0.85, 0.92, 1.0) : vec3(1.0, 0.82, 0.58);
  // far away the window grid would shimmer: blend towards its average glow
  float far = smoothstep(140.0, 420.0, length(vViewPosition));
  vec3 nightE = lc * mix(on * (0.55 + 0.45 * scH(wid + 3.1)), 0.3 * (1.0 - roof), far);
  nightE += vec3(1.0, 0.86, 0.62) * 1.2 * step(fv, 4.6) * step(0.5, fv) * (1.0 - roof);                    // lobby
  nightE += vec3(0.5, 0.85, 1.0) * 2.2 * step(vTs.y - 2.2, fv) * step(fv, vTs.y - 0.6) * step(90.0, vTs.y) * (1.0 - roof); // crown band`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = nightE * uLit;');
  };

  SC.build = function (scene, race) {
    SC.towers = 0; SC.lamps = 0;
    if (!SC.isStreet(race.def)) return;
    const tr = race.track, L = tr.L, ps = tr.pitSide, pIn = tr.pitIn, pLen = tr.pitLen, P = V.P, E = V.E;
    const lit = V.todName === 'night' || V.todName === 'dusk', cheap = V.Q && V.Q.cheap;
    let seed = 7 + race.def.id.length * 131; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const inPit = (s, side) => side === ps && PW.mod(s - (pIn - 90), L) < pLen + 180;

    // where the track runs: 6 m samples hashed into 20 m cells, for distance queries
    const grid = new Map(), C = 20;
    for (let s = 0; s < L; s += 6) { const q = P(s, 0), k = Math.floor(q.x / C) + ',' + Math.floor(q.z / C); let a = grid.get(k); if (!a) grid.set(k, (a = [])); a.push(q.x, q.z); }
    const nearTrack = (x, z, r) => { // true when any part of the circuit is within r metres
      const gx = Math.floor(x / C), gz = Math.floor(z / C), n = Math.ceil(r / C), r2 = r * r;
      for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) {
        const p = grid.get((gx + a) + ',' + (gz + b)); if (!p) continue;
        for (let i = 0; i < p.length; i += 2) { const dx = p[i] - x, dz = p[i + 1] - z; if (dx * dx + dz * dz < r2) return true; }
      }
      return false;
    };
    const stands = (V.standList || []).map((st) => { const g = st.gi.parent; return { x: g.position.x, z: g.position.z, r: st.len / 2 + 14 }; });

    // ---- towers ----
    const uLit = { value: lit ? (V.todName === 'night' ? 1.0 : 0.6) : 0 };
    const mat = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.22, metalness: 0.5, envMapIntensity: 0.75, emissive: 0xffffff });
    mat.onBeforeCompile = towerShader(uLit);
    mat.customProgramCacheKey = () => 'pw-street-tower';
    const MAX = cheap ? 70 : 150, towers = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), mat, MAX + 40);
    towers.count = 0; towers.frustumCulled = false; towers.castShadow = false; towers.receiveShadow = false;
    const placed = [], step = cheap ? 60 : 38;
    const put = (x, y, z, h, sx, sy, sz) => { m4.compose(v3.set(x, y, z), yawQ(h), s3.set(sx, sy, sz)); towers.setMatrixAt(towers.count++, m4); };
    for (let s = rnd() * step; s < L && placed.length < MAX; s += step * (0.7 + rnd() * 0.6)) {
      for (const side of [-1, 1]) {
        if (inPit(s, side) || placed.length >= MAX || rnd() < 0.18) continue;
        const w = 16 + rnd() * 22, d = 14 + rnd() * 16, lat = side * (50 + rnd() * 30 + d / 2);
        const q = P(s, lat), ca = Math.cos(q.h), sa = Math.sin(q.h);
        // footprint corners (box local x along the track, z across it), all 34 m clear of the circuit
        let ok = !nearTrack(q.x, q.z, 34 + d / 2);
        for (const [lx, lz] of [[-w / 2, -d / 2], [w / 2, -d / 2], [-w / 2, d / 2], [w / 2, d / 2]]) {
          if (!ok) break; const x = q.x + lx * ca - lz * sa, z = q.z + lx * sa + lz * ca; ok = !nearTrack(x, z, 34);
        }
        const rr = Math.hypot(w, d) / 2;
        if (ok) ok = !stands.some((st) => Math.hypot(st.x - q.x, st.z - q.z) < st.r + rr);
        if (ok) ok = !placed.some((p) => Math.hypot(p.x - q.x, p.z - q.z) < (p.r + rr) * 0.9);
        if (!ok) continue;
        const tall = rnd(), hgt = 38 + Math.pow(tall, 1.5) * 150;
        put(q.x, hgt / 2, q.z, q.h, w, hgt, d);
        if (hgt > 80 && rnd() < 0.55) { const h2 = 10 + rnd() * 22; put(q.x, hgt + h2 / 2, q.z, q.h, w * 0.68, h2, d * 0.68); } // setback crown
        placed.push({ x: q.x, z: q.z, r: rr });
      }
    }
    towers.instanceMatrix.needsUpdate = true; scene.add(towers); SC.towers = placed.length; SC.towerMesh = towers;

    // ---- street lights ----
    const LS = 36, n = Math.floor(L / LS) * 2;
    const steel = new T.MeshStandardMaterial({ color: 0x5c6168, roughness: 0.5, metalness: 0.7 });
    const poleI = new T.InstancedMesh(new T.CylinderGeometry(0.12, 0.2, 11, 6), steel, n);
    const armI = new T.InstancedMesh(new T.BoxGeometry(0.14, 0.14, 2.8), steel, n);
    const lampI = new T.InstancedMesh(new T.BoxGeometry(1.3, 0.22, 0.6), new T.MeshBasicMaterial({ color: lit ? new T.Color(7, 6.6, 5.6) : new T.Color(0x8a9098) }), n);
    let k = 0;
    for (let i = 0; i < L / LS; i++) for (const side of [-1, 1]) {
      const s = i * LS + (side > 0 ? LS / 2 : 0);
      if (s >= L || k >= n || inPit(s, side) || E(s) > 0.4) continue;
      const q = P(s, side * 18.9);
      if (nearTrack(P(s, side * 32).x, P(s, side * 32).z, 12)) continue; // another part of the circuit runs close behind
      const rq = yawQ(q.h).clone();
      m4.compose(v3.set(q.x, 5.5, q.z), rq, s3.set(1, 1, 1)); poleI.setMatrixAt(k, m4);
      const a = P(s, side * 17.6); m4.compose(v3.set(a.x, 10.95, a.z), rq, s3.set(1, 1, 1)); armI.setMatrixAt(k, m4);
      const l = P(s, side * 16.4); m4.compose(v3.set(l.x, 10.8, l.z), rq, s3.set(1, 1, 1)); lampI.setMatrixAt(k, m4);
      k++;
    }
    [poleI, armI, lampI].forEach((im) => { im.count = k; im.frustumCulled = false; im.instanceMatrix.needsUpdate = true; scene.add(im); });
    SC.lamps = k;
  };

  const baseBuild = V.build;
  V.build = function (race) {
    const out = baseBuild.apply(this, arguments);
    try { SC.build(V.scene, race); } catch (e) { SC.towers = 0; SC.lamps = 0; }
    return out;
  };
})(window.PW);
