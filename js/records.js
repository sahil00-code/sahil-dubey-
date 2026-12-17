// PITWALL — circuit records. For every circuit the game keeps your best finish, how
// many times you've raced and won there, and (Driver mode) your best race lap. Each
// circuit card on the setup screen shows them; beating your best race lap during a
// race gets a NEW CIRCUIT RECORD call, and the results card lists what you improved.
(function (PW) {
  const UI = PW.UI, $ = (id) => document.getElementById(id);
  const KEY = 'pitwall.records.v1';
  const RC = (PW.Records = { data: {} });
  try { RC.data = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { RC.data = {}; }
  RC.save = () => { try { localStorage.setItem(KEY, JSON.stringify(RC.data)); } catch (e) { /* storage blocked */ } };
  RC.get = (id) => RC.data[id] || null;
  // real races only: no time trial, practice, online or scripted challenge
  RC.counts = (u) => { const c = u.cfg || {}; return !!(u.race && u.race.player && !c.timeTrial && !c.practiceSession && !c.attract && !c.mp && !c.challenge); };

  // ---- during the race: the lap record call
  const baseFrame = UI.frame;
  UI.frame = function (dt, ts) {
    baseFrame.call(this, dt, ts);
    const r = this.race;
    if (!r || !this.cfg || !this.cfg.drive || !RC.counts(this)) return;
    const P = r.player, rec = RC.get(this.cfg.circuit);
    if (r.recLap === undefined) r.recLap = rec && rec.lap ? rec.lap : null;
    if (r.recLap && P.best && isFinite(P.best) && P.best < r.recLap - 0.0005 && !r.over) {
      const was = r.recLap; r.recLap = P.best;
      if (r.recSaidLap !== P.best) {
        r.recSaidLap = P.best;
        r.say(`New personal circuit record: ${PW.fmtLap(P.best)}, ${(was - P.best).toFixed(3)} quicker than your best ever race lap here.`, 'player', P);
        if (this.flashDrive) this.flashDrive(`NEW CIRCUIT RECORD · ${PW.fmtLap(P.best)}`, 'info', 2600);
      }
    }
  };

  // ---- at the flag: store and report
  const baseResults = UI.showResults;
  UI.showResults = function () {
    const out = baseResults.apply(this, arguments);
    const r = this.race;
    if (!r || r.recDone || !RC.counts(this)) return out;
    r.recDone = true;
    const P = r.player, id = this.cfg.circuit, old = RC.get(id) || { races: 0, wins: 0, best: 0, lap: 0 };
    const fin = P.state === 'fin', pos = fin ? r.finishOrder.indexOf(P) + 1 : 0;
    const rec = { ...old, races: (old.races || 0) + 1 }, notes = [];
    if (fin && pos === 1) rec.wins = (old.wins || 0) + 1;
    if (fin && (!old.best || pos < old.best)) { rec.best = pos; if (old.best) notes.push(`best finish P${pos} (was P${old.best})`); }
    if (this.cfg.drive && P.best && isFinite(P.best) && (!old.lap || P.best < old.lap)) { rec.lap = P.best; if (old.lap) notes.push(`best race lap ${PW.fmtLap(P.best)} (was ${PW.fmtLap(old.lap)})`); }
    rec.date = Date.now();
    RC.data[id] = rec; RC.save();
    const you = document.querySelector('#resultCard .res-you');
    if (you && !you.querySelector('.rec-note')) {
      const name = (PW.CIRCUITS.find((c) => c.id === id) || {}).name || id;
      const txt = notes.length ? `🏟 New records at ${name}: ${notes.join(' · ')}` : old.races ? `🏟 ${name}: race ${rec.races} here · best finish P${rec.best || '–'}${rec.wins ? ` · ${rec.wins} win${rec.wins === 1 ? '' : 's'}` : ''}` : `🏟 First race at ${name}: records set`;
      you.insertAdjacentHTML('beforeend', `<div class="rec-note${notes.length ? ' new' : ''}">${txt}</div>`);
    }
    return out;
  };

  // ---- setup screen: your records on each circuit card
  const baseRefresh = UI.refreshSetup;
  UI.refreshSetup = function () {
    const out = baseRefresh.apply(this, arguments);
    document.querySelectorAll('#circuitPick .ccard').forEach((b) => {
      const rec = RC.get(b.dataset.id);
      let el = b.querySelector('.cc-rec');
      if (!rec || !rec.races) { if (el) el.remove(); return; }
      if (!el) { el = document.createElement('div'); el.className = 'cc-rec'; b.appendChild(el); }
      const bits = [rec.best ? `${rec.best === 1 ? '🏆' : rec.best <= 3 ? '🏅' : '🏁'} best P${rec.best}` : '🏁 no finish yet'];
      if (rec.wins) bits.push(`${rec.wins} win${rec.wins === 1 ? '' : 's'}`);
      if (rec.lap) bits.push(`⏱ ${PW.fmtLap(rec.lap)}`);
      bits.push(`${rec.races} race${rec.races === 1 ? '' : 's'}`);
      el.textContent = bits.join(' · ');
    });
    return out;
  };
})(window.PW);
