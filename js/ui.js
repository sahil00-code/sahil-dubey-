// PITWALL — user interface: setup, live rendering, strategist console, oracle, results.
(function (PW) {
  const $ = (id) => document.getElementById(id);
  const C = PW.COMPOUNDS;
  const DPR = () => Math.min(2, window.devicePixelRatio || 1);
  const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
  const tyre = (c, age) => `<i class="tyre-ico ${c}">${c}</i>${age != null ? `<span class="tyre-age">${age}</span>` : ''}`;
  const fmtClock = (s) => {
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = Math.floor(s % 60);
    return `${h}:${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')}`;
  };
  const rainWord = (r) => (r < 0.05 ? 'Dry' : r < 0.35 ? 'Light rain' : r < 0.7 ? 'Rain' : 'Heavy rain');

  const UI = (PW.UI = {
    race: null, speed: 4, paused: false, pitChoice: 'H', gapMode: 'int', chartTab: 'gaps',
    oracle: null, oracleBusy: false, cfg: null, lastPanel: 0, lastChart: 0, drops: [],
    trackCache: {},

    // ======================= setup =======================
    init() {
      this.sel = { circuit: 'porto', team: 'nov', laps: 25, weather: 'mixed', tyre: 'M', tod: 'day', mode: 'drive', assist: 'medium', event: 'single', calendar: 'classic' };
      this.view = PW.View3D.ok ? '3d' : 'map';
      this.ltQ = []; this.ltBusy = false;
      this.buildSetup();
      this.bindControls();
      const ro = new ResizeObserver(() => this.layout());
      ['trackCanvas', 'chartCanvas', 'wxCanvas', 'view3d'].forEach((id) => ro.observe($(id)));
      $('hudRpm').innerHTML = Array.from({ length: 15 }, (_, i) => `<i class="${i < 5 ? 'g' : i < 10 ? 'r' : 'b'}"></i>`).join('');
      if (!PW.View3D.ok) { $('trackwrap').classList.add('map-mode', 'webgl-missing'); $('view3d').classList.add('hidden'); $('trackCanvas').classList.remove('hidden'); }
      let last = performance.now();
      const loop = (ts) => {
        // frame limit (perfpick.js): skip a screen refresh when the next frame isn't due yet. A phone held at a
        // steady 30 stays cooler and doesn't throttle itself into stutter the way it does running flat out
        const cap = this.fpsCap || 0;
        if (cap && ts - last < 1000 / cap - 4) { requestAnimationFrame(loop); return; }
        const dt = Math.min(0.1, (ts - last) / 1000);
        last = ts;
        this.frame(dt, ts);
        requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
    },

    getTrack(id) {
      if (!this.trackCache[id]) this.trackCache[id] = PW.buildTrack(PW.CIRCUITS.find((c) => c.id === id));
      return this.trackCache[id];
    },

    buildSetup() {
      const cp = $('circuitPick');
      cp.innerHTML = PW.CIRCUITS.map((c) => `
        <button class="ccard" data-id="${c.id}">
          <canvas></canvas>
          <div class="nm"><span class="rnd"></span>${c.flag ? c.flag + ' ' : ''}${esc(c.name)}${c.real ? ' <span class="real-tag">REAL</span>' : ''}</div><div class="pl">${esc(c.place)}</div>
          <div class="bl">${esc(c.blurb)}</div>
          <div class="st"><span>${(c.length / 1000).toFixed(2)} km</span><span>pit loss ${c.pitLoss}s</span><span>wear ×${c.abrasion}</span></div>
        </button>`).join('');
      cp.querySelectorAll('.ccard').forEach((b) => {
        b.onclick = () => { this.sel.circuit = b.dataset.id; this.refreshSetup(); };
      });
      const tp = $('teamPick');
      tp.innerHTML = PW.TEAMS.map((t) => {
        const stars = Math.max(1, 5 - Math.round(t.perf / 0.35));
        return `<button class="tcard" data-id="${t.id}" style="--c:${t.color}">
          <span class="nm">${esc(t.name)}</span>
          <span class="dr">${esc(t.drivers[0][0])}</span>
          <span class="stars">${'★'.repeat(stars)}${'☆'.repeat(5 - stars)}</span></button>`;
      }).join('');
      tp.querySelectorAll('.tcard').forEach((b) => {
        b.onclick = () => { this.sel.team = b.dataset.id; this.refreshSetup(); };
      });
      const seg = (id, key, num) => $(id).querySelectorAll('button').forEach((b) => {
        b.onclick = () => { this.sel[key] = num ? +b.dataset.v : b.dataset.v; this.refreshSetup(); };
      });
      seg('lapsPick', 'laps', true); seg('wxPick', 'weather'); seg('tyrePick', 'tyre'); seg('todPick', 'tod'); seg('assistPick', 'assist');
      document.querySelectorAll('#modePick .mcard').forEach((b) => (b.onclick = () => { this.sel.mode = b.dataset.v; this.refreshSetup(); }));
      seg('eventPick', 'event'); seg('calPick', 'calendar');
      $('startBtn').onclick = () => {
        if (this.sel.event === 'championship') {
          if (PW.Season.load() && !PW.Season.done() && !confirm('Start a new championship? Your current season will be replaced.')) return;
          PW.Season.create(this.sel); this.openHub();
        } else this.start({ ...this.sel, autoEngineer: false });
      };
      this.refreshSetup();
      requestAnimationFrame(() => this.drawPreviews());
    },

    refreshSetup() {
      const s = this.sel;
      document.querySelectorAll('#circuitPick .ccard').forEach((b) => b.classList.toggle('on', b.dataset.id === s.circuit));
      document.querySelectorAll('#teamPick .tcard').forEach((b) => b.classList.toggle('on', b.dataset.id === s.team));
      const mark = (id, v) => $(id).querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v == v));
      mark('lapsPick', s.laps); mark('wxPick', s.weather); mark('tyrePick', s.tyre); mark('todPick', s.tod); mark('assistPick', s.assist);
      document.querySelectorAll('#modePick .mcard').forEach((b) => b.classList.toggle('on', b.dataset.v === s.mode));
      mark('eventPick', s.event || 'single');
      $('circuitPick').classList.toggle('season-mode', s.event === 'championship');
      $('calSec').classList.toggle('hidden', s.event !== 'championship');
      mark('calPick', s.calendar || 'classic');
      const cal = (PW.CALENDARS[s.calendar] || PW.CALENDARS.classic).ids;
      document.querySelectorAll('#circuitPick .ccard').forEach((b) => {
        const r = cal.indexOf(b.dataset.id);
        b.querySelector('.rnd').textContent = r >= 0 ? 'R' + (r + 1) : '';
        b.classList.toggle('off-cal', s.event === 'championship' && r < 0);
      });
      $('circCount').textContent = `· ${PW.CIRCUITS.filter((c) => c.real).length} real, ${PW.CIRCUITS.filter((c) => !c.real).length} original`;
      $('startBtn').textContent = s.event === 'championship' ? 'Start championship ▸' : s.event === 'tt' ? 'Start time trial ▸' : 'Lights out ▸';
      const sd = PW.Season.load(), sc = $('seasonContinue');
      if (sd && !PW.Season.done()) {
        const tm = PW.TEAMS.find((t) => t.id === sd.cfg.team);
        sc.innerHTML = `<span>🏆 Championship in progress with <b>${esc(tm.name)}</b> · next: Round ${sd.round + 1} of ${sd.rounds.length}</span><button class="primary" id="seasonContinueBtn">Continue season ▸</button>`;
        sc.classList.remove('hidden');
        $('seasonContinueBtn').onclick = () => this.openHub();
      } else sc.classList.add('hidden');
      $('assistSec').classList.toggle('hidden', s.mode !== 'drive');
      $('driveKeys').classList.toggle('hidden', false);
    },

    drawPreviews() {
      document.querySelectorAll('#circuitPick .ccard').forEach((b) => {
        const cv = b.querySelector('canvas'), tr = this.getTrack(b.dataset.id);
        const w = cv.clientWidth || 280, h = cv.clientHeight || 110, d = DPR();
        cv.width = w * d; cv.height = h * d;
        const g = cv.getContext('2d');
        g.scale(d, d);
        const X = this.fit(tr, w, h, 10);
        g.lineJoin = g.lineCap = 'round';
        const path = new Path2D();
        for (let i = 0; i <= tr.K; i += 3) { const k = i % tr.K, p = X(tr.x[k], tr.y[k]); i ? path.lineTo(p[0], p[1]) : path.moveTo(p[0], p[1]); }
        path.closePath();
        g.strokeStyle = '#2a3242'; g.lineWidth = 7; g.stroke(path);
        g.strokeStyle = '#e8ecf3'; g.lineWidth = 2; g.stroke(path);
        const s0 = X(tr.x[0], tr.y[0]);
        g.fillStyle = '#ff2a1f'; g.beginPath(); g.arc(s0[0], s0[1], 4, 0, 7); g.fill();
      });
    },

    fit(tr, w, h, pad) {
      const b = tr.bbox, bw = b.maxx - b.minx, bh = b.maxy - b.miny;
      const sc = Math.min((w - 2 * pad) / bw, (h - 2 * pad) / bh);
      const ox = (w - bw * sc) / 2, oy = (h - bh * sc) / 2;
      const f = (x, y) => [ox + (x - b.minx) * sc, oy + (y - b.miny) * sc];
      f.sc = sc;
      return f;
    },

    // ======================= race lifecycle =======================
    start(cfg) {
      cfg = { ...cfg, drive: cfg.mode === 'drive' };
      if (cfg.event === 'tt') cfg = { ...cfg, timeTrial: true, mode: 'drive', drive: true, weather: 'dry', laps: 999, season: undefined };
      document.body.classList.toggle('tt', !!cfg.timeTrial);
      if (!cfg.timeTrial) PW.TimeTrial.stop();
      this.cfg = cfg;
      PW.Drive.active = cfg.drive; PW.Drive.assist = cfg.assist || 'medium'; PW.Drive.keys = {}; PW.Drive.touch = {};
      document.body.classList.toggle('drive', cfg.drive);
      const coarse = window.matchMedia && matchMedia('(pointer: coarse)').matches;
      $('touchpad').classList.toggle('hidden', !(cfg.drive && coarse));
      document.body.classList.toggle('touch-drive', cfg.drive && coarse);
      if (cfg.drive) this.speed = 1;
      const race = (this.race = new PW.Race(cfg));
      $('setupModal').classList.add('hidden');
      $('resultModal').classList.add('hidden');
      $('radioFeed').innerHTML = '';
      this.oracle = null; this.oracleBusy = false;
      $('oracleBody').innerHTML = '';
      $('oracleSub').textContent = 'Simulates hundreds of possible race futures for each call you could make. Runs every lap.';
      race.radio.forEach((m) => this.pushRadio(m));
      race.onRadio = (m) => this.pushRadio(m);
      race.onPlayerLap = () => { if (!cfg.timeTrial && $('oracleAuto').checked) this.runOracle(); };
      race.onFlag = () => { if ($('oracleAuto').checked) this.runOracle(); };
      race.onFinish = () => { PW.Replay.finalize(race); PW.Audio.cheer(4, 0.4); setTimeout(() => { if (race === this.race) this.showResults(); }, 6500); };
      PW.Audio.init();
      this.ltQ = []; $('lowerThird').innerHTML = ''; $('radioBubble').classList.add('hidden');
      if (PW.View3D.ok) {
        try { PW.View3D.init($('view3d'), $('lens')); PW.View3D.build(race, cfg.tod || 'day'); this.syncQuality(); PW.View3D.warm(); }
        catch (e) { console.error(e); PW.View3D.ok = false; this.setView('map'); }
      }
      PW.Replay.reset(race);
      PW.Replay.auto = !cfg.drive && this.autoReplay !== false;
      PW.Replay.onEvent = () => this.renderReplayMenu();
      this.renderReplayMenu();
      document.querySelector('.trackwrap').classList.remove('replay-on');
      $('replayBadge').classList.add('hidden');
      this.startSeq = { t: 0, lit: 0, out: 5.2 + Math.random() * 1.8 };
      $('lights').classList.remove('hidden');
      $('lights').querySelectorAll('.pod').forEach((p) => p.classList.remove('on'));
      $('lightsTxt').textContent = 'FORMATION COMPLETE';
      $('ttHud').classList.toggle('hidden', !cfg.timeTrial); $('ttPanel').classList.toggle('hidden', !cfg.timeTrial);
      if (cfg.timeTrial) { // no lights: straight onto a flying out-lap
        this.startSeq = null; $('lights').classList.add('hidden'); PW.Replay.auto = false;
        if (PW.View3D.ok && PW.View3D.scene) { PW.View3D.shot = 'live'; PW.View3D.focusId = race.player.id; this.setCam('chase'); }
        PW.TimeTrial.init(race);
        PW.TimeTrial.onLap = (lap) => this.ttLap(lap);
        this.renderTT();
        this.flashDrive('OUT LAP · timing starts at the line', 'info', 3000);
      }
      $('autoEng').checked = race.autoEngineer;
      const P = race.player;
      $('cpDriver').innerHTML = `<span style="color:${P.color}">■</span> ${esc(P.name)} · ${esc(P.team.name)}`;
      $('hdrCircuit').textContent = cfg.season ? `Round ${cfg.season.round + 1}/${cfg.season.of} · ${race.def.name}` : `${race.def.name} — ${race.def.place}`;
      this.pitChoice = PW.bestDry(P, race.R, race.laps / 2);
      this.paused = false; this.setSpeed(this.speed || 4);
      this.layout();
      this.renderPanels();
    },

    setSpeed(v) {
      if (v === 0) this.paused = !this.paused;
      else { this.speed = this.cfg && this.cfg.drive ? 1 : v; this.paused = false; }
      this.syncSpeed();
    },

    syncSpeed() {
      document.querySelectorAll('#speedCtl button').forEach((b) => {
        const s = +b.dataset.speed;
        b.classList.toggle('on', s === 0 ? this.paused : !this.paused && s === this.speed);
      });
    },

    frame(dt, ts) {
      const race = this.race;
      if (!race) return;
      let simDt = 0, rp = null;
      if (PW.Replay.active) {
        rp = PW.Replay.update(this.paused || this.photo ? 0 : dt);
        if (!rp) this.endReplay(); else this.replayHud(rp);
      }
      if (rp || this.photo) { /* the race waits while a replay plays or a photo is being set up */ }
      else if (this.startSeq) this.stepLights(dt);
      else if (!this.paused && !race.over) {
        let sim = (simDt = dt * this.speed);
        while (sim > 1e-6) { const h = Math.min(0.05, sim); race.step(h); PW.Replay.record(race); PW.TimeTrial.update(race); sim -= h; }
        const ev = this.view === '3d' && PW.View3D.ok ? PW.Replay.maybeAuto(race) : null;
        if (ev) this.startReplay(ev);
      }
      if (this.view === 'map' && !rp) this.drawTrack(dt, ts);
      else this.render3d(dt, rp ? rp.simDt : simDt, ts, rp);
      if (ts - this.lastPanel > 180) { this.lastPanel = ts; this.renderPanels(); }
      if (ts - this.lastChart > 500) { this.lastChart = ts; this.drawChart(); this.drawWeather(); }
    },

    stepLights(dt) {
      const q = this.startSeq;
      q.t += dt;
      const want = Math.min(5, Math.max(0, Math.floor((q.t - 0.8) / 0.9) + 1));
      if (q.t > 0.8 && want > q.lit) {
        q.lit = want;
        $('lights').querySelectorAll('.pod').forEach((p, i) => p.classList.toggle('on', i < q.lit));
        $('lightsTxt').textContent = '';
        PW.View3D.setStartLights(q.lit);
        PW.Audio.beep(520, 0.22, 0.22);
      }
      if (q.t >= q.out) {
        this.startSeq = null;
        $('lights').querySelectorAll('.pod').forEach((p) => p.classList.remove('on'));
        $('lightsTxt').textContent = 'LIGHTS OUT AND AWAY WE GO!';
        PW.View3D.setStartLights(0);
        PW.Audio.beep(1040, 0.35, 0.25); PW.Audio.cheer(3, 0.25);
        setTimeout(() => $('lights').classList.add('hidden'), 1400);
        const V = PW.View3D;
        if (V.ok && V.scene) { V.shot = 'live'; V.dir.mode = 'chase'; V.dir.t = 0; V.dir.next = 7; V.focusId = this.race.player.id; }
        if (this.cfg.drive) { if (V.ok) this.setCam('chase'); this.flashDrive('GO! GO! GO!  Hold ↑ / W', 'info', 2600); }
      }
    },

    startReplay(ev) {
      if (!PW.View3D.ok || !PW.View3D.scene || PW.Replay.active || this.startSeq) return;
      if (this.view !== '3d') this.setView('3d');
      if (!PW.Replay.start(ev)) return;
      $('replayMenu').classList.add('hidden');
      this.stinger();
      $('replayCap').textContent = this.eventLabel(ev, true);
      const tag = $('replayTag');
      tag.textContent = this.reel ? `★ HIGHLIGHTS ${this.reel.i}/${this.reel.list.length}` : '⟲ REPLAY';
      tag.classList.toggle('reel', !!this.reel);
      $('replaySkip').textContent = this.reel ? 'Next ⏭' : 'Skip ⏭';
      $('reelExit').classList.toggle('hidden', !this.reel);
      $('replayBadge').classList.remove('hidden');
      document.querySelector('.trackwrap').classList.add('replay-on');
      PW.Audio.beep(660, 0.12, 0.12);
    },
    endReplay() {
      if (this.reel) { setTimeout(() => this.nextReel(), 380); this.stinger(); return; }
      this.stinger();
      $('replayBadge').classList.add('hidden');
      document.querySelector('.trackwrap').classList.remove('replay-on');
      this.focusKey = null;
      if (this.cfg && this.cfg.drive && PW.View3D.ok) this.setCam(PW.View3D.mode);
    },
    // ----- photo mode -----
    bindPhoto() {
      this.photos = [];
      const PRESETS = {
        Natural: { exposure: 1, sat: 1.08, contrast: 1.06, vignette: 0.3, grain: 0.015, tint: [1, 1, 1], bloom: 1 },
        Vivid: { exposure: 1.05, sat: 1.4, contrast: 1.16, vignette: 0.35, grain: 0.01, tint: [1, 1, 1], bloom: 1.1 },
        Cinematic: { exposure: 0.92, sat: 0.85, contrast: 1.2, vignette: 0.75, grain: 0.035, tint: [1.04, 1.0, 0.92], bloom: 1.2, letterbox: true },
        Noir: { exposure: 1.0, sat: 0, contrast: 1.3, vignette: 0.9, grain: 0.06, tint: [1, 1, 1], bloom: 0.8 },
        Golden: { exposure: 1.05, sat: 1.15, contrast: 1.08, vignette: 0.45, grain: 0.02, tint: [1.12, 1.0, 0.82], bloom: 1.3 },
        Retro: { exposure: 1.05, sat: 0.75, contrast: 0.9, vignette: 0.8, grain: 0.09, tint: [1.08, 1.0, 0.86], bloom: 0.9 },
      };
      this.photoPresets = PRESETS;
      $('photoPresets').innerHTML = Object.keys(PRESETS).map((k) => `<button data-p="${k}">${k}</button>`).join('');
      $('photoPresets').querySelectorAll('button').forEach((b) => (b.onclick = () => this.applyPreset(b.dataset.p)));
      $('photoBtn').onclick = () => (this.photo ? this.exitPhoto() : this.enterPhoto());
      $('photoExit').onclick = () => this.exitPhoto();
      $('photoShoot').onclick = () => this.capturePhoto();
      $('photoReset').onclick = () => { if (this.photo) { this.enterPhoto(true); } };
      document.querySelectorAll('#photoPanel [data-car]').forEach((b) => (b.onclick = () => this.photoCar(+b.dataset.car)));
      const sliders = { fov: [(v) => v + '°'], roll: [(v) => v + '°'], height: [(v) => (+v).toFixed(1) + 'm'], dof: [(v) => Math.round(v * 100) + '%'], aperture: [(v) => (+v).toFixed(2)],
        exposure: [(v) => (+v).toFixed(2)], sat: [(v) => (+v).toFixed(2)], contrast: [(v) => (+v).toFixed(2)], vignette: [(v) => (+v).toFixed(2)], grain: [(v) => (+v).toFixed(3)] };
      this.photoFmt = sliders;
      for (const k in sliders) $('ph-' + k).oninput = (e) => {
        const P = PW.View3D.photo; if (!P) return;
        P[k] = k === 'roll' ? (+e.target.value * Math.PI) / 180 : +e.target.value;
        e.target.nextElementSibling.textContent = sliders[k][0](e.target.value);
        $('photoPresets').querySelectorAll('button').forEach((b) => b.classList.remove('on'));
      };
      $('ph-letterbox').onchange = (e) => $('letterbox').classList.toggle('hidden', !e.target.checked);
      $('ph-hideui').onchange = (e) => $('trackwrap').classList.toggle('hide-ui', e.target.checked);
      // orbit / zoom / pan on the 3D canvas
      const cv = $('view3d'); let drag = null;
      cv.addEventListener('pointerdown', (e) => { if (!this.photo) return; drag = { x: e.clientX, y: e.clientY, pan: e.shiftKey || e.button === 2 }; cv.setPointerCapture(e.pointerId); });
      cv.addEventListener('pointermove', (e) => {
        if (!drag || !this.photo) return;
        const P = PW.View3D.photo, dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY;
        if (drag.pan) {
          const s = P.dist * 0.0025, cy = Math.cos(P.yaw), sy = Math.sin(P.yaw);
          P.pan.x += (sy * dx) * s; P.pan.z += (-cy * dx) * s; P.height = PW.clamp(P.height + dy * s, -0.3, 3); this.syncPhotoSliders();
        } else { P.yaw += dx * 0.008; P.pitch = PW.clamp(P.pitch + dy * 0.006, -0.05, 1.45); }
      });
      cv.addEventListener('pointerup', () => (drag = null));
      cv.addEventListener('contextmenu', (e) => { if (this.photo) e.preventDefault(); });
      cv.addEventListener('wheel', (e) => { if (!this.photo) return; e.preventDefault(); const P = PW.View3D.photo; P.dist = PW.clamp(P.dist * Math.exp(e.deltaY * 0.0012), 1.6, 120); }, { passive: false });
      $('photoClose').onclick = () => $('photoModal').classList.add('hidden');
      // In the claude.ai viewer, saving goes through the 'downloads' capability; locally the link's own download works.
      this.dl = null;
      if (window.claude && typeof window.claude.use === 'function') window.claude.use('downloads').then((d) => (this.dl = d)).catch(() => {});
      $('photoSave').onclick = async (e) => {
        if (!this.dl) return; // plain <a download> fallback
        e.preventDefault();
        const p = this.photos[this.photoIdx], tip = document.querySelector('.pv-tip');
        try {
          const blob = await (await fetch(p.url)).blob();
          await this.dl.save({ filename: p.name, data: blob });
          tip.textContent = 'Saved.';
        } catch (err) {
          const c = err && err.code;
          tip.textContent = c === 'declined' ? 'Save cancelled.' : c === 'rate_limited' ? 'Another save is in progress, try again in a moment.'
            : 'Saving isn\'t available here. Right-click (or long-press) the image and choose “Save image”.';
        }
      };
      $('photoDel').onclick = () => { this.photos.splice(this.photoIdx, 1); $('photoModal').classList.add('hidden'); this.renderGallery(); };
    },
    enterPhoto(reset) {
      const V = PW.View3D, race = this.race;
      if (!V.ok || !V.scene || !race || this.startSeq) return;
      if (this.view !== '3d') this.setView('3d');
      const fid = V.photo ? V.photo.focus : (V.focusId != null ? V.focusId : race.player.id);
      const m = V.cars.get(fid), p = m.root.position, off = V.camera.position.clone().sub(p);
      const dist = reset ? 10 : PW.clamp(off.length(), 6, 40);
      this.photoPrev = this.photoPrev || { paused: this.paused };
      V.photo = { focus: fid, yaw: reset ? m.yaw + Math.PI * 0.8 : Math.atan2(off.z, off.x), pitch: reset ? 0.12 : PW.clamp(Math.asin(PW.clamp(off.y / Math.max(0.01, off.length()), -1, 1)), -0.05, 1.3),
        dist, fov: reset ? 34 : PW.clamp(Math.round(V.camera.fov), 8, 90), roll: 0, height: 0.5, pan: new THREE.Vector3(), dof: V.post ? 0.8 : 0, aperture: 0.6 };
      this.photo = true;
      this.applyPreset('Natural', true);
      $('trackwrap').classList.add('photo-on'); $('trackwrap').classList.toggle('hide-ui', $('ph-hideui').checked);
      $('photoPanel').classList.remove('hidden'); $('photoHint').classList.remove('hidden');
      $('photoBtn').textContent = '✕ Exit photo';
      $('photoNote').textContent = V.post ? 'The race is frozen. Pick a subject, frame the shot, then capture.' : 'Depth of field and colour filters need the High or Ultra graphics setting (Q). Exposure and saturation still work.';
      document.querySelectorAll('#photoPanel .dof').forEach((el) => el.classList.toggle('hidden', !V.post));
      PW.Audio.update(8000, 0, 1, 0);
      this.photoCar(0); this.syncPhotoSliders(); this.renderGallery();
    },
    exitPhoto() {
      const V = PW.View3D;
      V.photo = null; this.photo = false; this.photoPrev = null;
      $('trackwrap').classList.remove('photo-on', 'hide-ui');
      ['photoPanel', 'photoHint', 'letterbox'].forEach((id) => $(id).classList.add('hidden'));
      $('ph-letterbox').checked = false;
      $('view3d').style.filter = '';
      $('photoBtn').textContent = '📷 Photo';
      this.focusKey = null;
    },
    applyPreset(name, silent) {
      const P = PW.View3D.photo, pr = this.photoPresets[name]; if (!P || !pr) return;
      Object.assign(P, { exposure: pr.exposure, sat: pr.sat, contrast: pr.contrast, vignette: pr.vignette, grain: pr.grain, tint: pr.tint, bloom: pr.bloom });
      $('ph-letterbox').checked = !!pr.letterbox; $('letterbox').classList.toggle('hidden', !pr.letterbox);
      $('photoPresets').querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.p === name));
      this.syncPhotoSliders();
      void silent;
    },
    syncPhotoSliders() {
      const P = PW.View3D.photo; if (!P) return;
      for (const k in this.photoFmt) {
        const el = $('ph-' + k), v = k === 'roll' ? Math.round((P.roll * 180) / Math.PI) : P[k];
        el.value = v; el.nextElementSibling.textContent = this.photoFmt[k][0](v);
      }
      if (!PW.View3D.post) $('view3d').style.filter = this.photoCSSFilter(); // no post pipeline: CSS fallback
    },
    photoCSSFilter() { const P = PW.View3D.photo; return P ? `brightness(${P.exposure}) saturate(${P.sat}) contrast(${P.contrast})` : ''; },
    photoCar(step) {
      const V = PW.View3D, P = V.photo, race = this.race; if (!P) return;
      const order = race.order().filter((c) => c.state !== 'dnf' || race.t - c.dnfT < 150);
      let i = order.findIndex((c) => c.id === P.focus); if (i < 0) i = 0;
      const c = order[(i + step + order.length) % order.length];
      P.focus = c.id; P.pan.set(0, 0, 0);
      $('photoCar').textContent = `${c.code} · P${race.positionOf(c)}`;
    },
    capturePhoto() {
      const V = PW.View3D, race = this.race; if (!this.photo) return;
      V.render(0, 0, performance.now(), true, PW.Replay.active ? PW.Replay.update(0) : null); // fresh frame, read back in the same task
      const src = $('view3d'), w = src.width, h = src.height, out = document.createElement('canvas');
      out.width = w; out.height = h;
      const g = out.getContext('2d');
      if (!V.post) g.filter = this.photoCSSFilter();
      g.drawImage(src, 0, 0); g.filter = 'none';
      g.drawImage($('flare'), 0, 0, w, h); // sun flare overlay
      const lb = $('ph-letterbox').checked, bar = Math.round(h * 0.11);
      if (lb) { g.fillStyle = '#000'; g.fillRect(0, 0, w, bar); g.fillRect(0, h - bar, w, bar); }
      if ($('ph-stamp').checked) {
        const c = race.cars[V.photo.focus], s = h / 900, y = lb ? h - bar / 2 : h - 34 * s;
        g.font = `900 italic ${Math.round(26 * s)}px Titillium Web, Arial`; g.textBaseline = 'middle'; g.fillStyle = '#fff';
        g.shadowColor = 'rgba(0,0,0,0.6)'; g.shadowBlur = 8 * s;
        g.fillText('PIT', 26 * s, y); const pw = g.measureText('PIT').width; g.fillStyle = '#ff2a1f'; g.fillText('WALL', 26 * s + pw, y);
        g.font = `600 ${Math.round(16 * s)}px Titillium Web, Arial`; g.fillStyle = '#e8ecf3'; g.textAlign = 'right';
        g.fillText(`${c.name} · ${c.team.name} · ${race.def.name} · Lap ${Math.min(race.laps, c.lap + 1)}`, w - 26 * s, y);
        g.textAlign = 'left'; g.shadowBlur = 0;
      }
      const url = out.toDataURL('image/png');
      this.photos.unshift({ url, meta: `${race.cars[V.photo.focus].name} · ${race.def.name} · ${w}×${h}`, name: `pitwall-${race.def.id}-${Date.now()}.png` });
      if (this.photos.length > 12) this.photos.pop();
      const fl = $('photoFlash'); fl.classList.remove('go'); void fl.offsetWidth; fl.classList.add('go');
      PW.Audio.beep(1800, 0.05, 0.15); setTimeout(() => PW.Audio.beep(900, 0.08, 0.1), 60);
      this.renderGallery();
    },
    renderGallery() {
      const gal = $('photoGallery');
      gal.innerHTML = this.photos.map((p, i) => `<img src="${p.url}" data-i="${i}" alt="Photo ${i + 1}">`).join('');
      gal.querySelectorAll('img').forEach((im) => (im.onclick = () => {
        const p = this.photos[+im.dataset.i]; this.photoIdx = +im.dataset.i;
        $('photoBig').src = p.url; $('photoMeta').textContent = p.meta; $('photoSave').href = p.url; $('photoSave').download = p.name;
        document.querySelector('.pv-tip').textContent = 'If saving doesn\'t start, right-click (or long-press) the image and choose “Save image”.';
        $('photoModal').classList.remove('hidden');
      }));
    },

    // ----- highlights reel -----
    playHighlights() {
      const list = PW.Replay.highlights();
      if (!list.length || !PW.View3D.ok) return;
      this.reel = { list, i: 0 };
      $('resultModal').classList.add('hidden');
      if (this.view !== '3d') this.setView('3d');
      this.paused = false; this.syncSpeed();
      this.nextReel();
    },
    nextReel() {
      const r = this.reel;
      if (!r) return;
      while (r.i < r.list.length) {
        const ev = r.list[r.i++];
        PW.Replay.active = null;
        this.startReplay(ev);
        if (PW.Replay.active) return;
      }
      this.endReel();
    },
    endReel() {
      this.reel = null;
      PW.Replay.stop();
      $('replayBadge').classList.add('hidden');
      $('reelExit').classList.add('hidden');
      document.querySelector('.trackwrap').classList.remove('replay-on');
      if (this.race && this.race.over) $('resultModal').classList.remove('hidden');
    },

    stinger() {
      const st = $('stinger');
      st.classList.remove('go'); void st.offsetWidth; st.classList.add('go');
      PW.Audio.beep(220, 0.25, 0.06);
    },
    replayHud(rp) {
      const sm = rp.speed < 0.9 ? `SLOW-MO ${rp.speed.toFixed(2)}×` : '';
      $('replaySpeed').textContent = rp.pitE != null && rp.pitE > 0 ? `⏱ ${rp.pitE.toFixed(1)}s${sm ? ' · ' + sm : ''}` : sm;
      $('replayBar').style.width = Math.min(100, rp.progress * 100) + '%';
    },
    eventLabel(ev, long) {
      const X = this.race.cars[ev.x];
      if (ev.type === 'start') return long ? `Lights out at ${this.race.def.name} · ${X.code} from pole` : 'Race start';
      if (ev.type === 'finish') return long ? `🏁 ${X.name} wins the ${this.race.def.name} Grand Prix` : `${X.code} takes the chequered flag`;
      if (ev.type === 'crash') { const t = `${X.code} crashes out`; return long ? `${t} · Lap ${ev.lap}` : t; }
      if (ev.type === 'pit') {
        const t = `${X.code} pit stop ${ev.stopT.toFixed(1)}s, ${ev.from}→${ev.to}${ev.slow ? ' (slow!)' : ''}`;
        return long ? `${t} · Lap ${ev.lap}` : t;
      }
      const t = `${X.code} passes ${this.race.cars[ev.y].code} for P${ev.pos}`;
      return long ? `${t} · Lap ${ev.lap}` : t;
    },

    renderReplayMenu() {
      const R = PW.Replay, race = this.race;
      $('replayCount').textContent = R.events.length;
      const menu = $('replayMenu');
      if (menu.classList.contains('hidden') || !race) return;
      const items = R.events.slice().reverse().slice(0, 30).map((e, i) => {
        const X = race.cars[e.x];
        return `<button class="rm-item" data-i="${R.events.length - 1 - i}"><span class="c" style="background:${X.color}"></span><span>${e.type === 'pit' ? '🔧 ' : ''}${esc(this.eventLabel(e))}</span><small>L${e.lap}</small></button>`;
      }).join('');
      menu.innerHTML = `<label class="rm-auto"><input type="checkbox" id="replayAuto" ${R.auto ? 'checked' : ''}> Auto-replay big moments${this.cfg && this.cfg.drive ? ' (pauses your driving)' : ''}</label>` +
        (items || '<div class="rm-empty">No overtakes or pit stops recorded yet. Moments from the last 60 seconds of racing appear here.</div>');
      $('replayAuto').onchange = (e) => { R.auto = e.target.checked; this.autoReplay = e.target.checked; };
      menu.querySelectorAll('.rm-item').forEach((b) => (b.onclick = (e) => { e.stopPropagation(); this.startReplay(R.events[+b.dataset.i]); }));
    },

    pitTimerHud() {
      const P = this.race.player, el = $('pitTimer');
      const p = P && P.state === 'pit' && P.pit;
      if (p && p.phase !== 'in') {
        const e = p.phase === 'stop' ? p.stopT0 - p.stopT : p.stopT0;
        $('pitTime').textContent = e.toFixed(1) + 's';
        $('pitTyres').innerHTML = `${tyre(p.from)} → ${tyre(p.c)}`;
        el.className = 'pit-timer ' + (p.phase === 'out' ? (e < 2.6 ? 'good' : e < 3.6 ? 'ok' : 'bad') : '');
      } else el.classList.add('hidden');
    },

    // ----- time trial -----
    ttHud() {
      const TT = PW.TimeTrial, race = this.race, c = race.player;
      if (!TT.active) return;
      const timing = !!TT.cur, t = timing ? race.t - c.lapStart : 0;
      const tm = $('ttTime');
      tm.textContent = timing ? PW.fmtLap(Math.max(0, t)) : 'OUT LAP';
      tm.classList.toggle('invalid', !!(TT.cur && TT.cur.invalid));
      const d = TT.delta(), de = $('ttDelta'), inv = TT.cur && TT.cur.invalid;
      de.textContent = inv ? inv.toUpperCase() : d == null ? '' : (d >= 0 ? '+' : '−') + Math.abs(d).toFixed(3);
      de.className = 'tt-delta mono ' + (d == null || inv ? '' : d <= 0 ? 'ahead' : 'behind');
      const last = TT.laps[0], fresh = !TT.cur || TT.cur.sec[0] == null;
      for (let i = 0; i < 3; i++) {
        const el = $('ttS' + i), v = TT.cur && TT.cur.sec[i] != null ? TT.cur.sec[i] : fresh && last ? last.sec[i] : null;
        el.textContent = v != null ? v.toFixed(3) : 'S' + (i + 1);
        el.className = v != null ? TT.sectorClass(i, v) : '';
      }
      $('ttSub').textContent = TT.ghost ? `vs ${TT.ghost.label} ${PW.fmtLap(TT.ghost.t)}` : 'Ghost off';
    },
    ttLap(lap) {
      const msg = !lap.valid ? `LAP DELETED · ${lap.why}` : lap.pb ? `NEW PERSONAL BEST · ${PW.fmtLap(lap.t)}${lap.medal ? ' ' + lap.medal : ''}` : `${PW.fmtLap(lap.t)}${lap.medal ? ' ' + lap.medal : ''}`;
      this.flashDrive(msg, !lap.valid ? 'bad' : lap.pb ? 'info' : 'warn', 2600);
      if (lap.pb) { PW.Audio.cheer(1.6, 0.18); PW.Audio.beep(1320, 0.12, 0.15); }
      this.renderTT();
    },
    renderTT() {
      const TT = PW.TimeTrial, race = this.race; if (!TT.active) return;
      const rec = TT.record;
      $('ttCircuit').textContent = race.def.name;
      $('ttPB').textContent = rec ? PW.fmtLap(rec.t) : '—';
      const recTeam = rec && PW.TEAMS.find((t) => t.id === rec.team);
      $('ttPBInfo').textContent = rec ? `${recTeam ? recTeam.name + ' · ' : ''}${new Date(rec.date).toLocaleDateString()}` : 'No record yet on this circuit';
      $('ttMedalNow').textContent = rec ? (TT.medals.find(([, t]) => rec.t <= t) || [''])[0] : '';
      $('ttMedals').innerHTML = TT.medals.map(([m, t]) => `<div class="${rec && rec.t <= t ? 'got' : ''}">${m}<b>${PW.fmtLap(t)}</b></div>`).join('');
      document.querySelectorAll('#ttGhostSeg button').forEach((b) => b.classList.toggle('on', b.dataset.g === TT.mode));
      $('ttLaps').innerHTML = TT.laps.length ? TT.laps.slice(0, 20).map((l) => {
        const cls = !l.valid ? '' : l.pb ? 'purple' : l.sessionBest ? 'green' : '';
        return `<div class="tt-lap ${l.valid ? '' : 'inv'}"><span class="muted">L${l.n}</span><span class="lt ${cls}">${PW.fmtLap(l.t)}</span>
          <span class="ls">${l.valid ? l.sec.map((v) => v.toFixed(2)).join(' · ') : esc(l.why)}</span><span>${l.medal || ''}</span></div>`;
      }).join('') : '<div class="muted">Cross the line to start your first timed lap.</div>';
    },

    syncQuality() { $('qualityBtn').textContent = (PW.View3D.quality || 'high').toUpperCase(); },

    flashDrive(text, cls, ms) {
      const el = $('driveMsg');
      el.textContent = text; el.className = 'drive-msg ' + cls;
      clearTimeout(this.dmT);
      this.dmFlash = ms ? performance.now() + ms : 0;
      if (ms) this.dmT = setTimeout(() => { el.classList.add('hidden'); this.dmFlash = 0; }, ms);
    },

    driveStatus() {
      const P = this.race.player, H = PW.Drive.hud;
      if (!this.cfg.drive || !P || this.dmFlash > performance.now()) return;
      const el = $('driveMsg');
      let t = '', cls = 'warn';
      if (P.state === 'pit') { t = P.pit && P.pit.phase === 'stop' ? 'PIT STOP' : 'PIT LANE · 80 km/h limiter'; cls = 'info'; }
      else if (P.state === 'run') {
        if (H.spun) { t = 'SPUN! Press R to recover'; cls = 'bad'; }
        else if (H.off) t = 'OFF TRACK';
        else if (this.race.flag === 'sc') { t = 'SAFETY CAR · no overtaking'; }
        else if (this.race.flag === 'vsc') { t = 'VSC · speed limited'; }
        else if (P.pitCall && PW.mod(P.dist, this.race.track.L) > this.race.track.pitIn - 400 && PW.mod(P.dist, this.race.track.L) < this.race.track.pitIn) { t = 'BOX THIS LAP · pit entry is automatic'; cls = 'info'; }
      }
      if (t) { el.textContent = t; el.className = 'drive-msg ' + cls; } else el.classList.add('hidden');
    },

    setView(v) {
      if (v === '3d' && !PW.View3D.ok) v = 'map';
      this.view = v;
      document.querySelectorAll('#viewTabs button').forEach((b) => b.classList.toggle('on', b.dataset.v === v));
      $('trackwrap').classList.toggle('map-mode', v === 'map');
      $('view3d').classList.toggle('hidden', v === 'map');
      $('trackCanvas').classList.toggle('hidden', v !== 'map');
      if (v === 'map') PW.Audio.update(8000, 0, 1, 0);
      requestAnimationFrame(() => this.layout());
    },

    setCam(c) {
      PW.View3D.mode = c;
      if (PW.View3D.spot !== undefined) PW.View3D.spot = null;
      document.querySelectorAll('#camTabs button').forEach((b) => b.classList.toggle('on', b.dataset.c === c));
      document.body.classList.toggle('cam-helmet', c === 'helmet'); // the dashboard moves aside so it doesn't cover the helmet
    },

    render3d(dt, simDt, ts, rp) {
      const V = PW.View3D, race = this.race;
      if (!V.ok || !V.scene) return;
      const res = V.render(dt, simDt, ts, this.paused || !!this.startSeq || !!this.photo, rp);
      if (!res || !res.focus) return;
      const f = res.focus, tel = res.tel;
      // HUD
      if (ts - (this.lastHud || 0) > 60) {
        this.lastHud = ts;
        const order = race.order(), pos = order.indexOf(f) + 1;
        $('hudPos').textContent = f.state === 'dnf' ? 'OUT' : 'P' + pos;
        $('hudLap').textContent = this.cfg.timeTrial ? `LAP ${f.lap + 1}` : `LAP ${Math.min(race.laps, f.lap + 1)}/${race.laps}`;
        $('hudSpd').textContent = Math.round(PW.Settings.speed(tel.kmh));
        $('hudGear').textContent = tel.gear;
        const rf = PW.clamp((tel.rpm - 6500) / 5500, 0, 1), lit = Math.round(rf * 15);
        $('hudRpm').querySelectorAll('i').forEach((el, i) => el.classList.toggle('on', i < lit));
        $('hudRing').style.setProperty('--rpm', (0.08 + rf * 0.92).toFixed(3));
        $('hudThr').style.height = tel.thr * 100 + '%';
        $('hudBrk').style.height = tel.brk * 100 + '%';
        $('hudWearBar').style.width = Math.max(0, 100 - f.wear) + '%';
        $('hudWearBar').style.background = f.wear < 50 ? 'var(--green)' : f.wear < 80 ? 'var(--yellow)' : '#ff3341';
        $('rtOf').textContent = '/' + race.cars.filter((c) => c.state !== 'dnf' || c === f).length;
        const fi = order.indexOf(f), ah = order[fi - 1], bh = order[fi + 1];
        const ia = ah && f.state !== 'dnf' ? race.interval(f, ah) : null, ib = bh && bh.state !== 'dnf' ? race.interval(bh, f) : null;
        $('rtAhead').innerHTML = ah && !this.cfg.timeTrial ? `<em>▲</em>${ah.code} <b>${ia == null ? '—' : '+' + Math.max(0, ia).toFixed(1)}</b>` : '';
        $('rtBehind').innerHTML = bh && bh.state !== 'dnf' && !this.cfg.timeTrial ? `<em>▼</em>${bh.code} <b>${ib == null ? '—' : '−' + Math.max(0, ib).toFixed(1)}</b>` : '';
        $('hudDrs').classList.toggle('on', f.manual ? PW.Drive.hud.drs : !!res.drs);
        if (f.manual) { const H = PW.Drive.hud; $('hudErs').style.height = Math.round(H.soc * 100) + '%'; $('hudErs').parentNode.className = 'ers' + (H.clip ? ' clip' : H.boost ? ' boost' : ''); $('hudOvt').className = 'ovt' + (H.ovt ? ' on' : '') + (H.boost ? ' fire' : ''); }
        if (!rp) $('hudTime').textContent = f.state === 'run' || f.state === 'pit' ? PW.fmtLap(Math.max(0, race.t - f.lapStart)).replace(/\d$/, '') : '—';
        if (!rp) this.driveStatus();
        if (this.cfg.timeTrial) this.ttHud();
        this.pitTimerHud();
        const ht = $('hudTyre'); ht.className = 'tyre-ico ' + f.compound; ht.textContent = f.compound;
        $('hudWear').textContent = Math.round(f.wear) + '%';
        const camName = { photo: 'Photo mode', rpitin: 'Pit lane replay', rpitwide: 'Pit lane replay', rpitover: 'Overhead replay', rpitside: 'Pit lane replay', pitcam: 'Pit lane', tv: 'TV camera', chase: 'Chase cam', cockpit: 'Cockpit', onboard: 'T-cam', heli: 'Helicopter', grid: 'Starting grid' }[res.cam] || '';
        const key = f.id + res.cam;
        if (this.focusKey !== key) {
          this.focusKey = key;
          $('rtCam').innerHTML = `<i style="background:${f.color}"></i>${camName} · ${esc(f.name)}`;
          $('focusTag').innerHTML = `<span class="c" style="background:${f.color}"></span><span class="t"><small>${camName}</small><b>${esc(f.name)}</b><small>${esc(f.team.name)}</small></span>`;
          this.renderPanels();
        }
        this.drawMinimap(f);
      }
      // sound
      if (!this.startSeq || this.startSeq.lit > 0) {
        const d = res.camDist, prev = this.prevCamDist ?? d;
        this.prevCamDist = d;
        const vr = dt > 0 ? PW.clamp((d - prev) / dt, -200, 200) : 0;
        let vol, dop = 1;
        if (res.cam === 'onboard' || res.cam === 'cockpit' || res.cam === 'helmet') vol = 1;
        else if (res.cam === 'chase') vol = 0.8;
        else if (res.cam === 'grid') vol = 0.7;
        else { vol = PW.clamp(45 / Math.max(1, d), 0.05, 0.9); dop = PW.clamp(340 / (340 + vr), 0.75, 1.3); }
        if (this.paused || this.photo || this.cfg.attract || this.inMenu || (race.over && !rp)) vol = 0;
        if (this.speed > 8) vol *= 0.35;
        let rpm = this.startSeq ? 9000 + Math.sin(ts / 90) * 1500 + this.startSeq.lit * 300 : tel.rpm;
        if (rp) { rpm *= 0.5 + 0.5 * rp.speed; dop *= 0.6 + 0.4 * rp.speed; } // slow-mo drops the pitch
        const wind = PW.clamp(tel.kmh / 320, 0, 1) * (res.cam === 'onboard' || res.cam === 'cockpit' || res.cam === 'helmet' ? 1 : 0.3) + race.wx.rain * 0.7;
        // throttle, tyre squeal and kerb rumble for the car on screen
        const fc = res.focus, fm = fc && PW.View3D.cars && PW.View3D.cars.get(fc.id), mine = fc && fc.manual && !rp;
        const thrA = this.startSeq ? 1 : mine ? PW.Drive.input.thr : fm ? (fm.thr != null ? fm.thr : 1) : 1;
        const lat = fm ? Math.abs(fm.lat || 0) : 0, kerbA = tel.kmh > 40 && lat > 6.9 && lat < 9.5 && (res.cam === 'chase' || res.cam === 'cockpit' || res.cam === 'onboard' || res.cam === 'helmet') ? 1 : 0;
        PW.Audio.extra(thrA, mine ? PW.Drive.hud.slide || 0 : 0, kerbA, this.paused ? 0 : vol);
        PW.Audio.update(rpm, vol, dop, this.paused ? 0 : wind);
      }
    },

    drawMinimap(f) {
      const s = this.sizeCanvas($('minimap'));
      if (!s) return;
      const { g, w, h } = s, tr = this.race.track;
      if (!this.mini || this.mini.w !== w || this.mini.tr !== tr) {
        const X = this.fit(tr, w, h, 10), path = new Path2D();
        for (let i = 0; i <= tr.K; i += 4) { const k = i % tr.K, p = X(tr.x[k], tr.y[k]); i ? path.lineTo(p[0], p[1]) : path.moveTo(p[0], p[1]); }
        path.closePath();
        this.mini = { w, tr, X, path };
      }
      const { X, path } = this.mini;
      g.clearRect(0, 0, w, h);
      g.lineJoin = 'round'; g.strokeStyle = '#3a4254'; g.lineWidth = 4; g.stroke(path);
      g.strokeStyle = '#0d1118'; g.lineWidth = 2; g.stroke(path);
      for (const c of this.race.cars) {
        if (c.state === 'dnf') continue;
        const p = tr.posAt(c.dist), q = X(p.x, p.y);
        g.fillStyle = c.color; g.beginPath(); g.arc(q[0], q[1], c === f || c.isPlayer ? 3.6 : 2.4, 0, 7); g.fill();
        if (c === f) { g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.beginPath(); g.arc(q[0], q[1], 6, 0, 7); g.stroke(); }
      }
    },

    lowerThird(key, text, color, keyColor) {
      this.ltQ.push({ key, text, color, keyColor });
      if (this.ltQ.length > 3) this.ltQ.splice(0, this.ltQ.length - 3);
      if (!this.ltBusy) this.nextLowerThird();
    },
    nextLowerThird() {
      const it = this.ltQ.shift(), box = $('lowerThird');
      if (!it) { this.ltBusy = false; return; }
      this.ltBusy = true;
      box.innerHTML = `<div class="lt"><span class="c" style="background:${it.color || '#e10600'}"></span><span class="k" style="background:${it.keyColor || '#e10600'}">${esc(it.key)}</span><span class="x">${esc(it.text)}</span></div>`;
      setTimeout(() => { const el = box.firstChild; if (el) el.classList.add('out'); }, 3300);
      setTimeout(() => this.nextLowerThird(), 3650);
    },
    teamRadio(text, car) {
      const b = $('radioBubble');
      b.innerHTML = `<small>TEAM RADIO · ${esc(car ? car.code : 'PIT WALL')} <span class="wave"><i></i><i></i><i></i><i></i></span></small><div>${esc(text)}</div>`;
      b.classList.remove('hidden');
      b.style.animation = 'none'; void b.offsetWidth; b.style.animation = '';
      clearTimeout(this.rbT);
      this.rbT = setTimeout(() => b.classList.add('hidden'), 4200);
      PW.Audio.beep(1500, 0.06, 0.08);
    },

    // ======================= controls =======================
    bindControls() {
      document.querySelectorAll('#speedCtl button').forEach((b) => (b.onclick = () => this.setSpeed(+b.dataset.speed)));
      $('newRaceBtn').onclick = () => { this.paused = true; this.syncSpeed(); PW.Audio.update(8000, 0, 1, 0); $('setupModal').classList.remove('hidden'); this.drawPreviews(); };
      document.querySelectorAll('#modeSeg button').forEach((b) => (b.onclick = () => this.setMode(b.dataset.mode)));
      document.querySelectorAll('#pitSeg button').forEach((b) => (b.onclick = () => {
        this.pitChoice = b.dataset.c;
        const P = this.race && this.race.player;
        if (P && P.pitCall) P.pitCall = this.pitChoice; // change the tyres on an armed call
        this.renderPanels();
      }));
      $('boxBtn').onclick = () => this.toggleBox();
      // Touch controls follow each finger: slide a thumb from ◀ to ▶, or from GAS to
      // BRAKE, and the button under it takes over without lifting. A finger in the
      // gap between two buttons keeps the last one it pressed.
      const tpBtns = [...document.querySelectorAll('#touchpad button[data-t]')], fingers = new Map();
      const tpSync = () => {
        const t = {}; fingers.forEach((k) => { if (k) t[k] = true; });
        PW.Drive.touch = t; tpBtns.forEach((b) => b.classList.toggle('down', !!t[b.dataset.t]));
      };
      const tpAt = (e) => { const el = document.elementFromPoint(e.clientX, e.clientY), b = el && el.closest && el.closest('#touchpad button[data-t]'); return b ? b.dataset.t : null; };
      tpBtns.forEach((b) => {
        b.addEventListener('pointerdown', (e) => {
          e.preventDefault(); try { b.releasePointerCapture(e.pointerId); } catch (err) {}
          fingers.set(e.pointerId, b.dataset.t); tpSync();
          if (b.dataset.t === 'gas') PW.Drive.gasTap = true; // a quick tap latches auto throttle (drive.js)
          if (navigator.vibrate && e.pointerType === 'touch') try { navigator.vibrate(8); } catch (err) {}
        });
        b.addEventListener('contextmenu', (e) => e.preventDefault());
      });
      window.addEventListener('pointermove', (e) => {
        if (!fingers.has(e.pointerId)) return;
        const k = tpAt(e); if (k && k !== fingers.get(e.pointerId)) { fingers.set(e.pointerId, k); tpSync(); }
      }, { passive: true });
      const tpUp = (e) => { if (fingers.delete(e.pointerId)) tpSync(); };
      window.addEventListener('pointerup', tpUp); window.addEventListener('pointercancel', tpUp);
      window.addEventListener('blur', () => { fingers.clear(); tpSync(); });
      $('replayBtn').onclick = (e) => { e.stopPropagation(); $('replayMenu').classList.toggle('hidden'); this.renderReplayMenu(); };
      document.addEventListener('click', (e) => { if (!e.target.closest('.replay-wrap')) $('replayMenu').classList.add('hidden'); });
      $('replaySkip').onclick = () => { PW.Replay.stop(); this.endReplay(); };
      $('reelExit').onclick = () => this.endReel();
      this.bindPhoto();
      document.querySelectorAll('#ttGhostSeg button').forEach((b) => (b.onclick = () => { PW.TimeTrial.setMode(b.dataset.g); this.renderTT(); }));
      $('ttClear').onclick = () => { if (confirm('Delete your best lap and ghost for this circuit?')) { PW.TimeTrial.clearRecord(); this.renderTT(); } };
      $('qualityBtn').onclick = () => {
        const V = PW.View3D; if (!V.ok || !V.renderer) return;
        const order = ['low', 'medium', 'high', 'ultra'];
        V.setQuality(order[(order.indexOf(V.quality) + 1) % order.length]); if (PW.Settings) PW.Settings.data.quality = V.quality; V.setStartLights(this.startSeq ? this.startSeq.lit : 0); this.syncQuality();
      };
      document.querySelectorAll('#viewTabs button').forEach((b) => (b.onclick = () => this.setView(b.dataset.v)));
      document.querySelectorAll('#camTabs button').forEach((b) => (b.onclick = () => this.setCam(b.dataset.c)));
      $('soundBtn').onclick = () => { PW.Audio.init(); PW.Audio.setMuted(!PW.Audio.muted); $('soundBtn').textContent = PW.Audio.muted ? '🔇' : '🔊'; };
      $('theaterBtn').onclick = () => { document.body.classList.toggle('theater'); requestAnimationFrame(() => { this.layout(); PW.View3D.resize && PW.View3D.resize(); }); };
      $('tower').onclick = (e) => {
        const tr = e.target.closest('tr');
        if (!tr || !this.race || !PW.View3D.ok) return;
        const id = +tr.dataset.id;
        PW.View3D.focusId = id;
        if (PW.View3D.mode === 'director') this.setCam('tv');
        if (this.view !== '3d') this.setView('3d');
        this.renderPanels();
      };
      $('autoEng').onchange = (e) => {
        if (!this.race) return;
        this.race.autoEngineer = e.target.checked;
        this.race.say(e.target.checked ? 'Engineer: copy, I\'ll handle the pit calls.' : 'Engineer: understood, your call from here.', 'player');
      };
      $('oracleRun').onclick = () => this.runOracle();
      document.querySelectorAll('#chartTabs button').forEach((b) => (b.onclick = () => {
        this.chartTab = b.dataset.t;
        document.querySelectorAll('#chartTabs button').forEach((x) => x.classList.toggle('on', x === b));
        this.drawChart();
      }));
      document.querySelectorAll('#gapModeTabs button').forEach((b) => (b.onclick = () => {
        this.gapMode = b.dataset.g;
        document.querySelectorAll('#gapModeTabs button').forEach((x) => x.classList.toggle('on', x === b));
        this.renderPanels();
      }));
      window.addEventListener('keydown', (e) => {
        if (!this.race || e.target.tagName === 'INPUT' || !$('setupModal').classList.contains('hidden')) return;
        if (e.code === 'Space') { e.preventDefault(); this.setSpeed(0); }
        else if (e.key === 'b' || e.key === 'B') this.toggleBox();
        else if (e.key === '1') this.setMode('push');
        else if (e.key === '2') this.setMode('std');
        else if (e.key === '3') this.setMode('save');
        else if (e.key === 'o' || e.key === 'O') this.runOracle();
        else if (e.key === 't' || e.key === 'T') $('theaterBtn').click();
        else if (e.key === 'q' || e.key === 'Q') $('qualityBtn').click();
        else if (e.key === 'f' || e.key === 'F') this.photo ? this.exitPhoto() : this.enterPhoto();
        else if (e.key === 'Enter' && this.photo) { e.preventDefault(); this.capturePhoto(); }
        else if (e.key === 'p' || e.key === 'P') { const ev = PW.Replay.events[PW.Replay.events.length - 1]; if (ev) this.startReplay(ev); }
        else if (e.key === 'Escape' && this.photo) this.exitPhoto();
        else if (e.key === 'Escape' && this.reel) this.endReel();
        else if (e.key === 'Escape' && PW.Replay.active) { PW.Replay.stop(); this.endReplay(); }
        else if ((e.key === 'r' || e.key === 'R') && this.cfg && this.cfg.drive) { PW.Drive.recover(this.race, this.race.player); PW.TimeTrial.invalidate('Car recovered'); }
        else if (e.key === 'm' || e.key === 'M') $('soundBtn').click();
        else if ((e.key === 'c' || e.key === 'C') && PW.View3D.ok) {
          const cams = ['director', 'tv', 'chase', 'helmet', 'cockpit', 'onboard', 'heli'];
          this.setCam(cams[(cams.indexOf(PW.View3D.mode) + 1) % cams.length]);
        }
      });
    },

    setMode(m) {
      const P = this.race && this.race.player;
      if (!P || P.state === 'dnf' || P.state === 'fin') return;
      if (P.mode !== m) {
        P.mode = m;
        this.race.say({ push: 'Push now, push! Everything you have.', std: 'Back to standard mode.', save: 'Manage the tyres and fuel, lift and coast.' }[m], 'player', P);
      }
      this.renderPanels();
    },

    toggleBox() {
      const race = this.race, P = race && race.player;
      if (!P || P.state !== 'run') return;
      if (P.pitCall) {
        P.pitCall = null; P.schedule = null;
        race.say('Stay out, stay out! Cancel the stop.', 'player', P);
      } else {
        P.pitCall = this.pitChoice; P.schedule = null;
        race.say(`Box, box. ${C[this.pitChoice].name}s.`, 'player', P);
      }
      this.renderPanels();
    },

    // ======================= oracle =======================
    runOracle() {
      const race = this.race;
      if (!race || race.over || this.oracleBusy) return;
      const P = race.player;
      if (!P || P.state === 'dnf' || P.state === 'fin') { $('oracleSub').textContent = 'No live strategy to evaluate.'; return; }
      this.oracleBusy = true;
      $('oracleSub').innerHTML = '<span class="spinner"></span> Simulating futures…';
      PW.Oracle.runAsync(race, 140, (res) => {
        this.oracleBusy = false;
        if (race !== this.race) return;
        this.oracle = res;
        this.renderOracle();
      });
    },

    renderOracle() {
      const res = this.oracle, race = this.race;
      if (!res) { $('oracleSub').textContent = 'Race is decided — nothing left to simulate.'; $('oracleBody').innerHTML = ''; return; }
      const runs = res.N * res.cands.length;
      $('oracleSub').textContent = `${runs.toLocaleString()} simulated races from lap ${res.lap} in ${Math.round(res.ms)} ms · weather sampled from forecast`;
      const b = res.best;
      const P = race.player;
      const pct = (x) => (x * 100 < 0.5 ? '–' : Math.round(x * 100) + '%');
      let verdict = `<b>${esc(b.label)}</b> — expected P${b.ePos.toFixed(1)}, ${b.ePts.toFixed(1)} pts`;
      const stay = res.cands.find((c) => c.id === 'stay');
      if (stay && stay !== b) verdict += ` <span class="muted">(+${(b.ePts - stay.ePts).toFixed(1)} pts vs staying out)</span>`;
      const rows = res.cands.map((c, i) => {
        const bars = c.dist.map((d, k) => `<i class="${k < 3 ? 'pod' : k < 10 ? 'pts' : ''}" style="height:${Math.max(4, Math.min(100, d * 250))}%"></i>`).join('');
        return `<div class="orow ${i === 0 ? 'best' : ''}">
          <span class="lbl" title="${esc(c.label)}">${esc(c.label)}</span>
          <span class="num">P${c.ePos.toFixed(1)}</span>
          <span class="num">${pct(c.pPod)}</span>
          <span class="dist" title="Finishing position distribution P1→P${c.dist.length}">${bars}</span>
          <button class="apply" data-i="${i}">Apply</button>
        </div>`;
      }).join('');
      $('oracleBody').innerHTML = `<div class="oracle-verdict">${verdict}</div>
        <div class="orow head"><span>Call</span><span class="num">Avg</span><span class="num">Pod.</span><span>P1 → P${race.cars.length}</span><span></span></div>${rows}`;
      $('oracleBody').querySelectorAll('.apply').forEach((btn) => (btn.onclick = () => this.applyCandidate(res.cands[+btn.dataset.i], res)));
    },

    applyCandidate(c, res) {
      const race = this.race, P = race.player;
      if (!P || P.state === 'dnf' || P.state === 'fin') return;
      if (race.autoEngineer) { race.autoEngineer = false; $('autoEng').checked = false; }
      if (c.at === -1) { P.pitCall = null; P.schedule = null; race.say('Plan: stay out. We extend this stint.', 'player', P); }
      else if (c.c !== 'auto') { P.pitCall = c.c; P.schedule = null; this.pitChoice = c.c; race.say(`Plan confirmed: ${c.label}.`, 'player', P); }
      else {
        P.pitCall = null;
        P.schedule = { lap: res.playerLap + 1 + c.at, c: 'auto' };
        race.say(`Plan: box at the end of lap ${P.schedule.lap}.`, 'player', P);
      }
      this.renderPanels();
    },

    // ======================= panels =======================
    renderPanels() {
      const race = this.race;
      if (!race) return;
      const order = race.order();
      const P = race.player;
      // header
      $('hdrLap').textContent = this.cfg.timeTrial ? `${race.player.lap + 1}` : `${Math.min(race.laps, race.leaderLap + 1)}/${race.laps}`;
      const fp = $('flagPill');
      const fl = race.over || race.chequered ? 'chequered' : race.flag;
      fp.className = 'flag ' + fl;
      fp.textContent = { green: 'GREEN', sc: 'SAFETY CAR', vsc: 'VSC', chequered: 'CHEQUERED' }[fl];
      const banner = $('banner');
      if (fl === 'green') banner.classList.add('hidden');
      else {
        banner.classList.remove('hidden');
        banner.className = 'banner ' + (fl === 'vsc' ? 'vsc' : fl === 'chequered' ? 'fin' : '');
        banner.textContent = { sc: 'SAFETY CAR', vsc: 'VIRTUAL SAFETY CAR', chequered: '🏁 CHEQUERED FLAG' }[fl];
      }
      const r = race.wx.rain;
      $('hdrWeather').textContent = `${r < 0.05 ? (race.wx.w > 0.1 ? '⛅' : '☀') : r < 0.5 ? '🌦' : '⛈'} ${rainWord(r)} · track ${Math.round(race.wx.w * 100)}% wet${PW.TrackTemp ? PW.TrackTemp.label(race) : ''}${PW.Wind && PW.Wind.label ? PW.Wind.label(race) : ''}${PW.TrackEvo ? PW.TrackEvo.label(race) : ''}`;
      $('hdrClock').textContent = fmtClock(race.t);
      const fast = race.fastest;
      $('trackMeta').innerHTML = `<b>${esc(race.def.name)}</b><br>${(race.track.L / 1000).toFixed(3)} km · ${race.track.corners.length} turns${fast ? `<br>Fastest lap <span class="purple">${fast.car.code} ${PW.fmtLap(fast.t)}</span>` : ''}`;

      // tower
      let html = '';
      order.forEach((c, i) => {
        if (c.absent) return; // online: cars sitting out
        const ahead = order[i - 1];
        let gap;
        if (c.state === 'dnf') gap = 'OUT';
        else if (i === 0) gap = race.chequered && c.state === 'fin' ? 'WINNER' : 'LEADER';
        else if (this.gapMode === 'lead') gap = race.gapToLeader(c).txt;
        else {
          const lt = race.gapToLeader(c);
          if (lt.txt.includes('LAP')) gap = lt.txt;
          else { const iv = race.interval(c, ahead); gap = iv == null ? '—' : '+' + Math.max(0, iv).toFixed(3); }
        }
        const chg = c.state === 'dnf' ? '' : c.grid - (i + 1);
        const chgTxt = chg > 0 ? `<span class="up">▲${chg}</span>` : chg < 0 ? `<span class="down">▼${-chg}</span>` : '';
        const isFast = race.fastest && race.fastest.car === c;
        const foc = this.view === '3d' && PW.View3D.focusId === c.id;
        html += `<tr data-id="${c.id}" class="${c.isPlayer ? 'me' : ''} ${c.state === 'dnf' ? 'out' : ''} ${foc ? 'focus' : ''}">
          <td class="p">${i + 1}</td><td class="bar"><i style="background:${c.color}"></i></td>
          <td class="code ${isFast ? 'purple' : ''}">${c.code} ${c.state === 'pit' ? '<span class="inpit">PIT</span>' : ''}${c.state === 'fin' ? ' 🏁' : ''}</td>
          <td class="gap">${gap}</td>
          <td class="t">${c.state === 'dnf' ? '' : tyre(c.compound, c.tyreAge)}</td>
          <td class="pits">${c.pits || ''}</td>
          <td class="chg">${chgTxt}</td></tr>`;
      });
      $('tower').innerHTML = html;

      // car panel
      if (P) this.renderCar(P, order);
    },

    renderCar(P, order) {
      const race = this.race, i = order.indexOf(P);
      $('cpPos').textContent = P.state === 'dnf' ? 'DNF' : 'P' + (i + 1);
      const ahead = order[i - 1], behind = order[i + 1];
      const ia = ahead && P.state !== 'dnf' ? race.interval(P, ahead) : null;
      const ib = behind && behind.state !== 'dnf' ? race.interval(behind, P) : null;
      $('cpAhead').textContent = ahead ? `${ahead.code} ${ia == null ? '' : ia.toFixed(1) + 's'}` : '—';
      $('cpBehind').textContent = behind && behind.state !== 'dnf' ? `${behind.code} ${ib == null ? '' : ib.toFixed(1) + 's'}` : '—';
      $('cpLast').textContent = PW.fmtLap(P.lastLap);
      $('cpLast').classList.toggle('purple', !!(race.fastest && race.fastest.car === P && P.lastLap === race.fastest.t));
      const tc = $('cpTyre');
      tc.className = 'tyre-ico big ' + P.compound; tc.textContent = P.compound;
      $('cpTyreName').textContent = `${C[P.compound].name} · ${P.tyreAge} laps`;
      const wear = P.wear;
      $('cpWearTxt').textContent = Math.round(wear) + '% worn';
      const bar = $('cpWearBar');
      bar.style.width = Math.min(100, wear) + '%';
      bar.style.background = wear < 50 ? 'var(--green)' : wear < 75 ? 'var(--yellow)' : wear < 95 ? 'var(--orange)' : '#ff3341';
      const wr = PW.wearRate(P, race.R, race.wx.w);
      const lifeLeft = Math.max(0, (100 - wear) / wr);
      const lapsLeft = race.laps - P.lap;
      $('cpLifeTxt').textContent = P.state === 'run' || P.state === 'pit'
        ? `~${lifeLeft.toFixed(1)} laps to the cliff · ${lapsLeft} laps to go · ${(PW.compoundPenalty(P.compound, race.wx.w) + PW.degPenalty(P, race.R)).toFixed(2)}s/lap tyre loss`
        : '';
      const fuelLaps = P.fuel / race.R.fuelPerLap, delta = fuelLaps - lapsLeft;
      $('cpFuel').textContent = `${Math.max(0, P.fuel).toFixed(1)} kg`;
      const fd = $('cpFuelDelta');
      fd.textContent = `${delta >= 0 ? '+' : ''}${delta.toFixed(2)} laps`;
      fd.style.color = delta < 0 ? '#ff5a5a' : delta < 0.3 ? 'var(--yellow)' : 'var(--green)';
      document.querySelectorAll('#modeSeg button').forEach((b) => b.classList.toggle('on', b.dataset.mode === P.mode));
      const pick = P.pitCall || this.pitChoice;
      document.querySelectorAll('#pitSeg button').forEach((b) => b.classList.toggle('on', b.dataset.c === pick));
      const box = $('boxBtn');
      box.classList.toggle('armed', !!P.pitCall);
      box.textContent = P.pitCall ? `CANCEL · BOX ${P.pitCall}` : 'BOX THIS LAP';
      box.disabled = P.state !== 'run';
      let st = '';
      const s = PW.mod(P.dist, race.track.L);
      if (P.state === 'pit') st = P.pit.phase === 'stop' ? '🔧 Tyre change in progress…' : 'In the pit lane';
      else if (P.state === 'dnf') st = `Retired: ${P.dnfReason}`;
      else if (P.state === 'fin') st = 'Finished';
      else if (P.pitCall) st = s > race.track.pitIn ? `Missed pit entry — boxing at the end of next lap for ${C[P.pitCall].name}s` : `Boxing at the end of this lap for ${C[P.pitCall].name}s (${Math.round(race.track.pitIn - s)} m to pit entry)`;
      else if (P.schedule) st = `Scheduled: box at the end of lap ${P.schedule.lap}`;
      else if (race.flag !== 'green') st = 'Neutralised — a pit stop costs ~half the usual time!';
      $('pitStatus').textContent = st;
    },

    pushRadio(m) {
      const ul = $('radioFeed');
      const li = document.createElement('li');
      li.className = m.kind;
      li.innerHTML = `<span class="l">L${m.lap}</span>${m.kind === 'player' ? '📻 ' : ''}${esc(m.text)}`;
      ul.prepend(li);
      while (ul.children.length > 90) ul.lastChild.remove();
      if (!this.race || this.race.radio[0] === m) return;
      const c = m.car, V = PW.View3D;
      if (m.kind === 'player') {
        if (/Great move|got past us/.test(m.text)) { this.lowerThird('OVERTAKE', m.text.replace(/^Great move! /, `${c.code}: `), c.color); V.event('ot', c); }
        else this.teamRadio(m.text, c || this.race.player);
      } else if (m.kind === 'ot') { this.lowerThird('OVERTAKE', m.text, c && c.color); V.event('ot', c); }
      else if (m.kind === 'pit') { const pp = +(m.text.match(/P(\d+)/) || [0, 99])[1]; if (pp <= 6) this.lowerThird('PIT STOP', m.text, c && c.color, '#3a4254'); }
      else if (m.kind === 'purple') this.lowerThird('FASTEST LAP', m.text, '#b06bff', '#7b3fd1');
      else if (m.kind === 'dnf') { this.lowerThird('RETIRED', m.text, c && c.color, '#8a1010'); V.event('dnf', c); }
      else if (m.kind === 'flag') this.lowerThird('RACE CONTROL', m.text, '#ffd23f', '#b38b00');
      else if (m.kind === 'wx') this.lowerThird('WEATHER', m.text, '#3b8bff', '#1f5fc4');
    },

    // ======================= canvases =======================
    sizeCanvas(cv) {
      // Reading clientWidth forces a layout pass; the race HUD calls this every frame,
      // so remember each canvas's size and re-read it only when a ResizeObserver says it changed.
      let c = cv._pwSz;
      if (!c && window.ResizeObserver) {
        c = cv._pwSz = { dirty: true };
        try { new ResizeObserver(() => { c.dirty = true; }).observe(cv); } catch (e) { cv._pwSz = c = null; }
      }
      if (c && c.dirty) { c.w = cv.clientWidth; c.h = cv.clientHeight; c.dirty = false; }
      const d = DPR(), w = c ? c.w : cv.clientWidth, h = c ? c.h : cv.clientHeight;
      if (!w || !h) return null;
      if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d); }
      const g = cv.getContext('2d');
      g.setTransform(d, 0, 0, d, 0, 0);
      return { g, w, h };
    },

    layout() {
      if (!this.race) return;
      PW.View3D.ok && PW.View3D.resize && PW.View3D.resize();
      this.drawChart(); this.drawWeather();
      const cv = $('trackCanvas'), s = this.sizeCanvas(cv);
      if (!s) return;
      const tr = this.race.track;
      this.X = this.fit(tr, s.w, s.h, Math.max(40, Math.min(s.w, s.h) * 0.08));
      this.tw = s.w; this.th = s.h;
      this.buildTrackBg(s.w, s.h);
    },

    buildTrackBg(w, h) {
      const tr = this.race.track, X = this.X, d = DPR();
      const bg = (this.bg = document.createElement('canvas'));
      bg.width = w * d; bg.height = h * d;
      const g = bg.getContext('2d');
      g.scale(d, d);
      // dotted grid
      g.fillStyle = 'rgba(255,255,255,0.035)';
      for (let x = 12; x < w; x += 24) for (let y = 12; y < h; y += 24) g.fillRect(x, y, 1.2, 1.2);

      const path = new Path2D();
      for (let i = 0; i <= tr.K; i += 2) { const k = i % tr.K, p = X(tr.x[k], tr.y[k]); i ? path.lineTo(p[0], p[1]) : path.moveTo(p[0], p[1]); }
      path.closePath();
      this.trackPath = path;
      g.lineJoin = g.lineCap = 'round';

      // pit lane
      const off = (s, o) => { const p = tr.posAt(s), q = X(p.x, p.y); return [q[0] + p.nx * o * tr.pitSide, q[1] + p.ny * o * tr.pitSide]; };
      const pit = new Path2D();
      for (let s = tr.pitIn - 60; s <= tr.pitIn + tr.pitLen + 60; s += 10) {
        const ramp = Math.min(1, (s - (tr.pitIn - 60)) / 60, (tr.pitIn + tr.pitLen + 60 - s) / 60);
        const q = off(s, 15 * ramp);
        s === tr.pitIn - 60 ? pit.moveTo(q[0], q[1]) : pit.lineTo(q[0], q[1]);
      }
      g.strokeStyle = '#1b212c'; g.lineWidth = 7; g.stroke(pit);
      g.strokeStyle = '#2f3849'; g.lineWidth = 1; g.setLineDash([3, 4]); g.stroke(pit); g.setLineDash([]);
      const boxP = off(tr.pitIn + tr.pitBox, 15);
      g.fillStyle = '#e10600'; g.fillRect(boxP[0] - 2, boxP[1] - 2, 4, 4);

      g.shadowColor = 'rgba(225,6,0,0.25)'; g.shadowBlur = 24;
      g.strokeStyle = '#3a4254'; g.lineWidth = 17; g.stroke(path);
      g.shadowBlur = 0;
      g.strokeStyle = '#1d222c'; g.lineWidth = 13; g.stroke(path);

      // kerbs on the outside of corners
      for (let i = 0; i < tr.K; i += 2) {
        if (Math.abs(tr.kap[i]) < 1 / 140) continue;
        const p = tr.posAt(i * tr.ds), q = X(p.x, p.y), sg = -Math.sign(tr.kap[i]);
        g.fillStyle = Math.floor(i / 4) % 2 ? '#e10600' : '#f2f2f2';
        g.fillRect(q[0] + p.nx * sg * 7.5 - 1.2, q[1] + p.ny * sg * 7.5 - 1.2, 2.4, 2.4);
      }
      // active-aero (straight mode) zones
      for (const z of tr.zones) {
        const zp = new Path2D();
        for (let s = z.s0; s <= z.s1; s += 6) { const p = tr.posAt(s), q = X(p.x, p.y); s === z.s0 ? zp.moveTo(q[0], q[1]) : zp.lineTo(q[0], q[1]); }
        g.strokeStyle = 'rgba(47,209,97,0.22)'; g.lineWidth = 13; g.lineCap = 'butt'; g.stroke(zp); g.lineCap = 'round';
        const p = tr.posAt(z.s0 + 40), q = X(p.x, p.y);
        g.font = '700 9px Titillium Web, sans-serif'; g.fillStyle = '#2fd161';
        g.fillText('AERO', q[0] - p.nx * tr.pitSide * 18 - 9, q[1] - p.ny * tr.pitSide * 18 + 3);
      }
      // sector lines
      [tr.sectors[1], tr.sectors[2]].forEach((s, i) => {
        const p = tr.posAt(s), q = X(p.x, p.y);
        g.strokeStyle = i ? '#3b8bff' : '#ffd23f'; g.lineWidth = 2;
        g.beginPath(); g.moveTo(q[0] - p.nx * 8, q[1] - p.ny * 8); g.lineTo(q[0] + p.nx * 8, q[1] + p.ny * 8); g.stroke();
      });
      // start / finish chequer
      const p0 = tr.posAt(0), q0 = X(p0.x, p0.y), tx = Math.cos(p0.h), ty = Math.sin(p0.h);
      for (let a = -3; a < 3; a++) for (let b = 0; b < 2; b++) {
        g.fillStyle = (a + b) % 2 ? '#fff' : '#111';
        const cx = q0[0] + p0.nx * (a * 2.2 + 1.1) + tx * (b * 2.2 - 1.1), cy = q0[1] + p0.ny * (a * 2.2 + 1.1) + ty * (b * 2.2 - 1.1);
        g.fillRect(cx - 1.1, cy - 1.1, 2.2, 2.2);
      }
      // corner numbers
      g.font = '600 10px Titillium Web, sans-serif'; g.fillStyle = '#5d6778'; g.textAlign = 'center';
      for (const c of tr.corners) {
        const p = tr.posAt(c.s), q = X(p.x, p.y);
        g.fillText('T' + c.n, q[0] - p.nx * c.dir * 20, q[1] - p.ny * c.dir * 20 + 3);
      }
      g.textAlign = 'left';
    },

    carXY(c) {
      const tr = this.race.track, p = tr.posAt(c.dist), q = this.X(p.x, p.y);
      if (c.state === 'pit') {
        const s = PW.mod(c.dist, tr.L), into = PW.mod(s - tr.pitIn, tr.L);
        const ramp = Math.min(1, (into + 60) / 60, (tr.pitLen + 60 - into) / 60);
        return [q[0] + p.nx * 15 * tr.pitSide * ramp, q[1] + p.ny * 15 * tr.pitSide * ramp, p];
      }
      return [q[0], q[1], p];
    },

    drawTrack(dt, ts) {
      const race = this.race, cv = $('trackCanvas');
      if (!this.bg || !this.X) return;
      const g = cv.getContext('2d'), d = DPR(), w = this.tw, h = this.th;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, cv.width, cv.height);
      g.drawImage(this.bg, 0, 0);
      g.setTransform(d, 0, 0, d, 0, 0);
      const wet = race.wx.w;
      if (wet > 0.02) {
        g.lineJoin = g.lineCap = 'round';
        g.strokeStyle = `rgba(70,140,255,${wet * 0.38})`; g.lineWidth = 13; g.stroke(this.trackPath);
      }
      if (race.flag === 'sc' || race.flag === 'vsc') {
        g.strokeStyle = `rgba(255,210,63,${0.08 + 0.06 * Math.sin(ts / 200)})`; g.lineWidth = 19; g.stroke(this.trackPath);
      }

      const order = race.order(), P = race.player, pi = order.indexOf(P);
      const labelSet = new Set([order[0], order[1], order[2], P, order[pi - 1], order[pi + 1]].filter(Boolean));
      const cars = race.cars.slice().sort((a, b) => (a.isPlayer ? 1 : 0) - (b.isPlayer ? 1 : 0));
      // retired cars
      for (const c of cars) {
        if (c.state !== 'dnf' || race.t - c.dnfT > 150) continue;
        const [x, y] = this.carXY(c);
        g.strokeStyle = '#ff5a5a'; g.lineWidth = 2;
        g.beginPath(); g.moveTo(x - 4, y - 4); g.lineTo(x + 4, y + 4); g.moveTo(x + 4, y - 4); g.lineTo(x - 4, y + 4); g.stroke();
      }
      for (const c of cars) {
        if (c.state === 'dnf') continue;
        const [x, y] = this.carXY(c);
        g.globalAlpha = c.state === 'fin' ? 0.35 : 1;
        if (c.isPlayer) {
          const pulse = 10 + 3 * Math.sin(ts / 180);
          g.fillStyle = 'rgba(255,42,31,0.18)'; g.beginPath(); g.arc(x, y, pulse + 4, 0, 7); g.fill();
          g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 8.5, 0, 7); g.stroke();
        }
        g.fillStyle = c.color; g.strokeStyle = '#06080c'; g.lineWidth = 2;
        g.beginPath(); g.arc(x, y, c.isPlayer ? 6.5 : 5.5, 0, 7); g.fill(); g.stroke();
        g.globalAlpha = 1;
      }
      // labels
      g.font = '700 10.5px Titillium Web, sans-serif';
      for (const c of labelSet) {
        if (c.state === 'dnf' || c.state === 'fin') continue;
        const [x, y] = this.carXY(c), pos = order.indexOf(c) + 1;
        const txt = `${pos} ${c.code}`, tw = g.measureText(txt).width + 10;
        const lx = x + 10, ly = y - 20;
        g.fillStyle = c.isPlayer ? '#e10600' : 'rgba(12,16,23,0.85)';
        g.beginPath(); g.roundRect ? g.roundRect(lx, ly, tw, 15, 4) : g.rect(lx, ly, tw, 15); g.fill();
        g.fillStyle = c.isPlayer ? '#fff' : c.color; g.fillRect(lx, ly, 2.5, 15);
        g.fillStyle = '#fff'; g.fillText(txt, lx + 6, ly + 11);
      }
      // safety car
      if (race.flag === 'sc' && race.sc) {
        const p = race.track.posAt(race.sc.dist), q = this.X(p.x, p.y);
        g.save(); g.translate(q[0], q[1]); g.rotate(Math.PI / 4);
        g.fillStyle = '#ffb000'; g.fillRect(-6, -6, 12, 12); g.restore();
        g.fillStyle = '#111'; g.font = '900 8px Titillium Web, sans-serif'; g.fillText('SC', q[0] - 5.5, q[1] + 3);
        if (Math.floor(ts / 250) % 2) { g.fillStyle = '#ffd23f'; g.beginPath(); g.arc(q[0], q[1] - 10, 2.5, 0, 7); g.fill(); }
      }
      // rain
      const rain = race.wx.rain;
      const want = Math.floor(rain * 160);
      while (this.drops.length < want) this.drops.push({ x: Math.random() * w, y: Math.random() * h, v: 300 + Math.random() * 300 });
      this.drops.length = Math.min(this.drops.length, want);
      if (this.drops.length) {
        g.strokeStyle = 'rgba(150,190,255,0.35)'; g.lineWidth = 1; g.beginPath();
        const sp = this.paused ? 0 : 1;
        for (const r of this.drops) {
          r.y += r.v * dt * sp; r.x -= r.v * dt * 0.25 * sp;
          if (r.y > h) { r.y = -10; r.x = Math.random() * (w + 60); }
          g.moveTo(r.x, r.y); g.lineTo(r.x - 3, r.y + 11);
        }
        g.stroke();
      }
    },

    drawWeather() {
      const race = this.race;
      if (!race) return;
      const s = this.sizeCanvas($('wxCanvas'));
      if (!s) return;
      const { g, w, h } = s, cur = race.leaderLap, N = 20, bw = w / N;
      g.clearRect(0, 0, w, h);
      const fc = race.fc;
      for (let i = 0; i < N; i++) {
        const lap = cur + i + 0.5;
        let e = i === 0 ? race.wx.rain : 0, conf = 0;
        if (i > 0) for (const f of fc) {
          const sg = f.sigma || 0.6;
          const inside = Math.min(1, Math.max(0, (lap - f.start) / sg + 0.5), Math.max(0, (f.end - lap) / sg + 0.5));
          const v = f.inten * f.conf * inside;
          if (v > e) { e = v; conf = f.conf; }
        }
        const bh = Math.max(2, e * (h - 16));
        g.fillStyle = e < 0.05 ? '#1d2433' : `rgba(${Math.round(80 - e * 40)},${Math.round(150 - e * 40)},255,${0.35 + conf * 0.6})`;
        if (i === 0) g.fillStyle = e < 0.05 ? '#2b3446' : '#5fa0ff';
        g.fillRect(i * bw + 1, h - 14 - bh, bw - 2, bh);
        if (cur + i + 1 > race.laps) { g.fillStyle = 'rgba(7,9,13,0.7)'; g.fillRect(i * bw, 0, bw, h - 14); }
        if (i % 5 === 0) { g.fillStyle = '#5d6778'; g.font = '10px JetBrains Mono, monospace'; g.fillText(i === 0 ? 'now' : '+' + i, i * bw + 2, h - 2); }
      }
      $('wxNow').textContent = `${rainWord(race.wx.rain)} · track ${Math.round(race.wx.w * 100)}% wet${PW.TrackEvo ? PW.TrackEvo.label(race) : ''}`;
      const upcoming = fc.filter((f) => !f.now && f.start > cur);
      const now = fc.find((f) => f.now);
      let html = '';
      if (now) html += `<div class="fc"><span>🌧 Rain now, expected to ease around lap ${Math.max(cur + 1, Math.round(now.end))}</span></div>`;
      for (const f of upcoming) {
        const a = Math.max(cur + 1, Math.round(f.start - (f.sigma || 0))), b = Math.round(f.start + (f.sigma || 0));
        html += `<div class="fc"><span>${f.inten > 0.6 ? '⛈ Heavy' : f.inten > 0.35 ? '🌧 Moderate' : '🌦 Light'} rain, laps ${a}${b > a ? '–' + b : ''}</span><span class="conf" style="color:${f.conf > 0.7 ? '#9cc2ff' : f.conf > 0.4 ? '#c3cbd8' : '#7d8799'}">${Math.round(f.conf * 100)}% conf</span></div>`;
      }
      if (!html) html = '<div class="fc muted"><span>☀ No rain expected in the forecast window.</span></div>';
      $('wxForecast').innerHTML = html;
    },

    drawChart() {
      const race = this.race;
      if (!race) return;
      const s = this.sizeCanvas($('chartCanvas'));
      if (!s) return;
      const { g, w, h } = s;
      g.clearRect(0, 0, w, h);
      const L = 40, R = 46, T = 12, B = 22, pw = w - L - R, ph = h - T - B;
      g.font = '10px JetBrains Mono, monospace';
      const order = race.order();
      if (this.chartTab === 'tel') return this.drawTelemetry(g, w, h, L, R, T, B);

      const xs = (lap) => L + (lap / race.laps) * pw;
      g.strokeStyle = '#1b2230'; g.fillStyle = '#5d6778'; g.lineWidth = 1;
      const step = race.laps > 30 ? 10 : 5;
      for (let l = 0; l <= race.laps; l += step) { g.beginPath(); g.moveTo(xs(l), T); g.lineTo(xs(l), T + ph); g.stroke(); g.fillText('L' + l, xs(l) - 8, h - 6); }

      if (this.chartTab === 'pos') {
        $('chartHint').textContent = 'Position by lap';
        const n = race.cars.length, ys = (p) => T + ((p - 1) / (n - 1)) * ph;
        for (let p = 1; p <= n; p += p < 10 ? 9 : 10) g.fillText('P' + p, 6, ys(p) + 3);
        const draw = (c) => {
          g.beginPath(); let started = false;
          g.moveTo(xs(0), ys(c.grid)); started = true;
          c.posHist.forEach((p, l) => { if (p != null) g.lineTo(xs(l), ys(p)); });
          if (started) g.stroke();
        };
        for (const c of race.cars) { if (c.isPlayer) continue; g.strokeStyle = c.color; g.globalAlpha = 0.45; g.lineWidth = 1.3; draw(c); }
        g.globalAlpha = 1;
        if (race.player) { g.strokeStyle = '#fff'; g.lineWidth = 3; draw(race.player); g.strokeStyle = race.player.color; g.lineWidth = 1.6; draw(race.player); }
        order.slice(0, 20).forEach((c, i) => { if (c.state !== 'dnf' && (i < 3 || c.isPlayer)) { g.fillStyle = c.isPlayer ? '#fff' : c.color; g.fillText(c.code, w - R + 4, ys(i + 1) + 3); } });
        return;
      }
      $('chartHint').textContent = 'Gap to leader (s) at each line crossing';
      let maxG = 10;
      for (const c of race.cars) for (const v of c.gapHist) if (v != null && v < race.R.refLap * 0.9) maxG = Math.max(maxG, v);
      maxG = Math.min(maxG * 1.05, 120);
      const ys = (v) => T + (Math.min(v, maxG) / maxG) * ph;
      const gs = maxG > 60 ? 20 : maxG > 25 ? 10 : 5;
      for (let v = 0; v <= maxG; v += gs) { g.strokeStyle = '#1b2230'; g.beginPath(); g.moveTo(L, ys(v)); g.lineTo(L + pw, ys(v)); g.stroke(); g.fillStyle = '#5d6778'; g.fillText((v ? '+' : '') + v + 's', 4, ys(v) + 3); }
      const draw = (c) => {
        g.beginPath(); let st = false;
        c.gapHist.forEach((v, l) => { if (v == null || v > maxG * 1.02) { st = false; return; } st ? g.lineTo(xs(l), ys(v)) : g.moveTo(xs(l), ys(v)); st = true; });
        g.stroke();
      };
      for (const c of race.cars) { if (c.isPlayer) continue; g.strokeStyle = c.color; g.globalAlpha = 0.5; g.lineWidth = 1.2; draw(c); }
      g.globalAlpha = 1;
      const P = race.player;
      if (P) {
        g.strokeStyle = '#fff'; g.lineWidth = 3.2; draw(P); g.strokeStyle = P.color; g.lineWidth = 1.8; draw(P);
        const last = P.gapHist.length - 1;
        if (last > 0 && P.gapHist[last] != null && P.gapHist[last] <= maxG) { g.fillStyle = '#fff'; g.fillText(P.code, xs(last) + 5, ys(P.gapHist[last]) + 3); }
      }
      // pit stop markers
      for (const c of race.cars) for (const st of c.stints.slice(1)) {
        const v = c.gapHist[st.from];
        if (v == null || v > maxG) continue;
        g.fillStyle = C[st.c].color; g.beginPath(); g.arc(xs(st.from), ys(v), c.isPlayer ? 4 : 2.2, 0, 7); g.fill();
      }
    },

    drawTelemetry(g, w, h, L, R, T, B) {
      const race = this.race, P = race.player, pw = w - L - R, ph = h - T - B;
      $('chartHint').textContent = 'Your speed trace: this lap vs last lap (km/h)';
      const xs = (i) => L + (i / 199) * pw, ys = (v) => T + ph - (v / 360) * ph;
      for (let v = 0; v <= 350; v += 100) { g.strokeStyle = '#1b2230'; g.beginPath(); g.moveTo(L, ys(v)); g.lineTo(L + pw, ys(v)); g.stroke(); g.fillStyle = '#5d6778'; g.fillText(String(v), 6, ys(v) + 3); }
      const tr = race.track;
      g.fillStyle = '#5d6778';
      for (const c of tr.corners) { const x = L + (c.s / tr.L) * pw; g.fillText('T' + c.n, x - 6, h - 6); }
      [tr.sectors[1], tr.sectors[2]].forEach((s, i) => { const x = L + (s / tr.L) * pw; g.strokeStyle = i ? 'rgba(59,139,255,.5)' : 'rgba(255,210,63,.5)'; g.beginPath(); g.moveTo(x, T); g.lineTo(x, T + ph); g.stroke(); });
      if (!P || !P.tel) return;
      const line = (arr, col, lw) => {
        if (!arr) return;
        g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); let st = false;
        arr.forEach((v, i) => { if (v == null) { st = false; return; } st ? g.lineTo(xs(i), ys(v)) : g.moveTo(xs(i), ys(v)); st = true; });
        g.stroke();
      };
      line(P.tel.last, 'rgba(160,170,190,0.45)', 1.4);
      line(P.tel.cur, '#ff2a1f', 2);
      g.fillStyle = '#ff2a1f'; g.fillText('this lap', L + 6, T + 10);
      g.fillStyle = '#8b95a7'; g.fillText('last lap', L + 70, T + 10);
    },

    // ======================= results =======================
    // ======================= championship hub =======================
    openHub() {
      const S = PW.Season, d = S.data || S.load();
      if (!d) return;
      this.paused = true; this.syncSpeed();
      PW.Audio.update(8000, 0, 1, 0);
      ['setupModal', 'resultModal'].forEach((id) => $(id).classList.add('hidden'));
      const st = S.standings(), D = S.drivers(), myTeam = PW.TEAMS.find((t) => t.id === d.cfg.team);
      const me = D.find((x) => x.team.id === d.cfg.team && x.team.drivers[0][1] === x.code);
      const nR = d.rounds.length, done = S.done();
      const tod = { day: '☀ Day', golden: '🌅 Golden hour', dusk: '🌆 Twilight', night: '🌙 Night' };
      const cal = d.rounds.map((r, i) => {
        const c = PW.CIRCUITS.find((x) => x.id === r.circuit), res = d.results[i];
        let stTxt;
        if (res) {
          const w = D[res.winner], mine = res.res.find((x) => x.id === me.id);
          stTxt = `Winner <b>${esc(w.code)}</b> · you <b>${mine.dnf ? 'DNF' : 'P' + mine.pos}</b>${mine.pts ? ` (+${mine.pts})` : ''}`;
        } else stTxt = i === d.round ? `<b style="color:var(--yellow)">NEXT</b> · ${tod[r.tod]} · ${d.cfg.laps} laps` : `${tod[r.tod]} · ${d.cfg.laps} laps`;
        return `<div class="cal-round ${!done && i === d.round ? 'next' : ''}"><canvas data-c="${c.id}"></canvas><div><div class="nm">R${i + 1} · ${esc(c.name)}</div><div class="st">${stTxt}</div></div></div>`;
      }).join('');
      const arrow = (m) => (m > 0 ? `<span class="up">▲${m}</span>` : m < 0 ? `<span class="down">▼${-m}</span>` : '');
      const rh = d.rounds.map((_, i) => `<th class="num">R${i + 1}</th>`).join('');
      const drv = st.drivers.map((r) => `<tr class="${r.driver.id === me.id ? 'me' : ''}"><td><b>${r.rank}</b></td><td class="mv">${arrow(r.move || 0)}</td>
          <td><span style="color:${r.driver.team.color}">■</span> ${esc(r.driver.name)}</td><td class="muted hide-sm">${esc(r.driver.team.name)}</td>
          ${d.rounds.map((_, i) => `<td class="num">${r.res && r.res[i] != null ? r.res[i] : '·'}</td>`).join('')}<td class="num hide-sm" style="color:${r.rtgN ? PW.Ratings.color(r.rtg / r.rtgN) : 'inherit'}">${r.rtgN ? (r.rtg / r.rtgN).toFixed(1) : '·'}</td><td class="num"><b>${r.pts}</b></td></tr>`).join('');
      const tms = st.teams.map((r) => `<tr class="${r.team.id === d.cfg.team ? 'me' : ''}"><td><b>${r.rank}</b></td><td class="mv">${arrow(r.move || 0)}</td>
          <td><span style="color:${r.team.color}">■</span> ${esc(r.team.name)}</td><td class="num">${r.wins}</td><td class="num"><b>${r.pts}</b></td></tr>`).join('');
      let middle = '';
      if (done) {
        const ch = st.drivers[0], myRank = st.drivers.find((r) => r.driver.id === me.id).rank, tc = st.teams[0];
        middle = `<div class="champ"><div class="tro">🏆</div><h3>${esc(ch.driver.name)} is champion</h3>
          <div class="muted">${ch.pts} points · ${ch.wins} win${ch.wins === 1 ? '' : 's'} · ${esc(ch.driver.team.name)}. Constructors' title: <b style="color:var(--text)">${esc(tc.team.name)}</b>.</div>
          <div style="margin-top:6px">You finished <b>P${myRank}</b> in the drivers' championship${ch.driver.id === me.id ? ' — <b style="color:var(--yellow)">WORLD CHAMPION!</b>' : ''}.</div></div>`;
        PW.Audio.cheer(4, 0.35);
      } else if (S.needsUpgrade()) {
        middle = `<div class="season-sec"><h4>R&amp;D · choose an upgrade for ${esc(myTeam.name)} before Round ${d.round + 1}</h4><div class="upgrades">${PW.UPGRADES.map((u) => `<button class="upg" data-u="${u.id}"><b>${u.icon} ${esc(u.name)}</b><span>${esc(u.desc)}</span></button>`).join('')}</div></div>`;
      } else if (d.upgrades.picks.length) {
        middle = `<div class="upg-done">Upgrades fitted: ${d.upgrades.picks.map((id) => PW.UPGRADES.find((u) => u.id === id).name).join(' · ')}</div>`;
      }
      const next = !done && PW.CIRCUITS.find((x) => x.id === d.rounds[d.round].circuit);
      $('seasonCard').innerHTML = `
        <div class="season-head"><div><div class="muted">PITWALL CHAMPIONSHIP · ${esc(myTeam.name)} · ${esc(me.name)}</div>
          <h2>${done ? 'Season complete' : `Round ${d.round + 1} of ${nR}: ${esc(next.name)}`}</h2></div>
          <div class="muted">${d.results.length} of ${nR} rounds run · points 25-18-15-12-10-8-6-4-2-1 · <b>+1</b> fastest lap (top 10)</div></div>
        ${middle}
        <div class="season-grid">
          <div class="season-sec"><h4>Calendar</h4><div class="cal">${cal}</div>
            <h4>Constructors</h4><div class="scroll"><table class="stand"><thead><tr><th></th><th></th><th>Team</th><th class="num">Wins</th><th class="num">Pts</th></tr></thead><tbody>${tms}</tbody></table></div></div>
          <div class="season-sec"><h4>Drivers' standings</h4><div class="scroll"><table class="stand"><thead><tr><th></th><th></th><th>Driver</th><th class="hide-sm">Team</th>${rh}<th class="num hide-sm">Rtg</th><th class="num">Pts</th></tr></thead><tbody>${drv}</tbody></table></div></div>
        </div>
        <div class="season-foot">
          <button class="ghost" id="hubQuit">${done ? 'Back to menu' : 'Abandon season'}</button>
          ${done ? '<button class="primary" id="hubNew">New season ▸</button>' : `<button class="primary" id="hubStart" ${S.needsUpgrade() ? 'disabled style="opacity:.45"' : ''}>Start Round ${d.round + 1}: ${esc(next.name)} ▸</button>`}
        </div>`;
      $('seasonModal').classList.remove('hidden');
      $('seasonCard').querySelectorAll('canvas[data-c]').forEach((cv) => {
        const tr = this.getTrack(cv.dataset.c), w = 74, h = 50, dpr = DPR();
        cv.width = w * dpr; cv.height = h * dpr;
        const g = cv.getContext('2d'); g.scale(dpr, dpr);
        const X = this.fit(tr, w, h, 5), path = new Path2D();
        for (let i = 0; i <= tr.K; i += 4) { const k = i % tr.K, q = X(tr.x[k], tr.y[k]); i ? path.lineTo(q[0], q[1]) : path.moveTo(q[0], q[1]); }
        path.closePath(); g.strokeStyle = '#e8ecf3'; g.lineWidth = 1.6; g.stroke(path);
      });
      $('seasonCard').querySelectorAll('.upg').forEach((b) => (b.onclick = () => { S.pickUpgrade(b.dataset.u); this.openHub(); }));
      $('hubQuit').onclick = () => {
        if (!done && !confirm('Abandon this championship? Results so far will be lost.')) return;
        S.clear(); $('seasonModal').classList.add('hidden'); $('setupModal').classList.remove('hidden'); this.refreshSetup(); this.drawPreviews();
      };
      if (done) $('hubNew').onclick = () => { S.clear(); $('seasonModal').classList.add('hidden'); this.sel.event = 'championship'; $('setupModal').classList.remove('hidden'); this.refreshSetup(); this.drawPreviews(); };
      else $('hubStart').onclick = () => { if (S.needsUpgrade()) return; $('seasonModal').classList.add('hidden'); this.start(S.raceCfg()); };
    },

    ratingsHTML(ratings, P) {
      const me = ratings.find((r) => r.car === P), d = ratings.find((r) => r.dotd);
      if (!me) return '';
      const name = { result: 'Result vs car', gained: 'Places gained', pace: 'Pace vs team-mate', racecraft: 'Racecraft', consistency: 'Consistency', tyres: 'Tyre care' };
      const chips = Object.entries(me.parts).map(([k, v]) => `<span class="rchip ${v > 0.05 ? 'up' : v < -0.05 ? 'down' : ''}">${name[k]} <b>${v > 0 ? '+' : ''}${v.toFixed(1)}</b></span>`).join('');
      const rank = ratings.indexOf(me) + 1;
      return `<div class="rate-card">
        <div class="rate-big" style="--rc:${PW.Ratings.color(me.rating)}"><b>${me.rating.toFixed(1)}</b><small>/10</small></div>
        <div class="rate-body"><div class="muted">Your driver rating · ${esc(P.name)} · ${rank}${['st', 'nd', 'rd'][rank - 1] || 'th'} best of ${ratings.length}</div>
          <div class="rate-verdict">${esc(me.verdict)}</div><div class="rchips">${chips}</div>
          <div class="muted small">Overtakes ${me.passes} · passed ${me.passed} time${me.passed === 1 ? '' : 's'}${me.sd != null ? ` · lap spread ±${me.sd.toFixed(2)}s` : ''} · car's pace ranked P${me.exp}</div></div>
        ${d ? `<div class="dotd"><small>DRIVER OF THE DAY</small><b><span style="color:${d.car.color}">■</span> ${esc(d.car.name)}</b><span>${d.rating.toFixed(1)} · P${d.car.grid} → P${d.pos}</span></div>` : ''}
      </div>`;
    },
    ratingTable(ratings) {
      return `<table class="restable rate-table"><thead><tr><th></th><th>Driver</th><th>Rating</th><th class="hide-sm">Finish</th><th>Verdict</th></tr></thead><tbody>${ratings.map((r, i) => `
        <tr class="${r.car.isPlayer ? 'me' : ''}"><td class="muted">${i + 1}</td><td><span style="color:${r.car.color}">■</span> ${esc(r.car.name)}${r.dotd ? ' <span class="dotd-tag">★ DOTD</span>' : ''}</td>
        <td><span class="rbar"><i style="width:${r.rating * 10}%;background:${PW.Ratings.color(r.rating)}"></i></span><b class="mono" style="color:${PW.Ratings.color(r.rating)}">${r.rating.toFixed(1)}</b></td>
        <td class="hide-sm mono">${r.fin ? 'P' + r.pos : 'DNF'} <span class="muted">(P${r.car.grid})</span></td><td class="rv">${esc(r.verdict)}</td></tr>`).join('')}</tbody></table>`;
    },

    showResults() {
      const season = !!this.cfg.season && !!PW.Season.data;
      const ratings = PW.Ratings.compute(this.race);
      if (season) PW.Season.record(this.race, ratings);
      const hl = PW.View3D.ok && PW.View3D.scene ? PW.Replay.highlights().length : 0;
      const race = this.race, order = race.order(), P = race.player, pi = order.indexOf(P);
      const win = order[0];
      const total = (c) => (c === win ? fmtClock(c.finishT).replace(/^0:/, '') : race.gapToLeader(c).txt);
      const rows = order.filter((c) => !c.absent).map((c, i) => {
        const st = c.stints.map((s) => {
          const to = s.to ?? c.lap, len = Math.max(0.3, to - s.from);
          return `<i style="width:${(len / race.laps) * 100}%;background:${C[s.c].color}" title="${C[s.c].name}: laps ${s.from + 1}–${to}"></i>`;
        }).join('');
        const fl = race.fastest && race.fastest.car === c && c.state === 'fin' && i < 10 ? 1 : 0;
        const pts = c.state === 'fin' ? (PW.POINTS[i] || 0) + fl : 0;
        return `<tr class="${c.isPlayer ? 'me' : ''}"><td><b>${c.state === 'dnf' ? 'DNF' : i + 1}</b></td>
          <td><span style="color:${c.color}">■</span> ${esc(c.name)}</td><td class="hide-sm muted">${esc(c.team.name)}</td>
          <td class="mono">${c.state === 'dnf' ? esc(c.dnfReason) : total(c)}</td><td class="hide-sm">${c.grid}</td><td>${c.pits}</td>
          <td class="hide-sm"><div class="stintbar">${st}</div></td><td class="mono">${pts || ''}</td></tr>`;
      }).join('');
      const youPts = P && P.state === 'fin' ? PW.POINTS[pi] || 0 : 0;
      const gained = P ? P.grid - (pi + 1) : 0;
      $('resultCard').innerHTML = `
        <div class="res-head">
          <div><div class="muted">${season ? `Round ${this.cfg.season.round + 1} of ${this.cfg.season.of} · ` : ''}${esc(race.def.name)} · ${race.laps} laps · ${esc(this.cfg.weather)} weather</div>
            <h2>🏆 ${esc(win.name)} wins</h2>
            <div class="muted">${esc(win.team.name)} · fastest lap ${race.fastest ? `${race.fastest.car.code} ${PW.fmtLap(race.fastest.t)}` : '—'}</div></div>
          <div class="res-you"><div class="muted">Your result · ${esc(P.name)}</div>
            <div class="big" style="color:${pi < 3 && P.state === 'fin' ? 'var(--yellow)' : 'var(--text)'}">${P.state === 'dnf' ? 'DNF' : 'P' + (pi + 1)}</div>
            <div>${youPts} pts · started P${P.grid}${P.state !== 'dnf' ? ` · ${gained >= 0 ? '+' : ''}${gained} places` : ''}</div></div>
        </div>
        ${this.ratingsHTML(ratings, P)}
        <div class="tabs res-tabs" id="resTabs"><button data-t="class" class="on">Classification</button><button data-t="rate">Driver ratings</button></div>
        <div id="resRate" class="hidden">${this.ratingTable(ratings)}</div>
        <div id="resClass"><table class="restable"><thead><tr><th>Pos</th><th>Driver</th><th class="hide-sm">Team</th><th>Time</th><th class="hide-sm">Grid</th><th>Stops</th><th class="hide-sm">Strategy</th><th>Pts</th></tr></thead><tbody>${rows}</tbody></table></div>
        <div class="res-foot">${hl ? `<button class="primary hl" id="resHighlights">★ Watch highlights <small>(${hl} clips)</small></button>` : ''}${season
          ? `<button class="primary" id="resHub">${PW.Season.done() ? '🏆 Final standings ▸' : 'Championship standings ▸'}</button>`
          : '<button class="ghost" id="resSetup">Change setup</button><button class="primary" id="resAgain">Race again ▸</button>'}</div>`;
      $('resultModal').classList.remove('hidden');
      document.querySelectorAll('#resTabs button').forEach((b) => (b.onclick = () => {
        document.querySelectorAll('#resTabs button').forEach((x) => x.classList.toggle('on', x === b));
        $('resRate').classList.toggle('hidden', b.dataset.t !== 'rate'); $('resClass').classList.toggle('hidden', b.dataset.t === 'rate');
      }));
      if (hl) $('resHighlights').onclick = () => this.playHighlights();
      if (season) { $('resHub').onclick = () => { this.reel = null; this.openHub(); }; return; }
      $('resAgain').onclick = () => { this.reel = null; this.start({ ...this.cfg }); };
      $('resSetup').onclick = () => { $('resultModal').classList.add('hidden'); $('setupModal').classList.remove('hidden'); this.drawPreviews(); };
    },
  });

  window.addEventListener('DOMContentLoaded', () => UI.init());
})(window.PW);
