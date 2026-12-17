// PITWALL — trophies: achievements unlocked by what you do in races, kept in the
// browser. A toast pops up when you earn one; the cabinet on the main menu shows
// the full set and how close you are to the rest.
(function (PW) {
  const UI = PW.UI, $ = (id) => document.getElementById(id);
  const KEY = 'pitwall.trophies.v1';
  const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

  // each test gets the finished race summary `r` and the saved stats `s`
  const LIST = [
    { id: 'first', icon: '🏁', name: 'Lights out', desc: 'Finish a race.', test: (r) => r.fin },
    { id: 'points', icon: '🔟', name: 'On the board', desc: 'Finish in the points (top 10).', test: (r) => r.fin && r.pos <= 10 },
    { id: 'podium', icon: '🥉', name: 'Champagne', desc: 'Finish on the podium.', test: (r) => r.fin && r.pos <= 3 },
    { id: 'win', icon: '🏆', name: 'Winner', desc: 'Win a race.', test: (r) => r.win },
    { id: 'flag', icon: '🚦', name: 'Lights to flag', desc: 'Start from pole and win.', test: (r) => r.win && r.grid === 1 },
    { id: 'comeback', icon: '⬆', name: 'Comeback king', desc: 'Win from P10 or further back.', test: (r) => r.win && r.grid >= 10 },
    { id: 'charge', icon: '🚀', name: 'The charge', desc: 'Gain 10 places in one race.', test: (r) => r.fin && r.grid - r.pos >= 10 },
    { id: 'fastest', icon: '💜', name: 'Purple', desc: 'Set the fastest lap of a race.', test: (r) => r.fastest },
    { id: 'rain', icon: '🌧', name: 'Rain master', desc: 'Win a race with rain on the track.', test: (r) => r.win && r.rain },
    { id: 'night', icon: '🌙', name: 'Night owl', desc: 'Win a night race.', test: (r) => r.win && r.tod === 'night' },
    { id: 'clean', icon: '✨', name: 'Clean sheet', desc: 'Finish in the top 5 with no penalty and no rewinds (Driver mode).', test: (r) => r.fin && r.drive && r.pos <= 5 && !r.pen && !r.rewinds },
    { id: 'raw', icon: '🎮', name: 'No help needed', desc: 'Win with driving assists off.', test: (r) => r.win && r.drive && r.assist === 'off' },
    { id: 'pro', icon: '🔥', name: 'Giant killer', desc: 'Win on Pro rival pace.', test: (r) => r.win && r.drive && r.aiLevel === 'pro' },
    { id: 'strat', icon: '🎧', name: 'Pit wall genius', desc: 'Win in Strategist mode.', test: (r) => r.win && !r.drive },
    { id: 'marathon', icon: '⏱', name: 'Full distance', desc: 'Finish a race of 25 laps or more.', test: (r) => r.fin && r.laps >= 25 },
    { id: 'gold', icon: '🥇', name: 'Gold standard', desc: 'Win a gold medal in a challenge.', test: () => Object.keys(PW.Challenges ? PW.Challenges.data : {}).some((k) => PW.Challenges.data[k] === 3) },
    { id: 'streak', icon: '📆', name: 'Every day', desc: 'Build a 3-day daily challenge streak.', test: () => PW.Challenges && PW.Challenges.streak() >= 3, prog: () => [PW.Challenges ? PW.Challenges.streak() : 0, 3] },
    { id: 'tourist', icon: '🗺', name: 'World tour', desc: 'Finish a race at 10 different circuits.', test: (r, s) => s.circuits.length >= 10, prog: (s) => [s.circuits.length, 10] },
    { id: 'nemesis', icon: '⚔', name: 'Nemesis', desc: 'Beat your race rival 5 times.', test: () => PW.Rival && PW.Rival.data.beaten >= 5, prog: () => [PW.Rival ? PW.Rival.data.beaten : 0, 5] },
    { id: 'wins10', icon: '👑', name: 'Serial winner', desc: 'Win 10 races.', test: (r, s) => s.wins >= 10, prog: (s) => [s.wins, 10] },
  ];
  const TR = (PW.Trophies = { LIST, data: { got: {}, circuits: [], wins: 0, races: 0 } });
  try { Object.assign(TR.data, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { /* storage blocked */ }
  TR.save = () => { try { localStorage.setItem(KEY, JSON.stringify(TR.data)); } catch (e) { /* storage blocked */ } };
  TR.count = () => LIST.filter((t) => TR.data.got[t.id]).length;

  // ---- toasts
  const queue = []; let showing = false;
  const nextToast = () => {
    const el = $('trophyToast'); if (!el || showing || !queue.length) return;
    const t = queue.shift(); showing = true;
    el.innerHTML = `<span class="tt-ic">${t.icon}</span><div><small>TROPHY UNLOCKED</small><b>${esc(t.name)}</b><em>${esc(t.desc)}</em></div>`;
    el.classList.remove('hidden', 'go'); void el.offsetWidth; el.classList.add('go');
    try { PW.Audio.beep(880, 0.08, 0.08); setTimeout(() => PW.Audio.beep(1320, 0.12, 0.08), 110); } catch (e) {}
    setTimeout(() => { el.classList.add('hidden'); showing = false; nextToast(); }, 3600);
  };
  TR.check = function (r) {
    const s = TR.data, fresh = [];
    for (const t of LIST) {
      if (s.got[t.id]) continue;
      let ok = false; try { ok = !!t.test(r || {}, s); } catch (e) { ok = false; }
      if (ok) { s.got[t.id] = Date.now(); fresh.push(t); }
    }
    if (fresh.length) { TR.save(); fresh.forEach((t) => queue.push(t)); nextToast(); }
    return fresh;
  };

  // ---- race summary at the flag
  TR.summary = function (u) {
    const race = u.race, cfg = u.cfg || {}, P = race && race.player;
    if (!P || cfg.timeTrial || cfg.practiceSession || cfg.attract) return null;
    const fin = P.state === 'fin', pos = fin ? race.finishOrder.indexOf(P) + 1 : 0;
    return {
      fin, pos, win: fin && pos === 1, grid: P.grid || 20, drive: !!cfg.drive, assist: cfg.assist, tod: cfg.tod, laps: race.laps,
      rain: (race.maxRain || 0) > 0.25, pen: !!P.pen, rewinds: PW.Rewind ? PW.Rewind.used : 0,
      aiLevel: PW.Settings && PW.Settings.get('aiLevel'), challenge: !!cfg.challenge,
      fastest: !!(race.fastest && race.fastest.car === P), circuit: cfg.circuit,
    };
  };

  // ================================================================ cabinet screen
  UI.buildTrophies = function () {
    const el = document.createElement('div');
    el.className = 'opts career chal hidden'; el.id = 'trophyScreen';
    el.innerHTML = `<header class="opts-top"><button class="opts-back" id="trBack" aria-label="Back">‹</button><div class="opts-title"><span>🏅</span>TROPHIES</div><div class="cr-season" id="trTotal"></div></header>
      <div class="cr-body"><div class="ch-grid tr-grid" id="trGrid"></div></div>`;
    document.body.appendChild(el);
    $('trBack').onclick = () => { el.classList.add('hidden'); this.showMenu(false); };
  };
  UI.openTrophies = function () {
    this.hideMenu();
    TR.check(null); // streak and medal trophies can be earned outside a race
    $('trophyScreen').classList.remove('hidden');
    $('trTotal').textContent = `${TR.count()} / ${LIST.length} UNLOCKED`;
    $('trGrid').innerHTML = LIST.map((t) => {
      const got = TR.data.got[t.id], pr = !got && t.prog ? t.prog(TR.data) : null;
      return `<div class="tr-card${got ? ' got' : ''}"><span class="tr-ic">${got ? t.icon : '🔒'}</span><div><b>${esc(t.name)}</b><small>${esc(t.desc)}</small>
        ${got ? `<em>Unlocked ${new Date(got).toLocaleDateString()}</em>` : pr ? `<i class="tr-bar"><i style="width:${Math.min(100, (pr[0] / pr[1]) * 100)}%"></i></i><em>${Math.min(pr[0], pr[1])} / ${pr[1]}</em>` : ''}</div></div>`;
    }).join('');
  };

  // ================================================================ hooks
  const baseAct = UI.menuAct;
  UI.menuAct = function (act) { if (act === 'trophy') { PW.Audio.beep(660, 0.08, 0.1); return this.openTrophies(); } return baseAct.call(this, act); };
  const baseFrame = UI.frame;
  UI.frame = function (dt, ts) {
    baseFrame.call(this, dt, ts);
    const r = this.race; if (r && r.wx) r.maxRain = Math.max(r.maxRain || 0, r.wx.rain || 0, r.wx.w || 0);
  };
  const baseResults = UI.showResults;
  UI.showResults = function () {
    const out = baseResults.apply(this, arguments);
    const r = this.race;
    if (r && !r.trophied) {
      r.trophied = true;
      const sum = TR.summary(this);
      if (sum) {
        const s = TR.data; s.races++;
        if (sum.fin && sum.circuit && !s.circuits.includes(sum.circuit)) s.circuits.push(sum.circuit);
        if (sum.win) s.wins++;
        TR.save(); TR.check(sum);
      }
    }
    return out;
  };
  const baseInit = UI.init;
  UI.init = function () {
    baseInit.call(this);
    this.buildTrophies();
    document.body.insertAdjacentHTML('beforeend', '<div class="trophy-toast hidden" id="trophyToast" role="status" aria-live="polite"></div>');
  };
})(window.PW);
