// PITWALL — track evolution: the racing line rubbers in.
// A street circuit starts green and dusty: grip is down about 4% on the first laps and builds
// as the field lays rubber on the line, lap after lap. Permanent circuits start part rubbered
// and lose less (about 1.5%). Heavy rain washes the rubber away and the track goes green again
// once it dries. It slows the AI just as it costs you grip, so the whole field's lap times
// drop together through the race. You can see it: a dark groove builds along the racing
// line, heaviest in the braking zones. The weather panel shows how rubbered-in the line is, and
// the engineer calls it on the radio.
(function (PW) {
  if (!PW.Race) return;
  const TE = (PW.TrackEvo = { STREET_LOSS: 0.04, PERM_LOSS: 0.015, STREET_LAPS: 14, PERM_LAPS: 22, AI_K: 0.45 });
  const street = (race) => (PW.StreetCity ? PW.StreetCity.isStreet(race.def) : /street/i.test(race.def.place || ''));
  TE.active = (race) => !race.cfg.timeTrial && !race.cfg.mp && !(PW.Settings && PW.Settings.get('trackEvo') === false);
  TE.init = (race) => {
    if (race.evo != null) return;
    const st = street(race);
    race.evoStreet = st;
    race.evo = TE.active(race) ? (st ? 0 : 0.35) : 1;
    race.evoSaid = {};
  };
  // grip lost to a green track right now (0 … STREET_LOSS), less on a wet track where rubber doesn't matter
  TE.loss = (race) => {
    TE.init(race);
    if (race.evo >= 1) return 0;
    return (race.evoStreet ? TE.STREET_LOSS : TE.PERM_LOSS) * (1 - race.evo) * (1 - PW.clamp(race.wx.w * 1.5, 0, 1));
  };
  TE.label = (race) => { if (!race || !TE.active(race)) return ''; TE.init(race); return ` · line ${Math.round(race.evo * 100)}% rubbered`; };

  const P = PW.Race.prototype;
  const baseLap = P.lapTime;
  P.lapTime = function (c) {
    const t = baseLap.apply(this, arguments);
    return c.manual ? t : t + this.R.refLap * TE.loss(this) * TE.AI_K;
  };
  const baseOnLap = P.onLap;
  P.onLap = function (c, n, tc) {
    const r = baseOnLap.apply(this, arguments);
    TE.init(this);
    if (!TE.active(this) || c.state === 'dnf') return r;
    if (this.wx.w < 0.3) {
      const was = this.evo, runners = Math.max(1, this.cars.filter((x) => x.state !== 'dnf').length);
      this.evo = Math.min(1, this.evo + 1 / (runners * (this.evoStreet ? TE.STREET_LAPS : TE.PERM_LAPS)));
      const S = this.evoSaid, me = this.player;
      if (me && !this.chequered) {
        if (was < 0.5 && this.evo >= 0.5 && !S.half) { S.half = true; this.say('Track\'s rubbering in. Grip is coming up, lap times will keep dropping.', 'player', me); }
        else if (was < 0.9 && this.evo >= 0.9 && !S.full) { S.full = true; this.say('The racing line is fully rubbered in now. Stay on it: off-line is still dusty.', 'player', me); }
      }
    }
    if (c === this.player && n === 1 && this.evo < 0.2 && !this.evoSaid.green) { this.evoSaid.green = true; this.say('Green track today: the street circuit is dusty, so grip will build every lap.', 'player', c); }
    return r;
  };
  const baseStep = P.step;
  P.step = function (dt) {
    const r = baseStep.apply(this, arguments);
    if (this.evo != null && this.evo > 0 && this.wx.rain > 0.25 && TE.active(this)) { // heavy rain washes the line clean in a few minutes
      const was = this.evo;
      this.evo = Math.max(0, this.evo - dt * this.wx.rain * 0.006);
      if (was >= 0.3 && this.evo < 0.3 && this.player && !this.evoSaid.wash) { this.evoSaid.wash = true; this.say('This rain is washing the rubber off the line. It\'ll be green again when it dries.', 'player', this.player); }
    }
    return r;
  };

  // ---- the rubbered line you can see: a dark groove along the racing line that deepens as
  // the track evolves, heaviest in the braking zones and through the apexes, gone in the wet ----
  const T = window.THREE, V = PW.View3D;
  if (T && V && V.build) {
    const lineMat = () => new T.ShaderMaterial({
      transparent: true, depthWrite: false, fog: true,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
      uniforms: T.UniformsUtils.merge([T.UniformsLib.fog, { uAmt: { value: 0 } }]),
      vertexShader: `attribute float aK; varying float vK; varying vec2 vUv;
        #include <fog_pars_vertex>
        void main(){ vK = aK; vUv = uv; vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
        }`,
      fragmentShader: `uniform float uAmt; varying float vK; varying vec2 vUv;
        #include <fog_pars_fragment>
        float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        void main(){
          float x = vUv.y;                                   // 0..1 across the groove
          float band = smoothstep(0.0, 0.25, x) * smoothstep(1.0, 0.75, x);
          float tracks = exp(-pow((x - 0.27) / 0.09, 2.0)) + exp(-pow((x - 0.73) / 0.09, 2.0)); // the two tyre tracks
          float streak = 0.75 + 0.25 * h(vec2(floor(vUv.x * 3.0), floor(x * 14.0)));
          float a = uAmt * (0.35 + 0.65 * vK) * (band * 0.55 + tracks * 0.6) * streak;
          gl_FragColor = vec4(0.015, 0.015, 0.018, clamp(a, 0.0, 0.6));
          #include <fog_fragment>
        }`,
    });
    TE.buildLine = function (scene, race) {
      TE.lineMesh = null;
      const tr = race.track, L = tr.L, P = V.P, E = V.E, lineLat = PW.Drive && PW.Drive.lineLat;
      if (!P || !lineLat) return;
      const pos = [], uv = [], ks = [], idx = [], HW = 1.25, step = 3;
      let j = 0;
      for (let s = 0; s <= L + 0.1; s += step) {
        const ll = lineLat(tr, s), a = P(s, ll - HW), b = P(s, ll + HW);
        // braking zones (speed falls over the next 60 m) and apexes take the most rubber
        const brake = PW.clamp((tr.speedAt(s) - tr.speedAt(s + 60)) / 18, 0, 1);
        const kap = Math.abs(tr.kap[Math.floor(PW.mod(s, L) / tr.ds) % tr.K]);
        const k = Math.max(brake, PW.clamp(kap * 90 - 0.2, 0, 1) * 0.7);
        pos.push(a.x, E(s, ll - HW) + 0.045, a.z, b.x, E(s, ll + HW) + 0.045, b.z);
        uv.push(s / 9, 0, s / 9, 1); ks.push(k, k);
        if (j > 0) { const i2 = 2 * j; idx.push(i2 - 2, i2 - 1, i2, i2 - 1, i2 + 1, i2); }
        j++;
      }
      // smooth the rubber weighting so it builds and fades along the road, not in steps
      for (let pass = 0; pass < 6; pass++) for (let i = 2; i < ks.length - 2; i += 2) { const v = (ks[i - 2] + ks[i] * 2 + ks[i + 2]) / 4; ks[i] = ks[i + 1] = v; }
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('aK', new T.Float32BufferAttribute(ks, 1));
      g.setIndex(idx);
      const m = new T.Mesh(g, lineMat()); m.frustumCulled = false; m.renderOrder = 1;
      scene.add(m); TE.lineMesh = m; TE.updateLine(race);
    };
    TE.updateLine = function (race) {
      const m = TE.lineMesh; if (!m || !race) return;
      TE.init(race);
      // time trial and online run on a rubbered-in track (evo is 1 there)
      const amt = race.evo * (1 - PW.clamp(race.wx.w * 1.6, 0, 1));
      m.material.uniforms.uAmt.value = amt;
      m.visible = amt > 0.01;
    };
    const baseBuild = V.build;
    V.build = function (race) {
      const out = baseBuild.apply(this, arguments);
      try { TE.buildLine(V.scene, race); } catch (e) { TE.lineMesh = null; }
      return out;
    };
    const UI = PW.UI;
    if (UI && UI.frame) {
      const baseFrame = UI.frame;
      UI.frame = function (dt, ts) { baseFrame.call(this, dt, ts); if (this.race && TE.lineMesh) try { TE.updateLine(this.race); } catch (e) { /* never break the frame loop */ } };
    }
  }

  // Driver mode: the same loss on your grip
  const D = PW.Drive;
  if (D) {
    const prev = D.gripFx;
    D.gripFx = function (race, c, s, lat) { return (prev ? prev(race, c, s, lat) : 1) * (c.manual ? 1 - TE.loss(race) : 1); };
  }
})(window.PW);
