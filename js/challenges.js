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
    { id: 'wing', icon: '🩹', title: 'Broken wing', circuit: 'barcelona', team: 'hel', laps: 6, grid: 4, tyre: 'M', dmg: { fwL: 0.7, fwR: 0.25 }, goal: [12, 8, 5],
      brief: 'Contact at the start cost you half the front wing. Box for a new nose, or nurse it and fight the understeer?' },
    { id: 'sc', icon: '🚨', title: 'Safety car restart', circuit: 'jeddah', team: 'vor', tod: 'night', laps: 6, grid: 6, tyre: 'M', scLap: 2, goal: [5, 3, 1],
      brief: 'A safety car comes out on lap 2 and bunches the field. Get the restart right and the leaders are yours.' },
    { id: 'fuel', icon: '⛽', title: 'Fuel saver', circuit: 'baku', team: 'fer', mode: 'strategy', laps: 12, grid: 7, tyre: 'M', fuel: 0.95, goal: [8, 5, 3],
      brief: 'Strategist mode. The car is 5% short of fuel. Use Conserve (3) for about half the race, or the car stops before the flag.' },
    { id: 'classic', icon: '⏪', title: 'Back to 2024', circuit: 'suzuka', team: 'aur', era: '2024', laps: 5, grid: 8, tyre: 'S', goal: [5, 3, 1],
      brief: 'The 2024 cars: DRS from lap 3, within a second at the detection point. Through the Esses and up to the front.' },
    { id: 'raw', icon: '🎮', title: 'No assists', circuit: 'redbull', team: 'vor', assist: 'off', laps: 5, grid: 3, tyre: 'S', goal: [3, 2, 1],
      brief: 'Braking and steering help switched off. Short lap, steep hills, heavy braking zones: it is all on you.' },
    { id: 'hards', icon: '🧱', title: 'Tyre whisperer', circuit: 'hungaroring', team: 'sol', mode: 'strategy', laps: 18, grid: 8, tyre: 'H', fieldTyre: 'S', stopRule: true, goal: [7, 5, 3],
      brief: 'Strategist mode. You start on hards, the field on softs. Run long, wait for them to stop, then pounce.' },
    { id: 'banked', icon: '🌅', title: 'Golden hour banking', circuit: 'zandvoort', team: 'mer', tod: 'golden', laps: 5, grid: 12, tyre: 'S', goal: [10, 8, 6],
      brief: 'Low sun over the dunes, and two banked corners that let you carry far more speed than it looks.' },
    { id: 'strip', icon: '🎰', title: 'Strip sprint', circuit: 'vegas', team: 'tit', tod: 'night', laps: 4, grid: 16, tyre: 'S', goal: [14, 11, 8],
      brief: 'Neon, cold tarmac and a two-kilometre straight. Gamble on late braking at the end of it.' },
    { id: 'storm', icon: '⛈', title: 'Storm front', circuit: 'madring', team: 'nov', laps: 7, grid: 9, tyre: 'M', rain: [{ start: 2.2, dur: 2.6, inten: 0.95 }], goal: [7, 5, 3],
      brief: 'A short, violent storm hits mid-race and then clears. Inters, or sit it out on slicks and hope?' },
    { id: 'shootout', icon: '⚡', title: 'Two-lap shootout', circuit: 'melbourne', team: 'aur', laps: 2, grid: 4, tyre: 'S', goal: [3, 2, 1],
      brief: 'Two laps around Albert Park. No time to wait: every corner is a chance to pass.' },
  ];
  const CH = (PW.Challenges = { LIST, data: {} });
  try { CH.data = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { CH.data = {}; }
  CH.save = () => { try { localStorage.setItem(KEY, JSON.stringify(CH.data)); } catch (e) { /* storage blocked */ } };
  CH.medalFor = (ch, pos) => (pos ? (pos <= ch.goal[2] ? 3 : pos <= ch.goal[1] ? 2 : pos <= ch.goal[0] ? 1 : 0) : 0);
  CH.total = () => LIST.reduce((a, ch) => a + (CH.data[ch.id] || 0), 0);

  // ---- daily challenge: a new scenario every day, the same for everyone on that date
  const pad = (n) => String(n).padStart(2, '0');
  CH.dayKey = (d = new Date()) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
  const TWISTS = [
    { tag: null, brief: 'A straight fight from the grid slot the dice gave you.' },
    { tag: 'Rain', rain: [{ start: 1.4, dur: 12, inten: 0.8 }], brief: 'Rain arrives early in the race. Time your switch to intermediates.' },
    { tag: 'Worn tyres', wear: 45, brief: 'Your tyres are already half worn. Look after them or pit early.' },
    { tag: 'Safety car', scLap: 2, brief: 'A safety car comes out on lap 2 and bunches the field up. Be ready for the restart.' },
    { tag: 'Hard tyres', tyre: 'H', fieldTyre: 'S', brief: 'You start on hards against a field on softs. Survive the first laps, then strike.' },
  ];
  CH.daily = function (key = CH.dayKey()) {
    const r = PW.rng(+key * 7 + 13), pick = (a) => a[Math.floor(r() * a.length) % a.length];
    const circs = PW.CIRCUITS.filter((c) => !c.hidden), c = pick(circs);
    const ti = Math.floor(r() * PW.TEAMS.length) % PW.TEAMS.length, team = PW.TEAMS[ti];
    const grid = 4 + Math.floor(r() * 17), laps = 4 + Math.floor(r() * 3), tod = pick(['day', 'day', 'day', 'golden', 'dusk', 'night']);
    const tw = pick(TWISTS);
    // targets: halfway between where you start and where this car would naturally finish
    const base = Math.round((grid + (ti * 2 + 1.5)) / 2), gold = PW.clamp(base - 3, 1, 16);
    const d = `${key.slice(6)}/${key.slice(4, 6)}`;
    return { id: 'daily', day: key, icon: '🎲', title: `Daily challenge · ${d}`, circuit: c.id, team: team.id, laps, grid, tyre: tw.tyre || pick(['S', 'M']), tod: tod === 'day' ? undefined : tod,
      wear: tw.wear, fieldTyre: tw.fieldTyre, rain: tw.rain, scLap: tw.scLap, stopRule: false, twist: tw.tag,
      goal: [Math.min(20, gold + 4), Math.min(20, gold + 2), gold], brief: `${team.name} at ${c.name}, from P${grid}. ${tw.brief}` };
  };
  CH.find = (id, day) => (id === 'daily' ? CH.daily(day) : LIST.find((x) => x.id === id));
  const ofCfg = (cfg) => cfg && cfg.challenge && CH.find(cfg.challenge.id, cfg.challenge.day);
  const medalKey = (ch) => (ch.id === 'daily' ? 'daily:' + ch.day : ch.id);
  CH.streak = function () { // days in a row with a daily medal, ending today (or yesterday if today isn't done yet)
    const d = new Date(); let n = 0;
    if (!CH.data['daily:' + CH.dayKey(d)]) d.setDate(d.getDate() - 1);
    while (CH.data['daily:' + CH.dayKey(d)] && n < 999) { n++; d.setDate(d.getDate() - 1); }
    return n;
  };
  CH.cfg = function (ch) {
    return {
      ...UI.sel, event: 'challenge', mode: ch.mode || 'drive', circuit: ch.circuit, team: ch.team, driver: 0, laps: ch.laps,
      weather: ch.rain ? 'mixed' : 'dry', tyre: ch.tyre, tod: ch.tod || 'day', season: undefined, career: undefined, autoEngineer: false,
      qualiDone: true, formation: false, livery: undefined, seed: undefined,
      ...(ch.era ? { era: ch.era } : {}), ...(ch.assist ? { assist: ch.assist } : {}),
      challenge: { id: ch.id, day: ch.day, grid: ch.grid, wear: ch.wear || 0, fieldTyre: ch.fieldTyre || null, rain: ch.rain || [], wet: ch.wet || 0, noStopRule: !ch.stopRule, fuel: ch.fuel || 0, dmg: ch.dmg || null, scLap: ch.scLap || 0 },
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
    const card = (ch) => {
      const t = PW.TEAMS.find((x) => x.id === ch.team), c = PW.CIRCUITS.find((x) => x.id === ch.circuit), m = CH.data[medalKey(ch)] || 0;
      const tags = [`${ch.laps} laps`, `Start P${ch.grid}`, ch.mode === 'strategy' ? 'Strategist' : 'Driver', ch.tod === 'night' ? 'Night' : '', ch.tod === 'golden' ? 'Golden hour' : '', ch.rain ? 'Rain' : '', ch.wear ? `Tyres ${ch.wear}% worn` : '', ch.tyre === 'H' ? 'Hard tyres' : '',
        ch.dmg ? 'Damaged wing' : '', ch.scLap ? 'Safety car' : '', ch.fuel ? 'Low fuel' : '', ch.era ? `${ch.era} cars` : '', ch.assist === 'off' ? 'Assists off' : '', ch.tod === 'dusk' ? 'Dusk' : ''].filter(Boolean);
      const streak = ch.id === 'daily' ? CH.streak() : 0;
      return `<button class="ch-card${m ? ' done' : ''}${ch.id === 'daily' ? ' daily' : ''}" data-c="${ch.id}" style="--c:${t.color}"><i></i>${ch.id === 'daily' ? `<span class="ch-new">NEW EVERY DAY${streak ? ` · 🔥 ${streak}-day streak` : ''}</span>` : ''}
        <div class="ch-top"><span class="ch-ic">${ch.icon}</span><div><b>${esc(ch.title)}</b><small>${c.flag || '◆'} ${esc(c.name)} · ${esc(t.name)}</small></div><em class="ch-medal" title="${m ? MNAME[m] : 'No medal yet'}">${m ? MEDAL[m] : '—'}</em></div>
        <p>${esc(ch.brief)}</p>
        <div class="ch-tags">${tags.map((x) => `<span>${x}</span>`).join('')}</div>
        <div class="ch-goals">${[0, 1, 2].map((k) => `<span class="${m > k ? 'got' : ''}">${MEDAL[k + 1]} ${posTxt(ch.goal[k])}</span>`).join('')}</div></button>`;
    };
    $('chGrid').innerHTML = card(CH.daily()) + LIST.map(card).join('');
    $('chGrid').querySelectorAll('[data-c]').forEach((b) => (b.onclick = () => this.startChallenge(b.dataset.c)));
  };
  UI.startChallenge = function (id) {
    const ch = CH.find(id); if (!ch) return;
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
    const ch = ofCfg(cfg);
    if (ch) $('ldPlace').textContent = `Challenge · ${ch.title}`;
  };

  const baseStart = UI.start;
  UI.start = function (cfg) {
    baseStart.call(this, cfg);
    const ch = ofCfg(cfg);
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
    const cfg = this.cfg, ch = ofCfg(cfg);
    if (!ch || !this.race) return;
    const P = this.race.player, pos = P && P.state === 'fin' ? this.race.positionOf(P) : 0, m = CH.medalFor(ch, pos);
    const mk = medalKey(ch), prev = CH.data[mk] || 0;
    if (!this.race.chalRecorded) { this.race.chalRecorded = true; if (m > prev) { CH.data[mk] = m; CH.save(); } }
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

  // scripted safety car: comes out once the leader starts the given lap
  const baseFrame = UI.frame;
  UI.frame = function (dt, ts) {
    baseFrame.call(this, dt, ts);
    const r = this.race, c = r && r.cfg.challenge;
    if (c && c.scLap && !r.chalSC && !this.startSeq && r.flag === 'green' && r.leaderLap >= c.scLap - 1 && r.leadDist > (c.scLap - 1) * r.track.L + r.track.L * 0.35) { r.chalSC = true; r.deploySC(); }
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
