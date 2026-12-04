// PITWALL — post-race driver ratings (out of 10), like a broadcaster's or
// newspaper's marks: result versus what the car deserved, places gained,
// pace against the team-mate, racecraft, consistency, tyre care, mistakes.
(function (PW) {
  const R = (PW.Ratings = {});
  const clamp = PW.clamp;

  function stdev(a) {
    if (a.length < 3) return null;
    const m = a.reduce((x, y) => x + y, 0) / a.length;
    return Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / (a.length - 1));
  }

  R.compute = function (race) {
    const order = race.order(), n = race.cars.length;
    // expected finish from raw car + driver pace (season development included)
    const byPace = race.cars.slice().sort((a, b) => a.perf + a.skill - (b.perf + b.skill));
    const expected = new Map(byPace.map((c, i) => [c.id, i + 1]));
    // consistency is judged against the field (weather and safety cars affect everyone)
    const sdOf = (c) => { const clean = (c.lapLog || []).filter((l) => l.clean).map((l) => l.t); if (!clean.length) return null; const med = clean.slice().sort((a, b) => a - b)[clean.length >> 1]; return stdev(clean.filter((t) => t < med * 1.04)); };
    const sds = race.cars.map(sdOf).filter((v) => v != null).sort((a, b) => a - b), fieldSd = sds.length ? sds[sds.length >> 1] : 1;
    const out = race.cars.filter((c) => !c.absent).map((c) => {
      const pos = order.indexOf(c) + 1, fin = c.state === 'fin', exp = expected.get(c.id);
      const mate = race.cars.find((o) => o !== c && o.team === c.team);
      const parts = {};
      // 1. result vs the car's potential, and places gained from the grid
      parts.result = fin ? clamp((exp - pos) * 0.24, -2.2, 2.2) + (n - pos) / (n - 1) * 1.3 - 0.45 + (pos === 1 ? 0.4 : pos <= 3 ? 0.15 : 0) : 0;
      parts.gained = fin ? clamp((c.grid - pos) * 0.09, -0.8, 1.0) : 0;
      // 2. pace: best lap against the team-mate (same car)
      parts.pace = c.best && mate && mate.best ? clamp((mate.best - c.best) / 0.35, -1, 1) * 0.7 : 0;
      // 3. racecraft: overtakes made minus times passed
      parts.racecraft = clamp(((c.passes || 0) - (c.passed || 0)) * 0.12, -0.9, 1.0);
      // 4. consistency: spread of clean green-flag laps
      const sd = sdOf(c);
      parts.consistency = sd == null ? 0 : clamp(((fieldSd - sd) / Math.max(0.05, fieldSd)) * 1.6, -0.6, 0.6);
      // 5. tyre care: punctures and running worn tyres off the cliff
      parts.tyres = -0.7 * (c.punctures || 0) + (fin && c.wear > 115 ? -0.3 : 0);
      let score = 6.0 + Object.values(parts).reduce((a, b) => a + b, 0);
      let note = '';
      if (c.state === 'dnf') {
        if (c.dnfReason === 'Accident') { score = Math.min(score - 2.2, 4.2); note = 'Crashed out'; }
        else { score = clamp(score - 0.4, 4.5, 6.8); note = `Retired, ${c.dnfReason.toLowerCase()} failure (not the driver's fault)`; }
      }
      score = Math.round(clamp(score, 1, 10) * 10) / 10;
      return { car: c, id: c.id, pos, fin, exp, rating: score, parts, note, passes: c.passes || 0, passed: c.passed || 0, sd };
    });
    // verdict line from the strongest and weakest factors
    const label = { result: 'result', gained: 'places gained', pace: 'pace vs team-mate', racecraft: 'racecraft', consistency: 'consistency', tyres: 'tyre management' };
    for (const r of out) {
      if (r.note) { r.verdict = r.note; continue; }
      const ent = Object.entries(r.parts).sort((a, b) => b[1] - a[1]);
      const best = ent[0], worst = ent[ent.length - 1];
      const gain = r.car.grid - r.pos;
      const lead = r.rating >= 8.5 ? 'Outstanding' : r.rating >= 7.5 ? 'Strong drive' : r.rating >= 6.5 ? 'Solid' : r.rating >= 5.5 ? 'Quiet race' : 'Difficult day';
      const bits = [];
      if (best[1] > 0.3) bits.push(`best on ${label[best[0]]}`);
      if (worst[1] < -0.3) bits.push(`lost out on ${label[worst[0]]}`);
      if (Math.abs(gain) >= 3) bits.push(`${gain > 0 ? '+' : ''}${gain} places from P${r.car.grid}`);
      if (r.passes >= 2) bits.push(`${r.passes} overtakes`);
      r.verdict = lead + (bits.length ? ': ' + bits.join(', ') : '');
    }
    out.sort((a, b) => b.rating - a.rating || a.pos - b.pos);
    // Driver of the Day: rating plus a bonus for climbing through the field
    const dotd = out.filter((r) => r.fin).sort((a, b) => b.rating + (b.car.grid - b.pos) * 0.06 - (a.rating + (a.car.grid - a.pos) * 0.06))[0];
    if (dotd) dotd.dotd = true;
    void n;
    return out;
  };

  R.color = (v) => (v >= 8.5 ? '#2fd161' : v >= 7 ? '#9be15d' : v >= 5.5 ? '#ffd23f' : v >= 4 ? '#ff8a1f' : '#ff3341');
})(window.PW);
