// PITWALL — graphics picker with a live frame rate.
// The quality button used to cycle LOW → MEDIUM → HIGH → ULTRA without saying what each did. Now it
// shows the frame rate you're getting, and tapping it opens three plain choices: Smooth, Balanced and
// Sharp (Ultra sits below them for strong PCs). If a race runs under 40 fps for 12 s on Balanced
// or higher, the picker opens once by itself and suggests Smooth. The race pauses while the picker is open.
// While driving, a small FPS chip shows at the top (tap it for the picker). It also holds the frame limit:
// phones default to a steady 30.
(function (PW) {
  const V = PW.View3D, UI = PW.UI;
  if (!V || !UI) return;
  const PP = (PW.PerfPick = {});
  const OPTS = [
    { q: 'low', name: 'Smooth', tag: 'Best for phones and laptops', info: 'Simple lighting, no shadows, screen effects or edge smoothing, and fewer pixels on big screens. Highest frame rate.' },
    { q: 'medium', name: 'Balanced', tag: 'Most laptops', info: 'Shadows and screen effects on, lighter trees and cars in the distance.' },
    { q: 'high', name: 'Sharp', tag: 'Gaming laptops and PCs', info: 'Soft shadows, smooth edges and full detail up close.' },
    { q: 'ultra', name: 'Ultra', tag: 'Strong graphics cards only', info: 'Double resolution and the biggest shadows.', small: true },
  ];
  const NAME = Object.fromEntries(OPTS.map((o) => [o.q, o.name]));
  const $ = (id) => document.getElementById(id);

  // frame limit: phones default to a steady 30 (cooler, so they don't throttle themselves into stutter)
  PP.phone = () => matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 820;
  PP.capOf = () => { const v = PW.Settings && PW.Settings.get ? PW.Settings.get('fpsCap') : null; return v == null ? (PP.phone() ? 30 : 0) : +v; };
  UI.fpsCap = PP.capOf();
  PP.setCap = (v) => { if (PW.Settings && PW.Settings.set) PW.Settings.set('fpsCap', v); UI.fpsCap = v; };

  // a small frame-rate chip while driving (the graphics button sits in a bar that's hidden then); tap it for the picker
  let chip = null;
  const chipUpd = () => {
    if (!chip) { chip = document.createElement('button'); chip.id = 'fpsChip'; chip.className = 'fps-chip'; chip.onclick = (e) => { e.stopPropagation(); PP.open(); }; document.body.appendChild(chip); }
    const on = document.body.classList.contains('drive') && !!(UI.race && !UI.inMenu);
    chip.classList.toggle('on', on);
    if (on) { // just under the mini-map (top centre clashes with the session banners); top right if the map is off
      const mm = $('minimap'), r = mm && mm.offsetParent ? mm.getBoundingClientRect() : null;
      chip.style.top = r && r.height ? Math.round(r.bottom + 6) + 'px' : ''; chip.style.left = r && r.height ? Math.round(r.right) + 'px' : '';
      chip.classList.toggle('free', !(r && r.height)); }
    if (on) { chip.textContent = fps + ' FPS'; chip.classList.toggle('fps-low', fps < 25); chip.classList.toggle('fps-mid', fps >= 25 && fps < 40); }
  };

  // frame rate: frames counted over each half second of real time
  let n = 0, t0 = performance.now(), fps = 0, slowT = 0, tipped = false;
  PP.fps = () => fps;
  const tick = () => {
    n++;
    const t = performance.now(), dt = t - t0;
    if (dt >= 500) {
      fps = Math.round((n * 1000) / dt); n = 0; t0 = t;
      const btn = $('qualityBtn'), race = UI.race;
      if (btn && V.renderer) {
        const txt = `${(NAME[V.quality] || 'Sharp').toUpperCase()} · ${fps} FPS`;
        if (btn.textContent !== txt) btn.textContent = txt;
        btn.classList.toggle('fps-low', fps < 30); btn.classList.toggle('fps-mid', fps >= 30 && fps < 45);
      }
      chipUpd();
      // the tip: a racing frame rate under 40 for 12 s on Balanced or above
      const live = race && !race.over && !UI.paused && !document.hidden && V.quality !== 'low';
      slowT = live && fps < 40 ? slowT + dt / 1000 : 0;
      if (slowT > 12 && !tipped) { tipped = true; PP.tip(); }
    }
  };
  // where each frame's time goes, measured on this device (shown in the picker): game code, preparing the
  // drawing (three.js and WebGL calls), and the rest of the frame (the browser and the graphics chip)
  const ms = { frame: 0, js: 0, draw: 0, worst: 0 }; let lastT = 0, drawAcc = 0;
  const ease = (k, v) => { ms[k] = ms[k] ? ms[k] * 0.95 + v * 0.05 : v; };
  PP.ms = ms;
  const hookDraw = () => {
    const r = V.renderer; if (!r || r.pwTimed) return; r.pwTimed = true;
    const br = r.render; r.render = function () { const t = performance.now(); const x = br.apply(this, arguments); drawAcc += performance.now() - t; return x; };
  };
  const baseFrame = UI.frame;
  UI.frame = function () {
    const t = performance.now(); drawAcc = 0; hookDraw();
    const r = baseFrame.apply(this, arguments);
    try {
      const e = performance.now(), js = e - t;
      // gaps over 1.5 s are loading or a hidden tab, not frames
      const gap = t - lastT; if (lastT && UI.race && !UI.paused && gap < 1500) { ease('frame', gap); ease('draw', drawAcc); ease('js', js - drawAcc); ms.worst = Math.max(ms.worst * 0.995, gap); }
      lastT = t; tick();
    } catch (e) { /* the readout must never stop the race */ }
    return r;
  };
  UI.syncQuality = function () { const b = $('qualityBtn'); if (b) b.textContent = `${(NAME[V.quality] || 'Sharp').toUpperCase()}${fps ? ' · ' + fps + ' FPS' : ''}`; };

  PP.set = function (q) {
    if (!V.renderer || q === V.quality) return;
    if (PW.Settings && PW.Settings.set) PW.Settings.set('quality', q); // saves it and applies it to the renderer
    if (V.quality !== q) V.setQuality(q);
    if (PW.CarModel && PW.CarModel.retune) PW.CarModel.retune(); // far cars switch to lighter models at once
    if (V.setStartLights && UI.startSeq) V.setStartLights(UI.startSeq.lit || 0);
    UI.syncQuality(); slowT = 0;
    // Smooth's lighting swap happens when a race is built, and edge smoothing can only be dropped when the
    // game starts: say so, so a first try mid-race isn't judged on half the saving
    if (q === 'low' && UI.flashDrive) UI.flashDrive(V.renderer.getContextAttributes().antialias ? 'SMOOTH · reload the game once for the full speed-up' : 'SMOOTH · full speed-up from the next race', 'info', 4200);
  };

  let box = null, wasPaused = false;
  PP.close = function () {
    if (!box) return;
    box.remove(); box = null;
    if (!wasPaused && UI.paused && UI.setSpeed) UI.setSpeed(0); // unpause
  };
  PP.open = function (why) {
    if (box) return PP.close();
    wasPaused = !!UI.paused;
    if (!wasPaused && UI.race && !UI.race.over && UI.setSpeed) UI.setSpeed(0); // pause while choosing
    box = document.createElement('div'); box.className = 'perf-pick';
    box.innerHTML = `<div class="pp-card"><div class="pp-head"><b>Graphics</b><span>Now: <em id="ppFps">${fps || '–'}</em> FPS</span><button class="pp-x" aria-label="Close">✕</button></div>
      <p class="pp-diag" id="ppDiag"></p>
      <div class="pp-cap"><span>Frame limit</span>${[[0, 'Off'], [30, '30 FPS']].map(([v, t]) => `<button data-cap="${v}" class="${PP.capOf() === v ? 'on' : ''}">${t}</button>`).join('')}<em>30 keeps a phone cool and steady</em></div>
      ${why ? `<p class="pp-why">${why}</p>` : ''}${OPTS.map((o) => `<button class="pp-opt${o.small ? ' small' : ''}${o.q === V.quality ? ' on' : ''}" data-q="${o.q}"><span class="pp-name">${o.name}</span><span class="pp-tag">${o.tag}</span><span class="pp-info">${o.info}</span></button>`).join('')}

      <p class="pp-note">Trees and lighting switch from the next race; Smooth's full speed-up comes after you reload the game once. Aim for 50 FPS or more on a computer, a steady 30 on a phone. Tap the FPS number while driving, or press Q, to open this.</p></div>`;
    document.body.appendChild(box);
    box.addEventListener('click', (e) => {
      const cb = e.target.closest('[data-cap]');
      if (cb) { PP.setCap(+cb.dataset.cap); box.querySelectorAll('[data-cap]').forEach((x) => x.classList.toggle('on', x === cb)); return; }
      const b = e.target.closest('.pp-opt');
      if (b) { PP.set(b.dataset.q); box.querySelectorAll('.pp-opt').forEach((x) => x.classList.toggle('on', x === b)); setTimeout(PP.close, 250); return; }
      if (e.target.closest('.pp-x') || e.target === box) PP.close();
    });
    const diag = () => { const d = $('ppDiag'); if (!d) return; const f = Math.round(ms.frame), j = Math.round(ms.js), g = Math.round(ms.draw);
      d.textContent = ms.frame ? `Each frame ${f} ms: game ${j} · drawing ${g} · browser and graphics chip ${Math.max(0, f - j - g)} · worst ${Math.round(ms.worst)} ms · ${V.quality} · ${Math.round(V.renderer.getPixelRatio() * 100) / 100}x · limit ${UI.fpsCap || 'off'}` : 'Drive for a few seconds to measure.'; };
    diag();
    const upd = setInterval(() => { const f = $('ppFps'); if (!f) return clearInterval(upd); f.textContent = fps || '–'; diag(); }, 500);
  };
  // one time per session: open the picker with a line saying why (while driving, the button is hidden)
  PP.tip = function () {
    PP.open(`Running at about ${fps} FPS here. Smooth should feel much steadier.`);
  };

  // the button (and the Q key, which clicks it) opens the picker instead of cycling blindly
  document.addEventListener('click', (e) => { if (e.target.closest && e.target.closest('#qualityBtn')) { e.stopImmediatePropagation(); e.preventDefault(); PP.open(); } }, true);
  document.addEventListener('keydown', (e) => {
    if (box && e.code === 'Escape') { e.stopImmediatePropagation(); PP.close(); return; }
  }, true);
})(window.PW);
