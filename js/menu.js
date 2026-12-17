// PITWALL — game front end: title screen with a live attract race, main menu,
// step-by-step race setup with a track selector, loading screen, pause menu
// and the in-race game layout (overlay timing tower, strategy drawer).
(function (PW) {
  const UI = PW.UI, $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

  const MENU = [
    { id: 'race', label: 'Quick race', icon: '🏁', sub: '28 circuits · drive or strategise' },
    { id: 'career', label: 'Career', icon: '👤', sub: 'Your driver · contracts · seasons' },
    { id: 'online', label: 'Online', icon: '🌐', sub: 'Race your friends live' },
    { id: 'champ', label: 'Championship', icon: '🏆', sub: 'Seasons, points & upgrades' },
    { id: 'tt', label: 'Time trial', icon: '⏱', sub: 'Beat your ghost · medals' },
    { id: 'chal', label: 'Challenges', icon: '🎯', sub: 'A new daily challenge + 18 scenarios' },
    { id: 'trophy', label: 'Trophies', icon: '🏅', sub: '19 achievements to unlock' },
  ];
  const TIPS = [
    'Pit under a safety car and you lose about half as much time.',
    'The Strategy Oracle simulates hundreds of race futures every lap — follow its call or gamble.',
    'Worn tyres fall off a cliff: lap time drops sharply past 100% wear.',
    'In the rain, Intermediates beat slicks once the track is about 15% wet.',
    'Press F at any moment for photo mode, P to replay the last overtake.',
    'Assists are safe but slow — gold medals need a clean lap with them off.',
    'Suzuka is a figure-of-eight: the back straight crosses over the track on a bridge.',
  ];

  // ---------------------------------------------------------------- init
  const baseInit = UI.init;
  UI.init = function () {
    baseInit.call(this);
    document.body.classList.add('game');
    this.buildMenu();
    this.buildOptions();
    this.buildWizard();
    this.bindGameKeys();
    PW.Settings.apply();
    this.sel.assist = PW.Settings.get('assist');
    $('setupModal').classList.add('hidden');
    this.showMenu(true);
  };

  // ---------------------------------------------------------------- garage showroom behind the menu
  UI.leaveRace = function () {
    if (this.photo) this.exitPhoto();
    if (this.reel) this.endReel();
    PW.Replay.stop(); PW.TimeTrial.stop();
    this.race = null; this.startSeq = null;
    PW.Audio.update(8000, 0, 1, 0);
    ['lights', 'ttHud', 'replayBadge', 'driveMsg', 'pitTimer', 'touchpad', 'radioBubble'].forEach((id) => $(id) && $(id).classList.add('hidden'));
    $('lowerThird').innerHTML = '';
    document.body.classList.remove('drawer', 'dataview', 'tt', 'drive', 'touch-drive');
  };
  UI.showMenu = function (splash) {
    this.inMenu = true;
    ['pauseMenu', 'resultModal', 'seasonModal', 'setupModal', 'optsScreen'].forEach((id) => $(id).classList.add('hidden'));
    this.leaveRace();
    document.body.classList.add('attract');
    if (this.view !== '3d' && PW.View3D.ok) this.setView('3d');
    this.showroomOn = PW.Showroom.ok && PW.View3D.ok;
    if (this.showroomOn) { try { PW.Showroom.setTeam(this.sel.team); } catch (e) { console.error(e); this.showroomOn = false; } }
    $('menuScreen').classList.remove('hidden');
    $('menuScreen').classList.toggle('splash', !!splash);
    this.menuPanel(null);
    this.refreshMenu();
    this.menuFocus(this.menuIdx || 0);
  };
  const baseFrame = UI.frame;
  UI.frame = function (dt, ts) {
    if (this.showroomOn && !this.race) { PW.Showroom.render(dt, ts); return; }
    baseFrame.call(this, dt, ts);
  };
  UI.hideMenu = function () { this.inMenu = false; $('menuScreen').classList.add('hidden'); };

  // ---------------------------------------------------------------- main menu
  UI.buildMenu = function () {
    $('menuList').innerHTML = MENU.map((m, i) => `<button class="mi" data-i="${i}" data-act="${m.id}"><span class="mi-ic">${m.icon}</span><span class="mi-tx"><b>${m.label}</b><small>${m.sub}</small></span></button>`).join('');
    $('menuList').querySelectorAll('.mi').forEach((b) => {
      b.onmouseenter = () => this.menuFocus(+b.dataset.i);
      b.onclick = () => this.menuAct(b.dataset.act);
    });
    $('menuContinue').onclick = () => this.menuAct('continue');
    $('msOptions').onclick = () => this.openOptions('gameplay');
    $('msHelp').onclick = () => this.menuPanel('howtoPanel');
    document.querySelectorAll('#msTeam .ms-arrow').forEach((b) => (b.onclick = () => this.cycleTeam(+b.dataset.d)));
    $('menuScreen').addEventListener('pointerdown', () => this.unsplash());
    $('howtoBody').innerHTML = `
      <div class="ht-col"><h4>Driving</h4><p><kbd>↑</kbd><kbd>↓</kbd><kbd>←</kbd><kbd>→</kbd> or <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> drive</p><p><kbd>R</kbd> recover after a spin</p><p>Gamepad: stick + triggers</p><p>Phone: on-screen pedals</p></div>
      <div class="ht-col"><h4>Strategy</h4><p><kbd>B</kbd> box this lap</p><p><kbd>1</kbd><kbd>2</kbd><kbd>3</kbd> push / balanced / conserve</p><p><kbd>O</kbd> run the Strategy Oracle</p><p><kbd>Tab</kbd> strategy drawer</p></div>
      <div class="ht-col"><h4>Broadcast</h4><p><kbd>C</kbd> change camera</p><p><kbd>P</kbd> replay last moment</p><p><kbd>F</kbd> photo mode · <kbd>Enter</kbd> capture</p><p><kbd>G</kbd> charts &amp; radio</p></div>
      <div class="ht-col"><h4>General</h4><p><kbd>Esc</kbd> pause menu</p><p><kbd>Space</kbd> pause / resume</p><p><kbd>Q</kbd> graphics quality</p><p><kbd>M</kbd> sound</p></div>`;
    document.querySelectorAll('.mp-back').forEach((b) => (b.onclick = () => this.menuPanel(null)));
  };
  UI.cycleTeam = function (d) {
    const i = PW.TEAMS.findIndex((t) => t.id === this.sel.team);
    this.sel.team = PW.TEAMS[(i + d + PW.TEAMS.length) % PW.TEAMS.length].id;
    if (this.showroomOn) PW.Showroom.setTeam(this.sel.team);
    this.refreshSetup(); this.refreshMenu();
    PW.Audio.beep(1200, 0.05, 0.06);
  };
  UI.refreshMenu = function () {
    const sd = PW.Season.load(), live = sd && !PW.Season.done();
    $('menuContinue').classList.toggle('hidden', !live);
    if (live) { const tm = PW.TEAMS.find((t) => t.id === sd.cfg.team); $('menuContinue').innerHTML = `<b>▶ Continue season</b><span>${esc(tm.name)} · Round ${sd.round + 1} of ${sd.rounds.length}</span>`; }
    const t = PW.TEAMS.find((x) => x.id === this.sel.team), stars = Math.max(1, 5 - Math.round(t.perf / 0.35));
    $('msPlate').innerHTML = `<span class="pl-bar" style="background:${t.color}"></span><div><small>YOUR TEAM</small><b>${esc(t.name)}</b><span>${esc(t.drivers[0][0])} · ${esc(t.drivers[1][0])}</span></div><em>${'★'.repeat(stars)}${'☆'.repeat(5 - stars)}</em>`;
    const P = PW.Profile, d = P.data;
    $('msProfile').innerHTML = `<div class="pf-lv"><small>LEVEL</small><b>${P.level()}</b></div><div class="pf-main"><b>${esc(t.drivers[0][0])}</b><i class="pf-xp"><i style="width:${Math.round(P.progress() * 100)}%"></i></i><span>${d.races} races · ${d.wins} wins · ${d.podiums} podiums</span></div>`;
  };
  UI.menuFocus = function (i) {
    const items = [...document.querySelectorAll('#menuList .mi')];
    this.menuIdx = (i + items.length) % items.length;
    items.forEach((b, k) => b.classList.toggle('focus', k === this.menuIdx));
    if (this.lastTick !== this.menuIdx) { this.lastTick = this.menuIdx; PW.Audio.beep(1500, 0.03, 0.04); }
  };
  UI.unsplash = function () {
    if (!$('menuScreen').classList.contains('splash')) return false;
    PW.Audio.init();
    $('menuScreen').classList.remove('splash');
    PW.Audio.beep(880, 0.12, 0.12);
    return true;
  };

  UI.menuPanel = function (id) {
    $('howtoPanel').classList.toggle('hidden', id !== 'howtoPanel');
    $('menuScreen').classList.toggle('panel-open', !!id);
  };
  UI.menuAct = function (act) {
    PW.Audio.beep(660, 0.08, 0.1);
    if (act === 'continue') { this.hideMenu(); return this.openHub(); }
    this.sel.event = act === 'champ' ? 'championship' : act === 'tt' ? 'tt' : 'single';
    if (this.sel.event === 'tt') this.sel.mode = 'drive';
    this.sel.assist = PW.Settings.get('assist');
    this.openWizard();
  };

  // ---------------------------------------------------------------- options screen
  UI.buildOptions = function () {
    $('optsTabs').innerHTML = PW.Settings.TABS.map(([id, n]) => `<button data-t="${id}">${n}</button>`).join('');
    $('optsTabs').querySelectorAll('button').forEach((b) => (b.onclick = () => { this.optsTab = b.dataset.t; this.renderOptions(); PW.Audio.beep(1300, 0.04, 0.05); }));
    $('optsBack').onclick = $('optsContinue').onclick = () => this.closeOptions();
    $('optsReset').onclick = () => { PW.Settings.reset(this.optsTab); this.renderOptions(); };
  };
  UI.openOptions = function (tab) {
    this.optsTab = tab || this.optsTab || 'gameplay';
    $('optsScreen').classList.remove('hidden');
    this.renderOptions();
    PW.Audio.beep(700, 0.08, 0.08);
  };
  UI.closeOptions = function () { $('optsScreen').classList.add('hidden'); this.refreshMenu(); };
  UI.renderOptions = function () {
    const S = PW.Settings, tab = this.optsTab;
    $('optsTabs').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.t === tab));
    $('optsBody').innerHTML = S.SCHEMA[tab].map((r, i) => {
      let ctl = '';
      const v = r.k ? S.get(r.k) : null;
      if (r.type === 'seg') ctl = `<div class="o-seg">${r.opts.map(([k, n]) => `<button data-k="${r.k}" data-v="${k}" class="${v === k ? 'on' : ''}">${n}</button>`).join('')}</div>`;
      else if (r.type === 'icons') ctl = `<div class="o-icons">${r.opts.map(([k, ic, n]) => `<button data-k="${r.k}" data-v="${k}" class="${v === k ? 'on' : ''}" title="${n}"><span>${ic}</span><small>${n}</small></button>`).join('')}</div>`;
      else if (r.type === 'toggle') ctl = `<button class="o-tog ${v ? 'on' : ''}" data-k="${r.k}" data-tog="1" aria-pressed="${!!v}"><i></i></button>`;
      else if (r.type === 'slider') ctl = `<div class="o-slider"><input type="range" min="${r.min}" max="${r.max}" value="${v}" data-k="${r.k}" style="--p:${((v - r.min) / (r.max - r.min)) * 100}%"><span class="o-knob" style="left:${((v - r.min) / (r.max - r.min)) * 100}%">${v}</span></div>`;
      else if (r.type === 'mapping') ctl = '';
      if (r.type === 'mapping') {
        const rows = [['Steering', 'Left stick / ← →'], ['Throttle', 'Right trigger · A / ↑'], ['Brake', 'Left trigger · B / ↓'], ['Recover', 'R'], ['Box this lap', 'B'], ['Camera', 'C'], ['Pause', 'Esc / Start']];
        return `<div class="o-row o-head"><span>${r.label}</span></div>` + rows.map(([a, b]) => `<div class="o-row sub"><span>${a}</span><span class="o-chip">${b}</span></div>`).join('');
      }
      return `<div class="o-row" style="animation-delay:${i * 0.03}s"><div><span>${r.label}</span>${r.help ? `<small>${r.help}</small>` : ''}</div>${ctl}</div>`;
    }).join('');
    const B = $('optsBody');
    B.querySelectorAll('[data-v]').forEach((b) => (b.onclick = () => { S.set(b.dataset.k, b.dataset.v); this.renderOptions(); PW.Audio.beep(1300, 0.04, 0.05); }));
    B.querySelectorAll('[data-tog]').forEach((b) => (b.onclick = () => { S.set(b.dataset.k, !S.get(b.dataset.k)); this.renderOptions(); PW.Audio.beep(1100, 0.04, 0.05); }));
    B.querySelectorAll('input[type=range]').forEach((inp) => {
      inp.oninput = () => {
        const r = S.SCHEMA[tab].find((x) => x.k === inp.dataset.k), p = ((inp.value - r.min) / (r.max - r.min)) * 100;
        inp.style.setProperty('--p', p + '%'); const kn = inp.nextElementSibling; kn.style.left = p + '%'; kn.textContent = inp.value;
        S.set(inp.dataset.k, +inp.value);
      };
    });
  };
  UI.applyControlMode = function () {
    if (!this.cfg || !this.race) return;
    const mode = PW.Settings.get('control'), coarse = window.matchMedia && matchMedia('(pointer: coarse)').matches;
    const touch = this.cfg.drive && (mode === 'touch' || (mode === 'auto' && coarse));
    $('touchpad').classList.toggle('hidden', !touch);
    document.body.classList.toggle('touch-drive', touch);
  };

  // ---------------------------------------------------------------- setup wizard
  const STEPS = { mode: 'Race type', circuit: 'Circuit', team: 'Team', setup: 'Car setup', options: 'Settings' };
  UI.buildWizard = function () {
    const sec = (id) => $(id).closest('.setup-sec');
    this.wz = {
      event: sec('eventPick'), mode: sec('modePick'), cal: $('calSec'), circuit: sec('circuitPick'), team: sec('teamPick'), options: document.querySelector('.setup-row'),
      laps: sec('lapsPick'), wx: sec('wxPick'), tyre: sec('tyrePick'), tod: sec('todPick'),
    };
    this.wz.event.classList.add('hidden');
    document.querySelector('.setup-hero').classList.add('hidden');
    $('seasonContinue').classList.add('wz-never');
    // game-style track selector replaces the card grid
    $('circuitPick').classList.add('hidden');
    const ts = document.createElement('div');
    ts.className = 'tsel';
    ts.innerHTML = '<div class="tsel-list" id="tselList"></div><div class="tsel-main"><canvas id="tselMap"></canvas><div class="tsel-info" id="tselInfo"></div></div>';
    this.wz.circuit.appendChild(ts);
    $('tselList').innerHTML = PW.CIRCUITS.map((c) => `<button class="tsel-it" data-id="${c.id}"><span class="fl">${c.flag || '◆'}</span><span class="nm">${esc(c.name)}</span>${c.real ? '<em>REAL</em>' : '<em class="og">ORIGINAL</em>'}<small>${(c.length / 1000).toFixed(2)} km</small></button>`).join('');
    $('tselList').querySelectorAll('.tsel-it').forEach((b) => (b.onclick = () => { this.sel.circuit = b.dataset.id; this.refreshSetup(); this.renderTrackSel(); PW.Audio.beep(1500, 0.03, 0.04); }));
    $('wizBack').onclick = () => this.wizGo(-1);
    $('wizNext').onclick = () => this.wizGo(1);
    $('wizMenu').onclick = () => { $('setupModal').classList.add('hidden'); this.showMenu(false); };
    // the start button now goes through the loading screen
    const realStart = $('startBtn').onclick;
    $('startBtn').onclick = () => {
      if (this.sel.event === 'championship') return realStart();
      this.loadAndStart({ ...this.sel, autoEngineer: false });
    };
  };

  UI.wizSteps = function () {
    const e = this.sel.event;
    return e === 'tt' ? ['circuit', 'team', 'options'] : e === 'championship' ? ['mode', 'team', 'options'] : ['mode', 'circuit', 'team', 'options'];
  };

  UI.openWizard = function () {
    this.hideMenu();
    this.wzStep = 0;
    $('setupModal').classList.remove('hidden');
    this.refreshSetup();
    this.wizShow();
  };

  UI.wizGo = function (d) {
    const steps = this.wizSteps();
    if (this.wzStep + d < 0) { $('setupModal').classList.add('hidden'); return this.showMenu(false); }
    this.wzStep = Math.min(steps.length - 1, this.wzStep + d);
    PW.Audio.beep(d > 0 ? 990 : 700, 0.05, 0.06);
    this.wizShow();
  };

  const baseRefresh = UI.refreshSetup;
  UI.refreshSetup = function () { baseRefresh.call(this); if (this.wz && !$('setupModal').classList.contains('hidden')) this.wizApply(); };
  UI.wizShow = function () { this.wizApply(); if (this.wizSteps()[this.wzStep] === 'circuit') this.renderTrackSel(); $('setupCard').scrollTop = 0; };
  UI.wizApply = function () {
    const steps = this.wizSteps(), cur = steps[this.wzStep], W = this.wz, e = this.sel.event;
    const title = { single: 'Quick race', championship: 'Championship', tt: 'Time trial' }[e];
    $('wizTitle').textContent = title;
    $('wizSteps').innerHTML = steps.map((s, i) => `<span class="${i === this.wzStep ? 'on' : i < this.wzStep ? 'done' : ''}"><b>${i + 1}</b>${STEPS[s]}</span>`).join('');
    W.mode.classList.toggle('hidden', cur !== 'mode');
    W.cal.classList.toggle('hidden', !(cur === 'mode' && e === 'championship'));
    W.circuit.classList.toggle('hidden', cur !== 'circuit');
    W.team.classList.toggle('hidden', cur !== 'team');
    W.options.classList.toggle('hidden', cur !== 'options');
    [W.laps, W.wx].forEach((x) => x.classList.toggle('hidden', e === 'tt'));
    W.tod.classList.toggle('hidden', e === 'championship');
    const last = this.wzStep === steps.length - 1;
    $('wizNext').classList.toggle('hidden', last);
    $('startBtn').classList.toggle('hidden', !last);
    $('wizBack').textContent = this.wzStep === 0 ? '◀ Menu' : '◀ Back';
  };

  UI.renderTrackSel = function () {
    const c = PW.CIRCUITS.find((x) => x.id === this.sel.circuit), tr = this.getTrack(c.id);
    $('tselList').querySelectorAll('.tsel-it').forEach((b) => b.classList.toggle('on', b.dataset.id === c.id));
    let best = null;
    try { const r = JSON.parse(localStorage.getItem('pitwall.tt.v1.' + c.id) || 'null'); best = r && r.t; } catch (e) { /* storage blocked */ }
    const tiles = [['Length', (c.length / 1000).toFixed(3) + ' km'], ['Corners', tr.corners.length], ['Ref lap', PW.fmtLap(tr.refLap + 3)], ['Pit loss', c.pitLoss + ' s'], ['Tyre wear', c.abrasion >= 1.1 ? 'High' : c.abrasion <= 0.9 ? 'Low' : 'Medium'], ['Your best', best ? PW.fmtLap(best) : '—']];
    $('tselInfo').innerHTML = `<div class="ti-head"><span class="ti-flag">${c.flag || '◆'}</span><div><h2>${esc(c.name)}</h2><div class="muted">${esc(c.place)}${c.nightRace ? ' · ' + (c.nightRace === 'night' ? '🌙 night race' : '🌆 twilight race') : ''}${c.bridge ? ' · 🌉 bridge crossover' : ''}</div></div></div>
      <p>${esc(c.blurb)}</p><div class="ti-tiles">${tiles.map(([k, v]) => `<div><small>${k}</small><b>${v}</b></div>`).join('')}</div>`;
    this.tselAnim = { tr, t0: performance.now() };
    if (!this.tselLoop) {
      this.tselLoop = true;
      const step = () => {
        if ($('setupModal').classList.contains('hidden') || $('tselMap').offsetParent === null) { this.tselLoop = false; return; }
        this.drawTrackSel(); requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    }
  };

  UI.drawTrackSel = function () {
    const cv = $('tselMap'), A = this.tselAnim; if (!A) return;
    const s = this.sizeCanvas(cv); if (!s) return;
    const { g, w, h } = s, tr = A.tr, X = this.fit(tr, w, h, 26);
    g.clearRect(0, 0, w, h);
    g.lineJoin = g.lineCap = 'round';
    const path = (a, b) => { g.beginPath(); for (let i = a; i <= b; i += 3) { const k = i % tr.K, p = X(tr.x[k], tr.y[k]); i === a ? g.moveTo(p[0], p[1]) : g.lineTo(p[0], p[1]); } };
    path(0, tr.K); g.strokeStyle = 'rgba(225,6,0,0.25)'; g.lineWidth = 18; g.stroke();
    g.strokeStyle = '#2a3242'; g.lineWidth = 11; g.stroke();
    const secCol = ['#e8ecf3', '#ffd23f', '#3b8bff'];
    for (let k = 0; k < 3; k++) { path(Math.floor((k * tr.K) / 3), Math.floor(((k + 1) * tr.K) / 3)); g.strokeStyle = secCol[k]; g.lineWidth = 3.2; g.stroke(); }
    for (const z of tr.zones) { path(Math.floor(z.s0 / tr.ds), Math.floor(z.s1 / tr.ds)); g.strokeStyle = '#2fd161'; g.lineWidth = 6; g.globalAlpha = 0.45; g.stroke(); g.globalAlpha = 1; }
    g.font = '700 10px Titillium Web, sans-serif'; g.fillStyle = '#7d8799'; g.textAlign = 'center';
    for (const c of tr.corners) { const p = tr.posAt(c.s), q = X(p.x, p.y); g.fillText('T' + c.n, q[0] - p.nx * c.dir * 17, q[1] - p.ny * c.dir * 17 + 3); }
    const p0 = X(tr.x[0], tr.y[0]); g.fillStyle = '#fff'; g.fillRect(p0[0] - 4, p0[1] - 4, 8, 8);
    // a "car" lapping the map at reference pace, sped up
    const t = ((performance.now() - A.t0) / 1000) * 6 % tr.refLap;
    let lo = 0, hi = tr.K; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (tr.tcum[m] <= t) lo = m; else hi = m; }
    const cp = X(tr.x[lo], tr.y[lo]);
    g.fillStyle = '#ff2a1f'; g.shadowColor = '#ff2a1f'; g.shadowBlur = 16; g.beginPath(); g.arc(cp[0], cp[1], 6, 0, 7); g.fill(); g.shadowBlur = 0;
    g.fillStyle = '#5d6778'; g.textAlign = 'left'; g.fillText('S1', 10, h - 26); g.fillStyle = secCol[1]; g.fillText('S2', 30, h - 26); g.fillStyle = secCol[2]; g.fillText('S3', 50, h - 26);
    g.fillStyle = '#2fd161'; g.fillText('STRAIGHT MODE', 72, h - 26);
  };

  // ---------------------------------------------------------------- loading screen
  UI.loadAndStart = function (cfg) {
    const id = cfg.circuit, c = PW.CIRCUITS.find((x) => x.id === id) || PW.CIRCUITS[0];
    const ld = $('loading');
    $('ldName').innerHTML = `${c.flag || '◆'} ${esc(c.name)}`;
    $('ldPlace').textContent = cfg.season ? `Round ${cfg.season.round + 1} of ${cfg.season.of} · ${c.place}` : cfg.event === 'tt' || cfg.timeTrial ? `Time trial · ${c.place}` : c.place;
    $('ldTip').textContent = '💡 ' + TIPS[Math.floor(Math.random() * TIPS.length)];
    ld.classList.remove('hidden', 'out'); ld.classList.add('in');
    $('setupModal').classList.add('hidden'); $('seasonModal').classList.add('hidden'); $('resultModal').classList.add('hidden'); $('pauseMenu').classList.add('hidden');
    this.hideMenu();
    const s = this.sizeCanvas($('ldMap'));
    if (s) {
      const tr = this.getTrack(c.id), X = this.fit(tr, s.w, s.h, 12);
      s.g.clearRect(0, 0, s.w, s.h); s.g.beginPath();
      for (let i = 0; i <= tr.K; i += 3) { const k = i % tr.K, p = X(tr.x[k], tr.y[k]); i ? s.g.lineTo(p[0], p[1]) : s.g.moveTo(p[0], p[1]); }
      s.g.closePath(); s.g.strokeStyle = '#ff2a1f'; s.g.lineWidth = 3; s.g.lineJoin = 'round'; s.g.stroke();
    }
    const t0 = performance.now();
    PW.Audio.beep(440, 0.25, 0.08);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      this.start(cfg);
      const wait = Math.max(0, 1100 - (performance.now() - t0));
      setTimeout(() => { ld.classList.add('out'); setTimeout(() => ld.classList.add('hidden'), 450); }, wait);
    }));
  };

  // ---------------------------------------------------------------- pause menu & keys
  UI.openPause = function () {
    if (!this.race || this.inMenu) return;
    this.pausedBefore = this.paused;
    this.paused = true; this.syncSpeed();
    $('pauseTitle').textContent = this.cfg.timeTrial ? 'Time trial paused' : `${this.race.def.name} · Lap ${Math.min(this.race.laps, this.race.leaderLap + 1)}/${this.race.laps}`;
    $('pauseMenu').classList.remove('hidden');
    PW.Audio.beep(520, 0.1, 0.08);
  };
  UI.closePause = function () { $('pauseMenu').classList.add('hidden'); this.paused = !!this.pausedBefore; this.syncSpeed(); };

  UI.bindGameKeys = function () {
    $('pResume').onclick = () => this.closePause();
    $('pRestart').onclick = () => { $('pauseMenu').classList.add('hidden'); this.loadAndStart({ ...this.cfg, attract: false }); };
    $('pMenu').onclick = () => { if (this.cfg.season || confirm('Quit this race and return to the main menu?')) this.showMenu(false); };
    $('pOptions').onclick = () => this.openOptions();
    $('drawerBtn').onclick = () => this.toggleDrawer();
    $('dataBtn').onclick = () => { document.body.classList.toggle('dataview'); requestAnimationFrame(() => this.drawChart()); };
    $('menuBtn').onclick = () => this.openPause();
    $('newRaceBtn').classList.add('hidden');
    window.addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT') return;
      if (!$('optsScreen').classList.contains('hidden')) {
        if (e.key === 'Escape' || e.key === 'Enter') { e.preventDefault(); this.closeOptions(); }
        e.stopImmediatePropagation();
        return;
      }
      if (!$('menuScreen').classList.contains('hidden')) { // main menu navigation
        if (this.unsplash()) { e.preventDefault(); return; }
        if (e.key === 'ArrowRight') { e.preventDefault(); this.menuFocus(this.menuIdx + 1); }
        else if (e.key === 'ArrowLeft') { e.preventDefault(); this.menuFocus(this.menuIdx - 1); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); this.cycleTeam(-1); }
        else if (e.key === 'ArrowDown') { e.preventDefault(); this.cycleTeam(1); }
        else if (e.key === 'Enter') { e.preventDefault(); this.menuAct(MENU[this.menuIdx].id); }
        else if (e.key === 'o' || e.key === 'O') this.openOptions();
        else if (e.key === 'Escape') this.menuPanel(null);
        e.stopImmediatePropagation();
        return;
      }
      if (!$('setupModal').classList.contains('hidden')) {
        if (e.key === 'Enter') { e.preventDefault(); ($('startBtn').classList.contains('hidden') ? $('wizNext') : $('startBtn')).click(); }
        else if (e.key === 'Escape' || e.key === 'Backspace') { e.preventDefault(); this.wizGo(-1); }
        e.stopImmediatePropagation();
        return;
      }
      if (!$('pauseMenu').classList.contains('hidden')) {
        if (e.key === 'Escape') this.closePause();
        e.stopImmediatePropagation();
        return;
      }
      if (!this.race) return;
      if (e.key === 'Tab') { e.preventDefault(); this.toggleDrawer(); e.stopImmediatePropagation(); }
      else if (e.key === 'g' || e.key === 'G') { document.body.classList.toggle('dataview'); requestAnimationFrame(() => this.drawChart()); }
      else if (e.key === 'Escape' && !this.photo && !this.reel && !PW.Replay.active && $('resultModal').classList.contains('hidden') && $('seasonModal').classList.contains('hidden')) { this.openPause(); e.stopImmediatePropagation(); }
    }, true);
  };
  UI.refreshPause = function () {
    document.querySelectorAll('#pQuality button').forEach((b) => b.classList.toggle('on', b.dataset.q === PW.View3D.quality));
    document.querySelectorAll('#pSound button').forEach((b) => b.classList.toggle('on', (b.dataset.s === 'off') === !!PW.Audio.muted));
  };
  UI.toggleDrawer = function (force) {
    const on = force != null ? force : !document.body.classList.contains('drawer');
    document.body.classList.toggle('drawer', on);
    $('drawerBtn').classList.toggle('on', on);
    requestAnimationFrame(() => { this.layout(); PW.View3D.resize && PW.View3D.resize(); });
  };

  // ---------------------------------------------------------------- hooks into the race
  const baseStart = UI.start;
  UI.start = function (cfg) {
    this.showroomOn = false; this.inMenu = false;
    $('menuScreen').classList.add('hidden'); $('setupModal').classList.add('hidden');
    document.body.classList.remove('attract');
    $('pauseMenu').classList.add('hidden'); $('optsScreen').classList.add('hidden');
    baseStart.call(this, { ...cfg, attract: false });
    PW.Settings.apply();
    if (!cfg.drive && !cfg.timeTrial) PW.Replay.auto = PW.Settings.get('autoReplay');
    this.applyControlMode();
    const drv = cfg.mode === 'drive' || cfg.event === 'tt' || cfg.timeTrial; // cfg.drive isn't filled in yet here
    this.setCam(drv ? 'chase' : 'director');
    this.toggleDrawer(!drv && window.innerWidth > 1100);
    document.body.classList.remove('dataview');
  };
  const basePush = UI.pushRadio;
  UI.pushRadio = function (m) { if (!this.race) return; basePush.call(this, m); };
  const baseResults = UI.showResults;
  UI.showResults = function () {
    baseResults.call(this); this.addResultMenuBtn();
    const r = this.race, P = r.player;
    if (!this.cfg.timeTrial && P && !r.profiled) {
      r.profiled = true;
      const pos = r.positionOf(P), fin = P.state === 'fin', pts = fin ? PW.POINTS[pos - 1] || 0 : 0;
      const gain = PW.Profile.record(pos, pts, fin);
      const you = document.querySelector('#resultCard .res-you');
      if (you) you.insertAdjacentHTML('beforeend', `<div class="xp-gain">+${gain} XP · Level ${PW.Profile.level()}</div>`);
    }
  };
  UI.addResultMenuBtn = function () {
    const foot = document.querySelector('#resultCard .res-foot');
    if (!foot || foot.querySelector('.res-menu')) return;
    const b = document.createElement('button'); b.className = 'ghost res-menu'; b.textContent = '⌂ Main menu';
    b.onclick = () => this.showMenu(false);
    foot.prepend(b);
    const setupB = $('resSetup'); if (setupB) setupB.onclick = () => { $('resultModal').classList.add('hidden'); this.openWizard(); };
    const again = $('resAgain'); if (again) again.onclick = () => { this.reel = null; this.loadAndStart({ ...this.cfg }); };
  };
  const baseHub = UI.openHub;
  UI.openHub = function () {
    baseHub.call(this);
    const st = $('hubStart'); if (st && !st.disabled) st.onclick = () => { if (PW.Season.needsUpgrade()) return; $('seasonModal').classList.add('hidden'); this.loadAndStart(PW.Season.raceCfg()); };
    const q = $('hubQuit'); if (q) { const old = q.onclick; q.onclick = () => { old(); $('setupModal').classList.add('hidden'); this.showMenu(false); }; }
    const n = $('hubNew'); if (n) n.onclick = () => { PW.Season.clear(); $('seasonModal').classList.add('hidden'); this.sel.event = 'championship'; this.openWizard(); };
  };
})(window.PW);
