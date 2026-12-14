// PITWALL — key art: cinematic pictures (made by the player with Google Flow)
// behind the title screen, on the loading screens, behind the career/online/
// options screens, and optionally as the main-menu background instead of the
// live 3D garage (lighter on phones).
(function (PW) {
  const UI = PW.UI, $ = (id) => document.getElementById(id);
  const A = (PW.Art = {
    garage: ['art/garage-row.webp', 'art/garage-trio.webp', 'art/garage-turntable.webp'],
    action: ['art/front-wing-sparks.webp', 'art/nose-sparks.webp'],
  });
  A.all = () => [...A.garage, ...A.action];
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  // preload so the first loading screen isn't blank
  A.all().forEach((src) => { const i = new Image(); i.src = src; });

  const setBg = (el, src) => { el.style.backgroundImage = `url("${src}")`; el.classList.remove('kb'); void el.offsetWidth; el.classList.add('kb'); };

  UI.applyMenuArt = function () {
    const ms = $('menuScreen'), art = $('msArt');
    const useArt = ms.classList.contains('splash') || PW.Settings.get('menuBg') === 'art';
    art.classList.toggle('hidden', !useArt);
    if (useArt && !art.dataset.on) { setBg(art, ms.classList.contains('splash') ? 'art/garage-row.webp' : pick(A.garage)); art.dataset.on = '1'; }
    if (!useArt) delete art.dataset.on;
  };

  const baseShow = UI.showMenu;
  UI.showMenu = function (splash) { baseShow.call(this, splash); delete $('msArt').dataset.on; this.applyMenuArt(); };
  const baseUnsplash = UI.unsplash;
  UI.unsplash = function () { const r = baseUnsplash.call(this); delete $('msArt').dataset.on; this.applyMenuArt(); return r; };

  // the 3D garage doesn't need drawing while the picture covers it (the livery editor still uses it)
  const baseFrame = UI.frame;
  UI.frame = function (dt, ts) {
    if (!this.race && this.inMenu && !$('msArt').classList.contains('hidden') && $('liveryScreen') && $('liveryScreen').classList.contains('hidden')) return;
    baseFrame.call(this, dt, ts);
  };

  const baseLoad = UI.loadAndStart;
  UI.loadAndStart = function (cfg) { setBg($('ldArt'), pick(A.all())); return baseLoad.call(this, cfg); };

  const baseSet = PW.Settings.set;
  PW.Settings.set = function (k, v) { baseSet.call(this, k, v); if (k === 'menuBg' && UI.applyMenuArt) { delete $('msArt').dataset.on; UI.applyMenuArt(); } };

  const baseInit = UI.init;
  UI.init = function () {
    $('menuScreen').insertAdjacentHTML('afterbegin', '<div class="ms-art kb hidden" id="msArt"></div>');
    $('loading').insertAdjacentHTML('afterbegin', '<div class="ld-art kb" id="ldArt"></div>');
    document.documentElement.style.setProperty('--panel-art', `url("${new URL(A.garage[0], document.baseURI).href}")`);
    baseInit.call(this);
    this.applyMenuArt();
  };
})(window.PW);
