// PITWALL — championship season: three rounds, points, standings, R&D upgrades.
// Saved in the browser so a season survives closing the tab.
(function (PW) {
  const KEY = 'pitwall.season.v1';
  const TOD_CYCLE = ['day', 'golden', 'night'];
  PW.CALENDARS = {
    classic: { name: 'Classic', desc: '3 original circuits', ids: ['porto', 'kalt', 'sakura'] },
    europe: { name: 'European swing', desc: '6 rounds', ids: ['barcelona', 'monaco', 'redbull', 'silverstone', 'spa', 'monza'] },
    world: { name: 'World tour', desc: '24 real circuits', ids: ['bahrain',  'jeddah',  'melbourne',  'suzuka',  'shanghai',  'miami',  'imola',  'monaco',  'montreal',  'barcelona',  'redbull',  'silverstone',  'hungaroring',  'spa',  'zandvoort',  'monza',  'baku',  'singapore',  'cota',  'mexico',  'interlagos',  'vegas',  'lusail',  'abudhabi'] },
    season26: { name: '2026 season', desc: 'all 24 rounds in 2026 order', ids: ['melbourne',  'shanghai',  'suzuka',  'bahrain',  'jeddah',  'miami',  'montreal',  'monaco',  'barcelona',  'redbull',  'silverstone',  'spa',  'hungaroring',  'zandvoort',  'monza',  'madring',  'baku',  'singapore',  'cota',  'mexico',  'interlagos',  'vegas',  'lusail',  'abudhabi'] },
    full: { name: 'Full season', desc: 'all 28 circuits', ids: ['bahrain',  'jeddah',  'melbourne',  'suzuka',  'shanghai',  'miami',  'porto',  'imola',  'monaco',  'montreal',  'barcelona',  'redbull',  'kalt',  'silverstone',  'hungaroring',  'spa',  'zandvoort',  'monza', 'madring',  'baku',  'singapore',  'sakura',  'cota',  'mexico',  'interlagos',  'vegas',  'lusail',  'abudhabi'] },
  };

  PW.UPGRADES = [
    { id: 'aero', name: 'Aero package', desc: 'New floor and front wing: about 0.12 s a lap faster.', icon: '🪽' },
    { id: 'tyres', name: 'Tyre-friendly suspension', desc: 'Softer kinematics: 8% less tyre wear, longer stints.', icon: '🛞' },
    { id: 'crew', name: 'Pit crew training', desc: 'Faster wheel guns and drills: stops about 15% quicker.', icon: '🔧' },
  ];

  const S = (PW.Season = { data: null });

  S.load = function () {
    try { const raw = localStorage.getItem(KEY); S.data = raw ? JSON.parse(raw) : null; } catch (e) { /* storage blocked */ }
    return S.data;
  };
  S.save = function () { try { localStorage.setItem(KEY, JSON.stringify(S.data)); } catch (e) { /* storage blocked */ } };
  S.clear = function () { S.data = null; try { localStorage.removeItem(KEY); } catch (e) { /* storage blocked */ } };

  // Drivers are identified by their index in the grid (team order × 2 seats), same as race car ids.
  S.drivers = function () {
    const out = [];
    PW.TEAMS.forEach((team) => team.drivers.forEach((d) => out.push({ id: out.length, name: d[0], code: d[1], team })));
    return out;
  };

  S.create = function (sel) {
    const start = Math.max(0, TOD_CYCLE.indexOf(sel.tod));
    S.data = {
      cfg: { team: sel.team, laps: sel.laps, weather: sel.weather, mode: sel.mode, assist: sel.assist, tyre: sel.tyre },
      rounds: (PW.CALENDARS[sel.calendar] || PW.CALENDARS.classic).ids.map((id, i) => {
        const def = PW.CIRCUITS.find((c) => c.id === id), t = TOD_CYCLE[(start + i) % 3];
        return { circuit: id, tod: def.nightRace || (def.real && t === 'night' ? 'golden' : t) }; // real night races keep their slot; day races stay in daylight
      }),
      results: [], round: 0,
      upgrades: { perf: 0, wearMul: 1, stopMul: 1, picks: [] },
      dev: Object.fromEntries(PW.TEAMS.map((t) => [t.id, 0])),
      created: Date.now(),
    };
    S.save();
    return S.data;
  };

  S.done = () => !!S.data && S.data.round >= S.data.rounds.length;
  S.needsUpgrade = () => !!S.data && !S.done() && S.data.round > 0 && S.data.upgrades.picks.length < S.data.round;

  S.raceCfg = function () {
    const d = S.data, r = d.rounds[d.round];
    return { ...d.cfg, circuit: r.circuit, tod: r.tod, autoEngineer: false,
      season: { round: d.round, of: d.rounds.length, upgrades: d.upgrades, dev: d.dev } };
  };

  S.pickUpgrade = function (id) {
    const u = S.data.upgrades;
    if (id === 'aero') u.perf -= 0.12;
    else if (id === 'tyres') u.wearMul *= 0.92;
    else if (id === 'crew') u.stopMul *= 0.85;
    u.picks.push(id);
    S.save();
  };

  // Store a finished race, award points, move rival development on.
  S.record = function (race, ratings) {
    const rmap = new Map((ratings || []).map((r) => [r.id, r.rating]));
    const d = S.data;
    if (!d || race.seasonRecorded || d.round >= d.rounds.length) return;
    race.seasonRecorded = true;
    const order = race.order(), fl = race.fastest && race.fastest.car;
    const res = order.map((c, i) => {
      const fin = c.state === 'fin';
      let pts = fin ? PW.POINTS[i] || 0 : 0;
      const flPt = fin && c === fl && i < 10 ? 1 : 0;
      return { id: c.id, pos: fin ? i + 1 : null, dnf: !fin, pts: pts + flPt, fl: c === fl, rating: rmap.get(c.id) };
    });
    d.results.push({ circuit: d.rounds[d.round].circuit, res, winner: order[0].id });
    d.round++;
    for (const t of PW.TEAMS) if (t.id !== d.cfg.team) d.dev[t.id] += -0.08 + Math.random() * 0.12; // rivals develop too
    S.save();
  };

  function table(keyOf, nameOf) {
    const d = S.data, rows = new Map();
    d.results.forEach((r, ri) => r.res.forEach((x) => {
      const k = keyOf(x.id);
      if (!rows.has(k)) rows.set(k, { key: k, pts: 0, wins: 0, podiums: 0, best: 99, per: [] });
      const row = rows.get(k);
      row.pts += x.pts; if (x.pos === 1) row.wins++; if (x.pos && x.pos <= 3) row.podiums++;
      if (x.pos) row.best = Math.min(row.best, x.pos);
      row.per[ri] = (row.per[ri] || 0) + x.pts;
      row.res = row.res || []; row.res[ri] = x.dnf ? 'DNF' : x.pos;
      if (x.rating != null) { row.rtg = (row.rtg || 0) + x.rating; row.rtgN = (row.rtgN || 0) + 1; }
    }));
    const list = [...rows.values()];
    if (!list.length) for (const k of new Set(S.drivers().map((x) => keyOf(x.id)))) list.push({ key: k, pts: 0, wins: 0, podiums: 0, best: 99, per: [], res: [] });
    list.sort((a, b) => b.pts - a.pts || b.wins - a.wins || b.podiums - a.podiums || a.best - b.best);
    list.forEach((r, i) => (r.rank = i + 1));
    return list;
  }

  // Standings now and after the previous round (for movement arrows).
  S.standings = function () {
    const D = S.drivers();
    const drivers = () => table((id) => id).map((r) => ({ ...r, driver: D[r.key] }));
    const teams = () => table((id) => D[id].team.id).map((r) => ({ ...r, team: PW.TEAMS.find((t) => t.id === r.key) }));
    const now = { drivers: drivers(), teams: teams() };
    const saved = S.data.results;
    if (saved.length > 1) {
      S.data.results = saved.slice(0, -1);
      const prevD = new Map(drivers().map((r) => [r.key, r.rank])), prevT = new Map(teams().map((r) => [r.key, r.rank]));
      S.data.results = saved;
      now.drivers.forEach((r) => (r.move = (prevD.get(r.key) || r.rank) - r.rank));
      now.teams.forEach((r) => (r.move = (prevT.get(r.key) || r.rank) - r.rank));
    }
    return now;
  };
})(window.PW);
