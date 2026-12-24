// PITWALL — street circuits that feel like a city.
//  * Towers by the track: on street circuits a row of glass towers stands just beyond the
//    grandstands and catch fences, close enough to fill the view from the cockpit. Their
//    facades are drawn in the shader in real metres (3.2 m bays, 3.8 m floors), so every
//    tower has believable windows at any size. At dusk and at night a share of the windows
//    is lit (whole office floors, scattered flats), lobbies glow, and the tallest towers
//    wear a light band on the crown.
//  * Palms: on the tropical and desert street circuits, palms stand between the catch fence
//    and the grandstands, dark silhouettes against the lit towers at night.
//  * Street lights: tall lamp posts line both sides of the track every 36 m, each with an
//    arm reaching over the barrier and a lamp that glows at night.
//  * Night lighting: pools of light on the road under the street lamps, soft halos round the lamps and blinking red warning lights on the tallest towers.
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
#ifdef PW_CLEAN
  // clean look: bright painted walls (cream, sand, coral, mint, pale grey, white) with light sky-blue glass
  float hue = floor(vSeed * 6.0);
  vec3 bandC = hue < 0.5 ? vec3(0.9, 0.82, 0.66) : hue < 1.5 ? vec3(0.86, 0.62, 0.36) : hue < 2.5 ? vec3(0.88, 0.48, 0.38)
             : hue < 3.5 ? vec3(0.42, 0.74, 0.7) : hue < 4.5 ? vec3(0.72, 0.76, 0.82) : vec3(0.94, 0.93, 0.9);
  vec3 glassC = style < 0.5 ? vec3(0.2, 0.36, 0.55) : style < 1.5 ? vec3(0.3, 0.45, 0.6) : vec3(0.16, 0.28, 0.44);
  win *= step(0.2, wf.x) * step(wf.x, 0.8) + step(1.5, style); // punched windows on most, ribbon glazing on a few
  win = min(win, 1.0);
#else
  vec3 glassC = style < 0.5 ? vec3(0.16, 0.27, 0.4) : style < 1.5 ? vec3(0.42, 0.47, 0.52) : vec3(0.1, 0.12, 0.15);
  vec3 bandC = vec3(0.55, 0.57, 0.6);
#endif
  vec3 dayC = mix(bandC, glassC * (0.85 + 0.3 * scH(wid + vSeed)), win);
#ifdef PW_CLEAN
  diffuseColor.rgb *= mix(mix(dayC, mix(bandC, glassC, 0.35), smoothstep(140.0, 420.0, length(vViewPosition))), vec3(0.72, 0.73, 0.75), roof);
#else
  diffuseColor.rgb *= mix(mix(dayC, glassC * 0.9 + bandC * 0.1, smoothstep(140.0, 420.0, length(vViewPosition))), vec3(0.2, 0.21, 0.23), roof);
