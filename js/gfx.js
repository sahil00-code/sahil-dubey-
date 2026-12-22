// PITWALL — graphics toolkit: procedural textures, HDR sky, post-processing
// (bloom, ACES, grading, vignette, speed blur, grain), GPU particles, lens rain.
(function (PW) {
  const T = window.THREE;
  const G = (PW.Gfx = {});
  if (!T) return;
  const R = PW.rng(4242);
  G.rnd = R;

  // ---------- textures ----------
  G.tex = function (w, h, draw, opt = {}) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h, c);
    const t = new T.CanvasTexture(c);
    if (opt.srgb !== false) t.encoding = T.sRGBEncoding;
    if (opt.repeat !== false) t.wrapS = t.wrapT = T.RepeatWrapping;
    t.anisotropy = 8;
    t.canvas = c;
    return t;
  };

  // tileable fbm value noise -> Float32Array(size*size) in 0..1
  G.noise = function (size, cells, oct, seed) {
    const r = PW.rng(seed), out = new Float32Array(size * size);
    let amp = 1, tot = 0;
    for (let o = 0; o < oct; o++) {
      const n = cells << o, lat = new Float32Array(n * n);
      for (let i = 0; i < lat.length; i++) lat[i] = r();
      for (let y = 0; y < size; y++) {
        const fy = (y / size) * n, y0 = Math.floor(fy), ty = fy - y0, sy = ty * ty * (3 - 2 * ty);
        for (let x = 0; x < size; x++) {
          const fx = (x / size) * n, x0 = Math.floor(fx), tx = fx - x0, sx = tx * tx * (3 - 2 * tx);
          const a = lat[(y0 % n) * n + (x0 % n)], b = lat[(y0 % n) * n + ((x0 + 1) % n)];
          const c = lat[((y0 + 1) % n) * n + (x0 % n)], d = lat[((y0 + 1) % n) * n + ((x0 + 1) % n)];
          out[y * size + x] += amp * (a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy);
        }
      }
      tot += amp; amp *= 0.5;
    }
    for (let i = 0; i < out.length; i++) out[i] /= tot;
    return out;
  };

  function fromHeight(size, h, strength) { // normal map canvas texture from a height field
    return G.tex(size, size, (g) => {
      const img = g.createImageData(size, size), d = img.data;
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const l = h[y * size + ((x - 1 + size) % size)], r = h[y * size + ((x + 1) % size)];
        const u = h[((y - 1 + size) % size) * size + x], dn = h[((y + 1) % size) * size + x];
        let nx = (l - r) * strength, ny = (u - dn) * strength, nz = 1;
        const len = Math.hypot(nx, ny, nz); nx /= len; ny /= len; nz /= len;
        const i = (y * size + x) * 4;
        d[i] = (nx * 0.5 + 0.5) * 255; d[i + 1] = (ny * 0.5 + 0.5) * 255; d[i + 2] = (nz * 0.5 + 0.5) * 255; d[i + 3] = 255;
      }
      g.putImageData(img, 0, 0);
    }, { srgb: false });
  }

  // asphalt: aggregate albedo + matching normal & roughness
  G.asphalt = function () {
    // real tarmac: dark binder with fine stone chips, broad patches of wear and repair, no bright speckle
    const S = 1024, n = G.noise(S, 8, 5, 11), big = G.noise(S, 2, 3, 41), h = new Float32Array(S * S);
    for (let i = 0; i < h.length; i++) h[i] = n[i] * 0.35 + R() * 0.45 + (R() < 0.05 ? 0.35 : 0);
    const map = G.tex(S, S, (g) => {
      const img = g.createImageData(S, S), d = img.data;
      for (let i = 0; i < S * S; i++) {
        const chip = R(), v = 40 + big[i] * 22 + n[i] * 12 + chip * 16 + (chip > 0.96 ? 22 : 0);
        d[i * 4] = v; d[i * 4 + 1] = v + 1; d[i * 4 + 2] = v + 4; d[i * 4 + 3] = 255;
      }
      g.putImageData(img, 0, 0);
    });
    const rough = G.tex(S, S, (g) => {
      const img = g.createImageData(S, S), d = img.data;
      for (let i = 0; i < S * S; i++) { const v = 170 + n[i] * 70; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; }
      g.putImageData(img, 0, 0);
    }, { srgb: false });
    return { map, normal: fromHeight(S, h, 1.6), rough };
  };

  G.grass = function (c1, c2, stripes = true) {
    const S = 512, n = G.noise(S, 6, 5, 23), h = new Float32Array(S * S);
    for (let i = 0; i < h.length; i++) h[i] = n[i] + R() * 0.35;
    const a = new T.Color(c1), b = new T.Color(c2);
    const map = G.tex(S, S, (g) => {
      const img = g.createImageData(S, S), d = img.data;
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const i = y * S + x, stripe = !stripes || Math.floor(y / (S / 8)) % 2 ? 1 : 0.86;
        const t = n[i] * 0.8 + R() * 0.2, c = a.clone().lerp(b, t);
        d[i * 4] = c.r * 255 * stripe; d[i * 4 + 1] = c.g * 255 * stripe; d[i * 4 + 2] = c.b * 255 * stripe; d[i * 4 + 3] = 255;
      }
      g.putImageData(img, 0, 0);
    });
    return { map, normal: fromHeight(S, h, 1.4) };
  };

  G.gravel = function () {
    const S = 256;
    return G.tex(S, S, (g) => {
      g.fillStyle = '#b9a98a'; g.fillRect(0, 0, S, S);
      for (let i = 0; i < 9000; i++) { const v = 140 + R() * 90; g.fillStyle = `rgb(${v},${v * 0.92},${v * 0.78})`; g.fillRect(R() * S, R() * S, 1 + R() * 2, 1 + R() * 2); }
    });
  };

  G.carbon = function () { // 2x2 twill carbon weave: tows alternate direction in diagonal steps, each with a sheen
    return G.tex(128, 128, (g) => {
      g.fillStyle = '#0c0d10'; g.fillRect(0, 0, 128, 128);
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
        const horiz = ((x - y) & 3) < 2, X = x * 8, Y = y * 8;
        const gr = horiz ? g.createLinearGradient(X, Y, X, Y + 8) : g.createLinearGradient(X, Y, X + 8, Y);
        gr.addColorStop(0, '#15171b'); gr.addColorStop(0.45, '#3a3e46'); gr.addColorStop(0.55, '#33363d'); gr.addColorStop(1, '#121417');
        g.fillStyle = gr; g.fillRect(X + 0.4, Y + 0.4, 7.2, 7.2);
      }
    });
  };


  G.soft = function (inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)') {
    return G.tex(64, 64, (g) => {
      const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      r.addColorStop(0, inner); r.addColorStop(1, outer);
      g.fillStyle = r; g.fillRect(0, 0, 64, 64);
    }, { repeat: false });
  };

  G.cloud = function () {
    return G.tex(256, 128, (g) => {
      for (let i = 0; i < 40; i++) {
        const x = 30 + R() * 196, y = 50 + R() * 40 - Math.abs(x - 128) * 0.15, r = 18 + R() * 30;
        const gr = g.createRadialGradient(x, y, 0, x, y, r);
        gr.addColorStop(0, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
      }
    }, { repeat: false });
  };

  // tileable fbm noise as a linear texture (cached): clouds in the sky, forest cover on the hills
  const noiseTexCache = {};
  G.noiseTex = function (size, cells, oct, seed) {
    const k = [size, cells, oct, seed].join(',');
    if (noiseTexCache[k]) return noiseTexCache[k];
    const n = G.noise(size, cells, oct, seed);
    return (noiseTexCache[k] = G.tex(size, size, (g) => {
      const img = g.createImageData(size, size), d = img.data;
      for (let i = 0; i < n.length; i++) { const v = n[i] * 255; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; }
      g.putImageData(img, 0, 0);
    }, { srgb: false }));
  };

  // ---------- sky ----------
  // gradient sky with a sun, stars at night, and a deck of procedural cumulus: clouds are projected on a
  // high flat layer, lit on the side facing the sun with darker bellies, silver edges near the sun and a
  // slow drift. Coverage rises with rain (cloudAmt 0 turns them off).
  G.skyMaterial = function (o) {
    return new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false, fog: false,
      uniforms: {
        top: { value: new T.Color(o.top) }, hor: { value: new T.Color(o.hor) }, ground: { value: new T.Color(o.ground) },
        sunDir: { value: new T.Vector3(...o.sunDir).normalize() }, sunCol: { value: new T.Color(o.sunCol) },
        sunSize: { value: o.sunSize || 0.0006 }, night: { value: o.night || 0 }, overcast: { value: 0 }, disc: { value: 1 },
        cloudMap: { value: G.noiseTex(256, 4, 6, 913) }, cloudAmt: { value: o.cloudAmt != null ? o.cloudAmt : 0.45 },
        cloudCol: { value: new T.Color(o.cloudCol != null ? o.cloudCol : 0xffffff) }, cloudT: { value: 0 },
      },
      vertexShader: 'varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p.xyww; }',
      fragmentShader: `
        uniform vec3 top, hor, ground, sunDir, sunCol, cloudCol; uniform float sunSize, night, overcast, disc, cloudAmt, cloudT; uniform sampler2D cloudMap; varying vec3 vDir;
        void main(){
          vec3 d = normalize(vDir); float e = d.y;
          vec3 sd3 = normalize(sunDir);
          vec3 col = mix(hor, top, pow(clamp(e, 0.0, 1.0), 0.42));
          col = mix(col, hor * 1.08 + vec3(0.02 * (1.0 - night)), exp(-max(e, 0.0) * 22.0) * 0.45); // pale haze band on the horizon
          col = mix(col, ground, smoothstep(0.0, -0.12, e));
          float sd = max(dot(d, sd3), 0.0);
          col += sunCol * (pow(sd, 6.0) * mix(0.22, 0.03, night) + pow(sd, 48.0) * mix(0.6, 0.25, night) * disc) * (1.0 - overcast * 0.8); // the moon's glow is small: night skies stay dark
          col += sunCol * smoothstep(1.0 - sunSize * 2.0, 1.0 - sunSize, sd) * 18.0 * (1.0 - overcast) * disc;
          if (night > 0.0) {
            vec3 p = floor(d * 420.0);
            float h = fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
            col += vec3(step(0.9982, h)) * night * smoothstep(0.02, 0.25, e) * (1.0 - overcast) * 2.0;
          }
          float amt = clamp(cloudAmt + overcast * 0.45, 0.0, 0.95);
          if (amt > 0.001 && e > 0.0) {
            vec2 uv = d.xz / (e + 0.06) * 0.16 + vec2(cloudT * 0.004, cloudT * 0.0015);
            float n = texture2D(cloudMap, uv).r * 0.62 + texture2D(cloudMap, uv * 2.9 + 0.31).r * 0.28 + texture2D(cloudMap, uv * 8.3 + 0.67).r * 0.1;
            vec2 toSun = normalize(sd3.xz + vec2(1e-4)) * 0.035;
            float ns = texture2D(cloudMap, uv + toSun).r * 0.62 + texture2D(cloudMap, (uv + toSun) * 2.9 + 0.31).r * 0.28;
            float th = 1.0 - amt;
            float cov = smoothstep(th, th + 0.13, n) * smoothstep(0.0, 0.16, e);
            float lit = clamp(0.62 + (n - ns) * 5.0, 0.25, 1.15); // thinner towards the sun: brighter
            float dens = smoothstep(th, th + 0.45, n);
            vec3 shade = mix(hor, top, 0.35) * 0.62 + vec3(0.04);
            vec3 cc = mix(shade, cloudCol * (0.85 + 0.3 * sunCol), lit * (1.0 - dens * 0.45));
            cc += sunCol * pow(sd, 10.0) * (1.0 - dens) * 0.9 * disc; // silver lining near the sun
            cc = mix(cc, hor, smoothstep(0.18, 0.0, e) * 0.55); // far clouds fade into the haze
            cc *= mix(1.0, 0.55, overcast);
            col = mix(col, cc, cov * mix(0.92, 0.35, night));
          }
          float l = dot(col, vec3(0.299, 0.587, 0.114));
          col = mix(col, vec3(l) * 0.75 + hor * 0.08, overcast * 0.8);
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <encodings_fragment>
        }`,
    });
  };

  // ---------- post-processing ----------
  const quadVS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  G.Post = class {
    constructor(renderer, msaa) {
      this.r = renderer;
      const gl2 = renderer.capabilities.isWebGL2;
      const type = gl2 || renderer.extensions.get('OES_texture_half_float') ? T.HalfFloatType : T.UnsignedByteType;
      const opt = { type, format: T.RGBAFormat, depthBuffer: true, stencilBuffer: true }; // stencil forces a 24-bit depth buffer: 16-bit lets the ground show through the road
      this.scene = gl2 && msaa ? new T.WebGLMultisampleRenderTarget(4, 4, opt) : new T.WebGLRenderTarget(4, 4, opt);
      if (this.scene.isWebGLMultisampleRenderTarget) this.scene.samples = msaa;
      const o2 = { type, format: T.RGBAFormat, depthBuffer: false };
      this.h1 = new T.WebGLRenderTarget(4, 4, o2); this.h2 = new T.WebGLRenderTarget(4, 4, o2);
      this.q1 = new T.WebGLRenderTarget(4, 4, o2); this.q2 = new T.WebGLRenderTarget(4, 4, o2);
      // depth of field (photo mode): packed depth pass + a wide half-res blur of the scene
      this.dRT = new T.WebGLRenderTarget(4, 4, { type: T.UnsignedByteType, format: T.RGBAFormat, depthBuffer: true, minFilter: T.NearestFilter, magFilter: T.NearestFilter });
      this.e1 = new T.WebGLRenderTarget(4, 4, o2); this.e2 = new T.WebGLRenderTarget(4, 4, o2);
      this.depthMat = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking });
      // sun shafts: bright sky near the sun, smeared radially towards it (occluders stay dark, so they cut the beams)
      this.r1 = new T.WebGLRenderTarget(4, 4, o2); this.r2 = new T.WebGLRenderTarget(4, 4, o2);
      this.raySrc = new T.ShaderMaterial({ uniforms: { t: { value: null }, sun: { value: new T.Vector2() }, asp: { value: 1 } }, vertexShader: quadVS,
        fragmentShader: `uniform sampler2D t; uniform vec2 sun; uniform float asp; varying vec2 vUv;
          void main(){ vec3 c = texture2D(t, vUv).rgb; float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
            vec2 d = vUv - sun; d.x *= asp; float fall = exp(-dot(d, d) * 7.0);
            gl_FragColor = vec4(min(c, vec3(6.0)) * smoothstep(0.55, 1.6, l) * fall, 1.0); }` });
      this.rays = new T.ShaderMaterial({ uniforms: { t: { value: null }, sun: { value: new T.Vector2() }, len: { value: 1 } }, vertexShader: quadVS,
        fragmentShader: `uniform sampler2D t; uniform vec2 sun; uniform float len; varying vec2 vUv;
          void main(){ vec2 d = (vUv - sun) * (len / 32.0); vec2 uv = vUv; vec3 c = vec3(0.0); float w = 1.0, sw = 0.0;
            for (int i = 0; i < 32; i++) { c += texture2D(t, uv).rgb * w; sw += w; w *= 0.955; uv -= d; }
            gl_FragColor = vec4(c / sw, 1.0); }` });
      this.cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      this.quad = new T.Mesh(new T.PlaneGeometry(2, 2));
      this.qs = new T.Scene(); this.qs.add(this.quad);
      this.bright = new T.ShaderMaterial({ uniforms: { t: { value: null }, th: { value: 1.0 } }, vertexShader: quadVS,
        fragmentShader: 'uniform sampler2D t; uniform float th; varying vec2 vUv; void main(){ vec3 c = texture2D(t, vUv).rgb; float l = dot(c, vec3(0.2126,0.7152,0.0722)); gl_FragColor = vec4(min(c * smoothstep(th, th + 0.6, l), vec3(40.0)), 1.0); }' });
      this.blur = new T.ShaderMaterial({ uniforms: { t: { value: null }, dir: { value: new T.Vector2() } }, vertexShader: quadVS,
        fragmentShader: `uniform sampler2D t; uniform vec2 dir; varying vec2 vUv;
          void main(){ vec3 c = texture2D(t, vUv).rgb * 0.227;
            c += (texture2D(t, vUv + dir * 1.385).rgb + texture2D(t, vUv - dir * 1.385).rgb) * 0.316;
            c += (texture2D(t, vUv + dir * 3.231).rgb + texture2D(t, vUv - dir * 3.231).rgb) * 0.070;
            gl_FragColor = vec4(c, 1.0); }` });
      this.comp = new T.ShaderMaterial({
        uniforms: { tScene: { value: null }, tB1: { value: null }, tB2: { value: null }, bloom: { value: 0.6 }, exposure: { value: 1 },
          vignette: { value: 0.35 }, grain: { value: 0.025 }, time: { value: 0 }, blur: { value: 0 }, sat: { value: 1.08 }, contrast: { value: 1.06 }, tint: { value: new T.Color(1, 1, 1) },
          tDepth: { value: null }, tDof: { value: null }, dof: { value: 0 }, focus: { value: 10 }, aperture: { value: 0.3 }, cNear: { value: 0.1 }, cFar: { value: 1000 },
          tRay: { value: null }, rays: { value: 0 }, heat: { value: 0 }, heatY: { value: 0.5 }, heatT: { value: 0 }, grade: { value: 0 }, warm: { value: 0 }, rayCol: { value: new T.Color(1, 0.95, 0.85) }, ca: { value: 0 }, sharp: { value: 0 }, texel: { value: new T.Vector2(1, 1) } },
        vertexShader: quadVS,
        fragmentShader: `
          #include <packing>
          uniform sampler2D tDepth, tDof; uniform float dof, focus, aperture, cNear, cFar;
          uniform sampler2D tRay; uniform float rays, ca, sharp, grade, warm, heat, heatY, heatT; uniform vec3 rayCol; uniform vec2 texel;
          uniform sampler2D tScene, tB1, tB2; uniform float bloom, exposure, vignette, grain, time, blur, sat, contrast; uniform vec3 tint; varying vec2 vUv;
          vec3 aces(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
          void main(){
            vec2 uv = vUv;
            if (heat > 0.0001) { // heat haze: hot air shimmering over the tarmac just below the horizon
              float below = heatY - uv.y, band = step(-0.01, below) * exp(-max(below, 0.0) * 18.0);
              float w = sin(uv.y * 820.0 + heatT * 6.5 + sin(uv.x * 55.0 + heatT * 1.7) * 1.6) + 0.5 * sin(uv.y * 1430.0 - heatT * 9.0 + uv.x * 31.0);
              uv += vec2(w * 0.0015, w * 0.0005) * heat * band;
            }
            vec3 c = texture2D(tScene, uv).rgb;
            if (ca > 0.0001) { // lens colour fringing, stronger towards the edges
              vec2 o = (uv - 0.5) * ca;
              c.r = texture2D(tScene, uv + o).r; c.b = texture2D(tScene, uv - o).b;
            }
            if (sharp > 0.001) { // unsharp mask, clamped so it never rings on hot highlights
              vec3 n = texture2D(tScene, uv + vec2(texel.x, 0.0)).rgb + texture2D(tScene, uv - vec2(texel.x, 0.0)).rgb
                     + texture2D(tScene, uv + vec2(0.0, texel.y)).rgb + texture2D(tScene, uv - vec2(0.0, texel.y)).rgb;
              c = max(c + clamp(c - n * 0.25, -0.12, 0.12) * sharp, 0.0);
            }
            if (blur > 0.001) {
              vec2 dv = uv - vec2(0.5, 0.55); float r = smoothstep(0.15, 0.75, length(dv));
              vec3 acc = c;
              for (int i = 1; i < 7; i++) acc += texture2D(tScene, uv - dv * blur * r * float(i) * 0.01).rgb;
              c = acc / 7.0;
            }
            if (dof > 0.001) {
              float vz = -perspectiveDepthToViewZ(unpackRGBAToDepth(texture2D(tDepth, uv)), cNear, cFar);
              float band = max(2.6, focus * 0.18); // keep the whole subject car sharp
              float coc = clamp((abs(vz - focus) - band) / max(1.0, focus * aperture), 0.0, 1.0);
              c = mix(c, texture2D(tDof, uv).rgb, smoothstep(0.05, 1.0, coc) * dof);
            }
            c += (texture2D(tB1, uv).rgb * 0.55 + texture2D(tB2, uv).rgb * 0.9) * bloom;
            if (rays > 0.001) c += texture2D(tRay, uv).rgb * rayCol * rays;
            c = aces(c * exposure);
            if (grade > 0.001) { // cinematic grade: a hint of cool in the shade, warm highlights, firm blacks, gentle S-curve (strong teal turned dark asphalt navy)
              float g0 = dot(c, vec3(0.2126, 0.7152, 0.0722)), sh = (1.0 - g0) * (1.0 - g0) * smoothstep(0.0, 0.1, g0), hi = g0 * g0; // the teal fades out towards black, so a night sky stays black
              c += (vec3(-0.01, 0.002, 0.014) * sh + vec3(0.05 + warm * 0.06, 0.018 + warm * 0.02, -0.04 - warm * 0.03) * hi) * grade;
              c = mix(c, smoothstep(vec3(0.02), vec3(1.0), c), 0.3 * grade);
              c = max(c, 0.0);
            }
            float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
            c = mix(vec3(l), c, sat);
            c = (c - 0.5) * contrast + 0.5;
            c *= tint;
            vec2 v = uv - 0.5; c *= 1.0 - vignette * dot(v, v) * 1.8;
            c = pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2));
            c += (fract(sin(dot(uv + fract(time), vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * grain;
            gl_FragColor = vec4(c, 1.0);
          }` });
    }
    setSize(w, h) {
      this.scene.setSize(w, h);
      const hw = Math.max(2, w >> 1), hh = Math.max(2, h >> 1), qw = Math.max(2, w >> 2), qh = Math.max(2, h >> 2);
      this.h1.setSize(hw, hh); this.h2.setSize(hw, hh); this.q1.setSize(qw, qh); this.q2.setSize(qw, qh);
      this.hs = [1 / hw, 1 / hh]; this.qsz = [1 / qw, 1 / qh];
      this.dRT.setSize(w, h); this.e1.setSize(hw, hh); this.e2.setSize(hw, hh);
      this.r1.setSize(hw, hh); this.r2.setSize(hw, hh);
      this.comp.uniforms.texel.value.set(1 / w, 1 / h); this.asp = w / h;
    }
    pass(mat, target) { this.quad.material = mat; this.r.setRenderTarget(target); this.r.render(this.qs, this.cam); }
    render(scene, camera, p) {
      const r = this.r;
      r.setRenderTarget(this.scene); r.render(scene, camera);
      this.bright.uniforms.t.value = this.scene.texture; this.bright.uniforms.th.value = p.threshold || 1.0;
      this.pass(this.bright, this.h1);
      const B = this.blur.uniforms;
      B.t.value = this.h1.texture; B.dir.value.set(this.hs[0], 0); this.pass(this.blur, this.h2);
      B.t.value = this.h2.texture; B.dir.value.set(0, this.hs[1]); this.pass(this.blur, this.h1);
      B.t.value = this.h1.texture; B.dir.value.set(this.qsz[0] * 1.5, 0); this.pass(this.blur, this.q1);
      B.t.value = this.q1.texture; B.dir.value.set(0, this.qsz[1] * 1.5); this.pass(this.blur, this.q2);
      B.t.value = this.q2.texture; B.dir.value.set(this.qsz[0] * 3, 0); this.pass(this.blur, this.q1);
      B.t.value = this.q1.texture; B.dir.value.set(0, this.qsz[1] * 3); this.pass(this.blur, this.q2);
      const U = this.comp.uniforms;
      U.dof.value = 0;
      if (p.dof) { // depth pass with sky/particles hidden, then blur the sharp scene wide
        const hide = (p.hide || []).filter(Boolean); hide.forEach((o) => { o.userData.v = o.visible; o.visible = false; });
        const oc = r.getClearColor(new T.Color()), oa = r.getClearAlpha(), au = r.shadowMap.autoUpdate;
        r.shadowMap.autoUpdate = false; scene.overrideMaterial = this.depthMat; r.setClearColor(0xffffff, 1);
        r.setRenderTarget(this.dRT); r.render(scene, camera);
        scene.overrideMaterial = null; r.setClearColor(oc, oa); r.shadowMap.autoUpdate = au;
        hide.forEach((o) => (o.visible = o.userData.v));
        B.t.value = this.scene.texture; B.dir.value.set(this.hs[0] * 2, 0); this.pass(this.blur, this.e1);
        B.t.value = this.e1.texture; B.dir.value.set(0, this.hs[1] * 2); this.pass(this.blur, this.e2);
        B.t.value = this.e2.texture; B.dir.value.set(this.hs[0] * 4.5, 0); this.pass(this.blur, this.e1);
        B.t.value = this.e1.texture; B.dir.value.set(0, this.hs[1] * 4.5); this.pass(this.blur, this.e2);
        Object.assign(U.tDepth, { value: this.dRT.texture }); U.tDof.value = this.e2.texture;
        U.dof.value = p.dof; U.focus.value = p.focus; U.aperture.value = p.aperture; U.cNear.value = camera.near; U.cFar.value = camera.far;
      }
      U.rays.value = 0;
      if (p.rays > 0.001 && p.sun) { // two radial passes = 64 taps of smear for little cost
        const R = this.raySrc.uniforms; R.t.value = this.scene.texture; R.sun.value.copy(p.sun); R.asp.value = this.asp || 1;
        this.pass(this.raySrc, this.r1);
        const Y = this.rays.uniforms; Y.sun.value.copy(p.sun);
        Y.t.value = this.r1.texture; Y.len.value = 0.85; this.pass(this.rays, this.r2);
        Y.t.value = this.r2.texture; Y.len.value = 0.3; this.pass(this.rays, this.r1);
        U.tRay.value = this.r1.texture; U.rays.value = p.rays;
        if (p.rayCol) U.rayCol.value.copy(p.rayCol);
      }
      U.heat.value = p.heat || 0; if (p.heatY != null) U.heatY.value = p.heatY; U.heatT.value = (performance.now() / 1000) % 1000;
      U.ca.value = p.ca || 0; U.sharp.value = p.sharp || 0; U.grade.value = p.grade || 0; U.warm.value = p.warm || 0;
      U.tScene.value = this.scene.texture; U.tB1.value = this.h1.texture; U.tB2.value = this.q2.texture;
      for (const k of ['bloom', 'exposure', 'vignette', 'grain', 'blur', 'sat', 'contrast']) if (p[k] != null) U[k].value = p[k];
      if (p.tint) U.tint.value.copy(p.tint);
      U.time.value = (U.time.value + 0.013) % 1;
      this.pass(this.comp, null);
    }
    dispose() { [this.scene, this.h1, this.h2, this.q1, this.q2, this.dRT, this.e1, this.e2, this.r1, this.r2].forEach((t) => t.dispose()); }
  };

  // ---------- spark streaks: line segments stretched along their velocity ----------
  // Each spark is drawn from where it is back along its motion, so fast sparks read
  // as long bright streaks (like a camera shutter) and fade from white-yellow to red.
  G.Streaks = class {
    constructor(n, hdr) {
      this.n = n; this.i = 0; this.hdr = hdr;
      this.p = new Float32Array(n * 3); this.v = new Float32Array(n * 3); this.life = new Float32Array(n); this.life0 = new Float32Array(n);
      // each spark is a camera-facing quad from its head back along its motion (a shutter streak)
      this.pos = new Float32Array(n * 12); this.col = new Float32Array(n * 12);
      const idx = new Uint32Array(n * 6);
      for (let i = 0; i < n; i++) { const a = i * 4, o = i * 6; idx[o] = a; idx[o + 1] = a + 1; idx[o + 2] = a + 2; idx[o + 3] = a + 2; idx[o + 4] = a + 1; idx[o + 5] = a + 3; }
      const g = (this.geo = new T.BufferGeometry());
      g.setAttribute('position', new T.BufferAttribute(this.pos, 3));
      g.setAttribute('color', new T.BufferAttribute(this.col, 3));
      g.setIndex(new T.BufferAttribute(idx, 1));
      this.mat = new T.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, fog: false });
      this.lines = new T.Mesh(g, this.mat); this.lines.frustumCulled = false;
      this.alive = 0; this.cam = new T.Vector3();
    }
    emit(x, y, z, vx, vy, vz, life) {
      const i = this.i, j = i * 3; this.i = (this.i + 1) % this.n;
      this.p[j] = x; this.p[j + 1] = y; this.p[j + 2] = z; this.v[j] = vx; this.v[j + 1] = vy; this.v[j + 2] = vz;
      this.life[i] = this.life0[i] = life; this.alive = Math.max(this.alive, life);
    }
    update(dt, camPos) {
      if (this.alive <= 0) return;
      this.alive -= dt;
      if (camPos) this.cam.copy(camPos);
      const P = this.p, V = this.v, C = this.cam, k = Math.pow(0.9, dt * 60), hot = this.hdr ? 4.2 : 1.2;
      for (let i = 0; i < this.n; i++) {
        const j = i * 3, o = i * 12;
        if (this.life[i] <= 0) { for (let q = 1; q < 12; q += 3) this.pos[o + q] = -999; continue; }
        this.life[i] -= dt;
        V[j] *= k; V[j + 2] *= k; V[j + 1] = V[j + 1] * k - 9.8 * dt;
        P[j] += V[j] * dt; P[j + 1] += V[j + 1] * dt; P[j + 2] += V[j + 2] * dt;
        if (P[j + 1] < 0.02 && V[j + 1] < 0) { P[j + 1] = 0.02; V[j + 1] *= -0.35; V[j] *= 0.7; V[j + 2] *= 0.7; } // skip off the tarmac
        const t = Math.max(0, this.life[i] / this.life0[i]), tail = 0.022 + 0.02 * t;
        const ax = P[j], ay = P[j + 1], az = P[j + 2], bx = ax - V[j] * tail, by = ay - V[j + 1] * tail, bz = az - V[j + 2] * tail;
        // width perpendicular to both the streak and the view direction
        const dx = ax - bx, dy = ay - by, dz = az - bz, ex = ax - C.x, ey = ay - C.y, ez = az - C.z;
        let sx = dy * ez - dz * ey, sy = dz * ex - dx * ez, sz = dx * ey - dy * ex;
        const sl = Math.hypot(sx, sy, sz) || 1, w = Math.max(0.012 + 0.02 * t, Math.hypot(ex, ey, ez) * 0.0019) / sl; // never thinner than ~2 px
        sx *= w; sy *= w; sz *= w;
        const p = this.pos;
        p[o] = ax + sx; p[o + 1] = ay + sy; p[o + 2] = az + sz; p[o + 3] = ax - sx; p[o + 4] = ay - sy; p[o + 5] = az - sz;
        p[o + 6] = bx + sx * 0.4; p[o + 7] = by + sy * 0.4; p[o + 8] = bz + sz * 0.4; p[o + 9] = bx - sx * 0.4; p[o + 10] = by - sy * 0.4; p[o + 11] = bz - sz * 0.4;
        // white-hot head → yellow → orange → dull red; the tail fades out
        const r = hot * (0.6 + 0.4 * t), gg = hot * (0.15 + 0.75 * t * t), b = hot * 0.35 * t * t * t, c = this.col;
        c[o] = c[o + 3] = r; c[o + 1] = c[o + 4] = gg; c[o + 2] = c[o + 5] = b;
        c[o + 6] = c[o + 9] = r * 0.2; c[o + 7] = c[o + 10] = gg * 0.08; c[o + 8] = c[o + 11] = 0;
      }
      this.geo.attributes.position.needsUpdate = this.geo.attributes.color.needsUpdate = true;
    }
  };

  // ---------- car grime ----------
  // Dirt that builds up on the paint during a race: dusty, matt and brownish low down
  // and on the undersides, blotchy rather than even. One shared level for every car
  // (G.GRIME.uGrime, 0 = clean), measured from the ground under the cars (uGroundY).
  G.GRIME = { uGrime: { value: 0 }, uGroundY: { value: 0 } };
  G.grime = function (m) {
    if (!m || (m.onBeforeCompile && m.onBeforeCompile.grime)) return m; // clone() keeps userData but drops the hook, so mark the hook
    const prev = m.onBeforeCompile && m.onBeforeCompile !== T.Material.prototype.onBeforeCompile ? m.onBeforeCompile : null;
    m.onBeforeCompile = function (sh, r) {
      if (prev) prev.call(this, sh, r);
      sh.uniforms.uGrime = G.GRIME.uGrime; sh.uniforms.uGroundY = G.GRIME.uGroundY;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGrW; varying vec3 vGrN;')
        .replace('#include <project_vertex>', `#include <project_vertex>
  vec4 grW = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    grW = instanceMatrix * grW;
  #endif
  grW = modelMatrix * grW; vGrW = grW.xyz; vGrN = normalize(mat3(modelMatrix) * objectNormal);`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uGrime; uniform float uGroundY; varying vec3 vGrW; varying vec3 vGrN;')
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
  float grH = vGrW.y - uGroundY;
  float grB = 0.5 + 0.5 * sin(vGrW.x * 7.3 + sin(vGrW.z * 5.1) * 2.0) * sin(vGrW.z * 6.7 + vGrW.y * 9.0);
  float grime = uGrime * (1.0 - smoothstep(0.05, 0.6, grH)) * (0.5 + 0.5 * grB) + uGrime * (0.04 + 0.3 * max(0.0, -vGrN.y));
  grime = clamp(grime, 0.0, 1.0);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.07, 0.06, 0.05), grime * 0.85);
  roughnessFactor = mix(roughnessFactor, 0.75, grime * 0.8);`)
        .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
  #ifdef CLEARCOAT
    material.clearcoat *= 1.0 - grime * 0.85;
  #endif`);
    };
    m.onBeforeCompile.grime = true;
    const key = m.customProgramCacheKey && m.customProgramCacheKey !== T.Material.prototype.customProgramCacheKey ? m.customProgramCacheKey.bind(m) : null;
    m.customProgramCacheKey = () => (key ? key() : m.onBeforeCompile.toString()) + '|grime';
    return m;
  };

  // ---------- particles ----------
  G.Particles = class {
    constructor(n, additive, map) {
      this.n = n; this.i = 0;
      this.pos = new Float32Array(n * 3); this.vel = new Float32Array(n * 3);
      this.col = new Float32Array(n * 3); this.alpha = new Float32Array(n); this.size = new Float32Array(n);
      this.life = new Float32Array(n); this.life0 = new Float32Array(n); this.a0 = new Float32Array(n);
      this.grow = new Float32Array(n); this.drag = new Float32Array(n); this.grav = new Float32Array(n);
      const g = (this.geo = new T.BufferGeometry());
      g.setAttribute('position', new T.BufferAttribute(this.pos, 3));
      g.setAttribute('pcolor', new T.BufferAttribute(this.col, 3));
      g.setAttribute('alpha', new T.BufferAttribute(this.alpha, 1));
      g.setAttribute('psize', new T.BufferAttribute(this.size, 1));
      this.mat = new T.ShaderMaterial({
        transparent: true, depthWrite: false, blending: additive ? T.AdditiveBlending : T.NormalBlending,
        uniforms: { map: { value: map }, scale: { value: 400 } },
        vertexShader: `attribute float alpha; attribute float psize; attribute vec3 pcolor; uniform float scale; varying float vA; varying vec3 vC;
          void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = min(psize * scale / max(0.1, -mv.z), 900.0); gl_Position = projectionMatrix * mv; vA = alpha; vC = pcolor; }`,
        fragmentShader: `uniform sampler2D map; varying float vA; varying vec3 vC;
          void main(){ vec4 t = texture2D(map, gl_PointCoord); if (vA * t.a < 0.004) discard; gl_FragColor = vec4(vC * t.rgb, t.a * vA); }`,
      });
      this.points = new T.Points(g, this.mat);
      this.points.frustumCulled = false;
    }
    emit(x, y, z, vx, vy, vz, life, size, grow, a, r, gc, b, drag = 0.9, grav = 0) {
      const i = this.i; this.i = (this.i + 1) % this.n;
      this.pos.set([x, y, z], i * 3); this.vel.set([vx, vy, vz], i * 3); this.col.set([r, gc, b], i * 3);
      this.life[i] = this.life0[i] = life; this.size[i] = size; this.grow[i] = grow; this.a0[i] = a; this.drag[i] = drag; this.grav[i] = grav;
    }
    update(dt) {
      for (let i = 0; i < this.n; i++) {
        if (this.life[i] <= 0) { this.alpha[i] = 0; continue; }
        this.life[i] -= dt;
        const k = Math.pow(this.drag[i], dt * 60), j = i * 3;
        this.vel[j] *= k; this.vel[j + 1] = this.vel[j + 1] * k - this.grav[i] * dt; this.vel[j + 2] *= k;
        this.pos[j] += this.vel[j] * dt; this.pos[j + 1] += this.vel[j + 1] * dt; this.pos[j + 2] += this.vel[j + 2] * dt;
        this.size[i] += this.grow[i] * dt;
        const t = this.life[i] / this.life0[i];
        this.alpha[i] = this.a0[i] * Math.min(1, t * 2.5) * Math.min(1, (1 - t) * 8 + 0.2);
      }
      const a = this.geo.attributes;
      a.position.needsUpdate = a.alpha.needsUpdate = a.psize.needsUpdate = a.pcolor.needsUpdate = true;
    }
  };

  // ---------- rain on the lens ----------
  G.Lens = class {
    constructor(canvas) { this.c = canvas; this.g = canvas.getContext('2d'); this.drops = []; this.on = false; }
    update(dt, rain, speed, active) {
      const c = this.c, g = this.g, w = c.clientWidth, h = c.clientHeight, d = Math.min(2, window.devicePixelRatio || 1);
      if (!w) return;
      if (c.width !== Math.round(w * d)) { c.width = Math.round(w * d); c.height = Math.round(h * d); }
      g.setTransform(d, 0, 0, d, 0, 0);
      if (!active || rain < 0.04) {
        if (this.on) { g.clearRect(0, 0, w, h); this.on = false; this.drops.length = 0; }
        return;
      }
      this.on = true;
      const spawn = rain * 40 * dt;
      for (let i = 0; i < spawn + (Math.random() < spawn % 1 ? 1 : 0); i++) {
        this.drops.push({ x: Math.random() * w, y: Math.random() * h, r: 2 + Math.random() * 7 * (0.4 + rain), life: 1.5 + Math.random() * 3, vy: 0 });
      }
      if (this.drops.length > 140) this.drops.splice(0, this.drops.length - 140);
      g.clearRect(0, 0, w, h);
      const fast = speed > 30;
      for (const p of this.drops) {
        p.life -= dt;
        if (fast) { // airflow pushes droplets up and outwards
          p.vy -= speed * 0.6 * dt; p.y += p.vy * dt; p.x += (p.x - w / 2) * 0.6 * dt;
        } else if (p.r > 5) p.y += 12 * dt;
        const a = Math.min(1, p.life);
        const gr = g.createRadialGradient(p.x - p.r * 0.3, p.y - p.r * 0.3, 0, p.x, p.y, p.r);
        gr.addColorStop(0, `rgba(255,255,255,${0.32 * a})`); gr.addColorStop(0.6, `rgba(180,200,220,${0.10 * a})`); gr.addColorStop(1, `rgba(40,50,60,${0.28 * a})`);
        g.fillStyle = gr;
        g.beginPath();
        if (fast && p.vy < -40) g.ellipse(p.x, p.y, p.r * 0.6, p.r * 1.8, 0, 0, 7); else g.arc(p.x, p.y, p.r, 0, 7);
        g.fill();
      }
      this.drops = this.drops.filter((p) => p.life > 0 && p.y > -20);
    }
  };
})(window.PW);
