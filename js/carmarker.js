// PITWALL — a marker over your car in the wide shots.
// In the TV, helicopter and grid cameras a car is a few pixels long and easy to lose in a
// pack. A small team-coloured tag with your position floats above your car (above the
// followed car when you're watching or running the strategy game), with a pointer down
// to it. It fades out as the camera closes in, and the close-up cameras never show it.
// Options → Display → Car marker.
(function (PW) {
  const V = PW.View3D, T = window.THREE;
  if (!V || !V.render || !T) return;
  const CM = (PW.CarMarker = { CAMS: { tv: 1, heli: 1, grid: 1 } });
  CM.on = () => !PW.Settings || PW.Settings.get('carMarker') !== false;
  const v3 = new T.Vector3(), els = {};
  const make = (key) => {
    const host = V.renderer && V.renderer.domElement && V.renderer.domElement.parentNode;
    if (!host) return null;
    const el = document.createElement('div'); el.className = 'car-marker' + (key === 'rival' ? ' rival' : '');
    el.innerHTML = '<b></b><i></i>';
    host.appendChild(el);
    return (els[key] = el);
  };
  const hideEl = (el) => { if (el && el.style.opacity !== '0') el.style.opacity = '0'; };
  const hide = () => { hideEl(els.me); hideEl(els.rival); };

  CM.update = function (res) {
    const race = PW.UI && PW.UI.race;
    if (!CM.on() || !res || !race || !CM.CAMS[res.cam] || V.photo) return hide();
    const car = race.cfg.mode === 'drive' ? race.player : res.focus;
    place('me', car, race);
    // your race rival too (rival.js), outlined in yellow like their row in the timing tower
    const R = PW.Rival && PW.Rival.car && (!PW.Rival.allowed || PW.Rival.allowed(PW.UI)) ? PW.Rival.car(race) : null;
    place('rival', R && R !== car ? R : null, race);
  };
  const place = (key, car, race) => {
    const m = car && V.cars && V.cars.get(car.id);
    if (!m || !m.root || !m.root.visible || car.state === 'dnf') return hideEl(els[key]);
    const el = els[key] || make(key); if (!el) return;
    v3.copy(m.root.position); v3.y += 2.2;
    const d = V.camera.position.distanceTo(v3);
    v3.project(V.camera);
    if (v3.z > 1 || Math.abs(v3.x) > 1.05 || Math.abs(v3.y) > 1.05) return hideEl(el);
    const cv = V.renderer.domElement, x = (v3.x * 0.5 + 0.5) * cv.clientWidth, y = (-v3.y * 0.5 + 0.5) * cv.clientHeight;
    const k = Math.max(0, Math.min(1, (d - 30) / 40)); // fades in as the camera pulls back
    if (k <= 0.02) return hideEl(el);
    const pos = race.positionOf ? race.positionOf(car) : 0, label = (car === race.player ? '' : (car.code || '') + ' ') + (pos ? 'P' + pos : '');
    const tx = el.firstChild; if (tx.textContent !== label) tx.textContent = label;
    const col = (car.livery && car.livery.base) || (car.team && car.team.color) || '#e10600';
    if (el.dataset.col !== col) { el.dataset.col = col; el.style.setProperty('--mk', col); }
    el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
    el.style.opacity = (key === 'rival' ? 0.9 * k : k).toFixed(2);
  };

  const baseRender = V.render;
  V.render = function () {
    const r = baseRender.apply(this, arguments);
    try { CM.update(r); } catch (e) { CM.err = String(e); }
    return r;
  };
})(window.PW);
