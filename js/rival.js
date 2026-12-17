// PITWALL — race rival. Each race the game picks one driver from another team with
// about the same pace as you. A RIVAL tag under the gaps shows who is ahead and by
// how much, the rival is marked ⚔ in the timing tower, the engineer calls it when the
// order between you changes, and the results say who won the duel.
(function (PW) {
  const UI = PW.UI, $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
  const RV = (PW.Rival = {});

  RV.allowed = (u) => {
    const cfg = u.cfg || {}, r = u.race;
    return !!(r && r.player && !cfg.timeTrial && !cfg.practiceSession && !cfg.attract && !cfg.mp && r.cars.length > 4);
  };
  // closest in pace (lap-time target) and starting nearby, never your team-mate
  RV.pick = function (race) {
    const P = race.player;
    let best = null, bs = Infinity;
    for (const c of race.cars) {
      if (c === P || c.team === P.team || c.state === 'dnf' || c.absent) continue;
      const sc = Math.abs((c.target || 0) - (P.target || 0)) + Math.abs((c.grid || 10) - (P.grid || 10)) * 0.12;
      if (sc < bs) { bs = sc; best = c; }
    }
    return best;
  };
  RV.car = (race) => race && race.rivalId != null ? race.cars.find((c) => c.id === race.rivalId) : null;
  // + when you are ahead
  RV.state = function (race) {
    const P = race.player, R = RV.car(race);
    if (!P || !R) return null;
    const pp = race.positionOf(P), pr = race.positionOf(R), ahead = pp < pr;
    let gap = null;
    if (P.state !== 'dnf' && R.state !== 'dnf') { const iv = ahead ? race.interval(R, P) : race.interval(P, R); if (iv != null && isFinite(iv)) gap = Math.max(0, iv); }
    return { R, pp, pr, ahead, gap };
  };

  const setTag = (html, cls) => {
    const el = $('rivalTag'); if (!el) return;
    if (el.dataset.h !== html) { el.innerHTML = html; el.dataset.h = html; }
    el.className = 'rival-tag' + (cls ? ' ' + cls : '');
  };

  const baseFrame = UI.frame;
  UI.frame = function (dt, ts) {
    baseFrame.call(this, dt, ts);
    const race = this.race;
    if (!race || !RV.allowed(this)) { setTag('', 'off'); return; }
    if (race.rivalId == null) {
      if (this.startSeq || race.formation) { setTag('', 'off'); return; }
      const R = RV.pick(race); if (!R) return;
      race.rivalId = R.id; race.rivalSaidT = race.t;
      race.say(`Your rival today is ${R.name} (${R.code}), starting P${R.grid}. Make sure you finish ahead.`, 'player', race.player);
    }
    const st = RV.state(race); if (!st) return;
    const { R, ahead, gap } = st;
    // the engineer calls a change of order once it has stuck for a second and a half
    if (race.rivalAhead == null) race.rivalAhead = ahead;
    if (ahead !== race.rivalAhead && !race.over) {
      race.rivalFlip = (race.rivalFlip || 0) + dt;
      if (race.rivalFlip > 1.5) {
        race.rivalAhead = ahead; race.rivalFlip = 0;
        if (R.state === 'dnf') race.say(`${R.code} is out. Rival beaten, as long as we bring it home.`, 'player', race.player);
        else if (race.t - (race.rivalSaidT || -99) > 8) {
          race.rivalSaidT = race.t;
          race.say(ahead ? `You're ahead of your rival ${R.code}. Keep them behind.` : `${R.code}, your rival, is ahead of you now. Go get them back.`, 'player', race.player);
          if (this.cfg.drive && this.flashDrive) this.flashDrive(ahead ? `RIVAL ${R.code} BEHIND ▼` : `RIVAL ${R.code} AHEAD ▲`, ahead ? 'info' : 'warn', 2000);
        }
      }
    } else race.rivalFlip = 0;
    const gtxt = R.state === 'dnf' ? 'OUT' : gap == null ? '' : (ahead ? '+' : '−') + gap.toFixed(1) + 's';
    setTag(`<span class="rv-k">RIVAL</span><i style="background:${R.color}"></i><b>${esc(R.code)}</b><span class="rv-p">P${st.pr}</span><span class="rv-g">${gtxt}</span>`, ahead ? 'ahead' : 'behind');
  };

  // ⚔ beside the rival in the timing tower
  const baseRender = UI.renderPanels;
  UI.renderPanels = function () {
    const out = baseRender.apply(this, arguments);
    const race = this.race;
    if (race && race.rivalId != null && RV.allowed(this)) { const tr = document.querySelector(`#tower tr[data-id="${race.rivalId}"]`); if (tr) tr.classList.add('rival'); }
    return out;
  };

  // the duel result on the results card, and a running count for the trophy
  RV.KEY = 'pitwall.rival.v1';
  RV.data = { beaten: 0, duels: 0 };
  try { Object.assign(RV.data, JSON.parse(localStorage.getItem(RV.KEY) || '{}')); } catch (e) { /* storage blocked */ }
  const baseResults = UI.showResults;
  UI.showResults = function () {
    const race = this.race, st = race && RV.allowed(this) ? RV.state(race) : null;
    if (st && !race.rivalScored && race.player.state !== 'dnf') {
      race.rivalScored = true; race.rivalWon = st.ahead;
      RV.data.duels++; if (st.ahead) RV.data.beaten++;
      try { localStorage.setItem(RV.KEY, JSON.stringify(RV.data)); } catch (e) { /* storage blocked */ }
    }
    const out = baseResults.apply(this, arguments);
    const you = document.querySelector('#resultCard .res-you');
    if (st && race.rivalScored && you && !you.querySelector('.rv-note')) {
      you.insertAdjacentHTML('beforeend', `<div class="rv-note ${race.rivalWon ? 'won' : 'lost'}">⚔ Rival ${esc(st.R.name)}: ${race.rivalWon ? 'beaten' : st.R.state === 'dnf' ? 'retired' : 'finished ahead'} · ${RV.data.beaten} of ${RV.data.duels} duels won</div>`);
    }
    return out;
  };

  const baseInit = UI.init;
  UI.init = function () {
    baseInit.call(this);
    const g = document.querySelector('#raceTag .rt-gaps');
    if (g) g.insertAdjacentHTML('afterend', '<div class="rival-tag off" id="rivalTag"></div>');
  };
})(window.PW);
