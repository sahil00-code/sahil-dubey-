// PITWALL — rainbows.
// When the rain stops (or eases to a drizzle) while the track is still wet and the sun is
// out, a rainbow stands opposite the sun: the bright primary bow at 42° from the point
// straight away from the sun, red on the outside, with a fainter secondary bow outside it
// in reversed colours and a slightly brighter sky inside. Low and wide in the afternoon,
// tall at golden hour. It fades out as the track dries or the rain sets in again.
(function (PW) {
  const V = PW.View3D, T = window.THREE, UI = PW.UI;
  if (!T || !V || !V.build || !UI) return;
  const RB = (PW.Rainbow = { R: 90, uI: { value: 0 }, k: 0 });

  const VS = `
attribute float ang; varying float vAng; varying float vY; varying float vTh;
attribute float th;
void main() {
  vAng = ang; vTh = th;
  vY = normalize((modelMatrix * vec4(position, 0.0)).xyz).y;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
  const FS = `
uniform float uI; uniform float uPh;
varying float vAng; varying float vY; varying float vTh;
vec3 hue(float h) { return clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0); }
vec3 bow(float a, float a0, float a1, bool rev) {
  float t = clamp((a - a0) / (a1 - a0), 0.0, 1.0);
  if (rev) t = 1.0 - t;
  float edge = pow(sin(3.14159 * clamp((a - a0) / (a1 - a0), 0.0, 1.0)), 0.8);
  return hue((1.0 - t) * 0.76) * edge; // t=1 (outer edge of the primary) is red, the inside violet
}
void main() {
  if (vAng < 32.0 || vAng > 55.0) discard;
  vec3 c = bow(vAng, 40.4, 42.6, false) * 1.0
         + bow(vAng, 50.2, 53.8, true) * 0.33
         + vec3(0.9, 0.93, 1.0) * 0.07 * smoothstep(33.0, 40.5, vAng) * (1.0 - step(40.6, vAng)); // brighter sky inside the bow
  float horizon = smoothstep(-0.005, 0.05, vY);
  float along = 0.62 + 0.38 * sin(vTh * 2.3 + uPh) * sin(vTh * 0.9 + uPh * 1.7 + 1.0); // real bows are patchy
  gl_FragColor = vec4(c * uI * horizon * clamp(along, 0.2, 1.0), 1.0);
}`;

  RB.make = function () {
    const NA = 160, NR = 46, a0 = 32, a1 = 55;
    const pos = [], ang = [], th = [], idx = [];
    for (let i = 0; i <= NA; i++) {
      const t = (i / NA) * Math.PI * 2;
      for (let j = 0; j <= NR; j++) {
        const a = a0 + ((a1 - a0) * j) / NR, r = (a * Math.PI) / 180;
        pos.push(Math.sin(r) * Math.cos(t) * RB.R, Math.sin(r) * Math.sin(t) * RB.R, Math.cos(r) * RB.R);
        ang.push(a); th.push(t);
        if (i < NA && j < NR) { const q = i * (NR + 1) + j, w = q + NR + 1; idx.push(q, w, q + 1, q + 1, w, w + 1); }
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('ang', new T.Float32BufferAttribute(ang, 1));
    g.setAttribute('th', new T.Float32BufferAttribute(th, 1));
    g.setIndex(idx);
    const m = new T.ShaderMaterial({
      uniforms: { uI: RB.uI, uPh: { value: Math.random() * 6.28 } }, vertexShader: VS, fragmentShader: FS,
      blending: T.AdditiveBlending, depthWrite: false, transparent: false, fog: false, side: T.DoubleSide, toneMapped: false,
    });
    const mesh = new T.Mesh(g, m);
    mesh.renderOrder = -9; mesh.frustumCulled = false; mesh.visible = false; // opaque pass, straight after the sky: everything in the scene covers it
    mesh.onBeforeRender = function (r, s, cam) { this.position.copy(cam.position); this.updateMatrixWorld(); };
    return mesh;
  };

  const baseBuild = V.build;
  V.build = function (race) {
    const out = baseBuild.apply(this, arguments);
    RB.mesh = null; RB.k = 0; RB.uI.value = 0;
    try {
      const tn = V.todName;
      if ((tn === 'day' || tn === 'golden') && V.sunDir) {
        // the bow's centre is the point straight away from the sun; in the afternoon pretend the sun is no higher than 26°
        const s = V.sunDir.clone(), el = Math.asin(PW.clamp(s.y, -1, 1)), maxEl = (26 * Math.PI) / 180;
        if (el > maxEl) { const hz = Math.hypot(s.x, s.z) || 1; s.set((s.x / hz) * Math.cos(maxEl), Math.sin(maxEl), (s.z / hz) * Math.cos(maxEl)); }
        const anti = s.negate().normalize();
        RB.mesh = RB.make();
        RB.mesh.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), anti);
        RB.mesh.material.uniforms.uPh.value = ((race && race.seed) || 1) % 6.28;
        RB.peak = tn === 'golden' ? 0.42 : 0.3;
        V.scene.add(RB.mesh);
      }
    } catch (e) { RB.mesh = null; }
    return out;
  };

  // how strong the rainbow should be right now
  RB.want = function (race) {
    const wx = race.wx || {}, rain = wx.rain || 0, w = wx.w || 0;
    const wet = PW.clamp((w - 0.06) / 0.2, 0, 1), dryAir = 1 - PW.clamp((rain - 0.08) / 0.25, 0, 1);
    return wet * dryAir;
  };

  const baseFrame = UI.frame;
  UI.frame = function (dt, ts) {
    baseFrame.call(this, dt, ts);
    if (!RB.mesh) return;
    const r = this.race;
    const want = r ? RB.want(r) : 0;
    RB.k += (want - RB.k) * Math.min(1, (dt || 0.016) * 0.25); // fades in and out over a few seconds
    RB.uI.value = RB.k * RB.peak;
    RB.mesh.visible = RB.uI.value > 0.004;
  };
})(window.PW);
