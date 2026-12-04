// PITWALL — online races through the page's `room` capability (Claude-hosted
// version only). The lobby lists open rooms; a host opens a named room, players
// join and pick teams, the host picks the circuit and starts. Every player runs
// the race locally and shares their car through presence (~30 Hz); the other
// players' cars are "remote" cars positioned from that data. Equal cars, no AI.
(function (PW) {
  const UI = PW.UI, $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const NAME_KEY = 'pitwall.online.name';
  const MAXP = 10;

  const O = (PW.Online = { room: null, nr: null, code: null, host: false, raceId: 0, ready: null });
  O.ready = window.claude && typeof window.claude.use === 'function'
    ? window.claude.use('room').then((r) => (O.room = r)).catch(() => null)
    : Promise.resolve(null);

  const clean = (s, n) => String(s || '').replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁠-⁯﻿]/g, '').trim().slice(0, n);
  O.myName = () => {
    let n = ''; try { n = localStorage.getItem(NAME_KEY) || ''; } catch (e) { /* ignore */ }
    if (!n && PW.Career && PW.Career.load()) n = PW.Career.data.driver.name;
    return clean(n, 20) || 'Driver';
  };
  const codeOf = (name) => (clean(name, 20).split(/\s+/).pop() || 'DRV').replace(/[^a-z]/gi, '').slice(0, 3).toUpperCase().padEnd(3, 'X');
  const mpOf = (p) => (p && p.presence && typeof p.presence.mp === 'object' && p.presence.mp) || null;
  const teamOk = (id) => PW.TEAMS.some((t) => t.id === id);

  // ---------------------------------------------------------------- room plumbing
  O.lobbyAd = function () { // advertise an open room in the lobby so others can see it
    if (!O.room) return;
    O.room.presence({ host: O.host && O.code ? { code: O.code, name: O.myName(), n: O.nr ? O.players().length : 1, racing: !!(O.state && O.state.phase === 'race') } : null }).catch(() => {});
  };
  O.players = function () { // everyone in my named room, in a stable order
    if (!O.nr) return [];
    return O.nr.peers().filter((p) => mpOf(p) && p.kind === 'viewer').slice(0, MAXP).sort((a, b) => (a.peer < b.peer ? -1 : 1));
  };
  O.hostPeer = () => O.players().find((p) => mpOf(p).host);
  O.me = () => { const t = O.mine || {}; return { name: O.myName(), team: teamOk(t.team) ? t.team : UI.sel.team }; };
  O.pushMe = function (extra) {
    if (!O.nr) return;
    const me = O.me();
    O.nr.presence({ mp: { v: 1, name: me.name, team: me.team, host: O.host ? O.state : null, liv: PW.Livery ? PW.Livery.active() : null, ...(extra || {}) } }).catch(() => {});
  };

  O.join = async function (code, asHost) {
    if (!O.room) return false;
    await O.leave();
    try { O.nr = await O.room.join('pw-' + code); } catch (e) { UI.onlineMsg(e && e.code === 'limit_reached' ? 'Too many rooms open right now, try again shortly.' : 'Could not join that room.'); return false; }
    O.code = code; O.host = !!asHost;
    O.mine = { team: UI.sel.team };
    O.state = asHost ? { phase: 'lobby', circuit: UI.sel.circuit || 'monza', laps: 5, tod: 'day', raceId: 0, era: PW.Era ? PW.Era.get() : '2026' } : null;
    O.unsub = O.nr.onPeers(() => UI.onlineTick());
    O.pushMe(); O.lobbyAd();
    return true;
  };
  O.leave = async function () {
    if (O.unsub) O.unsub(); O.unsub = null;
    const nr = O.nr; O.nr = null; O.code = null; O.host = false; O.state = null;
    if (nr) await nr.leave().catch(() => {});
    O.lobbyAd();
  };

  // host assigns grid slots: per team, first two players take its two seats
  O.makeGrid = function () {
    const seats = {}, grid = [];
    for (const p of O.players()) {
      const m = mpOf(p), team = teamOk(m.team) ? m.team : PW.TEAMS[0].id, ti = PW.TEAMS.findIndex((t) => t.id === team);
      const seat = seats[team] = (seats[team] ?? -1) + 1;
      if (seat > 1) continue; // a team has two cars; the UI stops a third picking it
      const name = clean(m.name, 20) || 'Driver';
      grid.push({ peer: p.peer, name, code: codeOf(name), car: ti * 2 + seat });
    }
    return grid;
  };

  // ---------------------------------------------------------------- lobby screen
  UI.buildOnline = function () {
    const el = document.createElement('div');
    el.className = 'opts career online hidden'; el.id = 'onlineScreen';
    el.innerHTML = `<header class="opts-top"><button class="opts-back" id="olBack" aria-label="Back">‹</button><div class="opts-title"><span>🌐</span>ONLINE</div><div class="cr-season" id="olHead"></div></header><div class="cr-body" id="olBody"></div>`;
    document.body.appendChild(el);
    $('olBack').onclick = async () => { if (O.nr) { await O.leave(); return this.onlineHome(); } this.closeOnline(); this.showMenu(false); };
  };
  UI.closeOnline = function () { $('onlineScreen').classList.add('hidden'); this.onlineOpen = false; };
  UI.onlineMsg = function (t) { const m = $('olMsg'); if (m) m.textContent = t; };
  UI.openOnline = async function () {
    this.hideMenu();
    ['setupModal', 'resultModal', 'pauseMenu'].forEach((id) => $(id).classList.add('hidden'));
    $('onlineScreen').classList.remove('hidden'); this.onlineOpen = true;
    $('olBody').innerHTML = '<div class="cr-up"><h2>Connecting…</h2></div>';
    await O.ready;
    if (!O.room) {
      $('olHead').textContent = 'OFFLINE';
      $('olBody').innerHTML = `<div class="cr-up"><h2>Online races aren't available here</h2>
        <p class="muted">Online racing works in the version of PITWALL hosted on claude.ai, for people signed in to Claude whom you have shared the game with (Share menu on the game's page). It doesn't work through a public link or a copy of the game on another website.</p></div>`;
      return;
    }
    if (!this.lobbyWatch) this.lobbyWatch = O.room.onPeers(() => { if (this.onlineOpen && !O.nr) this.onlineHome(); });
    if (O.nr) { if (O.host && O.state) { O.state.phase = 'lobby'; O.pushMe(); O.lobbyAd(); } return this.onlineRoom(); }
    this.onlineHome();
  };

  UI.onlineHome = function () {
    $('olHead').textContent = 'LOBBY';
    const open = O.room.peers().filter((p) => p.presence && p.presence.host && /^[a-z0-9]{4}$/.test(p.presence.host.code) && !p.sameTab);
    $('olBody').innerHTML = `<div class="cr-create">
      <div class="cr-card"><h3>Your name</h3><label class="cr-f"><input id="olName" maxlength="20" autocomplete="off"></label>
        <h3 style="margin-top:14px">Host a race</h3><p class="muted">Open a room, pick the circuit and start when everyone is in. Equal cars, up to ${MAXP} players.</p>
        <button class="opts-continue" id="olCreate">CREATE ROOM ▸</button></div>
      <div class="cr-card"><h3>Open rooms</h3><div class="cr-offers" id="olRooms">${open.length ? open.map((p) => { const h = p.presence.host; return `<button class="cr-offer" data-code="${esc(h.code)}"><i></i><b>${esc(clean(h.name, 20))}'s room</b><span>Code ${esc(h.code)} · ${Math.max(1, Math.min(MAXP, +h.n || 1))} player${+h.n === 1 ? '' : 's'}</span><em>${h.racing ? 'Racing now: join for the next race' : 'Waiting in the lobby'}</em></button>`; }).join('') : '<p class="muted">No open rooms right now. Create one, or join with a code.</p>'}</div>
        <h3 style="margin-top:16px">Join with a code</h3><div class="ol-join"><input id="olCode" maxlength="4" placeholder="abcd" autocomplete="off"><button class="ghost" id="olJoin">Join ▸</button></div>
        <p class="muted" id="olMsg"></p></div>
    </div>`;
    $('olName').value = O.myName();
    $('olName').oninput = () => { try { localStorage.setItem(NAME_KEY, clean($('olName').value, 20)); } catch (e) { /* ignore */ } };
    $('olCreate').onclick = async () => {
      const code = Array.from({ length: 4 }, () => 'abcdefghjkmnpqrstuvwxyz23456789'[Math.floor(Math.random() * 31)]).join('');
      if (await O.join(code, true)) { PW.Audio.beep(1200, 0.1, 0.08); this.onlineRoom(); }
    };
    const go = async (code) => { if (!/^[a-z0-9]{4}$/.test(code)) return this.onlineMsg('Room codes are 4 letters or numbers.'); if (await O.join(code, false)) this.onlineRoom(); };
    $('olJoin').onclick = () => go(clean($('olCode').value, 4).toLowerCase());
    $('olRooms').querySelectorAll('[data-code]').forEach((b) => (b.onclick = () => go(b.dataset.code)));
  };

  UI.onlineRoom = function () {
    if (!O.nr) return this.onlineHome();
    $('olHead').textContent = `ROOM ${O.code.toUpperCase()}`;
    const ps = O.players(), hp = O.hostPeer(), hs = O.host ? O.state : hp && mpOf(hp).host;
    const counts = {}; ps.forEach((p) => { const t = mpOf(p).team; counts[t] = (counts[t] || 0) + 1; });
    const myTeam = O.me().team, def = hs && PW.CIRCUITS.find((c) => c.id === hs.circuit);
    $('olBody').innerHTML = `<div class="cr-hub ol-room">
      <div class="cr-card"><h3>Players · ${ps.length}/${MAXP}</h3>
        <table class="ol-players">${ps.map((p) => { const m = mpOf(p), t = PW.TEAMS.find((x) => x.id === m.team) || PW.TEAMS[0]; return `<tr class="${p.sameTab ? 'me' : ''}"><td><i style="background:${t.color}"></i>${esc(clean(m.name, 20) || 'Driver')}${p.sameTab ? ' <em>you</em>' : ''}${m.host ? ' <em class="h">host</em>' : ''}${p.guest ? ' <em>guest</em>' : ''}</td><td>${esc(t.name)}</td></tr>`; }).join('')}</table>
        <p class="muted">Share the code <b>${esc(O.code.toUpperCase())}</b>, or friends can pick this room from the lobby.</p></div>
      <div class="cr-card"><h3>Your team</h3><div class="ol-teams">${PW.TEAMS.map((t) => { const full = (counts[t.id] || 0) >= 2 && t.id !== myTeam; return `<button data-t="${t.id}" class="${t.id === myTeam ? 'on' : ''}" ${full ? 'disabled' : ''} style="--c:${t.color}"><i></i>${esc(t.name)}</button>`; }).join('')}</div>
        <p class="muted">All cars are equal online. Two players per team at most.</p></div>
      <div class="cr-card cr-next"><small>${O.host ? 'YOU ARE THE HOST' : 'RACE'}</small>
        ${hs ? `<h2>${def ? (def.flag || '◆') + ' ' + esc(def.name) : ''}</h2><div class="cr-chips"><span>${+hs.laps} laps</span><span>${hs.tod === 'night' ? '🌙 Night' : '☀ Day'}</span><span>☀ Dry</span></div>` : '<h2>Waiting for the host…</h2>'}
        ${O.host ? `<label class="cr-f"><span>Circuit</span><select id="olCirc">${PW.CIRCUITS.map((c) => `<option value="${c.id}" ${c.id === hs.circuit ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
          <div class="cr-f"><span>Laps</span><div class="seg" id="olLaps">${[3, 5, 10, 15].map((n) => `<button data-v="${n}" class="${+hs.laps === n ? 'on' : ''}">${n}</button>`).join('')}</div></div>
          <div class="cr-f"><span>Time</span><div class="seg" id="olTod">${[['day', 'Day'], ['night', 'Night']].map(([k, n]) => `<button data-v="${k}" class="${hs.tod === k ? 'on' : ''}">${n}</button>`).join('')}</div></div>
          <button class="opts-continue" id="olStart">START RACE ▸</button>` : `<p class="muted">${hs && hs.phase === 'race' ? 'A race is running: you will join the next one.' : 'The host starts the race. Get your team picked!'}</p>`}
        <button class="ghost small" id="olLeave">Leave room</button>
      </div></div>`;
    $('olBody').querySelectorAll('.ol-teams button').forEach((b) => (b.onclick = () => { O.mine = { team: b.dataset.t }; this.sel.team = b.dataset.t; O.pushMe(); if (this.showroomOn) PW.Showroom.setTeam(b.dataset.t); this.onlineRoom(); }));
    $('olLeave').onclick = async () => { await O.leave(); this.onlineHome(); };
    if (O.host) {
      const set = (k, v) => { O.state[k] = v; O.pushMe(); this.onlineRoom(); };
      $('olCirc').onchange = (e) => set('circuit', e.target.value);
      $('olLaps').querySelectorAll('button').forEach((b) => (b.onclick = () => set('laps', +b.dataset.v)));
      $('olTod').querySelectorAll('button').forEach((b) => (b.onclick = () => set('tod', b.dataset.v)));
      $('olStart').onclick = () => {
        const grid = O.makeGrid();
        Object.assign(O.state, { phase: 'race', raceId: (O.state.raceId || 0) + 1, seed: (Math.random() * 2 ** 31) | 0, startIn: 9000, grid });
        O.pushMe(); O.lobbyAd();
        this.onlineLaunch(O.state, Date.now() + 9000);
      };
    }
  };

  // every room change: refresh the screen, and follow the host into a race
  UI.onlineTick = function () {
    if (!O.nr) return;
    const hp = O.hostPeer(), hs = hp && mpOf(hp).host;
    const following = this.onlineOpen || (this.cfg && this.cfg.mp);
    if (following && !O.host && hs && hs.phase === 'race' && +hs.raceId > O.raceId && Array.isArray(hs.grid) && hs.grid.some((g) => g.peer === O.myPeer())) {
      return this.onlineLaunch(hs, hp.updatedAt + PW.clamp(+hs.startIn || 9000, 3000, 15000));
    }
    if (O.racing) { // a player left mid-race: their car retires
      const here = new Set(O.players().map((p) => p.peer));
      for (const c of (this.race && this.race.cars) || []) if (c.remote && !here.has(c.peer) && c.state === 'run') Object.assign(c, { state: 'dnf', dnfT: this.race.t, dnfReason: 'Disconnected' });
      return;
    }
    if (this.onlineOpen) this.onlineRoom();
  };
  O.myPeer = () => { const me = O.nr && O.nr.peers().find((p) => p.sameTab); return me ? me.peer : null; };

  UI.onlineLaunch = function (hs, startAtLocal) {
    const me = O.myPeer(), grid = (hs.grid || []).filter((g) => g && Number.isInteger(g.car) && g.car >= 0 && g.car < PW.TEAMS.length * 2).slice(0, MAXP);
    const mine = grid.find((g) => g.peer === me);
    if (!mine || !PW.CIRCUITS.some((c) => c.id === hs.circuit)) return;
    O.raceId = +hs.raceId; O.racing = true; O.startAt = startAtLocal;
    const team = PW.TEAMS[Math.floor(mine.car / 2)].id;
    const cfg = {
      ...this.sel, event: 'online', mode: 'drive', circuit: hs.circuit, team, driver: mine.car % 2, laps: PW.clamp(+hs.laps || 5, 1, 30), tod: hs.tod === 'night' ? 'night' : 'day',
      weather: 'dry', seed: +hs.seed | 0, tyre: 'M', qualiDone: true, era: hs.era === '2024' ? '2024' : '2026', autoEngineer: false, assist: PW.Settings.get('assist'),
      mp: { raceId: O.raceId, humans: grid.map((g) => { const pr = O.players().find((p) => p.peer === g.peer), m = pr && mpOf(pr); return { car: g.car, peer: String(g.peer), name: clean(g.name, 20) || 'Driver', code: codeOf(g.name), liv: m && PW.Livery ? PW.Livery.sanitize(m.liv) : null }; }) },
    };
    this.closeOnline();
    this.loadAndStart(cfg);
  };

  // ---------------------------------------------------------------- in the race
  const baseStart = UI.start;
  UI.start = function (cfg) {
    baseStart.call(this, cfg);
    if (!cfg.mp || !this.race) { O.racing = false; return; }
    const race = this.race;
    race.onRemote = (c, dt) => O.placeRemote(race, c, dt);
    // shared lights-out moment
    if (this.startSeq) this.startSeq.out = Math.max(1.5, (O.startAt - Date.now()) / 1000);
    document.body.classList.add('online');
  };
  // lights follow the shared clock, not frame time, so everyone's go out together
  const baseLights = UI.stepLights;
  UI.stepLights = function (dt) {
    const q = this.startSeq;
    if (q && this.race && this.race.cfg.mp && O.startAt) q.t = Math.max(q.t, q.out - (O.startAt - Date.now()) / 1000 - dt);
    baseLights.call(this, dt);
  };
  O.placeRemote = function (race, c) {
    const p = O.nr && O.nr.peers().find((x) => x.peer === c.peer), car = p && p.presence && p.presence.car;
    if (!car || car.r !== O.raceId || typeof car.d !== 'number') return; // not started yet: stays on its grid slot
    const ahead = PW.clamp(race.t - (+car.t || 0), 0, 0.5); // extrapolate to our clock
    const d = car.d + (+car.v || 0) * ahead;
    c.dist = d;
    c.dlat = PW.clamp(+car.l || 0, -40, 40); c.psi = PW.clamp(+car.p || 0, -3.2, 3.2); c.speed = PW.clamp(+car.v || 0, 0, 120);
    c.rsteer = PW.clamp(+car.s || 0, -0.5, 0.5); c.raero = !!car.a; c.pen = PW.clamp(+car.pen || 0, 0, 300);
    if (['S', 'M', 'H', 'I', 'W'].includes(car.c)) c.compound = car.c;
    if (Array.isArray(car.dm) && car.dm.length === 6) { // their damage, for the visuals
      const q = car.dm.map((x) => PW.clamp(+x || 0, 0, 1));
      c.dmg = { fwL: q[0], fwR: q[1], rw: q[2], floor: q[3], susp: q[4], suspSide: +car.dm[5] < 0 ? -1 : 1 };
    } else c.dmg = null;
  };

  const baseFrame = UI.frame;
  UI.frame = function (dt, ts) {
    baseFrame.call(this, dt, ts);
    const race = this.race;
    if (!race || !race.cfg.mp || !O.nr || !race.player) return;
    const P = race.player, vm = PW.View3D.cars && PW.View3D.cars.get(P.id);
    const r = (x, k = 100) => Math.round(x * k) / k;
    O.nr.presence({ car: {
      r: O.raceId, t: r(race.t), d: r(P.dist), l: r(vm ? vm.lat : P.dlat || 0), p: r(P.psi || 0, 1000), v: r(P.speed || 0),
      s: r(vm ? vm.steer : 0, 1000), a: PW.Drive.hud.drs ? 1 : 0, c: P.compound, pen: P.pen || 0,
      dm: P.dmg ? [P.dmg.fwL, P.dmg.fwR, P.dmg.rw, P.dmg.floor, P.dmg.susp, P.dmg.suspSide || 1].map((x) => r(x)) : null,
    } }).catch(() => {});
  };

  // online: pausing doesn't stop the race (the others keep driving); photo mode is off
  const basePause = UI.openPause;
  UI.openPause = function () {
    basePause.call(this);
    if (this.race && this.race.cfg.mp) { this.pausedBefore = false; this.paused = false; this.syncSpeed(); $('pauseTitle').textContent = 'Online race: the race keeps going'; }
    $('pPhoto').classList.toggle('hidden', !!(this.race && this.race.cfg.mp)); $('pRestart').classList.toggle('hidden', !!(this.race && this.race.cfg.mp));
  };

  const baseResults = UI.showResults;
  UI.showResults = function () {
    baseResults.call(this);
    if (!this.cfg || !this.cfg.mp) return;
    O.racing = false;
    const foot = document.querySelector('#resultCard .res-foot');
    if (foot) {
      foot.querySelectorAll('#resAgain, #resSetup').forEach((b) => b.remove());
      if (!foot.querySelector('#resRoom')) {
        const b = document.createElement('button'); b.className = 'primary'; b.id = 'resRoom'; b.textContent = O.nr ? 'Back to the room ▸' : 'Online lobby ▸';
        b.onclick = () => { this.reel = null; $('resultModal').classList.add('hidden'); this.showMenu(false); this.openOnline(); };
        foot.appendChild(b);
      }
    }
  };

  // leaving to the main menu from the race keeps the room; from the room screen it leaves
  const baseLeaveRace = UI.leaveRace;
  UI.leaveRace = function () { baseLeaveRace.call(this); O.racing = false; document.body.classList.remove('online'); if (O.host && O.state && O.state.phase === 'race') { O.state.phase = 'lobby'; O.pushMe(); O.lobbyAd(); } };

  const baseAct = UI.menuAct;
  UI.menuAct = function (act) { if (act === 'online') { PW.Audio.beep(660, 0.08, 0.1); return this.openOnline(); } return baseAct.call(this, act); };

  const baseInit = UI.init;
  UI.init = function () { baseInit.call(this); this.buildOnline(); };
})(window.PW);
