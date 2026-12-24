// PITWALL — light and life above the track.
//  * Floodlight beams: at night and dusk each floodlight tower throws a soft cone of
//    light down onto the circuit, brightest near the lamp and fading towards the ground,
//    and much stronger when rain hangs in the air.
//  * TV helicopter: a camera helicopter tracks the race leader 80 m up, banking into the
//    turns, with a blinking beacon and a rotor blur. Hidden while you watch from it.
//  * Birds: in daylight, small flocks wheel slowly over the circuit with flapping wings.
//  * Car grime: the cars' paint gets dusty and matt low down as the race goes on, and
//    much faster on a wet track (the shader is in gfx.js; the level is set here).
(function (PW) {
  const UI = PW.UI, V = PW.View3D, T = window.THREE, Gx = PW.Gfx;
  const SK = (PW.SkyFx = { beams: null, heli: null, birds: null });
  if (!T || !V) return;
  const m4 = new T.Matrix4(), q4 = new T.Quaternion(), v3 = new T.Vector3(), v3b = new T.Vector3(), s3 = new T.Vector3(), DOWN = new T.Vector3(0, -1, 0), e3 = new T.Euler();

  // ================================================================ floodlight beams
  const beamMat = () => new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, fog: false,
    uniforms: { strength: { value: 0 }, tint: { value: new T.Color(1.0, 0.94, 0.82) } },
    vertexShader: `varying float vT; varying float vF;
      void main(){
        vec4 p = vec4(position, 1.0); vec3 n = normal;
        #ifdef USE_INSTANCING
          p = instanceMatrix * p; n = mat3(instanceMatrix) * n;
        #endif
        vec4 mv = modelViewMatrix * p;
        vec3 vn = normalize(normalMatrix * n);
        vF = abs(dot(vn, normalize(-mv.xyz))); // facing the camera: the middle of the cone
        vT = clamp(-position.y / 26.0, 0.0, 1.0);    // 0 at the lamp, 1 on the ground
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `uniform float strength; uniform vec3 tint; varying float vT; varying float vF;
      void main(){
        float a = pow(1.0 - vT, 1.6) * 0.85 + 0.08;
        a *= pow(vF, 1.6) * smoothstep(0.97, 0.55, vT);
        gl_FragColor = vec4(tint * a * strength, 1.0);
      }`,
  });
  SK.buildBeams = function (scene, race) {
    SK.beams = null;
    const fl = V.flood || [];
    if (!fl.length || !V.P) return;
    const geo = new T.CylinderGeometry(0.9, 8.5, 26, 20, 1, true).translate(0, -13, 0);
    const mesh = new T.InstancedMesh(geo, beamMat(), fl.length);
    fl.forEach((f, i) => {
      const h = V.P(f.s, f.side * 22), t = V.P(f.s + 6, f.side * 4); // aim across the track, slightly ahead
      const top = v3.set(h.x, 23.4, h.z), dir = v3b.set(t.x - h.x, (V.E ? V.E(f.s, 0) : 0) - 23.4, t.z - h.z);
      const len = dir.length(); dir.normalize();
      q4.setFromUnitVectors(DOWN, dir);
      m4.compose(top, q4, s3.set(1, len / 26, 1)); mesh.setMatrixAt(i, m4);
    });
    mesh.frustumCulled = false; mesh.renderOrder = 4;
    scene.add(mesh); SK.beams = mesh;
  };
  SK.updateBeams = function (race) {
    if (!SK.beams) return;
    const night = V.tod && V.tod.night > 0, rain = (race && race.wx && race.wx.rain) || 0;
    const s = (night ? 0.075 : 0.04) * (1 + rain * 2.2) * (V.post ? 1 : 0.6);
    SK.beams.material.uniforms.strength.value = s;
    SK.beams.visible = s > 0.001;
  };

  // ================================================================ TV helicopter
  SK.buildHeli = function (scene) {
    SK.heli = null;
    const g = new T.Group();
    const body = new T.MeshStandardMaterial({ color: 0x1d4f8c, roughness: 0.35, metalness: 0.4 });
    const dark = new T.MeshStandardMaterial({ color: 0x15171b, roughness: 0.6 });
    const glass = new T.MeshStandardMaterial({ color: 0x223040, roughness: 0.05, metalness: 0.6 });
    const add = (geo, mat, x, y, z, parent = g) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; };
    add(new T.SphereGeometry(1.2, 16, 12).scale(1.9, 1, 1), body, 0, 0, 0);
    add(new T.SphereGeometry(0.9, 14, 10).scale(1.2, 0.85, 0.95), glass, 1.3, 0.15, 0);
    add(new T.CylinderGeometry(0.18, 0.34, 4.6, 8).rotateZ(Math.PI / 2), body, -3.9, 0.35, 0);
    add(new T.BoxGeometry(0.9, 1.1, 0.12), body, -6.1, 0.85, 0);
    add(new T.SphereGeometry(0.35, 10, 8), dark, 1.5, -1.0, 0); // the camera ball under the nose
    for (const z of [-0.8, 0.8]) add(new T.CylinderGeometry(0.06, 0.06, 3.4, 6).rotateZ(Math.PI / 2), dark, 0, -1.35, z);
    const blurT = Gx && Gx.soft ? Gx.soft('rgba(30,30,34,0.55)', 'rgba(30,30,34,0)') : null;
    const rotor = add(new T.CircleGeometry(5.6, 32).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: 0x1a1a1e, map: blurT, transparent: true, opacity: 0.6, depthWrite: false, side: T.DoubleSide }), 0, 1.35, 0);
    const blade = add(new T.BoxGeometry(11, 0.05, 0.3), dark, 0, 1.4, 0);
    const tail = add(new T.CircleGeometry(0.9, 16), new T.MeshBasicMaterial({ color: 0x1a1a1e, transparent: true, opacity: 0.45, side: T.DoubleSide, depthWrite: false }), -6.2, 0.9, 0.12);
    const beacon = add(new T.SphereGeometry(0.12, 8, 6), new T.MeshBasicMaterial({ color: 0xff2010 }), -1.0, -1.25, 0);
    g.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.userData.shared = true; } });
    g.visible = false; scene.add(g);
    SK.heli = { g, rotor, blade, tail, beacon, pos: null, yaw: 0, bank: 0 };
  };
  SK.updateHeli = function (race, dt, ts) {
    const H = SK.heli; if (!H || !race || !race.cars) return;
    const lead = race.order ? race.order()[0] : race.cars[0];
    const watchingFromIt = V.activeCam === 'heli' || V.activeCam === 'heliCam';
    if (!lead || !V.P || watchingFromIt || race.cfg.timeTrial) { H.g.visible = false; H.pos = null; return; }
    const L = race.track.L, s = PW.mod(lead.dist - 70, L), q = V.P(s, 40);
    const want = v3.set(q.x, (V.E ? V.E(s, 0) : 0) + 80, q.z);
    if (!H.pos || H.pos.distanceTo(want) > 600) H.pos = want.clone();
    const k = Math.min(1, dt * 0.6), prev = H.pos.clone();
    H.pos.lerp(want, k);
    const vel = prev.sub(H.pos).multiplyScalar(-1 / Math.max(dt, 1e-3));
    const sp = Math.hypot(vel.x, vel.z);
    if (sp > 2) { const yaw = Math.atan2(-vel.z, vel.x); let d = yaw - H.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); H.yaw += d * Math.min(1, dt * 1.5); H.bank += (PW.clamp(d * 2, -0.35, 0.35) - H.bank) * Math.min(1, dt * 2); }
    H.g.position.copy(H.pos).y += Math.sin(ts / 1100) * 0.6;
    e3.set(H.bank, H.yaw, -PW.clamp(sp / 90, 0, 0.18), 'YXZ'); H.g.rotation.copy(e3);
    H.blade.rotation.y += dt * 42; H.tail.rotation.z += dt * 60;
    const night = V.tod && V.tod.night > 0;
    H.beacon.visible = Math.floor(ts / 600) % 2 === 0;
    H.beacon.material.color.setRGB(night || V.post ? 6 : 1, 0.2, 0.1);
    H.g.visible = true;
  };

  // ================================================================ birds
  const BN = 18;
  SK.buildBirds = function (scene) {
    SK.birds = null;
    const g = new T.BufferGeometry(); // two wings: a flat V, pivoting about the body line
    g.setAttribute('position', new T.Float32BufferAttribute([0, 0, -0.25, 0, 0, 0.25, -0.9, 0, 0.05, 0, 0, -0.25, 0, 0, 0.25, 0.9, 0, 0.05], 3));
    g.setAttribute('side', new T.Float32BufferAttribute([0, 0, -1, 0, 0, 1], 1));
    const mat = new T.MeshBasicMaterial({ color: 0x1c1d22, side: T.DoubleSide, fog: true });
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.flap = SK.flapU;
      sh.vertexShader = 'uniform float flap; attribute float side;\n' + sh.vertexShader.replace('#include <begin_vertex>',
        `vec3 transformed = position;
         #ifdef USE_INSTANCING
           float ph = instanceMatrix[3][0] * 0.37 + instanceMatrix[3][2] * 0.21;
         #else
           float ph = 0.0;
         #endif
         float w = sin(flap * 9.0 + ph) * 0.55;
         transformed.y += abs(side) * abs(transformed.x) * w;`);
    };
    SK.flapU = { value: 0 };
    const mesh = new T.InstancedMesh(g, mat, BN);
    mesh.frustumCulled = false; scene.add(mesh);
    const fl = [];
    for (let i = 0; i < BN; i++) fl.push({ f: i % 2, a: Math.random() * 6.3, r: 4 + Math.random() * 10, h: Math.random() * 6, ph: Math.random() * 6.3 });
    SK.birds = { mesh, fl, flocks: [{ a: Math.random() * 6.3, r: 260, c: null, y: 70 }, { a: Math.random() * 6.3, r: 340, c: null, y: 95 }] };
  };
  SK.updateBirds = function (race, dt) {
    const B = SK.birds; if (!B) return;
    const day = !(V.tod && V.tod.night > 0) && V.todName !== 'dusk' && !((race && race.wx && race.wx.rain) > 0.3);
    B.mesh.visible = day; if (!day || !V.camPos) return;
    SK.flapU.value += dt;
    for (const F of B.flocks) {
      if (!F.c || F.c.distanceTo(V.camPos) > 900) F.c = V.camPos.clone().add(v3.set((Math.random() - 0.5) * 400, 0, (Math.random() - 0.5) * 400));
      F.a += dt * 0.05;
    }
    B.fl.forEach((b, i) => {
      const F = B.flocks[b.f];
      b.a += dt * 0.05; b.ph += dt * 0.7;
      const x = F.c.x + Math.cos(F.a) * F.r + Math.cos(b.a * 3 + b.ph) * b.r, z = F.c.z + Math.sin(F.a) * F.r + Math.sin(b.a * 2 + b.ph) * b.r;
      const yaw = -F.a - Math.PI / 2;
      m4.compose(v3.set(x, F.y + b.h + Math.sin(b.ph) * 1.5, z), q4.setFromAxisAngle(DOWN, yaw), s3.set(1.4, 1.4, 1.4));
      B.mesh.setMatrixAt(i, m4);
    });
    B.mesh.instanceMatrix.needsUpdate = true;
  };

  // ================================================================ car grime level
  SK.updateGrime = function (race) {
    const G = Gx && Gx.GRIME; if (!G) return;
    if (!race || !race.track || (race.cfg && race.cfg.attract)) { G.uGrime.value = 0; return; }
    const L = race.track.L, t = race.t || 0, dt = Math.max(0, Math.min(5, t - (race.grimeT == null ? t : race.grimeT)));
    race.grimeT = t;
    const w = (race.wx && race.wx.w) || 0;
    race.grimeWet = Math.min(0.55, (race.grimeWet || 0) + w * dt * 0.006);
    const prog = race.laps ? PW.clamp((race.leadDist || 0) / (L * race.laps), 0, 1) : 0;
    G.uGrime.value = PW.clamp(prog * 0.5 + race.grimeWet, 0, 1) * (PW.Settings && PW.Settings.get('cleanLook') === false ? 1 : 0.3); // clean look: only a light film of dirt
    const c = race.cars.find((x) => x.id === V.focusId) || race.player;
    if (c && V.E) G.uGroundY.value = V.E(PW.mod(c.dist || 0, L), 0);
  };

  // ================================================================ hooks
  const baseBuild = V.build;
  V.build = function (race) {
    const out = baseBuild.apply(this, arguments);
    try { SK.buildBeams(V.scene, race); } catch (e) { SK.beams = null; }
    try { SK.buildHeli(V.scene); } catch (e) { SK.heli = null; }
    try { SK.buildBirds(V.scene); } catch (e) { SK.birds = null; }
    if (Gx && Gx.GRIME) Gx.GRIME.uGrime.value = 0;
    return out;
  };
  const baseFrame = UI.frame;
  UI.frame = function (dt, ts) {
    baseFrame.call(this, dt, ts);
    if (this.view !== '3d' || !this.race) return;
    const d = this.paused || this.photo ? 0 : Math.min(dt, 0.1);
    try { SK.updateGrime(this.race); SK.updateBeams(this.race); SK.updateHeli(this.race, d, ts || performance.now()); SK.updateBirds(this.race, d); } catch (e) { /* never break the frame loop */ }
  };
  const baseLeave = UI.leaveRace;
  if (baseLeave) UI.leaveRace = function () { if (Gx && Gx.GRIME) Gx.GRIME.uGrime.value = 0; return baseLeave.apply(this, arguments); };
})(window.PW);
