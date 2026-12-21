// PITWALL — wind.
// Every race has its own wind: a direction and a strength (calm to about 30 km/h, more in
// rain and storms) that gusts as the race goes on. In Driver mode you feel it:
//  - a tailwind adds top speed on a straight but makes the car brake later and slide more
//    in the corner at its end (less air over the wings means less downforce);
//  - a headwind costs top speed but helps the car stop and stick in fast corners;
//  - a gusty crosswind nibbles at the grip in quick corners.
// Over a lap it roughly evens out, so the AI is left alone. A WIND chip on the dash shows
// the strength and an arrow for where it's coming from relative to your car, and the
// engineer calls a strong wind on the radio at the start.
// You can see it too: flags on poles along the main straight and round the outside of the
// corners stream downwind, ripple faster as it picks up and droop when it drops. The trees
// sway harder in a strong wind.
(function (PW) {
  const UI = PW.UI, D = PW.Drive, V = PW.View3D, T = window.THREE, $ = (id) => document.getElementById(id);
  const WD = (PW.Wind = { flags: 0 });
  if (!UI || !D) return;

  WD.on = () => !(PW.Settings && PW.Settings.get('wind') === false);
  WD.active = (race) => !!(race && UI.cfg && UI.cfg.drive && WD.on());
  const WINDY = { baku: 9, spa: 5, silverstone: 6, porto: 7, jeddah: 5, cota: 4, zandvoort: 8, melbourne: 3, lusail: 4, kalt: 4 };

  // the race's wind: dir is the direction it blows TOWARDS, in the track plane (radians)
  WD.get = function (race) {
    if (race.wind) return race.wind;
    let s = ((race.seed || 1) ^ 0x5bd1e995) >>> 0; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    rnd(); rnd();
    const id = (race.def && race.def.id) || '';
    let base = 4 + rnd() * 14 + (WINDY[id] || 0) * rnd() * 1.4;
    if (race.cfg && race.cfg.timeTrial) base *= 0.5;
    race.wind = { dir: rnd() * Math.PI * 2, base, ph1: rnd() * 6.3, ph2: rnd() * 6.3 };
    return race.wind;
  };
  // gust factor around 1 (0.7 … 1.35), smooth over tens of seconds
  WD.gust = (race) => { const w = WD.get(race), t = race.t || 0; return 1 + 0.2 * Math.sin(t * 0.21 + w.ph1) + 0.12 * Math.sin(t * 0.67 + w.ph2) + 0.05 * Math.sin(t * 1.9 + w.ph1 * 2); };
  WD.speed = function (race) { // km/h right now
    const w = WD.get(race), wx = race.wx || {};
    return Math.max(0, (w.base + (wx.rain || 0) * 14 + (wx.storm ? 10 : 0)) * WD.gust(race));
  };
  // components relative to a heading: tail (+1 straight behind, −1 headwind) and cross (−1…1)
  WD.rel = function (race, heading) { const a = WD.get(race).dir - heading; return { tail: Math.cos(a), cross: Math.sin(a), ang: a }; };
  const heading = (race, c, s0) => { const p = race.track.posAt(s0 == null ? PW.mod(c.dist || 0, race.track.L) : s0); return p.h + (c.psi || 0); };
  const k25 = (race) => Math.min(1.6, WD.speed(race) / 25);

  // ---- effects on the player's car (drive.js hooks) ----
  const prevV = D.vmaxFx;
  D.vmaxFx = function (race, c, s0) {
    let f = prevV ? prevV(race, c, s0) : 1;
    if (c.manual && WD.active(race)) f *= 1 + 0.018 * WD.rel(race, heading(race, c, s0)).tail * k25(race);
    return f;
  };
  const prevB = D.brakeFx;
  D.brakeFx = function (race, c) {
    let f = prevB ? prevB(race, c) : 1;
    if (c.manual && WD.active(race) && (c.speed || 0) > 30) f *= 1 - 0.05 * WD.rel(race, heading(race, c)).tail * k25(race) * Math.min(1, (c.speed - 30) / 40);
    return f;
  };
  const prevG = D.gripFx;
  D.gripFx = function (race, c, s0, lat) {
    let f = prevG ? prevG(race, c, s0, lat) : 1;
    if (c.manual && WD.active(race)) {
      const v = c.speed || 0, aero = PW.clamp((v - 30) / 40, 0, 1);
      if (aero > 0) {
        const r = WD.rel(race, heading(race, c, s0)), k = k25(race), g = WD.gust(race);
        f *= 1 - 0.028 * r.tail * k * aero - 0.016 * Math.abs(r.cross) * k * aero * PW.clamp(g - 0.85, 0, 0.5) * 2;
      }
    }
    return f;
  };

  const compass = (dir) => { // where it blows FROM, as a compass point (track +y is north)
    const from = Math.atan2(-Math.sin(dir), -Math.cos(dir)); // angle in the track plane
    const brg = PW.mod(90 - (from * 180) / Math.PI, 360);
    return ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(brg / 45) % 8];
  };
  WD.label = (race) => { if (!race || !race.track) return ''; const k = Math.round(WD.speed(race)); return k < 3 ? ' · calm' : ` · wind ${k} km/h ${compass(WD.get(race).dir)}`; };

  // ---- radio call and the dash chip ----
  WD.call = function (race) {
    const c = race.player; if (!c || race.windCall || !race.say || (race.t || 0) < 6) return;
    race.windCall = true;
    const kmh = Math.round(WD.speed(race)); if (kmh < 16) return;
    const tr = race.track, z = (tr.zones && tr.zones[0]) || { s0: tr.L - 300, s1: tr.L + 200 };
    const mid = PW.mod((z.s0 + z.s1) / 2, tr.L), r = WD.rel(race, tr.posAt(mid).h);
    const what = r.tail > 0.5 ? 'Tailwind down the main straight, so you\'ll be quicker but brake a touch earlier at the end of it.'
      : r.tail < -0.5 ? 'Headwind down the main straight, so it\'ll be slower but you can brake a bit later at the end of it.'
      : 'It\'s a crosswind on the main straight, so watch the gusts in the quick corners.';
    race.say(`Windy today, about ${kmh} km/h. ${what}`, 'player', c);
  };

  WD.hud = function (race) {
    let el = $('hudWD');
    if (!el) { const tt = $('hudBK') || $('hudTT'); if (!tt) return; tt.insertAdjacentHTML('afterend', ' <em class="tt-chip wd-chip" id="hudWD"><i>↑</i><b></b></em>'); el = $('hudWD'); }
    const c = race && race.player, kmh = race ? WD.speed(race) : 0;
    if (!race || !WD.active(race) || !c || kmh < 6 || race.formation) { if (el.className !== 'tt-chip wd-chip') el.className = 'tt-chip wd-chip'; return; }
    const r = WD.rel(race, heading(race, c));
    const kind = r.tail > 0.6 ? 'tail' : r.tail < -0.6 ? 'head' : 'cross';
    const cls = 'tt-chip wd-chip on ' + kind;
    if (el.className !== cls) el.className = cls;
    // the arrow shows where the wind blows towards: up = pushing you along
    el.firstChild.style.transform = `rotate(${Math.round((-r.ang * 180) / Math.PI)}deg)`;
    const txt = `${Math.round(kmh)} ${kind.toUpperCase()}`;
    if (el.lastChild.textContent !== txt) el.lastChild.textContent = txt;
    el.title = kind === 'tail' ? 'Tailwind: more top speed, later braking and less grip in the next corner' : kind === 'head' ? 'Headwind: less top speed, stronger braking and more grip' : 'Crosswind: gusts can unsettle the car in fast corners';
  };

  // trees sway with the real wind
  const TF = PW.TrackFx;
  if (TF && TF.updateWind) {
    TF.updateWind = function (race, dt) {
      const W = V && V.WIND; if (!W || !race) return;
      const k = WD.speed(race) / 25, wx = race.wx || {};
      const want = 0.2 + k * 0.6 + (wx.rain || 0) * 0.5 + (wx.storm ? 0.4 : 0);
      W.uWind.value += (want - W.uWind.value) * Math.min(1, dt * 0.3);
      W.uWindT.value += dt * (0.8 + W.uWind.value * 0.5);
    };
  }

  // ---- flags on poles ----
  const uT = { value: 0 }, uLift = { value: 1 }, uF = { value: 5 }, uAmp = { value: 1 };
  let flagTex = null;
  const makeTex = () => {
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 256; const g = cv.getContext('2d');
    const rows = [
      (y) => { g.fillStyle = '#e10600'; g.fillRect(0, y, 256, 64); g.fillStyle = '#fff'; g.font = '900 italic 30px Arial'; g.textAlign = 'center'; g.fillText('PITWALL', 128, y + 43); },
      (y) => { for (let i = 0; i < 16; i++) for (let j = 0; j < 4; j++) { g.fillStyle = (i + j) % 2 ? '#111' : '#f4f4f4'; g.fillRect(i * 16, y + j * 16, 16, 16); } },
      (y) => { g.fillStyle = '#0b1b3a'; g.fillRect(0, y, 256, 64); g.fillStyle = '#ffd23f'; g.fillRect(0, y + 26, 256, 12); },
      (y) => { g.fillStyle = '#f4f4f4'; g.fillRect(0, y, 256, 64); g.fillStyle = '#1f8f4e'; g.beginPath(); g.moveTo(0, y); g.lineTo(110, y + 32); g.lineTo(0, y + 64); g.fill(); g.fillStyle = '#3b6bff'; g.fillRect(150, y + 18, 80, 28); },
    ];
    rows.forEach((f, i) => f(i * 64));
    const t = new T.CanvasTexture(cv); t.encoding = T.sRGBEncoding; t.anisotropy = 4; return t;
  };

  WD.buildFlags = function (scene, race) {
    WD.flags = 0;
    if (!T || !V.P) return;
    const tr = race.track, L = tr.L, P = V.P, E = V.E || (() => 0), w = WD.get(race);
    // where poles go: the side away from the pits along the main straight, and round the outside of corners
    const want = [];
    const ps = tr.pitSide || 1;
    for (let s = -220; s <= 260; s += 24) want.push([PW.mod(s, L), -ps * 26]);
    (tr.corners || []).forEach((c, i) => { const out = c.out || -c.dir || 1; [-14, 14].forEach((o) => want.push([PW.mod(c.s + o + (i % 2) * 6, L), out * 27])); });
    const samples = []; for (let s = 0; s < L; s += 8) { const q = P(s, 0); samples.push(q.x, q.z); }
    const clear = (x, z) => { for (let i = 0; i < samples.length; i += 2) { const dx = samples[i] - x, dz = samples[i + 1] - z; if (dx * dx + dz * dz < 21 * 21) return false; } return true; };
    const stands = (V.standList || []).map((st) => ({ p: st.gi.parent.position, r: st.len / 2 + 12 })); // keep out from under the grandstand roofs
    const flood = V.flood || [];
    const pts = [];
    for (const [s, lat] of want) {
      if (tr.bridgeS != null && Math.abs(PW.mod(s - tr.bridgeS + L / 2, L) - L / 2) < (tr.bridgeSpan || 40) + 20) continue;
      if (Math.sign(lat) === ps && PW.mod(s - tr.pitIn + 60, L) < tr.pitLen + 160) continue; // pit lane and garages
      if (flood.some((f) => Math.sign(lat) === f.side && Math.abs(PW.mod(f.s - s + L / 2, L) - L / 2) < 7)) continue;
      const q = P(s, lat);
      if (!clear(q.x, q.z)) continue;
      if (stands.some((st) => Math.hypot(st.p.x - q.x, st.p.z - q.z) < st.r)) continue;
      if (pts.some((p) => Math.hypot(p.x - q.x, p.z - q.z) < 8)) continue;
      pts.push({ x: q.x, z: q.z, y: E(s, lat) });
    }
    if (!pts.length) return;
    const n = pts.length, H = 10;
    const pole = new T.InstancedMesh(new T.CylinderGeometry(0.07, 0.1, H, 6), new T.MeshStandardMaterial({ color: 0xd8dade, metalness: 0.7, roughness: 0.35 }), n);
    const fg = new T.PlaneGeometry(3.2, 1.9, 16, 6).translate(1.6, 0, 0);
    const row = new Float32Array(n), ph = new Float32Array(n);
    flagTex = flagTex || makeTex();
    const mat = new T.MeshStandardMaterial({ map: flagTex, roughness: 0.85, side: T.DoubleSide });
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uFlT: uT, uFlLift: uLift, uFlF: uF, uFlAmp: uAmp });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aRow; attribute float aPh; uniform float uFlT, uFlLift, uFlF, uFlAmp;')
        .replace('#include <uv_vertex>', '#include <uv_vertex>\n#ifdef USE_UV\n vUv.y = (vUv.y + 3.0 - aRow) * 0.25;\n#endif')
        .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
  float fu = position.x / 3.2;
  float fph = uFlT - fu * 7.0 + aPh;
  objectNormal = normalize(vec3(-cos(fph) * 0.8 * fu * uFlAmp, 0.0, 1.0));`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
  float fa = (1.0 - uFlLift) * 1.25; // a calm flag hangs down the pole
  float fz = (sin(fph) * 0.32 + sin(fph * 2.3 + 1.7) * 0.08) * fu * uFlAmp;
  transformed = vec3(position.x * cos(fa) * (1.0 - 0.06 * fu * uFlAmp), position.y - position.x * sin(fa), fz);`);
    };
    mat.customProgramCacheKey = () => 'pw-flag';
    const flag = new T.InstancedMesh(fg, mat, n);
    const m4 = new T.Matrix4(), q4 = new T.Quaternion(), v3 = new T.Vector3(), s3 = new T.Vector3(1, 1, 1), up = new T.Vector3(0, 1, 0);
    pts.forEach((p, i) => {
      m4.compose(v3.set(p.x, p.y + H / 2, p.z), q4.identity(), s3); pole.setMatrixAt(i, m4);
      q4.setFromAxisAngle(up, -w.dir + Math.sin(i * 2.3) * 0.08);
      m4.compose(v3.set(p.x, p.y + H - 1.0, p.z), q4, s3); flag.setMatrixAt(i, m4);
      row[i] = i % 4; ph[i] = i * 1.7;
    });
    fg.setAttribute('aRow', new T.InstancedBufferAttribute(row, 1));
    fg.setAttribute('aPh', new T.InstancedBufferAttribute(ph, 1));
    pole.frustumCulled = flag.frustumCulled = false;
    pole.castShadow = flag.castShadow = true;
    scene.add(pole); scene.add(flag);
    WD.flags = n;
  };

  if (V && V.build && T) {
    const baseBuild = V.build;
    V.build = function (race) {
      const out = baseBuild.apply(this, arguments);
      try { const scene = V.scene; if (scene && race && race.track) WD.buildFlags(scene, race); } catch (e) { console.warn('wind flags', e); }
      return out;
    };
  }

  let lastT = null;
  const baseFrame = UI.frame;
  UI.frame = function (dt, ts) {
    baseFrame.call(this, dt, ts);
    const r = this.race;
    if (!r || !r.track) { lastT = null; return; }
    try {
      const t = r.t || 0, d = lastT == null ? 0 : Math.max(0, Math.min(0.2, t - lastT)); lastT = t;
      const k = WD.speed(r) / 25;
      uLift.value += (PW.clamp(0.15 + k * 1.1, 0.15, 1) - uLift.value) * Math.min(1, d * 0.8);
      uF.value = 3 + k * 6; uAmp.value = PW.clamp(0.4 + k * 0.8, 0.4, 1.3);
      uT.value += Math.min(dt || 0.016, 0.1) * uF.value;
      if (WD.active(r)) { WD.call(r); WD.hud(r); } else WD.hud(null);
    } catch (e) { /* never break the frame loop */ }
  };
})(window.PW);
