// PITWALL — career mode. Create a driver, sign for a backmarker team, race
// season after season. The team sets a target for every race; beating it
// raises your driver rating (which makes you faster) and your reputation
// (which brings contract offers from better teams at the end of each season).
// Your team develops the car with an upgrade after each round; rivals develop too.
(function (PW) {
  const UI = PW.UI, $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
  const KEY = 'pitwall.career.v1';
  const WX = ['dry', 'dry', 'mixed', 'dry', 'mixed', 'wet', 'dry', 'mixed'];
  const TODS = ['day', 'golden', 'day', 'dusk', 'day', 'night'];
  const LENGTHS = [['europe', '6 races'], ['season26', '2026 season · 24'], ['world', '2024 order · 24'], ['full', 'All 28']];

  const CA = (PW.Career = { data: null });
  CA.load = function () { try { CA.data = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { /* storage blocked */ } return CA.data; };
  CA.save = function () { try { localStorage.setItem(KEY, JSON.stringify(CA.data)); } catch (e) { /* session only */ } };
  CA.clear = function () { CA.data = null; try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ } };

  // teams ranked by current pace (own upgrades and rival development included)
  CA.ranking = function () {
    const d = CA.data;
    const pace = (t) => t.perf + ((d && d.dev[t.id]) || 0) + (d && t.id === d.team ? d.upg.perf : 0);
    return PW.TEAMS.slice().sort((a, b) => pace(a) - pace(b));
  };
  CA.teamRank = (id) => CA.ranking().findIndex((t) => t.id === id);
  CA.target = (id) => Math.min(18, CA.teamRank(id) * 2 + 2); // top team: P2, backmarkers: P18
  CA.repNeeded = (id) => Math.max(0, (9 - PW.TEAMS.findIndex((t) => t.id === id)) * 10); // best team needs 90
  CA.skill = (rating) => +((78 - rating) * 0.015).toFixed(3); // rating 68 → +0.15 s, 90 → −0.18 s
  CA.playerId = () => PW.TEAMS.findIndex((t) => t.id === CA.data.team) * 2;
  CA.done = () => CA.data && CA.data.round >= CA.data.rounds.length;
  CA.needsUpgrade = () => CA.data && !CA.done() && CA.data.round > 0 && CA.data.upg.picks.length < CA.data.round;

  function makeRounds(cal, seed) {
    const r = PW.rng(seed);
    return (PW.CALENDARS[cal] || PW.CALENDARS.europe).ids.map((id, i) => {
      const def = PW.CIRCUITS.find((c) => c.id === id);
      return { circuit: id, weather: WX[Math.floor(r() * WX.length)], tod: def.nightRace || TODS[(i + Math.floor(r() * 3)) % TODS.length] };
    });
  }
  CA.create = function (o) {
    const seed = (Math.random() * 2 ** 31) | 0;
    CA.data = {
      v: 1, seed, driver: { name: o.name, code: o.code, num: o.num, rating: 66, rep: 5, wins: 0, podiums: 0, poles: 0, races: 0, points: 0 },
      season: 1, team: o.team, calendar: o.calendar, laps: o.laps, rounds: makeRounds(o.calendar, seed), round: 0, results: [], last: null,
      upg: { perf: 0, wearMul: 1, stopMul: 1, picks: [] }, dev: Object.fromEntries(PW.TEAMS.map((t) => [t.id, 0])), history: [], offers: null,
    };
    CA.save();
  };

  CA.raceCfg = function (sel) {
    const d = CA.data, r = d.rounds[d.round];
    return {
      ...sel, event: 'career', mode: 'drive', circuit: r.circuit, team: d.team, laps: d.laps, weather: r.weather, tod: r.tod, autoEngineer: false,
      career: { name: d.driver.name, code: d.driver.code, num: d.driver.num, skill: CA.skill(d.driver.rating), dev: d.dev, upg: d.upg, round: d.round, of: d.rounds.length },
    };
  };

  // store a finished race and move the driver's rating and reputation
  CA.record = function (race, ratings) {
    const d = CA.data;
    if (!d || race.careerRecorded || CA.done()) return null;
    race.careerRecorded = true;
    const order = race.order(), fl = race.fastest && race.fastest.car, P = race.player;
    const res = order.map((c, i) => {
      const fin = c.state === 'fin', pts = (fin ? PW.POINTS[i] || 0 : 0) + (fin && c === fl && i < 10 ? 1 : 0);
      return { id: c.id, pos: fin ? i + 1 : null, dnf: !fin, pts };
    });
    const me = res.find((x) => x.id === P.id), target = CA.target(d.team);
    const mark = ((ratings || []).find((x) => x.id === P.id) || {}).rating ?? 6;
    const delta = me.dnf ? -6 : target - me.pos;
    const dRating = +PW.clamp(delta * 0.35 + (mark - 6) * 0.6, -2, 3).toFixed(1);
    const dRep = Math.round(PW.clamp(delta * 1.2 + me.pts * 0.3 + (me.pos === 1 ? 6 : 0), -6, 12));
    const D = d.driver;
    D.rating = +PW.clamp(D.rating + dRating, 40, 99).toFixed(1);
    D.rep = PW.clamp(D.rep + dRep, 0, 100);
    D.races++; D.points += me.pts; if (me.pos === 1) D.wins++; if (me.pos && me.pos <= 3) D.podiums++; if (P.grid === 1) D.poles++;
    d.results.push({ circuit: d.rounds[d.round].circuit, res });
    d.last = { circuit: d.rounds[d.round].circuit, pos: me.pos, target, dRating, dRep, mark, pts: me.pts };
    d.round++;
    for (const t of PW.TEAMS) if (t.id !== d.team) d.dev[t.id] += -0.07 + Math.random() * 0.1;
    if (CA.done()) d.offers = CA.makeOffers();
    CA.save();
    return d.last;
  };

  CA.pickUpgrade = function (id) {
    const u = CA.data.upg;
    if (id === 'aero') u.perf -= 0.12; else if (id === 'tyres') u.wearMul *= 0.92; else if (id === 'crew') u.stopMul *= 0.85;
    u.picks.push(id); CA.save();
  };

  // standings from the stored results
  CA.standings = function () {
    const d = CA.data, pid = CA.playerId(), drv = new Map(), tm = new Map();
    PW.TEAMS.forEach((t, ti) => t.drivers.forEach((dr, di) => {
      const id = ti * 2 + di, me = id === pid;
      drv.set(id, { id, name: me ? d.driver.name : dr[0], code: me ? d.driver.code : dr[1], team: t, pts: 0, wins: 0, me });
    }));
    PW.TEAMS.forEach((t) => tm.set(t.id, { team: t, pts: 0, wins: 0, me: t.id === d.team }));
    for (const r of d.results) for (const x of r.res) {
      const a = drv.get(x.id); if (!a) continue;
      a.pts += x.pts; if (x.pos === 1) a.wins++;
      const b = tm.get(a.team.id); b.pts += x.pts; if (x.pos === 1) b.wins++;
    }
    const sort = (l) => l.sort((a, b) => b.pts - a.pts || b.wins - a.wins).map((r, i) => ({ ...r, rank: i + 1 }));
    return { drivers: sort([...drv.values()]), teams: sort([...tm.values()]) };
  };

  // end of season: who wants you
  CA.makeOffers = function () {
    const d = CA.data, rep = d.driver.rep, cur = d.team;
    const st = CA.standings(), myPos = st.drivers.find((r) => r.me).rank;
    const offers = [];
    for (const t of PW.TEAMS) {
      if (t.id === cur) continue;
      const need = CA.repNeeded(t.id);
      if (need <= rep + 4) offers.push({ team: t.id, years: need >= 60 ? 1 : 2, need });
    }
    offers.sort((a, b) => b.need - a.need);
    const list = offers.slice(0, 3);
    const keep = rep >= CA.repNeeded(cur) - 15 || myPos <= 10; // your team keeps you unless it went badly
    if (keep) list.unshift({ team: cur, years: 2, need: CA.repNeeded(cur), stay: true });
    if (!list.length) list.push({ team: PW.TEAMS[PW.TEAMS.length - 1].id, years: 1, need: 0 });
    return list;
  };

  CA.newSeason = function (teamId) {
    const d = CA.data, st = CA.standings(), me = st.drivers.find((r) => r.me), myTeam = st.teams.find((r) => r.me);
    d.history.push({ season: d.season, team: d.team, pos: me.rank, pts: me.pts, wins: me.wins, teamPos: myTeam.rank });
    const moved = teamId !== d.team;
    d.season++; d.team = teamId; d.round = 0; d.results = []; d.last = null; d.offers = null;
    d.rounds = makeRounds(d.calendar, d.seed + d.season * 7919);
    d.upg = moved ? { perf: 0, wearMul: 1, stopMul: 1, picks: [] } : { perf: d.upg.perf * 0.5, wearMul: 1 - (1 - d.upg.wearMul) * 0.5, stopMul: 1 - (1 - d.upg.stopMul) * 0.5, picks: [] };
    for (const k in d.dev) d.dev[k] *= 0.4; // new regulations reset most of last year's gains
    CA.save();
  };

  // ================================================================ screens
  UI.buildCareer = function () {
    const el = document.createElement('div');
    el.className = 'opts career hidden'; el.id = 'careerScreen';
    el.innerHTML = `<header class="opts-top"><button class="opts-back" id="crBack" aria-label="Back">‹</button><div class="opts-title"><span>👤</span>CAREER</div><div class="cr-season" id="crSeason"></div></header>
      <div class="cr-body" id="crBody"></div>`;
    document.body.appendChild(el);
    $('crBack').onclick = () => { this.closeCareer(); this.showMenu(false); };
  };
  UI.closeCareer = function () { $('careerScreen').classList.add('hidden'); };
  UI.openCareer = function () {
    this.hideMenu();
    ['setupModal', 'resultModal', 'pauseMenu', 'qualiModal'].forEach((id) => $(id) && $(id).classList.add('hidden'));
    $('careerScreen').classList.remove('hidden');
    if (!CA.load()) return this.careerCreate();
    this.sel.team = CA.data.team;
    if (this.showroomOn) try { PW.Showroom.setTeam(CA.data.team); } catch (e) { /* ignore */ }
    if (CA.done()) return this.careerSeasonEnd();
    if (CA.needsUpgrade()) return this.careerUpgrade();
    this.careerHub();
  };

  // ---- new driver
  UI.careerCreate = function () {
    $('crSeason').textContent = 'NEW DRIVER';
    const starters = PW.TEAMS.slice(-3).reverse();
    const f = { name: '', code: '', num: 27, team: starters[0].id, calendar: 'europe', laps: 10 };
    const nums = [2, 4, 7, 9, 11, 14, 17, 22, 27, 33, 44, 51, 63, 71, 77, 81, 99];
    $('crBody').innerHTML = `<div class="cr-create">
      <div class="cr-card"><h3>Your driver</h3>
        <label class="cr-f"><span>Name</span><input id="crName" maxlength="22" placeholder="e.g. Sahil Dubey" autocomplete="off"></label>
        <label class="cr-f"><span>Code</span><input id="crCode" maxlength="3" placeholder="DUB" autocomplete="off"></label>
        <div class="cr-f"><span>Number</span><div class="cr-nums" id="crNums">${nums.map((n) => `<button data-n="${n}">${n}</button>`).join('')}</div></div>
      </div>
      <div class="cr-card"><h3>First contract</h3><p class="muted">Only the smallest teams will take a rookie. Prove yourself and the big teams will call.</p>
        <div class="cr-offers" id="crStart">${starters.map((t) => `<button class="cr-offer" data-t="${t.id}" style="--c:${t.color}"><i></i><b>${esc(t.name)}</b><span>Seat: replaces ${esc(t.drivers[0][0])}</span><em>Rookie seat</em></button>`).join('')}</div>
      </div>
      <div class="cr-card"><h3>Seasons</h3>
        <div class="cr-f"><span>Season length</span><div class="seg" id="crCal">${LENGTHS.map(([k, n]) => `<button data-v="${k}">${n}</button>`).join('')}</div></div>
        <div class="cr-f"><span>Race distance</span><div class="seg" id="crLaps">${[5, 10, 15, 25].map((n) => `<button data-v="${n}">${n} laps</button>`).join('')}</div></div>
      </div>
      <div class="cr-go"><span class="muted" id="crErr"></span><button class="opts-continue" id="crSign">SIGN CONTRACT ▸</button></div>
    </div>`;
    const mark = () => {
      $('crNums').querySelectorAll('button').forEach((b) => b.classList.toggle('on', +b.dataset.n === f.num));
      $('crStart').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.t === f.team));
      $('crCal').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === f.calendar));
      $('crLaps').querySelectorAll('button').forEach((b) => b.classList.toggle('on', +b.dataset.v === f.laps));
    };
    $('crNums').onclick = (e) => { const b = e.target.closest('button'); if (b) { f.num = +b.dataset.n; mark(); } };
    $('crStart').onclick = (e) => { const b = e.target.closest('button'); if (b) { f.team = b.dataset.t; mark(); if (this.showroomOn) PW.Showroom.setTeam(f.team); } };
    $('crCal').onclick = (e) => { const b = e.target.closest('button'); if (b) { f.calendar = b.dataset.v; mark(); } };
    $('crLaps').onclick = (e) => { const b = e.target.closest('button'); if (b) { f.laps = +b.dataset.v; mark(); } };
    $('crName').oninput = () => {
      const last = $('crName').value.trim().split(/\s+/).pop() || '';
      if (!$('crCode').dataset.touched) $('crCode').value = last.replace(/[^a-z]/gi, '').slice(0, 3).toUpperCase();
    };
    $('crCode').oninput = () => { $('crCode').dataset.touched = 1; $('crCode').value = $('crCode').value.replace(/[^a-z]/gi, '').toUpperCase(); };
    $('crSign').onclick = () => {
      const name = $('crName').value.trim(), code = $('crCode').value.trim().toUpperCase();
      if (name.length < 2) { $('crErr').textContent = 'Enter your driver name.'; return $('crName').focus(); }
      if (!/^[A-Z]{3}$/.test(code)) { $('crErr').textContent = 'The code needs three letters.'; return $('crCode').focus(); }
      CA.create({ ...f, name, code });
      PW.Audio.beep(1320, 0.2, 0.1);
      this.sel.team = f.team;
      this.openCareer();
    };
    mark();
    if (this.showroomOn) PW.Showroom.setTeam(f.team);
  };

  // ---- hub
  UI.careerHub = function (tab) {
    const d = CA.data, D = d.driver, team = PW.TEAMS.find((t) => t.id === d.team), r = d.rounds[d.round];
    const def = PW.CIRCUITS.find((c) => c.id === r.circuit), st = CA.standings(), me = st.drivers.find((x) => x.me), mt = st.teams.find((x) => x.me);
    const target = CA.target(d.team), wxI = { dry: '☀ Dry', mixed: '⛅ Changeable', wet: '⛈ Wet' }[r.weather];
    const L = d.last;
    $('crSeason').textContent = `SEASON ${d.season} · ROUND ${d.round + 1}/${d.rounds.length}`;
    tab = tab || this.crTab || 'drivers'; this.crTab = tab;
    const rows = (tab === 'drivers' ? st.drivers : st.teams);
    const show = rows.filter((x, i) => i < 10 || x.me);
    $('crBody').innerHTML = `<div class="cr-hub">
      <div class="cr-card cr-driver" style="--c:${team.color}">
        <div class="cr-num">${D.num}</div>
        <div class="cr-who"><small>${esc(team.name)}</small><b>${esc(D.name)}</b><span>${esc(D.code)} · Season ${d.season}</span></div>
        <div class="cr-meter"><span>Driver rating</span><b>${D.rating.toFixed(0)}</b><i><u style="width:${D.rating}%"></u></i></div>
        <div class="cr-meter rep"><span>Reputation</span><b>${Math.round(D.rep)}</b><i><u style="width:${D.rep}%"></u></i></div>
        <div class="cr-stats"><div><b>${D.races}</b><small>Races</small></div><div><b>${D.wins}</b><small>Wins</small></div><div><b>${D.podiums}</b><small>Podiums</small></div><div><b>${D.poles}</b><small>Poles</small></div></div>
        ${L ? `<div class="cr-last"><small>LAST RACE · ${esc(PW.CIRCUITS.find((c) => c.id === L.circuit).name)}</small><b>${L.pos ? 'P' + L.pos : 'DNF'}</b> <span>target P${L.target}</span><em class="${L.dRating >= 0 ? 'up' : 'dn'}">${L.dRating >= 0 ? '+' : ''}${L.dRating} rating</em><em class="${L.dRep >= 0 ? 'up' : 'dn'}">${L.dRep >= 0 ? '+' : ''}${L.dRep} rep</em></div>` : ''}
      </div>
      <div class="cr-card cr-next">
        <small>NEXT RACE · ROUND ${d.round + 1} OF ${d.rounds.length}</small>
        <h2>${def.flag || '◆'} ${esc(def.name)}</h2><div class="muted">${esc(def.place)}</div>
        <div class="cr-chips"><span>${wxI}</span><span>${d.laps} laps</span><span>${r.tod === 'night' ? '🌙 Night' : r.tod === 'dusk' ? '🌆 Twilight' : r.tod === 'golden' ? '🌇 Golden hour' : '☀ Day'}</span></div>
        <div class="cr-target"><small>TEAM TARGET</small><b>P${target} or better</b><span>${esc(team.name)} is the ${['fastest', '2nd fastest', '3rd fastest'][CA.teamRank(d.team)] || (CA.teamRank(d.team) + 1) + 'th fastest'} car right now</span></div>
        <div class="cr-now"><div><small>You</small><b>P${me.rank}</b><span>${me.pts} pts</span></div><div><small>Team</small><b>P${mt.rank}</b><span>${mt.pts} pts</span></div></div>
        <button class="opts-continue" id="crRace">RACE WEEKEND ▸</button>
        <button class="ghost small" id="crQuit">Retire driver…</button>
      </div>
      <div class="cr-card cr-table">
        <div class="cr-tabs"><button data-t="drivers" class="${tab === 'drivers' ? 'on' : ''}">Drivers</button><button data-t="teams" class="${tab === 'teams' ? 'on' : ''}">Teams</button></div>
        <table>${show.map((x) => `<tr class="${x.me ? 'me' : ''}"><td>${x.rank}</td><td><i style="background:${x.team.color}"></i>${esc(tab === 'drivers' ? x.name : x.team.name)}</td><td>${x.pts}</td></tr>`).join('')}</table>
        ${d.history.length ? `<div class="cr-hist"><small>PAST SEASONS</small>${d.history.map((h) => `<div>S${h.season} · ${esc(PW.TEAMS.find((t) => t.id === h.team).name)} · P${h.pos} (${h.pts} pts)</div>`).join('')}</div>` : ''}
      </div>
    </div>`;
    $('crRace').onclick = () => this.careerWeekend();
    $('crQuit').onclick = () => { if (confirm('Retire this driver? The career is deleted and cannot be recovered.')) { CA.clear(); this.careerCreate(); } };
    $('crBody').querySelectorAll('.cr-tabs button').forEach((b) => (b.onclick = () => this.careerHub(b.dataset.t)));
  };

  // ---- race weekend: car setup + settings, then the race (qualifying first if it's on)
  UI.careerWeekend = function () {
    const d = CA.data;
    Object.assign(this.sel, { event: 'career', mode: 'drive', team: d.team, circuit: d.rounds[d.round].circuit });
    this.closeCareer();
    this.openWizard();
  };

  // ---- upgrade after a round
  UI.careerUpgrade = function () {
    const d = CA.data;
    $('crSeason').textContent = `SEASON ${d.season} · AFTER ROUND ${d.round}`;
    $('crBody').innerHTML = `<div class="cr-up"><h2>Factory upgrade</h2><p class="muted">The engineers have budget for one development package before the next race. It stays on the car while you drive for ${esc(PW.TEAMS.find((t) => t.id === d.team).name)}.</p>
      <div class="cr-offers">${PW.UPGRADES.map((u) => `<button class="cr-offer up" data-u="${u.id}"><span class="cr-ic">${u.icon}</span><b>${u.name}</b><span>${u.desc}</span></button>`).join('')}</div></div>`;
    $('crBody').querySelectorAll('[data-u]').forEach((b) => (b.onclick = () => { CA.pickUpgrade(b.dataset.u); PW.Audio.beep(1100, 0.12, 0.08); this.careerHub(); }));
  };

  // ---- season end: offers
  UI.careerSeasonEnd = function () {
    const d = CA.data, st = CA.standings(), me = st.drivers.find((x) => x.me), mt = st.teams.find((x) => x.me);
    d.offers = d.offers || CA.makeOffers(); CA.save();
    $('crSeason').textContent = `SEASON ${d.season} COMPLETE`;
    const champ = me.rank === 1;
    $('crBody').innerHTML = `<div class="cr-up">
      <h2>${champ ? '🏆 World Champion!' : `Season ${d.season}: P${me.rank} in the championship`}</h2>
      <p class="muted">${me.pts} points · ${me.wins} win${me.wins === 1 ? '' : 's'} · your team finished P${mt.rank} of ${st.teams.length}. Reputation ${Math.round(d.driver.rep)}, driver rating ${d.driver.rating.toFixed(0)}.</p>
      <h3>Contract offers for season ${d.season + 1}</h3>
      <div class="cr-offers">${d.offers.map((o) => { const t = PW.TEAMS.find((x) => x.id === o.team); return `<button class="cr-offer" data-t="${t.id}" style="--c:${t.color}"><i></i><b>${esc(t.name)}</b><span>${o.stay ? 'Stay: contract extension' : 'New team: wants you for next season'}</span><em>${['Front-runner', 'Front-runner', 'Podium contender', 'Points regular', 'Points regular', 'Midfield', 'Midfield', 'Backmarker', 'Backmarker', 'Backmarker'][PW.TEAMS.indexOf(t)]}</em></button>`; }).join('')}</div>
      <p class="muted">Better teams want a higher reputation: beat your team's target in every race to get noticed.</p></div>`;
    $('crBody').querySelectorAll('[data-t]').forEach((b) => (b.onclick = () => {
      CA.newSeason(b.dataset.t); PW.Audio.beep(1320, 0.2, 0.1);
      this.sel.team = b.dataset.t; if (this.showroomOn) PW.Showroom.setTeam(b.dataset.t);
      this.careerHub();
    }));
  };

  // ================================================================ hooks
  const baseSteps = UI.wizSteps;
  UI.wizSteps = function () { return this.sel.event === 'career' ? ['setup', 'options'] : baseSteps.call(this); };
  const baseApply = UI.wizApply;
  UI.wizApply = function () {
    baseApply.call(this);
    if (this.sel.event !== 'career') return;
    $('wizTitle').textContent = `Career · Round ${CA.data.round + 1}`;
    [this.wz.laps, this.wz.wx, this.wz.tod].forEach((x) => x.classList.add('hidden'));
    $('startBtn').textContent = 'Go to the track ▸';
  };
  const baseGo = UI.wizGo;
  UI.wizGo = function (d) {
    if (this.sel.event === 'career' && this.wzStep + d < 0) { $('setupModal').classList.add('hidden'); return this.openCareer(); }
    return baseGo.call(this, d);
  };
  const baseAct = UI.menuAct;
  UI.menuAct = function (act) { if (act === 'career') { PW.Audio.beep(660, 0.08, 0.1); return this.openCareer(); } return baseAct.call(this, act); };

  const baseResults = UI.showResults;
  UI.showResults = function () {
    baseResults.call(this);
    if (!this.cfg || !this.cfg.career || !CA.load()) return;
    const L = this.race.careerRecorded ? CA.data.last : CA.record(this.race, PW.Ratings.compute(this.race));
    const you = document.querySelector('#resultCard .res-you');
    if (L && you && !you.querySelector('.cr-res')) you.insertAdjacentHTML('beforeend', `<div class="cr-res">Team target P${L.target}: ${L.pos && L.pos <= L.target ? '✔ beaten' : '✘ missed'} · <b class="${L.dRating >= 0 ? 'up' : 'dn'}">${L.dRating >= 0 ? '+' : ''}${L.dRating} rating</b> · <b class="${L.dRep >= 0 ? 'up' : 'dn'}">${L.dRep >= 0 ? '+' : ''}${L.dRep} reputation</b></div>`);
    const foot = document.querySelector('#resultCard .res-foot');
    if (foot) {
      foot.querySelectorAll('#resAgain, #resSetup').forEach((b) => b.remove());
      if (!foot.querySelector('#resCareer')) {
        const b = document.createElement('button'); b.className = 'primary'; b.id = 'resCareer'; b.textContent = CA.done() ? 'Season review ▸' : 'Career hub ▸';
        b.onclick = () => { this.reel = null; this.leaveRace(); $('resultModal').classList.add('hidden'); this.showMenu(false); this.openCareer(); };
        foot.appendChild(b);
      }
    }
  };

  // the profile badge on the main menu shows your career driver
  const baseRefresh = UI.refreshMenu;
  UI.refreshMenu = function () {
    baseRefresh.call(this);
    const d = CA.load(); if (!d) return;
    const b = document.querySelector('#msProfile .pf-main > b'); if (b) b.textContent = d.driver.name;
  };

  const baseInit = UI.init;
  UI.init = function () {
    baseInit.call(this);
    this.buildCareer();
    const realStart = $('startBtn').onclick;
    $('startBtn').onclick = () => (this.sel.event === 'career' && CA.load() ? this.loadAndStart(CA.raceCfg({ ...this.sel })) : realStart());
  };
})(window.PW);
