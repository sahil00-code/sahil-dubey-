// PITWALL — graphics picker with a live frame rate.
// The quality button used to cycle LOW → MEDIUM → HIGH → ULTRA without saying what each did. Now it
// shows the frame rate you're getting, and tapping it opens three plain choices: Smooth, Balanced and
// Sharp (Ultra sits below them for strong PCs). If a race runs under 40 fps for 12 s on Balanced
// or higher, the picker opens once by itself and suggests Smooth. The race pauses while the picker is open.
(function (PW) {
  const V = PW.View3D, UI = PW.UI;
  if (!V || !UI) return;
  const PP = (PW.PerfPick = {});
  const OPTS = [
    { q: 'low', name: 'Smooth', tag: 'Best for laptops and phones', info: 'Simple lighting, no shadows, screen effects or edge smoothing, and fewer pixels on big screens. Highest frame rate.' },
    { q: 'medium', name: 'Balanced', tag: 'Most laptops', info: 'Shadows and screen effects on, lighter trees and cars in the distance.' },
    { q: 'high', name: 'Sharp', tag: 'Gaming laptops and PCs', info: 'Soft shadows, smooth edges and full detail up close.' },
    { q: 'ultra', name: 'Ultra', tag: 'Strong graphics cards only', info: 'Double resolution and the biggest shadows.', small: true },
  ];
  const NAME = Object.fromEntries(OPTS.map((o) => [o.q, o.name]));
  const $ = (id) => document.getElementById(id);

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
      // the tip: a racing frame rate under 40 for 12 s on Balanced or above
      const live = race && !race.over && !UI.paused && !document.hidden && V.quality !== 'low';
      slowT = live && fps < 40 ? slowT + dt / 1000 : 0;
      if (slowT > 12 && !tipped) { tipped = true; PP.tip(); }
    }
  };
  const baseFrame = UI.frame;
  UI.frame = function () { const r = baseFrame.apply(this, arguments); try { tick(); } catch (e) { /* the readout must never stop the race */ } return r; };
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
      ${why ? `<p class="pp-why">${why}</p>` : ''}${OPTS.map((o) => `<button class="pp-opt${o.small ? ' small' : ''}${o.q === V.quality ? ' on' : ''}" data-q="${o.q}"><span class="pp-name">${o.name}</span><span class="pp-tag">${o.tag}</span><span class="pp-info">${o.info}</span></button>`).join('')}
      <p class="pp-note">Trees and lighting switch from the next race; Smooth's full speed-up comes after you reload the game once. Aim for 50 FPS or more for smooth driving. Press Q any time to open this.</p></div>`;
    document.body.appendChild(box);
    box.addEventListener('click', (e) => {
      const b = e.target.closest('.pp-opt');
      if (b) { PP.set(b.dataset.q); box.querySelectorAll('.pp-opt').forEach((x) => x.classList.toggle('on', x === b)); setTimeout(PP.close, 250); return; }
      if (e.target.closest('.pp-x') || e.target === box) PP.close();
    });
    const upd = setInterval(() => { const f = $('ppFps'); if (!f) return clearInterval(upd); f.textContent = fps || '–'; }, 500);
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
