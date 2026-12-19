// PITWALL — cloud shadows.
// On a day race, shadows of the clouds drift across the circuit with the wind: whole
// stretches of track, grandstands and cars fall into soft shade and come out into the sun
// again. Only direct sunlight is blocked, so the shade keeps the sky's light, like a real
// passing cloud. More cloud, more shade; none at night or on Low quality.
(function (PW) {
  const V = PW.View3D, T = window.THREE;
  if (!T || !V || !V.build) return;
  const CS = (PW.CloudShadow = { uT: { value: 0 }, uCov: { value: 0 }, WIND: [6.5, 2.4] });

  const FUNCS = `
uniform float uPwCloudT; uniform float uPwCloudCov;
float pwcH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float pwcN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(pwcH(i), pwcH(i + vec2(1.0, 0.0)), f.x), mix(pwcH(i + vec2(0.0, 1.0)), pwcH(i + vec2(1.0)), f.x), f.y); }
float pwCloudLight(vec3 viewPos) {
  if (uPwCloudCov <= 0.0) return 1.0;
  // view space -> world space (rotation part of the view matrix transposed)
  vec3 q = viewPos - viewMatrix[3].xyz;
  vec3 w = vec3(dot(viewMatrix[0].xyz, q), dot(viewMatrix[1].xyz, q), dot(viewMatrix[2].xyz, q));
  vec2 p = (w.xz - vec2(${CS.WIND[0].toFixed(1)}, ${CS.WIND[1].toFixed(1)}) * uPwCloudT) / 230.0;
  float n = 0.55 * pwcN(p) + 0.3 * pwcN(p * 2.07 + 5.3) + 0.15 * pwcN(p * 4.31 + 11.7);
  float cut = 1.0 - uPwCloudCov;
  return 1.0 - 0.72 * smoothstep(cut - 0.07, cut + 0.09, n);
}`;
  // dim only the sun (the first directional light), after its shadow is applied
  let litChunk = null;
  const chunk = () => {
    if (litChunk) return litChunk;
    const src = T.ShaderChunk.lights_fragment_begin, i = src.indexOf('getDirectionalDirectLightIrradiance');
    const j = i < 0 ? -1 : src.indexOf('RE_Direct(', i);
    if (j < 0) return (litChunk = '');
    return (litChunk = 'float pwCloud = pwCloudLight(- vViewPosition);\n' + src.slice(0, j) + 'directLight.color *= pwCloud;\n\t\t' + src.slice(j));
  };

  CS.patch = function (m) {
    if (!m || !m.isMeshStandardMaterial || m.userData.pwCloud) return;
    if (!chunk()) return;
    m.userData.pwCloud = true;
    const prev = m.onBeforeCompile && m.onBeforeCompile !== T.Material.prototype.onBeforeCompile ? m.onBeforeCompile : null;
    const prevKey = m.customProgramCacheKey && m.customProgramCacheKey !== T.Material.prototype.customProgramCacheKey ? m.customProgramCacheKey.bind(m) : null;
    const prevSrc = prev ? prev.toString() : '';
    m.onBeforeCompile = function (sh, r) {
      if (prev) prev.call(this, sh, r);
      sh.uniforms.uPwCloudT = CS.uT; sh.uniforms.uPwCloudCov = CS.uCov;
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + FUNCS)
        .replace('#include <lights_fragment_begin>', chunk());
    };
    m.customProgramCacheKey = () => (prevKey ? prevKey() : prevSrc) + '|pwcloud';
    m.needsUpdate = true;
  };

  CS.enabled = () => !!(V.Q && !V.Q.cheap && V.Q.clouds && V.tod && !(V.tod.night > 0) && (V.todName === 'day' || V.todName === 'golden'));

  const baseBuild = V.build;
  V.build = function (race) {
    const out = baseBuild.apply(this, arguments);
    CS.uCov.value = 0;
    try {
      if (CS.enabled()) {
        V.scene.traverse((o) => { if (o.material) [].concat(o.material).forEach(CS.patch); });
        CS.base = PW.clamp((V.cloudBase || 0.4) * 0.75, 0.15, 0.45); // share of the circuit under cloud
      } else CS.base = 0;
    } catch (e) { CS.base = 0; }
    return out;
  };
  const UI = PW.UI;
  if (UI && UI.frame) {
    const baseFrame = UI.frame;
    UI.frame = function (dt, ts) {
      baseFrame.call(this, dt, ts);
      const r = this.race;
      if (!r || !CS.base) { CS.uCov.value = 0; return; }
      if (!this.paused) CS.uT.value += Math.min(dt, 0.1);
      // rain clouds thicken the cover; the shade fades out as the sun sets
      const rain = (r.wx && r.wx.rain) || 0, night = V.tod && V.tod.night ? V.tod.night : 0;
      CS.uCov.value = PW.clamp(CS.base + rain * 0.5, 0, 0.85) * (1 - night);
    };
  }
})(window.PW);
