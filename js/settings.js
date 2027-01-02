// PITWALL — player settings (saved in the browser) and career profile.
(function (PW) {
  const KEY = 'pitwall.settings.v1', PKEY = 'pitwall.profile.v1';
  const DEFAULTS = {
    assist: 'medium', aiLevel: 'normal', autoReplay: true, oracleAuto: true, quali: 'lap', penalties: true, tyreTemp: true, dirtyAir: true, trackEvo: true, brakeTemp: true, engineTemp: true, wheelspin: true, graining: true, wind: true, teamOrders: true, aiDefend: true, fuelUse: true, damage: 'full', era: '2026', practice: false, formation: false, mirror: true, tiltSens: 22,
    control: 'auto', autoGas: false, steer: 100, accel: 50, brake: 50,
    quality: 'high', carModel: 'real', menuBg: '3d', driveCam: 'helmet', fov: 56, motionBlur: true, lensRain: true, shake: true, racingLine: true, sparks: true, carMarker: true, cinematic: true, cleanLook: true, sunRays: true, sharpen: true,
    master: 80, engine: 80, fx: 80, music: 60, voice: 90, comm: 85, engineerVoice: true, driverRadio: true, commentary: true, muted: false,
    units: 'kmh', hudScale: 100, minimap: true, tower: true, radioBubbles: true,
  };
  const S = (PW.Settings = { data: { ...DEFAULTS } });
  try { Object.assign(S.data, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { /* storage blocked */ }
  try {
    const q = localStorage.getItem('pitwall.quality'), saved = JSON.parse(localStorage.getItem(KEY) || '{}');
    if (q) S.data.quality = q; else if (!saved.quality && PW.View3D && PW.View3D.defaultQuality) S.data.quality = PW.View3D.defaultQuality();
  } catch (e) { /* ignore */ }

  // the helmet cam became the default driving view: switch everyone to it once (they can change back)
  if (!S.data.helmetCamV1) { S.data.helmetCamV1 = true; S.data.driveCam = 'helmet'; try { localStorage.setItem(KEY, JSON.stringify(S.data)); } catch (e) { /* storage blocked */ } }

  S.get = (k) => S.data[k];
  S.set = function (k, v) {
    S.data[k] = v;
    try { localStorage.setItem(KEY, JSON.stringify(S.data)); } catch (e) { /* storage blocked */ }
    S.apply(k);
  };
  S.reset = function (tab) {
    for (const row of S.SCHEMA[tab] || []) if (row.k) S.data[row.k] = DEFAULTS[row.k];
    try { localStorage.setItem(KEY, JSON.stringify(S.data)); } catch (e) { /* ignore */ }
    S.apply();
  };

  // push settings into the systems that use them
  S.apply = function (only) {
    const d = S.data, all = !only;
    if (all || /^(master|engine|fx|music|voice|comm|muted)$/.test(only)) { PW.Audio.vol = { master: d.master / 100, engine: d.engine / 100, fx: d.fx / 100, music: d.music / 100, voice: d.voice / 100, comm: d.comm / 100 }; if (PW.Snd) PW.Snd.vols(); PW.Audio.setMuted(d.muted); const sb = document.getElementById('soundBtn'); if (sb) sb.textContent = d.muted ? '🔇' : '🔊'; }
    if (all || /^(steer|accel|brake)$/.test(only)) PW.Drive.tune = { steer: d.steer / 100, accel: d.accel / 50, brake: d.brake / 50 };
    if ((all || only === 'quality') && PW.View3D.renderer && PW.View3D.quality !== d.quality) { PW.View3D.setQuality(d.quality); PW.UI.syncQuality && PW.UI.syncQuality(); }
    if (all || only === 'quality') { try { localStorage.setItem('pitwall.quality', d.quality); } catch (e) { /* ignore */ } }
    if (all || only === 'autoReplay') { PW.UI.autoReplay = d.autoReplay; if (PW.Replay.race && PW.UI.cfg && !PW.UI.cfg.drive) PW.Replay.auto = d.autoReplay; }
    if (all || only === 'oracleAuto') { const o = document.getElementById('oracleAuto'); if (o) o.checked = d.oracleAuto; }
    if (all || only === 'assist') { if (PW.UI.sel) PW.UI.sel.assist = d.assist; }
    const b = document.body;
    b.classList.toggle('no-minimap', !d.minimap); b.classList.toggle('no-tower', !d.tower); b.classList.toggle('no-bubbles', !d.radioBubbles);
    b.style.setProperty('--hud-scale', d.hudScale / 100);
    const u = document.querySelector('.spd small'); if (u) u.textContent = d.units === 'mph' ? 'mph' : 'km/h';
    if (all || only === 'control') PW.UI.applyControlMode && PW.UI.applyControlMode();
  };
  S.speed = (kmh) => (S.data.units === 'mph' ? kmh * 0.6214 : kmh);

  const seg = (k, label, opts, help) => ({ k, label, type: 'seg', opts, help });
  const tog = (k, label, help) => ({ k, label, type: 'toggle', help });
  const sl = (k, label, min, max, help, unit = '') => ({ k, label, type: 'slider', min, max, help, unit });
  S.TABS = [['gameplay', 'Gameplay'], ['controls', 'Controls'], ['video', 'Video'], ['audio', 'Audio'], ['display', 'Display']];
  S.SCHEMA = {
    gameplay: [
      seg('assist', 'Driving assists', [['full', 'Full'], ['medium', 'Medium'], ['off', 'Off']], 'Full steers and brakes for you. Medium brakes for you. Off is fastest.'),
      seg('aiLevel', 'Rival pace', [['rookie', 'Rookie'], ['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard'], ['pro', 'Pro']], 'How quick the other 19 drivers are when you drive. Rookie gives you about 3% a lap; Pro takes 1.6% off them. Challenges keep their own field.'),
      seg('era', 'Era', [['2026', '2026 cars'], ['2024', 'Back to 2024']], '2026: active aero, big battery and Overtake mode. 2024: the 2022–2025 cars with DRS.'),
      tog('practice', 'Free practice (Driver mode)', 'Start each race weekend with a practice session: learn the track and try car setups before qualifying.'),
      tog('formation', 'Formation lap', 'Drive a slow lap behind the field before the start, then line up on the grid for the lights.'),
      seg('quali', 'Qualifying (Driver mode)', [['lap', 'Two hot laps'], ['skip', 'Skip']], 'Drive two flying laps before the race to set your grid slot, or skip it and get a simulated grid.'),
      seg('damage', 'Car damage', [['full', 'Full'], ['visual', 'Visual only'], ['off', 'Off']], 'Full: hits damage the wings, floor and suspension and change how the car drives. Visual only: you see it but it costs nothing.'),
      tog('penalties', 'Penalties', 'Track-limits warnings, 5-second penalties and jump-start penalties.'),
      tog('tyreTemp', 'Tyre temperature', 'Driver mode: cold tyres grip less until you bring them up to temperature, and overheated ones slide and wear faster.'),
      tog('dirtyAir', 'Dirty air', 'Driver mode: close behind another car through a fast corner you lose front grip and your tyres heat up.'),
      tog('fuelUse', 'Fuel follows your driving', 'Driver mode races: more time on the throttle burns more fuel; lift and coast into the big braking zones to save it.'),
      tog('aiDefend', 'Rivals defend', 'Driver mode races: the car in front may move over to cover the inside before a corner. Go round the outside or use the better exit.'),
      tog('teamOrders', 'Team orders', 'Driver mode races: the pit wall may ask you to let a faster teammate through, or tell them to let you by.'),
      tog('wind', 'Wind', 'Driver mode: a tailwind adds top speed but you brake later and slide more; a headwind costs speed but helps braking and grip.'),
      tog('brakeTemp', 'Brake temperature', 'Driver mode: stop after stop, or braking in another car\'s wake, overheats the brakes and they fade until they cool.'),
      tog('wheelspin', 'Wheelspin', 'Driver mode: too much throttle for the rear tyres spins them up, more on a wet track, on cold tyres and off the line. With assists off you lose drive and heat the tyres; Full and Medium assists act as traction control.'),
      tog('engineTemp', 'Engine temperature', 'Driver mode: sitting close behind another car starves the radiators of clean air. Run too hot and the engine cuts power until it cools.'),
      tog('graining', 'Tyre graining', 'Driver mode: sliding on tyres that are still cold tears the rubber. You lose some front grip until it wears off in a lap or two.'),
      tog('trackEvo', 'Track evolution', 'Grip builds as the field rubbers in the racing line: street circuits start green and dusty, and rain washes the rubber away.'),
      tog('autoReplay', 'Auto replays', 'Replay big overtakes and slow stops automatically in Strategist mode.'),
      tog('oracleAuto', 'Strategy Oracle every lap', 'Simulate the race futures automatically at the end of each lap.'),
    ],
    controls: [
      { k: 'control', label: 'Control mode', type: 'icons', opts: [['auto', '✨', 'Automatic'], ['keys', '⌨️', 'Keyboard'], ['touch', '📱', 'Touch buttons'], ['tilt', '📲', 'Tilt'], ['pad', '🎮', 'Gamepad']] },
      sl('tiltSens', 'Tilt angle for full lock', 10, 40, 'How far you tilt the phone to steer fully. Smaller is more sensitive.', '°'),
      tog('autoGas', 'Auto throttle', 'Driver mode: after one press of GAS the car accelerates by itself, so you only steer and brake. Press GAS again at lights out and after a pit stop.'),
      sl('steer', 'Steer sensitivity', 50, 150, 'How quickly and how far the wheel turns.'),
      sl('accel', 'Accelerator pressure', 20, 100, 'How quickly the throttle reaches full power.'),
      sl('brake', 'Brake pressure', 20, 100, 'How hard and how fast the brakes bite. 50 is full pressure.'),
      { type: 'mapping', label: 'Controller mapping' },
    ],
    video: [
      seg('quality', 'Graphics quality', [['low', 'Smooth'], ['medium', 'Balanced'], ['high', 'Sharp'], ['ultra', 'Ultra']], 'Smooth for phones and laptops that lag; Balanced for most laptops; Sharp for gaming laptops and PCs; Ultra adds sharper shadows and depth of field. Drops a level by itself if the game can\'t keep up. The frame rate shows on the graphics button during a race.'),
      seg('driveCam', 'Driving camera', [['helmet', 'Helmet'], ['chase', 'Chase'], ['cockpit', 'Cockpit'], ['onboard', 'T-cam'], ['tv', 'TV']], 'The camera you drive with. The 🎥 button in a race changes it, and your choice is remembered.'),
      seg('carModel', 'Car model', [['real', 'Detailed 3D model'], ['simple', 'Simple (faster)']], 'The detailed model is a real 3D car (by Abu Saif, CC BY 4.0). Simple uses the lighter built-in cars, good for older phones. Applies from the next race.'),
      seg('menuBg', 'Main menu background', [['3d', 'Live 3D garage'], ['art', 'Key art']], 'Key art shows a cinematic picture behind the menu and is lighter on phones.'),
      sl('fov', 'Chase camera field of view', 40, 80, 'Wider shows more of the track; narrower feels closer to the car.', '°'),
      tog('motionBlur', 'Speed blur', 'Radial blur on the onboard and chase cameras at high speed.'),
      tog('cleanLook', 'Clean bright look', 'Bright sun, soft neutral shade, clean solid colours and a crisp picture with no film grain. Off brings back the older, grittier film look.'),
      tog('cinematic', 'Cinematic colour grade', 'Film-style colours: teal shadows, warm highlights, deep blacks and richer sunsets.'),
      tog('carMarker', 'Car marker', 'A small tag with your position floats above your car in the TV, helicopter and grid cameras, so you never lose it in the pack.'),
      tog('sparks', 'Spark showers', 'Sparks from the cars\' skid blocks on the straights, over kerbs and under braking.'),
      tog('sunRays', 'Sun rays', 'Light shafts streaming from the sun through trees and grandstands (High and Ultra).'),
      tog('sharpen', 'Sharpening', 'Crisper edges and textures after anti-aliasing.'),
      tog('mirror', 'Rear-view mirror', 'A mirror strip at the top of the screen on the chase and onboard cameras (High and Ultra).'),
      tog('lensRain', 'Raindrops on the lens', 'Droplets on onboard and chase cameras in the wet.'),
      tog('shake', 'Camera shake', 'The camera judders over kerbs, grass and contact, and buzzes at top speed (Driver mode). Phones also vibrate on kerbs.'),
      tog('racingLine', 'Racing line', 'Coloured braking guide on the track when assists are on (next race).'),
    ],
    audio: [
      sl('master', 'Master volume', 0, 100, '', '%'), sl('engine', 'Engine volume', 0, 100, '', '%'), sl('fx', 'Effects volume', 0, 100, 'Crowd, rain, crashes, wheel guns and beeps.', '%'),
      sl('music', 'Music volume', 0, 100, 'Menu theme and podium music.', '%'), sl('voice', 'Race engineer voice', 0, 100, 'Spoken team radio calls.', '%'),
      tog('engineerVoice', 'Race engineer speaks', 'Box calls, flags, last lap and results read out over the radio.'),
      tog('driverRadio', 'Driver replies', 'Your driver answers the engineer over the radio.'),
      sl('comm', 'Commentator volume', 0, 100, 'The TV commentator: loudest on the TV and helicopter cameras.', '%'),
      tog('commentary', 'TV commentator', 'Calls the start, overtakes, crashes, safety cars, pit stops and the finish.'),
      tog('muted', 'Mute all sound'),
    ],
    display: [
      seg('units', 'Speed units', [['kmh', 'km/h'], ['mph', 'mph']]),
      sl('hudScale', 'Dashboard size', 70, 130, '', '%'),
      tog('minimap', 'Mini map'), tog('tower', 'Timing tower'), tog('radioBubbles', 'Team radio pop-ups'),
    ],
  };

  // ---------------- career profile ----------------
  const P = (PW.Profile = { data: { races: 0, wins: 0, podiums: 0, points: 0, xp: 0, best: null } });
  try { Object.assign(P.data, JSON.parse(localStorage.getItem(PKEY) || '{}')); } catch (e) { /* ignore */ }
  P.level = () => Math.floor(Math.sqrt(P.data.xp / 120)) + 1;
  P.progress = () => { const l = P.level(), a = 120 * (l - 1) ** 2, b = 120 * l ** 2; return (P.data.xp - a) / (b - a); };
  P.record = function (pos, pts, finished) {
    const d = P.data;
    d.races++; if (finished && pos === 1) d.wins++; if (finished && pos <= 3) d.podiums++;
    d.points += pts; d.best = d.best ? Math.min(d.best, pos) : pos;
    const gain = 40 + pts * 6 + (finished ? Math.max(0, 21 - pos) * 3 : 0);
    d.xp += gain;
    try { localStorage.setItem(PKEY, JSON.stringify(d)); } catch (e) { /* ignore */ }
    return gain;
  };
})(window.PW);
