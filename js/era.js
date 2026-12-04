// PITWALL — "Back to 2024": play with the 2022–2025 cars and rules. A switch on
// the main menu (and in Options) turns the whole game to the classic era: the
// longer, wider cars with front-wheel covers, a beam wing and a DRS flap; DRS
// within a second at the detection point instead of active aero; no Overtake
// boost; a 2024 season calendar.
(function (PW) {
  const UI = PW.UI, $ = (id) => document.getElementById(id);
  const E = (PW.Era = {});
  E.get = () => (PW.Settings.get('era') === '2024' ? '2024' : '2026');
  E.classic = () => E.get() === '2024';
  // the 2024 calendar, in race order, using the circuits in the game
  PW.CALENDARS.classic24 = { name: '2024 season', desc: 'all 24 rounds in 2024 order', ids: ['bahrain',  'jeddah',  'melbourne',  'suzuka',  'shanghai',  'miami',  'imola',  'monaco',  'montreal',  'barcelona',  'redbull',  'silverstone',  'hungaroring',  'spa',  'zandvoort',  'monza',  'baku',  'singapore',  'cota',  'mexico',  'interlagos',  'vegas',  'lusail',  'abudhabi'] };

  // paint the menu, labels and garage for the current era
  UI.applyEra = function () {
    const c = E.classic();
    document.body.classList.toggle('era-menu-2024', c);
    const b = $('msEra'); if (b) b.innerHTML = c ? '⏩ BACK TO 2026' : '⏪ BACK TO 2024';
    const tag = $('msEraTag'); if (tag) tag.classList.toggle('hidden', !c);
    // the championship calendar picker offers the 2024 season in the classic era
    const cal = $('calPick');
    if (cal && !cal.querySelector('[data-v="classic24"]')) { // one real-season calendar per era
      cal.insertAdjacentHTML('beforeend', '<button data-v="season26">🗓 2026 season · 24</button><button data-v="classic24">📼 2024 season · 24</button>');
      ['season26', 'classic24'].forEach((k) => (cal.querySelector(`[data-v="${k}"]`).onclick = () => { this.sel.calendar = k; this.refreshSetup(); }));
    }
    if (cal) { cal.querySelector('[data-v="classic24"]').classList.toggle('hidden', !c); cal.querySelector('[data-v="season26"]').classList.toggle('hidden', c); }
    if (this.sel && this.sel.calendar === (c ? 'season26' : 'classic24')) this.sel.calendar = c ? 'classic24' : 'season26';
    if (this.showroomOn && PW.Showroom.built) { const t = PW.Showroom.team; PW.Showroom.team = null; try { PW.Showroom.setTeam(t || this.sel.team); } catch (e) { console.error(e); } }
  };
  UI.toggleEra = function () {
    PW.Settings.set('era', E.classic() ? '2026' : '2024');
    PW.Audio.beep(E.classic() ? 520 : 980, 0.18, 0.1);
    this.applyEra();
  };

  // every race runs in the era picked (online races follow the host's)
  const baseStart = UI.start;
  UI.start = function (cfg) {
    const era = cfg.era || E.get();
    baseStart.call(this, { ...cfg, era });
    const classic = era === '2024';
    document.body.classList.toggle('era-2024', classic);
    $('hudDrs').textContent = classic ? 'DRS' : 'AERO';
    PW.Drive.onDRS = () => this.flashDrive('DRS ENABLED', 'info', 900);
  };
  const baseLeave = UI.leaveRace;
  UI.leaveRace = function () { baseLeave.call(this); document.body.classList.remove('era-2024'); };
  // Options → Gameplay → Era also flips the menu
  const baseSet = PW.Settings.set;
  PW.Settings.set = function (k, v) { baseSet.call(this, k, v); if (k === 'era' && UI.applyEra) UI.applyEra(); };

  const baseInit = UI.init;
  UI.init = function () {
    baseInit.call(this);
    const cl = document.querySelector('.ms-cl');
    cl.insertAdjacentHTML('beforeend', '<button class="ms-chip era" id="msEra"></button>');
    $('msEra').onclick = () => this.toggleEra();
    document.querySelector('.ms-logo').insertAdjacentHTML('beforeend', '<span class="era-tag hidden" id="msEraTag">2024 CLASSIC</span>');
    this.applyEra();
  };
})(window.PW);
