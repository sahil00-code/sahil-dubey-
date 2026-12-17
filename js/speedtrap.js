// PITWALL — speed trap. Every circuit gets a trap where the cars are quickest: the end
// of its fastest straight, just before the braking zone. Each car's speed is taken
// there every lap. In Driver mode you get a readout as you pass with your rank in the
// field; a SPEED TRAP board on the minimap side lists the top three, and the results
// card shows your best against the fastest car.
(function (PW) {
  const UI = PW.UI, $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
  const SP = (PW.SpeedTrap = {});
  const unit = (kmh) => (PW.Settings ? Math.round(PW.Settings.speed(kmh)) + (PW.Settings.get('units') === 'mph' ? ' mph' : ' km/h') : Math.round(kmh) + ' km/h');

  // where the speed profile peaks
  SP.locate = function (tr) {
    let best = 0, at = 0;
    for (let s = 0; s < tr.L; s += 5) { const v = tr.speedAt(s); if (v > best) { best = v; at = s; } }
    return PW.mod(at - 15, tr.L); // a little before the peak, so the car is still flat out
  };
  SP.allowed = (u) => { const c = u.cfg || {}; return !!(u.race && u.race.track && !c.attract && !c.practiceSession); };
  SP.ranking = (race) => race.cars.filter((c) => c.trap).sort((a, b) => b.trap - a.trap);

  const baseFrame = UI.frame;
  UI.frame = function (dt, ts) {
    baseFrame.call(this, dt, ts);
    const race = this.race;
    if (!race || !SP.allowed(this) || race.formation) return;
    const tr = race.track, L = tr.L;
    if (race.trapS == null) { race.trapS = SP.locate(tr); race.trapPrev = {}; }
    const S = race.trapS, prev = race.trapPrev;
    let changed = false;
    for (const c of race.cars) {
      if (c.state !== 'run') { prev[c.id] = null; continue; }
      const d = c.dist, p = prev[c.id];
      prev[c.id] = d;
      if (p == null || d - p > L * 0.5 || d <= p) continue;
      // crossed the trap between frames?
      const k0 = Math.floor((p - S) / L), k1 = Math.floor((d - S) / L);
      if (k1 <= k0) continue;
      const kmh = (c.speed || 0) * 3.6;
      if (kmh < 60) continue; // under a safety car or limping: not a real reading
      c.trapLast = kmh; if (!c.trap || kmh > c.trap) { c.trap = kmh; changed = true; }
      if (c === race.player && this.cfg.drive && race.flag === 'green') {
        const rank = SP.ranking(race).indexOf(c) + 1;
        if (this.flashDrive) this.flashDrive(`SPEED TRAP ${unit(kmh)}${rank ? ` · P${rank} of the field` : ''}`, rank === 1 ? 'info' : 'warn', 1800);
      }
    }
    if (changed || !race.trapDrawn) { race.trapDrawn = true; SP.board(race); }
  };

  SP.board = function (race) {
    const el = $('trapBoard'); if (!el) return;
    const top = SP.ranking(race).slice(0, 3);
    if (!top.length) { el.classList.add('hidden'); return; }
    el.classList.remove('hidden');
    el.innerHTML = '<b>SPEED TRAP</b>' + top.map((c, i) => `<span class="${c === race.player ? 'me' : ''}"><em>${i + 1}</em><i style="background:${c.color}"></i>${esc(c.code)}<u>${Math.round(PW.Settings ? PW.Settings.speed(c.trap) : c.trap)}</u></span>`).join('');
  };

  const baseResults = UI.showResults;
  UI.showResults = function () {
    const out = baseResults.apply(this, arguments);
    const race = this.race, P = race && race.player, you = document.querySelector('#resultCard .res-you');
    if (P && P.trap && you && !you.querySelector('.trap-note')) {
      const rk = SP.ranking(race), top = rk[0], pos = rk.indexOf(P) + 1;
      you.insertAdjacentHTML('beforeend', `<div class="trap-note">🚀 Speed trap: ${unit(P.trap)}, P${pos} of ${rk.length}${top && top !== P ? ` · fastest ${esc(top.code)} ${unit(top.trap)}` : ' · fastest of the race'}</div>`);
    }
    return out;
  };

  const baseInit = UI.init;
  UI.init = function () {
    baseInit.call(this);
    const tw = $('trackwrap');
    if (tw) tw.insertAdjacentHTML('beforeend', '<div class="trap-board hidden" id="trapBoard" aria-label="Speed trap"></div>');
  };
  const baseLeave = UI.leaveRace;
  if (baseLeave) UI.leaveRace = function () { const el = $('trapBoard'); if (el) el.classList.add('hidden'); return baseLeave.apply(this, arguments); };
})(window.PW);
