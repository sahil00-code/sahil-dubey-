// PITWALL — custom liveries. Paint your own car: three colours, a pattern,
// the paint finish, the name on the bodywork, your number and helmet colour,
// previewed live on the garage turntable. Used for your car in every mode and
// shared with the other players in online races.
(function (PW) {
  const UI = PW.UI, $ = (id) => document.getElementById(id);
  const KEY = 'pitwall.livery.v1';
  const HEX = /^#[0-9a-f]{6}$/i;
  const PATTERNS = [['classic', 'Classic'], ['stripes', 'Racing stripes'], ['split', 'Two-tone'], ['fade', 'Fade'], ['chevron', 'Chevrons'], ['halftone', 'Halftone'], ['waves', 'Waves']];
  const FINISHES = [['gloss', 'Gloss'], ['matte', 'Matte'], ['metallic', 'Metallic']];
  const SWATCHES = ['#e10600', '#ff2a1f', '#ff7a1a', '#ffd400', '#a3e635', '#2ecc71', '#19d3c5', '#3b8bff', '#1b3fb0', '#b06bff', '#ff5fa2', '#f4f4f4', '#a7b0bd', '#4a4f5a', '#15171c', '#c9a14a'];
  const PRESETS = [
    { label: 'Rosso', base: '#d40000', accent: '#15171c', stripe: '#ffd400', pattern: 'classic', finish: 'gloss', helmet: '#ffd400' },
    { label: 'Papaya', base: '#ff7a1a', accent: '#1b3fb0', stripe: '#15171c', pattern: 'split', finish: 'gloss', helmet: '#ff7a1a' },
    { label: 'Silver arrow', base: '#a7b0bd', accent: '#15171c', stripe: '#19d3c5', pattern: 'fade', finish: 'metallic', helmet: '#f4f4f4' },
    { label: 'Midnight', base: '#1b3fb0', accent: '#e10600', stripe: '#ffd400', pattern: 'chevron', finish: 'matte', helmet: '#1b3fb0' },
    { label: 'Racing green', base: '#0f5a3a', accent: '#c9a14a', stripe: '#f4f4f4', pattern: 'stripes', finish: 'gloss', helmet: '#c9a14a' },
    { label: 'Stealth', base: '#15171c', accent: '#4a4f5a', stripe: '#ff2a1f', pattern: 'halftone', finish: 'matte', helmet: '#15171c' },
    { label: 'Gulf', base: '#7fc8e8', accent: '#ff7a1a', stripe: '#ff7a1a', pattern: 'stripes', finish: 'gloss', helmet: '#7fc8e8' },
    { label: 'Neon', base: '#b06bff', accent: '#15171c', stripe: '#a3e635', pattern: 'waves', finish: 'metallic', helmet: '#a3e635' },
  ];
  const DEFAULT = { on: true, base: '#e10600', accent: '#15171c', stripe: '#f4f4f4', pattern: 'stripes', finish: 'gloss', name: 'PITWALL', num: 27, helmet: '#f4f4f4' };

  // anything that comes from storage or another player goes through here
  const sanitize = (o) => {
    if (!o || typeof o !== 'object') return null;
    const col = (v, d) => (typeof v === 'string' && HEX.test(v) ? v.toLowerCase() : d);
    const n = Math.round(+o.num);
    return {
      base: col(o.base, DEFAULT.base), accent: col(o.accent, DEFAULT.accent), stripe: col(o.stripe, DEFAULT.stripe), helmet: col(o.helmet, DEFAULT.helmet),
      pattern: PATTERNS.some(([k]) => k === o.pattern) ? o.pattern : 'classic', finish: FINISHES.some(([k]) => k === o.finish) ? o.finish : 'gloss',
      name: String(o.name || '').toUpperCase().replace(/[^A-Z0-9 .&-]/g, '').trim().slice(0, 12), num: Number.isFinite(n) ? PW.clamp(n, 0, 99) : 27,
    };
  };
  const LV = (PW.Livery = { sanitize, PATTERNS });
  LV.load = function () {
    if (LV.data) return LV.data;
    let d = null; try { d = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { /* storage blocked */ }
    LV.data = d ? { on: d.on !== false, ...sanitize(d) } : null;
    return LV.data;
  };
  LV.save = function () { try { localStorage.setItem(KEY, JSON.stringify(LV.data)); } catch (e) { /* session only */ } };
  // the livery to put on your car, or null for your team's colours
  LV.active = function () { const d = LV.load(); return d && d.on ? sanitize(d) : null; };

  // ---------------------------------------------------------------- editor
  UI.buildLivery = function () {
    const el = document.createElement('div');
    el.className = 'lv hidden'; el.id = 'liveryScreen';
    el.innerHTML = `<header class="opts-top lv-top"><button class="opts-back" id="lvBack" aria-label="Back">‹</button><div class="opts-title"><span>🎨</span>LIVERY</div></header>
      <aside class="lv-panel" id="lvPanel"></aside>`;
    document.body.appendChild(el);
    $('lvBack').onclick = () => this.closeLivery();
    const chip = document.createElement('button');
    chip.className = 'ms-chip'; chip.id = 'msLivery'; chip.textContent = '🎨 CUSTOMIZE LIVERY';
    chip.onclick = () => this.openLivery();
    document.querySelector('.ms-cr').prepend(chip);
  };
  UI.openLivery = function () {
    const fresh = !LV.load();
    if (fresh) LV.data = { ...DEFAULT, name: this.defaultSponsor() };
    this.lvTab = this.lvTab || 'paint';
    if (fresh) this.liveryChanged(false, true); // show the starting livery on the turntable straight away
    $('menuScreen').classList.add('hidden');
    $('liveryScreen').classList.remove('hidden');
    this.renderLivery();
  };
  UI.closeLivery = function () {
    LV.save();
    $('liveryScreen').classList.add('hidden');
    $('menuScreen').classList.remove('hidden');
    PW.Audio.beep(700, 0.06, 0.05);
  };
  UI.defaultSponsor = function () {
    const c = PW.Career && PW.Career.load();
    return c ? c.driver.code : 'PITWALL';
  };

  UI.renderLivery = function () {
    const d = LV.data, tab = this.lvTab;
    const sw = (k) => `<div class="lv-sw" data-k="${k}">${SWATCHES.map((c) => `<button style="--s:${c}" data-c="${c}" class="${d[k] === c ? 'on' : ''}" aria-label="${c}"></button>`).join('')}<label class="lv-pick" title="Any colour"><input type="color" data-k="${k}" value="${d[k]}"><span>+</span></label></div>`;
    const careerNum = PW.Career && PW.Career.load();
    $('lvPanel').innerHTML = `
      <div class="lv-on"><span>Use my livery</span><button class="o-tog ${d.on ? 'on' : ''}" id="lvOn" aria-pressed="${d.on}"><i></i></button></div>
      <p class="muted lv-note">${d.on ? 'Your car wears this livery in every race, and other players see it online.' : 'Off: your car uses your team\'s colours.'}</p>
      <div class="cs-tabs lv-tabs">${[['paint', '🎨 Paint'], ['pattern', '◢ Pattern'], ['details', '✎ Details'], ['presets', '★ Presets']].map(([k, n]) => `<button data-t="${k}" class="${k === tab ? 'on' : ''}"><span>${n}</span></button>`).join('')}</div>
      <div class="lv-body ${d.on ? '' : 'off'}">
      ${tab === 'paint' ? `<h4>Main colour</h4>${sw('base')}<h4>Accent colour</h4>${sw('accent')}<h4>Pattern colour</h4>${sw('stripe')}
        <h4>Finish</h4><div class="seg" id="lvFinish">${FINISHES.map(([k, n]) => `<button data-v="${k}" class="${d.finish === k ? 'on' : ''}">${n}</button>`).join('')}</div>` : ''}
      ${tab === 'pattern' ? `<div class="lv-pats" id="lvPats">${PATTERNS.map(([k, n]) => `<button data-v="${k}" class="${d.pattern === k ? 'on' : ''}"><canvas width="120" height="44" data-p="${k}"></canvas><span>${n}</span></button>`).join('')}</div>` : ''}
      ${tab === 'details' ? `<label class="cr-f"><span>Name on the car</span><input id="lvName" maxlength="12" value="${d.name}" placeholder="Leave empty for none" autocomplete="off"></label>
        <label class="cr-f"><span>Race number${careerNum ? ' (your career uses #' + careerNum.data.driver.num + ')' : ''}</span><input id="lvNum" type="number" min="0" max="99" value="${d.num}"></label>
        <h4>Helmet</h4>${sw('helmet')}` : ''}
      ${tab === 'presets' ? `<div class="lv-pre" id="lvPre">${PRESETS.map((p, i) => `<button data-i="${i}" style="--a:${p.base};--b:${p.accent};--c:${p.stripe}"><i></i><span>${p.label}</span></button>`).join('')}</div>` : ''}
      </div>
      <div class="lv-foot"><button class="ghost small" id="lvRandom">🎲 Random</button><button class="opts-continue" id="lvDone">DONE</button></div>`;
    const P = $('lvPanel'), set = (k, v) => { d[k] = v; this.liveryChanged(); };
    $('lvOn').onclick = () => { d.on = !d.on; this.liveryChanged(true); };
    P.querySelectorAll('.lv-tabs button').forEach((b) => (b.onclick = () => { this.lvTab = b.dataset.t; this.renderLivery(); }));
    P.querySelectorAll('.lv-sw').forEach((row) => row.querySelectorAll('button').forEach((b) => (b.onclick = () => set(row.dataset.k, b.dataset.c))));
    P.querySelectorAll('input[type=color]').forEach((inp) => (inp.onchange = () => set(inp.dataset.k, inp.value.toLowerCase())));
    P.querySelectorAll('#lvFinish button').forEach((b) => (b.onclick = () => set('finish', b.dataset.v)));
    P.querySelectorAll('#lvPats button').forEach((b) => (b.onclick = () => set('pattern', b.dataset.v)));
    P.querySelectorAll('#lvPre button').forEach((b) => (b.onclick = () => { const p = PRESETS[+b.dataset.i]; Object.assign(d, { base: p.base, accent: p.accent, stripe: p.stripe, pattern: p.pattern, finish: p.finish, helmet: p.helmet }); this.liveryChanged(); }));
    if ($('lvName')) $('lvName').oninput = (e) => { const v = sanitize({ ...d, name: e.target.value }).name; d.name = v; this.liveryChanged(false, true); };
    if ($('lvNum')) $('lvNum').onchange = (e) => { d.num = sanitize({ ...d, num: e.target.value }).num; e.target.value = d.num; this.liveryChanged(false, true); };
    $('lvRandom').onclick = () => {
      const pick = (a) => a[Math.floor(Math.random() * a.length)];
      const base = pick(SWATCHES); let accent = pick(SWATCHES); while (accent === base) accent = pick(SWATCHES);
      Object.assign(d, { base, accent, stripe: pick(SWATCHES.filter((c) => c !== base)), pattern: pick(PATTERNS)[0], finish: pick(FINISHES)[0], helmet: pick(SWATCHES) });
      this.liveryChanged();
    };
    $('lvDone').onclick = () => this.closeLivery();
    P.querySelectorAll('canvas[data-p]').forEach((cv) => this.drawPatternThumb(cv, cv.dataset.p));
  };

  // little side-on swatch of each pattern in the current colours
  UI.drawPatternThumb = function (cv, pat) {
    const g = cv.getContext('2d'), d = LV.data, w = cv.width, h = cv.height;
    g.fillStyle = d.base; g.fillRect(0, 0, w, h);
    g.fillStyle = d.stripe; g.strokeStyle = d.stripe;
    if (pat === 'stripes') { g.fillRect(0, 14, w, 5); g.fillRect(0, 24, w, 5); }
    else if (pat === 'split') g.fillRect(0, h / 2, w, h / 2);
    else if (pat === 'fade') { const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, d.stripe); gr.addColorStop(0.6, d.stripe + '00'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }
    else if (pat === 'chevron') for (let x = 8; x < w; x += 22) { g.beginPath(); g.moveTo(x, 8); g.lineTo(x + 12, h / 2); g.lineTo(x, h - 8); g.lineTo(x - 6, h - 8); g.lineTo(x + 6, h / 2); g.lineTo(x - 6, 8); g.fill(); }
    else if (pat === 'halftone') for (let x = 3; x < w; x += 7) for (let y = 4; y < h; y += 7) { const r = Math.max(0, (1 - x / w) * 3.4); g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
    else if (pat === 'waves') { g.lineWidth = 4; for (const o of [14, 30]) { g.beginPath(); for (let x = 0; x <= w; x += 3) { const y = o + 5 * Math.sin(x / 7); x ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); } }
    else { g.fillStyle = d.accent; g.beginPath(); g.moveTo(30, h - 6); g.lineTo(80, h - 6); g.lineTo(96, 8); g.lineTo(56, 8); g.fill(); }
  };

  // repaint the turntable car (debounced: rebuilding a car repaints big textures)
  UI.liveryChanged = function (rerender = true, quiet) {
    LV.save();
    if (rerender) this.renderLivery();
    if (!quiet) PW.Audio.beep(1250, 0.03, 0.04);
    clearTimeout(this.lvT);
    this.lvT = setTimeout(() => { if (this.showroomOn) try { PW.Showroom.refreshCentre(); } catch (e) { console.error(e); } }, 140);
  };

  // every race picks up the livery (online races carry everyone's in cfg.mp)
  const baseStart = UI.start;
  UI.start = function (cfg) { return baseStart.call(this, cfg.livery !== undefined || cfg.attract ? cfg : { ...cfg, livery: LV.active() }); };

  const baseInit = UI.init;
  UI.init = function () { baseInit.call(this); this.buildLivery(); };
})(window.PW);
