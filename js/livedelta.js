// PITWALL — live delta in races (Driver mode).
// Under the sector times a running gap to your best lap of this race: green and negative
// while you're up on it, red when you're down. It's measured at the same point of the lap
// (every 10 m), so every corner tells you whether you gained or lost. It starts once you
// have a clean lap in and resets with a new best.
(function (PW) {
  const UI = PW.UI, $ = (id) => document.getElementById(id);
  if (!UI) return;
  const LD = (PW.LiveDelta = { race: null, best: null, cur: null, lap: -1, show: false });
  const STEP = 10;

  const interp = (tr, d) => { // time at distance d on a recorded lap [[d, t], ...]
    let lo = 0, hi = tr.length - 1;
    if (d <= tr[0][0]) return tr[0][1];
    if (d >= tr[hi][0]) return tr[hi][1];
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (tr[m][0] <= d) lo = m; else hi = m; }
    const a = tr[lo], b = tr[hi]; return a[1] + (b[1] - a[1]) * ((d - a[0]) / (b[0] - a[0] || 1));
  };

  LD.reset = (race) => Object.assign(LD, { race, best: null, bestT: Infinity, cur: null, lap: -1, lastD: -1 });

  LD.update = function (race) {
    if (LD.race !== race) LD.reset(race);
    const c = race.player, L = race.track.L;
    if (!c || c.lap == null) return null;
    if (c.lap !== LD.lap) { // a lap is done: keep it if it's a clean personal best
      const log = c.lapLog && c.lapLog[c.lapLog.length - 1];
      if (LD.cur && LD.lap >= 1 && c.lap === LD.lap + 1 && log && log.clean && c.lastLap < LD.bestT && LD.cur.length > 20) {
        LD.cur.push([L, c.lastLap]); LD.best = LD.cur; LD.bestT = c.lastLap;
      }
      LD.lap = c.lap; LD.cur = []; LD.lastD = -1;
    }
    const d = c.dist - c.lap * L, t = race.t - c.lapStart;
    if (d < LD.lastD - 50) { LD.cur = []; LD.lastD = -1; } // rewound
    if (d >= 0 && d >= LD.lastD + STEP) { LD.cur.push([d, t]); LD.lastD = d; }
    if (!LD.best || d < 20 || c.state !== 'run' || c.pit || race.flag !== 'green') return null;
    return t - interp(LD.best, d);
  };

  const render = (dl) => {
    let el = $('raceDelta');
    if (!el) { const sb = $('secBoard'); if (!sb) return; sb.insertAdjacentHTML('afterend', '<div class="race-delta mono" id="raceDelta"></div>'); el = $('raceDelta'); }
    if (dl == null || !isFinite(dl)) { if (el.className !== 'race-delta mono') { el.className = 'race-delta mono'; el.textContent = ''; } return; }
    el.className = 'race-delta mono on ' + (dl <= 0 ? 'ahead' : 'behind');
    el.textContent = `${dl <= 0 ? '−' : '+'}${Math.abs(dl).toFixed(2)}`;
    el.title = 'Live gap to your best lap of this race';
  };

  const live = (u) => u.race && u.cfg && u.cfg.drive && !u.cfg.timeTrial && !u.race.formation && !(PW.Replay && PW.Replay.active);
  const baseFrame = UI.frame;
  UI.frame = function (dt, ts) {
    baseFrame.call(this, dt, ts);
    let dl = null;
    try { if (live(this) && !this.race.chequered) dl = LD.update(this.race); } catch (e) { dl = null; }
    render(dl);
  };
})(window.PW);