#endif
  // night: whole office floors on or off, plus scattered windows
  float floorOn = step(0.58, scH(vec2(wid.y, vSeed * 91.0)));
  float one = scH(wid * 1.37 + vSeed * 17.0);
  float on = win * (1.0 - roof) * max(floorOn * step(0.12, one), step(0.86, one));
  vec3 lc = style < 0.5 ? vec3(0.5, 0.72, 1.0) : style < 1.5 ? vec3(0.85, 0.92, 1.0) : vec3(1.0, 0.82, 0.58);
  // far away the window grid would shimmer: blend towards its average glow
  float far = smoothstep(140.0, 420.0, length(vViewPosition));
  vec3 nightE = lc * mix(on * (0.55 + 0.45 * scH(wid + 3.1)), (0.04 + 0.2 * floorOn) * (1.0 - roof), far);
  nightE += vec3(1.0, 0.86, 0.62) * 1.2 * step(fv, 4.6) * step(0.5, fv) * (1.0 - roof);                    // lobby
  nightE += vec3(0.5, 0.85, 1.0) * 2.2 * step(vTs.y - 2.2, fv) * step(fv, vTs.y - 0.6) * step(90.0, vTs.y) * (1.0 - roof); // crown band`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = nightE * uLit;');
  };

  // one palm: a gently curved ringed trunk and a crown of drooping fronds, vertex-coloured so a
  // whole row is a single instanced draw
  let palmGeo = null;
  const lin = (h) => new T.Color(h).convertSRGBToLinear();
  const makePalm = () => {
    const pos = [], colr = [], H = 9, bend = 0.018;
    const push = (x, y, z, c) => { pos.push(x, y, z); colr.push(c.r, c.g, c.b); };
    const bark = lin(0x7a6248), barkD = lin(0x51412f), seg = 7, rings = 9;
    const at = (y) => bend * y * y; // trunk centre leans along +x
    for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) {
      const y0 = (j / rings) * H, y1 = ((j + 1) / rings) * H, r0 = 0.32 - 0.12 * (j / rings), r1 = 0.32 - 0.12 * ((j + 1) / rings);
      const a0 = (i / seg) * Math.PI * 2, a1 = ((i + 1) / seg) * Math.PI * 2, c0 = j % 2 ? bark : barkD;
      const P = (a, y, r) => [at(y) + Math.cos(a) * r, y, Math.sin(a) * r];
      const A = P(a0, y0, r0), B = P(a1, y0, r0), C = P(a1, y1, r1), D = P(a0, y1, r1);
      push(...A, c0); push(...C, bark); push(...B, c0); push(...A, c0); push(...D, bark); push(...C, bark);
    }
    const top = [at(H), H, 0], green = lin(0x3f7a2c), greenD = lin(0x24481c), N = 9, S = 6, Lf = 4.4;
    for (let f = 0; f < N; f++) {
      const ang = (f / N) * Math.PI * 2 + (f % 2) * 0.2, dx = Math.cos(ang), dz = Math.sin(ang), px = -dz, pz = dx;
      const lift = f % 3 === 0 ? 0.9 : 0.45; // some fronds stand up, most droop
      let x = top[0], y = top[1], z = top[2]; const pts = [[x, y, z, 0]];
      for (let k = 1; k <= S; k++) { const t = k / S, el = lift - 1.9 * t; x += dx * Math.cos(el) * Lf / S; z += dz * Math.cos(el) * Lf / S; y += Math.sin(el) * Lf / S; pts.push([x, y, z, t]); }
      for (let k = 0; k < S; k++) {
        const [x0, y0, z0, t0] = pts[k], [x1, y1, z1, t1] = pts[k + 1], w0 = 0.75 * Math.sin(Math.PI * Math.min(0.95, t0 + 0.08)), w1 = 0.75 * Math.sin(Math.PI * Math.min(0.95, t1 + 0.08));
        const c0 = t0 < 0.3 ? greenD : green;
        const a = [x0 - px * w0, y0 - 0.12 * w0, z0 - pz * w0], b = [x0 + px * w0, y0 - 0.12 * w0, z0 + pz * w0], c = [x1 + px * w1, y1 - 0.12 * w1, z1 + pz * w1], d = [x1 - px * w1, y1 - 0.12 * w1, z1 - pz * w1];
        push(...a, c0); push(...b, c0); push(...c, green); push(...a, c0); push(...c, green); push(...d, green);
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(colr, 3));
    g.computeVertexNormals(); return g;
  };
  const PALMS = { singapore: 1, miami: 1, jeddah: 1, monaco: 1, porto: 1, vegas: 1, baku: 1 };

  SC.build = function (scene, race) {
    SC.towers = 0; SC.lamps = 0; SC.tops = []; SC.lampList = [];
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
    const clean = !PW.Settings || PW.Settings.get('cleanLook') !== false;
    const mat = clean ? new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, metalness: 0.05, envMapIntensity: 0.35, emissive: 0xffffff })
      : new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.22, metalness: 0.5, envMapIntensity: 0.75, emissive: 0xffffff });
    const tsh = towerShader(uLit);
    mat.onBeforeCompile = clean ? (sh) => { tsh(sh); sh.fragmentShader = '#define PW_CLEAN\n' + sh.fragmentShader; } : tsh;
    mat.customProgramCacheKey = () => 'pw-street-tower' + clean;
    const MAX = cheap ? 70 : 150, towers = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), mat, MAX + 40);
    towers.count = 0; towers.frustumCulled = false; towers.castShadow = false; towers.receiveShadow = false;
    const placed = [], step = cheap ? 60 : 38; let lastCrown = 0;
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
        lastCrown = 0;
        if (hgt > 80 && rnd() < 0.55) { const h2 = 10 + rnd() * 22; lastCrown = h2; put(q.x, hgt + h2 / 2, q.z, q.h, w * 0.68, h2, d * 0.68); } // setback crown
        placed.push({ x: q.x, z: q.z, r: rr });
        if (hgt > 95) SC.tops.push([q.x, hgt + lastCrown + 0.6, q.z]); // aircraft warning light on the roof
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
      SC.lampList.push({ s, side, x: l.x, z: l.z });
      k++;
    }
    [poleI, armI, lampI].forEach((im) => { im.count = k; im.frustumCulled = false; im.instanceMatrix.needsUpdate = true; scene.add(im); });
    SC.lamps = k;

    // ---- palms between the catch fence and the grandstands ----
    SC.palms = 0;
    if (!PALMS[race.def.id]) return;
    palmGeo = palmGeo || makePalm();
    const PM = cheap ? 160 : 380, palms = new T.InstancedMesh(palmGeo, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: T.DoubleSide, envMapIntensity: 0.4 }), PM);
    let pc = 0;
    const pstep = cheap ? 34 : 22;
    for (let s = 6; s < L && pc < PM; s += pstep) for (const side of [-1, 1]) {
      if (pc >= PM || inPit(s, side) || E(s) > 0.4 || rnd() < 0.15) continue;
      const lat = side * (22.5 + rnd() * 5), q = P(s + rnd() * 8, lat);
      if (nearTrack(q.x, q.z, 19)) continue;
      if (stands.some((st) => Math.hypot(st.x - q.x, st.z - q.z) < st.r + 4)) continue;
      const sc = 0.8 + rnd() * 0.45;
      m4.compose(v3.set(q.x, 0, q.z), qn.setFromAxisAngle(up, rnd() * Math.PI * 2), s3.set(sc, sc * (0.85 + rnd() * 0.35), sc));
      palms.setMatrixAt(pc++, m4);
    }
    palms.count = pc; palms.frustumCulled = false; palms.castShadow = !cheap; palms.instanceMatrix.needsUpdate = true; scene.add(palms);
    SC.palms = pc;
  };

  // ---- night lighting: pools of light on the road under every lamp and floodlight, soft halos
  // round the lamps and blinking red warning lights on the tallest towers ----
  let poolTex = null, haloTex = null;
  SC.buildLights = function (scene, race) {
    SC.pools = 0;
    const tod = V.todName, lit = tod === 'night' || tod === 'dusk';
    if (!lit || !V.P) return;
    const k = tod === 'night' ? 1 : 0.45, P = V.P, E = V.E;
    poolTex = poolTex || PW.Gfx.soft('rgba(255,255,255,1)', 'rgba(255,255,255,0)');
    haloTex = haloTex || PW.Gfx.soft('rgba(255,255,255,1)', 'rgba(255,255,255,0)');
    const flood = V.flood || [], lamps = SC.lampList || [];
    // [s, lat of the pool centre, along, across, colour] (atmos.js lights the floodlight towers' pools)
    const pools = [];
    for (const l of lamps) pools.push([l.s, l.side * 12, 15, 10, [0.15, 0.125, 0.09]]);
    if (pools.length) {
      const geo = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
      const mat = new T.MeshBasicMaterial({ map: poolTex, transparent: true, depthWrite: false, blending: T.AdditiveBlending, vertexColors: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      const im = new T.InstancedMesh(geo, mat, pools.length), c = new T.Color();
      pools.forEach(([s, lat, a, b, col], i) => {
        const q = P(s, lat);
        m4.compose(v3.set(q.x, E(s, lat) + 0.06, q.z), yawQ(q.h), s3.set(a, 1, b)); im.setMatrixAt(i, m4);
        im.setColorAt(i, c.setRGB(col[0] * k, col[1] * k, col[2] * k));
      });
      im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true;
      im.frustumCulled = false; im.renderOrder = 2; scene.add(im); SC.pools = pools.length; SC.poolMesh = im;
    }
    // halos: one points cloud per kind
    const halo = (pts, size, col, op) => {
      if (!pts.length) return null;
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pts.flat(), 3));
      const m = new T.PointsMaterial({ map: haloTex, size, sizeAttenuation: true, color: col, transparent: true, opacity: op, depthWrite: false, blending: T.AdditiveBlending });
      const p = new T.Points(g, m); p.frustumCulled = false; p.renderOrder = 5; scene.add(p); return p;
    };
    halo(lamps.map((l) => [l.x, 10.55, l.z]), 4.5, new T.Color(1, 0.86, 0.62), 0.55 * k);
    halo(flood.map((f) => { const q = P(f.s, f.side * 22); return [q.x, 24, q.z]; }), 14, new T.Color(0.85, 0.9, 1), 0.4 * k);
    const red = halo(SC.tops || [], 9, new T.Color(1, 0.12, 0.08), 0.9);
    if (red) red.onBeforeRender = () => { const t = performance.now() / 1000; red.material.opacity = (t % 1.6) < 0.5 ? 0.95 : 0.12; };
  };

  const baseBuild = V.build;
  V.build = function (race) {
    const out = baseBuild.apply(this, arguments);
    try { SC.build(V.scene, race); } catch (e) { SC.towers = 0; SC.lamps = 0; }
    try { SC.buildLights(V.scene, race); } catch (e) { SC.pools = 0; }
    return out;
  };
})(window.PW);
