// PITWALL — Challenges: short hand-made race scenarios (a fixed grid slot, worn tyres,
// rain on the way, a slow car...) with bronze, silver and gold finishing targets.
// Medals are saved in the browser.
(function (PW) {
  const UI = PW.UI, $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
  const KEY = 'pitwall.challenges.v1';
  const MEDAL = ['', '🥉', '🥈', '🥇'], MNAME = ['', 'Bronze', 'Silver', 'Gold'];

  // goal: [bronze, silver, gold] finishing positions (or better)
  const LIST = [
    { id: 'back', icon: '🚀', title: 'From the back', circuit: 'porto', team: 'aur', laps: 5, grid: 20, tyre: 'S', goal: [8, 5, 3],
      brief: 'Gearbox change: the fastest car on the grid starts last. Five laps to carve through the field.' },
    { id: 'hold', icon: '🛡', title: 'Hold the lead', circuit: 'monaco', team: 'nov', laps: 4, grid: 1, tyre: 'M', wear: 62, fieldTyre: 'S', goal: [3, 2, 1],
      brief: 'You lead with tyres that are nearly gone, and everyone behind is on fresh softs. Monaco is narrow: defend.' },
    { id: 'rain', icon: '🌧', title: 'Rain is coming', circuit: 'spa', team: 'fer', laps: 6, grid: 7, tyre: 'M', rain: [{ start: 1.5, dur: 12, inten: 0.85 }], goal: [8, 5, 2],
      brief: 'Heavy rain hits on lap 2. Box for intermediates at the right moment and the slow ones will come to you.' },
    { id: 'minnow', icon: '🐟', title: 'Points for the minnows', circuit: 'silverstone', team: 'cor', laps: 6, grid: 14, tyre: 'S', goal: [12, 10, 8],
      brief: 'The slowest car in the field. A point would be a party at the factory.' },
    { id: 'lights', icon: '🌃', title: 'Under the lights', circuit: 'singapore', team: 'hel', tod: 'night', laps: 5, grid: 10, tyre: 'S', goal: [8, 6, 4],
      brief: 'Night race on the walls of Marina Bay. Tight, bumpy and unforgiving.' },
    { id: 'tow', icon: '💨', title: 'Slipstream battle', circuit: 'monza', team: 'vor', laps: 4, grid: 5, tyre: 'S', goal: [4, 2, 1],
      brief: 'Four laps of the Temple of Speed. Use the tow and late braking into the chicanes.' },
    { id: 'dry', icon: '🌤', title: 'Drying line', circuit: 'interlagos', team: 'sol', laps: 7, grid: 12, tyre: 'W', wet: 0.85, rain: [{ start: -2, dur: 3.5, inten: 0.6 }], goal: [10, 7, 4],
      brief: 'A soaked start, but the rain stops soon. Who dares to fit slicks first?' },
    { id: 'pitwall', icon: '🎧', title: 'Call the race', circuit: 'bahrain', team: 'kes', mode: 'strategy', laps: 14, grid: 9, tyre: 'M', stopRule: true, goal: [8, 6, 4],
      brief: 'Strategist mode: the AI drives, you make the calls. Tyre choice, pace and pit timing are all yours.' },
  ];
  const CH = (PW.Challenges = { LIST, data: {} });
  try { CH.data = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { CH.data = {}; }
  CH.save = () => { try { localStorage.setItem(KEY, JSON.stringify(CH.data)); } catch (e) { /* storage blocked */ } };
  CH.medalFor = (ch, pos) => (pos ? (pos <= ch.goal[2] ? 3 : pos <= ch.goal[1] ? 2 : pos <= ch.goal[0] ? 1 : 0) : 0);
  CH.total = () => Object.values(CH.data).reduce((a, m) => a + (m || 0), 0);
  CH.cfg = function (ch) {
    return {
      ...UI.sel, event: 'challenge', mode: ch.mode || 'drive', circuit: ch.circuit, team: ch.team, driver: 0, laps: ch.laps,
      weather: ch.rain ? 'mixed' : 'dry', tyre: ch.tyre, tod: ch.tod || 'day', season: undefined, career: undefined, autoEngineer: false,
      qualiDone: true, formation: false, livery: undefined, seed: undefined,
      challenge: { id: ch.id, grid: ch.grid, wear: ch.wear || 0, fieldTyre: ch.fieldTyre || null, rain: ch.rain || [], wet: ch.wet || 0, noStopRule: !ch.stopRule },
    };
  };
  const posTxt = (p) => (p === 1 ? 'win' : `P${p}`);

  // ================================================================ screen
  UI.buildChallenges = function () {
    const el = document.createElement('div');
    el.className = 'opts career chal hidden'; el.id = 'chalScreen';
    el.innerHTML = `<header class="opts-top"><button class="opts-back" id="chBack" aria-label="Back">‹</button><div class="opts-title"><span>🎯</span>CHALLENGES</div><div class="cr-season" id="chTotal"></div></header>
      <div class="cr-body"><div class="ch-grid" id="chGrid"></div></div>`;
    document.body.appendChild(el);
    $('chBack').onclick = () => { el.classList.add('hidden'); this.showMenu(false); };
  };
  UI.openChallenges = function () {
    this.hideMenu();
    ['setupModal', 'resultModal', 'pauseMenu', 'qualiModal'].forEach((id) => $(id) && $(id).classList.add('hidden'));
    $('chalScreen').classList.remove('hidden');
    $('chTotal').textContent = `${CH.total()} / ${LIST.length * 3} MEDAL POINTS`;
    $('chGrid').innerHTML = LIST.map((ch) => {
      const t = PW.TEAMS.find((x) => x.id === ch.team), c = PW.CIRCUITS.find((x) => x.id === ch.circuit), m = CH.data[ch.id] || 0;
      const tags = [`${ch.laps} laps`, `Start P${ch.grid}`, ch.mode === 'strategy' ? 'Strategist' : 'Driver', ch.tod === 'night' ? 'Night' : '', ch.rain ? 'Rain' : '', ch.wear ? `Tyres ${ch.wear}% worn` : ''].filter(Boolean);
      return `<button class="ch-card${m ? ' done' : ''}" data-c="${ch.id}" style="--c:${t.color}"><i></i>
        <div class="ch-top"><span class="ch-ic">${ch.icon}</span><div><b>${esc(ch.title)}</b><small>${c.flag || '◆'} ${esc(c.name)} · ${esc(t.name)}</small></div><em class="ch-medal" title="${m ? MNAME[m] : 'No medal yet'}">${m ? MEDAL[m] : '—'}</em></div>
        <p>${esc(ch.brief)}</p>
        <div class="ch-tags">${tags.map((x) => `<span>${x}</span>`).join('')}</div>
        <div class="ch-goals">${[0, 1, 2].map((k) => `<span class="${m > k ? 'got' : ''}">${MEDAL[k + 1]} ${posTxt(ch.goal[k])}</span>`).join('')}</div></button>`;
    }).join('');
    $('chGrid').querySelectorAll('[data-c]').forEach((b) => (b.onclick = () => this.startChallenge(b.dataset.c)));
  };
  UI.startChallenge = function (id) {
    const ch = LIST.find((x) => x.id === id); if (!ch) return;
    PW.Audio.beep(990, 0.1, 0.1);
    $('chalScreen').classList.add('hidden');
    this.sel.team = ch.team;
    this.loadAndStart(CH.cfg(ch));
  };

  // ================================================================ hooks
  const baseAct = UI.menuAct;
  UI.menuAct = function (act) { if (act === 'chal') { PW.Audio.beep(660, 0.08, 0.1); return this.openChallenges(); } return baseAct.call(this, act); };

  const baseLoad = UI.loadAndStart;
  UI.loadAndStart = function (cfg) {
    baseLoad.call(this, cfg);
    const ch = cfg.challenge && LIST.find((x) => x.id === cfg.challenge.id);
    if (ch) $('ldPlace').textContent = `Challenge · ${ch.title}`;
  };

  const baseStart = UI.start;
  UI.start = function (cfg) {
    baseStart.call(this, cfg);
    const ch = cfg.challenge && LIST.find((x) => x.id === cfg.challenge.id);
    if (!ch || !this.race) return;
    this.chalCfg = cfg;
    $('hdrCircuit').textContent = `Challenge · ${ch.title}`;
    const goal = `${MEDAL[3]} ${posTxt(ch.goal[2])}   ${MEDAL[2]} ${posTxt(ch.goal[1])}   ${MEDAL[1]} ${posTxt(ch.goal[0])}`;
    this.race.say(`Challenge: ${ch.brief}`, 'player', this.race.player);
    if (cfg.mode === 'drive') this.flashDrive(`${ch.title.toUpperCase()} · ${goal}`, 'info', 4200);
  };

  const baseResults = UI.showResults;
  UI.showResults = function () {
    baseResults.call(this);
    const cfg = this.cfg, ch = cfg && cfg.challenge && LIST.find((x) => x.id === cfg.challenge.id);
    if (!ch || !this.race) return;
    const P = this.race.player, pos = P && P.state === 'fin' ? this.race.positionOf(P) : 0, m = CH.medalFor(ch, pos);
    const prev = CH.data[ch.id] || 0;
    if (!this.race.chalRecorded) { this.race.chalRecorded = true; if (m > prev) { CH.data[ch.id] = m; CH.save(); } }
    const you = document.querySelector('#resultCard .res-you');
    const next = m < 3 ? `Next: ${MEDAL[m + 1]} ${MNAME[m + 1]} for ${posTxt(ch.goal[m])}.` : 'Gold! Challenge mastered.';
    if (you && !you.querySelector('.ch-res')) you.insertAdjacentHTML('beforeend', `<div class="ch-res${m ? ' win' : ''}"><span>${m ? MEDAL[m] : '✘'}</span><div><b>${m ? `${MNAME[m]} medal` : 'No medal'}${m > prev ? (prev ? ' · new best!' : '') : ''}</b><small>${esc(ch.title)} · ${pos ? `finished P${pos}` : 'did not finish'}. ${next}</small></div></div>`);
    const foot = document.querySelector('#resultCard .res-foot');
    if (foot) {
      foot.querySelectorAll('#resAgain, #resSetup').forEach((b) => b.remove());
      if (!foot.querySelector('#resChal')) {
        const retry = document.createElement('button'); retry.className = 'ghost'; retry.id = 'resRetry'; retry.textContent = '↻ Retry';
        retry.onclick = () => { this.reel = null; this.loadAndStart({ ...this.chalCfg, seed: undefined }); };
        const b = document.createElement('button'); b.className = 'primary'; b.id = 'resChal'; b.textContent = 'Challenges ▸';
        b.onclick = () => { this.reel = null; this.leaveRace(); $('resultModal').classList.add('hidden'); this.showMenu(false); this.openChallenges(); };
        foot.append(retry, b);
      }
    }
  };

  // pause menu "Restart" keeps the challenge set-up
  const baseInit = UI.init;
  UI.init = function () {
    baseInit.call(this);
    this.buildChallenges();
    const r = $('pRestart');
    if (r) { const old = r.onclick; r.onclick = () => { if (this.cfg && this.cfg.challenge && this.chalCfg) { $('pauseMenu').classList.add('hidden'); this.loadAndStart({ ...this.chalCfg }); } else old.call(r); }; }
  };
})(window.PW);
