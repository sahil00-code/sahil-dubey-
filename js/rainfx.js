// PITWALL — raindrops hitting the track. While it rains, drops land on the tarmac
// around the car the camera follows: each leaves a ripple ring that spreads and
// fades, and the heavier ones throw up a little crown of droplets. More rain, more
// splashes; they're dimmer at night so they don't glow.
(function (PW) {
  const UI = PW.UI, V = PW.View3D, T = window.THREE, Gx = PW.Gfx;
  const RS = (PW.RainSplash = { rings: null, crowns: null });
  if (!T || !V || !Gx) return;
  const N = 360;
  const life = new Float32Array(N), life0 = new Float32Array(N), rmax = new Float32Array(N), px = new Float32Array(N * 3);
  let next = 0, live = 0, acc = 0;
  const m4 = new T.Matrix4(), q = new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), -Math.PI / 2), pv = new T.Vector3(), sv = new T.Vector3(), col = new T.Color();

  RS.build = function (scene) {
    RS.rings = RS.crowns = null;
    const ringT = Gx.tex(64, 64, (g, w) => {
      const gr = g.createRadialGradient(w / 2, w / 2, w * 0.3, w / 2, w / 2, w / 2);
      gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.55, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.75, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, w);
    }, { repeat: false });
    const mat = new T.MeshBasicMaterial({ map: ringT, transparent: true, depthWrite: false, blending: T.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    const rings = new T.InstancedMesh(new T.PlaneGeometry(2, 2), mat, N);
    rings.instanceMatrix.setUsage(T.DynamicDrawUsage);
    m4.makeScale(0, 0, 0);
    for (let i = 0; i < N; i++) { rings.setMatrixAt(i, m4); rings.setColorAt(i, col.setRGB(0, 0, 0)); life[i] = 0; }
    rings.frustumCulled = false; rings.renderOrder = 3; rings.visible = false;
    scene.add(rings); RS.rings = rings;
    RS.crowns = new Gx.Particles(Math.round(500 * Math.max(0.5, (V.Q && V.Q.particles) || 1)), false, Gx.soft('rgba(255,255,255,0.95)', 'rgba(255,255,255,0)'));
    scene.add(RS.crowns.points);
    next = live = acc = 0;
  };

  RS.update = function (race, dt) {
    if (!RS.rings || !race || !race.wx) return;
    const rain = race.wx.rain || 0, rings = RS.rings, cr = RS.crowns;
    if (V.smoke) cr.mat.uniforms.scale.value = V.smoke.mat.uniforms.scale.value;
    const car = race.cars.find((c) => c.id === V.focusId) || race.player;
    const near = car && V.camPos && V.cars && V.cars.get(car.id) && V.camPos.distanceTo(V.cars.get(car.id).root.position) < 160;
    const night = V.tod && V.tod.night > 0 ? 0.35 : V.todName === 'dusk' ? 0.55 : 1;
    // spawn: up to ~450 drops a second in a downpour, on the track ahead of and around the car
    if (rain > 0.04 && near && dt > 0) {
      acc += rain * 460 * Math.max(0.5, (V.Q && V.Q.particles) || 1) * dt;
      const L = race.track.L;
      while (acc >= 1) {
        acc -= 1;
        const s = PW.mod(car.dist + (Math.random() * 75 - 15), L), lat = (Math.random() - 0.5) * 15;
        const p = V.P(s, lat), y = V.E(s, lat) + 0.035, i = next; next = (next + 1) % N;
        life[i] = life0[i] = 0.35 + Math.random() * 0.3; rmax[i] = 0.07 + Math.random() * 0.12 * (0.6 + rain);
        px[i * 3] = p.x; px[i * 3 + 1] = y; px[i * 3 + 2] = p.z;
        if (Math.random() < 0.55) { // a crown of droplets thrown up by the drop
          const a0 = 0.5 * night, n = 2 + (Math.random() * 3 | 0);
          for (let k = 0; k < n; k++) {
            const ang = Math.random() * Math.PI * 2, sp = 0.5 + Math.random() * 0.8;
            cr.emit(p.x, y + 0.02, p.z, Math.cos(ang) * sp, 1.1 + Math.random() * 1.3, Math.sin(ang) * sp, 0.22 + Math.random() * 0.12, 0.035 + Math.random() * 0.03, 0, a0, 0.86, 0.9, 0.96, 0.99, 9.8);
          }
        }
      }
    } else acc = 0;
    // ripples spread fast at first, then slow, fading as they go
    live = 0;
    for (let i = 0; i < N; i++) {
      if (life[i] <= 0) continue;
      life[i] -= dt;
      if (life[i] <= 0) { m4.makeScale(0, 0, 0); rings.setMatrixAt(i, m4); continue; }
      live++;
      const t = 1 - life[i] / life0[i], r = rmax[i] * (1 - (1 - t) * (1 - t)) + 0.02, a = (1 - t) * 0.5 * night;
      m4.compose(pv.set(px[i * 3], px[i * 3 + 1], px[i * 3 + 2]), q, sv.set(r, r, r));
      rings.setMatrixAt(i, m4); rings.setColorAt(i, col.setRGB(a * 0.9, a * 0.95, a));
    }
    rings.visible = live > 0;
    if (live > 0 || rings.userData.dirty) { rings.instanceMatrix.needsUpdate = true; if (rings.instanceColor) rings.instanceColor.needsUpdate = true; }
    rings.userData.dirty = live > 0;
    cr.update(dt);
  };

  // ---------------------------------------------------------------- hooks
  const baseBuild = V.build;
  V.build = function (race) {
    const out = baseBuild.apply(this, arguments);
    try { RS.build(V.scene); } catch (e) { RS.rings = null; }
    return out;
  };
  const baseFrame = UI.frame;
  UI.frame = function (dt, ts) {
    baseFrame.call(this, dt, ts);
    if (this.view !== '3d' || !this.race || !RS.rings) return;
    const still = this.paused || this.photo;
    try { RS.update(this.race, still ? 0 : Math.min(dt, 0.1)); } catch (e) { /* never break the frame loop */ }
  };
})(window.PW);
