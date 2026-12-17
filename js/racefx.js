// PITWALL — race timing and celebrations for Driver mode.
//  * Sector times: each lap is split into three sectors. As you cross each split the
//    board under the gaps shows your time: purple for the fastest anyone has done in
//    this race, green for your own best, yellow when slower. At the line it shows the
//    lap time and the gap to your best lap.
//  * Fireworks: finish on the podium and fireworks go up over the start line.
(function (PW) {
  const UI = PW.UI, V = PW.View3D, $ = (id) => document.getElementById(id);
  const M = 50, SPLIT = [17, 33, 50]; // timing points per lap (sim.js) and where the sector lines fall

  // ================================================================ sector times
  const ST = (PW.Sectors = { race: null });
  const reset = (race) => {
    Object.assign(ST, { race, seen: {}, best: [Infinity, Infinity, Infinity], pb: [Infinity, Infinity, Infinity], lapPb: Infinity, cur: [null, null, null], showT: 0, lapTxt: '', lapCls: '' });
    for (const c of race.cars) ST.seen[c.id] = c.lastK;
    render();
  };
  const fmt = (t) => (t >= 60 ? PW.fmtLap(t) : t.toFixed(3));
  const render = () => {
    const el = $('secBoard'); if (!el) return;
    el.innerHTML = ST.cur.map((s, i) => `<span class="${s ? s.cls : ''}"><em>S${i + 1}</em>${s ? fmt(s.t) : '—'}</span>`).join('') + (ST.lapTxt ? `<b class="${ST.lapCls}">${ST.lapTxt}</b>` : '');
  };
  const onSplit = (race, c, k) => {
    const j = k % M === 0 ? 2 : k % M === SPLIT[0] ? 0 : k % M === SPLIT[1] ? 1 : -1;
    if (j < 0) return;
    const k0 = j === 0 ? k - SPLIT[0] : j === 1 ? k - (SPLIT[1] - SPLIT[0]) : k - (M - SPLIT[1]);
    if (k0 < M && j === 0) return; // the first sector of lap 1 starts from the grid
    const a = c.cross[k0], b = c.cross[k];
    if (a == null || b == null || c.state === 'pit') return;
    const t = b - a, purple = t < ST.best[j], green = t < ST.pb[j] || purple;
    if (t < ST.best[j]) ST.best[j] = t;
    if (!c.isPlayer) return;
    if (t < ST.pb[j]) ST.pb[j] = t;
    if (j === 0) { ST.cur = [null, null, null]; ST.lapTxt = ''; }
    ST.cur[j] = { t, cls: purple ? 'p' : green ? 'g' : 'y' };
    if (j === 2 && c.lastLap) { // the lap is done: lap time and the gap to your best
      const lt = c.lastLap, prev = ST.lapPb, fastest = race.fastest && race.fastest.car === c && Math.abs(race.fastest.t - lt) < 1e-6;
      ST.lapTxt = `LAP ${c.lap} ${PW.fmtLap(lt)}${isFinite(prev) ? ` ${lt <= prev ? '−' : '+'}${Math.abs(lt - prev).toFixed(3)}` : ''}`;
      ST.lapCls = fastest ? 'p' : lt <= prev ? 'g' : 'y';
      if (lt < ST.lapPb) ST.lapPb = lt;
    }
    ST.showT = performance.now();
    render();
  };
  ST.update = function (race) {
    if (ST.race !== race) reset(race);
    for (const c of race.cars) {
      const from = ST.seen[c.id];
      if (c.lastK < from) { ST.seen[c.id] = c.lastK; continue; } // rewound
      for (let k = from + 1; k <= c.lastK; k++) onSplit(race, c, k);
      ST.seen[c.id] = c.lastK;
    }
  };

  // ================================================================ fireworks
  const FW = (PW.Fireworks = { on: false, t: 0, next: 0, ps: null });
  const COLS = [[1, 0.25, 0.2], [1, 0.82, 0.25], [0.3, 0.7, 1], [0.4, 1, 0.5], [1, 0.45, 1], [1, 1, 1]];
  FW.start = function () {
    if (!V.ok || !V.scene || FW.on) return;
    if (!FW.ps || FW.scene !== V.scene) {
      const Gx = PW.Gfx; if (!Gx || !Gx.Particles) return;
      FW.ps = new Gx.Particles(1400, true, Gx.soft('rgba(255,255,255,1)', 'rgba(255,220,180,0)'));
      FW.scene = V.scene; V.scene.add(FW.ps.points);
    }
    FW.on = true; FW.t = 0; FW.next = 0;
  };
  FW.burst = function () {
    const s = (Math.random() - 0.5) * 140, side = Math.random() < 0.5 ? -1 : 1, q = V.P(s, side * (30 + Math.random() * 40));
    const y = V.E(s) + 38 + Math.random() * 34, c = COLS[Math.floor(Math.random() * COLS.length)], k = V.post ? 7 : 1.6;
    const n = 70 + Math.floor(Math.random() * 40), sp = 9 + Math.random() * 7;
    for (let i = 0; i < n; i++) {
      const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, r = Math.sqrt(1 - u * u), v = sp * (0.85 + Math.random() * 0.3);
      FW.ps.emit(q.x, y, q.z, Math.cos(a) * r * v, u * v, Math.sin(a) * r * v, 1.6 + Math.random() * 0.8, 1.1, -0.2, 1, c[0] * k, c[1] * k, c[2] * k, 0.965, 4.5);
    }
    for (let i = 0; i < 14; i++) FW.ps.emit(q.x, y, q.z, 0, 0, 0, 0.35, 5 + i * 0.4, 6, 0.5, k, k * 0.9, k * 0.8, 0.9, 0); // the flash
  };
  FW.update = function (dt) {
    if (!FW.ps) return;
    if (FW.on) {
      FW.t += dt; FW.next -= dt;
      if (FW.next <= 0 && FW.t < 16) { FW.burst(); if (Math.random() < 0.35) FW.burst(); FW.next = 0.35 + Math.random() * 0.6; }
      if (FW.t > 20) FW.on = false;
    }
    if (V.sparks) FW.ps.mat.uniforms.scale.value = V.sparks.mat.uniforms.scale.value;
    FW.ps.update(dt);
  };

  // ================================================================ hooks
  const live = (u) => u.race && u.cfg && u.cfg.drive && !u.cfg.timeTrial && !u.cfg.practiceSession;
  const baseFrame = UI.frame;
  UI.frame = function (dt, ts) {
    baseFrame.call(this, dt, ts);
    const r = this.race;
    document.body.classList.toggle('sec-on', !!(live(this) && !r.formation));
    if (live(this) && !PW.Replay.active) ST.update(r);
    if (live(this) && r.chequered && !r.fwDone) {
      const P = r.player, pos = P && P.state === 'fin' ? r.finishOrder.indexOf(P) + 1 : 0;
      if (P && P.state === 'fin') { r.fwDone = true; if (pos >= 1 && pos <= 3) FW.start(); }
    }
    if (r && FW.ps && FW.scene === V.scene) FW.update(this.paused ? 0 : dt);
  };
  const baseStart = UI.start;
  UI.start = function () {
    const out = baseStart.apply(this, arguments);
    FW.on = false; FW.ps = null; FW.scene = null;
    if (this.race) reset(this.race);
    return out;
  };
  const baseInit = UI.init;
  UI.init = function () {
    baseInit.call(this);
    const g = document.querySelector('.rt-gaps'); if (g) g.insertAdjacentHTML('afterend', '<div class="sec-board" id="secBoard"></div>');
  };
})(window.PW);
